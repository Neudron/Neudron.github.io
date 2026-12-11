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
      ['the stone only travels one cell per push. stand behind it, away from the plate.',
       'east first, round the second pillar cluster, then north. count the walls before every push.'],
      ['a stone in a corner stays there for good.',
       'the plate is on the dais. the road there bends twice.'] ],
    b3_braziers: [
      ['the plaque and the lectern are both true, and neither is the whole order.',
       'put the two together and see which place is still empty.'],
      ['work out which brazier must come first, then which must come last.',
       'start from the fire that must come before another, then follow the chain.'] ],
    b4_ice: [
      ['the bells ring highest first: northmost, west before east.',
       'a wrong step silences every bell and starts the count again.'],
      ['the lectern by the west door says the order plainly.',
       'mind the ice: it slides you off the line you want.'] ],
    b5_two: [
      ['something in this gallery is the key. it is lying around somewhere.',
       'look where the pillar shadows hide the floor.'],
      ['the keyhole by the east door wants brass, not strength.',
       'check the north-east bay, behind the pillars.'] ],
    b6_dark: [
      ['the dark is the wall. take the torch so the light walks with you.',
       'seat it in the cresset where the ways meet, in the middle.'],
      ['the bracket is by the west door. the socket is the scorched stone in the centre.',
       'light the lanterns you find; the dark gives back a little at a time.'] ]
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
    x0 = 13 * T; y0 = 15 * T;   /* a_woods coords: A1 local (13,7) + the +8 north shift */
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
    /* the woods' one teaching puzzle, two pushes east along the south
       path: a fallen log onto the flat stone. on the bottom path on
       purpose, so the long walk east along the top stays a walk. */
    entities: woodsLook(11).concat([
      { t: 'plate', x: 5, y: 7 },
      { t: 'block', x: 3, y: 7, push: true } as any,
      /* signpost npc, not t:'sign': run reads the reset key at read time (merge copies props, so a getter would freeze) */
      { t: 'npc', x: 4, y: 6, colour: '#4A4560', look: 'signpost', solid: true, run: function (c) { c.say(['a fallen log on the south path, and a flat stone past it.',
              'push the log onto the stone. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over.'], 'narr'); } } as any,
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
      '#....|...#',
      '#........#',
      '#....|...#',
      '#........#',
      '#........#',
      '#........#',
      '####.#####'
    ].join('\n'),
    spawns: { south: { x: 4, y: 6, face: 'up' }, default: { x: 4, y: 6, face: 'up' } },
    entities: woodsLook(8).concat([
      { t: 'plate', x: 1, y: 1 },
      { t: 'plate', x: 8, y: 6 },
      { t: 'block', x: 2, y: 2, push: true } as any,
      { t: 'block', x: 7, y: 5, push: true } as any,
      P('lantern', 1, 4, { solid: true }), P('shrooms', 8, 1), P('ferns', 3, 6),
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
    /* the hollow pocket north of the clearing, behind the root gate;
       wex_hollow_trunk stays its own room beyond the hollow's north door */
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
     wall's face, tall enough to hang a window on.

     REWORKED from zero (t3/scal-room-rework): every room rebuilt bigger
     on a parametric grid, every puzzle reimagined. The push-block
     mechanic lives in b2 ONLY. Room ids, spawn names and the
     solved:b2..b6 flag chain are unchanged, so old saves and the dev
     chain walk the same road. No forced text: nothing says anything on
     enter or on solve; signs, plaques and NPCs answer when pressed. */
  function grid(w, h, fn) {
    var rows = [], x, y;
    for (y = 0; y < h; y++) {
      var row = '';
      for (x = 0; x < w; x++) {
        var ch = (x === 0 || y === 0 || x === w - 1 || y === h - 1) ? '#' : '.';
        var o = fn ? fn(x, y) : null;
        if (o) ch = o;
        row += ch;
      }
      rows.push(row);
    }
    return rows.join('\n');
  }
  function atSet(list, ch) {
    var m = {};
    for (var i = 0; i < list.length; i++) m[list[i][0] + ',' + list[i][1]] = ch;
    return function (x, y) { return m[x + ',' + y] || null; };
  }
  function both(a, b) { return function (x, y) { return a(x, y) || b(x, y); }; }
  function band(x0, x1, y) { return function (x, yy) { return (yy === y && x >= x0 && x <= x1) ? '|' : null; }; }
  function vband(y0, y1, x) { return function (xx, y) { return (xx === x && y >= y0 && y <= y1) ? '|' : null; }; }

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
  /* Flavour-only inspectables. Each has its own line and a castle
     skin from look-castle.js. None owns an item, a flag or a door, and
     none is solid: the castle's one-cell corridors must stay walkable. */
  function inspect(v, x, y, lines) {
    return { t: 'npc', textlessCue: 'eyes', skin: v, look: v === 'statue' ? 'stone' : v, x: x, y: y, lines: lines };
  }
  /* Something you notice by knocking. The first look spends the flag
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
     Bigger nave, same lie and evidence: two thrones on the dais, the
     soot between them, the witch by the first throne, and the east
     door locked from her side until she has been asked. Nothing is
     said on entry; everything here is pressed for. */
  function throneZero(c) {
    if (c.flagged('throne_zero')) { say(c, ['a 0, cut into the stone. older than the thrones.']); return; }
    if (!c.has('nova')) { say(c, ['the stone between the thrones is scorched black.', 'whatever burned here burned hot.']); return; }
    c.flag('throne_zero', 1);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#B892FF' });
    say(c, ['you let the grave nova go against the soot.', 'it peels away. cut deep underneath: 0.']);
  }
  var B1 = {
    tileset: 'castle',
    tiles: grid(29, 17, function (x, y) {
      if (y >= 2 && y <= 4 && x >= 8 && x <= 20) return 'D';
      if (y === 5 && x >= 8 && x <= 20 && (x < 11 || x > 17)) return 'd';
      if (x >= 13 && x <= 15 && y >= 5 && y <= 15) return '_';
      if (x === 4 || x === 24) return (y === 3 || y === 6 || y === 9 || y === 12) ? '|' : null;
      return null;
    }),
    shafts: [[6, 90, 18, 0.3], [22, 90, 18, -0.3], [14, 110, 26, 0]],
    shade: 0.55,
    spawns: { south: { x: 14, y: 15, face: 'up' }, north: { x: 27, y: 8, face: 'left' } },
    entities: castleLook(17).concat([
      { t: 'exit', x: 14, y: 16, to: 'a_woods', spawn: 'castle', style: 'arch' } as any,
      Q('throne', 12, 2, { solid: true }),
      { t: 'npc', x: 16, y: 2, colour: '#3A2140', look: 'throne', skin: 'throne2', solid: true,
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
            if (es[i].t === 'npc' && es[i].x === 16 && es[i].y === 2) self = es[i];
          if (!self || !c.sit(self)) return;
          if (!c.flagged('throne2_sit')) c.say(self.lines(c), 'narr');
          if (NEU.save) NEU.save.flag('throne2_sit', 1);
        } },
      { t: 'npc', x: 14, y: 2, colour: '#2A2030', look: 'inscription', skin: 'scorch', run: throneZero } as any,
      { t: 'npc', x: 12, y: 4, colour: '#C2405F', key: 'witch', skin: 'witchcast', solid: true,
        lines: ['...'],
        run: function (c) { witchTalk(c); } } as any,
      { t: 'exit', x: 28, y: 8, to: 'b2_blocks', spawn: 'west', locked: 'witch_met', style: 'door', via: 'door',
        lines: ['a heavy door, and it is locked from her side.',
                'she has not told you about it yet. go and be told.'] } as any,
      Q('candelabra', 9, 3, { solid: true }), Q('candelabra', 19, 3, { solid: true }),
      Q('sconce', 10, 1), Q('sconce', 18, 1),
      Q('armour', 2, 14, { solid: true }), Q('armour', 26, 14, { solid: true }),
      Q('glow', 6, 6, { r: 50 }), Q('glow', 22, 6, { r: 50 }), Q('glow', 14, 9, { r: 64 }), Q('glow', 14, 4, { r: 54, col: '#FFC873', g: 0.08 }),
      Q('statue', 7, 5, { solid: true }), Q('statue', 21, 5, { solid: true }),
      Q('urn', 5, 13, { solid: true }), Q('urn', 23, 13, { solid: true }),
      Q('bones', 4, 12), Q('rubble', 24, 12),
      Q('candles', 10, 14, { solid: true }), Q('candles', 18, 14, { solid: true, seed: 1 }),
      inspect('banner', 8, 10, ['a banner. the crest is a teapot.',
                                'nobody in the castle will explain the teapot.']),
      inspect('bookshelf', 21, 10, ['a shelf: "Proper Grave Care", "Proper Grave Care, Again",',
                                    '"Proper Grave Care: The Earlier Years".',
                                    'the castle takes its graves seriously.']),
      inspect('statue', 11, 12, ['a stone knight with a point-down sword.',
                                 'the nose is polished. somebody has been asking it for luck for a very long time.'])
    ]).concat(columns([4, 3, 24, 3, 4, 6, 24, 6, 4, 9, 24, 9, 4, 12, 24, 12])),
    castFx: function () { return castState(); },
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
    onEnter: function () { cast = null; }
  } as any;

  var witchLines = [
    ["oh good. someone came.", 'witch'],
    ["there is a thing in the back of my castle and it will not leave.", 'witch'],
    ["small. loud. very rude about it.", 'witch'],
    ["the rooms between here and there lock themselves. they are fond of that.", 'witch'],
    ["solve them and i will deal with the rest. go on.", 'witch']
  ];

  /* ── the door she opens herself ─────────────────────────────────── */
  var cast = null;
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
  var BOLT_TO = { x: 28 * 16 - 4, y: 8 * 16 + 8 };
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

  /* ══ B2 — one stone, one plate ═══════════════════════════════════
     The castle's only push-block room. One loose stone stands in the
     south-west; its plate waits on the north-east dais. Two pillar
     clusters bend the road between them, so the stone has to go east
     first, then north, then east again — a corner taken wrong costs
     a reset, never a bricked room (the floor is open). The rule is
     told on first entry; there is no lectern in the merged castle. */
  var B2 = {
    tileset: 'castle',
    tiles: grid(27, 15, both(
      atSet([[10, 3], [11, 3], [10, 4], [11, 4], [10, 5], [11, 5], [16, 9], [17, 9], [16, 10], [17, 10], [16, 11], [17, 11]], '|'),
      function (x, y) {
        if (y === 6 && x >= 1 && x <= 25) return ',';
        if (y >= 2 && y <= 4 && x >= 18 && x <= 21) return 'D';
        return null;
      })),
    shafts: [[13, 60, 30, 0, '#D8C8FF']],
    shade: 0.5,
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 25, y: 6, face: 'left' } },
    entities: castleLook(15).concat([
      { t: 'sign', x: 2, y: 5, skin: 'lectern',
        lines: ['one stone for one plate. push it round the pillars to the dais in the north-east.',
                'a stone pushed into a corner stays there. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts the room over.'] } as any,
      { t: 'plate', x: 19, y: 5, skin: 'stoneplate' } as any,
      { t: 'block', x: 7, y: 9, push: true, skin: 'stoneblock' } as any,
      { t: 'exit', x: 26, y: 6, to: 'b3_braziers', spawn: 'west', locked: 'solved:b2_blocks', style: 'door',
        lines: ['a door with no handle, set flush in the wall.',
                'it opens when the stone rests on the plate on the dais.'] } as any,
      { t: 'exit', x: 0, y: 6, to: 'b1_throne', spawn: 'north', style: 'arch', via: 'door' } as any,
      Q('urn', 5, 3, { solid: true }), Q('urn', 22, 3, { solid: true }),
      Q('candelabra', 5, 11, { solid: true }), Q('candelabra', 22, 11, { solid: true }),
      Q('books', 1, 12, { solid: true }), Q('books', 25, 12, { solid: true }),
      Q('sconce', 4, 1), Q('sconce', 22, 1),
      Q('candles', 13, 12, { solid: true }), Q('rubble', 23, 5),
      Q('glow', 13, 6, { r: 72, col: '#D8C8FF', g: 0.08 }),
      inspect('banner', 4, 4, ['a banner of a bowl and a flame.',
                                'it has been mended so often the bowl is now mostly flame.'])
    ]).concat(columns([2, 3, 24, 3, 2, 9, 24, 9])),
    solved: function (c) { return !!c.entHere(19, 5, 'block'); },
    onSolved: function (c) {
      c.markSolved('b2_blocks');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 1);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#7BE38A' });
    },
    onReset: function () { resetHint('b2_blocks'); }
  } as any;

  /* ══ B3 — four fires, one order ══════════════════════════════════
     Four braziers on the north dais. The order is a chain of three
     plain statements split between a plaque (east) and a lectern
     (west), so it must be read twice. Wrong press: every fire goes
     out, and the room says so. Nothing here is timed. */
  var B3_ORDER = [1, 3, 2, 0];
  var B3_CLUES = [
    { k: 'before', a: 1, b: 3, where: 'plaque' },
    { k: 'before', a: 3, b: 2, where: 'plaque' },
    { k: 'before', a: 2, b: 0, where: 'lectern' }
  ];
  var b3seq = [];
  function b3Light(c, n) {
    var es = c.ents(), b = null, i;
    for (i = 0; i < es.length; i++) if (es[i].t === 'brazier' && es[i].n === n) b = es[i];
    if (!b || b.lit) return;
    b.lit = true;
    b3seq.push(n);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    var k = b3seq.length - 1;
    if (b3seq[k] !== B3_ORDER[k]) {
      for (var j = 0; j < es.length; j++) if (es[j].t === 'brazier') es[j].lit = false;
      b3seq = [];
      c.say(['they all go out at once.', 'wrong brazier.'], 'narr');
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
      return;
    }
    if (b3seq.length === B3_ORDER.length) {
      c.markSolved('b3_braziers');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 2);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#FF8A3A' });
    }
  }
  var B3 = {
    tileset: 'castle',
    clues: B3_CLUES,
    tiles: grid(27, 15, function (x, y) {
      if (y >= 2 && y <= 4 && x >= 5 && x <= 21) return 'D';
      if (y === 6 && x >= 1 && x <= 25) return ',';
      return null;
    }),
    shade: function (c) { return c && c.solved && c.solved('b3_braziers') ? 0.3 : 0.6; },
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 25, y: 6, face: 'left' } },
    entities: castleLook(15).concat([
      { t: 'brazier', x: 7, y: 4, n: 0, skin: 'brazier', lamp: 34, solid: true, run: function (c) { b3Light(c, 0); } } as any,
      { t: 'brazier', x: 12, y: 4, n: 1, skin: 'brazier', lamp: 34, solid: true, run: function (c) { b3Light(c, 1); } } as any,
      { t: 'brazier', x: 17, y: 4, n: 2, skin: 'brazier', lamp: 34, solid: true, run: function (c) { b3Light(c, 2); } } as any,
      { t: 'brazier', x: 22, y: 4, n: 3, skin: 'brazier', lamp: 34, solid: true, run: function (c) { b3Light(c, 3); } } as any,
      { t: 'npc', x: 24, y: 3, colour: '#4A4560', look: 'inscription', skin: 'plaque', lamp: 30,
        lines: function (s) {
          return s.flagged('solved:b3_braziers')
            ? ['a plaque. four notches, worn in a particular order.', 'all four are still lit. you read it, and then you did it.']
            : ['a plaque. four notches, worn in a particular order.',
               'the second fire is lit before the fourth.',
               'the fourth is lit before the third.'];
        } } as any,
      { t: 'sign', x: 2, y: 4, skin: 'lectern',
        lines: ['four braziers, one order, and nobody to ask.',
                'the third is lit before the first.'] } as any,
      { t: 'exit', x: 26, y: 6, to: 'b4_ice', spawn: 'west', locked: 'solved:b3_braziers', style: 'gate',
        lines: ['an iron gate, cold to the touch.',
                'it lifts when all four braziers hold, lit in the order the room gives.'] } as any,
      { t: 'exit', x: 0, y: 6, to: 'b2_blocks', spawn: 'east', style: 'curtain' } as any,
      Q('sconce', 3, 1), Q('sconce', 23, 1),
      Q('urn', 2, 12, { solid: true }), Q('urn', 24, 12, { solid: true }),
      Q('rubble', 13, 12), Q('bones', 8, 12, { seed: 1 }),
      Q('candelabra', 5, 9, { solid: true }), Q('candelabra', 21, 9, { solid: true }),
      inspect('banner', 13, 3, ['a banner with four flames on it, none of them lit.',
                                 'somebody has numbered the hems. the numbers do not match the flames.'])
    ]).concat(columns([4, 9, 22, 9])),
    onEnter: function () { b3seq = []; },
    onReset: function () { b3seq = []; resetHint('b3_braziers'); }
  } as any;

  /* ══ B4 — the cold bells ════════════════════════════════════════
     A frozen pool takes the middle of the room; four bells stand on
     the flagstones round it. Step them in falling order — highest
     (northmost) first, west before east on the same breath — and the
     far door thaws. A wrong step silences all four and says so.
     The ice itself is a hazard: cross it and you slide. */
  var B4_ORDER = [1, 3, 2, 0];   /* bells: 0 south-west, 1 north-west, 2 south, 3 north-east */
  var b4seq = [], b4last = -1;
  function b4Bell(c, n) {
    if (c.flagged('solved:b4_ice')) return;
    /* triggers refire every frame while stood on: count each entry once,
       or the wrong-bell line reopens forever and the player can never leave */
    if (n === b4last) return;
    b4last = n;
    if (n !== B4_ORDER[b4seq.length]) {
      b4seq = [];
      c.say(['the bells stop. wrong stone.'], 'narr');
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
      return;
    }
    b4seq.push(n);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small', { colour: '#BFE0FF' });
    if (b4seq.length === B4_ORDER.length) {
      c.markSolved('b4_ice');
      if (NEU.quest) NEU.quest.bump('a4_rooms', 3);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#BFE0FF' });
    }
  }
  function bellAt(x, y, n) {
    return [
      { t: 'decor', skin: 'iceplate', x: x, y: y },
      { t: 'trigger', x: x, y: y, w: 1, h: 1, bell: n, run: function (c) { b4Bell(c, n); } }
    ];
  }
  var B4 = {
    tileset: 'castle',
    tiles: grid(25, 15, function (x, y) {
      if (x >= 6 && x <= 18 && y >= 5 && y <= 9) return (x === 12 && y === 7) ? '|' : 'i';
      if (y === 11 && x >= 2 && x <= 22) return ',';
      return null;
    }),
    shafts: [[4, 80, 14, 0.25, '#CFE8FF'], [20, 80, 14, -0.25, '#CFE8FF']],
    shade: 0.35,
    spawns: { west: { x: 1, y: 11, face: 'right' }, east: { x: 23, y: 11, face: 'left' } },
    entities: castleLook(15).concat(
      bellAt(4, 11, 0).concat(bellAt(7, 4, 1)).concat(bellAt(16, 10, 2)).concat(bellAt(20, 4, 3)).concat([
      { t: 'sign', x: 2, y: 10, skin: 'lectern',
        lines: ['four bells round the frozen pool. step them as rain falls:',
                'highest first, and west before east on the same breath.',
                'a wrong step silences every bell. the ice will slide you if you cut across it.'] } as any,
      { t: 'exit', x: 24, y: 11, to: 'b5_two', spawn: 'west', locked: 'solved:b4_ice', style: 'door',
        lines: ['the door is frozen into its frame.',
                'it opens when the four bells have rung in their turn.'] } as any,
      { t: 'exit', x: 0, y: 11, to: 'b3_braziers', spawn: 'east', style: 'arch', via: 'door' } as any,
      Q('statue', 12, 7, { frozen: true, solid: true }),
      Q('glow', 4, 5, { r: 46, col: '#BFE0FF' }), Q('glow', 20, 5, { r: 46, col: '#BFE0FF' }),
      Q('sconce', 12, 1), Q('armour', 2, 3, { solid: true }), Q('armour', 22, 12, { solid: true }),
      Q('rubble', 3, 13),
      inspect('banner', 12, 3, ['a hunter\'s banner, stiff with frost.',
                                 'the animal on it has been reversed by the cold. it looks worried.']),
      inspect('statue', 21, 6, ['a frozen knight, caught mid-salute.',
                                 'the ice has kept him perfectly, which is more than can be said for the salute.']),
      inspect('plaque', 18, 2, ['a brass plaque, iced over.',
                                 '"THE LAKE IS NOT A ROAD." somebody has scratched',
                                 '"not with that attitude" underneath.'])
    ])),
    onEnter: function () { b4seq = []; b4last = -1; },
    onReset: function () { b4seq = []; b4last = -1; resetHint('b4_ice'); }
  } as any;

  /* ══ B5 — the key in the gallery ═════════════════════════════════
     A long gallery of instruments and armour, and one brass key lying
     in the north-east bay where the pillars hide the floor. Find it,
     carry it to the keyhole by the east door, press. No presses, no
     plates, no mirrors: reading the room is the puzzle. */
  var B5 = {
    tileset: 'castle',
    tiles: grid(27, 15, both(
      both(vband(3, 5, 8), vband(9, 11, 8)),
      both(vband(3, 5, 18), vband(9, 11, 18)))),
    shafts: [[13, 70, 22, 0, '#DCE8FF']],
    shade: 0.42,
    spawns: { west: { x: 1, y: 7, face: 'right' }, east: { x: 25, y: 7, face: 'left' } },
    entities: castleLook(15).concat([
      { t: 'pickup', x: 23, y: 3, item: 'brasskey',
        lines: ['a brass key, lying where the pillar shadows hide the floor.',
                'it is heavier than a key has any right to be.'] } as any,
      { t: 'npc', x: 24, y: 6, colour: '#8A7A4A', look: 'inscription', skin: 'plaque',
        run: function (c) {
          if (c.flagged('solved:b5_two')) { c.say(['the keyhole is turned. the door already opened.'], 'narr'); return; }
          if (!c.has('brasskey')) { c.say(['a keyhole set into the door frame.', 'it wants a key it does not describe.'], 'narr'); return; }
          c.markSolved('b5_two');
          if (NEU.quest) NEU.quest.bump('a4_rooms', 4);
          if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#FFD34E' });
          c.say(['the key turns like it has been waiting politely to be asked.'], 'narr');
        } } as any,
      { t: 'exit', x: 26, y: 7, to: 'b6_dark', spawn: 'west', locked: 'solved:b5_two', style: 'door',
        lines: ['a door with a brass keyhole beside it.',
                'something in this gallery is the key. it is lying around somewhere.'] } as any,
      { t: 'exit', x: 0, y: 7, to: 'b4_ice', spawn: 'east', style: 'curtain' } as any,
      Q('candelabra', 4, 3, { solid: true }), Q('candelabra', 22, 10, { solid: true }),
      Q('sconce', 2, 1), Q('sconce', 24, 1),
      Q('armour', 2, 12, { solid: true }), Q('armour', 24, 12, { solid: true }),
      Q('candles', 13, 12, { solid: true }), Q('books', 13, 3, { solid: true }),
      Q('glow', 23, 4, { r: 40, col: '#FFD34E', g: 0.06 }),
      inspect('banner', 4, 7, ['a banner showing a keyhole reflecting a smaller keyhole.',
                                'the smaller keyhole is reflecting a smaller banner. it goes on for a while.']),
      inspect('statue', 12, 6, ['a knight holding out an empty hand.',
                                'the palm is worn smooth. things get left in it, and taken.']),
      hollow(21, 12, 'b5_hollow',
        ['this statue sounds hollow when you knock.',
         'inside the plinth: a bottle cap, polished bright. someone has been keeping it like a coin.'],
        'the plinth is hollow. the bottle cap stays where it is.'),
      inspect('bookshelf', 5, 11, ['a shelf of keys to other doors, all labelled in a hand you almost know.',
                                    'every label says the same word: LATER.'])
    ]),
    onReset: function () { resetHint('b5_two'); }
  } as any;

  /* ══ B6 — the torch, again ═══════════════════════════════════════
     A crypt in two pockets and a cross corridor. The torch hangs by
     the west door; the cresset stands where the ways meet. Carry the
     light across and seat it: the room comes back. Three lanterns
     are there to be found and lit on the way, and every one of them
     stays saved. In the dark the torch is found by touch. */
  var b6carry = false, b6lit = false, b6ents = null;
  function b6Torch(c) { return b6ents || c.ents(); }
  function takeTorch(c) {
    if (b6carry) { c.say(['you already have it.'], 'narr'); return; }
    if (b6lit) { c.say(['the torch stays in the cresset. it is not yours to carry again.'], 'narr'); return; }
    var es = c.ents(), i;
    b6ents = es;   /* R respawns the room's ents: the onEnter snapshot is stale */
    for (i = 0; i < es.length; i++) if (es[i].torch) es[i].dead = true;
    b6carry = true;
    if (NEU.save) NEU.save.flag('b6_carry', 1);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (NEU.juice) NEU.juice.hit('small', { colour: '#FF8A3A' });
    c.say(['you take the torch. the light walks with you.'], 'narr');
  }
  function seatTorch(c) {
    if (b6lit) { c.say(['the cresset is lit. it has been lit since you were last here.'], 'narr'); return; }
    if (!b6carry) { c.say(['a cresset on scorched stone, empty.', 'it is waiting for a light.'], 'narr', 'lamp'); return; }
    b6carry = false;
    b6lit = true;
    if (NEU.save) NEU.save.flag('b6_carry', 0);
    var es = b6Torch(c), i;
    for (i = 0; i < es.length; i++) if (es[i].socket) es[i].seated = true;
    c.markSolved('b6_dark');
    if (NEU.quest) NEU.quest.bump('a4_rooms', 5);
    if (NEU.juice) NEU.juice.hit('large', { colour: '#FF8A3A' });
    c.say(['it fits. light pours back into the room.',
           'the pockets were always there. they just did not feel like admitting it.'], 'narr');
  }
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
    tiles: grid(25, 15, both(
      both(band(3, 8, 4), band(16, 21, 4)),
      both(band(3, 8, 10), band(16, 21, 10)))),
    spawns: { west: { x: 1, y: 7, face: 'right' }, east: { x: 23, y: 7, face: 'left' },
              default: { x: 1, y: 7, face: 'right' } },
    entities: castleLook(15).concat([
      { t: 'npc', x: 2, y: 7, colour: '#E4A64A', solid: true, torch: true, skin: 'walltorch',
        run: function (c) { takeTorch(c); } } as any,
      { t: 'sign', x: 2, y: 6, skin: 'plaque',
        lines: function (s) {
          return (s.flagged('solved:b6_dark') || b6carry)
            ? ['a brass plaque by the west door, lit at last:', '"set the light where the ways meet."']
            : ['a brass plaque by the west door. the lettering is too fine to read without a light.'];
        } } as any,
      { t: 'npc', x: 12, y: 7, colour: '#5A5470', socket: true, skin: 'cresset',
        run: function (c) { seatTorch(c); } } as any,
      { t: 'exit', x: 24, y: 7, to: 'b7_altar', spawn: 'west', locked: 'solved:b6_dark', style: 'gate',
        lines: ['an iron gate. there is no light on the other side of it either.',
                'it will not lift for somebody standing in the dark.'] } as any,
      { t: 'exit', x: 0, y: 7, to: 'b5_two', spawn: 'east', style: 'arch', via: 'door' } as any,
      Q('bones', 6, 2), Q('bones', 18, 12, { seed: 1 }), Q('rubble', 22, 2), Q('bones', 3, 12),
      Q('candles', 9, 12, { lightIf: 'solved:b6_dark' }), Q('rubble', 2, 2),
      { t: 'npc', x: 5, y: 3, colour: '#E4C46A', lantern: true, n: 0, skin: 'lantern', look: 'lamp',
        run: function (c) { lightLantern(c, 0); } },
      { t: 'npc', x: 19, y: 3, colour: '#E4C46A', lantern: true, n: 1, skin: 'lantern', look: 'lamp',
        run: function (c) { lightLantern(c, 1); } } as any,
      { t: 'npc', x: 15, y: 12, colour: '#E4C46A', lantern: true, n: 2, skin: 'lantern', look: 'lamp',
        run: function (c) { lightLantern(c, 2); } } as any,
      hollow(21, 12, 'b6_hollow',
        ['this stone knight sounds hollow when you knock.',
         'inside: a note. "do not tell the others about the biscuit tin."',
         'there is no biscuit tin.'],
        'the hollow knight. still empty, still smug.')
    ]),
    onEnter: function (c) {
      b6ents = c.ents();
      b6lit = !!c.flagged('solved:b6_dark');
      b6carry = !b6lit && !!c.flagged('b6_carry');
      for (var i = 0; i < b6ents.length; i++) {
        if (b6ents[i].torch && (b6lit || b6carry)) b6ents[i].dead = true;
        if (b6ents[i].socket) b6ents[i].seated = b6lit;
        if (b6ents[i].lantern) b6ents[i].lit = !!c.flagged('b6_lantern_' + b6ents[i].n);
      }
    },
    dark: function () { return b6lit ? 0 : 72; },
    light: function (c) { return b6carry ? { x: c.player.x, y: c.player.y } : null; },
    carry: function () { return b6carry; },
    mirrorFace: function () { return 0; },
    onReset: function () {
      b6carry = false;
      if (NEU.save) NEU.save.flag('b6_carry', 0);
      resetHint('b6_dark');
    }
  } as any;

  /* ══ B7 — the antechapel ══════════════════════════════════════════
     The altar stands north on its plinth; the way down is a seal in
     the floor at the south doors. Three fires along the north wall,
     west to east, wake the seal (the trapdoor reveal, kept). South
     centre: the bronze double doors into the long hall. South-east:
     the fire door the ashes open. Every door is visible from the
     moment you walk in. */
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
    tiles: grid(29, 17, function (x, y) {
      if (x >= 13 && x <= 15 && y >= 5 && y <= 6) return 'A';
      if (y >= 2 && y <= 4 && x >= 11 && x <= 17) return 'D';
      if (x >= 13 && x <= 15 && y >= 7 && y <= 15) return ',';
      if (x === 4 || x === 24) return (y === 3 || y === 9) ? '|' : null;
      return null;
    }),
    shafts: [[3, 70, 12, 0.3, '#CFE0FF'], [25, 70, 12, -0.3, '#CFE0FF']],
    shade: 0.55,
    spawns: { east: { x: 27, y: 8, face: 'left' }, north: { x: 14, y: 3, face: 'down' },
              west: { x: 1, y: 8, face: 'right' }, hall: { x: 14, y: 14, face: 'down' },
              fire: { x: 21, y: 15, face: 'down' } },
    entities: castleLook(17).concat([
      { t: 'brazier', x: 6, y: 2, n: 0, run: function (c) { lightB7(c, 0); } },
      { t: 'brazier', x: 14, y: 2, n: 1, run: function (c) { lightB7(c, 1); } },
      { t: 'brazier', x: 22, y: 2, n: 2, run: function (c) { lightB7(c, 2); } },
      { t: 'npc', x: 4, y: 5, colour: '#4A4560', look: 'signpost', solid: true, run: function (c) { c.say(['three fires along the north wall, west to east.',
              'the seal in the floor wakes when they hold. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over if the fires go out.'], 'narr'); } } as any,
      { t: 'save', x: 4, y: 14 },
      { t: 'altar', x: 14, y: 6, needs: 'ashes', gives: 'firedoor', skin: 'altar', solid: true,
        empty: ['a stone bowl on a stone plinth.',
                'there is a ring of ash in it that has been there long enough to be part of the stone.',
                'it wants more. it is fairly clear about that.'],
        lines: ['you tip the ashes in.',
                'the bowl takes them without a sound, which is worse than a sound.',
                'a door opens in the south wall. it is on fire. it does not seem bothered.'] } as any,
      { t: 'npc', x: 25, y: 14, colour: '#C4705F', mush: 'mush2', sheet: 'mushroom',
        run: function (c) { NEU.chop && NEU.chop(c, 'mush2'); } } as any,
      { t: 'exit', x: 28, y: 8, to: 'a_woods', spawn: 'altar', style: 'arch', via: 'slide' } as any,
      /* the way down: bronze double doors at the south wall, the seal
         in the floor before them. trap_open is the old flag, kept. */
      { t: 'exit', x: 14, y: 16, to: 'b8_hall', spawn: 'south', locked: 'trap_open', style: 'double',
        lines: ['bronze double doors, sealed at the centre.',
                'the seal in the floor before them is shut. three fires along the north wall wake it.'] },
      { t: 'exit', x: 0, y: 8, to: 'b6_dark', spawn: 'east', locked: 'solved:b6_dark', style: 'door',
        lines: ['a door, barred from the other side.',
                'whatever is through there, you will come at it the long way first.'] } as any,
      { t: 'exit', x: 22, y: 16, to: 'd1_street', spawn: 'fire', locked: 'firedoor',
        sheet: 'firedoor', style: 'portal', via: 'portal:fire',
        lines: ['the south wall is a wall.'] },
      Q('candles', 11, 5, { solid: true }), Q('candles', 17, 5, { solid: true, seed: 1 }),
      Q('candles', 11, 8, { solid: true, seed: 1 }), Q('candles', 17, 8, { solid: true }),
      Q('candelabra', 8, 5, { solid: true }), Q('candelabra', 20, 5, { solid: true }),
      Q('sconce', 11, 1), Q('sconce', 17, 1),
      Q('glow', 3, 5, { r: 40, col: '#BFD3FF' }), Q('glow', 25, 5, { r: 40, col: '#BFD3FF' }),
      Q('bones', 23, 12), Q('urn', 2, 3, { solid: true }), Q('urn', 26, 3, { solid: true })
    ]).concat(columns([4, 3, 24, 3, 4, 9, 24, 9])),
    trapState: trapState,
    solved: function (c) { return !!c.flagged('b7_lit'); },
    onReset: function () { b7order = []; if (NEU.save) NEU.save.flag('b7_lit', 0); },
    onSolved: function (c) {
      c.markSolved('b7_altar');
      if (NEU.save) NEU.save.addCoins(30);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#FF8A3A' });
    },
    onEnter: function (c) {
      trap = null;
      startTrap(c);
      b7order = [];
      if (!c.flagged('solved:b7_altar')) c.flag('b7_lit', 0);
    }
  } as any;

  /* ── b_world: b1...b7 as areas of one room (the long hall and arena
     stay their own rooms past the b7 bronze doors). Seam gates between
     neighbouring areas are same-room exits on the shared wall: locked
     they bump-talk with the old room's lines, open they land one cell
     inside the next area. Old b ids stay aliases (spawnMap per area),
     and each area keeps its own onEnter, entity origins and solved
     flag, so saves and the solved:b2..b6 chain walk the same road.
     Lectern signs are gone: castleArea turns their lines into the
     area's first-entry text (bX_seen). */
  var CASTLE_SRC = [
    { id: 'b1_throne', def: B1, x: 0, dflt: 'south' },
    { id: 'b2_blocks', def: B2, x: 29, dflt: 'west' },
    { id: 'b3_braziers', def: B3, x: 56, dflt: 'west' },
    { id: 'b4_ice', def: B4, x: 83, dflt: 'west' },
    { id: 'b5_two', def: B5, x: 108, dflt: 'west' },
    { id: 'b6_dark', def: B6, x: 135, dflt: 'west' },
    { id: 'b7_altar', def: B7, x: 160, dflt: 'west' }
  ];
  var CASTLE_INTERN: any = { b1_throne: 1, b2_blocks: 1, b3_braziers: 1, b4_ice: 1, b5_two: 1, b6_dark: 1, b7_altar: 1 };
  function castleAreaDef(id) {
    for (var i = 0; i < CASTLE_SRC.length; i++) if (CASTLE_SRC[i].id === id) return CASTLE_SRC[i].def;
    return null;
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
  function castleArea(s) {
    var spawns: any = {}, map: any = {}, k, ents = [], src = s.def.entities || [], i, e, lect = null;
    for (k in s.def.spawns || {}) {
      spawns[s.id + '_' + k] = { x: s.def.spawns[k].x, y: s.def.spawns[k].y, face: s.def.spawns[k].face };
      map[k] = s.id + '_' + k;
    }
    for (i = 0; i < src.length; i++) {
      e = src[i];
      if (e.t === 'castlefloor' || e.t === 'castlefx') continue;
      if (e.t === 'exit' && CASTLE_INTERN[e.to]) continue;
      if (e.t === 'sign' && e.skin === 'lectern') { lect = e.lines; continue; }
      ents.push(e);
    }
    var def: any = { id: s.id, x: s.x, y: 0, tiles: s.def.tiles, spawns: spawns, spawn: s.id + '_' + s.dflt, spawnMap: map, entities: ents };
    def.onEnter = function (c) {
      if (s.def.onEnter) s.def.onEnter(c);
      if (lect && !c.flagged(s.id + '_seen')) {
        c.flag(s.id + '_seen', 1);
        say(c, lect);
      }
    };
    return def;
  }
  function castleSolved(c) {
    var b2on = !!(c.entHere && c.entHere(48, 5, 'block'));
    if (b2on && !c.flagged('solved:b2_blocks') && B2.onSolved) B2.onSolved(c);
    var b7done = !!c.flagged('b7_lit');
    if (b7done && !c.flagged('solved:b7_altar') && B7.onSolved) B7.onSolved(c);
    return (b2on || c.flagged('solved:b2_blocks')) && c.flagged('solved:b3_braziers') &&
           c.flagged('solved:b4_ice') && c.flagged('solved:b5_two') &&
           c.flagged('solved:b6_dark') && (b7done || c.flagged('solved:b7_altar'));
  }
  function castleReset() {
    var c: any = E.api, area = castleAreaId(c), fl = function (k) { return !!(NEU.save && NEU.save.flagged(k)); };
    if (!fl('solved:b3_braziers')) b3seq = [];
    if (!fl('solved:b4_ice')) { b4seq = []; b4last = -1; }
    if (!fl('solved:b7_altar')) { b7order = []; if (NEU.save) NEU.save.flag('b7_lit', 0); }
    if (!fl('solved:b6_dark') && area === 'b6_dark') B6.onReset();
    if (b6ents && c) b6ents = c.ents();
    if (!area || fl('solved:' + area)) return;
    if (area === 'b6_dark') return;
    var d = castleAreaDef(area);
    if (d && d.onReset) d.onReset();
  }
  var CASTLE_SHAFTS: any = [], ci2, cs2;
  for (ci2 = 0; ci2 < CASTLE_SRC.length; ci2++) {
    cs2 = CASTLE_SRC[ci2];
    var shs2 = cs2.def.shafts || [], si2;
    for (si2 = 0; si2 < shs2.length; si2++) {
      var se2: any = [shs2[si2][0] + cs2.x, shs2[si2][1], shs2[si2][2], shs2[si2][3], shs2[si2][4]];
      CASTLE_SHAFTS.push(se2);
    }
  }
  var CASTLE = E.merge('b_world', CASTLE_SRC.map(castleArea), { tileset: 'castle', extra: {
    shafts: CASTLE_SHAFTS,
    clues: B3.clues,
    shade: function (c) {
      var a = castleAreaId(c);
      if (a === 'b3_braziers') return B3.shade(c);
      return { b1_throne: 0.55, b2_blocks: 0.5, b4_ice: 0.35, b5_two: 0.42, b7_altar: 0.55 }[a || ''] || 0;
    },
    dark: function (c) { return castleAreaId(c) === 'b6_dark' ? B6.dark() : 0; },
    light: function (c) { return castleAreaId(c) === 'b6_dark' ? B6.light(c) : null; },
    carry: function () { return b6carry; },
    castFx: B1.castFx,
    doorCtx: B1.doorCtx,
    trapState: B7.trapState,
    solved: castleSolved,
    onSolved: function (c) { c.markSolved('b_world'); },
    onReset: castleReset
  } });
  /* carved cells at each forward gate's row keep the seam walkable
     tile-to-tile (the gates themselves teleport spawn-to-spawn) */
  setTile(CASTLE, 28, 8, '+'); setTile(CASTLE, 29, 8, '.'); setTile(CASTLE, 29, 6, '.');
  setTile(CASTLE, 55, 6, '+'); setTile(CASTLE, 56, 6, '.');
  setTile(CASTLE, 82, 6, '+'); setTile(CASTLE, 83, 6, '.'); setTile(CASTLE, 83, 11, '.');
  setTile(CASTLE, 107, 11, '+'); setTile(CASTLE, 108, 11, '.'); setTile(CASTLE, 108, 7, '.');
  setTile(CASTLE, 134, 7, '+'); setTile(CASTLE, 135, 7, '.');
  setTile(CASTLE, 159, 7, '+'); setTile(CASTLE, 160, 7, '.'); setTile(CASTLE, 160, 8, '+');
  CASTLE.entities.push({ t: 'castlefloor', x: 0, y: 0 } as any, { t: 'castlefx', x: 0, y: 16, roomSpan: true } as any);
  CASTLE.entities.push(
    { t: 'exit', x: 28, y: 8, to: 'b_world', spawn: 'b2_blocks_west', locked: 'witch_met', style: 'door', via: 'door',
      lines: ['a heavy door, and it is locked from her side.',
              'she has not told you about it yet. go and be told.'] } as any,
    { t: 'exit', x: 29, y: 6, to: 'b_world', spawn: 'b1_throne_north', style: 'arch', via: 'door' } as any,
    { t: 'exit', x: 55, y: 6, to: 'b_world', spawn: 'b3_braziers_west', locked: 'solved:b2_blocks', style: 'door',
      lines: ['a door with no handle, set flush in the wall.',
              'it opens when the stone rests on the plate on the dais.'] } as any,
    { t: 'exit', x: 56, y: 6, to: 'b_world', spawn: 'b2_blocks_east', style: 'curtain' } as any,
    { t: 'exit', x: 82, y: 6, to: 'b_world', spawn: 'b4_ice_west', locked: 'solved:b3_braziers', style: 'gate',
      lines: ['an iron gate, cold to the touch.',
              'it lifts when all four braziers hold, lit in the order the room gives.'] } as any,
    { t: 'exit', x: 83, y: 11, to: 'b_world', spawn: 'b3_braziers_east', style: 'arch', via: 'door' } as any,
    { t: 'exit', x: 107, y: 11, to: 'b_world', spawn: 'b5_two_west', locked: 'solved:b4_ice', style: 'door',
      lines: ['the door is frozen into its frame.',
              'it opens when the four bells have rung in their turn.'] } as any,
    { t: 'exit', x: 108, y: 7, to: 'b_world', spawn: 'b4_ice_east', style: 'curtain' } as any,
    { t: 'exit', x: 134, y: 7, to: 'b_world', spawn: 'b6_dark_west', locked: 'solved:b5_two', style: 'door',
      lines: ['a door with a brass keyhole beside it.',
              'something in this gallery is the key. it is lying around somewhere.'] } as any,
    { t: 'exit', x: 135, y: 7, to: 'b_world', spawn: 'b5_two_east', style: 'arch', via: 'door' } as any,
    { t: 'exit', x: 159, y: 7, to: 'b_world', spawn: 'b7_altar_west', locked: 'solved:b6_dark', style: 'gate',
      lines: ['an iron gate. there is no light on the other side of it either.',
              'it will not lift for somebody standing in the dark.'] } as any,
    { t: 'exit', x: 160, y: 8, to: 'b_world', spawn: 'b6_dark_east', locked: 'solved:b6_dark', style: 'door',
      lines: ['a door, barred from the other side.',
              'whatever is through there, you will come at it the long way first.'] } as any
  );

  /* ══ the long hall ════════════════════════════════════════════════
     Twenty-five rows south of the antechapel: a carpeted processional
     hall, candelabra in pairs, and at the north end the bronze double
     doors. They part as you near (engine-doors 'double': the two slabs
     slide apart and the light between them widens). Nothing here is
     solved; the room is the walk. */
  E.register('b8_hall', {
    tileset: 'castle',
    tiles: grid(13, 25, function (x, y) {
      if (x >= 5 && x <= 7 && y >= 2 && y <= 22) return '_';
      if ((x === 2 || x === 10) && (y === 5 || y === 10 || y === 15 || y === 20)) return '|';
      return null;
    }),
    shade: 0.6,
    spawns: { south: { x: 6, y: 23, face: 'up' }, north: { x: 6, y: 2, face: 'down' } },
    entities: castleLook(25).concat([
      { t: 'exit', x: 6, y: 0, to: 'b8_arena', spawn: 'south', style: 'double',
        lines: ['bronze double doors. beyond them, a heartbeat.'] } as any,
      { t: 'exit', x: 6, y: 24, to: 'b7_altar', spawn: 'hall', style: 'double' } as any,
      Q('candelabra', 2, 7, { solid: true }), Q('candelabra', 10, 7, { solid: true }),
      Q('candelabra', 2, 17, { solid: true }), Q('candelabra', 10, 17, { solid: true }),
      Q('sconce', 2, 1), Q('sconce', 10, 1), Q('sconce', 2, 23), Q('sconce', 10, 23),
      Q('glow', 6, 12, { r: 60, col: '#FFC873', g: 0.07 }),
      inspect('statue', 3, 12, ['a processional statue, hands raised to nothing.',
                                'something was carried down this hall once. it is not being carried up.'])
    ]).concat(columns([2, 5, 10, 5, 2, 10, 10, 10, 2, 15, 10, 15, 2, 20, 10, 20]))
  });

  /* ══ B8 — the summoning hall ════════════════════════════════════
     Bigger than before (29x17) and entered from the south through the
     long hall: the lit path runs from the south door to the cell in
     front of the altar. The altar stands on the solid '+' block at
     the hall's north end; the circle, vents and chains ride the same
     centre (summon.ts CX/CY updated to match). 'west' and 'drop'
     spawns stay, at the south door cell, so every old arrival works. */
  E.register('b8_arena', {
    tileset: 'castle',
    tiles: grid(29, 17, function (x, y) {
      if (x >= 13 && x <= 15 && y >= 5 && y <= 6) return '+';
      if (x === 14 && y >= 7 && y <= 15) return ',';
      if ((x === 4 || x === 24) && (y === 3 || y === 13)) return '|';
      return null;
    }),
    spawns: { south: { x: 14, y: 15, face: 'up' },
              west: { x: 14, y: 15, face: 'up' },
              drop: { x: 14, y: 15, face: 'up' } },
    entities: [
      { t: 'scalfloor', v: 'hall', x: 0, y: 0 },
      { t: 'save', x: 2, y: 15 },
      { t: 'scalfloor', v: 'circle', x: 14, y: 6 },
      { t: 'scalfloor', v: 'cracks', x: 9, y: 14 },
      { t: 'scalfloor', v: 'cracks', x: 20, y: 6 },
      { t: 'scalfloor', v: 'cracks', x: 18, y: 13 },
      { t: 'scalfloor', v: 'cracks', x: 7, y: 7 },
      { t: 'scalprop', v: 'altar', summon: true, x: 14, y: 6, colour: '#C2405F',
        run: function (c) { if (NEU.summon) NEU.summon.start(c); else enterArena(c); } },
      { t: 'scalprop', v: 'vent', n: 0, x: 14, y: 3 },
      { t: 'scalprop', v: 'vent', n: 1, x: 19, y: 5 },
      { t: 'scalprop', v: 'vent', n: 2, x: 19, y: 9 },
      { t: 'scalprop', v: 'vent', n: 3, x: 14, y: 11 },
      { t: 'scalprop', v: 'vent', n: 4, x: 9, y: 9 },
      { t: 'scalprop', v: 'vent', n: 5, x: 9, y: 5 },
      { t: 'scalprop', v: 'pillar', x: 4, y: 3, h: 34 },
      { t: 'scalprop', v: 'pillar', x: 24, y: 3, h: 22 },
      { t: 'scalprop', v: 'pillar', x: 4, y: 13, h: 18 },
      { t: 'scalprop', v: 'pillar', x: 24, y: 13, h: 30 },
      { t: 'scalprop', v: 'brazier', x: 8, y: 3, solid: true },
      { t: 'scalprop', v: 'brazier', x: 20, y: 3, solid: true },
      { t: 'scalprop', v: 'brazier', x: 8, y: 15, solid: true },
      { t: 'scalprop', v: 'brazier', x: 20, y: 15, solid: true },
      { t: 'scalprop', v: 'sconce', x: 3, y: 1 },
      { t: 'scalprop', v: 'sconce', x: 25, y: 1 },
      { t: 'scalprop', v: 'chain', x: 11, y: 3, len: 44 },
      { t: 'scalprop', v: 'chain', x: 17, y: 4, len: 38, cage: true },
      { t: 'scalprop', v: 'chain', x: 2, y: 1, len: 24 },
      { t: 'scalprop', v: 'chain', x: 26, y: 1, len: 28 },
      { t: 'scalprop', v: 'skulls', x: 2, y: 15 },
      { t: 'scalprop', v: 'skulls', x: 26, y: 15, candle: true },
      { t: 'scalprop', v: 'skulls', x: 26, y: 7 },
      { t: 'scalprop', v: 'skulls', x: 13, y: 15, candle: true },
      { t: 'scalprop', v: 'skulls', x: 3, y: 5 },
      { t: 'scalprop', v: 'plaque', x: 10, y: 1,
        run: function (c) {
          say(c, ['a brass plaque, warm to the touch.',
                  '"here the witch was bound, and here she was not."',
                  '"do not light the circle. she does not need the help."']);
        } },
      { t: 'scalprop', v: 'plaque', x: 18, y: 1,
        run: function (c) {
          say(c, ['someone has scratched under the plaque with a knife.',
                  '"everyone who came down here was the strongest person they knew."',
                  'there are a lot of skulls in this room.']);
        } },
      { t: 'exit', x: 14, y: 16, to: 'b8_hall', spawn: 'north', style: 'double' }
    ],
    dark: function () { return NEU.summon ? NEU.summon.dark() : 0; },
    light: function () { return NEU.summon ? NEU.summon.light() : null; },
    onEnter: function (c) {
      if (NEU.summon) NEU.summon.enter(c);
      if (c.flagged('scal_dead') && !c.flagged('b8_after')) c.flag('b8_after', 1);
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

  /* a1_hollow is now an area of a_woods (HOLLOW, merged above); its id
     stays an alias with the south spawn. */

  /* wex_hollow_trunk is handcrafted in js/act4/rooms-trunk.ts, loaded after
     gen-wex-woods.ts so its register replaces the generated placeholder.
     Regenerating gen-wex-woods.ts is safe: the override still lands last. */

  /* Locked exits: an exit with `locked` refuses until the flag is set,
     and says which room it is waiting on rather than nothing. */
  NEU.act4Rooms = ['a1_clearing','a1_hollow','a2_path','a3_fork','b1_throne','b2_blocks',
                   'b3_braziers','b4_ice','b5_two','b6_dark','b7_altar','b8_hall','b8_arena'];
})();
