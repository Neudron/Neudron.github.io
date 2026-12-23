/* moments.ts — a moment is a place you can jump back to: a fight as it stands, or your spot in a room or level. Kept in this browser (S.prefs). */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU, S: any = NEU.studio, h = S.h, MAX = 12, T = 16;
  var scope = 'all', deleted: any = null;
  function list(): any[] { return S.prefs.moments || (S.prefs.moments = []); }
  function newest() { return list().slice().sort(function (a, b) { return b.used - a.used; }); }

  function here() {
    var m = S.boss.capture(), k = S.scene(), p, id;
    if (m) return m;
    if (k === 'plat') { p = NEU.plat.hero(); id = NEU.plat.levelId(); }
    else if (k === 'engine') { p = NEU.engine.api.player; id = NEU.engine.room; }
    else return null;
    return { kind: k, room: id, x: p.x, y: p.y, face: p.face, name: (k === 'plat' ? 'level ' : 'room ') + id + ', at ' + Math.floor(p.x / T) + ', ' + Math.floor(p.y / T) };
  }
  function save() {
    var m = here();
    if (!m) return S.say('nothing to save here: go into a fight, a room or a level', true);
    m.time = m.used = Date.now();
    if (list().length >= MAX) list().splice(list().indexOf(newest()[MAX - 1]), 1);   /* the one used longest ago makes room */
    list().unshift(m);
    S.savePrefs(); S.refresh(); S.say('moment saved: ' + m.name);
  }
  function overwrite(m) {
    var cur = here();
    if (!cur) return S.say('nothing to save here: go into a fight, a room or a level', true);
    var keepName = m.name;
    Object.keys(m).forEach(function (k) { delete m[k]; });
    Object.keys(cur).forEach(function (k) { m[k] = cur[k]; });
    m.name = keepName; m.time = m.used = Date.now();
    S.savePrefs(); S.refresh(); S.say('updated moment: ' + m.name);
  }

  /* the engine only lands on start points: lend the room one */
  function toRoom(m) {
    var r = NEU.engine.def(m.room), was = r && r.__spawn;
    if (!r) return false;
    if (NEU.plat.running()) NEU.plat.close();
    r.spawns = r.spawns || {};
    r.spawns.__moment = { x: m.x / T - 0.5, y: m.y / T - 1, face: m.face };
    var ok = NEU.engine.warp(m.room, '__moment');
    delete r.spawns.__moment;
    if (r.__spawn === '__moment') { r.__spawn = was || 'default'; NEU.save.capture(); }   /* a reload must not look for it */
    return ok;
  }
  function toLevel(m) {
    var P = NEU.plat, p;
    if (NEU.engine.running) NEU.engine.leave();
    if ((!P.running() || P.levelId() !== m.room) && !P.open(m.room)) return false;
    p = P.hero(); p.x = m.x; p.y = m.y; p.vx = p.vy = 0; p.face = m.face;
    if (P.celOn()) NEU.cel.put({ x: m.x / 2, y: m.y / 2, sx: 0, sy: 0 });
    P.snap();
    return true;
  }
  function load(m?) {
    m = m || newest()[0];
    if (!m) return S.say('no moment saved yet', true);
    m.used = Date.now(); S.savePrefs();
    if (S.open && S.tabName !== 'boss' && S.tabName !== 'moments') S.go('moments');   /* other tabs hold the game still */
    if (m.kind === 'fight') S.boss.restore(m);
    else { S.boss.quit(); if (!(m.kind === 'plat' ? toLevel(m) : toRoom(m))) return S.say('that place is gone: ' + m.room, true); }
    /* a stopped clock stays stopped: a few frames, so the new situation is on screen */
    if (!S.clock.rate) [1, 2, 3, 4].forEach(function (i) { setTimeout(S.clock.step, 50 * i); });
    S.say('back at: ' + m.name);
  }
  function retryFight(id) {
    var m = newest().filter(function (x) { return x.kind === 'fight' && x.fight === id; })[0];
    if (!m) return false;
    load(m);
    return true;
  }
  function toggleRetry() {
    S.prefs.autoRetry = !S.prefs.autoRetry;
    S.savePrefs();
    if (S.toast) S.toast(S.prefs.autoRetry ? 'retry on death: on' : 'retry on death: off');
    S.refresh();
  }

  S.moments = { count: function () { return list().length; }, retryFight: retryFight };
  S.command({ id: 'moment.save', label: 'save this moment', words: 'savestate bookmark checkpoint position state', run: save });
  S.command({ id: 'moment.load', label: 'back to the last moment', words: 'load savestate retry checkpoint return', run: function () { load(); } });
  S.command({ id: 'boss.retryDeath', label: 'retry saved moment on death', words: 'auto reload respawn death practice loop', keep: true, on: function () { return !!S.prefs.autoRetry; }, run: toggleRetry });
  S.provide('moments', function () { return list().map(function (m, i) { return { id: 'moment.load:' + (i + 1), label: 'go back to: ' + m.name, words: 'moment load savestate', run: function () { load(m); } }; }); });

  document.head.appendChild(h('style', { text: '#studio .mo-item{position:relative;flex-wrap:wrap;gap:4px}#studio .mo-item.mo-last::before{content:"";position:absolute;left:-7px;top:2px;bottom:2px;width:2px;background:#B892FF}#studio .mo-item .mo-tag{font-size:12px;color:#B892FF;margin-right:4px}#studio .mo-item .st-pinbtn{opacity:.45}#studio .mo-item:is(:hover,:focus-within) .st-pinbtn,#studio .mo-item .st-pinbtn[aria-pressed=true],#studio .mo-item .st-pinbtn:focus-visible{opacity:1}' }));
  S.tab({ id: 'moments', label: 'moments', live: true, draw: function (el) {
    var all = list(), active = newest()[0], kinds: any = {};
    all.forEach(function (m) { kinds[m.kind] = 1; });
    el.appendChild(S.note('A moment is a place to come back to. Hold F2 for the quick menu.'));
    el.appendChild(h('div', { 'class': 'st-list' }, [
      S.button('save this moment', save),
      S.button('retry on death', toggleRetry, !!S.prefs.autoRetry),
      deleted ? S.button('undo delete', function () { list().splice(Math.min(deleted.index, list().length), 0, deleted.item); deleted = null; S.savePrefs(); S.refresh(); }) : null
    ]));
    if (Object.keys(kinds).length > 1) {
      el.appendChild(h('div', { 'class': 'st-list', role: 'group', 'aria-label': 'filter moments' },
        [['all', 'all'], ['fight', 'fights'], ['engine', 'rooms'], ['plat', 'levels']].filter(function (k) { return k[0] === 'all' || kinds[k[0]]; }).map(function (k) {
          return S.button(k[1], function () { scope = k[0]; S.refresh(); }, scope === k[0]);
        })));
    }
    var shown = all.filter(function (m) { return scope === 'all' || m.kind === scope; });
    if (!all.length) el.appendChild(S.note('None yet. Save one in a fight, a room or a level.'));
    else if (!shown.length) el.appendChild(S.note('No moments in this group.'));
    shown.forEach(function (m) {
      var i = all.indexOf(m), isLast = m === active;
      var name = h('input', { value: m.name, 'aria-label': 'name of moment ' + (i + 1), onchange: function () { m.name = name.value.trim() || m.name; name.value = m.name; S.savePrefs(); } });
      var meta = (m.kind === 'fight' ? 'fight' : m.kind === 'plat' ? 'level' : 'room') + ' · ' + new Date(m.time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      el.appendChild(h('div', { 'class': 'st-item mo-item' + (isLast ? ' mo-last' : '') }, [name,
        h('small', { style: 'flex:1;color:#8A8598', text: meta }),
        isLast ? h('span', { 'class': 'mo-tag', text: 'last' }) : null,
        S.button('go', function () { load(m); }),
        S.button('update', function () { overwrite(m); }),
        S.button('delete', function () { var idx = all.indexOf(m); deleted = { item: m, index: idx }; all.splice(idx, 1); S.savePrefs(); S.refresh(); }),
        S.pinBtn('moment.load:' + (i + 1))]));
    });
  } });
})();
