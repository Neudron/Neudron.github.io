/* fair.ts — "the village fair": three real toys on the villagers' mats.
   beads  the loom song. she hums, you string it back on W A S D; the third phrase has a hole.
   shells the honest cheat. follow the pea; the third time it is up his sleeve.
   kite   the ribbon in a night wind. steer, pay out, reel in, catch moths.

   REPLACES: js/act4/rooms-s.ts ~250-560 (mount, mat/bead/cowrie/pea/grass painters and the
   s_beads, s_shells, s_wind kernel scenes). Same scene names, same flags, same NEU.savanna.open.

   ENGINE CHANGES IF ACCEPTED:
   - none required: this file only re-registers s_beads / s_shells / s_wind (+ rm_fair, the remake chooser).
   - the signs in s9_beads, s10_shells and s13_wind (rooms-s.ts) describe the old games; drop or rewrite them.
   - new save flag s_wind_best (number). */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  NEU.remakes = NEU.remakes || {};

  var W = 320, H = 180, INK = '#12081E', DT = 1 / 60;

  /* ── small kit ─────────────────────────────────────────────────── */
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rc(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); }
  function oval(g, cx, cy, rx, ry, c) {
    var y, w;
    g.fillStyle = c;
    for (y = -ry; y <= ry; y++) {
      w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.4) * (ry + 0.4)))));
      g.fillRect((cx - w) | 0, (cy + y) | 0, w * 2 + 1, 1);
    }
  }
  function line(g, x0, y0, x1, y1, c, t) {
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), i;
    g.fillStyle = c;
    for (i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t || 1, t || 1);
  }
  /* one ink rim around whatever is opaque */
  function outline(g, w, h, col?) {
    var img = g.getImageData(0, 0, w, h), a = img.data, x, y, i, hit = [];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = (y * w + x) * 4;
      if (a[i + 3] > 40) continue;
      if ((x > 0 && a[i - 1] > 40) || (x < w - 1 && a[i + 7] > 40) || (y > 0 && a[i - w * 4 + 3] > 40) || (y < h - 1 && a[i + w * 4 + 3] > 40)) hit.push(x, y);
    }
    g.fillStyle = col || INK;
    for (i = 0; i < hit.length; i += 2) g.fillRect(hit[i], hit[i + 1], 1, 1);
  }
  var cache: any = {};
  function baked(key, w, h, fn, rim?) {
    var c = cache[key];
    if (c) return c;
    c = cache[key] = mk(w, h);
    var g = c.getContext('2d');
    fn(g);
    if (rim) outline(g, w, h);
    return c;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function calm() { return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()); }
  function label(k) { return NEU.keys ? NEU.keys.label(k) : k; }
  function flagged(k) { return NEU.save ? NEU.save.flag(k) : 0; }

  /* ── sound: her hum needs pitches, NEU.sfx has none ────────────── */
  var actx = null;
  function tone(f, dur, type?, vol?, f1?) {
    if (flagged('opt_mute')) return;
    try {
      actx = actx || new ((window as any).AudioContext || (window as any).webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.09, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* no audio: every cue is also drawn */ }
  }
  function click() { tone(1900, 0.04, 'square', 0.03, 600); }
  function clink() { tone(2350, 0.16, 'triangle', 0.08); tone(3520, 0.22, 'sine', 0.05); }
  function juice(tier) { if (NEU.juice) NEU.juice.hit(tier); }
  function spark(x, y, n, col, spd?) { if (NEU.juice && NEU.juice.burst) NEU.juice.burst(x, y, n, col, spd || 60); }

  /* ══ art ═══════════════════════════════════════════════════════ */
  /* the villagers' woven mat, ported from the shipped painter and made any size */
  function mat(x, y, w, h) {
    return baked('mat' + w + 'x' + h + '@' + x + y, W, H, function (g) {
      var i, j, r, k, pal = ['#C4323A', '#E8DCC0', '#2A1A0C', '#E8DCC0'];
      rc(g, x - 2, y + 2, w + 4, h + 2, 'rgba(0,0,0,0.45)');
      rc(g, x - 1, y - 1, w + 2, h + 2, INK);
      rc(g, x, y, w, h, '#5C3A18');
      for (j = 0; j * 4 < h - 13; j++) for (i = 0; i * 4 < w - 13; i++) {
        rc(g, x + 7 + i * 4, y + 7 + j * 4, 3, 3, ((i + j) & 1) ? '#A06C38' : '#8A5A28');
        if (!((i + j) & 1)) rc(g, x + 7 + i * 4, y + 7 + j * 4, 3, 1, '#A87038');
      }
      for (r = 0; r < 6; r++) {
        k = r < 3 ? r : 5 - r;
        for (i = 0; i < w; i++) { g.fillStyle = pal[((i + k * 2) >> 2) & 3]; g.fillRect(x + i, y + r, 1, 1); g.fillRect(x + i, y + h - 6 + r, 1, 1); }
        for (i = 6; i < h - 6; i++) { g.fillStyle = pal[((i + k * 2) >> 2) & 3]; g.fillRect(x + r, y + i, 1, 1); g.fillRect(x + w - 6 + r, y + i, 1, 1); }
      }
      /* frayed ends */
      for (i = 2; i < h - 2; i += 3) { rc(g, x - 4, y + i, 4, 1, '#A87038'); rc(g, x + w, y + i + 1, 4, 1, '#8A5A28'); }
    });
  }
  /* night: banded sky, stars, moon, the village far off */
  function sky(key, moonX, moonY, horizon) {
    return baked('sky' + key, W, H, function (g) {
      var bands = ['#14101F', '#1A1428', '#221A33', '#2D2140', '#3A2A4C', '#4A3656'], i, x, y, r = rng(7), step = horizon / bands.length;
      for (i = 0; i < bands.length; i++) {
        rc(g, 0, i * step, W, step + 1, bands[i]);
        if (i) for (x = 0; x < W; x += 2) rc(g, x + (i & 1), i * step - 1, 1, 1, bands[i]);
      }
      for (i = 0; i < 90; i++) {
        x = (r() * W) | 0; y = (r() * horizon * 0.8) | 0;
        rc(g, x, y, 1, 1, i % 7 ? '#8A809C' : '#EDE7DE');
        if (!(i % 23)) { rc(g, x - 1, y, 3, 1, '#C9C2D8'); rc(g, x, y - 1, 1, 3, '#C9C2D8'); }
      }
      oval(g, moonX, moonY, 17, 17, 'rgba(232,222,200,0.07)');
      oval(g, moonX, moonY, 13, 13, 'rgba(232,222,200,0.10)');
      oval(g, moonX, moonY, 9, 9, '#D8CFC0');
      oval(g, moonX - 2, moonY - 2, 6, 6, '#EDE7DE');
      oval(g, moonX + 3, moonY + 2, 2, 2, '#B4A8AC'); oval(g, moonX - 3, moonY + 4, 1, 1, '#B4A8AC'); oval(g, moonX + 1, moonY - 4, 1, 1, '#C4B8B8');
      /* far ridge, then huts with one lit door each */
      for (x = 0; x < W; x++) { y = horizon - 9 - Math.round(5 * Math.sin(x / 41) + 3 * Math.sin(x / 13)); rc(g, x, y, 1, horizon - y, '#1E1730'); }
      var huts = [22, 66, 118, 208, 252, 296];
      for (i = 0; i < huts.length; i++) {
        x = huts[i]; y = horizon;
        rc(g, x - 8, y - 9, 16, 9, '#120E1C');
        for (var k = 0; k < 9; k++) rc(g, x - 11 + k, y - 9 - k, 22 - k * 2, 1, '#171223');
        rc(g, x, y - 17, 1, 3, '#171223');
        if (i % 3 !== 1) { rc(g, x - 2, y - 6, 3, 6, '#C88438'); rc(g, x - 1, y - 6, 1, 6, '#FFC46A'); }
      }
      rc(g, 0, horizon, W, H - horizon, '#241A24');
      for (i = 0; i < 260; i++) { x = (r() * W) | 0; y = horizon + ((r() * (H - horizon)) | 0); rc(g, x, y, 2 + (i & 1), 1, i % 3 ? '#30222C' : '#1A121C'); }
    });
  }
  function flame(g, x, y, t, seed) {
    var f = calm() ? 0 : ((t * 8 + seed * 3) | 0) % 3;
    oval(g, x, y - 2, 9, 9, 'rgba(255,170,80,0.07)');
    oval(g, x, y - 2, 5, 5, 'rgba(255,170,80,0.13)');
    rc(g, x - 2, y - 3, 4, 4, '#C8502A'); rc(g, x - 1, y - 5 - (f === 1 ? 1 : 0), 2, 5, '#FF9A48'); rc(g, x - 1 + (f === 2 ? 1 : 0), y - 2, 1, 3, '#FFE6A0');
  }
  /* the hooded people of the village, close up. face: idle blink hum glad oh */
  function bust(who, face) {
    return baked('bust/' + who + '/' + face, 72, 70, function (g) {
      var i, y, w, robe = who === 'weaver' ? ['#34223A', '#4E3458', '#6A4A74'] : ['#4A2E1A', '#6E4424', '#8A5A28'];
      for (y = 40; y < 68; y++) { w = Math.round(14 + (y - 40) * 0.75); if (w > 31) w = 31; rc(g, 36 - w, y, w * 2, 1, robe[1]); rc(g, 36 - w, y, Math.round(w * 0.45), 1, robe[2]); rc(g, 36 + w - Math.round(w * 0.55), y, Math.round(w * 0.55), 1, robe[0]); }
      /* shawl: kente blocks */
      var kc = who === 'weaver' ? ['#983B38', '#AE8544', '#474E86', '#4B8D84'] : ['#2F6664', '#AE8544', '#73282F', '#BFA062'];
      for (i = 0; i < 9; i++) { y = 43 + Math.round(9 * Math.sin((i + 0.5) / 9 * Math.PI)); rc(g, 14 + i * 5, y, 5, 6, kc[i % 4]); rc(g, 14 + i * 5, y, 5, 1, '#E2D8C2'); rc(g, 16 + i * 5, y + 3, 1, 2, INK); }
      /* hood */
      oval(g, 36, 26, 19, 20, robe[1]); oval(g, 33, 23, 15, 16, robe[2]); oval(g, 37, 27, 16, 17, robe[1]); oval(g, 41, 31, 13, 14, robe[0]); oval(g, 36, 25, 15, 16, robe[1]);
      rc(g, 33, 4, 5, 3, robe[2]);
      /* the dark inside */
      oval(g, 36, 29, 11, 13, '#1A1220'); oval(g, 36, 30, 9, 11, '#0B0910');
      var e = '#EDE7DE';
      if (face === 'blink') { rc(g, 29, 29, 4, 1, e); rc(g, 39, 29, 4, 1, e); }
      else if (face === 'glad') { for (i = 29; i < 41; i += 10) { rc(g, i, 29, 1, 2, e); rc(g, i + 1, 28, 2, 1, e); rc(g, i + 3, 29, 1, 2, e); } rc(g, 33, 36, 6, 1, '#C9A08A'); rc(g, 34, 37, 4, 1, '#C9A08A'); }
      else if (face === 'oh') { rc(g, 29, 26, 4, 5, e); rc(g, 39, 26, 4, 5, e); rc(g, 30, 28, 2, 2, '#0B0910'); rc(g, 40, 28, 2, 2, '#0B0910'); oval(g, 36, 37, 2, 2, '#C9A08A'); oval(g, 36, 37, 1, 1, '#0B0910'); }
      else { rc(g, 30, 27, 3, 4, e); rc(g, 39, 27, 3, 4, e); rc(g, 31, 29, 1, 2, '#8A8598'); rc(g, 40, 29, 1, 2, '#8A8598'); if (face === 'hum') { oval(g, 36, 37, 1, 2, '#C9A08A'); rc(g, 36, 36, 1, 2, '#0B0910'); } else rc(g, 34, 36, 4, 1, '#6E5248'); }
      /* clasp */
      rc(g, 33, 44, 6, 3, '#C8A04A'); rc(g, 34, 44, 2, 1, '#FFE6A0'); rc(g, 35, 47, 2, 2, '#8A5A10');
      if (who === 'weaver') { rc(g, 18, 24, 2, 8, '#C8A04A'); rc(g, 17, 32, 4, 3, '#983B38'); rc(g, 52, 24, 2, 8, '#C8A04A'); rc(g, 51, 32, 4, 3, '#474E86'); }
      else {
        /* straw hat */
        oval(g, 36, 14, 30, 4, '#877443'); oval(g, 35, 13, 28, 3, '#A89255'); oval(g, 36, 9, 13, 7, '#877443'); oval(g, 34, 8, 10, 5, '#BFAE74');
        rc(g, 23, 11, 27, 2, '#73282F');
        for (i = 8; i < 66; i += 5) rc(g, i, 15 + (i % 2), 1, 2, '#655535');
      }
    }, true);
  }
  function faceOf(t, mood) {
    if (mood) return mood;
    return (t % 3.7) < 0.13 ? 'blink' : 'idle';
  }
  function hand(flip) {
    return baked('hand' + (flip ? 1 : 0), 18, 14, function (g) {
      if (flip) { g.translate(18, 0); g.scale(-1, 1); }
      oval(g, 8, 6, 5, 4, '#7A4E38'); oval(g, 7, 5, 4, 3, '#9C6A4A');
      for (var i = 0; i < 3; i++) { rc(g, 10, 3 + i * 3, 6 - (i === 2 ? 1 : 0), 2, '#9C6A4A'); rc(g, 10, 4 + i * 3, 5, 1, '#7A4E38'); }
      rc(g, 6, 9, 3, 3, '#7A4E38');
    }, true);
  }
  /* four beads, each its own shape. 0 W triangle, 1 A square, 2 S round, 3 D diamond */
  var BEAD = [
    ['#6A4A08', '#C89A1A', '#FFE35A'], ['#5A1018', '#B02838', '#E85A5A'],
    ['#14284A', '#2E5A8F', '#8AB0FF'], ['#1E3E44', '#4B8D84', '#B8E0D0']
  ];
  var PITCH = [659.3, 440, 329.6, 523.3];
  function inShape(k, x, y, r) {
    if (k === 0) return y >= -r && y <= r - 1 && Math.abs(x) <= (y + r) * 0.58 + 0.6;
    if (k === 1) return Math.abs(x) <= r - 1 && Math.abs(y) <= r - 1 && !(Math.abs(x) === r - 1 && Math.abs(y) === r - 1);
    if (k === 2) return x * x + y * y <= r * r + 1;
    return Math.abs(x) + Math.abs(y) <= r + 1;
  }
  function bead(k, r) {
    var d = r * 2 + 5;
    return baked('bead/' + k + '/' + r, d, d, function (g) {
      var x, y, c = r + 2, v;
      for (y = -r - 1; y <= r + 1; y++) for (x = -r - 1; x <= r + 1; x++) {
        if (!inShape(k, x, y, r)) continue;
        v = x + y * 1.4;
        rc(g, c + x, c + y, 1, 1, BEAD[k][v < -r * 0.5 ? 2 : v < r * 0.7 ? 1 : 0]);
      }
      rc(g, c - 2, c - (r >> 1), 2, 2, '#FFFFFF');
      rc(g, c - 1, c + 1, 2, 2, INK); rc(g, c - 1, c + 3, 2, 1, BEAD[k][2]);
    }, true);
  }
  function bowl() {
    return baked('bowl', 34, 22, function (g) {
      oval(g, 17, 11, 15, 7, '#45302F'); oval(g, 17, 9, 15, 6, '#825F44'); oval(g, 16, 8, 13, 4, '#A07D58'); oval(g, 17, 9, 12, 4, '#2B1D26'); oval(g, 17, 10, 10, 3, '#45302F');
      for (var i = 6; i < 30; i += 4) rc(g, i, 15, 2, 1, '#C8A04A');
    }, true);
  }
  function cowrie() {
    return baked('cowrie', 34, 22, function (g) {
      var i;
      oval(g, 17, 11, 14, 8, '#A89878'); oval(g, 16, 10, 13, 7, '#C8B898'); oval(g, 14, 8, 9, 4, '#E8DCC0');
      rc(g, 8, 12, 19, 2, '#3A2410');
      for (i = 9; i < 27; i += 2) { rc(g, i, 11, 1, 1, '#E8DCC0'); rc(g, i, 14, 1, 1, '#E8DCC0'); }
      rc(g, 9, 5, 5, 1, '#FFFFFF'); rc(g, 22, 7, 2, 2, '#8A6A58'); rc(g, 25, 10, 1, 1, '#8A6A58'); rc(g, 19, 5, 1, 1, '#8A6A58');
    }, true);
  }
  function pea() {
    return baked('pea', 11, 11, function (g) {
      oval(g, 5, 5, 3, 3, '#5A5A1E'); oval(g, 4, 4, 2, 2, '#A89A3A'); rc(g, 3, 3, 1, 1, '#FFF2B0');
    }, true);
  }
  /* sleeve from his shoulder to the mat; heavy = something round in the cuff */
  function sleeve(side, heavy) {
    return baked('sleeve' + side + (heavy ? 'h' : ''), W, H, function (g) {
      var sx = side ? 178 : 142, ex = side ? 254 : 66, ey = 82 + (heavy ? 8 : 0), cx = side ? 228 : 92, cy = heavy ? 80 : 50, i, t, x, y, r, p;
      /* one pass a tone over the whole curve, so the cloth has no rings */
      var tone3 = [['#3A2414', 0, 0], ['#6E4424', 2, -1], ['#8A5A28', 6, -3]];
      for (p = 0; p < 3; p++) for (i = 0; i <= 80; i++) {
        t = i / 80;
        x = (1 - t) * (1 - t) * sx + 2 * t * (1 - t) * cx + t * t * ex; y = (1 - t) * (1 - t) * 54 + 2 * t * (1 - t) * cy + t * t * ey;
        r = 6 + Math.round(t * 4 + (heavy && t > 0.55 ? Math.sin((t - 0.55) / 0.45 * Math.PI) * 5 : 0)) - (tone3[p][1] as number);
        if (r > 0) oval(g, Math.round(x), Math.round(y) + (tone3[p][2] as number), r, r, tone3[p][0] as string);
      }
      /* folds at the elbow */
      for (i = 0; i < 3; i++) { x = (ex + cx) / 2 + (side ? 1 : -1) * i * 5; y = (ey + cy) / 2 - 4 + i * 5; line(g, x - 4, y, x + 3, y + 4, '#3A2414', 1); }
      oval(g, ex, ey + 2, 11, 7, '#2F6664'); oval(g, ex, ey + 1, 10, 6, '#4B8D84'); oval(g, ex, ey + 3, 9, 5, '#1A1220');
      for (i = -8; i < 9; i += 4) rc(g, ex + i, ey - 3, 2, 2, '#AE8544');
    }, true);
  }
  /* the thorn tree: drawn branches ARE the hit box */
  var THORN = [];
  (function () {
    var r = rng(41);
    function branch(x, y, a, len, depth) {
      var x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len;
      THORN.push([x, y, x1, y1, depth]);
      if (depth <= 1) return;
      branch(x1, y1, a - 0.45 - r() * 0.45, len * 0.72, depth - 1);
      branch(x1, y1, a + 0.35 + r() * 0.5, len * 0.68, depth - 1);
    }
    THORN.push([290, 156, 284, 118, 5]);
    branch(284, 118, -2.25, 24, 3);
    branch(284, 118, -1.25, 28, 3);
    branch(287, 136, -2.85, 20, 2);
  })();
  function thornTree() {
    return baked('thorn', W, H, function (g) {
      var i, s, t, k, x, y, nx, ny, d;
      for (i = 0; i < THORN.length; i++) {
        s = THORN[i]; t = Math.max(1, s[4] - 1);
        line(g, s[0], s[1], s[2], s[3], '#2A1D26', t + 1);
        line(g, s[0], s[1], s[2], s[3], '#5E4450', Math.max(1, t - 1));
        d = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1; nx = -(s[3] - s[1]) / d; ny = (s[2] - s[0]) / d;
        for (k = 4; k < d; k += 5) {
          x = s[0] + (s[2] - s[0]) * k / d; y = s[1] + (s[3] - s[1]) * k / d;
          var sd = (k % 10 < 5) ? 1 : -1;
          line(g, x, y, x + nx * 4 * sd, y + ny * 4 * sd, '#A08D7C', 1);
          rc(g, x + nx * 4 * sd, y + ny * 4 * sd, 1, 1, '#EDE7DE');
        }
      }
      oval(g, 291, 157, 14, 3, '#160F18');
    }, true);
  }
  function thornHit(x, y) {
    var i, s, dx, dy, t;
    for (i = 0; i < THORN.length; i++) {
      s = THORN[i]; dx = s[2] - s[0]; dy = s[3] - s[1];
      t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t) < 6) return true;
    }
    return false;
  }
  function kiteSprite() {
    return baked('kite', 21, 27, function (g) {
      var y, w;
      for (y = 0; y < 23; y++) {
        w = y < 9 ? Math.round(y * 0.95) : Math.round((22 - y) * 0.62);
        rc(g, 10 - w, y + 2, w, 1, y < 9 ? '#E85A5A' : '#B02838');
        rc(g, 10, y + 2, w + 1, 1, y < 9 ? '#B02838' : '#73282F');
      }
      rc(g, 10, 2, 1, 23, '#E2D8C2'); line(g, 2, 11, 18, 11, '#E2D8C2', 1);
      rc(g, 6, 7, 2, 2, '#FFB0A0'); rc(g, 9, 15, 3, 3, '#C8A04A');
    }, true);
  }
  var MOTH = [[
    '....a.....a....', '.....a...a.....', 'wwww..a.a..wwww', 'wWWWww.y.wwWWWw', '.wWdWWwbwWWdWw.',
    '..wWWWwbwWWWw..', '...wwwwbwwww...', '...gGGwbwGGg...', '...gGg.b.gGg...', '....g.....g....'
  ], [
    '.....a...a.....', '.....a...a.....', '...ww.a.a.ww...', '...wWwwywwWw...', '...wWdWbWdWw...',
    '...wWWwbwWWw...', '....wwwbwww....', '....gGwbwGg....', '....gG.b.Gg....', '.....g...g.....'
  ]];
  var MOTHC = { a: '#A08D7C', w: '#C9C2D8', W: '#EDE7DE', d: '#6A4A74', y: '#FFD25E', b: '#5E4450', g: '#8A8598', G: '#B8B0C8' };
  function moth(frame, big) {
    var s = big ? 2 : 1;
    return baked('moth' + frame + big, 17 * s, 12 * s, function (g) {
      var y, x, c;
      for (y = 0; y < 10; y++) for (x = 0; x < 15; x++) { c = MOTHC[MOTH[frame][y].charAt(x)]; if (c) rc(g, (x + 1) * s, (y + 1) * s, s, s, c); }
    }, true);
  }
  function person(g, x, y, t, tint, seed) {
    var L = NEU.engineLook;
    oval(g, x, y, 8, 2, 'rgba(0,0,0,0.5)');
    if (L && L.drawProp) L.drawProp(g, 'figure', tint, x, y, 1, calm() ? 0 : t * 1000, seed, false);
  }
  function prop(g, v, x, y) {
    var S = NEU.savannaLook, s = S && S.propSprite && S.propSprite(v);
    if (s && s.cv) g.drawImage(s.cv, x - s.ax, y - s.ay);
  }
  /* wide grass in the shipped three tones; gust = [front x, direction] bends it */
  function grass(g, t, gust, top) {
    var cols = ['#3E4028', '#5A5730', '#7E7238'], l, i, x, h, sh, base, d, hot, n, bh;
    for (l = 0; l < 3; l++) {
      base = top + 12 + l * 10;
      /* uneven tufts: each has its own place, height and lean */
      for (i = 0, x = l * 3; x < W; i++, x += 4 + ((i * 7 + l * 3) % 6)) {
        h = 5 + l * 2 + ((i * 13 + l * 5) % 9);
        sh = calm() ? 0 : Math.round(Math.sin(t * 1.6 + x * 0.06 + l) * 1.2);
        hot = false;
        if (gust) { d = Math.abs(x - gust[0]); if (d < 34) { sh = Math.round(gust[1] * (6 + l * 2) * (1 - d / 40)); hot = d < 22; } }
        for (n = -1; n < 2; n++) {
          bh = h - (n ? 3 + ((i + n) & 1) : 0);
          line(g, x + n, base, x + n * 2 + sh, base - bh, n ? cols[l] : cols[Math.min(2, l + 1)], 1);
        }
        rc(g, x + sh, base - h + (hot ? 2 : 0), hot ? 2 : 1, hot ? 2 : 1, hot ? '#EDE7DE' : (i % 4 ? '#8A7E3A' : '#C8B45A'));
      }
      rc(g, 0, base, W, 10, l === 2 ? '#1A1418' : '#241C22');
    }
  }

  /* ══ the toys: pure state + step(dt), so proof() runs them unseen ═ */

  /* ── beads ─────────────────────────────────────────────────────── */
  var SONGS = [
    { notes: [1, 0, 0, 1], gap: 0.55, lift: true, say: 'sit. i hum, you string. w a s d.' },
    { notes: [2, 3, 0, 3, 2], gap: 0.5, lift: false, say: 'now the bowls keep still. listen to shapes.' },
    { notes: [3, 1, 2, 2, 1, 3], gap: 0.48, hole: 1, lift: false, say: 'old song. i lost one. the cloth remembers.' }
  ];
  function beadsNew(fx) {
    var s: any = { kind: 'beads', t: 0, row: 0, got: [], rows: [], fx: fx, mood: '', moodT: 0, drop: null, say: SONGS[0].say, wrong: 0, hums: 0, done: false, end: 0, next: 0 };
    hum(s, 1.1);
    return s;
  }
  function hum(s, delay) { s.hum = { t: -delay, i: -1 }; s.hums++; }
  function beadsPress(s, k) {
    if (s.done || s.next > 0) return;
    if (k === 'z') { if (!s.hum) hum(s, 0.15); return; }
    var n = 'wasd'.indexOf(k);
    if (n < 0) return;
    var song = SONGS[s.row];
    s.press = { n: n, t: 0.18 };
    if (song.notes[s.got.length] !== n) {
      s.wrong++; s.drop = { n: n, i: s.got.length, t: 0 }; s.mood = 'oh'; s.moodT = 0.5;
      if (s.fx) { click(); tone(110, 0.12, 'triangle', 0.08); juice('tick'); }
      return;
    }
    s.got.push(n);
    if (s.fx) { tone(PITCH[n], 0.35, 'sine', 0.11); click(); spark(slotX(s.got.length - 1, song.notes.length), ROWY[s.row], 5, BEAD[n][2]); juice('tick'); }
    if (s.got.length === song.notes.length) {
      s.rows.push(s.got); s.hum = null; s.mood = 'glad'; s.moodT = 1.5; s.next = 1.5;
      if (s.fx) { juice(s.row === 2 ? 'large' : 'medium'); song.notes.forEach(function (m, i) { setTimeout(function () { tone(PITCH[m], 0.3, 'triangle', 0.06); }, 250 + i * 130); }); spark(222, ROWY[s.row], 18, '#FFD25E', 110); }
      s.say = s.row === 0 ? 'good hands. it sits.' : s.row === 1 ? 'you hear with your eyes. good.' : 'that was my mother\'s. now it is yours.';
    }
  }
  function beadsStep(s, dt) {
    s.t += dt;
    if (s.moodT > 0) { s.moodT -= dt; if (s.moodT <= 0) s.mood = ''; }
    if (s.press) { s.press.t -= dt; if (s.press.t <= 0) s.press = null; }
    if (s.drop) { s.drop.t += dt; if (s.drop.t > 0.6) s.drop = null; }
    if (s.next > 0) {
      s.next -= dt;
      if (s.next <= 0) {
        if (s.row === 2) { s.done = true; s.end = 0; }
        else { s.row++; s.got = []; s.say = SONGS[s.row].say; hum(s, 1.4); }
      }
    }
    if (s.done) s.end += dt;
    var h = s.hum, song = SONGS[s.row];
    if (!h) return;
    h.t += dt;
    if (h.t < 0) return;
    var i = Math.floor(h.t / song.gap);
    if (i !== h.i) {
      h.i = i;
      if (i >= song.notes.length) { s.hum = null; return; }
      if (s.fx && i !== song.hole) tone(PITCH[song.notes[i]], song.gap * 0.85, 'sine', 0.11);
    }
  }
  var ROWY = [22, 43, 64], BOWL = [[160, 92], [112, 118], [160, 132], [208, 118]];
  function slotX(i, n) { return 222 + Math.round((i - (n - 1) / 2) * 24); }
  function beadsDraw(g, s) {
    var i, r, n, x, y, song, k;
    rc(g, 0, 0, W, H, '#0E0A14');
    g.drawImage(mat(8, 4, 304, 150), 0, 0);
    /* her loom beside her */
    prop(g, 'loom', 33, 80);
    g.drawImage(bust('weaver', faceOf(s.t, s.mood || (s.hum && s.hum.t >= 0 ? 'hum' : ''))), 52, 14 + (calm() || !s.hum ? 0 : ((s.t * 4) | 0) & 1));
    g.drawImage(hand(false), 62, 72); g.drawImage(hand(true), 96, 72);
    /* the cloth: one row a phrase, a stitched seam down the middle */
    rc(g, 140, 10, 164, 68, 'rgba(0,0,0,0.4)');
    rc(g, 138, 8, 164, 68, INK); rc(g, 139, 9, 162, 66, '#2E2238');
    for (y = 12; y < 74; y += 3) for (x = 142 + ((y / 3) & 1); x < 299; x += 3) rc(g, x, y, 1, 1, '#3E2E4A');
    for (y = 11; y < 74; y += 4) rc(g, 222, y, 1, 2, '#8A809C');
    for (r = 0; r < 3; r++) {
      song = SONGS[r]; n = song.notes.length; y = ROWY[r];
      rc(g, 144, y, 154, 1, r <= s.row ? '#A08D7C' : '#4A3A54');
      if (r > s.row) continue;
      var strung = r < s.row ? song.notes : s.got;
      for (i = 0; i < n; i++) {
        x = slotX(i, n);
        if (i < strung.length) {
          var lift = s.rows.length > r && r === s.row && !calm() ? -Math.max(0, Math.round(3 * Math.sin((s.next * 8) + i))) : 0;
          g.drawImage(bead(strung[i], 7), x - 9, y - 9 + lift);
        } else {
          for (k = 0; k < 12; k++) rc(g, x + Math.round(Math.cos(k / 12 * 6.283) * 6), y + Math.round(Math.sin(k / 12 * 6.283) * 6), 1, 1, i === s.got.length ? '#EDE7DE' : '#8A809C');
        }
      }
    }
    if (s.drop) {
      x = slotX(s.drop.i, SONGS[s.row].notes.length);
      g.drawImage(bead(s.drop.n, 7), Math.round(x - 9 + s.drop.t * 26), Math.round(ROWY[s.row] - 9 + s.drop.t * s.drop.t * 260));
    }
    /* bowls */
    var sing = -1;
    if (s.hum && s.hum.i >= 0 && s.hum.t >= 0) {
      song = SONGS[s.row];
      var age = s.hum.t / song.gap - s.hum.i;
      if (s.hum.i !== song.hole && song.lift && age < 0.75) sing = song.notes[s.hum.i];
    }
    for (i = 0; i < 4; i++) {
      x = BOWL[i][0]; y = BOWL[i][1];
      oval(g, x, y + 9, 18, 4, 'rgba(0,0,0,0.4)');
      g.drawImage(bowl(), x - 17, y - 8);
      var up = sing === i ? 9 : (s.press && s.press.n === i ? 4 : 0);
      if (sing === i) { oval(g, x, y - 12, 15, 12, 'rgba(255,230,160,0.14)'); }
      g.drawImage(bead(i, 4), x - 14, y - 6); g.drawImage(bead(i, 4), x + 1, y - 7);
      g.drawImage(bead(i, 8), x - 10, y - 15 - up);
    }
    /* the hum itself: the shape leaves her and drifts */
    if (s.hum && s.hum.t >= 0) {
      song = SONGS[s.row];
      for (i = Math.max(0, s.hum.i - 2); i <= s.hum.i && i < song.notes.length; i++) {
        var a = s.hum.t - i * song.gap;
        if (a < 0 || a > 1.1) continue;
        x = Math.round(100 + a * 26); y = Math.round(34 - a * 16 + (calm() ? 0 : Math.sin(a * 7) * 2));
        g.globalAlpha = a > 0.8 ? (1.1 - a) / 0.3 : 1;
        if (i === song.hole) { for (k = 0; k < 10; k++) rc(g, x + Math.round(Math.cos(k / 10 * 6.283) * 6), y + Math.round(Math.sin(k / 10 * 6.283) * 6), 1, 1, '#EDE7DE'); rc(g, x - 2, y - 3, 4, 1, '#EDE7DE'); rc(g, x + 1, y - 2, 1, 2, '#EDE7DE'); rc(g, x, y, 1, 1, '#EDE7DE'); rc(g, x, y + 2, 1, 1, '#EDE7DE'); }
        else g.drawImage(bead(song.notes[i], 6), x - 8, y - 8);
        g.globalAlpha = 1;
      }
    }
    flame(g, 22, 132, s.t, 1); flame(g, 298, 132, s.t, 2);
    rc(g, 19, 133, 7, 6, '#45302F'); rc(g, 295, 133, 7, 6, '#45302F');
  }

  /* ── shells ────────────────────────────────────────────────────── */
  var ROUNDS = [{ n: 5, d: 0.46 }, { n: 7, d: 0.33, feint: 4 }, { n: 9, d: 0.25, steal: 4 }];
  var CUPX = [100, 160, 220], CUPY = 124;
  function shellsNew(fx, seed) {
    var s: any = { kind: 'shells', t: 0, round: 0, r: rng(seed), fx: fx, mood: '', moodT: 0, sel: 1, hands: false, up: [0, 0, 0], done: false, end: 0, wrong: 0, say: 'one pea. three houses. watch my honest hands.' };
    deal(s, 1.3);
    return s;
  }
  function deal(s, wait) {
    var cfg = ROUNDS[s.round], at = [0, 1, 2], pos = 1 + 0, i, a, b, last = '', list = [], p, hnd = -1;
    pos = (s.r() * 3) | 0;
    s.start = pos;
    for (i = 0; i < cfg.n; i++) {
      if (cfg.steal === i) {
        hnd = pos === 0 ? 0 : pos === 2 ? 1 : (s.r() < 0.5 ? 0 : 1);
        list.push({ steal: hnd, at: pos, a: (pos + 1) % 3, b: (pos + 2) % 3, d: 0.6 });
        a = (pos + 1) % 3; b = (pos + 2) % 3; last = a < b ? a + '' + b : b + '' + a;
        pos = -1;
      }
      do { a = (s.r() * 3) | 0; b = (a + 1 + ((s.r() * 2) | 0)) % 3; p = a < b ? a + '' + b : b + '' + a; } while (p === last);
      /* the feint and the swap right after the theft should involve the watched shell */
      if ((cfg.feint === i || cfg.steal === i) && pos >= 0 && a !== pos && b !== pos) { a = pos; }
      last = a < b ? a + '' + b : b + '' + a;
      var feint = cfg.feint === i;
      list.push({ a: a, b: b, d: cfg.d * (feint ? 1.5 : 1), feint: feint });
      if (!feint) { if (pos === a) pos = b; else if (pos === b) pos = a; }
    }
    s.list = list; s.pea = pos; s.hand = hnd; s.i = -1; s.u = 0; s.phase = 'show'; s.pt = -wait; s.up = [0, 0, 0]; s.hands = false; s.sel = 1;
  }
  function shellsPress(s, k) {
    if (s.done || s.phase !== 'pick') return;
    if (k === 'w') { s.hands = true; s.sel = s.sel > 1 ? 1 : 0; if (s.fx) click(); return; }
    if (k === 's') { s.hands = false; s.sel = s.sel ? 2 : 0; if (s.fx) click(); return; }
    if (k === 'a' && s.sel > 0) { s.sel--; if (s.fx) click(); return; }
    if (k === 'd' && s.sel < (s.hands ? 1 : 2)) { s.sel++; if (s.fx) click(); return; }
    if (k !== 'z') return;
    if (s.hands) {
      if (s.pea >= 0) { s.say = 'my hands are empty. today. for now.'; s.mood = 'glad'; s.moodT = 1; if (s.fx) click(); return; }
      if (s.sel === s.hand) {
        s.phase = 'caught'; s.pt = 0; s.mood = 'glad'; s.moodT = 99; s.say = 'ha! nobody points at the hand. keep the pea.';
        if (s.fx) { clink(); juice('large'); spark(s.sel ? 254 : 66, 96, 24, '#FFD25E', 110); tone(523, 0.2, 'triangle'); setTimeout(function () { tone(784, 0.4, 'triangle'); }, 180); }
      } else {
        s.wrong++; s.phase = 'result'; s.pt = 0; s.again = true; s.say = 'that arm is honest. again.'; s.mood = 'glad'; s.moodT = 1.2;
        if (s.fx) { tone(130, 0.2, 'triangle', 0.09); juice('small'); }
      }
      return;
    }
    s.up[s.sel] = 1;
    if (s.sel === s.pea) {
      s.phase = 'result'; s.pt = 0; s.again = false; s.mood = 'oh'; s.moodT = 1; s.say = s.round ? 'two. your eyes are too quick.' : 'one. beginner\'s eyes.';
      if (s.fx) { tone(660, 0.18, 'triangle'); setTimeout(function () { tone(880, 0.3, 'triangle'); }, 140); juice('medium'); spark(CUPX[s.sel], CUPY + 4, 14, '#E6D27A', 90); }
    } else if (s.pea < 0) {
      s.say = s.up[0] && s.up[1] && s.up[2] ? 'three empty houses. so where does a pea go?' : 'empty. hm. my sleeve is tired today.';
      s.mood = 'blink'; s.moodT = 0.4;
      if (s.fx) { clink(); juice('small'); }
    } else {
      s.wrong++; s.up[s.pea] = 1; s.phase = 'result'; s.pt = 0; s.again = true; s.mood = 'glad'; s.moodT = 1.2; s.say = 'the pea says no. again.';
      if (s.fx) { tone(130, 0.2, 'triangle', 0.09); juice('small'); }
    }
  }
  function shellsStep(s, dt) {
    s.t += dt; s.pt += dt;
    if (s.moodT > 0) { s.moodT -= dt; if (s.moodT <= 0) s.mood = ''; }
    if (s.phase === 'show') {
      if (s.pt >= 1.2) { s.phase = 'mix'; s.i = 0; s.u = 0; if (s.fx) click(); }
    } else if (s.phase === 'mix') {
      var m = s.list[s.i];
      s.u += dt / m.d;
      if (m.steal != null && !m.rang && s.u > 0.5) { m.rang = true; if (s.fx) clink(); }
      if (s.u >= 1) {
        s.i++; s.u = 0;
        if (s.i >= s.list.length) { s.phase = 'pick'; s.pt = 0; s.say = 'where does it sleep?'; }
        else if (s.fx) tone(240 + (s.list[s.i].a + s.list[s.i].b) * 60, 0.05, 'square', 0.025);
      }
    } else if (s.phase === 'result') {
      if (s.pt >= (s.again ? 1.3 : 1.2)) {
        if (!s.again) s.round++;
        s.say = s.again ? s.say : s.round === 1 ? 'faster. and i might change my mind.' : 'last one. very fast. very honest.';
        deal(s, s.again ? 0 : 0.4);
      }
    } else if (s.phase === 'caught') {
      if (s.pt >= 2.2) s.done = true;
    }
    if (s.done) s.end += dt;
  }
  /* where the three shells are drawn right now: [x, y] by slot */
  function cupPos(s) {
    var p = [[CUPX[0], CUPY], [CUPX[1], CUPY], [CUPX[2], CUPY]], m, u, e, x0, x1, bow;
    if (s.phase !== 'mix') return p;
    m = s.list[s.i];
    u = m.feint ? Math.sin(s.u * Math.PI) * 0.42 : s.u;
    e = u * u * (3 - 2 * u); x0 = CUPX[m.a]; x1 = CUPX[m.b]; bow = Math.sin(e * Math.PI);
    p[m.a] = [Math.round(x0 + (x1 - x0) * e), Math.round(CUPY + 16 * bow)];
    p[m.b] = [Math.round(x1 + (x0 - x1) * e), Math.round(CUPY - 16 * bow)];
    return p;
  }
  function shellsDraw(g, s) {
    var i, x, y, p = cupPos(s), m = s.phase === 'mix' ? s.list[s.i] : null, heavy = [false, false], stealing = m && m.steal != null;
    if (s.hand >= 0 && (s.phase === 'pick' || s.phase === 'result' || (s.phase === 'mix' && (s.list[s.i].steal == null ? s.i > ROUNDS[s.round].steal : s.u > 0.6)))) heavy[s.hand] = true;
    rc(g, 0, 0, W, H, '#0E0A14');
    g.drawImage(mat(8, 78, 304, 76), 0, 0);
    /* a hut wall behind him and two lanterns */
    prop(g, 'hut', 34, 74); prop(g, 'kraal', 284, 74);
    for (i = 0; i < 2; i++) { x = i ? 250 : 70; rc(g, x, 0, 1, 18, '#45302F'); rc(g, x - 4, 18, 9, 10, INK); rc(g, x - 3, 19, 7, 8, '#73282F'); flame(g, x, 26, s.t, i); }
    var by = calm() ? 0 : (((s.t * 1.4) | 0) & 1);
    g.drawImage(bust('shellman', faceOf(s.t, s.mood)), 124, 8 + by);
    /* sleeves and hands; the stealing hand reaches over the pea's house */
    for (i = 0; i < 2; i++) {
      x = i ? 254 : 66; y = 90 + (heavy[i] ? 8 : 0);
      var reach = stealing && m.steal === i ? Math.sin(Math.min(1, s.u) * Math.PI) : 0;
      g.drawImage(sleeve(i, heavy[i]), 0, 0);
      if (!reach) g.drawImage(hand(i === 1), x - 9, y - 5 + by);
      if (heavy[i] && s.phase !== 'mix') { var tw = ((s.t * 2.5) | 0) % 4; if (tw < 2) { rc(g, x - 3 + tw * 6, y - 8, 1, 5, '#FFE6A0'); rc(g, x - 5 + tw * 6, y - 6, 5, 1, '#FFE6A0'); } }
    }
    for (i = 0; i < 3; i++) {
      var liftY = s.up[i] ? 20 : 0;
      if (s.phase === 'show' && s.start === i && s.pt > 0) liftY = Math.round(20 * Math.min(1, Math.sin(Math.min(1, s.pt / 1.15) * Math.PI) * 2.2));
      p[i][2] = liftY;
    }
    var order = [0, 1, 2].sort(function (a, b) { return p[a][1] - p[b][1]; });
    for (var q = 0; q < 3; q++) {
      i = order[q]; x = p[i][0]; y = p[i][1];
      oval(g, x, y + 10, 15, 3, 'rgba(0,0,0,0.45)');
      if (p[i][2] > 3 && ((s.phase === 'show' && s.start === i) || (s.pea === i && s.up[i]))) g.drawImage(pea(), x - 5, y + 2);
      g.drawImage(cowrie(), x - 17, y - 11 - p[i][2]);
    }
    if (stealing) {
      /* his hand crosses the pea's house while the other two dance */
      var u = Math.sin(Math.min(1, s.u) * Math.PI), hx = m.steal ? 254 : 66, tx = CUPX[m.at];
      var cx = Math.round(hx + (tx - hx) * u), cy = Math.round(90 + (CUPY - 9 - 90) * u);
      line(g, hx, 82, cx, cy - 3, '#3A2414', 9); line(g, hx, 82, cx, cy - 3, '#6E4424', 6);
      g.drawImage(hand(m.steal === 1), cx - 9, cy - 5);
      if (s.u > 0.5 && s.u < 0.85) { rc(g, cx + 8, cy - 4, 1, 5, '#FFF2B0'); rc(g, cx + 6, cy - 2, 5, 1, '#FFF2B0'); }
    }
    if (s.phase === 'caught') {
      x = s.hand ? 254 : 66; var f = Math.min(1, s.pt * 2);
      g.drawImage(pea(), x - 5, Math.round(94 + 30 * f * f));
    }
    if (s.phase === 'pick') {
      var bob = calm() ? 0 : ((s.t * 3) | 0) & 1;
      x = s.hands ? (s.sel ? 254 : 66) : CUPX[s.sel]; y = (s.hands ? 66 : 98) - bob;
      for (i = 0; i < 4; i++) rc(g, x - 4 + i - 1, y + i - 1, 11 - i * 2, 3, INK);
      for (i = 0; i < 4; i++) rc(g, x - 3 + i, y + i, 7 - i * 2, 1, '#EDE7DE');
    }
    for (i = 0; i < 3; i++) { x = 280 + i * 12; oval(g, x, 10, 4, 4, INK); oval(g, x, 10, 3, 3, i < s.round || s.phase === 'caught' ? '#A89A3A' : '#3A2A2A'); }
  }

  /* ── kite ──────────────────────────────────────────────────────── */
  var AX = 130, AY = 154, LMIN = 45, LMAX = 132, TMAX = 45;
  /* gusts: [arrive s, direction, strength]. moths: [at s, x, y, stays, kind] */
  var GUSTS = [[13.5, 1, 0.55], [20, -1, 0.8], [24.5, 1, 0.9], [29, -1, 1], [34, 1, 0.85], [37.5, -1, 1], [41, -1, 0.7]];
  var MOTHS = [
    /* learn to steer */
    [0.5, 178, 60, 7, 0], [2.5, 96, 58, 7, 0], [5, 215, 80, 7, 0], [6.5, 62, 88, 7, 0],
    /* learn the string: low, then high, then low */
    [9, 140, 112, 7, 0], [10, 140, 84, 7, 0], [11, 140, 54, 7, 0], [12, 140, 32, 7, 0],
    /* the wind carries you to them */
    [14, 205, 46, 5, 0], [16, 232, 70, 5, 0], [20.5, 72, 46, 5, 0], [21.5, 48, 70, 5, 0], [25, 214, 34, 5, 0], [26, 190, 34, 5, 0], [29.5, 92, 36, 5, 0],
    /* the swarm lives in the thorns */
    [32, 226, 100, 8, 0], [33, 238, 62, 8, 0], [34.5, 258, 40, 7, 0], [36, 298, 66, 8, 0], [37, 212, 54, 6, 0], [38, 246, 92, 7, 0], [40, 180, 38, 5, 0],
    /* last: the big one */
    [39.5, 112, 30, 5.5, 1]
  ];
  var MOONX = 26, MOONY = 56;
  function kiteNew(fx) {
    var s: any = { kind: 'kite', t: 0, fx: fx, a: 0, va: 0, L: 85, ten: 0.15, strain: 0, held: {}, count: 0, got: {}, tail: [], torn: 0, why: '', moon: false, done: false, end: 0, snaps: 0,
      say: 'steer with a d. w lets string out, s reels in.', sayT: 6, mood: '', gust: 0, gustDir: 0 };
    kitePlace(s);
    for (var i = 0; i < 16; i++) s.tail.push([s.x, s.y + i * 2]);
    return s;
  }
  function kitePlace(s) { s.x = AX + Math.sin(s.a) * s.L * 1.35; s.y = AY - Math.cos(s.a) * s.L; }
  function mothPos(m, t) { return [m[1] + Math.sin(t * 2.1 + m[0] * 3) * 3, m[2] + Math.cos(t * 2.7 + m[0]) * 3]; }
  function kiteTell(s, msg) { s.say = msg; s.sayT = 3; }
  function kiteBreak(s, why) {
    s.torn = 0.7; s.why = why; s.snaps++; s.count = Math.max(0, s.count - 3); s.strain = 0;
    kiteTell(s, why === 'thorn' ? 'the thorn tree keeps three moths.' : 'the string went white. ease it out in a gust.');
    if (s.fx) { click(); tone(180, 0.35, 'sawtooth', 0.05, 60); juice('medium'); spark(s.x, s.y, 14, '#E85A5A', 90); }
  }
  function kiteStep(s, dt) {
    var i, g, q, m, p, h = s.held;
    if (s.done) { s.end += dt; return; }
    var was = s.t;
    s.t += dt;
    if (s.sayT > 0) { s.sayT -= dt; if (s.sayT <= 0) s.say = ''; }
    if (was < 12 && s.t >= 12) kiteTell(s, 'watch the grass. it feels the wind first.');
    if (was < 18.5 && s.t >= 18.5) kiteTell(s, 'string going white? give it more.');
    if (was < 31.5 && s.t >= 31.5) kiteTell(s, 'moths love the thorn tree. it loves them back.');
    /* gust now, and the wave that warns of the next */
    s.gust = 0; s.gustDir = 0; s.wave = null;
    for (i = 0; i < GUSTS.length; i++) {
      g = GUSTS[i]; q = s.t - g[0];
      if (q > -1.3 && q < 1.5) {
        var front = g[1] > 0 ? -20 + (q + 1.3) * 190 : W + 20 - (q + 1.3) * 190;
        s.wave = [front, g[1]];
        if (was - g[0] <= -1.3 && s.fx && NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
      }
      if (q >= 0 && q < 1.5) { s.gust = g[2] * Math.min(1, q * 4) * Math.min(1, (1.5 - q) * 3); s.gustDir = g[1]; }
    }
    if (s.torn > 0) {
      s.torn -= dt;
      if (s.torn <= 0) { s.a = -0.1; s.va = 0; s.L = 80; s.ten = 0.15; kitePlace(s); for (i = 0; i < s.tail.length; i++) s.tail[i] = [s.x, s.y + i * 2]; }
    } else {
      var steer = (h.d ? 1 : 0) - (h.a ? 1 : 0);
      s.va += (steer * 5.2 + s.gust * s.gustDir * 4.4 - s.a * 0.35) * dt;
      s.va *= Math.pow(0.04, dt);
      var was_a = s.a;
      s.a = Math.max(-1.3, Math.min(1.3, s.a + s.va * dt));
      if (s.a === was_a) s.va = 0;
      if (h.w) s.L = Math.min(LMAX, s.L + 62 * dt);
      if (h.s) s.L = Math.max(LMIN, s.L - 62 * dt);
      kitePlace(s);
      s.x = Math.max(8, Math.min(W - 8, s.x)); s.y = Math.max(8, s.y);
      var paying = h.w && s.L < LMAX - 0.5;
      var want = 0.15 + s.gust * 0.72 + (h.s ? 0.22 + s.gust * 0.45 : 0) - (paying ? 0.55 : 0) + (steer && steer === -s.gustDir ? s.gust * 0.3 : 0);
      s.ten += (Math.max(0, Math.min(1.2, want)) - s.ten) * Math.min(1, dt * 6);
      s.strain = s.ten > 0.9 ? s.strain + dt : Math.max(0, s.strain - dt * 2);
      if (s.strain > 0.65) kiteBreak(s, 'snap');
      else if (thornHit(s.x, s.y)) kiteBreak(s, 'thorn');
    }
    for (i = s.tail.length - 1; i > 0; i--) { p = s.tail[i]; q = s.tail[i - 1]; p[0] += (q[0] - p[0]) * 0.55 + s.gust * s.gustDir * 0.9 + 0.12; p[1] += (q[1] + 2.4 - p[1]) * 0.55; }
    s.tail[0] = [s.x, s.y + 12];
    if (s.torn <= 0) {
      for (i = 0; i < MOTHS.length; i++) {
        m = MOTHS[i];
        if (s.got[i] || s.t < m[0] || s.t > m[0] + m[3]) continue;
        p = mothPos(m, s.t);
        if (Math.hypot(p[0] - s.x, p[1] - s.y) < (m[4] ? 17 : 13)) {
          s.got[i] = 1; s.count += m[4] ? 3 : 1;
          if (s.fx) { tone(500 + s.count * 28, 0.14, 'triangle', 0.08); spark(p[0], p[1], m[4] ? 26 : 8, '#EDE7DE', 70); juice(m[4] ? 'large' : 'small'); }
        }
      }
      if (!s.moon && Math.hypot(s.x - MOONX, s.y - MOONY) < 14) {
        s.moon = true; s.count += 5; kiteTell(s, 'you touched the moon. five moths fall out.');
        if (s.fx) { [784, 988, 1175, 1568].forEach(function (f, k) { setTimeout(function () { tone(f, 0.4, 'sine', 0.08); }, k * 90); }); spark(MOONX, MOONY, 34, '#FFE6A0', 120); juice('large'); }
      }
    }
    if (s.t >= TMAX) { s.done = true; s.end = 0; s.held = {}; if (s.fx) juice('medium'); }
  }
  function kiteDraw(g, s) {
    var i, m, p, x, y, q;
    g.drawImage(sky('kite', MOONX, MOONY, 140), 0, 0);
    if (s.moon) { rc(g, MOONX - 4, MOONY - 2, 3, 1, INK); rc(g, MOONX + 2, MOONY - 3, 2, 2, INK); rc(g, MOONX - 2, MOONY + 3, 5, 1, INK); }
    var still = calm();
    for (i = 0; i < 4; i++) {
      x = Math.round(((still ? 0 : s.t * (3 + i)) + i * 97) % (W + 90)) - 70; y = 34 + i * 23 + (i & 1) * 6;
      oval(g, x + 18, y, 20, 3, 'rgba(120,104,150,0.16)'); oval(g, x + 34, y + 2, 24, 3, 'rgba(120,104,150,0.14)'); oval(g, x + 26, y - 2, 11, 2, 'rgba(170,156,196,0.14)');
    }
    if (s.gust > 0.05 && !still) for (i = 0; i < 9; i++) {
      x = (((s.t * 260 + i * 71) % (W + 60)) - 30); if (s.gustDir < 0) x = W - x; y = 22 + (i * 47) % 116;
      line(g, x, y, x - s.gustDir * (8 + s.gust * 14), y, 'rgba(201,194,216,' + (0.18 + s.gust * 0.22).toFixed(2) + ')', 1);
    }
    prop(g, 'acacia', 26, 150);
    g.drawImage(thornTree(), 0, 0);
    /* moths: a faint ring first, then the moth */
    for (i = 0; i < MOTHS.length; i++) {
      m = MOTHS[i];
      if (s.got[i] || s.t < m[0] - 0.6 || s.t > m[0] + m[3]) continue;
      p = mothPos(m, s.t);
      if (s.t < m[0]) { for (q = 0; q < 8; q++) rc(g, p[0] + Math.cos(q / 8 * 6.283) * 6, p[1] + Math.sin(q / 8 * 6.283) * 6, 1, 1, '#8A809C'); continue; }
      if (m[0] + m[3] - s.t < 1.2 && ((s.t * 8) | 0) & 1) g.globalAlpha = 0.45;
      var sp = moth(calm() ? 0 : ((s.t * 9 + i) | 0) & 1, m[4] ? 1 : 0);
      oval(g, p[0], p[1], m[4] ? 17 : 9, m[4] ? 14 : 8, 'rgba(255,230,160,0.12)');
      g.drawImage(sp, Math.round(p[0] - sp.width / 2), Math.round(p[1] - sp.height / 2));
      g.globalAlpha = 1;
    }
    /* the string: bone, then white, thicker and shivering */
    var hx = AX + 5, hy = AY - 3, hot = s.ten > 0.72, sag = Math.max(0, 1 - s.ten * 1.4) * 22;
    if (s.torn > 0 && s.why === 'snap') {
      for (i = 0; i < 12; i++) rc(g, hx + i * 2, hy - i * 3 + i * i * 0.3, 1, 1, '#EDE7DE');
    } else {
      var px = hx, py = hy;
      for (i = 1; i <= 24; i++) {
        q = i / 24;
        x = hx + (s.x - hx) * q; y = hy + (s.y + 6 - hy) * q + Math.sin(q * Math.PI) * sag;
        if (s.ten > 0.9 && !calm()) x += (((s.t * 30) | 0) + i) & 1 ? 1 : -1;
        line(g, px, py, x, y, s.ten > 0.9 ? '#FFFFFF' : hot ? '#E2D8C2' : '#8A7A78', s.ten > 0.9 ? 2 : 1);
        px = x; py = y;
      }
    }
    /* tail ribbon with bows */
    for (i = 1; i < s.tail.length; i++) line(g, s.tail[i - 1][0], s.tail[i - 1][1], s.tail[i][0], s.tail[i][1], i & 2 ? '#E85A5A' : '#C4323A', 2);
    for (i = 4; i < s.tail.length; i += 5) { p = s.tail[i]; rc(g, p[0] - 3, p[1] - 1, 3, 3, '#C8A04A'); rc(g, p[0] + 2, p[1] - 1, 3, 3, '#C8A04A'); rc(g, p[0], p[1], 2, 2, '#FFE6A0'); }
    var k = kiteSprite();
    g.save();
    g.translate(Math.round(s.x), Math.round(s.y));
    g.rotate(s.torn > 0 ? (0.7 - s.torn) * 9 : s.va * 0.45 + s.a * 0.35);
    g.drawImage(k, -10, -11);
    g.restore();
    if (s.ten > 0.9 && s.torn <= 0) { rc(g, s.x - 1, s.y - 24, 3, 7, INK); rc(g, s.x, s.y - 23, 1, 3, '#FFFFFF'); rc(g, s.x, s.y - 19, 1, 1, '#FFFFFF'); }
    grass(g, s.t, s.wave, 146);
    for (i = 0; i < 9; i++) {
      x = 14 + (i * 37) % 290 + (still ? 0 : Math.round(Math.sin(s.t * 0.9 + i * 2) * 7)); y = 150 + (i * 11) % 24 + (still ? 0 : Math.round(Math.cos(s.t * 1.3 + i) * 4));
      if (still || Math.sin(s.t * 2.2 + i * 1.7) > -0.3) { oval(g, x, y, 2, 2, 'rgba(255,214,120,0.16)'); rc(g, x, y, 1, 1, '#FFD25E'); }
    }
    person(g, AX, 168, s.t, '#8A5A28', 2);
    line(g, AX + 2, AY + 2, hx, hy, '#825F44', 2);
    /* moths as lights in a jar, the night as a burning cord */
    rc(g, 6, 6, 13, 16, INK); rc(g, 7, 9, 11, 12, '#2F6664'); rc(g, 8, 10, 2, 9, '#7DB0A2'); rc(g, 8, 6, 9, 3, '#825F44');
    for (i = 0; i < Math.min(12, s.count); i++) rc(g, 10 + (i % 3) * 3, 18 - ((i / 3) | 0) * 2, 2, 1, '#FFE6A0');
    rc(g, 209, 8, 104, 5, INK); rc(g, 210, 9, 102, 3, '#45302F');
    var left = Math.round(100 * Math.max(0, 1 - s.t / TMAX));
    rc(g, 210, 9, left, 3, '#AE8544'); flame(g, 211 + left, 12, s.t, 3);
    /* spool: how much string is still in your hand */
    rc(g, 199, 15, 8, 10, INK); rc(g, 200, 16, 6, 2, '#A07D58'); rc(g, 201, 18, 4, 4, '#E2D8C2'); rc(g, 200, 22, 6, 2, '#825F44');
    var spare = Math.round(100 * (LMAX - s.L) / (LMAX - LMIN));
    rc(g, 209, 17, 104, 5, INK); rc(g, 210, 18, 102, 3, '#2B1D26');
    for (i = 0; i < spare; i += 3) rc(g, 211 + i, 18, 2, 3, '#E2D8C2');
  }

  /* ── the chooser: three stalls under the moon ──────────────────── */
  var STALL = [
    { id: 's_beads', name: 'beads', sub: 'the loom song', x: 62, flag: 's_beads' },
    { id: 's_shells', name: 'shells', sub: 'the honest cheat', x: 160, flag: 's_shells' },
    { id: 's_wind', name: 'kite', sub: 'the night wind', x: 258, flag: 's_wind' }
  ];
  function fairDraw(g, s) {
    var i, x, k;
    g.drawImage(sky('fair', 282, 24, 96), 0, 0);
    /* a string of little lamps */
    for (i = 0; i <= 80; i++) { x = i * 4; var y = 44 + Math.round(9 * Math.sin((x % 160) / 160 * Math.PI)); rc(g, x, y, 4, 1, '#120E1C'); if (i % 5 === 2) { rc(g, x, y + 1, 3, 4, ['#983B38', '#AE8544', '#4B8D84', '#6674A6'][((i / 5) | 0) & 3]); rc(g, x + 1, y + 2, 1, 2, '#FFE6A0'); } }
    for (i = 0; i < 3; i++) {
      var st = STALL[i], on = i === s.sel, cx = st.x;
      if (on) { oval(g, cx, 138, 48, 16, 'rgba(255,190,110,0.10)'); oval(g, cx, 138, 36, 12, 'rgba(255,190,110,0.12)'); }
      /* posts and striped awning */
      rc(g, cx - 34, 68, 3, 72, '#45302F'); rc(g, cx - 34, 68, 1, 72, '#825F44'); rc(g, cx + 31, 68, 3, 72, '#45302F'); rc(g, cx + 31, 68, 1, 72, '#825F44');
      rc(g, cx - 40, 62, 80, 10, INK);
      for (k = 0; k < 13; k++) { rc(g, cx - 39 + k * 6, 63, 6, 8, k & 1 ? '#C9BCA4' : ['#73282F', '#2F6664', '#474E86'][i]); rc(g, cx - 38 + k * 6, 71, 4, 3, k & 1 ? '#A08D7C' : ['#4A1C2A', '#1E3E44', '#30325E'][i]); }
      person(g, cx - (i === 2 ? 14 : 0), 122, s.t + i * 0.4, on ? '#A87038' : '#8A5A28', i);
      /* counter cloth: the mat, small */
      rc(g, cx - 36, 122, 72, 16, INK); rc(g, cx - 35, 123, 70, 14, '#5C3A18');
      for (k = 0; k < 17; k++) { rc(g, cx - 34 + k * 4, 123, 2, 2, k & 1 ? '#C4323A' : '#E8DCC0'); rc(g, cx - 34 + k * 4, 135, 2, 2, k & 1 ? '#E8DCC0' : '#C4323A'); }
      if (i === 0) for (k = 0; k < 4; k++) g.drawImage(bead(k, 5), cx - 30 + k * 16, 122 - (on && !calm() && ((s.t * 4 | 0) % 4) === k ? 3 : 0));
      else if (i === 1) for (k = 0; k < 3; k++) { var ly = 125 - (on && !calm() && ((s.t * 2 | 0) % 3) === k ? 3 : 0), lx = cx - 22 + k * 22; oval(g, lx, ly, 9, 5, INK); oval(g, lx, ly, 8, 4, '#C8B898'); oval(g, lx - 2, ly - 1, 4, 2, '#E8DCC0'); rc(g, lx - 5, ly + 1, 11, 1, '#3A2410'); }
      else { var kx = cx + 12, ky = 92 + (calm() ? 0 : Math.round(Math.sin(s.t * 1.7) * 3)); line(g, cx - 10, 116, kx, ky + 8, '#8A7A78', 1); g.drawImage(kiteSprite(), kx - 10, ky - 12); for (k = 0; k < 12; k++) rc(g, kx + k, ky + 14 + Math.round(Math.sin(s.t * 3 + k * 0.6) * 2 + k * 0.5), 2, 2, k & 2 ? '#E85A5A' : '#C4323A'); for (k = 0; k < 3; k++) g.drawImage(moth(calm() ? 0 : ((s.t * 8 + k) | 0) & 1, 0), cx - 34 + k * 17, 122 + Math.round(Math.sin(s.t * 2 + k * 2) * 2)); }
      if (flagged(st.flag)) { rc(g, cx + 24, 74, 1, 5, '#A08D7C'); rc(g, cx + 20, 79, 9, 11, INK); rc(g, cx + 21, 80, 7, 9, '#AE8544'); rc(g, cx + 23, 81, 3, 7, '#FFE6A0'); oval(g, cx + 24, 84, 9, 9, 'rgba(255,200,110,0.14)'); }
      if (on) { var bob = calm() ? 0 : ((s.t * 3) | 0) & 1; for (k = 0; k < 4; k++) rc(g, cx - 4 + k - 1 - (i === 2 ? 14 : 0), 86 - bob + k - 1, 11 - k * 2, 3, INK); for (k = 0; k < 4; k++) rc(g, cx - 3 + k - (i === 2 ? 14 : 0), 86 - bob + k, 7 - k * 2, 1, '#EDE7DE'); }
    }
    grass(g, s.t, null, 148);
    flame(g, 111, 150, s.t, 4); flame(g, 209, 150, s.t, 5);
    rc(g, 108, 151, 7, 5, '#45302F'); rc(g, 206, 151, 7, 5, '#45302F');
  }

  /* ══ one stage: a canvas, a speech box, the keys ═══════════════ */
  var ui = null, S: any = null, open: string | null = null, fromFair = false, fairSel = 0;
  function el(tag, css, parent) { var e = document.createElement(tag); e.style.cssText = css; parent.appendChild(e); return e; }
  function mount(id) {
    var box = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:76;background:#08080B;display:flex;align-items:center;justify-content:center;font-variant-ligatures:none', document.body) as HTMLDivElement;
    box.id = 'fairStage'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'the village fair');
    var wrap = el('div', 'position:relative;line-height:0', box);
    var cv = mk(W, H);
    cv.style.cssText = 'display:block;image-rendering:pixelated';
    wrap.appendChild(cv);
    var layer = el('div', 'position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;font-family:"Pixelify Sans",monospace;line-height:1.25;color:#EDE7DE;z-index:2', wrap);
    var say = el('div', 'position:absolute;left:50%;transform:translateX(-50%);background:#08080B;border:2px solid #EDE7DE;padding:4px 16px;white-space:nowrap', layer);
    var hint = el('div', 'position:absolute;right:8px;bottom:4px;color:#A79FB2;background:rgba(8,8,11,0.8);padding:0 8px;white-space:nowrap', layer);
    var tags = [], i;
    for (i = 0; i < 6; i++) tags.push(el('div', 'position:absolute;transform:translate(-50%,-50%);white-space:nowrap;text-align:center;display:none', layer));
    var off = document.createElement('canvas'); off.width = W; off.height = H;
    ui = { box: box, wrap: wrap, cv: cv, g: cv.getContext('2d'), off: off, og: off.getContext('2d'), say: say, hint: hint, tags: tags, id: id, k: 0 };
    ui.g.imageSmoothingEnabled = false; ui.og.imageSmoothingEnabled = false;
    fit();
    addEventListener('resize', fit);
  }
  function fit() {
    if (!ui) return;
    var k = Math.min((window.innerWidth || 1280) / W, (window.innerHeight || 720) / H);
    ui.k = k;
    var cv = ui.wrap.querySelector('canvas');
    cv.style.width = Math.round(W * k) + 'px'; cv.style.height = Math.round(H * k) + 'px';
    ui.say.style.fontSize = (k >= 5.5 ? 48 : k >= 3 ? 32 : 16) + 'px';
    ui.say.style.bottom = Math.round(9 * k) + 'px';
    ui.hint.style.fontSize = (k >= 5.5 ? 32 : 16) + 'px';
    for (var i = 0; i < ui.tags.length; i++) ui.tags[i].style.fontSize = (k >= 5.5 ? 32 : 16) + 'px';
    ui.shown = null;
  }
  function tag(i, x, y, text, css?) {
    var e = ui.tags[i];
    if (!text) { e.style.display = 'none'; return; }
    e.style.display = 'block'; e.style.left = (x / W * 100) + '%'; e.style.top = (y / H * 100) + '%';
    if (e.textContent !== text) e.textContent = text;
    if (css) { e.style.background = css[0]; e.style.color = css[1]; e.style.padding = '0 8px'; e.style.border = '2px solid ' + css[2]; }
  }
  /* DOM words, written only when they change */
  function words() {
    var say = '', hint = '', key = '', i;
    if (open === 'rm_fair') {
      say = S.sel === 0 ? 'the weaver hums. can you?' : S.sel === 1 ? 'the shell man swears he is honest.' : 'the child has a ribbon and a windy night.';
      hint = label('a') + ' ' + label('d') + ' choose  ' + label('z') + ' sit down  esc leave';
      key = 'f' + S.sel;
    } else if (open === 's_beads') {
      say = S.done ? 'come back. i have more songs than beads.' : S.say;
      say = say.replace('w a s d', label('w') + ' ' + label('a') + ' ' + label('s') + ' ' + label('d'));
      hint = label('z') + ' hum it again  esc leave';
      key = 'b' + S.row + say + S.done;
    } else if (open === 's_shells') {
      say = S.say;
      hint = label('a') + ' ' + label('d') + ' choose  ' + label('w') + ' his hands  ' + label('z') + ' point  esc leave';
      key = 's' + S.say;
    } else {
      if (S.done) {
        var best = flagged('s_wind_best') || S.count;
        say = S.count >= 8 ? S.count + ' moths. best ' + best + '. the child is impressed.' : S.count + (S.count === 1 ? ' moth' : ' moths') + '. eight makes a lantern.';
        hint = label('z') + ' fly again  esc leave';
      } else {
        say = (S.say || '').replace('a d.', label('a') + ' ' + label('d') + '.').replace('w lets', label('w') + ' lets').replace('s reels', label('s') + ' reels');
        hint = label('a') + ' ' + label('d') + ' steer  ' + label('w') + ' out  ' + label('s') + ' in';
      }
      key = 'k' + say + S.done + ((S.count / 1) | 0) + S.t.toFixed(0);
    }
    if (ui.shown === key) return;
    ui.shown = key;
    ui.say.textContent = say; ui.say.style.display = say ? 'block' : 'none';
    ui.say.style.top = open === 's_wind' && !S.done ? Math.round(30 * ui.k) + 'px' : 'auto';
    ui.say.style.bottom = open === 's_wind' && !S.done ? 'auto' : Math.round(10 * ui.k) + 'px';
    ui.hint.textContent = hint;
    for (i = 0; i < ui.tags.length; i++) tag(i, 0, 0, '');
    var chip = ['#08080B', '#EDE7DE', '#8A809C'];
    if (open === 'rm_fair') {
      tag(0, 160, 16, 'the village fair', ['#08080B', '#EDE7DE', '#B892FF']);
      for (i = 0; i < 3; i++) tag(i + 1, STALL[i].x, 146, STALL[i].name, ['#08080B', i === S.sel ? '#EDE7DE' : '#C9C2D8', i === S.sel ? '#EDE7DE' : '#6A6480']);
    } else if (open === 's_beads' && !S.done) {
      for (i = 0; i < 4; i++) tag(i, BOWL[i][0] + (i === 1 ? -22 : i === 3 ? 22 : i === 0 ? 20 : 22), BOWL[i][1] - 2, label('wasd'.charAt(i)), chip);
    } else if (open === 's_wind') {
      tag(0, 26, 10, String(S.count), chip);
      if (S.done) tag(1, 160, 40, S.count >= 8 ? 'the night is yours' : 'the night is over', ['#08080B', '#EDE7DE', '#B892FF']);
    }
  }
  var last = 0;
  function render() {
    if (!ui || !S) return;
    var g = ui.g, og = ui.og, now = performance.now(), dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (open === 'rm_fair') fairDraw(og, S);
    else if (open === 's_beads') beadsDraw(og, S);
    else if (open === 's_shells') shellsDraw(og, S);
    else kiteDraw(og, S);
    g.drawImage(ui.off, 0, 0);
    var shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(g, W, H) : false;
    if (shook) g.drawImage(ui.off, 0, 0);
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(g, dt);
    if (shook) NEU.juice.end(g, shook);
    words();
    var gfx = NEU.gfx;
    if (!gfx) return;
    var stage = gfx.root(ui.id), cv = ui.cv, tex = gfx.texture(ui.id + '/frame', function () { return cv; });
    if (!stage.children.length) stage.addChild(new gfx.pixi.Sprite(tex));
    tex.source.update();
    gfx.present(ui.id, cv);
  }
  function step(dt) {
    if (!open || !S) return;
    if (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) return;
    if (open === 'rm_fair') { S.t += dt; return; }
    if (open === 's_beads') beadsStep(S, dt);
    else if (open === 's_shells') shellsStep(S, dt);
    else kiteStep(S, dt);
    if (S.done && !S.won) {
      if (S.kind === 'kite') {
        S.won = true;
        if (S.count > (flagged('s_wind_best') || 0) && NEU.save) NEU.save.flag('s_wind_best', S.count);
        if (S.count >= 8) win('s_wind');
        ui.shown = null;
      } else if (S.end > (S.kind === 'beads' ? 2.6 : 0.6)) { S.won = true; win(S.kind === 'beads' ? 's_beads' : 's_shells'); close(open); }
    }
  }
  function win(flag) { if (NEU.save) NEU.save.flag(flag, 1); juice('small'); }
  var KEYS = { ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd', Enter: 'z' };
  function onKey(e) {
    if (!open) return;
    var down = e.type === 'keydown', key = e.key || '';
    if (key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (down && !e.repeat) close(open); return; }
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    var r = NEU.keys ? NEU.keys.route(key, {}) : { to: key, swallow: false };
    if (r.swallow) return;
    key = r.to || key;
    key = KEYS[key] || (key.length === 1 ? key.toLowerCase() : key);
    if ('wasdz'.indexOf(key) < 0 || key.length !== 1) return;
    e.preventDefault();
    if (open === 's_wind' && !S.done) { S.held[key] = down; return; }
    if (!down || e.repeat) return;
    if (open === 'rm_fair') {
      if (key === 'a' && S.sel > 0) { S.sel--; click(); }
      if (key === 'd' && S.sel < 2) { S.sel++; click(); }
      if (key === 'z') { fairSel = S.sel; var to = STALL[S.sel].id; juice('small'); close('rm_fair'); fromFair = true; show(to); }
    } else if (open === 's_beads') beadsPress(S, key);
    else if (open === 's_shells') shellsPress(S, key);
    else if (key === 'z' && S.end > 0.8) { S = kiteNew(true); ui.shown = null; }
  }
  function blur() { if (S && S.held) S.held = {}; }
  function show(id) {
    var sc = NEU.kernel && NEU.kernel.scenes[id];
    if (sc) sc.open();
  }
  function openScene(id) {
    if (open === id) return;
    if (open) close(open, true);
    open = id; last = 0;
    var seed = (Date.now() & 0xffffff) || 1;
    S = id === 'rm_fair' ? { t: 0, sel: fairSel, kind: 'fair' } : id === 's_beads' ? beadsNew(true) : id === 's_shells' ? shellsNew(true, seed) : kiteNew(true);
    NEU.activeMinigame = id;
    mount(id);
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', onKey, true);
    addEventListener('blur', blur);
    if (NEU.kernel.current() !== id) NEU.kernel.push(id);
  }
  function close(id, quiet?) {
    if (open !== id) return;
    var back = fromFair && id !== 'rm_fair' && !quiet;
    open = null; S = null; fromFair = false;
    removeEventListener('keydown', onKey, true);
    removeEventListener('keyup', onKey, true);
    removeEventListener('blur', blur);
    removeEventListener('resize', fit);
    if (NEU.gfx) NEU.gfx.release(id);
    if (NEU.activeMinigame === id) NEU.activeMinigame = null;
    if (ui && ui.box.parentNode) ui.box.parentNode.removeChild(ui.box);
    ui = null;
    if (NEU.kernel && NEU.kernel.current() === id) NEU.kernel.pop();
    if (back) show('rm_fair');
  }
  function register(id) {
    NEU.kernel.register(id, {
      fixed: true,
      open: function () { openScene(id); },
      close: function () { close(id); },
      running: function () { return open === id; },
      step: step,
      render: render,
      snapshot: function () { return NEU.gfx && NEU.gfx.mounted === id ? NEU.gfx.snapshot() : (ui ? ui.cv : null); }
    });
  }
  if (NEU.kernel) ['rm_fair', 's_beads', 's_shells', 's_wind'].forEach(register);

  /* ══ proof: the same step functions, played by a script ═══════════ */
  function proveBeads() {
    var s = beadsNew(false), presses = 0, guard = 0, i;
    /* the hole is deducible: every finished row mirrors, so the last one does too */
    for (i = 0; i < SONGS.length; i++) if (SONGS[i].notes.join() !== SONGS[i].notes.slice().reverse().join()) return 'row ' + i + ' not mirrored';
    var third = SONGS[2];
    if (third.notes.length - 1 - third.hole === third.hole) return 'hole is its own mirror';
    beadsPress(s, 'wasd'.charAt((SONGS[0].notes[0] + 1) % 4));
    if (s.got.length !== 0 || s.wrong !== 1) return 'wrong bead did not slip off';
    while (!s.done && guard++ < 6000) {
      if (s.next <= 0 && guard % 20 === 0) { var n = SONGS[s.row].notes; beadsPress(s, 'wasd'.charAt(n[s.got.length])); presses++; }
      beadsStep(s, DT);
    }
    return s.done && presses === 15 ? '' : 'beads stuck (' + presses + ')';
  }
  function proveShells(seed) {
    var s = shellsNew(false, seed), guard = 0, caught = false;
    while (!s.done && guard++ < 9000) {
      if (s.phase === 'pick') {
        /* follow the pea from the deal through every swap, as a watcher would */
        var pos = s.start, hnd = -1;
        s.list.forEach(function (m) { if (m.steal != null) { hnd = m.steal; pos = m.at === pos ? -1 : -9; } else if (!m.feint && pos >= 0) pos = pos === m.a ? m.b : pos === m.b ? m.a : pos; });
        if (pos !== s.pea) return 'pea lost';
        if (pos >= 0) { s.sel = pos; shellsPress(s, 'z'); }
        else { shellsPress(s, 'w'); s.sel = hnd; shellsPress(s, 'z'); caught = true; }
      }
      shellsStep(s, DT);
    }
    return s.done && caught && s.wrong === 0 ? '' : 'shells stuck';
  }
  /* a greedy pilot: nearest live moth, pays out when the string strains */
  function flyKite(pilot) {
    var s = kiteNew(false), guard = 0, i, m, p, best, bd, tx, ty, ta, tl;
    while (!s.done && guard++ < 4000) {
      s.held = {};
      if (pilot) {
        best = null; bd = 1e9;
        for (i = 0; i < MOTHS.length; i++) {
          m = MOTHS[i];
          if (s.got[i] || s.t < m[0] - 0.5 || s.t > m[0] + m[3] || (m[1] > 225)) continue;
          p = mothPos(m, s.t); var d = Math.hypot(p[0] - s.x, p[1] - s.y) - (m[4] ? 60 : 0);
          if (d < bd) { bd = d; best = p; }
        }
        tx = best ? best[0] : AX; ty = best ? best[1] : 70;
        ta = Math.atan2((tx - AX) / 1.35, AY - ty); tl = Math.max(LMIN, Math.min(LMAX - 8, Math.hypot((tx - AX) / 1.35, AY - ty)));
        var err = ta - s.a - s.va * 0.3;
        if (err > 0.04) s.held.d = true; else if (err < -0.04) s.held.a = true;
        if (s.ten > 0.7) s.held.w = true;
        else if (tl > s.L + 3) s.held.w = true;
        else if (tl < s.L - 3 && !s.gust) s.held.s = true;
      }
      kiteStep(s, DT);
    }
    return s;
  }
  function proof() {
    var t0 = performance.now(), why = proveBeads(), i;
    for (i = 1; i <= 25 && !why; i++) why = proveShells(i * 977);
    var flown = flyKite(true), idle = flyKite(false);
    if (!why && flown.count < 8) why = 'pilot caught only ' + flown.count;
    if (!why && idle.count >= 8) why = 'doing nothing wins the kite (' + idle.count + ')';
    var note = why || 'beads 15 beads, 3 rows mirrored; shells 25 deals solvable by watching; kite pilot ' + flown.count + ' moths (' + flown.snaps + ' breaks), idle ' + idle.count + ' (' + idle.snaps + ' breaks); ' + Math.round(performance.now() - t0) + ' ms';
    return { ok: !why, note: note };
  }

  NEU.remakes.fair = {
    title: 'the village fair',
    start: function () {
      if (NEU.save) { NEU.save.flag('s_beads', 0); NEU.save.flag('s_shells', 0); NEU.save.flag('s_wind', 0); }
      if (open) close(open, true);
      fairSel = 0;
      show('rm_fair');
    },
    proof: proof,
    state: function () {
      if (!S) return { game: null };
      var o: any = { game: open, t: Math.round(S.t * 100) / 100, done: S.done, flags: [flagged('s_beads'), flagged('s_shells'), flagged('s_wind')] };
      if (open === 's_beads') { o.row = S.row; o.got = S.got.slice(); o.song = SONGS[S.row].notes; o.wrong = S.wrong; o.busy = S.next > 0; o.hum = !!S.hum; }
      if (open === 's_shells') { o.round = S.round; o.phase = S.phase; o.pea = S.pea; o.hand = S.hand; o.sel = S.sel; o.hands = S.hands; o.wrong = S.wrong; }
      if (open === 's_wind') {
        o.x = Math.round(S.x); o.y = Math.round(S.y); o.a = S.a; o.va = S.va; o.L = S.L; o.ten = S.ten; o.gust = S.gust; o.count = S.count; o.snaps = S.snaps;
        o.moths = MOTHS.filter(function (m, i) { return !S.got[i] && S.t >= m[0] - 0.5 && S.t <= m[0] + m[3]; }).map(function (m) { var p = mothPos(m, S.t); return [p[0], p[1], m[4]]; });
      }
      return o;
    }
  };
})();
