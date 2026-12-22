/* The place where Polterghast is fought: the flooded crypt under the dungeon, seen down its length. Every pixel is one
   ray through a hall of columns, burial niches and a pointed vault, lit by the ghost flames on the columns and by the
   soul gate at the far end, mirrored in the water. One indexed picture per window size, recoloured per phase; inside the
   fight box the same picture is kept dark and flat, because bullets own the light. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var N = 12, ST = 0, BN = 12, GL = 24, IN = 36;     /* palette groups: stone, bone and iron, ghost light; + IN inside the box */
  var STONE = [
    ['#04050D', '#080B1A', '#0E1329', '#151D3B', '#1E2A50', '#2A3A68', '#384E82', '#4A689E', '#6286BA', '#80A8D2', '#A8CCE8', '#D8F0FA'],
    ['#020A0B', '#051315', '#091F20', '#0E2E2D', '#15403B', '#1F554B', '#2C6E5D', '#3E8A71', '#58A888', '#7CC6A2', '#A8E2C2', '#DCFAE8'],
    ['#0A030A', '#150614', '#230A20', '#34102D', '#4A183C', '#63224A', '#803058', '#A04264', '#C05A72', '#DA7C88', '#F0A8A8', '#FFDCD4']];
  var GHOST = [
    ['#060A1C', '#0B1838', '#102A5A', '#164482', '#1C64AC', '#2688D0', '#3CACE8', '#62CCF6', '#8EE4FF', '#B8F4FF', '#DCFCFF', '#FFFFFF'],
    ['#03120E', '#062419', '#0A3C28', '#0E5A38', '#147C4A', '#20A062', '#38C27E', '#60DC9E', '#8EF0BE', '#B8FCD8', '#DCFFEE', '#FFFFFF'],
    ['#180410', '#30081C', '#520C2A', '#7A1238', '#A61C46', '#D02C52', '#EE4A62', '#FF7078', '#FF9C96', '#FFC4B8', '#FFE4DC', '#FFFFFF']];
  var BONE = ['#07060A', '#0F0D12', '#1A171D', '#28232A', '#3A333A', '#50474C', '#6A5F60', '#867A76', '#A4978C', '#C2B6A4', '#DED4C0', '#F6F0E2'];
  var FIELD = ['#070A14', '#061014', '#12060E'];
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function palette(ph) {
    var st = STONE[ph - 1].map(rgb), gl = GHOST[ph - 1].map(rgb), f = rgb(FIELD[ph - 1]);
    var all = st.concat(BONE.map(rgb).map(function (c, i) { return mix(c, st[i], 0.35); }), gl);
    return all.concat(all.map(function (c, i) { return mix(f, c, 0.10 + 0.030 * Math.min(i % N, 6)); }));
  }
  function h2(x, y) { var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    var a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  var BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  /* the hall, in metres-ish: x across, y down, z away; columns every P along the walls */
  var WC = 3.5, YF = 1.75, SP = -1.35, C = 1.5, R = WC + C, P = 3.6, Z0 = 2.1, END = Z0 + P * 8.5, FX = WC - 0.80, FY = -0.42;
  function colZ(z) { return Z0 + Math.round((z - Z0) / P) * P; }
  /* light from the flames on the two nearest pairs of columns and from the gate */
  function lit(x, y, z, nx, ny, nz) {
    var s = 0, k = Math.round((z - Z0) / P), i, sd, dx, dy, dz, d2, nd;
    for (i = k - 1; i <= k + 1; i++) { if (i < 0) continue;
      for (sd = -1; sd < 2; sd += 2) {
        dx = sd * FX - x; dy = FY - y; dz = Z0 + i * P - 0.05 - z; d2 = dx * dx + dy * dy + dz * dz + 0.10; nd = (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2);
        s += (Math.max(0, nd) * 0.85 + 0.15) * 1.15 / (d2 + 0.75);
      }
    }
    return s + Math.max(0, nz) * 0.5 / (1 + (END - z) * 0.35);
  }
  var o = { g: 0, v: 0, z: 0, w: 0 };
  /* first thing a ray meets. X, Y: slope of the ray per metre of depth; oy: height it starts from */
  function cast(X, Y, oy) {
    var sx = X < 0 ? -1 : 1, ax = Math.abs(X), t = END, hit = 0, z, y, x, q, k, i, a, b, c, d, nx = 0, ny = 0, nz = -1;
    if (Y !== 0) { z = (YF - oy) / Y; if (Y > 0 && z > 0 && z < t && oy < YF) { t = z; hit = 1; } }
    if (ax > 1e-6) { z = WC / ax; y = oy + Y * z; if (z < t && y >= SP) { t = z; hit = 2; } }
    if (Y < 0) {                                       /* the vault: two arcs that meet in a point */
      a = ax * ax + Y * Y; b = ax * C + Y * (oy - SP); c = C * C + (oy - SP) * (oy - SP) - R * R; d = b * b - a * c;
      if (d > 0) { z = (-b + Math.sqrt(d)) / a; if (z > 0 && z < t && oy + Y * z < SP) { t = z; hit = 3; } }
    }
    /* columns: a shaft, a capital, a foot */
    for (i = 0; i < 9; i++) {
      k = Z0 + i * P; if (k - 0.7 > t) break;
      a = 1 + ax * ax; b = k + WC * ax; c = k * k + WC * WC;
      for (q = 0; q < 3; q++) {
        var r = q === 0 ? 0.42 : q === 1 ? 0.62 : 0.60; d = b * b - a * (c - r * r); if (d <= 0) continue;
        z = (b - Math.sqrt(d)) / a; if (z <= 0.2 || z >= t) continue; y = oy + Y * z;
        if (q === 1 && (y < SP - 0.32 || y > SP + 0.16)) continue; if (q === 2 && y < YF - 0.42) continue;
        if (q === 0 && y < SP - 0.9) continue;
        t = z; hit = 4 + q; nx = (ax * z - WC) / r; nz = (z - k) / r;
      }
    }
    var L, u, v, m, e, g = ST, bright; x = X * t; y = oy + Y * t; z = t; o.z = t; o.w = 0;
    if (hit === 0) { o.g = GL; o.v = gate(x, y); return; }
    if (hit === 1) {                                   /* flagstones under a hand of water */
      u = x / 0.9 + 40; v = z / 0.9; m = u - Math.floor(u); e = v - Math.floor(v); bright = h2(Math.floor(u), Math.floor(v)) * 0.30 + 0.72;
      if (m < 0.05 || e < 0.05) bright = 0.35;
      L = lit(x, y, z, 0, -1, 0) * bright * 0.7; o.w = 1;
    } else if (hit === 2) {
      var zm = Math.floor((z - Z0) / P) * P + Z0 + P / 2, dz = z - zm, top = y < -0.35 ? 0.92 * Math.sqrt(Math.max(0, 1 - Math.pow((-0.35 - y) / 0.85, 1.6))) : 0.92;
      if (Math.abs(dz) < top && y < 1.12) {            /* a burial niche, 0.9 deep */
        var z2 = (WC + 0.9) / ax, y2 = oy + Y * z2;
        if (z2 - zm < 0.92 && y2 < 1.12) {
          u = (z2 - zm + 2) / 0.33; v = (y2 + 3) / 0.36; m = Math.floor(v); u += (m & 1) * 0.5; i = Math.floor(u); a = u - i - 0.5; b = v - m - 0.5; k = h2(i + Math.round(zm * 7), m + sx * 9);
          d = a * a * 1.3 + b * b; L = 0.30 * lit(sx * (WC + 0.1), y2, z2, -sx, 0, 0) + 0.06; g = BN;
          if (y2 < -0.55 || k < 0.10) { L *= 0.25; }
          else if (d > 0.23) L *= 0.12;
          else { L *= 1.7 - d * 3.4 - b * 0.8; if (b > -0.12 && b < 0.14 && Math.abs(Math.abs(a) - 0.17) < 0.09) L *= 0.12; if (b > 0.28 && ((u * 12) | 0) % 2) L *= 0.4; }
          x = sx * (WC + 0.9); z = z2;
        } else if (y2 >= 1.12 && (1.12 - oy) / Y < (zm + 0.92)) { L = lit(sx * WC, 1.12, z, 0, -1, 0) * 0.8; }
        else { u = (y + 9) / 0.42; L = 0.55 * lit(sx * (WC + 0.2), y, zm + 0.92, 0, 0, -1) * (u - Math.floor(u) < 0.10 ? 0.45 : 1) + 0.05; }
      } else {
        e = Math.abs(dz) - top; v = (y + 9) / 0.46; m = Math.floor(v); u = (z + (m & 1) * 0.45) / 0.9; i = Math.floor(u); a = (u - i) * 0.9; b = (v - m) * 0.46;
        bright = 0.72 + h2(i, m + 7 * sx) * 0.42 + (vn(z * 5, y * 7) - 0.5) * 0.25;
        if (y < 1.12 && e < 0.17 && e >= 0) { bright = e < 0.04 ? 1.5 : 1.12; if (y < -0.35 && ((Math.atan2(y + 0.35, dz) * 5.2 + 40) % 1) < 0.10) bright = 0.4; else if (y >= -0.35 && b < 0.045) bright = 0.4; }
        else if (a < 0.05 || b < 0.045) bright *= 0.35; else if (b < 0.10) bright *= 1.35; else if (b > 0.41) bright *= 0.75;
        if (y > 1.12) bright *= y < 1.22 ? 1.6 : 0.85;
        L = lit(x, y, z, -sx, 0, 0) * bright;
        /* damp running down from the cornice */
        if (y > SP && vn(z * 3.1 + 7, 2) > 0.62) L *= 1 - 0.45 * Math.max(0, 1 - (y - SP) / 2.4);
      }
    } else if (hit === 3) {
      nx = -(ax * z + C) / R * sx; ny = -(y - SP) / R; e = Math.abs(z - colZ(z));
      if (e < 0.30) { bright = e > 0.24 ? 0.5 : e > 0.17 ? 1.5 : 1.1; a = Math.atan2(SP - y, ax * z + C) * 11; if (a - Math.floor(a) < 0.08) bright *= 0.45; }
      else { a = Math.atan2(SP - y, ax * z + C) * 13; m = Math.floor(a); u = (z + (m & 1) * 0.4) / 0.8; i = Math.floor(u); bright = (0.55 + h2(i, m) * 0.28) * (a - m < 0.10 || u - i < 0.06 ? 0.45 : 1) * (e < 0.42 ? 0.5 : 1); }
      L = lit(x, y, z, nx, ny, 0) * bright;
    } else {                                           /* columns */
      a = Math.atan2(nz, -nx); bright = 1;
      if (hit === 4) { u = a * 3.6 + 40; m = u - Math.floor(u); bright = m < 0.16 ? 0.5 : m < 0.34 ? 1.25 : 0.95; v = (y + 9) / 0.62; if (v - Math.floor(v) < 0.055) bright *= 0.45; }
      else if (hit === 5) { v = (y - SP + 0.32) / 0.48; bright = v < 0.16 ? 1.7 : v < 0.24 ? 0.4 : v > 0.86 ? 0.5 : 0.95 + 0.4 * Math.sin(a * 9); }
      else { v = (y - YF + 0.42) / 0.42; bright = v < 0.14 ? 1.7 : v > 0.5 && v < 0.6 ? 0.4 : 0.95; }
      L = lit(x, y, z, nx * sx, 0, nz) * bright;
      
    }
    /* the air: ghost light from the gate thickens with distance */
    var f = 1 - Math.exp(-Math.max(0, z - 4) * 0.052);
    L = Math.log(1 + 9 * Math.max(0, L)) * 3.05;
    o.g = g; o.v = L * (1 - f) + (2.2 + 5.2 * f) * f;
    if (g === ST && f > 0.55) o.g = GL;
  }
  /* the gate at the end: a tall pointed opening full of light, barred with tracery */
  function gate(x, y) {
    var ax = Math.abs(x), w = 2.0, top = y < -0.6 ? w * Math.sqrt(Math.max(0, 1 - Math.pow((-0.6 - y) / 2.5, 1.7))) : w;
    if (ax > top + 0.35) return 2.6 + (h2(Math.floor((x + 90) / 0.8), Math.floor((y + 90) / 0.5)) > 0.5 ? 0.6 : 0);
    if (ax > top) return 5;
    if (ax < 0.10 || Math.abs(ax - 1.02) < 0.07 || (y < -0.5 && y > -0.68)) return 5;
    return 9.2 - Math.abs(y - 0.2) * 0.7;
  }

  /* W x H art px; the box ax, ay, aw, ah in the same px */
  function paint(W, H, ax, ay, aw, ah) {
    var M = new Uint8Array(W * H), cx = ax + aw / 2, vy = ay + Math.round(ah * 0.40), F = Math.max(W / 1.78, H) * 0.50, x, y, i, k, lights = [];
    function put(x, y, g, l) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) M[y * W + x] = g + Math.max(0, Math.min(N - 1, l | 0)); }
    function add(x, y, l, g) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; var p = y * W + x, v = M[p] % N + step(x, y, l); M[p] = (g === undefined || v < 4 ? M[p] - M[p] % N : g) + Math.min(N - 1, v); }
    function step(x, y, v) { return Math.floor(v + (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.36 + 0.5); }
    function box(x0, y0, w, h, g, l) { for (var b = 0; b < h; b++) for (var a = 0; a < w; a++) put(x0 + a, y0 + b, g, l); }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var X = (x + 0.5 - cx) / F, Y = (y + 0.5 - vy) / F;
      cast(X, Y, 0);
      if (o.w) {                                       /* water: the hall again, upside down, broken by ripples */
        var z = o.z, own = o.v, rp = (vn(X * z * 1.6 + 30, z * 5.5) - 0.5) * 0.045 + (vn(X * z * 5, z * 17) - 0.5) * 0.02, fr = 0.42 + 0.5 * Math.min(1, z / 16);
        cast(X + rp, -Y + rp * 0.6, 2 * YF); var gg = o.g, vv = o.v * 0.92;
        k = vn(X * z * 2.2 + 11, z * 8.5); var crest = k > 0.70 ? 1.2 : k < 0.24 ? -0.7 : 0;
        put(x, y, vv * fr > own * (1 - fr) ? gg : ST, step(x, y, own * (1 - fr) * 0.9 + vv * fr + crest));
      } else put(x, y, o.g, step(x, y, o.v));
    }
    function halo(lx, ly, r, s) { for (var b = -r; b <= r; b++) for (var a = -r; a <= r; a++) { var d = Math.hypot(a, b) / r; if (d < 1) add(lx + a, ly + b, s * (1 - d) * (1 - d), 1 - d + BAY[(b & 3) * 4 + (a & 3)] / 40 > 0.62 ? GL : undefined); } }
    /* an iron bracket and a bowl on every column; the flame itself is live */
    for (i = 6; i >= 0; i--) for (k = -1; k < 2; k += 2) {
      var zz = Z0 + i * P - 0.1, s = F / zz, lx = Math.round(cx + k * FX * s), ly = Math.round(vy + (FY + 0.32) * s), w = Math.max(1, Math.round(0.17 * s)), h = Math.max(1, Math.round(0.10 * s));
      box(k > 0 ? lx : lx - Math.round(0.42 * s), ly + h, Math.round(0.42 * s), Math.max(1, Math.round(0.05 * s)), BN, 3);
      for (y = 0; y < h * 2; y++) { var ww = Math.round(w * (1 - y / (h * 2.6))); for (x = -ww; x <= ww; x++) put(lx + x, ly + y, BN, y === 0 ? 8 : x < -ww * 0.3 ? 5 : x > ww * 0.6 ? 2 : 4); }
      halo(lx, ly - Math.round(0.18 * s), Math.round(0.8 * s), 2.6);
      lights.push([lx, ly, s]);
    }

    /* cages on chains, hung close to the eye on both sides */
    function chain(x0, y0, x1, y1, sag) {
      var n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5));
      for (var c = 0; c <= n; c++) { var p = c / n, X = x0 + (x1 - x0) * p, Y = y0 + (y1 - y0) * p + Math.sin(p * Math.PI) * sag;
        if (c & 1) { box(X - 1, Y - 2, 3, 5, BN, 5); put(X, Y - 1, BN, 0); put(X, Y, BN, 0); put(X, Y + 1, BN, 0); put(X - 1, Y - 2, BN, 8); } else box(X, Y - 2, 1, 5, BN, 4); }
    }
    function cage(x0, top, r, h, sd) {
      chain(x0, -4, x0, top - 6, 0);
      for (y = 0; y < h; y++) {
        var hw = y < r ? Math.round(r * Math.sqrt(1 - Math.pow(1 - y / r, 2))) : r;
        if (y === 0) { box(x0 - 3, top - 3, 7, 4, BN, 4); box(x0 - 3, top - 3, 7, 1, BN, 8); }
        for (var b = -3; b <= 3; b++) { x = Math.round(Math.sin(b / 3 * Math.PI / 2) * hw); put(x0 + x, top + y, BN, b * sd > 1 ? 7 : b === 0 ? 5 : 3); }
        if (y === r || y === h - 1 || y === ((r + h) >> 1)) for (x = -hw - 1; x <= hw + 1; x++) { put(x0 + x, top + y, BN, x * sd > hw * 0.4 ? 8 : 5); put(x0 + x, top + y + 1, BN, 1); }
      }
      /* someone was left inside */
      var sx = x0 - sd * 2, sy = top + h - 9;
      box(sx - 4, sy - 5, 9, 7, BN, 8); box(sx - 3, sy - 6, 7, 1, BN, 9); box(sx - 3, sy + 2, 7, 2, BN, 6); put(sx - 2, sy + 3, BN, 1); put(sx, sy + 3, BN, 1); put(sx + 2, sy + 3, BN, 1);
      box(sx - 3, sy - 2, 2, 3, BN, 0); box(sx + 2, sy - 2, 2, 3, BN, 0); put(sx, sy + 1, BN, 1);
      box(sx - 6, sy + 5, 12, 2, BN, 6); box(sx - 5, sy + 7, 11, 1, BN, 3);
    }
    if (ax > 70) { cage(Math.round(ax * 0.24), Math.round(H * 0.10), 13, 44, 1); cage(W - Math.round(ax * 0.20), Math.round(H * 0.19), 11, 36, -1); }

    /* inside the box: the same place, dark and flat */
    for (y = ay; y < ay + ah; y++) for (x = ax; x < ax + aw; x++) if (x >= 0 && y >= 0 && x < W && y < H) M[y * W + x] += IN;

    /* the frame: riveted dungeon iron, a skull on each corner */
    var T = 6;
    for (x = -T; x < aw + T; x++) for (y = 0; y < T; y++) { var l = y === 0 ? 7 : y === T - 1 ? 0 : y === 1 ? 5 : 3, jn = (x + T) % 32; if (jn === 0) l = 0; else if (jn === 1) l += 1; if (y > 1 && y < 4 && (jn === 5 || jn === 6 || jn === 27 || jn === 28)) l = y === 2 ? 9 : 5; put(ax + x, ay - T + y, BN, l); put(ax + x, ay + ah + y, BN, l); }
    for (y = -1; y < ah + 1; y++) for (x = 0; x < T; x++) { l = x === 0 ? 7 : x === T - 1 ? 0 : x === 1 ? 5 : 3; jn = (y + 1) % 32; if (jn === 0) l = 0; else if (jn === 1) l += 1; if (x > 1 && x < 4 && (jn === 5 || jn === 6 || jn === 27 || jn === 28)) l = jn === 5 || jn === 27 ? 9 : 5; put(ax - T + x, ay + y, BN, l); put(ax + aw + x, ay + y, BN, l); }
    var SK = ['..######..', '.#hhhhhh#.', '#hhmmmmmm#', '#hmmmmmmd#', '#m##mm##d#', '#m#g##g#d#', '#mm#mm#md#', '.#mm##md#.', '.#m#mm#d#.', '..#m##d#..', '...####...'];
    [[ax - T - 2, ay - T - 3], [ax + aw - 2, ay - T - 3], [ax - T - 2, ay + ah - 2], [ax + aw - 2, ay + ah - 2]].forEach(function (c) {
      SK.forEach(function (row, b) { for (var a = 0; a < 10; a++) { var q = row[a]; if (q !== '.') put(c[0] + a, c[1] + b, q === 'g' ? GL : BN, q === '#' ? 0 : q === 'h' ? 10 : q === 'm' ? 8 : q === 'g' ? 9 : 5); } });
    });
    return { m: M, lights: lights };
  }

  var pic: any = null;
  /* the picture for this window, box (art px) and phase: { m, lights, c: canvas per phase }. Only the colours change with the phase. */
  function place(W, H, box, ph) {
    var key = W + '|' + H + '|' + box.join('|');
    if (!pic || pic.key !== key) { pic = paint(W, H, box[0], box[1], box[2], box[3]); pic.key = key; pic.c = {}; }
    if (pic.c[ph]) return pic;
    var c = pic.c[ph] = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext && c.getContext('2d'), im = g && g.createImageData && g.createImageData(W, H), pal = palette(ph), i, q;
    if (!im || !im.data) return pic;
    for (i = 0; i < pic.m.length; i++) { q = pal[pic.m[i]]; im.data[i * 4] = q[0]; im.data[i * 4 + 1] = q[1]; im.data[i * 4 + 2] = q[2]; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return pic;
  }

  /* one art px is two view px, on a grid that starts at the box's corner. v: w, h, x, y, aw, ah (view px), ph */
  function at(v) {
    var ox = (v.x & 1) - 2, oy = (v.y & 1) - 2, W = Math.ceil((v.w - ox) / 2) + 1, H = Math.ceil((v.h - oy) / 2) + 1;
    var box = [(v.x - ox) >> 1, (v.y - oy) >> 1, Math.ceil(v.aw / 2), Math.ceil(v.ah / 2)], p = place(W, H, box, v.ph);
    return { key: 'polt/place/' + p.key + '|' + v.ph, c: p.c[v.ph], x: ox, y: oy, box: box, lights: p.lights };
  }
  /* what lives outside the box: the flames in their bowls and souls that rise from the water. Eight steps a second. */
  function live(g, v) {
    var a = at(v), n = v.still ? 0 : Math.floor(v.now / 125), G = GHOST[v.ph - 1], key = n + a.key, i, x, y, k, q;
    if (g.poltKey === key) return;
    g.poltKey = key; g.clear();
    function out(x, y, m) { return x < v.x - m || x > v.x + v.aw + m || y < v.y - m || y > v.y + v.ah + m; }
    a.lights.forEach(function (l, i) {
      var fx = a.x + l[0] * 2, fy = a.y + l[1] * 2, h = Math.round(l[2] * (0.46 + 0.07 * h2(n, i))), w = l[2] * 0.115;
      if (!out(fx, fy - h, 20)) return;
      for (q = 0; q < 3; q++) {
        var hh = Math.round(h * [1, 0.66, 0.36][q]), ww = w * [1, 0.66, 0.34][q];
        for (y = 0; y < hh; y++) {
          var t = y / hh, hw = Math.round(ww * Math.sin(Math.PI * (0.18 + 0.82 * Math.pow(t, 0.7)))), sw = Math.round(Math.sin(n * 1.1 - t * 4.2 + i * 2) * t * w * 0.42);
          if (hw > 0) g.rect(fx + (sw - hw) * 2, fy - y * 2, hw * 4, 2);
        }
        g.fill(G[[5, 8, 11][q]]);
      }
    });
    for (i = 0; i < 26; i++) {
      k = (n + i * 11) % 56; x = Math.round(h2(i, 5 + ((n + i * 11) / 56 | 0)) * v.w / 2) * 2 + Math.round(Math.sin(k / 6 + i) * 3) * 2; y = v.h - 30 - k * 2 * (2 + i % 3);
      if (!out(x, y, 26)) continue;
      g.rect(x, y, 4, 4).rect(x + (Math.sin(k / 6 + i) > 0 ? -2 : 2), y + 4, 2, 6);
    }
    g.fill({ color: G[8], alpha: 0.55 });
  }
  /* what hangs over the water shines in it: level strokes under x, y that change six times a second */
  function shine(g, x, y, col, now, still) {
    var n = still ? 0 : Math.floor(now / 166), i, hw, k;
    for (i = -5; i <= 5; i++) {
      k = h2(i, n + 7); if (k < 0.22) continue;
      hw = Math.round(66 * Math.sqrt(1 - i * i / 32) * (0.35 + 0.65 * k)) * 2;
      g.rect((x | 0) - hw + Math.round((h2(i, n + 90) - 0.5) * 20) * 2, (y | 0) + i * 8, hw * 2, k > 0.7 ? 4 : 2);
    }
    g.fill({ color: col, alpha: 0.26 });
  }
  NEU.poltLook = { at: at, live: live, shine: shine, paint: paint, palette: palette };
})();
