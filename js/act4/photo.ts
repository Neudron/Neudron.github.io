/* photo.js — the photograph from the desk compartment.
   Kernel scene "photo". Five places, one crossed out in red.
   The cross is rolled once per save and stays put; z/e enlarges it. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var W = 320, H = 180, RED = '#B01018', RED_HI = '#E04A4A';
  var PLACES = [
    { id: 'woods', name: 'the woods', col: '#1E4A2A' },
    { id: 'city', name: 'the city', col: '#34425E' },
    { id: 'castle', name: 'the castle', col: '#5A4A58' },
    { id: 'savanna', name: 'the savanna village', col: '#713921' },
    { id: 'house', name: 'the mechanical house', col: '#566470' }
  ];
  var SHUT = ['the desk is shut.', 'the seam does not move.'];
  var HINTS = [
    'the seam gives. a photograph was shut inside.',
    'woods, a city, a castle, a savanna village, a mechanical house.',
    'one of them is crossed out. the red is the same red as the cracks.',
    'the painter left red in the grain. the figure kept a fire.',
    'dad kept the door. none of them say who crossed the name out.'
  ];
  var overlay, canvas, ctx, mark, footer, closeK, front, live = false, reduced = false;
  var crossed = 0, drift = 0, look = 0, tick = 0, big = false, crossRolled = false;

  function motion() {
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function panels() {
    var out = [], i, p, tilts = [-1, 1, 0, -1, 1];
    for (i = 0; i < PLACES.length; i++) {
      p = PLACES[i];
      out.push({ id: p.id, name: p.name, col: p.col, x: 4 + i * 63, y: 52 + tilts[i] * 2, w: 60, h: 76 });
    }
    return out;
  }
  function names() {
    var out = [], i;
    for (i = 0; i < PLACES.length; i++) out.push(PLACES[i].name);
    return out;
  }
  function offsets() {
    var d = reduced ? 0 : drift;
    return { far: Math.round(d * 0.25 + look * 0.25), near: Math.round(d + look) };
  }
  function state() {
    var off = offsets();
    return {
      open: live, places: names(), panels: panels(), crossed: PLACES[crossed].name, big: big,
      lines: HINTS.slice(), drift: reduced ? 0 : drift, far: off.far, near: off.near,
      sky: '#1A2840', ground: '#3A2E24', red: RED
    };
  }
  function showMark() {
    var name = PLACES[crossed].name;
    if (overlay) overlay.setAttribute('data-crossed', name);
    if (mark) mark.textContent = name;
  }
  function stableCross() {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('photo_cross') : undefined;
    if (typeof v === 'number' && v >= 0 && v < PLACES.length) crossed = v | 0;
    else if (!crossRolled) {
      crossed = (Math.random() * PLACES.length) | 0;
      if (NEU.save && NEU.save.flag) NEU.save.flag('photo_cross', crossed);
    }
    crossRolled = true;
    showMark();
  }
  function rr(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function bake(w, h, fn) {
    var cv, g;
    try {
      cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      g = cv.getContext('2d');
      if (!g) return null;
      g.imageSmoothingEnabled = false;
      fn(g);
      return cv;
    } catch (e) { return null; }
  }
/*A*/
  /* ── painter: a small px buffer, so shapes can be relit in whole colour steps before they reach a canvas ── */
  var toneMemo = {};
  function tone(c, n) {
    var k = c + n, hit = toneMemo[k], v, i, a, m;
    if (hit) return hit;
    v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    m = n < 0 ? [0.76, 0.74, 0.86] : [1.14, 1.09, 1];
    for (a = Math.abs(n); a > 0; a--) for (i = 0; i < 3; i++) v[i] = Math.min(255, v[i] * m[i]);
    hit = '#';
    for (i = 0; i < 3; i++) hit += ('0' + Math.round(v[i]).toString(16)).slice(-2);
    return (toneMemo[k] = hit);
  }
  function pad(w, h) {
    var b = new Array(w * h), R: any = {
      w: w, h: h,
      px: function (x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < w && y < h) b[y * w + x] = c; },
      at: function (x, y) { return x >= 0 && y >= 0 && x < w && y < h ? b[(y | 0) * w + (x | 0)] : undefined; },
      box: function (x, y, bw, bh, c) { for (var j = 0; j < bh; j++) for (var i = 0; i < bw; i++) R.px(x + i, y + j, c); },
      line: function (x0, y0, x1, y1, c, t) {
        var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), i;
        t = t || 1;
        for (i = 0; i <= n; i++) R.box(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t, t, c);
      },
      poly: function (p, c) {
        var y, i, j, xs, x, lo = 1e9, hi = -1e9, n = p.length;
        for (i = 1; i < n; i += 2) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
        for (y = Math.floor(lo); y <= hi; y++) {
          xs = [];
          for (i = 0, j = n - 2; i < n; j = i, i += 2) {
            if ((p[i + 1] > y + 0.5) !== (p[j + 1] > y + 0.5)) xs.push(p[i] + (y + 0.5 - p[i + 1]) * (p[j] - p[i]) / (p[j + 1] - p[i + 1]));
          }
          xs.sort(function (a, q) { return a - q; });
          for (i = 0; i + 1 < xs.length; i += 2) for (x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) R.px(x, y, c);
        }
      },
      disc: function (cx, cy, rx, ry, c) {
        for (var y = -Math.ceil(ry); y <= ry; y++) for (var x = -Math.ceil(rx); x <= rx; x++) if (x * x / (rx * rx) + y * y / (ry * ry) <= 1.02) R.px(cx + x, cy + y, c);
      },
      rows: function (x, y, a, pal, flip) {
        for (var j = 0; j < a.length; j++) for (var i = 0; i < a[j].length; i++) {
          var c = pal[a[j].charAt(flip ? a[j].length - 1 - i : i)];
          if (c) R.px(x + i, y + j, c);
        }
      },
      light: function (x, y, bw, bh, fn) {
        for (var j = y; j < y + bh; j++) for (var i = x; i < x + bw; i++) {
          var c = R.at(i, j), n = c ? fn(i, j) : 0;
          if (n) R.px(i, j, tone(c, n));
        }
      },
      out: function (g, ox, oy) {
        for (var y = 0; y < h; y++) for (var x = 0; x < w;) {
          var c = b[y * w + x], s = x;
          while (x < w && b[y * w + x] === c) x++;
          if (c) rr(g, ox + s, oy + y, x - s, 1, c);
        }
      }
    };
    return R;
  }
  function hexRows(R, list) { list.forEach(function (a) { R.box(a[0], a[1], a[2], a[3], a[4]); }); }

  /* The room round the board shares the board's px, so one lamp can light both. */
  var LAMP = { x: 0, y: 0 }, room = { k: 1, w: 0, h: 0, bx: 0, by: 0, desk: 0 };
  /* the shade throws its light right and down: a hard-edged cone, dimmer in rings, dark behind the enamel */
  function lampStep(x, y) {
    var dx = x - LAMP.x - 4, dy = y - LAMP.y - 10, d = Math.sqrt(dx * dx * 0.7 + dy * dy), c = (dx * 0.62 + dy * 0.78) / (Math.sqrt(dx * dx + dy * dy) || 1);
    if (c < -0.12) return d < 34 ? -1 : -2;
    if (c < 0.12) return d < 120 ? 0 : -1;
    return d < 46 ? 2 : d < 122 ? 1 : d < 214 ? 0 : d < 282 ? -1 : -2;
  }
  function fitScale() {
    if (!canvas || !overlay) return;
    var vw = window.innerWidth || 320, vh = window.innerHeight || 180;
    var k = Math.max(1, Math.floor(Math.min(vw / 400, vh / 225)));
    var w = Math.ceil(vw / k), h = Math.ceil(vh / k), bx = (w - W) >> 1, by, url, cv;
    by = Math.max(2, Math.round((h - 225) * 0.2) + 5);
    if (room.k !== k || room.w !== w || room.h !== h) {
      room = { k: k, w: w, h: h, bx: bx, by: by, desk: by + H + Math.max(5, Math.round((h - 225) * 0.18) + 4) };
      LAMP.x = Math.max(19, bx - 21); LAMP.y = by + 34;
      if (NEU.gfx) NEU.gfx.release('photo');
      cv = bake(w, h, roomLayer);
      url = '';
      try { url = cv && cv.toDataURL ? cv.toDataURL('image/png') || '' : ''; } catch (e) { url = ''; }
      overlay.style.backgroundImage = url ? 'url("' + url + '")' : 'none';
      overlay.style.backgroundSize = (w * k) + 'px ' + (h * k) + 'px';
    }
    canvas.style.cssText = 'position:absolute;left:' + bx * k + 'px;top:' + by * k + 'px;width:' + W * k + 'px;height:' + H * k + 'px;';
    if (front) {
      front.width = w; front.height = h;
      front.style.cssText = 'position:absolute;left:0;top:0;width:' + w * k + 'px;height:' + h * k + 'px;aspect-ratio:auto;pointer-events:none;';
    }
    if (footer) {
      footer.style.cssText = 'position:absolute;box-sizing:border-box;left:' + (bx + 60) * k + 'px;bottom:' + 3 * k + 'px;width:' + 200 * k + 'px;' +
        'display:flex;align-items:center;justify-content:space-between;gap:24px;padding:' + 2 * k + 'px ' + 6 * k + 'px;min-height:' + 14 * k + 'px;' +
        'background:#150F26;color:#F7EBF9;border:' + k + 'px solid #C08A4A;border-top-color:#EBC27A;border-bottom-color:#7A4A34;' +
        'box-shadow:0 0 0 ' + k + 'px #1A0E1C, 0 ' + 2 * k + 'px 0 ' + k + 'px #1A0E1C, inset 0 ' + k + 'px 0 #0A0714;' +
        'font:400 16px/1.25 "Pixelify Sans", sans-serif;';
    }
  }

  /* ── the wall, the desk, the lamp ── */
  var DAMASK = [
    '.......a.......', '......aba......', '......aba......', '..a..aabaa..a..', '.aba..aba..aba.', '.abba.aba.abba.',
    '..abbaabaabba..', '...abbbbbbba...', '....aabbbaa....', '..aa.aabaa.aa..', '.abba.aba.abba.', 'abaaba.a.abaaba',
    'aba.abaaaba.aba', '.aa..abbba..aa.', '......aba......', '.....aabaa.....', '....abaaaba....', '....aa.a.aa....'];
  function wall(R, w, h) {
    var x, y, n, row;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      n = ((x + 9) % 48 + 48) % 48;
      R.px(x, y, n < 2 ? '#4A3A6C' : n === 2 ? '#2A1F44' : n < 24 ? '#3A2D58' : n === 24 ? '#46376A' : '#352850');
    }
    for (row = 0, y = -8; y < h; y += 26, row++) for (x = -9 + (row % 2 ? 24 : 0) - 24 + 4; x < w; x += 48) {
      R.rows(x + 1, y + 1, DAMASK, { a: '#2A1F44', b: '#2A1F44' });
      R.rows(x, y, DAMASK, { a: '#4B3B6E', b: '#5D4A80' });
    }
    /* one seam lifted by damp, one stain, a nail hole */
    R.line(w - 27, 0, w - 25, 38, '#241A3A'); R.line(w - 26, 0, w - 24, 38, '#5D4A80');
  }
  function mug(R, x, y) {
    R.rows(x, y, ['..kkkkkkkk...', '.kwWWWWWWdk..', 'kwbbbbbbbbdk.', 'kWwwwwwwwdDkk', 'kWWccWWcdDkdk', 'kWcCCccCcDk.k', 'kWcCCCCCcDk.k',
      'kWWcCCCcdDkdk', 'kWWWcCcddDkk.', 'kWWWWcdddDk..', '.kWWWdddDk...', '..kkkkkkk....'],
    { k: '#1A0F1E', w: '#F0DDE2', W: '#C9A9C0', d: '#8E6C98', D: '#5E4676', b: '#4A2430', c: '#7A3C74', C: '#B8569C' });
  }
  function books(R, x, y) {
    var B = [[2, 26, '#7A2E4E', '#A84A62', '#4C1C3C'], [0, 30, '#2F5A6A', '#4F8A92', '#1E3850'], [3, 25, '#7C5A2E', '#B08A48', '#50362A']], i, b, by;
    for (i = 0; i < 3; i++) {
      b = B[i]; by = y + i * 6;
      R.box(x + b[0], by, b[1], 6, '#1A0F1E');
      R.box(x + b[0], by, b[1] - 1, 5, b[2]); R.box(x + b[0], by, b[1] - 1, 1, b[3]); R.box(x + b[0], by + 4, b[1] - 1, 1, b[4]);
      R.box(x + b[0] + 4, by + 1, 2, 3, b[3]); R.box(x + b[0] + b[1] - 8, by + 1, 2, 3, b[3]);
      R.box(x + b[0] + b[1] - 2, by + 1, 2, 3, '#D8C4A8');
    }
  }
  /* an enamel desk lamp leaning in from the left; its open mouth is the only bright thing in the room */
  function lamp(R) {
    var x = LAMP.x, y = LAMP.y, f = room.desk + 6, ex = Math.max(4, x - 24), ey = y + 74, K = '#1A0F1E';
    R.box(x - 17, f - 1, 27, 6, K); R.box(x - 15, f - 3, 23, 3, K);
    R.box(x - 16, f, 25, 3, '#7A2A5C'); R.box(x - 14, f - 2, 21, 2, '#A83E74'); R.box(x - 10, f - 2, 10, 1, '#E07A98'); R.box(x - 16, f + 3, 25, 1, '#4A1A44');
    [[x - 6, f - 3, ex, ey], [ex, ey, x - 8, y - 12]].forEach(function (a) {
      R.line(a[0], a[1], a[2], a[3], K, 5); R.line(a[0] + 1, a[1], a[2] + 1, a[3], '#8E5640', 3); R.line(a[0] + 1, a[1], a[2] + 1, a[3], '#C08A4A', 2); R.line(a[0] + 1, a[1], a[2] + 1, a[3], '#F0CC84', 1);
    });
    R.line(x - 1, f - 4, ex + 5, ey + 4, '#6A5A7C'); R.line(ex + 5, ey - 4, x - 6, y + 20, '#6A5A7C');
    R.disc(ex + 2, ey + 1, 4.4, 4.4, K); R.disc(ex + 2, ey + 1, 3.2, 3.2, '#C08A4A'); R.disc(ex + 2, ey + 1, 1.2, 1.2, '#5E3438'); R.box(ex, ey - 1, 2, 1, '#FFE3A0');
    R.poly([x - 11, y - 16, x - 3, y - 22, x + 6, y - 15, x + 19, y + 3, x - 8, y + 18, x - 13, y - 4], K);
    R.poly([x - 9, y - 15, x - 3, y - 20, x + 5, y - 14, x + 16, y + 2, x - 7, y + 15, x - 11, y - 4], '#8E2F66');
    R.poly([x - 3, y - 19, x + 5, y - 14, x + 16, y + 2, x + 8, y + 5, x, y - 9], '#B8467C');
    R.poly([x - 1, y - 18, x + 4, y - 14, x + 13, y - 1, x + 10, y, x + 1, y - 12], '#E8809C');
    R.poly([x - 11, y - 6, x - 7, y + 14, x - 3, y + 12, x - 7, y - 8], '#5E1F50');
    R.poly([x - 8, y + 17, x + 18, y + 3, x + 18, y + 7, x + 4, y + 17, x - 6, y + 21], '#FFC766');
    R.poly([x - 4, y + 16, x + 15, y + 6, x + 14, y + 9, x + 3, y + 16], '#FFF1B8');
  }
  function roomLayer(g) {
    var w = room.w, h = room.h, d = room.desk, R = pad(w, h), x, y, i, n, wd;
    wall(R, w, h);
    R.light(0, 0, w, h, function (x, y) { return lampStep(x, y); });
    /* the board stands off the wall: a hard contact shade away from the lamp */
    R.light(room.bx + 4, room.by + 5, W + 3, H + 2, function () { return -3; });
    /* desk top in planks, then its lit lip and the drawer front */
    R.box(0, d - 2, w, 2, '#1E1430');
    for (y = d; y < h; y++) {
      n = y - d;
      for (x = 0; x < w; x++) {
        i = n < 4 ? 0 : n < 9 ? 1 : 2;
        wd = hs((x + i * 37) >> 5, i, 9);
        R.px(x, y, n < 13 ? (wd < 0.4 ? '#6A4048' : wd < 0.75 ? '#744850' : '#5F3A46') : n < 15 ? '#A06A5C' : n === 15 ? '#2A1628' : '#4A2B3C');
      }
    }
    R.box(0, d + 4, w, 1, '#4E2E3C'); R.box(0, d + 9, w, 1, '#4E2E3C');
    for (i = 0; i < w / 14; i++) {
      x = (hs(i, 1, 3) * w) | 0; y = d + 1 + ((hs(i, 2, 3) * 11) | 0);
      if ((y - d) % 5 !== 4) R.box(x, y, 6 + ((hs(i, 3, 3) * 14) | 0), 1, '#835660');
    }
    R.box(0, h - 2, w, 2, '#2A1628');
    for (x = (w >> 1) - 260; x < w; x += 104) {
      R.box(x, d + 18, 1, h - d - 20, '#2A1628'); R.box(x + 1, d + 18, 1, h - d - 20, '#6A4450');
      R.box(x + 3, d + 18, 100, 1, '#5E3848');
    }
    R.light(0, d, w, h - d, function (x, y) {
      var q = Math.abs(x - LAMP.x - 34) * 0.55 + (y > d + 15 ? 78 : Math.abs(y - d - 5) * 3) + hs(x >> 3, y >> 1, 6) * 9;
      return q < 26 ? 2 : q < 62 ? 1 : q < 112 ? 0 : q < 158 ? -1 : -2;
    });
    R.light(LAMP.x - 14, d + 9, 36, 3, function () { return -2; });
    if (w - room.bx - W > 36) {
      x = w - ((w - room.bx - W) >> 1) - 14; y = room.by + 34;
      R.light(x + 3, y + 4, 30, 34, function () { return -2; });
      R.box(x, y, 30, 34, '#1A0F1E'); R.box(x + 1, y + 1, 28, 32, '#6A3A4C'); R.box(x + 1, y + 1, 28, 1, '#A8687A'); R.box(x + 1, y + 1, 1, 32, '#A8687A'); R.box(x + 4, y + 4, 22, 26, '#2A1628'); R.box(x + 5, y + 5, 20, 24, '#B8A8B0');
      R.rows(x + 6, y + 9, ['.kk...k..k...kk...', 'kwwkk..kk..kkwwk..', 'kwWWwk.kk.kwWWwk..', 'kWWooWkddkWooWWk..', '.kWooWkDDkWooWk...', '.kwWWwkddkwWWwk...', '..kkwwkDDkwwkk....', '...kwWkddkWwk.....', '..kwWokDDkoWwk....', '..kWWwk.k.kwWWk...', '...kkk.....kkk....'],
        { k: '#3A2440', w: '#E8D0DC', W: '#9A6A9C', o: '#E8B85A', d: '#6A4468', D: '#8E6488' });
      R.box(x + 10, y + 24, 10, 2, '#7E6A80');
      R.light(x, y, 30, 34, function () { return -1; });
    }
    books(R, w - 37, d - 13);
    R.light(w - 38, d - 13, 38, 18, function () { return -1; });
    mug(R, room.bx + W - 21, d - 4);
    R.light(room.bx + W - 21, d - 4, 14, 13, function () { return -1; });
    /* pencil and a brass pin that fell off the board */
    R.line(room.bx + 34, d + 8, room.bx + 62, d + 5, '#1A0F1E', 3); R.line(room.bx + 35, d + 8, room.bx + 61, d + 5, '#E8A84A', 1); R.line(room.bx + 35, d + 9, room.bx + 61, d + 6, '#A8623E', 1);
    R.box(room.bx + 61, d + 5, 3, 2, '#F3DCC0'); R.box(room.bx + 32, d + 8, 3, 2, '#D9788E');
    lamp(R);
    R.out(g, 0, 0);
  }
  /* quiet movers over the room: a moth round the lamp, steam off the mug */
  var frontStep = -1;
  function drawFront() {
    var g, n = reduced ? 3 : Math.floor(tick / 150), a, x, y, i, up;
    if (!front || n === frontStep || !(g = front.getContext && front.getContext('2d'))) return;
    frontStep = n;
    g.clearRect(0, 0, room.w, room.h);
    a = n * 0.21; up = n % 2;
    x = LAMP.x + 12 + Math.round(Math.cos(a) * 15); y = LAMP.y + 20 + Math.round(Math.sin(a * 2) * 9);
    rr(g, x, y, 1, 3, '#5E4676');
    rr(g, x - (up ? 3 : 2), y - (up ? 1 : 0), up ? 3 : 2, up ? 2 : 3, '#EBD9E6'); rr(g, x + 1, y - (up ? 1 : 0), up ? 3 : 2, up ? 2 : 3, '#C9A9C0');
    for (i = 0; i < 4; i++) {
      a = (n >> 1) + i;
      rr(g, room.bx + W - 16 + [0, 1, 2, 2, 1, 0][a % 6], room.desk - 7 - i * 3, i > 2 ? 1 : 2, 3, i < 2 ? '#8E7AA8' : '#6A5688');
    }
  }
