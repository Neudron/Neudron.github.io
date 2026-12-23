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
    var ascent = !!P.levels[id] && /^m/.test(id);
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
