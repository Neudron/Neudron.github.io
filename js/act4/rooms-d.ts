/* rooms-d.js — the city, and the long way home.
   ───────────────────────────────────────────────────────────────────
   Through the fire door. Zone D is three streets and a merchant; Zone
   E is New Home, which is deliberately the quietest place in the whole
   act and knows it.

   The rooms are DATA. How they look — facades, the wet road, the stall,
   the dry fountain, the wallpaper, the moon on the floorboards — is
   js/act4/look-city.js: one `cityfloor` per room (the whole room
   painted once and blitted) and `cityprop`s that stand and sort with
   you. The tile grid is collision and the fallback; an `o` is solid
   ground under a prop (a counter, a lamp post, a basin, a clock).

   Every exit is in a wall or an edge and is taken by walking into it;
   its `style` tells js/core/engine-doors.js what to draw there. Every
   arrival spawn is the floor cell just inside that exit, facing away.

   WHY THE MERCHANT WORKS:

   1. THE GLOW IS THE TUTORIAL FOR THE CRACK. One item on his shelves
      is lit. You learn "glowing = the game is pointing at this" here,
      cheaply, and it gets called in five hours later when a single
      cracked pixel in the cube panel is the only way forward.

   2. THE AXE IS ON THE COUNTER AND NOT FOR SALE. You see it, you want
      it, you cannot have it, and the reason is a person rather than a
      price. That is a promise the rap battle pays off.

   3. THE JUNK IS REAL JUNK. Nine items you will never need. A shop
      where everything is useful is not a shop, it is a menu.

   WHY NEW HOME IS QUIET ON PURPOSE:
   Three near-identical grey corridors after a castle, a boss and a
   city. The tempo drop is the point — the last corridor has to land
   quietly, and it cannot land quietly if the room before it was
   exciting. They are dressed now, but in grey and moonlight; what
   differs between them is small and wrong (the moon's phase, the
   clock, the wallpaper) and nobody points at it.                     */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;

  /* W4: the city district's entry socket. Generated output is verbatim;
     this hook runs before gen-wex-city.js is loaded (see index.html). */
  var wexRegD = E.register;
  E.register = function (id, def) {
    if (id === 'wex_city_01') {
      def.spawns.from_city_street = { x: 7, y: 1, face: 'down' };
      def.entities.push({ t: 'exit', x: 7, y: 0, to: 'd_city', spawn: 'from_wex_city_01', style: 'door' });
    }
    return wexRegD(id, def);
  };

  E.tileset('city', {
    /* Texture from the real Deltarune atlases, PALETTE from this site.
       look-city.js paints over all of it; this is what renders if that
       file is missing, and what the engine bakes underneath.

       `colours` stays as the fallback and MUST NOT be deleted. It is what
       let every room ship before the art existed, and it is what renders if
       a sheet 404s. `o` is solid ground under a prop. */
    src: 'img/act4/tiles/city.png',
    rects: { '#': [0, 0], '|': [16, 0], '.': [32, 0], ',': [48, 0], '=': [64, 0], '_': [80, 0], '+': [96, 0] },
    solid: '#|+o',
    colours: { '#': '#0E1018', '|': '#1A1D28', '.': '#141824',
               ',': '#1E2434', '=': '#232838', '_': '#2A2033', '+': '#3A3245', 'o': '#1A1D28' }
  });
  E.tileset('home', {
    /* As above: look-city.js paints the corridors; this is the fallback. */
    src: 'img/act4/tiles/home.png',
    rects: { '#': [0, 0], '|': [16, 0], '.': [32, 0], ',': [48, 0], '_': [64, 0], '+': [80, 0] },
    solid: '#|+o',
    /* Grey. Only grey. The one warm thing in the whole zone is the
       carpet in the last corridor, and it is the only thing your eye
       has to look at when he finally speaks. */
    colours: { '#': '#1A1A1E', '|': '#232329', '.': '#212127',
               ',': '#26262D', '_': '#3A2E28', '+': '#33333A', 'o': '#232329' }
  });

  function say(c, l, w?) { c.say(l, w || 'narr'); }
  function P(v, x, y, extra?) {
    var e = { t: 'cityprop', v: v, x: x, y: y };
    for (var k in extra || {}) e[k] = extra[k];
    return e;
  }

  /* ══ D1 — the street with the stall ══════════════════════════════
     A wet street at night. Facades along the top, the road across the
     middle, a parapet over the canal at the bottom. The stall is the
     focal point: warm, strung with bulbs, under a pink neon moon, and
     the merchant stands BETWEEN his shelves and his counter (two props
     either side of him in the sort). You came out of the fire door in
     the west wall; the alley mouth is the east wall; the painted door
     is on the plum building's front wall, left of the stall. */
  var D1 = {
    tileset: 'city',
    tiles: [
      '##########################',
      '##########################',
      '##########################',
      '#.......ooooo.....ooo....#',
      '#..o....o...o..o.....o.o.#',
      '#.......ooooo............#',
      '#........................#',
      '#........................#',
      '#........................#',
      '#........................#',
      '#......o...ooo..o..o...o.#',
      '#........................#',
      '##########################'
    ].join('\n'),
    /* portal: the painted door in the north wall, one tile inside it. The
       pot's exit lands here; `east` is the alley side. */
    spawns: { fire: { x: 1, y: 7, face: 'right' }, stall: { x: 10, y: 6, face: 'up' }, east: { x: 24, y: 7, face: 'left' },
              portal: { x: 6, y: 3, face: 'down' } },
    entities: [
      { t: 'cityfloor', v: 'd1_street', x: 0, y: 0 },
      { t: 'save', x: 4, y: 10 },
      P('stallback', 10, 3),
      /* hint: a speech bubble over him, so the shop reads as something to talk to */
      { t: 'npc', x: 10, y: 4, solid: true, colour: '#E4C46A', look: 'merchant', hint: true, run: function (c) { shop(c); } },
      /* the counter answers for him: you talk to a merchant across it,
         and from the road he is just out of arm's reach */
      P('stallfront', 10, 5, { run: function (c) { shop(c); } }),
      P('axe', 12, 5, { lines: ['an axe, on the counter, behind the till.',
                                'it is not on the board with the prices.'] }),
      P('neonpink', 10, 2),
      P('lamp', 3, 4), P('lamp', 15, 4), P('lamp', 23, 4), P('lamp', 7, 10),
      P('shelter', 19, 3),
      P('busstop', 21, 4, { lines: ['BUS STOP.',
                                    'the timetable is a drawing of a bus. someone has coloured it in, carefully.'] }),
      P('bench', 12, 10),
      P('cat', 13, 10, { dy: 7, lines: ['a black cat, asleep on the bench.',
                                        'it is not your cat. it is nobody\'s cat, which it seems to have arranged.'] }),
      P('planter', 16, 10), P('bin', 19, 10), P('hydrant', 23, 10),
      { t: 'exit', x: 25, y: 7, to: 'd2_alley', spawn: 'west', style: 'arch' },
      { t: 'exit', x: 0, y: 7, to: 'b7_altar', spawn: 'fire', style: 'door' },
      /* The way back to the pot. Nothing else leads into the trip room
         from the city, so without this the five mushrooms could never
         reach the pot. Open only while tripping (see rooms-g h3_trip).
         It is in the wall now, so sober you bump it and it says so,
         and tripping you walk straight through it. */
      { t: 'exit', x: 6, y: 2, to: 'h3_trip', spawn: 'in', locked: 'tripping', style: 'portal',
        lines: ['a door painted on the wall. it has no handle while you are sober.'] }
    ],
    onEnter: function (c) {
      if (c.flagged('d1_seen')) return;
      c.flag('d1_seen', 1);
      say(c, ['the door lets you out somewhere with weather.',
              'there is a stall. there is always a stall.']);
    }
  };

  /* The shop. Nine pieces of junk and one thing that matters, and the
     only difference is that one of them is lit. */
  var STOCK = [
    ['a bent nail', '2g'],
    ['half a map', '5g'],
    ['a jar of something', '9g'],
    ['Recall Potion', '—', true],
    ['a chair leg', '3g'],
    ['a working watch, wrong', '11g'],
    ['a sock, dry', '1g'],
    ['a smaller stall', '40g'],
    ['a promise', 'free'],
    ['an axe', 'not for sale', false, 'axe']
  ];

  function fought() {
    return (NEU.quest && NEU.quest.has && NEU.quest.has('a4_axe')) ||
      (NEU.save && NEU.save.has('axe'));
  }
  /* Dialogue to combat. The fight waits for the dialogue to be shut (not a
     timer), the screen goes black, the room is left, the fight opens on the
     black, and the black lifts into it. Reduced motion skips the fades. */
  var cutEl = null;
  /* the black is made as soon as the dialogue can open, so it is in the page
     from the first line of the talk, not only when the fight is armed */
  function cutFx() {
    if (!cutEl) {
      cutEl = document.createElement('div');
      cutEl.id = 'combatCut';
      cutEl.setAttribute('aria-hidden', 'true');
      cutEl.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#000;opacity:0;pointer-events:none;z-index:96;transition:opacity 500ms linear;';
      document.body.appendChild(cutEl);
    }
    return cutEl;
  }
  /* The black cut, shared: black in, mid() runs behind it, black out. */
  NEU.cut = function (mid, ms) {
    var el = cutFx(), still = !!(NEU.motion && NEU.motion.reduced ? NEU.motion.reduced() : window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      !!(NEU.settings && NEU.settings.reduced);
    var d = still ? 0 : (ms || 500);
    el.style.transitionDuration = d + 'ms';
    el.style.pointerEvents = 'auto';
    el.style.opacity = '1';
    setTimeout(function () {
      mid();
      el.style.opacity = '0';
      setTimeout(function () { el.style.pointerEvents = 'none'; }, d);
    }, d);
  };
  /* The stage's own curtain, shared with the rhythm fight's exit. Red cloth
     drops over the outgoing room and lifts on the incoming stage; the reverse
     plays on the way out. z 96, below the dialogue box at 96/96 — it never
     covers a textbox that is still closing. */
  var stageCurtain = null;
  function curtainFx() {
    if (!stageCurtain) {
      stageCurtain = document.createElement('div');
      stageCurtain.id = 'stageCurtain';
      stageCurtain.setAttribute('aria-hidden', 'true');
      stageCurtain.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:96;pointer-events:none;overflow:hidden;' +
        'transform:translateY(-100%);transition:transform 500ms linear;' +
        'background:repeating-linear-gradient(90deg,#5A1024 0 24px,#7A1830 24px 48px);' +
        'box-shadow:inset 0 -24px 0 #3A0A18;';
      document.body.appendChild(stageCurtain);
    }
    return stageCurtain;
  }
  function curtainStill() {
    return !!(NEU.motion && NEU.motion.reduced ? NEU.motion.reduced() :
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      !!(NEU.settings && NEU.settings.reduced);
  }
  NEU.stageCurtain = {
    el: curtainFx,
    still: curtainStill,
    /* drop the cloth, run mid() behind it, then lift it again */
    through: function (mid, ms, cb) {
      var el = curtainFx(), d = curtainStill() ? 0 : (ms || 500);
      el.style.transitionDuration = d + 'ms';
      el.style.transform = 'translateY(0)';
      el.style.pointerEvents = 'auto';
      setTimeout(function () {
        mid();
        el.style.transform = 'translateY(-100%)';
        setTimeout(function () {
          el.style.pointerEvents = 'none';
          if (cb) cb();
        }, d);
      }, d);
    }
  };
  function toCombat(c, start) {
    curtainFx();
    var reduced = curtainStill();
    var shut = reduced ? 0 : 500, hold = reduced ? 0 : 450, lift = reduced ? 0 : 600;
    function waitShut() {
      if (NEU.tboxOpen && NEU.tboxOpen()) { setTimeout(waitShut, 120); return; }
      stageCurtain.style.transitionDuration = shut + 'ms';
      stageCurtain.style.pointerEvents = 'auto';
      stageCurtain.style.transform = 'translateY(0)';
      setTimeout(function () {
        c.leave();
        start();
        stageCurtain.style.transitionDuration = lift + 'ms';
        stageCurtain.style.transform = 'translateY(-100%)';
        setTimeout(function () { stageCurtain.style.pointerEvents = 'none'; }, lift);
      }, shut + hold);
    }
    setTimeout(waitShut, 120);
  }
  function shop(c) {
    /* The required clear is persisted before the hand-over. A reload that finds all
       three songs cleared but no axe (or no quest mark) finishes the hand-over first,
       and never relaunches the duel. */
    var R = NEU.merchantRewards;
    if (R && NEU.save && R.songsCleared() >= 3) {
      if (!NEU.save.has('axe')) {
        c.leave();
        if (NEU.shop) NEU.shop.handover('axe', function () { if (NEU.quest) NEU.quest.mark('a4_axe'); if (NEU.shop.offer) NEU.shop.offer(); });
        return;
      }
      if (NEU.quest && !NEU.quest.has('a4_axe')) NEU.quest.mark('a4_axe');
    }
    /* Third state. The axe was refused hours ago and the refusal was a
       person, not a price — so the way past it is also a person.
       After the fight the board stays open, recall included. */
    if (NEU.save && NEU.save.flagged('tripping') && !fought()) {
      cutFx();
      c.say(["you again. you look terrible.",
             "the axe? still not for sale.",
             "...but i'll go against you for it. you look like you'd lose."], 'narr');
      toCombat(c, function () { if (NEU.rhythm) NEU.rhythm.open(); });
      return;
    }
    if (!fought() && NEU.save && NEU.save.has('recall')) {
      c.say(["you have the one that does anything.", "the rest is atmosphere."], 'narr');
      return;
    }
    /* Open the graphical shop board — a real interface with
       selectable rows, prices, and per-item quips. The text dump it
       replaced is gone. The engine pauses while it is up. */
    c.leave();
    /* The first-visit line is a save flag, not a closure variable. A
       reload used to replay it, because the variable started at 0 every
       time the page loaded. The board opens on step 0 only until the
       flag is written. */
    if (NEU.shop) NEU.shop.open(NEU.save && NEU.save.flagged('shop_seen') ? 1 : 0);
    /* a legacy axe or quest lands on the encore offer, once */
    if (NEU.shop && NEU.shop.offer) NEU.shop.offer();
    if (NEU.save) NEU.save.flag('shop_seen', 1);
  }

  /* ══ D2 — the alley ══════════════════════════════════════════════
     Behind the street: brick backs, a fire escape with laundry on it,
     a dripping air conditioner, a bare bulb over a back door, steam
     from a grate, and NEU sprayed on the wall in lilac — crossed out,
     and sprayed again underneath, worse, in teal. Two mushrooms grow
     in the damp corners. In from the street's alley mouth on the west;
     out up the steps on the east. */
  var D2 = {
    tileset: 'city',
    tiles: [
      '####################',
      '####################',
      '####################',
      '##..oo......o....###',
      '#...oo...........o.#',
      '#..................#',
      '#..................#',
      '#..ooo.........oo..#',
      '##.........o.......#',
      '####################'
    ].join('\n'),
    spawns: { west: { x: 1, y: 6, face: 'right' }, east: { x: 18, y: 5, face: 'left' },
              garage: { x: 10, y: 3, face: 'up' } },
    entities: [
      { t: 'cityfloor', v: 'd2_alley', x: 0, y: 0 },
      P('dumpster', 4, 4),
      P('cat', 5, 4, { dy: 26, dx: -2, awake: true }),
      P('crates', 12, 3), P('pallets', 17, 4),
      /* the alley's one puzzle, two pushes: the crate goes back on the pale mark by the garage */
      { t: 'plate', x: 9, y: 3 },
      { t: 'block', x: 9, y: 5, push: true } as any,
      P('bags', 4, 7), P('crates', 15, 7), P('pallets', 16, 7), P('barrel', 11, 8),
      P('bulb', 14, 2),
      { t: 'npc', x: 2, y: 3, solid: true, colour: '#C4705F', mush: 'mush3', sheet: 'mushroom',
        run: function (c) { NEU.chop && NEU.chop(c, 'mush3'); } },
      P('neonglow', 7, 2, { lines: ['someone has written NEU on the wall.',
                                    'someone else has crossed it out and written it again, worse.'] }),
      { t: 'npc', x: 17, y: 8, solid: true, colour: '#C4705F', mush: 'mush5', sheet: 'mushroom',
        run: function (c) { NEU.chop && NEU.chop(c, 'mush5'); } },
      { t: 'exit', x: 19, y: 5, to: 'd3_square', spawn: 'west', style: 'stairs' },
      { t: 'exit', x: 0, y: 6, to: 'd1_street', spawn: 'east', style: 'arch' },
      /* Shut until the photograph is a flag. The sand starts on the other side. */
      { t: 'exit', x: 10, y: 2, to: 's0_sand', spawn: 'west', locked: 'photo',
        style: 'door', label: 'garage',
        lines: ['a garage door, shut.', 'it is waiting on a photograph.'] }
    ],
    onEnter: function (c) {
      if (c.flagged('d2_seen') || c.flagged('solved:d2_alley')) return;
      c.flag('d2_seen', 1);
      say(c, ['a crate sits in the middle of the alley, and a pale mark waits by the garage.',
              'shove it onto the mark. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over.']);
    }
  };

  /* ══ D3 — the square ═════════════════════════════════════════════
     The end of the city. An old hall with a clock that keeps the real
     time (the only thing here that is right), a dry fountain with a
     very confident statue on the axis, four trees, four lamps, and the
     chalk circle on the same axis below it. The east side is a
     balustrade over the drop, with the rest of the city far below.
     In through the park gate in the west wall. */
  var D3 = {
    tileset: 'city',
    tiles: [
      '#########################',
      '#########################',
      '#########################',
      '#..o...ooo.....ooo...o..#',
      '#.....o...........o.....#',
      '#..........ooo..........#',
      '#.........ooooo.........#',
      '#.........ooooo.........#',
      '#..........ooo..........#',
      '#.......................#',
      '#.....o...........o.....#',
      '#..o.................o..#',
      '#.......................#',
      '#########################'
    ].join('\n'),
    /* `north` is where you come back to when you walk west out of the
       house. e1_hall's exit has always asked for it by name. You step
       back out of the chalk circle, toward the fountain. */
    spawns: { west: { x: 1, y: 7, face: 'right' },
              north: { x: 12, y: 10, face: 'down' } },
    entities: [
      { t: 'cityfloor', v: 'd3_square', x: 0, y: 0 },
      { t: 'save', x: 2, y: 5 },
      P('fountain', 12, 8, { lines: ['a fountain with no water and no fish and a great deal of confidence.'] }),
      P('lamp', 3, 3), P('lamp', 21, 3), P('lamp', 3, 11), P('lamp', 21, 11),
      P('tree', 6, 4), P('tree', 18, 4), P('tree', 6, 10), P('tree', 18, 10),
      P('bench', 8, 3), P('bench', 16, 3),
      { t: 'npc', x: 22, y: 12, solid: true, colour: '#C4705F', mush: 'mush4', sheet: 'mushroom',
        run: function (c) { NEU.chop && NEU.chop(c, 'mush4'); } },
      P('chalk', 12, 11, { run: function (c) { drink(c); } }),
      { t: 'exit', x: 0, y: 7, to: 'd2_alley', spawn: 'east', style: 'gate' },
      P('birdsign', 22, 7, { lines: ['PLEASE DO NOT FEED THE BIRDS.',
                                     'there are no birds. the sign seems to think that is its doing.'] }),
      /* the city's one secret, off the main line in the south-east corner: the rail bench */
      P('bench', 23, 11, { run: function (c) {
        if (c.flagged('city_secret')) { c.say(['the city below keeps every window on.'], 'narr'); return; }
        c.flag('city_secret', 1);
        c.say(['over the rail, the city below has every window on.',
               'one of them is dark. you know the room behind it anyway.'], 'narr');
      } })
    ],
    onEnter: function (c) {
      if (c.flagged('d3_seen')) return;
      c.flag('d3_seen', 1);
      say(c, ['the square. it is the end of the city and it does not pretend otherwise.',
              'if you are carrying something that takes you home, this is the place.']);
    }
  };

  /* ── the city is one street (PLAN 7.1) ───────────────────────────
     D1, D2 and D3 stay as source rooms. d_city copies their tiles and
     entities at the offsets PLAN 7.1 gives, drops the exits they shared,
     and shuts the alley's two side walls except at its seams. Each old
     id is an alias into d_city with its own area. A copied entity keeps
     its old room and cell in `origin`, so gone:… flags saved before the
     merge still match. */
  /* E.merge (engine.js) builds the room and the aliases; each source is
     cropped to x0..x1 here. Spawns are in d_city coordinates; every old
     id keeps the spawns it declared and its 0..13 area rect. */
  var CITY_SRC = [
    { id: 'd1_street', room: D1, dx: 0, dy: 1, x0: 0, x1: 24, spawn: 'fire',
      spawns: { fire: { x: 1, y: 8, face: 'right' }, stall: { x: 10, y: 7, face: 'up' }, portal: { x: 6, y: 4, face: 'down' },
                from_wex_city_01: { x: 22, y: 4, face: 'down' } },
      spawnMap: { fire: 'fire', stall: 'stall', portal: 'portal', east: 'alley_west' } },
    { id: 'd2_alley', room: D2, dx: 24, dy: 2, x0: 1, x1: 18, spawn: 'alley_west',
      spawns: { alley_west: { x: 25, y: 8, face: 'right' }, garage: { x: 34, y: 5, face: 'up' }, alley_east: { x: 42, y: 7, face: 'left' } },
      spawnMap: { west: 'alley_west', east: 'alley_east', garage: 'garage' } },
    { id: 'd3_square', room: D3, dx: 42, dy: 0, x0: 1, x1: 24, spawn: 'square_west',
      spawns: { square_west: { x: 43, y: 7, face: 'right' }, north: { x: 54, y: 10, face: 'down' } },
      spawnMap: { west: 'square_west', north: 'north' } }
  ];
  var CITY_IDS = ['d1_street', 'd2_alley', 'd3_square'];
  function cityArea(s) {
    var g = s.room.tiles.split('\n'), rows = [], ents: any = [], spawns = {}, x, y, j, row, e, copy, key, ox = s.dx + s.x0;
    for (j = 0; j < g.length; j++) {
      y = j + s.dy; row = '';
      /* the alley's west and east walls: shut, except at the seams (24,8)-(25,8) and (42,7)-(43,7) */
      for (x = s.x0; x <= s.x1; x++)
        row += (x + s.dx === 25 && y !== 8) || (x + s.dx === 42 && y !== 7) ? '#' : g[j].charAt(x);
      rows.push(row);
    }
    for (j = 0; j < s.room.entities.length; j++) {
      e = s.room.entities[j];
      if (e.t === 'cityfloor' || (e.t === 'exit' && CITY_IDS.indexOf(e.to) >= 0)) continue;
      copy = {};
      for (key in e) copy[key] = e[key];
      copy.origin = { room: s.id, x: e.x, y: e.y };
      copy.x = e.x - s.x0;   // merge adds the area offset (dx + x0)
      ents.push(copy);
    }
    for (key in s.spawns) spawns[key] = { x: s.spawns[key].x - ox, y: s.spawns[key].y - s.dy, face: s.spawns[key].face };
    return { id: s.id, x: ox, y: s.dy, tiles: rows.join('\n'), spawns: spawns, spawn: s.spawn, spawnMap: s.spawnMap,
             onEnter: s.room.onEnter, entities: ents, area: { y0: 0, y1: 13 } };
  }

  var CITY: any = E.merge('d_city', CITY_SRC.map(cityArea), { tileset: 'city' });
  CITY.entities = [{ t: 'cityfloor', v: 'd_city', x: 0, y: 0 } as any].concat(CITY.entities)
    .concat([{ t: 'exit', x: 22, y: 3, to: 'wex_city_01', spawn: 'from_city_street', style: 'door' }]);
  /* merge() copies onEnter per area, but solved/onSolved live on d_city
     itself: the alley crate settling is the merged room's win. */
  CITY.onSolved = function (c) {
    var first = !c.flagged('solved:d2_alley');
    c.markSolved('d2_alley');
    if (first && NEU.save) NEU.save.addCoins(20);
    say(c, ['the crate settles onto the pale mark by the garage.',
            'taped under it: a tin of coins. the garage crew pays for whoever puts it back.']);
  };

  function drink(c) {
    if (!c.has('recall')) {
      if (c.flagged('used_recall')) {
        c.say(['the chalk is scuffed where you stood.',
               'it did its job. it does not need you to do it again.'], 'narr');
        return;
      }
      c.say(['a chalk circle on the ground, drawn by someone in a hurry.',
             'it wants a potion. it is quite specific about which.'], 'narr', ['potion']);
      return;
    }
    c.say(['you drink it standing in the circle, which is what the circle wanted.',
           'the square folds up like a map.'], 'narr');
    /* Same sequence as the C menu: drink, ring, iris, bedroom. */
    if (NEU.act4 && NEU.act4.recall) NEU.act4.recall();
  }

  /* ══ E — New Home ════════════════════════════════════════════════
     Three corridors that are almost the same corridor: two moonlit
     windows, two shut doors, three sconces, a runner, a banister over
     the stairwell, a grandfather clock. The details that differ are
     small and wrong, and nobody points at them:
       e1  a crescent moon; the clock says ten past three; an empty frame
       e2  a half moon; the clock runs backwards; a mended vase, a chair
       e3  a full moon; the clock has no hands; the wallpaper has eyes;
           a door you have no key for, with light under it          */
  /* W18: the walk home is shorter and it is not the same room four
     times. e1 is a 20-tile entry hall, e2 a 14-tile squeeze with a door
     into the nook you outgrew, e3 the 24-tile hub (dad's door, and now
     a locked cellar door), e4 a 16-tile last corridor. Two more rooms
     exist behind doors that never open — the larder and the cellar —
     and they say so when you bump them. */
  /* ── WO-RWK-HOME: a house you can read ────────────────────────────
     Palette-drawn only — no new rips, no sheets, no canvas over 4096.
     look-city.js owns the wallpaper; these are the small things you
     stop and touch, plus rain on the glass. */
  function homeRain(P, x, y, w, h, n) {
    var i, xx, yy;
    P.a(0.5);
    for (i = 0; i < 11; i++) {
      xx = x + 2 + ((i * 7 + n * 5) % Math.max(1, w - 4));
      yy = y + ((i * 11 + n * 3) % Math.max(1, h - 7));
      P(xx, yy, 1, 4 + (i % 3), i % 3 ? '#4E628C' : '#7E92BE');
      if (i % 4 === 0) P(xx + 1, yy + 3, 1, 2, '#3A4A6E');
    }
    P.a(1);
  }

  if (NEU.lookCity && NEU.lookCity.props) {
    var HP = NEU.lookCity.props;
    HP.homebooks = { w: 26, h: 40, ax: 13, ay: 38, paint: function (P) {
      P(-12, -38, 24, 40, '#0E0A08');
      P(-11, -37, 22, 38, '#3A2A22');
      P(-11, -29, 22, 2, '#5A4030'); P(-11, -19, 22, 2, '#5A4030'); P(-11, -9, 22, 2, '#5A4030');
      P(-10, -27, 3, 8, '#6A3A3A'); P(-6, -28, 4, 9, '#3A4A5A'); P(-1, -26, 3, 7, '#7A6A3A');
      P(3, -28, 3, 9, '#4A3A5A'); P(7, -27, 3, 8, '#3A5A4A'); P(-10, -17, 5, 7, '#7A4A3A');
      P(-4, -18, 3, 8, '#5A5A6A'); P(0, -17, 4, 7, '#6A4A3A'); P(5, -18, 5, 8, '#3A4A5A');
      P(-10, -7, 4, 6, '#4A5A4A'); P(-5, -8, 3, 7, '#7A4A3A'); P(1, -7, 5, 6, '#5A3A5A');
      P(7, -8, 3, 7, '#6A6A5A'); P(-12, 0, 24, 2, '#0E0A08');
    } };
    HP.homeposter = { w: 20, h: 24, ax: 10, ay: 22, paint: function (P) {
      P(-9, -22, 18, 22, '#0E0A08');
      P(-8, -21, 16, 20, '#2E2A38'); P(-8, -21, 16, 1, '#4E4A58');
      P(-6, -18, 12, 12, '#141A2C'); P(0, -16, 3, 3, '#D8E0F0'); P(1, -15, 1, 1, '#7E8EAE');
      P(-5, -8, 10, 1, '#6E6A62'); P(-4, -6, 8, 1, '#5E5A52'); P(-9, 0, 18, 2, '#1A1A20');
    } };
    HP.homebowl = { w: 16, h: 8, ax: 8, ay: 6, paint: function (P) {
      P(-7, -2, 14, 3, '#3A342C'); P(-6, -5, 12, 4, '#5A5248');
      P(-5, -5, 10, 1, '#8A8274'); P(-2, -6, 5, 1, '#4E6A8A'); P(-8, 0, 16, 1, '#141210');
    } };
    HP.homestack = { w: 18, h: 16, ax: 9, ay: 14, paint: function (P) {
      P(-8, -13, 16, 13, '#0E0A08');
      P(-7, -12, 14, 4, '#4A3A2A'); P(-6, -11, 12, 1, '#7A6448');
      P(-7, -8, 14, 4, '#3A4A5A'); P(-6, -7, 12, 1, '#6A7A8A');
      P(-7, -4, 14, 3, '#5A3A3A'); P(-6, -3, 12, 1, '#8A5A4A'); P(-8, 0, 16, 2, '#12100E');
    } };
  }

  if (NEU.lookCity && NEU.lookCity.rooms) {
    var HR = NEU.lookCity.rooms, HID = ['e1_hall', 'e2_hall', 'e3_hall'];
    for (var h = 0; h < HID.length; h++) {
      (function (id) {
        var base = HR[id];
        if (!base || !base.paint) return;
        var W = base.w * 16, sx = W / 384;
        var win = W > 260 ? [Math.round(64 * sx), Math.round(288 * sx)] : [24];
        HR[id] = { w: base.w, h: base.h, paint: function (P) {
          base.paint(P);
          for (var i = 0; i < win.length; i++) homeRain(P, win[i] + 1, -14, 30, 29, id.charCodeAt(1) + i);
          /* one wrong detail per corridor, beside the thing you can touch */
          if (id === 'e1_hall') {
            P(118, -16, 27, 19, '#20180E'); P(120, -14, 23, 15, '#3A3228');
            P(122, -12, 7, 9, '#C8BCA0'); P(131, -12, 6, 9, '#8A92A8');
          } else if (id === 'e2_hall') {
            P(170, -13, 15, 13, '#2A2A32'); P(171, -12, 13, 11, '#4A4A54'); P(173, -10, 9, 6, '#2E2E38');
          } else {
            P(80, -12, 18, 11, '#2A2A30'); P(82, -10, 14, 7, '#33333A'); P(83, -9, 12, 1, '#4A4A54');
          }
        } };
      })(HID[h]);
    }
  }

  function hallGrid(w, solids) {
    var rows = [], x, y, i, h, r;
    for (y = 0; y < 8; y++) {
      if (y < 2 || y === 7) { h = ''; for (x = 0; x < w; x++) h += '#'; }
      else { h = '#'; for (x = 1; x < w - 1; x++) h += '.'; h += '#'; }
      rows.push(h);
    }
    for (i = 0; i < solids.length; i += 2) {
      var sx = solids[i], sy = solids[i + 1]; r = rows[sy];
      rows[sy] = r.substr(0, sx) + 'o' + r.substr(sx + 1);
    }
    return rows.join('\n');
  }
  var HOME: any = {};
  function corridor(id, w, next, prev, styles, solids, odd, xspawns?) {
    var spawns: any = { south: { x: 1, y: 4, face: 'right' }, north: { x: w - 2, y: 4, face: 'left' } };
    if (id === 'e3_hall') spawns.dad = { x: 12, y: 2, face: 'down' };
    if (xspawns) for (var k in xspawns) spawns[k] = xspawns[k];
    HOME[id] = E.register(id, {
      tileset: 'home',
      tiles: hallGrid(w, solids),
      spawns: spawns,
      entities: [
        { t: 'cityfloor', v: id, x: 0, y: 0 },
        P('moon', Math.round(w * 0.2), 1), P('moon', Math.round(w * 0.8), 1),
        P('sconce', Math.round(w * 0.25), 1), P('sconce', Math.round(w * 0.42), 1),
        P('sconce', Math.round(w * 0.58), 1, { flick: id === 'e3_hall' }),
        { t: 'exit', x: w - 1, y: 4, to: next, spawn: 'south', style: styles[1] },
        { t: 'exit', x: 0, y: 4, to: prev, spawn: 'north', style: styles[0] }
      ].concat(odd),
      onEnter: function (c) {
        if (id === 'e1_hall') homeIn(c);
        if (id === 'e3_hall') c.flag('dad_door', c.has('dad_card') ? 1 : 0);
      }
    });
  }

  corridor('e1_hall', 20, 'e2_hall', 'd3_square', ['door', 'arch'], [2, 2, 17, 2, 10, 2, 4, 3], [
    { t: 'exit', x: 12, y: 1, to: 'e8_larder', spawn: 'door', style: 'door',
      locked: 'home_larder', label: 'larder',
      lines: ['a door with a towel rolled along the bottom.',
              'it is locked from this side. it has opinions about you.',
              'it is waiting for a key nobody in this house ever cut.'] },
    P('none', 7, 1, { lines: ['a picture frame with nothing in it.',
                              'the nail is still in the wall.'] }),
    P('coatstand', 2, 2, { lines: ['a coat on a stand.',
                                   'it is not yours. it is everyone\'s.'] }),
    P('gclock', 17, 2, { n: 1, lines: ['the clock says ten past three.',
                                      'it has said ten past three since you got here.'] }),
    P('homeposter', 5, 1, { lines: ['a poster of a band nobody admits to liking.'] }),
    P('homebooks', 10, 2, { lines: ['shelves of books, filed by colour instead of by author.'] }),
    P('homebowl', 14, 3, { lines: ['a bowl with its name worn off. it is still somebody\'s.'] }),
    P('homestack', 4, 3, { lines: ['parcels addressed to a name that moved out.'] }),
    P('cat', 13, 3, { lines: ['a cat who has decided the hallway is hers.'] }),
    { t: 'sign', x: 3, y: 5, lines: ['a note under the coats, weighted down with somebody\'s keys.',
                                     '"mind the house. it minds you back."'] },
    { t: 'sign', x: 18, y: 5, lines: ['a list by the eastern door.',
                                      '"tins. bread. the light on the landing."'] }
  ]);
  corridor('e2_hall', 14, 'e3_hall', 'e1_hall', ['arch', 'door'], [4, 2, 9, 2, 11, 2, 12, 2, 8, 3], [
    { t: 'exit', x: 7, y: 1, to: 'e7_nook', spawn: 'door', style: 'door' },
    P('vasetable', 9, 2, { lines: function (s) {
      return s && s.flagged('tv_breakable')
        ? ['a vase. it has been swept up and put back together at least once.',
           'there is a new crack in the glaze. you know the feeling.']
        : ['a vase. it has been swept up and put back together at least once.'];
    } }),
    P('chair', 4, 2, { lines: ['a chair, facing the wall.',
                              'you could sit in it. you won\'t.'] }),
    P('gclock', 11, 2, { n: 2, lines: ['the clock runs backwards.',
                                      'it is in a hurry to be earlier.'] }),
    P('homeposter', 2, 1, { lines: ['a poster of a moon. someone signed the back.'] }),
    P('homebooks', 12, 2, { lines: ['one shelf, half empty. the gap has a shape.'] }),
    P('homebowl', 3, 3, { lines: ['two bowls. the second is for when guests come.'] }),
    P('homestack', 8, 3, { lines: ['letters, all to the same wrong address.'] }),
    P('cat', 6, 3, { lines: ['a cat in the one warm patch of floor.'] })
  ], { nook: { x: 7, y: 3, face: 'down' } });
  /* the small television in the hall: unplugged, dead, until the note is read. Then it shows one 0 and goes dark.
     It never touches the page TV, the deck or the quiz: this is a different set. */
  function tvZero(c) {
    var es = c.ents(), self = null, i;
    for (i = 0; i < es.length; i++) if (es[i].v === 'hometv') self = es[i];
    if (c.flagged('tv_zero')) { c.say(['a dark screen. the 0 is still there if you do not look straight at it.'], 'narr'); return; }
    if (!c.flagged('dad_note')) { c.say(['a small television. the plug is not in the wall.'], 'narr'); return; }
    c.flag('tv_zero', 1);
    if (self) self._zeroAt = Date.now();
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small');
    c.say(['the unplugged television hums.', 'for a second there is a picture: a single 0.', 'then it is dark again.'], 'narr');
  }
  corridor('e3_hall', 24, 'e4_corridor', 'e2_hall', ['door', 'curtain'], [12, 6, 21, 2, 16, 2, 9, 3], [
    P('hometv', 5, 1, { run: tvZero }),
    { t: 'exit', x: 12, y: 1, to: 'e5_dad', spawn: 'door', style: 'door', locked: 'dad_door',
      label: 'dad',
      lines: ['a door you do not have a key for.', 'it wants a card.'] },
    { t: 'exit', x: 8, y: 1, to: 'e9_cellar', spawn: 'door', style: 'door',
      locked: 'home_cellar', label: 'cellar',
      lines: ['a door with a towel rolled along the bottom.',
              'it is locked from this side. it has opinions about you.',
              'it is waiting for a key that was never cut for this house.'] },
    P('pot', 12, 6, { lines: ['a plant. it has been here longer than you have.',
                            'it does not seem to mind the wallpaper watching.'] }),
    P('none', 18, 1, { lines: ['a scuff mark at shoulder height.',
                               'something wide was carried through here. recently.'] }),
    P('gclock', 21, 2, { n: 3, lines: ['the clock has no hands.',
      'it does not want to tell you the time. it wants you to know that.'] }),
    P('homeposter', 4, 1, { lines: ['a poster curling at the corners, older than the door.'] }),
    P('homebooks', 16, 2, { lines: ['a tower of books that should have fallen by now.'] }),
    P('homebowl', 5, 3, { lines: ['water with a dust rim. somebody still fills it.'] }),
    P('homestack', 9, 3, { lines: ['a box marked KEEP. kept by nobody.'] }),
    P('cat', 17, 3, { lines: ['a cat that blinks at the door with no key.'] }),
    P('none', 3, 1, { run: function (c) {
      if (c.flagged('home_hollow')) {
        c.say(['behind the panel: a cat in a hat. nobody admits to it.'], 'narr');
        return;
      }
      c.flag('home_hollow', 1);
      c.say(['the wall sounds hollow here. you knock twice.'], 'narr');
    } })
  ]);

  /* The nook you outgrew: a music box that still plays its five notes,
     and a floorboard that was never about what was under it. */
  var boxCtx = null;
  function jingle() {
    if (NEU.settings && NEU.settings.muted) return;
    try {
      var AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      boxCtx = boxCtx || new AC();
      if (boxCtx.state === 'suspended' && boxCtx.resume) boxCtx.resume();
      var notes = [659.25, 783.99, 880, 783.99, 659.25], i;
      for (i = 0; i < notes.length; i++) (function (f, d) {
        var t = boxCtx.currentTime + d, o = boxCtx.createOscillator(), g = boxCtx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.035, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g); g.connect(boxCtx.destination);
        o.start(t); o.stop(t + 0.55);
      })(notes[i], i * 0.16);
    } catch (err) {}
  }
  function windBox(c) {
    if (!NEU.save.flagged('nook_wind')) {
      NEU.save.flag('nook_wind', 1);
      c.say(['a music box. you wound it as a kid.',
             'it plays the same five notes it always played.'], 'narr');
    } else {
      c.say(['the same five notes it always played.',
             'you never did learn the song.'], 'narr');
    }
    jingle();
  }
  function boardPeek(c) {
    if (!NEU.save.flagged('nook_board')) {
      NEU.save.flag('nook_board', 1);
      c.say(['one floorboard is loose.',
             'under it: nothing but dust, and a smell of rain on hot pavement.'], 'narr');
    } else {
      c.say(['the loose board again. still nothing under it.',
             'it was never about what was under it.'], 'narr');
    }
  }

  E.register('e7_nook', {
    tileset: 'home',
    tiles: hallGrid(12, [8, 2]),
    spawns: { door: { x: 6, y: 5, face: 'up' }, default: { x: 6, y: 5, face: 'up' } },
    entities: [
      { t: 'cityfloor', v: 'e7_nook', x: 0, y: 0 },
      P('moon', 6, 1), P('sconce', 3, 1), P('sconce', 9, 1),
      P('musicbox', 8, 2, { run: function (c) { windBox(c); } }),
      P('none', 3, 5, { run: function (c) { boardPeek(c); } }),
      { t: 'exit', x: 6, y: 6, to: 'e2_hall', spawn: 'nook', style: 'door' }
    ],
    onEnter: function (c) {
      if (c.flagged('nook_seen')) return;
      c.flag('nook_seen', 1);
      say(c, ['a room you outgrew.',
              'it kept your things anyway.']);
    }
  });

  /* The two doors that never open. They are real rooms — the engine
     draws them shut, the bump gives them a line — but no flag in the
     game ever satisfies their locks. */
  E.register('e8_larder', {
    tileset: 'home',
    tiles: hallGrid(10, [4, 2]),
    spawns: { door: { x: 5, y: 4, face: 'up' }, default: { x: 5, y: 4, face: 'up' } },
    entities: [
      { t: 'cityfloor', v: 'e8_larder', x: 0, y: 0 },
      /* a signpost-shaped list on the shelf (kind sign ignores run hooks,
         so the flag-setting read uses the npc signpost pattern from rooms-a) */
      { t: 'npc', x: 7, y: 2, colour: '#4A4560', look: 'signpost', solid: true,
        run: function (c) {
          if (c.flagged('larder_read')) { c.say(['"tins. bread. forgive."'], 'narr'); return; }
          c.flag('larder_read', 1);
          c.say(['a list in pencil, taped to the shelf.',
                 '"tins. bread. forgive." the last word is written heavier than the rest.'], 'narr');
        } } as any,
      { t: 'exit', x: 5, y: 6, to: 'e1_hall', spawn: 'north', style: 'door' }
    ]
  });
  E.register('e9_cellar', {
    tileset: 'home',
    tiles: hallGrid(10, [4, 2]),
    spawns: { door: { x: 5, y: 4, face: 'up' }, default: { x: 5, y: 4, face: 'up' } },
    entities: [
      { t: 'cityfloor', v: 'e9_cellar', x: 0, y: 0 },
      /* the house's one puzzle, two pushes: the crate goes back where its dust mark is */
      { t: 'plate', x: 3, y: 2 },
      { t: 'block', x: 3, y: 4, push: true } as any,
      { t: 'exit', x: 5, y: 6, to: 'e3_hall', spawn: 'north', style: 'door' }
    ],
    onEnter: function (c) {
      if (c.flagged('e9_seen') || c.flagged('solved:e9_cellar')) return;
      c.flag('e9_seen', 1);
      say(c, ['a crate stands in the middle of the floor. by the shelf, a clean square in the dust where it used to be.',
              'push it back. ' + (NEU.keys ? NEU.keys.label('r') : 'r') + ' starts over.']);
    },
    onSolved: function (c) {
      c.markSolved('e9_cellar');
      if (NEU.save) NEU.save.addCoins(20);
      say(c, ['the crate settles into its square. something under the shelf rolls out: an old tin of coins.',
              'you remember hiding it. you do not remember ever being here.']);
    }
  });

  function homeIn(c) {
    if (c.flagged('home_seen')) return;
    c.flag('home_seen', 1);
    if (NEU.quest) NEU.quest.mark('a4_home');
    say(c, ['this is your house.',
            'you have never been here before and you know where everything is.']);
  }

  /* ══ E4 — the last corridor ══════════════════════════════════════
     No fight. He tells you one thing and it changes what the FIRST
     page of the site can do, which is the trick the whole act has been
     building to: the world outside the console is also the game.
     The same grey corridor, with no windows and no clock — and gold
     falling through the wall in shafts, onto the one warm carpet. */
  E.register('e4_corridor', {
    tileset: 'home',
    tiles: [
      '################',
      '################',
      '#o............o#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#.............o#',
      '################'
    ].join('\n'),
    spawns: { south: { x: 1, y: 4, face: 'right' } },
    entities: [
      { t: 'cityfloor', v: 'e4_corridor', x: 0, y: 0 },
      { t: 'save', x: 3, y: 6 },
      P('goldlight', 5, 3), P('goldlight', 9, 3), P('goldlight', 13, 3),
      P('pot', 1, 2), P('pot', 14, 2), P('pot', 14, 6),
      P('none', 8, 1, { lines: ['a photograph of this hallway.',
                                'the date on the back is tomorrow.'] }),
      { t: 'npc', x: 13, y: 4, solid: true, colour: '#EDE7DE', look: 'sans', run: function (c) { lastTalk(c); } },
      { t: 'exit', x: 0, y: 4, to: 'e3_hall', spawn: 'north', style: 'curtain' }
    ],
    onEnter: function (c) {
      if (c.flagged('e4_seen')) return;
      c.flag('e4_seen', 1);
      say(c, ['golden light from nowhere in particular.',
              'somebody is standing at the far end, not blocking it.']);
    }
  });

  var LAST = [
    ["so you did all that.", 'sans'],
    ["the witch, the ash, the door, the potion. that's a day.", 'sans'],
    ["listen. the television. the one in the corner of the actual page.", 'sans'],
    ["it's been playing something this whole time and nobody's watching it.", 'sans'],
    ["you've still got that broken key up at the top of the page.", 'sans'],
    ["the hilt was always the sword. put it through the television.", 'sans'],
    ["go on. i'll be here. i'm always here, that's the whole bit.", 'sans']
  ];

  function lastTalk(c) {
    var n = (NEU.save && NEU.save.flag('last_talks')) || 0;
    if (n >= LAST.length) {
      c.say(["go and hit the television.", "with that key. throw it. yes, really."], 'sans');
      return;
    }
    c.say([LAST[n][0]], 'sans');
    if (NEU.save) NEU.save.flag('last_talks', n + 1);
    if (n + 1 >= LAST.length) {
      /* THE flag. From here a thrown key can break the TV on the main
         page — an object two acts old gains a new verb. */
      c.flag('tv_breakable', 1);
      if (NEU.quest) NEU.quest.mark('a4_told');
      c.later(function () {
        if (NEU.engine && NEU.engine.room !== 'e4_corridor') return;
        c.say(['the corridor lets you out. you are back on the page.'], 'narr');
        c.later(function () {
          if (NEU.engine && NEU.engine.room !== 'e4_corridor') return;
          c.leave();
        }, 1800);
      }, 2600);
    }
  }

  /* world C1 spike (dev-only): the city areas, a 12-tile seam corridor and
     the e3_hall floor in one room. Built on first flag set; no omitted-room
     parts (e4..e6) and no roof fade. */
  var spikeDef = null;
  function spikeBuild() {
    if (spikeDef) return spikeDef;
    var areas: any = CITY_SRC.map(cityArea), last, rows, y, seam = [], hall, hr, i, ents = [], e, k, c;
    for (i = 0; i < areas.length; i++) areas[i].id = 'ws_' + areas[i].id;
    last = areas[areas.length - 1];
    rows = last.tiles.split('\n');
    for (y = 9; y <= 11; y++) rows[y] = rows[y].slice(0, -1) + '.';
    last.tiles = rows.join('\n');
    for (y = 0; y < 14; y++) seam.push(y >= 9 && y <= 11 ? '............' : '############');
    hr = HOME.e3_hall;
    for (i = 0; i < hr.entities.length; i++) {
      e = hr.entities[i];
      if (e.t === 'cityfloor' || e.t === 'exit') continue;
      c = {}; for (k in e) c[k] = e[k];
      c.x = e.x - 1; ents.push(c);
    }
    hall = { id: 'ws_e3_hall', x: 79, y: 6, tiles: hr.grid.map(function (r) { return r.slice(1, -1); }).join('\n'),
             spawns: { hall: { x: 0, y: 4, face: 'right' } }, spawn: 'hall', entities: ents };
    areas.push({ id: 'ws_seam', x: 67, y: 0, tiles: seam.join('\n'),
                 spawns: { seam: { x: 6, y: 10, face: 'right' }, porch: { x: 11, y: 10, face: 'right' } }, spawn: 'seam', entities: [] });
    areas.push(hall);
    spikeDef = E.merge('w_spike', areas, { tileset: 'city' });
    if (spikeDef) spikeDef.entities = [{ t: 'cityfloor', v: 'w_spike', x: 0, y: 0 }].concat(spikeDef.entities);
    return spikeDef;
  }
  NEU.worldSpikeBuild = spikeBuild;

  // flag: dev-only, default off.
  // shortcut: reload clears, no teardown on false
  var spikeOn = false;
  if (NEU.engine) Object.defineProperty(NEU.engine, 'worldSpike', {
    enumerable: true, configurable: true,
    get: function () { return spikeOn; },
    set: function (v) {
      v = !!v;
      if (v && typeof NEU.worldSpikeBuild === 'function') NEU.worldSpikeBuild();
      spikeOn = v;
    }
  });

  NEU.act4RoomsD = ['d_city',
                    'e1_hall','e2_hall','e3_hall','e4_corridor',
                    'e7_nook','e8_larder','e9_cellar'];
})();
