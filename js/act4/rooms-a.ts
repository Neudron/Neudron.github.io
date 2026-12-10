/* rooms-a.js — the woods, and the castle.
   ───────────────────────────────────────────────────────────────────
   Zone A is four rooms of forest and Zone B is the castle behind it.
   All of it is data; the only code here is the handful of closures a
   room needs.

   WHAT MAKES THIS FUN, written down so it does not get optimised away
   by someone tidying later:

   1. THE PATH IS THE TUTORIAL. Room A1 has exactly one lit route
      through a black forest. You are never told to follow it. By A3
      you have learned that "lit ground is walkable" and the fork can
      therefore be read at a glance instead of by trial and error.

   2. THE WITCH LIES, AND THE ROOM TELLS YOU. She says "a small boss".
      The throne room is enormous and empty and there is a second
      throne. Nobody points at it. The reveal is not a twist if the
      evidence was never on screen; it is just a surprise, which is
      worse.

   3. THE CASTLE IS A WALK, NOT A LOCK. B2 to B7 hold no puzzle and no
      door waits on a solve; the only gate left is the witch's own door.
      The one push-block mechanic left lives in the Scal castle.

   4. NOTHING IS FORCED. No room opens with a speech: every line is
      something you pressed Z on.

   5. THE MUSHROOMS ARE PLANTED HOURS EARLY. Two of the five are in
      this zone, visible and unobtainable. When Zone H finally asks for
      them you should feel like you already knew where they were —
      because you did.

   6. EVERY ROOM IS A PLACE. Each has its own composition, a focal
      point and its own light (the clearing's moonbeam, the long walk's
      stream, the fork's castle wall, the nave, the riddle wall, the
      fire temple, the frozen cloister, the mirror gallery, the crypt,
      the chapel). The look is drawn by js/act4/look-woods.js and
      js/act4/look-castle.js from these grids and entities — rooms stay
      data; a room without those files still plays on the engine's bake.

   7. DOORS ARE WALKED THROUGH. Every exit sits IN the room's outer
      wall (the two-row north wall counts), on the end of a path, and
      every return spawn is one cell inside it facing away. Each exit
      names a `style` for js/core/engine-doors.js: the woods use
      tunnels of trees, paths and a root arch; the castle uses arches,
      doors, gates, curtains, stairs and the fire door's portal. A
      locked one says what it is waiting for when you bump it.        */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;

  var E = NEU.engine;

  /* W4: the woods district's entry socket. Generated output is verbatim;
     this hook runs before gen-wex-woods.js is loaded (see index.html). */
  var wexRegA = E.register;
  E.register = function (id, def) {
    if (id === 'wex_woods_01') {
      def.spawns.from_forest_trail = { x: 7, y: 1, face: 'down' };
      def.entities.push({ t: 'exit', x: 7, y: 0, to: 'a_woods', spawn: 'from_wex_woods_01', style: 'tunnel' });
    }
    return wexRegA(id, def);
  };
  /* set dressing: never pressed, never solid (engine-kinds `decor`).
     A stand-in engine without decor (the reach proof) gets none. */
  var D = E.decor || function () { return []; };
  var PURPLE = { colour: '#7E3E78' };

  /* ── tilesets ─────────────────────────────────────────────────────
     Palette only for now. Every colour here is from the site's own
     token set so the forest reads as this website's forest and not as
     a screenshot of a different game.
       #  tree/wall (solid)     .  dark ground
       ,  lit path              ~  undergrowth (solid)
       =  castle floor          |  pillar (solid)
       _  carpet                +  door frame (solid) */
  E.tileset('woods', {
    /* Texture from the real Deltarune atlases, PALETTE from this site.
       Each tile was picked by scoring every 16x16 block in the source for
       opacity, interior variance and seam cost (does its left edge match
       its right), then re-mapped onto a ramp built from the colour it
       already had below. Raw tiles are far brighter and warmer than this
       page — pasting them straight in would make the woods read as a
       screenshot of a different game.

       `colours` stays as the fallback and MUST NOT be deleted. It is what
       let every room ship before the art existed, and it is what renders if
       a sheet 404s. */
    src: 'img/act4/tiles/woods.png',
    rects: { '#': [0, 0], '~': [16, 0], '.': [32, 0], ',': [48, 0], '=': [64, 0], '|': [80, 0], '_': [96, 0], '+': [112, 0] },
    /* w  black stream (solid)   T  the foot of a big tree (solid)
       m  moss / the unswept track (walkable). All three are painted by
       look-woods.js; the colours are the no-art fallback. */
    solid: '#~|+wT',
    colours: { '#': '#0B0E14', '~': '#101725', '.': '#0D1119',
               ',': '#1C2333', '=': '#161320', '|': '#241d2e',
               '_': '#2A1E33', '+': '#3A3245',
               'w': '#0A1626', 'T': '#1E1820', 'm': '#1C3432' }
  });
  E.tileset('castle', {
    /* Texture from the real Deltarune atlases, PALETTE from this site.
       Each tile was picked by scoring every 16x16 block in the source for
       opacity, interior variance and seam cost (does its left edge match
       its right), then re-mapped onto a ramp built from the colour it
       already had below. Raw tiles are far brighter and warmer than this
       page — pasting them straight in would make the woods read as a
       screenshot of a different game.

       `colours` stays as the fallback and MUST NOT be deleted. It is what
       let every room ship before the art existed, and it is what renders if
       a sheet 404s. */
    src: 'img/act4/tiles/castle.png',
    rects: { '#': [0, 0], '|': [16, 0], '.': [32, 0], ',': [48, 0], '=': [64, 0], '_': [80, 0], '+': [96, 0],
             'A': [112, 0] },
    /* D  dais (walkable)   d  the dais's front step (walkable)
       L  the ember trench in b3 (solid). A  the b7 altar plinth (solid).
       Both painted by look-castle.js. */
    solid: '#|+LA',
    colours: { '#': '#191426', '|': '#2A2238', '.': '#1A1726',
               'D': '#2E2840', 'd': '#2A2438', 'L': '#2A1614',
               ',': '#221D33', '=': '#231E33', '_': '#3A2140',
               '+': '#4A3255',
               /* 'A' is the altar plinth in b7. It is 2x2 in the grid but
                  the altar entity only covers one cell, so without its own
                  colour the other three cells fell through to the generic
                  floor and the plinth read as a hole in the floor. */
               'A': '#6A5C74' }
  });

  function say(c, l, w?) { c.say(l, w || 'narr'); }

  /* ── the woods' look ───────────────────────────────────────────────
     Every woods room carries one `woodsfloor` (its whole floor, painted
     once from this grid by js/act4/look-woods.js) and one `woodsfx` on
     its bottom row (moonbeams `beams` and drifting ground mist `mist`,
     drawn above every sprite). Props are `woodsprop` with a `v`; a prop
     standing on walkable ground is `solid` so nothing can be walked
     through. Without look-woods.js these kinds draw nothing and the
     engine's own tile bake shows instead, so the rooms never depend on
     the art to be playable. */
  function P(v, x, y, extra?) {
    var e = { t: 'woodsprop', v: v, x: x, y: y };
    for (var k in extra || {}) e[k] = extra[k];
    return e;
  }
  function woodsLook(h) {
    return [{ t: 'woodsfloor', x: 0, y: 0 }, { t: 'woodsfx', x: 0, y: h - 1, roomSpan: true }];
  }

  /* The crack back to the dungeon. It is a picture (kind `crack`) plus
     a trigger on the same cell: the engine only steps `t: 'trigger'`,
     and only draws everything else. The lit path at 13,7 is open
     ground; the campfire one cell north is solid, so the portal cannot
     sit on the fire. Sheen steps every 400 ms (under 3 Hz) and holds
     still when motion is reduced. */
  /* One open per visit to the cell. Esc while still standing on it
     must not open the dungeon again; walking off re-arms it. */
  var crackLatched = false;
  function onCrack(api) {
    var p = api && api.player, T = (NEU.engine && NEU.engine.TILE) || 16;
    var x0, y0;
    if (!p) return false;
    x0 = 13 * T; y0 = 7 * T;
    return p.x >= x0 && p.x <= x0 + T && p.y >= y0 && p.y <= y0 + T;
  }
  function woodsCrackArm(api) {
    if (!onCrack(api)) crackLatched = false;
  }
  function woodsCrackOpen() {
    if (crackLatched) return;
    crackLatched = true;
    if (NEU.dungeon && NEU.dungeon.enter) NEU.dungeon.enter('d0');
    else if (NEU.plat && NEU.plat.open) NEU.plat.open('d0');
  }
  function crackReduced() {
    try {
      if (NEU.motion && NEU.motion.reduced) return NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  if (NEU.engineKinds && NEU.engineKinds.kind) {
    var crackSp = null;
    var crackBr = [
      [[-9, -6], [-10, -7], [-11, -7], [-12, -8], [-13, -9], [-13, -10], [-14, -10]],
      [[3, 5], [3, 6], [4, 7], [4, 8], [5, 8], [6, 9], [6, 10]],
      [[11, -5], [12, -6], [12, -7], [13, -8], [14, -8], [15, -9], [16, -10]]
    ];
    /* a ground fissure: black inside, a stepped chrome lip, three hairlines */
    var crackSprite = function () {
      if (crackSp || !NEU.roomArt) return crackSp;
      crackSp = NEU.roomArt.sprite('vzs:crack', 36, 28, 18, 14, function (R) {
        var x, t, yc, y1, y2, hi, i, j;
        for (x = -16; x < 16; x++) {
          t = Math.round(0.5 + 3.2 * Math.sin(Math.PI * (x + 16.5) / 33));
          yc = Math.round(1.2 * Math.sin(x * 0.35));
          y1 = yc - t; y2 = yc + t;
          hi = ((x >> 2) & 1) === 1;
          if (t >= 2) R(x, y1 - 4, 1, 1, '#5A0C14');
          if (t >= 1) R(x, y1 - 3, 1, 1, '#B01018');
          R(x, y1 - 2, 1, 1, hi ? '#E04A4A' : '#B01018');
          R(x, y1 - 1, 1, 1, hi ? '#FFD0D4' : '#E04A4A');
          R(x, y1, 1, y2 - y1 + 1, '#000000');
          R(x, y2 + 1, 1, 1, '#B01018');
          if (t >= 1) R(x, y2 + 2, 1, 1, '#5A0C14');
        }
        for (i = 0; i < crackBr.length; i++) for (j = 0; j < crackBr[i].length; j++) R(crackBr[i][j][0], crackBr[i][j][1], 1, 1, j % 3 === 2 ? '#5A0C14' : '#B01018');
      });
      return crackSp;
    };
    NEU.engineKinds.kind('crack', {
      interactive: function () { return false; },
      draw: function (g, e, d) {
        var S = d.S || 1, x = d.sx, y = d.sy - 8 * S, now = d.now || 0, hold = crackReduced();
        var sp = crackSprite(), lk = NEU.engineLook, a, k, ph, sx;
        if (lk && lk.glow) {
          a = hold ? 0.2 : 0.15 + 0.05 * [0, 1, 2, 1][((now / 300) | 0) & 3];
          lk.glow(g, x, y, 20 * S, '#B01018', a);
        }
        if (sp) NEU.roomArt.blit(g, sp, { S: S, sx: x, sy: y });
        else { g.fillStyle = '#000000'; g.fillRect(x - 12 * S, y - 2 * S, 24 * S, 4 * S); g.fillStyle = '#E04A4A'; g.fillRect(x - 12 * S, y - 3 * S, 24 * S, S); }
        /* reduced motion: the glint stays where it is (phase 0), it does not flicker */
        for (k = 0; k < 2; k++) {
          ph = (((hold ? 0 : now) + k * 1000) % 2000) / 2000;
          if (ph > 0.3) continue;
          sx = (k ? 5 : -7) + ((ph * 20) | 0) * (k ? 1 : -1);
          g.fillStyle = ph < 0.15 ? '#FFD0D4' : '#E04A4A';
          g.fillRect(x + sx * S, y - (2 + ((ph * 60) | 0)) * S, 2 * S, S);
        }
      },
      drawPixi: function (root, e, d) {
        var S = d.S || 1, x = d.sx, y = d.sy - 8 * S, now = d.now || 0, hold = crackReduced();
        var sp = crackSprite(), lk = NEU.engineLook, a, k, ph, sx;
        if (lk && lk.glowPixi) {
          a = hold ? 0.2 : 0.15 + 0.05 * [0, 1, 2, 1][((now / 300) | 0) & 3];
          lk.glowPixi(root, x, y, 20 * S, '#B01018', a);
        }
        var g = lk.pixiContext(root, { prefix: 'engine/room/' });
        if (sp) NEU.roomArt.blit(g, sp, { S: S, sx: x, sy: y });
        else { g.fillStyle = '#000000'; g.fillRect(x - 12 * S, y - 2 * S, 24 * S, 4 * S); g.fillStyle = '#E04A4A'; g.fillRect(x - 12 * S, y - 3 * S, 24 * S, S); }
        for (k = 0; k < 2; k++) {
          ph = (((hold ? 0 : now) + k * 1000) % 2000) / 2000;
          if (ph > 0.3) continue;
          sx = (k ? 5 : -7) + ((ph * 20) | 0) * (k ? 1 : -1);
          g.fillStyle = ph < 0.15 ? '#FFD0D4' : '#E04A4A';
          g.fillRect(x + sx * S, y - (2 + ((ph * 60) | 0)) * S, 2 * S, S);
        }
      },
      width: function () { return 12; },
      light: function () { return { r: 28, col: '#E04A4A', glow: 0.28 }; }
    });
  }

  /* ══ A1 — where you arrive ═══════════════════════════════════════
     Deliberately small and almost empty. One route out, lit. The
     first thing a player does in an unfamiliar space is look for the
     exit, and finding it immediately is what buys patience for A2.

     LAYOUT. An oval clearing walled by black forest, one shaft of
     moonlight on the spot you wake in, a ring of pale stones, a fire
     somebody let go out. The lit path starts under your feet and runs
     east between two hedges into a tunnel of trees — the only lit thing
     in the room, so it is the only thing to do. Three lanterns hang
     along it ("somebody has lit a path"). The exit is the far end of
     that tunnel, IN the east wall: walk to the end of the light and you
     are through. Arriving back from A2 puts you one step inside it.
     After the TV is restored, a red-chrome crack stands on the lit
     path. Stepping on it opens the dungeon surface. The same flag
     puts a hooded figure on the cold campfire; they have no face,
     only two pale eyes, and one line about a painting. The list is a
     getter so the flag is read on each visit, not at load. */
  /* the root across the gap north of the campfire: it wants the axe, nothing else */
  function rootChop(c) {
    if (!c.has('axe')) {
      say(c, ['a root has grown across a gap in the trees.', 'it is thicker than your arm. something sharp would do.']);
      return;
    }
    c.flag('a1_root', 1);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('medium');
    say(c, ['you put the axe through the root. it gives.', 'behind it, a gap just wide enough.']);
  }
  function a1Entities() {
    var list: any = woodsLook(13).concat([
      { t: 'save', x: 6, y: 5 },
      { t: 'npc', x: 17, y: 6, colour: '#4A4560', skin: 'sign1', look: 'signpost', solid: true,
        lines: ['a signpost. the writing has run.',
                'you can make out one word. "ahead".'] } as any,
      { t: 'exit', x: 23, y: 7, to: 'a2_path', spawn: 'west', style: 'tunnel' } as any,
      { t: 'exit', x: 14, y: 2, to: 'a1_hollow', spawn: 'south', style: 'tunnel', locked: 'a1_root', run: rootChop } as any,
      P('moon', 10, 7),
      P('campfire', 13, 4, { solid: true }),
      P('lantern', 12, 6, { solid: true }), P('lantern', 16, 8, { solid: true }), P('lantern', 20, 5),
      P('oak', 4, 3), P('oak', 16, 2, { big: 1 }), P('pine', 7, 2, { h: 70 }), P('pine', 19, 4),
      P('dead', 21, 9), P('oak', 3, 9), P('pine', 18, 10, { h: 56 }), P('oak', 6, 11),
      P('stump', 4, 7, { solid: true }), P('rock', 15, 9, { solid: true }), P('ferns', 7, 9),
      P('shrooms', 4, 6), P('shrooms', 14, 3, { seed: 1 }), P('ferns', 12, 2), P('bush', 3, 5),
      P('bush', 22, 8), P('ferns', 9, 10)
    ]);
    if (NEU.save && NEU.save.flagged && NEU.save.flagged('tv_restored')) {
      list.push({ t: 'trigger', x: 0, y: 0, w: 24, h: 13, run: woodsCrackArm });
      list.push({ t: 'crack', x: 13, y: 7 });
      list.push({ t: 'trigger', x: 13, y: 7, run: woodsCrackOpen });
      list.push({ t: 'npc', x: 13, y: 5, colour: '#100E16', skin: 'hood', look: 'hood', who: 'narr', solid: true,
        run: function (c) {
          if (c.has('pkg_misleading')) {
            if (NEU.save) NEU.save.take('pkg_misleading');
            c.give('dad_card');
            c.flag('dad_door', 1);
            if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small');
            c.say(['he takes the package. the card he gives you has your dad\'s name on it.'], 'narr');
            return;
          }
          c.say(['* ...fogor something in the dungeon. behind a painting.'], 'narr');
        } });
    }
    return list;
  }
  /* The hooded figure: a bell of cloak in four tones, a warm rim on the
     fire side, a cool one from the moon, a black face with two eyes. */
  var HOOD_HW = [1, 2, 3, 4, 5, 5, 6, 6, 6, 6, 6, 6, 7, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9];
  var HOOD_SH = [4, 3, 3, 2, 2, 1, 1, 0, 0, 0, 0, 0];
  var hoodSp = [null, null];
  function hoodSprite(pose) {
    if (hoodSp[pose] || !NEU.roomArt) return hoodSp[pose];
    hoodSp[pose] = NEU.roomArt.sprite('vzs:hood' + pose, 28, 40, 14, 38, function (R) {
      var i, y, hw, cx, l, w, u, x, c, up;
      for (i = 0; i < 34; i++) {
        up = i < 14 ? pose : 0;
        hw = HOOD_HW[i];
        cx = i < HOOD_SH.length ? -HOOD_SH[i] : 0;
        l = cx - hw; w = hw * 2;
        if (i >= 31) {
          /* ragged hem */
          for (x = 0; x < w; x += 4) {
            if (i === 31 || (i === 32 && ((x >> 2) & 1) === 0) || (i === 33 && ((x >> 2) & 1) === 1)) R(l + x, -34 + i, Math.min(3, w - x), 1, '#08060C');
          }
          if (i === 31) R(l, -34 + i, w, 1, '#08060C');
          continue;
        }
        for (x = 0; x < w; x++) {
          u = x / w;
          c = u < 0.28 ? '#2A2436' : u < 0.5 ? '#1C1826' : u < 0.72 ? '#100E16' : '#08060C';
          if (i >= 16 && i < 31 && (x === ((w * 0.45) | 0) || x === ((w * 0.7) | 0))) c = x === ((w * 0.45) | 0) ? '#1C1826' : '#08060C';
          if (i >= 5 && x === 0) c = '#6A2A1A';
          if (i >= 5 && x === w - 1) c = '#3A4A6A';
          R(l + x, -34 + i - up, 1, 1, c);
          if (i === 13 && pose) R(l + x, -34 + i, 1, 1, c);
        }
      }
      R(-5, -34 + 6 - pose, 10, 1, '#2A2436');
      R(-4, -34 + 7 - pose, 8, 8, '#000000');
      R(-5, -34 + 8 - pose, 1, 6, '#1C1826'); R(4, -34 + 8 - pose, 1, 6, '#08060C');
    });
    return hoodSp[pose];
  }
  function hoodDraw(g, e, d) {
    var S = (d && d.S) || 1, x = d.sx, y = d.sy, now = d.now || 0, calmNow = crackReduced();
    var pose = calmNow ? 0 : (((now / 800) | 0) & 1), sp = hoodSprite(pose), lk = NEU.engineLook;
    try { g.imageSmoothingEnabled = false; } catch (err) {}
    if (lk && lk.shadow) lk.shadow(g, x, y, 20, S, 0.4);
    if (sp) NEU.roomArt.blit(g, sp, d);
    else { g.fillStyle = '#100E16'; g.fillRect(x - 9 * S, y - 34 * S, 18 * S, 34 * S); }
    if (!calmNow && (now % 4000) >= 3880) return;
    g.fillStyle = '#E4E0D4';
    g.fillRect(x - 3 * S, y + (-24 - pose) * S, 2 * S, 2 * S);
    g.fillRect(x + 1 * S, y + (-24 - pose) * S, 2 * S, 2 * S);
  }
  if (NEU.roomArt && NEU.roomArt.skins) {
    NEU.roomArt.skins.hood = { width: 0, draw: hoodDraw };
  }
  var A1 = {
    tileset: 'woods',
    tiles: [
      '########################',
      '########~~~~~~##########',
      '####~~~~......~~~~~~####',
      '###~~...........~~~~~###',
      '##~~.............~~~~~##',
      '##~...............~~~~##',
      '##~...............~~~~~#',
      '##~......,,,,,,,,,,,,,,#',
      '##~~..............~~~~~#',
      '###~~............~~~~###',
      '####~~~.........~~~~####',
      '######~~~~~~~~~~~~######',
      '########################'
    ].join('\n'),
    beams: [[10, 7, 110, 28]],
    mist: [9, 3],
    spawns: { default: { x: 10, y: 7, face: 'right' }, east: { x: 22, y: 7, face: 'left' },
              north: { x: 10, y: 3, face: 'down' } },
    get entities() { return a1Entities(); },
    onEnter: function () { crackLatched = false; }
  };

  /* ══ A2 — the long walk ══════════════════════════════════════════
     The first mushroom. You cannot take it and the game says why in
     one line, which is the entire setup for a payoff two hours away.

     THE TWO LIT PATHS MUST STAY JOINED AT BOTH ENDS. You arrive on the
     top path and the exit east is on the BOTTOM one, so the columns at
     x=1 and x=24 are the only reason this room can be finished at all.
     Between the two paths runs a black stream (row 5, solid water):
     it is what makes the walk long and it is never crossed — no bridge,
     on purpose, or the room stops being a walk. Without the end
     columns the two corridors never touch, and a player who walks east
     gets nothing — which is what shipped first and what the
     reachability proof in fixes8 now exists to catch.

     One cell wide and lit, same as the descents in A1, because A1
     already taught "lit ground is walkable" and this room should not
     have to teach it twice. They sit hard against the walls on purpose:
     hold right until you stop and you are standing in the gap, so the
     turn costs no aiming. The mushroom sits in a mossy hollow on the
     south bank under a patch of moonlight, so it is seen from the top
     path across the water long before you can reach it. */
  var A2 = {
    tileset: 'woods',
    tiles: [
      '##########################',
      '##~~~~~~~~~~~~~~~~~~~~~~##',
      '#~~..~~~~~..~~~~~~..~~~~~#',
      '#,,,,,,,,,,,,,,,,,,,,,,,,#',
      '#,~...~~~~~..~~~~~..~~~~,#',
      '#,wwwwwwwwwwwwwwwwwwwwww,#',
      '#,~~...~mm..~~~~~...~~~~,#',
      '#,,,,,,,,,,,,,,,,,,,,,,,,#',
      '#~~~~..~~~~~~~..~~~~~~~~~#',
      '##~~~~~~~~~~~~~~~~~~~~~~##',
      '##########################'
    ].join('\n'),
    beams: [[8, 6, 90, 18], [18, 2, 70, 16]],
    mist: [5, 8],
    spawns: { west: { x: 1, y: 3, face: 'right' }, east: { x: 24, y: 7, face: 'left' } },
    /* a flat stone on the south path with a purse of coins under it: one
       press, no puzzle. The claim keeps the flag the old log puzzle used. */
    entities: woodsLook(11).concat([
      { t: 'npc', x: 5, y: 7, colour: '#E4C46A', look: 'stone', run: function (c) {
        if (c.flagged('solved:a_woods')) { c.say(['the flat stone. nothing under it now.'], 'narr'); return; }
        c.markSolved('a_woods');
        if (NEU.save) NEU.save.addCoins(20);
        c.say(['a flat stone, and under it coins somebody spent a long time not spending.', 'you take them. the forest does not argue.'], 'narr');
      } } as any,
      { t: 'npc', x: 8, y: 6, colour: '#C4705F', mush: 'mush1', sheet: 'mushroom', solid: true,
        run: function (c) { NEU.chop && NEU.chop({ room: { id: 'a_woods' }, ents: c.ents, say: c.say, key: c.key }, 'mush1'); } } as any,
      { t: 'npc', x: 18, y: 2, colour: '#4A4560', skin: 'barktree', look: 'tree', solid: true,
        lines: ['the trees here have no bark on the north side.',
                'there is no north here.'] } as any,
      { t: 'exit', x: 25, y: 7, to: 'a3_fork', spawn: 'west', style: 'path' } as any,
      { t: 'exit', x: 0, y: 3, to: 'a1_clearing', spawn: 'east', style: 'tunnel' } as any,
      P('moon', 8, 6, { r: 40 }), P('moon', 18, 2, { r: 36 }),
      P('lantern', 4, 2, { solid: true }), P('lantern', 11, 4, { solid: true }), P('lantern', 10, 2),
      P('lantern', 5, 8, { solid: true }), P('lantern', 15, 8, { solid: true }), P('lantern', 21, 6),
      P('pine', 2, 1, { h: 60 }), P('oak', 7, 1), P('pine', 13, 1, { h: 72 }), P('oak', 22, 1, { big: 1 }),
      P('pine', 3, 9, { h: 46 }), P('oak', 10, 10, { h: 34, rx: 22, ry: 14 }), P('oak', 18, 10, { h: 36, rx: 24, ry: 15 }), P('pine', 23, 9, { h: 44 }),
      P('dead', 15, 4), P('log', 13, 5), P('rock', 3, 4, { solid: true }), P('rock', 21, 2, { solid: true }),
      P('stump', 12, 2, { solid: true }), P('shrooms', 10, 6), P('shrooms', 17, 6, { seed: 2 }),
      P('ferns', 5, 6), P('ferns', 20, 6), P('ferns', 8, 2), P('bush', 24, 2), P('ferns', 14, 8)
    ])
  };

  /* ══ A3 — the fork ═══════════════════════════════════════════════
     Left is the castle. Right is the altar room you cannot open yet,
     and it says so as a promise rather than a wall. The difference
     between "locked" and "not yet" is one line of dialogue and it is
     the difference between curiosity and annoyance.

     LAYOUT. The castle's curtain wall closes the whole north edge; its
     gate is the exit at (10,1), up three swept steps between two stone
     lanterns that someone keeps lit — the lit path runs straight to it.
     You arrive from the west on the same lit path. At the junction it
     turns north; the other branch carries on east as an unswept mossy
     track under fallen leaves, past the oldest tree in the wood, to an
     overgrown arch in the east edge (b7). Read at a glance: lit means
     expected, moss means "not swept in a long time". */
  var A3 = {
    tileset: 'woods',
    tiles: [
      '########################',
      '########################',
      '#~~~~~~~.,,,.~~~~~~~~~~#',
      '#~~~~~~..,,,..~~~~~~~~~#',
      '#~~~~.....,.....~~~~~~~#',
      '#~~.......,......T~~~~~#',
      '#~........,.......~~~~~#',
      '#,,,,,,,,,,mmmmmmmmmmmm#',
      '#~~.................mm~#',
      '#~~~~~...........~~~~~~#',
      '#~~~~~~~~~~~~~~~~~~~~~~#',
      '########################'
    ].join('\n'),
    beams: [[10, 4, 70, 30]],
    mist: [8],
    spawns: { west: { x: 1, y: 7, face: 'right' },
              castle: { x: 10, y: 2, face: 'down' },
              altar: { x: 22, y: 7, face: 'left' } },
    entities: woodsLook(12).concat([
      /* the fork's one secret: off either path, in the unswept south grass */
      { t: 'pickup', x: 15, y: 9, item: 'a3_lucky_coin', colour: '#FFD98A',
        lines: ['under the south grass, where nobody sweeps: one old coin, warm as if just dropped.',
                'you keep it. it does not explain itself.'] },
      { t: 'save', x: 5, y: 6 },
      { t: 'exit', x: 10, y: 1, to: 'b1_throne', spawn: 'south', style: 'stairs', dir: 'up' } as any,
      { t: 'exit', x: 23, y: 7, to: 'b7_altar', spawn: 'east', style: 'arch' } as any,
      { t: 'exit', x: 0, y: 7, to: 'a2_path', spawn: 'east', style: 'path' } as any,
      { t: 'npc', x: 11, y: 6, colour: '#8A8598', look: 'signpost', skin: 'signfork', solid: true,
        lines: function (s) {
          var l = s.flagged('witch_met')
            ? ['the left one goes up to her. you have been up it.',
               'the right one is still waiting for somebody to care about it.']
            : ['two ways. the left one has been swept.',
               'the right one has not been swept in a long time.'];
          return s.flagged('woods_hollow') ? l.concat(['far behind you, a tree knocks once. it is probably the wind.']) : l;
        } } as any,
      P('moon', 10, 4, { r: 50 }),
      P('toro', 8, 3, { solid: true }), P('toro', 12, 3, { solid: true }),
      P('oak', 17, 5, { big: 1, seed: 41 }),
      P('pine', 3, 2, { h: 50 }), P('oak', 6, 3), P('pine', 15, 3, { h: 66 }), P('oak', 21, 3),
      P('oak', 2, 9), P('pine', 6, 10, { h: 60 }), P('dead', 19, 9), P('oak', 13, 10), P('pine', 22, 10, { h: 50 }),
      P('menhir', 15, 8, { solid: true }), P('rock', 4, 8, { solid: true }), P('stump', 8, 9, { solid: true }),
      P('shrooms', 18, 6), P('shrooms', 7, 5, { seed: 3 }), P('ferns', 3, 5), P('ferns', 13, 9),
      P('bush', 21, 8), P('ferns', 16, 4)
    ])
  };

  /* E.merge (engine.js) builds a_woods' tiles, spawns, areas and aliases.
     Each source room is cropped to x0..x1 at (x, y), rows past 16 are
     clipped, and the A2/A3 seam's floor turns to path ('~'). Spawns are
     in a_woods coordinates. Entities stay a live getter below: A1's own
     list changes with save flags (the crack, the figure), so a copy taken
     once at load would go stale. */
  var WOODS_SEAM = [46, 47, 48, 46, 45, 47, 48, 46, 47, 45, 46, 48];   // rows 4..15, x 45..50
  var WOODS_SRC = [
    { id: 'a1_clearing', room: A1, x: 0, y: 0, x0: 0, x1: 22, spawn: 'a1_default',
      spawns: { a1_default: { x: 10, y: 7, face: 'right' }, a1_north: { x: 10, y: 3, face: 'down' }, a1_east: { x: 22, y: 7, face: 'left' },
                from_wex_woods_01: { x: 10, y: 2, face: 'down' }, a1_hollow_back: { x: 14, y: 3, face: 'down' } },
      spawnMap: { default: 'a1_default', north: 'a1_north', east: 'a1_east', hollow: 'a1_hollow_back' } },
    { id: 'a2_path', room: A2, x: 22, y: 4, x0: 1, x1: 24, spawn: 'a2_west',
      spawns: { a2_west: { x: 23, y: 7, face: 'right' }, a2_east: { x: 46, y: 11, face: 'left' } },
      spawnMap: { west: 'a2_west', east: 'a2_east' } },
    { id: 'a3_fork', room: A3, x: 46, y: 4, x0: 1, x1: 23, spawn: 'a3_west',
      spawns: { a3_west: { x: 47, y: 11, face: 'right' }, castle: { x: 56, y: 6, face: 'down' }, altar: { x: 68, y: 11, face: 'left' } },
      spawnMap: { west: 'a3_west', castle: 'castle', altar: 'altar' } }
  ];
  function woodsArea(s) {
    var g = s.room.tiles.split('\n').slice(0, 16 - s.y), rows = [], spawns = {}, j, i, y, wx, ch, k, ox = s.x + s.x0;
    for (j = 0; j < g.length; j++) {
      y = s.y + j; ch = g[j].substring(s.x0, s.x1 + 1).split('');
      for (i = 0; i < ch.length; i++) {
        wx = ox + i;
        if (y >= 4 && wx >= 45 && wx <= 50 && ch[i] === '.' && wx <= WOODS_SEAM[y - 4]) ch[i] = '~';
      }
      rows.push(ch.join(''));
    }
    for (k in s.spawns) spawns[k] = { x: s.spawns[k].x - ox, y: s.spawns[k].y - s.y, face: s.spawns[k].face };
    var def: any = { id: s.id, x: ox, y: s.y, tiles: rows.join('\n'), spawns: spawns, spawn: s.spawn, spawnMap: s.spawnMap };
    if (s.room.onEnter) def.onEnter = s.room.onEnter;
    return def;
  }
  function mergeWoodsEntities(room, id, dx, dy) {
    var entities = room.entities || [], out: any = [], i, e, copy;
    for (i = 0; i < entities.length; i++) {
      e = entities[i];
      if (e.t === 'woodsfloor' || e.t === 'woodsfx' ||
          (e.t === 'exit' && (e.to === 'a1_clearing' || e.to === 'a2_path' || e.to === 'a3_fork'))) continue;
      copy = {};
      for (var k in e) copy[k] = e[k];
      copy.origin = { room: id, x: e.x, y: e.y };
      copy.x += dx; copy.y += dy;
      out.push(copy);
    }
    return out;
  }
  function mergeBeams(room, dx, dy) {
    return room.beams.map(function (b) { return [b[0] + dx, b[1] + dy, b[2], b[3]]; });
  }
  function mergeMist(room, dx, dy, x0, x1) {
    return room.mist.map(function (y) { return { y: dy + y, x0: dx + x0, x1: dx + x1 }; });
  }
  var WOODS = E.merge('a_woods', WOODS_SRC.map(woodsArea), { tileset: 'woods', extra: {
    beams: mergeBeams(A1, 0, 0).concat(mergeBeams(A2, 22, 4), mergeBeams(A3, 46, 4)),
    mist: mergeMist(A1, 0, 0, 0, 22).concat(mergeMist(A2, 22, 4, 1, 24), mergeMist(A3, 46, 4, 1, 23))
  } });
  Object.defineProperty(WOODS, 'entities', { enumerable: true, configurable: true, get: function () {
    var out = woodsLook(16)
      .concat(mergeWoodsEntities(A1, 'a1_clearing', 0, 0), mergeWoodsEntities(A2, 'a2_path', 22, 4), mergeWoodsEntities(A3, 'a3_fork', 46, 4));
    out.push(P('oak', 20, 6, { big: 1, rx: 18, solid: true }), P('oak', 25, 8, { big: 1, rx: 18, solid: true }), P('oak', 44, 10, { big: 1, rx: 18, solid: true }), P('oak', 47, 6, { big: 1, solid: true }), P('oak', 49, 12, { big: 1, rx: 18, solid: true }));
    out.push({ t: 'exit', x: 10, y: 1, to: 'wex_woods_01', spawn: 'from_forest_trail', style: 'tunnel' } as any);
    /* R1/R5 (WO-RWK-WOODS): two more things to look at and one to knock on, one per old area, on the existing bark-tree skin. */
    out.push({ t: 'npc', x: 27, y: 8, colour: '#4A4560', skin: 'barktree', look: 'tree', solid: true,
      lines: ['the rings on this one are counted wrong.', 'it keeps a tally of something else.'] } as any);
    out.push({ t: 'npc', x: 52, y: 8, colour: '#4A4560', skin: 'barktree', look: 'tree', solid: true,
      lines: ['someone leaned here a long time ago.', 'the shape of them is still the only dry spot.'] } as any);
    out.push({ t: 'npc', x: 5, y: 9, colour: '#4A4560', skin: 'barktree', look: 'tree', secret: 'woods_hollow', solid: true,
      run: function (c) {
        if (c.flagged('woods_hollow')) { c.say(['the hollow is empty now.'], 'narr'); return; }
        c.flag('woods_hollow', 1);
        if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        c.say(['you knock. it knocks back, once, a little late.'], 'narr');
      } } as any);
    if (NEU.save && (NEU.save.has('mush1') || NEU.save.flagged('gone:a2_path:mush1'))) {
      return out.filter(function (e: any) { return e.mush !== 'mush1'; });
    }
    return out;
  } });

  /* ── the castle's look ─────────────────────────────────────────────
     Same contract as the woods: one `castlefloor` (js/act4/look-castle.js
     paints the whole room from its grid once — flagstones, the tall
     north wall and everything hung on it), one `castlefx` on the bottom
     row for window light (`shafts`), and `castleprop`s with a `v`.
     Logic-bearing things keep their engine kind and only carry a `skin`.
     Every castle room has a TWO-row north wall: the second row is the
     wall's face, tall enough to hang a window on. */
  function Q(v, x, y, extra?) {
    var e = { t: 'castleprop', v: v, x: x, y: y };
    for (var k in extra || {}) e[k] = extra[k];
    return e;
  }
  function castleLook(h) {
    return [{ t: 'castlefloor', x: 0, y: 0 }, { t: 'castlefx', x: 0, y: h - 1, roomSpan: true }];
  }
  function columns(xy, extra?) {
    var out = [];
    for (var i = 0; i + 1 < xy.length; i += 2) out.push(Q('column', xy[i], xy[i + 1], extra));
    return out;
  }
  /* Flavour-only inspectables (R1/R4). Each has its own line and a castle
     skin from look-castle.js. None owns an item, a flag or a door, and
     none is solid: the castle's one-cell corridors must stay walkable. */
  function inspect(v, x, y, lines) {
    /* `look` is the engine's figure key; `skin` is the castle's art. */
    return { t: 'npc', textlessCue: 'eyes', skin: v, look: v === 'statue' ? 'stone' : v, x: x, y: y, lines: lines };
  }
  /* R5: something you notice by knocking. The first look spends the flag
     and says what is there; later looks are shorter and quieter. */
  function hollow(x, y, key, found, after) {
    return { t: 'npc', skin: 'statue', look: 'stone', x: x, y: y, secret: key,
      run: function (c) {
        if (c.flagged(key)) { c.say([after], 'narr'); return; }
        c.flag(key, 1);
        if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        c.say(found, 'narr');
      } };
  }

  /* ══ B1 — the throne room ════════════════════════════════════════
     The lie is here, and so is the evidence against it.

     LAYOUT. A nave, deliberately too big for one person: you come in
     through the arch in the south wall onto a crimson runner that runs
     the whole length of the hall to a raised dais. Five columns a side.
     Three windows of moonlight — a rose window over the dais and a lancet
     either side — throw shafts down the hall; candelabras burn on the
     dais corners. On the dais, TWO thrones. The second one is never
     pointed at, but the dust in this room has one line of footprints in
     it, and it leads to that throne, not to hers. The door she means is
     in the east wall, between the columns, and it stays shut until she
     has finished talking. */
  /* the soot between the thrones: a zero is cut under it. Only the grave nova burns it clean, once. */
  function throneZero(c) {
    if (c.flagged('throne_zero')) { say(c, ['a 0, cut into the stone. older than the thrones.']); return; }
    if (!c.has('nova')) { say(c, ['the stone between the thrones is scorched black.', 'whatever burned here burned hot.']); return; }
    c.flag('throne_zero', 1);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#B892FF' });
    say(c, ['you let the grave nova go against the soot.', 'it peels away. cut deep underneath: 0.']);
  }
  E.register('b1_throne', {
    tileset: 'castle',
    tiles: [
      '#######################',
      '#######################',
      '#.....DDDDDDDDDDD.....#',
      '#.|...DDDDDDDDDDD...|.#',
      '#.....dddd___dddd.....#',
      '#.|.......___.......|.#',
      '#.........___.........#',
      '#.|.......___.......|.#',
      '#.........___.........#',
      '#.|.......___.......|.#',
      '#.........___.........#',
      '#.|.......___.......|.#',
      '#.........___.........#',
      '#######################'
    ].join('\n'),
    shafts: [[4, 90, 16, 0.32], [18, 90, 16, -0.32], [11, 110, 26, 0]],
    shade: 0.55,
    spawns: { south: { x: 11, y: 12, face: 'up' }, north: { x: 21, y: 8, face: 'left' } },
    entities: castleLook(14).concat([
      { t: 'exit', x: 11, y: 13, to: 'a_woods', spawn: 'castle', style: 'arch' } as any,
      Q('throne', 9, 2, { solid: true }),
      /* the second throne. never pointed at — but it is a seat:
         interact sits, any move key stands. */
      { t: 'npc', x: 13, y: 2, colour: '#3A2140', look: 'throne', skin: 'throne2', solid: true,
        lines: function (s) {
          return s.flagged('witch_met')
            ? ['the second throne has been sat in. she is not a good guest.',
               'the cushion has not been plumped since.']
            : ['a second throne, beside the first.',
               'the dust on it has been disturbed recently.'];
        },
        run: function (c) {
          var es = c.ents(), self = null, i;
          for (i = 0; i < es.length; i++)
            if (es[i].t === 'npc' && es[i].x === 13 && es[i].y === 2) self = es[i];
          if (!self || !c.sit(self)) return;      /* already seated: stands up */
          if (!c.flagged('throne2_sit')) c.say(self.lines(c), 'narr');
          if (NEU.save) NEU.save.flag('throne2_sit', 1);
        } },
      { t: 'npc', x: 11, y: 1, colour: '#2A2030', look: 'inscription', skin: 'scorch', run: throneZero } as any,
      { t: 'npc', x: 9, y: 3, colour: '#C2405F', key: 'witch', skin: 'witchcast', solid: true,
        lines: ['...'],
        run: function (c) { witchTalk(c); } } as any,
      { t: 'exit', x: 22, y: 8, to: 'b2_blocks', spawn: 'west', style: 'door', via: 'door' } as any,
      Q('candelabra', 6, 3, { solid: true }), Q('candelabra', 16, 3, { solid: true }),
      Q('sconce', 7, 1), Q('sconce', 15, 1),
      Q('armour', 1, 12, { solid: true }), Q('armour', 21, 12, { solid: true }),
      Q('glow', 4, 5, { r: 50 }), Q('glow', 18, 5, { r: 50 }), Q('glow', 11, 7, { r: 64 }),
      Q('glow', 11, 3, { r: 54, col: '#FFC873', g: 0.08 }), Q('glow', 11, 10, { r: 50, col: '#FFC873', g: 0.05 }),
      Q('glow', 19, 7, { r: 46, col: '#9A7AE0', g: 0.07 }),
      Q('statue', 5, 4, { solid: true }), Q('statue', 17, 4, { solid: true }),
      Q('urn', 4, 11, { solid: true }), Q('urn', 18, 11, { solid: true }),
      Q('bones', 3, 10), Q('rubble', 20, 10),
      Q('candles', 7, 12, { solid: true }), Q('candles', 15, 12, { solid: true, seed: 1 }),
      Q('candles', 4, 12, { solid: true, seed: 2 }), Q('candles', 18, 12, { solid: true, seed: 3 }),
      inspect('banner', 6, 8, ['a banner. the crest is a teapot.',
                                'nobody in the castle will explain the teapot.']),
      inspect('bookshelf', 17, 8, ['a shelf: "Proper Grave Care", "Proper Grave Care, Again",',
                                    '"Proper Grave Care: The Earlier Years".',
                                    'the castle takes its graves seriously.']),
      inspect('statue', 8, 10, ['a stone knight with a point-down sword.',
                                 'the nose is polished. somebody has been asking it for luck for a very long time.'])
    ]).concat(columns([2, 3, 2, 5, 2, 7, 2, 9, 2, 11, 20, 3, 20, 5, 20, 7, 20, 9, 20, 11]))
  } as any);

  var witchLines = [
    ["oh good. someone came.", 'witch'],
    ["there is a thing in the back of my castle and it will not leave.", 'witch'],
    ["small. loud. very rude about it.", 'witch'],
    ["the rooms between here and there are quiet. nothing in your way.", 'witch'],
    ["go on. the door is open.", 'witch']
  ];

  /* She talks when you press Z on her, one line a press, and nothing waits
     on it: the east door is open from the start. The last line only
     records that you heard her out (witch_met, the a4_witch objective). */
  function witchTalk(c) {
    var n = NEU.save ? (NEU.save.flag('witch_talks') || 0) : 0;
    if (n >= witchLines.length) {
      c.say(c.flagged('b6_hollow')
        ? ["it is through there. i will wait here.", "you found my hollow knight. it has no biscuit tin. i have checked."]
        : ["it is through there. i will wait here.", "i am very good at waiting."], 'witch');
      return;
    }
    c.say([witchLines[n][0]], 'witch');
    if (NEU.save) NEU.save.flag('witch_talks', n + 1);
    if (n + 1 >= witchLines.length) {
      c.flag('witch_met', 1);
      if (NEU.quest) NEU.quest.mark('a4_witch');
    }
  }

  /* ══ B2 — the scriptorium ═════════════════════════════════════════
     Nothing to solve. A dim reading room with one way through: the west
     arch back to the throne room, the flush door east. Urns, books,
     candles and a mended banner; the lanes of '=' on the floor are just
     where people used to walk. */
  E.register('b2_blocks', {
    tileset: 'castle',
    tiles: [
      '#####################',
      '#####################',
      '#...................#',
      '#.|...............|.#',
      '#.....=.......=.....#',
      '#.....=.......=.....#',
      '#,,,,,,,,,,,,,,,,,,,#',
      '#.....=...=...=.....#',
      '#.|...............|.#',
      '#...................#',
      '#...................#',
      '#####################'
    ].join('\n'),
    shafts: [[10, 60, 30, 0, '#D8C8FF']],
    shade: 0.5,
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 19, y: 6, face: 'left' } },
    entities: castleLook(12).concat([
      { t: 'exit', x: 20, y: 6, to: 'b3_braziers', spawn: 'west', style: 'door' } as any,
      { t: 'exit', x: 0, y: 6, to: 'b1_throne', spawn: 'north', style: 'arch', via: 'door' } as any,
      Q('urn', 4, 2, { solid: true }), Q('urn', 16, 2, { solid: true }),
      Q('candelabra', 4, 9, { solid: true }), Q('candelabra', 16, 9, { solid: true }),
      Q('books', 1, 10, { solid: true }), Q('books', 19, 10, { solid: true }),
      Q('sconce', 3, 1), Q('sconce', 17, 1),
      Q('candles', 10, 10, { solid: true }), Q('rubble', 18, 4),
      Q('glow', 10, 4, { r: 72, col: '#D8C8FF', g: 0.08 }),
      inspect('banner', 3, 3, ['a banner of a bowl and a flame.',
                                'it has been mended so often the bowl is now mostly flame.'])
    ]).concat(columns([2, 3, 18, 3, 2, 8, 18, 8]))
  });

  /* ══ B3 — the fire temple ═════════════════════════════════════════
     Four bronze braziers on round daises, all lit, and the ember trench
     below the walkway burning end to end. Nothing to light. */
  E.register('b3_braziers', {
    tileset: 'castle',
    tiles: [
      '#######################',
      '#######################',
      '#.....................#',
      '#.....................#',
      '#.....................#',
      '#.....................#',
      '#,,,,,,,,,,,,,,,,,,,,,#',
      '#.....................#',
      '#..|...............|..#',
      '#..LLLLLLLLLLLLLLLLL..#',
      '#.....................#',
      '#######################'
    ].join('\n'),
    shade: 0.3,
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 21, y: 6, face: 'left' } },
    entities: castleLook(12).concat([
      { t: 'brazier', x: 5, y: 4, n: 0, skin: 'brazier', lamp: 34, solid: true, lit: true } as any,
      { t: 'brazier', x: 9, y: 4, n: 1, skin: 'brazier', lamp: 34, solid: true, lit: true } as any,
      { t: 'brazier', x: 13, y: 4, n: 2, skin: 'brazier', lamp: 34, solid: true, lit: true } as any,
      { t: 'brazier', x: 17, y: 4, n: 3, skin: 'brazier', lamp: 34, solid: true, lit: true } as any,
      { t: 'npc', x: 21, y: 3, colour: '#4A4560', look: 'inscription', skin: 'plaque', lamp: 30,
        lines: ['a plaque. four notches, worn smooth by hands.',
                'all four braziers are lit. somebody keeps them that way.'] } as any,
      { t: 'exit', x: 22, y: 6, to: 'b4_ice', spawn: 'west', style: 'gate' } as any,
      { t: 'exit', x: 0, y: 6, to: 'b2_blocks', spawn: 'east', style: 'curtain' } as any,
      Q('sconce', 2, 1), Q('sconce', 20, 1),
      Q('urn', 1, 10, { solid: true }), Q('urn', 21, 10, { solid: true }),
      Q('rubble', 11, 10), Q('bones', 7, 10, { seed: 1 }),
      inspect('banner', 11, 2, ['a banner with four flames on it, all of them lit.',
                                 'somebody has numbered the hems. the numbers do not match the flames.'])
    ]).concat(columns([3, 8, 19, 8]))
  });

  /* ══ B4 — the frozen cloister ═════════════════════════════════════
     A frozen pool in the middle, flagstones all the way round it. The
     pool is scenery: the walk from the west arch to the east door runs
     along the north and south edges and never needs the ice. */
  E.register('b4_ice', {
    tileset: 'castle',
    tiles: [
      '####################',
      '####################',
      '#..................#',
      '#..iiiiiiiiiiiiii..#',
      '#..iii|iiii|iiiii..#',
      '#..iii|iiii|iiiii..#',
      '#..iii|iiii|iiiii..#',
      '#..iii|iiii|iiiii..#',
      '#..iiiiiiiiiiiiii..#',
      '#..................#',
      '#..................#',
      '####################'
    ].join('\n'),
    shafts: [[3, 80, 14, 0.25, '#CFE8FF'], [16, 80, 14, -0.25, '#CFE8FF']],
    shade: 0.35,
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 18, y: 6, face: 'left' } },
    entities: castleLook(12).concat([
      { t: 'exit', x: 19, y: 6, to: 'b5_two', spawn: 'west', style: 'door' } as any,
      { t: 'exit', x: 0, y: 6, to: 'b3_braziers', spawn: 'east', style: 'arch', via: 'door' } as any,
      Q('statue', 9, 5, { frozen: true, solid: true }),
      Q('glow', 3, 4, { r: 46, col: '#BFE0FF' }), Q('glow', 16, 4, { r: 46, col: '#BFE0FF' }),
      Q('sconce', 9, 1), Q('armour', 1, 2, { solid: true }), Q('armour', 18, 10, { solid: true }),
      Q('rubble', 2, 10),
      inspect('banner', 10, 2, ['a hunter\'s banner, stiff with frost.',
                                 'the animal on it has been reversed by the cold. it looks worried.']),
      inspect('statue', 17, 4, ['a frozen knight, caught mid-salute.',
                                 'the ice has kept him perfectly, which is more than can be said for the salute.']),
      inspect('plaque', 16, 2, ['a brass plaque, iced over.',
                                 '"THE LAKE IS NOT A ROAD." somebody has scratched',
                                 '"not with that attitude" underneath.'])
    ])
  });

  /* ══ B5 — the gallery of mirrors ══════════════════════════════════
     A long gilt mirror in the middle of the north wall, four dull ones
     either side, two of them cracked. The two settings in the floor are
     only brass. Walk through. */
  E.register('b5_two', {
    tileset: 'castle',
    tiles: [
      '#####################',
      '#####################',
      '#...................#',
      '#..|.............|..#',
      '#...................#',
      '#....P.........P....#',
      '#...................#',
      '#...................#',
      '#,,,,,,,,,,,,,,,,,,,#',
      '#...................#',
      '#...................#',
      '#####################'
    ].join('\n'),
    shafts: [[10, 70, 20, 0, '#DCE8FF']],
    shade: 0.42,
    spawns: { west: { x: 1, y: 8, face: 'right' }, east: { x: 19, y: 8, face: 'left' } },
    entities: castleLook(12).concat([
      { t: 'npc', x: 10, y: 1, colour: '#8A8598', mirror: true, skin: 'mirror',
        lines: ['a big gilt mirror. it shows the room, and you in it.',
                'it holds still. it is very pleased with itself.'] } as any,
      { t: 'exit', x: 20, y: 8, to: 'b6_dark', spawn: 'west', style: 'door' } as any,
      { t: 'exit', x: 0, y: 8, to: 'b4_ice', spawn: 'east', style: 'curtain' } as any,
      Q('candelabra', 7, 3, { solid: true }), Q('candelabra', 13, 3, { solid: true }),
      Q('sconce', 1, 1), Q('sconce', 19, 1),
      Q('armour', 1, 10, { solid: true }), Q('armour', 19, 10, { solid: true }),
      Q('candles', 10, 10, { solid: true }),
      inspect('banner', 3, 5, ['a banner showing a mirror reflecting a smaller mirror.',
                                'the smaller mirror is reflecting a smaller banner. it goes on for a while.'])
    ]).concat(columns([3, 3, 17, 3]))
  });

  /* ══ B6 — the crypt ═══════════════════════════════════════════════
     Six sealed niches with a sarcophagus in each, cobwebs in every
     corner, and one cross-corridor through the middle. The three
     lanterns along it are lit. */
  function lantern(x, y, n) {
    return { t: 'npc', x: x, y: y, colour: '#E4C46A', lantern: true, n: n, lit: true, skin: 'lantern', look: 'lamp',
      lines: ['a lantern, lit.', 'somebody keeps it that way.'] } as any;
  }
  E.register('b6_dark', {
    tileset: 'castle',
    tiles: [
      '####################',
      '####################',
      '#..................#',
      '#.####.######.####.#',
      '#.#..#.#....#.#..#.#',
      '#.#..#.#....#.#..#.#',
      '#................,,#',
      '#.#..#.#....#.#..#.#',
      '#.#..#.#....#.#..#.#',
      '#.####.######.####.#',
      '#..................#',
      '####################'
    ].join('\n'),
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 18, y: 6, face: 'left' },
              default: { x: 1, y: 6, face: 'right' } },
    entities: castleLook(12).concat([
      { t: 'exit', x: 19, y: 6, to: 'b7_altar', spawn: 'west', style: 'gate' } as any,
      { t: 'exit', x: 0, y: 6, to: 'b5_two', spawn: 'east', style: 'arch', via: 'door' } as any,
      Q('bones', 6, 2), Q('bones', 13, 10, { seed: 1 }), Q('rubble', 18, 2), Q('bones', 1, 10),
      Q('candles', 6, 10), Q('rubble', 1, 2),
      lantern(3, 2, 0), lantern(10, 2, 1), lantern(16, 10, 2),
      hollow(16, 2, 'b6_hollow',
        ['this stone knight sounds hollow when you knock.',
         'inside: a note. "do not tell the others about the biscuit tin."',
         'there is no biscuit tin.'],
        'the hollow knight. still empty, still smug.')
    ])
  } as any);

  /* ══ B7 — the altar ══════════════════════════════════════════════
     Reachable from the fork long before it is useful. Going out of
     your way early and being told "not yet, and here is exactly what
     it wants" is how a player builds a mental map.

     LAYOUT. A cross-shaped chapel with a door in every wall, so the room
     is a hub you can read: east, the overgrown arch back to the fork
     (roots have come in through the wall after you); north, the stairs
     down to the hall at the back (barred until the dark room is lit);
     west, the gate from the dark room (barred from that side too);
     south, nothing — until the ashes go in and the fire door opens in
     the south wall. The altar stands on its plinth in the middle of an
     old ash circle, ringed with candles; the lit path is a cross through
     it. Show the doors you did not earn: all four are visible from the
     moment you walk in. The second mushroom grows out of a crack in the
     south-east corner, in plain sight, out of reach of anything you
     have yet. */

  /* the seal in the floor north of the altar is open from the start:
     look-castle.js draws it from this state, and the hatch below takes
     you down to the summoning hall */
  var SEAL_OPEN = { t: 2300, phase: 'open', open: true, glow: 0, embers: 0, kick: 0, bars: 1, halves: 4, dust: 0 };

  /* the free pile of coins in the ash circle: one claim, kept in the same
     flag the old altar puzzle used, so a save that already took it cannot
     take it twice */
  function b7Coins(c) {
    if (c.flagged('solved:b7_altar')) { say(c, ['the ash circle is empty. somebody was thorough.']); return; }
    c.markSolved('b7_altar');
    if (NEU.save) NEU.save.addCoins(30);
    say(c, ['somebody left coins in the ash circle. you take them. the chapel does not argue.']);
  }

  E.register('b7_altar', {
    tileset: 'castle',
    tiles: [
      '#######################',
      '#######################',
      '#.........,,,.........#',
      '#..|......,,,......|..#',
      '#.........,,,.........#',
      '#.....................#',
      '#,,,,,,,,.AAA.,,,,,,,,#',
      '#.........AAA.........#',
      '#.....................#',
      '#..|......,,,......|..#',
      '#.........,,,.........#',
      '#.........,,,.........#',
      '#######################'
    ].join('\n'),
    shafts: [[2, 70, 12, 0.3, '#CFE0FF'], [20, 70, 12, -0.3, '#CFE0FF']],
    shade: 0.55,
    spawns: { east: { x: 21, y: 6, face: 'left' }, north: { x: 13, y: 3, face: 'down' },
              west: { x: 1, y: 6, face: 'right' },
              fire: { x: 11, y: 11, face: 'up' } },
    entities: castleLook(13).concat([
      { t: 'brazier', x: 4, y: 2, n: 0, lit: true },
      { t: 'brazier', x: 9, y: 2, n: 1, lit: true },
      { t: 'brazier', x: 14, y: 2, n: 2, lit: true },
      { t: 'npc', x: 8, y: 10, colour: '#E4C46A', look: 'stone', run: b7Coins } as any,
      { t: 'save', x: 4, y: 10 },
      { t: 'altar', x: 11, y: 7, needs: 'ashes', gives: 'firedoor', skin: 'altar', solid: true,
        empty: ['a stone bowl on a stone plinth.',
                'there is a ring of ash in it that has been there long enough to be part of the stone.',
                'it wants more. it is fairly clear about that.'],
        lines: ['you tip the ashes in.',
                'the bowl takes them without a sound, which is worse than a sound.',
                'a door opens in the south wall. it is on fire. it does not seem bothered.'] } as any,
      { t: 'npc', x: 19, y: 10, colour: '#C4705F', mush: 'mush2', sheet: 'mushroom',
        run: function (c) { NEU.chop && NEU.chop(c, 'mush2'); } } as any,
      { t: 'exit', x: 22, y: 6, to: 'a_woods', spawn: 'altar', style: 'arch', via: 'slide' } as any,
      /* The way down is a seal in the floor, not a stair in the wall.
         Open from the start (see trapState). */
      { t: 'exit', x: 11, y: 3, to: 'b8_arena', spawn: 'drop', style: 'hatch', walk: false, label: 'seal' },
      { t: 'exit', x: 0, y: 6, to: 'b6_dark', spawn: 'east', style: 'door' } as any,
      /* The fire door. It does not exist until the ashes go in, and it
         is drawn burning so it cannot be mistaken for the other
         exits in a room that already has three. */
      { t: 'exit', x: 11, y: 12, to: 'd1_street', spawn: 'fire', locked: 'firedoor',
        sheet: 'firedoor', style: 'portal', via: 'portal:fire',
        lines: ['the south wall is a wall.'] },
      Q('candles', 9, 5, { solid: true }), Q('candles', 13, 5, { solid: true, seed: 1 }),
      Q('candles', 9, 8, { solid: true, seed: 1 }), Q('candles', 13, 8, { solid: true }),
      Q('candelabra', 6, 4, { solid: true }), Q('candelabra', 16, 4, { solid: true }),
      Q('sconce', 8, 1), Q('sconce', 14, 1),
      Q('glow', 2, 4, { r: 40, col: '#BFD3FF' }), Q('glow', 20, 4, { r: 40, col: '#BFD3FF' }),
      Q('bones', 17, 11), Q('urn', 1, 2, { solid: true }), Q('urn', 21, 2, { solid: true })
    ]).concat(columns([3, 3, 19, 3, 3, 9, 19, 9])),
    trapState: function () { return SEAL_OPEN; }
  } as any);

  /* ══ B8 — the door at the back ═══════════════════════════════════
     A point of no return that says so, and lets you leave. Warning
     someone and then not honouring the warning is worse than no
     warning at all. */
  E.register('b8_arena', {
    tileset: 'castle',
    /* Reworked 2026-10 as a summoning hall (js/act4/summon.js draws and
       runs it). The altar stands on the solid '+' block in the middle and
       the lit path runs from the door to the one cell in front of it
       (10,7), so the room says where to go without a word. The old
       trigger once sat sealed inside its own frame (reach.mjs
       untouchable); everything here is reachable and nothing blocks the
       path. 2026-11: a two-row north wall like every other castle room
       (the wall's face carries her sigil, the banners and the plaques),
       and the whole floor is one baked `scalfloor v:'hall'`. */
    tiles: [
      '#####################',
      '#####################',
      '#..|.............|..#',
      '#...................#',
      '#...................#',
      '#........+++........#',
      '#........+++........#',
      '#,,,,,,,,,,.........#',
      '#...................#',
      '#...................#',
      '#..|.............|..#',
      '#...................#',
      '#####################'
    ].join('\n'),
    spawns: { west: { x: 1, y: 7, face: 'right' },
              drop: { x: 2, y: 7, face: 'right' } },
    entities: [
      /* the hall itself — floor, walls, sigil, gutters — FIRST: floor
         decals draw in list order, and everything else sits on it */
      { t: 'scalfloor', v: 'hall', x: 0, y: 0 },
      { t: 'save', x: 2, y: 9 },
      /* floor paint: the hex circle and the bloodstone cracks */
      { t: 'scalfloor', v: 'circle', x: 10, y: 6 },
      { t: 'scalfloor', v: 'cracks', x: 6, y: 10 },
      { t: 'scalfloor', v: 'cracks', x: 15, y: 6 },
      { t: 'scalfloor', v: 'cracks', x: 13, y: 10 },
      { t: 'scalfloor', v: 'cracks', x: 4, y: 5 },
      /* The altar. Pressing it is the summoning (NEU.summon); without
         the summon module it falls back to the old door-into-the-fight. */
      { t: 'scalprop', v: 'altar', summon: true, x: 10, y: 6, colour: '#C2405F',
        run: function (c) { if (NEU.summon) NEU.summon.start(c); else enterArena(c); } },
      /* six vents on the circle's points: the brimstone pillars */
      { t: 'scalprop', v: 'vent', n: 0, x: 10, y: 2 },
      { t: 'scalprop', v: 'vent', n: 1, x: 14, y: 4 },
      { t: 'scalprop', v: 'vent', n: 2, x: 14, y: 8 },
      { t: 'scalprop', v: 'vent', n: 3, x: 10, y: 10 },
      { t: 'scalprop', v: 'vent', n: 4, x: 6, y: 8 },
      { t: 'scalprop', v: 'vent', n: 5, x: 6, y: 4 },
      /* broken columns, standing on the '|' tiles */
      { t: 'scalprop', v: 'pillar', x: 3, y: 2, h: 34 },
      { t: 'scalprop', v: 'pillar', x: 17, y: 2, h: 22 },
      { t: 'scalprop', v: 'pillar', x: 3, y: 10, h: 18 },
      { t: 'scalprop', v: 'pillar', x: 17, y: 10, h: 30 },
      { t: 'scalprop', v: 'brazier', x: 6, y: 2, solid: true },
      { t: 'scalprop', v: 'brazier', x: 14, y: 2, solid: true },
      { t: 'scalprop', v: 'brazier', x: 5, y: 11, solid: true },
      { t: 'scalprop', v: 'brazier', x: 15, y: 11, solid: true },
      { t: 'scalprop', v: 'sconce', x: 2, y: 1 },
      { t: 'scalprop', v: 'sconce', x: 18, y: 1 },
      /* chains from the vault (they hang from world y 0; `y` is only
         where they sort), one with a gibbet that still has someone in it */
      { t: 'scalprop', v: 'chain', x: 8, y: 2, len: 44 },
      { t: 'scalprop', v: 'chain', x: 12, y: 3, len: 38, cage: true },
      { t: 'scalprop', v: 'chain', x: 1, y: 1, len: 24 },
      { t: 'scalprop', v: 'chain', x: 19, y: 1, len: 28 },
      { t: 'scalprop', v: 'skulls', x: 1, y: 11 },
      { t: 'scalprop', v: 'skulls', x: 19, y: 11, candle: true },
      { t: 'scalprop', v: 'skulls', x: 19, y: 5 },
      { t: 'scalprop', v: 'skulls', x: 9, y: 11, candle: true },
      { t: 'scalprop', v: 'skulls', x: 2, y: 3 },
      /* the lore, on the north wall either side of her sigil (the brass
         is painted into the wall; these are what you press Z at) */
      { t: 'scalprop', v: 'plaque', x: 7, y: 1,
        run: function (c) {
          say(c, ['a brass plaque, warm to the touch.',
                  '"here the witch was bound, and here she was not."',
                  '"do not light the circle. she does not need the help."']);
        } },
      { t: 'scalprop', v: 'plaque', x: 13, y: 1,
        run: function (c) {
          say(c, ['someone has scratched under the plaque with a knife.',
                  '"everyone who came down here was the strongest person they knew."',
                  'there are a lot of skulls in this room.']);
        } },
      /* back up the stairs you came down, lit from the hall's own fire */
      { t: 'exit', x: 0, y: 7, to: 'b7_altar', spawn: 'north', style: 'stairs', dir: 'up', tint: '#FF6A3A' }
    ],
    /* the hall is lit by its own fire; the summoning puts that out too */
    dark: function () { return NEU.summon ? NEU.summon.dark() : 0; },
    light: function () { return NEU.summon ? NEU.summon.light() : null; },
    onEnter: function (c) { if (NEU.summon) NEU.summon.enter(c); },
    onExit: function () { if (NEU.summon) NEU.summon.exit(); }
  });

  function enterArena(c) {
    /* She is dead. The door stays a door, and nothing comes through it. */
    if (c.flagged('scal_dead')) { c.say(['the door is open now. behind it there is a draft and a stage nobody is using.'], 'narr'); return; }
    if (NEU.scal && NEU.scal.open) {
      c.leave();
      setTimeout(function () {
        /* Her face, her lines — then the fight the moment the box
           closes. She introduces herself before the pattern does. */
        if (NEU.talk) NEU.talk(['"you came all the way down here."',
                                '"sit down. this will take a while."',
                                '"do not die. i want the whole fight."'], 'scal');
        var tries = 0;
        var wait = setInterval(function () {
          tries++;
          if (!NEU.tboxOpen || !NEU.tboxOpen() || tries > 60) {
            clearInterval(wait);
            if (NEU.engineTrans && NEU.engineTrans.enterMode) NEU.engineTrans.enterMode('mode:boss', function () { NEU.scal.open(); }, { look: '#280204' });
            else NEU.scal.open();
          }
        }, 250);
      }, 320);
    } else c.say(['it will not open yet.'], 'narr');
  }

  /* ══ A1 hollow — the root room ══════════════════════════════════
     Behind the root north of the campfire: a small cave. Its far door
     into the deep woods is open, and what was left in the dirt is a press
     away (the claim keeps the flag the old stone puzzle used). */
  E.register('a1_hollow', {
    tileset: 'woods',
    tiles: [
      '##########',
      '#........#',
      '#........#',
      '#........#',
      '#........#',
      '#........#',
      '#........#',
      '####.#####'
    ].join('\n'),
    spawns: { south: { x: 4, y: 6, face: 'up' }, default: { x: 4, y: 6, face: 'up' } },
    entities: woodsLook(8).concat([
      { t: 'npc', x: 4, y: 3, colour: '#C8B07A', look: 'stone', run: function (c) {
        if (c.flagged('solved:a1_hollow')) { c.say(['the cloth is empty. the dirt remembers it.'], 'narr'); return; }
        c.markSolved('a1_hollow');
        if (NEU.save) { if (NEU.save.has('lance')) NEU.save.addCoins(45); else NEU.save.give('lance'); }
        c.say(['something was left here in the dirt, wrapped in cloth.', 'you take it.'], 'narr');
      } } as any,
      { t: 'exit', x: 4, y: 7, to: 'a1_clearing', spawn: 'hollow', style: 'tunnel' } as any,
      { t: 'exit', x: 8, y: 0, to: 'wex_hollow_trunk', spawn: 'from_wex_moonwell_north', style: 'tunnel' } as any
    ])
  });

  /* Locked exits: an exit with `locked` refuses until the flag is set,
     and says which room it is waiting on rather than nothing. */
  NEU.act4Rooms = ['a1_clearing','a1_hollow','a2_path','a3_fork','b1_throne','b2_blocks',
                   'b3_braziers','b4_ice','b5_two','b6_dark','b7_altar','b8_arena'];
})();
