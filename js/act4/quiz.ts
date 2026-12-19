/* quiz.js — TV TIME. Tenna's game show, and the ranking.
   ───────────────────────────────────────────────────────────────────
   You break the television with a sword and a game show falls out.

   RULES THAT MAKE A QUIZ NOT-TEDIOUS:

   1. THE THRESHOLDS ARE PUBLISHED BEFORE THE FIRST QUESTION. A rank
      you cannot predict is a rank you did not earn. The board is on
      screen the whole time.

   2. THE TIMER IS GENEROUS AND VISIBLE, AND RUNNING OUT IS JUST A
      WRONG ANSWER. Twelve seconds is enough to read four options and
      still feel hurried. A timer that eliminates you turns knowledge
      into reflexes.

   3. YOU ARE TOLD THE ANSWER IMMEDIATELY, EVERY TIME. Twenty questions
      with the results at the end is an exam. Twenty questions with an
      instant reveal is a game show, and the difference is entirely in
      the pacing.

   4. FIVE CATEGORIES ROTATE. Five in a row about the castle makes the
      whole thing feel like one long question.

   5. NOTHING IS UNWINNABLE AND NOTHING IS FREE. Z still opens a room.
      Every rank opens its own room and all the ones below it, so a bad
      run is a smaller reward rather than no reward — which is what
      makes a second attempt appealing instead of obligatory.

   6. THE SHOW ENDS ON SCREEN, AND THEN IT TAKES YOU SOMEWHERE. The last
      answer used to be followed by a text panel and a countdown, which
      read as "nothing happened". The finale is now a sequence that plays
      by itself: the score counts up, the rank stamps down, the doors it
      opened light up on the board, Tenna bows, the television switches
      off like a CRT, and the prize corridor irises open behind it. Any
      key, click or tap skips straight to the switch-off; nothing waits
      for input.

   THE ONE TIMELINE. Every delay in the show goes through later(), which
   belongs to a numbered run. begin() and close() start a new run, so a
   callback queued by an old run finds its number stale and does
   nothing. No beat of a finished show can fire into a new one, and none
   can fire into a closed overlay. That is the whole class of bug the
   soft-lock at the end of the show came from.                        */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  function dbgLog(k,m){try{var D=NEU.debugger||(NEU.settings&&NEU.settings.debug);if(D&&D.log)D.log(k,m);}catch(e){}}
  var timerInputSeen=false;
  function qFirstInput(){if(!timerInputSeen){timerInputSeen=true;dbgLog('quiz','timer-started-on-first-input span='+span+' i='+i);}}

  var wrap = document.getElementById('quiz');
  if (!wrap) { NEU.quiz = { open: function () {} }; return; }
  function $(id) { return document.getElementById(id); }
  var elQ    = $('quizQ');
  var elCat  = $('quizCat');
  var elNum  = $('quizNum');
  var elOpts = $('quizOpts');
  var elBar  = $('quizBar');
  var elSay  = $('quizSay');
  var elTv   = $('quizTv');
  var elStage = wrap.querySelector('.quiz__stage') as HTMLElement | null;
  var elSet  = wrap.querySelector('.quiz__set') as HTMLElement | null;
  var elPod  = wrap.querySelector('.quiz__pod') as HTMLElement | null;
  var elBoard = $('quizBoard');
  var elRound = $('quizRound');
  var elTennaHost = $('quizTenna');
  var elEnd  = $('quizEnd');
  var beams  = wrap.querySelectorAll('.quiz__beam');
  function lights(on) { for (var k = 0; k < beams.length; k++) (beams[k] as any).hidden = !on; }

  /* Deep-night stepped backdrop (#05040B → #120D2A) with subtle faint lilac
     stage halo and sparse 2×2 stars, matching the rest of the game. */
  var Q_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var Q_BANDS = [
    { stop: 0.28, col: '#120D2A' },
    { stop: 0.52, col: '#0C0920' },
    { stop: 0.72, col: '#080614' },
    { stop: 0.88, col: '#06050D' },
    { stop: 1.00, col: '#05040B' }
  ];
  var Q_FALLBACK = 'radial-gradient(ellipse 62% 52% at 50% 42%, rgba(184,146,255,0.12) 0%, rgba(18,13,42,0.0) 70%), linear-gradient(180deg, #120D2A 0% 28%, #0C0920 28% 52%, #080614 52% 72%, #06050D 72% 88%, #05040B 88% 100%)';
  var bgUrl = null;
  function qHash(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function paintNightBackdrop(w, h, withStageHalo, starStep) {
    try {
      var bc = document.createElement('canvas');
      bc.width = w; bc.height = h;
      var bg = bc.getContext('2d');
      if (!bg) return null;
      bg.imageSmoothingEnabled = false;
      var y, x, bi, b, by, half = 4, d0, d1, t, colA, colB, thr;
      for (y = 0; y < h; y++) {
        bi = 0;
        while (bi < Q_BANDS.length - 1 && y >= Math.floor(Q_BANDS[bi].stop * h)) bi++;
        colA = Q_BANDS[bi].col; colB = null; t = 0;
        for (b = 0; b < Q_BANDS.length - 1; b++) {
          by = Math.floor(Q_BANDS[b].stop * h);
          d0 = by - half; d1 = by + half;
          if (y >= d0 && y < d1) {
            colA = Q_BANDS[b].col; colB = Q_BANDS[b + 1].col;
            t = (y - d0 + 0.5) / (half * 2);
            break;
          }
        }
        bg.fillStyle = colA; bg.fillRect(0, y, w, 1);
        if (colB) {
          bg.fillStyle = colB;
          for (x = 0; x < w; x += 2) {
            thr = (Q_BAYER[((x >> 1) & 3) + ((y & 3) << 2)] + 0.5) / 16;
            if (thr < t) bg.fillRect(x, y, 2, 1);
          }
        }
      }
      /* restrained lilac studio spotlight halo behind the centered stage (smooth stepped ellipses, no grid dots) */
      if (withStageHalo) {
        var cx0 = w * 0.5, cy0 = h * 0.42, rx = w * 0.46, ry = h * 0.42;
        for (y = 0; y < h; y += 2) {
          for (x = 0; x < w; x += 2) {
            var nx = (x + 1 - cx0) / rx, ny = (y + 1 - cy0) / ry;
            var dist = Math.sqrt(nx * nx + ny * ny);
            if (dist < 0.52) {
              bg.fillStyle = '#20153C'; bg.fillRect(x, y, 2, 2);
            } else if (dist < 0.80) {
              bg.fillStyle = '#181031'; bg.fillRect(x, y, 2, 2);
            } else if (dist < 1.02) {
              bg.fillStyle = '#130D2B'; bg.fillRect(x, y, 2, 2);
            }
          }
        }
      }
      /* sparse 2×2 star clusters (never noisy single-px dots) */
      var sy, sx, bx, sby, p;
      for (sy = 0; sy < h; sy += starStep) {
        for (sx = 0; sx < w; sx += starStep) {
          if (qHash(sx, sy, 13) > 0.58) continue;
          bx = sx + 2 + ((qHash(sx, sy, 31) * (starStep - 6)) | 0);
          sby = sy + 2 + ((qHash(sx, sy, 37) * (starStep - 6)) | 0);
          if (bx + 2 > w || sby + 2 > h) continue;
          p = qHash(sx, sy, 41);
          bg.fillStyle = p < 0.55 ? '#8C86A8' : (p < 0.85 ? '#B892FF' : '#E8E4F4');
          bg.fillRect(bx, sby, 2, 2);
        }
      }
      return bc;
    } catch (e) { return null; }
  }
  function styleBackdrop() {
    if (bgUrl === null) {
      bgUrl = '';
      var bc = paintNightBackdrop(320, 180, true, 32);
      try { if (bc && bc.toDataURL) bgUrl = bc.toDataURL('image/png') || ''; } catch (e) { bgUrl = ''; }
    }
    if (elTv) {
      elTv.style.backgroundColor = '#05040B';
      elTv.style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : Q_FALLBACK;
      elTv.style.backgroundSize = '100% 100%';
      elTv.style.backgroundRepeat = 'no-repeat';
      elTv.style.imageRendering = 'pixelated';
    }
    if (elStage) elStage.style.background = 'transparent';
  }

  var reduced = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduced = r; });

  /* ── the questions ──────────────────────────────────────────────
     POOL holds 30: six per category. A run draws four from each of
     the five categories (twenty in all), and the order is seeded:
     makeDeal(seed) returns the same run for the same seed, and a
     fresh Math.random seed each time the show begins. The categories
     run in one shuffled order that repeats four times, so no two
     consecutive questions share a category.
     Every question's options are shuffled too, and the index of the
     correct one is tracked with them. `a` in POOL is the index of the
     correct option before the shuffle. */
  var POOL = [
    /* THE PAGE: the site as it first loads. */
    ['THE PAGE', 'What does the tagline under the name say?',
      ['a small corner of the internet', 'a quiet place to rest', 'one piece of glass', 'nothing at all'], 0],
    ['THE PAGE', 'How many pieces of glass does the page have?',
      ['None', 'Two', 'One', 'Three'], 2],
    ['THE PAGE', 'What does the note under about say to do with the glass?',
      ['Click it', 'Drag it', 'Break it', 'Read it'], 1],
    ['THE PAGE', 'Which section comes right after about?',
      ['Deck', 'Contact', 'Panel', 'Work'], 3],
    ['THE PAGE', 'What is the light switch on the page called?',
      ['Nightlight', 'Starbulb', 'Cosmolight', 'Glowcube'], 2],
    ['THE PAGE', 'What does a pressed Sound toggle mean?',
      ['Sound is on', 'Sound is off', 'Muted until clicked', 'Hidden'], 0],

    /* THE CONSOLE: the library shelf. */
    ['THE CONSOLE', 'How many tiles are on the library shelf?',
      ['5', '6', '7', '8'], 2],
    ['THE CONSOLE', 'Which tile is the only warm one?',
      ['the dark', 'the woods', 'twenty seconds', 'dog 2'], 1],
    ['THE CONSOLE', 'What does the wax tycoon tile say about its record?',
      ['never played', '1 hr on record', '0.2 hrs on record', 'running'], 0],
    ['THE CONSOLE', 'What does dog 2 say when you try it?',
      ['Launching now', 'already running.', 'not for this device. not for any device yet.', 'still setting.'], 2],
    ['THE CONSOLE', 'Which tile says it has 1 hr on record?',
      ['skeleton simulator', 'the dark', 'wax tycoon', 'neu.ac'], 3],
    ['THE CONSOLE', 'What does the neu.ac tile say when you click it?',
      ['still setting.', 'already running.', 'launching...', 'the update server is asleep.'], 1],

    /* THE DARK: Acts I to III. */
    ['THE DARK', 'How many seconds must you last in the box?',
      ['10 seconds', '20 seconds', '30 seconds', '60 seconds'], 1],
    ['THE DARK', 'What lights your way in the dark room?',
      ['A lantern', 'A cosmolight', 'A torch', 'A candle'], 2],
    ['THE DARK', 'How many answers must you hear in the dark?',
      ['two', 'three', 'four', 'six'], 2],
    ['THE DARK', 'What do you come out holding after the twenty seconds?',
      ['a hammer', 'dog food?', 'a key', 'a coin'], 1],
    ['THE DARK', 'What must you get after feeding the dog?',
      ['a key', 'whatever the dog is chewing', 'the sword', 'a sandwich'], 1],
    ['THE DARK', 'Which objective comes right after "break the sword"?',
      ['find someone at the end of the page', 'feed the dog', 'open the door in the cube', 'last twenty seconds'], 2],

    /* THE CASTLE: Act IV, before the show. */
    ['THE CASTLE', 'What does the witch say first?',
      ['oh good. someone came.', 'welcome, traveller.', 'the castle is closed.', 'what do you want?'], 0],
    ['THE CASTLE', 'How many rooms does it take to unlock the castle?',
      ['3', '4', '5', '6'], 2],
    ['THE CASTLE', 'What do the rooms between here and the back do?',
      ['vanish', 'lock themselves', 'fill with water', 'turn to stone'], 1],
    ['THE CASTLE', 'How does the witch describe the thing in the back?',
      ['huge, quiet, polite', 'small, loud, very rude', 'tall, dark, sad', 'tiny, shy, friendly'], 1],
    ['THE CASTLE', 'What does the witch say she will do once the rooms are solved?',
      ['give you a sword', 'open the gate', 'leave the castle', 'deal with the rest'], 3],
    ['THE CASTLE', 'What is the witch very good at?',
      ['Cooking', 'Waiting', 'Fighting', 'Hiding'], 1],

    /* NEU: the settings and the rules of the show. */
    ['NEU', 'Which setting doubles the quiz timer?',
      ['reduce particles', 'larger text', 'thumb controls', 'relaxed quiz timer'], 3],
    ['NEU', 'How many seconds does each question give you?',
      ['8', '12', '15', '20'], 1],
    ['NEU', 'How many questions are in one run?',
      ['10', '15', '20', '30'], 2],
    ['NEU', 'Which rank needs at least 18 points?',
      ['T', 'S', 'A', 'B'], 1],
    ['NEU', 'Which slider shakes the screen?',
      ['camera wobble', 'impact level', 'shake gain', 'screen shake'], 3],
    ['NEU', 'Which setting reduces hit-stop?',
      ['reduce hit-stop', 'reduce particles', 'larger text', 'sound'], 0]
  ];
  var PER_CAT = 4, seedNext = null;
  /* ?seed=N pins every deal on this page load (reproducible show); no seed
     keeps the fresh-seed story path. seedNext (dev tenna seed) still wins. */
  var seedM = /[?&]seed=(-?\d+)/.exec((typeof location !== 'undefined' && location.search) || '');
  var urlSeed = seedM ? (+seedM[1] >>> 0) : null;

  /* mulberry-style LCG: small, deterministic, ES5 */
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  }
  function shuffle(a, r) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  /* A run: [category, question, options (shuffled), index of right one]. */
  function makeDeal(seed) {
    var r = (NEU.rand && NEU.rand.seeded) ? NEU.rand.seeded(seed) : rng(seed), cats = [], by = {}, out = [], k, c, n, order, idx, q;
    for (k = 0; k < POOL.length; k++) {
      c = POOL[k][0];
      if (!by[c]) { by[c] = []; cats.push(c); }
      by[c].push(POOL[k]);
    }
    shuffle(cats, r);
    for (c in by) if (by.hasOwnProperty(c)) shuffle(by[c], r);
    for (n = 0; n < PER_CAT; n++) {
      for (k = 0; k < cats.length; k++) {
        q = by[cats[k]][n];
        idx = shuffle([0, 1, 2, 3], r);
        out.push([q[0], q[1], idx.map(function (i) { return q[2][i]; }), idx.indexOf(q[3])]);
      }
    }
    return out;
  }
  var deal = makeDeal(urlSeed == null ? ((Math.random() * 4294967296) >>> 0) : urlSeed);

  /* ── the board ──────────────────────────────────────────────────*/
  var RANKS = [
    ['T', 20], ['S', 18], ['A', 16], ['A–', 14], ['B', 12],
    ['B–', 10], ['C', 7], ['C–', 4], ['Z', 0]
  ];
  function rankFor(score) {
    for (var i = 0; i < RANKS.length; i++) if (score >= RANKS[i][1]) return RANKS[i][0];
    return 'Z';
  }
  /* Ranks are cumulative: holding A opens A and everything under it. */
  function opens(rank) {
    var out = [], hit = false;
    for (var i = 0; i < RANKS.length; i++) {
      if (RANKS[i][0] === rank) hit = true;
      if (hit) out.push(RANKS[i][0]);
    }
    return out;
  }

  /* How long a question gives you. Twelve is the limit the header was
     written for. The relaxed switch in settings.js doubles it for a
     player who needs longer to read four options. It is read when a
     question starts, and the question keeps the number it started
     with (span below), so a switch thrown mid-question cannot leave
     the bar and the clock disagreeing about that question. */
  function limit() {
    var s = NEU.settings;
    return (s && s.relaxedQuiz) || (NEU.diff && NEU.diff.fpick([1, 1, 0, 0, 0, 0, 0])) ? 24 : 12;
  }
  var span = 12;
  var i = 0, score = 0, t = 0, tick = null, locked = false, open_ = false, clockOn = false, arming = false;
  /* Where the show is: idle | intro | ask | reveal | dodge | shoot |
     round3 | finale | off. `ended` is true from the finale on; the
     shoot phase and Tenna's faux Round 3 both run with i at 20, so
     "i ran past the last question" is not the same thing. */
  var state = 'idle', ended = false, leaving = false;
  var runRank: any = 'Z', bestRank = 'Z';
  /* Dev/test only. The pacing between questions is most of what makes
     this feel like a game show, so it cannot be tuned down for real
     players — but a test that has to sit through twenty 1.5-second
     reveals is a test nobody runs. */
  var fast = false;
  function pace(ms) { return fast ? 0 : (reduced ? Math.min(ms, 400) : ms); }

  /* ── the one timeline ───────────────────────────────────────────*/
  var run = 0, timers = [];
  /* An overlay above the show owns the player, so the show's clock
     must not run behind it: the keydown guard below already yields
     to settings/menu/confirmExit, but the intervals and later() kept
     firing, burning questions (and expiring dodge/shoot phases)
     while the "Leave Quiz?" prompt was still up. Timers defer until
     the overlay is gone; the run check still kills every beat of a
     closed or restarted show. */
  function overlayOwns() {
    return !!((NEU.settings && NEU.settings.open_) ||
        (NEU.menu && NEU.menu.active) || (NEU.dummy && NEU.dummy.active) ||
        document.getElementById('confirmExit'));
  }
  function later(fn, ms) {
    var r = run;
    var id = setTimeout(function () {
      var k = timers.indexOf(id);
      if (k >= 0) timers.splice(k, 1);
      if (r !== run || !open_) return;
      if (overlayOwns()) { later(fn, 100); return; }
      fn();
    }, pace(ms));
    timers.push(id);
    return id;
  }
  function stopTimers() {
    clearInterval(tick); tick = null; clockOn = false;
    for (var k = 0; k < timers.length; k++) clearTimeout(timers[k]);
    timers = [];
  }

  /* Tenna is a character, not a text box. Every line he says is
     keyed to a moment in the show. His voice, from the wiki:
     desperate, needy, takes the ranking personally, insults
     Spamton (BAD CAR! SMALL NOSE!), and talks to the audience.
     COWABUNGA-DERO is his catchphrase. */
  var TENNA = {
    intro: [
      "WELCOME! YES! TO THE SHOW! i am TENNA and this is TV TIME!",
      "twenty questions. four buttons. one of you. COWABUNGA-DERO!",
      "the board is right there. i am not hiding it. i would NEVER."
    ],
    right: [
      "CORRECT! the audience loves you.",
      "YES! that is the smooth taste of TV TIME!",
      "obviously. obviously correct.",
      "you knew that one. i saw you know it."
    ],
    wrong: [
      "NO! it was ",
      "WRONG! the answer was "
    ],
    slow: "TOO SLOW! the answer was ",
    finish: "AND THAT IS THE SHOW! COWABUNGA-DERO!",
    /* His reaction to the final rank. Takes it personally. */
    rank: {
      'T': 'T! ULTIMATE! i... i have nothing bad to say.',
      'S': 'S! PERFECT! okay. okay. that is fine.',
      'A': 'A! AWESOME! ...for now.',
      'A–': 'A! well. almost awesome.',
      'B': 'B! NOT BAD! which is the worst thing you can be.',
      'B–': 'B! not bad. not good either. just... there.',
      'C': 'C! KINDA SLOW! like a certain salesman i know.',
      'C–': 'C! you are testing my patience. and my show.',
      'Z': 'Z! VERY SLOW! BAD CAR! SMALL NOSE! ...SALESMAN.'
    },
    prizes: "and now... TO THE PRIZES! the tv is always on. come back any time!"
  };
  /* How he takes each rank: a pose and a face on his screen. */
  var TAKES = {
    'T': ['cheer', 'stars'], 'S': ['cheer', 'stars'],
    'A': ['point', 'happy'], 'A–': ['point', 'happy'],
    'B': ['shrug', 'smug'],  'B–': ['shrug', 'smug'],
    'C': ['shrug', 'sad'],   'C–': ['shrug', 'sad'],
    'Z': ['shock', 'shock']
  };

  /* ── Tenna, from the game's own sheets ──────────────────────────
     Each pose is a horizontal strip in NEU.sheets: [sheet, frames,
     hold, loopTail]; the fps comes from the sheet. He is drawn 1:1 into a 140 x 146 canvas with his feet
     on the bottom row; CSS scales the canvas by whole stage units.
     The face on his own screen is part of every pose sprite, so the
     expression (look.face) is shown as a head portrait in the box. */
  var POSES = {
    idle:  ['tvTenPodium', [0], 0, 0],
    point: ['tvTenPoint',  [0], 0, 0],
    cheer: ['tvTenCheer',  [0, 1, 2, 3, 4], 3, 2],
    shrug: ['tvTenShrug',  [0], 0, 0],
    shock: ['tvTenShock',  [0], 0, 0],
    bow:   ['tvTenBow',    [0, 1, 2], 2, 0]
  };
  var FACES = { grin: 0, smug: 1, wink: 2, happy: 3, stars: 4, shock: 5, sad: 6, off: 7 };
  var tcv = $('quizTenna'), fcv2 = $('quizFace');
  /* Sprites are plain elements whose sheet comes from a CSS rule on
     [data-s], placed in percentages of their 140x146 (or 72x56) box. */
  function mk(host) {
    if (!host) return null;
    var e: any = document.createElement('i');
    e.style.cssText = 'position:absolute;display:none;background-repeat:no-repeat;image-rendering:pixelated';
    e.__k = '';
    host.appendChild(e);
    return e;
  }
  var tSpr = mk(tcv), fSpr = mk(fcv2), fSt = mk(fcv2);
  var look = { pose: 'idle', face: 'grin' }, poseAt = 0, talkUntil = 0;
  /* 3-step settle on each pose change (CSS keyframes on the child sprite, off under reduced motion) */
  function swap() { if (reduced || !tcv) return; tcv.classList.remove('is-swap'); void tcv.offsetWidth; tcv.classList.add('is-swap'); }
  function pose(p, f) { if (p !== look.pose) { poseAt = clock; swap(); } look.pose = p; if (f) look.face = f; paint(); }

  /* sheet cell fr at (dx, dy) in a W x H box; only touches the DOM on change */
  function put(e, key, fr, dx, dy, W, H) {
    var sh = NEU.sheets[key];
    if (!e || !sh) return;
    var k = key + fr + '@' + dx + ',' + dy;
    if (e.__k === k) return;
    e.__k = k;
    var cols = sh.cols || 1, st = e.style;
    st.display = 'block';
    e.setAttribute('data-s', key);
    st.left = (dx / W * 100) + '%'; st.top = (dy / H * 100) + '%';
    st.width = (sh.fw / W * 100) + '%'; st.height = (sh.fh / H * 100) + '%';
    st.backgroundSize = (cols * 100) + '% 100%';
    st.backgroundPosition = (cols > 1 ? fr / (cols - 1) * 100 : 0) + '% 0';
  }
  function paint() { paintPose(clock); drawFace(clock); }
  function hide(e) { if (e && e.__k) { e.__k = ''; e.style.display = 'none'; } }

  /* index into P[1]: play once, or (loopTail P[3]) play the head once then
     cycle the last P[3] frames, 3 sheet ticks each = 2.67 changes/s, under the 3 Hz flash ceiling */
  function poseIdx(P, fps, age) {
    var n = P[1].length, step = Math.floor(age * fps), head;
    if (!P[3]) return Math.min(n - 1, step);
    head = n - P[3];
    if (step < head) return step;
    return head + Math.floor((step - head) / 3) % P[3];
  }
  function paintPose(clock) {
    var P = POSES[look.pose] || POSES.idle, sh = NEU.sheets[P[0]];
    var k = P[2];
    if (!reduced && sh.fps) k = poseIdx(P, sh.fps, clock - poseAt);
    /* one 2.5 Hz beat: 1 px bob, 2 px while a host line is on */
    var beat = Math.floor(clock * 2.5) % 2, bob = reduced ? 0 : (clock < talkUntil ? beat * 2 : beat);
    /* the point pose stands 1 px further right, as in the game */
    put(tSpr, P[0], P[1][k], 70 + (look.pose === 'point' ? 1 : 0) - sh.ax, 146 - sh.ay - bob, 140, 146);
  }

  function drawFace(clock) {
    if (look.face === 'static') {
      put(fSpr, 'tvFaces', 7, 0, 0, 72, 56);
      put(fSt, 'tvStatic', reduced ? 0 : Math.floor(clock * 12) % 7, 18, 28, 72, 56);
    } else {
      put(fSpr, 'tvFaces', FACES[look.face] || 0, 0, 0, 72, 56);
      hide(fSt);
    }
  }

  /* ── confetti ───────────────────────────────────────────────────
     One full-screen canvas over the picture. Nothing spawns under
     reduced motion or with the reduce-particles switch on, and the
     pool is capped, so a perfect run cannot bury the screen. */
  var fcv: any = $('quizFx');
  var fg = fcv && fcv.getContext ? fcv.getContext('2d') : null;
  var bits = [], fxW = 0, fxH = 0, DPR = 1, fxDirty = false, flashes = [];
  var CONF = ['#FFD34E', '#FF8ACF', '#7BE38A', '#4FC3F7', '#FF4D6A', '#F4F0FF'];
  function noBits() { return reduced || !!(NEU.settings && NEU.settings.particles); }
  function sizeFx() {
    if (!fcv) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    fxW = window.innerWidth || 800; fxH = window.innerHeight || 600;
    fcv.width = (fxW * DPR) | 0; fcv.height = (fxH * DPR) | 0;
  }
  function burst(n, x, y, vx, vy, spread) {
    if (!fg || noBits()) return;
    for (var k = 0; k < n && bits.length < 240; k++) {
      bits.push({ x: x, y: y,
                  vx: vx + (Math.random() - 0.5) * spread,
                  vy: vy + (Math.random() - 0.5) * spread * 0.6,
                  r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14,
                  s: 5 + Math.random() * 5, c: CONF[(Math.random() * CONF.length) | 0],
                  life: 2.2 + Math.random() * 1.2 });
    }
  }
  /* gigapack verdict + rank icons; noBits() gates them with the confetti */
  var RANK_ICON = { T: 'fxGigThumb', S: 'fxGigRankS', Z: 'fxGigNO' };
  function flashIcon(k, x, y, sc) {
    if (!fg || noBits()) return;
    flashes.push({ k: k, x: x, y: y, t: .9, d: .9, sc: sc || 3 });
  }
  function stepFx(dt) {
    var q;
    if (!fg) return;
    for (q = flashes.length - 1; q >= 0; q--) {
      flashes[q].t -= dt;
      if (flashes[q].t <= 0) flashes.splice(q, 1);
    }
    if (!bits.length && !flashes.length) {
      if (fxDirty) { fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, fcv.width, fcv.height); fxDirty = false; }
      return;
    }
    fxDirty = true;
    fg.setTransform(DPR, 0, 0, DPR, 0, 0);
    fg.clearRect(0, 0, fxW, fxH);
    for (q = 0; q < flashes.length; q++) {
      var fl = flashes[q];
      if (NEU.fxBurst) NEU.fxBurst(fg, fl.k, fl.x, fl.y, 1 - fl.t / fl.d, fl.sc);
    }
    for (var k = bits.length - 1; k >= 0; k--) {
      var b = bits[k];
      b.vy += 760 * dt; b.vx *= 1 - 0.9 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.life -= dt;
      if (b.life <= 0 || b.y > fxH + 24) { bits.splice(k, 1); continue; }
      var w = Math.max(1, b.s * Math.abs(Math.cos(b.r)));
      fg.globalAlpha = Math.min(1, b.life * 2);
      fg.fillStyle = b.c;
      fg.fillRect(Math.round(b.x - w / 2), Math.round(b.y), Math.round(w) || 1, Math.round(b.s * 0.6) || 1);
    }
    fg.globalAlpha = 1;
  }
  function clearFx() {
    bits = [];
    flashes = [];
    if (fg && fcv) { fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, fcv.width, fcv.height); }
    fxDirty = false;
  }

  /* ── the studio's frame loop ────────────────────────────────────
     Tenna and the confetti, while the overlay is open and only then. */
  var looping = false, clock = 0, lastNow = 0;
  function frame(now: any, dtSec?: any) {
    if (!open_) { looping = false; return; }
    if (!NEU.kernel) requestAnimationFrame(frame);
    var dt = dtSec > 0 ? dtSec : (now - lastNow) / 1000;
    lastNow = now;
    if (!(dt > 0) || dt > 0.05) dt = 0.016;
    clock += dt;
    paint();
    stepFx(dt);
    /* P1-11: dodge/shoot step on this kernel accumulator at their
       fixed 33 ms step instead of a private setInterval clock. */
    if (phase === 'dodge' || phase === 'shoot') {
      if (phaseStepper) {
        /* P2-4: kernel accumulator at the fixed 33 ms step (was phaseAcc). */
        phaseStepper.advance(dt * 1000, function () {
          if (phase === 'dodge') dodgeTick(); else if (phase === 'shoot') shootTick();
        });
        if (phaseStepper.acc >= DT) phaseStepper.acc = 0;   /* cap debt dropped, as the old guard did */
      } else {
        phaseAcc += dt;
        var guard = 0;
        while (phaseAcc >= DT && guard++ < 4 && (phase === 'dodge' || phase === 'shoot')) {
          phaseAcc -= DT;
          if (phase === 'dodge') dodgeTick(); else shootTick();
        }
        if (guard >= 4) phaseAcc = 0;
      }
    }
  }
  function startLoop() {
    if (looping || typeof requestAnimationFrame !== 'function') return;
    looping = true; lastNow = 0;
    if (!NEU.kernel) requestAnimationFrame(frame);
  }
  addEventListener('resize', function () { if (open_) sizeFx(); });

  /* Arrows walk the answers (optionKey below); Tab does nothing here. */

  var lastFocus = null;

  function open() {
    if (open_) return;
    open_ = true;
    styleBackdrop();
    /* Frames load on first open, not at init, so a player who never
       opens the quiz does not fetch the intro. Once per page. */
    if (!introPre) {
      introPre = true;
      if (NEU.seqReady && introSheet()) for (var fi = 0; fi < INTRO_N; fi++) NEU.seqReady(introSheet(), fi);
    }
    if (NEU.diff) NEU.diff.begin();   /* latch the tier for this show's question clocks */
    /* Where to put the player back when they leave. Only captured once
       per visit, so a replay cannot overwrite it with a button inside. */
    if (!lastFocus) lastFocus = document.activeElement;
    /* The show owns the screen. A line still on the room's box (the
       break narration, a replay) sat on top of the first question. */
    if (NEU.hush) NEU.hush();
    wrap.hidden = false;
    NEU.activeMinigame = 'quiz';        /* the room underneath must not move or take Escape */
    document.body.classList.add('is-playing');
    if (NEU.quest) { NEU.quest.lock(true); NEU.quest.mark('a4_tenna'); }
    sizeFx();
    paint(); startLoop();
    if (NEU.kernel) NEU.kernel.push('quiz');
    begin();
  }

  /* A fresh show, from the top. It owns all the per-run state,
     including whether each physical phase has run yet. */
  function begin() {
    run++;
    stopTimers();
    stopPhase();
    clearFx();
    var seedSrc = seedNext != null ? 'dev' : (urlSeed != null ? 'url' : 'random');
    var seedUsed = seedNext != null ? seedNext : (urlSeed != null ? urlSeed : ((Math.random() * 4294967296) >>> 0));
    deal = makeDeal(seedUsed);
    seedNext = null;
    var _cats={},_nc=0; for(var _di=0;_di<deal.length;_di++){if(!_cats[deal[_di][0]]){_cats[deal[_di][0]]=1;_nc++;}}
    dbgLog('quiz','deal n='+deal.length+' cats='+_nc+' seedSrc='+seedSrc+' seed='+seedUsed);
    timerInputSeen=false;
    i = 0; score = 0; locked = false; ended = false; leaving = false;
    dodged = false; shot = false;
    wrap.classList.remove('is-finale', 'is-off');
    lights(false);
    if (elEnd) { elEnd.hidden = true; elEnd.innerHTML = ''; }
    if (elOpts) elOpts.innerHTML = '';
    if (elQ) elQ.textContent = '';
    if (elBar) { elBar.style.width = '100%'; elBar.classList.remove('is-low'); }
    board();
    roundBanner('ROUND 1: THE LEGEND OF TENNA');
    state = 'intro';
    dbgLog('quiz','phase intro i='+i);
    host('');
    /* the set warms up like an old television, then he is on */
    if (!fast && !reduced) { wrap.classList.remove('is-on'); void wrap.offsetWidth; wrap.classList.add('is-on'); }
    pose('cheer', 'static');
    /* No options exist yet: focus rests on the overlay itself. */
    if (wrap.focus) { wrap.setAttribute('tabindex', '-1'); wrap.focus(); }
    playIntro();
  }

  /* ── the cold open ──────────────────────────────────────────────
     Deltarune Ch3 "TV Time" intro (fanIntro, 158 frames, 320x240) plays once
     per open, before Tenna's first line. It draws on the question canvas at
     the stage's 2/3 scale, on the show's own later() clock, so close() and
     begin() stop it with everything else. Skipped under reduced motion, in
     dev fast mode. A frame not yet loaded is held; the intro ends if frame 0
     stays missing for 0.6 s, or after twice its nominal length. Skip keys
     are the quiz's confirm and cancel keys; they never answer a question
     (see the keydown handler). */
  var INTRO_FPS = 30, INTRO_N = 158;
  var INTRO_SKIP = { z: 1, Z: 1, x: 1, X: 1, Enter: 1, ' ': 1 };
  var introOn = false, introF = 0;
  function introSheet() { return NEU.sheets && NEU.sheets.fanIntro; }
  var introPre = false, introTicks = 0;
  function introTick() {
    if (!introOn) return;
    /* counted in show ticks, not wall time, so it follows the later() clock */
    if (++introTicks > 2 * INTRO_N) return endIntro();
    if (introF >= INTRO_N) return endIntro();
    /* frame not in yet: hold it; frame 0 gets at most 0.6 s before we give up */
    if (!NEU.seqReady(introSheet(), introF)) {
      if (introF === 0 && introTicks > INTRO_FPS * 0.6) return endIntro();
      return later(introTick, 1000 / INTRO_FPS);
    }
    if (!introDraw(introF)) return endIntro();
    introF++;
    later(introTick, 1000 / INTRO_FPS);
  }
  function setIntroStageChrome(active) {
    if (cv) cv.style.background = active ? 'transparent' : '';
    if (elSet) {
      elSet.style.backgroundImage = active ? 'none' : '';
      elSet.style.backgroundColor = active ? 'transparent' : '';
    }
    if (elPod) elPod.style.visibility = active ? 'hidden' : '';
    if (elBoard) elBoard.style.visibility = active ? 'hidden' : '';
    if (elRound) elRound.style.visibility = active ? 'hidden' : '';
    if (elTennaHost) elTennaHost.style.visibility = active ? 'hidden' : '';
  }
  function introDraw(f) {
    if (!cx || !NEU.sheetDraw || !NEU.gfx) return false;
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('quiz');
    root.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    /* Leave the intro canvas transparent so #quizTv's single seamless deep-night backdrop shows behind the logo. */
    var ok = NEU.sheetDrawPixi ? NEU.sheetDrawPixi(root, 'fanIntro', cv.width / 2, cv.height / 2, { frame: f, scale: 2 / 3 }) : false;
    if (ok) {
      cx.setTransform(1, 0, 0, 1, 0, 0);
      gfx.present('quiz', cv);
    }
    return ok;
  }
  function playIntro() {
    if (fast || reduced || !introSheet() || !cv) { setIntroStageChrome(false); return afterIntro(); }
    introOn = true; introF = 0; introTicks = 0;
    setIntroStageChrome(true);
    cv.hidden = false;
    introTick();
  }
  /* Natural end or skip. stopTimers() drops the pending frame tick. */
  function endIntro() {
    if (!introOn) return;
    introOn = false;
    stopTimers();
    if (cx) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); }
    setIntroStageChrome(false);
    cv.hidden = true;
    if (NEU.gfx && NEU.gfx.mounted === 'quiz') NEU.gfx.release('quiz');
    afterIntro();
  }
  function afterIntro() {
    later(function () { pose('cheer', 'grin'); host(TENNA.intro[0]); }, 450);
    later(function () { pose('point', 'wink'); host(TENNA.intro[1]); }, 1900);
    later(function () { pose('shrug', 'smug'); host(TENNA.intro[2]); }, 3300);
    later(ask, 4700);
  }

  function close() {
    /* Idempotent. The confirm prompt can still be up when the finale
       hands you to the corridor, and its "yes" must not unlock the
       objectives panel over a running room. */
    if (!open_) return;
    open_ = false;
    if (NEU.gfx) NEU.gfx.release('quiz');
    if (NEU.kernel && NEU.kernel.current() === 'quiz') NEU.kernel.pop();
    run++;
    ended = false; leaving = false; state = 'idle';
    dbgLog('quiz','phase idle i='+i);
    introOn = false;
    setIntroStageChrome(false);
    if (cv) cv.hidden = true;
    stopTimers();
    stopPhase();
    clearFx();
    wrap.hidden = true;
    wrap.classList.remove('is-on', 'is-finale', 'is-off');
    lights(false);
    if (NEU.activeMinigame === 'quiz') NEU.activeMinigame = null;
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  function host(s) { talkUntil = clock + Math.min(1.5, 0.3 + (s || '').length * 0.03); if (elSay) elSay.textContent = s; }

  function board() {
    var el = $('quizBoard');
    if (!el) return;
    el.innerHTML = RANKS.map(function (r) {
      return '<span><b>' + r[0] + '</b>' + r[1] + '+</span>';
    }).join('');
  }
  function chips() { var el = $('quizBoard'); return el ? el.children : []; }

  function roundBanner(text) {
    var el = $('quizRound');
    if (el) { el.textContent = text; el.hidden = !text; }
  }

  /* restart a CSS animation on an element that may already carry it */
  function again(el, cls) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  function ask() {
    /* Round break: after question 10, the DODGE FIRE phase runs
       before the second half. In fast mode the dodge is a no-op
       (dodgeStart calls dodgeDone immediately). Whether a phase has
       run is its own flag, reset by begin(). */
    if (i === 10 && !dodged) { dodged = true; dodgeStart(8); return; }
    /* Round 2 Phase B: after the last question, SHOOT THE TARGETS. */
    if (i >= deal.length && !shot) { shot = true; shootStart(8); return; }
    if (i >= deal.length) { finish(); return; }
    state = 'ask';
    timerInputSeen=false;
    if(i===0) dbgLog('quiz','phase ask i='+i);
    locked = false;
    var q = deal[i];
    if (elCat) elCat.textContent = q[0];
    if (elNum) elNum.textContent = (i + 1) + ' / ' + deal.length + '   ·   ' + score + ' right';
    if (elQ) { elQ.textContent = q[1]; again(elQ, 'is-in'); }
    pose('point', ['grin', 'smug', 'wink'][i % 3]);
    if (elOpts) {
      elOpts.innerHTML = '';
      q[2].forEach(function (opt, n) {
        var b = document.createElement('button');
        b.className = 'quiz__o';
        b.innerHTML = '<b>' + 'ABCD'[n] + '</b>' + opt;
        b.addEventListener('click', function () { answer(n); });
        b.addEventListener('focus', function () { if (!arming) startClock();
          var all = elOpts.children, k;
          for (k = 0; k < all.length; k++) all[k].classList.remove('is-sel');
          b.classList.add('is-sel');
        });
        elOpts.appendChild(b);
      });
      /* Put the caret on option A each question, so arrows and Enter
         answer at once and the twelve-second timer is not spent
         looking for the first answer. */
      arming = true;
      if (elOpts.firstChild && (elOpts.firstChild as any).focus) (elOpts.firstChild as any).focus();
      arming = false;
    }
    span = limit();
    t = span;
    clearInterval(tick); tick = null; clockOn = false;
    if (elBar) { elBar.classList.remove('is-low'); elBar.style.width = '100%'; }
    /* P1-32 read-first: the clock starts on the first input, not on the
       reveal of the question. Reading is not the scored skill. */
  }
  function startClock() {
    if (clockOn || tick) return;
    clockOn = true;
    tick = setInterval(function () {
      if (overlayOwns()) return;
      t -= 0.1;
      if (elBar) {
        elBar.style.width = Math.max(0, (t / span) * 100) + '%';
        if (t < 3) elBar.classList.add('is-low');
      }
      /* Running out is a wrong answer, not an ejection. */
      if (t <= 0) { clearInterval(tick); tick = null; answer(-1); }
    }, 100);
  }

  function answer(n) {
    if (locked || state !== 'ask' || overlayOwns()) return;
    qFirstInput();
    locked = true;
    state = 'reveal';
    clearInterval(tick); tick = null; clockOn = false;
    var q = deal[i], right = q[3];
    var btns = elOpts ? elOpts.children : [];
    for (var k = 0; k < btns.length; k++) {
      if (k === right) btns[k].classList.add('is-right');
      else if (k === n) btns[k].classList.add('is-wrong');
    }
    if (n === right) {
      score++;
      host(TENNA.right[(Math.random() * TENNA.right.length) | 0]);
      pose('cheer', 'happy');
      var b = btns[right] && btns[right].getBoundingClientRect ? btns[right].getBoundingClientRect() : null;
      if (b) { burst(16, b.left + b.width / 2, b.top + b.height / 2, 0, -260, 520); flashIcon('fxGigOK', b.left + b.width / 2, b.top + b.height / 2, 3); }
      if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    } else {
      host(n < 0
        ? TENNA.slow + 'ABCD'[right] + "."
        : TENNA.wrong[(Math.random() * TENNA.wrong.length) | 0] + 'ABCD'[right] + ".");
      pose('shrug', n < 0 ? 'sad' : 'shock');
      var wb = n >= 0 && btns[n] && btns[n].getBoundingClientRect ? btns[n].getBoundingClientRect() : null;
      flashIcon('fxGigNO', wb ? wb.left + wb.width / 2 : fxW / 2, wb ? wb.top + wb.height / 2 : fxH * 0.4, 3);
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    }
    if (elNum) elNum.textContent = (i + 1) + ' / ' + deal.length + '   ·   ' + score + ' right';
    i++;
    later(ask, 1500);
  }

  /* ── the finale ─────────────────────────────────────────────────
     A sequence, not a screen. Each beat queues the next on the one
     timeline, so a skip (stopTimers, then land()) or a close can cut
     it anywhere without a beat firing late. */
  function finish() {
    if (!open_ || ended) return;
    stopTimers();
    stopPhase();
    ended = true; leaving = false; state = 'finale';
    dbgLog('quiz','phase finale i='+i+' score='+score);
    roundBanner('');
    runRank = rankFor(score); bestRank = runRank;
    if (NEU.save) {
      /* Only ever improves. A worse re-run must not close a door that
         is already open. */
      var prev = NEU.save.data.quiz;
      var best = (prev && prev.score > score) ? prev : { rank: runRank, score: score };
      NEU.save.data.quiz = best;
      NEU.save.flag('quiz_rank', best.rank);
      opens(best.rank).forEach(function (r) { NEU.save.flag('rank:' + r, 1); });
      NEU.save.capture();
      bestRank = best.rank;
    }
    if (NEU.quest) NEU.quest.mark('a4_rank');
    if (elOpts) elOpts.innerHTML = '';
    if (elQ) elQ.textContent = '';
    if (elEnd) {
      elEnd.hidden = false;
      elEnd.innerHTML =
        '<p class="quiz__fin">AND THAT’S THE SHOW!</p>' +
        '<p class="quiz__score"><b id="quizTally">0</b> / ' + deal.length + '</p>' +
        '<p class="quiz__rank" id="quizRank"></p>' +
        '<p class="quiz__doors" id="quizDoors"></p>' +
        '<button type="button" class="quiz__go" id="quizGoBtn">to the doors →</button>' +
        (runRank === 'Z' ? '<button type="button" class="quiz__go" id="quizCheatBtn" style="margin-top:8px;opacity:.55">cheat (you didn\'t see this)</button>' : '') +
        '<p class="quiz__small">the show takes you there on its own. enter or a tap goes now.</p>';
      var go_ = $('quizGoBtn');
      if (go_) {
        go_.addEventListener('click', skip);
        /* Off the dead option buttons, onto the one thing to press. */
        if (go_.focus) go_.focus();
      }
      var cheat_ = $('quizCheatBtn');
      if (cheat_) {
        cheat_.addEventListener('click', function () {
          if (NEU.save) {
            NEU.save.flag('quiz_rank', 'T');
            NEU.save.flag('rank:T', 1); NEU.save.flag('rank:S', 1); NEU.save.flag('rank:A', 1);
            NEU.save.data.quiz = { rank: 'T', score: 20 };
            NEU.save.capture();
          }
          if (NEU.quest) NEU.quest.mark('a4_rank');
          if (NEU.talk) NEU.talk(['you cheated. tenna would be furious.', 'you are now rank T.'], 'narr');
          skip();
        });
      }
    }
    wrap.classList.add('is-finale');
    lights(true);
    host(TENNA.finish);
    pose('cheer', 'stars');
    if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger(3);
    burst(80, 0, fxH, 560, -820, 420);
    burst(80, fxW, fxH, -560, -820, 420);
    later(tally, 1000);
  }

  /* the score counts up, one tick per right answer */
  function tally() {
    var el = $('quizTally'), n = 0;
    (function step() {
      if (n >= score) { later(stamp, 450); return; }
      n++;
      if (el) el.textContent = String(n);
      if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
      later(step, 70);
    })();
  }

  /* the rank comes down like a rubber stamp, and he takes it personally */
  function stamp() {
    showRank(true);
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    var take = TAKES[runRank] || TAKES.Z;
    pose(take[0], take[1]);
    host(score + ' OUT OF ' + deal.length + '! ' + (TENNA.rank[runRank] || ''));
    if (score >= 12) burst(50, fxW / 2, fxH * 0.45, 0, -420, 760);
    flashIcon(RANK_ICON[runRank] || 'fxGigRank' + runRank.charAt(0), fxW / 2, fxH * 0.45, 5);
    later(doors, 1300);
  }
  function showRank(animate) {
    var t_ = $('quizTally'), r = $('quizRank');
    if (t_) t_.textContent = String(score);
    if (!r || r.textContent) return;
    r.textContent = runRank;
    if (animate) again(r, 'is-stamped');
  }

  /* the doors it opened light up on the board, from Z upward */
  function doors() {
    var n = opens(bestRank).length, k = 0, cs = chips();
    (function light() {
      if (k >= n) { doorsLine(); later(prizes, 900); return; }
      var c = cs[RANKS.length - 1 - k];
      if (c) c.classList.add('is-lit');
      if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
      k++;
      later(light, 140);
    })();
  }
  function doorsLine() {
    var n = opens(bestRank).length, el = $('quizDoors'), cs = chips();
    for (var k = 0; k < n; k++) if (cs[RANKS.length - 1 - k]) cs[RANKS.length - 1 - k].classList.add('is-lit');
    if (!el || el.textContent) return;
    el.textContent = n + ' door' + (n === 1 ? '' : 's') + ' just unlocked. all of them are yours.' +
      (bestRank !== runRank ? ' your best is still ' + bestRank + ', and the best is the one that counts.' : '');
  }

  function prizes() {
    host(TENNA.prizes);
    pose('bow', 'happy');
    later(off, 1800);
  }

  /* The television switches off: the picture folds to a bright line,
     the line to a dot, the dot to black. Then the corridor. */
  function off() {
    if (!open_ || state === 'off') return;
    state = 'off';
    dbgLog('quiz','phase off i='+i);
    pose('bow', 'off');
    if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
    wrap.classList.add('is-off');
    later(go, reduced ? 320 : 720);
  }

  /* Any key, click or tap on the finale. Every beat lands at once, so
     what you skip to is the result, and then the set switches off. */
  function skip() {
    if (!open_ || !ended || leaving || overlayOwns()) return;
    leaving = true;
    stopTimers();
    showRank(false);
    doorsLine();
    host(score + ' OUT OF ' + deal.length + '! ' + TENNA.prizes);
    later(off, 500);
  }

  /* Off the stage and into the prize corridor the show was always
     meant to open, through a slower iris than a door gets. */
  function go() {
    if (!open_ || !ended) return;
    close();
    if (NEU.engine && NEU.engine.enter) NEU.engine.enter('g_hall', undefined, { iris: reduced ? 0.22 : 1.1 });
  }

  /* ── the physical challenge: DODGE FIRE ─────────────────────────
     Round 1 Phase B. Fire rains; the SOUL (a red heart) dodges for a
     fixed duration. This is the DODGE FIRE minigame from the Tenna
     boss battle, adapted to the quiz canvas.

     Gated behind `fast`: tests drive the show with fast(true), which
     collapses pacing to zero, so dodgeStart hands straight to
     dodgeDone and the phase is a no-op. Real players get it all.

     BOTH PHASES SHARE ONE LOOP HANDLE AND ONE `phase` NAME, AND
     stopPhase() NULLS THEM. The first version cleared each interval
     but kept its handle, and the handle doubled as "is this phase
     live" — so once the shoot phase had run, its key handler stayed
     armed for the rest of the session and ate every Enter on the end
     screen. That was the soft-lock at the end of the show. */
  var cv: any = $('quizCanvas');
  var cx = cv ? cv.getContext('2d') : null;
  var soul = { x: 240, y: 210 }, dodgeTime = 0, dodgeHits = 0;
  var fires = [];
  var phase = null, phaseLoop = null, phaseAcc = 0, dodged = false, shot = false;
  var DT = 0.033;
  var phaseStepper = NEU.kernel && NEU.kernel.createStepper ? NEU.kernel.createStepper({ step: DT, maxSteps: 4 }) : null;

  /* The minigames keep their 480x240 logic (speeds, hit tests, timers)
     but draw on the game's own 320x160 canvas through a 2/3 transform,
     so a native sprite lands on whole pixels and CSS doubles it.
     MINI: x, y in the tvMini atlas, frame w, h, origin ox, oy. */
  var MINI = {
    shock:  [0, 0, 64, 64, 32, 32],    window: [192, 0, 50, 53, 25, 26],
    aim:    [0, 64, 34, 52, 22, 26],   cowboy: [34, 64, 24, 41, 12, 12],
    hit:    [58, 64, 41, 40, 20, 20],  cross:  [324, 64, 32, 32, 16, 16],
    soul:   [0, 116, 20, 20, 10, 10],  fire:   [180, 116, 14, 14, 7, 14]
  };
  function spr(key, fr, x, y) {
    var a = MINI[key], im = NEU.sheetReady(NEU.sheets.tvMini);
    if (!a || !im) return false;
    cx.save();
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.imageSmoothingEnabled = false;
    cx.drawImage(im, a[0] + fr * a[2], a[1], a[2], a[3],
                 Math.round(x * 2 / 3 - a[4]), Math.round(y * 2 / 3 - a[5]), a[2], a[3]);
    cx.restore();
    return true;
  }
  function mini(on) {
    if (cx) { cx.setTransform(2 / 3, 0, 0, 2 / 3, 0, 0); cx.imageSmoothingEnabled = false; }
    wrap.classList.toggle('is-mini', !!on);
  }

  /* Held arrows, not keydown counts. A step per keydown meant the soul
     moved once, waited out the keyboard's repeat delay, then lurched. */
  var held = {};
  var SOUL_SPEED = 240, AIM_SPEED = 300;
  function axis(neg, pos) { return (held[pos] ? 1 : 0) - (held[neg] ? 1 : 0); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function stopPhase() {
    clearInterval(phaseLoop);
    phaseLoop = null;
    phaseAcc = 0; if (phaseStepper) phaseStepper.reset();
    phase = null;
    held = {};
    if (cv) cv.hidden = true;
    if (NEU.gfx && NEU.gfx.mounted === 'quiz') NEU.gfx.release('quiz');
    wrap.classList.remove('is-mini');
  }

  /* dodge: the battle's black arena with its white frame; shoot: the
     desert and the train car */
  function stageFloor(bg) {
    cx.fillStyle = '#000'; cx.fillRect(0, 0, 480, 240);
    var im = bg && NEU.sheetReady(NEU.sheets.tvShootBg);
    if (im) { cx.drawImage(im, 0, 0, 480, 240); return; }
    /* the shared frame: 4 white, 4 black gap, 2 white rule */
    cx.strokeStyle = '#FFF'; cx.lineWidth = 4; cx.strokeRect(2, 2, 476, 236);
    cx.strokeStyle = '#000'; cx.strokeRect(6, 6, 468, 228);
    cx.strokeStyle = '#FFF'; cx.lineWidth = 2; cx.strokeRect(9, 9, 462, 222);
  }
  /* The rounds are not scored (the twenty questions are), but a hit you
     cannot see is a round you cannot read: a time bar along the top,
     a counter in the corner, a flash on every hit. */
  var hurt = 0, pops = [], roundLen = 8;
  function hud(left, label, col) {
    cx.fillStyle = '#2A1747'; cx.fillRect(0, 0, 480, 4);
    cx.fillStyle = '#FFD34E'; cx.fillRect(0, 0, Math.max(0, left / roundLen) * 480, 4);
    cx.font = '16px "Pixelify Sans"';
    cx.fillStyle = '#000'; cx.fillText(label, 11, 31);
    cx.fillStyle = col; cx.fillText(label, 10, 30);
  }
  /* A hit has to read at a glance, not only in the counter: Tenna
     reacts for a moment and goes back to the round's pose, and a hit
     you take shakes the arena (not under reduced motion). */
  var reactT = 0;
  function react(p, f, back, shake) {
    pose(p, f);
    clearTimeout(reactT);
    reactT = later(function () { pose(back[0], back[1]); }, 450);
    var hitEl: any = (NEU.gfx && NEU.gfx.mounted === 'quiz') ? $('quizCanvas') : cv;
    if (shake && hitEl && !reduced) { hitEl.classList.remove('is-hit'); void hitEl.offsetWidth; hitEl.classList.add('is-hit'); }
  }
  function soulAt(x, y) {
    /* P1-21: the 10 Hz hurt blink is steady red under the calm set (juice.blink). */
    var calmQ = reduced || (NEU.juice && NEU.juice.flashCalm) || (NEU.settings && NEU.settings.photosensitive);
    var onQ = hurt > 0 && !calmQ && (NEU.juice && NEU.juice.blink ? NEU.juice.blink(hurt, 10) : Math.floor(hurt * 20) % 2);
    if (spr('soul', onQ ? 1 : 0, x, y)) return;
    x = Math.round(x); y = Math.round(y);
    cx.fillStyle = onQ ? '#FFFFFF' : '#FF2030';
    cx.fillRect(x - 4, y - 3, 3, 2); cx.fillRect(x + 1, y - 3, 3, 2);
    cx.fillRect(x - 4, y - 1, 8, 2); cx.fillRect(x - 3, y + 1, 6, 1);
    cx.fillRect(x - 2, y + 2, 4, 1); cx.fillRect(x - 1, y + 3, 2, 1);
  }

  function dodgeStart(duration) {
    if (!cv || !cx || fast) { dodgeDone(); return; }
    state = 'dodge';
    dbgLog('quiz','phase dodge i='+i);
    soul = { x: 240, y: 210 }; dodgeTime = duration; dodgeHits = 0; fires = [];
    roundLen = duration; hurt = 0;
    mini(true);
    cv.hidden = false;
    if (elOpts) elOpts.innerHTML = '';
    if (elQ) elQ.textContent = '';
    host("DODGE FIRE! don't get hit!");
    pose('point', 'grin');
    phase = 'dodge';
    phaseAcc = 0; if (phaseStepper) phaseStepper.reset();
  }

  var pixiImgIds = new WeakMap(), pixiImgNext = 0;
  function withQuizPixi(fn) {
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('quiz'), old = cx;
    var savedT = old.getTransform ? old.getTransform() : null;
    var matrix = savedT ? DOMMatrix.fromMatrix(savedT) : new DOMMatrix([2 / 3, 0, 0, 2 / 3, 0, 0]);
    var stack = [], segs = [], curX = 0, curY = 0;
    root.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    var paint: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      font: '16px "Pixelify Sans"', imageSmoothingEnabled: false,
      save: function () {
        stack.push({
          matrix: matrix, fillStyle: paint.fillStyle, strokeStyle: paint.strokeStyle,
          globalAlpha: paint.globalAlpha, lineWidth: paint.lineWidth, font: paint.font
        });
        matrix = DOMMatrix.fromMatrix(matrix);
      },
      restore: function () {
        var st = stack.pop();
        if (!st) return;
        matrix = st.matrix; paint.fillStyle = st.fillStyle; paint.strokeStyle = st.strokeStyle;
        paint.globalAlpha = st.globalAlpha; paint.lineWidth = st.lineWidth; paint.font = st.font;
      },
      setTransform: function (a, b, c, d, e, f) {
        matrix = new DOMMatrix([a, b, c, d, e, f]);
      },
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        var shape = new pixi.Graphics().rect(x, y, w, h).fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      },
      strokeRect: function (x, y, w, h) {
        if (!w || !h) return;
        var shape = new pixi.Graphics().rect(x, y, w, h).stroke({ color: paint.strokeStyle, width: paint.lineWidth, alpha: paint.globalAlpha });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      },
      beginPath: function () { segs = []; },
      moveTo: function (x, y) { curX = x; curY = y; },
      lineTo: function (x, y) { segs.push([curX, curY, x, y]); curX = x; curY = y; },
      stroke: function () {
        if (!segs.length) return;
        var shape = new pixi.Graphics();
        for (var k = 0; k < segs.length; k++) shape.moveTo(segs[k][0], segs[k][1]).lineTo(segs[k][2], segs[k][3]);
        shape.stroke({ color: paint.strokeStyle, width: paint.lineWidth, alpha: paint.globalAlpha });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      },
      drawImage: function (img) {
        var args = Array.prototype.slice.call(arguments, 1), sx = 0, sy = 0, sw = img.width || img.naturalWidth, sh = img.height || img.naturalHeight, x, y, w, h;
        if (!sw || !sh) return;
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        var id = pixiImgIds.get(img);
        if (!id) { id = ++pixiImgNext; pixiImgIds.set(img, id); }
        var key = 'quiz/img/' + id + '/' + [sx, sy, sw, sh].join('/');
        var texture = gfx.texture(key, function () {
          var c = document.createElement('canvas'); c.width = sw; c.height = sh;
          c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          return c;
        });
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x, y); sprite.width = w; sprite.height = h; sprite.alpha = paint.globalAlpha;
        var group = new pixi.Container();
        group.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        group.addChild(sprite);
        root.addChild(group);
      },
      fillText: function (s, x, y) {
        var str = String(s).replace(/f(?=[fil])/gi, 'f\u200C'), font = paint.font, fill = paint.fillStyle;
        old.font = font;
        var m = old.measureText ? old.measureText(str) : null;
        var szMatch = /(\d+(?:\.\d+)?)px/.exec(font);
        var sz = szMatch ? parseFloat(szMatch[1]) : 24;
        var asc = Math.ceil((m && m.actualBoundingBoxAscent) || sz);
        var desc = Math.ceil((m && m.actualBoundingBoxDescent) || sz * 0.35);
        var w = Math.max(1, Math.ceil((m && m.width) ? m.width : sz * str.length) + 4);
        var h = Math.max(1, asc + desc + 4);
        var key = 'quiz/txt/' + font + '|' + fill + '|' + str;
        var texture = gfx.texture(key, function () {
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          var g = c.getContext('2d');
          if (g) { g.imageSmoothingEnabled = false; g.font = font; g.fillStyle = fill; g.fillText(str, 2, asc + 2); }
          return c;
        });
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x - 2, y - asc - 2);
        sprite.alpha = paint.globalAlpha;
        var group = new pixi.Container();
        group.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        group.addChild(sprite);
        root.addChild(group);
      }
    };
    cx = paint;
    try { fn(); } finally { cx = old; }
    if (open_ && phase) {
      if (savedT && old.setTransform) old.setTransform(1, 0, 0, 1, 0, 0);
      gfx.present('quiz', cv);
      if (savedT && old.setTransform) old.setTransform(savedT);
    }
  }

  function dodgeTick() {
    if (!open_ || phase !== 'dodge') { stopPhase(); return; }
    if (overlayOwns()) return;
    if (!NEU.gfx) { dodgeFrame(); return; }
    withQuizPixi(dodgeFrame);
  }

  function dodgeFrame() {
    dodgeTime -= DT;
    soul.x = clamp(soul.x + axis('ArrowLeft', 'ArrowRight') * SOUL_SPEED * DT, 8, 472);
    soul.y = clamp(soul.y + axis('ArrowUp', 'ArrowDown') * SOUL_SPEED * DT, 8, 232);
    if (Math.random() < 0.4)
      fires.push({ x: Math.random() * 480, y: 0, vy: 80 + Math.random() * 80 });
    stageFloor(false);
    for (var f = fires.length - 1; f >= 0; f--) {
      fires[f].y += fires[f].vy * DT;
      if (fires[f].y > 240) { fires.splice(f, 1); continue; }
      var fx = Math.round(fires[f].x), fy = Math.round(fires[f].y);
      if (!spr('fire', (fy >> 3) % 3, fx + 4, fy + 12)) {
        cx.fillStyle = '#FF6B2A'; cx.fillRect(fx, fy, 8, 12);
        cx.fillStyle = '#FFD34E'; cx.fillRect(fx + 2, fy + 5, 4, 6);
      }
      if (Math.abs(fires[f].x - soul.x) < 10 && Math.abs(fires[f].y - soul.y) < 10) {
        dodgeHits++; fires.splice(f, 1);
        hurt = 0.4;
        if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
        react('shock', 'shock', ['point', 'grin'], true);
      }
    }
    if (hurt > 0) {
      hurt -= DT;
      spr('hit', Math.min(3, Math.floor((0.4 - hurt) * 10)), soul.x, soul.y);
      cx.fillStyle = 'rgba(255, 32, 48, ' + (Math.max(0, hurt) * 0.6).toFixed(2) + ')';
      cx.fillRect(0, 0, 480, 240);
      cx.strokeStyle = '#FF2030'; cx.lineWidth = 4; cx.strokeRect(2, 2, 476, 236);
    }
    soulAt(soul.x, soul.y);
    hud(dodgeTime, dodgeHits ? 'OUCH \u00d7' + dodgeHits : 'NOT A SCRATCH', dodgeHits ? '#FF6B8A' : '#7BE38A');
    if (dodgeTime <= 0) dodgeDone();
  }

  function dodgeDone() {
    stopPhase();
    if (!open_) return;
    state = 'intro';
    dbgLog('quiz','phase intro i='+i);
    if (elQ) elQ.textContent = '';
    roundBanner('ROUND 2: THE ONE I SAID WAS LAST');
    host((dodgeHits ? 'OUCH! ' + dodgeHits + (dodgeHits === 1 ? ' hit. ' : ' hits. ') : 'NOT A SCRATCH! ') +
         'ROUND TWO! the one i said was last! i lied!');
    pose('cheer', 'wink');
    later(ask, 800);
  }

  /* ── the physical challenge: SHOOT THE TARGETS ──
     Round 2 Phase B. Tenna faces appear in windows; the player shoots
     them before they shoot back. Redder = about to shoot. This is the
     Cowboy minigame from the Tenna battle, adapted. Arrow keys (or
     the stick) move the crosshair; Space or Enter (or A) fires.
     Like dodge, gated behind `fast`: in test mode it's a no-op. */
  var shootTime = 0, shootHits = 0, shootMisses = 0;
  var targets = [], crosshair = { x: 240, y: 120 };

  function shootStart(duration) {
    if (!cv || !cx || fast) { shootDone(); return; }
    state = 'shoot';
    dbgLog('quiz','phase shoot i='+i);
    shootTime = duration; shootHits = 0; shootMisses = 0; targets = [];
    crosshair = { x: 240, y: 120 };
    roundLen = duration; pops = [];
    mini(true);
    cv.hidden = false;
    if (elOpts) elOpts.innerHTML = '';
    if (elQ) elQ.textContent = '';
    host("SHOOT THE TARGETS! don't let them shoot you!");
    pose('shock', 'grin');
    phase = 'shoot';
    phaseAcc = 0; if (phaseStepper) phaseStepper.reset();
  }

  function shootTick() {
    if (!open_ || phase !== 'shoot') { stopPhase(); return; }
    if (overlayOwns()) return;
    if (!NEU.gfx) { shootFrame(); return; }
    withQuizPixi(shootFrame);
  }

  function shootFrame() {
    shootTime -= DT;
    crosshair.x = clamp(crosshair.x + axis('ArrowLeft', 'ArrowRight') * AIM_SPEED * DT, 12, 468);
    crosshair.y = clamp(crosshair.y + axis('ArrowUp', 'ArrowDown') * AIM_SPEED * DT, 12, 228);
    if (Math.random() < 0.3)
      targets.push({ x: 20 + Math.random() * 440, y: 20 + Math.random() * 180, timer: 2 + Math.random() * 2 });
    stageFloor(true);
    for (var n = targets.length - 1; n >= 0; n--) {
      targets[n].timer -= DT;
      if (targets[n].timer <= 0) { shootMisses++; targets.splice(n, 1); continue; }
      /* a little television with his face on it; red when it is about to fire */
      var tx = Math.round(targets[n].x), ty = Math.round(targets[n].y);
      if (spr('window', 3, tx, ty) && spr(targets[n].timer < 1 ? 'aim' : 'cowboy', 0, tx, ty)) continue;
      cx.fillStyle = targets[n].timer < 1 ? '#FF2030' : '#FFD34E';
      cx.fillRect(tx - 8, ty - 8, 16, 16);
      cx.fillStyle = '#0B1630'; cx.fillRect(tx - 6, ty - 6, 12, 9);
      cx.fillStyle = '#9FF0FF'; cx.fillRect(tx - 4, ty - 4, 2, 2); cx.fillRect(tx + 2, ty - 4, 2, 2);
      cx.fillRect(tx - 3, ty, 6, 1);
    }
    /* a target you hit bursts: a ring that grows and goes */
    for (n = pops.length - 1; n >= 0; n--) {
      pops[n].t -= DT;
      if (pops[n].t <= 0) { pops.splice(n, 1); continue; }
      if (spr('shock', Math.min(2, Math.floor((0.3 - pops[n].t) * 10)), pops[n].x, pops[n].y)) continue;
      var pr = 22 - pops[n].t * 50;
      if (pops[n].t > 0.2 && !reduced && !(NEU.juice && NEU.juice.flashCalm)) { cx.fillStyle = '#FFFFFF'; cx.fillRect(pops[n].x - 10, pops[n].y - 10, 20, 20); }
      cx.strokeStyle = '#FFFFFF'; cx.lineWidth = 2;
      cx.strokeRect(pops[n].x - pr, pops[n].y - pr, pr * 2, pr * 2);
    }
    hud(shootTime, 'HITS ' + shootHits, '#7BE38A');
    if (spr('cross', 0, crosshair.x, crosshair.y)) { if (shootTime <= 0) shootDone(); return; }
    cx.strokeStyle = '#7BE38A'; cx.lineWidth = 2;
    cx.strokeRect(crosshair.x - 12, crosshair.y - 12, 24, 24);
    cx.beginPath();
    cx.moveTo(crosshair.x - 16, crosshair.y); cx.lineTo(crosshair.x + 16, crosshair.y);
    cx.moveTo(crosshair.x, crosshair.y - 16); cx.lineTo(crosshair.x, crosshair.y + 16);
    cx.stroke();
    if (shootTime <= 0) shootDone();
  }

  function shootFire() {
    if (phase !== 'shoot') return;
    for (var n = targets.length - 1; n >= 0; n--) {
      if (Math.abs(targets[n].x - crosshair.x) < 16 && Math.abs(targets[n].y - crosshair.y) < 16) {
        shootHits++;
        pops.push({ x: targets[n].x, y: targets[n].y, t: 0.3 });
        targets.splice(n, 1);
        if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        react('cheer', 'stars', ['shock', 'grin'], false);
        return;
      }
    }
    shootMisses++;
  }

  function shootDone() {
    stopPhase();
    if (!open_) return;
    state = 'round3';
    dbgLog('quiz','phase round3 i='+i);
    if (elQ) elQ.textContent = '';
    roundBanner('');
    /* Faux Round 3: Tenna tries to start a third round, the act breaks. */
    host((shootHits ? 'YOU GOT ' + shootHits + '! ' : 'NOT ONE! ') +
         'ROUND THREE! TV CITY! collect the— wait. wait. the show is over. it is OVER.');
    pose('shock', 'shock');
    later(finish, 2400);
  }

  /* During a phase the arrows are held state and, in the shoot phase,
     Space/Enter fire. Returns true if it consumed the key, so the
     trivia handler below skips it. Only while a phase is LIVE. */
  var ARROWS = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1 };
  function phaseKey(e) {
    if (!phase) return false;
    if (ARROWS[e.key]) { held[e.key] = true; return true; }
    if (phase === 'shoot' && (e.key === ' ' || e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) {
      if (!e.repeat) shootFire();
      return true;
    }
    return false;
  }
  addEventListener('keyup', function (e) { if (held[e.key]) held[e.key] = false; });
  /* A key released while the tab was in the background never sends
     its keyup; without this the soul keeps walking into the wall. */
  addEventListener('blur', function () { held = {}; });

  /* Arrows walk the caret between the four answers and Enter picks the
     one it is on, even when no answer button holds focus. */
  function options() {
    return elOpts ? Array.prototype.slice.call(elOpts.querySelectorAll('.quiz__o')) : [];
  }
  function optionKey(e) {
    var os = options();
    if (!os.length || locked) return false;
    var at = os.indexOf(document.activeElement);
    if (ARROWS[e.key]) {
      qFirstInput();
      var step = (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 1;
      var to = at < 0 ? 0 : (at + step + os.length) % os.length;
      os[to].focus();
      return true;
    }
    if ((e.key === 'Enter' || e.key === 'z' || e.key === 'Z') && at >= 0) { answer(at); return true; }
    return false;
  }

  function leave() {
    /* a confirmed exit, since the score is on the line */
    if (NEU.engine && NEU.engine.confirmExit) NEU.engine.confirmExit('Quiz', close);
    else close();
  }

  addEventListener('keydown', function (e) {
    if (!open_) return;
    /* Settings opened over the show owns every key, including Tab. */
    if ((NEU.settings && NEU.settings.open_) ||
        (NEU.menu && NEU.menu.active) || (NEU.dummy && NEU.dummy.active)) return;
    /* "Leave Quiz?" owns the keyboard while it is up. */
    if (document.getElementById('confirmExit')) return;
    if (phaseKey(e)) { e.preventDefault(); return; }
    if (e.key === 'Tab') { e.preventDefault(); return; }
    if (ended) {
      /* The show is finished and the score is saved, so there is
         nothing to leave: Enter, Space and Escape all mean "go on". */
      if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); skip(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); leave(); return; }
    if (introOn) { if (INTRO_SKIP[e.key]) { e.preventDefault(); endIntro(); } return; }
    if (phase || i >= deal.length) return;
    if (state === 'ask') startClock();
    if (optionKey(e)) { e.preventDefault(); return; }
    var k = 'abcd'.indexOf(String(e.key).toLowerCase());
    if (k >= 0) { e.preventDefault(); answer(k); return; }
    var n = '1234'.indexOf(e.key);
    if (n >= 0) { e.preventDefault(); answer(n); }
  });

  /* a click or tap anywhere on the finale goes on, like a key */
  wrap.addEventListener('click', function (e) {
    if (ended) skip();
  });

  if (NEU.kernel) NEU.kernel.register('quiz', {
    tick: function (dt) { if (looping) frame(performance.now(), dt / 1000); },
    open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'quiz' ? NEU.gfx.snapshot() : cv; },
    running: function () { return open_; }
  });

  NEU.quiz = { open: open, close: close, skip: skip,
               seed: function (n) { seedNext = n; }, makeDeal: makeDeal,
               fast: function (on) { fast = !!on; },
               get running() { return open_; },
               get score() { return score; },
               get index() { return i; },
               get phase() { return phase; },
               get ended() { return ended; },
               get state() { return state; },
               get look() { return { pose: look.pose, face: look.face }; },
               get limit() { return limit(); },
               get clockOn() { return clockOn; },
               get soul() { return { x: soul.x, y: soul.y }; },
               get questions() { return deal; }, ranks: RANKS, pool: POOL,
               rankFor: rankFor, opens: opens };
})();
