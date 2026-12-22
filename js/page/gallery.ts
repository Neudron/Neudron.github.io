/* ═══════════════════════════════════════════════════════════════════
   neu — holo photo gallery.

   A three-card carousel: one main card, one on each side, the rest
   parked out of sight. Clicking a side card brings it to the front;
   only the OPEN button on the front card opens the zoom. Only the
   main card reacts to the pointer — it tilts and a foil sheen follows
   the cursor. The look is driven by CSS
   custom properties written here and read by css/style.css (.holo);
   nothing in this file draws anything.

   Cost model: no loop. A pointermove only schedules ONE rAF that writes
   the vars; leaving the card cancels it. Idle = zero work, and
   will-change is on only while the pointer is over the card.
   Pointer events, so mouse, pen and touch share one path.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var gal = document.getElementById('gal');
  if (!gal) return;

  var NEU = window.NEU = window.NEU || {};
  var slides = [].slice.call(gal.querySelectorAll('.gal__slide'));
  var n = slides.length;
  var active = 0;
  var prevActive = 0;

  function calm() {
    return NEU.motion ? NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function dbgLog(kind, msg) {
    try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(kind, msg); } catch (e) {}
  }












  /* ── controls ───────────────────────────────────────────────────── */
  function btn(cls, label, html?) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    if (html) b.innerHTML = html;
    return b;
  }
  var prev = btn('gal__arrow gal__arrow--prev', 'Previous photo', '<svg viewBox="0 0 5 7" aria-hidden="true"><path d="M3 0h1v1h-1v1h-1v1h-1v1h1v1h1v1h1v1h-1v-1h-1v-1h-1v-1h-1v-1h1v-1h1v-1h1z"/></svg>');
  var next = btn('gal__arrow gal__arrow--next', 'Next photo', '<svg viewBox="0 0 5 7" aria-hidden="true"><path d="M1 0h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z"/></svg>');
  var dotBox = document.createElement('div');
  dotBox.className = 'gal__dots';
  var dots = slides.map(function (_, i) {
    var d = btn('gal__dot', 'Go to photo ' + (i + 1) + ' of ' + n);
    d.addEventListener('click', function () { go(i); });
    dotBox.appendChild(d);
    return d;
  });
  var live = document.createElement('p');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  gal.append(prev, next, dotBox, live);

  /* zoom: a native modal dialog (focus trap, Esc and focus return come free) */
  var zoom = document.createElement('dialog');
  zoom.className = 'gal__zoom';
  zoom.setAttribute('aria-label', 'Zoomed photo');
  var zimg = document.createElement('img');
  zoom.appendChild(zimg);
  document.body.appendChild(zoom);
  zoom.addEventListener('click', function () { zoom.close(); });
  zoom.addEventListener('close', function () { dbgLog('gallery', 'close photo ' + (active + 1) + '/' + n); });
  function openZoom() {
    dbgLog('gallery', 'open photo ' + (active + 1) + '/' + n);
    var img = slides[active].querySelector('img');
    zimg.src = img.currentSrc || img.src; zimg.alt = img.alt;
    if (zoom.showModal) zoom.showModal(); else zoom.setAttribute('open', '');
  }

  /* ── state ──────────────────────────────────────────────────────── */
  /* Signed distance from the active card, wrapped into -3…3 for n=7. */
  function dist(i) {
    var d = (((i - active) % n) + n) % n;
    return d > n / 2 ? d - n : d;
  }

  function rest(holo) {
    holo.classList.remove('is-hot');
    holo.style.cssText = '';
  }

  function go(i, quiet?) {
    /* keep keyboard focus on the front card's OPEN button when arrowing
       away from it: it becomes display:none, which would drop focus to <body> */
    var hadOpen = document.activeElement && document.activeElement.classList &&
      document.activeElement.classList.contains('gal__open');
    active = ((i % n) + n) % n;
    if (active !== prevActive) { dbgLog('gallery', 'photo ' + (active + 1) + '/' + n + ' index=' + active); prevActive = active; }
    slides.forEach(function (s, k) {
      var d = dist(k);
      var far = d < -1 || d > 1;
      s.dataset.pos = far ? (d < 0 ? 'l' : 'r') : String(d);
      s.setAttribute('aria-hidden', far ? 'true' : 'false');
      s.toggleAttribute('inert', far);
      rest(s.firstElementChild);
    });
    dots.forEach(function (d, k) {
      if (k === active) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
    });
    if (!quiet) live.textContent = 'Photo ' + (active + 1) + ' of ' + n + ': ' + slides[active].querySelector('img').alt;
    if (hadOpen) { var ob = slides[active].querySelector('.gal__open'); if (ob) ob.focus(); }
  }

  prev.addEventListener('click', function () { go(active - 1); });
  next.addEventListener('click', function () { go(active + 1); });
  slides.forEach(function (s, i) {
    var open = btn('gal__open', 'Open photo zoomed', 'OPEN');
    open.addEventListener('click', function (e) {
      e.stopPropagation();
      go(i);
      openZoom();
    });
    s.appendChild(open);
    s.addEventListener('click', function () {
      var p = s.dataset.pos;
      if (p === '-1' || p === '1') go(active + Number(p));
      /* pos '0': already on the front plane — a card click never opens
         the zoom; the OPEN button on the front card does that. */
    });
  });
  gal.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft') go(active - 1);
    else if (e.key === 'ArrowRight') go(active + 1);
    else if (e.key === 'Enter' && e.target === gal) openZoom();
    else return;
    e.preventDefault();
  });

  /* Focus recovery: the walk above only fires from inside the gallery,
     so one stray blur stranded the carousel on body. When the gallery
     is on screen, the first arrow pulls focus back in and steps the
     photo it asked for instead of scrolling past silently. */
  addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (document.body.classList.contains('is-playing') || NEU.activeMinigame) return;
    if (gal.contains(document.activeElement)) return;
    var r = gal.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    e.preventDefault();
    gal.focus();
    go(active + (e.key === 'ArrowRight' ? 1 : -1));
  });

  /* ── holo tilt ──────────────────────────────────────────────────── */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  slides.forEach(function (s) {
    var holo = s.firstElementChild;
    var raf = 0, px = 0, py = 0;

    function apply() {
      raf = 0;
      var r = s.getBoundingClientRect();           /* the slide never tilts, so its box is stable */
      var x = clamp((px - r.left) / r.width, 0, 1) * 100;
      var y = clamp((py - r.top) / r.height, 0, 1) * 100;
      var cx = x - 50, cy = y - 50;
      var st = holo.style;
      st.setProperty('--pointer-x', x.toFixed(1) + '%');
      st.setProperty('--pointer-y', y.toFixed(1) + '%');
      st.setProperty('--pointer-from-center', clamp(Math.hypot(cx, cy) / 50, 0, 1).toFixed(3));
      st.setProperty('--pointer-from-left', (x / 100).toFixed(3));
      st.setProperty('--pointer-from-top', (y / 100).toFixed(3));
      st.setProperty('--rotate-x', (-cy * 0.28).toFixed(2) + 'deg');
      st.setProperty('--rotate-y', (cx * 0.28).toFixed(2) + 'deg');
      st.setProperty('--background-x', (30 + x * 0.4).toFixed(1) + '%');
      st.setProperty('--background-y', (30 + y * 0.4).toFixed(1) + '%');
      st.setProperty('--card-opacity', '1');
    }

    s.addEventListener('pointermove', function (e) {
      if (s.dataset.pos !== '0' || calm()) return;
      px = e.clientX; py = e.clientY;
      holo.classList.add('is-hot');
      if (!raf) raf = requestAnimationFrame(apply);
    });
    function leave() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      rest(holo);                                  /* CSS eases the card back to rest */
    }
    s.addEventListener('pointerleave', leave);
    s.addEventListener('pointercancel', leave);
  });

  go(0, true);
})();
