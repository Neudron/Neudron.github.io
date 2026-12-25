/* rooms-yard.js — x_yard: the dead basin in front of Draedon's lab, between the
   termite mound (west) and the hangar (north, behind the door). A long slalom
   under the facade: cable trunks come down from the north, wrecks and fences
   close the south. Numbers here are shared with look-yard.js, which draws it.
   NEU.yard is the clockwork: the door, the searchlights. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;
  var T = 16, W = 168, H = 70, BASE = 46;   /* BASE: the first row of ground; the facade stands on it */
  var DOOR = { x: 112 * T + 8, w: 192, h: 256 };

  /* nothing occludes: the facade is painted by its own lamps, not shadowed by its own tiles */
  E.tileset('yard', {
    solid: '#', occlude: '@',
    colours: { '#': '#0C0B12', '.': '#211A1A', ',': '#2A222A' }
  });

  /* [x0, y0, x1, y1, what] */
  var BLOCKS: any[] = [
    [16, 46, 18, 62, 'trunk'], [25, 49, 27, 65, 'wreck'], [34, 46, 36, 62, 'trunk'], [43, 49, 45, 65, 'mound'],
    [52, 46, 54, 62, 'trunk'], [61, 49, 63, 65, 'fence'], [70, 46, 72, 62, 'trunk'], [79, 49, 81, 65, 'wreck'],
    [88, 46, 90, 62, 'trunk'], [97, 49, 99, 65, 'mound'],
    [132, 52, 135, 55, 'wreck'], [144, 58, 148, 61, 'wreck'], [155, 49, 158, 51, 'mound']
  ];
  var cells: string[][] = [], x, y;
  for (y = 0; y < H; y++) { cells.push([]); for (x = 0; x < W; x++) cells[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) {
    for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) cells[j][i] = ch || '.';
  }
  carve(1, BASE, W - 2, 65);
  BLOCKS.forEach(function (b) { carve(b[0], b[1], b[2], b[3], '#'); });
  carve(0, 47, 0, 48);                                     /* the pass in the mound */
  carve(30, 66, 31, 68); carve(30, 67, 40, 68);            /* side path: the gully */
  carve(75, 66, 77, 68);                                   /* side path: under the colony */
  carve(150, 41, 150, 45); carve(147, 38, 153, 40);        /* the secret: a seam between two buttresses */
  carve(111, 44, 113, 45);                                 /* the door's mouth */
  carve(104, BASE, 120, 52, ',');

  var S: any;
  function fresh() {
    return {
      door: 0, stage: 0,            /* seconds into the opening; which of the three has fired */
      beams: [[44, 420], [100, 330], [140, 420]].map(function (h, i) {
        var hx = h[0] * T, hy = h[1];
        return { hx: hx, hy: hy, x: hx, y: 57 * T, home: hx, phase: i * 2.1, seen: false };
      }),
      t: 0
    };
  }
  S = fresh();
  var OPEN = 3.6;
  function sfx(n) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); }
  function juice(tier, o?) { if (NEU.juice && NEU.juice.hit) NEU.juice.hit(tier, o); }
  function kill(api, t) { var es = api.ents(), i; for (i = 0; i < es.length; i++) if (es[i].t === t) es[i].dead = true; }

  /* the lamps only look: each sweeps its own reach and, when you are in it, follows late */
  function stepBeams(dt, p) {
    S.beams.forEach(function (b) {
      var tx = b.home + Math.sin(S.t * 0.33 + b.phase) * 330, ty = 55 * T + Math.sin(S.t * 0.5 + b.phase * 1.7) * 110;
      b.seen = Math.abs(p.x - b.home) < 420;
      if (b.seen) { tx = p.x; ty = p.y - 6; }
      var k = Math.min(1, dt * (b.seen ? 1.1 : 0.8));
      b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
    });
  }
  /* three heavy stages: the bolts, the crack, the whole leaf */
  function stepDoor(dt, p, api) {
    var near = Math.abs(p.x - DOOR.x) < 150 && p.y < (BASE + 7) * T;
    if (S.door >= OPEN || (!near && !S.door)) return;
    S.door = Math.min(OPEN, S.door + dt);
    if (S.stage === 0) { S.stage = 1; sfx('locked'); juice('small'); }
    if (S.stage === 1 && S.door >= 1.1) { S.stage = 2; sfx('whoosh'); juice('medium'); }
    if (S.stage === 2 && S.door >= 2.3) { S.stage = 3; sfx('stinger'); juice('large', { colour: '#B06CFF' }); }
    if (S.door >= OPEN) { kill(api, 'labblock'); sfx('tick'); juice('small'); }
  }
  function step(dt, api) {
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    var p = api.playerAt();
    S.t += dt;
    stepBeams(dt, p);
    stepDoor(dt, p, api);
    /* the pools are lights: their entities ride the beams */
    var es = api.ents(), i, e;
    for (i = 0; i < es.length; i++) {
      e = es[i];
      if (e.t === 'yardspot') { e.x = S.beams[e.n].x / T - 0.5; e.y = S.beams[e.n].y / T - 1; }
      else if (e.t === 'yardrail') { e.x = (e.a + (e.b - e.a) * (0.5 - 0.5 * Math.cos(S.t / e.every))) / T - 0.5; }
    }
  }

  /* first sight: the camera climbs the whole of it, holds, and comes back */
  function reveal(c) {
    if (c.flagged('x_yard_seen') || c.playerAt().x > 8 * T) return;
    c.flag('x_yard_seen', 1);
    c.cine(true);
    c.later(function () { c.cam.to(DOOR.x, 16 * T, 4200); }, 500);
    c.later(function () { var p = c.playerAt(); c.cam.to(p.x, p.y - 90, 1800); }, 6200);
    c.later(function () {
      c.cam.release(); c.cine(false);
      c.say(['the path ends at a basin with nothing alive in it.', 'the rest is one building.'], 'narr');
    }, 8100);
  }
  function enter(c) {
    S = fresh();
    var p = c.playerAt();
    if (p.y <= (BASE + 3) * T && Math.abs(p.x - DOOR.x) < 64) { S.door = OPEN; S.stage = 3; kill(c, 'labblock'); }
    step(0, c);
    reveal(c);
  }

  NEU.yard = { step: step, get state() { return S; }, BLOCKS: BLOCKS, DOOR: DOOR, BASE: BASE, OPEN: OPEN };

  function lamp(x, y, r, col, a) { return { t: 'lablamp', x: x, y: y, r: r, col: col, a: a }; }
  function term(x, y, lines, extra?) {
    var e: any = { t: 'labterm', x: x, y: y, lines: lines }, k;
    for (k in extra || {}) e[k] = extra[k];
    return e;
  }
  var ents: any[] = [
    { t: 'yardfloor', x: 0, y: 0, roomSpan: true },
    { t: 'exit', x: 0, y: 47, to: 's12_termite', spawn: 'east', style: 'path', bare: true },
    { t: 'exit', x: 0, y: 48, to: 's12_termite', spawn: 'east', style: 'path', bare: true },
    { t: 'exit', x: 111, y: 44, to: 'x0_foyer', spawn: 'west', style: 'path', bare: true },
    { t: 'exit', x: 112, y: 44, to: 'x0_foyer', spawn: 'west', style: 'path', bare: true },
    { t: 'exit', x: 113, y: 44, to: 'x0_foyer', spawn: 'west', style: 'path', bare: true },
    { t: 'labblock', x: 111, y: 45, solid: true },
    { t: 'labblock', x: 112, y: 45, solid: true },
    { t: 'labblock', x: 113, y: 45, solid: true },
    { t: 'save', x: 104, y: 47 },
    term(39, 68, ['* FIELD UNIT 04. status: kept walking after the order to stop.',
      '* it got this far. that was the order to stop.']),
    term(75, 68, ['* PEST REPORT: the mounds are eating the coolant pipe.',
      '* engineering replied that the pipe was there second.']),
    term(161, 62, ['* SCRAP LOG: eleven frames. none of them failed.',
      '* he builds the twelfth because he liked none of them.']),
    term(148, 39, ['* someone slept here. a blanket, a cup, and a jar of coins.'], {
      run: function (c) {
        if (NEU.save && NEU.save.flagged('x_yard_cache')) { c.say(['* the jar is empty. the blanket is still folded.'], 'narr'); return; }
        c.flag('x_yard_cache', 1);
        if (NEU.save && NEU.save.addCoins) NEU.save.addCoins(60);
        sfx('stinger'); juice('medium', { colour: '#E6C15A' });
        c.say(['* a jar: sixty old coins. and under it, a log.',
          '* "day 40. the lights follow me. they have never once done anything else."',
          '* "i think they are only lonely."'], 'narr');
      } }),
    { t: 'sign', x: 8, y: 49, lines: ['PERIMETER. the fence was here before the building grew.'] },
    lamp(3, 47, 56, '#FFB050', 0.8),
    lamp(133, 56, 48, '#9A7CFF', 0.6), lamp(146, 60, 48, '#FFB050', 0.55), lamp(161, 62, 48, '#9A7CFF', 0.6),
    lamp(108, 46, 60, '#FFB050', 0.7),
    lamp(116, 46, 60, '#FFB050', 0.7),
    lamp(104, 47, 34, '#3BD0E2', 0.6),
    lamp(150, 39, 40, '#FFB050', 0.6),
    lamp(39, 67, 30, '#3BD0E2', 0.5),
    { t: 'yardrail', x: 20, y: 42, a: 22 * T, b: 84 * T, every: 7 },
    { t: 'yardrail', x: 140, y: 42, a: 128 * T, b: 164 * T, every: 5 },
    { t: 'yardcore', x: 112, y: 30 },
    { t: 'yardbeams', x: 84, y: H - 1, roomSpan: true }
  ];
  [0, 1, 2].forEach(function (n) { ents.push({ t: 'yardspot', n: n, x: 40, y: 56 }); });
  /* the trunks and wrecks would be black on black: one small lamp at each gap */
  BLOCKS.slice(0, 10).forEach(function (b, i) { ents.push(lamp(b[0] + 1, i & 1 ? 47 : 64, 36, i & 1 ? '#9A7CFF' : '#FFB050', 0.55)); });

  E.register('x_yard', {
    tileset: 'yard',
    tiles: cells.map(function (r) { return r.join(''); }).join('\n'),
    spawns: {
      west: { x: 2, y: 47, face: 'right' },
      door: { x: 112, y: 48, face: 'down' }
    },
    entities: ents,
    camLift: function () { return 90; },   /* you look up at it the whole way */
    tick: step,
    onEnter: enter
  });
  NEU.act4RoomsYard = ['x_yard'];
})();
