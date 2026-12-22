/* The place where Calamitas is fought: a burnt cathedral over a sea of brimstone, an eclipse behind her, the fight boxed
   in by her own brick. One indexed picture per window size, recoloured for each of the four phases (PAL), so the scenery
   changes with her and costs one sprite. Inside the box the same picture is kept dark and flat: bullets own the light. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var N = 10, SKY = 0, ST = 10, IN = 20, IS = 30, EM = 40;   /* palette groups: sky, stone, both again inside the box, ember */
  var RAMP = [
    ['#0C0306', '#15050A', '#21070E', '#310A12', '#460E16', '#611419', '#82201B', '#AB341D', '#D65A22', '#F79A42'],
    ['#0C0402', '#180903', '#281205', '#3D1C07', '#582A09', '#7B3C0C', '#A45511', '#CC751A', '#EE9E32', '#FFD27A'],
    ['#09030E', '#120519', '#1C0828', '#2B0E3D', '#3E1558', '#562078', '#73319E', '#954CC8', '#BC76EA', '#E6B4FF'],
    ['#03050E', '#070C1D', '#0B152E', '#112246', '#1A3363', '#274A86', '#3C69AE', '#5F90D4', '#92BDF0', '#DCEEFF']];
  var GREY = ['#070609', '#0F0D12', '#19161D', '#252129', '#342E36', '#474047', '#5E565A', '#7A7070', '#9B8F88', '#C6BAAA'];
  var FIELD = ['#14050A', '#1A0C02', '#16041C', '#040818'];
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function palette(ph) {
    var sky = RAMP[ph].map(rgb), stone = GREY.map(rgb).map(function (c, i) { return mix(c, sky[i], 0.42); }), f = rgb(FIELD[ph]);
    function dim(c, i) { return mix(f, mix(sky[Math.min(i, 5)], c, 0.5), i < 1 ? 0 : 0.10 + 0.035 * Math.min(i, 7)); }
    return sky.concat(stone, sky.map(dim), stone.map(dim), sky.map(function (c, i) { return i > 6 ? c : mix(c, sky[7], 0.35); }));
  }
  function h2(x, y) { var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    var a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function puff(x, y) { return (1 - Math.abs(vn(x, y) * 2 - 1)) * 0.55 + (1 - Math.abs(vn(x * 2.1 + 9, y * 2.1) * 2 - 1)) * 0.28 + (1 - Math.abs(vn(x * 4.3, y * 4.3 + 5) * 2 - 1)) * 0.17; }
  var BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  /* W x H art px; the box ax, ay, aw, ah in the same px */
  function paint(W, H, ax, ay, aw, ah, ph) {
    var M = new Uint8Array(W * H), cx = ax + (aw >> 1), hy = Math.round(H * 0.77) - (ph === 1 ? 10 : 0), x, y, i, k, s;
    var ex = cx, ey = ay + Math.round(ah * 0.30), er = Math.round(ah * 0.21);
    function put(x, y, g, l) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) M[y * W + x] = g + Math.max(0, Math.min(N - 1, l | 0)); }
    function step(x, y, v) { return Math.floor(v + (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.7 + 0.5); }
    function box(x0, y0, w, h, g, l) { for (var b = 0; b < h; b++) for (var a = 0; a < w; a++) put(x0 + a, y0 + b, g, l); }

    /* smoke, lit from underneath by the sea; thinner and brighter towards the horizon and round the eclipse */
    for (y = 0; y < hy; y++) for (x = 0; x < W; x++) {
      var q = y / hy, sx = x / (58 + 50 * q) + vn(x / 90, y / 60) * 1.3, sy = y / (20 + 14 * (1 - q)), d = puff(sx, sy), un = d - puff(sx, sy + 0.30);
      var r = Math.hypot(x - ex, (y - ey) * 1.05), sun = Math.max(0, 1 - Math.abs(r - er) / (er * 1.5));
      put(x, y, SKY, step(x, y, 0.4 + 4.6 * Math.pow(q, 1.7) + (d - 0.45) * 2.6 + Math.max(0, un) * (5 + 8 * q) + sun * sun * 3.2));
    }
    /* the eclipse: a black disc, a broken corona, long thin rays */
    for (y = -er - 30; y <= er + 30; y++) for (x = -er - 30; x <= er + 30; x++) {
      r = Math.hypot(x, y); var an = Math.atan2(y, x), ray = vn(an * 7 + 40, 3) * vn(an * 19 + 80, 7);
      if (r < er) put(ex + x, ey + y, SKY, r > er - 2 && y > 0 ? 2 : 0);
      else if (r < er + 2.2) put(ex + x, ey + y, SKY, 9);
      else if (r < er + 4 + ray * 46) put(ex + x, ey + y, SKY, 8 - (r - er) / 7);
    }

    /* far ruins: towers and gable ends of a burnt town, nearer rows darker, warm from below */
    function tower(x0, w, top, l, seed) {
      var tip = h2(seed, 1), a, b, half = w >> 1, lean = x0 + half < cx ? 1 : -1;
      for (b = top; b < hy + 3; b++) for (a = 0; a < w; a++) {
        if (b < top + 9 && h2(x0 + (a >> 1), seed) * 9 > b - top + (tip > 0.5 ? 0 : 3)) continue;
        var up = (hy - b) / (hy - top), edge = lean > 0 ? w - 1 - a : a;
        put(x0 + a, b, ST, step(x0 + a, b, l + (edge === 0 ? 3 : edge < 3 ? 1 : 0) + Math.max(0, 0.55 - up) * 4 - ((b - top) % 11 === 10 ? 1 : 0)));
      }
      if (tip > 0.45) for (b = 0; b < w * 2.2; b++) { var hw = Math.max(0, Math.round(half * (1 - b / (w * 2.2)))); for (a = -hw; a <= hw; a++) put(x0 + half + a, top + 3 - b, ST, l + (a === hw * lean ? 3 : 0)); }
      for (b = top + 14; b < hy - 12; b += 24) if (h2(seed, b) > 0.3) for (k = 0; k < 12; k++) { var ww = k < 3 ? k : 2; for (a = -ww + (w > 14 ? 0 : 1); a <= ww - (w > 14 ? 0 : 1); a++) put(x0 + half + a, b + k, SKY, h2(seed, b) > 0.75 ? 8 - k / 5 : 6 - k / 4); }
    }
    for (i = 0, x = -6; x < W; i++) { k = h2(i, 11); tower(x, 8 + (k * 9 | 0), hy - 26 - (h2(i, 12) * 58 | 0), 3, i + 50); x += 13 + (h2(i, 13) * 18 | 0); }
    for (i = 0, x = -12; x < W; i++) { k = h2(i, 21); tower(x, 15 + (k * 14 | 0), hy - 34 - (h2(i, 22) * (Math.abs(x - cx) > aw / 2 ? 104 : 46) | 0), 2, i + 90); x += 30 + (h2(i, 23) * 40 | 0); }

    /* the sea: long level strokes, a bright road under the eclipse, crust plates */
    for (y = hy; y < H; y++) for (x = 0; x < W; x++) {
      q = (y - hy) / (H - hy); s = vn(x / (16 + 60 * q) + y * 3.1, y / (1.5 + 3.5 * q)); var road = Math.max(0, 1 - Math.abs(x - cx + (vn(y / 3, 5) - 0.5) * 30) / (30 + 190 * q));
      var crust = vn(x / (30 + 60 * q), y / (4 + 9 * q) + 40);
      put(x, y, SKY, crust > 0.62 ? 1 + (crust < 0.655 ? 7 : 0) : step(x, y, 7.4 - 2.8 * q + (s - 0.5) * 5 + road * 1.6));
    }
    for (x = 0; x < W; x++) if (h2(x >> 2, 5) > 0.25) put(x, hy, SKY, 9);

    /* the nave that is left: two clustered piers and the springing of one great arch, broken before it closes */
    function pier(px, dir) {
      var b, a, w = 34, base = H - 26, spring = Math.round(H * 0.30);
      function col(u, y) { var c = u % 12; return 2 + (c === 0 ? -2 : c < 3 ? 2 : c < 5 ? 1 : c > 9 ? -1 : 0); }
      for (b = spring; b < base; b++) for (a = 0; a < w; a++) {
        var u = dir > 0 ? w - 1 - a : a, lo = Math.max(0, (b - hy + 60) / (base - hy + 60)), jn = (b + (h2(u / 12 | 0, 3) * 9 | 0)) % 22;
        put(px + a, b, ST, step(px + a, b, col(u, b) + (u < 1 ? 4 : 0) + lo * 2.2 - (jn === 0 ? 2 : jn === 1 ? -1 : 0)));
      }
      for (b = 0; b < 9; b++) for (a = -5 - (b < 3 ? 2 : 0); a < w + 5 + (b < 3 ? 2 : 0); a++) { put(px + a, spring + b - 4, ST, b < 1 ? 6 : b === 3 || b === 8 ? 1 : 3 + ((a & 3) === 0 && b > 3 ? 2 : 0)); put(px + a, base - 14 + b * 2, ST, b < 1 ? 6 : 3 - (b & 1)); put(px + a, base - 13 + b * 2, ST, 2); }
      /* the arch: a segment of ring stones leaning in over the box, its end crumbled */
      var R = Math.round(W * 0.44), ox = dir > 0 ? px + w + R - 30 : px - R + 30, end = 0.62;
      for (var t = 0; t < end; t += 0.0016) {
        var tx = Math.cos(t), ty = Math.sin(t), vs = Math.floor(t / 0.062), cut = t > end - 0.09 ? h2(vs, 9) * 14 : 0;
        for (a = cut; a < 26; a++) {
          var X = ox - dir * (R - a + 4) * tx, Y = spring - 4 - (R - a + 4) * ty * 1.08, sj = t / 0.062 - vs;
          put(X, Y, ST, a < 1 ? 1 : a > 24 ? 7 : a > 18 ? 4 - (a === 19 ? 2 : 0) : sj < 0.09 ? 1 : 2 + (h2(vs, dir + 4) > 0.6 ? 1 : 0) + (sj < 0.2 ? 1 : 0));
        }
      }
    }
    var pw = Math.max(8, ((ax - 34) * 0.30) | 0);
    pier(pw, 1); pier(W - pw - 34, -1);

    /* chains: from the arch down to the corners of the box */
    function chain(x0, y0, x1, y1, sag) {
      var n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 5);
      for (var c = 0; c <= n; c++) { var p = c / n, X = x0 + (x1 - x0) * p, Y = y0 + (y1 - y0) * p + Math.sin(p * Math.PI) * sag;
        if (c & 1) { box(X - 1, Y - 2, 3, 5, ST, 5); put(X, Y - 1, ST, 0); put(X, Y, ST, 0); put(X, Y + 1, ST, 0); put(X - 1, Y - 2, ST, 7); } else box(X, Y - 2, 1, 5, ST, 4); }
    }
    chain(pw + 40, 0, ax - 5, ay - 5, 14); chain(W - pw - 40, 0, ax + aw + 4, ay - 5, 14);
    chain(pw + 30, hy - 30, ax - 5, ay + ah + 4, 16); chain(W - pw - 30, hy - 30, ax + aw + 4, ay + ah + 4, 16);

    /* the shore in front: black crag with a hot edge, a few spikes */
    for (x = 0; x < W; x++) {
      k = Math.abs(x - cx) / (W / 2); var top = H - 5 - k * k * 30 - vn(x / 17, 2) * 14 - vn(x / 5, 8) * 5 - (h2(x / 23 | 0, 31) > 0.7 ? Math.max(0, 14 - Math.abs(x % 23 - 11) * 2.4) : 0);
      for (y = Math.max(0, top | 0); y < H; y++) { s = y - (top | 0); put(x, y, ST, s < 1 ? 7 : s < 2 ? 4 : vn(x / 6, y / 4) > 0.62 ? 2 : 1); }
    }

    /* phases two and three: the sky splits */
    if (ph >= 2) for (i = 0; i < 9; i++) {
      x = W * (i + 0.5) / 9 + (h2(i, 61) - 0.5) * 30; if (Math.abs(x - cx) < 135) continue; var dx = h2(i, 62) - 0.5, len = 40 + h2(i, 63) * 80;
      for (y = 0; y < len; y++) { if (y % 7 === 0) dx = (h2(i * 9 + y, 64) - 0.5) * 2.4; x += dx; s = y < len * 0.4 ? 1 : 0; put(x - 1, y, SKY, 6); put(x, y, SKY, 9); put(x + 1, y, SKY, s ? 9 : 6); if (s) put(x + 2, y, SKY, 6); }
    }
    /* phase three: wings of cold fire open from the sides of the box */
    if (ph === 3) for (var sd = -1; sd < 2; sd += 2) for (i = 10; i >= 0; i--) {
      var a0 = -1.32 + i * 0.165, L = (i < 6 ? 150 - i * 7 : 118 - (i - 5) * 13) * Math.min(1, ax / 140), fx = sd < 0 ? ax - 6 : ax + aw + 5, fy = ay + ah * 0.40 + i * 5;
      for (k = 0; k < L; k += 0.5) {
        var p = k / L, wd = 11 * Math.sin(Math.min(1, p * 1.3 + 0.16) * Math.PI * 0.66) * (p > 0.8 ? Math.sqrt((1 - p) * 5) : 1), aa = a0 + p * p * 0.75;
        fx += Math.cos(aa) * 0.5 * sd; fy += Math.sin(aa) * 0.5;
        for (s = -wd; s <= wd; s += 0.7) { if (p > 0.35 && s > wd * 0.35 && (k + s * 1.6) % 14 < 1.4) continue; put(fx - Math.sin(aa) * s * sd, fy + Math.cos(aa) * s, SKY, (p > 0.22 && s < -wd + 1.3 ? 9 : p > 0.22 && Math.abs(s) < 0.5 ? 7 : 6.2 - (s + wd) / (2 * wd + 0.1) * 4) - (p < 0.22 ? 1 : 0)); }
      }
    }

    /* inside the box: the same place, dark and flat */
    for (y = ay; y < ay + ah; y++) for (x = ax; x < ax + aw; x++) if (x >= 0 && y >= 0 && x < W && y < H) M[y * W + x] += IN;
    if (ph === 1) for (x = ax; x < ax + aw; x++) { k = 5 + vn(x / 5, 71) * 13 + (h2(x, 72) > 0.8 ? 3 : 0); for (y = 0; y < k; y++) put(x, ay + ah - 1 - y, IN, 7 - y / k * 4); }

    /* her brick: charred blocks with live seams, a cut stone at each corner */
    var T = 8, seam = 0;
    function brick(X, Y, w, h, sd) {
      for (var b = 0; b < h; b++) for (var a = 0; a < w; a++) put(X + a, Y + b, ST, b === 0 || a === 0 ? 5 : b === h - 1 || a === w - 1 ? 0 : vn((X + a) / 3, (Y + b) / 3) > 0.6 ? 3 : 2);
      seam = h2(sd, 81); if (seam < 0.42) return;
      var u = 1 + (h2(sd, 82) * (w - 3) | 0), v = 1; while (v < h - 1) { put(X + u, Y + v, EM, seam > 0.8 ? 9 : 7); put(X + u + 1, Y + v, EM, 4); if (h2(sd, 83 + v) > 0.5) u = Math.max(1, Math.min(w - 3, u + (h2(sd, 93 + v) > 0.5 ? 1 : -1))); v++; }
    }
    for (x = 0, i = 0; x < aw; x += k, i++) { k = Math.min(aw - x, i % 3 === 1 ? 14 : 10); brick(ax + x, ay - T, k, T, i); brick(ax + x, ay + ah, k, T, i + 200); }
    for (y = 0, i = 0; y < ah; y += k, i++) { k = Math.min(ah - y, i % 3 === 1 ? 12 : 9); brick(ax - T, ay + y, T, k, i + 400); brick(ax + aw, ay + y, T, k, i + 600); }
    [[ax - T, ay - T], [ax + aw, ay - T], [ax - T, ay + ah], [ax + aw, ay + ah]].forEach(function (c) {
      box(c[0] - 3, c[1] - 3, 14, 14, ST, 0); box(c[0] - 2, c[1] - 2, 12, 12, ST, 3); box(c[0] - 2, c[1] - 2, 12, 1, ST, 7); box(c[0] - 2, c[1] - 2, 1, 12, ST, 6);
      for (var b = -3; b <= 3; b++) for (var a = -3; a <= 3; a++) if (Math.abs(a) + Math.abs(b) < 4) put(c[0] + 4 + a, c[1] + 4 + b, Math.abs(a) + Math.abs(b) === 3 ? ST : EM, Math.abs(a) + Math.abs(b) === 3 ? 0 : 9 - Math.abs(a) - Math.abs(b));
    });
    return { m: M, hy: hy };
  }

  function canvas(W, H, box, ph) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'); if (!g || !g.createImageData) return c;
    var im = g.createImageData(W, H), m = paint(W, H, box[0], box[1], box[2], box[3], ph).m, P = palette(ph), i, p;
    if (!im || !im.data) return c;
    for (i = 0; i < m.length; i++) { p = P[m[i]]; im.data[i * 4] = p[0]; im.data[i * 4 + 1] = p[1]; im.data[i * 4 + 2] = p[2]; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  }

  /* one art px is two view px, on a grid that starts at the box's corner */
  function draw(root, v) {
    var gfx = NEU.gfx, ox = (v.x & 1) - 2, oy = (v.y & 1) - 2, W = Math.ceil((v.w - ox) / 2) + 1, H = Math.ceil((v.h - oy) / 2) + 1;
    var box = [(v.x - ox) >> 1, (v.y - oy) >> 1, Math.ceil(v.aw / 2), Math.ceil(v.ah / 2)];
    var sp = new gfx.pixi.Sprite(gfx.texture('scal/place/' + W + '|' + H + '|' + box.join('|') + '|' + v.ph, function () { return canvas(W, H, box, v.ph); }));
    sp.position.set(ox, oy); sp.scale.set(2); root.addChild(sp);
    /* light walks on the sea, six steps a second */
    var g = new gfx.pixi.Graphics(), hy = Math.round(H * 0.77) - (v.ph === 1 ? 10 : 0), n = v.still ? 0 : Math.floor(v.t * 6), any = false;
    for (var i = 0; i < 70; i++) {
      if ((n + i * 5) % 14 > 4) continue;
      var y = hy + 1 + (h2(i, 41) * h2(i, 42) * (H - hy - 14) | 0), x = h2(i, 43 + ((n + i * 5) / 14 | 0) % 50) * W | 0;
      if (y >= box[1] - 9 && y < box[1] + box[3] + 9 && x > box[0] - 30 && x < box[0] + box[2] + 10) continue;
      g.rect(ox + x * 2, oy + y * 2, 8 + (i % 4) * 6, 2); any = true;
    }
    if (any) g.fill(RAMP[v.ph][9]);
    root.addChild(g);
  }
  NEU.scalLook = { draw: draw, paint: paint };
})();
