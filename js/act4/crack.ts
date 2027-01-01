/* crack.js — the last thing on the page.
   ───────────────────────────────────────────────────────────────────
   The bottom-right corner of the glass cube. Nothing is there until he
   sits down. Then the corner splits, and what shows in the split is
   liquid chrome, the same slow rivers the alpha warning floats on.

   THE THREE-CLICK RULE IS THE WHOLE DESIGN:
     1st — a sound, and nothing else. You are not sure you did that.
     2nd — a worse sound, and it visibly widens. Now you are sure.
     3rd — it opens.

   One click would be a button. A dozen would be a chore. Three is the
   number where a person goes "...did that do something?" and clicks
   again, which is the exact feeling this is for.

   IT IS DISCOVERABLE BECAUSE THE MERCHANT TAUGHT YOU. One lit name in
   a list of junk, hours ago, established that this game points at
   things by making them glow. The chrome moves and shines once armed.  */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  var el = document.getElementById('crack');
  if (!el) { NEU.crack = { arm: function () {} }; return; }

  var armed = false, clicks = 0, opened = false, transitioning = false, timer = null, actx = null;
  var hintEl = null;
  var PORTAL_LINE = 'it is not a crack. it is a way in, and it is open now.';

  var NOISE = [
    'something inside the cube makes a noise. it is not a good noise.',
    'the crack widens. whatever is behind it has stopped pretending.',
    ''
  ];

  /* The look lives on the cube: scene.ts draws the fracture and its liquid
     chrome, reads armed / clicks / opened from NEU.crack, and gives back
     NEU.cubeCrack { pos, kick, flood }. This button rides along under the
     crack for screen readers and keyboards; with no WebGL cube it is the
     crack itself, drawn in CSS at the corner of the window. */
  function cube() { var q = NEU.cubeCrack; return q && q.pos() ? q : null; }

  function showHint() {
    if (hintEl) return;
    if (NEU.quest && NEU.quest.has('a4_crack')) return;
    hintEl = document.createElement('div');
    hintEl.className = 'crack-hint';
    hintEl.textContent = 'the corner of the cube cracked';
    document.body.appendChild(hintEl);
  }

  function hideHint() {
    if (!hintEl) return;
    if (hintEl.parentNode) hintEl.parentNode.removeChild(hintEl);
    hintEl = null;
  }

  function reducedMotion() {
    try {
      if (NEU.motion && NEU.motion.reduced) return NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function enterDungeon() {
    var panel = document.getElementById('panel');
    if (panel) {
      panel.hidden = true;
      if (panel.classList) {
        panel.classList.remove('is-open');
        panel.classList.remove('is-on');
      }
      panel.style.transform = '';
      panel.style.opacity = '';
    }
    if (NEU.dungeon && NEU.dungeon.enter) NEU.dungeon.enter('d0');
    else if (NEU.plat && NEU.plat.open) NEU.plat.open('d0');
  }

  /* ── THE RIFT ────────────────────────────────────────────────────
     The chrome runs out of the crack and floods the window: scene.ts draws
     it, lifted over the page by is-flood. The box (z 82) blocks clicks; at
     the hand-off it turns opaque and drops to 75, over the page and under
     the dungeon (.plat, 76), so the home page cannot ghost through the sky. */
  var GROW = 1000, FADE = 520;
  function rift(done) {
    var box = document.createElement('div'), q = cube(), t0, entered = false;
    box.className = 'crack-rift';
    box.setAttribute('aria-hidden', 'true');
    document.body.appendChild(box);
    function finish() {
      if (q) { q.flood(0); document.body.classList.remove('is-flood'); }
    }
    function enter() {
      if (entered) return;
      entered = true; box.style.background = '#08080B'; box.style.zIndex = '75';
      done(function () { if (box.parentNode) box.parentNode.removeChild(box); });
    }
    if (reducedMotion()) {
      q = null;
      box.style.background = '#08080B';
      box.style.opacity = '0';
      box.style.transition = 'opacity .25s ease';
      window.setTimeout(function () { box.style.opacity = '1'; }, 20);
      window.setTimeout(function () { enter(); }, 320);
      return;
    }
    if (!q) { box.style.background = '#08080B'; window.setTimeout(function () { enter(); finish(); }, 400); return; }
    document.body.classList.add('is-flood');
    t0 = performance.now();
    function frame(now) {
      var t = Math.max(0, now - t0);
      q.flood(Math.max(0.001, Math.min(1, t / GROW)));
      if (t >= GROW) enter();
      if (t >= GROW + FADE) { finish(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ── SKY ARRIVAL (W10) ────────────────────────────────────────────
     After the rift the hero is spat out of a crack in the sky, tumbles
     down and lands on the surface grass — then the dungeon opens under
     it. The look is all CSS (stars, ridge, crack, tumble keyframes);
     JS only scaffolds the overlay and stamps the hero sprite once. */
  var SKY_CAP = 'you fall out of a sky crack.', SKY_DONE = 2650, SKY_LAND = 1900;
  function skyCine(done) {
    var tb = document.getElementById('tbox');
    if (tb) tb.classList.remove('tbox--top');   /* the sky needs the top of the window */
    var rm = reducedMotion(), box = document.createElement('div'), cap = document.createElement('div'), cv, c, at;
    box.className = 'crack-sky' + (rm ? ' is-rm' : '');
    /* the horizon and the landing are the d0 spawn's screen point at this window size (PLAN 9.1) */
    at = NEU.plat && NEU.plat.spawnScreen ? NEU.plat.spawnScreen('d0') : null;
    if (at) { box.style.setProperty('--fx', at.x + 'px'); box.style.setProperty('--fy', at.y + 'px'); }
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<i class="crack-sky__stars"></i><i class="crack-sky__ridge"></i><i class="crack-sky__ground"></i>' +
      '<svg class="crack-sky__crack" viewBox="0 0 100 60" aria-hidden="true">' +
      '<path class="glow" d="M50 4 44 15 52 24 45 37 51 60"/>' +
      '<path class="core" d="M50 4 44 15 52 24 45 37 51 60"/>' +
      '<path class="rim" d="M50 4 44 15 52 24 45 37 51 60"/></svg>' +
      '<canvas class="crack-sky__hero" width="40" height="60"></canvas>';
    cap.className = 'crack-sky__cap'; cap.textContent = SKY_CAP;
    box.appendChild(cap); document.body.appendChild(box);
    function finish() { if (box.parentNode) box.parentNode.removeChild(box); }
    if (rm) {
      window.setTimeout(function () { cap.className = 'crack-sky__cap is-on'; }, 60);
      window.setTimeout(function () { done(); }, 620);
      window.setTimeout(finish, 950);
      return;
    }
    cv = box.querySelector('.crack-sky__hero');
    try { c = cv.getContext('2d'); } catch (e) { c = null; }
    if (c && NEU.engineLook && NEU.engineLook.drawPlayer)
      NEU.engineLook.drawPlayer(c, 20, 56, 'right', 0, false, 2, 0, { settle: true });
    window.setTimeout(function () { cv.classList.add('is-landed'); }, SKY_LAND);
    window.setTimeout(function () { cap.className = 'crack-sky__cap is-on'; }, SKY_LAND + 120);
    window.setTimeout(done, SKY_DONE);
    window.setTimeout(finish, SKY_DONE + 400);
  }

  function transitionToDungeon() {
    transitioning = true;
    /* allow the portal to pop for a beat before it swallows everything */
    timer = window.setTimeout(function () {
      timer = null;
      rift(function (drop) {
        skyCine(function () {
          transitioning = false;
          enterDungeon();
          window.setTimeout(drop, 400);   /* the sky's own fade */
        });
      });
    }, reducedMotion() ? 0 : 380);
  }

  function arm() {
    if (armed) return;
    armed = true;
    el.hidden = false;
    if (!el.getAttribute('data-n')) el.setAttribute('data-n', '0');
    requestAnimationFrame(function () { el.classList.add('is-in'); });
    if (NEU.save) NEU.save.flag('crack_armed', 1);
    showHint();
  }

  /* Chips of glass off the corner; the cube itself takes the knock. */
  function feedback(n) {
    var i, c, ang, d, q = cube();
    if (q) q.kick(n);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit(n === 1 ? 'small' : n === 2 ? 'medium' : 'huge');
    if (!el.animate || reducedMotion()) return;
    for (i = 0; i < 4 + n * 4; i++) {
      c = document.createElement('i'); c.className = 'crack__chip'; el.appendChild(c);
      ang = Math.random() * 6.283; d = 30 + Math.random() * (30 + n * 30);
      c.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + Math.round(Math.cos(ang) * d) + 'px,' + Math.round(Math.sin(ang) * d - 20) + 'px) rotate(120deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(' + Math.round(Math.cos(ang) * d * 1.3) + 'px,' + Math.round(Math.sin(ang) * d + 90) + 'px) rotate(300deg)', opacity: 0 }
      ], { duration: 620 + Math.random() * 320, easing: 'linear' }).onfinish = drop(c);
    }
  }
  function drop(c) { return function () { if (c.parentNode) c.parentNode.removeChild(c); }; }

  function hit() {
    if (!armed) return;
    /* The portal stays open across visits and reloads. */
    if (opened) {
      if (!transitioning) enterDungeon();
      return;
    }
    clicks++;
    if (NEU.save) NEU.save.flag('crack_clicks', clicks);
    /* P1-19: the creak gets a word when captions are on (pitch already drops). */
    if (NEU.sfx && NEU.sfx.caption) NEU.sfx.caption(clicks === 1 ? '[crack creaks]' : clicks === 2 ? '[crack widens]' : '[crack opens]');

    /* Each knock is lower and longer than the last. Pitch dropping is
       what makes three identical clicks read as something getting
       closer rather than a button being pressed three times. */
    if (!(NEU.settings && ((NEU.settings.gain && NEU.settings.gain('sfx') <= 0) || NEU.settings.muted))) try {      /* the SFX channel */
      if (!actx) actx = new (window.AudioContext || (window as any).webkitAudioContext)();
      var a = actx;
      if (a.state === 'suspended') a.resume();   /* Safari keeps a fresh context suspended until resume() */
      var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(160 - clicks * 38, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, 60 - clicks * 14), t + 0.35);
      g.gain.setValueAtTime((0.10 + clicks * 0.05) * ((NEU.settings && NEU.settings.gain) ? NEU.settings.gain('sfx') : 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + 0.5);
    } catch (e) {}

    /* Re-trigger without a forced reflow: drop the class now, put it back next frame. */
    if (el.classList.contains('is-hit')) {
      el.classList.remove('is-hit');
      requestAnimationFrame(function () { el.classList.add('is-hit'); });
    } else el.classList.add('is-hit');
    window.setTimeout(function () { el.classList.remove('is-hit'); }, 340);
    el.setAttribute('data-n', String(clicks));

    if (clicks === 1 && NEU.quest) NEU.quest.mark('a4_crack');
    hideHint();
    if (clicks >= 3) {
      if (NEU.talk) NEU.talk([PORTAL_LINE], 'narr');
    } else if (NOISE[clicks - 1] && NEU.talk) {
      NEU.talk([NOISE[clicks - 1]], 'narr');
    }

    /* the box would sit on the corner he is knocking on */
    var box = document.getElementById('tbox');
    if (box && cube()) box.classList.add('tbox--top');

    if (clicks >= 3) {
      opened = true;
      if (NEU.save) NEU.save.flag('crack_portal', 1);
      el.classList.add('is-portal');
      feedback(3);
      transitionToDungeon();
    } else {
      feedback(clicks);
    }
  }

  /* Keep the portal available even when other scenes return control. */
  function reset() {
    if (opened) return;
    if (!armed) return;
    clicks = 0;
    el.setAttribute('data-n', '0');
    if (timer) { window.clearTimeout(timer); timer = null; transitioning = false; }
    if (NEU.save) NEU.save.flag('crack_clicks', 0);
  }

  el.addEventListener('click', function (e) { e.stopPropagation(); hit(); });

  /* Restore across a reload — a crack that forgets you have hit it
     twice is a crack you have to hit five times. */
  if (NEU.save && NEU.save.flagged('crack_armed')) {
    arm();
    clicks = (NEU.save.flag('crack_clicks') || 0);
    el.setAttribute('data-n', String(Math.min(clicks, 3)));
    if (clicks >= 3 || NEU.save.flagged('crack_portal')) {
      clicks = Math.max(3, clicks);
      opened = true;
      el.classList.add('is-portal');
      el.setAttribute('data-n', String(clicks));
      if (!NEU.save.flagged('crack_portal')) NEU.save.flag('crack_portal', 1);
    }
  }

  NEU.crack = { arm: arm, hit: hit, reset: reset,
                get armed() { return armed; },
                get clicks() { return clicks; },
                get opened() { return opened; } };
})();
