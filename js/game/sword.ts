/* sword.ts: how the sword looks and turns, and how it snaps.
   sans.ts owns where it is and what it means: it moves the wrapper, this
   file turns the img inside. There is one angle, `rot`, and every state
   carries on from it, so the sword never jumps from one pose to another. */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  var el   = document.getElementById('sword');
  var art  = document.getElementById('swordArt');
  var half = document.getElementById('swordBlade');   // the half that flies off
  var key  = document.getElementById('swordKey');     // the half you keep

  if (!el || !art) {
    NEU.sword = { ok: false, setScreenPos: function () {}, setPose: function () {},
                  swing: function (a, b) { setTimeout(a || function () {}, 200);
                                           setTimeout(b || function () {}, 400); },
                  breakApart: function (cb) { setTimeout(cb, 400); },
                  setBoost: function () {}, materialise: function () {}, bury: function () {},
                  setAim: function () {}, setTrail: function () {},
                  setHilt: function () {}, show: function () {}, hide: function () {} };
    return;
  }

  var reduced = NEU.motion ? NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (NEU.motion) NEU.motion.on(function (r) { reduced = r; });

  /* The trail: six copies of the sprite, each a few frames behind. Created lazily on
     first show() so cold landing never fetches sword.svg twice or adds hidden DOM nodes. */
  var GH = 6, LAG = 2, HIST = GH * LAG + 2;
  var hist = [], ghosts = [];
  function ensureGhosts() {
    if (reduced || ghosts.length) return;
    var src = art.getAttribute('src');
    for (var g = 0; g < GH; g++) {
      var c = document.createElement('img');
      c.src = src;
      c.className = 'sword__ghost';
      c.alt = ''; c.setAttribute('aria-hidden', 'true'); c.draggable = false;
      el.insertBefore(c, art);
      ghosts.push(c);
    }
  }

  /* resting angle (deg) and idle bob (px) */
  var POSE = {
    hidden: { rot:   0, bob: 0 },
    spawn:  { rot: -22, bob: 0 },
    stuck:  { rot:  14, bob: 5 },
    held:   { rot: -24, bob: 1 },
    fly:    { rot:  14, bob: 0 },
    stab:   { rot: -45, bob: 0 },             // at the cube's corner, from outside it
    moon:   { rot: 116, bob: 0 }              // from the left, point first (stars.ts: into)
  };
  var FLY_MS = 560;                           // sans.ts flies it for as long

  var pose = POSE.hidden, rot = 0, turn = 0, bob = 0, boost = 1;
  var t0 = performance.now(), last = t0;
  var flyT = 0, flyA = 0, flyB = 0;           // the throw: start time, angle from, angle to
  var sx = 0, lx = null, vx = 0;              // screen x and its smoothed speed, for the lean
  var sw = 0, swA = 0, onImpact = null, onDone = null, struck = false, whooshed = false;
  var spawnT = 0, twist = 0, aim = 0, forceTrail = 0;

  function lerp(a, b, k) { return a + (b - a) * k; }
  function out3(k) { return 1 - Math.pow(1 - k, 3); }

  /* Grows out of nothing in 260 ms, a little past full size and back. */
  function spawnScale(now) {
    if (!spawnT) return 1;
    var k = (now - spawnT) / 260;
    if (k >= 1) { spawnT = 0; put(art, 'opacity', '__op', '1'); return 1; }      // a slow load can skip the whole fade
    var e = out3(k);
    return 0.35 + e * 0.75 - Math.max(0, e - 0.82) * 0.55;
  }

  /* ── the swing ───────────────────────────────────────────────────
     Slow draw back, a beat, a fast blow to the right, recoil, back to
     guard. The callback fires on the blow, not at the end. */
  var P_WIND = 420, P_HOLD = 520, P_HIT = 660, P_OVER = 700, P_SET = 780, P_END = 1250;
  var A_BACK = -84, A_HIT = 112, A_OVER = 124, A_SETTLE = 102;

  function swingAt(ms) {
    var k;
    if (ms < P_WIND) { k = out3(ms / P_WIND); return { r: lerp(swA, A_BACK, k), y: -7 * k, s: lerp(1, 1.06, k), trail: 0 }; }
    if (ms < P_HOLD) return { r: A_BACK, y: -7, s: 1.06, trail: 0 };
    if (ms < P_HIT)  { k = Math.pow((ms - P_HOLD) / (P_HIT - P_HOLD), 2); return { r: lerp(A_BACK, A_HIT, k), y: lerp(-7, 16, k), s: lerp(1.06, 1, k), trail: 1 }; }
    if (ms < P_OVER) { k = (ms - P_HIT) / (P_OVER - P_HIT); return { r: lerp(A_HIT, A_OVER, k), y: 16, s: lerp(1, 0.94, k), trail: 1 }; }
    if (ms < P_SET)  { k = out3((ms - P_OVER) / (P_SET - P_OVER)); return { r: lerp(A_OVER, A_SETTLE, k), y: 16, s: lerp(0.94, 1, k), trail: 0.5 }; }
    k = out3(Math.min(1, (ms - P_SET) / (P_END - P_SET)));
    return { r: lerp(A_SETTLE, POSE.held.rot, k), y: lerp(16, 0, k), s: 1, trail: 0 };
  }

  /* Every page hit lands through juice, which owns the motion settings. */
  function connect() {
    if (!NEU.juice) return;
    NEU.juice.hit('tick');
    if (NEU.juice.popEl) NEU.juice.popEl(el);
  }

  /* Write a style only when it changed. Whoever writes it elsewhere must
     clear the memo (__op / __tf). */
  function put(n, prop, memo, v) { if (n[memo] !== v) { n[memo] = v; n.style[prop] = v; } }

  /* The angle outside a swing: a throw turns once on its way, everything
     else hangs on a loose spring that leans against a sideways pull. */
  function swayStep(now, dt) {
    if (lx === null) lx = sx;
    vx += ((sx - lx) / Math.max(dt, 0.001) - vx) * (1 - Math.exp(-dt * 18)); lx = sx;
    if (flyT) {
      var k = Math.min(1, (now - flyT) / FLY_MS), e = 0.5 - Math.cos(k * Math.PI) / 2, was = rot;
      rot = lerp(flyA, flyB, e);
      turn = dt ? (rot - was) / dt : 0;
      if (k >= 1) { flyT = 0; turn = 0; rot = pose.rot; }
      return;
    }
    var goal = pose.rot + aim + (pose === POSE.held && !reduced ? Math.max(-30, Math.min(30, -vx * 0.022)) : 0);
    if (pose === POSE.stab) { rot += (goal - rot) * (1 - Math.exp(-dt * 26)); turn = 0; return; }
    turn += ((goal - rot) * 190 - turn * (reduced ? 28 : 13)) * dt;
    rot += turn * dt;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (el.hidden) return;
    var dt = Math.max(0, Math.min(0.033, (now - last) / 1000)); last = now;
    var y, s = 1, trail = 0;

    if (sw && NEU.juice && NEU.juice.frozen()) sw += dt * 1000;   // hitstop holds the blade on the blow

    if (sw) {
      var ms = now - sw, v = swingAt(ms);
      rot = v.r; turn = 0; y = v.y; s = v.s; trail = v.trail;
      if (!whooshed && ms >= P_HOLD) { whooshed = true; if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh(); }
      if (!struck  && ms >= P_HIT)   { struck = true; var f = onImpact; onImpact = null; f && f(); connect(); }
      if (ms >= P_END) { sw = 0; var d = onDone; onDone = null; d && d(); }
    } else {
      swayStep(now, dt);
      bob += (pose.bob - bob) * (1 - Math.exp(-dt * 6));
      y = reduced ? 0 : Math.sin((now - t0) / 1000 * 1.7) * bob;
      trail = forceTrail;
    }

    var ss = spawnScale(now);
    if (spawnT) put(art, 'opacity', '__op', Math.min(1, (now - spawnT) / 120).toFixed(2));
    put(art, 'transform', '__tf', 'translateY(' + y.toFixed(2) + 'px) rotate(' + (rot + twist).toFixed(2) +
        'deg) scale(' + (s * ss * boost).toFixed(3) + ')');

    hist.unshift({ r: rot, y: y }); hist.length = Math.min(hist.length, HIST);
    for (var i = 0; i < ghosts.length; i++) {
      var h = hist[Math.min(hist.length - 1, (i + 1) * LAG)], o = trail * (1 - (i + 1) / (GH + 1)) * 0.55;
      put(ghosts[i], 'opacity', '__op', o.toFixed(3));
      if (o) put(ghosts[i], 'transform', '__tf', 'translateY(' + h.y.toFixed(2) + 'px) rotate(' + h.r.toFixed(2) + 'deg)');
    }
  }
  requestAnimationFrame(frame);

  NEU.sword = {
    ok: true,
    setScreenPos: function (x, y) {
      sx = x;
      el.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0) translate(-50%,-50%)';
    },
    /* the point is `deep` px inside something, so that much is not drawn;
       deg: how far a hand is bending it in there */
    bury: function (deep, deg) {
      twist = deg || 0;
      put(art, 'clipPath', '__cp', deep > 0 ? 'inset(' + (100 * deep / (el.offsetHeight || 104)).toFixed(1) + '% -50% -50% -50%)' : '');
    },
    /* extra scale, for showing it large before the throw */
    setBoost: function (s) { boost = s; },
    setAim: function (deg) { aim = deg || 0; },
    setTrail: function (k) { forceTrail = k || 0; },
    setPose: function (name, to) {            // to: the pose a throw ends in; for a sword in the moon, how hard it rings
      pose = POSE[name] || POSE.hidden;
      rot = ((rot + 180) % 360 + 360) % 360 - 180;       // same picture, shortest way to the next pose
      flyT = 0; if (name === 'moon' && to) turn = to;
      if (name === 'fly' && !reduced) {
        flyT = performance.now(); flyA = rot;
        pose = POSE[to] || POSE.stuck;
        flyB = pose.rot + (pose.rot - rot < 180 ? 360 : 0);
      }
    },
    /* For the TV and Act IV the sword is broken (hilt + snapped stub). */
    setHilt: function (on, wet) {             // wet: the cube's chrome is still on the stub
      var src = on ? (wet ? 'img/sword-key-wet.svg' : 'img/sword-key.svg') : wet ? 'img/sword-wet.svg' : 'img/sword.svg';
      art.setAttribute('src', src);
      for (var i = 0; i < ghosts.length; i++) ghosts[i].setAttribute('src', src);
    },
    /* impact fires on the blow, doneCb after the follow-through */
    swing: function (impact, doneCb) {
      if (reduced) {
        setTimeout(function () { impact && impact(); connect(); }, 100);
        setTimeout(doneCb, 240); return;
      }
      sw = performance.now(); swA = rot; flyT = 0; struck = false; whooshed = false;
      onImpact = impact; onDone = doneCb;
    },
    /* The snap. Both halves are in the markup already, so nothing decodes
       at that moment; they start from the angle the blade struck at. */
    breakApart: function (cb) {
      sw = 0;
      art.style.opacity = '0'; art.__op = undefined;
      for (var i = 0; i < ghosts.length; i++) put(ghosts[i], 'opacity', '__op', '0');
      if (half && key) {
        el.style.setProperty('--a', rot.toFixed(1) + 'deg');
        half.hidden = false; key.hidden = false;
        void half.offsetWidth;
        half.classList.add('is-go'); key.classList.add('is-go');
      }
      setTimeout(function () {
        if (half && key) {
          half.hidden = true; key.hidden = true;
          half.classList.remove('is-go'); key.classList.remove('is-go');
        }
        art.style.opacity = ''; art.__op = undefined;
        cb && cb();
      }, reduced ? 300 : 1500);
    },
    show: function () { ensureGhosts(); el.hidden = false; },
    materialise: function () {
      art.style.opacity = reduced ? '1' : '0'; art.__op = undefined;
      if (!reduced) spawnT = performance.now();
    },
    hide: function () { el.hidden = true; }
  };
})();
