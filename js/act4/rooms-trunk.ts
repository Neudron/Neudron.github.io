/* rooms-trunk.js — the hollow trunk, handcrafted.
   Loaded after js/act4/gen-wex-woods.ts (see index.html) so this register
   replaces the generated placeholder room of the same id. The generated
   file stays byte-verbatim tool output (fixes916); regenerating it cannot
   resurrect the placeholder because this file loads after it.
   Function: the shortcut junction between a1_hollow and the deep woods.
   West mouth to wex_woods_04, south mouth down to the moonwell, north
   mouth back into a1_hollow (the way in from the deep-woods side, once
   the hollow's own door is earned). A fire and a save stone in the
   south-west nook make it the rest stop on that loop; one old coin sits
   in the far north-east corner, off the lit cross-corridor, for whoever
   walks the ring. Spawn and exit names/coords are identical to the
   generated room replaced (from_wex_woods_04_east,
   from_wex_moonwell_north, exits at (0,5) and (7,10)); the north exit
   at (7,0) is the one added door. The east mouth at (14,5) into
   f_grove (rooms-forest.js) is additive, like the north door. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;

  E.register('wex_hollow_trunk', {
    tileset: 'woods',
    tiles: [
      '#######.#######',
      '#.............#',
      '#..TT.....TT..#',
      '#.....#.#.....#',
      '#..T..#.#..T..#',
      '#,,,,,,,,,,,,,,',
      '#..T..#.#..T..#',
      '#.....#.#.....#',
      '#.....#.#.....#',
      '#.............#',
      '#######.#######'
    ].join('\n'),
    spawns: {
      'default': { x: 7, y: 5, face: 'right' },
      'from_wex_woods_04_east': { x: 1, y: 5, face: 'right' },
      'from_wex_moonwell_north': { x: 7, y: 9, face: 'up' },
      'from_f_grove_west': { x: 13, y: 5, face: 'left' }
    },
    entities: [
      { t: 'woodsfloor', x: 0, y: 0 },
      { t: 'woodsfx', x: 0, y: 10, roomSpan: true },
      { t: 'exit', x: 0, y: 5, to: 'wex_woods_04', spawn: 'from_wex_hollow_trunk_west', style: 'arch' } as any,
      { t: 'exit', x: 7, y: 10, to: 'wex_moonwell', spawn: 'from_wex_hollow_trunk_south', style: 'tunnel' } as any,
      { t: 'exit', x: 7, y: 0, to: 'a1_hollow', spawn: 'south', style: 'tunnel' } as any,
      { t: 'exit', x: 14, y: 5, to: 'f_grove', spawn: 'from_wex_hollow_trunk_east', style: 'arch' } as any,
      { t: 'save', x: 2, y: 9 },
      { t: 'pickup', x: 13, y: 1, item: 'hollow_coin', colour: '#FFD98A',
        lines: ['in the far corner of the trunk, where the ring corridor stops: one old coin.',
                'you keep it. it does not explain itself.'] },
      { t: 'woodsprop', v: 'campfire', x: 1, y: 9, solid: true },
      { t: 'woodsprop', v: 'lantern', x: 8, y: 9, solid: true },
      { t: 'woodsprop', v: 'shrooms', x: 12, y: 7 },
      { t: 'woodsprop', v: 'ferns', x: 2, y: 3 }
    ]
  });
})();