/*Z*/
  function makePointerSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'display:inline-flex;align-items:center;flex:none;line-height:0;';
    if (!document.createElementNS) return wrap;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('style', 'display:block;image-rendering:pixelated;');
    var rects = [
      [1, 1, 2, 2, '#B892FF'], [5, 1, 2, 2, '#B892FF'],
      [0, 2, 8, 2, '#B892FF'], [1, 4, 6, 1, '#B892FF'],
      [2, 5, 4, 1, '#6A6AD4'], [3, 6, 2, 1, '#6A6AD4'],
      [1, 2, 1, 1, '#F7EBF9']
    ];
    for (var i = 0; i < rects.length; i++) {
      var rc = document.createElementNS(ns, 'rect');
      rc.setAttribute('x', String(rects[i][0]));
      rc.setAttribute('y', String(rects[i][1]));
      rc.setAttribute('width', String(rects[i][2]));
      rc.setAttribute('height', String(rects[i][3]));
      rc.setAttribute('fill', String(rects[i][4]));
      svg.appendChild(rc);
    }
    wrap.appendChild(svg);
    return wrap;
  }
/*B*/
  function styleShell() {
    if (overlay) {
      overlay.style.backgroundColor = '#1E1430';
      overlay.style.backgroundRepeat = 'no-repeat';
      overlay.style.imageRendering = 'pixelated';
    }
    if (mark) mark.style.cssText = 'margin:0;padding:0;color:#CDB2FF;font:400 16px/1.25 "Pixelify Sans", sans-serif;';
    if (closeK) closeK.style.cssText = 'margin:0;margin-left:auto;padding:0;color:#F7EBF9;font:400 16px/1.25 "Pixelify Sans", sans-serif;';
  }

  /* ── felt-pen lettering: [first row, rows...] on a 10-row line, drawn 2 px wide ── */
  var PEN = {
    a: [3, '.##.', '...#', '.###', '#..#', '.###'], c: [3, '.###', '#...', '#...', '#...', '.###'],
    d: [0, '...#', '...#', '...#', '.###', '#..#', '#..#', '#..#', '.###'], e: [3, '.##.', '#..#', '####', '#...', '.###'],
    g: [3, '.###', '#..#', '#..#', '#..#', '.###', '...#', '.##.'], h: [0, '#...', '#...', '#...', '###.', '#..#', '#..#', '#..#', '#..#'],
    i: [1, '#', '.', '#', '#', '#', '#', '#'], l: [0, '#', '#', '#', '#', '#', '#', '#', '#'],
    o: [3, '.##.', '#..#', '#..#', '#..#', '.##.'], s: [3, '.###', '#...', '.##.', '...#', '###.'],
    t: [1, '.#.', '.#.', '###', '.#.', '.#.', '.#.', '.##'], u: [3, '#..#', '#..#', '#..#', '#..#', '.###'],
    v: [3, '#..#', '#..#', '#..#', '.##.', '.##.'], w: [3, '#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
    y: [3, '#..#', '#..#', '#..#', '#..#', '.###', '...#', '.##.'],
    P: [0, '####.', '#...#', '#...#', '#...#', '####.', '#....', '#....', '#....', '#....'], L: [0, '#...', '#...', '#...', '#...', '#...', '#...', '#...', '#...', '####'],
    A: [0, '..#..', '..#..', '.#.#.', '.#.#.', '.#.#.', '#####', '#...#', '#...#', '#...#'], C: [0, '.###.', '#...#', '#....', '#....', '#....', '#....', '#....', '#...#', '.###.'],
    E: [0, '####', '#...', '#...', '#...', '###.', '#...', '#...', '#...', '####'], S: [0, '.###.', '#...#', '#....', '#....', '.###.', '....#', '....#', '#...#', '.###.']
  };
  function pen(R, str, x, y, c, gap) {
    var i, j, a, q;
    for (i = 0; i < str.length; i++) {
      a = PEN[str.charAt(i)];
      for (j = 1; j < a.length; j++) for (q = 0; q < a[j].length; q++) if (a[j].charAt(q) === '#') R.box(x + q, y + a[0] + j - 1, 2, 1, c);
      x += a[1].length + 1 + (gap || 2) - 1 + 0;
    }
    return x;
  }

  /* ── the cork, its frame and everything pinned to it for good ── */
  var FLECK = [['.##.', '####', '.##.'], ['##..', '.###'], ['###', '##.'], ['.####', '##...'], ['##', '##', '.#'], ['...##', '#####', '.##..'], ['##.', '.##']];
  function scrap(R, x, y, w, h, c) {
    R.light(x + 2, y + 2, w, h, function () { return -2; });
    R.box(x, y, w, h, c); R.box(x, y, w, 1, tone(c, 1)); R.box(x, y, 1, h, tone(c, 1)); R.box(x, y + h - 1, w, 1, tone(c, -1)); R.box(x + w - 1, y, 1, h, tone(c, -1));
  }
  function tack(R, x, y, c) {
    R.light(x + 1, y + 3, 5, 3, function () { return -2; });
    R.rows(x - 1, y - 1, ['.kkkk.', 'kwLcck', 'kLcccd', 'kcccdd', 'kccddk', '.kkkk.'], { k: tone(c, -4), w: tone(c, 4), L: tone(c, 2), c: c, d: tone(c, -2) });
  }
  function tape(R, x, y, w, h) {
    R.box(x, y, w, h, '#CDB78E'); R.box(x, y, w, 1, '#E6D5AE'); R.box(x, y + h - 1, w, 1, '#A88E68');
    for (var j = 0; j < h; j += 2) { R.px(x, y + j, '#A88E68'); R.px(x + w - 1, y + j, '#A88E68'); }
  }
  function frameWood(R) {
    var i, x, y;
    R.box(0, 0, W, 7, '#6A3A3C'); R.box(0, H - 7, W, 7, '#6A3A3C'); R.box(0, 0, 7, H, '#6A3A3C'); R.box(W - 7, 0, 7, H, '#6A3A3C');
    for (i = 0; i < 34; i++) {
      x = 8 + ((hs(i, 7, 1) * 290) | 0); y = hs(i, 8, 1) < 0.5 ? 2 : H - 5;
      R.box(x, y + (i % 3), 7 + (i % 5) * 3, 1, i % 4 ? '#5A2F36' : '#7E4A44');
      if (i < 18) R.box((i % 2 ? 2 : W - 5) + i % 3, 10 + i * 9, 1, 6, i % 3 ? '#5A2F36' : '#7E4A44');
    }
    R.box(0, 0, W, 1, '#A8685A'); R.box(0, 0, 1, H, '#A8685A'); R.box(1, 1, W - 2, 1, '#855048');
    R.box(0, H - 1, W, 1, '#2C1426'); R.box(W - 1, 0, 1, H, '#2C1426');
    R.box(6, 6, W - 12, 1, '#3A1C2A'); R.box(6, 6, 1, H - 12, '#3A1C2A'); R.box(6, H - 7, W - 12, 1, '#8E5A4C'); R.box(W - 7, 6, 1, H - 12, '#8E5A4C');
    for (i = 1; i < 6; i++) { R.px(i, i, '#3A1C2A'); R.px(W - 1 - i, i, '#3A1C2A'); R.px(i, H - 1 - i, '#3A1C2A'); R.px(W - 1 - i, H - 1 - i, '#3A1C2A'); }
    R.box(7, 7, W - 14, 3, '#5E3C34'); R.box(7, 7, 3, H - 14, '#5E3C34');
  }
  function cork(R) {
    var x, y, i, q, c, a;
    R.box(0, 0, W, H, '#94673F');
    /* big soft patches first, then flecks gathered round seeded centres with calm cork between them */
    for (i = 0; i < 26; i++) {
      x = hs(i, 3, 2) * W; y = hs(i, 4, 2) * H;
      for (q = 0; q < 5; q++) R.disc((x + hs(i, q, 3) * 26) | 0, (y + hs(i, q, 4) * 12) | 0, 6 + hs(i, q, 5) * 9, 3 + hs(i, q, 6) * 4, i % 2 ? '#8B5F3A' : '#9C6F46');
    }
    for (i = 0; i < 46; i++) {
      x = 6 + hs(i, 11, 2) * (W - 14); y = 8 + hs(i, 12, 2) * (H - 18);
      for (q = 0; q < 9; q++) {
        a = FLECK[(hs(i, q, 13) * FLECK.length) | 0];
        c = ['#734A32', '#734A32', '#B08052', '#643E2E', '#C09060'][(hs(i, q, 14) * 5) | 0];
        R.rows((x + (hs(i, q, 15) - 0.5) * 30) | 0, (y + (hs(i, q, 16) - 0.5) * 16) | 0, a, { '#': c }, q % 2);
      }
    }
    for (i = 0; i < 14; i++) { x = 14 + ((hs(i, 21, 2) * 290) | 0); y = 14 + ((hs(i, 22, 2) * 150) | 0); R.box(x, y, 2, 2, '#4E2E2A'); R.box(x, y + 2, 2, 1, '#B08052'); }
  }
  function ticket(R, x, y, c, flip) {
    scrap(R, x, y, 34, 15, c);
    for (var i = 1; i < 14; i += 3) { R.px(x, y + i, '#734A32'); R.px(x + 33, y + i, '#734A32'); R.px(x + (flip ? 10 : 23), y + i, tone(c, -2)); R.px(x + (flip ? 10 : 23), y + i + 1, tone(c, -2)); }
    var m = x + (flip ? 13 : 3), s = x + (flip ? 3 : 26);
    R.box(m, y + 3, 17, 2, tone(c, -4)); R.box(m, y + 7, 12, 1, tone(c, -2)); R.box(m, y + 9, 15, 1, tone(c, -2)); R.box(m, y + 11, 8, 1, tone(c, -2));
    for (i = 0; i < 9; i++) if (i !== 3 && i !== 6) R.box(s, y + 3 + i, 5, 1, i % 2 ? tone(c, -3) : tone(c, -4));
  }
  function flower(R, x, y) {
    scrap(R, x, y, 27, 38, '#D9C9B4');
    R.box(x + 2, y + 2, 23, 34, '#CDB9A6');
    R.line(x + 13, y + 14, x + 12, y + 33, '#4C5A40'); R.line(x + 14, y + 16, x + 13, y + 33, '#74805A');
    R.poly([x + 13, y + 27, x + 6, y + 20, x + 5, y + 24, x + 9, y + 28], '#5E6E4C'); R.line(x + 6, y + 21, x + 11, y + 27, '#8C986A');
    R.poly([x + 13, y + 30, x + 20, y + 22, x + 22, y + 25, x + 17, y + 30], '#4C5A40'); R.line(x + 21, y + 23, x + 15, y + 30, '#74805A');
    R.rows(x + 5, y + 4, ['....pp.pp.....', '..pPPPpPPPpp..', '.pPPpPPPpPPPp.', 'pPPPdpPPpdPPPp', '.pPPdddpddPPp.', 'ppPPpdyydpPPpp', 'pPPPddyyddPPPp',
      '.pPPPpddpPPPp.', '..ppPPpPPPpp..', '....pPPpPp....', '.....pp.p.....'], { p: '#7A3C74', P: '#B0629A', d: '#5A2A5E', y: '#E8B85A' });
    tape(R, x + 8, y + 28, 12, 4); tape(R, x + 9, y - 3, 11, 5);
  }
  /* a page torn from somewhere, with a moon and a door on it */
  function sketch(R, x, y) {
    scrap(R, x, y, 41, 31, '#E3D5BC');
    for (var i = 0; i < 41; i += 3) R.box(x + i, y + 30, 1 + (i % 2), 1, '#734A32');
    var I = '#4A3A5E';
    R.line(x + 5, y + 25, x + 36, y + 25, I);
    R.box(x + 9, y + 11, 1, 14, I); R.box(x + 18, y + 11, 1, 14, I); R.box(x + 10, y + 10, 8, 1, I); R.px(x + 16, y + 18, I); R.px(x + 16, y + 19, I);
    R.rows(x + 26, y + 5, ['..###', '.##..', '##...', '##...', '##...', '.##.#', '..###'], { '#': I });
    R.line(x + 22, y + 24, x + 26, y + 17, '#8A7A94'); R.line(x + 26, y + 17, x + 31, y + 24, '#8A7A94'); R.line(x + 29, y + 21, x + 32, y + 18, '#8A7A94'); R.line(x + 32, y + 18, x + 36, y + 24, '#8A7A94');
    for (i = 0; i < 4; i++) R.box(x + 11 + i * 2, y + 26 + i % 2, 2, 1, '#8A7A94');
  }
  function clipping(R, x, y) {
    scrap(R, x, y, 58, 25, '#CFC5B4');
    R.box(x + 3, y + 3, 34, 3, '#3C3248'); R.box(x + 40, y + 3, 15, 3, '#3C3248');
    for (var i = 0; i < 6; i++) { R.box(x + 3, y + 9 + i * 2, [16, 14, 16, 12, 16, 9][i], 1, '#8E8290'); R.box(x + 41, y + 9 + i * 2, [14, 12, 14, 13, 10, 14][i], 1, '#8E8290'); }
    R.box(x + 21, y + 8, 18, 14, '#5A5068'); R.poly([x + 22, y + 21, x + 27, y + 13, x + 30, y + 17, x + 33, y + 11, x + 38, y + 21], '#8E8290'); R.box(x + 33, y + 9, 3, 2, '#CFC5B4');
  }
  function boardLayer(g) {
    var R = pad(W, H);
    cork(R); frameWood(R);
    clipping(R, 236, 12); tack(R, 263, 10, '#4FA0B4');
    /* the title is written on masking tape */
    R.light(122, 13, 82, 20, function () { return -2; });
    R.box(119, 11, 82, 19, '#E3D3AC'); R.box(119, 11, 82, 1, '#F4E9C8'); R.box(119, 29, 82, 1, '#B89C74');
    for (var j = 11; j < 30; j += 2) { R.px(119, j, '#94673F'); R.px(200, j, '#94673F'); }
    R.box(128, 12, 1, 17, '#D2BF96'); R.box(171, 12, 2, 17, '#EEDFBA'); R.box(190, 12, 1, 17, '#D2BF96');
    if (!(NEU.glyph && NEU.glyph.compact())) { pen(R, 'PLACES', 138, 15, '#2E2440', 2); R.line(137, 26, 180, 25, '#7A3C74'); }
    flower(R, 122, 134); ticket(R, 158, 138, '#C98A6A', 0); ticket(R, 166, 152, '#8FA6B0', 1); tack(R, 178, 136, '#C89AE8');
    sketch(R, 211, 136); tape(R, 224, 133, 14, 5);
    scrap(R, 262, 140, 23, 25, '#D98FA8'); R.poly([285, 165, 285, 158, 278, 165], '#A85C86');
    R.rows(267, 146, ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], { '#': '#7A3058' }); R.box(266, 156, 12, 1, '#A85C86'); R.box(266, 159, 8, 1, '#A85C86');
    tack(R, 272, 138, '#E8B85A');
    R.rows(293, 137, ['..kkk...', '.kyYyk..', 'kyk.kyk.', 'kYk.kYk.', 'kyykyyk.', '.kyyyk..', '..kYk...', '..kyk...', '..kYk...', '..kyk...', '..kYkk..', '..kyyYk.', '..kYkk..', '..kyyYk.', '..kkkk..'], { k: '#4A2A34', y: '#B8843E', Y: '#EBC27A' });
    tack(R, 294, 134, '#4FA0B4');
    R.light(0, 0, W, H, function (x, y) { return lampStep(x + room.bx, y + room.by); });
    R.out(g, 0, 0);
    if (NEU.glyph && NEU.glyph.compact()) { g.fillStyle = '#2A2A3A'; NEU.glyph.draw(g, 'camera', 152, 12); }
  }

  /* ── the five prints, 56x56 each ── */
  function fir(R, cx, base, h, hw, p, seed) {
    var n = Math.max(3, Math.round(h / 6)), y, x, u, t, half, c;
    R.box(cx - 1, base - 1, 2, 3, p[0]);
    for (y = 0; y < h; y++) {
      t = Math.floor(y * n / h); u = y * n / h - t;
      half = Math.max(0.6, hw * (t + 0.35 + 0.65 * u) / n) + (hs(y, seed, 1) < 0.35 ? 1 : 0);
      for (x = Math.ceil(-half); x <= half; x++) {
        c = u > 0.66 ? p[0] : (x < -half * 0.25 && u < 0.5) ? p[2] : p[1];
        if (x < -half + 1.2 && u > 0.2 && u < 0.7) c = p[3];
        R.px(cx + x, base - h + y, c);
      }
    }
  }
  function lantern(R, x, y, h) {
    R.box(x, y, 1, h, '#5A3A34'); R.box(x + 1, y, 1, h, '#2E1E2A'); R.box(x - 4, y, 5, 1, '#5A3A34');
    R.box(x - 5, y + 1, 4, 5, '#3A2430'); R.box(x - 4, y + 2, 2, 3, '#FFD36A'); R.px(x - 4, y + 3, '#FFF3C0');
  }
  function photoWoods(R) {
    var i, x, y;
    R.box(0, 0, 56, 56, '#1C2A4E'); R.box(0, 10, 56, 10, '#24385E'); R.box(0, 18, 56, 8, '#2E4C6C');
    R.disc(41, 8, 4.4, 4.4, '#D9E4EE'); R.disc(43, 7, 3.6, 3.6, '#1C2A4E'); R.px(10, 5, '#A8B8DC'); R.px(22, 3, '#A8B8DC'); R.px(30, 11, '#6E86B4');
    for (i = 0; i < 9; i++) fir(R, 2 + i * 7, 31, 13 + (hs(i, 1, 1) * 9 | 0), 5, ['#1C3452', '#24425E', '#2A4C66', '#345C74'], i);
    R.box(0, 29, 56, 27, '#1E4A4C');
    for (i = 0; i < 20; i++) R.box((hs(i, 2, 1) * 54) | 0, 31 + ((hs(i, 3, 1) * 22) | 0), 3 + i % 4, 1, i % 3 ? '#2C6058' : '#163A42');
    /* the path bends once between the lamps */
    R.poly([12, 56, 40, 56, 34, 48, 30, 43, 32, 38, 30, 33, 27, 30, 25, 30, 26, 34, 25, 38, 20, 43, 15, 49], '#7A5A4C');
    R.poly([12, 56, 18, 56, 20, 49, 24, 43, 27, 38, 27, 33, 26, 30, 25, 30, 26, 34, 25, 38, 20, 43, 15, 49], '#A67C58');
    R.poly([20, 56, 30, 56, 27, 49, 28, 44, 26, 44, 22, 49], '#D9A868'); R.poly([27, 41, 31, 41, 31, 36, 29, 33, 28, 36], '#C08E5E');
    R.box(24, 52, 4, 1, '#7A5A4C'); R.box(18, 47, 3, 1, '#7A5A4C'); R.box(28, 46, 2, 1, '#A67C58');
    fir(R, 7, 41, 33, 9, ['#12303C', '#1C4A4C', '#2A6A5E', '#58967A'], 3);
    fir(R, 49, 39, 30, 8, ['#12303C', '#1C4A4C', '#24605A', '#3A7E6C'], 7);
    fir(R, 39, 34, 18, 5, ['#173A48', '#205054', '#2A6260', '#3E7C74'], 9);
    lantern(R, 17, 33, 12); lantern(R, 40, 38, 13); lantern(R, 32, 28, 7);
    R.box(10, 45, 6, 1, '#7E8A50'); R.box(8, 47, 5, 1, '#4E7450'); R.box(34, 51, 7, 1, '#7E8A50'); R.box(38, 49, 6, 1, '#4E7450');
    /* near ferns frame the foot of the print */
    R.poly([0, 56, 0, 44, 4, 48, 6, 45, 8, 51, 12, 50, 13, 56], '#0E2430'); R.poly([56, 56, 56, 42, 52, 47, 50, 44, 48, 51, 44, 51, 43, 56], '#0E2430');
    R.line(1, 46, 5, 54, '#1C4A4C'); R.line(6, 47, 8, 54, '#1C4A4C'); R.line(55, 45, 52, 54, '#1C4A4C'); R.line(50, 46, 49, 54, '#1C4A4C');
    hexRows(R, [[21, 26, 1, 1, '#FFE07A'], [35, 22, 1, 1, '#FFE07A'], [46, 45, 1, 1, '#FFE07A'], [13, 27, 1, 1, '#FFE07A']]);
    for (y = 41; y < 45; y++) for (x = 40 - (y - 40); x < 0; x++) R.px(x, y, '#000000');
  }
  function panes(R, x, y, nx, ny, sx, sy, seed, lit) {
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
      var q = hs(i, j, seed);
      R.box(x + i * sx, y + j * sy, 2, 3, q < 0.42 ? lit : q < 0.55 ? '#FF9A5A' : '#1A1838');
      if (q < 0.42) R.px(x + i * sx, y + j * sy, '#FFF0B8');
    }
  }
  function photoCity(R) {
    var i, y, x;
    R.box(0, 0, 56, 56, '#1E1C44'); R.box(0, 12, 56, 12, '#2C2658'); R.box(0, 22, 56, 14, '#46346E');
    /* far towers down the end of the street */
    R.box(20, 10, 7, 26, '#38306A'); R.box(22, 7, 3, 3, '#38306A'); R.box(23, 3, 1, 4, '#38306A'); R.px(23, 3, '#FF5A6E'); R.box(29, 15, 8, 21, '#302A5E'); R.box(26, 20, 4, 16, '#282450');
    panes(R, 21, 13, 2, 5, 3, 4, 3, '#E8A86A'); panes(R, 30, 18, 2, 4, 4, 4, 5, '#E8A86A');
    /* left block runs to the vanishing point, right block faces it */
    R.poly([0, 0, 13, 5, 19, 12, 19, 37, 0, 46], '#3E3158'); R.poly([13, 5, 19, 12, 19, 37, 13, 40], '#2C2446');
    R.line(0, 0, 13, 5, '#6A5684'); R.line(13, 5, 19, 12, '#4C3E6A');
    panes(R, 2, 7, 3, 5, 4, 6, 8, '#FFC766'); R.box(15, 14, 2, 3, '#FFC766'); R.box(15, 21, 2, 3, '#1A1838'); R.box(15, 27, 2, 3, '#FF9A5A');
    R.poly([56, 2, 44, 7, 37, 14, 37, 37, 56, 46], '#4A3150'); R.poly([44, 7, 37, 14, 37, 37, 44, 40], '#33253F'); R.line(56, 2, 44, 7, '#7E5678');
    for (y = 6; y < 40; y += 4) R.line(45, y, 55, y - 2 + ((y / 9) | 0), '#3C2844');
    panes(R, 47, 8, 2, 4, 5, 6, 12, '#FFC766'); R.box(40, 17, 2, 3, '#1A1838'); R.box(40, 24, 2, 3, '#FFC766');
    /* signs */
    R.box(13, 12, 5, 17, '#1A1030'); R.box(14, 13, 3, 15, '#FF4FA8'); for (i = 0; i < 4; i++) R.box(15, 14 + i * 4, 2, 2, '#FFD9F0');
    R.box(38, 28, 9, 5, '#101830'); R.box(39, 29, 7, 3, '#3FE0E8'); R.box(41, 30, 3, 1, '#E8FFFF');
    R.poly([0, 34, 14, 32, 14, 35, 0, 39], '#8A3458'); for (i = 0; i < 14; i += 4) R.box(i, 34 + (i < 7 ? 1 : 0), 2, 3, '#E8C8B8'); R.box(1, 40, 8, 5, '#FFC766'); R.box(4, 40, 1, 5, '#8A5A3E');
    /* wet road */
    R.poly([19, 37, 37, 37, 56, 47, 56, 56, 0, 56, 0, 47], '#2A2648'); R.poly([0, 45, 19, 37, 21, 37, 2, 56, 0, 56], '#5A4A72'); R.poly([56, 45, 37, 37, 35, 37, 54, 56, 56, 56], '#5A4A72');
    R.line(0, 46, 19, 37, '#8672A0'); R.line(56, 46, 37, 37, '#8672A0');
    R.box(27, 39, 2, 2, '#E8B85A'); R.box(27, 43, 2, 3, '#E8B85A'); R.box(27, 49, 3, 5, '#E8B85A');
    for (i = 0; i < 6; i++) { R.box(16 - i, 40 + i * 3, 3 + i % 2, 1, '#C24488'); R.box(39 + i, 41 + i * 3, 4 - i % 2, 1, '#2FA0B4'); R.box(22 + (i % 3), 40 + i * 3, 2 + i % 3, 1, '#4A3E74'); R.box(32 + (i % 2) * 2, 42 + i * 2, 3, 1, '#C08A5A'); }
    /* one lamp, one person walking off with an umbrella */
    R.box(33, 21, 1, 23, '#14102A'); R.box(29, 21, 5, 1, '#14102A'); R.box(28, 22, 4, 2, '#FFE39A'); R.box(32, 44, 3, 1, '#14102A');
    R.poly([20, 39, 21, 36, 24, 34, 27, 36, 28, 39], '#A83E74'); R.line(21, 36, 24, 34, '#FF8CB0'); R.box(23, 39, 3, 6, '#1C1636'); R.px(22, 41, '#1C1636'); R.box(23, 45, 1, 2, '#1C1636'); R.box(25, 45, 1, 2, '#1C1636'); R.box(21, 47, 6, 1, '#4A2F5E');
    for (i = 0; i < 26; i++) { x = (hs(i, 4, 4) * 56) | 0; y = (hs(i, 5, 4) * 54) | 0; R.line(x, y, x - 1, y + 2, i % 3 ? '#5E68A8' : '#8E9AD0'); }
  }
  function candle(R, x, y, h) {
    R.box(x - 1, y + h, 4, 1, '#2A1C34'); R.box(x, y, 2, h, '#E8CDB8'); R.box(x + 1, y + 1, 1, h - 1, '#B08C98');
    R.box(x, y - 3, 2, 3, '#FFB547'); R.px(x, y - 4, '#FFB547'); R.px(x, y - 2, '#FFF3C0');
  }
  function photoCastle(R) {
    var x, y, q, i;
    for (y = 0; y < 41; y++) for (x = 0; x < 56; x++) {
      q = (x + ((y / 5 | 0) % 2) * 5) % 10;
      R.px(x, y, y % 5 === 4 || q === 9 ? '#2A2244' : y % 5 === 0 || q === 0 ? '#5E5080' : hs((x + ((y / 5 | 0) % 2) * 5) / 10 | 0, y / 5 | 0, 3) < 0.3 ? '#463A66' : '#4E4270');
    }
    R.light(0, 0, 56, 41, function (x, y) { var d = Math.min(Math.abs(x - 12), Math.abs(x - 43)) + Math.abs(y - 28) * 0.8; return d < 7 ? 2 : d < 13 ? 1 : d < 19 ? 0 : d < 25 ? -1 : -2; });
    /* tall window: the moon is behind it */
    R.poly([20, 23, 20, 10, 23, 5, 28, 1, 29, 1, 33, 5, 37, 10, 37, 23], '#1C1634'); R.poly([22, 22, 22, 11, 25, 6, 28, 3, 32, 6, 35, 11, 35, 22], '#4C6CB0');
    R.poly([22, 17, 22, 11, 25, 6, 28, 3, 35, 11, 35, 13], '#6E92CC'); R.disc(31, 10, 2.6, 2.6, '#E8F0FA'); R.box(28, 3, 1, 19, '#1C1634'); R.box(22, 14, 13, 1, '#1C1634');
    R.box(23, 16, 2, 3, '#A8508C'); R.box(25, 9, 2, 2, '#A8508C'); R.box(32, 18, 2, 2, '#D9A44E'); R.box(19, 23, 19, 1, '#8676A8'); R.box(19, 24, 19, 1, '#2A2244');
    /* pillars and banners */
    [2, 46].forEach(function (px) {
      R.box(px, 0, 8, 42, '#5A4C7C'); R.box(px, 0, 2, 42, '#8676A8'); R.box(px + 6, 0, 2, 42, '#342A54'); R.box(px + 3, 4, 1, 34, '#483C68');
      R.box(px - 1, 3, 10, 2, '#9A8ABA'); R.box(px - 1, 5, 10, 1, '#2A2244'); R.box(px - 1, 38, 10, 3, '#7E6EA0'); R.box(px - 1, 41, 10, 1, '#2A2244');
    });
    [12, 39].forEach(function (bx) {
      R.box(bx - 1, 5, 7, 1, '#D9A44E'); R.box(bx, 6, 5, 13, '#8A2A52'); R.box(bx, 6, 1, 13, '#C24A6A'); R.poly([bx, 19, bx + 5, 19, bx + 3, 22], '#8A2A52'); R.box(bx + 2, 10, 1, 5, '#E8B85A'); R.box(bx + 1, 11, 3, 1, '#E8B85A');
    });
    /* flagstones and a runner up to the dais */
    R.box(0, 42, 56, 14, '#554872');
    for (i = 0; i < 9; i++) R.line(28 + (i - 4) * 6, 42, 28 + (i - 4) * 12, 56, '#3E325C');
    R.box(0, 42, 56, 1, '#2A2244'); R.box(0, 45, 56, 1, '#3E325C'); R.box(0, 50, 56, 1, '#3E325C');
    R.light(0, 42, 56, 14, function (x, y) { var d = Math.min(Math.abs(x - 12), Math.abs(x - 43)); return d < 5 ? 1 : x < 2 || x > 53 || d > 11 ? -1 : 0; });
    R.poly([23, 42, 33, 42, 39, 56, 17, 56], '#8A2A52'); R.poly([24, 42, 26, 42, 22, 56, 19, 56], '#D9A44E'); R.poly([24, 42, 25, 42, 20, 56, 17, 56], '#5E1C46'); R.poly([30, 42, 32, 42, 37, 56, 34, 56], '#D9A44E');
    R.poly([27, 42, 30, 42, 32, 56, 25, 56], '#A83A60');
    /* empty chair on the dais */
    R.box(20, 39, 16, 3, '#7E6EA0'); R.box(20, 39, 16, 1, '#B0A0CC');
    R.poly([22, 39, 22, 29, 24, 27, 24, 24, 27, 27, 28, 23, 30, 27, 33, 24, 33, 27, 35, 29, 35, 39], '#1C1230');
    R.box(24, 29, 9, 8, '#7A2A56'); R.box(24, 29, 1, 8, '#C24A6A'); R.box(26, 30, 2, 5, '#A83A60'); R.box(30, 30, 2, 5, '#A83A60'); R.box(23, 28, 11, 1, '#D9A44E'); R.box(23, 28, 1, 10, '#D9A44E'); R.box(33, 28, 1, 10, '#8E5A3E');
    R.box(24, 35, 9, 2, '#C24A6A'); R.box(24, 37, 9, 1, '#5E1C46'); R.px(24, 25, '#FFD36A'); R.px(28, 24, '#FFD36A'); R.px(32, 25, '#FFD36A');
    candle(R, 11, 33, 9); candle(R, 14, 36, 7); candle(R, 41, 35, 8); candle(R, 44, 32, 10); candle(R, 8, 38, 7); candle(R, 47, 38, 7);
  }
  function hut(R, x, y, s) {
    /* round clay wall under a thatch cone; the door is lit */
    R.box(x - s, y - s, s * 2, s, '#B87058'); R.box(x - s, y - s, 2, s, '#F0B078'); R.box(x - s + 2, y - s, 2, s, '#D98A5C'); R.box(x + s - 2, y - s, 2, s, '#54294A');
    R.poly([x - s - 3, y - s + 1, x, y - s * 2 - 3, x + 1, y - s * 2 - 3, x + s + 3, y - s + 1], '#7A4A3C'); R.poly([x - s - 3, y - s + 1, x, y - s * 2 - 3, x - 1, y - s + 1], '#C08048');
    for (var i = -s - 2; i < s + 3; i += 3) R.line(x, y - s * 2 - 1, x + i, y - s, i < 0 ? '#8E5A3E' : '#56303C');
    R.box(x - s - 3, y - s + 1, s * 2 + 6, 1, '#3E2036'); R.box(x - 1, y - s + 3, 3, s - 3, '#FFC45A'); R.px(x - 1, y - s + 3, '#FFF0B0');
  }
  function photoSavanna(R) {
    var i, x, y;
    ['#3A2A5E', '#5A3268', '#8A3E6C', '#C0525E', '#E8784E', '#F6A654'].forEach(function (c, i) { R.box(0, [0, 7, 13, 19, 24, 28][i], 56, 12, c); });
    R.disc(40, 28, 7.4, 7.4, '#FFD36A'); R.disc(40, 28, 5.4, 5.4, '#FFE9A0');
    R.box(4, 10, 14, 1, '#8A3E6C'); R.box(9, 11, 16, 1, '#8A3E6C'); R.box(34, 15, 18, 1, '#D9606A'); R.box(28, 16, 12, 1, '#D9606A'); R.box(44, 22, 12, 1, '#F6A654');
    R.px(12, 4, '#E8D0F0'); R.px(30, 3, '#E8D0F0'); R.px(48, 6, '#C8A0DC');
    R.poly([0, 33, 8, 30, 16, 32, 28, 31, 40, 33, 56, 30, 56, 40, 0, 40], '#8E4668');
    R.box(0, 35, 56, 21, '#A8583E'); R.box(0, 35, 56, 1, '#F0A052'); R.box(0, 36, 56, 3, '#C67248'); R.box(0, 47, 56, 9, '#7C3C40');
    R.poly([26, 56, 44, 56, 41, 48, 36, 42, 37, 37, 35, 37, 32, 42, 29, 48], '#D98A58'); R.poly([26, 56, 30, 56, 32, 48, 34, 42, 36, 37, 35, 37, 32, 42, 29, 48], '#F0AC68');
    hut(R, 48, 41, 6); hut(R, 27, 40, 5);
    /* string of lights between the huts, washing under it */
    R.line(28, 27, 34, 31, '#3E2036'); R.line(34, 31, 41, 31, '#3E2036'); R.line(41, 31, 47, 26, '#3E2036');
    hexRows(R, [[31, 30, 1, 2, '#FFE07A'], [35, 32, 1, 2, '#FFE07A'], [39, 32, 1, 2, '#FFE07A'], [43, 30, 1, 2, '#FFE07A']]);
    /* the acacia stands between us and the sun */
    R.poly([9, 50, 11, 38, 8, 29, 5, 24, 7, 24, 11, 30, 13, 34, 17, 26, 19, 25, 16, 33, 14, 40, 15, 50], '#2A1838'); R.line(15, 49, 14, 39, '#8A3E50'); R.line(14, 38, 18, 27, '#8A3E50');
    R.poly([0, 21, 2, 18, 8, 16, 13, 14, 21, 14, 26, 17, 30, 20, 30, 23, 22, 24, 14, 23, 6, 25, 0, 24], '#2A1838'); R.box(3, 19, 7, 2, '#4A2A4C'); R.box(12, 16, 9, 2, '#4A2A4C'); R.box(20, 19, 8, 1, '#8A3E50'); R.box(24, 21, 6, 1, '#C0525E'); R.box(14, 21, 5, 1, '#4A2A4C');
    R.poly([0, 13, 4, 11, 10, 11, 13, 13, 9, 15, 0, 15], '#2A1838'); R.box(4, 12, 6, 1, '#4A2A4C');
    R.box(9, 49, 8, 2, '#54294A');
    for (i = 0; i < 15; i++) { x = (hs(i, 6, 2) * 55) | 0; if (x > 25 && x < 45) continue; y = 44 + ((hs(i, 7, 2) * 9) | 0); R.box(x, y, 1, 3, '#E8A050'); R.box(x + 2, y + 1, 1, 2, '#C67248'); }
    for (x = 0; x < 56; x += 3) R.line(x, 56, x + (hs(x, 1, 1) < 0.5 ? 1 : -1), 51 + ((hs(x, 2, 1) * 3) | 0), x % 2 ? '#3A2040' : '#54294A');
  }
  function photoHouse(R) {
    var i, x;
    R.box(0, 0, 56, 56, '#101A34'); R.box(0, 14, 56, 14, '#16284A'); R.box(0, 28, 56, 14, '#1E3A5C');
    hexRows(R, [[5, 4, 1, 1, '#8EB0DC'], [50, 9, 1, 1, '#8EB0DC'], [24, 3, 1, 1, '#5E80B0'], [44, 2, 1, 1, '#5E80B0']]);
    R.poly([0, 42, 0, 30, 6, 26, 12, 32, 18, 28, 26, 36, 36, 30, 46, 25, 56, 32, 56, 42], '#182E4C');
    R.box(0, 42, 56, 14, '#2A3E58'); R.box(0, 42, 56, 1, '#5A7E98'); R.line(0, 48, 56, 48, '#1E2E48'); R.line(14, 42, 4, 56, '#1E2E48'); R.line(42, 42, 52, 56, '#1E2E48'); R.line(28, 43, 28, 56, '#1E2E48');
    /* stilt legs, body, pitched plate roof */
    [[11, 38, 7, 48], [43, 38, 47, 48]].forEach(function (l) { R.line(l[0], l[1], l[2], l[3], '#0C1226', 4); R.line(l[0] + 1, l[1], l[2] + 1, l[3], '#5E7C94', 1); R.box(l[2] - 2, l[3] + 2, 8, 2, '#0C1226'); R.box(l[2] - 1, l[3] + 2, 6, 1, '#7E9EB2'); });
    R.box(9, 19, 39, 23, '#0C1226'); R.box(10, 20, 37, 21, '#4C6880'); R.box(10, 20, 2, 21, '#8EB0C2'); R.box(44, 20, 3, 21, '#2C4260'); R.box(10, 39, 37, 2, '#2C4260');
    R.box(20, 20, 1, 21, '#30485F'); R.box(21, 20, 1, 21, '#6A8AA0'); R.box(36, 20, 1, 21, '#30485F'); R.box(37, 20, 1, 21, '#6A8AA0'); R.box(12, 30, 8, 1, '#30485F'); R.box(38, 31, 6, 1, '#30485F');
    R.poly([5, 20, 16, 9, 41, 9, 52, 20], '#0C1226'); R.poly([7, 19, 17, 10, 40, 10, 50, 19], '#3C5670'); R.poly([7, 19, 17, 10, 23, 10, 16, 19], '#7698AE'); R.box(7, 18, 43, 1, '#24385A'); R.line(28, 10, 28, 18, '#2C4260'); R.line(35, 10, 38, 18, '#2C4260');
    for (i = 0; i < 6; i++) R.px(13 + i * 6, 22, '#A8CAD8');
    /* chimney pipe, aerial, vent light */
    R.box(38, 2, 6, 9, '#0C1226'); R.box(39, 3, 4, 8, '#5E7C94'); R.box(39, 3, 1, 8, '#A8CAD8'); R.box(37, 2, 8, 2, '#7E9EB2');
    R.box(14, 2, 1, 10, '#7E9EB2'); R.box(11, 4, 7, 1, '#7E9EB2'); R.px(14, 1, '#FF5A6E');
    /* the one round eye in the wall */
    R.disc(28, 29, 7.4, 7.4, '#0C1226'); R.disc(28, 29, 6.2, 6.2, '#7E9EB2'); R.disc(28, 29, 4.8, 4.8, '#3A0C20'); R.disc(28, 29, 3.6, 3.6, '#B01838'); R.disc(28, 29, 2.1, 2.1, '#FF4A5A'); R.box(27, 28, 1, 1, '#FFD0C8');
    R.box(24, 24, 2, 1, '#C8E4EC');
    R.box(12, 24, 6, 3, '#0C1226'); R.box(13, 25, 4, 1, '#4FE8E8'); R.box(39, 24, 5, 5, '#0C1226'); for (i = 0; i < 2; i++) R.box(40, 25 + i * 2, 3, 1, '#4FE8E8');
    R.box(12, 33, 7, 8, '#0C1226'); R.box(13, 34, 5, 7, '#2E4660'); R.box(13, 34, 1, 7, '#5E7C94'); R.px(16, 37, '#FFC766');
    for (i = 0; i < 4; i++) { R.box(22 + i * 4, 38, 2, 2, '#E8B040'); R.box(24 + i * 4, 38, 2, 2, '#1A1828'); }
    R.box(39, 33, 5, 5, '#2C4260'); R.box(47, 26, 4, 2, '#0C1226'); R.box(48, 26, 2, 14, '#5E7C94'); R.box(50, 26, 1, 14, '#0C1226'); R.box(47, 31, 4, 1, '#8EB0C2');
    /* its light on the plates outside, thin snow */
    R.box(22, 44, 13, 1, '#8A2C48'); R.box(20, 46, 17, 1, '#5A2C4C'); R.box(24, 50, 9, 1, '#5A2C4C'); R.box(10, 44, 9, 1, '#3E9CAC');
    for (i = 0; i < 16; i++) { x = (hs(i, 8, 6) * 55) | 0; R.px(x, (hs(i, 9, 6) * 54) | 0, i % 3 ? '#5E86AC' : '#C8E0F0'); }
  }
  var PRINT = { woods: photoWoods, city: photoCity, castle: photoCastle, savanna: photoSavanna, house: photoHouse };
  function print_(g, id, x, y) { var R = pad(56, 56); PRINT[id](R); R.out(g, x, y); }

  function drawPolaroid(g, p, i) {
    var x = p.x, y = p.y, R = pad(p.w, p.h), lbl = p.id === 'savanna' ? 'village' : p.id;
    /* contact shade, the place's colour as a 1px edge, the card */
    g.globalAlpha = 0.5;
    rr(g, x + 2, y + 3, p.w, p.h - 1, '#1E0E20');
    g.globalAlpha = 1;
    rr(g, x, y, p.w, p.h, p.col);
    rr(g, x + 1, y + 1, p.w - 2, p.h - 2, '#F4F0E6');
    /* right and foot of the card turn away from the lamp */
    rr(g, x + p.w - 2, y + 2, 1, p.h - 3, '#CDB9C4'); rr(g, x + 2, y + p.h - 2, p.w - 3, 1, '#CDB9C4');
    rr(g, x + 2, y + p.h - 3, p.w - 4, 1, '#E6DAD2');
    print_(g, p.id, x + 2, y + 2);
    rr(g, x + 2, y + 2, 56, 1, '#241A34'); rr(g, x + 2, y + 2, 1, 56, '#241A34'); rr(g, x + 2, y + 58, 56, 1, '#CDB9C4');
    if (!(NEU.glyph && NEU.glyph.compact())) { pen(R, lbl, 4 + i % 2, 61 + (i % 3 === 1 ? 1 : 0), '#2E2440', 2); R.out(g, x, y); }
    R = pad(8, 8); tack(R, 1, 1, ['#E8B85A', '#4FA0B4', '#C89AE8', '#E8B85A', '#4FA0B4'][i]); R.out(g, x + (p.w >> 1) - 3, y - 2);
  }
  /* two strokes of a wide marker: pressure swells in the middle, bristles split at the lift */
  function cross(g, x, y, wob) {
    var i, w, a, b;
    wob = reduced ? 0 : wob || 0;
    for (i = 0; i < 49; i++) {
      w = i < 3 ? 3 : i < 34 ? 5 : i < 44 ? 4 : 2;
      a = Math.round(Math.sin(i / 9) * 1.4) + (i % 16 > 12 ? wob : 0);
      b = Math.round(Math.cos(i / 8) * 1.3) - (i % 16 > 12 ? wob : 0);
      rr(g, x + 5 + i, y + 7 + Math.floor(i * 0.9) + a, 3, w, RED);
      rr(g, x + 53 - i, y + 6 + Math.floor(i * 0.92) + b, 3, w, RED);
      if (i > 2 && i < 40 && i % 9 < 7) { rr(g, x + 6 + i, y + 7 + Math.floor(i * 0.9) + a, 1, 1, RED_HI); rr(g, x + 54 - i, y + 6 + Math.floor(i * 0.92) + b, 1, 1, RED_HI); }
    }
    rr(g, x + 56, y + 53, 3, 1, RED); rr(g, x + 2, y + 54, 2, 1, RED); rr(g, x + 30, y + 34, 1, 5, RED); rr(g, x + 30, y + 41, 1, 2, RED);
  }
  function focusPointer(g) {
    var R = pad(11, 9);
    R.rows(0, 0, ['.kkkkkkkkk.', 'kwLLLLLLLvk', 'kLLLLLLLvvk', '.kLLLLLvvk.', '..kLLLvvk..', '...kLvvk...', '....kvk....', '.....k.....'], { k: '#1A0F1E', w: '#F7EBF9', L: '#B892FF', v: '#7E5AC8' });
    R.out(g, 0, 0);
  }
