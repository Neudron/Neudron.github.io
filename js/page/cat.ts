/* ═══════════════════════════════════════════════════════════════════
   neu — the cat that comes down the page with you.

   The sky and its moon stand still. The cat sleeps on the moon until the
   page is scrolled; then it goes from window to window: it runs along the
   top of one, drops round the corner, hangs from the bottom edge by its
   front paws, and lets go when the next one is in reach. At the foot of the
   page it sits on a gravestone. Scrolling up, it climbs back the same way.

   Where it wants to be is a pure function of the scroll (want). How it gets
   there is its own business: it runs, it leaps, it lands. On a window it is
   positioned in the page, not on the screen, so the browser scrolls the two
   together and they cannot come apart.

   The cat is a button. Stroke it with the pointer, or press Enter.

   Everything is drawn in art px of S screen px (stars.js picks S).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {}, sky = NEU.stars;
  if (!sky || !sky.bake) return;
  var reduce = NEU.motion ? NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (NEU.motion) NEU.motion.on(function (r) { reduce = r; fresh = true; });

  /* ── the cat's bones ────────────────────────────────────────────────
     x runs along the back, y is up from the ground (so negative), in art px,
     facing right. feet: near hind, far hind, near fore, far fore. arch lifts
     the middle of the back, mid moves where. */
  var HEAD = ['.#.....#.', '.##...##.', '.#######.', '#########', '#########', '#########', '.###k###.', '..#####..'],
    EARS: any = { up: HEAD, flick: ['.........', '.#....##.'].concat(HEAD.slice(2)), pressed: ['.........', '##.....##'].concat(HEAD.slice(2)), flat: ['.........', '.........', '#.#####.#'].concat(HEAD.slice(3)) },
    SIT = ['....######..', '...#######..', '..#########.', '.##########.', '.##########.', '####k######.', '###k######..', '###k####.##.', '####k###.##.', '.#######k###'];
  var GW = 88, GH = 52, OX = 44, OY = 38;   /* the canvas, and where the ground under the cat's middle is */
  var BW = 48, BH = 36, BX = 24, BY = 30;   /* the same for a body on its own */
  var R = 20;                               /* the moon's radius */
  var RUN = [   /* a gallop: hip, shoulder, how far the back arches, feet, head (left, top) */
    { hip: [-5, -9], sh: [4, -8.5], arch: 2.4, feet: [[2, -2], [0, -2.6], [1, -2], [3, -3]], head: [4, -16] },          /* gathered, off the ground */
    { hip: [-6, -7.5], sh: [4, -9], arch: 1, feet: [[-1, 0], [-3, 0], [9, -4], [7, -5]], head: [4, -17] },             /* hind feet land */
    { hip: [-6, -8], sh: [5, -9.5], arch: 0, feet: [[-8, 0], [-10, 0], [12, -5], [10, -6]], head: [5, -17] },          /* and push */
    { hip: [-6, -8.5], sh: [5, -8.5], arch: -0.6, feet: [[-13, -4], [-11, -5.5], [13, -3], [11, -4.5]], head: [6, -16] },   /* stretched, off the ground */
    { hip: [-6, -9], sh: [5, -7.5], arch: 0, feet: [[-12, -5], [-9, -6], [9, 0], [7, 0]], head: [6, -15] },            /* fore feet land */
    { hip: [-5, -10], sh: [4, -7.5], arch: 1.6, feet: [[-3, -4], [-6, -5], [2, 0], [0, 0]], head: [5, -15] }            /* hind end swings through */
  ];
  var POSE: any = {
    stand: { hip: [-5, -8], sh: [4.5, -8.2], arch: 0.3, feet: [[-5, 0], [-7, 0], [5, 0], [7, 0]], head: [4, -16] },
    half: { hip: [-4, -5], sh: [3, -8.6], arch: 0.4, feet: [[-1, 0], [-3, 0], [5, 0], [3, 0]], head: [1, -17] },
    crouch: { hip: [-5, -4.6], sh: [4, -4.4], arch: 0.6, feet: [[-4, 0], [-7, 0], [6, 0], [4, 0]], head: [3, -11] },
    wind: { hip: [-6, -5.8], sh: [3, -4.2], arch: 0.4, feet: [[-4, 0], [-7, 0], [5, 0], [3, 0]], head: [2, -11] },
    skid: { hip: [-6, -5], sh: [2.5, -8.6], arch: 0.6, feet: [[-1, 0], [-3, 0], [10, 0], [8, 0]], head: [0, -17] },
    up: { hip: [-5, -6.5], sh: [4, -12], arch: 0, feet: [[-10, 0], [-8, -1], [10, -15], [8, -16]], head: [4, -20] },
    up2: { hip: [-5, -6.8], sh: [4, -11.6], arch: 0.4, feet: [[-7, -0.5], [-10, -2], [9, -17], [10, -13]], head: [4, -20] },
    down: { hip: [-4, -12], sh: [5, -8], arch: 0.6, feet: [[-10, -11], [-8, -13], [9, -1], [7, -2]], head: [6, -15] },
    splay: { hip: [-5, -8], sh: [5, -8.5], arch: 1.2, feet: [[-12, -4], [-8, -1], [12, -5], [8, -2]], head: [2, -17] },
    splay2: { hip: [-5, -8], sh: [5, -8.5], arch: 1.6, feet: [[-9, -0.5], [-12, -6], [9, -1], [12, -7]], head: [2, -17] },
    bow: { hip: [-5, -9], sh: [4, -4], arch: -0.6, feet: [[-5, 0], [-7, 0], [12, 0], [10, 0]], head: [4, -10] },
    side: { hip: [-6, -3.2], sh: [4, -3.2], arch: 0.4, feet: [[-1, -0.8], [-3, -2], [10, -0.8], [11, -3]], head: [5, -9] }
  };
  function walk(ph) {   /* four beats: near hind, near fore, far hind, far fore; each foot is down for 62 % of the step */
    var lag = [0, 0.5, 0.25, 0.75], feet = [], i, q, s, x;
    for (i = 0; i < 4; i++) {
      q = (ph + 1 - lag[i]) % 1; x = i < 2 ? -5.5 : 5.5;
      if (q < 0.62) feet.push([x + 3.2 - 6.4 * q / 0.62, 0]);
      else { s = (q - 0.62) / 0.38; feet.push([x - 3.2 + 6.4 * s * s * (3 - 2 * s), -2.4 * Math.sin(Math.PI * s)]); }
    }
    q = Math.sin(ph * 12.566) > 0.3 ? 1 : 0;
    return { hip: [-5, -7.6 - q], sh: [4.5, -7.8 - q], arch: 0.3, feet: feet, head: [4, -15 - q] };
  }
  /* a two-bone leg; hocks and elbows both point back */
  function joint(ax, ay, bx, by, a, b) {
    var dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), a + b - 0.01) || 0.01, k = (a * a - b * b + d * d) / (2 * d), e = Math.sqrt(Math.max(0, a * a - k * k));
    return [ax + dx / d * k - dy / d * e, ay + dy / d * k + dx / d * e];
  }
  function sag(x) { return R - Math.sqrt(R * R - Math.min(x * x, R * R * 0.8)); }   /* how far the moon falls away under a foot */
  function stroked(q, i) {   /* the back follows the hand: q is where the hand is, from the rump (-2) to the head (2) */
    var a = q / 2, t = i & 1 ? 1.4 : 0, u = i & 1 ? 0 : 1.4;   /* and it treads with its hind feet */
    return { hip: [-5, -9.2 + a * 1.7], sh: [4, -8 - a * 1.2], arch: 1.7 - Math.abs(a) * 0.6, mid: a * 3, feet: [[-5, -t], [-7, -u], [5, 0], [7, 0]], head: [4 + (q > 0 ? 1 : 0), -15.4 - a * 2] };
  }
  function belly(i) {   /* on its back, paws in the air, wriggling */
    var w = [0, 1, 0, -1][i], a = [0, 1.6, 2.4, 1][i], b = [2.2, 0.8, 0, 1.6][i];
    return { hip: [-6 + w, -3.2], sh: [4 - w, -3.4], arch: 0.3, feet: [[-7 + w, -10 + a], [-3 + w, -9.4 + b], [3 - w, -11 + b], [7 - w, -10 + a]], head: [6 - w, -7.4] };
  }
  function dangle(a, i) {   /* held up by the front paws, swinging about them; a in steps of 6 degrees, i a kick of the hind feet */
    var c = Math.cos(a * 0.105), s = Math.sin(a * 0.105);
    function sw(x, y) { return [x * c - (y + 27) * s, (y + 27) * c + x * s - 27]; }
    var h = sw(0, -17.5);
    return { hip: sw(0, -7.5), sh: h, arch: 0, fat: 1, feet: [sw(4, i === 1 ? -3.4 : 0.4), sw(-4, i === 2 ? -3.4 : 0), [4, -26.4], [-4, -26.4]], head: [Math.round(h[0]) - 4, Math.round(h[1]) - 6] };
  }
  var EMPTY_ROW = new Array(BW + 1).join('.');
  var SUB_OFF = [0.5 / 3, 1.5 / 3, 2.5 / 3];
  function packCaps(raw, out, box) {
    for (var c = 0; c < raw.length; c++) {
      var q = raw[c], x0 = q[0], y0 = q[1], x1 = q[2], y1 = q[3], r0 = q[4], r1 = q[5];
      var ex = x1 - x0, ey = y1 - y0, d2 = ex * ex + ey * ey || 1, dr = r1 - r0, rm = r0 > r1 ? r0 : r1;
      var minX = (x0 < x1 ? x0 : x1) - rm, maxX = (x0 > x1 ? x0 : x1) + rm;
      var minY = (y0 < y1 ? y0 : y1) - rm, maxY = (y0 > y1 ? y0 : y1) + rm;
      out.push([x0, y0, ex, ey, d2, r0, dr, minX, maxX, minY, maxY]);
      if (minX < box[0]) box[0] = minX; if (maxX > box[1]) box[1] = maxX;
      if (minY < box[2]) box[2] = minY; if (maxY > box[3]) box[3] = maxY;
    }
  }
  function insidePacked(list, u, v) {
    for (var c = 0, cl = list.length; c < cl; c++) {
      var q = list[c];
      if (u < q[7] || u > q[8] || v < q[9] || v > q[10]) continue;
      var ux = u - q[0], vy = v - q[1], t = (ux * q[2] + vy * q[3]) / q[4];
      if (t < 0) t = 0; else if (t > 1) t = 1;
      var dx = ux - q[2] * t, dy = vy - q[3] * t, rr = q[5] + q[6] * t;
      if (dx * dx + dy * dy <= rr * rr) return true;
    }
    return false;
  }
  function shape(p, round) {   /* rows of # (near) and k (far) from the bones */
    var rawNear = [], rawFar = [], near = [], far = [], box = [1e9, -1e9, 1e9, -1e9];
    var i, f, j, s, rows = [], x, y, a, b, n, m, mx = (p.hip[0] + p.sh[0]) / 2 + (p.mid || 0), my = (p.hip[1] + p.sh[1]) / 2 - p.arch;
    n = p.fat || 0; rawNear.push([p.hip[0], p.hip[1], mx, my, 3 + n, 2.6 + n], [mx, my, p.sh[0], p.sh[1], 2.6 + n, 2.8], [p.sh[0], p.sh[1], p.head[0] + 4, p.head[1] + 6, 2.4, 2]);
    for (i = 0; i < 4; i++) {
      s = i < 2 ? p.hip : p.sh; f = p.feet[i]; y = f[1] + (round ? sag(f[0]) : 0) - 0.6;
      j = joint(s[0], s[1], f[0], y, 4.6, 5.4);
      (i % 2 && !p.fat ? rawFar : rawNear).push([s[0], s[1], j[0], j[1], i < 2 ? 2.2 : 1.7, 1.25], [j[0], j[1], f[0], y, 1.2, 0.95], [f[0], y, f[0] + 1.2, y, 0.9, 0.8]);
    }
    packCaps(rawNear, near, box); packCaps(rawFar, far, box);
    var rowNear = [], rowFar = [];
    for (y = 0; y < BH; y++) {
      var py = y - BY;
      if (py + 1 < box[2] || py > box[3]) { rows.push(EMPTY_ROW); continue; }
      rowNear.length = 0; rowFar.length = 0;
      var rx0 = 1e9, rx1 = -1e9;
      for (i = 0; i < near.length; i++) { var qn = near[i]; if (py + 1 >= qn[9] && py <= qn[10]) { rowNear.push(qn); if (qn[7] < rx0) rx0 = qn[7]; if (qn[8] > rx1) rx1 = qn[8]; } }
      for (i = 0; i < far.length; i++) { var qf = far[i]; if (py + 1 >= qf[9] && py <= qf[10]) { rowFar.push(qf); if (qf[7] < rx0) rx0 = qf[7]; if (qf[8] > rx1) rx1 = qf[8]; } }
      if (!rowNear.length && !rowFar.length) { rows.push(EMPTY_ROW); continue; }
      var line = '';
      for (x = 0; x < BW; x++) {
        var px = x - BX;
        if (px + 1 < rx0 || px > rx1) { line += '.'; continue; }
        n = m = 0;
        var rem = 9;
        for (b = 0; b < 3; b++) {
          var vv = py + SUB_OFF[b];
          for (a = 0; a < 3; a++) {
            var uu = px + SUB_OFF[a];
            if (insidePacked(rowNear, uu, vv)) { n++; if (n > 4) { b = 3; break; } }
            else if (rowFar.length && insidePacked(rowFar, uu, vv)) m++;
            rem--;
            if (n + m + rem <= 4) { b = 3; break; }
          }
        }
        line += n > 4 ? '#' : n + m > 4 ? 'k' : '.';
      }
      rows.push(line);
    }
    return rows;
  }
  function curl(round, up) {   /* asleep: a loaf, on the moon one that hangs over both sides; up: the middle of a breath */
    var rows = [], x, y, u, v;
    for (y = 0; y < BH; y++) { rows.push(''); for (x = 0; x < BW; x++) { u = x - BX + 0.5; v = y - BY + 0.5 - (round ? sag(u) : 0); rows[y] += v < 0 && Math.pow(Math.abs(u + 1) / 9.4, 2.4) + Math.pow(Math.abs(v) / (up ? 8.2 : 7.4), 2) < 1 ? v > -2 && u < 5 && v < -0.9 ? 'k' : '#' : '.'; } }
    return rows;
  }

  /* ── ink ────────────────────────────────────────────────────────────
     A black cat on a black sky is its edges. They take their light from the
     moon or a window's frame below it, and from the lamp on the stone. */
  var inks: any = {};
  function ink(key, rows, flip, under) {
    var C = sky.skin(), id = key + (flip ? '<' : '>') + (under ? 'u' : '') + C.page, r, w = rows[0].length;
    if (inks[id]) return inks[id];
    r = flip ? rows.map(function (q) { return q.split('').reverse().join(''); }) : rows;
    function on(x, y) { return y >= 0 && y < r.length && (r[y][x] || '.') !== '.'; }
    return inks[id] = sky.bake(w, r.length, function (x, y) {
      if (!on(x, y)) return '';
      if (r[y][x] === 'k') return C.cat[on(x, y + 1) || !under ? 1 : 2];
      if (under) return C.cat[!on(x, y + 1) ? 3 : !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) ? 2 : 0];
      return C.cat[!on(x + 1, y) ? 3 : !on(x - 1, y) || !on(x, y - 1) ? 2 : 0];
    });
  }
  /* ── the button ─────────────────────────────────────────────────────
     The canvas is much larger than the cat (tail, dust, the hand), so only a
     box round the cat itself takes the pointer. */
  var btn: any = document.createElement('button'), catEl = document.createElement('canvas'), ck = catEl.getContext('2d');
  if (!ck) return;
  btn.type = 'button'; btn.className = 'mooncat'; btn.setAttribute('aria-label', 'pet the cat');
  btn.appendChild(catEl); document.body.appendChild(btn);
  var BOX = [-14, -25, 28, 27];   /* that box: left, top, width, height from the ground under the cat */
  function put(inPage, x, y) {   /* in the page while it rests on something there, else on the screen */
    var pos = inPage ? 'absolute' : 'fixed', t = 'translate3d(' + Math.round(x + (inPage ? scrollX : 0)) + 'px,' + Math.round(y + (inPage ? scrollY : 0)) + 'px,0)';
    if (btn.__pos !== pos) { btn.__pos = pos; btn.style.position = pos; }
    if (btn.__t !== t) { btn.__t = t; btn.style.transform = t; }
  }

  /* ── where it wants to be ───────────────────────────────────────────
     a and b: where along the top it lands and where it has got to by the time
     the window leaves, as a share of the width plus px. hang: the corner it
     hangs from. The names of the windows sit in their top edge, at the left,
     so it lands clear of them. */
  var SEATS: any[] = [
    { q: '#about .win', a: [0, 230], b: [1, -40], hang: [1, -44] },
    { q: '#work .win', a: [0, 220], b: [1, -40], hang: [1, -44] },
    { q: '.gal__slide[data-pos="0"] .holo', a: [1, -70], b: [0, 40], hang: [0, 44] },
    { q: '#contact .win', a: [0, 250], b: [1, -34] }
  ];
  var HI = 0.8, LO = 0.2;   /* it lands on a top this far down the screen, and leaves it this near the upper edge */
  var S = 3, vw = 0, vh = 0;
  var seatEls = [], seatRects = [], seatDirty = true, cachedScrollH = 0, seatAt = 0;
  var wantKey = '', wantVal = null;
  function invalidateSeats() { seatDirty = true; wantKey = ''; }
  addEventListener('scroll', invalidateSeats, { passive: true });
  function mix(a, b, k) { return a + (b - a) * k; }
  function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function rect(i) {
    if (!seatDirty && seatRects[i] !== undefined) return seatRects[i];
    var e = seatEls[i];
    if (!e || !e.isConnected || i === 2) e = seatEls[i] = document.querySelector(SEATS[i].q);
    var b = e && e.getBoundingClientRect();
    return (seatRects[i] = b && b.width ? { e: e, l: b.left, t: b.top, w: b.width, b: b.bottom } : null);
  }
  /* With the sword in the moon there is no sitting on it: until sans' swordplay is over, the top of the cube is its place. */
  function high() {
    var s = NEU.sans && NEU.sans.state, on = at.on === 'cube' || !!air && air.to.on === 'cube', c;
    if (s === 'stuck' || s === 'pull' || s === 'held' || s === 'swing' || on && (s === 'fly' || s === 'spawn')) c = NEU.cubeTop && NEU.cubeTop();
    return { on: c && c.y > (on ? 6 : 16) * S ? 'cube' : 'moon', i: 0, x: 0 };
  }
  function want() {   /* { on: moon | cube | stone | top | hang, i, x: px from the window's left } */
    var nowMs = performance.now();
    if (seatDirty || nowMs - seatAt > 250) { seatRects = []; cachedScrollH = document.documentElement.scrollHeight; seatDirty = false; seatAt = nowMs; wantKey = ''; }
    var footOn = document.body.classList.contains('is-foot'), sansSt = NEU.sans && NEU.sans.state || '';
    var k = scrollY + '|' + vw + '|' + vh + '|' + (footOn ? 1 : 0) + '|' + sansSt + '|' + (reduce ? 1 : 0) + '|' + at.on + '|' + at.i;
    if (wantVal && k === wantKey && sansSt !== 'stuck' && sansSt !== 'pull' && sansSt !== 'held' && sansSt !== 'swing' && sansSt !== 'fly' && sansSt !== 'spawn') return wantVal;
    var i, b, s, p, max = cachedScrollH - vh, here = at.on === 'top' || at.on === 'hang' ? at.i : -1, out;
    if (max > 0 && footOn && sky.foot().up) {   /* the stone, once the last window has cleared it */
      b = rect(SEATS.length - 1); if (!b || b.b < sky.foot().stone - 24 * S || scrollY > max - 4) { out = { on: 'stone', i: 0, x: 0 }; wantKey = k; return (wantVal = out); }
    }
    if (reduce) { out = high(); wantKey = k; return (wantVal = out); }
    for (i = SEATS.length - 1; i >= 0; i--) {
      b = rect(i); s = SEATS[i]; p = i ? rect(i - 1) : null;
      if (!b || b.t > (p && p.b < 0.14 * vh ? 1 : HI + (here === i ? 0.04 : 0)) * vh) continue;   /* sooner, if the one above has all but gone */
      if (s.hang && b.t < (LO + (here === i && at.on === 'hang' ? 0.03 : 0)) * vh) { out = { on: 'hang', i: i, x: b.w * s.hang[0] + s.hang[1] }; wantKey = k; return (wantVal = out); }
      out = { on: 'top', i: i, x: mix(b.w * s.a[0] + s.a[1], b.w * s.b[0] + s.b[1], cl((HI * vh - b.t) / ((HI - LO) * vh))) }; wantKey = k; return (wantVal = out);
    }
    out = high(); wantKey = k; return (wantVal = out);
  }
  function place(q) {   /* on the screen, px: the ground under it */
    var b, m;
    if (q.on === 'cube' && (m = NEU.cubeTop())) return m;
    if (q.on === 'moon' || q.on === 'cube') { m = sky.moon(); return { x: m.x, y: m.y - R * S }; }
    if (q.on === 'stone') { m = sky.foot(); return { x: m.x, y: m.stone }; }
    b = rect(q.i); if (!b) return { x: vw / 2, y: -99 };
    return { x: b.l + q.x, y: q.on === 'hang' ? b.b + 27 * S : b.t };
  }

  /* ── getting there ──────────────────────────────────────────────── */
  var at: any = { on: 'moon', i: 0, x: 0 }, air: any = null, wind = 0, rush = 0, lastY = 0, vx = 0, vy = 0, cx = 0, cy = 0, dir = 1, ph = 0;
  var fresh = true, crouch = 0, skid = 0, sat = 0, stir = -1e9, swing = 0, vswing = 0, scared = false, el0 = null, dust = [];
  function thud() { if (strokes && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }   /* only for those who have petted it: the purr started the audio, which here would cost a 50 ms frame */
  function puff(n, way, now) { for (var i = 0; i < n; i++) dust.push({ x: cx / S + (i - n / 2) * 2, y: (cy + scrollY) / S, vx: way ? way * (14 + i * 9) : (i - (n - 1) / 2) * 16, vy: -14 - (i * 7) % 13, t: now, r: i & 1 ? 1 : 2 }); }
  function leap(to, now) {   /* a real arc, on the screen: up by hop, then down under gravity */
    var B = place(to), g = 3.4 * vh, falling = air ? Math.min(vy, 1.2 * vh) : 0, hop, top, e;
    cy = Math.max(-6 * S, Math.min(vh + 24 * S, cy));   /* carried off the screen by its window: back in at the edge */
    hop = air || at.on === 'hang' && B.y > cy ? 0 : (to.on === 'hang' ? 9 : 19) * S; top = Math.min(cy, B.y) - hop;
    air = { to: to, x: cx, y: cy, by: B.y, g: g, v: air && B.y > cy ? -falling : Math.sqrt(2 * g * (cy - top)), t: 0, out: air ? 0 : at.on !== to.on && at.i === to.i && (at.on === 'hang' || to.on === 'hang') ? (SEATS[to.i].hang[0] ? 1 : -1) * 25 * S : at.on === 'top' && at.i === 3 && to.on === 'stone' || at.on === 'stone' && to.on === 'top' && to.i === 3 ? 30 * S : 0 };   /* round a corner, or straight there */
    air.T = Math.max(0.12, (air.v + Math.sqrt(Math.max(0, air.v * air.v + 2 * g * (B.y - cy)))) / g);
    if (Math.abs(B.x - cx) > 8) dir = B.x > cx ? 1 : -1;
    if (to.on === 'top') { e = rect(to.i); e = e && e.e.closest('.rev'); if (e) e.classList.add('is-shown'); }   /* open by the time it lands */
    if (hop) puff(3, 0, now);
    scared = scared && falling > 0; stir = now;
  }
  function fly(dt, now, g) {
    var B, k, x = cx;
    if (g.on !== air.to.on || g.i !== air.to.i) leap(g, now);   /* the page has moved on: so does the leap */
    B = place(air.to); air.t += dt / 1000; k = cl(air.t / air.T);
    cx = mix(air.x, B.x, k) + air.out * Math.sin(Math.PI * k); cy = air.y - air.v * air.t + air.g * air.t * air.t / 2 + (B.y - air.by) * k * k * (3 - 2 * k);   /* what it jumps for moves with the page: it bends that way */
    vx = (cx - x) / S / (dt / 1000 || 1); vy = air.g * air.t - air.v;
    if (vy > 1.25 * vh && air.T - air.t > 0.12) scared = true;
    if (k < 1) return;
    at = air.to; air = null; cx = B.x; cy = B.y; stir = sat = now; el0 = at.on === 'top' || at.on === 'hang' ? (rect(at.i) || el0 || {}).e : null;
    if (at.on === 'hang') { vswing = dir * 5; swing = -dir * 0.3; }
    else { crouch = vy > 0.9 * vh ? 190 : 120; puff(vy > 0.9 * vh ? 7 : 4, 0, now); if (at.on !== 'top') vx = 0; }
    if (at.on === 'cube') NEU.squashCube();
    if (vy > 0.5 * vh) thud();
    if (el0 && el0.animate && !(NEU.juice && NEU.juice.noShake)) el0.animate([{ translate: '0 0' }, { translate: '0 ' + (vy > 0.9 * vh ? 4 : 2) + 'px' }, { translate: '0 0' }], { duration: 150, easing: 'steps(3, end)' });
  }
  function step(now, dt) {
    var g: any = want(), p, d, v, sec = dt / 1000, held = now - petAt < 1100 && !reduce, b;
    if (fresh) { fresh = false; at = g; air = null; wind = vx = vy = 0; if (scrollY > 40) stir = now; p = place(at); cx = p.x; cy = p.y; el0 = at.on === 'top' || at.on === 'hang' ? rect(at.i).e : null; return; }
    rush += (Math.abs(scrollY - lastY) / (sec || 1) - rush) * Math.min(1, dt / 60); lastY = scrollY;
    if (air) return fly(dt, now, g);
    if (reduce) { at = g; p = place(at); cx = p.x; cy = p.y; return; }
    p = place(at); b = at.on === 'top' || at.on === 'hang' ? rect(at.i) : null;
    if (g.on !== at.on || g.i !== at.i && b || b && b.e !== el0) {   /* somewhere else, or the photo under it was swapped */
      cy = b && b.e !== el0 ? cy : p.y; if (!b || b.e === el0) cx = p.x;
      if (held && cy > 0) return;
      if (at.on === 'moon' && g.on === 'cube') { leap(g, now); scared = true; return; }   /* the sword comes in under it: no time to gather itself */
      if (at.on !== 'hang' && cy > 0 && cy < vh && wind < (rush > 500 ? 40 : 110)) { wind += dt; stir = now; vx = 0; return; }   /* it gathers itself first, if there is time */
      wind = 0; return leap(g, now);
    }
    wind = 0;
    if (at.on === 'top' && !held) {   /* along the top */
      d = (g.x - at.x) / S; v = Math.abs(d) < (vx ? 1.5 : 9) ? 0 : (d > 0 ? 1 : -1) * Math.min(190, 24 + Math.abs(d) * 4);
      if (v * vx < 0 || !v && Math.abs(vx) > 70) { if (Math.abs(vx) > 70) { skid = 150; puff(3, vx > 0 ? 1 : -1, now); } vx = 0; }
      if (skid > 0) skid -= dt; else { vx += Math.max(-1100 * sec, Math.min(1100 * sec, v - vx)); if (!v) vx = 0; if (vx) dir = vx > 0 ? 1 : -1; }
      at.x += vx * S * sec; if (vx) { stir = sat = now; }
    } else vx = 0;
    if (at.on === 'hang') { vswing += (-46 * swing - 1.5 * vswing) * sec; swing += vswing * sec; at.x = g.x; }
    if (crouch > 0) crouch -= dt;
    vy = 0; p = place(at); cx = p.x; cy = p.y;
  }

  /* ── drawing the cat ────────────────────────────────────────────── */
  var shapes: any = {}, last: any = null;   /* last: what the hand has to follow: the body's rows, the head's corner */
  function F(x, y, w, hh, col) { ck.fillStyle = col; ck.fillRect(x, y, w, hh); }
  function pose(key, p, round) { var id = key + (round ? 'r' : ''); return shapes[id] || (shapes[id] = typeof p === 'function' ? p() : shape(p, round)); }
  function eyes(hx, hy, lid, look) {   /* 0 open, 1 half, 2 closed, 3 happy, 4 wide */
    var C = sky.skin(), k, u;
    for (k = 0; k < 2; k++) {
      if (lid === 3) { u = hx + 1 + k * 4; F(u, hy + 5, 1, 1, C.cat[3]); F(u + 1, hy + 4, 1, 1, C.cat[3]); F(u + 2, hy + 5, 1, 1, C.cat[3]); continue; }
      u = hx + 2 + k * 3;
      if (lid === 2) { F(u, hy + 5, 2, 1, C.cat[3]); continue; }
      F(u, hy + (lid === 1 ? 5 : lid ? 3 : 4), 2, lid === 1 ? 1 : lid ? 3 : 2, C.flame[1]);
      if (lid === 4) F(u + (look > 0 ? 1 : 0), hy + 4, 1, 1, C.cat[0]);
      else if (look) F(u + (look > 0 ? 1 : 0), hy + (lid ? 5 : 4), 1, lid ? 1 : 2, C.cat[0]);
    }
  }
  function face(hx, hy, lid, look, ears, lit) { ck.drawImage(ink('h' + ears, EARS[ears], false, lit), hx, hy); eyes(hx, hy, lid, look); last.hx = hx; last.hy = hy; }
  function body(id, rows, x, y, flip, lit) { ck.drawImage(ink(id, rows, flip, lit), x, y); last = { rows: rows, x: x, y: y, flip: flip, hx: -99, hy: 0 }; }

  /* The tail is a chain: each bone leans towards the pose, and is thrown back
     by whatever its root just did. That lag is most of what makes it alive. */
  var bones = [], rootX = 0, rootY = 0;
  for (var bi = 0; bi < 11; bi++) bones.push([-bi, 0]);
  function bend(how, k, now) {   /* the angle of bone k: 0 straight back, up to the sky at 1.57 */
    return how === 'run' ? 0.2 + 0.3 * Math.sin(now / 90 - k * 0.6)
      : how === 'hang' ? (k < 2 ? -0.3 : k > 8 ? -0.7 : -1.6) + Math.sin(now / 620 - k * 0.38) * 0.05 * k
      : how === 'sway' ? (k > 6 ? 0.9 : k > 3 ? -0.2 : -1) + Math.sin(now / 520 - k * 0.4) * 0.05 * k
      : how === 'purr' ? (k < 2 ? 0.9 : k > 7 ? 2.3 : 1.55) + Math.sin(now / 300 - k * 0.4) * 0.03 * k + (k > 6 ? Math.sin(now / 38) * 0.16 : 0)
      : how === 'lash' ? -0.5 + Math.sin(now / 95 - k * 0.34) * 1.1
      : how === 'fright' ? 1.25 + Math.sin(now / 40 + k) * 0.2
      : how === 'lie' ? 0.1 + Math.sin(now / 420 - k * 0.5) * 0.1 * k
      : how === 'fall' ? 1.1 + k * 0.05 : how === 'rise' ? -0.5
      : (k < 3 ? 0.5 + k * 0.35 : k > 8 ? 2.4 : 1.5) + Math.sin(now / 480 - k * 0.4) * 0.035 * k;
  }
  function rope(px, fat) {   /* a tail or an arm: two px of black in one of edge, lighter at the tip */
    var C = sky.skin(), k, n = px.length;
    for (k = 0; k < n; k++) { F(px[k][0] - 1 - fat, px[k][1], 4 + fat * 2, 2, C.cat[k > n - 3 ? 3 : 2]); F(px[k][0], px[k][1] - 1 - fat, 2, 4 + fat * 2, C.cat[k > n - 3 ? 3 : 2]); }
    for (k = 0; k < n - 1; k++) F(px[k][0] - (fat && k & 1 ? 1 : 0), px[k][1], 2 + (fat && k & 1 ? 2 : 0), 2, C.cat[0]);
  }
  function tail(rx, ry, d, how, now, dt) {   /* rx, ry: its root on the canvas */
    var k, n, f = dt / 16.7, wx = cx / S + rx, wy = (air || at.on === 'moon' || at.on === 'cube' || at.on === 'stone' ? cy : cy + scrollY) / S + ry, ix = Math.max(-2.5, Math.min(2.5, wx - rootX)), iy = Math.max(-2.5, Math.min(2.5, wy - rootY)), a, x, y, L, fat = how === 'fright' ? 1 : 0, px = [];
    rootX = wx; rootY = wy; bones[0] = [0, 0];
    for (k = 1; k < 11; k++) {
      n = bones[k]; n[0] -= ix * 0.09 * k; n[1] -= iy * 0.09 * k;
      a = bend(how, k, now); L = 1 - Math.pow(0.5 + k * 0.035, f);
      x = bones[k - 1][0] - d * Math.cos(a) * 1.15; y = bones[k - 1][1] - Math.sin(a) * 1.15;
      n[0] += (x - n[0]) * L; n[1] += (y - n[1]) * L;
      x = n[0] - bones[k - 1][0]; y = n[1] - bones[k - 1][1]; a = Math.hypot(x, y) || 1;
      n[0] = bones[k - 1][0] + x / a * 1.15; n[1] = bones[k - 1][1] + y / a * 1.15;
    }
    for (k = 0; k < 11; k++) px.push([Math.round(rx + bones[k][0]), Math.round(ry + bones[k][1])]);
    rope(px, fat);
  }
  function limbs(key, p, d, round, now, dt, how, lid, lit, ears?) {   /* a cat on bones, seen from the side */
    var rows = pose(key, p, round);
    tail(OX + Math.round(d * p.hip[0]) - (d > 0 ? 3 : -1), OY + Math.round(p.hip[1]) - 1, d, how, now, dt);
    body(key + (round ? 'r' : ''), rows, OX - BX, OY - BY, d < 0, lit);
    face(OX + (d > 0 ? Math.round(p.head[0]) : -Math.round(p.head[0]) - 9), OY + Math.round(p.head[1]), lid, lid ? 0 : d, ears || 'up', lit);
  }
  function lean(n) { return !n ? SIT : SIT.map(function (r, i) { return i > 4 ? r : n > 0 ? '.' + r.slice(0, 11) : r.slice(1) + '.'; }); }

  /* what it does when nothing happens: one small thing at a time, seconds apart */
  function sit(now, dt, lit, o) {   /* o: what petting changes */
    var d = at.on === 'top' ? dir : 1, x = OX - 6, y = OY - 10, C = sky.skin(), idle = now - sat, beat = now % 13000, u = beat % 4700, lick = !o && at.on !== 'moon' && idle % 21000 > 7000 && idle % 21000 < 9600, hx = 0, hy = 0, lid = 0, look = 0, ears = 'up', b, k;
    o = o || {};
    tail(d > 0 ? x : x + 10, y + 7, d, o.tail || 'hang', now, dt);
    body('sit' + (o.lean || 0) + (d < 0 ? 'f' : ''), lean((o.lean || 0) * d), x, y, d < 0, lit);
    if (o.knead) { k = Math.floor(now / 240) & 1; b = d > 0 ? x + 4 + k * 5 : x + 5 - k * 5 + 1; F(b, y + 7, 3, 2, C.cat[0]); F(b, y + 9, 3, 1, C.page); F(b, y + 8, 3, 1, C.cat[3]); }   /* biscuits: one paw, then the other */
    if (lick) {   /* a wash: the paw goes up, the head goes down to it */
      k = Math.floor(idle / 170) & 1; lid = 2; hx = d; hy = 1 + k; b = d > 0 ? x + 10 : x - 1;
      face(x + (d > 0 ? 3 : 0) + hx, y - 7 + hy, lid, 0, 'up', lit);
      F(b, y + k, 3, 4, C.cat[2]); F(b + (d > 0 ? 0 : 1), y + 1 + k, 2, 3, C.cat[0]); F(b, y - 1 + k, 2, 1, C.cat[3]); return;
    }
    if (o.lid === undefined) {
      look = pointer.x >= 0 && Math.abs(pointer.x - cx) > 9 * S && Math.abs(pointer.x - cx) < vw * 0.3 ? pointer.x > cx ? 1 : -1 : 0; hx = look;
      lid = reduce ? 0 : u > 4320 ? u < 4410 || u >= 4590 ? 1 : 2 : 0;
      if (!reduce && beat > 11600 && beat < 12700) lid = beat < 11780 || beat > 12500 ? 1 : 2;
      if (!reduce && beat > 5900 && beat < 6350 && beat / 90 & 1) ears = 'flick';
    }
    face(x + (d > 0 ? 3 : 0) + (o.hx === undefined ? hx : o.hx), y - 7 + (o.hy || 0), o.lid === undefined ? lid : o.lid, o.look === undefined ? look : o.look, o.ears || ears, lit);
  }

  /* ── petting ────────────────────────────────────────────────────────
     Strokes, not clicks: the hand has to move. The longer it goes on the
     further gone the cat is: it leans in, treads, gets up and arches under the
     hand, then rolls over. Every third stroke shakes a star out of the fur,
     and it stays in the sky. Too much of it and the ears go flat and
     the tail lashes, which is fair warning; then it hits, twice. */
  var pointer = { x: -999, y: -999 }, img: any = document.getElementById('petHand'), glove = null, dragged = 0, over = false, sweep = -1e9;
  var pets = 0, strokes = 0, petAt = -1e9, swat = -1e9, mood = 0, handX = 0, handY = 0, handV = 0, wake = -1e9, flopAt = 0, shook = 0, snug = false;
  function stroke(now, x) {
    if (now - swat < 1300) return;
    if (now - petAt > 1500) pets = 0;
    if (asleep) snug = true;   /* it can be stroked in its sleep, for a while */
    petAt = now; pets++; strokes++; mood = Math.min(1, mood + 0.055);
    if (NEU.sfx && NEU.sfx.purr) NEU.sfx.purr();
    if (strokes % 3 === 0) sky.gift(cx, cy - 12 * S);
    if (pets > 34 && at.on !== 'hang') { pets = 0; swat = now; petAt = -1e9; mood = 0; stir = sat = now; if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh(); }
  }
  function mitt() {   /* the hand from the dialogue art, fingers down, one row at a time so they can trail */
    if (glove || !img || !img.complete || !img.naturalWidth) return glove;
    glove = document.createElement('canvas'); glove.width = 11; glove.height = 10; glove.getContext('2d').drawImage(img, 0, 0, 11, 10);
    return glove;
  }
  function fur(x) {   /* how high the cat is, there: the hand goes over it, head and back alike */
    var i, c, y = OY - 4, t;
    for (i = -1; i < 2; i++) {
      c = Math.round(x) + i; t = OY - 4;
      if (last) { for (var r = 0; r < last.rows.length; r++) if ((last.rows[r][last.flip ? last.rows[r].length - 1 - c + last.x : c - last.x] || '.') !== '.') { t = last.y + r; break; } if (c >= last.hx && c < last.hx + 9) t = Math.min(t, last.hy + 2); }
      y = Math.min(y, t);
    }
    return y;
  }
  function hand(now, dt) {
    var g = mitt(), k = (now - sweep) / 460, hit = now - swat, x, y, r, s, on = over || k < 1;
    if (!g || !on && hit > 420) return;
    x = k < 1 && !over ? -9 + 18 * k : Math.max(-11, Math.min(11, (pointer.x - cx) / S)) * (at.on === 'hang' ? 0.5 : 1); s = 1 - Math.exp(-dt / 40);
    handV += ((x - handX) / (dt / 1000 || 1) - handV) * s; handX += (x - handX) * s;
    y = at.on === 'hang' && !air ? OY + Math.max(-6, Math.min(-2, (pointer.y - cy) / S)) : fur(OX + handX) + 1; handY += (y - handY) * (Math.abs(y - handY) > 12 ? 1 : 1 - Math.exp(-dt / 55));
    x = Math.round(OX + handX) - 5; y = Math.round(handY) - 9;
    if (hit < 420) { x += Math.round(Math.sin(hit / 420 * Math.PI) * 11) * (handX < 0 ? -1 : 1); y -= Math.round(Math.sin(hit / 420 * Math.PI) * 8); }   /* snatched away */
    s = Math.max(-2, Math.min(2, handV / 45));
    for (r = 0; r < 10; r++) ck.drawImage(g, 0, 9 - r, 11, 1, x - Math.round(s * r / 9), y + r, 11, 1);
  }
  function petted(now, dt, lit) {   /* true if it drew the cat */
    var hit = now - swat, on = now - petAt < 1100, q = Math.max(-2, Math.min(2, Math.round(handX * dir / 4))), side = handX < 0 ? -1 : 1, warn = on && pets > 27, k, x, y, i, far;
    if (hit < 1300) {   /* enough. paw up, one, two, and then it does not know you */
      far = hit < 90 ? 0 : hit < 150 || hit > 230 && hit < 290 ? 2 : hit < 420 ? 1 : -1;
      sit(now, dt, lit, { lean: far > 0 ? side : 0, hx: far < 0 ? -side : side * far, lid: far < 0 ? 1 : 4, look: far < 0 ? -side : side, ears: 'flat', tail: 'lash' });
      if (far >= 0) { for (y = [], k = 0; k < 4 + far * 2; k++) y.push([OX - 1 + side * (3 + Math.round(k * (far ? 1.3 : 0.5))), OY - 6 - (far === 2 ? Math.round(k * 0.7) : far ? Math.round(k * 0.3) : k * 2)]); rope(y, 0); }
      return true;
    }
    if (snug && on && mood < 0.25) { asleep = true; return false; }
    snug = false;
    if (!on) {
      if (flopAt) { flopAt = 0; crouch = 90; return false; }   /* back on its feet */
      if (shook && now - shook < 460) { k = Math.floor((now - shook) / 65) & 1 ? 1 : -1; sit(now, dt, lit, { lean: k, hx: -k, lid: 2, ears: 'pressed' }); if (dust.length < 6) dust.push({ x: cx / S + k * 7, y: (cy + scrollY) / S - 12, vx: k * 26, vy: -16, t: now, r: 1 }); return true; }
      return false;
    }
    stir = sat = now; shook = 0;
    if (warn) { flopAt = 0; sit(now, dt, lit, { lean: 0, hx: -side, hy: 1, lid: 1, look: side, ears: 'flat', tail: 'lash' }); return true; }
    if (at.on === 'top' && mood > 0.62) {   /* over it goes */
      if (!flopAt) flopAt = now;
      if (now - flopAt < 110) limbs('crouch', POSE.crouch, dir, false, now, dt, 'lie', 3, lit, 'pressed');
      else if (now - flopAt < 230) limbs('side', POSE.side, dir, false, now, dt, 'lie', 3, lit, 'pressed');
      else {
        i = Math.floor(now / 170) & 3; k = belly(i);
        tail(OX + dir * k.hip[0] - (dir > 0 ? 3 : -1), OY - 3, dir, 'lie', now, dt);
        body('belly' + i, pose('belly' + i, k, false), OX - BX, OY - BY, dir < 0, lit);
        x = OX + (dir > 0 ? k.head[0] : -k.head[0] - 9); y = OY - 8;   /* the head hangs back, so its ears are on the ground */
        ck.save(); ck.translate(x, y + 8); ck.scale(1, -1); face(0, 0, 3, 0, i & 1 ? 'up' : 'pressed', !lit); ck.restore(); last.hx = -99;
      }
      return true;
    }
    if (at.on === 'top' && mood > 0.3) { i = Math.floor(now / 230) & 1; k = stroked(q, i); limbs('arch' + q + i, k, dir, false, now, dt, 'purr', q > 0 ? 3 : 1 + (mood > 0.5 ? 2 : 0), lit, q > 0 ? 'pressed' : 'up'); return true; }
    k = Math.floor(now / 200) & 1;
    sit(now, dt, lit, { lean: Math.abs(handX) > 3 ? side : 0, hx: Math.round(cl(Math.abs(handX) / 6) * 2) * side, hy: Math.abs(handX) < 7 ? k : -1, lid: 3, ears: Math.abs(handX) < 7 ? 'pressed' : 'up', knead: mood > 0.15, tail: mood > 0.24 ? 'purr' : 'hang' });
    return true;
  }

  function draw(now, dt) {
    var speed = Math.abs(vx), lit = at.on !== 'stone' || !!air, round = at.on === 'moon' && !air, C = sky.skin(), k, p, t = reduce ? 0 : now, d, i, on = now - petAt < 1100;
    ck.setTransform(1, 0, 0, 1, 0, 0); ck.clearRect(0, 0, GW, GH);
    if (mood > 0 && !on) { if (mood > 0.3 && !shook && at.on !== 'hang') shook = now; mood = Math.max(0, mood - dt / 6000); if (!mood) shook = 0; }
    asleep = !air && !wind && !(crouch > 0) && !(skid > 0) && (at.on === 'moon' || at.on === 'top') && now - stir > (at.on === 'moon' ? 14000 : 26000) || reduce && at.on === 'moon';
    if (air) {
      k = air.t / air.T; p = vy / vh;
      i = Math.floor(t / 85) & 1 ? '2' : '';   /* it paddles */
      if (scared) limbs('splay' + i, POSE['splay' + i], dir, false, t, dt, 'fright', 4, true);
      else if (p < -0.35) limbs('up' + i, POSE['up' + i], dir, false, t, dt, 'rise', 0, true);
      else if (p < 0.35) limbs('run3', RUN[3], dir, false, t, dt, 'run', 0, true);
      else limbs('down', POSE.down, dir, false, t, dt, 'fall', 0, true);
    } else if (at.on === 'hang') {
      d = Math.round(swing / 0.105); i = Math.floor(t / 210) % 13; i = i === 1 || i === 3 ? 1 : i === 2 || i === 4 ? 2 : 0; if (on) i = 0;
      k = dangle(d, i); tail(OX + Math.round(k.hip[0]) + 1, OY + Math.round(k.hip[1]) + 2, -1, 'sway', t, dt); body('hang' + d + ',' + i, pose('hang' + d + ',' + i, k, false), OX - BX, OY - BY, false, false);
      face(OX + k.head[0], OY + k.head[1], on ? 3 : now - sat < 500 ? 4 : t % 3900 > 3780 ? 2 : 0, on ? 0 : pointer.x > cx + 20 ? 1 : pointer.x < cx - 20 ? -1 : 0, on ? 'pressed' : 'up', false);
    } else if (wind > 0) limbs('wind', POSE.wind, dir, round, t + (wind > 60 ? 40 : 0), dt, 'lash', 0, lit);
    else if (petted(now, dt, lit) && !asleep) { /* drawn */ }
    else if (asleep) {
      k = t % 3400 > 1700 ? 1 : 0; if (!round) tail(OX - 11, OY - 3, 1, 'lie', t, dt);
      body('curl' + k + (round ? 'r' : ''), pose('curl' + k, function () { return curl(round, k); }, round), OX - BX, OY - BY, false, lit);
      face(OX + 2 + (on ? Math.round(cl(handX / 8 + 0.5) * 2) - 1 : 0), OY - 8 - (on ? 1 + (Math.floor(t / 200) & 1) : k), on ? 3 : 2, 0, on ? 'pressed' : t % 9000 > 8800 ? 'flick' : 'up', lit);
      if (!reduce && !on) for (i = 0; i < 2; i++) { p = (t / 2600 + i * 0.5) % 1; ck.globalAlpha = p < 0.8 ? 1 : 0.4; d = OX + 12 + Math.round(p * 4 + Math.sin(p * 9)); k = OY - 9 - Math.round(p * 10); F(d, k, 3, 1, C.moon[1]); F(d + 1, k + 1, 1, 1, C.moon[1]); F(d, k + 2, 3, 1, C.moon[1]); ck.globalAlpha = 1; }
    } else if (crouch > 0) limbs(crouch > 60 ? 'crouch' : 'half', crouch > 60 ? POSE.crouch : POSE.half, dir, round, t, dt, 'up', 0, lit);
    else if (skid > 0) limbs('skid', POSE.skid, dir, false, t, dt, 'fall', 4, lit);
    else if (speed > 46) { ph = (ph + speed * dt / 1000 / 27) % 1; i = Math.floor(ph * 6); limbs('run' + i, RUN[i], dir, false, t, dt, 'run', 0, lit); }
    else if (speed > 0) { ph = (ph + speed * dt / 1000 / 10.3) % 1; i = Math.floor(ph * 8); limbs('walk' + i, walk(i / 8), dir, false, t, dt, 'up', 0, lit); }
    else if (now - wake < 800) limbs('bow', POSE.bow, dir, round, t, dt, 'up', 2, lit);
    else if (now - sat < 420 && at.on !== 'stone') limbs('stand', POSE.stand, dir, round, t, dt, 'up', 0, lit);
    else if (now - sat < 500) limbs('half', POSE.half, dir, round, t, dt, 'up', 0, lit);
    else sit(t, dt, lit, null);
    hand(now, dt);
    for (i = dust.length - 1; i >= 0; i--) {
      p = dust[i]; k = (now - p.t) / 380; if (k >= 1) { dust.splice(i, 1); continue; }
      d = p.r - (k > 0.6 ? 1 : 0); ck.globalAlpha = k < 0.5 ? 0.8 : 0.45;
      if (d > 0) F(Math.round(p.x + p.vx * k * 0.38 - cx / S) + OX, Math.round(p.y + (p.vy * k + 12 * k * k) * 0.38 - (cy + scrollY) / S) + OY - d, d, d, C.moon[1]);
    }
    ck.globalAlpha = 1;
  }

  addEventListener('pointermove', function (e) { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  btn.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'touch') { if (!over) handX = (e.clientX - cx) / S; over = true; }
    dragged += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) * 0.5;
    if (dragged > 40) { dragged = 0; stroke(performance.now(), e.clientX); }
  });
  btn.addEventListener('pointerleave', function () { over = false; dragged = 0; });
  btn.addEventListener('click', function () { var now = performance.now(); stroke(now, cx); if (!over && !reduce) { sweep = now; handX = -9; } });   /* from the keyboard: the hand passes over by itself */

  /* ── loop ───────────────────────────────────────────────────────── */
  var asleep = false, seen = 0, drew = 0, jolts = 0;
  function size() {
    vw = innerWidth; vh = innerHeight; S = sky.scale();
    invalidateSeats();
    catEl.width = GW; catEl.height = GH; catEl.style.width = GW * S + 'px'; catEl.style.height = GH * S + 'px';
    catEl.style.left = (-OX - BOX[0]) * S + 'px'; catEl.style.top = (-OY - BOX[1]) * S + 'px';
    btn.style.width = BOX[2] * S + 'px'; btn.style.height = BOX[3] * S + 'px';
    fresh = true;
  }
  function tick(now) {
    requestAnimationFrame(tick);
    var cl = document.body.classList;
    if (document.hidden || cl.contains('is-booting') || cl.contains('is-playing') || (NEU.kernel && NEU.kernel.current())) { seen = now; return; }
    var dt = Math.min(50, now - seen), slept = asleep, busy, out;
    seen = now; step(now, dt);
    if (jolts !== sky.jolts) { jolts = sky.jolts; if ((at.on === 'moon' || at.on === 'cube') && !air) { if (!slept && !reduce) shook = now; wake = stir = sat = now; asleep = false; } }   /* somebody hit the moon */
    if (slept && at.on === 'moon' && scrollY > 24 && !reduce) { wake = stir = sat = now; asleep = false; }   /* the page moved: a stretch, then it watches */
    busy = air || wind || vx || at.on === 'hang' || crouch > 0 || skid > 0 || over || dust.length || now - petAt < 1200 || now - swat < 1300 || now - sweep < 470 || now - shook < 470 || now - sat < 700 || now - wake < 800;
    put(!air && (at.on === 'top' || at.on === 'hang'), cx + BOX[0] * S, cy + BOX[1] * S);
    out = air && !air.out ? '1' : ''; if (btn.style.zIndex !== out) btn.style.zIndex = out;   /* round a corner it is in front; any other leap passes behind the windows, not over the text */
    out = cy < -6 * S || cy > vh + 30 * S || reduce && at.on === 'moon' && scrollY > vh * 0.5; if (btn.hidden !== out) btn.hidden = out;
    if (busy || now - drew > 66) { if (!busy) dt = Math.min(100, now - drew); drew = now; draw(now, dt); }
    else if (warm.length && !cl.contains('is-alpha-warn')) warm.pop()();
  }
  /* bones are slow to ink the first time: do one a tick while nothing moves, before anyone scrolls */
  var warm = [];
  RUN.forEach(function (q, i) { warm.push(function () { ink('run' + i, pose('run' + i, q, false), false, true); }); });
  [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (i) { warm.push(function () { ink('walk' + i, pose('walk' + i, walk(i / 8), false), false, true); }); });
  Object.keys(POSE).forEach(function (k) { warm.push(function () { ink(k, pose(k, POSE[k], false), false, true); }); });
  [0, 1, 2, 3].forEach(function (i) { warm.push(function () { pose('belly' + i, belly(i), false); }); });
  [-2, -1, 0, 1, 2].forEach(function (q) { warm.push(function () { pose('arch' + q + '0', stroked(q, 0), false); }, function () { pose('arch' + q + '1', stroked(q, 1), false); }); });
  [-3, -2, -1, 0, 1, 2, 3].forEach(function (a) { warm.push(function () { pose('hang' + a + ',0', dangle(a, 0), false); }); });
  NEU.pagecat = { get on() { return air ? 'air' : at.on; }, get petted() { return strokes; }, get swatted() { return swat > 0; }, get mood() { return mood; } };
  addEventListener('resize', size, { passive: true });
  size();
  requestAnimationFrame(tick);
})();
