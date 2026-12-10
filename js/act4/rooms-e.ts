/* rooms-e.js — the room behind the door in e3_hall.
   Dim, lived-in, and quiet. The hall's music does not follow you in:
   the tileset is not one music.js knows, so the only sound is the clock. */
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
      def.entities.push({ t: 'exit', x: 7, y: 0, to: 'e5_dad', spawn: 'from_wex_lab_01', style: 'frame' });
    }
    return wexRegE(id, def);
  };
  var ticking = false, armed = false, actx = null;

  E.tileset('dad', {
    solid: '#|+o',
    colours: {
      '#': '#121214', '|': '#1A1A1E', '.': '#221F1C', ',': '#2A261F',
      '_': '#3A2E26', '+': '#2A2A30', 'o': '#1A1816'
    }
  });

  function reduced() {
    return !!(NEU.engineLook && NEU.engineLook.reduced);
  }

  function tock() {
    if (NEU.settings && NEU.settings.muted) return;
    try {
      var AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === 'suspended' && actx.resume) actx.resume();
      var t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(90, t);
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o.connect(g); g.connect(actx.destination);
      o.start(t); o.stop(t + 0.04);
    } catch (err) {}
  }

  function arm() {
    if (armed || !NEU.kernel || !NEU.kernel.after) return;
    armed = true;
    NEU.kernel.after(1000, function () {
      armed = false;
      if (!ticking || !NEU.engine || NEU.engine.room !== 'e5_dad') { ticking = false; return; }
      tock();
      arm();
    });
  }

  function paintRoom(P) {
    var x, y, ln, off;
    function hs(a, b, s) {
      var n = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
      n = (n ^ (n >>> 13)) * 1274126177 | 0;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    P(0, 0, 256, 128, '#121214');
    /* wallpaper: 8px stripes, a rail, a panelled wainscot, a skirting */
    for (x = 0; x < 256; x += 8) {
      P(x, 0, 8, 22, (x >> 3) & 1 ? '#222228' : '#1C1C20');
      P(x, 0, 1, 22, (x >> 3) & 1 ? '#2A2A32' : '#24242A');
    }
    for (y = 0; y < 22; y += 8) P(0, y + 7, 256, 1, '#18181C');
    P(0, 0, 256, 2, '#121216');
    P(0, 22, 256, 2, '#32323A'); P(0, 22, 256, 1, '#44444E');
    P(0, 24, 256, 6, '#18181C');
    for (x = 0; x < 256; x += 16) { P(x + 1, 25, 14, 4, '#1E1E24'); P(x + 1, 25, 14, 1, '#2A2A32'); P(x + 1, 28, 14, 1, '#101014'); }
    P(0, 30, 256, 2, '#32323A'); P(0, 30, 256, 1, '#3E3E48');
    /* two picture frames */
    P(83, 5, 14, 12, '#0E0C0A'); P(84, 6, 12, 10, '#3A2C22'); P(84, 6, 12, 1, '#4A382C');
    P(86, 8, 8, 6, '#5A5A60'); P(86, 11, 8, 3, '#8A8A90'); P(88, 9, 2, 2, '#8A8A90'); P(86, 8, 8, 1, '#6A6A70');
    P(177, 6, 14, 12, '#0E0C0A'); P(178, 7, 12, 10, '#3A2C22'); P(178, 7, 12, 1, '#4A382C');
    P(180, 9, 8, 6, '#5A5A60'); P(180, 12, 8, 3, '#8A8A90'); P(184, 10, 3, 2, '#8A8A90');
    /* the window: blinds and a moon sliver */
    P(115, 3, 26, 18, '#0E0C0A'); P(116, 4, 24, 16, '#2A2A34');
    P(117, 5, 22, 14, '#10162A');
    P(129, 7, 2, 6, '#C8C8D0'); P(130, 8, 1, 4, '#A0A0AC');
    for (y = 5; y < 19; y += 2) P(117, y, 22, 1, '#2A2A34');
    /* weather: rain tracked down the glass, a wet sill */
    for (y = 6; y < 19; y += 3) {
      P(119 + ((y * 7) % 16), y, 1, 4, '#6E86B8');
      P(124 + ((y * 5) % 12), y + 1, 1, 3, '#4E628C');
      P(117 + ((y * 3) % 20), y + 2, 1, 1, '#9FB0D0');
    }
    P(116, 20, 24, 1, '#54627E');
    P(114, 21, 28, 2, '#3E3E48');
    /* floorboards: end seams offset per row, nail dots */
    for (y = 32, ln = 0; y < 128; y += 4, ln++) {
      P(0, y, 256, 3, ln & 1 ? '#2A2824' : '#221F1C');
      P(0, y + 3, 256, 1, '#141210');
      off = (ln * 13) % 32;
      for (x = off; x < 256; x += 32) {
        P(x, y, 1, 3, '#141210');
        P(x + 3, y + 1, 1, 1, '#141210');
        if (hs(x, y, 7) < 0.2) P(x + 8, y, 6, 1, '#34302A');
      }
    }
    /* moonlight on the boards */
    for (y = 0; y < 20; y++) P(112 + y, 40 + y * 2, 28, 1, '#C8C8D012');
    /* a rug under the bed and desk reads as home */
    P(64, 48, 80, 28, '#241C16');
    P(66, 50, 76, 24, '#3A2C22');
    P(66, 50, 76, 1, '#4A382C'); P(66, 73, 76, 1, '#1E1812');
    for (x = 70; x < 138; x += 8) P(x, 54, 4, 16, '#32261C');
    P(92, 40, 1, 1, '#6A6258');
    P(140, 88, 1, 1, '#5A534C');
    P(48, 100, 1, 1, '#6A6258');
    /* the small clutter you walk past: shoes, a bin, a dropped sock */
    P(60, 86, 8, 4, '#1A1614'); P(70, 86, 8, 4, '#1A1614');
    P(48, 76, 6, 7, '#2A2620'); P(49, 75, 4, 1, '#4A4238');
    P(146, 82, 7, 3, '#3A2E2A');
    /* front wall */
    P(0, 96, 256, 32, '#18181C');
    P(0, 96, 256, 2, '#32323A');
    for (x = 0; x < 256; x += 16) P(x, 100, 15, 24, (x >> 4) & 1 ? '#1E1E24' : '#1A1A20');
    /* no doorway is painted here: the exit entity at (7,6) is the one door */
  }

  if (NEU.lookCity && NEU.lookCity.rooms) {
    NEU.lookCity.rooms.e5_dad = { w: 16, h: 8, paint: paintRoom };
    NEU.lookCity.rooms.e6_room = { w: 16, h: 8, paint: paintRoom };
  }
  if (NEU.lookCity && NEU.lookCity.props) {
    var props = NEU.lookCity.props;
    props.dadrobe = { w: 20, h: 36, ax: 10, ay: 32, paint: function (P) {
      P(-9, -31, 18, 32, '#0E0A08');
      P(-8, -30, 16, 30, '#3A2A22');
      P(-8, -30, 16, 3, '#4A382C'); P(-8, -30, 16, 1, '#5A4636');
      P(-7, -26, 7, 23, '#32241C'); P(0, -26, 7, 23, '#32241C');
      P(-7, -26, 7, 1, '#4A382C'); P(-7, -26, 1, 23, '#4A382C');
      P(0, -26, 7, 1, '#4A382C'); P(0, -26, 1, 23, '#4A382C');
      P(-1, -4, 6, 1, '#1A120E'); P(-7, -4, 7, 1, '#1A120E');
      P(6, -26, 1, 23, '#1A120E'); P(-1, -26, 1, 23, '#1A120E');
      P(2, -23, 3, 14, '#3A4A5A'); P(2, -23, 1, 14, '#5A6A7A'); P(3, -21, 1, 3, '#7A8A9A');
      P(-3, -16, 1, 3, '#8A7048'); P(1, -16, 1, 3, '#8A7048');
      P(-8, 0, 3, 2, '#0E0A08'); P(5, 0, 3, 2, '#0E0A08');
    } };
    props.dadbed = { w: 34, h: 18, ax: 17, ay: 14, paint: function (P) {
      P(-16, -15, 32, 17, '#0E0A08');
      P(-15, -14, 30, 5, '#2A2018'); P(-15, -14, 30, 1, '#3A2C20');
      P(-15, -9, 30, 10, '#1A120E');
      P(-14, -8, 28, 8, '#4A3428');
      P(-14, -8, 28, 2, '#5A4030');
      P(-14, -3, 28, 1, '#3A261C'); P(-14, 0, 28, 1, '#2A1A12');
      P(-4, -7, 1, 6, '#3A261C'); P(4, -7, 1, 5, '#3A261C');
      P(-13, -11, 11, 5, '#9A9488'); P(-13, -11, 11, 1, '#C8C0B0');
      P(-12, -10, 9, 3, '#C8C0B0'); P(-11, -10, 7, 1, '#E4DCC8');
      P(-15, 0, 3, 2, '#0E0A08'); P(12, 0, 3, 2, '#0E0A08');
    } };
    props.daddesk = { w: 28, h: 20, ax: 14, ay: 16, paint: function (P) {
      P(-13, -15, 26, 5, '#0E0A08');
      P(-12, -14, 24, 3, '#5A4634'); P(-12, -14, 24, 1, '#6A5640');
      P(-11, -11, 22, 1, '#3A2C20');
      P(-11, -10, 3, 10, '#2A2018'); P(8, -10, 3, 10, '#2A2018');
      P(-8, -10, 16, 8, '#0E0A08');
      P(-7, -9, 14, 6, '#3A2C20');
      P(-6, -8, 12, 4, '#2E241C'); P(-6, -8, 12, 1, '#4A382C');
      P(-1, -6, 2, 1, '#8A7048');
      P(-6, -3, 12, 1, '#120E0C');
      P(-10, -17, 6, 2, '#C8C0B0'); P(-9, -19, 6, 2, '#E4DCC8'); P(-9, -19, 6, 1, '#F4ECD8');
    } };
    props.dadlamp = { w: 10, h: 16, ax: 5, ay: 14, paint: function (P) {
      P(-3, -4, 6, 4, '#1A120E');
      P(-1, -10, 2, 6, '#3A342C');
      P(-4, -14, 8, 4, '#C8A868');
      P(-3, -13, 6, 2, '#F2E2B0');
    }, light: function (e, d) {
      var r = 64;
      if (!reduced() && d && d.now) r = (Math.floor(d.now / 900) % 2) ? 58 : 64;
      return { r: r, col: '#E8C890', glow: 0.16 };
    } };
    props.dadbounce = { w: 2, h: 2, ax: 1, ay: 1, paint: function () {}, light: function () {
      return { r: 150, a: 0.3 };
    } };
    /* the moon through the window: the bed and the middle of the floor */
    props.dadmoon = { w: 2, h: 2, ax: 1, ay: 1, paint: function () {}, light: function () {
      return { r: 72, col: '#9FB6E0', glow: 0.14 };
    } };
    props.dadclock = { w: 10, h: 12, ax: 5, ay: 10, paint: function (P) {
      P(-4, -10, 8, 10, '#1A120E');
      P(-3, -9, 6, 8, '#3A342C');
      P(-2, -8, 4, 4, '#E4DCC8');
      P(-1, -7, 1, 2, '#1A120E');
      P(-1, -6, 2, 1, '#1A120E');
    } };
    props.dadnote = { w: 12, h: 8, ax: 6, ay: 6, paint: function (P) {
      P(-5, -6, 10, 6, '#E4D8C0');
      P(-4, -5, 6, 1, '#8A8070');
      P(-4, -3, 7, 1, '#8A8070');
      P(-4, -1, 4, 1, '#8A8070');
    } };
    props.dadframe = { w: 20, h: 8, ax: 10, ay: 4, paint: function (P) {
      P(-9, -3, 18, 6, '#1A120E');
      P(-8, -2, 16, 4, '#5A4634');
      P(-7, -1, 14, 2, '#2A241C');
      P(-6, -1, 1, 1, '#6A6258');
      P(2, 0, 1, 1, '#6A6258');
      P(-2, -1, 1, 1, '#8A8478');
    } };
    props.dadseam = { w: 14, h: 12, ax: 7, ay: 8, paint: function (P) {
      var open = NEU.save && NEU.save.flagged('dad_compartment');
      P(-1, -1, 2, 2, '#120E0C');
      if (!open) return;
      P(-5, 0, 10, 3, '#0A0806');
      P(-4, -4, 8, 4, '#E4D8C0');
      P(-3, -3, 6, 1, '#C41018');
    } };
  }

  /* floor 0: a workshop that is a memory of the study. The same room, the details wrong, and never a name. */
  E.register('z0_workshop', {
    tileset: 'dad',
    dark: 100, /* engine: r = dark*0.7, so 100 puts a r70 light mid-room */
    light: function () { return { x: 128, y: 64 }; },
    tiles: [
      '################',
      '#o.o.......o..o#',
      '#..............#',
      '#..............#',
      '#..o...........#',
      '#..............#',
      '#######.########',
      '################'
    ].join('\n'),
    spawns: { door: { x: 7, y: 5, face: 'up' }, default: { x: 7, y: 5, face: 'up' } },
    entities: [
      { t: 'cityfloor', v: 'e5_dad', x: 0, y: 0 },
      { t: 'cityprop', v: 'dadbounce', x: 7, y: 3 },
      { t: 'cityprop', v: 'dadmoon', x: 8, y: 1 },
      { t: 'cityprop', v: 'daddesk', x: 3, y: 1, lines: ['a workbench where the desk should be.', 'every tool is hung up. every tool is the wrong way round.'] },
      { t: 'cityprop', v: 'dadlamp', x: 3, y: 1, dx: 6 },
      { t: 'cityprop', v: 'dadclock', x: 3, y: 1, dx: -6, lines: ['the clock reads 0:00. it always has.'] },
      { t: 'cityprop', v: 'homebooks', x: 14, y: 1, lines: ['manuals for something that was never finished.', 'the last page is the first page.'] },
      { t: 'cityprop', v: 'homestack', x: 5, y: 4, lines: ['papers under a mug. the mug is warm.'] },
      { t: 'cityprop', v: 'none', x: 7, y: 6, lines: ['the lift. it is waiting where you left it.'], run: function () { if (NEU.elevator && NEU.elevator.open) NEU.elevator.open(); } },
      { t: 'exit', x: 7, y: 0, to: 'wex_savanna_01', spawn: 'from_wex_savanna_02_west', style: 'door', locked: 'photo',
        lines: ['a door that was never in the study.', 'it is waiting on a picture.'] }
    ]
  });

  E.register('e5_dad', {
    tileset: 'dad',
    dark: 100, /* engine: r = dark*0.7, so 100 puts a r70 light mid-room */
    light: function () { return { x: 128, y: 64 }; },
    tiles: [
      '################',
      '#o.o.......o..o#',
      '#..............#',
      '#..............#',
      '#..o...........#',
      '#..............#',
      '#######.########',
      '################'
    ].join('\n'),
    spawns: { door: { x: 7, y: 5, face: 'up' }, default: { x: 7, y: 5, face: 'up' },
      from_wex_lab_01: { x: 7, y: 1, face: 'down' } },
    entities: [
      { t: 'cityfloor', v: 'e5_dad', x: 0, y: 0 },
      { t: 'cityprop', v: 'dadbounce', x: 7, y: 3 },
      { t: 'cityprop', v: 'dadmoon', x: 8, y: 1 },
      { t: 'cityprop', v: 'dadrobe', x: 1, y: 1 },
      { t: 'cityprop', v: 'daddesk', x: 3, y: 1 },
      { t: 'cityprop', v: 'dadlamp', x: 3, y: 1, dx: 6 },
      { t: 'cityprop', v: 'dadclock', x: 3, y: 1, dx: -6 },
      { t: 'cityprop', v: 'dadseam', x: 2, y: 2, run: function () {
        if (NEU.photo && NEU.photo.take) NEU.photo.take();
      } },
      { t: 'cityprop', v: 'dadbed', x: 11, y: 1 },
      { t: 'cityprop', v: 'dadframe', x: 3, y: 4, lines: [
        'a picture frame, face down.',
        'dust holds it to the wood.'
      ] },
      { t: 'cityprop', v: 'dadnote', x: 4, y: 2, lines: [
        'a note lies on the desk.',
        'the letters are not letters you know.'
      ], run: function (api) {
        if (api && api.say) api.say([
          'a note lies on the desk.',
          'the letters are not letters you know.'
        ], 'narr');
        /* one modal at a time: the note opens only once the lines close */
        if (NEU.talkWatch && api && api.say) {
          NEU.talkWatch(function (idx) {
            if (idx < 0) {
              NEU.talkUnwatch();
              if (NEU.note && NEU.note.open && (!NEU.engine || (NEU.engine.running && NEU.engine.room === 'e5_dad'))) NEU.note.open();   /* leave() keeps the room id */
            }
          });
        } else if (NEU.note && NEU.note.open) NEU.note.open();
      } },
      { t: 'cityprop', v: 'homeposter', x: 6, y: 0, lines: ['a poster of a lake, pinned over an older stain.'] },
      { t: 'cityprop', v: 'homebooks', x: 14, y: 1, lines: ['manuals for machines that no longer exist.'] },
      { t: 'cityprop', v: 'sconce', x: 14, y: 1 },
      { t: 'cityprop', v: 'homebowl', x: 13, y: 3, lines: ['a bowl beside the bed. somebody moved it closer.'] },
      { t: 'cityprop', v: 'homestack', x: 5, y: 4, lines: ['papers held down by a chipped mug.'] },
      { t: 'cityprop', v: 'cat', x: 10, y: 3, lines: ['a cat asleep at the foot of the bed. do not tell dad.'] },
      { t: 'exit', x: 7, y: 6, to: 'e3_hall', spawn: 'dad', style: 'door' },
      { t: 'exit', x: 7, y: 0, to: 'wex_lab_01', spawn: 'from_home_study', style: 'portal', locked: 'draedon_won',
        lines: ['a panel in the floor, bolted from underneath.', 'whoever bolted it is not finished down there.'] }
    ],
    onEnter: function () {
      ticking = true;
      arm();
      if (NEU.juice && NEU.juice.burst) NEU.juice.burst(80, 64, 8, '#C8BBA8');
    },
    onExit: function () { ticking = false; }
  });

  /* Your bedroom: where the act starts, where the soup drops you, and the
     only place the console powers off. sans stands at your left. The door
     is shut (bed_free unset) while must_leave is up: after the soup it
     waits until you have powered the console off and looked at the crack. */
  var WAKE_YAP = [
    "you're awake.",
    "you've been out about four hours. toby sat with you.",
    "you fought a witch. you took her ashes. you went through a door made of fire.",
    "you bought a potion off a man who doesn't own a shop.",
    "you went home. you broke a television. you did a quiz.",
    "then you punched a vending machine and ate something you found in it.",
    "the soup was your idea. i want that on the record.",
    "you tripped on the way in. twice.",
    "go power the console off at the desk. then look at that crack."
  ];
  E.register('e6_room', {
    tileset: 'dad',
    dark: 100, /* engine: r = dark*0.7, so 100 puts a r70 light mid-room */
    light: function () { return { x: 128, y: 64 }; },
    tiles: [
      '################',
      '#o.o.......o..o#',
      '#..............#',
      '#..............#',
      '#..o...........#',
      '#..............#',
      '#######.########',
      '################'
    ].join('\n'),
    spawns: { bed: { x: 11, y: 2, face: 'down' }, door: { x: 7, y: 5, face: 'up' }, default: { x: 11, y: 2, face: 'down' } },
    entities: [
      { t: 'cityfloor', v: 'e6_room', x: 0, y: 0 },
      { t: 'cityprop', v: 'dadbounce', x: 7, y: 3 },
      { t: 'cityprop', v: 'dadmoon', x: 8, y: 1 },
      { t: 'cityprop', v: 'dadrobe', x: 1, y: 1 },
      { t: 'cityprop', v: 'daddesk', x: 3, y: 1 },
      { t: 'cityprop', v: 'dadlamp', x: 3, y: 1, dx: 6 },
      { t: 'cityprop', v: 'dadclock', x: 3, y: 1, dx: -6 },
      { t: 'consolepc', x: 3, y: 1, dx: -1, run: function (c) {
        var wasMust = c.flagged('must_leave');
        c.flag('must_leave', 0); c.flag('bed_free', 1);
        c.leave();
        if (wasMust && NEU.act4 && NEU.act4.settle) NEU.act4.settle();
      } },
      { t: 'cityprop', v: 'dadbed', x: 11, y: 1 },
      { t: 'npc', x: 9, y: 2, solid: true, colour: '#EDE7DE', look: 'sans', run: function (c) {
        c.say([c.flagged('must_leave') ? 'go power the console off. then look at that crack.'
                                       : 'the console powers off at your desk. z on it when you are done.'], 'sans');
      } },
      { t: 'cityprop', v: 'homeposter', x: 6, y: 0, lines: ['a star map. one star has been circled twice.'] },
      { t: 'cityprop', v: 'homebooks', x: 14, y: 1, lines: ['books you bought and never opened.'] },
      { t: 'cityprop', v: 'sconce', x: 14, y: 1 },
      { t: 'cityprop', v: 'homebowl', x: 13, y: 3, lines: ['a bowl pushed under the bed, out of the way.'] },
      { t: 'cityprop', v: 'homestack', x: 5, y: 4, lines: ['school things, never sorted, never thrown out.'] },
      { t: 'cityprop', v: 'cat', x: 10, y: 3, lines: ['a cat watching the rain through the blinds.'] },
      { t: 'exit', x: 7, y: 6, to: 'a1_clearing', spawn: 'default', style: 'door', locked: 'bed_free',
        label: 'door', alt: { to: 'e3_hall', spawn: 'dad', when: 'quest:a4_home' },
        lines: ['* sans: go look at that crack first.'] }
    ],
    onEnter: function (c) {
      var must = c.flagged('must_leave'), i, door = null, ents = c.ents();
      for (i = 0; i < ents.length; i++) if (ents[i].t === 'exit') door = ents[i];
      if (door) {
        var home = NEU.quest && NEU.quest.has && NEU.quest.has('a4_home');
        door.to = home ? door.alt.to : 'a1_clearing';
        door.spawn = home ? door.alt.spawn : 'default';
      }
      c.flag('bed_free', must ? 0 : 1);
      if (must) {
        if (!c.flagged('wake_yap')) { c.flag('wake_yap', 1); c.say(WAKE_YAP, 'sans'); }
      } else if (!c.flagged('e6_intro')) {
        c.flag('e6_intro', 1);
        c.say(["morning. you're on the console again.",
               "the way out of it is the desk. z on the console, and it powers off.",
               "the door leads to the woods. i'd go. the woods have been waiting."], 'sans');
      }
    }
  });

  if (NEU.act4RoomsD && NEU.act4RoomsD.indexOf('e5_dad') < 0) NEU.act4RoomsD.push('e5_dad', 'e6_room', 'z0_workshop');
})();
