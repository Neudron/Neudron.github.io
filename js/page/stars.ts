/* ═══════════════════════════════════════════════════════════════════
   neu — pixel starfield.

   Ported from a React/TS component to plain script. The technique is
   the interesting part and it survives the port intact:

     · every star snaps to a pixelSize grid, so nothing is ever drawn
       on a half-pixel — that grid IS the retro look
     · twinkle steps between two discrete opacities instead of easing
       between them. A smooth fade reads as modern; a hard step reads
       as 16-bit
     · the whole loop is capped at 16fps. Not a performance measure —
       a low frame rate is part of the aesthetic
     · a slice of the field is replaced every few seconds, so the sky
       drifts without anything visibly moving

   The canvas is FIXED and viewport-sized. It therefore covers the
   page at every scroll position — the sky is present from the first
   pixel to the last — and because nothing moves it with the scroll,
   the stars hold still while the content passes over them.

   A document-height canvas was tried and reverted. Making the layer
   `position: absolute` inside a `position: relative` body, on a body
   that already carries `overflow-x: hidden`, changes which element
   owns the page's scrolling box. That is subtle, differs between
   engines, and broke scrolling outright. A fixed layer touches none
   of that.

   Changed from the original on purpose: the 16-bit rainbow palette
   (light red, green, cyan, purple) reads as confetti here, so it is
   weighted to bone and ash; the canvas is NOT scaled by
   devicePixelRatio, because one canvas pixel covering two device
   pixels is exactly the chunk we want; the shooting stars are gone,
   since something darting past every few seconds pulls the eye off
   the text; and the backdrop is a flat fill matching --page exactly
   rather than a gradient — any region the canvas does not cover
   falls back to the page colour, and a lit gradient against a flat
   fallback shows as a hard seam.

   The canvas is published on NEU.stars so scene.js can use it as a
   texture: the glass then refracts real stars.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  var reduce = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduce = r; });

  function dbgLog(kind, msg) {
    try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(kind, msg); } catch (e) {}
  }















  var canvas = document.getElementById('starCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  if ((window as any).__NEU_PAGE_GFX_URL__) {
    addEventListener('load', function () {
      import((window as any).__NEU_PAGE_GFX_URL__).then(function () {
        if (NEU.pageGfx) { paint(); return; }
        if (!reduce) return;
        var tries = 0;
        (function waitReady() {
          if (NEU.pageGfx) { paint(); return; }
          if (++tries < 20) requestAnimationFrame(waitReady);
        })();
      }).catch(function () { /* renderer failed to load; stars stay unpainted, as before */ });
    });
  }

  /* ── configuration ──────────────────────────────────────────── */
  var PIXEL          = 5;        // star size, and the grid they snap to
  var DENSITY        = 0.00006;  // stars per square pixel
  var TWINKLE_CHANCE = 0.7;
  var TWINKLE_MIN    = 2;        // seconds per half-cycle
  var TWINKLE_MAX    = 4;
  var REGEN_EVERY    = 5000;     // ms
  var REGEN_FRACTION = 0.15;
  var TARGET_FPS     = 16;
  var FRAME_MS       = 1000 / TARGET_FPS;

  /* Weighted by repetition — bone dominates, blood is a rare accent.
     Restraint here is what keeps it goth rather than Halloween. */
  var COLORS = [
    '#EDE7DE', '#EDE7DE', '#EDE7DE', '#EDE7DE', '#EDE7DE',
    '#C9C3D6', '#C9C3D6', '#C9C3D6',
    '#B892FF', '#B892FF',
    '#FFF2CF',
    '#8C2F4A'
  ];
  var COLORS_LIT = [
    '#3A3550', '#3A3550', '#3A3550', '#3A3550', '#3A3550',
    '#4A4560', '#4A4560', '#4A4560',
    '#5E33BE', '#5E33BE',
    '#6B5A3A',
    '#8C2F4A'
  ];

  var stars = [];
  var lit = false;
  var px = -999, py = -999, GLOW_R2 = 110 * 110;
  addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; }, { passive: true });
  document.documentElement.addEventListener('mouseleave', function () { px = py = -999; });
  var w = 0, h = 0;

  var secretDocX = 0, secretDocY = 0, secretReady = false;

  NEU.stars = {
    canvas: canvas,
    version: 0,       // bumped on every repaint; scene.js watches this
    layoutSecret: layoutSecret,
    setLit: function (on) { lit = !!on; recolor(); paint(); },
    onSecret: null    // sans.js sets this: the reward for clicking the hidden star
  };

  /* Keyboard twin for the secret: the star is a canvas cell, so the
     pointer test below is unreachable by keys. This invisible button
     sits on the same cell, is a Tab stop on the landing, and fires the
     same secret through the same guard. */
  var secretBtn = document.createElement('button');
  secretBtn.type = 'button';
  secretBtn.className = 'star-secret';
  secretBtn.setAttribute('aria-label', 'a star that is not like the others');
  secretBtn.hidden = true;
  secretBtn.addEventListener('click', function () {
    if (!secretReady || !NEU.stars.onSecret || document.body.classList.contains('is-playing') || NEU.activeMinigame) return;
    NEU.stars.onSecret();
  });
  document.body.appendChild(secretBtn);

  /* canvas is pointer-events none, so a click on the star's cell reaches the page */
  addEventListener('click', function (e: any) {
    if (!secretReady || !NEU.stars.onSecret || document.body.classList.contains('is-playing') || NEU.activeMinigame || e.target.closest('a,button,input,textarea,select,label,[role="button"],#boot')) return;
    var x = secretDocX - (window.scrollX || window.pageXOffset || 0);
    var y = secretDocY - (window.scrollY || window.pageYOffset || 0);
    if (e.clientX >= x - 3 && e.clientX < x + PIXEL + 3 && e.clientY >= y - 3 && e.clientY < y + PIXEL + 3) NEU.stars.onSecret();
  });

  function palette() { return lit ? COLORS_LIT : COLORS; }

  function makeStar() {
    var pal = palette();
    var base = Math.random() * 0.5 + 0.5;
    var ci = Math.floor(Math.random() * pal.length);
    return {
      ci: ci,
      x: Math.floor(Math.random() * (w / PIXEL)) * PIXEL,
      y: Math.floor(Math.random() * (h / PIXEL)) * PIXEL,
      color: pal[ci],
      base: base,
      alpha: base,
      twinkle: Math.random() < TWINKLE_CHANCE,
      speed: TWINKLE_MIN + Math.random() * (TWINKLE_MAX - TWINKLE_MIN),
      dir: -1,
      timer: Math.random() * TWINKLE_MAX   // desync, or they all blink together
    };
  }

  /* Swap ink, keep the constellation. Rebuilding here would
     re-randomise every position, so flipping the lights would throw
     away the sky the visitor was looking at. The palettes are index-
     aligned, so a star keeps its brightness class across themes. */
  function recolor() {
    var pal = palette();
    for (var i = 0; i < stars.length; i++) stars[i].color = pal[stars[i].ci];
  }

  function rebuild() {
    stars = [];
    var n = Math.floor(w * h * DENSITY);
    for (var i = 0; i < n; i++) stars.push(makeStar());
  }

  function layoutSecret() {
    var sans = document.getElementById('sans');
    if (!sans || sans.hidden) return;
    var r = sans.getBoundingClientRect();
    secretDocX = Math.round(r.left + (window.scrollX || window.pageXOffset || 0) - 17);
    secretDocY = Math.round(r.top + (window.scrollY || window.pageYOffset || 0) + 12);
    secretReady = true;
    secretBtn.hidden = false;
    secretBtn.style.left = (secretDocX - 13) + 'px';
    secretBtn.style.top = (secretDocY - 13) + 'px';
    paint();
  }

  function regenerate() {
    if (!stars.length) return;
    var n = Math.max(1, Math.floor(stars.length * REGEN_FRACTION));
    for (var i = 0; i < n; i++) {
      var j = Math.floor(Math.random() * stars.length);
      stars[j] = makeStar();
    }
  }

  /* ── painting ───────────────────────────────────────────────────
     Flat fill, exactly --page. Anything the canvas does not cover
     falls back to the body colour, so the two must be identical or
     the boundary reads as a hard line. */
  var starGfx: any = null;
  function paintPixi(pg) {
    var stage = pg.stage('starCanvas');
    if (!starGfx || starGfx.destroyed || starGfx.parent !== stage) {
      stage.removeChildren();
      starGfx = new pg.pixi.Graphics();
      stage.addChild(starGfx);
    }
    starGfx.clear();
    starGfx.rect(0, 0, w, h).fill({ color: lit ? '#EFEBE4' : '#08080B', alpha: 1 });

    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var near = !reduce && (s.x - px) * (s.x - px) + (s.y - py) * (s.y - py) < GLOW_R2;
      var a = near ? Math.min(1, s.base + 0.35) : s.alpha;
      starGfx.rect(s.x, s.y, PIXEL, PIXEL).fill({ color: s.color, alpha: a });
      if (near) {
        var ga = 0.45 * Math.min(1, s.base + 0.35);
        starGfx.rect(s.x - PIXEL, s.y, PIXEL * 3, PIXEL)
          .rect(s.x, s.y - PIXEL, PIXEL, PIXEL * 3)
          .fill({ color: s.color, alpha: ga });
      }
    }

    if (secretReady) {
      var sa = reduce || Math.floor(performance.now() / 2000) % 2 === 0 ? 1 : 0.35;
      starGfx.rect(
        secretDocX - (window.scrollX || window.pageXOffset || 0),
        secretDocY - (window.scrollY || window.pageYOffset || 0),
        PIXEL, PIXEL
      ).fill({ color: lit ? '#9A7424' : '#FFF2CF', alpha: sa });
    }

    pg.render('starCanvas');
    NEU.stars.version++;
  }

  /* Canvas2D fallback: the same field, drawn with the context this
     module already holds. Without it the sky is blank whenever Pixi
     init is slow (reduced motion polls only 20 frames for it, then
     never paints again), fails (no WebGL), or simply has not arrived
     yet at first paint — resize() above already called paint(). */
  function paint2d() {
    ctx.fillStyle = lit ? '#EFEBE4' : '#08080B';
    ctx.globalAlpha = 1;
    ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var near = !reduce && (s.x - px) * (s.x - px) + (s.y - py) * (s.y - py) < GLOW_R2;
      ctx.globalAlpha = near ? Math.min(1, s.base + 0.35) : s.alpha;
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x, s.y, PIXEL, PIXEL);
      if (near) {
        ctx.globalAlpha = 0.45 * Math.min(1, s.base + 0.35);
        ctx.fillRect(s.x - PIXEL, s.y, PIXEL * 3, PIXEL);
        ctx.fillRect(s.x, s.y - PIXEL, PIXEL, PIXEL * 3);
      }
    }
    if (secretReady) {
      ctx.globalAlpha = reduce || Math.floor(performance.now() / 2000) % 2 === 0 ? 1 : 0.35;
      ctx.fillStyle = lit ? '#9A7424' : '#FFF2CF';
      ctx.fillRect(
        secretDocX - (window.scrollX || window.pageXOffset || 0),
        secretDocY - (window.scrollY || window.pageYOffset || 0),
        PIXEL, PIXEL
      );
    }
    ctx.globalAlpha = 1;
    NEU.stars.version++;
  }

  function paint() {
    if (NEU.pageGfx) paintPixi(NEU.pageGfx);
    else paint2d();
  }

  /* ── loop ───────────────────────────────────────────────────── */
  var last = 0;
  var visible = !document.hidden;
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; dbgLog('landing', visible ? 'stars visible' : 'stars hidden'); });

  function tick(now) {
    requestAnimationFrame(tick);
    /* A full-screen game (engine, minigames) covers the sky: stop
       repainting it. scene.js pauses on the same class. */
    if (!visible || now - last < FRAME_MS || document.body.classList.contains('is-playing') || (NEU.kernel && NEU.kernel.current())) return;
    last = now;

    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      if (!s.twinkle) continue;
      s.timer += 1 / TARGET_FPS;
      if (s.timer >= s.speed) { s.timer = 0; s.dir *= -1; }
      /* two states, no interpolation — the hard step is the point */
      var half = s.timer / s.speed < 0.5;
      s.alpha = (s.dir < 0) === half ? s.base : s.base * 0.3;
    }

    paint();
  }

  /* ── size ───────────────────────────────────────────────────────
     Viewport only. No document measuring, so nothing here can feed
     back into layout. */
  function resize() {
    var nw = innerWidth, nh = innerHeight;
    if (nw === w && nh === h) return;
    w = canvas.width  = nw;
    h = canvas.height = nh;
    rebuild();
    layoutSecret();
    paint();
  }
  addEventListener('resize', resize, { passive: true });
  addEventListener('scroll', function () { layoutSecret(); }, { passive: true });
  resize();
  dbgLog('landing', 'stars mount ' + w + 'x' + h);

  if (reduce) {
    /* A still night sky: the field is there, nothing blinks.
       resize() has already painted it, so there is nothing to do. */
  } else {
    requestAnimationFrame(tick);
    setInterval(regenerate, REGEN_EVERY);
  }
})();
