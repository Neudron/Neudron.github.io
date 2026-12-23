/* exo remake — "three machines, three questions".
   Thanatos is a train, Ares is four hands you can break, the twins play Undertale's oldest rule.

   REPLACES: js/act4/boss-exo.ts, exo-thanatos.ts, exo-ares.ts, exo-twins.ts, exo-combos.ts
     (look-exo.ts stays: arena, mech sprites, portraits are baked from it).
   ENGINE CHANGES IF ACCEPTED: none in core. NEU.exo and the 'exo' kernel scene are
     registered again here; index.html drops the five scripts above.

   Infernum names in comments: Thanatos AggressiveCharge (straight), ExoBomb (loop),
   RefractionRotorRays (cross), MaximumOverdrive (spiral, signature); Ares LaserSpinBursts,
   tesla/plasma/gauss cannons, PrecisionBlasts (signature); ExoMechComboAttackContent (pairs).

   Every hazard is data plus one pure hurtAt(): the drawing, the collision, the bot and
   proof() all read the same numbers, so what is drawn is what hurts. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU = (window as any).NEU || {};
  var ORDER = ['thanatos', 'ares', 'twins'];
  var LABEL: any = { thanatos: 'THANATOS', ares: 'ARES', twins: 'ARTEMIS + APOLLO' };
  var LINE: any = { thanatos: 'one long body.', ares: 'four hands.', twins: 'two eyes. one rule.' };
  var CAN = ['laser', 'tesla', 'plasma', 'gauss'];
  var CANCOL: any = { laser: 0xE04A3A, tesla: 0x3BE2C8, plasma: 0x9A7CFF, gauss: 0xE6C15A };
  var ORANGE = 0xF28A2E, GREEN = 0x4FD06A, BONE = 0xEDE7DE, VIOLET = 0x9A7CFF, BLOOD = 0xD0303C;
  var WARN = 32, SOULR = 3.2, CARS = 8, PITCH = 130;

  /* ════ geometry ═══════════════════════════════════════════════════ */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function segDist(px, py, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, u = l ? clamp(((px - x0) * dx + (py - y0) * dy) / l, 0, 1) : 0;
    return Math.hypot(px - x0 - dx * u, py - y0 - dy * u);
  }
  function path(pts) {
    var out = [pts[0]], len = [0], i, k, n, a, b, d;
    for (i = 1; i < pts.length; i++) {
      a = pts[i - 1]; b = pts[i]; d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!d) continue;
      n = Math.ceil(d / 8);
      for (k = 1; k <= n; k++) {
        out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
        len.push(len[len.length - 1] + d / n);
      }
    }
    return { pts: out, len: len, total: len[len.length - 1] };
  }
  function at(p, s) {
    var lo = 0, hi = p.len.length - 1, mid, a, b, u;
    s = clamp(s, 0, p.total);
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (p.len[mid] <= s) lo = mid; else hi = mid; }
    a = p.pts[lo]; b = p.pts[hi]; u = (s - p.len[lo]) / ((p.len[hi] - p.len[lo]) || 1);
    return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  function arcPts(cx, cy, r0, r1, a0, a1) {
    var out = [], n = Math.ceil(Math.abs(a1 - a0) * Math.max(r0, r1) / 12) + 1, i, u, r;
    for (i = 0; i <= n; i++) { u = i / n; r = r0 + (r1 - r0) * u; out.push([cx + Math.cos(a0 + (a1 - a0) * u) * r, cy + Math.sin(a0 + (a1 - a0) * u) * r]); }
    return out;
  }

  /* ════ hazards ════════════════════════════════════════════════════ */
  function cars(h, k) {
    var i, c, p, a, q, s, out;
    if (h.ck === k) return h.cv;
    s = (k - h.warn) * h.speed / 60; out = [];
    for (i = 0; i < CARS; i++) {
      c = s - i * PITCH;
      if (c < -40 || c > h.path.total + 40) continue;
      p = at(h.path, c - 22); q = at(h.path, c + 22); a = at(h.path, c);
      out.push({ i: i, x: a.x, y: a.y, x0: p.x, y0: p.y, x1: q.x, y1: q.y });
    }
    h.ck = k; h.cv = out;
    return out;
  }
  function beamAng(h, k) { return h.a0 + (h.a1 - h.a0) * clamp((k - h.warn) / h.dur, 0, 1); }
  /* k = frames since the hazard was born. Harmless until h.warn. */
  function hurtAt(h, k, x, y, moving, pad?) {
    var t = k - h.warn, i, c, s, p, q, a, r = SOULR + (pad || 0), pos;
    if (t < 0 || k >= h.end) return false;
    if ((h.col === 'o' && moving) || (h.col === 'g' && !moving)) return false;
    switch (h.k) {
      case 'train':
        c = cars(h, k);
        for (i = 0; i < c.length; i++) {
          p = c[i];
          if (Math.abs(p.x - x) > 70 || Math.abs(p.y - y) > 70) continue;
          if (p.i === 0 ? Math.hypot(p.x - x, p.y - y) < 26 + r : segDist(x, y, p.x0, p.y0, p.x, p.y) < 15 + r || segDist(x, y, p.x, p.y, p.x1, p.y1) < 15 + r) return true;
        }
        return false;
      case 'beam':
        a = beamAng(h, k);
        return segDist(x, y, h.x, h.y, h.x + Math.cos(a) * 1600, h.y + Math.sin(a) * 1600) < 9 + r;
      case 'fence':
        return segDist(x, y, h.x0, h.y0, h.x1, h.y1) < 5 + r;
      case 'blast':
        return Math.hypot(x - h.x, y - h.y) > h.r - r;
      case 'zone':
        return Math.hypot(x - h.x, y - h.y) < h.r + r;
      case 'shot':
        return Math.hypot(x - h.x - h.vx * t / 60, y - h.y - h.vy * t / 60) < h.r + r;
      case 'wall':
        pos = h.p + h.v * t / 60;
        if (Math.abs((h.axis === 'x' ? x : y) - pos) >= 7 + r) return false;
        c = h.axis === 'x' ? y : x;
        return !(h.g1 > h.g0 && c > h.g0 + r && c < h.g1 - r);
      case 'run':
        s = clamp(t / h.dur, 0, 1);
        return Math.hypot(x - h.x0 - (h.x1 - h.x0) * s, y - h.y0 - (h.y1 - h.y0) * s) < h.r + r;
    }
    return false;
  }

  /* ════ attack builders ════════════════════════════════════════════
     c = { b, px, py, n (times this attack has run), rnd }. Each returns { hz, dur, big }.
     hz[i].at = frames after the attack starts. */
  function A(c) {
    var hz = [], b = c.b;
    var o = {
      b: b, hz: hz,
      L: b.AX, R: b.AX + b.AW, T: b.AY, B: b.AY + b.AH, CX: b.AX + b.AW / 2, CY: b.AY + b.AH / 2,
      train: function (atF, pts, speed, warn?) {
        var p = path(pts), w = warn || WARN;
        hz.push({ k: 'train', at: atF, warn: w, path: p, speed: speed, end: w + Math.ceil((p.total + (CARS - 1) * PITCH) / speed * 60) });
      },
      beam: function (atF, x, y, a0, a1, warn, dur) { hz.push({ k: 'beam', at: atF, warn: warn, x: x, y: y, a0: a0, a1: a1, dur: dur, end: warn + dur }); },
      fence: function (atF, x0, y0, x1, y1, dur, warn?) { var w = warn || WARN; hz.push({ k: 'fence', at: atF, warn: w, x0: x0, y0: y0, x1: x1, y1: y1, end: w + dur }); },
      blast: function (atF, x, y, warn) { hz.push({ k: 'blast', at: atF, warn: warn, x: x, y: y, r: 62, end: warn + 16 }); },
      lob: function (atF, from, x, y, spin) {
        var i, a;
        hz.push({ k: 'zone', at: atF, warn: 46, x: x, y: y, r: 34, end: 58, from: from });
        for (i = 0; i < 6; i++) { a = spin + i * Math.PI / 3; hz.push({ k: 'shot', at: atF, warn: 46, x: x, y: y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, r: 6, end: 46 + 260, ghost: 1 }); }
      },
      /* a curtain of fire: axis 'x' is a vertical wall crossing left/right */
      wall: function (atF, axis, dir, col, speed, gap?, warn?) {
        var w = warn || WARN, lo = axis === 'x' ? b.AX : b.AY, span = axis === 'x' ? b.AW : b.AH;
        hz.push({ k: 'wall', at: atF, warn: w, axis: axis, col: col, p: dir > 0 ? lo + 12 : lo + span - 12, v: dir * speed,
          g0: gap ? gap[0] : 0, g1: gap ? gap[1] : 0, end: w + Math.ceil((span - 20) / speed * 60) });
      },
      run: function (atF, who, x0, y0, x1, y1, warn) { hz.push({ k: 'run', at: atF, warn: warn, who: who, x0: x0, y0: y0, x1: x1, y1: y1, dur: 40, r: 30, end: warn + 40 }); },
      done: function (big?, dur?) {
        var d = 0, i;
        for (i = 0; i < hz.length; i++) if (hz[i].k !== 'fence' && hz[i].at + hz[i].end > d) d = hz[i].at + hz[i].end;
        return { hz: hz, dur: dur || d, big: !!big };
      }
    };
    return o;
  }
  var ATK: any = {
    /* ── Thanatos ── */
    straight: function (c) {
      var a = A(c), y = clamp(c.py, a.T + 24, a.B - 24), x = clamp(c.px, a.L + 24, a.R - 24), d = c.n % 2 ? -1 : 1;
      if (c.n % 3 === 1) a.train(0, [[x, d > 0 ? a.T - 90 : a.B + 90], [x, d > 0 ? a.B + 90 : a.T - 90]], 330);
      else a.train(0, [[d > 0 ? a.L - 90 : a.R + 90, y], [d > 0 ? a.R + 90 : a.L - 90, y]], 340);
      if (c.n >= 2) { var y2 = y > a.CY ? y - 130 : y + 130; a.train(70, [[d > 0 ? a.R + 90 : a.L - 90, y2], [d > 0 ? a.L - 90 : a.R + 90, y2]], 340); }
      return a.done();
    },
    bend: function (c) {
      var a = A(c), d = c.n % 2 ? -1 : 1, x = clamp(c.px, a.L + 110, a.R - 110), y = clamp(c.py, a.T + 30, a.B - 30);
      var down = y > a.CY ? -1 : 1, r = 70, sx = d > 0 ? a.L - 90 : a.R + 90;
      var pts = [[sx, y]].concat(arcPts(x - d * r, y + down * r, r, r, -down * Math.PI / 2, d > 0 ? 0 : -down * Math.PI), [[x, down > 0 ? a.B + 90 : a.T - 90]]);
      a.train(0, pts, 320);
      if (c.n >= 1) a.train(95, [[x + d * 120, down > 0 ? a.B + 90 : a.T - 90], [x + d * 120, down > 0 ? a.T - 90 : a.B + 90]], 340);
      return a.done();
    },
    loop: function (c) {
      var a = A(c), r = c.n % 2 ? 84 : 100, x = clamp(c.px, a.L + r + 20, a.R - r - 20), y = clamp(c.py, a.T + r + 6, a.B - r - 6), d = c.n % 2 ? -1 : 1;
      var sx = d > 0 ? a.L - 90 : a.R + 90;
      var pts = [[sx, y + r]].concat(arcPts(x, y, r, r, Math.PI / 2, Math.PI / 2 - d * Math.PI * 4), [[d > 0 ? a.R + 90 : a.L - 90, y + r]]);
      a.train(0, pts, 300, 40);
      return a.done(true);
    },
    cross: function (c) {
      var a = A(c), x = clamp(c.px, a.L + 60, a.R - 60), y = clamp(c.py, a.T + 60, a.B - 60), H = a.b.AH + 90;
      var s = c.n % 2 ? -1 : 1;
      a.train(0, [[x - H / 2, y - s * H / 2], [x + H / 2, y + s * H / 2]], 320, 40);
      a.train(62, [[x + H / 2, y - s * H / 2], [x - H / 2, y + s * H / 2]], 320, 40);
      if (c.n >= 1) a.train(124, [[a.L - 90, y], [a.R + 90, y]], 340, 40);
      return a.done(true);
    },
    spiral: function (c) {
      var a = A(c), x = a.CX, y = a.CY, r = Math.min(a.b.AH / 2 - 8, 190);
      var pts = [[a.L - 90, y - r]].concat(arcPts(x, y, r, 54, -Math.PI / 2, Math.PI * 3.5), [[x + 54, a.T - 120]]);
      a.train(0, pts, 310, 45);
      return a.done(true);
    },
    sigTrain: function (c) {   /* MaximumOverdrive */
      var a = A(c), r = Math.min(a.b.AH / 2 - 10, 180), W = a.b.AH + 90, i;
      for (i = 0; i < 4; i++) a.train(i * 66, [[i % 2 ? a.R + 90 : a.L - 90, a.T + a.b.AH * [0.2, 0.75, 0.45, 0.62][i]], [i % 2 ? a.L - 90 : a.R + 90, a.T + a.b.AH * [0.2, 0.75, 0.45, 0.62][i]]], 380);
      a.train(420, [[a.CX - W / 2, a.T - 40], [a.CX + W / 2, a.B + 40]], 380);
      a.train(470, [[a.CX + W / 2, a.T - 40], [a.CX - W / 2, a.B + 40]], 380);
      a.train(720, [[a.L - 90, a.CY - r]].concat(arcPts(a.CX, a.CY, r, 50, -Math.PI / 2, Math.PI * 3.5), [[a.CX + 50, a.T - 120]]), 360, 45);
      return a.done(true);
    },
    /* ── Ares ── (c.m = cannon mouths) */
    laser: function (c) {
      var a = A(c), m = c.m.laser, pa = Math.atan2(c.py - m.y, c.px - m.x), d = c.n % 2 ? -1 : 1;
      a.beam(0, m.x, m.y, pa - d * 0.55, pa + d * 0.3, 40, 64);
      if (c.n >= 2) a.beam(96, m.x, m.y, pa + d * 0.8, pa, 40, 60);
      return a.done();
    },
    tesla: function (c) {
      var a = A(c), x = clamp(c.px + (c.px < a.CX ? 56 : -56), a.L + 90, a.R - 90), y = clamp(c.py - 56, a.T + 90, a.B - 90);
      if (c.n % 2) a.fence(0, a.L, y, a.R - 72, y, 180); else a.fence(0, x, a.T, x, a.B - 72, 180);
      if (c.n >= 2) a.fence(30, a.L + 72, y, a.R, y, 150);
      return a.done(false, 50);
    },
    plasma: function (c) {
      var a = A(c), n = c.n >= 1 ? 4 : 3, i, m = c.m.plasma;
      for (i = 0; i < n; i++) a.lob(i * 34, m,
        clamp(c.px + [0, -90, 80, -30][i], a.L + 20, a.R - 20), clamp(c.py + [0, 50, -40, -80][i], a.T + 20, a.B - 20), i * 0.5 + c.n * 0.3);
      return a.done(false, 3 * 34 + 70);
    },
    gauss: function (c) {
      var a = A(c), x = clamp(c.px + (c.px < a.CX ? 170 : -170), a.L + 70, a.R - 70), y = clamp(c.py + (c.py < a.CY ? 90 : -90), a.T + 70, a.B - 70);
      a.blast(0, x, y, 96);
      if (c.n >= 1) a.blast(130, clamp(x + (x < a.CX ? 190 : -190), a.L + 70, a.R - 70), clamp(a.T + a.B - y, a.T + 70, a.B - 70), 72);
      return a.done(true);
    },
    sigAres: function (c) {    /* PrecisionBlasts */
      var a = A(c), m = c.m.laser, x = c.px, y = c.py, i, hop = [[1, 1], [1, -1], [1, 1], [-1, -1], [-1, 1], [-1, -1]];
      /* six pockets, each a walk away from the last, wherever you started */
      for (i = 0; i < hop.length; i++) {
        var d = (c.px > a.CX ? -1 : 1) * hop[i][0];
        x += d * 180; if (x < a.L + 70 || x > a.R - 70) x -= d * 360;
        x = clamp(x, a.L + 70, a.R - 70);
        y = clamp(a.CY + (c.py > a.CY ? -1 : 1) * hop[i][1] * 90, a.T + 70, a.B - 70);
        a.blast(i * 118, x, y, i ? 82 : 100);
      }
      a.beam(760, m.x, m.y, 2.6, 0.55, 45, 110);
      a.beam(900, c.m.gauss.x, c.m.gauss.y, 0.55, 2.6, 45, 110);
      a.fence(760, a.CX, a.T + 72, a.CX, a.B, 260);
      return a.done(true);
    },
    /* ── Artemis (orange: keep moving) and Apollo (green: hold still) ── */
    artemis: function (c) {
      var a = A(c), i, d = c.n % 2 ? -1 : 1;
      for (i = 0; i < 2 + Math.min(1, c.n); i++) a.wall(i * 46, c.n % 3 === 2 ? 'y' : 'x', d, 'o', 230);
      return a.done();
    },
    apollo: function (c) {
      var a = A(c), i, d = c.n % 2 ? 1 : -1, t = [0, 52, 86];
      for (i = 0; i < 2 + Math.min(1, c.n); i++) a.wall(t[i], c.n % 3 === 1 ? 'y' : 'x', d, 'g', 230);
      return a.done();
    },
    alternate: function (c) {
      var a = A(c), seq = c.n % 2 ? ['g', 'o', 'o', 'g', 'o'] : ['o', 'g', 'o', 'g'], i;
      for (i = 0; i < seq.length; i++) a.wall(i * 48, 'x', seq[i] === 'o' ? 1 : -1, seq[i], 250);
      return a.done(true);
    },
    crossed: function (c) {
      var a = A(c), gx = clamp(c.px + (c.px < a.CX ? 150 : -150), a.L + 70, a.R - 70), gy = clamp(c.py + (c.py < a.CY ? 100 : -100), a.T + 60, a.B - 60);
      a.wall(0, 'x', 1, 'o', 210);
      a.wall(10, 'y', 1, 'g', 130, [gx - 50, gx + 50], 45);
      a.wall(210, 'y', -1, 'g', 210);
      a.wall(210, 'x', -1, 'o', 130, [gy - 45, gy + 45], 45);
      return a.done(true);
    },
    charge: function (c) {
      var a = A(c), d = c.n % 2 ? -1 : 1, y = clamp(c.py, a.T + 40, a.B - 40), x = clamp(c.px, a.L + 40, a.R - 40);
      a.run(0, 'artemis', d > 0 ? a.L : a.R, y, d > 0 ? a.R : a.L, y, 36);
      a.run(44, 'apollo', x, a.T, x, a.B, 36);
      a.wall(70, 'x', d, c.n % 2 ? 'g' : 'o', 260);
      return a.done();
    },
    sigTwins: function () {
      var c = arguments[0], a = A(c), seq = 'ogoggoogogo', t = 0, i;
      for (i = 0; i < seq.length; i++) { a.wall(t, i > 5 && i % 2 ? 'y' : 'x', i % 4 < 2 ? 1 : -1, seq[i], 240); t += i < 4 ? 58 : 48; }
      a.run(t + 60, 'artemis', a.L, a.CY - 70, a.R, a.CY + 70, 40);
      a.run(t + 60, 'apollo', a.R, a.CY - 70, a.L, a.CY + 70, 40);
      a.wall(t + 180, 'x', 1, 'o', 200);
      a.wall(t + 190, 'y', 1, 'g', 120, [a.CX - 60, a.CX + 60], 45);
      return a.done(true);
    },
    /* ── pairs ── ExoMechComboAttackContent: they move together */
    trainFence: function (c) {
      var a = A(c), y = clamp(c.py, a.T + 92, a.B - 92), d = c.n % 2 ? -1 : 1, pts = [], x;
      a.fence(0, a.L + 72, y - 88, a.R, y - 88, 300, 40);
      a.fence(0, a.L, y + 88, a.R - 72, y + 88, 300, 40);
      for (x = -110; x <= a.b.AW + 110; x += 20) pts.push([d > 0 ? a.L + x : a.R - x, y + Math.sin(x / 70) * 52]);
      a.train(10, pts, 300, 40);
      return a.done(true);
    },
    trainBeam: function (c) {   /* tesla broken: the laser rides along instead */
      var a = A(c), y = clamp(c.py, a.T + 40, a.B - 40), m = c.m.laser, pa = Math.atan2(c.py - m.y, c.px - m.x);
      a.train(0, [[c.n % 2 ? a.R + 90 : a.L - 90, y], [c.n % 2 ? a.L - 90 : a.R + 90, y]], 320, 40);
      a.beam(50, m.x, m.y, pa - 0.6, pa + 0.2, 45, 70);
      return a.done(true);
    },
    trainTwins: function (c) {
      var a = A(c), col = c.n % 2 ? 'g' : 'o', x = clamp(c.px, a.L + 40, a.R - 40), i;
      a.train(0, [[x, a.T - 90], [x, a.B + 90]], 300);
      for (i = 0; i < (col === 'o' ? 3 : 2); i++) a.wall(36 + i * 62, 'x', i % 2 ? -1 : 1, col, 220);
      return a.done(true);
    },
    pocketGreen: function (c) {   /* reach the pocket, then do not move in it */
      var a = A(c), x = clamp(c.px + (c.px < a.CX ? 170 : -170), a.L + 80, a.R - 80), y = clamp(c.py, a.T + 70, a.B - 70), col = c.n % 2 ? 'o' : 'g';
      var v = 240, travel = (x - a.L - 12) / v * 60, start = Math.max(0, Math.round(96 + 6 - travel - 32));
      a.blast(0, x, y, 96);
      a.wall(start, 'x', 1, col, v);
      return a.done(true);
    },
    lobTwins: function (c) {
      var a = A(c), col = c.n % 2 ? 'g' : 'o', i, m = c.m.plasma;
      for (i = 0; i < 3; i++) a.lob(i * 50, m, clamp(c.px + [0, 100, -100][i], a.L + 20, a.R - 20), clamp(c.py, a.T + 20, a.B - 20), i);
      a.wall(70, 'x', -1, col, 210); a.wall(150, 'x', 1, col, 210);
      return a.done(true);
    },
    crossBeam: function (c) {   /* only if both gauss and plasma are gone */
      var a = A(c), m = c.m.laser, pa = Math.atan2(c.py - m.y, c.px - m.x);
      a.beam(0, m.x, m.y, pa + 0.7, pa, 45, 70);
      a.wall(30, 'x', c.n % 2 ? -1 : 1, c.n % 2 ? 'g' : 'o', 230);
      return a.done(true);
    }
  };

  /* ════ the fight ══════════════════════════════════════════════════ */
  var box: any = { AX: 260, AY: 130, AW: 760, AH: 406 };
  var S: any = { mode: 'select' };
  var F: any = null, kit: any = null, held: any = {}, god = false, practice = false, paused = false, open = false, dry = false, botOn = false, ffing = false;
  var sel = 0, slowAcc = 0, W = 1280, H = 720;
  var B: any = NEU.boss || { open: function () {}, close: function () {}, playerHp: function (n) { return n; }, healCd: function (n) { return n; }, heals: function () { return true; } };

  function seeded(n) { var s = n || 7; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function sfx(n) { if (!dry && NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); }
  function juice(tier) { if (!dry && NEU.juice) NEU.juice.hit(tier); }
  function burst(x, y, n, col, spd?) { if (!dry && NEU.juice) NEU.juice.burst(x, y, n, col, spd || 150); }
  function caption(text, frames?) { S.cap = text; S.capT = frames || 150; sfx('caption'); }

  function mouths() {
    var L = box.AX, R = box.AX + box.AW, T = box.AY;
    return {
      laser: { x: L + 74, y: T + 96 }, tesla: { x: L + box.AW * 0.27, y: T + 186 },
      plasma: { x: L + box.AW * 0.73, y: T + 186 }, gauss: { x: R - 74, y: T + 96 }
    };
  }
  function twinPos(id) {
    var bob = dry ? 0 : Math.sin(S.f / 40 + (id === 'apollo' ? 3 : 0)) * 10;
    return { x: id === 'artemis' ? box.AX + 46 : box.AX + box.AW - 46, y: box.AY + box.AH * 0.42 + bob };
  }
  function living() { return ORDER.filter(function (id) { return S.m[id].in && S.m[id].hp > 0; }); }
  function cannonsUp() { return CAN.filter(function (k) { return S.can[k] > 0; }); }

  function fresh(ini) {
    var at0 = ORDER.indexOf(ini), m: any = {}, i;
    for (i = 0; i < 3; i++) m[ORDER[i]] = { hp: 100, in: ORDER[i] === ini };
    S = { mode: 'fight', f: 0, m: m, order: [ini, ORDER[(at0 + 1) % 3], ORDER[(at0 + 2) % 3]], hz: [], gap: 40, atk: '', atkEnd: 0,
      used: {}, turn: 0, intro: [ini], can: { laser: 18, tesla: 18, plasma: 18, gauss: 18 }, core: 0, coreDmg: 0, cut: {}, iframes: 0,
      hp: B.playerHp(6), max: B.playerHp(6), sig: 0, finish: false, dead: 0, cap: '', capT: 0, lamp: 0, why: '', whyT: 0, hits: 0, log: [] };
    var nf = NEU.danmaku.fight(box.AX + box.AW / 2, box.AY + box.AH * 0.75);
    F = F ? Object.assign(F, nf) : nf;
    if (kit) { kit.shots.length = 0; kit.swings.length = 0; }
  }
  var check: any = null;
  function checkpoint() {
    check = JSON.parse(JSON.stringify({ m: S.m, order: S.order, can: S.can, used: S.used, turn: S.turn, intro: S.intro, sig: S.sig, finish: false }));
  }
  function retry() {
    var order = S.order, c = JSON.parse(JSON.stringify(check));
    fresh(order[0]);
    for (var k in c) S[k] = c[k];
    if (S.sig === 1) S.sig = 0;
    S.gap = 20;
    music();
  }
  function stageNo() {
    var n = living().length, ini = S.order[0];
    if (S.sig) return 6;
    if (S.m[S.order[2]].in) return 5;
    if (S.m[S.order[1]].in) return 4;
    return S.m[ini].hp <= 62.5 ? 3 : S.m[ini].hp <= 85 ? 2 : n;
  }
  var musicAt = -1;
  function music() {
    var p = S.mode === 'fight' || S.mode === 'dead' ? stageNo() : -1;
    if (dry || p === musicAt) return;
    musicAt = p;
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('exo', p);
  }

  /* who attacks next, and with what */
  function ctxFor(name) {
    var n = S.used[name] || 0;
    return { b: box, px: F.x, py: F.y, n: n, m: mouths() };
  }
  function soloName(id) {
    var key = 'i_' + id, i = S.used[key] || 0, list;
    S.used[key] = i + 1;
    if (id === 'thanatos') list = ['straight', 'bend', 'loop', 'straight', 'cross', 'spiral', 'bend'];
    else if (id === 'twins') list = ['artemis', 'apollo', 'alternate', 'charge', 'crossed', 'artemis', 'alternate', 'apollo', 'crossed'];
    else {
      list = cannonsUp();
      if (!list.length) return '';
      return ['laser', 'plasma', 'gauss', 'tesla'].filter(function (k) { return S.can[k] > 0; })[i % list.length];
    }
    return list[i % list.length];
  }
  function pairName(a, b) {
    var has = function (x) { return a === x || b === x; }, up = function (k) { return S.can[k] > 0; };
    if (has('thanatos') && has('ares')) return up('tesla') ? 'trainFence' : up('laser') ? 'trainBeam' : soloName('thanatos');
    if (has('thanatos')) return 'trainTwins';
    S.used.at = (S.used.at || 0) + 1;
    if (up('gauss') && (S.used.at % 2 || !up('plasma'))) return 'pocketGreen';
    if (up('plasma')) return 'lobTwins';
    return up('laser') ? 'crossBeam' : soloName('twins');
  }
  function start(name) {
    var c = ctxFor(name), r = ATK[name](c), i, h;
    for (i = 0; i < r.hz.length; i++) { h = r.hz[i]; h.t0 = S.f + h.at; S.hz.push(h); }
    S.used[name] = (S.used[name] || 0) + 1;
    S.atk = name; S.atkEnd = S.f + r.dur; S.big = r.big; S.cut = {}; S.lamp = 0;
    S.log.push(name);
    if (name === 'gauss' || name === 'pocketGreen' || name === 'sigAres') sfx('rise');
    else sfx('tick');
  }
  function next() {
    var live = living(), allIn = S.order.every(function (id) { return S.m[id].in; }), name = '', id, i;
    if (S.finish || S.core > 0) return;
    if (live.length === 1 && allIn) {
      id = live[0];
      if (!S.sig) {
        S.sig = 1; S.hz.length = 0;
        if (id === 'ares') CAN.forEach(function (k) { S.can[k] = 18; });
        checkpoint(); music();
        caption(id === 'thanatos' ? '* it stops being careful.' : id === 'ares' ? '* all four hands. once.' : '* they look at each other.');
        juice('large');
        name = id === 'thanatos' ? 'sigTrain' : id === 'ares' ? 'sigAres' : 'sigTwins';
        start(name);
        return;
      }
      S.finish = true;
      caption('* it is open. one strike.', 240);
      sfx('stinger'); juice('large');
      return;
    }
    if (S.intro.length) {
      name = soloName(S.intro.shift());
      if (name) { start(name); return; }
    }
    S.turn++;
    if (live.length >= 2 && S.turn % 2) {
      i = (S.turn >> 1) % (live.length === 3 ? 3 : 1);
      name = pairName(live[i], live[(i + 1) % live.length]);
    } else {
      for (i = 0; i < live.length && !name; i++) name = soloName(live[((S.turn >> 1) + i) % live.length]);
    }
    if (!name) name = 'straight';
    start(name);
  }

  function lastOne() { return !S.finish && living().length === 1 && S.order.every(function (id) { return S.m[id].in; }); }
  function shielded(id) { var comp = S.order[1]; return id === S.order[0] && S.m[comp].in && S.m[comp].hp > 50; }
  function hurtBoss(id, n, x, y) {
    var m = S.m[id], left;
    if (!m || m.hp <= 0 || S.mode !== 'fight') return false;
    if (S.finish) { m.hp = 0; kill(id, x, y); return true; }
    if (shielded(id)) { say('shut', x, y - 20); sfx('locked'); return false; }
    left = (id === 'ares' && S.core > 0 ? 20 : 11) - (S.cut[id] || 0);
    if (left <= 0) { say('sealed', x, y - 20); sfx('locked'); return false; }
    n = Math.min(n, left);
    S.cut[id] = (S.cut[id] || 0) + n;
    /* nothing dies before the last one has had its say */
    if (id === 'ares' && S.core > 40 && (S.cut[id] || 0) >= 20) S.core = 40;
    m.hp = Math.max(lastOne() ? 4 : 0, m.hp - n);
    pop(x, y, n);
    burst(x, y, 6, '#FFC46A');
    juice('small'); sfx('hit');
    if (m.hp <= 0) kill(id, x, y);
    else joins();
    music();
    return true;
  }
  function kill(id, x, y) {
    if (id === 'ares') S.core = 0;
    burst(x, y, 40, '#FFC46A', 260); burst(x, y, 26, '#EDE7DE', 200);
    juice('huge'); sfx('stinger');
    joins();
    if (!living().length) { win(); return; }
    caption('* ' + LABEL[id].toLowerCase() + ' goes dark.');
    S.hz.length = 0; S.atkEnd = S.f; S.gap = 150; S.atk = '';
    checkpoint();
  }
  function joins() {
    var ini = S.m[S.order[0]], comp = S.m[S.order[1]], fin = S.m[S.order[2]], who = '';
    if (!comp.in && ini.hp <= 50) { comp.in = true; who = S.order[1]; }
    else if (comp.in && !fin.in && comp.hp <= 50) { fin.in = true; who = S.order[2]; }
    if (!who) return;
    S.intro.push(who); S.hz.length = 0; S.atk = ''; S.atkEnd = S.f; S.gap = 110; S.turn = 0;
    caption('* ' + LABEL[who].toLowerCase() + ' joins.' + (who === S.order[1] ? ' the first one closes up.' : ''), 180);
    juice('large'); sfx('stinger');
    checkpoint();
  }
  function win() {
    if (dry) { S.mode = 'won'; return; }
    if (NEU.rush && NEU.rush.noteWin) NEU.rush.noteWin('exo');
    S.mode = 'won'; S.hz.length = 0;
    render();
    if (!practice && NEU.save) NEU.save.flag('exo_won', 1);
    if (NEU.talk) NEU.talk([practice ? '* Practice clear. Nothing is stamped.' : '* The last vent closes.'], 'narr');
    music();
    if (!practice && NEU.draedon && NEU.draedon.open) NEU.draedon.open();
  }
  function say(text, x, y) { S.why = text; S.whyT = 40; S.whyX = x; S.whyY = y; }
  var pops: any[] = [];
  function pop(x, y, n) { if (dry) return; pops.push({ x: x, y: y - 12, n: Math.round(n), t: 0 }); if (pops.length > 8) pops.shift(); }

  function hurtPlayer(n, why?) {
    if (god || (NEU.cheat && NEU.cheat.god) || S.mode !== 'fight') return;
    S.hp -= n || 1; S.iframes = 66; S.hits++;
    if (why) say(why, F.x, F.y - 22);
    burst(F.x, F.y, 10, '#E23B55', 130);
    juice('medium'); sfx('hurt');
    if (S.hp > 0) return;
    S.hp = 0; S.mode = 'dead'; S.dead = 30;
    burst(F.x, F.y, 30, '#E23B55', 220); juice('large'); sfx('heart');
    if (!dry && NEU.rush && NEU.rush.noteDeath && NEU.rush.noteDeath('exo')) close();
  }

  /* every strikable thing this frame */
  var tgs: any[] = [];
  function targets() {
    var out = [], i, j, h, k, p, s, c, id, m;
    if (S.mode !== 'fight') return out;
    var busy = S.sig === 1 && !S.finish && S.f < S.atkEnd;
    if (!busy && S.m.ares.in && S.m.ares.hp > 0) {
      m = mouths();
      if (S.core > 0 || S.finish) out.push({ x: box.AX + box.AW / 2, y: box.AY + 100, r: 34, mech: 'ares', core: 1 });
      else for (i = 0; i < 4; i++) if (S.can[CAN[i]] > 0) out.push({ x: m[CAN[i]].x, y: m[CAN[i]].y, r: 24, mech: 'ares', can: CAN[i] });
    }
    if (!busy && S.m.twins.in && S.m.twins.hp > 0) ['artemis', 'apollo'].forEach(function (w) { p = twinPos(w); out.push({ x: p.x, y: p.y, r: 36, mech: 'twins' }); });
    if (S.m.thanatos.in && S.m.thanatos.hp > 0) {
      for (j = 0; j < S.hz.length; j++) {
        h = S.hz[j]; k = S.f - h.t0;
        if (h.k !== 'train' || k < h.warn || k >= h.end) continue;
        s = (k - h.warn) * h.speed / 60;
        for (i = 1; i < CARS; i++) {
          c = s - i * PITCH;
          if (c < 0 || c > h.path.total) continue;
          p = at(h.path, c);
          if (p.x < box.AX || p.x > box.AX + box.AW || p.y < box.AY || p.y > box.AY + box.AH) continue;
          if (i === CARS - 1) { if (!S.lamp) out.push({ x: p.x, y: p.y, r: 18, mech: 'thanatos', lamp: 1, id: 'lamp' }); }
          else if (vented(i) && !busy) out.push({ x: p.x, y: p.y, r: 18, mech: 'thanatos', id: j + ':' + i });
        }
      }
      if (S.finish) out.push({ x: box.AX + box.AW / 2, y: box.AY + box.AH * 0.35, r: 34, mech: 'thanatos', core: 1 });
    }
    return out;
  }
  function vented(i) { return i === 2 || i === 4 || i === 6; }
  function strike(t, kind) {
    var n = kind === 'melee' ? 3.5 : kind === 'ranged' ? 3 : 2;
    if (t.lamp) {
      if (S.lamp) return;
      S.lamp = 1; S.hp = Math.min(S.max, S.hp + 1);
      say('+1', t.x, t.y - 20); burst(t.x, t.y, 14, '#E23B55'); juice('medium'); sfx('heart');
      return;
    }
    if (t.can) {
      if (S.can[t.can] <= 0) return;
      S.can[t.can] -= n;
      pop(t.x, t.y, n); burst(t.x, t.y, 5, '#FFC46A'); juice('small'); sfx('hit');
      if (S.can[t.can] <= 0) {
        S.can[t.can] = 0;
        burst(t.x, t.y, 30, '#EDE7DE', 220); juice('large'); sfx('snap');
        caption('* no more ' + t.can + '.', 100);
        var left = shielded('ares') ? 0 : 4;
        S.m.ares.hp = Math.max(lastOne() ? 4 : 1, S.m.ares.hp - left);
        joins();
        if (!cannonsUp().length) { S.core = 300; S.cut = {}; S.hz.length = 0; S.atk = ''; S.atkEnd = S.f; caption('* the core is bare.', 150); juice('large'); }
      }
      return;
    }
    hurtBoss(t.mech, n, t.x, t.y);
  }

  function moveSoul(dt) {
    var x0 = F.x, y0 = F.y;
    NEU.danmaku.move(F, botOn || dry ? botKeys() : held, dt, box);
    return Math.abs(F.x - x0) + Math.abs(F.y - y0) > 0.3;
  }
  function step(dt?) {
    var i, h, k, moving, list, why;
    if (!open || paused) return;
    if (S.mode === 'select') { S.f = (S.f || 0) + 1; return; }
    if (!dry && !ffing && NEU.juice && NEU.juice.frozen()) return;
    if (kit && !dry && kit.slow < 1) { slowAcc += kit.slow; if (slowAcc < 1) return; slowAcc -= 1; }
    S.f++;
    if (S.capT > 0) S.capT--;
    if (S.whyT > 0) S.whyT--;
    if (S.mode === 'dead') { if (--S.dead <= 0) retry(); return; }
    if (S.mode !== 'fight') return;
    moving = moveSoul(1 / 60);
    S.moving = moving;
    if (kit && !dry) { kit.hp = S.hp; kit.tick(1 / 60); }
    if (botOn || dry) botStrike();
    if (S.mode !== 'fight') return;
    if (S.iframes > 0) S.iframes--;
    for (i = S.hz.length - 1; i >= 0; i--) {
      h = S.hz[i]; k = S.f - h.t0;
      if (k >= h.end) { S.hz.splice(i, 1); continue; }
      if (k < 0 || S.iframes > 0 || F.dashI > 0 || h.did) continue;
      if (hurtAt(h, k, F.x, F.y, moving)) {
        if (h.k === 'train') h.did = 1;   /* one heart a pass: eight carriages must not take half the bar */
        why = h.col === 'o' ? 'keep moving' : h.col === 'g' ? 'hold still' : '';
        hurtPlayer(1, why);
        break;
      }
    }
    if (S.core > 0) {
      if (--S.core === 0 && S.m.ares.hp > 0) {
        var a = CAN[(S.used.regrow || 0) % 4], b = CAN[((S.used.regrow || 0) + 3) % 4];
        S.used.regrow = (S.used.regrow || 0) + 1;
        S.can[a] = 18; S.can[b] = 18; caption('* two hands grow back.', 120); sfx('rise'); S.gap = 60;
      }
    } else if (S.f >= S.atkEnd) {
      if (S.atk) { S.gap = S.big ? 160 : 70; S.atk = ''; }
      if (--S.gap <= 0) next();
    }
  }

  /* ════ the bot (proof and test drives only) ═══════════════════════ */
  var botCache: any = {};
  var MOVES = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  function botKeys() {
    if (dry) {
      var tt = targets().filter(function (q) { return !shielded(q.mech); }), u = tt.length ? tt[tt.length - 1] : null;
      return u ? { left: u.x < F.x - 20, right: u.x > F.x + 20, up: u.y < F.y - 20, down: u.y > F.y + 20 } : {};
    }
    var i, j, f, m, x, y, cost, best = 0, bc = 1e9, h, goal, mv, sp = 250 / 60, k;
    list: {
      var t = targets().filter(function (q) { return !shielded(q.mech); }), gx = box.AX + box.AW / 2, gy = box.AY + box.AH * 0.6, d = 1e9;
      for (i = 0; i < t.length; i++) { var dd = Math.hypot(t[i].x - F.x, t[i].y - F.y) - (t[i].core || t[i].lamp ? 200 : 0); if (dd < d) { d = dd; gx = t[i].x; gy = t[i].y + 44; } }
      goal = { x: gx, y: gy };
    }
    for (m = 0; m < 9; m++) {
      mv = MOVES[m]; x = F.x; y = F.y; cost = 0;
      for (f = 1; f <= 40; f++) {
        k = mv[0] && mv[1] ? 0.7071 : 1;
        x = clamp(x + mv[0] * sp * k, box.AX + 7, box.AX + box.AW - 7); y = clamp(y + mv[1] * sp * k, box.AY + 7, box.AY + box.AH - 7);
        for (j = 0; j < S.hz.length; j++) {
          h = S.hz[j];
          if (f > 20 && (h.col === 'o' || h.col === 'g')) continue;
          if (hurtAt(h, S.f + f - h.t0, x, y, m > 0, 3)) { cost += 1000 / f; j = S.hz.length; }
        }
        if (f === 14) cost += Math.hypot(x - goal.x, y - goal.y) * 0.004;
      }
      /* long reads: walk to a pocket or a gap early */
      for (j = 0; j < S.hz.length; j++) {
        h = S.hz[j];
        if (h.k === 'blast' && S.f - h.t0 < h.warn + 16 && S.f >= h.t0) cost += Math.max(0, Math.hypot(x - h.x, y - h.y) - 30) * 0.05;
        if (h.k === 'wall' && h.g1 > h.g0 && S.f - h.t0 >= 0) cost += Math.max(0, Math.abs((h.axis === 'x' ? y : x) - (h.g0 + h.g1) / 2) - 25) * 0.02;
      }
      cost += Math.hypot(x - box.AX - box.AW / 2, y - box.AY - box.AH / 2) * 0.0004;
      if (cost < bc) { bc = cost; best = m; }
    }
    mv = MOVES[best];
    return { left: mv[0] < 0, right: mv[0] > 0, up: mv[1] < 0, down: mv[1] > 0 };
  }
  function botStrike() {
    var t, i;
    if (S.f % (dry ? 24 : 18)) return;
    t = targets();
    for (i = t.length - 1; i >= 0; i--) if (!shielded(t[i].mech) && Math.hypot(t[i].x - F.x, t[i].y - F.y) < (dry ? 140 : 56) + t[i].r) {
      if (!dry && kit) kit.swings.push({ x: F.x, y: F.y, ang: Math.atan2(t[i].y - F.y, t[i].x - F.x), t: 0, dur: 0.15, r: 56 });
      strike(t[i], 'melee'); return;
    }
  }

  /* ════ art ════════════════════════════════════════════════════════ */
  var gfx: any, pixi: any, wrap: any = null, cv: any = null, ctx2d: any = null, root: any = null, V: any = null;
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(key, bake) { var t = gfx.texture('exo/' + key, bake); t.source.scaleMode = 'nearest'; return t; }
  function rects(w, h, fn) {
    var c = canvas(w, h), g = c.getContext('2d');
    fn(function (x, y, rw, rh, col) { g.fillStyle = col; g.fillRect(x, y, rw, rh); }, g);
    return c;
  }
  /* look-exo's painters, minus the recorder markers (0.49 alpha blocks) and any canvas named in skip */
  function clean(g, skip?) {
    var fr = g.fillRect.bind(g), di = g.drawImage.bind(g);
    g.fillRect = function (x, y, w, h) { if (Math.abs(g.globalAlpha - 0.49) > 0.002) fr(x, y, w, h); };
    g.drawImage = function (src) { if (skip && skip(src, arguments)) return; di.apply(null, arguments); };
    g.imageSmoothingEnabled = false;
    return g;
  }
  function isGlow(src) { return src.width === src.height && src.width !== 28; }
  function headCv() {
    var c = canvas(56, 48);
    NEU.exoArt.thanatos(clean(c.getContext('2d'), isGlow), 24, 24, false, 0, { AX: 1e5, AY: 0, AW: 0, AH: 0 });
    return c;
  }
  function carCv(open) {
    return rects(76, 40, function (R) {
      var i;
      /* fins and spikes */
      for (i = 0; i < 5; i++) { R(10 + i, 4 - i, 2, 3, '#9C9DAA'); R(62 - i, 4 - i, 2, 3, '#9C9DAA'); R(10 + i, 33 + i, 2, 3, '#737386'); R(62 - i, 33 + i, 2, 3, '#737386'); }
      R(6, 5, 64, 30, '#07080C'); R(3, 9, 70, 22, '#07080C'); R(1, 14, 74, 12, '#07080C');
      R(7, 6, 62, 9, '#7A8794'); R(7, 6, 62, 2, '#B9C6D0'); R(7, 15, 62, 10, '#4A5560'); R(7, 25, 62, 9, '#2A3038');
      R(4, 10, 3, 20, '#3A4450'); R(69, 10, 3, 20, '#2A3038'); R(2, 15, 2, 10, '#5B6774'); R(72, 15, 2, 10, '#404A58');
      for (i = 0; i < 2; i++) { R(19 + i * 37, 6, 1, 28, '#14181E'); R(20 + i * 37, 6, 1, 28, '#8A98A8'); }
      for (i = 0; i < 4; i++) { R(10 + i * 18, 10, 2, 2, '#0A0C10'); R(10 + i * 18, 29, 2, 2, '#0A0C10'); R(10 + i * 18, 9, 1, 1, '#C6CFD0'); }
      R(24, 13, 28, 14, '#0A0C10');
      if (open) { R(26, 15, 24, 10, '#C8541C'); R(27, 16, 22, 8, '#FF8A2A'); R(29, 18, 18, 4, '#FFC46A'); R(33, 19, 10, 2, '#FFF0C0'); for (i = 0; i < 5; i++) R(30 + i * 4, 15, 1, 10, '#3A1C10'); }
      else { for (i = 0; i < 4; i++) { R(27, 15 + i * 3, 22, 1, '#404A58'); } R(36, 19, 4, 2, '#7A2830'); }
    });
  }
  function lampCv() {
    return rects(48, 36, function (R) {
      R(8, 7, 32, 22, '#07080C'); R(10, 9, 28, 8, '#7A8794'); R(10, 9, 28, 2, '#B9C6D0'); R(10, 17, 28, 10, '#4A5560');
      R(0, 14, 10, 8, '#07080C'); R(1, 16, 9, 4, '#5B6774');
      R(17, 10, 16, 16, '#07080C'); R(19, 12, 12, 12, '#7A101C'); R(21, 14, 8, 8, '#E23B55'); R(22, 15, 3, 3, '#FFC0C8');
    });
  }
  function aresCv() {
    var c = canvas(160, 144);
    NEU.exoArt.ares(clean(c.getContext('2d'), function (src) { return src.width === 112; }), 80, 72, { t: 0 });
    return c;
  }
  function armCv(i) {
    var c = canvas(112, 112), g = c.getContext('2d'), n = -1;
    /* drawAres aims each arm half outward; only keep the one we want */
    var real = g.drawImage.bind(g);
    g.imageSmoothingEnabled = false;
    NEU.exoArt.ares({ drawImage: function (src) { if (src.width === 112 && ++n === i) real(src, 0, 0); }, fillRect: function () {}, save: function () {}, restore: function () {},
      set fillStyle(v) {}, set globalAlpha(v) {}, get globalAlpha() { return 1; }, set globalCompositeOperation(v) {}, get globalCompositeOperation() { return 'source-over'; } },
      300, 300, { t: 0, tx: i < 2 ? 260 : 340, ty: 500 });
    /* crop to the pixels, so the weapon sits exactly on its hit ring */
    var d = g.getImageData(0, 0, 112, 112).data, x, y, x0 = 112, y0 = 112, x1 = 0, y1 = 0;
    for (y = 0; y < 112; y++) for (x = 0; x < 112; x++) if (d[(y * 112 + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    var out = canvas(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1));
    out.getContext('2d').drawImage(c, -x0, -y0);
    return out;
  }
  function twinCv(id, look) {
    var c = canvas(176, 112), out = canvas(76, 104), cx = 88 + (id === 'artemis' ? -44 : 44);
    NEU.exoArt.twins(clean(c.getContext('2d'), isGlow), 88, 56, { t: 0, tx: cx + look * 200, ty: 120 });
    out.getContext('2d').drawImage(c, cx - 38, 4, 76, 104, 0, 0, 76, 104);
    return out;
  }
  function chevCv(col, dim) {
    return rects(18, 20, function (R) {
      var y, x;
      for (y = 0; y < 16; y++) { x = 8 - Math.abs(y - 7.5) | 0; R(x, y + 1, 9, 3, '#0A0608'); }
      for (y = 0; y < 16; y++) { x = 8 - Math.abs(y - 7.5) | 0; R(x + 2, y + 2, 5, 1, col); R(x + 6, y + 2, 1, 1, dim); }
      for (y = 3; y < 8; y++) { x = 8 - Math.abs(y - 7.5) | 0; R(x + 2, y + 2, 2, 1, '#FFE0B0'); }
    });
  }
  function squareCv() {
    return rects(18, 18, function (R) {
      R(1, 1, 16, 16, '#06100A'); R(3, 3, 12, 12, '#4FD06A'); R(3, 3, 12, 2, '#B8FFC4'); R(3, 3, 2, 12, '#8AFFB0'); R(13, 5, 2, 10, '#1A7A3A'); R(5, 13, 10, 2, '#1A7A3A');
      R(7, 7, 4, 4, '#06100A'); R(8, 8, 2, 2, '#4FD06A');
    });
  }
  function orbCv() {
    return rects(16, 16, function (R) {
      R(5, 1, 6, 14, '#12081E'); R(1, 5, 14, 6, '#12081E'); R(3, 3, 10, 10, '#12081E');
      R(5, 3, 6, 10, '#7C5CFF'); R(3, 5, 10, 6, '#7C5CFF'); R(4, 4, 6, 6, '#B8A4FF'); R(5, 5, 3, 3, '#EEF3F6');
    });
  }
  var HEART = ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'];
  function heartCv(col, lit) {
    return rects(18, 18, function (R) {
      var y, x;
      for (y = 0; y < 7; y++) for (x = 0; x < 7; x++) if (HEART[y][x] === '#') R(x * 2, y * 2, 4, 4, '#08080B');
      for (y = 0; y < 7; y++) for (x = 0; x < 7; x++) if (HEART[y][x] === '#') R(x * 2 + 2, y * 2 + 2, 2, 2, col);
      R(4, 4, 2, 2, lit);
    });
  }
  function shadowCv() { return rects(64, 20, function (R) { var y, w; for (y = 0; y < 20; y += 2) { w = Math.round(32 * Math.sqrt(1 - Math.pow((y - 9) / 10, 2))); R(32 - w, y, w * 2, 2, '#000000'); } }); }
  function glowCv() {
    var c = canvas(64, 64), g = c.getContext('2d'), i;
    for (i = 8; i > 0; i--) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.arc(32, 32, i * 4, 0, 6.2832); g.fill(); }
    return c;
  }
  function bgCv(w, h, b) {
    var c = canvas(w, h), g = c.getContext('2d'), i, rnd = seeded(11), x, y;
    g.fillStyle = '#05050A'; g.fillRect(0, 0, w, h);
    for (i = 0; i < 90; i++) { x = rnd() * w | 0; y = rnd() * h | 0; g.fillStyle = i % 7 ? '#2A2840' : '#6A62A0'; g.fillRect(x, y, 2, 2); }
    NEU.exoArt.arena(clean(g), b, 1, 0, true);
    g.globalAlpha = 0.12; g.fillStyle = '#1A0C30'; g.fillRect(b.AX, b.AY, b.AW, b.AH); g.globalAlpha = 1;
    /* hazard frame: dark iron, bone inner line, violet corner studs, hanging cables */
    var fr = function (rx, ry, rw, rh, col) { g.fillStyle = col; g.fillRect(rx, ry, rw, rh); };
    var L = b.AX, T = b.AY, AW = b.AW, AH = b.AH;
    fr(L - 12, T - 12, AW + 24, 10, '#1A1826'); fr(L - 12, T + AH + 2, AW + 24, 10, '#1A1826');
    fr(L - 12, T - 2, 10, AH + 4, '#1A1826'); fr(L + AW + 2, T - 2, 10, AH + 4, '#1A1826');
    fr(L - 12, T - 12, AW + 24, 2, '#4C4E6C'); fr(L - 2, T - 2, AW + 4, 2, '#EDE7DE'); fr(L - 2, T + AH, AW + 4, 2, '#EDE7DE');
    fr(L - 2, T, 2, AH, '#EDE7DE'); fr(L + AW, T, 2, AH, '#EDE7DE');
    for (i = 0; i <= 8; i++) { x = L - 8 + (AW + 8) * i / 8; fr(x, T - 9, 4, 4, '#737386'); fr(x, T + AH + 5, 4, 4, '#4C4E6C'); }
    [[L - 12, T - 12], [L + AW + 2, T - 12], [L - 12, T + AH + 2], [L + AW + 2, T + AH + 2]].forEach(function (p) { fr(p[0], p[1], 10, 10, '#0A0810'); fr(p[0] + 2, p[1] + 2, 6, 6, '#6E52C8'); fr(p[0] + 2, p[1] + 2, 3, 3, '#B8A4FF'); });
    /* candles on the frame */
    for (i = 0; i < 2; i++) {
      x = i ? L + AW + 28 : L - 34; y = T + AH - 30;
      fr(x - 4, y + 26, 16, 6, '#2A2836'); fr(x, y + 8, 8, 18, '#C2C2C6'); fr(x + 5, y + 8, 3, 18, '#737386'); fr(x + 1, y + 6, 2, 4, '#EDE7DE');
    }
    return c;
  }

  /* pools: nothing is allocated once a scene is warm */
  function pool(parent) {
    var list = [], n = 0;
    return {
      get: function (t, x, y) {
        var s = list[n];
        if (!s) { s = list[n] = new pixi.Sprite(t); parent.addChild(s); }
        n++;
        s.texture = t; s.visible = true; s.x = x; s.y = y; s.rotation = 0; s.alpha = 1; s.tint = 0xFFFFFF; s.scale.set(1); s.anchor.set(0.5); s.blendMode = 'normal';
        return s;
      },
      end: function () { for (var i = n; i < list.length; i++) list[i].visible = false; n = 0; }
    };
  }
  function textPool(parent) {
    var list = [], n = 0;
    return {
      get: function (str, size, col, x, y, ax?) {
        str = String(str).replace(/f(?=[fil])/g, 'f\u200C');   /* or Pixelify fuses "first" */
        var s = list[n], key = str + '|' + size + '|' + col, t;
        if (!s) { s = list[n] = new pixi.Sprite(); parent.addChild(s); }
        n++;
        if (s.key !== key) {
          t = gfx.text(str, { fontFamily: 'Pixelify Sans', fontSize: size, fill: col, stroke: { color: '#05050A', width: 4 } });
          s.texture = t.texture; s.scale.copyFrom(t.scale); s.key = key; t.destroy();
        }
        s.anchor.set(ax === undefined ? 0.5 : ax, 0.5); s.position.set(Math.round(x), Math.round(y)); s.visible = true; s.alpha = 1;
        return s;
      },
      end: function () { for (var i = n; i < list.length; i++) list[i].visible = false; n = 0; }
    };
  }
  function build() {
    var mk = function () { var c = new pixi.Container(); root.addChild(c); return c; };
    var gr = function (parent) { var g = new pixi.Graphics(); parent.addChild(g); return g; };
    var bg = mk(), world = mk(), clip = new pixi.Container(), mask = new pixi.Graphics();
    world.addChild(bg);
    world.addChild(clip, mask);
    V = { bg: new pixi.Sprite(), world: world, mask: mask };
    bg.addChild(V.bg);
    V.back = pool(clip); V.tele = gr(clip); V.mech = pool(clip); V.mechG = gr(clip); V.haz = gr(clip); V.car = pool(clip); V.fx = pool(clip);
    clip.mask = mask;
    V.kit = mk(); V.soul = pool(mk()); V.parts = gr(mk()); V.ui = gr(mk()); V.uiS = pool(mk()); V.txt = textPool(mk());
    V.partsCtx = { globalAlpha: 1, fillStyle: '', fillRect: function (x, y, rw, rh) { V.parts.rect(x, y, rw, rh).fill({ color: this.fillStyle, alpha: this.globalAlpha }); },
      save: function () {}, restore: function () {}, translate: function (x, y) { V.ox += x; V.oy += y; }, rotate: function () {}, scale: function () {},
      beginPath: function () {}, arc: function () {}, stroke: function () {}, fill: function () {}, moveTo: function () {}, lineTo: function () {}, closePath: function () {}, drawImage: function () {} };
  }
  function glow(x, y, r, col, a) { var s = V.fx.get(tex('glow', glowCv), x, y); s.tint = col; s.alpha = a; s.scale.set(r / 32); s.blendMode = 'add'; }
  function shadow(x, y, w) { var s = V.mech.get(tex('shadow', shadowCv), x, y); s.alpha = 0.45; s.scale.set(w / 64, w / 110); }

  function drawCannons(t) {
    var m = mouths(), i, k, c, s, G = V.mechG, cx = box.AX + box.AW / 2, bob = Math.round(Math.sin(t / 40) * 4), dead = S.m.ares.hp <= 0, coreUp = !dead && (S.core > 0 || S.finish);
    shadow(cx, box.AY + 244, 200);
    for (i = 0; i < 4; i++) {
      k = CAN[i]; c = m[k];
      var hx = cx + (i < 2 ? -1 : 1) * (i === 0 || i === 3 ? 74 : 44), hy = box.AY + (i === 0 || i === 3 ? 68 : 130) + bob;
      var sag = i === 0 || i === 3 ? 50 : 70;
      G.moveTo(hx, hy).bezierCurveTo(hx, hy + sag, c.x, c.y - 90, c.x, c.y - 20).stroke({ color: 0x0A0C10, width: 10 });
      G.moveTo(hx, hy).bezierCurveTo(hx, hy + sag, c.x, c.y - 90, c.x, c.y - 20).stroke({ color: S.can[k] > 0 ? 0x3A4450 : 0x20242C, width: 5 });
    }
    s = V.mech.get(tex('ares', aresCv), cx, box.AY + 106 + bob); s.scale.set(2);
    if (dead) { s.tint = 0x333340; s.alpha = 0.6; }
    if (!dead) glow(cx, box.AY + 100 + bob, coreUp ? 80 : 34, BLOOD, coreUp ? 0.95 : 0.45);
    if (coreUp) {
      G.circle(cx, box.AY + 100, 34).stroke({ color: 0xFFC46A, width: 3 });
      G.circle(cx, box.AY + 100, 14 + Math.sin(t / 8) * 3).fill(0xFFE0A0);
      if (S.core > 0) G.rect(cx - 60, box.AY + 146, 120 * S.core / 300, 4).fill(0xFFC46A);
    }
    for (i = 0; i < 4; i++) {
      k = CAN[i]; c = m[k];
      var up = S.can[k] > 0 && S.m.ares.hp > 0;
      s = V.mech.get(tex('arm' + i, armCv.bind(null, i)), c.x, c.y + (up ? Math.round(Math.sin(t / 30 + i * 2) * 3) : 10)); s.scale.set(2);
      if (!up) { s.tint = 0x3A3440; s.rotation = (i < 2 ? 1 : -1) * 0.6; if (!dead && ((t + i * 17) % 50) < 6) glow(c.x - 8, c.y - 10, 10, 0xFFC46A, 0.9); continue; }
      glow(c.x, c.y, 34, CANCOL[k], 0.45);
      G.circle(c.x, c.y, 30).stroke({ color: CANCOL[k], width: 2, alpha: 0.5 });
      V.txt.get(k, 32, '#9C9DAA', c.x, c.y + 48);
      G.rect(c.x - 18, c.y + 66, 36, 5).fill(0x0A0810);
      G.rect(c.x - 17, c.y + 67, 34 * Math.max(0, S.can[k]) / 18, 3).fill(CANCOL[k]);
    }
  }
  function drawTwins(t) {
    var i, w, p, s, run = null, j, h;
    for (i = 0; i < 2; i++) {
      w = i ? 'apollo' : 'artemis'; p = twinPos(w); run = null;
      for (j = 0; j < S.hz.length; j++) { h = S.hz[j]; if (h.k === 'run' && h.who === w && S.f >= h.t0 && S.f - h.t0 >= h.warn) run = h; }
      if (run) { var u = clamp((S.f - run.t0 - run.warn) / run.dur, 0, 1); p = { x: run.x0 + (run.x1 - run.x0) * u, y: run.y0 + (run.y1 - run.y0) * u }; }
      shadow(p.x, p.y + 62, 80);
      var look = F.x < p.x - 90 ? -1 : F.x > p.x + 90 ? 1 : 0;
      s = V.mech.get(tex('twin' + w + look, twinCv.bind(null, w, look)), p.x, p.y); s.scale.set(1.5);
      if (S.m.twins.hp <= 0) s.tint = 0x333340;
      glow(p.x, p.y - 2, 30, i ? GREEN : ORANGE, 0.45);
      if (S.m.twins.hp <= 0) continue;
      /* the lens wears the shape it throws: chevron or square, never colour alone */
      s = V.fx.get(i ? tex('sq', squareCv) : tex('chev', chevCv.bind(null, '#F28A2E', '#A84A10')), p.x, p.y + 56);
      if (!i) s.rotation = Math.PI / 2;
    }
  }
  function drawTrain(h, k, t) {
    var G = V.tele, s, i, c, p, q, sp, len = h.path.total, d;
    if (k < h.warn) {
      /* the whole line, harmless, with sleepers running the way the train will */
      for (d = 0; d < len; d += 10) {
        p = at(h.path, d);
        var on = ((d / 10 - (t >> 1)) % 8 + 8) % 8 < 2, nx = -Math.sin(p.a), ny = Math.cos(p.a);
        G.circle(p.x + nx * 18, p.y + ny * 18, on ? 2.5 : 1.5).circle(p.x - nx * 18, p.y - ny * 18, on ? 2.5 : 1.5).fill({ color: on ? BONE : 0xB06070, alpha: 0.85 });
        if (d % 60 === 0) G.moveTo(p.x - Math.cos(p.a) * 6 + nx * 8, p.y - Math.sin(p.a) * 6 + ny * 8).lineTo(p.x + Math.cos(p.a) * 4, p.y + Math.sin(p.a) * 4)
          .lineTo(p.x - Math.cos(p.a) * 6 - nx * 8, p.y - Math.sin(p.a) * 6 - ny * 8).stroke({ color: BLOOD, width: 2 });
      }
      return;
    }
    s = (k - h.warn) * h.speed / 60;
    for (i = CARS - 1; i >= 0; i--) {
      c = s - i * PITCH;
      if (c < 0 || c > len) continue;
      p = at(h.path, c);
      if (i) {
        /* couplings: thin chain, harmless, the way through */
        q = at(h.path, c + PITCH / 2);
        for (d = 40; d < PITCH - 36; d += 9) { var pp = at(h.path, c + d); V.haz.rect(pp.x - 3, pp.y - 2, 6, 4).fill(0x4C4E6C); }
      }
      sp = V.car.get(tex('shadow', shadowCv), p.x, p.y + 20); sp.alpha = 0.4; sp.scale.set(1.2, 1);
      if (!i) sp = V.car.get(tex('head', headCv), p.x, p.y);
      else if (i === CARS - 1) sp = V.car.get(tex('lamp', lampCv), p.x, p.y);
      else sp = V.car.get(vented(i) ? tex('carO', carCv.bind(null, true)) : tex('carC', carCv.bind(null, false)), p.x, p.y);
      sp.rotation = p.a;
      if (!i) { sp.scale.set(2, Math.cos(p.a) < 0 ? -2 : 2); glow(p.x, p.y, 40, BLOOD, 0.4); }
      else if (i === CARS - 1) { if (!S.lamp) glow(p.x, p.y, 26, BLOOD, 0.55 + 0.25 * Math.sin(t / 9)); else sp.tint = 0x666670; }
      else if (vented(i)) glow(p.x, p.y, 30, 0xFF8A2A, 0.5);
    }
  }
  function drawHazards(t) {
    var i, h, k, T = V.tele, G = V.haz, j, a, x, y, u, p, s, ch, sq, orb, n, dim;
    ch = tex('chev', chevCv.bind(null, '#F28A2E', '#A84A10')); sq = tex('sq', squareCv); orb = tex('orb', orbCv);
    for (i = 0; i < S.hz.length; i++) {
      h = S.hz[i]; k = S.f - h.t0;
      if (k < 0) continue;
      var warn = k < h.warn, pr = clamp(k / h.warn, 0, 1);
      if (h.k === 'train') drawTrain(h, k, t);
      else if (h.k === 'beam') {
        if (warn) {
          T.moveTo(h.x, h.y);
          for (j = 0; j <= 10; j++) { a = h.a0 + (h.a1 - h.a0) * j / 10; T.lineTo(h.x + Math.cos(a) * 1600, h.y + Math.sin(a) * 1600); }
          T.closePath().fill({ color: BLOOD, alpha: 0.10 });
          T.moveTo(h.x, h.y).lineTo(h.x + Math.cos(h.a0) * 1600, h.y + Math.sin(h.a0) * 1600).stroke({ color: 0xFF9080, width: 2 });
          for (j = 1; j < 5; j++) {   /* arrows: which way it will sweep */
            a = h.a0 + (h.a1 - h.a0) * ((j / 5 + t / 60) % 1); var d = h.a1 > h.a0 ? 1 : -1;
            x = h.x + Math.cos(a) * 170; y = h.y + Math.sin(a) * 170;
            var tx = -Math.sin(a) * d, ty = Math.cos(a) * d;
            T.moveTo(x - tx * 7 + Math.cos(a) * 7, y - ty * 7 + Math.sin(a) * 7).lineTo(x, y).lineTo(x - tx * 7 - Math.cos(a) * 7, y - ty * 7 - Math.sin(a) * 7).stroke({ color: BONE, width: 2 });
          }
          glow(h.x, h.y, 14 + pr * 18, BLOOD, 0.8);
        } else {
          a = beamAng(h, k); x = h.x + Math.cos(a) * 1600; y = h.y + Math.sin(a) * 1600;
          G.moveTo(h.x, h.y).lineTo(x, y).stroke({ color: BLOOD, width: 26, alpha: 0.35 });
          G.moveTo(h.x, h.y).lineTo(x, y).stroke({ color: 0xE04A3A, width: 16 });
          G.moveTo(h.x, h.y).lineTo(x, y).stroke({ color: 0xFFE8E0, width: 5 });
          glow(h.x, h.y, 40, BLOOD, 1);
        }
      } else if (h.k === 'fence') {
        var dx = h.x1 - h.x0, dy = h.y1 - h.y0, L = Math.hypot(dx, dy);
        if (warn) for (j = 0; j < L; j += 14) T.rect(h.x0 + dx * j / L - 2, h.y0 + dy * j / L - 2, 4, 4).fill({ color: CANCOL.tesla, alpha: 0.8 });
        else {
          for (n = 0; n < 2; n++) {
            G.moveTo(h.x0, h.y0);
            for (j = 14; j < L; j += 14) { var w = Math.sin(j * 7.3 + (t >> 2) * 2.1 + n * 3) * 5; G.lineTo(h.x0 + dx * j / L - dy / L * w, h.y0 + dy * j / L + dx / L * w); }
            G.lineTo(h.x1, h.y1).stroke({ color: n ? 0xE0FFF8 : CANCOL.tesla, width: n ? 2 : 5, alpha: k > h.end - 30 ? 0.55 : 1 });
          }
        }
        [[h.x0, h.y0], [h.x1, h.y1]].forEach(function (q) { G.circle(q[0], q[1], 9).fill(0x0A0C10).circle(q[0], q[1], 6).fill(0x5B6774).circle(q[0], q[1], 3).fill(0xC4FFF0); });
      } else if (h.k === 'blast') {
        if (warn) {
          T.rect(box.AX, box.AY, box.AW, box.AH).circle(h.x, h.y, h.r).cut();
          T.rect(box.AX, box.AY, box.AW, box.AH).fill({ color: CANCOL.gauss, alpha: 0.05 + 0.12 * pr }).circle(h.x, h.y, h.r).cut();
          G.circle(h.x, h.y, h.r).stroke({ color: BONE, width: 3 });
          G.circle(h.x, h.y, h.r + 220 * (1 - pr)).stroke({ color: CANCOL.gauss, width: 2, alpha: 0.8 });
          for (j = 0; j < 4; j++) { a = j * Math.PI / 2 + Math.PI / 4; x = h.x + Math.cos(a) * (h.r + 22); y = h.y + Math.sin(a) * (h.r + 22); G.moveTo(x + Math.cos(a) * 10 - Math.sin(a) * 8, y + Math.sin(a) * 10 + Math.cos(a) * 8).lineTo(x, y).lineTo(x + Math.cos(a) * 10 + Math.sin(a) * 8, y + Math.sin(a) * 10 - Math.cos(a) * 8).stroke({ color: BONE, width: 3 }); }
        } else {
          dim = 1 - (k - h.warn) / 16;
          G.rect(box.AX, box.AY, box.AW, box.AH).fill({ color: 0xE6C15A, alpha: 0.25 + 0.55 * dim }).circle(h.x, h.y, h.r).cut();
          G.circle(h.x, h.y, h.r).stroke({ color: 0xFFF8D8, width: 5 });
        }
      } else if (h.k === 'zone') {
        if (warn) {
          T.circle(h.x, h.y, h.r).stroke({ color: CANCOL.plasma, width: 2 });
          T.circle(h.x, h.y, h.r * pr).fill({ color: CANCOL.plasma, alpha: 0.18 });
          for (j = 0; j < 6; j++) { a = j * Math.PI / 3 + (S.hz[i + 1] && S.hz[i + 1].vx !== undefined ? Math.atan2(S.hz[i + 1].vy, S.hz[i + 1].vx) : 0); T.moveTo(h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r).lineTo(h.x + Math.cos(a) * (h.r + 14), h.y + Math.sin(a) * (h.r + 14)).stroke({ color: CANCOL.plasma, width: 3 }); }
          u = pr; x = h.from.x + (h.x - h.from.x) * u; y = h.from.y + (h.y - h.from.y) * u - Math.sin(u * Math.PI) * 90;
          s = V.fx.get(orb, x, y); s.scale.set(1.5); glow(x, y, 22, CANCOL.plasma, 0.8);
        } else { G.circle(h.x, h.y, h.r).fill({ color: CANCOL.plasma, alpha: 0.85 }).circle(h.x, h.y, h.r * 0.55).fill(0xEEF3F6); glow(h.x, h.y, 70, CANCOL.plasma, 0.8); }
      } else if (h.k === 'shot') {
        if (warn) continue;
        x = h.x + h.vx * (k - h.warn) / 60; y = h.y + h.vy * (k - h.warn) / 60;
        V.fx.get(orb, x, y); glow(x, y, 14, CANCOL.plasma, 0.6);
      } else if (h.k === 'wall') {
        var pos = h.p + h.v * Math.max(0, k - h.warn) / 60, lo = h.axis === 'x' ? box.AY : box.AX, span = h.axis === 'x' ? box.AH : box.AW;
        var rot = h.axis === 'x' ? (h.v > 0 ? 0 : Math.PI) : (h.v > 0 ? Math.PI / 2 : -Math.PI / 2);
        for (u = lo + 12; u < lo + span - 6; u += 22) {
          if (h.g1 > h.g0 && u + 9 > h.g0 && u - 9 < h.g1) continue;
          x = h.axis === 'x' ? pos : u; y = h.axis === 'x' ? u : pos;
          s = V.fx.get(h.col === 'o' ? ch : sq, x, y);
          if (h.col === 'o') s.rotation = rot;
          if (warn) { s.alpha = 0.3 + 0.35 * pr; s.scale.set(0.8); }
        }
        if (!warn) {
          if (h.axis === 'x') T.rect(pos - 9, lo, 18, span).fill({ color: h.col === 'o' ? ORANGE : GREEN, alpha: 0.10 });
          else T.rect(lo, pos - 9, span, 18).fill({ color: h.col === 'o' ? ORANGE : GREEN, alpha: 0.10 });
        } else {
          var dir = h.v > 0 ? 1 : -1;
          for (j = 1; j < 4; j++) for (n = 1; n < 4; n++) {
            u = lo + span * j / 4; var q = h.p + dir * (26 * n + (t % 26));
            x = h.axis === 'x' ? q : u; y = h.axis === 'x' ? u : q;
            var vx = h.axis === 'x' ? dir : 0, vy = h.axis === 'x' ? 0 : dir;
            T.moveTo(x - vx * 5 - vy * 6, y - vy * 5 - vx * 6).lineTo(x, y).lineTo(x - vx * 5 + vy * 6, y - vy * 5 + vx * 6).stroke({ color: h.col === 'o' ? ORANGE : GREEN, width: 2, alpha: 0.5 });
          }
        }
      } else if (h.k === 'run' && warn) {
        T.moveTo(h.x0, h.y0).lineTo(h.x1, h.y1).stroke({ color: h.who === 'artemis' ? ORANGE : GREEN, width: h.r * 2, alpha: 0.12 + 0.1 * pr });
        for (j = 0; j < 14; j++) { u = (j + (t % 20) / 20) / 14; T.circle(h.x0 + (h.x1 - h.x0) * u, h.y0 + (h.y1 - h.y0) * u, 3).fill(BONE); }
      }
    }
  }

  function drawSelect(t) {
    var i, x, y = H / 2, s, on, G = V.ui, cw = Math.min(300, (W - 100) / 3);
    V.txt.get(practice ? 'practice. pick any mech.' : 'who do you open first?', 32, '#EDE7DE', W / 2, y - 176);
    for (i = 0; i < 3; i++) {
      x = W / 2 + (i - 1) * (cw + 20); on = i === sel;
      G.rect(x - cw / 2, y - 130, cw, 260).fill({ color: 0x08060E, alpha: 0.94 });
      G.rect(x - cw / 2, y - 130, cw, 260).stroke({ color: on ? VIOLET : 0x3A3450, width: on ? 4 : 2 });
      if (on) glow2(x, y - 40, 130, VIOLET, 0.25);
      s = V.uiS.get(tex('port' + i + (on ? 'l' : ''), (function (id, lit) { return function () { var c = canvas(96, 64); NEU.exoArt.portrait(clean(c.getContext('2d')), id, lit); return c; }; })(ORDER[i], on)), x, y - 40 + (on ? Math.round(Math.sin(t / 24) * 3) : 0));
      s.scale.set(Math.floor(cw / 96));
      V.txt.get(LABEL[ORDER[i]], 32, on ? '#EDE7DE' : '#8A8598', x, y + 62);
      V.txt.get(LINE[ORDER[i]], 32, '#8A8598', x, y + 96);
      V.txt.get(String(i + 1), 16, on ? '#B892FF' : '#5A5668', x - cw / 2 + 16, y - 112);
    }
    G.rect(W / 2 - 210, y + 148, 420, 40).fill(0x08060E);   /* the arena's bone line runs under these words */
    V.txt.get('left / right, ' + keyName('z') + ' to open', 32, '#8A8598', W / 2, y + 168);
  }
  function glow2(x, y, r, col, a) { var s = V.uiS.get(tex('glow', glowCv), x, y); s.tint = col; s.alpha = a; s.scale.set(r / 32); s.blendMode = 'add'; }
  function keyName(k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; }
  function drawHud(t) {
    var G = V.ui, ids = S.order.filter(function (id) { return S.m[id].in; }), i, id, m, w, x, y, gap = 16, vuln, s;
    var total = Math.min(box.AW, 720);
    w = (total - gap * (ids.length - 1)) / ids.length;
    y = box.AY - 38;
    for (i = 0; i < ids.length; i++) {
      id = ids[i]; m = S.m[id]; x = box.AX + (box.AW - total) / 2 + i * (w + gap);
      G.rect(x - 2, y - 2, w + 4, 16).fill(0x2A2440).rect(x, y, w, 12).fill(0x0A0810);
      var sh = shielded(id);
      G.rect(x + 2, y + 2, (w - 4) * m.hp / 100, 8).fill(sh ? 0x6A6480 : 0xA01828);
      G.rect(x + 2, y + 2, (w - 4) * m.hp / 100, 3).fill(sh ? 0xA8A4C0 : 0xE0505A);
      G.rect(x + 2 + (w - 4) * 0.5, y, 2, 12).fill(BONE);
      V.txt.get((id === 'twins' && ids.length > 1 ? 'TWINS' : LABEL[id]) + (m.hp <= 0 ? ' down' : sh ? ' shut' : ''), 32, m.hp <= 0 ? '#5A5668' : '#EDE7DE', x, y - 20, 0);
    }
    vuln = S.finish || S.core > 0 || targets().some(function (q) { return !q.lamp && !shielded(q.mech); });
    V.txt.get(vuln ? 'VULNERABLE' : 'INVULNERABLE', 32, vuln ? '#FFC46A' : '#6A6480', box.AX + box.AW / 2, box.AY - 94);
    /* hearts */
    var hy = box.AY + box.AH + 30;
    G.rect(box.AX + box.AW / 2 - S.max * 13 - 30, hy - 15, S.max * 26 + 60, 30).fill({ color: 0x0A0810, alpha: 0.9 }).stroke({ color: 0x3A3450, width: 2 });
    for (i = 0; i < S.max; i++) {
      s = V.uiS.get(i < S.hp ? tex('heart', heartCv.bind(null, '#E23B55', '#FFB0BC')) : tex('heartOff', heartCv.bind(null, '#2A2234', '#2A2234')), box.AX + box.AW / 2 + (i - (S.max - 1) / 2) * 26, hy);
    }
    V.txt.get(keyName('x') + ' dash   shift focus   ' + keyName('z') + ' strike   c items', 16, '#8A8598', W - 16, H - 18, 1);
    if (S.capT > 0) V.txt.get(S.cap, 32, '#EDE7DE', box.AX + box.AW / 2, box.AY + box.AH - 30).alpha = Math.min(1, S.capT / 20);
    if (S.whyT > 0) V.txt.get(S.why, 32, '#FFFFFF', clamp(S.whyX, box.AX + 100, box.AX + box.AW - 100), S.whyY - (40 - S.whyT) / 3);
    for (i = pops.length - 1; i >= 0; i--) {
      var p = pops[i];
      p.t++;
      if (p.t > 40) { pops.splice(i, 1); continue; }
      V.txt.get(String(p.n), 32, '#FFC46A', p.x, p.y - p.t * 0.7).alpha = 1 - p.t / 40;
    }
  }
  var lastDraw = 0, rt = 0;
  function render() {
    if (!open || !V || !gfx) return;
    var now = performance.now(), dt = Math.min(0.05, (now - lastDraw) / 1000), t, i, shook, still;
    lastDraw = now;
    t = S.f || 0; rt++;
    still = NEU.motion && NEU.motion.reduced && NEU.motion.reduced();
    V.tele.clear(); V.haz.clear(); V.mechG.clear(); V.ui.clear(); V.parts.clear();
    V.ox = 0; V.oy = 0;
    shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(V.partsCtx, W, H) : false;
    V.world.position.set(Math.round(V.ox), Math.round(V.oy));
    var key = 'bg/' + W + 'x' + H + '/' + box.AY + '/' + box.AH;
    V.bg.texture = tex(key, bgCv.bind(null, W, H, { AX: box.AX, AY: box.AY, AW: box.AW, AH: box.AH }));
    for (i = 0; i < 2; i++) {   /* candle flames */
      var fx = i ? box.AX + box.AW + 32 : box.AX - 30, fy = box.AY + box.AH - 28, fl = still ? 0 : ((rt / 9 + i * 3) | 0) % 3;
      V.ui.rect(fx - 3, fy - 4 - fl, 6, 8 + fl).fill(0xF28A2E).rect(fx - 1, fy - 2 - fl, 2, 5).fill(0xFFF0C0);
      var cg = V.back.get(tex('glow', glowCv), fx, fy); cg.tint = 0xF28A2E; cg.alpha = 0.5; cg.scale.set(1.4 + fl * 0.05); cg.blendMode = 'add';
    }
    if (S.mode === 'select') drawSelect(rt);
    else {
      /* motes drifting up through the hall */
      if (!still) for (i = 0; i < 24; i++) { var mo = V.back.get(tex('glow', glowCv), box.AX + (i * 137) % box.AW + Math.sin(rt / 90 + i) * 8, box.AY + box.AH - (i * 61 + rt * (0.2 + (i % 3) * 0.1)) % box.AH); mo.scale.set(0.09); mo.tint = i % 4 ? VIOLET : BONE; mo.alpha = 0.6; mo.blendMode = 'add'; }
      if (S.m.thanatos.in && S.m.thanatos.hp > 0) {
        /* between runs it circles under the floor, a dim shape */
        for (i = 9; i >= 0; i--) {
          var a = rt / 130 - i * 0.2, bx = box.AX + box.AW / 2 + Math.cos(a) * box.AW * 0.42, by = box.AY + box.AH * 0.55 + Math.sin(a * 2) * box.AH * 0.22;
          var cs = V.back.get(i ? tex('carC', carCv.bind(null, false)) : tex('head', headCv), bx, by);
          cs.rotation = Math.atan2(Math.cos(a * 2) * box.AH * 0.44, -Math.sin(a) * box.AW * 0.42); cs.tint = 0x2A2444; cs.alpha = S.hz.some(function (h) { return h.k === 'train'; }) ? 0.25 : 0.8;
          if (!i) cs.scale.set(1.6);
        }
        if (S.finish) { var hx = box.AX + box.AW / 2, hy = box.AY + box.AH * 0.35; var hd = V.mech.get(tex('head', headCv), hx, hy); hd.scale.set(3); hd.rotation = Math.PI / 2; glow(hx, hy, 80, 0xFF8A2A, 0.7); V.mechG.circle(hx, hy, 40).stroke({ color: 0xFFC46A, width: 3 }); }
      }
      if (S.m.ares.in) drawCannons(rt);
      if (S.m.twins.in) drawTwins(rt);
      drawHazards(rt);
      drawSoulAndStrikes();
      drawHud(rt);
      if (S.mode === 'won') V.txt.get('the hall goes quiet.', 32, '#EDE7DE', W / 2, H / 2);
    }
    V.back.end(); V.mech.end(); V.car.end(); V.fx.end(); V.soul.end(); V.uiS.end(); V.txt.end();
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(V.partsCtx, dt);
    if (shook) NEU.juice.end(V.partsCtx, shook);
    gfx.present('exo', cv);
  }
  function drawSoulAndStrikes() {
    var sx = Math.round(F.x), sy = Math.round(F.y), s, i, col = NEU.danmaku.cols().soul, G = V.haz, sw, ch;
    if (kit) {
      for (ch = V.kit.children.length - 1; ch >= 0; ch--) V.kit.children[ch].destroy({ children: true });
      if (!dry) { kit.drawPixi(V.kit); if (botOn) for (i = kit.swings.length - 1; i >= 0; i--) if ((kit.swings[i].t += 1 / 60) > kit.swings[i].dur) kit.swings.splice(i, 1); }
    }
    if (S.mode === 'dead') return;
    for (i = 0; i < F.trail.length; i++) { s = V.soul.get(tex('soul' + col, heartCv.bind(null, col, '#FFC0C8')), F.trail[i].x, F.trail[i].y); s.alpha = 0.1 * (i + 1); }
    s = V.soul.get(tex('soul' + col, heartCv.bind(null, col, '#FFC0C8')), sx, sy);
    if (S.iframes > 0 && ((S.iframes >> 3) & 1) && !(NEU.juice && NEU.juice.noFlash)) s.alpha = 0.35;
    else if (S.iframes > 0) s.alpha = 0.7;
    if (held.focus) G.circle(sx, sy, SOULR).fill(BONE).circle(sx, sy, 11).stroke({ color: BONE, width: 1, alpha: 0.6 });
    /* standing still is a thing you can see: two brackets close around the soul */
    if (S.m.twins.in && S.m.twins.hp > 0 && !S.moving) G.moveTo(sx - 8, sy - 11).lineTo(sx - 12, sy - 11).lineTo(sx - 12, sy + 11).lineTo(sx - 8, sy + 11).moveTo(sx + 8, sy - 11).lineTo(sx + 12, sy - 11).lineTo(sx + 12, sy + 11).lineTo(sx + 8, sy + 11).stroke({ color: BONE, width: 2 });
  }

  /* ════ scene ══════════════════════════════════════════════════════ */
  function layout() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), ar, floor, ox = box.AX, oy = box.AY, ow = box.AW, oh = box.AH;
    W = window.innerWidth || 1280; H = window.innerHeight || 720;
    cv.width = (W * dpr) | 0; cv.height = (H * dpr) | 0; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ar = NEU.danmaku.arenaFor(W, H);
    floor = 112;   /* the kit's TP strip sits there for the whole fight */
    box.AX = ar.AX; box.AY = Math.max(130, ar.AY); box.AW = ar.AW;
    box.AH = Math.max(300, Math.min(ar.AH, H - floor - 52 - box.AY)) | 0;
    if (F && (ox !== box.AX || oy !== box.AY || ow !== box.AW || oh !== box.AH)) {
      F.x = clamp(F.x + box.AX - ox, box.AX + 7, box.AX + box.AW - 7); F.y = clamp(F.y + box.AY - oy, box.AY + 7, box.AY + box.AH - 7);
      if (S.hz) { S.hz.length = 0; S.atk = ''; S.atkEnd = S.f; S.gap = 40; }
    }
    if (V) { V.mask.clear(); V.mask.rect(box.AX, box.AY, box.AW, box.AH).fill(0xFFFFFF); }
  }
  function mount() {
    gfx = NEU.gfx; pixi = gfx.pixi;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'exo'; wrap.id = 'exoRemake'; wrap.hidden = true;
      cv = document.createElement('canvas');
      wrap.appendChild(cv);
      document.body.appendChild(wrap);
      ctx2d = cv.getContext('2d');
    }
    root = gfx.root('exo');
    build();
  }
  function pick(id) {
    if (!open || S.mode !== 'select' || ORDER.indexOf(id) < 0) return;
    sel = ORDER.indexOf(id);
    layout();
    fresh(id);
    checkpoint();
    if (!kit && NEU.kit) kit = NEU.kit.create({
      F: F, box: box, maxHp: B.playerHp(6), healCd: B.healCd(30), noHeal: !B.heals(),
      adapter: { targets: function () { return tgs; }, damage: function (t, n, kind) { strike(t, kind); }, hurtPlayer: function (n) { hurtPlayer(n); }, phase: function () { return stageNo(); } }
    });
    V.mask.clear(); V.mask.rect(box.AX, box.AY, box.AW, box.AH).fill(0xFFFFFF);
    caption(id === 'thanatos' ? '* thanatos. it has a timetable. hit the cars that glow.' : id === 'ares' ? '* ares. it brought every hand.' : '* artemis and apollo. they watch how you move.', 170);
    juice('medium'); sfx('stinger');
    musicAt = -1; music();
  }
  var DIR: any = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', Shift: 'focus' };
  function routed(e) {
    var r;
    if (NEU.keys && NEU.keys.route) { r = NEU.keys.route(e.key, {}); return r.swallow ? '' : r.to; }
    return e.key;
  }
  function pauseOpen() {
    if (!open || paused || S.mode !== 'fight') return;
    paused = true; held = {};
    if (NEU.menu && NEU.menu.pause) NEU.menu.pause({ name: 'Exo Mechs', overlay: true, resume: function () { paused = false; }, exit: function () { paused = false; close(); } });
    else paused = false;
  }
  function onDown(e) {
    var k;
    if (!open) return;
    if (B.f3 && B.f3(e)) return;
    if (paused && ((NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_))) return;
    k = routed(e);
    if (!k) return;
    if (k === 'Escape') {
      if (e.repeat || document.getElementById('confirmExit')) return;
      if (S.mode === 'fight' && NEU.menu && NEU.menu.pause) { pauseOpen(); return; }
      close(); return;
    }
    if (DIR[k] || k === ' ') e.preventDefault();
    if (S.mode === 'select') {
      if (k === '1' || k === '2' || k === '3') pick(ORDER[+k - 1]);
      else if (DIR[k] === 'left' || DIR[k] === 'up') { sel = (sel + 2) % 3; sfx('tick'); }
      else if (DIR[k] === 'right' || DIR[k] === 'down') { sel = (sel + 1) % 3; sfx('tick'); }
      else if (k === 'Enter' || k === 'z' || k === 'Z') pick(ORDER[sel]);
      return;
    }
    if (S.mode !== 'fight') return;
    if (kit && kit.stripOpen) { kit.hp = S.hp; kit.keydown(k); S.hp = Math.max(S.hp, kit.hp); return; }
    if (k === 'x' || k === 'X') { if (!e.repeat) NEU.danmaku.key(F, { key: 'x' }, held); return; }
    if (kit && (k === 'z' || k === 'Z' || k === 'c' || k === 'C')) { if (!e.repeat) { kit.hp = S.hp; kit.keydown(k); } return; }
    if (DIR[k]) held[DIR[k]] = true;
  }
  function onUp(e) {
    var k = routed(e);
    if (!k) return;
    if (DIR[k]) held[DIR[k]] = false;
    if (open && kit && S.mode === 'fight') kit.keyup(k);
  }
  function openScene(opts?) {
    if (open) return;
    practice = !!((opts && (opts.practice || opts.rush)) || (NEU.rush && NEU.rush.armedFor && NEU.rush.armedFor('exo')) || (NEU.save && NEU.save.flagged && NEU.save.flagged('exo_won')));
    B.open('exo'); if (practice && NEU.save && NEU.save.flag) NEU.save.flag('boss_entered', 0);
    mount();
    wrap.hidden = false; open = true; paused = false; held = {}; S = { mode: 'select', f: 0 }; kit = null; F = null; pops.length = 0;
    NEU.activeMinigame = 'exo';
    document.body.classList.add('is-playing');
    layout();
    if (NEU.kernel.current() !== 'exo') NEU.kernel.push('exo');
    lastDraw = performance.now();
    render();
  }
  function close() {
    if (!open) return;
    open = false; paused = false; botOn = false; held = {};
    B.close('exo');
    if (NEU.kernel.current() === 'exo') NEU.kernel.pop();
    gfx.release('exo'); V = null; root = null; kit = null;
    S = { mode: 'select', f: 0 };
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('exo', -1);
    musicAt = -1;
    wrap.hidden = true;
    document.body.classList.remove('is-playing');
    if (NEU.activeMinigame === 'exo') NEU.activeMinigame = null;
    if (NEU.rush && NEU.rush.afterClose) NEU.rush.afterClose('exo');
  }
  function state() {
    var m = S.m || {};
    return { mode: S.mode, stage: S.m ? stageNo() : 0, primary: S.order && S.order[0], attack: S.atk, t: Math.round((S.f || 0) / 60), php: S.hp, hitsTaken: S.hits,
      hp: S.m ? { thanatos: m.thanatos.hp, ares: m.ares.hp, twins: m.twins.hp } : null, cannons: S.can, sig: S.sig, finish: S.finish, practice: practice, log: S.log && S.log.join(' ') };
  }

  addEventListener('keydown', onDown);
  addEventListener('keyup', onUp);
  addEventListener('blur', function () { held = {}; if (!botOn) pauseOpen(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pauseOpen(); });
  addEventListener('resize', function () { if (open) layout(); });
  /* targets for the kit are refreshed once per step, so a dash strike can tell them apart */
  function fixed(dt) { if (open && S.mode === 'fight') tgs = targets(); step(dt); }

  NEU.kernel.register('exo', {
    fixed: true, step: fixed, render: render, tick: function () {},
    open: openScene, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'exo' ? NEU.gfx.snapshot() : cv; },
    running: function () { return open && (S.mode === 'fight' || S.mode === 'dead' || S.mode === 'select'); }
  });
  NEU.exo = {
    open: openScene, close: close, pick: pick, step: fixed,
    damage: function (id, n) { return hurtBoss(id, n, box.AX + box.AW / 2, box.AY + 80); },
    hurtPlayer: function (n) { hurtPlayer(n); },
    god: function (on) { god = !!on; },
    get paused() { return paused; }, get practice() { return practice; }, get running() { return open && S.mode !== 'select'; },
    get state() { return state(); }
  };

  /* ════ proof ══════════════════════════════════════════════════════
     1) every hazard stays harmless for 30+ frames; every gap is 56 px or wider;
     2) a search over position x time finds a way through every attack without dashing;
     3) each first pick is played to the win headless (bot, no damage taken into account). */
  function survivable(r, px, py) {
    var cw = 19, nx = Math.floor(box.AW / cw), ny = Math.floor(box.AH / cw), n = nx * ny, T = 4, f, i, c, x, y, h, k, q;
    var cur = new Uint8Array(n), nxt, still = new Uint8Array(n), moving = new Uint8Array(n);
    cur[clamp((py - box.AY) / cw | 0, 0, ny - 1) * nx + clamp((px - box.AX) / cw | 0, 0, nx - 1)] = 1;
    var last = 0;
    for (i = 0; i < r.hz.length; i++) last = Math.max(last, r.hz[i].at + r.hz[i].end);
    for (f = 0; f < last; f += T) {
      still.fill(0); moving.fill(0);
      var live = r.hz.filter(function (z) { return f + T > z.at + z.warn && f < z.at + z.end; });
      var near = new Uint8Array(n);
      for (c = 0; c < n; c++) near[c] = cur[c];
      for (c = 0; c < n; c++) if (cur[c]) { var cx = c % nx, cy = c / nx | 0, a, b; for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) if (cx + a >= 0 && cx + a < nx && cy + b >= 0 && cy + b < ny) near[(cy + b) * nx + cx + a] = 1; }
      for (i = 0; i < live.length; i++) {
        h = live[i];
        for (q = 0; q < T; q += 2) {
          k = f + q - h.at;
          for (c = 0; c < n; c++) {
            if (!near[c]) continue;
            x = box.AX + (c % nx) * cw + cw / 2; y = box.AY + (c / nx | 0) * cw + cw / 2;
            if (!still[c] && hurtAt(h, k, x, y, false)) still[c] = 1;
            if (!moving[c] && hurtAt(h, k, x, y, true)) moving[c] = 1;
          }
        }
      }
      nxt = new Uint8Array(n);
      var any = 0;
      for (c = 0; c < n; c++) {
        if (!near[c]) continue;
        /* staying put is "still"; arriving from a neighbour, or shuffling inside the cell, is "moving" */
        if ((cur[c] && !still[c]) || !moving[c]) {
          if (cur[c] && !still[c]) nxt[c] = 1;
          else if (!moving[c]) nxt[c] = 1;
          if (nxt[c]) any = 1;
        }
      }
      if (!any) return f;
      cur = nxt;
    }
    return -1;
  }
  function proof() {
    var t0 = performance.now(), saved = { S: S, F: F, box: { AX: box.AX, AY: box.AY, AW: box.AW, AH: box.AH }, open: open, god: god, check: check, held: held };
    var fails = [], names = Object.keys(ATK), i, v, r, h, j, len = [], note;
    box.AX = 0; box.AY = 0; box.AW = 760; box.AH = 406;
    var gap = PITCH - 2 * (22 + 15);
    if (gap < 56) fails.push('coupling gap ' + gap);
    for (i = 0; i < names.length; i++) for (v = 0; v < 3; v++) {
      var px = [380, 120, 640][v], py = [300, 120, 330][v];
      r = ATK[names[i]]({ b: box, px: px, py: py, n: v, m: mouths() });
      for (j = 0; j < r.hz.length; j++) {
        h = r.hz[j];
        if (h.warn < 24) fails.push(names[i] + ' warn ' + h.warn);
        if (h.g1 > h.g0 && h.g1 - h.g0 < 56) fails.push(names[i] + ' gap ' + (h.g1 - h.g0));
        if (h.k === 'blast' && h.r * 2 < 56) fails.push(names[i] + ' pocket');
      }
      var bad = survivable(r, px, py);
      if (bad >= 0) fails.push(names[i] + ' v' + v + ' no way through at frame ' + bad);
    }
    dry = true; god = true; open = true; held = {}; F = null;
    for (i = 0; i < 3; i++) {
      fresh(ORDER[i]); checkpoint();
      for (j = 0; j < 60 * 600 && S.mode === 'fight'; j++) { tgs = []; step(); }
      if (S.mode !== 'won') fails.push('pick ' + ORDER[i] + ' stuck at ' + JSON.stringify(state().hp) + ' ' + S.atk);
      len.push(Math.round(S.f / 60));
    }
    dry = false; S = saved.S; F = saved.F; god = saved.god; open = saved.open; check = saved.check; held = saved.held;
    box.AX = saved.box.AX; box.AY = saved.box.AY; box.AW = saved.box.AW; box.AH = saved.box.AH;
    note = names.length + ' attacks x3 searched; fight length by bot per first pick (s): ' + len.join('/') + '; ' + Math.round(performance.now() - t0) + ' ms';
    return { ok: !fails.length, note: fails.length ? fails.slice(0, 8).join('; ') + ' | ' + note : note };
  }

  NEU.remakes.exo = {
    title: 'exo mechs: three machines, three questions',
    start: function () {
      if (NEU.save && NEU.save.flag && NEU.save.flagged && NEU.save.flagged('exo_won')) NEU.save.flag('exo_won', 0);
      openScene();
    },
    proof: proof,
    state: state,
    /* test drives: bot(1) plays with god on, ff(seconds) runs the sim without waiting */
    bot: function (on) { botOn = !!on; god = !!on; },
    ff: function (sec, mortal) { var i, b = botOn, g = god; botOn = true; ffing = true; god = !mortal; for (i = 0; i < sec * 60; i++) { tgs = []; step(); } botOn = b; ffing = false; god = g; return state(); }
  };
})();