/*Z*/
  function ensure() {
    overlay = document.getElementById('photo');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'photo';
      overlay.className = 'photo';
      overlay.hidden = true;
      canvas = document.createElement('canvas');
      canvas.id = 'photoCanvas';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'PLACES: ' + names().join(', '));
      canvas.width = W;
      canvas.height = H;
      footer = document.createElement('div');
      footer.id = 'photoBar';
      footer.className = 'photo__bar';
      var lead = document.createElement('div');
      lead.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-width:0;';
      lead.appendChild(makePointerSvg());
      mark = document.createElement('p');
      mark.id = 'photoMark';
      mark.setAttribute('role', 'status');
      mark.className = 'photo__mark';
      lead.appendChild(mark);
      closeK = document.createElement('p');
      closeK.className = 'photo__hint';
      closeK.appendChild(document.createTextNode('close '));
      var span = document.createElement('span');
      span.setAttribute('data-k', 'x');
      closeK.appendChild(span);
      footer.appendChild(lead);
      footer.appendChild(closeK);
      overlay.appendChild(canvas);
      front = document.createElement('canvas');
      front.setAttribute('aria-hidden', 'true');
      overlay.appendChild(front);
      overlay.appendChild(footer);
      document.body.appendChild(overlay);
    }
    if (!(NEU.gfx && NEU.gfx.mounted === 'photo')) canvas = document.getElementById('photoCanvas');
    footer = document.getElementById('photoBar');
    mark = document.getElementById('photoMark');
    closeK = overlay ? overlay.querySelector('.photo__hint') : null;
    if (!footer && overlay && mark && closeK && mark.parentNode === overlay) {
      footer = document.createElement('div');
      footer.id = 'photoBar';
      footer.className = 'photo__bar';
      var leadWrap = document.createElement('div');
      leadWrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-width:0;';
      leadWrap.appendChild(makePointerSvg());
      leadWrap.appendChild(mark);
      footer.appendChild(leadWrap);
      footer.appendChild(closeK);
      overlay.appendChild(footer);
    }
    styleShell();
    ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) ctx.imageSmoothingEnabled = false;
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
  }
  function draw() {
    if (!ctx || !NEU.gfx) return;
    drawPixi();
  }
