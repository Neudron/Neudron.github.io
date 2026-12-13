/* rooms-d.js — the city, rebuilt from scratch.
   ───────────────────────────────────────────────────────────────────
   One continuous district (d_city), eleven areas you WALK between
   through open mouths in the shared walls — the Scal/home pattern:
   nothing is locked, nothing speaks unless pressed, and the walk
   loops back on itself so there is always a second way.

     d1_street   the fire door, the painted portal, the wex door,
                 a save, the bus stop, the cat's bench
     d_dealers   THE DEALERS' HALL — the merchant's own section, him
                 centre at the main stall under the neon moon, two
                 lesser dealers either side with their junk
     d_cafe      the terrace, closed in paint, open in fact
     d_pigeons   a roof court over the east drop; pigeons, one lady
     d_garden    paths, trees, a mushroom in the damp corner
     d_canal     the walk along the water, a fisherman, a bridge
     d2_alley    dumpsters, graffiti, the garage door (photo)
     d3_square   the fountain (no door in it), the chalk circle,
                 the hall clock, YOUR front door in the north wall
     d_lane      the south lane, bins, a tin of coins in the crates
     d_yard      the workshop yard behind the alley
     d_station   the station mouth, a save, a man waiting since spring

   The tile grid is collision and the fallback; look-city.js paints
   the whole district once (facades, road, canal, square) and the
   props stand and sort with you. An 'o' is solid ground under a
   prop: a counter, a basin, a lamp post, a tree.

   Old ids (d1_street, d2_alley, d3_square) are areas of d_city with
   every spawn they had, so old saves and the doors that pointed
   here (fire door, e_home front door, alley garage, wex city, the
   trip portal) land exactly where they always did. The one thing
   that moved on purpose: the front door is in the square's north
   wall now, in a house frontage — it used to open out of the
   fountain basin, which made no sense to anyone.

   The alley crate puzzle is gone. The crate is a crate. Under it,
   where the pale mark was, the garage crew left a tin of coins for
   whoever moves it — no pushing required, the mark is retired. */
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
    src: 'img/act4/tiles/city.png',
    rects: { '#': [0, 0], '|': [16, 0], '.': [32, 0], ',': [48, 0], '=': [64, 0], '_': [80, 0], '+': [96, 0] },
    solid: '#|+o',
    colours: { '#': '#0E1018', '|': '#1A1D28', '.': '#141824',
               ',': '#1E2434', '=': '#232838', '_': '#2A2033', '+': '#3A3245', 'o': '#1A1D28' }
  });
  E.tileset('home', {
    src: 'img/act4/tiles/home.png',
    rects: { '#': [0, 0], '|': [16, 0], '.': [32, 0], ',': [48, 0], '_': [64, 0], '+': [80, 0] },
    solid: '#|+o',
    colours: { '#': '#1A1A1E', '|': '#232329', '.': '#212127',
               ',': '#26262D', '_': '#3A2E28', '+': '#33333A', 'o': '#232329' }
  });

  /* city folk: the generic figure's rows under their own name, so a
     plain dealer whose only job is talking still has a look of his
     own (fixes35 bans the fallback 'figure' for plain npcs). */
  var EL = NEU.engineLook;
  if (EL && EL.props && EL.props.figure && !EL.props.folk) EL.props.folk = EL.props.figure;

  function say(c, l, w?) { c.say(l, w || 'narr'); }
  function P(v, x, y, extra?) {
    var e = { t: 'cityprop', v: v, x: x, y: y };
    for (var k in extra || {}) e[k] = extra[k];
    return e;
  }
  function mush(id) {
    return function (c) { NEU.chop && NEU.chop(c, id); };
  }
  function coins(c, n) { if (NEU.save && NEU.save.addCoins) NEU.save.addCoins(n); }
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

  /* ── the district ─────────────────────────────────────────────────
     One map, eleven areas cropped out of it (the e_home pattern).
     Walls shared between areas are one tile thick here and two
     deep where the paint needs a facade band; every walk-through
     mouth is carved in both, so the district floods as one room —
     proven by tests/fixes10003.mjs (stranded/untouchable). */

  var MW = 88, MH = 48;
  var grid: any = [], gy, gx;
  for (gy = 0; gy < MH; gy++) {
    var grow: any = [];
    for (gx = 0; gx < MW; gx++) grow.push('#');
    grid.push(grow);
  }
  function carve(x, y, w, h, ch?) {
    for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++)
      if (grid[j] && grid[j][i] !== undefined) grid[j][i] = ch || '.';
  }
  function spot(x, y) { carve(x, y, 1, 1, 'o'); }

  /* interiors */
  carve(1, 3, 24, 12); carve(1, 7, 24, 3, ',');          /* street + road    */
  carve(27, 3, 24, 12); carve(36, 9, 5, 6, '_');        /* dealers + carpet */
  carve(53, 3, 16, 12);                                  /* cafe terrace     */
  carve(71, 3, 16, 12);                                  /* pigeon roof      */
  carve(1, 17, 16, 14); carve(1, 22, 16, 2, ','); carve(7, 17, 2, 14, ','); /* garden */
  carve(19, 17, 24, 12);                                 /* canal walk       */
  carve(19, 31, 21, 1, ',');                             /* canal south bank */
  carve(45, 19, 16, 12);                                 /* alley            */
  carve(63, 19, 24, 13);                                 /* square           */
  carve(1, 32, 29, 15);                                  /* south lane       */
  carve(31, 32, 30, 15);                                 /* workshop yard    */
  carve(63, 35, 24, 12);                                 /* station          */
  carve(40, 28, 3, 5);                                   /* bridge           */
  /* walk-through mouths between areas */
  carve(25, 7, 2, 2); carve(51, 7, 2, 2); carve(69, 7, 2, 2);       /* north row  */
  carve(3, 15, 2, 2); carve(36, 15, 2, 2); carve(55, 15, 2, 2);     /* street>garden, dealers>canal, cafe>alley */
  carve(78, 15, 2, 4);                                              /* pigeons>square (through the hall band) */
  carve(17, 22, 2, 2); carve(43, 22, 2, 2); carve(61, 23, 2, 2);    /* mid row    */
  carve(5, 31, 2, 2); carve(50, 31, 2, 2);                          /* garden>lane, alley>yard */
  carve(30, 38, 2, 2); carve(61, 38, 2, 2);                         /* lane>yard, yard>station */
  carve(72, 32, 2, 3);                                              /* square>station steps */
  /* solid ground under standing props */
  carve(35, 4, 7, 1, 'o'); carve(35, 6, 7, 1, 'o');                 /* the merchant's shelves + counter */
  carve(72, 22, 5, 1, 'o'); carve(71, 23, 7, 2, 'o');               /* fountain basin */
  carve(72, 25, 5, 1, 'o'); carve(73, 26, 3, 1, 'o');
  spot(3, 4); spot(15, 4); spot(23, 4); spot(7, 12); spot(19, 4); spot(21, 5);
  spot(16, 12); spot(19, 12); spot(23, 12);
  spot(27, 12); spot(50, 12);
  spot(54, 4); spot(67, 4); spot(68, 12);
  spot(71, 4); spot(85, 5);
  spot(3, 20); spot(14, 20); spot(3, 28); spot(14, 28); spot(15, 21);
  spot(20, 19); spot(41, 20); spot(28, 18); spot(20, 27);
  spot(52, 30);
  spot(65, 21); spot(83, 21); spot(65, 29); spot(83, 29); spot(68, 21); spot(80, 21);
  spot(4, 34); spot(28, 34); spot(10, 45); spot(20, 38);
  spot(55, 36); spot(59, 34);
  spot(64, 36); spot(85, 36);
  /* standing furniture (benches, crates, dumpsters, shelters): solid
     ground under the prop, like the lamps and trees above */
  spot(12, 12); spot(30, 7); spot(31, 7); spot(45, 7); spot(46, 7); spot(33, 12); spot(43, 12);
  spot(56, 10); spot(64, 10); spot(61, 9); spot(80, 12);
  spot(8, 24); spot(6, 27); spot(11, 27); spot(24, 19);
  spot(47, 21); spot(55, 20); spot(59, 21); spot(52, 22); spot(47, 29); spot(58, 29);
  spot(70, 20); spot(78, 20); spot(85, 27);
  spot(6, 44); spot(14, 40); spot(26, 44);
  spot(34, 36); spot(40, 44); spot(57, 44);
  spot(66, 38); spot(80, 38); spot(74, 42);

  var MAPROWS = grid.map(function (r) { return r.join(''); });

  /* ── small kindnesses with coins in them ────────────────────────── */
  function fountainWish(c) {
    if (c.flagged('fountain_wish')) {
      say(c, ['the fountain has your coin. it has the last twelve too.',
              'somewhere down there is a park bench with your name on it.']);
      return;
    }
    c.flag('fountain_wish', 1);
    coins(c, 5);
    say(c, ['you fish out the coin somebody left for luck, and five more with it.',
            'the fountain does not mind. the fountain has never once minded.']);
  }
  function crateJoke(c) {
    if (c.flagged('alley_tin')) {
      say(c, ['the crate sits where it always sat. the pale mark is worn off now.',
              'nobody is pushing anything anywhere. it is nice.']);
      return;
    }
    c.flag('alley_tin', 1);
    coins(c, 5);
    say(c, ['under the crate: a tin of coins, taped, with GARAGE CREW written on it.',
            'the crew pays for a moved crate. the crate has moved conceptually. take it.']);
  }
  function laneCache(c) {
    if (c.flagged('lane_cache')) {
      say(c, ['the crate is empty of everything but crate.']);
      return;
    }
    c.flag('lane_cache', 1);
    coins(c, 8);
    say(c, ['behind the lane crates: a biscuit tin of coins nobody missed.',
            'eight. the lane provides.']);
  }
  function citySecret(c) {
    if (c.flagged('city_secret')) { say(c, ['the city below keeps every window on.']); return; }
    c.flag('city_secret', 1);
    say(c, ['over the rail, the city below has every window on.',
            'one of them is dark. you know the room behind it anyway.']);
  }
  function talker(lines) {
    return function (c) { say(c, lines); };
  }

  /* ── areas ──────────────────────────────────────────────────────────
     Entities and spawns are in DISTRICT coordinates; the merge
     subtracts the area offset, exactly like e_home. */
  var AREAS = [
    { id: 'd1_street', x0: 0, y0: 0, x1: 25, y1: 15, spawn: 'fire',
      spawns: { default: { x: 1, y: 8, face: 'right' }, fire: { x: 1, y: 8, face: 'right' }, portal: { x: 6, y: 3, face: 'down' },
                from_wex_city_01: { x: 22, y: 3, face: 'down' } },
      spawnMap: { fire: 'fire', stall: 'stall', portal: 'portal', east: 'alley_west' },
      ents: [
        { t: 'save', x: 3, y: 12 },
        P('lamp', 3, 4), P('lamp', 15, 4), P('lamp', 23, 4), P('lamp', 7, 12),
        P('shelter', 19, 4),
        P('busstop', 21, 5, { lines: ['BUS STOP.',
                                      'the timetable is a drawing of a bus. someone has coloured it in, carefully.'] }),
        P('bench', 12, 12),
        P('cat', 13, 12, { dy: 7, lines: ['a black cat, asleep on the bench.',
                                          'it is not your cat. it is nobody\'s cat, which it seems to have arranged.'] }),
        P('planter', 16, 12), P('bin', 19, 12), P('hydrant', 23, 12),
        { t: 'sign', x: 5, y: 6, lines: ['DEALERS →  (north-east, through the mouth in the wall)',
                                        'the man on the corner sends his regards. do not ask how.'] },
        { t: 'exit', x: 0, y: 8, to: 'b_world', spawn: 'b7_altar_fire', style: 'portal' },
        /* the painted door: nothing else leads into the trip room from
           the city, so the five mushrooms reach the pot through here.
           Open only while tripping (see rooms-g h3_trip). */
        { t: 'exit', x: 6, y: 2, to: 'h3_trip', spawn: 'in', locked: 'tripping', style: 'portal',
          lines: ['a door painted on the wall. it has no handle while you are sober.'] },
        { t: 'exit', x: 22, y: 2, to: 'wex_city_01', spawn: 'from_city_street', style: 'door' }
      ] },
    { id: 'd_dealers', x0: 26, y0: 0, x1: 51, y1: 15, spawn: 'stall',
      spawns: { stall: { x: 38, y: 7, face: 'up' }, dealers: { x: 38, y: 10, face: 'down' } },
      ents: [
        P('stallback', 38, 4),
        /* HIM. the main dealer, centre of his own hall, between his
           shelves and his counter, neon moon overhead. the counter
           answers for him: you talk to a merchant across it. */
        { t: 'npc', x: 38, y: 5, solid: true, colour: '#E4C46A', look: 'merchant', hint: true, run: function (c) { shop(c); } },
        P('stallfront', 38, 6, { run: function (c) { shop(c); } }),
        P('axe', 40, 6, { lines: ['an axe, on the counter, behind the till.',
                                  'it is not on the board with the prices.'] }),
        P('neonpink', 38, 3),
        P('bulb', 30, 3), P('bulb', 34, 3), P('bulb', 42, 3), P('bulb', 46, 3),
        /* the lesser dealers. real dealers, small stock, big opinions. */
        { t: 'npc', x: 29, y: 7, solid: true, colour: '#7A9A5A', look: 'folk', run: talker([
          'socks. dry ones. mostly paired.',
          'the good ones are on the left. the left is where i keep the good ones. this is the whole business model.']) },
        P('crates', 30, 7), P('barrel', 31, 7),
        { t: 'npc', x: 47, y: 7, solid: true, colour: '#5A8AB8', look: 'folk', run: talker([
          'maps. every street, drawn wrong on purpose.',
          'wrong maps are the honest ones. the right ones lie about being finished.']) },
        P('pallets', 45, 7), P('crates', 46, 7),
        P('lamp', 27, 12), P('lamp', 50, 12),
        P('bench', 33, 12), P('bench', 43, 12),
        { t: 'sign', x: 34, y: 13, lines: ['DEALERS\' HALL. household rules:',
                                          '1. the man in the middle is the dealer. the rest of us are ambience.',
                                          '2. no refunds on atmosphere.'] }
      ] },
    { id: 'd_cafe', x0: 52, y0: 0, x1: 69, y1: 15, spawn: 'cafe',
      spawns: { cafe: { x: 60, y: 10, face: 'down' } },
      ents: [
        { t: 'npc', x: 58, y: 5, solid: true, colour: '#D89A48', look: 'folk', run: talker([
          'cafe\'s shut. been shut since the painting.',
          'i sit here anyway. the pigeons tip better than people. one of them pays in a button, monthly.']) },
        P('bench', 56, 10), P('bench', 64, 10),
        P('planter', 54, 4), P('planter', 67, 4),
        P('crates', 61, 9, { lines: ['a table, technically.',
                                    'two chairs upside-down on it. the cafe is a still life now.'] }),
        P('cat', 65, 10, { dy: 7, awake: true, lines: ['the cafe cat. it has a saucer. the saucer is empty and guarded.'] }),
        P('lamp', 68, 12),
        { t: 'sign', x: 60, y: 13, lines: ['MENU: soup (painted). bread (painted).',
                                          'the owner serves pigeons only. no substitutions.'] }
      ] },
    { id: 'd_pigeons', x0: 70, y0: 0, x1: 87, y1: 15, spawn: 'pigeons',
      spawns: { pigeons: { x: 78, y: 10, face: 'down' } },
      ents: [
        { t: 'npc', x: 76, y: 6, solid: true, colour: '#8A8EA8', look: 'folk', run: talker([
          'mind the ledge. the pigeons have seniority.',
          'that one is the landlord. the other nine are his tenants and owe rent.']) },
        P('bench', 80, 12),
        P('cat', 84, 12, { dy: 7, awake: true, lines: ['the roof cat, watching the landlord pigeon.',
                                                      'the landlord pigeon is watching back. standoff.'] }),
        P('lamp', 71, 4), P('planter', 85, 5),
        { t: 'sign', x: 73, y: 12, lines: ['ROOF COURT. do not chase the pigeons.',
                                          'chasing them moves them six feet. it teaches them nothing and ruins your morning.'] }
      ] },
    { id: 'd_garden', x0: 0, y0: 16, x1: 17, y1: 31, spawn: 'garden',
      spawns: { garden: { x: 8, y: 25, face: 'down' } },
      ents: [
        P('tree', 3, 20), P('tree', 14, 20), P('tree', 3, 28), P('tree', 14, 28),
        P('bench', 8, 24), P('lamp', 15, 21),
        P('planter', 6, 27), P('planter', 11, 27),
        P('cat', 9, 24, { dy: 7, lines: ['a garden cat, asleep where the sun has decided to be.',
                                        'it is the same cat. the cat gets around.'] }),
        { t: 'sign', x: 4, y: 18, lines: ['the sprinklers water the paths. the paths water the sprinklers.',
                                         'everybody is doing their best.'] }
      ] },
    { id: 'd_canal', x0: 18, y0: 16, x1: 43, y1: 31, spawn: 'canal',
      spawns: { canal: { x: 30, y: 24, face: 'down' } },
      ents: [
        P('lamp', 20, 19), P('lamp', 41, 20),
        P('bench', 24, 19), P('bin', 28, 18), P('hydrant', 20, 27),
        { t: 'npc', x: 41, y: 27, solid: true, colour: '#4A6A8A', look: 'folk', run: talker([
          'fishing the canal. caught a boot in 2019. best year of the decade.',
          'the ducks here are union. do not feed them without a permit.']) },
        { t: 'sign', x: 39, y: 28, lines: ['mind the bridge. the gap is load-bearing.'] }
      ] },
    { id: 'd2_alley', x0: 44, y0: 16, x1: 61, y1: 31, spawn: 'alley_west',
      spawns: { alley_west: { x: 45, y: 23, face: 'right' }, alley_east: { x: 60, y: 23, face: 'left' },
                garage: { x: 52, y: 19, face: 'down' } },
      spawnMap: { west: 'alley_west', east: 'alley_east', garage: 'garage' },
      ents: [
        P('dumpster', 47, 21),
        P('cat', 48, 21, { dy: 26, dx: -2, awake: true }),
        P('crates', 55, 20), P('pallets', 59, 21),
        P('crates', 52, 22, { run: crateJoke }),
        P('bags', 47, 29), P('crates', 58, 29), P('barrel', 52, 30),
        P('bulb', 57, 18),
        P('neonglow', 51, 19, { lines: ['someone has written NEU on the wall.',
                                        'someone else has crossed it out and written it again, worse.'] }),
        { t: 'npc', x: 46, y: 26, solid: true, colour: '#C4705F', mush: 'mush3', sheet: 'mushroom', origin: { room: 'd2_alley', x: 2, y: 3 }, run: mush('mush3') },
        { t: 'npc', x: 60, y: 29, solid: true, colour: '#C4705F', mush: 'mush5', sheet: 'mushroom', origin: { room: 'd2_alley', x: 17, y: 8 }, run: mush('mush5') },
        /* (the alley mouths east/west are open walk now, not exits) */
        { t: 'exit', x: 52, y: 18, to: 's0_sand', spawn: 'west', locked: 'photo',
          style: 'door', label: 'garage',
          lines: ['a garage door, shut.', 'it is waiting on a photograph.', 'a photograph in the bedroom desk, at home.'] }
      ] },
    { id: 'd3_square', x0: 62, y0: 16, x1: 87, y1: 33, spawn: 'square_west',
      spawns: { square_west: { x: 63, y: 23, face: 'right' }, north: { x: 66, y: 19, face: 'down' } },
      spawnMap: { west: 'square_west', north: 'north' },
      ents: [
        { t: 'save', x: 64, y: 20 },
        P('lamp', 65, 21), P('lamp', 83, 21), P('lamp', 65, 29), P('lamp', 83, 29),
        P('tree', 68, 21), P('tree', 80, 21),
        P('bench', 70, 20), P('bench', 78, 20),
        P('fountain', 74, 26, { run: fountainWish }),
        P('cat', 72, 27, { dy: 7, lines: ['the square cat, on the fountain\'s south rim.',
                                         'it has seniority over the statue. the statue has accepted this.'] }),
        P('chalk', 74, 29, { run: function (c) { drink(c); } }),
        { t: 'npc', x: 84, y: 30, solid: true, colour: '#C4705F', mush: 'mush4', sheet: 'mushroom', origin: { room: 'd3_square', x: 22, y: 12 }, run: mush('mush4') },
        /* the city's one secret, off the main line by the rail: the bench */
        P('bench', 85, 27, { run: citySecret }),
        /* YOUR front door, in the house frontage in the square's north
           wall. (It used to open out of the fountain basin. It does
           not do that any more; the fountain is for wishing.) */
        { t: 'exit', x: 66, y: 18, to: 'e_home', spawn: 'front', style: 'door' }
      ] },
    { id: 'd_lane', x0: 0, y0: 32, x1: 30, y1: 47, spawn: 'lane',
      spawns: { lane: { x: 12, y: 42, face: 'up' } },
      ents: [
        P('lamp', 4, 34), P('lamp', 28, 34),
        P('bags', 6, 44), P('barrel', 10, 45), P('bin', 20, 38),
        P('bench', 14, 40),
        P('cat', 15, 40, { dy: 7, lines: ['the lane cat. it owns the bench. the bench is a formality.'] }),
        P('crates', 26, 44, { run: laneCache }),
        { t: 'sign', x: 5, y: 33, lines: ['SOUTH LANE. mind the ducks crossing to the canal.'] }
      ] },
    { id: 'd_yard', x0: 31, y0: 32, x1: 61, y1: 47, spawn: 'yard',
      spawns: { yard: { x: 46, y: 40, face: 'up' } },
      ents: [
        P('dumpster', 34, 36),
        P('cat', 35, 36, { dy: 26, dx: -2, awake: true }),
        P('pallets', 40, 44), P('barrel', 55, 36), P('crates', 57, 44),
        P('lamp', 59, 34),
        { t: 'sign', x: 46, y: 33, lines: ['WORKSHOP YARD. the garage crew parks here.',
                                          'do not move the crates. the crates have tenure.'] }
      ] },
    { id: 'd_station', x0: 62, y0: 34, x1: 87, y1: 47, spawn: 'station',
      spawns: { station: { x: 74, y: 43, face: 'up' } },
      ents: [
        { t: 'save', x: 70, y: 44 },
        P('shelter', 66, 38), P('shelter', 80, 38),
        P('bench', 74, 42),
        P('lamp', 64, 36), P('lamp', 85, 36),
        P('cat', 72, 42, { dy: 7, lines: ['the station cat. it has read every timetable. it missed its train in 2011 and has never forgiven transport.'] }),
        { t: 'npc', x: 78, y: 41, solid: true, colour: '#9A8A7A', look: 'folk', run: talker([
          'waiting on the 9:40. it is a metaphor now. i have made peace with it.',
          'the cat keeps my seat warm. we have an arrangement.']) },
        { t: 'sign', x: 74, y: 36, lines: ['STATION. trains to: the square (above), the lane (left), metaphors (platform 2).'] }
      ] }
  ];

  var CITY: any = E.merge('d_city', AREAS.map(function (a: any) {
    var spawns = {}, ents: any = [], k;
    for (k in a.spawns) spawns[k] = { x: a.spawns[k].x - a.x0, y: a.spawns[k].y - a.y0, face: a.spawns[k].face };
    a.ents.forEach(function (e: any) {
      var c: any = {}; for (var j in e) c[j] = e[j];
      c.x -= a.x0; c.y -= a.y0;
      ents.push(c);
    });
    var cut = [];
    for (var y = a.y0; y <= a.y1; y++) cut.push(MAPROWS[y].slice(a.x0, a.x1 + 1));
    return { id: a.id, x: a.x0, y: a.y0, tiles: cut.join('\n'), spawns: spawns,
             spawn: a.spawn, spawnMap: a.spawnMap || {}, entities: ents };
  }), { tileset: 'city' });
  if (CITY) CITY.entities = [{ t: 'cityfloor', v: 'd_city', x: 0, y: 0 } as any].concat(CITY.entities);

  /* world spike (dev-only): the whole district again as ws_* areas
     plus a synthetic seam strip east, so warp tests can cross area
     boundaries in one merged room. Built on first flag set. */
  var spikeDef: any = null;
  function spikeBuild() {
    if (spikeDef) return spikeDef;
    var areas: any = AREAS.map(function (a: any) {
      var spawns = {}, ents: any = [], k;
      for (k in a.spawns) spawns[k] = { x: a.spawns[k].x - a.x0, y: a.spawns[k].y - a.y0, face: a.spawns[k].face };
      a.ents.forEach(function (e: any) {
        var c: any = {}; for (var j in e) c[j] = e[j];
        c.x -= a.x0; c.y -= a.y0;
        ents.push(c);
      });
      var cut = [];
      for (var y = a.y0; y <= a.y1; y++) cut.push(MAPROWS[y].slice(a.x0, a.x1 + 1));
      return { id: 'ws_' + a.id, x: a.x0, y: a.y0, tiles: cut.join('\n'), spawns: spawns,
               spawn: a.spawn, spawnMap: {}, entities: ents };
    });
    var seamRows = [], sy;
    for (sy = 0; sy < MH; sy++) seamRows.push(sy === 0 || sy === MH - 1 ? '############' : '#..........#');
    areas.push({ id: 'ws_seam', x: MW, y: 0, tiles: seamRows.join('\n'),
                 spawns: { seam: { x: 2, y: 24, face: 'right' }, porch: { x: 10, y: 24, face: 'left' } },
                 spawn: 'seam', entities: [] });
    spikeDef = E.merge('w_spike', areas, { tileset: 'city' });
    if (spikeDef) spikeDef.entities = [{ t: 'cityfloor', v: 'd_city', x: 0, y: 0 } as any].concat(spikeDef.entities);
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
  /* shop() above is the merchant's whole behaviour: the glow is the
     tutorial, the axe is not for sale, the junk is real junk, and
     after enough songs the board stays open. He moved halls. He did
     not change. The next function is the chalk circle's, below. */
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

  /* The district is registered as the one merged room. Old ids ride
     as aliases (merge above), so act4RoomsD names the room itself. */
  NEU.act4RoomsD = ['d_city'];
})();
