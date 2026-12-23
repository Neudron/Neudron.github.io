/* studio.ts — the developer menu: F2, or /?studio (/?studio=room opens that tab).
   Dev server only: scripts/dev.mjs injects it, index.html and the build never name it.

   Every change is one record in cfg.changes[section][key] = { from, to }: plain JSON, null = "not there".
   A tab file registers a section (how its keys reach the running game) and a tab (the controls), then calls
   S.commit(). Undo, saving, the change list and re-applying on the next load all come from that one record. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var FILES = ['room', 'look', 'ui', 'boss', 'hero'], CONFIG = '/__studio/config.json', LOCAL = 'neu:studio';
  var query = new URLSearchParams(location.search), want = query.get('studio');
  var cfg: any = blank(), sections: any = {}, tabs: any[] = [], undone: any[] = [], done: any[] = [];
  var panel, body, status, tabBar, chip, sideBtn, left = false, cur: any = null, open = false, saveT: any = 0, ready = false;

  function blank() { return { v: 1, base: '', saved: 0, notes: '', changes: {}, pins: [], remakes: {} }; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function copy(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }

  /* ── the record ───────────────────────────────────────────────── */
  function put(section, key, to, from) {
    var sec = cfg.changes[section] || (cfg.changes[section] = {}), r = sec[key];
    if (r) r.to = to; else r = sec[key] = { from: from, to: to };
    if (same(r.from, r.to)) delete sec[key];
    if (!Object.keys(sec).length) delete cfg.changes[section];
  }
  function run(section, map) {
    var s = sections[section];
    if (!s) return;
    try { s.apply(map); } catch (e) { say('could not apply ' + section + ': ' + (e && e.message), true); if (window.console) console.error(e); }
    thaw();
  }
  function step(st, field) {
    var map = {};
    st.entries.forEach(function (e) { put(st.section, e.key, e[field], e.from); map[e.key] = e[field]; });
    run(st.section, map);
    save();
  }
  /* commit(section, [{ key, from, to }]): `from` is the live value before this change. One call is one undo step;
     dragging one slider (same key, under 600 ms apart) stays one step. */
  function commit(section, entries) {
    entries = entries.map(function (e) { return { key: e.key, from: copy(e.from), to: copy(e.to) }; })
      .filter(function (e) { return !same(e.from, e.to); });
    if (!entries.length) return;
    var last = done[done.length - 1], st: any = { section: section, entries: entries, at: Date.now() };
    if (last && entries.length === 1 && last.entries.length === 1 && last.section === section && last.entries[0].key === entries[0].key && st.at - last.at < 600) {
      last.entries[0].to = entries[0].to; last.at = st.at; st = last;
    } else done.push(st);
    undone.length = 0;
    step(st, 'to');
  }
  function undo() { var st = done.pop(); if (!st) return; undone.push(st); step(st, 'from'); draw(); }
  function redo() { var st = undone.pop(); if (!st) return; done.push(st); step(st, 'to'); draw(); }
  function reapply() {
    Object.keys(cfg.changes).forEach(function (sec) {
      var map = {}, c = cfg.changes[sec];
      Object.keys(c).forEach(function (k) { map[k] = c[k].to; });
      run(sec, map);
    });
  }
  function count() { return Object.keys(cfg.changes).reduce(function (n, s) { return n + Object.keys(cfg.changes[s]).length; }, 0); }
  function total() { var n = count() + cfg.pins.length + Object.keys(cfg.remakes).length; return n + (n === 1 ? ' thing' : ' things') + ' in your config'; }
  function original(section, key, live) { var c = cfg.changes[section]; return c && c[key] ? c[key].from : live; }

  /* ── saving ───────────────────────────────────────────────────── */
  function say(text, bad?) { if (status) { status.textContent = text; status.className = bad ? 'bad' : ''; } }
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
  /* bind(section, key, get) → { value, set }: a control's two ends */
  function bind(section, key, get) { return { get: get, set: function (v) { commit(section, [{ key: key, from: get(), to: v }]); } }; }
  function slider(label, b, min, max, step_, hint?) {
    var num, rng;
    function to(v, other) { v = Number(v); if (!isFinite(v)) return; other.value = v; b.set(v); }
    rng = h('input', { type: 'range', min: min, max: max, step: step_, value: b.get(), oninput: function () { to(rng.value, num); } });
    num = h('input', { type: 'number', step: step_, value: b.get(), 'aria-label': label, onchange: function () { to(num.value, rng); } });
    return row(label, h('span', { 'class': 'st-num' }, [rng, num]), hint);
  }
  function color(label, b, hint?) {
    var txt, sw;
    sw = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(b.get()) ? b.get() : '#000000', oninput: function () { txt.value = sw.value; b.set(sw.value); } });
    txt = h('input', { type: 'text', value: b.get(), 'aria-label': label, onchange: function () { b.set(txt.value.trim()); if (/^#[0-9a-f]{6}$/i.test(txt.value)) sw.value = txt.value; } });
    return row(label, h('span', { 'class': 'st-num' }, [sw, txt]), hint);
  }
  function select(label, b, options, hint?) {
    var el = h('select', { onchange: function () { b.set(el.value === '' ? null : el.value); } }, options.map(function (o) { return h('option', { value: o, text: o === '' ? '(none)' : o }); }));
    el.value = b.get() == null ? '' : b.get();
    return row(label, el, hint);
  }
  function text(label, b, long?, hint?) {
    var el = h(long ? 'textarea' : 'input', { value: b.get() == null ? '' : b.get(), rows: long ? 4 : null, onchange: function () { b.set(el.value); } });
    return row(label, el, hint);
  }
  function check(label, b, hint?) { var el = h('input', { type: 'checkbox', checked: !!b.get(), onchange: function () { b.set(el.checked); } }); return row(label, el, hint); }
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
    if (on && (cur && cur.live || scene() === 'engine' || scene() === 'page')) return;
    if (!K.scenes.studio) K.register('studio', { tick: function () {}, running: function () { return held; } });
    held = on;
    if (on) K.push('studio');
    else { var i = K.stack.indexOf('studio'); if (i >= 0) K.stack.splice(i, 1); K.resetClock(); }
  }
  /* let a held scene draw two frames, so a change shows */
  function thaw() { if (!held) return; freeze(false); requestAnimationFrame(function () { requestAnimationFrame(function () { if (open) freeze(true); }); }); }

  /* ── the panel ────────────────────────────────────────────────── */
  var CSS = '#studio{position:fixed;right:0;top:0;bottom:0;width:400px;z-index:2147483646;background:#08080B;border-left:2px solid #EDE7DE;color:#EDE7DE;font:16px/1.35 "Pixelify Sans",monospace;display:flex;flex-direction:column;text-align:left}' +
    '#studio.st-left{right:auto;left:0;border-left:0;border-right:2px solid #EDE7DE}#studio[hidden],#studio button[hidden],#studioChip[hidden]{display:none}#studio *{box-sizing:border-box;font:inherit;letter-spacing:0}' +
    '#studio nav{display:flex;flex-wrap:wrap;gap:4px;padding:10px 12px;border-bottom:1px solid #2a2a35}' +
    '#studio button{background:#14141C;color:#EDE7DE;border:1px solid #5C5C70;padding:4px 10px;cursor:pointer;min-height:32px;border-radius:0}' +
    '#studio button{flex:none}#studio button:hover{border-color:#EDE7DE}#studio button[aria-pressed=true]{background:#EDE7DE;color:#08080B;border-color:#EDE7DE}#studio button:disabled{opacity:.4;cursor:default}' +
    '#studio :focus-visible,#studioChip:focus-visible{outline:2px solid #B892FF;outline-offset:1px}' +
    '#studio .st-body{flex:1;overflow:auto;padding:4px 12px 24px;scrollbar-color:#5C5C70 #08080B}' +
    '#studio h3{font-size:20px;margin:18px 0 6px;color:#B892FF;font-weight:400}#studio p{margin:6px 0;color:#A9A4B6}#studio a{color:#B892FF}' +
    '#studio .st-row{display:grid;grid-template-columns:120px 1fr;gap:4px 10px;align-items:center;margin:6px 0}#studio .st-row small{grid-column:2;color:#8A8598}' +
    '#studio :where(input,select,textarea){width:100%}' +
    '#studio .st-num{display:flex;gap:8px;align-items:center;min-width:0}#studio input[type=range]{flex:1;min-width:0;accent-color:#B892FF}#studio input[type=number]{width:84px;flex:none}#studio input[type=color]{width:44px;height:32px;padding:2px;flex:none}' +
    '#studio input:not([type=range]):not([type=checkbox]),#studio select,#studio textarea{background:#14141C;color:#EDE7DE;border:1px solid #5C5C70;padding:4px 6px;min-height:32px;border-radius:0}#studio input[type=checkbox]{width:20px;height:20px;accent-color:#B892FF;justify-self:start}#studio textarea{resize:vertical}' +
    '#studio input::file-selector-button{font:inherit;background:#22222E;color:#EDE7DE;border:1px solid #5C5C70;margin-right:8px}' +
    '#studio .st-list{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}#studio .st-item{display:flex;gap:8px;align-items:center;justify-content:space-between;border-bottom:1px solid #22222E;padding:6px 0;overflow-wrap:anywhere}' +
    '#studio footer{display:flex;gap:6px;align-items:center;padding:8px 12px;border-top:1px solid #2a2a35}#studio footer span{flex:1;color:#8A8598}#studio footer .bad{color:#FF6A6A}' +
    '#studioChip{position:fixed;right:8px;bottom:8px;z-index:99996;font:16px "Pixelify Sans",monospace;background:#08080B;color:#A9A4B6;border:1px solid #2a2a35;padding:4px 8px;cursor:pointer;opacity:.35}#studioChip:hover,#studioChip:focus-visible{opacity:1}' +
    '#studioVeil{position:fixed;inset:0 400px 0 0;z-index:99995;cursor:crosshair}#studioVeil[hidden]{display:none}.st-pin{position:absolute;background:#B892FF;color:#08080B;font:16px "Pixelify Sans",monospace;padding:0 6px;transform:translate(-50%,-50%);pointer-events:none}';

  function build() {
    document.head.appendChild(h('style', { text: CSS }));
    tabBar = h('nav', { 'aria-label': 'studio tabs' });
    body = h('div', { 'class': 'st-body' });
    status = h('span', { role: 'status' });
    panel = h('aside', { id: 'studio', 'aria-label': 'developer menu', hidden: 'hidden' }, [tabBar, body,
      h('footer', {}, [status, sideBtn = button('other side', function () { left = !left; side(); }), button('undo', undo), button('redo', redo), button('play', function () { show(false); })])]);
    chip = h('button', { id: 'studioChip', type: 'button', text: 'F2 studio', onclick: function () { show(true); } });
    document.body.appendChild(panel); document.body.appendChild(chip);
    /* the game listens on window too: while you type or edit, it hears nothing */
    (window as any).__studioKeys = keys;   /* the listener itself sits in the page head (scripts/dev.mjs), ahead of every game script */
    ['pointerdown', 'mousedown', 'click', 'wheel', 'touchstart'].forEach(function (t) { panel.addEventListener(t, function (e) { e.stopPropagation(); }); });
    /* on a live tab a clicked button lets go of the keyboard, so the next key plays the fight */
    panel.addEventListener('click', function (e) { var a: any = document.activeElement; if (cur && cur.live && e.detail && a && a.tagName === 'BUTTON') a.blur(); });
  }
  function keys(e) {
    if (e.key === 'F2') { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'keydown' && !e.repeat) show(!open); return; }
    if (!open) return;
    /* a live tab: the game hears every key that no control in the menu is using */
    if (cur && cur.live && e.key !== 'Escape' && (e.type === 'keyup' || !panel.contains(document.activeElement))) return;
    e.stopImmediatePropagation();
    if (e.type === 'keyup' && cur && cur.keyup) cur.keyup(e);
    if (e.type !== 'keydown') return;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && e.target.type !== 'range';
    if (e.key === 'Escape') { if (cur && cur.cancel && cur.cancel()) return; show(false); return; }
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (cur && cur.key) cur.key(e);
  }
  function show(on) {
    if (on === open || !ready) return;
    open = on; panel.hidden = !on; chip.hidden = on;
    if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys();
    freeze(false);
    if (on) { go(cur ? cur.id : want && byId(want) ? want : tabs[0].id); say(total()); }
    else { if (cur && cur.leave) cur.leave(); if (document.activeElement && panel.contains(document.activeElement)) (document.activeElement as any).blur(); flush(); }
  }
  /* the bag and the shop reach under the panel: in the ui tab it can stand on the left. The room and notes tabs draw on the left part, so there it stays right. */
  function side() { var can = cur.id === 'ui'; sideBtn.hidden = !can; panel.classList.toggle('st-left', left && can); }
  function byId(id) { return tabs.filter(function (t) { return t.id === id; })[0]; }
  function go(id) { if (cur && cur.leave) cur.leave(); cur = byId(id); freeze(false); freeze(true); side(); draw(); if (cur.enter) cur.enter(); }
  function draw() {
    if (!open || !cur) return;
    var top = body.scrollTop;
    tabBar.textContent = '';
    tabs.forEach(function (t) { tabBar.appendChild(button(t.label, function () { go(t.id); }, t === cur)); });
    body.textContent = '';
    try { cur.draw(body); } catch (e) { body.appendChild(note('this tab broke: ' + (e && e.message))); if (window.console) console.error(e); }
    body.scrollTop = top;
  }

  var S: any = NEU.studio = {
    /* tab({ id, label, live? (a fight goes on behind the menu and hears the keys), draw(el), enter?(), leave?(), key?(event), keyup?(event), cancel?() → true when it used Escape }) */
    tab: function (t) { tabs.push(t); },
    /* section(name, { apply(map), name?(key) → words for the change list }) */
    section: function (name, s) { sections[name] = s; },
    commit: commit, bind: bind, original: original, undo: undo, redo: redo, reapply: reapply, refresh: draw,
    h: h, button: button, row: row, slider: slider, color: color, select: select, text: text, check: check, title: title, note: note,
    scene: scene, world: world, canvas: visibleCanvas, say: say, save: save, flush: flush, show: show, go: go,
    get open() { return open; }, get config() { return cfg; }, get tabName() { return cur && cur.id; }
  };

  /* ── go: every place in the game ──────────────────────────────── */
  var find = '';
  S.tab({ id: 'go', label: 'go', draw: function (el) {
    var list = h('div'), box = h('input', { type: 'search', value: find, placeholder: 'room, level or scene', 'aria-label': 'find a place', oninput: function () { find = box.value; fill(); } });
    function group(name, ids, fn) {
      ids = ids.filter(function (id) { return id.toLowerCase().indexOf(find.toLowerCase()) >= 0; });
      if (!ids.length) return;
      list.appendChild(title(name + ' (' + ids.length + ')'));
      list.appendChild(h('div', { 'class': 'st-list' }, ids.map(function (id) { return button(id, function () { fn(id); }); })));
    }
    function tp(id) { show(false); NEU.dev.run('tp ' + id); setTimeout(function () { NEU.dev.hide(); show(true); }, 900); }
    function fill() {
      list.textContent = '';
      group('scenes', ['cards', 'cart', 'mage', 'finale', 'photo', 'quiz', 'rhythm', 'elevator'], tp);
      group('fights', ['scal', 'polt', 'exo', 'draedon', 'bullet', 'dark'], function (id) { show(false); NEU.dev.run('reset ' + id); setTimeout(function () { NEU.dev.hide(); }, 300); });
      group('levels', Object.keys((NEU.plat && NEU.plat.levels) || {}), tp);
      group('rooms', ((NEU.engine && NEU.engine.rooms) || []).slice().sort(), tp);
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
  S.tab({ id: 'config', label: 'config', draw: function (el) {
    var n = count(), file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'load a config file', onchange: function () {
      if (!file.files[0]) return;
      file.files[0].text().then(function (t) { var c = JSON.parse(t); if (!c || c.v !== 1) throw new Error('not a studio config'); c.saved = Date.now(); take(c); return flush(); })
        .then(function () { location.reload(); }, function (e) { say('could not load it: ' + e.message, true); });
    } });
    el.appendChild(title('hand it over'));
    el.appendChild(note('Saved by itself to plans/studio/config.json. When you are happy, tell Claude: implement my studio config.'));
    el.appendChild(h('div', { 'class': 'st-list' }, [
      button('copy', function () {
        var t = JSON.stringify(cfg, null, 1), ta = h('textarea', { value: t });   /* a LAN page is not a secure context: no navigator.clipboard there */
        body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); say(ok ? 'copied' : 'this browser blocked copying', !ok);
      }),
      button('download', function () { var a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 1)], { type: 'application/json' })), download: 'neu-studio.json' }); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); }),
      button('start over', function () {
        if (!confirm('Throw away all ' + n + ' changes, pins and picks? A copy is kept as plans/studio/before-reset.json.')) return;
        post('before-reset.json', JSON.stringify(cfg), 'application/json').then(function () { cfg = blank(); return flush(); }).then(function () { location.reload(); }, function (e) { say('nothing was removed: ' + e.message, true); });
      })]));
    el.appendChild(row('load a file', file));
    el.appendChild(title(n + (n === 1 ? ' change' : ' changes')));
    Object.keys(cfg.changes).forEach(function (sec) {
      var c = cfg.changes[sec], ks = Object.keys(c);
      el.appendChild(h('div', { 'class': 'st-item' }, [h('b', { text: sec + ' (' + ks.length + ')' }), button('undo all', function () { commit(sec, ks.map(function (k) { return { key: k, from: c[k].to, to: c[k].from }; })); draw(); })]));
      ks.slice(0, 200).forEach(function (k) {
        var nm = sections[sec] && sections[sec].name ? sections[sec].name(k) : k;
        el.appendChild(h('div', { 'class': 'st-item' }, [h('span', { text: nm + ': ' + words(c[k].from) + ' → ' + words(c[k].to) }), button('undo', function () { commit(sec, [{ key: k, from: c[k].to, to: c[k].from }]); draw(); })]));
      });
      if (ks.length > 200) el.appendChild(note((ks.length - 200) + ' more in the file'));
    });
  } });

  /* ── boot: tab files, the saved config, then the game ─────────── */
  function script(name) { return new Promise(function (ok) { var s = document.createElement('script'); s.src = '/js/studio/' + name + '.js'; s.onload = ok as any; s.onerror = function () { console.error('studio: js/studio/' + name + '.ts did not load'); (ok as any)(); }; document.head.appendChild(s); }); }
  function game() { return new Promise(function (ok) { (function wait() { if (NEU.gfx && NEU.engine && NEU.plat && document.body) (ok as any)(); else setTimeout(wait, 50); })(); }); }
  Promise.all([load(), game()].concat(FILES.map(script))).then(function () {
    /* the order people work in; tab files load in any order */
    var order = ['go', 'boss', 'hero', 'room', 'look', 'feel', 'ui', 'notes', 'remakes', 'config'];
    tabs.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
    build(); ready = true; reapply();
    if (want !== null) show(true);
  });
})();
