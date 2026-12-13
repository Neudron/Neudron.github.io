/* cel-mode.js — the lower shaft: imported mod rooms played 1:1 on their own cel kernel.
   Optional, behind the elevator's -1 button after the cart ride. Kernel scene "cel".
   Kernel, view and map data load on demand; when cel/<map>.js is missing (a deploy without
   the local-only mod data) the shaft stays shut. Route progress lives in the save flag cel_route. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var STEP = 1 / 60, ROUTE = ['forest-path', 'the-squeeze',
    'isa-good-friend', 'thegur90', 'cat-in-box-01', 'donker19',
    'beefy-uncle', 'holly', 'dozing', 'death-kontrol', 'radley-mctuneston'];
  var overlay, canvas, hud, attachedView = null, live = false, loading = false, idx = 0, acc = 0, keys = {}, prevMini = null, activeEng = null, menuBack = false;
  /* the dev route's layout (cel.html); NEU.keys.route applies the player's rebinds first */
  var MAP = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', c: 'J', ' ': 'K', x: 'X', z: 'G', Shift: 'H', v: 'Z' };
  /* each mod map was converted against one kernel; unmerged rule sets stay apart (same table as cel.html) */
  var ENG = {
    'forest-path': 'base', 'the-squeeze': 'base',
    'isa-good-friend': 'beginner', 'thegur90': 'beginner', 'cat-in-box-01': 'beginner',
    'donker19': 'intermediate',
    'beefy-uncle': 'advanced', 'holly': 'advanced', 'dozing': 'advanced',
    'death-kontrol': 'expert', 'radley-mctuneston': 'expert'
  };

  function need(list, ok, bad) {
    var s;
    if (!list.length) { ok(); return; }
    s = document.createElement('script');
    s.src = list[0];
    s.onload = function () { need(list.slice(1), ok, bad); };
    s.onerror = bad;
    document.body.appendChild(s);
  }
  function tier(id) { return ENG[id] || 'base'; }
  function engNow() { return activeEng || (NEU.cel && NEU.celView ? 'base' : null); }
  function missing(id) {
    var l = [], t = tier(id);
    if (engNow() !== t) l = t === 'base' ? ['js/core/cel.js', 'js/core/cel-view.js'] : ['cel-tiers/cel-' + t + '.js', 'cel-tiers/cel-view-' + t + '.js'];
    if (!(NEU.celMaps && NEU.celMaps[id])) l.push('cel/' + id + '.js');
    return l;
  }
  function loadMap(id, ok, bad) {   /* engine+view pair first, then the map data; base reloads after a tier */
    var t = tier(id);
    need(missing(id), function () { activeEng = t; ok(); }, bad);
  }
  function bindView() {
    if (attachedView !== NEU.celView) { NEU.celView.attach(canvas); attachedView = NEU.celView; }
  }
  function ensure() {
    overlay = document.getElementById('celmode');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'celmode';
      overlay.className = 'celm';
      overlay.hidden = true;
      canvas = document.createElement('canvas');
      canvas.id = 'celCanvas';
      hud = document.createElement('p');
      hud.className = 'celm__hud';
      overlay.appendChild(canvas);
      overlay.appendChild(hud);
      document.body.appendChild(overlay);
    }
    canvas = document.getElementById('celCanvas');
    hud = overlay.querySelector('.celm__hud');
  }
  function saved() { var s = NEU.save && NEU.save.flag('cel_route'); return s && typeof s.i === 'number' ? s : { i: 0 }; }
  function back() {   /* launched from the title menu: leaving returns there */
    if (!menuBack) return;
    menuBack = false;
    if (NEU.menu && NEU.menu.title) NEU.menu.title();
  }
  function shut() {
    loading = false;
    back();
    if (NEU.talk) NEU.talk(['* the -1 button clicks. far below, water.', '* the lower shaft is flooded.'], 'narr');
  }
  function begin(room) {
    var opts = room ? { room: room, intro: false } : {};
    keys = {}; acc = 0;
    NEU.cel.start(ROUTE[idx], opts);
  }
  function open(fromMenu) {
    var s;
    if (live || loading) return true;
    menuBack = !!fromMenu;
    s = saved();
    if (s.i >= ROUTE.length) s = { i: 0 };
    idx = s.i; loading = true;
    loadMap(ROUTE[idx], function () {
      loading = false;
      ensure();
      live = true;
      overlay.hidden = false;
      bindView();
      begin(s.room);
      prevMini = NEU.activeMinigame || null;
      NEU.activeMinigame = 'cel';
      document.body.classList.add('is-playing');
      if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
      if (NEU.kernel) NEU.kernel.push('cel');
    }, shut);
    return true;
  }
  function close() {
    if (!live) return;
    live = false;
    if (NEU.save && NEU.cel && NEU.cel.room && idx < ROUTE.length) NEU.save.flag('cel_route', { i: idx, room: NEU.cel.room.name });
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'cel') NEU.activeMinigame = prevMini;
    if (!prevMini) document.body.classList.remove('is-playing');
    if (NEU.gfx) NEU.gfx.release('cel');
    if (NEU.kernel && NEU.kernel.current() === 'cel') NEU.kernel.pop();
    back();
  }
  function next() {   /* heart taken: the next map on the route */
    idx++;
    if (NEU.save) NEU.save.flag('cel_route', { i: idx });
    if (idx >= ROUTE.length) {
      close();
      if (NEU.talk) NEU.talk(['* the shaft goes quiet. the cabin is still waiting.'], 'narr');
      return;
    }
    live = false; loading = true;
    loadMap(ROUTE[idx], function () { loading = false; live = true; bindView(); begin(null); }, function () { live = true; close(); shut(); });
  }
  function tick(dtMs) {
    var n = 0, C = NEU.cel, p;
    if (!live) return;
    acc += Math.min(0.25, Math.max(0, dtMs) / 1000);
    while (acc >= STEP && n < 8) {
      C.step(keys); acc -= STEP; n++;
      if (C.level.done) { next(); return; }
    }
    NEU.celView.draw(STEP);
    p = C.player;
    if (hud) hud.textContent = ROUTE[idx] + ' · ' + C.room.name + ' · deaths ' + C.level.deaths + (p && p.dashes > 1 ? ' · 2 dashes' : '') + ' · r respawn';
  }
  /* capture phase: while the shaft is open the cabin below must not see these keys */
  function onKey(e) {
    var r, k, down;
    if (!live) return;
    r = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (r.swallow) return;
    k = r.to.length === 1 ? r.to.toLowerCase() : r.to;
    down = e.type === 'keydown';
    if (k === 'Escape') { if (down) close(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    /* Universal R: cel respawns on demand, same verb as walk/plat. */
    if (k === 'r') { if (down && NEU.cel && NEU.cel.respawn) NEU.cel.respawn(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (MAP[k]) { keys[MAP[k]] = down; e.preventDefault(); e.stopImmediatePropagation(); }
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  NEU.celMode = {
    open: open, close: close, ROUTE: ROUTE,
    get running() { return live; }
  };
  if (NEU.kernel) NEU.kernel.register('cel', {
    tick: tick, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'cel' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
  });
})();
