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
       house. the hall's front door (e_home) asks for it by name. You step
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
      /* the way back in: the house's front door, one step north of where it lets you out */
      { t: 'exit', x: 12, y: 9, to: 'e_home', spawn: 'front', style: 'door' },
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

  /* world C1 spike (dev-only): city areas, a seam corridor, and the
     e_home hall crop in one room. Built on first flag set. */
  var spikeDef: any = null;
  function spikeBuild() {
    if (spikeDef) return spikeDef;
    var areas: any = CITY_SRC.map(cityArea), last, rows, y, seam = [], hall, i;
    for (i = 0; i < areas.length; i++) areas[i].id = 'ws_' + areas[i].id;
    last = areas[areas.length - 1];
    rows = last.tiles.split('\n');
    for (y = 9; y <= 11; y++) rows[y] = rows[y].slice(0, -1) + '.';
    last.tiles = rows.join('\n');
    for (y = 0; y < 14; y++) seam.push(y >= 9 && y <= 11 ? '............' : '############');
    var map = NEU.homeMap || [], wall = '######################', hrows = [wall, wall];
    for (y = 9; y <= 11; y++) hrows.push((map[y] || '').slice(1, 23));
    while (hrows.length < 8) hrows.push(wall);
    hall = { id: 'ws_home_hall', x: 79, y: 6, tiles: hrows.join('\n'),
             spawns: { hall: { x: 0, y: 4, face: 'right' } }, spawn: 'hall', entities: [] };
    areas.push({ id: 'ws_seam', x: 67, y: 0, tiles: seam.join('\n'),
                 spawns: { seam: { x: 6, y: 10, face: 'right' }, porch: { x: 11, y: 10, face: 'right' } }, spawn: 'seam', entities: [] });
    areas.push(hall);
    spikeDef = E.merge('w_spike', areas, { tileset: 'city' });
    if (spikeDef) spikeDef.entities = [{ t: 'cityfloor', v: 'w_spike', x: 0, y: 0 } as any].concat(spikeDef.entities);
    return spikeDef;
  }
  NEU.worldSpikeBuild = spikeBuild;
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

  /* HOME: removed for the from-scratch rebuild. */
  NEU.act4RoomsD = ['d_city'];
})();
