/* rooms-g.js — the prize rooms, and what is behind the last one.
   ───────────────────────────────────────────────────────────────────
   Zone G is one room (g_hall) with nine stages, one per rank. Zone H is
   what happens after the vending machine: h1_storm, h2_machine, h3_trip.

   LAYOUT: g_hall is a 49x36 TV-studio backstage (west host foyer +
   3x3 velvet stage bays); h1_storm (21x13), h2_machine (31x19) and
   h3_trip (22x12) are the three storm rooms. The look is look-prize.js.

   Exits are walked into (engine.js walkExits); each carries a `style`
   for js/core/engine-doors.js.

   THE VENDING MACHINE:
   You have no money and the game never pretends otherwise. The verb is
   choosing: three machines, one decision, and each one says what it
   costs. A "buy" prompt with no currency would be a puzzle about
   noticing you cannot buy things, which is not a puzzle.             */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (!NEU.engine || !NEU.engine.register) return;
  var E = NEU.engine;

  function say(c, l, w?) { c.say(l, w || 'narr'); }
  function P(v, x, y, more?) {
    var e = { t: 'prizeprop', v: v, x: x, y: y };
    for (var k in more || {}) e[k] = more[k];
    return e;
  }

  E.tileset('prize', {
    src: 'img/act4/tiles/prize.png',
    rects: { '#': [0, 0], '.': [16, 0], ',': [32, 0], 'g': [48, 0], 'p': [64, 0], 's': [80, 0], 'v': [96, 0] },
    solid: '#',
    colours: { '#': '#140D1B', '.': '#26142A', ',': '#8C1B2D', 'g': '#4B584A', 'p': '#171828', 's': '#2B3532', 'v': '#254231' }
  });
  E.tileset('storm', {
    src: 'img/act4/tiles/storm.png',
    rects: { '#': [0, 0], '.': [16, 0], ',': [32, 0], 'w': [48, 0], 't': [64, 0], 'm': [80, 0], 'g': [96, 0] },
    solid: '#',
    colours: { '#': '#0C0E15', '.': '#171C22', ',': '#272C34', 'w': '#0D1728', 't': '#22282B', 'm': '#1C1428', 'g': '#2A1A36' }
  });

  var RANKS = ['Z', 'C–', 'C', 'B–', 'B', 'A–', 'A', 'S', 'T'];

  /* Nine prize rooms. Each is one gag and one line, because a small
     reward delivered instantly beats a big one you have to work for
     after already working for it. [rank, the thing, the line]. */
  var PRIZES = [
    ['Z',  'a participation certificate, unsigned',
     'somebody started writing your name and gave up after the first letter.'],
    ['C–', 'a chair, facing a wall',
     'the chair is comfortable. the wall is not interesting. these facts are unrelated.'],
    ['C',  'a vending machine with one button and no slot',
     'pressing it makes a noise like a filing cabinet agreeing with you.'],
    ['B–', 'a fish tank with no water',
     'the fish appear to be fine. you decide not to look directly at them.'],
    ['B',  'a poster of a much better room',
     'the room in the poster has a chandelier. this room has a poster.'],
    ['A–', 'a piano with three keys',
     'all three are middle c. it is the most decisive instrument you have ever met.'],
    ['A',  'a shelf of books, all the same book',
     'the book is called THE BOOK. you do not open it. that felt correct.'],
    ['S',  'a very small door you cannot fit through',
     'through the keyhole: another, smaller door.'],
    ['T',  'nothing at all, and a staircase down',
     'the best room is empty. that is either a joke or the point.']
  ];

  /* Each prize's set: only the logic-bearing props survive.
     Stage 0 (Z) sits in North Bay 0 (x=16..22, y=3..10). */
  var SETS = [
    { tiles: '',
      props: [P('bin', 17, 5, { solid: true, lines: ['a bin full of certificates.', 'all of them start with the same letter.'] }),
              P('pen', 21, 5, { lines: ['a pen on a string. the string goes into the wall.'], run: rankCheat })] },
    { tiles: '', props: [] },
    { tiles: '', props: [] },
    { tiles: '', props: [] },
    { tiles: '', props: [] },
    { tiles: '', props: [] },
    { tiles: '', props: [] },
    { tiles: '', props: [] },
    { tiles: '', props: [] }
  ];
  /* ══ THE BACKSTAGE — Tenna's TV-World Studio Complex (g_hall, 68x32) ═
     West Host Green Room (x=2..13, y=12..19) + Abandoned Service Alcove
     (x=2..11, y=22..28) -> Signature CRT-Monitor Promenade Corridor
     (x=14..52, y=13..19) flanked by 8 escalating backstage stages (Z..S)
     -> East Rank-T Sanctum behind the colossal dark-cobalt CRT monoliths
     (x=54..65, y=9..23) and the staircase down to h1_storm. */
  var STAGE_AT: any[] = [
    { prize: [19, 5],  ropes: [[18, 12], [19, 12], [20, 12]], plaque: [17, 13], spawn: [19, 9] },   /* 0: Z  (Plum Curtain Studio) */
    { prize: [19, 26], ropes: [[18, 20], [19, 20], [20, 20]], plaque: [17, 19], spawn: [19, 23] },  /* 1: C- (Wavy Static Booth) */
    { prize: [28, 5],  ropes: [[27, 12], [28, 12], [29, 12]], plaque: [26, 13], spawn: [28, 9] },   /* 2: C  (Static & Buzzer Set) */
    { prize: [28, 26], ropes: [[27, 20], [28, 20], [29, 20]], plaque: [26, 19], spawn: [28, 23] },  /* 3: B- (Plum Curtain Stage) */
    { prize: [37, 5],  ropes: [[36, 12], [37, 12], [38, 12]], plaque: [35, 13], spawn: [37, 9] },   /* 4: B  (VIP Green Room Lounge) */
    { prize: [37, 26], ropes: [[36, 20], [37, 20], [38, 20]], plaque: [35, 19], spawn: [37, 23] },  /* 5: A- (VIP Green Room Recital) */
    { prize: [46, 5],  ropes: [[45, 12], [46, 12], [47, 12]], plaque: [44, 13], spawn: [46, 9] },   /* 6: A  (Abandoned Poster Room) */
    { prize: [46, 26], ropes: [[45, 20], [46, 20], [47, 20]], plaque: [44, 19], spawn: [46, 23] },  /* 7: S  (Abandoned Vault Room) */
    { prize: [60, 16], ropes: [[52, 15], [52, 16], [52, 17]], plaque: [51, 14], spawn: [57, 16] }   /* 8: T  (Giant Cobalt CRT Sanctum) */
  ];
  var HALL_AT: any = { spawn: [6, 16], save: [4, 14], podium: [7, 14], stairs: [64, 16], hatch: [4, 25] };

  /* the exhibit is a curtain: its five-second game (backstage.ts). The prize line is the fallback. */
  function curtain(n: number) {
    return function (c) {
      if (NEU.backstage) NEU.backstage.open({ only: n });
      else c.say([PRIZES[n][1], PRIZES[n][2]], 'narr');
    };
  }
  /* the red buzzer: all nine in a row, faster and faster, four antennas */
  function showTime(c) {
    if (!NEU.backstage) { c.say(['a red backstage wall buzzer. it plays a polite wrong answer.'], 'narr'); return; }
    if (c.flagged('backstage_live')) { NEU.backstage.open({}); return; }
    c.flag('backstage_live', 1);
    c.say(['a red buzzer. ON AIR, it says, all nine curtains in one breath.', 'four antennas are your lives. press it again when you mean it.'], 'narr');
  }
  var stagePlaque = function (n: number, x: number, y: number) {
    var r = RANKS[n];
    return P('plaque', x, y, {
      k: n,
      lines: ['RANK ' + r + ' — ' + PRIZES[n][1], 'need ' + r + ' or better for this stage.'],
      run: function (c) {
        var open = !!(NEU.ranks && NEU.ranks.has(r));
        c.say(open ? ['RANK ' + r + '. this stage is open for you.', PRIZES[n][2]]
          : ['RANK ' + r + ' is shut to you.', 'you need ' + r + ' or better. ' + PRIZES[n][2]], 'narr');
      }
    });
  };

  E.register('g_hall', {
    tileset: 'prize',
    tiles: [
      /*0         1         2         3         4         5         6      */
      /*01234567890123456789012345678901234567890123456789012345678901234567*/
      '####################################################################', /* 00 */
      '####################################################################', /* 01 */
      '####################################################################', /* 02 */
      '################ppppppp##ppppppp##ggggggg##sssssss##################', /* 03 */
      '################ppppppp##ppppppp##ggggggg##sssssss##################', /* 04 */
      '################ppppppp##ppppppp##ggggggg##sssssss##################', /* 05 */
      '################ppppppp##ppppppp##ggggggg##sssssss##################', /* 06 */
      '################ppppppp##ppppppp##ggggggg##sssssss##################', /* 07 */
      '################ppppppp##ppppppp##ggggggg##sssssss##################', /* 08 */
      '################ppppppp##ppppppp##ggggggg##sssssss####pppppppppppp##', /* 09 */
      '################ppppppp##ppppppp##ggggggg##sssssss####pppppppppppp##', /* 10 */
      '##################ppp######ppp######ggg######sss######pppppppppppp##', /* 11 */
      '##gggggggggggg####ppp######ppp######ggg######sss######pppppppppppp##', /* 12 */
      '##gggggggggggg.......................................#ppppvvvvvvpp##', /* 13 */
      '##gggggggggggg.......................................#ppppvvvvvvpp##', /* 14 */
      '##gggggggggggg,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,pppppvvvvvvvv##', /* 15 */
      '##gggggggggggg,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,pppppvvvvvvvv##', /* 16 */
      '##gggggggggggg,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,pppppvvvvvvvv##', /* 17 */
      '##gggggggggggg.......................................#ppppvvvvvvpp##', /* 18 */
      '##gggggggggggg.......................................#ppppvvvvvvpp##', /* 19 */
      '#####sss##########ppp######ppp######ggg######sss######pppppppppppp##', /* 20 */
      '#####sss##########ppp######ppp######ggg######sss######pppppppppppp##', /* 21 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss####pppppppppppp##', /* 22 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss####pppppppppppp##', /* 23 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss##################', /* 24 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss##################', /* 25 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss##################', /* 26 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss##################', /* 27 */
      '##ssssssssss####ppppppp##ppppppp##ggggggg##sssssss##################', /* 28 */
      '####################################################################', /* 29 */
      '####################################################################', /* 30 */
      '####################################################################'  /* 31 */
    ].join('\n'),
    spawns: (function () {
      var s: any = { hall: { x: HALL_AT.spawn[0], y: HALL_AT.spawn[1], face: 'right' }, default: { x: HALL_AT.spawn[0], y: HALL_AT.spawn[1], face: 'right' } };
      for (var n = 0; n < 9; n++) s['stage' + n] = { x: STAGE_AT[n].spawn[0], y: STAGE_AT[n].spawn[1], face: n === 8 ? 'right' : 'up' };
      return s;
    })(),
    entities: (function () {
      var out: any[] = [
        { t: 'prizefloor', v: 'g_hall', x: 0, y: 0 },
        { t: 'prizefx', v: 'g_hall', x: 0, y: -1, roomSpan: true },
        { t: 'save', x: HALL_AT.save[0], y: HALL_AT.save[1] },
        P('podium', HALL_AT.podium[0], HALL_AT.podium[1], { solid: true,
            lines: ['PRIZE BACKSTAGE. nine stages, one host.',
                    'complaints go in the bin. there is no bin.'],
            run: function (c) {
              var hs = ['PRIZE BACKSTAGE. nine stages, one host.', 'complaints go in the bin. there is no bin.'];
              /* P1-29: each storm secret changes a line here, in the hall */
              if (NEU.save && NEU.save.flagged && NEU.save.flagged('secret_h1'))
                hs.push('psst. down in the storm: something scratched under the loose stones.');
              if (NEU.save && NEU.save.flagged && NEU.save.flagged('secret_h2'))
                hs.push('the second panel counts too. one, then two, then nothing.');
              if (NEU.save && NEU.save.flagged && NEU.save.flagged('secret_h3'))
                hs.push('the little mushroom is still keeping its message to itself.');
              if (NEU.save && NEU.save.flagged && NEU.save.flagged('hall_secrets_all'))
                hs.push('psst. the storm rooms keep count. three marks. you found them all.');
              c.say(hs, 'narr');
            } }),
        /* West Host Green Room Lounge (Refs #3 & #5) */
        P('fern', 3, 13, { solid: true, k: 0, lines: ['a potted studio palm. the leaves are slightly plastic and very proud of it.'] }),
        P('couch', 11, 13, { solid: true, k: 0, lines: ['a star-patterned green room sofa. still warm from the last guest.'] }),
        P('counter', 3, 19, { solid: true, k: 0, lines: ['a chrome dressing counter embossed with a silver star. the tap only pours static.'] }),
        P('cloche', 9, 19, { solid: true, lines: ['a silver serving cloche on a chilled counter. you lift it an inch: applause track.'] }),
        P('counter', 12, 19, { solid: true, k: 1 }),
        /* Abandoned Service Alcove (Ref #7) */
        P('phone', 10, 26, { solid: true, lines: ['an old rotary phone on a stool.', 'the handset rests on the sage tile, humming a dial tone nobody paid for.'] }),
        /* Signature TV-Monitor Promenade studio dressing (Ref #2) */
        P('camera', 15, 18, { solid: true, k: 0, lines: ['a broadcast dolly camera. its tally light blinks even when nobody is on air.'] }),
        P('camera', 50, 18, { solid: true, k: 1, lines: ['a second camera aimed down the carpet. the viewfinder only shows snow.'] }),
        P('cable', 23, 18, { k: 0 }), P('cable', 32, 18, { k: 1 }),
        P('cable', 41, 18, { k: 0 }), P('cable', 55, 19, { k: 1 }),
        /* Stage Set Dressing across the 9 escalating Tenna TV-World wings */
        P('couch', 17, 8, { solid: true, k: 1, lines: ['a plush horned studio couch under a solitary spotlight.'] }),
        P('micstand', 21, 8, { solid: true, k: 0 }),
        P('buzzer', 21, 22, { solid: true, run: showTime }),
        P('cuecard', 17, 23, { solid: true, k: 0, lines: ['a hand-lettered cue card on an easel. it says APPLAUSE in heavy marker.'] }),
        P('micstand', 21, 27, { solid: true, k: 1 }),
        P('buzzer', 30, 4, { solid: true, lines: ['another wall buzzer. this one has a tiny sticker that says DO NOT CHEAT.'] }),
        P('tennacutout', 31, 4, { lines: ['a flat dark-blue cardboard cutout of the host.', 'the smile is printed slightly off-register.'] }),
        P('cuecard', 26, 4, { solid: true, k: 1, lines: ['a cue card that says SMILE. the smile has been underlined three times.'] }),
        P('camera', 26, 8, { solid: true, k: 0 }),
        P('monitor_wedge', 30, 27, { solid: true, k: 0 }),
        P('fern', 40, 23, { solid: true, k: 0 }),
        P('monitor_wedge', 35, 24, { solid: true, k: 1 }),
        P('baffle', 35, 27, { solid: true, k: 0, lines: ['a crimson-velvet studio acoustic baffle.', 'it dampens every frequency except middle c.'] }),
        P('baffle', 39, 27, { solid: true, k: 1 }),
        P('pianobench', 36, 28, { solid: true, lines: ['a tufted recital bench, positioned for three very decisive keys.'] }),
        P('cable', 44, 7, { k: 0 }),
        P('bookstack', 44, 5, { solid: true, k: 1 }),
        P('bookstack', 48, 5, { solid: true, k: 2 }),
        P('bookstack', 48, 8, { solid: true, k: 0, lines: ['a neat floor stack of identical copies of THE BOOK.', 'none of the spines have been cracked.'] }),
        P('phone', 44, 27, { solid: true }),
        P('cable', 48, 25, { k: 1 }),
        /* Stage 8 (T) Climax — Colossal Dark Cobalt-Blue CRT Monoliths & VCR Decks (Ref #4) */
        P('giant_tv', 56, 11, { solid: true, k: 0, lines: ['the back of a colossal dark-blue television.', 'a vcr deck hums quietly underneath it, recording nothing.'] }),
        P('giant_tv', 61, 11, { solid: true, k: 1, lines: ['another monolithic crt looming over the dark soundstage planks.', 'its screen is pitch black, yet you feel watched.'] }),
        P('giant_tv', 56, 21, { solid: true, k: 2 }),
        P('monitor_wedge', 62, 21, { solid: true, k: 1 })
      ];
      for (var n = 0; n < 9; n++) {
        var p = PRIZES[n], set = SETS[n], st = STAGE_AT[n];
        /* the set and the prize belong to the rank: hidden until it is earned */
        var ents: any[] = set.props.map(function (e: any) { e.rank = RANKS[n]; return e; });
        ents.push({ t: 'prizenpc', v: 'prize' + n, x: st.prize[0], y: st.prize[1],
          solid: true, colour: '#B892FF', rank: RANKS[n], lines: [p[1], p[2]], run: curtain(n) });
        /* the rope is the visible lock: there while the rank is shut */
        for (var k = 0; k < 3; k++) {
          var rk = n === 8 ? (k + 3) : k;
          ents.push(P('rope', st.ropes[k][0], st.ropes[k][1], { solid: true, unrank: RANKS[n], k: rk }));
        }
        ents.push(stagePlaque(n, st.plaque[0], st.plaque[1]));
        out = out.concat(ents);
      }
      /* the T staircase down to the storm */
      out.push({ t: 'exit', x: HALL_AT.stairs[0], y: HALL_AT.stairs[1], to: 'h1_storm', spawn: 'top', style: 'stairs',
        lines: ['a staircase down, past the last curtain.'] });
      /* the trapdoor, until the machines have been used */
      out.push({ t: 'exit', x: HALL_AT.hatch[0], y: HALL_AT.hatch[1], to: 'a1_clearing', spawn: 'default', style: 'hatch',
        locked: 'vend_pick', confirm: 'the prize corridor',
        confirmNote: 'the trapdoor drops shut behind you. your save is kept.',
        lines: ['a trapdoor in the floor. chained, with a padlock the size of a fist.',
                'the chain stays on until the machines upstairs have been used. they have not.'] });
      return out;
    })(),
    onEnter: function (c) {
      /* an old save at T or S already holds the A flag once it reads the
         quiz; this makes sure a save with only the T flag passes */
      if (NEU.save && (NEU.save.flagged('rank:T') || NEU.save.flagged('rank:S'))) NEU.save.flag('rank:A', 1);
      if (c.flagged('g0_seen')) return;
      c.flag('g0_seen', 1);
      var rank = (NEU.save && NEU.save.flag('quiz_rank')) || 'Z';
      var open = 0;
      for (var n = 0; n < 9; n++) if (NEU.ranks && NEU.ranks.has(RANKS[n])) open++;
      say(c, ['nine stages behind that wall.',
              'you scored ' + rank + '. ' + open + ' of them are open for you.',
              'the rest are roped off. read a plaque.']);
    }
  });

  /* old ids are aliases into the one room, with their old spawns */
  E.alias('g0_hall', 'g_hall', { default: 'hall', back: 'hall' });
  for (var a = 0; a < 9; a++) {
    var am: any = { default: 'stage' + a, back: 'hall', west: 'stage' + a, east: 'stage' + a };
    if (a === 8) am.stairs = 'stage8';
    E.alias('g_' + a, 'g_hall', am);
  }


  /* The Z room's cheat. It writes the same rank state the quiz writes when
     you finish (quiz_rank, the rank:* door flags, the saved quiz record), so
     the stairs, the doors and the quiz all agree that you are rank T. */
  function rankCheat(c) {
    if (!NEU.save || NEU.save.flagged('rank:T')) { c.say(['the pen is still attached to nothing.'], 'narr'); return; }
    NEU.save.flag('quiz_rank', 'T');
    NEU.save.flag('rank:T', 1); NEU.save.flag('rank:S', 1); NEU.save.flag('rank:A', 1);
    NEU.save.data.quiz = { rank: 'T', score: 20 };
    NEU.save.capture();
    if (NEU.quest) NEU.quest.mark('a4_rank');
    c.say(['you click the pen. the wall takes the string back, with a sigh.', 'you cheated. you are now rank T.'], 'narr');
  }

  /* ══ H3 — the hallucination ══════════════════════════════════════
     One urgent idea: SOUP. The pot is the only thing in focus.
     body.is-trip (style.css) turns everything else. The way back to the
     street is the portal exit (to d1_street); `in` is the spawn. */
  E.register('h3_trip', {
    tileset: 'storm',
    weather: 'sparkle',
    tiles: [
      '######################',
      '######################',
      '#mmmmmmmmmmmmmmmmmmmm#',
      '#mmmmmggggggggmmmmmmm#',
      '#mmmgggggggggggmmmmmm#',
      '#mmmggggggggggggggggg#',
      '#mmmmmgggggggmmmmmmmm#',
      '#mmmmmmgggggmmmmmmmmm#',
      '#mmmmmmmmmmmmmmmmmmmm#',
      '#mmmmmmmmmmmmmmmmmmmm#',
      '#mmmmmmmmmmmmmmmmmmmm#',
      '######################'
    ].join('\n'),
    spawns: { default: { x: 19, y: 5, face: 'left' }, in: { x: 19, y: 5, face: 'left' } },
    entities: [
      { t: 'prizefloor', v: 'h3', x: 0, y: 0 },
      { t: 'prizefx', v: 'h3', x: 0, y: 11, roomSpan: true },
      { t: 'save', x: 16, y: 3 },
      { t: 'prizenpc', v: 'pot', x: 9, y: 5, solid: true, colour: '#FF6BD6', pot: true,
        lines: ['a pot. an enormous pot. it is the only thing in focus.',
                'it wants mushroom soup. you are certain of this in a way you cannot defend.'],
        run: function (c) { pot(c); } },
      { t: 'exit', x: 20, y: 5, to: 'd1_street', spawn: 'portal', style: 'portal' },
      P('bigshroom', 5, 3, { k: 0, solid: true, lines: ['a mushroom taller than you. its cap is a colour you have no name for.', 'it is pleased you came.'] }),
      P('bigshroom', 13, 3, { k: 1, solid: true, lines: ['a second giant, leaning toward the pot.', 'the gills are a very soft pink.'] }),
      P('bigshroom', 5, 8, { k: 2, solid: true, lines: ['this one has a face in the spores.', 'it does not blink.'] }),
      P('bigshroom', 13, 8, { k: 3, solid: true, lines: ['the last giant, half in shadow.', 'it smells of rain, though there is no rain here.'] }),
      P('tinyshroom', 7, 7, { lines: ['a small mushroom. a spot of green on it, like a stain.'] }),
      P('tinyshroom', 11, 7, { k: 1, lines: ['another tiny one, growing out of a ring of darker soil.'] }),
      P('tinyshroom', 3, 5, { k: 2, lines: ['this one is bent toward the wall, as if listening.'] }),
      P('tinyshroom', 16, 9, { k: 3, lines: ['under its cap, a message in spore-print: nothing you can read.', 'you are certain it means something.'], secret: true, flag: 'secret_h3' }),
      P('spoon', 7, 4, { lines: ['a spoon, hanging in the air.', 'it points at the pot, the way a compass points north.'] }),
      P('spoon', 11, 4, { k: 1, lines: ['a second spoon. it is not reflecting you.'] })
    ],
    onEnter: function (c) {
      /* Soup made but not yet woken (a reload in the 3.2s window, or a
         room change before the timer ran): finish the wake here. The
         saved tripping flag is unreliable in exactly the reload case we
         are healing, so the quest mark — written by wake itself — is
         the alone source of truth. */
      if (c.flagged('soup_made') && NEU.quest && !NEU.quest.has('a4_wake') && NEU.act4) {
        if (!c.has('soup')) { NEU.act4.wake(); return; }
        say(c, ['the bowl of soup is still warm in your hands.',      /* not drunk yet: that is the player's to do */
                'press [' + (NEU.keys && NEU.keys.label ? NEU.keys.label('c') : 'C') + '] to open your things.']);
        return;
      }
      if (c.flagged('h3_seen')) return;
      c.flag('h3_seen', 1);
      say(c, ['the colours have opinions now.',
              'you need five mushrooms. you know exactly where all five are.',
              'you also need something sharp, which you have never had.']);
    }
  });

  function pot(c) {
    if (c.flagged('soup_made')) {
      c.say(['the pot is empty and still warm.', 'you made the soup. it was your idea, apparently.'], 'narr');
      return;
    }
    var n = mushrooms();
    if (!c.has('axe')) {
      c.say(['the pot waits.',
             'you have ' + n + ' of five, and nothing sharp.',
             'the man with the axe is still in the city. he still will not sell it.'], 'narr');
      return;
    }
    if (n < 5) {
      c.say(['you have the axe and ' + n + ' of five.',
             'they are where they have always been: the path, the altar, the alley, the square.'], 'narr');
      return;
    }
    if (NEU.quest) NEU.quest.mark('a4_pot');
    if (NEU.craft) NEU.craft.fromRoom(c);
  }

  function mushrooms() {
    if (!NEU.save) return 0;
    var n = 0;
    for (var i = 1; i <= 5; i++) if (NEU.save.has('mush' + i)) n++;
    return n;
  }
  NEU.mushrooms = mushrooms;

  /* Cutting one. The mushroom NPCs in zones A/B/D become choppable
     once you are tripping AND carrying the axe — the same object,
     three different responses depending on the state of the world,
     which is the cheapest way to make a world feel like it noticed. */
  NEU.chop = function (c, id) {
    if (!NEU.save) return;
    if (NEU.save.has(id)) { c.say(['already cut.'], 'mush'); return; }
    if (!NEU.save.flagged('tripping')) {
      c.say(['a mushroom. you have no reason to want it and nothing to cut it with.'], 'mush', 'lock');
      return;
    }
    if (!NEU.save.has('axe')) {
      c.say(['a mushroom. you want it very badly. you have nothing sharp.'], 'mush', 'sword');
      return;
    }
    var ents = (typeof c.ents === 'function') ? c.ents() : (c.ents || []);
    var e = ents.filter(function (x) { return x.mush === id; })[0];
    var n = mushrooms() + 1;
    var lines = n < 5 ? ['you take the mushroom. ' + n + ' of five.']
      : ['you take the mushroom. five of five.',
         'bring them to the pot. the street has a door that opens only while you are tripping; it goes to the pot.'];
    if (e) {
      /* The cut takes a beat: the mushroom squashes (engine-kinds reads
         e._cutAt for the pose), the axe lands, THEN NEU.take writes the
         gone flag, the pocket and the line. A second swing inside the
         beat is spent — the mushroom is already falling. */
      if (e._cutAt !== undefined) return;
      e._cutAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      var rid = NEU.engine.room, key = c.key('gone', e);
      setTimeout(function () {
        if (e.dead) return;
        var here = NEU.engine && NEU.engine.room;
        if (here === rid) {
          NEU.take(e, id, lines, 'mush', key);
        } else {
          /* walked out mid-swing: the mushroom is still yours — flag
             this room's copy gone and grant, or the cut would be lost
             and the room would hand you a second one. */
          e.dead = true;
          if (NEU.save) {
            NEU.save.give(id);
            NEU.save.flag(key, 1);
          }
          if (NEU.say) NEU.say(lines, 'mush');
        }
        if (NEU.quest) NEU.quest.bump('a4_mush', mushrooms());
      }, 700);
      return;
    }
    if (NEU.save) NEU.save.give(id);
    if (NEU.say) NEU.say(lines || ['* You got the ' + id.toUpperCase() + '.'], 'mush');
    if (NEU.quest) NEU.quest.bump('a4_mush', mushrooms());
  };

})();
