/* ═══════════════════════════════════════════════════════════════════
   neu — boot, scroll, reveals, lights.

   Plain script, no module. scene.js is the module and talks to this
   file through window.NEU, a four-property bus. Everything here runs
   off one rAF loop; nothing writes layout during a scroll event.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var reduce = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduce = r; });

  /* Firefox restores the previous scroll position on reload. On a page
     that opens with a boot sequence and a hero, that means a refresh
     can drop you mid-document — the intro never plays, and the scroll
     cue is correctly hidden because you are, in fact, already scrolled.
     Every reload should start at the top. */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  /* shared bus ─────────────────────────────────────────────────── */
  /* merge, never replace — another module may already have registered
     on this object and a bare assignment would drop it silently */
  var NEU = window.NEU = window.NEU || {};
  Object.assign(NEU, {
    ready: false,
    heroT: 1,          // 1 = hero fully in frame, 0 = fully scrolled past
    _q: [],
    dbgLog: function (k, m, s) { try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(k, m, s); } catch (e) {} },
    dbgTransition: function (w) { try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.transition) d.transition(w); } catch (e) {} },
    onReady: function (fn) { this.ready ? fn() : this._q.push(fn); },
    fireReady: function () {
      if (this.ready) return;
      this.ready = true;
      this._q.splice(0).forEach(function (f) { f(); });
    }
  });

  /* ── work list ──────────────────────────────────────────────────
     Rendered as real DOM text, not painted into a canvas, so it is
     selectable, searchable and readable by a screen reader.        */
  (function renderWorks() {
    var list  = document.getElementById('works');
    var empty = document.getElementById('worksEmpty');
    var works = window.NEU_WORKS || [];

    if (!list) return;
    if (!works.length) { list.hidden = true; if (empty) empty.hidden = false; return; }

    var frag = document.createDocumentFragment();

    works.forEach(function (w, i) {
      var li = document.createElement('li');
      li.style.setProperty('--i', i);

      var inner: any = document.createElement(w.link ? 'a' : 'div');
      if (w.link) {
        inner.href = w.link;
        if (!/^(mailto:|#|\/)/.test(w.link)) { inner.target = '_blank'; inner.rel = 'noopener'; }
      }

      var n = document.createElement('span');
      n.className = 'works__n';
      n.textContent = String(i + 1).padStart(2, '0');
      n.setAttribute('aria-hidden', 'true');   // the <ol> already numbers these

      var body = document.createElement('span');
      var t = document.createElement('span');
      t.className = 'works__t';
      t.textContent = w.title || 'untitled';
      body.appendChild(t);

      if (w.desc) {
        var d = document.createElement('span');
        d.className = 'works__d';
        d.textContent = w.desc;
        body.appendChild(d);
      }

      var meta = document.createElement('span');
      meta.className = 'works__meta';
      meta.textContent = w.meta || '';

      inner.append(n, body, meta);
      li.appendChild(inner);
      frag.appendChild(li);
    });

    list.appendChild(frag);
  })();

  /* ── boot ───────────────────────────────────────────────────────
     The bar creeps to 96 on its own, then waits on the real scene.
     A 9s bail-out means a slow CDN can never trap anyone behind it. */
  (function boot() {
    var el   = document.getElementById('boot');
    var fill = document.getElementById('bootFill');
    var pct  = document.getElementById('bootPct');
    var shown = 0, target = 0, done = false;

    function paint(v) {
      shown = v;
      if (fill) fill.style.transform = 'scaleX(' + (v / 100) + ')';
      if (pct)  pct.textContent = String(Math.round(v)).padStart(3, '0');
    }

    function frame() {
      if (done) return;
      paint(shown + (target - shown) * 0.14);
      requestAnimationFrame(frame);
    }

    function crawl() {
      target = Math.min(96, target + 14);
      if (target < 96) setTimeout(crawl, reduce ? 24 : 95);
      else finish();
    }

    function finish() {
      var released = false;
      function release(src) {
        if (released) return;
        released = true;
        NEU.dbgLog('landing', 'boot released ' + (src || '?'));
        target = 100; paint(100);
        setTimeout(function () {
          done = true;
          if (NEU.alphaWarn && NEU.alphaWarn._boot) NEU.alphaWarn._boot();
          if (el) el.classList.add('is-done');
          document.body.classList.remove('is-booting');
          document.body.classList.add('is-ready');
          booted = true;
          // frame() already wrote opacity:0 inline while we were booting,
          // and an inline style beats the stylesheet — repaint or the
          // glass stays invisible until the visitor happens to scroll.
          onScroll();
          showIfNear();
        }, reduce ? 40 : 400);
      }
      NEU.onReady(function () { release('ready'); });
      setTimeout(function () { release('timeout'); }, 9000);
    }

    requestAnimationFrame(frame);
    setTimeout(crawl, reduce ? 0 : 180);
  })();


  /* ── sound ──────────────────────────────────────────────────────
     Synthesised, not sampled. Two reasons: the vine boom is somebody
     else's audio and I am not shipping it, and a couple of oscillators
     weigh nothing next to an mp3 that has to load before the joke can
     land. Everything is built on the first click, which is also the
     user gesture browsers require before audio may start. */
  var audio = (function () {
    var ctx = null, master = null;

    function wake() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.35;          // deliberately not loud
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      master.gain.value = 0.35 * chanLvl();
      return ctx;
    }

    function noise(dur) {
      var n = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, n, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      var src = ctx.createBufferSource();
      src.buffer = buf;
      return src;
    }

    /* A switch that clicks but does not engage: a dry contact tick,
       no body behind it, then a weaker second tick as it drops back.
       The absence of any low end is what makes it read as "broken". */
    /* the Sound switch (settings.js); read when the sound plays, because
       this file loads before settings.js does */
    function hushed() {
      /* page sounds ride the SFX channel: master x sfx, either mute silences */
      if (NEU.settings && NEU.settings.muted) return true;
      if (NEU.settings && NEU.settings.gain) return NEU.settings.gain('sfx') <= 0;
      if (NEU.save && NEU.save.flagged && NEU.save.flagged('opt_sfxMute')) return true;
      return false;
    }
    function chanLvl() {
      if (NEU.settings && NEU.settings.gain) return NEU.settings.gain('sfx');
      return 1;
    }

    function dud() {
      if (hushed() || !wake()) return;
      [[0, 0.5], [0.075, 0.22]].forEach(function (p) {
        var t = ctx.currentTime + p[0];
        var src = noise(0.05);
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 6;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(p[1], t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        src.connect(bp).connect(g).connect(master);
        src.start(t); src.stop(t + 0.06);
      });
    }

    /* The boom.

       The real vine boom is a sample, and it is not mine to ship — so
       this looks for one first and only synthesises if it is absent.
       Drop the mp3 at audio/vine-boom.mp3 and it will be used instead;
       see audio/README.txt.

       The synthesised version is modelled on what the sample actually
       is: not one tone but a struck body. A fast pitch drop carries the
       impact, a second partial a fifth above gives it the metallic
       edge, a lowpassed noise transient is the hit itself, and a long
       tail underneath is what makes it read as a room rather than a
       beep. Saturating the sum is what stops it sounding polite. */
    function synthBoom() {
      if (!wake()) return;
      var t = ctx.currentTime;

      var shaper = ctx.createWaveShaper();
      var n = 256, curve = new Float32Array(n);
      for (var i = 0; i < n; i++) curve[i] = Math.tanh((i / (n - 1) * 2 - 1) * 3.1);
      shaper.curve = curve;
      shaper.connect(master);

      // body: the drop that carries the punch
      var o1 = ctx.createOscillator(), g1 = ctx.createGain();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(210, t);
      o1.frequency.exponentialRampToValueAtTime(48, t + 0.18);
      o1.frequency.exponentialRampToValueAtTime(33, t + 0.9);
      g1.gain.setValueAtTime(0.0001, t);
      g1.gain.exponentialRampToValueAtTime(1, t + 0.008);
      g1.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      o1.connect(g1); g1.connect(shaper);
      o1.start(t); o1.stop(t + 1.6);

      // partial above it: the edge that keeps it from being a soft thud
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(320, t);
      o2.frequency.exponentialRampToValueAtTime(72, t + 0.14);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(0.42, t + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o2.connect(g2); g2.connect(shaper);
      o2.start(t); o2.stop(t + 0.55);

      // the strike itself
      var hit = noise(0.12), lp = ctx.createBiquadFilter(), hg = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(1600, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 0.12);
      hg.gain.setValueAtTime(0.7, t);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      hit.connect(lp); lp.connect(hg); hg.connect(shaper);
      hit.start(t); hit.stop(t + 0.14);

      // tail: low rumble that decays slowly, so it lands in a space
      var o3 = ctx.createOscillator(), g3 = ctx.createGain();
      o3.type = 'sine';
      o3.frequency.setValueAtTime(41, t);
      g3.gain.setValueAtTime(0.0001, t);
      g3.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
      g3.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      o3.connect(g3); g3.connect(master);
      o3.start(t); o3.stop(t + 2);
    }

    /* Prefer the real sample if it is there. HTMLAudioElement rather
       than a decoded buffer: it is one line, and a miss costs a 404
       instead of a failed decode. */
    var sample = null, sampleOk = false;
    try {
      sample = new Audio();
      sample.preload = 'none';
      sample.volume = 0.55;
      sample.addEventListener('canplaythrough', function () { sampleOk = true; });
      sample.addEventListener('error', function () { sampleOk = false; });
    } catch (e) { sample = null; }

    function boom() {
      if (hushed()) return;
      if (sample && !sample.src) { sample.src = 'audio/vine-boom.mp3'; try { sample.load(); } catch (e) {} }
      if (sampleOk && sample) {
        try { sample.volume = 0.55 * chanLvl(); sample.currentTime = 0; sample.play(); return; } catch (e) {}
      }
      synthBoom();
    }

    return { dud: dud, boom: boom };
  })();

  /* ── the cat ────────────────────────────────────────────────────*/
  var cat = (function () {
    var box = document.getElementById('cat');
    var img = document.getElementById('catImg');
    var tPop = null, tEnd = null;
    if (!box || !img) return { show: function () {} };

    return {
      show: function () {
        clearTimeout(tPop); clearTimeout(tEnd);
        /* Re-setting src restarts an animated gif from frame one.
           The cache-buster is what forces that; without it the browser
           reuses the decoded image and a looping gif never resets. */
        img.src = 'img/cat.gif?' + Date.now();
        box.classList.remove('is-on', 'is-pop');
        void box.offsetWidth;              // reflow, so the animation replays
        box.classList.add('is-on');
        if (NEU.quest) NEU.quest.lock(true);

        /* Minecraft picks a random drift target each time the totem
           fires, which is why no two pops travel the same way. Same
           idea: a direction with a bias upward, because an item that
           drifts down reads as dropped rather than released. */
        var a = Math.random() * Math.PI * 2;
        box.style.setProperty('--tx', (Math.cos(a) * 26).toFixed(1) + 'vw');
        box.style.setProperty('--ty', (Math.sin(a) * 14 - 12).toFixed(1) + 'vh');

        tPop = setTimeout(function () {
          box.classList.add('is-pop');     // spins backwards out, totem-style
          /* 2000ms exactly — the animation is 40 ticks and the class
             must not come off mid-flight or the image snaps back to
             its resting transform for a frame. */
          tEnd = setTimeout(function () {
            box.classList.remove('is-on', 'is-pop');
            if (NEU.quest) NEU.quest.lock(false);
          }, 2000);
        }, 1500);
      }
    };
  })();

  /* ── lights ─────────────────────────────────────────────────────
     A goth site with a light mode. scene.js listens for the same
     flag and lifts the environment intensity to match.

     The switch is broken on the first press: it twitches, makes a dry
     contact click with no low end behind it, and does not engage. Every
     press after that works — and brings the cat and the boom with it. */
  (function lights() {
    var btn = document.getElementById('lightsToggle');
    if (!btn) return;
    var tried = false;

    function set(on) {
      document.body.classList.toggle('is-lit-mode', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', on ? '#EFEBE4' : '#08080B');
      if (NEU.setLights) NEU.setLights(on);
      try { localStorage.setItem('neu_lights', on ? '1' : '0'); } catch (e) {}
    }

    btn.addEventListener('click', function () {
      /* sans.js gets first refusal. Depending on what you are carrying
         this one control smashes the light, refuses to be a light any
         more, or gets repaired — and only falls through to the normal
         toggle when none of those apply. */
      if (NEU.switchHook && NEU.switchHook()) return;
      if (!tried) {
        /* first attempt: nothing happens, loudly */
        tried = true;
        audio.dud();
        btn.classList.remove('is-broken');
        void btn.offsetWidth;
        btn.classList.add('is-broken');
        setTimeout(function () { btn.classList.remove('is-broken'); }, 360);
        return;
      }
      set(!document.body.classList.contains('is-lit-mode'));
      audio.boom();
      cat.show();
    });

    try {
      if (localStorage.getItem('neu_lights') === '1') {
        // Already-on from a previous visit means the switch demonstrably
        // works, so do not make them fight it again.
        tried = true;
        // scene.js may not have registered yet — replay once it has
        NEU.onReady(function () { set(true); });
        set(true);
      }
    } catch (e) {}
  })();

  /* ── scroll ─────────────────────────────────────────────────────
     Reports how much of the hero is left so the glass can fade and
     pause. The copy itself just scrolls: a script-driven drift on it ran
     a frame behind the browser's own scrolling and parked pixel type on
     fractions of a pixel. The depth is in the landscape (stars.ts). */
  var glass = document.getElementById('glassStage');
  var hero  = document.getElementById('top');
  var ticking = false;
  var wasScrolled = false;
  var booted = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(frame);
  }

  function frame() {
    ticking = false;
    var vh = innerHeight, gOp = null;

    /* hero coverage, 1 → 0 across one viewport of scrolling */
    if (hero) {
      var r = hero.getBoundingClientRect();
      var t = 1 - Math.min(1, Math.max(0, -r.top / (vh * 0.85)));
      NEU.heroT = t;
      gOp = document.body.classList.contains('is-ready') ? (t * t).toFixed(3) : '0';

      /* The scroll cue has made its point once you have moved — but
         only hide it once the page has actually settled. Hiding it
         from a layout read taken during boot, or from a scroll the
         browser performed on our behalf, makes it look like the cue
         was never there at all. */
      if (booted) {
        var scrolled = -r.top > vh * 0.06;
        if (scrolled !== wasScrolled) {
          wasScrolled = scrolled;
          document.body.classList.toggle('is-scrolled', scrolled);
        }
      }
    }

    if (glass && gOp !== null) glass.style.opacity = gOp;
  }

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  frame();

  /* ── reveals ────────────────────────────────────────────────────
     IntersectionObserver, plus a per-element failsafe.

     PER ELEMENT, deliberately. A blanket "show everything after N
     seconds" kills every reveal below the fold, and dropping the
     failsafe entirely leaves content invisible if the observer
     never fires. This checks only what is actually on screen and
     stops itself once nothing is left hidden.                     */
  var targets = [].slice.call(document.querySelectorAll('.win, .gallery .lay'));
  var io = null;

  function show(el) {
    el.classList.add('is-shown');
    if (io) io.unobserve(el);
  }

  function showIfNear() {
    if (!guard) return;                     // nothing left to reveal
    var vh = innerHeight, pending = 0;

    for (var i = 0; i < targets.length; i++) {
      var el = targets[i];
      if (el.classList.contains('is-shown')) continue;

      var r = el.getBoundingClientRect();

      /* An element with no box — display:none, or [hidden] like the
         empty-state notice — can never intersect anything. Counting it
         as pending would keep this interval alive for the life of the
         page, so skip it entirely rather than waiting on it forever. */
      if (r.width === 0 && r.height === 0) continue;

      pending++;
      if (r.top < vh * 0.7 && r.bottom > 0) show(el);
    }

    if (!pending) { clearInterval(guard); guard = null; }
  }

  var guard = null;

  if (reduce || !('IntersectionObserver' in window)) {
    targets.forEach(function (el) { el.classList.add('is-shown'); });
  } else {
    targets.forEach(function (el) { el.classList.add('rev'); });
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) show(e.target); });
    }, { threshold: 0, rootMargin: '0px 0px -22% 0px' });   /* the box opens where you can see it open */
    targets.forEach(function (el) { io.observe(el); });

    /* Backstop for a misfiring observer, on a slow interval. It is NOT
       wired to scroll — that would run a full pass of layout reads on
       every scroll event. */
    guard = setInterval(showIfNear, 900);
  }

  /* ── in-page nav ────────────────────────────────────────────── */
  document.querySelectorAll('[data-nav]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (!id || id.charAt(0) !== '#') return;
      var t = document.querySelector(id);
      if (!t) return;
      e.preventDefault();
      t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* ── alpha build / save warning ─────────────────────────────────
     Shown on the second (and later) visit, or whenever a save already
     existed in localStorage when the page opened. Uses Scal's death-menu
     structure (boss-scal.ts + scal/gfx/witch.ts) dressed in the landing
     page's own palette (--void/--ink/--crypt/--bone/--lilac/--blood,
     plus light mode): studded obsidian/lilac chamber, ritual seal,
     shimmering 5x7 pixel letters, and skewed selection rows with the
     pixel soul heart. Continue anyway is top & default; wipe is bottom. */
  (function alphaWarning() {
    var VISIT_KEY = 'neu.visited';
    var WIPED_KEY = 'neu.alpha.wiped';
    /* Index-theme ramps: night (--void/#08080B -> --lilac/#B892FF -> --bone/#EDE7DE)
       and day (--page/#EFEBE4 -> --accent/#5E33BE -> --text/#14141C). */
    var NIGHT_HEX = ['#08080B', '#14141C', '#22222E', '#3A2B60', '#6648AD', '#9A74EB', '#B892FF', '#EDE7DE'];
    var NIGHT_RGB = [
      [8, 8, 11], [20, 20, 28], [34, 34, 46], [58, 43, 96],
      [102, 72, 173], [154, 116, 235], [184, 146, 255], [237, 231, 222]
    ];
    var DAY_HEX = ['#EFEBE4', '#E3DDD3', '#D4CCC0', '#8E7AB8', '#6E4AC8', '#5E33BE', '#3A1E85', '#14141C'];
    var DAY_RGB = [
      [239, 235, 228], [227, 221, 211], [212, 204, 192], [142, 122, 184],
      [110, 74, 200], [94, 51, 190], [58, 30, 133], [20, 20, 28]
    ];
    var RAMP = NIGHT_HEX;
    var RAMP_RGB = NIGHT_RGB;
    function syncPalette() {
      var lit = !!(document.body && document.body.classList.contains('is-lit-mode'));
      RAMP = lit ? DAY_HEX : NIGHT_HEX;
      RAMP_RGB = lit ? DAY_RGB : NIGHT_RGB;
    }
    var BAYER = [
      0, 8, 2, 10,
      12, 4, 14, 6,
      3, 11, 1, 9,
      15, 7, 13, 5
    ];
    var GLYPH: any = {
      A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
      B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
      D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
      H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
      I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
      L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
      P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
      U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
      ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
    };
    var RUNES = [
      ['.....#####......', '....##...##.....', '...##.....##....', '...#.......#....', '...#.......#....', '....#.....#.....', '.....#...#......', '...###...###....'],
      ['.......#........', '.....#####......', '.......#........', '....#######.....', '.......#........', '...###.#.###....', '..#...###...#...', '...###...###....'],
      ['.......#........', '......###.......', '......#.#.......', '.....##.##......', '.....#...#......', '....##...##.....', '....#.....#.....', '...#########....']
    ];

    function getStore() {
      try { return window.localStorage; } catch (e) { return null; }
    }
    function hasAnySave(st) {
      if (!st) return false;
      try {
        for (var i = 0; i < st.length; i++) {
          var k = st.key(i);
          if (k && k.indexOf('neu.save.') === 0) return true;
        }
      } catch (e) {}
      return false;
    }

    function clearAllSaveKeys(st) {
      if (!st) return;
      try {
        for (var k = st.length - 1; k >= 0; k--) {
          var key = st.key(k);
          if (key && (key.indexOf('neu.save.') === 0 || key === VISIT_KEY)) st.removeItem(key);
        }
      } catch (e) {}
    }

    /* Snapshot before save.js or anything else runs. If the user just clicked
       "wipe and reset", finish cleaning any unload-race writes and treat this
       reload as a fresh first visit. */
    var st0 = getStore();
    var justWiped = false;
    try {
      if (window.sessionStorage && window.sessionStorage.getItem(WIPED_KEY) === '1') {
        justWiped = true;
        window.sessionStorage.removeItem(WIPED_KEY);
        clearAllSaveKeys(st0);
      }
    } catch (e) {}
    var hadSaveAtBoot = justWiped ? false : hasAnySave(st0);
    var hadVisitAtBoot = false;
    if (!justWiped) {
      try { hadVisitAtBoot = !!(st0 && st0.getItem(VISIT_KEY) === '1'); } catch (e) {}
    }
    try { if (st0) st0.setItem(VISIT_KEY, '1'); } catch (e) {}

    var search = String(location.search || '');
    var directScene = /[?&](?:room|encounter)=|[?&](?:deck|console)=1(?:&|$)/.test(search);
    var forceMatch = /[?&]alpha=([a-z0-9]+)/i.exec(search);
    var forceParam = forceMatch ? forceMatch[1].toLowerCase() : '';

    var wrap = document.getElementById('alphaWarn');
    var cv = document.getElementById('alphaCanvas') as HTMLCanvasElement;
    var card = document.getElementById('alphaCard');
    var msgEl = document.getElementById('alphaMsg');
    var metaEl = document.getElementById('alphaMeta');
    var rowsEl = document.getElementById('alphaRows');
    var footEl = document.getElementById('alphaFoot');
    var hintEl = document.getElementById('alphaHint');

    var active = false;
    var sel = 0;                /* top row (0) is "continue anyway", default selected */
    var openAt = 0;
    var reason = '';            /* 'save' | 'visit' | 'preview' | '' */
    var savePresent = false;
    var rafId = 0;
    var lastFrame = 0;
    var returnFocus: any = null;

    /* Canvas rendering state */
    var S = 2, W = 0, H = 0;
    var ax = 0, ay = 0, aw = 0, ah = 0;
    var sealX = 0, sealY = 0, sealR = 24;
    var textX = 0, textY = 0, textW = 0, textH = 0;
    var maskData: Uint8Array | null = null;
    var actO: Int32Array | null = null;
    var actU: Float32Array | null = null;
    var actV: Float32Array | null = null;
    var actTaper: Float32Array | null = null;
    var actX: Uint16Array | null = null;
    var actY: Uint16Array | null = null;
    var actCount = 0;
    var textImg: ImageData | null = null;
    var textU32: Uint32Array | null = null;
    var uWaveBuf: Float32Array | null = null;
    var vyWaveBuf: Float32Array | null = null;
    var noiseGrid = new Float32Array(16 * 12);
    var rampU32 = new Uint32Array(8);
    var isLE = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 0x04;
    function syncRampU32() {
      for (var i = 0; i < 8; i++) {
        var rgb = RAMP_RGB[i];
        rampU32[i] = isLE ? ((255 << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0 : ((rgb[0] << 24) | (rgb[1] << 16) | (rgb[2] << 8) | 255) >>> 0;
      }
    }
    var bgCanvas: HTMLCanvasElement | null = null;
    var sealCanvas: HTMLCanvasElement | null = null;
    var textCanvas: HTMLCanvasElement | null = null;
    var embers: any[] = [];

    function h21(x, y) {
      var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    }
    function vnoise(x, y) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var a = h21(ix, iy), b = h21(ix + 1, iy), c = h21(ix, iy + 1), d = h21(ix + 1, iy + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }

    function fmtTime(sec) {
      var s = Math.max(0, Math.floor(Number(sec) || 0));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ':' + (r < 10 ? '0' : '') + r;
    }
    function keyLabel(k) {
      if (NEU.keys && NEU.keys.label) return String(NEU.keys.label(k)).toLowerCase();
      return String(k).toLowerCase();
    }
    function chip(k) {
      return '<span class="alpha__chip">[' + keyLabel(k) + ']</span>';
    }

    function buildMask(lines, sc, gap) {
      var wide = function (s) { return s.length * (5 * sc + gap) - gap; };
      var mw = 0, i, r, c, dx, dy;
      for (i = 0; i < lines.length; i++) mw = Math.max(mw, wide(lines[i]));
      var lineGap = Math.max(4, sc);
      var mh = lines.length * (7 * sc) + (lines.length - 1) * lineGap;
      var mask = new Uint8Array(mw * mh);
      var oy = 0;
      for (i = 0; i < lines.length; i++) {
        var str = lines[i];
        var ox = Math.floor((mw - wide(str)) / 2);
        for (var ci = 0; ci < str.length; ci++) {
          var gl = GLYPH[str.charAt(ci)] || GLYPH[' '];
          for (r = 0; r < 7; r++) {
            for (c = 0; c < 5; c++) {
              if (gl[r].charAt(c) !== '#') continue;
              for (dy = 0; dy < sc; dy++) {
                var py = oy + r * sc + dy;
                for (dx = 0; dx < sc; dx++) {
                  var px = ox + c * sc + dx;
                  if (px >= 0 && px < mw && py >= 0 && py < mh) mask[py * mw + px] = 1;
                }
              }
            }
          }
          ox += 5 * sc + gap;
        }
        oy += 7 * sc + lineGap;
      }
      textW = mw; textH = mh; maskData = mask;
      textCanvas = document.createElement('canvas');
      textCanvas.width = mw; textCanvas.height = mh;
      var tctx = textCanvas.getContext('2d');
      if (tctx && tctx.createImageData) {
        textImg = tctx.createImageData(mw, mh);
        textU32 = new Uint32Array(textImg.data.buffer);
      } else { textImg = null; textU32 = null; }
      uWaveBuf = new Float32Array(mw);
      vyWaveBuf = new Float32Array(mh);
      var cnt = 0, p = 0, xx, yy;
      for (p = 0; p < mask.length; p++) if (mask[p]) cnt++;
      actCount = cnt;
      actO = new Int32Array(cnt);
      actU = new Float32Array(cnt);
      actV = new Float32Array(cnt);
      actTaper = new Float32Array(cnt);
      actX = new Uint16Array(cnt);
      actY = new Uint16Array(cnt);
      var ai = 0;
      p = 0;
      for (yy = 0; yy < mh; yy++) {
        var vv = yy / mh;
        var tp = vv > 0.8 ? (1 - vv) / 0.2 : 1;
        for (xx = 0; xx < mw; xx++, p++) {
          if (!mask[p]) continue;
          actO[ai] = p;
          actU[ai] = xx / mw;
          actV[ai] = vv;
          actTaper[ai] = 0.45 + 0.55 * tp;
          actX[ai] = xx;
          actY[ai] = yy;
          ai++;
        }
      }
      syncRampU32();
    }

    function bakeBackdrop() {
      var bc = document.createElement('canvas');
      bc.width = W; bc.height = H;
      var g = bc.getContext('2d');
      if (!g || !g.createImageData) { bgCanvas = bc; return; }
      var im = g.createImageData(W, H), d = im.data;
      var x, y, i = 0;
      var moat = 4, wall = 6;
      var outL = ax - wall, outR = ax + aw + wall, outT = ay - wall, outB = ay + ah + wall;
      var mL = outL - moat, mR = outR + moat, mT = outT - moat, mB = outB + moat;

      for (y = 0; y < H; y++) {
        for (x = 0; x < W; x++, i += 4) {
          var b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
          var idx = 0;
          if (x >= ax && x < ax + aw && y >= ay && y < ay + ah) {
            /* Dark interior with ragged crimson smoke licking inward from the walls */
            var edge = Math.min(x - ax, ax + aw - 1 - x, y - ay, ay + ah - 1 - y);
            if (edge < 14) {
              var sn = vnoise(x * 0.085, y * 0.085) * 0.65 + vnoise(x * 0.21 + 7, y * 0.21 - 3) * 0.35;
              var k = (1 - edge / 14) * sn;
              if (k > 0.56 + b * 0.14) idx = 2;
              else if (k > 0.30 + b * 0.16) idx = 1;
            }
          } else if (x >= outL && x < outR && y >= outT && y < outB) {
            /* 6 px studded brimstone wall with mortar joints and top-left lit bevels */
            var inX = Math.min(x - outL, outR - 1 - x);
            var inY = Math.min(y - outT, outB - 1 - y);
            var wd = Math.min(inX, inY);
            if (wd === 0 || (x >= ax - 1 && x <= ax + aw && y >= ay - 1 && y <= ay + ah)) {
              idx = 0;
            } else {
              var along = (y < ay || y >= ay + ah) ? x : y;
              var mortar = (along & 7) === 0;
              if (mortar) idx = 1;
              else if (wd === 1 && (y < ay || x < ax)) idx = 4;
              else if (wd === 2 || wd === 3) idx = ((along & 7) === 3 || (along & 7) === 4) ? 4 : 3;
              else idx = 2;
            }
          } else if (x >= mL && x < mR && y >= mT && y < mB) {
            /* 4 px dark moat separating wall from outer fire smoke */
            idx = 0;
          } else {
            /* Outer brimstone fire rivers (two-scale warped smoke + subtle alchemical runes) */
            var wx = x * 0.022 + Math.sin(y * 0.032) * 0.85;
            var wy = y * 0.022 + Math.cos(x * 0.026) * 0.85;
            var n1 = vnoise(wx, wy);
            var n2 = vnoise(wx * 2.3 + n1 * 1.6, wy * 2.3 - n1 * 1.4);
            var v = n1 * 0.52 + n2 * 0.48;
            if (v > 0.78 + b * 0.08) idx = 4;
            else if (v > 0.62 + b * 0.10) idx = 3;
            else if (v > 0.44 + b * 0.12) idx = 2;
            else if (v > 0.28 + b * 0.12) idx = 1;
            else idx = 0;
          }
          var rgb = RAMP_RGB[idx];
          d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
        }
      }
      g.putImageData(im, 0, 0);

      /* Subtle pixel stars in the outer sky, matching stars.ts's index palette */
      var starCols = (document.body && document.body.classList.contains('is-lit-mode'))
        ? ['#5E33BE', '#59546A', '#8C2F4A']
        : ['#EDE7DE', '#B892FF', '#8A8598', '#8C2F4A'];
      for (var sy = 6; sy < H - 6; sy += 14) {
        for (var sx = 6; sx < W - 6; sx += 14) {
          if (sx > mL - 4 && sx < mR + 4 && sy > mT - 4 && sy < mB + 4) continue;
          if (h21(sx + 11, sy + 29) < 0.86) continue;
          var px = sx + Math.floor(h21(sx, sy + 13) * 10);
          var py = sy + Math.floor(h21(sx + 17, sy) * 10);
          g.fillStyle = starCols[Math.floor(h21(sx + 3, sy + 19) * starCols.length) % starCols.length];
          g.fillRect(px, py, 2, 2);
        }
      }

      /* Faint pixel runes etched into the outer mist */
      g.fillStyle = RAMP[2];
      var cell = 38;
      for (var ry = 10; ry < H - 18; ry += cell) {
        for (var rx = 10; rx < W - 18; rx += cell) {
          if (rx + 16 > mL - 4 && rx < mR + 4 && ry + 16 > mT - 4 && ry < mB + 4) continue;
          if (h21(rx, ry) < 0.48) continue;
          var rune = RUNES[Math.floor(h21(rx + 3, ry + 9) * RUNES.length) % RUNES.length];
          var ox = rx + Math.floor(h21(rx, ry + 5) * 10);
          var oy = ry + Math.floor(h21(rx + 7, ry) * 10);
          for (var rr = 0; rr < rune.length; rr++) {
            for (var rc = 0; rc < rune[rr].length; rc++) {
              if (rune[rr].charAt(rc) === '#') g.fillRect(ox + rc, oy + rr, 1, 1);
            }
          }
        }
      }
      bgCanvas = bc;
    }

    function initEmbers() {
      embers = [];
      for (var i = 0; i < 24; i++) {
        embers.push({
          x: ax + 8 + Math.random() * Math.max(10, aw - 16),
          y: ay + 8 + Math.random() * Math.max(10, ah - 16),
          vx: (Math.random() - 0.5) * 6,
          vy: -(8 + Math.random() * 14),
          life: Math.random(),
          sz: Math.random() < 0.35 ? 2 : 1
        });
      }
    }

    function layout() {
      if (!cv || !card) return;
      syncPalette();
      var vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
      S = Math.max(2, Math.min(3, Math.floor(Math.min(vw / 420, vh / 260)) || 2));
      W = Math.max(160, Math.ceil(vw / S));
      H = Math.max(160, Math.ceil(vh / S));
      cv.width = W; cv.height = H;

      var padX = vw < 520 ? 14 : Math.max(24, Math.round(vw * 0.12));
      var padY = vh < 560 ? 14 : Math.max(22, Math.round(vh * 0.08));
      var boxW = Math.min(820, Math.max(280, vw - padX * 2));
      var boxH = Math.min(640, Math.max(400, vh - padY * 2));
      if (boxW > vw - 20) boxW = Math.max(240, vw - 20);
      if (boxH > vh - 20) boxH = Math.max(320, vh - 20);

      aw = Math.floor(boxW / S);
      ah = Math.floor(boxH / S);
      ax = Math.floor((W - aw) / 2);
      ay = Math.floor((H - ah) / 2);

      /* Pick burning-letter scale & line split so ALPHA BUILD always fits cleanly inside the arena */
      var narrow = aw < 245;
      var sc = narrow ? (aw < 170 ? 4 : 5) : (aw >= 330 ? 5 : 4);
      var gap = sc;
      buildMask(narrow ? ['ALPHA', 'BUILD'] : ['ALPHA BUILD'], sc, gap);

      sealR = ah < 210 ? 15 : 22;
      sealX = Math.floor(ax + aw / 2);
      var topPad = ah < 210 ? 10 : Math.min(34, Math.max(18, Math.floor((ah - 210) * 0.25) + 18));
      sealY = Math.floor(ay + sealR + topPad);
      textX = Math.floor(ax + (aw - textW) / 2);
      textY = Math.floor(sealY + sealR + (ah < 210 ? 8 : 14));

      var cardTop = Math.round((textY + textH) * S + (vh < 600 ? 12 : 20));
      card.style.top = cardTop + 'px';
      card.style.maxWidth = Math.max(240, Math.min(460, aw * S - 36)) + 'px';

      bakeBackdrop();
      bakeSealRings();
      syncRampU32();
      initEmbers();
    }

    function bakeSealRings() {
      var r = sealR, sz = r * 2 + 4, scx = r + 2, scy = r + 2;
      var sc = document.createElement('canvas');
      sc.width = sz; sc.height = sz;
      var sg = sc.getContext('2d');
      if (!sg) { sealCanvas = null; return; }
      var steps = Math.max(36, r * 4), k, a;
      sg.fillStyle = RAMP[4];
      for (k = 0; k < steps; k++) {
        a = (k / steps) * Math.PI * 2;
        sg.fillRect(Math.round(scx + Math.cos(a) * r), Math.round(scy + Math.sin(a) * r), 1, 1);
      }
      sg.fillStyle = RAMP[3];
      for (k = 0; k < steps; k++) {
        a = (k / steps) * Math.PI * 2;
        sg.fillRect(Math.round(scx + Math.cos(a) * (r - 4)), Math.round(scy + Math.sin(a) * (r - 4)), 1, 1);
      }
      sealCanvas = sc;
    }

    function drawSeal(g, t, still) {
      var cx = sealX, cy = sealY, r = sealR;
      var rot = still ? 0 : t * 0.35;
      var k, a, x, y;
      /* Outer and inner crisp crimson rings (pre-baked in layout) */
      if (sealCanvas) g.drawImage(sealCanvas, cx - r - 2, cy - r - 2);
      else {
        var steps = Math.max(36, r * 4);
        g.fillStyle = RAMP[4];
        for (k = 0; k < steps; k++) {
          a = (k / steps) * Math.PI * 2;
          g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
        }
        g.fillStyle = RAMP[3];
        for (k = 0; k < steps; k++) {
          a = (k / steps) * Math.PI * 2;
          g.fillRect(Math.round(cx + Math.cos(a) * (r - 4)), Math.round(cy + Math.sin(a) * (r - 4)), 1, 1);
        }
      }
      /* Rotating 8-point cardinal rune ticks */
      for (k = 0; k < 8; k++) {
        a = rot + (k * Math.PI) / 4;
        var ca = Math.cos(a), sa = Math.sin(a);
        g.fillStyle = (k & 1) ? RAMP[4] : RAMP[5];
        for (var d = r - 4; d <= r + 1; d++) {
          g.fillRect(Math.round(cx + ca * d), Math.round(cy + sa * d), 1, 1);
        }
        /* Inner diamond vertices */
        var ir = r - 8;
        x = Math.round(cx + ca * ir); y = Math.round(cy + sa * ir);
        g.fillStyle = (k & 1) ? RAMP[5] : RAMP[6];
        g.fillRect(x, y, 1, 1);
      }
      /* Inner glowing warning sigil (!) in crisp pixel art */
      var pulse = still ? 0.6 : 0.5 + 0.5 * Math.sin(t * 3.8);
      var core = pulse > 0.65 ? RAMP[7] : RAMP[6];
      var rim = RAMP[5];
      var barH = Math.max(6, Math.floor(r * 0.48));
      var topY = cy - Math.floor(barH / 2) - 2;
      g.fillStyle = rim;
      g.fillRect(cx - 2, topY, 5, barH);
      g.fillRect(cx - 2, topY + barH + 2, 5, 3);
      g.fillStyle = core;
      g.fillRect(cx - 1, topY + 1, 3, Math.max(2, barH - 2));
      g.fillRect(cx - 1, topY + barH + 3, 3, 1);
    }

    function drawBurningLetters(g, t, up, still) {
      if (!maskData || !textCanvas || !textImg || !textU32 || !actO || !actU || !actV || !actTaper || !actX || !actY || !uWaveBuf || !vyWaveBuf) return;
      var tg = textCanvas.getContext('2d');
      if (!tg) return;
      var mw = textW, mh = textH;
      var u32 = textU32;
      var ignite = still ? 1 : Math.min(1, up / 0.65);
      var front = ignite * 1.18;
      var tm = still ? 0.9 : t;
      var shiftX = -tm * 1.4, shiftY = tm * 2.2;
      var gx0 = Math.floor(shiftX), gy0 = Math.floor(shiftY);
      var gw = 13, gh = 9, gx, gy, xx, yy;
      for (gy = 0; gy < gh; gy++) {
        var row = gy * gw, iy = gy0 + gy;
        for (gx = 0; gx < gw; gx++) noiseGrid[row + gx] = h21(gx0 + gx, iy);
      }
      var phaseX = tm * 9.0 + 1.57, invW = 18.0 / mw;
      for (xx = 0; xx < mw; xx++) uWaveBuf[xx] = (Math.sin(phaseX + xx * invW) * 0.5 + 0.5) * 0.45;
      var phaseY = tm * -13.0 + 1.57, invH = 7.1 / mh;
      for (yy = 0; yy < mh; yy++) vyWaveBuf[yy] = Math.sin(phaseY - yy * invH) * 0.3;

      var r0 = rampU32[3], r1 = rampU32[4], r2 = rampU32[5], r3 = rampU32[6], r4 = rampU32[7];
      for (var k = 0; k < actCount; k++) {
        var u = actU[k];
        var po = actO[k];
        if (u > front) { u32[po] = 0; continue; }
        var v = actV[k];
        var ignEdge = (front - u) / 0.12;
        if (ignEdge < 0) ignEdge = 0; else if (ignEdge > 1) ignEdge = 1;
        var nx = u * 10 + shiftX, ny = v * 6 + shiftY;
        var ix = Math.floor(nx), iy2 = Math.floor(ny);
        var fx = nx - ix, fy = ny - iy2;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        var gOff = (iy2 - gy0) * gw + (ix - gx0);
        var a = noiseGrid[gOff], b = noiseGrid[gOff + 1], c = noiseGrid[gOff + gw], dd = noiseGrid[gOff + gw + 1];
        var n = a + (b - a) * fx + (c - a) * fy + (a - b - c + dd) * fx * fy;
        var bright = (uWaveBuf[actX[k]] + vyWaveBuf[actY[k]]) * 0.55 + n * 0.55 + (1 - ignEdge) * 0.65;
        if (bright < 0) bright = 0; else if (bright > 1) bright = 1;
        bright *= actTaper[k];
        u32[po] = (ignEdge < 0.35 || bright > 0.78) ? r4 : bright > 0.58 ? r3 : bright > 0.38 ? r2 : bright > 0.20 ? r1 : r0;
      }
      tg.putImageData(textImg, 0, 0);
      g.drawImage(textCanvas, textX, textY);
    }

    function drawEmbers(g, dt, still) {
      if (still) return;
      for (var i = 0; i < embers.length; i++) {
        var e = embers[i];
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.life -= dt * 0.32;
        if (e.life <= 0 || e.y < ay + 4 || e.x < ax + 4 || e.x > ax + aw - 4) {
          /* Half spawn off the burning letters, half rise from the arena floor */
          if (i & 1) {
            e.x = textX + Math.random() * Math.max(10, textW);
            e.y = textY + Math.random() * Math.max(8, textH);
          } else {
            e.x = ax + 10 + Math.random() * Math.max(10, aw - 20);
            e.y = ay + ah - 8 - Math.random() * 16;
          }
          e.vx = (Math.random() - 0.5) * 7;
          e.vy = -(10 + Math.random() * 14);
          e.life = 0.6 + Math.random() * 0.4;
        }
        var col = e.life > 0.72 ? RAMP[7] : e.life > 0.42 ? RAMP[6] : RAMP[5];
        g.fillStyle = col;
        g.fillRect(Math.round(e.x), Math.round(e.y), e.sz, e.sz);
      }
    }

    function draw(now) {
      if (!cv) return;
      var g = cv.getContext('2d');
      if (!g) return;
      var still = !!reduce;
      var up = Math.max(0, (now - openAt) / 1000);
      var dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
      lastFrame = now;

      if (bgCanvas) g.drawImage(bgCanvas, 0, 0);
      else { g.fillStyle = RAMP[0]; g.fillRect(0, 0, W, H); }

      drawEmbers(g, dt, still);
      drawSeal(g, up, still);
      drawBurningLetters(g, up, up, still);
    }

    function sceneActive() {
      return !!(
        (document.body && document.body.classList.contains('is-playing')) ||
        NEU.activeMinigame ||
        (NEU.kernel && NEU.kernel.current && NEU.kernel.current())
      );
    }

    function tick(now) {
      if (!active) { rafId = 0; return; }
      if (sceneActive()) { close(); return; }
      if (!NEU.perf || NEU.perf.paced(now)) draw(now);
      if (!reduce) rafId = requestAnimationFrame(tick);
      else rafId = 0;
    }

    function saveSummary() {
      var st = getStore();
      var liveSave = NEU.save && NEU.save.load ? NEU.save.load() : null;
      var hasRaw = hasAnySave(st);
      var pct = 0;
      if (liveSave && NEU.quest && NEU.quest.progress) {
        var prog = NEU.quest.progress();
        if (prog && typeof prog.pct === 'number') pct = Math.max(0, Math.min(100, Math.round(prog.pct)));
      }
      var tier = NEU.diff && NEU.diff.name ? NEU.diff.name() : '';
      var play = NEU.save && NEU.save.playtime ? NEU.save.playtime() : 0;
      if (liveSave) {
        var parts = ['existing save'];
        if (pct > 0) parts.push(pct + '%');
        if (tier) parts.push(tier);
        if (play > 0) parts.push(fmtTime(play));
        return { bar: Math.max(pct, 8), label: parts.join(' \u00b7 ') };
      }
      if (hasRaw) {
        return { bar: 12, label: 'existing browser save data found' };
      }
      if (savePresent) {
        return { bar: 18, label: 'existing save \u00b7 alpha build' };
      }
      return { bar: 0, label: hadVisitAtBoot ? 'returning visit \u00b7 no save file yet' : 'no save file yet' };
    }

    function paintRows() {
      if (!rowsEl) return;
      var rows = rowsEl.querySelectorAll('.dead__row');
      for (var i = 0; i < rows.length; i++) {
        var isSel = Number(rows[i].getAttribute('data-row')) === sel;
        rows[i].classList.toggle('is-sel', isSel);
      }
      if (footEl) {
        footEl.textContent = sel === 0
          ? 'keeps your current save as-is'
          : 'erases your browser save and starts fresh';
      }
      if (hintEl) {
        hintEl.innerHTML = sel === 0
          ? 'press ' + chip('z') + ' to continue anyway'
          : 'press ' + chip('z') + ' to wipe and reset';
      }
    }

    function selectRow(i, focusIt?) {
      i = i === 1 ? 1 : 0;
      var changed = sel !== i;
      sel = i;
      if (changed && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
      paintRows();
      if (focusIt && rowsEl) {
        var btn = rowsEl.querySelector('[data-row="' + sel + '"]') as HTMLElement;
        if (btn && btn.focus) btn.focus();
      }
    }

    function wipeAndReset(noReload?) {
      NEU.dbgLog('landing', 'alpha-warn wipe-and-reset');
      try { if (NEU.save && NEU.save.wipe) NEU.save.wipe(); } catch (e) {}
      clearAllSaveKeys(getStore());
      if (!noReload) {
        try { if (window.sessionStorage) window.sessionStorage.setItem(WIPED_KEY, '1'); } catch (e) {}
      }
      close();
      if (noReload) return;
      try {
        if (forceParam) location.replace(location.pathname + location.hash);
        else location.reload();
      } catch (e) {}
    }

    function activate() {
      if (!active) return;
      if (sel === 1) wipeAndReset(false);
      else close();
    }

    var bodyObs: any = null;
    function watchPlaying() {
      if (bodyObs || typeof MutationObserver === 'undefined' || !document.body) return;
      bodyObs = new MutationObserver(function () {
        if (active && document.body.classList.contains('is-playing')) close();
      });
      bodyObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    function unwatchPlaying() {
      if (bodyObs) { bodyObs.disconnect(); bodyObs = null; }
    }

    function open(opts?) {
      if (!wrap || !card) return;
      opts = opts || {};
      savePresent = opts.hasSave !== undefined ? !!opts.hasSave : (hadSaveAtBoot || hasAnySave(getStore()));
      reason = opts.reason || (savePresent ? 'save' : (hadVisitAtBoot ? 'visit' : 'enter'));
      active = true;
      sel = 0;
      openAt = performance.now();
      lastFrame = 0;
      returnFocus = document.activeElement;

      if (msgEl) {
        msgEl.innerHTML = savePresent
          ? 'this game is still in alpha.<br>we ship updates regularly, and older saves may be broken.'
          : 'this game is still in alpha.<br>we ship updates regularly, so saves may break between builds.';
      }
      if (metaEl) {
        var sum = saveSummary();
        var ticks = [0.2, 0.4, 0.6, 0.8].map(function (g) { return '<i style="left:' + (g * 100) + '%"></i>'; }).join('');
        metaEl.innerHTML = '<span class="dead__bar"><span style="width:' + sum.bar + '%"></span>' + ticks + '</span>' +
          '<span>' + sum.label + '</span>';
      }

      wrap.hidden = false;
      document.body.classList.add('is-alpha-warn');
      watchPlaying();
      layout();
      paintRows();
      draw(openAt);
      if (!reduce) rafId = requestAnimationFrame(tick);

      var defBtn = rowsEl && rowsEl.querySelector('[data-row="0"]') as HTMLElement;
      if (defBtn && defBtn.focus) defBtn.focus();
      NEU.dbgLog('landing', 'alpha-warn open reason=' + reason);
    }

    function close() {
      if (!active) return;
      active = false;
      unwatchPlaying();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (wrap) wrap.hidden = true;
      document.body.classList.remove('is-alpha-warn');
      if (returnFocus && typeof returnFocus.focus === 'function') {
        try { returnFocus.focus(); } catch (e) {}
      }
      returnFocus = null;
      NEU.dbgLog('landing', 'alpha-warn close');
    }

    if (rowsEl) {
      var rowOf = function (e: any) {
        var r = e.target && e.target.closest ? e.target.closest('.dead__row') : null;
        return r ? Number(r.getAttribute('data-row')) : -1;
      };
      rowsEl.addEventListener('pointermove', function (e) {
        if (!active) return;
        var r = rowOf(e);
        if (r >= 0) selectRow(r, false);
      });
      rowsEl.addEventListener('focusin', function (e) {
        if (!active) return;
        var r = rowOf(e);
        if (r >= 0) selectRow(r, false);
      });
      rowsEl.addEventListener('click', function (e) {
        if (!active) return;
        var r = rowOf(e);
        if (r < 0) return;
        selectRow(r, false);
        if (performance.now() - openAt < 200) return;
        activate();
      });
    }

    addEventListener('keydown', function (e) {
      if (!active) return;
      if (sceneActive()) { close(); return; }
      var k = e.key;
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'w' || k === 'W' || k === 's' || k === 'S') {
        e.preventDefault(); e.stopImmediatePropagation();
        selectRow(sel === 0 ? 1 : 0, true);
        return;
      }
      if (k === 'Tab') {
        e.preventDefault(); e.stopImmediatePropagation();
        selectRow(sel === 0 ? 1 : 0, true);
        return;
      }
      if (k === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        close();
        return;
      }
      if (k === 'z' || k === 'Z' || k === 'Enter' || k === ' ') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat || performance.now() - openAt < 250) return;
        activate();
      }
    }, true);

    addEventListener('resize', function () {
      if (!active) return;
      layout();
      draw(performance.now());
    });

    if (window.NEU && window.NEU.motion) {
      window.NEU.motion.on(function () {
        if (!active) return;
        draw(performance.now());
        if (!reduce && !rafId) rafId = requestAnimationFrame(tick);
      });
    }

    function maybeShowOnBoot() {
      if (active) return;
      if (forceParam) {
        open({ hasSave: forceParam === 'save' ? true : (hadSaveAtBoot || hasAnySave(getStore())), reason: forceParam === 'save' ? 'save' : 'preview' });
        return;
      }
      if (directScene) return;
      if (justWiped) return;
      if (sceneActive()) return;
      open({ hasSave: hadSaveAtBoot, reason: hadSaveAtBoot ? 'save' : (hadVisitAtBoot ? 'visit' : 'enter') });
    }

    NEU.alphaWarn = {
      open: open,
      close: close,
      wipe: wipeAndReset,
      _boot: maybeShowOnBoot,
      get active() { return active; },
      get reason() { return reason; },
      get selected() { return sel; }
    };
  })();

  /* ── the one-line error (J5) ────────────────────────────────────
     A script that throws used to leave a page that simply stopped, with
     no word on it. This puts ONE line at the bottom, in the game's
     voice, with a way out.

     The error itself is never shown. A message can carry a file path, a
     line number or a stack, and none of that belongs on a visitor's
     screen. The text is set with textContent, so markup inside a message
     is only characters. Once per page load: a loop that throws every
     frame must not stack a line per frame.                              */
  var brokenShown = false;
  function showBrokenLine() {
    if (brokenShown) return;
    brokenShown = true;
    var line = document.createElement('p');
    line.className = 'errline';
    line.setAttribute('role', 'status');
    var words = document.createElement('span');
    words.textContent = "* something broke. it's not your fault. reload?";
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'reload';
    btn.addEventListener('click', function () { location.reload(); });
    line.appendChild(words);
    line.appendChild(btn);
    (document.body || document.documentElement).appendChild(line);
  }
  var pageErrSeen = {}, pageErrN = 0;
  function pageErr(msg, file, line, col, stack) {
    if (pageErrN > 20) return;
    var key = msg + '@' + (file || '') + ':' + (line || 0) + ':' + (col || 0);
    if (pageErrSeen[key]) return;
    pageErrSeen[key] = 1; pageErrN++;
    NEU.dbgLog('page-error', msg + (file ? ' @' + String(file).split('/').pop() + ':' + line : ''), stack);
  }
  addEventListener('error', function (e: any) {
    showBrokenLine();
    pageErr((e && e.message) || 'error', e && e.filename, e && e.lineno, e && e.colno, e && e.error && e.error.stack);
  });
  addEventListener('unhandledrejection', function (e) {
    /* A sound the browser refuses, or fails to play, rejects play() with
       one of these names. Every sound on the page has a synth fallback
       for that, so it is not a broken page and gets no line. */
    var r = e && e.reason;
    if (r && /^(NotAllowedError|NotSupportedError|AbortError)$/.test(r.name)) return;
    pageErr('unhandled rejection: ' + ((r && r.message) || r || 'error'), '', 0, 0, r && r.stack);
    showBrokenLine();
  });
})();

