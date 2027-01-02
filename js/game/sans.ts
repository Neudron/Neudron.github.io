/* sans.js — the corner encounter.
   ───────────────────────────────────────────────────────────────────
   He stands at the foot of the page. The state machine, in order:

     away   nothing on screen. the default.
     here   sans is in the corner and clickable.
     spawn  he shows you the sword and winds up.
     fly    it is on its way into the moon, which hangs at the same place on
            the screen wherever you are on the page.
     stuck  it is in there (or lying where you put it down).
     pull   you have hold of it and it does not want to come.
     held   you have it, and it follows the cursor.
     swing  let go over sans. totem pops on him, he says his piece, and the
            sword goes back into the moon, a little looser each time.
     stab   Act IV, once the cube's corner has split: the handle you kept,
            and the corner is the only thing it is for.

   Coarse pointers get a different contract — see CARRY below. You
   cannot hold a finger down and scroll with the same finger, so on
   touch it is tap-to-carry rather than press-and-hold.             */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var sans   = document.getElementById('sans');
  var btn    = document.getElementById('sansBtn');
  var pop    = document.getElementById('sansPop');
  var sword  = document.getElementById('sword');
  var tbox   = document.getElementById('tbox');
  var ttxt   = document.getElementById('tboxTxt');
  var tmore  = document.getElementById('tboxMore');
  if (!sans || !btn || !sword || !tbox || !ttxt) return;

  var reduced = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduced = r; });
  /* The device preference is a default, not a lock: motion.js owns the
     answer so the settings panel can turn motion back on for a player
     whose OS asks for calm, and calm back on for one whose OS does not. */
  function calm() { return NEU.motion ? NEU.motion.reduced() : reduced; }
  /* Debugger talk/key logs: counts and ids only, never line text. */
  function dbgTalk(kind, msg) {
    try {
      var d = NEU.debugger;
      if (d && d.log) d.log(kind, msg);
      else if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) NEU.settings.debug.log(kind, msg);
    } catch (e) {}
  }
  var talkSkips = 0, dbgKLast = 'off', dbgSLast = 'away', dbgFxLive = false;
  function dbgFx(live) {
    if (live === dbgFxLive) return;
    dbgFxLive = live;
    dbgTalk('keyfx', live ? 'on' : 'off');
  }
  /* Sound has its own switch (settings.js, M), read at the moment it
     plays. Reduced motion used to silence it too, which left people with
     calm motion on their device and no sound they had never asked to lose. */
  /* Sound channels (settings.js owns the flags): master x (ui|sfx),
     each with its own mute. hush(kind) and destFor route every synth
     through its channel gain, so sliders take effect live. */
  function flagN(k, dflt) {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag(k) : null;
    if (v === undefined || v === null || isNaN(v)) return dflt;
    return Math.max(0, Math.min(100, +v));
  }
  function chanGain(kind) {
    if (NEU.settings && NEU.settings.muted) return 0;
    var m = flagN('opt_master', 100) / 100;
    if (!m) return 0;
    if (kind === 'ui') {
      if (NEU.save && NEU.save.flagged('opt_uiMute')) return 0;
      return m * flagN('opt_ui', 100) / 100;
    }
    if (NEU.save && NEU.save.flagged('opt_sfxMute')) return 0;
    return m * flagN('opt_sfx', 100) / 100;
  }
  function hush(kind) { return chanGain(kind || 'sfx') <= 0; }
  /* Debugger hook: guarded, never a dependency. NEU.debugger is the API
     being built in parallel; settings.debug is the one live today. */
  function dbg(kind, msg, stack?) {
    try {
      var d: any = (NEU.debugger && NEU.debugger.log) ? NEU.debugger : (NEU.settings && NEU.settings.debug);
      if (d && d.log) d.log(kind, msg, stack);
    } catch (e) {}
  }
  /* P1-19 captions funnel: every NEU.sfx voice calls cue() FIRST, before
     its hush() gate, so a muted player still gets the word. cueCaption is
     the one element; caption(text) is the public door (crack, bosses). */
  var cueTimer: any = null;
  var CUES: any = { whoosh: '[whoosh]', snap: '[snap]', locked: '[door locked]', tick: '[tick]',
    rise: '[rising tone]', stinger: '[phase change]', heart: '[heartbeat]', purr: '[purring]', hit: '[hit]',
    ui: '[ui tick]', hurt: '[hurt]' };
  function cuesOn() {
    if (NEU.settings && NEU.settings.soundCues) return true;
    return !!(NEU.save && NEU.save.flagged && NEU.save.flagged('opt_soundCues'));
  }
  function caption(text) {
    if (!cuesOn() || !text) return;
    var el: any = document.getElementById('cueCaption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cueCaption'; el.className = 'cue-caption';
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('is-on');
    if (cueTimer) clearTimeout(cueTimer);
    cueTimer = setTimeout(function () { el.classList.remove('is-on'); }, 1600);
  }
  function sfxCue(name) { caption(CUES[name]); }
  var chanNodes: any = {};
  function destFor(a, kind) {
    var key = kind === 'ui' ? 'ui' : 'sfx';
    var n = chanNodes[key];
    if (!n || n._ctx !== a) {
      n = a.createGain();
      n._ctx = a;
      n.connect(a.destination);
      chanNodes[key] = n;
    }
    var g = chanGain(key);
    if (n._gain !== g) { dbg('sfx-gain', key + ' ' + (n._gain === undefined ? 'new' : n._gain) + ' -> ' + g); n._gain = g; }
    try { n.gain.value = g; } catch (e) {}
    return n;
  }
  var CARRY   = matchMedia('(pointer: coarse)').matches;   // tap-to-carry
  function pageGfx() { return NEU.pageGfx || null; }
  function sceneMounted() {
    return document.body.classList.contains('is-playing') || !!(NEU.kernel && NEU.kernel.current());
  }

  /* ── scene timers (F4) ──────────────────────────────────────────
     A timer set in one room of the bedroom loop is a promise about the
     room as it was when it was set. Blackout, sleep and the hammer's
     hand-off each end the room they belong to, and a bare setTimeout
     from one of them would still fire into the next: the grey room
     opening after the light was fixed, or the walk-up scrolling a page
     whose sans is already asleep. later() keeps the id so cancelLater()
     can clear every pending one at the point the room ends. Only timers
     that act on scene state go through here. Cosmetic class removals
     stay plain setTimeouts, and a timer that belongs to one control
     keeps its own handle (panelT, deckT), so one teardown cannot cancel
     a timer that belongs to something else. */
  var laters = [];
  function later(fn, ms) {
    var id = setTimeout(function () {
      var i = laters.indexOf(id); if (i >= 0) laters.splice(i, 1);
      fn();
    }, ms);
    laters.push(id);
    return id;
  }
  function cancelLater() {
    for (var i = 0; i < laters.length; i++) clearTimeout(laters[i]);
    laters = [];
  }

  /* The contract follows the pointer that made THIS gesture, not a
     fact frozen at page load. A phone with a bluetooth mouse and an
     iPad with a trackpad both get press-and-hold on the mouse and
     tap-to-carry on the finger, in the same session. CARRY survives
     only as the fallback for engines that do not fill pointerType. */
  function tapCarry(e) {
    var t = e && e.pointerType;
    if (t === 'touch' || t === 'pen') return true;
    if (t === 'mouse') return false;
    return CARRY;
  }

  /* Where a carried thing rides when there is no finger on it.
     Bottom-centre: clear of sans (bottom right), the #chips stack
     (bottom left). Re-derived every
     frame by its callers rather than set once, so a scroll, a rotation
     or the URL bar collapsing can never strand it off screen. */
  function handX() { return innerWidth / 2; }
  function handY() { return innerHeight - 76; }

  /* Keyboard aim (P2-9): arrows/WASD walk an aim point for the tap-carried
     sword and key. NEU.keys routing at the door handles rebinds, so the
     def names w/a/s/d arrive here. */
  function aimDirOf(e) {
    var k = e.key || '';
    if (NEU.keys && NEU.keys.route) { var r = NEU.keys.route(k, null); k = r.to || k; }
    var kl = k.length === 1 ? k.toLowerCase() : k;
    if (kl === 'ArrowLeft' || kl === 'a') return [-1, 0];
    if (kl === 'ArrowRight' || kl === 'd') return [1, 0];
    if (kl === 'ArrowUp' || kl === 'w') return [0, -1];
    if (kl === 'ArrowDown' || kl === 's') return [0, 1];
    return null;
  }
  function aimStepTo(pt, d) {
    pt.x = Math.max(0, Math.min(innerWidth, pt.x + d[0] * 24));
    pt.y = Math.max(0, Math.min(innerHeight, pt.y + d[1] * 24));
    return pt;
  }
  function aimTyping(e) {
    var t = e.target;
    return !!(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable));
  }

  /* ── what he says ───────────────────────────────────────────────
     Written for this page rather than quoted, so nothing here is
     lifted dialogue. Index 0 is the greeting; 1 onward are swings.
     Swing lines cycle (index 1 onward), so a very determined visitor
     never gets "..." forever. */
  var GREET = [
    "heya. you're lookin' at me like i owe you money.",
    "i don't. but if you feel strongly about it, i've got a sword here. i'll leave it in the moon for you.",
    "take your time. i'm not going anywhere."
  ];
  var LINES = [
    "swing and a miss. classic.",
    "still here, buddy.",
    "you're still swinging. noted.",
    "i've stopped counting. apparently you have too.",
    "you're really committed to this bit.",
    "i'm rooting for the sword. no hard feelings.",
    "third time's the charm. well. second, then.",
    "...still here. it never gets old. it does. i'm lying."

  ];
  /* Rotating idle lines for the corner after the sword is gone, and
     one-line death quips (NEU.sans.deathQuip) for whoever owns a death
     screen: failure used to be humor-silent. */
  var IDLE_LINES = [
    "door's up top. the key's around here somewhere.",
    "still not a door down here.",
    "you've got the key. i've got the corner. we're both thriving.",
    "no sword, no rush. take your time."
  ];
  var idleSpin = 0;
  var DEATH_QUIPS = [
    "welp. down you go.",
    "again? i'll wait.",
    "that's gonna leave a mark. on the floor.",
    "death by a thousand respawns.",
    "hey. at least you're consistent."
  ];
  var deathSpin = 0;
  var BREAK = [
    "...huh.",
    "welp. there goes the plot device.",
    "keep the handle. broken hero key. it's the only one you're getting, so try not to lose it.",
    "there's a door on the right face of that cube up top. it's a long way up.",
    "i'd throw it, personally. hard."
  ];
  var swings = 0;
  var HITS = 3;

  /* The sword's three-hit meter: one pip per landed swing, built here so
     index.html stays as it is. Empty pips show only while the sword is armed. */
  var pips = null;
  if (sans) {
    pips = document.createElement('div');
    pips.className = 'sans__pips';
    pips.setAttribute('aria-hidden', 'true');
    /* 12px chips, readable beside a 70px Sans; set here because style.css is
       another lane's file (its 5px rule is overridden inline). */
    pips.style.gap = '4px';
    pips.style.bottom = '-18px';
    for (var pi = 0; pi < HITS; pi++) {
      var chip = document.createElement('i');
      chip.style.width = chip.style.height = '12px';
      pips.appendChild(chip);
    }
    sans.appendChild(pips);
  }
  function paintPips() {
    if (!pips) return;
    /* pip i is hit i+1: the first two take the gold then ember tiers, the
       last pip (the breaking hit) takes the red break colour */
    for (var i = 0; i < HITS; i++) pips.children[i].className = i < swings ? 'on t' + (i === HITS - 1 ? 4 : Math.min(i + 1, 3)) : '';
  }

  /* ── the blip ───────────────────────────────────────────────────
     Its own tiny context rather than reaching into main.js's audio
     module, which is closed over. Square wave, very short, detuned a
     little each character so a long line doesn't turn into a siren. */
  var actx = null;

  /* His ACTUAL text blip, snd_txtsans from the game files.

     ONE sample, not two. Alternating txtsans with txtsans2 was meant
     to stop a long line sounding mechanical and instead made every
     character sound doubled — the two files are near-identical in
     pitch and length, so back-to-back they read as one blip with a
     flam on it rather than as variation.

     Still a pool of four elements: characters land 42ms apart and a
     single Audio can only play one instance at a time, so one element
     would cut itself off on every character. Four copies of the SAME
     file is the fix; four different files was the bug. */
  var blipPool = [], blipI = 0, blipOk = true;
  try {
    for (var bi = 0; bi < 4; bi++) {
      var ba = new Audio('audio/txtsans.wav');
      ba.preload = 'none'; ba.volume = 0.32;
      ba.addEventListener('error', function () {
        blipOk = false;
        var m = 'blip sample failed: audio/txtsans.wav';
        dbg('audio-sample', m, new Error(m).stack);
      });
      blipPool.push(ba);
    }
  } catch (e) { blipOk = false; dbg('audio-sample', 'blip pool failed: ' + (e && e.message), e && e.stack); }

  /* ── who is talking ─────────────────────────────────────────────
     snd_txtsans is HIS voice. Using it for the dog, for the narrator,
     and for the television made every box on the page sound like the
     same skeleton, which quietly undoes the one joke the sample is
     doing any work for: you should be able to tell he has walked into
     the conversation without reading a word.

     So the sample is reserved for lines he actually says, and the
     other two speakers are synthesised — deliberately NOT sampled,
     because a second real voice would compete with his rather than
     get out of the way.

       sans — the real wav, warm and mid
       narr — a short high tick. Undertale's narration is a typewriter,
              not a person; it should read as text appearing.
       dog  — low, with a downward slide. Big animal, small opinion. */
  var VOICE = {
    sans: null,                                  // sample, handled below
    narr: { type: 'square',   f: 760, to: 760, g: 0.030, ms: 0.022, jit: 60 },
    dog:  { type: 'triangle', f: 220, to: 150,  g: 0.075, ms: 0.075, jit: 22 },
    tv:   { type: 'sawtooth', f: 330, to: 300,  g: 0.026, ms: 0.030, jit: 14 }
  };

  function blip(who) {
    if (hush('sfx')) return;
    if (who && who !== 'sans') { synthVoice(VOICE[who] || VOICE.narr); return; }
    if (blipOk && blipPool.length) {
      try {
        var a = blipPool[blipI++ % blipPool.length];
        a.currentTime = 0;
        /* Four copies of ONE file, so every blip is identical. ±5%
           scatter on the rate is what stops a long line reading as a
           machine gun. */
        a.playbackRate = 1 + (Math.random() * 0.1 - 0.05);
        a.volume = 0.32 * chanGain('sfx');
        var p = a.play();
        if (p && p.catch) p.catch(function (e) { dbg('audio-sample', 'blip play failed: ' + (e && e.message), e && e.stack); synthBlip(); });
        return;
      } catch (e) {}
    }
    synthBlip();
  }

  function synthBlip() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      resumeCtx(actx);
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.type = 'square';
      o.frequency.setValueAtTime(420 + Math.random() * 90, t);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      o.connect(g); g.connect(destFor(actx, 'sfx'));
      o.start(t); o.stop(t + 0.04);
    } catch (e) {}
  }

  /* One oscillator per character, detuned a little each time. The jitter
     is what stops a long line turning into a dial tone — without it the
     ear locks onto the pitch and stops hearing individual letters. */
  function synthVoice(v) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      resumeCtx(actx);
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      var d = (Math.random() - 0.5) * v.jit;
      o.type = v.type;
      o.frequency.setValueAtTime(v.f + d, t);
      if (v.to !== v.f) o.frequency.exponentialRampToValueAtTime(v.to + d, t + v.ms);
      g.gain.setValueAtTime(v.g, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + v.ms);
      o.connect(g); g.connect(destFor(actx, 'sfx'));
      o.start(t); o.stop(t + v.ms + 0.01);
    } catch (e) {}
  }

  /* ── the totem sound ────────────────────────────────────────────
     Sample first, synth if it isn't there — same deal as the vine
     boom. Drop the real one at audio/totem.mp3 and it gets used
     automatically; it isn't bundled because it's Mojang's recording.

     The synth is modelled on what the sound actually is rather than
     on a generic chime: a major triad sweeping up a fifth (the
     "blessing" shape that makes it read as a save rather than a hit),
     with a staggered sparkle an octave and a half above so the top
     end shimmers instead of sitting still. */
  var tSample = null, tSampleOk = true;
  try {
    tSample = new Audio();
    /* The real one is item.totem.use, subtitle "Totem activates", and
       the wiki serves it as Totem_of_Undying.ogg. Chrome and Firefox
       play ogg/vorbis natively; Safari/iOS uses the AAC-LC .m4a twin. */
    var totemSrc = 'audio/totem.ogg';
    if (NEU.audioUrl) {
      totemSrc = NEU.audioUrl(totemSrc);
    } else if (tSample.canPlayType &&
               tSample.canPlayType('audio/ogg; codecs="vorbis"') === '' &&
               tSample.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '') {
      totemSrc = 'audio/totem.m4a';
    }
    tSample.src = totemSrc;
    tSample.preload = 'none';
    /* a "you nearly died" cue, deliberately 3 dB above the -19 LUFS target
       (-16 LUFS; the file measures -10.7 LUFS, ebur128, 2026-11-03) */
    tSample.volume = 0.5 * Math.pow(10, (-16 - -10.7) / 20);
    tSample.addEventListener('error', function () {
      tSampleOk = false;
      var m = 'totem sample failed: ' + tSample.src;
      dbg('audio-sample', m, new Error(m).stack);
    });
  } catch (e) { tSampleOk = false; dbg('audio-sample', 'totem pool failed: ' + (e && e.message), e && e.stack); }

  function totemSound() {
    if (hush('sfx')) return;
    if (tSampleOk && tSample) {
      try {
        tSample.currentTime = 0;
        tSample.volume = 0.5 * Math.pow(10, (-16 - -10.7) / 20) * chanGain('sfx');
        var p = tSample.play();
        if (p && p.catch) p.catch(function (e) { dbg('audio-sample', 'totem play failed: ' + (e && e.message), e && e.stack); synthTotem(); });
        return;
      } catch (e) {}
    }
    synthTotem();
  }

  function synthTotem() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      resumeCtx(actx);
      var t = actx.currentTime;
      var out = actx.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      out.connect(destFor(actx, 'sfx'));

      [523.25, 659.25, 783.99].forEach(function (f, i) {      // C E G
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(f * 0.75, t);
        o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.55);
        g.gain.setValueAtTime(0.22 / (i + 1.4), t);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + 1.5);
      });

      for (var k = 0; k < 5; k++) (function (k) {
        var o = actx.createOscillator(), g = actx.createGain(), st = t + 0.06 * k;
        o.type = 'sine';
        o.frequency.setValueAtTime(1568 * (1 + k * 0.22), st);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.055, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.42);
        o.connect(g); g.connect(out);
        o.start(st); o.stop(st + 0.45);
      })(k);
    } catch (e) {}
  }

  /* ── blade noises ───────────────────────────────────────────────
     whoosh fires as the strike begins, not when it lands — air moves
     before the blow, and hearing it early is most of what sells the
     speed. snap is the break: a short bright crack with a low thud
     under it, no sustain. locked is the door refusing. */
  function noiseBuf(len) {
    var b = actx.createBuffer(1, Math.max(1, (actx.sampleRate * len) | 0), actx.sampleRate);
    var ch = b.getChannelData(0);
    for (var i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    return b;
  }
  function resumeCtx(a) {
    try { if (a.state === 'suspended') { dbg('audio-ctx', 'resume'); a.resume(); } } catch (e) {}
  }
  function ctx() {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    resumeCtx(actx);
    return actx;
  }
  /* The cat's purr fires on pointermove, which grants no autoplay activation.
     Prime the sfx context on the first real gesture (as music.ts does) so
     petting after any click or key press is audible right away. */
  function arm() { try { ctx(); } catch (e) {} }
  addEventListener('pointerdown', arm, true);
  addEventListener('keydown', arm, true);
  addEventListener('touchstart', arm, { capture: true, passive: true });

  function whoosh() {
    sfxCue('whoosh');
    if (hush('sfx')) return;
    try {
      var a = ctx(), t = a.currentTime, len = 0.26;
      var s = a.createBufferSource(); s.buffer = noiseBuf(len);
      var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(380, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.11);
      bp.frequency.exponentialRampToValueAtTime(320, t + len);
      var g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.20, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(bp); bp.connect(g); g.connect(destFor(a, 'sfx'));
      s.start(t); s.stop(t + len);
    } catch (e) {}
  }

  function snap() {
    sfxCue('snap');
    if (hush('sfx')) return;
    try {
      var a = ctx(), t = a.currentTime;
      var s = a.createBufferSource(); s.buffer = noiseBuf(0.09);
      var hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2100;
      var g = a.createGain();
      g.gain.setValueAtTime(0.34, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      s.connect(hp); hp.connect(g); g.connect(destFor(a, 'sfx'));
      s.start(t); s.stop(t + 0.1);

      var o = a.createOscillator(), og = a.createGain();   // the weight under it
      o.type = 'sine';
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
      og.gain.setValueAtTime(0.30, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      o.connect(og); og.connect(destFor(a, 'sfx'));
      o.start(t); o.stop(t + 0.35);
    } catch (e) {}
  }

  function locked() {
    sfxCue('locked');
    if (hush('sfx')) return;
    try {
      var a = ctx(), t = a.currentTime;
      for (var k = 0; k < 2; k++) {
        var s = a.createBufferSource(); s.buffer = noiseBuf(0.05);
        var bp = a.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.value = 1400; bp.Q.value = 6;
        var g = a.createGain();
        g.gain.setValueAtTime(0.16, t + k * 0.1);
        g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.1 + 0.05);
        s.connect(bp); bp.connect(g); g.connect(destFor(a, 'sfx'));
        s.start(t + k * 0.1); s.stop(t + k * 0.1 + 0.06);
      }
    } catch (e) {}
  }

  /* Menu navigation. Deliberately the quietest thing in this file —
     it fires on every arrow key, and anything with body to it becomes
     unbearable by the fourth tile. Sine, 25ms, no decay tail. */
  function tick() {
    sfxCue('tick');
    if (hush('ui')) return;
    try {
      var a = ctx(), t = a.currentTime;
      var o = a.createOscillator(), g = a.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1180, t);
      g.gain.setValueAtTime(0.045, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
      o.connect(g); g.connect(destFor(a, 'ui'));
      o.start(t); o.stop(t + 0.03);
    } catch (e) {}
  }

  /* ── the gathering and the beat ─────────────────────────────────
     rise is a sine climbing 180 -> 620 Hz over ms, quiet enough to sit
     under the fight. It hands back its own stop, because a charge that
     is cancelled must not keep climbing into the next room; calling
     stop twice is harmless. stinger is a three-note rising figure, a
     major third and then a fifth over the root, for a phase change;
     kind 3 is a fourth higher than kind 2 so the second change sounds
     like the first, only more so. heart is the soul at one hit from
     death: two low 60 Hz thumps, 180 ms apart, the way a heartbeat
     lands. Every one of them is quiet, and every one is a silent no-op
     when there is no AudioContext. */
  function rise(ms) {
    sfxCue('rise');
    var stopped = false, o = null, g = null, a = null, len = ms / 1000;
    if (hush('sfx')) return function () {};
    try {
      a = ctx();
      var t = a.currentTime;
      o = a.createOscillator(); g = a.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(620, t + len);
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(destFor(a, 'sfx'));
      o.start(t); o.stop(t + len);
    } catch (e) {}
    return function stop() {
      if (stopped || !o) return;
      stopped = true;
      try {
        /* fade from wherever the tone is now, not from the old envelope */
        var n = a.currentTime, v = Math.max(0.0001, g.gain.value);
        g.gain.cancelScheduledValues(n);
        g.gain.setValueAtTime(v, n);
        g.gain.exponentialRampToValueAtTime(0.0001, n + 0.03);
        o.stop(n + 0.035);
      } catch (e) {}
    };
  }

  function stinger(kind) {
    sfxCue('stinger');
    if (hush('sfx')) return;
    try {
      var a = ctx(), t = a.currentTime;
      var root = kind === 3 ? 523.25 : 392;      /* C5 for kind 3, G4 for kind 2 */
      var steps = [1, 1.26, 1.5];                /* root, a major third up, a fifth up */
      for (var k = 0; k < 3; k++) {
        var st = t + k * 0.075;
        var o = a.createOscillator(), g = a.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(root * steps[k], st);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.09, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.13);
        o.connect(g); g.connect(destFor(a, 'sfx'));
        o.start(st); o.stop(st + 0.14);
      }
    } catch (e) {}
  }

  function heart() {
    sfxCue('heart');
    if (hush('sfx')) return;
    try {
      var a = ctx(), t = a.currentTime;
      for (var k = 0; k < 2; k++) {
        var st = t + k * 0.18;
        var o = a.createOscillator(), g = a.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(60, st);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.16, st + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.04);
        o.connect(g); g.connect(destFor(a, 'sfx'));
        o.start(st); o.stop(st + 0.045);
      }
    } catch (e) {}
  }

  /* One breath of a purr: a low buzz, softened. Strokes come faster than it lasts, so it runs on. */
  var purrAt = 0;
  function purr() {
    if (hush('sfx') || performance.now() - purrAt < 300) return;
    purrAt = performance.now(); sfxCue('purr');
    try {
      var a = ctx(), t = a.currentTime, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(27, t); o.frequency.linearRampToValueAtTime(24, t + 0.5);
      f.type = 'lowpass'; f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18, t + 0.09); g.gain.setValueAtTime(0.18, t + 0.28); g.gain.linearRampToValueAtTime(0.0001, t + 0.52);
      o.connect(f); f.connect(g); g.connect(destFor(a, 'sfx'));
      o.start(t); o.stop(t + 0.54);
    } catch (e) {}
  }

  /* The boss-hit one-shot: three layers struck together. A square click
     (the transient, 6 ms), a triangle that falls 180 -> 90 Hz (the body),
     and a sine at 55 Hz that rings out (the tail). Peaks scale with w and
     stay quiet at w = 1. ±5 % pitch on every layer so no two hits match.
     A call within 50 ms of the last one is dropped, so a volley reads as
     one hit. */
  var lastHit = -1e9;
  function voice(a, type, f0, f1, dur, peak, kind) {
    var t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(destFor(a, kind));
    o.start(t); o.stop(t + dur + 0.01);
  }
  function hit(w) {
    var now = Date.now();
    if (now - lastHit < 50) return;
    lastHit = now;
    sfxCue('hit');
    if (hush('sfx')) return;
    w = Math.max(0.01, Math.min(1, w === undefined ? 0.6 : w));
    try {
      var a = ctx(), j = 1 + (Math.random() * 0.1 - 0.05);
      voice(a, 'square', 3000 * j, 0, 0.006, 0.06 * w, 'sfx');
      voice(a, 'triangle', 180 * j, 90 * j, 0.06, 0.09 * w, 'sfx');
      voice(a, 'sine', 55 * j, 0, 0.25, 0.06 * w, 'sfx');
    } catch (e) {}
  }

  /* UI tones: hover is a short high sine, press a sine gliding down a
     fifth. Quiet enough to sit under every menu sound. */
  function ui(kind) {
    sfxCue('ui');
    if (hush('ui')) return;
    try {
      var a = ctx();
      if (kind === 'hover') voice(a, 'sine', 1320, 0, 0.025, 0.02, 'ui');
      else voice(a, 'sine', 880, 660, 0.045, 0.035, 'ui');
    } catch (e) {}
  }

  NEU.sfx = { whoosh: whoosh, snap: snap, locked: locked, tick: tick,
              rise: rise, stinger: stinger, heart: heart, purr: purr, hit: hit, ui: ui,
              caption: caption,
              hurt: function () { sfxCue('hurt'); hit(1); } };   /* rhythm soul-hit (rhythm.js impact) */

  /* ── UI tones (B11) ─────────────────────────────────────────────
     One delegated listener per gesture, not one per button. A hover
     plays once per element until the pointer or focus moves to another
     one. Only the menu controls in UI_SEL make a sound. */
  var UI_SEL = '.sett button, .shop__row, #confirmExit button, .quiz__o, .menu__act, .menu__tier';
  var lastUi = null;
  function uiEl(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    return t.closest(UI_SEL);
  }
  function uiHover(e) {
    var el = uiEl(e);
    if (!el || el === lastUi) return;
    lastUi = el; NEU.sfx.ui('hover');
  }
  document.addEventListener('pointerover', function (e) {
    if (!e.pointerType || e.pointerType === 'mouse') uiHover(e);
  });
  document.addEventListener('focusin', uiHover);
  document.addEventListener('pointerdown', function (e) {
    if (uiEl(e)) NEU.sfx.ui('press');
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && uiEl(e)) NEU.sfx.ui('press');
  });

  /* ── the particles ──────────────────────────────────────────────
     Drawn as integer-aligned fillRects, never circles — this page is
     pixels, and a half-pixel coordinate makes the browser antialias
     the edges into mush. Green and gold, thrown outward with gravity
     and a little drag. The loop stops itself the moment the last one
     dies, so nothing runs between bursts. */
  var pcv  = document.getElementById('sansParts');
  var pctx = (pcv && pcv.getContext) ? pcv.getContext('2d') : null;
  var parts = [], praf = 0, plast = 0, partsGfx: any = null;
  var PAL = ['#3FBF6F', '#7CE07C', '#C9A227', '#EFEBE4'];

  function burst(more?) {
    if (!pcv || !pageGfx() || calm()) return;
    var cx = pcv.width / 2, cy = pcv.height / 2;
    if (!more) parts = [];
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2, sp = 26 + Math.random() * 62;
      parts.push({
        x: cx, y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 26,        // biased up, so it lifts before it falls
        life: 0, max: 0.7 + Math.random() * 0.5,
        s: 2 + (Math.random() * 3 | 0),
        c: PAL[Math.random() * PAL.length | 0]
      });
    }
    if (!praf) { plast = performance.now(); praf = requestAnimationFrame(pstep); }
  }

  function pstep(now) {
    if (sceneMounted()) {
      plast = now;
      praf = requestAnimationFrame(pstep);
      return;
    }
    var dt = Math.min(0.05, (now - plast) / 1000); plast = now;
    var pg = pageGfx();
    if (!pg) { praf = 0; return; }
    var alive = 0;
    if (pctx && pctx.globalCompositeOperation !== 'copy') pctx.globalCompositeOperation = 'copy';
    var stage = pg.stage('sansParts');
    if (!partsGfx || partsGfx.destroyed || partsGfx.parent !== stage) {
      stage.removeChildren();
      partsGfx = new pg.pixi.Graphics();
      stage.addChild(partsGfx);
    }
    partsGfx.clear();
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      alive++;
      p.vy += 150 * dt;                    // gravity
      p.vx *= 0.98; p.vy *= 0.98;          // drag
      p.x += p.vx * dt; p.y += p.vy * dt;
      partsGfx.rect(p.x | 0, p.y | 0, p.s, p.s).fill({ color: p.c, alpha: 1 - p.life / p.max });
    }
    pg.render('sansParts');
    praf = alive ? requestAnimationFrame(pstep) : 0;
  }

  /* ── the textbox ────────────────────────────────────────────────
     Letter by letter, because an undertale box that just appears
     fully written is not an undertale box. */
  /* The second argument names the speaker, and it can be a single
     string for the whole call or an array running parallel to `lines`
     — the dog handing over the hammer is narration first and him
     second, and forcing that into one voice loses the beat. */
  var queue = [], queueV = [], typing = null, curV = 'sans', curLine = '';
  var lineGen = 0, sansFontTried = false;
  var typePos = 0, xHoldTimer = null, xHeld = false;
  var curIdx = 0, curTotal = 0, watch = null;
  /* Backlog ring + seen journal: a line the player skips, holds X past,
     or loses to ESC/the speaker leaving is kept here, newest last,
     capped at 30 so the ring stays a short reread, not a transcript.
     Every line that starts is journaled as seen (persisted), which is
     what C4's first-view-full / seen-skippable distinction reads. */
  var backlog = [], seenJournal = null;
  function seenList() {
    if (!seenJournal) { var v = NEU.save && NEU.save.flag ? NEU.save.flag('talk_seen') : null; seenJournal = Array.isArray(v) ? v.slice() : []; }
    return seenJournal;
  }
  function logLine(who, text) {
    text = String(text || '').replace(/^\* /, '');
    if (!text) return;
    var last = backlog[backlog.length - 1];
    if (!last || last.who !== who || last.text !== text) {
      backlog.push({ who: who, text: text });
      if (backlog.length > 30) backlog.shift();
    }
    var s = seenList();
    if (s.indexOf(text) < 0) {
      s.push(text);
      if (s.length > 300) s.splice(0, s.length - 300);
      if (NEU.save && NEU.save.flag) NEU.save.flag('talk_seen', s);
    }
  }
  /* Lines still queued when the box dies (ESC, a new say(), shutUp) go
     to the backlog whole instead of vanishing with the queue. */
  function dumpQueue() {
    for (var i = 0; i < queue.length; i++) logLine(queueV[i] || 'sans', queue[i]);
  }
  var tface = document.getElementById('tboxFace');
  var tfaceImg = document.getElementById('tboxFaceImg');
  /* The box is not a live region itself. The typewriter rewrites its
     text every 42ms, and a screen reader on a live region announces
     each rewrite, so a line was read out one letter at a time. The
     whole line goes to this sibling once, when it starts, and the
     region is emptied when the box closes. */
  var tboxSR = document.getElementById('tboxSR');
  var talkCue = null, cueBox = document.getElementById('tboxCue');
  function srSay(s) { if (tboxSR) tboxSR.textContent = s; }
  /* narr has no face (css hides it) */
  var SH = NEU.sheets || {};
  function shSrc(k) { return SH[k] ? SH[k].src : ''; }
  var sansImg = btn.querySelector('img');
  var FACE = { sans: 'img/act123/sans-face.png', dog: 'img/annoying-dog.gif', tv: 'img/tv.svg',
               witch: 'img/act4/witch-face.png',
               /* real mod filenames — HoodlessHeadIcon/HoodedHeadIcon from
                  NPCs/SupremeCalamitas/, see js/data/sheets.js scalFace* */
               scal: 'img/act4/calamity/HoodlessHeadIcon.png',
               scalHood: 'img/act4/calamity/HoodedHeadIcon.png',
               /* the mushroom's cap, sitting: one 28x35 cell of the dance sheet,
                  cropped to the head by the .is-mush recipe below */
               mush: 'img/act4/undertale/mushroom-dance.png' };

  /* No face in FACE hides the portrait; it used to keep the previous
     speaker's, which is how narration and the witch wore Sans's. */
  function setFace(who?) {
    var src = FACE[who];
    if (tface) tface.hidden = !src;
    if (src && tfaceImg && tfaceImg.getAttribute('src') !== src) {
      tfaceImg.setAttribute('src', src);
    }
    /* the mushroom head is a cell of a wide sheet: frame it as a cap */
    if (tfaceImg) {
      if (who === 'mush') tfaceImg.classList.add('is-mush');
      else tfaceImg.classList.remove('is-mush');
    }
    if (tface) {
      if (who === 'mush') tface.classList.add('is-mush');
      else tface.classList.remove('is-mush');
    }
    /* shrug while talking; setFace() = closed */
    var p = shSrc(who === 'sans' ? 'sansShrug' : 'sansIdle');
    if (sansImg && p && sansImg.getAttribute('src') !== p) sansImg.setAttribute('src', p);
  }
  /* The line waits for the player. This is only the idle fallback, so a
     player who walks away still gets through the scene. Z/Enter/X skip
     or advance well before it fires. */
  var TALK_IDLE = 6000;
  /* Text speed (settings): instant / fast / standard / slow, default
     standard = the old 42ms. Read live so a mid-line change lands on
     the next line. opt_waitForMe turns the idle auto-advance off:
     the line waits for the player, however long that takes. */
  function textSpeedMs() {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('opt_textSpeed') : null;
    if (v === 'instant') return 0;
    if (v === 'fast') return 14;
    if (v === 'slow') return 90;
    return 42;
  }
  function waitForMe() { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged('opt_waitForMe')); }
  function armHold() {
    clearTimeout(next.hold);
    if (xHeld) { next.hold = setTimeout(next, 120); return; }
    if (waitForMe()) { next.hold = null; return; }
    next.hold = setTimeout(next, TALK_IDLE);
  }
  function routedTalkKey(e) {
    var key = e.key || '';
    if (NEU.keys && NEU.keys.route) {
      var r = NEU.keys.route(key, null);
      /* keys.js already canonicalized trusted remaps; keep that canonical X even though route marks the moved physical key swallowed. */
      if (r.swallow && key.toLowerCase() !== 'x') return '';
      key = r.swallow ? 'x' : (r.to || key);
    }
    return key.length === 1 ? key.toLowerCase() : key;
  }
  /* a finished line paints its KETCHUP red; typing itself stays plain text */
  function paintLine(text) {
    var i = text.indexOf('KETCHUP');
    if (i < 0) { ttxt.textContent = text; return; }
    ttxt.textContent = '';
    ttxt.appendChild(document.createTextNode(text.slice(0, i)));
    var sp = document.createElement('span');
    sp.style.color = '#FF4A3A';
    sp.textContent = 'KETCHUP';
    ttxt.appendChild(sp);
    ttxt.appendChild(document.createTextNode(text.slice(i + 7)));
  }
  function typeLine(line, v) {
    clearInterval(typing);
    var ms = xHeld ? 8 : textSpeedMs();
    if (!ms) {
      typing = null;
      paintLine(line);
      if (tmore) tmore.hidden = false;
      armHold();
      return;
    }
    typing = setInterval(function () {
      ttxt.textContent = line.slice(0, ++typePos);
      if (typePos % 2 === 0 && (!xHeld || typePos % 10 === 0)) blip(v);
      if (typePos >= line.length) {
        paintLine(line);
        clearInterval(typing); typing = null;
        if (tmore) tmore.hidden = false;
        armHold();
      }
    }, (ms === 42 && NEU.settings && NEU.settings.textSlow) ? 84 : ms);

  }
  function say(lines, who?, cue?) {
    clearTimeout(xHoldTimer); xHoldTimer = null; xHeld = false; xDown = false;
    /* Replacing an open dialogue ends the old one as interrupted: its
       watcher saves where it was instead of absorbing this dialogue's
       line indices (the single watcher would otherwise lie). */
    if (!tbox.hidden && queue.length) dbgTalk('talk.backlog', 'lines=' + queue.length);
    if (watch && !tbox.hidden) watch(-1, -1);
    dumpQueue();
    queue = lines.slice();
    talkCue = cue;
    queueV = lines.map(function (_, i) {
      return Array.isArray(who) ? (who[i] || 'narr') : (who || 'sans');
    });
    curIdx = 0; curTotal = lines.length;
    dbgTalk('talk.open', 'lines=' + curTotal);
    tbox.hidden = false;
    /* a room up and the box would cover the player's feet: open it at the top instead */
    var E = NEU.engine, ps = E && E.room && E.api && E.api.playerScreen ? E.api.playerScreen() : null;
    tbox.classList.remove('tbox--top');
    if (ps && tbox.getBoundingClientRect().top < ps.y + 8) tbox.classList.add('tbox--top');
    next();
  }
  function next() {
    var gen = ++lineGen;
    clearInterval(typing); clearTimeout(next.hold);
    if (!queue.length) {
      dbgTalk('talk.close', 'lines=' + curTotal);
      tbox.hidden = true;
      srSay(''); setFace();
      /* the talk ended or was cut short — the watcher wants to know:
         a natural end carries the total, a close/shutUp carries -1 */
      if (watch) watch(-1, curTotal);
      return;
    }
    var line = queue.shift().replace(/^\* /, '');
    srSay(line);
    curV = queueV.shift() || 'sans';
    logLine(curV, line);
    curIdx++;
    if (cueBox) {
      var cue = Array.isArray(talkCue) ? talkCue[curIdx - 1] : talkCue;
      cueBox.textContent = '';
      ttxt.classList.toggle('glyph__copy', !!(cue && NEU.glyph));
      if (cue && NEU.glyph) {
        if (cue.indexOf('key:') === 0) {
          var cap = document.createElement('kbd');
          cap.className = 'glyph__shape glyph__key';
          cap.setAttribute('data-k', cue.slice(4));
          cap.textContent = NEU.glyph.key(cue.slice(4));
          cueBox.appendChild(cap);
        } else cueBox.appendChild(NEU.glyph.icon(cue));
      }
    }
    if (watch) watch(curIdx, curTotal);
    /* The box wears the speaker too. His portrait sat in the corner of
       EVERY box on the page — including the dog's and the television's
       — which is the loudest reason it all read as him talking. The
       face follows the voice, and narration has no face at all,
       because narration is not a person. */
    tbox.setAttribute('data-who', curV);
    setFace(curV);
    ttxt.textContent = '';
    blipPool.forEach(function (a) { if (a.preload !== 'auto') { a.preload = 'auto'; try { a.load(); } catch (e) {} } });
    if (tmore) tmore.hidden = true;
    var begin = function () {
      /* a newer line (or a close) superseded this one while it waited */
      if (gen !== lineGen || tbox.hidden) return;
      if (reduced) {                       // no typing, just the line
        paintLine(line);
        if (tmore) tmore.hidden = false;
        armHold();
        return;
      }
      curLine = line;
      typePos = 0;
      typeLine(line, curV);
    };
    /* Sans talks in Comic Neue (--font-talk), but that face only fetches
       on first use: without this gate his first lines paint in the
       fallback cursive and swap mid-word. Load it once (capped) before
       a sans line starts; every other speaker types immediately. */
    if (curV === 'sans' && !sansFontTried && document.fonts && document.fonts.load) {
      sansFontTried = true;
      var finished = false;
      var finish = function () { if (!finished) { finished = true; begin(); } };
      try { document.fonts.load('400 32px "Comic Neue"', line).then(finish, finish); }
      catch (err) { finish(); }
      setTimeout(finish, 2000);
    } else begin();
  }

  /* The dialogue box is the only one on the site and every new scene
     needs it, so it is lent out rather than reimplemented. Act IV
     talks through this — same typing, same voices, same portraits,
     same z-index, no second box to keep in sync. */
  NEU.talk = function (lines, who, cue) { say(lines, who, cue); };
  NEU.talk.holdPending = function () { return !!next.hold; };
  /* The reread path: last 30 lines, speaker included; seen() is the
     persisted journal C4 skippability checks against. */
  NEU.talk.backlog = function () { return backlog.slice(); };
  NEU.talk.seen = function (text) { return seenList().indexOf(String(text || '').replace(/^\* /, '')) >= 0; };
  /* Clear the box without saying anything new — rooms call this on
     entry so a door does not carry the last room's half-typed line. */
  NEU.talk.close = function () {
    var wasOpen = !tbox.hidden;
    if (wasOpen && queue.length) dbgTalk('talk.backlog', 'lines=' + queue.length);
    clearInterval(typing); clearTimeout(next.hold);
    clearTimeout(xHoldTimer); xHoldTimer = null; xHeld = false; xDown = false;
    dumpQueue();
    queue = [];
    if (tbox) tbox.hidden = true;
    if (wasOpen) dbgTalk('talk.close', 'lines=' + curTotal);
    srSay(''); setFace();
    if (watch) watch(-1, -1);
  };
  /* X fast-forwards: a line still typing is shown whole, a finished
     one moves on. Never throws away the rest of the queue. */
  NEU.talk.ff = function () {
    if (tbox.hidden) return;
    if (typing && ttxt.textContent.length < curLine.length) {
      clearInterval(typing); typing = null;
      paintLine(curLine);
      if (tmore) tmore.hidden = false;
      armHold();
      return;
    }
    talkSkips++;
    dbgTalk('talk.skip', 'skips=' + talkSkips + ' idx=' + curIdx + '/' + curTotal);
    next();
  };
  NEU.talk.holdStart = function () {
    if (xHoldTimer !== null || xHeld || tbox.hidden) return;
    xHoldTimer = setTimeout(function () {
      xHoldTimer = null;
      xHeld = true;
      dbgTalk('talk.holdx', 'lines=' + (queue.length + (typing ? 1 : 0)));
      if (typing) typeLine(curLine, curV);
      else { clearTimeout(next.hold); next.hold = setTimeout(next, 120); }
    }, 350);
  };
  NEU.talk.holdEnd = function () {
    if (xHoldTimer !== null) {
      clearTimeout(xHoldTimer); xHoldTimer = null;
      NEU.talk.ff();
      return;
    }
    if (!xHeld) return;
    xHeld = false;
    if (typing) typeLine(curLine, curV);
    else if (!tbox.hidden) armHold();
  };
  function cancelXHold() {
    clearTimeout(xHoldTimer); xHoldTimer = null; xDown = false;
    if (!xHeld) return;
    xHeld = false;
    if (typing) typeLine(curLine, curV);
    else if (!tbox.hidden) armHold();
  }
  var xDown = false;
  addEventListener('keydown', function (e) {
    var key = routedTalkKey(e);
    if (document.getElementById('confirmExit')) return;
    if (key !== 'x' || !NEU.tboxOpen || !NEU.tboxOpen() || NEU.activeMinigame) return;
    var active: any = document.activeElement;
    if (active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    xDown = true;
    NEU.talk.holdStart();
  }, true);
  addEventListener('keyup', function (e) {
    if (!xDown || routedTalkKey(e) !== 'x') return;
    e.preventDefault(); e.stopImmediatePropagation();
    xDown = false;
    NEU.talk.holdEnd();
  }, true);
  addEventListener('blur', cancelXHold);
  document.addEventListener('visibilitychange', function () { if (document.hidden) cancelXHold(); });
  /* A kernel scene that lets the box talk over it (`talks`): engine.js only advances
     dialogue with no minigame up, and the scene would eat the key. Capture phase takes it first. */
  addEventListener('keydown', function (e) {
    var K = NEU.kernel, scene = K && K.scenes && K.scenes[K.current()];
    if (!(scene && scene.talks) && NEU.activeMinigame !== 'dark') return;
    if (!NEU.tboxOpen || !NEU.tboxOpen() || !/^(z|x|enter)$/i.test(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) NEU.talk.ff();
  }, true);
  NEU.hush = function () { shutUp(); };
  /* Watchers get (index, total) as each line starts and (-1, -1) when
     the box closes, interrupted or finished — the engine uses it to
     remember where a dialogue was abandoned. */
  NEU.talkWatch = function (fn) { watch = fn; };
  NEU.talkUnwatch = function () { watch = null; };
  NEU.tboxOpen = function () { return !tbox.hidden; };

  /* Kills the box mid-sentence. Needed because he can be scrolled off
     screen while still talking, and a dialog box for someone who is no
     longer there is just litter. */
  function shutUp() {
    var wasOpen = !tbox.hidden;
    if (wasOpen && queue.length) dbgTalk('talk.backlog', 'lines=' + queue.length);
    clearInterval(typing); clearTimeout(next.hold);
    clearTimeout(xHoldTimer); xHoldTimer = null; xHeld = false; xDown = false;
    dumpQueue();
    queue = []; queueV = []; ttxt.textContent = ''; tbox.hidden = true;
    if (wasOpen) dbgTalk('talk.close', 'lines=' + curTotal);
    srSay(''); setFace();
    if (watch) watch(-1, -1);
  }

  /* ── the small totem pop ────────────────────────────────────────
     The real totem webp, which already spins by itself over 60 frames
     / 1830ms. So this uses totemRise rather than the cat's totemPop:
     same timing curve and same drift, no rotation, because the sprite
     is doing the rotating. Two spins fighting each other looked like a
     glitch.

     Re-setting src with a cache-buster is what restarts an animated
     webp from frame one — without it the browser reuses the decoded
     image and the second pop starts wherever the first left off. */
  var popImg = document.getElementById('sansPopImg');
  var popT = null;
  function popTotem() {
    if (!pop || !popImg) return;
    clearTimeout(popT);
    pop.classList.remove('is-pop');
    popImg.src = 'img/totem.webp?' + Date.now();
    void pop.offsetWidth;
    var a = Math.random() * Math.PI * 2;
    pop.style.setProperty('--tx', (Math.cos(a) * 30).toFixed(1) + 'px');
    pop.style.setProperty('--ty', (Math.sin(a) * 14 - 30).toFixed(1) + 'px');
    pop.classList.add('is-pop');
    burst();
    if (tSample && tSample.preload !== 'auto') { tSample.preload = 'auto'; try { tSample.load(); } catch (e) {} }
    totemSound();
    popT = setTimeout(function () { pop.classList.remove('is-pop'); }, 1830);
  }

  /* ── where the sword is ─────────────────────────────────────────
     Position is fixed and moved only by transform. Every state names a
     point (spot) and the sword is that point plus (ox, oy), an offset that
     springs to zero. So changing state never moves it by itself: follow()
     turns the distance into offset and the sword glides over, while the
     cursor or a scroll still carries it 1:1. */
  var state = 'away';
  var hilt = false;                // the broken sword is back, for the TV only
  var mended = false, stab = null; // the handle is back out of the television, for the cube's corner only; the stab under way
  var px = 0, py = 0;              // where it is drawn, screen px
  var ox = 0, oy = 0, ovx = 0, ovy = 0;
  var ft = 0, FLY_MS = 560, big = 0;   // the throw: start time, length (sword.ts turns it for as long), extra size at its start
  var moonTop = false, moonFly = null; // moon rocketing up to the top of the page with the sword still in it
  var strike = null;               // where a landed swing is made from
  var grabId = null, grabTap = false;
  var grip = null;                 // what it follows in your hand: the cursor or the keyboard aim. null = handX/handY

  /* Where you put it down yourself, in document px (x as a share of the
     width). Otherwise it is in the moon. */
  var leftAt = null;
  function moon() { return !hilt && !mended && !leftAt && NEU.stars && NEU.stars.moon ? NEU.stars.moon() : null; }

  /* ── in the moon ─────────────────────────────────────────────────
     out is how far it is from fully in, px along its own length; slip is
     how much of that it has given for good. */
  var out = 0, slip = 0, pulls = 0, grabs = 0, tug = null;
  var GRIP = 0.28;                                       // the grip is this share of its height below the centre
  function tall() { return sword.offsetHeight || 104; }
  function deep() { return tall() * 0.42; }              // of the blade, when it is all the way in
  function homeScreen() {
    /* A hilt lies under the television while that is on screen. */
    if (hilt) { var tv = tvScreenPos(); if (tv) return { x: tv.x, y: tv.y + tv.r + 24 }; }
    if (leftAt && leftAt.tv) leftAt = besideTV();           // the page may still be growing
    if (leftAt) return { x: innerWidth * leftAt.x, y: leftAt.y - scrollY };
    var m = moon();
    if (!m) return { x: innerWidth * 0.78, y: innerHeight * 0.30 };
    var IN = NEU.stars.into, d = m.r - deep() + tall() * (0.5 + GRIP) + out;
    return { x: m.x - IN[0] * d, y: m.y - IN[1] * d - tall() * GRIP };
  }
  function spot() {
    if (state === 'held') return grip || { x: handX(), y: handY() };
    if (state === 'swing' && strike) return strike;
    if (state === 'stab') return stabAt();
    return homeScreen();
  }
  function follow() {
    var t = spot();
    ox = px - t.x; oy = py - t.y; ovx = ovy = 0;
  }
  function pose(name) { NEU.sword && NEU.sword.setPose(name); }

  /* The hand on it. Only a yank counts: tug.t is the outward travel of the
     last moments, leaking away, so dragging slowly just makes it strain. When
     it passes what the moon can hold, the blade gives one notch and you have to
     yank again. It takes three the first time, then two, then one. */
  function notches() { return Math.max(1, 3 - pulls); }
  function pullStep(now, dt) {
    var IN = NEU.stars.into, ax = tug.mx - tug.x, ay = tug.my - tug.y;
    var f = Math.max(0, -ax * IN[0] - ay * IN[1]), need = tall() * Math.max(0.5, 1 - 0.06 * grabs);
    if (now > tug.wait) tug.t = (tug.t + Math.max(0, f - tug.f)) * Math.exp(-2.2 * dt);
    tug.f = f;
    var strain = Math.min(1, tug.t / need), still = calm();
    out = slip + 9 * (1 - Math.exp(-f / 70));
    NEU.sword.bury(deep() - out, Math.max(-9, Math.min(9, (ax * IN[1] - ay * IN[0]) / 14)) + (still ? 0 : (Math.random() - 0.5) * 7 * strain));
    if (!still) { swX = -IN[0] * Math.min(9, f / 24); swY = -IN[1] * Math.min(9, f / 24); }
    if (tug.t < need) return;
    slip += deep() / notches() + 0.01; tug.t = 0; tug.wait = now + 130;
    if (slip >= deep()) { popOut({ x: tug.mx, y: tug.my }); return; }
    knock(7, 260, 160);
    NEU.stars.crack(1 + pulls + Math.round(slip / deep() * 2));
  }
  /* The moon takes a hit: chips, a wobble, a thud. */
  var swX = 0, swY = 0, wx = 0, wy = 0, wvx = 0, wvy = 0;   // where the moon is pulled to, where it is, how fast it goes
  function knock(n, power, kick) {
    var m = NEU.stars.moon(), IN = NEU.stars.into;
    NEU.stars.chip(m.x - IN[0] * m.r, m.y - IN[1] * m.r, n, power);
    if (!calm()) { wvx += IN[0] * kick; wvy += IN[1] * kick; }
    if (NEU.sfx && NEU.sfx.hit) NEU.sfx.hit();
    if (NEU.juice) NEU.juice.hit('tick');
  }
  function sway(dt) {
    if (!(NEU.stars && NEU.stars.tug) || !(swX || swY || wx || wy || wvx || wvy)) return;
    wvx += ((swX - wx) * 420 - wvx * 11) * dt; wvy += ((swY - wy) * 420 - wvy * 11) * dt; wx += wvx * dt; wy += wvy * dt;
    if (!swX && !swY && Math.abs(wx) + Math.abs(wy) < 0.4 && Math.abs(wvx) + Math.abs(wvy) < 6) wx = wy = wvx = wvy = 0;
    NEU.stars.tug(wx, wy);
  }
  function grab(e) {
    if (moonFly) return;
    state = 'pull';
    tug = { x: e.clientX, y: e.clientY, mx: e.clientX, my: e.clientY, f: 0, t: 0, wait: 0 };
  }
  var hinted = false;
  function letGo() {
    grabId = null; state = 'stuck'; swX = swY = 0; grabs++;
    if (tug.f < 20 && !calm()) { wvx += 60; NEU.sword.setPose('moon', 220); }      // a click only makes it ring
    if (!hinted) { hinted = true; say(["it's in there good. grab it and yank. like you mean it."]); }
  }
  function popOut(at) {
    knock(16, 420, 420);
    NEU.stars.crack(2 + pulls);
    pulls++; grabs = 0; slip = 0; swX = swY = 0;
    if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
    if (NEU.juice) NEU.juice.hit('medium', { shake: 0.12 });
    out = 0;
    if (!moonTop && NEU.stars && NEU.stars.setMoonDocY) {
      launchMoonToTop();
      return;
    }
    NEU.sword.bury(0);
    pickUp(at);
    ovx = -NEU.stars.into[0] * 900; ovy = -NEU.stars.into[1] * 900;    // it comes out faster than you meant
    grabTap = true; carrySword();
  }

  /* ── the launch ─────────────────────────────────────────────────
     Shown big, wound up, then thrown into the moon. */
  var SP_HOLD = 600, SP_DIP = 800;
  var spawnT0 = 0;
  var slast = performance.now();
  /* A click or Z ends the presentation early: the throw jumps to its
     exit. Never more than SP_DIP of waiting, and it never blocks input. */
  function skipThrow() { if (state === 'spawn') spawnT0 = performance.now() - SP_DIP; }
  addEventListener('pointerdown', skipThrow);
  addEventListener('keydown', function (e) {
    if (e.key === 'z' || e.key === 'Z' || e.key === 'Enter') skipThrow();
  });

  /* Polterghast is done and the page is back: the card at the top names the last
     step, and a hotdog waits beside the chair. Sans says goodbye when you take it. */
  var homeAt = 0, homeCued = false, hotdog = document.getElementById('hotdog');
  function homecoming(now) {
    if (now < homeAt) return;
    homeAt = now + 250;
    if (!hotdog || !NEU.save || !NEU.act4 || !NEU.save.flagged('polt_dead')) return;
    if (hotdog.classList.contains('is-taken')) {              /* taken: the goodbye counts once the box has closed */
      if (!NEU.tboxOpen() && NEU.save.flagged('bye_cut')) NEU.save.flag('bye_cut', 0);
      return;
    }
    if (NEU.save.flagged('act4_done') && !NEU.save.flagged('bye_cut')) return;      /* bye_cut: a reload ate the speech, so the hotdog is back */
    hotdog.hidden = false;
    if (homeCued || NEU.save.flagged('act4_done') || !document.body.classList.contains('is-ready') || sceneMounted() || NEU.tboxOpen() || document.querySelector('.alpha:not([hidden]), #tvRestored')) return;
    homeCued = true; NEU.act4.install(); NEU.act4.cue();      /* a reload forgets Act IV's goals until something asks for them */
  }
  if (hotdog) hotdog.addEventListener('click', function () {
    if (hotdog.classList.contains('is-taken') || NEU.tboxOpen()) return;
    hotdog.classList.add('is-taken');
    var c = document.getElementById('w3Cue'); if (c) c.remove();
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (NEU.juice) NEU.juice.hit('small');
    NEU.save.flag('bye_cut', 1);
    NEU.act4.install(); NEU.act4.ending();
    setTimeout(function () { hotdog.hidden = true; }, 400);
  });

  function loop(now) {
    requestAnimationFrame(loop);
    now = now || performance.now();
    var dt = Math.min(0.05, (now - slast) / 1000); slast = now;
    if (kstate !== dbgKLast) { dbgTalk('key.kstate', dbgKLast + ' -> ' + kstate); dbgKLast = kstate; }
    if (state !== dbgSLast) { dbgTalk('sword.state', dbgSLast + ' -> ' + state); dbgSLast = state; }

    /* The key runs its own physics independent of the sword's state —
       by the time it exists the sword is gone, and it has to keep
       falling whether or not sans is on screen. */
    if (kstate !== 'off' && kel) keyStep(now);
    keyFx(now);
    sway(dt);
    homecoming(now);

    if (moonFly && NEU.stars && NEU.stars.setMoonDocY) {
      var mk = Math.min(1, (now - moonFly.t) / moonFly.dur);
      var me = 0.5 - Math.cos(mk * Math.PI) / 2;
      NEU.stars.setMoonDocY(moonFly.from + (moonFly.to - moonFly.from) * me);
      if (mk >= 1) moonFly = null;
    }

    if (mended && !stab && NEU.crack && NEU.crack.opened) {
      uncarrySword(); NEU.sword && NEU.sword.hide();
      if (NEU.crackDuel) NEU.crackDuel.sleep();
      mended = false; state = 'broken'; moonTop = false;
      if (NEU.stars && NEU.stars.setMoonDocY) NEU.stars.setMoonDocY(null);
    }
    if ((state === 'away' || state === 'broken') && !hilt && kstate === 'off' && NEU.tvBreakable()) raiseHilt();      // the key on the floor is that same handle: one is enough
    if ((state === 'away' || state === 'here' || state === 'broken') && !hilt && cornerOpen()) raiseMended();

    if (state === 'away' || state === 'here' || state === 'broken') return;
    if (cough) { if (mended) { coughStep(now); return; } cough = null; }

    if (state === 'spawn') {
      var ms = now - spawnT0;
      var cx = innerWidth / 2, cy = innerHeight * 0.44;

      if (ms < SP_HOLD) {                       // present it. hold. be looked at.
        px = cx; py = cy;
        NEU.sword && NEU.sword.setBoost(1.55);
      } else if (ms < SP_DIP) {                 // wind up: dip, decelerating
        var kd = 1 - Math.pow(1 - (ms - SP_HOLD) / (SP_DIP - SP_HOLD), 3);
        px = cx; py = cy + 30 * kd;
        NEU.sword && NEU.sword.setBoost(1.55 - 0.15 * kd);
      } else {                                  // and away
        big = 0.4; flyHome();
        if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
      }
    } else {
      if (state === 'stab') { stabStep(now); if (state !== 'stab' && state !== 'held') return; }
      if (state === 'pull') pullStep(now, dt);
      else if (state === 'stuck' && moon()) {
        out += (slip - out) * (1 - Math.exp(-dt * 22));
        NEU.sword.bury(deep() - out);
        if (NEU.sword.setAim) NEU.sword.setAim(0);
      } else if (mended && state === 'held') {
        var D = NEU.crackDuel;
        if (D) D.step(dt, { x: px, y: py });
        if (D && D.consumeHit && D.consumeHit()) {
          var wcHit = NEU.cubeCrack && NEU.cubeCrack.pos();
          if (wcHit) {
            if (NEU.sword && NEU.sword.setAim) NEU.sword.setAim(0);
            if (NEU.sword && NEU.sword.setTrail) NEU.sword.setTrail(1);
            stab = { t: performance.now() - STAB[0] * 1000, now: performance.now(), deep: 0, hit: false, c: wcHit };
            state = 'stab'; follow(); pose('stab');
            return;
          }
        }
        var dh = D && D.hold ? D.hold() : null;
        if (dh && dh.x != null) {
          px = dh.x; py = dh.y; ox = oy = 0;
          NEU.sword.bury(0);
          if (NEU.sword.setAim) NEU.sword.setAim(dh.spin || 0);
          if (NEU.sword.setTrail) NEU.sword.setTrail(dh.trail || 0);
          sword.classList.toggle('is-duel-near', !!(D && !D.isVolley));
          sword.classList.toggle('is-duel-open', !!(D && D.isVolley));
          NEU.sword && NEU.sword.setScreenPos(px, py);
          return;
        }
        NEU.sword.bury(0);
        if (NEU.sword.setTrail) NEU.sword.setTrail(0);
        if (NEU.sword.setAim) {
          var wc2 = NEU.cubeCrack && NEU.cubeCrack.pos(), aimDeg = 0;
          if (wc2) {
            var wd = Math.hypot(wc2.x - px, wc2.y - py), H0 = innerHeight || 720;
            if (wd < H0 * 0.65) {
              var kAimW = Math.min(1, (H0 * 0.65 - wd) / (H0 * 0.4));
              var toW = Math.atan2(wc2.y - py, wc2.x - px) * 180 / Math.PI + 90;
              var diff = ((toW - (-24) + 540) % 360) - 180;
              aimDeg = diff * kAimW;
            }
          }
          NEU.sword.setAim(aimDeg);
        }
        sword.classList.toggle('is-duel-near', !!(D && D.isNear));
        sword.classList.remove('is-duel-open');
      } else {
        if (NEU.sword && NEU.sword.setAim) NEU.sword.setAim(0);
      }
      var t = spot();
      if (state === 'fly') {
        var k = Math.min(1, (now - ft) / FLY_MS), left = 0.5 + Math.cos(k * Math.PI) / 2;
        px = t.x + ox * left; py = t.y + oy * left;
        if (big) { NEU.sword && NEU.sword.setBoost(1 + big * left); if (k >= 1) big = 0; }
        if (k >= 1) {
          ox = oy = 0;
          if (!moon()) { state = 'stuck'; pose('stuck'); }
          else {                                // it stops short, point first, and goes in
            var q = Math.max(0, Math.min(1, (now - ft - FLY_MS - 80) / 90));
            out = tall() * 1.5 * (1 - q * q);
            NEU.sword.bury(deep() - out);
            if (q >= 1) { state = 'stuck'; pose('moon'); knock(10, 300, 330); NEU.stars.crack(1 + pulls); }
          }
        }
      } else {
        /* critically damped, solved exactly: no overshoot at any frame rate */
        var W = 18, f = Math.exp(-W * dt), cx1 = ovx + W * ox, cy1 = ovy + W * oy;
        ox = (ox + cx1 * dt) * f; ovx = (ovx - W * cx1 * dt) * f;
        oy = (oy + cy1 * dt) * f; ovy = (ovy - W * cy1 * dt) * f;
        if (Math.abs(ox) + Math.abs(oy) < 0.5) ox = oy = ovx = ovy = 0;
        px = t.x + ox; py = t.y + oy;
      }
    }

    NEU.sword && NEU.sword.setScreenPos(px, py);
  }
  requestAnimationFrame(loop);

  function carrySword()   { if (sword) { sword.classList.add('is-carried'); sword.classList.remove('is-wanted'); } }
  function uncarrySword() { if (sword) sword.classList.remove('is-carried', 'is-duel-near', 'is-duel-open'); if (NEU.sword && NEU.sword.setAim) NEU.sword.setAim(0); }

  /* ── the carry, out loud ────────────────────────────────────────
     Three beats, one every five
     seconds, so the walk has a pulse and he is still in the room while
     you carry his sword around it. They are scene timers (later), so
     cancelLater() ends them with the room, and flyHome ends them with
     the carry.

     The middle beat has no line: the page jolts under you instead, which
     is the only one of the three that is not him talking. Rule for the
     whole file, not just here: one line per beat. */
  var BEATS = [
    "you pulled that out of the moon. for me. i'm touched.",
    "",                                       // the jolt, see jolt()
    "still going. i'd offer to help, but i'm comfortable."
  ];
  var beatI = 0, beatOn = false;

  function jolt() {
    /* A 240ms nudge of the page, on the same motion gate as everything
       else: nothing moves for a player who asked for stillness. */
    if (calm() || (NEU.juice && NEU.juice.noShake)) return;
    var root = document.documentElement;
    root.classList.remove('is-jolt');
    void root.offsetWidth;
    root.classList.add('is-jolt');
    setTimeout(function () { root.classList.remove('is-jolt'); }, 260);
  }

  function beatNext() {
    if (!beatOn) return;
    if (beatI >= BEATS.length) { beatOn = false; return; }
    var line = BEATS[beatI++];
    if (line) say([line]); else jolt();
    later(beatNext, 5000);
  }
  function beatsStart() {
    if (beatOn) return;
    beatOn = true; beatI = 0;
    later(beatNext, 5000);
  }
  function beatsStop() { beatOn = false; }

  function launchMoonToTop() {
    beatsStop();
    uncarrySword();
    grabId = null; grabTap = false;
    var m = moon();
    var fromDocY = (m ? m.y : innerHeight * 0.35) + (window.scrollY || window.pageYOffset || 0);
    var toDocY = Math.round(innerHeight * 0.30);
    moonTop = true;
    moonFly = { from: fromDocY, to: toDocY, t: performance.now(), dur: Math.max(FLY_MS, Math.min(1400, Math.round(Math.abs(fromDocY - toDocY) * 0.5))) };
    NEU.stars && NEU.stars.setMoonDocY && NEU.stars.setMoonDocY(fromDocY);
    state = 'stuck'; out = 0; slip = 0;
    follow();
    pose('moon');
    NEU.sword && NEU.sword.bury(deep());
    if (pulls === 1) say(["whoops. took the moon with it."]);
  }

  function flyHome() {
    if (mended) { putDown(); return; }         // the moon is not its home any more
    beatsStop();
    uncarrySword();
    if (NEU.crackDuel) NEU.crackDuel.sleep();
    leftAt = null; slip = 0;
    moonTop = false; moonFly = null;
    NEU.stars && NEU.stars.setMoonDocY && NEU.stars.setMoonDocY(null);
    var m = moon();
    out = m ? tall() * 1.5 : 0;
    state = 'fly'; ft = performance.now();
    follow();
    NEU.sword && NEU.sword.setPose('fly', m ? 'moon' : 'stuck');
  }

  /* Let go where he can't be hit: it stays where you put it. */
  function putDown() {
    beatsStop();
    uncarrySword();
    if (NEU.crackDuel) NEU.crackDuel.sleep();
    leftAt = { x: px / innerWidth, y: Math.min(py + scrollY, docH() - 60) };
    state = 'stuck';
    follow();
    pose('stuck');
    if (mended) { sword.classList.add('is-wanted'); NEU.crack.cue('your broken sword is where you put it down.'); }
  }

  /* The handle is one thing. While it is the sword, no key lies about. */
  function stowKey() {
    if (kstate === 'held' || kstate === 'carry') uncarryKey();
    kstate = 'off'; if (kel) kel.hidden = true;
  }

  /* The hilt, once he has told you to put it through the TV. It lands
     in the stuck state, so pickup, carry and fly-home are the sword's
     own. hideHilt puts it away again when the TV breaks. */
  function raiseHilt() {
    hilt = true; state = 'stuck'; ox = oy = 0;
    if (NEU.sword) { NEU.sword.setHilt(true); pose('stuck'); NEU.sword.show(); }
  }
  function hideHilt() {
    if (!hilt) return;
    hilt = false; state = 'broken';
    uncarrySword();
    NEU.sword && NEU.sword.hide();
  }

  /* ── the cube's corner ────────────────────────────────────────────
     The corner of the glass has split and something in it is alive. The
     handle went through the television and came back out when the set was
     made whole: it lies beside it, at the foot of the page, and you carry it
     all the way up. Three hits; the third time the cube keeps it. */
  function besideTV() {
    var r = tvEl && !tvEl.hidden && tvEl.getBoundingClientRect();
    return { x: r && r.width ? (r.left - 34) / innerWidth : 0.86, y: docH() - 60, tv: true };
  }
  function cornerOpen() { var C = NEU.crack; return !!(C && C.armed && !C.opened && NEU.cubeCrack); }
  function raiseMended() {
    mended = true; leftAt = besideTV(); state = 'stuck'; out = slip = 0; stowKey();
    sword.classList.add('is-wanted');
    sword.setAttribute('aria-label', 'the broken sword, beside the television. press Enter to pick it up, then Enter again at the top of the page to throw it at the bleeding corner of the cube');
    NEU.sword.setHilt(true, NEU.crack.clicks > 0); NEU.sword.bury(0); pose('stuck');
    ox = oy = ovx = ovy = 0;
    if (tvEl && !tvEl.hidden && !calm() && !NEU.crack.clicks && !(NEU.save && NEU.save.flagged('hilt_out'))) { cough = { t: 0, n: 0 }; NEU.sword.hide(); return; }
    if (NEU.save) NEU.save.flag('hilt_out', 1);
    NEU.sword.show(); NEU.sword.materialise();
  }
  /* The set gives the handle back, once, and it waits until you are there to
     see it: two coughs, a swell, and out it comes, end over end, to the floor. */
  var cough = null, SPIT = 1240, HOPS = [[620, 150], [230, 30], [130, 9]];      /* ms and px high: the throw and two bounces */
  function coughStep(now) {
    var r = tvEl.getBoundingClientRect(), img = tvEl.querySelector('img');
    if (!cough.t) {
      if (!document.body.classList.contains('is-ready') || sceneMounted() || NEU.tboxOpen() || document.querySelector('.alpha:not([hidden])') || r.top < 0 || r.top + 60 > innerHeight) { cough.at = now; return; }
      if (now - (cough.at || now) < 450) return;       /* let the page come to rest first */
      cough.t = now;
    }
    var t = now - cough.t, hack = function (a) { return t > a && t < a + 280 ? Math.sin((t - a) / 280 * Math.PI) : 0; }, h = hack(0) + hack(520), swell = t > 900 && t < SPIT ? (t - 900) / (SPIT - 900) : 0, kick = t >= SPIT ? Math.exp(-(t - SPIT) / 90) : 0;
    var step = (t < 20 ? 0 : t < 540 ? 1 : t < SPIT ? 2 : 3);
    if (step > cough.n) {
      cough.n = step;
      if (NEU.sfx) { if (step < 3) NEU.sfx.locked && NEU.sfx.locked(); else NEU.sfx.whoosh && NEU.sfx.whoosh(); }
      if (step === 3) { NEU.sword.show(); NEU.sword.setPose('stuck'); if (NEU.save) NEU.save.flag('hilt_out', 1); if (NEU.juice) NEU.juice.hit('small'); }
    }
    tvEl.classList.toggle('is-cough', h > 0.15 || swell > 0 || kick > 0.2);
    if (img) img.style.transform = 'translate(' + Math.round((h * 5 + swell * 3) * Math.sin(t * 0.09) + kick * 9) + 'px,' + Math.round(-h * 7) + 'px) scale(' + (1 + h * 0.06 + swell * 0.16 - kick * 0.12).toFixed(3) + ',' + (1 - h * 0.08 + swell * 0.1 + kick * 0.14).toFixed(3) + ')';
    if (t < SPIT) return;
    var k = t - SPIT, i = 0, to = homeScreen(), from = { x: r.left + r.width * 0.42, y: r.top + 30 };
    while (i < HOPS.length && k >= HOPS[i][0]) { k -= HOPS[i][0]; i++; if (i > (cough.hop || 0)) { cough.hop = i; if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); } }
    if (i >= HOPS.length) { if (img) img.style.transform = ''; tvEl.classList.remove('is-cough'); cough = null; ox = oy = 0; NEU.sword.setBoost(1); NEU.sword.setAim(0); return; }
    var q = k / HOPS[i][0], arc = 4 * q * (1 - q) * HOPS[i][1];
    px = i ? to.x : from.x + (to.x - from.x) * q;
    py = (i ? to.y : from.y + (to.y - from.y) * q * q) - arc;
    NEU.sword.setBoost(i ? 1 : Math.min(1, 0.3 + q * 1.6));
    NEU.sword.setAim(i ? (i === 1 ? 16 : -6) * Math.sin(q * Math.PI) : -540 * (1 - q));
    NEU.sword.setScreenPos(px, py);
  }
  var STAB = [0.17, 0.24, 0.52, 0.68];      // seconds: drawn back, in to here, held till, out again
  /* where the sword is for a point `deep` px past the corner; it comes from outside, up and to the left */
  function stabAt() {
    var c = (NEU.cubeCrack && NEU.cubeCrack.pos()) || stab.c, d = tall() * (0.5 + GRIP) - stab.deep, k = Math.SQRT1_2;
    stab.c = c;
    return { x: c.x + k * d, y: c.y + k * d - tall() * GRIP };
  }
  function stabStep(now) {
    if (NEU.juice && NEU.juice.frozen()) stab.t += now - stab.now;      /* hit-stop holds the blade in the glass */
    stab.now = now;
    if (NEU.crackDuel && NEU.crackDuel.redraw) NEU.crackDuel.redraw();
    var t = (now - stab.t) / 1000, H = tall();
    if (NEU.sword.setTrail) NEU.sword.setTrail(t >= STAB[0] && t < STAB[1] ? 1 : 0);
    if (t < STAB[0]) stab.deep = -H * 0.5 * (1 - Math.pow(1 - t / STAB[0], 2));
    else if (t < STAB[1]) stab.deep = H * (-0.5 + 1.0 * Math.pow((t - STAB[0]) / (STAB[1] - STAB[0]), 2));
    else {
      if (!stab.hit) { stab.hit = true; NEU.crack.hit(); NEU.sword.setHilt(true, true); if (NEU.crack.opened) sword.classList.add('is-taken'); if (NEU.sfx && NEU.sfx.hit) NEU.sfx.hit(1); }
      var last = NEU.crack.opened;
      if (last) {                            /* it closes on the blade and takes it */
        stab.deep = H * (0.5 + 0.6 * Math.min(1, (t - STAB[1]) / 0.3));
        if (t > STAB[1] + 0.34) { if (NEU.sword.setTrail) NEU.sword.setTrail(0); NEU.sword.bury(0); NEU.sword.hide(); sword.classList.remove('is-taken', 'is-duel-near', 'is-duel-open'); stab = null; mended = false; state = 'broken'; moonTop = false; if (NEU.stars.setMoonDocY) NEU.stars.setMoonDocY(null); return; }
      } else stab.deep = t < STAB[2] ? H * (0.5 + (calm() ? 0 : 0.02 * Math.sin(t * 90))) : H * 0.5 * (1 - (t - STAB[2]) / (STAB[3] - STAB[2]));
    }
    var lastNow = NEU.crack.opened;
    NEU.sword.bury(Math.max(0, stab.deep), stab.hit && !lastNow && !calm() ? Math.sin(t * 60) * 5 : 0);
    if (t >= STAB[3] && !lastNow) { if (NEU.sword.setTrail) NEU.sword.setTrail(0); NEU.sword.bury(0); stab = null; state = 'held'; follow(); pose('held'); grabTap = true; carrySword(); }
  }
  /* let go over something while it is for the corner: throw the broken sword or volley his parry! */
  function attemptCorner(x, y) {
    var Q = NEU.cubeCrack, c = Q && Q.pos(), D = NEU.crackDuel;
    if (D && D.throwAt) {
      if (!cornerOpen()) return;
      /* Mid-rally (flying / parrying / returning / volley window): clicking anywhere volleys it back! */
      if (D.phase !== 'idle' && D.phase !== 'sleep') {
        D.throwAt(px, py);
        grabTap = true; carrySword(); return;
      }                                                          /* a throw from here on has to land: the cube will not stand still */
      if (!c && Q && Q.over(x, y)) { NEU.crack.say('the bleeding side is turned away.'); grabTap = true; carrySword(); return; }
      if (c && (Math.hypot(x - c.x, y - c.y) < innerHeight * 0.45 || (Q && Q.over(x, y)))) {
        D.throwAt(px, py, x, y);
        grabTap = true; carrySword(); return;
      }
      putDown();
      return;
    }
    if (c && Math.hypot(x - c.x, y - c.y) < c.r * 1.6) {
      if (!cornerOpen()) return;
      if (NEU.sword && NEU.sword.setAim) NEU.sword.setAim(0);
      stab = { t: performance.now(), now: performance.now(), deep: 0, hit: false, c: c }; state = 'stab'; follow(); pose('stab');
      if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
      return;
    }
    if (Q && !c && Q.over(x, y)) { NEU.crack.say('the bleeding side is turned away.'); grabTap = true; carrySword(); return; }
    if (Q && Q.over(x, y)) {                 /* whole glass: it rings and stays in your hand */
      if (NEU.squashCube) NEU.squashCube();
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      NEU.crack.say('glass. it has to be the corner that is bleeding.');
      grabTap = true; carrySword(); return;
    }
    putDown();
  }

  /* ── he comes and goes with the scroll ──────────────────────────
     This used to be gated on state, which was the bug: the moment you
     picked the sword up the observer stopped hiding him, so he stayed
     pinned in the corner for the whole trip up the page. He now leaves
     whenever the contact section leaves, regardless of what you are
     carrying — which is the entire point of the errand. Go up for the
     sword and he is gone; come back down and he is there again.

     hideT holds the `hidden` attribute back until the fade has
     actually finished. Set it immediately and display:none lands on
     the first frame, so the transition never gets to render. */
  var hideT = null;
  var onScreen = false;          // is the contact section in view right now

  function showSans() {
    onScreen = true;
    /* The sleep is queued rather than immediate — see goToSleep. If it
       is still pending when you come back, do the swap NOW, while he is
       still behind the `hidden` attribute, so what fades in is the pile
       of blankets rather than him popping out of existence. */
    if (wantSleep && !asleep) goToSleep();
    if (asleep) { maybeSwitch(); tvState(); return; }
    clearTimeout(hideT);
    sans.hidden = false;
    if (NEU.stars && NEU.stars.layoutSecret) NEU.stars.layoutSecret();
    requestAnimationFrame(function () { sans.classList.add('is-in'); });
    if (state === 'away') state = 'here';
    if (NEU.quest) NEU.quest.mark('sans');
  }
  function hideSans() {
    onScreen = false;
    shutUp();
    clearTimeout(hideT);
    sans.classList.remove('is-in');
    hideT = setTimeout(function () { sans.hidden = true; if (NEU.stars && NEU.stars.layoutSecret) NEU.stars.layoutSecret(); trySleep(); }, 300);
  }

  /* The foot of the page: the last third of a screen before the end. He and
     the ground he stands on (stars.js reads is-foot) come and go together. */
  function atFoot(on) { document.body.classList.toggle('is-foot', on); if (on) showSans(); else hideSans(); }
  var contact = document.getElementById('contact');
  if (contact && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { atFoot(es[es.length - 1].isIntersecting); }, { rootMargin: '0px 0px -67% 0px' }).observe(contact);
  } else atFoot(true);

  /* ── click sans ─────────────────────────────────────────────────*/
  /* stars.js places the hidden sky star by his sleeve and calls this on click. */
  if (NEU.stars) NEU.stars.onSecret = function () {
    if (NEU.save && NEU.save.flagged && NEU.save.flagged('act1:star')) {
      say(['the tiny star is still there. it does not need anything.']);
      return;
    }
    if (NEU.save && NEU.save.flag) NEU.save.flag('act1:star', 1);
    say(['the little star was tucked behind his sleeve.',
         'it is warm. somebody left it here for you.']);
  };

  btn.addEventListener('click', function () {
    /* Feeding him beats everything else he might have to say. */
    if (hasFood) { summonDog(); return; }
    if (state === 'broken') {
      if (dogOut) say(["he's not going anywhere either."]);
      else {
        var idleIdx = idleSpin % IDLE_LINES.length;
        idleSpin++;
        dbgTalk('talk.idle', 'idx=' + idleIdx);
        say([IDLE_LINES[idleIdx]]);
      }
      return;
    }
    if (state === 'here') {
      say(GREET, 'sans', ['talk', 'arrow', 'talk']);
      px = innerWidth / 2; py = innerHeight * 0.44;
      NEU.sword && NEU.sword.show();
      NEU.sword && NEU.sword.materialise();
      pose('spawn');
      state = 'spawn'; spawnT0 = performance.now();
    } else if (!hilt && (state === 'stuck' || state === 'fly')) {
      say([leftAt ? "it's where you left it. i'm not going to get it for you." : "it's in the moon. i'm not going to pull it out for you."]);
    }
  });

  /* ── pick it up ─────────────────────────────────────────────────*/
  function overSans(x, y) {
    if (!sans.classList.contains('is-in')) return false;   /* P0-7: hidden attr now stays set for music.pick() */
    var r = sans.getBoundingClientRect();
    var m = 14;                                   // a little forgiveness
    return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
  }

  function pickUp(at) {
    state = 'held'; grip = at;
    follow();
    pose('held');
    tellCarry('sword');
    if (mended) { NEU.crack.cue('take it up to the cube. it is a long way.'); return; }
    if (sans && !hilt) sans.classList.add('is-armed');
    paintPips();
    beatsStart();
  }

  sword.addEventListener('pointerdown', function (e) {
    e.preventDefault();                       // a click must not focus it, or Z for the next line would also drop it
    if (state !== 'stuck' || cough) return;
    grabId = e.pointerId; grabTap = tapCarry(e);
    if ((!grabTap || moon()) && sword.setPointerCapture) sword.setPointerCapture(e.pointerId);
    if (moon()) { grab(e); return; }
    pickUp({ x: e.clientX, y: e.clientY });
    if (mended) { grabTap = true; carrySword(); }      // it stays in hand while you scroll
  });

  /* A finger that is no longer on the sword is scrolling the page; a mouse
     always leads it. */
  addEventListener('pointermove', function (e) {
    if (state === 'pull' && e.pointerId === grabId) { tug.mx = e.clientX; tug.my = e.clientY; return; }
    if (state !== 'held' || (grabId === null && tapCarry(e))) return;
    if (e.movementX === 0 && e.movementY === 0) return;      // the page moved, not the mouse
    grip = { x: e.clientX, y: e.clientY };
  }, { passive: true });

  /* A hit lands on him, not just near him. The class is the page's own
     shake, so it obeys the same switch as the canvas one — it used to
     run regardless of the setting, which made "reduce screen shake" a
     promise the loudest part of the page did not keep. */
  function shake() {
    if (calm() || (NEU.juice && NEU.juice.noShake)) return;
    sans.classList.remove('is-hit');
    void sans.offsetWidth;
    sans.classList.add('is-hit');
    setTimeout(function () { sans.classList.remove('is-hit'); }, 380);
  }

  /* ── the break ──────────────────────────────────────────────────
     He runs out of things to say and takes the sword off you. The
     blade half spins away and fades; the hilt stays, and the hilt IS
     the key — pommel for the bow, grip for the shaft, guard and the
     snapped stub for the bit. That is why the break is drawn just
     above the guard rather than through it. */
  /* ── the key, as an object with weight ──────────────────────────
     Not an inventory entry. It lands to his left, falls, bounces once
     or twice and stays where it stops — and if you drop it halfway up
     the page it stays THERE, because a thing with mass does not
     politely return to your hand.

     The door is opened by throwing it, not by clicking: pick it up,
     carry it to the hero, and flick. Velocity comes from the last
     ~90ms of pointer travel rather than from the release point alone,
     so a fast flick reads as fast even if the pointer barely moved on
     the final frame — sampling one frame gives wildly noisy speeds.

     Screen space throughout, matching the sword. The element is fixed
     and moved only by transform, so none of this causes layout. */
  var hasKey = false;
  var chip = document.getElementById('keyChip');
  var kel  = document.getElementById('keyObj');
  var fxEl = document.createElement('canvas'); fxEl.className = 'keyfx'; fxEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(fxEl);
  var fxDirty = false, fxFlash = null, fxSpark = [];

  var kstate = 'off';                    // off | fall | rest | held | carry | thrown
  var kIdle = false;                     // mirrors the is-idle class, so it is toggled only on change
  /* kx is a screen x (there is no horizontal scroll) but ky is a
     DOCUMENT y — the key falls to the bottom of the PAGE, not the
     bottom of the viewport, so it keeps falling past the fold and
     comes to rest on the last pixel of the document. Screen position
     is ky - scrollY, applied only at draw time. */
  var kx = 0, ky = 0, kvx = 0, kvy = 0, krot = 0, kRest = 90, klast = 0;
  var kGrabId = null, kGrabTap = false, kGrabX = 0, kGrabY = 0, kFromCarry = false;
  var kAim = null;   /* keyboard aim (screen px) while carrying the key; null = rides the hand */
  var TAP_SLOP = 10;                    // px of travel before a tap is a flick
  function docH() {
    var b = document.body, e = document.documentElement;
    return Math.max(b.scrollHeight, e.scrollHeight, e.offsetHeight);
  }
  var GRAV = 2400, FLOOR = 46, WALL = 26;
  var THROW_MIN = 950;                   // px/s before it counts as "with force"
  var sansHits = 0;
  var trk = [];

  /* Throw velocity from the recent pointer samples. Shared by the throw
     itself (pointerup) and the speed ring drawn while the key is held. */
  function heldVel(now, x, y) {
    var a = null;
    for (var i = trk.length - 1; i >= 0; i--) {
      if (now - trk[i].t > 90) break;
      a = trk[i];
    }
    if (!a || now - a.t <= 8) return { vx: 0, vy: 0 };
    var dt = (now - a.t) / 1000;
    return { vx: (x - a.x) / dt, vy: (y - a.y) / dt };
  }

  var keyGfx: any = null, keyGlowSprite: any = null, keyGlowTex: any = null;
  function ensureKeyGlow(pg) {
    if (keyGlowTex && !keyGlowTex.destroyed) return keyGlowTex;
    var c = document.createElement('canvas');
    c.width = c.height = 96;
    var g = c.getContext('2d');
    if (g && g.createRadialGradient) {
      var gr = g.createRadialGradient(48, 48, 18, 48, 48, 42);
      gr.addColorStop(0, 'rgba(124,224,124,0)');
      gr.addColorStop(0.417, 'rgba(124,224,124,0.35)');
      gr.addColorStop(0.5, 'rgba(124,224,124,0.65)');
      gr.addColorStop(0.583, 'rgba(124,224,124,0.35)');
      gr.addColorStop(1, 'rgba(124,224,124,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 96, 96);
    }
    keyGlowTex = new pg.pixi.Texture({ source: new pg.pixi.CanvasSource({ resource: c }) });
    return keyGlowTex;
  }
  function ensureKeyStage(pg) {
    var stage = pg.stage('keyfx');
    if (!keyGfx || keyGfx.destroyed || keyGfx.parent !== stage ||
        !keyGlowSprite || keyGlowSprite.destroyed || keyGlowSprite.parent !== stage) {
      stage.removeChildren();
      keyGlowSprite = new pg.pixi.Sprite(ensureKeyGlow(pg));
      keyGlowSprite.anchor.set(0.5);
      keyGlowSprite.visible = false;
      keyGfx = new pg.pixi.Graphics();
      stage.addChild(keyGlowSprite);
      stage.addChild(keyGfx);
    }
  }

  function keyFxPixi(now, pg) {
    ensureKeyStage(pg);
    keyGfx.clear();
    keyGlowSprite.visible = false;
    fxDirty = true;

    var d = !doorOpened && NEU.doorScreenPos ? NEU.doorScreenPos() : null;
    var t = (now % 1100) / 1100; var sy = ky - scrollY;
    var pn = performance.now();

    /* (a) beacon: the door is the target while the key is in play */
    if (d && kstate !== 'off') {
      keyGfx.beginPath().circle(d.x, d.y, d.r + 4).stroke({ color: 0xffd86b, width: 2, alpha: 0.35 });
      if (!calm()) {
        keyGfx.beginPath().circle(d.x, d.y, d.r + 4 + 18 * t).stroke({ color: 0xffd86b, width: 3, alpha: 0.85 * (1 - t) });
      }
    }

    /* (b) turn hint: door faces away, so draw a dashed arrow over the cube */
    if (!d && !doorOpened && (kstate === 'held' || kstate === 'carry') && NEU.heroT >= 0.25) {
      var gl = document.getElementById('glassCanvas');
      var r = gl ? gl.getBoundingClientRect() : null;
      if (r && r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight) {
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var R = 0.32 * Math.min(r.width, r.height);
        var a0 = -0.15 * Math.PI;
        var a1 = -0.85 * Math.PI;
        var px = cx + R * Math.cos(a1), py = cy + R * Math.sin(a1);
        var tx = Math.sin(a1), ty = -Math.cos(a1);
        var nx = Math.cos(a1), ny = Math.sin(a1);
        var totalLen = R * (a0 - a1);
        var dashStep = 12, dashLen = 6;
        var phase = ((now / 40) % dashStep + dashStep) % dashStep;
        for (var ds = phase - dashStep; ds < totalLen; ds += dashStep) {
          var s0 = Math.max(0, ds);
          var s1 = Math.min(totalLen, ds + dashLen);
          if (s1 <= s0) continue;
          keyGfx.beginPath().arc(cx, cy, R, a0 - s0 / R, a0 - s1 / R, true)
            .stroke({ color: 0xffd86b, width: 3, alpha: 0.6 });
        }
        keyGfx.beginPath()
          .moveTo(px + tx * 12, py + ty * 12)
          .lineTo(px + nx * 6, py + ny * 6)
          .lineTo(px - nx * 6, py - ny * 6)
          .closePath()
          .fill({ color: 0xffd86b, alpha: 0.6 });
      }
    }

    /* (c) speed ring, and the trajectory preview once the throw has force */
    if (kstate === 'held') {
      var v = heldVel(pn, kx, ky);
      var sp = Math.hypot(v.vx, v.vy);
      var k = Math.min(1, sp / THROW_MIN);
      var col = k >= 1 ? '#7CE07C' : k > 0.44 ? '#C9A227' : '#8A8578';
      if (k >= 1) {
        keyGlowSprite.position.set(kx, sy);
        keyGlowSprite.visible = true;
        keyGfx.beginPath().circle(kx, sy, 30).stroke({ color: col, width: 4 });
      } else if (k > 0) {
        keyGfx.beginPath().arc(kx, sy, 30, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * k)
          .stroke({ color: col, width: 4 });
      }

      if (sp > 420) {
        var x = kx, y = sy, vx = v.vx, vy = v.vy;
        var xs = [], ys = [], hit = false;
        for (var i = 0; i < 16; i++) {
          vy += GRAV / 30;
          var nxp = x + vx / 30, nyp = y + vy / 30;
          if (d && segDist(x, y, nxp, nyp, d.x, d.y) <= d.r + 20) hit = true;
          x = nxp; y = nyp;
          if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) break;
          xs.push(x); ys.push(y);
        }
        var dc = hit ? '#FFD86B' : col;
        for (var j = 0; j < xs.length; j++) {
          keyGfx.rect(xs[j] - 1.5, ys[j] - 1.5, 3, 3).fill({ color: dc, alpha: 0.9 - 0.7 * j / 15 });
        }
        if (hit && d && !calm()) {
          keyGfx.beginPath().circle(d.x, d.y, d.r + 4 + 18 * t)
            .stroke({ color: 0xffd86b, width: 3, alpha: Math.min(1, 1.7 * (1 - t)) });
        }
      }
    }

    /* (d) sparkles while the key is near the door */
    if (d && kstate !== 'off' && Math.hypot(kx - d.x, sy - d.y) < 260 &&
        !calm() && !(NEU.juice && NEU.juice.noParticles) && fxSpark.length < 40) {
      var ang = Math.random() * Math.PI * 2;
      fxSpark.push({ x: d.x + Math.cos(ang) * d.r, y: d.y + Math.sin(ang) * d.r, vy: -30, life: 0.5 });
    }
    for (var s = fxSpark.length - 1; s >= 0; s--) {
      var p = fxSpark[s];
      keyGfx.rect(p.x, p.y, 2, 2).fill({ color: 0xffe9a8, alpha: Math.max(0, p.life / 0.5) });
      p.life -= 1 / 60; p.y += p.vy / 60;
      if (p.life <= 0) fxSpark.splice(s, 1);
    }

    /* (e) impact flash: red for a slow touch, gold for a landed blow */
    if (fxFlash) {
      var e = (pn - fxFlash.t) / 380;
      if (e >= 1) fxFlash = null;
      else {
        keyGfx.beginPath().circle(fxFlash.x, fxFlash.y, fxFlash.r + 30 * e)
          .stroke({ color: fxFlash.c, width: 5, alpha: 1 - e });
      }
    }

    pg.render('keyfx');
  }

  /* One overlay canvas for everything the key does on screen. Early-outs
     with no draw calls while there is nothing to show. */
  function keyFx(now) {
    var pg = pageGfx();
    if (!pg) { dbgFx(false); return; }
    if (fxEl.width !== innerWidth || fxEl.height !== innerHeight) {
      fxEl.width = innerWidth; fxEl.height = innerHeight; fxDirty = false;
    }
    /* sceneMounted folds into live: while a scene is up (dark walk on this
       page) the overlay must still clear its last frame once, not freeze
       the drag rings on screen for the whole scene. */
    var live = !sceneMounted() && (hasKey && (kstate === 'held' || kstate === 'carry' || kstate === 'thrown' || kstate === 'fall') || fxFlash || fxSpark.length);
    dbgFx(!!live);
    if (!live) {
      if (fxDirty) {
        if (pg) {
          ensureKeyStage(pg);
          keyGfx.clear();
          keyGlowSprite.visible = false;
          pg.render('keyfx');
        }
        fxDirty = false;
      }
      return;
    }
    keyFxPixi(now, pg);
  }

  function keyStep(now) {
    var dt = Math.min(0.033, (now - klast) / 1000); klast = now;

    if (kstate === 'held') {
      krot += (0 - krot) * 0.2;          // held upright, ready to throw
    } else if (kstate === 'carry') {
      /* ky stays a DOCUMENT coordinate but is rebuilt from scrollY every
         frame, so the key holds still ON SCREEN while the page moves under
         it. That is the whole fix: a carried key used to keep its document
         y and slide away the moment you scrolled. The draw below already
         subtracts scrollY, so nothing else changes. */
      if (kAim) { kx = kAim.x; ky = scrollY + kAim.y; }
      else { kx = handX(); ky = scrollY + handY(); }
      krot += (0 - krot) * 0.2;
      kvx = 0; kvy = 0;
    } else if (kstate === 'rest') {
      krot += (kRest - krot) * 0.14;     // settles onto its side
    } else {
      var fromX = kx, fromY = ky;        // kept for the swept hit test
      kvy += GRAV * dt;
      kx  += kvx * dt;
      ky  += kvy * dt;
      krot += kvx * dt * 0.85;           // spin follows travel, so it tumbles

      var fy = docH() - FLOOR;            // bottom of the PAGE
      if (ky >= fy) {
        ky = fy;
        kvy = -kvy * 0.30;               // a dead-ish bounce; it is a lump of metal
        kvx *= 0.68;
        if (Math.abs(kvy) < 70) {
          kvy = 0; kvx = 0; kstate = 'rest';
          kRest = Math.round((krot - 90) / 360) * 360 + 90;   // lie down the short way
        }
      }
      if (kx < WALL) { kx = WALL; kvx = -kvx * 0.5; }
      if (kx > innerWidth - WALL) { kx = innerWidth - WALL; kvx = -kvx * 0.5; }

      /* Follow it down.

         The floor is the bottom of the DOCUMENT, and from where sans
         stands that can be several hundred pixels below the viewport
         edge — so the key dropped straight past the fold, landed out
         of sight, and only turned up if you happened to scroll to the
         very bottom later. That was the whole of "it doesn't display
         at first" AND "it gets stuck": you never saw it fall, so the
         fall looked like it never happened.

         Only on the initial drop, and only downward. A throw is aimed,
         and yanking the page around mid-throw would be hostile.
         `behavior: 'instant'` matters — html has scroll-behavior:
         smooth, and a smooth scroll would lag a frame behind the key
         every step and turn the follow into a rubber band. */
      if (kstate === 'fall') {
        var edge = scrollY + innerHeight - 96;
        if (ky > edge) {
          try { window.scrollTo({ top: ky - innerHeight + 96, behavior: 'instant' }); }
          catch (e) { window.scrollTo(0, ky - innerHeight + 96); }
        }
      }

      if (kstate === 'thrown') keyHit(fromX, fromY);
    }

    var wantIdle = kstate === 'rest' && (!doorOpened || NEU.tvBreakable());      // it shines while there is something to throw it at
    if (wantIdle !== kIdle) { kIdle = wantIdle; kel.classList.toggle('is-idle', kIdle); }

    kel.style.transform = 'translate3d(' + Math.round(kx) + 'px,' +
                          Math.round(ky - scrollY) + 'px,0) translate(-50%,-50%) rotate(' +
                          krot.toFixed(1) + 'deg)';
  }

  /* A hit only counts against a door you can actually see — doorScreenPos
     returns null when the hero has scrolled away or the door is facing
     into the page. So you have to carry it up AND turn the cube. */
  /* Distance from a point to a line SEGMENT, not to the infinite line —
     clamping t to [0,1] is what keeps it to the span actually
     travelled this frame. */
  function segDist(ax, ay, bx, by, cx, cy) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(cx - ax, cy - ay);
    var t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / l2));
    return Math.hypot(cx - (ax + t * dx), cy - (ay + t * dy));
  }

  /* Where the television is ON SCREEN, so a thrown key can be tested
     against it — the same contract as NEU.doorScreenPos. Returns null
     when there is nothing to hit: it is hidden, it has no box yet, or
     it is not breakable, which means the throw only counts once he has
     actually told you to make it. */
  function tvScreenPos() {
    if (!tvEl || tvEl.hidden) return null;
    if (!NEU.tvBreakable()) return null;
    var r = tvEl.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2,
             r: Math.max(30, r.height * 0.5) };
  }

  /* SWEPT, not point-in-circle. A hard throw covers more ground in a
     single frame than the target is wide — 6000px/s at 60fps is 100px
     per step against a ~70px target — so testing only where the key
     ENDED UP lets a good throw tunnel clean through. Testing the
     segment it crossed is the difference between the mechanic
     working and it silently failing on exactly the hardest throws,
     which are the ones the player is most sure they got right.
     Targets report SCREEN positions while the key lives in document
     space, hence t.y + scrollY. */
  function sweptInto(fromX, fromY, t, toX?, toY?) {
    if (toX === undefined) { toX = kx; toY = ky; }
    return segDist(fromX, fromY, toX, toY, t.x, t.y + scrollY) <= t.r + 20;
  }

  /* Everything a landed blow shares across targets: the speed gate,
     the once-only nag, the cooldown and the bounce. */
  function landBlow(tgt) {
    if (Math.hypot(kvx, kvy) < THROW_MIN) {
      fxFlash = { x: tgt.x, y: tgt.y, r: tgt.r, c: '#C2405F', t: performance.now() };
      if (!keyHit.nagged) { keyHit.nagged = true; say(["put some shoulder into it."]); }
      return false;
    }

    /* A short cooldown, because a hit reflects the key rather than
       removing it — without this the next frame is still inside the
       target's radius and the effect refires every frame.

       The `keyHit.at &&` guard is load-bearing. Defaulting the
       timestamp to 0 and comparing against it means the cooldown is
       "active" for the first 900ms of page life, so a throw made in
       that window is silently swallowed. By hand you would never
       notice; through the dev console, where you can be holding the
       key one second after load, it fails every time. Only apply a
       cooldown once there has actually been a hit to cool down from. */
    var nowMs = performance.now();
    if (keyHit.at && nowMs - keyHit.at < 900) return false;
    keyHit.at = nowMs;
    fxFlash = { x: tgt.x, y: tgt.y, r: tgt.r, c: '#FFD86B', t: nowMs };
    /* The key counts its landed blows and escalates with the streak:
       five-plus hits in a row flash orange, the tenth pays off in a red
       'huge'. Textless — the escalation IS the explanation. */
    sansHits++;
    if (sansHits >= 10) {
      if (NEU.juice) NEU.juice.hit('huge', { dx: kvx, dy: kvy, colour: '#FF0000' });
      sansHits = 0;
    } else if (NEU.juice) {
      NEU.juice.hit('large', sansHits >= 5
        ? { dx: kvx, dy: kvy, colour: '#FFAA00' }
        : { dx: kvx, dy: kvy });
    }

    /* The key BOUNCES OFF. It used to be consumed here, and that was
       a dead end: the key vanished, the door had no memory of being
       opened, and once you closed the panel the room was unreachable
       forever. Objects that evaporate on use also make the world feel
       thin — you threw a lump of metal at a door, it should still be
       a lump of metal afterwards. */
    kvx = -kvx * 0.42;
    kvy = -Math.abs(kvy) * 0.42 - 120;
    kstate = 'thrown';

    NEU.sfx && NEU.sfx.snap && NEU.sfx.snap();
    return true;
  }

  function keyHit(fromX, fromY) {
    /* The television is tested FIRST: by now the cube door is long
       open, and its target circle sits right in the flight path of any
       throw aimed at the screen — door-first would eat every blow
       meant for the TV. */
    var tv = tvScreenPos();
    if (tv && sweptInto(fromX, fromY, tv)) {
      if (landBlow(tv) && NEU.breakTV()) stowKey();          // it went in
      return;
    }
    var d = NEU.doorScreenPos && NEU.doorScreenPos();
    if (!d) return;
    /* A hit only counts against a door you can actually see —
       doorScreenPos returns null when the hero has scrolled away or
       the door is facing into the page. So you have to carry it up AND
       turn the cube. */
    if (!sweptInto(fromX, fromY, d)) return;
    if (landBlow(d)) {
      unlockDoor();
      openPanel();
    }
  }

  if (kel) {
    kel.addEventListener('pointerdown', function (e) {
      if (kstate === 'off' || kstate === 'held') return;
      e.preventDefault();
      kGrabId = e.pointerId; kGrabTap = tapCarry(e);
      kGrabX = e.clientX; kGrabY = e.clientY;
      kFromCarry = (kstate === 'carry');
      kstate = 'held'; trk.length = 0; kAim = null; kAim = null;
      kx = e.clientX; ky = e.clientY + scrollY;
      kel.classList.add('is-held');
      kel.setPointerCapture && kel.setPointerCapture(e.pointerId);
    });

    addEventListener('pointermove', function (e) {
      if (kstate !== 'held') return;
      kx = e.clientX; ky = e.clientY + scrollY;
      trk.push({ t: performance.now(), x: kx, y: ky });
      if (trk.length > 8) trk.shift();
    }, { passive: true });

    addEventListener('pointerup', function (e) {
      if (kstate !== 'held') return;
      if (kGrabId !== null && e.pointerId !== kGrabId) return;
      kel.classList.remove('is-held');
      kGrabId = null;
      var now = performance.now();
      var v = heldVel(now, e.clientX, e.clientY + scrollY); kvx = v.vx; kvy = v.vy;
      kx = e.clientX; ky = e.clientY + scrollY;

      /* On a finger, a stationary tap is not a throw — it is picking the
         thing up or putting it down. Anything that actually travelled is a
         throw, even a weak one: a slow drag still earns "put some shoulder
         into it" from keyHit, which is the correct answer to a bad throw. */
      /* A click that did not travel is a tap on any pointer, a mouse
         included: it picks up, or puts down if it was already carried. */
      var moved = Math.hypot(e.clientX - kGrabX, e.clientY - kGrabY);
      if (moved < TAP_SLOP && Math.hypot(kvx, kvy) < THROW_MIN) {
        kvx = 0; kvy = 0;
        if (kFromCarry) { dropKey(); } else { carryKey(); }
        return;
      }
      uncarryKey();
      kstate = 'thrown'; keyHit.nagged = false;
      if (Math.hypot(kvx, kvy) > 420 && NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
    });

    /* Keyboard: Enter or Z picks the key up, the next one puts it down. */
    kel.tabIndex = 0;
    kel.setAttribute('role', 'button');
    kel.setAttribute('aria-label', 'the key. press Enter to pick it up, arrow keys to aim, Enter again to throw it');
    kel.removeAttribute('aria-hidden');
    kel.addEventListener('keydown', function (e) {
      if (!carryKeyPressed(e)) return;
      e.preventDefault();
      if (kstate === 'carry') { if (kAim) kbThrowKey(); else dropKey(); }
      else if (kstate !== 'off' && kstate !== 'held') carryKey();
    });

    /* Keyboard aim for the carried key: arrows/WASD walk the aim point the
       key rides at, exactly where a held pointer drag would put it. */
    addEventListener('keydown', function (e) {
      if (kstate !== 'carry' || aimTyping(e)) return;
      var d = aimDirOf(e); if (!d) return;
      e.preventDefault();
      if (!kAim) kAim = { x: handX(), y: handY() };
      aimStepTo(kAim, d);
    });

    /* A carried key lets the page scroll through it (css: .keyobj.is-carried),
       so a swipe that starts on it ends here instead of in pointerup. Put it
       back in the hand; anything else that gets cancelled just drops. */
    addEventListener('pointercancel', function (e) {
      if (kstate !== 'held') return;
      if (kGrabId !== null && e.pointerId !== kGrabId) return;
      kel.classList.remove('is-held');
      kGrabId = null;
      kvx = 0; kvy = 0;
      if (kFromCarry) { kstate = 'carry'; return; }
      kstate = 'thrown';
    });
  }

  function carryKey() {
    kAim = null; kFromCarry = true;
    kstate = 'carry';
    if (kel) kel.classList.add('is-carried');
    showChip(chip, true);       /* the chip is the standing "in hand" tell */
    tellCarry('key');
  }
  /* Keyboard flick (P2-9): no pointer velocity to sample, so the aim
     offset from the hand IS the flick — direction hand->aim at flick
     speed, through the same thrown/keyHit path as a pointer release. */
  function kbThrowKey() {
    var dx = kAim.x - handX(), dy = kAim.y - handY();
    var dist = Math.hypot(dx, dy);
    kAim = null;
    if (dist < 40) { dropKey(); return; }
    var sp = Math.max(THROW_MIN + 400, Math.min(3000, 1200 + dist * 1.6));
    kvx = dx / dist * sp; kvy = dy / dist * sp;
    if (kel) kel.classList.remove('is-held');
    uncarryKey();
    kstate = 'thrown'; keyHit.nagged = false;
    if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
  }
  function dropKey() {
    kAim = null;
    uncarryKey();
    kstate = 'thrown';          /* zero velocity: gravity takes it from here */
  }
  function uncarryKey() {
    if (kel) kel.classList.remove('is-carried');
    /* kstate is 'held' at every call site — the gesture that ends a
       carry runs through 'held' on its way — so whether this WAS a
       carry has to be read off the flag pointerdown recorded, not off
       the live state. Reading kstate here lit the chip permanently the
       first time the key was picked up. */
    if (kFromCarry || kstate === 'carry') showChip(chip, false);
  }

  /* Said once, on a finger, the first time you pick each thing up. The
     phone contract is not guessable from a desktop-shaped page, and he
     is the only voice on it. */
  var told = {};
  function tellCarry(what) {
    if (!grabTapFor(what) || told[what]) return;
    told[what] = true;
    if (what === 'sword') say(["tap me to swing it. tap anywhere else to put it down. scrolling's fine, it stays with you."]);
    else                  say(["tap it to pick it up. flick it to throw."]);
  }
  function grabTapFor(what) { return what === 'sword' ? grabTap : kGrabTap; }

  function gainKey() {
    NEU.sword && NEU.sword.hide();
    state = 'broken';
    hasKey = true; NEU.hasKey = true;
    if (NEU.doorGlow) NEU.doorGlow(true);
    if (NEU.quest) NEU.quest.mark('break');

    /* it falls from where the hilt was left hanging */
    kx = px - 6; ky = py + tall() * GRIP + 11 + scrollY;
    kvx = -130; kvy = -190; krot = 0;
    kstate = 'fall'; klast = performance.now();
    if (kel) kel.hidden = false;

    /* the chip names it once and then gets out of the way — the key
       itself is the thing you interact with, not a corner badge */
    if (chip) {
      chip.hidden = false;
      requestAnimationFrame(function () { chip.classList.add('is-in'); });
      setTimeout(function () {
        chip.classList.remove('is-in');
        setTimeout(function () { chip.hidden = true; }, 520);
      }, 4200);
    }
    say(BREAK);
  }

  /* ── the blow ───────────────────────────────────────────────────
     A landed swing gets the short freeze frame and the room's own tick,
     both through juice.js so the settings panel and the OS preference
     own the answer: calm motion drops the shake and the burst, keeps a
     third of the stop, and says so in juice.js rather than here. */
  function hitStop() {
    if (NEU.juice) NEU.juice.hit(swings >= HITS - 1 ? 'huge' : 'medium', { shake: swings >= HITS - 1 ? null : 0.12 + 0.05 * swings });
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
  }

  /* hit: red rim (no-flash gated). miss: sidestep (motion gated). */
  function hurtTint() {
    if (!sans || (NEU.juice && NEU.juice.noFlash)) return;
    sans.style.filter = 'drop-shadow(2px 0 0 #C2405F) drop-shadow(-2px 0 0 #C2405F)';
    setTimeout(function () { sans.style.filter = ''; }, 220);
  }
  function missBeat() {
    if (pips) { pips.classList.remove('is-miss'); void pips.offsetWidth; pips.classList.add('is-miss'); setTimeout(function () { pips.classList.remove('is-miss'); }, 420); }
    if (NEU.juice) NEU.juice.hit('tick');
    if (!sans || !sans.animate || calm() || (NEU.juice && NEU.juice.noShake)) return;
    sans.animate([{ transform: 'none' }, { transform: 'translateX(-12px)' }, { transform: 'none' }],
                 { duration: 420, easing: 'steps(3, end)' });
  }

  function attempt(x, y) {
    if (state !== 'held') return;
    beatsStop();
    uncarrySword();
    if (mended) { attemptCorner(x, y); return; }
    if (hilt) {                                // the hilt has one target
      var tv = tvScreenPos();
      if (tv && sweptInto(px, py + scrollY, tv, x, y + scrollY)) NEU.breakTV();
      else flyHome();
      return;
    }
    if (!sans.classList.contains('is-in')) { putDown(); return; }
    if (!overSans(x, y)) { say(["swing and a miss. classic."], 'sans', ['sword']); missBeat(); flyHome(); return; }

    /* The blow is made from his left: the grip beside him, so the blade
       comes down across him wherever you clicked from. */
    var r = sans.getBoundingClientRect();
    strike = { x: r.left - 12, y: r.top + r.height * 0.3 - tall() * GRIP };
    state = 'swing';
    follow();
    var willBreak = swings >= HITS - 1;        // the third landed swing breaks it

    NEU.sword.swing(
      function () {                            // on impact
        hitStop();
        shake();
        hurtTint();
        if (sans) sans.style.setProperty('--dmg', (Math.min(swings + 1, HITS) / HITS).toFixed(2));
        if (willBreak) {
          swings = HITS; paintPips();
          snap();
          burst(); burst(true);                // the final hit gets a double burst
          if (sans) setTimeout(function () { sans.classList.remove('is-armed'); }, 700);
          NEU.sword.breakApart(gainKey);       // cancels the follow-through
          return;
        }
        popTotem();
        say([LINES[1 + ((swings + idleSpin++) % (LINES.length - 1))]]);   // rotating pool, 0 is the miss line

        swings++;
        paintPips();
        var lit = pips && pips.children[swings - 1];
        /* Web Animations, not a class: '.pop' is the totem rule in style.css */
        if (lit && lit.animate && !calm() && !(NEU.juice && NEU.juice.noShake)) lit.animate([{ transform: 'scale(2.2)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'steps(3, end)' });
      },
      function () {                            // after the follow-through
        if (!willBreak) flyHome();
      }
    );
  }

  /* ── the door ───────────────────────────────────────────────────
     scene.js raycasts the click and calls this; it does not know or
     care whether you are carrying anything. */
  var panel = document.getElementById('panel');
  /* The hide that follows a close. Its own handle, not the scene list:
     closing the panel must not cancel a bedroom timer. */
  var panelT = 0;

  function openPanel() {
    if (!panel) return;
    var warm = (window as any).__NEU_GAME_WARM__; if (warm) warm();
    /* A close that is still fading would hide the panel we are opening
       now. Cancel that hide first. */
    clearTimeout(panelT);
    panel.hidden = false;
    requestAnimationFrame(function () { panel.classList.add('is-open'); });
    var c = document.getElementById('panelClose');
    c && c.focus();
  }
  function closePanel() {
    if (!panel) return;
    panel.classList.remove('is-open');
    /* A second close inside the fade replaces the first hide, so only one
       is ever pending. */
    clearTimeout(panelT);
    panelT = setTimeout(function () { panel.hidden = true; }, 420);
  }

  /* ── the door stays unlocked ────────────────────────────────────
     A lock you have already opened does not re-lock itself, and making
     the visitor repeat a physics throw to get back into a room they
     have already earned is busywork. Once it's open:

       · clicking the door just opens it
       · a small "inside" chip appears and stays, because the door is
         at the top of the page on a face you have to rotate the cube
         to see — findable once, tedious every time after that

     The chip is the actual answer to "there's no way back in". The
     unlocked door is the consistent one. */
  var doorOpened = false;
  /* The "inside" chip is built here, not in index.html, so this file
     owns the whole re-entry path. Chips tray is #chips. */
  var insideChip = document.createElement('button');
  insideChip.className = 'chip chip--btn';
  insideChip.id = 'insideChip';
  insideChip.hidden = true;
  var insideTxt = document.createElement('span');
  insideTxt.textContent = 'inside';
  insideChip.appendChild(insideTxt);
  insideChip.addEventListener('click', function () { if (doorOpened) openPanel(); });
  var chipTray = document.getElementById('chips');
  if (chipTray) chipTray.appendChild(insideChip);

  function unlockDoor() {
    if (doorOpened) return;
    doorOpened = true;
    if (NEU.doorGlow) NEU.doorGlow(true);   // stays lit: it is usable, not locked
    if (NEU.quest) NEU.quest.mark('door');
    syncInsideChip();
  }

  /* The chip is the shortcut back into the room, so it is only
     relevant while there is still a reason to go back: the door is
     open and the console has not been docked — the deck is the way
     back to the games after that, and the panel's last job (the
     crack) is opened for you. It hides the moment that stops being
     true and stays hidden on reload. */
  function insideRelevant() {
    return doorOpened && !(NEU.quest && NEU.quest.has && NEU.quest.has('docked'));
  }
  function syncInsideChip() {
    if (!insideChip) return;
    if (insideRelevant()) { showChip(insideChip, true); return; }
    insideChip.classList.remove('is-in');
    insideChip.hidden = true;
  }
  /* 'docked' is the moment the chip stops mattering, and quest.mark
     is the only place progress changes — hang the sync off it. */
  if (NEU.quest) {
    var _qmark = NEU.quest.mark;
    NEU.quest.mark = function (id) {
      _qmark.call(NEU.quest, id);
      syncInsideChip();
    };
  }

  NEU.tryDoor = function () {
    if (doorOpened) { openPanel(); return; }
    locked();
    if (!hasKey) { say(["that's locked, buddy. doors do that."]); return; }
    say(["you've got the key. clickin' at it isn't gonna do much.", "throw it."]);
  };

  if (panel) {
    var pc = document.getElementById('panelClose');
    pc && pc.addEventListener('click', closePanel);
    addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) { closePanel(); return; }
      /* Keyboard walk inside the panel: Tab is dead site-wide and
         openPanel only lands focus on the close button, so without
         this 'step in' (and the crack) were mouse-only. Arrows cycle
         the panel's visible buttons, Z presses the focused one;
         Enter/Space keep their native button behaviour. */
      if (panel.hidden) return;
      var btns: any[] = [];
      var all = panel.querySelectorAll('button');
      for (var bi = 0; bi < all.length; bi++) {
        var bb: any = all[bi];
        if (!bb.hidden && !bb.disabled) btns.push(bb);
      }
      if (!btns.length) return;
      /* Focus fell outside the open panel (a dialog restore to body, a
         scroll): the first arrow recovers to the first button instead
         of dying silently until the panel is reopened. */
      if (!panel.contains(document.activeElement)) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          btns[0].focus();
        }
        return;
      }
      var at = btns.indexOf(document.activeElement as any);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        btns[(at + 1) % btns.length].focus();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        btns[(at - 1 + btns.length) % btns.length].focus();
      } else if ((e.key === 'z' || e.key === 'Z') && at >= 0 && !e.repeat) {
        e.preventDefault();
        btns[at].click();
      }
    });
  }

  /* Touch: you cannot hold a finger down and scroll with it, so the
     press-and-hold contract is impossible. Tap to pick up, tap sans to
     swing, tap anywhere else to send it home. The ONLY new rule is that
     the pointerup which closes the pickup tap does not count as a drop —
     without that guard the sword goes home the instant you lift, and
     tap-to-carry never engages at all. */
  /* Where each finger came down, so a lift can be told apart from the
     end of a scroll. With the sword riding at the bottom of the screen,
     the thumb that scrolls the page lands on or near it constantly; when
     every lift counted as a tap, scrolling swung it (or sent it home) and
     you could never get to the bottom of the page while carrying it. */
  var downAt = {};
  addEventListener('pointerdown', function (e) {
    downAt[e.pointerId] = { x: e.clientX, y: e.clientY };
  }, true);
  function wasScroll(e) {
    var d = downAt[e.pointerId];
    delete downAt[e.pointerId];
    return !!d && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= TAP_SLOP;
  }

  /* The press that picked it up is over and it stays in hand: on the cursor,
     or riding at the bottom of the screen for a finger. */
  function carryOn(e) {
    grabId = null; grabTap = true;
    if (tapCarry(e)) { grip = null; follow(); }
    carrySword();
  }

  addEventListener('pointerup', function (e: any) {
    var moved = wasScroll(e);
    if (state === 'pull' && e.pointerId === grabId) letGo();
    if (state !== 'held') return;
    if (e.pointerId === grabId && (grabTap || !moved)) { carryOn(e); return; }
    /* Carrying: only a tap swings or drops. A press that travelled was a
       scroll, and a tap on the dialogue box means "next line". */
    if (grabTap && (moved || (tbox && !tbox.hidden && e.target && tbox.contains(e.target)))) return;
    attempt(e.clientX, e.clientY);
  });

  /* Keyboard carry, the same contract as a tap: Enter or Z picks it up,
     the next Enter or Z lets go where the hand is (a miss sends it home). */
  function carryKeyPressed(e) { return e.key === 'Enter' || e.key === 'z' || e.key === 'Z'; }
  sword.tabIndex = 0;
  sword.setAttribute('role', 'button');
  sword.setAttribute('aria-label', 'the sword. press Enter to pick it up, arrow keys to aim, Enter again to swing');
  sword.removeAttribute('aria-hidden');
  sword.addEventListener('keydown', function (e) {
    if (!carryKeyPressed(e)) return;
    e.preventDefault();
    if (state === 'stuck') {
      grabId = null; grabTap = true;
      if (moon()) popOut(null); else { pickUp(null); carrySword(); }
      var cp = mended && NEU.cubeCrack && NEU.cubeCrack.pos();
      if (cp) grip = NEU.crackDuel
        ? { x: Math.min(innerWidth - 36, cp.x + innerHeight * 0.28), y: Math.min(innerHeight - 36, cp.y + innerHeight * 0.08) }
        : cp;
    }
    else if (state === 'held' && grabTap && grabId === null) {
      if (mended && NEU.crackDuel && NEU.cubeCrack && NEU.cubeCrack.pos()) {
        var cp2 = NEU.cubeCrack.pos();
        attemptCorner(cp2.x, cp2.y);
      } else {
        var at = spot(); attempt(at.x, at.y);
      }
    }
  });
  /* Arrows or WASD walk the point it follows; Enter then swings there. */
  addEventListener('keydown', function (e) {
    if (state !== 'held' || !grabTap || grabId !== null || aimTyping(e)) return;
    if (mended && NEU.crackDuel && (e.key === ' ' || e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) {
      var cp3 = NEU.cubeCrack && NEU.cubeCrack.pos();
      if (cp3) { e.preventDefault(); attemptCorner(cp3.x, cp3.y); return; }
    }
    var d = aimDirOf(e); if (!d) return;
    e.preventDefault();
    var at = spot();
    grip = aimStepTo({ x: at.x, y: at.y }, d);
    if (mended && NEU.crackDuel && NEU.crackDuel.isNear) aimStepTo(grip, d);      /* twice as far: there is a claw to get away from */
  });
  addEventListener('pointercancel', function (e) {
    delete downAt[e.pointerId];
    /* The browser cancels a touch the moment it turns into a scroll: that is
       the page moving, not the player letting go. */
    if (state === 'pull' && e.pointerId === grabId) letGo();
    if (state !== 'held' || grabId !== e.pointerId) return;
    if (grabTap) carryOn(e); else flyHome();
  });

  /* Clicking the box reveals this line before advancing to the next. */
  tbox.addEventListener('click', function () { NEU.talk.ff(); });

  /* ── dog food, and what it buys ─────────────────────────────────
     Survive thirty seconds in the room and you come out holding
     "dog food?" — the question mark is doing a lot of work there.
     Give it to him and the dog turns up, which is the only way to
     learn about the code. That ordering is the point: the reward for
     the hard version is being told there was an easy version. */
  var hasFood = false, dogOut = false;
  var foodChip = document.getElementById('foodChip');
  var dogEl    = document.getElementById('dog');

  function showChip(el, on) {
    if (!el) return;
    if (on) {
      el.hidden = false;
      requestAnimationFrame(function () { el.classList.add('is-in'); });
    } else {
      el.classList.remove('is-in');
      setTimeout(function () { el.hidden = true; }, 520);
    }
  }

  NEU.grantDogFood = function () {
    /* Fed once stays fed: the 'dog' mark outlives hasFood/dogOut, so a
       reload or a replayed run cannot hand the reward out a second
       time. */
    if (hasFood || dogOut || (NEU.quest && NEU.quest.has && NEU.quest.has('dog'))) return;
    hasFood = true;
    showChip(foodChip, true);
  };

  function summonDog() {
    if (!dogEl || dogOut) return;
    dogOut = true; hasFood = false;
    showChip(foodChip, false);
    dogEl.hidden = false;
    requestAnimationFrame(function () { dogEl.classList.add('is-in'); });
    if (NEU.quest) NEU.quest.mark('dog');
    /* No totemSound() here. It was firing on every line he speaks in
       this path, and it is a "you nearly died" cue — it belongs to the
       totem actually appearing (popTotem) and nowhere else. */
    say([
      "huh. you actually fed it.",
      "that's toby. he isn't mine. he isn't anyone's, really.",
      "he says thanks. he also says you're doing this the hard way.",
      "type 69420 while you're dodging. clears the whole run.",
      "flip the cosmolight off and back on if you need the room lit again.",
      "door stays open, by the way. corner of your eye, bottom left."
    ]);
  }

  /* The cosmolight resets it, so the whole sequence is replayable
     without a reload. He tells you this himself, which is the only
     reason it is discoverable. */
  var wasLit = document.body.classList.contains('is-lit-mode');
  if (window.MutationObserver) {
    new MutationObserver(function () {
      var lit = document.body.classList.contains('is-lit-mode');
      if (lit === wasLit) return;
      wasLit = lit;
      hasFood = false;
      showChip(foodChip, false);
      if (dogOut) {
        dogOut = false;
        dogEl.classList.remove('is-in');
        dogEl.classList.add('is-leave');
        setTimeout(function () { dogEl.hidden = true; dogEl.classList.remove('is-leave'); }, 520);
      }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ── dev hooks ──────────────────────────────────────────────────
     Driven by js/core/dev.js. Deliberately blunt: they set the end state
     directly rather than fast-forwarding the animations, because the
     point is to be standing in the room a second from now. */
  NEU.devSkip = function () {
    /* The skip sets end state directly instead of replaying gainKey,
       so it has to report the steps gainKey would have reported —
       otherwise the tracker permanently disagrees with the game for
       anyone who used the console. */
    if (NEU.quest) { NEU.quest.mark('sans'); NEU.quest.mark('break'); }
    swings = LINES.length;
    state = 'broken';
    hilt = false;
    hasKey = true; NEU.hasKey = true;
    if (NEU.sword) NEU.sword.hide();
    if (NEU.doorGlow) NEU.doorGlow(true);
    showSans();
    var r = sans.getBoundingClientRect();
    kx = Math.max(48, r.left - 40);
    ky = scrollY + innerHeight - FLOOR;
    kvx = kvy = 0; krot = 90; kRest = 90;
    kstate = 'rest'; klast = performance.now();
    if (kel) kel.hidden = false;
  };
  NEU.devOpenRoom = function () { unlockDoor(); openPanel(); };
  NEU.devDog = function () { hasFood = true; summonDog(); };
  NEU.devSleep = function () { wantSleep = true; goToSleep(); };
  NEU.devSwitch = function () { NEU.devSleep(); switchSeen = false; maybeSwitch(); };
  /* Takes the console AND fills it, because the two things the dock
     needs are exactly the two things that take five minutes to earn. */
  NEU.devTake = function () {
    NEU.devSwitch();
    if (NEU.devCharge) NEU.devCharge(100);
    if (sleepSw) sleepSw.click();
  };
  /* Wipe first: a reload alone flushes the save back and lands in the same place. */
  NEU.devReset = function () { if (NEU.save) NEU.save.wipe(); location.reload(); };

  /* ── the dog, the hammer, and the light ─────────────────────────
     Talk to him enough and he produces a hammer. There is exactly one
     thing on this page worth hitting with it.

     The chain deliberately makes you break something that works: the
     Cosmolight is the oldest interaction on the site, and taking it
     away is the only way the blackout means anything. */
  var dogTalks = 0, hasHammer = false, broken = false, hasClicker = false;
  var stuck = false;              // jams the moment you are handed a hammer
  var swBtn = document.getElementById('lightsToggle');
  var hammerChip  = document.getElementById('hammerChip');
  var clickerChip = document.getElementById('clickerChip');
  var darkChip    = document.getElementById('darkChip');
  var dogBtn      = document.getElementById('dogBtn');
  var petHand     = document.getElementById('petHand');
  var sleepEl     = document.getElementById('sleep');
  var sleepSw     = document.getElementById('sleepSwitch');
  var tvEl        = document.getElementById('tv');
  var tvLbl       = document.getElementById('tvLbl');
  var asleep = false, switchSeen = false, docked = false;
  var sleepBeat = document.getElementById('sleepBeat');
  var sleepHold = document.getElementById('sleepHold');
  var sleepSkip = document.getElementById('sleepSkip');
  var sleepBeatText = document.getElementById('sleepBeatText');
  var sleepBeatProgress: any = document.getElementById('sleepBeatProgress');
  /* Hold-to-sleep: progress ACCUMULATES. Releasing pauses (the bar
     stays), it never resets — a 10-second unbroken hold on a small
     button was a test of grip, not of staying. Held all the way to
     10s, they fall deeply asleep early enough that the console is
     simply THERE to take now (maybeSwitch, same visit) instead of
     waiting for a scroll away and back. Skip costs nothing: same
     flag, same chain, console on the next visit as before. */
  var SLEEP_HOLD_SECS = 10;
  var sleepBeatTimer = 0, sleepHeld = 0, sleepStage = -1;

  function sleepBeatDone() {
    return !!(NEU.save && NEU.save.flagged && NEU.save.flagged('sleep:beat'));
  }
  function sleepDeepDone() {
    return !!(NEU.save && NEU.save.flagged && NEU.save.flagged('sleep:deep'));
  }
  function paintSleepHeld() {
    var p = Math.min(1, sleepHeld / SLEEP_HOLD_SECS);
    if (sleepBeatProgress) {
      sleepBeatProgress.setAttribute('aria-valuenow', String(Math.floor(Math.min(SLEEP_HOLD_SECS, sleepHeld))));
      sleepBeatProgress.firstElementChild.style.width = (p * 100) + '%';
    }
    if (sleepEl) sleepEl.style.setProperty('--sleep-p', String(p));
    var stage = sleepHeld <= 0 ? -1 : Math.min(2, Math.floor(p * 3));
    if (stage !== sleepStage) {
      sleepStage = stage;
      if (sleepBeatText) sleepBeatText.textContent = [
        'you stay. they settle.',
        "sans's breathing slows. the dog stops twitching.",
        'almost. stay quiet a little longer.'
      ][Math.max(0, stage)];
    }
  }
  function setHolding(on) {
    if (!sleepHold) return;
    sleepHold.classList.toggle('is-holding', on);
    sleepHold.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function finishSleepBeat(skipped) {
    if (sleepBeatTimer) { clearInterval(sleepBeatTimer); sleepBeatTimer = 0; }
    setHolding(false);
    if (!sleepBeat) return;
    if (NEU.save && NEU.save.flag) NEU.save.flag('sleep:beat', 1);
    if (!skipped && NEU.save && NEU.save.flag) NEU.save.flag('sleep:deep', 1);
    if (!skipped) {
      sleepHeld = SLEEP_HOLD_SECS;
      paintSleepHeld();
      if (sleepEl) sleepEl.classList.add('is-deep');
      setTimeout(function () { maybeSwitch(); }, 1100);
    }
    if (sleepBeatText) sleepBeatText.textContent = skipped ? 'they rest. you let the room be.' : 'deep asleep. the room is quiet.';
    setTimeout(function () { sleepBeat.hidden = true; }, skipped ? 1200 : 2300);
  }
  function pauseSleepBeat() {
    if (sleepBeatTimer) { clearInterval(sleepBeatTimer); sleepBeatTimer = 0; }
    setHolding(false);
    if (sleepBeatDone() || sleepHeld <= 0) return;
    sleepStage = -1;   /* re-announce the stage line on resume */
    paintSleepHeld();
    if (sleepBeatText) sleepBeatText.textContent = 'paused at ' + Math.floor(Math.min(SLEEP_HOLD_SECS, sleepHeld)) + ' of ' + SLEEP_HOLD_SECS + ' seconds. hold again to finish, or skip.';
  }
  function startSleepBeat() {
    if (sleepBeatTimer || !sleepBeat || sleepBeat.hidden || sleepBeatDone()) return;
    setHolding(true);
    paintSleepHeld();
    var last = Date.now();
    sleepBeatTimer = setInterval(function () {
      var now = Date.now();
      sleepHeld += (now - last) / 1000;
      last = now;
      if (sleepHeld >= SLEEP_HOLD_SECS) { finishSleepBeat(false); return; }
      paintSleepHeld();
    }, 80);
  }
  if (sleepHold) {
    sleepHold.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (sleepHold.setPointerCapture && e.pointerId !== undefined) { try { sleepHold.setPointerCapture(e.pointerId); } catch (err) {} }
      startSleepBeat();
    });
    sleepHold.addEventListener('pointerup', pauseSleepBeat);
    sleepHold.addEventListener('pointercancel', pauseSleepBeat);
    sleepHold.addEventListener('lostpointercapture', pauseSleepBeat);
    sleepHold.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); startSleepBeat(); }
    });
    sleepHold.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Enter') pauseSleepBeat();
    });
  }
  if (sleepSkip) sleepSkip.addEventListener('click', function () { finishSleepBeat(true); });
  window.addEventListener('blur', pauseSleepBeat);

  /* The hand lands where the dog actually is rather than at a fixed
     spot, so it reads as petting THAT dog and not as a cursor. */
  function petSwipe() {
    if (!petHand || !dogBtn || reduced) return;
    var r = dogBtn.getBoundingClientRect();
    petHand.hidden = false;
    petHand.style.left = (r.left + r.width / 2) + 'px';
    petHand.style.top  = (r.top + r.height * 0.34) + 'px';
    petHand.classList.remove('is-pet');
    void petHand.offsetWidth;
    petHand.classList.add('is-pet');
  }

  var DOGTALK = [
    "he's looking at you.",
    "still looking.",
    "he wants something. or he's asleep. hard to tell with him.",
    "he's chewing on something.",
    "...okay, that is definitely a hammer."
  ];

  function talkDog() {
    petSwipe();
    if (hasHammer || broken) { say(["he's out of hammers."], 'narr'); return; }
    say([DOGTALK[Math.min(dogTalks, DOGTALK.length - 1)]], 'dog', dogTalks >= DOGTALK.length - 1 ? 'hammer' : 'dog');
    dogTalks++;
    if (dogTalks >= DOGTALK.length) {
      hasHammer = true;
      showChip(hammerChip, true);
      if (NEU.quest) NEU.quest.mark('hammer');
      /* The switch jams at the same moment. Being handed a tool and
         then finding something broken is a much better motivation than
         being handed a tool and told to go vandalise a working one. */
      stuck = true;
      if (swBtn) swBtn.classList.add('is-stuck');
      /* He stops fidgeting once he has given the thing up. */
      if (dogEl) dogEl.classList.add('is-settled');
      later(function () {
        /* Narration, then him. He does not narrate the dog. */
        say(["he spat out a hammer.",
             "huh. cosmolight's jammed too. that's new.",
             "you've got a hammer. i'm sure it'll be fine."],
            ['narr', 'sans', 'sans']);
      }, 1500);
    }
  }
  if (dogBtn) dogBtn.addEventListener('click', talkDog);

  function smashLight() {
    /* The hammer is spent, so the narration it was handed with is about
       a thing that is gone. Clear it before anything else. */
    cancelLater();
    /* Every state the last repair consumed has to come back, or the
       second blackout is a dead end: the grey door remembers it
       already handed over a clicker, so it hands over nothing, and
       there is no way to fix the light again. Reported as "you get
       stuck if you redo the hammer part" — this is that fix. */
    if (NEU.dark && NEU.dark.reset) NEU.dark.reset();
    if (NEU.quest) NEU.quest.replay(['greydoor', 'answers', 'clicker', 'fixed']);
    hasClicker = false;
    showChip(clickerChip, false);
    hasHammer = false; broken = true; stuck = false;
    showChip(hammerChip, false);
    if (swBtn) { swBtn.classList.remove('is-stuck'); swBtn.classList.add('is-smashed'); }
    document.body.classList.add('is-blackout');
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    if (NEU.quest) NEU.quest.mark('smash');
    showChip(darkChip, true);
    later(function () { if (NEU.dark) NEU.dark.open(); }, 750);
  }

  NEU.grantClicker = function () {
    if (hasClicker) return;
    hasClicker = true;
    showChip(clickerChip, true);
  };

  NEU.fitClicker = function () { fitClicker(); };
  function fitClicker() {
    /* The blackout is over, so the grey room opening that was queued for
       it must not happen now. */
    cancelLater();
    /* Reset the dog so the whole loop can be run again from the top. */
    dogTalks = 0;
    if (dogEl) dogEl.classList.remove('is-settled');
    hasClicker = false; broken = false;
    showChip(clickerChip, false);
    showChip(darkChip, false);
    document.body.classList.remove('is-blackout');
    if (NEU.dark) NEU.dark.close();
    if (NEU.quest) NEU.quest.mark('fixed');
    if (swBtn) swBtn.classList.remove('is-smashed');
    /* Everyone has had a long day — but he is standing right in front
       of you, so this only ARMS the sleep. goUp() sends the page back
       to the top, he leaves the viewport, and the swap happens where
       you cannot see it. */
    var first = !asleep;             // the loop is replayable; the sleep isn't
    wantSleep = first;
    say(first
      ? ["huh. it fits.",
         "wax free. still not sure what wax was doing in there.",
         "i'm gonna go lie down. don't wait up."]
      : ["huh. it fits. again.",
         "you really like that hammer."]);
    if (first) later(goUp, 1500);
  }

  /* main.js asks this before doing anything with the switch. Returning
     true means "handled, don't run the normal toggle" — which is how
     one control ends up meaning four different things depending on
     what you are carrying. */
  /* One control, four meanings, in order of precedence. Note that
     fitting the clicker is NOT here any more — the repair happens at
     the switch's guts down in the dark, not at the faceplate. */
  NEU.switchHook = function () {
    if (broken) {
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
      say(hasClicker
        ? ["you're holding the part. it doesn't go in from out here."]
        : ["that's a hole in the wall now, buddy."]);
      return true;
    }
    if (stuck && hasHammer) {
      say(["...you hit it.", "you hit the jammed light with a hammer."], 'narr', 'hammer');
      smashLight();
      return true;
    }
    if (stuck) {
      if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
      say(["it's stuck. won't budge either way.",
           "you'd need to hit it with something. hypothetically."]);
      return true;
    }
    return false;
  };

  if (darkChip) darkChip.addEventListener('click', function () {
    if (NEU.dark) NEU.dark.open();
  });

  /* ── the long sleep ─────────────────────────────────────────────
     Nobody leaves. The console turns up beside them on a LATER visit
     rather than immediately, so returning to the page has a reason to
     be interesting a second time.

     IT MUST NOT HAPPEN IN FRONT OF YOU. Fitting the clicker put you
     right next to him, so the old code swapped a standing skeleton for
     a sleeping one while you were staring at both — which does not
     read as "time passed", it reads as a sprite bug. Two halves to the
     fix: the swap is queued behind `wantSleep`, and fitting the clicker
     scrolls the page back to the top so he leaves the viewport on his
     own. Come back down and they have been asleep the whole time. */
  var wantSleep = false;

  function trySleep() {
    if (!wantSleep || asleep) return;
    if (onScreen) return;               // not while you are looking
    goToSleep();
  }

  /* Send the reader up the page. The scroll is what makes him leave,
     and the observer firing hideSans is what actually triggers the
     swap — so this is not decoration, it is the mechanism. */
  function goUp() {
    try {
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    } catch (e) { window.scrollTo(0, 0); }
    /* Belt and braces: if the page cannot scroll (short viewport, or a
       browser that ignores the request) nothing will ever leave the
       screen, and a queued sleep that never fires is a dead end. */
    later(function () { if (wantSleep && !asleep && !onScreen) goToSleep(); }, 1200);
    later(function () { if (wantSleep && !asleep) goToSleep(); }, 6000);
  }

  function goToSleep() {
    if (asleep) return;
    /* He is down, so the walk-up that was meant to get him off the screen
       has nothing left to do. A scroll now would move a settled page. */
    cancelLater();
    asleep = true; wantSleep = false;
    if (dogEl)   { dogEl.classList.remove('is-in'); dogEl.classList.add('is-leave'); setTimeout(function () { dogEl.hidden = true; dogEl.classList.remove('is-leave'); }, 520); }
    /* The dog is leaving the page with him, so the flag has to follow
       the DOM — otherwise a slept-through visit keeps telling
       grantDogFood and summonDog that the dog is still out, and the
       feed sequence can never be replayed without the cosmolight. */
    if (dogOut) dogOut = false;
    sans.classList.remove('is-in');
    setTimeout(function () { sans.hidden = true; }, 520);
    if (sleepEl) {
      sleepEl.hidden = false;
      requestAnimationFrame(function () { sleepEl.classList.add('is-in'); });
      if (sleepBeat && !sleepBeatDone()) sleepBeat.hidden = false;
    }
    if (tvEl) {
      tvEl.hidden = false;
      requestAnimationFrame(function () { tvEl.classList.add('is-in'); });
    }
    tvState();
    if (NEU.quest) NEU.quest.mark('sleep');
  }

  /* Called by the observer: the second time you come back to them. */
  function maybeSwitch() {
    if (!asleep || switchSeen || !sleepSw) return;
    switchSeen = true;
    sleepSw.hidden = false;
    if (NEU.quest) NEU.quest.mark('console');
    say(["...", "that wasn't there before."], 'narr');
  }

  /* ── the dock ───────────────────────────────────────────────────
     What was wrong with it: the console was a decoration. It appeared
     on the blanket and stayed there forever, the television read the
     charge straight out of the bullet room, and "docking" was a
     boolean — you clicked a television across the room and a console
     you had never touched was suddenly inside it.

     Now it is an object. You pick it up (it goes in the tray with the
     hammer and the clicker), it is what carries the charge, and
     docking physically moves it: the sprite flies from wherever it is
     into the television, and the television lights up when it lands.

     The label also has to stop lying. It used to refresh only when the
     contact section re-entered the viewport, so it would read "0% —
     flat" for a fully charged console until you scrolled away and back
     — the single most likely reason this looked broken. It now polls
     while it is on screen, which costs one comparison every 400ms. */
  var hasConsole = false, docking = false;
  var swChip = document.getElementById('swChip');
  var swChipTxt = swChip ? swChip.querySelector('span') : null;
  /* The room reads this to decide whether its blue beam has anything
     to charge. */
  NEU.hasConsole = function () { return hasConsole; };

  function charge() { return NEU.charge ? NEU.charge() : 0; }

  function tvState() {
    if (!tvLbl) return;
    var pct = charge();
    if (docked)          tvLbl.textContent = 'playing';
    else if (!hasConsole) tvLbl.textContent = switchSeen ? 'empty dock' : 'dock';
    else if (pct >= 100) {
      if (NEU.glyph) NEU.glyph.put(tvLbl, 'dock', 'dock it');
      else tvLbl.textContent = 'dock it';
    }
    else                 tvLbl.textContent = pct + '% — flat';
    if (tvEl) tvEl.classList.toggle('is-ready', !docked && hasConsole && pct >= 100);
    /* The chip carries the charge with it, so the thing in your hands
       and the thing in the dock never disagree about the number. */
    var label = pct >= 100 ? 'a console, charged'
              : pct > 0    ? 'a console, ' + pct + '%'
                           : 'a console, flat';
    if (swChipTxt && hasConsole) swChipTxt.textContent = label;
    /* The room you charge it in is reached through the panel, so the
       panel is where you find out whether you brought it. */
    var pc = document.getElementById('panelCarry');
    if (pc) {
      pc.hidden = !hasConsole || docked;
      var pt = document.getElementById('panelCarryTxt');
      if (pt) pt.textContent = label + (pct >= 100 ? '' : ' — the blue one fills it');
    }
  }
  NEU.tvState = tvState;

  setInterval(function () {
    if (asleep && tvEl && !tvEl.hidden && !docked) tvState();
  }, 400);

  /* Pick it up. */
  if (sleepSw) sleepSw.addEventListener('click', function (e) {
    e.stopPropagation();
    if (hasConsole || docked) return;
    hasConsole = true;
    sleepSw.classList.add('is-taken');
    showChip(swChip, true);
    tvState();
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    say(["you pick it up. it is completely dead.",
         "there's a dock over there. it needs the thing charged first."], 'narr');
  });

  /* Fly it into the dock. Both rects are viewport-space, so the flier
     is position:fixed and no ancestor's transform can drag it off
     course — the console and the television live in different
     positioned containers. */
  function flyToDock(from, to, done) {
    if (reduced || !from || !to) { done(); return; }
    var img = document.createElement('img');
    img.src = 'img/switch2.svg';
    img.alt = '';
    img.className = 'swfly';
    img.style.left = from.left + 'px';
    img.style.top = from.top + 'px';
    img.style.width = Math.max(28, from.width) + 'px';
    document.body.appendChild(img);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var dx = (to.left + to.width / 2) - (from.left + from.width / 2);
        var dy = (to.top + to.height * 0.62) - (from.top + from.height / 2);
        img.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.34)';
        img.style.opacity = '0.15';
      });
    });
    setTimeout(function () { img.remove(); done(); }, 760);
  }

  /* ── breaking it ────────────────────────────────────────────────
     He tells you to do this at the end of the last corridor, and the
     flag is what makes an object two acts old gain a new verb. Before
     the      flag it is a television. After it, it is a television you can
     put a thrown key through. Nothing about the television changes. */
  /* TV flag transitions, for the debug report. NEU.debugger is the
     parallel lane's API; NEU.settings.debug is this build's. Both guarded. */
  function tvLog(m) {
    if (NEU.debugger && NEU.debugger.log) { try { NEU.debugger.log('tv', m); } catch (e) {} }
    else if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) { try { NEU.settings.debug.log('tv', m); } catch (e) {} }
  }
  NEU.tvBreakable = function () {
    return !!(NEU.save && NEU.save.flagged('tv_breakable')) && !tvBroken && !tvFixed;
  };
  var tvBroken = false;
  /* tvFixed is the restored state: the soup's wake and the Polterghast
     card both land here. It is a flag, not a skin, so a reload cannot
     flash the broken frame back and the set cannot be re-broken — the
     key already spent its one new verb. */
  var tvFixed = false;
  NEU.breakTV = function () {
    if (!NEU.tvBreakable()) return false;
    tvBroken = true;
    hideHilt();
    if (NEU.save) NEU.save.flag('tv_broken', 1);
    tvLog('tv_broken=1');
    if (tvEl) { tvEl.classList.add('is-broke'); tvEl.classList.remove('is-live'); }
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    if (NEU.quest) NEU.quest.mark('a4_smash');
    say(["you put the hilt of a broken sword through the television.",
         "something climbs out of it."], 'narr');
    if (tvEl && !reduced) tvEl.classList.add('is-cracking');
    setTimeout(function () { if (tvEl && !reduced) tvEl.classList.add('is-static'); }, 1700);
    setTimeout(function () {
      var stage = document.getElementById('quiz'), screen = tvEl && tvEl.querySelector('img'), r = screen && screen.getBoundingClientRect();
      if (NEU.talk && NEU.talk.close) NEU.talk.close();
      if (NEU.quiz) NEU.quiz.open();
      if (!reduced && stage && stage.animate && r) {
        stage.style.transformOrigin = 'top left';
        stage.animate([{ transform: 'translate(' + (r.left + 8) + 'px,' + (r.top + 7) + 'px) scale(' + 68 / innerWidth + ',' + 48 / innerHeight + ')' },
                       { transform: 'translate(0,0) scale(1,1)' }], { duration: 600, easing: 'steps(6, end)' });
      }
    }, 2000);
    setTimeout(function () { if (tvEl) { tvEl.classList.remove('is-cracking'); tvEl.classList.remove('is-static'); } }, 2600);
    return true;
  };

  /* Put the set back together: clear the broken state everywhere it
     lives — the module var, the save flag and the DOM class — so the
     restored picture survives a room change and a reload. A television
     that was never broken stays breakable; only a real break is fixed. */
  NEU.restoreTV = function () {
    var was = tvBroken || !!(NEU.save && NEU.save.flagged('tv_broken'));
    if (was) {
      tvBroken = false; tvFixed = true;
      hideHilt();
      if (NEU.save) { NEU.save.flag('tv_broken', 0); NEU.save.flag('tv_fixed', 1); }
      tvLog('tv_fixed=1 crack_armed=' + (NEU.save && NEU.save.flagged('crack_armed') ? 1 : 0));
      if (tvEl) {
        tvEl.classList.remove('is-broke');
        tvEl.classList.remove('is-ready');
        tvEl.classList.add('is-live');
      }
      tvState();
    } else if (NEU.save && NEU.save.flagged('tv_fixed')) {
      tvFixed = true;
    }
    return tvFixed;
  };

  /* The handoff timer that opens the deck after a dock. Kept so a
     hand-open can cancel it (see the docked branch below). */
  var deckT = 0;
  if (tvEl) tvEl.addEventListener('click', function () {
    /* Breaking is not a click any more: keyHit owns that moment — you
       put a thrown key through the screen — so a tap here only means
       the television's ordinary meanings. */
    /* After the show has run at least once, the broken TV re-opens
       it. The 'only ever improves' save rule means a worse run
       can't close doors, so replay is safe. */
    /* The show opens over the room and clears the box as it does, so
       the replay goes straight in rather than saying a line nobody sees. */
    /* Not gated on quiz_rank: a first leave saves none. */
    /* After the show has run at least once, the broken TV re-opens
       it — unless the player has already reached rank T, in which case
       the set has nothing left to show and the television stays fixed. */
    /* rank T but the storm's machine not punched yet: the show will not run again and no
       door in the world leads backstage, so the set itself is the way back. Also heals a
       save whose television was already 'fixed' here. */
    if ((tvBroken || tvFixed) && NEU.save && NEU.save.flagged('rank:T') && !NEU.save.flagged('vend_pick') && !NEU.save.flagged('crack_armed') && NEU.engine) {
      if (NEU.act4) NEU.act4.install();
      if (NEU.engine.enter('g_hall', 'hall') && NEU.talk) NEU.talk(['the show is over, but the set is still up.', 'you climb in through the hole you made.'], 'narr');
      return;
    }
    if (tvBroken && NEU.save && NEU.save.flagged('rank:T')) {
      if (NEU.restoreTV) NEU.restoreTV();
      if (NEU.talk) NEU.talk(['the television has nothing left to show you.', 'it is fixed now.'], 'narr');
      return;
    }
    if (tvBroken && NEU.quiz) {
      if (NEU.engineTrans && NEU.engineTrans.enterMode) NEU.engineTrans.enterMode('mode:quiz', function () { NEU.quiz.open(); }); else NEU.quiz.open(); return;
    }
    if (docked || docking) {
      /* Once it is in, the television is just a way back to the menu. */
      if (docked && NEU.deck) {
        /* A hand-open supersedes the handoff still pending from the dock.
           Left alone, that timer would reopen a deck the visitor closed. */
        clearTimeout(deckT);
        NEU.deck.open(); return;
      }
      say(["it's already playing."], 'tv'); return;
    }
    if (!switchSeen) { say(["a television. nothing to put in it."], 'tv', ['deck']); return; }
    if (!hasConsole) {
      say(["an empty dock.", "the thing that goes in it is over there, on the blanket."], 'tv', ['dock']);
      return;
    }
    var pct = charge();
    if (pct < 100) {
      say(["it's flat. " + pct + "%.",
           "something in that room hits hard enough to charge it. hold still."],
          ['tv', 'sans']);
      return;
    }
    docking = true;
    showChip(swChip, false);
    var from = sleepSw ? sleepSw.getBoundingClientRect() : null;
    /* The console is in your pocket by now, so the flight starts from
       the chip if the sprite on the blanket is no longer laid out. */
    if ((!from || !from.width) && swChip) from = swChip.getBoundingClientRect();
    flyToDock(from, tvEl.getBoundingClientRect(), function () {
      docking = false;
      docked = true;
      hasConsole = false;
      if (sleepSw) sleepSw.hidden = true;
      tvEl.classList.add('is-live');
      tvEl.classList.remove('is-ready');
      tvState();
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
      if (NEU.quest) NEU.quest.mark('docked');
      /* The dock only opens at a full charge, so the save records that
         here too. It is the same value the blaster's crossing wrote, set
         again at the point where the console goes into the dock. */
      if (NEU.save) NEU.save.flag('console_charge', 100);
      /* The television used to start a fight. It starts a home screen
         now — a fight has one punchline and you can only hear it
         once, a library is a joke you can browse. */
      deckT = setTimeout(function () { if (NEU.deck) NEU.deck.open(); }, 420);
    });
  });

  /* ── boot re-arm: the sleep chain is page-lifetime state ────────
      asleep/switchSeen/hasConsole/docked used to live only in module
      vars, so ANY refresh after "let them rest" booted an awake sans,
      an empty dock and no Switch — while the persisted objectives kept
      saying "dock it". Act IV resumes solely through the docked deck,
      so that was a cross-session softlock for the whole second half.
      The quest marks already remember where you were; re-arm from
      them. A console not yet docked comes back empty-handed: the blue
      blaster re-earns the charge, which is the battery's own rule. */
  /* Every object below is re-derived from the quest marks, once, at load.
     Nothing is written back, so a second reload lands on the same state and
     nothing can be duplicated. Order matters only where a later line reads
     what an earlier one set. */
  (function restore() {
    function has(id) { return !!(NEU.quest && NEU.quest.has(id)); }

    /* the sword is gone for good, the key lies where it fell */
    if (has('break')) {
      state = 'broken'; swings = HITS;
      hasKey = true; NEU.hasKey = true;
      if (NEU.doorGlow) NEU.doorGlow(true);
      var gone = NEU.save && (NEU.save.flagged('crack_portal') || NEU.save.flagged('tv_broken') && !NEU.save.flagged('tv_fixed'));      // the cube has it, or the television
      if (kel && !gone) {
        var kr = sans.getBoundingClientRect();
        kx = Math.max(48, (kr.left || innerWidth - 120) - 40);
        ky = docH() - FLOOR;                 // on the page floor, as gainKey leaves it
        kvx = kvy = 0; krot = kRest = 90;
        kstate = 'rest'; klast = performance.now();
        kel.hidden = false;
      }
    }
    if (has('door')) { doorOpened = true; if (NEU.doorGlow) NEU.doorGlow(true); syncInsideChip(); }

    /* the cosmolight: the hammer stage, the jam, the smash, the blackout */
    if (has('hammer')) dogTalks = DOGTALK.length;
    if (has('hammer') && !has('smash')) {
      hasHammer = true; stuck = true;
      showChip(hammerChip, true);
      if (swBtn) swBtn.classList.add('is-stuck');
      if (dogEl) dogEl.classList.add('is-settled');
    }
    if (has('smash') && !has('fixed')) {
      broken = true;
      if (swBtn) swBtn.classList.add('is-smashed');
      document.body.classList.add('is-blackout');
      showChip(darkChip, true);
    }
    if (has('clicker') && !has('fixed')) { hasClicker = true; showChip(clickerChip, true); }

    /* dog food & toby: the quest marks are the truth. Fed once stays
       fed — without this a reload handed the reward out again and the
       dog came back from the dead. Food still held across a reload
       comes back too: survived, not yet fed. */
    var fedDog = has('dog');
    dogOut = fedDog && !has('sleep') &&
             !(NEU.save && NEU.save.flagged && NEU.save.flagged('dog_gone'));
    hasFood = !fedDog && has('survive');
    if (dogOut && dogEl) {
      dogEl.hidden = false;
      dogEl.classList.add('is-in');
    }
    if (hasFood) showChip(foodChip, true);

    /* the sleep, the console, the dock */
    if (has('sleep')) {
      asleep = true; wantSleep = false;
      if (sans) sans.hidden = true;   /* P0-7 dropped the HTML hidden attr; a restored sleep still hides him */
      if (sleepEl) { sleepEl.hidden = false; sleepEl.classList.add('is-in'); }
      if (sleepBeat && !sleepBeatDone()) sleepBeat.hidden = false;
      if (sleepDeepDone() && sleepEl) { sleepEl.classList.add('is-deep'); sleepEl.style.setProperty('--sleep-p', '1'); sleepHeld = SLEEP_HOLD_SECS; }
      if (tvEl)    { tvEl.hidden = false; tvEl.classList.add('is-in'); }
    }
    if (has('console')) { switchSeen = true; if (sleepSw) sleepSw.hidden = false; }
    if (has('console') && !has('docked')) {
      hasConsole = true;
      if (sleepSw) sleepSw.classList.add('is-taken');
      showChip(swChip, true);
    }
    if (has('docked')) {
      docked = true; hasConsole = false;
      if (sleepSw) sleepSw.hidden = true;
      if (tvEl) tvEl.classList.add('is-live');
    }
    tvState();
  })();

  /* The smash is page-lifetime state like the sleep chain above. The
     flag was already being written and never read back, so a reload
     made a television you had already put a key through breakable
     again — and re-opened the show that climbs out of it. */
  if (NEU.save && NEU.save.flagged('tv_broken')) {
    tvBroken = true;
    if (tvEl) { tvEl.classList.add('is-broke'); tvEl.classList.remove('is-live'); }
  }
  /* tv_fixed (the soup's wake) and tv_restored (the Polterghast card,
     on saves from before the wake restored it) both mean the broken
     frame is done — never paint it back. Runs after the block above so
     the final state is fixed even when an old save still carries
     tv_broken. */
  if (NEU.save && (NEU.save.flagged('tv_fixed') || NEU.save.flagged('tv_restored'))) {
    tvFixed = true; tvBroken = false;
    if (tvEl) { tvEl.classList.remove('is-broke'); tvEl.classList.add('is-live'); }
  }

  NEU.sans = {
    openPanel: openPanel,
    get state()   { return state; },
    get asleep()  { return asleep; },
    get wantSleep(){ return wantSleep; },
    get onScreen(){ return onScreen; },
    get hasConsole() { return hasConsole; },
    get docked()  { return docked; },
    get voice()   { return curV; },
    get broken()  { return broken; },
    get swings()  { return swings; },
    get hasKey()  { return hasKey; },
    get dogOut()  { return dogOut; },
    get keyState()   { return kstate; },
    get keyScreenY() { return ky - scrollY; },
    get carried()    { return kstate === 'carry'; },
    get tvBroken()   { return tvBroken; },
    get lines()   { return LINES.length; },
    deathQuip: function () { var dqId = deathSpin % DEATH_QUIPS.length; deathSpin++; dbgTalk('talk.deathquip', 'id=' + dqId); say([DEATH_QUIPS[dqId]]); },
    get beats()   { return beatOn ? beatI : 0; }
  };
})();
