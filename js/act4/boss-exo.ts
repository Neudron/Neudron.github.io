/* boss-exo — the door between the classic page and the Exo Mechs (js/exo, an ES module that ships in the Pixi bundle).
   It holds what the rest of the game asks for: NEU.exo, the 'exo' kernel scene, the win flag, practice, the pause panel. */
(function () {
  'use strict';
  var NEU: any = window.NEU = window.NEU || {} as any;
  var B = NEU.boss, wrap = document.getElementById('exo'), h: any = null, practice = false, god = false, waiting: any = 0;
  var state: any = { mode: 'select', phase: 1, playerHp: 6, pmax: 6, attack: null, practice: false };
  if (!wrap) { NEU.exo = { open: function () {}, state: state }; return; }
  var pickEl = document.getElementById('exoPick'), vulnEl = document.getElementById('exoVuln');

  function host() {
    if (h || !(NEU.gfx && NEU.gfx.exo)) return h;
    h = NEU.gfx.exo.host(); h.onWin = won; h.onClose = shut;
    h.onDeath = function () { if (NEU.rush && NEU.rush.noteDeath) NEU.rush.noteDeath('exo'); };
    return h;
  }
  function publish() {
    var s = h && h.sim;
    state.mode = h ? h.mode : 'select'; state.practice = practice;
    if (s) { state.phase = s.act; state.playerHp = s.hp; state.pmax = s.maxHp; state.attack = s.cur ? s.cur.id : null; }
  }
  function open(opts?) {
    var fl = NEU.save && NEU.save.flagged;
    practice = !!((opts && (opts.practice || opts.rush)) || (NEU.rush && NEU.rush.armedFor && NEU.rush.armedFor('exo')) || (fl && NEU.save.flagged('exo_won')));
    B.open('exo', { practice: practice });
    if (practice && NEU.save && NEU.save.flag) NEU.save.flag('boss_entered', 0);
    wrap.hidden = false; if (pickEl) pickEl.hidden = true; if (vulnEl) vulnEl.textContent = '';
    NEU.activeMinigame = 'exo'; document.body.classList.add('is-playing');
    if (NEU.kernel) NEU.kernel.push('exo');
    begin();
  }
  /* the renderer loads after the page: hold the door until it is there */
  function begin() {
    if (wrap.hidden) return;
    if (!host()) { waiting = setTimeout(begin, 60); return; }
    h.god = god; h.open('exo', practice); publish();
  }
  function shut() {
    clearTimeout(waiting);
    B.close('exo');
    if (NEU.kernel && NEU.kernel.current() === 'exo') NEU.kernel.pop();
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('exo', -1);
    wrap.hidden = true; document.body.classList.remove('is-playing');
    if (NEU.activeMinigame === 'exo') NEU.activeMinigame = null;
    if (NEU.rush && NEU.rush.afterClose) NEU.rush.afterClose('exo');
  }
  function close() { if (wrap.hidden) return; if (h && h.mode !== 'off') h.close(); else shut(); }
  function won() {
    if (NEU.rush && NEU.rush.noteWin) NEU.rush.noteWin('exo');
    if (!practice && NEU.save && NEU.save.flag) NEU.save.flag('exo_won', 1);
    var next = !practice && NEU.draedon && NEU.draedon.open;
    close();
    if (next) NEU.draedon.open();
  }
  function pauseOpen() {
    if (wrap.hidden || !h || h.paused || h.mode !== 'fight' || !(NEU.menu && NEU.menu.pause)) return;
    h.paused = true; h.held = {};
    NEU.menu.pause({ name: 'Exo Mechs', overlay: true, resume: function () { h.paused = false; }, exit: function () { h.paused = false; close(); } });
  }
  function onKey(e, down) {
    if (wrap.hidden || !h) return;
    if (down && B.f3 && B.f3(e)) return;
    if (h.paused && ((NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_))) return;
    var k = e.key, r;
    if (NEU.keys && NEU.keys.route) { r = NEU.keys.route(k, {}); if (r.swallow) return; k = r.to; }
    if (!k) return;
    if (k === 'Escape') {
      if (!down || e.repeat || document.getElementById('confirmExit')) return;
      if (h.mode === 'fight') pauseOpen();
      else if (NEU.engine && NEU.engine.confirmExit) NEU.engine.confirmExit('Exo Mechs', close); else close();
      return;
    }
    h.key(k, down, e.repeat);
  }
  addEventListener('keydown', function (e) { onKey(e, true); });
  addEventListener('keyup', function (e) { onKey(e, false); });
  addEventListener('blur', function () { if (h) h.held = {}; pauseOpen(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pauseOpen(); });
  addEventListener('resize', function () { if (h && !wrap.hidden) h.layout(); });
  function step(dt) { if (h) { h.step(dt); publish(); } }
  if (NEU.kernel) NEU.kernel.register('exo', {
    tick: function (dt) { step(Math.min(0.1, dt / 1000)); }, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'exo' ? NEU.gfx.snapshot() : document.getElementById('exoCanvas'); },
    running: function () { return !wrap.hidden; }
  });
  NEU.exo = {
    open: open, close: close, step: step, state: state,
    pick: function (id) { if (host()) { h.sel = Math.max(0, ['thanatos', 'ares', 'twins'].indexOf(id)); h.start(id); } },
    damage: function (n) { var s = h && h.sim, k; if (s) for (k in s.mechs) if (s.mechs[k].on) { s.hurtTeam(s.mechs[k], n); return; } },
    hurtPlayer: function () { if (h && h.sim) h.sim.hurtPlayer(); },
    god: function (on) { god = !!on; if (h) { h.god = god; if (h.sim) h.sim.god = god; } },
    get paused() { return !!(h && h.paused); }, get practice() { return practice; }, get hitboxes() { return B.showHitboxes; },
    get running() { return !wrap.hidden && !!h && h.mode !== 'select'; }
  };
})();