/*C*/
  function drawPixi() {
    var gfx = NEU.gfx, root = gfx.root('photo'), list = panels(), off = offsets();
    root.removeChildren().forEach(function (child) { child.destroy(); });
    function sprite(key, x, y, make) {
      var texture = gfx.texture('photo/' + key, make);
      texture.source.scaleMode = 'nearest';
      var item = new gfx.pixi.Sprite(texture);
      item.position.set(x, y);
      root.addChild(item);
      return item;
    }
    sprite('board', 0, 0, function () { return bake(W, H, boardLayer); });
    /* the two loose scraps drift: far sky, near memo */
    sprite('sky', 4 + off.far, 10, function () { return bake(76, 32, function (g) {
      var R = pad(66, 28);
      g.globalAlpha = 0.5; rr(g, 10, 6, 60, 25, '#1E0E20'); g.globalAlpha = 1;
      R.box(0, 2, 60, 24, '#EFE3D8'); R.box(0, 25, 60, 1, '#CDB9C4'); R.box(59, 2, 1, 24, '#CDB9C4');
      R.box(2, 4, 56, 19, '#1A1C44'); R.box(2, 11, 56, 12, '#2A2A5E'); R.box(2, 16, 56, 7, '#43387A');
      R.disc(45, 10, 4.3, 4.3, '#E8DCF4'); R.disc(47, 9, 3.4, 3.4, '#1A1C44');
      hexRows(R, [[8, 7, 2, 2, '#E8E4F4'], [20, 9, 1, 1, '#B892FF'], [27, 6, 1, 1, '#E8E4F4'], [34, 12, 1, 1, '#B892FF'], [13, 13, 1, 1, '#8C86A8'], [53, 15, 1, 1, '#B892FF']]);
      R.poly([2, 23, 2, 19, 8, 17, 14, 20, 22, 15, 31, 20, 40, 18, 48, 20, 58, 17, 58, 23], '#15122E'); R.box(22, 17, 1, 1, '#FFC766');
      tape(R, 22, 0, 18, 5);
      R.out(g, 8, 2);
    }); });
    sprite('ground', 4 + off.near, 142, function () { return bake(76, 34, function (g) {
      var R = pad(60, 32), i;
      g.globalAlpha = 0.5; rr(g, 10, 6, 56, 24, '#1E0E20'); g.globalAlpha = 1;
      R.box(0, 2, 56, 24, '#E8DCC0'); R.box(0, 2, 56, 1, '#FFF6DC'); R.box(0, 25, 56, 1, '#BCA488'); R.box(55, 2, 1, 24, '#BCA488');
      for (i = 0; i < 4; i++) R.box(1, 9 + i * 5, 54, 1, '#C9C0C4');
      R.box(8, 3, 1, 22, '#D98FA0');
      /* handwriting, and one word gone over in the same red */
      [[11, 7, 17], [31, 7, 15], [11, 12, 9], [23, 12, 24], [11, 17, 13], [27, 17, 8]].forEach(function (a) { for (var q = 0; q < a[2]; q++) if (q % 6 !== 5) R.box(a[0] + q, a[1] - (hs(q, a[1], a[0]) < 0.4 ? 1 : 0), 1, 2, '#4A3A5E'); });
      R.box(38, 16, 12, 3, '#B01018'); R.box(39, 16, 9, 1, '#E04A4A'); R.box(11, 22, 20, 1, '#8A7A94');
      R.poly([56, 26, 49, 26, 56, 19], '#A88E68'); R.line(49, 25, 55, 19, '#FFF6DC');
      tack(R, 27, 0, '#C89AE8');
      R.out(g, 8, 2);
    }); });
    list.forEach(function (p, i) {
      sprite('place-' + p.id, p.x, p.y - 2, function () { return bake(62, 82, function (g) {
        g.translate(-p.x, 2 - p.y); drawPolaroid(g, p, i);
      }); });
    });
    /* twine from tack to tack, slack between them */
    sprite('twine', 0, 40, function () { return bake(W, 34, function (g) {
      var R = pad(W, 34), i, x, a, b, t, y;
      for (i = 0; i < 4; i++) {
        a = list[i]; b = list[i + 1];
        for (x = 0; x <= 63; x++) {
          t = x / 63; y = Math.round(a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * [4, 3, 5, 4][i]) - 40;
          R.px(a.x + 30 + x, y + 1, '#5A3A34'); R.px(a.x + 30 + x, y, x % 4 < 2 ? '#F0D9A8' : '#C49A6A');
        }
      }
      for (i = 0; i < 5; i++) { x = list[i].x + 29; y = list[i].y - 40; R.box(x - 1, y, 5, 1, '#F0D9A8'); R.box(x, y + 2, 1, 4, '#C49A6A'); R.box(x + 3, y + 2, 1, 3, '#C49A6A'); }
      R.out(g, 0, 0);
    }); });
    var wob = reduced ? 0 : ((Math.floor(tick / 400) % 3) - 1), selected = list[crossed];
    if (selected) {
      sprite('ptr', selected.x + (selected.w >> 1) - 6, selected.y - 13 + (reduced ? 0 : Math.floor(tick / 500) % 2), function () {
        return bake(11, 9, focusPointer);
      });
      sprite('cross-' + wob, selected.x, selected.y, function () {
        return bake(62, 62, function (g) { cross(g, 0, 0, wob); });
      });
    }
    if (big && selected) {
      sprite('big-' + selected.id, W / 2 - 62, 10, function () { return bake(62, 82, function (g) {
        g.translate(-selected.x, 2 - selected.y); drawPolaroid(g, selected, crossed);
      }); }).scale.set(2);
      sprite('cross-' + wob, W / 2 - 62, 14, null).scale.set(2);
    }
    drawFront();
    showMark();
    gfx.present('photo', canvas);
  }
  function drawPlace(id) {
    ensure();
    if (!ctx) return;
    if (PRINT.hasOwnProperty(id)) print_(ctx, id, 0, 0);
    else rr(ctx, 0, 0, 16, 16, '#FF00FF');
  }
