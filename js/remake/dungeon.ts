/* dungeon.ts — remake of two dungeon zones inside the same stitched map: d5 "the drowned library", d7 "the firing line".
   REPLACES: js/act4/dungeon.ts ZONES d5 and d7 rows (the d5/d7 blocks of the ZONES table), their recorded routes REC.d5/REC.d7,
   and d7's three spawner foes (y, T, y).
   ENGINE CHANGES IF ACCEPTED:
     - two plat kinds: rmLamp (a counterweight lamp that carries the hero) and rmBar (a grate); gunners and the d7 Paladin live in the level tick.
     - solid chars '#gq': 'q' is cracked brick that only gunfire breaks (a dash does not).
     - a death in d5/d7 retries at the room mouth instead of waking in the hut (def.onDeath returns false).
     - one new max heart in the library (flag dgn_heart_4; heartCap() must count it), flags dgn_rm_lib, dgn_d7_stand. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU;
  var P: any = NEU.plat, def: any = P && P.levels && P.levels.dgn;
  if (!def) return;
  var T = 16, INK = '#0A0812', BONE = '#E8DCC8', VIO = '#B892FF', BLOOD = '#C4183C', EMBER = '#FFB05C';
  var Z5 = def.zones[5], Z7 = def.zones[7], OX5 = Z5.x, OY5 = Z5.y, OX7 = Z7.x, OY7 = Z7.y;
  var LOCK = 0.45, AIM = 1.0, RELOAD = 1.3;   /* gunner: tracking, locked (drawn solid, 27 frames), reload */

  /* ── layout ─────────────────────────────────────────────────────────── */
  function blankZone() { var g = [], y; for (y = 0; y < 24; y++) g.push(new Array(41).join('#').split('')); return g; }
  function box(g, x0, y0, x1, y1, ch) { var x, y; for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) g[y][x] = ch; }
  function write(g, ox, oy) {
    var y, row;
    for (y = 0; y < 24; y++) { row = def.grid[oy + y]; def.grid[oy + y] = row.substring(0, ox) + g[y].join('') + row.substring(ox + 40); }
  }

  var g5 = blankZone();
  box(g5, 2, 1, 35, 20, '.');
  box(g5, 4, 0, 7, 0, '.');          /* the shaft from d4 */
  box(g5, 0, 18, 1, 20, '.');        /* the west door to d6 */
  box(g5, 2, 5, 9, 5, '=');          /* entry balcony (spawn 5,4) */
  box(g5, 13, 5, 20, 5, '#');        /* the upper gallery: the heart, the lever, the grate at col 13 */
  box(g5, 15, 13, 17, 13, '=');      /* coins: jump off the chandelier mid-ride */
  box(g5, 27, 19, 29, 19, '=');      /* the climb */
  box(g5, 31, 17, 35, 17, '#');      /* a bookcase top; the nook under it is hollow */
  box(g5, 28, 15, 29, 15, '=');
  box(g5, 31, 13, 35, 13, '=');
  box(g5, 20, 12, 22, 12, '=');
  write(g5, OX5, OY5);

  var g7 = blankZone();
  box(g7, 2, 0, 5, 12, '.');         /* the shaft from d6 */
  box(g7, 2, 9, 6, 20, '.');         /* entry hall */
  box(g7, 7, 13, 7, 20, '.');
  box(g7, 8, 17, 23, 20, '.');       /* lower way: patient */
  box(g7, 8, 13, 23, 14, '.');       /* upper way: brave */
  box(g7, 11, 8, 23, 12, '.');
  box(g7, 8, 10, 9, 11, '.');        /* the sealed cache */
  box(g7, 10, 10, 10, 11, 'q');
  box(g7, 24, 9, 35, 20, '.');       /* the last stand */
  box(g7, 36, 18, 39, 20, '.');      /* the east door to d8 */
  box(g7, 5, 19, 7, 19, '=');
  box(g7, 2, 17, 4, 17, '=');
  box(g7, 6, 15, 7, 15, '=');
  box(g7, 11, 12, 12, 12, '=');      /* the perch in front of the cache */
  box(g7, 10, 17, 11, 20, 'q');      /* plug one */
  box(g7, 17, 17, 17, 20, 'q');      /* plug two */
  box(g7, 13, 13, 13, 14, 'q');      /* upper cover */
  box(g7, 19, 13, 19, 14, 'q');
  box(g7, 14, 21, 15, 21, '^');      /* lower pit */
  box(g7, 15, 15, 16, 15, '^');      /* upper pit */
  box(g7, 27, 19, 28, 19, '=');
  box(g7, 31, 19, 32, 19, '=');
  write(g7, OX7, OY7);
  def.solid = '#gq';

  /* ── entities and decor ─────────────────────────────────────────────── */
  function inZone(e, z) { return e.x >= z.x && e.x < z.x + 40 && e.y >= z.y && e.y < z.y + 24; }
  var uid = 0;
  function ent(t, ox, oy, x, y, o?) {
    var v: any = { t: t, x: ox + x, y: oy + y, t0: 0, dead: false, solid: false }, k;
    for (k in o || {}) v[k] = o[k];
    v.id = 'rm:' + t + ':' + (++uid);
    def.entities.push(v); return v;
  }
  var kept: any = {}, plaques: any = {};
  def.entities = def.entities.filter(function (e) {
    if (!inZone(e, Z5) && !inZone(e, Z7)) return true;
    var z = inZone(e, Z5) ? 5 : 7;
    if (e.t === 'brazier' || e.t === 'magegate' || e.t === 'sign' || e.t === 'bench' || e.t === 'pot') (kept[z + e.t] = kept[z + e.t] || []).push(e);
    if (e.t === 'dgnsecret') kept[z + 'secret'] = e;
    if (e.t === 'dgnplaque') (plaques[z] = plaques[z] || []).push(e);
    return false;
  });
  function move(e, ox, oy, x, y) { if (e) { e.x = ox + x; e.y = oy + y; def.entities.push(e); } }
  function spread(list, ox, oy, at) { var i; for (i = 0; list && i < list.length; i++) move(list[i], ox, oy, at[i % at.length][0], at[i % at.length][1]); }
  spread(kept['5brazier'], OX5, OY5, [[18, 20]]);
  spread(kept['5magegate'], OX5, OY5, [[20, 20]]);
  spread(kept['5sign'], OX5, OY5, [[7, 20]]);
  spread(kept['5bench'], OX5, OY5, [[23, 20]]);
  spread(kept['5pot'], OX5, OY5, [[16, 20]]);
  move(kept['5secret'], OX5, OY5, 34, 20);
  spread(plaques[5], OX5, OY5, [[3, 4], [21, 11], [13, 20], [33, 12], [29, 20], [16, 4]]);
  spread(kept['7brazier'], OX7, OY7, [[4, 20], [20, 14], [34, 20]]);
  spread(kept['7pot'], OX7, OY7, [[6, 20]]);
  move(kept['7secret'], OX7, OY7, 9, 11);
  spread(plaques[7], OX7, OY7, [[3, 20], [6, 14], [12, 20], [22, 14], [25, 20], [8, 20]]);

  var i, j;
  for (j = 0; j < 3; j++) ent('rmLamp', OX5, OY5, 10 + j, 5, { g: 'A', i: j, home: OY5 + 5, to: OY5 + 19, solid: true });
  for (j = 0; j < 3; j++) ent('rmLamp', OX5, OY5, 24 + j, 13, { g: 'B', i: j, home: OY5 + 13, to: OY5 + 19, solid: true });
  for (j = 0; j < 3; j++) ent('rmLamp', OX5, OY5, 21 + j, 9, { g: 'C', i: j, home: OY5 + 9, to: OY5 + 5, solid: true });
  ent('crumble', OX5, OY5, 17, 10, { solid: true }); ent('crumble', OX5, OY5, 18, 10, { solid: true });
  for (j = 1; j <= 4; j++) ent('rmBar', OX5, OY5, 13, j, { g: 'lib', solid: true });
  for (j = 18; j <= 20; j++) ent('rmBar', OX7, OY7, 36, j, { g: 'd7', solid: true });
  [[15, 12], [16, 12], [17, 12]].forEach(function (p) { ent('coin', OX5, OY5, p[0], p[1]); });
  [[9, 14], [17, 11], [21, 12]].forEach(function (p) { ent('coin', OX7, OY7, p[0], p[1]); });

  def.decor = def.decor.filter(function (d) { return !inZone(d, Z5) && !inZone(d, Z7); });
  function dec(k, ox, oy, x, y, f) { def.decor.push({ k: k, x: ox + x, y: oy + y, f: f }); }
  function lantern(ox, oy, x, top, y, f) { var j; for (j = top; j < y; j++) dec('c', ox, oy, x, j, f); dec('L', ox, oy, x, y, f); }
  lantern(OX5, OY5, 2, 1, 2, 'B'); lantern(OX5, OY5, 19, 6, 8, 'B'); lantern(OX5, OY5, 34, 1, 8, 'B'); lantern(OX5, OY5, 14, 14, 16, 'B'); lantern(OX5, OY5, 29, 1, 3, 'B');
  [[7, 20], [19, 20], [21, 20], [14, 4], [33, 16], [35, 12]].forEach(function (p) { dec('w', OX5, OY5, p[0], p[1], 'B'); });
  dec('b', OX5, OY5, 9, 7, 'B'); dec('b', OX5, OY5, 30, 2, 'B');
  lantern(OX7, OY7, 6, 9, 11, 'G'); lantern(OX7, OY7, 12, 17, 17, 'G'); lantern(OX7, OY7, 18, 8, 8, 'G'); lantern(OX7, OY7, 28, 9, 11, 'G'); lantern(OX7, OY7, 33, 9, 10, 'G');
  [[2, 20], [8, 20], [8, 11], [23, 14], [24, 20], [35, 20]].forEach(function (p) { dec('w', OX7, OY7, p[0], p[1], 'G'); });
  dec('b', OX7, OY7, 26, 9, 'G'); dec('b', OX7, OY7, 31, 9, 'G');

  /* the three shipped gunners in d7 give way to the caged ones below */
  for (i = def.spawners.length - 1; i >= 0; i--) if (def.spawners[i].zone === 'd7' || def.spawners[i].zone === 'd5') def.spawners.splice(i, 1);
  Z5.spawn = { x: OX5 + 5, y: OY5 + 4 }; Z7.spawn = { x: OX7 + 3, y: OY7 + 20 };

  /* ── state ──────────────────────────────────────────────────────────── */
  var S: any = null, clock = 0, room = '';
  function save(k, v) { if (NEU.save && NEU.save.flag && !P.replaying()) NEU.save.flag(k, v); }
  function got(k) { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged(k)); }
  function J(tier, x?, y?, col?, n?) { if (NEU.juice) { NEU.juice.hit(tier); if (x != null && NEU.juice.burst) NEU.juice.burst(x, y, n || 10, col || BONE, 120); } }
  function sfx(k, v?) { if (NEU.sfx && NEU.sfx[k]) NEU.sfx[k](v); }
  function wx7(x) { return (OX7 + x) * T; }
  function wy7(y) { return (OY7 + y) * T; }
  function gunner(k, x, y, sheet) { return { k: k, x: wx7(x), y: wy7(y), s: sheet, st: 'wait', t: 0.6, tx: 0, ty: 0, path: null, kick: 0 }; }
  function each(t, fn) { var L = P.level0(), i; for (i = 0; i < L.entities.length; i++) if (L.entities[i].t === t) fn(L.entities[i]); }
  function bars(g, open) { each('rmBar', function (e) { if (e.g === g) e.dead = open; }); }
  function reset() {
    var x, y, L = P.level0();
    /* bricks come back: grid, cel cells and the baked chunk */
    var g = L.grid.slice(), row;
    for (y = 0; y < 24; y++) {
      row = g[OY7 + y];
      for (x = 0; x < 40; x++) if (g7[y][x] === 'q' && row.charAt(OX7 + x) !== 'q') {
        row = row.substring(0, OX7 + x) + 'q' + row.substring(OX7 + x + 1);
        if (P.celOn()) NEU.cel.setCell(OX7 + x, OY7 + y, 'A');
      }
      g[OY7 + y] = row;
    }
    L.grid = g; P.dropChunks();
    S = {
      lamps: { A: { v: 0, idle: 0, on: false }, B: { v: 0, idle: 0, on: false }, C: { v: 0, idle: 0, on: false, fired: false } },
      guns: [gunner('low', 22.5, 18.4, 'dgSniper'), gunner('high', 22.6, 13.5, 'dgSniper'), gunner('east', 35.4, 17.6, 'dgSniper'), gunner('bomb', 24.6, 10.6, 'dgCommando')],
      shots: [], bombs: [], pal: null, card: 2.6, name: '', lit: got('dgn_rm_lib') ? 1 : 0, ripple: 0, heart: got('dgn_heart_4'), cache: got('dgn_cache_37,111')
    };
    each('rmLamp', function (e) { e.y = e.home; });
    bars('lib', got('dgn_rm_lib')); bars('d7', got('dgn_d7_stand'));
  }

  /* ── lamps: the one new verb ────────────────────────────────────────── */
  function lampTiles(g) { var out = []; each('rmLamp', function (e) { if (e.g === g) out.push(e); }); return out; }
  function riding(es) {
    var h = P.hero(), y = es[0].y * T;
    return h.onGround && Math.abs(h.y - y) <= 5 && h.x + 8 > es[0].x * T && h.x - 8 < (es[0].x + 3) * T;
  }
  function lampTick(g, dt) {
    var es = lampTiles(g), l = S.lamps[g], on = riding(es), y = l.y == null ? es[0].y : l.y, target = es[0].home, sp = 3, k;
    if (on && !l.on) { sfx(g === 'C' ? 'tick' : 'snap'); J('small', (es[0].x + 1.5) * T, es[0].y * T, '#8A8598', 6); }
    l.on = on; l.idle = on ? 0 : l.idle + dt;
    if (g === 'C') {
      if (l.fired) { target = es[0].to; sp = 11; if (l.idle > 2.5) l.fired = false; }
    } else if (on || l.idle < 0.5) { target = on ? es[0].to : y; sp = g === 'A' ? 4 : 2.6; }
    var was = y;
    y = y < target ? Math.min(target, y + sp * dt) : Math.max(target, y - sp * dt);
    l.y = y;
    if (was !== y && y === target && target !== es[0].home) { J('small', (es[0].x + 1.5) * T, (y + 1) * T, BONE, 8); sfx('locked'); }
    for (k = 0; k < es.length; k++) es[k].y = Math.round(y * 8) / 8;
  }

  /* ── gunfire ────────────────────────────────────────────────────────── */
  function solidAt(px, py) {
    var tx = Math.floor(px / T), ty = Math.floor(py / T);
    if (P.solid(tx, ty)) return true;
    var G = def.gate7;
    return !!G && !G[0].dead && tx === G[0].x && ty >= G[0].y && ty < G[0].y + 3;
  }
  function palHit(px, py) { var p = S.pal; return !!p && !p.dead && Math.abs(px - p.x) < 14 && py > p.y - 44 && py < p.y; }
  function ray(x, y, ax, ay) {
    var d = Math.sqrt((ax - x) * (ax - x) + (ay - y) * (ay - y)) || 1, dx = (ax - x) / d, dy = (ay - y) / d, n;
    for (n = 16; n < 900; n += 3) {
      var px = x + dx * n, py = y + dy * n;
      if (palHit(px, py)) return { x: px, y: py, dx: dx, dy: dy, pal: true, brick: false };
      if (solidAt(px, py)) return { x: px, y: py, dx: dx, dy: dy, pal: false, brick: P.cell(Math.floor(px / T), Math.floor(py / T)) === 'q' };
    }
    return { x: x + dx * 900, y: y + dy * 900, dx: dx, dy: dy, pal: false, brick: false };
  }
  /* what one bullet takes out: the hit column and the next, three tall */
  function chunkOf(px, py, dx) {
    var tx = Math.floor(px / T), ty = Math.floor(py / T), out = [], a, b, s = dx < 0 ? -1 : 1;
    for (a = 0; a < 2; a++) for (b = -1; b <= 1; b++) if (P.cell(tx + a * s, ty + b) === 'q') out.push([tx + a * s, ty + b]);
    return out;
  }
  function smash(list) {
    var L = P.level0(), g = L.grid.slice(), k, x, y;
    if (!list.length) return;
    for (k = 0; k < list.length; k++) {
      x = list[k][0]; y = list[k][1];
      g[y] = g[y].substring(0, x) + '.' + g[y].substring(x + 1);
      if (P.celOn()) NEU.cel.setCell(x, y, '');
      if (NEU.juice && NEU.juice.burst) NEU.juice.burst((x + 0.5) * T, (y + 0.5) * T, 7, k & 1 ? '#5E8A72' : '#9BB8A4', 130);
    }
    L.grid = g; P.dropChunks(); J('medium'); sfx('snap');
  }
  function hurt(dir) { P.hurt(1, dir); }
  function gunActive(q) {
    var h = P.hero(), x = h.x / T - OX7, y = h.y / T - OY7;
    if (x < 0 || x > 37 || y < 8 || y > 21.5) return false;
    var p = S.pal;
    if (q.k === 'low') return x < 22 && y > 16.2 && !p;
    if (q.k === 'high') return x < 22 && y <= 16.2 && x > 6.8 && !p;
    if (!p || p.dead || p.t < 0) return false;
    return q.k === 'east' ? true : p.hp <= 2;
  }
  function gunTick(q, dt) {
    var h = P.hero(), aimY = h.y - 11, mx = q.x, my = q.y;
    q.kick = Math.max(0, q.kick - dt);
    if (!gunActive(q)) { q.st = 'wait'; q.t = q.k === 'bomb' ? 1.6 : 0.6; q.path = null; return; }
    q.t -= dt;
    if (q.st === 'wait') { if (q.t <= 0) { q.st = 'aim'; q.t = q.k === 'bomb' ? 0.5 : AIM; sfx('tick'); } return; }
    if (q.k === 'bomb') {
      if (q.st === 'aim') { q.tx = h.x; q.ty = wy7(21); if (q.t <= 0) { q.st = 'wait'; q.t = 3.2; q.kick = 0.2; S.bombs.push({ x: q.tx, y: q.ty, t: 1.0, x0: mx, y0: my }); sfx('whoosh'); } }
      return;
    }
    if (q.st === 'aim') {
      q.tx = h.x; q.ty = aimY; q.path = ray(mx, my, q.tx, q.ty);
      if (q.t <= 0) { q.st = 'lock'; q.t = LOCK; sfx('locked'); }
      return;
    }
    q.path = ray(mx, my, q.tx, q.ty);
    if (q.t <= 0) {
      S.shots.push({ x: mx + q.path.dx * 14, y: my + q.path.dy * 14, dx: q.path.dx, dy: q.path.dy, age: 0 });
      q.st = 'wait'; q.t = q.k === 'east' ? 1.1 : RELOAD; q.kick = 0.18; q.path = null; J('small', mx + (h.x < mx ? -14 : 14), my, EMBER, 8); sfx('hit', 0.6);
    }
  }
  function shotTick(dt) {
    var i, s, n, h = P.hero(), gone;
    for (i = S.shots.length - 1; i >= 0; i--) {
      s = S.shots[i]; gone = false; s.age += dt;
      for (n = 0; n < 6 && !gone; n++) {
        s.x += s.dx * 4; s.y += s.dy * 4;   /* 1440 px/s */
        if (palHit(s.x, s.y)) { palShot(s.x, s.y, s.dx > 0 ? 1 : -1); gone = true; }
        else if (h.inv <= 0 && !(h.dead > 0) && Math.abs(h.x - s.x) < 9 && s.y > h.y - 22 && s.y < h.y) { hurt(s.dx > 0 ? 1 : -1); gone = true; }
        else if (solidAt(s.x, s.y)) {
          var hole = chunkOf(s.x, s.y, s.dx);
          if (hole.length) smash(hole); else if (NEU.juice && NEU.juice.burst) NEU.juice.burst(s.x - s.dx * 4, s.y - s.dy * 4, 6, '#9A98A8', 90);
          gone = true;
        }
      }
      if (gone || s.age > 1) S.shots.splice(i, 1);
    }
    for (i = S.bombs.length - 1; i >= 0; i--) {
      s = S.bombs[i]; s.t -= dt;
      if (s.t > 0) continue;
      J('large', s.x, s.y - 8, EMBER, 24); sfx('hit', 1);
      if (Math.abs(h.x - s.x) < 34 && h.y > s.y - 40) hurt(h.x < s.x ? -1 : 1);
      if (S.pal && !S.pal.dead && Math.abs(S.pal.x - s.x) < 40) palShot(S.pal.x, S.pal.y - 24, S.pal.x < s.x ? -1 : 1);
      S.bombs.splice(i, 1);
    }
  }

  var SLAM = 0.6, SLAM_R = 46;
  /* ── the Paladin: only their fire hurts him, and only while he is off guard ── */
  function palStart() {
    S.pal = { x: wx7(31), y: wy7(21), hp: 4, t: -1.1, face: -1, stun: 0, cd: 2.4, brace: 0, wind: 0, hx: 0, hy: 0, ham: null, flash: 0, walk: 0, guard: 0, dead: false, fade: 1, near: 0, slam: 0 };
    J('large', wx7(31), wy7(19), BONE, 16); sfx('stinger');
  }
  function threatened(p) {
    var i, q;
    for (i = 0; i < S.guns.length; i++) { q = S.guns[i]; if (q.st === 'lock' && q.path && q.path.pal) return q; }
    for (i = 0; i < S.bombs.length; i++) if (Math.abs(S.bombs[i].x - p.x) < 40) return { x: p.x, bomb: true };
    return null;
  }
  function palShot(x, y, dir) {
    var p = S.pal;
    if (p.guard > 0) { sfx('locked'); J('small', x, y, '#FFE8A0', 14); S.word = { x: p.x, y: p.y - 56, s: 'blocked', t: 0.8 }; return; }
    p.hp--; p.flash = 0.2; p.stun = 0.7; p.wind = 0; p.slam = 0; p.x += dir * 6; J(p.hp <= 0 ? 'huge' : 'large', x, y, BONE, 22); sfx('hit', 1);
    if (p.hp <= 0) {
      p.dead = true; S.shots.length = 0; S.bombs.length = 0; save('dgn_d7_stand', 1); bars('d7', true); sfx('rise');
      if (NEU.save && NEU.save.addCoins && !P.replaying()) NEU.save.addCoins(10);
    } else if (p.hp === 2) { S.word = { x: p.x, y: p.y - 56, s: '* the other cage wakes.', t: 1.6 }; sfx('stinger'); }
  }
  function palTick(dt) {
    var p = S.pal, h = P.hero(), dx;
    if (!p) return;
    if (p.dead) { p.fade = Math.max(0, p.fade - dt); return; }
    p.t += dt; p.flash = Math.max(0, p.flash - dt); p.stun = Math.max(0, p.stun - dt); p.brace = Math.max(0, p.brace - dt);
    dx = h.x - p.x;
    var th = p.stun <= 0 && p.t > 0 ? threatened(p) : null;
    p.guard = th ? 1 : 0;
    if (p.ham) {
      var a = p.ham; a.t += dt;
      var k = a.t < 0.55 ? a.t / 0.55 : Math.max(0, 1 - (a.t - 0.55) / 0.55);
      a.x = p.x + (a.tx - p.x) * k; a.y = p.y - 26 + (a.ty - p.y + 26) * k;
      if (Math.abs(h.x - a.x) < 16 && Math.abs(h.y - 11 - a.y) < 18) hurt(h.x < a.x ? -1 : 1);
      if (a.t > 1.1) p.ham = null;
    }
    if (p.t < 0) return;
    /* stay at his side and the hammer comes down there: ring on the floor first, jump it or back off */
    if (p.slam > 0) {
      p.slam -= dt;
      if (p.slam <= 0) {
        p.slam = 0; J('medium', p.x, p.y - 4, '#FFD070', 18); sfx('hit', 1);
        if (Math.abs(h.x - p.x) < SLAM_R && h.y > p.y - 14 && h.inv <= 0) hurt(h.x < p.x ? -1 : 1);
      }
    } else if (p.stun <= 0 && !p.ham && !(p.wind > 0)) {
      p.near = Math.abs(dx) < SLAM_R && Math.abs(h.y - p.y) < 40 ? p.near + dt : 0;
      if (p.near > 1.4) { p.near = 0; p.slam = SLAM; sfx('tick'); }
    }
    if (p.slam > 0) p.face = dx < 0 ? -1 : 1;
    else if (p.stun > 0 || th) { if (th) p.face = th.bomb ? p.face : (th.x > p.x ? 1 : -1); }
    else if (p.wind > 0) { p.wind -= dt; if (p.wind <= 0) { p.ham = { t: 0, x: p.x, y: p.y - 26, tx: p.hx, ty: p.hy }; p.cd = p.hp <= 2 ? 2.4 : 3.4; sfx('whoosh'); } }
    else {
      p.face = dx < 0 ? -1 : 1;
      if (Math.abs(dx) > 22) { var v = (p.hp <= 2 ? 62 : 44) * dt * p.face; p.x = Math.max(wx7(24) + 14, Math.min(wx7(36) - 14, p.x + v)); p.walk += Math.abs(v); }
      p.cd -= dt;
      if (p.cd <= 0 && !p.ham && Math.abs(dx) > 40) { p.wind = 0.7; p.hx = h.x; p.hy = h.y - 11; sfx('tick'); }
    }
    if (p.stun <= 0 && h.inv <= 0 && Math.abs(h.x - p.x) < 18 && h.y > p.y - 40) hurt(h.x < p.x ? -1 : 1);
  }

  /* ── swings ─────────────────────────────────────────────────────────── */
  function swing(h, down) {
    var hits = 0, p = S.pal, x = h.x + h.face * 18;
    if (p && !p.dead && Math.abs(x - p.x) < 30 && h.y > p.y - 48 && h.y - 22 < p.y) {
      /* one stagger, then he plants his feet: mashing the axe does nothing, timing it to the lock does */
      if (p.brace <= 0) {
        p.stun = 0.85; p.brace = 2.2; p.guard = 0; p.wind = 0; p.slam = 0; p.flash = 0.12; p.x = Math.max(wx7(24) + 14, Math.min(wx7(36) - 14, p.x + h.face * 12));
        S.word = { x: p.x, y: p.y - 56, s: 'staggered', t: 0.7 }; sfx('snap');
      } else { S.word = { x: p.x, y: p.y - 56, s: 'braced', t: 0.6 }; sfx('locked'); }
      hits++;
    }
    var c = S.lamps.C;
    if (!c.fired && c.on) { c.fired = true; c.idle = 0; hits++; J('large', (OX5 + 22.5) * T, (OY5 + 9) * T, EMBER, 20); sfx('rise'); }
    if (!got('dgn_rm_lib') && Math.abs(h.x - (OX5 + 18.5) * T) < 34 && Math.abs(h.y - (OY5 + 5) * T) < 20) {
      save('dgn_rm_lib', 1); bars('lib', true); hits++; J('huge', (OX5 + 13.5) * T, (OY5 + 3) * T, VIO, 30); sfx('rise');
    }
    return hits;
  }

  /* ── the step ───────────────────────────────────────────────────────── */
  function zoneName() { var h = P.hero(), z = def.zoneAt(h.x, h.y - 11); return z ? z.id : ''; }
  function tick(dt) {
    var L = P.level0(), h = P.hero(), z = zoneName(), i;
    if (!S) return;
    clock += dt;
    if (z === 'd5' || z === 'd7') calm(z === 'd5' ? Z5 : Z7);
    if (z !== room) { room = z; if (z === 'd5' || z === 'd7') { S.card = 2.6; S.name = z === 'd5' ? 'the drowned library' : 'the firing line'; } ui(); }
    S.card = Math.max(0, S.card - dt); S.lit = got('dgn_rm_lib') ? Math.min(1, S.lit + dt * 0.7) : 0;
    if (S.word && (S.word.t -= dt) <= 0) S.word = null;
    if (z === 'd5') {
      L.spawn = Z5.spawn;
      lampTick('A', dt); lampTick('B', dt); lampTick('C', dt);
      if (!S.heart && Math.abs(h.x - (OX5 + 15.5) * T) < 14 && Math.abs(h.y - (OY5 + 5) * T) < 26) {
        S.heart = true; save('dgn_heart_4', 1); L.hp += 1; h.hp = L.hp; J('huge', h.x, h.y - 20, '#FF6A8A', 26); sfx('heart');
        S.word = { x: h.x, y: h.y - 40, s: '* one more heart. it was waiting.', t: 2.4 };
      }
    }
    if (z === 'd7') {
      var lx = h.x / T - OX7;
      L.spawn = lx > 24 || got('dgn_d7_stand') ? { x: OX7 + 24, y: OY7 + 20 } : Z7.spawn;
      if (!S.pal && lx > 24.6 && h.onGround && !got('dgn_d7_stand')) palStart();
      for (i = 0; i < S.guns.length; i++) gunTick(S.guns[i], dt);
      shotTick(dt); palTick(dt);
      if (!S.cache && h.x < wx7(10) && h.y < wy7(12.5) && h.y > wy7(10)) {
        S.cache = true; save('dgn_cache_37,111', 1); if (NEU.save && NEU.save.addCoins && !P.replaying()) NEU.save.addCoins(5);
        J('large', h.x, h.y - 16, '#FFD36A', 24); sfx('heart'); S.word = { x: h.x + 24, y: h.y - 34, s: '* five coins. he dug them up for you.', t: 2.4 };
      }
    }
  }

  /* the neighbours cannot shoot through the walls into these rooms */
  function calm(Z) {
    var F = NEU.dgnFoes, i, f, s;
    if (!F) return;
    for (i = F.foes.length - 1; i >= 0; i--) { f = F.foes[i]; if (f.d.ai === 'caster') { f.t = Math.max(f.t, 1.8); f.mark = null; f.path = null; } else if (f.d.ai === 'ranged') { f.t = -1; f.aim = null; } }
    for (i = F.shots.length - 1; i >= 0; i--) { s = F.shots[i]; if (s.x > (Z.x - 1) * T && s.x < (Z.x + 41) * T && s.y > Z.y * T && s.y < (Z.y + 24) * T) F.shots.splice(i, 1); }
  }

  /* ── art, baked once at 1x ──────────────────────────────────────────── */
  function h01(a, b, c?) { return P.hash(a, b, c || 0); }
  function bookcase(w, h, seed) {
    return P.spr('rm_case_' + w + 'x' + h + '_' + seed, w, h, function (R) {
      var y, x, bw, bh, n = 0, col;
      var SPINE = [['#3A2440', '#5C3A66'], ['#4A1822', '#722838'], ['#1E2A44', '#30446A'], ['#2E3424', '#4A5238'], ['#5A5048', '#8A7E70'], ['#30202A', '#4A3240']];
      R(0, 0, w, h, INK); R(1, 1, w - 2, h - 1, '#15101C');
      for (y = 4; y + 15 <= h; y += 16) {
        for (x = 4; x < w - 6; x += bw + 1) {
          n++; bw = 2 + ((h01(seed, n, 1) * 4) | 0); bh = 7 + ((h01(seed, n, 2) * 5) | 0);
          if (x + bw > w - 4) break;
          var r = h01(seed, n, 3);
          if (r < 0.08) { bw += 3; continue; }
          if (r < 0.115 && x + 8 < w - 4) { R(x, y + 7, 7, 5, '#B8AD9A'); R(x + 1, y + 6, 5, 1, '#D8CFBC'); R(x + 1, y + 9, 2, 2, INK); R(x + 4, y + 9, 2, 2, INK); R(x + 2, y + 12, 3, 1, '#8A8072'); bw = 8; continue; }
          col = SPINE[(h01(seed, n, 4) * SPINE.length) | 0];
          if (r > 0.94) { R(x, y + 12 - 3, bh, 3, col[0]); R(x, y + 9, bh, 1, col[1]); bw = bh; continue; }
          R(x, y + 13 - bh, bw, bh, col[0]); R(x, y + 13 - bh, 1, bh, col[1]); R(x, y + 15 - bh, bw, 1, '#8A7648');
          if (bw > 3) R(x + 1, y + 18 - bh, bw - 2, 1, col[1]);
        }
        R(2, y + 13, w - 4, 1, '#6A5240'); R(2, y + 14, w - 4, 2, '#3A2A24'); R(2, y + 16, w - 4, 1, INK);
      }
      R(0, 0, 3, h, '#2A1E1E'); R(1, 0, 1, h, '#5A4436'); R(w - 3, 0, 3, h, '#241A1A'); R(w - 2, 0, 1, h, '#453228');
      R(0, 0, w, 3, '#3A2A24'); R(1, 1, w - 2, 1, '#7A5E48');
      for (x = 8; x < w - 8; x += 24) { R(x, 0, 6, 2, '#8A7648'); R(x + 2, 2, 2, 1, '#B8A060'); }
      /* a water line: the drowned third */
      if (h > 60) for (x = 3; x < w - 3; x += 2) R(x, h - 22 + ((h01(seed, x, 9) * 3) | 0), 2, 1, '#2C4A5A');
    });
  }
  function chandSpr() {
    return P.spr('rm_chand', 54, 22, function (R) {
      var x;
      R(3, 6, 48, 6, INK); R(4, 7, 46, 4, '#4A4456'); R(4, 7, 46, 1, '#8E86A0'); R(4, 10, 46, 1, '#2A2634');
      for (x = 7; x < 48; x += 8) { R(x, 8, 2, 2, '#B8A060'); }
      R(10, 12, 34, 3, INK); R(12, 12, 30, 2, '#332E40');
      R(16, 15, 22, 2, INK); R(24, 17, 6, 3, '#4A4456'); R(26, 20, 2, 2, '#B892FF');
      for (x = 8; x <= 44; x += 12) { R(x - 1, 0, 5, 7, INK); R(x, 1, 3, 5, '#D8CFBC'); R(x + 2, 1, 1, 5, '#8A8072'); R(x, 6, 3, 1, '#B8A060'); }
      for (x = 2; x <= 50; x += 48) { R(x, 9, 2, 8, '#6A6478'); R(x - 1, 17, 4, 3, '#8E86A0'); }
    });
  }
  function cageSpr() {
    return P.spr('rm_cage', 40, 52, function (R) {
      var x;
      R(0, 0, 40, 5, INK); R(1, 1, 38, 2, '#5A5466'); R(1, 3, 38, 1, '#332E40');
      R(0, 46, 40, 6, INK); R(1, 47, 38, 2, '#6A6478'); R(3, 49, 34, 2, '#2A2634');
      for (x = 2; x <= 36; x += 17) { R(x, 4, 3, 43, INK); R(x + 1, 4, 1, 43, '#7A7488'); }
      for (x = 3; x < 38; x += 8) R(x, 1, 2, 2, '#B8A060');
    });
  }
  function barSpr() {
    return P.spr('rm_bar', 16, 16, function (R) {
      var x;
      for (x = 2; x <= 11; x += 9) { R(x, 0, 4, 16, INK); R(x + 1, 0, 2, 16, '#6A6478'); R(x + 1, 0, 1, 16, '#A8A0B8'); }
      R(0, 6, 16, 4, INK); R(0, 7, 16, 2, '#4A4456'); R(2, 7, 2, 2, '#B8A060'); R(11, 7, 2, 2, '#B8A060');
    });
  }
  function leverSpr(on) {
    return P.spr('rm_lever' + on, 20, 24, function (R) {
      R(3, 16, 14, 8, INK); R(4, 17, 12, 6, '#4A4456'); R(4, 17, 12, 1, '#8E86A0');
      var i; for (i = 0; i < 12; i++) R((on ? 9 + (i >> 1) : 9 - (i >> 1)), 16 - i, 3, 1, INK), R((on ? 10 + (i >> 1) : 10 - (i >> 1)), 16 - i, 1, 1, '#B8A060');
      var x = on ? 13 : 1; R(x, 1, 6, 6, INK); R(x + 1, 2, 4, 4, on ? VIO : BLOOD); R(x + 1, 2, 2, 1, BONE);
    });
  }
  P._kinds.rmLamp = { draw: function (c, px, py, e) {
    if (e.i !== 0) return;
    var y, top = (e.g === 'C' ? OY5 + 1 : OY5 + 1) * T - e.y * T + py, x = px + 24, fl;
    for (y = py - 14; y > top; y -= 5) { c.fillStyle = INK; c.fillRect(x - 2, y - 1, 5, 5); c.fillStyle = (y & 1) ? '#8E86A0' : '#5A5466'; c.fillRect(x - 1, y, (((y / 5) | 0) & 1) ? 3 : 1, 3); }
    for (y = 0; y < 2; y++) {   /* two stays from the chain to the ring */
      for (fl = 0; fl <= 10; fl++) { c.fillStyle = '#5A5466'; c.fillRect((x + (y ? 1 : -1) * fl * 2.2) | 0, py - 14 + ((fl * 1.4) | 0), 2, 2); }
    }
    c.drawImage(chandSpr().cv, px - 3, py - 3);
    for (fl = 0; fl < 4; fl++) {
      var fx = px + 5 + fl * 12, f = P.reduced() ? 0 : ((clock * 7 + fl * 1.7) | 0) & 1;
      P.glow(c, fx + 1, py - 6, 16, EMBER, 0.22);
      c.fillStyle = '#FF7A20'; c.fillRect(fx, py - 7 - f, 3, 4 + f); c.fillStyle = '#FFE8B0'; c.fillRect(fx + 1, py - 6 - f, 1, 3);
    }
    if (e.g === 'C') {   /* the pin that holds the counterweight: a red-tied latch begging for the axe */
      var lx = px + 50, ly = py - 14;
      c.fillStyle = INK; c.fillRect(lx - 1, ly - 1, 8, 12); c.fillStyle = S && S.lamps.C.fired ? '#5A5466' : '#B8A060'; c.fillRect(lx, ly, 6, 4); c.fillStyle = BLOOD; c.fillRect(lx + 2, ly + 4, 2, 6);
    }
  } };
  P._kinds.rmBar = { draw: function (c, px, py) { c.drawImage(barSpr().cv, px, py); } };

  /* big furniture behind the hero */
  var CASES = [[2, 8, 3, 13, 1], [14, 14, 5, 7, 2], [24, 16, 3, 5, 3], [28, 7, 3, 14, 4], [31, 6, 5, 11, 5], [31, 18, 5, 3, 6], [8, 17, 4, 4, 7]];
  function behind(c, cx, cy) {
    var i, q, x, y;
    if (!S) return;
    for (i = 0; i < CASES.length; i++) {
      q = CASES[i]; x = (OX5 + q[0]) * T - cx; y = (OY5 + q[1]) * T - cy;
      if (i === 5) continue;
      c.drawImage(bookcase(q[2] * T, q[3] * T, q[4]).cv, x, y);
      c.fillStyle = 'rgba(5,3,10,0.28)'; c.fillRect(x, y, q[2] * T, q[3] * T);
    }
    /* loose pages and a toppled stack in the flood */
    for (i = 0; i < 14; i++) {
      x = (OX5 + 3 + h01(i, 1) * 26) * T - cx + (P.reduced() ? 0 : Math.sin(clock * 0.7 + i) * 3); y = (OY5 + 20.45) * T - cy + (P.reduced() ? 0 : Math.sin(clock * 1.3 + i * 2) * 1.2);
      c.fillStyle = '#8A8072'; c.fillRect(x | 0, y | 0, 5, 2); c.fillStyle = '#C8BFAC'; c.fillRect(x | 0, (y | 0) - 1, 4, 1);
    }
    /* cache hoard */
    if (!S.cache) for (i = 0; i < 5; i++) { x = wx7(8) + 3 + i * 5 - cx; y = wy7(12) - 3 - (i & 1) * 3 - cy; c.fillStyle = INK; c.fillRect(x - 1, y - 2, 6, 5); c.fillStyle = '#C89A3A'; c.fillRect(x, y - 1, 4, 3); c.fillStyle = '#FFE08A'; c.fillRect(x, y - 1, 2, 1); }
  }
  /* cracked brick: loose pale stones around a wide black fissure, nothing like the sound wall */
  function crackSpr(v) {
    return P.spr('rm_crack' + v, 16, 16, function (R) {
      var STONES = [[[1, 1, 8, 6], [10, 1, 5, 9], [1, 8, 5, 7], [7, 11, 8, 4]], [[1, 1, 5, 9], [7, 1, 8, 5], [1, 11, 8, 4], [10, 7, 5, 8]], [[1, 2, 6, 5], [8, 1, 7, 7], [1, 8, 9, 7], [11, 9, 4, 6]]];
      var i, q, x = 6 + v * 2, step = [1, 1, 0, -1, -1, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, 0];
      R(0, 0, 16, 16, '#241C1C');
      for (i = 0; i < 4; i++) {
        q = STONES[v][i];
        R(q[0], q[1], q[2], q[3], i & 1 ? '#A8977A' : '#C9B896'); R(q[0], q[1], q[2], 1, '#FFF0CC'); R(q[0], q[1], 1, q[3] - 1, '#E0D0AC'); R(q[0], q[1] + q[3] - 1, q[2], 1, '#6A5A46');
      }
      for (i = 0; i < 16; i++) { x += step[(i + v * 5) % 16]; R(x - 1, i, 3, 1, INK); if (i === 4) R(x - 5, i + 1, 4, 1, INK); if (i === 11) R(x + 2, i - 1, 4, 1, INK); }
    });
  }
  function brickArt(c, cx, cy) {
    var x, y;
    for (y = OY7; y < OY7 + 24; y++) for (x = OX7; x < OX7 + 40; x++)
      if (P.cell(x, y) === 'q') c.drawImage(crackSpr((h01(x, y, 4) * 3) | 0).cv, x * T - cx, y * T - cy);
  }
  function front(c, cx, cy) {
    var i, q, x, y, p, Lk = NEU.dungeonLook, h = P.hero();
    brickArt(c, cx, cy);
    /* the false bookcase: thins out when you step into the nook */
    var inNook = h.x > (OX5 + 30.6) * T && h.y > (OY5 + 18) * T && h.x < (OX5 + 36) * T && h.y <= (OY5 + 21) * T + 1;
    S.nook = S.nook == null ? 1 : S.nook + ((inNook ? 0.22 : 1) - S.nook) * 0.15;
    for (i = 0; i < 4; i++) { q = S.guns[i]; x = q.x - cx; y = q.y - cy;
      var face = h.x > q.x, a = Math.atan2(q.ty - q.y, Math.abs(q.tx - q.x) || 1), fr = q.st === 'wait' ? 0 : Math.max(0, Math.min(4, Math.round(2 + a / 0.6)));
      var sw = i === 3 ? 60 : 68;
      c.fillStyle = 'rgba(5,3,10,0.7)'; c.fillRect(x - 17, y - 22, 34, 44);
      Lk.cut(c, q.s, 0, fr * 60, sw, 60, x - sw / 2 + (face ? -1 : 1) * q.kick * 20, y - 36, face);
      c.drawImage(cageSpr().cv, x - 20, y - 28);
      c.fillStyle = INK; c.fillRect(x - 1, y - 40, 3, 12); c.fillStyle = '#6A6478'; c.fillRect(x, y - 40, 1, 12);
    }
    p = S.pal;
    if (p && p.fade > 0) {
      var idx = p.stun > 0 ? 1 : p.wind > 0 || p.slam > 0 || p.guard ? 0 : 2 + (((p.walk / 8) | 0) % 12);
      c.globalAlpha = p.dead ? p.fade : p.t < 0 ? Math.min(1, 1 + p.t) : 1;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(p.x - cx - 14, p.y - cy - 2, 28, 3);
      Lk.cut(c, 'dgPaladin', 0, idx * 48, 66, 48, p.x - cx - 33 + (p.stun > 0 && !P.reduced() ? ((clock * 30) | 0) % 2 * 2 - 1 : 0), p.y - cy - 46, p.face > 0);
      c.globalAlpha = 1;
      if (p.guard) {   /* the tower shield, up and facing the muzzle */
        var sx = p.x - cx + p.face * 18 - 6, sy = p.y - cy - 40;
        c.fillStyle = INK; c.fillRect(sx - 1, sy - 1, 14, 40); c.fillStyle = '#8E86A0'; c.fillRect(sx, sy, 12, 34); c.fillRect(sx + 3, sy + 34, 6, 4);
        c.fillStyle = '#C8C0D8'; c.fillRect(sx + 1, sy + 1, 2, 30); c.fillStyle = '#B8A060'; c.fillRect(sx + 5, sy + 6, 2, 22); c.fillRect(sx + 2, sy + 12, 8, 2);
      }
    }
    if (S.pal && S.pal.ham) { var m = S.pal.ham; Lk.cut(c, 'dgHammer', 0, 0, 38, 38, m.x - cx - 19, m.y - cy - 19, false, P.reduced() ? 0 : m.t * 12); }
    /* lever on the gallery, the heart beside the grate */
    c.drawImage(leverSpr(got('dgn_rm_lib') ? 1 : 0).cv, (OX5 + 18) * T - cx - 2, (OY5 + 5) * T - cy - 24);
  }
  /* drawn over the light: the reward must read red from the door */
  function heartArt(c) {
    var x, y;
    if (S.heart) return;
    {
      var bob = P.reduced() ? 0 : Math.round(Math.sin(clock * 2.4) * 2);
      x = (OX5 + 15) * T ; y = (OY5 + 3) * T  + bob + 4;
      P.glow(c, x + 8, y + 7, 30, '#FF4A6E', 0.3);
      var HEART = P.spr('rm_heart', 18, 16, function (R) {
        R(2, 0, 5, 2, INK); R(11, 0, 5, 2, INK); R(0, 2, 18, 6, INK); R(2, 8, 14, 3, INK); R(4, 11, 10, 2, INK); R(6, 13, 6, 2, INK);
        R(2, 2, 6, 6, '#E8304A'); R(10, 2, 6, 6, '#E8304A'); R(8, 4, 2, 6, '#E8304A'); R(3, 8, 12, 2, '#B01838'); R(5, 10, 8, 2, '#8A0828'); R(7, 12, 4, 1, '#8A0828');
        R(3, 3, 3, 2, '#FFD0DC'); R(3, 5, 1, 2, '#FF8AA0');
      });
      c.drawImage(HEART.cv, x - 1, y);
      c.fillStyle = '#4A4456'; c.fillRect(x + 1, y + 20 - bob, 14, 4); c.fillStyle = '#8E86A0'; c.fillRect(x + 1, y + 20 - bob, 14, 1);
    }
  }
  /* over the hero: flood water and the false bookcase */
  function over(c, cx, cy) {
    var h = P.hero(), x = OX5 * T + 2 * T - cx, y = (OY5 + 20.5) * T - cy, w = 34 * T, k, still = P.reduced();
    if (!S) return;
    c.globalAlpha = 0.5; c.fillStyle = '#0E2436'; c.fillRect((OX5) * T - cx, y, 2 * T + w, 8); c.globalAlpha = 0.75;
    c.fillStyle = '#3A6078';
    for (k = 0; k < w; k += 18) c.fillRect((x + k + (still ? 0 : Math.sin(clock * 1.4 + k) * 3)) | 0, y | 0, 10, 1);
    c.fillStyle = '#8AB0C0';
    for (k = 9; k < w; k += 74) c.fillRect((x + k + (still ? 0 : (clock * 6) % 18)) | 0, (y + 3) | 0, 5, 1);
    if (h.y > (OY5 + 20) * T && h.y <= (OY5 + 21) * T + 2 && Math.abs(h.vx) > 20 && !still) { S.ripple = (S.ripple + 0.35) % 8; c.fillStyle = '#B8D0D8'; c.fillRect(h.x - cx - 10 - S.ripple, y - 1, 5, 1); c.fillRect(h.x - cx + 5 + S.ripple, y - 1, 5, 1); }
    c.globalAlpha = S.nook == null ? 1 : S.nook;
    c.drawImage(bookcase(5 * T, 3 * T, 6).cv, (OX5 + 31) * T - cx, (OY5 + 18) * T - cy);
    c.globalAlpha = 1;
  }
  /* above the light: everything that must read in the dark */
  function marks(c, cx, cy) {
    var i, q, n, d, k, p, h = P.hero(), still = P.reduced();
    c.save(); c.translate(-cx, -cy);
    /* cracked brick keeps its shape in the dark */
    if (room === 'd7') { c.globalAlpha = 0.8; brickArt(c, 0, 0); c.globalAlpha = 1; }
    for (i = 0; i < S.guns.length; i++) {
      q = S.guns[i];
      if (q.k === 'bomb') {
        if (q.st === 'aim') dashed(c, q.tx, q.ty - 2, 30, 0.45);
        continue;
      }
      if (!q.path || q.st === 'wait') continue;
      var lock = q.st === 'lock', ex = q.path.x, ey = q.path.y;
      d = Math.sqrt((ex - q.x) * (ex - q.x) + (ey - q.y) * (ey - q.y));
      for (n = 16; n < d; n += lock ? 3 : 10) {
        c.fillStyle = lock ? '#FF8AA0' : '#FF3A64';
        c.fillRect((q.x + q.path.dx * n - 1) | 0, (q.y + q.path.dy * n - 1) | 0, lock ? 4 : 3, lock ? 4 : 3);
      }
      if (q.path.brick) {   /* the bricks this shot will take: outlined before it fires */
        var hole = chunkOf(ex, ey, q.path.dx);
        for (k = 0; k < hole.length; k++) { c.fillStyle = lock ? BONE : 'rgba(232,220,200,0.55)'; var bx = hole[k][0] * T, by = hole[k][1] * T; c.fillRect(bx, by, 5, 1); c.fillRect(bx, by, 1, 5); c.fillRect(bx + 11, by + 15, 5, 1); c.fillRect(bx + 15, by + 11, 1, 5); }
      }
      c.fillStyle = '#FFFFFF'; c.fillRect((ex - 7) | 0, (ey - 1) | 0, 15, 3); c.fillRect((ex - 1) | 0, (ey - 7) | 0, 3, 15);
      if (lock) { c.fillRect((ex - 6) | 0, (ey - 6) | 0, 3, 1); c.fillRect((ex + 4) | 0, (ey + 6) | 0, 3, 1); }
    }
    for (i = 0; i < S.shots.length; i++) {
      q = S.shots[i];
      for (n = 0; n < 6; n++) { c.fillStyle = n < 2 ? '#FFFFFF' : n < 4 ? '#FFD070' : '#C4501C'; c.fillRect((q.x - q.dx * n * 5 - 2) | 0, (q.y - q.dy * n * 5 - 2) | 0, 5 - (n >> 1), 5 - (n >> 1)); }
    }
    for (i = 0; i < S.bombs.length; i++) {
      q = S.bombs[i]; k = 1 - q.t;
      dashed(c, q.x, q.y - 2, 34, 1);
      var bxx = q.x0 + (q.x - q.x0) * k, byy = q.y0 + (q.y - 6 - q.y0) * k - Math.sin(k * Math.PI) * 90;
      c.fillStyle = INK; c.fillRect(bxx - 5, byy - 5, 11, 11); c.fillStyle = '#8E86A0'; c.fillRect(bxx - 3, byy - 3, 7, 7); c.fillStyle = '#FF7A20'; c.fillRect(bxx - 1, byy - 8, 3, 3);
    }
    p = S.pal;
    if (p && !p.dead) {
      if (p.slam > 0) {   /* the floor he is about to hit: a ring, a filling bar and the hammer overhead */
        k = 1 - p.slam / SLAM;
        dashed(c, p.x, p.y - 3, SLAM_R, 1); dashed(c, p.x, p.y - 2, SLAM_R - 2, 1);
        c.fillStyle = 'rgba(255,122,46,0.3)'; c.fillRect(p.x - SLAM_R, p.y - 4, SLAM_R * 2, 4);
        c.fillStyle = 'rgba(255,122,46,0.55)'; c.fillRect(p.x - SLAM_R * k, p.y - 4, SLAM_R * 2 * k, 4);
        c.fillStyle = '#FFE8A0'; c.fillRect(p.x - 2, p.y - 78, 4, 12); c.fillRect(p.x - 2, p.y - 63, 4, 4);
      }
      if (p.wind > 0) { d = Math.sqrt((p.hx - p.x) * (p.hx - p.x) + (p.hy - p.y + 26) * (p.hy - p.y + 26)) || 1; for (n = 18; n < d; n += 9) { c.fillStyle = 'rgba(255,224,128,0.75)'; c.fillRect((p.x + (p.hx - p.x) * n / d) | 0, (p.y - 26 + (p.hy - p.y + 26) * n / d) | 0, 3, 3); } dashed(c, p.hx, p.hy, 14, 1); }
      for (n = 0; n < 4; n++) { c.fillStyle = INK; c.fillRect(p.x - 23 + n * 12, p.y - 56, 10, 6); c.fillStyle = n < p.hp ? BONE : '#3A3444'; c.fillRect(p.x - 22 + n * 12, p.y - 55, 8, 4); }
      if (p.brace > 0 && p.stun <= 0) { c.fillStyle = '#8E86A0'; c.fillRect(p.x - 23, p.y - 61, 46 * p.brace / 2.2, 2); }
      if (p.stun > 0) for (n = 0; n < 3; n++) { var a = (still ? 0 : clock * 6) + n * 2.1; c.fillStyle = '#FFE8A0'; c.fillRect(p.x + Math.cos(a) * 12, p.y - 64 + Math.sin(a) * 3, 2, 2); }
    }
    heartArt(c);
    say(0, c, S.word && S.word.s, S.word && S.word.x, S.word && S.word.y);
    if (S.lit > 0 && room === 'd5') for (n = 0; n < 16; n++) {   /* the lever: every lamp in the stacks answers */
      var mx = (OX5 + 3 + h01(n, 5) * 32) * T, my = (OY5 + 3 + h01(n, 6) * 16) * T - (still ? 0 : (clock * 8 + n * 37) % 24);
      c.globalAlpha = S.lit * 0.8; c.fillStyle = n & 1 ? VIO : EMBER; c.fillRect(mx | 0, my | 0, 2, 2); c.globalAlpha = 1;
    }
    var card = S.card > 0 && (room === 'd5' || room === 'd7') ? S.name : '';
    say(1, c, card, (room === 'd5' ? OX5 + 20 : OX7 + 20) * T, Math.max(cy + 40, (room === 'd5' ? OY5 - 0.3 : OY7 + 7.6) * T), Math.min(1, S.card));
    c.restore();
  }
  /* words are DOM: the pixel pass chews canvas letters, and the font fuses "fi" into one glyph */
  var caps: any[] = [], capK = 1;
  function say(i, c, s, x?, y?, a?) {
    var el = caps[i];
    if (!s) { if (el) el.style.display = 'none'; return; }
    if (!el) {
      el = caps[i] = document.createElement('div');
      el.style.cssText = 'position:fixed;z-index:77;pointer-events:none;white-space:nowrap;transform:translate(-50%,-100%);font:16px "Pixelify Sans",monospace;font-variant-ligatures:none;color:' + BONE + ';background:' + INK + ';padding:2px 8px';
      document.body.appendChild(el);
    }
    var m = c.getTransform();   /* HUD units; capK turns them into CSS px on the full-window canvas */
    el.textContent = s; el.style.display = ''; el.style.opacity = a == null ? '1' : String(a);
    el.style.left = Math.round((m.a * x + m.e) * capK) + 'px'; el.style.top = Math.round((m.d * y + m.f) * capK) + 'px';
  }
  function dashed(c, x, y, r, a) {
    var k; c.fillStyle = a < 1 ? 'rgba(255,122,46,0.5)' : '#FF7A2E';
    for (k = 0; k < 16; k += 1) c.fillRect((x + Math.cos(k * 0.3927) * r) | 0, (y + Math.sin(k * 0.3927) * r * 0.35) | 0, 4, 2);
  }

  /* ── hooks ──────────────────────────────────────────────────────────── */
  function chain(name, fn) { var prev = def[name]; def[name] = function (a, b, c, d) { var r = prev ? prev(a, b, c, d) : undefined; return fn(a, b, c, d, r); }; }
  chain('onOpen', function () {
    var L = P.level0();
    def.gate7 = L.entities.filter(function (e) { return e.t === 'rmBar' && e.g === 'd7'; });
    room = ''; reset();
    if (got('dgn_heart_4')) { L.hp += 1; P.hero().hp = L.hp; }
    ui();
  });
  chain('tick', tick);
  chain('draw', function (c, cx, cy) { if (S) front(c, cx, cy); });
  chain('hud', function (c, cx, cy) { if (S) { S.cx = cx; S.cy = cy; } });
  /* plat's level hud shares the lit layer; the screen hud does not, so telegraphs go there in world pixels */
  var prevPHud = P.hud;
  P.hud = function (c, L, view, now, a) {
    if (L && L.id === 'dgn' && S && S.cx != null) {
      var d = window.devicePixelRatio || 1, hs = Math.max(1, Math.round(d)) * Math.max(1, Math.round(Math.min(window.innerWidth, window.innerHeight) / 540));
      capK = hs / d; c.save(); c.scale(view.scale / hs, view.scale / hs); marks(c, S.cx, S.cy); c.restore();
    }
    if (prevPHud) prevPHud(c, L, view, now, a);
  };
  chain('swing', function (h, down, charged, d, hits) { return (hits || 0) + (S ? swing(h, down) : 0); });
  chain('lights', function (list) {
    var i;
    if (!S) return;
    ['A', 'B', 'C'].forEach(function (g) { var es = lampTiles(g); if (es.length) list.push(es[0].x + 1.5, es[0].y - 0.3, 1.25); });
    for (i = 0; i < S.shots.length; i++) list.push(S.shots[i].x / T, S.shots[i].y / T, 1);
    for (i = 0; i < 4; i++) list.push(S.guns[i].x / T, S.guns[i].y / T, 0.55);
    if (room === 'd5') list.push(OX5 + 15.5, OY5 + 3.5, S.heart ? 0.6 : 1);
    if (room === 'd5' && S.lit > 0) [[6, 12], [13, 9], [24, 6], [33, 9], [28, 18], [12, 17]].forEach(function (p) { list.push(OX5 + p[0], OY5 + p[1], 1.6 * S.lit); });
    if (S.pal && !S.pal.dead) list.push(S.pal.x / T, S.pal.y / T - 1.5, 0.8);
  });
  var prevDeath = def.onDeath;
  def.onDeath = function () {
    if (room === 'd5' || room === 'd7') return false;   /* retry at the room mouth */
    return prevDeath();
  };
  chain('onRespawn', function () { room = ''; reset(); });
  chain('onClose', function () { if (bar) bar.style.display = 'none'; caps.forEach(function (el) { el.style.display = 'none'; }); });
  var prevLive = P.live, prevFg = P.foreground;
  P.live = function (c, cx, cy, L, now, a) { if (prevLive) prevLive(c, cx, cy, L, now, a); if (L && L.id === 'dgn') behind(c, cx, cy); };
  P.foreground = function (c, cx, cy, L, now, a) { if (L && L.id === 'dgn') over(c, cx, cy); if (prevFg) prevFg(c, cx, cy, L, now, a); };

  /* ── reviewer's jump bar ────────────────────────────────────────────── */
  var bar: any = null;
  function ui() {
    if (P.replaying()) return;
    if (!bar) {
      bar = document.createElement('div');
      bar.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:99998;font:16px "Pixelify Sans",monospace;color:#8A8598;background:#08080B;border:1px solid #2a2a35;padding:4px 8px';
      document.body.appendChild(bar);
    }
    bar.style.display = '';
    bar.innerHTML = '<span style="color:' + (room === 'd5' ? '#EDE7DE' : '#8A8598') + '">[1] library</span> &middot; <span style="color:' + (room === 'd7' ? '#EDE7DE' : '#8A8598') + '">[2] firing line</span> &middot; [R] retry';
  }
  window.addEventListener('keydown', function (e) {
    if (NEU.remakeOn !== 'dungeon' || !P.running() || e.repeat || (e.key !== '1' && e.key !== '2')) return;
    if (NEU.kernel && NEU.kernel.current() !== 'plat') return;
    go(e.key === '1' ? 'd5' : 'd7');
  });
  function go(id) { if (P.running()) P.close(); P.open(id, { wipe: 0.25 }); }

  /* ── proof: a scripted hero plays both rooms on the real kernel, no drawing ── */
  function proof() {
    var fails = [], frames = 0, note = [];
    var h = function () { return P.hero(); };
    var deaths = 0, was = false, minHp = 99;
    function step(inp, n?) { for (var i = 0; i < (n || 1); i++) { P.step(1 / 60, inp); frames++; var d = P.hero().dead > 0; if (d && !was) deaths++; was = d; minHp = Math.min(minHp, P.hero().hp); } }
    function until(inp, cond, max, name) { var i; for (i = 0; i < max; i++) { if (cond()) return true; step(typeof inp === 'function' ? inp() : inp); } fails.push(name + ' @' + Math.round(h().x / T - (room === 'd7' ? OX7 : OX5)) + ',' + Math.round(h().y / T - (room === 'd7' ? OY7 : OY5))); return false; }
    var X = function (ox) { return h().x / T - ox; }, Y = function (oy) { return h().y / T - oy; };
    function walk(ox, x, name) { var dir = x > X(ox) ? 'right' : 'left'; return until(dir, function () { return dir === 'right' ? X(ox) >= x : X(ox) <= x; }, 420, name); }
    /* jump toward a landing at local (x, y = its top row) */
    function hop(ox, oy, x, y, name, hold?) {
      var dir = x > X(ox) ? 'right' : 'left', n = 0;
      step('', 3);
      return until(function () { n++; var past = dir === 'right' ? X(ox) >= x : X(ox) <= x; return (past ? '' : dir) + (n <= (hold || 16) ? ' jump' : ''); },
        function () { return n > 4 && h().onGround && Math.abs(Y(oy) - y) < 0.4; }, 110, name);
    }
    ['dgn_rm_lib', 'dgn_d7_stand', 'dgn_heart_4', 'dgn_cache_37,111'].forEach(function (k) { NEU.save.flag(k, 0); });
    go('d5'); step('', 20);
    walk(OX5, 11.5, 'onto chandelier A');
    until('', function () { return Y(OY5) >= 18.9; }, 420, 'ride A down');
    walk(OX5, 14, 'off the chandelier'); until('', function () { return h().onGround; }, 60, 'floor');
    walk(OX5, 24.5, 'cross the flood');
    hop(OX5, OY5, 28, 19, 'shelf 19');
    hop(OX5, OY5, 32.5, 17, 'bookcase top');
    hop(OX5, OY5, 29, 15, 'shelf 15');
    hop(OX5, OY5, 32.5, 13, 'shelf 13');
    walk(OX5, 31.6, 'edge');
    hop(OX5, OY5, 26, 13, 'lamp B', 14);
    hop(OX5, OY5, 21.5, 12, 'ledge 12', 18);
    hop(OX5, OY5, 17.9, 10, 'rotten shelf', 18);
    hop(OX5, OY5, 21.8, 9, 'weighted lamp', 18);
    step('', 10); step('melee', 2);
    until('', function () { return Y(OY5) <= 5.1; }, 120, 'counterweight ride');
    walk(OX5, 19.2, 'gallery');
    step('left', 2); step('', 20);
    step('melee', 2); step('', 20);
    if (!got('dgn_rm_lib')) fails.push('lever');
    walk(OX5, 15.5, 'the heart'); step('', 10);
    if (!S.heart) fails.push('heart');
    walk(OX5, 11, 'loop back over the chandelier'); until('', function () { return h().onGround; }, 120, 'land');
    note.push('library ' + (frames / 60).toFixed(1) + ' s');
    /* every gunner: the locked line is drawn for LOCK s before the shot */
    if (LOCK * 60 < 24) fails.push('telegraph');

    /* the upper way: climb, then make the sniper dig the cache out from the perch */
    go('d7'); step('', 10);
    walk(OX7, 5, 'under the shelves');
    hop(OX7, OY7, 6, 19, 'shelf 19'); walk(OX7, 5.6, 'edge'); hop(OX7, OY7, 4, 17, 'shelf 17'); hop(OX7, OY7, 6.8, 15, 'shelf 15');
    walk(OX7, 11.5, 'under the perch'); step('', 3); step('jump', 16); step('', 30);
    if (Math.abs(Y(OY7) - 12) > 0.4) fails.push('the perch');
    for (var shot = 0; shot < 4 && P.cell(OX7 + 10, OY7 + 11) === 'q'; shot++) {
      until('', function () { return S.guns[1].st === 'aim'; }, 400, 'he aims');
      until('', function () { return S.guns[1].st === 'lock'; }, 200, 'he locks');
      step('', 20); step('jump', 16); step('', 45);
    }
    walk(OX7, 9, 'into the cache'); step('', 5);
    if (!S.cache) fails.push('cache');

    var f0 = frames;
    NEU.save.flag('dgn_cache_37,111', 0); go('d7'); step('', 20);
    var shotWait = function () { return S.guns[0].st === 'wait' && !S.shots.length; };
    walk(OX7, 8.5, 'into the corridor');
    until('', function () { return P.cell(OX7 + 17, OY7 + 20) !== 'q'; }, 600, 'he breaks plug two');
    until('', function () { return P.cell(OX7 + 10, OY7 + 20) !== 'q'; }, 600, 'he breaks plug one');
    until('', shotWait, 200, 'reload');
    walk(OX7, 12.4, 'through plug one');
    hop(OX7, OY7, 16.6, 21, 'the pit');
    walk(OX7, 24.2, 'to the last stand');
    walk(OX7, 26, 'enter');
    until('', function () { return !!S.pal; }, 60, 'paladin');
    if (SLAM * 60 < 24) fails.push('slam telegraph');
    var close = function () { var p = S.pal; return !p || p.slam > 0 ? '' : p.x - h().x > 34 ? 'right' : p.x - h().x < 22 ? 'left' : ''; };
    var hp0;
    S.guns.forEach(function (q) { q.st = 'wait'; q.t = 9; });   /* quiet the cages while the slam is measured */
    until(close, function () { return !!S.pal && S.pal.slam > 0; }, 240, 'he winds the slam');
    hp0 = h().hp; until('', function () { return !!S.pal && !(S.pal.slam > 0); }, 60, 'slam lands');
    if (h().hp >= hp0) fails.push('standing close is free');
    h().hp = hp0; step('', 90);
    until(close, function () { return !!S.pal && S.pal.slam > 0 && S.pal.slam < 0.22; }, 300, 'second slam');
    hp0 = h().hp; step('jump', 18); step('', 30);
    if (h().hp < hp0) fails.push('the slam cannot be jumped');
    var G = function () { return S.guns[2]; }, tries = 0;
    /* the bot: stay just left of him (he is between you and the east cage), axe him as the line locks */
    until(function () {
      var p = S.pal, g = G(), b = S.bombs[0];
      if (!p) return 'right';   /* died: back through the door */
      var gap = p.x - h().x;
      if (p.slam > 0 && p.slam < 0.22 && h().onGround) return 'jump';
      if (p.slam > 0 && !h().onGround) return 'jump';
      if (p.ham && Math.abs(p.ham.x - h().x) < 56 && h().onGround) return 'jump';
      if (b && Math.abs(h().x - b.x) < 44) return h().x < b.x && b.x - wx7(24) > 80 ? 'left' : 'right';
      if (gap < 0) return h().onGround ? 'left jump' : 'left';
      if (gap > 30) return 'right';
      if (gap < 20) return 'left';
      if (h().face < 0) return 'right';
      if (p.brace <= 0 && ((g.st === 'lock' && g.t < 0.4) || p.guard) && (tries++ % 12) < 2) return 'melee';
      return '';
    }, function () { return !!S.pal && S.pal.dead; }, 60 * 90, 'beat the paladin');
    step('', 30);
    walk(OX7, 38.5, 'out the east door');
    note.push('firing line ' + ((frames - f0) / 60).toFixed(1) + ' s');
    ['dgn_rm_lib', 'dgn_d7_stand', 'dgn_heart_4', 'dgn_cache_37,111'].forEach(function (k) { NEU.save.flag(k, 0); });
    go('d5');
    return { ok: !fails.length, note: note.join(', ') + '; slam ' + Math.round(SLAM * 60) + ' frames; lowest hp ' + minHp + ', deaths ' + deaths + '; telegraph ' + Math.round(LOCK * 60) + ' frames' + (fails.length ? '; FAILED: ' + fails.join(' | ') : '') };
  }

  NEU.remakes.dungeon = {
    title: 'the dungeon: library + firing line',
    go: go,
    start: function () {
      ['dgn_rm_lib', 'dgn_d7_stand', 'dgn_heart_4', 'dgn_cache_37,111'].forEach(function (k) { save(k, 0); });
      go('d5');
    },
    proof: proof,
    state: function () {
      var h = P.hero(), z = zoneName(), Z = z === 'd7' ? Z7 : Z5;
      return { zone: z, x: +(h.x / T - Z.x).toFixed(1), y: +(h.y / T - Z.y).toFixed(1), hp: h.hp, lever: got('dgn_rm_lib'), heart: S && S.heart, cache: S && S.cache,
        pal: S && S.pal && { hp: S.pal.hp, x: +(S.pal.x / T - OX7).toFixed(1), slam: +S.pal.slam.toFixed(2) }, guns: S && S.guns.map(function (q) { return q.st; }) };
    }
  };
})();
