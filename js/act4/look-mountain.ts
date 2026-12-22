/* look-mountain.js — the storm rooms behind the T staircase (h1_storm, h2_machine, h3_trip) and the mountain climb.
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
  /* px of a polygon, coloured by fn(x, y) or one colour */
  function poly(b, p, fn) {
    var y0 = 1e9, y1 = -1e9, i, j, y, xs, n = p.length;
    for (i = 1; i < n; i += 2) { y0 = Math.min(y0, p[i]); y1 = Math.max(y1, p[i]); }
    for (y = Math.floor(y0); y <= y1; y++) {
      xs = [];
      for (i = 0, j = n - 2; i < n; j = i, i += 2) {
        var ay = p[i + 1], by = p[j + 1];
        if ((ay > y) !== (by > y)) xs.push(p[i] + (y - ay) / (by - ay) * (p[j] - p[i]));
      }
      xs.sort(function (a, c) { return a - c; });
      for (i = 0; i + 1 < xs.length; i += 2) for (var x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) {
        var c = typeof fn === 'string' ? fn : fn(x, y); if (c) b.P(x, y, c);
      }
    }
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
  /* greedy packing of a cell field with stones of many sizes; draw(x, y, w, h, seed) gets world px */
  var SIZES = [[3, 2], [2, 2], [2, 1], [4, 2], [3, 1], [1, 2], [2, 3], [3, 2], [2, 2]];
  function pave(x0, y0, cols, rows, cw, ch, seed, has, draw) {
    var used = new Uint8Array(cols * rows), x, y, i, j, k, z, ok;
    for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) {
      if (used[y * cols + x]) continue;
      for (k = 0; k < 6; k++) {
        z = k === 5 ? [1, 1] : SIZES[(hash(x, y * 7 + k, seed) * SIZES.length) | 0]; ok = x + z[0] <= cols && y + z[1] <= rows;
        for (j = 0; ok && j < z[1]; j++) for (i = 0; i < z[0]; i++) if (used[(y + j) * cols + x + i] || !has(x0 + (x + i) * cw + (cw >> 1), y0 + (y + j) * ch + (ch >> 1))) ok = false;
        if (ok) break;
      }
      for (j = 0; j < z[1]; j++) for (i = 0; i < z[0]; i++) if (y + j < rows && x + i < cols) used[(y + j) * cols + x + i] = 1;
      if (has(x0 + x * cw + (cw >> 1), y0 + y * ch + (ch >> 1))) draw(x0 + x * cw, y0 + y * ch, z[0] * cw, z[1] * ch, (hash(x, y, seed + 1) * 9999) | 0);
    }
  }

  /* ══ the storm rooms ═════════════════════════════════════════════════
     look-prize.ts owns the entity kinds (prizefloor, prizeprop) and asks NEU.stormLook for what stands in these rooms. */
  function calm() { return !!(NEU.engineLook && NEU.engineLook.reduced); }
  function dimmed() { return !!(NEU.juice && NEU.juice.noFlash); }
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

  /* a low wall of coping stones; base = its foot line */
  function parapet(b, x, w, base, s) {
    var i = 0, n, h, k;
    while (i < w) {
      n = Math.min(w - i, 13 + (hash(i, s, 1) * 12 | 0)); h = 15 + (hash(i, s, 2) < 0.25 ? -6 : 0);
      if (hash(i, s, 3) < 0.8 && n > 6) {
        for (k = 0; k < n; k += 11) slab(b, x + i + k, base - h, Math.min(11, n - k), h - 7, STONE, 5, i * 7 + k + s);
        for (k = -4; k < n; k += 13) slab(b, x + i + Math.max(0, k), base - 7, Math.min(13, n - k) + Math.min(0, k), 7, STONE, 4, i * 5 + k + s);
        slab(b, x + i - 1, base - h - 4, n + 1, 5, PALE, 7, i + s);
      } else for (k = 0; k < 3; k++) slab(b, x + i + 1 + k * 5, base - 4 - (k & 1) * 2, 6, 5 + (k & 1) * 2, STONE, 5, i + k + s);
      i += n;
    }
    b.R(x, base, w, 2, tone(STONE, 1));
  }

  /* half relief on the gate: a fluted pier from y0 to y1 */
  function pier(b, x, y0, y1) {
    drum(b, x, y0, y1 - y0, 8, PALE, 6, 4);
    b.R(x - 10, y1 - 6, 20, 2, tone(PALE, 9)); b.R(x - 10, y1 - 4, 20, 4, tone(PALE, 5)); b.R(x - 10, y1 - 1, 20, 1, tone(PALE, 2)); b.R(x + 9, y1 - 6, 1, 6, tone(PALE, 3));
    b.R(x - 9, y0, 18, 2, tone(PALE, 9)); b.R(x - 9, y0 + 2, 18, 2, tone(PALE, 5)); b.R(x - 9, y0 + 4, 18, 1, tone(PALE, 2));
  }

  function facade(b) {
    var x, y, n, i, c = 168;
    /* the wall: courses of big ashlar, broken off in steps to both sides */
    function topAt(x) { var u = Math.abs(x - c); return u < 46 ? -44 + (hash(x >> 3, 1, 5) * 3 | 0) : u < 60 ? -26 + (hash(x >> 3, 2, 5) * 6 | 0) : u < 76 ? -4 + (hash(x >> 3, 3, 5) * 6 | 0) : 3 + (hash(x >> 3, 4, 5) * 5 | 0); }
    b.clip = function (x, y) { return y >= topAt(x); };
    for (y = -46, n = 0; y < 32; y += 10, n++) for (x = 78 - (n & 1) * 9, i = 0; x < 258; i++) {
      var w = 15 + (hash(n, i, 21) * 14 | 0);
      slab(b, x, y, w, 10, STONE, 5 + (hash(n, i, 22) * 2 | 0), n * 40 + i, 0.18); x += w;
    }
    /* cornice and a carved frieze of cloud curls */
    b.R(78, -2, 180, 2, tone(PALE, 10)); b.R(78, 0, 180, 3, tone(PALE, 7)); b.R(78, 3, 180, 1, tone(PALE, 3));
    b.R(78, 4, 180, 8, tone(PALE, 4)); b.R(78, 12, 180, 1, tone(PALE, 8)); b.R(78, 13, 180, 1, tone(PALE, 2));
    for (x = 80; x < 256; x += 12) {
      var q = hash(x, 1, 9);
      if (q < 0.16) { slab(b, x, 4, 10, 8, STONE, 4, x); continue; }
      b.R(x + 1, 6, 7, 1, tone(PALE, 9)); b.R(x, 7, 1, 3, tone(PALE, 9)); b.R(x + 1, 10, 5, 1, tone(PALE, 8)); b.R(x + 7, 7, 1, 2, tone(PALE, 8)); b.R(x + 4, 8, 3, 1, tone(PALE, 9)); b.R(x + 9, 10, 2, 1, tone(PALE, 9)); b.R(x + 8, 9, 1, 1, tone(PALE, 1));
      b.R(x + 2, 7, 5, 1, tone(PALE, 1)); b.R(x + 2, 11, 5, 1, tone(PALE, 1));
    }
    /* plinth */
    for (x = 78, i = 0; x < 258; x += 21, i++) slab(b, x, 26, 21, 6, PALE, 5, i + 300);
    b.clip = null;
    /* the great arch round the tear */
    for (y = -44; y < 32; y++) for (x = -34; x < 34; x++) {
      var dy = Math.min(0, y - 6), r = Math.sqrt(x * x + dy * dy * 0.86);
      if (y >= 6 ? Math.abs(x) >= 34 : r > 34) continue;
      if (r < 22 && Math.abs(x) < 22) { b.P(c + x, y, tone(CLD, r > 20 ? 0 : 1 + (vn(x, y, 9, 4) * 3 | 0))); continue; }
      var a = y < 6 ? Math.atan2(-dy, x) * 34 : (y - 6) * -1, seg = Math.floor(a / 9), into = a / 9 - seg, k = 6 + (hash(seg, x < 0 ? 1 : 2, 5) * 3 | 0);
      if (into < 0.13) k = 2; else if (into < 0.28) k += 2;
      if (r > 32.5) k = 9; else if (r < 23.5) k = x < 0 ? 3 : 9; else if (r > 27 && r < 28.5) k -= 3;
      b.P(c + x, y, tone(PALE, k));
    }
    pier(b, 126, -26, 32); pier(b, 210, -26, 32); pier(b, 100, 14, 32); pier(b, 236, 14, 32);
    /* the bastions step forward */
    [72, 240].forEach(function (x, k) {
      for (y = 20, n = 0; y < 48; y += 9, n++) for (i = 0; i < 24; i += 12) slab(b, x + i, y, 12, 9, STONE, 5 + (i + n & 1), n * 9 + i + k * 77, 0.2);
      slab(b, x - 1, 14, 26, 7, PALE, 8, k + 400); slab(b, x - 1, 42, 26, 6, PALE, 5, k + 410);
    });
    moss(b, 76, 15, 9, 3); moss(b, 256, 16, 7, 4); moss(b, 148, -2, 5, 5); moss(b, 188, 1, 6, 6); moss(b, 112, 28, 6, 8); moss(b, 226, 29, 7, 9);
  }

  function lum(v) { return ((v & 255) * 0.3 + (v >> 8 & 255) * 0.59 + (v >> 16 & 255) * 0.11) / 255; }
  /* standing water keeps the slabs under it: same px, water ramp, a dark lip above and a bright one below */
  function puddle(b, cx, cy, rx, ry, s, lift?) {
    function inn(x, y) { var u = (x - cx) / rx, v = (y - cy) / ry; return u * u + v * v + (vn(x, y, 7, s) - 0.5) * 0.9 < 0.8; }
    b.each(Math.floor(cx - rx * 1.4), Math.floor(cy - ry * 1.4), Math.ceil(rx * 2.8), Math.ceil(ry * 2.8), function (x, y) {
      var v = b.at(x, y); if (!inn(x, y) || !v) return null;
      if (!inn(x, y - 1)) return tone(STONE, 2);
      if (!inn(x, y + 1)) return tone(WAT, 10);
      var band = vn(x * 0.35, y * 1.6, 8, s + 2);
      return tone(WAT, 3 + (lift || 0) + (lum(v) * 5 | 0) + (band > 0.66 ? 3 : band > 0.55 ? 1 : 0));
    });
  }
  /* water that follows the joints: x, y pairs, whole px, only turning at corners */
  function runnel(b, p) {
    for (var i = 2; i < p.length; i += 2) {
      var h = p[i + 1] === p[i - 1], x = Math.min(p[i], p[i - 2]), y = Math.min(p[i + 1], p[i - 1]), n = Math.abs(h ? p[i] - p[i - 2] : p[i + 1] - p[i - 1]) + 2;
      if (h) { b.R(x, y - 1, n, 1, tone(STONE, 2)); b.R(x, y, n, 1, tone(WAT, 5)); b.R(x, y + 1, n, 1, tone(STONE, 8)); }
      else { b.R(x - 1, y, 1, n, tone(STONE, 2)); b.R(x, y, 2, n, tone(WAT, 5)); b.R(x + 2, y, 1, n, tone(STONE, 8)); }
    }
  }

  var CX = 168, CY = 166;   /* the ring's middle */
  function court(b, room, dist) {
    var x, y, k, i;
    function edge(x, y) { return 2.5 + vn(x, y, 6, 3) * 6; }
    function mask(x, y) { return dist(x, y) <= (y < 80 && x > 60 && x < 276 ? 0 : edge(x, y)); }
    /* a broken south lip: the pool's edge stays square */
    cliff(b, mask, -20, 356, 70, 384, 92, 5);
    b.clip = mask;
    pave(-16, 28, 23, 26, 16, 12, 3, function () { return true; }, function (x, y, w, h, s) {
      var far = Math.max(Math.abs(x + w / 2 - CX) / 150, Math.abs(y + h / 2 - CY) / 140);
      slab(b, x, y, w, h, hash(s, 4, 2) < 0.24 ? PALE : STONE, 5 + (hash(s, 1, 2) * 3 | 0) - (far > 0.95 ? 1 : 0), s, 0.35);
    });
    /* the ring: worn pale stones round a sunken floor */
    b.each(CX - 84, CY - 62, 168, 124, function (x, y) {
      var dx = x - CX + 0.5, dy = (y - CY + 0.5) * 1.38, r = Math.sqrt(dx * dx + dy * dy), a = Math.atan2(dy, dx) / 6.2832 + 0.5, n, seg, into, q, K;
      if (r > 80 || r < 38) return null;
      if (r > 64) { n = 26; q = (r - 64) / 16; }
      else if (r > 60) return r > 62 ? tone(STONE, 2) : tone(WAT, 4);
      else if (r > 46) { n = 18; q = (r - 46) / 14; }
      else return r > 44 ? tone(STONE, 1) : r > 42 ? tone(PALE, 8) : null;
      seg = Math.floor(a * n + (n === 18 ? 0.5 : 0)); into = (a * n + (n === 18 ? 0.5 : 0) - seg) * r * 6.28 / n;
      if (vn(x, y, 11, 6) > 0.8) return tone(MOSS, 3 + (vn(x, y, 4, 6) * 4 | 0));
      K = 6 + (hash(seg, n, 5) * 3 | 0);
      if (into < 1.3) K = 2; else if (into < 2.4) K += 2;
      if (q > 0.93) K = dy > 0 ? 3 : 9; else if (q < 0.08) K = dy > 0 ? 9 : 3;
      else if (n === 26 && q > 0.42 && q < 0.52 && into > 5) K -= 3; else if (n === 26 && q > 0.52 && q < 0.6 && into > 5) K += 2;
      else if (n === 18 && into > 6 && into < 12 && q > 0.3 && q < 0.7 && hash(x - into | 0, y, seg) < 0.35) K -= 2;
      return tone(PALE, K);
    });
    /* its floor: one round slab with the storm cut into it */
    b.each(CX - 44, CY - 32, 88, 64, function (x, y) {
      var dx = x - CX + 0.5, dy = (y - CY + 0.5) * 1.38, r = Math.sqrt(dx * dx + dy * dy); if (r > 42) return null;
      var sp = (Math.atan2(dy, dx) / 6.2832 * 3 + r / 14) % 1, K = 6 + (vn(x, y, 15, 8) * 3 | 0); if (sp < 0) sp += 1;
      if (r > 12 && r < 37) { if (sp < 0.15) K -= 4; else if (sp < 0.26) K += 3; }
      if (r < 12) { K = r > 10 ? 3 : 8; if (Math.abs(dx + dy * 0.45 + (dy > 0 ? -3 : 3)) < 2.2 && Math.abs(dy) < 8) K = 2; }
      return tone(STONE, K);
    });
    puddle(b, CX + 16, CY + 12, 22, 9, 12, 1); puddle(b, CX - 24, CY - 9, 13, 6, 13, 1);
    /* the terrace of the gate and two worn steps down */
    b.clip = function (x, y) { return mask(x, y) && y < 90; };
    pave(64, 32, 13, 3, 16, 14, 9, function () { return true; }, function (x, y, w, h, s) { slab(b, x, y, w, h, PALE, 6 + (hash(s, 2, 2) * 2 | 0), s, 0.25); });
    for (k = 0; k < 2; k++) for (x = 70 - k * 5, i = 0; x < 266 + k * 5; i++) {
      var w = Math.min(266 + k * 5 - x, 18 + (hash(i, k, 31) * 16 | 0)); y = 73 + k * 8;
      if (hash(i, k, 32) < 0.1) { moss(b, x + w / 2, y + 5, 6, i); x += w; continue; }
      b.R(x, y, w, 4, tone(PALE, 9 - (hash(i, k, 33) * 2 | 0))); b.R(x, y, w, 1, tone(PALE, 11)); b.R(x, y + 4, w, 4, tone(PALE, 3)); b.R(x + w - 1, y, 1, 8, tone(PALE, 2)); b.R(x, y + 7, w, 1, tone(PALE, 1)); x += w;
    }
    b.clip = mask;
    /* gutters lead the rain to the pool */
    runnel(b, [48, 100, 48, 148, 80, 148]); runnel(b, [288, 124, 288, 184, 254, 184]); runnel(b, [112, 220, 112, 244, 128, 244, 128, 256]); runnel(b, [240, 208, 224, 208, 224, 232, 208, 232, 208, 256]);
    runnel(b, [64, 208, 64, 232, 96, 232]);
    /* the channel from the ring to the pool */
    b.R(159, 208, 18, 46, tone(PALE, 3)); b.R(160, 208, 3, 46, tone(PALE, 8)); b.R(173, 208, 3, 46, tone(PALE, 7)); b.R(163, 208, 10, 46, tone(WAT, 5)); b.R(163, 208, 2, 46, tone(WAT, 2));
    for (y = 216; y < 252; y += 11) { b.R(160, y, 3, 1, tone(PALE, 2)); b.R(173, y + 4, 3, 1, tone(PALE, 2)); }
    /* pool: three sunk steps, then black water */
    function pool(x, y) { var u = Math.abs(x - CX) / 78, v = y > 268 ? 0 : (268 - y) / 36; return Math.sqrt(u * u * u * u + v * v * v * v); }
    b.each(80, 218, 176, 92, function (x, y) {
      var r = pool(x, y); if (r > 1.0) return null;
      var d = (1 - r) * 40, k = d / 5 | 0, seg = Math.floor((x + k * 9) / 17), cut = (x + k * 9) % 17 === 0;
      if (k < 3) return tone(PALE, cut ? 2 : d - k * 5 < 1.2 ? 2 : d - k * 5 < 2.4 ? 10 - k : 7 - k + (hash(seg, k, 6) * 2 | 0));
      if (d < 16.6) return tone(WAT, 1);
      var q = vn(x * 0.3, y * 1.5, 7, 9); return tone(WAT, d < 22 ? 5 : (q > 0.72 ? 6 : q > 0.58 ? 4 : 3));
    });
    /* moss and rubble collect where nobody walks */
    [[26, 118, 9], [22, 190, 12], [38, 214, 8], [312, 128, 8], [316, 176, 11], [300, 212, 9], [68, 258, 10], [268, 262, 9], [88, 292, 6], [250, 294, 6], [62, 74, 6], [274, 78, 7], [96, 196, 6], [246, 146, 5], [196, 112, 5]].forEach(function (m, i) { moss(b, m[0], m[1], m[2], i + 40); });
    [[36, 200], [300, 200], [280, 100], [54, 244], [286, 242], [30, 136]].forEach(function (r, i) { for (k = 0; k < 4; k++) { var X = r[0] + k * 6 - 9, Y = r[1] + (hash(k, i, 3) * 7 | 0); b.R(X + 1, Y + 5, 6, 1, tone(STONE, 1)); slab(b, X, Y, 5 + (hash(k, i, 4) * 4 | 0), 4 + (k & 1), k & 1 ? PALE : STONE, 7, i * 9 + k); } });
    puddle(b, 270, 142, 20, 8, 21); puddle(b, 62, 176, 22, 9, 22); puddle(b, 130, 104, 24, 6, 23); puddle(b, 222, 230, 15, 6, 24);
    b.clip = null;
    /* the lip stones of the drop */
    for (x = -16; x < 352; x++) for (y = 82; y < 312; y++) if (mask(x, y) && !mask(x, y + 1)) { b.P(x, y, tone(STONE, 3)); if (!(b.at(x, y - 1) === K(tone(WAT, 3)))) b.P(x, y - 1, tone(STONE, 9)); }
    return mask;
  }

  var H1: any = null;
  function bakeH1(room) {
    var w = room.w * 16 + MX * 2, h = room.h * 16 + MY * 2, far = buf(w, h, MX, MY), b = buf(w, h, MX, MY), x, y, i, f, X1 = room.w * 16 + MX;
    /* the far plane: a torn sky, three ranges, and cloud all the way down */
    far.each(-MX, -MY, w, h, function (x, y) {
      var n = vn(x + y * 0.8, y * 2.6, 46, 2) * 0.65 + vn(x + y * 0.5, y * 2.2, 17, 3) * 0.35, k = 2 + (y + MY) / 40 + (n - 0.5) * 9;
      return tone(CLD, Math.max(0, k | 0));
    });
    peak(far, -70, -26, 96, 96, CLD, 5, 11, 22); peak(far, 300, -14, 96, 74, CLD, 5, 12, 20); peak(far, 420, -34, 100, 110, CLD, 5, 13, 24); peak(far, 40, 0, 90, 60, CLD, 4, 14, 14);
    bank(far, -MX, X1, 62, 20, 4, 3, 60);
    peak(far, -26, 74, 200, 58, ROCK, 5, 15, 13); peak(far, 372, 62, 210, 66, ROCK, 5, 16, 16); peak(far, -120, 96, 220, 60, ROCK, 5, 17, 10);
    for (i = 0; i < 9; i++) bank(far, -MX, X1, 118 + i * 34, 22 + i * 2, 4 - (i / 3 | 0) + (i & 1), 20 + i * 3, 70);
    /* the same sky with a bolt behind the clouds */
    f = buf(150, 150, 0, 0);
    f.each(0, 0, 150, 150, function (x, y) {
      var v = far.at(x + 226, y - MY), d = Math.sqrt((x - 84) * (x - 84) + (y - 60) * (y - 60) * 1.4) + vn(x, y, 12, 5) * 26; if (d > 84) return null;
      return tone(CLD, Math.min(12, (lum(v) * 14 | 0) + (d < 34 ? 6 : d < 60 ? 4 : 2)));
    });
    for (x = 92, y = 6, i = 0; y < 100; i++) { var nx = x + ((hash(i, 1, 7) - 0.45) * 22 | 0), ny = y + 5 + (hash(i, 2, 7) * 9 | 0); line(f, x, y, nx, ny, '#E8ECFF', y < 60 ? 2 : 1); if (i % 3 === 1) line(f, x, y, x - 14, y + 13, '#A8B0D8'); x = nx; y = ny; }
    var dist = reach(room, w, h, MX, MY);
    parapet(b, 28, 46, 64, 1); parapet(b, 262, 46, 64, 2);
    facade(b);
    court(b, room, dist);
    parapet(b, 0, 32, 80, 5); parapet(b, 304, 16, 112, 6); parapet(b, 16, 16, 112, 7);
    /* cloud in front of the cliff's foot drifts on its own strip */
    var lo = buf(w + 256, 90, 0, 0); bank(lo, 0, w + 256, 16, 18, 5, 71, 74);
    H1 = { far: far.canvas(), rock: b.canvas(), bolt: f.canvas(), low: lo.canvas(), flags: [garland(58, 16, 0), garland(94, 20, 9)] };
    return H1;
  }

  /* prayer flags on a sagging line, six frames of wind */
  var CLOTH = [['#4C2434', '#8A3A48', '#B8606A'], ['#4C3A2A', '#96713C', '#C8A460'], ['#1E3A48', '#357082', '#6CA4AC'], ['#3C3A4C', '#8A8698', '#C4C0C8'], ['#263C30', '#4C7452', '#86A878']];
  function garland(w, sag, s) {
    var out = [], f, x, i, n;
    for (f = 0; f < 6; f++) {
      var b = buf(w + 16, sag + 26, 0, 0);
      for (x = 0; x < w; x++) b.R(x, 4 + Math.round(4 * sag * (x / w) * (1 - x / w)), 1, 1, '#6A5E62');
      for (i = 5, n = 0; i < w - 9; i += 10, n++) {
        var c = CLOTH[(n + s) % 5], y = 5 + Math.round(4 * sag * (i / w) * (1 - i / w)), torn = hash(n, s, 3) < 0.3;
        for (x = 0; x < 8; x++) {
          var a = Math.sin((f / 6) * 6.2832 - x * 0.75 + n * 1.3), lift = Math.round(x * 0.28 + a * x * 0.2), hh = torn && x > 4 ? 5 : 9 - (x > 5 ? 1 : 0);
          b.R(i + x, y + lift * -1 + (x >> 2), 1, hh, a > 0.35 ? c[2] : a < -0.45 ? c[0] : c[1]);
          if (x > 1 && x < 6 && hh > 6) { b.R(i + x, y - lift + (x >> 2) + 3, 1, 1, c[0]); b.R(i + x, y - lift + (x >> 2) + 5, 1, 1, c[0]); }
          b.R(i + x, y - lift + (x >> 2) + hh - 1, 1, 1, c[0]);
        }
      }
      out.push(b.canvas());
    }
    return out;
  }

  function put(g, cv, o, S, x, y) { g.drawImage(cv, o.x + x * S, o.y + y * S, cv.width * S, cv.height * S); }
  /* rain on stone: 46 spots, each a three-step splash on its own clock */
  var DROPS = []; (function () { for (var i = 0; i < 46; i++) DROPS.push(hash(i, 1, 60), hash(i, 2, 60), 500 + hash(i, 3, 60) * 900); })();
  function splashes(g, o, S, now, x, y, w, h) {
    for (var i = 0; i < DROPS.length; i += 3) {
      var t = now + i * 173, n = Math.floor(t / DROPS[i + 2]), k = t % DROPS[i + 2] / 70 | 0; if (k > 2) continue;
      var X = Math.round(x + ((DROPS[i] + n * 0.618) % 1) * w), Y = Math.round(y + ((DROPS[i + 1] + n * 0.381) % 1) * h);
      if (!H1.hit(X, Y)) continue;
      g.fillStyle = k === 0 ? '#C6CCD2' : '#8A94A8';
      if (k === 0) g.fillRect(o.x + X * S, o.y + (Y - 2) * S, S, 2 * S);
      else { g.fillRect(o.x + (X - k - 1) * S, o.y + Y * S, k * S, S); g.fillRect(o.x + (X + k) * S, o.y + Y * S, k * S, S); if (k === 1) g.fillRect(o.x + X * S, o.y + (Y - 3) * S, S, S); }
    }
  }
  var FALLS = [100, 9, 58, 112, 31, 92, 147, 6, 50, 156, 40, 100, 201, 13, 70, 219, 17, 84];   /* x, width, length of each curtain over the lip */
  function floorH1(g, room, d, o) {
    var S = d.S, t = calm() ? 0 : d.now, i, k, y, step;
    if (!H1) { bakeH1(room); H1.hit = function (x, y) { var c = (room.grid[y >> 4] || '').charAt(x >> 4); return c && c !== '#'; }; }
    put(g, H1.far, o, S, -MX, -MY);
    k = t % 11000; if (t && !dimmed() && k < 260) { g.globalAlpha = k < 130 ? 1 : 0.5; put(g, H1.bolt, o, S, 226, -MY); g.globalAlpha = 1; }
    put(g, H1.rock, o, S, -MX, -MY);
    put(g, H1.low, o, S, -MX - 128 + (Math.round(Math.sin(t / 26000) * 120)), 322);
    /* the channel and the fall over the lip */
    step = t / 90 | 0;
    for (i = 0; i < 6; i++) { y = 208 + (i * 8 + step) % 46; g.fillStyle = i & 1 ? '#829EAA' : '#547488'; g.fillRect(o.x + (165 + i * 5 % 7) * S, o.y + y * S, S, Math.min(5, 254 - y) * S); }
    for (i = 0; i < FALLS.length; i += 3) {
      var X = FALLS[i], w = FALLS[i + 1], L = FALLS[i + 2], n;
      g.fillStyle = '#38546C'; g.fillRect(o.x + X * S, o.y + 304 * S, w * S, L * S);
      g.fillStyle = '#263C56'; g.fillRect(o.x + (X + w - 2) * S, o.y + 304 * S, 2 * S, (L - 6) * S);
      for (n = 1; n < w - 2; n += 3) {
        k = hash(n, i, 50); y = (step * 3 + (k * 90 | 0)) % (L + 16) - 16;
        g.fillStyle = k < 0.5 ? '#829EAA' : '#547488'; g.fillRect(o.x + (X + n) * S, o.y + (304 + Math.max(0, y)) * S, (k < 0.3 ? 2 : 1) * S, Math.min(16, L - y, 16 + y) * S);
      }
      g.fillStyle = '#BECED2'; g.fillRect(o.x + X * S, o.y + 304 * S, w * S, S); g.fillStyle = '#829EAA'; g.fillRect(o.x + (X + 1) * S, o.y + 305 * S, (w - 3) * S, S);
    }
    k = t / 160 | 0;
    put(g, H1.flags[0][k % 6], o, S, 40, 14); put(g, H1.flags[1][(k + 2) % 6], o, S, 224, 4);
    if (t) splashes(g, o, S, t, 16, 32, 304, 272);
  }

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
  /* ══ h2_machine: a public hall under the mountain, closed for years; three machines still sell ══ */
  var TIL = ramp(['#17222A', '#243640', '#365058', '#4E6C6E', '#6C8A86', '#94ACA0', '#C4D0BC']);
  var CON = ramp(['#1E1C26', '#302E38', '#46444C', '#605E62', '#7E7C7A', '#A09C92', '#C8C2B0']);
  var OXB = ramp(['#24121C', '#40202A', '#62323A', '#84484A', '#A8685E', '#C89480', '#E4C0A4']);
  var YEL = ramp(['#2C2020', '#54402A', '#7C6234', '#A08440', '#BEA254', '#D2BC78', '#E4D8A8']);
  var GLYPH: any = { W: '10001100011010110101101011101110001', A: '01110100011000111111100011000110001', I: '11111001000010000100001000010011111', T: '11111001000010000100001000010000100',
    0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100110010001000011111', 3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010' };
  /* stencil paint: worn through where noise says so, bridged like a real stencil */
  function paint(b, text, x, y, z, r, i, wear) {
    for (var n = 0; n < text.length; n++) for (var q = 0; q < 35; q++) if (GLYPH[text[n]].charAt(q) === '1') {
      b.each(x + (n * 6 + q % 5) * z, y + (q / 5 | 0) * z, z, z, function (X, Y) { return vn(X, Y, 4, 31) > wear ? null : tone(r, i + (vn(X, Y, 6, 32) > 0.6 ? 1 : 0)); });
    }
  }
  function tile(b, x, y, w, h, r, i, s) {
    b.R(x, y, w, h, tone(r, i));
    if (w > 10) for (var n = 0; n < 2; n++) if (hash(n, s, 41) < 0.4) { var pw = 3 + (hash(n, s, 42) * w * 0.4 | 0), px = x + 2 + (hash(n, s, 43) * (w - pw - 4) | 0), py = y + 3 + (hash(n, s, 44) * (h - 8) | 0); b.R(px, py, pw, 2, tone(r, i + (n ? 1 : -1))); b.R(px + 2, py + 2, pw - 2, 1, tone(r, i + (n ? 1 : -1))); }
    b.R(x, y, w - 1, 1, tone(r, i + 2)); b.R(x, y, 1, h - 1, tone(r, i + 1)); b.R(x, y + h - 1, w, 1, tone(r, i - 3)); b.R(x + w - 1, y, 1, h, tone(r, i - 3));
    if (hash(1, s, 45) < 0.18) { b.R(x + w - 4, y + h - 3, 4, 3, tone(CON, 2)); b.R(x + w - 3, y + h - 4, 3, 1, tone(CON, 2)); }
    if (w > 10 && hash(2, s, 45) < 0.14) crack(b, x + 2 + hash(3, s, 45) * (w - 6), y, 8 + (hash(4, s, 45) * h | 0), 0.4, 0.8, s, tone(r, i - 4), tone(r, i + 2));
  }
  /* a queue post that fell over: base on its edge, pole on the floor */
  function fallen(b, x, y, f) {
    b.R(x - 2, y + 4, 34, 1, tone(CON, 1));
    for (var i = -6; i <= 5; i++) { var q = Math.round(3 * Math.sqrt(1 - i * i / 40)); b.R(x - q, y + i, q * 2, 1, tone(IRON, i < -3 ? 8 : 4)); b.R(x - q, y + i, 1, 1, tone(IRON, 9)); }
    b.R(f > 0 ? x : x - 27, y - 1, 27, 3, tone(IRON, 5)); b.R(f > 0 ? x : x - 27, y - 1, 27, 1, tone(IRON, 9)); b.R(f > 0 ? x : x - 27, y + 2, 27, 1, tone(IRON, 1));
    b.R(x + 25 * f - 2, y - 3, 5, 6, tone(OXB, 5)); b.R(x + 25 * f - 2, y - 3, 5, 1, tone(OXB, 9)); b.R(x + 25 * f - 2, y + 3, 5, 1, tone(CON, 1));
  }
  function cable(b, p, c) {
    for (var z = 0; z < 2; z++) for (var i = 2; i < p.length; i += 2) {
      if (z) { line(b, p[i - 2], p[i - 1], p[i], p[i + 1], tone(IRON, c), 2); line(b, p[i - 2], p[i - 1], p[i], p[i + 1], tone(IRON, c + 3)); }
      else line(b, p[i - 2], p[i - 1] + 2, p[i], p[i + 1] + 2, tone(CON, 1), 2);
    }
  }
  /* a pipe along the wall with collars, y = its top */
  function pipe(b, x0, x1, y, h, r, i, gap) {
    b.R(x0, y, x1 - x0, h, tone(r, i)); b.R(x0, y, x1 - x0, 1, tone(r, i + 2)); b.R(x0, y + 1, x1 - x0, 1, tone(r, i + 3)); b.R(x0, y + h - 1, x1 - x0, 1, tone(r, i - 3)); b.R(x0, y + h, x1 - x0, 1, tone(CON, 2));
    for (var x = x0 + 9; x < x1 - 6; x += gap + (hash(x, 1, 51) * 14 | 0)) { b.R(x, y - 1, 5, h + 2, tone(r, i + 1)); b.R(x, y - 1, 5, 1, tone(r, i + 4)); b.R(x, y - 1, 1, h + 2, tone(r, i + 3)); b.R(x + 4, y - 1, 1, h + 2, tone(r, i - 3)); b.R(x, y + h, 5, 1, tone(r, i - 4)); }
  }
  function drop(b, x, y0, y1, w, r, i) { b.R(x, y0, w, y1 - y0, tone(r, i)); b.R(x, y0, 1, y1 - y0, tone(r, i + 3)); b.R(x + w - 1, y0, 1, y1 - y0, tone(r, i - 3)); b.R(x + w, y0 + 2, 1, y1 - y0, tone(CON, 2)); b.R(x - 1, y0 + 3, w + 2, 2, tone(r, i + 2)); b.R(x - 1, y1 - 3, w + 2, 3, tone(r, i + 1)); b.R(x - 1, y1 - 1, w + 2, 1, tone(r, i - 3)); }

  function hallWall(b) {
    var x, y, i, k, c;
    /* stained plaster over glazed tiles */
    b.each(16, 8, 464, 20, function (x, y) { var n = vn(x, y * 0.4, 13, 61), m = vn(x * 1.7, y * 0.2, 9, 62); return tone(CON, 8 + (n > 0.62 ? 1 : n < 0.3 ? -1 : 0) - (m > 0.74 && y > 12 ? 2 : 0)); });
    for (y = 28, i = 0; y < 44; y += 5, i++) for (x = 16 - (i & 1) * 5; x < 480; x += 10) {
      k = vn(x, y, 26, 63); if (hash(x, y, 64) < (k > 0.68 ? 0.6 : 0.03)) { b.R(Math.max(16, x), y, Math.min(10, 480 - x), 5, tone(CON, 3)); b.R(Math.max(16, x) + 2, y + 2, 4, 1, tone(CON, 5)); continue; }
      c = Math.max(16, x); k = 8 + (hash(x, y, 65) * 2 | 0); b.R(c, y, Math.min(10, 480 - c), 5, tone(TIL, k)); b.R(c, y, Math.min(9, 480 - c), 1, tone(TIL, k + 3)); b.R(Math.min(479, x + 9), y, 1, 5, tone(TIL, k - 3)); b.R(c, y + 4, Math.min(10, 480 - c), 1, tone(TIL, k - 3));
    }
    b.R(16, 25, 464, 3, tone(OXB, 6)); b.R(16, 25, 464, 1, tone(OXB, 9)); b.R(16, 28, 464, 1, tone(TIL, 1));
    b.R(16, 43, 464, 5, tone(OXB, 4)); b.R(16, 43, 464, 1, tone(OXB, 8)); b.R(16, 47, 464, 1, tone(OXB, 1));
    [93, 170, 325, 402].forEach(function (x, i) {
      b.R(x - 7, 8, 14, 40, tone(CON, 7)); b.R(x - 7, 8, 2, 40, tone(CON, 10)); b.R(x + 5, 8, 2, 40, tone(CON, 4)); b.R(x + 7, 10, 2, 37, tone(CON, 3)); b.R(x - 9, 42, 18, 6, tone(CON, 6)); b.R(x - 9, 42, 18, 1, tone(CON, 10)); b.R(x - 9, 47, 18, 1, tone(CON, 2));
      crack(b, x - 2, 12, 16, 0.1, 1, i + 5, tone(CON, 2), tone(CON, 9)); if (i & 1) { b.R(x + 1, 30, 6, 7, tone(OXB, 5)); b.R(x + 1, 30, 6, 1, tone(CON, 3)); b.R(x + 1, 34, 6, 1, tone(OXB, 3)); }
    });
    /* the shutter behind the machines: whatever was sold here before */
    b.R(200, 9, 96, 39, tone(CON, 4)); b.R(200, 9, 96, 2, tone(CON, 9)); b.R(200, 9, 2, 39, tone(CON, 9)); b.R(294, 9, 2, 39, tone(CON, 2));
    b.R(204, 13, 88, 6, tone(IRON, 5)); b.R(204, 13, 88, 1, tone(IRON, 8)); b.R(204, 18, 88, 1, tone(IRON, 1));
    for (y = 19; y < 46; y += 4) for (x = 205; x < 291; x++) { k = Math.abs(x - 262) < 13 && y > 26 ? ((x - 262) >> 3) : 0; c = 4 + (hash(y, x / 23 | 0, 66) * 2 | 0) - (k > 0 ? 1 : k < -1 ? -1 : 0); b.R(x, y, 1, 4, tone(IRON, c)); b.R(x, y, 1, 1, tone(IRON, c + 3)); b.R(x, y + 3, 1, 1, tone(IRON, c - 3)); }
    b.R(205, 45, 86, 3, tone(IRON, 6)); b.R(205, 45, 86, 1, tone(IRON, 9)); b.R(240, 43, 14, 4, tone(YEL, 6)); b.R(240, 43, 14, 1, tone(YEL, 9)); b.R(246, 45, 3, 3, tone(IRON, 1));
    [[212, 9], [221, 14], [276, 12], [283, 7]].forEach(function (r) { b.R(r[0], 46 - r[1] * 2, 2, r[1], tone(RUST, 4)); b.R(r[0], 46 - r[1] * 2 + r[1], 1, 5, tone(RUST, 3)); });
    /* 04: the machine that was taken away left its clean shape, bolts and a cut feed */
    b.R(100, 11, 32, 36, tone(CON, 9)); b.R(100, 11, 32, 1, tone(CON, 4)); b.R(100, 11, 1, 36, tone(CON, 4)); b.R(131, 12, 1, 35, tone(CON, 11)); for (y = 30; y < 46; y += 5) b.R(101, y, 30, 1, tone(CON, 7));
    paint(b, '04', 110, 21, 1, CON, 2, 0.9); [[103, 14], [127, 14], [103, 40], [127, 40]].forEach(function (p) { b.R(p[0], p[1], 2, 2, tone(IRON, 2)); b.R(p[0], p[1] + 2, 1, 4, tone(RUST, 5)); });
    b.R(114, 33, 6, 6, tone(IRON, 3)); b.R(114, 33, 6, 1, tone(IRON, 7)); line(b, 117, 38, 121, 45, tone(IRON, 2), 2); b.R(121, 45, 2, 2, tone(RUST, 8));
    /* pipes under the ceiling */
    pipe(b, 16, 200, 12, 5, RUST, 5, 34); pipe(b, 296, 480, 14, 5, RUST, 5, 38); pipe(b, 16, 100, 20, 3, IRON, 6, 28); pipe(b, 340, 480, 22, 3, IRON, 6, 30);
    drop(b, 146, 14, 47, 5, RUST, 5); drop(b, 184, 14, 47, 4, IRON, 6); drop(b, 312, 16, 47, 5, RUST, 5); drop(b, 470, 24, 47, 4, IRON, 6);
    b.R(141, 30, 15, 3, tone(OXB, 6)); b.R(141, 30, 15, 1, tone(OXB, 10)); b.R(147, 25, 3, 13, tone(OXB, 7)); b.R(147, 25, 1, 13, tone(OXB, 10)); b.R(147, 30, 3, 3, tone(IRON, 9));
    for (i = 0; i < 9; i++) { x = [60, 74, 158, 196, 336, 362, 390, 420, 452][i]; b.R(x, 18, 2, 5 + (hash(i, 1, 67) * 14 | 0), tone(RUST, 3)); b.R(x, 18, 1, 5, tone(RUST, 5)); }
    /* the staff door, taped shut */
    b.R(430, 11, 32, 37, tone(CON, 3)); b.R(430, 11, 32, 1, tone(CON, 9)); b.R(433, 14, 26, 34, tone(TIL, 4)); b.R(433, 14, 26, 1, tone(TIL, 8)); b.R(433, 14, 1, 34, tone(TIL, 7)); b.R(458, 14, 1, 34, tone(TIL, 1));
    b.R(437, 18, 18, 9, tone(CON, 1)); b.R(438, 19, 16, 7, tone(WAT, 4)); line(b, 440, 25, 446, 19, tone(WAT, 7)); line(b, 443, 25, 449, 19, tone(WAT, 7)); b.R(454, 32, 3, 5, tone(IRON, 8)); b.R(436, 42, 20, 4, tone(IRON, 5)); b.R(436, 42, 20, 1, tone(IRON, 8));
    line(b, 431, 24, 460, 40, tone(YEL, 8), 3); line(b, 431, 41, 460, 28, tone(YEL, 7), 3); for (i = 0; i < 6; i++) { b.R(433 + i * 5, 25 + i * 3, 2, 3, tone(CON, 1)); b.R(433 + i * 5, 40 - i * 2, 2, 3, tone(CON, 1)); }
    /* cap edge */
    b.R(14, 6, 468, 2, tone(CON, 6)); b.R(14, 6, 468, 1, tone(CON, 8)); b.R(16, 8, 464, 2, tone(CON, 2));
    b.R(16, 48, 464, 2, tone(TIL, 0));
  }
  /* what was left standing at the foot of the wall */
  function hallThings(b) {
    var i, x;
    /* bench: iron ends, three planks, one missing */
    b.R(26, 51, 54, 2, tone(TIL, 0)); b.R(28, 28, 50, 4, tone(OXB, 6)); b.R(28, 28, 50, 1, tone(OXB, 9)); b.R(28, 31, 50, 1, tone(OXB, 2)); b.R(28, 34, 31, 4, tone(OXB, 5)); b.R(28, 34, 31, 1, tone(OXB, 8)); b.R(28, 37, 31, 1, tone(OXB, 2));
    b.R(26, 40, 54, 3, tone(OXB, 8)); b.R(26, 40, 54, 1, tone(OXB, 11)); b.R(26, 43, 54, 3, tone(OXB, 5)); b.R(26, 45, 54, 1, tone(OXB, 1)); b.R(48, 40, 1, 5, tone(OXB, 2)); b.R(64, 41, 6, 1, tone(OXB, 5));
    [28, 74].forEach(function (x) { b.R(x, 26, 3, 25, tone(IRON, 3)); b.R(x, 26, 1, 25, tone(IRON, 8)); b.R(x - 1, 50, 6, 2, tone(IRON, 5)); }); b.R(31, 46, 43, 4, tone(CON, 1));
    b.R(38, 36, 9, 4, tone(PALE, 9)); b.R(38, 36, 9, 1, tone(PALE, 11)); b.R(40, 38, 5, 1, tone(PALE, 4));                 /* a newspaper nobody came back for */
    /* two bins: one full, one lying open */
    function bin(x, r) {
      b.R(x - 1, 50, 18, 2, tone(TIL, 0)); drum(b, x + 8, 31, 19, 8, r, 6); for (i = 35; i < 48; i += 4) { b.R(x + 1, i, 14, 1, tone(r, 3)); b.R(x + 1, i + 1, 9, 1, tone(r, 8)); }
      b.R(x - 1, 29, 18, 3, tone(r, 7)); b.R(x - 1, 29, 18, 1, tone(r, 10)); b.R(x, 32, 16, 1, tone(r, 1));
    }
    bin(156, TIL); bin(376, OXB); b.R(158, 26, 6, 3, tone(PALE, 8)); b.R(158, 26, 5, 1, tone(PALE, 11)); b.R(164, 24, 5, 5, tone(OXB, 7)); b.R(164, 24, 4, 1, tone(OXB, 10)); b.R(167, 27, 4, 2, tone(YEL, 8)); b.R(152, 47, 5, 4, tone(PALE, 8)); b.R(152, 47, 4, 1, tone(PALE, 11)); b.R(153, 50, 3, 1, tone(PALE, 4));
    /* queue posts that were put away, belts still run between them */
    for (i = 0; i < 3; i++) { x = 332 + i * 14; b.R(x - 5, 49, 11, 3, tone(IRON, 3)); b.R(x - 4, 48, 9, 1, tone(IRON, 8)); b.R(x - 5, 52, 11, 1, tone(TIL, 0)); b.R(x - 1, 27, 3, 21, tone(IRON, 5)); b.R(x - 1, 27, 1, 21, tone(IRON, 9)); b.R(x - 2, 25, 5, 4, tone(IRON, 7)); b.R(x - 2, 25, 5, 1, tone(IRON, 10)); if (i < 2) for (var q = 0; q < 11; q++) { var d = Math.round(q * (10 - q) * 0.14); b.R(x + 2 + q, 30 + d, 1, 4, tone(OXB, 7)); b.R(x + 2 + q, 30 + d, 1, 1, tone(OXB, 10)); } }
    /* mop and bucket under the leak */
    line(b, 421, 18, 414, 46, tone(OXB, 9), 2); b.R(410, 41, 13, 9, tone(YEL, 6)); b.R(410, 41, 2, 9, tone(YEL, 8)); b.R(421, 42, 2, 8, tone(YEL, 3)); b.R(409, 40, 15, 2, tone(YEL, 9)); b.R(411, 41, 11, 1, tone(WAT, 2)); b.R(411, 50, 12, 1, tone(TIL, 0)); b.R(411, 38, 6, 3, tone(PALE, 8)); b.R(412, 38, 2, 3, tone(PALE, 5));
  }

  var H2: any = null, DRIP = [[118, 190], [372, 176], [58, 246], [438, 250], [176, 250], [326, 262], [86, 92], [416, 100]];
  function bakeH2(room) {
    var w = room.w * 16 + MX * 2, h = room.h * 16 + MY * 2, b = buf(w, h, MX, MY), x, y, i, k, s, n;
    /* rock round the hall, then the wall tops */
    b.each(-MX, -MY, w, h, function (x, y) { return tone(ROCK, 2 + (rock(x, y + 90, 71) >> 2)); });
    b.clip = function (x, y) { return x >= -6 && x < 502 && y >= -10 && y < 310; };
    pave(-16, -12, 34, 28, 16, 12, 72, function () { return true; }, function (x, y, ww, hh, s) { slab(b, x, y, ww, hh, CON, 2, s); });
    b.clip = function (x, y) { return x >= 16 && x < 480 && y >= 48 && y < 288; };
    /* the field: big tiles, some laid as four small ones, screed where they came off */
    b.each(16, 48, 464, 240, function (x, y) { var n = vn(x, y, 9, 73); return tone(CON, 4 + (n > 0.62 ? 1 : n < 0.3 ? -1 : 0)); });
    for (y = 0; y < 10; y++) for (x = 0; x < 20; x++) {
      s = x * 31 + y * 977; n = vn(x, y, 2.6, 74); k = 5 + (hash(x, y, 75) < 0.3 ? 1 : 0) + (vn(x, y, 4, 76) > 0.6 ? 1 : 0);
      if (n > 0.71) { if (hash(x, y, 77) < 0.4) tile(b, 16 + x * 24, 48 + y * 24, 12, 12, TIL, k, s); if (hash(x, y, 78) < 0.3) tile(b, 28 + x * 24, 60 + y * 24, 12, 12, TIL, k, s + 1); continue; }
      if (n < 0.33) for (i = 0; i < 4; i++) tile(b, 16 + x * 24 + (i & 1) * 12, 48 + y * 24 + (i >> 1) * 12, 12, 12, hash(i, s, 79) < 0.12 ? CON : TIL, k + (hash(i, s, 80) * 2 | 0), s + i);
      else tile(b, 16 + x * 24, 48 + y * 24, 24, 24, TIL, k, s);
    }
    crack(b, 64, 128, 74, 0.9, 0.55, 81, tone(TIL, 0), tone(TIL, 9)); crack(b, 452, 120, 66, -0.7, 0.9, 82, tone(TIL, 0), tone(TIL, 9)); crack(b, 330, 60, 44, 1, 0.5, 83, tone(TIL, 0), tone(TIL, 9));
    /* an oxblood course along the walls */
    for (i = 0; i < 29; i++) { if (hash(i, 1, 84) > 0.1) tile(b, 16 + i * 16, 48, 16, 8, OXB, 5 + (hash(i, 2, 84) * 2 | 0), i); if (hash(i, 3, 84) > 0.12) tile(b, 16 + i * 16, 280, 16, 8, OXB, 5 + (hash(i, 4, 84) * 2 | 0), i + 50); }
    for (i = 0; i < 14; i++) { if (hash(i, 5, 84) > 0.12) tile(b, 16, 56 + i * 16, 8, 16, OXB, 5 + (hash(i, 6, 84) * 2 | 0), i + 90); if (hash(i, 7, 84) > 0.12) tile(b, 472, 56 + i * 16, 8, 16, OXB, 5 + (hash(i, 8, 84) * 2 | 0), i + 130); }
    /* the gutter with its grate */
    b.R(24, 214, 448, 10, tone(CON, 6)); b.R(24, 214, 448, 1, tone(CON, 9)); b.R(24, 223, 448, 1, tone(CON, 2)); b.R(24, 216, 448, 6, tone(WAT, 1));
    for (x = 24; x < 472; x += 4) { if (vn(x, 1, 15, 85) > 0.78) { b.R(x, 218, 4, 2, tone(WAT, 5)); continue; } b.R(x, 216, 2, 6, tone(IRON, 6)); b.R(x, 216, 2, 1, tone(IRON, 9)); b.R(x, 221, 2, 1, tone(IRON, 2)); }
    /* the lane: pale worn tiles, painted edges, WAIT, and where to put your feet */
    for (y = 0; y < 8; y++) for (x = 0; x < 5; x++) tile(b, 208 + x * 16, 160 + y * 16, 16, 16, CON, 7 + (Math.abs(x - 2) < 2 ? 1 : 0) + (hash(x, y, 86) < 0.3 ? 1 : 0), x * 7 + y * 91 + 5);
    [210, 283].forEach(function (x, i) { b.each(x, 160, 3, 128, function (X, Y) { return vn(X * 0.4, Y, 5, 87 + i) > 0.7 ? null : tone(YEL, X === x ? 9 : 7); }); });
    b.each(210, 162, 76, 3, function (X, Y) { return vn(X, Y, 5, 89) > 0.72 ? null : tone(YEL, Y === 162 ? 9 : 7); });
    paint(b, 'WAIT', 225, 174, 2, YEL, 8, 0.74);
    [[236, 200], [250, 226], [240, 254]].forEach(function (p, i) { [0, 8].forEach(function (dx) { var X = p[0] + dx, Y = p[1]; b.R(X, Y, 5, 6, tone(YEL, 6)); b.R(X + 1, Y - 1, 3, 1, tone(YEL, 6)); b.R(X, Y, 1, 5, tone(YEL, 8)); b.R(X + 1, Y + (i === 2 ? -4 : 7), 3, 2, tone(YEL, 6)); b.R(X + 2, Y + 1, 2, 3, tone(CON, 8)); }); });
    /* the machines' own floor: small mosaic in an oxblood frame, their numbers */
    for (y = 0; y < 6; y++) for (x = 0; x < 22; x++) {
      n = x === 0 || y === 0 || x === 21 || y === 5; k = hash(x, y, 90); if (k < 0.045 || (vn(x, y, 4, 91) > 0.8 && k < 0.5)) { b.R(160 + x * 8, 112 + y * 8, 8, 8, tone(CON, 3)); b.R(162 + x * 8, 115 + y * 8, 3, 2, tone(CON, 6)); continue; }
      i = (n ? 5 : (x + y) & 1 ? 8 : 6) + (k > 0.75 ? 1 : 0); s = n ? OXB : (x + y) & 1 ? PALE : TIL;
      b.R(160 + x * 8, 112 + y * 8, 8, 8, tone(s, i)); b.R(160 + x * 8, 112 + y * 8, 7, 1, tone(s, i + 2)); b.R(167 + x * 8, 112 + y * 8, 1, 8, tone(s, i - 3)); b.R(160 + x * 8, 119 + y * 8, 8, 1, tone(s, i - 3));
    }
    ['01', '02', '03'].forEach(function (t, i) { b.R(186 + i * 48, 163, 28, 13, tone(CON, 5)); b.R(186 + i * 48, 163, 28, 1, tone(CON, 8)); b.R(186 + i * 48, 175, 28, 1, tone(CON, 2)); paint(b, t, 195 + i * 48, 166, 1, YEL, 10, 0.95); });
    /* feeds from the two panels; a taped joint each */
    cable(b, [120, 111, 126, 116, 138, 117, 146, 126, 160, 128, 172, 124, 188, 130, 200, 128], 3); cable(b, [120, 112, 116, 122, 124, 131, 142, 134, 156, 142, 176, 138, 190, 140], 1); cable(b, [376, 111, 370, 118, 356, 119, 348, 128, 332, 127, 318, 131, 304, 128], 3);
    cable(b, [304, 134, 290, 136, 274, 132, 256, 134], 2); cable(b, [200, 134, 214, 137, 230, 133, 246, 135], 2); b.R(146, 124, 6, 5, tone(YEL, 6)); b.R(146, 124, 6, 1, tone(YEL, 9)); b.R(346, 125, 6, 5, tone(OXB, 7)); b.R(346, 125, 6, 1, tone(OXB, 10));
    /* water, stains, what people dropped */
    puddle(b, 186, 194, 34, 11, 92, 1); puddle(b, 312, 192, 30, 10, 93, 1); puddle(b, 118, 192, 26, 9, 94); puddle(b, 374, 178, 28, 10, 95); puddle(b, 58, 248, 24, 9, 96); puddle(b, 440, 252, 24, 9, 97); puddle(b, 86, 94, 16, 6, 98); puddle(b, 416, 64, 22, 8, 99); puddle(b, 250, 212, 20, 5, 100);
    [[40, 74, 8], [28, 150, 7], [466, 180, 8], [462, 78, 6], [140, 276, 7], [350, 278, 8], [24, 274, 7]].forEach(function (m, i) { moss(b, m[0], m[1], m[2], i + 110, -2); });
    fallen(b, 180, 236, 1); fallen(b, 312, 246, 1); for (i = 0; i < 46; i++) { x = 208 + i; y = 236 + Math.round(Math.sin(i / 6) * 4 + i * 0.1); if (x > 254) break; b.R(x, y, 1, 3, tone(OXB, 7)); b.R(x, y, 1, 1, tone(OXB, 10)); b.R(x, y + 3, 1, 1, tone(CON, 1)); }
    [[146, 158, PALE], [270, 116, YEL], [352, 214, PALE], [98, 226, OXB], [430, 206, PALE], [226, 278, PALE], [54, 176, TIL], [398, 270, OXB]].forEach(function (p: any, i) { b.R(p[0], p[1] + 3, 6, 1, tone(CON, 1)); b.R(p[0], p[1], 5, 3, tone(p[2], 8)); b.R(p[0] + 1, p[1] - 1, 4, 1, tone(p[2], 11)); b.R(p[0] + 2, p[1] + 1, 2, 1, tone(p[2], 5)); if (i & 1) b.R(p[0] + 5, p[1] + 1, 2, 2, tone(p[2], 6)); });
    b.clip = null;
    b.R(15, 48, 1, 241, tone(CON, 7)); b.R(480, 48, 1, 241, tone(CON, 5)); b.R(15, 288, 466, 1, tone(CON, 8)); b.R(15, 289, 466, 1, tone(CON, 5)); b.R(16, 50, 2, 238, tone(TIL, 1));
    hallWall(b); hallThings(b);
    H2 = b.canvas(); return H2;
  }
  function floorH2(g, room, d, o) {
    var S = d.S, t = calm() ? 0 : d.now, i, k, X, Y;
    put(g, H2 || bakeH2(room), o, S, -MX, -MY);
    if (!t) return;
    for (i = 0; i < DRIP.length; i++) {
      k = (t + i * 977) % (1900 + i * 230); X = DRIP[i][0]; Y = DRIP[i][1];
      if (k < 240) { g.fillStyle = '#BECED2'; g.fillRect(o.x + X * S, o.y + (Y - 66 + (k / 40 | 0) * 11) * S, S, 5 * S); }
      else if (k < 720) { k = (k - 240) / 120 | 0; g.fillStyle = k < 2 ? '#BECED2' : '#829EAA'; X -= 2 + k * 2; g.fillRect(o.x + X * S, o.y + Y * S, 2 * S, S); g.fillRect(o.x + (X + 3 + k * 4) * S, o.y + Y * S, 2 * S, S); g.fillRect(o.x + (X + 2) * S, o.y + (Y - 1 - (k >> 1)) * S, (1 + k * 4) * S, S); if (k > 1) g.fillRect(o.x + (X + 2) * S, o.y + (Y + 1 + (k >> 1)) * S, (1 + k * 4) * S, S); }
    }
  }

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
  PROP.aframe = thing(30, 34, 30, null, function (b) {
    b.R(-10, 0, 22, 2, tone(TIL, 0)); poly(b, [2, -26, 6, -26, 12, 1, 9, 1], tone(YEL, 3));
    poly(b, [-7, -27, 5, -27, 9, 0, -11, 0], function (x, y) { return tone(YEL, x < -8 - y * -0.16 + 1 ? 10 : 8); });
    b.R(-7, -28, 12, 2, tone(YEL, 11)); b.R(-3, -28, 4, 1, tone(CON, 2)); b.R(-6, -24, 11, 8, tone(PALE, 10)); [[-5, -23, 3], [-1, -23, 5], [-4, -21, 7], [-5, -19, 4], [0, -19, 3]].forEach(function (r) { b.R(r[0], r[1], r[2], 1, tone(CON, 1)); });
    for (var i = 0; i < 5; i++) poly(b, [-9 + i * 4, -7, -7 + i * 4, -7, -9 + i * 4, -3, -11 + i * 4, -3], tone(CON, 1)); b.R(-11, -1, 3, 2, tone(CON, 1)); b.R(6, -1, 3, 2, tone(CON, 1)); b.R(-7, -14, 11, 1, tone(YEL, 5));
  });
  PROP.coin = thing(24, 18, 9, null, function (b) {
    /* painted flat, its painted shadow on the wrong side */
    function disc(cx, cy, c) { for (var y = -5; y <= 5; y++) { var k = Math.round(Math.sqrt(33 - y * y) * 1.25); b.R(cx - k, cy + y, k * 2, 1, typeof c === 'string' ? c : tone(YEL, y < -3 ? 11 : y > 3 ? 5 : 8)); } }
    disc(-3, -2, tone(CON, 3)); disc(0, 0, 0); b.R(-4, -3, 8, 1, tone(YEL, 5)); b.R(-5, -2, 1, 4, tone(YEL, 5)); b.R(-3, 3, 7, 1, tone(YEL, 11)); b.R(-1, -2, 3, 1, tone(YEL, 11)); b.R(-1, -1, 1, 3, tone(YEL, 11)); b.R(-1, 1, 3, 1, tone(YEL, 4)); [[4, -6], [6, -5], [8, -4]].forEach(function (p) { line(b, p[0], p[1], p[0] - 2, p[1] + 4, tone(CON, 9)); });
  });
  PROP.foldchair = thing(30, 38, 34, null, function (b) {
    b.R(-10, 0, 21, 2, tone(TIL, 0)); line(b, -8, -13, 8, 0, tone(IRON, 3), 2); line(b, 7, -13, -9, 0, tone(IRON, 7), 2); line(b, -8, -30, -6, -13, tone(IRON, 8), 2); line(b, 5, -32, 8, -13, tone(IRON, 5), 2);
    poly(b, [-8, -31, 6, -33, 7, -23, -7, -21], function (x, y) { return tone(OXB, x < -5 ? 9 : 7); }); line(b, -8, -31, 5, -33, tone(OXB, 11)); line(b, -7, -22, 6, -24, tone(OXB, 3)); b.R(0, -29, 4, 2, tone(OXB, 5));
    poly(b, [-10, -14, 6, -16, 11, -11, -6, -9], tone(OXB, 8)); line(b, -10, -14, 5, -16, tone(OXB, 11)); line(b, -6, -9, 10, -11, tone(OXB, 3), 2); b.R(-10, -1, 3, 2, tone(IRON, 1)); b.R(8, -1, 3, 2, tone(IRON, 1));
  });
  PROP.trashbit = thing(26, 16, 11, null, function (b) {
    b.R(-9, 1, 9, 1, tone(TIL, 0)); b.R(-9, -4, 9, 5, tone(IRON, 8)); b.R(-9, -4, 8, 1, '#D4DCDC'); b.R(-6, -3, 1, 4, tone(IRON, 4)); b.R(-3, -2, 1, 3, tone(IRON, 5)); b.R(-10, -3, 1, 3, tone(IRON, 5)); b.R(0, -3, 1, 3, tone(IRON, 9)); b.R(-9, 0, 9, 1, tone(IRON, 3));
    b.R(3, 3, 9, 1, tone(TIL, 0)); poly(b, [3, 0, 7, -3, 11, -1, 12, 2, 8, 3, 4, 3], tone(YEL, 8)); b.R(5, -1, 4, 1, tone(YEL, 11)); b.R(7, 1, 4, 1, tone(YEL, 5)); b.R(4, 1, 2, 1, tone(YEL, 11));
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
    h1: { warm: '#FF9440', amb: [0.30, 0.32, 0.42], key: [0.24, 0.27, 0.36], len: 0, cloud: 0.35, wet: 0.6, wallH: 18, cap: 1, expo: 1.5, gainL: 1.25, reach: 1.45, fog: [0.44, 0.50, 0.66], fogA: 0.10, sat: 1.1, bloom: 1, shade: [0.02, 0.03, 0.10] },
    h2: { warm: '#FFC070', amb: [0.33, 0.40, 0.45], key: [0.05, 0.07, 0.09], len: 0, cloud: 0, wet: 1, wallH: 40, cap: 0.5, expo: 1.9, gainL: 0.95, reach: 2.3, fog: [0.36, 0.44, 0.50], fogA: 0.06, sat: 1.08, bloom: 1, shade: [0.02, 0.04, 0.09] },
    h3: { warm: '#FFB060', amb: [0.32, 0.27, 0.48], key: [0.08, 0.07, 0.15], len: 0, cloud: 0, wet: 0, wallH: 34, cap: 0.7, expo: 1.7, gainL: 0.95, reach: 1.7, fog: [0.60, 0.34, 0.66], fogA: 0.12, sat: 1.12, bloom: 1.1, shade: [0.07, 0.01, 0.12] }
  }, lit = '';
  var FLOOR: any = { h1: floorH1, h2: floorH2, h3: floorH3 };
  NEU.stormLook = {
    PROP: PROP, pot: POT,
    floor: function (g, e, d, room) {
      var S = d.S, L = NEU.engineLook && NEU.engineLook.LIT;
      /* the lamps see open ground outdoors and no lighter path tiles, so no light ends in a straight line */
      if (!room.wide) {
        var p = e.v === 'h2' ? 0 : 10, all = p ? [] : room.grid.map(function (r) { return r.replace(/,/g, 't'); }), row = '.'.repeat(room.w + 20);
        while (p && all.length < room.h + 20) all.push(row);
        room.wide = { pad: p, grid: all };
      }
      if (lit !== e.v && L && L.storm) { lit = e.v; Object.assign(L.storm, ROW[lit]); NEU.engineLook.zone('storm').warm = ROW[lit].warm; }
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
