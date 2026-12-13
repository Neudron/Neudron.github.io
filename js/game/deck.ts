/* deck.js — what's actually on the television.
   ───────────────────────────────────────────────────────────────────
   Dock the console and you get a handheld's home screen on the big
   screen, because that is what docking a handheld does. It replaced a
   boss fight, and the swap is the right one: the fight was a joke with
   a single punchline that you could only hear once. A library is a
   joke you can browse.

   Decisions worth writing down:

   1. DOM, NOT CANVAS. Everything else full-screen on this site is a
      canvas because everything else is a game — bullets, a torch, a
      walk cycle. This is an interface. Canvas text is unselectable,
      unreadable to a screen reader, and has to be re-laid-out by hand
      on every resize. A menu should be made of elements.

   2. THE SHELF IS ONE ROW THAT SCROLLS, not a grid. Console home
      screens are horizontal because a thumbstick is horizontal, and
      the horizontal-ness is most of what makes something read as a
      console rather than as a web page with cards on it.

   3. HALF THE LIBRARY DOESN'T RUN, and each broken one fails
      DIFFERENTLY. A row of tiles that all say "coming soon" is one
      joke told four times. A missing executable, a stalled update, an
      architecture mismatch and a thing that is already running are
      four jokes, and they are all real errors that real libraries
      produce.

   4. NAVIGABLE BY KEYBOARD FIRST. Arrows and enter, because that is
      what a d-pad maps to and because the rest of the page is already
      driven that way. Mouse works too; it just isn't the point.     */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var wrap  = document.getElementById('deck');
  if (!wrap) { NEU.deck = { open: function () {}, close: function () {} }; return; }

  var shelf = document.getElementById('deckShelf');
  var elTitle = document.getElementById('deckTitle');
  var elMeta  = document.getElementById('deckMeta');
  var elErr   = document.getElementById('deckErr');
  var elPlay  = document.getElementById('deckPlay');
  var elCover = document.getElementById('deckCover');
  var elDesc  = document.getElementById('deckDesc');
  var bgEl: any    = document.getElementById('deckBg');
  var elClock = document.getElementById('deckClock');
  var elBatt  = document.getElementById('deckBattTxt');
  var elFill  = document.getElementById('deckBattFill');

  var reduced = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) {
    reduced = r;
    if (open_ && bgEl) {
      if (!r && !bgRaf) {
        bgT0 = 0; bgStep = -1;
        bgRaf = requestAnimationFrame(bgFrame);
      } else if (r && bgStep !== 0) {
        if (bgRaf) { cancelAnimationFrame(bgRaf); bgRaf = 0; }
        bgFrame(performance.now());
      }
    }
  });

  /* ── cover art ──────────────────────────────────────────────────
     Six of the seven tiles used to be two letters on a gradient. That
     reads as a placeholder because it IS one, and on a shelf whose
     whole job is "which of these is the real game" it made six jokes
     look identical to each other.

     RULES THESE ALL FOLLOW, so the shelf reads as one shelf:
       48x48 viewBox, stroke-width 2, no gradients, no curves that a
       pixel grid could not hold. Two colours per cover — `ink` for the
       line, `hi` for the one accent — both pulled from the tile's own
       two-colour gradient so the drawing belongs to its box.

     AND EACH ONE POINTS AT SOMETHING REAL, rather than being generic
     box art. The dark's cover is three nested squares because the
     torch in that game is stepped and not smooth, which was a
     deliberate decision (see decisions.md) and is the one thing you
     would recognise. neu.ac gets the glass cube off the front page.

     KEPT: the initials fallback below. Same reasoning as the tileset
     `colours` — a cover that silently fails to draw should degrade to
     something, not to an empty box. */
  var SIGILS = {
    /* the brimstone star. the only one of these that already existed */
    woods: function (ink, hi) {
      return '<path d="M24 3 L30 17 L44 20 L34 30 L37 45 L24 38 L11 45 L14 30 L4 20 L18 17 Z" ' +
             'fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<circle cx="24" cy="26" r="6" fill="' + ink + '"/>' +
             '<path d="M24 12 L24 20 M16 26 L10 26 M38 26 L32 26" stroke="' + hi + '" stroke-width="2"/>';
    },
    /* twenty seconds: the soul, and the clock running out around it */
    twenty: function (ink, hi) {
      return '<path d="M24 40 L10 26 A8 8 0 0 1 24 16 A8 8 0 0 1 38 26 Z" ' +
             'fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<path d="M24 6 A18 18 0 1 1 6 24" fill="none" stroke="' + hi + '" ' +
             'stroke-width="2" stroke-linecap="square"/>' +
             '<path d="M24 6 L24 12" stroke="' + hi + '" stroke-width="2"/>';
    },
    /* the dark: the torch, stepped and not smooth, which is the whole
       point of that scene */
    dark: function (ink, hi) {
      return '<rect x="4"  y="4"  width="40" height="40" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<rect x="11" y="11" width="26" height="26" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<rect x="18" y="18" width="12" height="12" fill="none" stroke="' + hi + '" stroke-width="2"/>' +
             '<rect x="22" y="22" width="4"  height="4"  fill="' + hi + '"/>';
    },
    /* skeleton simulator */
    skele: function (ink, hi) {
      return '<path d="M12 10 H36 V30 H30 V38 H18 V30 H12 Z" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<rect x="17" y="17" width="5" height="6" fill="' + ink + '"/>' +
             '<rect x="26" y="17" width="5" height="6" fill="' + ink + '"/>' +
             '<path d="M22 28 H26" stroke="' + hi + '" stroke-width="2"/>';
    },
    /* wax tycoon: a candle, burning down, which is the joke */
    wax: function (ink, hi) {
      return '<rect x="17" y="20" width="14" height="22" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<path d="M24 6 L29 14 A5 5 0 1 1 19 14 Z" fill="none" stroke="' + hi + '" stroke-width="2"/>' +
             '<path d="M24 16 L24 20" stroke="' + ink + '" stroke-width="2"/>' +
             '<path d="M17 34 H31" stroke="' + ink + '" stroke-width="2"/>';
    },
    /* dog 2. it is a dog */
    dog2: function (ink, hi) {
      return '<path d="M12 14 L12 6 L20 12 M36 14 L36 6 L28 12" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<path d="M12 14 H36 V30 A10 10 0 0 1 12 30 Z" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<rect x="17" y="20" width="4" height="4" fill="' + ink + '"/>' +
             '<rect x="27" y="20" width="4" height="4" fill="' + ink + '"/>' +
             '<rect x="21" y="28" width="6" height="4" fill="' + hi + '"/>';
    },
    /* neu.ac: the glass cube off the front of the site */
    neu: function (ink, hi) {
      return '<path d="M24 5 L41 14 L41 34 L24 43 L7 34 L7 14 Z" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<path d="M7 14 L24 23 L41 14 M24 23 L24 43" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
             '<path d="M24 5 L24 23" stroke="' + hi + '" stroke-width="2"/>' +
             '<circle cx="24" cy="23" r="2.5" fill="' + hi + '"/>';
    }
  };

  /* ── the library ────────────────────────────────────────────────
     `run` present means it launches. `err` present means it doesn't,
     and says why. `ink`/`hi` are the cover's two line colours. */
  var GAMES = [
    /* The story comes first. A console home screen puts the thing the
       player is actually playing at the front of the shelf; grouping the
       older games with the broken ones made the library read as a list
       of chapters, which is not what any of these entries are. */
    { id: 'woods', title: 'the woods', group: 'story',
      meta: 'adventure · unfinished business',
      desc: 'the story so far. it picks up where you left it.',
      a: '#C2405F', b: '#1A0A12', ink: '#FF6B4A', hi: '#FFD08A',
      /* The story game opens its difficulty picker directly once selected
         from the console shelf; the endless titles launch straight in. */
      run: function () {
        if (NEU.menu) return NEU.menu.open('difficulty');
        return NEU.act4 && NEU.act4.open();
      } },

    /* Launched from here the earlier games run ENDLESS. The story
       versions still run bounded when reached through the chain — same
       modules, a flag. They live under PREVIOUSLY, not under chapters. */
    { id: 'twenty', title: 'thirty seconds', group: 'previous',
      meta: 'the earlier survival game · endless',
      desc: 'dodge for thirty seconds. then keep going.',
      a: '#B892FF', b: '#2A1E44', ink: '#F0E6FF', hi: '#FF6B8A',
      run: function () { return NEU.bullet && NEU.bullet.open({ endless: true }); } },

    { id: 'dark', title: 'the dark', group: 'previous',
      meta: 'the earlier walking game · endless',
      desc: 'walk into the dark and see how far it goes.',
      a: '#4A4560', b: '#0B0B10', ink: '#8F88A8', hi: '#FFD08A',
      run: function () { return NEU.dark && NEU.dark.open({ endless: true }); } },

    /* EXTRAS, not chapters: these are the console's own joke tiles,
       unavailable or already running. They belong in a bonus shelf. */
    { id: 'skele', title: 'skeleton simulator', group: 'extras',
      meta: '0.2 hrs on record · 340 GB',
      desc: 'rattle around as a skeleton. bones not included.',
      a: '#EDE7DE', b: '#3A3A46', ink: '#2A2A33', hi: '#7A6ACF',
      err: 'the update server is asleep. try again later.' },

    { id: 'wax', title: 'wax tycoon', group: 'extras',
      meta: 'never played · 12 MB',
      desc: 'build a candle empire, one drip at a time.',
      a: '#E4C46A', b: '#4A3A14', ink: '#3A2C0C', hi: '#FFF3C4',
      err: 'still setting. the wax has not cooled.' },

    { id: 'dog2', title: 'dog 2', group: 'extras',
      meta: 'never played · 1.1 GB',
      desc: 'the sequel to dog.',
      a: '#7BE38A', b: '#153A1E', ink: '#0E2A15', hi: '#FFF0F4',
      err: 'not for this device. not for any device yet.' },

    { id: 'neu', title: 'neu.ac', group: 'extras',
      meta: '1 hr on record · running',
      desc: 'this website, as a game. you are in it.',
      a: '#C2405F', b: '#3A121E', ink: '#FFE3EA', hi: '#4FC3F7',
      err: 'already running.' }
  ];

  /* Section headers are meaning, not a new screen: the first two tiles
     are earlier standalone games relaunched as endless modes, not chapter 1
     and chapter 2 of the woods. Generated content keeps the shelf's seven
     direct options intact, so keyboard indices and tests stay unchanged. */
  var GROUP_LABEL = {
    story: 'the story',
    previous: 'previously',
    extras: 'extras'
  };
  var GROUP_NOTE = {
    previous: 'the earlier games · endless',
    extras: 'not available on this deck'
  };

  var sel = 0, open_ = false, tiles = [];

  /* The red soul is the cursor, Deltarune-style. ONE element that pick()
     moves into the selected tile, so there can never be two. */
  var soul = document.createElement('span');
  soul.className = 'deck__soul';
  soul.setAttribute('aria-hidden', 'true');

  /* Seconds for the survival game, metres for the walk. Formatting the
     unit here rather than storing it means the save file holds one
     plain number per game. */
  function fmtBest(id, v) {
    return id === 'twenty' ? v.toFixed(1) + 's' : Math.round(v) + 'm';
  }

  /* ── build ──────────────────────────────────────────────────────*/
  function build() {
    if (!shelf) return;
    shelf.innerHTML = '';
    tiles = [];
    var lastGroup = null;
    GAMES.forEach(function (g, i) {
      var li = document.createElement('li');
      li.className = 'deck__tile' + (g.err ? ' is-dead' : '');
      li.setAttribute('role', 'option');
      li.tabIndex = -1;
      li.setAttribute('aria-label', g.title + ', ' + GROUP_LABEL[g.group] + ', ' + g.meta);
      if (g.group !== lastGroup) {
        li.classList.add('group-start');
        li.setAttribute('data-group-label', GROUP_LABEL[g.group]);
        if (GROUP_NOTE[g.group]) li.setAttribute('data-group-note', GROUP_NOTE[g.group]);
        lastGroup = g.group;
      }

      var art = document.createElement('span');
      art.className = 'deck__art';
      /* flat box colour with a 4px rim in the light one: pixel art, no ramps */
      art.style.background = g.b;
      art.style.boxShadow = 'inset 0 0 0 4px ' + g.a;

      /* Presence in SIGILS is the switch — there is no separate flag to
         forget to set. Inline svg, so it inherits the tile's scaling
         and costs no request. */
      if (SIGILS[g.id]) {
        art.classList.add('is-sigil');
        art.innerHTML =
          '<svg viewBox="0 0 48 48" aria-hidden="true" shape-rendering="crispEdges">' +
          SIGILS[g.id](g.ink || '#FF6B4A', g.hi || '#FFD08A') +
          '</svg>';
      } else {
        /* THE FALLBACK, kept deliberately. Every game currently in the
           list has a sigil, so this branch never runs today — which is
           exactly when a fallback gets deleted as dead code, and
           exactly when deleting it is a mistake. A game added later
           without a cover gets two letters instead of an empty box.
           Same reasoning as the tileset `colours`. */
        var mark = document.createElement('b');
        mark.textContent = g.title.replace(/[^a-z0-9 ]/g, '')
                                  .split(' ').map(function (s) { return s[0] || ''; })
                                  .join('').slice(0, 2).toUpperCase();
        art.appendChild(mark);
      }

      var cap = document.createElement('span');
      cap.className = 'deck__cap';
      cap.textContent = g.title;

      li.appendChild(art); li.appendChild(cap);
      li.addEventListener('click', function () {
        if (sel === i) { launch(); } else { pick(i); }
      });
      li.addEventListener('mouseenter', function () { if (open_ && sel !== i) pick(i); });
      shelf.appendChild(li);
      tiles.push(li);
    });
  }

  function pick(i) {
    sel = (i + GAMES.length) % GAMES.length;
    var g = GAMES[sel];
    tiles.forEach(function (t, n) { t.classList.toggle('is-on', n === sel); });
    if (tiles[sel]) tiles[sel].appendChild(soul);
    if (elTitle) elTitle.textContent = g.title;
    /* the detail panel's cover is a copy of the row's own art */
    if (elCover && tiles[sel]) { elCover.innerHTML = ''; elCover.appendChild(tiles[sel].firstChild.cloneNode(true)); }
    if (elDesc) { if (NEU.glyph && NEU.glyph.type) NEU.glyph.type(elDesc, g.desc || ''); else elDesc.textContent = g.desc || ''; }
    /* A personal best is the only reason to reopen an endless game, so
       it goes in the list the moment one exists. */
    var best = (g.run && NEU.save) ? NEU.save.best(g.id) : 0;
    if (elMeta) {
      var rows = [GROUP_LABEL[g.group]].concat(g.meta.split(' · '));
      if (best) rows.push('best ' + fmtBest(g.id, best));
      /* the story reads its own file: one owner (save.js), shown, not copied */
      var file = g.id === 'woods' && NEU.save && NEU.save.load ? NEU.save.load() : null;
      if (file) {
        if (NEU.diff && NEU.diff.name) rows.push('tier ' + NEU.diff.name().toLowerCase());
        if (NEU.save.playtime) rows.push((NEU.save.playtime() / 3600).toFixed(1) + ' hrs on record');
        if (NEU.quest && NEU.quest.progress) rows.push(NEU.quest.progress().pct + '% complete');
      }
      rows.push(!g.run ? 'not available' : file ? 'continue' : 'ready');
      elMeta.innerHTML = '';
      rows.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; elMeta.appendChild(li); });
    }
    if (elErr)   elErr.hidden = true;
    if (elPlay)  elPlay.textContent = g.run ? '▸ play' : '▸ play';
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();

    /* Keep the selection on screen without yanking the whole page —
       scrollIntoView with block:'nearest' would still scroll the
       document behind the overlay in some browsers. 48px of slack keeps
       a group's header in view with its first row. */
    var t = tiles[sel];
    if (t && shelf) {
      var top = t.offsetTop - shelf.offsetTop, bot = top + t.offsetHeight;
      if (top - 48 < shelf.scrollTop) shelf.scrollTop = Math.max(0, top - 48);
      else if (bot > shelf.scrollTop + shelf.clientHeight)
        shelf.scrollTop = bot - shelf.clientHeight + 8;
    }
  }

  function launch() {
    var g = GAMES[sel];
    if (g.run) {
      close();
      setTimeout(function () { g.run(); }, 260);
      return;
    }
    /* It fails. Loudly, in the way that particular thing would fail. */
    if (elErr) {
      elErr.textContent = g.err;
      elErr.hidden = false;
      elErr.classList.remove('is-shake');
      void elErr.offsetWidth;
      if (!reduced) elErr.classList.add('is-shake');
    }
    /* the cover itself refuses: art shakes (not the li, whose transform is the lift) */
    if (NEU.juice && elCover && elCover.firstChild) NEU.juice.shakeEl(elCover.firstChild, 'small');
    if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
  }

  /* ── the status bar ─────────────────────────────────────────────
     Real clock, and the battery is the console's ACTUAL charge — the
     number you filled up in the room. A fake 100% here would quietly
     throw away the only stat the player earned. */
  var tick = null;
  function status() {
    if (elClock) {
      var d = new Date();
      elClock.textContent = String(d.getHours()).padStart(2, '0') + ':' +
                            String(d.getMinutes()).padStart(2, '0');
    }
    var pct = NEU.charge ? NEU.charge() : 100;
    if (elBatt) elBatt.textContent = pct + '%';
    if (elFill) elFill.style.width = Math.max(4, pct) + '%';
  }

  /* ── the backdrop ───────────────────────────────────────────────
     Deltarune's battle grid (modeled on obj_battleback): one 25x25
     purple grid tile drawn in two counter-scrolling layers over black —
     back layer at half alpha scrolling down-right (+0.25 px/tick),
     front layer at full alpha scrolling up-left (-0.5 px/tick), with
     a short fade-in. ~30 fps while the deck is open; static under
     reduced motion. */
  var bgRaf = 0, bgT0 = 0, bgStep = -1;
  var bgBack = null, bgFront = null;
  function bgFrame(now) {
    bgRaf = 0;
    if (!open_ || !bgEl) return;
    var gfx = NEU.gfx;
    if (gfx) {
      if (!bgT0) bgT0 = now;
      var tick = reduced ? 0 : (((now - bgT0) / 33.333) | 0);
      var dirty = (tick !== bgStep) || !bgBack;
      if (dirty) {
        if (!bgBack) {
          var tex = gfx.texture('deck/bg/tile', function () {
            var canvas = document.createElement('canvas');
            canvas.width = 25; canvas.height = 25;
            var ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#2E002E';
              ctx.fillRect(0, 0, 25, 1);
              ctx.fillRect(0, 0, 1, 25);
            }
            return canvas;
          });
          var root = gfx.root('deck');
          var bgFill = new gfx.pixi.Graphics().rect(0, 0, 320, 240).fill(0x000000);
          bgBack = new gfx.pixi.TilingSprite({ texture: tex, width: 320, height: 240 });
          bgFront = new gfx.pixi.TilingSprite({ texture: tex, width: 320, height: 240 });
          root.addChild(bgFill, bgBack, bgFront);
        }
        var alpha = reduced ? 1 : Math.min(1, (tick + 1) * 0.1);
        var s1 = reduced ? 0 : ((tick * 0.25) % 25);
        var s2 = reduced ? 0 : ((tick * 0.5) % 25);
        bgBack.alpha = alpha * 0.5;
        bgBack.tilePosition.set(Math.round(s1), Math.round(s1));
        bgFront.alpha = alpha;
        bgFront.tilePosition.set(Math.round(-s2), Math.round(-s2));
        bgStep = tick;
      }
      if (bgBack && (dirty || gfx.mounted !== 'deck')) gfx.present('deck', bgEl);
    }
    if (!reduced || bgStep !== 0) bgRaf = requestAnimationFrame(bgFrame);
  }

  /* ── open / close ───────────────────────────────────────────────*/
  function open(opts) {
    if (open_) return;
    /* The lock window is the soup wake -> Polterghast ride, not tv_fixed
       alone: wake arms crack_armed in the same breath as restoreTV
       (act4.wake). A rank-T click on the smashed set also restores it
       (tv_fixed, sans restoreTV) BEFORE the soup, while Act IV progress
       still sits behind this deck's woods tile — locking there sealed
       the only re-entry route and softlocked post-Tenna saves. So:
       lock on tv_fixed, except the pre-wake rank-T fix (rank:T set,
       crack not yet armed), which must stay openable. */
    if (NEU.save && NEU.save.flagged('tv_fixed') && !NEU.save.flagged('tv_restored') &&
        (NEU.save.flagged('crack_armed') || !NEU.save.flagged('rank:T'))) {
      if (NEU.talk) NEU.talk(['the television has nothing new for you yet.'], 'tv');
      return false;
    }
    if (!(opts && opts.shelf) && NEU.menu && NEU.menu.title) {
      NEU.menu.title();
      return;
    }
    open_ = true;
    if (NEU.kernel) NEU.kernel.push('deck');
    wrap.hidden = false;
    NEU.activeMinigame = 'deck';        /* the room underneath must not move or take Escape */
    document.body.classList.add('is-playing');
    if (NEU.quest) { NEU.quest.lock(true); NEU.quest.mark('deck'); }
    build();
    pick(0);
    status();
    bgT0 = 0; bgStep = -1;
    if (!bgRaf && bgEl) bgRaf = requestAnimationFrame(bgFrame);
    clearInterval(tick);
    tick = setInterval(status, 10000);
    requestAnimationFrame(function () { wrap.classList.add('is-in'); });
  }

  function close() {
    if (!open_) return;
    open_ = false;
    NEU.gfx && NEU.gfx.release('deck');
    bgBack = null; bgFront = null;
    if (NEU.kernel && NEU.kernel.current() === 'deck') NEU.kernel.pop();
    clearInterval(tick);
    if (bgRaf) cancelAnimationFrame(bgRaf);
    bgRaf = 0;
    wrap.classList.remove('is-in');
    wrap.hidden = true;
    if (NEU.activeMinigame === 'deck') NEU.activeMinigame = null;
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
  }

  addEventListener('keydown', function (e) {
    if (!open_) return;
    /* Settings (or a menu opened on top) owns the keyboard while up. */
    if ((NEU.settings && NEU.settings.open_) ||
        (NEU.menu && NEU.menu.active) || (NEU.dummy && NEU.dummy.active)) return;
    if (e.key === 'Escape')     { e.preventDefault(); close(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')    { e.preventDefault(); pick(sel - 1); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); pick(sel + 1); return; }
    if (e.key === 'Tab') { e.preventDefault(); return; }  /* arrows pick, Z launches */
    if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === ' ') {
      e.preventDefault(); launch();
    }
  });

  if (elPlay) elPlay.addEventListener('click', launch);

  if (NEU.kernel) NEU.kernel.register('deck', {
    tick: function (dt) {
      if (open_ && reduced && !bgRaf && NEU.gfx && NEU.gfx.mounted !== 'deck') bgFrame(performance.now());
    },
    open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'deck' ? NEU.gfx.snapshot() : bgEl; },
    running: function () { return open_; }
  });

  NEU.deck = { open: open, close: close,
               get running() { return open_; },
               get sel() { return sel; },
               get title() { return GAMES[sel] && GAMES[sel].title; },
               get games() { return GAMES.length; } };
})();
