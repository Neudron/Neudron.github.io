/* rooms-e.js — home. One house, one room (e_home), walked through.
   ───────────────────────────────────────────────────────────────────
   Five areas share one map and one camera, so going from your room to
   the den is a walk, never a cut:

     e_bed    your room. Act IV starts here, the recall potion and the
              soup both put you back by the bed, the console on the desk
              is the way out of the engine.
     e_hall   the long hall. The front door is the only door in the house
              that goes anywhere else (d3_square). Dad's two doors open
              in place: the study with his card, the workshop bolt from
              its own side.
     e_den    the den and the kitchen, one space. sans on the sofa in
              front of the television, which is the one on the page.
     e_study  dad's study, dark and quiet (its own zone: no music, a clock).
     e_shop   dad's workshop. Floor 0 of the lift opens into it.

   Before you have come home (a4_home) the house does not exist yet: the
   camera frames your room alone, the rest of the map is not painted, and
   your door opens on the woods. look-home.js paints all of it.

   The house's one puzzle is the hall: two big books wedged in the den
   doorway. Push both clear of the door to get into the den. Its one
   secret is the loose board in your room, paid off on the sofa, on the
   fridge and in the study. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;

  /* W4: the lab district's entry socket. Generated output is verbatim;
     this hook runs before gen-wex-lab.js is loaded (see index.html). */
  var wexRegE = E.register;
  E.register = function (id, def) {
    if (id === 'wex_lab_01') {
      def.spawns.from_home_study = { x: 7, y: 1, face: 'down' };
      def.entities.push({ t: 'exit', x: 7, y: 0, to: 'e_home', spawn: 'from_wex_lab_01', style: 'frame' });
    }
    return wexRegE(id, def);
  };

  /* The house exists once you have come home: the recall potion sets
     home_open; a save from before that flag has the quest step instead. */
  var OPEN = 'home_open|quest:a4_home';
  function isOpen(c) { return c.flagged('home_open') || !!(NEU.quest && NEU.quest.has && NEU.quest.has('a4_home')); }
  function say(c, l, w?) { c.say(l, w || 'narr'); }
  function key(k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; }
  /* lines, then fn once the box has closed (the note, a leave) */
  function then(c, lines, who, fn) {
    c.say(lines, who || 'narr');
    if (NEU.talkWatch) NEU.talkWatch(function (i) { if (i < 0) { NEU.talkUnwatch(); fn(); } });
    else fn();
  }
  function inside(c, y) { return c.playerAt().y < (y + 0.5) * 16; }
  function sansHere(c) { return isOpen(c) && !c.flagged('tv_breakable') && !(NEU.quest && NEU.quest.has && NEU.quest.has('a4_told')); }

  /* ── the map ─────────────────────────────────────────────────────
     # wall   + furniture (solid)   . _ floor (look-home picks the
     material by area; no ',' — the dark study would light it as a path). Doorways are the gaps in the double walls. */
  var MAP = [
    '####################################',  // 0
    '####################################',  // 1  north walls
    '#+++..++.+#++__+++___+#......++++.+#',  // 2  bed, lamp, desk, wardrobe | shelf, desk, cabinet | bench, shelves
    '#++......+#___________#...........+#',  // 3
    '#.........#___________#............#',  // 4
    '#.........#___________#............#',  // 5
    '#.........#___________#+...........#',  // 6
    '#####.##########.###########.#######',  // 7  your door, the study, the workshop
    '#####.##########.###########.#######',  // 8
    '#+____________________+____________#',  // 9  the hall
    '#__________________________________#',  // 10
    '#__________________________________#',  // 11
    '############.#######################',  // 12 the den's doorway
    '############.#######################',  // 13
    '#++___++__+_________+#+++++++++..++#',  // 14 bookcase, tv, lamp, plant | counters, fridge
    '#____________________#.............#',  // 15
    '#____________________..............#',  // 16
    '#____++++____________......++......#',  // 17 sofa | table
    '#____________________..............#',  // 18
    '#____________________#.............#',  // 19
    '#____________________#.............#',  // 20
    '####################################'   // 21
  ];
  NEU.homeMap = MAP;
  function cut(x0, y0, x1, y1) {
    var out = [];
    for (var y = y0; y <= y1; y++) out.push(MAP[y].slice(x0, x1 + 1));
    return out.join('\n');
  }

  /* ── entities, in house coordinates ──────────────────────────────── */
  var P = function (v, x, y, o?) { var e: any = { t: 'homeprop', v: v, x: x, y: y }; for (var k in o || {}) e[k] = o[k]; return e; };

  var WAKE_YAP = [
    "you're awake.",
    "go power the console off at the desk. then look at that crack.",
    "you've been out about four hours. toby sat with you.",
    "you fought a witch. you took her ashes. you went through a door made of fire.",
    "you bought a potion off a man who doesn't own a shop.",
    "you went home. you broke a television. you did a quiz.",
    "then you punched a vending machine and ate something you found in it.",
    "the soup was your idea. i want that on the record.",
    "you tripped on the way in. twice."
  ];
  /* P2-1: the wake recap reads her fate off the per-kill flags. */
  function wakeYap() {
    var lines = WAKE_YAP.slice();
    if (NEU.save && NEU.save.flagged('scal_spared') && !NEU.save.flagged('scal_dead'))
      lines[3] = "you fought a witch. you let her live. you went through a door made of fire.";
    return lines;
  }

  var BED = [
    /* sans, sitting on the end of your bed, until you have been home */
    { t: 'npc', x: 2, y: 3, look: 'sans', who: 'sans', solid: true, unless: OPEN,
      lines: ["the console's on the desk if you want out. power it off, your save stays.",
              "the door's been weird all night.",
              'it goes to a forest. i checked. i shut it again.'] },
    { t: 'consolepc', x: 7, y: 2, run: function (c) {
      var must = c.flagged('must_leave');
      if (NEU.save) { NEU.save.flag('must_leave', 0); NEU.save.flag('bed_free', 1); }
      c.leave();
      if (must && NEU.act4 && NEU.act4.settle) NEU.act4.settle();
    } },
    /* your door: the woods until you come home; after that, walking through stays seamless */
    { t: 'exit', x: 5, y: 7, to: 'a1_clearing', spawn: 'default', style: 'door', locked: 'bed_free',
      lines: ['your bedroom door is shut.', 'power the console off at the desk in this room.'],
      alt: { to: 'e_hall', spawn: 'front', when: OPEN } },
    P('door', 5, 7, { solid: true, when: 'must_leave', lines: [
      'the door is shut and it is going to stay shut.',
      'the console on the desk is still on. power it off.',
      'there is a crack you need to go and look at first.'] }),
    P('none', 1, 3, { seat: true, lines: function () {
      return isOpenNow() ? ['your bed. you could sleep for a week.', 'not yet.']
                         : ['your bed. still warm.', 'you were not asleep. you were waiting for something.'];
    } }),
    P('none', 4, 1, { lines: ['the street, asleep. one window across the road is lit.',
                              'somebody in it is also not asleep.'] }),
    P('none', 9, 2, { lines: ['a jacket that has not fitted for two years.', 'you are keeping it anyway.'] }),
    P('lamp', 3, 2, { glow: 'bedside' }),
    /* the secret: a board that only answers once it has creaked under you */
    { t: 'trigger', x: 8, y: 6, run: function (c) {
      if (c.flagged('board_creak')) return;
      c.flag('board_creak', 1);
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
      if (NEU.juice) NEU.juice.hit('small');   /* juice twin: the creak must be visible, not only audible */
    } },
    P('board', 8, 6, { ask: 'board_creak', run: function (c) {
      if (c.flagged('home_tin')) { say(c, ['the tin is back under the board, where it lives.']); return; }
      c.flag('home_tin', 1);
      if (NEU.juice) NEU.juice.hit('small');
      say(c, ['the board lifts. under it, a biscuit tin.',
              'drawings, yours, mostly. a dog. a castle with a door drawn on every wall.',
              'and one of a television, drawn bigger than the house, with three people in front of it.']);
    } })
  ];

  var HALL = [
    { t: 'exit', x: 0, y: 10, to: 'd3_square', spawn: 'north', style: 'door' },
    { t: 'save', x: 2, y: 11 },
    P('none', 1, 9, { lines: function () {
      return ['his coat. the pockets are full of receipts.', 'he kept every receipt.'];
    } }),
    P('none', 8, 8, { lines: ['photographs. in every one somebody is holding up a fish, or a certificate, or you.'] }),
    P('none', 22, 9, { lines: ['a bowl for keys, with no keys in it.', 'a phone that has not rung since.'] }),
    /* the study: his card opens it, in place */
    P('door', 16, 7, { solid: true, slot: true, unless: 'study_open', run: function (c) {
      if (!c.flagged('dad_door')) {
        say(c, ['locked. a card opens it: there is a slot by the handle, about the size of a card.', "dad's study. locked since he left."]);
        if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
        return;
      }
      openDoor(c, this, 'study_open');
      say(c, ['push the card into the slot.','the card goes in like it has done it before. the latch lifts.']);
    } }),
    /* the workshop: bolted from inside, opened from inside */
    P('door', 28, 7, { solid: true, bolt: true, unless: 'shop_open', run: function (c) {
      if (inside(c, 7)) {
        openDoor(c, this, 'shop_open');
        say(c, ['slide the bolt back to open the way.', 'the hall is right there. it always was.']);
        return;
      }
      say(c, ['the workshop is bolted from the inside.', 'there is nobody inside to have done that.']);
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    } }),
    /* two big books wedged in the den doorway (12,11) and (12,12):
       push both clear of the doorway column to walk through */
    { t: 'block', x: 12, y: 11, push: true, skin: 'book', tone: 1 },
    { t: 'block', x: 12, y: 12, push: true, skin: 'book', tone: 2 },
    { t: 'npc', x: 10, y: 10, look: 'signpost', run: function (c) {
      if (c.flagged('home_book_sign')) {
        say(c, ['push the books clear of the doorway.', key('u') + ' takes one push back.', key('r') + ' puts a book back.']);
        return;
      }
      c.flag('home_book_sign', 1);
      say(c, ['two big books block the den doorway.',
              'walk into a book and press ' + key('z') + ' to push it.',
              'push both clear of the doorway so you can walk through.',
              'press ' + key('r') + ' to put a book back, if it wedges worse.']);
    } },
    P('lamp', 6, 10, { glow: 'ceiling' }), P('lamp', 19, 10, { glow: 'ceiling' }), P('lamp', 31, 10, { glow: 'ceiling' })
  ];

  var DEN = [
    P('tv', 6, 14, { dx: 8, run: function (c) { tv(c, this); } }),
    P('sofa', 6, 17, { dx: 8, run: function (c) { sofa(c); } }),
    P('lamp', 10, 14, { glow: 'floor' }),
    P('none', 1, 14, { lines: ['his books, and yours shelved in between them by height.'] }),
    P('fridge', 33, 14, { run: function (c) { fridge(c); } }),
    P('table', 27, 17, { dx: 8, lines: ['two chairs pulled out. one pushed in.'] }),
    P('lamp', 28, 16, { glow: 'kitchen' }),
    { t: 'pickup', x: 26, y: 14, item: 'fish', colour: '#E8A040',
      lines: ['a fish, on the counter. cold. still here, somehow.', '* You got the FISH.'] },
    P('cat', 31, 16, { unless: 'cat_following', run: function (c) {
      var e: any = this;
      if (c.flagged('cat_following')) { say(c, ['the cat looks at you like you owe it money.', 'it is keeping up. that is its whole job now.']); return; }
      if (!c.has('fish')) {
        say(c, ['a cat is sitting on the kitchen floor.',
                'give it a fish and it will follow you.',
                'it keeps looking at the counter. there is a fish up there.']);
        return;
      }
      c.flag('cat_following', 1);
      if (NEU.save) NEU.save.take('fish');
      e.dead = true;
      if (NEU.engine && NEU.engine.catSummon) NEU.engine.catSummon((e.x + 0.5) * 16, (e.y + 1) * 16);
      say(c, ['hold out the fish.', 'the cat takes it. the cat is following you now.', 'it has decided.']);
    } })
  ];

  var STUDY = [
    P('desklamp', 15, 2, {}),   /* light only: the note next to it must win the interact */
    P('note', 16, 2, { run: function (c) {
      var first = !c.flagged('dad_note');
      then(c, first ? ['a note on the desk, in his handwriting, folded once.', 'your name is on the outside.']
                    : ['his note. you can read it again.'], 'narr',
           function () { if (NEU.note && NEU.note.open) NEU.note.open(); });
    } }),
    P('seam', 17, 2, { ask: 'dad_note', run: function () { if (NEU.photo && NEU.photo.take) NEU.photo.take(); } }),
    P('clock', 13, 1, { lines: ['a clock. it ticks louder in here than clocks are supposed to.'] }),
    P('frame', 19, 1, { lines: function () {
      var l = ['a frame with no picture in it.'];
      if (NEU.save && NEU.save.flagged('home_tin')) l.push('it is the size of the drawing in your tin. he meant to frame it.');
      return l;
    } }),
    { t: 'exit', x: 12, y: 6, to: 'wex_lab_01', spawn: 'from_home_study', locked: 'draedon_won', style: 'hatch',
      lines: ['a hatch in the floor. it is bolted.', 'from below.'] }
  ];

  var SHOP = [
    P('lift', 25, 1, { run: function (c) {
      then(c, ['the lift. it goes back down.'], 'narr', function () {
        c.leave();
        if (NEU.elevator && NEU.elevator.open) NEU.elevator.open();
      });
    } }),
    P('none', 30, 2, { lines: ['on the bench, a clockwork dog, half finished. it has the right ears.',
                               'a key sticks out of its side. it does not turn yet.'] }),
    { t: 'exit', x: 35, y: 5, to: 'wex_savanna_01', spawn: 'default', locked: 'photo', style: 'door',
      lines: ['this door is locked. bring a photograph.', 'a photograph is in the bedroom desk, at home.', 'a back door. it does not open onto the street. the lock wants something you would recognise. a picture, maybe.'] },
    P('lamp', 28, 4, { glow: 'bulb' })
  ];

  function isOpenNow() {
    return !!(NEU.save && NEU.save.flagged('home_open')) || !!(NEU.quest && NEU.quest.has && NEU.quest.has('a4_home'));
  }
  /* a door that opens stays open: its flag keeps it out of every later spawn */
  function openDoor(c, e, flag) {
    c.flag(flag, 1);
    e.dead = true;
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    if (NEU.juice) NEU.juice.hit('small');
  }

  /* ── the television ──────────────────────────────────────────────
     After dad's note it shows a number for a moment, once: floor 0. */
  function tv(c, e) {
    if (c.flagged('dad_note') && !c.flagged('tv_zero')) {
      c.flag('tv_zero', 1);
      e.zeroUntil = Date.now() + 2200;
      if (NEU.juice) NEU.juice.hit('small');
      say(c, ['the screen clears. for a moment it holds a single number.', '0.', 'then snow.']);
      return;
    }
    if (c.flagged('tv_zero')) {
      var vl = ['snow. the number does not come back.', 'you remember it anyway.'];
      if (c.flagged('throne_zero')) vl.push('the stone between the thrones remembers it too.');
      say(c, vl); return;
    }
    if (sansHere(c)) { say(c, ['the television is on. it is showing the same thing as the one upstairs.', 'it has been the whole time.']); return; }
    say(c, ['the television is off. it is still warm.']);
  }

  /* ── sans on the sofa: talk a lot, fetch the ketchup, then he talks ── */
  var KETCHUP_LINE = 'the KETCHUP is on the fridge. bring it to me.';
  var SWORD_TALK = ['put the broken sword hilt through the television screen.',
     "you have got the hilt. the broken one, from the page.",
     "it is not a sword anymore. it is a key."];
  var TALKS = [
    ["hey. you're back.", "sit down, or don't. the cushion's been holding your spot."],
    ['so. the tv. the one on the page, upstairs.',
     "it's been on the whole time. every time you closed something, it kept playing."],
    ['one more thing, and then i will tell you about the sword.',
     KETCHUP_LINE,
     'i need ketchup. a man cannot aim at a television on an empty stomach.']
  ];
  function hasKetchup() { return !!(NEU.save && NEU.save.has && NEU.save.has('ketchup')); }
  /* the fridge in the kitchen, right of the den: ketchup waits here once he asks */
  function fridge(c) {
    if (c.flagged('ketchup_given')) { say(c, ['the fridge hums. the ketchup is gone to a better place.']); return; }
    if (!c.flagged('ketchup_asked')) {
      var l = ['the fridge hums. a drawing is held to it by a magnet shaped like a fish.'];
      if (isOpenNow() && NEU.save && NEU.save.flagged('home_tin')) l.push('the same three people as the one in your tin. the television is smaller in this one.');
      say(c, l); return;
    }
    if (hasKetchup()) { say(c, ['you have the ketchup. take it to him on the sofa.', 'he is waiting. probably.']); return; }
    if (NEU.save) NEU.save.give('ketchup');
    c.flag('ketchup_has', 1);
    if (NEU.quest) NEU.quest.mark('a4_ketchup');
    if (NEU.juice) NEU.juice.hit('small');
    say(c, ['you take the ketchup. red cap, still cold.',
            'take it to him on the sofa.',
            'the fridge door opens on leftovers and one bottle that matters.']);
  }
  function sofa(c) {
    if (!sansHere(c)) { say(c, ['the cushion still has the shape of him in it.']); return; }
    if (hasKetchup()) {
      if (NEU.save) NEU.save.take('ketchup');
      c.flag('ketchup_given', 1);
      if (NEU.quest) NEU.quest.mark('a4_ketch_give');
      if (NEU.juice) NEU.juice.hit('small');
      then(c, ['thanks, kid. now listen, because this part matters.'].concat(SWORD_TALK), 'sans', function () {
        c.flag('tv_breakable', 1);
        if (NEU.quest) NEU.quest.mark('a4_told');
        c.leave();
      });
      return;
    }
    var n = Math.min(2, (NEU.save && NEU.save.flag('sofa_n')) || 0);
    var lines = TALKS[n].slice();
    if (n === 0 && c.flagged('home_tin')) lines.push('you found the tin, huh. he kept every one of those.');
    if (n === 1 && c.flagged('home_tin')) lines.splice(1, 0, 'you drew it bigger than the house. you were right.');
    if (n < 2) { c.flag('sofa_n', n + 1); say(c, lines, 'sans'); return; }
    c.flag('ketchup_asked', 1);
    if (NEU.quest) NEU.quest.mark('a4_ketch_ask');
    say(c, lines, 'sans');
  }

  /* ── the areas ───────────────────────────────────────────────────── */
  var AREAS = [
    /* the hall first: its spawn is where the box proof starts walking */
    { id: 'e_hall', x0: 0, y0: 8, x1: 35, y1: 11, ents: HALL, spawn: 'front',
      spawns: { front: { x: 1, y: 10, face: 'right' } },
      onEnter: function (c) {
        /* the signpost by the books teaches the push; this only marks the visit */
        if (!isOpen(c) || c.flagged('home_seen')) return;
        c.flag('home_seen', 1);
      } },
    { id: 'e_bed', x0: 0, y0: 0, x1: 10, y1: 7, ents: BED, spawn: 'bed',
      spawns: { bed: { x: 3, y: 3, face: 'down' } },
      onEnter: function (c) {
        var must = c.flagged('must_leave');
        c.flag('bed_free', must ? 0 : 1);
        if (must) {
          if (!c.flagged('wake_yap')) { c.flag('wake_yap', 1); c.say(wakeYap(), 'sans'); }
          return;
        }
        if (isOpen(c) || c.flagged('home_intro')) return;
        c.flag('home_intro', 1);
        say(c, ['your room. the middle of the night, and the console on the desk is still on.',
                'you can power it off at the desk whenever you like. your save is kept.']);
      } },
    { id: 'e_study', x0: 11, y0: 0, x1: 22, y1: 7, ents: STUDY, spawn: 'study', zone: 'dad',
      spawns: { study: { x: 16, y: 5, face: 'up' }, from_wex_lab_01: { x: 13, y: 6, face: 'left' } },
      onEnter: function (c) {
        if (c.flagged('study_seen')) return;
        c.flag('study_seen', 1);
        say(c, ["dad's study. paper, and the lamp, and nothing moved since he left."]);
      } },
    { id: 'e_shop', x0: 23, y0: 0, x1: 35, y1: 7, ents: SHOP, spawn: 'lift',
      spawns: { lift: { x: 25, y: 2, face: 'down' } },
      onEnter: function (c) {
        if (c.flagged('shop_seen')) return;
        c.flag('shop_seen', 1);
        say(c, ['the door to the hall is bolted, from this side.',
                "dad's workshop. the lift opens into it, which you did not know it could do."]);
      } },
    { id: 'e_den', x0: 0, y0: 12, x1: 35, y1: 21, ents: DEN, spawn: 'den',
      spawns: { den: { x: 12, y: 15, face: 'down' } } }
  ];

  E.tileset('home', {
    /* fallback under look-home's bake; declared here so rooms-e loads standalone */
    src: 'img/act4/tiles/home.png',
    rects: { '#': [0, 0], '|': [16, 0], '.': [32, 0], ',': [48, 0], '_': [64, 0], '+': [80, 0] },
    solid: '#|+o',
    colours: { '#': '#1A1A1E', '|': '#232329', '.': '#212127',
               ',': '#26262D', '_': '#3A2E28', '+': '#33333A', 'o': '#232329' }
  });
  var HOME: any = E.merge('e_home', AREAS.map(function (a: any) {
    var spawns = {}, k, ents = [];
    for (k in a.spawns) spawns[k] = { x: a.spawns[k].x - a.x0, y: a.spawns[k].y - a.y0, face: a.spawns[k].face };
    a.ents.forEach(function (e) {
      var c: any = {}; for (var j in e) c[j] = e[j];
      c.x -= a.x0; c.y -= a.y0;
      /* outside your room, nothing exists until the house does */
      if (a.id !== 'e_bed' && !c.when) c.when = OPEN;
      ents.push(c);
    });
    var map = {}; for (k in spawns) map[k] = k;
    return { id: a.id, x: a.x0, y: a.y0, tiles: cut(a.x0, a.y0, a.x1, a.y1), spawns: spawns, spawn: a.spawn, spawnMap: map,
             entities: ents, onEnter: a.onEnter, area: a.zone ? { zone: a.zone } : {} };
  }), { tileset: 'home' });
  HOME.entities = [{ t: 'homefloor', x: 0, y: 0 } as any].concat(HOME.entities);

  HOME.onEnter = function (c) {
    var open = isOpen(c);
    if (open && !c.flagged('home_open')) c.flag('home_open', 1);
    /* the books stay clear of the doorway once solved */
    if (c.solved('e_home')) seatBooks(c);
  };
  /* before the house exists the camera frames your room alone */
  var ROOM_ONLY = { x: 0, y: 0, w: 11, h: 9 };
  HOME.camRect = function () { return isOpenNow() ? null : ROOM_ONLY; };
  function seatBooks(c) {
    var es = c.ents(), blocks = [], i;
    for (i = 0; i < es.length; i++) if (es[i].t === 'block') blocks.push(es[i]);
    var SPOTS = [[10, 11], [11, 11]];
    for (i = 0; i < blocks.length && i < SPOTS.length; i++) { blocks[i].x = SPOTS[i][0]; blocks[i].y = SPOTS[i][1]; }
  }
  /* solved when the doorway column is clear and the den is walkable;
     the books must exist first: before the house opens they are filtered
     out, and "no book anywhere near the door" would read as solved in
     your bedroom, paying out before the hall is even entered */
  HOME.solved = function (c) {
    var n = 0, es = c.ents(), i;
    for (i = 0; i < es.length; i++) if (es[i].t === 'block') n++;
    return n > 0 && !c.entHere(12, 11, 'block') && !c.entHere(12, 12, 'block') && !c.entHere(12, 13, 'block') && !c.entHere(12, 14, 'block');
  };
  HOME.onSolved = function (c) {
    var first = !c.solved('e_home');
    c.markSolved('e_home');
    if (first && NEU.save && NEU.save.addCoins) NEU.save.addCoins(15);
    say(c, ['both books are clear of the doorway.',
            'a folded note between the pages of one: STUDY. and some coins, for whoever did the lifting.']);
  };

  NEU.act4RoomsE = ['e_home'];
})();
