/* ═══════════════════════════════════════════════════════════════════
   neu — the cat that rides the moon down the page.

   The sky does not move. Scrolling moves one thing: the moon. It rolls
   along the top edge of each window, drops to the next one, bounces, and
   the cat keeps its feet by running the other way, as on a circus ball. At
   the foot of the page it rolls behind the graves and the cat gets off.

   Where the moon should be is a pure function of the scroll (goal). How it
   gets there is a ball: it falls, bounces, and never sinks into a window.
   While it rests on one it is positioned in the page, not on the screen, so
   the browser scrolls the two together and they cannot come apart.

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
     facing right. feet: near hind, far hind, near fore, far fore. */
  var HEAD = ['.#.....#.', '.##...##.', '.#######.', '#########', '#########', '#########', '.###k###.', '..#####..'],
    FLICK = ['.........', '.#....##.'].concat(HEAD.slice(2)),
    SIT = ['....######..', '...#######..', '..#########.', '.##########.', '.##########.', '####k######.', '###k######..', '###k####.##.', '####k###.##.', '.#######k###'];
  var GW = 40, GH = 34, OX = 20, OY = 24;   /* the cat's canvas, and where the ground under its middle is */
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
    crouch: { hip: [-5, -4.6], sh: [4, -4.4], arch: 0.6, feet: [[-4, 0], [-7, 0], [6, 0], [4, 0]], head: [3, -11] },
    up: { hip: [-5, -6.5], sh: [4, -12], arch: 0, feet: [[-10, 0], [-8, -1], [10, -15], [8, -16]], head: [4, -20] },
    down: { hip: [-4, -12], sh: [5, -8], arch: 0.6, feet: [[-10, -11], [-8, -13], [9, -1], [7, -2]], head: [6, -15] },
    splay: { hip: [-5, -8], sh: [5, -8.5], arch: 1.2, feet: [[-12, -4], [-8, -1], [12, -5], [8, -2]], head: [2, -17] },
    bow: { hip: [-5, -9], sh: [4, -4], arch: -0.6, feet: [[-5, 0], [-7, 0], [12, 0], [10, 0]], head: [4, -10] }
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
  function shape(p, round) {   /* rows of # (near) and k (far) from the bones */
    var near = [], far = [], i, f, j, s, rows = [], x, y, a, b, n, m, mx = (p.hip[0] + p.sh[0]) / 2, my = (p.hip[1] + p.sh[1]) / 2 - p.arch;
    function inside(list, u, v) {
      for (var c = 0; c < list.length; c++) {
        var q = list[c], ex = q[2] - q[0], ey = q[3] - q[1], t = Math.max(0, Math.min(1, ((u - q[0]) * ex + (v - q[1]) * ey) / (ex * ex + ey * ey || 1)));
        if (Math.hypot(u - q[0] - ex * t, v - q[1] - ey * t) <= q[4] + (q[5] - q[4]) * t) return true;
      }
      return false;
    }
    near.push([p.hip[0], p.hip[1], mx, my, 3, 2.6], [mx, my, p.sh[0], p.sh[1], 2.6, 2.8], [p.sh[0], p.sh[1], p.head[0] + 4, p.head[1] + 6, 2.4, 2]);
    for (i = 0; i < 4; i++) {
      s = i < 2 ? p.hip : p.sh; f = p.feet[i]; y = f[1] + (round ? sag(f[0]) : 0) - 0.6;
      j = joint(s[0], s[1], f[0], y, 4.6, 5.4);
      (i % 2 ? far : near).push([s[0], s[1], j[0], j[1], i < 2 ? 2.2 : 1.7, 1.25], [j[0], j[1], f[0], y, 1.2, 0.95], [f[0], y, f[0] + 1.2, y, 0.9, 0.8]);
    }
    for (y = 0; y < GH; y++) {
      rows.push('');
      for (x = 0; x < GW; x++) {
        n = m = 0;
        for (b = 0; b < 3; b++) for (a = 0; a < 3; a++) {
          if (inside(near, x - OX + (a + 0.5) / 3, y - OY + (b + 0.5) / 3)) n++;
          else if (inside(far, x - OX + (a + 0.5) / 3, y - OY + (b + 0.5) / 3)) m++;
        }
        rows[y] += n > 4 ? '#' : n + m > 4 ? 'k' : '.';
      }
    }
    return rows;
  }
  function curl() {   /* asleep: a loaf that hangs over both sides of the moon, tail round the front */
    var rows = [], x, y, u, v;
    for (y = 0; y < GH; y++) { rows.push(''); for (x = 0; x < GW; x++) { u = x - OX + 0.5; v = y - OY + 0.5 - sag(u); rows[y] += v < 0 && Math.pow(Math.abs(u + 1) / 9.4, 2.4) + Math.pow(Math.abs(v) / 7.4, 2) < 1 ? v > -2 && u < 5 && v < -0.9 ? 'k' : '#' : '.'; } }
    return rows;
  }

  /* ── ink ────────────────────────────────────────────────────────────
     A black cat on a black sky is its edges. They take their light from the
     moon: from below while the cat stands on it, from behind on the stone. */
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
  var HOLES = [[-7.5, -6, 4], [6, -9, 2.5], [3, 4.5, 4.7], [-9, 7.5, 2.6], [11, 1.5, 2.2]];
  function moonInk(ang, sq) {   /* its holes turn, the shadow on its right side does not */
    var step = ((Math.round(ang / 0.105) % 60) + 60) % 60, C = sky.skin(), id = 'm' + step + ',' + sq + C.page, a = step * 0.10472, c = Math.cos(a), s = Math.sin(a), rx = R + sq, ry = R - sq * 1.5;
    return inks[id] || (inks[id] = sky.bake(R * 2 + 8, R * 2, function (x, y) {
      var u = (x + 0.5 - R - 4) / rx * R, v = (y + 0.5 - R * 2 + ry) / ry * R, i, p, q;
      if (Math.hypot(u, v) >= R) return '';
      if (Math.hypot(u + 6, v + 4.5) >= R + 2.5) return C.moon[2];
      p = u * c + v * s; q = v * c - u * s;
      for (i = 0; i < HOLES.length; i++) if (Math.hypot(p - HOLES[i][0], q - HOLES[i][1]) < HOLES[i][2]) return C.moon[1];
      return C.moon[0];
    }));
  }

  /* ── the two pieces ─────────────────────────────────────────────── */
  var moonEl = document.createElement('canvas'), btn: any = document.createElement('button'), catEl = document.createElement('canvas'), mk = moonEl.getContext('2d'), ck = catEl.getContext('2d');
  if (!mk || !ck) return;
  moonEl.className = 'moon'; moonEl.setAttribute('aria-hidden', 'true');
  btn.type = 'button'; btn.className = 'mooncat'; btn.setAttribute('aria-label', 'pet the cat');
  btn.appendChild(catEl); document.body.appendChild(moonEl); document.body.appendChild(btn);
  function put(el, inPage, x, y) {   /* in the page while it rests on something there, else on the screen */
    var pos = inPage ? 'absolute' : 'fixed';
    if (el.__pos !== pos) { el.__pos = pos; el.style.position = pos; }
    var t = 'translate3d(' + Math.round(x + (inPage ? scrollX : 0)) + 'px,' + Math.round(y + (inPage ? scrollY : 0)) + 'px,0)';
    if (el.__t !== t) { el.__t = t; el.style.transform = t; }
  }
  function show(el, on) { if (el.hidden === on) el.hidden = !on; }

  /* ── the run ────────────────────────────────────────────────────────
     hi and lo: how far down the screen a window's top is when the moon lands
     on it and when it lets go. a and b: where along the top it lands and
     leaves, as a share of the width plus px. out: it rolls off that end and falls
     beside the window, not behind it. sink: it sets behind the photo
     and only its top shows, so the picture stays clear. */
  var SEATS: any[] = [
    { q: '#about .win', hi: 0.8, lo: 0.21, a: [1, -70], b: [0, 0], out: -1 },
    { q: '#work .win', hi: 0.8, lo: 0.21, a: [0, 220], b: [1, 0], out: 1 },
    { q: '.gal__slide[data-pos="0"] .holo', hi: 0.75, lo: -0.12, a: [1, -90], b: [0.4, 0], sink: 26 },
    { q: '#contact .win', hi: 0.62, lo: -9, a: [0, 240], b: [1, -60] }
  ];
  var S = 3, vw = 0, vh = 0, r = 60;
  function mix(a, b, k) { return a + (b - a) * k; }
  function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(k) { return k * k * (3 - 2 * k); }
  function goal(y) {
    var i, s, el, b, top, from, to, max = document.documentElement.scrollHeight - vh, last: any = { x: vw * 0.87, y: vh * 0.35, at: 0 }, k, foot;
    if (reduce) return { x: last.x, y: last.y, seat: null };
    if (max > 0 && y > max - 160 && document.body.classList.contains('is-foot')) {
      foot = sky.foot(); el = document.querySelector(SEATS[3].q); b = el && el.getBoundingClientRect();
      return { x: landed || !b ? foot.x + 2 * S : b.right + r + 8, y: foot.ground + 4 * S - r, seat: 'ground' };
    }
    for (i = 0; i < SEATS.length; i++) {
      s = SEATS[i]; el = document.querySelector(s.q); if (!el) continue;
      b = el.getBoundingClientRect(); if (!b.width) continue;
      top = b.top + y; from = top - s.hi * vh; to = Math.min(top - s.lo * vh, max - 160);
      k = s.sink ? r - s.sink * S / 2 : -r;
      if (y < from) {   /* on the way down to it */
        k = cl((y - last.at) / ((from - last.at) * 0.8 || 1));   /* there a little early: the window comes up under it */
        if (k > 0.5 && el.classList.contains('rev')) el.classList.add('is-shown');   /* and is open by then */
        return { x: mix(last.x + (last.out || 0) * (r + 10) * smooth(cl(k * 5)), b.left + b.width * s.a[0] + s.a[1], smooth(last.out ? cl((k - 0.45) / 0.55) : k)), y: mix(last.y, s.hi * vh + (s.sink ? r - s.sink * S / 2 : -r), Math.pow(k, 1.6)), seat: null };
      }
      if (y <= to) return { x: mix(b.left + b.width * s.a[0] + s.a[1], b.left + b.width * s.b[0] + s.b[1], smooth(cl((y - from) / ((s.sink ? 0.8 : 1) * (to - from) || 1)))), y: b.top + k, seat: s, el: el };
      last = { x: b.left + b.width * s.b[0] + s.b[1], y: s.lo * vh + k, at: to, out: s.out };
    }
    return { x: last.x, y: Math.max(last.y, r), seat: null };
  }

  /* ── the ball and its rider ─────────────────────────────────────── */
  var mx = 0, my = 0, vy = 0, ang = 0, seat: any = null, off = 0, voff = 0, bouncing = false, landed = false, squash = 0, roll = 0, lastY = 0, fresh = true;
  var ride = 'moon', gap = 0, vgap = 0, leapT = 0, lx = 0, ly = 0, ph = 0, dir = -1, crouch = 0, stir = -1e9, stoodAt = 0, wake = 0, cx = 0, cy = 0;
  /* only once the page has been clicked: before that it is silent anyway, and starting the audio costs a 50 ms frame */
  function thud() { var u: any = navigator.userActivation; if ((!u || u.hasBeenActive) && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }
  function land(v, g) {   /* the window gives, the stars round it jump */
    squash = v > 700 ? 2 : 1; crouch = 130; landed = true;
    sky.ring(mx, my + r);
    if (v > 500) thud();
    if (g.el && g.el.animate && !(NEU.juice && NEU.juice.noShake)) g.el.animate([{ translate: '0 0' }, { translate: '0 ' + (v > 700 ? 4 : 2) + 'px' }, { translate: '0 0' }], { duration: 150, easing: 'steps(3, end)' });
  }
  function step(now, dt) {
    var g = goal(scrollY), sec = dt / 1000, grav = 3.4 * vh, ox = mx, oy = my, n, foot;
    if (fresh) { fresh = false; mx = g.x; my = g.y; seat = g.seat; off = voff = vy = roll = gap = vgap = 0; landed = seat === 'ground'; ride = landed ? 'stone' : 'moon'; if (scrollY > 40) stir = now; return g; }
    if (g.seat !== seat) {
      if (g.seat) {
        off = g.y - my; voff = -Math.max(vy, 0); bouncing = off > 2;
        if (!bouncing && !seat && scrollY > lastY && off > -r * 1.6) { off = 0; voff = 0.34 * vh; bouncing = true; land(400, g); }   /* scooped up by a window on its way past */
      }
      if (seat === 'ground' || g.seat === 'ground') landed = false;
      seat = g.seat;
    }
    mx += (g.x - mx) * (1 - Math.exp(-dt / (seat === 'ground' && landed ? 260 : 110)));
    if (seat && off >= -1) {   /* falling on to something, or resting on it */
      if (bouncing) {
        voff -= grav * sec; off += voff * sec;
        if (off <= 0) { n = -voff; off = 0; if (n > 170) { voff = Math.min(n * 0.4, vh * 0.62); land(n, g); } else { voff = 0; bouncing = false; landed = true; } }
      } else off = 0;
      my = g.y - off;
    } else {                   /* afloat, or rising to a window above */
      my += (g.y + (seat ? 0 : Math.round(Math.sin(now / 900) * 2)) - my) * (1 - Math.exp(-dt / 85));
      if (seat) { off = g.y - my; if (Math.abs(off) < 3) { off = 0; landed = true; } else if (off > 0) { bouncing = true; voff = 0; } }
    }
    vy = (my - oy) / (sec || 1); lastY = scrollY;
    ang += (mx - ox) / r;
    roll += ((mx - ox) / S / (sec || 1) - roll) * Math.min(1, dt / 70);
    if (squash > 0) squash = Math.max(0, squash - dt / 45);
    if (crouch > 0) crouch -= dt;
    if (Math.abs(roll) > 4 || Math.abs(vy) > 60) stir = now;

    /* the cat is loose on top: when the moon drops faster than a cat falls, there is air under it */
    if (ride === 'moon') {
      n = seat && !bouncing ? 0 : vy; vgap += grav * 0.8 * sec; gap += (n - vgap) * sec;   /* vgap: how fast the cat itself is falling */
      if (gap <= 0) { if (vgap - n > 260 && crouch <= 0) crouch = 110; gap = 0; vgap = n; }
      else if (gap > 10 * S) { gap = 10 * S; vgap = n; }
      cx = mx; cy = my - r - gap;
      foot = sky.foot();
      if (seat === 'ground' && landed && !bouncing && foot.up && Math.abs(mx - g.x) < 5) hop(now);
    } else {
      foot = sky.foot();
      if (ride === 'stone' && seat !== 'ground') hop(now);
      n = cl((now - leapT) / 520);
      if (ride === 'off' || ride === 'on') {
        if (ride === 'off' ? seat !== 'ground' : seat === 'ground') { ride = ride === 'off' ? 'on' : 'off'; leapT = now; lx = cx; ly = cy; n = 0; }
        ox = ride === 'off' ? foot.x : mx; oy = ride === 'off' ? foot.stone : my - r;
        cx = mix(lx, ox, n); cy = mix(ly, oy, n) - Math.sin(Math.PI * n) * 24 * S;
        dir = ox >= lx ? 1 : -1;
        if (n >= 1) { ride = ride === 'off' ? 'stone' : 'moon'; crouch = 140; gap = vgap = 0; thud(); }
      } else if (ride === 'stone') { cx = foot.x; cy = foot.stone; }
    }
    return g;
  }
  function hop(now) { ride = ride === 'stone' ? 'on' : 'off'; leapT = now; lx = cx; ly = cy; }

  /* ── drawing the cat ────────────────────────────────────────────── */
  function F(x, y, w, hh, col) { ck.fillStyle = col; ck.fillRect(x, y, w, hh); }
  function face(hx, hy, lid, look, flick, under, wide) {
    var C = sky.skin(), k, u;
    ck.drawImage(ink(flick ? 'flick' : 'head', flick ? FLICK : HEAD, false, under), hx, hy);
    for (k = 0; k < 2; k++) {
      u = hx + 2 + k * 3;
      if (lid === 2) { F(u, hy + 5, 2, 1, C.cat[3]); continue; }
      F(u, hy + (lid ? 5 : wide ? 3 : 4), 2, lid ? 1 : wide ? 3 : 2, C.flame[1]);
      if (wide) F(u + (look > 0 ? 1 : 0), hy + 4, 1, 1, C.cat[0]);
      else if (look) F(u + (look > 0 ? 1 : 0), hy + (lid ? 5 : 4), 1, lid ? 1 : 2, C.cat[0]);
    }
  }
  function tail(x, y, d, now, how, under) {   /* nine bones, each a beat behind the one before it */
    var C = sky.skin(), k, u, v;
    for (k = 0; k < 9; k++) {
      if (how === 'run') { u = x - d * k; v = y - Math.round(k * 0.35 + Math.sin(now / 90 - k * 0.55) * k * 0.22); }
      else if (how === 'fright') { u = x - d * Math.round(k * 0.3 + Math.sin(now / 40 + k) * 0.4); v = y - k; }
      else { u = x - d * Math.round(Math.min(k, 5) * 0.5); v = y - k + (k > 6 ? 1 : 0); u -= Math.round(Math.sin(now / 480 - k * 0.4) * k * 0.2); }
      F(u, v, how === 'run' ? 1 : 2, how === 'run' ? 2 : 1, C.cat[0]);
      if (how === 'run') { F(u, v - 1, 1, 1, C.cat[2]); F(u, v + 2, 1, 1, C.cat[under ? 3 : 2]); } else { F(u - 1, v, 1, 1, C.cat[2]); F(u + 2, v, 1, 1, C.cat[2]); }
    }
  }
  function hang(x, y, now, slow) {   /* sitting, the tail hangs down whatever it sits on */
    var C = sky.skin(), k, u;
    for (k = 0; k < 11; k++) {
      u = x + 1 + Math.round([0, -1, -1, -2, -2, -2, -2, -1, -1, 0, 1][k] * 0.8 + Math.sin(now / slow - k * 0.38) * Math.pow(k / 10, 1.4) * (slow < 400 ? 3 : 2.2));
      F(u, y + 7 + k, k > 8 ? 1 : 2, 1, C.cat[0]); F(u - 1, y + 7 + k, 1, 1, C.cat[2]);
      if (k === 10) F(u, y + 7 + k, 1, 1, C.cat[3]);
    }
  }
  function limbs(key, p, d, round, now, how, wide, under) {
    ck.drawImage(ink(key + (round ? 'r' : ''), pose(key, p, round), d < 0, under), d < 0 ? OX * 2 - GW : 0, 0);
    tail(OX + Math.round(d * p.hip[0]) - d * 2, OY + Math.round(p.hip[1]) - 1, d, now, how, under);
    face(OX + (d > 0 ? Math.round(p.head[0]) : -Math.round(p.head[0]) - 9), OY + Math.round(p.head[1]), 0, d, false, under, wide);
  }
  var shapes: any = {};
  function pose(key, p, round) { var id = key + (round ? 'r' : ''); return shapes[id] || (shapes[id] = shape(p, round)); }

  var asleep = false, pets = 0, petAt = -1e9, swat = -1e9, handX = 0, strokes = 0;
  function sitting(now, under) {   /* one small thing at a time, seconds apart: that is what makes a cat calm */
    var x = OX - 6, y = OY - 10, t = reduce ? 0 : Math.floor(now / 90) * 90, beat = t % 13000, hx = 0, hy = 0, lid = 0, look = 0, u = beat % 4700, petted = now - petAt < 900, hit = now - swat, C = sky.skin();
    hang(x, y, t, petted ? 260 : 620);
    ck.drawImage(ink('sit', SIT, false, under), x, y);
    if (hit < 420) {   /* enough. */
      u = handX < cx ? -1 : 1; hx = u;
      for (var k = 0; k < 7; k++) { F(OX + u * (3 + k) - (u < 0 ? 1 : 0), y + 1 - (hit < 140 ? k >> 1 : hit < 280 ? 1 : -(k >> 2)), 2, 2, C.cat[0]); F(OX + u * (3 + k) - (u < 0 ? 1 : 0), y - (hit < 140 ? k >> 1 : hit < 280 ? 1 : -(k >> 2)), 2, 1, C.cat[3]); }
      face(x + 3 + hx, y - 7, 0, u, true, under, true); return;
    }
    if (petted) { hx = handX < cx - S * 3 ? -1 : handX > cx + S * 3 ? 1 : 0; hy = strokes & 1; lid = 2; }
    else {
      look = pointer.x >= 0 && Math.abs(pointer.x - cx) > 9 * S && Math.abs(pointer.x - cx) < vw * 0.3 ? pointer.x > cx ? 1 : -1 : 0; hx = look;
      lid = u > 4320 ? u < 4410 || u >= 4590 ? 1 : 2 : 0;
      if (beat > 11600 && beat < 12700) lid = beat < 11780 || beat > 12500 ? 1 : 2;
    }
    face(x + 3 + hx, y - 7 + hy, lid, look, beat > 5900 && beat < 6350 && !!(beat / 90 & 1), under, false);
  }
  function drawCat(now, dxCells) {
    var speed = Math.abs(roll), under = ride !== 'stone', petted = now - petAt < 900 || now - swat < 420, t, k, p, C = sky.skin();
    asleep = ride === 'moon' && !seat && (reduce || now - stir > 14000);
    ck.setTransform(1, 0, 0, 1, 0, 0); ck.clearRect(0, 0, GW, GH);
    if (asleep) {
      wake = now; t = reduce ? 0 : now; k = Math.floor(t / 1300) & 1;
      ck.drawImage(ink('curl', shapes.curl || (shapes.curl = curl()), false, under), 0, 0);
      face(OX + 2, OY - 8 + k, 2, 0, petted && !!(Math.floor(now / 90) & 1), under, false);
      if (!petted && !reduce) for (k = 0; k < 2; k++) { p = (t / 2600 + k * 0.5) % 1; ck.globalAlpha = p < 0.8 ? 1 : 0.4; F(OX + 12 + Math.round(p * 4), OY - 9 - Math.round(p * 10), 3, 1, C.moon[1]); F(OX + 13 + Math.round(p * 4), OY - 8 - Math.round(p * 10), 1, 1, C.moon[1]); F(OX + 12 + Math.round(p * 4), OY - 7 - Math.round(p * 10), 3, 1, C.moon[1]); ck.globalAlpha = 1; }
      return;
    }
    if (ride === 'off' || ride === 'on') {
      k = (now - leapT) / 520;
      limbs(k < 0.12 ? 'crouch' : k < 0.45 ? 'up' : k < 0.7 ? 'run3' : 'down', k < 0.12 ? POSE.crouch : k < 0.45 ? POSE.up : k < 0.7 ? RUN[3] : POSE.down, dir, false, now, 'run', false, true); return;
    }
    if (speed > 3) dir = roll > 0 ? -1 : 1;   /* it runs against the roll */
    if (ride === 'moon' && gap > 2 * S) { limbs('splay', POSE.splay, dir, true, now, 'fright', true, under); return; }
    if (crouch > 0) { limbs('crouch', POSE.crouch, dir, ride === 'moon', now, 'up', false, under); return; }
    if (ride === 'moon' && speed > 42) { ph = (ph + dxCells / 27) % 1; k = Math.floor(ph * 6); limbs('run' + k, RUN[k], dir, true, now, 'run', false, under); stoodAt = now; return; }
    if (ride === 'moon' && (speed > 4 || now - stoodAt < 160)) { if (speed > 4) stoodAt = now; ph = (ph + dxCells / 10.3) % 1; k = Math.floor(ph * 8); limbs('walk' + k, walk(k / 8), dir, true, now, 'up', false, under); return; }
    if (now - wake < 700 && !petted) { limbs('bow', POSE.bow, dir, ride === 'moon', now, 'up', false, under); return; }
    sitting(now, under);
  }

  /* ── petting ────────────────────────────────────────────────────────
     Strokes, not clicks: the hand has to move. Every third one shakes a star
     out of the fur and it stays in the sky. Too many without a pause and the
     cat has had enough, as cats do. */
  var pointer = { x: -999, y: -999 }, hand = document.getElementById('petHand'), dragged = 0, over = false;
  function stroke(now, x) {
    if (now - swat < 1300) return;
    if (now - petAt > 1500) pets = 0;
    petAt = now; handX = x; pets++; strokes++;
    if (NEU.sfx && NEU.sfx.purr) NEU.sfx.purr();
    if (strokes % 3 === 0) sky.gift(cx, cy - 12 * S);
    if (pets > 13 && !asleep) { pets = 0; swat = now; petAt = -1e9; if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh(); if (hand) hand.classList.add('is-swatted'); }
  }
  function lead(e) {
    if (!hand || e.pointerType === 'touch') return;
    if (!over) { over = true; hand.hidden = false; hand.classList.remove('is-pet', 'is-swatted'); hand.classList.add('is-stroking'); }
    lay(e.clientX);
  }
  function lay(x) {   /* on top of the head, whatever the pointer's height, so the face stays in view */
    hand.style.width = 11 * S + 'px'; hand.style.left = Math.max(cx - 9 * S, Math.min(cx + 9 * S, x)) + 'px'; hand.style.top = cy - (asleep ? 6 : 14 - (strokes & 1)) * S + 'px';
  }
  addEventListener('pointermove', function (e) { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  btn.addEventListener('pointermove', function (e) {
    lead(e); dragged += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) * 0.5;
    if (dragged > 26) { dragged = 0; stroke(performance.now(), e.clientX); }
  });
  btn.addEventListener('pointerleave', function () { over = false; dragged = 0; if (hand) { hand.classList.remove('is-stroking', 'is-swatted'); hand.hidden = true; hand.style.width = ''; } });
  btn.addEventListener('click', function (e) {
    var now = performance.now();
    stroke(now, e.detail ? e.clientX : cx);
    if (e.detail || !hand || reduce) return;   /* from the keyboard: the hand comes down by itself */
    hand.hidden = false; lay(cx);
    hand.classList.remove('is-pet', 'is-stroking'); void hand.offsetWidth; hand.classList.add('is-pet');
  });

  /* ── loop ───────────────────────────────────────────────────────── */
  var seen = 0, drew = 0;
  function size() {
    vw = innerWidth; vh = innerHeight; S = sky.scale(); r = R * S;
    moonEl.width = R * 2 + 8; moonEl.height = R * 2; catEl.width = GW; catEl.height = GH;
    moonEl.style.width = (R * 2 + 8) * S + 'px'; moonEl.style.height = R * 2 * S + 'px';
    btn.style.width = catEl.style.width = GW * S + 'px'; btn.style.height = catEl.style.height = GH * S + 'px';
    fresh = true;
  }
  function covers(q) { var b: any = document.querySelector(q.q); b = b && b.getBoundingClientRect(); return b && b.bottom > cy - 20 * S && b.top < cy + 2 * S && b.left < cx + 14 * S && b.right > cx - 14 * S; }
  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden || document.body.classList.contains('is-playing') || (NEU.kernel && NEU.kernel.current())) { seen = now; return; }
    var dt = Math.min(50, now - seen), ox = mx, busy, g, onGround, inPage;
    seen = now; g = step(now, dt);
    busy = Math.abs(roll) > 1 || bouncing || gap || crouch > 0 || squash || ride === 'on' || ride === 'off' || now - petAt < 1000 || now - swat < 500;
    onGround = seat === 'ground'; inPage = !!seat && !onGround && off >= 0;
    if (reduce) { ride = document.body.classList.contains('is-foot') ? 'stone' : 'moon'; if (ride === 'stone') { cx = sky.foot().x; cy = sky.foot().stone; } }
    put(moonEl, inPage, mx - r - 4 * S, my - r); put(btn, inPage && ride === 'moon', cx - OX * S, cy - OY * S);
    if ((ride === 'on' || ride === 'moon' && !(seat && off >= 0)) && SEATS.some(covers)) { if (btn.style.zIndex !== '1') btn.style.zIndex = '1'; }   /* passing a window: behind it, with its moon */
    else if (btn.style.zIndex) btn.style.zIndex = '';
    show(moonEl, !onGround && my > -r * 1.5 && (!reduce || scrollY < vh * 0.5));
    show(btn, cy > -4 * S && cy < vh + 20 * S && (!reduce || ride === 'stone' || scrollY < vh * 0.5));
    if (busy || now - drew > 90) { if (!busy) dt = now - drew; drew = now; mk.clearRect(0, 0, moonEl.width, moonEl.height); mk.drawImage(moonInk(ang, Math.ceil(squash)), 0, 0); drawCat(now, Math.abs(mx - ox) / S); }
    if (Math.abs(mx - moon.x) > 0.5 || Math.abs(my - moon.y) > 0.5) { moon.x = mx; moon.y = my; sky.stir(); }
    moon.ground = onGround;
    if (!busy && warm.length) warm.pop()();
  }
  /* bones are slow to ink the first time: do one a tick while nothing moves, before anyone scrolls */
  var warm = [];
  RUN.forEach(function (q, i) { warm.push(function () { pose('run' + i, q, true); }); });
  [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (i) { warm.push(function () { pose('walk' + i, walk(i / 8), true); }); });
  ['crouch', 'splay', 'bow'].forEach(function (k) { warm.push(function () { pose(k, POSE[k], true); }); });
  ['up', 'down'].forEach(function (k) { warm.push(function () { pose(k, POSE[k], false); }); });
  /* what the sky needs: where the ball is, so stars make way for it, and its picture once it is behind the graves */
  var moon = NEU.moon = { x: -999, y: -999, r: r, ground: false, art: function () { return moonInk(ang, Math.ceil(squash)); }, pad: 4,
    cat: { get ride() { return ride; }, get petted() { return strokes; }, get swatted() { return swat > 0; }, sheet: function (k, i, d) { ck.clearRect(0, 0, GW, GH); limbs(k + i, k === 'run' ? RUN[i] : k === 'walk' ? walk(i / 8) : POSE[k], d || 1, true, 0, k === 'run' ? 'run' : k === 'splay' ? 'fright' : 'up', k === 'splay', true); return catEl; } } };
  addEventListener('resize', size, { passive: true });
  size(); moon.r = r;
  requestAnimationFrame(tick);
})();
