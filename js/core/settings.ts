/* settings.js — the accessibility panel.
   ───────────────────────────────────────────────────────────────────
   The backend existed first: juice.js exposes setNoShake/setNoFlash,
   danmaku.js dims instead of blinking, and nothing let a player
   reach any of it. This is the panel.

   THE SWITCHES, PERSISTED IN THE SAVE FILE:

     motion             — device / full / calm   (motion.js, localStorage)
     flashing           — match motion / full / calm (motion.js)
     screen shake       — 0..100 %, scales the trauma juice.js adds
     larger text        — zooms the whole page 1.25x
     reduce hit-stop    — juice.js skips the frozen frame on impacts
     reduce particles   — juice.js stops spawning impact debris
     relaxed quiz timer — the show gives twenty-four seconds, not twelve. New: particle budget (500/160/100), photosensitivity (≤3 flashes/s, no shake, no afterimages), visual overlay (0..1, default 0.5).

   Larger text is a zoom, not a font-size, and that is deliberate:
   the Undertale faces are drawn on a 16px grid, so resampling a
   single font-size blurs the typeface. Zooming the page scales
   EVERYTHING together and keeps the grid intact.

   prefers-reduced-motion is the DEFAULT, never a lock. Many players
   have it on without knowing (Windows performance modes, battery
   savers), and locking it made Act I unfinishable: the cube would not
   turn. The device setting picks the starting point, a one-time note
   says so in plain words with the steps for that device, and every
   switch here stays usable (Xbox Accessibility Guidelines 117/118).

   Opens on Ctrl + Shift + , and from the gear button top-right.
   The dialogue box (z-index 96) stays the top layer; this panel
   sits below it at 94.                                              */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var K_SHAKE = 'opt_noShake';      /* legacy switch: on = shake 0 %   */
  var K_ZOOM = 'opt_fightZoom';     /* 50..200, default 100: danmaku.cam */
  var K_SHAKEPCT = 'opt_shakePct';  /* 0..100, default 100              */
  var K_FLASH = 'opt_noFlash';
  var K_TEXT  = 'opt_largeText';
  var K_TEXTSIZE = 'opt_textSize';   /* 100 | 125 | 150; old saves: opt_largeText = 125 */
  var K_TEXTSLOW = 'opt_textSlow';   /* on = dialogue types at half speed (comfort preset) */
  var K_HINTS = 'opt_hints';
  var K_STOP  = 'opt_hitstop';      /* on = juice skips the held frame   */
  var K_PART  = 'opt_particles';    /* on = juice spawns no debris       */
  var K_RELAX = 'opt_relaxedQuiz';  /* on = the quiz gives twice the time */
  var K_DARK  = 'opt_brighterDark'; /* on = dark rooms render brighter (P1-33, C7) */
  var K_MUSIC = 'opt_music';        /* owned by music.js; read here    */
  var K_RHYTHM = 'opt_rhythm';      /* rhythm duel level, rides music  */
  var K_OFFSET = 'opt_rhythm_offset'; /* rhythm calibration, seconds     */
  var K_RATE = 'opt_rhythm_rate';      /* rhythm practice speed, percent  */
  var K_APPROACH = 'opt_rhythm_approach'; /* note approach time, percent    */
  var K_MUTE  = 'opt_mute';         /* on = silent; the level is kept  */
  var K_PHOTOSENS = 'opt_photosensitive'; /* opt-in: clamp flashes, no shake */
  var K_OVERLAY = 'opt_overlay';    /* 0..100 -> 0..1, default 50       */
  var K_PARTCAP = 'opt_particleCap';/* active-particle ceiling, default 500 */
  var K_BOSSIND = 'bossIndicators'; /* boolean, default ON: false hides boss telegraph indicators. Unset = on */
  var K_DEBUG = 'opt_debugger';     /* default OFF: records the bounded debug log below */
  var K_MASTER = 'opt_master';      /* 0..100, default 100 (MAX) */
  var K_SFX = 'opt_sfx';            /* 0..100, default 100 (MAX) */
  var K_UI = 'opt_ui';              /* 0..100, default 100 (MAX) */
  var K_MUSICMUTE = 'opt_musicMute';/* per-channel mutes; level kept */
  var K_SFXMUTE = 'opt_sfxMute';
  var K_UIMUTE = 'opt_uiMute';
  var K_CONSOLE = 'opt_consoleAnim';/* unset = ON; 0 = panels static (nausea option) */
  var K_TEXTSPEED = 'opt_textSpeed';/* instant|fast|standard|slow; unset = standard (42ms) */
  var K_WAIT = 'opt_waitForMe';     /* on = dialogue never auto-advances on idle */
  var K_FPSCAP = 'opt_fpsCap';     /* auto|60|120|display; unset = auto (uncapped, C1 verdict) */
  var K_CONTRAST = 'opt_contrast';  /* on = html.neu-contrast (P1-18): every text pair raised */
  var K_CUES = 'opt_soundCues';     /* on = NEU.sfx captions (P1-19): visual twins for sounds */
  var K_COLOUR = 'opt_colorPreset'; /* standard|deuteranopia|tritanopia|mono (P1-20) */
  var K_DISPLAY = 'opt_displayMode'; /* locked|wider; unset = locked (C15) */
  var K_FX = 'opt_effects';          /* full|reduced effects row (P1-23) */
  var K_RENDER = 'opt_renderScale';  /* 100|75|50 render scale % (P1-23) */
  var K_TOUCH = 'opt_touch';         /* auto|on|off virtual touch pad */
  var K_TOUCH_LAYOUT = 'opt_touchLayout';   /* stick|dpad */
  var K_TOUCH_SIZE = 'opt_touchSize';       /* s|m|l */
  var K_TOUCH_OPACITY = 'opt_touchOpacity'; /* low|mid|high */
  var K_TOUCH_HAPTICS = 'opt_touchHaptics'; /* on|off */
  var K_TOUCH_SWAP = 'opt_touchSwap';       /* normal|swap */
  var K_TOUCH_POS = 'opt_touchPos';         /* custom drag offsets */

  var M = NEU.motion || {
    reduced: function () { return false; }, calmFlash: function () { return false; },
    device: false, pref: 'auto', flashPref: 'auto', set: function () {}, on: function () {},
    steps: function () { return ''; }, once: function () { return false; }
  };
  function reducedNow() { return M.reduced(); }

  /* ── state ──────────────────────────────────────────────────────
     Stored as save flags, same as every other decision on the site —
     one file holds all of it, and the settings survive a reload the
     way the rest of the game does. */
  function state(k) {
    return !!(NEU.save && NEU.save.data && NEU.save.data.flags &&
              NEU.save.data.flags[k]);
  }

  /* Music is a level, not a switch, so it needs a numeric read. Kept
     separate from state() rather than making that one polymorphic —
     a helper that returns a boolean or a number depending on the key
     is a helper you have to look up every time you read it. */
  function num(k, dflt) {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ?
            NEU.save.data.flags[k] : undefined;
    if (v === undefined || v === null || isNaN(v)) return dflt;
    return +v;
  }

  /* Menus read as short text by default; icons only when the player switches hints off.
     Hints used to default off (resets wrote 0), so a 0 counts only beside the mark the
     switch writes now. A read, never a write: a blank save stays blank. */
  function hints() {
    return !(num('opt_hints_v2', 0) && num(K_HINTS, 1) === 0);
  }

  /* Unset reads as ON, and the value is stored as a real boolean so a lane
     reading the raw save flag can test `=== false`. Never written until chosen. */
  function bossInd() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_BOSSIND] : undefined;
    return v === undefined || v === null ? true : !!v;
  }

  function consoleAnim() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_CONSOLE] : undefined;
    return v === undefined || v === null ? true : !!v;
  }

  /* Frame cap is opt-in only (P1-12): unset/invalid reads auto = uncapped.
     perf.ts owns the live pace; this flag is just its stored pick. */
  function fpsCapMode() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_FPSCAP] : null;
    return (v === '60' || v === '120' || v === 'display') ? v : 'auto';
  }
  function applyFpsCap() {
    if (NEU.perf && NEU.perf.setCap) NEU.perf.setCap(fpsCapMode());
  }
  /* P1-22/P1-23 reads. Unset = locked / full / 100: a blank save stays blank. */
  function displayMode() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_DISPLAY] : undefined;
    return v === 'wider' ? 'wider' : 'locked';
  }
  function effectsMode() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_FX] : undefined;
    return v === 'reduced' ? 'reduced' : 'full';
  }
  function renderScaleUser() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_RENDER] : undefined;
    if (v === undefined || v === null || isNaN(v)) return 1;
    return Math.max(0.5, Math.min(1, +v / 100));
  }
  function renderScaleSet() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_RENDER] : undefined;
    return v !== undefined && v !== null;
  }
  function relayout() { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }

  /* Channel gain: master x channel, 0 if either mute is on. Read live
     by sans.js / music.js / main.js so sliders move sound at once. */
  function chanGain(kind) {
    if (state(K_MUTE)) return 0;
    var m = num(K_MASTER, 100) / 100;
    if (!m) return 0;
    if (kind === 'music') return state(K_MUSICMUTE) ? 0 : m * num(K_MUSIC, 100) / 100;
    if (kind === 'ui') return state(K_UIMUTE) ? 0 : m * num(K_UI, 100) / 100;
    return state(K_SFXMUTE) ? 0 : m * num(K_SFX, 100) / 100;
  }

  function shakePct() {
    var v = num(K_SHAKEPCT, NaN);
    if (isNaN(v)) v = state(K_SHAKE) ? 0 : 100;   /* old saves: the switch */
    return Math.max(0, Math.min(100, v));
  }

  function textSize() {
    var n = num(K_TEXTSIZE, 0);
    return n === 125 || n === 150 ? n : (state(K_TEXT) ? 125 : 100);
  }
  function colourPreset() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_COLOUR] : null;
    return v === 'deuteranopia' || v === 'tritanopia' || v === 'mono' ? v : 'standard';
  }
  function touchMode() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TOUCH] : null;
    return v === 'on' || v === 'off' ? v : 'auto';
  }
  function touchLayout() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TOUCH_LAYOUT] : null;
    return v === 'dpad' ? 'dpad' : 'stick';
  }
  function touchSize() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TOUCH_SIZE] : null;
    return v === 's' || v === 'l' ? v : 'm';
  }
  function touchOpacity() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TOUCH_OPACITY] : null;
    return v === 'low' || v === 'high' ? v : 'mid';
  }
  function touchHaptics() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TOUCH_HAPTICS] : null;
    return v === 'off' ? 'off' : 'on';
  }
  function touchSwap() {
    var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TOUCH_SWAP] : null;
    return v === 'swap' ? 'swap' : 'normal';
  }

  function apply() {
    if (NEU.juice) {
      NEU.juice.setNoShake(shakePct() === 0);
      if (NEU.juice.setShakeScale) NEU.juice.setShakeScale(shakePct() / 100);
      /* Flashing now lives in motion.js; the old switch only migrates. */
      NEU.juice.setNoFlash(false);
      NEU.juice.setNoHitstop(state(K_STOP));
      NEU.juice.setNoParticles(state(K_PART));
      /* One budget, one flash rate, one intensity. The save file owns the
         values; juice holds only the live copies it reads each effect. */
      if (NEU.juice.setParticleCap) NEU.juice.setParticleCap(num(K_PARTCAP, 500));
      if (NEU.juice.setOverlayIntensity) NEU.juice.setOverlayIntensity(num(K_OVERLAY, 100) / 100);
      if (NEU.juice.setPhotosensitive) NEU.juice.setPhotosensitive(state(K_PHOTOSENS));
    }
    debugOn(state(K_DEBUG));
    document.documentElement.classList.toggle('text-lg', textSize() === 125);
    document.documentElement.classList.toggle('text-xl', textSize() === 150);
    document.documentElement.classList.toggle('neu-contrast', state(K_CONTRAST));
    document.documentElement.classList.toggle('neu-hints-off', !hints());
    document.documentElement.classList.toggle('neu-console-still', !consoleAnim());
    /* Music reads the flag itself. Sound effects (sans.js) read this
       attribute, so they need no import from this file. */
    document.documentElement.dataset.muted = state(K_MUTE) ? '1' : '';
    /* Pressed means sound is ON: the label is "Sound", and a lever
       that reads "pressed" while muted would say the opposite. */
    var mt = document.getElementById('muteToggle');
    if (mt) mt.setAttribute('aria-pressed', state(K_MUTE) ? 'false' : 'true');
    /* The levels live in the save file, so a loaded slot/import changes them
       under the bus and under the [data-k] help text. Neither rereads on its
       own schedule: music only moves when told, keys only on set/reset. */
    if (NEU.music && NEU.music.refresh) NEU.music.refresh();
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
    if (NEU.touch && NEU.touch.refresh) NEU.touch.refresh();
    applyFpsCap();   /* a loaded slot/import changes the cap under the bus too */
    /* reduced only: a Full refresh must not clear the low-end fx floor (P1-23); the row itself clears it on choice */
    if (effectsMode() === 'reduced' && NEU.perf && NEU.perf.setEffects) NEU.perf.setEffects(1);
  }

  function set(k, v) {
    if (NEU.save && k === K_HINTS) NEU.save.flag('opt_hints_v2', 1);   /* a choice made now counts (see hints) */
    if (NEU.save) NEU.save.flag(k, v ? 1 : 0);
    apply();
  }

  /* Mute is a flag, not a level. The slider keeps its number and the
     bus is silenced on top of it, so unmuting lands back where it was.
     Music is told directly so the bus moves now, not on its next poll. */
  function mute(on) {
    set(K_MUTE, on);
    if (NEU.music) NEU.music.refresh();
  }

  /* A letter typed into a field is not a mute. */
  function typing() {
    var a: any = document.activeElement || {};
    var ce = a.getAttribute ? a.getAttribute('contenteditable') : null;
    return /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || '') ||
           a.isContentEditable === true || (ce !== null && ce !== 'false');
  }


  /* ── the debugger ───────────────────────────────────────────────
     Off by default. While on it keeps a bounded, timestamped log of game
     state only: key codes and click targets (never typed text), room and
     fight changes, a frame-time sample every two seconds, console and page
     errors (with stacks), and settings changes. Transitions are logged
     where they happen — engine.enter, plat.open, boss.open/close, the
     scal/polt/rhythm phase setters, save flush/load, quest marks — each
     with a snapshot of the rest of the state; the old 0.5s poll remains
     only as a safety net for settings flags. It lives in memory (a ring:
     the oldest entry is dropped past DBG_CAP), goes nowhere on its own,
     and leaves only when the player copies or downloads the report
     (text, or JSON for machine reading). */
  var DBG_CAP = 4000, DBG_MSG = 320, DBG_STACK = 1200;
  function makeRing(cap) {
    var buf = [], head = 0, total = 0;
    return {
      push: function (e) {
        if (buf.length < cap) buf.push(e); else { buf[head] = e; head = (head + 1) % cap; }
        total++;
      },
      list: function () { return buf.slice(head).concat(buf.slice(0, head)); },
      get dropped() { return total - buf.length; },
      clear: function () { buf = []; head = 0; total = 0; }
    };
  }
  /* The report is plain text: one header block, then `+seconds  kind  message`. */
  function fmtReport(entries, dropped, head) {
    var out = ['neu debug report', ''];
    for (var k in head) if (head.hasOwnProperty(k)) out.push(k + ': ' + head[k]);
    out.push('entries: ' + entries.length + (dropped ? ' (oldest ' + dropped + ' dropped)' : ''), '');
    entries.forEach(function (e) {
      out.push('+' + (e.t / 1000).toFixed(2) + 's  ' + e.k + '  ' + e.m);
      if (e.s) e.s.split('\n').slice(0, 10).forEach(function (ln) { out.push('    ' + ln); });
    });
    return out.join('\n') + '\n';
  }
  var ring = makeRing(DBG_CAP), dbgOn = false, dbgT0 = 0, dbgOff = [];
  function dbgNow() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()) - dbgT0; }
  function dbgLog(kind, msg, stack?) {
    if (!dbgOn) return;
    var e: any = { t: Math.max(0, dbgNow()), k: kind, m: String(msg).replace(/\s+/g, ' ').slice(0, DBG_MSG) };
    if (stack) e.s = String(stack).slice(0, DBG_STACK);
    ring.push(e);
  }
  /* The transition-relevant slice of the live state. hp is deliberately
     NOT a key field (it changes every hit and would flood the ring);
     it rides along in dbgSnap() whenever another field actually flips. */
  function dbgState() {
    var s: any = {}, w: any = null;
    try { w = NEU.engine && NEU.engine.where ? NEU.engine.where() : null; } catch (e) {}
    s.room = w ? w.room + '@' + (w.spawn || '-') : '-';
    try { var pid = NEU.plat && NEU.plat.levelId ? NEU.plat.levelId() || '' : '';
      s.plat = pid || '-';
      s.platMode = pid ? (NEU.plat.celOn && NEU.plat.celOn() ? 'cel' : 'plat') : '-'; } catch (e) { s.plat = '?'; s.platMode = '?'; }
    try { s.fight = (NEU.boss && NEU.boss.active) || '-'; } catch (e) { s.fight = '?'; }
    try { s.scal = NEU.scal && NEU.scal.active ? 'p' + NEU.scal.phase + ' L' + (NEU.scalAtk && NEU.scalAtk.level ? NEU.scalAtk.level() : '?') + ' ' + NEU.scal.mode : '-'; } catch (e) { s.scal = '?'; }
    try { s.polt = NEU.polt && NEU.polt.running ? 'p' + NEU.polt.phase : '-'; } catch (e) { s.polt = '?'; }
    try { s.rhythm = NEU.rhythm && NEU.rhythm.running ? 'r' + NEU.rhythm.songIndex : '-'; } catch (e) { s.rhythm = '?'; }
    try { s.quiz = NEU.quiz && NEU.quiz.running ? 'p' + NEU.quiz.phase + ' i' + NEU.quiz.index + ' s' + NEU.quiz.score : '-'; } catch (e) { s.quiz = '?'; }
    s.mini = NEU.activeMinigame || '-';
    try { if (s.mini !== '-') {
      if (s.mini === 'plat') s.mini += ':' + (s.platMode || 'plat') + (s.plat !== '-' ? ':' + s.plat : '');
      else if (s.mini === 'rhythm' && NEU.rhythm) s.mini += ':r' + NEU.rhythm.songIndex;
      else if (s.mini === 'quiz' && NEU.quiz && NEU.quiz.running) s.mini += ':p' + NEU.quiz.phase;
    } } catch (e) {}
    return s;
  }
  function dbgSnap() {
    var st = dbgState(), out: any = [], k;
    for (k in st) if (Object.prototype.hasOwnProperty.call(st, k) && st[k] !== '-') out.push(k + '=' + st[k]);
    try { var d: any = NEU.engine && NEU.engine.debug && NEU.engine.debug.player; if (d) out.push('pos=' + (d.x | 0) + ',' + (d.y | 0)); } catch (e) {}
    try { if (NEU.scal && NEU.scal.active) out.push('bossHP=' + NEU.scal.hp + ' soulHP=' + NEU.scal.soulHP + ' tp=' + Math.round(NEU.scal.tp * 100) + '%'); } catch (e) {}
    try { if (NEU.polt && NEU.polt.running) out.push('poltHP=' + NEU.polt.hp); } catch (e) {}
    try { var ps: any = NEU.plat && NEU.plat.state; if (ps && NEU.plat.levelId && NEU.plat.levelId()) out.push('platHP=' + ps.hp + ' ppos=' + (ps.x | 0) + ',' + (ps.y | 0)); } catch (e) {}
    try { var sd: any = NEU.save && NEU.save.data; if (sd) out.push('saveRoom=' + (sd.room || '-') + ' coins=' + sd.coins); } catch (e) {}
    try { var rs: any = NEU.rhythm && NEU.rhythm.state; if (NEU.rhythm && NEU.rhythm.running && rs && typeof rs.score === 'number') out.push('rhythmScore=' + Math.floor(rs.score)); } catch (e) {}
    try { if (NEU.perf) { var pf: any = NEU.perf.stats && NEU.perf.stats(); if (pf && pf.n > 0) out.push('fps=' + Math.round(pf.fps));
      var dg = NEU.perf.adaptLevel; if (dg === undefined && NEU.juice) dg = NEU.juice.degrade;
      if (dg !== undefined && dg !== null) out.push('degrade=' + dg); } } catch (e) {}
    try { if (NEU.juice) { if (NEU.juice.activeParticles) out.push('parts=' + NEU.juice.activeParticles());
      if (NEU.juice.activeBooms !== undefined) out.push('booms=' + NEU.juice.activeBooms); } } catch (e) {}
    try { var fl2: any = NEU.save && NEU.save.data && NEU.save.data.flags; if (fl2) out.push('flags=' + Object.keys(fl2).length); } catch (e) {}
    try { if (NEU.save && NEU.save.playtime) out.push('playtime=' + Math.round(NEU.save.playtime())); } catch (e) {}
    return out.join(' ').slice(0, 640);
  }
  var dbgLast: any = null;
  /* Called at the real choke points (engine.enter, boss open/close, the
     phase setters, save apply/flush, plat open) and by the safety-net
     poll. Logs only fields that actually changed, plus a snapshot. */
  function dbgTransition(why) {
    if (!dbgOn) return;
    var cur = dbgState(), changed: any = [], k;
    if (!dbgLast) { dbgLog('state', (why || 'init') + '  |  ' + dbgSnap()); dbgLast = cur; return; }
    for (k in cur) if (cur[k] !== dbgLast[k]) changed.push(k + ' ' + dbgLast[k] + ' -> ' + cur[k]);
    if (changed.length) dbgLog('state', changed.join('; ') + '  |  ' + dbgSnap());
    dbgLast = cur;
  }
  function dbgFlags() {
    var f = NEU.save && NEU.save.data && NEU.save.data.flags, o: any = {};
    if (f) for (var k in f) if (f.hasOwnProperty(k) && (k.indexOf('opt_') === 0 || k === K_BOSSIND)) o[k] = f[k];
    return o;
  }
  function dbgWhere() {
    return { room: NEU.engine && NEU.engine.room || '-', fight: NEU.boss && NEU.boss.active || '-',
             tier: NEU.boss && NEU.boss.tier || '-' };
  }
  var dbgGL: any = null;
  function dbgWebgl() {
    if (dbgGL !== null) return dbgGL;
    dbgGL = '-';
    try {
      var cv = document.createElement('canvas');
      var gl: any = cv.getContext('webgl2') || cv.getContext('webgl');
      if (gl) {
        var ext = gl.getExtension('WEBGL_debug_renderer_info');
        var rend = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
        if (rend) dbgGL = String(rend).replace(/\s+/g, ' ').slice(0, 160);
      }
    } catch (e) { dbgGL = '-'; }
    return dbgGL;
  }
  function dbgRoute() {
    try {
      var q = new URLSearchParams(location.search), parts: any = [];
      var rm = q.get('room'); if (rm) parts.push('room=' + String(rm).slice(0, 80));
      var en = q.get('encounter'); if (en) parts.push('encounter=' + String(en).slice(0, 80));
      var base = String(location.pathname || '/').split('/').pop() || '/';
      return base + (parts.length ? '?' + parts.join('&') : '');
    } catch (e) { return '-'; }
  }
  function dbgHeader() {
    var w = dbgWhere(), f = dbgFlags(), fl = [], k;
    for (k in f) if (Object.prototype.hasOwnProperty.call(f, k)) fl.push(k + '=' + f[k]);
    var appVer: any = '-';
    try { appVer = (NEU as any).VERSION || (NEU as any).appVersion || '-'; } catch (e) {}
    var saveVer: any = '-';
    try { saveVer = NEU.save && NEU.save.VERSION !== undefined ? NEU.save.VERSION : '-'; } catch (e) {}
    var red = '-', coarse = '-';
    try { red = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'on' : 'off'; } catch (e) { try { red = M.reduced() ? 'on' : 'off'; } catch (e2) {} }
    try { coarse = matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine'; } catch (e) {}
    var flagCount: any = '-';
    try { var fa: any = NEU.save && NEU.save.data && NEU.save.data.flags; flagCount = fa ? Object.keys(fa).length : '-'; } catch (e) {}
    var play = '-';
    try { if (NEU.save && NEU.save.playtime) play = Math.round(NEU.save.playtime()) + 's'; } catch (e) {}
    var vp = '-';
    try { vp = innerWidth + 'x' + innerHeight + ' @' + (devicePixelRatio || 1) + 'x'; } catch (e) {}
    return {
      saved: new Date().toISOString(), debugger: dbgOn ? 'on' : 'off',
      version: String(appVer), saveVersion: String(saveVer), route: dbgRoute(),
      room: w.room, fight: w.fight, difficulty: w.tier, viewport: vp,
      reducedMotion: red, pointer: coarse, webgl: dbgWebgl(),
      playtime: play, flagCount: flagCount,
      settings: fl.join(' ') || '-', settingsObj: f,
      state: dbgSnap() || '-',
      capture: 'last ' + DBG_CAP + ' events only (bounded ring, oldest dropped); the debugger records only while on; room/fight/phase/save transitions are hooked where they happen, with a 0.5s poll left only as a safety net for settings; errors carry stacks; typed text is never recorded'
    };
  }
  function debugReport() {
    var h: any = dbgHeader();
    delete h.settingsObj;
    return fmtReport(ring.list(), ring.dropped, h);
  }
  function debugReportJSON() {
    var h: any = dbgHeader(), f = h.settingsObj || {};
    delete h.settingsObj; delete h.settings;
    h.app = 'neu debug report'; h.settings = f;
    h.dropped = ring.dropped; h.entries = ring.list();
    return JSON.stringify(h, null, 1);
  }
  function dbgStop() { dbgOff.forEach(function (f) { f(); }); dbgOff = []; }
  function dbgStart() {
    var seen = dbgFlags(), i: any;
    var onKey = function (e) {
      if (e.repeat || typing()) return;
      dbgLog('key', (e.ctrlKey ? 'ctrl+' : '') + (e.shiftKey ? 'shift+' : '') + e.code);
    };
    var onPtr = function (e) {
      var t = e.target || {};
      dbgLog('click', (t.id || t.tagName || '?') + ' @' + Math.round(e.clientX) + ',' + Math.round(e.clientY));
    };
    var onErr = function (e) {
      if (e.target && e.target !== window) return;   /* element load errors are onRes */
      dbgLog('error', (e.message || 'error') + (e.filename ? ' @' + e.filename.split('/').pop() + ':' + e.lineno : ''), e.error && e.error.stack);
    };
    var onRej = function (e) { dbgLog('error', 'unhandled rejection: ' + (e.reason && e.reason.message || e.reason), e.reason && e.reason.stack); };
    addEventListener('keydown', onKey, true);
    addEventListener('pointerdown', onPtr, true);
    /* capture: a failed image/script/audio load fires `error` on its element and never bubbles */
    var onRes = function (e) {
      var t = e.target;
      if (t && t !== window && (t.src || t.href)) dbgLog('asset', 'failed to load ' + String(t.src || t.href).split('/').slice(-2).join('/') + ' (' + String(t.tagName || '?').toLowerCase() + ')');
    };
    var onVis = function () { dbgLog('page', document.hidden ? 'hidden' : 'visible'); };
    addEventListener('error', onErr);
    addEventListener('error', onRes, true);
    addEventListener('unhandledrejection', onRej);
    document.addEventListener('visibilitychange', onVis);
    dbgOff.push(function () {
      removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onPtr, true);
      removeEventListener('error', onErr); removeEventListener('error', onRes, true);
      removeEventListener('unhandledrejection', onRej); document.removeEventListener('visibilitychange', onVis);
    });
    ['error', 'warn'].forEach(function (lv) {
      var orig = console[lv];
      console[lv] = function () {
        var st: any = null;
        var parts = Array.prototype.map.call(arguments, function (a) {
          if (a && a.stack && !st) st = a.stack;
          return a && a.message ? a.message : typeof a === 'object' ? '[object]' : a;
        });
        dbgLog('console.' + lv, parts.join(' '), st);
        return orig.apply(console, arguments);
      };
      dbgOff.push(function () { console[lv] = orig; });
    });
    /* Rooms and fights log at their own choke points (dbgTransition);
       this poll is only the safety net for settings flags, which have
       no single setter to hook. */
    i = setInterval(function () {
      var f = dbgFlags(), k;
      dbgTransition('poll');
      for (k in f) if (f[k] !== seen[k]) dbgLog('setting', k + ' ' + seen[k] + ' -> ' + f[k]);
      for (k in seen) if (!(k in f)) dbgLog('setting', k + ' ' + seen[k] + ' -> unset');
      seen = f;
    }, 500);
    dbgOff.push(function () { clearInterval(i); });
    /* frame times: a rAF loop that exists only while the debugger is on.
       Every long frame is logged the moment it lands (perf-hitch, with
       the scene and a state snapshot); the 2s window adds p50/p99 the
       way perf.js judges them. */
    var raf = 0, prev = 0, frames: any = [], slow = 0, since = 0;
    var dbgScene = function () { try { return NEU.perf && NEU.perf.scene ? NEU.perf.scene() : '-'; } catch (e) { return '-'; } };
    var tick = function (now) {
      if (prev) {
        var d = now - prev; frames.push(d); if (d > 33.4) slow++;
        if (d > 100) dbgLog('perf-hitch', d.toFixed(1) + 'ms in ' + dbgScene() + '  |  ' + dbgSnap());
        if (now - since >= 2000) {
          var a = frames.slice().sort(function (x, y) { return x - y; }), nn = a.length, sum = 0, j;
          for (j = 0; j < nn; j++) sum += a[j];
          if (nn) dbgLog('perf', Math.round(1000 * nn / sum) + ' fps, p50 ' + a[(nn * 0.5) | 0].toFixed(1) + 'ms p99 ' + a[Math.min(nn - 1, (nn * 0.99) | 0)].toFixed(1) + 'ms worst ' + a[nn - 1].toFixed(1) + 'ms, ' + slow + ' slow of ' + nn + ', ' + dbgScene());
          frames = []; slow = 0; since = now;
        }
      } else since = now;
      prev = document.hidden ? 0 : now;   /* backgrounding is not a stutter */
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    dbgOff.push(function () { cancelAnimationFrame(raf); });
  }
  function debugOn(on) {
    on = !!on;
    if (on === dbgOn) return;
    if (on) { dbgT0 = dbgT0 || (typeof performance !== 'undefined' ? performance.now() : Date.now()); dbgOn = true; dbgLog('debugger', 'on'); dbgStart(); dbgTransition('debugger-on'); }
    else { dbgLog('debugger', 'off'); dbgOn = false; dbgStop(); }
  }
  function copyText(text) {
    var done = function () { return true; };
    if (navigator.clipboard && navigator.clipboard.writeText)
      return navigator.clipboard.writeText(text).then(done, function () { return legacyCopy(text); });
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (x) { ok = false; }
    ta.remove();
    return ok;
  }
  function downloadText(text, name?, mime?) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' }));
    a.download = name || 'neu-debug-report.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ── the panel ──────────────────────────────────────────────────*/
  var panel = null, btn = null, open_ = false, wasPlaying = false;
  /* The element that had focus when the panel opened. close() hands focus
     back to it; the gear is the fallback if it has since left the page. */
  var returnTo = null;

  function row(id, label, hint, cb) {
    var r = document.createElement('div');
    r.className = 'sett__row';

    var l = document.createElement('label');
    l.className = 'sett__lbl';
    l.id = id + 'L';
    l.textContent = label;
    if (hint) {
      var s = document.createElement('small');
      s.textContent = hint;
      l.appendChild(s);
    }

    var dots = document.createElement('span');
    dots.className = 'sett__dots';

    var sw = document.createElement('button');
    sw.className = 'sett__sw';
    sw.id = id;
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-labelledby', l.id);
    sw.setAttribute('aria-checked', 'false');

    function syncText() {
      var on = sw.getAttribute('aria-checked') === 'true';
      sw.textContent = '◀ ' + (on ? 'ON' : 'OFF') + ' ▶';
    }
    sw._sync = syncText;

    sw.addEventListener('click', function () {
      var on = sw.getAttribute('aria-checked') === 'true';
      sw.setAttribute('aria-checked', String(!on));
      syncText();
      cb(!on);
      dbgLog('setting', id + ' ' + (!on ? 'on' : 'off'));
    });
    syncText();

    r.appendChild(l);
    r.appendChild(dots);
    r.appendChild(sw);
    return r;
  }

  /* A range, not a mute switch plus a level. Zero IS the mute, and one
     control that goes to zero is one thing to find rather than two
     that can disagree with each other. */
  function slider(id, label, hint, get, set_, after?, cfg?) {
    cfg = cfg || {};
    var lo = cfg.min === undefined ? 0 : cfg.min;
    var hi = cfg.max === undefined ? 100 : cfg.max;
    var st = cfg.step === undefined ? 5 : cfg.step;
    var fmt = cfg.text || function (v) { return +v === 0 ? 'off' : v + '%'; };
    var r = document.createElement('div');
    r.className = 'sett__row';

    var l = document.createElement('label');
    l.className = 'sett__lbl';
    l.id = id + 'L';
    l.setAttribute('for', id);
    l.textContent = label;
    if (hint) {
      var s = document.createElement('small');
      s.textContent = hint;
      l.appendChild(s);
    }

    var dots = document.createElement('span');
    dots.className = 'sett__dots';

    var wrap = document.createElement('div');
    wrap.className = 'sett__val-wrap';
    var leftArr = document.createElement('span');
    leftArr.className = 'sett__arrow';
    leftArr.textContent = '◀';
    var rightArr = document.createElement('span');
    rightArr.className = 'sett__arrow';
    rightArr.textContent = '▶';

    var rg = document.createElement('input');
    rg.className = 'sett__rng';
    rg.id = id;
    rg.type = 'range';
    rg.min = String(lo); rg.max = String(hi); rg.step = String(st);
    rg.value = String(get());
    rg.setAttribute('aria-labelledby', l.id);
    /* not called label(): a function declaration would shadow the
       label PARAMETER above and print its own source as the row name */
    function vtext() { rg.setAttribute('aria-valuetext', fmt(+rg.value)); }
    function push() { set_(+rg.value); vtext(); }
    rg.addEventListener('input', push);
    rg.addEventListener('change', function () { push(); dbgLog('setting', id + ' -> ' + rg.value); if (after) after(+rg.value); });
    /* Label only. Building the panel must not WRITE a value: that turned
       an old save's "no shake" into 100 % before anyone touched it. */
    vtext();

    wrap.appendChild(leftArr);
    wrap.appendChild(rg);
    wrap.appendChild(rightArr);

    r.appendChild(l);
    r.appendChild(dots);
    r.appendChild(wrap);
    return r;
  }

  /* The one-line tier description belongs to menu.js, which owns the
     tier picker. settings.js loads first, so read it only when the panel
     is drawn or the slider moves — by then the menu has been built. */
  function diffFx(v) {
    var id = NEU.diff && NEU.diff.list ? NEU.diff.list()[v] : null;
    if (id && NEU.menu && NEU.menu.effect) return NEU.menu.effect(id);
    return NEU.diff && NEU.diff.name ? NEU.diff.name(v) :
      'changes how hard the fights press you.';
  }

  function paintDiff(v?) {
    var rg = document.getElementById('settDiff');
    var fx = document.getElementById('settDiffFx');
    var tier = v === undefined ? (NEU.diff ? NEU.diff.index() : 2) : v;
    /* Always sync the slider: refresh() calls with no tier after the tier
       changed elsewhere (menu picker, a tab reset, a loaded slot), and the
       description text already followed the tier while the thumb did not. */
    if (rg) {
      rg.value = String(tier);
      rg.setAttribute('aria-valuetext', NEU.diff && NEU.diff.name ? NEU.diff.name(tier) : String(tier));
    }
    if (fx) {
      fx.textContent = diffFx(tier);
      if (NEU.glyph) {
        var copy = document.createElement('span');
        copy.className = 'glyph__copy';
        copy.textContent = fx.textContent;
        fx.textContent = '';
        fx.appendChild(NEU.glyph.meter(tier + 1));
        fx.appendChild(copy);
      }
    }
  }

  /* Three choices, one of them picked: a radiogroup of buttons, arrow
     keys move the pick (WAI-ARIA radio pattern). A switch cannot say
     "follow my device", and that is the default most people need. */
  function seg(id, label, hint, opts, get, set_) {
    var r = document.createElement('div');
    r.className = 'sett__row sett__row--seg';
    var l = document.createElement('span');
    l.className = 'sett__lbl';
    l.id = id + 'L';
    l.textContent = label;
    var s = document.createElement('small');
    s.textContent = hint;
    l.appendChild(s);

    var dots = document.createElement('span');
    dots.className = 'sett__dots';

    var g = document.createElement('div');
    g.className = 'sett__seg';
    g.id = id;
    g.setAttribute('role', 'radiogroup');
    g.setAttribute('aria-labelledby', l.id);
    var btns = [];
    function paint() {
      var v = get();
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-v') === v;
        btns[i].setAttribute('aria-checked', String(on));
        btns[i].tabIndex = -1;  /* never a tab stop: arrows move inside the group */
      }
    }
    opts.forEach(function (o, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sett__opt';
      b.setAttribute('role', 'radio');
      b.setAttribute('data-v', o[0]);
      b.textContent = o[1];
      b.addEventListener('click', function () { set_(o[0]); paint(); b.focus(); });
      b.addEventListener('keydown', function (e) {
        var d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 :
                (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        btns[(i + d + btns.length) % btns.length].click();
      });
      btns.push(b);
      g.appendChild(b);
    });
    g._paint = paint;
    paint();
    r.appendChild(l);
    r.appendChild(dots);
    r.appendChild(g);
    return r;
  }

  function deviceLine() {
    return M.device ? 'your device asks for less motion, so calm is on. ' +
                      'pick "full" below to change it here, or on your device: ' + M.steps() :
                      'your device does not ask for less motion.';
  }

  /* One click for people who just want it calm. Presets are what
     God of War Ragnarök and The Last of Us Part II lead with. */
  /* Milder than calmAll: gentler shake (not off), fewer particles,
     slower dialogue text, and a 120 frame cap at high-Hz panels.
     Writes the ordinary flags, so any later explicit pick on those
     rows simply replaces its piece (P0-45, P1-12). */
  function comfortAll() {
    if (NEU.save) {
      NEU.save.flag(K_SHAKEPCT, 25); NEU.save.flag(K_PARTCAP, 160);
      NEU.save.flag(K_TEXTSLOW, 1); NEU.save.flag(K_FPSCAP, '120');
    }
    apply(); refresh();
  }
  function calmAll() {
    M.set('reduced', 'reduced');
    if (NEU.save) {
      NEU.save.flag(K_SHAKEPCT, 0); NEU.save.flag(K_STOP, 1); NEU.save.flag(K_PART, 1);
      NEU.save.flag(K_PHOTOSENS, 1); NEU.save.flag(K_PARTCAP, 160);
    }
    apply(); refresh();
  }
  function defaults() {
    M.set('full', 'full');   /* MAX: full motion + full flashing by default */
    if (NEU.save) {
      NEU.save.flag(K_SHAKEPCT, 100); NEU.save.flag(K_SHAKE, 0); NEU.save.flag(K_STOP, 0); NEU.save.flag(K_ZOOM, 100);
      NEU.save.flag(K_PART, 0); NEU.save.flag(K_TEXT, 0); NEU.save.flag(K_TEXTSIZE, 100); NEU.save.flag(K_TEXTSLOW, 0); NEU.save.flag(K_RELAX, 0);
      NEU.save.flag(K_HINTS, 1);
      NEU.save.flag(K_PHOTOSENS, 0); NEU.save.flag(K_PARTCAP, 500); NEU.save.flag(K_OVERLAY, 100);
      NEU.save.flag(K_MASTER, 100); NEU.save.flag(K_SFX, 100); NEU.save.flag(K_UI, 100);
      NEU.save.flag(K_MUSIC, 100); NEU.save.flag(K_MUTE, 0);
      NEU.save.flag(K_MUSICMUTE, 0); NEU.save.flag(K_SFXMUTE, 0); NEU.save.flag(K_UIMUTE, 0);
      NEU.save.flag(K_CONSOLE, 1); NEU.save.flag(K_TEXTSPEED, 'standard'); NEU.save.flag(K_WAIT, 0); NEU.save.flag(K_FPSCAP, 'auto');
      NEU.save.flag(K_BOSSIND, true); NEU.save.flag(K_DEBUG, 0);
      NEU.save.flag(K_CONTRAST, 0); NEU.save.flag(K_CUES, 0); NEU.save.flag(K_COLOUR, 'standard');
      NEU.save.flag(K_TOUCH, 'auto'); NEU.save.flag(K_TOUCH_LAYOUT, 'stick');
      NEU.save.flag(K_TOUCH_SIZE, 'm'); NEU.save.flag(K_TOUCH_OPACITY, 'mid');
      NEU.save.flag(K_TOUCH_HAPTICS, 'on'); NEU.save.flag(K_TOUCH_SWAP, 'normal');
      NEU.save.flag(K_TOUCH_POS, null);
    }
    if (NEU.diff) NEU.diff.set('medium');   /* the global reset reaches every tab; Config's lives in its own tab reset too */
    apply(); refresh();
  }

  var currentCat = 'config';
  var catBtns = [];
  var panes: any = {};

  function selectCategory(catName) {
    currentCat = catName;
    for (var i = 0; i < catBtns.length; i++) {
      var b = catBtns[i];
      var isSel = b.getAttribute('data-cat') === catName;
      b.setAttribute('aria-selected', String(isSel));
      if (isSel) b.classList.add('is-active');
      else b.classList.remove('is-active');
      b.tabIndex = -1;  /* never a tab stop: arrows move between categories */
    }
    for (var name in panes) {
      if (panes.hasOwnProperty(name)) {
        panes[name].hidden = (name !== catName);
      }
    }
  }

  /* Keybinds page: one row per NEU.keys.rows() entry, so the labels, the
     ??? for verbs not met yet and the fixed keys come from keys.js alone.
     Enter or click starts capture; Esc cancels; conflicts swap. */
  var KEY_GLYPH = { w: 'arrow', a: 'arrow', s: 'arrow', d: 'arrow', z: 'sword', x: 'dash',
    Shift: 'target', c: 'fire', r: 'reset', i: 'bag', Tab: 'list', m: 'sound', e: 'open' };
  function drawKeys() {
    var host = document.getElementById('settKeys');
    if (!host || !NEU.keys) return;
    host.textContent = '';
    NEU.keys.rows().forEach(function (r) {
      var line = document.createElement('div');
      line.className = 'sett__row';
      var l = document.createElement('span');
      l.className = 'sett__lbl';
      if (NEU.glyph) NEU.glyph.put(l, r.def && r.label !== '???' ? KEY_GLYPH[r.def] : 'key', r.label);
      else l.textContent = r.label;
      var kd = document.createElement('small');
      kd.textContent = r.fixed ? 'fixed key — cannot be rebound.' :
        'click, then press a key. conflicts swap places.';
      l.appendChild(kd);
      line.appendChild(l);

      var dots = document.createElement('span');
      dots.className = 'sett__dots';
      line.appendChild(dots);

      if (r.fixed) {
        var kt = document.createElement('span');
        kt.className = 'sett__keytext';
        kt.textContent = r.key;
        line.appendChild(kt);
        host.appendChild(line);
        return;
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = r.def === 'e' ? 'sett__key-ext' : 'sett__key';
      b.setAttribute('aria-label', r.label + ' — ' + r.key.toUpperCase());
      b.textContent = '◀ ' + (r.key ? r.key.toUpperCase() : r.def) + ' ▶';

      function startCapture() {
        var note = document.getElementById('settKeyNote');
        b.setAttribute('aria-label', 'press a key…');
        if (NEU.glyph) NEU.glyph.put(b, 'key', 'press a key…');
        else b.textContent = 'press a key…';
        NEU.keys.capture(function (k) {
          if (k !== null) {
            var res = NEU.keys.set(r.def, k);
            var other = res.swapped;
            if (note) {
              note.textContent = !res.ok ? res.why :
                other ? 'swapped with ' + other + '.' : '';
            }
          }
          drawKeys();
        });
      }

      b.addEventListener('click', startCapture);
      line.appendChild(b);
      host.appendChild(line);
    });
    drawLatches();
  }

  function drawLatches() {
    var row = document.getElementById('settLatches');
    if (!row || !NEU.keys || !NEU.keys.latchable) return;
    var old = row.querySelectorAll('.sett__act');
    for (var i = 0; i < old.length; i++) old[i].remove();
    NEU.keys.latchable.forEach(function (def) {
      var r: any = null;
      NEU.keys.rows().forEach(function (x) { if (x.def === def) r = x; });
      var lb = document.createElement('button');
      lb.type = 'button';
      lb.className = 'sett__act';
      var isTog = NEU.keys.latchMode(def) === 'toggle';
      lb.textContent = (r ? r.label : def) + ': ' + (isTog ? 'toggle' : 'hold');
      lb.setAttribute('aria-label', (r ? r.label : def) + ' — hold, or toggle with one tap');
      lb.addEventListener('click', function () {
        NEU.keys.setLatchMode(def, NEU.keys.latchMode(def) === 'toggle' ? 'hold' : 'toggle');
        drawLatches();
      });
      row.appendChild(lb);
    });
  }

  function build() {
    panel = document.createElement('div');
    panel.className = 'sett';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'settings');

    var box = document.createElement('div');
    box.className = 'sett__box console-panel';

    var h = document.createElement('h2');
    h.className = 'sett__h';
    h.textContent = 'settings';

    var x = document.createElement('button');
    x.className = 'sett__x';
    x.type = 'button';
    x.setAttribute('aria-label', 'close settings');
    x.textContent = '\u00d7';
    x.addEventListener('click', close);

    box.appendChild(h);
    box.appendChild(x);

    var twoPane = document.createElement('div');
    twoPane.className = 'sett__two-pane';

    var catsNav = document.createElement('nav');
    catsNav.className = 'sett__cats';
    catsNav.setAttribute('role', 'tablist');
    catsNav.setAttribute('aria-label', 'settings categories');

    var panesContainer = document.createElement('div');
    panesContainer.className = 'sett__panes';

    var CATEGORIES = [
      ['config', 'Config'],
      ['keybinds', 'Keybinds'],
      ['sound', 'Sound'],
      ['display', 'Display'],
      ['accessibility', 'Accessibility']
    ];

    catBtns = [];
    panes = {};

    CATEGORIES.forEach(function (cat) {
      var catId = cat[0];
      var catLabel = cat[1];

      var catBtn = document.createElement('button');
      catBtn.type = 'button';
      catBtn.className = 'sett__cat' + (catId === currentCat ? ' is-active' : '');
      catBtn.setAttribute('data-cat', catId);
      catBtn.setAttribute('role', 'tab');
      catBtn.setAttribute('aria-selected', catId === currentCat ? 'true' : 'false');
      catBtn.tabIndex = -1;
      catBtn.textContent = catLabel;

      catBtn.addEventListener('click', function () {
        selectCategory(catId);
        catBtn.focus();
      });

      catsNav.appendChild(catBtn);
      catBtns.push(catBtn);

      var p = document.createElement('div');
      p.className = 'sett__pane';
      p.id = 'pane-' + catId;
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('aria-label', catLabel);
      p.hidden = (catId !== currentCat);
      panes[catId] = p;
      panesContainer.appendChild(p);
    });

    /* 1. Config pane */
    var pConfig = panes.config;

    /* Seven tiers, the same list diff.js owns. NEU.diff.set writes the
       opt_diff flag immediately; fights sample it on entry and retry.
       First in the pane: at 720p the rest scrolls, this one does not. */
    var diffRow = slider('settDiff', 'difficulty',
        'tiers change boss fights and plat forgiveness — cel is untouched. takes effect on the next fight.',
        function () { return NEU.diff ? NEU.diff.index() : 2; },
        function (v) {
          if (v === 0 && NEU.diff && NEU.diff.botUnlocked && !NEU.diff.botUnlocked()) {
            if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
            if (fx) fx.textContent = '* locked. clear easy first.';
            paintDiff(NEU.diff.index());
            return;
          }
          if (v >= 5 && NEU.diff && v !== NEU.diff.index()) { askTier(v); return; }
          hideAsk();
          if (NEU.diff && NEU.diff.list) NEU.diff.set(NEU.diff.list()[v]);
          paintDiff(v);
        }, null,
        { min: 0, max: 6, step: 1,
          text: function (v) { return NEU.diff && NEU.diff.name ? NEU.diff.name(v) : String(v); } });
    var fx = document.createElement('small');
    fx.className = 'sett__fx';
    fx.id = 'settDiffFx';
    fx.setAttribute('aria-live', 'polite');
    diffRow.querySelector('.sett__lbl').appendChild(fx);
    diffRow.id = 'settDiffRow';
    pConfig.appendChild(diffRow);

    /* The two top tiers cost something real, so the slider asks first and
       writes nothing until yes. */
    var ask = document.createElement('div');
    ask.id = 'settDiffConfirm';
    ask.setAttribute('role', 'group');
    ask.setAttribute('aria-live', 'polite');
    ask.hidden = true;
    var askMsg = document.createElement('span');
    var askYes = document.createElement('button');
    askYes.type = 'button'; askYes.id = 'settDiffYes'; askYes.className = 'sett__opt'; askYes.textContent = 'yes';
    var askNo = document.createElement('button');
    askNo.type = 'button'; askNo.id = 'settDiffNo'; askNo.className = 'sett__opt'; askNo.textContent = 'no';
    ask.appendChild(askMsg); ask.appendChild(askYes); ask.appendChild(askNo);
    var askTier_ = 0;
    function hideAsk() { ask.hidden = true; }
    function askTier(v) {
      askTier_ = v;
      askMsg.textContent = v === 5 ? 'ultrakill: half your HP, faster everything. sure?' :
                                     'final breath: 1 HP. no heals. sure?';
      ask.hidden = false;
      /* Keyboard: Tab never reaches these buttons, and the slider's own
         arrows only adjust it, so put focus on the safe answer. Arrows
         toggle yes/no in the pane handler below; answering returns
         focus to the slider instead of dropping it on <body>. */
      askNo.focus();
    }
    askYes.addEventListener('click', function () {
      NEU.diff.set(NEU.diff.list()[askTier_]); hideAsk(); paintDiff(askTier_);
      var rg = document.getElementById('settDiff');
      if (rg) rg.focus();
    });
    askNo.addEventListener('click', function () {
      hideAsk(); paintDiff(NEU.diff.index());
      var rg = document.getElementById('settDiff');
      if (rg) rg.focus();
    });
    pConfig.appendChild(ask);

    pConfig.appendChild(seg('settMotion', 'motion',
        'full (default): every animation on. calm keeps things still unless you move them. device follows your system setting. the game works either way.',
        [['auto', 'device'], ['full', 'full'], ['reduced', 'calm']],
        function () { return M.pref; },
        function (v) { M.set(v, null); refresh(); }));
    pConfig.appendChild(seg('settFlashing', 'flashing',
        'full (default): impacts flash at full strength. calm dims impacts instead of flashing the screen white.',
        [['auto', 'match motion'], ['full', 'full'], ['reduced', 'calm']],
        function () { return M.flashPref; },
        function (v) { M.set(null, v); refresh(); }));
    pConfig.appendChild(slider('settFightZoom', 'fight zoom',
        '100% fills the screen with the whole box. above that it gets closer and follows you. the mouse wheel, or + and -, does the same mid-fight.',
        function () { return num(K_ZOOM, 100); }, function (v) { if (NEU.save) NEU.save.flag(K_ZOOM, v); }, null, { min: 50, max: 200, step: 25 }));
    pConfig.appendChild(slider('settShake', 'screen shake',
        'how hard hits rock the scene. zero is off. calm motion turns it off too.',
        shakePct,
        function (v) { if (NEU.save) NEU.save.flag(K_SHAKEPCT, v); apply(); },
        function (v) {
          if (v > 0 && !reducedNow() && NEU.juice && NEU.juice.shakeEl) NEU.juice.shakeEl(box, 'small');
        }));
    pConfig.appendChild(row('settHitstop', NEU.i18n ? NEU.i18n.t('settings.hitstop.label') : 'reduce hit-stop',
        NEU.i18n ? NEU.i18n.t('settings.hitstop.hint') : 'impacts land without the held frame', function (on) {
      set(K_STOP, on);
    }));
    pConfig.appendChild(row('settParticles', 'reduce particles',
        'hits leave no debris behind', function (on) {
      set(K_PART, on);
    }));
    pConfig.appendChild(seg('settPartBudget', 'particle budget',
        'full 500, low 160, minimal 100. decoration goes before hit and telegraph feedback.',
        [['500', 'full'], ['160', 'low'], ['100', 'minimal']],
        function () { return String(num(K_PARTCAP, 500)); },
        function (v) { if (NEU.save) NEU.save.flag(K_PARTCAP, +v); apply(); }));
    pConfig.appendChild(row('settBossInd', 'boss attack indicators',
        'show the warnings before boss attacks land. off hides them.', function (on) {
      if (NEU.save) NEU.save.flag(K_BOSSIND, !!on);
      apply();
    }));
    pConfig.appendChild(row('settDebug', 'debugger',
        'keeps the last 4000 events (inputs, rooms, fight phases, frame hitches, errors with stacks, save/load, settings) in memory only. older ones are dropped and the report says how many. nothing is sent anywhere.', function (on) {
      set(K_DEBUG, on);
    }));
    var dbgRow = document.createElement('div');
    dbgRow.className = 'sett__row';
    var dbgLbl = document.createElement('span');
    dbgLbl.className = 'sett__lbl';
    dbgLbl.textContent = 'debug report';
    var dbgD = document.createElement('small');
    dbgD.textContent = 'copy or download the captured event log for a bug report.';
    dbgLbl.appendChild(dbgD);
    var dbgSm = document.createElement('small');
    dbgSm.id = 'settDebugNote';
    dbgSm.setAttribute('aria-live', 'polite');
    dbgSm.textContent = 'a text file to paste into a bug report.';
    dbgLbl.appendChild(dbgSm);
    var dbgDots = document.createElement('span');
    dbgDots.className = 'sett__dots';
    var dbgBtns = document.createElement('div');
    dbgBtns.className = 'sett__val-wrap';
    function dbgBtn(id, text, fn) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sett__act'; b.id = id; b.textContent = text;
      b.addEventListener('click', fn);
      dbgBtns.appendChild(b);
    }
    dbgBtn('settDebugCopy', 'copy debug report', function () {
      Promise.resolve(copyText(debugReport())).then(function (ok) {
        dbgSm.textContent = ok ? 'copied.' : 'copy was blocked. use download.';
      });
    });
    dbgBtn('settDebugSave', 'download', function () { downloadText(debugReport()); dbgSm.textContent = 'saved as neu-debug-report.txt.'; });
    dbgBtn('settDebugJSON', 'json', function () { downloadText(debugReportJSON(), 'neu-debug-report.json', 'application/json'); dbgSm.textContent = 'saved as neu-debug-report.json.'; });
    dbgRow.appendChild(dbgLbl); dbgRow.appendChild(dbgDots); dbgRow.appendChild(dbgBtns);
    pConfig.appendChild(dbgRow);

    /* 2. Keybinds pane */
    var pKeys = panes.keybinds;
    var kh = document.createElement('div');
    kh.id = 'settKeys';
    pKeys.appendChild(kh);
    var kn = document.createElement('p');
    kn.className = 'sett__note';
    kn.id = 'settKeyNote';
    kn.setAttribute('aria-live', 'polite');
    pKeys.appendChild(kn);

    var resetRow = document.createElement('div');
    resetRow.className = 'sett__row';
    var resetLbl = document.createElement('span');
    resetLbl.className = 'sett__lbl';
    resetLbl.textContent = 'reset all keybinds';
    var resetD = document.createElement('small');
    resetD.textContent = 'every rebound key goes back to its default.';
    resetLbl.appendChild(resetD);
    var resetDots = document.createElement('span');
    resetDots.className = 'sett__dots';
    var kr = document.createElement('button');
    kr.type = 'button'; kr.className = 'sett__act'; kr.id = 'settKeysReset';
    kr.textContent = 'reset all keybinds';
    kr.addEventListener('click', function () {
      if (NEU.keys) NEU.keys.reset();
      kn.textContent = 'controls back to default.';
      drawKeys();
    });
    resetRow.appendChild(resetLbl);
    resetRow.appendChild(resetDots);
    resetRow.appendChild(kr);
    pKeys.appendChild(resetRow);

    var presetRow = document.createElement('div');
    presetRow.className = 'sett__row';
    var presetLbl = document.createElement('span');
    presetLbl.className = 'sett__lbl';
    presetLbl.textContent = 'one-hand presets';
    var presetD = document.createElement('small');
    presetD.textContent = 'every verb moves to one hand at once.';
    presetLbl.appendChild(presetD);
    var presetDots = document.createElement('span');
    presetDots.className = 'sett__dots';
    presetRow.appendChild(presetLbl);
    presetRow.appendChild(presetDots);
    ['lefthand', 'righthand'].forEach(function (nm) {
      var pb = document.createElement('button');
      pb.type = 'button';
      pb.className = 'sett__act';
      pb.textContent = nm === 'lefthand' ? 'left hand' : 'right hand';
      pb.addEventListener('click', function () {
        if (NEU.keys) NEU.keys.preset(nm);
        kn.textContent = nm + ' preset applied.';
        drawKeys();
      });
      presetRow.appendChild(pb);
    });
    pKeys.appendChild(presetRow);

    /* hold/toggle latches, one button per latchable verb: tap once and
       the verb stays down until the next tap (focus/grab while one-handed). */
    var latchRow = document.createElement('div');
    latchRow.className = 'sett__row';
    latchRow.id = 'settLatches';
    var latchLbl = document.createElement('span');
    latchLbl.className = 'sett__lbl';
    latchLbl.textContent = 'hold / toggle';
    var latchD = document.createElement('small');
    latchD.textContent = 'toggle: one tap holds the verb until the next tap.';
    latchLbl.appendChild(latchD);
    var latchDots = document.createElement('span');
    latchDots.className = 'sett__dots';
    latchRow.appendChild(latchLbl);
    latchRow.appendChild(latchDots);
    pKeys.appendChild(latchRow);
    drawLatches();

    pKeys.appendChild(seg('settTouch', 'touch controls',
      'on-screen mobile pad that adapts to each scene (stick, rhythm lanes, bosses).',
      [['auto', 'auto'], ['on', 'on'], ['off', 'off']],
      touchMode,
      function (v) { if (NEU.save) NEU.save.flag(K_TOUCH, v); apply(); }));
    pKeys.appendChild(seg('settTouchLayout', 'touch move',
      '8-way thumbstick or slideable d-pad on the left side.',
      [['stick', 'stick'], ['dpad', 'd-pad']],
      touchLayout,
      function (v) { if (NEU.save) NEU.save.flag(K_TOUCH_LAYOUT, v); apply(); }));
    pKeys.appendChild(seg('settTouchSize', 'touch size',
      'scale of the virtual buttons and stick.',
      [['s', 's'], ['m', 'm'], ['l', 'l']],
      touchSize,
      function (v) { if (NEU.save) NEU.save.flag(K_TOUCH_SIZE, v); apply(); }));
    pKeys.appendChild(seg('settTouchOpacity', 'touch opacity',
      'how faint the touch controls sit over the game.',
      [['low', 'low'], ['mid', 'mid'], ['high', 'high']],
      touchOpacity,
      function (v) { if (NEU.save) NEU.save.flag(K_TOUCH_OPACITY, v); apply(); }));
    pKeys.appendChild(seg('settTouchHaptics', 'touch haptics',
      'subtle vibration pulse on button presses (off under reduced motion).',
      [['on', 'on'], ['off', 'off']],
      touchHaptics,
      function (v) { if (NEU.save) NEU.save.flag(K_TOUCH_HAPTICS, v); apply(); }));
    pKeys.appendChild(seg('settTouchSwap', 'touch sides',
      'swap movement pad and action buttons for left-handed play.',
      [['normal', 'normal'], ['swap', 'swapped']],
      touchSwap,
      function (v) { if (NEU.save) NEU.save.flag(K_TOUCH_SWAP, v); apply(); }));

    var bl = document.createElement('p');
    bl.className = 'sett__note';
    bl.id = 'settBacklog';
    bl.textContent = 'recent text: nothing yet. lines you skip land here.';
    pKeys.appendChild(bl);

    /* 3. Sound pane */
    var pSound = panes.sound;
    /* Full mixer, Valorant-style: master / music / sfx / ui, each with
       its own level, its own mute (level kept), and a test button.
       Every value persists in the save file (opt_* flags). */
    function chanSlider(id, label, hint, key, after) {
      return slider(id, label, hint,
        function () { return num(key, 100); },
        function (v) {
          if (NEU.save) NEU.save.flag(key, v);
          if (after) after(v);
          if (NEU.music) NEU.music.refresh();
        });
    }
    function chanMute(id, label, hint, muteKey) {
      return row(id, label, hint, function (on) {
        if (NEU.save) NEU.save.flag(muteKey, on ? 0 : 1);
        if (NEU.music) NEU.music.refresh();
        apply();
      });
    }
    function testRow(label, hint, fn) {
      var r = document.createElement('div');
      r.className = 'sett__row';
      var l = document.createElement('span');
      l.className = 'sett__lbl';
      l.textContent = label;
      var s = document.createElement('small');
      s.textContent = hint;
      l.appendChild(s);
      var dots = document.createElement('span');
      dots.className = 'sett__dots';
      var dot = document.createElement('span');
      dot.className = 'sett__testdot';
      dot.setAttribute('aria-hidden', 'true');
      dots.appendChild(dot);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sett__act';
      b.textContent = 'test';
      b.setAttribute('aria-label', 'test ' + label);
      b.addEventListener('click', function () {
        fn();
        /* visual twin for the sound: pulse the dot so a silent player
           can verify the channel fired. Class stays 650ms. */
        dot.classList.remove('is-on');
        void dot.offsetWidth;
        dot.classList.add('is-on');
        setTimeout(function () { dot.classList.remove('is-on'); }, 650);
      });
      r.appendChild(l); r.appendChild(dots); r.appendChild(b);
      return r;
    }
    function jukeRow() {
      var r = document.createElement('div');
      r.className = 'sett__row';
      var l = document.createElement('span');
      l.className = 'sett__lbl';
      l.textContent = 'jukebox';
      var s = document.createElement('small');
      s.textContent = 'tracks you have heard. press one to play it here.';
      l.appendChild(s);
      var dots = document.createElement('span');
      dots.className = 'sett__dots';
      var box: any = document.createElement('div');
      box.className = 'sett__val-wrap';
      box.id = 'settJuke';
      box._render = function () {
        box.textContent = '';
        var ids = (NEU.music && NEU.music.heard) ? NEU.music.heard() : [];
        if (!ids.length) { var sp = document.createElement('span'); sp.textContent = 'none yet'; box.appendChild(sp); return; }
        ids.forEach(function (id) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'sett__act'; b.textContent = id;
          b.addEventListener('click', function () { if (NEU.music) NEU.music.play(id); });
          box.appendChild(b);
        });
      };
      box._render();
      r.appendChild(l); r.appendChild(dots); r.appendChild(box);
      return r;
    }
    pSound.appendChild(chanSlider('settMaster', 'master volume',
        'scales every sound below. zero is silence everywhere. m mutes from anywhere.',
        K_MASTER, null));
    pSound.appendChild(row('settSound', 'master sound on',
        'all sound on or off. m turns it on and off from anywhere; levels are kept.', function (on) {
      mute(!on);
    }));
    pSound.appendChild(chanSlider('settMusic', 'music volume',
        'the soundtrack. drag to zero for silence.',
        K_MUSIC, null));
    pSound.appendChild(chanMute('settMusicMute', 'music on',
        'mute only the soundtrack; the slider level is kept.', K_MUSICMUTE));
    pSound.appendChild(testRow('music', 'plays 4 bars of the current track through the music channel.', function () {
      if (NEU.music && NEU.music.test) NEU.music.test();
    }));
    pSound.appendChild(chanSlider('settRhythm', 'rhythm volume',
        'the merchant duel song and calls. rides the music level above; zero is silence in the duel.',
        K_RHYTHM, null));
    pSound.appendChild(slider('settOffset', 'rhythm offset',
        'calibration in ms: positive if your hits read late. 0 is exact; arrow keys nudge 5 ms.',
        function () { var v = NEU.save && NEU.save.flag ? +NEU.save.flag(K_OFFSET) : 0; return Math.max(-250, Math.min(250, Math.round((isFinite(v) ? v : 0) * 1000 / 5) * 5)); },
        function (v) { if (NEU.save) NEU.save.flag(K_OFFSET, Math.max(-250, Math.min(250, +v)) / 1000); },
        null, { min: -250, max: 250, step: 5, text: function (v) { return (v > 0 ? '+' : '') + v + 'ms'; } }));
    pSound.appendChild(seg('settRate', 'rhythm practice speed',
        'slows the merchant duel song for practice. 75% or 50% never changes your tier or windows.',
        [['100', '100%'], ['75', '75%'], ['50', '50%']],
        function () { var v = NEU.save && NEU.save.flag ? +NEU.save.flag(K_RATE) : 100; return v === 50 || v === 75 ? String(v) : '100'; },
        function (v) { if (NEU.save) NEU.save.flag(K_RATE, +v); if (NEU.rhythm && NEU.rhythm.setPracticeRate) NEU.rhythm.setPracticeRate(+v); }));
    pSound.appendChild(slider('settApproach', 'note approach',
        'how long notes stay on screen before the receptor. 100% is exact; higher reads slower, lower is tighter.',
        function () { return num(K_APPROACH, 100); },
        function (v) { if (NEU.save) NEU.save.flag(K_APPROACH, v); },
        null, { min: 50, max: 150, step: 5, text: function (v) { return v + '%'; } }));
    pSound.appendChild(jukeRow());
    pSound.appendChild(chanSlider('settSfx', 'effects (sfx) volume',
        'hits, doors, text blips and world sounds.',
        K_SFX, null));
    pSound.appendChild(chanMute('settSfxMute', 'effects on',
        'mute only effects; the slider level is kept.', K_SFXMUTE));
    pSound.appendChild(testRow('effects', 'plays a snap through the effects channel.', function () {
      if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    }));
    pSound.appendChild(chanSlider('settUi', 'ui volume',
        'menu hover and press ticks, settings clicks.',
        K_UI, null));
    pSound.appendChild(chanMute('settUiMute', 'ui sound on',
        'mute only menu ticks; the slider level is kept.', K_UIMUTE));
    pSound.appendChild(testRow('ui', 'plays a press tick through the ui channel.', function () {
      if (NEU.sfx && NEU.sfx.ui) NEU.sfx.ui('press');
    }));

    /* 4. Display pane */
    var pDisplay = panes.display;
    pDisplay.appendChild(row('settConsoleAnim', 'console background animation',
        'the pause and settings panels slide in over the game. off keeps them perfectly still — pick this if panel movement makes you queasy.', function (on) {
      if (NEU.save) NEU.save.flag(K_CONSOLE, on ? 1 : 0);
      apply();
    }));
    pDisplay.appendChild(seg('settTextSize', 'text size', 'zooms the whole page',
        [['100', '100%'], ['125', '125%'], ['150', '150%']],
        function () { return String(textSize()); },
        function (v) {
          if (!NEU.save) return;
          NEU.save.flag(K_TEXTSIZE, +v); NEU.save.flag(K_TEXT, +v === 125 ? 1 : 0);
          apply();
        }));
    pDisplay.appendChild(seg('settTextSpeed', 'text speed', 'how fast dialogue types itself. instant shows the whole line.',
        [['instant', 'instant'], ['fast', 'fast'], ['standard', 'standard'], ['slow', 'slow']],
        function () { var v = NEU.save && NEU.save.data && NEU.save.data.flags ? NEU.save.data.flags[K_TEXTSPEED] : null; return (v === 'instant' || v === 'fast' || v === 'slow') ? v : 'standard'; },
        function (v) { if (NEU.save) NEU.save.flag(K_TEXTSPEED, v); }));
    pDisplay.appendChild(row('settWait', 'wait for me in dialogue',
        'lines stay on screen until you press z, enter or x. the 6-second auto-advance is off.', function (on) { set(K_WAIT, on); }));
    pDisplay.appendChild(slider('settOverlay', 'visual overlay',
        'full-screen flashes. drag to zero for none; 100% is full strength (default).',
        function () { return num(K_OVERLAY, 100); },
        function (v) { if (NEU.save) NEU.save.flag(K_OVERLAY, v); apply(); }));
    pDisplay.appendChild(row('settFps', 'frame meter',
        'fps and frame time in a corner, plus the auto quality level when effects are cut. ?fps=1 in the address turns it on too.', function (on) {
      if (NEU.perf) { if (on) NEU.perf.start(); else NEU.perf.stop(); }
    }));
    pDisplay.appendChild(seg('settFpsCap', 'frame cap',
        'auto never caps your screen (default). 60 or 120 draws at most that many frames a second; display matches your screen rate.',
        [['auto', 'Auto'], ['60', '60'], ['120', '120'], ['display', 'Display']],
        function () { return fpsCapMode(); },
        function (v) { if (NEU.save) NEU.save.flag(K_FPSCAP, v); applyFpsCap(); }));
    pDisplay.appendChild(seg('settDisplay', 'display width', 'ultrawide only: locked keeps a 16:9 frame with dressed bars (default); wider fills the screen.',
        [['locked', 'Locked'], ['wider', 'Wider']],
        function () { return displayMode(); },
        function (v) { if (NEU.save) NEU.save.flag(K_DISPLAY, v); relayout(); }));
    pDisplay.appendChild(seg('settEffects', 'effects', 'reduced halves the particle ceiling and weather. the low-end auto preset picks this for you and says so.',
        [['full', 'Full'], ['reduced', 'Reduced']],
        function () { return effectsMode(); },
        function (v) { if (NEU.save) NEU.save.flag(K_FX, v); if (NEU.perf && NEU.perf.setEffects) NEU.perf.setEffects(v === 'reduced' ? 1 : 0); }));
    pDisplay.appendChild(seg('settRender', 'render scale', 'draws at a smaller backing size and upscales. 75% or 50% helps weak graphics chips.',
        [['100', '100%'], ['75', '75%'], ['50', '50%']],
        function () { return String(Math.round(renderScaleUser() * 100)); },
        function (v) { if (NEU.save) NEU.save.flag(K_RENDER, +v); relayout(); }));

    /* 5. Accessibility pane */
    var pA11y = panes.accessibility;
    var st = document.createElement('p');
    st.className = 'sett__note sett__note--top';
    st.id = 'settDevice';
    st.textContent = deviceLine();
    pA11y.appendChild(st);

    pA11y.appendChild(row('settHints', 'words instead of icons',
        'on: words and labels everywhere. off: compact icons only, shorter text.', function (on) { set(K_HINTS, on); }));
    pA11y.appendChild(row('settPhotosens', 'photosensitivity',
        'flashes capped at three a second, no screen shake, no afterimages. warnings stay.',
        function (on) { set(K_PHOTOSENS, on); }));
    pA11y.appendChild(row('settRelaxed', 'relaxed quiz timer',
        'twenty-four seconds a question, not twelve', function (on) {
      set(K_RELAX, on);
    }));
    /* P1-18/19/20: the rest of the Accessibility pane. */
    pA11y.appendChild(row('settContrast', 'high contrast',
        'every text pair raised to near-black on near-white (or the reverse). the canvas fights stay as they are.',
        function (on) { set(K_CONTRAST, on); }));
    pA11y.appendChild(row('settCues', 'sound captions',
        'sounds get a word on screen: [phase change], [heartbeat]. meant to be read muted.',
        function (on) { set(K_CUES, on); }));
    pA11y.appendChild(seg('settColour', 'colour preset',
        'bullet and colour-block colours remapped for colour vision. shapes already differ by kind, so colour never carries the point alone.',
        [['standard', 'standard'], ['deuteranopia', 'red-green'], ['tritanopia', 'blue-yellow'], ['mono', 'mono']],
        function () { return colourPreset(); },
        function (v) { if (NEU.save) NEU.save.flag(K_COLOUR, v); }));
    pA11y.appendChild(row('settBrightDark', 'brighter dark rooms',
        'opt-in: dark rooms and blackouts render brighter. hazards unchanged.', function (on) { set(K_DARK, on); }));

    var foot = document.createElement('div');
    foot.className = 'sett__foot';
    var calm = document.createElement('button');
    calm.type = 'button'; calm.className = 'sett__act'; calm.id = 'settCalm';
    calm.textContent = 'make everything calm';
    calm.addEventListener('click', calmAll);
    var comfort = document.createElement('button');
    comfort.type = 'button'; comfort.className = 'sett__act'; comfort.id = 'settComfort';
    comfort.textContent = 'comfort preset';
    comfort.addEventListener('click', comfortAll);
    var dflt = document.createElement('button');
    dflt.type = 'button'; dflt.className = 'sett__act'; dflt.id = 'settDefaults';
    dflt.textContent = 'reset to defaults';
    dflt.addEventListener('click', defaults);
    foot.appendChild(calm);
    foot.appendChild(comfort);
    foot.appendChild(dflt);
    pA11y.appendChild(foot);

    /* One reset per tab: only that tab's own switches go back to default. */
    function tabReset(pane, fn) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sett__act sett__tabreset'; b.textContent = 'reset this tab';
      b.addEventListener('click', function () { fn(); apply(); refresh(); });
      panes[pane].appendChild(b);
    }
    function flags(o) { if (NEU.save) for (var k in o) if (o.hasOwnProperty(k)) NEU.save.flag(k, o[k]); }
    tabReset('config', function () {
      if (NEU.diff) NEU.diff.set('medium');
      M.set('full', 'full');
      var o = {}; o[K_ZOOM] = 100; o[K_SHAKEPCT] = 100; o[K_SHAKE] = 0; o[K_STOP] = 0; o[K_PART] = 0;
      o[K_PARTCAP] = 500; o[K_BOSSIND] = true; o[K_DEBUG] = 0; flags(o); debugOn(false);
    });
    /* the pause console has no Save row; the menu's own slot screen stays reachable from here */
    var slots = document.createElement('button');
    slots.type = 'button'; slots.className = 'sett__act sett__tabreset'; slots.textContent = 'save slots';
    slots.addEventListener('click', function () { close(); if (NEU.menu && NEU.menu.open) NEU.menu.open('save'); });
    panes.config.appendChild(slots);
    tabReset('sound', function () {
      mute(false);
      flags({ opt_master: 100, opt_sfx: 100, opt_ui: 100, opt_musicMute: 0, opt_sfxMute: 0, opt_uiMute: 0, opt_rhythm: 100, opt_rhythm_offset: 0, opt_rhythm_rate: 100, opt_rhythm_approach: 100 });
      if (NEU.music) NEU.music.setVolume(100); else flags({ opt_music: 100 });
      if (NEU.music) NEU.music.refresh();
    });
    tabReset('display', function () {
      var o = {}; o[K_TEXTSIZE] = 100; o[K_TEXT] = 0; o[K_CONSOLE] = 1; o[K_OVERLAY] = 100; o[K_TEXTSPEED] = 'standard'; o[K_WAIT] = 0; o[K_FPSCAP] = 'auto'; flags(o);
    });
    tabReset('accessibility', function () {
      var o = {}; o[K_RELAX] = 0; o[K_PHOTOSENS] = 0; o[K_HINTS] = 1; o[K_CONTRAST] = 0; o[K_CUES] = 0; o[K_COLOUR] = 'standard'; flags(o);
    });

    twoPane.appendChild(catsNav);
    twoPane.appendChild(panesContainer);
    box.appendChild(twoPane);

    var keysNote = document.createElement('p');
    keysNote.className = 'sett__note';
    keysNote.textContent = 'open this any time: settings (top right), or ctrl + shift + comma. ' +
                           'settings save on this device.';
    if (NEU.glyph) NEU.glyph.put(keysNote, 'gear', keysNote.textContent);
    box.appendChild(keysNote);

    panel.appendChild(box);

    /* The strip under the window says what the focused thing does: a
       row's own hint (still inside its label for screen readers), or for
       a category, the names of the rows it opens. Visual copy only. */
    var desc = document.createElement('p');
    desc.className = 'sett__desc';
    desc.setAttribute('aria-hidden', 'true');
    panel.appendChild(desc);
    var keyBar = document.createElement('p');
    keyBar.className = 'sett__keys';
    keyBar.innerHTML = '<kbd aria-hidden="true">\u2191\u2193</kbd><span class="glyph__copy">choose</span>' +
      '<kbd aria-hidden="true">\u2190\u2192</kbd><span class="glyph__copy">in and out</span>' +
      '<kbd aria-hidden="true">Esc</kbd><span class="glyph__copy">back</span>';
    panel.appendChild(keyBar);
    function lblText(l) {
      var t = l.firstChild && l.firstChild.nodeType === 3 ? l.firstChild.nodeValue : l.textContent;
      return (t || '').trim();
    }
    panel.addEventListener('focusin', function (e) {
      var t = e.target, text = '', i;
      var cat = t.getAttribute && t.getAttribute('data-cat');
      if (cat && panes[cat]) {
        var names = [], ls = panes[cat].querySelectorAll('.sett__lbl');
        for (i = 0; i < ls.length && names.length < 6; i++) if (lblText(ls[i])) names.push(lblText(ls[i]));
        text = names.join(' \u00b7 ') + (ls.length > 6 ? ' \u2026' : '');
      } else {
        var r = t.closest ? t.closest('.sett__row') : null, sm = r ? r.querySelectorAll('.sett__lbl small') : [];
        for (i = 0; i < sm.length; i++) text += (text ? ' ' : '') + sm[i].textContent;
      }
      if (NEU.glyph && NEU.glyph.type) NEU.glyph.type(desc, text); else desc.textContent = text;
    });

    document.body.appendChild(panel);

    /* The settings button, top right. */
    btn = document.createElement('button');
    btn.id = 'settBtn';
    btn.className = 'sett__btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'settings');
    btn.title = 'settings';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L14.9 3H9.1L8.7 6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 3h5.8l.4-3a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>';
    btn.addEventListener('click', function () { open_ ? close() : open(); });
    document.body.appendChild(btn);
  }

  /* Every switch is built showing "off" and only ever changed by a
     click, so after a reload the panel claimed shake was on when it
     was off. The stored state is the truth; read it back each time the
     panel opens rather than trusting the markup. */
  function refresh() {
    if (!panel) return;
    var rows: any = [
      ['settHints', hints()],
      ['settSound', !state(K_MUTE)],
      ['settHitstop',   state(K_STOP)],
      ['settParticles', state(K_PART)],
      ['settPhotosens', state(K_PHOTOSENS)],
      ['settRelaxed', state(K_RELAX)],
      ['settBrightDark', state(K_DARK)],
      ['settBossInd', bossInd()],
      ['settMusicMute', !state(K_MUSICMUTE)],
      ['settSfxMute', !state(K_SFXMUTE)],
      ['settUiMute', !state(K_UIMUTE)],
      ['settConsoleAnim', consoleAnim()],
      ['settDebug', state(K_DEBUG)],
      ['settFps', !!(NEU.perf && NEU.perf.running)],
      ['settWait', state(K_WAIT)],
      ['settContrast', state(K_CONTRAST)],
      ['settCues', state(K_CUES)]
    ];
    for (var i = 0; i < rows.length; i++) {
      var el = document.getElementById(rows[i][0]);
      if (el) {
        el.setAttribute('aria-checked', String(!!rows[i][1]));
        if (el._sync) el._sync();   /* every switch: the ON/OFF text is drawn once at build */
      }
    }
    var m = document.getElementById('settMusic');
    if (m) {
      m.value = String(num(K_MUSIC, 100));
      m.setAttribute('aria-valuetext', +m.value === 0 ? 'off' : m.value + '%');
    }
    [['settMaster', K_MASTER], ['settSfx', K_SFX], ['settUi', K_UI], ['settRhythm', K_RHYTHM]].forEach(function (pair) {
      var el2 = document.getElementById(pair[0]);
      if (el2) {
        el2.value = String(num(pair[1], 100));
        el2.setAttribute('aria-valuetext', +el2.value === 0 ? 'off' : el2.value + '%');
      }
    });
    var sk = document.getElementById('settShake');
    if (sk) {
      sk.value = String(shakePct());
      sk.setAttribute('aria-valuetext', shakePct() === 0 ? 'off' : shakePct() + '%');
    }
    var ov = document.getElementById('settOverlay');
    if (ov) {
      ov.value = String(num(K_OVERLAY, 100));
      ov.setAttribute('aria-valuetext', +ov.value === 0 ? 'off' : ov.value + '%');
    }
    var off = document.getElementById('settOffset');
    if (off) {
      var offv = NEU.save && NEU.save.flag ? +NEU.save.flag(K_OFFSET) : 0, oms = Math.round((isFinite(offv) ? offv : 0) * 1000);
      off.value = String(Math.max(-250, Math.min(250, oms)));
      off.setAttribute('aria-valuetext', (oms > 0 ? '+' : '') + oms + 'ms');
    }
    var jk: any = document.getElementById('settJuke');
    if (jk && jk._render) jk._render();
    var dv = document.getElementById('settDevice');
    if (dv) dv.textContent = deviceLine();
    ['settMotion', 'settFlashing', 'settPartBudget', 'settTextSize', 'settTextSpeed', 'settFpsCap', 'settColour', 'settDisplay', 'settEffects', 'settRender', 'settTouch', 'settTouchLayout', 'settTouchSize', 'settTouchOpacity', 'settTouchHaptics', 'settTouchSwap'].forEach(function (id) {
      var g = document.getElementById(id);
      if (g && g._paint) g._paint();
    });
    paintDiff();
    var bl2 = document.getElementById('settBacklog');
    if (bl2 && NEU.talk && NEU.talk.backlog) {
      var blines = NEU.talk.backlog();
      bl2.textContent = blines.length ? 'recent text:\n' + blines.map(function (l) { return l.who + ': ' + l.text; }).join('\n') : 'recent text: nothing yet. lines you skip land here.';
    }
    var dr = document.getElementById('settDiffRow');
    if (dr) {
      var seen = !!(NEU.save && (NEU.save.flagged('opt_seenTitle') || NEU.save.flagged('a1_seen')));
      dr.hidden = !seen;
      dr.style.display = seen ? '' : 'none';   /* .sett__row sets display, which beats [hidden] */
      var cf = document.getElementById('settDiffConfirm');
      if (!seen && cf) cf.hidden = true;
    }
  }

  /* The panel's controls, for the arrow walk. Nothing here is a tab
     stop (every tabIndex is -1): arrows move focus, Z/Enter presses.

     ONLY VISIBLE CONTROLS. The five panes all live in the DOM at once;
     four are [hidden] (display:none). Focusing into a hidden pane is a
     no-op in every engine, so an arrow from the last control of the
     visible pane — reduce particles, in Config — must not "land" on
     the hidden keybinds reset. Walk up from each candidate and drop
     anything under a hidden ancestor. */
  function focusables() {
    var all = panel.querySelectorAll('button:not(:disabled), input:not(:disabled)');
    var out = [], i, node, hidden;
    for (i = 0; i < all.length; i++) {
      hidden = false;
      node = all[i];
      while (node && node !== panel) {
        if (node.hidden === true) { hidden = true; break; }
        node = node.parentNode;
      }
      if (!hidden) out.push(all[i]);
    }
    /* jsdom returns selector-list matches grouped by selector rather
       than in document order, which would walk backwards.
       Sort explicitly so the order is the same in every engine. */
    out.sort(function (a, b) { return (a.compareDocumentPosition(b) & 4) ? -1 : 1; });
    return out;
  }

  function open() {
    if (open_) return;
    open_ = true;
    returnTo = document.activeElement;
    refresh();
    drawKeys();
    selectCategory('config');
    panel.hidden = false;
    /* Settings opens over live rooms too — remember whether the room
       owned is-playing so close() hands it back instead of stealing it. */
    wasPlaying = document.body.classList.contains('is-playing');
    document.body.classList.add('is-playing');
    /* A single selector on purpose: a selector LIST comes back grouped
       by selector in jsdom, and the first match must be the first
       switch in DOM order, not the first element of the last group. */
    var first = panel.querySelector('.sett__cat') || panel.querySelector('[role="radio"][tabindex="0"]');
    (first || panel.querySelector('.sett__x')).focus();
    requestAnimationFrame(function () { panel.classList.add('is-in'); });
    dbgLog('settings', 'panel opened');
    dispatchEvent(new CustomEvent('neu:settings', { detail: { open: true } }));
  }

  function close() {
    if (!open_) return;
    open_ = false;
    panel.classList.remove('is-in');
    panel.hidden = true;
    if (!wasPlaying) document.body.classList.remove('is-playing');
    /* Back to whatever opened the panel, when it is still on the page. The
       gear is the fallback for a click on nothing in particular (the body
       has no focus to return to) and for an opener that has since gone. */
    var back = returnTo;
    returnTo = null;
    if (back && back !== document.body && document.contains(back) && back.focus) back.focus();
    else if (btn) btn.focus();
    dbgLog('settings', 'panel closed');
    dispatchEvent(new CustomEvent('neu:settings', { detail: { open: false } }));
  }

  /* ── keyboard ───────────────────────────────────────────────────
     Ctrl + Shift + , — comma, not backquote: the dev console owns
     backquote, and comma needs both modifiers to be reachable by
     accident, exactly like the console. e.code because with the
     modifiers held the key value varies by layout. */
  addEventListener('keydown', function (e: any) {
    /* A Leave prompt owns the keyboard: it is a capture listener of its own
       (engine.js confirmExit), and nothing here may open over it. */
    if (document.getElementById('confirmExit')) return;
    if (e.ctrlKey && e.shiftKey &&
        (e.code === 'Comma' || e.key === ',' || e.key === '<')) {
      e.preventDefault();
      open_ ? close() : open();
      return;
    }
    /* M mutes from anywhere. A modifier is someone else's shortcut, and
       a held key auto-repeats, which must not flicker the mute. */
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey &&
        !e.altKey && !e.repeat && !typing()) mute(!state(K_MUTE));
    if (!open_ || !panel) return;

    var inPanes = false;
    var node: any = document.activeElement;
    while (node && node !== panel) {
      if (node.classList && (node.classList.contains('sett__panes') || node.classList.contains('sett__pane'))) {
        inPanes = true;
        break;
      }
      node = node.parentNode;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      /* The difficulty confirm is a question: Esc answers No (and the
         click handler puts focus back on the slider), it does not
         leave the pane with the question still hanging. */
      var cfEsc = document.getElementById('settDiffConfirm');
      var noEsc = cfEsc && !cfEsc.hidden ? document.getElementById('settDiffNo') : null;
      if (noEsc) { noEsc.click(); return; }
      if (inPanes) {
        var activeBtn = panel.querySelector('.sett__cat[aria-selected="true"]') || panel.querySelector('.sett__cat');
        if (activeBtn) activeBtn.focus();
      } else {
        close();
      }
      return;
    }

    var catButtons = panel.querySelectorAll('.sett__cat');
    var catIndex = -1;
    for (var ci = 0; ci < catButtons.length; ci++) {
      if (catButtons[ci] === document.activeElement) { catIndex = ci; break; }
    }

    if (catIndex >= 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var nextCi = e.key === 'ArrowDown' ? (catIndex + 1) % catButtons.length : (catIndex - 1 + catButtons.length) % catButtons.length;
        catButtons[nextCi].click();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        var curPane = panes[currentCat];
        if (curPane) {
          /* First VISIBLE control: a plain querySelector could land on
             the hidden difficulty-confirm buttons, and focusing one is
             a no-op — ArrowRight would eat the press and stay put. */
          var walk0 = focusables(), firstInPane = null;
          for (var fi = 0; fi < walk0.length; fi++) {
            if (curPane.contains(walk0[fi])) { firstInPane = walk0[fi]; break; }
          }
          if (firstInPane) firstInPane.focus();
        }
      }
      return;
    }

    if (inPanes) {
      var ae: any = document.activeElement;
      if ((e.key === 'z' || e.key === 'Z') && ae && ae.tagName === 'BUTTON') {
        e.preventDefault();
        ae.click();
        return;
      }
      /* The difficulty confirm, while it is up: any arrow toggles
         yes/no (focus defaults to no in askTier). Z/Enter click the
         focused button above / natively. */
      var cfNow = document.getElementById('settDiffConfirm');
      if (cfNow && !cfNow.hidden) {
        var yBtn = document.getElementById('settDiffYes'), nBtn = document.getElementById('settDiffNo');
        if (ae === yBtn || ae === nBtn) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            (ae === yBtn ? nBtn : yBtn).focus();
          }
          return;
        }
        if (ae && ae.id === 'settDiff' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
          e.preventDefault();
          if (nBtn) nBtn.focus();
          return;
        }
      }
      /* Arrows walk the pane's controls, wrapping. A radiogroup keeps
         its own arrow handling on the button, so it steps aside here.
         A slider's Left/Right still adjust it (below); Up/Down walk
         like every other control — stepping aside left focus parked
         on the first slider (difficulty) with every control below it
         unreachable, Escape+ArrowRight only landing back on it. */
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
          !(ae && ae.getAttribute && ae.getAttribute('role') === 'radio')) {
        var walk = focusables();
        if (walk.length) {
          e.preventDefault();
          var wi = walk.indexOf(ae);
          var nx = wi < 0 ? (e.key === 'ArrowDown' ? 0 : walk.length - 1)
            : (wi + (e.key === 'ArrowDown' ? 1 : -1) + walk.length) % walk.length;
          walk[nx].focus();
          return;
        }
      }
      if (e.key === 'ArrowLeft' && e.target && e.target.tagName !== 'INPUT') {
        var actCat = panel.querySelector('.sett__cat[aria-selected="true"]') || panel.querySelector('.sett__cat');
        if (actCat) {
          e.preventDefault();
          actCat.focus();
          return;
        }
      }
      if (e.target && e.target.type === 'range') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.target.value = String(Math.max(+e.target.min, +e.target.value - (+e.target.step || 5)));
          e.target.dispatchEvent(new Event('input', { bubbles: true }));
          e.target.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.target.value = String(Math.min(+e.target.max, +e.target.value + (+e.target.step || 5)));
          e.target.dispatchEvent(new Event('input', { bubbles: true }));
          e.target.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
  }, true);
  /* Capture, not bubble: the minigames bind ESC on window too, and a bubble
     listener runs after them, so their ESC branch would already have fired. */

  /* Tab does nothing in the panel: it only toggles objectives, and the
     objectives stay shut under this modal. Arrows walk the controls
     (above), Z/Enter presses the focused one, Esc backs out. This
     CAPTURE listener stops the press before anything underneath. */
  addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      if (!open_ || !panel) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  /* ── no popups ── defaults are MAX with every animation on; calm is
     opt-in only, in this panel. Callers (engine.enter, bullet.open)
     still invoke warnFlash(); it is now a no-op by design. */
  function hideNote() {}
  function warnFlash() {}
  /* The old "reduce flashing" switch, carried over once into motion.js. */
  function migrate() {
    if (!state(K_FLASH)) return;
    if (M.flashPref === 'auto') M.set(null, 'reduced');
    if (NEU.save) NEU.save.flag(K_FLASH, 0);
  }

  /* ── boot ───────────────────────────────────────────────────────*/
  if (NEU.settings) return;                    // already built (re-run)
  migrate();
  build();
  apply();
  M.on(function () { apply(); refresh(); });
  /* The switch is in index.html's .ctl cluster, beside the light. */
  var mt = document.getElementById('muteToggle');
  if (mt) mt.addEventListener('click', function () { mute(!state(K_MUTE)); });

  NEU.settings = {
    open: open, close: close,
    apply: apply, set: set,
    get open_() { return open_; },
    get reduced() { return reducedNow(); },
    get shake() { return reducedNow() || shakePct() === 0; },
    get flash() { return M.calmFlash(); },
    get shakePct() { return shakePct(); },
    calmAll: calmAll, comfort: comfortAll, defaults: defaults,
    get textSlow() { return state(K_TEXTSLOW); },
    warnFlash: warnFlash, hideNote: hideNote,
    get text() { return state(K_TEXT); },
    get hints() { return hints(); },
    get hitstop() { return state(K_STOP); },
    get particles() { return state(K_PART); },
    get photosensitive() { return state(K_PHOTOSENS); },
    get overlayIntensity() { return num(K_OVERLAY, 100) / 100; },
    get particleCap() { return num(K_PARTCAP, 500); },
    get relaxedQuiz() { return state(K_RELAX); },
    get contrast() { return state(K_CONTRAST); },
    get soundCues() { return state(K_CUES); },
    get colourPreset() { return colourPreset(); },
    textScale: function () { return textSize() / 100; },
    get brighterDark() { return state(K_DARK); },
    get bossIndicators() { return bossInd(); },
    debug: { get on() { return dbgOn; }, log: dbgLog, transition: dbgTransition, report: debugReport, reportJSON: debugReportJSON, ring: makeRing, format: fmtReport,
             get entries() { return ring.list(); }, cap: DBG_CAP },
    get muted() { return state(K_MUTE); },
    gain: chanGain,
    get consoleAnim() { return consoleAnim(); },
    get fpsCap() { return fpsCapMode(); },
    get displayMode() { return displayMode(); },
    get effects() { return effectsMode(); },
    get renderScale() { return renderScaleUser(); },
    get renderScaleSet() { return renderScaleSet(); },
    get music() { return num(K_MUSIC, 100); }
  };

  /* Public debugger API for other lanes: guarded no-op when off (dbgLog/
     dbgTransition already check), caps enforced inside dbgLog. */
  NEU.debugger = {
    on: function () { if (NEU.save) set(K_DEBUG, true); else debugOn(true); return dbgOn; },
    off: function () { if (NEU.save) set(K_DEBUG, false); else debugOn(false); return dbgOn; },
    isOn: function () { return dbgOn; },
    log: function (kind, msg, stack) { try { dbgLog(kind, msg, stack); } catch (e) {} },
    transition: function (why) { try { dbgTransition(why); } catch (e) {} },
    report: debugReport,
    reportJSON: debugReportJSON,
    entries: function () { try { return ring.list(); } catch (e) { return []; } }
  };
})();
