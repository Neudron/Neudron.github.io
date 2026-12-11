/* rooms-forest.js — the deep forest ring, handcrafted.
   Loaded after js/act4/gen-wex-woods.ts and js/act4/rooms-trunk.ts (see
   index.html), so its register of wex_moonwell replaces the generated
   placeholder of the same id, exactly as rooms-trunk.ts replaces
   wex_hollow_trunk. The generated file stays byte-verbatim.

   LAYOUT (research-grade loop, no filler, no forced text — rooms carry
   props, landmarks and at most a pickup; nothing speaks unless picked
   up, and nothing is an npc):

     wex_moonwell ─ f_wellgate ─ f_stream ─ f_pool ─ f_homepath ─ f_deep
          ▲              │            │          │                    │
          │              │            └──────────┴──── f_grove ──────┤
     wex_hollow_trunk ───┘ (east mouth)      ▲   ▲   ▲               │
          ▲                                │   │   └── f_cave ───────┘
          └──────────── a1_hollow ─────────┘   │        (cave mouth)
                                               │
     f_ridge (castle vista) ─ f_backwall (photo backdoor ─▶ b_world b3)
          ▲                    │
          └──── f_pines ───────┘ (east descent to f_deep)

   - The ring wellgate→stream→pool→homepath→deep→pines→backwall→ridge→
     grove→wellgate closes at both ends, so the forest is walked in a
     loop, never backtracked.
   - f_grove is the hub and rest stop: save stone, campfire, oak islet.
     Spokes: west mouth to the hollow trunk, east to the ridge, south
     cave shortcut, and the stream's south path drops in from the north.
   - f_cave is the second shortcut: its cave mouth opens in a1_hollow's
     east wall, so hollow↔deep-woods stops being a one-way errand.
   - f_ridge is a pure vista: the whole castle painted on its north
     wall (look-woods.js castleVista), towers, lit windows, gatehouse.
     The same vista closes the A3 fork's north wall, so the castle is
     viewable from the forest proper, not only from its gate steps.
   - f_backwall carries the brick backdoor (pillar, lantern, blue
     shrooms — painted in look-woods.js) into b_world at the hearth's
     south carpet (b3_braziers_back). The MAIN door stays the swept
     gate at A3's north wall into b1 (b1_throne_south).
   - Old links untouched in behaviour: trunk west/south/north mouths,
     moonwell west/north/south mouths (same spawns, same targets),
     a1_hollow south, and through a_woods the e_home and dungeon-crack
     doors. New spawns/exits are additive only. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;

  function P(v, x, y, extra?) {
    var e: any = { t: 'woodsprop', v: v, x: x, y: y };
    for (var k in extra || {}) e[k] = extra[k];
    return e;
  }
  function look(h) {
    return [{ t: 'woodsfloor', x: 0, y: 0 }, { t: 'woodsfx', x: 0, y: h - 1, roomSpan: true }];
  }
  function X(x, y, to, spawn, style) {
    return { t: 'exit', x: x, y: y, to: to, spawn: spawn, style: style } as any;
  }
  function coin(x, y, item) {
    return { t: 'pickup', x: x, y: y, item: item, colour: '#FFD98A',
      lines: ['one old coin, warm as if just dropped.', 'you keep it. it does not explain itself.'] } as any;
  }

  /* ── wex_moonwell override: the dry well, handcrafted ─────────────
     Same id, same three mouths and spawns as generated (west to
     wex_woods_09, north to the trunk, south to wex_root_cause); the
     east mouth is the one added door, into f_wellgate. The generated
     room's npc line goes: the well is a landmark, not a lecture. */
  E.register('wex_moonwell', {
    tileset: 'woods',
    tiles: [
      '#######.#######',
      '#.............#',
      '#.##.......##.#',
      '#.............#',
      '#.....TTT.....#',
      ',,,,,,,,,,,,,,,',
      '#.............#',
      '#.............#',
      '#.##.......##.#',
      '#.............#',
      '#######.#######'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 5, face: 'right' },
      'from_wex_woods_09_east': { x: 1, y: 5, face: 'right' },
      'from_wex_hollow_trunk_south': { x: 7, y: 1, face: 'down' },
      'from_wex_root_cause_north': { x: 7, y: 9, face: 'up' },
      'from_f_wellgate_west': { x: 13, y: 5, face: 'left' }
    },
    entities: look(11).concat([
      X(0, 5, 'wex_woods_09', 'from_wex_moonwell_west', 'tunnel'),
      X(7, 0, 'wex_hollow_trunk', 'from_wex_moonwell_north', 'tunnel'),
      X(7, 10, 'wex_root_cause', 'from_wex_moonwell_south', 'arch'),
      X(14, 5, 'f_wellgate', 'from_wex_moonwell_east', 'tunnel'),
      P('moon', 7, 4, { r: 44 }),
      P('lantern', 4, 6, { solid: true }), P('lantern', 10, 6, { solid: true }),
      P('oak', 12, 2), P('dead', 2, 2), P('rock', 6, 8, { solid: true }),
      P('shrooms', 2, 9), P('ferns', 12, 9), P('stump', 12, 3, { solid: true })
    ])
  });

  /* ── f_wellgate — the moonwell's east terrace ──────────────────────
     Entry junction: west the well, north up the stream path, east the
     grove. Two stone lanterns mark the mouths; nothing else to do
     here, on purpose — it is a threshold, readable at a glance. */
  E.register('f_wellgate', {
    tileset: 'woods',
    tiles: [
      '#######.#######',
      '#.............#',
      '#..##.....##..#',
      '#..#.......#..#',
      '#......T......#',
      ',,,,,,,,,,,,,,,',
      '#......T......#',
      '#..#.......#..#',
      '#..##.....##..#',
      '#.............#',
      '###############'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 5, face: 'right' },
      'from_wex_moonwell_east': { x: 1, y: 5, face: 'right' },
      'from_f_stream_south': { x: 7, y: 1, face: 'down' },
      'from_f_grove_east': { x: 13, y: 5, face: 'left' }
    },
    entities: look(11).concat([
      X(0, 5, 'wex_moonwell', 'from_f_wellgate_west', 'tunnel'),
      X(7, 0, 'f_stream', 'from_f_wellgate_north', 'arch'),
      X(14, 5, 'f_grove', 'from_f_wellgate_east', 'tunnel'),
      P('moon', 7, 3, { r: 36 }),
      P('toro', 6, 4, { solid: true }), P('toro', 8, 6, { solid: true }),
      P('lantern', 2, 4, { solid: true }), P('lantern', 12, 6, { solid: true }),
      P('oak', 2, 2), P('pine', 12, 2, { h: 70 }), P('shrooms', 3, 9),
      P('ferns', 11, 8), P('rock', 12, 9, { solid: true })
    ])
  });

  /* ── f_stream — the long walk, second verse ────────────────────────
     A stream (solid w) splits the room; the lit top path runs west to
     east, the stones at its middle are the only crossing, and the
     south path under the water is the loop back to the grove. Arrive
     from the west on top, leave east on top, or drop south at the
     stepping stones and walk home under the water. */
  E.register('f_stream', {
    tileset: 'woods',
    tiles: [
      '###################',
      '#.................#',
      ',,,,,,,,,,,,,,,,,,,',
      '#..~~~~.....~~~~..#',
      '#.................#',
      '#.wwwwww.,,,wwwwww#',
      '#.................#',
      '#..~~~~.....~~~~..#',
      '#.................#',
      '#........,........#',
      '#########.#########'
    ].join('\n'),
    spawns: {
      'default': { x: 9, y: 2, face: 'right' },
      'from_f_wellgate_north': { x: 1, y: 2, face: 'right' },
      'from_f_pool_west': { x: 17, y: 2, face: 'left' },
      'from_f_grove_north': { x: 9, y: 9, face: 'up' }
    },
    entities: look(11).concat([
      X(0, 2, 'f_wellgate', 'from_f_stream_south', 'tunnel'),
      X(18, 2, 'f_pool', 'from_f_stream_east', 'arch'),
      X(9, 10, 'f_grove', 'from_f_stream_south', 'tunnel'),
      P('moon', 9, 6, { r: 40 }),
      P('lantern', 2, 3, { solid: true }), P('lantern', 16, 3, { solid: true }),
      P('log', 4, 6), P('dead', 10, 4), P('shrooms', 5, 8), P('ferns', 13, 8),
      P('bush', 17, 6), P('rock', 1, 8, { solid: true }), P('pine', 17, 1, { h: 60 })
    ])
  });

  /* ── f_pool — where the stream slows ───────────────────────────────
     A still pool fills the north-east; the walk hugs its south bank.
     Moonlight on the water is the landmark. West in from the stream,
     south out to the home path. */
  E.register('f_pool', {
    tileset: 'woods',
    tiles: [
      '#################',
      '#...............#',
      '#.~~~~~...~~~~~.#',
      '#...............#',
      '#....wwwwww.....#',
      '#....wwwwww..T..#',
      '#....wwwwww.....#',
      '#...............#',
      '#.~~~~~...~~~~~.#',
      '#...............#',
      '#......,........#',
      '#######.#########'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 9, face: 'up' },
      'from_f_stream_east': { x: 1, y: 6, face: 'right' },
      'from_f_homepath_north': { x: 7, y: 10, face: 'up' }
    },
    entities: look(12).concat([
      X(0, 6, 'f_stream', 'from_f_pool_west', 'tunnel'),
      X(7, 11, 'f_homepath', 'from_f_pool_south', 'tunnel'),
      P('moon', 12, 3, { r: 44 }),
      P('lantern', 3, 7, { solid: true }), P('oak', 15, 2), P('dead', 3, 3),
      P('shrooms', 15, 9), P('ferns', 2, 9), P('rock', 14, 6, { solid: true })
    ])
  });

  /* ── f_homepath — the swept south trail ────────────────────────────
     The ring's quiet leg: a fallen pair of trunks (T) across the
     middle, a menhir at the turn, one coin in the south grass where
     the path stops caring. North the pool, east the deep grove. */
  E.register('f_homepath', {
    tileset: 'woods',
    tiles: [
      '#######.#######',
      '#.............#',
      '#..##.....##..#',
      '#.............#',
      '#......TT.....#',
      '#,,,,,,,,,,,,,,',
      '#.............#',
      '#..##.....##..#',
      '#.............#',
      '#......,......#',
      '###############'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 5, face: 'right' },
      'from_f_pool_south': { x: 7, y: 1, face: 'down' },
      'from_f_deep_west': { x: 13, y: 5, face: 'left' }
    },
    entities: look(11).concat([
      X(7, 0, 'f_pool', 'from_f_homepath_north', 'tunnel'),
      X(14, 5, 'f_deep', 'from_f_homepath_east', 'arch'),
      coin(2, 9, 'f_homepath_coin'),
      P('menhir', 3, 3, { solid: true }), P('lantern', 7, 6, { solid: true }),
      P('oak', 12, 8), P('dead', 12, 3), P('ferns', 2, 4), P('shrooms', 10, 2),
      P('stump', 4, 8, { solid: true })
    ])
  });

  /* ── f_deep — the dark grove ───────────────────────────────────────
     Big trees (T feet), a blue shroom cluster in the south grass —
     the same blue as the backdoor's wall. North the pines, west the
     home path, east the cave. One coin far south-east, off every
     path, for whoever walks the corners. */
  E.register('f_deep', {
    tileset: 'woods',
    tiles: [
      '########.########',
      '#...............#',
      '#.TTT.......TTT.#',
      '#...............#',
      '#................',
      ',...............#',
      '#...............#',
      '#..##.......##..#',
      '#...............#',
      '#.......,.......#',
      '#...............#',
      '#################'
    ].join('\n'),
    spawns: {
      'default': { x: 8, y: 5, face: 'right' },
      'from_f_pines_south': { x: 8, y: 1, face: 'down' },
      'from_f_homepath_east': { x: 1, y: 5, face: 'right' },
      'from_f_cave_west': { x: 15, y: 4, face: 'left' }
    },
    entities: look(12).concat([
      X(8, 0, 'f_pines', 'from_f_deep_north', 'tunnel'),
      X(0, 5, 'f_homepath', 'from_f_deep_west', 'arch'),
      X(16, 4, 'f_cave', 'from_f_deep_east', 'tunnel'),
      coin(15, 10, 'f_deep_coin'),
      P('oak', 8, 7, { big: 1 }), P('lantern', 2, 4, { solid: true }),
      P('dead', 14, 2), P('pine', 1, 9, { h: 66 }), P('bush', 15, 7),
      P('ferns', 3, 7), P('shrooms', 4, 9), P('shrooms', 6, 10, { seed: 1 }),
      P('shrooms', 12, 9, { seed: 2 })
    ])
  });

  /* ── f_cave — the root cave ────────────────────────────────────────
     A hollowed thicket with rock teeth (T). Three mouths: west the
     deep grove, east the grove hub, and north a cave mouth (style
     cave) that opens in a1_hollow's east wall — the shortcut that
     ties the old hollow loop into the new ring. */
  E.register('f_cave', {
    tileset: 'woods',
    tiles: [
      '#######.#######',
      '#.............#',
      '#.TT.......TT.#',
      '#.............#',
      '#.............#',
      ',,,,,,,,,,,,,,,',
      '#.............#',
      '#.TT.......TT.#',
      '#.............#',
      '#......,......#',
      '###############'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 5, face: 'right' },
      'from_a_woods_east': { x: 7, y: 1, face: 'down' },
      'from_f_deep_east': { x: 1, y: 5, face: 'right' },
      'from_f_grove_south': { x: 13, y: 5, face: 'left' }
    },
    entities: look(11).concat([
      X(7, 0, 'a_woods', 'hollow_east', 'cave'),
      X(0, 5, 'f_deep', 'from_f_cave_west', 'tunnel'),
      X(14, 5, 'f_grove', 'from_f_cave_east', 'arch'),
      P('lantern', 7, 4, { solid: true }), P('rock', 3, 3, { solid: true }),
      P('rock', 11, 3, { solid: true }), P('shrooms', 7, 8), P('dead', 2, 9),
      P('ferns', 12, 9), P('stump', 12, 6, { solid: true })
    ])
  });

  /* ── f_pines — the east descent ────────────────────────────────────
     A tall pine corridor stepping down the castle's east side: north
     the backdoor wall, south the deep grove. The pines are the
     landmark; the walk is the room. */
  E.register('f_pines', {
    tileset: 'woods',
    tiles: [
      '#######.#######',
      '#.............#',
      '#.T...T...T...#',
      '#.............#',
      '#..T.....T....#',
      '#.............#',
      '#.....T.......#',
      '#.............#',
      '#..T.....T....#',
      '#.............#',
      '#.T...T...T...#',
      '#.............#',
      '#######.#######'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 6, face: 'down' },
      'from_f_backwall_south': { x: 7, y: 1, face: 'down' },
      'from_f_deep_north': { x: 7, y: 11, face: 'up' }
    },
    entities: look(13).concat([
      X(7, 0, 'f_backwall', 'from_f_pines_north', 'arch'),
      X(7, 12, 'f_deep', 'from_f_pines_south', 'tunnel'),
      P('pine', 2, 3, { h: 92 }), P('pine', 12, 3, { h: 100 }), P('pine', 7, 5, { h: 88 }),
      P('pine', 2, 8, { h: 96 }), P('pine', 12, 8, { h: 90 }),
      P('lantern', 6, 7, { solid: true }), P('dead', 7, 9),
      P('shrooms', 4, 11), P('ferns', 10, 11)
    ])
  });

  /* ── f_ridge — the vista ───────────────────────────────────────────
     An open terrace on the castle's east shoulder. The north wall is
     the castle itself, painted whole (look-woods.js): curtain wall,
     two towers, lit windows, the gatehouse. East the backdoor wall,
     south down to the grove. Nothing to take, nothing to read — the
     view is the room. */
  E.register('f_ridge', {
    tileset: 'woods',
    tiles: [
      '###################',
      '###################',
      '###################',
      '#.................#',
      '#.....TT...TT.....#',
      '#.................#',
      '#..................',
      '#.TT...........TT.#',
      '#.................#',
      '#........,........#',
      '#.................#',
      '#######.###########'
    ].join('\n'),
    spawns: {
      'default': { x: 9, y: 6, face: 'right' },
      'from_f_grove_east': { x: 17, y: 6, face: 'left' },
      'from_f_backwall_west': { x: 17, y: 6, face: 'left' }
    },
    entities: look(12).concat([
      X(18, 6, 'f_backwall', 'from_f_ridge_east', 'arch'),
      X(7, 11, 'f_grove', 'from_f_ridge_south', 'tunnel'),
      P('moon', 9, 4, { r: 48 }),
      P('toro', 2, 5, { solid: true }), P('toro', 16, 5, { solid: true }),
      P('lantern', 9, 9, { solid: true }), P('dead', 17, 10),
      P('ferns', 4, 9), P('rock', 2, 10, { solid: true }), P('bush', 16, 9)
    ])
  });

  /* ── f_backwall — the back door ────────────────────────────────────
     The castle's east face, brick to the ground: a pillar left of the
     door, a lantern right of it, blue shrooms at its foot (painted in
     look-woods.js). The door at (15,0) is a real exit into b_world's
     hearth (b3_braziers_back) — the back way in, reachable from the
     forest ring without climbing the gate stairs. West the ridge
     vista, south the pine descent. */
  E.register('f_backwall', {
    tileset: 'woods',
    tiles: [
      '###############.#',
      '#...............#',
      '#...............#',
      '#..TT.......TT..#',
      '#...............#',
      ',...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#.......,.......#',
      '#...............#',
      '########.########'
    ].join('\n'),
    spawns: {
      'default': { x: 8, y: 6, face: 'right' },
      'from_b3_back': { x: 15, y: 1, face: 'down' },
      'from_f_ridge_east': { x: 1, y: 5, face: 'right' },
      'from_f_pines_north': { x: 8, y: 10, face: 'up' }
    },
    entities: look(12).concat([
      X(15, 0, 'b_world', 'b3_braziers_back', 'door'),
      X(0, 5, 'f_ridge', 'from_f_backwall_west', 'tunnel'),
      X(8, 11, 'f_pines', 'from_f_backwall_south', 'arch'),
      P('lantern', 16, 1, { solid: true }), P('lantern', 4, 6, { solid: true }),
      P('shrooms', 11, 3, { seed: 3 }), P('shrooms', 13, 4, { seed: 1 }),
      P('oak', 2, 2), P('dead', 3, 9), P('ferns', 14, 9),
      P('rock', 2, 10, { solid: true }), P('bush', 15, 8)
    ])
  });

  /* ── f_grove — the hub clearing ────────────────────────────────────
     The ring's centre and rest stop: a big oak on its islet in the
     middle, campfire south of it, save stone by the fire. Five ways
     out (trunk west, wellgate west-south, ridge east, cave south,
     stream north path) — every loop in the deep forest crosses here,
     so crossing it always feels like arriving somewhere. */
  E.register('f_grove', {
    tileset: 'woods',
    tiles: [
      '###################',
      '#.................#',
      '#.TT...........TT.#',
      '#.................#',
      '#......TTTTT......#',
      ',,,,,,,,,,,,,,,,,,,',
      '#.................#',
      '#..##.......##....#',
      ',.................#',
      '#........T........#',
      '#.................#',
      '#.......,.........#',
      '#########.#########'
    ].join('\n'),
    spawns: {
      'default': { x: 9, y: 6, face: 'down' },
      'from_wex_hollow_trunk_east': { x: 1, y: 5, face: 'right' },
      'from_f_wellgate_east': { x: 1, y: 8, face: 'right' },
      'from_f_ridge_south': { x: 17, y: 5, face: 'left' },
      'from_f_cave_east': { x: 9, y: 11, face: 'up' },
      'from_f_stream_south': { x: 9, y: 1, face: 'down' }
    },
    entities: look(13).concat([
      X(0, 5, 'wex_hollow_trunk', 'from_f_grove_west', 'arch'),
      X(0, 8, 'f_wellgate', 'from_f_grove_east', 'tunnel'),
      X(18, 5, 'f_ridge', 'from_f_grove_east', 'arch'),
      X(9, 12, 'f_cave', 'from_f_grove_south', 'tunnel'),
      { t: 'save', x: 4, y: 6 } as any,
      P('oak', 8, 3, { big: 1 }), P('campfire', 9, 9, { solid: true }),
      P('lantern', 3, 4, { solid: true }), P('lantern', 15, 6, { solid: true }),
      P('menhir', 16, 9, { solid: true }), P('moon', 9, 7, { r: 52 }),
      P('shrooms', 14, 3), P('ferns', 3, 10), P('bush', 16, 6), P('dead', 5, 11)
    ])
  });

  NEU.act4RoomsF = ['f_wellgate', 'f_stream', 'f_pool', 'f_homepath', 'f_deep',
                   'f_cave', 'f_pines', 'f_ridge', 'f_backwall', 'f_grove'];
})();
