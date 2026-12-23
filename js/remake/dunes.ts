/* dunes.ts — "the sand carries you". s0_sand as five basins of smooth sand that slides you until
   something stops you: one slide, a route of three, a stone that becomes your stop, a choice with a
   half-buried secret, and one long ride down into the village lights. R takes a basin again.

   REPLACES: js/act4/rooms-s.ts "s0 the sand" (sandTiles, trees, LANDMARKS, room('s0_sand'), ~lines 55-68 and 572-615).
   Same room id, same three exits and spawn names, same flag s0_seen, same savanna painter underneath.
   New flags: s0_bar (thorn bar lifted), s0_bell (the secret, +40 coins).

   ENGINE CHANGES IF ACCEPTED (all wrapped from here, all inert outside s0_sand):
   - engineLook.weatherStep: used as the room's per-step hook (a room `update(dt)` hook would replace it)
   - engineLook.drawPlayerPixi: lean while sliding (a `room.pose` hook)
   - juice.overlay: the village horizon during the ride (a `room.overlay` hook)
   - R is taken in the capture phase so it resets one basin without the reset speech (a `room.onKey('r')` hook) */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, KK = NEU.engineKinds, LK = NEU.engineLook;
  if (!E || !KK || !LK) return;

  var T = 16, ID = 's0_sand', MX = 6, MY = 4;
  var SLIDE = 215, RIDE = 205;

  /* ── the map ───────────────────────────────────────────────────────
     ':' smooth sand, '.' rock, '#' cliff. On sand: T dead tree, Q boulder, G grave, B ribs,
     S broken post, o push stone. Bowls are 16 x 11 and start at row 8. */
  var BOWL = [
    [ /* 1: one slide, one stop */
      '::::::::::::::::', '::::::::::::::::', ':::::::::::::G::', '::::::::::::::::', '::::::::Q:::::::', ':::::::::::::::.',
      ':::::::::::::::.', '..:::::::T::::::', '..::::::::::::::', '..:::Q::::::::::', '..::::::::::B:::'],
    [ /* 2: three stops, one wrong but harmless */
      '::::::::::::::::', '::::::::::::::::', ':::::::::G::::::', '::::::::::::::::', ':::::::::S::::::', '..::Q:::::::::::',
      '..T::::::::::::.', '::::B::::::::::.', '::::::::::::::::', '::::::::::::::::', ':::::::Q::::::::'],
    [ /* 3: the stone that becomes your stop */
      ':::::Q::::::::::', '::::::::::::::::', '::::::::::::::::', ':::G::::T:::::::', ':::::Q:::::::G::', ':::::::o::::::::',
      '..::::::Q::::::.', '..:::::::B:::::.', '::::::::::::::::', '::::::::::::::::', ':::::::::QQ:::::'],
    [ /* 4: the road, or the harder line north */
      '::::::::::::::G:', ':::::::::T::::::', ':::Q::::::::::::', '::::::::::::::::', ':::::S::::::::::', ':::::::::::::::.',
      '..::::::G::::::.', '..::::Q::o::::::', ':::::::::::::B::', ':::Q::::::::::::', '::::T::::Q::::::']
  ];
  var W = 94, H = 24, BX = [1, 18, 35, 52, 69], BY = 8;
  /* the last dune: a chute through the cliff, in tile coordinates */
  var CHUTE = [[70.6, 13.5], [73.5, 12], [76.5, 9.8], [79.5, 10.6], [82, 15.6], [84.5, 16.4], [86.5, 13], [88.5, 12.6], [90.4, 15.5]];

  function spline(pts) {
    var out = [], i, j, p0, p1, p2, p3, t, a;
    for (i = 0; i < pts.length - 1; i++) {
      p0 = pts[i - 1] || pts[i]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[i + 2] || pts[i + 1];
      for (j = 0; j < 8; j++) {
        t = j / 8; a = [0, 1].map(function (k) {
          return 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
        });
        out.push(a);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  var PATH = spline(CHUTE).map(function (p) { return [p[0] * T, p[1] * T + 4]; });
  var PLEN = [0];
  (function () { for (var i = 1; i < PATH.length; i++) PLEN[i] = PLEN[i - 1] + Math.hypot(PATH[i][0] - PATH[i - 1][0], PATH[i][1] - PATH[i - 1][1]); })();
  var TOTAL = PLEN[PLEN.length - 1];
  function pathAt(s) {
    var i = 1;
    while (i < PATH.length - 1 && PLEN[i] < s) i++;
    var a = PATH[i - 1], b = PATH[i], l = PLEN[i] - PLEN[i - 1] || 1, f = Math.max(0, Math.min(1, (s - PLEN[i - 1]) / l));
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l };
  }

  var MAP = (function () {
    var g = [], x, y, i;
    for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
    function fill(x0, y0, x1, y1, c) { for (var j = y0; j <= y1; j++) for (var k = x0; k <= x1; k++) g[j][k] = c; }
    for (i = 0; i < 4; i++) for (y = 0; y < 11; y++) for (x = 0; x < 16; x++) g[BY + y][BX[i] + x] = BOWL[i][y][x];
    /* gaps between basins: the left basin's ledge is the right one's doorstep */
    fill(17, 13, 17, 14, '.'); fill(34, 14, 34, 15, '.'); fill(51, 14, 51, 15, '.'); fill(68, 13, 68, 14, '.');
    /* the half-buried place, north of basin four */
    fill(55, 2, 66, 6, '.'); fill(64, 7, 64, 7, '.'); fill(56, 1, 61, 1, '.');
    /* the last dune */
    fill(69, 13, 70, 14, '.');
    var line = spline(CHUTE);
    for (y = 7; y < 19; y++) for (x = 70; x < 90; x++) {
      if (g[y][x] !== '#') continue;
      for (i = 0; i < line.length; i++) if (Math.hypot(x + 0.5 - line[i][0], y + 0.5 - line[i][1]) < 1.75) { g[y][x] = ':'; break; }
    }
    fill(89, 12, 92, 18, '.');
    /* the low path home, opened from the village end */
    fill(1, 19, 2, 19, '.'); fill(1, 20, 92, 21, '.'); fill(90, 19, 91, 19, '.');
    return g.map(function (r) { return r.join(''); });
  })();
  function ch(x, y) { return y < 0 || y >= H || x < 0 || x >= W ? '#' : MAP[y][x]; }
  function sand(x, y) { var c = ch(x, y); return c !== '#' && c !== '.'; }
  var PROP: any = { T: 1, Q: 1, G: 1, B: 1, S: 1 };
  var STONES = [], PROPS = [];
  (function () {
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      if (MAP[y][x] === 'o') STONES.push([x, y]);
      else if (PROP[MAP[y][x]]) PROPS.push([x, y, MAP[y][x]]);
    }
  })();
  var DECOR_SOLID = [[56, 3], [57, 3], [58, 3], [59, 3], [60, 3], [63, 4], [89, 12], [92, 18]];
  var BELL = [61, 4];
  var BAR = [[90, 19], [91, 19]];

  /* cliff, standing thing, stone or shut bar */
  function solid(x, y, stones, barOpen) {
    var c = ch(x, y), i;
    if (c === '#' || PROP[c]) return true;
    for (i = 0; i < DECOR_SOLID.length; i++) if (DECOR_SOLID[i][0] === x && DECOR_SOLID[i][1] === y) return true;
    if (x === BELL[0] && y === BELL[1]) return true;
    for (i = 0; i < stones.length; i++) if (stones[i][0] === x && stones[i][1] === y) return true;
    return !barOpen && y === 19 && (x === 90 || x === 91);
  }
  /* THE rule, used by play and proof: from a cell on sand, carry on until the sand ends or something is in the way */
  function carry(x, y, dx, dy, stones, barOpen) {
    while (sand(x, y) && !solid(x + dx, y + dy, stones, barOpen)) { x += dx; y += dy; }
    return [x, y];
  }
  function inChute(x, y) { return x >= 70 && x < 89 && y >= 7 && y < 19 && sand(x, y); }
  function basinOf(x) { return x < 18 ? 0 : x < 35 ? 1 : x < 52 ? 2 : x < 69 ? 3 : 4; }

  /* ── live state ─────────────────────────────────────────────────── */
  var st = { mode: 'walk', dx: 0, dy: 0, tx: 0, ty: 0, v: 0, s: 0, off: 0, last: null as any, rest: null as any, cell: null as any, t: 0, stuck: 0, step: 0, vista: 0, open: 1, clock: 0, lamps: 0, slides: 0, from: null as any, told: false };
  var stones: any[] = [], marks: any[] = [], grit: any[] = [], mi = 0, gi = 0, i0;
  for (i0 = 0; i0 < 260; i0++) marks.push({ x: 0, y: 0, k: 0, age: 1e9, dx: 0, dy: 0 });
  for (i0 = 0; i0 < 90; i0++) grit.push({ x: 0, y: 0, vx: 0, vy: 0, age: 1e9, z: 0, vz: 0 });
  var held: any = {};

  function still() { return !!(LK.reduced || (NEU.motion && NEU.motion.reduced && NEU.motion.reduced())); }
  function here() { return E.running && E.room === ID; }
  function modal() { return !!(NEU.activeMinigame || (NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_) || (NEU.tboxOpen && NEU.tboxOpen())); }
  function sfx(n) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); }
  function juice(tier) { if (NEU.juice) NEU.juice.hit(tier); }
  function barOpen() { return !!E.api.flagged('s0_bar'); }
  function cellOf(p) { return [Math.floor(p.x / T), Math.floor((p.y - 1) / T)]; }
  function stonePos() { return stones.map(function (e) { return [e.x, e.y]; }); }

  function mark(x, y, k, dx, dy) { var m = marks[mi++ % marks.length]; m.x = x; m.y = y; m.k = k; m.age = 0; m.dx = dx || 0; m.dy = dy || 0; }
  function spray(x, y, vx, vy, n) {
    if (still()) return;
    for (var i = 0; i < n; i++) {
      var p = grit[gi++ % grit.length];
      p.x = x + Math.random() * 8 - 4; p.y = y + Math.random() * 4 - 2; p.z = 1; p.vz = 20 + Math.random() * 35;
      p.vx = vx + Math.random() * 40 - 20; p.vy = vy + Math.random() * 24 - 12; p.age = 0;
    }
  }
  function puff(x, y, n) {
    var p = E.api.playerAt(), s = E.api.playerScreen();
    if (NEU.juice && NEU.juice.burst && !still()) NEU.juice.burst(Math.round(s.x + (x - p.x) * E.SCALE), Math.round(s.y + (y - p.y) * E.SCALE), n, '#C9B6C4', 120);
  }

  /* R is said once, the first time the sand hands you back or a stone will not go */
  function tellR() {
    if (st.told) return;
    st.told = true;
    var el = document.createElement('div');
    el.id = 'duneNote';
    el.textContent = 'R: take this basin again';
    el.style.cssText = 'position:fixed;left:50%;bottom:40px;transform:translateX(-50%);z-index:77;pointer-events:none;white-space:nowrap;font:18px "Pixelify Sans",monospace;font-variant-ligatures:none;color:#efe6da;background:#0d0a12;border:2px solid #66506c;padding:4px 12px';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 6000);
  }
  function beginSlide(from, d) {
    var end = carry(from[0], from[1], d[0], d[1], stonePos(), barOpen());
    if (end[0] === from[0] && end[1] === from[1]) return false;
    if (st.from && Math.abs(st.from[0] - end[0]) + Math.abs(st.from[1] - end[1]) <= 1) tellR();   /* handed back: the start, or the rock just behind it */
    st.from = from;
    st.mode = 'slide'; st.dx = d[0]; st.dy = d[1]; st.tx = (end[0] + 0.5) * T; st.ty = end[1] * T + 12;
    st.v = 90; st.stuck = 0; st.slides++; st.last = null;
    E.api.cine(true);
    sfx('whoosh');
    spray(E.api.playerAt().x, E.api.playerAt().y, -d[0] * 70, -d[1] * 70, 8);
    return true;
  }
  function endSlide(hit) {
    var p = E.api.playerAt();
    st.mode = 'walk'; E.api.cine(false); held = {};
    st.cell = cellOf(p); st.last = st.rest = p; st.v = 0;   /* rest = here, or the next lean is measured from before the slide */
    juice(hit ? 'small' : 'tick');
    sfx(hit ? 'snap' : 'tick');
    spray(p.x + st.dx * 6, p.y + st.dy * 4, st.dx * 40, st.dy * 30, hit ? 16 : 8);
    if (hit) puff(p.x + st.dx * 7, p.y - 3 + st.dy * 6, 7);
  }
  function beginRide() {
    var p = E.api.playerAt(), i, best = 0, bd = 1e9, d;
    for (i = 0; i < PATH.length; i++) { d = Math.hypot(PATH[i][0] - p.x, PATH[i][1] - p.y); if (d < bd) { bd = d; best = i; } }
    st.mode = 'ride'; st.s = PLEN[best]; st.v = 60; st.off = 0; st.lamps = 0; st.open = 0;
    E.api.cine(true);
    sfx('whoosh');
  }

  function stepSlide(dt) {
    var p = E.api.playerAt();
    var rem = st.dx ? (st.tx - p.x) * st.dx : (st.ty - p.y) * st.dy;
    if (st.last && Math.hypot(p.x - st.last.x, p.y - st.last.y) < 0.2) st.stuck++; else st.stuck = 0;
    st.last = p;
    var cross = st.dx ? st.ty - p.y : st.tx - p.x, side = Math.abs(cross) > 1.6 ? (cross > 0 ? 1 : -1) : 0;
    if (rem < 1.2 || st.stuck > 4) { endSlide(true); return; }
    st.v = Math.min(SLIDE, st.v + 620 * dt);
    E.api.pace(Math.min(st.v, Math.max(45, rem * 16)), 6000);
    E.api.drive(st.dx || side, st.dy || side);
    if ((st.t += dt) > 0.028) {
      st.t = 0;
      mark(p.x, p.y - 3, 1, st.dx, st.dy);
      spray(p.x - st.dx * 5, p.y - st.dy * 3, -st.dx * 45, -st.dy * 45, 1);
    }
  }
  function stepRide(dt) {
    var p = E.api.playerAt(), steer = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    st.v = Math.min(RIDE, st.v + 85 * dt);
    st.off += (steer * 14 - st.off) * Math.min(1, dt * 7);
    st.s = Math.min(TOTAL, st.s + st.v * dt);
    var a = pathAt(st.s + 4), k = Math.min(1, (TOTAL - st.s) / 40);
    var gx = a.x - a.dy * st.off * k, gy = a.y + a.dx * st.off * k;
    var ex = gx - p.x, ey = gy - p.y, len = Math.hypot(ex, ey);
    st.dx = a.dx; st.dy = a.dy;
    st.vista = Math.min(1, st.s / (TOTAL * 0.93));
    if (st.s >= TOTAL - 1 && (len < 5 || st.stuck > 6)) {
      st.mode = 'walk'; E.api.cine(false); held = {}; st.cell = cellOf(p); st.last = st.rest = p;
      juice('medium'); sfx('locked'); spray(p.x + 6, p.y, 60, 0, 30); puff(p.x + 4, p.y - 2, 14);
      return;
    }
    if (st.last && Math.hypot(p.x - st.last.x, p.y - st.last.y) < 0.2) st.stuck++; else st.stuck = 0;
    st.last = p;
    /* drive is eight-way: chase the point on the chute, at the speed that keeps up with it */
    E.api.pace(Math.min(RIDE * 1.3, st.v + Math.max(0, len - 6) * 8), 5000);
    E.api.drive(ex > 1.5 ? 1 : ex < -1.5 ? -1 : 0, ey > 1.5 ? 1 : ey < -1.5 ? -1 : 0);
    var passed = Math.floor(st.s / TOTAL * 8);
    if (passed > st.lamps) { st.lamps = passed; sfx('tick'); juice('tick'); }
    if ((st.t += dt) > 0.024) {
      st.t = 0;
      mark(p.x, p.y - 3, 1, a.dx, a.dy);
      spray(p.x - a.dx * 6, p.y - a.dy * 4, -a.dx * 60 - a.dy * st.off, -a.dy * 60, 2);
    }
  }

  function step(dt) {
    var i, p, c, d, dx, dy;
    st.clock += dt;
    if (st.mode !== 'ride') st.open = Math.min(1, st.open + dt / 1.6);
    for (i = 0; i < marks.length; i++) marks[i].age += dt;
    for (i = 0; i < grit.length; i++) {
      var q = grit[i];
      if (q.age > 0.6) continue;
      q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vz -= 160 * dt; if (q.z < 0) { q.z = 0; q.vz = 0; q.vx *= 0.8; q.vy *= 0.8; }
    }
    for (i = 0; i < stones.length; i++) {
      var e = stones[i], wx = e.x * T, wy = e.y * T, l = Math.hypot(wx - e.vx, wy - e.vy);
      if (l > 0.1) {
        var m = Math.min(l, 190 * dt); e.vx += (wx - e.vx) / l * m; e.vy += (wy - e.vy) / l * m;
        mark(e.vx + 8, e.vy + 12, 1, (wx - e.vx) / l, (wy - e.vy) / l); spray(e.vx + 8, e.vy + 13, 0, 0, 1);
        if (l - m <= 0.1) { juice('medium'); sfx('snap'); puff(wx + 8, wy + 12, 9); }
      }
    }
    if (st.mode !== 'walk') { if (st.mode === 'slide') stepSlide(dt); else stepRide(dt); return; }
    p = E.api.playerAt(); c = cellOf(p);
    var s0 = st.cell, l0 = st.last;
    st.cell = c; st.last = p;
    if (!s0 || !l0 || modal()) { st.rest = p; return; }
    if (Math.abs(p.x - l0.x) > 20 || Math.abs(p.y - l0.y) > 20) { st.rest = p; return; }
    if (c[0] >= 89) st.vista = Math.max(st.vista, barOpen() || st.vista ? st.vista : 0.999);
    else if (c[0] < 86) st.vista = Math.max(0, st.vista - dt * 1.5);
    /* footprints where the ground keeps them */
    if (!sand(c[0], c[1])) {
      st.step += Math.hypot(p.x - l0.x, p.y - l0.y);
      if (st.step > 9) { st.step = 0; mi & 1; mark(p.x + (mi & 1 ? 2 : -3) * (p.x === l0.x ? 1 : 0), p.y - 2 + (mi & 1 ? 2 : -1) * (p.y === l0.y ? 1 : 0), 0, p.x - l0.x, p.y - l0.y); }
      st.rest = p; return;
    }
    if (s0[0] !== c[0] || s0[1] !== c[1]) {
      if (inChute(c[0], c[1])) { beginRide(); return; }
      dx = c[0] - s0[0]; dy = c[1] - s0[1];
      d = dx ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1];
      if (!beginSlide(c, d)) st.rest = p;
      return;
    }
    /* standing on sand: the first lean toward more sand takes you */
    var rp = st.rest || (st.rest = p);
    dx = p.x - rp.x; dy = p.y - rp.y;
    if (Math.abs(dx) < 0.9 && Math.abs(dy) < 0.9) return;
    d = Math.abs(dx) >= Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1];
    if (sand(c[0] + d[0], c[1] + d[1]) && !solid(c[0] + d[0], c[1] + d[1], stonePos(), barOpen())) {
      if (inChute(c[0], c[1])) beginRide(); else beginSlide(c, d);
    }
  }

  function push(e) {
    var f = E.api.player.face, d = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as any)[f], c = cellOf(E.api.playerAt());
    if (st.mode !== 'walk') return;
    var blockedBy = stonePos().concat([c]);
    var end = c[0] + d[0] === e.x && c[1] + d[1] === e.y && !solid(e.x + d[0], e.y + d[1], blockedBy, barOpen());
    if (!end) { e.shake = st.clock; juice('small'); sfx('locked'); tellR(); return; }
    var to = carry(e.x + d[0], e.y + d[1], d[0], d[1], blockedBy, barOpen());
    e.x = to[0]; e.y = to[1];
    juice('small'); sfx('whoosh');
    spray((e.vx) + 8, e.vy + 13, -d[0] * 50, -d[1] * 50, 10);
  }

  /* R: this basin again, instantly */
  function retake() {
    var c = cellOf(E.api.playerAt()), b = basinOf(c[0]), keep = stonePos();
    if (st.mode !== 'walk') { st.mode = 'walk'; E.api.cine(false); }
    if (c[1] >= 19) b = 0;
    E.warp(ID, 'b' + (b + 1));
    st.from = null;
    for (var i = 0; i < stones.length; i++) if (basinOf(STONES[i][0]) !== b) { stones[i].x = keep[i][0]; stones[i].y = keep[i][1]; stones[i].vx = keep[i][0] * T; stones[i].vy = keep[i][1] * T; }
    var p = E.api.playerAt();
    juice('small'); sfx('tick'); spray(p.x, p.y, 0, 0, 14); puff(p.x, p.y - 4, 8);
  }
  function keyName(e) {
    var k = NEU.keys && NEU.keys.route ? NEU.keys.route(e.key, {}).to : e.key;
    return k && k.length === 1 ? k.toLowerCase() : k;
  }
  window.addEventListener('keydown', function (e) {
    if (!here()) return;
    var k = keyName(e);
    if (k === 'ArrowUp' || k === 'w') held.up = true;
    if (k === 'ArrowDown' || k === 's') held.down = true;
    if (k === 'r' && !e.repeat && !modal() && !e.ctrlKey && !e.metaKey) { e.stopImmediatePropagation(); e.preventDefault(); retake(); }
  }, true);
  window.addEventListener('keyup', function (e) {
    var k = keyName(e);
    if (k === 'ArrowUp' || k === 'w') held.up = false;
    if (k === 'ArrowDown' || k === 's') held.down = false;
  }, true);

  /* ── art ────────────────────────────────────────────────────────── */
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hs(x, y, s?) { var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y, p, s) {
    var ix = Math.floor(x / p), iy = Math.floor(y / p), fx = x / p - ix, fy = y / p - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return (hs(ix, iy, s) * (1 - fx) + hs(ix + 1, iy, s) * fx) * (1 - fy) + (hs(ix, iy + 1, s) * (1 - fx) + hs(ix + 1, iy + 1, s) * fx) * fy;
  }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  var SAND = ['#5b4254', '#80606a', '#9d7d7c', '#ab8b85', '#c3a596', '#dcc5ad'].map(rgb);
  var ROCKF = ['#1d1826', '#342b3c', '#403546', '#4a3e4f', '#5c4d5c', '#75627a'].map(rgb);
  var CLIFF = ['#0d0a12', '#1d1628', '#31263f', '#463754', '#66506c', '#a58a98'];

  function paintSand(d, w, ox, oy) {
    var x, y, px, py, wx, wy, v, ph, c, i, sn = sand;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!sn(x, y)) continue;
      var up = !sn(x, y - 1), dn = !sn(x, y + 1), lf = !sn(x - 1, y), rt = !sn(x + 1, y);
      for (py = 0; py < T; py++) for (px = 0; px < T; px++) {
        wx = x * T + px; wy = y * T + py;
        /* long wind ripples: a lit crest with its own shadow just under it */
        ph = wy + 11 * vn(wx, wy, 33, 3) + 4 * Math.sin(wx / 17 + 4 * vn(wx, wy, 47, 5));
        v = ((ph % 11) + 11) % 11;
        c = 2;
        if (vn(wx, wy, 38, 9) > 0.55) c = 3;
        if (vn(wx, wy, 23, 11) < 0.3) c = 1;
        /* crests break up: they only hold where the wind has been */
        if (vn(wx, wy, 19, 13) > 0.42) { if (v < 1) c += 2; else if (v < 2) c += 1; else if (v < 3.4) c -= 1; }
        if (hs(wx, wy, 1) > 0.975) c += 2; else if (hs(wx, wy, 2) > 0.97) c -= 1;
        /* the bowl sits below the rock: a cast lip along the top and left, a bright far lip */
        var jag = (hs(wx >> 2, y, 4) * 2) | 0;
        if (up && py < 6 + jag) c = py < 3 + jag ? 0 : 1;
        if (lf && px < 4 + ((hs(x, wy >> 2, 5) * 2) | 0)) c = Math.min(c, px < 2 ? 0 : 1);
        if (dn && py > 13) c = py > 14 ? 5 : 4;
        if (rt && px > 13) c = Math.max(c, 4);
        c = c < 0 ? 0 : c > 5 ? 5 : c;
        i = ((oy + wy) * w + ox + wx) * 4;
        d[i] = SAND[c][0]; d[i + 1] = SAND[c][1]; d[i + 2] = SAND[c][2]; d[i + 3] = 255;
      }
    }
  }
  function paintRock(d, w, ox, oy) {
    var x, y, px, py, wx, wy, i, gx, gy, sx, sy, dd, a, b, ax, ay, c, P = 15;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (ch(x, y) !== '.') continue;
      for (py = 0; py < T; py++) for (px = 0; px < T; px++) {
        wx = x * T + px; wy = y * T + py; a = 1e9; b = 1e9; ax = 0; ay = 0;
        gx = Math.floor(wx / P); gy = Math.floor(wy / P);
        for (var j = -1; j <= 1; j++) for (var k = -1; k <= 1; k++) {
          sx = (gx + k + 0.15 + 0.7 * hs(gx + k, gy + j, 21)) * P; sy = (gy + j + 0.15 + 0.7 * hs(gx + k, gy + j, 22)) * P;
          dd = Math.hypot(wx - sx, (wy - sy) * 1.25);
          if (dd < a) { b = a; a = dd; ax = wx - sx; ay = wy - sy; } else if (dd < b) b = dd;
        }
        var seed = hs(Math.round((wx - ax) * 3), Math.round((wy - ay) * 3), 23);
        c = seed < 0.33 ? 1 : seed < 0.72 ? 2 : 3;
        if (b - a < 1.3) c = 0;
        else if (b - a < 3 && ax + ay * 1.6 < 0) c = 4;
        else if (hs(wx, wy, 24) > 0.965) c += 1;
        else if (hs(wx, wy, 25) > 0.95) c -= 1;
        i = ((oy + wy) * w + ox + wx) * 4;
        d[i] = ROCKF[c][0]; d[i + 1] = ROCKF[c][1]; d[i + 2] = ROCKF[c][2]; d[i + 3] = 255;
      }
    }
  }
  /* one weathered block of the cliff: flat-topped, chipped, lit from the upper left */
  function crag(g, x, y, w, h, seed, deep) {
    var r, inset, a, len, k;
    for (r = 0; r < h; r++) {
      inset = r < 4 ? 4 - r + ((hs(seed, r, 31) * 2) | 0) : (hs(seed, r >> 2, 32) * 3) | 0;
      a = x + inset; len = w - inset - ((hs(seed, r >> 2, 33) * 3) | 0);
      k = r < 3 ? 4 : r < h * 0.55 ? 3 : 2;
      if (deep) k = Math.max(1, k - 2);
      g.fillStyle = CLIFF[k]; g.fillRect(a, y + r, len, 1);
      g.fillStyle = CLIFF[Math.min(5, k + 1)]; g.fillRect(a, y + r, 2, 1);
      g.fillStyle = CLIFF[Math.max(0, k - 1)]; g.fillRect(a + len - 3, y + r, 3, 1);
      if (r === 0 && !deep) { g.fillStyle = CLIFF[5]; g.fillRect(a + 1, y, len - 4, 1); }
    }
    g.fillStyle = CLIFF[0]; g.fillRect(x + 2, y + h - 1, w - 4, 2);
    if (deep) return;
    for (r = 0; r < 2; r++) {
      var cx = x + 3 + ((hs(seed, r, 34) * (w - 8)) | 0), cy = y + 5 + ((hs(seed, r, 35) * (h - 12)) | 0);
      for (k = 0; k < 7; k++) { cx += hs(seed, k, 36 + r) < 0.4 ? 1 : 0; g.fillStyle = CLIFF[0]; g.fillRect(cx, cy + k, 1, 1); g.fillStyle = CLIFF[4]; g.fillRect(cx + 1, cy + k, 1, 1); }
    }
  }
  function paintCliffs(g, ox, oy) {
    var x, y, i, j, deep;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (ch(x, y) !== '#') continue;
      deep = true;
      for (j = -1; j <= 1; j++) for (i = -1; i <= 1; i++) if (ch(x + i, y + j) !== '#') deep = false;
      var lift = ch(x, y + 1) !== '#' ? 3 : 5 + ((hs(x, y, 41) * 5) | 0);
      if (ch(x, y - 1) !== '#') lift = 2;
      crag(g, ox + x * T - 2 + ((hs(x, y, 42) * 4) | 0), oy + y * T - lift, 17 + ((hs(x, y, 43) * 4) | 0), T + lift, x * 97 + y * 31, deep);
      /* dry grass in the joints where the cliff meets open ground */
      if (ch(x, y + 1) !== '#' && hs(x, y, 44) < 0.3) for (i = 0; i < 7; i++) {
        var bx = ox + x * T + 3 + i, bh = 3 + ((hs(x + i, y, 45) * 5) | 0);
        g.fillStyle = i & 1 ? '#5a4a45' : '#7c6650'; g.fillRect(bx + (i > 3 ? 1 : 0), oy + (y + 1) * T - bh, 1, bh);
      }
    }
  }
  var floorCv: any = null;
  function floor() {
    if (floorCv) return floorCv;
    var rows = MAP.map(function (r) { return r.replace(/[^#]/g, '.').replace(/#/g, '.'); });
    var set = NEU.savannaLook && NEU.savannaLook.bake({ id: ID + '_dunes', w: W, h: H, grid: rows, tileset: 'savanna', entities: [], landmarks: [] });
    var ox = MX * T, oy = MY * T;
    var cv = mk(W * T + 2 * ox, H * T + 2 * oy), g = cv.getContext('2d');
    g.fillStyle = '#0d0a12'; g.fillRect(0, 0, cv.width, cv.height);
    if (set) for (var i = 0; i < set.chunks.length; i++) g.drawImage(set.chunks[i].cv, set.chunks[i].px0, set.chunks[i].py0);
    var img = g.getImageData(0, 0, cv.width, cv.height);
    paintRock(img.data, cv.width, ox, oy);
    paintSand(img.data, cv.width, ox, oy);
    g.putImageData(img, 0, 0);
    paintCliffs(g, ox, oy);
    return (floorCv = cv);
  }

  /* small sprites: painted once, inked round, stood on their foot */
  var sprites: any = {};
  function sprite(key, w, h, paint) {
    var s = sprites[key];
    if (s) return s;
    var cv = mk(w, h), g = cv.getContext('2d');
    paint(function (x, y, ww, hh, c) { g.fillStyle = c; g.fillRect(x, y, ww, hh); });
    var src = g.getImageData(0, 0, w, h), a = src.data, out = g.createImageData(w, h), o = out.data, x, y, i;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = (y * w + x) * 4;
      if (a[i + 3]) { o[i] = a[i]; o[i + 1] = a[i + 1]; o[i + 2] = a[i + 2]; o[i + 3] = 255; }
      else if ((x && a[i - 1]) || (x < w - 1 && a[i + 7]) || (y && a[i - w * 4 + 3]) || (y < h - 1 && a[i + w * 4 + 3])) { o[i] = 18; o[i + 1] = 10; o[i + 2] = 22; o[i + 3] = 255; }
    }
    g.putImageData(out, 0, 0);
    return (sprites[key] = cv);
  }
  function blit(g, cv, d, ax, ay, ox?, oy?) { var S = d.S; g.drawImage(cv, Math.round(d.sx + ((ox || 0) - ax) * S), Math.round(d.sy + ((oy || 0) - ay) * S), cv.width * S, cv.height * S); }
  var BONE = ['#4b3d4c', '#786677', '#a8969b', '#d6c8bd', '#efe6da'];
  var WOOD = ['#1f1520', '#3a2731', '#5a3f41', '#7d5c52', '#a07e68'];
  function dome(R, cx, foot, w, h, pal, seed) {
    var r, k, hw, x, c;
    for (r = 0; r < h; r++) {
      k = (r + 0.5) / h;
      hw = Math.round(w / 2 * (k < 0.55 ? Math.sqrt(1 - Math.pow((0.55 - k) / 0.57, 2)) : 1 - (k - 0.55) * 0.18));
      for (x = -hw; x < hw; x++) {
        c = x < -hw * 0.3 ? 3 : x < hw * 0.4 ? 2 : 1;
        if (k < 0.28 && x < hw * 0.3) c++;
        if (k > 0.82) c = 1;
        if (hs(x + 40, r, seed) > 0.9) c--;
        R(cx + x, foot - h + r, 1, 1, pal[Math.max(0, Math.min(4, c))]);
      }
    }
  }
  var STONEP = ['#231b2b', '#3f3349', '#5d4d66', '#857189', '#b3a0b0'];
  var ART: any = {
    Q: [22, 22, 11, 20, function (R) { dome(R, 11, 20, 18, 16, STONEP, 3); dome(R, 16, 21, 9, 7, STONEP, 5); R(8, 9, 1, 5, STONEP[0]); R(9, 13, 2, 1, STONEP[0]); R(3, 20, 3, 1, '#7c6650'); R(4, 18, 1, 2, '#7c6650'); }],
    G: [20, 26, 10, 23, function (R) {
      var r, hw;
      for (r = 0; r < 19; r++) { hw = r < 5 ? 3 + Math.round(Math.sqrt(r) * 1.6) : 7; R(10 - hw, 3 + r, hw * 2, 1, STONEP[2]); R(10 - hw, 3 + r, 3, 1, STONEP[3]); R(10 + hw - 3, 3 + r, 3, 1, STONEP[1]); if (r === 0) R(10 - hw, 3, hw * 2, 1, STONEP[4]); }
      R(9, 7, 2, 9, STONEP[0]); R(6, 9, 8, 2, STONEP[0]); R(11, 7, 1, 9, STONEP[4]); R(5, 18, 4, 1, STONEP[0]); R(13, 5, 1, 4, STONEP[0]);
      R(2, 22, 16, 2, '#6d5566'); R(4, 21, 12, 1, '#8b6d7c'); R(15, 19, 1, 3, '#5f6a48'); R(16, 18, 1, 2, '#7a8a5c');
    }],
    B: [26, 22, 13, 19, function (R) {
      var i;
      R(4, 17, 18, 2, BONE[1]); R(6, 16, 14, 1, BONE[2]);
      for (i = 0; i < 4; i++) { var x = 5 + i * 4, top = 6 + Math.abs(i - 1) * 2; R(x, top + 2, 2, 16 - top - 1, BONE[2]); R(x, top + 2, 1, 16 - top - 1, BONE[3]); R(x + 1, top, 2, 2, BONE[3]); R(x + 3, top - 1, 2, 1, BONE[2]); }
      dome(R, 20, 19, 9, 9, BONE, 7); R(18, 14, 2, 2, '#1d131e'); R(22, 14, 1, 2, '#1d131e'); R(20, 17, 1, 2, '#1d131e');
    }],
    S: [24, 32, 12, 29, function (R) {
      R(10, 9, 4, 21, WOOD[2]); R(10, 9, 1, 21, WOOD[3]); R(13, 9, 1, 21, WOOD[1]);
      R(3, 6, 17, 7, WOOD[2]); R(3, 6, 17, 1, WOOD[4]); R(3, 12, 17, 1, WOOD[1]); R(20, 7, 2, 2, WOOD[2]); R(20, 10, 1, 3, WOOD[2]);
      R(6, 9, 7, 1, BONE[2]); R(5, 9, 1, 1, BONE[3]); R(6, 8, 1, 3, BONE[2]); R(15, 9, 3, 1, WOOD[0]); R(8, 15, 6, 6, WOOD[1]); R(9, 16, 5, 1, WOOD[3]);
      R(6, 29, 12, 2, '#6d5566'); R(10, 3, 3, 3, BONE[2]); R(11, 4, 1, 1, '#1d131e');
    }],
    T: [48, 52, 24, 49, function (R) {
      function limb(x0, y0, x1, y1, w) { var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), i, x, y; for (i = 0; i <= n; i++) { x = Math.round(x0 + (x1 - x0) * i / n); y = Math.round(y0 + (y1 - y0) * i / n); R(x, y, w, w, WOOD[2]); R(x, y, 1, 1, WOOD[4]); if (w > 2) R(x + w - 1, y, 1, w, WOOD[1]); } }
      limb(22, 46, 23, 28, 5); limb(23, 28, 20, 18, 4); limb(21, 20, 10, 12, 3); limb(10, 12, 4, 13, 2); limb(12, 13, 9, 4, 1); limb(24, 30, 35, 19, 3); limb(35, 19, 42, 20, 2); limb(34, 20, 36, 8, 2); limb(36, 10, 43, 5, 1); limb(21, 20, 24, 7, 2); limb(24, 9, 20, 2, 1); limb(6, 13, 3, 19, 1);
      R(17, 47, 16, 2, WOOD[1]); R(14, 48, 6, 1, WOOD[1]); R(30, 48, 6, 1, WOOD[1]); R(24, 34, 2, 4, WOOD[0]);
    }],
    stone: [22, 22, 11, 20, function (R) {
      dome(R, 11, 20, 18, 17, ['#2a1f33', '#57445c', '#8d7689', '#b9a4ae', '#e4d5cc'], 9);
      R(10, 7, 2, 1, '#6b4fa0'); R(8, 9, 2, 1, '#8d6ccf'); R(12, 9, 2, 1, '#8d6ccf'); R(7, 11, 1, 3, '#8d6ccf'); R(14, 11, 1, 3, '#6b4fa0'); R(8, 15, 2, 1, '#8d6ccf'); R(12, 15, 2, 1, '#6b4fa0'); R(10, 11, 2, 3, '#d9c4ff');
    }],
    bar: [40, 24, 4, 21, function (R) {
      var i;
      R(2, 4, 4, 19, WOOD[2]); R(2, 4, 1, 19, WOOD[4]); R(34, 4, 4, 19, WOOD[2]); R(34, 4, 1, 19, WOOD[4]);
      R(3, 9, 34, 4, WOOD[3]); R(3, 9, 34, 1, WOOD[4]); R(3, 12, 34, 1, WOOD[1]); R(5, 17, 30, 2, WOOD[2]);
      for (i = 0; i < 9; i++) { R(7 + i * 3, 6 + (i & 1), 1, 3, BONE[2]); R(8 + i * 3, 13, 1, 3 + (i & 1), BONE[1]); }
      R(18, 8, 4, 7, BONE[2]); R(18, 8, 4, 1, BONE[3]);
    }],
    chapel: [96, 84, 46, 76, function (R) {
      var x, y, r, hw;
      /* a chapel up to its sills in sand: the roof, the tower, one window still lit */
      for (y = 34; y < 76; y++) { R(6, y, 58, 1, STONEP[2]); R(6, y, 4, 1, STONEP[3]); R(58, y, 6, 1, STONEP[1]); }
      for (y = 40; y < 74; y += 6) for (x = 6 + ((y / 6) & 1) * 5; x < 62; x += 11) { R(x, y, 9, 1, STONEP[1]); R(x, y - 5, 1, 5, STONEP[1]); }
      for (r = 0; r < 24; r++) { hw = 8 + r + (r > 20 ? 2 : 0); for (x = -hw; x < hw; x++) R(35 + x, 12 + r, 1, 1, hs(x >> 2, r >> 2, 51) < 0.12 ? '#1d1420' : x < -hw * 0.4 ? '#5a3550' : (r % 4 === 3 ? '#2c1a2c' : '#452840')); R(35 - hw, 12 + r, 2, 1, '#80586a'); }
      for (y = 22; y < 76; y++) { R(64, y, 20, 1, STONEP[2]); R(64, y, 3, 1, STONEP[3]); R(80, y, 4, 1, STONEP[1]); }
      for (r = 0; r < 20; r++) { hw = 1 + (r * 12 / 20 | 0); R(74 - hw, 2 + r, hw, 1, '#5a3550'); R(74, 2 + r, hw, 1, '#2c1a2c'); }
      R(73, 0, 2, 4, BONE[2]); R(71, 1, 6, 1, BONE[2]); R(62, 22, 24, 2, STONEP[4]);
      R(69, 30, 10, 14, '#120d18'); R(70, 28, 8, 2, '#120d18'); R(73, 29, 2, 15, WOOD[2]); R(70, 36, 8, 1, WOOD[2]);
      for (x = 14; x < 56; x += 18) { R(x, 48, 10, 18, '#120d18'); R(x + 1, 46, 8, 2, '#120d18'); R(x + 3, 44, 4, 2, '#120d18'); R(x + 5, 46, 1, 20, STONEP[1]); R(x, 56, 10, 1, STONEP[1]); }
      R(33, 49, 8, 16, '#b86a34'); R(33, 49, 4, 6, '#e0a052'); R(36, 60, 2, 4, BONE[3]); R(36, 58, 2, 2, '#ffd88a'); R(37, 46, 1, 20, STONEP[1]); R(32, 56, 10, 1, STONEP[1]);
      for (x = 0; x < 96; x++) { y = 68 + Math.round(5 * Math.sin(x / 15) + 2 * Math.sin(x / 5)); R(x, y, 1, 80 - y, SANDC(3)); R(x, y, 1, 2, SANDC(5)); R(x, y + 6, 1, 1, SANDC(2)); }
    }],
    bell: [24, 30, 12, 27, function (R) {
      R(2, 5, 3, 23, WOOD[2]); R(2, 5, 1, 23, WOOD[4]); R(19, 5, 3, 23, WOOD[2]); R(19, 5, 1, 23, WOOD[4]); R(1, 3, 22, 3, WOOD[3]); R(1, 3, 22, 1, WOOD[4]);
      R(11, 6, 2, 3, BONE[1]);
      var B = ['#4a3520', '#7a5a2c', '#a5813c', '#d0ae5a', '#f0d88a'];
      R(9, 9, 6, 2, B[2]); R(8, 11, 8, 8, B[2]); R(7, 17, 10, 3, B[2]); R(6, 20, 12, 2, B[3]); R(8, 10, 2, 10, B[3]); R(9, 10, 1, 8, B[4]); R(14, 11, 2, 9, B[1]); R(6, 21, 12, 1, B[1]); R(11, 22, 2, 3, B[0]);
    }],
    lamp: [14, 30, 7, 27, function (R) {
      R(6, 10, 2, 18, WOOD[2]); R(6, 10, 1, 18, WOOD[4]); R(4, 27, 6, 2, WOOD[1]);
      R(3, 3, 8, 2, STONEP[3]); R(5, 1, 4, 2, STONEP[2]); R(4, 5, 6, 6, '#120d18'); R(3, 11, 8, 2, STONEP[2]); R(4, 5, 1, 6, STONEP[3]); R(9, 5, 1, 6, STONEP[1]);
    }]
  };
  function SANDC(i) { return ['#5b4254', '#80606a', '#9d7d7c', '#ab8b85', '#c3a596', '#dcc5ad'][i]; }
  function art(k) { var a = ART[k]; return sprite(k, a[0], a[1], a[4]); }

  function flame(g, d, ox, oy, seed) {
    var S = d.S, f = still() ? 0 : ((d.now || 0) / 110 + seed * 3 | 0) % 3, x = d.sx + ox * S, y = d.sy + oy * S;
    g.fillStyle = '#b01018'; g.fillRect(x - 2 * S, y - 2 * S, 4 * S, 3 * S);
    g.fillStyle = '#ff9a48'; g.fillRect(x - S, y - (3 + (f === 1 ? 1 : 0)) * S, 2 * S, (4 + (f === 1 ? 1 : 0)) * S); g.fillRect(x + (f === 2 ? 0 : -S), y - 5 * S, S, S);
    g.fillStyle = '#ffe2a0'; g.fillRect(x - (f ? S : 0), y - S, S, 2 * S);
  }
  function kind(t, def) {
    def.drawPixi = function (root, e, d) { def.draw(LK.pixiContext(root, { prefix: 'engine/room/' }), e, d); };
    if (!def.interactive) def.interactive = function () { return false; };
    KK.kind(t, def);
  }

  /* the ground, and everything that lies on it */
  kind('dunefloor', {
    floor: true,
    draw: function (g, e, d) {
      var S = d.S, cv = floor(), ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S);
      var bx = ox - MX * T * S, by = oy - MY * T * S, W2 = innerWidth, H2 = innerHeight;
      var x0 = Math.max(0, Math.floor(-bx / S)), y0 = Math.max(0, Math.floor(-by / S)), x1 = Math.min(cv.width, Math.ceil((W2 - bx) / S)), y1 = Math.min(cv.height, Math.ceil((H2 - by) / S));
      if (x1 > x0 && y1 > y0) g.drawImage(cv, x0, y0, x1 - x0, y1 - y0, bx + x0 * S, by + y0 * S, (x1 - x0) * S, (y1 - y0) * S);
      function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, w * S, h * S); }
      var i, m, a;
      for (i = 0; i < marks.length; i++) {
        m = marks[i];
        a = m.k ? 3.5 : 9;
        if (m.age > a) continue;
        g.globalAlpha = Math.min(1, (a - m.age) / (a * 0.6)) * (m.k ? 0.9 : 0.7);
        if (m.k) {
          /* the wake: two furrows with a thrown lip either side */
          var px = Math.abs(m.dy) > Math.abs(m.dx) ? 1 : 0, py = 1 - px;
          R(m.x - 1 - px * 4, m.y - 1 - py * 3, px ? 2 : 4, px ? 4 : 2, SANDC(0));
          R(m.x - 1 + px * 4, m.y - 1 + py * 3, px ? 2 : 4, px ? 4 : 2, SANDC(0));
          R(m.x - 1 - px * 6, m.y - 1 - py * 5, px ? 1 : 4, px ? 4 : 1, SANDC(5));
          R(m.x - 1 + px * 6, m.y - 1 + py * 5, px ? 1 : 4, px ? 4 : 1, SANDC(5));
        } else { R(m.x, m.y, 2, 3, '#17111f'); R(m.x, m.y + 3, 2, 1, '#75627a'); }
      }
      g.globalAlpha = 1;
      for (i = 0; i < grit.length; i++) {
        m = grit[i];
        if (m.age > 0.6) continue;
        R(m.x, m.y - m.z, m.age < 0.25 ? 2 : 1, m.age < 0.25 ? 2 : 1, SANDC(i & 1 ? 5 : 4));
      }
    }
  });

  kind('duneprop', {
    width: function (e) { return e.v === 'T' ? 12 : 16; },
    draw: function (g, e, d) { var a = ART[e.v]; blit(g, art(e.v), d, a[2], a[3]); }
  });
  kind('dunestone', {
    interactive: function () { return true; }, promptable: function () { return true; },
    fire: function (e) { push(e); },
    width: function () { return 16; },
    draw: function (g, e, d) {
      var shake = st.clock - (e.shake || -9) < 0.2 && !still() ? (((st.clock * 40) | 0) & 1 ? 1 : -1) : 0;
      blit(g, art('stone'), d, 11, 20, e.vx - e.x * T + shake, e.vy - e.y * T);
    },
    light: function () { return { r: 26, col: '#B892FF', glow: 0.14, a: 0.45 }; }
  });
  /* moonlight over each basin, so the ripples and the landmarks read */
  kind('dunemoon', { width: function () { return 0; }, draw: function () {}, reach: function () { return 160; },
    light: function () { return { r: 140, col: '#B892FF', glow: 0.02, a: 0.15 }; } });
  kind('duneghost', { width: function () { return 0; }, draw: function () {} });
  kind('dunechapel', { width: function () { return 0; }, reach: function () { return 80; }, draw: function (g, e, d) { blit(g, art('chapel'), d, 46, 76); },
    light: function () { return { r: 62, col: '#FFB060', glow: 0.22, a: 0.7, flicker: true }; } });
  kind('dunebell', {
    interactive: function () { return true; }, promptable: function () { return true; },
    width: function () { return 16; },
    fire: function (e, sys) {
      var c = E.api;
      e.rung = st.clock; juice('medium'); sfx('snap'); puff(e.x * T + 8, e.y * T, 10);
      if (c.flagged('s0_bell')) { c.say(['one note. the lamp is already lit.'], 'narr'); return; }
      c.flag('s0_bell', 1);
      juice('large');
      if (NEU.save && NEU.save.addCoins) NEU.save.addCoins(40);
      c.say(['far off, one lamp answers.', 'forty coins were wrapped round the clapper.'], 'narr');
    },
    draw: function (g, e, d) {
      var t = st.clock - (e.rung || -9), sw = t < 1.4 && !still() ? Math.round(Math.sin(t * 12) * 2 * (1.4 - t)) : 0;
      blit(g, art('bell'), d, 12, 27, sw, 0);
    }
  });
  kind('dunebar', {
    interactive: function () { return !barOpen(); }, promptable: function () { return !barOpen(); },
    width: function () { return 0; },
    fire: function () {
      if (st.mode !== 'walk') return;
      if (cellOf(E.api.playerAt())[1] > 19) { sfx('locked'); juice('small'); E.api.say(['barred from the other side.'], 'narr'); return; }
      E.api.flag('s0_bar', 1); juice('medium'); sfx('snap'); puff(91 * T, 19 * T + 10, 18); openBar();
    },
    draw: function (g, e, d) { if (!barOpen()) blit(g, art('bar'), d, 12, 21); else blit(g, art('bar'), d, 30, 21); }
  });
  function openBar() {
    var es = E.api.ents(), i;
    for (i = 0; i < es.length; i++) { if (es[i].t === 'dunebar') es[i].dead = true; if (es[i].bar) es[i].dead = true; }
  }
  /* a lantern. `at` lamps wake as the ride passes them */
  kind('dunelamp', {
    width: function () { return 8; },
    draw: function (g, e, d) { blit(g, art('lamp'), d, 7, 27); if (lampOn(e)) flame(g, d, 0, -18, e.x); },
    light: function (e) { return lampOn(e) ? { r: e.r || 46, col: '#FFB060', glow: 0.2, a: 0.6, flicker: true } : null; }
  });
  function lampOn(e) { return e.at == null || (st.mode === 'ride' ? st.s / TOTAL >= e.at : st.vista > 0.5); }

  /* ── the village, rising ────────────────────────────────────────── */
  var VW = 420, VH = 104, vista: any = null;
  function bakeVista() {
    if (vista) return vista;
    var sky = mk(VW, VH), g = sky.getContext('2d'), i, x, y, r;
    function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    var bands = ['#09070f', '#0e0a17', '#150e21', '#1e122a', '#2b1731', '#3c1d35', '#512538'];
    for (i = 0; i < 7; i++) {
      y = [0, 22, 40, 55, 68, 80, 91][i]; R(0, y, VW, VH - y, bands[i]);
      if (i) for (x = 0; x < VW; x += 2) { R(x, y - 1, 1, 1, bands[i]); if (x % 4 === 0) R(x + 1, y - 3, 1, 1, bands[i]); }
    }
    for (i = 0; i < 90; i++) R((hs(i, 1) * VW) | 0, (hs(i, 2) * 56) | 0, 1, 1, hs(i, 3) < 0.2 ? '#efe6da' : '#7a6e86');
    for (y = -11; y <= 11; y++) for (x = -11; x <= 11; x++) if (x * x + y * y <= 121 && (x - 6) * (x - 6) + (y + 3) * (y + 3) > 90) R(72 + x, 48 + y, 1, 1, x < -6 ? '#efe6da' : '#c9bcc4');
    var far = mk(VW, VH); g = far.getContext('2d');
    function hill(base, amp, per, c, seed) { for (var x = 0; x < VW; x++) { var h = base + Math.round(vn(x, 0, per, seed) * amp); R(x, VH - h, 1, h, c); } }
    hill(26, 16, 60, '#24152c', 61);
    function cone(cx, by, hw, h, c, lit) { for (r = 0; r < h; r++) { var w = Math.max(1, Math.round(hw * r / h)); R(cx - w, by - h + r, w * 2, 1, c); R(cx - w, by - h + r, 1, 1, lit); if (r % 4 === 3) R(cx - w + 1, by - h + r, w * 2 - 2, 1, '#140b1a'); } }
    var wins: any[] = [];
    for (i = 0; i < 13; i++) { x = 16 + i * 32 + ((hs(i, 7) * 14) | 0); y = VH - 26 - ((hs(i, 8) * 10) | 0); R(x - 6, y - 7, 12, 14, '#160d1d'); cone(x, y - 6, 10, 11, '#1b1023', '#3a2440'); wins.push([x - 1, y - 2, 2, 3, i & 1, 1]); }
    var near = mk(VW, VH); g = near.getContext('2d');
    hill(12, 7, 40, '#0b0710', 63);
    for (i = 0; i < 9; i++) {
      x = 22 + i * 48 + ((hs(i, 17) * 20) | 0); var hw = 13 + ((hs(i, 18) * 7) | 0), top = VH - 20 - ((hs(i, 19) * 9) | 0);
      if (i === 5) {
        R(x - 7, VH - 62, 14, 62, '#0b0710'); R(x - 7, VH - 62, 1, 50, '#4a3050'); cone(x, VH - 60, 11, 20, '#0b0710', '#4a3050'); R(x, VH - 86, 1, 8, '#d6c8bd'); R(x - 3, VH - 83, 7, 1, '#d6c8bd');
        wins.push([x - 3, VH - 52, 6, 8, 2, 2]);
        continue;
      }
      R(x - hw + 3, top, hw * 2 - 6, VH - top, '#0b0710'); R(x - hw + 3, top, 1, VH - top, '#2e1c34');
      cone(x, top + 2, hw, 13 + ((hs(i, 20) * 5) | 0), '#120a18', '#5a3a58');
      wins.push([x - 6, top + 5, 4, 5, 2, 0]); if (i & 1) wins.push([x + 3, top + 6, 3, 4, 2, 0]);
    }
    for (x = 0; x < VW; x += 3) if (hs(x, 71) < 0.3) R(x, VH - 17 - ((hs(x, 72) * 4) | 0), 1, 6, '#2a1a26');
    /* a ragged foot so the picture melts into the cliffs */
    [sky, far, near].forEach(function (cv) {
      var c = cv.getContext('2d');
      for (var x = 0; x < VW; x += 2) c.clearRect(x, VH - 3 - ((vn(x, 0, 9, 81) * 9) | 0), 2, 12);
    });
    wins.sort(function (a, b) { return hs(a[0], a[1], 9) - hs(b[0], b[1], 9); });
    return (vista = { sky: sky, far: far, near: near, wins: wins });
  }
  function drawVista(g, w, h) {
    var p = st.vista;
    if (p <= 0.02) return;
    var v = bakeVista(), k = Math.max(1, Math.ceil(w / VW)), ox = Math.round((w - VW * k) / 2), rise = still() ? 0 : 1 - p;
    /* it ends above the rider's head: the top of the sky is what gets cropped */
    /* while riding it keeps to the top quarter, so the chute stays readable; it opens out once you land */
    var floorY = Math.min(VH * k, Math.round(Math.min(E.api.playerScreen().y - 26 * E.SCALE, h * (0.27 + 0.73 * st.open * st.open)) / k) * k);
    var top = Math.round((floorY - VH * k - floorY * (1 - Math.min(1, p * 4))) / k) * k;
    /* the ragged foot stays put while the body sinks, or a rising layer ends in a ruled line */
    function put(cv, dy) {
      var cut = Math.round(dy / k), body = VH - 12 - cut;
      if (body > 0) g.drawImage(cv, 0, 0, VW, body, ox, top + cut * k, VW * k, body * k);
      g.drawImage(cv, 0, VH - 12, VW, 12, ox, top + (VH - 12) * k, VW * k, 12 * k);
    }
    put(v.sky, 0);
    var fy = Math.round(rise * 46) * k, ny = Math.round(rise * 80) * k;
    put(v.far, fy); put(v.near, ny);
    var lit = Math.floor(p * v.wins.length), i, win, y;
    for (i = 0; i < v.wins.length; i++) {
      win = v.wins[i];
      var bell = win[5] === 2;
      if (bell ? !E.api.flagged('s0_bell') || p < 0.8 : i >= lit) continue;
      y = top + win[1] * k + (win[5] === 1 ? fy : ny);
      if (y + win[3] * k > top + (VH - 12) * k) continue;
      g.fillStyle = bell ? '#ff5a4a' : win[4] ? '#e0a052' : '#c4763c'; g.fillRect(ox + win[0] * k, y, win[2] * k, win[3] * k);
      g.fillStyle = '#ffe2a0'; g.fillRect(ox + win[0] * k, y, k, k);
    }
  }

  /* ── the room ───────────────────────────────────────────────────── */
  function ent(t, x, y, extra?) { var e: any = { t: t, x: x, y: y }, k; for (k in extra || {}) e[k] = extra[k]; return e; }
  var ents: any[] = [ent('dunefloor', 0, 0), ent('savannafx', 1, 22, { roomSpan: true })];
  PROPS.forEach(function (p) { ents.push(ent('duneprop', p[0], p[1], { v: p[2], solid: true })); });
  STONES.forEach(function (s, i) { ents.push(ent('dunestone', s[0], s[1], { solid: true, si: i })); });
  DECOR_SOLID.forEach(function (c) { ents.push(ent('duneghost', c[0], c[1], { solid: true })); });
  BX.slice(0, 4).forEach(function (x) { ents.push(ent('dunemoon', x + 4, BY + 6), ent('dunemoon', x + 11, BY + 6)); });
  ents.push(
    ent('dunechapel', 58, 3), ent('dunebell', BELL[0], BELL[1], { solid: true }),
    ent('savannaprop', 63, 4, { v: 'deadtree' }), ent('savannaprop', 89, 12, { v: 'brokensign' }), ent('savannaprop', 92, 18, { v: 'deadtree' }),
    ent('dunelamp', 1, 14), ent('dunelamp', 70, 13, { r: 40 }),
    ent('dunelamp', 74, 9, { at: 0.12 }), ent('dunelamp', 80, 9, { at: 0.34 }), ent('dunelamp', 80, 15, { at: 0.48 }), ent('dunelamp', 87, 15, { at: 0.72 }),
    ent('dunelamp', 89, 14, { at: 0.86, r: 56 }), ent('dunelamp', 92, 13, { at: 0.94, r: 56 }),
    ent('dunelamp', 64, 2, { r: 36 }),
    ent('dunebar', BAR[0][0], BAR[0][1], { solid: true }), ent('duneghost', BAR[1][0], BAR[1][1], { solid: true, bar: true }),
    ent('exit', 0, 15, { to: 'd2_alley', spawn: 'garage', style: 'door' }),
    ent('exit', 93, 15, { to: 's1_gate', spawn: 'west', style: 'arch' }),
    ent('exit', 58, 0, { to: 'wex_savanna_01', spawn: 'from_sand_path', style: 'arch' })
  );
  E.register(ID, {
    tileset: 'savanna',
    tiles: MAP.map(function (r) { return r.replace(/[TQGBSo]/g, ':'); }).join('\n'),
    spawns: {
      west: { x: 1, y: 15, face: 'right' }, east: { x: 92, y: 15, face: 'left' }, from_wex_savanna_01: { x: 58, y: 1, face: 'down' },
      b1: { x: 1, y: 15, face: 'right' }, b2: { x: 18, y: 13, face: 'right' }, b3: { x: 35, y: 14, face: 'right' },
      b4: { x: 52, y: 14, face: 'right' }, b5: { x: 69, y: 13, face: 'right' }
    },
    entities: ents,
    onEnter: function (c) {
      var es = c.ents(), i;
      if (st.mode !== 'walk') { c.cine(false); st.mode = 'walk'; }
      stones = [];
      for (i = 0; i < es.length; i++) if (es[i].t === 'dunestone') { es[i].vx = es[i].x * T; es[i].vy = es[i].y * T; stones[es[i].si] = es[i]; }
      if (barOpen()) openBar();
      var p = c.playerAt();
      st.cell = null; st.last = null; st.rest = p; st.vista = p.x > 89 * T ? 1 : 0;
      for (i = 0; i < marks.length; i++) marks[i].age = 1e9;
      if (c.flagged('s0_seen')) return;
      c.flag('s0_seen', 1);
      c.say(['the sand here does not hold still.'], 'narr');
    }
  } as any);

  /* ── the three hooks ────────────────────────────────────────────── */
  var weather = LK.weatherStep;
  LK.weatherStep = function (dt, room) {
    weather.apply(LK, arguments);
    if (room && room.id === ID) { if (!(NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) || st.mode !== 'walk') step(dt); }
    else if (st.mode !== 'walk') { st.mode = 'walk'; E.api.cine(false); }
  };
  var player = LK.drawPlayerPixi;
  LK.drawPlayerPixi = function (root, sx, sy, face, walked, moving, s, now, extra) {
    if (!here() || st.mode === 'walk' || still()) return player.apply(LK, arguments);
    var c = LK.acquirePixi ? LK.acquirePixi(root, 'Container') : new NEU.gfx.pixi.Container();
    if (!c.parent) root.addChild(c);
    c.position.set(sx, sy);
    c.skew.set(st.dx * 0.26, 0);
    c.scale.set(1, st.dy && !st.dx ? (st.dy > 0 ? 0.9 : 1.08) : 0.95);
    player.call(LK, c, 0, 0, face, 0, false, s, now, extra);
  };
  if (NEU.juice && NEU.juice.overlay) {
    var over = NEU.juice.overlay;
    NEU.juice.overlay = function (g, w, h) {
      if (here()) drawVista(g, w, h);
      return over.apply(NEU.juice, arguments);
    };
  }

  /* ── proof: the whole map, by the play rules ───────────────────── */
  function proof() {
    var DIR = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    var exits = { west: [1, 15], east: [92, 15], north: [58, 1] };
    function key(s) { return s.c + '|' + s.s.join(';') + '|' + s.bar; }
    function next(s) {
      var out = [], i, d, nx, ny, si, end, st2;
      for (i = 0; i < 4; i++) {
        d = DIR[i]; nx = s.c[0] + d[0]; ny = s.c[1] + d[1];
        si = -1; for (var j = 0; j < s.s.length; j++) if (s.s[j][0] === nx && s.s[j][1] === ny) si = j;
        if (si >= 0) {
          var others = s.s.filter(function (_, k) { return k !== si; }).concat([s.c]);
          if (!solid(nx + d[0], ny + d[1], others, s.bar)) {
            st2 = s.s.slice(); st2[si] = carry(nx + d[0], ny + d[1], d[0], d[1], others, s.bar);
            out.push({ c: s.c, s: st2, bar: s.bar, cost: 1 });
          }
          continue;
        }
        if (!s.bar && ny === 19 && (nx === 90 || nx === 91) && s.c[1] < 19) out.push({ c: s.c, s: s.s, bar: 1, cost: 0 });
        if (solid(nx, ny, s.s, s.bar)) continue;
        if (!sand(nx, ny)) out.push({ c: [nx, ny], s: s.s, bar: s.bar, cost: 0 });
        else if (inChute(nx, ny)) out.push({ c: [89, 15], s: s.s, bar: s.bar, cost: 1 });
        else { end = carry(nx, ny, d[0], d[1], s.s, s.bar); out.push({ c: end, s: s.s, bar: s.bar, cost: 1 }); }
      }
      return out;
    }
    var seen: any = {}, list: any[] = [], q: any[] = [];
    function add(s, dist) {
      var k = key(s), n = seen[k];
      if (!n) { n = seen[k] = { st: s, d: dist, to: [], from: [] }; list.push(n); q.push(n); }
      else if (dist < n.d) { n.d = dist; q.push(n); }
      return n;
    }
    add({ c: exits.west, s: STONES, bar: 0 }, 0);
    while (q.length) {
      var n = q.shift();
      if (!n.to.length) next(n.st).forEach(function (m) { var k = add(m, n.d + m.cost); n.to.push([k, m.cost]); k.from.push(n); });
      else n.to.forEach(function (t) { if (n.d + t[1] < t[0].d) { t[0].d = n.d + t[1]; q.push(t[0]); } });
    }
    var toEast = best(exits.east), toNorth = best(exits.north), toBell = best([61, 5]);
    add({ c: exits.east, s: STONES, bar: 0 }, 0); add({ c: exits.north, s: STONES, bar: 0 }, 0);
    while (q.length) { n = q.shift(); if (!n.to.length) next(n.st).forEach(function (m) { var k = add(m, n.d + m.cost); n.to.push([k, m.cost]); k.from.push(n); }); }
    function at(x) { return function (n) { return n.st.c[0] === x[0] && n.st.c[1] === x[1]; }; }
    function canReach(pred) {
      var ok = new Set(), stack = list.filter(pred);
      stack.forEach(function (n) { ok.add(n); });
      while (stack.length) stack.pop().from.forEach(function (p) { if (!ok.has(p)) { ok.add(p); stack.push(p); } });
      return ok;
    }
    var east = canReach(at(exits.east)), west = canReach(at(exits.west)), north = canReach(at(exits.north));
    var trapped = list.filter(function (n) { return !east.has(n) && !west.has(n) && !north.has(n); }).length;
    var needR = list.filter(function (n) { return !east.has(n); }).length;
    function best(x) { var b = 1e9; list.forEach(function (n) { if (at(x)(n) && n.d < b) b = n.d; }); return b; }
    /* R from any basin's doorstep must still reach the village */
    var rBad = [1, 2, 3, 4, 5].filter(function (b) {
      var c = [[1, 15], [18, 13], [35, 14], [52, 14], [69, 13]][b - 1], n = seen[key({ c: c, s: STONES, bar: 0 })];
      return !n || !east.has(n);
    });
    /* the ride: every point of the chute is on sand, and it lands on rock */
    var off = 0, s;
    for (s = 0; s < TOTAL - 24; s += 4) { var a = pathAt(s); if (!sand(Math.floor(a.x / T), Math.floor((a.y - 1) / T)) && a.x > 71 * T && a.x < 89 * T) off++; }
    var end = pathAt(TOTAL);
    var ok = trapped === 0 && rBad.length === 0 && off === 0 && !sand(Math.floor(end.x / T), Math.floor((end.y - 1) / T)) && toEast < 1e9 && toNorth < 1e9;
    return { ok: ok, note: list.length + ' states; trapped ' + trapped + '; need-R ' + needR + '; R-fails ' + rBad.length + '; slides west->east ' + toEast + ', west->secret ' + toBell + ', west->north ' + toNorth + '; ride ' + Math.round(TOTAL / T) + ' tiles, off-sand ' + off };
  }

  NEU.remakes.dunes = {
    title: 'the sand carries you',
    start: function () {
      st.told = false; st.from = null;
      if (NEU.save) { NEU.save.flag('s0_seen', 0); NEU.save.flag('s0_bar', 0); NEU.save.flag('s0_bell', 0); }
      E.enter(ID, 'west');
    },
    proof: proof,
    state: function () {
      var p = E.api.playerAt();
      return { room: E.room, cell: cellOf(p), mode: st.mode, slides: st.slides, stones: stonePos(), bar: barOpen(), bell: !!E.api.flagged('s0_bell') };
    }
  };
})();
