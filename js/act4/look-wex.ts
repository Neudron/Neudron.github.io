/* look-wex.js — the ground under the hundred generated 15 x 11 rooms (gen-wex-*.js).

   A generated room is only a few lanes in a block of '#'. Here each one gets a wider copy of itself, PAD tiles of land on
   every side, and the zone's own painter paints that copy: the lane runs through a real wood, a real street, real grassland,
   and goes on past the gate. Rooms, walls and exits keep their cells; only what is painted grows.

     room.wide   the copy: same id, grid and entities shifted by PAD (the light reads its walls from it)
     wexfloor    draws the zone's floor kind with that copy
     wexfx       the same for the zone's overlay

   Loads after the look-*.js files and before gen-wex-*.js, which it wraps through E.register.                      */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, E = NEU.engine, A = NEU.roomArt;
  if (!KK || !KK.kind || !E || !E.register || !A) return;
  var T = 16, PAD = 12, hash = A.hash;
  var FLOOR = { wex_woods: 'woodsfloor', wex_city: 'wexcity', wex_savanna: 'savannafloor', wex_lab: 'exofloor' };
  var FX = { wex_woods: 'woodsfx', wex_savanna: 'savannafx' };
  /* a passage you walk through goes on behind its frame; a house door does not */
  var ON = { arch: 1, tunnel: 1, path: 1, gate: 1, stairs: 1, alley: 1, ridge: 1 };

  function seedOf(id) { var n = 7, i; for (i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973; return n; }

  function wide(room) {
    if (room.wide) return room.wide;
    var W = room.w + PAD * 2, H = room.h + PAD * 2, z = String(room.tileset).slice(4), sd = seedOf(room.id), g = [], x, y, i, e, k;
    for (y = 0; y < H; y++) for (g[y] = [], x = 0; x < W; x++) g[y][x] = (room.grid[y - PAD] || '').charAt(x - PAD) || '#';
    function put(x, y, c) { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = c; }
    /* is a walkable cell of the real room within n tiles? those neighbours must look shut */
    function near(x, y, n) {
      for (var b = -n; b <= n; b++) for (var a = -n; a <= n; a++) { var c = (room.grid[y + b - PAD] || '').charAt(x + a - PAD); if (c && c !== '#') return true; }
      return false;
    }
    if (z === 'woods') {                                   /* glades and ponds nobody has a way into */
      for (i = 0; i < 9; i++) {
        var cx = (hash(i, sd, 1) * W) | 0, cy = (hash(i, sd, 2) * H) | 0, rx = 2 + hash(i, sd, 3) * 3, ry = 1.5 + hash(i, sd, 4) * 2, pond = hash(i, sd, 5) < 0.45;
        for (y = Math.floor(cy - ry); y <= cy + ry; y++) for (x = Math.floor(cx - rx); x <= cx + rx; x++) {
          var q = (x - cx) * (x - cx) / rx / rx + (y - cy) * (y - cy) / ry / ry;
          if (q < 1 && x >= 0 && y >= 0 && x < W && y < H && g[y][x] === '#' && !near(x, y, 2)) g[y][x] = pond && q < 0.45 ? 'w' : '.';
        }
      }
    } else if (z === 'savanna') {                          /* open land behind a low wall, with huts and rocks far apart */
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (g[y][x] === '#' && !near(x, y, 1)) g[y][x] = 'd';
      for (i = 0; i < 13; i++) {
        var bw = 2 + ((hash(i, sd, 6) * 3) | 0), bh = 2 + ((hash(i, sd, 7) * 2) | 0), bx = (hash(i, sd, 8) * (W - bw)) | 0, by = (hash(i, sd, 9) * (H - bh)) | 0, ok = true;
        for (y = by - 1; y <= by + bh; y++) for (x = bx - 1; x <= bx + bw; x++) if (!g[y] || g[y][x] !== 'd') ok = false;
        if (ok) for (y = by; y < by + bh; y++) for (x = bx; x < bx + bw; x++) g[y][x] = '#';
      }
    }
    else if (z === 'lab') {                                /* the hall goes on behind the partition: deck and rows of pods */
      for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) if (g[y][x] === '#' && !near(x, y, 1)) g[y][x] = '.';
      for (y = 2; y < H - 4; y += 6) for (x = 1 + (y % 4); x < W - 3; x += 5) {
        for (k = 0; k < 30 && g[y - 1 + (k / 6 | 0)][x - 2 + k % 6] === '.'; k++);
        if (k === 30 && hash(x, y, sd) < 0.7 && !(x < 7 && y < 6)) for (k = 0; k < 6; k++) g[y + (k >> 1)][x + (k & 1)] = '#';
      }
    }
    for (i = 0; i < room.entities.length; i++) {           /* the way goes on past an open passage */
      e = room.entities[i];
      if (e.t !== 'exit' || !ON[e.style] || z === 'city' && e.style === 'stairs') continue;
      var dx = e.x === 0 ? -1 : e.x === room.w - 1 ? 1 : 0, dy = dx ? 0 : e.y === 0 ? -1 : 1, ex = e.x + PAD, ey = e.y + PAD, bend = hash(i, sd, 10) < 0.5 ? -1 : 1, at = 4 + ((hash(i, sd, 11) * 4) | 0);
      for (k = 1; k <= PAD; k++) {
        ex += dx; ey += dy; put(ex, ey, ',');
        if (z === 'savanna' && k < 4) { put(ex + dy, ey + dx, '#'); put(ex - dy, ey - dx, '#'); }
        if (k === at || k === at + 2 && z === 'woods') { ex += dy * bend; ey += dx * bend; put(ex, ey, ','); }
      }
    }
    var mats = ['.', 'd', 'r', 'm'], edges = ['rock', 'thorn', 'grass', 'fence'];
    room.wide = {
      id: room.id + '+', w: W, h: H, pad: PAD, tileset: z, seed: sd, grid: g.map(function (r) { return r.join(''); }),
      entities: room.entities.map(function (o) { return { t: o.t, v: o.v, x: o.x + PAD, y: o.y + PAD }; }).filter(function (o) { return !/^wex/.test(o.t); }),
      sites: z === 'savanna' ? [{ id: room.id, x0: 0, y0: 0, w: W, h: H, mat: mats[sd % 4], edge: edges[(sd >> 2) % 4], amb: sd % 3 === 0 ? 'birds' : '' }] : []
    };
    return room.wide;
  }

  function through(kindOf) {
    return function (g, e, d) {
      var room = d.room && d.room.grid ? d.room : d.api && d.api.room, k = room && KK.all[kindOf[room.tileset]];
      if (!k) return;
      var D = Object.create(d); D.room = wide(room); D.sx = d.sx - PAD * T * d.S; D.sy = d.sy - PAD * T * d.S;
      if (d.api && d.api.player) { D.api = Object.create(d.api, { ents: { value: function () { return { push: function (o) { return d.api.ents().push(Object.assign({}, o, { x: o.x - PAD, y: o.y - PAD })); } }; } }, player: { value: { x: d.api.player.x + PAD * T, y: d.api.player.y + PAD * T } } }); }
      k.draw(g, e, D);
    };
  }
  function kind(t, map, floor) {
    KK.kind(t, { interactive: function () { return false; }, floor: floor, width: function () { return 0; }, draw: through(map),
      drawPixi: function (root, e, d) { KK.all[t].draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d); } });
  }
  kind('wexfloor', FLOOR, true);
  kind('wexfx', FX, false);

  var reg = E.register;
  E.register = function (id, def) {
    if (def && FLOOR[def.tileset] && KK.all[FLOOR[def.tileset]]) {
      def.entities = [{ t: 'wexfloor', x: 0, y: 0 }, { t: 'wexfx', x: 0, y: 0, roomSpan: true }].concat(def.entities || []);
      def.wide = null;
    }
    return reg(id, def);
  };
})();