/* ── install (D6) ───────────────────────────────────────────────
   Chrome and Edge offer one beforeinstallprompt. Keep it and show the
   footer button; hide it again once installed, or when already standalone.
   On iOS Safari (no beforeinstallprompt) show the footer button, optional
   bottom pill, and an Add-to-Home-Screen guide sheet. */
(function install() {
  var btn = document.getElementById('installBtn');
  var bar = document.getElementById('iosInstallBar');
  var barOpen = document.getElementById('iosInstallOpen');
  var barClose = document.getElementById('iosInstallClose');
  var sheet = document.getElementById('iosInstall');
  var sheetX = document.getElementById('iosInstallSheetX');
  var sheetDone = document.getElementById('iosInstallDone');
  var sheetNote = document.getElementById('iosInstallNote');
  var sheetCopy = document.getElementById('iosInstallCopy');
  var DISMISS_KEY = 'neu_ios_install_dismissed';
  var deferred: any = null;
  var lastFocus: any = null;
  var copyTimer: any = null;

  function standalone() {
    return !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || (navigator as any).standalone);
  }
  function isIOS() {
    var ua = navigator.userAgent || '';
    var platform = navigator.platform || '';
    var touch = navigator.maxTouchPoints || 0;
    return /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && touch > 1);
  }
  function isInAppOrNonSafariIOS() {
    if (!isIOS()) return false;
    var ua = navigator.userAgent || '';
    return /CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|TikTok|BytedanceWebview|Discord|Line\/|Twitter|Snapchat/i.test(ua) || !/Safari/i.test(ua);
  }
  function reducedMotion() {
    var N = (window as any).NEU;
    if (N && N.motion && typeof N.motion.reduced === 'function') return !!N.motion.reduced();
    return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function readDismissed() {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch (e) { return false; }
  }
  function saveDismissed() {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) {}
  }
  function cleanUrl() {
    var href = (location && location.href) || 'https://www.neu.ac/';
    try {
      var u = new URL(href);
      u.searchParams.delete('install');
      return u.toString();
    } catch (e) {
      return href.replace(/([?&])install=1(&|$)/, function (_, p1, p2) {
        return p2 === '&' ? p1 : '';
      }) || 'https://www.neu.ac/';
    }
  }
  function copyText(text, done) {
    var cb = navigator.clipboard;
    if (cb && typeof cb.writeText === 'function') {
      cb.writeText(text).then(done, function () { fallbackCopy(text, done); });
      return;
    }
    fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
    } catch (e) {}
    done();
  }
  function drop() {
    deferred = null;
    if (btn) btn.hidden = true;
    if (bar) bar.hidden = true;
  }
  function openSheet() {
    if (!sheet || !sheet.hidden) return;
    lastFocus = document.activeElement;
    if (sheetNote) sheetNote.hidden = !isInAppOrNonSafariIOS();
    sheet.hidden = false;
    if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
      sheet.classList.add('is-open');
    } else {
      requestAnimationFrame(function () {
        if (sheet && !sheet.hidden) sheet.classList.add('is-open');
      });
    }
    var target = sheetDone || sheetX;
    if (target && typeof target.focus === 'function') {
      try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} }
    }
  }
  function closeSheet() {
    if (!sheet || sheet.hidden) return;
    sheet.classList.remove('is-open');
    sheet.hidden = true;
    var prev = lastFocus;
    lastFocus = null;
    if (prev && typeof prev.focus === 'function') {
      try { prev.focus({ preventScroll: true }); } catch (e) { try { prev.focus(); } catch (e2) {} }
    }
  }

  var ios = isIOS();
  var webInstall = typeof (navigator as any).install === 'function';
  if (!standalone()) {
    if (btn && (ios || webInstall)) btn.hidden = false;
    if (ios && bar && !readDismissed()) bar.hidden = false;
    if (/[?&]install=1(?:&|$)/.test(location.search || '')) openSheet();
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    if (standalone()) return;
    deferred = e;
    if (btn) btn.hidden = false;
  });
  if (btn) {
    btn.addEventListener('click', function () {
      if (deferred) {
        var e = deferred;
        e.prompt();
        if (e.userChoice && e.userChoice.then) e.userChoice.then(drop, drop);
        else drop();
        return;
      }
      if (typeof (navigator as any).install === 'function') {
        try {
          var p = (navigator as any).install();
          if (p && p.then) p.then(drop, function () {});
          else drop();
        } catch (err) {}
        return;
      }
      if (ios && !standalone()) openSheet();
    });
  }
  if (barOpen) barOpen.addEventListener('click', openSheet);
  if (barClose) {
    barClose.addEventListener('click', function () {
      if (bar) bar.hidden = true;
      saveDismissed();
    });
  }
  if (sheet) {
    sheet.addEventListener('click', function (e) {
      var t = e.target as any;
      if (t && ((t.getAttribute && t.getAttribute('data-ios-close')) || (t.closest && t.closest('[data-ios-close]')))) {
        closeSheet();
      }
    });
  }
  if (sheetX) sheetX.addEventListener('click', closeSheet);
  if (sheetDone) sheetDone.addEventListener('click', closeSheet);
  if (sheetCopy) {
    sheetCopy.addEventListener('click', function () {
      var label = sheetCopy.getAttribute('data-label') || sheetCopy.textContent || 'Copy link';
      sheetCopy.setAttribute('data-label', label);
      copyText(cleanUrl(), function () {
        sheetCopy.textContent = 'Copied!';
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(function () {
          sheetCopy.textContent = label;
          copyTimer = null;
        }, 1800);
      });
    });
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sheet && !sheet.hidden) {
      e.preventDefault();
      closeSheet();
    }
  });
  window.addEventListener('appinstalled', drop);
})();

