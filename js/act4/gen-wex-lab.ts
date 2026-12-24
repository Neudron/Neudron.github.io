/* gen-wex-lab.ts — the old wing of Draedon's lab, one continuous room.
   Hand-made (it replaced 25 generated corridor boxes; the name stays because index.html order pins it).

     reactor      NW   the caged heart and the three couplers
     cryo vault   NE   tanks; one is empty and wet
     assembly     SE   it still runs: ride the belt, time the presses
     archive      SW   his logs; behind a shutter that opens when the line stops

   The id stays wex_lab_01 (the house hatch drops into it); the other 24 old ids are aliases.
   Art lives in look-oldwing.ts; it reads room.ow, so geometry is written here once. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine;
  if (!E || !E.register) return;
  var T = 16, W = 60, H = 38, ID = 'wex_lab_01';

  E.tileset('wex_lab', { solid: '#CRBTS', occlude: '#', colours: { '#': '#05060B', '.': '#191A2A', ',': '#090A12', '>': '#10111C', 'C': '#090A12', 'R': '#2A323E', 'B': '#10111C', 'T': '#10111C', 'S': '#10111C' } });

  var g = [], x, y;
  for (y = 0; y < H; y++) for (g[y] = [], x = 0; x < W; x++) g[y][x] = '#';
  function fill(x0, y0, x1, y1, c) { for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) g[j][i] = c; }
  fill(6, 1, 8, 3, '.');                                  /* the stair down from the house */
  fill(2, 4, 25, 16, '.');                                /* reactor */
  fill(9, 6, 18, 13, ',');                                /* the grating over the heart */
  fill(11, 8, 16, 11, 'C');                               /* its cage */
  fill(26, 8, 29, 11, '.');                               /* reactor -> cryo */
  fill(30, 4, 57, 16, '.');                               /* cryo vault */
  fill(52, 17, 55, 21, '.');                              /* cryo -> assembly */
  fill(27, 22, 57, 35, '.');                              /* assembly hall */
  fill(31, 24, 49, 25, 'B'); fill(31, 28, 49, 29, 'B');   /* its two feed belts */
  fill(30, 32, 57, 32, 'R');                              /* the rail that walls off the ride channel */
  fill(31, 33, 52, 34, '>');                              /* the ride belt */
  fill(21, 17, 23, 25, '.'); fill(24, 23, 26, 25, '.');   /* reactor <-> assembly */
  fill(5, 17, 7, 21, '.');                                /* the archive passage, shuttered */
  fill(2, 22, 19, 35, '.');                               /* archive */
  var SHELVES = [[2, 27, 3], [9, 27, 3], [15, 27, 4], [2, 30, 3], [7, 32, 2], [13, 32, 3]];
  SHELVES.forEach(function (s) { fill(s[0], s[1], s[0] + s[2] - 1, s[1], 'S'); });
  var TANKS = [{ x: 33, y: 7, v: 'worm' }, { x: 40, y: 6, v: 'arm' }, { x: 47, y: 7, v: 'lens' }, { x: 37, y: 13, v: 'frame' }, { x: 51, y: 11, v: 'empty' }];
  TANKS.forEach(function (t) { fill(t.x, t.y, t.x + 1, t.y, 'T'); });

  /* ── power: three couplers between the heart and the line ──────────
     ports N=1 E=2 S=4 W=8; a turn moves every port one step clockwise. */
  function turn(mask, r) { for (var i = 0; i < r; i++) mask = ((mask << 1) | (mask >> 3)) & 15; return mask; }
  var K = [{ base: 7, start: 0, x: 20, y: 14 }, { base: 7, start: 1, x: 13, y: 14 }, { base: 3, start: 0, x: 6, y: 14 }];
  /* r = the three rotations (0..3); returns what carries power */
  function power(r) {
    var a = turn(K[0].base, r[0]), b = turn(K[1].base, r[1]), c = turn(K[2].base, r[2]);
    var k1 = !!(a & 1), k2 = k1 && !!(a & 8) && !!(b & 2), k3 = k2 && !!(b & 8) && !!(c & 2);
    return { k1: k1, k2: k2, k3: k3, line: (k1 && !!(a & 4)) || (k2 && !!(b & 4)), archive: k3 && !!(c & 4), masks: [a, b, c] };
  }
  /* stored as 1..4 so that "never turned" reads 0 */
  function rot(i) { var v = NEU.save ? Number(NEU.save.flag('wex_k' + (i + 1))) || 0 : 0; return v ? (v - 1) & 3 : K[i].start; }
  function now() { return power([rot(0), rot(1), rot(2)]); }
  function opened() { return !!(NEU.save && NEU.save.flagged('wex_archive')); }

  /* ── the line ──────────────────────────────────────────────────────*/
  var BELT = { x0: 31 * T, x1: 53 * T, y0: 33 * T, y1: 35 * T, speed: 44, start: 29.5 * T };
  var PERIOD = 2.2, PRESSES = [{ x0: 37 * T, x1: 39 * T, off: 0 }, { x0: 41 * T, x1: 43 * T, off: 0.9 }, { x0: 45 * T, x1: 47 * T, off: 1.55 }];
  /* 'up' you may pass, 'shake' it is about to drop, 'down' it is on the floor */
  function pressAt(p, t, running) {
    if (!running) return 'down';
    var k = (t + p.off) % PERIOD;
    return k < 0.8 ? 'up' : k < 1.25 ? 'shake' : 'down';
  }

  var LOGS = [
    'Log one. Unit four does not fight. It watches the other three and asks what they are for.',
    'Log two. I said they are for being beaten by someone worth measuring. It said that was a poor use of anything.',
    'Log three. I lowered its tank to ninety kelvin. Cold slows its questions.',
    'Log four. The questions did not stop. I have begun to wait for them.',
    'Log five. Tank four drained at 02:10. I did not record who opened it, since it was me.',
    'Last log. It asked to ride the line once before leaving, so I held the press. I have not held it since.'
  ];
  var TANK_SAYS = {
    worm: ['a head, coiled tight in the cold. the jaws are taped shut.'],
    arm: ['an arm with no body. the frost has stopped at the muzzle.'],
    lens: ['a lens the size of a door. it does not follow you. probably.'],
    frame: ['a small frame, curled up. no weapons on it. no sockets for any.']
  };

  /* small wall lamps [x, y, radius, colour]: the only light that is not a machine at work */
  var LAMPS = [[3, 3, 46, '#9A7CFF'], [22, 3, 46, '#9A7CFF'], [31, 3, 40, '#3BD0E2'], [55, 3, 40, '#3BD0E2'], [7, 0, 30, '#C9B8FF', 0.3],
    [30, 21, 52, '#FF5A1E'], [40, 21, 52, '#FF5A1E'], [50, 21, 52, '#FF5A1E'], [56, 31, 30, '#C9B8FF'], [28, 27, 64, '#FF5A1E'], [53, 27, 64, '#FF5A1E'], [35, 26, 58, '#FF5A1E'], [46, 27, 58, '#FF5A1E'], [41, 31, 46, '#FF5A1E'], [4, 21, 40, '#C9B8FF'], [15, 21, 40, '#C9B8FF']];
  var ents = [];
  LAMPS.forEach(function (l) { ents.push({ t: 'owlamp', x: l[0], y: l[1], r: l[2], col: l[3], a: l[4] || 0.6 }); });
  K.forEach(function (k, i) {
    ents.push({ t: 'owcoupler', n: i, x: k.x, y: k.y, solid: true, cooldown: 120, run: function (c) {
      c.flag('wex_k' + (i + 1), ((rot(i) + 1) & 3) + 1);
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      var p = now();
      if (p.archive && !p.line && !opened()) {
        c.flag('wex_archive', 1);
        if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
        if (NEU.juice) NEU.juice.hit('medium');
        c.say(['the presses come down and stay down.', 'somewhere west of the heart, a shutter lets go.'], 'narr');
      } else if (p.archive && !opened()) c.say(['the shutter strains and settles. the line is still drinking.'], 'narr');
    } });
  });
  ents.push({ t: 'owheart', x: 13, y: 11 });
  ents.push({ t: 'owlook', x: 13, y: 11, lines: ['a heart of light, caged. it beats slower than yours.'] });
  TANKS.forEach(function (t) {
    ents.push({ t: 'owtank', v: t.v, x: t.x, y: t.y });
    ents.push({ t: 'owlook', x: t.x, y: t.y, run: function (c) {
      c.say(t.v !== 'empty' ? TANK_SAYS[t.v] : c.flagged('wex_log6') ? ['an open tank. you hope it is somewhere dry.'] : ['an open tank. the floor is still wet.'], 'narr');
    } });
  });
  [['one', 10, 23], ['two', 16, 23], ['three', 17, 30], ['four', 10, 34], ['five', 4, 33], ['six', 56, 33]].forEach(function (s, i) {
    ents.push({ t: 'owslate', n: i, x: s[1], y: s[2], solid: true, run: function (c) {
      if (i === 5 && !c.flagged('wex_archive')) { c.say(['a slate with no charge. its cable runs back toward the archive.'], 'narr'); return; }
      c.flag('wex_log' + (i + 1), 1);
      c.say([LOGS[i]], 'narr');
    } });
  });
  ents.push({ t: 'owshutter', x: 5, y: 19, solid: true });
  /* what stops him is two rows short of the shutter's foot, or its picture swallows him */
  for (x = 5; x <= 7; x++) ents.push({ t: 'owbar', x: x, y: 17, solid: true });
  /* the guard rail along the belt's near side: up while the line runs (no stepping off round a press),
     sunk when it stops, because the parked presses block the belt and log six lies beyond */
  ents.push({ t: 'owguard', x: 31, y: 35, len: 22, solid: true, roomSpan: true });
  for (x = 32; x <= 52; x++) ents.push({ t: 'owstop', x: x, y: 35, solid: true });
  ents.push({ t: 'owhang', x: 42, y: 37, roomSpan: true });
  SHELVES.forEach(function (s, i) { ents.push({ t: 'owshelf', n: i, len: s[2], x: s[0], y: s[1] }); });
  ents.push({ t: 'owchair', x: 10, y: 29, solid: true });
  ents.push({ t: 'owlook', x: 10, y: 29, lines: ['his chair. it faces the slates, not the door.'] });
  PRESSES.forEach(function (p, i) { ents.push({ t: 'owpress', n: i, x: p.x0 / T, y: 34 }); });

  var SPAWNS = {
    'default': { x: 7, y: 2, face: 'down' },
    'from_wex_lab_02_west': { x: 4, y: 7, face: 'right' },
    'from_wex_lab_06_north': { x: 4, y: 7, face: 'right' },
    reactor: { x: 4, y: 7, face: 'right' },
    cryo: { x: 31, y: 10, face: 'right' },
    cryo_far: { x: 54, y: 15, face: 'left' },
    line: { x: 54, y: 23, face: 'left' },
    line_west: { x: 24, y: 24, face: 'right' }
  };

  var room = E.register(ID, {
    tileset: 'wex_lab',
    tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: SPAWNS,
    entities: [{ t: 'owfloor', x: 0, y: 0, roomSpan: true }].concat(ents),
    ow: { t: 0, beltT: 0, K: K, LAMPS: LAMPS, TANKS: TANKS, SHELVES: SHELVES, BELT: BELT, PRESSES: PRESSES, power: now, solve: power, pressAt: pressAt, opened: opened, rot: rot, was: [], warned: false },
    onEnter: function (c) { shut(c); },
    tick: function (dt, c) {
      var ow = room.ow, run = now().line, p, i, P, s, down, over, mid;
      ow.t += dt;
      /* the reactor's heart beats out loud while you are near it (look-oldwing beat()) */
      if (ow.t % 1.6 < dt && Math.hypot(c.player.x - 14 * T, c.player.y - 11 * T) < 11 * T && NEU.sfx && NEU.sfx.heart) NEU.sfx.heart();
      if (run) ow.beltT += dt;
      shut(c);
      p = c.player;
      var inChannel = p.y > BELT.y0 && p.y <= BELT.y1;
      if (inChannel && run && p.x > BELT.x0 && p.x < BELT.x1) c.place(p.x + BELT.speed * dt, p.y);
      for (i = 0; i < PRESSES.length; i++) {
        P = PRESSES[i]; s = pressAt(P, ow.t, run); down = s === 'down';
        p = c.player;
        over = inChannel && p.x + 5 > P.x0 && p.x - 5 < P.x1;
        if (down && over) {
          if (ow.was[i] === false) {
            c.place(BELT.start, p.y);
            if (NEU.juice) NEU.juice.hit('medium');
            if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
            if (!ow.warned) { ow.warned = true; c.say(['the press does not hold for you.'], 'narr'); }
          } else { mid = (P.x0 + P.x1) / 2; c.place(p.x < mid ? P.x0 - 5.01 : P.x1 + 5.01, p.y); }
        }
        if (down && ow.was[i] === false && Math.abs(c.player.x - P.x0 - 16) < 200 && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        ow.was[i] = down;
      }
    }
  });
  /* the house hatch's own light (rooms-e adds the exit) sits right over the spawn and washed his face out */
  room.entities.forEach(function (e) { if (e.t === 'exit') e.dim = 0.3; });
  function shut(c) {
    var open = opened(), run = now().line, list = c.ents(), i, t;
    for (i = 0; i < list.length; i++) {
      t = list[i].t;
      if (t === 'owshutter' || t === 'owbar') list[i].solid = !open;
      else if (t === 'owguard' || t === 'owstop') list[i].solid = run;
    }
  }

  /* ── every old room, its spawns and its saves ──────────────────────
     id: old spawn names it declared. A save made there wakes in the matching part. */
  var OLD = {
    reactor: { wex_lab_02: '01_east 07_north 03_west', wex_lab_06: '07_west 01_south 11_north', wex_lab_07: '02_south 06_east 12_north', wex_lab_11: '16_north 12_west 06_south' },
    cryo: { wex_lab_03: '04_west 08_north 02_east', wex_lab_04: '03_east suspended_gantry_west', wex_suspended_gantry: '04_east humming_vessel_north', wex_lab_08: '09_west 03_south', wex_lab_09: 'humming_vessel_west 08_east' },
    cryo_far: { wex_humming_vessel: 'suspended_gantry_south 09_east cold_console_north', wex_lab_14: 'cold_console_west 19_north', wex_cold_console: '14_east pressure_court_north humming_vessel_south' },
    line: { wex_pressure_court: 'cold_console_south 19_east lens_array_north', wex_lab_23: '24_west 18_south 22_east', wex_lab_24: '23_east lens_array_west', wex_lens_array: '24_east pressure_court_south', wex_lab_19: 'pressure_court_west 14_south 18_east' },
    line_west: { wex_lab_12: '13_west 17_north 11_east 07_south', wex_lab_13: '12_east 18_north', wex_lab_16: '11_south 21_north', wex_lab_17: '18_west 12_south 22_north', wex_lab_18: '13_south 17_east 19_west 23_north', wex_lab_21: '16_south 22_west', wex_lab_22: '21_east 17_south 23_west' }
  };
  var ids = [ID];
  Object.keys(OLD).forEach(function (at) {
    Object.keys(OLD[at]).forEach(function (old) {
      var map = { 'default': at };
      OLD[at][old].split(' ').forEach(function (n) { map['from_' + (/^\d/.test(n) ? 'wex_lab_' : 'wex_') + n] = at; });
      E.alias(old, ID, map);
      ids.push(old);
    });
  });

  NEU.act4RoomsWexLab = ids;
  NEU.act4RoomsWex = (NEU.act4RoomsWex || []).concat(ids);
})();
