/* studio.ts — the developer menu: F2, or /?studio (/?studio=room opens that tab).
   Dev server only: scripts/dev.mjs injects it, index.html and the build never name it.

   Every change is one record in cfg.changes[section][key] = { from, to }: plain JSON, null = "not there".
   A tab file registers a section (how its keys reach the running game) and a tab (the controls), then calls
   S.commit(). Undo, saving, the change list and re-applying on the next load all come from that one record.
   Every action is a command (S.command / S.provide): the search box, the keys and the pinned box all run those. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var FILES = ['room', 'look', 'ui', 'boss', 'hero', 'moments', 'pie'], CONFIG = '/__studio/config.json', LOCAL = 'neu:studio', PREFS = 'neu:studio:prefs';
  var query = new URLSearchParams(location.search), want = query.get('studio');
  var cfg: any = blank(), sections: any = {}, tabs: any[] = [], undone: any[] = [], done: any[] = [];
  var panel, body, status, tabBar, chip, sideBtn, left = false, cur: any = null, open = false, saveT: any = 0, ready = false;

  var commands: any = {}, providers: any = {}, watches: any = {}, conv: any = {}, comparing = false;
  /* how the panel is laid out, never part of the config */
  var prefs: any = {};
  try { prefs = JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch (e) {}
  prefs.pins = prefs.pins || []; prefs.watch = prefs.watch || {}; prefs.recent = prefs.recent || []; prefs.freq = prefs.freq || {};
  function savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch (e) {} }
  /* taken before any tab file patches the clock */
  var realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window);

  function blank() { return { v: 1, base: '', saved: 0, notes: '', changes: {}, pins: [], remakes: {}, presets: {} }; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function copy(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }

  /* ── the record ───────────────────────────────────────────────── */
  function put(section, key, to, from) {
    var sec = cfg.changes[section] || (cfg.changes[section] = {}), r = sec[key];
    if (r) r.to = to; else r = sec[key] = { from: from, to: to };
    if (same(r.from, r.to)) delete sec[key];
    if (!Object.keys(sec).length) delete cfg.changes[section];
  }
  function applyTo(section, map) {
    var s = sections[section];
    if (!s) return;
    try { s.apply(map); } catch (e) { say('could not apply ' + section + ': ' + (e && e.message), true); if (window.console) console.error(e); }
    thaw();
  }
  function step(st, field) {
    var map = {}, other = field === 'to' ? 'from' : 'to';
    st.entries.forEach(function (e) { put(st.section, e.key, e[field], e[other]); map[e.key] = e[field]; });
    applyTo(st.section, map);
    save(); marks();
  }
  var LOCKED = 'showing the game as shipped, editing is off';
  function locked() { if (!comparing) return false; say(LOCKED, true); setTimeout(function () { draw(); syncHud(); }, 0); return true; }
  /* commit(section, [{ key, from, to }]): `from` is the live value before this change. One call is one undo step;
     dragging one slider (same key, under 600 ms apart) stays one step. */
  function commit(section, entries, own?) {
    if (locked()) return;
    entries = entries.map(function (e) { return { key: e.key, from: copy(e.from), to: copy(e.to) }; })
      .filter(function (e) { return !same(e.from, e.to); });
    if (!entries.length) return;
    var last = done[done.length - 1], st: any = { section: section, entries: entries, at: own ? 0 : Date.now() };
    if (last && !own && entries.length === 1 && last.entries.length === 1 && last.section === section && last.entries[0].key === entries[0].key && st.at - last.at < 600) {
      last.entries[0].to = entries[0].to; last.at = st.at; st = last;
    } else done.push(st);
    undone.length = 0;
    step(st, 'to');
  }
  function undo() { if (locked()) return; var st = done.pop(); if (!st) return; undone.push(st); step(st, 'from'); draw(); }
  function redo() { if (locked()) return; var st = undone.pop(); if (!st) return; done.push(st); step(st, 'to'); draw(); }
  function reapply() {
    Object.keys(cfg.changes).forEach(function (sec) {
      var map = {}, c = cfg.changes[sec];
      Object.keys(c).forEach(function (k) { map[k] = c[k].to; });
      applyTo(sec, map);
    });
  }
  /* the game as shipped, the record left alone: while it is on, tab files are shown a config without changes */
  function compare(on) {
    if (!!on === comparing) return;
    comparing = !!on;
    if (comparing) Object.keys(cfg.changes).forEach(function (sec) {
      var map = {}, c = cfg.changes[sec];
      Object.keys(c).forEach(function (k) { map[k] = c[k].from; });
      applyTo(sec, map);
    });
    else reapply();
    say(total()); draw();
    if (!open) toast(comparing ? 'shipped' : 'mine');
  }
  function count() { return Object.keys(cfg.changes).reduce(function (n, s) { return n + Object.keys(cfg.changes[s]).length; }, 0); }
  function total() { var n = count() + cfg.pins.length + Object.keys(cfg.remakes).length; return n + (n === 1 ? ' thing' : ' things') + ' in your config'; }
  function original(section, key, live) { var c = cfg.changes[section]; return c && c[key] ? c[key].from : live; }

  /* ── saving ───────────────────────────────────────────────────── */
  function say(text, bad?) {
    if (comparing && !bad) text = LOCKED;
    if (status) { status.textContent = text; status.className = bad ? 'bad' : ''; }
    if (bad && !open) toast(text);
  }
  var toastEl: any, toastT: any = 0;
  function toast(text) {
    if (!toastEl) toastEl = document.body.appendChild(h('div', { id: 'studioToast', role: 'status' }));
    toastEl.textContent = text; toastEl.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 1600);
  }
  function post(name, data, type) { return fetch('/__studio/' + name, { method: 'POST', headers: { 'content-type': type }, body: data }).then(function (r) { if (!r.ok) throw new Error('server said ' + r.status); return r.json(); }); }
  /* shortcut: one config, last write wins; two tabs editing at once overwrite each other. Merge by record if that ever happens. */
  function save() { clearTimeout(saveT); say('saving'); saveT = setTimeout(flush, 400); }
  function flush() {
    clearTimeout(saveT);
    cfg.saved = Date.now();
    var text = JSON.stringify(cfg);
    try { localStorage.setItem(LOCAL, text); } catch (e) {}
    return post('config.json', text, 'application/json').then(function () { say('saved: ' + total()); },
      function (e) { say('kept in this browser only: ' + e.message, true); });
  }
  function load() {
    var mine: any = null;
    try { mine = JSON.parse(localStorage.getItem(LOCAL) || 'null'); } catch (e) {}
    return fetch(CONFIG).then(function (r) { return r.json(); }).catch(function () { return null; }).then(function (theirs) {
      take(mine && (!theirs || mine.saved > theirs.saved) ? mine : theirs);
    });
  }
  function take(c) {
    cfg = blank();
    if (c && c.v === 1) for (var k in cfg) if (c[k] != null && typeof c[k] === typeof cfg[k]) cfg[k] = c[k];
  }

  /* ── controls: every tab builds from these, so they all look alike ─ */
  function h(tag, attrs?, kids?) {
    var el: any = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (k.slice(0, 2) === 'on') el[k] = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = attrs[k];
      else if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function button(label, fn, on?) { return h('button', { type: 'button', text: label, 'aria-pressed': on == null ? null : String(!!on), onclick: fn }); }
  function row(label, control, hint?) { return h('label', { 'class': 'st-row' }, [h('span', { text: label }), control, hint ? h('small', { text: hint }) : null]); }
  /* bind(section, key, get) → { get, set, section, key }: a control's two ends, and what they are */
  function bind(section, key, get) { return { section: section, key: key, get: get, set: function (v) { commit(section, [{ key: key, from: get(), to: v }]); } }; }
  /* a row that knows its record: marked and resettable when changed, pinnable when the section can read it */
  function tools(el, label, b, t, args?) {
    if (!b || !b.key) return el;
    el._bind = b;
    el.appendChild(el._reset = h('button', { type: 'button', 'class': 'st-reset', text: 'reset', 'aria-label': 'reset ' + label, onclick: function (e) {
      e.preventDefault(); e.stopPropagation();
      var r = rec(b); if (r) { commit(b.section, [{ key: b.key, from: r.to, to: r.from }], true); draw(); }
    } }));
    var s = sections[b.section];
    if (s && s.get) {
      var nm = s.name ? String(s.name(b.key)).replace(/ \([^)]*\)$/, '') : label;
      el.appendChild(pin({ id: 'v:' + b.section + '|' + b.key, t: t, label: nm, section: b.section, key: b.key, conv: b.conv, args: args || [] }));
    }
    mark(el);
    return el;
  }
  function rec(b) { var c = !comparing && cfg.changes[b.section]; return c ? c[b.key] : null; }
  function mark(el) { var r = !!rec(el._bind); el.classList.toggle('st-changed', r); el._reset.hidden = !r; }
  function slider(label, b, min, max, step_, hint?) {
    var num, rng;
    function to(v, other) { v = Number(v); if (!isFinite(v)) return; other.value = v; b.set(v); }
    rng = h('input', { type: 'range', min: min, max: max, step: step_, value: b.get(), 'aria-label': label, oninput: function () { to(rng.value, num); } });
    num = h('input', { type: 'number', step: step_, value: b.get(), 'aria-label': label, onchange: function () { to(num.value, rng); } });
    return tools(row(label, h('span', { 'class': 'st-num' }, [rng, num]), hint), label, b, 'slider', [min, max, step_]);
  }
  function color(label, b, hint?) {
    var txt, sw;
    sw = h('input', { type: 'color', 'aria-label': label, value: /^#[0-9a-f]{6}$/i.test(b.get()) ? b.get() : '#000000', oninput: function () { txt.value = sw.value; b.set(sw.value); } });
    txt = h('input', { type: 'text', value: b.get(), 'aria-label': label, onchange: function () { b.set(txt.value.trim()); if (/^#[0-9a-f]{6}$/i.test(txt.value)) sw.value = txt.value; } });
    return tools(row(label, h('span', { 'class': 'st-num' }, [sw, txt]), hint), label, b, 'color');
  }
  function select(label, b, options, hint?) {
    var el = h('select', { 'aria-label': label, onchange: function () { b.set(el.value === '' ? null : el.value); } }, options.map(function (o) { return h('option', { value: o, text: o === '' ? '(none)' : o }); }));
    el.value = b.get() == null ? '' : b.get();
    return tools(row(label, el, hint), label, b, 'select', [options]);
  }
  function text(label, b, long?, hint?) {
    var el = h(long ? 'textarea' : 'input', { 'aria-label': label, value: b.get() == null ? '' : b.get(), rows: long ? 4 : null, onchange: function () { b.set(el.value); } });
    return tools(row(label, el, hint), label, b, 'text', [!!long]);
  }
  function check(label, b, hint?) { var el = h('input', { type: 'checkbox', 'aria-label': label, checked: !!b.get(), onchange: function () { b.set(el.checked); } }); return tools(row(label, el, hint), label, b, 'check'); }
  function title(t) { return h('h3', { text: t }); }
  function note(t) { return h('p', { text: t }); }

  /* ── where things are ─────────────────────────────────────────── */
  function scene() {
    var P = NEU.plat, E = NEU.engine;
    if (P && P.running && P.running()) return 'plat';
    if (NEU.activeMinigame) return String(NEU.activeMinigame);
    return E && E.running ? 'engine' : 'page';
  }
  function canvasOf(kind) { return kind === 'plat' ? document.getElementById('platCanvas') || visibleCanvas() : visibleCanvas(); }
  function visibleCanvas() {
    var best: any = null, area = 0;
    Array.prototype.forEach.call(document.querySelectorAll('canvas'), function (c) { var r = c.getBoundingClientRect(), a = r.width * r.height; if (a > area && c.isConnected) { area = a; best = c; } });
    return best;
  }
  /* the world under a pointer: { kind, room, x, y (world px), tx, ty (tile), scale, sx(wx), sy(wy) back to the screen } or null */
  function world(cx, cy) {
    var kind = scene(), cv, r, cam, s, room;
    if (kind === 'engine') { var d = NEU.engine.debug; cam = d.cam; room = NEU.engine.room; cv = document.getElementById('engCanvas') || visibleCanvas(); }
    else if (kind === 'plat') { cam = NEU.plat.cam(); room = NEU.plat.levelId(); cv = canvasOf(kind); }
    else return null;
    if (!cv || !cv.getBoundingClientRect().width) cv = visibleCanvas();
    if (!cv) return null;
    r = cv.getBoundingClientRect();
    s = kind === 'engine' ? NEU.engine.debug.scale : r.width / NEU.plat.view().w;
    var x = (cx - r.left) / s + cam.x, y = (cy - r.top) / s + cam.y;
    return { kind: kind, room: room, x: x, y: y, tx: Math.floor(x / 16), ty: Math.floor(y / 16), scale: s,
      sx: function (wx) { return (wx - cam.x) * s + r.left; }, sy: function (wy) { return (wy - cam.y) * s + r.top; } };
  }

  /* Walking rooms keep moving while you edit. A level or a fight would kill you meanwhile, so it holds still:
     an empty scene on top of the kernel stack pauses whatever is under it. */
  var held = false;
  function freeze(on) {
    var K = NEU.kernel;
    if (!K || on === held) return;
    if (on && (open && cur && cur.live || scene() === 'engine' || scene() === 'page')) return;
    if (!K.scenes.studio) K.register('studio', { tick: function () {}, running: function () { return held; } });
    held = on;
    if (on) K.push('studio');
    else { var i = K.stack.indexOf('studio'); if (i >= 0) K.stack.splice(i, 1); K.resetClock(); }
  }
  /* let a held scene draw two frames, so a change shows */
  function thaw() { if (!held) return; freeze(false); requestAnimationFrame(function () { requestAnimationFrame(function () { if (open || palOn) freeze(true); }); }); }

  /* ── commands: every action has a name, so it can be searched, keyed and pinned ── */
  function command(c) { commands[c.id] = c; }
  function guard(what, fn, or?) { try { return fn(); } catch (e) { if (window.console) console.error('studio: ' + what, e); return or; } }
  function allCommands() {
    var seen: any = {}, out: any[] = [];
    function take(c) { if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); } }
    Object.keys(commands).forEach(function (id) { take(commands[id]); });
    Object.keys(providers).forEach(function (n) { (guard(n, providers[n], []) || []).forEach(take); });
    return out;
  }
  function findCmd(id) { return commands[id] || allCommands().filter(function (c) { return c.id === id; })[0] || null; }
  function exec(c) {
    try { c.run(); } catch (e) { say(c.label + ' did not work: ' + (e && e.message), true); if (window.console) console.error(e); }
    if (c.id !== 'menu.search') draw();
    syncHud();
  }
  function runCmd(id) { var c = findCmd(id); if (c) exec(c); else say('not available here: ' + id, true); }
  function isOn(c) { return c.on ? !!guard(c.id, c.on) : null; }

  /* ── width ────────────────────────────────────────────────────── */
  function width() { return Math.max(320, Math.min(640, prefs.width || 400, Math.max(320, document.documentElement.clientWidth - 200))); }
  function sizeVar() { document.documentElement.style.setProperty('--st-w', width() + 'px'); }
  /* the fight and the room lay themselves out beside the panel: let the open tab start over at the new width */
  function resized() { savePrefs(); window.dispatchEvent(new Event('resize')); if (open) go(cur.id); }
  function setWidth(w) { prefs.width = Math.max(320, Math.min(640, Math.round(w))); sizeVar(); grip.setAttribute('aria-valuenow', String(width())); }

  /* ── the panel ────────────────────────────────────────────────── */
  var ANY = ':is(#studio,#studioHud,#studioPal)';
  var CSS = '#studio{position:fixed;right:0;top:0;bottom:0;width:var(--st-w,400px);z-index:2147483646;background:#08080B;border-left:2px solid #EDE7DE;display:flex;flex-direction:column}' +
    '#studio.st-left{right:auto;left:0;border-left:0;border-right:2px solid #EDE7DE}#studio .st-grip{position:absolute;top:0;bottom:0;left:-6px;width:9px;cursor:ew-resize;touch-action:none;z-index:3}#studio.st-left .st-grip{left:auto;right:-6px}#studio .st-grip:hover{background:#B892FF55}' +
    ANY + '{color:#EDE7DE;font:15px/1.3 "Pixelify Sans",monospace;text-align:left;letter-spacing:0}' +
    '#studio[hidden],#studioHud[hidden],#studioPal[hidden],#studioChip[hidden],#studioToast[hidden],' + ANY + ' [hidden]{display:none!important}' + ANY + ' *{box-sizing:border-box;font:inherit;letter-spacing:0}' +
    '#studio nav{display:flex;flex-wrap:wrap;gap:1px;padding:4px 5px;border-bottom:1px solid #2a2a35}#studio nav button{padding:0 3px;min-height:24px;font-size:13px}' +
    ANY + ' button{background:#14141C;color:#EDE7DE;border:1px solid #5C5C70;padding:2px 8px;cursor:pointer;min-height:28px;border-radius:0;flex:none;line-height:1.2;text-transform:none}' +
    ANY + ' button:hover{border-color:#EDE7DE}' + ANY + ' button[aria-pressed=true]{background:#EDE7DE;color:#08080B;border-color:#EDE7DE}' + ANY + ' button:disabled{opacity:.4;cursor:default}' +
    ANY + ' :focus-visible,#studioChip:focus-visible,#studio .st-grip:focus-visible{outline:2px solid #B892FF;outline-offset:1px}' +
    '#studio .st-body{flex:1;overflow:auto;padding:2px 10px 20px 12px;scrollbar-color:#5C5C70 #08080B}' +
    '#studio h3{font-size:18px;margin:12px 0 4px;color:#B892FF;font-weight:400}#studio p{margin:4px 0;color:#A9A4B6}#studio a{color:#B892FF}' +
    ANY + ' .st-row{position:relative;display:grid;grid-template-columns:minmax(112px,32%) minmax(0,1fr) auto;gap:2px 8px;align-items:center;margin:4px 0}' + ANY + ' .st-row>span:first-child{grid-column:1;grid-row:1;overflow-wrap:anywhere;line-height:1.15}' +
    ANY + ' .st-row>:nth-child(2){grid-column:2;grid-row:1}' + ANY + ' .st-row>small{grid-column:2;color:#8A8598}' +
    ANY + ' .st-row.st-changed::before{content:"";position:absolute;left:-7px;top:0;bottom:0;width:2px;background:#B892FF}' +
    ANY + ' .st-reset{grid-column:1;grid-row:2;justify-self:start;min-height:20px;padding:0 6px;font-size:13px}' +
    ANY + ' .st-pinbtn{grid-column:3;grid-row:1;background:none;border-color:transparent;color:#8A8598;padding:0 3px;font-size:13px;opacity:0}' +
    ANY + ' :is(.st-row,.st-opt,.st-item,.st-list):is(:hover,:focus-within) .st-pinbtn,' + ANY + ' .st-pinbtn:focus-visible{opacity:1}' + ANY + ' .st-pinbtn[aria-pressed=true]{opacity:1;background:none;color:#B892FF;border-color:#B892FF}' +
    ANY + ' :where(input,select,textarea){width:100%}' +
    ANY + ' .st-num{display:flex;gap:6px;align-items:center;min-width:0}' + ANY + ' input[type=range]{flex:1;min-width:0;width:auto;accent-color:#B892FF}' + ANY + ' input[type=number]{width:68px;flex:none}' + ANY + ' input[type=color]{width:36px;height:28px;padding:2px;flex:none}' + ANY + ' .st-num input[type=text]{flex:1;min-width:0;width:auto}' +
    ANY + ' input:not([type=range]):not([type=checkbox]),' + ANY + ' select,' + ANY + ' textarea{background:#14141C;color:#EDE7DE;border:1px solid #5C5C70;padding:2px 6px;min-height:28px;border-radius:0}' + ANY + ' input[type=checkbox]{width:18px;height:18px;margin:5px 0;accent-color:#B892FF;justify-self:start}' + ANY + ' textarea{resize:vertical}' +
    '#studio input::file-selector-button{font:inherit;background:#22222E;color:#EDE7DE;border:1px solid #5C5C70;margin-right:8px}' +
    '#studio .st-list{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}#studio .st-item{display:flex;gap:6px;align-items:center;justify-content:space-between;border-bottom:1px solid #22222E;padding:3px 0;overflow-wrap:anywhere}' +
    '#studio details.st-flash,.st-flash{outline:2px solid #B892FF!important;outline-offset:2px}' +
    '#studio footer{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:5px 8px;border-top:1px solid #2a2a35}#studio footer span[role=status]{flex:1 0 100%;color:#8A8598}#studio footer .bad{color:#FF6A6A}#studio footer .st-grow{flex:1}' +
    ANY + ' kbd{color:#A9A4B6;border:1px solid #3a3a48;padding:0 4px;font-size:13px;white-space:nowrap}' +
    '#studioPal{position:relative;padding:6px 8px;border-bottom:1px solid #2a2a35}#studioPal .st-find{display:flex;gap:6px;align-items:center}#studioPal .st-find input{flex:1;min-width:0}' +
    '#studioPal [role=listbox]{position:absolute;left:0;right:0;top:100%;max-height:min(70vh,640px);overflow:auto;background:#08080B;border-bottom:2px solid #EDE7DE;z-index:2;scrollbar-color:#5C5C70 #08080B}' +
    '#studioPal.st-float{position:fixed;left:50%;top:12vh;transform:translateX(-50%);width:min(600px,92vw);z-index:2147483647;background:#08080B;border:2px solid #EDE7DE}#studioPal.st-float [role=listbox]{position:static;max-height:62vh;border:0;margin-top:6px}' +
    '#studioPal .st-opt{display:flex;gap:8px;align-items:center;padding:0 8px;min-height:28px;cursor:pointer}#studioPal .st-opt>span{flex:1;min-width:0}#studioPal .st-opt[aria-selected=true]{background:#2A2240}#studioPal .st-opt[aria-selected=true] .st-pinbtn{opacity:1}#studioPal mark{background:#B892FF33;color:#FFFFFF;padding:0}#studioPal small{color:#8A8598;white-space:nowrap}#studioPal .st-opt button{min-height:22px}#studioPal p{margin:4px 8px;color:#A9A4B6}#studioPal .st-hint{display:flex;flex-wrap:wrap;gap:8px;padding:4px 8px;border-top:1px solid #22222E;color:#8A8598;font-size:12px}#studioPalScrim{position:fixed;inset:0;z-index:2147483645;background:#00000080}' +
    '#studioHud{position:fixed;z-index:2147483646;width:310px;max-height:80vh;overflow:auto;background:#08080BEE;border:1px solid #EDE7DE;padding:0 8px 6px 10px;scrollbar-color:#5C5C70 #08080B}#studioHud.st-dim{opacity:.58}#studioHud.st-dim:hover,#studioHud.st-dim:focus-within{opacity:1}' +
    '#studioHud .st-bar{display:flex;gap:6px;align-items:center;justify-content:space-between;cursor:move;touch-action:none;user-select:none;color:#B892FF;padding:4px 0}#studioHud .st-bar-btns{display:flex;gap:3px}#studioHud .st-bar button{min-height:22px;padding:0 5px;font-size:13px}' +
    '#studioHud .st-row{grid-template-columns:minmax(76px,32%) minmax(0,1fr) auto;gap:2px 6px}#studioHud input[type=number]{width:50px;padding:2px 3px}#studioHud .st-pinbtn{opacity:1}#studioHud .st-cmd{display:flex;gap:4px;justify-content:space-between;margin:4px 0}#studioHud .st-cmd button:first-child{flex:1}#studioHud .st-watch{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 8px;margin:2px 0}#studioHud .st-watch span:first-child{color:#A9A4B6}#studioHud .st-spark{display:block;width:100%;height:26px;margin-top:2px;background:#0D0D14;border:1px solid #22222E}' +
    '#studioToast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;background:#08080B;color:#EDE7DE;border:1px solid #EDE7DE;padding:4px 12px;font:16px "Pixelify Sans",monospace;pointer-events:none}' +
    '#studioChip{position:fixed;right:8px;bottom:8px;z-index:99996;font:16px "Pixelify Sans",monospace;background:#08080B;color:#A9A4B6;border:1px solid #2a2a35;padding:4px 8px;cursor:pointer;opacity:.35}#studioChip:hover,#studioChip:focus-visible{opacity:1}' +
    '#studioVeil{position:fixed;inset:0 var(--st-w,400px) 0 0;z-index:99995;cursor:crosshair}#studioVeil[hidden]{display:none}.st-pin{position:absolute;background:#B892FF;color:#08080B;font:16px "Pixelify Sans",monospace;padding:0 6px;transform:translate(-50%,-50%);pointer-events:none}';

  /* the panel's clicks and wheel stay out of the game */
  function quiet(el) { ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel', 'touchstart'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); }); }
  var grip: any, modeBtns: any[] = [];
  function build() {
    document.head.appendChild(h('style', { text: CSS }));
    sizeVar();
    tabBar = h('nav', { 'aria-label': 'studio tabs' });
    body = h('div', { 'class': 'st-body' });
    status = h('span', { role: 'status' });
    var dragging = false;
    grip = h('div', { 'class': 'st-grip', role: 'separator', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': 'panel width, arrow keys change it', 'aria-valuemin': 320, 'aria-valuemax': 640, 'aria-valuenow': width(),
      onpointerdown: function (e) { e.preventDefault(); dragging = true; grip.setPointerCapture(e.pointerId); },
      onpointermove: function (e) { if (dragging) setWidth(panel.classList.contains('st-left') ? e.clientX : document.documentElement.clientWidth - e.clientX); },
      onpointerup: function () { if (dragging) { dragging = false; resized(); } },
      onkeydown: function (e) { var d = { ArrowLeft: 20, ArrowRight: -20 }[e.key as 'ArrowLeft']; if (!d) return; e.preventDefault(); e.stopPropagation(); setWidth(width() + (panel.classList.contains('st-left') ? -d : d)); resized(); grip.focus(); } });
    buildPal();
    modeBtns = [button('shipped', function () { compare(true); }, false), button('mine', function () { compare(false); }, true)];
    modeBtns[0].title = 'show the game as shipped, your changes are kept'; modeBtns[1].title = 'show your changes';
    panel = h('aside', { id: 'studio', 'aria-label': 'developer menu', hidden: 'hidden' }, [grip, pal, tabBar, body,
      h('footer', {}, [status, button('undo', undo), button('redo', redo), h('span', { 'class': 'st-grow' }), modeBtns[0], modeBtns[1],
        sideBtn = button('other side', function () { left = !left; side(); }), button('play', function () { show(false); })])]);
    chip = h('button', { id: 'studioChip', type: 'button', text: 'F2 studio', onclick: function () { show(true); } });
    document.body.appendChild(panel); document.body.appendChild(chip);
    /* the game listens on window too: while you type or edit, it hears nothing */
    (window as any).__studioKeys = keys;   /* the listener itself sits in the page head (scripts/dev.mjs), ahead of every game script */
    quiet(panel);
    /* on a live tab a clicked button lets go of the keyboard, so the next key plays the fight */
    panel.addEventListener('click', function (e) { var a: any = document.activeElement; if (cur && cur.live && e.detail && a && a.tagName === 'BUTTON' && !pal.contains(a)) a.blur(); });
    window.addEventListener('resize', function () { sizeVar(); placeHud(); });
  }
  function keys(e) {
    /* the pie owns F2, and every key while it is up; without it F2 just opens and closes */
    var pie = S.pie, down = e.type === 'keydown', t: any = e.target, tag = (t && t.tagName) || '';
    if (pie && guard('pie', function () { return pie.key(e); })) return;
    if (!pie && e.key === 'F2') { e.preventDefault(); e.stopImmediatePropagation(); if (down && !e.repeat) show(!open); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && String(e.key).toLowerCase() === 'k') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (down && !e.repeat) { if (palOn) closePal(); else openPal(); }
      return;
    }
    if (palOn) { e.stopImmediatePropagation(); if (down) palKey(e); return; }
    if (hud && hud.contains(t)) {
      e.stopImmediatePropagation();
      var field = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) && !/^(range|checkbox|color)$/.test(t.type);
      if (down && (e.key === 'Escape' || e.key === 'Enter' && field)) setTimeout(function () { t.blur(); });
      return;
    }
    if (open && t === grip && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    if (!open) return;
    /* a live tab: the game hears every key that no control in the menu is using */
    if (cur && cur.live && e.key !== 'Escape' && (e.type === 'keyup' || !panel.contains(document.activeElement))) return;
    e.stopImmediatePropagation();
    if (e.type === 'keyup' && cur && cur.keyup) cur.keyup(e);
    if (!down) return;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) && t.type !== 'range';
    if (e.key === 'Escape') { if (cur && cur.cancel && cur.cancel()) return; show(false); return; }
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (cur && cur.key) cur.key(e);
  }
  function show(on) {
    if (on === open || !ready) return;
    closePal();
    open = on; panel.hidden = !on; chip.hidden = on;
    if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys();
    freeze(false);
    if (on) { go(cur ? cur.id : home()); say(total()); }
    else { if (cur && cur.leave) cur.leave(); if (document.activeElement && panel.contains(document.activeElement)) (document.activeElement as any).blur(); flush(); }
    placeHud();
  }
  /* first opening: the tab that suits where you are; after that the one used last */
  function home() {
    if (want && byId(want)) return want;
    if (prefs.tab && byId(prefs.tab)) return prefs.tab;
    var dev = (NEU.boss && NEU.boss.dev) || {}, s = scene();
    var fight = Object.keys(dev).some(function (id) { return guard(id, function () { return dev[id].now().on; }); });
    var id = fight ? 'boss' : s === 'page' ? 'ui' : s === 'engine' || s === 'plat' ? 'room' : 'go';
    return byId(id) ? id : tabs[0].id;
  }
  /* the bag and the shop reach under the panel: in the ui tab it can stand on the left. The room and notes tabs draw on the left part, so there it stays right. */
  function side() { var can = cur.id === 'ui'; sideBtn.hidden = !can; panel.classList.toggle('st-left', left && can); }
  function byId(id) { return tabs.filter(function (t) { return t.id === id; })[0]; }
  function go(id) {
    if (!byId(id)) return;
    if (cur && cur.leave) guard(cur.id, cur.leave);
    if (!cur || cur.id !== id) body.scrollTop = 0;
    cur = byId(id); prefs.tab = id; savePrefs(); freeze(false); freeze(true); side(); draw();
    if (cur.enter) guard(cur.id, cur.enter);
  }
  function held_(t) { return (t.sections || []).reduce(function (n, s) { return n + (comparing ? 0 : Object.keys(cfg.changes[s] || {}).length); }, 0); }
  function tabLabel(t) { var n = held_(t); return t.label + (n ? ' ' + n : ''); }
  /* after a change: the marks, without rebuilding the tab under the pointer */
  function marks() {
    if (!open) return;
    Array.prototype.forEach.call(body.querySelectorAll('.st-row'), function (el) { if (el._bind) mark(el); });
    tabs.forEach(function (t, i) { if (tabBar.children[i]) tabBar.children[i].textContent = tabLabel(t); });
  }
  function draw() {
    if (!open || !cur) return;
    var top = body.scrollTop;
    tabBar.textContent = '';
    tabs.forEach(function (t) { tabBar.appendChild(button(tabLabel(t), function () { go(t.id); }, t === cur)); });
    modeBtns[0].setAttribute('aria-pressed', String(comparing)); modeBtns[1].setAttribute('aria-pressed', String(!comparing));
    body.textContent = '';
    try { cur.draw(body); } catch (e) { body.appendChild(note('this tab broke: ' + (e && e.message))); if (window.console) console.error(e); }
    body.scrollTop = top;
  }

  /* ── search: every command, tab and control ───────────────────── */
  var pal: any, palIn: any, palList: any, palHint: any, palScrim: any, palOn = false, index: any[] = [], found: any[] = [], at = 0;
  var GROUPS = { menu: 'menu', boss: 'boss', go: 'place', hero: 'hero', clock: 'time', cheat: 'cheats', moment: 'moments', config: 'config', show: 'readouts', tab: 'tabs' };
  var USEFUL = ['boss.restart', 'clock.toggle', 'cheat.safe', 'moment.save', 'moment.load', 'config.compare', 'clock.speed', 'undo'];
  var FIGHT_USEFUL = ['boss.restart', 'boss.again', 'clock.toggle', 'moment.save', 'moment.load', 'cheat.safe', 'boss.retryDeath', 'config.compare'];
  var PAL_HELP = [
    { label: '> commands only', group: 'prefix', fill: '>' },
    { label: '@ controls in the open tab', group: 'prefix', fill: '@' },
    { label: '# places, rooms and levels', group: 'prefix', fill: '#' },
    { label: 'typos and US/UK spelling work too', group: 'tip', fill: '' }
  ];
  function buildPal() {
    palIn = h('input', { type: 'text', role: 'combobox', 'aria-label': 'search everything', 'aria-expanded': 'false', 'aria-controls': 'stFound', 'aria-autocomplete': 'list', placeholder: 'search (> commands, @ tab, # places)', autocomplete: 'off', spellcheck: 'false', onfocus: openPal, onclick: openPal, oninput: search });
    palList = h('div', { id: 'stFound', role: 'listbox', 'aria-label': 'results', hidden: 'hidden' });
    palHint = h('div', { 'class': 'st-hint', hidden: 'hidden', text: '> commands   @ this tab   # places   ? help   Ctrl N/P move   Esc close' });
    palScrim = h('div', { id: 'studioPalScrim', hidden: 'hidden', onclick: closePal });
    pal = h('div', { id: 'studioPal' }, [h('div', { 'class': 'st-find' }, [palIn, h('kbd', { text: 'Ctrl K' })]), palList, palHint]);
    palList.addEventListener('mousedown', function (e) { e.preventDefault(); });   /* the box keeps the keyboard */
    pal.addEventListener('focusout', function (e) { if (palOn && !pal.contains(e.relatedTarget)) closePal(); });
    quiet(pal);
  }
  function openPal() {
    if (!ready || palOn) return;
    palOn = true;
    if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys();
    if (!open) { document.body.appendChild(palScrim); palScrim.hidden = false; document.body.appendChild(pal); pal.className = 'st-float'; freeze(true); }
    index = buildIndex();
    palIn.value = ''; palIn.setAttribute('aria-expanded', 'true'); palList.hidden = false; palHint.hidden = false;
    search();
    palIn.focus();
  }
  function closePal() {
    if (!palOn) return;
    palOn = false; palList.hidden = true; palHint.hidden = true; palIn.setAttribute('aria-expanded', 'false'); palIn.value = '';
    palIn.blur();
    if (palScrim) palScrim.hidden = true;
    if (pal.classList.contains('st-float')) { pal.className = ''; panel.insertBefore(pal, tabBar); freeze(false); }
  }
  var SPELL: any = { color: 'colour', colors: 'colours', gray: 'grey', behavior: 'behaviour', center: 'centre', defense: 'defence', armor: 'armour', favor: 'favour', honor: 'honour', neighbor: 'neighbour', favorite: 'favourite' };
  function normWords(s) { return s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(function (w) { return SPELL[w] || w; }); }
  function prep(e) {
    e.lws = normWords(e.label);
    e.lw = e.lws.join(' ');
    e.ows = normWords((e.group || '') + ' ' + (e.words || ''));
    e.all = e.lw + ' ' + e.ows.join(' ');
    return e;
  }
  /* what a tab's controls are called, and where each is */
  function controls(el) {
    var out: any[] = [], group = '', n: any = {};
    Array.prototype.forEach.call(el.querySelectorAll('h3,summary,b,.st-row,button,input,select,textarea'), function (node) {
      var tag = node.tagName, label, target = node;
      if (node.closest('[data-noindex],.st-reset,.st-pinbtn')) return;
      if (/^(H3|SUMMARY|B)$/.test(tag)) { group = node.textContent.replace(/\s*\(\d+\)$/, ''); return; }
      if (node.classList.contains('st-row')) { label = node.firstChild.textContent; target = node.querySelector('input,select,textarea,button'); }
      else {
        if (node.closest('.st-row')) return;
        label = node.getAttribute('aria-label') || (tag === 'BUTTON' ? node.textContent : node.getAttribute('placeholder'));
        var item = node.closest('.st-item');
        if (label && item && item.firstElementChild.tagName === 'SPAN') label = item.firstElementChild.textContent.replace(/^\d+\. /, '') + ': ' + label;
      }
      if (!label || !target) return;
      var sig = group + '|' + label;
      n[sig] = (n[sig] || 0) + 1;
      out.push({ label: label, group: group, target: target, sig: sig + '|' + n[sig] });
    });
    return out;
  }
  function buildIndex() {
    var list: any[] = [], named: any = {};
    allCommands().forEach(function (c) {
      named[c.label.toLowerCase()] = 1;
      var kind = c.id.split(/[.:]/)[0];
      list.push(prep({ id: c.id, label: c.label, group: c.group || GROUPS[kind] || kind, words: c.words, cmd: c }));
    });
    tabs.forEach(function (t) { list.push(prep({ id: 'tab:' + t.id, label: 'open ' + t.label + ' tab', group: 'tabs', run: function () { show(true); go(t.id); } })); });
    S.indexing = true;
    tabs.forEach(function (t) {
      if (t.noIndex) return;
      var el = h('div');
      guard(t.id, function () { t.draw(el); });
      controls(el).forEach(function (c) {
        if (named[c.label.toLowerCase()]) return;
        list.push(prep({ id: 'ctl:' + t.id + ':' + c.sig, label: c.label, group: t.label + (c.group ? ', ' + c.group : ''), run: function () { jump(t.id, c.sig); } }));
      });
      /* a fold filled for the search must not count as one the user opened */
      Array.prototype.forEach.call(el.querySelectorAll('details'), function (d) { d.ontoggle = null; });
    });
    S.indexing = false;
    draw();   /* a tab keeps hold of the last thing it drew */
    return list;
  }
  function jump(tab, sig) {
    show(true);
    if (cur.id !== tab) go(tab);
    function find() { var c = controls(body).filter(function (c) { return c.sig === sig; })[0]; return c && c.target; }
    var t = find();
    if (!t) { S.indexing = true; draw(); S.indexing = false; t = find(); }   /* it sits in a fold nobody opened yet */
    if (!t) { say('that is not on screen right now', true); return; }
    for (var d = t.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    var box = t.closest('.st-row') || t;
    t.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'center' });
    box.classList.add('st-flash');
    setTimeout(function () { box.classList.remove('st-flash'); }, 1200);
  }
  /* one swapped, missing, extra or wrong letter */
  function oneEdit(q, w) {
    var m = q.length, n = w.length, i = 0, j = 0, bad = 0;
    if (m < 4 || Math.abs(m - n) > 1) return false;
    while (i < m && j < n) {
      if (q[i] === w[j]) { i++; j++; continue; }
      if (++bad > 1) return false;
      if (m === n && i + 1 < m && q[i] === w[i + 1] && q[i + 1] === w[i]) { i += 2; j += 2; }
      else if (m === n) { i++; j++; }
      else if (m > n) i++;
      else j++;
    }
    return bad + (m - i) + (n - j) <= 1;
  }
  /* every typed word must hit: start of a word, inside one, one typo/swap, or letters in order within one word */
  function hit(e, q, swaps) {
    function starts(w) { return w.indexOf(q) === 0; }
    if (e.lws.some(starts)) return 0;
    if (e.ows.some(starts)) return 1;
    if (e.all.indexOf(q) >= 0) return 2;
    if (q.length >= 4) {
      var near = function (w) { return oneEdit(q, w) || swaps.some(function (s) { return w.indexOf(s) === 0; }); };
      if (e.lws.some(near)) return 3;
      if (e.ows.some(near)) return 4;
    }
    if (q.length < 3) return -1;
    function inOrder(w) { if (w[0] !== q[0]) return false; for (var i = 1, j = 1; i < w.length && j < q.length; i++) if (w[i] === q[j]) j++; return j === q.length; }
    return e.lws.some(inOrder) ? 5 : e.ows.some(inOrder) ? 6 : -1;
  }
  /* frecency: frequent + recent choices float up within the same match tier */
  function freqBonus(id) {
    var f = (prefs.freq || {})[id];
    if (!f) return 0;
    var hours = Math.max(0, (Date.now() - (f.t || 0)) / 3600000);
    return Math.min(40, (f.n || 1) * 4) + Math.max(0, 35 - hours * 5);
  }
  function parseQuery(raw) {
    var t = String(raw || '').replace(/^\s+/, '');
    if (t.charAt(0) === '?') return { mode: '?', q: t.slice(1) };
    if (t.charAt(0) === '>' || t.charAt(0) === '@' || t.charAt(0) === '#') return { mode: t.charAt(0), q: t.slice(1) };
    return { mode: '', q: t };
  }
  function markSpan(text, qs) {
    var sp = h('span');
    if (!qs.length) { sp.textContent = text; return sp; }
    var low = text.toLowerCase(), marks = new Array(text.length);
    qs.forEach(function (q) {
      var idx = low.indexOf(q);
      if (idx >= 0) { for (var k = idx; k < idx + q.length; k++) marks[k] = 1; return; }
      if (q.length < 3) return;
      for (var w = 0; w < low.length; w++) {
        if ((w === 0 || !/[a-z0-9]/.test(low[w - 1])) && low[w] === q[0]) {
          var hits: number[] = [], j = 0;
          for (var c = w; c < low.length && j < q.length && /[a-z0-9 ]/.test(low[c]); c++) if (low[c] === q[j]) { hits.push(c); j++; }
          if (j === q.length) { hits.forEach(function (p) { marks[p] = 1; }); break; }
        }
      }
    });
    var buf = '', on = false;
    for (var i = 0; i < text.length; i++) {
      var m = !!marks[i];
      if (m !== on) { if (buf) sp.appendChild(on ? h('mark', { text: buf }) : document.createTextNode(buf)); buf = ''; on = m; }
      buf += text[i];
    }
    if (buf) sp.appendChild(on ? h('mark', { text: buf }) : document.createTextNode(buf));
    return sp;
  }
  function matches(text) {
    var pq = parseQuery(text), mode = pq.mode, qs = normWords(pq.q);
    if (mode === '?') return PAL_HELP.map(function (x, i) { return { id: 'help:' + i, label: x.label, group: x.group, fill: x.fill }; });
    var pool = index;
    if (mode === '>') pool = index.filter(function (e) { return !!e.cmd; });
    else if (mode === '@') pool = index.filter(function (e) { return cur && e.id.indexOf('ctl:' + cur.id + ':') === 0; });
    else if (mode === '#') pool = index.filter(function (e) { return e.id.indexOf('go:') === 0; });
    if (!qs.length) {
      if (mode) return pool.slice(0, 40).sort(function (a, b) { return freqBonus(b.id) - freqBonus(a.id); });
      var byKey: any = {}, inFight = S.boss && S.boss.fight && S.boss.fight();
      index.forEach(function (e) { byKey[e.id] = e; });
      var top = Object.keys(prefs.freq || {}).sort(function (a, b) { return freqBonus(b) - freqBonus(a); }).slice(0, 8);
      var seeds = (inFight ? FIGHT_USEFUL : USEFUL);
      return top.concat(prefs.recent, seeds, tabs.map(function (t) { return 'tab:' + t.id; }))
        .filter(function (id, i, a) { return byKey[id] && a.indexOf(id) === i; })
        .map(function (id) { return byKey[id]; });
    }
    var swaps = qs.map(function (q) {
      var out: string[] = [];
      if (q.length >= 4) for (var i = 0; i < q.length - 1; i++) out.push(q.slice(0, i) + q[i + 1] + q[i] + q.slice(i + 2));
      return out;
    });
    var out: any[] = [];
    pool.forEach(function (e) {
      var score = 0;
      for (var i = 0; i < qs.length; i++) { var s = hit(e, qs[i], swaps[i]); if (s < 0) return; score += s * 100; }
      if (e.cmd || e.id.indexOf('tab:') === 0) score -= 20;
      score -= freqBonus(e.id);
      out.push([score + Math.min(e.lw.length, 60) / 100, out.length, e]);
    });
    return out.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (m) { return m[2]; });
  }
  function search() {
    var pq = parseQuery(palIn.value), qs = pq.mode === '?' ? [] : normWords(pq.q);
    var all = matches(palIn.value), frag = document.createDocumentFragment();
    found = all.slice(0, 40); at = 0;
    palList.textContent = '';
    found.forEach(function (e, i) {
      var on = e.cmd ? isOn(e.cmd) : null;
      var label = e.label + (on == null ? '' : on ? ': on' : ': off');
      frag.appendChild(h('div', { 'class': 'st-opt', role: 'option', id: 'stOpt' + i, onclick: function () { choose(i); }, onpointermove: function () { pointAt(i); } }, [
        markSpan(label, qs), h('small', { text: e.group }),
        e.cmd ? pin({ id: 'c:' + e.id, t: 'cmd', label: e.cmd.label, cmd: e.id }) : null]));
    });
    if (!found.length) frag.appendChild(h('p', { text: 'nothing by that name' }));
    else if (all.length > found.length) frag.appendChild(h('p', { text: (all.length - found.length) + ' more: type more of the name' }));
    palList.appendChild(frag);
    palList.scrollTop = 0;
    pointAt(0);
  }
  function pointAt(i) {
    var rows = palList.querySelectorAll('.st-opt');
    if (rows[at]) rows[at].setAttribute('aria-selected', 'false');
    at = i;
    if (!rows[i]) { palIn.removeAttribute('aria-activedescendant'); return; }
    rows[i].setAttribute('aria-selected', 'true'); palIn.setAttribute('aria-activedescendant', 'stOpt' + i);
  }
  function choose(i) {
    var e = found[i];
    if (!e) return;
    if (e.fill !== undefined) { palIn.value = e.fill; search(); palIn.focus(); return; }
    var f = prefs.freq[e.id] || { n: 0, t: 0 };
    prefs.freq[e.id] = { n: f.n + 1, t: Date.now() };
    prefs.recent = [e.id].concat(prefs.recent.filter(function (id) { return id !== e.id; })).slice(0, 12); savePrefs();
    if (e.cmd && e.cmd.keep) { exec(e.cmd); var keep = at; search(); pointAt(keep); return; }
    closePal();
    if (e.cmd) exec(e.cmd); else e.run();
  }
  function palKey(e) {
    var d = e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n') ? 1
      : e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p') ? -1 : 0;
    if (d && found.length) { e.preventDefault(); pointAt((at + d + found.length) % found.length); palList.querySelectorAll('.st-opt')[at].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && e.target === palIn) { e.preventDefault(); choose(at); }
    else if (e.key === 'Escape') { e.preventDefault(); closePal(); }
  }

  /* ── pins and readouts: a small box over the game ─────────────── */
  var hud: any = null, syncs: any[] = [];
  function pinned(id) { return prefs.pins.some(function (p) { return p.id === id; }); }
  function pin(spec) {
    var el = h('button', { type: 'button', 'class': 'st-pinbtn', 'data-pin-id': spec.id, text: 'pin', title: 'keep on screen', 'aria-label': 'pin ' + spec.label, 'aria-pressed': String(pinned(spec.id)), onclick: function (e) {
      e.preventDefault(); e.stopPropagation();
      if (pinned(spec.id)) prefs.pins = prefs.pins.filter(function (p) { return p.id !== spec.id; });
      else { prefs.pins.push(spec); prefs.hudHidden = false; }
      savePrefs(); renderHud();
      Array.prototype.forEach.call(document.querySelectorAll('.st-pinbtn'), function (b) { b.setAttribute('aria-pressed', String(pinned(b.getAttribute('data-pin-id')))); });
    } });
    return el;
  }
  function pinBtn(id) { var c = findCmd(id); return pin({ id: 'c:' + id, t: 'cmd', label: c ? c.label : id, cmd: id }); }
  function shownWatches() { return Object.keys(prefs.watch).filter(function (id) { return prefs.watch[id] && watches[id]; }); }
  function hudRow(p) {
    if (p.t === 'cmd') {
      var c = findCmd(p.cmd), b = button(c ? c.label : p.label, function () { runCmd(p.cmd); }, c ? isOn(c) : null);
      if (c && c.on) syncs.push(function () { b.setAttribute('aria-pressed', String(isOn(c))); });
      return h('div', { 'class': 'st-cmd' }, [b, pin(p)]);
    }
    var s = sections[p.section];
    if (!s || !s.get) return h('div', { 'class': 'st-cmd' }, [h('span', { text: p.label + ': not available' }), pin(p)]);
    var cv = conv[p.conv] || { out: function (v) { return v; }, to: function (v) { return v; } };
    function get() { return guard(p.id, function () { return cv.out(s.get(p.key)); }); }
    var bound = { get: get, set: function (v) { guard(p.id, function () { commit(p.section, [{ key: p.key, from: s.get(p.key), to: cv.to(v) }]); }); } };
    var a = p.args || [];
    var el = p.t === 'slider' ? slider(p.label, bound, a[0], a[1], a[2]) : p.t === 'select' ? select(p.label, bound, a[0]) : p.t === 'color' ? color(p.label, bound) : p.t === 'check' ? check(p.label, bound) : text(p.label, bound, a[0]);
    el.appendChild(pin(p));
    syncs.push(function () {
      if (el.contains(document.activeElement)) return;
      var v = get();
      Array.prototype.forEach.call(el.querySelectorAll('input,select,textarea'), function (i) {
        if (i.type === 'checkbox') i.checked = !!v;
        else if (i.type === 'color') { if (/^#[0-9a-f]{6}$/i.test(v)) i.value = v; }
        else i.value = v == null ? '' : v;
      });
    });
    return el;
  }
  function renderHud() {
    if (!ready) return;
    var had = hud && hud.contains(document.activeElement);
    syncs = [];
    var ids = shownWatches();
    if (prefs.hudHidden || !prefs.pins.length && !ids.length) { if (hud) hud.remove(); hud = null; return; }
    if (!hud) {
      hud = h('div', { id: 'studioHud', role: 'group', 'aria-label': 'pinned' });
      quiet(hud);
      /* after a click the game has the keyboard again */
      hud.addEventListener('click', function (e) { var t: any = e.target; if (e.detail && (t.tagName === 'BUTTON' || t.type === 'checkbox')) t.blur(); });
      hud.addEventListener('pointerup', function (e: any) { var t = e.target; if (t.type === 'range') setTimeout(function () { t.blur(); }); });
      hud.addEventListener('change', function (e: any) { var t = e.target; if (t.tagName === 'SELECT') t.blur(); });
      hud.addEventListener('focusin', function () { if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys(); });
      document.body.appendChild(hud);
    }
    hud.classList.toggle('st-dim', !!prefs.hudDim);
    hud.textContent = '';
    var from: any = null;
    var bar = h('div', { 'class': 'st-bar', title: 'drag to move',
      onpointerdown: function (e) { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); var r = hud.getBoundingClientRect(); from = [e.clientX - r.left, e.clientY - r.top]; bar.setPointerCapture(e.pointerId); },
      onpointermove: function (e) { if (from) { prefs.hud = [e.clientX - from[0], e.clientY - from[1]]; placeHud(); } },
      onpointerup: function () { if (!from) return; from = null; var r = hud.getBoundingClientRect(); prefs.hud = [r.left, r.top]; savePrefs(); } },
      [h('span', { text: 'pinned' }), h('span', { 'class': 'st-bar-btns' }, [
        button(prefs.hudDim ? 'solid' : 'dim', function () { prefs.hudDim = !prefs.hudDim; savePrefs(); renderHud(); }, !!prefs.hudDim),
        button('hide', function () { prefs.hudHidden = true; savePrefs(); renderHud(); toast('hidden: search for "pinned box" to bring it back'); })
      ])]);
    hud.appendChild(bar);
    prefs.pins.forEach(function (p) { var el = guard(p.id, function () { return hudRow(p); }); if (el) hud.appendChild(el); });
    ids.forEach(function (id) {
      var w = watches[id], val = h('span'), spark = id === 'fps' ? h('canvas', { 'class': 'st-spark', width: 280, height: 26, 'aria-label': 'frame time graph' }) : null;
      var el = h('div', { 'class': 'st-watch' }, [h('span', { text: w.label }), val, spark]);
      function sync() {
        var v = guard(id, w.get, null); el.hidden = v == null; val.textContent = v == null ? '' : String(v);
        if (spark && !el.hidden) drawSpark(spark);
      }
      sync(); syncs.push(sync);
      hud.appendChild(el);
    });
    placeHud();
    if (had) { var f = hud.querySelector('.st-pinbtn'); if (f) f.focus(); }
  }
  /* kept on screen, and out from under the open panel */
  function placeHud() {
    if (!hud) return;
    var p = prefs.hud || [12, 12], onLeft = open && panel.classList.contains('st-left');
    var minX = onLeft ? width() : 0, maxX = document.documentElement.clientWidth - (open && !onLeft ? width() : 0) - hud.offsetWidth;
    hud.style.left = Math.max(minX, Math.min(p[0], Math.max(minX, maxX))) + 'px';
    hud.style.top = Math.max(0, Math.min(p[1], innerHeight - Math.min(hud.offsetHeight, innerHeight))) + 'px';
  }
  function syncHud() { if (hud) syncs.forEach(function (f) { guard('pinned box', f); }); }

  /* ── time: slow motion and single frames ──────────────────────── */
  var t0 = 0, v0 = 0, rate = 1, lastRate = 1, clocked = false;
  function virtual(t) { return v0 + Math.max(0, t - t0) * rate; }
  function setClock(r, skip?) {
    var t = realNow();
    if (!clocked) { clocked = true; t0 = v0 = t; rate = 1; performance.now = function () { return virtual(realNow()); }; window.requestAnimationFrame = function (f) { return realRaf(function (ts) { f(virtual(ts)); }); }; }
    v0 = virtual(t) + (skip || 0); t0 = t; rate = r;
  }
  var SPEEDS = { 0: 'stopped', 0.1: 'tenth speed', 0.25: 'quarter speed', 0.5: 'half speed', 1: 'full speed' };
  function speedName() { return SPEEDS[rate as 1] || rate + ' x speed'; }
  var clock = {
    get rate() { return rate; },
    set: function (r) { setClock(r); },
    step: function () { setClock(0, 1000 / 60); },
    toggle: function () { if (rate) { lastRate = rate; setClock(0); } else setClock(lastRate || 1); }
  };

  /* ── readouts ─────────────────────────────────────────────────── */
  var stamps: number[] = [], frameMs: number[] = [], lastStamp = 0, asked = 0, counting = false;
  function frames() {
    var t = realNow();
    if (lastStamp && t > lastStamp) { frameMs.push(t - lastStamp); if (frameMs.length > 60) frameMs.shift(); }
    lastStamp = t; stamps.push(t);
    while (stamps[0] < t - 1000) stamps.shift();
    if (t - asked < 1000) realRaf(frames); else { counting = false; stamps = []; lastStamp = 0; }
  }
  function drawSpark(cv) {
    var ctx = cv.getContext('2d'), w = cv.width, ht = cv.height, n = frameMs.length, maxMs = 40;
    if (!ctx) return;
    ctx.clearRect(0, 0, w, ht);
    var refY = ht - (16.67 / maxMs) * ht;
    ctx.fillStyle = '#2A2240'; ctx.fillRect(0, Math.round(refY), w, 1);
    for (var i = 0; i < n; i++) {
      var ms = frameMs[i], bh = Math.max(1, Math.min(ht, (ms / maxMs) * ht)), x = Math.round((w / 60) * (60 - n + i));
      ctx.fillStyle = ms > 24 ? '#FF6A6A' : '#B892FF';
      ctx.fillRect(x, ht - bh, Math.max(2, Math.floor(w / 60) - 1), bh);
    }
  }
  function fps() {
    asked = realNow();
    if (!counting) { counting = true; realRaf(frames); }
    if (stamps.length < 3) return 'counting';
    for (var i = 1, gap = 0; i < stamps.length; i++) gap = Math.max(gap, stamps[i] - stamps[i - 1]);
    var span = stamps[stamps.length - 1] - stamps[0];
    return span > 0 ? Math.round((stamps.length - 1) * 1000 / span) + ', lowest ' + (gap > 0 ? Math.round(1000 / gap) : 0) : 'counting';
  }
  function drawn(n) { return !n ? 0 : (n.children || []).reduce(function (s, c) { return s + drawn(c); }, 1); }
  function watch(w) { watches[w.id] = w; }
  watch({ id: 'fps', label: 'frames per second', get: fps });
  watch({ id: 'place', label: 'place', get: function () { return place(); } });
  watch({ id: 'tile', label: 'you stand on tile', get: function () {
    var k = scene(), p = k === 'plat' ? NEU.plat.state : k === 'engine' ? NEU.engine.api.playerAt() : null;
    return p ? Math.floor(p.x / 16) + ', ' + Math.floor((p.y - 1) / 16) : null;
  } });
  watch({ id: 'objects', label: 'drawn objects', get: function () { var G = NEU.gfx; return G && G.mounted ? drawn(G.root(G.mounted)) : null; } });
  watch({ id: 'speed', label: 'game speed', get: speedName });
  function watchOn(id, on) { prefs.watch[id] = on; if (on) prefs.hudHidden = false; savePrefs(); renderHud(); }
  providers.readouts = function () {
    return Object.keys(watches).map(function (id) {
      return { id: 'show:' + id, label: 'show ' + (id === 'fps' ? 'fps' : watches[id].label), words: 'readout watch overlay ' + watches[id].label, keep: true,
        on: function () { return !!prefs.watch[id]; }, run: function () { watchOn(id, !prefs.watch[id]); } };
    });
  };

  command({ id: 'menu.search', label: 'search everything', words: 'find command palette', run: openPal });
  command({ id: 'menu.open', label: 'open or close the menu', run: function () { show(!open); } });
  command({ id: 'undo', label: 'undo', words: 'back revert', group: 'config', run: undo });
  command({ id: 'redo', label: 'redo', words: 'again', group: 'config', run: redo });
  command({ id: 'config.compare', label: 'show as shipped', words: 'compare original mine before after', on: function () { return comparing; }, run: function () { compare(!comparing); } });
  command({ id: 'clock.toggle', label: 'stop time', words: 'pause freeze resume', on: function () { return rate === 0; }, run: function () { clock.toggle(); toast(speedName()); } });
  command({ id: 'clock.step', label: 'one frame', words: 'step advance time', keep: true, run: function () { clock.step(); toast('one frame on, time stopped'); } });
  command({ id: 'clock.speed', label: 'game speed: tenth, quarter, half, full', words: 'slow motion time', keep: true, run: function () { clock.set(rate === 0.1 ? 0.25 : rate === 0.25 ? 0.5 : rate === 0.5 ? 1 : 0.1); toast(speedName()); } });
  command({ id: 'hud.show', label: 'show the pinned box', words: 'bring back overlay readouts hide', group: 'menu', on: function () { return !!hud; }, run: function () {
    prefs.hudHidden = !!hud; savePrefs(); renderHud();
    if (!hud && !prefs.hudHidden) toast('nothing is pinned yet');
  } });

  var S: any = NEU.studio = {
    /* tab({ id, label, live? (a fight goes on behind the menu and hears the keys), sections? (whose changes it holds), noIndex?, draw(el), enter?(), leave?(), key?(event), keyup?(event), cancel?() → true when it used Escape }) */
    tab: function (t) { tabs.push(t); },
    /* section(name, { apply(map), name?(key) → words for the change list, get?(key) → live value, needed to pin it }) */
    section: function (name, s) { sections[name] = s; },
    command: command, provide: function (name, fn) { providers[name] = fn; }, commands: allCommands, find: findCmd, watch: watch, run: runCmd, pinBtn: pinBtn,
    conv: conv, clock: clock, prefs: prefs, savePrefs: savePrefs,
    commit: commit, bind: bind, original: original, undo: undo, redo: redo, reapply: reapply, refresh: draw,
    h: h, button: button, row: row, slider: slider, color: color, select: select, text: text, check: check, title: title, note: note,
    scene: scene, world: world, canvas: visibleCanvas, say: say, toast: toast, save: save, flush: flush, show: show, go: go,
    indexing: false,
    get open() { return open; }, get width() { return width(); }, get tabName() { return cur && cur.id; },
    get config() { return comparing ? Object.assign({}, cfg, { changes: {} }) : cfg; }
  };

  /* ── go: every place in the game ──────────────────────────────── */
  var find = '';
  function places() {
    return [['scenes', ['cards', 'cart', 'mage', 'finale', 'photo', 'quiz', 'rhythm', 'elevator']], ['fights', ['scal', 'polt', 'exo', 'draedon', 'bullet', 'dark']],
      ['levels', Object.keys((NEU.plat && NEU.plat.levels) || {})], ['rooms', ((NEU.engine && NEU.engine.rooms) || []).slice().sort()]];
  }
  /* the menu steps aside while the game moves you, and comes back if it was open */
  function visit(group, id) {
    var was = open;
    show(false);
    if (group === 'fights') { NEU.dev.run('reset ' + id); setTimeout(function () { NEU.dev.hide(); }, 300); }
    else { NEU.dev.run('tp ' + id); setTimeout(function () { NEU.dev.hide(); if (was) show(true); }, 900); }
  }
  providers.places = function () {
    return places().reduce(function (out, g) {
      var kind = g[0].replace(/s$/, '');
      return out.concat(g[1].map(function (id) { return { id: 'go:' + id, label: 'go to ' + id, words: kind + ' place teleport', group: kind, run: function () { visit(g[0], id); } }; }));
    }, []);
  };
  function tier(id) { NEU.diff.set(id); S.say('difficulty: ' + NEU.diff.name() + '. a running fight takes it from the next try'); S.refresh(); }
  providers.difficulty = function () {
    return NEU.diff.list().map(function (id, i) { return { id: 'diff:' + id, label: 'difficulty: ' + NEU.diff.name(i), words: 'difficulty tier hard easy ' + id, group: 'difficulty', run: function () { tier(id); } }; });
  };
  S.tab({ id: 'go', label: 'go', noIndex: true, draw: function (el) {
    el.appendChild(title('difficulty'));
    el.appendChild(h('div', { 'class': 'st-list' }, NEU.diff.list().map(function (id, i) { return button(NEU.diff.name(i), function () { tier(id); }, i === NEU.diff.index()); })));
    var list = h('div'), box = h('input', { type: 'search', value: find, placeholder: 'room, level or scene', 'aria-label': 'find a place', oninput: function () { find = box.value; fill(); } });
    function fill() {
      list.textContent = '';
      places().forEach(function (g) {
        var ids = g[1].filter(function (id) { return id.toLowerCase().indexOf(find.toLowerCase()) >= 0; });
        if (!ids.length) return;
        list.appendChild(title(g[0] + ' (' + ids.length + ')'));
        list.appendChild(h('div', { 'class': 'st-list' }, ids.map(function (id) { return button(id, function () { visit(g[0], id); }); })));
      });
    }
    el.appendChild(note('you are in: ' + scene() + (NEU.engine && NEU.engine.room ? ', ' + NEU.engine.room : '')));
    el.appendChild(box); el.appendChild(list); fill();
  } });

  /* ── notes: point at anything the other tabs cannot change ─────── */
  var veil, pinning = false;
  function place() {
    var k = scene(), w = world(0, 0);
    return k + (w ? '/' + w.room : '');
  }
  function drawPins() {
    if (!veil) return;
    veil.textContent = '';
    cfg.pins.forEach(function (p) { if (p.at === place()) veil.appendChild(h('span', { 'class': 'st-pin', text: String(p.id), style: 'left:' + p.x * innerWidth + 'px;top:' + p.y * innerHeight + 'px' })); });
  }
  function shot(id) {
    var G = NEU.gfx, cv = null as any, out;
    try { cv = G && G.mounted ? G.snapshot(true) : null; } catch (e) {}
    if (!cv) return;
    out = document.createElement('canvas'); out.width = 960; out.height = Math.round(960 * cv.height / cv.width);
    out.getContext('2d').drawImage(cv, 0, 0, out.width, out.height);
    out.toBlob(function (b) { if (b) post('pin-' + id + '.png', b, 'image/png').catch(function () {}); });
  }
  S.tab({ id: 'notes', label: 'notes',
    enter: function () {
      if (!veil) { veil = h('div', { id: 'studioVeil', onclick: function (e) {
        if (!pinning) return;
        var w = world(e.clientX, e.clientY), id = cfg.pins.reduce(function (m, p) { return Math.max(m, p.id); }, 0) + 1;
        cfg.pins.push({ id: id, at: place(), x: +(e.clientX / innerWidth).toFixed(4), y: +(e.clientY / innerHeight).toFixed(4), tile: w ? [w.tx, w.ty] : null, text: '' });
        pinning = false; shot(id); save(); draw(); drawPins();
        var t = body.querySelector('textarea[data-pin="' + id + '"]'); if (t) t.focus();
      } }); document.body.appendChild(veil); }
      veil.hidden = false; drawPins();
    },
    leave: function () { pinning = false; if (veil) veil.hidden = true; },
    cancel: function () { if (!pinning) return false; pinning = false; draw(); return true; },
    draw: function (el) {
      el.appendChild(title('point at something'));
      el.appendChild(note('For anything the other tabs cannot change. Click the spot, say what should be different. A picture is saved with it.'));
      el.appendChild(button(pinning ? 'now click the spot' : 'add a pin', function () { pinning = !pinning; draw(); }, pinning));
      cfg.pins.slice().reverse().forEach(function (p) {
        var t = h('textarea', { rows: 3, value: p.text, 'data-pin': p.id, 'aria-label': 'pin ' + p.id, placeholder: 'what should change here', oninput: function () { p.text = t.value; save(); } });
        el.appendChild(h('div', { 'class': 'st-item' }, [h('span', { text: p.id + '. ' + p.at + (p.tile ? ' at ' + p.tile.join(', ') : '') }), button('remove', function () { cfg.pins.splice(cfg.pins.indexOf(p), 1); save(); draw(); drawPins(); })]));
        el.appendChild(t);
      });
      el.appendChild(title('about the whole game'));
      var all = h('textarea', { rows: 6, value: cfg.notes, 'aria-label': 'general notes', oninput: function () { cfg.notes = all.value; save(); } });
      el.appendChild(all);
    } });

  /* ── remakes: play, then keep or drop ─────────────────────────── */
  var REMAKES = { cart: 'The mine ride', shaft: 'The exo shaft', exo: 'The Exo Mechs', fair: 'The village games', dunes: 'The walk to the village', storm: 'The storm and the machines',
    backstage: 'The prize rooms', roofs: 'The city side rooms', brambles: 'The forest side rooms', dungeon: 'Two dungeon rooms' };
  S.tab({ id: 'remakes', label: 'remakes', draw: function (el) {
    el.appendChild(h('p', {}, ['Play one, then say whether it replaces the current part. ', h('a', { href: '/remakes', text: 'Compare them side by side' }), '.']));
    Object.keys(REMAKES).forEach(function (id) {
      var r = cfg.remakes[id] || { pick: '', note: '' };
      function set(k, v) { r[k] = v; cfg.remakes[id] = r; if (!r.pick && !r.note) delete cfg.remakes[id]; save(); }
      el.appendChild(title(REMAKES[id]));
      el.appendChild(h('div', { 'class': 'st-list' }, [button('play', function () { flush().then(function () { location.href = '/?remake=' + id; }); })].concat(
        ['keep', 'change', 'drop'].map(function (p) { return button(p, function () { set('pick', r.pick === p ? '' : p); draw(); }, r.pick === p); }))));
      var t = h('input', { value: r.note, placeholder: 'what to change', 'aria-label': 'note on ' + REMAKES[id], oninput: function () { set('note', t.value); } });
      el.appendChild(t);
    });
  } });

  /* ── config: what you changed, and handing it over ────────────── */
  function words(v) { var s = v === null ? 'none' : typeof v === 'string' ? v : JSON.stringify(v); return s.length > 60 ? s.slice(0, 57) + '...' : s; }
  /* swap all changes for a saved set, after putting the present ones aside */
  function loadPreset(name) {
    if (locked()) return;
    var next = copy(cfg.presets[name]), old = cfg.changes;
    if (count()) cfg.presets['before loading ' + name] = copy(old);
    cfg.changes = copy(next); done.length = 0; undone.length = 0;
    Object.keys(Object.assign({}, old, next)).forEach(function (sec) {
      var map = {}, k;
      for (k in old[sec] || {}) map[k] = old[sec][k].from;
      for (k in next[sec] || {}) map[k] = next[sec][k].to;
      applyTo(sec, map);
    });
    save(); say(total()); draw();
  }
  function copyText(t, okMsg) {
    var ta = h('textarea', { value: t });   /* a LAN page is not a secure context: no navigator.clipboard there */
    body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); say(ok ? okMsg : 'this browser blocked copying', !ok);
  }
  function diffText() {
    var lines: string[] = [];
    Object.keys(cfg.changes).forEach(function (sec) {
      var c = cfg.changes[sec];
      Object.keys(c).forEach(function (k) {
        var nm = sections[sec] && sections[sec].name ? guard(sec, function () { return sections[sec].name(k); }, k) : k;
        lines.push(sec + ' / ' + nm + ': ' + words(c[k].from) + ' -> ' + words(c[k].to));
      });
    });
    return lines.length ? lines.join('\n') : 'no changes yet';
  }
  function presets(el) {
    var name = h('input', { type: 'text', placeholder: 'name', 'aria-label': 'preset name' });
    el.appendChild(title('presets'));
    el.appendChild(h('div', { 'class': 'st-num' }, [name, button('save as preset', function () {
      var n = name.value.trim();
      if (!n) { say('give it a name first', true); name.focus(); return; }
      cfg.presets[n] = copy(cfg.changes); save(); draw();
    })]));
    el.appendChild(h('div', { 'data-noindex': '' }, Object.keys(cfg.presets).map(function (n) {
      var size = Object.keys(cfg.presets[n]).reduce(function (s, sec) { return s + Object.keys(cfg.presets[n][sec]).length; }, 0);
      var box = h('input', { value: n, 'aria-label': 'rename preset ' + n, style: 'flex:1;min-width:0', onchange: function () {
        var next = box.value.trim();
        if (!next || next === n) { box.value = n; return; }
        if (cfg.presets[next]) { say('a preset by that name already exists', true); box.value = n; return; }
        cfg.presets[next] = cfg.presets[n]; delete cfg.presets[n]; save(); draw();
      } });
      return h('div', { 'class': 'st-item', style: 'gap:4px' }, [box,
        h('small', { style: 'color:#8A8598;white-space:nowrap', text: '(' + size + ')' }),
        button('load', function () { loadPreset(n); }),
        button('update', function () { cfg.presets[n] = copy(cfg.changes); save(); say('updated preset: ' + n); draw(); }),
        button('delete', function () { delete cfg.presets[n]; save(); draw(); })]);
    })));
  }
  function pieSettings(el) {
    el.appendChild(title('pie menu'));
    el.appendChild(note('Saved in this browser only. Tap F2 for this menu, hold F2 for the pie menu.'));
    el.appendChild(slider('hold delay, ms', { get: function () { return prefs.pieHoldMs || 180; }, set: function (v) { prefs.pieHoldMs = Math.round(v); savePrefs(); } }, 100, 450, 10));
    el.appendChild(select('menu size', { get: function () { return prefs.pieSize || 'normal'; }, set: function (v) { prefs.pieSize = v || 'normal'; savePrefs(); } }, ['small', 'normal', 'large']));
    el.appendChild(slider('dead centre, px', { get: function () { return prefs.pieDeadR || 40; }, set: function (v) { prefs.pieDeadR = Math.round(v); savePrefs(); } }, 24, 64, 2));
    el.appendChild(check('ink trail', { get: function () { return prefs.pieTrail !== false; }, set: function (v) { prefs.pieTrail = !!v; savePrefs(); } }));
  }
  function readouts(el) {
    el.appendChild(title('readouts'));
    el.appendChild(note('Shown in the small box over the game, also with the menu closed.'));
    Object.keys(watches).forEach(function (id) {
      el.appendChild(check(watches[id].label, { get: function () { return !!prefs.watch[id]; }, set: function (v) { watchOn(id, v); } }));
    });
  }
  S.tab({ id: 'config', label: 'config', draw: function (el) {
    var n = count(), file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'load a config file', onchange: function () {
      if (!file.files[0]) return;
      file.files[0].text().then(function (t) { var c = JSON.parse(t); if (!c || c.v !== 1) throw new Error('not a studio config'); c.saved = Date.now(); take(c); return flush(); })
        .then(function () { location.reload(); }, function (e) { say('could not load it: ' + e.message, true); });
    } });
    el.appendChild(title('hand it over'));
    el.appendChild(note('Saved by itself to plans/studio/config.json. When you are happy, tell Claude: implement my studio config.'));
    el.appendChild(h('div', { 'class': 'st-list' }, [
      button('copy', function () { copyText(JSON.stringify(cfg, null, 1), 'copied'); }),
      button('copy diff', function () { copyText(diffText(), 'copied diff'); }),
      button('download', function () { var a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 1)], { type: 'application/json' })), download: 'neu-studio.json' }); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); }),
      button('start over', function () {
        if (!confirm('Throw away all ' + n + ' changes, pins and picks? Presets stay. A copy is kept as plans/studio/before-reset.json.')) return;
        post('before-reset.json', JSON.stringify(cfg), 'application/json').then(function () { var keep = cfg.presets; cfg = blank(); cfg.presets = keep; return flush(); }).then(function () { location.reload(); }, function (e) { say('nothing was removed: ' + e.message, true); });
      })]));
    el.appendChild(row('load a file', file));
    presets(el);
    var list = h('div', { 'data-noindex': '' });
    el.appendChild(title(n + (n === 1 ? ' change' : ' changes')));
    el.appendChild(list);
    Object.keys(cfg.changes).forEach(function (sec) {
      var c = cfg.changes[sec], ks = Object.keys(c);
      list.appendChild(h('div', { 'class': 'st-item' }, [h('b', { text: sec + ' (' + ks.length + ')' }), button('undo all', function () { commit(sec, ks.map(function (k) { return { key: k, from: c[k].to, to: c[k].from }; })); draw(); })]));
      ks.slice(0, 200).forEach(function (k) {
        var nm = sections[sec] && sections[sec].name ? guard(sec, function () { return sections[sec].name(k); }, k) : k;
        list.appendChild(h('div', { 'class': 'st-item' }, [h('span', { text: nm + ': ' + words(c[k].from) + ' → ' + words(c[k].to) }), button('undo', function () { commit(sec, [{ key: k, from: c[k].to, to: c[k].from }]); draw(); })]));
      });
      if (ks.length > 200) list.appendChild(note((ks.length - 200) + ' more in the file'));
    });
    pieSettings(el);
    readouts(el);
  } });

  /* ── boot: tab files, the saved config, then the game ─────────── */
  function script(name) { return new Promise(function (ok) { var s = document.createElement('script'); s.src = '/js/studio/' + name + '.js'; s.onload = ok as any; s.onerror = function () { console.error('studio: js/studio/' + name + '.ts did not load'); (ok as any)(); }; document.head.appendChild(s); }); }
  function game() { return new Promise(function (ok) { (function wait() { if (NEU.gfx && NEU.engine && NEU.plat && document.body) (ok as any)(); else setTimeout(wait, 50); })(); }); }
  Promise.all([load(), game()].concat(FILES.map(script))).then(function () {
    /* the order people work in; tab files load in any order */
    var order = ['go', 'boss', 'hero', 'room', 'look', 'feel', 'ui', 'moments', 'notes', 'remakes', 'config'];
    tabs.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
    build(); ready = true; reapply(); renderHud(); setInterval(syncHud, 200);
    if (want !== null) show(true);
  });
})();
