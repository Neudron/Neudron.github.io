/* shaft.ts — remake of x1_spiral: "do not let it see you".
   One steel shaft, four storeys, the chair hanging in the middle of the storey you are on. Its gaze is a cone
   that is cast as rays against the same steel you stand on, so the shadow you see is the shadow that hides you.
   REPLACES: js/act4/rooms-s.ts lines 1266-1406 (spiral*, NEU.house, the 'x_spiral' scene) and
   js/act4/look-exo.ts paintSpiral (only chairSprite would be kept).
   ENGINE CHANGES IF ACCEPTED: none. Wrapped from here: NEU.house.open (the x1_spiral onEnter), NEU.plat
   backdrop/live/foreground/hud (only for this level), one NEU.plat.painters entry, one plat kind 'xshaft'.
   look-exo.ts should export chairSprite instead of the capture trick in chairs(). */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var P = NEU.plat;
  NEU.remakes = NEU.remakes || {};
  if (!P || !P.level) return;

  var ID = 'x_shaftclimb', T = 16, W = 40, H = 84, F0 = 82, SH = 20, PI = Math.PI, TAU = PI * 2;
  var LOCK = 0.5, WARN = 0.45, BEAM = 0.14, REST = 0.5, LURE = 4.6, DARK_T = 1.6;
  var FONT = 'px "Pixelify Sans"';

  /* ── the shaft ─────────────────────────────────────────────────────
     Everything below is in storey space: s 0..3, column, and height in tiles above that storey's floor. */
  function floorRow(s) { return F0 - SH * s; }
  var ROWS: string[] = [];
  (function () {
    var y, x, s, g: string[][] = [];
    for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push(x === 0 || x === W - 1 || y >= F0 || y <= floorRow(4) ? '#' : '.'); }
    function box(st, c0, c1, r0, r1, ch) { var cx, r; for (r = r0; r <= r1; r++) for (cx = c0; cx <= c1; cx++) g[floorRow(st) - r][cx] = ch; }
    function hole(st, c0, c1) { var cx; for (cx = c0; cx <= c1; cx++) g[floorRow(st)][cx] = '.'; }
    for (s = 1; s < 4; s++) box(s, 1, W - 2, 0, 0, '#');
    /* 1: still cover */
    box(0, 6, 7, 1, 3, 'T'); box(0, 12, 13, 1, 3, 'P'); box(0, 16, 23, 4, 4, '#'); box(0, 27, 28, 1, 2, 'T');
    box(0, 33, 38, 3, 3, '#'); box(0, 26, 29, 6, 6, '#'); box(0, 33, 38, 9, 9, '#'); box(0, 26, 29, 12, 12, '#');
    box(0, 33, 38, 15, 15, '#'); box(0, 26, 29, 18, 18, '#'); hole(1, 26, 31);
    /* 2: cover that moves */
    box(1, 8, 11, 15, 15, '#'); box(1, 3, 6, 18, 18, '#'); box(1, 14, 15, 15, 15, '#'); box(1, 18, 22, 14, 14, '#');
    hole(2, 3, 8);
    /* 3: lamps */
    box(2, 15, 24, 4, 4, '#'); box(2, 32, 38, 3, 3, '#'); box(2, 26, 29, 6, 6, '#'); box(2, 31, 38, 9, 9, '#'); box(2, 33, 33, 10, 11, 'P');
    box(2, 35, 38, 12, 12, '#'); box(2, 29, 32, 15, 15, '#'); box(2, 34, 37, 18, 18, '#'); hole(3, 32, 37);
    /* 4: it follows */
    box(3, 22, 25, 5, 5, '#'); box(3, 14, 17, 5, 5, '#'); box(3, 1, 5, 3, 3, '#'); box(3, 8, 11, 6, 6, '#');
    box(3, 1, 5, 9, 9, '#'); box(3, 8, 11, 12, 12, '#'); box(3, 1, 5, 15, 15, '#');
    ROWS = g.map(function (r) { return r.join(''); });
  })();
  function solidCh(c) { return c === '#' || c === 'T' || c === 'P'; }
  function tileSolid(tx, ty) { return tx < 0 || tx >= W || ty < 0 || ty >= H || solidCh(ROWS[ty][tx]); }

  /* counterweights: w x h tiles, the left column and the top height at both ends, seconds of travel and of rest */
  var WEIGHTS = [
    { s: 1, w: 5, h: 2, c0: 25, h0: 5, c1: 7, h1: 5, go: 5.6, rest: 1.3, ph: 0 },
    { s: 1, w: 4, h: 1, c0: 1, h0: 1, c1: 1, h1: 12, go: 2.8, rest: 1.8, ph: 0 },
    { s: 2, w: 4, h: 1, c0: 30, h0: 12, c1: 9, h1: 12, go: 4.2, rest: 2.6, ph: 0 },
    { s: 3, w: 2, h: 3, c0: 14, h0: 6, c1: 14, h1: 14, go: 2.6, rest: 1.2, ph: 0 }
  ];
  /* hatches that shut behind you */
  var LIDS = [{ s: 1, c0: 26, c1: 31 }, { s: 2, c0: 3, c1: 8 }, { s: 3, c0: 32, c1: 37 }];
  /* warning lamps: on the floor/a ledge, or riding a counterweight */
  var LAMPS: any[] = [
    { s: 2, col: 2, h: 0 },
    { s: 2, on: 2, dx: 56 },
    { s: 3, col: 38, h: 0 },
    { s: 3, on: 3, dx: 7 }
  ];
  var SPAWN = [{ x: 3, y: floorRow(0) - 1 }, { x: 35, y: floorRow(1) - 1 }, { x: 10, y: floorRow(2) - 1 }, { x: 31, y: floorRow(3) - 1 }];
  var BREAKER = { s: 3, col: 2, h: 15 }, SECRET = { s: 1, col: 21, h: 14 }, DOOR = { col: 37, h: 9 };
  function px(col) { return col * T + 8; }
  function py(s, h) { return (floorRow(s) - h) * T; }
  var GAZE = [
    { mode: 'sweep', w: 1.05, half: 0.25, a0: 0.55 },
    { mode: 'sweep', w: -1.2, half: 0.27, a0: -0.9 },
    { mode: 'stare', w: 2.2, half: 0.38, a0: 0.3 },   /* down on the climb; the top ledge, where you wait for the weight, is above it */
    { mode: 'follow', w: 0.85, half: 0.19, a0: 0.6 }
  ];
  var CAPTION = [['* the chair turns as you climb.'], ['* the weights still run. nobody is using them.'],
    ['* it has started guessing where you will be.', '* it is also easily annoyed.'], ['* it stops pretending to sweep.']];

  /* ── state ─────────────────────────────────────────────────────── */
  var G: any = null, silent = false;
  function newState() {
    return { t: 0, s: 0, view: 0, ang: GAZE[0].a0, half: GAZE[0].half, meter: 0, mode: 'gaze', mt: 0, aim: null, hitDone: false,
      lure: null, lureT: 0, chairY: py(0, 10), grace: 0.9, dark: false, darkT: 0, lit: false, broken: {}, lids: [false, false, false],
      u: [0, 0, 0, 0], wx: [], wy: [], cap: 0, capT: 0, passed: false, done: false, shots: 0, deaths: 0, tickT: 0, hintT: 0, sparks: 0 };
  }
  function loud(fn) { if (!silent) fn(); }
  function sfx(name, a?) { loud(function () { var s = NEU.sfx; if (s && s[name]) s[name](a); }); }
  function juice(tier, x?, y?, n?, col?, spd?) {
    loud(function () {
      var J = NEU.juice; if (!J) return;
      J.hit(tier);
      if (n && J.burst) J.burst(x, y, n, col, spd || 120);
    });
  }
  function reduced() { return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()); }
  function label(k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; }

  /* ── weights ───────────────────────────────────────────────────── */
  function wave(w, t) {
    var c = 2 * (w.go + w.rest), p = (t + w.ph) % c;
    if (p < w.rest) return 0;
    if (p < w.rest + w.go) return (p - w.rest) / w.go;
    if (p < 2 * w.rest + w.go) return 1;
    return 1 - (p - 2 * w.rest - w.go) / w.go;
  }
  function weightPos(i, t) {
    var w = WEIGHTS[i], u = wave(w, t), e = u * u * (3 - 2 * u);
    return { u: u, x: (w.c0 + (w.c1 - w.c0) * e) * T, y: py(w.s, w.h0 + (w.h1 - w.h0) * e) };
  }
  function lampPos(i) {
    var l = LAMPS[i];
    if (l.on == null) return { x: px(l.col), y: py(l.s, l.h) - 14 };
    return { x: G.wx[l.on] + l.dx, y: G.wy[l.on] - 9 };
  }
  /* the hero's box at (x, y feet) touches no steel */
  function free(x, y) {
    var i, j;
    for (i = -1; i <= 1; i++) for (j = 0; j <= 2; j++) if (tileSolid(Math.floor((x + i * (P.hw - 0.5)) / T), Math.floor((y - 0.5 - j * (P.hh - 1) / 2) / T))) return false;
    return true;
  }
  function moveWeights(carry) {
    var i, w, p, ox, oy, h = P.hero(), ww, hh, L = P.level0(), k, e;
    for (i = 0; i < WEIGHTS.length; i++) {
      w = WEIGHTS[i]; ox = G.wx[i]; oy = G.wy[i];
      p = weightPos(i, G.t);
      if (G.dark && w.s === 3) p = { u: 0, x: w.c0 * T, y: py(3, w.h0) };   /* the breaker parks it */
      G.u[i] = p.u; G.wx[i] = p.x; G.wy[i] = p.y;
      if (!carry || ox == null) continue;
      ww = w.w * T; hh = w.h * T;
      if (h.vy >= 0 && Math.abs(h.y - oy) < 2.5 && h.x + P.hw > ox && h.x - P.hw < ox + ww) { h.x += p.x - ox; h.y = p.y; h.vy = 0; }
      else if (h.x + P.hw > p.x && h.x - P.hw < p.x + ww && h.y > p.y && h.y - P.hh < p.y + hh) {
        /* it moved into you: out of the nearest side that is not steel (a lift coming down must not push you into the floor) */
        var out = [[h.y - p.y, h.x, p.y], [p.y + hh - (h.y - P.hh), h.x, p.y + hh + P.hh], [h.x + P.hw - p.x, p.x - P.hw, h.y], [p.x + ww - (h.x - P.hw), p.x + ww + P.hw, h.y]]
          .filter(function (o) { return free(o[1], o[2]); }).sort(function (a, b) { return a[0] - b[0]; })[0];
        if (!out) continue;
        if (out[2] < h.y) h.vy = 0; else if (out[2] > h.y) h.vy = Math.max(0, h.vy);
        h.x = out[1]; h.y = out[2];
      }
    }
    if (!L) return;
    for (k = 0; k < L.entities.length; k++) {
      e = L.entities[k];
      if (e.wi != null) { e.x = G.wx[e.wi] / T + e.ox; e.y = G.wy[e.wi] / T + e.oy; }
      else if (e.lid != null) e.dead = !G.lids[e.lid];
      else if (e.gan != null) e.dead = !(G.dark && G.darkT > e.gan);
    }
  }

  /* ── light: rays against the steel ─────────────────────────────── */
  function rects() {
    var out = [], i, l;
    for (i = 0; i < WEIGHTS.length; i++) if (WEIGHTS[i].s === G.s) out.push([G.wx[i], G.wy[i], G.wx[i] + WEIGHTS[i].w * T, G.wy[i] + WEIGHTS[i].h * T]);
    for (i = 0; i < LIDS.length; i++) if (G.lids[i]) { l = LIDS[i]; out.push([l.c0 * T, py(l.s, 0), (l.c1 + 1) * T, py(l.s, 0) + T]); }
    return out;
  }
  function cast(ox, oy, a, max, boxes) {
    var dx = Math.cos(a) || 1e-6, dy = Math.sin(a) || 1e-6, tx = Math.floor(ox / T), ty = Math.floor(oy / T);
    var sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ddx = Math.abs(T / dx), ddy = Math.abs(T / dy);
    var mx = (dx > 0 ? (tx + 1) * T - ox : ox - tx * T) / Math.abs(dx), my = (dy > 0 ? (ty + 1) * T - oy : oy - ty * T) / Math.abs(dy);
    var d = 0, i, b, t0, t1, u0, u1, lo, hi;
    while (d < max) {
      if (mx < my) { d = mx; mx += ddx; tx += sx; } else { d = my; my += ddy; ty += sy; }
      if (tileSolid(tx, ty)) break;
    }
    d = Math.min(d, max);
    for (i = 0; i < boxes.length; i++) {
      b = boxes[i];
      t0 = (b[0] - ox) / dx; t1 = (b[2] - ox) / dx; u0 = (b[1] - oy) / dy; u1 = (b[3] - oy) / dy;
      lo = Math.max(Math.min(t0, t1), Math.min(u0, u1)); hi = Math.min(Math.max(t0, t1), Math.max(u0, u1));
      if (hi >= lo && hi > 0 && lo < d) d = Math.max(0, lo);
    }
    return d;
  }
  function eye() { return { x: 320, y: G.chairY }; }
  function wrapA(a) { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; }
  /* is the hero seen: two of head, chest and shin inside the cone with a clear line from the eye */
  function seen(h) {
    var e = eye(), boxes = rects(), i, dx, dy, dist, a, n = 0, half = Math.max(G.half, 0.1);
    for (i = 0; i < 3; i++) {
      dx = h.x - e.x; dy = h.y - [18, 11, 4][i] - e.y; dist = Math.sqrt(dx * dx + dy * dy); a = Math.atan2(dy, dx);
      if (Math.abs(wrapA(a - G.ang)) <= half && cast(e.x, e.y, a, dist + 1, boxes) >= dist - 1) n++;
    }
    return n >= 2;
  }
  function turn(to, speed, dt) {
    var d = wrapA(to - G.ang), m = speed * dt;
    G.ang = wrapA(Math.abs(d) <= m ? to : G.ang + (d > 0 ? m : -m));
  }
  function toward(x, y) { var e = eye(); return Math.atan2(y - e.y, x - e.x); }

  function breakLamp(i) {
    var p = lampPos(i);
    G.broken[i] = true; G.lure = i; G.lureT = LURE;
    juice('medium', p.x, p.y, 14, '#FFC860', 150); sfx('snap'); sfx('locked');
    if (G.mode === 'aim') return;
    G.mode = 'gaze'; G.meter = 0;
  }
  function gaze(dt, h) {
    var g = GAZE[G.s], e = eye(), alive = !(h.dead > 0), p, was = G.lit;
    var want = py(G.s, 10), dc = want - G.chairY;
    G.chairY += Math.abs(dc) < 1 ? dc : dc * Math.min(1, dt * 3.2);
    G.lit = false;
    if (G.dark) { G.darkT += dt; G.meter = 0; G.mode = 'gaze'; return; }
    if (G.lureT > 0) { G.lureT -= dt; if (G.lureT <= 0) G.lure = null; }
    if (G.grace > 0) { G.grace -= dt; G.half += (g.half - G.half) * Math.min(1, dt * 6); return; }
    if (G.mode === 'aim') {
      G.mt -= dt;
      if (G.mt <= 0) {
        G.mode = 'fire'; G.mt = BEAM; G.hitDone = false; G.shots++;
        G.aim.len = cast(e.x, e.y, toward(G.aim.x, G.aim.y), 560, rects());   /* cover that slid in since takes it */
        juice('small', G.aim.x, G.aim.y, 10, '#DCEEFF', 140); sfx('snap');
      }
      return;
    }
    if (G.mode === 'fire') {
      G.mt -= dt;
      if (!G.hitDone && alive) {
        var ax = G.aim.x - e.x, ay = G.aim.y - e.y, al = Math.sqrt(ax * ax + ay * ay) || 1, hx = h.x - e.x, hy = h.y - 11 - e.y;
        var along = (hx * ax + hy * ay) / al, off = Math.abs(hx * ay - hy * ax) / al;
        if (off < 11 && along > 0 && along <= G.aim.len + 6) { G.hitDone = true; if (P.hurt(1, ax >= 0 ? 1 : -1)) sfx('hit', 1); }
      }
      if (G.mt <= 0) { G.mode = 'rest'; G.mt = REST; }
      return;
    }
    if (G.mode === 'rest') { G.mt -= dt; if (G.mt <= 0) G.mode = 'gaze'; G.meter = Math.max(0, G.meter - dt * 3); return; }
    G.lit = alive && seen(h);
    if (G.lit) {
      if (!was) { sfx('tick'); juice('tick'); }
      turn(toward(h.x, h.y - 11), 4, dt);
      G.half += (0.05 - G.half) * Math.min(1, dt * 5);
      G.meter += dt / LOCK;
      if (G.meter >= 1) {
        /* storeys 1-2: where you stood. From storey 3 it guesses: where you will be if you keep running */
        var ax0 = h.x + (G.s >= 2 ? Math.max(-90, Math.min(90, h.vx * WARN)) : 0), a = toward(ax0, h.y - 11);
        G.meter = 0; G.mode = 'aim'; G.mt = WARN;
        G.aim = { x: ax0, y: h.y - 11, len: cast(e.x, e.y, a, 560, rects()) };
        G.ang = a; sfx('locked'); juice('tick');
      }
      return;
    }
    if (was && G.meter > 0.3) { juice('small'); sfx('whoosh'); }   /* near miss: you got out */
    G.meter = Math.max(0, G.meter - dt * 2.4);
    G.half += ((G.lure != null ? 0.24 : g.half) - G.half) * Math.min(1, dt * 4);
    if (G.meter > 0.05) return;   /* it holds the look a moment where it lost you */
    if (G.lure != null) { p = lampPos(G.lure); turn(toward(p.x, p.y), 2.6, dt); }
    else if (g.mode === 'sweep') G.ang = wrapA(G.ang + g.w * dt);
    else if (g.mode === 'stare') turn(g.a0 + Math.sin(G.t * 1.3) * 0.07, g.w, dt);
    else turn(toward(h.x, h.y - 11), g.w, dt);
  }

  /* one storey per screen. plat's 'static' camera holds still while the hero is inside it, so the pan is ours */
  function frame(dt) {
    var h = P.hero(), up = (py(G.view, 0) - h.y) / T, cam = P.cam(), v = P.view(), ty, d;
    if (up > 19.5 && G.view < 3) G.view++; else if (up < 0 && G.view > 0) G.view--;
    ty = py(G.view, 10) + 8 - v.h / 2; d = ty - cam.y;
    if (d) P.panCam(0, Math.abs(d) < 2 || !dt || reduced() ? d : d * Math.min(1, dt * 9));
  }

  /* ── the level's hooks ─────────────────────────────────────────── */
  function arrive(s) {
    var L = P.level0(), h = P.hero();
    G.s = s; G.grace = 1.3; G.meter = 0; G.mode = 'gaze'; G.lure = null; G.lureT = 0; G.ang = GAZE[s].a0; G.half = 0.02;
    G.cap = s; G.capT = 0;
    L.spawn = { x: SPAWN[s].x, y: SPAWN[s].y };
    h.hp = L.hp; h.dashes = 1;
    juice('medium', h.x, h.y - 8, 12, '#B892FF', 100); sfx('rise');
  }
  function tick(dt) {
    var h = P.hero(), L = P.level0(), i, l;
    if (!silent && NEU.tboxOpen && NEU.tboxOpen()) return;   /* it waits while you read */
    G.t += dt; G.capT += dt; G.hintT += dt;
    moveWeights(!(h.dead > 0));
    if (h.onGround && G.s < 3 && h.y <= py(G.s + 1, 0) + 1) arrive(G.s + 1);
    for (i = 0; i < LIDS.length; i++) {
      l = LIDS[i];
      if (!G.lids[i] && G.s >= l.s && (h.x + P.hw < l.c0 * T || h.x - P.hw > (l.c1 + 1) * T || h.y < py(l.s, 0) - 40)) {
        if (h.onGround) { G.lids[i] = true; sfx('snap'); juice('small', px((l.c0 + l.c1) / 2), py(l.s, 0), 10, '#8A88A0', 80); }
      }
    }
    gaze(dt, h);
    if (!silent) frame(dt);
    if (G.dark) {
      if (!G.passed && h.x > 296 && h.x < 360 && Math.abs(h.y - py(3, DOOR.h)) < 4) { G.passed = true; G.cap = -1; G.capT = 0; juice('small'); sfx('heart'); }
      if (!G.done && h.x > px(DOOR.col) - 10 && Math.abs(h.y - py(3, DOOR.h)) < 20) finish();
    }
    if (h.dead > 0) { if (!G.wasDead) { G.deaths++; G.wasDead = true; } } else G.wasDead = false;
  }
  function finish() {
    G.done = true;
    if (silent) return;
    if (NEU.save) NEU.save.flag('x_climbed', 1);
    juice('large'); sfx('stinger');
    P.close();
    if (NEU.engine && NEU.engine.enter) NEU.engine.enter('x2_arena', 'stair');
  }
  function goDown() {
    if (silent) return;
    P.close();
    if (NEU.engine && NEU.engine.enter) NEU.engine.enter('x0_foyer', 'north');
  }
  function near(h, x, y) { var d = (x - h.x) * h.face; return d >= -10 && d <= 36 && Math.abs(y - (h.y - 11)) <= 26; }
  /* the axe: lamps, the breaker, the lift down at each landing, the thing behind the chair */
  function swing(h) {
    var i, p, hits = 0;
    for (i = 0; i < LAMPS.length; i++) {
      if (G.broken[i]) continue;
      p = lampPos(i);
      if (LAMPS[i].s === G.s && near(h, p.x, p.y)) { breakLamp(i); hits++; }
    }
    if (G.s === BREAKER.s && !G.dark && near(h, px(BREAKER.col), py(3, BREAKER.h) - 14)) {
      G.dark = true; G.darkT = 0; G.lure = null; G.cap = -2; G.capT = 0; hits++;
      juice('huge', px(BREAKER.col), py(3, BREAKER.h) - 14, 30, '#DCEEFF', 180); sfx('stinger'); sfx('snap');
    }
    if (G.s === SECRET.s && near(h, px(SECRET.col), py(1, SECRET.h) - 10)) {
      hits++; juice('small', px(SECRET.col), py(1, SECRET.h) - 10, 8, '#FFC860', 80);
      loud(function () {
        var had = NEU.save && NEU.save.flagged('x_shaft_secret');
        if (NEU.save) NEU.save.flag('x_shaft_secret', 1);
        if (NEU.talk) NEU.talk(had ? ['* still under the console. still unlisted.'] : ['* under the console, a switch marked "do not press".', '* it has already been pressed. the label is newer than the switch.'], 'narr');
      });
    }
    if (near(h, px(liftCol(G.s)), py(G.s, 0) - 12) && Math.abs(h.y - py(G.s, 0)) < 4) goDown();
    return hits;
  }
  function liftCol(s) { return [1, 37, 12, 29][s]; }
  function onRespawn() {
    var i, s = G.s;
    for (i = 0; i < LAMPS.length; i++) if (LAMPS[i].s === s) delete G.broken[i];
    G.meter = 0; G.mode = 'gaze'; G.lure = null; G.lureT = 0; G.ang = GAZE[s].a0; G.half = GAZE[s].half; G.grace = 0.7;
    /* weights come back to the start of their run, so a retry reads the same */
    G.t = 0;
    for (i = 0; i < WEIGHTS.length; i++) G.wx[i] = null;
    moveWeights(false);
  }

  /* ── art ───────────────────────────────────────────────────────── */
  var INK = '#08080B', ST = ['#12111A', '#1F1E2C', '#2D2B3D', '#3D3B51', '#55526C', '#777493', '#B0ADC4'], BONE = '#EDE7DE', VIO = '#B892FF', AMB = '#E0A050', RED = '#C8303A';
  function fr(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function canvas(w, h, fn) {
    var cv: any = P.mk(w, h), g = cv.getContext('2d');
    cv.__neuStatic = true;
    if (g) { g.imageSmoothingEnabled = false; fn(g, function (x, y, ww, hh, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, ww | 0, hh | 0); }); }
    return cv;
  }
  function hash(x, y, z?) { return P.hash(x, y, z); }
  /* the back wall: riveted plates, ribs, pipes, cables, stencils. Darker than anything you can touch. */
  function paintWall(c) {
    var x, y, s, i, k, W2 = W * T, H2 = H * T;
    fr(c, 0, 0, W2, H2, '#0A0A10');
    for (y = 0; y < H2; y += 48) for (x = (y / 48 & 1) ? -32 : 0; x < W2; x += 64) {
      k = hash(x, y, 3);
      fr(c, x + 1, y + 1, 62, 46, k < 0.3 ? '#0E0D16' : k < 0.7 ? '#11101A' : '#100F18');
      fr(c, x + 1, y + 1, 62, 1, '#1A1926'); fr(c, x + 1, y + 1, 1, 46, '#171622'); fr(c, x + 1, y + 46, 62, 1, '#07070C');
      for (i = 0; i < 2; i++) { fr(c, x + 4 + i * 54, y + 4, 2, 2, '#232232'); fr(c, x + 4 + i * 54, y + 40, 2, 2, '#232232'); }
      if (k > 0.86) { for (i = 0; i < 5; i++) { fr(c, x + 16, y + 14 + i * 4, 30, 2, '#050508'); fr(c, x + 16, y + 16 + i * 4, 30, 1, '#1C1B28'); } }
      if (k < 0.08) { fr(c, x + 20, y + 8, 3, 26, '#15101A'); fr(c, x + 21, y + 34, 1, 9, '#15101A'); }
    }
    [3, 9, 30, 36].forEach(function (col, n) {
      var X = col * T + 4, w = n % 2 ? 6 : 10;
      fr(c, X - 1, 0, w + 2, H2, '#050508'); fr(c, X, 0, w, H2, '#171624'); fr(c, X + 1, 0, 2, H2, '#242234'); fr(c, X + w - 2, 0, 2, H2, '#0E0D16');
      for (y = 40 + n * 31; y < H2; y += 112) { fr(c, X - 2, y, w + 4, 7, '#050508'); fr(c, X - 1, y + 1, w + 2, 5, '#2A283A'); fr(c, X - 1, y + 1, w + 2, 1, '#3A3850'); }
    });
    [13, 26].forEach(function (col, n) {
      var X = col * T + (n ? 2 : 11);
      for (y = 0; y < H2; y += 6) { fr(c, X + Math.round(Math.sin(y / 90 + n) * 3), y, 2, 6, '#05050A'); fr(c, X + Math.round(Math.sin(y / 90 + n) * 3), y, 1, 3, '#1D1C2A'); }
    });
    /* a ring of dead gallery windows behind each chair, and the storey's number */
    for (s = 0; s < 4; s++) {
      y = py(s, 10);
      for (i = 0; i < 64; i++) {
        var a = i / 64 * TAU, rx = Math.round(320 + Math.cos(a) * 116), ry = Math.round(y + Math.sin(a) * 116);
        fr(c, rx - 3, ry - 3, 6, 6, '#06060A'); fr(c, rx - 2, ry - 2, 4, 4, i % 8 === 0 ? '#3A2A50' : '#191826');
      }
      for (i = 0; i <= s; i++) { fr(c, 44 + i * 9, py(s, 8), 4, 28, '#2E2A40'); fr(c, 44 + i * 9, py(s, 8), 1, 28, '#46405C'); }
      fr(c, 40, py(s, 8) + 32, 12 + s * 9, 3, '#2E2A40');
    }
  }
  function paintTiles(c) {
    var x, y, ch, X, Y, k, up, i;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      ch = ROWS[y][x]; X = x * T; Y = y * T; k = hash(x, y, 7);
      if (ch === '#') {
        up = y > 0 && !solidCh(ROWS[y - 1][x]);
        fr(c, X, Y, T, T, ST[2]);
        if (x === 0 || x === W - 1) {
          fr(c, X, Y, T, T, ST[1]); fr(c, X + (x ? 0 : 13), Y, 3, T, ST[3]); fr(c, X + (x ? 0 : 15), Y, 1, T, ST[5]);
          if (y % 4 === 0) { fr(c, X, Y, T, 3, INK); fr(c, X, Y + 3, T, 1, ST[3]); fr(c, X + 6, Y + 8, 3, 3, ST[4]); }
          continue;
        }
        fr(c, X, Y + 13, T, 3, ST[0]); fr(c, X, Y + 12, T, 1, ST[1]);
        if ((x & 1) === 0) { fr(c, X, Y, 1, T, ST[1]); fr(c, X + 1, Y + 2, 1, 10, ST[3]); }
        fr(c, X + 4, Y + 7, 2, 2, ST[4]); fr(c, X + 4, Y + 9, 2, 1, ST[0]); fr(c, X + 11, Y + 7, 2, 2, ST[4]); fr(c, X + 11, Y + 9, 2, 1, ST[0]);
        if (k < 0.12) { fr(c, X + 7, Y + 5, 1, 6, ST[1]); fr(c, X + 8, Y + 10, 1, 3, ST[1]); }
        if (up) {
          fr(c, X, Y, T, 1, ST[6]); fr(c, X, Y + 1, T, 2, ST[5]); fr(c, X, Y + 3, T, 1, ST[0]);
          if (k > 0.55) fr(c, X + 2 + (k * 9 | 0), Y, 3, 1, BONE);
        }
        if (y + 1 < H && !solidCh(ROWS[y + 1][x])) { fr(c, X, Y + 14, T, 2, INK); if ((x % 5) === 2) { fr(c, X + 6, Y + 16, 2, 5, ST[1]); fr(c, X + 6, Y + 21, 2, 1, ST[4]); } }
        if (x > 0 && !solidCh(ROWS[y][x - 1])) { fr(c, X, Y, 1, T, ST[5]); }
        if (x < W - 1 && !solidCh(ROWS[y][x + 1])) { fr(c, X + 15, Y, 1, T, INK); }
      } else if (ch === 'T' && ROWS[y][x - 1] !== 'T' && (y === 0 || ROWS[y - 1][x] !== 'T')) {
        var tw = 0, th = 0;
        while (ROWS[y][x + tw] === 'T') tw++;
        while (ROWS[y + th][x] === 'T') th++;
        tank(c, X, Y, tw * T, th * T);
      } else if (ch === 'P' && ROWS[y][x - 1] !== 'P' && (y === 0 || ROWS[y - 1][x] !== 'P')) {
        var pw = 0, ph = 0;
        while (ROWS[y][x + pw] === 'P') pw++;
        while (ROWS[y + ph][x] === 'P') ph++;
        fr(c, X, Y, pw * T, ph * T, INK); fr(c, X + 1, Y + 1, pw * T - 2, ph * T - 1, ST[3]); fr(c, X + 2, Y + 1, 3, ph * T - 1, ST[5]); fr(c, X + pw * T - 5, Y + 1, 4, ph * T - 1, ST[1]);
        for (i = 6; i < ph * T - 6; i += 12) { fr(c, X + 6, Y + i, pw * T - 12, 2, ST[1]); fr(c, X + 6, Y + i + 2, pw * T - 12, 1, ST[4]); }
        fr(c, X, Y, pw * T, 4, INK); fr(c, X + 1, Y + 1, pw * T - 2, 2, ST[6]); fr(c, X, Y + ph * T - 3, pw * T, 3, INK); fr(c, X - 2, Y + ph * T - 1, pw * T + 4, 1, '#000000');
      }
    }
    /* hazard lips on the storey floors, round each hatch */
    LIDS.forEach(function (l) {
      var Y2 = py(l.s, 0), n;
      for (n = 0; n < 3; n++) {
        fr(c, (l.c0 - 1) * T + n * 6, Y2 + 4, 3, 5, '#8A6A2A'); fr(c, (l.c1 + 1) * T + n * 6, Y2 + 4, 3, 5, '#8A6A2A');
      }
    });
  }
  /* a coolant tank: a bellied steel drum with hoops, a gauge and a shadow */
  function tank(c, x, y, w, h) {
    var i;
    fr(c, x + 1, y, w - 2, h, INK); fr(c, x, y + 3, w, h - 3, INK);
    fr(c, x + 2, y + 1, w - 4, h - 1, ST[3]); fr(c, x + 1, y + 4, w - 2, h - 5, ST[3]);
    fr(c, x + 4, y + 2, 4, h - 3, ST[5]); fr(c, x + 5, y + 4, 1, h - 7, ST[6]); fr(c, x + w - 9, y + 2, 7, h - 3, ST[2]); fr(c, x + w - 4, y + 4, 2, h - 6, ST[1]);
    fr(c, x + 2, y + 1, w - 4, 2, ST[6]);
    for (i = 9; i < h - 4; i += 16) { fr(c, x, y + i, w, 4, INK); fr(c, x + 1, y + i + 1, w - 2, 2, ST[4]); fr(c, x + 4, y + i + 1, 5, 1, ST[6]); }
    var gx = x + w / 2 - 1, gy = y + h / 2 - 1;   /* a round gauge, needle in the red */
    fr(c, gx - 3, gy - 5, 7, 11, INK); fr(c, gx - 5, gy - 3, 11, 7, INK); fr(c, gx - 4, gy - 4, 9, 9, INK);
    fr(c, gx - 2, gy - 3, 5, 7, ST[6]); fr(c, gx - 3, gy - 2, 7, 5, ST[6]); fr(c, gx, gy, 1, 1, INK); fr(c, gx + 1, gy - 1, 1, 1, RED); fr(c, gx + 2, gy - 2, 1, 1, RED);
    fr(c, x + 3, y + h - 6, 2, 4, '#4A2A1A'); fr(c, x + w - 7, y + 14, 1, 7, '#4A2A1A');
    fr(c, x - 2, y + h - 1, w + 4, 1, '#000000');
  }
  P.painters.unshift(function (c, L) {
    if (!L || L.tileset !== 'x_shaft') return false;
    paintWall(c); paintTiles(c);
    return true;
  });

  var art: any = null;
  /* the shipped chair: paintSpiral is asked to draw each way it faces, and the 72x84 sprite it uses is kept */
  function chairs() {
    var out = [null, null, null], i;
    function grab(n) {
      var g = { canvas: { width: 320, height: 192 }, fillStyle: '', globalAlpha: 1, fillRect: function () {},
        drawImage: function (cv) { if (cv && cv.width === 72 && cv.height === 84) { cv.__neuStatic = true; out[n] = cv; } } };
      if (NEU.exoLook && NEU.exoLook.paintSpiral) NEU.exoLook.paintSpiral(g, { climb: 0, face: n, t: 0 });
    }
    for (i = 0; i < 3; i++) grab(i);
    return out;
  }
  function bakeArt() {
    if (art) return art;
    art = { chair: chairs(), weights: [] };
    WEIGHTS.forEach(function (w, i) {
      var ww = w.w * T, hh = w.h * T;
      art.weights[i] = canvas(ww, hh, function (g, R) {
        var k;
        R(0, 0, ww, hh, INK); R(1, 1, ww - 2, hh - 2, ST[4]); R(1, 1, ww - 2, 2, ST[6]); R(1, hh - 5, ww - 2, 4, ST[2]); R(1, 3, 2, hh - 8, ST[5]); R(ww - 4, 3, 3, hh - 7, ST[3]);
        for (k = 6; k < ww - 8; k += 10) { R(k, hh - 4, 5, 3, '#A07828'); R(k + 2, hh - 6, 5, 2, '#6A5020'); }
        for (k = 4; k < ww - 4; k += 14) { R(k, 4, 3, 3, ST[1]); R(k, 4, 2, 2, ST[6]); }
        if (hh > 16) for (k = 10; k < hh - 8; k += 6) { R(6, k, ww - 12, 3, ST[2]); R(6, k + 3, ww - 12, 1, ST[5]); }
        R(1, 1, ww - 2, 1, BONE);
      });
    });
    art.lamp = canvas(12, 18, function (g, R) {
      R(1, 15, 10, 3, INK); R(2, 15, 8, 2, ST[4]); R(4, 10, 4, 6, INK); R(5, 10, 2, 5, ST[5]);
      R(2, 1, 8, 10, INK); R(3, 2, 6, 8, '#B06018'); R(3, 2, 6, 3, '#F0B040'); R(4, 3, 2, 2, '#FFF0C0'); R(7, 3, 1, 6, '#7A3A10');
      R(2, 4, 8, 1, INK); R(2, 7, 8, 1, INK); R(5, 1, 1, 9, INK); R(3, 0, 6, 1, ST[5]);
    });
    art.broken = canvas(12, 18, function (g, R) {
      R(1, 15, 10, 3, INK); R(2, 15, 8, 2, ST[4]); R(4, 10, 4, 6, INK); R(5, 10, 2, 5, ST[5]);
      R(2, 7, 8, 4, INK); R(3, 8, 6, 2, '#2A2028'); R(2, 4, 1, 4, ST[4]); R(9, 5, 1, 3, ST[4]); R(4, 6, 1, 2, ST[6]); R(7, 5, 1, 3, ST[6]);
      R(3, 17, 2, 1, '#F0B040');
    });
    art.heart = canvas(11, 9, function (g, R) {
      var rows = ['.xx...xx.', 'xxxx.xxxx', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'], y, x;
      for (y = 0; y < 8; y++) for (x = 0; x < 9; x++) if (rows[y][x] === 'x') R(x + 1, y + 1, 1, 1, y < 3 && x < 4 ? '#F06070' : RED);
    });
    return art;
  }

  function chainTo(c, x, y0, y1, cx, cy) {
    var y;
    for (y = y0; y < y1; y += 8) {
      if (y - cy < -8 || y - cy > 368) continue;
      fr(c, x - cx - 1, y - cy, 3, 6, INK); fr(c, x - cx, y - cy + 1, 1, 4, ((y / 8) | 0) & 1 ? ST[5] : ST[6]);
    }
  }
  function cone(c, cx, cy, e, ang, half, max, boxes, col, a, ends) {
    var i, n = Math.max(6, Math.ceil(half * 120)), q, d, x, y;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.moveTo(e.x - cx, e.y - cy);
    var pts = [];
    for (i = 0; i <= n; i++) {
      q = ang - half + 2 * half * i / n; d = cast(e.x, e.y, q, max, boxes);
      x = Math.round(e.x + Math.cos(q) * d - cx); y = Math.round(e.y + Math.sin(q) * d - cy);
      c.lineTo(x, y); pts.push(x, y, d);
    }
    c.closePath(); c.fill();
    if (ends) {   /* the steel it touches lights up: a bright lip where each ray stops */
      c.globalAlpha = 0.55;
      for (i = 0; i < pts.length; i += 3) if (pts[i + 2] < max) c.fillRect(pts[i] - 2, pts[i + 1] - 2, 4, 4);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  function draw(c, cx, cy) {
    var a = bakeArt(), t = reduced() ? 0 : G.t, i, w, p, e = eye(), boxes = rects(), X, Y, k, L = P.level0();
    /* lifts down: a cage door at every landing */
    for (i = 0; i <= G.s; i++) {
      X = px(liftCol(i)) - cx; Y = py(i, 0) - cy;
      if (Y < -10 || Y > 400) continue;
      fr(c, X - 11, Y - 34, 22, 34, INK); fr(c, X - 10, Y - 33, 20, 33, ST[3]); fr(c, X - 10, Y - 33, 20, 2, ST[6]); fr(c, X - 8, Y - 29, 16, 29, '#0E0A16');
      for (k = -6; k <= 6; k += 4) { fr(c, X + k, Y - 29, 1, 29, ST[5]); fr(c, X + k + 1, Y - 29, 1, 29, ST[1]); }
      fr(c, X - 8, Y - 18, 16, 2, ST[5]); fr(c, X - 4, Y - 40, 8, 6, INK); fr(c, X - 2, Y - 39, 4, 3, VIO); P.glow(c, X, Y - 37, 10, VIO, 0.25);
    }
    for (i = 0; i < LIDS.length; i++) {
      if (!G.lids[i]) continue;
      w = LIDS[i]; Y = py(w.s, 0) - cy;
      for (k = w.c0; k <= w.c1; k++) { X = k * T - cx; fr(c, X, Y, 16, 9, INK); fr(c, X, Y, 16, 2, ST[6]); fr(c, X + 2, Y + 3, 12, 2, ST[4]); fr(c, X + 2, Y + 6, 12, 2, ST[3]); }
    }
    /* counterweights and their chains */
    for (i = 0; i < WEIGHTS.length; i++) {
      w = WEIGHTS[i];
      if (Math.abs(w.s - G.s) > 1) continue;
      X = Math.round(G.wx[i]); Y = Math.round(G.wy[i]);
      chainTo(c, X + 6, py(w.s, 19), Y, cx, cy); chainTo(c, X + w.w * T - 7, py(w.s, 19), Y, cx, cy);
      c.drawImage(a.weights[i], X - cx, Y - cy);
      fr(c, X - cx + 3, Y - cy + w.h * T, w.w * T - 6, 2, INK);
    }
    /* the gantry that runs out when the breaker drops */
    if (G.dark) {
      var n = Math.min(38, Math.floor(G.darkT * 30));
      for (i = 1; i <= n; i++) {
        X = i * T - cx; Y = py(3, DOOR.h) - cy;
        fr(c, X, Y, 16, 7, INK); fr(c, X, Y + 1, 16, 2, ST[6]); fr(c, X, Y + 3, 16, 3, ST[3]); fr(c, X + 3, Y + 4, 10, 1, ST[1]);
        if (i % 3 === 0) { fr(c, X + 7, Y - 14, 2, 14, ST[4]); fr(c, X - 40, Y - 14, 48, 1, ST[5]); }
      }
      X = px(DOOR.col) - cx; Y = py(3, DOOR.h) - cy;
      fr(c, X - 10, Y - 34, 22, 34, INK); fr(c, X - 9, Y - 33, 20, 33, ST[4]); fr(c, X - 6, Y - 30, 14, 30, '#1A1028'); fr(c, X - 4, Y - 28, 10, 28, '#3A2A58'); fr(c, X - 2, Y - 24, 6, 24, VIO);
    }
    /* the breaker */
    if (G.s === 3 || G.dark) {
      X = px(BREAKER.col) - cx; Y = py(3, BREAKER.h) - cy;
      fr(c, X - 8, Y - 28, 16, 24, INK); fr(c, X - 7, Y - 27, 14, 22, ST[3]); fr(c, X - 7, Y - 27, 14, 2, ST[6]); fr(c, X - 4, Y - 22, 8, 12, INK);
      fr(c, X - 2, G.dark ? Y - 14 : Y - 25, 4, 8, RED); fr(c, X - 3, G.dark ? Y - 8 : Y - 27, 6, 3, BONE);
      fr(c, X - 5, Y - 8, 10, 2, '#A07828'); fr(c, X - 1, Y - 4, 2, 4, ST[2]);
      fr(c, X - 3, Y - 33, 6, 5, INK); fr(c, X - 2, Y - 32, 4, 3, G.dark ? ST[3] : '#F06070');
      if (!G.dark) P.glow(c, X, Y - 30, 20 + (((t * 2) | 0) & 1) * 3, RED, 0.3);
    }
    /* the console in the chair's blind spot */
    if (G.s === 1) {
      X = px(SECRET.col) - cx; Y = py(1, SECRET.h) - cy;
      fr(c, X - 9, Y - 13, 18, 13, INK); fr(c, X - 8, Y - 12, 16, 11, ST[3]); fr(c, X - 8, Y - 12, 16, 2, ST[5]); fr(c, X - 6, Y - 9, 8, 5, '#142430');
      if (((t * 1.2) | 0) & 1) fr(c, X + 4, Y - 8, 2, 2, AMB);
    }
    /* the gaze */
    if (!G.dark && G.grace < 1) {
      var lit = G.lit || G.mode !== 'gaze', fade = 1 - Math.max(0, G.grace), hf = Math.max(0.02, G.half);
      var col = lit ? '#E8F4FF' : '#7FB4E8';
      cone(c, cx, cy, e, G.ang, hf, 560, boxes, col, (lit ? 0.15 : 0.13) * fade, true);
      cone(c, cx, cy, e, G.ang, hf * 0.62, 560, boxes, col, (lit ? 0.14 : 0.1) * fade, false);
      cone(c, cx, cy, e, G.ang, hf * 0.25, 560, boxes, '#FFFFFF', (lit ? 0.22 : 0.07) * fade, false);
    }
    chair(c, cx, cy, a, t, e);
    /* lamps */
    for (i = 0; i < LAMPS.length; i++) {
      if (Math.abs(LAMPS[i].s - G.s) > 0) continue;
      p = lampPos(i); X = Math.round(p.x - cx); Y = Math.round(p.y - cy);
      if (!G.broken[i]) {
        P.glow(c, X, Y - 2, 26 + (((t * 2) | 0) & 1) * 2, '#F0A040', 0.16);
        c.drawImage(a.lamp, X - 6, Y - 9);
      } else {
        c.drawImage(a.broken, X - 6, Y - 9);
        if (G.lure === i) for (k = 0; k < 4; k++) { var q = (t * 3 + k * 0.37) % 1; fr(c, Math.round(X + Math.sin(k * 7 + q) * 12 * q), Math.round(Y - q * 16 + q * q * 20), 2, 2, k & 1 ? '#FFF0C0' : '#F0A040'); }
      }
    }
  }
  function chair(c, cx, cy, a, t, e) {
    var bob = Math.round(Math.sin(t * 1.6) * 2), X = e.x - cx, Y = Math.round(G.chairY) - cy + bob, i, look, spr, k;
    if (Y < -90 || Y > 460) return;
    look = G.dark ? 1 : Math.cos(G.ang) < -0.4 ? 0 : Math.cos(G.ang) > 0.4 ? 2 : 1;
    chainTo(c, e.x - 22, py(G.s, 20) , Math.round(G.chairY) - 12 + bob, cx, cy);
    chainTo(c, e.x + 21, py(G.s, 20), Math.round(G.chairY) - 12 + bob, cx, cy);
    /* the turning rings: the far half behind, the near half in front */
    function ring(front) {
      for (i = 0; i < 28; i++) {
        k = i / 28 * TAU + t * (G.dark ? 0 : 0.7);
        if ((Math.sin(k) > 0) !== front) continue;
        var rx = Math.round(X + Math.cos(k) * 48), ry = Math.round(Y + 46 + Math.sin(k) * 9);
        fr(c, rx - 3, ry - 2, 6, 4, INK); fr(c, rx - 2, ry - 1, 4, 2, i % 7 === 0 ? (G.dark ? ST[4] : '#8AD0E8') : ST[front ? 5 : 3]);
      }
    }
    ring(false);
    spr = a.chair[look] || a.chair[1];
    if (spr) { c.globalAlpha = G.dark ? Math.max(0.34, 1 - G.darkT) : 1; c.drawImage(spr, X - 36, Y - 19); c.globalAlpha = 1; }
    ring(true);
    if (G.dark) {
      if (G.passed) { fr(c, X - 4, Y - 1, 10, 2, '#E04A3A'); P.glow(c, X + 1, Y, 12, '#E04A3A', 0.3); }   /* its eye opens on the way past */
    } else {
      var hot = G.lit || G.mode === 'aim' || G.mode === 'fire';
      P.glow(c, X + (look - 1) * 4, Y, hot ? 18 : 10, hot ? '#FFFFFF' : '#7FB4E8', hot ? 0.35 : 0.2);
      if (G.lure != null) { fr(c, X - 3, Y - 40, 6, 13, INK); fr(c, X - 2, Y - 39, 4, 7, AMB); fr(c, X - 2, Y - 30, 4, 3, AMB); }
    }
    fr(c, X - 18, Y + 62, 9, 2, '#20C8D0'); fr(c, X + 9, Y + 62, 9, 2, '#20C8D0');
  }

  function beamLine(c, cx, cy, e, aim, w, col, alpha, dash, phase) {
    var dx = aim.x - e.x, dy = aim.y - e.y, l = Math.sqrt(dx * dx + dy * dy) || 1, d, x, y;
    dx /= l; dy /= l;
    c.globalAlpha = alpha;
    for (d = 14 + phase; d < aim.len; d += dash || 3) {
      x = Math.round(e.x + dx * d - cx); y = Math.round(e.y + dy * d - cy);
      fr(c, x - (w >> 1), y - (w >> 1), w, w, col);
    }
    c.globalAlpha = 1;
  }
  function overlay(c, cx, cy) {
    var h = P.hero(), e = eye(), X = Math.round(h.x - cx), Y = Math.round(h.y - cy), k, n, open;
    if (G.mode === 'aim') {
      /* the harmless shape first: a thin broken line and crosshair ticks where you stood */
      beamLine(c, cx, cy, e, G.aim, 2, '#E8F4FF', 0.85, 9, reduced() ? 0 : (G.t * 40) % 9);
      k = Math.round(6 + G.mt / WARN * 10); var ax = Math.round(G.aim.x - cx), ay = Math.round(G.aim.y - cy);
      fr(c, ax - k - 5, ay - 1, 6, 2, BONE); fr(c, ax + k, ay - 1, 6, 2, BONE); fr(c, ax - 1, ay - k - 5, 2, 6, BONE); fr(c, ax - 1, ay + k, 2, 6, BONE);
    } else if (G.mode === 'fire') {
      beamLine(c, cx, cy, e, G.aim, 9, '#7FB4E8', 0.55, 3, 0);
      beamLine(c, cx, cy, e, G.aim, 5, '#FFFFFF', 1, 2, 0);
      P.glow(c, G.aim.x - cx, G.aim.y - cy, 22, '#FFFFFF', 0.4);
    }
    if (h.dead > 0) return;
    if (G.meter > 0.02 || G.mode === 'aim') {
      /* an eye over your head, opening: shape, not colour */
      n = G.mode === 'aim' ? 1 : G.meter; open = Math.max(1, Math.round(n * 5));
      Y -= 52;
      for (k = -7; k <= 7; k++) {
        var hh = Math.round(open * (1 - (k * k) / 56));
        fr(c, X + k, Y - hh - 1, 1, hh * 2 + 3, INK); fr(c, X + k, Y - hh, 1, hh * 2 + 1, BONE);
      }
      fr(c, X - 2, Y - Math.min(2, open), 4, Math.min(2, open) * 2 + 1, G.mode === 'aim' ? RED : INK);
    }
  }
  function prompt(c, x, y, text) {
    var w = text.length * 8 + 8;
    fr(c, Math.round(x - w / 2), y - 9, w, 18, INK);
    c.fillStyle = BONE; c.font = '16' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, Math.round(x), y);
  }
  function hud(c, cx, cy) {
    var h = P.hero(), a = bakeArt(), i, lines, al, L = P.level0(), p;
    for (i = 0; i < L.hp; i++) { c.globalAlpha = i < h.hp ? 1 : 0.22; c.drawImage(a.heart, 12 + i * 15, 12); }
    c.globalAlpha = 1;
    for (i = 0; i < 4; i++) { fr(c, 618, 44 - i * 10, 10, 7, INK); fr(c, 619, 45 - i * 10, 8, 5, i < G.s || G.dark ? VIO : i === G.s ? BONE : ST[3]); }
    lines = G.cap === -1 ? ['* you walk past its face.', '* it lets you.'] : G.cap === -2 ? ['* click.'] : CAPTION[G.cap];
    al = G.capT < 4 ? 1 : Math.max(0, 1 - (G.capT - 4) * 2);
    /* one line on the bottom edge: the pixel pass leaves that strip alone, anywhere else it chews 16px letters */
    var V = P.view(), mx = Math.round(V.w / 2), by = V.h - 9, said = lines && al > 0 ? lines.join(' ').replace(/ \* /g, ' ') : '';
    if (said) {
      c.globalAlpha = al;
      c.font = '16' + FONT; c.textAlign = 'left'; c.textBaseline = 'middle';
      var full = Math.ceil(c.measureText(said).width);
      fr(c, mx - (full >> 1) - 8, by - 9, full + 16, 18, INK);
      c.fillStyle = BONE; c.fillText(said.slice(0, Math.floor(G.capT * 34)), mx - (full >> 1), by);
      c.globalAlpha = 1;
    } else if (G.s === 0 && G.hintT < 12) prompt(c, mx, by, label('a') + '/' + label('d') + ' move   space jump   ' + label('shift') + ' climb');
    if (h.dead > 0) return;
    /* a key over the thing in reach */
    var z = label('z');
    for (i = 0; i < LAMPS.length; i++) {
      if (G.broken[i] || LAMPS[i].s !== G.s) continue;
      p = lampPos(i);
      if (Math.abs(p.x - h.x) < 46 && Math.abs(p.y - (h.y - 11)) < 34) prompt(c, p.x - cx, Math.round(p.y - cy - 22), z);
    }
    if (G.s === 3 && !G.dark && Math.abs(px(BREAKER.col) - h.x) < 46 && Math.abs(py(3, BREAKER.h) - h.y) < 30) prompt(c, px(BREAKER.col) - cx, py(3, BREAKER.h) - cy - 58, z);
    if (G.s === 1 && Math.abs(px(SECRET.col) - h.x) < 36 && Math.abs(py(1, SECRET.h) - h.y) < 20) prompt(c, px(SECRET.col) - cx, py(1, SECRET.h) - cy - 26, z);
    if (Math.abs(px(liftCol(G.s)) - h.x) < 22 && Math.abs(py(G.s, 0) - h.y) < 4) prompt(c, px(liftCol(G.s)) - cx, py(G.s, 0) - cy - 46, z + ' down');
  }

  function onOpen() {
    var i;
    G = newState();
    for (i = 0; i < WEIGHTS.length; i++) G.wx[i] = null;
    moveWeights(false);
  }

  /* ── define ────────────────────────────────────────────────────── */
  P._kinds.xshaft = { draw: function () {} };
  (function () {
    var ents = [], i, x, y, w, l;
    for (i = 0; i < WEIGHTS.length; i++) {
      w = WEIGHTS[i];
      for (y = 0; y < w.h; y++) for (x = 0; x < w.w; x++) ents.push({ t: 'xshaft', x: w.c0 + x, y: floorRow(w.s) - w.h0 + y, ox: x, oy: y, wi: i, solid: true });
    }
    for (i = 0; i < LIDS.length; i++) {
      l = LIDS[i];
      for (x = l.c0; x <= l.c1; x++) ents.push({ t: 'xshaft', x: x, y: floorRow(l.s), lid: i, solid: true });
    }
    for (x = 1; x <= 38; x++) ents.push({ t: 'xshaft', x: x, y: floorRow(3) - DOOR.h, gan: x / 30, solid: true });
    var def = P.level(ID, {
      tiles: ROWS.join('\n'), solid: 'TP', spawn: SPAWN[0], entities: ents, tileset: 'x_shaft', cameraMode: 'static', hp: 3, quickRespawn: true,
      onOpen: onOpen, tick: tick, swing: swing, onRespawn: onRespawn, draw: draw, hud: hud,
      slow: function () { return NEU.juice && NEU.juice.frozen && NEU.juice.frozen() ? 0 : 1; },
      lights: function () {}
    });
    /* weights, lids and the gantry start where the state says, not where the list put them */
    for (i = 0; i < def.entities.length; i++) if (def.entities[i].lid != null || def.entities[i].gan != null) def.entities[i].dead = true;
  })();
  ['backdrop', 'live', 'foreground', 'hud'].forEach(function (hook) {
    var prev = P[hook];
    P[hook] = function (c, a1, a2, a3) {
      var mine = P.levelId() === ID;
      if (!mine) return prev && prev.apply(this, arguments);
      if (hook === 'foreground') overlay(c, a1, a2);
    };
  });
  /* a null backdrop lets plat fill its own black: keep it null unless someone else had one */
  if (P.backdrop) { var hadBackdrop = P.backdrop; P.backdrop = hadBackdrop; }

  function openClimb() {
    if (P.running() && P.levelId() === ID) return;
    P.open(ID);
  }
  if (NEU.house) NEU.house.open = openClimb;

  /* ── proof: a bot climbs all four storeys on the real kernel ───── */
  function proof() {
    var was = silent, wasOpen = P.running() && P.levelId() === ID;
    silent = true;
    var res = runBot();
    if (res.ok) {
      var at = secretBot();
      if (!at) res = { ok: false, note: 'the console behind the chair cannot be reached' };
      else res.note += '; console behind the chair reached';
    }
    silent = was;
    if (wasOpen) { P.close(); openClimb(); } else P.close();
    return res;
  }
  function secretBot() {
    var i, k = 0, air = false, n = 0, goal = [14.8, 19.5], h;
    P.open(ID); NEU.remakes.shaft.warp(1, 9.5, 15);
    for (i = 0; i < 600 && n < goal.length; i++) {
      h = P.hero();
      var inp: any = {}, dx = goal[n] * T - h.x;
      if (dx > 3) inp.right = true; else if (dx < -3) inp.left = true;
      if (k < 16) inp.jump = true;
      k++;
      if (!h.onGround) air = true;
      if (air && h.onGround && k > 6) { n++; k = 0; air = false; }
      P.step(1 / 60, inp);
    }
    h = P.hero();
    return Math.abs(h.x - px(SECRET.col)) < 60 && Math.abs(h.y - py(1, SECRET.h)) < 2;
  }
  function runBot() {
    var dt = 1 / 60, frames = 0, script, i = 0, s = 0, k = 0, h, inp: any, c: any, deaths = 0, wasDead = false, per = [], airborne = false, trace: string[] = [], last = -1;
    function to(col, run?) { return { to: col }; }
    function hop(col) { return { hop: col }; }
    function wait(fn) { return { wait: fn }; }
    function hit(face) { return { hit: face }; }
    function docked(n, end) { return function () { var w = WEIGHTS[n], cyc = 2 * (w.go + w.rest), p = (G.t + w.ph) % cyc; return end ? p > w.rest + w.go && p < w.rest + w.go + 0.4 : p < 0.5 || (p > cyc - 0.05); }; }
    script = [
      [to(4.6), hop(6.8), to(8.5), to(10.3), hop(12.6), to(15), to(25), hop(27.6), to(30.5), hop(34), to(33.3), hop(28), to(29.2), hop(34.5), to(33.3), hop(28), to(29.2), hop(34.5), to(33.3), hop(28), to(29.2), hop(33.8)],
      [to(30.6), hop(24), to(20), to(8), wait(docked(1, false)), hop(3), wait(docked(1, true)), to(4.4), hop(8.8), to(8.3), hop(5.5), hop(9.5)],
      [to(3.4), hit(-1), to(14), to(30.2), hop(33.2), to(32.6), hop(28), to(29.2), hop(31.6), hop(35), wait(docked(2, false)), hop(36.5), to(35.4), hit(-1), to(35.4), hop(31), to(31.8), hop(35.4), hop(30)],
      [to(37), hit(1), to(24), to(15), to(7.6), hop(4), to(5.2), hop(9), to(8.4), hop(4), to(5.2), hop(9.4), to(8.4), hop(4), to(3.2), hit(-1),
        wait(function () { return G.darkT > 1.5; }), to(5.4), to(7), to(21), to(38)]
    ];
    P.open(ID);
    var from = 0, waitN = 0;
    while (frames < 60 * 240) {
      h = P.hero();
      if (G.done) return { ok: true, note: 'bot climbed 4 storeys in ' + (frames / 60).toFixed(1) + ' s sim, ' + G.shots + ' shots fired at it, ' + deaths + ' deaths; warn ' + Math.round(WARN * 60) + ' frames (>=24); steps per storey ' + per.join('/'), seconds: Math.round(frames / 60), deaths: deaths };
      if (G.s !== s && h.dead <= 0) { per.push(Math.round((frames - from) / 60) + 's'); from = frames; s = G.s; i = 0; k = 0; airborne = false; }
      if (h.dead > 0 && !wasDead) { deaths++; i = 0; k = 0; airborne = false; if (deaths > 12) return { ok: false, note: 'bot died ' + deaths + ' times on storey ' + (s + 1) + ' step ' + i + ' | ' + trace.slice(-40).join(' ') }; }
      wasDead = h.dead > 0;
      if (i !== last) { trace.push((s + 1) + '.' + i + '@' + (h.x / T).toFixed(1) + ',' + ((py(s, 0) - h.y) / T).toFixed(1) + (h.dead > 0 ? 'x' : '') + 'hp' + h.hp); last = i; }
      inp = {};
      c = script[s][i];
      if (c && h.dead <= 0) {
        var target = c.to != null ? c.to : c.hop, dx = target != null ? px(target) - 8 + 0.0 - h.x + 0 : 0;
        dx = target != null ? target * T - h.x : 0;
        if (c.wait) { if (c.wait()) { i++; k = 0; } }
        else if (c.hit != null) {
          h.face = c.hit; if (k === 0) inp.melee = true;
          if (++k > 20) { i++; k = 0; }
        } else {
          if (dx > 3) inp.right = true; else if (dx < -3) inp.left = true;
          if (c.hop != null) {
            if (k < 16) inp.jump = true;
            if (k === 0 && !h.onGround) { inp = {}; k = -1; }
            k++;
            if (!h.onGround) airborne = true;
            if (airborne && h.onGround && k > 6) { i++; k = 0; airborne = false; }
            else if (!airborne && k > 30) k = 0;
          } else if (Math.abs(dx) <= 5 && h.onGround) { i++; k = 0; }
          else if (h.onGround && Math.abs(h.vx) < 1 && ++waitN > 20) { inp.jump = true; if (waitN > 34) waitN = 0; }
        }
      }
      P.step(dt, inp); frames++;
    }
    h = P.hero();
    return { ok: false, note: 'timeout on storey ' + (s + 1) + ' step ' + i + ' of ' + script[s].length + ' at col ' + (h.x / T).toFixed(1) + ' h ' + ((py(s, 0) - h.y) / T).toFixed(1) + ', deaths ' + deaths + ' | ' + trace.slice(-40).join(' ') };
  }

  NEU.remakes.shaft = {
    title: 'do not let it see you',
    start: function () {
      if (NEU.save) { NEU.save.flag('x0_seen', 1); NEU.save.flag('x_spiral_seen', 1); }
      if (P.running()) P.close();
      if (NEU.engine && NEU.engine.enter) NEU.engine.enter('x1_spiral', 'south');
      openClimb();
    },
    proof: proof,
    state: function () {
      var h = P.hero();
      if (!G) return null;
      return { storey: G.s + 1, col: +(h.x / T).toFixed(1), height: +((py(G.s, 0) - h.y) / T).toFixed(1), hp: h.hp, gaze: G.mode, lit: G.lit, meter: +G.meter.toFixed(2), shots: G.shots, deaths: G.deaths, lure: G.lure, dark: G.dark, done: G.done, running: P.running() };
    },
    /* for looking at a storey without climbing to it */
    warp: function (s, col?, hgt?) {
      var h, L, i;
      if (typeof s === 'string') { var q = s.split(':'); s = +q[0]; col = +q[1]; hgt = +q[2]; }
      openClimb(); L = P.level0(); h = P.hero();
      for (i = 0; i < LIDS.length; i++) if (LIDS[i].s <= s) G.lids[i] = true;
      arrive(s); G.chairY = py(s, 10); G.view = s;
      h.x = col != null ? col * T : px(SPAWN[s].x); h.y = py(s, hgt || 0); h.vx = h.vy = 0;
      frame(0);
      return true;
    }
  };
})();
