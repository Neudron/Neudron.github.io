/* room.ts — the studio's room tab: walls, floor, things, start points and size of the room you stand in.

   Records (studio.ts keeps, saves and undoes them):
     tile   <engine|plat>/<room>/<x>,<y>            one character
     ent    <engine|plat>/<room>/<index | newN>     the fields that differ, null = removed; newN = the whole thing (`like` = made from).
                                                    `from` of a shipped thing is its { t, x, y, origin }: how to find its line
     spawn  <engine|plat>/<room>/<name>             { x, y, face }
     size   <engine|plat>/<room>                    [w, h]
   apply() never patches the live room: it lays every record of that room over the shipped one, then rebuilds it. */
(function () {
  'use strict';
  var NEU = window.NEU, S = NEU.studio, h = S.h, T = 16;

  /* ── plain words ──────────────────────────────────────────────── */
  var TILES: any = {
    '*': { '#': 'wall', '.': 'ground', ',': 'path', '_': 'carpet', '=': 'stone floor', '|': 'pillar', '+': 'door frame', 'w': 'water' },
    woods: { '~': 'undergrowth', 'w': 'stream', 'T': 'big tree foot', 'm': 'moss', 'L': 'log bridge' },
    castle: { 'D': 'raised floor', 'd': 'step up', 'L': 'ember trench', 'A': 'altar stone' },
    city: { '.': 'road', ',': 'pavement', '=': 'cobbles', 'z': 'crossing', 'g': 'grass', 't': 'roof deck', 's': 'iron stairs', 'w': 'canal', 'b': 'bridge', 'r': 'rails', '_': 'platform', 'f': 'fountain' },
    home: { '+': 'furniture', '_': 'floor 2', 'o': 'round thing' }, tavern: { 'o': 'furniture' },
    savanna: { '.': 'sand', '=': 'boards', 'd': 'dry grass', 'r': 'red earth', 'm': 'mud', 's': 'stone' },
    exo: { ',': 'light channel', '=': 'hazard stripe' },
    prize: { ',': 'red carpet', 'g': 'green floor', 'p': 'blue floor', 's': 'grey floor', 'v': 'dark green floor' },
    storm: { 't': 'rock floor', 'm': 'dark floor', 'g': 'violet floor' },
    plat: { '#': 'wall', 'x': 'cracked block', '=': 'ledge', '^': 'spikes up', 'v': 'spikes down', '<': 'spikes left', '>': 'spikes right', '.': 'air', ' ': 'open sky', 'g': 'turf', 'b': 'bookcase', 'o': 'bronze', 'l': 'lantern', 'f': 'flag pole', '`': 'tea sprig' }
  };
  var PLAT_COL: any = { '#': '#51455c', 'x': '#9a4263', '=': '#B892FF', '.': '#181725', ' ': '#26304a', 'g': '#3f6b45', 'b': '#584040', 'o': '#7C6E52', 'l': '#FFB648', 'f': '#C85A5A', '`': '#7a9a6a', '^': '#FF5577', 'v': '#FF5577', '<': '#FF5577', '>': '#FF5577' };
  var KINDS: any = { npc: 'person', prizenpc: 'person', exit: 'way out', leave: 'way out', tleave: 'way out', sign: 'sign', save: 'save point', dsave: 'save point', pickup: 'item to take', block: 'push block', plate: 'floor plate',
    brazier: 'fire bowl', trigger: 'hidden trigger', altar: 'altar', shroom: 'mushroom', decor: 'decoration', consolepc: 'console', woodsprop: 'forest piece', castleprop: 'castle piece', cityprop: 'city piece', homeprop: 'house piece',
    savannaprop: 'savanna piece', exoprop: 'lab piece', prizeprop: 'show piece', scalprop: 'ritual piece', exoterm: 'terminal', stationlamp: 'station lamp', refill: 'dash crystal', spring: 'spring', zip: 'zip block', chainplat: 'swinging plate',
    dgncrumb: 'crumbling brick', crumble: 'crumbling block', crumb: 'crumbling books', pogo: 'bounce target', checkpoint: 'checkpoint', coin: 'coin', door: 'door', barrier: 'barrier', keeper: 'keeper', pot: 'pot', dgnheart: 'heart piece', heart: 'heart piece', dgnlever: 'lever', bench: 'bench',
    dgnplaque: 'plaque', dgnsecret: 'secret', secret: 'secret', mimic: 'mimic chest', prisoner: 'prisoner', painting: 'painting', magegate: 'gate', bossdoor: 'boss door', bossbar: 'boss gate bar', rematch: 'rematch stone', lift: 'lift', bed: 'bed',
    bell: 'bell', greatbell: 'great bell', gate: 'iron gate', stand: 'candle stand', pipe: 'organ pipe', chandelier: 'chandelier', cage: 'cage lift', raft: 'raft', water: 'water basin', valve: 'drain valve', plug: 'hole floor plug', rope: 'rope lift', dashwall: 'dash wall', sexton: 'the sexton', mage: 'the mage',
    tdoor: 'training door', tcrate: 'crate', tarm: 'training arm',
    tbridge: 'training bridge', tbar: 'training bar', tgate: 'training gate', tchest: 'chest', ttgt: 'target', tcry: 'crystal', tcp: 'checkpoint' };
  var FIELDS: any = { x: 'across', y: 'down', v: 'which one', look: 'picture', sheet: 'picture sheet', skin: 'its look', to: 'leads to', spawn: 'arrives at', via: 'goes through', lines: 'what it says', empty: 'says when empty', solid: 'blocks the way',
    when: 'only there when', unless: 'not there when', style: 'door style', dir: 'faces', item: 'item', colour: 'colour', col: 'colour', who: 'who speaks', hint: 'speech mark', secret: 'secret', w: 'width', h: 'height', big: 'size', seed: 'variation',
    rank: 'needs rank', unrank: 'gone at rank', needs: 'needs item', gives: 'gives item', label: 'sign on it', locked: 'locked: says', confirm: 'asks first', confirmNote: 'small print', flag: 'remembers as', n: 'number', r: 'reach', dx: 'shift across',
    dy: 'shift down', alt: 'other way out', push: 'can be pushed', live: 'moves', textlessCue: 'picture words', targetX: 'moves to, across', targetY: 'moves to, down', sw: 'swing', spd: 'speed', hp: 'hits it takes', coat: 'coat', hat: 'hat', pose: 'pose', tone: 'tone', path: 'picture file' };
  var HIDE = /^(t|id|t0|dead|origin|part|celOwn|roomSpan|like|__.*)$/;
  function tileName(m, ch) { var a = TILES[m.kind === 'plat' ? 'plat' : m.def.tileset.replace('wex_', '').replace('lab', 'exo')] || {}; return a[ch] || TILES['*'][ch] || 'tile ' + ch; }
  function kindName(t) { return KINDS[t] || t; }
  function short(e) { var v = e.v || e.look || e.sheet || e.skin || e.item || (e.t === 'exit' && e.to); return typeof v === 'string' && v !== 'none' ? v : kindName(e.t); }
  function backdrop(e) { return !!e.roomSpan || /(floor|fx)$/.test(e.t); }   /* the painted ground: not a thing you can hold */

  /* ── the shipped room, kept the first time it is touched ──────── */
  var models: any = {};
  function copy(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function model(id) {   /* id = 'engine/a_woods' */
    var kind = id.split('/')[0], name = id.slice(kind.length + 1);
    var def = kind === 'plat' ? NEU.plat.levels[name] : NEU.engine.def(name), m = models[id];
    if (!def || def.id !== name) return null;
    if (m && m.def === def) return m;
    m = models[id] = { id: id, kind: kind, name: name, def: def, tiles: def.tiles, rows: def.rows, grid: def.grid, w: def.w, h: def.h, prop: Object.getOwnPropertyDescriptor(def, 'entities'), bases: {}, list: [],
      spawns: copy(kind === 'plat' ? { start: { x: def.spawn.x, y: def.spawn.y } } : def.spawns || {}) };
    lay(m);
    return m;
  }
  /* the room's things: the shipped ones with their records on top, then the added ones. Some rooms (a_woods) compute their
     list from the save on every read, so an index alone can slip: `from` says which thing a record means. */
  function lay(m) {
    var ship = m.prop.get ? m.prop.get.call(m.def) : m.prop.value, c = S.config.changes.ent || {}, own: any = {}, list = [], k, key, n: any;
    function find(id, i?) {
      function is(e) { return !!e && e.t === id.t && e.x === id.x && e.y === id.y; }
      return is(ship[i]) ? +i : ship.findIndex(is);
    }
    m.bases = {};
    for (k in c) if (k.indexOf(m.id + '/') === 0 && c[k].from) { key = k.slice(m.id.length + 1); own[find(c[k].from, key)] = key; }
    ship.forEach(function (e, i) {
      var q = own[i] || String(i), to, n: any = e, f;
      while (!own[i] && c[m.id + '/' + q]) q += "'";
      m.bases[q] = e; to = own[i] ? c[m.id + '/' + q].to : e;
      if (to === null) return;
      if (to !== e) { n = Object.assign({}, e); for (f in to) if (to[f] === null) delete n[f]; else n[f] = f === 'origin' ? e[f] : copy(to[f]); }
      list.push({ key: q, e: n });
    });
    for (k in c) if (k.indexOf(m.id + '/new') === 0 && c[k].to) {
      n = copy(c[k].to); var twin = n.like && ship[find(n.like)];
      for (var g in twin || {}) if (typeof twin[g] === 'function') n[g] = twin[g];   /* a double keeps the code of the one it was made from */
      list.push({ key: k.slice(m.id.length + 1), e: n });
    }
    m.list = list;
    return list.map(function (q) { return q.e; });
  }
  function recs(sec, id) {
    var c = S.config.changes[sec] || {}, out: any = {}, k;
    for (k in c) if (k.indexOf(id + '/') === 0) out[k.slice(id.length + 1)] = c[k].to;
    return out;
  }
  function spawnsOf(m) { return m.kind === 'plat' ? { start: m.def.spawn } : m.def.spawns || {}; }
  function rowsOf(m) {
    var size = (S.config.changes.size || {})[m.id], w = size ? size.to[0] : m.w, ht = size ? size.to[1] : m.h, r = recs('tile', m.id), rows = [], x, y, k, row;
    for (y = 0; y < ht; y++) { row = (m.grid[y] || '').slice(0, w).split(''); for (x = row.length; x < w; x++) row.push(m.kind === 'plat' && x < m.w && y < m.h ? '.' : '#'); rows.push(row); }
    for (k in r) { x = +k.split(',')[0]; y = +k.split(',')[1]; if (rows[y] && x < w) rows[y][x] = r[k]; }
    return rows.map(function (q) { return q.join(''); });
  }
  function rebuild(id) {
    var m = model(id), d, r, sp, k;
    if (!m) return false;
    d = m.def;
    if ((S.config.changes.size || {})[id] || Object.keys(recs('tile', id)).length) { r = rowsOf(m); if (m.rows) d.rows = r; else d.tiles = r.join('\n'); }
    else if (m.rows) d.rows = m.rows; else d.tiles = m.tiles;
    if (!Object.keys(recs('ent', id)).length) Object.defineProperty(d, 'entities', m.prop);
    else if (m.prop.get) Object.defineProperty(d, 'entities', { enumerable: true, configurable: true, get: function () { return lay(m); } });
    else d.entities = lay(m);
    sp = spawnsOf(m); r = recs('spawn', id);
    for (k in m.spawns) if (sp[k]) Object.assign(sp[k], m.spawns[k], r[k] || {});
    NEU[m.kind].rebuild(m.name); lay(m);
    return true;
  }
  var late: any = {}, lateT: any = 0;
  function apply(map) {
    var ids: any = {}, k;
    for (k in map) ids[k.split('/').slice(0, 2).join('/')] = 1;
    for (k in ids) if (!rebuild(k)) late[k] = 40;
    if (Object.keys(late).length && !lateT) lateT = setInterval(function () {   /* room files that load after the studio: look again for 20 s */
      for (var q in late) if (rebuild(q) || !--late[q]) delete late[q];
      if (!Object.keys(late).length) { clearInterval(lateT); lateT = 0; }
    }, 500);
    if (S.open && S.tabName === 'room') { if (sel && !selected()) sel = null; warn(); }
  }
  function areaOf(m, x, y) { return (m.def.areas || []).filter(function (a) { return x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1; })[0]; }
  function where(m, x, y) { var a = m && areaOf(m, x, y); return a ? a.id + ' ' + (x - a.x0) + ', ' + (y - a.y0) + ' (' + m.name + ' ' + x + ', ' + y + ')' : (m ? m.name : '?') + ' ' + x + ', ' + y; }
  function split(key) { var p = key.split('/'), id = p[0] + '/' + p[1]; return { m: model(id), room: p[1], rest: p.slice(2).join('/') }; }
  S.section('tile', { apply: apply, name: function (key) { var p = split(key), q = p.rest.split(','); return 'tile in ' + where(p.m, +q[0], +q[1]); } });
  S.section('ent', { apply: apply, name: function (key) {
    var p = split(key), c = (S.config.changes.ent || {})[key], e = p.m && p.m.bases[p.rest] || c && (c.from || c.to);
    return e ? (/^new/.test(p.rest) ? 'added ' : '') + kindName(e.t) + (short(e) !== kindName(e.t) ? ' ' + short(e) : '') + ' in ' + where(p.m, e.x, e.y) : key;
  } });
  S.section('spawn', { apply: apply, name: function (key) { var p = split(key); return 'start point ' + p.rest + ' in ' + p.room; } });
  S.section('size', { apply: apply, name: function (key) { return 'size of ' + key.split('/')[1]; } });

  /* ── changing things ──────────────────────────────────────────── */
  function entry(m, key) { return m.list.filter(function (q) { return q.key === key; })[0]; }
  function identity(e) { var o: any = { t: e.t, x: e.x, y: e.y }; if (e.origin) o.origin = e.origin; return o; }
  function recorded(m, key) { var c = (S.config.changes.ent || {})[m.id + '/' + key]; return c ? c.to : /^new/.test(key) ? null : identity(m.bases[key]); }
  function setEnt(key, patch) {   /* patch = fields to set; null = remove the thing */
    var m = here(), from = recorded(m, key), base = m.bases[key], to: any = null, k, a;
    if (patch && !base) {
      to = Object.assign({}, from, patch); a = areaOf(m, to.x, to.y);
      for (k in to) if (to[k] === null) delete to[k];
      if (a) { to.origin = { room: a.id, x: to.x - a.x0, y: to.y - a.y0 }; to.part = a.id; }
    } else if (patch) {
      to = same(from, identity(base)) ? {} : Object.assign({}, from);
      for (k in patch) if (same(patch[k], base[k] === undefined ? null : base[k])) delete to[k]; else to[k] = patch[k];
      if (!Object.keys(to).length) to = identity(base);
    }
    S.commit('ent', [{ key: m.id + '/' + key, from: from, to: to }]);
  }
  function add(obj) {
    var m = here(), n = 1;
    while ((S.config.changes.ent || {})[m.id + '/new' + n]) n++;
    sel = 'new' + n;
    setEnt(sel, obj);
    tool = 'select'; S.refresh();
  }
  function plain(e) { var o: any = {}, k; for (k in e) if (typeof e[k] !== 'function' && e[k] !== undefined && !/^(id|t0|dead|celOwn|origin|part|__.*)$/.test(k)) o[k] = copy(e[k]); return o; }
  function double() {
    var q = selected(), o;
    if (!q || q.spawn) return;
    o = plain(q.e); o.x += 1; delete o.like;
    if (hasCode(q.e).length) { var b = here().bases[q.key]; o.like = b ? { t: b.t, x: b.x, y: b.y } : q.e.like; }
    add(o);
  }
  function remove() {
    var q = selected();
    if (!q) return;
    if (q.spawn) { S.say('a start point stays: other rooms lead to it', true); return; }
    setEnt(q.key, null); sel = null; S.refresh();
  }
  function moveTo(q, x, y) {
    var m = here();
    if (x < 0 || y < 0 || x >= m.def.w || y >= m.def.h || (x === q.e.x && y === q.e.y)) return;
    if (q.spawn) { var o: any = { x: q.e.x, y: q.e.y }; if (q.e.face) o.face = q.e.face; S.commit('spawn', [{ key: m.id + '/' + q.spawn, from: o, to: Object.assign({}, o, { x: x, y: y }) }]); }
    else setEnt(q.key, { x: x, y: y });
    S.refresh();
  }
  function hasCode(e) { return Object.keys(e).filter(function (k) { return typeof e[k] === 'function'; }); }

  /* every kind the game uses, with one example and the values its fields take: starting fields and pick lists come from it */
  var cat: any = null;
  function catalog() {
    if (cat) return cat;
    cat = { engine: {}, plat: {} };
    function take(kind, e, at) {
      var c = cat[kind][e.t] || (cat[kind][e.t] = { e: e, at: at, f: {} }), k, v, f;
      for (k in e) { v = e[k]; if (HIDE.test(k) || v == null || typeof v === 'function') continue; f = c.f[k] || (c.f[k] = { type: Array.isArray(v) ? 'list' : typeof v, all: {} }); if (typeof v === 'string') f.all[v] = 1; }
    }
    var seen: any = {}, E = NEU.engine, P = NEU.plat;
    E.rooms.forEach(function (id) { var d = E.def(id); if (!d || seen[d.id]) return; seen[d.id] = 1; (d.entities || []).forEach(function (e) { if (!backdrop(e)) take('engine', e, d.id); }); });
    seen = {};
    Object.keys(P.levels).forEach(function (id) { var d = P.levels[id]; if (seen[d.id]) return; seen[d.id] = 1; d.entities.forEach(function (e) { take('plat', e, d.id); }); });
    NEU.engineKinds.known().forEach(function (t) { if (!cat.engine[t] && !backdrop({ t: t })) cat.engine[t] = { e: { t: t }, f: {} }; });
    Object.keys(P._kinds).forEach(function (t) { if (!cat.plat[t]) cat.plat[t] = { e: { t: t }, f: {} }; });
    return cat;
  }
  function starter(kind, t, x, y) {
    var m = here(), near = m.list.filter(function (q) { return q.e.t === t; })[0], o = plain(near ? near.e : catalog()[kind][t].e);
    ['when', 'unless', 'secret', 'flag', 'rank', 'unrank', 'mush', 'alt', 'like'].forEach(function (k) { delete o[k]; });
    if (o.targetX != null) { o.targetX += x - o.x; o.targetY += y - o.y; }
    if (o.ax != null) { o.ax += x - o.x; o.ay += y - o.y; }
    if (o.lines || catalog()[kind][t].f.lines) o.lines = ['...'];
    o.t = t; o.x = x; o.y = y;
    return o;
  }

  /* ── state of the tab ─────────────────────────────────────────── */
  var tool = 'select', ch = '#', addKind = '', find = '', grid = true, sel: any = null, veil, g, raf = 0, mouse: any = null, drag: any = null, space = false, pan: any = null, roomNow = '', warnEl;
  function hereId() { var w = S.world(0, 0); return w && w.room ? w.kind + '/' + w.room : ''; }
  function here() { var id = hereId(); return id ? model(id) : null; }
  function selected() {
    var m = here();
    if (!m || !sel) return null;
    if (sel.indexOf('spawn:') === 0) { var n = sel.slice(6), s = spawnsOf(m)[n]; return s ? { key: sel, spawn: n, e: s } : null; }
    return entry(m, sel) || null;
  }
  function things(m) {
    var sp = spawnsOf(m);
    return m.list.filter(function (q) { return !backdrop(q.e); }).concat(Object.keys(sp).map(function (n) { return { key: 'spawn:' + n, spawn: n, e: sp[n] }; }));
  }
  function hits(m, x, y) {
    function on(q, dy) { var e = q.e; return q.spawn || e.t !== 'trigger' ? e.x === x && e.y === y + dy : x >= e.x && x < e.x + (e.w || 1) && y + dy >= e.y && y + dy < e.y + (e.h || 1); }
    var all = things(m), a = all.filter(function (q) { return on(q, 0); });
    return a.length ? a : all.filter(function (q) { return on(q, 1); });   /* most pictures stand one tile taller than their foot */
  }
  function fixedArt(m) { return m.kind === 'engine' && /^(home|storm|exo|wex_lab)$/.test(m.def.tileset); }   /* baked once, not from the tiles */
  function solids(m) { return m.kind === 'plat' ? '#x' + (m.def.solid || '') : (NEU.engine.tilesets()[m.def.tileset] || { solid: '#' }).solid; }
  function at(m, x, y) { return (m.def.grid[y] || '').charAt(x); }

  /* what is walled in now and was not in the shipped room */
  function closed(m, rows, list, spawns) {
    var solid = solids(m), w = Math.max.apply(null, rows.map(function (r) { return r.length; })), seen: any = {}, stop: any = {}, first, todo, out: any = {}, i, p;
    function wall(x, y) { var r = rows[y]; return !r || x < 0 || x >= w || solid.indexOf(r.charAt(x) || (m.kind === 'plat' ? '.' : '#')) >= 0; }
    first = [spawns.default].concat(Object.keys(spawns).map(function (n) { return spawns[n]; })).filter(function (p) { return p && !wall(p.x, p.y); })[0];
    if (!first) return out;
    list.forEach(function (q) { if (q.e.solid && q.e.t !== 'block' && m.kind === 'engine') stop[q.e.x + ',' + q.e.y] = 1; });
    todo = [[first.x, first.y]];
    while ((p = todo.pop())) {
      i = p[0] + ',' + p[1];
      if (seen[i] || stop[i] || wall(p[0], p[1])) continue;
      seen[i] = 1; todo.push([p[0] + 1, p[1]], [p[0] - 1, p[1]], [p[0], p[1] + 1], [p[0], p[1] - 1]);
    }
    function look(key, name, e) {
      if (wall(e.x, e.y)) out[key + ' wall'] = name + ' is inside a wall';
      else if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { return seen[(e.x + d[0]) + ',' + (e.y + d[1])]; })) out[key + ' cut'] = name + ' cannot be reached';
    }
    for (i in spawns) look('spawn:' + i, 'start point ' + i, spawns[i]);
    list.forEach(function (q) { if (/exit|leave|door$|^lift$/.test(q.e.t)) look(q.key, kindName(q.e.t) + (q.e.to ? ' to ' + q.e.to : ''), q.e); });
    return out;
  }
  function warnings(m) {
    var was = closed(m, m.grid, Object.keys(m.bases).map(function (k) { return { key: k, e: m.bases[k] }; }), m.spawns), now = closed(m, m.def.grid, m.list, spawnsOf(m)), out = [], k, p;
    for (k in now) if (!was[k]) out.push(now[k]);
    p = m.kind === 'plat' ? NEU.plat.state : NEU.engine.api.playerAt();
    if (p && solids(m).indexOf(at(m, Math.floor(p.x / T), Math.floor((p.y - 1) / T)) || '.') >= 0) out.unshift('you are standing inside a wall');
    return out;
  }
  function warn() {
    var m = here();
    if (!warnEl || !m) return;
    var w = warnings(m);
    warnEl.textContent = '';
    w.slice(0, 6).forEach(function (t) { warnEl.appendChild(h('p', { text: 'careful: ' + t, style: 'color:#FF6A6A' })); });
    if (w.length > 6) warnEl.appendChild(S.note('and ' + (w.length - 6) + ' more'));
  }

  /* ── the overlay ──────────────────────────────────────────────── */
  function cells(d) {   /* the tiles a stroke or rectangle covers */
    var out = [], x, y;
    if (d.cells) return Object.keys(d.cells).map(function (k) { return k.split(',').map(Number); });
    for (y = Math.min(d.y0, d.y); y <= Math.max(d.y0, d.y); y++) for (x = Math.min(d.x0, d.x); x <= Math.max(d.x0, d.x); x++) out.push([x, y]);
    return out;
  }
  function swatch(c, m, k, x, y, s) {
    var ts = m.kind === 'engine' ? NEU.engine.tilesets()[m.def.tileset] || {} : {}, r = (ts.rects || {})[k], im = r && sheet(ts.src);
    c.fillStyle = (m.kind === 'plat' ? PLAT_COL[k] : (ts.colours || {})[k]) || '#5C5C70';
    if (m.kind === 'plat' && '^v<>'.indexOf(k) >= 0) {
      c.fillStyle = '#181725'; c.fillRect(x, y, s, s);
      c.save(); c.translate(x, y); c.scale(s / T, s / T); NEU.plat.spike(c, 0, 0, k); c.restore();
    } else if (k === '=' && m.kind === 'plat') { c.fillRect(x, y, s, Math.ceil(s / 4)); }
    else if (im && im.complete && im.naturalWidth) { c.imageSmoothingEnabled = false; c.drawImage(im, r[0], r[1], T, T, x, y, s, s); }
    else c.fillRect(x, y, s, s);
  }
  var sheets: any = {};
  function sheet(src) { if (!sheets[src]) { sheets[src] = new Image(); sheets[src].onload = function () { if (S.open && S.tabName === 'room') S.refresh(); }; sheets[src].src = '/' + src; } return sheets[src]; }
  function tag(text, x, y, bg, fg) {
    var w = g.measureText(text).width + 6;
    g.fillStyle = bg; g.fillRect(x, y - 18, w, 18); g.fillStyle = fg; g.fillText(text, x + 3, y - 4);
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    var w = S.world(0, 0), id = w && w.room ? w.kind + '/' + w.room : '', dpr = window.devicePixelRatio || 1, W = innerWidth - S.width, H = innerHeight, m, c, d;
    if (id !== roomNow) { roomNow = id; sel = drag = pan = null; if (here()) lay(here()); S.refresh(); }
    if (pan && w && w.kind === 'plat') { c = NEU.plat.cam(); if (c.x !== pan.x || c.y !== pan.y) { look(pan.x - c.x, pan.y - c.y, w.scale); w = S.world(0, 0); } }   /* a held level runs two frames after a change and its camera drifts home */
    if (veil.width !== Math.round(W * dpr) || veil.height !== Math.round(H * dpr)) { veil.width = Math.round(W * dpr); veil.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    m = id && model(id);
    if (!m) return;
    d = m.def;
    var s = T * w.scale, X = function (x) { return Math.round(w.sx(x * T)); }, Y = function (y) { return Math.round(w.sy(y * T)); }, x, y, i: any, q: any, e: any, names = tool === 'select' || tool === 'add', all = things(m), over = mouse && !drag ? hits(m, mouse.tx, mouse.ty)[0] : null, picked = selected();
    if (grid) {
      g.fillStyle = 'rgba(237,231,222,.16)';
      for (x = Math.max(0, Math.floor(-w.sx(0) / s)); x <= d.w && X(x) <= W; x++) g.fillRect(X(x), Y(0), 1, d.h * s);
      for (y = Math.max(0, Math.floor(-w.sy(0) / s)); y <= d.h && Y(y) <= H; y++) g.fillRect(X(0), Y(y), d.w * s, 1);
    }
    if (fixedArt(m)) { q = recs('tile', id); g.globalAlpha = 0.5; for (i in q) { e = i.split(','); swatch(g, m, q[i], X(+e[0]), Y(+e[1]), s); g.fillStyle = '#EDE7DE'; g.fillRect(X(+e[0]), Y(+e[1]), s, 2); } g.globalAlpha = 1; }
    g.lineWidth = 2; g.strokeStyle = '#EDE7DE'; g.strokeRect(X(0) - 1, Y(0) - 1, d.w * s + 2, d.h * s + 2);
    g.font = '16px "Pixelify Sans", monospace'; g.textBaseline = 'alphabetic';
    for (i = 0; i < all.length; i++) {
      q = all[i]; e = q.e; x = X(e.x); y = Y(e.y);
      if (x < -s * 4 || y < -s * 4 || x > W || y > H + 20) continue;
      g.setLineDash(e.when || e.unless || e.rank || e.unrank ? [5, 4] : []);
      g.lineWidth = 1; g.strokeStyle = q.spawn ? '#7FE0B0' : e.t === 'exit' ? '#FFC35A' : 'rgba(184,146,255,.8)';
      g.strokeRect(x + 1.5, y + 1.5, (e.t === 'trigger' && e.w || 1) * s - 3, (e.t === 'trigger' && e.h || 1) * s - 3);
      if (names && q !== over && !(picked && picked.key === q.key)) {
        var n = q.spawn ? 'start' : short(e), room = Math.floor((s * 1.5) / 8);
        g.globalAlpha = 0.85; tag(n.length > room ? n.slice(0, room) : n, x + 1, y + s - 1, 'rgba(8,8,11,.7)', q.spawn ? '#7FE0B0' : e.t === 'exit' ? '#FFC35A' : '#D9CCF5'); g.globalAlpha = 1;
      }
    }
    g.setLineDash([]);
    if (drag && (drag.how === 'paint' || drag.how === 'rect')) cells(drag).forEach(function (p) { swatch(g, m, drag.ch, X(p[0]), Y(p[1]), s); g.strokeStyle = '#EDE7DE'; g.lineWidth = 1; g.strokeRect(X(p[0]) + 0.5, Y(p[1]) + 0.5, s - 1, s - 1); });
    if (picked) {
      e = picked.e; x = e.x + (drag && drag.how === 'move' ? drag.x - drag.x0 : 0); y = e.y + (drag && drag.how === 'move' ? drag.y - drag.y0 : 0);
      g.lineWidth = 3; g.strokeStyle = '#B892FF'; g.strokeRect(X(x) + 1.5, Y(y) + 1.5, s - 3, s - 3);
      tag((picked.spawn ? 'start point ' + picked.spawn : kindName(e.t) + (short(e) !== kindName(e.t) ? ': ' + short(e) : '')), X(x), Y(y) - 2, '#B892FF', '#08080B');
    }
    if (mouse && mouse.tx >= 0 && mouse.ty >= 0 && mouse.tx < d.w && mouse.ty < d.h && !drag) {
      x = X(mouse.tx); y = Y(mouse.ty);
      if (tool === 'paint' || tool === 'rect') { g.globalAlpha = 0.6; swatch(g, m, ch, x, y, s); g.globalAlpha = 1; }
      g.lineWidth = 2; g.strokeStyle = '#EDE7DE'; g.strokeRect(x + 1, y + 1, s - 2, s - 2);
      if (over && names && !(picked && picked.key === over.key)) tag(over.spawn ? 'start point ' + over.spawn : kindName(over.e.t) + (short(over.e) !== kindName(over.e.t) ? ': ' + short(over.e) : ''), x, y - 2, '#EDE7DE', '#08080B');
    }
    if (mouse) tag(mouse.tx + ', ' + mouse.ty + '  ' + tileName(m, at(m, mouse.tx, mouse.ty) || '#'), 8, H - 8, 'rgba(8,8,11,.85)', '#EDE7DE');
  }

  /* a held level sits under the studio's empty scene, and only the top scene may draw: step aside for the one draw */
  function look(dx, dy, scale) {
    var st = NEU.kernel.stack, i = st.indexOf('studio');
    if (i >= 0) st.splice(i, 1);
    NEU.plat.panCam(dx, dy, S.width / scale);
    if (i >= 0) st.splice(i, 0, 'studio');
  }
  function shift(dx, dy) {   /* move the view by CSS px; the follow camera waits until the tab is left */
    var w = S.world(0, 0), c, v;
    if (!w) return;
    if (w.kind === 'plat') { look(dx / w.scale, dy / w.scale, w.scale); pan = NEU.plat.cam(); return; }
    c = NEU.engine.debug; v = c.view;
    NEU.engine.api.cam.to(c.cam.x + dx / w.scale + v.w / 2, c.cam.y + dy / w.scale + v.uh / 2, 0);
  }
  function stroke(x, y) {   /* every tile between the last mouse place and this one */
    var n = Math.max(Math.abs(x - drag.x), Math.abs(y - drag.y), 1), i, a, b, m = here();
    for (i = 0; i <= n; i++) { a = Math.round(drag.x + (x - drag.x) * i / n); b = Math.round(drag.y + (y - drag.y) * i / n); if (a >= 0 && b >= 0 && a < m.def.w && b < m.def.h) drag.cells[a + ',' + b] = 1; }
  }
  function point(e) { var w = S.world(e.clientX, e.clientY); mouse = w ? { tx: w.tx, ty: w.ty } : null; return w; }
  function down(e) {
    e.preventDefault(); e.stopPropagation();
    if (document.activeElement && document.activeElement !== document.body) (document.activeElement as any).blur();
    var w = point(e), m = here(), list, i;
    if (!w || !m || drag) return;
    veil.setPointerCapture(e.pointerId);
    if (e.button === 1 || (e.button === 0 && space)) { drag = { how: 'pan', px: e.clientX, py: e.clientY }; veil.style.cursor = 'grabbing'; return; }
    if (e.button === 2) { if (at(m, w.tx, w.ty)) { ch = at(m, w.tx, w.ty); if (tool !== 'rect') tool = 'paint'; S.refresh(); } return; }
    if (e.button !== 0) return;
    if (tool === 'add') { if (addKind && at(m, w.tx, w.ty)) add(starter(m.kind, addKind, w.tx, w.ty)); return; }
    if (tool === 'select') {
      list = hits(m, w.tx, w.ty); i = list.map(function (q) { return q.key; }).indexOf(sel);
      if (i < 0) sel = list.length ? list[0].key : null;
      drag = sel ? { how: 'move', x0: w.tx, y0: w.ty, x: w.tx, y: w.ty, next: i >= 0 && list.length > 1 ? list[(i + 1) % list.length].key : null } : null;
      if (i < 0) S.refresh();
      return;
    }
    drag = { how: tool, ch: ch, x0: w.tx, y0: w.ty, x: w.tx, y: w.ty };
    if (tool === 'paint') { drag.cells = {}; stroke(w.tx, w.ty); }
  }
  function move(e) {
    var w = point(e);
    if (!drag || !w) return;
    if (drag.how === 'pan') { shift(drag.px - e.clientX, drag.py - e.clientY); drag.px = e.clientX; drag.py = e.clientY; return; }
    if (drag.how === 'paint') stroke(w.tx, w.ty);
    drag.x = w.tx; drag.y = w.ty;
  }
  function up(e) {
    var d = drag, m = here(), q;
    e.stopPropagation(); drag = null; veil.style.cursor = '';
    if (!d || !m) return;
    if (d.how === 'move') {
      q = selected();
      if (q && (d.x !== d.x0 || d.y !== d.y0)) moveTo(q, q.e.x + d.x - d.x0, q.e.y + d.y - d.y0);
      else if (d.next) { sel = d.next; S.refresh(); }   /* a second click on a pile picks the next one in it */
    } else if (d.how !== 'pan') {
      S.commit('tile', cells(d).filter(function (p) { return p[0] >= 0 && p[1] >= 0 && p[0] < m.def.w && p[1] < m.def.h; })
        .map(function (p) { return { key: m.id + '/' + p[0] + ',' + p[1], from: at(m, p[0], p[1]) || (m.kind === 'plat' ? '.' : '#'), to: d.ch }; }));
    }
  }

  function use(t) { tool = t; S.refresh(); }
  var TOOLS = [['select', 'select (V)', 'v'], ['paint', 'paint (B)', 'b'], ['rect', 'rectangle (R)', 'r'], ['add', 'add (A)', 'a']];
  var HINT = { select: 'Click a thing, drag it to move it. Arrows move it one tile, D doubles it, Delete removes it. Click a pile again for the next thing in it.',
    paint: 'Drag to paint. Right click takes the tile under the mouse.', rect: 'Drag a box, it fills with the tile. Right click takes the tile under the mouse.', add: 'Choose what, then click where it goes.' };

  S.tab({ id: 'room', label: 'room', sections: ['tile', 'ent', 'spawn', 'size'],
    enter: function () {
      veil = h('canvas', { id: 'stRoom', 'aria-label': 'the room: point and drag here', style: 'position:fixed;left:0;top:0;width:calc(100% - var(--st-w, 400px));height:100%;z-index:99995;cursor:crosshair;touch-action:none' });
      g = veil.getContext('2d'); document.body.appendChild(veil);
      veil.onpointerdown = down; veil.onpointermove = move; veil.onpointerup = up; veil.onpointercancel = function () { drag = null; }; veil.onpointerleave = function () { if (!drag) mouse = null; };
      ['mousedown', 'mouseup', 'click', 'auxclick', 'wheel', 'touchstart'].forEach(function (t) { veil.addEventListener(t, function (e) { e.stopPropagation(); if (t === 'mousedown' || t === 'wheel') e.preventDefault(); }, { passive: false }); });
      veil.oncontextmenu = function (e) { e.preventDefault(); e.stopPropagation(); };
      roomNow = hereId(); if (here()) { lay(here()); S.refresh(); } pan = roomNow.indexOf('plat/') === 0 ? NEU.plat.cam() : null;
      NEU.engine.camPad(S.width); frame();
    },
    leave: function () {
      cancelAnimationFrame(raf); if (veil) veil.remove(); veil = null; drag = mouse = pan = null; space = false;
      NEU.engine.camPad(0); NEU.engine.api.cam.release();
    },
    cancel: function () { if (drag) { drag = null; return true; } if (sel) { sel = null; S.refresh(); return true; } return false; },
    keyup: function (e) { if (e.key === ' ') space = false; },
    key: function (e) {
      var k = e.key.toLowerCase(), q = selected(), d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
      if (k === ' ') { space = true; e.preventDefault(); if (veil) veil.style.cursor = 'grab'; return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      TOOLS.forEach(function (t) { if (t[2] === k) use(t[0]); });
      if (k === 'g') { grid = !grid; S.refresh(); }
      if (d) { e.preventDefault(); if (q) moveTo(q, q.e.x + d[0], q.e.y + d[1]); }
      if (k === 'd') double();
      if (k === 'delete' || k === 'backspace') { e.preventDefault(); remove(); }
    },
    draw: function (el) {
      var m = here(), a, p;
      warnEl = null;
      if (!m) { el.appendChild(S.note('Rooms and levels can be edited here. You are not in one: pick a place in the go tab.')); return; }
      p = m.kind === 'plat' ? NEU.plat.state : NEU.engine.api.playerAt(); a = areaOf(m, Math.floor(p.x / T), Math.floor((p.y - 1) / T));
      el.appendChild(S.title((m.kind === 'plat' ? 'level ' : 'room ') + m.name + (a ? ', ' + a.id : '')));
      el.appendChild(h('div', { 'class': 'st-list' }, TOOLS.map(function (t) { return S.button(t[1], function () { use(t[0]); }, tool === t[0]); }).concat(S.button('grid (G)', function () { grid = !grid; S.refresh(); }, grid))));
      el.appendChild(S.note(HINT[tool] + ' Hold space and drag, or drag with the middle button, to look around.'));
      warnEl = h('div', { role: 'status' }); el.appendChild(warnEl); warn();
      if (tool === 'paint' || tool === 'rect') palette(el, m);
      else if (tool === 'add') adder(el, m);
      else inspector(el, m);
      sizer(el, m);
    } });

  /* ── the panel's parts ────────────────────────────────────────── */
  function palette(el, m) {
    var used: any = {}, ts = NEU.engine.tilesets()[m.def.tileset] || {}, solid = solids(m);
    m.grid.concat(m.def.grid).forEach(function (r) { for (var i = 0; i < r.length; i++) used[r.charAt(i)] = 1; });
    (m.kind === 'plat' ? '#x=^v<>.' + (m.def.solid || '') : ts.solid + Object.keys(ts.colours || {}).join('') + Object.keys(ts.rects || {}).join('')).split('').forEach(function (k) { used[k] = 1; });
    el.appendChild(S.title('tiles'));
    el.appendChild(h('div', { 'class': 'st-list' }, Object.keys(used).map(function (k) {
      var c = h('canvas', { width: 32, height: 32, style: 'width:32px;height:32px;border:1px solid #5C5C70' }), b = S.button('', function () { ch = k; S.refresh(); }, ch === k);
      var cc = c.getContext('2d'); cc.filter = 'brightness(2.4)'; swatch(cc, m, k, 0, 0, 32);   /* the night tiles all look black this small */
      b.style.cssText = 'display:flex;align-items:center;gap:8px;width:calc(50% - 2px);text-align:left;padding:4px 6px';
      b.appendChild(c); b.appendChild(h('span', { text: tileName(m, k) + (solid.indexOf(k) >= 0 && k !== '#' ? ' (blocks)' : '') }));
      return b;
    })));
    if (fixedArt(m)) el.appendChild(S.note('This place is one hand-made picture: a new tile works at once, but you only see it here, as a pale square, until Claude paints it in.'));
  }
  function adder(el, m) {
    var c = catalog()[m.kind], box, list = h('div', { 'class': 'st-list' });
    function fill() {
      list.textContent = '';
      Object.keys(c).filter(function (t) { return (kindName(t) + ' ' + t).toLowerCase().indexOf(find.toLowerCase()) >= 0; }).sort(function (a, b) { return kindName(a) < kindName(b) ? -1 : 1; })
        .forEach(function (t) { var twin = Object.keys(c).filter(function (o) { return kindName(o) === kindName(t); }).length > 1; list.appendChild(S.button(kindName(t) + (twin ? ' (' + t + ')' : ''), function () { addKind = t; S.refresh(); }, addKind === t)); });
    }
    box = h('input', { type: 'search', value: find, placeholder: 'find a kind', 'aria-label': 'find a kind', oninput: function () { find = box.value; fill(); } });
    el.appendChild(S.title(addKind && c[addKind] ? 'click where the ' + kindName(addKind) + ' goes' : 'what to add'));
    el.appendChild(box); el.appendChild(list); fill();
  }
  function options(m, e, k) {
    var c = catalog()[m.kind][e.t], f = c && c.f[k], o: any = Object.assign({}, f && f.all), d;
    if (k === 'to') NEU.engine.rooms.forEach(function (r) { o[r] = 1; });
    if (k === 'spawn') { o = {}; d = e.to && NEU.engine.def(e.to); Object.keys((d && d.spawns) || (f && f.all) || {}).forEach(function (r) { o[r] = 1; }); }
    if (k === 'look') Object.keys(NEU.engineLook.props).forEach(function (r) { o[r] = 1; });
    if (k === 'sheet') Object.keys(NEU.sheets || {}).forEach(function (r) { o[r] = 1; });
    return Object.keys(o).sort();
  }
  function field(m, q, k, type) {
    var e = q.e, v = e[k], label = FIELDS[k] || k, hint = FIELDS[k] && k !== 'x' && k !== 'y' ? null : k === 'x' || k === 'y' ? null : 'its name in the code', base = m.bases[q.key], el, id;
    function set(n) { var p: any = {}; p[k] = n; setEnt(q.key, p); if (k === 'to') S.refresh(); }
    if (base && !same(base[k], v)) hint = 'shipped: ' + (base[k] === undefined ? 'nothing' : typeof base[k] === 'string' ? base[k] : JSON.stringify(base[k]));
    if (type === 'boolean') return S.check(label, { get: function () { return v; }, set: function (n) { set(n || (base && base[k] === false) ? n : null); } }, hint);
    if (type === 'number') { el = h('input', { type: 'number', value: v == null ? '' : v, step: 'any', onchange: function () { if (el.value === '' && (k === 'x' || k === 'y')) return; set(el.value === '' ? null : Number(el.value)); } }); return S.row(label, el, hint); }
    if (type === 'list' && (v == null || v.every(function (s) { return typeof s === 'string'; }))) {
      el = h('textarea', { rows: Math.min(8, Math.max(3, (v || []).length + 1)), value: (v || []).join('\n'), onchange: function () { var n = el.value.split('\n').filter(function (s) { return s.trim(); }); set(n.length ? n : null); } });
      return S.row(label, el, hint || 'one row is one line of speech');
    }
    if (type === 'string') {
      id = 'stl-' + k; el = h('input', { value: v == null ? '' : v, list: id, onchange: function () { set(el.value === '' ? null : el.value); } });
      return S.row(label, h('span', {}, [el, h('datalist', { id: id }, options(m, e, k).map(function (o) { return h('option', { value: o }); }))]), hint);
    }
    el = h('textarea', { rows: 3, value: v == null ? '' : JSON.stringify(v), onchange: function () { try { set(el.value.trim() ? JSON.parse(el.value) : null); } catch (err) { S.say('that is not valid: ' + err.message, true); } } });
    return S.row(label, el, hint || 'written as code');
  }
  function inspector(el, m) {
    var q = selected(), e, c, code, more, was;
    if (!q) { el.appendChild(S.title('nothing selected')); el.appendChild(S.note('Violet boxes are things, yellow ones lead out, green ones are where you arrive. A dashed box is only there some of the time.')); return; }
    e = q.e;
    if (q.spawn) {
      el.appendChild(S.title('start point ' + q.spawn));
      el.appendChild(S.note(where(m, e.x, e.y)));
      if (m.kind === 'engine') el.appendChild(S.select('faces', { get: function () { return e.face || 'down'; }, set: function (n) { S.commit('spawn', [{ key: m.id + '/' + q.spawn, from: { x: e.x, y: e.y, face: e.face }, to: { x: e.x, y: e.y, face: n } }]); } }, ['down', 'up', 'left', 'right']));
      was = m.spawns[q.spawn];
      if (was.x !== e.x || was.y !== e.y || was.face !== e.face) el.appendChild(S.button('back to shipped', function () { S.commit('spawn', [{ key: m.id + '/' + q.spawn, from: copy(e), to: was }]); S.refresh(); }));
      return;
    }
    el.appendChild(S.title(kindName(e.t) + (short(e) !== kindName(e.t) ? ': ' + short(e) : '')));
    el.appendChild(S.note(where(m, e.x, e.y) + (kindName(e.t) !== e.t ? '. In the code: ' + e.t : '')));
    el.appendChild(h('div', { 'class': 'st-list' }, [S.button('double (D)', double), S.button('remove (Delete)', remove),
      m.bases[q.key] && (S.config.changes.ent || {})[m.id + '/' + q.key] ? S.button('back to shipped', function () { S.commit('ent', [{ key: m.id + '/' + q.key, from: recorded(m, q.key), to: identity(m.bases[q.key]) }]); S.refresh(); }) : null]));
    code = hasCode(e);
    if (code.length) el.appendChild(S.note('Has code (' + code.join(', ') + '): what it does stays as it is. To change that, leave a pin in the notes tab.'));
    Object.keys(e).forEach(function (k) { if (!HIDE.test(k) && typeof e[k] !== 'function' && e[k] !== undefined) el.appendChild(field(m, q, k, Array.isArray(e[k]) ? 'list' : e[k] === null ? 'string' : typeof e[k])); });
    c = catalog()[m.kind][e.t]; more = Object.keys((c && c.f) || {}).filter(function (k) { return e[k] === undefined && code.indexOf(k) < 0; });
    if (m.kind === 'engine' && e.solid === undefined && more.indexOf('solid') < 0) { more.push('solid'); }
    if (more.length) { el.appendChild(S.title('not set')); more.forEach(function (k) { el.appendChild(field(m, q, k, c.f[k] ? c.f[k].type : 'boolean')); }); }
  }
  function sizer(el, m) {
    var d = m.def;
    function one(label, i) {
      var box = h('input', { type: 'number', min: 4, max: 400, step: 1, value: [d.w, d.h][i], onchange: function () {
        var n = Math.round(Number(box.value)), from = [d.w, d.h], to = from.slice();
        if (!(n >= 4 && n <= 400)) { box.value = from[i]; S.say('between 4 and 400 tiles', true); return; }
        to[i] = n; S.commit('size', [{ key: m.id, from: from, to: to }]); S.refresh();
      } });
      return S.row(label, box, 'shipped: ' + [m.w, m.h][i]);
    }
    el.appendChild(S.title('room size'));
    el.appendChild(one('tiles across', 0)); el.appendChild(one('tiles down', 1));
    el.appendChild(S.note('Grows and shrinks on the right and at the bottom. New tiles are wall.'));
  }
})();
