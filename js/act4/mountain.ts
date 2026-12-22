/* mountain.js — eight original screens on the plat kernel (W5.4).
   PLAY-1 M1 movement envelope, measured on this kernel (tests/fixes9957.mjs): tiles, TILE=16, 60 Hz.
   metric   measured  SAFE    HARD
   jumpH      3.5625   2.494   3.384
   runD       8.1146   5.680   7.709
   dashD      4.5000   3.150   4.275
   jdashD     9.6056   6.724   9.125
   wallH      3.5625   2.494   3.384
   climbH    15.0000  10.500  14.250
   springH    2.2396   1.568   2.128
   SAFE = 0.7 x measured maximum. HARD = 0.95 x measured maximum. Required-path gaps use SAFE or less; HARD only on an optional refill ledge. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var P = NEU.plat;
  if (!P || !P.level) return;
  var W = 128, H = 18, SHIFT = 80, LEADS = [426, 427, 426, 426, 426, 427, 427, 427], currentId = '';

  /* recordings re-cut for the Celeste core (B1): edge-triggered jump/dash, so a held key is one press */
  var REC = {
    m0: [[4, 'dash right'], [4, 'right'], [4, 'jump right'], [8, 'right'], [4, 'jump right'], [4, 'right'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [12, 'right'], [4, 'dash right'], [4, 'right'], [4, 'jump right'], [4, 'dash right']],
    m1: [[4, 'dash right'], [4, 'right'], [4, 'jump right'], [4, ''], [4, 'jump right'], [4, 'dash right'], [4, 'jump right'], [12, 'right'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [12, 'right']],
    m2: [[4, 'dash right'], [4, 'right'], [4, 'jump right'], [12, 'right'], [4, 'dash right'], [12, 'right'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [4, 'jump right'], [16, 'right'], [4, 'dash right'], [8, 'right']],
    m3: [[4, 'dash right'], [4, 'jump right'], [16, 'right'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [12, 'right']],
    m4: [[4, 'dash right'], [4, 'right'], [4, 'jump right'], [8, 'right'], [4, 'jump right'], [4, 'right'], [4, 'dash right'], [12, 'right'], [4, 'dash right'], [4, 'right'], [4, 'jump right'], [16, 'right'], [4, 'dash right'], [4, 'right']],
    m5: [[4, 'dash right'], [4, 'jump right'], [12, 'right'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [4, 'right']],
    m6: [[4, 'dash up right'], [12, 'right']],
    m7: [[4, 'dash right'], [4, 'right'], [4, 'jump right'], [4, ''], [4, 'jump right'], [4, 'dash right'], [4, 'jump right'], [12, 'right'], [4, 'dash right'], [8, 'right'], [4, 'right down melee'], [4, 'dash right'], [8, 'right'], [4, 'dash right'], [4, 'right'], [4, 'jump right']]
  };

  function blank(w, h?) {
    var rows = [], y, x, s, width = w || W, height = h || H;
    for (y = 0; y < height; y++) {
      s = '';
      for (x = 0; x < width; x++) s += '.';
      rows.push(s);
    }
    return rows;
  }
  function put(rows, x, y, ch) {
    if (y < 0 || y >= rows.length || x < 0 || x >= W) return;
    rows[y] = rows[y].substring(0, x) + ch + rows[y].substring(x + 1);
  }
  function fill(rows, x0, x1, y, ch) {
    var x;
    for (x = x0; x <= x1; x++) put(rows, x, y, ch);
  }
  function puff() {
    var s = P.state || { x: 0, y: 0 };
    if (!NEU.juice) return;
    if (NEU.juice.hit) NEU.juice.hit('medium');
    if (NEU.juice.burst) NEU.juice.burst(s.x, s.y - 16, 12, '#E8EEF2', 90);
  }
  function arrive(id) {
    if (!NEU.engine || !NEU.engine.rooms || NEU.engine.rooms.indexOf(id) < 0) return;
    if (NEU.engine.running && NEU.engine.warp) NEU.engine.warp(id, 'door');
    else if (NEU.engine.enter) NEU.engine.enter(id, 'door');
  }
  function summit() {
    if (NEU.save && NEU.save.flag) NEU.save.flag('mtn_summit', 1);
    puff();
    P.close();
    arrive('p1_tavern');
  }
  function makeExit(n) {
    return function () {
      if (NEU.save && NEU.save.flag) NEU.save.flag('mtn_' + n, 1);
      if (n >= 7) { summit(); return; }
      puff();
      if (P.slideOpen) P.slideOpen('m' + (n + 1));   /* D4: 400 ms snapshot slide between m levels */
      else P.open('m' + (n + 1));
    };
  }
  function cp(x, y, tag, alt) { return { t: 'checkpoint', x: x, y: y, id: tag, alt: alt }; }
  function cpHook(id) {
    return function (e) {
      if (e.alt) NEU.mountain.altitude = e.alt;
      if (NEU.save && NEU.save.flag) NEU.save.flag('mtn_cp:' + id + ':' + e.id, 1);
    };
  }
  function add(id, rows, spawn, ents, n, rec, chapter, baseAlt) {
    var def = P.level(id, {
      tiles: rows.join('\n'),
      spawn: spawn,
      entities: ents,
      tileset: 'mountain',
      chapter: chapter || 'pine',
      altitude: baseAlt || 1000,
      onCheckpoint: cpHook(id),
      onExit: makeExit(n)
    });
    def.recording = rec || REC[id];
    NEU.mountain.recordings[id] = def.recording;
    return def;
  }

  /* Three-screen Pine course: two original teaching screens before the
     authored obstacle strip. The old route starts at x=SHIFT with the hero
     stopped at the same tile, so every committed recording still applies. */
  function ascent(n, oldRows, oldEnts, oldSpawn) {
    var prefix = blank(SHIFT), rows = [], floor = oldSpawn.y + 1, i, e, spawn;
    var base = 1000 + n * 180, oldRec = REC['m' + n];
    fill(prefix, 0, SHIFT - 1, floor, '#');
    /* screen 1 — teach: a safe ledge, a dash crystal and a spring you can ignore */
    fill(prefix, 12, 20, floor - 4, '=');
    fill(prefix, 22, 32, floor - 5, '=');
    /* screen 2 — test: a crumble bridge with a static shelf on either side */
    fill(prefix, 34, 42, floor - 5, '=');
    fill(prefix, 46, 54, floor - 5, '=');
    /* screen 3 — twist: a tuft marks the climb to the optional berry */
    fill(prefix, 56, 62, floor - 7, '=');
    fill(prefix, 64, 72, floor - 4, '=');
    for (i = 0; i < 5; i++) fill(prefix, 6 + (i % 2) * 8, 44, floor - 2 - i * 2, '=');
    fill(prefix, 50, 66, floor - 9, '=');
    put(prefix, 58, floor - 1, '`');
    put(prefix, 10, floor - 1, 'l');
    put(prefix, 40, floor - 1, 'f');
    for (i = 0; i < oldRows.length; i++) rows.push(prefix[i] + oldRows[i]);
    var ents: any = [
      cp(4, floor - 1, 'foot', base + 40),
      cp(44, floor - 1, 'ridge', base + 160),
      cp(76, floor - 1, 'lip', base + 280),
      { t: 'refill', x: 16, y: floor - 5 },
      { t: 'spring', x: 26, y: floor - 6 },
      { t: 'crumble', x: 36, y: floor - 6 },
      { t: 'crumble', x: 37, y: floor - 6 },
      { t: 'crumble', x: 38, y: floor - 6 },
      { t: 'coin', x: 59, y: floor - 8, id: 'mtn_coin:m' + n }
    ];
    for (i = 0; i < oldEnts.length; i++) {
      e = oldEnts[i];
      ents.push({ t: e.t, x: e.x + SHIFT, y: e.y, id: e.id, targetX: e.targetX, targetY: e.targetY });
    }
    spawn = { x: oldSpawn.x, y: oldSpawn.y };
    var rec = [[LEADS[n], 'right'], [8, '']].concat(oldRec);
    REC['m' + n] = rec;
    add('m' + n, rows, spawn, ents, n, rec, 'pine', base);
  }

  NEU.mountain = {
    recordings: {},
    active: false,
    mood: '',
    altitude: 1000,
    /* D4's slideOpen calls plat.open directly, so currentId can lag the real
       level. Read the plat kernel when a mountain level is active. */
    here: function () { return NEU.mountain.active && P.levelId ? P.levelId() : currentId; }
  };

  function build(n) {
    var rows = blank(48), ents, spawn;
    if (n === 0) {
      fill(rows, 0, 8, 12, '#');
      fill(rows, 9, 12, 13, '^');
      fill(rows, 9, 12, 14, '#');
      fill(rows, 13, 26, 12, '#');
      fill(rows, 27, 30, 13, '^');
      fill(rows, 27, 30, 14, '#');
      fill(rows, 31, 47, 12, '#');
      spawn = { x: 2, y: 11 };
      ents = [{ t: 'refill', x: 18, y: 11 }, { t: 'exit', x: 42, y: 11 }];
    } else if (n === 1) {
      fill(rows, 0, 15, 14, '#');
      fill(rows, 16, 18, 15, '^');
      fill(rows, 16, 18, 16, '#');
      fill(rows, 17, 42, 12, '#');
      spawn = { x: 3, y: 13 };
      ents = [{ t: 'spring', x: 15, y: 13 }, { t: 'exit', x: 36, y: 11 }];
    } else if (n === 2) {
      fill(rows, 0, 24, 14, '#');
      fill(rows, 25, 28, 15, '^');
      fill(rows, 25, 28, 16, '#');
      fill(rows, 29, 47, 14, '#');
      fill(rows, 16, 16, 9, 'v');
      spawn = { x: 2, y: 13 };
      ents = [{ t: 'zip', x: 16, y: 13, targetX: 16, targetY: 8 }, { t: 'exit', x: 42, y: 13 }];
    } else if (n === 3) {
      fill(rows, 0, 10, 14, '#');
      fill(rows, 14, 30, 14, '#');
      fill(rows, 11, 13, 15, '^');
      fill(rows, 11, 13, 16, '#');
      spawn = { x: 2, y: 13 };
      ents = [
        { t: 'crumble', x: 11, y: 14 }, { t: 'crumble', x: 12, y: 14 }, { t: 'crumble', x: 13, y: 14 },
        { t: 'exit', x: 26, y: 13 }
      ];
    } else if (n === 4) {
      fill(rows, 0, 47, 14, '#');
      fill(rows, 18, 18, 12, 'x');
      fill(rows, 18, 18, 13, 'x');
      spawn = { x: 2, y: 13 };
      ents = [{ t: 'exit', x: 40, y: 13 }];
    } else if (n === 5) {
      fill(rows, 0, 10, 14, '#');
      fill(rows, 11, 14, 15, '^');
      fill(rows, 11, 30, 13, '#');
      spawn = { x: 4, y: 13 };
      ents = [{ t: 'pogo', x: 8, y: 13 }, { t: 'exit', x: 24, y: 12 }];
    } else if (n === 6) {
      fill(rows, 0, 10, 16, '#');
      fill(rows, 11, 20, 16, '^');
      fill(rows, 0, 20, 17, '#');
      fill(rows, 2, 14, 11, '=');
      spawn = { x: 6, y: 15 };
      ents = [{ t: 'refill', x: 8, y: 10 }, { t: 'exit', x: 12, y: 10 }];
    } else {
      fill(rows, 0, 15, 14, '#');
      fill(rows, 16, 18, 15, '^');
      fill(rows, 16, 18, 16, '#');
      fill(rows, 17, 26, 12, '#');
      fill(rows, 27, 30, 13, '^');
      fill(rows, 27, 30, 14, '#');
      fill(rows, 31, 46, 12, '#');
      spawn = { x: 3, y: 13 };
      ents = [{ t: 'spring', x: 15, y: 13 }, { t: 'exit', x: 42, y: 11 }];
    }
    /* one lit lantern per screen: the focal point the eye finds first, standing on the floor it lights */
    put(rows, LANTERN[n][0], LANTERN[n][1], "l");
    /* and one trail banner on the same floor, well away from the lantern: the second prop the eye finds */
    put(rows, BANNER[n][0], BANNER[n][1], "f");
    ascent(n, rows, ents, spawn);
  }

  var LANTERN = [[22, 11], [8, 13], [20, 13], [24, 13], [24, 13], [20, 12], [6, 10], [22, 11]];
  var BANNER = [[5, 11], [28, 11], [33, 13], [5, 13], [9, 13], [28, 12], [13, 10], [33, 11]];
  var n;
  for (n = 0; n <= 7; n++) build(n);

  /*
   * Research-gated precision-platforming PROTOTYPES. Deliberately separate
   * from the eight-room story route: none counts toward the promised 60
   * until a full-source map study and deterministic successful playthrough.
   * Every surface below is hand-positioned, not generated from RNG.
   */
  function prototype(id, width, height, spawn, geometry, entities, detail) {
    var rows = [], y, x, i, g, line, tiles;
    for (y = 0; y < height; y++) rows.push(new Array(width + 1).join('.'));
    for (i = 0; i < geometry.length; i++) {
      g = geometry[i];
      if (g.y < 0 || g.y >= height) throw new Error('mountain geometry outside room: ' + id);
      line = rows[g.y].split('');
      for (x = Math.max(0, g.from); x <= Math.min(width - 1, g.to); x++) line[x] = g.tile;
      rows[g.y] = line.join('');
    }
    tiles = rows.join('\n');
    return P.level(id, {
      tiles: tiles, spawn: spawn, entities: entities, tileset: 'mountain',
      chunked: true, resetOnDeath: true, cameraMode: 'static', camera: detail.camera || { focusY: 0.52 }, /* prototypes are challenge screens: static camera (C16) */
      wind: detail.wind || null, quickRespawn: true,
      stage: detail.stage, altitude: detail.altitude,
      mechanicRequirements: detail.mechanics,
      prototype: true, testing: { status: 'not-playtested', reference: detail.reference },
      onExit: function () { NEU.mountain.prototypeCleared = id; },
      onCheckpoint: function (e) {
        NEU.mountain.prototypeCheckpoint = id + ':' + e.id;
        cpHook(id)(e);
      }
    });
  }
  function treads(x0, x1, y0, y1, tile) {
    var a = [], y;
    for (y = y0; y >= y1; y -= 2) a.push({ from: x0, to: x1, y: y, tile: tile });
    return a;
  }
  /* First input: run and clear a short exposed crevasse. The overhead
     one-way ledge offers a safe alternate route, not an unavoidable trap. */
  prototype('mtest_easy', 24, 34, { x: 2, y: 29 }, [
    { from: 0, to: 7, y: 30, tile: '#' },
    { from: 10, to: 23, y: 30, tile: '#' },
    { from: 0, to: 23, y: 33, tile: '#' },
    { from: 8, to: 9, y: 32, tile: '^' },
    { from: 12, to: 16, y: 25, tile: '=' },
    { from: 6, to: 6, y: 29, tile: '`' },
    { from: 17, to: 18, y: 26, tile: '#' },
    { from: 17, to: 18, y: 25, tile: '#' }
  ], [
    { t: 'checkpoint', x: 12, y: 29, id: 'foot', alt: 1000 },
    { t: 'spring', x: 14, y: 24 },
    { t: 'crumble', x: 15, y: 24 },
    { t: 'coin', x: 13, y: 24, id: 'mtn_coin:mtest_easy' },
    { t: 'exit', x: 21, y: 29 }
  ], { stage: 'foot', altitude: 1000, mechanics: ['ground jump', 'basic air control', 'spring', 'crumble'],
    reference: 'Forsaken City 1A rooms 1–3; verify preview and route before final use' });

  /* Spring sends the player from the ravine floor to a first landing.
     Each next landing is offset laterally: aim, land, then climb again. */
  prototype('mtest_medium', 26, 44, { x: 3, y: 40 },
    [{ from: 0, to: 25, y: 41, tile: '#' }, { from: 4, to: 4, y: 40, tile: '`' }].concat(treads(6, 24, 38, 8, '=')), [
    { t: 'spring', x: 8, y: 37 },
    { t: 'refill', x: 14, y: 34 },
    { t: 'checkpoint', x: 19, y: 31, id: 'lift', alt: 1500 },
    { t: 'coin', x: 9, y: 13, id: 'mtn_coin:mtest_medium' },
    { t: 'zip', x: 14, y: 22, targetX: 14, targetY: 24 },
    { t: 'exit', x: 22, y: 7 }
  ], { stage: 'ridge', altitude: 1400, mechanics: ['spring', 'diagonal dash', 'landing control'],
    reference: 'SpringCollab MultiNodeMovingPlatform and Celeste 7A wall springs (mechanic study only)',
    wind: { x: 55, y: 0, period: 4.2, duty: 0.65 } });

  /* Vertical stress-test: alternating shelves make camera tracking,
     momentum changes, dash refills and precise resets observable. The
     placed zip block is intentionally a collision/state-machine test. */
  prototype('mtest_hard', 28, 60, { x: 4, y: 56 },
    [{ from: 0, to: 27, y: 57, tile: '#' }, { from: 4, to: 4, y: 56, tile: '`' }].concat(treads(8, 26, 54, 10, '=')), [
    { t: 'spring', x: 8, y: 53 },
    { t: 'zip', x: 13, y: 51, targetX: 13, targetY: 53 },
    { t: 'refill', x: 19, y: 47 },
    { t: 'refill', x: 9, y: 41 },
    { t: 'checkpoint', x: 16, y: 32, id: 'lift', alt: 2400 },
    { t: 'refill', x: 9, y: 29 },
    { t: 'refill', x: 16, y: 20 },
    { t: 'coin', x: 22, y: 11, id: 'mtn_coin:mtest_hard' },
    { t: 'exit', x: 24, y: 9 }
  ], { stage: 'summit', altitude: 2400,
    mechanics: ['spring', 'zip', 'walljump', 'dash refill', 'wind management'],
    reference: 'Celeste Summit 7B a-03 tall-room bounds; SJ DashZipMover source (not copied)',
    wind: { x: -88, y: -12, period: 3.6, duty: 0.76 },
    camera: { focusY: 0.61 } });

  /* CI replayed this authored input on the real movement controller:
     94 frames, 0 deaths, room exit triggered. Not a human-playtest time. */
  P.levels.mtest_easy.recording = [[18, 'right'], [8, 'right jump'], [125, 'right']];
  P.levels.mtest_easy.testing.status = 'simulated-route-passed';
  P.levels.mtest_easy.testing.successFrames = 94;
  P.levels.mtest_easy.testing.deaths = 0;
  NEU.mountain.recordings.mtest_easy = P.levels.mtest_easy.recording;

  /* Both other gyms are reachable on the real controller: a held jump
     lifts two tiles, a short release re-arms the edge-triggered jump. */
  function climbRecording(rest, cycles) {
    var a = [], k;
    for (k = 0; k < cycles; k++) a.push([18, 'right jump'], [rest, 'right']);
    return a;
  }
  record('mtest_medium', climbRecording(4, 40), 337);
  record('mtest_hard', climbRecording(8, 40), 430);

  NEU.mountain.prototypes = ['mtest_easy', 'mtest_medium', 'mtest_hard', 'mtest_springs', 'mtest_start', 'mtest_flags', 'mtest_reference'];
  NEU.mountain.openPrototype = function (difficulty) {
    var id = 'mtest_' + difficulty;
    return NEU.mountain.prototypes.indexOf(id) >= 0 && P.open(id);
  };

  /*
   * Phase 1 reference-informed rooms. Original geometry only: scale, mechanic
   * vocabulary and room envelopes were studied, never tiles, sprites, map bins
   * or music. Phase 0 rights gate is NOT PASSED — no 1:1 accuracy is claimed.
   */
  var PROVENANCE = 'reference-informed, original implementation';
  function claim(id) { P.levels[id].provenance = PROVENANCE; }
  function record(id, rec, frames) {
    var def = P.levels[id];
    def.recording = rec;
    def.testing.status = 'simulated-route-passed';
    def.testing.successFrames = frames;
    def.testing.deaths = 0;
    NEU.mountain.recordings[id] = rec;
  }

  /* 7C 02 Springs envelope (95x31 source tiles). Springs, crumbling bridge,
     a downward gust and a touch switch that opens the gate to the exit. */
  prototype('mtest_springs', 48, 34, { x: 2, y: 29 }, [
    { from: 0, to: 13, y: 30, tile: '#' },
    { from: 17, to: 47, y: 30, tile: '#' },
    { from: 0, to: 47, y: 33, tile: '#' },
    { from: 14, to: 16, y: 32, tile: '^' },
    { from: 6, to: 20, y: 27, tile: '=' },
    { from: 40, to: 40, y: 29, tile: '`' }
  ], [
    { t: 'checkpoint', x: 4, y: 29, id: 'foot', alt: 1000 },
    { t: 'refill', x: 6, y: 26 },
    { t: 'spring', x: 9, y: 26 },
    { t: 'crumble', x: 14, y: 30 },
    { t: 'crumble', x: 15, y: 30 },
    { t: 'crumble', x: 16, y: 30 },
    { t: 'coin', x: 18, y: 26, id: 'mtn_coin:mtest_springs' },
    { t: 'barrier', x: 24, y: 29, sw: 1, id: 'mtest_springs:switch' },
    { t: 'barrier', x: 32, y: 28, gate: 1, solid: true, id: 'mtest_springs:gate0' },
    { t: 'barrier', x: 32, y: 29, gate: 1, solid: true, id: 'mtest_springs:gate1' },
    { t: 'exit', x: 44, y: 29 }
  ], { stage: 'foot', altitude: 1000, mechanics: ['spring', 'falling block', 'downwind', 'touch switch'],
    reference: 'Celestial 7C 02 Springs room envelope and mechanic set; original layout',
    wind: { x: 0, y: 55, period: 4.2, duty: 0.55, phase: 0.6 } });
  claim('mtest_springs');
  record('mtest_springs', [[260, 'right']], 219);
  /* A switch is one kinds-free state change on the level itself: the marker
     entity is touched in tick, the gate entity stops being solid, art is drawn
     in draw. No second authority and no engine change. */
  (function () {
    var def = P.levels.mtest_springs;
    def.tick = function () {
      var L = P.level0(), s = P.state, i, e, sw = null, on;
      if (!L || !s) return;
      for (i = 0; i < L.entities.length; i++) {
        e = L.entities[i];
        if (e.sw) sw = e;
      }
      if (!sw || sw.on) return;
      on = Math.abs(s.x - (sw.x + 0.5) * 16) < 22 && Math.abs(s.y - (sw.y + 1) * 16) < 24;
      if (!on) return;
      sw.on = true;
      for (i = 0; i < L.entities.length; i++) if (L.entities[i].gate) L.entities[i].dead = true;
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('light');
    };
    def.draw = function (c, cx, cy) {
      var L = P.level0(), i, e, x, y;
      if (!L) return;
      for (i = 0; i < L.entities.length; i++) {
        e = L.entities[i];
        if (!e.sw) continue;
        x = (e.x * 16 - cx) | 0; y = (e.y * 16 - cy) | 0;
        c.fillStyle = '#12081E'; c.fillRect(x, y + 2, 16, 14);
        c.fillStyle = e.on ? '#3DDC97' : '#FFCF4A'; c.fillRect(x + 2, y + 4, 12, 10);
        c.fillStyle = e.on ? '#C8FFE4' : '#FFF0A0'; c.fillRect(x + 5, y + 6, 6, 6);
      }
    };
  }());

  /* 7A a-00 Start envelope (86x23 source tiles). Three named spawn points
     and one gold collectible above the main walking line. */
  prototype('mtest_start', 48, 26, { x: 10, y: 21 }, [
    { from: 0, to: 47, y: 22, tile: '#' },
    { from: 28, to: 36, y: 19, tile: '=' },
    { from: 39, to: 47, y: 12, tile: '=' },
    { from: 16, to: 16, y: 21, tile: '`' }
  ], [
    { t: 'checkpoint', x: 4, y: 21, id: 'base', alt: 1200 },
    { t: 'checkpoint', x: 32, y: 18, id: 'ledge', alt: 1320 },
    { t: 'checkpoint', x: 42, y: 11, id: 'perch', alt: 1450 },
    { t: 'coin', x: 35, y: 18, id: 'mtn_golden:mtest_start' },
    { t: 'exit', x: 45, y: 21 }
  ], { stage: 'foot', altitude: 1200, mechanics: ['spawn points', 'golden collectible', 'camera focus'],
    reference: 'Celestial 7A a-00 envelope (3 spawns + golden); original layout',
    camera: { focusY: 0.55 } });
  claim('mtest_start');
  record('mtest_start', [[220, 'right']], 182);

  /* 7A g-03 Flags 5-1 envelope (262x407 source tiles). Six named summit
     checkpoints on a chunked vertical stage with a gusting crosswind. */
  var FLAGS = [
    { id: 'flag5', x: 4, alt: 3000 }, { id: 'flag4', x: 10, alt: 3300 },
    { id: 'flag3', x: 16, alt: 3600 }, { id: 'flag2', x: 22, alt: 3900 },
    { id: 'flag1', x: 28, alt: 4200 }, { id: 'summit', x: 34, alt: 4500 }
  ];
  var flagEnts = [], kf;
  for (kf = 0; kf < FLAGS.length; kf++) flagEnts.push({ t: 'checkpoint', x: FLAGS[kf].x, y: 85, id: FLAGS[kf].id, alt: FLAGS[kf].alt });
  flagEnts.push({ t: 'coin', x: 20, y: 72, id: 'mtn_coin:mtest_flags' });
  flagEnts.push({ t: 'exit', x: 38, y: 85 });
  prototype('mtest_flags', 40, 90, { x: 2, y: 85 }, [
    { from: 0, to: 39, y: 86, tile: '#' },
    { from: 0, to: 0, y: 0, tile: '#' },
    { from: 39, to: 39, y: 0, tile: '#' },
    { from: 6, to: 14, y: 76, tile: '=' },
    { from: 22, to: 30, y: 64, tile: '=' },
    { from: 8, to: 16, y: 50, tile: '=' },
    { from: 24, to: 32, y: 36, tile: '=' },
    { from: 10, to: 18, y: 22, tile: '=' },
    { from: 18, to: 18, y: 85, tile: '`' }
  ], flagEnts, { stage: 'summit', altitude: 3000, mechanics: ['six named flags', 'crosswind', 'chunked vertical stage'],
    reference: 'Celestial 7A g-03 flag sequence and envelope; original layout',
    wind: { x: -36, y: 0, period: 5.6, duty: 0.7, phase: 3.2 },
    camera: { focusY: 0.61 } });
  claim('mtest_flags');
  record('mtest_flags', [[280, 'right']], 187);

  /* Advanced room. Original geometry on the 16 px grid, distinct from the
     story route. Three required aerial commitments with contrasting dashes:
     up-right over a spike pit, two up-dashes split by an airborne refill, and
     an up-left reversal under a ceiling. A plain jump tops out at 3.5 tiles on
     this kernel, so every raised landing is a hard height gate; careless
     running dies in the floor spikes. Development-only registration, isolated
     save flags, no story or physics authority. */
  prototype('mtest_reference', 112, 34, { x: 3, y: 29 }, [
    { from: 50, to: 66, y: 5, tile: '#' },
    { from: 36, to: 46, y: 8, tile: '=' },
    { from: 67, to: 67, y: 8, tile: '#' },
    { from: 43, to: 55, y: 13, tile: '=' },
    { from: 56, to: 66, y: 13, tile: '^' },
    { from: 47, to: 48, y: 14, tile: '#' },
    { from: 47, to: 48, y: 15, tile: '#' },
    { from: 47, to: 48, y: 16, tile: '#' },
    { from: 47, to: 48, y: 17, tile: '#' },
    { from: 47, to: 48, y: 18, tile: '#' },
    { from: 47, to: 48, y: 19, tile: '#' },
    { from: 47, to: 48, y: 20, tile: '#' },
    { from: 47, to: 48, y: 21, tile: '#' },
    { from: 47, to: 48, y: 22, tile: '#' },
    { from: 47, to: 48, y: 23, tile: '#' },
    { from: 47, to: 48, y: 24, tile: '#' },
    { from: 29, to: 46, y: 25, tile: '=' },
    { from: 47, to: 48, y: 25, tile: '#' },
    { from: 47, to: 48, y: 26, tile: '#' },
    { from: 47, to: 48, y: 27, tile: '#' },
    { from: 47, to: 48, y: 28, tile: '#' },
    { from: 47, to: 48, y: 29, tile: '#' },
    { from: 0, to: 16, y: 30, tile: '#' },
    { from: 17, to: 111, y: 30, tile: '^' }
  ], [
    { t: 'checkpoint', x: 4, y: 29, id: 'foot', alt: 1000 },
    { t: 'spring', x: 42, y: 24 },
    { t: 'refill', x: 42, y: 18 },
    { t: 'checkpoint', x: 50, y: 12, id: 'summit', alt: 1800 },
    { t: 'coin', x: 46, y: 12, id: 'mtn_coin:mtest_reference' },
    { t: 'refill', x: 44, y: 7 },
    { t: 'exit', x: 42, y: 7 }
  ], { stage: 'ridge', altitude: 1000,
    mechanics: ['up-right dash', 'spring', 'airborne refill', 'up-dash chain', 'left reversal'],
    reference: 'Original room; abstract constraints from Strawberry Jam Advanced corpus (scripted input + encoded entities only)',
    camera: { focusY: 0.55 } });
  claim('mtest_reference');
  /* Real-controller replay: 356 frames, 0 deaths, exit touched. Mid checkpoint
     earned at x=50; the airborne refill at x=42,y=18 is consumed before the
     second up-dash. Timing windows are multi-frame, never single-frame. */
  record('mtest_reference', [[80, 'right'], [16, 'right jump'], [6, 'right'], [9, 'up right dash'],
    [19, 'right'], [70, 'right'], [2, 'right jump'], [9, 'up dash'], [8, 'up'], [9, 'up dash'],
    [40, ''], [40, 'right'], [16, 'jump'], [4, ''], [9, 'up left dash'], [60, 'left']], 356);

  /* the two ways down; painted by look-descent.ts */
  function backToTavern(which) {
    NEU.mountain.mood = '';
    if (NEU.save && NEU.save.flag) NEU.save.flag(which, 1);
    puff();
    P.close();
    arrive('p1_tavern');
  }
  function descentExit(prefix, i) {
    return function () {
      if (NEU.save && NEU.save.flag) NEU.save.flag('mtn_' + prefix + i, 1);
      if (i >= 3) { backToTavern(prefix === 'h' ? 'mtn_heaven' : 'mtn_evil'); return; }
      puff();
      P.open(prefix + (i + 1));
    };
  }
  /* A timed Ember hazard: a lava column rises on a fixed cycle and is
     warned one second ahead. Both the lava and the vents use the same
     sim clock as the hero, so a retry always starts on the same beat. */
  function emberHazards(def, i) {
    var s = { top: 68 * 16, warn: false, high: false };
    def.hazard = s;
    def.tick = function () {
      var phase = (P.time() % 5.6) / 5.6, es, k, vent;
      s.warn = phase < 0.18;
      s.high = phase >= 0.18 && phase < 0.62;
      s.top = s.high ? (68 - (phase - 0.18) / 0.44 * (14 + i * 2)) * 16 : 68 * 16;
      es = P.level0() && P.level0().entities;
      if (es) for (k = 0; k < es.length; k++) {
        vent = es[k];
        if (vent.t !== 'spring' || !vent.vent) continue;
        vent.dead = !((phase >= 0.30 && phase < 0.56) || (phase >= 0.80 && phase < 0.94));
      }
      if (P.hero() && P.hero().x > 40 * 16 && P.hero().y > s.top + 4) P.die();
    };
    def.draw = function (c, cx, cy) {
      if (NEU.descentLook) NEU.descentLook.lava(c, 40 * 16 - cx, s.top - cy, 68 * 16 - s.top, s.warn, s.high);
    };
  }
  function descent(prefix, i, evil) {
    var rows = blank(48, 72), base = blank(48), id = prefix + i, ents, spawn, rec, def, k, y, x0, x1, alt;
    var chapter = evil ? 'ember' : 'sun', startAlt = evil ? 2100 + i * 380 : 1250 + i * 340;
    /* the original ground walk stays the guaranteed exit route */
    fill(base, 0, 47, 14, '#');
    if (!evil) { fill(base, 6, 12, 6, '='); fill(base, 28, 34, 5, '='); }
    for (y = 0; y < base.length; y++) rows[y + 54] = base[y];
    /* three screens of vertical traversal: treads sit a short jump apart,
       so every shelf is reachable without a spring or a lucky gust. */
    for (k = 0; k < 20; k++) {
      y = 66 - k * 3;
      if (y < 9) break;
      x0 = k % 4 === 2 ? 18 : 6; x1 = k % 4 === 2 ? 42 : 36;
      fill(rows, x0, x1, y, '=');
    }
    ents = [{ t: 'exit', x: 34 + (i % 2), y: 67 }];
    for (k = 0; k < 9; k++) {
      y = 62 - k * 6;
      x0 = k % 2 ? 4 : 26; x1 = k % 2 ? 18 : 42;
      fill(rows, x0, x1, y, '=');
      if (k > 1 && k < 8) fill(rows, k % 2 ? 32 : 8, k % 2 ? 40 : 16, y - 3, '=');
      alt = startAlt + k * 120;
      ents.push(cp(k % 2 ? 6 : 30, y - 1, 'shelf' + k, alt));
      if (evil && k === 3) ents.push({ t: 'spring', x: x1 - 2, y: y - 1, vent: 1, id: id + ':vent' });
      if (!evil && k % 3 === 1) ents.push({ t: 'zip', x: x0 + 5, y: y - 2, targetX: x0 + 5, targetY: y + 2, id: id + ':cloud' + k });
    }
    put(rows, 30, 59, '`');
    if (evil && i === 3) { fill(rows, 4, 10, 26, '#'); fill(rows, 30, 38, 20, '#'); }
    ents.push({ t: 'coin', x: evil ? 38 : 8, y: 11, id: 'mtn_coin:' + id });
    ents.push(cp(4, 67, 'base', startAlt));
    spawn = { x: 2, y: 67 };
    rec = [[240, 'right']];
    def = P.level(id, {
      tiles: rows.join('\n'),
      spawn: spawn,
      entities: ents,
      tileset: 'mountain',
      chapter: chapter,
      altitude: startAlt,
      wind: evil ? { x: -36, y: -8, period: 5.6, duty: 0.7 } : { x: 55, y: 0, period: 4.2, duty: 0.65 },
      onCheckpoint: cpHook(id),
      onExit: descentExit(prefix, i)
    });
    if (evil) emberHazards(def, i);
    def.recording = rec;
    NEU.mountain.recordings[id] = rec;
  }
  for (n = 0; n <= 3; n++) { descent('h', n, false); descent('v', n, true); }

  /* Chapter scores are data on NEU.music.tracks; the director in music.js
     owns playback, so no second audio authority is created here. */
  var SECTIONS = {
    pine: { id: 'mtn_pine', name: 'PINE STEPS', bpm: 88, root: 50, sky: '#B8CCD6', ink: '#E6EEF2' },
    sun: { id: 'mtn_sun', name: 'MOONLIT SHELF', bpm: 102, root: 57, sky: '#17131F', ink: '#E8DCC8' },
    ember: { id: 'mtn_ember', name: 'EMBER PASS', bpm: 138, root: 45, sky: '#160912', ink: '#D8A8AC' }
  };
  function score(id) { return SECTIONS[id] || SECTIONS.pine; }
  function registerScores() {
    if (!NEU.music || !NEU.music.tracks) return;
    var k, s, t;
    for (k in SECTIONS) {
      s = SECTIONS[k]; t = NEU.music.tracks[s.id];
      if (!t) t = NEU.music.tracks[s.id] = { bpm: s.bpm, root: s.root, scale: NEU.music.tracks.storm.scale, chords: [0, 5, 3, 4], base: 0.6,
        pad: { wave: 'triangle', gain: 0.018, oct: 0 }, bass: { wave: 'sine', gain: 0.06, oct: -12, pat: [0, null, null, null, 4, null, null, null] },
        lead: { wave: 'triangle', gain: 0.032, oct: 12, pat: [null, null, 4, null, 2, null, null, 7] } };
    }
  }
  function chapterOf(id) {
    if (/^m(\d|test_)/.test(id)) return 'pine';
    return id && id.charAt(0) === 'h' ? 'sun' : 'ember';
  }
  function coinsOf(L) {
    var n = 0, got = 0, i;
    for (i = 0; i < L.entities.length; i++) if (L.entities[i].t === 'coin') {
      n++;
      if (NEU.save && NEU.save.flagged && NEU.save.flagged('plat_coin:' + L.entities[i].id)) got++;
    }
    return { got: got, total: n };
  }
  function mapDots(c, x, y, L, s) {
    var ids = L.chapter === 'pine' ? ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'] : ['h0', 'h1', 'h2', 'h3', 'v0', 'v1', 'v2', 'v3'], i, on;
    for (i = 0; i < ids.length; i++) {
      if (L.chapter !== 'pine' && ids[i].charAt(0) !== L.id.charAt(0)) continue;
      on = NEU.save && NEU.save.flagged && NEU.save.flagged('mtn_' + ids[i]);
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x + i * 12 - 1, y - 1, 10, 10);
      c.fillStyle = on ? s.ink : 'rgba(255,255,255,0.45)';
      c.fillRect(x + i * 12, y, 8, 8);
    }
  }
  function hud(c, L, view, now, a) {
    if (!L || L.tileset !== 'mountain' || typeof c.fillText !== 'function') return;
    var s = score(L.chapter || chapterOf(L.id)), coins = coinsOf(L), x = a.x0 + 16, y = a.y0 + 20;
    c.font = '16px "Pixelify Sans"'; c.textBaseline = 'top';
    c.fillStyle = '#12081E'; c.globalAlpha = 0.82; c.fillRect(x - 4, y - 4, 208, 62); c.globalAlpha = 1;
    c.fillStyle = s.ink;
    c.fillText(s.name, x, y);
    c.fillText(Math.round(NEU.mountain.altitude || L.altitude || 0) + ' m', x, y + 18);
    if (coins.total) c.fillText('◆ ' + coins.got + '/' + coins.total, x + 116, y + 18);
    mapDots(c, x, y + 42, L, s);
  }
  var prevHud = P.hud;
  P.hud = function (c, L, view, now, a) {
    hud(c, L, view, now, a);
    if (prevHud) prevHud(c, L, view, now, a);
  };

  function dbgReplay(msg) { if (NEU.debugger && NEU.debugger.log) NEU.debugger.log('cel', msg); else if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) NEU.settings.debug.log('cel', msg); }
  var origOpen = P.open, origReplay = P.replay;
  P.open = function (id, opts) {
    var ascent = !!P.levels[id] && (/^m[0-7]$/.test(id) || /^mtest_(easy|medium|hard|springs|start|flags)$/.test(id));
    var drop = !!P.levels[id] && /^[hv][0-3]$/.test(id);
    var ok;
    NEU.mountain.mood = drop ? (id.charAt(0) === 'v' ? 'evil' : 'heaven') : '';
    registerScores();
    ok = origOpen(id, opts);
    NEU.mountain.active = !!(ok && ascent);
    if (ascent || drop) {
      currentId = id;
      NEU.mountain.musicSection = score(chapterOf(id)).id;
      NEU.mountain.altitude = (P.levels[id] && P.levels[id].altitude) || NEU.mountain.altitude;
    } else if (ok) currentId = '';
    return ok;
  };
  P.replay = function (id, rec) {
    var prev = NEU.mountain.active, mood = NEU.mountain.mood, priorId = currentId, r;
    dbgReplay('tas replay on ' + id);
    r = origReplay(id, rec);
    NEU.mountain.active = prev;
    NEU.mountain.mood = mood;
    currentId = priorId;
    dbgReplay('tas replay off ' + id + ' reached=' + (r && r.reached) + ' deaths=' + (r && r.deaths) + ' frames=' + (r && r.frames));
    return r;
  };
  if (NEU.kernel && NEU.kernel.scenes && NEU.kernel.scenes.plat && NEU.kernel.scenes.plat.tick) {
    var sc = NEU.kernel.scenes.plat, origTick = sc.tick;
    sc.tick = function (dt) {
      if (NEU.mountain.active && NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) return;
      origTick(dt);
      if (NEU.mountain.active && NEU.mountainLook && NEU.mountainLook.stepWind) NEU.mountainLook.stepWind(dt);
    };
  }
})();
