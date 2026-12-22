/* look-descent.js — the way down from the summit. h0-h3: the Sunlit shelf, a ruined bone-pale city above the clouds under a sliver of moon.
   v0-v3: the Ember pass, iron walks hung in a basalt gorge at night; v3 climbs out into a pine wood near home.
   The far view is baked in planes that loop at W px and is drawn as painted; the walkable world is albedo under js/render/light.ts. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {}, P = NEU.plat;
  if (!P || !P.painters) return;
  var W = 960, hash = P.hash, cache: any = {};

  /* ── pixel buffers ── */
  function vn(x, y, n, s) {
    var i = Math.floor(x / n), j = Math.floor(y / n), f = x / n - i, k = y / n - j;
    f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k);
    return (hash(i, j, s) * (1 - f) + hash(i + 1, j, s) * f) * (1 - k) + (hash(i, j + 1, s) * (1 - f) + hash(i + 1, j + 1, s) * f) * k;
  }
  /* the same noise, joined at the seam of a W px loop; nx divides W */
  function vl(x, y, nx, ny, s) {
    var m = W / nx, i = Math.floor(x / nx), j = Math.floor(y / ny), f = x / nx - i, k = y / ny - j, a, c;
    f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k); a = ((i % m) + m) % m; c = (a + 1) % m;
    return (hash(a, j, s) * (1 - f) + hash(c, j, s) * f) * (1 - k) + (hash(a, j + 1, s) * (1 - f) + hash(c, j + 1, s) * f) * k;
  }
  var packed: any = {};
  function K(c) {
    var v = packed[c];
    if (v === undefined) { var n = parseInt(c.slice(1), 16); v = packed[c] = (0xFF000000 | (n & 255) << 16 | (n & 0xFF00) | n >> 16) >>> 0; }
    return v;
  }
  /* every pair of stops gets the step between them */
  function ramp(list) {
    var out = [], i, k, s, a, c, sh;
    for (i = 0; i < list.length; i++) {
      if (i) {
        for (s = '#', a = parseInt(list[i - 1].slice(1), 16), c = parseInt(list[i].slice(1), 16), sh = 16; sh >= 0; sh -= 8) { k = (((a >> sh) & 255) + ((c >> sh) & 255)) >> 1; s += (k < 16 ? '0' : '') + k.toString(16); }
        out.push(s);
      }
      out.push(list[i]);
    }
    return out;
  }
  function tone(r, i) { return r[i < 0 ? 0 : i >= r.length ? r.length - 1 : i | 0]; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function buf(w, h, oy?, loop?) {
    var d = new Uint32Array(w * h), b: any = { w: w, h: h, d: d }; oy = oy || 0;
    b.P = function (x, y, c) { x = Math.floor(x); y = Math.floor(y) + oy; if (loop) x = mod(x, w); if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = K(c); };
    b.R = function (x, y, ww, hh, c) { for (var Y = 0; Y < hh; Y++) for (var X = 0; X < ww; X++) b.P(x + X, y + Y, c); };
    b.at = function (x, y) { x = Math.floor(x); y = Math.floor(y) + oy; if (loop) x = mod(x, w); return x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]; };
    b.each = function (x, y, ww, hh, fn) { for (var Y = y; Y < y + hh; Y++) for (var X = x; X < x + ww; X++) { var c = fn(X, Y); if (c) b.P(X, Y, c); } };
    b.canvas = function () {
      var cv = P.mk(w, h), g = cv.getContext && cv.getContext('2d'), im; cv.__neuStatic = true;
      if (g && g.createImageData && g.putImageData) { im = g.createImageData(w, h); if (im && im.data && im.data.buffer) { new Uint32Array(im.data.buffer, im.data.byteOffset || 0, w * h).set(d); g.putImageData(im, 0, 0); } }
      return cv;
    };
    return b;
  }
  function line(b, x0, y0, x1, y1, c, th?) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), i;
    for (i = 0; i <= n; i++) b.R(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), th || 1, th || 1, c);
  }

  /* cumulus or smoke: spheres in one depth buffer. p = x, y, r, z, ...; q = { r ramp, i middle step, a light swing, g steps from foot to crown, sun, n noise, rim, cut(x) } */
  function balls(b, p, q) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, x, y, n = p.length;
    for (i = 0; i < n; i += 4) { x0 = Math.min(x0, p[i] - p[i + 2]); x1 = Math.max(x1, p[i] + p[i + 2]); y0 = Math.min(y0, p[i + 1] - p[i + 2]); y1 = Math.max(y1, p[i + 1] + p[i + 2]); }
    x0 = Math.floor(x0); y0 = Math.floor(y0); var w = Math.ceil(x1) - x0 + 1, h = Math.ceil(y1) - y0 + 1, z = new Float32Array(w * h).fill(-1e9), s = new Float32Array(w * h), sun = q.sun;
    for (i = 0; i < n; i += 4) {
      var cx = p[i] - x0, cy = p[i + 1] - y0, r = p[i + 2], pz = p[i + 3], lx = sun[0] - p[i], ly = sun[1] - p[i + 1], ln;
      if (!q.flat) { if (lx > W / 2) lx -= W; if (lx < -W / 2) lx += W; ln = Math.sqrt(lx * lx + ly * ly) || 1; lx /= ln; ly = Math.min(ly / ln, -0.45); } else { lx = sun[0]; ly = sun[1]; }
      for (y = Math.max(0, Math.ceil(cy - r)); y <= cy + r && y < h; y++) for (x = Math.max(0, Math.ceil(cx - r)); x <= cx + r && x < w; x++) {
        var nx = (x - cx) / r, ny = (y - cy) / r, m = 1 - nx * nx - ny * ny; if (m <= 0) continue; m = Math.sqrt(m);
        var zz = pz + m * r, o = y * w + x; if (zz > z[o]) { z[o] = zz; s[o] = nx * lx + ny * ly + m * 0.25; }
      }
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; if (z[i] < -1e8 || (q.cut && y + y0 > q.cut(x + x0))) continue;
      var k = q.i + s[i] * q.a + (1 - y / h) * (q.g || 0) + (vn(x + x0, (y + y0) * 1.5, 9, 5) - 0.5) * (q.n || 0);
      if (q.rim && s[i] > 0.1 && (!y || z[i - w] < -1e8)) k += q.rim;
      b.P(x + x0, y + y0, tone(q.r, k));
    }
  }
  /* one towering heap standing on by */
  function heap(b, cx, by, w, h, s, q) {
    var p = [], n = 5 + (w / 11 | 0), i, u, e, y, r, k, lob = [], m;
    for (i = 0; i < 3; i++) lob.push(-0.55 + i * 0.55 + (hash(i, s, 1) - 0.5) * 0.4, i === 1 + (s % 3 - 1) ? 1 : 0.4 + hash(i, s, 2) * 0.35, 0.26 + hash(i, s, 3) * 0.2);
    for (i = 0; i < n; i++) {
      u = i / (n - 1) * 2 - 1; for (e = 0.1, k = 0; k < 9; k += 3) { m = (u - lob[k]) / lob[k + 2]; e = Math.max(e, lob[k + 1] * Math.exp(-m * m)); }
      for (y = 0; y <= h * e; y += r * 0.7) {
        r = Math.max(4, h * 0.17 * (1 - 0.35 * y / h) * (0.65 + hash(i, y | 0, s + 4) * 0.7) + 2);
        p.push(cx + u * w / 2 + (hash(i, y | 0, s + 5) - 0.5) * r, by - y, r, -y * 0.25 + hash(i, y | 0, s + 6) * r * 0.6);
      }
    }
    /* small curls round the big ones */
    for (i = 0, m = p.length; i < m; i += 4) for (k = 0; k < 3; k++) { e = -Math.PI * (0.05 + 0.9 * hash(i, k, s + 7)); r = p[i + 2] * (0.28 + hash(i, k, s + 8) * 0.22); if (r > 2) p.push(p[i] + Math.cos(e) * p[i + 2] * 0.86, p[i + 1] + Math.sin(e) * p[i + 2] * 0.86, r, p[i + 3] + p[i + 2] * 0.42); }
    var o: any = {}; for (k in q) o[k] = q[k];
    o.cut = q.cut || function (x) { return by + (vn(x, by, 14, s) - 0.5) * 6; };
    balls(b, p, o);
  }
  /* a floor of cloud: rows of heaps, back to front, the last row filled to the end of the plane */
  function sea(b, y, rows, r0, gap, s, q, step) {
    for (var j = 0; j < rows; j++) {
      var p = [], x, r, R = r0 * (1 + j * 0.3), o: any = {}, k, i;
      for (x = 0, i = 0; x < W; x += R * 0.62, i++) {
        r = R * (0.55 + hash(i, j, s) * 0.8); var up = (vl(x, j * 40, 120, 40, s + 1) - 0.4) * R * 1.5;
        p.push(x, y + j * gap - up + r * 0.4, r, hash(i, j, s + 2) * r);
        p.push(x + (hash(i, j, s + 3) - 0.5) * R, y + j * gap - up - r * 0.35, r * 0.45, r * 0.8);
        p.push(x + R * 0.3, y + j * gap + R * 0.9, R * 1.05, -R * 0.4);
      }
      for (k in q) o[k] = q[k]; o.i = q.i + j * (step || 0); balls(b, p, o);
      if (j === rows - 1) b.each(0, y + j * gap + R | 0, W, 900, function (x, Y) { return tone(q.r, o.i - q.a - (vl(x, Y, 60, 12, s + 5) > 0.6 ? 0 : 1)); });
    }
  }

  /* ══ the Sunlit shelf ══ */
  var HL: any = {
    h0: { sun: [440, 76, 26], sky: ['#08080B', '#09090E', '#0B0A11', '#0D0C15', '#0F0E19', '#12101D', '#151221', '#19162A', '#251D30'], cloud: ['#0B0A11', '#0F0E17', '#14121D', '#1B1724', '#231E2F', '#2E2739', '#3C3349', '#5C5068'], line: 226 },
    h1: { sun: [190, 72, 22], sky: ['#08080B', '#09090E', '#0B0A11', '#0D0C15', '#0F0E19', '#12101D', '#151221', '#19162A', '#231E34'], cloud: ['#0B0A11', '#0F0E17', '#14121D', '#1B1724', '#231E2F', '#2E2739', '#3C3349', '#5C5068'], line: 240 },
    h2: { sun: [496, 96, 18], sky: ['#08080B', '#09090E', '#0B0A11', '#0D0C15', '#0F0E19', '#12101D', '#151221', '#19162A', '#201E34'], cloud: ['#0B0A11', '#0F0E17', '#14121D', '#1B1724', '#231E2F', '#2E2739', '#3C3349', '#5C5068'], line: 252 },
    h3: { sun: [210, 60, 16], sky: ['#08080B', '#09090E', '#0B0A11', '#0D0C15', '#0F0E19', '#12101D', '#151221', '#19162A', '#1C1C30'], cloud: ['#0B0A11', '#0F0E17', '#14121D', '#1B1724', '#231E2F', '#2E2739', '#3C3349', '#5C5068'], line: 268 }
  };
  function heavenSky(b, L, up) {
    var S = ramp(L.sky), sun = L.sun, n = S.length - 1, inv: any = {}, i, x, y;
    for (i = 0; i <= n; i++) inv[K(S[i])] = i;
    b.each(0, -up, W, 360 + up, function (x, y) {
      var dx = mod(x - sun[0] + W / 2, W) - W / 2, dy = y - sun[1], d = Math.sqrt(dx * dx * 0.3 + dy * dy), a = Math.atan2(dy, dx) * 9, v;
      v = d / 250 + (vl(x, y, 96, 16, 1) - 0.5) * 0.16 + (vl(x, y, 32, 5, 2) - 0.5) * 0.05;
      /* wedges of light between the clouds */
      if (dy < 10 && d < 230 && vn(a, 3, 2, 3) > 0.62) v -= 0.055;
      return tone(S, Math.max(0, (1 - Math.pow(Math.max(0, v), 0.8)) * n));
    });
    /* long bars of high cloud, one step up on their sunny lip, one down below */
    for (i = 0; i < 26; i++) {
      var X = hash(i, 1, 11) * W, Y = -up + hash(i, 2, 11) * (sun[1] + up + 20), len = 40 + hash(i, 3, 11) * 130, th = 2 + hash(i, 4, 11) * 5;
      for (x = 0; x < len; x++) {
        var u = x / len, t = Math.round(th * Math.sin(u * 3.1416) * (0.4 + vn(x, i, 11, 12))), top = Math.round(vn(x, i, 26, 13) * 5);
        for (y = 0; y < t; y++) { var k = inv[b.at(X + x, Y + top + y)]; if (k !== undefined) b.P(X + x, Y + top + y, tone(S, k + (y < 1 + t * 0.4 ? 2 : 1))); }
      }
    }
    for (i = 0; i < 120; i++) { x = hash(i, 5, 11) * W; y = -up + hash(i, 6, 11) * (up + 150); if ((inv[b.at(x, y)] || 0) < 4) { b.P(x, y, i % 4 ? tone(S, 12) : '#C8BCB0'); if (i % 21 === 0) { b.R(x - 1, y, 3, 1, tone(S, 10)); b.R(x, y - 1, 1, 3, tone(S, 10)); b.P(x, y, '#E8DCC8'); } } }
    moon(b, sun[0], sun[1], sun[2], '#17131F');
  }
  /* a dark disc with a thin bone crescent: the only bright thing up there */
  function moon(b, cx, cy, r, dark) {
    b.each(cx - r, cy - r, r * 2 + 1, r * 2 + 1, function (x, y) {
      var d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)), o = Math.sqrt((x - cx + r * 0.34) * (x - cx + r * 0.34) + (y - cy + r * 0.22) * (y - cy + r * 0.22));
      if (d > r) return null;
      return o > r ? (d > r - 2 ? '#E8DCC8' : '#A89CA8') : vn(x, y, 5, 8) > 0.68 ? '#1F1A29' : dark;
    });
  }
  /* a backlit range: ridges fan out from each summit, the sunny flank a step or two up, a hot edge where the sky is bright */
  function crag(b, cx, ty, by, hw, r, i, s, sun, snow?) {
    for (var x = -hw - 4; x <= hw + 4; x++) {
      var u = Math.abs(x) / hw, t = ty + (by - ty) * Math.pow(u, 0.9) + (vn(x + 99, s, 9, s) - 0.5) * 13 * Math.min(1, u * 5) + (vn(x + 99, s, 3, s) - 0.5) * 4;
      for (var y = Math.floor(t); y < by; y++) {
        var f = (y - ty) / (by - ty) + 0.02, q = (x / hw / f + 1) * 3 + (vn(y, s, 13, s + 1) - 0.5) * 1.3 + (vn(x, y, 6, s + 2) - 0.5) * 0.5, j = Math.floor(q), side = (cx + x < sun[0] ? 1 : -1), into = q - j;
        var k = (side > 0 ? 0.9 : -0.7) + (into < 0.5 ? 0.35 : -0.35) * (hash(j, s, 3) < 0.6 ? 1 : 0) + (vn(x * 0.7 + y * 0.5, y * 0.6, 8, s + 4) > 0.66 ? -0.8 : 0) - f * 1.6;
        if (snow && y - t < snow * (0.4 + vn(x, y, 7, s + 5)) * (1 - u)) k += 4;
        if (y - t < 1.5 && Math.abs(cx + x - sun[0]) < 210) k += 2;
        b.P(cx + x, y, tone(r, i + k));
      }
    }
  }
  function heavenFar(b, L) {
    var C = ramp(L.cloud), sun = L.sun, y = L.line, i;
    for (i = 0; i < 7; i++) crag(b, i * 137 + hash(i, 1, 21) * 60, y - 50 - hash(i, 2, 21) * 62, y + 40, 62 + hash(i, 3, 21) * 40, C, 5, i + 22, sun);
    sea(b, y + 4, 3, 9, 9, 31, { r: C, i: 7.5, a: 4.2, sun: sun, n: 1.5, rim: 2 }, -0.4);
  }
  function heavenTowers(b, L, id) {
    var C = ramp(L.cloud), sun = L.sun, y = L.line, n = +id.charAt(1), q = { r: C, i: 4.4, a: 4.8, g: 2, sun: sun, n: 1.6, rim: 2 };
    [[90, 26, 190, 118], [330, 30, 120, 62], [612, 24, 210, 142], [840, 28, 150, 84]].forEach(function (h, i) { heap(b, h[0] + (hash(i, n, 41) - 0.5) * 70, y + h[1], h[2], h[3] * (0.8 + hash(i, n, 42) * 0.4), 43 + i + n * 7, q); });
    /* loose heaps for the way up */
    for (var i = 0; i < 5; i++) heap(b, 300 + hash(i, n, 44) * 600, y - 190 - i * 44, 70 + hash(i, n, 45) * 70, 22 + hash(i, n, 46) * 26, 60 + i + n * 9, q);
    sea(b, y + 30, 2, 15, 15, 47 + n, { r: C, i: 4.6, a: 4, sun: sun, n: 1.6, rim: 2 }, -0.5);
  }
  function heavenNear(b, L, id) {
    var C = ramp(L.cloud), n = +id.charAt(1);
    sea(b, L.line + 92, 2, 22, 26, 71 + n, { r: C, i: 2, a: 3, sun: L.sun, n: 1.8, rim: 2 }, -1);
  }

  /* ══ the Ember pass ══ */
  var BAS = ramp(['#08070B', '#0E0C11', '#151217', '#1F1A20', '#2C252B', '#3D3338', '#5A4A4E']);
  var EMB = ['#1A060C', '#3A0A14', '#5C0C18', '#8A1020', '#A8202C', '#C8323C'];
  var VL: any = {
    v0: { peak: [455, 96, 150], moon: null, sky: ['#050407', '#07050A', '#09060C', '#0C070E', '#100810', '#160912', '#1F0A14', '#2C0C18'] },
    v1: { peak: [300, 58, 214], moon: null, sky: ['#050407', '#07050A', '#09060C', '#0D060C', '#13070E', '#1B0810', '#270912', '#380B16'] },
    v2: { peak: [520, 126, 124], moon: [210, 92, 26], sky: ['#050407', '#07050A', '#09060C', '#0A0810', '#0D0A15', '#120D1C', '#191024', '#22122A'] },
    v3: { peak: [280, 150, 100], moon: [520, 74, 18], sky: ['#050407', '#07050A', '#09060C', '#09070F', '#0C0914', '#100C1A', '#150F22', '#1C132A'] }
  };
  function emberSky(b, L, id, up) {
    var S = ramp(L.sky), n = S.length - 1, p = L.peak, m = L.moon, i, x, y;
    b.each(0, -up, W, 360 + up, function (x, y) {
      var dx = mod(x - p[0] + W / 2, W) - W / 2, dy = y - p[1], d = Math.sqrt(dx * dx * 0.5 + dy * dy), v = (y - 40) / 230;
      v = Math.max(v, 0.85 - d / 210) + (vl(x, y, 96, 16, 3) - 0.5) * 0.18 + (vl(x, y, 32, 5, 4) - 0.5) * 0.06;
      return tone(S, v * n);
    });
    for (i = 0; i < 170; i++) { x = hash(i, 5, 31) * W; y = -up + hash(i, 6, 31) * (up + 130); b.P(x, y, i % 5 ? tone(S, 10) : '#A89CA8'); if (i % 29 === 0) { b.R(x - 1, y, 3, 1, tone(S, 9)); b.R(x, y - 1, 1, 3, tone(S, 9)); b.P(x, y, '#E8DCC8'); } }
    if (m) moon(b, m[0], m[1], m[2], id === 'v3' ? '#141020' : '#160E18');
  }
  /* a cone with its crater lit, runnels of lava and a plume lit from the crater */
  function volcano(b, L, n) {
    var p = L.peak, cx = p[0], ty = p[1], h = p[2], R = ramp(['#0A060B', '#0E070D', '#130910', '#180A13', '#200C17']), i, x, y;
    var base = ty + h + 40, hw = h * 1.5, pl: any = [];
    for (i = 0; i < 26; i++) { var u = i / 25, r = 7 + u * 30 * (0.7 + hash(i, n, 51) * 0.6); pl.push(cx + u * u * h * 0.9 + (hash(i, n, 52) - 0.5) * r, ty - 6 - u * (ty + 20) + (hash(i, n, 53) - 0.5) * r * 0.7, r, hash(i, n, 54) * r); }
    balls(b, pl, { r: ramp(['#09060C', '#0D080F', '#120A12', '#180B15', '#210D18', '#2E0F1B', '#44121F']), i: 2.6, a: 5, g: -6, sun: [-0.2, 0.95], flat: 1, n: 1.6 });
    for (x = -hw; x <= hw; x++) {
      var t = ty + Math.pow(Math.abs(x) / hw, 0.75) * h + (vn(x + 400, n, 7, 55) - 0.5) * 9;
      if (Math.abs(x) < h * 0.12) t = ty + Math.pow(0.12 / 1.5, 0.75) * h + 3 + (vn(x, 2, 4, 56) * 4);
      for (y = Math.floor(t); y < base; y++) {
        var f = (y - ty) / h + 0.05, rib = vn(x / f * 0.5 + 300, y * 0.1, 8, 57 + n), k = (x < 0 ? 1.4 : 3) + (rib > 0.62 ? 1 : rib < 0.36 ? -1 : 0) - (y - ty) / h * 1.4;
        if (y - t < 2 && Math.abs(x) < h * 0.5) k += 2;
        b.P(cx + x, y, tone(R, k));
      }
    }
    /* the mouth and what spills from it */
    var my = Math.floor(ty + Math.pow(0.08, 0.75) * h);
    b.R(cx - h * 0.11, my + 2, h * 0.22, 2, EMB[4]); b.R(cx - h * 0.07, my, h * 0.14, 2, EMB[5]); b.R(cx - h * 0.12, my + 4, h * 0.24, 1, EMB[2]);
    for (i = 0; i < 4; i++) {
      var X = cx + (hash(i, n, 58) - 0.5) * h * 0.16, dir = (i % 2 ? 1 : -1) * (0.3 + hash(i, n, 59) * 0.9), len = h * (0.35 + hash(i, n, 60) * 0.55);
      for (y = 0; y < len; y++) { X += dir * 0.6 + (vn(y, i, 6, 61) - 0.5) * 2.2; var q = y / len; b.R(X, my + 4 + y, q < 0.3 ? 2 : 1, 1, EMB[q < 0.2 ? 4 : q < 0.55 ? 3 : q < 0.8 ? 2 : 1]); }
    }
  }
  /* black keep on a crag: towers, merlons, a few lit slits */
  function keep(b, x, y, s, n) {
    var c = '#040306', e = '#22101C', i, j;
    for (i = -34; i < 34; i++) { var h = 10 + (vn(i + 50, n, 8, 62) * 12) - Math.abs(i) * 0.25; b.R(x + i, y - h, 1, h + 40, c); b.P(x + i, y - h, e); }
    [[-22, 26, 9], [-8, 44, 12], [9, 30, 8], [20, 18, 7]].forEach(function (t, k) {
      var X = x + t[0], H = t[1] * s, w = t[2];
      b.R(X, y - 10 - H, w, H + 10, c); b.R(X + w - 1, y - 10 - H, 1, H, e);
      for (i = -1; i < w + 1; i += 3) b.R(X + i, y - 13 - H, 2, 4, c);
      if (k === 1) for (j = 0; j < 9; j++) b.R(X + 6 - (j >> 1), y - 22 - H + j, 1 + j, 1, c);
      for (j = 0; j < 3; j++) if (hash(k, j, 63 + n) < 0.6) { b.R(X + 2 + (hash(k, j, 64) * (w - 5) | 0), y - 4 - H + j * 10, 1, 3, EMB[4]); }
    });
  }
  /* basalt: a stepped crowd of hexagonal columns; top(x) is the skyline */
  function cols(b, x0, x1, top, bot, r, i, s, seam) {
    var x, w, k, t, X, y;
    for (x = x0, k = 0; x < x1; x += w, k++) {
      w = 6 + (hash(k, s, 71) * 8 | 0); t = Math.floor(top(x + w / 2) / 5) * 5 + (hash(k, s, 72) * 8 | 0);
      for (X = 0; X < w && x + X < x1; X++) {
        var u = X / w, side = u < 0.22 ? 1 : u < 0.68 ? 0 : -1, cham = X < 2 || X > w - 3 ? 1 : 0;
        for (y = t + cham; y < bot; y++) b.P(x + X, y, tone(r, i + side - (y - t > 60 ? 1 : 0) - (X === w - 1 ? 1 : 0)));
        b.P(x + X, t + cham, tone(r, i + 3)); b.P(x + X, t + cham + 1, tone(r, i + 2));
      }
      for (y = t + 9 + (hash(k, s, 73) * 30 | 0); y < bot - 4; y += 22 + (hash(k, y, 74) * 40 | 0)) { b.R(x, y, w, 1, tone(r, i - 2)); b.R(x + 1, y + 1, w - 3, 1, tone(r, i + 1)); }
      if (seam && hash(k, s, 75) < seam) { X = x + 2 + (hash(k, s, 76) * (w - 4) | 0); for (y = t + 6 + (hash(k, s, 77) * 26 | 0), t = y + 8 + hash(k, s, 78) * 34; y < t; y++) { if (hash(k, y, 79) < 0.2) X += hash(y, k, 80) < 0.5 ? -1 : 1; b.P(X, y, EMB[y % 7 < 2 ? 4 : 3]); b.P(X + 1, y, EMB[1]); } }
    }
  }
  function thorn(b, x, y, len, ang, th, s, c, lip) {
    var i, X = x, Y = y;
    for (i = 0; i < len; i++) { X += Math.cos(ang); Y += Math.sin(ang); ang += (vn(i, s, 5, 81) - 0.5) * 0.45; var w = Math.max(1, Math.round(th * (1 - i / len * 0.7))); b.R(X - w / 2, Y, w, 2, c); if (w > 1) b.R(X - w / 2, Y, 1, 2, lip); if (i % 9 === 6 && w < 4) b.R(X + (i % 2 ? w : -w - 1), Y - 1, 2, 1, c); if (th > 2 && i % Math.max(7, len / 4 | 0) === 5) thorn(b, X, Y, len * 0.55 - i * 0.2, ang + (hash(i, s, 82) < 0.5 ? -1 : 1) * (0.6 + hash(i, s, 83) * 0.6), th - 2, s * 3 + i, c, lip); }
  }
  function emberFar(b, L, id) {
    var n = +id.charAt(1);
    volcano(b, L, n);
    keep(b, mod(L.peak[0] + 390, W), 236, 1, n);
    keep(b, mod(L.peak[0] + 640, W), 252, 0.6, n + 5);
    cols(b, 0, W, function (x) { return 238 + (vl(x, 0, 120, 1, 65 + n) - 0.5) * 46; }, 700, ramp(['#0B070D', '#0F0911', '#140B15', '#1C0E1A']), 2, 66 + n, 0);
  }
  function emberSmoke(b, L, id) {
    var n = +id.charAt(1), C = ramp(['#08060B', '#0B070E', '#0F0912', '#150B15', '#1E0E19', '#2C111D', '#421522']), i, p = [], x, r;
    for (x = 0, i = 0; x < W; x += 17, i++) {
      var thick = vl(x, 7, 160, 1, 90 + n); if (thick < 0.32) continue;
      r = 6 + thick * 20 * (0.6 + hash(i, n, 91) * 0.6); p.push(x, 226 + (vl(x, 3, 96, 1, 92) - 0.5) * 34 + (hash(i, n, 93) - 0.5) * r, r, hash(i, n, 94) * r);
    }
    balls(b, p, { r: C, i: 3, a: 5.6, sun: [0.15, 0.96], flat: 1, n: 1.8, rim: 0 });
    for (p = [], x = 0, i = 0; x < W; x += 13, i++) { var hi = vl(x, 9, 120, 1, 97 + n); if (hi < 0.55 || (L.moon && Math.abs(x - L.moon[0]) < 90)) continue; r = 3 + (hi - 0.55) * 36 * (0.6 + hash(i, n, 98)); p.push(x, 74 + (vl(x, 5, 160, 1, 99) - 0.5) * 70 + (hash(i, n, 100) - 0.5) * r * 0.6, r, hash(i, n, 89) * r); }
    balls(b, p, { r: C, i: 1.6, a: 4.4, sun: [0.15, 0.96], flat: 1, n: 2 });
    cols(b, 0, W, function (x) { var v = vl(x, 0, 160, 1, 95 + n); return 318 - Math.pow(v, 2) * 130; }, 800, BAS, 1.2, 96 + n, 0.12);
  }
  function emberNear(b, L, id) {
    var n = +id.charAt(1), i, x, y;
    /* the river, far below: bright lanes between plates of crust */
    b.each(0, 322, W, 420, function (x, y) {
      var v = vl(x, y, 48, 5, 101) + vl(x, y, 16, 3, 102) * 0.5, d = y - 322;
      if (d < 1) return EMB[3];
      var off = Math.abs(v - 0.76);
      return off < 0.022 ? EMB[d < 30 ? 5 : 3] : off < 0.055 ? EMB[1] : '#0A0509';
    });
    cols(b, 0, W, function (x) { var v = vl(x, 0, 120, 1, 103 + n); return v > 0.46 ? 360 - (v - 0.46) * 300 : 420; }, 800, BAS, 0.6, 104 + n, 0.16);
    for (i = 0; i < 5; i++) { x = i * 192 + hash(i, n, 105) * 120; y = 360 - (vl(x, 0, 120, 1, 103 + n) - 0.46) * 300; if (y < 344) thorn(b, x, y + 6, 26 + hash(i, n, 106) * 26, -1.57 + (hash(i, n, 107) - 0.5) * 0.7, 4, i + n * 11 + 3, '#040306', '#1C0E18'); }
  }

  /* ── v3 climbs out of the smoke: violet dusk, pine ridges, one lit window ── */
  function pine(b, x, by, h, c, lit, s) {
    var y, t, w, k = 0, from = 0, len = 5, side;
    for (y = 0; y < h; y++) {
      if (y - from >= len) { from = y; k++; len = 4 + (hash(k, s, 1) * 7 | 0); }
      t = y / h;
      for (side = -1; side <= 1; side += 2) {
        w = Math.round((t * h * 0.26 + 1) * (0.4 + (y - from) / len * 0.6) * (0.75 + hash(k, side, s + 2) * 0.5) + (vn(x + side * 9, y, 2, s) - 0.5) * 2);
        b.R(side < 0 ? x - w : x, by - h + y, w + 1, 1, c);
        if (side < 0 && y - from === len - 1) b.R(x - w, by - h + y, Math.max(1, w * 0.5), 1, lit);
        if (y - from === len - 1 && w > 4) b.R(x + side * w, by - h + y, 1, 3, c);
      }
    }
    b.R(x - 1, by, 3, 6, c);
  }
  function ridge(b, y, amp, s, r, i, th, gap, lit) {
    var x, k;
    function top(x) { return y - (vl(x, 0, 160, 1, s) - 0.5) * amp - (vl(x, 0, 48, 1, s + 1) - 0.5) * amp * 0.3; }
    for (x = 0; x < W; x++) { var t = Math.floor(top(x)); b.R(x, t, 1, 900, r); b.R(x, t, 1, 1, lit); }
    for (x = 0, k = 0; gap && x < W; x += gap * (0.5 + hash(k, s, 3)), k++) pine(b, x | 0, Math.floor(top(x)) + 6, th * (0.55 + hash(k, s, 4) * 0.7) | 0, r, lit, s + k);
  }
  function duskSky(b, up) { emberSky(b, { peak: [700, 250, 0], moon: VL.v3.moon, sky: ['#050409', '#07060D', '#0A0812', '#0E0B18', '#130F1F', '#1A1428', '#221A32', '#2C2240', '#3A2C52'] }, 'v3', up); }
  function duskFar(b) {
    ridge(b, 218, 110, 111, '#181226', 0, 0, 0, '#3A2C52');
    ridge(b, 252, 70, 113, '#110D1C', 0, 20, 11, '#2A2040');
  }
  function duskMid(b) {
    ridge(b, 292, 60, 115, '#0B0913', 0, 42, 22, '#1E1830');
  }
  function duskNear(b) {
    ridge(b, 356, 50, 117, '#050409', 0, 92, 74, '#141022');
    /* home, on its own knoll */
    var x = 500, y = 214, i, w;
    for (i = 0; i < 190; i++) { w = Math.round(46 + i * 0.8 + vn(i, 1, 6, 118) * 8); b.R(x - w, y + 36 + i, w * 2, 1, '#08060D'); if (!i) b.R(x - w, y + 36, w * 2, 1, '#221A32'); }
    pine(b, x - 46, y + 40, 62, '#050409', '#141022', 119); pine(b, x + 52, y + 42, 48, '#050409', '#141022', 120);
    b.R(x - 26, y + 6, 52, 30, '#100B18'); b.R(x - 26, y + 6, 2, 30, '#2A2040');
    for (i = 0; i < 22; i++) { b.R(x - 34 + i * 1.6, y + 7 - i, 68 - i * 3.2, 1, i % 4 ? '#1C1428' : '#3A2C52'); }
    b.R(x + 12, y - 20, 7, 16, '#100B18'); b.R(x + 11, y - 22, 9, 2, '#3A2C52');
    b.R(x - 16, y + 14, 14, 13, '#E8B0A0'); b.R(x - 16, y + 14, 14, 2, '#E8DCC8'); b.R(x - 10, y + 14, 2, 13, '#2A1420'); b.R(x - 16, y + 20, 14, 1, '#2A1420'); b.R(x - 18, y + 27, 18, 2, '#2C1C28');
    b.R(x + 6, y + 18, 11, 18, '#050308'); b.R(x + 14, y + 27, 2, 2, '#E8B0A0');
    b.R(x - 20, y + 37, 24, 1, '#2C1C28'); b.R(x - 16, y + 38, 16, 1, '#1E141E');
  }

  /* ══ planes ══ */
  function planes(key, id) {
    var c = cache[key], L = HL[id] || VL[id];
    if (c) return c;
    function plane(px, py, dr, fn) { var up = Math.ceil(800 * py) + 100, b = buf(W, 360 + up, up, true); fn(b, up); c.push({ cv: b.canvas(), up: up, px: px, py: py, dr: dr }); }
    c = cache[key] = [];
    if (key === 'dusk') {
      plane(0.02, 0.04, 0, function (b, up) { duskSky(b, up); });
      plane(0.06, 0.05, 0, duskFar); plane(0.14, 0.08, 0, duskMid); plane(0.34, 0.14, 0, duskNear);
    } else if (HL[id]) {
      plane(0.02, 0.05, 0, function (b, up) { heavenSky(b, L, up); });
      plane(0.06, 0.10, 0, function (b) { heavenFar(b, L); });
      plane(0.14, 0.18, 0.0012, function (b) { heavenTowers(b, L, id); });
      plane(0.34, 0.40, 0.004, function (b) { heavenNear(b, L, id); });
    } else {
      plane(0.02, 0.05, 0, function (b, up) { emberSky(b, L, id, up); });
      plane(0.06, 0.08, 0, function (b) { emberFar(b, L, id); });
      plane(0.15, 0.13, 0.0015, function (b) { emberSmoke(b, L, id); });
      plane(0.32, 0.07, 0, function (b) { emberNear(b, L, id); });
    }
    return c;
  }
  /* 0 in the gorge, 1 once v3 has climbed out into the wood */
  function duskK(level, camY) { return level.id === 'v3' ? Math.max(0, Math.min(1, (52 - (camY + 180) / 16) / 9)) : 0; }
  function drawPlanes(c, l, camX, camY, level, now, a) {
    var vh = P.view().h, d = Math.max(0, level.h * 16 - vh) - camY, t = P.reduced() ? 0 : now, i, x, q;
    for (i = 0; i < l.length; i++) {
      q = l[i]; x = -mod(camX * q.px + t * q.dr, W) + Math.floor(a.x0 / W) * W;
      for (; x < a.x1; x += W) c.drawImage(q.cv, Math.floor(x), Math.round(d * q.py - q.up + vh - 360));
    }
  }
  function backdrop(c, camX, camY, level, now, a) {
    var k = duskK(level, camY);
    if (k < 1) drawPlanes(c, planes(level.id, level.id), camX, camY, level, now, a);
    if (k > 0) { c.globalAlpha = k; drawPlanes(c, planes('dusk', 'v3'), camX, camY, level, now, a); c.globalAlpha = 1; }
  }

  /* ══ the walkable world (albedo; js/render/light.ts lights it) ══ */
  var MAR = ramp(['#100E13', '#19161D', '#25212A', '#342F39', '#48414D', '#625A66', '#ACA2A4']);
  var DIM = ramp(['#0C0B0F', '#100F14', '#151319', '#1B1920', '#222028', '#2B2832']);
  var SOOT = ramp(['#07060A', '#0B090E', '#100C14', '#16111B', '#1E1723', '#2A1F2E']);
  var IRON = ramp(['#0A090E', '#131117', '#1E1B23', '#2C2832', '#423C4A', '#6A6270']);
  var WOOD = ramp(['#0C080C', '#160F14', '#21181E', '#2E222A', '#403038', '#58444A']);
  var PEAT = ramp(['#0A090F', '#12111A', '#1C1A26', '#282632', '#37343F', '#4C4854']);
  var SCHIST = ramp(['#0A0A12', '#12121E', '#1C1D2C', '#282A3C', '#383C50', '#50566A']);
  var MOSS = ramp(['#0E0C12', '#18151E', '#25202C', '#342D3E', '#4A4056', '#6C6078']);
  var GOLD = ['#1E1828', '#3A3048', '#5C4C78', '#8C74B8'];

  function cell(L, x, y) { return (L.grid[y] || '').charAt(x); }
  function wall(L, x, y) { var ch = cell(L, x, y); return ch === '#' || ch === 'x'; }
  /* [x0, x1 (exclusive), y] for every run of ch; solids only where they have a top */
  function runs(L, ch) {
    var out = [], x, y, x0;
    function is(x, y) { return cell(L, x, y) === ch && (ch !== '#' || cell(L, x, y - 1) !== '#'); }
    for (y = 0; y < L.h; y++) for (x = 0; x < L.w; x++) if (is(x, y)) { for (x0 = x; x < L.w && is(x, y); x++); out.push([x0, x, y]); }
    return out;
  }
  function puffs(b, x, y, w, s) {
    var p = [], i, r, k;
    for (i = 0, k = 0; i < w; i += 4 + r * 1.3 | 0, k++) { r = 2 + Math.pow(hash(k, s, 121), 2) * 6; if (hash(k, s, 123) < 0.14) continue; p.push(x + i + 3, y + hash(k, s, 122) * 3 - (r < 4 ? 1 : 0), r, r * 0.4); p.push(x + i + 3 + r, y + 1, r * 0.6, r); }
    if (p.length) balls(b, p, { r: ramp(['#100E17', '#171420', '#201C2C', '#2C2638', '#403650']), i: 3.6, a: 4.8, sun: [-0.4, -0.9], flat: 1 });
  }
  function vine(b, x, y, n, s, r) {
    for (var i = 0; i < n; i++) { if (hash(i, s, 124) < 0.25) x += hash(s, i, 125) < 0.5 ? -1 : 1; b.P(x, y + i, tone(r, 2)); if (i % 3 === 1) { var d = i % 2 ? 1 : -2; b.R(x + d, y + i, 2, 2, tone(r, 3 + (i % 6 === 1 ? 1 : 0))); b.P(x + d, y + i, tone(r, 4)); } }
  }
  function chain(b, x, y, n, c, hi) { for (var i = 0; i < n; i += 4) { b.R(x, y + i, 1, 3, c); b.R(x + 2, y + i, 1, 3, c); b.P(x + 1, y + i, hi); b.P(x + 1, y + i + 2, c); b.R(x + 1, y + i + 3, 1, 2, c); } }
  function tuft(b, x, y, s, r, flower) {
    for (var i = 0; i < 9; i++) { var h = 2 + (hash(i, s, 126) * (i > 2 && i < 6 ? 5 : 3) | 0); b.R(x + i, y - h, 1, h, tone(r, 2 + (i % 3))); if (flower && h > 3 && hash(i, s, 127) < 0.5) { b.R(x + i - 1, y - h - 1, 3, 1, flower); b.R(x + i, y - h - 2, 1, 3, flower); b.P(x + i, y - h - 1, GOLD[2]); } }
  }

  /* ── one-way ledges: a single bright walking line, a different body every few tiles ── */
  var SUN: any = [
    /* corbelled arches between two brackets: the deepest span, only where there is room */
    function (b, x, y, w, s, room) {
      var half = w / Math.max(1, Math.round(w / 40)), deep = Math.min(22, room - 6), i;
      for (i = 0; i < w; i++) {
        var u = mod(i, half) / half * 2 - 1, d = Math.max(3, Math.round(deep - Math.sqrt(1 - u * u) * (deep - 3)));
        b.R(x + i, y + 4, 1, d, tone(MAR, u < 0 ? 7 : 6)); b.R(x + i, y + 4 + d - 2, 1, 2, tone(MAR, 3)); b.P(x + i, y + 4 + d, tone(MAR, 0));
      }
      b.R(x, y + 5, w, 1, GOLD[2]);
      for (i = 0; i <= w - 3; i += half) { b.R(x + i - (i ? 2 : 0), y + 4, i ? 5 : 3, deep + 2, tone(MAR, 8)); b.R(x + i + 2 - (i ? 2 : 0), y + 4, 1, deep + 2, tone(MAR, 5)); b.R(x + i - (i ? 2 : 0), y + 6 + deep, i ? 5 : 3, 2, GOLD[1]); }
    },
    /* marble lintel: frieze, gold inlay, dentils */
    function (b, x, y, w, s) {
      b.R(x, y + 4, w, 5, tone(MAR, 7)); b.R(x, y + 5, w, 1, GOLD[2]); b.R(x, y + 8, w, 1, tone(MAR, 4));
      for (var i = 2; i < w - 3; i += 8) { b.R(x + i, y + 6, 4, 1, GOLD[2]); b.R(x + i + 3, y + 6, 1, 2, GOLD[1]); b.R(x + i + 1, y + 7, 2, 1, GOLD[1]); }
      for (i = 1; i < w - 3; i += 6) { b.R(x + i, y + 9, 4, 3, tone(MAR, 6)); b.R(x + i, y + 9, 1, 3, tone(MAR, 8)); b.R(x + i + 3, y + 9, 1, 3, tone(MAR, 3)); b.R(x + i, y + 12, 4, 1, tone(MAR, 2)); }
    },
    /* broken slab: ragged underside, cracks, ivy */
    function (b, x, y, w, s) {
      for (var i = 0; i < w; i++) { var d = 5 + Math.round(vn(i, s, 9, 131) * 8 + vn(i, s, 3, 132) * 2); d = Math.min(d, 4 + i * 2, 4 + (w - i) * 2); b.R(x + i, y + 4, 1, d - 3, tone(MAR, vn(i, s, 13, 133) > 0.55 ? 6 : 5)); b.R(x + i, y + d, 1, 2, tone(MAR, 3)); b.P(x + i, y + d + 2, tone(MAR, 0)); }
      for (i = 6; i < w - 6; i += 17) { line(b, x + i, y + 4, x + i + 3, y + 10, tone(MAR, 2)); b.R(x + i + 1, y + 4, 1, 3, tone(MAR, 9)); }
      for (i = 5; i < w - 5; i += 23 + (hash(i, s, 134) * 18 | 0)) vine(b, x + i, y + 4, 9 + (hash(i, s, 135) * 15 | 0), s + i, MOSS);
    },
    /* cornice resting on cloud */
    function (b, x, y, w, s) {
      b.R(x, y + 4, w, 3, tone(MAR, 7)); b.R(x, y + 7, w, 1, tone(MAR, 3));
      puffs(b, x + 3, y + 9, w - 10, s);
    },
    /* planks lashed with gold cord */
    function (b, x, y, w, s) {
      for (var i = 0, k = 0; i < w; i += 11, k++) { var n = Math.min(10, w - i), c = 5 + (hash(k, s, 136) * 2 | 0); b.R(x + i, y + 4, n, 5, tone(WOOD, c)); b.R(x + i, y + 4, 1, 5, tone(WOOD, c + 2)); b.R(x + i, y + 9, n, 1, tone(WOOD, 1)); b.R(x + i + 2, y + 6, n - 5, 1, tone(WOOD, c - 2)); }
      for (i = 8; i < w - 8; i += 33) { b.R(x + i, y + 3, 4, 8, GOLD[1]); b.R(x + i, y + 4, 4, 1, GOLD[3]); b.R(x + i, y + 7, 4, 1, GOLD[2]); b.R(x + i + 1, y + 11, 1, 3 + (hash(i, s, 137) * 4 | 0), '#8A1020'); b.R(x + i + 2, y + 11, 1, 2, '#A8202C'); }
    }
  ];
  var ASH: any = [
    /* suspension span: thin deck, a sagging chain under it, hangers between */
    function (b, x, y, w, s, room) {
      var deep = Math.min(22, room - 6), i;
      b.R(x, y + 4, w, 3, tone(WOOD, 4)); for (i = 0; i < w; i += 6) b.R(x + i, y + 4, 1, 3, tone(WOOD, 1));
      for (i = 0; i < w; i++) { var u = i / w * 2 - 1, d = 7 + Math.round((1 - u * u) * (deep - 7)); b.R(x + i, y + d + 2, 1, 2, tone(IRON, mod(i, 5) < 3 ? 7 : 3)); if (i % 12 === 6) { b.R(x + i, y + 7, 1, d - 5, tone(IRON, 5)); b.R(x + i - 1, y + d + 1, 3, 3, tone(IRON, 8)); } }
      b.R(x, y + 7, 3, 7, tone(IRON, 7)); b.R(x + w - 3, y + 7, 3, 7, tone(IRON, 5));
    },
    /* basalt cornice: column stubs, some with a live seam */
    function (b, x, y, w, s) {
      for (var i = 0, k = 0, n; i < w; i += n, k++) {
        n = Math.min(w - i, 5 + (hash(k, s, 141) * 4 | 0)); var d = 4 + (hash(k, s, 142) * 10 | 0);
        b.R(x + i, y + 4, n, d, tone(BAS, 6)); b.R(x + i, y + 4, 1, d, tone(BAS, 8)); b.R(x + i + n - 1, y + 4, 1, d, tone(BAS, 2)); b.R(x + i + 1, y + 4 + d, n - 2, 2, tone(BAS, 3));
        if (hash(k, s, 143) < 0.2 && d > 6 && n > 3) { b.R(x + i + 2, y + 6, 1, d - 4, EMB[3]); b.P(x + i + 3, y + 6 + (d >> 1), EMB[3]); b.R(x + i + 2, y + d + 2, 1, 2, EMB[2]); }
      }
    },
    /* iron walk: grating, cross braces, a low rail */
    function (b, x, y, w, s) {
      b.R(x, y + 4, w, 3, tone(IRON, 5)); for (var i = 2; i < w - 2; i += 4) b.R(x + i, y + 4, 2, 2, tone(IRON, 1));
      for (i = 0; i < w - 14; i += 16) { line(b, x + i, y + 7, x + i + 15, y + 13, tone(IRON, 4)); line(b, x + i + 15, y + 7, x + i, y + 13, tone(IRON, 3)); }
      for (i = 0; i < w; i += 16) { b.R(x + i, y + 4, 3, 11, tone(IRON, 5)); b.R(x + i, y + 4, 1, 11, tone(IRON, 8)); b.P(x + i + 1, y + 5, tone(IRON, 10)); }
      b.R(x, y + 13, w, 2, tone(IRON, 4)); b.R(x, y + 15, w, 1, tone(IRON, 1));
    },
    /* charred planks hung in chain */
    function (b, x, y, w, s) {
      for (var i = 0, k = 0; i < w; i += 9, k++) { var n = Math.min(8, w - i), d = 5 + (hash(k, s, 144) * 3 | 0), c = 4 + (hash(k, s, 145) * 2 | 0); b.R(x + i, y + 4, n, d, tone(WOOD, c)); b.R(x + i, y + 4, 1, d, tone(WOOD, c + 2)); b.R(x + i + 1, y + 4 + d, n - 2, 1, tone(WOOD, 1)); if (hash(k, s, 146) < 0.18) b.R(x + i + 2, y + 3 + d, n - 4, 1, EMB[2]); }
      for (i = 4; i < w - 6; i += 26) { chain(b, x + i, y + 3, 16, tone(IRON, 3), tone(IRON, 8)); b.R(x + i - 1, y + 3, 5, 3, tone(IRON, 6)); }
    },
    /* obsidian shelf: faceted, violet glints */
    function (b, x, y, w, s) {
      for (var i = 0; i < w; i++) {
        var f = Math.floor((i + hash(s, 0, 147) * 9) / 13), u = mod(i + hash(s, 0, 147) * 9, 13), d = Math.min(Math.round(12 - Math.abs(u - 6) * (0.6 + hash(f, s, 148))), 4 + i, 4 + w - i);
        if (d < 1) continue;
        b.R(x + i, y + 4, 1, d, tone(BAS, u < 6 ? 6 : 3)); b.P(x + i, y + 4 + d, tone(BAS, 1));
        if (u < 5 && d > 6) b.P(x + i, y + 9 - (u | 0), '#5C4C78');
      }
    }
  ];
  /* v3's wood: split logs under moss */
  function logs(b, x, y, w, s, kind) {
    if (kind === 1) {
      /* roots clutching a mossed rock */
      for (var q = 0; q < w; q++) { var d = Math.min(4 + Math.round(vn(q, s, 11, 156) * 9 + vn(q, s, 3, 157) * 2), 3 + q * 2, 3 + (w - q) * 2); b.R(x + q, y + 4, 1, d, tone(SCHIST, vn(x + q, s, 7, 158) > 0.55 ? 8 : 7)); b.R(x + q, y + 4 + d, 1, 2, tone(SCHIST, 4)); }
      for (q = 7; q < w - 10; q += 17) { line(b, x + q, y + 4, x + q + 4, y + 12, tone(PEAT, 7), 2); line(b, x + q + 4, y + 12, x + q + 1, y + 19, tone(PEAT, 5)); }
    } else if (kind === 2) {
      /* old boardwalk on corbelled beams */
      for (var p = 0; p < w; p += 8) { var c2 = 5 + (hash(p, s, 159) * 3 | 0); b.R(x + p, y + 4, Math.min(7, w - p), 5, tone(PEAT, c2)); b.R(x + p, y + 4, 1, 5, tone(PEAT, c2 + 2)); }
      for (p = 5; p < w - 12; p += 28) { line(b, x + p - 4, y + 9, x + p + 2, y + 17, tone(PEAT, 4), 2); line(b, x + p + 12, y + 9, x + p + 6, y + 17, tone(PEAT, 3), 2); b.R(x + p + 2, y + 9, 4, 12, tone(PEAT, 6)); b.R(x + p + 2, y + 9, 1, 12, tone(PEAT, 9)); b.R(x + p + 1, y + 21, 6, 2, tone(MOSS, 3)); }
    } else for (var i = 0, k = 0, n; i < w; i += n, k++) {
      n = Math.min(w - i, 26 + (hash(k, s, 151) * 30 | 0)); var c = 5 + (hash(k, s, 152) * 2 | 0);
      b.R(x + i, y + 4, n, 7, tone(PEAT, c)); b.R(x + i, y + 4, n, 1, tone(PEAT, c + 2)); b.R(x + i, y + 10, n, 1, tone(PEAT, 2)); b.R(x + i + 2, y + 11, n - 4, 1, tone(PEAT, 0));
      for (var j = 7; j < n - 6; j += 9) b.R(x + i + j, y + 6 + (j % 3), 5, 1, tone(PEAT, c - 3));
      if (n > 9) { b.R(x + i + n - 6, y + 5, 5, 5, tone(PEAT, 8)); b.R(x + i + n - 5, y + 6, 3, 3, tone(PEAT, 5)); b.P(x + i + n - 4, y + 7, tone(PEAT, 9)); }
    }
    for (i = 0; i < w; i++) { var m = Math.round(vn(x + i, s, 6, 153) * 6 - 2); if (m > 0) b.R(x + i, y + 3, 1, m, tone(MOSS, 4)); if (m > 2) b.P(x + i, y + 3 + m, tone(MOSS, 2)); }
    for (i = 9; i < w - 6; i += 19 + (hash(i, s, 154) * 20 | 0)) vine(b, x + i, y + 10, 4 + (hash(i, s, 155) * 9 | 0), i + s, MOSS);
  }
  function room(L, x, w, ty) {
    var k, i;
    for (k = 1; k < 4; k++) for (i = x >> 4; i < (x + w + 15) >> 4; i++) if (cell(L, i, ty + k) === '=' || cell(L, i, ty + k) === '#') return k * 16;
    return 48;
  }
  /* what dangles where nothing is below */
  function hanger(b, x, y, n, evil, s) {
    var k = (hash(s, n, 158) * 3) | 0, i;
    if (!evil) {
      if (k === 0) { for (i = 0; i < n * 0.6; i++) { b.R(x - 4, y + i, 8, 1, tone(MAR, 4)); b.R(x - 4, y + i, 2, 1, tone(MAR, 7)); b.R(x + 1, y + i, 1, 1, tone(MAR, 2)); } for (i = -4; i < 4; i++) b.R(x + i, y + Math.round(n * 0.6), 1, 1 + (hash(i, s, 159) * 6 | 0), tone(MAR, 4)); }
      else if (k === 1) for (i = -2; i <= 2; i++) vine(b, x + i * 4, y, n * (0.5 + hash(i, s, 160) * 0.5) | 0, s + i, MOSS);
      else { b.R(x, y, 1, n - 12, GOLD[0]); b.R(x - 3, y + n - 13, 7, 2, GOLD[2]); b.R(x - 4, y + n - 11, 9, 7, GOLD[1]); b.R(x - 3, y + n - 10, 2, 5, GOLD[3]); b.R(x - 5, y + n - 4, 11, 2, GOLD[2]); b.R(x - 1, y + n - 2, 3, 2, GOLD[0]); }
    } else if (k === 0) { for (i = -5; i < 5; i++) { var d = Math.round(n * (1 - Math.abs(i + 0.5) / 6) * (0.6 + hash(i, s, 159) * 0.4)); b.R(x + i, y, 1, d, tone(BAS, i < -1 ? 7 : i < 2 ? 5 : 3)); } }
    else if (k === 1) { chain(b, x - 1, y, n - 14, tone(IRON, 3), tone(IRON, 8)); b.R(x - 5, y + n - 14, 11, 2, tone(IRON, 7)); for (i = -5; i <= 5; i += 5) b.R(x + i, y + n - 12, 1, 11, tone(IRON, 6)); b.R(x - 5, y + n - 2, 11, 2, tone(IRON, 5)); b.R(x - 2, y + n - 9, 4, 4, EMB[3]); }
    else { chain(b, x - 1, y, n - 4, tone(IRON, 3), tone(IRON, 8)); b.R(x - 2, y + n - 5, 5, 2, tone(IRON, 8)); b.R(x + 2, y + n - 8, 1, 4, tone(IRON, 7)); }
  }
  function ledge(b, L, r, evil) {
    var caps: any = [], x0 = r[0] * 16, x1 = r[1] * 16, y = r[2] * 16, wood = L.id === 'v3' && r[2] < 46, set = evil ? ASH : SUN, x, w, k, last = -1, s = r[0] * 7 + r[2] * 13 + +L.id.charAt(1) * 101;
    for (x = x0, k = 0; x < x1; x += w, k++) {
      w = 48 + (hash(k, s, 161) * 4 | 0) * 16; if (x1 - x - w < 40) w = x1 - x;
      var space = room(L, x, w, r[2]), from = space > 16 ? 0 : 1, st = from + ((hash(k, s, 162) * (set.length - from)) | 0); if (st === last) st = from + (st - from + 1) % (set.length - from); last = st;
      if (wood) logs(b, x, y, w, s + k, (hash(k, s, 162) * 3) | 0); else set[st](b, x, y, w, s + k, space);
      if (k) { b.R(x - 1, y + 4, 2, 6, tone(evil ? BAS : MAR, 1)); }
      caps.push(x, w, wood ? 0 : st);
      if (!wood && space > 32 && hash(k, s, 156) < 0.55) hanger(b, x + 14 + (hash(k, s, 157) * (w - 28) | 0), y + 9, Math.min(space - 14, 34), evil, s + k);
    }
    /* the walking line, whole and exactly as long as the collision; its colour is the material of the span */
    var top = wood ? ['#C8BCB0', MOSS[8], MOSS[5]] : evil ? ['#E8C4C0', '#6C4450', '#2C252B'] : ['#F4ECDC', tone(MAR, 11), tone(MAR, 8)];
    b.R(x0, y - 1, x1 - x0, 1, '#1A1030'); b.R(x0, y + 4, x1 - x0, 1, '#2A1C40');
    for (k = 0; k < caps.length; k += 3) {
      var cap = wood ? top : evil ? [null, null, ['#D8C8D4', tone(IRON, 9), tone(IRON, 5)], ['#D4ACA4', tone(WOOD, 9), tone(WOOD, 5)], ['#CCB4E4', tone(BAS, 8), tone(BAS, 3)]][caps[k + 2]] : caps[k + 2] === 4 ? ['#D8C8BC', tone(WOOD, 10), tone(WOOD, 6)] : null;
      if (evil && !wood && caps[k + 2] === 0) cap = ['#D4ACA4', tone(WOOD, 9), tone(WOOD, 5)];
      cap = cap || top;
      b.R(caps[k], y, caps[k + 1], 1, cap[0]); b.R(caps[k], y + 1, caps[k + 1], 2, cap[1]); b.R(caps[k], y + 3, caps[k + 1], 1, cap[2]);
    }
    for (x = x0 + 19; x < x1 - 8; x += 29 + (hash(x, s, 163) * 30 | 0)) b.R(x, y + 1, 1, 3, top[2]);
    /* ends: a capital or bracket, never past the collision */
    [[x0, 1], [x1, -1]].forEach(function (e, i) {
      var X = e[0], d = e[1], R = wood ? WOOD : evil ? IRON : MAR, c = wood ? 7 : evil ? 6 : 9, j;
      function px(dx, dy, ww, hh, col) { b.R(d > 0 ? X + dx : X - dx - ww, y + dy, ww, hh, col); }
      px(0, 0, 4, 13, tone(R, c)); px(0, 0, 4, 1, top[0]); px(0, 1, 1, 12, '#1A1030'); px(4, 4, 1, 9, tone(R, 1));
      for (j = 0; j < 6; j++) px(4, 5 + j, 6 - j, 1, tone(R, c - 2));
      if (!evil && !wood) { px(1, 5, 3, 1, GOLD[2]); px(1, 7, 2, 2, GOLD[2]); px(0, 13, 6, 2, tone(MAR, 6)); if (hash(i, s, 164) < 0.55) vine(b, d > 0 ? X + 3 : X - 4, y + 15, 7 + (hash(i, s, 165) * 14 | 0), s + i, MOSS); }
      if (evil && !wood) { px(1, 3, 2, 2, tone(IRON, 10)); px(1, 10, 2, 2, tone(IRON, 10)); }
    });
    if (!evil) for (x = x0 + 14; x < x1 - 20; x += 44 + (hash(x, s, 166) * 60 | 0)) tuft(b, x, y - 1, x + s, MOSS, hash(x, s, 167) < 0.55 ? (hash(x, s, 168) < 0.5 ? '#E8DCC8' : '#B892FF') : null);
    if (wood) for (x = x0 + 10; x < x1 - 12; x += 26 + (hash(x, s, 169) * 30 | 0)) tuft(b, x, y - 1, x + s, MOSS, null);
  }

  /* ── what hangs or stands behind the ledges: always darker and flatter than a floor ── */
  function column(b, x, y0, y1, r, broken) {
    for (var i = -6; i < 6; i++) {
      var top = broken ? y0 + Math.round(vn(i + x, 1, 4, 171) * 10) : y0, u = i < -4 ? 5 : i < -2 ? 4 : i < 1 ? 3 : i < 3 ? 2 : 1;
      b.R(x + i, top, 1, y1 - top, tone(r, u - (mod(i, 3) === 2 ? 1 : 0)));
    }
    if (!broken) { b.R(x - 9, y0, 18, 3, tone(r, 5)); b.R(x - 8, y0 + 3, 16, 2, tone(r, 2)); b.R(x - 7, y0 + 5, 14, 1, tone(r, 4)); }
    b.R(x - 8, y1 - 5, 16, 2, tone(r, 4)); b.R(x - 9, y1 - 3, 18, 3, tone(r, 2));
    for (var y = y0 + 26; y < y1 - 12; y += 30) { b.R(x - 6, y, 12, 1, tone(r, 0)); b.R(x - 5, y + 1, 9, 1, tone(r, 5)); }
  }
  function post(b, x, y0, y1) {
    b.R(x - 3, y0, 2, y1 - y0, tone(SOOT, 5)); b.R(x + 2, y0, 2, y1 - y0, tone(SOOT, 3));
    for (var y = y0; y < y1 - 8; y += 14) { line(b, x - 2, y, x + 2, y + 13, tone(SOOT, 4)); line(b, x + 2, y, x - 2, y + 13, tone(SOOT, 3)); b.R(x - 4, y, 9, 1, tone(SOOT, 5)); }
  }
  function supports(b, L, list, evil) {
    var i, k, x, y, y1;
    for (i = 0; i < list.length; i++) {
      var r = list[i];
      for (k = 0; k < 2; k++) {
        if (hash(r[2], k, 172 + +L.id.charAt(1)) > (evil ? 0.4 : 0.34)) continue;
        x = k ? r[1] - 3 : r[0] + 2; y = r[2] * 16;
        for (y1 = r[2] + 2; y1 < L.h && cell(L, x, y1) !== '=' && cell(L, x, y1) !== '#'; y1++);
        y1 = Math.min(y1 * 16, y + 144);
        if (evil) { if (L.id === 'v3' && r[2] < 46) { for (var q = y + 8; q < y1; q++) { var hw = 4 + Math.round(vn(q, x, 9, 175) * 2); b.R(x * 16 + 8 - hw, q, hw * 2, 1, tone(SOOT, 3)); b.R(x * 16 + 8 - hw, q, 2, 1, tone(SOOT, 5)); if (vn(q, x, 5, 176) > 0.68) b.R(x * 16 + 8 - hw + 2, q, 3, 1, tone(SOOT, 1)); } } else post(b, x * 16 + 8, y + 8, y1); }
        else column(b, x * 16 + 8, y + 10, y1, DIM, y1 === y + 144);
      }
      if (evil && hash(r[2], 9, 173) < 0.6) for (k = 0; k < 2; k++) { x = k ? r[1] * 16 - 12 : r[0] * 16 + 8; y = 24 + (hash(r[2], k, 174) * 30 | 0); chain(b, x, r[2] * 16 - y, y, tone(IRON, 2), tone(IRON, 6)); }
    }
  }
  function arch(b, cx, by, hw, h, th, r, ruin) {
    var x, y, spring = by - h + hw;
    for (x = -hw - th; x <= hw + th; x++) {
      if (ruin && x > hw * ruin) { if (x < hw) continue; }
      for (y = by - h - th; y < by; y++) {
        var d = y < spring ? Math.sqrt(x * x + (y - spring) * (y - spring)) : Math.abs(x);
        if (d < hw || d > hw + th) continue;
        var joint = y < spring ? mod(Math.atan2(y - spring, x) * (hw + th) / 9, 1) < 0.12 : mod(y, 12) < 1;
        b.P(cx + x, y, joint ? tone(r, 0) : tone(r, d < hw + 2 ? 4 : d > hw + th - 2 ? (x < 0 ? 5 : 3) : 2));
      }
    }
  }
  /* one thing per level that the eye can name; lamps: [x, y, radius, power, colour] */
  var LAND: any = {
    h0: function (b, L, g, lamps) {
      /* the old gate of the city, its right shoulder fallen */
      arch(b, 392, g, 54, 168, 20, DIM, 0.45);
      column(b, 310, g - 190, g, DIM, false); column(b, 480, g - 116, g, DIM, true);
      b.R(384, g - 196, 16, 22, tone(DIM, 4)); b.R(387, g - 190, 10, 10, GOLD[2]); b.R(390, g - 187, 4, 4, GOLD[3]);
    },
    h1: function (b, L, g, lamps) {
      /* bell tower */
      var x = 560, top = g - 300, i;
      for (i = -30; i < 30; i++) b.R(x + i, top + 70, 1, g - top - 70, tone(DIM, i < -24 ? 5 : i < 8 ? 3 : 2));
      for (i = top + 84; i < g - 8; i += 16) { b.R(x - 30, i, 60, 1, tone(DIM, 0)); for (var j = (i / 16 & 1) * 10; j < 58; j += 20) b.R(x - 29 + j, i + 1, 1, 15, tone(DIM, 1)); }
      for (i = top + 110; i < g - 40; i += 64) { arch(b, x, i + 30, 6, 28, 4, DIM, 0); b.R(x - 6, i + 8, 13, 22, tone(DIM, 0)); }
      column(b, x - 26, top + 22, top + 70, DIM, false); column(b, x + 26, top + 22, top + 70, DIM, false);
      b.R(x - 38, top + 70, 76, 6, tone(DIM, 5)); b.R(x - 36, top + 76, 72, 3, tone(DIM, 1)); b.R(x - 38, top + 16, 76, 6, tone(DIM, 4));
      for (i = 0; i < 26; i++) b.R(x - 34 + i * 1.3, top + 16 - i, 68 - i * 2.6, 1, i % 5 ? tone(DIM, 2) : tone(DIM, 4));
      b.R(x - 1, top - 20, 2, 12, GOLD[2]); b.R(x - 1, top + 22, 2, 8, tone(IRON, 4));
      for (i = 0; i < 22; i++) { var w = i < 4 ? 5 + i * 2 : i > 17 ? 13 + (i - 17) * 2 : 12 + (i >> 3); b.R(x - w, top + 30 + i, w * 2, 1, GOLD[i > 19 ? 1 : 2]); b.R(x - w, top + 30 + i, 3, 1, GOLD[3]); b.R(x + w - 4, top + 30 + i, 4, 1, GOLD[0]); }
      b.R(x - 2, top + 52, 4, 6, GOLD[1]);
      lamps.push(x, top + 56, 90, 0.3, '#B892FF');
    },
    h2: function (b, L, g, lamps) {
      /* an aqueduct crosses the whole drop */
      var y = 41 * 16, x, i;
      for (x = -40; x < 800; x += 112) { arch(b, x, y + 96, 42, 76, 12, DIM, x === 408 ? 0.2 : 0); column(b, x + 56, y + 70, g, DIM, false); }
      for (i = 0; i < 768; i++) if (i < 420 || i > 470) { b.R(i, y, 1, 4, tone(DIM, 5)); b.R(i, y + 4, 1, 14, tone(DIM, mod(i, 26) < 1 ? 1 : 3)); b.R(i, y + 18, 1, 3, tone(DIM, 1)); }
      /* what is left of its water */
      for (i = 0; i < 150; i++) { b.R(421, y + 8 + i, 2, 1, mod(i, 11) < 5 ? '#4A4264' : '#342D48'); if (i % 7 === 0) b.P(424 + (i % 3), y + 10 + i, '#8C80A8'); }
    },
    h3: function (b, L, g, lamps) {
      /* the moon shrine at the head of the climb */
      var x = 408, y = 13 * 16, i, a;
      for (i = -3; i <= 3; i++) column(b, x + i * 34, y - 56 + Math.abs(i) * 6, y + 40, DIM, Math.abs(i) === 3);
      b.R(x - 90, y + 40, 180, 8, tone(DIM, 4)); b.R(x - 80, y + 48, 160, 6, tone(DIM, 2)); b.R(x - 112, y - 66, 224, 10, tone(DIM, 4)); b.R(x - 112, y - 56, 224, 3, tone(DIM, 1));
      for (i = 0; i < 46; i++) { var w = Math.round(Math.sqrt(1 - (i / 46) * (i / 46)) * 96); b.R(x - w, y - 66 - i, w * 2, 1, tone(DIM, i % 11 ? 3 : 1)); b.R(x - w, y - 66 - i, w >> 2, 1, tone(DIM, 5)); b.R(x - w, y - 66 - i, 2, 1, tone(MAR, 9)); if (i < 42) for (a = -2; a <= 2; a++) b.R(x + Math.round(a * w * 0.36), y - 66 - i, 1, 1, a < 0 ? GOLD[2] : GOLD[1]); }
      b.R(x - 14, y - 118, 28, 8, tone(DIM, 4)); b.R(x - 14, y - 119, 28, 1, tone(MAR, 9)); for (i = -10; i < 12; i += 7) b.R(x + i, y - 116, 3, 6, tone(DIM, 0));
      /* a crescent finial: no sun anywhere on the shelf */
      for (i = -17; i <= 17; i++) { var v = Math.round(Math.sqrt(289 - i * i)), cut = Math.abs(i + 4) < 15 ? x + 8 - Math.round(Math.sqrt(225 - (i + 4) * (i + 4))) : x + v + 1; b.R(x - v, y - 134 + i, cut - x + v, 1, GOLD[i < -5 ? 3 : i < 6 ? 2 : 1]); }
      column(b, 150, g - 90, g, DIM, true); column(b, 650, g - 130, g, DIM, true);
    },
    v0: function (b, L, g, lamps) {
      /* the dead forge */
      var x = 470, i, y;
      for (i = -44; i < 44; i++) b.R(x + i, g - 74, 1, 74, tone(SOOT, i < -38 ? 5 : i < 14 ? 3 : 2));
      for (i = -15; i < 15; i++) b.R(x + 16 + i, g - 250, 1, 180, tone(SOOT, i < -10 ? 5 : i < 6 ? 3 : 2));
      for (y = g - 250; y < g - 70; y += 26) { b.R(x, y, 32, 3, tone(IRON, 5)); b.R(x, y + 3, 32, 1, tone(IRON, 1)); }
      for (y = g - 74; y < g; y += 12) { b.R(x - 44, y, 88, 1, tone(SOOT, 0)); for (i = (y / 12 & 1) * 9; i < 86; i += 18) b.R(x - 43 + i, y + 1, 1, 11, tone(SOOT, 0)); }
      b.R(x - 48, g - 80, 96, 6, tone(SOOT, 5)); b.R(x - 2, g - 256, 36, 8, tone(IRON, 6));
      arch(b, x - 16, g, 17, 40, 6, SOOT, 0);
      for (y = 0; y < 30; y++) { var w = y < 17 ? Math.round(Math.sqrt(289 - (17 - y) * (17 - y))) : 17; b.R(x - 16 - w + 1, g - 40 + 6 + y, w * 2 - 2, 1, EMB[y < 8 ? 0 : y < 16 ? 1 : y < 22 ? 2 : y < 26 ? 3 : 4]); }
      for (i = -26; i < -6; i += 5) b.R(x + i, g - 34, 2, 34, tone(IRON, 2));
      lamps.push(x - 16, g - 14, 90, 0.9, '#A8202C');
    },
    v1: function (b, L, g, lamps) {
      /* the hanged tree */
      thorn(b, 430, g, 250, -1.62, 22, 7, tone(SOOT, 2), tone(SOOT, 5));
      thorn(b, 424, g - 40, 130, -2.5, 9, 19, tone(SOOT, 2), tone(SOOT, 5));
      thorn(b, 436, g - 90, 150, -0.6, 10, 31, tone(SOOT, 2), tone(SOOT, 5));
      for (var i = 0; i < 3; i++) thorn(b, 430, g - 4, 46, i === 0 ? 3.0 : i === 1 ? 0.1 : 2.6, 7, 41 + i, tone(SOOT, 2), tone(SOOT, 5));
    },
    v2: function (b, L, g, lamps) {
      /* the watch gate and its cage */
      var x, y, i;
      for (x = 300; x <= 520; x += 220) {
        for (i = -24; i < 24; i++) b.R(x + i, g - 230, 1, 230, tone(SOOT, i < -18 ? 5 : i < 6 ? 3 : 2));
        for (y = g - 218; y < g; y += 14) { b.R(x - 24, y, 48, 1, tone(SOOT, 0)); for (i = (y / 14 & 1) * 8; i < 46; i += 16) b.R(x - 23 + i, y + 1, 1, 13, tone(SOOT, 1)); }
        b.R(x - 30, g - 238, 60, 8, tone(SOOT, 5)); for (i = -30; i < 30; i += 14) b.R(x + i, g - 250, 8, 12, tone(SOOT, 4));
        for (y = g - 190; y < g - 40; y += 70) { b.R(x - 3, y, 6, 16, tone(SOOT, 0)); b.R(x - 1, y + 3, 2, 11, EMB[4]); lamps.push(x, y + 8, 48, 0.5, '#A8202C'); }
      }
      for (i = 324; i < 496; i++) { y = g - 204 + Math.round(Math.sin((i - 324) / 172 * 3.1416) * 22); b.R(i, y, 1, 2, tone(IRON, mod(i, 6) < 3 ? 6 : 3)); }
      chain(b, 409, g - 182, 40, tone(IRON, 3), tone(IRON, 8));
      b.R(396, g - 142, 28, 3, tone(IRON, 7)); b.R(400, g - 146, 20, 4, tone(IRON, 5)); for (i = 397; i < 424; i += 6) b.R(i, g - 139, 2, 34, tone(IRON, 5)); b.R(396, g - 105, 28, 4, tone(IRON, 6));
    },
    v3: function (b, L, g, lamps) {
      /* a waymarker where the wood begins, and the trees themselves */
      var i, x;
      [[60, 44, 190], [736, 44, 230], [690, 26, 150], [90, 20, 130], [250, 12, 110]].forEach(function (t, k) { pine(b, t[0], t[1] * 16 + 40, t[2], k > 2 ? '#2A2450' : '#1E1A40', '#4A3C6C', 181 + k); });
      x = 150; var y = 14 * 16;
      b.R(x - 2, y - 36, 4, 44, tone(WOOD, 4)); b.R(x - 2, y - 36, 1, 44, tone(WOOD, 7)); b.R(x - 8, y - 40, 16, 4, tone(WOOD, 6)); b.R(x - 6, y - 36, 12, 12, tone(IRON, 3)); b.R(x - 4, y - 34, 8, 8, '#E8DCC8'); b.R(x - 1, y - 34, 2, 8, tone(IRON, 3));
      lamps.push(x, y - 30, 80, 0.7, '#D8C0D8');
      thorn(b, 600, g, 120, -1.6, 10, 57, tone(SOOT, 2), tone(SOOT, 5));
    }
  };

  /* ── solid ground and blocks: a lit lip, then a built face ── */
  function marble(b, x0, x1, y, d, s) {
    var x, k, w, X;
    b.R(x0, y, x1 - x0, d, tone(MAR, 5));
    b.R(x0, y + 4, x1 - x0, 5, tone(MAR, 7)); b.R(x0, y + 9, x1 - x0, 2, tone(MAR, 2)); b.R(x0, y + 11, x1 - x0, 2, GOLD[1]); b.R(x0, y + 13, x1 - x0, 2, tone(MAR, 3));
    for (X = x0 + 3; X < x1 - 6; X += 10) b.R(X, y + 5, 5, 3, tone(MAR, 4));
    if (d <= 16) { puffs(b, x0 + 4, y + 17, x1 - x0 - 10, s); return; }
    /* blind arches between pilasters */
    for (x = x0, k = 0; x < x1; x += w, k++) {
      w = Math.min(x1 - x, 80);
      if (w > 44) {
        for (var yy = y + 19; yy < y + d; yy++) { var hw = Math.min((w >> 1) - 13, Math.round(Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, y + 42 - yy) / 24, 2))) * ((w >> 1) - 13))); if (hw > 0) { b.R(x + (w >> 1) - hw, yy, hw * 2, 1, tone(MAR, 2)); b.R(x + (w >> 1) - hw, yy, 3, 1, tone(MAR, 0)); b.R(x + (w >> 1) + hw - 2, yy, 2, 1, tone(MAR, 8)); } }
        if (hash(k, s, 191) < 0.6) vine(b, x + 20 + (hash(k, s, 192) * (w - 40) | 0), y + 15, 16 + (hash(k, s, 193) * 24 | 0), s + k, MOSS);
      }
      b.R(x, y + 15, 8, d - 15, tone(MAR, 6)); b.R(x, y + 15, 2, d - 15, tone(MAR, 8)); b.R(x + 7, y + 15, 1, d - 15, tone(MAR, 2)); b.R(x - 1, y + 15, 10, 3, tone(MAR, 8));
    }
    for (X = x0 + 7; X < x1 - 8; X += 61) { line(b, X, y + 16, X + 5, y + 30, tone(MAR, 2)); line(b, X + 5, y + 30, X + 2, y + 44, tone(MAR, 2)); }
  }
  function basalt(b, x0, x1, y, d, s) {
    var keepP = b.P, X;
    b.R(x0, y, x1 - x0, d, tone(BAS, 3));
    cols(b, x0, x1, function () { return y + 3; }, y + d, BAS, 5, s, d > 16 ? 0.28 : 0);
    b.R(x0, y + 3, x1 - x0, 6, tone(BAS, 7)); b.R(x0, y + 3, x1 - x0, 1, tone(BAS, 9)); b.R(x0, y + 9, x1 - x0, 2, tone(BAS, 1));
    for (X = x0 + 5; X < x1 - 8; X += 18) { b.R(X, y + 5, 3, 3, tone(IRON, 7)); b.P(X, y + 5, tone(IRON, 10)); }
  }
  function ground(b, L, r, evil) {
    var x0 = r[0] * 16, x1 = r[1] * 16, y = r[2] * 16, d, s = r[0] + r[2] * 3 + +L.id.charAt(1) * 7, x, wood = L.id === 'v3' && r[2] < 46;
    for (d = 1; wall(L, r[0], r[2] + d); d++);
    d *= 16;
    if (wood) {
      b.R(x0, y, x1 - x0, d, tone(SOOT, 5));
      for (x = x0 + 4; x < x1 - 10; x += 14) { var h = 6 + (hash(x, s, 194) * 6 | 0); b.R(x, y + d - 3, 9, 2, tone(BAS, 3)); b.R(x, y + 6, 10, h - 4, tone(BAS, 5)); b.R(x, y + 6, 10, 1, tone(BAS, 8)); }
      for (x = x0; x < x1; x++) { var m = 4 + Math.round(vn(x, s, 7, 195) * 7); b.R(x, y, 1, m, tone(MOSS, 5)); b.P(x, y + m, tone(MOSS, 2)); }
      for (x = x0 + 6; x < x1 - 6; x += 13) vine(b, x, y + d - 4, 4 + (hash(x, s, 196) * 12 | 0), s + x, MOSS);
    } else (evil ? basalt : marble)(b, x0, x1, y, d, s);
    var below = L.h * 16 - y - d;
    if (below > 0 && r[2] > L.h - 8) for (x = x0 + 40; x < x1 - 30; x += 128) {
      if (evil) { post(b, x, y + d, y + d + below); post(b, x + 30, y + d, y + d + below); }
      else { column(b, x + 15, y + d + 8, y + d + below + 12, DIM, false); }
    }
    b.R(x0, y - 1, x1 - x0, 1, '#1A1030'); b.R(x0, y, x1 - x0, 1, wood ? '#C8BCB0' : evil ? '#E8C4C0' : '#F4ECDC'); b.R(x0, y + 1, x1 - x0, 2, wood ? MOSS[8] : tone(evil ? BAS : MAR, 11));
    b.R(x0, y, 2, d, tone(evil ? BAS : MAR, 9)); b.R(x1 - 2, y, 2, d, tone(evil ? BAS : MAR, 1));
    for (x = x0 + 9; x < x1 - 14; x += 30 + (hash(x, s, 197) * 46 | 0)) {
      if (!evil || wood) tuft(b, x, y - 1, x + s, MOSS, !wood && hash(x, s, 198) < 0.7 ? '#C8BCB0' : null);
      else if (hash(x, s, 199) < 0.7) { b.R(x, y - 4, 5, 3, tone(BAS, 6)); b.R(x + 1, y - 5, 3, 1, tone(BAS, 9)); b.R(x + 6, y - 3, 3, 2, tone(BAS, 4)); }
    }
  }
  /* a landmark is told from the dark by one lit edge: from the lava below, or the sun above */
  function rim(b, c, dy) {
    var w = b.w, d = b.d, v = K(c), x, y, i, hit = [];
    for (y = 1; y < b.h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; if (d[i] && (!d[i + dy * w] || !d[i - 1])) hit.push(i); }
    for (i = 0; i < hit.length; i++) d[hit[i]] = v;
  }
  function world(L) {
    var key = 'w' + L.id, c = cache[key], b, g, lamps = [], evil = L.id.charAt(0) === 'v', list, i, x, y, ch;
    if (c && c.grid === L.grid) return c;
    b = buf(L.w * 16, L.h * 16);
    for (g = L.h - 1; g > 0 && wall(L, 0, g - 1); g--);
    list = runs(L, '=');
    LAND[L.id](b, L, g * 16, lamps);
    rim(b, evil ? '#78303E' : '#685C7C', evil ? 1 : -1);
    supports(b, L, list, evil);
    for (i = 0; i < list.length; i++) ledge(b, L, list[i], evil);
    list = runs(L, '#');
    for (i = 0; i < list.length; i++) ground(b, L, list[i], evil);
    for (y = 0; y < L.h; y++) for (x = 0; x < L.w; x++) if (cell(L, x, y) === '`') tuft(b, x * 16 + 3, y * 16 + 16, x, MOSS, evil ? '#8A1020' : '#C8BCB0');
    /* a vent is a grate in the floor it blows from */
    for (i = 0; i < L.entities.length; i++) if (L.entities[i].vent) {
      x = L.entities[i].x * 16; y = (L.entities[i].y + 1) * 16;
      b.R(x - 3, y, 22, 7, tone(IRON, 2)); b.R(x - 3, y, 22, 1, tone(IRON, 11)); for (ch = 0; ch < 18; ch += 4) { b.R(x - 1 + ch, y + 2, 2, 4, EMB[3]); b.P(x - 1 + ch, y + 2, EMB[4]); }
      lamps.push(x + 8, y - 4, 48, 0.7, '#C8323C');
    }
    return (cache[key] = { cv: b.canvas(), grid: L.grid, lamps: lamps });
  }

  /* ══ what moves ══ */
  function still(now) { return P.reduced() ? 0 : now; }
  function px(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x | 0, y | 0, w, h); }
  function live(c, camX, camY, level, now, a) {
    var t = still(now), evil = level.id.charAt(0) === 'v', n = +level.id.charAt(1), i, k, x, y, f, dusk = duskK(level, camY), W0 = a.x1 - a.x0 + 80;
    if (!evil) {
      /* two flocks far off */
      for (i = 0; i < 9; i++) {
        k = i < 5 ? 0 : 1;
        x = mod((k ? 430 : 120) + (i % 5) * 17 + hash(i, n, 201) * 9 + t * (k ? 0.011 : 0.017) - camX * 0.2, W0) + a.x0 - 40;
        y = (k ? 150 : 84) + Math.abs((i % 5) - 2) * 7 + hash(i, n, 202) * 5 - camY * 0.03 + 24;
        f = ((t / 220 + i * 1.7) | 0) % 4;
        px(c, '#030205', x, y, 2, 2); px(c, '#030205', x - 3, y + (f === 0 ? -2 : f === 2 ? 1 : 0), 3, 1); px(c, '#030205', x + 2, y + (f === 0 ? -2 : f === 2 ? 1 : 0), 3, 1);
      }
    }
  }
  function ribbons(c, camX, camY, level, now, a) {
    var t = still(now), list = level.entities, i, k, e, x, y;
    for (i = 0; i < list.length; i++) {
      e = list[i]; if (e.t !== 'checkpoint') continue;
      x = e.x * 16 - camX; y = e.y * 16 - camY;
      if (x < a.x0 - 60 || x > a.x1 + 60 || y < a.y0 - 60 || y > a.y1 + 40) continue;
      /* a short line of prayer cloth strung from the flag */
      for (k = 0; k < 6; k++) {
        var X = x + 14 + k * 7, Y = y - 8 + Math.round(Math.sin((k + 1) / 7 * 3.1416) * 7), s = t ? Math.round(Math.sin((t / 190 | 0) * 0.6 - k)) : 0;
        px(c, '#221D2D', X - 1, Y, 7, 1); px(c, ['#8A1020', '#8C74B8', '#5C4C78', '#C8BCB0', '#3A3048', '#8A1020'][k], X + s, Y + 1, 4, 5 + (k & 1));
      }
    }
  }
  function foreground(c, camX, camY, level, now, a) {
    var t = still(now), evil = level.id.charAt(0) === 'v', dusk = duskK(level, camY), i, x, y, f, w = a.x1 - a.x0 + 80, h = a.y1 - a.y0 + 40;
    if (evil) {
      /* ash falls, sparks climb out of the gorge; in the wood there are only fireflies */
      for (i = 0; i < 46; i++) {
        x = mod(hash(i, 1, 211) * w - camX * (i % 3 ? 0.9 : 1.2) + (t ? Math.sin(t / 900 + i) * 9 : 0), w) + a.x0 - 40;
        y = mod(hash(i, 2, 211) * h + t * (0.012 + hash(i, 3, 211) * 0.02) - camY * 0.9, h) + a.y0 - 20;
        if (i < 46 * (1 - dusk)) px(c, i % 4 ? '#2A222C' : '#4A3C48', x, y, i % 7 ? 1 : 2, i % 3 ? 1 : 2);
      }
      for (i = 0; i < 9; i++) {
        x = mod(hash(i, 4, 212) * w - camX + (t ? Math.sin(t / 600 + i * 2) * 14 : 0), w) + a.x0 - 40;
        y = a.y1 - mod(hash(i, 5, 212) * h + t * (0.022 + hash(i, 6, 212) * 0.03) + camY * 0.9, h);
        if (dusk < 0.5) px(c, i % 3 ? EMB[3] : EMB[5], x, y, 1, i % 3 ? 1 : 2);
        else if (i < 7 && (!t || ((t / 500 + i * 3) | 0) % 4)) { px(c, '#B892FF', x, y, 1, 1); }
      }
    } else {
      /* seed fluff and petals in the low sun */
      for (i = 0; i < 12; i++) {
        x = mod(hash(i, 1, 213) * w - camX + t * (0.008 + hash(i, 2, 213) * 0.01), w) + a.x0 - 40;
        y = mod(hash(i, 3, 213) * h - camY * 0.9 + (t ? Math.sin(t / 800 + i) * 12 : 0), h) + a.y0 - 20;
        px(c, i % 3 ? '#8C8090' : '#B892FF', x, y, 1, 1);
      }
    }
    /* a gust is visible before it pushes: streaks run only while the wind that moves the hero is on */
    if (t && level.wind && P.wind && P.wind().active) {
      var dir = level.wind.x < 0 ? -1 : 1;
      for (i = 0; i < 11; i++) {
        x = mod(i * 97 - camX * 0.6 + dir * now * 0.22, w) + a.x0 - 40; y = mod(i * 67 - camY * 0.6, h) + a.y0 - 20;
        px(c, evil ? '#B08088' : '#C8BCD0', x, y, 18, 1); px(c, evil ? '#5C2430' : '#5C4C78', x - dir * 9 + (dir < 0 ? 18 : 0), y + 1, 9, 1);
      }
    }
    if (c.__pixi && NEU.engineLook && NEU.engineLook.litOn && NEU.engineLook.litOn()) litFrame(c, level, camX, camY, now, a);
  }
  /* the rising column of the pass (mountain.ts times it) */
  function lava(c, x, y, h, warn, high) {
    var t = still(P.time() * 1000), k, i, w = 128;
    if (warn) for (k = 0; k < w; k += 16) { px(c, EMB[5], x + k + 2, y - 4 - (t ? ((t / 200 + k / 16) | 0) % 3 * 2 : 0), 8, 2); }
    if (!high) return;
    px(c, '#22060C', x, y, w, h); px(c, EMB[1], x, y, w, Math.min(h, 14));
    for (k = 0; k < w; k += 4) { i = t ? Math.round(Math.sin((t / 140 | 0) * 0.8 + k * 0.17) * 2) : 0; px(c, EMB[5], x + k, y - 2 + i, 4, 2); px(c, EMB[3], x + k, y + i, 4, 2); }
    for (k = 0; k < 26; k++) { var Y = 10 + mod(hash(k, 1, 221) * h - t * 0.01 * (1 + k % 3), Math.max(1, h - 10)); px(c, k % 3 ? '#0E0308' : EMB[3], x + hash(k, 2, 221) * (w - 10), y + Y, 5 + (k % 4) * 2, k % 3 ? 2 : 1); }
    px(c, EMB[3], x, y + 2, 1, h - 2); px(c, EMB[3], x + w - 1, y + 2, 1, h - 2);
  }

  /* ══ the lit frame ══ */
  var cfgs: any = {}, occ: any = null, list = [], box: any = null;
  function cfg(id) {
    var k = id.charAt(0);
    if (!cfgs[k]) cfgs[k] = NEU.engineLook.litRow(k === 'h'
      ? { wallH: -1, cap: 0.9, amb: [0.54, 0.49, 0.55], key: [0.30, 0.27, 0.30], dir: [-0.6, -0.8], relief: 1, expo: 1.45, shade: [0.02, 0.01, 0.05], fog: [0.2, 0.18, 0.3], fogA: 0, bloom: 0.35, sat: 0.85 }
      : { wallH: -1, cap: 0.9, amb: [0.56, 0.48, 0.54], key: [0.26, 0.10, 0.12], dir: [0.35, 0.9], relief: 1, expo: 1.45, shade: [0.03, 0.0, 0.03], fog: [0.2, 0.05, 0.08], fogA: 0, bloom: 0.5, sat: 1 });
    return cfgs[k];
  }
  function occOf(L) {
    if (occ && occ.id === L.id && occ.grid === L.grid) return occ;
    var w = L.w, h = L.h, d = new Uint8Array(w * h * 4), x, y, i, deep;
    for (x = 0; x < w; x++) for (deep = 0, y = 0; y < h; y++) { i = (y * w + x) * 4; deep = wall(L, x, y) ? deep + 1 : 0; d[i] = deep ? 255 : 0; d[i + 1] = y > h - 4 ? 170 : 255 * Math.pow(0.8, deep); d[i + 2] = deep === 1 || cell(L, x, y) === '=' ? 60 : 0; d[i + 3] = 255; }
    return (occ = { id: L.id, grid: L.grid, w: w, h: h, data: d, key: d });
  }
  var LAMPS: any = { refill: ['#5CE0E8', 44, 0.5], coin: ['#B892FF', 36, 0.45], exit: ['#B892FF', 64, 0.6], checkpoint: ['#C8323C', 40, 0.4], spring: ['#E8DCC8', 30, 0.35], zip: ['#B892FF', 34, 0.35] };
  function litFrame(c, L, cx, cy, now, a) {
    var wl = world(L), V = P.view(), S = V.scale, cv = NEU.gfx.renderer, t = still(now), i, e, m, x, y, l = wl.lamps;
    function add(x, y, r, p, col) { if (x + r > cx + a.x0 && x - r < cx + a.x1 && y + r > cy + a.y0 && y - r < cy + a.y1 && list.length < NEU.gfx.light.LMAX) list.push({ x: x, y: y, r: r, p: p, c: NEU.engineLook.lin(col), s: 0 }); }
    list.length = 0;
    m = P.hero && P.hero(); if (m) add(m.x, m.y - 14, 56, 0.25, '#E8DCC8');
    for (i = 0; i < l.length; i += 5) add(l[i], l[i + 1], l[i + 2], l[i + 3] * (t && ((t / 150 + i) | 0) % 5 === 0 ? 0.9 : 1), l[i + 4]);
    for (i = 0; i < L.entities.length; i++) { e = L.entities[i]; m = LAMPS[e.t]; if (m && !e.dead) add(e.x * 16 + 8, e.y * 16 + 4, m[1], m[2], m[0]); }
    /* the river below warms whatever hangs over it */
    if (L.id.charAt(0) === 'v') for (x = 80; x < L.w * 16; x += 190) add(x, L.h * 16 + 20, 120, 0.4, '#8A1020');
    if (!box) box = new NEU.gfx.pixi.Rectangle();
    box.x = a.x0; box.y = a.y0; box.width = a.x1 - a.x0; box.height = a.y1 - a.y0; x = cx * S - Math.round((cv.width - V.w * S) / 2); y = cy * S - Math.round((cv.height - V.h * S) / 2);
    c.__pixi.filterArea = box;
    c.__pixi.filters = [NEU.gfx.light.paint({ w: cv.width, h: cv.height, scale: S, ox: x, oy: y, time: (t / 1000) % 3600, occ: occOf(L), lights: list, figures: [], cfg: cfg(L.id) })];
  }

  function mine(level) { return level && level.tileset === 'mountain' && /^[hv]\d/.test(level.id); }
  function chainHook(name, fn) {
    var prev = P[name];
    P[name] = function (c, camX, camY, level, now, a) {
      if (mine(level)) return fn(c, camX, camY, level, now, a);
      if (prev) return prev(c, camX, camY, level, now, a);
    };
  }
  chainHook('backdrop', backdrop);
  chainHook('foreground', foreground);
  chainHook('live', function (c, camX, camY, level, now, a) { live(c, camX, camY, level, now, a); if (level.id.charAt(0) === 'h') ribbons(c, camX, camY, level, now, a); });
  var prevSkin = P.skin;
  P.skin = function (level) {
    if (mine(level)) return level.id.charAt(0) === 'h'
      ? { key: 'sun', ink: '#08080B', deep: '#221D2D', base: '#433A55', light: '#A89CA8', rim: '#E8DCC8' }
      : { key: 'ash', ink: '#08070B', deep: '#1F1A20', base: '#3D3338', light: '#5A4A4E', rim: '#C4A0A4' };
    return prevSkin ? prevSkin(level) : null;
  };
  P.painters.push(function (g, level, tx, ty) {
    if (!mine(level)) return false;
    g.drawImage(world(level).cv, 0, 0);
    return true;
  });
  NEU.descentLook = { lava: lava };
})();
