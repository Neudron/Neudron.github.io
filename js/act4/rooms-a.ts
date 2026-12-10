/* rooms-a.js — the woods, and the castle.
   ───────────────────────────────────────────────────────────────────
   Zone A is four rooms of forest and Zone B is the castle behind it.
   All of it is data; the only code here is the handful of closures a
   room needs to know when it has been solved.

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

   3. EVERY PUZZLE TEACHES ITS OWN RULE, THEN BENDS IT. B2 teaches
      "read the room, press what you believe, r if you are wrong". B3
      teaches "order matters". B4 teaches "you cannot stop". B5 bends
      the plates B4 taught: you need two held at once and there is one
      of you.

   4. NOTHING IS TIMED. Not one puzzle here needs reflexes. The fights
      are where reflexes live; these rooms are where thinking lives,
      and mixing them makes both worse.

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

  /* Hint ladder. Each room counts its own resets (the engine only calls
     onReset for a real reset: not a solved room, not R-spam). The third
     reset gets a nudge about how to think; the sixth a firmer one. Neither
     names the answer, and nothing is ever solved for you. */
  var resets = {};
  var HINTS = {
    b2_blocks: [
      ['the loose block is a decoy. it only stops things.',
       'move the lane stones one push at a time, and keep the decoy out of the corners.'],
      ['a stone in a corner stays there for good. count the walls before every push.',
       'the lane stones have to go up and across, not straight up.']],
    b3_braziers: [
      ['the plaque and the lectern are both true, and neither is the whole order.',
       'put the two together and see which place is still empty.'],
      ['start from the brazier the plaque says comes before another.',
       'the fourth one hangs off the first. the rest falls in around them.']],
    b4_ice: [
      ['the mouse is slow: it takes one step for every three of yours.',
       'it scurries straight away from you, and it runs along whatever is in the way.'],
      ['stand on the far side of the mouse from the cheese, and walk towards it.',
       'it cannot leave the ice. drive it through the channels at the top and the bottom.']],
    b5_two: [
      ['the mirror holds a plate. you hold the other one.',
       'press ' + (NEU.keys ? NEU.keys.label('z') : 'z') + ' on the mirror until it looks at a plate, then stand on the opposite plate.'],
      ['if the mirror looks east, you stand west. if it looks west, you stand east.',
       'turned away means it is holding nothing.']],
    b6_dark: [
      ['the dark is the wall. take the torch so the light walks with you.',
       'put the torch in the cresset in the middle of the cross.'],
      ['you have carried a light like this before. the bracket is by the west door.',
       'the socket is the scorched stone in the centre.']]
  };
  function resetHint(room) {
    var k = resets[room] = (resets[room] || 0) + 1;
    var h = HINTS[room];
    if (!h || (k !== 3 && k !== 6) || !NEU.talk) return;
    NEU.talk(h[k === 3 ? 0 : 1], 'narr');
  }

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
    x0 = 13 * T; y0 = 15 * T;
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
    onEnter: function (c) {
      crackLatched = false;
      if (c.flagged('a1_seen')) return;
      c.flag('a1_seen', 1);
      say(c, ['it is very dark, and the ground is very cold.',
              'somebody has lit a path. that was thoughtful of them.',
              'it only goes one way.']);
    }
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
    onEnter: function (c) {
      if (c.flagged('a2_hint')) return;
      c.flag('a2_hint', 1);
      say(c, ['a fallen log on the south path, and a flat stone past it.',
              'push the log onto the stone. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over.']);
    },
    /* the woods' one teaching puzzle, two pushes east along the south
       path: a fallen log onto the flat stone. on the bottom path on
       purpose, so the long walk east along the top stays a walk. */
    entities: woodsLook(11).concat([
      { t: 'plate', x: 5, y: 7 },
      { t: 'block', x: 3, y: 7, push: true } as any,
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
      P('moon', 10, 4, { r: 50 }),
      P('toro', 8, 3, { solid: true }), P('toro', 12, 3, { solid: true }),
      P('oak', 17, 5, { big: 1, seed: 41 }),
      P('pine', 3, 2, { h: 50 }), P('oak', 6, 3), P('pine', 15, 3, { h: 66 }), P('oak', 21, 3),
      P('oak', 2, 9), P('pine', 6, 10, { h: 60 }), P('dead', 19, 9), P('oak', 13, 10), P('pine', 22, 10, { h: 50 }),
      P('menhir', 15, 8, { solid: true }), P('rock', 4, 8, { solid: true }), P('stump', 8, 9, { solid: true }),
      P('shrooms', 18, 6), P('shrooms', 7, 5, { seed: 3 }), P('ferns', 3, 5), P('ferns', 13, 9),
      P('bush', 21, 8), P('ferns', 16, 4)
    ]),
    onEnter: function (c) {
      if (c.flagged('a3_seen')) return;
      c.flag('a3_seen', 1);
      say(c, ['the path splits.',
              'one way is lit and looks expected of you.']);
    }
  };

  /* E.merge (engine.js) builds a_woods' tiles, spawns, areas and aliases.
     Each source room is cropped to x0..x1 at (x, y), rows past 16 are
     clipped, and the A2/A3 seam's floor turns to path ('~'). Spawns are
     in a_woods coordinates. Entities stay a live getter below: A1's own
     list changes with save flags (the crack, the figure), so a copy taken
     once at load would go stale. */
  var WOODS_SEAM = [46, 47, 48, 46, 45, 47, 48, 46, 47, 45, 46, 48];   // rows 4..15, x 45..50
  var HOLLOW = {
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
      { t: 'plate', x: 1, y: 1 },
      { t: 'plate', x: 8, y: 6 },
      { t: 'block', x: 3, y: 4, push: true } as any,
      { t: 'block', x: 6, y: 4, push: true } as any,
      { t: 'exit', x: 4, y: 7, to: 'a1_clearing', spawn: 'hollow', style: 'tunnel' } as any,
      { t: 'exit', x: 8, y: 0, to: 'wex_hollow_trunk', spawn: 'from_wex_moonwell_north', style: 'tunnel', locked: 'solved:a1_hollow',
        lines: ['roots, packed tight. they shift when something heavy settles.'] } as any
    ]),
    onEnter: function (c) {
      if (c.flagged('a1_hollow_seen')) return;
      c.flag('a1_hollow_seen', 1);
      say(c, ['two flat stones in the dirt. two stones on the floor.', 'push each one onto its own plate. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over.']);
    },
    onSolved: function (c) {
      c.markSolved('a1_hollow');
      if (NEU.save) { if (NEU.save.has('lance')) NEU.save.addCoins(45); else NEU.save.give('lance'); }
      say(c, ['the roots at the north end let go.', 'something was left here in the dirt, wrapped in cloth.']);
    }
  } as any;

  var WOODS_SRC = [
    { id: 'a1_clearing', room: A1, x: 0, y: 8, x0: 0, x1: 22, spawn: 'a1_default',
      spawns: { a1_default: { x: 10, y: 15, face: 'right' }, a1_north: { x: 10, y: 11, face: 'down' }, a1_east: { x: 22, y: 15, face: 'left' },
                from_wex_woods_01: { x: 10, y: 10, face: 'down' }, a1_hollow_back: { x: 14, y: 11, face: 'down' } },
      spawnMap: { default: 'a1_default', north: 'a1_north', east: 'a1_east', hollow: 'a1_hollow_back' } },
    { id: 'a2_path', room: A2, x: 22, y: 12, x0: 1, x1: 24, spawn: 'a2_west',
      spawns: { a2_west: { x: 23, y: 15, face: 'right' }, a2_east: { x: 46, y: 19, face: 'left' } },
      spawnMap: { west: 'a2_west', east: 'a2_east' } },
    { id: 'a3_fork', room: A3, x: 46, y: 12, x0: 1, x1: 23, spawn: 'a3_west',
      spawns: { a3_west: { x: 47, y: 19, face: 'right' }, castle: { x: 56, y: 14, face: 'down' }, altar: { x: 68, y: 19, face: 'left' } },
      spawnMap: { west: 'a3_west', castle: 'castle', altar: 'altar' } },
    /* the hollow pocket north of the clearing, behind the root gate */
    { id: 'a1_hollow', room: HOLLOW, x: 10, y: 0, x0: 0, x1: 9, spawn: 'hollow_south',
      spawns: { hollow_south: { x: 14, y: 6, face: 'up' } },
      spawnMap: { south: 'hollow_south', default: 'hollow_south' } }
  ];
  function woodsArea(s) {
    var g = s.room.tiles.split('\n').slice(0, 24 - s.y), rows = [], spawns = {}, j, i, y, wx, ch, k, ox = s.x + s.x0;
    for (j = 0; j < g.length; j++) {
      y = s.y + j; ch = g[j].substring(s.x0, s.x1 + 1).split('');
      for (i = 0; i < ch.length; i++) {
        wx = ox + i;
        if (y >= 12 && wx >= 45 && wx <= 50 && ch[i] === '.' && wx <= WOODS_SEAM[y - 12]) ch[i] = '~';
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
  function woodsSolved(c) {
    var hd = !!(c.entHere && c.entHere(11, 1, 'block') && c.entHere(18, 6, 'block'));
    if (hd && !c.flagged('solved:a1_hollow') && HOLLOW.onSolved) HOLLOW.onSolved(c);
    var a2d = !!(c.entHere && c.entHere(27, 19, 'block'));
    if (a2d && !c.flagged('solved:a2_path')) {
      c.markSolved('a2_path');
      if (NEU.save) NEU.save.addCoins(20);
      say(c, ['the log settles onto the flat stone. underneath, coins somebody spent a long time not spending.',
              'you take them. the forest does not argue.']);
    }
    return hd && a2d;
  }
  function setTile(def, x, y, ch) {
    var rows = (def.tiles || '').split('\n');
    if (y < 0 || y >= rows.length) return;
    var r = rows[y];
    if (x < 0 || x >= r.length) return;
    rows[y] = r.substring(0, x) + ch + r.substring(x + 1);
    def.tiles = rows.join('\n');
    if (def.grid) def.grid[y] = rows[y];
  }
  var WOODS = E.merge('a_woods', WOODS_SRC.map(woodsArea), { tileset: 'woods', extra: {
    beams: mergeBeams(A1, 0, 8).concat(mergeBeams(A2, 22, 12), mergeBeams(A3, 46, 12)),
    mist: mergeMist(A1, 0, 8, 0, 22).concat(mergeMist(A2, 22, 12, 1, 24), mergeMist(A3, 46, 12, 1, 23)),
    solved: woodsSolved,
    onSolved: function (c) { c.markSolved('a_woods'); }
  } });
  setTile(WOODS, 14, 8, ',');
  setTile(WOODS, 14, 9, ',');
  if (WOODS.grid) WOODS.tiles = WOODS.grid.join('\n');
  Object.defineProperty(WOODS, 'entities', { enumerable: true, configurable: true, get: function () {
    var out = woodsLook(24)
      .concat(mergeWoodsEntities(A1, 'a1_clearing', 0, 8), mergeWoodsEntities(A2, 'a2_path', 22, 12), mergeWoodsEntities(A3, 'a3_fork', 46, 12), mergeWoodsEntities(HOLLOW, 'a1_hollow', 10, 0));
    out.push(P('oak', 20, 14, { big: 1, rx: 18, solid: true }), P('oak', 25, 16, { big: 1, rx: 18, solid: true }), P('oak', 44, 18, { big: 1, rx: 18, solid: true }), P('oak', 47, 14, { big: 1, solid: true }), P('oak', 49, 20, { big: 1, rx: 18, solid: true }));
    out.push({ t: 'exit', x: 14, y: 7, to: 'a_woods', spawn: 'a1_hollow_back', style: 'tunnel' } as any);
    out.push({ t: 'exit', x: 10, y: 9, to: 'wex_woods_01', spawn: 'from_forest_trail', style: 'tunnel' } as any);
    /* R1/R5 (WO-RWK-WOODS): two more things to look at and one to knock on, one per old area, on the existing bark-tree skin. */
    out.push({ t: 'npc', x: 27, y: 16, colour: '#4A4560', skin: 'barktree', look: 'tree', solid: true,
      lines: ['the rings on this one are counted wrong.', 'it keeps a tally of something else.'] } as any);
    out.push({ t: 'npc', x: 52, y: 16, colour: '#4A4560', skin: 'barktree', look: 'tree', solid: true,
      lines: ['someone leaned here a long time ago.', 'the shape of them is still the only dry spot.'] } as any);
    out.push({ t: 'npc', x: 5, y: 17, colour: '#4A4560', skin: 'barktree', look: 'tree', secret: 'woods_hollow', solid: true,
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
  var B1 = {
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
      { t: 'exit', x: 22, y: 8, to: 'b2_blocks', spawn: 'west', locked: 'witch_met', style: 'door', via: 'door',
        lines: ['a heavy door, and it is locked from her side.',
                'she has not told you about it yet. go and be told.'] } as any,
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
    ]).concat(columns([2, 3, 2, 5, 2, 7, 2, 9, 2, 11, 20, 3, 20, 5, 20, 7, 20, 9, 20, 11])),
    castFx: function () { return castState(); },
    /* the east door while the cast runs: shut with its padlock to 1700,
       shaken to 2000, then open in three steps (the flag lands at 2500) */
    doorCtx: function (d, e) {
      d.padlockOff = false; d.jx = 0; d.step = undefined;
      if (!cast || e.locked !== 'witch_met') return;
      var t = castNow();
      if (t < CAST_T.hit) return;
      d.padlockOff = true;
      if (t < CAST_T.open) {
        d.open = false;
        if (!cast.fast && t < 2000) d.jx = Math.floor(t / 50) % 2 ? 1 : -1;
      } else {
        d.open = true;
        d.step = Math.min(2, Math.floor((t - CAST_T.open) / 150));
      }
    },
    onEnter: function (c) {
      cast = null;
      if (c.flagged('witch_met')) return;
      say(c, ['the room is much too big for one person.']);
    }
  };

  var witchLines = [
    ["oh good. someone came.", 'witch'],
    ["there is a thing in the back of my castle and it will not leave.", 'witch'],
    ["small. loud. very rude about it.", 'witch'],
    ["the rooms between here and there lock themselves. they are fond of that.", 'witch'],
    ["solve them and i will deal with the rest. go on.", 'witch']
  ];

  /* ── the door she opens herself ──────────────────────────────────
     Her last line used to flip witch_met the same frame, so the east
     door opened because a dialogue box closed. Now the talk only gets
     her started: she raises her hands (the witchcast skin draws the
     wind-up), a hex bolt crosses the nave, and witch_met lands where it
     hits the door — about 2.7 s of real time. castFx() feeds the
     castlefx layer; the sigil on the floor is the lock she breaks. */
  var cast = null;
  /* beats in ms of real time from the cast's start (Date.now, not timers):
     0 busy, 300 rings + rising tone, 1000 thrust, 1700 impact, 2100 door
     steps open, 2500 witch_met, 2700 busy off. Reduced motion: the same
     beats in 800 ms, no pan, no shake. */
  var CAST_T = { fly: 1000, hit: 1700, open: 2100, met: 2500, done: 2700 };
  var CAST_FAST = 800;

  function castNow() {
    return (Date.now() - cast.t0) * (cast.fast ? CAST_T.done / CAST_FAST : 1);
  }

  function castState() {
    if (!cast) return null;
    var t = castNow();
    return { t: t, phase: t < CAST_T.fly ? 'wind' : t < CAST_T.hit ? 'fly' : t < CAST_T.met ? 'hit' : 'done' };
  }

  /* the bolt's target: the east door's padlock, in world px */
  var BOLT_TO = { x: 22 * 16 - 4, y: 8 * 16 + 8 };

  function castTick() {
    if (!cast) return;
    var c = cast.c, t = castNow();
    if (t >= 300 && !cast.rose) {
      cast.rose = 1;
      if (NEU.sfx && NEU.sfx.rise) NEU.sfx.rise(700);
    }
    if (t >= CAST_T.fly && !cast.thrust) {
      cast.thrust = 1;
      if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
      if (!cast.fast) {
        /* the camera leads 40 px toward the bolt */
        var p = c.playerAt(), dx = BOLT_TO.x - p.x, dy = BOLT_TO.y - p.y, n = Math.sqrt(dx * dx + dy * dy) || 1;
        c.cam.to(p.x + dx / n * 40, p.y + dy / n * 40, 500);
      }
    }
    if (t >= CAST_T.hit && !cast.struck) {
      cast.struck = 1;
      if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger(2);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('medium');
    }
    if (t >= CAST_T.met && !cast.met) {
      cast.met = 1;
      c.flag('witch_met', 1);
      if (NEU.quest) NEU.quest.mark('a4_witch');
      c.cam.release();
    }
    if (t >= CAST_T.done) {
      cast = null;
      c.busy(false);
      c.say(['the door is open.', 'it only ever needed asking.'], 'narr');
      return;
    }
    c.later(castTick, 16);
  }

  function startCast(c) {
    if (cast || c.flagged('witch_met')) return;
    cast = { c: c, t0: Date.now(), fast: crackReduced(), rose: 0, thrust: 0, struck: 0, met: 0 };
    c.busy(true);
    c.later(castTick, 16);
  }

  /* the fifth line stays up until it is dismissed; then the show starts.
     Polled on c.later, so leaving b1 kills it with the visit. */
  function startAfterBox(c) {
    function poll() {
      if (!NEU.tboxOpen || !NEU.tboxOpen()) { startCast(c); return; }
      c.later(poll, 50);
    }
    c.later(poll, 50);
  }

  function witchTalk(c) {
    var n = NEU.save ? (NEU.save.flag('witch_talks') || 0) : 0;
    if (n >= witchLines.length) {
      /* she has said her piece; if the door is somehow still shut she
         simply casts again */
      if (!c.flagged('witch_met')) { startCast(c); return; }
      c.say(c.flagged('b6_hollow')
        ? ["it is through there. i will wait here.", "you found my hollow knight. it has no biscuit tin. i have checked."]
        : ["it is through there. i will wait here.", "i am very good at waiting."], 'witch');
      return;
    }
    c.say([witchLines[n][0]], 'witch');
    if (NEU.save) NEU.save.flag('witch_talks', n + 1);
    if (n + 1 >= witchLines.length) startAfterBox(c);
  }

  /* ══ B2 — the riddle and stone lanes ══════════════════════════════
     The ash answer is visible on the wall. After the riddle, move two
     blocks up parallel lanes onto their plates. Each needs six pushes.
     A third block is a decoy; its north-west corner is a reachable
     deadlock. R remains the safe reset, and there is no timer.

     LAYOUT. A dim scriptorium. The riddle is carved into the north
     wall; the three loose stones stand beneath it. Farther south, two
     marked lanes lead to pale plates, while one plain block has no
     target. The room shows the answer and the risk before either is
     needed. */
  var b2picked = '';
  function pickStone(c, word) {
    if (b2picked) {   /* one press per attempt; say so, or the silence bricks the riddle */
      c.say(['the stone you chose is set. press ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' to think again.'], 'narr');
      return;
    }
    b2picked = word;
    c.flag('b2_ash', word === 'ash' ? 1 : 0);
    var es = c.ents();
    for (var i = 0; i < es.length; i++)
      if (es[i].t === 'npc' && es[i].stone)
        es[i].colour = es[i].stone === word ? '#E4C46A' : '#2A2A38';
    if (word === 'ash') {
      if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
      c.say(['the ash falls into the bowl.',
             'the two pale plates wake. the third block is not for them.']);
      return;
    }
    if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    c.say(['the ' + word + ' stone stays exactly where it is.',
           'the door does not move. it is not a conversation.']);
  }

  var B2 = {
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
      { t: 'npc', x: 7, y: 4, colour: '#564B66', solid: true, stone: 'friend', skin: 'wordstone',
        run: function (c) { pickStone(c, 'friend'); } } as any,
      { t: 'npc', x: 10, y: 4, colour: '#564B66', solid: true, stone: 'ash', skin: 'wordstone',
        run: function (c) { pickStone(c, 'ash'); } } as any,
      { t: 'npc', x: 13, y: 4, colour: '#564B66', solid: true, stone: 'please', skin: 'wordstone',
        run: function (c) { pickStone(c, 'please'); } } as any,
      { t: 'npc', x: 10, y: 1, colour: '#4A4560', look: 'inscription', skin: 'riddle',
        lines: function (s) {
          return s.flagged('solved:b2_blocks')
            ? ['the riddle is answered. the ash went where it was paid to go.',
               'two stones rest on the plates. the third is still a decoy.']
            : ['a riddle, cut into the wall.',
               'i am what the fire leaves, what the bowl wants,',
               'and what her door is paid with. press the right stone.'];
        } } as any,
      { t: 'plate', x: 6, y: 3, skin: 'stoneplate' } as any,
      { t: 'plate', x: 14, y: 3, skin: 'stoneplate' } as any,
      { t: 'block', x: 6, y: 9, push: true, skin: 'stoneblock' } as any,
      { t: 'block', x: 14, y: 9, push: true, skin: 'stoneblock' } as any,
      { t: 'block', x: 10, y: 6, push: true, skin: 'stoneblock', decoy: true } as any,
      { t: 'exit', x: 20, y: 6, to: 'b3_braziers', spawn: 'west', locked: 'solved:b2_blocks', style: 'door',
        lines: ['a door with no handle, set flush in the wall.',
                'it opens when both pale plates hold a stone.'] } as any,
      { t: 'exit', x: 0, y: 6, to: 'b1_throne', spawn: 'north', style: 'arch', via: 'door' } as any,
      Q('urn', 4, 2, { solid: true }), Q('urn', 16, 2, { solid: true }),
      Q('candelabra', 4, 9, { solid: true }), Q('candelabra', 16, 9, { solid: true }),
      Q('books', 1, 10, { solid: true }), Q('books', 19, 10, { solid: true }),
      Q('sconce', 3, 1), Q('sconce', 17, 1),
      Q('candles', 10, 10, { solid: true }), Q('rubble', 18, 4),
      Q('glow', 10, 4, { r: 72, col: '#D8C8FF', g: 0.08 }),
      inspect('banner', 3, 3, ['a banner of a bowl and a flame.',
                                'it has been mended so often the bowl is now mostly flame.'])
    ]).concat(columns([2, 3, 18, 3, 2, 8, 18, 8])),
    onEnter: function (c) {
      b2picked = c.flagged('b2_ash') || c.flagged('solved:b2_blocks') ? 'ash' : '';
      if (c.flagged('b2_seen')) return;
      c.flag('b2_seen', 1);
      say(c, ['the way east is a wall of three loose stones.',
              'each one has a word. one of them is the word.',
              'read the riddle. press ' + (NEU.keys ? NEU.keys.label('z') : 'z') + ' on the stone you believe.',
              'then push the two lane stones onto the plates above them.',
              'the loose block is a decoy. do not push it into a corner.',
              'press ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' if you make a mess of it. the room does not mind.']);
    },
    /* the riddle is part of the win: plates alone never open the door */
    /* the decoy never counts: only a lane stone satisfies a plate */
    solved: function (c) {
      if (!c.flagged('b2_ash')) return false;
      function laneAt(x, y) {
        var es = c.ents ? c.ents() : null, i;
        if (es) {
          for (i = 0; i < es.length; i++)
            if (es[i].t === 'block' && !es[i].dead && !es[i].decoy && es[i].x === x && es[i].y === y) return true;
          return false;
        }
        return !!c.entHere(x, y, 'block');   /* bare ctxs (proof stubs without ents) */
      }
      return laneAt(6, 3) && laneAt(14, 3);
    },
    onReset: function () { b2picked = ''; if (NEU.save) NEU.save.flag('b2_ash', 0); resetHint('b2_blocks'); },
    onSolved: function (c) {
      c.markSolved('b2_blocks');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 1);
      say(c, ['the last stone settles into its plate.',
              'the bowl and the floor answer together. the east door opens.']);
    }
  };

  /* ══ B3 — the braziers ═══════════════════════════════════════════
     Order matters. The order is shown once, on entry, and can be
     asked for again — hiding it behind a single unrepeatable viewing
     is not difficulty, it is a memory test with no retry.

     LAYOUT. A fire temple, dark until you light it: four bronze
     braziers on round daises, numbered I to IV on the floor in front of
     them (so "third, first, fourth, second" is read off the floor, not
     counted), a mural of four flames above them, and the plaque on its
     stand against the east wall. Below the walkway, an ember trench
     runs the width of the room and catches a quarter of its length per
     brazier held — the room shows you how far along you are. Get it
     wrong and the trench goes cold with the braziers. */
  var B3_ORDER = [2, 0, 3, 1];
  /* The order, said only in part. Each clue is true of B3_ORDER and
     true of no other way round on its own; together they admit exactly
     one order (tests/fixes69.mjs checks all 24). Positions are read off
     the floor: first is the west brazier, fourth the east one. */
  var B3_CLUES = [
    { k: 'before', a: 0, b: 1, where: 'plaque' },
    { k: 'before', a: 2, b: 0, where: 'plaque' },
    { k: 'after', a: 0, b: 3, where: 'lectern' }
  ];

  var B3 = {
    tileset: 'castle',
    clues: B3_CLUES,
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
    /* dim until all four hold; the braziers are the room's real light */
    shade: function (c) { return c && c.solved && c.solved('b3_braziers') ? 0.3 : 0.6; },
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 21, y: 6, face: 'left' } },
    entities: castleLook(12).concat([
      { t: 'brazier', x: 5, y: 4, n: 0, skin: 'brazier', lamp: 34, solid: true, run: function (c) { light(c, 0); } } as any,
      { t: 'brazier', x: 9, y: 4, n: 1, skin: 'brazier', lamp: 34, solid: true, run: function (c) { light(c, 1); } } as any,
      { t: 'brazier', x: 13, y: 4, n: 2, skin: 'brazier', lamp: 34, solid: true, run: function (c) { light(c, 2); } } as any,
      { t: 'brazier', x: 17, y: 4, n: 3, skin: 'brazier', lamp: 34, solid: true, run: function (c) { light(c, 3); } } as any,
      { t: 'npc', x: 21, y: 3, colour: '#4A4560', look: 'inscription', skin: 'plaque', lamp: 30,
        lines: function (s) {
          return s.flagged('solved:b3_braziers')
            ? ['a plaque. four notches, worn in a particular order.',
               'the fourth is lit straight after the first.',
               'all four are still lit. you read it, and then you did it.']
            : ['a plaque. four notches, worn in a particular order.',
               'the first is lit before the second.',
               'the third is lit before the first.',
               'the fourth is lit straight after the first.'];
        } } as any,
      { t: 'exit', x: 22, y: 6, to: 'b4_ice', spawn: 'west', locked: 'solved:b3_braziers', style: 'gate',
        lines: ['an iron gate, cold to the touch.',
                'it lifts when all four braziers hold, lit in the order the room gives.'] } as any,
      { t: 'exit', x: 0, y: 6, to: 'b2_blocks', spawn: 'east', style: 'curtain' } as any,
      Q('sconce', 2, 1), Q('sconce', 20, 1),
      Q('urn', 1, 10, { solid: true }), Q('urn', 21, 10, { solid: true }),
      Q('rubble', 11, 10), Q('bones', 7, 10, { seed: 1 }),
      inspect('banner', 11, 2, ['a banner with four flames on it, none of them lit.',
                                 'somebody has numbered the hems. the numbers do not match the flames.'])
    ]).concat(columns([3, 8, 19, 8])),
    onEnter: function (c) {
      b3seq = [];
      if (c.flagged('b3_seen')) return;
      c.flag('b3_seen', 1);
      var l = ['four braziers, all cold.', 'there is a plaque on the east wall. it is worth reading.'];
      if (!c.flagged('solved:b3_braziers')) l.push((NEU.keys ? NEU.keys.label('r') : 'r') + ' if it gets silly. nothing here is timed.');
      say(c, l);
    },
    onReset: function () { b3seq = []; resetHint('b3_braziers'); }
  };

  var b3seq = [];
  function light(c, n) {
    var es = c.ents();
    var b = null;
    for (var i = 0; i < es.length; i++) if (es[i].t === 'brazier' && es[i].n === n) b = es[i];
    if (!b || b.lit) return;
    b.lit = true;
    b3seq.push(n);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    var k = b3seq.length - 1;
    if (b3seq[k] !== B3_ORDER[k]) {
      /* Wrong. Everything goes out. Told plainly — a silent reset here
         reads as the game not registering the press. */
      for (var j = 0; j < es.length; j++) if (es[j].t === 'brazier') es[j].lit = false;
      b3seq = [];
      c.say(['they all go out at once.', 'the wrong one went first.'], 'narr');
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
      return;
    }
    if (b3seq.length === B3_ORDER.length) {
      c.markSolved('b3_braziers');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 2);
      c.say(['all four hold.', 'the east wall opens.'], 'narr');
    }
  }

  /* ══ B4 — the mouse under the ice ════════════════════════════════
     The slide is gone. What replaces it is a living thing: a mouse
     under the frozen pool, and a cheese under the ice on the far side
     of it. The mouse is afraid of you and it is slow — it takes one
     step for every three of yours — and it scurries straight away from
     you; if something is in the way it runs along it. You cannot
     touch it through the ice. You herd it.

     LAYOUT. The pool is three chambers joined at the top and bottom
     by a channel. The mouse is born in the west chamber, the cheese
     sits in the middle one, and a knight frozen solid stands beside
     it. The player walks the flagstones round the pool (stepping onto
     the ice still slides, which is a hazard here, not a tool). Every
     third step the player takes, the mouse takes one.

     The rule is deliberately slow: the player walks at six cells a
     second and the mouse at two, so you can get round it, head it
     off, and drive it. That is the whole puzzle — observation (which
     way does it go), positioning (stand where you want it to flee),
     and the patience to walk behind it. R resets the room. */

  /* The mouse. One step for every three the player takes, straight away
     from the player; if that cell is not open ice it runs along the
     obstruction, preferring the direction that still increases the
     distance. It never leaves the ice and it never crosses a block. */
  var B4OX = 67, B4OY = 2, B4S: any = { stage: 0, cracks: {}, _cell: null, _steps: 0, _hint: null, mouse: { x: 4, y: 5 }, cheese: { x: 9, y: 6 } };
  function b4GridRows() {
    var g = CASTLE && CASTLE.grid, rows = [], y, r;
    if (!g) return (B4.tiles || '').split('\n');
    for (y = 0; y < 12; y++) { r = g[B4OY + y] || ''; rows.push(r.substring(B4OX, B4OX + 20)); }
    return rows;
  }
  function nextMouseCell(room, c, px, py) {
    var m = B4S.mouse, es = c.ents(), i, x, y;
    var dx = m.x - px, dy = m.y - py;
    var cand = [], seen = {};
    function sgn(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }
    function push(ax, ay) {
      if (!ax && !ay) return;
      var k = ax + ',' + ay;
      if (seen[k]) return;
      seen[k] = 1; cand.push([ax, ay]);
    }
    var hx = sgn(dx) || 1, vy = sgn(dy) || 1;
    if (Math.abs(dx) >= Math.abs(dy)) { push(hx, 0); push(0, vy); push(0, -vy); push(-hx, 0); }
    else { push(0, sgn(dy)); push(hx, 0); push(-hx, 0); push(0, -sgn(dy)); }
    function free(ax, ay) {
      var wy = ay - B4OY, wx = ax - B4OX;
      if (wy < 0 || wy >= 12 || wx < 0 || wx >= 20) return false;
      var row = b4GridRows()[wy];
      if (!row || row.charAt(wx) !== 'i' || B4S.cracks[ax + ',' + ay]) return false;
      for (var j = 0; j < es.length; j++) {
        var e = es[j];
        if (e.dead || !e.solid) continue;
        if (e.x === ax && e.y === ay) return false;
      }
      return true;
    }
    for (i = 0; i < cand.length; i++) {
      x = m.x + cand[i][0]; y = m.y + cand[i][1];
      if (free(x, y)) return { x: x, y: y };
    }
    return null;
  }

  function mouseStage(c, n) {
    var st = B4.stages[n], es = c.ents(), i, r, row;
    B4S.stage = n; B4S._cell = null; B4S._steps = 0; B4S._hint = null;
    for (var k in B4S.cracks) delete B4S.cracks[k];
    B4S.mouse = { x: st.mouse.x + B4OX, y: st.mouse.y + B4OY };
    B4S.cheese = { x: st.cheese.x + B4OX, y: st.cheese.y + B4OY };
    if (CASTLE) CASTLE.stage = n;
    var grows = st.grid ? (Array.isArray(st.grid) ? st.grid : String(st.grid).split('\n')) : String(B4.tiles).split('\n');
    if (CASTLE && CASTLE.grid) {
      for (i = 0; i < 12; i++) {
        r = CASTLE.grid[B4OY + i] || '';
        row = grows[i] || '';
        CASTLE.grid[B4OY + i] = r.substring(0, B4OX) + row + r.substring(B4OX + 20);
      }
      CASTLE.tiles = CASTLE.grid.join('\n');
    }
    for (i = es.length - 1; i >= 0; i--) if (es[i].iceTool) es.splice(i, 1);
    for (i = 0; i < (st.plates || []).length; i++)
      es.push({ t: 'decor', skin: 'iceplate', x: st.plates[i].x + B4OX, y: st.plates[i].y + B4OY, iceTool: true,
                crack: { x: st.plates[i].crack.x + B4OX, y: st.plates[i].crack.y + B4OY } });
    if (NEU.roomArt && CASTLE) delete NEU.roomArt._paints[CASTLE.id];
  }

  var B4 = {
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
      { t: 'exit', x: 19, y: 6, to: 'b5_two', spawn: 'west', locked: 'solved:b4_ice', style: 'door',
        lines: ['the door is frozen into its frame.',
                'it opens when the mouse reaches the cheese.'] } as any,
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
    ]),
    stage: 0, cracks: {}, mouseEvery: 3,
    stages: [
      { mouse: { x: 4, y: 5 }, cheese: { x: 9, y: 6 } },
      { mouse: { x: 8, y: 2 }, cheese: { x: 5, y: 4 },
        grid: ['####################', '####################', '#.....iii..........#', '#...iiii...........#', '#...iii............#', '#....ii............#', '#....iii...........#', '#..................#', '#..................#', '#..................#', '#..................#', '####################'],
        plates: [{ x: 6, y: 7, crack: { x: 7, y: 6 } }, { x: 4, y: 2, crack: { x: 5, y: 3 } }] }
    ],
    mouse: { x: 4, y: 5 },
    cheese: { x: 9, y: 6 },
    _cell: null, _steps: 0,
    mouseAt: function () { return { x: this.mouse.x, y: this.mouse.y }; },
    cheeseAt: function () { return { x: this.cheese.x, y: this.cheese.y }; },
    nextCell: function () {
      var c = E.api;
      if (!c || this.__solved) return null;
      var p = c.player;
      var cx = Math.floor(p.x / 16), cy = Math.floor((p.y - 1) / 16), h = this._hint, nc = 0, k;
      for (k in this.cracks) if (Object.prototype.hasOwnProperty.call(this.cracks, k)) nc++;
      /* cached per player cell (+ mouse/stage/cracks): the paw print is drawn every frame */
      if (h && h.cx === cx && h.cy === cy && h.mx === this.mouse.x && h.my === this.mouse.y &&
          h.stage === this.stage && h.nc === nc)
        return h.next ? { x: h.next.x, y: h.next.y } : null;
      var next = nextMouseCell(this, c, cx, cy);
      this._hint = { cx: cx, cy: cy, mx: this.mouse.x, my: this.mouse.y, stage: this.stage, nc: nc,
                     next: next ? { x: next.x, y: next.y } : null };
      return next;
    },
    onEnter: function (c) {
      /* Unsolved visits reset; a solved room keeps the mouse at its cheese. */
      if (!this.stages[0].grid) this.stages[0].grid = this.grid;
      var last = this.stages.length - 1;
      var saved = Math.floor(Number(NEU.save.flag('b4_stage')) || 0);
      mouseStage(c, c.flagged('solved:b4_ice') ? last : Math.max(0, Math.min(last, saved)));
      if (c.flagged('solved:b4_ice')) { this.mouse.x = this.cheese.x; this.mouse.y = this.cheese.y; }
      if (c.flagged('b4_seen')) return;
      c.flag('b4_seen', 1);
      say(c, ['the middle of the room is a frozen pool, and something small moves under it.',
              'it takes one step for every three of yours. the paw print shows where it would go.',
              'it scurries straight away from you. if something is in the way, it runs along it.',
              'there is cheese under the ice. you cannot touch it. you herd it.']
        .concat(c.flagged('solved:b4_ice') ? [] : ['if the mouse gets stuck, ' + (NEU.keys ? NEU.keys.label('r') : 'r') + '. the ice forgives.']));
    },
    /* The engine's default "every plate has a block" rule cannot know
       about a mouse, so this room owns its win condition — and the
       mouse itself is driven from here, once per cell the player
       crosses. */
    solved: function (c) {
      var m = this.mouse, ch = this.cheese;
      var p = c.player;
      var cx = Math.floor(p.x / 16), cy = Math.floor((p.y - 1) / 16);
      /* The first call only records where you are standing: the engine
         asks every tick while you move, and the mouse must count
         cells crossed, not frames. */
      if (!this._cell) this._cell = { x: cx, y: cy };
      else if (this._cell.x !== cx || this._cell.y !== cy) {
        this._cell = { x: cx, y: cy };
        var es = c.ents();
        for (var i = 0; i < es.length; i++) if (es[i].crack && es[i].x === cx && es[i].y === cy) {
          this.cracks[es[i].crack.x + ',' + es[i].crack.y] = true; es[i].armed = true;
        }
        this._steps++;
        if (this._steps >= this.mouseEvery) {
          this._steps = 0;
          var next = nextMouseCell(this, c, cx, cy);
          if (!next) return false;   /* cornered: keep the herd, only the counter resets */
          m.x = next.x; m.y = next.y;
        }
      }
      if (m.x !== ch.x || m.y !== ch.y) return false;
      return true;   /* the stage swap lives in onSolved, after the move completes */
    },
    onReset: function () {
      if (E.warp) E.warp('b4_ice', 'west');
      resetHint('b4_ice');
    },
    onSolved: function (c) {
      if (this.stage < this.stages.length - 1) {
        /* intermediate stage: swap the ice now, with the large hit the engine just fired */
        var n = this.stage + 1;
        c.flag('b4_stage', n);
        if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        mouseStage(c, n);
        this.__solved = false;   /* the engine marked it; the next stage is not solved yet */
        return;
      }
      c.markSolved('b4_ice');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 3);
      say(c, ['the mouse reaches the cheese and stops, perfectly still.',
              'the east wall slides open.']);
    }
  };

  /* ══ B5 — two plates, one of you ════════════════════════════════
     Teaches that not every press is a push. The mirror holds the
     second plate: stand in front of it, press e, and it turns to
     face one plate or the other. The room only answers when you
     stand where the mirror is looking — you hold one plate, the
     mirror's gaze holds the other. It is nonsense and the room knows
     it is nonsense, which is why it works: the castle locks its own
     doors for fun.

     LAYOUT. A gallery of mirrors. The big gilt one hangs in the middle
     of the north wall; four smaller ones either side are dull and two
     are cracked. The plates sit symmetrically at (5,5) and (15,5) in
     brass settings. When the mirror looks at a plate, a dotted beam
     runs from its glass to that plate and the plate's eye lights; stand
     on the OTHER plate and your reflection appears on the held one —
     the rule, drawn. */
  var b5face = 0;   /* 0 = turned away, 1 = looks at the east plate, 2 = looks at the west plate */
  function mirrorTurn(c) {
    if (c.solved('b5_two')) { c.say(['the mirror is done with you. it looks at the wall now.'], 'narr'); return; }
    /* east <-> west from here on; away only before the first press */
    b5face = b5face === 1 ? 2 : 1;
    if (b5face === 1) c.say(['the mirror looks east.',
                                  'whatever stands over the east plate stands on the west one too.'], 'narr', ['eyes', 'plate']);
    else c.say(['the mirror looks west.',
                'whatever stands over the west plate stands on the east one too.'], 'narr', ['eyes', 'plate']);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (NEU.juice) NEU.juice.hit('small');
  }
  var B5 = {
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
    /* look-castle.js reads where the mirror is looking (beam, glints) */
    mirrorFace: function () { return b5face; },
    spawns: { west: { x: 1, y: 8, face: 'right' }, east: { x: 19, y: 8, face: 'left' } },
    entities: castleLook(12).concat([
      { t: 'plate', x: 5, y: 5, id: 'L', skin: 'mirrorplate' } as any,
      { t: 'plate', x: 15, y: 5, id: 'R', skin: 'mirrorplate' } as any,
      { t: 'npc', x: 10, y: 1, colour: '#8A8598', mirror: true, skin: 'mirror',
        run: function (c) { mirrorTurn(c); } } as any,
      { t: 'exit', x: 20, y: 8, to: 'b6_dark', spawn: 'west', locked: 'solved:b5_two', style: 'door',
        lines: ['the door has a plate on each side of the room and one of you.',
                'the mirror on the north wall is the other one. press ' + (NEU.keys ? NEU.keys.label('z') : 'z') + ' on it.'] } as any,
      { t: 'exit', x: 0, y: 8, to: 'b4_ice', spawn: 'east', style: 'curtain' } as any,
      Q('candelabra', 7, 3, { solid: true }), Q('candelabra', 13, 3, { solid: true }),
      Q('sconce', 1, 1), Q('sconce', 19, 1),
      Q('armour', 1, 10, { solid: true }), Q('armour', 19, 10, { solid: true }),
      Q('candles', 10, 10, { solid: true }),
      inspect('banner', 3, 5, ['a banner showing a mirror reflecting a smaller mirror.',
                                'the smaller mirror is reflecting a smaller banner. it goes on for a while.'])
    ]).concat(columns([3, 3, 17, 3])),
    /* One plate under the mirror's gaze, and you standing where it
       looks. The mirror turns with e; the room counts what it looks
       at as held. */
    solved: function (c) {
      if (!b5face) return false;
      var p = c.player;
      var cx = Math.floor(p.x / 16), cy = Math.floor((p.y - 1) / 16);
      var onL = (cx === 5 && cy === 5), onR = (cx === 15 && cy === 5);
      return (b5face === 1 && onR) || (b5face === 2 && onL);
    },
    onEnter: function (c) {
      b5face = 0;
      if (c.flagged('b5_seen')) return;
      c.flag('b5_seen', 1);
      say(c, ['two plates. there is nobody to hold the second one.',
              'the mirror on the north wall has opinions. press ' + (NEU.keys ? NEU.keys.label('z') : 'z') + ' on it.']
        .concat(c.flagged('solved:b5_two') ? [] : ['if the mirror looks the wrong way, ' + (NEU.keys ? NEU.keys.label('r') : 'r') + '. it will forget.']));
    },
    onSolved: function (c) {
      c.markSolved('b5_two');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 4);
      if (NEU.juice) NEU.juice.hit('large', { colour: '#7BE38A' });
      say(c, ['the plate under you sinks.', 'the mirror holds the other one.',
              'the door opens anyway. the castle is very pleased with itself.']);
    },
    onReset: function () { b5face = 0; resetHint('b5_two'); }
  };

  /* ══ B6 — the torch ═════════════════════════════════════════════
     A callback, not a reskin: the torch from the blackout, in a room
     that is about remembering a shape rather than finding a door.

     The dark is a function, not a number: the room answers the
     darkness every frame, and the answer changes the moment the
     torch is seated. While you carry the torch the light follows you
     through the room (the engine's `light` hook) — the dark stops
     being a wall the moment the light comes with you, which is the
     whole lesson. Take it at (2,6), put it in the cresset at (10,6),
     and the lights come back. The six blind alcoves are untouched —
     they are the shape you are meant to remember.

     LAYOUT. A crypt: the alcoves are sealed niches, a sarcophagus in
     each, cobwebs in every corner, bones where the dark was kindest.
     The torch hangs in a bracket by the west door (solid, so it can be
     found by touch); the cresset stands on scorched stone in the very
     middle of the cross-corridor. Lit, the room is a different place:
     you see for the first time what you walked past. */
  /* Six eyes are painted at the pocket mouths along the middle corridor.
     An eye looks along one grid direction until a wall; a socket is seen
     when its cell falls on that ray. Exactly one socket is on every open
     eye's ray, and the last two eyes open only once the torch has been
     carried past them — so the answer cannot be read from one spot.
     tests/fixes504.mjs enumerates these cells before the room is built. */
  var B6_EYES = [
    { x: 3,  y: 6, dir: 'east', pocket: 'nw', shut: false },
    { x: 4,  y: 6, dir: 'east', pocket: 'sw', shut: false },
    { x: 8,  y: 6, dir: 'east', pocket: 'nc', shut: false },
    { x: 9,  y: 6, dir: 'east', pocket: 'sc', shut: false },
    { x: 15, y: 6, dir: 'west', pocket: 'ne', shut: true  },
    { x: 16, y: 6, dir: 'west', pocket: 'se', shut: true  }
  ];
  var B6_SOCKETS = [ { x: 5, y: 6, n: 0 }, { x: 10, y: 6, n: 1 }, { x: 17, y: 6, n: 2 } ];
  var B6_RIGHT = 1;
  var b6carry = false, b6seated = -1, b6lit = false, b6ents = null;

  function b6TorchEnts() {
    var out = [], es = b6ents || [];
    for (var i = 0; i < es.length; i++) if (es[i].torch) out.push(es[i]);
    return out;
  }
  function takeTorch(c) {
    if (b6carry) { c.say(['you already have it.'], 'narr'); return; }
    if (b6lit) { c.say(['the torch stays in the cresset. it is not yours to carry again.'], 'narr'); return; }
    var es = c.ents(), i, was = b6seated >= 0;
    if (was) {
      for (i = 0; i < es.length; i++)
        if (es[i].socket && es[i].n === b6seated) { es[i].seated = false; break; }
      b6seated = -1;
    }
    /* the torch leaves the wall when it leaves the room with you —
       it was solid so it could be found by touch in the dark */
    b6ents = es;   /* R respawns the room's ents: the onEnter snapshot is stale */
    var ts = b6TorchEnts();
    for (i = 0; i < ts.length; i++) ts[i].dead = true;
    b6carry = true;
    if (NEU.save) NEU.save.flag('b6_carry', 1);   /* out of the room and back: still carried */
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (NEU.juice) NEU.juice.hit('small', { colour: '#FF8A3A' });
    c.say([was ? 'you lift the torch back out. the light walks with you.'
               : 'you take the torch. the light walks with you.'], 'narr');
  }
  function seatTorch(c, n) {
    if (b6lit) { c.say(['the socket is lit. it has been lit since you were last here.'], 'narr'); return; }
    if (b6seated === n) { takeTorch(c); return; }
    if (!b6carry) {
      c.say(['a socket in the wall, empty.', 'it is waiting for a light.'], 'narr', 'lamp');
      return;
    }
    b6carry = false; b6seated = n;
    if (NEU.save) NEU.save.flag('b6_carry', 0);
    var es = c.ents();
    for (var i = 0; i < es.length; i++)
      if (es[i].socket && es[i].n === n) es[i].seated = true;
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (n === B6_RIGHT) {
      b6lit = true;
      c.markSolved('b6_dark');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 5);
      if (NEU.juice) NEU.juice.hit('large', { colour: '#FF8A3A' });
      c.say(['it fits. light pours back into the room.',
             'the alcoves were always there. they just did not feel like admitting it.'], 'narr');
    } else {
      if (NEU.juice) NEU.juice.hit('tick');
      c.say(['the torch sits in the socket. nothing happens.',
             'you can lift it straight back out.'], 'narr', ['cross']);
    }
  }
  /* the old name stays the entry point for the one correct socket */
  function placeTorch(c) { seatTorch(c, B6_RIGHT); }
  function b6Plaque(s) {
    if (b6carry || b6lit || (s && s.flagged && s.flagged('solved:b6_dark')))
      return ['a brass plaque by the west door, lit at last:',
              '"set the light where every open eye can see it."'];
    return ['a brass plaque by the west door. the lettering is too fine to read without a light.'];
  }
  /* R12: lanterns you find and light stay lit and are saved, so the crypt
     fills in as you explore it instead of waiting for one magic torch. The
     skin draws the visible radius; this only owns the flag and the line. */
  function lightLantern(c, n) {
    var es = c.ents(), e = null, i;
    for (i = 0; i < es.length; i++) if (es[i].lantern && es[i].n === n) e = es[i];
    if (!e) return;
    if (e.lit) { c.say(['that one is lit already.'], 'narr'); return; }
    e.lit = true;
    if (NEU.save) NEU.save.flag('b6_lantern_' + n, 1);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (NEU.juice) NEU.juice.hit('small', { colour: '#FFC873' });
    c.say(['you lift the lantern down and light it.',
           'the dark gives back a little of itself.'], 'narr');
  }
  var B6 = {
    tileset: 'castle',
    eyes: B6_EYES, sockets: B6_SOCKETS,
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
      { t: 'npc', x: 2, y: 6, colour: '#E4A64A', solid: true, torch: true, skin: 'walltorch',
        run: function (c) { takeTorch(c); } } as any,
      { t: 'sign', x: 1, y: 5, plaque: true, skin: 'plaque', lines: b6Plaque } as any,
      { t: 'npc', x: 5, y: 6, colour: '#5A5470', socket: true, n: 0, skin: 'cresset',
        run: function (c) { seatTorch(c, 0); } } as any,
      { t: 'npc', x: 10, y: 6, colour: '#5A5470', socket: true, n: 1, correct: true, skin: 'cresset',
        run: function (c) { placeTorch(c); } } as any,
      { t: 'npc', x: 17, y: 6, colour: '#5A5470', socket: true, n: 2, skin: 'cresset',
        run: function (c) { seatTorch(c, 2); } } as any,
      { t: 'exit', x: 19, y: 6, to: 'b7_altar', spawn: 'west', locked: 'solved:b6_dark', style: 'gate',
        lines: ['an iron gate. there is no light on the other side of it either.',
                'it will not lift for somebody standing in the dark.'] } as any,
      { t: 'exit', x: 0, y: 6, to: 'b5_two', spawn: 'east', style: 'arch', via: 'door' } as any,
      /* no wall torches here: the dark is the puzzle */
      Q('bones', 6, 2), Q('bones', 13, 10, { seed: 1 }), Q('rubble', 18, 2), Q('bones', 1, 10),
      /* nothing solid in the corridors: they are one cell wide and the
         dark is enough of an obstacle */
      Q('candles', 6, 10, { lightIf: 'solved:b6_dark' }), Q('rubble', 1, 2),
      /* three lanterns to find. Each lit one is its own saved light pool,
         so the room reads as a place before you solve anything. */
      { t: 'npc', x: 3, y: 2, colour: '#E4C46A', lantern: true, n: 0, skin: 'lantern', look: 'lamp',
        run: function (c) { lightLantern(c, 0); } },
      { t: 'npc', x: 10, y: 2, colour: '#E4C46A', lantern: true, n: 1, skin: 'lantern', look: 'lamp',
        run: function (c) { lightLantern(c, 1); } } as any,
      { t: 'npc', x: 16, y: 10, colour: '#E4C46A', lantern: true, n: 2, skin: 'lantern', look: 'lamp',
        run: function (c) { lightLantern(c, 2); } } as any,
      hollow(16, 2, 'b6_hollow',
        ['this stone knight sounds hollow when you knock.',
         'inside: a note. "do not tell the others about the biscuit tin."',
         'there is no biscuit tin.'],
        'the hollow knight. still empty, still smug.')
    ]),
    onEnter: function (c) {
      b6ents = c.ents();
      b6seated = -1;
      b6lit = !!c.flagged('solved:b6_dark');
      b6carry = !b6lit && !!c.flagged('b6_carry');   /* the torch is still in your hand */
      /* the torch went into the right socket for good; it does not hang
         on the wall again. A wrong socket is never remembered. */
      for (var i = 0; i < b6ents.length; i++) {
        if (b6ents[i].torch && (b6lit || b6carry)) b6ents[i].dead = true;
        if (b6ents[i].socket) b6ents[i].seated = !!(b6lit && b6ents[i].correct);
        if (b6ents[i].lantern) b6ents[i].lit = !!c.flagged('b6_lantern_' + b6ents[i].n);
      }
      if (c.flagged('b6_seen')) return;
      c.flag('b6_seen', 1);
      say(c, ['the lights here have been out for some time.',
              'you have done this before.']
        .concat(c.flagged('solved:b6_dark') ? [] : ['if the dark wins, ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts it over. the torch goes back on its wall.']));
    },
    /* Raised ambient: walls and pockets read as silhouettes, so the room
       hides only the information the eyes carry, not its shape. */
    dark: function () { return b6lit ? 0 : 72; },
    light: function (c) { return b6carry ? { x: c.player.x, y: c.player.y } : null; },
    carry: function () { return b6carry; },
    seated: function () { return b6seated; },
    onReset: function () {
      b6carry = false; b6seated = -1; b6lit = false;
      if (NEU.save) NEU.save.flag('b6_carry', 0);
      var es = b6ents || [];
      for (var i = 0; i < es.length; i++) {
        if (es[i].torch) es[i].dead = false;
        if (es[i].socket) es[i].seated = false;
      }
      resetHint('b6_dark');
    }
  };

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

  /* ── the altar's trapdoor ─────────────────────────────────────────
     First visit after solved:b6_dark stages the seal in real time:
     0-400 glow, 200-1200 twelve embers, 400 rumble + a 2 px kick,
     900-1300 bars retract, 1300-2100 the two halves slide 14 px apart
     in four steps, 1300-2300 dust, and at 2300 the centre becomes
     enterable and trap_open is saved. Reduced motion compresses the
     whole show into 800 ms and drops the kick. The clock is elapsed
     real time, not a count of frames. */
  var TRAP_T = { glow: 400, ember: 200, kick: 400, bars: 900, slide: 1300, done: 2300 };
  var TRAP_FAST = 800;
  var trap = null;
  function trapNow() {
    return trap ? (Date.now() - trap.t0) * (trap.fast ? TRAP_T.done / TRAP_FAST : 1) : 0;
  }
  function trapState() {
    var open = !!(NEU.save && NEU.save.flagged('trap_open'));
    if (!trap) return { t: TRAP_T.done, phase: open ? 'open' : 'shut', open: open,
                        glow: 0, embers: 0, kick: 0, bars: open ? 1 : 0,
                        halves: open ? 4 : 0, dust: 0 };
    var t = trapNow();
    return {
      t: t,
      phase: t < TRAP_T.glow ? 'glow' : t < TRAP_T.bars ? 'ember' :
             t < TRAP_T.slide ? 'bars' : t < TRAP_T.done ? 'slide' : 'open',
      open: t >= TRAP_T.done,
      glow: Math.min(1, t / TRAP_T.glow),
      embers: t < TRAP_T.ember ? 0 : Math.min(1, (t - TRAP_T.ember) / 1000),
      kick: (!trap.fast && t >= TRAP_T.kick && t < TRAP_T.kick + 120) ? 2 : 0,
      bars: t < TRAP_T.bars ? 0 : Math.min(1, (t - TRAP_T.bars) / 400),
      halves: t < TRAP_T.slide ? 0 : Math.min(4, Math.floor((t - TRAP_T.slide) / 200)),
      dust: t < TRAP_T.slide ? 0 : Math.min(1, (t - TRAP_T.slide) / 1000)
    };
  }
  function trapTick() {
    if (!trap) return;
    var t = trapNow();
    if (t >= TRAP_T.kick && !trap.kicked) {
      trap.kicked = 1;
      if (!trap.fast && NEU.juice && NEU.juice.hit) NEU.juice.hit('medium', { colour: '#FF8A3A' });
    }
    if (t >= TRAP_T.done) {
      if (NEU.save) NEU.save.flag('trap_open', 1);
      trap = null;
      return;
    }
    trap.c.later(trapTick, 16);
  }
  function startTrap(c) {
    if (trap || !c.flagged('solved:b6_dark') || c.flagged('trap_open')) return;
    trap = { c: c, t0: Date.now(), fast: crackReduced(), kicked: 0 };
    c.later(trapTick, 16);
  }

  /* the chapel's compound puzzle, savanna hearth style: three braziers
     along the north wall in order, AND the stone block on its plate.
     b6 stays torch-only: its corridors are one cell wide and too dark
     to push anything in safely. */
  var b7order = [];
  function lightB7(c, n) {
    var es = c.ents(), b = null, i;
    for (i = 0; i < es.length; i++) if (es[i].t === 'brazier' && es[i].n === n) b = es[i];
    if (!b || b.lit) return;
    if (b7order.length !== n) {
      for (i = 0; i < es.length; i++) if (es[i].t === 'brazier') es[i].lit = false;
      b7order = [];
      say(c, ['they go out.', 'west to east. the chapel is not subtle.']);
      return;
    }
    b.lit = true;
    b7order.push(n);
    if (b7order.length === 3) {
      c.flag('b7_lit', 1);
      c.check();
    }
  }

  var B7 = {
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
      { t: 'brazier', x: 4, y: 2, n: 0, solid: true, run: function (c) { lightB7(c, 0); } },
      { t: 'brazier', x: 9, y: 2, n: 1, solid: true, run: function (c) { lightB7(c, 1); } },
      { t: 'brazier', x: 14, y: 2, n: 2, solid: true, run: function (c) { lightB7(c, 2); } },
      { t: 'block', x: 4, y: 8, push: true } as any,
      { t: 'plate', x: 6, y: 8 },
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
         It stays shut for the length of its own reveal (see trapState). */
      { t: 'exit', x: 11, y: 3, to: 'b8_arena', spawn: 'drop', locked: 'trap_open', style: 'hatch',
        walk: false, label: 'seal',
        lines: ['a stone seal set into the floor, iron bars across it.',
                'something under it has a heartbeat.'] },
      { t: 'exit', x: 0, y: 6, to: 'b6_dark', spawn: 'east', locked: 'solved:b6_dark', style: 'door',
        lines: ['a door, barred from the other side.',
                'whatever is through there, you will come at it the long way first.'] } as any,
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
    trapState: trapState,
    solved: function (c) { return !!c.flagged('b7_lit') && !!c.entHere(6, 8, 'block'); },
    onReset: function () { b7order = []; if (NEU.save) NEU.save.flag('b7_lit', 0); },
    onSolved: function (c) {
      c.markSolved('b7_altar');
      if (NEU.save) NEU.save.addCoins(30);
      say(c, ['the fires hold, and the stone settles onto its plate.',
              'somebody left coins in the ash circle. you take them. the chapel does not argue.']);
    },
    onEnter: function (c) {
      if (!c.flagged('b7_seen')) {
        c.flag('b7_seen', 1);
        say(c, ['three fires along the north wall, west to east. and the stone block on the flat stone.',
                (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over if the fires go out.']);
      }
      /* later() timers die with a visit, so a fresh arrival restarts an
         unfinished reveal; a saved trap_open skips the show entirely */
      trap = null;
      startTrap(c);
      /* the braziers respawn cold each visit, so the order and its flag
         do too, until the room itself is solved */
      b7order = [];
      if (!c.flagged('solved:b7_altar')) c.flag('b7_lit', 0);
    }
  };

  /* ── b_world: b1...b7 as areas of one room (b8 stays its own room,
     behind the b7 seal hatch). Gate exits between neighbouring areas
     are same-room exits on the seam wall: locked they bump-talk,
     open they land one cell inside the next area. ── */
  var CASTLE_SRC = [
    { id: 'b1_throne', def: B1, x: 0, y: 0, dflt: 'south' },
    { id: 'b2_blocks', def: B2, x: 23, y: 2, dflt: 'west' },
    { id: 'b3_braziers', def: B3, x: 44, y: 2, dflt: 'west' },
    { id: 'b4_ice', def: B4, x: 67, y: 2, dflt: 'west' },
    { id: 'b5_two', def: B5, x: 87, y: 0, dflt: 'west' },
    { id: 'b6_dark', def: B6, x: 108, y: 2, dflt: 'west' },
    { id: 'b7_altar', def: B7, x: 128, y: 2, dflt: 'west' }
  ];
  var CASTLE_INTERN: any = { b1_throne: 1, b2_blocks: 1, b3_braziers: 1, b4_ice: 1, b5_two: 1, b6_dark: 1, b7_altar: 1 };
  function b4Enter(c) {
    if (!B4.stages[0].grid) B4.stages[0].grid = B4.tiles.split('\n');
    var last = B4.stages.length - 1;
    var saved = Math.floor(Number(NEU.save && NEU.save.flag('b4_stage')) || 0);
    mouseStage(c, c.flagged('solved:b4_ice') ? last : Math.max(0, Math.min(last, saved)));
    if (c.flagged('solved:b4_ice')) { B4S.mouse.x = B4S.cheese.x; B4S.mouse.y = B4S.cheese.y; }
    if (c.flagged('b4_seen')) return;
    c.flag('b4_seen', 1);
    say(c, ['the middle of the room is a frozen pool, and something small moves under it.',
            'it takes one step for every three of yours. the paw print shows where it would go.',
            'it scurries straight away from you. if something is in the way, it runs along it.',
            'there is cheese under the ice. you cannot touch it. you herd it.']
      .concat(c.flagged('solved:b4_ice') ? [] : ['if the mouse gets stuck, ' + (NEU.keys ? NEU.keys.label('r') : 'r') + '. the ice forgives.']));
  }
  function b4Step(c) {
    var m = B4S.mouse, p = c.player;
    var cx = Math.floor(p.x / 16), cy = Math.floor((p.y - 1) / 16);
    if (!B4S._cell) B4S._cell = { x: cx, y: cy };
    else if (B4S._cell.x !== cx || B4S._cell.y !== cy) {
      B4S._cell = { x: cx, y: cy };
      var es = c.ents(), i;
      for (i = 0; i < es.length; i++) if (es[i].crack && es[i].x === cx && es[i].y === cy) {
        B4S.cracks[es[i].crack.x + ',' + es[i].crack.y] = true; es[i].armed = true;
      }
      B4S._steps++;
      if (B4S._steps >= 3) {
        B4S._steps = 0;
        var nx = nextMouseCell(null, c, cx, cy);
        if (!nx) return false;
        m.x = nx.x; m.y = nx.y;
      }
    }
    return m.x === B4S.cheese.x && m.y === B4S.cheese.y;
  }
  function castleAreaDef(id) {
    for (var i = 0; i < CASTLE_SRC.length; i++) if (CASTLE_SRC[i].id === id) return CASTLE_SRC[i].def;
    return null;
  }
  function castleArea(s) {
    var spawns: any = {}, map: any = {}, k, ents = [], src = s.def.entities || [], i, e;
    for (k in s.def.spawns || {}) {
      spawns[s.id + '_' + k] = { x: s.def.spawns[k].x, y: s.def.spawns[k].y, face: s.def.spawns[k].face };
      map[k] = s.id + '_' + k;
    }
    for (i = 0; i < src.length; i++) {
      e = src[i];
      if (e.t === 'castlefloor' || e.t === 'castlefx') continue;
      if (e.t === 'exit' && CASTLE_INTERN[e.to]) continue;
      ents.push(e);
    }
    var def: any = { id: s.id, x: s.x, y: s.y, tiles: s.def.tiles, spawns: spawns, spawn: s.id + '_' + s.dflt, spawnMap: map, entities: ents };
    def.onEnter = function (c) {
      if (s.id === 'b4_ice') { b4Enter(c); return; }
      if (s.def.onEnter) s.def.onEnter(c);
    };
    return def;
  }
  function castleAreaId(c) {
    var p = c && c.player, cx, cy, i, a;
    if (!p || !CASTLE || !CASTLE.areas) return null;
    cx = Math.floor(p.x / 16); cy = Math.floor((p.y - 1) / 16);
    for (i = 0; i < CASTLE.areas.length; i++) {
      a = CASTLE.areas[i];
      if (cx >= a.x0 && cx <= a.x1 && cy >= a.y0 && cy <= a.y1) return a.id;
    }
    return null;
  }
  function castleSolved(c) {
    var area = castleAreaId(c);
    if (area === 'b4_ice' && !c.flagged('solved:b4_ice') && b4Step(c) && c.markSolved && c.say) {
      if (B4S.stage < B4.stages.length - 1) {
        var n = B4S.stage + 1;
        c.flag('b4_stage', n);
        if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        mouseStage(c, n);
      } else {
        c.markSolved('b4_ice');
        if (NEU.quest) NEU.quest.bump('a4_rooms', 3);
        say(c, ['the mouse reaches the cheese and stops, perfectly still.',
                'the east wall slides open.']);
      }
    }
    var b2done = !!(c.flagged('b2_ash') && c.entHere && c.entHere(29, 5, 'block') && c.entHere(37, 5, 'block') &&
      !c.entHere(29, 5, 'block').decoy && !c.entHere(37, 5, 'block').decoy);
    if (!c.flagged('solved:b2_blocks') && b2done && c.markSolved && c.say) B2.onSolved(c);
    var pcx = c.player ? Math.floor(c.player.x / 16) : -1, pcy = c.player ? Math.floor((c.player.y - 1) / 16) : -1;
    var b5on = !!(b5face && ((b5face === 1 && pcx === 102 && pcy === 5) || (b5face === 2 && pcx === 92 && pcy === 5)));
    if (!c.flagged('solved:b5_two') && b5on && c.markSolved && c.say) B5.onSolved(c);
    var b7done = !!(c.flagged('b7_lit') && c.entHere && c.entHere(134, 10, 'block'));
    if (!c.flagged('solved:b7_altar') && b7done && c.markSolved && c.say) B7.onSolved(c);
    return b2done && c.flagged('solved:b3_braziers') && c.flagged('solved:b4_ice') &&
           (c.flagged('solved:b5_two') || b5on) && c.flagged('solved:b6_dark') &&
           (c.flagged('solved:b7_altar') || b7done);
  }
  function castleReset() {
    var c: any = E.api, area = castleAreaId(c), fl = function (k) { return !!(NEU.save && NEU.save.flagged(k)); };
    if (!fl('solved:b2_blocks')) { b2picked = ''; if (NEU.save) NEU.save.flag('b2_ash', 0); }
    if (!fl('solved:b3_braziers')) b3seq = [];
    if (!fl('solved:b5_two')) b5face = 0;
    if (!fl('solved:b7_altar')) { b7order = []; if (NEU.save) NEU.save.flag('b7_lit', 0); }
    if (!fl('solved:b6_dark') && area === 'b6_dark') {
      b6ents = c ? c.ents() : b6ents;
      B6.onReset();
    } else if (b6ents && c) b6ents = c.ents();
    if (!fl('solved:b4_ice') && c && area === 'b4_ice') {
      var last = B4.stages.length - 1;
      var saved = Math.max(0, Math.min(last, Math.floor(Number(NEU.save && NEU.save.flag('b4_stage')) || 0)));
      mouseStage(c, saved);
    }
    if (!area || fl('solved:' + area)) return;
    if (area === 'b4_ice') { if (E.warp) E.warp('b4_ice', 'west'); resetHint('b4_ice'); return; }
    var d = castleAreaDef(area);
    if (area === 'b6_dark') return; /* B6.onReset already ran above */
    if (d && (d as any).onReset) (d as any).onReset();
  }
  var CASTLE_SHAFTS: any = [], CASTLE_EYES: any = [], CASTLE_SOCKETS: any = [], ci, cs;
  for (ci = 0; ci < CASTLE_SRC.length; ci++) {
    cs = CASTLE_SRC[ci];
    var shs = cs.def.shafts || [], si;
    for (si = 0; si < shs.length; si++) {
      var se: any = [shs[si][0] + cs.x, shs[si][1], shs[si][2], shs[si][3], shs[si][4], cs.y];
      CASTLE_SHAFTS.push(se);
    }
  }
  for (ci = 0; ci < B6_EYES.length; ci++) CASTLE_EYES.push({ x: B6_EYES[ci].x + 108, y: B6_EYES[ci].y + 2, dir: B6_EYES[ci].dir, pocket: B6_EYES[ci].pocket, shut: B6_EYES[ci].shut });
  for (ci = 0; ci < B6_SOCKETS.length; ci++) CASTLE_SOCKETS.push({ x: B6_SOCKETS[ci].x + 108, y: B6_SOCKETS[ci].y + 2, n: B6_SOCKETS[ci].n });
  var CASTLE = E.merge('b_world', CASTLE_SRC.map(castleArea), { tileset: 'castle', extra: {
    shafts: CASTLE_SHAFTS,
    clues: B3.clues,
    eyes: CASTLE_EYES,
    sockets: CASTLE_SOCKETS,
    shade: function (c) {
      var a = castleAreaId(c) || (E.where && E.where() && E.where().room);
      if (a === 'b3_braziers') return typeof B3.shade === 'function' ? B3.shade(c) : 0.6;
      return { b1_throne: 0.55, b2_blocks: 0.5, b4_ice: 0.35, b5_two: 0.42, b7_altar: 0.55 }[a || ''] || 0;
    },
    dark: function (c) { return castleAreaId(c) === 'b6_dark' ? (b6lit ? 0 : 72) : 0; },
    light: function (c) { return b6carry && c && c.player ? { x: c.player.x, y: c.player.y } : null; },
    carry: function () { return b6carry; },
    seated: function () { return b6seated; },
    mirrorFace: function () { return b5face; },
    trapState: trapState,
    castFx: function () { return castState(); },
    doorCtx: B1.doorCtx,
    solved: castleSolved,
    onSolved: function (c) { c.markSolved('b_world'); },
    onReset: castleReset,
    cracks: B4S.cracks, b4State: B4S,
    stage: 0,
    stages: B4.stages,
    mouseEvery: 3,
    _cell: null, _steps: 0,
    mouseAt: function () { return { x: B4S.mouse.x, y: B4S.mouse.y }; },
    mouseSet: function (x, y) { B4S.mouse.x = x; B4S.mouse.y = y; B4S._cell = null; B4S._steps = 1; },
    cheeseAt: function () { return { x: B4S.cheese.x, y: B4S.cheese.y }; },
    nextCell: function () {
      var c: any = E.api;
      if (!c || CASTLE.__solved) return null;
      var p = c.player, cx = Math.floor(p.x / 16), cy = Math.floor((p.y - 1) / 16), h: any = B4S._hint, nc = 0, k;
      for (k in B4S.cracks) if (Object.prototype.hasOwnProperty.call(B4S.cracks, k)) nc++;
      if (h && h.cx === cx && h.cy === cy && h.mx === B4S.mouse.x && h.my === B4S.mouse.y && h.stage === B4S.stage && h.nc === nc)
        return h.next ? { x: h.next.x, y: h.next.y } : null;
      var nx = nextMouseCell(null, c, cx, cy);
      B4S._hint = { cx: cx, cy: cy, mx: B4S.mouse.x, my: B4S.mouse.y, stage: B4S.stage, nc: nc, next: nx ? { x: nx.x, y: nx.y } : null };
      return nx;
    }
  } });
  /* live views of the b4 mouse state (look + suites poke these) */
  Object.defineProperty(CASTLE, 'mouse', { enumerable: true, configurable: true, get: function () { return B4S.mouse; }, set: function (v) { B4S.mouse = v; } });
  Object.defineProperty(CASTLE, 'cheese', { enumerable: true, configurable: true, get: function () { return B4S.cheese; }, set: function (v) { B4S.cheese = v; } });
  Object.defineProperty(CASTLE, '_cell', { enumerable: true, configurable: true, get: function () { return B4S._cell; }, set: function (v) { B4S._cell = v; } });
  Object.defineProperty(CASTLE, '_steps', { enumerable: true, configurable: true, get: function () { return B4S._steps; }, set: function (v) { B4S._steps = v; } });
  /* seam tiles: forward gates sit on solid '+' cells, returns open '.' */
  setTile(CASTLE, 22, 8, '+'); setTile(CASTLE, 23, 8, '.');
  setTile(CASTLE, 43, 8, '+'); setTile(CASTLE, 44, 8, '.');
  setTile(CASTLE, 66, 8, '+'); setTile(CASTLE, 67, 8, '.');
  setTile(CASTLE, 86, 8, '+'); setTile(CASTLE, 87, 8, '.');
  setTile(CASTLE, 107, 8, '+'); setTile(CASTLE, 108, 8, '.');
  setTile(CASTLE, 127, 8, '+'); setTile(CASTLE, 128, 8, '+');
  CASTLE.entities.push({ t: 'castlefloor', x: 0, y: 0 } as any, { t: 'castlefx', x: 0, y: 14, roomSpan: true } as any);
  CASTLE.entities.push(
    { t: 'exit', x: 22, y: 8, to: 'b_world', spawn: 'b2_blocks_west', locked: 'witch_met', style: 'door', via: 'door',
      lines: ['a heavy door, and it is locked from her side.', 'she has not told you about it yet. go and be told.'] } as any,
    { t: 'exit', x: 23, y: 8, to: 'b_world', spawn: 'b1_throne_north', style: 'arch', via: 'door' } as any,
    { t: 'exit', x: 43, y: 8, to: 'b_world', spawn: 'b3_braziers_west', locked: 'solved:b2_blocks', style: 'door',
      lines: ['a door with no handle, set flush in the wall.', 'it opens when both pale plates hold a stone.'] } as any,
    { t: 'exit', x: 44, y: 8, to: 'b_world', spawn: 'b2_blocks_east', style: 'curtain' } as any,
    { t: 'exit', x: 66, y: 8, to: 'b_world', spawn: 'b4_ice_west', locked: 'solved:b3_braziers', style: 'gate',
      lines: ['an iron gate, cold to the touch.', 'it lifts when all four braziers hold, lit in the order the room gives.'] } as any,
    { t: 'exit', x: 67, y: 8, to: 'b_world', spawn: 'b3_braziers_east', style: 'arch', via: 'door' } as any,
    { t: 'exit', x: 86, y: 8, to: 'b_world', spawn: 'b4_ice_east', locked: 'solved:b4_ice', style: 'door',
      lines: ['the door is frozen into its frame.', 'it opens when the mouse reaches the cheese.'] } as any,
    { t: 'exit', x: 87, y: 8, to: 'b_world', spawn: 'b4_ice_east', style: 'curtain' } as any,
    { t: 'exit', x: 107, y: 8, to: 'b_world', spawn: 'b6_dark_west', locked: 'solved:b5_two', style: 'door',
      lines: ['the door has a plate on each side of the room and one of you.',
              'the mirror on the north wall is the other one. press ' + (NEU.keys ? NEU.keys.label('z') : 'z') + ' on it.'] } as any,
    { t: 'exit', x: 108, y: 8, to: 'b_world', spawn: 'b5_two_east', style: 'arch', via: 'door' } as any,
    { t: 'exit', x: 127, y: 8, to: 'b_world', spawn: 'b7_altar_west', locked: 'solved:b6_dark', style: 'gate',
      lines: ['an iron gate. there is no light on the other side of it either.',
              'it will not lift for somebody standing in the dark.'] } as any,
    { t: 'exit', x: 128, y: 8, to: 'b_world', spawn: 'b6_dark_east', locked: 'solved:b6_dark', style: 'door',
      lines: ['a door, barred from the other side.',
              'whatever is through there, you will come at it the long way first.'] } as any
  );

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
    onEnter: function (c) {
      if (NEU.summon) NEU.summon.enter(c);
      if (c.flagged('scal_dead')) {
        if (c.flagged('b8_after')) return;
        c.flag('b8_after', 1);
        say(c, ['the circle is cracked straight through.',
                'everything in here that was burning has stopped.',
                'even the dark feels lighter.']);
        return;
      }
      say(c, ['the air in here tastes like struck matches.',
              'something under the floor has a heartbeat. it is not yours.',
              'you can still go back. the save point is right there.']);
    },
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
     Behind the root north of the campfire: a small cave with two
     stones to push onto two plates. The rule is the same as B2 but
     smaller: each stone needs a turn. The far door is a way into the
     deep woods and only opens once the plates hold. */

  /* Locked exits: an exit with `locked` refuses until the flag is set,
     and says which room it is waiting on rather than nothing. */
  NEU.act4Rooms = ['a1_clearing','a1_hollow','a2_path','a3_fork','b1_throne','b2_blocks',
                   'b3_braziers','b4_ice','b5_two','b6_dark','b7_altar','b8_arena'];
})();
