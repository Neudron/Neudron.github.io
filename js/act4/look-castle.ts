/* look-castle.js — what the castle (b1 … b7) looks like.
   ───────────────────────────────────────────────────────────────────
   Built on the kit in look-woods.js (NEU.roomArt) and on the same
   pattern as summon.js: entity kinds the engine draws and lights like
   any other. b8_arena is summon.js's and is not touched here.

     castlefloor  one per room at (0,0): the whole room — flagstones, the
                  worn path, carpet, dais, ice, the tall north wall with
                  its windows, reliefs and tapestries — painted ONCE from
                  the grid into a 1x canvas and blitted per frame. A room
                  may name a live overlay in ANIM (ice glints, the ember
                  trench, the mirror's gaze) — a few rects a frame.
     castleprop   standing set dressing sorted by foot Y: columns,
                  candelabras, wall sconces, thrones, ash urns, statues,
                  armour, candles, bones, a light-only `glow`. Baked once
                  per variant, flames drawn live.
     castlefx     one per room on its bottom row: window light shafts,
                  above the sprites and under the engine's light layer.

   Skins (see look-woods.js) for the castle's logic-bearing entities:
   throne2, riddle, wordstone, plaque, lectern, brazier, iceplate,
   mirrorplate, mirror, walltorch, cresset, altar, stoneblock, stoneplate.

   Tile chars the castle adds (rooms-a.js tileset 'castle'):
     D  dais (walkable)        d  the dais's front step (walkable)
     L  the ember trench (solid, b3)

   No gradients, no shadowBlur, nothing allocated per frame; under
   reduced motion every flame and glint holds still. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.roomArt;
  if (!KK || !A) return;

  var T = 16;
  var hash = A.hash, sprite = A.sprite, blit = A.blit, blob = A.blob, flame = A.flame, W = A.W, still = A.still;
  function Lk() { return NEU.engineLook; }
  var roomOf = A.roomOf;
  function save() { return NEU.save; }
  function flagged(k) { return !!(save() && save().flagged(k)); }

  var C = {
    /* flagstones */
    s0: '#2C2638', s1: '#312A40', s2: '#2A2439', s3: '#352D44', mort: '#1C1726', sHi: '#41384F', crack: '#1A1624', moss: '#26342E',
    /* worn path */
    p0: '#4E4250', p1: '#5A4C5A', pHi: '#6E5E6A', pMort: '#2A222E',
    /* carpet */
    k0: '#5A1C34', k1: '#702644', kD: '#3A1022', gold: '#B8903A', goldHi: '#E4C46A',
    /* dais */
    d0: '#463E58', d1: '#4E4662', dHi: '#625878', dVein: '#3A3248', step: '#2A2238',
    /* walls */
    cap: '#0C0912', rim: '#2E2640', rim2: '#1C1628', f0: '#3C3252', f1: '#30283F', f2: '#272033', fM: '#17121F', fLip: '#4E4466', skirt: '#130F1A',
    /* ice */
    i0: '#6E9EC0', i1: '#82B4D4', iHi: '#D8F0FF', iCr: '#4E7EA0', iEdge: '#B8E0F4',
    /* glass */
    g0: '#1E2A5A', g1: '#3A2A6A', g2: '#6A2244', g3: '#2E5A7A', gLead: '#0C0A12', gMoon: '#AFC8FF'
  };
  var CASTLE_SOLID = '#|+L';

  /* ── the painter ─────────────────────────────────────────────────── */
  function paintCastle(R, g, room, c, opts) {
    opts = opts || {};
    var grid = room.grid, Wd = room.w, Ht = room.h, x, y, i;
    function at(xx, yy) {
      if (xx < 0 || yy < 0 || yy >= Ht) return '#';
      var r = grid[yy];
      return xx >= r.length ? '#' : r.charAt(xx);
    }
    function solid(xx, yy) { return CASTLE_SOLID.indexOf(at(xx, yy)) >= 0; }
    function wall(xx, yy) { var ch = at(xx, yy); return ch === '#' || ch === '+'; }
    c.at = at;
    var ice = [];
    /* 1. floors (pillar cells get floor under the column) */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(x, y), X = x * T, Y = y * T;
      if (wall(x, y) || ch === 'L') continue;
      if (ch === ',') pathCell(R, x, y, X, Y, at);
      else if (ch === '_') carpetCell(R, x, y, X, Y, at);
      else if (ch === 'D' || ch === 'd') daisCell(R, x, y, X, Y, at, ch === 'd');
      else if (ch === 'A') plinthCell(R, x, y, X, Y, at);
      else if (ch === 'i') { iceCell(R, g, x, y, X, Y, at); ice.push(x, y); }
      else flagCell(R, x, y, X, Y, typeof opts.floor === 'function' ? opts.floor(x, y) : opts.floor);
      if (ch === 'P') { R(X + 1, Y + 2, 14, 11, C.mort); R(X + 2, Y + 3, 12, 9, '#1E1A28'); }
    }
    c.ice = ice;
    /* 2. contact shadows: under the north wall, beside side walls */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (solid(x, y)) continue;
      X = x * T; Y = y * T;
      if (wall(x, y - 1)) { g.globalAlpha = 0.5; R(X, Y, T, 3, '#000000'); g.globalAlpha = 0.25; R(X, Y + 3, T, 3, '#000000'); g.globalAlpha = 1; }
      if (wall(x - 1, y)) { g.globalAlpha = 0.3; R(X, Y, 3, T, '#000000'); g.globalAlpha = 1; }
      if (wall(x + 1, y)) { g.globalAlpha = 0.3; R(X + T - 3, Y, 3, T, '#000000'); g.globalAlpha = 1; }
      if (at(x, y - 1) === '|') { g.globalAlpha = 0.35; R(X + 2, Y, 12, 4, '#000000'); g.globalAlpha = 1; }
    }
    /* 3. the ember trench */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(x, y) !== 'L') continue;
      X = x * T; Y = y * T;
      R(X, Y, T, T, '#0A0608');
      R(X, Y, T, 3, '#3A3048'); R(X, Y + 3, T, 1, '#1A1420');
      R(X, Y + T - 2, T, 2, '#2A2238');
      for (i = 0; i < 6; i++) R(X + ((hash(x, y, 200 + i) * 13) | 0), Y + 6 + ((hash(x, y, 210 + i) * 6) | 0), 3, 2, i & 1 ? '#2A1614' : '#3A1E18');
    }
    /* 4. walls: caps everywhere, faces where the floor is below */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (!wall(x, y)) continue;
      X = x * T; Y = y * T;
      var face = !solid(x, y + 1) && at(x, y + 1) !== undefined && y < Ht - 1;
      if (face) faceCell(R, g, x, y, X, Y, wall(x, y - 1), at);
      else capCell(R, x, y, X, Y, solid, at);
    }
    if (opts.extra) opts.extra(R, g, room, c, at);
  }
  /* floor moods for the one-map castle: each area wears its own stone */
  var TONES = {
    cold: ['#2A2E42', '#2E3448', '#282B3E', '#333A50'],
    warm: ['#3A2A2C', '#43302E', '#36262A', '#4A3432'],
    crypt: ['#17131D', '#1B1622', '#14111A', '#1F1A26'],
    ash: ['#3A3436', '#403838', '#363032', '#463C3C']
  };
  var TONE_HI = { warm: '#5A4040', crypt: '#2A2432', ash: '#585050', cold: '#3E4660' };
  function plankCell(R, x, y, X, Y) {
    /* library boards: long 4px planks, a butt joint now and then, seams
       barely darker than the wood so the floor reads as one surface */
    var cols = ['#3A281E', '#3E2B1F', '#38261C', '#3C2A1D'];
    for (var i = 0; i < 4; i++) {
      var row = y * 4 + i;
      R(X, Y + i * 4, T, 4, cols[(hash(0, row, 70) * 4) | 0]);
      R(X, Y + i * 4 + 3, T, 1, '#2C1E15');
      if (hash(x, row, 71) < 0.28) R(X + ((hash(x, row, 72) * 12) | 0) + 2, Y + i * 4, 1, 3, '#2C1E15');
      if (hash(x, row, 73) < 0.12) R(X + ((hash(x, row, 74) * 10) | 0), Y + i * 4 + 1, 3, 1, '#4A3524');
    }
  }
  function tileCell(R, x, y, X, Y) {
    /* the kitchen: square fired tiles, two tones in a loose check, wide grout */
    var dark = ((x + y) & 1) === 0;
    R(X, Y, T, T, '#2A1C1A');
    R(X + 1, Y + 1, T - 2, T - 2, dark ? '#4A302A' : '#5A3A30');
    R(X + 2, Y + 2, T - 6, 1, dark ? '#5A3C34' : '#6A4A3C');
    if (hash(x, y, 75) < 0.12) R(X + 10, Y + 11, 3, 2, '#2A1C1A');
    if (hash(x, y, 76) > 0.9) R(X + 4, Y + 8, 5, 1, '#3E2822');
  }
  function snowCell(R, x, y, X, Y) {
    /* moonlit snow over flagstones: the stone shows where the wind took it */
    R(X, Y, T, T, '#8EA0BA');
    var h = hash(x, y, 80);
    if (h < 0.3) { R(X + 2, Y + 3, 7, 5, '#5A6478'); R(X + 3, Y + 4, 5, 3, '#6A7488'); }
    R(X + ((hash(x, y, 81) * 8) | 0), Y + ((hash(x, y, 82) * 8) | 0), 7, 4, '#A8B8D0');
    R(X + ((hash(x, y, 83) * 10) | 0), Y + ((hash(x, y, 84) * 12) | 0), 5, 2, '#C4D2E6');
    if (h > 0.8) R(X + ((hash(x, y, 85) * 13) | 0), Y + ((hash(x, y, 86) * 13) | 0), 1, 1, '#F0F6FF');
  }
  function flagCell(R, x, y, X, Y, style) {
    if (style === 'wood') { plankCell(R, x, y, X, Y); return; }
    if (style === 'warm') { tileCell(R, x, y, X, Y); return; }
    if (style === 'snow') { snowCell(R, x, y, X, Y); return; }
    /* irregular slabs: one big + two small, or four, by cell */
    var h = hash(x, y, 1), i;
    var tones = TONES[style] || [C.s0, C.s1, C.s2, C.s3], hi = TONE_HI[style] || C.sHi;
    if (h < 0.5) {
      R(X, Y, T, T, tones[(hash(x, y, 2) * 4) | 0]);
      R(X, Y + 9, 9, 7, tones[(hash(x, y, 3) * 4) | 0]); R(X + 9, Y + 9, 7, 7, tones[(hash(x, y, 4) * 4) | 0]);
      R(X, Y + 8, T, 1, C.mort); R(X + 8, Y + 9, 1, 7, C.mort);
    } else {
      for (i = 0; i < 4; i++) R(X + (i & 1) * 8, Y + (i >> 1) * 8, 8, 8, tones[(hash(x, y, 5 + i) * 4) | 0]);
      R(X, Y + 8, T, 1, C.mort); R(X + ((hash(x, y, 9) < 0.5) ? 8 : 6), Y, 1, 8, C.mort); R(X + 10, Y + 8, 1, 8, C.mort);
    }
    R(X, Y, T, 1, C.mort); R(X, Y + ((x & 1) ? 0 : 8), 1, 8, C.mort);
    R(X + 1, Y + 1, 6, 1, hi); R(X + 1, Y + 9, 4, 1, hi);
    if (style === 'ash' && hash(x, y, 14) > 0.55) { R(X + 3 + ((hash(x, y, 13) * 8) | 0), Y + 5, 3, 1, '#5A524E'); R(X + 9, Y + 11, 2, 1, '#4A4440'); }
    var r = hash(x, y, 12);
    if (r < 0.14) { R(X + 4, Y + 4, 3, 1, C.crack); R(X + 6, Y + 5, 2, 1, C.crack); R(X + 7, Y + 6, 1, 2, C.crack); }
    if (r > 0.9) { R(X + 11, Y + 12, 2, 1, '#4A4258'); }
    if (style === 'dust' && r > 0.6 && r < 0.75) { R(X + 3, Y + 10, 5, 1, '#3A3446'); }
  }
  function pathCell(R, x, y, X, Y, at) {
    R(X, Y, T, T, C.p0);
    for (var i = 0; i < 2; i++) {
      R(X + i * 8, Y, 8, 8, hash(x, y, 20 + i) < 0.5 ? C.p0 : C.p1);
      R(X + ((i + 1) & 1) * 8 - 4 + 4, Y + 8, 8, 8, hash(x, y, 22 + i) < 0.5 ? C.p1 : C.p0);
    }
    R(X, Y + 8, T, 1, C.pMort); R(X + 8, Y, 1, 8, C.pMort); R(X + 4, Y + 8, 1, 8, C.pMort); R(X + 12, Y + 8, 1, 8, C.pMort);
    R(X + 1, Y + 1, 5, 1, C.pHi); R(X + 9, Y + 9, 3, 1, C.pHi);
    if (at(x, y - 1) !== ',') R(X, Y, T, 1, C.pMort);
    if (at(x, y + 1) !== ',') R(X, Y + T - 1, T, 1, C.pMort);
  }
  function carpetCell(R, x, y, X, Y, at) {
    R(X, Y, T, T, C.k0);
    if (((x + y) & 1) === 0) { R(X + 6, Y + 5, 4, 6, C.k1); R(X + 5, Y + 7, 6, 2, C.k1); R(X + 7, Y + 7, 2, 2, C.goldHi); }
    else { R(X + 7, Y + 2, 2, 2, C.kD); R(X + 7, Y + 12, 2, 2, C.kD); }
    if (at(x - 1, y) !== '_') { R(X, Y, 2, T, C.gold); R(X + 2, Y, 1, T, C.kD); R(X, Y + ((y & 1) * 8) + 3, 2, 2, C.goldHi); }
    if (at(x + 1, y) !== '_') { R(X + T - 2, Y, 2, T, C.gold); R(X + T - 3, Y, 1, T, C.kD); }
    if (at(x, y + 1) !== '_' && at(x, y + 1) !== 'd') {
      R(X, Y + T - 2, T, 2, C.gold);
      for (var i = 1; i < 16; i += 3) R(X + i, Y + T, 1, 2, C.gold);   /* fringe */
    }
  }
  function daisCell(R, x, y, X, Y, at, isStep) {
    R(X, Y, T, T, hash(x, y, 30) < 0.5 ? C.d0 : C.d1);
    R(X, Y, T, 1, C.dVein); R(X, Y, 1, T, C.dVein);
    R(X + 2 + ((hash(x, y, 31) * 8) | 0), Y + 4, 5, 1, C.dVein); R(X + 6 + ((hash(x, y, 32) * 4) | 0), Y + 5, 3, 1, C.dVein);
    R(X + 1, Y + 1, 8, 1, C.dHi);
    if (isStep) {
      R(X, Y + 10, T, 2, C.dHi); R(X, Y + 12, T, 4, C.step); R(X, Y + 15, T, 1, '#120E1A');
    } else if (at(x, y + 1) !== 'D' && at(x, y + 1) !== 'd' && at(x, y + 1) !== '_') {
      R(X, Y + 12, T, 4, C.step); R(X, Y + 11, T, 1, C.dHi);
    }
  }
  function plinthCell(R, x, y, X, Y, at) {
    R(X, Y, T, T, '#544A64');
    R(X, Y, T, 1, '#6E6280');
    if (at(x, y - 1) !== 'A') R(X, Y, T, 2, '#7A6E8C');
    if (at(x - 1, y) !== 'A') R(X, Y, 2, T, '#6E6280');
    if (at(x + 1, y) !== 'A') R(X + T - 2, Y, 2, T, '#3A3248');
    if (at(x, y + 1) !== 'A') { R(X, Y + T - 4, T, 4, '#2E2640'); R(X, Y + T - 5, T, 1, '#6E6280'); }
    for (var i = 0; i < 3; i++) R(X + 3 + i * 4, Y + 6 + (i & 1), 2, 1, '#3E3550');
  }
  function iceCell(R, g, x, y, X, Y, at) {
    R(X, Y, T, T, C.i0);
    R(X + 1, Y + 1, 14, 14, C.i1);
    R(X + 2, Y + 3, 6, 1, C.iHi); R(X + 3, Y + 4, 2, 1, C.iHi); R(X + 9, Y + 11, 4, 1, C.iHi);
    var h = hash(x, y, 40);
    if (h < 0.5) { R(X + 4, Y + 8, 4, 1, C.iCr); R(X + 8, Y + 7, 3, 1, C.iCr); R(X + 10, Y + 6, 1, 1, C.iCr); }
    else { R(X + 9, Y + 3, 1, 4, C.iCr); R(X + 6, Y + 6, 3, 1, C.iCr); }
    if (at(x, y - 1) !== 'i') { R(X, Y, T, 2, C.iEdge); }
    if (at(x, y + 1) !== 'i') { R(X, Y + T - 2, T, 2, '#4A7A9A'); }
    if (at(x - 1, y) !== 'i') R(X, Y, 1, T, C.iEdge);
    if (at(x + 1, y) !== 'i') R(X + T - 1, Y, 1, T, '#4A7A9A');
  }
  /* the wall's face: taller than a tile when the wall is two rows deep */
  function faceCell(R, g, x, y, X, Y, tall, at) {
    var top = tall ? Y - 12 : Y + 4, h = Y + T - top, i;
    if (tall) R(X, Y - T, T, 4, C.cap); else R(X, Y, T, 4, C.cap);
    R(X, top, T, 1, C.fLip);
    R(X, top + 1, T, h - 1, C.f1);
    R(X, top + 1, T, 6, C.f0);
    R(X, Y + T - 5, T, 5, C.f2);
    /* ashlar: courses of 6, blocks offset each course */
    var course = 0;
    for (var yy = top + 6; yy < Y + T - 3; yy += 6) {
      R(X, yy, T, 1, C.fM);
      var off = ((course + x) & 1) ? 0 : 6;
      R(X + off, yy - 5, 1, 5, C.fM); if (off + 10 < T) R(X + off + 10, yy - 5, 1, 5, C.fM);
      if (hash(x, course, 50) < 0.3) R(X + off + 2, yy - 4, 4, 1, '#463C5C');
      course++;
    }
    R(X, Y + T - 3, T, 3, C.skirt); R(X, Y + T - 3, T, 1, '#2A2238');
    /* a sconce scorch or a damp streak, now and then */
    if (hash(x, y, 51) < 0.12) { g.globalAlpha = 0.4; R(X + 6, top + 3, 3, h - 6, '#0A0810'); g.globalAlpha = 1; }
  }
  function capCell(R, x, y, X, Y, solid, at) {
    R(X, Y, T, T, C.cap);
    var o = function (dx, dy) { return !solid(x + dx, y + dy); };
    if (o(0, -1)) { R(X, Y, T, 2, C.rim); R(X, Y + 2, T, 1, C.rim2); }
    if (o(-1, 0)) { R(X, Y, 2, T, C.rim); R(X + 2, Y, 1, T, C.rim2); }
    if (o(1, 0)) { R(X + T - 2, Y, 2, T, C.rim); R(X + T - 3, Y, 1, T, C.rim2); }
    if (o(0, 1)) { R(X, Y + T - 3, T, 3, C.f1); R(X, Y + T - 3, T, 1, C.fLip); }
  }

  /* ── wall furniture, painted into the bake ─────────────────────────
     All at world px; (x, y) is the TILE of the north wall face. */
  function window_(R, g, x, y, w, colours?) {
    var X = x * T + 8 - (w >> 1), top = y * T - 10, bot = y * T + 11, i, j;
    var cols = colours || [C.g0, C.g1, C.g2, C.g3];
    R(X - 2, top - 1, w + 4, bot - top + 3, '#4E4466');           /* stone surround */
    R(X - 1, top, w + 2, bot - top + 1, C.gLead);
    for (j = top + 1; j < bot; j++) {
      /* pointed arch */
      var d = j - top, inset = d < 4 ? 3 - d + (d < 2 ? 1 : 0) : 0;
      for (i = X + inset; i < X + w - inset; i++) {
        var cell = ((i - X) >> 2) + ((j - top) >> 2) * 3;
        R(i, j, 1, 1, cols[(cell + ((i - X) >> 2)) % cols.length]);
      }
    }
    for (i = X + 3; i < X + w; i += 4) R(i, top + 2, 1, bot - top - 2, C.gLead);
    for (j = top + 5; j < bot; j += 5) R(X, j, w, 1, C.gLead);
    R(X + 1, top + 3, 1, bot - top - 5, C.gMoon);                   /* moon catching the leading */
    R(X - 3, bot + 1, w + 6, 2, '#5A5070'); R(X - 3, bot + 3, w + 6, 1, '#1A1424');   /* sill */
  }
  function rose(R, cx, cy, r) {
    var a, i;
    blob(R, cx, cy, r + 2, r + 2, '#4E4466');
    blob(R, cx, cy, r, r, C.gLead);
    for (i = 0; i < 8; i++) {
      a = i / 8 * Math.PI * 2;
      blob(R, Math.round(cx + Math.cos(a) * r * 0.58), Math.round(cy + Math.sin(a) * r * 0.58), 2, 2, i & 1 ? C.g2 : C.g1);
    }
    blob(R, cx, cy, 3, 3, C.g3); R(cx - 1, cy - 1, 2, 2, C.gMoon);
  }
  function tapestry(R, x, y, w, len, col, sigil?) {
    var X = x * T + 8 - (w >> 1), top = y * T - 9, i;
    R(X - 1, top - 1, w + 2, 2, '#6A5A3A');                         /* rod */
    R(X, top + 1, w, len, col);
    R(X + 1, top + 1, 1, len, '#000000'); R(X + w - 2, top + 1, 1, len, '#000000');
    R(X, top + 1, w, 1, C.gold); R(X, top + len - 1, w, 1, C.gold);
    for (i = 0; i < w; i += 2) R(X + i, top + len, 1, 2 + (i & 2 ? 1 : 0), C.gold);
    if (sigil) {
      /* a crescent over a small diamond: the witch's mark */
      var mx = X + (w >> 1);
      R(mx - 2, top + 4, 3, 1, C.goldHi); R(mx - 3, top + 5, 1, 3, C.goldHi); R(mx - 2, top + 8, 3, 1, C.goldHi);
      R(mx, top + 11, 1, 1, C.gold); R(mx - 1, top + 12, 3, 1, C.gold); R(mx, top + 13, 1, 1, C.gold);
    }
  }
  function cobweb(R, g, X, Y, flip) {
    g.globalAlpha = 0.45;
    for (var i = 0; i < 9; i++) { R(flip ? X - i - 1 : X + i, Y, 1, 1, '#B8B0C8'); R(flip ? X - 1 : X, Y + i, 1, 1, '#B8B0C8'); }
    for (i = 0; i < 6; i++) R(flip ? X - i - 1 : X + i, Y + 6 - i, 1, 1, '#B8B0C8');
    for (i = 0; i < 4; i++) R(flip ? X - i - 1 : X + i, Y + 3 - i, 1, 1, '#9A92AA');
    g.globalAlpha = 1;
  }
  function icicles(R, x0, x1, y) {
    /* clustered, uneven: a few long ones, runs of short ones, gaps */
    var base = y * T + T - 3;
    R(x0 * T, base - 1, (x1 - x0 + 1) * T, 2, '#C8E4F4');
    for (var x = x0 * T; x < (x1 + 1) * T; x += 2) {
      var h = hash(x >> 3, y, 61), k = hash(x, y, 60);
      if (h < 0.3 || k < 0.35) continue;
      var len = 1 + ((k * k * (h > 0.75 ? 11 : 5)) | 0);
      for (var i = 0; i < len; i++) R(x, base + i, i < len - 2 ? 2 : 1, 1, i < len - 2 ? '#B8E0F4' : '#E8F8FF');
      R(x, base, 1, Math.max(1, len - 2), '#F4FCFF');
    }
  }
  function snow(R, g, cx, cy, rx, ry) {
    blob(R, cx, cy, rx, ry, '#8AA8C0'); blob(R, cx - 1, cy - 1, rx - 2, ry - 1, '#B8D0E4'); R(cx - rx + 3, cy - ry + 1, rx, 1, '#E0F0FF');
  }
  function ringPaint(R, cx, cy, rx, ry, col, gap?) {
    var n = Math.round(Math.PI * 2 * Math.max(rx, ry));
    for (var i = 0; i < n; i++) {
      if (gap && gap(i / n)) continue;
      var a = i / n * Math.PI * 2;
      R(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1, col);
    }
  }
  /* 3x5 letters for the word stones and the numerals */
  var GL = {
    A: ['010', '101', '111', '101', '101'], E: ['111', '100', '110', '100', '111'], F: ['111', '100', '110', '100', '100'],
    H: ['101', '101', '111', '101', '101'], I: ['111', '010', '010', '010', '111'], N: ['101', '111', '111', '111', '101'],
    D: ['110', '101', '101', '101', '110'], L: ['100', '100', '100', '100', '111'], P: ['110', '101', '110', '100', '100'],
    R: ['110', '101', '110', '101', '101'], S: ['011', '100', '010', '001', '110'], V: ['101', '101', '101', '101', '010'],
    '|': ['010', '010', '010', '010', '010'], '0': ['111', '101', '101', '101', '111']
  };
  function word(R, text, cx, y, col, gap?) {
    var sp = gap || 4, w = text.length * sp - 1, x0 = Math.round(cx - w / 2);
    for (var k = 0; k < text.length; k++) {
      var gl = GL[text.charAt(k)];
      if (!gl) continue;
      for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) if (gl[r].charAt(c) === '1') R(x0 + k * sp + c, y + r, 1, 1, col);
    }
  }

  /* ── per-room paint ─────────────────────────────────────────────── */
  /* Dressed painter: the generic castle with windows, tapestries and
     cobwebs laid out from the room's own size (the long hall and the
     arena wear it). */
  function paintDressed(R, g, room, c) {
    var Wd = room.w;
    paintCastle(R, g, room, c, { extra: function (R2, g2) {
      var x;
      for (x = 2; x + 3 < Wd - 1; x += 8) window_(R2, g2, x, 1, 8);
      if (Wd >= 25) { tapestry(R2, 6, 1, 8, 18, '#3A1E2E', true); tapestry(R2, Wd - 14, 1, 8, 18, '#2A1E2A'); }
      cobweb(R2, g2, 1 * T, 2 * T, false); cobweb(R2, g2, (Wd - 2) * T, 2 * T, true);
    } });
  }

  /* ── b_world: the castle as one map ───────────────────────────────
     Seven areas, seven moods: a floor, a wash over the area and its own
     furniture, all laid out from room.areas so nothing here repeats the
     room file's rects. Dressers get the area's world tile origin. */
  function areaHit(room, x, y) {
    var as = room.areas || [];
    for (var i = 0; i < as.length; i++) {
      var a = as[i];
      if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1) return a;
    }
    return null;
  }
  var MOOD = {
    b1_throne: { floor: null },
    b2_blocks: { floor: 'cold', wash: '#8FA8D8', a: 0.05 },
    b3_braziers: { floor: 'warm', wash: '#FF9A40', a: 0.09 },
    b4_ice: { floor: 'cold', wash: '#CFE0FF', a: 0.06 },
    b5_two: { floor: 'wood', wash: '#C89A60', a: 0.04 },
    b6_dark: { floor: 'crypt' },
    b7_altar: { floor: 'ash', wash: '#FF5A2A', a: 0.04 }
  };
  function worldFloor(room) {
    return function (x, y) {
      var a = areaHit(room, x, y), m = a && MOOD[a.id];
      if (!m) return null;
      /* the cloister: snow inside the arcade, swept stone under it */
      if (a.id === 'b4_ice' && x - a.x0 >= 4 && x - a.x0 <= 17 && y - a.y0 >= 4 && y - a.y0 <= 10) return 'snow';
      return m.floor;
    };
  }
  /* a pool of light or shadow: three stepped bands, no gradient */
  function pool(R, g, cx, cy, rx, ry, col, a) {
    var b = [1, 0.7, 0.42];
    for (var i = 0; i < 3; i++) { g.globalAlpha = a; blob(R, cx, cy, Math.round(rx * b[i]), Math.round(ry * b[i]), col); }
    g.globalAlpha = 1;
  }
  function portrait(R, X, Y, w, h, kind) {
    var i;
    R(X - 2, Y - 2, w + 4, h + 4, '#5A4420'); R(X - 1, Y - 1, w + 2, h + 2, C.gold); R(X, Y, w, h, '#1A1420');
    R(X - 1, Y - 1, w + 2, 1, C.goldHi);
    if (kind === 0) {
      /* two on two thrones, the paint between them scraped to the board */
      var mx = X + (w >> 1);
      R(X + 1, Y + h - 4, w - 2, 3, '#2E2238');
      R(X + 1, Y + 5, 4, 6, '#5A3A5A'); R(X + 2, Y + 3, 2, 2, '#C8A890');
      R(X + w - 5, Y + 5, 4, 6, '#3A2A4A'); R(X + w - 4, Y + 3, 2, 2, '#C8A890');
      R(mx - 1, Y + 1, 2, h - 2, '#6A5A48'); R(mx, Y + 3, 1, 3, '#8A7A60');
    } else if (kind === 1) {
      /* the castle from the woods, one warm light down in the trees */
      R(X, Y, w, h, '#141C2C'); R(X + 2, Y + 2, 2, 2, '#D8E4F0');
      R(X + 4, Y + 5, 5, 6, '#2A2438'); R(X + 5, Y + 3, 1, 2, '#2A2438'); R(X + 8, Y + 4, 1, 1, '#2A2438'); R(X + 6, Y + 7, 1, 1, '#E4C46A');
      R(X, Y + h - 5, w, 5, '#10241E');
      for (i = 0; i < w; i += 3) R(X + i, Y + h - 7 + (i % 2), 2, 3, '#10241E');
      R(X + w - 4, Y + h - 3, 1, 1, '#FFD98A');
    } else {
      /* an empty frame: the wall shows through, and the nail */
      R(X, Y, w, h, C.f1); R(X + (w >> 1), Y + 2, 1, 1, '#8A8278');
    }
  }
  var SPINE = ['#6A2A2A', '#2A4A6A', '#5A5A2A', '#4A2A5A', '#7A5A3A', '#3A5A4A', '#8A7A5A'];
  function shelves(R, X, Y, w, h) {
    R(X, Y, w, h, '#2A1A12'); R(X, Y, w, 2, '#4A3020'); R(X, Y + h - 2, w, 2, '#1A100A');
    for (var sy = Y + 3; sy + 6 < Y + h - 1; sy += 7) {
      R(X + 1, sy + 6, w - 2, 1, '#4A3020');
      for (var bx = X + 2; bx < X + w - 2;) {
        var bw = 1 + ((hash(bx, sy, 78) * 2.5) | 0), bh = 4 + ((hash(bx, sy, 79) * 2.5) | 0);
        if (hash(bx, sy, 80) < 0.1) { bx += 3; continue; }   /* a gap where a book was taken */
        R(bx, sy + 6 - bh, Math.min(bw, X + w - 2 - bx), bh, SPINE[(hash(bx, sy, 81) * SPINE.length) | 0]);
        bx += bw + (hash(bx, sy, 82) < 0.2 ? 1 : 0);
      }
    }
  }
  var DRESS = {
    b1_throne: function (R, g, ax, ay) {
      window_(R, g, ax + 8, ay + 1, 10); window_(R, g, ax + 14, ay + 1, 10);
      tapestry(R, ax + 11, ay + 1, 8, 16, '#3A1E2E', true);
      cobweb(R, g, (ax + 1) * T, (ay + 2) * T, false); cobweb(R, g, (ax + 21) * T, (ay + 2) * T, true);
      pool(R, g, (ax + 11) * T + 8, (ay + 9) * T, 60, 34, '#BFD3FF', 0.05);
    },
    b2_blocks: function (R, g, ax, ay) {
      /* bays between the pillars: cool glass onto the cloister, and portraits */
      var glass = ['#1C2A4A', '#24355A', '#1C2A4A', '#33507A'];
      for (var k = 0; k < 7; k++) {
        var bx = ax + 3 + k * 6;
        if (k & 1) portrait(R, bx * T + 2, (ay + 3) * T - 8, 12, 16, k >> 1);
        else window_(R, g, bx, ay + 3, 8, glass);
      }
      cobweb(R, g, (ax + 1) * T, (ay + 4) * T, false);
    },
    b3_braziers: function (R, g, ax, ay, room, at) {
      var X0 = (ax + 8) * T, Y0 = (ay + 1) * T, W6 = 6 * T, i, x, y;
      /* the hearth: stone surround, mantel, the black firebox, coals, a pot on a chain */
      R(X0 - 2, Y0 - 12, W6 + 4, 28, '#4A3A36'); R(X0 - 2, Y0 - 12, W6 + 4, 2, '#6A5A50');
      R(X0 - 4, Y0 - 15, W6 + 8, 4, '#5A4A44'); R(X0 - 4, Y0 - 15, W6 + 8, 1, '#7A6A60');
      R(X0 + 8, Y0 - 6, W6 - 16, 22, '#0A0606');
      for (i = 0; i < 6; i++) R(X0 + 10 + i * 13, Y0 + 11, 9, 5, i & 1 ? '#8A2A10' : '#C8501A');
      R(X0 + 47, Y0 - 6, 1, 7, '#2A2428'); blob(R, X0 + 48, Y0 + 5, 7, 5, '#141018'); R(X0 + 41, Y0 + 1, 15, 2, '#3A3440');
      /* shelves of jars either side of it */
      for (var s2 = 0; s2 < 2; s2++) {
        var sx = (ax + (s2 ? 15 : 2)) * T;
        R(sx, Y0 + 2, 4 * T, 2, '#4A3020'); R(sx, Y0 + 4, 4 * T, 1, '#21160F');
        for (i = 0; i < 6; i++) {
          var jx = sx + 3 + i * 10, jh = 5 + ((hash(i, s2, 77) * 4) | 0);
          R(jx, Y0 + 2 - jh, 6, jh, ['#5A3A2A', '#3A4A5A', '#6A5A3A'][i % 3]); R(jx + 1, Y0 + 2 - jh, 2, 1, '#8A7A6A');
        }
      }
      /* the long table over its stone: planks, a lip, bread and cups */
      for (y = ay; y <= ay + 13; y++) for (x = ax; x <= ax + 21; x++) {
        if (at(x, y) !== 'A') continue;
        var TX = x * T, TY = y * T;
        R(TX, TY - 2, T, T, '#4A3020');
        R(TX, TY + 2, T, 1, '#2E1E14'); R(TX, TY + 7, T, 1, '#2E1E14');
        if (at(x, y - 1) !== 'A') R(TX, TY - 2, T, 1, '#6A4A30');
        if (at(x, y + 1) !== 'A') { R(TX, TY + T - 2, T, 2, '#2A1A10'); if (x % 3 === 0) R(TX + 2, TY + T, 2, 2, '#21160F'); }
        if (hash(x, y, 95) < 0.35) { blob(R, TX + 6, TY + 3, 3, 2, '#C89A5A'); R(TX + 5, TY + 2, 2, 1, '#E8C48A'); }
        else if (hash(x, y, 96) < 0.4) { R(TX + 10, TY + 1, 3, 4, '#8A8A9A'); R(TX + 10, TY + 1, 3, 1, '#C8C8D8'); }
      }
      pool(R, g, X0 + W6 / 2, Y0 + 40, 90, 46, '#FFB347', 0.06);
    },
    b4_ice: function (R, g, ax, ay) {
      /* the grille in the north wall: the ash court's fire behind iron */
      var GX = (ax + 9) * T, GY = (ay + 1) * T - 10, GW = 4 * T, GH = 24, i;
      R(GX - 3, GY - 3, GW + 6, GH + 6, '#4E4466');
      R(GX, GY, GW, GH, '#2A0E08'); R(GX + 6, GY + 4, GW - 12, GH - 6, '#5A1A0C'); R(GX + 14, GY + 8, GW - 28, GH - 10, '#8A2A10');
      R(GX + 22, GY + 12, GW - 44, GH - 14, '#C8501A');
      for (i = 2; i < GW; i += 5) R(GX + i, GY, 2, GH, '#0C0A10');
      R(GX, GY + 8, GW, 2, '#0C0A10'); R(GX, GY + 16, GW, 2, '#0C0A10');
      icicles(R, ax + 1, ax + 8, ay + 1); icicles(R, ax + 13, ax + 20, ay + 1);
      /* the well: a ring of stone, a lid of ice, the winch over it */
      var wx = (ax + 11) * T, wy = (ay + 7) * T;
      blob(R, wx, wy, 15, 13, '#3A4254'); blob(R, wx, wy - 1, 13, 11, '#5A6478'); blob(R, wx, wy - 1, 10, 8, '#2A3040');
      blob(R, wx, wy - 1, 9, 7, '#7AA4C4'); R(wx - 5, wy - 4, 6, 1, '#D8F0FF'); R(wx + 2, wy + 1, 3, 1, '#B8E0F4');
      R(wx - 10, wy - 18, 2, 14, '#3A3440'); R(wx + 8, wy - 18, 2, 14, '#3A3440'); R(wx - 10, wy - 19, 20, 2, '#4A4058');
      R(wx - 1, wy - 17, 1, 9, '#6A6070');
      snow(R, g, (ax + 2) * T, (ay + 3) * T, 10, 5); snow(R, g, (ax + 19) * T + 8, (ay + 12) * T, 12, 5);
      snow(R, g, (ax + 4) * T, (ay + 12) * T + 4, 8, 4); snow(R, g, (ax + 17) * T, (ay + 4) * T, 7, 3);
      pool(R, g, wx, wy, 72, 52, '#DCE8FF', 0.06);
      pool(R, g, GX + GW / 2, (ay + 2) * T + 8, 34, 16, '#FF8A3A', 0.07);
    },
    b5_two: function (R, g, ax, ay, room, at) {
      var x, y;
      window_(R, g, ax + 4, ay + 1, 8); window_(R, g, ax + 17, ay + 1, 8);
      shelves(R, (ax + 6) * T, (ay + 1) * T - 12, 4 * T, 26);
      shelves(R, (ax + 12) * T, (ay + 1) * T - 12, 4 * T, 26);
      /* the free-standing cases, painted over their '+' runs and a little taller than a tile */
      for (y = ay; y <= ay + 13; y++) for (x = ax; x <= ax + 21; x++) if (at(x, y) === '+') shelves(R, x * T, y * T - 8, T, 23);
      cobweb(R, g, (ax + 1) * T, (ay + 2) * T, false); cobweb(R, g, (ax + 21) * T, (ay + 2) * T, true);
      pool(R, g, (ax + 11) * T, (ay + 8) * T + 8, 40, 26, '#FFC873', 0.05);
    },
    b6_dark: function (R, g, ax, ay, room, at) {
      var x, y, i;
      /* burial niches along the north face, a skull in most */
      for (x = ax + 1; x <= ax + 20; x += 2) {
        if (x === ax + 9 || x === ax + 11) continue;
        var NX = x * T + 3, NY = (ay + 1) * T - 8;
        R(NX - 1, NY - 1, 12, 14, '#2A2432'); R(NX, NY + 2, 10, 11, '#08060C'); R(NX + 2, NY, 6, 2, '#08060C');
        if (hash(x, ay, 88) < 0.6) { R(NX + 3, NY + 7, 4, 3, '#B8B0A0'); R(NX + 4, NY + 8, 1, 1, '#08060C'); R(NX + 6, NY + 8, 1, 1, '#08060C'); }
      }
      /* stone coffins over the 'A' pairs */
      for (y = ay; y <= ay + 13; y++) for (x = ax; x <= ax + 21; x++) {
        if (at(x, y) !== 'A' || at(x, y - 1) === 'A') continue;
        var CX = x * T, CY = y * T;
        R(CX + 1, CY - 2, 14, 2 * T + 1, '#14111A'); R(CX + 2, CY - 2, 12, 2 * T - 2, '#5A5468'); R(CX + 2, CY - 2, 12, 1, '#8A8498');
        R(CX + 7, CY + 2, 2, 22, '#3A3444'); R(CX + 4, CY + 7, 8, 2, '#3A3444');
      }
      cobweb(R, g, (ax + 1) * T, (ay + 2) * T, false); cobweb(R, g, (ax + 21) * T, (ay + 2) * T, true);
      cobweb(R, g, (ax + 1) * T, (ay + 9) * T, false); cobweb(R, g, (ax + 21) * T, (ay + 9) * T, true);
      /* the dark, baked in; the candles give a little of it back */
      g.globalAlpha = 0.5; R(ax * T, ay * T, 22 * T, 14 * T, '#05040A'); g.globalAlpha = 1;
      var es = room.entities || [];
      for (i = 0; i < es.length; i++) {
        if (es[i].part === 'b6_dark' && es[i].v === 'candles') pool(R, g, es[i].x * T + 8, es[i].y * T + 6, 34, 22, '#FFB347', 0.05);
      }
    },
    b7_altar: function (R, g, ax, ay) {
      var cx = (ax + 21) * T + 8, cy = (ay + 8) * T, i;
      /* the ring of old ash round the altar: broken, never swept */
      pool(R, g, cx, cy, 60, 38, '#120C0C', 0.18);
      ringPaint(R, cx, cy, 52, 34, '#6A6470', function (t) { return hash((t * 60) | 0, 1, 90) < 0.25; });
      ringPaint(R, cx, cy, 48, 31, '#4A4450', function (t) { return hash((t * 50) | 0, 2, 91) < 0.3; });
      for (i = 0; i < 48; i++) {
        var an = hash(i, 3, 92) * Math.PI * 2, rr = 34 + hash(i, 4, 93) * 26;
        R(Math.round(cx + Math.cos(an) * rr), Math.round(cy + Math.sin(an) * rr * 0.66), 2, 1, i & 1 ? '#6A625E' : '#3A3434');
      }
      /* red glass and long red cloth either side of the doors */
      var red = ['#5A1A1A', '#8A2A1A', '#3A1010', '#AA4A2A'];
      window_(R, g, ax + 13, ay + 1, 10, red); window_(R, g, ax + 29, ay + 1, 10, red);
      tapestry(R, ax + 17, ay + 1, 8, 20, '#5A1418'); tapestry(R, ax + 25, ay + 1, 8, 20, '#5A1418');
      cobweb(R, g, (ax + 1) * T, (ay + 2) * T, false); cobweb(R, g, (ax + 43) * T, (ay + 2) * T, true);
      pool(R, g, cx, (ay + 3) * T, 70, 30, '#FF8A3A', 0.05);
    }
  };
  var PAINT = {
    b_world: function (R, g, room, c) {
      paintCastle(R, g, room, c, { floor: worldFloor(room), extra: function (R2, g2, rm, cc, at) {
        var as = room.areas || [], i, a, m;
        for (i = 0; i < as.length; i++) {
          a = as[i]; m = MOOD[a.id];
          if (!m || !m.wash) continue;
          g2.globalAlpha = m.a; R2(a.x0 * T, a.y0 * T, (a.x1 - a.x0 + 1) * T, (a.y1 - a.y0 + 1) * T, m.wash); g2.globalAlpha = 1;
        }
        for (i = 0; i < as.length; i++) if (DRESS[as[i].id]) DRESS[as[i].id](R2, g2, as[i].x0, as[i].y0, room, at);
      } });
    }
  };

  /* ── live floor overlays ─────────────────────────────────────────── */
  var ANIM = {
    b_world: function (g, o, S, d) {
      var room = roomOf(d), as = room && room.areas || [], now = d.now, i, a, k;
      for (i = 0; i < as.length; i++) {
        a = as[i];
        if (a.id === 'b3_braziers') {
          /* the hearth fire over the coals */
          var hx = o.x + ((a.x0 + 8) * T + 16) * S, hy = o.y + ((a.y0 + 1) * T + 14) * S;
          for (k = 0; k < 4; k++) flame(g, hx + k * 18 * S, hy, S, 2, now, k);
        } else if (a.id === 'b4_ice' && !still()) {
          /* the light past the grille swells and settles, half a beat a second */
          g.globalAlpha = 0.06 + 0.06 * Math.sin(now / 1000 * Math.PI);
          W(g, o, S, (a.x0 + 9) * T + 4, (a.y0 + 1) * T - 8, 4 * T - 8, 20, '#FFB347');
          g.globalAlpha = 1;
        } else if (a.id === 'b7_altar' && !still()) {
          /* the ring smoulders: ten embers walking round it */
          var cx = (a.x0 + 21) * T + 8, cy = (a.y0 + 8) * T;
          for (k = 0; k < 10; k++) {
            var an = (now / 4000 + k / 10) * Math.PI * 2;
            W(g, o, S, Math.round(cx + Math.cos(an) * 50), Math.round(cy + Math.sin(an) * 33), 1, 1, k & 1 ? '#FF8A3A' : '#E4602A');
          }
        }
      }
    }
  };


  KK.kind('castlefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var c = A.roomPaint(room, PAINT[room.id] || paintDressed);
      var o = A.drawPaint(g, e, d, c);
      var an = ANIM[room.id];
      if (an) an(g, o, d.S, d, c);
    },
    drawPixi: function (root, e, d) {
      KK.all.castlefloor.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });

  /* ── castle props ────────────────────────────────────────────────── */
  function shadowOval(R, g, cx, cy, rx, ry, a) { g.globalAlpha = a || 0.45; blob(R, cx, cy, rx, ry, '#000000'); g.globalAlpha = 1; }
  var CPROP = {
    column: function (e) {
      var h = e.h || 40;
      return sprite('column' + h, 22, h + 14, 11, h + 10, function (R, g) {
        shadowOval(R, g, 0, 1, 10, 3, 0.5);
        R(-9, -6, 18, 6, '#0C0A12'); R(-8, -6, 16, 2, '#6A6080'); R(-8, -4, 16, 3, '#3E3654');   /* base */
        R(-6, -h, 12, h - 6, '#0C0A12');
        R(-5, -h, 10, h - 6, '#4A4260'); R(-5, -h, 3, h - 6, '#6A6080'); R(2, -h, 3, h - 6, '#2E2840');
        for (var f = -3; f <= 3; f += 3) R(f, -h + 2, 1, h - 10, '#3A3450');
        R(-8, -h - 5, 16, 5, '#0C0A12'); R(-7, -h - 5, 14, 2, '#7A7090'); R(-7, -h - 3, 14, 2, '#4A4260');   /* capital */
        R(-9, -h - 8, 18, 3, '#0C0A12'); R(-8, -h - 8, 16, 1, '#6A6080');
        if (e.ivy) for (var k = 0; k < h; k += 3) R(-5 + ((Math.sin(k * 0.4) * 4) | 0), -h + k, 2, 2, k & 2 ? '#1E3432' : '#264440');
      });
    },
    candelabra: function () {
      return sprite('candelabra', 24, 40, 12, 37, function (R, g) {
        shadowOval(R, g, 0, 0, 6, 2, 0.5);
        R(-5, -2, 10, 2, '#1A1420'); R(-3, -4, 6, 2, '#2A2232');
        R(-1, -26, 2, 24, '#3A3040'); R(-1, -26, 1, 24, '#5A5060');
        R(-8, -24, 16, 2, '#3A3040'); R(-8, -27, 2, 3, '#3A3040'); R(6, -27, 2, 3, '#3A3040');
        R(-9, -28, 4, 1, '#5A5060'); R(5, -28, 4, 1, '#5A5060'); R(-2, -29, 4, 1, '#5A5060');
        R(-8, -32, 2, 4, '#E8DCC8'); R(6, -32, 2, 4, '#E8DCC8'); R(-1, -34, 2, 5, '#E8DCC8');
        R(-8, -29, 2, 1, '#C8B8A0'); R(6, -29, 2, 1, '#C8B8A0');
      });
    },
    sconce: function () {
      return sprite('sconce', 12, 22, 6, 19, function (R) {
        R(-3, -12, 6, 2, '#2A2232'); R(-1, -10, 2, 4, '#2A2232'); R(-2, -6, 4, 1, '#3A3040');
        R(-2, -14, 4, 2, '#5A3A1A'); R(-2, -14, 4, 1, '#7A5A2A');
      });
    },
    throne: function () {
      return sprite('throne', 36, 50, 18, 46, function (R, g) {
        shadowOval(R, g, 0, 0, 14, 3, 0.55);
        R(-12, -40, 24, 40, '#1A0F1A');
        R(-11, -39, 22, 2, '#C8A04A'); R(-10, -44, 4, 6, '#C8A04A'); R(6, -44, 4, 6, '#C8A04A'); R(-2, -46, 4, 8, '#C8A04A');
        R(-9, -42, 2, 3, '#E4C46A'); R(7, -42, 2, 3, '#E4C46A'); R(-1, -45, 2, 3, '#E4C46A');
        R(-10, -37, 20, 20, '#5A2A55'); R(-8, -35, 16, 16, '#7E3E78'); R(-8, -35, 2, 16, '#9A5A94');
        R(-1, -33, 2, 12, '#5A2A55'); R(-4, -28, 8, 2, '#5A2A55');
        R(-13, -18, 26, 4, '#C8A04A'); R(-13, -18, 26, 1, '#E4C46A');
        R(-11, -14, 22, 6, '#7E3E78'); R(-11, -14, 22, 1, '#9A5A94');
        R(-14, -24, 4, 16, '#3A1E3A'); R(10, -24, 4, 16, '#3A1E3A'); R(-14, -24, 4, 2, '#C8A04A'); R(10, -24, 4, 2, '#C8A04A');
        R(-12, -8, 3, 8, '#2A162A'); R(9, -8, 3, 8, '#2A162A'); R(-12, -2, 3, 2, '#C8A04A'); R(9, -2, 3, 2, '#C8A04A');
      });
    },
    urn: function () {
      return sprite('urn', 22, 32, 11, 29, function (R, g) {
        shadowOval(R, g, 0, 0, 8, 2, 0.5);
        R(-6, -6, 12, 6, '#2A2232'); R(-6, -6, 12, 1, '#4A4058');
        R(-5, -16, 10, 10, '#4A4058'); R(-7, -14, 14, 7, '#4A4058'); R(-7, -14, 2, 7, '#6A6080'); R(4, -14, 3, 7, '#2E2840');
        R(-8, -18, 16, 3, '#5A5070'); R(-8, -18, 16, 1, '#7A7090');
        blob(R, 0, -19, 6, 2, '#6A6670'); blob(R, 0, -20, 4, 1, '#8A8690');            /* ash heaped */
        R(-6, -11, 12, 1, '#2E2840');
      });
    },
    statue: function (e) {
      var frozen = !!e.frozen;
      return sprite('statue' + (frozen ? 'f' : ''), 30, 56, 15, 52, function (R, g) {
        shadowOval(R, g, 0, 0, 12, 3, 0.55);
        R(-10, -8, 20, 8, '#3A3450'); R(-10, -8, 20, 2, '#6A6080'); R(-11, -2, 22, 2, '#2A2438');
        var s = frozen ? '#8AA8C0' : '#5A5470', sh = frozen ? '#C8E0F0' : '#7A7290', sd = frozen ? '#5A7A98' : '#3E3850';
        /* a knight with a sword point-down */
        R(-5, -30, 10, 22, s); R(-5, -30, 2, 22, sh); R(3, -30, 2, 22, sd);
        R(-7, -28, 3, 12, s); R(4, -28, 3, 12, sd);
        R(-3, -38, 6, 8, s); R(-3, -38, 2, 8, sh); R(-2, -35, 4, 1, '#1A1626');
        R(-4, -40, 8, 3, sd); R(-1, -42, 2, 3, sh);
        R(-1, -24, 2, 18, '#9A92AA'); R(-4, -25, 8, 2, '#9A92AA');
        if (frozen) {
          for (var i = 0; i < 6; i++) R(-7 + i * 3, -16, 1, 2 + (i & 1) * 3, '#E8F8FF');
          R(-5, -31, 10, 1, '#E8F8FF'); R(-4, -41, 8, 1, '#E8F8FF');
          blob(R, 0, -6, 11, 2, '#B8D0E4');
        }
      });
    },
    armour: function () {
      return sprite('armour', 20, 42, 10, 39, function (R, g) {
        shadowOval(R, g, 0, 0, 7, 2, 0.5);
        R(-4, -4, 8, 4, '#2A2232');
        R(-4, -16, 3, 12, '#5A5A6A'); R(1, -16, 3, 12, '#4A4A5A');
        R(-5, -28, 10, 12, '#6A6A7A'); R(-5, -28, 2, 12, '#8A8A9A'); R(3, -28, 2, 12, '#4A4A5A');
        R(-7, -28, 2, 10, '#5A5A6A'); R(5, -28, 2, 10, '#4A4A5A');
        R(-3, -35, 6, 7, '#6A6A7A'); R(-3, -35, 2, 7, '#8A8A9A'); R(-2, -32, 4, 1, '#14121C');
        R(-1, -38, 2, 3, '#7E3E78'); R(0, -39, 3, 2, '#7E3E78');
        R(7, -36, 1, 32, '#7A7090'); R(6, -38, 3, 3, '#9A92AA');                 /* halberd */
      });
    },
    candles: function (e) {
      return sprite('candles' + ((e.seed || 0) % 2), 18, 16, 9, 13, function (R) {
        R(-6, -1, 12, 1, '#C8B8A0');
        R(-5, -7, 2, 6, '#E8DCC8'); R(-1, -10, 2, 9, '#E8DCC8'); R(3, -6, 2, 5, '#E8DCC8');
        R(-5, -2, 2, 1, '#C8B8A0'); R(-1, -3, 3, 2, '#C8B8A0'); R(4, -1, 3, 1, '#C8B8A0');
      });
    },
    bones: function (e) {
      return sprite('bones' + ((e.seed || 0) % 2), 22, 10, 11, 8, function (R) {
        R(-8, -3, 7, 2, '#B8AEA0'); R(-9, -4, 2, 4, '#B8AEA0'); R(-2, -4, 2, 4, '#B8AEA0');
        R(1, -6, 5, 5, '#C8BEB0'); R(2, -4, 1, 1, '#1A1014'); R(4, -4, 1, 1, '#1A1014'); R(2, -2, 3, 1, '#8A8278');
        R(-4, -1, 8, 1, '#8A8278');
      });
    },
    rubble: function (e) {
      return sprite('rubble', 24, 12, 12, 9, function (R) {
        R(-9, -4, 6, 4, '#3A3450'); R(-9, -4, 6, 1, '#5A5070'); R(-2, -6, 7, 6, '#2E2840'); R(-2, -6, 7, 1, '#4A4260');
        R(6, -3, 4, 3, '#3A3450'); R(-5, -1, 3, 1, '#4A4260');
      });
    },
    books: function () {
      return sprite('books', 34, 40, 17, 37, function (R, g) {
        R(-14, -34, 28, 34, '#1A100A'); R(-13, -33, 26, 32, '#3A2A1A');
        var cols = ['#5A2A3A', '#2A3A5A', '#3A4A2A', '#6A5A3A', '#4A2A4A'];
        for (var sh = 0; sh < 3; sh++) {
          var y = -31 + sh * 10;
          R(-13, y + 8, 26, 2, '#1A100A');
          for (var b = -12; b < 12; b += 2 + ((hash(b, sh, 3) * 2) | 0)) {
            var hh = 5 + ((hash(b, sh, 4) * 3) | 0);
            R(b, y + 8 - hh, 2, hh, cols[((hash(b, sh, 5) * 5) | 0)]);
          }
        }
      });
    },
    glow: function () { return null; }
  };
  /* Two tables. lampR: how much of the baked shade a prop cuts away
     (free at run time). propLight: what it asks the ENGINE to light every
     frame — each of those costs gradients per frame, so only real flames
     that deserve a live flicker are in it; candles and window glows live
     in the shade alone unless a room marks one `live`. */
  var LAMP_R = { candelabra: 60, sconce: 46, candles: 34 };
  function lampR(e) { return e.v === 'glow' ? (e.r || 56) : LAMP_R[e.v] || 0; }
  function propLight(e) {
    switch (e.v) {
      case 'candelabra': return { r: 52, col: '#FFC873', glow: 0.24, flicker: true };
      case 'sconce': return { r: 40, col: '#FFB347', glow: 0.26, flicker: true };
      case 'candles': return e.live ? { r: 26, col: '#FFC873', glow: 0.2 } : null;
      case 'glow': return e.live ? { r: e.r || 56, col: e.col || '#9FB8FF', glow: e.g || 0.1, a: e.a || 0.8 } : null;
      default: return null;
    }
  }
  /* the long hall: a fire you have passed settles and dies behind you,
     over the four tiles behind your feet; turn round and the fires ahead
     of you are lit again. Face picks the way you are advancing. */
  function hallFire(e, pl) {
    if (!pl || pl.y === undefined) return 1;
    var pc = pl.y / T;
    var behind = pl.face === 'down' ? pc - e.y : e.y - pc;
    if (behind <= 0) return 1;
    var s = 1 - behind / 4;
    return s > 0 ? s : 0;
  }
  function inHall(d) { var r = roomOf(d); return !!(r && r.id === 'b8_hall'); }
  function propLive(g, e, d) {
    var S = d.S, x = d.sx, y = d.sy, now = d.now;
    var hs = inHall(d) ? hallFire(e, d.api && d.api.player) : 1;
    if (hs <= 0.03) return;
    if (hs < 1) g.globalAlpha = hs;
    if (e.v === 'candelabra') {
      flame(g, x - 7 * S, y - 32 * S, S, hs, now, e.x); flame(g, x + 7 * S, y - 32 * S, S, hs, now, e.x + 1);
      flame(g, x, y - 34 * S, S, hs, now, e.x + 2);
    } else if (e.v === 'sconce') flame(g, x, y - 14 * S, S, 2 * hs, now, e.x);
    else if (e.v === 'candles') {
      flame(g, x - 4 * S, y - 7 * S, S, hs, now, e.x); flame(g, x, y - 10 * S, S, hs, now, e.y); flame(g, x + 4 * S, y - 6 * S, S, hs, now, e.x + 2);
    }
    if (hs < 1) g.globalAlpha = 1;
  }
  KK.kind('castleprop', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var f = CPROP[e.v];
      if (f) blit(g, f(e), d, e.dx || 0, e.dy || 0);
      else {                       /* missing art is LOUD, never a silent gap */
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
      }
      propLive(g, e, d);
    },
    drawPixi: function (root, e, d) {
      KK.all.castleprop.draw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e, d) {
      if (e.lightIf && !flagged(e.lightIf)) return null;
      var li = propLight(e);
      if (li && inHall(d)) {
        var hs = hallFire(e, d.api && d.api.player);
        if (hs <= 0.03) return null;
        li.r = Math.round(li.r * (0.3 + 0.7 * hs));
        if (li.glow) li.glow *= hs;
      }
      return li;
    }
  });

  /* ── the fx layer: window light, above the sprites ──────────────── */
  var fxCache = {};
  /* the lights that never move, for the baked shade */
  function lampsOf(room, pl) {
    var out = [], es = room.entities || [];
    for (var i = 0; i < es.length; i++) {
      var e = es[i], li = null;
      if (room.id === 'b8_hall' && e.t !== 'exit' && pl && hallFire(e, pl) <= 0.03) continue;
      if (e.t === 'exit' && e.style === 'double') li = { r: 78 };   /* the giant bronze leaves cut their own pool in the shade */
      else if (e.t === 'castleprop' && !e.lightIf && lampR(e)) li = { r: lampR(e) };
      else if (e.t === 'save') li = { r: 46 };
      else if (e.lamp) li = { r: e.lamp };
      if (li) out.push({ x: (e.x + 0.5) * T, y: (e.y + 1) * T - 8, r: li.r * 1.15 });
    }
    return out;
  }
  /* live things that sit ABOVE the shade */
  var FX = {
    /* b_world: dust in every shaft of moonlight, snow into the open
       cloister, ash and embers lifting off the court. World px in,
       screen out via W(g, O, S, …). All of it stops under still(). */
    b_world: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid || still()) return;
      var S = d.S, now = d.now, i, k;
      var O = { x: d.sx - (e.x + 0.5) * T * S, y: d.sy - (e.y + 1) * T * S };
      var sh = room.shafts || [];
      for (k = 0; k < sh.length; k++) {
        var len = sh[k][1], top = (sh[k][5] || 0) * T + T + 10;
        for (i = 0; i < 4; i++) {
          var yy = ((now / 16 + i * 41 + k * 23) % (len + 30)) - 15;
          var fade = 1 - Math.abs(yy - len / 2) / (len / 2 + 15);
          if (fade <= 0) continue;
          g.globalAlpha = 0.28 * fade;
          W(g, O, S, Math.round(sh[k][0] * T + 8 + yy * sh[k][3] + Math.sin(now / 1100 + i * 2.2 + k) * 2.5), Math.round(top + yy), 1, 1, i & 1 ? '#C8D8FF' : '#FFFFFF');
        }
      }
      var as = room.areas || [];
      for (k = 0; k < as.length; k++) {
        var a = as[k], X0 = a.x0 * T, Y0 = a.y0 * T;
        if (a.id === 'b4_ice') {
          /* snow drifting down through the open middle of the cloister */
          for (i = 0; i < 18; i++) {
            var sx = X0 + 4 * T + hash(i, 1, 60) * 14 * T, fall = (now / 28 + hash(i, 2, 61) * 200) % (9 * T);
            g.globalAlpha = 0.55 * (1 - fall / (9 * T));
            W(g, O, S, Math.round(sx + Math.sin(now / 900 + i) * 3), Math.round(Y0 + 2 * T + fall), 1, 1, '#E8F2FF');
          }
        } else if (a.id === 'b7_altar') {
          /* embers off the ring, rising and going out */
          var cx = X0 + 21 * T + 8, cy = Y0 + 8 * T;
          for (i = 0; i < 10; i++) {
            var life = ((now / 22 + hash(i, 3, 62) * 300) % 90) / 90;
            g.globalAlpha = 0.7 * (1 - life);
            W(g, O, S, Math.round(cx - 40 + hash(i, 4, 63) * 80 + Math.sin(now / 500 + i) * 3), Math.round(cy - life * 70), 1, 1, i % 3 ? '#FF8A3A' : '#FFD07A');
          }
        }
      }
      g.globalAlpha = 1;
    }
  };

  KK.kind('castlefx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var sa = typeof room.shade === 'function' ? room.shade(d.api) : room.shade;
      /* PERF: the lamps are only read when the shade is first built, so they
         are passed as a function, not gathered here every frame */
      if (sa > 0) A.drawShade(g, e, d, A.shadeFor(room, sa, function () { return lampsOf(room, d.api && d.api.player); }));
      if (FX[room.id]) FX[room.id](g, e, d);
      if (!room.shafts) return;
      var c = fxCache[room.id];
      if (!c) {
        var cv = A.mkCanvas(room.w * T, room.h * T), gg = cv.getContext && cv.getContext('2d');
        c = fxCache[room.id] = { cv: cv, box: null };
        if (gg) {
          var sh = room.shafts;
          /* the bounds of every rect painted, for the blit box below */
          var bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
          var grow = function (x, y, w, h) {
            var lx = Math.min(x, x + w), ly = Math.min(y, y + h), hx = Math.max(x, x + w), hy = Math.max(y, y + h);
            if (lx < bx0) bx0 = lx;
            if (ly < by0) by0 = ly;
            if (hx > bx1) bx1 = hx;
            if (hy > by1) by1 = hy;
          };
          for (var i = 0; i < sh.length; i++) {
            /* [tile x, length px, width px, slant, colour, wall row] from that north wall down */
            var bx = sh[i][0] * T + 8, len = sh[i][1], w = sh[i][2], sl = sh[i][3] || 0.3, col = sh[i][4] || '#BFD3FF';
            for (var s = 0; s < len; s += 2) {
              var k = s / len, cx = Math.round(bx + s * sl), y = (sh[i][5] || 0) * T + T + 10 + s;
              gg.globalAlpha = 0.09 * (1 - k * 0.7);
              gg.fillStyle = col; gg.fillRect(cx - (w >> 1), y, w, 2); grow(cx - (w >> 1), y, w, 2);
              gg.globalAlpha = 0.06 * (1 - k);
              gg.fillStyle = '#FFFFFF'; gg.fillRect(cx - (w >> 2), y, w >> 1, 2); grow(cx - (w >> 2), y, w >> 1, 2);
            }
          }
          /* PERF: the shafts are a few thin rects in a canvas that is otherwise
             clear, so the frame blits this rect only. Padded a px so a cut
             edge lands on clear pixels. Null when nothing was painted. */
          if (bx1 > bx0 && by1 > by0) {
            var bxa = Math.max(0, Math.floor(bx0) - 1), bya = Math.max(0, Math.floor(by0) - 1);
            var bxb = Math.min(cv.width, Math.ceil(bx1) + 1), byb = Math.min(cv.height, Math.ceil(by1) + 1);
            if (bxb > bxa && byb > bya) c.box = { x: bxa, y: bya, w: bxb - bxa, h: byb - bya };
          }
        }
      }
      var S = d.S, ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
      var sm = g.imageSmoothingEnabled;
      g.imageSmoothingEnabled = false;
      if (c.box) g.drawImage(c.cv, c.box.x, c.box.y, c.box.w, c.box.h, ox + c.box.x * S, oy + c.box.y * S, c.box.w * S, c.box.h * S);
      g.imageSmoothingEnabled = sm;
    },
    drawPixi: function (root, e, d) {
      KK.all.castlefx.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  /* ── castle skins ───────────────────────────────────────────────── */
  var skins = A.skins;
  /* Flavour inspectables. All palette-drawn here; no new source art. */
  skins.banner = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('banner', 24, 44, 12, 40, function (R) {
        R(-10, -40, 20, 2, '#6A5A3A');                       /* rod */
        R(-9, -38, 18, 34, '#4A1E3A'); R(-8, -37, 16, 32, '#5A2444');
        R(-8, -37, 1, 32, '#2A1024'); R(7, -37, 1, 32, '#2A1024');
        R(-9, -6, 18, 2, '#B8903A');                          /* hem */
        for (var i = -7; i < 8; i += 3) R(i, -4, 1, 3, '#B8903A');
        /* the teapot crest, stitched badly */
        R(-4, -28, 8, 6, '#B8903A'); R(-5, -30, 10, 2, '#E4C46A');
        R(4, -26, 3, 2, '#B8903A'); R(-3, -22, 7, 1, '#8A6A2A');
        R(-1, -32, 2, 2, '#E4C46A');
      }), d);
    }
  };
  skins.bookshelf = {
    width: 0,
    draw: function (g, e, d) { blit(g, CPROP.books(), d); }
  };
  skins.statue = {
    width: 0,
    draw: function (g, e, d) { blit(g, CPROP.statue(e), d); }
  };
  /* b6's findable lanterns. Unlit is a cold glass box; lit has a flame and
     a light record, so it cuts a visible saved pool out of the crypt dark. */
  skins.lantern = {
    width: 0,
    draw: function (g, e, d) {
      var on = !!e.lit;
      blit(g, sprite('lantern' + (on ? 1 : 0), 16, 30, 8, 28, function (R) {
        R(0, -28, 1, 5, '#3A3040');
        R(-3, -23, 7, 2, '#5A5060');
        R(-5, -21, 11, 2, '#8A7040');
        R(-5, -19, 11, 14, '#2A2232');
        R(-4, -18, 9, 12, on ? '#FFC873' : '#3A3346');
        R(-3, -17, 7, 10, on ? '#FFE6A0' : '#2E2838');
        R(-5, -19, 1, 14, '#8A7040'); R(4, -19, 1, 14, '#5A4A2A');
        R(-5, -5, 11, 2, '#8A7040'); R(-3, -3, 7, 2, '#5A5060');
        R(-2, -13, 1, 5, '#E8DCC8');
        if (on) { R(-1, -15, 2, 4, '#FFB347'); R(-1, -12, 1, 1, '#FFF2C4'); }
      }), d);
      if (on) flame(g, d.sx, d.sy - 14 * d.S, d.S, 1, d.now, e.n || 0);
    },
    /* Even unlit, a lantern is findable: it keeps a faint glass gleam, so
       the dark room has visible light pools before anything is solved. */
    light: function (e) {
      return e.lit ? { r: 64, col: '#FFC873', glow: 0.3, flicker: true }
                   : { r: 38, col: '#9A8460', glow: 0.26 };
    }
  };
  skins.throne2 = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('throne2', 30, 42, 15, 39, function (R, gg) {
        shadowOval(R, gg, 0, 0, 11, 3, 0.55);
        R(-10, -32, 20, 32, '#140C14');
        R(-9, -31, 18, 2, '#8A7040'); R(-2, -35, 4, 5, '#8A7040');
        R(-8, -29, 16, 15, '#3E2440'); R(-6, -27, 12, 12, '#5A3456'); R(-6, -27, 2, 12, '#6E4468');
        R(-11, -14, 22, 3, '#8A7040'); R(-9, -11, 18, 5, '#5A3456');
        R(-4, -12, 6, 2, '#2A1828');                                          /* the dent somebody left */
        R(-9, -6, 2, 6, '#1E121E'); R(7, -6, 2, 6, '#1E121E');
        gg.globalAlpha = 0.5; R(-9, -31, 18, 1, '#8A8290'); R(-8, -14, 16, 1, '#8A8290'); gg.globalAlpha = 1;   /* dust */
      }), d);
    }
  };
  /* the witch while she casts the door open: her own sprite, hands
     raised, a gathering orb between them, and a violet spill of light */
  skins.witchcast = {
    width: function () { var L = Lk(); return L ? L.propWidth('witch') : 9; },
    draw: function (g, e, d) {
      var room = roomOf(d), fx = room && room.castFx ? room.castFx() : null;
      var casting = !!(fx && fx.t < 2500), t = fx ? fx.t : 0;
      /* 0-300 ms she turns east: a mirror, the nearest a front-on sprite gets */
      Lk().drawProp(g, 'witch', e.colour, d.sx, d.sy, d.S, d.now, e.x * 7 + e.y, t >= 150);
      if (!casting) return;
      var S = d.S;
      /* 300-1000 ms the hands rise 4 px, eased */
      var rp = Math.min(1, Math.max(0, (t - 300) / 700)), rise = Math.round(4 * S * rp * rp * (3 - 2 * rp));
      g.fillStyle = e.colour || '#C2405F';
      g.fillRect(d.sx - 7 * S, d.sy - 14 * S - rise, 2 * S, 3 * S);
      g.fillRect(d.sx + 5 * S, d.sy - 14 * S - rise, 2 * S, 3 * S);
      var r = (3 + (Math.min(t, 700) / 700) * 3) * S, cx = d.sx, cy = d.sy - 17 * S;
      var pulse = still() ? 0.7 : 0.55 + 0.45 * Math.sin(t / 80);
      g.globalAlpha = pulse * 0.5; g.fillStyle = '#6A2A9E'; g.fillRect(Math.round(cx - r), Math.round(cy - r), Math.round(r * 2), Math.round(r * 2));
      g.globalAlpha = pulse; g.fillStyle = '#B46AE0'; g.fillRect(Math.round(cx - r * 0.6), Math.round(cy - r * 0.6), Math.round(r * 1.2), Math.round(r * 1.2));
      g.fillStyle = '#F0DCFF'; g.fillRect(cx - S, cy - S, 2 * S, 2 * S);
      g.globalAlpha = 1;
    },
    light: function (e, d) {
      var room = d && roomOf(d), fx = room && room.castFx ? room.castFx() : null;
      return (fx && fx.t < 2500) ? { r: 46, col: '#B46AE0', glow: 0.3, flicker: true } : null;
    }
  };
  /* the riddle, read where it is carved: the engine npc sits on the wall
     cell; the relief itself is in the paint. A small lit stone marks it. */
  skins.riddle = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('riddle', 18, 10, 9, 8, function (R) {
        R(-6, -4, 12, 4, '#0C0A12'); R(-5, -4, 10, 3, '#5A5070'); R(-5, -4, 10, 1, '#7A7090');
      }), d);
      var lit = d.api && d.api.solved && d.api.solved('b2_blocks');
      var p = still() ? 0.7 : 0.55 + 0.45 * Math.sin(d.now / 700);
      g.globalAlpha = p; g.fillStyle = lit ? '#E4C46A' : '#B892FF';
      g.fillRect(d.sx - d.S, d.sy - 3 * d.S, 2 * d.S, d.S);
      g.globalAlpha = 1;
    },
    light: function () { return { r: 34, col: '#B892FF', glow: 0.12 }; }
  };
  /* the soot between the thrones; the zero shows once the nova has burned it clean (flag throne_zero) */
  skins.scorch = {
    width: 0,
    draw: function (g, e, d) {
      var seen = !!(d.api && d.api.flagged && d.api.flagged('throne_zero'));
      blit(g, sprite('scorch' + (seen ? 'z' : ''), 26, 20, 13, 12, function (R) {
        var rows = GL['0'], y, x;
        R(-9, -10, 18, 10, '#0A0810'); R(-7, -12, 14, 2, '#14101C'); R(-10, -6, 2, 4, '#14101C'); R(8, -7, 2, 5, '#14101C');
        if (seen) for (y = 0; y < 5; y++) for (x = 0; x < 3; x++) if (rows[y].charAt(x) === '1') R(-4 + x * 3, -9 + y * 2, 3, 2, '#B892FF');
      }), d);
    },
    light: function (e, d) { return d && d.api && d.api.flagged && d.api.flagged('throne_zero') ? { r: 30, col: '#B892FF', glow: 0.16 } : null; }
  };
  skins.wordstone = {
    width: 0,
    draw: function (g, e, d) {
      var col = e.colour || '#564B66', state = col === '#E4C46A' ? 'gold' : col === '#2A2A38' ? 'dim' : 'idle';
      var sunk = e.stone === 'ash' && d.api && d.api.solved && d.api.solved('b2_blocks');
      if (sunk) state = 'gold';
      var key = 'wstone' + e.stone + state + (sunk ? 's' : '');
      var pal = state === 'gold' ? ['#E4C46A', '#FFF2C4', '#8F7016'] : state === 'dim' ? ['#2A2A38', '#3A3A4A', '#14141C'] : ['#5A5070', '#7A7090', '#2E2840'];
      blit(g, sprite(key, 22, 34, 11, 31, function (R, gg) {
        shadowOval(R, gg, 0, 0, 9, 2, 0.5);
        R(-9, -4, 18, 4, '#1A1424'); R(-9, -4, 18, 1, '#3E3654');
        var h = sunk ? 8 : 26;
        R(-7, -4 - h, 14, h, '#0C0A12'); R(-6, -4 - h, 12, h, pal[0]); R(-6, -4 - h, 2, h, pal[1]); R(4, -4 - h, 2, h, pal[2]);
        R(-5, -6 - h, 10, 2, pal[0]); R(-4, -7 - h, 8, 1, pal[1]);
        if (!sunk) {
          /* each stone's sign: two rings (friend), a flame on a heap (ash), an open hand (please) */
          var k = pal[2];
          if (e.stone === 'friend') { R(-4, -20, 4, 4, k); R(-3, -19, 2, 2, pal[0]); R(0, -18, 4, 4, k); R(1, -17, 2, 2, pal[0]); }
          else if (e.stone === 'ash') { R(-4, -14, 8, 2, k); R(-3, -16, 6, 2, k); R(-1, -22, 2, 6, k); R(-2, -19, 4, 2, k); }
          else { R(-3, -21, 1, 5, k); R(-1, -22, 1, 6, k); R(1, -21, 1, 5, k); R(3, -19, 1, 3, k); R(-3, -16, 6, 3, k); }
        }
      }), d);
    },
    light: function (e) { return e.colour === '#E4C46A' ? { r: 30, col: '#FFD34E', glow: 0.22 } : null; }
  };
  skins.plaque = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('plaque', 20, 30, 10, 27, function (R, gg) {
        shadowOval(R, gg, 0, 0, 6, 2, 0.5);
        R(-1, -12, 3, 12, '#2A2232'); R(-4, -2, 8, 2, '#2A2232');
        R(-8, -24, 16, 13, '#3A2A10'); R(-7, -23, 14, 11, '#8A6A2A'); R(-7, -23, 14, 1, '#C8A04A');
        for (var i = 0; i < 4; i++) { R(-5 + i * 3, -20, 2, 1 + (i === 2 ? 2 : i === 0 ? 1 : i === 3 ? 3 : 0), '#3A2A10'); }
        R(-5, -15, 10, 1, '#5A4418');
      }), d);
    },
    light: function () { return { r: 22, col: '#FFC873', glow: 0.1 }; }
  };
  skins.lectern = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('lectern', 18, 26, 9, 23, function (R, gg) {
        shadowOval(R, gg, 0, 0, 6, 2, 0.5);
        R(-1, -12, 3, 12, '#3A2A1A'); R(-4, -2, 8, 2, '#3A2A1A');
        R(-7, -18, 14, 7, '#2B2014'); R(-6, -17, 12, 5, '#E8DCC8'); R(-6, -17, 12, 1, '#FFF2DC');
        R(-5, -15, 4, 1, '#8A8290'); R(1, -15, 4, 1, '#8A8290'); R(-5, -13, 3, 1, '#8A8290'); R(1, -13, 3, 1, '#8A8290');
        R(0, -17, 1, 5, '#8A7A60');
      }), d);
    }
  };
  /* b3's braziers: tall bronze on a tripod; cold coals, then a real fire */
  skins.brazier = {
    width: 0,
    draw: function (g, e, d) {
      var on = !!e.lit;
      blit(g, sprite('cbrazier' + (on ? 1 : 0), 26, 36, 13, 33, function (R, gg) {
        shadowOval(R, gg, 0, 0, 9, 2, 0.5);
        /* tripod feet, a single stem with a knot, a wide shallow bowl */
        R(-8, -1, 4, 1, '#2A1E10'); R(4, -1, 4, 1, '#2A1E10');
        R(-6, -4, 2, 3, '#5A4428'); R(4, -4, 2, 3, '#3A2A18'); R(-4, -5, 8, 2, '#5A4428');
        R(-1, -13, 2, 9, '#7A5A2A'); R(-1, -13, 1, 9, '#A8783A'); R(-2, -9, 4, 2, '#8A6A30');
        var rows = [[10, -19], [9, -18], [8, -17], [7, -16], [5, -15], [3, -14]];
        for (var i = 0; i < rows.length; i++) {
          var w = rows[i][0], y = rows[i][1];
          R(-w, y, w * 2, 1, '#7A5A2A'); R(-w, y, 2, 1, '#B8863A'); R(w - 2, y, 2, 1, '#4A3418');
        }
        R(-10, -20, 20, 1, '#E4B45A'); R(-11, -19, 1, 1, '#2A1E10'); R(10, -19, 1, 1, '#2A1E10');
        R(-8, -21, 16, 1, on ? '#E4602A' : '#2A2026'); R(-6, -22, 12, 1, on ? '#FFB347' : '#3A3036');
        R(-5, -21, 2, 1, on ? '#FFE6A0' : '#4A4048'); R(3, -21, 2, 1, on ? '#8A2A10' : '#1E181E');
        for (i = 0; i < 4; i++) R(-6 + i * 4, -17, 1, 1, '#E4C46A');
      }), d);
      if (on) { flame(g, d.sx - 2 * d.S, d.sy - 20 * d.S, d.S, 2, d.now, e.n); flame(g, d.sx + 3 * d.S, d.sy - 20 * d.S, d.S, 1, d.now, e.n + 2); }
    },
    light: function (e) { return e.lit ? { r: 70, col: '#FFB347', glow: 0.3, flicker: true } : null; }
  };
  /* b4's plates: a frost rune that blazes once a slide has armed it */
  skins.iceplate = {
    width: 0,
    draw: function (g, e, d) {
      var on = !!e.armed;
      blit(g, sprite('iceplate' + (on ? 1 : 0), 18, 12, 9, 12, function (R) {
        R(-7, -10, 14, 8, '#0C0A12'); R(-6, -9, 12, 6, on ? '#3E8A6E' : '#3A5A78');
        var c2 = on ? '#9FFFD0' : '#8AB8D8';
        R(-1, -9, 2, 6, c2); R(-5, -7, 10, 2, c2); R(-4, -9, 1, 1, c2); R(3, -9, 1, 1, c2); R(-4, -4, 1, 1, c2); R(3, -4, 1, 1, c2);
      }), d);
    },
    light: function (e) { return e.armed ? { r: 26, col: '#7BE3B0', glow: 0.24 } : null; }
  };
  /* b5's plates: brass with a glass eye; the one the mirror holds glows */
  skins.mirrorplate = {
    width: 0,
    draw: function (g, e, d) {
      var room = roomOf(d), f = room && room.mirrorFace ? room.mirrorFace() : 0;
      var held = (f === 1 && e.id === 'R') || (f === 2 && e.id === 'L') || (d.api && d.api.solved && d.api.solved('b5_two'));
      blit(g, sprite('mplate' + (held ? 1 : 0), 20, 12, 10, 12, function (R) {
        R(-8, -10, 16, 8, '#1A1408'); R(-7, -9, 14, 6, '#8A6A2A'); R(-7, -9, 14, 1, '#C8A04A');
        R(-3, -8, 6, 4, held ? '#CFE8FF' : '#3A4A6A'); R(-2, -7, 2, 1, '#FFFFFF');
      }), d);
    },
    light: function (e, d) {
      var room = d && roomOf(d), f = room && room.mirrorFace ? room.mirrorFace() : 0;
      var held = (f === 1 && e.id === 'R') || (f === 2 && e.id === 'L');
      return held ? { r: 28, col: '#BFD8FF', glow: 0.22 } : null;
    }
  };
  /* b2's lane stones and plates: pale lane stone, cut to the lane */
  skins.stoneblock = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('stoneblock', 26, 24, 13, 22, function (R, gg) {
        shadowOval(R, gg, 0, 0, 9, 2, 0.5);
        R(-8, -16, 16, 16, '#120F18');
        R(-7, -15, 14, 5, '#B4ABC0'); R(-7, -15, 14, 1, '#E4DCC8');   /* pale top */
        R(-7, -10, 14, 9, '#8E849E'); R(-7, -5, 14, 4, '#6E6482');       /* face */
        R(-5, -9, 10, 1, '#A79DB0'); R(2, -8, 2, 3, '#2E2638');          /* lane mark, nick */
      }), d);
    }
  };
  skins.stoneplate = {
    width: 0,
    draw: function (g, e, d) {
      var lit = !!e.armed || !!(d.entHere && d.entHere(e.x, e.y, 'block'));
      blit(g, sprite('stoneplate' + (lit ? 1 : 0), 20, 12, 10, 12, function (R) {
        R(-8, -10, 16, 8, '#120F18'); R(-7, -9, 14, 6, lit ? '#6E8A6A' : '#7A7288');
        R(-7, -9, 14, 1, lit ? '#A8C89A' : '#A79DB0');
        R(-3, -7, 6, 3, lit ? '#BFFFC8' : '#4A4258'); R(-1, -8, 2, 5, lit ? '#BFFFC8' : '#4A4258');
      }), d);
    }
  };
  skins.mirror = {
    width: 0,
    draw: function (g, e, d) {
      var room = roomOf(d), f = room && room.mirrorFace ? room.mirrorFace() : 0;
      if (d.api && d.api.solved && d.api.solved('b5_two')) f = 3;
      blit(g, sprite('bigmirror' + f, 36, 46, 18, 42, function (R) {
        R(-15, -40, 30, 40, '#3A2A10');
        R(-14, -40, 28, 38, '#8A7A4A'); R(-14, -40, 28, 2, '#E4C46A'); R(-14, -40, 2, 38, '#C8A04A');
        R(-12, -36, 24, 32, '#1E2838');
        R(-11, -35, 22, 30, '#2E3E58');
        R(-9, -33, 2, 22, '#7A9ABA'); R(-6, -33, 1, 10, '#5A7A9A'); R(5, -20, 1, 12, '#4A6A8A');
        R(-4, -46 + 4, 8, 4, '#C8A04A'); R(-2, -44, 4, 2, '#E4C46A');            /* crest */
        R(-16, -4, 32, 4, '#3A2A10'); R(-15, -4, 30, 1, '#C8A04A');
        /* the "pupil": where it looks */
        var px = f === 1 ? 4 : f === 2 ? -6 : f === 3 ? -1 : -1;
        if (f) { R(px - 1, -24, 4, 6, '#CFE8FF'); R(px, -23, 2, 4, '#FFFFFF'); }
        else { R(-6, -21, 12, 1, '#1A2232'); }
      }), d);
    },
    light: function () { return { r: 30, col: '#BFD8FF', glow: 0.14 }; }
  };
  /* b6: the torch in its wall bracket, found by touch in the dark */
  skins.walltorch = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('walltorch', 14, 30, 7, 27, function (R) {
        R(-1, -2, 3, 2, '#2A2232');
        R(-1, -16, 3, 14, '#5A3E2A'); R(-1, -16, 1, 14, '#7A5A3E');
        R(-3, -18, 7, 3, '#3A3040'); R(-2, -19, 5, 1, '#5A5060');
      }), d);
      flame(g, d.sx, d.sy - 19 * d.S, d.S, 2, d.now, 3);
    },
    light: function () { return { r: 26, col: '#FFB347', glow: 0.3, flicker: true }; }
  };
  skins.cresset = {
    width: 0,
    draw: function (g, e, d) {
      /* A seated torch burns even in a wrong socket; the room solves only
         when the one socket every open eye can see holds it. */
      var lit = !!e.seated || !!(e.correct && d.api && d.api.solved && d.api.solved(roomOf(d).id));
      blit(g, sprite('cresset', 26, 36, 13, 33, function (R, gg) {
        shadowOval(R, gg, 0, 0, 9, 2, 0.5);
        R(-6, -4, 12, 4, '#2A2232'); R(-6, -4, 12, 1, '#4A4058');
        R(-2, -18, 4, 14, '#3A3040'); R(-2, -18, 1, 14, '#5A5060');
        R(-9, -24, 18, 6, '#1A1420'); R(-8, -24, 16, 1, '#5A5060');
        for (var i = 0; i < 5; i++) R(-9 + i * 4, -28, 2, 5, '#2A2232');
        R(-6, -22, 12, 2, '#120E14');
      }), d);
      if (lit) {
        flame(g, d.sx - 3 * d.S, d.sy - 24 * d.S, d.S, 2, d.now, 1);
        flame(g, d.sx + 3 * d.S, d.sy - 24 * d.S, d.S, 2, d.now, 3);
      } else if (!still()) {
        g.globalAlpha = 0.3 + 0.2 * Math.sin(d.now / 600);
        g.fillStyle = '#4A2A1A'; g.fillRect(d.sx - 4 * d.S, d.sy - 23 * d.S, 8 * d.S, d.S);
        g.globalAlpha = 1;
      }
    },
    light: function (e, d) {
      return d && d.api && d.api.solved(roomOf(d).id) ? { r: 110, col: '#FFB347', glow: 0.3, flicker: true } : null;
    }
  };
  skins.altar = {
    width: 0,
    draw: function (g, e, d) {
      var fed = flagged(e.gives);
      blit(g, sprite('altarB', 30, 36, 15, 33, function (R, gg) {
        shadowOval(R, gg, 0, 0, 12, 3, 0.55);
        R(-11, -10, 22, 10, '#0C0A12'); R(-10, -10, 20, 2, '#8A8098'); R(-10, -8, 20, 7, '#4A4258');
        for (var i = 0; i < 5; i++) R(-8 + i * 4, -6, 2, 3, '#2E2840');
        R(-4, -20, 8, 10, '#0C0A12'); R(-3, -20, 6, 10, '#5A5070'); R(-3, -20, 2, 10, '#7A7090');
        R(-10, -24, 20, 4, '#0C0A12'); R(-9, -24, 18, 1, '#9A90A8'); R(-9, -23, 18, 2, '#5A5070');
        blob(R, 0, -24, 7, 1, '#3A3446'); R(-5, -25, 10, 1, '#6A6670');        /* the ash ring */
      }), d);
      if (fed) flame(g, d.sx, d.sy - 24 * d.S, d.S, 2, d.now, 5, ['#8A2A10', '#FF6A2A', '#FFB347', '#FFF2C4']);
    },
    light: function (e) { return flagged(e.gives) ? { r: 60, col: '#FF8A3A', glow: 0.26, flicker: true } : null; }
  };
})();
