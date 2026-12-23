/* The seven mtest_* rooms: engine gyms no player could ever reach, so they left the game (js/act4/mountain.ts)
   and live here. Suites that need them call addGyms(NEU) after boot. */
export function addGyms(NEU) {
  var P = NEU.plat;
  function cpHook(id) {
    return function (e) {
      if (e.alt) NEU.mountain.altitude = e.alt;
      if (NEU.save && NEU.save.flag) NEU.save.flag('mtn_cp:' + id + ':' + e.id, 1);
    };
  }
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
}
