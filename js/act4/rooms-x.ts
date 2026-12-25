/* rooms-x.js — Draedon's hangar, one continuous map: airlock, gallery over the
   hangar, three test chambers, the dais. x0_foyer and x2_arena stay as its two
   areas, so old saves, exits and spawns keep working. The chambers teach the
   fight with the hands: cut the open vent, knock the ball back, obey the eye.
   NEU.lab is their clockwork (look-lab.js only draws it). */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;
  var T = 16, W = 62, H = 22, SPLIT = 49;

  E.tileset('exo', {
    solid: '#',
    colours: { '#': '#0B0912', '.': '#17131F', ',': '#10252E', '=': '#5A4A22' }
  });

  /* ── the map ──────────────────────────────────────────────────── */
  var cells: string[][] = [], x, y;
  for (y = 0; y < H; y++) { cells.push([]); for (x = 0; x < W; x++) cells[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) {
    for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) cells[j][i] = ch || '.';
  }
  carve(1, 2, 8, 14);      /* the reception hall, once the airlock */
  carve(4, 5, 6, 7, '#');  /* the stair's tower, standing in the middle of it */
  carve(3, 2, 6, 2, '#');  /* the desk */
  [[2, 4], [7, 4], [2, 12], [7, 12]].forEach(function (c) { carve(c[0], c[1], c[0], c[1], '#'); });   /* columns */
  carve(9, 9, 9, 10);      /* its inner bulkhead */
  carve(10, 8, 47, 11);    /* the gallery */
  carve(15, 12, 16, 12); carve(29, 12, 30, 12); carve(39, 12, 40, 12);   /* chamber doors */
  carve(11, 13, 22, 19);   /* vents */
  carve(25, 13, 34, 17);   /* hands: the arm lives in the wall below */
  carve(36, 13, 45, 17);   /* eyes */
  carve(47, 12, 47, 14); carve(48, 14, 48, 14);                          /* the service duct */
  carve(48, 9, 48, 10);    /* the dais door */
  carve(49, 6, 60, 16);    /* the dais */
  carve(1, 10, 47, 10, ',');
  carve(48, 10, 51, 10, ',');
  carve(47, 9, 47, 9, '='); carve(47, 11, 47, 11, '=');
  var rows = cells.map(function (r) { return r.join(''); });

  /* ── chambers: numbers shared with the art ────────────────────── */
  var VENTS = [[14, 16], [16, 16], [19, 16], [15, 17], [17, 17], [18, 17]];
  var VENT_ORDER = [0, 4, 2, 3, 1, 5];
  var LANES = [27, 29, 32], LANE_ORDER = [1, 0, 2, 0, 1, 2], MUZZLE = 18 * T + 2;
  var EYE_SEQ = 'ogoggoog';   /* orange spares movers, green spares those who stand */
  var ZONE = { vent: [11, 13, 22, 19], hand: [25, 13, 34, 17], eye: [36, 13, 45, 17] };
  var SAID = {
    vent: ['* a seam that opens is a seam that can be cut.'],
    hand: ['* returned to sender. you are already better than the courier.'],
    eye: ['* you moved, and you did not. both lenses approve.']
  };
  var KINDS = ['vent', 'hand', 'eye'];

  function fresh(): any {
    return {
      v: { n: 0, spent: {}, phase: 'rest', t: 0.6, open: VENT_ORDER[0], clang: -1, clangT: 0 },
      h: { n: 0, phase: 'aim', t: 0.9, lane: LANE_ORDER[0], x: (LANES[LANE_ORDER[0]] + 0.5) * T, ball: null, flash: 0 },
      y: { n: 0, i: 0, t: 1.0, sheet: null, judged: false, col: EYE_SEQ.charAt(0), caught: 0 },
      knock: 0, px: 0, py: 0, speed: 0,
      ping: -1, bulk: 0, bulkT: -1   /* the gate's answer; the bulkhead's opening, 0 shut to 1 */
    };
  }
  var S = fresh();

  function api() { return E.api; }
  /* a passed test opens the wing behind it; the wing's warden keeps the core the dais gate counts */
  var CORE = { vent: 'steel', hand: 'hands', eye: 'eyes' }, CORE_DONE = 'x_core_done|exo_won', MERCY = 12;
  function has(f) { return !!(NEU.save && NEU.save.flagged(f)); }
  function lit(k) { return has('x_lamp_' + k); }
  function core(k) { return CORE_DONE.split('|').some(has) || has('x_core_' + CORE[k]); }
  function gateOpen() { return KINDS.every(core); }
  /* the way round: for someone the gate has turned away and the wings have beaten */
  function mercy() { return has('x_gate') && (Number(NEU.save.flag('gauntlet_deaths')) || 0) >= MERCY; }
  function sfx(n) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); }
  function juice(tier, o?) { if (NEU.juice && NEU.juice.hit) NEU.juice.hit(tier, o); }
  function ent(t) { var es = api().ents(), i; for (i = 0; i < es.length; i++) if (es[i].t === t) return es[i]; return null; }
  function kill(t) { var es = api().ents(), i; for (i = 0; i < es.length; i++) if (es[i].t === t) es[i].dead = true; }
  function inside(p, z) {
    var cx = Math.floor(p.x / T), cy = Math.floor((p.y - 1) / T);
    return cx >= z[0] && cx <= z[2] && cy >= z[1] && cy <= z[3];
  }

  /* a small stagger on the scripted stick: it respects walls, and nothing is lost */
  function knock(dx, dy) {
    var a = api();
    if (S.knock > 0 || !a.cine) return;
    S.knock = 0.16;
    a.cine(true); a.pace(130, 4000); a.drive(dx, dy);
    sfx('hurt');
    juice('small', { dx: dx, dy: dy });
  }

  function solve(k) {
    if (lit(k)) return;
    api().flag('x_lamp_' + k, 1);
    sfx('stinger');
    juice('large', { colour: '#E6C15A' });
    api().say(SAID[k].concat('* the door behind it is open. bring me what is at the end.'), 'draedon');
  }

  /* Z on the shut dais door: it shows what it is waiting for */
  function press() {
    if (gateOpen() || S.ping >= 0) return;
    S.ping = 0; sfx('locked');
    api().flag('x_gate', 1);
  }

  /* which vent the blade is over: six sit side by side, so near counts for more than facing */
  var FACE = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function aim(at?) {
    var p = at || api().player, f = FACE[p.face] || FACE.down, best = -1, bs = Infinity;
    VENTS.forEach(function (c, i) {
      var dx = (c[0] + 0.5) * T - p.x, dy = (c[1] + 0.5) * T - (p.y - 4), d = Math.hypot(dx, dy), s = d - 6 * (dx * f[0] + dy * f[1]) / (d || 1);
      if (!S.v.spent[i] && d < 30 && s < bs) { bs = s; best = i; }
    });
    return best;
  }

  /* Z on a vent: only an open one can be cut */
  function strike(i) {
    var v = S.v, p;
    if (lit('vent') || v.spent[i]) return false;
    if (v.phase === 'open' && v.open === i) {
      v.spent[i] = 1; v.n += 1; v.phase = 'rest'; v.t = 0.45;
      sfx('tick'); juice('medium');
      if (v.n >= VENTS.length) solve('vent'); else v.open = VENT_ORDER[v.n];
      return true;
    }
    v.clang = i; v.clangT = 0.3; sfx('locked');
    p = api().player;
    knock(Math.abs(p.x - (VENTS[i][0] + 0.5) * T) > 10 ? (p.x > (VENTS[i][0] + 0.5) * T ? 1 : -1) : 0, p.y > VENTS[i][1] * T + 8 ? 1 : -1);
    return false;
  }

  /* is the ball where a blade can meet it */
  function reachable(p) {
    var b = S.h.ball;
    return !!(b && b.vy < 0 && Math.abs(b.x - p.x) < 15 && b.y - p.y > -8 && b.y - p.y < 38);
  }
  /* `at` stands in for the player in headless runs */
  function bat(at?) {
    var b = S.h.ball, p = at || api().player;
    if (!reachable(p)) return false;
    b.vy = -b.vy * 1.7;
    sfx('snap'); juice('medium', { dx: 0, dy: 1 });
    return true;
  }

  function stepVents(dt) {
    var v = S.v;
    if (v.clangT > 0) v.clangT -= dt;
    v.t -= dt;
    if (v.t > 0) return;
    if (v.phase === 'rest') { v.phase = 'warm'; v.t = 0.55; }
    else if (v.phase === 'warm') { v.phase = 'open'; v.t = 2.5 - v.n * 0.18; sfx('ui'); }
    else { v.phase = 'rest'; v.t = 0.5; }   /* missed: the same vent comes round again */
  }

  function stepHand(dt, p) {
    var h = S.h, b = h.ball, want = (LANES[h.lane] + 0.5) * T;
    if (h.flash > 0) h.flash -= dt;
    h.x += Math.max(-220 * dt, Math.min(220 * dt, want - h.x));
    if (h.phase === 'fly') {
      b.y += b.vy * dt;
      if (b.vy > 0 && b.y >= MUZZLE) {   /* home: into the barrel that threw it */
        h.ball = null; h.flash = 0.35; h.n += 1; sfx('tick'); juice('medium');
        if (h.n >= LANE_ORDER.length) { h.phase = 'done'; solve('hand'); }
        else { h.phase = 'aim'; h.t = 0.9; h.lane = LANE_ORDER[h.n]; }
      } else if (b.vy < 0 && ((Math.abs(b.x - p.x) < 12 && b.y - p.y < -8 && b.y - p.y > -20) || b.y < 13 * T + 6)) {
        if (b.y >= 13 * T + 6) knock(0, -1);
        h.ball = null; h.phase = 'aim'; h.t = 0.9; sfx('locked');
      }
      return;
    }
    h.t -= dt;
    if (h.t > 0) return;
    if (h.phase === 'aim') { h.phase = 'wind'; h.t = 0.55; }
    else if (h.phase === 'wind') {
      h.phase = 'fly'; h.x = want; h.ball = { x: want, y: MUZZLE, vy: -(100 + h.n * 14) }; sfx('whoosh');
    }
  }

  function stepEye(dt, p) {
    var e = S.y;
    if (e.caught > 0) e.caught -= dt;
    if (e.sheet === null) {
      e.t -= dt;
      if (e.t <= 0) { e.sheet = 46 * T; e.judged = false; sfx('whoosh'); }
      return;
    }
    e.sheet -= 210 * dt;
    if (!e.judged && e.sheet <= p.x) {
      e.judged = true;
      if (e.col === 'o' ? S.speed > 30 : S.speed < 30) {
        e.n += 1; sfx('tick');
        if (e.n >= EYE_SEQ.length) solve('eye');
      } else { e.n = 0; e.i = -1; e.caught = 0.4; knock(-1, 0); }
    }
    if (e.sheet < 36 * T) {
      e.sheet = null; e.i += 1; e.col = EYE_SEQ.charAt(e.i % EYE_SEQ.length); e.t = 0.85;
    }
  }

  function stepBulk(dt) {
    var was = S.bulkT;
    if (was < 0) return;
    S.bulkT += dt;
    if (was < 0.9 && S.bulkT >= 0.9) { sfx('whoosh'); juice('medium'); }
    S.bulk = Math.max(0, Math.min(1, (S.bulkT - 0.9) / 0.9));
    if (S.bulk >= 1) { S.bulkT = -1; kill('labbulk'); sfx('tick'); }
  }
  /* the bulkhead opens for whoever has been past it: climbed here, lit a lamp, won, or woke on that side */
  function bulkDue(p) {
    var f = function (k) { return !!(NEU.save && NEU.save.flagged(k)); };
    return f('x_bulk') || f('x_climbed') || f('exo_won') || KINDS.some(lit) || p.x >= 10 * T;
  }

  function step(dt, at?) {
    var a = api(), p, b, live;
    if (!a.room || a.room.id !== 'x_hangar') return;
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    p = at || a.player;
    /* smoothed walking speed: what the eyes judge */
    if (dt > 0) S.speed += (Math.min(200, Math.hypot(p.x - S.px, p.y - S.py) / dt) - S.speed) * Math.min(1, dt * 18);
    S.px = p.x; S.py = p.y;
    stepBulk(dt);
    if (S.ping >= 0) { S.ping += dt; if (S.ping > 3.2) S.ping = -1; }
    if (S.knock > 0) { S.knock -= dt; if (S.knock <= 0) a.cine(false); }
    if (!lit('vent') && inside(p, ZONE.vent)) stepVents(dt);
    if (!lit('hand')) {
      if (inside(p, ZONE.hand)) stepHand(dt, p);
      else if (S.h.ball) { S.h.ball = null; S.h.phase = 'aim'; S.h.t = 0.9; }
    }
    if (!lit('eye')) {
      if (inside(p, ZONE.eye)) stepEye(dt, p);
      else if (S.y.sheet !== null || S.y.n) { S.y = fresh().y; }
    }
    /* the ball is only "a thing you can press" while a blade can meet it: then it stands where you do */
    b = ent('labball');
    if (b) {
      live = !lit('hand') && reachable(p);
      b.x = live ? p.x / T - 0.5 : -9; b.y = live ? p.y / T - 1 : -9;
    }
  }

  /* ── the visit: state is per visit, lamps are saved ───────────── */
  var gen = 0;
  function run(c) {
    var mine = ++gen, last = performance.now();
    (function tick() {
      c.later(function () {
        if (mine !== gen) return;
        var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        step(dt);
        tick();
      }, 16);
    })();
  }
  function enter(c) {
    if (S.knock > 0 && c.cine) c.cine(false);
    S = fresh();
    var p = c.player;
    S.px = p.x; S.py = p.y;
    /* an exit reaches one tile out, through a shut gate too */
    if (gateOpen()) kill('labdoor'); else c.ents().forEach(function (e) { if (e.to === 'x_core_hall') e.dead = true; });
    if (NEU.save && NEU.save.flagged('x_hatch')) kill('labhatch');
    var b = ent('labball'); if (b) { b.x = -9; b.y = -9; }
    if (bulkDue(p)) {
      /* seen once, from the gallery side; anywhere else it is simply open */
      var seen = c.flagged('x_bulk');
      c.flag('x_bulk', 1);
      if (!seen && p.x >= 10 * T && p.x < 20 * T) S.bulkT = 0;
      else { S.bulk = 1; kill('labbulk'); }
    }
    run(c);
  }
  function arrive(c) {
    if (c.flagged('x0_seen')) return;
    c.flag('x0_seen', 1);
    c.say(['steel, and cold air that has been counted.',
      'something behind the glass is already looking.'], 'narr');
  }

  NEU.lab = {
    step: step, strike: strike, bat: bat, lit: lit, core: core, gateOpen: gateOpen, mercy: mercy, aim: aim, press: press,
    get state() { return S; },
    VENTS: VENTS, LANES: LANES, ZONE: ZONE, EYE_SEQ: EYE_SEQ, MUZZLE: MUZZLE
  };

  /* ── furniture ────────────────────────────────────────────────── */
  function term(x, y, lines, extra?) {
    var e = { t: 'labterm', x: x, y: y, lines: lines }, k;
    for (k in extra || {}) e[k] = extra[k];
    return e;
  }
  function wing(x, y, to, k, what) {
    return { t: 'exit', x: x, y: y, to: to, spawn: 'west', style: 'arch', locked: 'x_lamp_' + k, lines: ['* a wing of the lab is behind this door.', '* it opens for whoever passes ' + what + '.'] };
  }
  function lamp(x, y, r, col, a) { return { t: 'lablamp', x: x, y: y, r: r, col: col, a: a }; }
  function hidden(t, x, y, extra?) {
    var e: any = { t: t, x: x, y: y }, k;
    for (k in extra || {}) e[k] = extra[k];
    return e;
  }
  function fight(c) {
    if (NEU.exo && NEU.exo.open) {
      if (NEU.engineTrans && NEU.engineTrans.enterMode) NEU.engineTrans.enterMode('mode:boss', function () { NEU.exo.open(); }, { look: '#061418' });
      else NEU.exo.open();
    }
    else c.say(['the dais is dark.'], 'narr');
  }

  var west: any[] = [
    { t: 'labfloor', x: 0, y: 0, roomSpan: true },
    { t: 'exit', x: 0, y: 10, to: 'x_yard', spawn: 'door', style: 'arch' },
    { t: 'exit', x: 5, y: 7, to: 'x1_spiral', spawn: 'south', style: 'stairs' },
    wing(10, 16, 'x_steel', 'vent', 'the vents'), wing(24, 15, 'x_hands', 'hand', 'the arm'), wing(46, 16, 'x_eyes', 'eye', 'the lenses'),
    /* behind the gate, until the heart has been through its exam: then the gate is the dais door */
    { t: 'exit', x: 48, y: 9, to: 'x_core_hall', spawn: 'south', style: 'path', bare: true, unless: CORE_DONE },
    { t: 'exit', x: 48, y: 10, to: 'x_core_hall', spawn: 'south', style: 'path', bare: true, unless: CORE_DONE },
    { t: 'labgate', x: 48, y: 8 },
    hidden('labdoor', 48, 9, { solid: true, run: press }),
    hidden('labdoor', 48, 10, { solid: true, run: press }),
    /* the airlock's inner bulkhead: shut until the far side has been reached */
    hidden('labbulk', 9, 9, { solid: true }),
    hidden('labbulk', 9, 10, { solid: true }),
    { t: 'labdoorlamp', x: 15.5, y: 11, k: 'vent', col: '#3BD0E2' },
    { t: 'labdoorlamp', x: 29.5, y: 11, k: 'hand', col: '#FF6A4A' },
    { t: 'labdoorlamp', x: 39.5, y: 11, k: 'eye', col: '#F28A2E' },
    { t: 'labhatch', x: 47, y: 12, solid: true, act: function (c) {   /* not `run`: the engine offers anything that has one */
      c.flag('x_hatch', 1); kill('labhatch'); sfx('tick'); juice('small');
    } },
    /* vents */
    { t: 'labvents', x: 14, y: 17, roomSpan: true },
    /* hands */
    { t: 'labarm', x: 29, y: 19, roomSpan: true },
    hidden('labball', 29, 15, { run: function () { bat(); } }),
    /* eyes */
    { t: 'labsheet', x: 41, y: 18, roomSpan: true },
    /* logs */
    term(2, 8, ['* AIRLOCK: visitors are counted on the way in.',
      '* the way out has never needed a counter.']),
    term(5, 2, ['* RECEPTION: please take a seat. someone will be with you.',
      '* (the queue number on the desk reads 000001.)']),
    term(33, 8, ['* HANGAR: the orange frame is eighty percent built.',
      '* it started watching at sixty.']),
    term(21, 13, ['* TEST 01: the segment overheats on schedule.',
      '* it has never once been late.']),
    term(26, 13, ['* TEST 02: the arm was taught to throw.',
      '* nobody has taught it about receiving.']),
    term(36, 17, ['* TEST 03: two lenses, one mind.',
      '* they have disagreed since calibration.']),
    lamp(1.5, 2, 52, '#FFB050', 0.6), lamp(7.5, 2, 52, '#FFB050', 0.6),
    lamp(4.5, 4, 44, '#9A7CFF', 0.7),
    lamp(3, 8, 44, '#FF6A4A', 0.5),
    lamp(7, 11, 40, '#3BD0E2', 0.4),
    lamp(4.5, 11, 56, '#9A7CFF', 0.55),
    lamp(15, 8, 62, '#6A8CFF', 0.55),
    lamp(19, 10, 40, '#3BD0E2', 0.35),
    lamp(27, 8, 62, '#9A7CFF', 0.6),
    lamp(34, 9, 46, '#E6C15A', 0.7),
    lamp(39, 8, 62, '#3BD0E2', 0.55),
    lamp(45, 10, 40, '#9A7CFF', 0.45),
    lamp(16, 14, 56, '#9A7CFF', 0.7),
    lamp(16, 18, 50, '#3BD0E2', 0.7),
    lamp(29, 14, 52, '#6A8CFF', 0.7),
    lamp(30, 18, 44, '#FF6A4A', 0.7),
    lamp(42, 15, 54, '#9A7CFF', 0.7),
    lamp(47, 13, 24, '#E6C15A', 0.4)
  ];
  VENTS.forEach(function (c, i) {
    west.push(hidden('labvent', c[0], c[1], { solid: true, n: i, act: function () { strike(i); } }));
  });
  for (x = 14; x <= 19; x++) for (y = 16; y <= 17; y++) {
    if (!VENTS.some(function (c) { return c[0] === x && c[1] === y; })) west.push(hidden('labblock', x, y, { solid: true }));
  }

  /* the dais, in its own local columns (map x - SPLIT) */
  var east: any[] = [
    { t: 'npc', x: 55 - SPLIT, y: 10, skin: 'labholo', colour: '#3BD0E2', run: fight },
    { t: 'save', x: 57 - SPLIT, y: 13 },
    term(60 - SPLIT, 7, ['* LOG 000: this terminal was never installed.',
      '* someone left it plugged in anyway.'], {
      run: function (c) {
        if (NEU.save && NEU.save.flagged('x_log_secret')) {
          c.say(['* the log is still here. it has not found a purpose either.'], 'narr');
          return;
        }
        c.flag('x_log_secret', 1);
        c.say(['* LOG 000 opens: a note addressed to nobody.',
          '* "if you are reading this, the stair worked."'], 'narr');
      } }),
    term(50 - SPLIT, 16, ['* RECITAL: attendance is one.',
      '* applause is not required. accuracy is.']),
    lamp(55 - SPLIT, 10, 96, '#3BD0E2', 0.65),
    lamp(52 - SPLIT, 7, 44, '#6A8CFF', 0.5),
    lamp(58 - SPLIT, 7, 44, '#9A7CFF', 0.5),
    lamp(59 - SPLIT, 15, 40, '#E6C15A', 0.45)
  ];

  function cut(x0, x1) { return rows.map(function (r) { return r.slice(x0, x1); }).join('\n'); }
  E.merge('x_hangar', [
    { id: 'x0_foyer', x: 0, y: 0, tiles: cut(0, SPLIT), spawn: 'west', onEnter: arrive,
      spawnMap: { west: 'west', north: 'north', gallery: 'gallery', steel: 'steel', hands: 'hands', eyes: 'eyes', core: 'core' },
      spawns: { west: { x: 1, y: 10, face: 'right' }, north: { x: 5, y: 8, face: 'down' },
        gallery: { x: 11, y: 9, face: 'right' },
        steel: { x: 12, y: 16, face: 'right' }, hands: { x: 26, y: 15, face: 'right' }, eyes: { x: 44, y: 16, face: 'left' }, core: { x: 46, y: 10, face: 'left' } },   /* where the shaft comes out */
      entities: west },
    { id: 'x2_arena', x: SPLIT, y: 0, tiles: cut(SPLIT, W), spawn: 'stair', onEnter: arrive,
      spawnMap: { stair: 'stair', south: 'south', east: 'east' },
      spawns: {
        stair: { x: 52 - SPLIT, y: 7, face: 'down' },
        south: { x: 55 - SPLIT, y: 15, face: 'up' },
        east: { x: 59 - SPLIT, y: 11, face: 'left' }
      },
      entities: east }
  ], { tileset: 'exo', extra: { camLift: function (px, py) { return py < 12 * T && px > 9 * T && px < 48 * T ? 44 : 0; } },   /* in the gallery you look up at the glass */
    hooks: { onEnter: enter, onExit: function (c) { gen++; if (S.knock > 0) c.cine(false); } } });
  NEU.act4RoomsX = ['x0_foyer', 'x1_spiral', 'x2_arena'];   /* x1_spiral: shaft.js */
})();