/*Z*/
  function advance(dt) {
    if (reduced || !(dt > 0)) return;
    drift += dt * 8;
    if (drift > 16) drift -= 16;
  }
  function speak(lines) {
    if (NEU.talk) NEU.talk(lines, 'narr');
  }
  function reveal() {
    var where;
    if (!NEU.save || !NEU.save.flagged('dad_note')) return;
    if (NEU.note && NEU.note.running) return;
    if (NEU.save.flagged('dad_compartment')) return;
    where = NEU.engine && NEU.engine.where && NEU.engine.where();
    if (where && where.room !== 'e_study') return;
    NEU.save.flag('dad_compartment', 1);
    if (NEU.juice && NEU.juice.burst && !NEU.juice.reduced) NEU.juice.burst(96, 40, 6, '#E4D8C0');
  }
  function open() {
    ensure();
    if (live) return true;
    motion();
    fitScale();
    live = true;
    look = 0;
    tick = 0;
    big = false;
    stableCross();
    if (overlay) overlay.hidden = false;
    NEU.activeMinigame = 'photo';
    if (NEU.kernel) NEU.kernel.push('photo');
    if (NEU.juice && !NEU.juice.reduced) {
      if (NEU.juice.hit) NEU.juice.hit('small');
      if (NEU.juice.burst) NEU.juice.burst(W / 2, 40, 8, '#E4D8C0');
    }
    draw();
    return true;
  }
  function close() {
    if (!live && (!overlay || overlay.hidden)) return;
    if (NEU.gfx) NEU.gfx.release('photo');
    live = false;
    look = 0;
    big = false;
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'photo') NEU.activeMinigame = null;
    if (NEU.kernel && NEU.kernel.current() === 'photo') NEU.kernel.pop();
  }
  function take() {
    if (!NEU.save || !NEU.save.flagged('dad_note')) {
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('photo', 'gate blocked (dad_note missing)');
      speak(SHUT);
      return false;
    }
    reveal();
    if (!NEU.save.has('photo')) {
      NEU.save.give('photo');
      if (NEU.quest && NEU.quest.garage) NEU.quest.add(NEU.quest.garage, 'IV the woods', 'a4_photo');
      speak(HINTS);
    }
    NEU.save.flag('photo', 1);
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('photo', 'gate taken');
    open();
    return true;
  }
  function tickFn(dtMs) {
    if (!live) return;
    tick += dtMs || 0;
    advance((dtMs || 0) / 1000);
    draw();
  }
  function step(dt, key) {
    if (!live) return state();
    if (key === 'close') { close(); return state(); }
    if (key === 'enlarge') { big = !big; draw(); return state(); }
    if (key === 'left') look -= 4;
    else if (key === 'right') look += 4;
    if (look < -16) look = -16;
    if (look > 16) look = 16;
    tick += (dt || 0) * 1000;
    advance(dt || 0);
    draw();
    return state();
  }
  function onKey(e) {
    var routed, k;
    if (e.type !== 'keydown' || e.repeat) return;
    reveal();
    if (!live) return;
    routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (routed.swallow) return;
    k = routed.to;
    if (k === 'Escape' || k === 'x' || k === 'X') {
      close();
      if (e.preventDefault) e.preventDefault();
    } else if (k === 'a' || k === 'A' || k === 'ArrowLeft') {
      look -= 4;
      if (look < -16) look = -16;
      draw();
    } else if (k === 'z' || k === 'Z' || k === 'e' || k === 'E' || k === 'Enter') {
      big = !big;
      draw();
    } else if (k === 'd' || k === 'D' || k === 'ArrowRight') {
      look += 4;
      if (look > 16) look = 16;
      draw();
    }
  }
  function hookNote() {
    var orig;
    if (!NEU.note || !NEU.note.close || NEU.note.__seam) return;
    orig = NEU.note.close;
    NEU.note.close = function () {
      orig();
      reveal();
    };
    NEU.note.__seam = 1;
    if (NEU.kernel && NEU.kernel.scenes && NEU.kernel.scenes.note) NEU.kernel.scenes.note.close = NEU.note.close;
  }
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', function () {
    if (!live) return;
    stableCross(); /* tab switches never re-roll the cross */
    draw();
  });
  window.addEventListener('resize', function () { if (live) fitScale(); });
  hookNote();

  NEU.photo = {
    open: open, close: close, take: take, step: step, drawPlace: drawPlace,
    get state() { return state(); },
    get running() { return live; }
  };
  if (NEU.kernel) NEU.kernel.register('photo', {
    tick: tickFn, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'photo' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
  });
})();
