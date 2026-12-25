/* wing-core.ts — the reactor, the heart of Draedon's lab (x_core_hall). Lane L4 owns it.
   130x90 round shaft hall seen from bridges around a beating violet reactor core.
   Three duets (steel+hands, hands+eyes, eyes+steel), a save sanctuary, and the heart exam. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, G = NEU.gauntlet;
  if (!E || !E.register || !G) return;

  var W = 130, H = 90, T = 16, LT = 32;
  var g: string[][] = [], x: number, y: number;
  for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
  function carve(x0: number, y0: number, x1: number, y1: number, ch?: string) {
    for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) {
      if (j >= 0 && j < H && i >= 0 && i < W) g[j][i] = ch || '.';
    }
  }

  /* ── 1. South Entry & Three Core Sockets Hall ────────────────────── */
  carve(57, 78, 73, 88);
  carve(65, 79, 65, 88, ',');          /* single central conduit seam from entrance */
  carve(45, 80, 56, 83);               /* calm west approach to Chamber 1 (12 tiles) */

  /* ── 2. Chamber 1 (ring): octagonal West Ring Bridge around the heart ─ */
  var RING_CX = 65, RING_CY = 46, RING_RX = 53, RING_RY = 41;
  /* Clean bevelled ring bridge (wide straightaways + smooth 45° diagonals, no concave snags) */
  carve(13, 27, 25, 66);               /* main west straightaway (13 tiles wide) */
  for (var dy = 0; dy <= 16; dy++) {
    /* SW diagonal arc from (34..44, 79..83) up-left to (13..25, 66) */
    var swX = Math.round(13 + dy * 1.35);
    carve(swX, 66 + dy, Math.min(44, swX + 12), 66 + dy);
    /* NW diagonal arc from (13..25, 27) up-right to (34..44, 9..14) */
    var nwX = Math.round(13 + dy * 1.35);
    carve(nwX, 27 - dy, Math.min(44, nwX + 12), 27 - dy);
  }
  carve(33, 79, 44, 83);               /* SW entry join */
  carve(33, 9, 44, 14);                /* NW exit join */
  /* Three compact steel cover pylons along the bridge centerline, clear of both rails */
  var RING_PYLONS = [[24, 70], [18, 46], [24, 21]];
  RING_PYLONS.forEach(function (p) { carve(p[0], p[1], p[0] + 1, p[1] + 1, '#'); });

  /* Twin curved steel rails following the exact ring bridge lanes */
  var RAIL_OUTER: [number, number][] = [
    [42, 82.5], [34, 81.5], [26, 76], [19, 70], [15, 64], [15, 55], [15, 46], [15, 37], [15, 28], [19, 22], [26, 16], [34, 11], [42, 10.5]
  ];
  var RAIL_INNER: [number, number][] = [
    [42, 13.5], [35, 14.5], [28, 19], [23, 25], [22.5, 31], [22.5, 40], [22.5, 49], [22.5, 58], [22.5, 65], [26, 70], [32, 76], [37, 79.5], [42, 80]
  ];
  function toLogic(pts: [number, number][]): [number, number][] {
    return pts.map(function (p) { return [p[0] * LT, p[1] * LT]; });
  }
  var RAIL_OUTER_L = toLogic(RAIL_OUTER);
  var RAIL_INNER_L = toLogic(RAIL_INNER);
  var RAIL_OUTER_REV_L = RAIL_OUTER_L.slice().reverse();
  var RAIL_INNER_REV_L = RAIL_INNER_L.slice().reverse();

  /* ── 3. Calm North Gallery & Draedon's Empty Chair Overlook ─────── */
  carve(45, 9, 83, 14);                /* 37-tile calm cathedral gallery */
  carve(59, 8, 71, 14);                /* central viewing bay under Draedon's chair */

  /* ── 4. Chamber 2 (platforms): Four suspended islands + inner bridges ─ */
  carve(84, 9, 85, 14);                /* entry threshold */
  carve(85, 10, 99, 23);               /* NW platform */
  carve(105, 10, 119, 23);             /* NE platform */
  carve(85, 30, 99, 43);               /* SW platform */
  carve(105, 30, 119, 43);             /* SE platform */
  carve(100, 19, 104, 23);             /* north inner bridge (flush with y=23) */
  carve(100, 30, 104, 34);             /* south inner bridge (flush with y=30) */
  carve(95, 24, 99, 29);               /* west inner bridge (flush with x=99) */
  carve(105, 24, 109, 29);             /* east inner bridge (flush with x=105) */
  carve(110, 44, 114, 44);             /* south exit stub */

  /* ── 5. Calm South-East Overlook ────────────────────────────────── */
  carve(109, 45, 116, 53);             /* 8-tile calm pause overlooking the spiral ramp */

  /* ── 6. Chamber 3 (spiral): Long inward spiral ramp ─────────────── */
  carve(109, 54, 116, 74);             /* outer east descending leg */
  carve(46, 67, 116, 74);              /* long 8-tile-tall south ramp heading west (no concave snags) */
  carve(46, 56, 55, 74);               /* west bend & rotor plaza spiraling north */
  carve(47, 56, 59, 62);               /* inner ramp approaching save sanctuary */
  /* Compact 1x1 steel rotor spindles with 3+ tiles clearance on every side */
  g[70][82] = '#';
  g[65][51] = '#';

  /* ── 7. Inner Save Sanctuary (calm, directly south of the Heart) ── */
  carve(60, 56, 73, 62);               /* 13-tile calm sanctuary */
  carve(63, 54, 67, 55);               /* north bridge to Heart south door */

  /* ── 8. Chamber 4 (heart): Central octagonal reactor arena ──────── */
  var HEART_CX = 65, HEART_CY = 39;
  for (y = 25; y <= 53; y++) {
    for (x = 47; x <= 83; x++) {
      if (Math.abs(x - HEART_CX) + Math.abs(y - HEART_CY) <= 25) g[y][x] = '.';
    }
  }
  carve(64, 38, 66, 40, '#');          /* 3x3 central violet reactor core spire */

  /* ── 9. North Dais Landing & Locked Exit to x2_arena ────────────── */
  carve(62, 19, 68, 24);               /* landing north of Heart out-door */
  carve(65, 19, 65, 23, ',');          /* single conduit seam to dais gate */

  /* ── Shared architecture metadata for look-core.ts ──────────────── */
  var SOCKETS = [
    { id: 'steel', flag: 'x_core_steel', x: 60, y: 79, col: '#3BD0E2', dim: '#0D2E40', label: 'SOCKET I (STEEL)' },
    { id: 'hands', flag: 'x_core_hands', x: 65, y: 79, col: '#FF6A4A', dim: '#3E1018', label: 'SOCKET II (HANDS)' },
    { id: 'eyes',  flag: 'x_core_eyes',  x: 70, y: 79, col: '#F28A2E', dim: '#42200F', label: 'SOCKET III (EYES)' }
  ];
  var TESLA_PTS = [
    [100, 24], [104, 24], [100, 29], [104, 29], /* 0..3: inner central chasm rim */
    [86, 11],  [118, 11], [86, 42],  [118, 42]  /* 4..7: outer platform corners */
  ];
  var RING_CANNONS = [
    { x: 31, y: 69, a: 2.35 },
    { x: 27, y: 46, a: Math.PI },
    { x: 31, y: 23, a: -2.35 }
  ];
  var SPIRAL_LENSES = [
    { x: 109, y: 60, a: 0 },
    { x: 100, y: 67, a: Math.PI / 2 },
    { x: 88,  y: 74, a: -Math.PI / 2 },
    { x: 74,  y: 67, a: Math.PI / 2 },
    { x: 62,  y: 74, a: -Math.PI / 2 },
    { x: 56,  y: 59, a: Math.PI }
  ];

  NEU.coreHall = {
    W: W, H: H, T: T,
    HEART_CX: HEART_CX, HEART_CY: HEART_CY,
    RING_CX: RING_CX, RING_CY: RING_CY, RING_RX: RING_RX, RING_RY: RING_RY,
    RAIL_OUTER: RAIL_OUTER, RAIL_INNER: RAIL_INNER,
    RING_PYLONS: RING_PYLONS, RING_CANNONS: RING_CANNONS,
    TESLA_PTS: TESLA_PTS, SPIRAL_LENSES: SPIRAL_LENSES,
    SOCKETS: SOCKETS,
    CHAIR: { x: 65, y: 5 },
    DAIS_GATE: { x: 65, y: 18 },
    done: function () { return !!(NEU.save && NEU.save.flagged('x_core_done')); },
    socketLit: function (flag: string) { return !!(NEU.save && NEU.save.flagged(flag)); },
    beatPhase: function (nowMs: number) {
      var p = NEU.coreHall.done() ? 2600 : 1500;
      return (nowMs % p) / p;
    }
  };

  /* ── Entities: floor painter, exits, sockets, logs, save, lamps ─── */
  function term(tx: number, ty: number, lines: string[]) {
    return { t: 'coreterm', x: tx, y: ty, lines: lines };
  }
  function lamp(tx: number, ty: number, r: number, col: string, a: number) {
    return { t: 'corelamp', x: tx, y: ty, r: r, col: col, a: a };
  }

  var entities: any[] = [
    { t: 'corefloor', x: 0, y: 0, roomSpan: true },
    { t: 'coreheart', x: HEART_CX, y: HEART_CY },
    { t: 'coregate', x: 65, y: 18 },
    { t: 'exit', x: 65, y: 89, to: 'x0_foyer', spawn: 'core', style: 'arch' },
    { t: 'exit', x: 65, y: 18, to: 'x2_arena', spawn: 'south', style: 'gate', locked: 'x_core_done' },
    { t: 'save', x: 70, y: 59 },
    /* Draedon logs — dry voice, max 60 chars per line */
    term(71, 84, [
      '* CORE HALL: three sockets feed one slow pulse.',
      '* each wing lends half a sentence; here they speak in pairs.'
    ]),
    term(60, 13, [
      '* OBSERVATION CHAIR: unoccupied since the last trial.',
      '* the seat stays angled toward the reactor.'
    ]),
    term(115, 49, [
      '* SPIRAL RAMP: optics calibrated to a steel cadence.',
      '* keep moving with the rotor; do not trust the corners.'
    ]),
    term(62, 59, [
      '* REACTOR CORE: this is an exam, not an execution.',
      '* endure three measures and the heart will quiet itself.'
    ]),
    /* 12 ambient architectural lamps (quiet dark floors, bone/violet/wing accents) */
    lamp(60, 81, 48, '#3BD0E2', 0.45),
    lamp(70, 81, 48, '#F28A2E', 0.45),
    lamp(50, 81, 44, '#9A7CFF', 0.42),
    lamp(19, 64, 56, '#3BD0E2', 0.42),
    lamp(19, 28, 56, '#FF6A4A', 0.40),
    lamp(65, 10, 74, '#9A7CFF', 0.60),
    lamp(78, 12, 46, '#3BD0E2', 0.40),
    lamp(92, 17, 54, '#9A7CFF', 0.42),
    lamp(112, 37, 54, '#F28A2E', 0.42),
    lamp(112, 49, 44, '#9A7CFF', 0.45),
    lamp(82, 71, 52, '#3BD0E2', 0.42),
    lamp(68, 59, 60, '#E6C15A', 0.55)
  ];
  SOCKETS.forEach(function (sk) {
    entities.push({ t: 'coresocket', x: sk.x, y: sk.y, solid: true, sk: sk });
  });

  /* ── Chamber Scripts ────────────────────────────────────────────── */
  /* Chamber 1 (ring): Steel + Hands — rails and shells on a ring bridge */
  function* runRing(c: any) {
    var cannons = RING_CANNONS.map(function (o) {
      return c.foe({ k: 'prop', x: o.x, y: o.y, a: o.a, look: 'core_cannon', tone: 'red' });
    });

    /* Helper: nearest cannon walks a line of artillery shells down the bridge + plasma fan */
    function* shellLine(count: number, stepPx: number, warn: number, r: number, withVolley: boolean) {
      var F = c.p, order = cannons.slice().sort(function (a: any, b: any) {
        return Math.hypot(a.x - F.x, a.y - F.y) - Math.hypot(b.x - F.x, b.y - F.y);
      });
      var best = order[0];
      c.set(best, 'aim');
      best.a = Math.atan2(F.y - best.y, F.x - best.x);
      yield* c.over(Math.round(c.d(22, 14)), function (u: number) { best.glow = u; best.a = Math.atan2(F.y - best.y, F.x - best.x); });
      c.set(best, 'fire'); best.kick = 1;
      /* Tangent along the bridge ellipse near the player */
      var ang = Math.atan2((F.y / LT - RING_CY) / RING_RY, (F.x / LT - RING_CX) / RING_RX);
      var tx = -Math.sin(ang), ty = Math.cos(ang);
      var dir = (F.vx * tx + F.vy * ty) >= 0 ? 1 : -1;
      for (var k = 0; k < count; k++) {
        var lead = c.w.hard > 0.65 ? 18 : 0;
        var sx = F.x + F.vx * lead + tx * dir * (k * stepPx - stepPx * 0.5);
        var sy = F.y + F.vy * lead + ty * dir * (k * stepPx - stepPx * 0.5);
        if (!c.w.solid(sx, sy)) {
          c.hz({ k: 'blast', skin: 'missile', tone: 'red', x: sx, y: sy, r: r, warn: warn, on: 10, off: 14 });
          c.sfx('ares/lock', 0.25);
        }
        yield Math.round(c.d(14, 8));
      }
      if (withVolley) {
        var shooters = c.w.hard > 0.65 ? [order[0], order[1]] : [order[0]];
        var v = c.d(2.4, 4.4);
        var half = c.w.hard > 0.65 ? 3 : 1;
        shooters.forEach(function (sh: any) {
          var a0 = c.lead(sh.x, sh.y, v, c.d(0.3, 0.85));
          sh.a = a0; sh.kick = 1;
          for (var j = -half; j <= half; j++) {
            c.shot(sh.x + Math.cos(a0) * 18, sh.y + Math.sin(a0) * 18, a0 + j * c.d(0.28, 0.14), v, { skin: 'plasma', tone: 'red', r: 6 });
          }
        });
        c.sfx('ares/burst', 0.35);
      }
      best.glow = 0; c.set(best, 'idle');
    }

    /* Phrase A: shown harmless/clear first — one outer rail snake */
    yield* c.snake(RAIL_OUTER_L, { n: 10, gap: 22, v: c.d(3.4, 5.4), r: 10, skin: 'spark', tone: 'cyan' });
    yield Math.round(c.d(24, 10));

    /* Main loop: alternating rail snakes + walking cannon shell lines, then twin-rail twist */
    for (var cycle = 0; ; cycle++) {
      var twist = cycle >= 1 || c.w.hard > 0.65;
      /* Beat 1: inner rail snake + walking artillery shells */
      c.go(c.snake(RAIL_INNER_L, { n: Math.round(c.d(10, 18)), gap: 19, v: c.d(3.6, 5.8), r: 11, skin: 'spark', tone: 'cyan' }));
      yield Math.round(c.d(34, 14));
      yield* shellLine(Math.round(c.d(2, 6)), c.d(84, 52), Math.round(c.d(62, 34)), c.d(34, 58), twist && c.w.hard > 0.5);
      yield Math.round(c.d(48, 12));

      /* Beat 2: outer rail snake (reversed) + cannon barrage */
      c.go(c.snake(RAIL_OUTER_REV_L, { n: Math.round(c.d(10, 18)), gap: 19, v: c.d(3.6, 5.8), r: 11, skin: 'spark', tone: 'cyan' }));
      yield Math.round(c.d(30, 12));
      yield* shellLine(Math.round(c.d(2, 6)), c.d(80, 50), Math.round(c.d(60, 32)), c.d(36, 60), true);
      yield Math.round(c.d(44, 10));

      /* Beat 3 (twist): opposing staggered snakes + double cannon volley */
      if (twist) {
        c.go(c.snake(RAIL_OUTER_L, { n: Math.round(c.d(10, 16)), gap: 19, v: c.d(3.8, 6.0), r: 11, skin: 'spark', tone: 'cyan' }));
        yield Math.round(c.d(50, 24));
        c.go(c.snake(RAIL_INNER_REV_L, { n: Math.round(c.d(10, 16)), gap: 19, v: c.d(3.8, 6.0), r: 11, skin: 'spark', tone: 'cyan' }));
        yield Math.round(c.d(38, 16));
        yield* shellLine(Math.round(c.d(2, 6)), c.d(82, 52), Math.round(c.d(60, 32)), c.d(36, 58), true);
        yield Math.round(c.d(46, 12));
      }
    }
  }

  /* Chamber 2 (platforms): Hands + Eyes — arcs and colour sheets on four platforms (hold 45 s) */
  function* runPlatforms(c: any) {
    var pylons = TESLA_PTS.map(function (p) {
      return c.foe({ k: 'prop', x: p[0], y: p[1], look: 'core_tesla', tone: 'cyan' });
    });

    /* Link pairs of pylon indices [a, b] with announced tesla arcs */
    function* linkArcs(pairs: [number, number][], warn: number, on: number) {
      var used: any[] = [];
      pairs.forEach(function (pr) {
        var a = pylons[pr[0]], b = pylons[pr[1]];
        c.set(a, 'aim'); c.set(b, 'aim'); a.glow = 0.8; b.glow = 0.8;
        used.push(a, b);
        c.hz({ k: 'arc', skin: 'tesla', tone: 'cyan', x: a.x, y: a.y, x2: b.x, y2: b.y, w: c.d(11, 18), warn: warn, on: on, off: 10 });
      });
      c.sfx('beam/charge', 0.35);
      yield warn;
      used.forEach(function (f) { c.set(f, 'fire'); f.glow = 1; });
      c.sfx('ares/tesla', 0.5);
      yield on;
      used.forEach(function (f) { c.set(f, 'idle'); f.glow = 0; });
    }

    /* Targeted tesla cross-arc anchored on the player's current quadrant (always announced >=38 ticks!) */
    function* snapArc(warn: number, on: number, cross: boolean) {
      var q = c.q, px = c.p.x, py = c.p.y;
      var w = c.d(12, 20);
      c.hz({ k: 'arc', skin: 'tesla', tone: 'cyan', x: q.x0 + 24, y: py, x2: q.x1 - 24, y2: py, w: w, warn: warn, on: on, off: 10 });
      if (cross) {
        c.hz({ k: 'arc', skin: 'tesla', tone: 'cyan', x: px, y: q.y0 + 24, x2: px, y2: q.y1 - 24, w: w, warn: warn, on: on, off: 10 });
      }
      c.sfx('beam/charge', 0.35);
      yield warn;
      c.sfx('ares/tesla', 0.55);
      yield on;
    }

    /* Controlled colour sheet with deterministic direction */
    function* colorSheet(rule: 'move' | 'still', dir: 'x' | 'y', from: number, v: number) {
      var q = c.q, hor = dir === 'x', w = 26;
      var dur = Math.ceil((hor ? q.w : q.h) / v);
      c.sfx(rule === 'move' ? 'twins/glint-orange' : 'twins/glint-green', 0.75);
      var h = c.hz({
        k: 'zone', skin: 'field', rule: rule, tone: rule === 'move' ? 'orange' : 'green',
        x: hor ? (from > 0 ? q.x0 : q.x1) : q.cx,
        y: hor ? q.cy : (from > 0 ? q.y0 : q.y1),
        w: hor ? w : q.w, h: hor ? q.h : w,
        warn: Math.round(c.d(38, 30)), on: dur, off: 8
      });
      yield Math.round(c.d(38, 30));
      if (hor) h.vx = v * from; else h.vy = v * from;
      yield dur;
    }

    /* Aimed tesla spark volley + optional ring pulse from pylons */
    function cornerVolley(idxs: number[], ringPulse?: boolean) {
      var v = c.d(2.0, 4.3);
      var half = c.w.hard > 0.65 ? 3 : 1;
      idxs.forEach(function (idx) {
        var f = pylons[idx], a = c.lead(f.x, f.y, v, c.d(0.2, 0.9));
        f.kick = 1; c.set(f, 'fire');
        for (var j = -half; j <= half; j++) {
          c.shot(f.x, f.y, a + j * c.d(0.32, 0.13), v, { skin: 'tesla', tone: 'cyan', r: 6 });
        }
        if (ringPulse && c.w.hard > 0.55) {
          c.burstRing(f.x, f.y, { n: Math.round(c.d(14, 28)), v: c.d(2.0, 3.8), gaps: 2, gw: c.d(0.45, 0.24), shot: { skin: 'tesla', tone: 'cyan' } });
        }
      });
      c.sfx('ares/burst', 0.3);
    }

    var warnA = Math.round(c.d(54, 32));
    var sv = c.d(5.0, 6.8);

    /* ── Act 1 (0–9 s): introduce orange & green sheets, then tesla net alone ── */
    yield* colorSheet('move', 'x', 1, sv * 0.92);
    yield 20;
    yield* colorSheet('still', 'y', 1, sv * 0.92);
    yield 20;
    yield* linkArcs([[0, 1], [2, 3], [4, 7]], warnA, 60);
    if (c.w.hard > 0.65) cornerVolley([0, 3], true);
    yield 20;

    /* ── Act 2 (9–30 s): duet — shifting tesla nets + snap arcs + alternating colour sheets ── */
    /* Net 1: Bridge net + Orange (move) sheet horizontally + snap arc on hard */
    c.go(linkArcs([[4, 7], [2, 3], [0, 2]], warnA, 110));
    if (c.w.hard > 0.55) { c.go(snapArc(warnA, 32, true)); cornerVolley([4, 5, 6], true); }
    yield 28;
    yield* colorSheet('move', 'x', -1, sv);
    yield 24;

    /* Net 2: Counter-diagonal & outer rails (center clear for still!) + Green (still) sheet */
    c.go(linkArcs([[5, 6], [0, 1], [4, 6]], warnA, 110));
    yield 36;
    yield* colorSheet('still', 'x', 1, sv);
    if (c.w.hard > 0.55) { cornerVolley([4, 7, 1, 2], true); c.go(snapArc(warnA, 30, true)); }
    yield 24;

    /* Net 3: South & East bridges + snap arc + Orange (move) sheet vertically */
    c.go(linkArcs([[2, 3], [1, 3], [5, 2], [6, 1]], warnA, 110));
    c.go(snapArc(warnA, 28, c.w.hard > 0.5));
    if (c.w.hard > 0.45) cornerVolley([0, 3, 5, 6], true);
    yield 28;
    yield* colorSheet('move', 'y', -1, sv);
    yield 24;

    /* Net 4: North & West bridges + Green (still) sheet vertically */
    c.go(linkArcs([[0, 1], [0, 2], [5, 7]], warnA, 110));
    yield 36;
    yield* colorSheet('still', 'y', 1, sv);
    if (c.w.hard > 0.5) cornerVolley([1, 2, 4, 7], true);
    yield 24;

    /* ── Act 3 (30–45 s): twist — shifting nets + twin sheets + snap arcs + tesla bursts ── */
    c.go(linkArcs([[4, 7], [5, 6], [2, 3]], warnA, 120));
    c.go(snapArc(warnA, 32, c.w.hard > 0.45));
    if (c.w.hard > 0.4) cornerVolley([4, 5, 6, 7], true);
    yield 28;
    c.go(colorSheet('move', 'x', 1, sv * 1.05));
    yield Math.round(c.d(118, 86));
    yield* colorSheet('still', 'y', -1, sv);
    yield 22;

    c.go(linkArcs([[6, 7], [4, 5], [0, 3], [1, 2]], warnA, 120));
    c.go(snapArc(warnA, 32, c.w.hard > 0.45));
    if (c.w.hard > 0.4) cornerVolley([0, 1, 2, 3], true);
    yield 28;
    c.go(colorSheet('move', 'y', 1, sv * 1.05));
    yield Math.round(c.d(118, 86));
    yield* colorSheet('still', 'x', -1, sv * 1.05);
    if (c.w.hard > 0.65) {
      yield 18;
      c.go(snapArc(warnA, 32, true));
      cornerVolley([4, 5, 6, 7], true);
      yield* colorSheet('move', 'x', 1, sv * 1.08);
    }
    yield 30;
  }

  /* Chamber 3 (spiral): Eyes + Steel — inward spiral ramp with lens rays and light rotors */
  function* runSpiral(c: any) {
    var lenses = SPIRAL_LENSES.map(function (o, i) {
      return c.foe({ k: 'prop', x: o.x, y: o.y, a: o.a, look: 'core_lens', tone: i % 2 ? 'green' : 'orange' });
    });
    var rEast = c.foe({ k: 'prop', x: 82, y: 70, look: 'core_rotor', tone: 'cyan' });
    var rWest = c.foe({ k: 'prop', x: 51, y: 65, look: 'core_rotor', tone: 'cyan' });

    /* Two continuous light rotors mounted in the widened spiral plazas */
    c.set(rEast, 'fire'); c.set(rWest, 'fire');
    c.go(c.sweep({ x: rEast.x, y: rEast.y, arms: 2, va: c.d(0.014, 0.024), dur: 1e6, w: 12, warn: 48, len: 205, skin: 'rotor', tone: 'cyan' }));
    c.go(c.sweep({ x: rWest.x, y: rWest.y, arms: 2, va: -c.d(0.0145, 0.024), dur: 1e6, w: 12, warn: 48, len: 205, skin: 'rotor', tone: 'cyan' }));

    /* Periodic cyan steel orb rings & shock waves from the active rotor hubs on harder tiers */
    c.go((function* () {
      yield 40;
      for (var k = 0; ; k++) {
        if (c.w.hard > 0.5) {
          var hub = Math.hypot(c.p.x - rEast.x, c.p.y - rEast.y) < Math.hypot(c.p.x - rWest.x, c.p.y - rWest.y) ? rEast : rWest;
          if (k % 2 === 0) {
            c.burstRing(hub.x, hub.y, { n: Math.round(c.d(14, 30)), v: c.d(2.0, 2.9), gaps: 2, gw: c.d(0.46, 0.23), shot: { skin: 'pulse', tone: 'cyan' } });
          } else if (c.w.hard > 0.65) {
            c.wave(hub.x, hub.y, { gaps: 3, gw: 0.28, v: 2.9, w: 11, warn: 32, on: 170 });
          }
        }
        yield Math.round(c.d(140, 52));
      }
    })());

    function* fireLens(f: any, ang: number, sweepVa: number, warn: number, on: number, orbs: boolean) {
      c.set(f, 'aim'); f.a = ang;
      yield* c.over(Math.round(c.d(18, 10)), function (u: number) { f.glow = u; });
      c.hz({ k: 'beam', skin: 'lens', tone: f.tone, x: f.x, y: f.y, a: ang, va: sweepVa, len: 520, w: c.d(10, 16), warn: warn, on: on, off: 10 });
      c.sfx('beam/charge', 0.35);
      yield warn;
      c.set(f, 'fire'); f.kick = 1; c.sfx('beam/start', 0.45);
      if (orbs) {
        var v = c.d(2.2, 3.4);
        var half = c.w.hard > 0.65 ? 2 : 1;
        for (var j = -half; j <= half; j++) {
          c.shot(f.x + Math.cos(ang) * 14, f.y + Math.sin(ang) * 14, ang + j * c.d(0.30, 0.15), v, { skin: 'lens', tone: f.tone, r: 6 });
        }
      }
      yield on;
      f.glow = 0; c.set(f, 'idle');
    }

    /* Shown clear first: one gentle lens ray across the east entry leg */
    yield* fireLens(lenses[0], 0.12, -0.005, 50, 20, false);
    yield Math.round(c.d(24, 16));

    /* Main loop: alternating sweeping lens rays along the spiral + aimed prism fans */
    for (var cycle = 0; ; cycle++) {
      var warn = Math.round(c.d(52, 34));
      var on = Math.round(c.d(18, 24));
      var twist = cycle >= 1 || c.w.hard > 0.6;

      /* Nearest lens fires one sweeping ray + prism fan */
      var near = lenses.slice().sort(function (a: any, b: any) {
        return Math.hypot(a.x - c.p.x, a.y - c.p.y) - Math.hypot(b.x - c.p.x, b.y - c.p.y);
      });
      var aN0 = c.lead(near[0].x, near[0].y, 6, c.d(0.15, 0.55));
      c.go(fireLens(near[0], aN0 - (cycle % 2 ? 0.18 : -0.18), (cycle % 2 ? 0.005 : -0.005), warn, on, true));
      yield Math.round(c.d(72, 44));

      /* Alternating cross-corridor lens pair (crosses perpendicular to corridor, never blocks flow) */
      var pair = cycle % 2 === 0 ? [lenses[1], lenses[4]] : [lenses[2], lenses[5]];
      pair.forEach(function (ln: any, idx: number) {
        var ang = ln.o.a + (cycle % 2 ? 0.25 : -0.25);
        c.go(fireLens(ln, ang, (idx % 2 ? 0.004 : -0.004), warn, on, twist));
      });
      yield Math.round(c.d(74, 46));
    }
  }

  /* Chamber 4 (heart): The Heart Itself — hold (~57 s, 3 phrases, ends by itself) */
  function* runHeart(c: any) {
    var cx = (HEART_CX + 0.5) * LT, cy = (HEART_CY + 0.5) * LT;
    var coreProp = c.foe({ k: 'prop', x: HEART_CX, y: HEART_CY, look: 'core_rotor', tone: 'violet' });
    coreProp.hide = true;   /* look-core's coreheart draws the monumental reactor spire */

    function pulseWave(gaps: number, gw: number, v: number, va: number, tone: any) {
      var a = c.aim(cx, cy) + c.r.range(-0.55, 0.55);
      c.sfx('nuke/lock', 0.32);
      return c.hz({
        k: 'ring', skin: 'light', tone: tone || 'violet',
        x: cx, y: cy, r: 44, gr: v, w: 12, a: a, va: va,
        warn: Math.round(c.d(36, 26)),
        on: Math.ceil(720 / v), off: 12,
        gaps: Array.from({ length: gaps }, function (_, i) { return [i / gaps * Math.PI * 2, gw]; }).flat()
      });
    }

    function* bloomRose(k: number, n: number, v: number, tone: any, aOff?: number) {
      var a0 = aOff !== undefined ? aOff : c.r.range(0, Math.PI * 2);
      yield* c.tell(cx, cy, 56, Math.round(c.d(34, 24)));
      for (var i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2;
        var sp = v * (0.44 + 0.56 * Math.abs(Math.cos(k * a / 2)));
        c.shot(cx + Math.cos(a0 + a) * 34, cy + Math.sin(a0 + a) * 34, a0 + a, sp, { skin: 'pulse', tone: tone, r: 6 });
      }
      c.sfx('pulse/push', 0.65);
    }

    /* ── PHRASE 1 (~18 s): Pulse rings with moving doors ────────────── */
    /* Shown clear first: one slow ring with wide steady doors */
    pulseWave(3, c.d(0.48, 0.30), c.d(1.8, 2.7), 0, 'violet');
    yield 86;

    /* Full: beating pulse rings whose doors turn clockwise & counter-clockwise */
    var p1Beats = c.w.hard > 0.65 ? 12 : 9;
    for (var p1 = 0; p1 < p1Beats; p1++) {
      var dir = p1 % 2 === 0 ? 1 : -1;
      var spin = dir * c.d(0.008, 0.017);
      pulseWave(c.w.hard > 0.75 && p1 % 3 === 1 ? 2 : 3, c.d(0.42, 0.23), c.d(1.95, 2.75), spin, p1 % 3 === 2 ? 'cyan' : 'violet');
      if (c.w.hard > 0.75 && p1 % 3 === 1) {
        yield 32;
        pulseWave(3, 0.25, 2.35, -spin, 'cyan');
      }
      /* Twist: radial orb accents between beats */
      if (p1 >= 4) {
        yield Math.round(c.d(42, 26));
        var baseA = c.aim(cx, cy) + (p1 % 2 ? 0.25 : -0.25);
        var spokes = Math.round(c.d(6, 16));
        for (var s = 0; s < spokes; s++) {
          var sa = baseA + s / spokes * Math.PI * 2;
          c.shot(cx + Math.cos(sa) * 36, cy + Math.sin(sa) * 36, sa, c.d(2.0, 2.85), { skin: 'pulse', tone: 'violet', r: 6 });
        }
        yield Math.round(c.d(52, 30));
      } else {
        yield Math.round(c.d(94, 58));
      }
    }
    yield 52;   /* breath of quiet before Phrase 2 */

    /* ── PHRASE 2 (~19 s): Roses of bullets that open on the beat ───── */
    /* Shown clear first: one 5-petal violet rose */
    yield* bloomRose(5, Math.round(c.d(36, 74)), c.d(2.1, 2.75), 'violet');
    yield Math.round(c.d(76, 48));

    /* Full: rhythmic alternating roses on the beat, with counter-turning pulse rings */
    var p2Beats = c.w.hard > 0.65 ? 9 : 7;
    for (var p2 = 0; p2 < p2Beats; p2++) {
      var petals = p2 % 2 === 0 ? 5 : 4;
      var col = p2 % 3 === 1 ? 'cyan' : 'violet';
      yield* bloomRose(petals, Math.round(c.d(38, 86)), c.d(2.2, 2.85), col);
      if (p2 % 2 === 1 || c.w.hard > 0.75) {
        pulseWave(c.w.hard > 0.75 ? 2 : 3, c.d(0.40, 0.22), c.d(1.9, 2.65), (p2 % 2 === 1 ? 1 : -1) * c.d(0.007, 0.015), 'violet');
      }
      /* Twist on second half: offset second bloom */
      if (p2 >= 3) {
        yield Math.round(c.d(26, 18));
        c.go(bloomRose(3, Math.round(c.d(26, 56)), c.d(2.0, 2.7), 'gold', c.aim(cx, cy) + 0.4));
        yield Math.round(c.d(84, 52));
      } else {
        yield Math.round(c.d(74, 48));
      }
    }
    yield 54;   /* breath of quiet before Phrase 3 */

    /* ── PHRASE 3 (~19 s): The light rotor with the floor board ─────── */
    /* Shown clear first: two floor-board beats alone so the squares read */
    yield* c.checker({ cell: 128, beats: 2, every: Math.round(c.d(84, 56)), warn: Math.round(c.d(50, 36)), on: 14, skin: 'field' });
    yield 16;

    /* Full + twist: light rotor turns from the reactor spire (reversing halfway!) over the floor board */
    var rotorArms = c.w.hard > 0.7 ? 3 : 2;
    var rotorDur = Math.round(c.d(860, 880));
    var rotorVa = c.d(0.009, 0.0165);
    c.go(c.sweep({ x: cx, y: cy, arms: rotorArms, va: rotorVa, dur: rotorDur, w: 13, warn: 54, flip: Math.round(rotorDur * 0.48), len: 740, skin: 'rotor', tone: 'violet' }));
    yield 54;
    var chkBeats = c.w.hard > 0.65 ? 9 : 6;
    for (var cb = 0; cb < chkBeats; cb++) {
      c.go(c.checker({ cell: 128, beats: 1, every: Math.round(c.d(90, 58)), warn: Math.round(c.d(50, 36)), on: 15, skin: 'field' }));
      if (cb === 2 || cb === 5) {
        pulseWave(3, c.d(0.42, 0.25), c.d(1.9, 2.65), (cb % 2 ? 1 : -1) * c.d(0.007, 0.015), 'violet');
      }
      yield Math.round(c.d(92, 62));
    }

    /* Closing flourish: one final pulse ring as the rotor spins down */
    pulseWave(4, c.d(0.44, 0.28), c.d(1.9, 2.9), -c.d(0.006, 0.014), 'violet');
    yield Math.round(c.d(170, 140));

    /* Reactor goes quiet */
    c.sfx('holo/in', 0.8);
    yield 30;
  }

  /* ── Register x_core_hall ───────────────────────────────────────── */
  G.room('x_core_hall', {
    tileset: 'exo',
    tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: {
      south:   { x: 65, y: 86, face: 'up' },
      north:   { x: 65, y: 20, face: 'down' },
      default: { x: 65, y: 86, face: 'up' }
    },
    /* Lift camera slightly in the North Gallery so Draedon's empty chair high on the wall frames clearly */
    camLift: function (px: number, py: number) {
      return py < 16 * T && px > 52 * T && px < 78 * T ? 42 : 0;
    },
    entities: entities
  }, {
    look: 'core',
    doors: [
      { x: 45, y: 9,  n: 6, dir: 'v', ch: 'ring',      way: 'out', look: 'steel' },
      { x: 83, y: 9,  n: 6, dir: 'v', ch: 'platforms', way: 'in',  look: 'core' },
      { x: 110, y: 45, n: 5, dir: 'h', ch: 'platforms', way: 'out', look: 'core' },
      { x: 60, y: 56, n: 7, dir: 'v', ch: 'spiral',    way: 'out', look: 'steel' },
      { x: 63, y: 54, n: 5, dir: 'h', ch: 'heart',     way: 'in',  look: 'core' },
      { x: 63, y: 24, n: 5, dir: 'h', ch: 'heart',     way: 'out', look: 'core' }
    ],
    chambers: [
      {
        id: 'ring', rect: [8, 9, 44, 84], goal: 'cross', out: [41, 9, 44, 14],
        back: { x: 47, y: 81, face: 'left' }, tone: 'cyan',
        run: runRing
      },
      {
        id: 'platforms', rect: [84, 9, 120, 44], goal: 'hold',
        back: { x: 80, y: 12, face: 'right' }, tone: 'orange',
        run: runPlatforms
      },
      {
        id: 'spiral', rect: [46, 54, 117, 75], goal: 'cross', out: [56, 56, 59, 62],
        back: { x: 112, y: 51, face: 'down' }, tone: 'green',
        run: runSpiral
      },
      {
        id: 'heart', rect: [47, 25, 83, 53], goal: 'hold',
        back: { x: 65, y: 58, face: 'up' }, tone: 'violet',
        run: runHeart,
        onClear: function (api: any) {
          if (api && api.flag) api.flag('x_core_done', 1);
          if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger();
          if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#9A7CFF' });
          if (api && api.say) api.say(['* the reactor goes quiet.', '* the north gate to the dais is open.'], 'draedon');
        }
      }
    ]
  });

  NEU.act4RoomsX = (NEU.act4RoomsX || []).concat(['x_core_hall']);
})();
