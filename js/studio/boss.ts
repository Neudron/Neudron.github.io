/* boss.ts — the boss tab: start any fight, force an attack or a phase, edit attacks, order and stats while it runs.
   A fight publishes its tables through NEU.tune ('boss.<fight>...') and its controls through NEU.boss.dev.<fight>; this file knows no fight by heart. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU, S: any = NEU.studio, T: any = NEU.tune, h = S.h;
  var FIGHTS: any = { scal: 'Supreme Calamitas', plat: 'Polterghast (dungeon)', polt: 'Polterghast (soul fight)', exo: 'Exo Mechs', draedon: 'Draedon', bullet: 'Soul room (act 1)' };
  var STATS: any = { bossHp: ['boss health', 'x'], dmg: ['your damage', 'x'], hearts: ['your hearts', '0 = by difficulty'], iframes: ['safe time after a hit', 'x'], healCd: ['wait between heals', 'x'],
    bulletSpeed: ['shot speed', 'x'], gap: ['rest between attacks', 'x'], tele: ['warning time', 'x'], heals: ['healing allowed', '1 = yes, 0 = no'], platForgive: ['platforming mercy', 'x'] };
  var WORDS: any = { keep: 'share of shots fired', pace: 'attack pace', speed: 'shot speed', size: 'shot size', duration: 'length', events: 'shots at frame', count: 'shots per volley', later: 'same, phase 2 and 3', spread: 'fan width',
    tele: 'warning before a shot', gap: 'gap to slip through', gapR: 'ring radius', shape: 'shape', warn: 'warning at frame', hit: 'hits at frame', n: 'pieces', r: 'radius', at: 'starts at second', mode: 'soul', line: 'line said', em: 'emitters',
    intro: 'intro seconds', phaseF: 'phase change length', gapBig: 'rest after a big attack', fogArena: 'fog', fogArenaMax: 'fog at the edge', ceilVeil: 'ceiling veil', anim: 'animation speed' };
  var CHOICES: any = { shape: { polt: ['line', 'fan', 'ring'], thanatos: ['line', 'ring', 'fan'], ares: ['spin', 'turn', 'slash', 'cross', 'super', 'blast'], twins: ['fan', 'line', 'ring', 'ray', 'gatling', 'sweep', 'blitz'],
    combos: ['ring', 'slash', 'beam', 'circle', 'dash', 'burst'], draedon: ['hover', 'line'] }, mode: { bullet: ['red', 'blue'] } };
  var LIMITS: any = { keep: [0.1, 1, 0.05], pace: [0.25, 3, 0.05], size: [0.3, 4, 0.05], tele: [24, 30, 1] };   /* tele: the fight itself holds it to 24..30 frames */
  var HIDE = /^(_|kick$|look$|counter$|origin$)/;
  var SUB = 'display:block;margin:14px 0 4px;color:#B892FF;font-weight:400';
  var fight = 'scal', openAtk = '', again = '', folds: any = {}, live: any = null, rate = 1, poll: any = 0;

  /* ── the record: a key is a NEU.tune path ─────────────────────── */
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function split(path) { var i = path.lastIndexOf('.'); return [path.slice(0, i), path.slice(i + 1)]; }
  function get(path) { var p = split(path), o = T.get(p[0]); return o ? o[p[1]] : T.get(path); }
  S.section('boss', {
    apply: function (map) {
      Object.keys(map).forEach(function (k) { var p = split(k), o = T.get(p[0]); if (o && map[k] !== null) o[p[1]] = copy(map[k]); });
      Object.keys(NEU.boss.dev).forEach(function (id) { if (NEU.boss.dev[id].refill) NEU.boss.dev[id].refill(); });
    },
    name: function (k) { var p = k.split('.'); return p.slice(1).map(function (w) { return FIGHTS[w] || (STATS[w] || [])[0] || WORDS[w] || plain(w); }).join(', '); }
  });
  function set(path, v) { S.commit('boss', [{ key: path, from: get(path), to: v }]); }
  function changed(prefix) { var c = S.config.changes.boss || {}; return Object.keys(c).filter(function (k) { return k === prefix || k.indexOf(prefix + '.') === 0; }); }
  function restore(prefix) {
    var c = S.config.changes.boss || {};
    S.commit('boss', changed(prefix).map(function (k) { return { key: k, from: c[k].to, to: c[k].from }; })); S.refresh();
  }
  function plain(w) { return String(w).replace(/_/g, ': ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(); }

  /* ── one control per value, whatever the table looks like ─────── */
  function limits(key, base) {
    if (LIMITS[key] && !(key === 'tele' && base <= 1)) return LIMITS[key];
    if (Math.abs(base) <= 3 && (base % 1 || base === 1)) return [0, Math.max(3, base * 4), 0.05];
    return [0, Math.max(10, Math.ceil(Math.abs(base) * 4)), base % 1 ? 0.05 : 1];
  }
  function edit(el, path, key, label?) {
    var v = get(path), base = S.original('boss', path, v), b = S.bind('boss', path, function () { return get(path); }), name = label || WORDS[key] || plain(key), hint, opts, L;
    if (HIDE.test(key) || v == null) return;
    hint = changed(path).length ? 'was ' + (Array.isArray(base) ? base.join(', ') : base) : null;
    if (typeof v === 'number') { L = limits(key, base); el.appendChild(S.slider(name, b, L[0], L[1], L[2], hint)); }
    else if (typeof v === 'string') {
      opts = CHOICES[key] && CHOICES[key][path.split('.')[1] === 'exo' ? path.split('.')[2] : path.split('.')[1]];
      el.appendChild(opts ? S.select(name, b, opts, hint) : S.text(name, b, false, hint));
    } else if (Array.isArray(v) && v.length && v.every(function (n) { return typeof n === 'number'; })) {
      el.appendChild(S.text(name, { get: function () { return get(path).join(', '); }, set: function (t) {
        var a = t.split(/[ ,]+/).filter(Boolean).map(Number);
        if (!a.length || a.some(function (n) { return !isFinite(n); })) { S.say('numbers with commas between, please', true); return; }
        set(path, a);
      } }, false, hint));
    } else if (typeof v === 'object') {
      if (label !== '') el.appendChild(h('b', { style: SUB, text: Array.isArray(v) && typeof v[0] === 'string' ? plain(v[0]) : name }));
      Object.keys(v).forEach(function (k) {
        if (typeof v[k] === 'string' && Array.isArray(v)) return;   /* an emitter's own name */
        edit(el, path + '.' + k, k, Array.isArray(v) ? (typeof v[k] === 'number' ? ({ 1: 'every, seconds', 2: 'spin step' })[k] || 'value ' + k : typeof v[k] === 'object' && v[k].at !== undefined ? 'phase ' + (+k + 1) : undefined) : undefined);
      });
    }
  }
  /* attacks in the order they come: move, drop, add */
  function order(el, path, label, names) {
    var a = get(path), add;
    if (!Array.isArray(a)) return;
    el.appendChild(h('b', { style: SUB, text: label }));
    a.forEach(function (n, i) {
      function to(b) { set(path, b); S.refresh(); }
      function swap(j) { var b = a.slice(); b[i] = a[j]; b[j] = n; to(b); }
      el.appendChild(h('div', { 'class': 'st-item' }, [h('span', { style: 'flex:1', text: (i + 1) + '. ' + plain(n) }),
        h('button', { type: 'button', text: '↑', 'aria-label': 'earlier', disabled: i === 0, onclick: function () { swap(i - 1); } }),
        h('button', { type: 'button', text: '↓', 'aria-label': 'later', disabled: i === a.length - 1, onclick: function () { swap(i + 1); } }),
        h('button', { type: 'button', text: 'x', 'aria-label': 'take out', disabled: a.length === 1, onclick: function () { to(a.filter(function (_, j) { return j !== i; })); } })]));
    });
    add = h('select', { 'aria-label': 'add an attack to ' + label, onchange: function () { if (add.value) { set(path, a.concat([add.value])); S.refresh(); } } },
      [h('option', { value: '', text: 'add an attack' })].concat(names.map(function (n) { return h('option', { value: n, text: plain(n) }); })));
    el.appendChild(add);
    if (changed(path).length) el.appendChild(S.button('back to shipped', function () { restore(path); }));
  }
  function fold(el, id, label, fill) {
    var box = h('details', {}, [h('summary', { text: label, style: 'font-size:20px;color:#B892FF;margin:18px 0 6px;cursor:pointer' })]), full = false;
    function open() { if (full) return; full = true; fill(box); }
    box.ontoggle = function () { folds[id] = box.open; if (box.open) open(); };
    if (folds[id]) { box.open = true; open(); }
    el.appendChild(box);
  }

  /* ── the clock: slow motion and single frames, for every fight alike ── */
  var realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window), t0 = 0, v0 = 0, clocked = false;
  function virtual(t) { return v0 + Math.max(0, t - t0) * rate; }
  function clock(r, skip?) {
    var t = realNow();
    if (!clocked) { clocked = true; t0 = v0 = t; rate = 1; performance.now = function () { return virtual(realNow()); }; window.requestAnimationFrame = function (f) { return realRaf(function (ts) { f(virtual(ts)); }); }; }
    v0 = virtual(t) + (skip || 0); t0 = t; rate = r;
  }

  /* ── starting and stopping ────────────────────────────────────── */
  /* the fight lays itself out in the room beside the menu, not under it */
  var full: any = null;
  function room(on) {
    if (on === !!full) return;
    if (on) { full = Object.getOwnPropertyDescriptor(window, 'innerWidth'); Object.defineProperty(window, 'innerWidth', { configurable: true, get: function () { return Math.max(480, document.documentElement.clientWidth - 400); } }); }
    else { Object.defineProperty(window, 'innerWidth', full); full = null; }
    window.dispatchEvent(new Event('resize'));
  }
  function dev(id?) { return NEU.boss.dev[id || fight]; }
  function on(id?) { var d = dev(id); return !!(d && d.now().on); }
  function leave() {
    ['scal', 'polt', 'exo', 'draedon', 'bullet'].forEach(function (id) { if (on(id)) NEU[id].close(); });
    if (NEU.plat && NEU.plat.running()) NEU.plat.close();
    if (NEU.engine && NEU.engine.running) NEU.engine.leave();
  }
  /* a fight started here leaves the save as it was: keys, coins, wins and deaths go back when it is over. Settings changed meanwhile stay. */
  var kept: any = null;
  function giveBack() {
    var d = NEU.save.data, k, any = '';
    if (!kept) return;
    for (k in d.flags) if (/^opt_/.test(k)) kept.flags[k] = d.flags[k];
    for (k in kept) if (k !== 'stamp') d[k] = kept[k];   /* an older stamp reads as a second tab */
    kept = null;
    for (k in d.flags) any = k;
    if (any) NEU.save.flag(any, d.flags[any]);   /* writes the file */
  }
  function start(id) {
    fight = id; again = ''; openAtk = '';
    leave(); giveBack(); kept = copy(NEU.save.data);
    if (NEU.cheat) NEU.cheat.god = true;
    if (id === 'plat') { NEU.save.give('boss_key'); if (!NEU.dgnPolt.begin()) S.say('the dungeon fight did not start', true); }
    else if (id === 'bullet') NEU.bullet.open({ variant: false });
    else NEU[id].open({ practice: true });
    if (id === 'exo') NEU.exo.pick('thanatos');
    if (id === 'scal') dev().phase(0);   /* past the intro */
    S.refresh();
  }
  function names(d) { return [].concat.apply([], d.tables.map(function (t) { return Object.keys(T.get(t)).filter(function (k) { return !HIDE.test(k); }).map(function (k) { return { id: k, path: t + '.' + k }; }); })); }
  function force(n) { if (!on()) start(fight); if (dev().force && dev().force(n) === false) S.say('this one cannot be forced', true); }

  function status() {
    var d = dev(), n = d && d.now();
    if (n && n.on && again && n.attack !== again) d.force(again);
    if (kept && !(NEU.plat && NEU.plat.running()) && !Object.keys(FIGHTS).some(on)) giveBack();
    if (!live || !live.isConnected) return;
    live.textContent = !n || !n.on ? 'not running' : (n.attack ? plain(n.attack) + '. ' : d.tables.length ? 'between attacks. ' : '') + (d.phases[n.phase] ? 'phase: ' + d.phases[n.phase] + '. ' : '') +
      Math.ceil(n.hp) + ' of ' + Math.round(n.max) + (fight === 'bullet' ? ' seconds left. ' : ' health. ') + 'you: ' + Math.ceil(n.hearts) + ' of ' + n.maxHearts;
  }

  S.tab({ id: 'boss', label: 'boss', live: true,
    leave: function () { room(false); },
    enter: function () { room(true); if (!poll) poll = setInterval(status, 80); Object.keys(FIGHTS).forEach(function (id) { if (on(id)) fight = id; }); S.refresh(); },
    draw: function (el) {
      var d = dev(), n = d.now(), all = names(d);
      function flag(label, val, fn) { return S.button(label, function () { fn(!val); S.refresh(); }, val); }
      el.appendChild(h('div', { 'class': 'st-list', style: 'margin-top:10px' }, Object.keys(FIGHTS).map(function (id) { return S.button(FIGHTS[id], function () { start(id); }, id === fight); })));
      el.appendChild(live = h('p', { role: 'status', 'aria-live': 'off', style: 'color:#EDE7DE;min-height:3em' })); status();
      el.appendChild(h('div', { 'class': 'st-list' }, [
        S.button(n.on ? 'restart' : 'start', function () { start(fight); }),
        flag('cannot be hurt', !!NEU.cheat.god, function (v) { NEU.cheat.god = v; }),
        flag('hit boxes', !!NEU.boss.showHitboxes, function (v) { NEU.boss.showHitboxes = v; })]));
      el.appendChild(h('div', { 'class': 'st-list' }, [['stop', 0], ['quarter speed', 0.25], ['half speed', 0.5], ['full speed', 1]].map(function (r: any) { return S.button(r[0], function () { clock(r[1]); S.refresh(); }, rate === r[1]); })
        .concat([S.button('one frame', function () { clock(0, 1000 / 60); S.refresh(); })])));
      el.appendChild(S.note('The fight runs while this menu is open and hears your keys: click beside the menu, then play.'));

      el.appendChild(S.title('jump to a phase'));
      el.appendChild(h('div', { 'class': 'st-list' }, d.phases.map(function (p, i) { return S.button(p, function () { if (!on()) start(fight); again = ''; dev().phase(i); S.refresh(); }); })));
      if (d.lead) el.appendChild(h('div', { 'class': 'st-list' }, Object.keys(d.lead.names).map(function (id) { return S.button(d.lead.names[id] + ' leads', function () { if (!on()) start(fight); again = ''; d.lead.set(id); S.refresh(); }, d.lead.get() === id); })));
      if (d.hp) el.appendChild(S.slider('boss health now, %', { get: function () { var m = d.now(); return Math.round(100 * m.hp / m.max) || 100; }, set: function (v) { if (on()) d.hp(v / 100); } }, 1, 100, 1));
      el.appendChild(S.slider('your hearts now', { get: function () { return Math.ceil(d.now().hearts) || 1; }, set: function (v) { if (on()) d.hearts(Math.max(1, v)); } }, 1, 30, 1));

      if (d.stats.length) fold(el, 'stats', 'stats', function (box) {
        box.appendChild(S.note('For this fight, on every difficulty. 1 = as shipped, 2 = double. Health and hearts count from the next restart.'));
        d.stats.forEach(function (k) {
          var p = 'boss.stats.' + fight + '.' + k, b = S.bind('boss', p, function () { return get(p); });
          box.appendChild(k === 'hearts' ? S.slider(STATS[k][0], b, 0, 30, 1, STATS[k][1]) : S.slider(STATS[k][0], b, 0.1, 5, 0.05));
        });
        if (changed('boss.stats.' + fight).length) box.appendChild(S.button('back to shipped', function () { restore('boss.stats.' + fight); }));
      });
      if (d.order) fold(el, 'order', 'which attacks, in which order', function (box) {
        if (fight === 'scal') box.appendChild(S.note('Calamitas draws from the list at random and repeats nothing until it is empty.'));
        Object.keys(d.order).forEach(function (k) { order(box, d.order[k], k, k.indexOf(' with ') > 0 ? Object.keys(T.get('boss.exo.combos')) : fight === 'exo' ? Object.keys(T.get(d.order[k].replace('.order.', '.').split('.').slice(0, 3).join('.'))) : all.map(function (a) { return a.id; })); });
      });
      if (d.extra) fold(el, 'extra', fight === 'bullet' ? 'phases and what they fire' : 'phases and timing', function (box) {
        Object.keys(d.extra).forEach(function (k) { edit(box, d.extra[k], k, k); });
        Object.keys(d.extra).forEach(function (k) { if (changed(d.extra[k]).length) box.appendChild(S.button('back to shipped: ' + k, function () { restore(d.extra[k]); })); });
      });
      fold(el, 'tier', 'difficulty', function (box) {
        var i = NEU.diff.index(), t = T.get('boss.tiers');
        box.appendChild(S.note('What each difficulty does, in every fight. The chosen one counts from the next restart.'));
        box.appendChild(h('div', { 'class': 'st-list' }, NEU.diff.list().map(function (id, j) { return S.button(NEU.diff.name(j), function () { NEU.diff.set(id); S.refresh(); }, j === i); })));
        Object.keys(t).forEach(function (k) { var p = 'boss.tiers.' + k + '.' + i; box.appendChild(S.slider(STATS[k] ? STATS[k][0] : plain(k), S.bind('boss', p, function () { return get(p); }), 0, 5, 0.05, STATS[k] && k === 'heals' ? STATS[k][1] : null)); });
        if (changed('boss.tiers').length) box.appendChild(S.button('back to shipped', function () { restore('boss.tiers'); }));
      });

      if (all.length) el.appendChild(S.title(all.length + ' attacks'));
      if (all.length) el.appendChild(S.note('Force runs it now. Repeat runs it over and over, also after you close the menu. Edit changes it while it runs.'));
      all.forEach(function (a) {
        var box, can = d.force && (d.fixed || []).indexOf(a.id) < 0;
        el.appendChild(h('div', { 'class': 'st-item' }, [h('span', { style: 'flex:1', text: plain(a.id) + (changed(a.path).length ? ' (edited)' : '') }),
          can ? S.button('force', function () { again = ''; force(a.id); }) : null,
          can ? S.button('repeat', function () { again = again === a.id ? '' : a.id; if (again) force(again); S.refresh(); }, again === a.id) : null,
          S.button('edit', function () { openAtk = openAtk === a.path ? '' : a.path; S.refresh(); }, openAtk === a.path)]));
        if (openAtk !== a.path) return;
        el.appendChild(box = h('div', { style: 'border-left:2px solid #B892FF;padding-left:10px' }));
        edit(box, a.path, a.id, '');
        if (/^boss\.(polt|exo|draedon|plat)/.test(a.path)) box.appendChild(S.note('Times are in frames: 60 is one second.'));
        if (changed(a.path).length) box.appendChild(S.button('back to shipped', function () { restore(a.path); }));
      });
    } });
})();
