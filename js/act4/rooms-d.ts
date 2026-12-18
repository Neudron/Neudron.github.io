/* rooms-d.js — the city district (d_city).
   ───────────────────────────────────────────────────────────────────
   One merged room (d_city) built from eleven areas. The areas keep
   their old ids as aliases with every spawn name they had, so old
   saves and the doors that point here (fire door, e_home front door,
   alley garage, wex city, the trip portal) still resolve:

     d1_street   fire door, painted portal (h3_trip), wex door, a save
     d_dealers   the merchant (shop), two lesser dealers
     d_cafe      talker npc
     d_pigeons   talker npc
     d_garden    cat
     d_canal     talker npc
     d2_alley    crate tin (alley_tin), two mushrooms, garage door (photo)
     d3_square   fountain wish, chalk circle (recall), mushroom, the
                 secret bench, the front door to e_home
     d_lane      lane cache (lane_cache)
     d_yard      sign only
     d_station   a save, a talker npc

   LAYOUT: one 80x40 district map (DISTRICT below); each area is a
   rectangle cut from it (AREA_AT: x, y, w, h), so a passage between
   two areas can never be misaligned. The look is look-city.js. */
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
  /* the city, top-down, one char a tile:
       #  building (roof, or its facade where it meets the street)
       .  road   ,  pavement   =  setts   z  zebra   g  grass
       t  roof deck   s  iron stairs   w  canal   b  bridge
       r  rails   _  platform   f  fountain basin                      */
  var DISTRICT = [
    '################################################################################',
    '################################################################################',
    '###ttttttttttt#########==============#######,,,,,,,,,,,,,,,,,,,####gggg,,gg,ggg#',
    '###ttttttttttt#########==============#######,,,,,,,,,,,,,,,,,,,####ggg,,,g,gggg#',
    '#ttttttttttttt#######==================#####,,,,,,,,,,,,,,,,,,,##gggggg,,,ggggg#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,##,gggg,,,ggggg,#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,##ggggg,,,,ggggg#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,##gggggg,,ggggg,#',
    '#tttttttttttttttttt##==================##,,,,,,,,,,,,,,,,,,,,,,##,ggggg,,gggggg#',
    '###ss########################==####################,,###########################',
    '###ss########################==####################,,###########################',
    '###ss########################==####################,,###########################',
    '#,,,,,,,,,,,,,,,,,,##########==##########,,,,,,,,,,,,,,,,,,,,,,##,,,,,,,,,######',
    '#,,,,,,,,,,,,,,,,,,##########==##########,,,,,,,,,,,,,,,,,,,,,,##,,,,,,,,,######',
    '#,,,,,,,,,,,,,,,,,,##########==##########,,==================,,##,,,,,,,,,######',
    '#,,,,,,,,,,,,,,,,,,#####================#,,==================,,##,,,,,,,,,,,,,,#',
    '#........zz.........=====================,,=======fff========,,,,,,,,,,,,,,,,,,#',
    '#........zz.........=====================,,=======fff========,,,,,,,,,,,,,,,,,,#',
    '#........zz.........=====================,,==================,,,,,,,,,,,,,,,,,,#',
    '#........zz.........=====================,,==================,,##,,,,,,,,,,,,,,#',
    '#,,,,,,,,,,,,,,,,,,#======###===========#,,==================,,##,,,,,,,,,,,,,,#',
    '#,,,,,,,,,,,,,,,,,,##############====####,,,,,,,,,,,,,,,,,,,,,,##,,,,,,,,,,,,,,#',
    '#,,,,,,,,,,,,,,,,,,##############====####,,,,,,,,,,,,,,,,,,,,,,##,,,,,,,,,,,,,,#',
    '##############,,###################################,,###########################',
    '##############,,###################################,,###########################',
    '##############,,###################################,,###########################',
    '#,,,,,,,,,,,,,,,,,,######################______________________#################',
    '#,,,,,,,,,,,,,,,,,,######################______________________#################',
    '#wwwwwwwbbbwwwwwwww####,,,,,,,,,,,,,,,,,#______________________#################',
    '#wwwwwwwbbbwwwwwwww####,,,,,,,,,,,,,,,,,#______________________#################',
    '#wwwwwwwbbbwwwwwwww#.................,,,_______________________#################',
    '#wwwwwwwbbbwwwwwwww#.................,,,_______________________#################',
    '#,,,,,,,,,,,,,,,,,,#.................,,,#rrrrrrrrrrrrrrrrrrrrrr#################',
    '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##rrrrrrrrrrrrrrrrrrrrrr#################',
    '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,##rrrrrrrrrrrrrrrrrrrrrr#################',
    '#,,,,,,,,,,,,,,,,,,#############################################################',
    '################################################################################'
  ];
  E.tileset('city', {
    src: 'img/act4/tiles/city.png',
    rects: { '#': [0, 0], '.': [16, 0], ',': [32, 0], '=': [48, 0], 'g': [64, 0], 'w': [80, 0], 'z': [96, 0] },
    solid: '#wrf',
    /* palette fallback: the room reads even before look-city paints */
    colours: { '#': '#19171E', '.': '#1B1A24', ',': '#27262E', '=': '#332C28', 'z': '#6E6A60', 'g': '#1C2E28',
               't': '#24202A', 's': '#2E343D', 'w': '#121623', 'b': '#332C28', 'r': '#17151A', '_': '#35323B', 'f': '#29414F' }
  });
  /* [x, y, w, h] of each area in the district */
  var AREA_AT: any = {
    d_pigeons: [0, 0, 20, 13], d_dealers: [20, 0, 20, 13], d_cafe: [40, 0, 24, 13], d_garden: [64, 0, 16, 13],
    d1_street: [0, 13, 20, 14], d2_alley: [20, 13, 20, 14], d3_square: [40, 13, 24, 14], d_yard: [64, 13, 16, 14],
    d_canal: [0, 27, 20, 13], d_lane: [20, 27, 20, 13], d_station: [40, 27, 24, 13]
  };
  function cut(at) {
    return DISTRICT.slice(at[1], at[1] + at[3]).map(function (r) { return r.substr(at[0], at[2]); }).join('\n');
  }
  var AREAS = [
    { id: 'd1_street', spawn: 'fire',
      spawns: { default: { x: 3, y: 24, face: 'right' }, fire: { x: 3, y: 24, face: 'right' }, portal: { x: 8, y: 16, face: 'down' },
                from_wex_city_01: { x: 15, y: 15, face: 'down' } },
      spawnMap: { fire: 'fire', stall: 'stall', portal: 'portal', east: 'alley_west' },
      ents: [
        { t: 'save', x: 17, y: 16 },
        P('busstop', 8, 23, { lines: ['BUS STOP.',
                                       'the timetable is a drawing of a bus. someone has coloured it in, carefully.'] }),
        P('bench', 12, 17),
        P('cat', 12, 17, { dy: -6, pose: 'sleep', lines: ['a black cat, asleep on the bench.',
                                          'it is not your cat. it is nobody\'s cat, which it seems to have arranged.'] }),
        { t: 'sign', x: 17, y: 23, lines: ['DEALERS →  (north-east, through the mouth in the wall)',
                                        'the man on the corner sends his regards. do not ask how.'] },
        { t: 'exit', x: 2, y: 24, to: 'b_world', spawn: 'b7_altar_fire', style: 'portal' },
        /* the painted door: nothing else leads into the trip room from
           the city, so the five mushrooms reach the pot through here.
           Open only while tripping (see rooms-g h3_trip). */
        { t: 'exit', x: 8, y: 15, to: 'h3_trip', spawn: 'in', locked: 'tripping', style: 'portal',
          lines: ['a door painted on the wall. it has no handle while you are sober.'] },
        { t: 'exit', x: 15, y: 14, to: 'wex_city_01', spawn: 'from_city_street', style: 'door' }
      ] },
    { id: 'd_pigeons', spawn: 'pigeons',
      spawns: { pigeons: { x: 4, y: 10, face: 'down' } },
      ents: [
        { t: 'npc', x: 10, y: 6, solid: true, colour: '#8A8EA8', look: 'folk', run: talker([
          'mind the ledge. the pigeons have seniority.',
          'that one is the landlord. the other nine are his tenants and owe rent.']) },
        P('bench', 6, 8),
        P('cat', 16, 8, { awake: true, lines: ['the roof cat, watching the landlord pigeon.',
                                                       'the landlord pigeon is watching back. standoff.'] }),
        { t: 'sign', x: 6, y: 11, lines: ['ROOF COURT. do not chase the pigeons.',
                                          'chasing them moves them six feet. it teaches them nothing and ruins your morning.'] }
      ] },
    { id: 'd_dealers', spawn: 'stall',
      spawns: { stall: { x: 30, y: 5, face: 'up' }, dealers: { x: 27, y: 6, face: 'down' } },
      ents: [
        /* HIM. the main dealer. the counter answers for him: you talk
           to a merchant across it. */
        { t: 'npc', x: 30, y: 3, solid: true, colour: '#E4C46A', look: 'merchant', hint: true, run: function (c) { shop(c); } },
        P('stallfront', 30, 4, { run: function (c) { shop(c); } }),
        P('axe', 32, 4, { lines: ['an axe, on the counter, behind the till.',
                                   'it is not on the board with the prices.'] }),
        /* the lesser dealers. real dealers, small stock, big opinions. */
        { t: 'npc', x: 24, y: 6, solid: true, colour: '#7A9A5A', look: 'folk', run: talker([
          'socks. dry ones. mostly paired.',
          'the good ones are on the left. the left is where i keep the good ones. this is the whole business model.']) },
        { t: 'npc', x: 35, y: 6, solid: true, colour: '#5A8AB8', look: 'folk', run: talker([
          'maps. every street, drawn wrong on purpose.',
          'wrong maps are the honest ones. the right ones lie about being finished.']) },
        P('bench', 25, 10), P('bench', 36, 9),
        { t: 'sign', x: 31, y: 11, lines: ['DEALERS\' HALL. household rules:',
                                          '1. the man in the middle is the dealer. the rest of us are ambience.',
                                          '2. no refunds on atmosphere.'] }
      ] },
    { id: 'd_cafe', spawn: 'cafe',
      spawns: { cafe: { x: 51, y: 10, face: 'down' } },
      ents: [
        { t: 'npc', x: 47, y: 3, solid: true, colour: '#D89A48', look: 'folk', run: talker([
          'cafe\'s shut. been shut since the painting.',
          'i sit here anyway. the pigeons tip better than people. one of them pays in a button, monthly.']) },
        P('bench', 44, 10), P('bench', 60, 10),
        P('upsidetable', 57, 4, { lines: ['a table, technically.',
                                          'two chairs upside-down on it. the cafe is a still life now.'] }),
        P('cat', 42, 8, { awake: true, saucer: true, lines: ['the cafe cat. it has a saucer. the saucer is empty and guarded.'] }),
        { t: 'sign', x: 49, y: 3, lines: ['MENU: soup (painted). bread (painted).',
                                          'the owner serves pigeons only. no substitutions.'] }
      ] },
    { id: 'd_garden', spawn: 'garden',
      spawns: { garden: { x: 66, y: 7, face: 'down' } },
      ents: [
        P('bench', 68, 5),
        P('cat', 74, 10, { pose: 'sleep', lines: ['a garden cat, asleep where the sun has decided to be.',
                                          'it is the same cat. the cat gets around.'] }),
        { t: 'sign', x: 73, y: 5, lines: ['the sprinklers water the paths. the paths water the sprinklers.',
                                          'everybody is doing their best.'] }
      ] },
    { id: 'd_canal', spawn: 'canal',
      spawns: { canal: { x: 14, y: 29, face: 'down' } },
      ents: [
        P('bench', 4, 29),
        { t: 'npc', x: 13, y: 30, solid: true, colour: '#4A6A8A', look: 'folk', run: talker([
          'fishing the canal. caught a boot in 2019. best year of the decade.',
          'the ducks here are union. do not feed them without a permit.']) },
        { t: 'sign', x: 11, y: 29, lines: ['mind the bridge. the gap is load-bearing.'] }
      ] },
    { id: 'd2_alley', spawn: 'alley_west',
      spawns: { alley_west: { x: 21, y: 20, face: 'right' }, alley_east: { x: 38, y: 21, face: 'left' },
                garage: { x: 25, y: 18, face: 'down' } },
      spawnMap: { west: 'alley_west', east: 'alley_east', garage: 'garage' },
      ents: [
        P('crates', 34, 24, { run: crateJoke }),
        P('neonglow', 28, 18, { lines: ['someone has written NEU on the wall.',
                                        'someone else has crossed it out and written it again, worse.'] }),
        { t: 'npc', x: 23, y: 22, solid: true, colour: '#C4705F', mush: 'mush3', sheet: 'mushroom', origin: { room: 'd2_alley', x: 2, y: 3 }, run: mush('mush3') },
        { t: 'npc', x: 38, y: 19, solid: true, colour: '#C4705F', mush: 'mush5', sheet: 'mushroom', origin: { room: 'd2_alley', x: 17, y: 8 }, run: mush('mush5') },
        { t: 'exit', x: 25, y: 17, to: 's0_sand', spawn: 'west', locked: 'photo',
          style: 'door', label: 'garage',
          lines: ['a garage door, shut.', 'it is waiting on a photograph.', 'a photograph in the bedroom desk, at home.'] }
      ] },
    { id: 'd3_square', spawn: 'square_west',
      spawns: { square_west: { x: 41, y: 20, face: 'right' }, north: { x: 45, y: 15, face: 'down' } },
      spawnMap: { west: 'square_west', north: 'north' },
      ents: [
        { t: 'save', x: 62, y: 24 },
        P('bench', 44, 24), P('bench', 48, 24),
        P('fountain', 51, 20, { run: fountainWish }),
        P('cat', 52, 21, { dy: -7, lines: ['the square cat, on the fountain\'s south rim.',
                                          'it has seniority over the statue. the statue has accepted this.'] }),
        P('chalk', 57, 22, { run: function (c) { drink(c); } }),
        { t: 'npc', x: 61, y: 23, solid: true, colour: '#C4705F', mush: 'mush4', sheet: 'mushroom', origin: { room: 'd3_square', x: 22, y: 12 }, run: mush('mush4') },
        /* the city's one secret (city_secret): a bench with a run */
        P('bench', 55, 17, { run: citySecret }),
        /* YOUR front door (to e_home). */
        { t: 'exit', x: 45, y: 14, to: 'e_home', spawn: 'front', style: 'door' }
      ] },
    { id: 'd_lane', spawn: 'lane',
      spawns: { lane: { x: 25, y: 34, face: 'up' } },
      ents: [
        P('bench', 30, 31),
        P('cat', 30, 31, { dy: -6, pose: 'sleep', lines: ['the lane cat. it owns the bench. the bench is a formality.'] }),
        P('crates', 24, 36, { run: laneCache }),
        { t: 'sign', x: 34, y: 36, lines: ['SOUTH LANE. mind the ducks crossing to the canal.'] }
      ] },
    { id: 'd_yard', spawn: 'yard',
      spawns: { yard: { x: 66, y: 20, face: 'up' } },
      ents: [
        { t: 'sign', x: 66, y: 16, lines: ['WORKSHOP YARD. the garage crew parks here.',
                                          'do not move the crates. the crates have tenure.'] }
      ] },
    { id: 'd_station', spawn: 'station',
      spawns: { station: { x: 51, y: 30, face: 'up' } },
      ents: [
        { t: 'save', x: 42, y: 30 },
        P('bench', 47, 29),
        P('cat', 49, 30, { lines: ['the station cat. it has read every timetable. it missed its train in 2011 and has never forgiven transport.'] }),
        { t: 'npc', x: 56, y: 32, solid: true, colour: '#9A8A7A', look: 'folk', run: talker([
          'waiting on the 9:40. it is a metaphor now. i have made peace with it.',
          'the cat keeps my seat warm. we have an arrangement.']) },
        { t: 'sign', x: 54, y: 29, lines: ['STATION. trains to: the square (above), the lane (left), metaphors (platform 2).'] }
      ] }
  ];

  /* set dressing: no logic, district coordinates like AREAS */
  var SOLID = { solid: true };
  var DECOR: any = {
    d1_street: [P('shelter', 5, 24, SOLID), P('lamp', 4, 18, SOLID), P('lamp', 14, 18, SOLID), P('lamp', 13, 23, SOLID),
                P('hydrant', 11, 24), P('planter', 1, 16, SOLID), P('postbox', 2, 16, SOLID), P('bin', 18, 18),
                P('bollard', 8, 18), P('bollard', 11, 18), P('bollard', 11, 23),
                P('steamgrate', 6, 18), P('newspaper', 10, 17), P('newspaper', 7, 24)],
    d_dealers: [P('stallback', 30, 2, SOLID), P('none', 29, 4, SOLID), P('none', 31, 4, SOLID),
                P('sockmat', 24, 7), P('mapbooth', 35, 7),
                P('bulb', 27, 9), P('bulb', 33, 9),
                P('crates', 23, 5, SOLID), P('crates', 37, 5, SOLID), P('bags', 36, 4), P('barrel', 37, 10, SOLID),
                P('lamp', 22, 10, SOLID), P('steamgrate', 22, 7), P('newspaper', 27, 10)],
    d_cafe: [P('parasol', 47, 7, { solid: true, k: 0 }), P('parasol', 53, 7, { solid: true, k: 1 }), P('parasol', 58, 9, { solid: true, k: 2 }),
             P('neonpink', 55, 2), P('lamp', 62, 4, SOLID), P('planter', 41, 10, SOLID), P('planter', 61, 10, SOLID),
             P('chalkboard', 45, 3, SOLID), P('bulb', 49, 5), P('bulb', 54, 5), P('flowers', 43, 10)],
    d_pigeons: [P('chimney', 2, 5, SOLID), P('chimney', 12, 3, SOLID), P('tank', 17, 6, SOLID), P('pigeons', 9, 4),
                P('pigeons', 13, 9, { n: 2 }), P('bulb', 8, 7), P('clothesline', 11, 10), P('pallets', 3, 9), P('crates', 16, 10, SOLID)],
    d_garden: [P('tree', 68, 3, SOLID), P('tree', 77, 4, SOLID), P('tree', 67, 10, SOLID), P('tree', 77, 10, SOLID),
               P('birdbath', 75, 3), P('flowers', 69, 9), P('flowers', 70, 10), P('flowers', 75, 4), P('flowers', 66, 9),
               P('sprinkler', 69, 4), P('sprinkler', 76, 9), P('lamp', 73, 9, SOLID)],
    d2_alley: [P('dumpster', 36, 19, SOLID), P('bin', 21, 23, SOLID), P('pallets', 22, 19), P('lamp', 32, 18, SOLID),
               P('garagegear', 24, 18), P('bags', 35, 25), P('steamgrate', 29, 20), P('newspaper', 33, 22)],
    d3_square: [P('lamp', 42, 16, SOLID), P('lamp', 61, 16, SOLID), P('lamp', 60, 24, SOLID), P('pigeons', 48, 22),
                P('postbox', 43, 15, SOLID), P('planter', 59, 16, SOLID), P('flowers', 43, 24), P('newspaper', 49, 24)],
    d_yard: [P('workbench', 75, 18, SOLID), P('crates', 77, 19, SOLID), P('barrel', 76, 22, SOLID), P('barrel', 77, 22, SOLID),
             P('pallets', 70, 23), P('dumpster', 66, 24, SOLID), P('bulb', 70, 16), P('lamp', 68, 18, SOLID),
             P('bikerack', 68, 16, SOLID), P('steamgrate', 72, 20)],
    d_canal: [P('lamp', 6, 30, SOLID), P('lamp', 16, 30, SOLID), P('duck', 4, 32, { swim: true }), P('duck', 15, 33, { swim: true }),
              P('fishgear', 12, 30), P('rowboat', 2, 31),
              P('bollard', 7, 30), P('bollard', 11, 30), P('lamp', 5, 36, SOLID), P('tree', 16, 37, SOLID),
              P('planter', 2, 37, SOLID), P('planter', 18, 29, SOLID), P('steamgrate', 9, 29), P('flowers', 14, 37)],
    d_lane: [P('duck', 21, 36), P('duck', 22, 37), P('lamp', 27, 31, SOLID), P('lamp', 36, 31, SOLID), P('bin', 37, 36, SOLID),
             P('planter', 32, 37, SOLID), P('steamgrate', 28, 34), P('bags', 38, 31)],
    d_station: [P('board', 45, 29, SOLID), P('suitcase', 46, 29), P('lamp', 44, 33, SOLID), P('lamp', 60, 33, SOLID), P('bin', 61, 30, SOLID),
                P('pigeons', 58, 30, { n: 2 }), P('bikerack', 59, 29, SOLID), P('newspaper', 48, 29), P('steamgrate', 52, 33)]
  };

  var CITY: any = E.merge('d_city', AREAS.map(function (a: any) {
    var spawns = {}, ents: any = [], k, at = AREA_AT[a.id];
    for (k in a.spawns) spawns[k] = { x: a.spawns[k].x - at[0], y: a.spawns[k].y - at[1], face: a.spawns[k].face };
    a.ents.concat(DECOR[a.id] || []).forEach(function (e: any) {
      var c: any = {}; for (var j in e) c[j] = e[j];
      c.x -= at[0]; c.y -= at[1];
      ents.push(c);
    });
    return { id: a.id, x: at[0], y: at[1], tiles: cut(at), spawns: spawns,
             spawn: a.spawn, spawnMap: a.spawnMap || {}, entities: ents };
  }), { tileset: 'city', extra: {
    shade: function () { return NEU.settings && NEU.settings.brighterDark ? 0.2 : 0.42; }
  } });
  /* the painted district under everything, the night and rain over it */
  if (CITY) CITY.entities = [{ t: 'cityfloor', x: 0, y: 0 }, { t: 'cityfx', x: 0, y: DISTRICT.length - 1, roomSpan: true }].concat(CITY.entities);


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
