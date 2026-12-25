/* wing-steel.js — the lab's first wing: Thanatos' yard. Everything here runs on rails or comes out of a pipe. Lane L1 owns it. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, G = NEU.gauntlet;
  if (!E || !E.register || !G) return;
  var W = 64, H = 24, g: string[][] = [], x, y;
  for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) { for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) g[j][i] = ch || '.'; }
  carve(1, 10, 6, 13); carve(7, 3, 30, 20); carve(31, 10, 34, 13); carve(35, 3, 58, 20); carve(59, 10, 62, 13);
  [[13, 8], [13, 14], [20, 11], [25, 7], [25, 15]].forEach(function (p) { carve(p[0], p[1], p[0] + 1, p[1] + 1, '#'); });

  G.room('x_steel', {
    tileset: 'exo', tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: { west: { x: 2, y: 11, face: 'right' }, default: { x: 2, y: 11, face: 'right' } },
    entities: [{ t: 'exit', x: 0, y: 11, to: 'x0_foyer', spawn: 'gallery', style: 'arch' }]
  }, {
    look: 'steel',
    doors: [{ x: 31, y: 10, n: 4, ch: 'a' }, { x: 34, y: 10, n: 4, ch: 'b', way: 'in' }, { x: 59, y: 10, n: 4, ch: 'b' }],
    chambers: [
      { id: 'a', rect: [7, 3, 30, 20], goal: 'cross', out: [29, 9, 30, 14], back: { x: 5, y: 11, face: 'right' }, tone: 'cyan',
        foes: [{ k: 'turret', x: 28, y: 4 }, { k: 'hunter', x: 18, y: 6, tone: 'red' }],
        run: function* (c) {
          c.go(c.sweep({ arms: 2, dur: 1e6 }));
          for (;;) { yield* c.comb({ axis: 'xy', n: 4 }); yield 40; c.wave(c.q.cx, c.q.cy); yield 150; }
        } },
      { id: 'b', rect: [35, 3, 58, 20], goal: 'hold', back: { x: 32, y: 11, face: 'right' }, tone: 'red',
        foes: [{ k: 'lancer', x: 55, y: 5, tone: 'orange' }, { k: 'sower', x: 55, y: 18, tone: 'gold' }],
        run: function* (c) {
          yield* c.spiral({ arms: 3, dur: 300, flip: 14 }); yield 60;
          yield* c.curtain({ side: 'top', rows: 8 }); yield 60;
          yield* c.rose({ k: 5 }); yield 50; yield* c.rose({ k: 3 }); yield 90;
          yield* c.checker({ beats: 4 }); yield 40;
          yield* c.braid({ dur: 220 }); yield 90;
        } }
    ]
  });
  NEU.act4RoomsX = (NEU.act4RoomsX || []).concat(['x_steel']);
})();
