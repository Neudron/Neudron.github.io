/* boss-draedon — the door between the classic page and Draedon's fight (js/exo/draedon.ts, drawn by the Exo stage).
   It holds what the rest of the game asks for: NEU.draedon, the 'draedon' kernel scene, practice, the pause panel,
   the countdown's DOM, the box breaking, draedon_won and the wake in the village. */
(function () {
  'use strict';
  var NEU: any = window.NEU = window.NEU || {} as any;
  var ident = function (n) { return n; };
  var B = NEU.boss || { open: ident, close: function () {}, hp: ident, playerHp: ident, hit: ident, iframes: ident, dbg: function () {}, dbgT: function () {} };
  var dbg = B.dbg || function () {}, dbgT = B.dbgT || function () {};
  var wrap = document.getElementById('draedon');
  if (!wrap) {
    NEU.draedon = { open: function () {}, state: {} };
    return;
  }
  var cv: any = document.getElementById('draedonCanvas');
  var vulnEl = document.getElementById('draedonVuln'), bangEl = document.getElementById('draedonBang');
  var promptEl = document.getElementById('draedonPrompt'), countEl = document.getElementById('draedonCount');
  var hudEl = document.getElementById('draedonHud');
  var LOOK = { 1: '#101820', 2: '#241808', 3: '#0c2814' };
  var h: any = null, practice = false, god = false, paused = false, leaving = false, waiting: any = 0;
  var max = 100, shattered = 0, musicPhase = -1, run: any = null, atkId: any = null, atkAt = 0;
  var lastVuln: any = null, lastNuke: any = null, lastPrompt: any = null, lastCount: any = null;
  var state: any = {
    mode: 'fight', phase: 1, hp: max, max: max, attack: null, attackFrame: 0,
    vulnerable: false, telegraph: null, hazard: null, frame: 0,
    parallax: 0, bg: LOOK[1], playerHp: 6, pmax: 6, tp: 0, strip: false,
    haze: 0, fog: 0, count: 0, digitH: 80, flash: 0, flashes: 0,
    shattered: 0, soulY: 0, bodyY: 0, room: null
  };

  function host() {
    if (h || !(NEU.gfx && NEU.gfx.draedon)) return h;
    h = NEU.gfx.draedon.host(); h.onClose = shut; h.onDeath = died;
    return h;
  }
  function keyName() { return (NEU.keys && NEU.keys.label) ? NEU.keys.label('c') : 'c'; }
  function reduced() { return !!((NEU.juice && NEU.juice.reduced) || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)); }
  /* the music follows the act: 1, 2, 3 = the countdown */
  function phaseMusic(n) {
    if (NEU.music && NEU.music.bossPhase && musicPhase !== n) { NEU.music.bossPhase('draedon', n); musicPhase = n; }
  }
  /* DOM writes only on change: publish runs every frame. */
  function dom(nuke) {
    var word = state.mode === 'fight' ? (state.vulnerable ? 'VULNERABLE' : 'INVULNERABLE') : '', txt;
    if (vulnEl && word !== lastVuln) { vulnEl.textContent = word; lastVuln = word; }
    if (bangEl && nuke !== lastNuke) {
      lastNuke = nuke;
      bangEl.hidden = !nuke;
      bangEl.style.color = '#ff0'; bangEl.style.fontSize = '64px'; bangEl.style.fontWeight = '700';
    }
    if (promptEl) {
      txt = nuke ? 'press [' + keyName() + ']: SOUL SHIELD' : '';
      if (txt !== lastPrompt) {
        lastPrompt = txt;
        promptEl.hidden = !nuke;
        promptEl.style.color = '#FFF1B0'; promptEl.style.fontSize = '28px'; promptEl.style.fontWeight = '700';
        promptEl.textContent = txt;
      }
    }
    if (countEl) {
      txt = nuke ? String(state.count) : '';
      if (txt !== lastCount) { lastCount = txt; countEl.hidden = !nuke; countEl.textContent = txt; }
    }
    if (hudEl && !hudEl.hidden) hudEl.hidden = true;   /* the stage's HUD says it */
  }
  function publish() {
    var s = h && h.sim, e = h && h.end, T, d, i, z;
    if (!s || !e) return;
    if (run !== e) { run = e; shattered = 0; atkId = null; }   /* a new run: a retry, a restart, a jump */
    T = s.teams.draedon; d = s.mechs.draedon;
    state.mode = e.mode === 'lose' ? 'nuke' : e.mode;
    state.hp = state.mode === 'fight' ? Math.min(max, Math.ceil(T.hp / T.max * max - 1e-6)) : 0;
    state.max = max;
    state.phase = state.mode !== 'fight' ? 3 : s.act >= 2 || state.hp <= max / 2 ? 2 : 1;
    state.attack = s.cur ? s.cur.id : null;
    if (state.attack !== atkId) { atkId = state.attack; atkAt = s.t; }
    state.attackFrame = s.t - atkAt;
    state.vulnerable = state.mode === 'fight' && d.on && d.soft >= 1;
    state.telegraph = state.hazard = null;
    for (i = 0; i < s.hz.length; i++) {
      z = s.hz[i];
      if (z.dead || z.k === 'body' || z.warn > 1e5 || !(z.on > 0)) continue;
      if (z.t < z.warn) state.telegraph = state.telegraph || z;
      else if (z.t < z.warn + z.on) state.hazard = state.hazard || z;
    }
    state.frame = s.t;
    state.parallax = reduced() ? 0 : s.t % 32;
    state.bg = LOOK[state.phase];
    state.playerHp = s.kit.hp; state.pmax = s.maxHp;   /* the kit's count: a HEAL shows the same frame */
    state.tp = s.kit.tp; state.strip = !!s.kit.stripOpen;
    state.haze = e.haze; state.fog = e.fog; state.count = e.count;
    state.flash = e.flash; state.flashes = e.flashes;
    state.shattered = shattered;
    state.soulY = e.soulY; state.bodyY = e.bodyY || (s.rect.AY + s.rect.AH - 32);
    dom(state.mode === 'nuke');
  }
  /* the countdown starts: the box breaks, once */
  function shatter() {
    var at, dpr;
    if (shattered || !NEU.juice || !NEU.juice.shatter) return;
    shattered = state.shattered = 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    at = h.stage && h.stage.css ? h.stage.css(640, 372) : { x: innerWidth / 2, y: innerHeight / 2 };
    NEU.juice.shatter({ canvas: cv, x: (at.x * dpr) | 0, y: (at.y * dpr) | 0, transparent: true, onDone: function () {} });
  }
  function wake() {
    var sleep = document.getElementById('sleep');
    if (practice) { if (NEU.rush && NEU.rush.noteWin) NEU.rush.noteWin('draedon'); close(); return; }   /* P1-8: practice wake stamps nothing and stays in this room */
    if (NEU.save) NEU.save.flag('draedon_won', 1);
    dbg('boss', 'draedon win (draedon_won set)');
    dbgT('draedon-win');
    /* Wake in the village (s1_gate) so the lockdown chase can start:
       chase.js only ticks in `s` rooms and its figure waits in s11_elder. */
    state.room = 's1_gate';
    if (sleep) sleep.hidden = false;
    if (NEU.engine && NEU.engine.enter) NEU.engine.enter('s1_gate', 'south');
    close();
    if (NEU.exo && NEU.exo.close) NEU.exo.close();
  }
  /* the warhead landed with no shield */
  function lose() {
    if (!practice && NEU.save) NEU.save.flag('draedon_won', 0);
    dbg('boss', 'draedon lose (nuke, draedon_won cleared)');
    dbgT('draedon-lose');
    if (NEU.rush && NEU.rush.noteDeath && NEU.rush.noteDeath('draedon')) { close(); return; }
    h.save = null; h.start('thanatos');   /* this fight, from the top */
    musicPhase = -2; publish(); phaseMusic(1);
  }
  /* out of hearts: the host retries from the act, unless the rush takes it back (close after its step returns) */
  function died() {
    dbg('boss', 'draedon lose'); dbgT('draedon-lose');
    if (NEU.rush && NEU.rush.noteDeath && NEU.rush.noteDeath('draedon')) leaving = true;
  }
  function step(dt) {
    var mode;
    if (paused || wrap.hidden || !h || !dt || dt < 0) return;   /* P1-13: frozen under the pause panel, no dt debt */
    if (dt > 2) dt = dt / 1000;
    if (h.sim) h.sim.god = h.god || !!(NEU.cheat && NEU.cheat.god);   /* dev `god on` (dev.js) */
    mode = state.mode;
    h.step(Math.min(0.1, dt));
    if (leaving) { leaving = false; close(); return; }
    publish();
    if (state.mode === 'nuke' && mode !== 'nuke') shatter();
    phaseMusic(state.phase);
    if (h.end && h.end.mode === 'wake') wake();
    else if (h.end && h.end.mode === 'lose') lose();
  }
  function open(opts?) {
    practice = !!((opts && (opts.practice || opts.rush)) || (NEU.rush && NEU.rush.armedFor && NEU.rush.armedFor('draedon')));
    paused = false; leaving = false;
    B.open('draedon'); if (practice && NEU.save && NEU.save.flag) NEU.save.flag('boss_entered', 0);
    dbg('boss', 'draedon enter');
    wrap.hidden = false;
    max = B.hp(100); run = null; shattered = 0; musicPhase = -2;
    Object.assign(state, { mode: 'fight', phase: 1, hp: max, max: max, attack: null, vulnerable: false, telegraph: null, hazard: null, frame: 0, bg: LOOK[1],
      playerHp: B.playerHp(6), pmax: B.playerHp(6), strip: false, haze: 0, fog: 0, count: 0, flash: 0, flashes: 0, shattered: 0, soulY: 0, room: null });
    document.body.classList.add('is-playing');
    NEU.activeMinigame = 'draedon';
    if (NEU.kernel) NEU.kernel.push('draedon');
    phaseMusic(1);
    begin();
  }
  /* the renderer loads after the page: hold the door until it is there */
  function begin() {
    if (wrap.hidden) return;
    if (!host()) { waiting = setTimeout(begin, 60); return; }
    h.god = god; h.paused = false; h.iframes = Math.round(B.iframes(60)); h.open('draedon', practice); publish();
  }
  function shut() {
    paused = false; clearTimeout(waiting);
    B.close('draedon');
    dbg('boss', 'draedon exit');
    if (NEU.kernel && NEU.kernel.current() === 'draedon') NEU.kernel.pop();
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('draedon', -1);
    musicPhase = -1;
    wrap.hidden = true;
    if (NEU.activeMinigame === 'draedon') NEU.activeMinigame = null;
    if (!document.getElementById('exo') || document.getElementById('exo').hidden) document.body.classList.remove('is-playing');
    if (NEU.rush && NEU.rush.afterClose) NEU.rush.afterClose('draedon');
  }
  function close() { if (wrap.hidden) return; if (h && h.mode !== 'off') h.close(); else shut(); }
  function pauseClose() { paused = false; if (h) h.paused = false; }
  function pauseOpen() {
    if (wrap.hidden || !h || paused || h.mode !== 'fight' || !(NEU.menu && NEU.menu.pause)) return;
    paused = h.paused = true; h.held = {};
    NEU.menu.pause({ name: 'Draedon', overlay: true, resume: pauseClose, exit: function () { pauseClose(); close(); } });
  }
  function onKey(e, down) {
    if (wrap.hidden || !h) return;
    if (down && B.f3 && B.f3(e)) return;
    if (paused && ((NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_))) return;   /* the pause panel owns the keys */
    var k = e.key, r;
    if (NEU.keys && NEU.keys.route) { r = NEU.keys.route(k, {}); if (r.swallow) return; k = r.to; }
    if (!k) return;
    if (k === 'Escape') {
      if (!down || e.repeat || document.getElementById('confirmExit')) return;
      if (NEU.menu && NEU.menu.pause) pauseOpen();
      else if (NEU.engine && NEU.engine.confirmExit) NEU.engine.confirmExit('Draedon', close);
      else close();
      return;
    }
    h.key(k, down, e.repeat);
    publish();
  }
  addEventListener('keydown', function (e) { onKey(e, true); });
  addEventListener('keyup', function (e) { onKey(e, false); });
  addEventListener('blur', function () { if (h) h.held = {}; pauseOpen(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pauseOpen(); });
  addEventListener('resize', function () { if (h && !wrap.hidden) h.layout(); });
  if (NEU.kernel) NEU.kernel.register('draedon', {
    tick: function (dt) { step(dt); }, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'draedon' ? NEU.gfx.snapshot() : cv; },
    running: function () { return !wrap.hidden && state.mode !== 'wake'; }
  });
  NEU.draedon = {
    open: open, close: close, step: step, state: state,
    /** n in the fight's own units (max = B.hp(100)); only lands while the chair is down */
    damage: function (n) {
      var s = h && h.sim, T, before;
      if (!s || wrap.hidden || !state.vulnerable || !(n > 0)) return false;
      T = s.teams.draedon; before = T.hp;
      s.hurtTeam(s.mechs.draedon, B.hit(n) * T.max / max);
      publish(); phaseMusic(state.phase);
      return T.hp < before;
    },
    hurt: function (n) {
      var s = h && h.sim;
      if (!s || state.mode !== 'fight' || s.inv > 0 || (NEU.cheat && NEU.cheat.god)) return;
      if (!s.god) s.hp = s.kit.hp = Math.max(1, s.hp - ((n || 1) - 1));
      s.hurtPlayer(); publish();
    },
    god: function (on) { god = !!on; if (h) { h.god = god; if (h.sim) h.sim.god = god; } },
    get paused() { return paused; }, get practice() { return practice; }, get hitboxes() { return B.showHitboxes; },
    get running() { return !wrap.hidden && state.mode !== 'wake'; }
  };
})();
