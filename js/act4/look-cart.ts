/* look-cart.ts — the tunnel the mine cart runs through. Every px is cast once onto
   the tunnel's cross-section; a frame then only looks up what has rolled under that
   ray: timber frames, rock, rails, pits. Timbered mine, crystal seam, crypt, moonlit mouth. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  /* a point X,Y at depth z lands on 240 + X/z, 60 + Y/z; the floor is 230 below the eye */
  var W = 480, H = 270, VX = 240, VY = 60, FLOOR = 230, V = 0.06, CART = 1.385, REACH = 0.075;
  var GAP = 2, THICK = 0.14, NW = 512, WZ = 64, UN = 300 / 64, FAR = 26;   /* a frame every 2 z, the rock repeats every 8 z */
  var END = 272.05, ZONE = [72, 150, 226];
  var ROCK = 0, BLUE = 1, BRICK = 2, WOOD = 3, GRAVEL = 4, STEEL = 5, RUST = 6, ORE = 7, GEM = 8, HAIR = 9, CLOTH = 10, FLAME = 11, BONE = 12, HAZ = 13, BRASS = 14, INK = 15;
  var ALBEDO = ['#a07c74', '#6f7cae', '#7d8b94', '#b27c4c', '#8f8494', '#b8c2d6', '#c4683c', '#f4bc3e', '#b48cff', '#66549c', '#9472ea', '#ffe9a8', '#ece2cc', '#ff7a2e', '#dcaa42', '#2a2236'];
  var LIGHT = [[0.60, 0.58, 0.98], [1.34, 0.92, 0.52], [1.02, 0.74, 1.62], [0.46, 1.20, 1.10]];   /* ambient, lantern, crystal, grave-fire */
  var TONE = [0.03, 0.09, 0.17, 0.28, 0.42, 0.60, 0.82, 1.08];
  var HAZE = ['#4a3560', '#38408e', '#1f5560', '#3a4684'];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  /* right half of the cross-section, floor corner to crown */
  var ROOM = [[0, 230], [285, 230], [318, 120], [326, 10], [292, -70], [205, -128], [90, -150], [0, -154]];
  var REACHES = [[0, 230], [200, 230], [200, -40], [170, -92], [17, -92], [17, -44], [0, -44]];   /* nothing on a frame comes further in */

  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgb(s) { var n = parseInt(s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  /* one texel: opaque | emissive | material | light hue | level 0-31 */
  function E(m, l, h?, em?) { return 32768 | (em ? 2048 : 0) | m << 7 | (h | 0) << 5 | clamp(Math.round(l), 0, 31); }
  function cast(pts, dx, dy) {
    var i, a, b, ex, ey, q, t, s, best = 1e9, seg = 0, at = 0;
    dx = Math.abs(dx);
    for (i = 0; i < pts.length - 1; i++) {
      a = pts[i]; b = pts[i + 1]; ex = b[0] - a[0]; ey = b[1] - a[1]; q = dx * ey - dy * ex;
      if (!q) continue;
      t = (a[0] * ey - a[1] * ex) / q; s = (a[0] * dy - a[1] * dx) / q;
      if (t > 0 && s >= -1e-6 && s <= 1.000001 && t < best) { best = t; seg = i; at = s; }
    }
    return [best, seg, at];
  }

  /* ── geometry, once ── */
  var Z, ZA, ZS, UU, FL, RAIL, DITH, LEN = [0, 0], NU = 0;
  function shape() {
    var i, x, y, dx, dy, c, z, s, X, n = W * H, k, d;
    for (i = 1; i < ROOM.length - 1; i++) LEN[i + 1] = LEN[i] + Math.hypot(ROOM[i + 1][0] - ROOM[i][0], ROOM[i + 1][1] - ROOM[i][1]);
    NU = Math.ceil(LEN[ROOM.length - 1] / 2) + 1;
    Z = new Float32Array(n); ZA = new Float32Array(n); ZS = new Float32Array(n); UU = new Uint16Array(n); FL = new Uint8Array(n); RAIL = new Uint8Array(n); DITH = new Uint8Array(n);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x; dx = x + 0.5 - VX; dy = y + 0.5 - VY;
      c = cast(ROOM, dx, dy); z = Z[i] = c[0];
      ZA[i] = cast(REACHES, dx, dy)[0];
      ZS[i] = Math.min(252 / Math.abs(dx), dy < 0 ? -92 / dy : 1e9);
      DITH[i] = BAYER[(y & 3) << 2 | x & 3];
      if (c[1] === 0) {
        FL[i] = 1; X = dx * z; UU[i] = clamp(Math.floor(X / 2) + 150, 0, 299);
        for (k = 0; k < 4; k++) for (s = -1; s <= 1; s += 2) {   /* the rails: far off they are thinner than a px, so test the px, not its centre */
          d = (X - ((k - 1.5) * 130 + s * 29)) / Math.max(3.4, z * 0.5);
          if (d >= -1 && d < 1) RAIL[i] = (d < 0.15 ? 2 : 1) | k << 2;
          else if (d >= 1 && d < 1.9 && z < 6) RAIL[i] = 3;
        }
      } else UU[i] = (dx < 0 ? NU : 0) + Math.floor((LEN[c[1]] + c[2] * (LEN[c[1] + 1] - LEN[c[1]])) / 2);
    }
  }
  function around(u) {   /* perimeter -> point and inward normal on the right wall */
    var i = 1, a, b, s, L;
    while (i < ROOM.length - 2 && LEN[i + 1] < u) i++;
    a = ROOM[i]; b = ROOM[i + 1]; L = LEN[i + 1] - LEN[i]; s = clamp((u - LEN[i]) / L, 0, 1);
    return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, (b[1] - a[1]) / L, -(b[0] - a[0]) / L];
  }

  /* ── stone: a jittered cell grid, each cell one flat facet ── */
  function cells(nx, ny, cw, ch, seed) {
    var P = new Float32Array(nx * ny * 2), i, x, y;
    for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) { i = (y * nx + x) * 2; P[i] = (x + 0.12 + hs(x, y, seed) * 0.76) * cw; P[i + 1] = (y + 0.12 + hs(x, y, seed + 1) * 0.76) * ch; }
    return function (u, v, out) {
      var cx = Math.floor(u / cw), cy = Math.floor(v / ch), a, b, gx, gy, j, dx, dy, d, f = 1e9, g = 1e9, id = 0, ox = 0, oy = 0;
      for (b = -1; b < 2; b++) for (a = -1; a < 2; a++) {
        gx = ((cx + a) % nx + nx) % nx; gy = ((cy + b) % ny + ny) % ny; j = (gy * nx + gx) * 2;
        dx = u - (P[j] + (cx + a - gx) * cw); dy = v - (P[j + 1] + (cy + b - gy) * ch); d = dx * dx + dy * dy;
        if (d < f) { g = f; f = d; id = j; ox = dx; oy = dy; } else if (d < g) g = d;
      }
      out[0] = Math.sqrt(g) - Math.sqrt(f); out[1] = id >> 1; out[2] = ox; out[3] = oy;
    };
  }
  /* lights of a stretch: X, Y, depth in units (repeats every 2400), strength, hue */
  var LAMPS = [
    [[0, -60, 0, 1.25, 1], [0, -60, 1200, 1.25, 1]],
    [[-270, 120, 600, 1, 2], [255, -40, 40, 0.9, 2], [270, 150, 1300, 1, 2], [-250, -50, 1750, 0.9, 2], [-280, 60, 1200, 0.6, 2]],
    [[-246, 30, 0, 0.95, 3], [246, 30, 0, 0.95, 3], [-246, 30, 1200, 0.95, 3], [246, 30, 1200, 0.95, 3]]
  ];
  function lit(zone, X, Y, D, nx, ny, nz, out) {
    var L = LAMPS[zone], i, a, b, c, d, k, best = 0, hue = 0, sum = 0;
    for (i = 0; i < L.length; i++) {
      a = L[i][0] - X; b = L[i][1] - Y; c = L[i][2] - D; c -= Math.round(c / 2400) * 2400;
      d = Math.sqrt(a * a + b * b + c * c) || 1;
      k = L[i][3] * Math.max(0, 0.18 + 0.82 * (a * nx + b * ny + c * nz) / d) / (1 + d * d / 44000);
      sum += k; if (k > best) { best = k; hue = L[i][4]; }
    }
    out[0] = sum; out[1] = sum > 0.1 ? hue : 0;
  }
  function mips(d, nu) {
    function down(src, sw, fu, fw) {
      var w = Math.ceil(nu / fu), h = NW / fw, o = new Uint16Array(w * h), x, y, a, b, s, n, c;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        s = n = 0;
        for (b = 0; b < fw; b += Math.max(1, fw >> 2)) for (a = 0; a < fu; a++) { c = src[(y * fw + b) * sw + Math.min(sw - 1, x * fu + a)]; s += c & 31; n++; }
        c = src[(y * fw + (fw >> 1)) * sw + Math.min(sw - 1, x * fu + (fu >> 1))];
        o[y * w + x] = c & ~31 | Math.round(s / n);
      }
      return { d: o, w: w };
    }
    return [{ d: d, w: nu }, down(d, nu, 2, 4), down(d, nu, 4, 16)];
  }
  function bakeWall(zone) {
    var nu = NU * 2, d = new Uint16Array(nu * NW), brick = zone === 2, cell = cells(zone === 1 ? 44 : 50, zone === 1 ? 48 : 64, 1260 / (zone === 1 ? 44 : 50), 2400 / (zone === 1 ? 48 : 64), 11 + zone * 7);
    var o = [0, 0, 0, 0], l = [0, 0], a, b, u, D, p, sg, tu, tw, t, m, em, h, q, r, c, X, Y, post, nx, ny, sx, sy;
    for (a = 0; a < nu; a++) {
      u = (a % NU) * 2; sg = a >= NU ? -1 : 1; p = around(u); X = p[0] * sg; Y = p[1]; nx = p[2] * sg; ny = p[3];
      for (b = 0; b < NW; b++) {
        D = b * UN; m = zone === 1 ? BLUE : brick ? BRICK : ROCK; em = 0; t = 0; tu = tw = 0; h = -1;
        if (brick) {
          r = Math.floor(u / 34); q = D + (r & 1) * 38; c = Math.floor(q / 75); q -= c * 75; sx = u - r * 34; c = (c % 32 + 32) % 32;
          t = (hs(c, r, 60 + sg) - 0.5) * 5; tu = (hs(c, r, 61) - 0.5) * 0.3; tw = (hs(c, r, 62) - 0.5) * 0.4;
          if (sx < 4 || q < 5) t = -9; else if (sx > 30) t += 3; else if (q < 10) t += 2;
          if (hs(c, r, 63) > 0.93 && sx > 3 && q > 5) t = -8;   /* a brick fell out */
          q = D % 1200 - 600; sy = u - 118;   /* a burial niche between torches */
          if (Math.abs(q) < 86 && u > 60 && u < 214 - q * q * 0.004) {
            if (Math.abs(q) > 74 || u < 70 || u > 200 - q * q * 0.004) { t = 4; tu = 0; }
            else {
              t = -10; h = 0; sx = (Math.abs(q) % 48) - 24; if (Math.abs(q) < 24) sx = q;
              c = Math.hypot(sx, u - 96) / 22;
              if (c < 1 && u > 76 || Math.abs(sx) < 11 && u > 70 && u < 90) {
                m = BONE; t = 3 - c * 4 - sx * 0.1; if (Math.hypot(Math.abs(sx) - 9, u - 94) < 6 || Math.abs(sx) < 3 && u > 80 && u < 87 || u < 78 && Math.abs(sx) % 6 < 2) { m = INK; t = -8; }
              }
            }
          }
        } else {
          cell(u + (sg < 0 ? 630 : 0), D, o); c = o[1]; tu = (hs(c, 1, 3) - 0.5) * 1.5; tw = (hs(c, 2, 3) - 0.5) * 1.3; t = (hs(c, 3, 3) - 0.5) * 4;
          if (o[0] < 3.4) t = -8; else if (o[0] < 8 && o[2] > 3) t += 3.5; else if (o[0] < 8 && o[2] < -4) t -= 2.5;
          q = hs(c, 4, 3);
          if (zone === 0 && q > 0.94 && o[0] > 4) { m = ORE; t += 4; if (o[0] > 12 && o[2] > 0 && o[2] < 5) { em = 1; t = 12; } }
          if (zone === 1 && q > 0.92 && o[0] > 3) { m = GEM; em = 1; t = 4 + tu * 9 + tw * 5 + (o[2] > 3 ? 5 : 0); }
        }
        post = D % 600; if (post > 300) post -= 600;
        if (zone !== 1) t -= Math.abs(post) < 40 ? 6 : 0;   /* the frames sit in their own dark */
        if (zone !== 1 && D % 1200 > 640 && D % 1200 < 712 || zone !== 1 && D % 1200 > 488 && D % 1200 < 560) t -= 3;
        lit(zone, X, Y, D, nx + tu * -ny, ny + tu * nx, tw, l);
        d[b * nu + a] = em ? E(m, 14 + t, 2, 1) : E(m, (h === 0 ? 5 : 7) + t * (0.6 + l[0] * 0.5) + l[0] * 27, l[1]);
      }
    }
    return mips(d, nu);
  }
  function bakeFloor(zone) {
    var d = new Uint16Array(300 * NW), cell = cells(50, 128, 12.8, 18.75, 91 + zone), o = [0, 0, 0, 0], l = [0, 0], a, b, X, D, k, s, t, m, q, r;
    for (a = 0; a < 300; a++) {
      X = (a - 150) * 2 + 1;
      k = clamp(Math.round(X / 130 + 1.5), 0, 3); r = X - (k - 1.5) * 130;
      for (b = 0; b < NW; b++) {
        D = b * UN; s = D % 150; m = GRAVEL;
        cell(X + 300, D, o); t = (hs(o[1], 1, 5) - 0.5) * 7; if (o[0] < 2.6) t = -7; else if (o[3] > 2 && o[0] < 6) t += 2;
        if (Math.abs(X) > 236) { m = zone === 1 ? BLUE : zone === 2 ? BRICK : ROCK; t = t * 0.7 + 2; }
        if (Math.abs(r) < 48 + (hs(Math.floor(D / 150), k, 7) - 0.5) * 7 && s < 56) {
          q = Math.floor(D / 150) * 4 + k; m = WOOD;
          t = s < 9 ? -7 : s < 15 ? 5 : s > 51 ? -4 : (hs(Math.floor((r + 60) / 21), Math.floor(s / 9) + q * 8, 8) - 0.5) * 5 + 1;
          if (Math.abs(Math.abs(r) - 29) < 8 && s > 20 && s < 44) { m = STEEL; t = s < 28 ? 3 : -2; }
          if (hs(q, 1, 9) > 0.86 && Math.abs(r - 8) < 5) t = -8;   /* split */
        }
        lit(zone, X, FLOOR, D, 0, -1, 0, l);
        d[b * 300 + a] = E(m, 7 + t * (0.6 + l[0] * 0.5) + l[0] * 40, l[1]);
      }
    }
    return mips(d, 300);
  }

  /* ── what stands across the tunnel every 2 z: a cut-out 660 x 384 (both divide by 4), one texel a unit ── */
  var FW = 660, FH = 384;
  function shards(list) {
    return function (X, Y) {
      var i, s, a, b, w;
      for (i = 0; i < list.length; i++) {
        s = list[i]; a = (X - s[0]) * s[2] + (Y - s[1]) * s[3]; b = (X - s[0]) * -s[3] + (Y - s[1]) * s[2];
        if (a < -30 || a > s[4]) continue;
        w = a > s[4] - s[5] * 1.5 ? (s[4] - a) / 1.5 : s[5];
        if (Math.abs(b) > w) continue;
        if (Math.abs(b) > w - 2.5) return E(GEM, b < 0 ? 30 : 9, 2, 1);
        return E(GEM, (b < -w * 0.25 ? 23 : b < w * 0.4 ? 17 : 11) + (a > s[4] - s[5] * 1.5 ? 4 : 0) - (a < 6 ? 5 : 0), 2, 1);
      }
      return 0;
    };
  }
  function bakeFrame(kind) {
    var d = new Uint16Array(FW * FH), x, y, X, Y, A, c, t, l, q, r, s, h, o = [0, 0, 0, 0], cell = cells(24, 14, 28, 28, 40 + kind), gem = null;
    if (kind === 2 || kind === 3) {
      l = [[-296, 176, 0.86, -0.5, 104, 15], [-300, 120, 0.98, -0.2, 78, 12], [-290, 226, 0.6, -0.8, 84, 11], [292, -46, -0.8, 0.6, 92, 14], [262, -92, -0.5, 0.87, 80, 11], [306, 20, -0.97, 0.24, 62, 10], [300, 214, -0.7, -0.71, 70, 12], [-226, -112, 0.45, 0.89, 58, 9]];
      if (kind === 3) l = l.map(function (s) { return [-s[0], s[1] * 0.8 + 18, -s[2], s[3], s[4] * 0.9, s[5]]; });
      gem = shards(l);
    }
    for (y = 0; y < FH; y++) for (x = 0; x < FW; x++) {
      X = x - 330; Y = y - 156; A = Math.abs(X); c = 0; h = 1;
      if (kind < 2) {   /* timber set; kind 1 carries the lantern */
        l = kind ? 24 / (1 + (X * X + (Y + 60) * (Y + 60)) / 16000) : 3.5 / (1 + (X * X + Y * Y) / 90000);
        r = (A - 252) - (Y + 30) * 1.0;   /* the knee brace runs at 45 degrees */
        if (A >= 252 && A < 296 && Y > -96) {
          s = Math.floor((A - 252) / 7); t = 8 + (hs(s, X < 0 ? 1 : 2, 70) - 0.5) * 6 + (hs(s, Math.floor(Y / 44 + hs(s, 5, 70) * 3), 71) - 0.5) * 3;
          if (A < 256) t += 5; if ((A - 252) % 14 < 1.6) t -= 5; c = E(WOOD, t + l, h);
          if (Y > -72 && Y < -56 || Y > 146 && Y < 162) { t = (Y + 72) % 218; c = E(STEEL, (t < 3 ? 15 : t > 13 ? 4 : 9) + l * 0.8 + (Math.hypot((A - 252) % 16 - 8, t - 8) < 3 ? 8 : 0), h); }
        } else if (Y >= -132 && Y < -92) {
          s = Math.floor((Y + 132) / 8); t = 8 + (hs(s, 3, 72) - 0.5) * 5 + (hs(s, Math.floor(X / 60 + hs(s, 6, 72) * 4), 73) - 0.5) * 3;
          if (Y > -96) t += 5; if ((Y + 132) % 16 < 1.6) t -= 5; c = E(WOOD, t + l, h);
          if (A > 236 && A < 252) c = E(STEEL, (Y < -128 ? 14 : 9) + l * 0.8 + (Math.hypot(A - 244, (Y + 132) % 20 - 10) < 3 ? 8 : 0), h);
        } else if (Y >= -92 && Y < -20 && Math.abs(A + Y - 144) < 13 && A > 170) { r = A + Y - 144; c = E(WOOD, 9 + (r < -9 ? 5 : r > 9 ? -5 : hs(Math.floor(r / 6), 1, 74) * 4) + l, h); }
        if (kind && A < 15 && Y >= -92 && Y < -44) {
          if (A < 2 && Y < -82) c = E(STEEL, 14, 1);
          else if (Y >= -82 && Y < -74 && A < 4 + (Y + 82)) c = E(STEEL, Y < -80 ? 24 : 12, 1);
          else if (Y >= -74 && Y < -50 && A < 11) c = A > 8 || A < 1.5 && Y < -64 ? E(STEEL, X < 0 ? 16 : 9, 1) : E(FLAME, A < 5 && Y > -70 ? 30 : 20, 1, 1);
          else if (Y >= -50 && Y < -45 && A < 13) c = E(STEEL, Y < -48 ? 18 : 8, 1);
        }
      } else if (gem) {   /* a rib of raw rock with crystal grown out of it */
        q = cast(ROOM, X, Y)[0]; s = Math.atan2(Y, X);
        c = gem(X, Y);
        if (!c && (A > 226 || Y < 150) && 1 / q > 0.875 + 0.05 * Math.sin(s * 9 + kind) + 0.03 * Math.sin(s * 23)) {
          cell(X + 336, Y + 160, o); t = 6 + (hs(o[1], 1, 80) - 0.5) * 9; if (o[0] < 3) t = 1; else if (o[0] < 7 && o[3] < -3) t += 4;
          r = 0; for (l = 0; l < 3; l++) r += 1 / (1 + ((X - (l ? 250 : -230) * (kind === 3 ? -1 : 1)) * (X - (l ? 250 : -230) * (kind === 3 ? -1 : 1)) + (Y - (l === 1 ? -40 : 150)) * (Y - (l === 1 ? -40 : 150))) / 5200);
          c = E(BLUE, t + r * 12, r > 0.25 ? 2 : 0);
        }
      } else {   /* crypt arch; kind 4 burns */
        q = Y > -10 ? A - 252 : (Math.hypot(X / 252, (Y + 10) / 84) - 1) * 100;
        l = kind === 4 ? 22 / (1 + ((A - 262) * (A - 262) + (Y - 28) * (Y - 28)) / 5200) : 4;
        if (q >= 0) {
          if (Y > -10) { r = Math.floor((Y + 10) / 36); s = (Y + 10) - r * 36; t = (hs(r, X < 0 ? 1 : 2, 90) - 0.5) * 5; } else { s = Math.atan2(-(Y + 10) * 2.6, X) / 0.19; r = Math.floor(s); s = (s - r) * 34; t = (hs(r, 3, 90) - 0.5) * 5; }
          c = E(BRICK, s < 3 ? 2 : 9 + t + (s < 7 ? 3 : 0) + (q < 5 ? 5 : q > 40 ? -5 : 0) + l, 3);
        }
        s = Math.hypot(X, Y + 112);
        if (s < 19 || A < 10 && Y > -112 && Y < -86) { c = E(BONE, 19 - s * 0.35 - X * 0.2, 0); if (Math.hypot(A - 8, Y + 110) < 5.5 || A < 2.5 && Y > -103 && Y < -97 || Y > -93 && A % 6 < 2) c = E(INK, 1); }
        if (kind === 4 && A > 244 && A < 282 && Y > -14 && Y < 62) {
          r = A - 262; t = (Y + 12) / 46;
          if (Y >= 34 && Y < 41 && Math.abs(r) < 13) c = E(STEEL, Y < 36 ? 22 : 9, 3);
          else if (Y >= 41 && Math.abs(r) < 13 - (Y - 41) * 0.7) c = E(STEEL, 6 - r * 0.3, 3);
          else if (Y > -12 && Y < 34) { s = Math.abs(r + Math.sin(Y * 0.22) * 3 * (1 - t)); q = 11 * Math.pow(t, 0.8) * (t > 0.85 ? 0.9 : 1); if (s < q) c = E(s < q * 0.45 && t > 0.4 ? BONE : GEM, s < q * 0.45 ? 31 : 20, 3, 1); }
        }
      }
      d[y * FW + x] = c;
    }
    return d;
  }
  function shrink(src) {   /* a quarter-size copy for frames far down the line */
    var w = FW >> 2, h = FH >> 2, o = new Uint16Array(w * h), x, y, a, b, c, n, s, last;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      n = s = last = 0;
      for (b = 0; b < 4; b++) for (a = 0; a < 4; a++) { c = src[(y * 4 + b) * FW + x * 4 + a]; if (c) { n++; s += c & 31; if (!last || c & 2048) last = c; } }
      if (n > 7) o[y * w + x] = last & ~31 | Math.round(s / n);
    }
    return o;
  }

  /* ── the two carts and the rider: same texels, so the tunnel's lights fall on them ── */
  function board(w, h) {
    var d = new Uint16Array(w * h);
    return { w: w, h: h, d: d,
      at: function (x0, y0, x1, y1, f) { for (var y = Math.max(0, Math.floor(y0)); y < Math.min(h, y1); y++) for (var x = Math.max(0, Math.floor(x0)); x < Math.min(w, x1); x++) { var c = f(x + 0.5, y + 0.5, d[y * w + x]); if (c) d[y * w + x] = c; } } };
  }
  function tub(b, cx, top, hw, hgt, metal, seed, s) {   /* staved box between iron bands, s = size of a detail */
    b.at(cx - hw - 1, top, cx + hw + 1, top + hgt, function (x, y) {
      var v = (y - top) / hgt, e = hw - v * hw * 0.2, A = Math.abs(x - cx), n, t;
      if (A > e) return 0;
      if (A > e - 1) return E(INK, 1);
      if (v < 4 * s / hgt) return E(metal, y - top < s ? 27 : v * hgt < 3 * s ? 17 : 6);
      if (A > e - 4 * s) return E(metal, x < cx ? 17 : 8);
      t = y - top - hgt * 0.46; if (t >= 0 && t < 3 * s) return E(metal, t < s ? 19 : t < 2 * s ? 11 : 4);
      t = y - top - hgt + 3 * s; if (t >= 0) return E(metal, t < s ? 15 : t < 2 * s ? 8 : 2);
      n = Math.floor((x - cx + hw) / (hw / 3.5)); t = (x - cx + hw) % (hw / 3.5);
      return E(WOOD, t < s ? 3 : 10 + (hs(n, 1, seed) - 0.5) * 7 + (hs(n, Math.floor(y / (5 * s)), seed + 1) - 0.5) * 3 - v * 4 + (t < 2 * s ? 3 : 0));
    });
    for (var i = -3; i <= 3; i++) [2.4, hgt * 0.46 / s + 1.5].forEach(function (r) { b.at(cx + i * hw * 0.27 - s, top + r * s - s, cx + i * hw * 0.27 + s, top + r * s + s, function (x, y, c) { return c ? E(metal, y < top + r * s ? 29 : 5) : 0; }); });
  }
  function wheel(b, cx, cy, r, turn) {
    b.at(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, function (x, y) {
      var d = Math.hypot(x - cx, y - cy), a;
      if (d > r) return 0;
      if (d > r - 1) return E(INK, 2);
      if (d > r - 2.6) return E(STEEL, y < cy ? 20 : 9);
      if (d < 1.8) return E(BRASS, 24);
      a = ((Math.atan2(y - cy, x - cx) / Math.PI + 1 + turn / 8) * 2) % 1;
      return a < 0.42 ? E(STEEL, 14) : E(INK, 3);
    });
  }
  function bakeRider(turn) {
    var b = board(72, 78), cx = 36, T = 38;   /* the rim is at row 38, the rails at 78 */
    b.at(cx - 30, T - 4, cx + 30, T + 3, function (x, y) { return Math.abs(x - cx) < 31 - (T + 3 - y) * 0.5 ? E(INK, y < T - 3 ? 10 : 2) : 0; });
    /* shoulders */
    b.at(cx - 22, 23, cx + 22, T + 3, function (x, y) {
      var A = Math.abs(x - cx), e = 11 + Math.sqrt(Math.max(0, y - 23)) * 2.35, t;
      if (A > e) return 0;
      if (A > e - 1) return E(INK, 2);
      t = 13 - (x - cx) * 0.24 - (y - 27) * 0.35 + (A > e - 3 ? 6 : 0) - (Math.abs(A - 12 - (y - 28) * 0.2) < 1 ? 6 : 0) - (A < 1 ? 5 : 0);
      return E(CLOTH, t);
    });
    /* the white scarf, its tail blown back over one shoulder */
    b.at(cx - 16, 23, cx + 16, 35, function (x, y) { var X = (x - cx) / 14.5, q = y - 29 + X * X * 2.5, l = Math.abs(q); return Math.abs(X) > 1 || l > 4 ? 0 : l > 3 ? E(INK, 3) : E(BONE, 27 - (q + 3) * 1.6 - X * 3 - (Math.floor(x / 5 + q * 0.3) & 1 ? 3 : 0)); });
    b.at(cx + 5, 22, cx + 34, 44, function (x, y) {
      var t = (x - cx - 5) / 27, q = y - 31 - Math.sin(t * 5 - turn * 0.785) * 3.2 * t + t * 2.5, w = 2.6 + t * 1.8;
      if (t > 0.94 && (y | 0) % 3 === 0 || Math.abs(q) > w) return 0;
      return Math.abs(q) > w - 1 ? E(INK, 3) : E(BONE, 27 - (q + w) * 1.7 - (Math.cos(t * 5 - turn * 0.785) > 0.2 ? 4 : 0));
    });
    /* the mop from behind: a ragged round of locks, the light on its left */
    b.at(cx - 20, 0, cx + 20, 31, function (x, y) {
      var X = x - cx, dy = y - 15, a = Math.atan2(dy, X), rag = Math.abs(((a * 9 / Math.PI + 18.3) % 1) - 0.5) * (dy > 2 ? 3.4 : 1.4), d = Math.hypot(X / (18.4 - rag), dy / (14.2 - rag)), t, g;
      if (d > 1) return 0;
      if (d > 0.93) return E(INK, 3);
      t = Math.floor((Math.atan2(y - 1, X * 0.8 + 3) * 11)); g = Math.hypot((X + 7) / 6.5, (dy + 7) / 4);
      return E(HAIR, 13 + (hs(t, 1, 33) - 0.5) * 8 - X * 0.13 - dy * 0.3 + (g < 0.6 ? 11 : g < 1 ? 6 : 0) + (X < -13 ? 3 : 0) - (d > 0.8 && dy > 0 ? 3 : 0));
    });
    [[0, 2.4], [3, 1.4]].forEach(function (p) { b.at(cx + p[0] - 2, 0, cx + p[0] + 3, 4, function (x, y) { return y > p[1] + (x - cx - p[0]) * -0.7 ? E(HAIR, x < cx + p[0] ? 15 : 7) : 0; }); });
    tub(b, cx, T, 31, 31, STEEL, 5, 1);
    /* the hands on the rim */
    [-1, 1].forEach(function (s) { b.at(cx + s * 22 - 5, T - 5, cx + s * 22 + 5, T + 3, function (x, y) { var d = Math.hypot((x - cx - s * 22) / 4.6, (y - T + 1) / 3.6); return d > 1 ? 0 : d > 0.8 ? E(INK, 3) : y > T - 2.5 ? E(BONE, 24 - (y - T) * 2) : E(CLOTH, 17); }); });
    b.at(cx - 6, T + 17, cx + 6, T + 28, function (x, y) { var a = Math.hypot(x - cx, y - T - 22.5), q = Math.hypot(x - cx - 2.4, y - T - 21.5); return a < 5 && q > 3.9 ? E(BRASS, x < cx - 2 ? 27 : 17) : a < 6 && q > 3 ? E(INK, 2) : 0; });
    wheel(b, cx - 18, 72, 6.2, turn); wheel(b, cx + 18, 72, 6.2, turn);
    return b;
  }
  function bakeOncoming() {
    var b = board(88, 82), cx = 44;
    b.at(6, 0, 82, 26, function (x, y) {
      var X = x - cx, top = 15 - 11 * Math.cos(clamp(X / 36, -1, 1) * 1.5) + (hs(Math.floor(x / 6), 1, 50) - 0.5) * 5, c, t;
      if (y < top || Math.abs(X) > 36) return 0;
      if (y < top + 2) return E(INK, 2);
      c = Math.floor(x / 7 + (Math.floor(y / 6) & 1) * 0.5); t = hs(c, Math.floor(y / 6), 51);
      if (t > 0.72) return E(ORE, (y % 6) < 2 ? 30 : 20, 1, (y % 6) < 2 ? 1 : 0);
      return E(ROCK, 8 + t * 13 + (y % 6 < 1.5 ? 4 : 0) - (x % 7 < 1.2 ? 5 : 0));
    });
    tub(b, cx, 20, 42, 48, RUST, 15, 1.5);
    b.at(4, 68, 84, 75, function (x, y) { return y < 69.4 || y > 73.6 ? E(INK, 2) : (Math.floor((x + y) / 8) & 1) ? E(HAZ, 26, 1, 1) : E(INK, 5); });
    wheel(b, 20, 74, 8, 0); wheel(b, 68, 74, 8, 0);
    b.at(cx - 12, 34, cx + 12, 58, function (x, y) { var d = Math.hypot(x - cx, y - 46); return d > 12 ? 0 : d > 10.6 ? E(INK, 2) : d > 8 ? E(BRASS, 18 - (x - cx) - (y - 46)) : E(FLAME, d < 5 ? 31 : 22, 1, 1); });
    return b;
  }

  /* ── outside: the night the track runs out into ── */
  function bakeSky() {
    var o = new Uint32Array(W * H), cols = ['#070718', '#0c0b26', '#141236', '#1f1a4b', '#2e2563', '#43347e', '#5f4b9a'].map(rgb), x, y, i, t, c, d, r1, r2, q;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x; d = Math.hypot(x - 284, y - 38);
      t = y / 72 * 5 + (BAYER[(y & 3) << 2 | x & 3] / 16 - 0.5) * 0.4 + (d < 19 ? 1.6 : d < 29 ? 0.8 : 0);
      c = cols[clamp(Math.floor(t), 0, 6)];
      if (hs(x >> 1, y >> 1, 100) > 0.9962 && y < 62) c = hs(x >> 1, y, 101) > 0.6 ? [250, 240, 255] : [150, 136, 200];
      if (d < 11) { q = Math.hypot(x - 281, y - 36); c = Math.hypot(x - 281, y - 33) < 2.5 || Math.hypot(x - 287, y - 42) < 3 || Math.hypot(x - 278, y - 42) < 2 ? [214, 198, 226] : q < 9.5 ? [255, 246, 226] : [198, 178, 222]; }
      r1 = 62 - 9 * Math.abs(Math.sin(x * 0.021 + 1)) - 5 * Math.abs(Math.sin(x * 0.057)); r2 = 76 - 7 * Math.abs(Math.sin(x * 0.034 + 2)) - (hs(x >> 1, 1, 102) > 0.5 ? 2 : 0);
      if (y > r1) c = y < r1 + 2 ? [106, 86, 166] : [52, 41, 96];
      if (y > r2) c = [25 - Math.min(18, (y - r2) >> 2), 21 - Math.min(16, (y - r2) >> 2), 54 - Math.min(38, (y - r2) >> 1)];
      if (y > r2 + 6 && Math.sin(x * 0.03 + y * 0.35) + Math.sin(x * 0.011 - y * 0.2) > 1.15 && y < 150) c = [c[0] + 16, c[1] + 14, c[2] + 30];
      o[i] = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
    }
    return o;
  }

  /* ── colour: material x light x tone x haze, one table ── */
  var LUT = new Uint32Array(16 * 4 * 8 * 16), GLOW = new Uint32Array(16 * 8 * 16), hazeKey = '';
  function mix(sc) {
    var w = sc + 7, i, k = 0, z = 0, a, b, key, m, h, t, f, q, base, L, c, out = [0, 0, 0], fr;
    for (i = 0; i < 3; i++) if (w > ZONE[i]) z = i + 1;
    if (z < 3) k = clamp((w - ZONE[z] + 12) / 12, 0, 1);
    k = Math.round(k * 12) / 12; key = z + '/' + k; if (key === hazeKey) return; hazeKey = key;
    a = rgb(HAZE[z]); b = rgb(HAZE[Math.min(3, z + 1)]);
    for (m = 0; m < 16; m++) for (base = rgb(ALBEDO[m]), t = 0; t < 8; t++) for (h = 0; h < 5; h++) {
      L = LIGHT[h & 3];
      for (f = 0; f < 16; f++) {
        fr = f / 15; if (h === 4) fr *= 0.45;
        for (i = 0; i < 3; i++) {
          c = h === 4 ? (m === GEM ? [150, 96, 255][i] * (0.2 + t * 0.13) + (t > 5 ? (t - 5) * 46 : 0) : base[i] * (0.34 + t * 0.105) + (t > 5 ? (t - 5) * 24 : 0)) : base[i] * L[i] * TONE[t] + [9, 6, 20][i];
          q = a[i] + (b[i] - a[i]) * k; out[i] = clamp(Math.round(c + (q - c) * fr), 0, 255);
        }
        q = (255 << 24 | out[2] << 16 | out[1] << 8 | out[0]) >>> 0;
        if (h === 4) GLOW[(m << 3 | t) << 4 | f] = q; else LUT[((m << 2 | h) << 3 | t) << 4 | f] = q;
      }
    }
  }
  function fogAt(z) { return 15 * (1 - Math.exp(-Math.max(0, z - 1.7) / 7)); }

  var art: any = null, HEAD, headX = NaN;
  var made: any = null, jobs: any = null;
  function bake() {   /* one piece per call, true when all is there */
    if (art) return true;
    if (!jobs) {
      made = { wall: [], floor: [], frame: [], far: [], rider: [], on: null, sky: null, fog: null }; jobs = [shape];
      [0, 1, 2].forEach(function (i) { jobs.push(function () { made.wall[i] = bakeWall(i); }, function () { made.floor[i] = bakeFloor(i); }); });
      [0, 1, 2, 3, 4, 5].forEach(function (i) { jobs.push(function () { made.frame[i] = bakeFrame(i); made.far[i] = shrink(made.frame[i]); }); });
      jobs.push(function () { made.sky = bakeSky(); }, function () {
        var i; HEAD = new Uint8Array(W * H); made.on = bakeOncoming(); made.fog = new Uint8Array(W * H);
        for (i = 0; i < 4; i++) made.rider.push(bakeRider(i * 2));
        for (i = 0; i < W * H; i++) made.fog[i] = clamp(Math.floor(fogAt(Z[i]) + DITH[i] / 16), 0, 15);
      });
    }
    jobs.shift()(); if (jobs.length) return false;
    art = made; return true;
  }
  function build() { while (!bake()) {} return art; }
  function zoneAt(w) { return w < ZONE[0] ? 0 : w < ZONE[1] ? 1 : w < ZONE[2] ? 2 : 0; }
  /* the rider's lamp: a beam down the lane, 0-12 levels */
  function beam(X, Y, z, lx) { var q; if (z < 1.45 || Y < -20) return 0; q = 1 - Math.abs(X - lx) / (52 + 40 * z); return q <= 0 ? 0 : 13 * Math.min(1, q * 1.5) * Math.min(1, (z - 1.45) * 2.2) * Math.max(0, 1 - z / 11) * Math.min(1, (Y + 20) / 130); }
  function aim(lx) {
    if (lx === headX) return; headX = lx;
    for (var y = 58, i = y * W; y < H; y++) for (var x = 0; x < W; x++, i++) HEAD[i] = Z[i] > 11 ? 0 : beam((x + 0.5 - VX) * Z[i], (y + 0.5 - VY) * Z[i], Z[i], lx) * (FL[i] ? 1 : 0.75);
  }

  /* view: sc (z rolled so far), lane (rider X at the rails), x, y (screen, the rim), hot [4], carts [{ lane, z }],
     pits [[from, to]] in rolled z, turn, alpha, sparks, dust, fade, still */
  function render(out, v) {
    var A = build(), sc = v.sc, end = END - sc, i = 0, x, y, dx, dy, z, za, k, zk, c, f, add, X, Y, zn, typ, lev, m, t, hue, q, r, w, pit, tx, kind, zs, fogK = [], T = [];
    var k0 = Math.floor((sc - THICK) / GAP), n;
    mix(sc); aim(v.lane);
    for (k = k0; k < k0 + 16; k++) { zk = k * GAP; zn = zoneAt(zk); T.push(zk > END ? -1 : zn === 1 ? 2 + (k & 1) : zn === 2 ? 4 + (k & 1) : k & 1 ? 0 : 1); fogK.push(clamp(fogAt(zk - sc), 0, 15) | 0); }
    var frN = A.frame, frF = A.far, near = [], far = [], wall = A.wall, floor = A.floor, fog = A.fog, sky = A.sky, pits = v.pits, carts = v.carts, nP = pits.length, nC = carts.length, hot = v.hot, lit4 = hot[0] || hot[1] || hot[2] || hot[3], lx = v.lane;
    var zz = Z, zza = ZA, zzs = ZS, uu = UU, fl = FL, rail = RAIL, dith = DITH, head = HEAD, lut = LUT, glo = GLOW, fw4 = FW >> 2, kEnd = 0, WN = wall[0][0].w, W1 = wall[0][1].w, W2 = wall[0][2].w, side, zf = [];
    for (k = 0; k < 16; k++) { zf.push((k0 + k) * GAP - sc); near.push(T[k] < 0 ? null : frN[T[k]]); far.push(T[k] < 0 ? null : frF[T[k]]); if (T[k] >= 0 && zf[k] <= FAR && zf[k] <= end + 0.01) kEnd = k + 1; }
    for (y = 0; y < H; y++) for (x = 0, dy = y + 0.5 - VY; x < W; x++, i++) {
      dx = x + 0.5 - VX; z = zz[i]; za = zza[i]; c = 0; add = 0; f = 0;
      if (za < FAR) for (k = Math.max(0, ((za + sc - THICK) / GAP | 0) + 1 - k0); k < kEnd; k++) {
        zk = zf[k]; if (zk > z) break;
        if (zk > 0.5) {
          X = (dx * zk + 330) | 0; Y = (dy * zk + 156) | 0;
          if (X >= 0 && Y >= 0 && X < FW && Y < FH) c = zk > 3.4 ? far[k][(Y >> 2) * fw4 + (X >> 2)] : near[k][Y * FW + X];
          if (c) { if (zk > 1.45 && !(c & 2048)) add = beam(dx * zk, dy * zk, zk, lx) * 0.7 | 0; f = fogK[k]; break; }
        }
        zs = zzs[i];   /* the inner side of a post, the underside of a beam */
        if (zs > zk && zs < zk + THICK) { kind = T[k]; if (kind < 2 || kind > 3 && dy * zs > -10) { c = edge(kind, dx, dy, zs, zk, k + k0); f = fogK[k]; break; } }
      }
      if (c === 0) {
        if (z > end) { out[i] = sky[i]; continue; }
        w = z + sc; zn = w < 72 ? 0 : w < 150 ? 1 : w < 226 ? 2 : 0; f = fog[i]; add = head[i]; tx = (w * WZ | 0) & 511;
        if (fl[i] === 0) { side = wall[zn]; c = z < 2.9 ? side[0].d[tx * WN + uu[i]] : z < 6.5 ? side[1].d[(tx >> 2) * W1 + (uu[i] >> 1)] : side[2].d[(tx >> 4) * W2 + (uu[i] >> 2)]; }
        else {
          pit = null; for (n = 0; n < nP; n++) if (w > pits[n][0] - 0.12 && w < pits[n][1] + 0.12) pit = pits[n];
          side = floor[zn];
          if (pit !== null) {
            X = dx * z;
            if (w <= pit[0] || w >= pit[1]) { q = (X + 600 + (w - pit[0]) * 300) / 26 & 1; out[i] = glo[((q ? HAZ : INK) << 3 | (q ? 5 : 1)) << 4 | f]; continue; }
            r = pit[1] - sc; q = dy * r - FLOOR;   /* how far down the far wall this ray lands */
            if (q > 300) { out[i] = lut[((BLUE << 2 | 2) << 3 | (q > 520 ? 1 : 2)) << 4]; continue; }
            c = wall[zn][0].d[((X + 400) / 4.7 & 511) * WN + ((q + 60) >> 1)]; c = c & ~31 | Math.max(1, Math.round((c & 31) * 0.42 + (q < 16 ? 7 : 3) - q * 0.045)); add = 0;
          } else if (rail[i] !== 0) {
            m = rail[i]; c = side[2].d[(tx >> 4) * 75 + (uu[i] >> 2)];
            if (m === 3) c = 32768 | INK << 7 | 2; else {
              if (lit4 && hot[m >> 2]) { out[i] = glo[((m & 3) === 2 ? FLAME << 3 | 6 : HAZ << 3 | 4) << 4 | f]; continue; }
              c = 32768 | STEEL << 7 | c & 96 | Math.min(31, ((c & 31) * 3 >> 2) + ((m & 3) === 2 ? 11 : 1));
            }
          } else {
            c = z < 2.9 ? side[0].d[tx * 300 + uu[i]] : z < 6.5 ? side[1].d[(tx >> 2) * 150 + (uu[i] >> 1)] : side[2].d[(tx >> 4) * 75 + (uu[i] >> 2)];
            if (lit4) { X = dx * z; n = Math.round(X / 130 + 1.5); if (hot[n]) { q = Math.abs(X - (n - 1.5) * 130); if (q < 46 && ((w * 300 + q * 1.3) % 96) < 34) c = 34816 | HAZ << 7 | 20; } }
            for (n = 0; n < nC; n++) { q = carts[n].z - z; if (q < 5 && q > -0.3) { r = Math.abs(dx * z - (carts[n].lane - 1.5) * 130); if (q > 0) { if (r < 64 + q * 8) add = Math.max(add, 14 * (1 - q / 5) | 0); } else if (r < 40) { c = 32768 | INK << 7 | 1; add = 0; } } }
          }
        }
      }
      lev = c & 31; m = c >> 7 & 15;
      if (c & 2048) { out[i] = glo[(m << 3 | lev >> 2) << 4 | f]; continue; }
      hue = c >> 5 & 3; if (add > 2 && hue !== 1 && add * 1.5 + (dith[i] - 8) * 0.55 > (hue ? 9 : 4)) hue = 1;
      t = (lev + add + (dith[i] > 7 ? 1 : 0)) >> 2; if (t > 7) t = 7;
      out[i] = lut[((m << 2 | hue) << 3 | t) << 4 | f];
    }
    /* halos: lanterns and grave-fires that are on screen */
    for (n = 12; n >= 0; n--) {
      zk = (k0 + n) * GAP - sc; if (zk < 0.9 || zk > 15 || zk > end) continue;
      if (T[n] === 1) glow(out, VX, VY - 62 / zk, 74 / zk + 3, 46, 28, 10);
      if (T[n] === 4) { glow(out, VX - 262 / zk, VY + 16 / zk, 64 / zk + 2, 8, 34, 34); glow(out, VX + 262 / zk, VY + 16 / zk, 64 / zk + 2, 8, 34, 34); }
    }
    for (n = 0; n < v.carts.length; n++) if (v.carts[n].z >= CART - 0.1) oncoming(out, v.carts[n], sc);
    if (v.dust) for (n = 0; n < v.dust.length; n++) { q = v.dust[n]; add1(out, q.x | 0, q.y | 0, 60, 50, 38); if (q.life > 20) add1(out, (q.x | 0) + 1, q.y | 0, 60, 50, 38); }
    rider(out, v, sc);
    for (n = 0; n < v.carts.length; n++) if (v.carts[n].z < CART - 0.1) oncoming(out, v.carts[n], sc);
    if (v.sparks) for (n = 0; n < v.sparks.length; n++) { q = v.sparks[n]; r = q.life > 12 ? 0xffb8f0ff : q.life > 6 ? 0xff5ac4ff : 0xff2e7aff; for (y = 0; y < (q.life > 8 ? 2 : 1); y++) for (x = 0; x < (q.life > 8 ? 2 : 1); x++) put(out, (q.x | 0) + x, (q.y | 0) + y, r >>> 0); }
    if (v.fade > 0) for (f = 1 - Math.min(1, Math.ceil(v.fade * 8) / 8), i = 0; i < W * H; i++) { c = out[i]; out[i] = (255 << 24 | (c >> 16 & 255) * f << 16 | (c >> 8 & 255) * f << 8 | (c & 255) * f) >>> 0; }
    return out;
  }
  function edge(kind, dx, dy, zs, zk, k) {
    var q = Math.floor((dy * zs + 200) / 9), r = (zs - zk) / THICK, wood = kind < 2;
    return E(wood ? WOOD : BRICK, (dy < 0 && 92 / -dy < 252 / Math.abs(dx) ? 6 : 9) + (hs(wood ? Math.floor(r * 5) : q >> 2, k & 7, 77) - 0.5) * 5 + (r < 0.12 ? 7 : 0) + (kind === 1 || kind === 4 ? 6 : 0), wood ? 1 : 3);
  }
  function put(out, x, y, c) { if (x >= 0 && y >= 0 && x < W && y < H) out[y * W + x] = c; }
  function add1(out, x, y, r, g, b) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    var c = out[y * W + x]; out[y * W + x] = (255 << 24 | Math.min(255, (c >> 16 & 255) + b) << 16 | Math.min(255, (c >> 8 & 255) + g) << 8 | Math.min(255, (c & 255) + r)) >>> 0;
  }
  function glow(out, cx, cy, R, r, g, b) {
    var x, y, d, k, x1 = Math.min(W - 1, Math.ceil(cx + R)), y1 = Math.min(H - 1, Math.ceil(cy + R));
    for (y = Math.max(0, Math.floor(cy - R)); y <= y1; y++) for (x = Math.max(0, Math.floor(cx - R)); x <= x1; x++) {
      d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / R; if (d >= 1) continue;
      k = Math.floor((1 - d) * (1 - d) * 5 + (DITH[y * W + x] / 16 - 0.5) * 0.7 + 0.35) / 4; if (k > 0) add1(out, x, y, r * k, g * k, b * k);
    }
  }
  /* what the lamps on the line throw on a thing standing at depth z */
  function under(z, sc) { var w = z + sc, c = art.floor[zoneAt(w)][2].d[((w * WZ & 511) >> 4) * 75 + 37]; return [clamp(((c & 31) - 9) * 0.8, 0, 12), c >> 5 & 3]; }
  function stamp(out, b, x0, y0, s, L, f, a) {   /* b drawn at 1/s size on whole screen px */
    var w = Math.round(b.w / s), h = Math.round(b.h / s), x, y, X, Y, c, t, m, l;
    x0 = Math.round(x0); y0 = Math.round(y0);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      X = x0 + x; Y = y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      c = b.d[Math.min(b.h - 1, Math.floor((y + 0.5) * b.h / h)) * b.w + Math.min(b.w - 1, Math.floor((x + 0.5) * b.w / w))];
      if (!c || a < 1 && DITH[Y * W + X] / 16 >= a) continue;
      m = c >> 7 & 15; l = c & 31;
      if (c & 2048) { out[Y * W + X] = GLOW[(m << 3 | l >> 2) << 4 | f]; continue; }
      if (m !== INK) l += L[0] * (l > 14 ? 1 : 0.55);
      t = Math.min(7, (l + (DITH[Y * W + X] > 7 ? 1 : 0)) >> 2);
      out[Y * W + X] = LUT[((m << 2 | (l > 12 && L[0] > 2 ? L[1] : c >> 5 & 3)) << 3 | t) << 4 | f];
    }
  }
  function oncoming(out, c, sc) {
    var z = c.z, X = (c.lane - 1.5) * 130, L = under(z, sc), cx = VX + X / z, gy = VY + FLOOR / z;
    if (z < 0.7) return;
    L[0] += beam(X, 150, z, headX) * 0.7; if (L[0] > 4 && !L[1]) L[1] = 1;
    stamp(out, art.on, cx - 44 / z, gy - 82 / z, z, L, clamp(fogAt(z) * 0.8, 0, 15) | 0, 1);
    x2(out, cx, gy - 36 / z, z);
    glow(out, cx, gy - 36 / z, 40 / z + 7, 64, 42, 18);
  }
  function x2(out, cx, cy, z) { if (z < 5) return; for (var y = 0; y < 2; y++) for (var x = 0; x < 2; x++) put(out, Math.round(cx) - 1 + x, Math.round(cy) - 1 + y, 0xffc4f4ff); }   /* far off, the lamp is all you see */
  function rider(out, v, sc) {
    var L = under(CART, sc), x, y, d, c, gy = 226, lift = clamp((186 - v.y) / 30, 0, 1);
    if (sc + CART < END) for (y = -5; y <= 5; y++) for (x = -36; x <= 36; x++) {   /* its shadow stays on the ties when it jumps */
      d = Math.hypot(x / 36, y / 5); if (d > 1 - lift * 0.3 || gy + y >= H || v.x + x < 0 || v.x + x >= W) continue;
      c = out[(gy + y) * W + Math.round(v.x) + x]; out[(gy + y) * W + Math.round(v.x) + x] = (255 << 24 | (c >> 16 & 255) * 0.4 << 16 | (c >> 8 & 255) * 0.35 << 8 | (c & 255) * 0.35) >>> 0;
    }
    stamp(out, art.rider[v.turn & 3], v.x - 36 + (v.lean | 0), v.y - 38, 1, L, 0, v.alpha);
  }
  NEU.cartLook = { W: W, H: H, V: V, CART: CART, REACH: REACH, END: END, bake: bake, build: build, render: render };
})();
