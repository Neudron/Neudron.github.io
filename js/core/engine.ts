/* engine.js — rooms, as data. (v2)
   ───────────────────────────────────────────────────────────────────
   Act IV is ~35 rooms. One implementation of movement, collision and
   interaction, and rooms are DATA: a tile string, spawns, entities,
   a few hooks. That was v1's idea and it was right; v2 keeps every
   room file and every hook exactly as they were and rebuilds what it
   feels like to be inside one.

   What v1 got right and v2 keeps verbatim:
   1. TILES ARE A STRING, one character per cell, readable in place.
   2. TILESETS HAVE A PALETTE FALLBACK, so a room plays before its art.
   3. COLLISION IS SWEPT, ALWAYS. Movement is resolved axis by axis in
      sub-steps no longer than half a tile, so nothing tunnels at any
      frame rate.
   4. THE WALK CYCLE ADVANCES ON DISTANCE, NOT TIME.

   What v2 changes, and why (full review: .opencode/plans/engine-v2.md):
   5. A FIXED 60 Hz STEP. Physics no longer depends on the display's
      refresh rate; a 144 Hz screen and a 60 Hz phone play the same.
   6. MOVEMENT HAS WEIGHT. ~90 ms to reach full speed, ~70 ms to stop.
      Top speed is unchanged, so every puzzle's timing holds.
   7. CORNERS FORGIVE. Walking into a wall edge you overlap by a few
      units slides you around it — one-tile doorways stop snagging.
   8. YOU INTERACT WITH WHAT YOU FACE. When two things are in reach, the
      one in front of you wins. REACH itself is unchanged.
   9. THE CAMERA EASES AND LEADS. Exponential follow with a little look-ahead.
  10. THE VIEW FITS THE SCREEN. About 20×12 tiles at the largest integer
      scale that fits, instead of a fixed 3× that showed 8 tiles on a
      phone and a postage stamp on a desktop.
  11. WHAT THINGS DO lives in engine-kinds.js, one record per kind; WHAT
      THINGS LOOK LIKE lives in engine-look.js. This file is the sim, the
      loop, the camera and the API.                                    */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var wrap = document.getElementById('eng');
  var cv: any   = document.getElementById('engCanvas');
  if (!wrap || !cv) { NEU.engine = { enter: function () {}, leave: function () {} }; return; }
  var ctx = cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) { NEU.engine = { enter: function () {}, leave: function () {} }; return; }

  var reduced = false;
  try { reduced = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) {
    reduced = r;
    if (r) {
      camLeadX = camLeadY = 0; camZoomState = null; cv.style.transform = '';
      if (camPan) { camX = camPan.x; camY = camPan.y; camFocusX = camX + view().w / 2; camFocusY = camY + view().uh / 2; camPan = null; camClamp(); }
    }
  });

  var TILE = 16;              // world units per cell
  var SPEED = 96;             // world units/sec — top speed, unchanged from v1
  var ACCEL = 1100;           // u/s²: full speed in ~87 ms
  var FRICTION = 1400;        // u/s²: stop in ~69 ms, ~3 u of slide
  var CAM_FOLLOW = 10, CAM_LEAD = 12;
  if (NEU.tune) NEU.tune.table('walk', { get speed() { return SPEED; }, set speed(v) { SPEED = v; }, get accel() { return ACCEL; }, set accel(v) { ACCEL = v; }, get friction() { return FRICTION; }, set friction(v) { FRICTION = v; }, get camFollow() { return CAM_FOLLOW; }, set camFollow(v) { CAM_FOLLOW = v; }, get camLead() { return CAM_LEAD; }, set camLead(v) { CAM_LEAD = v; } });
  var CORNER = 8;             // u of overlap a corner forgives
  var PLAYER_W = 10, PLAYER_H = 8;   // the FEET box. smaller than the sprite.
  var REACH = 22;
  var STEP = 1 / 60;
  var LOOKAHEAD = 20;         // u the camera leads along velocity
  var INTERACT_COOLDOWN = 500; // ms

  function look() { return NEU.engineLook || null; }
  function kinds() { return NEU.engineKinds || null; }
  function pixiMounted() { return !!(NEU.gfx && NEU.gfx.mounted === 'engine'); }
  /* Pixi frame for the engine: gate on, engine on top, look kit has the 2D-context shim. */
  function pixiOn() {
    return !!(NEU.gfx && NEU.kernel && NEU.kernel.current() === 'engine' &&
      NEU.engineLook && NEU.engineLook.pixiContext);
  }
  /* baked room art lives under engine/room so a room change drops it in one call (contract §4) */
  function roomTex(key, canvas) {
    var t = NEU.gfx.texture('engine/room/' + key, function () { return canvas; });
    t.source.scaleMode = 'nearest';
    return t;
  }
  /* Glow sprites pool by light index in engine-look; detach them before
     destroying a frame tree so the pooled objects survive the rebuild. */
  function detachPooledGlow(node) {
    if (!node) return;
    if (node.__glowPooled) { if (node.removeFromParent) node.removeFromParent(); return; }
    var ch = node.children ? node.children.slice() : [];
    for (var i = 0; i < ch.length; i++) detachPooledGlow(ch[i]);
  }
  function destroyRootChildren(root) {
    var removed = root.removeChildren();
    for (var i = 0; i < removed.length; i++) { detachPooledGlow(removed[i]); removed[i].destroy({ children: true, context: true }); }
  }
  /* Last frame's sprites still point at these textures; empty the root first (a destroyed
     source crashes the next render, e.g. a scene mounting over us). Chunk eviction happens
     mid-draw, so it keeps the root. */
  function dropRoomTex(key?, keepRoot?) {
    var g = NEU.gfx;
    if (!g) return;
    if (!keepRoot) destroyRootChildren(g.root('engine'));
    g.release(key ? 'engine/room/' + key : 'engine/room');
  }

  /* ── state ────────────────────────────────────────────────────── */
  var rooms = {}, tilesets = {}, aliases = {};
  var room = null, running = false, last = 0, acc = 0;
  var currentArea = null;
  var areaZone = null;      /* the current area's own zone (light + music), else the tileset's */
  var px = 0, py = 0, prevPX = 0, prevPY = 0, prevCamX = 0, prevCamY = 0, vx = 0, vy = 0, keys: any = {}, face: any = 'down', walked = 0, moving = false;
  var movedFor = 0, settle = 0;
  var keyAt: any = {}, keySeq = 0;      // press order, for opposite keys held at once
  var camX = 0, camY = 0, camFocusX = 0, camFocusY = 0, camLeadX = 0, camLeadY = 0;
  var camHold = false, camPan = null, camZoomState = null, kickX = 0, kickY = 0;
  var S = 3;
  /* debugger (NEU.debugger lands in a parallel lane; these guarded calls
     no-op until then). Transitions only, plus engLogT for anything that
     can repeat: max one entry per kind per second. Never typed text. */
  var engDbgT: any = {}, engFrozenWas = false, engScaleWas = 0, engDprWas = 0;
  function engLog(kind, msg) { if (NEU.debugger && NEU.debugger.log) NEU.debugger.log(kind, msg); }
  function engLogT(kind, msg) { var n = Date.now(); if (engDbgT[kind] && n - engDbgT[kind] < 1000) return; engDbgT[kind] = n; engLog(kind, msg); }
  function engTrans(why) { if (NEU.debugger && NEU.debugger.transition) NEU.debugger.transition(why); }
  function engScaleLog() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (S === engScaleWas && dpr === engDprWas) return;
    var from = engScaleWas; engScaleWas = S; engDprWas = dpr;
    engLogT('render.scale', (from ? from + ' -> ' : '') + S + ' dpr=' + dpr + ' ' + innerWidth + 'x' + innerHeight);
  }
  var fade = 0, fadeDir = 0, fadeThen = null;
  /* Seconds the iris takes. A door is quick (0.22); arriving from a
     scene that has just played its own ending can ask for a slower one
     through enter()'s opts, and it goes back to quick when it is done. */
  var IRIS = 0.22, fadeSpan = IRIS;
  var busy = false;                    // a cutscene owns input
  var wasFrozen = false, modalWas = false;  // gate-entry edges (zero the stick once)
  var hideTransitionPlayer = false, transitionCanvas = null, transitionNewCanvas = null, transitionPlayer = null, transitionStarting = false, frameNow = 0;
  var physical = null, physicalExit = null;
  var transitionCategory = null;       // last category from engineTrans.classify (one authority)
  var playerAct = null;                // { name, t, max } — a held player pose (the recall drink)
  var sitting = null;                  // { ent, x, y } — seated on a seat entity until a move key
  var cine = false;                    // a scripted walk owns the stick (api.drive)
  var strideV = 0, lungeX = 0, lungeY = 0, lungeT = 0;   // api.stride: the pace of a dodge room (0 = the usual); api.lunge: its dash
  var paceV = 0, paceA = 0;            // api.pace: the scripted walk's top speed and acceleration (0 = the usual)
  var sprintHeld = false;              // walk pace verbs: Shift held = sprint 1.6x, opt_slowWalk = slow walk 0.5x
  function slowWalkOn() { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged('opt_slowWalk')); }
  function paceMul() { return sprintHeld ? 1.6 : (slowWalkOn() ? 0.5 : 1); }
  var ents = [];                       // live copy of room.entities
  var images = {};
  var layers = {};                     // baked static layer per room id (small rooms)
  /* W1: oversized rooms paint lazily into 32-tile (512 native px) chunks.
     Each canvas is 512*512*4 = 1 MiB; the 24-chunk budget (~24 MiB) is the
     measured ceiling for one active zone. Chunks are pure visual cache — no
     land, spawn, save or area hook ever keys off a chunk coordinate. */
  var CHUNK_TILES = 32, CHUNK_PX = 512, CHUNK_BUDGET = 24 * 1024 * 1024;
  var chunks = {}, chunkOrder = [], chunkBytes = 0, chunkRoom = null, chunked = false;
  /* In-flight sliced chunk bake (scout-10 F1): one job, painted in
     vertical strips over as many frames as the 2ms bake box needs. */
  var bakeJob = null, bakeVis = null, bakePre = null;
  var BAKE_MS = 2, BAKE_COLS = 4;
  /* Baked small-room layers share the chunks' 24 MiB byte budget (LRU):
     an evicted layer re-bakes on its next visit, exactly like a chunk. */
  var layerOrder = [], layerBytes = 0;
  function layerSize(cv) { return cv ? cv.width * cv.height * 4 : 0; }
  function touchLayer(id) { var i = layerOrder.indexOf(id); if (i >= 0) layerOrder.splice(i, 1); layerOrder.push(id); }
  function dropLayer(id) {
    var cv = layers[id]; if (!cv) return;
    layerBytes -= layerSize(cv); if (layerBytes < 0) layerBytes = 0;
    delete layers[id];
    var i = layerOrder.indexOf(id); if (i >= 0) layerOrder.splice(i, 1);
  }
  function evictLayers() {
    while (layerBytes > CHUNK_BUDGET && layerOrder.length > 1) {
      var id = layerOrder[0]; dropLayer(id); dropRoomTex('layer/' + id);
    }
  }
  var visibleKeys = {};
  var timers = [];                     // api.later — die with the visit
  var promptFor = null, promptT = 0, clock = 0;

  /* ── tilesets ─────────────────────────────────────────────────── */
  function tileset(name, def) {
    /* def = { solid:'#XT', colours:{ '#':'#1a1a24', '.':'#0d0d12' },
               src:'img/...png', rects:{ '#':[0,0], '.':[16,0] } }     */
    tilesets[name] = def;
    if (def.src) img(def.src);
    return def;
  }

  function img(src) {
    if (images[src]) return images[src];
    var i: any = new Image();
    i.onerror = function () { i.__failed = true; };
    i.src = src;
    images[src] = i;
    return i;
  }

  /* ── rooms ────────────────────────────────────────────────────── */
  function register(id, def) {
    /* an id merged in as an area stays an area: a later placeholder of
       the same id (gen-wex-woods' trunk and moonwell) must not split it out */
    if (aliases[id] && aliases[id].area) return rooms[aliases[id].id];
    def.id = id;
    def.grid = def.tiles.split('\n').filter(function (r) { return r.length; });
    def.h = def.grid.length;
    def.w = def.grid.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    rooms[id] = def;
    dropLayer(id);
    dropRoomTex('layer/' + id);
    if (chunkRoom === id) resetChunks(null);
    return def;
  }

  function alias(oldId, newId, spawnMap, areaId) {
    if (!oldId || !newId || oldId === newId || typeof oldId !== 'string' || typeof newId !== 'string' ||
        rooms[oldId] || aliases[oldId] ||
        (spawnMap != null && (typeof spawnMap !== 'object' || Array.isArray(spawnMap))) ||
        (areaId != null && typeof areaId !== 'string')) return false;
    var names = Object.keys(spawnMap || {});
    for (var i = 0; i < names.length; i++) if (typeof spawnMap[names[i]] !== 'string') return false;
    aliases[oldId] = { id: newId, spawns: spawnMap || {}, area: areaId || null };
    return true;
  }

  /* merge(roomId, areas, opts) — declare ONE contiguous physical room from
     area defs. The a/d/s zones used to hand-roll this in their room files;
     this is that same operation as data. It reuses register()/alias()/areas[]
     below, so room, camera, flags and save keep a single authority — merge
     adds no parallel registry. Every legacy area id stays an alias with its
     old spawns and its own save namespace (entity.origin).               */
  function merge(roomId, areas, opts) {
    opts = opts || {};
    var i, j, a, p, rows, maxX = 0, maxY = 0, cursor = 0, P = [], seen = {};
    if (typeof roomId !== 'string' || !roomId || rooms[roomId] || aliases[roomId] ||
        !Array.isArray(areas) || !areas.length) return null;
    /* 1. normalise each area def into a local grid + world offset. */
    for (i = 0; i < areas.length; i++) {
      a = areas[i];
      if (!a || typeof a.id !== 'string' || !a.id || seen[a.id] || typeof a.tiles !== 'string') return null;
      seen[a.id] = true;
      rows = a.tiles.split('\n').filter(function (r) { return r.length; });
      p = { def: a, grid: rows, h: rows.length,
            w: rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0),
            /* Explicit x/y win; a missing x auto-packs left-to-right and a
               missing y sits at row 0. This covers both hand-laid footprints
               (a/d/s) and a synthetic contiguous strip. */
            x: a.x == null ? cursor : a.x | 0, y: a.y == null ? 0 : a.y | 0 };
      cursor = Math.max(cursor, p.x + p.w);
      P.push(p);
    }
    for (i = 0; i < P.length; i++) { maxX = Math.max(maxX, P[i].x + P[i].w); maxY = Math.max(maxY, P[i].y + P[i].h); }
    /* 2. world-coordinate TILE paint: every cell lands at its absolute
       x/y; filler is wall so a seam can never read as a hole. */
    var grid = [], y, x, row;
    for (y = 0; y < maxY; y++) { row = []; for (x = 0; x < maxX; x++) row.push('#'); grid.push(row); }
    for (i = 0; i < P.length; i++) {
      p = P[i];
      for (y = 0; y < p.h; y++) { row = p.grid[y]; for (x = 0; x < row.length; x++) grid[p.y + y][p.x + x] = row[x]; }
    }
    /* 3. spawns (final merged keys), area records, entities (origin-tagged). */
    var spawns = {}, areaRec = [], entList = [];
    for (i = 0; i < P.length; i++) {
      p = P[i]; a = p.def;
      var map = a.spawnMap || {}, local = a.spawns || {}, name, s, key = a.spawn || map.default;
      for (name in local) if (Object.prototype.hasOwnProperty.call(local, name)) {
        s = local[name];
        if (!s || typeof s.x !== 'number' || typeof s.y !== 'number') return null;
        spawns[name] = { x: s.x + p.x, y: s.y + p.y, face: s.face || 'down' };
      }
      if (!key || !spawns[key]) {
        /* No declared default: first open cell inside this area's footprint. */
        var found = null;
        for (y = 0; y < p.h && !found; y++) for (x = 0; x < p.w; x++)
          if (grid[p.y + y][p.x + x] !== '#') { found = { x: p.x + x, y: p.y + y, face: 'down' }; break; }
        if (!found) return null;
        key = a.id + '_default'; spawns[key] = found;
      }
      var rec: any = { id: a.id, x0: p.x, y0: p.y, x1: p.x + p.w - 1, y1: p.y + p.h - 1, spawn: key };
      if (typeof a.onEnter === 'function') rec.onEnter = a.onEnter;
      for (j in a.area || {}) if (Object.prototype.hasOwnProperty.call(a.area, j)) rec[j] = a.area[j];
      areaRec.push(rec);
      var src = a.entities || [], e, k;
      for (j = 0; j < src.length; j++) {
        e = {}; for (k in src[j]) if (Object.prototype.hasOwnProperty.call(src[j], k)) e[k] = src[j][k];
        if (!e.origin) e.origin = { room: a.id, x: e.x, y: e.y };
        e.part = a.id; e.x += p.x; e.y += p.y;
        entList.push(e);
      }
    }
    var def = { tileset: opts.tileset || 'woods',
      tiles: grid.map(function (r) { return r.join(''); }).join('\n'),
      spawns: spawns, areas: areaRec, entities: entList };
    for (j in opts.extra || {}) if (Object.prototype.hasOwnProperty.call(opts.extra, j)) def[j] = opts.extra[j];
    for (j in opts.hooks || {}) if (Object.prototype.hasOwnProperty.call(opts.hooks, j)) def[j] = opts.hooks[j];
    var roomDef = register(roomId, def);
    /* 4. aliases last — alias() refuses an id that is already a room. */
    for (i = 0; i < P.length; i++) {
      a = P[i].def; var amap: any = {}, nm;
      for (nm in a.spawnMap || {}) if (Object.prototype.hasOwnProperty.call(a.spawnMap, nm)) amap[nm] = a.spawnMap[nm];
      amap.default = a.spawn || amap.default || areaRec[i].spawn;
      alias(a.id, roomId, amap, a.id);
    }
    return roomDef;
  }

  function areaTarget(id) {
    var found = null, collision = !!rooms[id], ids = Object.keys(rooms);
    for (var i = 0; i < ids.length; i++) {
      var areas = rooms[ids[i]].areas || [];
      for (var j = 0; j < areas.length; j++) if (areas[j] && areas[j].id === id) {
        if (collision || found) return false;
        found = { room: rooms[ids[i]], area: areas[j] };
      }
    }
    return found && found.room.spawns && found.room.spawns[found.area.spawn] ? found : found ? false : null;
  }

  function resolve(id, spawn) {
    var seen = {}, mapped = false, area = null, a;
    while (aliases[id]) {
      if (seen[id]) return null;
      seen[id] = true;
      a = aliases[id];
      if (Object.prototype.hasOwnProperty.call(a.spawns, spawn)) { spawn = a.spawns[spawn]; mapped = true; }
      if (!area && a.area) area = a.area;
      id = a.id;
    }
    var directArea = areaTarget(id);
    if (directArea === false) return null;
    if (!rooms[id]) {
      var target = directArea;
      if (!target || (spawn && spawn !== target.area.spawn)) return null;
      area = target.area.id;
      spawn = target.area.spawn;
      id = target.room.id;
    }
    if (!rooms[id]) return null;
    if (area && !mapped && (!spawn || spawn === 'default' || !(rooms[id].spawns && rooms[id].spawns[spawn]))) {
      var areas = rooms[id].areas || [];
      for (var i = 0; i < areas.length; i++) if (areas[i].id === area) { spawn = areas[i].spawn; break; }
    }
    if (mapped && !(rooms[id].spawns && rooms[id].spawns[spawn])) return null;
    if (area && !(rooms[id].areas || []).some(function (a) { return a.id === area; })) return null;
    return { id: id, spawn: spawn, area: area };
  }

  /* a save point keeps the tile you rested on, as a spawn that needs no declaring: 'rest@x,y' */
  function restSpawn(spawn) { var m = /^rest@(\d+),(\d+)$/.exec(spawn || ''); return m ? { x: +m[1], y: +m[2], face: 'down' } : null; }
  function rest() { if (room) room.__spawn = 'rest@' + Math.floor(px / TILE) + ',' + Math.floor((py - 1) / TILE); }

  function areaAt() {
    var x = Math.floor(px / TILE), y = Math.floor((py - 1) / TILE), areas = room && room.areas || [];
    for (var i = 0; i < areas.length; i++) {
      var a = areas[i];
      if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1) return a;
    }
    return null;
  }

  function checkArea() {
    var a = areaAt(), id = a && a.id;
    if (id === currentArea) return;
    var prevArea = currentArea, prevZone = areaZone;
    currentArea = id || null;
    areaZone = (a && a.zone) || null;
    room.__spawn = a ? a.spawn : ((room.spawns || {}).default ? 'default' : room.__spawn);
    if (NEU.save) NEU.save.capture();
    engLog('room.area', (prevArea || '-') + ' -> ' + (id || '-') + ' in ' + room.id);
    var pz = prevZone || room.tileset;
    var nz = areaZone || room.tileset;
    if (nz !== prevZone) engLog('room.zone', (prevZone || '-') + ' -> ' + nz + ' in ' + room.id);
    if (nz !== pz) {
      startZoneFade(pz, nz);
      var L = look();
      if (L && L.weatherFadeTo && room.weather === undefined) L.weatherFadeTo(L.zone(nz).weather, room, ZONE_FADE * 0.5);
    }
    if (a && a.onEnter) { engLog('room.hook', 'onEnter area ' + a.id + ' in ' + room.id); a.onEnter(API); }
  }

  /* decor('tree', [x, y, x, y, ...], extra) — a row of one prop or
     sheet as set dressing (engine-kinds `decor`), so a room lists its
     dressing in one line per kind. Data only, like register. */
  function decor(look, xy, extra) {
    var out = [];
    for (var i = 0; i + 1 < xy.length; i += 2) {
      var e: any = { t: 'decor', x: xy[i], y: xy[i + 1] };
      if (NEU.sheets && NEU.sheets[look]) e.sheet = look; else e.look = look;
      for (var k in extra || {}) e[k] = extra[k];
      out.push(e);
    }
    return out;
  }

  function at(cx, cy) {
    if (!room) return '#';
    if (cx < 0 || cy < 0 || cy >= room.h) return '#';
    var r = room.grid[cy];
    if (cx >= r.length) return '#';
    return r[cx];
  }

  function solidAt(cx, cy) {
    if (physicalExit && physicalExit.x === cx && physicalExit.y === cy) return false;
    var ts = tilesets[room.tileset];
    var ch = at(cx, cy);
    return !ts || ts.solid.indexOf(ch) >= 0;
  }

  /* Box-vs-tiles. Tests every cell the box overlaps rather than its
     corners — a box wider than a tile can straddle a wall with all
     four corners in open space. */
  function blocked(x, y) {
    var x0 = Math.floor((x - PLAYER_W / 2) / TILE);
    var x1 = Math.floor((x + PLAYER_W / 2 - 0.01) / TILE);
    var y0 = Math.floor((y - PLAYER_H) / TILE);
    var y1 = Math.floor((y - 0.01) / TILE);
    for (var cy = y0; cy <= y1; cy++)
      for (var cx = x0; cx <= x1; cx++) {
        if (solidAt(cx, cy)) return true;
        if (entSolid(cx, cy)) return true;
      }
    return false;
  }

  /* ── rank gate ─────────────────────────────────────────────────────
     Rank flags are cumulative: the quiz writes rank:<R> for the rank it
     earned and every one below it, and save.ts remaps the old S+..D-
     names onto T..Z on load. An entity carrying `rank` is hidden — not
     drawn, not solid, not promptable — unless the player has that rank
     or better; `unrank` hides it once they do (a lock that vanishes when
     its rank opens). Same flags the quiz already writes: no new save key,
     no new rank names. NEU.ranks.has is for room copy that needs to ask. */
  function rankOpen(r) {
    if (!r) return true;
    if (NEU.save && NEU.save.flagged('rank:' + r)) return true;
    if (NEU.quiz && NEU.quiz.opens) {
      var best = (NEU.save && NEU.save.flag('quiz_rank')) || 'Z';
      return NEU.quiz.opens(best).indexOf(r) >= 0;
    }
    return false;
  }
  function rankHidden(e) {
    if (!e) return false;
    if (e.rank && !rankOpen(e.rank)) return true;
    if (e.unrank && rankOpen(e.unrank)) return true;
    return false;
  }
  NEU.ranks = { has: function (r) { return rankOpen(r); } };

  /* Entities can occupy the grid too — a push block is not a tile,
     because tiles are immutable strings and a block that moves has to
     be a thing with a position. */
  function entSolid(cx, cy) {
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      /* blocks are solid by kind: a block that moves is still a wall cell */
      if (e.dead || rankHidden(e) || (!e.solid && e.t !== 'block')) continue;
      if (e.x === cx && e.y === cy) return true;
    }
    return false;
  }

  function entHere(cx, cy, kind) {
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.dead || rankHidden(e)) continue;
      if (e.x === cx && e.y === cy && (!kind || e.t === kind)) return e;
    }
    return null;
  }

  /* -Infinity, not 0. v1 started this at 0 against performance.now(),
     so every reset in the first four seconds after the PAGE loaded was
     refused as spam. */
  var lastReset = -Infinity;
  var busySince = 0, resetQueued = false;   /* R watchdog state (P1-6) */
  /* ── puzzle mercy (P1-7 / C10) ─────────────────────────────────────
     Object state first: after enough pushes (or one reset) the stones
     that are not home glint, so the room itself teaches without a sign
     saying the answer. A gating room — a locked exit waits on its
     solve, or the def says gating:true — offers an assisted solve
     after two resets or about three minutes in the room: one more R
     settles the stones and stamps assisted: beside solved:. A room
     with its own multi-puzzle state (the village) takes over via
     onAssist. */
  var roomSince = 0, roomResets = 0, roomPushes = 0;
  function gatingRoom() {
    if (!room || room.__solved) return false;
    if (room.gating) return true;
    for (var i = 0; i < ents.length; i++)
      if (ents[i].t === 'exit' && ents[i].locked && String(ents[i].locked).indexOf('solved:') === 0) return true;
    return false;
  }
  function glintStep() {
    var hot = roomResets >= 1 || roomPushes >= 6, i, e;
    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      if (e.t !== 'block') continue;
      e.glint = hot && !entHere(e.x, e.y, 'plate') ? 1 : 0;
    }
  }
  function assistReady() {
    return gatingRoom() && (roomResets >= 2 || (roomSince && performance.now() - roomSince >= 180000));
  }
  function maybeOfferAssist() {
    if (!assistReady() || room.__assistOffered) return;
    room.__assistOffered = true;
    say(['the stones have settled on being stuck. press r once more and this room will settle the puzzle for you — it will be marked assisted.'], 'narr');
  }
  function doAssist() {
    if (typeof room.onAssist === 'function') room.onAssist(API);
    else {
      var free = ents.filter(function (e) { return e.t === 'block' && e.push && !entHere(e.x, e.y, 'plate'); });
      ents.forEach(function (pl) {
        if (pl.t !== 'plate' || pl.dead || entHere(pl.x, pl.y, 'block')) return;
        var b = free.shift(); if (!b) return;
        b.drawX = null; b.drawY = null; b.x = pl.x; b.y = pl.y;
      });
    }
    if (NEU.save) NEU.save.flag('assisted:' + room.id, 1);
    room.__assistOffered = false;
    glintStep();
    checkPuzzle();
    say([room.__solved ? 'the room settles. assisted — the flag remembers.' : 'the room will not settle it further. the stones stay where they are.'], 'narr');
  }
  var slideD = 0;         /* direction of an active ice slide; 0 = not sliding */
  var slideDead = false;  /* the direction a slide just died in — a held key must not re-commit */

  /* ── push blocks ────────────────────────────────────────────────
     Walk into one and press z: it moves a whole cell in the direction
     you face, if the cell beyond is clear. Grid-snapped — a block that
     slides continuously can straddle two cells, and then "is it on the
     plate" has no honest answer. U undoes one push; an unsolvable
     arrangement resets the WHOLE room (R). */
  var DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var pushHist = [];   /* one entry per push: the block and its cell before it moved */

  function tryPush() {
    var d = DIRV[face];
    if (!d) return false;
    var cx = Math.floor(px / TILE) + d[0];
    var cy = Math.floor((py - 1) / TILE) + d[1];
    var b = entHere(cx, cy, 'block');
    if (!b || !b.push) return false;
    var tx = cx + d[0], ty = cy + d[1];
    if (solidAt(tx, ty) || entSolid(tx, ty)) return false;
    pushHist.push({ e: b, x: b.x, y: b.y });
    /* the grid moves at once; drawX/drawY only eases the sprite there */
    if (b.drawX == null) { b.drawX = b.x; b.drawY = b.y; }
    b.x = tx; b.y = ty;
    if (NEU.juice) NEU.juice.hit('tick');
    kick(d[0] * 2, d[1] * 2);
    /* Ice. The block keeps going until something stops it, which is
       what turns "push a block" into "aim a block". Bounded so a
       malformed map cannot spin forever. */
    var guard = 0;
    while (at(b.x, b.y) === 'i' && guard++ < 64) {
      var nx = b.x + d[0], ny = b.y + d[1];
      if (solidAt(nx, ny) || entSolid(nx, ny)) break;
      b.x = nx; b.y = ny;
    }
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    roomPushes++; glintStep();
    checkPuzzle();
    return true;
  }

  function undoPush() {
    while (pushHist.length) {
      var h = pushHist[pushHist.length - 1], b = h.e;
      if (!b || b.dead || ents.indexOf(b) < 0) { pushHist.pop(); continue; }
      var pcx = Math.floor(px / TILE), pcy = Math.floor((py - 1) / TILE);
      var occ = entHere(h.x, h.y, '');
      if ((pcx === h.x && pcy === h.y) || (occ && occ !== b && (occ.solid || occ.t === 'block'))) { engLogT('puzzle.undo', 'blocked occupied ' + h.x + ',' + h.y + ' in ' + (room && room.id)); return false; }
      pushHist.pop();
      if (b.drawX == null) { b.drawX = b.x; b.drawY = b.y; }
      b.x = h.x; b.y = h.y;
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      checkPuzzle();
      engLogT('puzzle.undo', 'restored to ' + h.x + ',' + h.y + ' in ' + (room && room.id));
      return true;
    }
    engLogT('puzzle.undo', 'empty in ' + (room && room.id));
    return false;
  }

  /* A slide dies on the last ice cell. If that cell holds a slideOnly
     plate, the plate locks — arming by landing, never by walking up. */
  function stopSlide() {
    var ci = Math.floor(px / TILE), cj = Math.floor((py - 1) / TILE);
    var pl = entHere(ci, cj, 'plate');
    if (pl && pl.slideOnly && !pl.armed) {
      pl.armed = true;
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      if (NEU.juice) NEU.juice.hit('small');
    }
    slideD = 0;
    slideDead = true;
    checkPuzzle();
  }

  /* A room is solved when every plate has a block on it, or when its
     own `solved(ctx)` says so. */
  function checkPuzzle() {
    if (!room || room.__solved) return;
    var done;
    if (typeof room.solved === 'function') done = room.solved(API);
    else {
      var plates = ents.filter(function (e) { return e.t === 'plate' && !e.dead; });
      done = plates.length > 0 && plates.every(function (p) {
        return !!entHere(p.x, p.y, 'block');
      });
    }
    if (!done) { maybeOfferAssist(); return; }
    room.__solved = true;
    pushHist = [];
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    /* Solving a room is a LARGE moment. It is the only reward the
       puzzle gives and it should feel like one. */
    if (NEU.juice) NEU.juice.hit('large', { colour: '#7BE38A' });
    kick(0, 3);
    if (room.onSolved) room.onSolved(API);
  }

  function resetPuzzle() {
    if (!room) return;
    /* A solved room stays solved: R must never relock a door you
       earned (b5 used to clear its own flag, b6 put its lights out). */
    if (NEU.save && NEU.save.flagged('solved:' + room.id)) {
      engLogT('puzzle.reset', 'blocked solved-stays ' + room.id);
      say(['the room is done. it stays done.'], 'narr');
      return;
    }
    /* The settling line stays in the story; in practice it is only a
       300 ms debounce against the key auto-repeating, not a 4 s lockout
       that left a stuck player with no verb at all. */
    if (performance.now() - lastReset < 300) {
      engLogT('puzzle.reset', 'blocked settling ' + room.id);
      say(['the room is still settling. give it a moment.'], 'narr');
      return;
    }
    lastReset = performance.now();
    if (assistReady() && room.__assistOffered) { doAssist(); return; }
    room.__solved = false;
    slideD = 0;
    slideDead = false;
    ents = spawnEnts(room);
    buildPartIndex();
    pushHist = [];
    var pcx = Math.floor(px / TILE), pcy = Math.floor((py - 1) / TILE);
    if (entSolid(pcx, pcy)) {
      var sp2 = (room.spawns && room.spawns[room.__spawn]) || (room.spawns && room.spawns.default);
      if (!sp2 && room.spawns) { var nm = Object.keys(room.spawns); if (nm.length) sp2 = room.spawns[nm[0]]; }
      if (sp2) { px = (sp2.x + 0.5) * TILE; py = (sp2.y + 1) * TILE; vx = 0; vy = 0; face = sp2.face || face; }
    }
    if (room.onReset) room.onReset();
    engLog('puzzle.reset', room.id + ' ents=' + ents.length);
    roomResets++; glintStep();
    if (assistReady() && !room.__assistOffered) { room.__assistOffered = true; say(['the room resets itself. it has done this before.', 'the stones have settled on being stuck. press r once more and this room will settle the puzzle for you — it will be marked assisted.'], 'narr'); }
    else say(['the room resets itself. it has done this before.'], 'narr');
  }

  /* ── movement ─────────────────────────────────────────────────────
     Swept along each axis in sub-steps no larger than half a tile
     (decision 3). When an axis is blocked and the player is not also
     pressing the other axis, look up to CORNER units either side: if a
     sideways shift would clear the edge, take one sub-step of it. The
     sideways move is itself collision-checked, so the forgiveness can
     never put you inside anything. */
  function nudge(x, y, tx, ty, axis, stepLen) {
    for (var d = 1; d <= CORNER; d++) {
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var ox = axis === 'x' ? sgn * d : 0, oy = axis === 'y' ? sgn * d : 0;
        if (!blocked(tx + ox, ty + oy) && !blocked(x + ox, y + oy)) {
          var m = sgn * Math.min(d, stepLen);
          return axis === 'x' ? { x: m, y: 0 } : { x: 0, y: m };
        }
      }
    }
    return null;
  }

  function sweep(x, y, dx, dy, ix, iy) {
    var dist = Math.sqrt(dx * dx + dy * dy);
    var out = { x: x, y: y, bx: false, by: false };
    if (!dist) return out;
    var steps = Math.max(1, Math.ceil(dist / (TILE / 2)));
    var sx = dx / steps, sy = dy / steps, n;
    for (var i = 0; i < steps; i++) {
      if (sx) {
        if (!blocked(x + sx, y)) x += sx;
        else {
          out.bx = true;
          if (Math.abs(ix) >= Math.abs(iy) && (n = nudge(x, y, x + sx, y, 'y', Math.abs(sx)))) { x += n.x; y += n.y; }
        }
      }
      if (sy) {
        if (!blocked(x, y + sy)) y += sy;
        else {
          out.by = true;
          if (Math.abs(iy) >= Math.abs(ix) && (n = nudge(x, y, x, y + sy, 'x', Math.abs(sy)))) { x += n.x; y += n.y; }
        }
      }
    }
    out.x = x; out.y = y;
    return out;
  }

  function approach(v, target, delta) {
    if (v < target) return Math.min(target, v + delta);
    if (v > target) return Math.max(target, v - delta);
    return v;
  }

  /* ── entities ─────────────────────────────────────────────────── */
  function entAt(e) { return { x: (e.x + 0.5) * TILE, y: (e.y + 1) * TILE }; }
  var renderEnts = [];

  function interactive(e) {
    var K = kinds();
    if (K) return K.interactive(e);
    return typeof e.run === 'function' || e.t === 'exit' || e.t === 'pickup' ||
           e.t === 'save' || e.t === 'npc' || e.t === 'altar' || e.t === 'sign';
  }
  function promptable(e) {
    var K = kinds();
    return K ? K.promptable(e) : (interactive(e) || (e.t === 'block' && e.push));
  }

  /* Within REACH, the lowest distance plus a facing penalty: something
     straight ahead costs nothing extra, something behind you costs ten
     units. Decision 8. */
  function nearest(want) {
    var best = null, bs = Infinity;
    var f = DIRV[face] || [0, 1];
    var cy = py - PLAYER_H / 2;
    var pcx = Math.floor(px / TILE), pcy = Math.floor((py - 1) / TILE);
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.dead || rankHidden(e) || e.t === 'trigger') continue;
      if (want && !want(e)) continue;
      if (exitHidden(e)) continue;
      /* a diagonal cell: a block only moves along an axis, and two walls
         meeting at the corner hide whatever is past it */
      if (Math.abs(e.x - pcx) === 1 && Math.abs(e.y - pcy) === 1) {
        if (e.t === 'block') continue;
        if (solidAt(pcx, e.y) && solidAt(e.x, pcy)) continue;
      }
      /* measure to the tile rect you can stand against, not its centre:
         a diagonal neighbour is ~14 u away, inside REACH. */
      var qx = Math.max(e.x * TILE, Math.min(px, e.x * TILE + TILE));
      var qy = Math.max(e.y * TILE, Math.min(cy, e.y * TILE + TILE));
      var dx = qx - px, dy = qy - cy;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d >= REACH) continue;
      var score = d + (d > 0.5 ? 10 * (1 - (dx * f[0] + dy * f[1]) / d) : 0);
      if (score < bs) { bs = score; best = e; }
    }
    return best;
  }

  /* ── exits: walk into them ────────────────────────────────────────
     An exit is entered by WALKING into it. Three cases, one test:
       - the exit cell is floor: the feet box has to be well inside it;
       - the exit cell is a wall / door-frame / undergrowth tile: the feet
         box is pressed against it while the input points into it;
       - either way the input is whatever `keys` holds.
     Landing never bounces you back: every entity is a fresh copy on land,
     and an exit is ARMED only after the player has been out of contact
     with it once (e.__arm). Z / E on an exit still fires it, and an exit
     flagged `walk: false` is press-only (the old behaviour). */
  function ov(a0, a1, b0, b1) { return Math.min(a1, b1) - Math.max(a0, b0); }

  function exitTouch(e, ix, iy) {
    var x0 = e.x * TILE, y0 = e.y * TILE, x1 = x0 + TILE, y1 = y0 + TILE;
    var bx0 = px - PLAYER_W / 2, bx1 = px + PLAYER_W / 2, by0 = py - PLAYER_H, by1 = py;
    var ox = ov(bx0, bx1, x0, x1), oy = ov(by0, by1, y0, y1);
    if (ox >= 5 && oy >= 4) return true;                       // standing in it
    /* The probe is 4 units, not 2: sweep() stops a sub-step short of a
       wall (up to ~1.6 u at 60 fps, 3+ at 30 fps), so a 2-unit probe
       sometimes never reached the cell and the walk-in silently failed.
       The cross-axis overlap only has to be 1 u: nudge() cannot slide you
       along a solid exit tile, so a feet box straddling two rows could
       never get the 3 u it used to ask for. */
    if (ix && oy >= 1) {                                        // pressing sideways into it
      var ox2 = ov(bx0 + ix * 4, bx1 + ix * 4, x0, x1);
      if (ox2 > Math.max(ox, 0.5)) return true;
    }
    if (iy && ox >= 1) {                                        // pressing up / down into it
      var oy2 = ov(by0 + iy * 4, by1 + iy * 4, y0, y1);
      if (oy2 > Math.max(oy, 0.5)) return true;
    }
    return false;
  }

  /* 0..1: 1 when the feet box touches the cell, 0 beyond ~3 tiles. */
  function exitNear(e) {
    var x0 = e.x * TILE, y0 = e.y * TILE;
    var gx = Math.max(0, x0 - (px + PLAYER_W / 2), (px - PLAYER_W / 2) - (x0 + TILE));
    var gy = Math.max(0, y0 - py, (py - PLAYER_H) - (y0 + TILE));
    var g = Math.sqrt(gx * gx + gy * gy);
    return Math.max(0, Math.min(1, 1 - g / (3 * TILE)));
  }

  /* The four steps off an exit cell. Module scope because exitSide runs
     for every door on every frame; it only reads this table. */
  var EXIT_D = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  /* 'n' | 's' | 'e' | 'w': the side of the exit cell that faces walkable
     floor. When several do, the one pointing most toward the room's
     interior; when none does, toward the interior anyway. */
  function exitSide(e) {
    if (!room) return 's';
    var ccx = room.w / 2 - 0.5, ccy = room.h / 2 - 0.5;
    var vx_ = ccx - e.x, vy_ = ccy - e.y, best = null, bs = -Infinity, any = null, as = -Infinity;
    for (var k in EXIT_D) {
      var nx = e.x + EXIT_D[k][0], ny = e.y + EXIT_D[k][1];
      var score = EXIT_D[k][0] * vx_ + EXIT_D[k][1] * vy_;
      if (score > as) { as = score; any = k; }
      if (nx < 0 || ny < 0 || ny >= room.h || nx >= room.grid[ny].length) continue;
      if (solidAt(nx, ny)) continue;
      if (score > bs) { bs = score; best = k; }
    }
    return best || any;
  }

  /* A locked exit that carries a `sheet` (b7_altar's fire door) does not
     exist until its lock is satisfied: not drawn, lit, prompted or bumped.
     `hiddenLocked: false` opts a sheet exit out; `hiddenLocked: true` opts
     any exit in. */
  /* Open when no lock is set, the named flag is set, or any lockedAny
     flag is set (the fire door: Scal dead, or her ashes in the bowl). */
  function exitOpen(e) {
    if (!e.locked && !(e.lockedAny && e.lockedAny.length)) return true;
    if (e.locked && NEU.save && NEU.save.flagged(e.locked)) return true;
    if (e.lockedAny) for (var i = 0; i < e.lockedAny.length; i++)
      if (NEU.save && NEU.save.flagged(e.lockedAny[i])) return true;
    return false;
  }
  function exitHidden(e) {
    if (e.t !== 'exit' || (!e.locked && !e.lockedAny)) return false;
    if (exitOpen(e)) return false;
    return e.hiddenLocked === undefined ? !!e.sheet : !!e.hiddenLocked;
  }

  /* The context the door art gets (see engine-kinds.js, kind 'exit'). */
  function doorCtx(d, e) {
    d.open = exitOpen(e);
    if (room.doorCtx) room.doorCtx(d, e);   /* a room may stage its own door (b1 cast) */
    d.side = exitSide(e);
    d.near = e.__transitionNear === undefined ? exitNear(e) : e.__transitionNear;
    d.tileset = room.tileset;
    d.room = room.id;                 /* exits see the id; every other kind the room */
    d.T = TILE;
    return d;
  }

  /* -1, 0 or 1 on one axis. Both keys held: the newer press wins, never a dead stop. */
  function axis(neg, pos) {
    if (keys[neg] && keys[pos]) return (keyAt[pos] || 0) > (keyAt[neg] || 0) ? 1 : -1;
    return keys[pos] ? 1 : keys[neg] ? -1 : 0;
  }
  /* Landing while a direction is held must not bounce straight back
     through the return door (a1 tunnel: spawn 1 tile out, held key
     walks in again). Doors stay disarmed until that key is released. */
  var rearmWait = false;
  function walkExits() {
    if (!room || busy || fadeDir || slideD || NEU.activeMinigame) return;
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    var ix = axis('left', 'right'), iy = axis('up', 'down');
    if (rearmWait) { if (!ix && !iy) rearmWait = false; else return; }
    var hit = null;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.t !== 'exit' || e.dead || e.walk === false || exitHidden(e)) continue;
      var alt = activeAlt(e), altTarget = alt && resolve(alt.to, alt.spawn || e.spawn);
      if (altTarget && altTarget.id === room.id) continue;  /* same-room area exit: keep the walk seamless */
      if (!exitTouch(e, ix, iy)) { e.__arm = true; continue; }
      if (!e.__arm || hit) continue;
      hit = e;
    }
    if (!hit) return;
    hit.__arm = false;                 /* once per approach */
    var open = exitOpen(hit);
    if (open) {
      if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
      fire(hit);
      return;
    }
    /* Locked: it talks when bumped if it is a wall / frame tile or a
       labelled door. A locked THING on open floor (the fire door, the
       painted door) stays press-only, or it would nag every time you
       crossed its cell. */
    var solid = solidAt(hit.x, hit.y);
    if (solid || hit.label) {
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('door', 'locked-bump ' + room.id + '>' + (hit.to || '?') + ' lock=' + (hit.locked || (hit.lockedAny || []).join('|') || '-') + ' at ' + hit.x + ',' + hit.y);
      fire(hit);
    }
  }

  /* Rapid e on the same entity inside the cooldown is one press. */
  var lastInteractedEntity = null, lastInteractedTime = 0;

  var SYS: any = {
    say: function (l, w) { say(l, w); }, rest: rest,
    go: function (id, sp, via, exit) {
      var alt = activeAlt(exit);
      if (alt) { id = alt.to; sp = alt.spawn || sp; }
      go(id, sp, via, exit);
    },
    flag: function (k, v) { return flag(k, v); },
    /* exit hooks get the same context shape an npc's run does (sys.api) */
    has: function (i) { return API.has(i); },
    give: function (i) { return API.give(i); },
    flagged: function (k) { return API.flagged(k); },
    ents: function () { return API.ents(); },
    room: function () { return room; },
    key: function (prefix, e) { return entityKey(prefix, room, e); },
    burst: function (e, n, col) {
      if (!NEU.juice || !NEU.juice.burst) return;
      var p = entAt(e);
      NEU.juice.burst(Math.round((p.x - camX) * S), Math.round((p.y - camY - 6) * S), n, col);
    }
  };

  function fire(e) {
    if (!e) return;
    var now = Date.now();
    if (e === lastInteractedEntity && now - lastInteractedTime < (e.cooldown || INTERACT_COOLDOWN)) return;   /* a thing you turn (a coupler) brings its own */
    lastInteractedEntity = e;
    lastInteractedTime = now;
    var K = kinds(), r: any;
    if (K) r = K.fire(e, SYS);
    else if (typeof e.run === 'function') r = e.run(API);
    engLogT('prop.fire', 't=' + (e.t || '?') + ' @' + e.x + ',' + e.y + ' -> ' + (r === undefined ? 'ok' : String(r)));
  }

  function checkTriggers() {
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.t !== 'trigger' || e.dead) continue;
      var x0 = e.x * TILE, y0 = e.y * TILE;
      var x1 = x0 + (e.w || 1) * TILE, y1 = y0 + (e.h || 1) * TILE;
      if (px >= x0 && px <= x1 && py >= y0 && py <= y1) {
        if (e.once) e.dead = true;
        if (typeof e.run === 'function') e.run(API);
      }
    }
  }

  /* ── transitions ──────────────────────────────────────────────── */
  function dirVector(dir) { return DIRV[dir] || ({ n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] })[dir] || [0, 1]; }
  /* W1: a hi-dpi 1440p viewport makes cv 5120px wide. Snapshot canvases must
     stay under the 4096 allocation ceiling; downscale the copy so the whole
     frame survives even then (display coordinates are unchanged). */
  var SNAP_CAP = 4096;
  function snapshotInto(canvas) {
    /* a mounted Pixi frame is read back through gfx.snapshot() (contract §1 snapshot rule) */
    var src = pixiMounted() ? NEU.gfx.snapshot() : cv;
    var w = Math.max(1, Math.min(SNAP_CAP, src.width | 0)), h = Math.max(1, Math.min(SNAP_CAP, src.height | 0));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    var c = canvas.getContext('2d');
    if (c) {
      if (w === src.width && h === src.height) c.drawImage(src, 0, 0);
      else c.drawImage(src, 0, 0, w, h);
    }
    return c;
  }
  function captureTransition(canvas) {
    prevPX = px; prevPY = py; prevCamX = camX; prevCamY = camY;
    hideTransitionPlayer = true; draw(frameNow); hideTransitionPlayer = false;
    snapshotInto(canvas);
  }
  function finishPhysical() {
    var held = physical && physical.heldKeys || {}, wasCine = !!(physical && physical.wasCine);
    if (physicalExit) delete physicalExit.__transitionNear;
    fpDrop();
    physicalExit = null; physical = null; transitionPlayer = null; transitionStarting = false;
    cine = wasCine; if (!cine) keys = held; busy = false;
    if (!wasCine) rearmWait = !!(keys.left || keys.right || keys.up || keys.down);
  }
  function fpDrop() { var f = NEU.engineDoors && NEU.engineDoors.fp; if (f) f.end(); }
  function startPhysicalSlide(kind, dir, ms) {
    var wall = tilesets[room.tileset] && tilesets[room.tileset].colours && tilesets[room.tileset].colours['#'];
    captureTransition(transitionCanvas);
    var x = Math.round(px * S) - Math.round((camX + kickX) * S), y = Math.round(py * S) - Math.round((camY + kickY) * S);
    if (physicalExit) delete physicalExit.__transitionNear;
    physicalExit = null;
    if (!land(physical.id, physical.spawn)) { finishPhysical(); return; }
    captureTransition(transitionNewCanvas);
    if (!NEU.engineTrans.start(kind, transitionCanvas, dir, reduced, transitionNewCanvas, { ms: ms, wall: wall })) { finishPhysical(); return; }
    transitionPlayer = { x: x, y: y, toX: Math.round(px * S) - Math.round((camX + kickX) * S), toY: Math.round(py * S) - Math.round((camY + kickY) * S) };
    physical.stage = 'slide'; physical.elapsed = 0;
  }
  function walkPhysical(dt) {
    var p = physical, v = p.vector;
    API.drive(v[0], v[1]);
    move(dt);
    if (Math.sqrt(Math.pow(p.target.x - px, 2) + Math.pow(p.target.y - py, 2)) < 1 || p.elapsed > 0.28) {
      px = p.target.x; py = p.target.y; vx = 0; vy = 0; moving = false; p.stage = p.next;
      if (p.stage === 'capture') startPhysicalSlide('slide', p.dir, 220);
      else if (p.stage === 'close') p.elapsed = 0;
    }
  }
  function advancePhysical(dt) {
    var p = physical;
    if (!p) return;
    p.elapsed += dt;
    if (p.stage === 'fp') {
      var ft = Math.min(1, p.elapsed / p.fp.dur);
      p.fp.frame(ft);
      if (!p.landed && ft >= p.fp.land) { p.landed = true; if (!land(p.id, p.spawn)) { finishPhysical(); return; } }
      if (ft >= 1) finishPhysical();
      return;
    }
    if (p.stage === 'open') {
      var step = Math.min(2, Math.floor(p.elapsed / 0.09));
      while (step > p.step) { p.step++; p.exit.__transitionNear = p.step / 2; if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }
      if (p.elapsed >= 0.18) { p.stage = 'inwalk'; p.elapsed = 0; p.vector = dirVector(exitSide(p.exit)); p.vector = [-p.vector[0], -p.vector[1]]; p.target = { x: px + p.vector[0] * TILE, y: py + p.vector[1] * TILE }; p.next = 'capture'; }
      return;
    }
    if (p.stage === 'inwalk' || p.stage === 'outwalk') { walkPhysical(dt); return; }
    if (p.stage === 'close') {
      var shut = 2 - Math.min(2, Math.floor(p.elapsed / 0.09));
      if (shut < p.shut) { p.shut = shut; p.exit.__transitionNear = shut / 2; if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }
      if (p.elapsed >= 0.18) {
        if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('door', 'close ' + p.from + '>' + p.id);
        finishPhysical();
      }
      return;
    }
    if (p.stage === 'fall') {
      py = p.fromY + Math.min(1, p.elapsed / 0.18) * 8;
      if (p.elapsed >= 0.18) startPhysicalSlide('fall', 'down', 520);
      return;
    }
    if (p.stage === 'slide') {
      if (p.kind === 'stairs') {
        var ticks = Math.min(3, Math.floor((p.elapsed + 0.001) / 0.09));
        while (ticks > p.step) { p.step++; if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }
        transitionPlayer.bob = p.step % 2 ? -S : 0;
      }
      if (NEU.engineTrans.active && NEU.engineTrans.step(dt)) return;
      transitionPlayer = null;
      if (p.kind === 'door') {
        var reverse = null, reverseDistance = Infinity, reverseCandidate, reverseD, ri;
        for (ri = 0; ri < ents.length; ri++) {
          reverseCandidate = ents[ri];
          if (reverseCandidate.t !== 'exit' || reverseCandidate.to !== p.from) continue;
          reverseD = Math.abs(reverseCandidate.x * TILE + TILE / 2 - px) + Math.abs(reverseCandidate.y * TILE + TILE / 2 - py);
          if (reverseD < reverseDistance) { reverse = reverseCandidate; reverseDistance = reverseD; }
        }
        if (!reverse) { finishPhysical(); return; }
        physicalExit = reverse; reverse.__transitionNear = 1;
        p.exit = reverse; p.vector = dirVector(exitSide(reverse)); p.target = { x: px + p.vector[0] * TILE, y: py + p.vector[1] * TILE }; p.stage = 'outwalk'; p.next = 'close'; p.elapsed = 0; p.shut = 2;
      } else {
        if (p.kind === 'fall') { settle = 0.09; if (NEU.juice) { NEU.juice.hit('small'); NEU.juice.burst(Math.round((px - camX) * S), Math.round((py - camY) * S), 8, '#D8C8B0'); } }
        finishPhysical();
      }
    }
  }
  function beginPhysical(id, spawn, kind, dir, exit) {
    if (!exit || reduced) { land(id, spawn); busy = false; return; }
    var held = {}, key, wasCine = cine;
    for (key in keys) if (keys[key]) held[key] = true;
    physicalExit = exit; transitionStarting = true; busy = true; cine = true; keys = {};
    if (!transitionCanvas) transitionCanvas = document.createElement('canvas');
    if (!transitionNewCanvas) transitionNewCanvas = document.createElement('canvas');
    physical = { id: id, spawn: spawn, kind: kind, dir: dir, exit: exit, from: room.id, heldKeys: held, wasCine: wasCine, stage: kind === 'door' ? 'open' : kind === 'fall' ? 'fall' : 'slide', elapsed: 0, step: 0, shut: 2, fromY: py };
    if (kind === 'door') { exit.__transitionNear = 0; exit.__arm = false; if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('door', 'open ' + room.id + '>' + id); }
    /* a story door crosses in first person (engine-doors fp): the overlay owns the picture, land() runs under it */
    var fpd = kind === 'door' && NEU.engineDoors && NEU.engineDoors.fp, fpk = fpd && fpd.wants(exit, room.id, id), fpt = fpk && resolve(id, spawn);
    if (fpt && (physical.fp = fpd.begin(fpk, room.tileset, rooms[fpt.id].tileset))) physical.stage = 'fp';
    if (kind === 'fall') settle = 0.18;
    if (kind === 'stairs') startPhysicalSlide('slide', dir, 270);
  }
  /* SEAMLESS: the a1/a2/a3 areas share one grid, so landing at the
     neighbour's spawn leaves the camera where the player already is.
     Keep held keys and travel velocity across the seam; never fade, never
     write a save mid-portal (land() saves once, at the safe spawn). */
  function seamlessGo(id, spawn) {
    var held = {}, k, dx = vx, dy = vy;
    for (k in keys) if (keys[k]) held[k] = true;
    if (!land(id, spawn, { keepCamera: true })) { busy = false; return; }
    keys = held; vx = dx; vy = dy;
    fade = 0; fadeDir = 0; fadeThen = null;
    busy = false;
  }
  function go(id, spawn, via, exit) {
    if (!resolve(id, spawn)) { engLog('lost_room', 'go ' + id + ' spawn=' + spawn + ' unresolved from ' + (room && room.id)); say(['there is nothing through there. yet.'], 'narr'); return; }
    var T = NEU.engineTrans, kind = null, dir = face;
    if (fadeDir || transitionStarting || (T && T.active)) return;
    engLog('exit.use', (room && room.id || '?') + ' -> ' + id + ' spawn=' + spawn + ' via=' + (via || '-') + ' exit=' + (exit ? exit.t + '@' + exit.x + ',' + exit.y : '-'));
    if (T && room && T.enabled[room.tileset]) {
      if (!exit) for (var ei = 0; ei < ents.length; ei++) if (ents[ei].t === 'exit' && ents[ei].to === id) { exit = ents[ei]; break; }
      var doors = NEU.engineDoors, pick = doors && doors.byExit[room.id + '>' + id];
      var resolved = exit && doors && doors.resolve(exit, doorCtx({}, exit));
      via = via || (exit && exit.via) || (pick && pick.via);
      var style = (resolved && resolved.name) || (exit && exit.style) || (pick && pick.style) || '';
      if (!via) via = /^(door|gate|curtain|alley)$/.test(style) ? 'door' : style === 'stairs' ? 'stairs' : style === 'hatch' ? 'fall' : /^(path|tunnel|arch|cave)$/.test(style) ? 'slide' : /^(portal|rift|frame)$/.test(style) ? 'portal' : '';
      kind = via && T.get(via) ? via : null;
      if (exit && /^(left|right|up|down)$/.test(exit.dir || '')) dir = exit.dir;
      else if (pick && /^(left|right|up|down)$/.test(pick.dir || '')) dir = pick.dir;
    }
    var seam = !!(room && room.tileset === 'woods' && /^a[123]_/.test(currentArea || room.id) && /^a[123]_/.test(id));
    if (via === 'split' || /^(rift|crack|painting)$/.test(style || '')) kind = 'split';
    transitionCategory = T && T.classify ? T.classify({ seamless: seam, style: style, via: via, kind: kind,
      cine: /^cine:/.test((via || '') + (style || '')), mode: /^mode:/.test(kind || '') }) : 'CINEMATIC';
    if (transitionCategory === 'SEAMLESS') { seamlessGo(id, spawn); return; }
    busy = true;
    if (/^(door|stairs|fall)$/.test(kind || '')) { beginPhysical(id, spawn, kind, dir, exit); return; }
    if (kind) {
      if (reduced) { land(id, spawn); busy = false; return; }
      transitionStarting = true;
      if (!transitionCanvas) transitionCanvas = document.createElement('canvas');
      var fromX = Math.round(px * S) - Math.round((camX + kickX) * S);
      var fromY = Math.round(py * S) - Math.round((camY + kickY) * S);
      hideTransitionPlayer = true; draw(frameNow); hideTransitionPlayer = false;
      var tc = snapshotInto(transitionCanvas);
      land(id, spawn);
      if (!transitionNewCanvas) transitionNewCanvas = document.createElement('canvas');
      hideTransitionPlayer = true; draw(frameNow); hideTransitionPlayer = false;
      tc = snapshotInto(transitionNewCanvas);
      if (T.start(kind, transitionCanvas, dir, reduced, transitionNewCanvas)) {
        transitionPlayer = { x: fromX, y: fromY,
          toX: Math.round(px * S) - Math.round((camX + kickX) * S),
          toY: Math.round(py * S) - Math.round((camY + kickY) * S) };
      } else { transitionPlayer = null; busy = false; }
      transitionStarting = false;
      return;
    }
    if (reduced) { land(id, spawn); busy = false; return; }   // hard cut, no fade
    fadeDir = 1;
    fadeThen = function () {
      land(id, spawn);
      fadeDir = -1;
      fadeThen = function () { busy = false; };
    };
  }

  function entityKey(prefix, r, e) {
    var o = e.origin || {}, id = o.room || r.id;
    var x = o.x != null ? o.x : e.x, y = o.y != null ? o.y : e.y;
    return prefix + ':' + id + ':' + (prefix === 'gone' && e.mush ? e.mush : x + ',' + y);
  }

  function goneKey(r, e) { return entityKey('gone', r, e); }

  /* 'a|b|quest:c' — true when any of them holds: a save flag, or a quest step done */
  function cond(s) {
    return String(s).split('|').some(function (k) {
      return k.indexOf('quest:') === 0 ? !!(NEU.quest && NEU.quest.has && NEU.quest.has(k.slice(6)))
        : !!(NEU.save && NEU.save.flagged(k));
    });
  }
  function activeAlt(e) { return e && e.alt && e.alt.to && (!e.alt.when || cond(e.alt.when)) ? e.alt : null; }

  function spawnEnts(r) {
    return (r.entities || []).filter(function (e) {
      /* when/unless: an entity that only exists in one state of the world
         (the house before and after you come home). Read once, at spawn:
         the states it names only change across an enter. */
      if (e.when && !cond(e.when)) return false;
      if (e.unless && cond(e.unless)) return false;
      return !(NEU.save && NEU.save.flagged(goneKey(r, e)));
    }).map(function (e) {
      var c: any = {}; for (var k in e) c[k] = e[k];
      /* Pickups already taken and one-shot triggers already fired stay
         gone across a reload — otherwise the save file hands out
         infinite copies of every item. "Taken" is its own flag now, not
         "still in your pocket" (see engine-kinds pickup). */
      if (c.t === 'pickup' && NEU.save &&
          (NEU.save.has(c.item) || NEU.save.flagged(entityKey('p', r, c)))) c.dead = true;
      if (c.once && NEU.save && NEU.save.flagged(entityKey('t', r, c))) c.dead = true;
      return c;
    });
  }

  /* Entity partition. origin.room is the one authority for an entity's
     legacy area (that is also what keys its saves); `part` is set by merge()
     but hand-merged rooms carry origin.room too, so one index covers both.
     Holds references, never copies, so death / pushed blocks / R-reset are
     reflected without a second authority. Read-only: lookup and the fixed
     60 Hz swept sim keep scanning `ents`; the index only answers culling /
     per-area queries (proven in fixes930). */
  var partIndex = {};
  function buildPartIndex() {
    partIndex = {};
    for (var i = 0; i < ents.length; i++) {
      var p = ents[i].part || (ents[i].origin && ents[i].origin.room) || (room && room.id) || '?';
      (partIndex[p] || (partIndex[p] = [])).push(ents[i]);
    }
  }
  function entsInPart(id) {
    var list = partIndex[id] || [], out = [];
    for (var i = 0; i < list.length; i++) if (!list[i].dead) out.push(list[i]);
    return out;
  }
  function partInfo() {
    var counts = {}, parts = [], total = 0;
    for (var p in partIndex) if (Object.prototype.hasOwnProperty.call(partIndex, p)) {
      var live = entsInPart(p); counts[p] = live.length; total += live.length; parts.push(p);
    }
    return { room: room ? room.id : null, parts: parts, counts: counts, total: total };
  }

  /* Taking an entity's item for good. The gone flag keeps spawnEnts from
     putting it back on any later visit; the chime and burst match the
     pickup kind so a taken thing feels the same whichever kind it is. */
  NEU.take = function (e, item, lines, who, key) {
    if (!room || !e) return;
    e.dead = true;
    if (NEU.save) { NEU.save.give(item); NEU.save.flag(key || goneKey(room, e), 1); }
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    if (NEU.juice) { NEU.juice.hit('small'); SYS.burst(e, 10, '#B892FF'); }
    say(lines || ['* You got the ' + item.toUpperCase() + '.'], who || 'narr');
  };

  /* Only reached by a room that declares no spawns at all. */
  function firstOpenCell() {
    for (var y = 0; y < room.h; y++)
      for (var x = 0; x < room.w; x++)
        if (!solidAt(x, y)) return { x: x, y: y };
    return { x: 2, y: 2 };
  }

  function land(id, spawn, opts?) {
    var target = resolve(id, spawn), selected;
    if (!target) { engLog('lost_room', 'land ' + id + ' spawn=' + spawn + ' unresolved from ' + (room && room.id)); return false; }
    var fromRoom = room && room.id;
    /* Same resolved room (a seamless area seam): keep its baked art/chunks
       and, under keepCamera, the live camera instead of snapping to spawn. */
    var sameRoom = !!(room && target.id === room.id);
    var keepCam = opts && opts.keepCamera ? { x: camX, y: camY, fx: camFocusX, fy: camFocusY, lx: camLeadX, ly: camLeadY } : null;
    if (room && room.onExit) { engLog('room.hook', 'onExit ' + room.id + ' -> ' + target.id); room.onExit(API); }
    clearLater();
    room = rooms[target.id];
    if (!sameRoom) dropRoomTex();   /* the old room's baked layer and chunks (contract §4) */
    /* A solved puzzle stays solved across a revisit, but the blocks go
       back to their starting cells. */
    room.__solved = NEU.save ? NEU.save.flagged('solved:' + target.id) : false;
    ents = spawnEnts(room);
    buildPartIndex();
    pushHist = [];
    roomSince = performance.now(); roomResets = 0; roomPushes = 0; room.__assistOffered = false;
    var kept: any = restSpawn(target.spawn); if (kept && solidAt(kept.x, kept.y)) kept = null;   /* the room was rebuilt over it */
    var s = kept || (room.spawns && room.spawns[target.spawn]) || (room.spawns && room.spawns.default);
    if (!s) {
      /* An exit naming a spawn the target room does not declare is a
         bug in the room, and it must not be able to pass for level
         design: prefer any declared spawn, then floor, and say so. */
      var names = room.spawns ? Object.keys(room.spawns) : [];
      s = names.length ? room.spawns[names[0]] : firstOpenCell();
      engLog('lost_room', 'room ' + target.id + ' spawn "' + target.spawn + '" missing -> ' + s.x + ',' + s.y);
      if (window.console && console.warn)
        console.warn('[neu] room "' + target.id + '" has no spawn "' + target.spawn +
                     '" — landing at ' + s.x + ',' + s.y);
    }
    px = (s.x + 0.5) * TILE; py = (s.y + 1) * TILE;
    /* Pre-arm exits unless the spawn already stands in one: arming only
       against probe-touch dead-locks a spawn next to a door when a
       direction is held through the landing (forest#4). */
    for (var ei = 0; ei < ents.length; ei++) {
      var ex = ents[ei];
      if (ex.t !== 'exit') continue;
      var eox = ov(px - PLAYER_W / 2, px + PLAYER_W / 2, ex.x * TILE, ex.x * TILE + TILE);
      var eoy = ov(py - PLAYER_H, py, ex.y * TILE, ex.y * TILE + TILE);
      ex.__arm = !(eox >= 5 && eoy >= 4);
    }
    rearmWait = !sameRoom && !!(keys.left || keys.right || keys.up || keys.down);
    vx = 0; vy = 0; walked = 0; face = s.face || 'down';
    slideD = 0; slideDead = false; promptFor = null; sitting = null;
    room.__spawn = target.spawn;
    selected = target.area && (room.areas || []).filter(function (a) { return a.id === target.area; })[0];
    if (!selected) selected = areaAt();
    currentArea = selected ? selected.id : null;
    areaZone = (selected && selected.zone) || null; resetZoneFade(areaZone || room.tileset);
    if (selected && !kept) room.__spawn = selected.spawn;
    engLog('room.spawn', target.id + ' spawn=' + (target.spawn || 'default') + ' -> ' + s.x + ',' + s.y + ' face=' + face + ' area=' + (currentArea || '-'));
    S = chooseScale(); engScaleLog();
    if (!sameRoom) bake();
    if (keepCam) {
      camX = keepCam.x; camY = keepCam.y; camFocusX = keepCam.fx; camFocusY = keepCam.fy;
      camLeadX = keepCam.lx; camLeadY = keepCam.ly; camClamp();
    } else camSnap();
    var L = look();
    if (L) L.weatherReset(room.weather !== undefined ? room.weather : L.zone(areaZone || room.tileset).weather, room);
    /* A room change must not carry the old room's dialogue. */
    if (NEU.talk && NEU.talk.close) NEU.talk.close();
    if (room.onEnter) { engLog('room.hook', 'onEnter ' + room.id); room.onEnter(API); }
    if (selected && selected.onEnter) { engLog('room.hook', 'onEnter area ' + selected.id + ' in ' + room.id); selected.onEnter(API); }
    prevPX = px; prevPY = py; prevCamX = camX; prevCamY = camY;
    if (!sameRoom) catResetAtSpawn();   /* the cat teleports across rooms, in behind you */
    if (reduced) { fade = 0; fadeDir = 0; fadeThen = null; }   // hard cut under reduced motion
    if (NEU.act4 && NEU.act4.sync) NEU.act4.sync();   /* objectives follow the flags, so a save from before a step existed still shows it done */
    if (NEU.save) NEU.save.capture();
    engLog('room.enter', (fromRoom || '-') + ' -> ' + room.id + ' spawn=' + room.__spawn + ' area=' + (currentArea || '-') + ' zone=' + (areaZone || room.tileset));
    engTrans('room');
    return true;
  }

  /* ── api.later: timers that die with the visit (F4) ──────────────
     A hook that schedules something and then gets walked away from
     must not fire into the next room. */
  var blurFrozen = false;   /* window lost focus while visible: the world waits, like the pause menu */
  function frozenNow() {
    var f = blurFrozen || !!(NEU.menu && NEU.menu.active) || !!(NEU.settings && NEU.settings.open_) || !!(NEU.tphud && NEU.tphud.photoFrozen);
    if (f !== engFrozenWas) {
      engFrozenWas = f;
      engLogT('pause.frozen', f ? 'frozen blur=' + blurFrozen + ' menu=' + !!(NEU.menu && NEU.menu.active) + ' settings=' + !!(NEU.settings && NEU.settings.open_) : 'resumed');
    }
    return f;
  }
  function later(fn, ms) {
    var id = setTimeout(fire, ms);
    function fire() {
      var i = timers.indexOf(id);
      /* the pause menu stops the world: hold the timer until it closes */
      if (running && frozenNow()) { id = setTimeout(fire, 50); if (i >= 0) timers[i] = id; else timers.push(id); return; }
      if (i >= 0) timers.splice(i, 1);
      if (running) fn(API);
    }
    timers.push(id);
    return id;
  }
  function clearLater() { for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]); timers = []; }

  /* ── the baked layer ──────────────────────────────────────────── */
  function resetChunks(id?) {
    dropRoomTex('chunk');
    chunks = {}; chunkOrder = []; chunkBytes = 0; bakeJob = null;
    chunkRoom = id || (room ? room.id : null);
  }
  function chunkKey(cx, cy) { return cx + ',' + cy; }
  function touchChunk(k) {
    var i = chunkOrder.indexOf(k);
    if (i >= 0) { chunkOrder.splice(i, 1); chunkOrder.push(k); }
  }
  function needChunk(cx, cy) {
    if (!room) return null;
    var k = chunkKey(cx, cy), cv = chunks[k];
    if (cv) { touchChunk(k); return cv; }
    var L = look();
    if (!L || !L.bakeChunk) return null;
    try { cv = L.bakeChunk(room, tilesets[room.tileset], room.tileset, cx, cy); }
    catch (e) {
      if (window.console && console.warn) console.warn('[neu] chunk bake failed: ' + k, e);
      return null;
    }
    if (!cv) return null;
    chunks[k] = cv; chunkOrder.push(k); chunkBytes += CHUNK_PX * CHUNK_PX * 4;
    return cv;
  }
  function firstMissingChunk(range, prewarmOnly) {
    if (!range) return null;
    for (var cy = range.y0; cy <= range.y1; cy++) for (var cx = range.x0; cx <= range.x1; cx++) {
      var k = chunkKey(cx, cy);
      if (chunks[k]) continue;
      if (bakeJob && bakeJob.cx === cx && bakeJob.cy === cy) continue;
      if (prewarmOnly && visibleKeys[k]) continue;
      return { cx: cx, cy: cy };
    }
    return null;
  }
  function bakeTarget() {
    if (bakeJob) {
      var jk = chunkKey(bakeJob.cx, bakeJob.cy);
      var jx = bakeJob.cx, jy = bakeJob.cy;
      var inPre = bakePre && jx >= bakePre.x0 && jx <= bakePre.x1 && jy >= bakePre.y0 && jy <= bakePre.y1;
      if (!visibleKeys[jk] && !inPre) bakeJob = null;   /* walked away: drop the slice work */
      else return null;                                  /* keep finishing this job */
    }
    return firstMissingChunk(bakeVis, false) || firstMissingChunk(bakePre, true);
  }
  /* Spend at most BAKE_MS on chunk painting this frame. A missing chunk
     shows the flat placeholder until its job publishes, exactly as a
     second missing chunk did under the one-bake budget. */
  function pumpBake() {
    if (!room) return;
    var L = look();
    if (!L || !L.bakeChunk) return;
    if (!L.paintChunkCols || !L.chunkCanvas) {
      var t = bakeTarget();
      if (t) needChunk(t.cx, t.cy);
      return;
    }
    var t0 = performance.now();
    for (;;) {
      if (!bakeJob) {
        var t = bakeTarget();
        if (!t) return;
        var cv = L.chunkCanvas();
        if (!cv) return;
        bakeJob = { cx: t.cx, cy: t.cy, cv: cv, col: 0 };
      }
      var j = bakeJob;
      var x1 = Math.min(CHUNK_TILES, j.col + BAKE_COLS);
      var ok;
      try { ok = L.paintChunkCols(room, tilesets[room.tileset], room.tileset, j.cx, j.cy, j.cv, j.col, x1); }
      catch (e) {
        if (window.console && console.warn) console.warn('[neu] chunk bake failed: ' + chunkKey(j.cx, j.cy), e);
        bakeJob = null; return;
      }
      if (!ok) { bakeJob = null; return; }
      j.col = x1;
      if (j.col >= CHUNK_TILES) {
        bakeJob = null;
        var k = chunkKey(j.cx, j.cy);
        if (!chunks[k]) { chunks[k] = j.cv; chunkOrder.push(k); chunkBytes += CHUNK_PX * CHUNK_PX * 4; }
      }
      if (performance.now() - t0 >= BAKE_MS) return;
    }
  }
  function evictChunks(vis) {
    var guard = 0, k, cv;
    while (chunkBytes > CHUNK_BUDGET && chunkOrder.length && guard++ < CHUNK_TILES * 4) {
      k = chunkOrder[0];
      if (vis && vis[k]) { chunkOrder.shift(); chunkOrder.push(k); continue; }
      cv = chunks[k];
      if (cv) chunkBytes -= CHUNK_PX * CHUNK_PX * 4;
      delete chunks[k]; chunkOrder.shift();
      dropRoomTex('chunk/' + k, true);
    }
  }
  function chunkRange(camSX, camSY, v, padX, padY) {
    var n = CHUNK_TILES * TILE;
    var x0 = Math.max(0, Math.floor((camSX - padX) / n));
    var y0 = Math.max(0, Math.floor((camSY - padY) / n));
    var x1 = Math.min(Math.floor((room.w - 1) / CHUNK_TILES), Math.floor((camSX + v.w + padX) / n));
    var y1 = Math.min(Math.floor((room.h - 1) / CHUNK_TILES), Math.floor((camSY + v.h + padY) / n));
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  /* Flat tiles for a chunk not baked yet — a cold miss still shows ground
     immediately instead of a hole. Bounded to the one 32x32 tile rect. */
  function drawFlatChunk(cx, cy, camSX, camSY, S, g) {
    var ts = tilesets[room.tileset] || { colours: {}, solid: '#' };
    var x0 = cx * CHUNK_TILES, y0 = cy * CHUNK_TILES;
    var x1 = Math.min(room.w, x0 + CHUNK_TILES), y1 = Math.min(room.h, y0 + CHUNK_TILES);
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
      var ch = at(x, y);
      g.fillStyle = (ts.colours && ts.colours[ch]) || (ts.solid.indexOf(ch) >= 0 ? '#1a1a24' : '#0d0d12');
      g.fillRect(Math.round((x * TILE - camSX) * S), Math.round((y * TILE - camSY) * S), TILE * S, TILE * S);
    }
  }
  /* pw: Pixi container for this frame's world */
  function drawChunkLayer(camSX, camSY, ox, oy, S, v, pw) {
    var vis = chunkRange(camSX, camSY, v, 0, 0);
    var ahead = Math.ceil(v.w / (CHUNK_TILES * TILE)) + 1;
    var pre = chunkRange(camSX, camSY, v, ahead * CHUNK_TILES * TILE, 0);
    var k, cx, cy, cv;
    visibleKeys = {};
    for (cy = vis.y0; cy <= vis.y1; cy++) for (cx = vis.x0; cx <= vis.x1; cx++) {
      k = chunkKey(cx, cy); visibleKeys[k] = 1;
      cv = chunks[k];
      if (cv) touchChunk(k);
    }
    /* sliced bake: at most BAKE_MS of painting per frame, visible chunks
       first, then prewarm one camera-width outside the view */
    bakeVis = vis; bakePre = pre;
    pumpBake();
    evictChunks(visibleKeys);
    for (cy = vis.y0; cy <= vis.y1; cy++) for (cx = vis.x0; cx <= vis.x1; cx++) {
      k = chunkKey(cx, cy);
      cv = chunks[k];
      if (cv) {
        var sp = NEU.engineLook.acquirePixi(pw, 'Sprite');
        sp.texture = roomTex('chunk/' + k, cv);
        sp.position.set(Math.round(cx * CHUNK_PX * S) - ox, Math.round(cy * CHUNK_PX * S) - oy);
        sp.width = CHUNK_PX * S; sp.height = CHUNK_PX * S;
      } else drawFlatChunk(cx, cy, camSX, camSY, S, NEU.engineLook.pixiContext(pw, { prefix: 'engine/' }));
    }
  }
  function chunkInfo() {
    var L = look();
    return { chunked: chunked, size: CHUNK_PX, tiles: CHUNK_TILES, count: chunkOrder.length,
      bytes: chunkBytes, budget: CHUNK_BUDGET, room: chunkRoom, visible: Object.keys(visibleKeys).length,
      layers: Object.keys(layers).length, layerBytes: layerBytes, layerBudget: CHUNK_BUDGET,
      alloc: L && L.allocStats ? { made: L.allocStats.made, over: L.allocStats.over, maxSide: L.allocStats.maxSide } : null };
  }
  function bake() {
    var L = look();
    if (!L || !room) return;
    var ts = tilesets[room.tileset];
    var big = room.w * TILE > L.ALLOC_CAP || room.h * TILE > L.ALLOC_CAP;
    if (big && L.bakeChunk) {
      if (chunkRoom !== room.id) resetChunks();
      chunked = true;
      return;
    }
    chunked = false;
    if (chunkOrder.length) resetChunks(null);
    if (layers[room.id]) { touchLayer(room.id); return; }
    /* An opaque floor kind paints over the whole room, so the baked
       layer beneath it is never seen: skip the bake (entry hitch). */
    var K0 = kinds();
    if (K0 && floorHidesLayer(K0)) return;
    try { layers[room.id] = L.bakeRoom(room, ts, room.tileset); } catch (e) { layers[room.id] = null; }
    if (layers[room.id]) { layerBytes += layerSize(layers[room.id]); touchLayer(room.id); evictLayers(); }
  }

  /* ── camera ───────────────────────────────────────────────────── */
  /* P1-22 display width. Locked (default, C15): the game frame fits 16:9
     inside the window and the canvas shrinks to it, so ultrawide gets
     dressed pillarbox bars instead of a wider room. Wider fills the
     window. Desktop only: a coarse/small viewport never widens. */
  var frameW = 0, frameH = 0;
  function desktopWide() {
    try { return !!(window.matchMedia && matchMedia('(pointer: fine) and (min-width: 1024px)').matches); } catch (e) { return false; }
  }
  function frameLocked() {
    var mode = NEU.settings && NEU.settings.displayMode ? NEU.settings.displayMode : 'locked';
    return !(mode === 'wider' && desktopWide());
  }
  function displayFrame() {
    var iw = Math.max(1, innerWidth), ih = Math.max(1, innerHeight);
    var lk = frameLocked();
    if (!lk || iw / ih <= 16 / 9) return { w: iw, h: ih, locked: false };
    return { w: Math.floor(ih * 16 / 9), h: ih, locked: true };
  }
  function renderScale() { return NEU.perf && NEU.perf.renderScale ? NEU.perf.renderScale() : 1; }
  function chooseScale() {
    /* Integer in DEVICE px, not CSS px: at fractional DPR (125%/150% scaling)
       an integer CSS scale still rasterised at e.g. 7.5 device px per world px
       and every sprite column alternated 7/8 px. S stays the CSS scale the
       pixi frame draws in; S * dprEff (the layout cap) is the integer Sd. */
    var dprEff = Math.min(window.devicePixelRatio || 1, 2);
    var fr = displayFrame();
    var dw = fr.w * dprEff * renderScale(), dh = fr.h * dprEff * renderScale();
    var sd = Math.floor(Math.min(dw / (20 * TILE), dh / (12 * TILE)));
    var cap = Math.floor(12 * dprEff);
    sd = Math.max(Math.ceil(2 * dprEff), Math.min(cap, sd || Math.ceil(2 * dprEff)));
    /* A room smaller than the view raises the scale to fit it (largest integer
       that fits), capped at base+2 CSS px so the letterbox shrinks, not jumps. */
    if (room) {
      var fit = Math.floor(Math.min(dw / (room.w * TILE), dh / (room.h * TILE)));
      if (fit > sd) sd = Math.min(fit, sd + Math.round(2 * dprEff), cap);
    }
    return sd / dprEff;
  }
  function view() {
    var fw = frameW || innerWidth, fh = frameH || innerHeight;
    return { w: fw / S, h: fh / S, uh: Math.max(1, fh) / S };
  }
  var camPad = 0;   /* dev: CSS px the studio panel covers on the right; the camera may go that much further */
  function camClamp() {
    var v = view();
    /* room.camRect (tiles, or a function of the api) frames part of a room as if it were the whole
       of it: the bedroom on a first boot, before the house exists */
    var b = typeof room.camRect === 'function' ? room.camRect(API) : room.camRect, bx = b ? b.x * TILE : 0, by = b ? b.y * TILE : 0;
    var bw = (b ? b.w * TILE : room.w * TILE) + camPad / S, bh = b ? b.h * TILE : room.h * TILE;
    camX = Math.min(Math.max(camX, bx), bx + Math.max(0, bw - v.w));
    camY = Math.min(Math.max(camY, by), by + Math.max(0, bh - v.uh));
    if (bw < v.w) camX = bx + (bw - v.w) / 2;
    if (bh < v.uh) camY = by + (bh - v.uh) / 2;
  }
  function camTarget() {
    var v = view();
    return { x: camFocusX + camLeadX - v.w / 2, y: camFocusY + camLeadY - v.uh / 2 };
  }
  function camReset() {
    camHold = false; camPan = null; camZoomState = null; camLeadX = camLeadY = 0;
    cv.style.transform = ''; cv.style.transformOrigin = '';
  }
  /* room.camLift(x, y): art px the camera looks above the player (a wall worth seeing) */
  function camAimY() { return py - 6 - (room.camLift ? room.camLift(px, py) : 0); }
  function camSnap() { camReset(); camFocusX = px; camFocusY = camAimY(); var t = camTarget(); camX = t.x; camY = t.y; camClamp(); prevPX = px; prevPY = py; prevCamX = camX; prevCamY = camY; }
  function camFollow(dt) {
    if (camPan) {
      camPan.t += dt;
      var p = camPan.ms ? Math.min(1, camPan.t / camPan.ms) : 1;
      p = 1 - Math.pow(1 - p, 3);
      camX = camPan.sx + (camPan.x - camPan.sx) * p; camY = camPan.sy + (camPan.y - camPan.sy) * p;
      if (p >= 1) { camFocusX = camPan.x + view().w / 2; camFocusY = camPan.y + view().uh / 2; camPan = null; }
      camClamp(); return;
    }
    if (camHold) return;
    /* Smooth focus, never a deadzone jump: a stepped target ahead of the
       player lets the camera outrun them and drags them backwards on screen. */
    var fk = 1 - Math.exp(-CAM_FOLLOW * 1.2 * dt);
    camFocusX += (px - camFocusX) * fk;
    camFocusY += (camAimY() - camFocusY) * fk;
    /* Speed-proportional lead goes straight into the target (plat-style):
       easing it on its own lag rate lets it creep after the focus lag has
       settled, which drags the player backwards on screen. The camera
       ease below is what smooths it. */
    camLeadX = reduced ? 0 : Math.max(-CAM_LEAD, Math.min(CAM_LEAD, vx * (CAM_LEAD / 100)));
    camLeadY = reduced ? 0 : Math.max(-CAM_LEAD, Math.min(CAM_LEAD, vy * (CAM_LEAD / 100)));
    var t = camTarget(), k = 1 - Math.exp(-CAM_FOLLOW * dt);
    camX += (t.x - camX) * k; camY += (t.y - camY) * k;
    camClamp();
  }
  function camTo(x, y, ms) {
    var v = view(), tx = x - v.w / 2, ty = y - v.uh / 2;
    camHold = true;
    if (reduced || !ms) { camX = tx; camY = ty; camFocusX = x; camFocusY = y; camPan = null; camClamp(); prevCamX = camX; prevCamY = camY; return; }
    camPan = { sx: camX, sy: camY, x: tx, y: ty, t: 0, ms: ms / 1000 };
  }
  function camZoom(k, ms) {
    if (reduced) { cv.style.transform = ''; camZoomState = null; return; }
    var from = parseFloat((cv.style.transform.match(/scale\(([^)]+)\)/) || [0, 1])[1]) || 1;
    camZoomOrigin();
    if (!ms) { cv.style.transform = k === 1 ? '' : 'scale(' + k + ')'; camZoomState = null; return; }
    camZoomState = { from: from, to: k, t: 0, ms: ms / 1000 };
  }
  function camZoomOrigin() {
    cv.style.transformOrigin = (Math.round(camFocusX * S) - Math.round(camX * S)) + 'px ' +
      (Math.round(camFocusY * S) - Math.round(camY * S)) + 'px';
  }
  function camZoomStep(dt) {
    if (camZoomState) {
      camZoomState.t += dt;
      var p = Math.min(1, camZoomState.t / camZoomState.ms), eased = 1 - Math.pow(1 - p, 3);
      var z = camZoomState.from + (camZoomState.to - camZoomState.from) * eased;
      cv.style.transform = Math.abs(z - 1) < 0.001 ? '' : 'scale(' + z + ')';
      if (p >= 1) camZoomState = null;
    }
    if (cv.style.transform) camZoomOrigin();
  }
  /* A small directional camera impulse (B3): a push, a solved room.
     Part of shake, so it obeys the same switches. */
  function kick(x, y) {
    if (reduced || (NEU.juice && NEU.juice.noShake)) return;
    kickX += x; kickY += y;
  }

  /* ── loop ─────────────────────────────────────────────────────── */
  function layout() {
    var dpr = Math.min(devicePixelRatio || 1, 2), fr = displayFrame(), rs = renderScale();
    frameW = fr.w; frameH = fr.h;
    cv.width = Math.max(1, (fr.w * dpr * rs) | 0); cv.height = Math.max(1, (fr.h * dpr * rs) | 0);
    cv.style.width = fr.w + 'px'; cv.style.height = fr.h + 'px';
    if (wrap) wrap.classList.toggle('eng--locked', !!fr.locked);
    try { document.documentElement.style.setProperty('--frame-inset-x', Math.max(0, ((innerWidth - fr.w) / 2) | 0) + 'px'); document.body.classList.toggle('frame-locked', !!fr.locked); } catch (e) {}
    ctx.setTransform(dpr * rs, 0, 0, dpr * rs, 0, 0);
    ctx.imageSmoothingEnabled = false;
    S = chooseScale(); engScaleLog();
    if (room) camClamp();
  }
  /* A window drag fires resize dozens of times a frame; lay out once per frame. */
  var layoutQueued = false;
  addEventListener('resize', function () {
    if (!running || layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(function () { layoutQueued = false; if (running) layout(); });
  });

  /* Anything that owns the input while it is up: the stick must not walk
     the room underneath a menu, a settings panel, the bag or a line. */
  function modal() {
    return !!NEU.activeMinigame ||
      !!(NEU.menu && NEU.menu.active) ||
      !!(NEU.settings && NEU.settings.open_) ||
      !!(NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen()) ||
      !!(NEU.tboxOpen && NEU.tboxOpen());
  }

  /* Pushed blocks snap in the grid at once; only the sprite eases. */
  function tweenEnts(dt) {
    var k = 1 - Math.exp(-45 * dt);
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.drawX == null) continue;
      e.drawX += (e.x - e.drawX) * k;
      e.drawY += (e.y - e.drawY) * k;
      if (Math.abs(e.x - e.drawX) < 0.01 && Math.abs(e.y - e.drawY) < 0.01) { e.drawX = null; e.drawY = null; }
    }
  }


  /* ── the cat follower ────────────────────────────────────────────
     Once the save flag cat_following is set, the cat trails the
     player along the player's own path (points sampled off the
     player, ~30u behind the head). It never blocks: it is not an
     entity, so entSolid and the player's sweep never see it. Across
     rooms it teleports in behind the player; far away (>80u) or
     stuck >0.4s against tiles it teleports behind the player too. */
  var CAT_GAP = 30, CAT_SPEED = 150, CAT_TELEPORT = 80;
  var cat: any = null, prevCX = 0, prevCY = 0, catTrail: any = [], catTi = 0;
  function catActive() { return !!(NEU.save && NEU.save.flagged('cat_following')); }
  function catBlocked(x, y) {
    var x0 = Math.floor((x - 4) / TILE), x1 = Math.floor((x + 4 - 0.01) / TILE);
    var y0 = Math.floor((y - 6) / TILE), y1 = Math.floor((y - 0.01) / TILE);
    for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) if (solidAt(cx, cy)) return true;
    return false;
  }
  function catBehindPos() {
    var d = DIRV[face] || [0, 1], sv = [-d[1], d[0]];
    var offs = [[20, 0], [20, 16], [20, -16], [12, 16], [12, -16], [32, 0], [16, 0]], i;
    for (i = 0; i < offs.length; i++) {
      var bx = px - d[0] * offs[i][0] + sv[0] * offs[i][1];
      var by = py - d[1] * offs[i][0] + sv[1] * offs[i][1];
      if (!catBlocked(bx, by)) return { x: bx, y: by };
    }
    return { x: px, y: py };
  }
  function catPlace(x, y) {
    cat = { x: x, y: y, walked: 0, face: 'left', moving: false, stuck: 0 };
    prevCX = x; prevCY = y;
    catTrail = [{ x: x, y: y }]; catTi = 0;
  }
  function catResetAtSpawn() {
    if (!catActive()) { cat = null; catTrail = []; catTi = 0; return; }
    var p = catBehindPos(); catPlace(p.x, p.y);
  }
  function catUpdate(dt) {
    if (!room) return;
    if (!catActive()) { if (cat) { cat = null; catTrail = []; catTi = 0; } return; }
    if (!cat) { catResetAtSpawn(); return; }
    prevCX = cat.x; prevCY = cat.y;
    var pd = Math.sqrt((px - cat.x) * (px - cat.x) + (py - cat.y) * (py - cat.y));
    if (pd > CAT_TELEPORT) { var bp = catBehindPos(); catPlace(bp.x, bp.y); return; }
    var last = catTrail[catTrail.length - 1];
    if (!last || Math.sqrt((px - last.x) * (px - last.x) + (py - last.y) * (py - last.y)) >= 4) {
      catTrail.push({ x: px, y: py });
      if (catTrail.length > 900 && catTi > 200) { catTrail.splice(0, 200); catTi -= 200; }
    }
    /* the trail point CAT_GAP behind the player's head: the cat's goal */
    var end = catTrail.length - 1, acc = 0, i2;
    for (i2 = catTrail.length - 1; i2 > 0; i2--) {
      var seg = Math.sqrt(Math.pow(catTrail[i2].x - catTrail[i2 - 1].x, 2) + Math.pow(catTrail[i2].y - catTrail[i2 - 1].y, 2));
      if (acc + seg >= CAT_GAP) { end = i2 - 1; break; }
      acc += seg; end = i2 - 1;
    }
    cat.moving = false;
    if (catTi > end) return;                    /* player backed up into the gap: wait */
    var t = catTrail[catTi];
    if (!t) return;
    var dx = t.x - cat.x, dy = t.y - cat.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 3) { if (catTi < end) catTi++; return; }
    var step = Math.min(d, CAT_SPEED * dt), ox = cat.x, oy = cat.y;
    var mx = dx / d * step, my = dy / d * step;
    if (!catBlocked(cat.x + mx, cat.y)) cat.x += mx;
    if (!catBlocked(cat.x, cat.y + my)) cat.y += my;
    var moved = Math.sqrt((cat.x - ox) * (cat.x - ox) + (cat.y - oy) * (cat.y - oy));
    if (moved > step * 0.3) {
      cat.walked += moved; cat.moving = true; cat.stuck = 0;
      cat.face = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    } else if ((cat.stuck = (cat.stuck || 0) + dt) > 0.4) {
      var bp2 = catBehindPos(); catPlace(bp2.x, bp2.y);
    }
  }

  function update(dt) {
    if (room) { prevPX = px; prevPY = py; prevCamX = camX; prevCamY = camY; }
    clock += dt;
    if (busy) { if (!busySince) busySince = performance.now(); }
    else { busySince = 0; if (resetQueued) { resetQueued = false; resetPuzzle(); } }
    if (fadeDir) {
      fade += fadeDir * dt / fadeSpan;
      if (fade >= 1 && fadeDir > 0) { fade = 1; fadeDir = 0; fadeSpan = IRIS; var f = fadeThen; fadeThen = null; if (f) f(); }
      else if (fade <= 0 && fadeDir < 0) { fade = 0; fadeDir = 0; fadeSpan = IRIS; var g = fadeThen; fadeThen = null; if (g) g(); }
    }
    if (physical) advancePhysical(dt);
    else if (transitionPlayer && NEU.engineTrans && NEU.engineTrans.active && !NEU.engineTrans.step(dt)) { busy = false; transitionPlayer = null; }
    if (!room) return;

    var m = modal();
    if (m && !modalWas) { vx = 0; vy = 0; moving = false; }
    modalWas = m;
    if (!busy) { if (!m || cine) move(dt); if (!m) walkExits(); }   /* cine: a scripted walk may run under its own lines */
    else if (!physical || !/^(inwalk|outwalk)$/.test(physical.stage)) { vx = 0; vy = 0; moving = false; }
    if (!busy && !m && room.tick) room.tick(dt, API);   /* a room that runs: belts, presses (gen-wex-lab) */
    tweenEnts(dt);
    catUpdate(dt);
    checkArea();
    camFollow(dt);
    camZoomStep(dt);
    var decay = Math.exp(-14 * dt);
    kickX *= decay; kickY *= decay;
    if (settle > 0) settle -= dt;
    if (playerAct && (playerAct.t -= dt) <= 0) playerAct = null;
    var L = look();
    if (L) L.weatherStep(dt, room);
  }

  function move(dt) {
    var ix = axis('left', 'right'), iy = axis('up', 'down');
    /* Seated: a move key stands you up through api.sit's reverse frames. */
    if (sitting && (ix || iy)) { API.sit(sitting.ent); return; }
    /* Seated: the stick is dead until a direction is pressed, which is
       also what stands you back up. */
    if (sitting) {
      if (ix || iy) { sitting = null; settle = 0.09; }
      else { vx = 0; vy = 0; moving = false; return; }
    }
    /* A fresh press is a fresh commitment; the key that killed a slide
       must not immediately re-commit to the same line. */
    if (!ix && !iy) slideDead = false;
    var wasMoving = moving;

    if (slideD) {
      /* Sliding: input does nothing until the ice runs out. */
      face = slideD; vx = 0; vy = 0; moving = true;
      var d = DIRV[slideD];
      var ci = Math.floor(px / TILE), cj = Math.floor((py - 1) / TILE);
      var ni = ci + d[0], nj = cj + d[1];
      /* Predict before moving: the slide dies when the cell ahead is not
         ice, so the stop lands exactly ON the last ice cell. */
      if (at(ci, cj) !== 'i' || at(ni, nj) !== 'i') {
        stopSlide(); checkTriggers(); checkPuzzle();
      } else {
        var bp = px, bq = py;
        var sp = sweep(px, py, d[0] * SPEED * dt, d[1] * SPEED * dt, d[0], d[1]);
        px = sp.x; py = sp.y;
        walked += Math.sqrt((px - bp) * (px - bp) + (py - bq) * (py - bq));
        /* The cell test above reads the feet row, the sweep reads the whole
           feet box: a pillar the box clips is solid to one and open to the
           other. No progress means the wall is here, so the slide ends. */
        if (px === bp && py === bq) stopSlide();
        checkTriggers(); checkPuzzle();
      }
      return;
    }

    if (lungeT > 0) {
      lungeT -= dt;
      var lx = px, ly = py, lp = sweep(px, py, lungeX * dt, lungeY * dt, Math.sign(lungeX), Math.sign(lungeY));
      px = lp.x; py = lp.y; moving = true;
      walked += Math.sqrt((px - lx) * (px - lx) + (py - ly) * (py - ly));
      checkTriggers();
      return;
    }
    var stop = strideV ? 3200 : FRICTION;   /* a dodge room answers like the fights: full speed at once, a dead stop */
    if (ix || iy) {
      var len = Math.sqrt(ix * ix + iy * iy);
      var top = cine && paceV ? paceV : strideV || SPEED * paceMul(), acc = cine && paceA ? paceA : strideV ? 2600 : ACCEL * paceMul();   /* scripted pace wins; else sprint/slow-walk verbs */
      /* accelerate along the input vector: a diagonal ramps at the same rate as a straight */
      var a = len > 1 ? acc * dt / len : acc * dt;
      vx = approach(vx, ix / len * top, a);
      vy = approach(vy, iy / len * top, a);
      face = Math.abs(ix) > Math.abs(iy) ? (ix > 0 ? 'right' : 'left') : (iy > 0 ? 'down' : 'up');
      if (!ix) vx = approach(vx, 0, stop * dt);
      if (!iy) vy = approach(vy, 0, stop * dt);
    } else {
      /* a cinematic's released stick is a hard stop, no coast */
      if (cine) { vx = 0; vy = 0; }
      else { vx = approach(vx, 0, stop * dt); vy = approach(vy, 0, stop * dt); }
    }
    moving = !!(ix || iy);
    if (moving) movedFor += dt;
    else { if (wasMoving && movedFor > 0.25) settle = 0.09; movedFor = 0; }
    if (!vx && !vy) return;

    var bx = px, by = py;
    var p = sweep(px, py, vx * dt, vy * dt, ix, iy);
    px = p.x; py = p.y;
    if (p.bx && !ix) vx = 0;
    if (p.by && !iy) vy = 0;
    if (p.bx && px === bx) vx = 0;
    if (p.by && py === by) vy = 0;
    walked += Math.sqrt((px - bx) * (px - bx) + (py - by) * (py - by));
    /* Ice catches you: the moment your feet are on it, you are committed
       to that line of travel. */
    var eci = Math.floor(px / TILE), ecj = Math.floor((py - 1) / TILE);
    /* A dead slide lifts once your feet leave the ice: without this the
       death state latched forever and chained slides could never start. */
    if (slideDead && !slideD && at(eci, ecj) !== 'i') slideDead = false;
    if (at(eci, ecj) === 'i' && !slideDead && moving) { slideD = face; vx = 0; vy = 0; }
    checkTriggers();
    /* solved() can become true on a WALK (b5: you stand on one plate
       while the block holds the other). */
    checkPuzzle();
  }

  function step(now) {
    if (!running) return;
    frameNow = now;
    requestAnimationFrame(step);
    var dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    /* A pause menu or settings panel stops the world, not just the stick:
       no timers, weather or scripted walk behind the panel. */
    var frozen = frozenNow();
    if (frozen) {
      if (!wasFrozen) { vx = 0; vy = 0; moving = false; acc = 0; }
      wasFrozen = true;
    } else {
      wasFrozen = false;
      acc += dt;
      var pf = NEU.perf && NEU.perf.running ? performance.now() : 0;
      var n = 0;
      while (acc >= STEP && n < 16) { update(STEP); acc -= STEP; n++; }
      /* keep one step of remainder so a slow frame does not rewind game time */
      if (n >= 16) acc = Math.min(acc, STEP);
      if (pf) NEU.perf.work(performance.now() - pf);
    }
    /* the pace cap (perf.js): on a 240 Hz panel an uncapped draw burns
       four redraws of one 60 Hz step and misses the vsync budget. */
    /* P2-8 photo: frozen frame stays presented; only a pan (photoDirty) redraws. last already advanced each frozen frame and acc was cleared on entry, so resume takes one frame of dt. */
    if (NEU.tphud && NEU.tphud.photoFrozen) {
      if (NEU.tphud.photoDirty) { NEU.tphud.photoDirty = false; draw(now); }
    } else if (NEU.gfx && NEU.kernel && NEU.kernel.current && NEU.kernel.current() && NEU.kernel.current() !== 'engine') {
      /* another scene owns the Pixi canvas: present('engine') would no-op */
    } else if (!NEU.perf || NEU.perf.paced(now)) { draw(now); }
  }

  /* ── draw ─────────────────────────────────────────────────────── */
  /* an area's own zone (home's dark study) cross-fades ambient, night, lamp warm, grade and weather over ~0.5 s */
  var ZONE_FADE = 0.5;
  var zoneFrom = null, zoneTo = null, zoneFade = 1, zoneFadeAt = 0;
  var skyOpts = { now: 0 };
  function startZoneFade(prevZ, nextZ) {
    if (!nextZ || prevZ === nextZ) return;
    if (reduced || !prevZ) { zoneFrom = null; zoneTo = nextZ; zoneFade = 1; zoneFadeAt = 0; return; }
    if (zoneFrom === nextZ && zoneFade < 1) {
      zoneFrom = zoneTo; zoneTo = nextZ; zoneFade = 1 - zoneFade; zoneFadeAt = frameNow;
      return;
    }
    if (zoneFrom && zoneFade < 1) zoneFrom = zoneFade < 0.5 ? zoneFrom : zoneTo;
    else zoneFrom = prevZ;
    zoneTo = nextZ; zoneFade = 0; zoneFadeAt = frameNow;
  }
  function resetZoneFade(z) {
    zoneFrom = null; zoneTo = z || null; zoneFade = 1; zoneFadeAt = 0;
  }
  function stepZoneFade(now) {
    if (!zoneFrom || zoneFade >= 1) { zoneFadeAt = now; return; }
    if (reduced) { zoneFrom = null; zoneFade = 1; zoneFadeAt = now; return; }
    if (frozenNow() || zoneFadeAt <= 0) { zoneFadeAt = now; return; }
    var dt = Math.min(0.1, Math.max(0, (now - zoneFadeAt) / 1000));
    zoneFadeAt = now;
    zoneFade += dt / ZONE_FADE;
    if (zoneFade >= 1) { zoneFade = 1; zoneFrom = null; }
  }
  function lightsFor(now, camSX, camSY, v, playerX?, playerY?) {
    var L = look(), K = kinds(), out = [];
    var z = L.zone(areaZone || room.tileset);
    var zPrev = (zoneFrom && zoneFade < 1 && !reduced) ? L.zone(zoneFrom) : null;
    var ze = zPrev ? (zoneFade * zoneFade * (3 - 2 * zoneFade)) : 1;
    var darkAmt = typeof room.dark === 'function' ? room.dark(API) : room.dark;
    var ambient = zPrev ? (zPrev.ambient + (z.ambient - zPrev.ambient) * ze) : z.ambient;
    var night = (zPrev && zPrev.night !== z.night && L.mix) ? L.mix(zPrev.night, z.night, ze) : z.night;
    var warm = (zPrev && zPrev.warm !== z.warm && L.mix) ? L.mix(zPrev.warm, z.warm, ze) : z.warm;
    var d = drawCtx(now);
    if (darkAmt > 0) {
      /* A dark room. The light follows the room's `light` hook (b6's
         carried torch), else the player carries a faint one of their
         own — v1 centred it on the SCREEN, so in a room narrower than
         the view you could not see yourself at all. */
      ambient = 0.03;
      var lt = room.light ? room.light(API) : null;
      if (lt) out.push({ x: lt.x, y: lt.y - 6, r: darkAmt * 0.7, col: warm, glow: 0.18, a: 1 });
      else if (!hideTransitionPlayer) out.push({ x: playerX, y: playerY - 6, r: 32, a: 0.85, player: true });
    } else if (ambient < 0.9 && !hideTransitionPlayer) {
      /* a little stronger than the props' pools: the player is one dark tile on dark floor */
      out.push({ x: playerX, y: playerY - 6, r: 40, a: L.litOn && L.litOn() ? 0.3 : 0.62, player: true });
    }
    /* entity lights */
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.dead || exitHidden(e)) continue;
      var k = K ? K.get(e) : null;
      if (e.t === 'exit') doorCtx(d, e);
      var li = k && k.light ? k.light(e, d) : null;
      d.room = room;                  /* doorCtx lent the exit the id; give the room back */
      if (!li) continue;
      var p = entAt(e);
      var r = li.r;
      if (p.x + r + 32 < camX || p.x - r - 32 > camX + v.w || p.y + r + 32 < camY || p.y - r - 32 > camY + v.h) continue;
      if (li.flicker && !reduced) r *= 1 + Math.sin(now / 70 + e.x * 3) * 0.05;
      out.push({ x: p.x + (li.dx || 0), y: p.y - 8 + (li.dy || 0), r: r, col: L.lampHue ? L.lampHue(li.col, warm) : li.col, glow: li.glow, a: li.a });
    }
    if (room.glow) room.glow(out);
    /* moonlight (ART-BIBLE §2): a lilac pool per 28x28 tiles, only where the 5x5 tiles round its centre are open ground, so pools
       stay apart (pitch > 2 x 96 px) and never sit on trees or walls. #B892FF is outside lampHue's 20..60, so it keeps its colour */
    var lit = !!(L.litOn && L.litOn());   /* js/render/light.ts brings its own moon and lights the path tiles itself */
    if (z.moon && !darkAmt && !lit) {
      var MP = 28 * TILE, mi0 = Math.floor((camSX - 96) / MP), mi1 = Math.floor((camSX + v.w + 96) / MP);
      var mj0 = Math.floor((camSY - 96) / MP), mj1 = Math.floor((camSY + v.h + 96) / MP);
      for (var mj = mj0; mj <= mj1; mj++) for (var mi = mi0; mi <= mi1; mi++) {
        var mcx = (mi + 0.5) * MP, mcy = (mj + 0.5) * MP, mtx = Math.floor(mcx / TILE), mty = Math.floor(mcy / TILE), mopen = true;
        for (var my = -2; my <= 2 && mopen; my++) for (var mx = -2; mx <= 2; mx++) if (solidAt(mtx + mx, mty + my)) { mopen = false; break; }
        if (mopen) out.push({ x: mcx, y: mcy, r: 96, col: '#B892FF', glow: 0.10, a: 0.35 });
      }
    }
    /* the lit path lights itself in the dark zones — "lit ground is
       walkable" is the woods' whole tutorial */
    if (ambient < 0.8 && !darkAmt && !lit) {
      var x0 = Math.max(0, Math.floor(camSX / TILE)), y0 = Math.max(0, Math.floor(camSY / TILE));
      var x1 = Math.min(room.w - 1, Math.ceil((camSX + v.w) / TILE)), y1 = Math.min(room.h - 1, Math.ceil((camSY + v.h) / TILE));
      for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++)
        if (at(cx, cy) === ',') out.push({ x: (cx + 0.5) * TILE, y: (cy + 0.5) * TILE, r: 20, a: 0.55 });
    }
    return { ambient: ambient, night: night, list: out, dark: darkAmt > 0 };
  }

  function drawCtx(now) {
    return { S: S, sx: 0, sy: 0, now: now, api: API, room: room, entHere: entHere };
  }

  /* Floors that paint every pixel of the room opaque (the look modules'
     room paints). They are drawn right after the baked layer and the
     animated tiles and hide both, so neither is drawn under them. */
  var OPAQUE_FLOOR = { woodsfloor: 1, castlefloor: 1, scalfloor: 1, cityfloor: 1, prizefloor: 1, homefloor: 1, wexfloor: 1, yardfloor: 1, stfloor: 1 };
  function floorHidesLayer(K) {
    if (!K) return false;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      if (e.dead || !OPAQUE_FLOOR[e.t]) continue;
      var k = K.get(e);
      if (k && k.floor && k.draw) return true;
    }
    return false;
  }

  /* Pixi frame: paints into gfx.root('engine') and presents once at the end. */
  function draw(now) {
    var w = frameW || innerWidth, h = frameH || innerHeight;
    if (!pixiOn()) {
      /* Running without Pixi/WebGL: one honest line, not a black screen. */
      if (running && ctx) {
        ctx.fillStyle = '#050507'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#E8E0C8'; ctx.font = '16px "Pixelify Sans"'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('graphics failed' + (room ? ': ' + room.id : ''), 12, 24);
      }
      return;
    }
    var pixi = NEU.gfx.pixi, proot = NEU.gfx.root('engine');
    var PO = { prefix: 'engine/', width: w, height: h };
    function PC(into?) { return NEU.engineLook.pixiContext(into || proot, PO); }
    if (!proot.__neuFrameRoot) proot.__neuFrameRoot = true;
    if (NEU.engineLook.resetPixiPool) NEU.engineLook.resetPixiPool(proot);
    else destroyRootChildren(proot);
    var bg = PC(); bg.fillStyle = '#050507'; bg.fillRect(0, 0, w, h);
    if (!room) { NEU.gfx.present('engine', cv); return; }
    var trans = transitionPlayer && NEU.engineTrans && NEU.engineTrans.active ? NEU.engineTrans.motion(w, h, S) : null;
    if (trans) {
      var tl = look(), tr = NEU.engineTrans.active, tp = transitionPlayer;
      NEU.engineTrans.drawPixi(proot, w, h, S);
      if (tl && tp) {
        var pt = 1 - Math.pow(1 - tr.t, 3);
        var tx = Math.round((tp.x + (tp.toX - tp.x) * pt) / S) * S;
        var ty = Math.round((tp.y + (tp.toY - tp.y) * pt) / S) * S + (tp.bob || 0);
        var twalk = walked + (Math.abs(tx - tp.x) + Math.abs(ty - tp.y)) / S;
        /* the snapshots under it are already graded; the player is not, so it takes the same grade (no pop at the swap) */
        var tpg = NEU.engineLook.acquirePixi(proot, 'Container');
        /* a lit frame has no grade to copy: tint the player by the zone's air instead */
        if (tl.litOn && tl.litOn()) { var ta = (tl.LIT[areaZone || room.tileset] || { amb: [0.4, 0.4, 0.5] }).amb, tm = 215 / Math.max(ta[0], ta[1], ta[2]); tpg.tint = (Math.round(ta[0] * tm) << 16) | (Math.round(ta[1] * tm) << 8) | Math.round(ta[2] * tm); }
        else NEU.engineLook.grade(tpg, areaZone || room.tileset);
        tl.drawPlayerPixi(tpg, tx, ty, face, twalk, true, S, now);
      }
      NEU.gfx.present('engine', cv);
      return;
    }
    var L = look(), K = kinds();
    /* Pixi shake: juice.begin() moves a throwaway shim; its matrix becomes the world container's */
    /* the night around the world: sky zones (home) draw it into the background, under the graded art and the light */
    var skyZ = !!(L && L.zone(room.tileset).sky), skyC = skyZ ? NEU.engineLook.acquirePixi(proot, 'Container') : null;
    var jp = PC(), wd = NEU.engineLook.acquirePixi(proot, 'Container');
    /* the art layer takes the zone grade; weather, light and the prompt sit above it in wd, ungraded */
    var art = NEU.engineLook.acquirePixi(wd, 'Container');
    stepZoneFade(now);
    NEU.engineLook.grade(art, areaZone || room.tileset, zoneFrom, zoneFade);
    var shook = NEU.juice ? NEU.juice.begin(jp, w, h) : false;
    if (shook) { var jm = jp.getTransform(); wd.setFromMatrix(new pixi.Matrix(jm.a, jm.b, jm.c, jm.d, jm.e, jm.f)); }
    var v = view();
    /* Pixel-snap the camera once; every world→screen conversion below
       rounds against the same origin, so sprites never shimmer against
       the floor. */
    var alpha = reduced || hideTransitionPlayer ? 1 : acc / STEP;
    var drawPX = prevPX + (px - prevPX) * alpha, drawPY = prevPY + (py - prevPY) * alpha;
    var drawCX = cat ? prevCX + (cat.x - prevCX) * alpha : 0, drawCY = cat ? prevCY + (cat.y - prevCY) * alpha : 0;
    var drawCamX = prevCamX + (camX - prevCamX) * alpha, drawCamY = prevCamY + (camY - prevCamY) * alpha;
    var ox = Math.round((drawCamX + kickX) * S), oy = Math.round((drawCamY + kickY) * S);
    var camSX = ox / S, camSY = oy / S;
    function sx(wx) { return Math.round(wx * S) - ox; }
    function sy(wy) { return Math.round(wy * S) - oy; }

    var layer = chunked ? null : layers[room.id];
    var worldW = chunked ? room.w * TILE : (layer ? layer.width : (room.grid[0] || '').length * TILE);
    var worldH = chunked ? room.h * TILE : (layer ? layer.height : room.grid.length * TILE);
    if (skyZ) { skyOpts.now = now; L.sky(skyC, w, h, ox, oy, room.tileset, skyOpts); }
    else if (!L || !L.surroundPixi || !L.surroundPixi(art, room.tileset, -ox, -oy, worldW * S, worldH * S, w, h, S)) {
      var sg = PC(art); sg.fillStyle = '#050507'; sg.fillRect(0, 0, w, h);
    }
    /* PERF: an opaque floor pass paints over the whole room, so the static
       tiles beneath it are never seen. The same skip applies to chunks. */
    if (chunked && L) {
      if (!floorHidesLayer(K)) {
        drawChunkLayer(camSX, camSY, ox, oy, S, v, art);
        L.drawAnimatedPixi(art, room, tilesets[room.tileset], room.tileset, camSX, camSY, S, now, v);
      }
    } else if (layer && L) {
      if (!floorHidesLayer(K)) {
        var lsp = NEU.engineLook.acquirePixi(art, 'Sprite');
        lsp.texture = roomTex('layer/' + room.id, layer);
        lsp.position.set(-ox, -oy); lsp.width = layer.width * S; lsp.height = layer.height * S;
        L.drawAnimatedPixi(art, room, tilesets[room.tileset], room.tileset, camSX, camSY, S, now, v);
      }
    } else if (!floorHidesLayer(K)) drawFlat(camSX, camSY, v, PC(art));

    var d = drawCtx(now), i, e, k;
    renderEnts.length = 0;
    /* Woods sprite anchors stay within 64x112 px; full-room FX skip anchor culling. */
    var marginX = room.id === 'a_woods' ? 64 : 128, marginY = room.id === 'a_woods' ? 112 : 128;
    for (i = 0; i < ents.length; i++) {
      e = ents[i];
      if (e.dead || rankHidden(e)) continue;
      k = K && K.get(e);
      var ex = (e.x + 0.5) * TILE, ey = (e.y + 1) * TILE;
      var reachX = k && k.reach ? Math.max(marginX, k.reach(e)) : marginX;
      if ((k && k.floor) || OPAQUE_FLOOR[e.t] || e.roomSpan ||
          (ex + reachX >= camSX && ex - reachX <= camSX + v.w && ey + marginY >= camSY && ey - marginY <= camSY + v.h))
        renderEnts.push(e);
    }
    /* floor decals first and unsorted — sorting a plate by foot Y makes
       a block vanish underneath its own plate */
    for (i = 0; i < renderEnts.length; i++) {
      e = renderEnts[i];
      if (e.dead) continue;
      k = K ? K.get(e) : null;
      if (!k || !k.floor || !k.draw) continue;
      var pf = entAt(e); d.sx = sx(pf.x); d.sy = sy(pf.y);
      K.drawPixi(art, e, d, PO);
    }
    /* Doors in a south / east / west wall (side 'n' | 'e' | 'w') are wall
       furniture the player stands IN FRONT of: sorted by their bottom edge
       they covered the player at the arrival spawn. Draw them as decals;
       only north-wall doors (side 's') take part in the foot-Y sort. */
    for (i = 0; i < renderEnts.length; i++) {
      e = renderEnts[i];
      if (e.dead || e.t !== 'exit' || exitHidden(e) || exitSide(e) === 's') continue;
      k = K ? K.get(e) : null;
      if (!k || !k.draw) continue;
      var pw = entAt(e); d.sx = sx(pw.x); d.sy = sy(pw.y);
      doorCtx(d, e); K.drawPixi(art, e, d, PO); d.room = room;
    }
    /* everything that stands, sorted by foot Y */
    var drawn = [];
    for (i = 0; i < renderEnts.length; i++) {
      e = renderEnts[i];
      if (e.dead || rankHidden(e) || e.t === 'trigger' || exitHidden(e)) continue;
      if (e.t === 'exit' && exitSide(e) !== 's') continue;   /* drawn in the pre-pass above */
      k = K ? K.get(e) : null;
      if (k && (k.floor || k.hidden)) continue;
      drawn.push({ e: e, k: k, y: (e.y + 1) * TILE });
    }
    drawn.push({ e: null, y: py, player: true });
    if (cat && catActive()) drawn.push({ e: null, y: cat.y, cat: true });
    drawn.sort(function (a, b) { return a.y - b.y; });
    /* shadows under all of it, then the things themselves */
    if (L) {
      for (i = 0; i < drawn.length; i++) {
        var it = drawn[i];
        if (!it.e) {
          if (!hideTransitionPlayer) L.shadowPixi(art, sx(it.player ? drawPX : drawCX), sy(it.player ? drawPY : drawCY), it.player ? 9 : 7, S, it.player ? 0.42 : 0.32);
          continue;
        }
        var ww = it.k && it.k.width ? it.k.width(it.e, S) : 9;
        if (ww > 0) { var pe = entAt(it.e); L.shadowPixi(art, sx(pe.x), sy(pe.y), Math.min(14, ww * 0.8), S, 0.32); }
      }
    }
    for (i = 0; i < drawn.length; i++) {
      var dr = drawn[i];
      if (!dr.e) {
        if (L && !hideTransitionPlayer && dr.player) {
          var pextra = { settle: settle > 0, act: playerAct && playerAct.name, actP: playerAct ? 1 - playerAct.t / playerAct.max : 0, sit: sitting };
          /* room.pose: a room may draw the body its own way (dunes: the lean into a slide) */
          if (!(room.pose && room.pose(art, sx(drawPX), sy(drawPY), face, S, now, pextra)))
            L.drawPlayerPixi(art, sx(drawPX), sy(drawPY) - (sitting ? 11 * S : 0), face, walked, moving, S, now, pextra);
        } else if (L && !hideTransitionPlayer && dr.cat && cat && L.drawCatPixi) {
          L.drawCatPixi(art, sx(drawCX), sy(drawCY), cat.face, cat.walked, cat.moving, S, now);
        }
        continue;
      }
      var pp = entAt(dr.e); d.sx = sx(pp.x); d.sy = sy(pp.y);
      if (dr.e.t === 'exit') doorCtx(d, dr.e);
      if (dr.k && dr.k.draw) { K.drawPixi(art, dr.e, d, PO); d.room = room; }
      else { var fb = PC(art); fb.fillStyle = dr.e.colour || '#B892FF'; fb.fillRect(d.sx - 3 * S, d.sy - 6 * S, 6 * S, 6 * S); }
    }
    /* speech bubbles (e.hint) go over everything: a counter drawn after
       its shopkeeper must not hide the sign that he has something to say */
    for (i = 0; K && i < renderEnts.length; i++) {
      e = renderEnts[i];
      if (!e.hint || e.dead) continue;
      var ph = entAt(e); d.sx = sx(ph.x); d.sy = sy(ph.y);
      K.hintPixi(art, e, d);
    }

    if (L) {
      var lt = lightsFor(now, camSX, camSY, v, drawPX, drawPY);
      if (L.litOn && L.litOn()) {
        /* rain, dust and leaves hang in the lamplight, so they go under the light, not over it */
        L.weatherDrawPixi(art, camSX, camSY, S, w, h);
        var figs = [], k1 = proot.scale.x || 1, jx = shook ? wd.x : 0, jy = shook ? wd.y : 0;
        if (!hideTransitionPlayer) figs.push({ x: drawPX, y: drawPY, w: 5, h: 22 });
        if (cat && catActive()) figs.push({ x: drawCX, y: drawCY, w: 5, h: 9 });
        for (i = 0; i < drawn.length && figs.length < 8; i++) {
          var fe = drawn[i];
          if (!fe.e || fe.e.t === 'exit' || !fe.k || !fe.k.width) continue;
          var fw = fe.k.width(fe.e, S);
          if (fw > 0) { var fp = entAt(fe.e); figs.push({ x: fp.x, y: fp.y, w: Math.min(12, fw * 0.6), h: 18 }); }
        }
        L.drawLit(art, { zone: areaZone || room.tileset, from: zoneFrom, fade: zoneFade, room: room, solid: tilesets[room.tileset] ? tilesets[room.tileset].solid : '#', occlude: tilesets[room.tileset] && tilesets[room.tileset].occlude,
          lights: lt.list, figures: figs, dark: lt.dark, w: w * k1, h: h * k1, lw: w, lh: h, S: S * k1, ox: (ox - jx) * k1, oy: (oy - jy) * k1, now: now });
      } else {
        L.weatherDrawPixi(wd, camSX, camSY, S, w, h);
        L.drawLightPixi(wd, w, h, lt.ambient, lt.night, lt.list, camSX, camSY, S);
      }
    }

    if (room.over) room.over(wd, { S: S, x: sx(0), y: sy(0), w: w, h: h, px: drawPX, py: drawPY });   /* a dodge room's bullets: their own light */

    /* the interact prompt, above the light so it is always readable */
    var n = (!busy && !(NEU.tboxOpen && NEU.tboxOpen())) ? nearest(promptable) : null;
    if (n !== promptFor) { promptFor = n; promptT = 0; }
    if (n && L) {
      promptT += 1 / 60;
      var pn = entAt(n);
      var a = reduced ? 1 : Math.min(1, promptT / 0.12);
      var pg = NEU.engineLook.acquirePixi(wd, 'Container'); pg.alpha = a;
      L.drawPromptPixi(pg, sx(pn.x), sy(pn.y - (sitting ? 30 : 18) - (room.promptLift || 0)), S, clock);   /* seated: clear of the head */
    }

    /* jp still carries the shake matrix, so particles shake with the world; the flash does not.
       Under gfx.top the flash needs the dpr the root normally supplies. */
    if (NEU.juice) {
      NEU.juice.drawParts(jp, 1 / 60);
      NEU.juice.end(jp, shook);
      var op = PC(), tf = ctx.getTransform();
      if (pixiMounted()) op.scale(tf.a, tf.d);
      if (room.overlay) room.overlay(op, w, h);   /* a room's own screen-space picture, under the flash */
      NEU.juice.overlay(op, w, h);
    }
    if (fade > 0) {
      if (L && !reduced) L.drawIrisPixi(proot, w, h, sx(drawPX), sy(drawPY - 8), fade);
      else { var fg = PC(); fg.fillStyle = 'rgba(5,5,7,' + fade.toFixed(3) + ')'; fg.fillRect(0, 0, w, h); }
    }
    NEU.gfx.present('engine', cv);
  }

  /* No look kit loaded: v1's flat palette, so the engine is never blind. */
  function drawFlat(camSX, camSY, v, g) {
    var ts = tilesets[room.tileset] || { colours: {}, solid: '#' };
    var cx0 = Math.max(0, Math.floor(camSX / TILE)), cy0 = Math.max(0, Math.floor(camSY / TILE));
    var cx1 = Math.min(room.w - 1, Math.ceil((camSX + v.w) / TILE)), cy1 = Math.min(room.h - 1, Math.ceil((camSY + v.h) / TILE));
    for (var cy = cy0; cy <= cy1; cy++) for (var cx = cx0; cx <= cx1; cx++) {
      var ch = at(cx, cy);
      g.fillStyle = (ts.colours && ts.colours[ch]) || (ts.solid.indexOf(ch) >= 0 ? '#1a1a24' : '#0d0d12');
      g.fillRect(Math.round((cx * TILE - camSX) * S), Math.round((cy * TILE - camSY) * S), TILE * S, TILE * S);
    }
  }

  /* ── input ────────────────────────────────────────────────────── */
  function keyName(e) {
    var k = e.key;
    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') return 'left';
    if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
    if (k === 'ArrowUp'    || k === 'w' || k === 'W') return 'up';
    if (k === 'ArrowDown'  || k === 's' || k === 'S') return 'down';
    return null;
  }
  /* Page dialogue skip (Acts I–III and the rest of the page). A line still
     typing completes; the next press advances. Z, Enter and X all do the
     same thing, through NEU.talk.ff. Act IV keeps its own keys below. */
  addEventListener('keydown', function (e) {
    if (running || NEU.activeMinigame || !NEU.talk || !NEU.talk.ff) return;
    if (!NEU.tboxOpen || !NEU.tboxOpen()) return;
    var t: any = document.activeElement;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (e.key === 'z' || e.key === 'Z' || e.key === 'Enter' || e.key === 'x' || e.key === 'X') {
      e.preventDefault();
      if (e.key === 'x' || e.key === 'X') NEU.talk.holdStart ? NEU.talk.holdStart() : NEU.talk.ff();
      else NEU.talk.ff();
    }
  });
  addEventListener('keydown', function (e) {
    if (!running) return;
    /* typing in a field (the menu's save import box) is not walking */
    var tgt: any = e.target;
    if (tgt && (/^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName) || tgt.isContentEditable)) return;
    /* A minigame owns the page while it is open. */
    if (NEU.activeMinigame) return;
    /* so do the pause menu, settings and the bag: return before any preventDefault,
       or Space/Enter on their focused buttons and toggles would do nothing */
    if (frozenNow() || (NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen())) return;
    /* A cinematic owns the stick: real keys do nothing until api.cine(false). */
    if (cine) { var heldKey = keyName(e); if (physical && heldKey) physical.heldKeys[heldKey] = true; e.preventDefault(); return; }
    if (e.key === 'Escape') {
      e.preventDefault();
      /* ESC never leaves the console — leaving is the quit button's job.
         It only closes whatever is currently open (a dialogue box, a shop
         board, a minigame), so a stray press cannot drop you out of the
         room mid-puzzle. */
      if (NEU.tboxOpen && NEU.tboxOpen()) { if (NEU.talk && NEU.talk.close) NEU.talk.close(); return; }
      if (NEU.activeMinigame === 'shop' && NEU.shop && NEU.shop.close) { NEU.shop.close(); return; }
      if (NEU.activeMinigame === 'quiz' && NEU.quiz && NEU.quiz.close) { NEU.quiz.close(); return; }
      if (NEU.activeMinigame === 'craft' && NEU.craft && NEU.craft.close) { NEU.craft.close(); return; }
      if (NEU.activeMinigame === 'rhythm' && NEU.rhythm && NEU.rhythm.close) { NEU.rhythm.close(); return; }
      if (NEU.activeMinigame === 'dark' && NEU.dark && NEU.dark.close) { NEU.dark.close(); return; }
      if (NEU.activeMinigame === 'bullet' && NEU.bullet && NEU.bullet.close) { NEU.bullet.close(); return; }
      if (NEU.activeMinigame === 'deck' && NEU.deck && NEU.deck.close) { NEU.deck.close(); return; }
      var ce = document.getElementById('confirmExit');
      if (ce) { ce.remove(); return; }
      return;
    }
    if (e.key === 'x' || e.key === 'X') {
      /* X hold timing lives with the shared dialogue box. */
      if (NEU.tboxOpen && NEU.tboxOpen() && NEU.talk) {
        e.preventDefault();
        if (NEU.talk.holdStart) NEU.talk.holdStart(); else if (NEU.talk.ff) NEU.talk.ff();
      }
      return;
    }
    /* z, the routed interact key (e) and the fixed confirm keys all
       interact: a player who read "press e" must not be lied to. */
    if (e.key === 'z' || e.key === 'Z' || e.key === 'e' || e.key === 'E' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;                       // a held key is one press
      /* Z reveals the current line before it advances dialogue. */
      if (NEU.tboxOpen && NEU.tboxOpen()) { if (NEU.talk && NEU.talk.ff) NEU.talk.ff(); return; }
      if (busy || modal()) return;   /* nothing fires behind the pause menu, settings or the bag */
      /* A block you are FACING is what you meant: push it before an npc
         within reach steals the press (prompt and action then agree). */
      var fd = DIRV[face];
      var fb = fd && entHere(Math.floor(px / TILE) + fd[0], Math.floor((py - 1) / TILE) + fd[1], 'block');
      if (fb && fb.push) { tryPush(); return; }
      /* Sit first when standing at a seat's front cell: city benches and
         the home bed (flagged seat) seat the player via api.sit. */
      if (sitting) { API.sit(sitting.ent); return; }
      var seat = nearest(function (e) { return !e.run && (e.seat || (e.t === 'cityprop' && e.v === 'bench')); });
      if (seat) {
        var pcx = Math.floor(px / TILE), pcy = Math.floor((py - 1) / TILE);
        if (pcx === seat.x && pcy === seat.y + 1) { API.sit(seat); return; }
      }
      /* Interact first, push second. A block you are standing next to
         is almost never what you meant when there is an npc in reach. */
      var n = nearest(interactive);
      if (n) fire(n); else tryPush();
      return;
    }
    if (e.key === 'Shift') sprintHeld = true;
    if (e.key === 'v' || e.key === 'V') { e.preventDefault(); if (!e.repeat && NEU.save && NEU.save.flag) NEU.save.flag('opt_slowWalk', slowWalkOn() ? 0 : 1); return; }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      if (frozenNow() || (NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen())) return;
      /* Busy watchdog: R queues behind the cutscene and fires the moment
         control returns; a busy that outlasts ~3 s is wedged, so R forces
         it clear and resets instead of being silently eaten. */
      if (busy) {
        if (busySince && performance.now() - busySince > 3000) { API.busy(false); resetPuzzle(); }
        else resetQueued = true;
        return;
      }
      if (room.reset && !modal()) room.reset();   /* a room with its own, smaller R */
      else resetPuzzle();
      return;
    }   /* R still works over a line */
    if (e.key === 'u' || e.key === 'U') { e.preventDefault(); if (!e.repeat && !busy && !frozenNow() && !(NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen())) undoPush(); return; }
    var kn = keyName(e); if (kn) { if (!keys[kn]) keyAt[kn] = ++keySeq; keys[kn] = true; e.preventDefault(); }
  });
  /* Always clear on release: a key released while a minigame had the page
     must not stay held when it closes. */
  addEventListener('keyup', function (e) {
    if (!running) return;
    var kn = keyName(e);
    if (e.key === 'Shift') sprintHeld = false;
    if (physical && kn) { delete physical.heldKeys[kn]; e.preventDefault(); return; }
    if (kn) keys[kn] = false;
  });
  /* Alt-tab away with a key held and the keyup never arrives. */
  addEventListener('blur', function () { blurFrozen = true; sprintHeld = false; engLogT('pause.frozen', 'frozen blur=true room=' + (room && room.id)); keys = {}; if (physical) physical.heldKeys = {}; });
  addEventListener('focus', function () { blurFrozen = false; engLogT('pause.frozen', 'resumed via focus room=' + (room && room.id)); });
  addEventListener('keydown', function () { blurFrozen = false; });   /* input proves the player is back, focus event or not */
  document.addEventListener('visibilitychange', function () {
    blurFrozen = !!document.hidden;
    engLogT('pause.frozen', (blurFrozen ? 'frozen' : 'resumed') + ' via visibility hidden=' + !!document.hidden + ' room=' + (room && room.id));
    if (document.hidden) { keys = {}; if (physical) physical.heldKeys = {}; }
  });

  /* ── talking ──────────────────────────────────────────────────── */
  /* any kind's lines may be a function of (save, quest), as npcs' are (b6's plaque sign) */
  function say(lines, who, cue?) {
    if (typeof lines === 'function') lines = lines(NEU.save, NEU.quest);
    if (NEU.talk) NEU.talk(lines, who, cue);
  }
  function flag(k, v) { return NEU.save ? NEU.save.flag(k, v) : null; }

  /* ── open / close ─────────────────────────────────────────────── */
  /* opts.iris: seconds for the iris to open on arrival (default 0.22). */
  function enter(id, spawn, opts?) {
    if (!resolve(id, spawn)) { engLog('lost_room', 'enter ' + id + ' spawn=' + spawn + ' unresolved'); return false; }
    if (physicalExit) delete physicalExit.__transitionNear;
    fpDrop();
    if ((transitionPlayer || physical) && NEU.engineTrans) NEU.engineTrans.cut();
    physical = null; physicalExit = null; transitionPlayer = null; transitionStarting = false; cine = false;
    transitionCategory = null;
    if (NEU.kernel) NEU.kernel.push('engine');
    if (NEU.settings && NEU.settings.warnFlash) NEU.settings.warnFlash();
    wrap.hidden = false;
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    layout();
    /* opts.split (or entry:'hidden') plays the Deltarune two-half wipe on
       hidden-game entry. Reduced motion skips it for a plain cut. */
    var wantSplit = !!(opts && (opts.split || opts.entry === 'hidden')) && !reduced &&
      NEU.engineTrans && NEU.engineTrans.get('split');
    if (!wantSplit) {
      land(id, spawn);
      /* Reduced motion hard-cuts by default; an explicit opts.iris (the
         recall potion's reduced cinematic) still plays. */
      if (reduced && !(opts && opts.iris > 0)) { fade = 0; fadeDir = 0; fadeThen = null; fadeSpan = IRIS; }
      else {
        fade = 1; fadeDir = -1; fadeThen = null;
        fadeSpan = opts && opts.iris > 0 ? opts.iris : IRIS;
      }
    } else {
      var fromX = Math.round(px * S) - Math.round((camX + kickX) * S);
      var fromY = Math.round(py * S) - Math.round((camY + kickY) * S);
      if (!transitionCanvas) transitionCanvas = document.createElement('canvas');
      if (!transitionNewCanvas) transitionNewCanvas = document.createElement('canvas');
      hideTransitionPlayer = true; draw(frameNow); hideTransitionPlayer = false;
      snapshotInto(transitionCanvas);
      land(id, spawn);
      hideTransitionPlayer = true; draw(frameNow); hideTransitionPlayer = false;
      snapshotInto(transitionNewCanvas);
      transitionCategory = 'SUPERNATURAL';
      if (NEU.engineTrans.start('split', transitionCanvas, 'right', false, transitionNewCanvas)) {
        transitionPlayer = { x: fromX, y: fromY,
          toX: Math.round(px * S) - Math.round((camX + kickX) * S),
          toY: Math.round(py * S) - Math.round((camY + kickY) * S) };
      }
      fade = 0; fadeDir = 0; fadeThen = null; fadeSpan = IRIS;
    }
    keys = {}; busy = false; acc = 0;
    /* rhythm and craft re-enter while the room still runs — a second
       loop here would tick everything at double speed. */
    if (!running) {
      running = true; last = performance.now();
      requestAnimationFrame(step);
    }
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.transition('room');
    return true;
  }

  /* ESC confirmation dialog — every minigame's "leave?" */
  function confirmExit(minigameName, onConfirm, note) {
    if (document.getElementById('confirmExit')) return;
    var before: any = document.activeElement;
    if (NEU.juice) NEU.juice.pause(true);
    var overlay = document.createElement('div');
    overlay.id = 'confirmExit';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Leave ' + minigameName + '?');
    overlay.tabIndex = -1;
    /* drawn by the DR panel kit (css/game.css .dr-ask) */
    overlay.className = 'dr-ask';
    overlay.innerHTML = '<div class="dr-ask__box console-panel">' +
      '<p class="dr-ask__h">Leave ' + minigameName + '?</p>' +
      '<p class="dr-ask__keys">Z = select, X = back</p>' +
      '<div class="dr-ask__opts">' +
        confirmOpt('yes') + confirmOpt('no') +
      '</div>' +
      '<div class="dr-ask__note">' + (note || 'This run won\'t count. Your save is kept.') + '</div></div>';
    document.body.appendChild(overlay);
    /* Focus moves INTO the prompt (C11) — onto the dialog itself, not a
       button. The highlight is the only selection: `sel` drives both the
       soul and what Z activates, so the two cannot disagree. Default NO. */
    var sel = 'no';
    function confirmOpt(a) {
      return '<button type="button" class="dr-ask__opt" data-ans="' + a + '">' +
        '<span class="dr-ask__soul" data-soul="' + a + '" aria-hidden="true" hidden></span>' + a + '</button>';
    }
    function paint() {
      var bs = overlay.querySelectorAll('button[data-ans]');
      for (var j = 0; j < bs.length; j++) {
        var a = bs[j].getAttribute('data-ans'), on = a === sel;
        bs[j].setAttribute('aria-pressed', on ? 'true' : 'false');
        var soul: any = bs[j].querySelector('[data-soul]');
        if (soul) soul.hidden = !on;
      }
    }
    paint();
    try { overlay.focus(); } catch (x) {}
    var done = false;
    function cleanup() {
      if (done) return;
      done = true;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      removeEventListener('keydown', onKey, true);
      if (NEU.juice) NEU.juice.pause(false);
      if (before && before.focus && document.contains(before)) { try { before.focus(); } catch (x) {} }
    }
    /* Listen on window, capture phase, and stopImmediatePropagation:
       the minigames listen on window too. */
    function onKey(e) {
      e.stopImmediatePropagation();
      var k = e.key;
      /* Held Escape repeats: swallow them, or the prompt closes and the
         minigame's ESC reopens it on the next repeat. */
      if (k === 'Escape' && e.repeat) { e.preventDefault(); return; }
      if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); sel = 'yes'; paint(); return; }
      if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); sel = 'no'; paint(); return; }
      if (k === 'Tab') { e.preventDefault(); return; }  /* arrows/Z choose; Tab is objectives-only and suppressed here */
      if (k === 'Escape' || k === 'x' || k === 'X') { e.preventDefault(); cleanup(); return; }
      if (k === 'z' || k === 'Z' || k === 'Enter') {
        e.preventDefault();
        if (e.repeat) return;
        if (sel === 'no') { cleanup(); return; }
        cleanup(); onConfirm();
      }
    }
    addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', function (e: any) {
      var el = e.target && e.target.closest ? e.target.closest('[data-ans]') : null;
      var ans = el && el.getAttribute('data-ans');
      if (ans === 'yes') { cleanup(); onConfirm(); }
      else if (ans === 'no') { cleanup(); }
    });
  }

  /* Soul-choice text menu: a prompt line and text options with the
     soul on the selected one. Arrows/Tab move, Z picks, X/Esc backs
     out (onPick(-1)). Nothing fires until Z (or a click) picks. */
  function choice(opts, onPick) {
    if (document.getElementById('soulChoice')) return;
    var options = (opts && opts.options) || [];
    if (!options.length) return;
    var before: any = document.activeElement;
    if (NEU.juice) NEU.juice.pause(true);
    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    var overlay = document.createElement('div');
    overlay.id = 'soulChoice';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', (opts && opts.prompt) || 'choose');
    overlay.tabIndex = -1;
    overlay.className = 'dr-ask soul-choice';
    var btns = '';
    for (var i = 0; i < options.length; i++)
      btns += '<button type="button" class="dr-ask__opt soul-choice__opt" data-idx="' + i + '">' +
        '<span class="dr-ask__soul" data-soul="' + i + '" aria-hidden="true" hidden></span>* ' + esc(options[i]) + '</button>';
    overlay.innerHTML = '<div class="dr-ask__box soul-choice__box">' +
      (opts && opts.prompt ? '<p class="soul-choice__prompt">' + esc(opts.prompt) + '</p>' : '') +
      '<div class="dr-ask__opts soul-choice__opts">' + btns + '</div>' +
      '<p class="dr-ask__keys">\u2191\u2193 choose \u00b7 Z select \u00b7 X back</p></div>';
    document.body.appendChild(overlay);
    var sel = Math.max(0, Math.min(options.length - 1, (opts && opts.sel) || 0));
    function paint() {
      var bs = overlay.querySelectorAll('button[data-idx]');
      for (var j = 0; j < bs.length; j++) {
        var on = +bs[j].getAttribute('data-idx') === sel;
        bs[j].setAttribute('aria-pressed', on ? 'true' : 'false');
        var soul: any = bs[j].querySelector('[data-soul]');
        if (soul) soul.hidden = !on;
      }
    }
    paint();
    try { overlay.focus(); } catch (x) {}
    var done = false;
    function cleanup() {
      if (done) return;
      done = true;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      removeEventListener('keydown', onKey, true);
      if (NEU.juice) NEU.juice.pause(false);
      if (before && before.focus && document.contains(before)) { try { before.focus(); } catch (x) {} }
    }
    function pick(i) { cleanup(); if (onPick) onPick(i); }
    function onKey(e) {
      e.stopImmediatePropagation();
      var k = e.key;
      if (k === 'Escape' && e.repeat) { e.preventDefault(); return; }
      if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); sel = (sel + options.length - 1) % options.length; paint(); return; }
      if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % options.length; paint(); return; }
      if (k === 'Tab') { e.preventDefault(); sel = (sel + 1) % options.length; paint(); return; }
      if (k === 'Escape' || k === 'x' || k === 'X') { e.preventDefault(); pick(-1); return; }
      if (k === 'z' || k === 'Z' || k === 'Enter') {
        e.preventDefault();
        if (e.repeat) return;
        pick(sel);
      }
    }
    addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', function (e: any) {
      var el = e.target && e.target.closest ? e.target.closest('[data-idx]') : null;
      if (el) pick(+el.getAttribute('data-idx'));
    });
  }

  function leave() {
    running = false;
    if (physicalExit) delete physicalExit.__transitionNear;
    fpDrop();
    if ((transitionPlayer || physical) && NEU.engineTrans) NEU.engineTrans.cut();
    physical = null; physicalExit = null; transitionPlayer = null; transitionStarting = false; cine = false; fadeDir = 0; fadeThen = null; busy = false;
    transitionCategory = null;
    camReset();
    if (NEU.kernel && NEU.kernel.current() === 'engine') NEU.kernel.pop();
    if (NEU.gfx) NEU.gfx.release('engine');
    clearLater();
    wrap.hidden = true;
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
    if (NEU.hush) NEU.hush();
    if (NEU.save) { NEU.save.capture(); NEU.save.flush(); }
  }

  /* Back into the room leave() stopped (craft hands the player back here).
     enter() would re-run the room's onEnter, which wakes you; this does not.
     false when there is no room or it already runs. */
  function resume() {
    if (running || !room) return false;
    if (NEU.kernel) NEU.kernel.push('engine');
    wrap.hidden = false;
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    keys = {}; busy = false; acc = 0; sitting = null;
    running = true; last = performance.now();
    requestAnimationFrame(step);
    return true;
  }

  var API: any = {
    cam: {
      to: function (x, y, ms) { camTo(x, y, ms); },
      hold: function () { camHold = true; camPan = null; },
      release: function () { camHold = false; camPan = null; },
      zoom: camZoom
    },
    say: say, rest: rest, flag: flag,
    flagged: function (k) { return NEU.save ? NEU.save.flagged(k) : false; },
    give: function (i) { if (NEU.save) NEU.save.give(i); },
    has: function (i) { return NEU.save ? NEU.save.has(i) : false; },
    go: go, leave: leave,
    busy: function (on) { busy = !!on; },
    playerAt: function () { return { x: px, y: py }; },
    /* room.tick moves the player itself (a belt, a press): no sweep, the caller keeps him on open floor */
    place: function (x, y) { px = x; py = y; },
    /* the player's feet in CSS px of the viewport (the canvas fills it): sans.ts keeps the textbox off them */
    playerScreen: function () { return { x: (px - camX) * S, y: (py - camY) * S }; },
    /* Hold a named pose on the player for secs (engine-look draws it).
       'drink' is the recall potion's. */
    act: function (name, secs) { playerAct = name ? { name: name, t: secs || 0, max: secs || 0 } : null; },
    /* Sit on a seat entity (b1_throne's second throne). The player walks
       to the cell in front of it, then faces the room and plays stand ->
       crouch -> seated, 120 ms each. A second call, or a move key via
       move(), plays the same frames in reverse. busy holds input meanwhile. */
    sit: function (e) {
      if (!e) { sitting = null; return false; }
      if (busy || cine) return false;
      var p = entAt(e), front = entAt({ x: e.x, y: e.y + 1 }), fx = e.x, fy = e.y + 1;
      function frame(ms, fn) { if (reduced) fn(); else later(fn, ms); }
      function cellOf(q) { return [Math.floor(q.x / TILE), Math.floor((q.y - 1) / TILE)]; }
      function sitDown() {
        busy = true; face = 'down'; moving = false; vx = 0; vy = 0;
        frame(120, function () {
          sitting = { ent: e, x: p.x, y: p.y + 5 };
          px = sitting.x; py = sitting.y; prevPX = px; prevPY = py;
          API.act('crouch', 9);             /* cleared by the timer below, never by its own clock */
        });
        frame(240, function () { API.act(null); busy = false; settle = 0.09; });
      }
      if (sitting && sitting.ent === e) {
        busy = true; API.act('crouch', 9);
        frame(120, function () {
          sitting = null; px = front.x; py = front.y; prevPX = px; prevPY = py;
          face = 'down'; moving = false; API.act(null);
        });
        frame(240, function () { busy = false; settle = 0.09; });
        return false;
      }
      if (sitting) return false;
      var cur = cellOf(API.playerAt());
      if (cur[0] === fx && cur[1] === fy) { sitDown(); return true; }
      /* not in front yet: walk there on the scripted stick, one axis at a time */
      var n = 0;
      API.cine(true);
      (function walk() {
        var c = cellOf(API.playerAt());
        if (c[0] === fx && c[1] === fy) { API.cine(false); sitDown(); return; }
        if (n++ > 300) { API.cine(false); return; }
        /* finish the row leg at the front point: feet-in-row alone leaves the body
           overlapping the (solid) seat's row and the sideways leg stalls on it */
        if (c[1] !== fy || Math.abs(py - front.y) > 2) API.drive(0, front.y > py ? 1 : -1);
        else API.drive(fx > c[0] ? 1 : -1, 0);
        later(walk, 16);
      })();
      return true;
    },
    /* Scripted input for cinematics: real keys die, drive() walks. */
    cine: function (on) { cine = !!on; keys = {}; if (!on) paceV = paceA = 0; },
    pace: function (v, a) { paceV = Number(v) || 0; paceA = Number(a) || 0; },
    stride: function (v) { strideV = Number(v) || 0; },
    /** a dash of t seconds at v u/s along the held keys (or the way you face); returns its direction */
    lunge: function (v, t) {
      var x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0), l;
      if (!x && !y) { x = DIRV[face][0]; y = DIRV[face][1]; }
      l = Math.sqrt(x * x + y * y) || 1; lungeX = x / l * v; lungeY = y / l * v; lungeT = t;
      return [x, y];
    },
    /** shoved, not walked: walls still stop him */
    nudge: function (dx, dy) { var p = sweep(px, py, dx, dy, Math.sign(dx), Math.sign(dy)); px = p.x; py = p.y; },
    /** stand somewhere else in this room, at once (waking at a door) */
    put: function (x, y, f) { px = x; py = y; vx = vy = lungeT = 0; if (f) face = f; camSnap(); },
    /* a stumble: the same squash a stop gives, held a little longer */
    stumble: function () { settle = 0.12; },
    drive: function (ix, iy) {
      if (!cine) return;
      keys.left = ix < 0; keys.right = ix > 0; keys.up = iy < 0; keys.down = iy > 0;
    },
    entHere: entHere, reset: resetPuzzle, check: checkPuzzle, undo: undoPush,
    ents: function () { return ents; },
    entsInPart: entsInPart,
    key: function (prefix, e) { return entityKey(prefix, room, e); },
    solved: function (id) { return NEU.save ? NEU.save.flagged('solved:' + id) : false; },
    markSolved: function (id) { if (NEU.save) NEU.save.flag('solved:' + id, 1); },
    assisted: function (id) { return NEU.save ? NEU.save.flagged('assisted:' + id) : false; },
    later: later,
    /* the live room definition — rooms with hooks (dark, light, onReset)
       expose their state through it, and tests read it the same way */
    get room() { return room; },
    get player() { return { x: px, y: py, face: face }; }
  };
  SYS.api = API;

  /* v1's signature, kept for dark.js: anchorFeet false centres the
     sprite vertically on (sx, sy). */
  function drawPlayerCompat(targetCtx, sx, sy, fce, wlk, mov, anchorFeet, sc) {
    var L = look(), s = sc || 2;
    if (!L) return;
    var y = anchorFeet ? sy : sy + (13 * s) / 2;
    L.drawPlayer(targetCtx || ctx, sx, y, fce || 'down', wlk || 0, !!mov, s, Date.now());
  }

  if (NEU.kernel) NEU.kernel.register('engine', {
    canvas: cv,
    tick: function (dt) {},
    snapshot: function () { return pixiMounted() ? NEU.gfx.snapshot() : cv; },
    running: function () { return running; }
  });

  NEU.engine = {
    register: register, alias: alias, merge: merge, tileset: tileset, decor: decor, enter: enter, leave: leave, resume: resume, go: go,
    confirmExit: confirmExit, choice: choice,
    /* P1-14: reload reopens the encounter intro. boss.ts stamps
       boss_entered at fight open and clears it at close; consumed here
       (act4.open calls it right after the saved room is entered). */
    reopenEntered: function () {
      if (!NEU.save || !NEU.save.flag || !NEU.save.flagged('boss_entered')) return false;
      var name = NEU.save.flag('boss_entered');
      var cleared = { scal: 'scal_dead', polt: 'polt_dead', exo: 'exo_won', draedon: 'draedon_won' };
      if (!name || !cleared[name] || NEU.save.flagged(cleared[name])) { NEU.save.flag('boss_entered', 0); return false; }
      var m = NEU[name];
      if (!m || !m.open) { NEU.save.flag('boss_entered', 0); return false; }
      NEU.save.flag('boss_entered', 0);   /* consumed: the reopen itself re-stamps via boss.open */
      m.open();
      return true;
    },
    clearKeys: function () { keys = {}; if (physical) physical.heldKeys = {}; },
    partInfo: partInfo,
    where: function () { return room ? { room: restSpawn(room.__spawn) ? room.id : currentArea || room.id, spawn: room.__spawn } : null; },
    get running() { return running; },
    get room() { return room ? room.id : null; },
    /* Which zone the player is standing in, by tileset name. music.js
       and engine-look both key off this — one source of truth. */
    zone: function () { return room ? (areaZone || room.tileset) : null; },
    get rooms() {
      var ids = Object.keys(rooms).concat(Object.keys(aliases)), areas = {};
      Object.keys(rooms).forEach(function (id) {
        (rooms[id].areas || []).forEach(function (a) { areas[a.id] = (areas[a.id] || 0) + 1; });
      });
      Object.keys(areas).forEach(function (id) {
        if (areas[id] === 1 && ids.indexOf(id) < 0 && areaTarget(id)) ids.push(id);
      });
      return ids;
    },
    tilesets: function () { return tilesets; },
    chunkInfo: chunkInfo,
    api: API,
    /* dev: the studio edits a live room def (tiles, entities), then rebuilds the room around you */
    def: function (id) { var t = resolve(id, null); return t ? rooms[t.id] : null; },
    rebuild: function (id?) {
      var r = id ? rooms[id] : room, v = NEU.savannaLook;
      if (!r) return;
      /* the painters keep one picture per room id */
      [r.id, r.id + '+'].forEach(function (k) { if (NEU.roomArt) NEU.roomArt.forget(k); if (v) { delete v.bakes[k]; delete v.paints[k]; } });
      r.wide = null;
      register(r.id, r);
      if (r !== room) return;
      dropRoomTex();
      ents = spawnEnts(room); buildPartIndex(); pushHist = []; promptFor = null;
      S = chooseScale(); bake(); camClamp();
    },
    camPad: function (n) { camPad = n; if (room) camClamp(); },
    /* dev */
    warp: function (id, spawn) { if (!resolve(id, spawn)) { engLog('lost_room', 'warp ' + id + ' spawn=' + spawn + ' unresolved'); return false; } return running ? land(id, spawn) : enter(id, spawn); },
    drawPlayer: drawPlayerCompat,
    TILE: TILE,
    /* live: the scale the view was fitted at (decision 10) */
    get SCALE() { return S; },
    get frame() { var fr = displayFrame(); return { w: frameW || fr.w, h: frameH || fr.h, locked: fr.locked, insetX: Math.max(0, ((innerWidth - (frameW || fr.w)) / 2) | 0) }; },
    SPEED: SPEED,
    /* read-only internals for tests and the dev console */
    get debug() {
      return { scale: S, cam: { x: camX, y: camY }, focus: { x: camFocusX, y: camFocusY }, camLead: { x: camLeadX, y: camLeadY }, vel: { x: vx, y: vy },
               baked: !!(room && (chunked || layers[room.id])), fade: fade, iris: fadeSpan, transition: transitionCategory, prompt: promptFor,
               lights: (room && look()) ? lightsFor(0, camX, camY, view()).list.length : 0,
               cine: cine, pace: { sprint: sprintHeld, slow: slowWalkOn(), mul: paceMul() }, seat: sitting ? { x: sitting.x, y: sitting.y } : null,
               cat: cat ? { x: cat.x, y: cat.y, face: cat.face, moving: cat.moving, walked: cat.walked, trail: catTrail.length } : null,
               view: view(), timers: timers.length, sys: SYS,
               spawnOk: function (id: any, spawn: any) { var t = resolve(id, spawn); return !!(t && rooms[t.id] && (restSpawn(t.spawn) || rooms[t.id].spawns && rooms[t.id].spawns[t.spawn])); } };
    },
    /* place the follower at a world point (the kitchen cat, recruited) */
    catSummon: function (x, y) { if (catActive()) catPlace(x, y); },
    nearest: function () { return nearest(promptable); },
    exitSide: function (e) { return exitSide(e); },
    /* the tileset of the room an exit leads to (the door art shows a glimpse of it) */
    zoneOf: function (id, spawn) { var t = resolve(id, spawn); return t && rooms[t.id] ? rooms[t.id].tileset : null; }
  };
})();
