/* look-lab.js — the art of Draedon's hangar (rooms-x.js). A machine cathedral:
   near-black violet plates, steel ribs, bone highlights, light only from
   machines. The room is baked once with holes where the windows are; behind
   them three parallax planes hold the half-built mechs. Everything is drawn on
   the engine's own pixel grid. NEU.lab (rooms-x.js) is the clockwork.
   prefers-reduced-motion holds the decoration still; the tests keep moving. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds;
  if (!KK || !KK.kind) return;
  var T = 16;

  function reduced() {
    try {
      if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  function lab() { return NEU.lab; }
  function lit(k) { return !!(NEU.lab && NEU.lab.lit(k)); }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function ctx(c) { var g = c.getContext('2d'); if (g) g.imageSmoothingEnabled = false; return g; }
  function rect(g) { return function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); }; }
  function hash(a, b, s) { var n = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }

  /* a world-pixel painter over the engine's frame: origin = where world (0,0) is on screen */
  function view(g, e, d) {
    var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S);
    var vw = (g.canvas && g.canvas.width) || window.innerWidth || 1280;
    try { g.imageSmoothingEnabled = false; } catch (x) {}
    return {
      S: S, cx: (vw / 2 - ox) / S, w: vw / S,
      R: function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S); },
      I: function (cv, x, y) { if (cv && cv.width) g.drawImage(cv, ox + Math.round(x) * S, oy + Math.round(y) * S, cv.width * S, cv.height * S); },
      clip: function (x, y, w, h, fn) {
        g.save(); g.beginPath(); g.rect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S); g.clip();
        try { fn(); } finally { g.restore(); }
      }
    };
  }
  NEU.labArt = { view: view, mk: mk, ctx: ctx, rect: rect, hash: hash, limb: limb, disc: disc, reduced: reduced };   /* look-yard paints with the same brush */
  /* a stepped line of square brush: crisp at any angle */
  function limb(R, x0, y0, x1, y1, w, c) {
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2)), i;
    for (i = 0; i <= n; i++) R(Math.round(x0 + (x1 - x0) * i / n - w / 2), Math.round(y0 + (y1 - y0) * i / n - w / 2), w, w, c);
  }
  function armLimb(R, x0, y0, x1, y1, w) {
    limb(R, x0, y0, x1, y1, w + 2, '#05060B');
    limb(R, x0, y0, x1, y1, w, '#2A323E');
    limb(R, x0 - 1, y0 - 2, x1 - 1, y1 - 2, Math.max(2, w - 5), '#414D5E');
    limb(R, x0 - 2, y0 - 3, x1 - 2, y1 - 3, 1, '#8C9FB4');
  }
  function disc(R, cx, cy, rx, ry, c) {
    var y, k;
    for (y = -ry; y <= ry; y++) { k = Math.round(rx * Math.sqrt(Math.max(0, 1 - y * y / (ry * ry + 0.5)))); R(cx - k, cy + y, k * 2 + 1, 1, c); }
  }

  /* ── the mech sheets (already half size: 1 px = 1 art px) ─────── */
  var pics = {};
  function pic(n) {
    var i = pics[n];
    if (!i) { i = pics[n] = new Image(); i.src = 'img/act4/exo/' + n + '.png'; }
    return i.complete && i.naturalWidth ? i : null;
  }
  /* frame 0 of a sheet, turned in quarter turns only, so no pixel is resampled */
  function stamp(g, name, fw, fh, x, y, quarter?) {
    var i = pic(name);
    if (!i) return;
    g.save();
    g.translate(x, y);
    if (quarter === 1) { g.translate(fh, 0); g.rotate(Math.PI / 2); }
    else if (quarter === 2) { g.translate(fw, fh); g.rotate(Math.PI); }
    else if (quarter === 3) { g.translate(0, fw); g.rotate(-Math.PI / 2); }
    g.drawImage(i, 0, 0, fw, fh, 0, 0, fw, fh);
    g.restore();
  }
  function ready(list) { var ok = true; list.forEach(function (n) { if (!pic(n)) ok = false; }); return ok; }
  var baked = {};
  function once(key, w, h, need, paint) {
    var c = baked[key], g;
    if (c) return c;
    if (need && !ready(need)) return null;
    c = mk(w, h); g = ctx(c);
    if (!g) return null;
    paint(g, rect(g));
    return (baked[key] = c);
  }
  /* push a finished drawing back into the dark, then relight what shines */
  function dim(g, w, h, a) {
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(10,8,22,' + a + ')'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }
  /* a 1 px steel edge up-left of a silhouette, so a machine reads in the dark */
  function rim(g, src, col) {
    var m = mk(src.width, src.height), mg = ctx(m);
    mg.drawImage(src, 0, 0); mg.globalCompositeOperation = 'source-in'; mg.fillStyle = col; mg.fillRect(0, 0, m.width, m.height);
    g.globalCompositeOperation = 'destination-over';
    g.drawImage(m, -1, -1); g.drawImage(m, 1, -1);
    g.globalCompositeOperation = 'source-over';
  }
  function chain(R, x, y0, y1) {
    for (var y = y0, k = 0; y < y1; y += 4, k++) {
      if (k & 1) { R(x + 1, y - 1, 2, 6, '#2A323E'); continue; }   /* a link seen edge-on */
      R(x, y, 4, 4, '#414D5E'); R(x + 1, y + 1, 2, 2, '#05060B');
    }
  }

  /* Thanatos hangs on chains, two links still bare spine */
  function mechWorm() {
    return once('worm', 200, 104, ['th-head', 'th-body1', 'th-body2', 'th-spine1', 'th-head-glow', 'th-body1-glow', 'th-body2-glow'], function (g, R) {
      chain(R, 24, 0, 30); chain(R, 63, 0, 26); chain(R, 140, 0, 38);
      stamp(g, 'th-body2', 68, 50, -6, 6, 1);
      stamp(g, 'th-spine1', 74, 49, 30, 12, 1);
      stamp(g, 'th-body1', 74, 49, 62, 18, 1);
      stamp(g, 'th-head', 52, 87, 101, 27, 1);
      dim(g, 200, 104, 0.08);
      stamp(g, 'th-body2-glow', 68, 50, -6, 6, 1);
      stamp(g, 'th-body1-glow', 74, 49, 62, 18, 1);
      stamp(g, 'th-head-glow', 52, 87, 101, 27, 1);
      rim(g, g.canvas, '#5F7188');
    });
  }
  /* Ares: one arm fitted, one socket still open, a cannon waiting on the gantry */
  function mechAres() {
    return once('ares', 208, 128, ['ar-body', 'ar-body-glow', 'ar-laser-cannon', 'ar-tesla-cannon'], function (g, R) {
      chain(R, 66, 0, 24); chain(R, 140, 0, 24);
      armLimb(R, 72, 52, 40, 40, 9); armLimb(R, 40, 40, 30, 72, 8);
      armLimb(R, 134, 52, 162, 42, 9);
      R(158, 36, 9, 12, '#05060B'); R(160, 38, 5, 8, '#1B2028');
      for (var i = 0; i < 4; i++) limb(R, 163 + i, 44 + i, 168 + i * 4, 58 + (i % 2) * 14, 1, i % 2 ? '#8E1F22' : '#5B46A8');
      stamp(g, 'ar-body', 110, 126, 48, 0);
      stamp(g, 'ar-laser-cannon', 77, 45, 0, 62);
      stamp(g, 'ar-tesla-cannon', 86, 54, 122, 74);
      dim(g, 208, 128, 0.2);
      stamp(g, 'ar-body-glow', 110, 126, 48, 0);
      rim(g, g.canvas, '#414D5E');
    });
  }
  /* the twins: green one further back */
  function mechTwins() {
    return once('twins', 196, 120, ['artemis', 'apollo', 'artemis-glow', 'apollo-glow'], function (g, R) {
      var back = mk(102, 113), bg = ctx(back);
      stamp(bg, 'apollo', 102, 113, 0, 0); dim(bg, 102, 113, 0.42); stamp(bg, 'apollo-glow', 102, 113, 0, 0);
      chain(R, 132, 0, 20); chain(R, 158, 0, 20); chain(R, 34, 0, 16); chain(R, 76, 0, 16);
      g.drawImage(back, 92, 8);
      var front = mk(102, 113), fg = ctx(front);
      stamp(fg, 'artemis', 102, 113, 0, 0); dim(fg, 102, 113, 0.1); stamp(fg, 'artemis-glow', 102, 113, 0, 0);
      g.drawImage(front, 8, 0);
      rim(g, g.canvas, '#5F7188');
    });
  }

  /* far plane of the hangar: towers, a crane, a storm seen through the roof */
  function farPlane() {
    return once('far', 1500, 132, null, function (g, R) {
      var bands = ['#05060B', '#090A12', '#0E0C1C', '#141130', '#1A1640'], i, x, w, h, j, k;
      for (i = 0; i < 5; i++) R(0, i * 26, 1500, 28, bands[i]);
      for (i = 1; i < 5; i++) for (x = 0; x < 1500; x += 2) R(x + (i & 1), i * 26 - 1, 1, 1, bands[i]);
      for (x = 8, k = 0; x < 1500; x += w + 12 + (hash(k, 2, 1) * 30 | 0), k++) {
        w = 14 + (hash(k, 0, 1) * 30 | 0); h = 30 + (hash(k, 1, 1) * 80 | 0);
        R(x, 132 - h, w, h, '#0A0914'); R(x, 132 - h, w, 1, '#2C2358'); R(x + (w >> 1), 132 - h - 9, 1, 9, '#0A0914');
        for (j = 0; j < 5; j++) if (hash(k, j, 7) > 0.62) R(x + 3 + (hash(k, j, 8) * (w - 6) | 0), 132 - h + 6 + j * 11, 2, 1, j % 3 ? '#1C7A94' : '#5B46A8');
      }
      for (i = 0; i < 3; i++) {   /* gantry cranes */
        x = 180 + i * 470;
        R(0 + x, 14, 190, 4, '#10111C'); R(x, 14, 190, 1, '#26273C');
        for (j = 0; j < 190; j += 12) { limb(R, x + j, 18, x + j + 6, 28, 1, '#10111C'); limb(R, x + j + 6, 28, x + j + 12, 18, 1, '#10111C'); }
        R(x, 28, 190, 2, '#10111C'); R(x + 36 + i * 50, 30, 1, 34, '#26273C'); R(x + 33 + i * 50, 64, 7, 5, '#10111C');
      }
    });
  }
  /* near plane: the scaffold in front of the machines, one per window */
  function nearPlane(k, w, h) {
    return once('near' + k, w, h, null, function (g, R) {
      var deck = h - 16 - k * 3, x;
      R(0, deck, w, 5, '#05060B'); R(0, deck, w, 1, '#414D5E');
      for (x = 6 + k * 7; x < w; x += 26) { R(x, deck - 10, 2, 10, '#05060B'); R(x, deck - 10, 1, 10, '#2A323E'); }
      R(0, deck - 11, w, 2, '#10111C'); R(0, deck - 11, w, 1, '#414D5E');
      var post = [14, w - 26, 40][k % 3];
      R(post, 0, 6, h, '#05060B'); R(post + 1, 0, 1, h, '#2A323E');
      for (x = 4; x < h; x += 18) { limb(R, post + 6, x, post + 17, x + 12, 2, '#05060B'); R(post + 2, x, 2, 2, '#8C9FB4'); }
      for (x = 0; x < 3; x++) {   /* slack cables */
        var x0 = w * (0.2 + x * 0.27), len = 40 + x * 26, i;
        for (i = 0; i <= len; i += 2) R(x0 + i, Math.round(Math.sin(i / len * Math.PI) * (16 + x * 9 + k * 4)), 2, 2, '#05060B');
      }
    });
  }

  /* ── windows ──────────────────────────────────────────────────── */
  var WIN = [
    { x: 168, y: 20, w: 152, h: 96 }, { x: 352, y: 10, w: 192, h: 106 },
    { x: 576, y: 20, w: 176, h: 96 }, { x: 800, y: 4, w: 160, h: 78 }
  ];
  var ARCH = [12, 9, 7, 5, 4, 3, 2, 1, 1];
  var DOORS = [256, 480, 640], CHAMBERS = ['vent', 'hand', 'eye'], PING = ['#3BD0E2', '#FF6A4A', '#F28A2E'];
  var EYE = { x: 8 + 51, y: 23 };   /* Artemis' lens inside its composite */

  function hangar(v, t, player) {
    var far = farPlane(), still = reduced(), i, w, mech, mx, my, dx, q;
    /* far: one strip behind every window, sliding with the camera; the wall drawn over it cuts the panes out */
    v.R(160, 0, 808, 128, '#05060B');
    if (far) v.I(far, -250 + (still ? 0 : (v.cx - 500) * 0.45), -10);
    for (i = 0; i < 4; i++) {
      w = WIN[i];
      if (w.x + w.w < v.cx - v.w / 2 || w.x > v.cx + v.w / 2) continue;
      dx = still ? 0 : v.cx - (w.x + w.w / 2);
      v.clip(w.x, w.y, w.w, w.h, function () {
        if (!still && i === 3 && (t / 90 | 0) % 71 < 2) { v.R(w.x + 30, w.y, 2, 24, '#9A7CFF'); v.R(w.x + 32, w.y + 22, 2, 16, '#D9CCFF'); v.R(w.x + 28, w.y + 36, 2, 14, '#9A7CFF'); }
        mech = i === 0 ? mechWorm() : i === 1 ? mechAres() : i === 2 ? mechTwins() : null;
        if (mech) {
          q = still ? 0 : Math.round(Math.sin(t / 1900 + i * 2) * 1.6);
          mx = Math.round(w.x + (w.w - mech.width) / 2 + Math.max(-60, Math.min(60, dx * 0.18)));
          my = w.y + (i === 1 ? -4 : i === 2 ? 2 : 6) + q;
          v.I(mech, mx, my);
          if (i === 2 && player) {   /* the orange eye has found you */
            var ex = mx + EYE.x, ey = my + EYE.y;
            var lx = Math.max(-5, Math.min(5, Math.round((player.x - ex) / 22))), ly = Math.max(-2, Math.min(3, Math.round((player.y - ey) / 60)));
            disc(v.R, ex, ey, 9, 6, '#A84E18'); disc(v.R, ex, ey - 1, 8, 5, '#F28A2E'); disc(v.R, ex + lx, ey + ly, 3, 4, '#42200F');
            v.R(ex + lx - 1, ey + ly - 3, 2, 2, '#FFF1B0');
          }
          if (i === 1 && !still) {   /* someone is still welding the empty socket */
            var f = t / 70 | 0;
            if (f % 34 < 12) for (var s = 0; s < 7; s++) v.R(mx + 162 + (hash(f, s, 1) * 16 - 8), my + 42 + (f % 34) + hash(f, s, 2) * 8, 1, 1 + (s & 1), s % 3 ? '#FFC27A' : '#FFF1B0');
          }
        }
        if (i < 3) v.I(nearPlane(i, w.w + 40, w.h), w.x - 20 + (still ? 0 : Math.round(dx * 0.07)), w.y);
      });
    }
  }

  /* ── the room itself ──────────────────────────────────────────── */
  function bakeRoom(room) {
    var W = room.w * T, H = room.h * T;
    return once('room' + room.id, W, H, null, function (g, R) {
      var x, y, i, k;
      function wall(a, b) { return a < 0 || b < 0 || a >= room.w || b >= room.h || room.grid[b].charAt(a) === '#'; }
      R(0, 0, W, H, '#07060C');
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
        if (wall(x, y)) wallCell(R, wall, x, y);
        else floorCell(R, room, x, y);
      }
      /* long shadows: walls throw theirs down and to the right */
      g.globalAlpha = 0.5;
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (!wall(x, y)) {
        if (wall(x, y - 1)) { R(x * T, y * T, T, 4, '#000000'); R(x * T, y * T + 4, T, 3, 'rgba(0,0,0,0.45)'); }
        if (wall(x - 1, y)) R(x * T, y * T, 4, T, '#000000');
      }
      g.globalAlpha = 1;
      dress(g, R);
      /* windows: a heavy frame, then the hole, then thin mullions */
      for (i = 0; i < WIN.length; i++) {
        var w = WIN[i];
        for (k = 0; k < w.h; k++) {
          var n = k < ARCH.length ? ARCH[k] : 0;
          R(w.x - 6 + n, w.y + k - 5, w.w + 12 - 2 * n, 1, k < 1 ? '#8C9FB4' : '#2A323E');
        }
        R(w.x - 6, w.y + w.h - 5, w.w + 12, 11, '#1B2028'); R(w.x - 8, w.y + w.h, w.w + 16, 2, '#8C9FB4'); R(w.x - 8, w.y + w.h + 2, w.w + 16, 2, '#414D5E');
        for (k = 0; k < w.h; k++) {
          n = k < ARCH.length ? ARCH[k] : 0;
          g.clearRect(w.x + n, w.y + k, w.w - 2 * n, 1);
          if (n) { R(w.x + n - 1, w.y + k, 1, 1, '#C3D0DB'); R(w.x + w.w - n, w.y + k, 1, 1, '#5F7188'); }
        }
        R(w.x, w.y + 9, 1, w.h - 9, '#C3D0DB'); R(w.x + w.w - 1, w.y + 9, 1, w.h - 9, '#414D5E');
        var bays = Math.round(w.w / 50);
        for (k = 1; k < bays; k++) { x = w.x + Math.round(w.w * k / bays); R(x - 1, w.y, 3, w.h, '#10111C'); R(x - 1, w.y, 1, w.h, '#414D5E'); R(x - 2, w.y + w.h - 7, 5, 7, '#1B2028'); }
      }
    });
  }
  /* deck plates two tiles square, laid straight: the walls keep the brickwork to themselves */
  function floorCell(R, room, x, y) {
    var X = x * T, Y = y * T, ch = room.grid[y].charAt(x), q = hash(x >> 1, y >> 1, 3);
    R(X, Y, T, T, q > 0.75 ? '#1C1D2F' : q > 0.3 ? '#191A2A' : '#171826');
    if (y & 1) R(X, Y + 15, T, 1, '#0B0B14'); else R(X, Y, T, 1, '#2A2C42');
    if (x & 1) R(X + 15, Y, 1, T, '#0B0B14'); else R(X, Y, 1, T, '#23253A');
    if (hash(x >> 1, y >> 1, 4) > 0.6) R(X + (x & 1 ? 12 : 3), Y + (y & 1 ? 12 : 3), 1, 1, '#4A4C68');
    if (hash(x, y, 9) > 0.93) { R(X + 3, Y + 9, 6, 1, '#262840'); R(X + 7, Y + 10, 5, 1, '#10111C'); }
    if (hash(x, y, 11) > 0.96) { R(X + 4, Y + 5, 7, 4, '#12131F'); R(X + 5, Y + 6, 4, 1, '#2C2358'); }
    if (ch === ',') {   /* a lit seam in the deck */
      R(X, Y + 6, T, 4, '#05060B'); R(X + 2, Y + 7, 9, 2, '#0D2E40'); R(X + 3, Y + 7, 3, 1, '#3BD0E2'); R(X, Y + 5, T, 1, '#2A323E'); R(X, Y + 10, T, 1, '#2A323E');
    } else if (ch === '=') {
      for (var i = 0; i < T; i++) R(X + i, Y + 2, 1, 12, ((i + 4) / 4 | 0) & 1 ? '#3C2C12' : '#0E0C10');
      R(X, Y + 1, T, 1, '#96702A'); R(X, Y + 14, T, 1, '#05060B');
    }
  }
  function wallCell(R, wall, x, y) {
    var X = x * T, Y = y * T, f1 = !wall(x, y + 1), f2 = !f1 && !wall(x, y + 2), rib = x % 4 === 2;
    if (f1 || f2) {   /* a face two tiles tall, seen from the room below */
      R(X, Y, T, T, f2 ? '#0B0A12' : '#0E0D17');
      if (f2) R(X, Y + 11, T, 1, '#06050A');
      else { R(X, Y + 12, T, 2, '#0A0A13'); R(X, Y + 14, T, 2, '#030408'); }
      if (rib) {
        R(X + 4, Y, 8, T, '#05060B'); R(X + 5, Y, 6, T, '#2A323E'); R(X + 5, Y, 1, T, '#8C9FB4'); R(X + 9, Y, 2, T, '#1B2028');
        if (f1) { R(X + 3, Y + 10, 10, 6, '#05060B'); R(X + 4, Y + 10, 8, 4, '#414D5E'); R(X + 4, Y + 10, 8, 1, '#C3D0DB'); }
        else { R(X + 7, Y + 6, 2, 2, '#8C9FB4'); }
      } else if (f1 && x % 4 === 0 && hash(x, y, 5) > 0.35) {
        R(X + 3, Y + 4, 10, 3, '#05060B'); R(X + 4, Y + 5, 8, 1, '#3BD0E2');
      } else if (f2 && hash(x, y, 6) > 0.6) { for (var i = 0; i < 4; i++) R(X + 3 + i * 3, Y + 5, 1, 5, '#030408'); }
      if (f2 || !wall(x, y - 1)) { R(X, Y, T, 1, '#A9B7C6'); R(X, Y + 1, T, 1, '#5F7188'); R(X, Y + 2, T, 1, '#05060B'); }
      return;
    }
    /* the top of a wall: dark, a duct or a cable run across it */
    R(X, Y, T, T, '#0B0A13');
    if (y % 3 === 1) { R(X, Y + 6, T, 4, '#10111C'); R(X, Y + 6, T, 1, '#1B2028'); if (x % 3 === 0) R(X + 2, Y + 5, 3, 6, '#26273C'); }
    if (hash(x, y, 13) > 0.86) { R(X + 2, Y + 2, 10, 8, '#10111C'); R(X + 2, Y + 2, 10, 1, '#26273C'); }
    if (!wall(x, y - 1)) { R(X, Y, T, 2, '#5F7188'); R(X, Y, T, 1, '#8C9FB4'); R(X, Y + 2, T, 3, '#1B2028'); R(X, Y + 5, T, 1, '#05060B'); }
    if (!wall(x - 1, y)) { R(X, Y, 3, T, '#1B2028'); R(X, Y, 1, T, '#5F7188'); }
    if (!wall(x + 1, y)) { R(X + 13, Y, 3, T, '#1B2028'); R(X + 15, Y, 1, T, '#414D5E'); }
  }
  function cable(R, pts, c?) {
    for (var i = 1; i < pts.length; i++) {
      limb(R, pts[i - 1][0], pts[i - 1][1] + 2, pts[i][0], pts[i][1] + 2, 3, '#06050A');
      limb(R, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 3, c || '#26273C');
      limb(R, pts[i - 1][0], pts[i - 1][1] - 1, pts[i][0], pts[i][1] - 1, 1, '#414D5E');
    }
  }
  /* the dark between the rooms: conduits, spare limbs, a drain, barely above black */
  function underworks(R) {
    var x, y, i, A = '#141320', B = '#201E30', K = '#040307';
    function pipe(x0, y0, w, h) {
      R(x0, y0, w, h, A); if (w > h) R(x0, y0, w, 1, B); else R(x0, y0, 1, h, B);
      for (var n = 14; n < Math.max(w, h) - 4; n += 34) if (w > h) R(x0 + n, y0 - 1, 3, h + 2, B); else R(x0 - 1, y0 + n, w + 2, 3, B);
    }
    function spare(x0, y0, x1, y1, x2, y2) {
      limb(R, x0, y0, x1, y1, 9, A); limb(R, x1, y1, x2, y2, 7, A); limb(R, x0, y0 - 4, x1, y1 - 4, 1, B); limb(R, x1, y1 - 3, x2, y2 - 3, 1, B);
      disc(R, x1, y1, 6, 6, B); disc(R, x1, y1, 2, 2, K); disc(R, x0, y0, 5, 5, A);
      for (var f = -1; f < 2; f++) limb(R, x2, y2, x2 + 11, y2 + f * 6, 2, B);
    }
    pipe(0, 232, 172, 6); pipe(0, 244, 172, 3); pipe(38, 244, 6, 100); pipe(150, 210, 4, 132);
    spare(62, 270, 100, 298, 136, 276); spare(58, 314, 96, 326, 130, 312);
    disc(R, 20, 312, 13, 9, A); disc(R, 20, 312, 11, 7, K); for (i = -8; i <= 8; i += 4) R(20 + i, 307, 1, 11, B);
    pipe(380, 214, 5, 132); pipe(390, 214, 3, 132); pipe(564, 214, 6, 132);
    pipe(0, 342, 992, 4); pipe(176, 328, 190, 5); pipe(576, 312, 164, 5);
    spare(596, 332, 640, 322, 676, 334); spare(826, 306, 864, 330, 902, 310); spare(930, 330, 952, 300, 962, 322);
    pipe(788, 288, 188, 6); pipe(788, 344, 188, 3);
    for (x = 410; x < 552; x += 6) for (y = 344; y < 350; y += 3) R(x, y, 3, 1, K);
  }
  /* the reception hall (x 16..144, y 32..240): lancet windows, banners, a desk, four columns, a seal in the floor */
  function hall(R) {
    var i, k, x;
    for (i = 0; i < 3; i++) {
      x = 30 + i * 41;
      R(x - 2, 4, 20, 27, '#05060B'); R(x + 3, 1, 10, 3, '#05060B');
      R(x, 6, 16, 24, '#1C1450'); R(x + 3, 3, 10, 3, '#1C1450'); R(x + 2, 12, 12, 18, '#2C2378'); R(x + 5, 20, 6, 10, '#4A34A0');
      R(x + 7, 3, 2, 27, '#05060B'); R(x, 16, 16, 1, '#05060B'); R(x - 2, 30, 20, 2, '#8C9FB4');
    }
    for (i = 0; i < 2; i++) { x = i ? 98 : 51; R(x, 2, 11, 24, '#4A1F5A'); R(x, 2, 11, 2, '#C9C1AE'); R(x, 26, 4, 3, '#4A1F5A'); R(x + 7, 26, 4, 3, '#4A1F5A'); disc(R, x + 5, 13, 3, 3, '#C9C1AE'); R(x + 4, 12, 3, 3, '#4A1F5A'); }
    /* the desk */
    R(46, 32, 68, 17, '#05060B'); R(48, 33, 64, 5, '#8C9FB4'); R(48, 33, 64, 1, '#EDE7DE'); R(48, 38, 64, 10, '#2A323E');
    for (x = 52; x < 108; x += 14) { R(x, 40, 10, 6, '#1B2028'); R(x + 3, 42, 4, 1, '#3BD0E2'); }
    R(99, 29, 7, 5, '#05060B'); R(101, 30, 3, 2, '#E6C15A');
    /* columns */
    [[32, 64], [112, 64], [32, 192], [112, 192]].forEach(function (c) {
      var cx = c[0], cy = c[1];
      R(cx - 1, cy - 14, 18, 32, '#05060B'); R(cx + 2, cy - 12, 12, 26, '#2A323E'); R(cx + 2, cy - 12, 3, 26, '#8C9FB4'); R(cx + 11, cy - 12, 3, 26, '#1B2028');
      R(cx, cy - 14, 16, 4, '#414D5E'); R(cx, cy - 14, 16, 1, '#C3D0DB'); R(cx, cy + 12, 16, 4, '#414D5E'); R(cx + 7, cy - 4, 2, 6, '#9A7CFF');
    });
    /* the stair's tower: a crown, two pilasters, a strip of old gold over the door */
    R(64, 80, 48, 3, '#C3D0DB'); R(64, 83, 48, 5, '#414D5E'); R(66, 88, 7, 40, '#2A323E'); R(66, 88, 1, 40, '#8C9FB4'); R(103, 88, 7, 40, '#1B2028'); R(103, 88, 1, 40, '#5F7188');
    R(76, 92, 24, 3, '#96702A'); R(84, 89, 8, 3, '#E6C15A');
    /* the seal, and the runner from the west door to the bulkhead */
    disc(R, 80, 184, 40, 24, '#2A323E'); disc(R, 80, 184, 37, 22, '#171826'); disc(R, 80, 184, 26, 15, '#3A2A68'); disc(R, 80, 184, 23, 13, '#171826'); disc(R, 80, 184, 8, 5, '#6A4AB0'); disc(R, 80, 183, 3, 2, '#EDE7DE');
    for (k = 0; k < 6; k++) { var a = k / 6 * Math.PI * 2; R(80 + Math.round(Math.cos(a) * 31) - 1, 184 + Math.round(Math.sin(a) * 18) - 1, 3, 2, '#C9C1AE'); }
    for (x = 18; x < 142; x += 10) { R(x, 147, 6, 1, '#3A2A68'); R(x, 176 - 14, 6, 1, '#3A2A68'); }
  }
  /* everything that is set dressing: baked, flat on the floor or on a wall you cannot reach */
  function dress(g, R) {
    var i, x, y;
    hall(R);
    for (i = 0; i < 4; i++) { R(146 + i * 4, 144 + i * 8, 2, 4, '#E6C15A'); R(146 + i * 4, 172 - i * 8, 2, 4, '#96702A'); }
    cable(R, [[18, 222], [52, 216], [70, 232], [128, 228], [144, 220]]);
    /* gallery: cables crawling under the glass, floor reflections of each window */
    cable(R, [[176, 134], [230, 138], [262, 132], [330, 136], [350, 150], [352, 190]], '#2C2358');
    cable(R, [[560, 188], [616, 182], [650, 190], [700, 186], [752, 172]]);
    for (i = 0; i < 3; i++) for (x = 4; x < WIN[i].w - 4; x += 7) {
      var len = 4 + (hash(i, x, 1) * 18 | 0);
      for (y = 0; y < len; y += 3) R(WIN[i].x + x, 129 + y, 2, 1, i === 1 ? '#2C2358' : i === 0 ? '#1C2450' : '#0D2E40');
    }
    /* the dais door's line to the three chambers */
    R(256, 186, 506, 1, '#2A323E'); R(256, 187, 506, 2, '#07060C'); R(760, 160, 2, 29, '#07060C'); R(759, 160, 1, 27, '#2A323E');
    for (x = 270; x < 752; x += 37) R(x, 185, 3, 5, '#414D5E');
    /* chamber doors: jambs, and a lintel that says what is behind it */
    DOORS.forEach(function (cx, j) {
      R(cx - 21, 190, 5, 20, '#414D5E'); R(cx - 21, 190, 1, 20, '#C3D0DB'); R(cx + 16, 190, 5, 20, '#2A323E'); R(cx + 16, 190, 1, 20, '#8C9FB4');
      R(cx - 18, 179, 36, 13, '#05060B'); R(cx - 17, 180, 34, 11, '#2A323E'); R(cx - 17, 180, 34, 1, '#A9B7C6'); R(cx - 17, 190, 34, 1, '#414D5E');
      R(cx - 14, 182, 13, 8, '#05060B'); R(cx + 3, 182, 12, 8, '#05060B');
      if (j === 0) for (i = 0; i < 3; i++) R(cx - 12, 183 + i * 2, 9, 1, '#C3D0DB');                       /* a louvre */
      else if (j === 1) { disc(R, cx - 8, 186, 3, 3, '#C3D0DB'); R(cx - 9, 184, 2, 1, '#FFFFFF'); }          /* the ball */
      else { R(cx - 12, 185, 9, 3, '#C3D0DB'); R(cx - 10, 184, 5, 5, '#C3D0DB'); R(cx - 9, 185, 3, 3, '#05060B'); }   /* an eye */
    });
    underworks(R);
    /* vents: the rig the segment is clamped to, fed from the walls */
    cable(R, [[178, 300], [206, 292], [222, 276]], '#2C2358'); cable(R, [[366, 224], [344, 244], [322, 262]]); cable(R, [[366, 310], [330, 298], [322, 286]], '#3E1018');
    R(214, 248, 116, 2, '#414D5E'); R(214, 294, 116, 2, '#05060B');
    for (i = 0; i < 2; i++) { x = i ? 322 : 214; R(x, 246, 8, 52, '#05060B'); R(x + 1, 246, 6, 50, '#2A323E'); R(x + 1, 246, 1, 50, '#8C9FB4'); R(x + 2, 250, 3, 3, '#C3D0DB'); R(x + 2, 290, 3, 3, '#C3D0DB'); }
    /* hands: three grooves in the court and the pit the arm lives in */
    [27, 29, 32].forEach(function (l) {
      var X = l * T + 8;
      R(X - 1, 210, 3, 76, '#0A0912'); R(X, 212, 1, 72, '#26273C');
    });
    R(400, 288, 160, 64, '#05060B'); R(400, 288, 160, 2, '#8C9FB4'); R(400, 290, 160, 3, '#2A323E');
    for (x = 406; x < 556; x += 10) R(x, 293, 5, 2, '#3C2C12');
    R(404, 336, 152, 4, '#1B2028'); R(404, 336, 152, 1, '#414D5E');
    for (x = 410; x < 552; x += 9) R(x, 340, 4, 2, '#10111C');
    /* eyes: the corridor the two lenses watch, and eight tallies under it */
    R(576, 211, 160, 1, '#2C2358'); R(576, 284, 160, 1, '#2C2358');
    for (x = 584; x < 730; x += 24) { R(x, 214, 1, 68, '#0C0B13'); R(x + 1, 214, 1, 68, '#211D30'); }
    for (i = 0; i < 8; i++) { R(582 + i * 20, 290, 12, 10, '#05060B'); R(583 + i * 20, 291, 10, 1, '#8C9FB4'); R(585 + i * 20, 294, 6, 3, '#2A323E'); }
    /* service duct: a floor of grating, and the frame the hatch swings in */
    for (y = 210; y < 238; y += 4) R(753, y, 14, 1, '#05060B');
    for (x = 754; x < 796; x += 4) R(x, 226, 1, 12, '#05060B');
    R(750, 192, 2, 18, '#8C9FB4'); R(768, 192, 2, 18, '#414D5E');
    /* the dais door's heavy head */
    R(748, 100, 40, 44, '#05060B'); R(749, 101, 38, 41, '#2A323E'); R(749, 101, 38, 2, '#C3D0DB'); R(749, 103, 1, 39, '#8C9FB4');
    R(752, 108, 32, 14, '#10111C'); R(756, 130, 24, 12, '#1B2028'); R(766, 130, 4, 12, '#05060B');
    /* the dais: stepped rings round the projector, cables to the walls */
    disc(R, 888, 172, 54, 30, '#05060B'); disc(R, 888, 171, 52, 28, '#414D5E'); disc(R, 888, 173, 50, 27, '#1B2028');
    disc(R, 888, 172, 40, 21, '#8C9FB4'); disc(R, 888, 173, 39, 20, '#211D30');
    disc(R, 888, 173, 28, 14, '#1C7A94'); disc(R, 888, 173, 26, 12, '#10111C');
    disc(R, 888, 173, 14, 6, '#2C2358');
    for (i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2 + 0.4; R(888 + Math.cos(a) * 45 - 1, 172 + Math.sin(a) * 24 - 1, 3, 3, '#C3D0DB'); }
    cable(R, [[838, 180], [812, 200], [806, 246], [790, 262]], '#2C2358');
    cable(R, [[938, 182], [956, 196], [960, 236], [976, 250]]);
    cable(R, [[870, 200], [866, 232], [884, 258], [880, 270]], '#3E1018');
    /* the head of the shaft: a grated well where the climb comes out */
    R(833, 114, 14, 12, '#05060B'); R(832, 112, 16, 2, '#8C9FB4');
    for (i = 0; i < 4; i++) R(834, 115 + i * 3, 12, 1, i ? '#26273C' : '#414D5E');
    /* hazard chevrons round the glass above the dais */
    for (x = 806; x < 956; x += 12) R(x, 88, 6, 3, '#3C2C12');
  }

  /* what moves on the walls and the floor */
  function live(v, t) {
    var still = reduced(), k, i;
    /* the standby eye over the airlock: it blinks, rarely */
    v.R(74, 12, 12, 8, '#05060B'); if (still || (t / 110 | 0) % 37 > 1) { v.R(77, 14, 6, 4, '#8E1F22'); v.R(78, 15, 3, 2, '#FF6A4A'); } else v.R(77, 16, 6, 1, '#8E1F22');
    /* the one amber lamp of the gallery */
    v.R(546, 96, 12, 16, '#05060B'); v.R(548, 99, 8, 9, '#96702A'); v.R(549, 100, 6, 6, '#E6C15A'); v.R(550, 101, 2, 3, '#FFF1B0'); v.R(547, 98, 10, 1, '#8C9FB4'); v.R(547, 108, 10, 1, '#2A323E');
    /* drips from the roof, with their rings */
    [[196, 0], [424, 900], [716, 1700], [72, 2400], [912, 500]].forEach(function (p) {
      var x = p[0], y0 = x > 800 ? 186 : x < 100 ? 168 : 160;
      k = still ? 2000 : (t + p[1]) % 2600;
      v.R(x - 3, y0 + 14, 7, 1, '#1C2450');
      if (k < 500) v.R(x, y0 - 40 + (k * k / 4600 | 0), 1, 3, '#8C9FB4');
      else if (k < 900) { var r = (k - 500) / 50 | 0; v.R(x - 3 - r, y0 + 14, 2, 1, '#5F7188'); v.R(x + 2 + r, y0 + 14, 2, 1, '#5F7188'); }
    });
    /* steam off two seams */
    [[132, 186], [346, 300], [740, 164]].forEach(function (p, n) {
      for (i = 0; i < 4; i++) {
        k = still ? i * 5 : ((t / 130 | 0) + i * 6 + n * 3) % 24;
        var x = p[0] + ((i & 1) ? k >> 2 : -(k >> 3)), y = p[1] - k;
        if (k < 20) { v.R(x, y, 2 + (k >> 2), 2, k < 8 ? '#414D5E' : '#2A323E'); v.R(x + 2, y - 2, 2, 2, '#26273C'); }
      }
    });
    /* a signal running along the lit seam */
    if (!still) { k = (t / 14) % 760; v.R(16 + k, 167, 5, 2, '#3BD0E2'); v.R(16 + k + 3, 167, 2, 2, '#D8FFFF'); }
    bulkhead(v, t);
    /* chamber lamps and the three on the dais door; pressed, the door blinks each red one and sends it home */
    var ping = lab() && lab().state ? lab().state.ping : -1;
    CHAMBERS.forEach(function (n, j) {
      var on = lit(n), cx = DOORS[j], x = 755 + j * 10, since = ping - j * 0.35, far = 23 + 760 - cx, d = since * 330;
      var beat = !on && ping >= 0 && since >= 0 && since < 0.3, home = !on && ping >= 0 && d >= far && d < far + 420;
      v.R(cx + 5, 184, 8, 5, on ? '#E6C15A' : home && (ping * 10 | 0) & 1 ? '#FFFFFF' : PING[j]); v.R(cx + 6, 184, 3, 1, on ? '#FFF1B0' : '#EDE7DE');
      v.R(x, 111, 7, 8, '#05060B'); v.R(x + 1, 112, 5, 6, on ? '#E6C15A' : beat ? '#FF6A4A' : '#3E1018');
      if (on) v.R(x + 2, 113, 2, 2, '#FFF1B0'); else v.R(x + 2, 116, 3, 1, beat ? '#FFF1B0' : '#8E1F22');
      if (beat) { v.R(x - 1, 110, 9, 1, '#FF6A4A'); v.R(x - 1, 119, 9, 1, '#FF6A4A'); }
      if (on || ping < 0 || d < 0 || d >= far) return;
      for (var q = 11; q >= 0; q--) {   /* head and tail: down from the door, then west along the line */
        var at = d - q * 6;
        if (at < 0) continue;
        var px = at < 23 ? 760 : 760 - (at - 23), py = at < 23 ? 164 + at : 187;
        if (q) v.R(px - 2, py - 1, 5, 3, PING[j]); else { v.R(px - 4, py - 3, 9, 7, PING[j]); v.R(px - 2, py - 1, 5, 3, '#FFFFFF'); }
      }
    });
  }

  /* the airlock's inner door: two shutters, a red strip, a plate bolted on from this side */
  function bulkhead(v, t) {
    var k = lab() && lab().state ? lab().state.bulk : 1, h = Math.round(20 * (1 - k)), moving = k > 0 && k < 1;
    var due = lab() && lab().state && lab().state.bulkT >= 0, strip = due ? '#E6C15A' : reduced() || (t / 600 | 0) & 1 ? '#FF6A4A' : '#E0402E';
    v.R(139, 126, 26, 10, '#05060B'); v.R(140, 127, 24, 8, '#414D5E'); v.R(140, 127, 24, 1, '#C3D0DB'); v.R(149, 130, 6, 3, due || k >= 1 ? '#E6C15A' : '#E0402E');
    v.R(140, 176, 24, 5, '#05060B'); v.R(141, 176, 22, 3, '#414D5E');
    if (!h) return;
    [[136, 0], [176 - h, 1]].forEach(function (s) {
      var y = s[0];
      v.R(142, y, 20, h, '#05060B'); v.R(143, y, 18, h, '#2A323E'); v.R(143, y, 1, h, '#8C9FB4');
      v.R(150, y, 5, h, '#05060B'); v.R(151, y, 3, h, strip);
      v.R(143, s[1] ? y : y + h - 1, 18, 1, '#C3D0DB');
    });
    if (k || moving) return;
    v.R(144, 148, 16, 13, '#05060B'); v.R(145, 149, 14, 11, '#C3D0DB'); v.R(145, 159, 14, 1, '#5F7188');
    v.R(147, 154, 8, 2, '#8E1F22'); v.R(152, 152, 2, 6, '#8E1F22'); v.R(154, 153, 2, 4, '#8E1F22');   /* open it from over there */
    v.R(147, 151, 10, 1, '#414D5E');
  }

  KK.kind('labfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = d.room;
      if (!room || !room.grid) return;
      var v = view(g, e, d), t = d.now || 0;
      hangar(v, t, d.api && d.api.playerAt ? d.api.playerAt() : null);
      v.I(bakeRoom(room), 0, 0);
      live(v, t);
    }
  });

  /* ── the dais door ────────────────────────────────────────────── */
  KK.kind('labgate', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var v = view(g, e, d), open = !!(lab() && lab().allLit()), t = d.now || 0, i, y;
      v.R(766, 142, 20, 6, '#05060B'); v.R(767, 142, 18, 4, '#414D5E'); v.R(767, 142, 18, 1, '#C3D0DB');
      v.R(766, 174, 20, 7, '#05060B'); v.R(767, 175, 18, 4, '#2A323E'); v.R(767, 175, 18, 1, '#8C9FB4');
      if (open) return;
      var f = reduced() ? 0 : (t / 160 | 0) & 1;
      for (i = 0; i < 4; i++) {
        y = 150 + i * 7;
        v.R(768, y - 1, 16, 4, '#05060B'); v.R(768, y, 16, 2, '#8E1F22'); v.R(770 + ((i + f) & 1) * 3, y, 9, 1, '#FF6A4A');
      }
      v.R(774, 146, 4, 29, '#1B2028'); v.R(774, 146, 1, 29, '#8C9FB4');
    },
    light: function () { return lab() && lab().allLit() ? { r: 30, col: '#E6C15A', glow: 0.1, a: 0.6 } : { r: 30, col: '#FF6A4A', glow: 0.1, a: 0.55 }; }
  });
  KK.kind('labdoor', {
    interactive: function () { return !!(lab() && !lab().allLit()); },
    fire: function (e) { if (e.run) e.run(); },
    hidden: true, draw: function () {}
  });
  KK.kind('labbulk', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      sys.say(['* a plate is bolted to the bulkhead.', '* SEALED FROM THE FAR SIDE.'], 'narr');
    },
    hidden: true, draw: function () {},
    light: function () { return { r: 26, col: '#FF6A4A', glow: 0.1, a: 0.55 }; }
  });
  KK.kind('labdoorlamp', {
    interactive: function () { return false; }, hidden: true, draw: function () {},
    light: function (e) { return { r: 28, col: lit(e.k) ? '#E6C15A' : e.col, glow: 0.16, a: 0.85 }; }
  });
  KK.kind('labblock', { interactive: function () { return false; }, hidden: true, draw: function () {} });
  KK.kind('lablamp', {
    interactive: function () { return false; }, hidden: true, draw: function () {},
    light: function (e) { return { r: e.r, col: e.col, glow: 0.08, a: e.a }; }
  });
  KK.kind('labvent', {
    interactive: function (e) { return !lit('vent') && !!lab() && lab().aim() === e.n; },
    fire: function (e, sys) { if (e.act) e.act(sys.api); },
    hidden: true, draw: function () {}
  });
  KK.kind('labball', {
    interactive: function (e) { return e.x > 0; },
    fire: function (e, sys) { if (e.run) e.run(sys.api); },
    hidden: true, draw: function () {}
  });

  KK.kind('labhatch', {
    /* the way round is offered only to someone the door has turned away */
    interactive: function () { return !!(NEU.save && NEU.save.flagged('x_gate')); },
    fire: function (e, sys) { if (e.act) e.act(sys.api); },
    width: function () { return 0; },
    draw: function (g, e, d) {
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1;
      function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); }
      R(-9, -19, 18, 19, '#05060B'); R(-8, -18, 16, 17, '#2A323E'); R(-8, -18, 16, 1, '#C3D0DB'); R(-8, -17, 1, 16, '#8C9FB4');
      for (var i = 0; i < 3; i++) R(-5, -15 + i * 5, 10, 2, '#10111C');
      R(-3, -12, 7, 7, '#05060B'); R(-2, -11, 5, 5, '#96702A'); R(-1, -10, 3, 3, '#05060B'); R(0, -10, 1, 3, '#E6C15A'); R(-1, -9, 3, 1, '#E6C15A');
    }
  });

  /* ── test 01: the segment and its vents ───────────────────────── */
  function segment() {
    return once('rig', 116, 74, ['th-body1', 'th-body2', 'th-body1-glow'], function (g) {
      stamp(g, 'th-body2', 68, 50, 1, 8, 1);
      stamp(g, 'th-body1', 74, 49, 47, 0, 1);
      dim(g, 116, 74, 0.12);
      stamp(g, 'th-body1-glow', 74, 49, 47, 0, 1);
      rim(g, g.canvas, '#5F7188');
    });
  }
  function ventArt(v, x, y, s, i, t) {
    var vs = s && s.v, state = lit('vent') || (vs && vs.spent[i]) ? 'spent' : vs && vs.open === i ? vs.phase : 'rest', f = reduced() ? 0 : t / 90 | 0, k;
    if (vs && vs.clang === i && vs.clangT > 0) state = 'clang';
    /* a bone-steel collar, so six ports read on top of a dark rig */
    disc(v.R, x, y, 8, 6, state === 'spent' ? '#2A323E' : '#8C9FB4');
    disc(v.R, x, y, 7, 5, '#05060B');
    if (state === 'open') {
      disc(v.R, x, y, 5, 3, '#1C7A94'); v.R(x - 4, y - 1, 8, 3, '#3BD0E2'); v.R(x - 2, y, 4, 1, '#D8FFFF');
      v.R(x - 7, y - 7, 14, 2, '#8C9FB4'); v.R(x - 7, y + 6, 14, 2, '#414D5E');   /* the shutters stand off */
      for (k = 0; k < 4; k++) { var u = (f + k * 4) % 16; v.R(x - 4 + k * 2 + (u >> 3), y - 7 - u, 2, 2, u < 8 ? '#D8FFFF' : '#414D5E'); }
    } else if (state === 'warm') {
      var w = vs ? Math.max(2, Math.round((1 - vs.t / 0.55) * 10)) : 2;
      v.R(x - (w >> 1), y - 1, w, 3, '#A84E18'); v.R(x - (w >> 2), y, w >> 1, 1, '#FFC27A');
    } else if (state === 'spent') {
      v.R(x - 4, y - 2, 2, 3, '#2A323E'); v.R(x - 1, y, 2, 3, '#2A323E'); v.R(x + 2, y - 1, 3, 1, '#2A323E');
      v.R(x - 1, y - 1, 1, 1, '#E0402E');
    } else {
      v.R(x - 4, y - 2, 8, 1, '#2A323E'); v.R(x - 5, y, 10, 1, '#2A323E'); v.R(x - 4, y + 2, 8, 1, '#1B2028');
      v.R(x - 3, y, 6, 1, '#C0342E');   /* shut, and hot behind */
      if (state === 'clang') { disc(v.R, x, y, 6, 4, '#EDE7DE'); for (k = 0; k < 4; k++) v.R(x - 10 + k * 6, y - 9 + (k & 1) * 16, 2, 2, '#FFF1B0'); }
    }
  }
  KK.kind('labvents', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var v = view(g, e, d), s = lab() && lab().state, t = d.now || 0;
      var rig = segment();
      if (rig) v.I(rig, 214, 235);
      else { v.R(224, 256, 96, 32, '#2A323E'); }
      if (lab()) lab().VENTS.forEach(function (c, i) { ventArt(v, c[0] * T + 8, c[1] * T + 8, s, i, t); });
    },
    light: function () {
      var s = lab() && lab().state, c = s && s.v.phase === 'open' && !lit('vent') ? lab().VENTS[s.v.open] : null;
      return c ? { r: 40, col: '#3BD0E2', glow: 0.16, a: 0.9, dx: (c[0] - 14) * T, dy: (c[1] - 17) * T } : null;
    }
  });

  /* ── test 02: the arm, the hammer, the ball ───────────────────── */
  function ball(v, x, y, hot, t) {
    x = Math.round(x); y = Math.round(y);
    disc(v.R, x, y, 7, 7, '#05060B'); disc(v.R, x, y, 6, 6, '#5F7188'); disc(v.R, x - 1, y - 1, 4, 4, '#8C9FB4');
    disc(v.R, x, y, 2, 2, hot ? '#3BD0E2' : reduced() || (t / 120 | 0) & 1 ? '#E0402E' : '#FF6A4A');
    v.R(x - 3, y - 4, 2, 2, '#EDE7DE');
  }
  KK.kind('labarm', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var L = lab();
      if (!L) return;
      var v = view(g, e, d), h = L.state.h, t = d.now || 0, done = lit('hand'), x = done ? 472 : Math.round(h.x), y, b = h.ball;
      var kick = h.phase === 'fly' && b && b.vy < 0 && L.MUZZLE - b.y < 30 ? 4 : h.flash > 0 ? 5 : 0, base = L.MUZZLE + (done ? 18 : 0) + kick;
      /* the lane it has chosen */
      if (!done && (h.phase === 'aim' || h.phase === 'wind')) for (y = 214; y < 284; y += 10) { var lx = L.LANES[h.lane] * T + 8, on = h.phase === 'wind'; v.R(lx - 4, y, 2, on ? 5 : 3, on ? '#FF6A4A' : '#8E1F22'); v.R(lx + 2, y, 2, on ? 5 : 3, on ? '#FF6A4A' : '#8E1F22'); }
      armLimb(v.R, 472, 360, 472 + (x - 472) * 0.35 + 30, 322, 11);
      armLimb(v.R, 472 + (x - 472) * 0.35 + 30, 322, x + 8, base + 40, 10);
      var cv = once('gun', 45, 77, ['ar-laser-cannon'], function (cg) { stamp(cg, 'ar-laser-cannon', 77, 45, 0, 0, 3); });
      if (cv) v.I(cv, x - 22, base); else v.R(x - 9, base, 18, 50, '#414D5E');
      if (h.flash > 0) { v.R(x - 8, base - 3, 16, 4, '#D8FFFF'); v.R(x - 12, base - 1, 24, 2, '#3BD0E2'); }
      /* the hammer: up on the wind, down on the beat */
      var hx = x - 24, hy = 318;
      if (!done && h.phase === 'wind') { hx = x - 30; hy = 304 - Math.round((0.55 - h.t) * 20); }
      else if (!done && h.phase === 'fly' && kick) { hx = x - 11; hy = 298; }
      armLimb(v.R, x - 46, 352, hx - 6, hy + 14, 5);
      armLimb(v.R, hx - 6, hy + 14, hx, hy, 4);
      v.R(hx - 8, hy - 7, 16, 13, '#05060B'); v.R(hx - 7, hy - 6, 14, 11, '#5F7188'); v.R(hx - 7, hy - 6, 14, 2, '#EDE7DE'); v.R(hx - 7, hy + 2, 14, 3, '#2A323E'); v.R(hx + 3, hy - 3, 3, 4, '#8E1F22');
      if (done) return;
      if (b) {
        v.R(b.x - 5, b.y + 9, 11, 2, '#05060B'); v.R(b.x - 3, b.y + 8, 7, 4, '#05060B');
        if (b.vy > 0) for (var i = 1; i < 4; i++) v.R(b.x - 4 + i, b.y - 8 * i - 2, 9 - i * 2, 4, i === 1 ? '#3BD0E2' : '#1C7A94');
        ball(v, b.x, b.y, b.vy > 0, t);
      } else ball(v, x, base - 4, false, t);
    },
    light: function () {
      var s = lab() && lab().state;
      return s && s.h.ball && !lit('hand') ? { r: 34, col: '#FF6A4A', glow: 0.14, a: 0.8, dx: s.h.ball.x - 472, dy: s.h.ball.y - 312 } : null;
    }
  });

  /* ── test 03: the lens and its sheets of light ────────────────── */
  var TONE = { o: ['#FFE9CF', '#F28A2E', '#A84E18', '#42200F'], g: ['#E8FFE0', '#5FD06A', '#2A7A44', '#12301F'] };
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function sheet(col) {
    return once('sheet' + col, 30, 80, null, function (g, R) {
      var P = TONE[col], x, y, i;
      for (y = 0; y < 80; y++) for (x = 4; x < 30; x++) {
        var a = 1 - (x - 4) / 26;
        if (a * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 3) R(x, y, 1, 1, a > 0.6 ? P[2] : P[3]);
      }
      R(0, 0, 2, 80, P[0]); R(2, 0, 3, 80, P[1]);
      /* colour is not the only sign: chevrons run for orange, diamonds rest for green */
      for (i = 8; i < 76; i += 16) {
        if (col === 'o') for (x = 0; x < 5; x++) { R(12 - x, i + x, 3, 1, P[0]); R(12 - x, i + 8 - x, 3, 1, P[0]); }
        else for (y = -4; y <= 4; y++) R(11 - (4 - Math.abs(y)), i + 4 + y, 9 - 2 * Math.abs(y), 1, P[0]);
      }
    });
  }
  KK.kind('labsheet', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var L = lab();
      if (!L) return;
      var v = view(g, e, d), s = L.state.y, done = lit('eye'), col = s.col, P = TONE[col], i;
      var p = d.api && d.api.playerAt ? d.api.playerAt() : { x: 0, y: 248 };
      /* the lens in the east wall */
      v.R(734, 232, 18, 34, '#05060B'); v.R(736, 234, 14, 30, '#414D5E'); v.R(736, 234, 14, 2, '#C3D0DB'); v.R(736, 236, 2, 28, '#8C9FB4');
      disc(v.R, 742, 249, 9, 11, '#8C9FB4'); disc(v.R, 742, 250, 8, 10, '#1B2028'); disc(v.R, 742, 249, 7, 9, '#05060B');
      if (done) { v.R(736, 248, 12, 3, '#8C9FB4'); }
      else {
        var soon = s.sheet === null && s.t < 0.6;
        disc(v.R, 742, 249, 5, 7, P[soon ? 2 : 3]); disc(v.R, 741, 249, 3, 5, P[soon ? 1 : 2]);
        var ly = Math.max(-3, Math.min(3, Math.round((p.y - 249) / 16)));
        v.R(739, 247 + ly, 3, 5, '#05060B'); v.R(739, 247 + ly, 1, 2, P[0]);
        if (soon && (col === 'o')) { v.R(726, 248, 6, 2, P[1]); v.R(728, 246, 2, 6, P[1]); v.R(720, 248, 3, 2, P[1]); }
        else if (soon) { v.R(726, 246, 2, 6, P[1]); v.R(724, 248, 6, 2, P[1]); v.R(725, 247, 4, 4, P[1]); }
      }
      for (i = 0; i < 8; i++) if (done || i < s.n) { v.R(583 + i * 20, 292, 10, 7, '#96702A'); v.R(584 + i * 20, 293, 8, 4, '#E6C15A'); v.R(585 + i * 20, 293, 3, 2, '#FFF1B0'); }
      if (s.caught > 0) { v.R(576, 208, 2, 80, '#8E1F22'); v.R(578, 208, 1, 80, '#E0402E'); }
      if (!done && s.sheet !== null) v.I(sheet(col), s.sheet, 208);
    },
    light: function () {
      var s = lab() && lab().state;
      if (!s || lit('eye')) return { r: 26, col: '#9A7CFF', glow: 0.08, a: 0.5 };
      var c = s.y.col === 'o' ? '#F28A2E' : '#5FD06A';
      return { r: s.y.sheet === null ? 34 : 70, col: c, glow: 0.14, a: 0.85, dx: (s.y.sheet === null ? 735 : s.y.sheet) - 664, dy: -56 };
    }
  });

  /* ── logs ─────────────────────────────────────────────────────── */
  KK.kind('labterm', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      sys.say(e.lines || ['* no signal.'], 'narr');
    },
    width: function () { return 12; },
    draw: function (g, e, d) {
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1, f = reduced() ? 0 : (((d.now || 0) / 700 + e.x) | 0) & 1;
      function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); }
      R(-2, -7, 4, 7, '#05060B'); R(-1, -7, 2, 6, '#414D5E'); R(-5, -2, 10, 2, '#1B2028');
      R(-8, -20, 16, 13, '#05060B'); R(-7, -19, 14, 11, '#2A323E'); R(-7, -19, 14, 1, '#C3D0DB');
      R(-6, -17, 12, 8, '#0D2E40'); R(-5, -16, 7, 1, '#3BD0E2'); R(-5, -14, 9, 1, '#1C7A94'); R(-5, -12, 5, 1, '#3BD0E2');
      if (f) R(1, -12, 2, 1, '#D8FFFF');
    },
    light: function () { return { r: 22, col: '#3BD0E2', glow: 0.1, a: 0.55 }; }
  });

  /* ── the projector and the man in it ──────────────────────────── */
  /* Draedon's real half-size hologram sheet, luminance-mapped onto the 6-step cyan ramp with scanlines. */
  var HOLO_RAMP = [[8, 32, 46], [13, 46, 64], [28, 122, 148], [59, 208, 226], [154, 239, 255], [216, 255, 255]];
  function holo(face) {
    return once('holo' + face, 45, 52, ['draedon-holo'], function (g) {
      g.save();
      if (face < 0) { g.translate(45, 0); g.scale(-1, 1); }
      stamp(g, 'draedon-holo', 45, 52, 0, 0);
      g.restore();
      try {
        var id = g.getImageData(0, 0, 45, 52), d = id.data, i, l, q;
        for (i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 16) continue;
          l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
          q = HOLO_RAMP[Math.max(0, Math.min(5, Math.floor(l * 5.99)))];
          d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = Math.round(d[i + 3] * 0.92);
        }
        g.putImageData(id, 0, 0);
      } catch (x) {}
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = 'rgba(0,0,0,0.28)';
      for (var y = 2; y < 52; y += 4) g.fillRect(0, y, 45, 1);
      g.globalCompositeOperation = 'source-over';
    });
  }
  var labholo = {
    draw: function (g, e, d) {
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1, t = d.now || 0, still = reduced(), i;
      function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); }
      var p = d.api && d.api.playerAt ? d.api.playerAt() : { x: 0 };
      var base = once('proj', 31, 19, ['draedon-projector'], function (cg) { stamp(cg, 'draedon-projector', 31, 19, 0, 0); });
      y -= 12 * S;   /* up on the back of the dais: whoever talks to him stands in front, not inside */
      g.globalAlpha = 0.08;
      for (i = 0; i < 6; i++) R(-7 - i, -18 - i * 5, 14 + i * 2, 5, '#3BD0E2');
      g.globalAlpha = 1;
      if (base) g.drawImage(base, x - 15 * S, y - 17 * S, 31 * S, 19 * S);
      var cv = holo(p.x > (e.x + 0.5) * T + 8 ? 1 : -1), jit = !still && (t / 90 | 0) % 53 === 0 ? 2 : 0;
      var bob = still ? 0 : Math.round(Math.sin(t / 900) * 2);
      if (cv) g.drawImage(cv, x + (jit - 22) * S, y + (bob - 71) * S, 45 * S, 52 * S);
      R(-11, -17, 22, 2, '#D8FFFF');
    },
    light: function () { return { r: 64, col: '#3BD0E2', glow: 0.18, a: 0.9 }; },
    width: 24
  };
  var RA = NEU.roomArt = NEU.roomArt || {};
  (RA.skins = RA.skins || {}).labholo = labholo;

  /* light: the engine's deferred pass, tuned for a dark hall lit by its machines */
  var LIT = NEU.engineLook && NEU.engineLook.LIT;
  if (LIT && LIT.exo) {
    if (LIT.wex_lab === LIT.exo) LIT.wex_lab = Object.assign({}, LIT.exo);
    Object.assign(LIT.exo, {
      amb: [0.52, 0.45, 0.68], cap: 1.05, key: [0.06, 0.06, 0.12], dir: [-0.6, -0.8], len: 10, wallH: 32, relief: 0.8, expo: 1.8, gainL: 1.15, reach: 2.0,
      shade: [0.03, 0.02, 0.09], shadeA: 0.4, fog: [0.30, 0.34, 0.55], fogA: 0.07, wet: 0.3, contrast: 0.3, sat: 1.12, bloom: 1.1
    });
  }
})();
