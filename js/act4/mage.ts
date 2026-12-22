/* mage.js — the stone shop.
   The room fills the frame; the menu and what he says lie on the
   counter front. Fire, eyes and breath move on the kernel tick. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  function dbgLog(k,m){try{var D=NEU.debugger||(NEU.settings&&NEU.settings.debug);if(D&&D.log)D.log(k,m);}catch(e){}}
  var wrap = document.getElementById('mage');
  if (!wrap) {
    NEU.mage = { open: function () {}, close: function () {}, provoke: function () {}, buy: function () { return false; }, sell: function () { return false; } };
    return;
  }

  var menuEl = document.getElementById('mageMenu');
  var sayEl = document.getElementById('mageSay');
  var warnEl = document.getElementById('mageWarn');
  var KINDS = { melee: 1, ranged: 1, spell: 1, heal: 1 };
  var TOPICS = [
    { n: 1, label: 'the shelves', first: '* they hold what they hold. the shelves do not care.', again: '* still shelves. still dust.' },
    { n: 2, label: 'the cards', first: '* the cards are not a conversation.', again: '* i said what i said.' },
    { n: 3, label: 'the candles', first: '* three flames. they do not agree.', again: '* they still do not agree.' },
    { n: 4, label: 'you', first: '* i sell. you buy. that is the whole of me.', again: '* we have had this talk.' }
  ];
  var WARN = '* one thing. cast a spell at me and we play cards. you will not like the cards.';

  var active = false;
  var mode = 'main';
  var sel = 0;
  var full = '';
  var shown = 0;
  var clock = 0;
  var ctx = null, art = null;
  var mood = 'open';
  var api;
  var seq = null;

  /* The Brimstone cast: four beats, then the cards. Durations are ms of
     tick time; reduced motion plays the same order at roughly half pace. */
  var PHASES = ['cast', 'travel', 'react', 'warn'];
  var PHASE_MS = [420, 620, 560, 1000];
  var PHASE_MS_CALM = [160, 220, 260, 700];
  /* the spell leaves from the player's hands at the counter's edge and
     lands between the mage's eyes; the arc bows toward the fire */
  var ORB_A = { x: 312, y: 220 }, ORB_C = { x: 408, y: 150 }, ORB_B = { x: 320, y: 100 };

  function reduced() {
    try {
      if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function paintSay() {
    var n;
    if (!sayEl) return;
    n = shown;
    if (n > full.length) n = full.length;
    if (n < 0) n = 0;
    sayEl.textContent = full.substring(0, Math.floor(n));
    if (NEU.glyph && /^(?:\* )?(?:what will you (?:buy|sell)\?|you again\. the cards remember you\.)$/.test(full) &&
        Math.floor(n) >= full.length) {
      NEU.glyph.put(sayEl, /cards/.test(full) ? 'card' : 'coin', full);
    }
  }

  /* how: the face he makes while the line stands */
  function say(msg, how?) {
    mood = how || 'open';
    full = msg || '';
    shown = reduced() ? full.length : 0;
    paintSay();
  }

  function context() {
    var canvas;
    if (ctx) return ctx;
    canvas = document.getElementById('mageCanvas');
    if (!canvas || !canvas.getContext) return null;
    canvas.width = 640; canvas.height = 360;
    skin();
    ctx = canvas.getContext('2d');
    return ctx;
  }

  /* ── art kit, shared with the duel (cards.ts): shapes are painted as whole
     cells on a grid, shaded in hard steps, then flushed as px runs ── */
  var INK = '#12081E';
  var ROBE = ['#1E0F33', '#2C1748', '#3B1F5C', '#522F7E', '#6A3FA0', '#9A70D0'];
  var HAT = ['#1A0D2C', '#2A1248', '#2A1640', '#4B2A78', '#7A52B8', '#A982DC'];
  var HAIR = ['#453C62', '#6E6488', '#9C90B0', '#CBBFCE', '#F2E8DE'];
  var SKIN = ['#3A2036', '#6E4048', '#A06A54', '#CC9668', '#EFC694'];
  var GOLD = ['#4A2C1A', '#8A5A22', '#C8A040', '#F2D27A'];
  var WOOD = ['#1A120C', '#2A1A14', '#3A2414', '#5A3418', '#8A4A20', '#B06E34', '#D89C54'];
  var COOL = ['#0F0A1C', '#181029', '#221838', '#2E2149', '#3D2D5C', '#50406F', '#6A5A8A'];
  var DUSK = ['#150C1D', '#211429', '#311E37', '#452C46', '#5E3E54', '#7B5762', '#9B7876'];
  var WARM = ['#1A0F1E', '#2A1828', '#402436', '#5C3642', '#7E4E4C', '#A66E54', '#CC9562'];
  var RED = ['#3A0C22', '#8A1E3A', '#D8485A', '#FFA8A0'];
  var GRN = ['#0E2E2A', '#1E6A4A', '#4AB880', '#C0F4C8'];
  var BLU = ['#14204A', '#2E4C94', '#6A9AE0', '#D4ECFF'];
  var VIO = ['#2A1248', '#5E3A9C', '#A67CE8', '#EADAFF'];
  var BONE = ['#4A4058', '#8E8294', '#CFC4BC', '#F4ECDC'];
  var RAVEN = ['#0C0A18', '#191730', '#2C2E54', '#53618F'];

  function rr(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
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
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function pick(R, v) { return R[Math.max(0, Math.min(R.length - 1, Math.floor(v * R.length)))]; }
  /* recolour what is already there by n ramp steps: folds, creases, pools */
  function shift(R, n) {
    return function (x, y, cur) {
      var i = R.indexOf(cur);
      return i < 0 ? cur : R[Math.max(0, Math.min(R.length - 1, i + n))];
    };
  }
  /* closed Catmull-Rom through flat [x,y,...] points */
  function smooth(p) {
    var n = p.length / 2, out = [], i, k, t, a, b, c, d, j;
    for (i = 0; i < n; i++) for (k = 0; k < 6; k++) {
      t = k / 6;
      for (j = 0; j < 2; j++) {
        a = p[((i + n - 1) % n) * 2 + j]; b = p[i * 2 + j]; c = p[((i + 1) % n) * 2 + j]; d = p[((i + 2) % n) * 2 + j];
        out.push(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t));
      }
    }
    return out;
  }
  function mirror(p, cx) {
    var out = p.slice(), i;
    for (i = 0; i < out.length; i += 2) out[i] = 2 * cx - out[i];
    return out;
  }
  function grid(w, h) {
    w = Math.ceil(w); h = Math.ceil(h);
    var d = new Array(w * h), P: any = { w: w, h: h, d: d };
    P.at = function (x, y) { return x < 0 || y < 0 || x >= w || y >= h ? undefined : d[y * w + x]; };
    P.set = function (x, y, c) {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      if (typeof c === 'function') c = c(x, y, d[y * w + x]);
      if (c) d[y * w + x] = c;
    };
    P.rect = function (x, y, ww, hh, c) {
      var i, j;
      for (j = 0; j < hh; j++) for (i = 0; i < ww; i++) P.set(x + i, y + j, c);
    };
    P.poly = function (p, c) {
      var n = p.length / 2, lo = 1e9, hi = -1e9, i, j, x, y, cy, xs;
      for (i = 0; i < n; i++) { lo = Math.min(lo, p[i * 2 + 1]); hi = Math.max(hi, p[i * 2 + 1]); }
      for (y = Math.max(0, Math.floor(lo)); y <= Math.min(h - 1, Math.ceil(hi)); y++) {
        cy = y + 0.5; xs = [];
        for (i = 0; i < n; i++) {
          j = (i + 1) % n;
          if ((p[i * 2 + 1] <= cy) !== (p[j * 2 + 1] <= cy)) {
            xs.push(p[i * 2] + (cy - p[i * 2 + 1]) * (p[j * 2] - p[i * 2]) / (p[j * 2 + 1] - p[i * 2 + 1]));
          }
        }
        xs.sort(function (a, b) { return a - b; });
        for (i = 0; i + 1 < xs.length; i += 2) for (x = Math.max(0, Math.ceil(xs[i] - 0.5)); x + 0.5 < xs[i + 1] && x < w; x++) P.set(x, y, c);
      }
    };
    P.disc = function (cx, cy, rx, ry, c) {
      var x, y, a, b;
      for (y = Math.floor(cy - ry); y <= cy + ry; y++) for (x = Math.floor(cx - rx); x <= cx + rx; x++) {
        a = (x + 0.5 - cx) / rx; b = (y + 0.5 - cy) / ry;
        if (a * a + b * b <= 1) P.set(x, y, c);
      }
    };
    P.line = function (x0, y0, x1, y1, c, t) {
      var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), i;
      for (i = 0; i <= n; i++) P.rect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t || 1, t || 1, c);
    };
    P.rows = function (rows, pal, x, y, flip?) {
      var r, c, n, ch;
      for (r = 0; r < rows.length; r++) for (n = rows[r].length, c = 0; c < n; c++) {
        ch = rows[r].charAt(flip ? n - 1 - c : c);
        if (ch !== '.') P.set(x + c, y + r, pal[ch]);
      }
    };
    /* side edges take the rim colour; single stair steps are skipped, they would read as a dotted line */
    P.rim = function (dx, fn) {
      var hit = [], x, y, i;
      function edge(px, py) { return P.at(px, py) && !P.at(px + dx, py); }
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (edge(x, y) && (edge(x, y - 1) || edge(x, y + 1))) hit.push(x, y);
      for (i = 0; i < hit.length; i += 2) P.set(hit[i], hit[i + 1], fn);
    };
    P.outline = function (c) {
      var hit = [], x, y, i;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        if (!d[y * w + x] && (P.at(x - 1, y) || P.at(x + 1, y) || P.at(x, y - 1) || P.at(x, y + 1))) hit.push(y * w + x);
      }
      for (i = 0; i < hit.length; i++) d[hit[i]] = c;
    };
    P.paste = function (Q, x, y) {
      var i, j;
      for (j = 0; j < Q.h; j++) for (i = 0; i < Q.w; i++) if (Q.d[j * Q.w + i]) P.set(x + i, y + j, Q.d[j * Q.w + i]);
    };
    P.flush = function (g) {
      var x, y, s, c;
      for (y = 0; y < h; y++) for (x = 0; x < w;) {
        c = d[y * w + x]; s = x++;
        while (x < w && d[y * w + x] === c) x++;
        if (c) rr(g, s, y, x - s, 1, c);
      }
    };
    P.bake = function () { return bake(w, h, P.flush); };
    return P;
  }

  /* coursed ashlar: each stone takes one step of light, so the falloff runs along the blocks */
  function stones(P, x0, y0, x1, y1, light, seed) {
    var y = y0, x, w, h, r = 0, L, R, i, wx, n;
    while (y < y1) {
      h = 12 + Math.floor(hs(r, 1, seed) * 3) * 2;
      x = x0 - Math.floor(hs(r, 2, seed) * 26);
      n = 0;
      while (x < x1) {
        w = 18 + Math.floor(hs(r, n, seed + 3) * 5) * 5;
        L = light(x + w / 2, y + h / 2);
        R = L[1] > 0.6 ? WARM : L[1] > 0.28 ? DUSK : COOL;
        i = Math.max(1, Math.min(5, Math.floor((L[0] + (hs(r, n, seed + 5) - 0.5) * 0.17) * 7)));
        for (wx = 0; wx < w; wx++) if (x + wx >= x0 && x + wx < x1) {
          P.rect(x + wx, y, 1, h, R[wx === w - 1 ? 0 : wx === w - 2 ? i - 1 : wx === 0 ? i + 1 : i]);
          if (wx < w - 1) P.set(x + wx, y, R[i + 1]);
          P.rect(x + wx, y + h - 2, 1, 1, R[i - 1]);
          P.rect(x + wx, y + h - 1, 1, 1, R[0]);
        }
        if (x >= x0 && x + w < x1) {
          P.set(x, y, R[0]); P.set(x + w - 2, y, R[0]); P.set(x, y + h - 2, R[0]);
          if (hs(r, n, seed + 7) < 0.2) { P.rect(x + 5, y + 4, 6, 1, R[i - 1]); P.rect(x + 8, y + 5, 5, 1, R[i - 1]); P.rect(x + 6, y + 5, 2, 1, R[i + 1]); }
          else if (hs(r, n, seed + 8) < 0.16) P.poly([x + w - 9, y + h - 2, x + w - 2, y + h - 8, x + w - 2, y + h - 2], R[i - 1]);
        }
        x += w; n++;
      }
      y += h; r++;
    }
  }

  function vial(P, x, yb, w, h, R) {
    var m = x + (w >> 1), y = yb - h, j, k, body = yb - Math.round(h * 0.62);
    P.rect(m - 2, y - 3, 4, 3, WOOD[4]); P.rect(m - 2, y - 3, 1, 3, WOOD[5]);
    P.rect(m - 3, y, 6, 2, '#8FA0C8'); P.rect(m - 2, y + 2, 4, body - y, '#46507E');
    P.set(m - 2, y + 3, '#C4D4F0');
    for (j = body; j < yb; j++) {
      k = j - body < 3 ? 3 - (j - body) : j === yb - 1 ? 1 : 0;
      P.rect(x + k, j, w - k * 2, 1, j < body + 3 ? '#46507E' : function (px) { return px < x + k + 2 ? R[2] : px >= x + w - k - 2 ? R[0] : R[1]; });
    }
    P.rect(x + 1, body + 4, 1, Math.max(2, yb - body - 8), R[3]);
    P.rect(x + 3, body + 3, w - 6, 1, R[2]);
  }
  function tome(P, x, yb, w, h, R, tilt?) {
    var j, s;
    for (j = 0; j < h; j++) {
      s = tilt ? Math.floor((h - j) / 5) : 0;
      P.rect(x + s, yb - h + j, w, 1, function (px) { return px === x + s ? R[2] : px === x + s + w - 1 ? R[0] : R[1]; });
      if (j === 2 || j === 3 || j === h - 4) P.rect(x + s, yb - h + j, w, 1, GOLD[2]);
    }
  }
  var SKULL = ['....aaaaaa....', '..aabbbbbbcc..', '.aabbbbbbbbcc.', '.abbbbbbbbbbc.', 'abbbbbbbbbbbcd', 'abbkkkbbkkkbcd', 'abbkkkbbkkkbcd',
    'abbkkkbbkkkbcd', '.bbbbbkkbbbbd.', '.cbbbbkkbbbcd.', '..cbbbbbbbbd..', '..dbkbkbkbkd..', '..cbkbkbkbkd..', '...ccccccdd...'];
  function skull(P, x, y) { P.rows(SKULL, { a: BONE[3], b: BONE[2], c: BONE[1], d: BONE[0], k: INK }, x, y); }
  function candle(P, x, yb, w, h) {
    P.rect(x - 4, yb - 3, w + 8, 3, GOLD[1]); P.rect(x - 4, yb - 3, w + 8, 1, GOLD[3]); P.rect(x - 2, yb, w + 4, 1, GOLD[0]);
    P.rect(x, yb - h, w, h - 3, function (px) { return px === x ? '#A88C98' : px >= x + w - 2 ? '#FFF0CC' : '#E4CBB0'; });
    P.rect(x, yb - h, w, 2, '#FFE9B8');
    P.rect(x - 1, yb - h + 2, 2, 7, '#E4CBB0'); P.rect(x + w - 2, yb - h + 2, 2, 11, '#FFF0CC'); P.rect(x + w - 1, yb - h + 13, 1, 2, '#E4CBB0');
    P.rect(x + (w >> 1) - 1, yb - h - 2, 1, 2, '#3A2030');
  }
  function shelf(P, x, y, w) {
    P.rect(x, y, w, 2, WOOD[5]); P.rect(x, y + 2, w, 3, WOOD[4]); P.rect(x, y + 5, w, 1, WOOD[1]);
    P.rect(x + 2, y + 6, w - 4, 2, '#0F0A1C');
    [x + 8, x + w - 14].forEach(function (b) { P.poly([b, y + 6, b + 6, y + 6, b + 6, y + 8, b + 2, y + 15, b, y + 15], WOOD[3]); P.rect(b, y + 6, 1, 9, WOOD[4]); });
  }
  /* pointed arch window, moon behind drifting cloud, town roofs below */
  function moonWindow(P, x, y, w, h) {
    var cx = x + w / 2, half = w / 2;
    function arch(p) {
      return [x - p, y + h + p, x - p, y + half - 4, x - p + 5, y + half * 0.52 - p * 0.4, x + half * 0.55 - p * 0.5, y + 8 - p * 0.7, cx, y - p,
        2 * cx - (x + half * 0.55 - p * 0.5), y + 8 - p * 0.7, x + w + p - 5, y + half * 0.52 - p * 0.4, x + w + p, y + half - 4, x + w + p, y + h + p];
    }
    P.poly(arch(9), COOL[1]);
    P.poly(arch(8), function (px, py) { return ((py - y) % 13 + 13) % 13 === 0 ? COOL[2] : px < cx ? COOL[4] : COOL[5]; });
    P.poly(arch(3), COOL[6]); P.poly(arch(2), COOL[2]);
    P.poly(arch(0), function (px, py) { var k = (py - y) / h; return k < 0.3 ? '#18204E' : k < 0.62 ? '#22306C' : '#34488E'; });
    function pane(c) { return function (px, py, cur) { return /^#(18204E|22306C|34488E)$/.test(cur) ? c : cur; }; }
    P.disc(cx + 8, y + h * 0.36, 17, 17, pane('#3C54A0'));
    P.disc(cx + 8, y + h * 0.36, 12, 12, '#C6D6F8'); P.disc(cx + 10, y + h * 0.35, 9, 9, '#EEF4FF');
    P.rect(cx + 4, y + h * 0.36 - 3, 3, 3, '#A8BCE8'); P.rect(cx + 10, y + h * 0.36 + 4, 4, 2, '#C6D6F8'); P.rect(cx + 1, y + h * 0.36 + 5, 2, 2, '#A8BCE8');
    P.poly(smooth([x - 4, y + h * 0.5, x + 12, y + h * 0.45, cx, y + h * 0.47, cx + 14, y + h * 0.5, x + w, y + h * 0.53, cx + 8, y + h * 0.57, x + 14, y + h * 0.55]), function (px, py, cur) { return cur === COOL[2] || cur === COOL[6] ? cur : '#2A3A7A'; });
    P.rect(x + 9, y + h * 0.3, 2, 2, pane('#C6D6F8')); P.rect(x + w - 10, y + h * 0.22, 1, 1, pane('#C6D6F8')); P.rect(x + 17, y + h * 0.17, 1, 1, pane('#C6D6F8'));
    P.poly([x, y + h, x, y + h * 0.82, x + 7, y + h * 0.74, x + 14, y + h * 0.82, x + 14, y + h * 0.88, x + 22, y + h * 0.88, x + 22, y + h * 0.68, x + 26, y + h * 0.56, x + 30, y + h * 0.68, x + 30, y + h * 0.86,
      x + w - 24, y + h * 0.86, x + w - 14, y + h * 0.75, x + w - 4, y + h * 0.84, x + w, y + h * 0.84, x + w, y + h], '#10122E');
    P.rect(x + 25, y + h * 0.74, 2, 3, '#FFC060'); P.rect(x + w - 15, y + h * 0.88, 3, 3, '#FFC060');
    P.rect(cx - 1, y, 3, h, COOL[1]); P.rect(cx - 1, y, 1, h, COOL[4]);
    P.rect(x, y + h * 0.5 | 0, w, 2, COOL[1]); P.rect(x, y + h * 0.78 | 0, w, 2, COOL[1]);
    P.rect(x - 14, y + h, w + 28, 3, COOL[6]); P.rect(x - 14, y + h + 3, w + 28, 6, COOL[4]); P.rect(x - 12, y + h + 9, w + 24, 2, COOL[0]);
  }

  /* ── the mage himself, one painter for the shop and the duel.
     200 x 190 grid, axis x = 100; warm key from the right, moon from the left ── */
  function hem(P, p, dy, R) {
    var q = p.slice(), i;
    P.poly(smooth(p), GOLD[2]);
    for (i = 1; i < q.length; i += 2) q[i] -= dy;
    P.poly(smooth(q), R);
  }
  function mageBody() {
    var P = grid(200, 190), i, x, y, t;
    function cloth(cx, hw, base) {
      return function (px, py) {
        var u = (px - cx) / hw;
        return pick(ROBE, base + 0.26 * u + 0.09 * Math.sin((px - cx) * 0.21 + py * 0.02) + (py > 150 ? -0.06 : 0));
      };
    }
    P.poly(smooth([70, 100, 48, 108, 32, 124, 26, 150, 22, 196, 178, 196, 174, 150, 168, 124, 152, 108, 130, 100]), cloth(100, 80, 0.32));
    [[62, 150, 54, 190, 60, 190, 66, 152], [84, 152, 80, 190, 88, 190, 88, 152], [122, 152, 124, 190, 132, 190, 126, 152], [146, 148, 152, 190, 158, 190, 150, 148]].forEach(function (f, n) { P.poly(f, shift(ROBE, n < 2 ? -1 : 1)); });
    /* shoulder mantle with a gold hem and thorn embroidery */
    hem(P, [78, 96, 56, 102, 38, 114, 30, 134, 52, 146, 78, 151, 100, 153, 122, 151, 148, 146, 170, 134, 162, 114, 144, 102, 122, 96], 4, cloth(100, 74, 0.46));
    P.poly([44, 116, 52, 112, 56, 142, 48, 139], shift(ROBE, -1)); P.poly([66, 108, 70, 108, 70, 146, 62, 144], shift(ROBE, -1));
    P.poly([134, 108, 138, 108, 144, 143, 138, 145], shift(ROBE, 1)); P.poly([150, 110, 154, 112, 160, 136, 154, 139], shift(ROBE, 1));
    for (i = 0; i < 9; i++) {
      x = 40 + i * 15; t = (x - 100) / 70; y = Math.round(143 - 14 * t * t);
      if (i & 1) { P.rect(x - 1, y - 3, 3, 1, GOLD[2]); P.rect(x, y - 5, 1, 5, GOLD[2]); }
      else P.rows(['.gG.', 'g...', 'g...', '.gg.'], { g: GOLD[2], G: GOLD[3] }, x - 1, y - 5);
    }
    /* high collar, wine lining */
    [1, -1].forEach(function (s) {
      var lap = [76, 116, 64, 106, 55, 88, 60, 84, 74, 90, 84, 98], inn = [78, 114, 68, 104, 61, 89, 74, 94, 84, 100];
      P.poly(s > 0 ? lap : mirror(lap, 100), s > 0 ? ROBE[1] : ROBE[4]);
      P.poly(s > 0 ? inn : mirror(inn, 100), s > 0 ? '#5A1A40' : '#A03A58');
    });
    /* hair */
    [1, -1].forEach(function (s) {
      var a = [74, 58, 68, 74, 67, 92, 72, 108, 78, 100, 82, 108, 86, 90, 84, 60], lit = s > 0 ? 0 : 1;
      P.poly(smooth(s > 0 ? a : mirror(a, 100)), HAIR[1 + lit]);
      P.poly(s > 0 ? [72, 66, 74, 66, 72, 98, 70, 96] : [127, 66, 130, 66, 131, 98, 128, 98], HAIR[s > 0 ? 2 : 4]);
      P.poly(s > 0 ? [79, 70, 81, 70, 80, 102, 78, 98] : [120, 70, 122, 70, 123, 102, 121, 98], HAIR[s > 0 ? 0 : 1]);
    });
    /* face: brim shadow on top, warm cheek on the right */
    P.poly(smooth([80, 62, 79, 80, 84, 94, 100, 102, 116, 94, 121, 80, 120, 62]), function (px, py) {
      return py < 74 ? SKIN[0] : px < 86 ? SKIN[0] : py < 78 || px < 94 ? SKIN[1] : px > 112 ? SKIN[3] : SKIN[2];
    });
    P.poly([82, 84, 92, 83, 93, 90, 84, 92], SKIN[2]); P.poly([109, 83, 118, 82, 117, 90, 108, 90], SKIN[3]); P.rect(112, 83, 4, 3, SKIN[4]);
    /* beard, five locks to a point */
    P.poly(smooth([78, 84, 73, 98, 74, 114, 80, 128, 86, 134, 90, 146, 97, 150, 101, 160, 106, 149, 113, 145, 117, 132, 124, 124, 127, 110, 127, 96, 122, 84, 112, 93, 100, 92, 88, 93]), HAIR[2]);
    P.poly(smooth([78, 86, 73, 100, 76, 116, 82, 126, 86, 118, 82, 104, 83, 94]), HAIR[1]);
    P.poly(smooth([88, 104, 86, 120, 90, 140, 95, 146, 94, 126, 92, 112]), HAIR[1]);
    P.poly(smooth([99, 106, 98, 124, 100, 152, 103, 154, 104, 130, 103, 114]), HAIR[1]);
    P.poly(smooth([122, 88, 126, 100, 125, 116, 118, 128, 113, 124, 118, 110, 116, 96]), HAIR[3]);
    P.poly(smooth([108, 104, 111, 118, 108, 142, 105, 144, 106, 124, 105, 112]), HAIR[3]);
    P.poly(smooth([95, 108, 97, 124, 96, 140, 94, 128, 93, 114]), HAIR[3]);
    P.poly([121, 92, 124, 98, 123, 112, 119, 120, 121, 106], HAIR[4]); P.poly([109, 108, 112, 118, 109, 136, 108, 122], HAIR[4]);
    P.poly([77, 96, 79, 96, 79, 112, 77, 108], HAIR[0]); P.poly([90, 122, 91, 122, 93, 140, 91, 138], HAIR[0]);
    /* gold bead tying the tip */
    P.rect(98, 145, 8, 5, GOLD[1]); P.rect(98, 145, 8, 1, GOLD[3]); P.rect(103, 146, 3, 3, GOLD[2]);
    /* moustache and mouth shadow */
    P.poly(smooth([100, 91, 92, 90, 82, 94, 74, 104, 71, 110, 80, 108, 90, 103, 100, 98]), HAIR[2]);
    P.poly(smooth([100, 91, 108, 90, 118, 94, 126, 104, 129, 110, 120, 108, 110, 103, 100, 98]), HAIR[3]);
    P.poly([90, 93, 82, 97, 76, 105, 84, 100, 92, 96], HAIR[3]); P.poly([108, 92, 117, 96, 124, 104, 116, 100, 107, 95], HAIR[4]);
    P.poly([92, 102, 100, 99, 108, 102, 104, 105, 96, 105], INK); P.rect(98, 103, 4, 1, SKIN[1]);
    /* long hooked nose */
    P.poly([98, 72, 103, 72, 105, 82, 109, 89, 107, 94, 101, 96, 95, 94, 94, 89, 97, 82], SKIN[2]);
    P.poly([102, 73, 104, 73, 106, 82, 109, 89, 107, 93, 103, 92, 103, 84], SKIN[4]);
    P.poly([98, 72, 99, 72, 98, 84, 96, 92, 94, 91, 96, 82], SKIN[1]);
    P.rect(96, 94, 3, 1, SKIN[0]); P.rect(103, 94, 4, 1, SKIN[1]);
    /* hat cone, bent at two creases */
    P.poly(smooth([66, 56, 72, 40, 78, 26, 87, 13, 101, 5, 118, 3, 133, 9, 143, 20, 147, 32, 140, 29, 130, 22, 121, 21, 124, 32, 129, 44, 135, 57, 100, 62]), function (px, py) {
      var ax = py < 26 ? 104 : 100, hw = 14 + py * 0.36, u = (px - ax) / hw;
      return pick(HAT, 0.42 + 0.3 * u - (py < 10 ? -0.08 : 0));
    });
    P.poly(smooth([74, 38, 88, 34, 104, 35, 120, 30, 108, 41, 92, 43, 80, 44]), shift(HAT, -1));
    P.poly(smooth([84, 20, 96, 17, 112, 22, 122, 21, 112, 27, 98, 24, 88, 27]), shift(HAT, -1));
    P.poly(smooth([118, 8, 130, 13, 139, 24, 130, 18, 120, 13]), shift(HAT, 1));
    P.poly([112, 42, 118, 38, 124, 50, 119, 53], shift(HAT, 1));
    P.rows(['..gG.', '.gG..', 'gg...', 'gg...', '.gg.G', '..ggg'], { g: GOLD[2], G: GOLD[3] }, 91, 26);
    P.rows(['..G..', '..g..', 'GgGgg', '..g..', '..g..'], { g: GOLD[2], G: GOLD[3] }, 108, 27);
    P.rect(82, 38, 2, 2, GOLD[2]); P.rect(102, 13, 2, 2, GOLD[2]);
    /* band and thorn-moon buckle */
    P.poly([66, 53, 69, 46, 84, 50, 100, 51, 116, 50, 131, 46, 134, 53, 118, 58, 100, 60, 82, 58], function (px) { return px < 78 ? GOLD[0] : px < 98 ? GOLD[1] : px < 122 ? GOLD[2] : GOLD[3]; });
    P.poly([69, 46, 84, 50, 100, 51, 116, 50, 131, 46, 131, 47, 116, 51, 100, 52, 84, 51, 69, 47], GOLD[3]);
    P.disc(100, 54, 8, 7, GOLD[0]); P.disc(100, 54, 7, 6, GOLD[3]); P.disc(102.5, 53, 5, 5, '#8A1E3A'); P.rect(103, 50, 2, 2, '#FFA8A0');
    /* brim: front lip hangs over the eyes, ends curl */
    P.poly(smooth([34, 55, 44, 57, 60, 58, 80, 60, 100, 61, 120, 60, 140, 58, 156, 57, 167, 54, 161, 64, 142, 70, 120, 73, 100, 74, 80, 73, 58, 70, 40, 64]), function (px, py) {
      var u = (px - 100) / 66, lip = 73 - 15 * u * u - py;
      return lip < 2.4 ? HAT[u > 0.1 ? 4 : 1] : pick(HAT, 0.36 + 0.26 * u);
    });
    P.poly(smooth([58, 61, 80, 63, 100, 64, 92, 67, 76, 67]), shift(HAT, -1)); P.poly(smooth([112, 63, 134, 61, 152, 60, 140, 65, 122, 67]), shift(HAT, 1));
    P.rim(-1, function (px, py, cur) { return py < 140 ? (HAIR.indexOf(cur) >= 0 ? '#8FA6E0' : '#5F78C8') : cur; });
    P.rim(1, function (px, py, cur) { return HAIR.indexOf(cur) >= 0 ? '#FFF2D8' : '#E8A868'; });
    P.outline(INK);
    return P;
  }
  /* 44 x 16 eye strips, placed at (78, 72) of the body grid */
  var EYES = {
    open: ['......HHHHH...............HHHHH.........', '...HHHHhhhhHH............HHHhhhHHHH.....', '..HHhhhhhhhhhH..........HHhhhhhhhhHH....',
      '.....kkkkkkkk............kkkkkkkk.......', '....kooooooook..........kooooooook......', '....kooyyyyook..........kooyyyyook......', '....koyywwyyok..........koyywwyyok......', '....kooyyyyook..........kooyyyyook......', '.....kookkook............kookkook.......'],
    shut: ['......HHHHH...............HHHHH.........', '...HHHHhhhhHH............HHHhhhHHHH.....', '..HHhhhhhhhhhH..........HHhhhhhhhhHH....',
      '........................................', '........................................', '....k........k..........k........k......', '.....kk....kk............kk....kk.......', '.......kkkk................kkkk.........'],
    wide: ['....HHHHHHH..............HHHHHHH........', '...HHhhhhhHHH..........HHHhhhhhhHH......', '....kkkkkkkkkk........kkkkkkkkkk........',
      '...koooooooook........kooooooooook......', '...kooyyyyyook........kooyyyyyyook......', '...koyywwwyyok........koyywwwwyyok......', '...koyywwwyyok........koyywwwwyyok......', '...kooyyyyyook........kooyyyyyyook......', '....kooooooook........koooooooook.......', '.....kkkkkkkk..........kkkkkkkkk........'],
    glare: ['..HHH........................HHH........', '..HHhHHH..................HHHhHH........', '....HhhhHHH............HHHhhhH..........', '......HHhhhHH........HHhhhHH............',
      '....kkkkHHhhH........HhhHHkkkk..........', '....kooookkkk........kkkkooook..........', '....kooyyyyok........koyyyyook..........', '.....kooywyok........koywyook...........', '......kkkkkk..........kkkkkk............'],
    glad: ['.....HHHHHH..............HHHHHH.........', '...HHHhhhhHHH..........HHHhhhhHHH.......', '..HHh.....hHH..........HHh.....hHH......',
      '........................................', '......kkkk................kkkk..........', '....kkooookk............kkooookk........', '...kooyyyyook..........kooyyyyook.......', '...kok....kok..........kok....kok.......']
  };
  function mageEyes(id) {
    var P = grid(44, 14);
    P.rows(EYES[id], { H: HAIR[4], h: HAIR[3], k: INK, o: '#C8561E', y: '#FFB83A', w: '#FFF6C0' }, 0, 0);
    return P;
  }
  var GRIP = ['...kkkkkk.......', '..kbbbbbbkkkkk..', '.kbaabbbbbbaaak.', 'kbaabbbbbbaaaabk', 'kbabbbbkkkkkkkk.', 'kbabbbbbbbaaabk.', 'kbbbbbbbbbaaabbk',
    'kcbbbbbkkkkkkkk.', 'kcbbbbbbbbaaabk.', 'kccbbbbbbbbbbbk.', '.kcbbbbkkkkkkk..', '.kccbbbbbbbbk...', '..kcccccccck....', '...kkkkkkkk.....'];
  var FLAT = ['.....kkkkkkkk....', '...kkbbbbbbbbkk..', '..kbbbaaaaaabbbk.', '.kbbbaaaaaaaabbck', 'kbbkbaakaakaabkck', 'kbbkbaakaakaabkck', '.kbkbaakaakaabkk.', '..kkbabkabkabck..', '....kkkkkkkkkk...'];
  function sleeve(P, p, cuff, right) {
    P.poly(smooth(p), function (px, py) { return pick(ROBE, (right ? 0.52 : 0.3) + 0.012 * (px - p[0]) * (right ? 0.6 : 0.8) - 0.006 * (py - 130) + 0.1 * Math.sin(px * 0.24 + py * 0.3)); });
    P.poly(cuff, function (px, py, cur) { return right ? GOLD[2] : GOLD[1]; });
  }
  /* arms are a layer of their own: they lie on the counter or the table, over its edge */
  function mageArms(pose) {
    var P = grid(200, 190), HL = { k: INK, a: SKIN[3], b: SKIN[2], c: SKIN[1] }, HR = { k: INK, a: SKIN[4], b: SKIN[3], c: SKIN[2] }, a, c;
    if (pose === 'fan') {
      a = [44, 116, 24, 128, 14, 142, 20, 154, 40, 157, 62, 152, 72, 142, 70, 130, 58, 126]; c = [62, 127, 68, 126, 74, 141, 66, 151, 60, 153, 67, 140];
    } else {
      a = [42, 114, 26, 128, 18, 146, 20, 162, 32, 169, 52, 168, 60, 160, 56, 146, 54, 128]; c = [18, 158, 24, 163, 38, 165, 58, 158, 61, 162, 54, 170, 34, 172, 20, 166];
    }
    sleeve(P, a, c, false); sleeve(P, mirror(a, 100), mirror(c, 100), true);
    P.poly(pose === 'fan' ? [30, 134, 48, 128, 52, 132, 32, 142] : [30, 128, 36, 124, 34, 156, 28, 154], shift(ROBE, 1));
    P.poly(pose === 'fan' ? [168, 134, 152, 128, 148, 132, 166, 142] : [166, 128, 160, 124, 164, 156, 170, 154], shift(ROBE, 1));
    P.poly(pose === 'fan' ? [22, 146, 50, 146, 44, 151, 26, 151] : [44, 132, 48, 130, 52, 156, 46, 158], shift(ROBE, -1));
    P.poly(pose === 'fan' ? [178, 146, 150, 146, 156, 151, 174, 151] : [156, 132, 152, 130, 148, 156, 154, 158], shift(ROBE, -1));
    P.rim(-1, function (px, py, cur) { return px < 60 ? '#5F78C8' : cur; });
    P.rim(1, function (px, py, cur) { return px > 140 ? '#E8A868' : cur; });
    P.outline(INK);
    if (pose === 'fan') { P.rows(GRIP, HL, 64, 128); P.rows(GRIP, HR, 120, 128, true); }
    else { P.rows(FLAT, HL, 38, 163); P.rows(FLAT, HR, 145, 163, true); }
    return P;
  }

  /* one tongue of fire, any size; f picks one of four held shapes */
  var LEAN = [0, 0.16, -0.05, -0.18], TALL = [1, 0.86, 1.08, 0.92];
  function flame(w, h, f) {
    var P: any = grid(w + 6, h * 1.1 + 2), cx = P.w / 2, yb = P.h;
    [[1, 1, '#C23A2A'], [0.82, 0.86, '#F0742C'], [0.58, 0.62, '#FFB03C'], [0.3, 0.36, '#FFF0B0']].forEach(function (k: any) {
      var hw = w / 2 * k[0], hh = h * TALL[f] * k[1], l = LEAN[f] * w;
      P.poly(smooth([cx - hw * 0.6, yb, cx - hw, yb - hh * 0.3, cx - hw * 0.45 + l * 0.4, yb - hh * 0.62, cx + l, yb - hh, cx + hw * 0.5 + l * 0.3, yb - hh * 0.55, cx + hw, yb - hh * 0.26, cx + hw * 0.6, yb]), k[2]);
    });
    return P;
  }
  /* a coal fire is three tongues, the outer two out of step */
  function blaze(w, h, f) {
    var P = grid(w + 6, h * 1.1 + 2), a = flame(w * 0.5, h * 0.62, (f + 1) % 4), b = flame(w * 0.46, h * 0.5, (f + 3) % 4), c = flame(w * 0.66, h, f);
    P.paste(a, 1, P.h - a.h); P.paste(b, P.w - b.w - 1, P.h - b.h); P.paste(c, (P.w - c.w) >> 1, P.h - c.h);
    return P.bake();
  }
  function flames(w, h) { return [0, 1, 2, 3].map(function (f) { return flame(w, h, f).bake(); }); }

  /* ── the shop ── */
  var FIRE = [452, 112], CX = 320, TOP = 180, EDGE = 212;
  function vaultLight(x, y) {
    var dx = (x - FIRE[0]) / 1.35, dy = y - FIRE[1] + 6, t = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 225);
    return [0.32 + 0.6 * t, t * 1.02];
  }
  function chain(P, x, y0, y1) {
    var y;
    for (y = y0; y < y1; y++) P.rect(x + ((y >> 1) & 1), y, 1, 1, (y & 3) < 2 ? '#6A5A8A' : '#2E2149');
  }
  function herbs(P, x, y, h, R, seed) {
    var i, a, len;
    P.line(x, y - 14, x, y, '#8A5A22');
    P.rect(x - 2, y, 5, 3, GOLD[1]); P.rect(x - 2, y, 5, 1, GOLD[2]);
    for (i = 0; i < 7; i++) {
      a = (i - 3) * 0.17; len = h * (0.72 + 0.28 * hs(i, 1, seed));
      P.line(x, y + 3, x + a * len, y + len, R[0]);
    }
    for (i = 0; i < 26; i++) {
      a = (hs(i, 2, seed) - 0.5) * 1.05; len = h * (0.25 + 0.75 * hs(i, 3, seed));
      P.rect(x + a * len - 1, y + 3 + len * 0.95, 3, 2, R[a > 0.12 ? 2 : a > -0.2 ? 1 : 0]);
      if (a > 0.05) P.rect(x + a * len, y + 3 + len * 0.95, 2, 1, R[3]);
    }
  }
  function scroll(P, x, y, w, tie) {
    P.rect(x + 2, y, w - 4, 7, '#CDB184'); P.rect(x + 2, y, w - 4, 2, '#F2DEB2'); P.rect(x + 2, y + 5, w - 4, 2, '#8E6A52');
    P.disc(x + 2.5, y + 3.5, 2.5, 4, '#8E6A52'); P.disc(x + 2.5, y + 3.5, 1.4, 2.4, '#4E2E34');
    P.disc(x + w - 2, y + 3.5, 2.5, 4, '#F2DEB2'); P.disc(x + w - 2, y + 3.5, 1.4, 2.4, '#8E6A52');
    P.rect(x + (w >> 1) - 1, y, 3, 7, tie[1]); P.rect(x + (w >> 1), y + 2, 2, 3, tie[2]);
  }
  function crystal(P, x, yb, w, h, lean, R) {
    var m = x + w / 2 + lean, l = x + lean * 0.6, r = x + w + lean * 0.6, s = yb - h * 0.72;
    P.poly([x, yb, l, s, m, yb - h, r, s, x + w, yb], R[1]);
    P.poly([m, yb - h, r, s, x + w, yb, x + w * 0.62, yb, m + w * 0.1, s + 3], R[2]);
    P.poly([l, s, m, yb - h, m + w * 0.1, s + 3], R[2]);
    P.line(m, yb - h, r - 1, s, R[3]); P.line(m + w * 0.1, s + 3, x + w * 0.62, yb - 2, R[3]);
    P.line(x, yb - 1, l, s, R[0]);
  }
  function raven(P, x, yb) {
    P.poly([x + 2, yb - 7, x + 10, yb - 14, x + 13, yb - 6, x - 7, yb + 2], RAVEN[1]);
    P.poly([x + 2, yb - 7, x + 5, yb - 9, x - 3, yb + 1, x - 7, yb + 2], RAVEN[2]);
    P.poly(smooth([x + 7, yb - 5, x + 8, yb - 16, x + 15, yb - 24, x + 23, yb - 20, x + 24, yb - 10, x + 18, yb - 2, x + 11, yb - 1]), RAVEN[1]);
    P.poly(smooth([x + 15, yb - 21, x + 17, yb - 27, x + 22, yb - 31, x + 28, yb - 29, x + 27, yb - 21, x + 21, yb - 18]), RAVEN[1]);
    P.poly([x + 28, yb - 30, x + 38, yb - 25, x + 37, yb - 23, x + 28, yb - 24], '#4A4058'); P.poly([x + 28, yb - 30, x + 38, yb - 25, x + 30, yb - 27], '#8E8294');
    P.poly(smooth([x + 9, yb - 15, x + 16, yb - 19, x + 19, yb - 12, x + 14, yb - 5, x + 4, yb - 2, x + 8, yb - 9]), RAVEN[2]);
    P.line(x + 9, yb - 12, x + 14, yb - 16, RAVEN[3]); P.line(x + 8, yb - 8, x + 15, yb - 11, RAVEN[3]); P.line(x + 7, yb - 5, x + 13, yb - 7, RAVEN[3]);
    P.poly([x + 23, yb - 19, x + 24, yb - 11, x + 21, yb - 6, x + 22, yb - 13], '#7A5268');
    P.line(x + 20, yb - 30, x + 26, yb - 30, RAVEN[3]);
    P.disc(x + 25, yb - 27, 1.6, 1.6, '#FFB83A'); P.set(x + 25, yb - 27, INK);
    P.rect(x + 13, yb - 1, 2, 3, '#4A4058'); P.rect(x + 18, yb - 1, 2, 3, '#8E8294');
  }
  function coins(P, x, yb, n) {
    var i, y;
    for (i = 0; i < n; i++) {
      y = yb - 3 * (i + 1); P.rect(x + (i * 5 % 3) - 1, y, 11, 3, GOLD[1]); P.rect(x + (i * 5 % 3) - 1, y, 11, 1, GOLD[2]); P.rect(x + (i * 5 % 3) + 6, y, 3, 2, GOLD[3]); P.set(x + (i * 5 % 3) - 1, y, GOLD[0]);
    }
    P.rect(x, yb - 3 * n - 1, 9, 1, GOLD[3]);
  }
  function brazier(P, x, y) {
    var IR = ['#120C1C', '#2A2136', '#4A3A4E', '#8A5E58', '#E0905A'];
    P.poly([x - 5, y + 14, x + 5, y + 14, x + 4, y + 70, x - 4, y + 70], IR[1]); P.rect(x + 2, y + 14, 2, 56, IR[3]);
    P.poly([x - 24, y, x + 24, y, x + 17, y + 11, x + 6, y + 16, x - 6, y + 16, x - 17, y + 11], function (px, py) { return px > x + 14 ? IR[1] : px > x - 8 ? IR[2] : IR[1]; });
    P.rect(x - 26, y - 2, 52, 4, IR[2]); P.rect(x - 26, y - 2, 52, 1, IR[4]); P.rect(x - 26, y + 1, 52, 1, IR[0]);
    [-18, -7, 4, 15].forEach(function (d) { P.poly([x + d - 2, y - 2, x + d + 3, y - 2, x + d + 1, y - 8], IR[2]); P.set(x + d, y - 7, IR[3]); P.rect(x + d - 1, y + 3, 3, 5, '#C23A2A'); P.rect(x + d, y + 4, 1, 3, '#FFB03C'); });
    P.rect(x - 14, y - 4, 28, 2, '#C23A2A'); P.rect(x - 9, y - 4, 5, 2, '#FFB03C'); P.rect(x + 3, y - 4, 6, 2, '#FFB03C');
  }
  function archway(P) {
    var i, a, b, c, R, w = 104, h = 92, y0 = 104;
    function pt(r, t) { return [CX + (w + r) * Math.cos(t), y0 - (h + r) * Math.sin(t)]; }
    /* inside the niche the wall that faces the fire is the lit one */
    var N = grid(P.w, P.h);
    stones(N, CX - w, 0, CX + w, 200, function (x, y) { var t = Math.max(0, Math.min(1, 0.62 - (x - CX) / 260 - Math.abs(y - 90) / 420)); return [0.16 + 0.42 * t, 0.5]; }, 41);
    P.poly([CX - w, 200, CX - w, y0, CX + w, y0, CX + w, 200], function (x, y) { return N.at(x, y); });
    P.disc(CX, y0, w, h, function (x, y, cur) { return y < y0 ? N.at(x, y) : cur; });
    for (i = 0; i < 15; i++) {
      a = Math.PI * i / 15 + 0.012; b = Math.PI * (i + 1) / 15 - 0.012; c = (a + b) / 2;
      R = i < 9 ? WARM : DUSK;
      var p = [].concat(pt(0, a), pt(0, c), pt(0, b), pt(14, b), pt(14, c), pt(14, a)), v = i < 5 ? 4 : i < 9 ? 3 : 3;
      P.poly([].concat(pt(-3, a - 0.02), pt(-3, c), pt(-3, b + 0.02), pt(15, b + 0.02), pt(15, c), pt(15, a - 0.02)), INK);
      P.poly(p, R[v + (hs(i, 3, 5) > 0.6 ? 0 : 0)]);
      P.poly([].concat(pt(11, a), pt(11, c), pt(11, b), pt(14, b), pt(14, c), pt(14, a)), R[v + 1]);
      P.poly([].concat(pt(0, a), pt(0, c), pt(0, b), pt(2, b), pt(2, c), pt(2, a)), R[v - 1]);
    }
    for (i = 0; i < 6; i++) [-1, 1].forEach(function (s) {
      var x = s < 0 ? CX - w - 14 : CX + w, y = y0 + 1 + i * 15, V = s < 0 ? DUSK : WARM;
      P.rect(x - 1, y - 1, 18, 16, INK); P.rect(x, y, 15, 14, V[s < 0 ? 3 : 4]); P.rect(x, y, 15, 1, V[s < 0 ? 4 : 5]); P.rect(s < 0 ? x : x + 13, y, 2, 14, V[s < 0 ? 2 : 5]); P.rect(x, y + 13, 15, 1, V[2]);
    });
  }
  function vaultLayer() {
    var P = grid(640, 200), i, x;
    stones(P, 0, 0, 640, 200, vaultLight, 7);
    archway(P);
    moonWindow(P, 142, 36, 58, 88);
    raven(P, 150, 122);
    /* left shelves, moonlit side */
    shelf(P, 12, 86, 104); shelf(P, 12, 134, 104);
    tome(P, 18, 86, 7, 24, BLU); tome(P, 26, 86, 6, 21, RED); tome(P, 33, 86, 8, 26, VIO); tome(P, 42, 86, 6, 22, GRN); tome(P, 49, 86, 7, 20, RED, true);
    skull(P, 68, 72); vial(P, 90, 86, 12, 22, GRN);
    scroll(P, 16, 127, 26, RED); scroll(P, 20, 120, 26, BLU); vial(P, 50, 134, 13, 20, VIO); vial(P, 68, 134, 10, 26, RED); tome(P, 84, 134, 8, 22, GRN); tome(P, 93, 134, 7, 25, BLU);
    /* right shelves, firelit side */
    shelf(P, 506, 76, 122); shelf(P, 506, 128, 122);
    vial(P, 512, 76, 14, 26, RED); vial(P, 530, 76, 11, 20, GRN); vial(P, 545, 76, 15, 28, BLU); crystal(P, 572, 76, 9, 26, -3, VIO); crystal(P, 580, 76, 8, 18, 4, VIO); crystal(P, 566, 76, 6, 13, -4, VIO); tome(P, 596, 76, 8, 25, RED); tome(P, 605, 76, 7, 28, BLU); tome(P, 613, 76, 7, 22, GRN);
    tome(P, 512, 128, 8, 26, VIO); tome(P, 521, 128, 7, 23, RED); tome(P, 529, 128, 9, 28, GRN); scroll(P, 546, 121, 28, VIO); scroll(P, 550, 114, 24, RED); skull(P, 582, 114); vial(P, 604, 128, 14, 24, GRN);
    /* roof beam with its hooks */
    P.rect(0, 0, 640, 13, function (px, py) { var t = vaultLight(px, 40)[1]; return py < 9 ? WOOD[t > 0.55 ? 3 : 2] : py < 12 ? WOOD[t > 0.72 ? 5 : t > 0.45 ? 4 : 3] : WOOD[0]; });
    for (i = 0; i < 14; i++) P.rect(hs(i, 1, 9) * 620, 2 + (i % 3) * 3, 24 + hs(i, 2, 9) * 40, 1, WOOD[1]);
    for (x = 40; x < 640; x += 118) { P.rect(x, 0, 10, 15, '#2A2136'); P.rect(x + 8, 0, 2, 15, '#4A3A4E'); P.rect(x + 3, 5, 3, 3, '#8A5E58'); }
    herbs(P, 226, 24, 34, GRN, 1); herbs(P, 414, 26, 30, ['#3A1A3C', '#6E3A6A', '#A86A9A', '#E0A8C8'], 2);
    chain(P, 482, 13, 34); herbs(P, 482, 44, 26, ['#4A2C1A', '#8A5A22', '#C8944A', '#F2D27A'], 5);
    brazier(P, FIRE[0], FIRE[1]);
    return P;
  }
  function counterLayer() {
    var P = grid(640, 200), O = 170, i, x, y;
    function lit(px) { return Math.max(0, 1 - Math.abs(px - FIRE[0]) / 330); }
    /* the board: three long planks in perspective, warm pool under the fire */
    P.rect(0, TOP - O, 640, EDGE - TOP, function (px, py) {
      var v = py + O, row = v < 188 ? 0 : v < 198 ? 1 : 2, top = v === 188 || v === 198, ex = (px - FIRE[0] + 10) / 150, ey = (v - 190) / 20, e = ex * ex + ey * ey,
        k = 3 + (e < 0.4 ? 2 : e < 1.6 ? 1 : e > 6.5 ? -1 : 0) + (hs(row, Math.floor((px + row * 97) / 170), 5) > 0.6 ? 1 : 0);
      return WOOD[v === TOP ? Math.min(6, k + 1) : v === 187 || v === 197 ? 1 : top ? Math.min(6, k + 1) : Math.min(5, k)];
    });
    for (i = 0; i < 30; i++) { y = TOP - O + 3 + (i * 7) % 28; P.rect(hs(i, 4, 3) * 620, y, 14 + hs(i, 5, 3) * 44, 1, shift(WOOD, -1)); }
    /* bull-nosed lip, then the carved front */
    P.rect(0, EDGE - O, 640, 5, function (px, py) { var t = lit(px), r = py - EDGE + O; return WOOD[r === 0 ? (t > 0.62 ? 6 : t > 0.3 ? 5 : 4) : r < 3 ? (t > 0.62 ? 5 : 4) : r === 3 ? 3 : 0]; });
    P.rect(0, EDGE - O + 5, 640, 160, function (px, py) { return WOOD[py < EDGE - O + 8 ? 0 : lit(px) > 0.5 ? 3 : 2]; });
    for (x = -36; x < 640; x += 116) {
      P.rect(x, EDGE - O + 12, 104, 150, WOOD[1]); P.rect(x + 2, EDGE - O + 14, 102, 150, function (px) { return WOOD[lit(px) > 0.5 ? 4 : 3]; });
      P.rect(x + 4, EDGE - O + 16, 98, 150, WOOD[1]); P.rect(x + 6, EDGE - O + 18, 95, 150, function (px) { return WOOD[lit(px) > 0.6 ? 3 : 2]; });
    }
    P.rect(0, 348 - O, 640, 12, function (px, py) { return WOOD[py === 348 - O ? 5 : py < 352 - O ? 3 : 2]; });
    function sit(px, w, py) { P.rect(px, py - O, w, 2, shift(WOOD, -2)); }
    sit(238, 62, 194); sit(340, 62, 194);
    /* left: tomes and a skull with a candle, pot of scrolls, the crystal ball */
    sit(16, 58, 203); P.rect(20, 195 - O, 46, 8, BLU[1]); P.rect(20, 195 - O, 46, 1, BLU[2]); P.rect(62, 196 - O, 4, 6, '#CFC4BC'); P.rect(26, 195 - O, 2, 8, GOLD[2]); P.rect(54, 195 - O, 2, 8, GOLD[2]);
    P.rect(24, 188 - O, 40, 7, RED[1]); P.rect(24, 188 - O, 40, 1, RED[2]); P.rect(60, 189 - O, 4, 5, '#CFC4BC'); P.rect(30, 188 - O, 2, 7, GOLD[2]); P.rect(52, 188 - O, 2, 7, GOLD[2]);
    return P;
  }
  /* things that stand taller than the board, drawn over it */
  function waresLayer() {
    var P = grid(640, 90), O = 126;   /* y 126..216 */
    skull(P, 32, 174 - O);
    P.rect(36, 164 - O, 6, 10, '#E4CBB0'); P.rect(40, 164 - O, 2, 10, '#FFF0CC'); P.rect(35, 171 - O, 3, 6, '#E4CBB0'); P.rect(41, 172 - O, 2, 5, '#FFF0CC'); P.rect(38, 162 - O, 1, 2, '#3A2030');
    /* clay pot of scrolls */
    P.rect(92, 204 - O, 32, 2, WOOD[1]);
    [[96, 160, 90, 156], [104, 158, 101, 150], [112, 159, 114, 152], [118, 162, 124, 157]].forEach(function (q, n) {
      P.poly([q[0] - 3, 186 - O, q[2] - 3, q[3] - O, q[2] + 4, q[3] - O, q[0] + 4, 186 - O], n > 1 ? '#F2DEB2' : '#CDB184'); P.line(q[0] - 3, 186 - O, q[2] - 3, q[3] - O, '#8E6A52'); P.disc(q[2] + 0.5, q[3] - O, 4, 2.4, '#F2DEB2'); P.disc(q[2] + 0.5, q[3] - O, 2, 1.2, '#8E6A52');
    });
    P.poly(smooth([92, 184 - O, 90, 192 - O, 95, 203 - O, 108, 205 - O, 120, 203 - O, 126, 192 - O, 123, 184 - O, 108, 185 - O]), function (px) { return px < 98 ? '#4A2436' : px < 113 ? '#84404A' : '#B86450'; });
    P.rect(91, 180 - O, 34, 5, '#B86450'); P.rect(91, 180 - O, 34, 1, '#E8965E'); P.rect(91, 184 - O, 34, 1, '#4A2436');
    P.rows(['.g.g.g.g.g.', 'g.g.g.g.g.g'], { g: GOLD[2] }, 102, 192 - O);
    /* crystal ball */
    P.rect(158, 204 - O, 36, 2, WOOD[1]); P.poly([162, 204 - O, 168, 194 - O, 184, 194 - O, 190, 204 - O], GOLD[1]); P.poly([178, 194 - O, 184, 194 - O, 190, 204 - O, 182, 204 - O], GOLD[2]); P.rect(162, 203 - O, 28, 1, GOLD[0]); P.rect(166, 194 - O, 20, 2, GOLD[3]);
    P.disc(176, 179 - O, 17, 17, INK); P.disc(176, 179 - O, 16, 16, VIO[0]); P.disc(177, 181 - O, 13, 13, VIO[1]); P.disc(179, 184 - O, 9, 8, VIO[2]);
    P.poly(smooth([164, 178 - O, 172, 174 - O, 182, 178 - O, 189, 175 - O, 184, 182 - O, 172, 180 - O]), '#7A52B8'); P.rect(166, 169 - O, 4, 3, '#BCD0FF'); P.rect(164, 172 - O, 2, 4, '#BCD0FF'); P.rect(188, 186 - O, 2, 4, '#FFC890'); P.rect(186, 189 - O, 2, 2, '#FFC890');
    /* right: coins, scales, rack of vials, geode, raven on a skull-white stump */
    P.rect(416, 204 - O, 40, 2, WOOD[1]); coins(P, 418, 204 - O, 4); coins(P, 431, 206 - O, 7); coins(P, 445, 204 - O, 2);
    P.rect(480, 205 - O, 66, 2, WOOD[1]);
    P.rect(480, 199 - O, 66, 6, WOOD[4]); P.rect(480, 199 - O, 66, 1, WOOD[6]); P.rect(482, 182 - O, 3, 18, WOOD[3]); P.rect(541, 182 - O, 3, 18, WOOD[5]);
    vial(P, 487, 199 - O, 12, 27, GRN); vial(P, 502, 199 - O, 12, 31, RED); vial(P, 517, 199 - O, 12, 24, BLU); vial(P, 531, 199 - O, 10, 29, VIO);
    P.rect(480, 184 - O, 66, 3, WOOD[5]); P.rect(480, 184 - O, 66, 1, WOOD[6]);
    P.poly(smooth([566, 206 - O, 562, 196 - O, 574, 190 - O, 596, 188 - O, 616, 194 - O, 622, 204 - O, 608, 208 - O]), '#4A3A4E'); P.poly(smooth([566, 197 - O, 576, 191 - O, 592, 190 - O, 586, 194 - O, 572, 199 - O]), '#7B5762');
    return P;
  }
  function geode(P, x, yb) {
    crystal(P, x, yb, 10, 26, -8, BLU); crystal(P, x + 28, yb, 9, 24, 8, BLU); crystal(P, x + 8, yb + 2, 13, 42, -3, BLU); crystal(P, x + 20, yb + 2, 11, 32, 4, BLU); crystal(P, x + 4, yb + 4, 8, 16, -4, BLU);
  }
  /* dark walnut frame with brass thorn corners, and a deckled parchment: nine-slice art for the two DOM panels */
  function woodFrame() {
    var P = grid(48, 48), i;
    P.rect(0, 0, 48, 48, WOOD[0]); P.rect(1, 1, 46, 46, WOOD[4]); P.rect(1, 1, 46, 1, WOOD[6]); P.rect(1, 1, 1, 46, WOOD[5]); P.rect(46, 2, 1, 45, WOOD[2]); P.rect(2, 46, 45, 1, WOOD[2]);
    P.rect(3, 3, 42, 42, WOOD[3]); P.rect(6, 6, 36, 36, WOOD[1]); P.rect(7, 7, 35, 35, WOOD[5]); P.rect(7, 7, 34, 34, WOOD[1]); P.rect(8, 8, 32, 32, '#1C1018');
    for (i = 0; i < 4; i++) {
      var fx = i & 1, fy = i > 1;
      P.rows(['GGGGGGGGg.', 'Ggggggggd.', 'Gggdddd...', 'Ggdkk.....', 'GgdkGg....', 'Ggdkg.....', 'Ggd.......', 'Ggd.......', 'gd........', '..........'].map(function (r, n, all) { return fy ? all[9 - n] : r; }), { G: GOLD[3], g: GOLD[2], d: GOLD[1], k: INK }, fx ? 38 : 0, fy ? 38 : 0, fx);
    }
    return P;
  }
  function parchFrame() {
    var P = grid(48, 48), i, n, cut = [1, 1, 0, 0, 0, 1, 2, 2, 1, 1, 0, 1];
    P.rect(0, 0, 48, 48, '#E6D3AA'); P.rect(9, 9, 30, 30, '#EAD9B2');
    for (i = 0; i < 48; i++) {
      n = cut[(i >> 2) % 12];
      P.rect(i, 0, 1, n + 1, WOOD[0]); P.rect(i, n + 1, 1, 2, '#F8ECCB');
      n = cut[((i >> 2) + 5) % 12];
      P.rect(i, 47 - n, 1, n + 1, WOOD[0]); P.rect(i, 45 - n, 1, 2, '#9C7656'); P.rect(i, 43 - n, 1, 2, '#CBAE7E');
    }
    for (i = 3; i < 44; i++) {
      n = cut[((i >> 2) + 3) % 12];
      P.rect(0, i, n + 1, 1, WOOD[0]); P.rect(n + 1, i, 2, 1, '#F2E2BA');
      n = cut[((i >> 2) + 8) % 12];
      P.rect(47 - n, i, n + 1, 1, WOOD[0]); P.rect(45 - n, i, 2, 1, '#9C7656'); P.rect(43 - n, i, 2, 1, '#CBAE7E');
    }
    return P;
  }
  /* faded house mark in the paper, and the wax seal on its corner */
  function mark() {
    var P = grid(76, 76), i, a, c = '#DCC596';
    P.disc(38, 38, 27, 27, c); P.disc(47, 34, 22, 22, function () { return '#EAD9B2'; });
    for (i = 0; i < 16; i++) {
      a = i * Math.PI / 8;
      P.poly([38 + 31 * Math.cos(a - 0.09), 38 + 31 * Math.sin(a - 0.09), 38 + 38 * Math.cos(a + 0.06), 38 + 38 * Math.sin(a + 0.06), 38 + 31 * Math.cos(a + 0.12), 38 + 31 * Math.sin(a + 0.12)], c);
    }
    P.rows(['...c...', '...c...', '...c...', 'ccccccc', '...c...', '...c...', '...c...'], { c: c }, 46, 31);
    return P;
  }
  function seal() {
    var P = grid(26, 28);
    P.poly([5, 14, 11, 14, 9, 28, 6, 24, 2, 26], RED[0]); P.poly([14, 14, 20, 14, 23, 26, 19, 23, 15, 27], RED[1]);
    P.poly(smooth([3, 9, 6, 3, 12, 1, 20, 3, 24, 9, 23, 16, 18, 21, 10, 21, 4, 17]), RED[0]);
    P.poly(smooth([4, 9, 7, 4, 12, 2, 19, 4, 22, 9, 21, 14, 16, 18, 10, 19, 5, 15]), RED[1]);
    P.disc(12.5, 10.5, 6, 6, RED[0]); P.disc(12, 10, 5, 5, RED[2]); P.disc(14.5, 9, 4, 4, RED[1]); P.rect(7, 5, 4, 1, RED[2]); P.rect(6, 6, 2, 2, RED[3]);
    return P;
  }
  function url(P) {
    var c = P.bake();
    try { return c && c.toDataURL ? 'url(' + c.toDataURL('image/png') + ')' : 'none'; } catch (e) { return 'none'; }
  }
  /* the shop fills the frame: canvas under everything, sign, plaque and the two panels laid on the counter front */
  function skin() {
    var st = document.createElement('style'), wood = url(woodFrame()), parch = url(parchFrame());
    st.textContent =
      '#mage{--px:max(calc(100vw / 640),calc(100vh / 360));background:#0F0A1C;overflow:hidden}' +
      '#mage .mage__art{position:absolute;inset:0;max-height:none;aspect-ratio:auto;margin:0;border:0;background:#0F0A1C}' +
      '#mage .mage__art canvas{object-fit:cover;object-position:50% 100%;background:#0F0A1C}' +
      '#mage .mage__head{position:absolute;left:0;right:0;top:0;z-index:1;padding:0 calc(var(--px) * 10);align-items:flex-start}' +
      '#mage .mage__name,#mage .mage__sub{box-sizing:border-box;border:calc(var(--px) * 9) solid transparent;border-image:' + wood + ' 9 fill / calc(var(--px) * 9) stretch;image-rendering:pixelated;margin-top:calc(var(--px) * 9)}' +
      '#mage .mage__name{padding:0 calc(var(--px) * 3);line-height:1}' +
      '#mage .mage__sub{color:#D8C8EC;padding:0 calc(var(--px) * 2)}' +
      '#mage .mage__dock{position:absolute;z-index:1;left:calc(var(--px) * 10);right:calc(var(--px) * 10);bottom:calc(var(--px) * 8);height:calc(var(--px) * 122);padding:0;gap:calc(var(--px) * 8)}' +
      '#mage .mage__menu,#mage .mage__box{box-sizing:border-box;border:calc(var(--px) * 9) solid transparent;padding:calc(var(--px) * 2) calc(var(--px) * 4);image-rendering:pixelated;scrollbar-color:#8A5A22 #1C1018;scrollbar-width:thin}' +
      '#mage .mage__menu{border-image:' + wood + ' 9 fill / calc(var(--px) * 9) stretch}' +
      '#mage .mage__box{border-image:' + parch + ' 9 fill / calc(var(--px) * 9) round;padding:calc(var(--px) * 4) calc(var(--px) * 6)}' +
      '#mage .mage__say{color:#2A1426;position:relative}' +
      '#mage .mage__box::before{content:"";position:absolute;right:calc(var(--px) * 34);top:calc(var(--px) * 16);width:calc(var(--px) * 76);height:calc(var(--px) * 76);background:' + url(mark()) + ' 0 0 / 100% 100% no-repeat;image-rendering:pixelated}' +
      '#mage .mage__box::after{content:"";position:absolute;right:calc(var(--px) * 10);bottom:calc(var(--px) * 2);width:calc(var(--px) * 26);height:calc(var(--px) * 28);background:' + url(seal()) + ' 0 0 / 100% 100% no-repeat;image-rendering:pixelated}' +
      '#mage .mage__keys{position:relative;margin-right:calc(var(--px) * 20);color:#5A3444;border-top-color:#A88460}' +
      '#mage .mage__keys kbd{color:#6E1430;border-color:#8E6A52}' +
      '#mage .mage__gold{position:sticky;bottom:calc(var(--px) * -2);margin-top:8px;padding-bottom:4px;background:#1C1018;border-top-color:#5A3418}' +
      '#mage .mage__p{margin-left:auto}#mage .mage__row{padding-right:8px}#mage .mage__row .shopkit__fx{flex:1 1 100%}' +
      '#mage .shopkit__test{background:#2A1A14;border-color:#8A5A22}';
    document.head.appendChild(st);
  }

  function build() {
    var W;
    if (art) return art;
    W = waresLayer(); geode(W, 574, 74);
    art = {
      bg: vaultLayer().bake(), body: mageBody().bake(), arms: mageArms('rest').bake(),
      counter: counterLayer().bake(), wares: W.bake(), eyes: {}, big: [0, 1, 2, 3].map(function (n) { return blaze(40, 42, n); }), small: flames(5, 11),
      swirl: [0, 1, 2].map(function (n) {
        var P = grid(22, 14);
        P.poly(smooth(n === 0 ? [2, 8, 8, 4, 15, 7, 20, 5, 16, 11, 8, 10] : n === 1 ? [2, 5, 9, 7, 14, 4, 20, 7, 15, 9, 7, 11] : [3, 10, 7, 6, 14, 9, 19, 8, 14, 12, 8, 12]), VIO[2]);
        P.rect(8 + n * 2, 7 + (n & 1), 4, 1, VIO[3]);
        return P.bake();
      })
    };
    Object.keys(EYES).forEach(function (id) { art.eyes[id] = mageEyes(id).bake(); });
    return art;
  }

  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('mage');
    var a = build(), i, bob, still = reduced(), look, f, y, op, hot;
    var sId = seq ? PHASES[seq.i] : null, sP = seq ? phaseP() : 0, lunge = 0;
    stage.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    bob = still ? 0 : (Math.floor(clock / 900) % 2);
    if (sId === 'react' && !still) lunge = sP < 0.4 ? -3 : (sP < 0.75 ? 3 : 0);
    function rect(x, y, w, h, col, alpha?, to?) {
      var shape = new pixi.Graphics();
      shape.rect(x | 0, y | 0, w | 0, h | 0).fill({ color: col, alpha: alpha === undefined ? 1 : alpha });
      (to || stage).addChild(shape);
    }
    function image(key, source, x, y, to?) {
      var texture, sprite;
      if (!source) return null;
      texture = gfx.texture('mage/' + key, function () { return source; });
      texture.source.scaleMode = 'nearest';
      sprite = new pixi.Sprite(texture);
      sprite.position.set(x, y);
      (to || stage).addChild(sprite);
      return sprite;
    }
    if (!a.bg) { rect(0, 0, 640, 360, '#1C1814'); gfx.present('mage', ctx.canvas); return; }
    image('bg', a.bg, 0, 0);
    f = still ? 0 : Math.floor(clock / 140) % 4;
    if (!still && clock % 5300 > 5170) rect(174, 94, 3, 3, RAVEN[1]);
    image('big/' + f, a.big[f], FIRE[0] - 23, FIRE[1] - 50);
    image('body', a.body, CX - 100 + lunge, 20 + bob);
    look = seq ? 'wide' : !still && clock % 4200 > 4070 ? 'shut' : mood;
    image('eyes/' + look, a.eyes[look], CX - 22 + lunge, 92 + bob);
    image('counter', a.counter, 0, 170);
    image('wares', a.wares, 0, 126);
    i = still ? 0 : Math.floor(clock / 420) % 3;
    image('swirl/' + i, a.swirl[i], 166, 174);
    image('arms', a.arms, CX - 100 + lunge, 20);
    f = still ? 0 : Math.floor(clock / 170) % 4;
    image('small/' + f, a.small[f], 33, 149);
    /* embers climb out of the fire basket, one art px a step */
    for (i = 0; i < 4; i++) {
      y = still ? i * 9 : (Math.floor(clock / 90) + i * 13) % 52;
      rect(FIRE[0] - 13 + i * 8 + ((y >> 3) + i) % 3, FIRE[1] - 26 - y, y < 26 ? 2 : 1, y < 26 ? 2 : 1, y < 34 ? '#FFD060' : '#C23A2A');
    }
    if (sId === 'cast' && NEU.fxBurstPixi) {
      NEU.fxBurstPixi(stage, 'fxGigBrim', ORB_A.x, ORB_A.y - 12, Math.min(1, sP * 1.15), 2);
    } else if (sId === 'travel') {
      for (i = 6; i >= 1; i--) {
        op = qbezPt(Math.max(0, sP - i * 0.055));
        rect(op.x - 3 + (i >> 1), op.y - 3 + (i >> 1), 8 - i, 8 - i, i > 3 ? '#7A1230' : '#D8303A');
      }
      op = qbezPt(sP);
      rect(op.x - 5, op.y - 3, 11, 7, '#D8303A'); rect(op.x - 3, op.y - 5, 7, 11, '#D8303A');
      rect(op.x - 3, op.y - 2, 7, 5, '#FF6A2A'); rect(op.x - 2, op.y - 3, 5, 7, '#FF6A2A');
      rect(op.x - 1, op.y - 1, 3, 3, '#FFF0B0');
    } else if (sId === 'react') {
      /* the red flinch is one box, cut to his own outline */
      hot = new pixi.Container();
      hot.position.set(CX - 100 - 136 * 3.6, 20 - 48 * 2.2); hot.scale.set(3.6, 2.2);
      rect(136 + lunge, 48, 56, 88, '#FF2A1A', sP < 0.35 ? 0.55 : 0.28, hot);
      stage.addChild(hot);
      hot.mask = image('body', a.body, CX - 100 + lunge, 20 + bob);
      if (NEU.fxBurstPixi) NEU.fxBurstPixi(stage, 'fxGigBrim', ORB_B.x, ORB_B.y, Math.min(1, sP * 1.3), 2);
    }
    gfx.present('mage', ctx.canvas);
  }

  function draw() {
    if (!context() || !NEU.gfx) return;
    drawPixi();
  }

  function catalog() {
    var all, out, i, it;
    all = (NEU.items && NEU.items.all) ? NEU.items.all : [];
    out = [];
    for (i = 0; i < all.length; i++) {
      it = all[i];
      if (KINDS[it.kind] && it.price > 0) out.push(it);
    }
    return out;
  }

  function sellable() {
    var ids, out, i, def;
    if (!NEU.save || !NEU.items || !NEU.items.get) return [];
    ids = NEU.save.items();
    out = [];
    for (i = 0; i < ids.length; i++) {
      def = NEU.items.get(ids[i]);
      if (def && KINDS[def.kind] && def.sell > 0 && !isEquipped(def.id)) out.push(def);
    }
    return out;
  }

  function isEquipped(id) {
    var eq, k;
    if (!NEU.save || !NEU.save.data) return false;
    eq = NEU.save.data.equip || {};
    for (k in eq) if (eq[k] === id) return true;
    return false;
  }

  function rows() {
    var list, out, i, it;
    if (mode === 'buy') {
      list = catalog();
      out = [];
      for (i = 0; i < list.length; i++) {
        it = list[i];
        out.push({ id: it.id, label: it.name, price: it.price });
      }
      return out;
    }
    if (mode === 'sell') {
      list = sellable();
      out = [];
      for (i = 0; i < list.length; i++) {
        it = list[i];
        out.push({ id: it.id, label: it.name, price: it.sell });
      }
      return out;
    }
    if (mode === 'talk') {
      out = [];
      for (i = 0; i < TOPICS.length; i++) out.push({ id: TOPICS[i].n, label: TOPICS[i].label });
      return out;
    }
    return [
      { id: 'buy', label: 'BUY' },
      { id: 'sell', label: 'SELL' },
      { id: 'talk', label: 'TALK' },
      { id: 'exit', label: 'EXIT' }
    ];
  }

  function render() {
    var list, i, b, name, price, row;
    if (!menuEl) return;
    list = rows();
    if (!list.length) sel = 0;
    else {
      if (sel >= list.length) sel = 0;
      if (sel < 0) sel = list.length - 1;
    }
    menuEl.innerHTML = '';
    for (i = 0; i < list.length; i++) {
      row = list[i];
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'mage__row' + (i === sel ? ' is-sel' : '');
      b.setAttribute('role', 'option');
      if (i === sel) b.setAttribute('aria-selected', 'true');
      name = document.createElement('span');
      name.textContent = row.label;
      b.appendChild(name);
      if (row.price != null) {
        price = document.createElement('span');
        price.className = 'mage__p';
        price.textContent = row.price + 'g';
        b.appendChild(price);
      }
      (function (n) {
        b.addEventListener('click', function () { if (seq) return; sel = n; render(); confirm(); });
      })(i);
      /* Same shop component as the stall, so icons, prices, effects and
         TEST controls read the same way at both merchants. */
      if (NEU.shopkit && (mode === 'buy' || mode === 'sell')) NEU.shopkit.decorate(b, row, mode, { prefix: '* ' });
      menuEl.appendChild(b);
    }
    /* the purse, always on the menu: you cannot shop blind */
    price = document.createElement('div');
    price.className = 'mage__gold';
    price.textContent = (NEU.save ? NEU.save.coins() : 0) + 'g';
    menuEl.appendChild(price);
    b = menuEl.children[sel];
    if (sel && b && b.scrollIntoView) b.scrollIntoView({ block: 'center' });
  }

  function buy(id) {
    var def = NEU.items && NEU.items.get ? NEU.items.get(id) : null;
    /* The mage stocks melee/ranged/spell/heal only. shopkit.buy also knows
       the stall's free Recall Potion, which must never be sold here. */
    if (!def || !KINDS[def.kind] || !(def.price > 0)) return false;
    if (!NEU.shopkit) return false;
    if (!NEU.shopkit.buy(id)) {
      say(NEU.save && def && NEU.save.coins() < def.price ? '* not enough coins.' : '* you already carry that.', 'glare');
      return false;
    }
    say('* bought. ' + (def ? def.name : id) + '.', 'glad');
    return true;
  }

  function sell(id) {
    var def = NEU.items && NEU.items.get ? NEU.items.get(id) : null;
    if (!def || !KINDS[def.kind]) return false;
    if (!NEU.shopkit) return false;
    if (isEquipped(id)) { say('* equipped. unequip first.', 'glare'); return false; }
    if (!NEU.shopkit.sell(id)) { say('* nothing to sell.', 'glare'); return false; }
    say('* sold. ' + (def ? (def.sell || 0) : 0) + ' coins.', 'glad');
    return true;
  }

  function talkTopic(n) {
    var i, t, key, seen;
    t = null;
    for (i = 0; i < TOPICS.length; i++) if (TOPICS[i].n === n) t = TOPICS[i];
    if (!t || !NEU.save) return;
    key = 'mage_talk_' + n;
    seen = NEU.save.flagged(key);
    NEU.save.flag(key, true);
    say(seen ? t.again : t.first);
  }

  function exitAction() {
    if (NEU.save && !NEU.save.flagged('mage_warned')) {
      NEU.save.flag('mage_warned', true);
      say(WARN, 'glare');
      return;
    }
    close();
  }

  function confirm() {
    var list, row;
    list = rows();
    if (!list.length) {
      mode = 'main';
      sel = 0;
      say('* nothing there.');
      render();
      return;
    }
    row = list[sel];
    if (!row) return;
    if (mode === 'main') {
      if (row.id === 'buy') { mode = 'buy'; sel = 0; say('* what will you buy?'); render(); return; }
      if (row.id === 'sell') { mode = 'sell'; sel = 0; say('* what will you sell?'); render(); return; }
      if (row.id === 'talk') { mode = 'talk'; sel = 0; say('* speak, then.'); render(); return; }
      exitAction();
      return;
    }
    if (mode === 'buy') { buy(row.id); render(); return; }
    if (mode === 'sell') { sell(row.id); render(); return; }
    if (mode === 'talk') talkTopic(row.id);
  }

  function move(d) {
    var n = rows().length;
    if (!n) return;
    sel = (sel + d + n) % n;
    render();
  }

  function unstack() {
    var i;
    if (!NEU.kernel || !NEU.kernel.stack) return;
    i = NEU.kernel.stack.indexOf('mage');
    if (i >= 0) NEU.kernel.stack.splice(i, 1);
  }

  function open() {
    var beaten, met;
    active = true;
    seq = null;
    if (warnEl) warnEl.hidden = true;
    if (api) api.active = true;
    NEU.activeMinigame = 'mage';
    dbgLog('mage','open scene=mage');
    wrap.hidden = false;
    if (NEU.kernel) NEU.kernel.push('mage');
    mode = 'main';
    sel = 0;
    beaten = NEU.save && NEU.save.flagged('mage_beaten');
    met = NEU.save && NEU.save.flagged('mage_met');
    if (NEU.save && !met) NEU.save.flag('mage_met', true);
    if (beaten) say('* you again. the cards remember you.', 'glare');
    else if (met) say('* you return. the shelves have not moved.');
    else say('* a stone shop. the mage waits.');
    var persona = document.getElementById('magePersona');
    if (persona) persona.textContent = beaten ? 'he sells. you buy. he remembers the cards.' :
      met ? 'still shelves. still dust. he still sells.' : 'a stone shop, and the cards';
    render();
    draw();
  }

  function close() {
    if (active) dbgLog('mage','close scene=mage');
    if (NEU.gfx) NEU.gfx.release('mage');
    active = false;
    seq = null;
    if (warnEl) warnEl.hidden = true;
    if (api) api.active = false;
    if (NEU.activeMinigame === 'mage') NEU.activeMinigame = null;
    wrap.hidden = true;
    mode = 'main';
    sel = 0;
    unstack();
  }

  function phaseMs(i) { return (reduced() ? PHASE_MS_CALM : PHASE_MS)[i]; }
  function phaseP() { return seq ? Math.min(1, seq.t / phaseMs(seq.i)) : 0; }
  function qbezPt(p) {
    var u = 1 - p;
    return {
      x: u * u * ORB_A.x + 2 * u * p * ORB_C.x + p * p * ORB_B.x,
      y: u * u * ORB_A.y + 2 * u * p * ORB_C.y + p * p * ORB_B.y
    };
  }
  function sfx(name) { if (NEU.sfx && NEU.sfx[name]) NEU.sfx[name](); }

  function seqEnter() {
    var id = PHASES[seq.i];
    if (id === 'cast') sfx('whoosh');
    else if (id === 'react') sfx('snap');
    else if (id === 'warn') {
      if (warnEl) warnEl.hidden = false;
      sfx('stinger');
    }
  }

  function seqTick(dt) {
    var guard = 0;
    if (!seq) return;
    seq.t += dt;
    while (seq && seq.t >= phaseMs(seq.i) && guard++ < 8) {
      seq.t -= phaseMs(seq.i);
      seq.i++;
      if (seq.i >= PHASES.length) { finishSeq(); return; }
      seqEnter();
    }
  }

  function finishSeq() {
    var snapC = NEU.kernel && NEU.kernel.bridge ? NEU.kernel.bridge() : null;
    seq = null;
    if (warnEl) warnEl.hidden = true;
    close();
    if (NEU.cards && NEU.cards.open) {
      if (NEU.engineTrans && NEU.engineTrans.enterMode) NEU.engineTrans.enterMode('mode:cards', function () { NEU.cards.open(); }, { before: snapC });
      else NEU.cards.open();
    }
  }

  function provoke() {
    if (!active || seq) return;
    seq = { i: 0, t: 0 };
    seqEnter();
  }

  function tick(dt) {
    if (!active) return;
    if (dt !== dt || dt < 0) dt = 0;
    /* a stalled frame must not swallow a whole beat: the warning has to
       be on screen for at least a few drawn frames */
    seqTick(Math.min(dt, 100));
    if (!active) return;
    if (!reduced()) clock += dt;
    if (!reduced() && shown < full.length) {
      shown += dt * 30 / 1000;
      if (shown > full.length) shown = full.length;
      paintSay();
    }
    draw();
  }

  addEventListener('keydown', function (e) {
    var k, r;
    if (!active || wrap.hidden) return;
    if (NEU.kernel && NEU.kernel.current() !== 'mage') return;
    r = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (r.swallow) return;
    k = r.to;
    /* the cast cinematic owns the room until the cards take over */
    if (seq) { e.preventDefault(); return; }
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { move(-1); e.preventDefault(); return; }
    if (k === 'ArrowDown' || k === 's' || k === 'S') { move(1); e.preventDefault(); return; }
    if (k === 'Escape') {
      e.preventDefault();
      if (mode !== 'main') { mode = 'main'; sel = 0; render(); return; }
      exitAction();
      return;
    }
    if (k === 'Enter' || k === 'z' || k === 'Z') {
      e.preventDefault();
      if (Math.floor(shown) < full.length) { shown = full.length; paintSay(); return; }
      /* a held key auto-repeats: one press, one confirm, never a drained purse */
      if (!e.repeat) confirm();
    }
    /* X goes back one menu level; on the top menu it leaves, like Esc's exit */
    if (k === 'x' || k === 'X') {
      e.preventDefault();
      if (mode !== 'main') { mode = 'main'; sel = 0; render(); return; }
      exitAction();
      return;
    }
    /* C or spell cast: brimstone at the mage -> the cast plays out, then the duel */
    if (k === 'c' || k === 'C') {
      e.preventDefault();
      provoke();
      return;
    }
  });

  api = {
    open: open, close: close, provoke: provoke, buy: buy, sell: sell, tick: tick,
    running: function () { return active; },
    phase: function () { return seq ? PHASES[seq.i] : null; },
    orb: function () {
      if (!seq || PHASES[seq.i] !== 'travel') return null;
      return qbezPt(phaseP());
    },
    active: false
  };
  NEU.mageArt = {
    grid: grid, bake: bake, hs: hs, pick: pick, shift: shift, smooth: smooth, mirror: mirror, stones: stones, vial: vial, tome: tome, skull: skull,
    candle: candle, shelf: shelf, window: moonWindow, raven: raven, flames: flames, body: mageBody, eyes: mageEyes, arms: mageArms, EYES: EYES,
    ramp: { ROBE: ROBE, HAT: HAT, GOLD: GOLD, WOOD: WOOD, SKIN: SKIN, HAIR: HAIR, RED: RED, GRN: GRN, BLU: BLU, VIO: VIO, BONE: BONE, RAVEN: RAVEN, COOL: COOL, DUSK: DUSK, WARM: WARM }
  };
  NEU.mage = api;
  if (NEU.kernel) NEU.kernel.register('mage', {
    tick: tick, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'mage' ? NEU.gfx.snapshot() : (ctx ? ctx.canvas : document.getElementById('mageCanvas')); },
    running: function () { return active; }
  });
})();
