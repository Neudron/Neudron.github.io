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
  var SHORT: any = { scal: 'Calamitas', plat: 'Polterghast dungeon', polt: 'Polterghast soul', exo: 'Exo', draedon: 'Draedon', bullet: 'Soul room' };
  var SUBS = ['attacks', 'phases', 'stats', 'order', 'timing', 'difficulty'];
  /* recent: per fight, the attacks forced or seen, newest first */
  var fight = 'scal', openAtk = '', again = '', recent: any = {}, filter = '', atkMode = 'all', ui: any = null;
  var fightStart = 0, runKey = '', aliveFight = '', lastHearts = 0, retriedAt = 0;

  /* ── the record: a key is a NEU.tune path ─────────────────────── */
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function split(path) { var i = path.lastIndexOf('.'); return [path.slice(0, i), path.slice(i + 1)]; }
  function get(path) { var p = split(path), o = T.get(p[0]); return o ? o[p[1]] : T.get(path); }
  S.section('boss', {
    get: get,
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
  /* ── starting and stopping ────────────────────────────────────── */
  /* the fight lays itself out in the room beside the menu, not under it */
  var full: any = null;
  function room(on) {
    if (on === !!full) return;
    document.body.classList.toggle('bs-open', on);
    if (on) { full = Object.getOwnPropertyDescriptor(window, 'innerWidth'); Object.defineProperty(window, 'innerWidth', { configurable: true, get: function () { return Math.max(480, document.documentElement.clientWidth - S.width); } }); }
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
    fight = id; again = ''; openAtk = ''; aliveFight = ''; fightStart = performance.now(); runKey = id;
    leave(); giveBack(); kept = copy(NEU.save.data);
    if (NEU.cheat) NEU.cheat.god = S.prefs.safe !== false;
    if (id === 'plat') { NEU.save.give('boss_key'); if (!NEU.dgnPolt.begin()) S.say('the dungeon fight did not start', true); }
    else if (id === 'bullet') NEU.bullet.open({ variant: false });
    else NEU[id].open({ practice: true });
    if (id === 'exo') NEU.exo.pick('thanatos');
    if (id === 'scal') dev().phase(0);   /* past the intro */
    S.refresh();
  }
  window.addEventListener('pagehide', giveBack);   /* a reload mid-fight must not keep the fight's coins and keys */
  function running() { return [fight].concat(Object.keys(FIGHTS)).filter(function (id) { return on(id); })[0] || ''; }
  function use(id) {
    if (!on(id)) start(id);
    else if (fight !== id) { fight = id; again = ''; openAtk = ''; S.refresh(); }
  }
  function names(d) { return [].concat.apply([], d.tables.map(function (t) { return Object.keys(T.get(t)).filter(function (k) { return !HIDE.test(k); }).map(function (k) { return { id: k, path: t + '.' + k }; }); })); }
  function attacks(id) { var d = dev(id); return names(d).filter(function (a) { return d.force && (d.fixed || []).indexOf(a.id) < 0; }); }
  function note(id, n) { var l = recent[id] || []; if (l[0] !== n) recent[id] = [n].concat(l.filter(function (x) { return x !== n; })).slice(0, 8); }
  function force(id, n) {
    use(id); note(id, n); if (again) again = n;
    if (dev().force(n) === false) S.say('this one cannot be forced', true);
  }
  function repeat(id, n) {
    if (fight === id && again === n) again = '';
    else { force(id, n); again = n; }
  }
  function phase(id, i) { use(id); again = ''; dev().phase(i); S.refresh(); }
  function restart() { start(running() || fight); }
  function once() {
    var id = running() || fight, n = (recent[id] || [])[0];
    if (n && attacks(id).some(function (a) { return a.id === n; })) force(id, n);
    else S.say('no attack to run again yet', true);
  }
  function kill() {
    var id = running(), n = id && dev(id).now();
    if (!id) return S.say('no fight is running', true);
    if (dev(id).hp) dev(id).hp(1 / n.max); else NEU.bullet.t = n.max - 1;   /* the soul room is a timer: one second left */
  }
  function safe() { NEU.cheat.god = S.prefs.safe = !NEU.cheat.god; S.savePrefs(); }
  function boxes() { NEU.boss.showHitboxes = !NEU.boss.showHitboxes; }

  /* ── for moments.ts: what is going on in a fight, and back to it ─ */
  S.boss = {
    fight: function () { return running() || null; },
    /* filled up with the rest, so a list is useful before anything ran */
    recent: function () {
      var id = running(), all = id ? attacks(id).map(function (a) { return a.id; }) : [];
      return (recent[id] || []).filter(function (n) { return all.indexOf(n) >= 0; }).concat(all.filter(function (n) { return (recent[id] || []).indexOf(n) < 0; })).slice(0, 8);
    },
    capture: function () {
      var id = running(), d = id && dev(id), n = id && d.now(), at = id && ((fight === id && again) || n.attack);
      if (!id) return null;
      return { kind: 'fight', fight: id, phase: n.phase, hp: n.max ? n.hp / n.max : 1, hearts: n.hearts, attack: at, repeat: fight === id && !!again, lead: d.lead ? d.lead.get() : '',
        name: SHORT[id] + ', ' + (d.phases[n.phase] || 'fight') + (at ? ', ' + plain(at) : '') };
    },
    restore: function (m) {
      var d, can;
      if (on(m.fight) && kept) use(m.fight); else start(m.fight);
      d = dev(); again = '';
      if (m.lead && d.lead) d.lead.set(m.lead);
      d.phase(m.phase);
      /* exo: forcing a partner's own attack would change who leads and lose the phase */
      can = m.attack && attacks(m.fight).some(function (a) { return a.id === m.attack && (m.fight !== 'exo' || /\.combos\./.test(a.path) || a.path.indexOf('.' + m.lead + '.') > 0); });
      if (can) { d.force(m.attack); note(m.fight, m.attack); again = m.repeat ? m.attack : ''; }
      if (d.hp) d.hp(m.hp); else NEU.bullet.t = d.now().max * (1 - m.hp);
      d.hearts(Math.max(1, m.hearts));
      S.refresh();
    },
    /* out of a fight, the save given back */
    quit: function () { aliveFight = ''; if (running()) { again = ''; leave(); } giveBack(); }
  };

  /* ── commands and watches: the same actions, from anywhere ─────── */
  [{ id: 'boss.restart', label: 'restart the fight', words: 'start retry again reset', run: restart },
    { id: 'boss.again', label: 'last attack once more', words: 'again retry force repeat', run: once },
    { id: 'boss.repeat', label: 'repeat this attack over and over', words: 'loop practice', on: function () { return !!again; }, run: function () {
      var id = running() || fight, n = again || (recent[id] || [])[0];
      if (n) { repeat(id, n); S.refresh(); } else S.say('no attack to repeat yet', true);
    } },
    { id: 'boss.kill', label: 'boss to 1 health', words: 'kill win finish skip hp', run: kill },
    { id: 'cheat.safe', label: 'cannot be hurt', words: 'god invincible immortal no damage hearts hp', keep: true, on: function () { return !!NEU.cheat.god; }, run: safe },
    { id: 'cheat.boxes', label: 'show hit boxes', words: 'hitbox collision debug', keep: true, on: function () { return !!NEU.boss.showHitboxes; }, run: boxes }
  ].forEach(S.command);
  S.provide('boss', function () {
    var out: any[] = [];
    Object.keys(FIGHTS).forEach(function (id) {
      var d = dev(id);
      if (!d) return;
      out.push({ id: 'boss.start:' + id, label: 'start: ' + FIGHTS[id], words: 'fight boss restart retry ' + SHORT[id], run: function () { start(id); } });
      d.phases.forEach(function (p, i) { out.push({ id: 'boss.phase:' + id + ':' + i, label: 'phase: ' + p + ' (' + SHORT[id] + ')', words: 'skip jump boss hp health', run: function () { phase(id, i); } }); });
      attacks(id).forEach(function (a) { out.push({ id: 'boss.force:' + id + ':' + a.id, label: 'force: ' + plain(a.id) + ' (' + SHORT[id] + ')', words: 'attack boss practice ' + a.id, run: function () { force(id, a.id); S.refresh(); } }); });
      names(d).forEach(function (a) { out.push({ id: 'boss.edit:' + id + ':' + a.id, label: 'edit: ' + plain(a.id) + ' (' + SHORT[id] + ')', words: 'attack change tune speed ' + a.id, run: function () {
        S.show(true); S.go('boss');
        fight = id; openAtk = a.path; filter = ''; S.prefs.bossSub = 'attacks'; S.savePrefs(); S.refresh();
        if (ui && ui.open) ui.open.scrollIntoView({ block: 'nearest' });
      } }); });
    });
    return out;
  });
  function now() { var id = running(); if (!id) return null; var n = dev(id).now(); n.id = id; return n; }
  function shots(id) {
    var list = id === 'scal' ? NEU.scal.bullets : id === 'plat' ? NEU.dgnPolt.shots : id === 'polt' ? NEU.polt.bullets : id === 'bullet' ? NEU.bullet.bullets : null;
    return list ? list.length : null;
  }
  [['boss.attack', 'attack now', function (n) { return n.attack ? plain(n.attack) : 'between attacks'; }],
    ['boss.phase', 'phase', function (n) { return dev(n.id).phases[n.phase] || null; }],
    ['boss.health', 'boss health', function (n) { return Math.ceil(n.hp) + ' of ' + Math.round(n.max) + (n.id === 'bullet' ? ' seconds left' : ''); }],
    ['boss.hearts', 'your hearts', function (n) { return Math.ceil(n.hearts) + ' of ' + n.maxHearts; }],
    ['boss.shots', 'shots on screen', function (n) { return shots(n.id); }]
  ].forEach(function (w: any) { S.watch({ id: w[0], label: w[1], get: function () { var n = now(); return n ? w[2](n) : null; } }); });

  /* ── every tick: repeat, give the save back, keep the menu honest ─ */
  function status() {
    if (!NEU.boss.dev.scal) return;
    var rn = running(), rnD = rn && dev(rn), rnN = rn && rnD.now();
    var d = dev(), n = d && d.now();
    if (rn && rnN && rnN.on) {
      if (runKey !== rn) { runKey = rn; fightStart = performance.now(); }
      if (rnN.hearts > 0) { aliveFight = rn; lastHearts = rnN.hearts; }
      else if (aliveFight === rn && S.prefs.autoRetry && Date.now() - retriedAt > 1200) {
        var deadId = aliveFight; aliveFight = '';
        if (S.moments && S.moments.retryFight && S.moments.retryFight(deadId)) { retriedAt = Date.now(); if (S.toast) S.toast('retried moment after death'); return; }
      }
    } else {
      if (aliveFight && lastHearts <= 1 && S.prefs.autoRetry && Date.now() - retriedAt > 1200) {
        var lostId = aliveFight; aliveFight = '';
        if (S.moments && S.moments.retryFight && S.moments.retryFight(lostId)) { retriedAt = Date.now(); if (S.toast) S.toast('retried moment after death'); return; }
      }
      if (!rn) { runKey = ''; aliveFight = ''; }
    }
    if (rnN && rnN.on && ((rn === fight && again) || rnN.attack)) note(rn, rn === fight && again ? again : rnN.attack);
    if (n && n.on && again && n.attack !== again) d.force(again);
    if (kept && !(NEU.plat && NEU.plat.running()) && !rn) giveBack();
    if (!ui || !ui.top.isConnected) return;
    var up = n && n.on, bul = fight === 'bullet';
    var sc = up ? shots(fight) : null, elapsed = up && fightStart ? Math.max(0, (performance.now() - fightStart) / 1000).toFixed(1) + 's' : '';
    var meta = up ? [elapsed, sc != null ? sc + ' shots' : ''].filter(Boolean).join(', ') : '';
    function txt(el, t) { if (el.textContent !== t) el.textContent = t; }
    function press(el, v) { el.setAttribute('aria-pressed', String(!!v)); }
    txt(ui.lineTxt, !up ? 'not running' : (n.attack ? plain(n.attack) : d.tables.length ? 'between attacks' : 'running') + (d.phases[n.phase] ? ', phase: ' + d.phases[n.phase] : '') + (again ? ', repeating' : ''));
    txt(ui.meta, meta);
    ui.line.title = ui.lineTxt.textContent + (meta ? ' (' + meta + ')' : '');
    ui.boss.fill.style.width = up ? Math.max(0, Math.min(100, 100 * n.hp / n.max)) + '%' : '0';
    ui.you.fill.style.width = up && n.maxHearts ? Math.max(0, Math.min(100, 100 * n.hearts / n.maxHearts)) + '%' : '0';
    txt(ui.boss.num, up ? Math.ceil(n.hp) + (bul ? ' s left' : ' / ' + Math.round(n.max)) : '');
    txt(ui.you.num, up ? Math.ceil(n.hearts) + ' / ' + n.maxHearts : '');
    txt(ui.start, up ? 'restart' : 'start');
    txt(ui.stop, S.clock.rate ? 'stop' : 'run');
    press(ui.stop, !S.clock.rate);
    ui.speeds.forEach(function (s) { press(s[0], S.clock.rate === s[1]); });
    press(ui.safe, NEU.cheat.god); press(ui.boxes, NEU.boss.showHitboxes);
    ui.rows.forEach(function (r) {
      var run = up && n.attack === r.id, ed = !!changed(r.path).length;
      var tag = ed && run ? 'edited now' : ed ? 'edited' : run ? 'now' : '';
      r.el.classList.toggle('bs-run', run);
      txt(r.name, plain(r.id));
      txt(r.tag, tag);
      r.tag.hidden = !tag;
      r.el.title = plain(r.id) + (tag ? ' (' + tag + ')' : '');
      if (r.repeat) press(r.repeat, again === r.id);
      if (r.back) r.back.disabled = !ed;
    });
    if (ui.subBtns) ui.subBtns.forEach(function (sb) { var cnt = subCount(sb[1], d); txt(sb[0], sb[1] + (cnt ? ' ' + cnt : '')); });
    if (ui.resetFight) { var fc = changed('boss.' + fight).length; ui.resetFight.hidden = !fc; txt(ui.resetFight, 'reset fight (' + fc + ')'); }
  }
  setInterval(status, 80);

  /* ── the tab ──────────────────────────────────────────────────── */
  document.head.appendChild(h('style', { text: '#studio .bs-top{position:sticky;top:-2px;z-index:2;background:#08080B;margin:-2px -10px 0 -12px;padding:8px 10px 6px 12px;border-bottom:1px solid #2a2a35}' +
    '#studio .bs-top select{width:100%}#studio .bs-line{display:flex;gap:8px;align-items:baseline;color:#EDE7DE}#studio .bs-line>span:first-child{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#studio .bs-line>small{flex:none;font-size:13px;color:#A9A4B6;white-space:nowrap}' +
    '#studio .bs-bar{display:grid;grid-template-columns:36px 1fr 88px;gap:6px;align-items:center;font-size:14px;color:#A9A4B6}#studio .bs-bar i{display:block;height:6px;background:#22222E}#studio .bs-bar b{display:block;height:6px;width:0;background:#B892FF}#studio .bs-bar.you b{background:#EDE7DE}#studio .bs-bar span:last-child{text-align:right;white-space:nowrap}' +
    '#studio .bs-top .st-list{margin:5px 0 0;gap:3px}#studio .bs-top button{padding:1px 5px;min-height:26px}#studio .bs-top .bs-subs{gap:2px}#studio .bs-top .bs-subs button{padding:1px 4px;font-size:13px;min-height:24px}' +
    '#studio .bs-atk{gap:2px;padding:0;height:28px;font-size:14px}#studio .bs-atk>span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#studio .bs-atk .bs-tag{flex:none;font-style:normal;font-size:12px;color:#B892FF;padding:0 2px;white-space:nowrap}#studio .bs-atk button{min-height:22px;height:22px;padding:0 3px;font-size:13px}#studio .bs-atk .st-pinbtn{opacity:.45;padding:0 2px}#studio .bs-atk:is(:hover,:focus-within) .st-pinbtn,#studio .bs-atk .st-pinbtn[aria-pressed=true],#studio .bs-atk .st-pinbtn:focus-visible{opacity:1}#studio .bs-atk.bs-run>span{color:#B892FF}' +
    '#studio .bs-edit{border-left:2px solid #B892FF;padding-left:10px;margin-bottom:8px}' +
    'body.bs-open .tphud:not(.is-dock){left:calc((100vw - var(--st-w,400px))/2)}' }));

  function subs(d, all) {
    var extra = Object.keys(d.extra || {}), has: any = { attacks: all.length, phases: d.phases.length, stats: d.stats.length, order: d.order, timing: extra.some(function (k) { return !/^phase/.test(k); }), difficulty: 1 };
    return SUBS.filter(function (s) { return has[s]; });
  }
  function extras(el, d, phases) {
    var keys = Object.keys(d.extra || {}).filter(function (k) { return /^phase/.test(k) === phases; });
    keys.forEach(function (k) { edit(el, d.extra[k], k, k); });
    keys.forEach(function (k) { if (changed(d.extra[k]).length) el.appendChild(S.button('back to shipped: ' + k, function () { restore(d.extra[k]); })); });
  }
  function subCount(s, d) {
    if (s === 'attacks') return d.tables.reduce(function (n, t) { return n + changed(t).length; }, 0);
    if (s === 'stats') return changed('boss.stats.' + fight).length;
    if (s === 'order') return Object.keys(d.order || {}).reduce(function (n, k) { return n + changed(d.order[k]).length; }, 0);
    if (s === 'phases' || s === 'timing') return Object.keys(d.extra || {}).filter(function (k) { return /^phase/.test(k) === (s === 'phases'); }).reduce(function (n, k) { return n + changed(d.extra[k]).length; }, 0);
    if (s === 'difficulty') return changed('boss.tiers').length;
    return 0;
  }
  var PANES: any = {
    attacks: function (el, d, all, rows) {
      var search = h('input', { type: 'search', value: filter, placeholder: 'filter attacks', 'aria-label': 'filter attacks', style: 'margin-top:6px', oninput: function () { filter = search.value; sift(); } });
      var fightEdited = changed('boss.' + fight).length;
      var resetFight = S.button('reset fight (' + fightEdited + ')', function () { restore('boss.' + fight); });
      resetFight.hidden = !fightEdited;
      if (ui) ui.resetFight = resetFight;
      var chips = h('div', { 'class': 'st-list', role: 'group', 'aria-label': 'show attacks', style: 'margin:4px 0' },
        [['all', 'all'], ['recent', 'recent'], ['edited', 'edited']].map(function (m: any) {
          return S.button(m[1], function () { atkMode = m[0]; Array.prototype.forEach.call(chips.querySelectorAll('button[data-m]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-m') === atkMode)); }); sift(); }, atkMode === m[0]);
        }).map(function (b, i) { b.setAttribute('data-m', ['all', 'recent', 'edited'][i]); return b; }).concat([resetFight]));
      function sift() {
        var q = filter.toLowerCase(), rec = recent[fight] || [];
        rows.forEach(function (r) {
          var hide = !S.indexing && (
            (plain(r.id).indexOf(q) < 0 && r.id.toLowerCase().indexOf(q) < 0) ||
            (atkMode === 'recent' && rec.indexOf(r.id) < 0) ||
            (atkMode === 'edited' && !changed(r.path).length)
          );
          r.el.style.display = hide ? 'none' : '';
          if (r.box) r.box.style.display = hide ? 'none' : '';
        });
      }
      el.appendChild(search);
      el.appendChild(chips);
      all.forEach(function (a) {
        var can = d.force && (d.fixed || []).indexOf(a.id) < 0, r: any = { id: a.id, path: a.path }, cmd = 'boss.force:' + fight + ':' + a.id;
        r.name = h('span', { text: plain(a.id), title: plain(a.id) });
        r.tag = h('em', { 'class': 'bs-tag', hidden: true });
        if (can) r.repeat = S.button('repeat', function () { repeat(fight, a.id); status(); }, again === a.id);
        el.appendChild(r.el = h('div', { 'class': 'st-item bs-atk' }, [r.name, r.tag,
          can ? h('button', { type: 'button', text: 'force', onclick: function () { force(fight, a.id); status(); } }) : null, r.repeat,
          S.button('edit', function () { openAtk = openAtk === a.path ? '' : a.path; S.refresh(); }, openAtk === a.path),
          can ? S.pinBtn(cmd) : h('span', { style: 'flex:none;width:27px' })]));
        rows.push(r);
        if (openAtk !== a.path) return;
        el.appendChild(r.box = h('div', { 'class': 'bs-edit' }));
        edit(r.box, a.path, a.id, '');
        if (/^boss\.(polt|exo|draedon|plat)/.test(a.path)) r.box.appendChild(S.note('Times are in frames: 60 is one second.'));
        r.box.appendChild(r.back = S.button('back to shipped', function () { restore(a.path); }));
        if (ui) ui.open = r.box;
      });
      el.appendChild(S.note('Force runs it now, repeat over and over, also with the menu closed. To play, click beside the menu.'));
      sift();
    },
    phases: function (el, d) {
      el.appendChild(S.title('jump to a phase'));
      el.appendChild(h('div', { 'class': 'st-list' }, d.phases.map(function (p, i) { return S.button(p, function () { phase(fight, i); }); })));
      if (d.lead) el.appendChild(h('div', { 'class': 'st-list' }, Object.keys(d.lead.names).map(function (id) { return S.button(d.lead.names[id] + ' leads', function () { use(fight); again = ''; d.lead.set(id); S.refresh(); }, d.lead.get() === id); })));
      if (d.hp) el.appendChild(S.slider('boss health now, %', { get: function () { var m = d.now(); return Math.round(100 * m.hp / m.max) || 100; }, set: function (v) { if (on()) d.hp(v / 100); } }, 1, 100, 1));
      el.appendChild(S.slider('your hearts now', { get: function () { return Math.ceil(d.now().hearts) || 1; }, set: function (v) { if (on()) d.hearts(Math.max(1, v)); } }, 1, 30, 1));
      extras(el, d, true);
    },
    stats: function (el, d) {
      el.appendChild(S.note('For this fight, on every difficulty. 1 = as shipped, 2 = double. Health and hearts count from the next restart.'));
      d.stats.forEach(function (k) {
        var p = 'boss.stats.' + fight + '.' + k, b = S.bind('boss', p, function () { return get(p); });
        el.appendChild(k === 'hearts' ? S.slider(STATS[k][0], b, 0, 30, 1, STATS[k][1]) : S.slider(STATS[k][0], b, 0.1, 5, 0.05));
      });
      if (changed('boss.stats.' + fight).length) el.appendChild(S.button('back to shipped', function () { restore('boss.stats.' + fight); }));
    },
    order: function (el, d, all) {
      if (fight === 'scal') el.appendChild(S.note('Calamitas draws from the list at random and repeats nothing until it is empty.'));
      Object.keys(d.order).forEach(function (k) { order(el, d.order[k], k, k.indexOf(' with ') > 0 ? Object.keys(T.get('boss.exo.combos')) : fight === 'exo' ? Object.keys(T.get(d.order[k].replace('.order.', '.').split('.').slice(0, 3).join('.'))) : all.map(function (a) { return a.id; })); });
    },
    timing: function (el, d) { extras(el, d, false); },
    difficulty: function (el) {
      var i = NEU.diff.index(), t = T.get('boss.tiers');
      el.appendChild(S.note('What each difficulty does, in every fight. The chosen one counts from the next restart.'));
      el.appendChild(h('div', { 'class': 'st-list' }, NEU.diff.list().map(function (id, j) { return S.button(NEU.diff.name(j), function () { NEU.diff.set(id); S.refresh(); }, j === i); })));
      Object.keys(t).forEach(function (k) { var p = 'boss.tiers.' + k + '.' + i; el.appendChild(S.slider(STATS[k] ? STATS[k][0] : plain(k), S.bind('boss', p, function () { return get(p); }), 0, 5, 0.05, STATS[k] && k === 'heals' ? STATS[k][1] : null)); });
      if (changed('boss.tiers').length) el.appendChild(S.button('back to shipped', function () { restore('boss.tiers'); }));
    }
  };

  S.tab({ id: 'boss', label: 'boss', live: true, sections: ['boss'],
    leave: function () { room(false); if (ui) ui.body.style.scrollPaddingTop = ''; ui = null; },
    enter: function () { room(true); fight = running() || fight; S.refresh(); },
    draw: function (el) {
      var d = dev(), all = names(d), has = subs(d, all), sub = has.indexOf(S.prefs.bossSub) >= 0 ? S.prefs.bossSub : has[0], rows: any[] = [];
      var pick = h('select', { 'aria-label': 'fight', onchange: function () { start(pick.value); pick.blur(); } }, Object.keys(FIGHTS).map(function (id) { return h('option', { value: id, text: FIGHTS[id] }); }));
      pick.value = fight;
      function bar(label, cls?) {
        var fill = h('b'), num = h('span');
        return { el: h('div', { 'class': 'bs-bar' + (cls || '') }, [h('span', { text: label }), h('i', {}, [fill]), num]), fill: fill, num: num };
      }
      function btn(label, title, fn) { return h('button', { type: 'button', text: label, title: title, 'aria-label': title, onclick: function () { fn(); status(); } }); }
      var lineTxt = h('span'), lineMeta = h('small');
      var u: any = { body: el, rows: rows, boss: bar('boss'), you: bar('you', ' you'), lineTxt: lineTxt, meta: lineMeta, line: h('div', { 'class': 'bs-line', role: 'status', 'aria-live': 'off' }, [lineTxt, lineMeta]),
        start: btn('start', 'start or restart the fight', function () { start(fight); }),
        stop: btn('stop', 'stop or run', function () { S.clock.toggle(); }),
        speeds: [[0.1, '1/10'], [0.25, '1/4'], [0.5, '1/2'], [1, '1']].map(function (s: any) { return [btn(s[1], 'speed ' + s[1], function () { S.clock.set(s[0]); }), s[0]]; }),
        safe: btn('cannot be hurt', 'cannot be hurt', safe), boxes: btn('hit boxes', 'show hit boxes', boxes) };
      u.subBtns = has.map(function (s) { var n = subCount(s, d); return [S.button(s + (n ? ' ' + n : ''), function () { S.prefs.bossSub = s; S.savePrefs(); u.body.scrollTop = 0; S.refresh(); }, s === sub), s]; });
      u.top = h('div', { 'class': 'bs-top' }, [pick, u.line, u.boss.el, u.you.el,
        h('div', { 'class': 'st-list', role: 'group', 'aria-label': 'run controls' }, [u.start, u.stop, btn('one frame', 'one frame', function () { S.clock.step(); })]
          .concat(u.speeds.map(function (s) { return s[0]; }), [u.safe, u.boxes])),
        h('div', { 'class': 'st-list bs-subs', role: 'group', 'aria-label': 'parts of this tab' }, u.subBtns.map(function (sb) { return sb[0]; }))]);
      el.appendChild(u.top);
      if (S.indexing) { has.forEach(function (s) { el.appendChild(S.title(s)); PANES[s](el, d, all, []); }); return; }
      ui = u;
      PANES[sub](el, d, all, rows);
      status();
      el.style.scrollPaddingTop = u.top.offsetHeight + 'px';   /* focus and scrolling stop below the fixed part */
    } });
})();