/* ── service worker ───────────────────────────────────────────── */
(function registerSW() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker || !navigator.serviceWorker.register) return;
  var proto = location.protocol;
  var host = location.hostname;
  if (proto !== 'https:' && host !== 'localhost' && host !== '127.0.0.1') return;
  function reg() {
    try {
      var p = navigator.serviceWorker.register('./sw.js', { scope: './' });
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  if (document.readyState === 'complete') reg();
  else window.addEventListener('load', reg);
})();

/* Honest deep-link banner: a link that names a room or encounter that
   does not exist (or not yet) says so instead of failing silently. */
function pageDbg(kind, msg) { try { var N = (window as any).NEU; var d = N && (N.debugger || (N.settings && N.settings.debug)); if (d && d.log) d.log(kind, msg); } catch (e) {} }















function linkBanner(text) {
  if (typeof document === 'undefined' || !document.body) return;
  var old = document.getElementById('linkBanner');
  if (old && old.parentNode) old.parentNode.removeChild(old);
  var el = document.createElement('div');
  el.id = 'linkBanner';
  el.setAttribute('role', 'alert');
  el.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:93;' +
    'font:400 16px/1.3 var(--font);color:#FFFFFF;background:#170D1F;' +
    'border:3px solid #FFD84A;padding:16px 24px;max-width:90vw;text-align:center';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 6000);
}

