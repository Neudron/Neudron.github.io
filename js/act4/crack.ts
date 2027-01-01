/* crack.js — the last thing on the page.
   ───────────────────────────────────────────────────────────────────
   The bottom-right corner of the glass cube. Nothing is there until he
   sits down. Then the corner splits, and what shows in the split is
   liquid chrome, the same slow rivers the alpha warning floats on.

   THE THREE-CLICK RULE IS THE WHOLE DESIGN:
     Each click is a stab with the sword (sans.ts), at the corner only.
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

  var armed = false, clicks = 0, opened = false, transitioning = false, actx = null;
  var hintEl = null;
  var PORTAL_LINE = 'it is not a crack. it is a way in, and it is open now.';

  var NOISE = [
    'it bleeds. it is not blood. it noticed you.',
    'it is all over the glass now, and it is reaching for the sword.',
    ''
  ];

  /* The look lives on the cube: scene.ts draws the fracture and its liquid
     chrome, reads armed / clicks / opened from NEU.crack, and gives back
     NEU.cubeCrack { pos, kick, act }. This button rides along under the
     crack for screen readers and keyboards; with no WebGL cube it is the
     crack itself, drawn in CSS at the corner of the window. */
  function cube() { var q = NEU.cubeCrack; return q && q.pos() ? q : null; }

  /* One line under the cube, never the text box: that would hide the corner.
     The cue stays until the corner is open; anything else said there gives
     way to it again after a moment. */
  var sayT = 0, duelCue = '', waits = 0;
  function line(text, role?) {
    hideHint();
    hintEl = document.createElement('div');
    hintEl.className = 'crack-hint';
    if (role) hintEl.setAttribute('role', role);
    hintEl.textContent = text;
    document.body.appendChild(hintEl);
  }
  function showHint() {
    if (opened) return;
    if (duelCue) { line(duelCue); return; }
    if (!NEU.cubeCrack) {                        /* no cube, or not built yet: ask again */
      if (document.body.classList.contains('is-ready')) line('the corner of the window is split.');
      if (waits++ < 12) window.setTimeout(function () { if (!sayT) showHint(); }, 800);
      return;
    }
    line(clicks ? 'the corner is still bleeding. your broken sword is down by the television.' : 'the corner of the cube is bleeding. your broken sword is down by the television.');
  }
  function cue(text) {
    duelCue = text || '';
    if (!opened) {
      if (sayT) { window.clearTimeout(sayT); sayT = 0; }
      showHint();
    }
  }
  function say(text) {
    line(text, 'status');
    window.clearTimeout(sayT);
    sayT = window.setTimeout(function () { sayT = 0; hideHint(); showHint(); }, 4200);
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

  /* bare: no falling wipe of its own, the tear is the way in */
  function enterDungeon(bare?) {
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
    if (NEU.dungeon && NEU.dungeon.enter) NEU.dungeon.enter(bare ? { id: 'd0' } : 'd0');
    else if (NEU.plat && NEU.plat.open) NEU.plat.open('d0');
  }

  /* ── THE WAY IN ──────────────────────────────────────────────────
     With the cube on screen: crack-cine.js (it melts, becomes the Knight and
     tears the screen). Without it, or with calm motion: a plain black cover.
     The box blocks clicks and sits over the page, under the dungeon (.plat). */
  function transitionToDungeon() {
    var box = document.createElement('div'), q = cube();
    transitioning = true;
    box.className = 'crack-rift';
    box.setAttribute('aria-hidden', 'true');
    document.body.appendChild(box);
    function drop() { transitioning = false; if (box.parentNode) box.parentNode.removeChild(box); }
    if (q && NEU.crackCine && !reducedMotion()) {
      if (NEU.hush) NEU.hush();
      NEU.crackCine.play(q, function () { box.style.background = '#08080B'; box.style.zIndex = '75'; enterDungeon(true); }, drop);
      return;
    }
    box.style.background = '#08080B';
    box.style.opacity = '0';
    box.style.transition = 'opacity .25s ease';
    window.setTimeout(function () { box.style.opacity = '1'; }, 20);
    window.setTimeout(function () { transitioning = false; enterDungeon(); box.style.opacity = '0'; }, 900);
    window.setTimeout(drop, 1300);
  }

  function arm() {
    if (armed) return;
    armed = true;
    el.hidden = false;
    if (!el.getAttribute('data-n')) el.setAttribute('data-n', '0');
    requestAnimationFrame(function () { el.classList.add('is-in'); });
    if (NEU.save) NEU.save.flag('crack_armed', 1);
    if (NEU.prewarm) NEU.prewarm();              /* the dungeon is built in the middle of the show */
    if (NEU.crackCine && NEU.crackCine.warm) NEU.crackCine.warm();
    showHint();
  }

  /* Chips of glass off the corner; the cube itself takes the knock. */
  function feedback(n) {
    var i, c, ang, d, q = cube();
    if (q) q.kick(n);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit(n === 1 ? 'medium' : n === 2 ? 'large' : 'huge');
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
      g.gain.setValueAtTime((0.07 + clicks * 0.03) * ((NEU.settings && NEU.settings.gain) ? NEU.settings.gain('sfx') : 1), t);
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
    /* a line over the cube, not the text box: that would hide what the knock did */
    if (cube()) { if (NOISE[clicks - 1]) say(NOISE[clicks - 1]); }
    else if (NEU.talk) NEU.talk([NOISE[clicks - 1] || PORTAL_LINE], 'narr');

    if (clicks >= 3) {
      opened = true; duelCue = '';
      if (NEU.crackDuel) NEU.crackDuel.sleep();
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
    if (NEU.save) NEU.save.flag('crack_clicks', 0);
  }

  el.addEventListener('click', function (e) {
    e.stopPropagation();
    if (cube() && !opened) { say('not with your hands. your broken sword is down by the television.'); return; }
    hit();
  });

  /* Restore across a reload — a crack that forgets you have hit it
     twice is a crack you have to hit five times. */
  if (NEU.save && NEU.save.flagged('crack_armed')) {
    clicks = (NEU.save.flag('crack_clicks') || 0);
    opened = clicks >= 3 || !!NEU.save.flagged('crack_portal');      /* before arm(): it picks the hint */
    arm();
    el.setAttribute('data-n', String(Math.min(clicks, 3)));
    if (opened) {
      clicks = Math.max(3, clicks);
      el.classList.add('is-portal');
      el.setAttribute('data-n', String(clicks));
      if (!NEU.save.flagged('crack_portal')) NEU.save.flag('crack_portal', 1);
    }
  }

  NEU.crack = { arm: arm, hit: hit, reset: reset, say: say, cue: cue,
                get armed() { return armed; },
                get clicks() { return clicks; },
                get opened() { return opened; } };
})();
