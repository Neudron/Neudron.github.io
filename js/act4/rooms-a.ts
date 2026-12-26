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
               'w': '#0A1626', 'T': '#1E1820', 'm': '#1C3432', 'L': '#6A4A2E' }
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
  function keyName(def) { return NEU.keys ? NEU.keys.label(def) : def; }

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
  /* functional mushroom clusters: kind 'shroom' (look-woods), one per blue
     cluster. fn food = eat a cap (mend, then coins); glow = press to light
     the caps steady + a navigation line; quest = quiet all seven for coins.
     Flags are explicit per cluster (stable: a1's list rebuilds live). */
  var SHROOM_QUEST_FLAGS = ['woods_shroom_q1', 'woods_shroom_q2', 'woods_shroom_q3', 'woods_shroom_q4', 'woods_shroom_q5', 'woods_shroom_q6', 'woods_shroom_q7'];
  function shroomRun(ent) {
    return function (c) {
      if (ent.fn === 'food') {
        if (c.flagged(ent.flag)) { c.say(['the blue caps are picked clean. the glow stays.'], 'narr'); return; }
        c.flag(ent.flag, 1);
        if (NEU.save && NEU.save.count && NEU.save.count('mend') > 0) {
          NEU.save.addCoins(8);
          c.say(['you eat the soft blue cap. borrowed health, warm and gone.', 'eight old coins under the caps. you keep those instead.'], 'narr');
        } else {
          if (NEU.save) NEU.save.give('mend');
          c.say(['you eat the soft blue cap. it tastes like borrowed health.', 'mend sits firmer in your hands now.'], 'narr');
        }
        return;
      }
      if (ent.fn === 'glow') {
        if (c.flagged(ent.flag)) { c.say(ent.lines || ['the caps burn blue and steady.'], 'narr'); return; }
        c.flag(ent.flag, 1);
        c.say(ent.lines || ['the caps burn blue and steady.'], 'narr');
        return;
      }
      if (c.flagged(ent.flag)) { c.say(['this cluster is quiet now. the others still lean toward the water.'], 'narr'); return; }
      c.flag(ent.flag, 1);
      var n = SHROOM_QUEST_FLAGS.filter(function (f) { return c.flagged(f); }).length;
      if (n >= SHROOM_QUEST_FLAGS.length) {
        if (NEU.save) NEU.save.addCoins(40);
        c.say(['every blue cluster in the forest has gone quiet at your touch.', 'under the last caps: forty old coins, warm as if just dropped.'], 'narr');
      } else c.say(['the cluster goes quiet. ' + n + ' of seven.', 'the blue caps lean toward the water. follow them down.'], 'narr');
    };
  }
  function SH(x, y, fn, flag, extra?) {
    var e: any = { t: 'shroom', v: 'shrooms', x: x, y: y, fn: fn, flag: flag };
    for (var k in extra || {}) e[k] = extra[k];
    e.run = shroomRun(e);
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

  /* ══ THE WOODS — one map, three areas (a_woods) ═══════════════════
     Rebuilt from zero (t3/rebuild-home-scal-approach). Home's door opens
     on a1; the lit path is the critical path the whole way, and every
     unlit trail is a short offshoot (Zelda: critical path + offshoots).
     One idea per area (Celeste), told in light:
       a1 threshold  wake by the stones; the lit path east. Through a
                     gap in the canopy, far off, the castle (BotW: show
                     the goal first). Two mossy trails north: the deep
                     woods, and the hollow tree (open: no axe, no root).
       a2 stream     the long walk. Canopy closes, the castle is gone
                     (occlude). A black stream; the first mushroom in a
                     patch of moonlight on the far bank, seen long before
                     the ford lets you reach it.
       a3 gate       the trees open and the castle front fills the sky
                     (reveal). Swept steps up to the gate; a save beside
                     them (Dark Souls: a fire before the climb). The moss
                     track east is where the castle's back way drops you,
                     beside that same save: the castle closes into a loop.
     Nothing speaks unless pressed. Old ids a1_clearing / a2_path /
     a3_fork are areas and alias in with every spawn they had. */
  function a1Entities() {
    var list: any = [
      { t: 'save', x: 6, y: 5 },
      { t: 'exit', x: 10, y: 1, to: 'wex_woods_01', spawn: 'from_forest_trail', style: 'tunnel' } as any,
      /* P1-37: the storm hatch — the back door of the prize corridor
         opens both ways in the world graph sense: down to h1_storm
         without the quiz, so the corridor is a detour, not the road. */
      { t: 'exit', x: 12, y: 11, to: 'h1_storm', spawn: 'top', style: 'hatch',
        lines: ['a trapdoor in the wet grass. cold air comes up it, smelling of thunderstorms.'] } as any,
      /* knock on it: a secret the fork's signpost remembers */
      { t: 'npc', x: 3, y: 8, colour: '#4A4560', skin: 'barktree', look: 'tree', secret: 'woods_hollow', solid: true,
        run: function (c) {
          if (c.flagged('woods_hollow')) { c.say(['the hollow is empty now.'], 'narr'); return; }
          c.flag('woods_hollow', 1);
          if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
          c.say(['you knock. it knocks back, once, a little late.'], 'narr');
        } } as any,
      P('moon', 10, 7),
      P('campfire', 13, 4, { solid: true }),
      P('lantern', 12, 6, { solid: true }), P('lantern', 16, 8, { solid: true }), P('lantern', 20, 6, { solid: true }),
      P('oak', 4, 3, { big: 1 }), P('pine', 7, 2, { h: 70 }), P('ferns', 18, 4), P('oak', 2, 6),
      P('dead', 21, 9), P('oak', 4, 10, { big: 1 }), P('pine', 17, 10, { h: 56 }), P('bush', 21, 5),
      P('stump', 5, 8, { solid: true }), P('rock', 15, 9, { solid: true }), P('ferns', 7, 9),
      SH(4, 6, 'food', 'woods_shroom_f1'), SH(14, 3, 'glow', 'woods_shroom_g1', { seed: 1, lines: ['the blue caps lean east, where the stream begins. follow the water.'] }), P('ferns', 12, 3), P('bush', 3, 5),
      P('bush', 19, 8), P('ferns', 9, 10)
    ];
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
  var A1_TILES = [
    '########################',
    '##########.#############',
    '#####~~~~~.~~~~.~~~#####',
    '###~~.....m....m..~~~###',
    '##~~...............~~~##',
    '##~................~~~##',
    '#~~.................~~~#',
    '#~.......,,,,,,,,,,,,,,,',
    '#~~.................~~~#',
    '##~~...............~~###',
    '###~~~...........~~~~###',
    '#####~~~~~~~.~~~~~~#####',
    '############.###########'
    ];
  var A2_TILES = [
    '############################',
    '#####~~~~~~~~~~~~~~~~~~~~###',
    '###~~~....~~~~.....~~~~~~~##',
    '##~~..,,,,,,,,,,,,,,,,,,..~~',
    '#~~..,,.........~~.....,..~#',
    '#~..,,~wwwwwwwwwwwwwwwwLwwww',
    '~..,,~~wwwwwwwwwwwwwwwwLwwww',
    ',,,,~~~wwwwwwwwwwwwwwwwLww~#',
    '#~~~~..mmm.........w...,..~#',
    '###~~~............Lw~..,,,,,',
    '#####~~~~~~~~~~~~~Lw~~~~~~~#',
    '##################.w########',
    '##################.w########'
    ];
  var A3_TILES = [
    '##########################',
    '##########################',
    '##########################',
    '#######~~..,,,..~~########',
    '#####~~....,,,....~~~#####',
    'ww#~~......,,,......~~~###',
    'ww~~........,........~~~##',
    '#~~.........,.........~~~#',
    '#~..........,..........~~#',
    ',,,,,,,,,,,,,mmmmmmmmmmmmm',
    '#~......................~#',
    '#~~....................~~#',
    '##~~~~.........~~~~~~~~~##',
    '##########################',
    '##########################',
    '##########################'
    ];

  /* ══ THE DEEP FOREST — the rest of the same map ═════════════════════
     Everything that used to be its own room behind a tunnel is an area
     of a_woods now, walked into with no transition (one-world rule:
     a door must justify itself). The old ids alias in with every spawn
     they had, keyed `<id>_<spawn>`, and entities keep their old room as
     origin, so a coin taken in f_deep stays taken.

       a1 ─ a2 ─ a3 ═ ridge ─ backwall        (north line: the castle)
       │     │          │       └ back door into the hearth (b3)
     hollow  cave     pines     ridge gatehouse = the b7 arch, a3 gate = b1
       │     │          │
     trunk ─ grove ┘    │
       │     │          │
     moonwell ─ wellgate ─ stream ─ pool ─ homepath ─ deep

     A loop round the deep woods, two cross-cuts (a2 down the root cave
     to the stream, the trunk through the grove), and the castle's north
     wall is one line from the gate to the back door. The only doors
     left are the ones the world needs: the castle (gate stairs, the
     ridge gatehouse, the back door) and the exo woods sockets (a1 north,
     the trunk west, the moonwell west and south). */
  function coin(x, y, item) {
    return { t: 'pickup', x: x, y: y, item: item, colour: '#FFD98A',
      lines: ['one old coin, warm as if just dropped.', 'you keep it. it does not explain itself.'] } as any;
  }
  function X(x, y, to, spawn, style) { return { t: 'exit', x: x, y: y, to: to, spawn: spawn, style: style } as any; }
  /* one forest area: spawns namespaced `<id>_<name>`, the old names kept
     in the spawn map so every old door and save still lands. `dy` pads
     rows on top (a trail in): entities and spawns move down by it, and
     their origin keeps the old room-local cell. */
  function fArea(id, x, y, tiles, spawns, ents, dflt?, dy?) {
    var sp = {}, map: any = {}, k, out = [];
    dy = dy || 0;
    for (k in spawns) { sp[id + '_' + k] = { x: spawns[k].x, y: spawns[k].y + dy, face: spawns[k].face }; map[k] = id + '_' + k; }
    map.default = id + '_' + (dflt || 'default');
    for (k = 0; k < ents.length; k++) {
      var e = ents[k], c: any = {};
      for (var j in e) c[j] = e[j];
      if (dy) { c.origin = c.origin || { room: id, x: e.x, y: e.y }; c.y = e.y + dy; }
      /* a tree on open floor is a trunk you walk round (the woods rule, fixes459) */
      if (c.t === 'woodsprop' && (c.v === 'oak' || c.v === 'pine' || c.v === 'dead')) c.solid = true;
      out.push(c);
    }
    return { id: id, x: x, y: y, tiles: tiles.join('\n'), spawn: map.default, spawns: sp, spawnMap: map, entities: out };
  }
  var FOREST_SRC: any = [
    /* the hollow: inside the tree under the clearing. Two stones, two
       plates; the plates still pay out what was left here. */
    fArea('a1_hollow', 4, 13, [
      '########.#',
      '#....|...#',
      '#........#',
      '#....|...#',
      '#........#',
      '#........#',
      '#........#',
      '##w#.#####'
    ], { south: { x: 4, y: 6, face: 'up' }, north: { x: 8, y: 1, face: 'down' }, default: { x: 8, y: 1, face: 'down' } }, [
      { t: 'plate', x: 1, y: 1 },
      { t: 'plate', x: 8, y: 6 },
      { t: 'block', x: 2, y: 2, push: true },
      { t: 'block', x: 7, y: 5, push: true },
      P('lantern', 1, 4, { solid: true }), SH(8, 1, 'quest', 'woods_shroom_q1'), P('ferns', 3, 6)
    ]),
    /* the trunk: the rest stop under the hollow. A fire and a save in the
       south-west nook, one coin in the far corner. West: the exo woods. */
    fArea('wex_hollow_trunk', 1, 21, [
      '#####ww.#######',
      '#....ww.......#',
      '#..TTww...TT..#',
      '#....ww.#......',
      '#..T.ww.#..T..#',
      '#,,,,LL,,,,,,,#',
      '#..T.ww.#..T..#',
      '#....ww.#.....#',
      '#....ww.#.....#',
      '#....ww.......#',
      '#####ww.#######'
    ], { default: { x: 7, y: 5, face: 'right' }, from_wex_woods_04_east: { x: 1, y: 5, face: 'right' },
         from_wex_moonwell_north: { x: 7, y: 9, face: 'up' }, from_f_grove_west: { x: 13, y: 3, face: 'left' } }, [
      { t: 'save', x: 2, y: 9 },
      { t: 'pickup', x: 13, y: 1, item: 'hollow_coin', colour: '#FFD98A',
        lines: ['in the far corner of the trunk, where the ring corridor stops: one old coin.',
                'you keep it. it does not explain itself.'] },
      P('campfire', 1, 9, { solid: true }), P('lantern', 8, 9, { solid: true }),
      SH(12, 7, 'food', 'woods_shroom_f2'), P('ferns', 2, 3)
    ]),
    /* the dry well. West and south: the exo woods. */
    fArea('wex_moonwell', 1, 32, [
      '#####ww.#######',
      '#....ww.......#',
      '#.##.ww....##.#',
      '#....ww.......#',
      '#....wwwwwwww.#',
      '#,,,,LL,wwwwwLL',
      '#....ww........',
      '#....ww.......#',
      '#.##.ww....##.#',
      '#....ww.......#',
      '#####ww########'
    ], { default: { x: 7, y: 5, face: 'right' }, from_wex_woods_09_east: { x: 1, y: 5, face: 'right' },
         from_wex_hollow_trunk_south: { x: 7, y: 1, face: 'down' }, from_wex_root_cause_north: { x: 7, y: 9, face: 'up' },
         from_f_wellgate_west: { x: 13, y: 5, face: 'left' } }, [
      P('moon', 7, 4, { r: 44 }),
      P('lantern', 4, 6, { solid: true }), P('lantern', 10, 6, { solid: true }),
      P('oak', 12, 2), P('dead', 2, 2), P('rock', 6, 8, { solid: true }),
      SH(2, 9, 'glow', 'woods_shroom_g2', { lines: ['the caps lean east, past the log in the well water.'] }), P('ferns', 12, 9), P('stump', 12, 3, { solid: true })
    ]),
    /* the grove: the hub and rest stop, east of the trunk. */
    fArea('f_grove', 16, 19, [
      '###################',
      '#.................#',
      '#.TT...........TT.#',
      '#.................#',
      '#......TTTTT......#',
      ',,,,,,,,,,,,,,,,,,,',
      '#.................#',
      '#..##.......##....#',
      '#.................#',
      '#........T........#',
      '#.................#',
      '#.......,.........#',
      '#########.#########'
    ], { default: { x: 9, y: 6, face: 'down' }, from_wex_hollow_trunk_east: { x: 1, y: 5, face: 'right' },
         from_f_wellgate_east: { x: 9, y: 11, face: 'up' }, from_f_ridge_south: { x: 17, y: 5, face: 'left' },
         from_f_cave_east: { x: 17, y: 5, face: 'left' }, from_f_stream_south: { x: 9, y: 1, face: 'down' } }, [
      { t: 'save', x: 4, y: 6 },
      P('oak', 8, 3, { big: 1 }), P('campfire', 9, 9, { solid: true }),
      P('lantern', 3, 4, { solid: true }), P('lantern', 15, 6, { solid: true }),
      P('menhir', 16, 9, { solid: true }), P('moon', 9, 7, { r: 52 }),
      SH(14, 3, 'quest', 'woods_shroom_q2'), P('ferns', 3, 10), P('bush', 16, 6), P('dead', 5, 11)
    ]),
    /* the root cave: a trail down from the stream walk (a2), a thicket
       with rock teeth, out west to the grove and south to the stream. */
    fArea('f_cave', 35, 13, [
      '#######,w######',
      '######.,w######',
      '#####..,ww#####',
      '####...,...####',
      '###....,....###',
      '##.....,.....##',
      '#######.#######',
      '#.............#',
      '#.TT.......TT.#',
      '#.............#',
      '#.............#',
      ',,,,,,,,,,,,,,#',
      '#.............#',
      '#.TT.......TT.#',
      '#.............#',
      '#......,......#',
      '#######.#######',
      '#######,#######',
      '#######,#######'
    ], { default: { x: 7, y: 5, face: 'right' }, from_a_woods_east: { x: 7, y: 1, face: 'down' },
         from_f_deep_east: { x: 7, y: 9, face: 'up' }, from_f_grove_south: { x: 1, y: 5, face: 'right' } }, [
      P('lantern', 7, 4, { solid: true }), P('rock', 3, 3, { solid: true }),
      P('rock', 11, 3, { solid: true }), SH(7, 8, 'food', 'woods_shroom_f3'), P('dead', 2, 9),
      P('ferns', 12, 9), P('stump', 12, 6, { solid: true })
    ], 'default', 6),
    /* the wellgate: the moonwell's east terrace; north up to the grove,
       east along the stream. */
    fArea('f_wellgate', 16, 32, [
      '#########.#####',
      '#.............#',
      '#..##.....##...',
      '#..#.......#www',
      '#...........www',
      'LLwwwwwLwwwwwww',
      '............www',
      '#..#.......#www',
      '#..##.....##www',
      '#...........www',
      '###############'
    ], { default: { x: 7, y: 5, face: 'right' }, from_wex_moonwell_east: { x: 1, y: 5, face: 'right' },
         from_f_stream_south: { x: 13, y: 2, face: 'left' }, from_f_grove_east: { x: 9, y: 1, face: 'down' } }, [
      P('moon', 7, 3, { r: 36 }),
      P('toro', 6, 4, { solid: true }), P('toro', 8, 6, { solid: true }),
      P('lantern', 2, 4, { solid: true }), P('lantern', 11, 6, { solid: true }),
      P('oak', 2, 2), P('pine', 12, 2, { h: 70 }), SH(3, 9, 'glow', 'woods_shroom_g3', { lines: ['the caps lean east, down the south river.'] }),
      P('ferns', 11, 8), P('rock', 12, 9, { solid: true })
    ]),
    /* the stream: the lit top path runs west to east; the stones in the
       middle are the only crossing; the root cave drops in from the north. */
    fArea('f_stream', 31, 32, [
      '###########.#######',
      '#.................#',
      ',,,,,,,,,,,,,,,,,,,',
      '#..~~~~.....~~~~..#',
      '#.................w',
      'wwwwwwwwLLLwwwwwwww',
      '#.................#',
      '#..~~~~.....~~~~..#',
      '#.................#',
      '#........,........#',
      '###################'
    ], { default: { x: 9, y: 2, face: 'right' }, from_f_wellgate_north: { x: 1, y: 2, face: 'right' },
         from_f_pool_west: { x: 17, y: 2, face: 'left' }, from_f_grove_north: { x: 11, y: 1, face: 'down' } }, [
      P('moon', 9, 6, { r: 40 }),
      P('lantern', 2, 3, { solid: true }), P('lantern', 16, 3, { solid: true }),
      P('log', 4, 6), P('dead', 10, 4), SH(5, 8, 'quest', 'woods_shroom_q3'), P('ferns', 13, 8),
      P('bush', 17, 6), P('rock', 1, 8, { solid: true }), P('pine', 17, 1, { h: 60 })
    ]),
    /* the pool: where the stream slows; the walk hugs its south bank. */
    fArea('f_pool', 50, 32, [
      '#################',
      '#...............#',
      '..~~~~~...~~~~~.#',
      '#...............#',
      'w.wwwwwwwwwwwwwww',
      'wLL..wwwwwwwwTw.L',
      '#....wwwwwwwwww.w',
      '#...............#',
      '#.~~~~~...~~~~~.#',
      '#...............#',
      '#......,........#',
      '#################'
    ], { default: { x: 7, y: 9, face: 'up' }, from_f_stream_east: { x: 1, y: 2, face: 'right' },
         from_f_homepath_north: { x: 15, y: 5, face: 'left' } }, [
      P('moon', 12, 3, { r: 44 }),
      P('lantern', 3, 7, { solid: true }), P('oak', 15, 2), P('dead', 3, 3),
      SH(15, 9, 'food', 'woods_shroom_f4'), P('ferns', 2, 9), P('rock', 14, 7, { solid: true })
    ]),
    /* the home path: the swept south trail, a fallen pair of trunks, one
       coin in the south grass where the path stops caring. */
    fArea('f_homepath', 67, 32, [
      '######ww#######',
      '#.....ww......#',
      '#..##.ww..##..#',
      '#.....ww......#',
      'wwwwwwwwwwwww.w',
      'L,,,,,LL,,,,,,L',
      '#.....wwwwwwwww',
      '#..##.ww..##..#',
      '#.....ww......#',
      '#.....ww......#',
      '######ww#######'
    ], { default: { x: 7, y: 5, face: 'right' }, from_f_pool_south: { x: 1, y: 5, face: 'right' },
         from_f_deep_west: { x: 13, y: 5, face: 'left' } }, [
      coin(2, 9, 'f_homepath_coin'),
      P('menhir', 3, 3, { solid: true }), P('lantern', 5, 6, { solid: true }),
      P('oak', 12, 8), P('dead', 12, 3), P('ferns', 2, 4), SH(10, 2, 'glow', 'woods_shroom_g4', { lines: ['the caps lean east, over the log. the river runs that way.'] }),
      P('stump', 4, 8, { solid: true })
    ]),
    /* the dark grove: big trees, a blue shroom cluster, one coin far
       south-east off every path. North the pines climb to the ridge. */
    fArea('f_deep', 82, 32, [
      '########.w#######',
      '#........ww.....#',
      '#.TTT....ww.TTT.#',
      '#........ww.....#',
      'w.wwwwwwwww.....#',
      'L........LL.....#',
      'wLwwwwwwwww.....#',
      '#..##....ww.##..#',
      '#........ww.....#',
      '#.......,ww.....#',
      '#........ww.....#',
      '#########ww######'
    ], { default: { x: 8, y: 5, face: 'right' }, from_f_pines_south: { x: 8, y: 1, face: 'down' },
         from_f_homepath_east: { x: 1, y: 5, face: 'right' }, from_f_cave_west: { x: 15, y: 4, face: 'left' } }, [
      coin(15, 10, 'f_deep_coin'),
      P('oak', 8, 7, { big: 1 }), P('lantern', 2, 3, { solid: true }),
      P('dead', 14, 2), P('pine', 1, 9, { h: 66 }), P('bush', 15, 7),
      P('ferns', 3, 7), SH(4, 9, 'quest', 'woods_shroom_q4'), SH(6, 10, 'food', 'woods_shroom_f5', { seed: 1 }),
      SH(12, 9, 'glow', 'woods_shroom_g5', { seed: 2, lines: ['the caps lean north, up the pine river to the ridge.'] })
    ]),
    /* the pines: a tall pine descent from the ridge down to the dark
       grove. The trail in from the ridge is the padding on top. */
    fArea('f_pines', 83, 12, [
      '#######,ww#####',
      '######.,ww#####',
      '#####..,ww#####',
      '####...,ww.####',
      '###....,ww..###',
      '##.....,ww...##',
      '#......,ww....#',
      '#######.ww#####',
      '#.......ww....#',
      '#.T...T.wwT...#',
      '#.......ww....#',
      '#..T....LL....#',
      '#.......ww....#',
      '#.....T.ww....#',
      '#.......ww....#',
      '#..T....ww....#',
      '#.......ww....#',
      '#.T...T.wwT...#',
      '#.......ww....#',
      '#######.ww#####'
    ], { default: { x: 7, y: 6, face: 'down' }, from_f_backwall_south: { x: 7, y: 1, face: 'down' },
         from_f_deep_north: { x: 7, y: 11, face: 'up' } }, [
      P('pine', 2, 3, { h: 92 }), P('pine', 12, 3, { h: 100 }), P('pine', 7, 5, { h: 88 }),
      P('pine', 2, 8, { h: 96 }), P('pine', 12, 8, { h: 90 }),
      P('lantern', 6, 7, { solid: true }), P('dead', 7, 9),
      SH(4, 11, 'quest', 'woods_shroom_q5'), P('ferns', 10, 11), { t: 'sign', x: 11, y: 4, lines: ['east of the log the pines cut open. the ridge stands there, and the castle on it.'] }
    ], 'default', 7),
    /* the ridge: the castle's east shoulder, painted whole on the north
       wall (look-woods castleVista). Its gatehouse is a real way in: the
       arch into the ash court (b7). The moss track from the gate walks in
       from the west; east is the back door's wall, south the pines. */
    fArea('f_ridge', 78, 0, [
      '###################',
      '###################',
      '###################',
      '#.................#',
      '#.....TT...TT.....#',
      '#...............ww#',
      '#...............LL.',
      '#.TT...........Tww#',
      '#................w#',
      ',........,...wwwww#',
      '#............wwwww#',
      '############.w#####'
    ], { default: { x: 9, y: 6, face: 'right' }, from_f_grove_east: { x: 12, y: 10, face: 'up' },
         from_f_backwall_west: { x: 17, y: 6, face: 'left' } }, [
      { t: 'exit', x: 9, y: 2, to: 'b_world', spawn: 'b7_altar_east', style: 'arch' } as any,
      P('moon', 9, 4, { r: 48 }),
      P('toro', 2, 5, { solid: true }), P('toro', 15, 5, { solid: true }),
      P('lantern', 9, 8, { solid: true }), P('dead', 17, 10),
      P('ferns', 4, 8), P('rock', 2, 10, { solid: true }), P('bush', 16, 9)
    ]),
    /* the back door's wall: the castle's east face, brick to the ground.
       The door is a real exit into the hearth (b3). */
    fArea('f_backwall', 97, 0, [
      '###############.#',
      '#...............#',
      '#...............#',
      '#..TT.......TT..#',
      '#...............#',
      '#...............#',
      '................#',
      '#...............#',
      '#...............#',
      '#.......,.......#',
      '#...............#',
      '#################'
    ], { default: { x: 8, y: 6, face: 'right' }, from_b3_back: { x: 15, y: 1, face: 'down' },
         from_f_ridge_east: { x: 1, y: 6, face: 'right' }, from_f_pines_north: { x: 8, y: 10, face: 'up' } }, [
      X(15, 0, 'b_world', 'b3_braziers_back', 'door'),
      P('lantern', 14, 1, { solid: true }), P('lantern', 4, 7, { solid: true }),
      SH(11, 3, 'food', 'woods_shroom_f6', { seed: 3 }), SH(13, 4, 'glow', 'woods_shroom_g6', { seed: 1, lines: ['the caps lean west, over the ridge log. the door is past it.'] }),
      P('oak', 2, 2), P('dead', 3, 9), P('ferns', 14, 9),
      P('rock', 2, 10, { solid: true }), P('bush', 15, 8)
    ])
  ];
  var WOODS_SRC: any = [
    { id: 'a1_clearing', x: 0, y: 0, tiles: A1_TILES.join('\n'), spawn: 'a1_default',
      spawns: { a1_default: { x: 10, y: 7, face: 'right' }, a1_north: { x: 10, y: 3, face: 'down' }, a1_east: { x: 22, y: 7, face: 'left' },
                from_wex_woods_01: { x: 10, y: 2, face: 'down' }, a1_hollow_back: { x: 15, y: 3, face: 'down' }, hollow_east: { x: 18, y: 6, face: 'left' } },
      spawnMap: { default: 'a1_default', north: 'a1_north', east: 'a1_east', hollow: 'a1_hollow_back' },
      /* a1_seen marks the save as act IV (slot label, keys, menu): set, never said */
      onEnter: function (c) { crackLatched = false; if (!c.flagged('a1_seen')) c.flag('a1_seen', 1); } },
    { id: 'a2_path', x: 24, y: 0, tiles: A2_TILES.join('\n'), spawn: 'a2_west',
      spawns: { a2_west: { x: 1, y: 7, face: 'right' }, a2_east: { x: 26, y: 9, face: 'left' } },
      spawnMap: { west: 'a2_west', east: 'a2_east' },
      entities: [
        { t: 'npc', x: 8, y: 8, origin: { room: 'a2_path', x: 8, y: 6 }, colour: '#C4705F', mush: 'mush1', sheet: 'mushroom', solid: true,
          run: function (c) { NEU.chop && NEU.chop({ room: { id: 'a_woods' }, ents: c.ents, say: c.say, key: c.key }, 'mush1'); } } as any,
        { t: 'npc', x: 16, y: 4, colour: '#4A4560', skin: 'barktree', look: 'tree', solid: true,
          lines: ['the trees here have no bark on the north side.', 'there is no north here.'] } as any,
        P('moon', 8, 8, { r: 40 }), P('moon', 16, 6, { r: 44 }),
        P('lantern', 7, 2, { solid: true }), P('lantern', 13, 4, { solid: true }), P('lantern', 19, 2, { solid: true }),
        P('lantern', 22, 4, { solid: true }), P('lantern', 25, 8, { solid: true }),
        P('pine', 3, 1, { h: 60 }), P('oak', 9, 1, { big: 1 }), P('pine', 14, 1, { h: 72 }), P('oak', 21, 1), P('pine', 26, 2, { h: 50 }),
        P('pine', 4, 10, { h: 46 }), P('oak', 12, 10, { h: 34, rx: 22, ry: 14 }), P('oak', 19, 10, { h: 36, rx: 24, ry: 15 }),
        P('dead', 17, 4), P('rock', 3, 4, { solid: true }), P('stump', 11, 2, { solid: true }),
        SH(7, 8, 'quest', 'woods_shroom_q6'), SH(10, 9, 'food', 'woods_shroom_f7', { seed: 2 }), P('ferns', 5, 8), P('ferns', 20, 9), P('bush', 26, 4), P('ferns', 14, 9)
      ] },
    { id: 'a3_fork', x: 52, y: 0, tiles: A3_TILES.join('\n'), spawn: 'a3_west',
      spawns: { a3_west: { x: 1, y: 9, face: 'right' }, castle: { x: 12, y: 3, face: 'down' } },
      spawnMap: { west: 'a3_west', castle: 'castle', altar: 'altar' },   /* altar: the ridge gatehouse (FOREST_SRC f_ridge) */
      entities: [
        /* the fork's one secret, in the unswept south grass. origin pinned:
           a save that took it keeps it taken (gone:a3_fork:15,9) */
        { t: 'pickup', x: 7, y: 11, item: 'a3_lucky_coin', colour: '#FFD98A', origin: { room: 'a3_fork', x: 15, y: 9 },
          lines: ['under the south grass, where nobody sweeps: one old coin, warm as if just dropped.',
                  'you keep it. it does not explain itself.'] },
        { t: 'save', x: 8, y: 7 },
        { t: 'exit', x: 12, y: 2, to: 'b_world', spawn: 'b1_throne_south', style: 'stairs', dir: 'up' } as any,
        P('moon', 12, 5, { r: 50 }),
        P('toro', 10, 4, { solid: true }), P('toro', 14, 4, { solid: true }),
        P('oak', 21, 7, { big: 1, seed: 41, solid: true }),
        P('pine', 4, 4, { h: 50 }), P('oak', 7, 3), P('pine', 17, 3, { h: 66 }), P('oak', 22, 4),
        P('oak', 2, 11), P('pine', 6, 12, { h: 60, solid: 1 }), P('dead', 20, 11, { solid: 1 }), P('oak', 14, 12, { solid: 1 }), P('pine', 23, 11, { h: 50 }),
        P('menhir', 17, 10, { solid: true }), P('rock', 4, 8, { solid: true }), P('stump', 10, 11, { solid: true }),
        SH(19, 6, 'glow', 'woods_shroom_g7', { lines: ['the caps lean west, where the stream starts under the castle wall.'] }), SH(6, 6, 'quest', 'woods_shroom_q7', { seed: 3 }), P('ferns', 3, 7), P('ferns', 12, 11),
        P('bush', 23, 8), P('ferns', 16, 5)
      ] }
  ];
  /* P1-7: the hollow teaches pushing the way the savanna well does
     (rooms-s s2_well onEnter) — back-ported to the first push room. */
  FOREST_SRC[0].onEnter = function (c) {
    if (c.flagged('a1_push_seen')) return;
    c.flag('a1_push_seen', 1);
    say(c, ['two stones, two plates.',
            'press ' + keyName('z') + ' to push it.',
            'press ' + keyName('u') + ' to take a push back.',
            'press ' + keyName('r') + ' if you hate the result.']);
  };
  /* the ridge gatehouse is where the ash court's arch lets you out */
  FOREST_SRC[FOREST_SRC.length - 2].spawns.altar = { x: 9, y: 3, face: 'down' };   /* area-local */
  var WOODS = E.merge('a_woods', WOODS_SRC.concat(FOREST_SRC), { tileset: 'woods', extra: {
    beams: [[10, 7, 110, 28], [32, 8, 90, 18], [64, 6, 90, 34], [23, 25, 90, 24], [88, 6, 80, 30]],
    mist: [{ y: 9, x0: 0, x1: 23 }, { y: 3, x0: 0, x1: 23 }, { y: 8, x0: 24, x1: 51 }, { y: 11, x0: 52, x1: 77 },
           { y: 39, x0: 16, x1: 66 }, { y: 28, x0: 16, x1: 49 }, { y: 40, x0: 67, x1: 98 }]
  }, hooks: {
    /* the hollow's two stones on its two plates (the only plates in the forest) */
    onSolved: function (c) {
      /* the engine keys solved by room (a_woods); a save from when the
         hollow was its own room already has its reward */
      var paid = c.solved('a1_hollow');
      c.markSolved('a_woods'); c.markSolved('a1_hollow');
      if (!paid && NEU.save) { if (NEU.save.has('lance')) NEU.save.addCoins(45); else NEU.save.give('lance'); }
    }
  } });
  /* A1's list changes with save flags (the crack, the figure), so the
     merged room's entities are a live getter: the merge's own copy of the
     static a2/a3 lists, plus a1 read fresh on each visit. */
  var WOODS_STATIC = WOODS ? WOODS.entities : [];
  if (WOODS) Object.defineProperty(WOODS, 'entities', { enumerable: true, configurable: true, get: function () {
    var a1 = a1Entities().map(function (e) {
      var c: any = {}; for (var k in e) c[k] = e[k];
      if (!c.origin) c.origin = { room: 'a1_clearing', x: e.x, y: e.y };
      c.part = 'a1_clearing';
      return c;
    });
    var out = woodsLook(WOODS.h).concat(a1, WOODS_STATIC);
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

     The castle (b_world) and the long hall below share these helpers. */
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

  /* ══ THE CASTLE — one map, seven areas (b_world) ═══════════════════
     Rebuilt from zero (t3/rebuild-home-scal-approach). One continuous
     castle: the old rooms are areas you walk between through open
     arches, never a door. The only transitions left are the ones the
     world needs: the gate stairs down to the woods, the bronze doors
     north to the long hall, the back way east to the woods and the
     fire door to the city. Nothing is locked and nothing speaks unless
     pressed.

     The walk is a loop told in light (kishōtenketsu):
       b1 court     SW   story — two thrones, the soot
       b2 gallery   S    view  — portraits; windows onto the cloister
       b3 hearth    E    rest  — the one warm room, a save by the fire
       b4 cloister  mid  sky   — snow, the moon, ember glow past a grille
       b5 library   W    lore  — shelves, and a knight that sounds hollow
       b6 crypt     NW   dark  — candles lead, the corners keep a secret
       b7 ash court N    end   — the altar, a save, bronze doors north
     The arch east of the ash court drops you back on the woods' east
     path beside the gate save: the castle closes into a loop.

     Old ids are areas: b1_throne .. b7_altar alias into b_world with
     every spawn they had, keyed `<id>_<spawn>`. The old chain ran west
     to east, so an old `west` spawn is where you arrive from the room
     before and `east` where you arrive from the room after. */
  function throneZero(c) {
    if (c.flagged('throne_zero')) {
      var tl = ['a 0, cut into the stone. older than the thrones.'];
      if (c.flagged('tv_zero')) tl.push('a television at home said the same.');
      say(c, tl); return;
    }
    if (!c.has('nova')) { say(c, ['the stone between the thrones is scorched black.', 'whatever burned here burned hot.']); return; }
    c.flag('throne_zero', 1);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#B892FF' });
    say(c, ['you let the grave nova go against the soot.', 'it peels away. cut deep underneath: 0.']);
  }
  /* The ash-court bowl. With her ashes in hand the choice is asked in
     the soul menu and nothing is taken until Z picks PUT ASHES IN;
     choosing Do not (or X) leaves the ashes in your bag. Putting them
     in sets altar_ashes. */
  function altarAshes(c) {
    if (c.flagged('altar_ashes')) {
      c.say(['the bowl holds her ashes now.'], 'narr');
      return;
    }
    if (!c.has('ashes')) {
      c.say(['a stone bowl on a stone plinth.',
             'there is a ring of ash in it that has been there long enough to be part of the stone.'], 'narr');
      return;
    }
    if (!NEU.engine || !NEU.engine.choice) {
      c.say(['the bowl waits for the ashes.'], 'narr');
      return;
    }
    NEU.engine.choice({ prompt: '* the bowl waits.', options: ['PUT ASHES IN', 'Do not'] }, function (i) {
      if (i !== 0) return;
      if (NEU.save) NEU.save.take('ashes');
      c.flag('altar_ashes', 1);
      if (NEU.quest) NEU.quest.mark('a4_ashes');
      if (NEU.sfx && NEU.sfx.rise) NEU.sfx.rise(900);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { colour: '#FF8A3A' });
      c.say(['you put the ashes in the bowl.',
             'the ashes settle into the stone.',
             'down the wall to the east, something iron lets go and starts to burn.'], 'narr');
    });
  }
  function throne2(c) {
    var es = c.ents(), self = null, i;
    for (i = 0; i < es.length; i++) if (es[i].look === 'throne' && es[i].skin === 'throne2') self = es[i];
    if (!self || !c.sit(self)) return;
    if (!c.flagged('throne2_sit')) c.say(self.lines(c), 'narr');
    if (NEU.save) NEU.save.flag('throne2_sit', 1);
  }

  /* Each area: local tiles, local spawns and entities (E.merge adds the
     offset and tags every entity's origin with the old room id, so
     gone:b7_altar:mush2 and the hollow flags keep matching). Openings
     between areas are cut on both sides at the same world cells. */
  var CASTLE_SRC = [
    /* b6 — the crypt (NW). In from the library (south), out east to the
       ash court. Candles mark the walk; the knight is in the dark. */
    { id: 'b6_dark', x: 0, y: 0, spawn: 'b6_dark_west',
      tiles: [
        '######################',
        '######################',
        '#.........||.........#',
        '#.A..A....||....A..A.#',
        '#.A..A..........A..A.#',
        '#....................#',
        '#...|............|...#',
        '#.....................',
        '#.....................',
        '#...|............|...#',
        '#.A..A..........A..A.#',
        '#.A..A..........A..A.#',
        '##########..##########',
        '##########..##########'].join('\n'),
      spawns: { b6_dark_west: { x: 10, y: 11, face: 'up' }, b6_dark_east: { x: 20, y: 7, face: 'left' } },
      spawnMap: { west: 'b6_dark_west', east: 'b6_dark_east', default: 'b6_dark_west' },
      entities: [
        Q('candles', 8, 9, { solid: true, live: true }), Q('candles', 13, 9, { solid: true, live: true, seed: 1 }),
        Q('candles', 13, 6, { solid: true, live: true }), Q('candles', 18, 9, { solid: true, live: true, seed: 1 }),
        Q('glow', 10, 8, { r: 40, col: '#FFB347', g: 0.06, live: true }), Q('glow', 17, 7, { r: 36, col: '#FFB347', g: 0.06, live: true }),
        /* P1-33/C7: guttering sconces at the dark thresholds, west and east doors */
        Q('sconce', 9, 11), Q('sconce', 12, 11), Q('sconce', 19, 7),
        Q('bones', 2, 5), Q('bones', 19, 2), Q('rubble', 6, 2), Q('urn', 20, 11, { solid: true }),
        Q('column', 4, 6), Q('column', 17, 6), Q('column', 4, 9), Q('column', 17, 9),
        Q('column', 10, 2), Q('column', 11, 2), Q('column', 10, 3), Q('column', 11, 3),
        hollow(1, 2, 'b6_hollow',
          ['this stone knight sounds hollow when you knock.',
           'inside: a note. "do not tell the others about the biscuit tin."',
           'there is no biscuit tin.'],
          'the hollow knight. still empty, still smug.')
      ] },
    /* b7 — the ash court (N). The altar in a ring of old ash, the
       carpet north up the dais to the bronze doors, a save before them.
       Arch east to the woods; the fire door in the north wall. */
    { id: 'b7_altar', x: 22, y: 0, spawn: 'b7_altar_west',
      tiles: [
        '############################################',
        '############################################',
        '#................DDD___DDD.................#',
        '#...|.....|......DDD___DDD......|.....|....#',
        '#................ddd___ddd.................#',
        '#...................___....................#',
        '#...|.....|.........___.........|.....|....#',
        '....................AAA....................#',
        '....................AAA....................#',
        '#...|.....|.....................|.....|....#',
        '#..........................................#',
        '#..........................................#',
        '#..........................................#',
        '############################################'].join('\n'),
      spawns: { b7_altar_west: { x: 1, y: 7, face: 'right' }, b7_altar_east: { x: 42, y: 7, face: 'left' },
                b7_altar_hall: { x: 21, y: 2, face: 'down' }, b7_altar_fire: { x: 36, y: 2, face: 'down' } },
      spawnMap: { west: 'b7_altar_west', east: 'b7_altar_east', hall: 'b7_altar_hall', north: 'b7_altar_hall', fire: 'b7_altar_fire', default: 'b7_altar_west' },
      entities: [
        { t: 'exit', x: 21, y: 1, to: 'b_ramparts', spawn: 'south', style: 'double',
          lines: ['bronze double doors. warm to the touch.'] } as any,
        { t: 'exit', x: 43, y: 7, to: 'a_woods', spawn: 'altar', style: 'arch', via: 'slide' } as any,
        /* the fire door: iron, shut and cold until the bowl is fed. She may have been let go (no ashes to
           give), and a save from before the bowl kept them carries the old `firedoor` flag. */
        { t: 'exit', x: 36, y: 1, to: 'd1_street', spawn: 'fire', skin: 'firedoor', style: 'portal', via: 'portal:fire',
          lockedAny: ['altar_ashes', 'scal_spared', 'firedoor'],
          lines: ['iron, and cold all the way through.', 'a bowl is cut into the lock, the twin of the one on the altar. it is empty.'] } as any,
        { t: 'save', x: 15, y: 3 },
        { t: 'altar', x: 21, y: 8, skin: 'altar', solid: true, needs: 'ashes', gives: 'altar_ashes',
          run: altarAshes,
          lines: ['the bowl holds her ashes now.'],
          empty: ['a stone bowl on a stone plinth.',
                  'there is a ring of ash in it that has been there long enough to be part of the stone.'] } as any,
        { t: 'npc', x: 41, y: 11, colour: '#C4705F', mush: 'mush2', sheet: 'mushroom',
          run: function (c) { NEU.chop && NEU.chop(c, 'mush2'); } } as any,
        Q('candelabra', 18, 5, { solid: true }), Q('candelabra', 24, 5, { solid: true }),
        Q('candelabra', 16, 2, { solid: true }), Q('candelabra', 26, 2, { solid: true }),
        Q('sconce', 19, 1), Q('sconce', 23, 1), Q('sconce', 7, 1),
        Q('glow', 21, 3, { r: 56, col: '#FF8A3A', g: 0.08 }), Q('glow', 21, 10, { r: 64, col: '#FF6A2A', g: 0.07 }),
        Q('candles', 17, 9, { solid: true }), Q('candles', 25, 9, { solid: true, seed: 1 }),
        Q('bones', 6, 11), Q('bones', 33, 4), Q('rubble', 2, 12), Q('rubble', 28, 12),
        Q('urn', 1, 2, { solid: true }), Q('urn', 42, 2, { solid: true }),
        Q('column', 4, 3), Q('column', 10, 3), Q('column', 32, 3), Q('column', 38, 3),
        Q('column', 4, 6), Q('column', 10, 6), Q('column', 32, 6), Q('column', 38, 6),
        Q('column', 4, 9), Q('column', 10, 9), Q('column', 32, 9), Q('column', 38, 9)
      ] },
    /* b5 — the library (W). In from the cloister (east), up to the crypt
       (north). Two banks of shelves; the lectern in the aisle. */
    { id: 'b5_two', x: 0, y: 14, spawn: 'b5_two_west',
      tiles: [
        '##########..##########',
        '##########..##########',
        '#....................#',
        '#.++++++......++++++.#',
        '#....................#',
        '#.++++++......++++++.#',
        '#.....................',
        '#.....................',
        '#....................#',
        '#.++++++......++++++.#',
        '#....................#',
        '#.++++++......++++++.#',
        '#....................#',
        '######################'].join('\n'),
      spawns: { b5_two_west: { x: 20, y: 6, face: 'left' }, b5_two_east: { x: 10, y: 2, face: 'down' } },
      spawnMap: { west: 'b5_two_west', east: 'b5_two_east', default: 'b5_two_west' },
      entities: [
        inspect('lectern', 10, 8, ['a lectern with two books open, the page held down with a candle stub.',
                                   '"here the witch was bound, and here she was not."',
                                   'the rest of the page has been read so often it is soft.']),
        inspect('bookshelf', 1, 2, ['a bookshelf: "Proper Grave Care", "Proper Grave Care, Again",',
                                    '"Proper Grave Care: The Earlier Years".',
                                    'the castle takes its graves seriously.']),
        inspect('bookshelf', 20, 12, ['a shelf of keys to other doors, all labelled in a hand you almost know.',
                                      'every label says the same word: LATER.']),
        hollow(1, 12, 'b5_hollow',
          ['this statue sounds hollow when you knock.',
           'inside the plinth: a bottle cap, polished bright. someone has been keeping it like a coin.'],
          'the plinth is hollow. the bottle cap stays where it is.'),
        Q('candles', 12, 8, { solid: true, live: true }),
        Q('glow', 11, 8, { r: 44, col: '#FFC873', g: 0.06 }), Q('glow', 10, 3, { r: 40, col: '#BFD3FF', g: 0.05 }),
        Q('books', 8, 4), Q('books', 13, 10)
      ] },
    /* b4 — the cloister (centre). Open to the sky: snow inside the
       arcade, a frozen well in the middle you walk round, and past the
       grille in the north wall the ash court's glow. */
    { id: 'b4_ice', x: 22, y: 14, spawn: 'b4_ice_west',
      tiles: [
        '######################',
        '######################',
        '#....................#',
        '#..|...|......|...|..#',
        '#....................#',
        '#..|..............|..#',
        '..........AA..........',
        '..........AA..........',
        '#....................#',
        '#..|..............|..#',
        '#....................#',
        '#..|...|......|...|..#',
        '#....................#',
        '######################'].join('\n'),
      spawns: { b4_ice_west: { x: 20, y: 6, face: 'left' }, b4_ice_east: { x: 1, y: 7, face: 'right' } },
      spawnMap: { west: 'b4_ice_west', east: 'b4_ice_east', default: 'b4_ice_west' },
      entities: [
        Q('glow', 10, 7, { r: 92, col: '#BFD3FF', g: 0.08 }),
        Q('glow', 10, 2, { r: 40, col: '#FF8A3A', g: 0.08 }), Q('glow', 11, 2, { r: 40, col: '#FF8A3A', g: 0.08 }),
        inspect('statue', 10, 12, ['a statue up to its knees in snow, looking north.',
                                   'whatever it is waiting for is past the grille. it has been waiting a while.']),
        Q('column', 3, 3), Q('column', 7, 3), Q('column', 14, 3), Q('column', 18, 3),
        Q('column', 3, 5), Q('column', 18, 5), Q('column', 3, 9), Q('column', 18, 9),
        Q('column', 3, 11), Q('column', 7, 11), Q('column', 14, 11), Q('column', 18, 11)
      ] },
    /* b3 — the hearth (E). The castle's one warm room: a fire that has
       been kept a long time, the long table, a save in the warm. */
    { id: 'b3_braziers', x: 44, y: 14, spawn: 'b3_braziers_west',
      tiles: [
        '######################',
        '######################',
        '#........LLLL........#',
        '#....................#',
        '#....................#',
        '#....................#',
        '.....................#',
        '.....................#',
        '#....................#',
        '#....AAAAAAAAAA......#',
        '#....AAAAAAAAAA......#',
        '#....................#',
        '##################__##',
        '##################__##'].join('\n'),
      spawns: { b3_braziers_west: { x: 18, y: 11, face: 'up' }, b3_braziers_east: { x: 1, y: 6, face: 'right' }, b3_braziers_back: { x: 20, y: 7, face: 'left' } },
      spawnMap: { west: 'b3_braziers_west', east: 'b3_braziers_east', back: 'b3_braziers_back', default: 'b3_braziers_west' },
      entities: [
        { t: 'save', x: 7, y: 4 },
        /* the back door: the hearth's outer (east) wall, out to the
           forest's brick wall (f_backwall). Never on the gallery's
           carpet: that cell is the walk from b2 up into the hearth. */
        { t: 'exit', x: 21, y: 7, to: 'f_backwall', spawn: 'from_b3_back', style: 'door' } as any,
        Q('glow', 10, 3, { r: 84, col: '#FFB347', g: 0.1 }), Q('glow', 11, 3, { r: 84, col: '#FFB347', g: 0.1 }),
        Q('urn', 1, 2, { solid: true }), Q('urn', 20, 2, { solid: true }), Q('urn', 1, 11, { solid: true }),
        Q('candles', 7, 9), Q('candles', 12, 10, { seed: 1 }),
        inspect('banner', 15, 2, ['a banner. the crest is a teapot.',
                                  'nobody in the castle will explain the teapot.'])
      ] },
    /* b1 — the court (SW). In up the gate stairs from the woods. Two
       thrones, the soot between them. */
    { id: 'b1_throne', x: 0, y: 28, spawn: 'b1_throne_south',
      tiles: [
        '######################',
        '######################',
        '#..|..DDDDDDDDDDD..|.#',
        '#.....DDDDDDDDDDD....#',
        '#.....DDDDDDDDDDD....#',
        '#..|..dddd___dddd..|.#',
        '#.........___........#',
        '#.........___.........',
        '#.........___.........',
        '#..|......___......|.#',
        '#.........___........#',
        '#.........___........#',
        '#..|......___......|.#',
        '######################'].join('\n'),
      spawns: { b1_throne_south: { x: 11, y: 12, face: 'up' }, b1_throne_north: { x: 20, y: 7, face: 'left' } },
      spawnMap: { south: 'b1_throne_south', north: 'b1_throne_north', default: 'b1_throne_south' },
      entities: [
        { t: 'exit', x: 11, y: 13, to: 'a_woods', spawn: 'castle', style: 'door' } as any,
        Q('throne', 9, 2, { solid: true }),
        { t: 'npc', x: 13, y: 2, colour: '#3A2140', look: 'throne', skin: 'throne2', solid: true,
          lines: function () { return ['a second throne, beside the first.', 'the dust on it has been disturbed recently.']; },
          run: throne2 } as any,
        { t: 'npc', x: 11, y: 2, colour: '#2A2030', look: 'inscription', skin: 'scorch', run: throneZero } as any,
        Q('candelabra', 6, 3, { solid: true }), Q('candelabra', 16, 3, { solid: true }),
        Q('sconce', 7, 1), Q('sconce', 15, 1),
        Q('glow', 11, 3, { r: 54, col: '#FFC873', g: 0.08 }), Q('glow', 11, 9, { r: 60 }),
        Q('statue', 5, 5, { solid: true }), Q('statue', 17, 5, { solid: true }),
        Q('armour', 1, 11, { solid: true }), Q('armour', 20, 11, { solid: true }),
        inspect('statue', 15, 10, ['a stone knight with a point-down sword.',
                                   'the nose is polished. somebody has been asking it for luck for a very long time.']),
        Q('column', 3, 2), Q('column', 19, 2), Q('column', 3, 5), Q('column', 19, 5),
        Q('column', 3, 9), Q('column', 19, 9), Q('column', 3, 12), Q('column', 19, 12)
      ] },
    /* b2 — the gallery (S). The long walk east under portraits and
       windows, the carpet turning north at the end up into the hearth. */
    { id: 'b2_blocks', x: 22, y: 28, spawn: 'b2_blocks_west',
      tiles: [
        '########################################__##',
        '########################################__##',
        '########################################__##',
        '########################################__##',
        '#.....|.....|.....|.....|.....|.....|...__.#',
        '#.......................................__.#',
        '#.......................................__.#',
        '._________________________________________.#',
        '._________________________________________.#',
        '#.....|.....|.....|.....|.....|.....|......#',
        '############################################',
        '############################################',
        '############################################',
        '############################################'].join('\n'),
      spawns: { b2_blocks_west: { x: 1, y: 7, face: 'right' }, b2_blocks_east: { x: 41, y: 5, face: 'down' } },
      spawnMap: { west: 'b2_blocks_west', east: 'b2_blocks_east', default: 'b2_blocks_west' },
      entities: [
        inspect('plaque', 9, 4, ['two women on two thrones.', 'the paint between them has been scraped away to the board.']),
        inspect('plaque', 21, 4, ['a plaque: the castle, painted from the woods.', 'somebody has painted a small light in the clearing.']),
        inspect('plaque', 33, 4, ['an empty frame. the plaque under it says: back soon.']),
        Q('armour', 3, 9, { solid: true }), Q('statue', 15, 9, { solid: true }), Q('armour', 27, 9, { solid: true }),
        Q('urn', 9, 9, { solid: true }), Q('urn', 21, 9, { solid: true }), Q('urn', 33, 9, { solid: true }),
        Q('sconce', 6, 3), Q('sconce', 18, 3), Q('sconce', 30, 3),
        Q('glow', 42, 6, { r: 40, col: '#FFB347', g: 0.06 }),
        Q('column', 6, 4), Q('column', 12, 4), Q('column', 18, 4), Q('column', 24, 4), Q('column', 30, 4), Q('column', 36, 4),
        Q('column', 6, 9), Q('column', 12, 9), Q('column', 18, 9), Q('column', 24, 9), Q('column', 30, 9), Q('column', 36, 9)
      ] }
  ];
  var CASTLE: any = E.merge('b_world', CASTLE_SRC, { tileset: 'castle', extra: {
    /* moonlight through the north windows: [tile x, length, width, slant, colour, wall row] */
    shafts: [[8, 70, 14, 0.25, '#CFE0FF', 28], [14, 70, 14, -0.25, '#CFE0FF', 28],
             [25, 52, 10, 0.2, '#CFE0FF', 30], [37, 52, 10, 0.2, '#CFE0FF', 30], [49, 52, 10, 0.2, '#CFE0FF', 30],
             [61, 52, 10, 0.2, '#CFE0FF', 30], [4, 60, 12, 0.25, '#CFE0FF', 14], [17, 60, 12, -0.25, '#CFE0FF', 14]],
    shade: function (c) { return NEU.settings && NEU.settings.brighterDark ? 0.2 : 0.45; }
  } });
  NEU.castleDef = CASTLE;   /* wing-castle.ts hangs a little danger on the gallery */
  if (CASTLE) CASTLE.entities = castleLook(CASTLE.tiles.split('\n').length).concat(CASTLE.entities);

  /* ══ the long hall ════════════════════════════════════════════════
     A nave, 29 wide like the hall it leads to. The carpet runs from the
     bronze doors in the south to the bronze doors in the north between
     tall lamps, clustered piers and pews, and the pews are full: her
     congregation, still kneeling, burnt to ash. The walk is the
     dimming. Every pair of lamps you pass gutters out behind you and
     stays out, the air goes with it, and where it is dark the ones in
     the pews have turned round to look. When the last pair dies the
     rose window over the north doors opens its eye. After her nothing
     goes out. look-castle's `nave` keeps the state; onEnter resets it.
     '+' is a pew (solid, but it does not cut the lamplight). */
  var NAVE_LAMPS = [37, 31, 25, 19, 13], NAVE_PIERS = [39, 33, 27, 21, 15, 9], NAVE_PEWS = [38, 35, 32, 29, 26, 23, 20, 17, 14, 11];
  E.register('b8_hall', {
    tileset: 'castle', occlude: '#|', wallH: 96,
    tiles: grid(29, 45, function (x, y) {
      if (y <= 5) return '#';
      if (y >= 42) return x >= 13 && x <= 15 && y < 44 ? '_' : '#';   /* exit cell itself stays wall: a floor exit would lift the B door off-grid */
      if (x >= 13 && x <= 15) return '_';
      if ((x === 8 || x === 20) && NAVE_PIERS.indexOf(y) >= 0) return '|';
      if (((x >= 2 && x <= 6) || (x >= 22 && x <= 26)) && NAVE_PEWS.indexOf(y) >= 0) return '+';
      return null;
    }),
    shade: function (c) {   /* low end only; 0.05 steps: shadeFor caches one canvas per alpha */
      var a = Math.round((0.75 - 0.4 * (NEU.castleKit ? NEU.castleKit.hallAir() : 1)) * 20) / 20;
      return NEU.settings && NEU.settings.brighterDark ? Math.max(0.25, Math.round(a * 0.55 * 20) / 20) : a;
    },
    air: function () { return NEU.castleKit ? NEU.castleKit.hallAir() : 1; },
    camLift: function (x, y) { return Math.max(0, Math.min(1, (256 - y) / 96)) * 84; },   /* the rose, before you stand under it */
    onEnter: function (c) { if (NEU.castleKit) NEU.castleKit.hallEnter(c); },
    spawns: { south: { x: 14, y: 41, face: 'up' }, north: { x: 14, y: 6, face: 'down' } },
    entities: castleLook(45).concat([
      { t: 'exit', x: 14, y: 5, to: 'b8_arena', spawn: 'south', style: 'double',
        lines: ['bronze double doors. beyond them, a heartbeat.'] } as any,
      { t: 'exit', x: 14, y: 44, to: 'b_ramparts', spawn: 'hall', style: 'double' } as any,
      Q('rose', 14, 5),
      inspect('statue', 10, 7, ['a processional statue, hands raised to nothing.',
                                'something was carried down this hall once. it is not being carried up.']),
      Q('statue', 18, 7, { solid: true }),
      Q('candles', 11, 6, { solid: true, cold: true }), Q('candles', 17, 6, { solid: true, seed: 1, cold: true }),
      Q('bones', 9, 14), Q('bones', 21, 19), Q('rubble', 10, 10), Q('rubble', 19, 13),
      Q('urn', 1, 41, { solid: true }), Q('urn', 27, 41, { solid: true })
    ]).concat(NAVE_LAMPS.reduce(function (L, y) { L.push(Q('candelabra', 11, y, { solid: true }), Q('candelabra', 17, y, { solid: true })); return L; }, []),
      NAVE_PEWS.reduce(function (L, y) { L.push(Q('pew', 4, y), Q('pew', 24, y, { seed: 1 })); return L; }, []),
      NAVE_PIERS.reduce(function (L, y) { L.push(Q('pier', 8, y), Q('pier', 20, y)); return L; }, []))
  });

  /* ══ B8 — the summoning hall ════════════════════════════════════
     Entered from the south through the long hall: the runner goes from
     the south door up the round step to the altar. The altar stands on
     the solid '+' block; the circle, vents and chains ride the same
     centre (summon.ts CX/CY). Four rows of wall stand behind it, her
     eye carved in the middle. 'west' and 'drop' spawns stay, at the
     south door cell, so every old arrival works. */
  E.register('b8_arena', {
    tileset: 'castle', occlude: '#|', wallH: 64,
    tiles: grid(29, 17, function (x, y) {
      if (y <= 3) return '#';
      if (x >= 13 && x <= 15 && y >= 6 && y <= 7) return '+';
      if (x === 14 && y >= 8 && y <= 15) return ',';
      if ((x === 4 || x === 24) && (y === 7 || y === 13)) return '|';
      return null;
    }),
    /* up at the altar the camera lifts to take in the eye on the wall */
    camLift: function (x, y) { return Math.max(0, Math.min(1, (230 - y) / 80)) * 34; },
    spawns: { south: { x: 14, y: 15, face: 'up' },
              west: { x: 14, y: 15, face: 'up' },
              drop: { x: 14, y: 15, face: 'up' } },
    entities: [
      { t: 'scalfloor', v: 'hall', x: 0, y: 0 },
      { t: 'save', x: 2, y: 15 },
      { t: 'scalfloor', v: 'circle', x: 14, y: 7 },
      { t: 'scalfloor', v: 'cracks', x: 6, y: 14 },
      { t: 'scalfloor', v: 'cracks', x: 22, y: 10 },
      { t: 'scalfloor', v: 'cracks', x: 21, y: 14 },
      { t: 'scalfloor', v: 'cracks', x: 5, y: 10 },
      { t: 'scalprop', v: 'altar', summon: true, x: 14, y: 7, colour: '#C2405F',
        run: function (c) { if (c.flagged('scal_spared')) { enterArena(c); return; } if (NEU.summon) NEU.summon.start(c); else enterArena(c); } },
      { t: 'scalprop', v: 'vent', n: 0, x: 14, y: 4 },
      { t: 'scalprop', v: 'vent', n: 1, x: 20, y: 6 },
      { t: 'scalprop', v: 'vent', n: 2, x: 20, y: 10 },
      { t: 'scalprop', v: 'vent', n: 3, x: 14, y: 12 },
      { t: 'scalprop', v: 'vent', n: 4, x: 8, y: 10 },
      { t: 'scalprop', v: 'vent', n: 5, x: 8, y: 6 },
      { t: 'scalprop', v: 'pillar', x: 4, y: 7, h: 66 },
      { t: 'scalprop', v: 'pillar', x: 24, y: 7, h: 66 },
      { t: 'scalprop', v: 'pillar', x: 4, y: 13, h: 26, broken: true },
      { t: 'scalprop', v: 'pillar', x: 24, y: 13, h: 44, broken: true },
      { t: 'scalprop', v: 'brazier', x: 7, y: 5, solid: true },
      { t: 'scalprop', v: 'brazier', x: 21, y: 5, solid: true },
      { t: 'scalprop', v: 'brazier', x: 9, y: 13, solid: true },
      { t: 'scalprop', v: 'brazier', x: 19, y: 13, solid: true },
      { t: 'scalprop', v: 'sconce', x: 2, y: 3 },
      { t: 'scalprop', v: 'sconce', x: 26, y: 3 },
      { t: 'scalprop', v: 'chain', x: 7, y: 8, len: 58 },
      { t: 'scalprop', v: 'chain', x: 22, y: 8, len: 66, cage: true },
      { t: 'scalprop', v: 'chain', x: 2, y: 9, len: 66, cage: true },
      { t: 'scalprop', v: 'chain', x: 26, y: 6, len: 48 },
      { t: 'scalprop', v: 'skulls', x: 1, y: 12 },
      { t: 'scalprop', v: 'skulls', x: 26, y: 15, candle: true },
      { t: 'scalprop', v: 'skulls', x: 27, y: 9 },
      { t: 'scalprop', v: 'skulls', x: 10, y: 15, candle: true },
      { t: 'scalprop', v: 'skulls', x: 1, y: 5, candle: true },
      { t: 'scalprop', v: 'plaque', x: 10, y: 3,
        run: function (c) {
          say(c, ['a brass plaque, warm to the touch.',
                  '"here the witch was bound, and here she was not."',
                  '"do not light the circle. she does not need the help."']);
        } },
      { t: 'scalprop', v: 'plaque', x: 18, y: 3,
        run: function (c) {
          say(c, ['someone has scratched under the plaque with a knife.',
                  '"everyone who came down here was the strongest person they knew."',
                  'there are a lot of skulls in this room.']);
        } },
      { t: 'exit', x: 14, y: 16, to: 'b8_hall', spawn: 'north', style: 'double' }
    ],
    dark: function () { return NEU.summon ? NEU.summon.dark() : 0; },
    air: function () { return NEU.summon && NEU.summon.air ? NEU.summon.air() : 1; },
    light: function () { return NEU.summon ? NEU.summon.light() : null; },
    onEnter: function (c) {
      if (NEU.summon) NEU.summon.enter(c);
      if (c.flagged('scal_dead') && !c.flagged('b8_after')) c.flag('b8_after', 1);
    },
    onExit: function () { if (NEU.summon) NEU.summon.exit(); }
  });

  function enterArena(c) {
    /* She is dead: the stage is empty, and it is now the practice hub (P1-8):
       any cleared boss, any order, write-nothing. Unpicked, the old line. */
    if (c.flagged('scal_dead')) {
      var hub: any[] = [];
      function hubAdd(label, flag, open) { if (c.flagged(flag) && NEU[open] && NEU[open].open) hub.push({ label: label, open: open }); }
      hubAdd('scal — practice', 'scal_dead', 'scal');
      hubAdd('polterghast — practice', 'polt_dead', 'polt');
      hubAdd('exo mechs — practice', 'exo_won', 'exo');
      hubAdd('draedon — practice', 'draedon_won', 'draedon');
      if (NEU.rush && NEU.rush.available && NEU.rush.available(c).length) hub.push({ label: 'boss rush — pick an order', open: 'rush' });
      if (NEU.engine && NEU.engine.choice && hub.length) {
        var labels = hub.map(function (h) { return h.label; }).concat(['leave the stage empty']);
        NEU.engine.choice({ prompt: '* the stage is empty. practice?', options: labels }, function (i) {
          if (i < 0 || i >= hub.length) { c.say(['the door is open now. behind it there is a draft and a stage nobody is using.'], 'narr'); return; }
          if (hub[i].open === 'rush') { NEU.rush.fromHub(c); return; }
          var mod = NEU[hub[i].open];
          c.leave();
          if (NEU.engineTrans && NEU.engineTrans.enterMode) NEU.engineTrans.enterMode('mode:boss', function () { mod.open({ practice: true }); }, { look: '#280204' });
          else mod.open({ practice: true });
        });
      } else c.say(['the door is open now. behind it there is a draft and a stage nobody is using.'], 'narr');
      return;
    }
    if (c.flagged('scal_spared')) { c.say(['she is sitting in the circle, alive and annoyed about it.', '"the tea was a mistake. sit anyway."'], 'narr'); return; }
    if (NEU.scal && NEU.scal.open) {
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
            c.leave(); /* P0-51: talk ran over the mounted arena; leave only now */
            if (NEU.engineTrans && NEU.engineTrans.enterMode) NEU.engineTrans.enterMode('mode:boss', function () { NEU.scal.open(); }, { look: '#280204' });
            else NEU.scal.open();
          }
        }, 250);
      }, 320);
    } else c.say(['it will not open yet.'], 'narr');
  }

  /* Locked exits: an exit with `locked` refuses until the flag is set,
     and says which room it is waiting on rather than nothing. */
  NEU.act4Rooms = ['a1_clearing','a1_hollow','a2_path','a3_fork','b1_throne','b2_blocks',
                   'b3_braziers','b4_ice','b5_two','b6_dark','b7_altar','b8_hall','b8_arena'];
})();