/* Direct scene link: ?encounter=rhythm[&song=N] opens that encounter on load (same reach as the console's reset command). */
(function directEncounter() {
  var m = /[?&]encounter=([a-z]+)(?:&song=(\d+))?(?:&|$)/.exec(location.search);
  if (!m) return;
  window.addEventListener('load', function () {
    setTimeout(function () {
      var known = 'bullet dark scal polt exo draedon rhythm quiz cart mage'.split(' ');
      if (known.indexOf(m[1]) < 0) { pageDbg('link', 'encounter ' + m[1] + ' unknown banner'); linkBanner('no such encounter: ' + m[1] + '. nothing opened.'); return; }
      var e = (window as any).NEU && (window as any).NEU[m[1]];
      /* e may still be the prelude stub (no cleared()), so rhythm.open clamps the encore itself */
      var locked = m[1] === 'rhythm' && m[2] && e && e.cleared && (+m[2]) > (+e.cleared() || 0);
      if (locked) { pageDbg('link', 'encounter rhythm song=' + m[2] + ' locked practice-mode'); linkBanner('song ' + ((+m[2]) + 1) + ' is still locked. practice mode.'); }
      if (e && e.open) { pageDbg('link', 'encounter ' + m[1] + ' song=' + (m[2] || '-') + ' opened'); e.open(m[2] ? { song: +m[2], link: true } : undefined); }
      else { pageDbg('link', 'encounter ' + m[1] + ' no-open banner'); linkBanner('no such encounter: ' + m[1] + '. nothing opened.'); }
    }, 300);
  });
})();

