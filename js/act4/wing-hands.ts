/* wing-hands.js — the lab's second wing: Ares' armoury. Guns, cranes, live posts and spilt plasma; the warden is four arms
   on rails that play in counts. The pictures are look-hands.js; NEU.hands is what the two share. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, G = NEU.gauntlet;
  if (!E || !E.register || !G) return;
  var W = 150, H = 60, T = 32, g: string[][] = [], x, y;
  for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) { for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) g[j][i] = ch || '.'; }
  carve(1, 10, 8, 19); carve(3, 20, 6, 32); carve(9, 12, 11, 17);          /* entrance, the way back, the first door */
  carve(12, 9, 71, 20); carve(72, 12, 85, 17);                             /* a: the long hall */
  carve(86, 2, 127, 28); carve(128, 12, 138, 17);                          /* b: the crane floor */
  carve(139, 12, 146, 47); carve(136, 42, 138, 47);                        /* the gallery down */
  carve(139, 2, 148, 8); carve(143, 9, 143, 11, '~');                      /* the secret: looks like wall, is not */
  carve(104, 34, 135, 56); carve(94, 42, 103, 47);                         /* c: the net */
  carve(66, 33, 93, 57); carve(73, 41, 86, 49, '#'); carve(58, 42, 65, 47);   /* d: the gallery of guns, a magazine in it */
  carve(38, 34, 57, 55); carve(31, 42, 37, 47);                            /* e: the spill */
  carve(2, 33, 30, 57);                                                    /* f: the warden */

  var POSTS: number[][] = [], CRATES = [[69, 37], [69, 52], [78, 36], [78, 53], [90, 37], [90, 52]];
  [128, 120, 112].forEach(function (i) { [33, 40, 45, 51, 57].forEach(function (j) { POSTS.push([i, j]); }); });
  POSTS.push([108, 45]);
  POSTS.forEach(function (p) { carve(p[0], p[1], p[0], p[1], '#'); });
  CRATES.forEach(function (p) { carve(p[0], p[1], p[0], p[1] + 1, '#'); });

  /* blast shields down the long hall: low steel that stops a shell, not a lob */
  var SHIELDS = [[17, 13], [25, 10], [30, 16], [37, 12], [43, 15], [50, 10], [54, 17], [61, 13]].map(function (p) { return { tx: p[0], ty: p[1], hp: 2, down: 0 }; });
  var M: any = NEU.hands = { posts: POSTS, crates: CRATES, shields: SHIELDS, beat: -1, W: W, H: H };

  /* ── a ── */
  /* low steel: a shell stops in it, a person steps over it. Run beside the chamber; a fallen one is winched back up */
  function* shieldWall(c) {
    SHIELDS.forEach(function (s) { s.hp = 2; s.down = 0; });
    for (;;) {
      for (var i = 0; i < SHIELDS.length; i++) {
        var s = SHIELDS[i], x0 = s.tx * T, y0 = s.ty * T;
        if (s.down) { if (++s.down > 600) { s.down = 0; s.hp = 2; } continue; }
        for (var k = 0; k < c.w.hz.length; k++) { var h = c.w.hz[k]; if (h.k === 'orb' && !h.dead && h.x > x0 - 2 && h.x < x0 + T + 2 && h.y > y0 && h.y < y0 + 3 * T) { h.dead = true; if (k % 3 === 0) c.burst(h.x, h.y, 2, 'spark', 0, 'orange'); } }
      }
      yield;
    }
  }
  /* a wall of shells the height of the hall; the shield you are behind takes it, and remembers */
  function* volley(c, gun) {
    var F = c.w.F, q = c.q;
    gun.tone = 'orange'; c.set(gun, 'aim'); c.sfx('beam/charge', 0.6);
    yield* c.over(Math.round(c.d(62, 46)), function (u) { gun.glow = u; gun.y += (F.y - gun.y) * 0.08; });
    c.set(gun, 'fire'); gun.kick = 1; c.sfx('ares/dash', 0.8); c.shake(0.3);
    if (c.w.hard > 0.6) c.wave(gun.x - 40, gun.y, { gaps: 3, v: 3.2, on: 560 });   /* the muzzle rings */
    var x0 = q.x1 - 76, v = c.d(3.8, 4.8);
    for (var col = 0; col < (c.w.hard > 0.6 ? 2 : 1); col++) for (var py = q.y0 + 9; py < q.y1 - 4; py += 18) c.shot(x0 + col * 58, py, Math.PI, v, { skin: 'gauss', r: 7, tone: 'orange', cull: 400 });
    c.go((function* () {
      var hit: any = null;
      for (var fx = x0; fx > q.x0; fx -= v) {
        for (var i = 0; i < SHIELDS.length; i++) {
          var s = SHIELDS[i], sx = (s.tx + 1) * T;
          if (!s.down && !hit && fx <= sx && fx > sx - v && F.x < sx && F.x > sx - 5 * T && F.y > s.ty * T - 8 && F.y < (s.ty + 3) * T + 8) { hit = s; s.hp--; c.sfx('thanatos/slam', 0.35); c.burst(sx, F.y, 8, 'shard'); }
        }
        if (hit && hit.hp <= 0 && fx < hit.tx * T - 6 * T) break;
        yield;
      }
      if (hit && hit.hp <= 0) { hit.down = 1; c.burst((hit.tx + 0.5) * T, (hit.ty + 1.5) * T, 14, 'shard'); c.sfx('mine/boom', 0.5); }
    })());
    yield 16; c.set(gun, 'idle'); gun.glow = 0;
  }
  /* the shells walk the hall, column by column, one door in each column */
  function* walkShells(c, from) {
    var q = c.q, step = 92, warn = Math.round(c.d(58, 36)), gap = c.w.F.y, px = from > 0 ? q.x1 - 130 : q.x0 + 46;
    for (var i = 0; i < 21; i++, px -= from * step) {
      gap = Math.max(q.y0 + 50, Math.min(q.y1 - 50, gap + c.r.range(-70, 70)));
      for (var py = q.y0 + 32; py < q.y1; py += 64) if (Math.abs(py - gap) > 70 && py < q.y1) c.hz({ k: 'blast', skin: 'missile', tone: 'red', x: px, y: py, r: 46, warn: warn, on: 9, off: 14 });
      if (i % 3 === 0) c.sfx('mine/beep', 0.25);
      yield Math.round(c.d(19, 14));
    }
  }

  /* ── b ── */
  function* slap(c, h, px, py, ring?, splinter?) {
    var q = c.q, warn = Math.round(c.d(62, 39)), ox = h.x, side = c.d(112, 144), oy = h.y;
    px = Math.max(q.x0 + 56, Math.min(q.x1 - 56, px)); py = Math.max(q.y0 + 56, Math.min(q.y1 - 56, py));
    c.hz({ k: 'zone', skin: 'field', tone: 'orange', x: px, y: py, w: side, h: side, warn: warn, on: 9, off: 12 });
    c.set(h, 'aim'); c.sfx('ares/lock', 0.35);
    yield* c.over(warn, function (u) { var k = Math.min(1, u * 1.7); k = k * (2 - k); h.x = ox + (px - ox) * k; h.y = oy + (py - oy) * k; h.glow = u; });
    c.set(h, 'fire'); h.glow = 0; c.sfx('thanatos/slam', 0.6); c.shake(0.3); c.burst(px, py, 12, 'shard');
    if (ring) c.wave(px, py, { gaps: 3, v: c.d(2.1, 3), warn: 12, on: 190 });
    else if (splinter) c.burstRing(px, py, { n: Math.round(c.d(10, 34)), gaps: 3, v: c.d(1.8, 3.8), shot: { tone: 'orange' } });
    yield 16; c.set(h, 'idle');
  }
  /* both hands, one line: from the two ends to meet on you */
  function* clap(c, a, b, flat) {
    var F = c.w.F, q = c.q, warn = Math.round(c.d(70, 42)), at = flat ? Math.max(q.y0 + 60, Math.min(q.y1 - 60, F.y)) : Math.max(q.x0 + 60, Math.min(q.x1 - 60, F.x));
    c.hz({ k: 'zone', skin: 'field', tone: 'gold', x: flat ? q.cx : at, y: flat ? at : q.cy, w: flat ? q.w : 120, h: flat ? 120 : q.h, warn: warn, on: 12, off: 12 });
    var ax = a.x, ay = a.y, bx = b.x, by = b.y;
    c.set(a, 'aim'); c.set(b, 'aim'); c.sfx('ares/lock', 0.6);
    yield* c.over(warn - 10, function (u) {
      var k = Math.min(1, u * 1.5);
      a.x = ax + ((flat ? q.x0 + 30 : at) - ax) * k; a.y = ay + ((flat ? at : q.y0 + 30) - ay) * k; b.x = bx + ((flat ? q.x1 - 30 : at) - bx) * k; b.y = by + ((flat ? at : q.y1 - 30) - by) * k;
    });
    var sx = a.x, sy = a.y, tx = b.x, ty = b.y;
    c.set(a, 'fire'); c.set(b, 'fire');
    yield* c.over(14, function (u) { a.x = sx + ((flat ? q.cx - 30 : at) - sx) * u; a.y = sy + ((flat ? at : q.cy - 30) - sy) * u; b.x = tx + ((flat ? q.cx + 30 : at) - tx) * u; b.y = ty + ((flat ? at : q.cy + 30) - ty) * u; });
    c.sfx('thanatos/slam', 0.8); c.shake(0.45); c.burst(a.x, a.y, 16, 'shard');
    if (c.w.hard > 0.2) c.burstRing((a.x + b.x) / 2, (a.y + b.y) / 2, { n: Math.round(c.d(12, 24)), gaps: 3, v: c.d(1.7, 2.6), shot: { tone: 'gold' } });
    yield 20; c.set(a, 'idle'); c.set(b, 'idle');
  }

  /* ── e and f: plasma that stays ── */
  function lob(c, m, px, py, life, r?) {
    var q = c.q, warn = Math.round(c.d(58, 46));
    px = Math.max(q.x0 + 20, Math.min(q.x1 - 20, px)); py = Math.max(q.y0 + 20, Math.min(q.y1 - 20, py));
    var side = (r || c.d(40, 56)) * 1.7;
    c.hz({ k: 'zone', skin: 'gas', tone: 'green', x: px, y: py, w: side, h: side, warn: warn, on: life, off: 30 });
    var gob = c.hz({ k: 'orb', skin: 'plasma', tone: 'green', x: m.x, y: m.y, r: 6, driven: true, cull: 0 }), ox = m.x, oy = m.y;
    m.kick = 1; m.a = Math.atan2(py - oy, px - ox); c.sfx('ares/burst', 0.3);
    c.go((function* () {
      yield* c.over(warn - 1, function (u) { gob.x = ox + (px - ox) * u; gob.y = oy + (py - oy) * u - Math.sin(u * Math.PI) * 110; });
      gob.dead = true; c.burst(px, py, 8, 'spark', 0, 'green'); c.sfx('mine/boom', 0.25);
    })());
  }
  function fan(c, m, n, v, spread) {
    var a = Math.atan2(c.w.F.y - m.y, c.w.F.x - m.x);
    for (var i = 0; i < n; i++) c.shot(m.x, m.y, a + (i - (n - 1) / 2) * spread, v, { skin: 'plasma', tone: 'green', r: 6 });
    m.kick = 1; c.sfx('pulse/push', 0.4);
  }

  /* ── the warden: each arm has a wall (0 top, 1 right, 2 bottom, 3 left) and one thing it does ── */
  var SIDE = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  function shoot(c, i, arm, B) {
    var F = c.w.F, q = c.q, n = SIDE[i], a = Math.atan2(n[1], n[0]);
    arm.hold = B + 14;
    if (i === 0) {   /* laser: straight down its own line */
      c.hz({ k: 'beam', skin: 'laser', x: arm.x, y: arm.y, a: a, w: 26, warn: B, on: 16, off: 10 });
      if (c.w.hard > 0.5) for (var s = -1; s <= 1; s += 2) c.hz({ k: 'beam', skin: 'laser', x: arm.x + s * 110, y: arm.y, a: a, w: 14, warn: B, on: 16, off: 10 });
      c.sfx('beam/charge', 0.4);
    } else if (i === 1) {   /* gauss: a heavy shell where you stand, and its splinters */
      var px = F.x, py = F.y;
      c.hz({ k: 'blast', skin: 'nuke', tone: 'orange', x: px, y: py, r: c.d(66, 82), warn: B, on: 9, off: 14 });
      c.go((function* () { yield B; c.sfx('mine/boom', 0.6); c.shake(0.3); c.burstRing(px, py, { n: Math.round(c.d(10, 20)), gaps: 2, v: c.d(1.7, 2.6), shot: { tone: 'orange' } }); })());
    } else if (i === 2) {   /* tesla: three arcs from the coil, the middle one at you */
      var aim = Math.atan2(F.y - arm.y, F.x - arm.x);
      for (var k = -1; k <= 1; k++) { var b = aim + k * c.d(0.55, 0.4), len = c.w.ray(arm.x, arm.y, b, 1600); c.hz({ k: 'arc', skin: 'tesla', tone: 'cyan', x: arm.x, y: arm.y, x2: arm.x + Math.cos(b) * len, y2: arm.y + Math.sin(b) * len, w: 12, warn: B, on: 18, off: 8 }); }
      c.sfx('ares/tesla', 0.5);
    } else {   /* plasma: the spill from room five */
      lob(c, arm, F.x, F.y, Math.round(c.d(110, 190)), 40); lob(c, arm, F.x + c.r.sign() * 100, F.y + c.r.range(-60, 60), Math.round(c.d(110, 190)), 40);
    }
    c.set(arm, 'fire'); arm.kick = 1;
  }
  function* warden(c) {
    var q = c.q, F = c.w.F, B = Math.round(c.d(52, 38)), live = true;
    var arms = [['harm-laser', 16, 33.3, 'red'], ['harm-gauss', 29.7, 45, 'orange'], ['harm-tesla', 16, 56.7, 'cyan'], ['harm-plasma', 2.3, 45, 'green']]
      .map(function (p: any) { var f = c.foe({ k: 'prop', x: p[1] - 0.5, y: p[2] - 0.5, look: p[0], tone: p[3], brain: false }); (f as any).hold = 0; return f as any; });
    arms.forEach(function (f, i) { f.a = Math.atan2(SIDE[i][1], SIDE[i][0]); });
    var core = c.foe({ k: 'prop', x: 16, y: 41, look: 'hcore', tone: 'red', brain: false }), hit = c.hz({ k: 'orb', skin: 'spark', x: core.x, y: core.y, r: 24, driven: true, cull: 0, warn: 70 }), t = 0;
    c.go((function* () {   /* the rails: each arm slides after you, and stops to shoot */
      while (live) {
        t++;
        arms.forEach(function (f, i) {
          if (f.hold > 0) { f.hold--; if (!f.hold) c.set(f, 'idle'); return; }
          if (i % 2 === 0) f.x += Math.max(-4, Math.min(4, (Math.max(q.x0 + 60, Math.min(q.x1 - 60, F.x)) - f.x) * 0.06));
          else f.y += Math.max(-4, Math.min(4, (Math.max(q.y0 + 60, Math.min(q.y1 - 60, F.y)) - f.y) * 0.06));
        });
        core.x += (q.cx + Math.sin(t / 110) * q.w * 0.27 - core.x) * 0.04; core.y += (q.cy - 40 + Math.sin(t / 55) * q.h * 0.18 - core.y) * 0.04;
        hit.x = core.x; hit.y = core.y;
        yield;
      }
    })());
    /* a bar is four counts; the arm named for the next count lights up on this one */
    function* bars(n, chart, extra?) {
      for (var b = 0; b < n; b++) for (var k = 0; k < 4; k++) {
        M.beat = k; c.sfx(k ? 'mine/beep' : 'ares/lock', k ? 0.3 : 0.6);
        chart(b, k).forEach(function (i) { shoot(c, i, arms[i], B); });
        chart(k === 3 ? b + 1 : b, (k + 1) % 4).forEach(function (i) { if (!arms[i].hold) { c.set(arms[i], 'aim'); arms[i].glow = 1; } });
        if (extra) extra(b, k);
        yield B;
        arms.forEach(function (f) { f.glow = f.st === 'aim' ? 1 : 0; });
      }
    }
    yield 60;
    yield* bars(6, function (b, k) { return [b < 4 ? k : (k + b) % 4]; });   /* one arm a count, taught in order */
    yield 70;
    yield* bars(5, function (b, k) { return k % 2 ? [1, 3].slice(0, b < 1 ? 1 : 2) : [0, 2]; },   /* pairs across the room */
      function (b, k) { if (k === 3) c.burstRing(core.x, core.y, { n: Math.round(c.d(16, 30)), v: c.d(1.7, 2.5) }); });
    c.go(walkDown(c)); yield 90;
    yield* bars(5, function (b, k) { return b < 4 ? [k, (k + 1 + (b % 3)) % 4] : (k === 3 ? [0, 1, 2, 3] : []); },   /* two a count, then all four together */
      function (b, k) { if (k === 0 || k === 2) c.wave(core.x, core.y, { gaps: 4, v: c.d(1.9, 2.8), on: 200 }); });
    /* it burns out by itself */
    live = false; hit.dead = true; M.beat = -1;
    for (var i = 0; i < 4; i++) { c.set(arms[i], 'stun'); arms[i].glow = 0; c.burst(arms[i].x, arms[i].y, 18, 'smoke'); c.sfx('mine/boom', 0.6); c.shake(0.3); yield 26; }
    c.set(core, 'stun');
    for (var j = 0; j < 6; j++) { c.burst(core.x + c.r.range(-30, 30), core.y + c.r.range(-30, 30), 16, j % 2 ? 'shard' : 'smoke'); c.sfx('mine/boom', 0.5); c.shake(0.25); yield 16; }
    c.ring(core.x, core.y, 260); c.sfx('nuke/lock', 0.8);
  }
  /* room one again, sideways: shells march across the warden's floor */
  function* walkDown(c) {
    var q = c.q, gap = c.w.F.x, warn = Math.round(c.d(60, 46));
    for (var py = q.y0 + 46; py < q.y1; py += 92) {
      gap = Math.max(q.x0 + 60, Math.min(q.x1 - 60, gap + c.r.range(-70, 70)));
      for (var px = q.x0 + 32; px < q.x1; px += 64) if (Math.abs(px - gap) > 70) c.hz({ k: 'blast', skin: 'missile', x: px, y: py, r: 46, warn: warn, on: 9, off: 14 });
      yield 20;
    }
  }

  function term(x, y, lines, extra?) { var e: any = { t: 'labterm', x: x, y: y, lines: lines }, k; for (k in extra || {}) e[k] = extra[k]; return e; }
  function lamp(x, y, r, col, a, ch?) { return { t: 'handslamp', x: x, y: y, r: r * 1.7, col: col, a: a, ch: ch }; }
  var ember = '#FF8A3A', blood = '#C8323A', violet = '#8A6CFF', bone = '#EDE7DE';
  var ents: any[] = [
    { t: 'handsfloor', x: 0, y: 0, roomSpan: true },
    { t: 'exit', x: 0, y: 14, to: 'x0_foyer', spawn: 'hands', style: 'arch' },
    { t: 'save', x: 34, y: 43 },
    term(7, 10, ['* ARMOURY: the guns are stored loaded.', '* it saves a step.']),
    term(78, 12, ['* CRANES: they were built to lift.', '* they taught themselves the rest.']),
    term(140, 31, ['* NET: the posts change their minds often.', '* none of them asks the floor.']),
    term(99, 42, ['* GUNS: they wait their turn to fire.', '* I did not teach them manners. I taught them math.']),
    term(62, 42, ['* FOUNDRY: the spill is not a fault.', '* the floor standing under it is.']),
    term(32, 42, ['* WARDEN: four arms, one count.', '* it has never once skipped a beat.']),
    term(147, 3, ['* a crate of spent casings. some of it is not brass.'], { run: function (c) {
      if (NEU.save && NEU.save.flagged('x_hands_secret')) { c.say(['* only brass left.'], 'narr'); return; }
      if (NEU.save && NEU.save.addCoins) NEU.save.addCoins(60);
      c.flag('x_hands_secret', 1); c.say(['* sixty coins among the casings.', '* someone was saving for something.'], 'narr');
    } }),
    lamp(5, 11, 54, violet, 0.6), lamp(2, 17, 34, ember, 0.6), lamp(9, 12, 34, blood, 0.5), lamp(5, 27, 30, blood, 0.4),
    lamp(17, 9, 52, ember, 0.55, 'a'), lamp(32, 20, 52, ember, 0.55, 'a'), lamp(48, 9, 52, ember, 0.55, 'a'), lamp(64, 20, 52, ember, 0.55, 'a'), lamp(71, 10, 56, blood, 0.6, 'a'),
    lamp(79, 14, 46, violet, 0.55),
    lamp(90, 3, 64, violet, 0.55, 'b'), lamp(123, 3, 64, violet, 0.55, 'b'), lamp(90, 27, 64, ember, 0.55, 'b'), lamp(123, 27, 64, ember, 0.55, 'b'), lamp(106, 15, 70, violet, 0.35, 'b'),
    lamp(143, 13, 46, violet, 0.55), lamp(143, 32, 46, blood, 0.5), lamp(143, 5, 34, ember, 0.5),
    lamp(132, 36, 56, '#3BD0E2', 0.45, 'c'), lamp(108, 53, 56, '#3BD0E2', 0.45, 'c'), lamp(120, 45, 60, violet, 0.4, 'c'),
    lamp(99, 44, 44, violet, 0.55),
    lamp(68, 34, 50, ember, 0.55, 'd'), lamp(91, 34, 50, ember, 0.55, 'd'), lamp(68, 56, 50, ember, 0.55, 'd'), lamp(91, 56, 50, ember, 0.55, 'd'),
    lamp(62, 44, 40, blood, 0.55),
    lamp(40, 36, 56, '#4FBF7A', 0.45, 'e'), lamp(55, 53, 56, '#4FBF7A', 0.45, 'e'), lamp(47, 44, 54, violet, 0.4, 'e'),
    lamp(34, 44, 56, bone, 0.55),
    lamp(4, 35, 64, blood, 0.55, 'f'), lamp(28, 35, 64, blood, 0.55, 'f'), lamp(4, 55, 64, violet, 0.55, 'f'), lamp(28, 55, 64, violet, 0.55, 'f'), lamp(16, 45, 72, violet, 0.3, 'f')
  ];

  G.room('x_hands', {
    tileset: 'exo', tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: { west: { x: 2, y: 14, face: 'right' }, default: { x: 2, y: 14, face: 'right' } },
    entities: ents
  }, {
    look: 'iron',
    doors: [
      { x: 72, y: 12, n: 6, ch: 'a' },
      { x: 85, y: 12, n: 6, ch: 'b', way: 'in' }, { x: 128, y: 12, n: 6, ch: 'b' },
      { x: 103, y: 42, n: 6, ch: 'c' }, { x: 65, y: 42, n: 6, ch: 'd' },
      { x: 58, y: 42, n: 6, ch: 'e', way: 'in' }, { x: 37, y: 42, n: 6, ch: 'e' },
      { x: 31, y: 42, n: 6, ch: 'f', way: 'in' }, { x: 3, y: 21, n: 4, dir: 'h', ch: 'f' }
    ],
    chambers: [
      /* one idea: hide from the flat shell, step round the lobbed one */
      { id: 'a', rect: [12, 9, 71, 20], goal: 'cross', out: [69, 12, 71, 17], back: { x: 10, y: 14, face: 'right' }, tone: 'orange',
        foes: [[22, 21], [33, 8], [47, 21], [58, 8]].map(function (p) { return { k: 'turret', x: p[0], y: p[1], look: 'hgun', every: 1.2, shots: 2 }; }),
        run: function* (c) {
          c.go(shieldWall(c));
          c.w.foes.forEach(function (f) { f.o.v = c.d(2.4, 4.6); if (c.w.hard > 0.6) { f.o.fan = 5; f.o.shots = 5; f.o.every = 0.25; } });
          var gun = c.foe({ k: 'prop', x: 70, y: 14, look: 'hcannon', brain: false }); gun.a = Math.PI;
          if (c.w.hard > 0.6) { c.go(walkShells(c, -1)); c.go(walkShells(c, 1)); c.go(c.stalk({ n: 44, every: 10, r: 80, warn: 34 })); }   /* the hard tiers open under fire from both ends */
          for (var n = 0; ; n++) {
            yield* volley(c, gun); c.go(c.stalk({ n: Math.round(c.d(3, 10)), every: Math.round(c.d(34, 15)), r: c.d(48, 66), warn: Math.round(c.d(58, 36)) })); yield Math.round(c.d(130, 90));
            yield* volley(c, gun); yield Math.round(c.d(150, 110));
            yield* walkShells(c, n % 2 ? -1 : 1); yield 70;   /* the second time they come from behind */
          }
        } },
      /* one idea: the marked floor gets slapped */
      { id: 'b', rect: [86, 2, 127, 28], goal: 'hold', back: { x: 82, y: 14, face: 'right' }, tone: 'orange',
        run: function* (c) {
          var F = c.w.F, q = c.q, a = c.foe({ k: 'prop', x: 92, y: 5, look: 'hclaw', brain: false }), b = c.foe({ k: 'prop', x: 121, y: 5, look: 'hclaw', brain: false }), i;
          yield* slap(c, b, q.cx + 250, q.cy - 150); yield 30;   /* where you are not: watch it */
          for (i = 0; i < 6; i++) { yield* slap(c, i % 2 ? a : b, F.x, F.y); yield 6; }
          yield 30;
          for (i = 0; i < 7; i++) { c.go(slap(c, a, F.x, F.y, false, true)); yield Math.round(c.d(44, 30)); c.go(slap(c, b, F.x + F.vx * 40, F.y + F.vy * 40, false, true)); yield Math.round(c.d(58, 40)); }
          yield 80;
          for (i = 0; i < 4; i++) { yield* clap(c, a, b, i % 2 === 0); yield Math.round(c.d(34, 16)); }
          yield 40;
          for (i = 0; i < 8; i++) { yield* slap(c, i % 2 ? a : b, F.x, F.y, true); yield Math.round(c.d(24, 8)); }   /* the twist: the floor rings */
          yield 90;
        } },
      /* one idea: find the door in every fence */
      { id: 'c', rect: [104, 34, 135, 56], goal: 'cross', out: [104, 42, 106, 47], back: { x: 138, y: 44, face: 'left' }, tone: 'cyan',
        run: function* (c) {
          var rows = [33, 40, 45, 51, 57], cols = [128, 120, 112], door = cols.map(function () { return c.r.int(4); });
          var at = function (t) { return (t + 0.5) * T; };
          var link = function (x0, y0, x1, y1, warn, on) { c.hz({ k: 'arc', skin: 'tesla', x: at(x0), y: at(y0), x2: at(x1), y2: at(y1), w: 10, warn: warn, on: on, off: 6 }); };
          /* the twist: past the last fence a loose cable turns about its post */
          var whip = c.hz({ k: 'arc', skin: 'tesla', tone: 'violet', x: at(108), y: at(45), x2: at(108), y2: at(39), w: 10, warn: 90, driven: true }), a = -Math.PI / 2, va = c.d(0.014, 0.024);
          var whip2 = c.w.hard > 0.6 ? c.hz({ k: 'arc', skin: 'tesla', tone: 'violet', x: at(124), y: at(45), x2: at(124), y2: at(51), w: 10, warn: 90, driven: true }) : null;   /* a second one on the hard tiers */
          c.go((function* () { for (;;) { a += va; whip.x2 = whip.x + Math.cos(a) * 250; whip.y2 = whip.y + Math.sin(a) * 250; if (whip2) { whip2.x2 = whip2.x - Math.cos(a) * 190; whip2.y2 = whip2.y - Math.sin(a) * 190; } yield; } })());
          c.go((function* () {   /* the nearest post spits a spark at you */
            yield 150;
            for (;;) {
              var F = c.w.F, near = POSTS.filter(function (p) { var d = Math.hypot(at(p[0]) - F.x, at(p[1]) - F.y); return d > 130 && d < 420 && p[0] >= 108 && p[1] > 34 && p[1] < 56; });
              if (near.length) {
                var p = c.r.pick(near), x = at(p[0]), y = at(p[1]);
                yield* c.tell(x, y, 22, 24);
                var n3 = Math.round(c.d(1, 5)), aim = c.lead(x, y, c.d(2.6, 6), 0.7);
                for (var i = 0; i < n3; i++) c.shot(x, y, aim + (i - (n3 - 1) / 2) * 0.26, c.d(2.6, 6), { skin: 'spark', tone: 'cyan' });
              }
              yield Math.round(c.d(52, 18));
            }
          })());
          for (var n = 0; ; n++) {
            var beat = Math.round(c.d(120, 104)), warn = n ? Math.round(c.d(56, 42)) : 90;
            for (var k = 0; k < 3; k++) {
              var was = door[k]; do door[k] = c.r.pick([0, 1, 1, 2, 2, 3]); while (door[k] === was);
              for (var s = 0; s < 4; s++) if (s !== door[k]) link(cols[k], rows[s], cols[k], rows[s + 1], warn, beat);
              if (k < 2 && c.r() < c.d(0.5, 0.9)) { var m = 1 + c.r.int(3); link(cols[k], rows[m], cols[k + 1], rows[m], warn, beat); }
            }
            c.sfx('ares/tesla', 0.4);
            if (n && c.w.hard > 0.6) for (var w = 0; w < 2; w++) c.wave(at(cols[w * 2]), at(rows[1 + c.r.int(3)]), { gaps: 4, gw: 0.36, v: 2.8, on: 200 });   /* and the net rings */
            if (n) {   /* the posts spit what they cannot carry */
              yield 20;
              for (var p = 0; p < c.d(1.4, 4); p++) c.burstRing(at(cols[c.r.int(3)]), at(rows[1 + c.r.int(3)]), { n: Math.round(c.d(8, 18)), gaps: 3, v: c.d(1.5, 2.4), shot: { tone: 'cyan' } });
              yield beat - 20;
            } else yield beat;
          }
        } },
      /* one idea: the guns take turns */
      { id: 'd', rect: [66, 33, 93, 57], goal: 'cross', out: [66, 42, 68, 47], back: { x: 96, y: 44, face: 'left' }, tone: 'red',
        foes: [[72, 32], [87, 32], [72, 58], [87, 58], [80, 41], [80, 49], [65, 37], [65, 53]].map(function (p, i) {
          return { k: 'turret', x: p[0], y: p[1], look: 'hgun', tone: i % 3 === 2 ? 'gold' : 'red', fan: i % 3 === 2 ? 3 : 1, shots: i % 3 === 2 ? 2 : 4, every: 0.45, v: undefined };
        }),
        run: function* (c) {
          var rail = c.w.foes.filter(function (f) { return f.o.y === 41 || f.o.y === 49; });
          c.w.foes.forEach(function (f, i) { f.o.v = c.d(2.6, 4.4); f.o.every = c.d(0.75, 0.4); if (c.w.hard > 0.6) { f.o.fan = i % 2 ? 3 : 2; f.o.shots = 5; } });
          for (var t = 0; ; t++) {   /* two of them ride the magazine */
            rail.forEach(function (f) { f.x = 80 * T + Math.sin(t * c.d(0.012, 0.02) + (f.o.y > 45 ? Math.PI : 0)) * 190; });
            if (t && t % Math.round(c.d(330, 150)) === 0) c.go(c.stalk({ n: 4, every: 18 }));
            yield;
          }
        } },
      /* one idea: the floor fills up */
      { id: 'e', rect: [38, 34, 57, 55], goal: 'hold', back: { x: 61, y: 44, face: 'left' }, tone: 'green',
        run: function* (c) {
          var F = c.w.F, q = c.q, m = c.foe({ k: 'prop', x: 47.5, y: 44, look: 'hmortar', brain: false }), life = Math.round(c.d(300, 440)), i, k;
          var r = c.r;
          lob(c, m, q.x0 + 90, q.y0 + 90, life); yield 90;   /* shown in a corner first */
          for (i = 0; i < 9; i++) { lob(c, m, F.x, F.y, life); if (i > 3) fan(c, m, Math.round(c.d(1, 7)), c.d(2.4, 4.2), 0.2); yield Math.round(c.d(48, 22)); }
          yield 40;
          for (i = 0; i < 5; i++) { lob(c, m, F.x, F.y, life); lob(c, m, F.x + r.range(-180, 180), F.y + r.range(-180, 180), life); yield 34; fan(c, m, Math.round(c.d(3, 11)), c.d(2.2, 3.6), 0.24); yield Math.round(c.d(70, 46)); }
          yield 100;
          for (i = 0; i < 3; i++) {   /* a ring of spill with one way out */
            var a0 = r.range(0, 6.283), cx = F.x, cy = F.y;
            for (k = 1; k < 8; k++) lob(c, m, cx + Math.cos(a0 + k * 0.785) * 118, cy + Math.sin(a0 + k * 0.785) * 118, 200);
            yield Math.round(c.d(100, 70)); lob(c, m, cx, cy, 160); yield Math.round(c.d(130, 100));
          }
          for (i = 0; i < 70; i++) {   /* the ladle tips: a turning spray between the drops */
            if (i % 2 === 0) for (k = 0; k < Math.round(c.d(3, 5)); k++) c.shot(m.x, m.y, i * 0.19 + k * 6.283 / Math.round(c.d(3, 5)), c.d(1.8, 3), { skin: 'plasma', tone: 'green' });
            if (i % Math.round(c.d(10, 3)) === 0) lob(c, m, F.x + F.vx * 20, F.y + F.vy * 20, 180);
            yield 7;
          }
          yield 150;
        } },
      /* four arms, one count */
      { id: 'f', rect: [2, 33, 30, 57], goal: 'hold', back: { x: 34, y: 44, face: 'left' }, tone: 'red',
        run: warden,
        onClear: function (api) { api.flag('x_core_hands', 1); if (NEU.gfx && NEU.gfx.walk && NEU.gfx.walk.sim) NEU.gfx.walk.sim.foes.forEach(function (f) { f.st = 'stun'; });   /* burnt out stays burnt */ if (NEU.juice) NEU.juice.hit('large'); if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh(); } } as any
    ]
  });
  NEU.act4RoomsX = (NEU.act4RoomsX || []).concat(['x_hands']);
})();