/* Direct room link: ?room=b2_blocks opens that walking room on load (LAN review of one scene). */
(function directRoom() {
  var m = /[?&]room=([a-z][a-z0-9_]*)(?:&|$)/.exec(location.search);
  var sp = /[?&]spawn=([a-z0-9_]+)(?:&|$)/.exec(location.search);
  if (!m) {
    var bad = /[?&]room=([^&]+)/.exec(location.search);
    if (bad) window.addEventListener('load', function () { pageDbg('link', 'room ' + String(bad[1]).slice(0, 24) + ' invalid-format banner'); linkBanner('no such room: ' + bad[1] + '. nothing opened.'); });
    return;
  }
  window.addEventListener('load', function () {
    setTimeout(function () {
      var E = (window as any).NEU && (window as any).NEU.engine;
      var rooms = null;
      try { rooms = E && E.rooms; } catch (err) { rooms = null; }
      if (E && Array.isArray(rooms) && rooms.indexOf(m[1]) < 0) { pageDbg('link', 'room ' + m[1] + ' unknown banner'); linkBanner('no such room: ' + m[1] + '. nothing opened.'); return; }
      if (E && E.enter) { pageDbg('link', 'room ' + m[1] + ' spawn=' + (sp ? sp[1] : '-') + ' entered'); E.enter(m[1], sp ? sp[1] : undefined); }
      else { pageDbg('link', 'room ' + m[1] + ' no-engine banner'); linkBanner('no such room: ' + m[1] + '. nothing opened.'); }
    }, 300);
  });
})();

/* Direct link support: ?console=1 or ?deck=1 opens the console directly on load. */
(function directConsole() {
  if (!/[?&](?:deck|console)=1(?:&|$)/.test(location.search)) return;
  window.addEventListener('load', function () {
    setTimeout(function () {
      var NEU = (window as any).NEU;
      if (NEU && NEU.deck && NEU.deck.open) NEU.deck.open({ shelf: true });
    }, 0);
  });
})();

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */
(function directSeed() {
  var m = /[?&]seed=([^&]*)/.exec(location.search);
  if (!m) return;
  window.addEventListener('load', function () {
    if (/^-?\d+$/.test(m[1])) pageDbg('link', 'seed ' + m[1] + ' parsed');
    else pageDbg('link', 'seed ' + m[1].slice(0, 16) + ' invalid random-fallback');
  });
})();

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */

/* Deep-link seed: ?seed=N pins quiz/scal randomness (their own parsers);
   log the parse outcome here so a bad link says why it fell back. */
