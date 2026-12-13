/* save.js — the file.
   ───────────────────────────────────────────────────────────────────
   Act IV is several hours long. Without this it is unfinishable by
   anyone who closes a tab, which is everyone.

   Four decisions worth writing down:

   1. VERSIONED FROM v1, WITH A MIGRATION HOOK THAT DOES NOTHING YET.
      Adding versioning after the first schema change is too late by
      definition — the change is the thing that needed it. `migrate()`
      is a no-op today and costs eight lines; the alternative is
      wiping every save the first time a field moves.

   2. A CORRUPT SAVE IS NEVER SILENTLY DISCARDED. It gets quarantined
      to a `.bad` key and the player is told. Losing three hours to a
      JSON parse error with no explanation is the worst thing this
      file could do.

   3. WRITES ARE COALESCED. Autosave fires on every room transition
      and every objective tick, which during a cutscene can be four
      times a second. localStorage writes are synchronous and block
      the main thread, so they are debounced to one per 400ms with a
      guaranteed flush on page hide.

   4. NO EXCEPTIONS ESCAPE. Private browsing, a full quota and
      disabled site data all throw from localStorage. Every entry
      point is wrapped: the game keeps running from the in-memory
      copy and says so once, rather than dying at a save point.     */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  function dbgEco(kind, msg) { try { if (NEU.debugger && NEU.debugger.log) NEU.debugger.log(kind, msg); else if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) NEU.settings.debug.log(kind, msg); } catch (e) {} }
  var coinPend = 0, coinN = 0;
  function coinLog(delta, total, force) { coinPend += delta; coinN++; if (force || Math.abs(coinPend) >= 10 || coinN >= 10) { dbgEco('economy', 'coins ' + (coinPend > 0 ? '+' : '') + coinPend + ' x' + coinN + ' total=' + total); coinPend = 0; coinN = 0; } }

  var KEY = 'neu.save.v1';
  var BAD = 'neu.save.bad';
  var BAK = 'neu.save.bak';
  var VERSION = 4;
  var DEFAULT_EQUIP = { melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' };

  /* The in-memory copy is the truth while playing. localStorage is a
     mirror of it, not the other way round — so a storage failure
     degrades to "this session works, it just won't persist". */
  var mem: any = blank();
  var ok = true;            // is storage usable at all
  var warned = false;
  var dirty = false, timer = null;
  var lastRaw = null, lastRawValid = false, lastStamp = 0;   /* our own last KEY write, for the stamp check in flush() */
  var playPending = 0;   /* engine seconds not yet folded into mem.flags.t_play */
  var sessSec = 0;         /* engine seconds this page session (the pause clock) */
  var lastDropped: any = { room: 0, spawn: 0, equip: 0, items: 0, total: 0 };   /* P1-4: entries validate() dropped from the last load */
  var staleEl: any = null;   /* P1-5: the persistent stale-tab banner, once built */

  function blank() {
    return { v: VERSION, act: 3, room: null, spawn: null,
             flags: {}, items: [], coins: 0, counts: {}, equip: Object.assign({}, DEFAULT_EQUIP),
             quest: { done: {}, counts: {} },
             quiz: null, best: {}, stamp: 0 };
  }

  function isDefault(item) {
    var slot;
    for (slot in DEFAULT_EQUIP) if (DEFAULT_EQUIP[slot] === item) return true;
    return false;
  }

  /* Merge defaults so partial/old saves never crash downstream code. */
  function normalise(s) {
    if (!s || typeof s !== 'object') s = blank();
    if (typeof s.v !== 'number' || isNaN(s.v)) s.v = VERSION;
    if (typeof s.act !== 'number') s.act = 3;
    if (s.room === undefined) s.room = null;
    if (s.spawn === undefined) s.spawn = null;
    if (!s.flags || typeof s.flags !== 'object') s.flags = {};
    if (!Array.isArray(s.items)) s.items = [];
    if (typeof s.coins !== 'number' || !isFinite(s.coins)) s.coins = 0;
    if (!s.counts || typeof s.counts !== 'object') s.counts = {};
    if (!s.equip || typeof s.equip !== 'object') s.equip = {};
    var slot;
    for (slot in DEFAULT_EQUIP) if (typeof s.equip[slot] !== 'string') s.equip[slot] = DEFAULT_EQUIP[slot];
    if (!s.quest || typeof s.quest !== 'object') s.quest = { done: {}, counts: {} };
    if (!s.quest.done || typeof s.quest.done !== 'object') s.quest.done = {};
    if (!s.quest.counts || typeof s.quest.counts !== 'object') s.quest.counts = {};
    if (s.quiz !== null && (typeof s.quiz !== 'object' || !s.quiz)) s.quiz = null;
    if (!s.best || typeof s.best !== 'object') s.best = {};
    if (typeof s.stamp !== 'number' || !isFinite(s.stamp)) s.stamp = 0;
    var out: any = {
      v: s.v, act: s.act, room: s.room, spawn: s.spawn,
      flags: Object.assign({}, s.flags),
      items: s.items.slice(),
      coins: Math.max(0, s.coins),
      counts: Object.assign({}, s.counts),
      equip: Object.assign({}, DEFAULT_EQUIP, s.equip),
      quest: { done: Object.assign({}, s.quest.done), counts: Object.assign({}, s.quest.counts) },
      quiz: s.quiz ? Object.assign({}, s.quiz) : null,
      best: Object.assign({}, s.best),
      stamp: s.stamp
    };
    if (!(s as any)._val) {   /* restoreSnapshot()->apply() normalises twice; the second pass must not zero the dropped report */
      validate(out);
      try { Object.defineProperty(out, '_val', { value: true }); } catch (e) {}
    }
    return out;
  }

  /* P1-4: check a normalised save against the registries that exist yet.
     A registry that has not loaded (rooms at boot, items in a fixture boot)
     skips its check instead of dropping everything. Drops reset to the
     safe value (no room -> act4 opens HOME; default equip) and are counted
     in lastDropped, surfaced by importJSON and NEU.save.dropped(). */
  function validate(s: any) {
    var d: any = { room: 0, spawn: 0, equip: 0, items: 0, total: 0 };
    var haveItems = !!(NEU.items && NEU.items.get);
    if (haveItems) {
      var clean: any[] = [], seen: any = {}, i: any, id: any;
      for (i = 0; i < s.items.length; i++) {
        id = s.items[i];
        if (typeof id !== 'string' || !NEU.items.get(id) || seen[id]) { d.items++; continue; }
        seen[id] = true; clean.push(id);
      }
      s.items = clean;
      for (id in s.counts) {
        if (!Object.prototype.hasOwnProperty.call(s.counts, id)) continue;
        var n = Number(s.counts[id]);
        if (!NEU.items.get(id) || !isFinite(n) || n < 0) { delete s.counts[id]; d.items++; continue; }
        s.counts[id] = Math.floor(n);
        if (s.items.indexOf(id) < 0 && s.counts[id] > 0) s.items.push(id);
      }
      var KIND: any = { melee: 'melee', ranged: 'ranged', spell1: 'spell', spell2: 'spell' };
      for (id in KIND) {
        if (!Object.prototype.hasOwnProperty.call(KIND, id)) continue;
        var want = s.equip[id], def: any = typeof want === 'string' ? NEU.items.get(want) : null;
        var owned = want === DEFAULT_EQUIP[id] || s.items.indexOf(want) >= 0;
        if (!def || def.kind !== KIND[id] || !owned) { s.equip[id] = DEFAULT_EQUIP[id]; d.equip++; }
      }
    }
    var rooms: any = NEU.engine && NEU.engine.rooms;
    if (Array.isArray(rooms) && rooms.length) {
      if (s.room !== null && s.room !== undefined && (typeof s.room !== 'string' || rooms.indexOf(s.room) < 0)) {
        s.room = null; s.spawn = null; d.room++;
      } else if (s.spawn !== null && s.spawn !== undefined) {
        var dbg: any = NEU.engine.debug;
        var okSpawn = typeof s.spawn === 'string' && s.spawn.length > 0 &&
          (!dbg || typeof dbg.spawnOk !== 'function' || dbg.spawnOk(s.room, s.spawn));
        if (!okSpawn) { s.spawn = null; d.spawn++; }
      }
    } else if (s.spawn !== null && s.spawn !== undefined && typeof s.spawn !== 'string') {
      s.spawn = null; d.spawn++;
    }
    d.total = d.room + d.spawn + d.equip + d.items;
    lastDropped = d;
    if (d.total > 0) warn('some saved entries did not match this version and were dropped (' + d.total + ').');
    return d;
  }

  /* P1-5: a stale tab keeps its session but must never overwrite newer
     progress. The one-line talk warning scrolled away; this banner stays
     until the page reloads, and every later flush re-shows it. */
  function staleBanner() {
    if (staleEl && staleEl.parentNode) return staleEl;
    if (!document.body) return null;
    staleEl = document.createElement('div');
    staleEl.id = 'saveStale';
    staleEl.setAttribute('role', 'alert');
    staleEl.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:96;' +
      'font:400 16px/1.3 var(--font, monospace);color:#FFFFFF;background:#170D1F;' +
      'border:3px solid #B892FF;padding:16px 24px;max-width:90vw;text-align:center';
    staleEl.appendChild(document.createTextNode('this game is open in another tab with newer progress. '));
    var btn: any = document.createElement('button');
    btn.type = 'button'; btn.textContent = 'reload';
    btn.style.cssText = 'font:inherit;color:inherit;background:none;border:1px solid #B892FF;padding:0 8px;cursor:pointer';
    btn.addEventListener('click', function () { window.location.reload(); });
    staleEl.appendChild(btn);
    document.body.appendChild(staleEl);
    return staleEl;
  }

  function store() {
    /* Touching localStorage at all throws in some privacy modes, so
       even the existence check is guarded. */
    try { return window.localStorage; } catch (e) { return null; }
  }

  function warn(msg) {
    if (warned) return;
    warned = true;
    if (NEU.talk) NEU.talk([msg], 'narr');
    else if (window.console) console.warn('[save] ' + msg);
  }

  /* Optional debug hooks: the debugger is a separate module, so every
     call is guarded and none may change save behaviour. Counts and keys
     only here: a flag can hold a secret and its value never leaves. */
  function dbg(kind, msg) {
    try { if (NEU.debugger && NEU.debugger.log) NEU.debugger.log(kind, msg); } catch (e) {}
  }
  function dbgTransition(why) {
    try { if (NEU.debugger && NEU.debugger.transition) NEU.debugger.transition(why); } catch (e) {}
  }
  function flagCount(f) {
    var n = 0, k;
    for (k in f) if (Object.prototype.hasOwnProperty.call(f, k)) n++;
    return n;
  }
  /* How many room/spawn/equip fields normalise() had to repair. */
  function validationDetail(raw, out) {
    var s = raw && typeof raw === 'object' ? raw : {}, d = { room: 0, spawn: 0, equip: 0 }, eq = s.equip && typeof s.equip === 'object' ? s.equip : {}, slot;
    if (s.room !== out.room) d.room++;
    if (s.spawn !== out.spawn) d.spawn++;
    for (slot in DEFAULT_EQUIP) if (eq[slot] !== out.equip[slot]) d.equip++;
    return d;
  }
  function snapLite(s) {
    return { room: s && s.room, spawn: s && s.spawn, equip: s && s.equip && typeof s.equip === 'object' ? Object.assign({}, s.equip) : s && s.equip };
  }
  function validationChanges(raw, out) {
    var d = validationDetail(raw, out);
    return 'validationChanges=' + (d.room + d.spawn + d.equip) + ' room=' + d.room + ' spawn=' + d.spawn + ' equip=' + d.equip;
  }

  /* ── migration ──────────────────────────────────────────────────
     Runs oldest-first so a v1 file can climb to v3 through every step
     rather than needing an N×N table of direct conversions. */
  var STEPS = {
    /* 1: remap old rank names (S+..D-) to Deltarune ranks (T..Z). */
    1: function (s) {
      var MAP = {
        'S+': 'T', 'S': 'S', 'A+': 'A', 'A': 'A\u2013',
        'B+': 'B', 'B': 'B\u2013', 'C': 'C', 'D': 'C\u2013', 'D-': 'Z'
      };
      if (s.flags) {
        /* Translate from a snapshot, then swap the whole set. Renaming in
           place collided: A+ became A, and then A's own rename to A–
           deleted the A it had just been given — every A+ and B+ holder
           lost a door. fixes23 has the fixture that caught it. */
        var moved = {}, k;
        for (k in s.flags) {
          if (k.slice(0, 5) !== 'rank:') continue;
          var name = k.slice(5), to = MAP[name] ? 'rank:' + MAP[name] : k;
          moved[to] = moved[to] || s.flags[k];
        }
        for (k in s.flags) if (k.slice(0, 5) === 'rank:') delete s.flags[k];
        for (k in moved) s.flags[k] = moved[k];
      }
      if (s.quiz && s.quiz.rank && MAP[s.quiz.rank]) s.quiz.rank = MAP[s.quiz.rank];
      if (s.flags && s.flags.quiz_rank && MAP[s.flags.quiz_rank])
        s.flags.quiz_rank = MAP[s.flags.quiz_rank];
      s.v = 2;
      return s;
    },
    2: function (s) {
      /* Add the item fields to a snapshot; the parsed save remains intact. */
      var next = Object.assign({}, s);
      next.coins = typeof s.coins === 'number' && isFinite(s.coins) ? Math.max(0, s.coins) : 0;
      next.counts = s.counts && typeof s.counts === 'object' ? Object.assign({}, s.counts) : {};
      next.equip = Object.assign({}, DEFAULT_EQUIP, s.equip && typeof s.equip === 'object' ? s.equip : {});
      next.v = 3;
      return next;
    },
    3: function (s) {
      /* The house is one room now (e_home, areas e_bed/e_hall/e_den/
         e_study/e_shop). Old saves keep their place: the area spawn
         nearest to where they stood. */
      var MAP = {
        e6_room: ['e_home', 'bed'],
        e1_hall: ['e_home', 'front'], e2_hall: ['e_home', 'front'],
        e7_nook: ['e_home', 'front'], e8_larder: ['e_home', 'front'], e9_cellar: ['e_home', 'front'],
        e4_corridor: ['e_home', 'den'],
        z0_workshop: ['e_home', 'lift']
      };
      if (s.room === 'e3_hall') { s.room = 'e_home'; s.spawn = s.spawn === 'dad' ? 'study' : 'front'; }
      else if (s.room === 'e5_dad') {
        s.room = 'e_home';
        s.spawn = s.spawn === 'from_wex_lab_01' ? 'from_wex_lab_01' : 'study';
      }
      else if (MAP[s.room]) { s.spawn = MAP[s.room][1]; s.room = MAP[s.room][0]; }
      /* dad's card armed his door even before the slot existed in the hall */
      if (Array.isArray(s.items) && s.items.indexOf('dad_card') >= 0) (s.flags = s.flags || {}).dad_door = 1;
      s.v = 4;
      return s;
    }
  };

  function migrate(s) {
    /* Migration steps receive a private snapshot, never the parsed object. */
    s = Object.assign({}, s);
    s.flags = Object.assign({}, s.flags || {});
    s.quiz = s.quiz && typeof s.quiz === 'object' ? Object.assign({}, s.quiz) : s.quiz;
    var guard = 0;
    while (s.v < VERSION && guard++ < 50) {
      var step = STEPS[s.v];
      if (!step) { s.v = VERSION; break; }   // no path: accept as-is
      s = step(s);
    }
    return s;
  }

  /* ── read ───────────────────────────────────────────────────────*/
  function read() {
    var st = store();
    if (!st) { ok = false; return null; }
    var raw;
    try { raw = st.getItem(KEY); } catch (e) { ok = false; return null; }
    if (!raw) return null;

    var s;
    try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!validVersion(s)) {
      /* Quarantine rather than delete. If someone ever asks "where did
         my file go", the answer is a key away. */
      /* A second corrupt save gets its own key, so the first copy stays. */
      try { st.setItem(st.getItem(BAD) === null ? BAD : BAD + '.' + Date.now(), raw); st.removeItem(KEY); } catch (e2) {}
      dbg('save', 'read: corrupt file quarantined');
      try {
        var backup = JSON.parse(st.getItem(BAK));
        if (validVersion(backup)) {
          warn('your save file was unreadable. the last good copy was restored.');
          dbg('save', 'read: backup restored');
          return normalise(migrate(backup));
        }
      } catch (e3) {}
      warn("your save file was unreadable. starting fresh.");
      dbg('save', 'read: corrupt file, no backup');
      return null;
    }
    var migrated = migrate(s), before = snapLite(migrated), out = normalise(migrated);
    dbg('save', 'read v' + s.v + '->v' + out.v + ' ' + validationChanges(before, out) + ' flags=' + flagCount(out.flags) + ' items=' + out.items.length);
    return out;
  }

  /* ── write ──────────────────────────────────────────────────────*/
  function foldPlay() {
    if (playPending > 0) { mem.flags.t_play = (Number(mem.flags.t_play) || 0) + playPending; playPending = 0; }
  }

  function flush() {
    clearTimeout(timer); timer = null;
    if (!dirty && playPending <= 0) return;
    /* dirty clears only after a successful write below: clearing it here
       dropped the change for good when the stamp check aborted or the
       store was unreachable, so no later flush (pagehide included) retried. */
    var st = store();
    if (!st) { ok = false; dbg('save', 'flush skipped: storage unavailable'); return; }
    /* Another tab saved after this one loaded, so its file is newer than
       our copy. Writing ours would silently throw its progress away. */
    var previous = null, prevValid = false;
    try {
      previous = st.getItem(KEY);
      var theirStamp = 0;
      if (previous !== null && previous === lastRaw) {
        /* Our own last write: its stamp and validity are already known,
           so the parse that used to run on every flush buys nothing. */
        prevValid = lastRawValid; theirStamp = lastStamp;
      } else {
        var theirs = JSON.parse(previous);
        prevValid = validVersion(theirs);
        theirStamp = theirs && typeof theirs.stamp === 'number' && isFinite(theirs.stamp) ? theirs.stamp : 0;
      }
      if (theirStamp > (mem.stamp || 0)) {
        warn('this game is open in another tab, which has newer progress. reload to save here.');
        dbg('save', 'flush blocked: newer save in another tab');
        dbgTransition('save-stale-tab');
        staleBanner();   /* P1-5: persistent, and re-shown on every later flush/transition */
        return;
      }
    } catch (e0) {}
    foldPlay();
    mem.stamp = Math.max(Date.now(), (mem.stamp || 0) + 1);
    try {
      if (prevValid) {
        /* A full backup quota must not prevent an autosave that still fits. */
        try { st.setItem(BAK, previous); } catch (backupError) {}
      }
      var raw = JSON.stringify(mem);
      st.setItem(KEY, raw);
      dirty = false;
      lastRaw = raw; lastRawValid = validVersion(mem); lastStamp = mem.stamp;
      ok = true;
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('save', 'flush ok ' + JSON.stringify(mem).length + 'B room=' + (mem.room || '-'));
      dbg('save', 'flush ok ' + raw.length + 'B flags=' + flagCount(mem.flags) + ' items=' + mem.items.length + ' stamp=' + mem.stamp);
      dbgTransition('save-flush');
    } catch (e) {
      ok = false;
      dirty = true;   // keep the change: the next flush retries it
      warn("couldn't save — storage is full or blocked. this session still works.");
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('save', 'flush FAILED ' + (e && e.message), e && e.stack);
      dbg('save', 'flush FAILED ' + (e && e.message));
      dbgTransition('save-flush-failed');
    }
  }

  function write(now?) {
    dirty = true;
    if (now) { flush(); return; }
    if (timer) return;                       // already scheduled
    timer = setTimeout(flush, 400);
  }

  /* A tab being hidden is the last reliable moment to persist —
     'beforeunload' does not fire on mobile. Both are registered
     because neither alone covers every browser. */
  addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush();
  });
  /* P1-5: another tab's write lands here as a storage event; warn at once
     instead of waiting for this tab's next flush (e.g. a room transition). */
  addEventListener('storage', function (e: any) {
    if (!e || e.key !== KEY || !e.newValue) return;
    try {
      var theirs: any = JSON.parse(e.newValue);
      var st = theirs && typeof theirs.stamp === 'number' && isFinite(theirs.stamp) ? theirs.stamp : 0;
      if (st > (mem.stamp || 0)) staleBanner();
    } catch (err) {}
  });
  addEventListener('pagehide', flush);
  addEventListener('beforeunload', flush);
  addEventListener('blur', flush);

  function validVersion(s) {
    return s && typeof s === 'object' && !Array.isArray(s) &&
      typeof s.v === 'number' && Math.floor(s.v) === s.v && s.v >= 1 && s.v <= VERSION;
  }

  function slotKey(n) {
    return n === 1 || n === 2 || n === 3 ? 'neu.save.slot.' + n : null;
  }

  function slot(n, load?) {
    var card: any = { n: n, empty: false, ok: false, meta: null };
    try {
      var raw = store().getItem(slotKey(n));
      if (raw === null) { card.empty = true; card.ok = true; return card; }
      var saved = JSON.parse(raw);
      if (validVersion(saved) && validVersion(saved.data) && saved.meta) {
        card.meta = saved.meta; card.ok = true;
        if (load) card.data = saved.data;
      }
    } catch (e) {}
    return card;
  }

  function restoreSnapshot(s) {
    var mig = migrate(s), before = snapLite(mig), data = normalise(mig);
    dbg('save', 'restore ' + validationChanges(before, data));
    /* A deliberate load replaces the current file, including an older slot. */
    var stored;
    try { stored = JSON.parse(store().getItem(KEY)); } catch (e) {}
    data.stamp = stored && typeof stored.stamp === 'number' ? stored.stamp : 0;
    NEU.save.apply(data);
  }

  /* ── the public surface ─────────────────────────────────────────*/
  NEU.save = {
    get data() { return mem; },
    get usable() { return ok; },

    slots: function () { return [slot(1), slot(2), slot(3)]; },
    saveSlot: function (n) {
      var key = slotKey(n);
      if (!key) return false;
      NEU.save.capture();
      var prog = NEU.quest && NEU.quest.progress ? NEU.quest.progress() : null;
      var meta = { group: mem.flags.a1_seen ? 'act IV' : 'acts I-III',
        done: prog ? prog.done : Object.keys(mem.quest.done).length,
        total: prog ? prog.total : 0, pct: prog ? prog.pct : 0,
        diff: NEU.diff ? NEU.diff.name() : 'Medium',
        t_play: NEU.save.playtime(), saved: Date.now() };
      dbg('save', 'slot ' + n + ' saved pct=' + meta.pct + ' done=' + meta.done + '/' + meta.total);
      try { store().setItem(key, JSON.stringify({ v: VERSION, data: mem, meta: meta })); }
      catch (e) { dbg('save', 'slot ' + n + ' save FAILED'); warn("couldn't save this slot. storage is full or blocked."); return false; }
      return true;
    },
    loadSlot: function (n) {
      if (!slotKey(n)) return false;
      var s = slot(n, true);
      if (!s.data) { dbg('save', 'slot ' + n + ' load rejected'); return false; }
      dbg('save', 'slot ' + n + ' loaded');
      restoreSnapshot(s.data);
      dbgTransition('save-slot-load');
      return true;
    },
    deleteSlot: function (n) {
      if (!slotKey(n)) return false;
      try { store().removeItem(slotKey(n)); dbg('save', 'slot ' + n + ' deleted'); return true; } catch (e) { return false; }
    },
    exportJSON: function () {
      NEU.save.capture();
      var text = NEU.save.serialise();
      dbg('save', 'export items=' + mem.items.length + ' flags=' + flagCount(mem.flags) + ' counts=' + Object.keys(mem.counts).length + ' bytes=' + text.length);
      return text;
    },
    importJSON: function (text) {
      if (typeof text !== 'string' || text.length > 262144) { dbg('save', 'import rejected: invalid file size'); return { ok: false, why: 'invalid file size' }; }
      var s;
      try {
        s = JSON.parse(text, function (k, value) { return k === '__proto__' ? undefined : value; });
      } catch (e) { dbg('save', 'import rejected: unreadable JSON'); return { ok: false, why: 'unreadable JSON' }; }
      if (!validVersion(s)) { dbg('save', 'import rejected: ' + (s && s.v > VERSION ? 'newer save version' : 'invalid save version')); return { ok: false, why: s && s.v > VERSION ? 'newer save version' : 'invalid save version' }; }
      restoreSnapshot(s);
      dbg('save', 'import ok items=' + mem.items.length + ' flags=' + flagCount(mem.flags) + ' counts=' + Object.keys(mem.counts).length + ' droppedItems=' + Math.max(0, (Array.isArray(s.items) ? s.items.length : 0) - mem.items.length) + ' droppedFlags=' + Math.max(0, flagCount(s.flags) - flagCount(mem.flags)));
      return { ok: true, why: '', dropped: lastDropped };   /* P1-4 dropped-count report */
    },
    newGame: function () {
      var next = blank();
      next.stamp = mem.stamp;
      Object.keys(mem.flags).forEach(function (k) {
        /* bossIndicators is a setting that predates the opt_ prefix; dropping
           it here silently turned telegraph warnings back on for a new game. */
        if (k.indexOf('opt_') === 0 || k.indexOf('meta_') === 0 || k.indexOf('clear:') === 0 || k === 'bossIndicators') next.flags[k] = mem.flags[k];   /* P1-2: records (meta_*, clear:<tier>) survive newGame */
      });
      if ('bossIndicators' in mem.flags) next.flags['bossIndicators'] = mem.flags['bossIndicators'];   /* the one option not named opt_ (settings K_BOSSIND) */
      dbg('save', 'newGame');
      var fresh = NEU.save.apply(next);
      dbgTransition('save-new-game');
      return fresh;
    },
    dropped: function () { return lastDropped; },   /* P1-4: what validate() dropped from the last load */
    playtime: function () { return Math.max(0, (Number(mem.flags.t_play) || 0) + playPending); },
    sessionPlaytime: function () { return Math.max(0, sessSec); },

    /* Pulls the live state out of quest.js rather than keeping a
       second copy — one source of truth is the rule that keeps this
       codebase debuggable at four times the size. */
    capture: function () {
      if (NEU.quest && NEU.quest.snapshot) mem.quest = NEU.quest.snapshot();
      if (NEU.engine && NEU.engine.where) {
        var w = NEU.engine.where();
        if (w) { mem.room = w.room; mem.spawn = w.spawn; }
      }
      foldPlay();
      dbg('save', 'capture room=' + (mem.room || '-') + ' items=' + mem.items.length + ' flags=' + flagCount(mem.flags));
      write();
      return mem;
    },

    flag: function (k, v) {
      if (arguments.length === 1) return mem.flags[k];
      mem.flags[k] = v; write(); return v;
    },
    flagged: function (k) { return !!mem.flags[k]; },

    coins: function () { return mem.coins; },
    addCoins: function (n) {
      n = Number(n);
      if (!isFinite(n)) n = 0;
      var before = mem.coins;
      mem.coins = Math.max(0, mem.coins + n);
      write();
      if (mem.coins !== before) coinLog(mem.coins - before, mem.coins, false);
      return mem.coins;
    },
    spend: function (n) {
      n = Number(n);
      if (!isFinite(n) || n < 0 || mem.coins < n) return false;
      mem.coins -= n;
      write();
      if (n > 0) coinLog(-n, mem.coins, true);
      return true;
    },
    count: function (item) {
      var n = Number(mem.counts[item]) || 0;
      if (NEU.items && NEU.items.get) {
        var def = NEU.items.get(item);
        if (def && def.kind === 'heal' && n === 0 && mem.items.indexOf(item) >= 0) return 1;
      }
      return n || (mem.items.indexOf(item) >= 0 ? 1 : 0);
    },

    give: function (item) {
      var def = NEU.items && NEU.items.get ? NEU.items.get(item) : null;
      if (def && def.kind === 'heal') {
        mem.counts[item] = NEU.save.count(item) + 1;
        if (mem.items.indexOf(item) < 0) mem.items.push(item);
        write();
        dbgEco('economy', 'give ' + item + ' x' + mem.counts[item]);
      } else if (mem.items.indexOf(item) < 0) { mem.items.push(item); write(); dbgEco('economy', 'give ' + item); }
    },
    take: function (item) {
      var def = NEU.items && NEU.items.get ? NEU.items.get(item) : null;
      if (def && def.kind === 'heal') {
        var left = NEU.save.count(item);
        if (left > 0) {
          mem.counts[item] = left - 1;
          if (!mem.counts[item]) {
            delete mem.counts[item];
            var hi = mem.items.indexOf(item);
            if (hi >= 0) mem.items.splice(hi, 1);
          }
          write();
          dbgEco('economy', 'take ' + item + ' left=' + (mem.counts[item] || 0));
        }
        return;
      }
      var i = mem.items.indexOf(item);
      if (i >= 0) { mem.items.splice(i, 1); write(); dbgEco('economy', 'take ' + item); }
    },
    has: function (item) { return NEU.save.count(item) > 0 || isDefault(item); },
    items: function () { return mem.items.slice(); },
    equip: function (slot, item) {
      var kind = slot === 'melee' ? 'melee' : slot === 'ranged' ? 'ranged' :
        slot === 'spell1' || slot === 'spell2' ? 'spell' : null;
      var def = NEU.items && NEU.items.get ? NEU.items.get(item) : null;
      if (!kind || !def || def.kind !== kind || (!isDefault(item) && !NEU.save.has(item))) return false;
      var prev = mem.equip[slot] || DEFAULT_EQUIP[slot] || '-';
      mem.equip[slot] = item;
      write();
      if (prev !== item) dbgEco('economy', 'equip ' + slot + ' ' + prev + '->' + item);
      return true;
    },
    equipped: function (slot) { return mem.equip[slot] || DEFAULT_EQUIP[slot] || null; },

    /* Endless-mode personal bests. Only ever moves up. */
    best: function (game, score) {
      if (arguments.length === 1) return mem.best[game] || 0;
      if (score > (mem.best[game] || 0)) { mem.best[game] = score; write(); }
      return mem.best[game];
    },

    /* Called once at boot. Returns the loaded file, or null if there
       was nothing to load. Does NOT apply it — the caller decides,
       because "continue or start over" is the player's choice. */
    load: function () {
      var s = read();
      if (!s) return null;
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('save', 'load v' + s.v + ' room=' + (s.room || '-'));
      return s;
    },

    /* Apply a loaded file to the live game. */
    apply: function (s) {
      var before = snapLite(s), next = normalise(s), changed = validationChanges(before, next);
      mem = next; playPending = 0;
      if (NEU.quest && NEU.quest.restore) NEU.quest.restore(mem.quest);
      if (NEU.settings && NEU.settings.apply) NEU.settings.apply();
      write(true);
      if (NEU.settings && NEU.settings.debug) { NEU.settings.debug.log('save', 'apply v' + mem.v + ' room=' + (mem.room || '-')); NEU.settings.debug.transition('save'); }
      dbg('save', 'apply v' + mem.v + ' ' + changed + ' items=' + mem.items.length + ' flags=' + flagCount(mem.flags));
      dbgTransition('save-apply');
      return mem;
    },

    wipe: function () {
      clearTimeout(timer); timer = null; dirty = false; playPending = 0; sessSec = 0;
      lastRaw = null; lastRawValid = false; lastStamp = 0;
      mem = blank();
      var st = store();
      try { if (st) { st.removeItem(KEY); st.removeItem(BAK); } } catch (e) {}   /* a stale backup would resurrect the wiped save after one corrupt write */
      if (NEU.quest && NEU.quest.reset) NEU.quest.reset();
      if (NEU.settings && NEU.settings.apply) NEU.settings.apply();
      dbg('save', 'wipe');
      dbgTransition('save-wipe');
      return mem;
    },

    /* Used by the tests: serialise, forget, restore, compare. */
    serialise: function () { foldPlay(); return JSON.stringify(mem); },
    deserialise: function (json) {
      var s;
      try { s = JSON.parse(json); } catch (e) { dbg('save', 'deserialise failed'); if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('save', 'deserialise failed', e && e.stack); return null; }
      if (!validVersion(s)) { dbg('save', 'deserialise rejected: invalid version'); if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('save', 'deserialise rejected: invalid version'); return null; }
      return NEU.save.apply(migrate(s));
    },

    flush: flush,
    VERSION: VERSION
  };

  /* ── boot: bring the file back ───────────────────────────────────
     The file is only useful if something reads it, and nothing did —
     the resume logic in act4.js reads mem.room, but mem started blank
     on every load, so closing the tab quietly ended the game. Run at
     load time, before anything asks. `read` returns a migrated copy
     and `write(true)` flushes the migration back, so this is also
     where an old-version file climbs to the current schema. */
  (function () {
    var s = read();
    if (!s) return;
    mem = normalise(s);
    if (NEU.quest && NEU.quest.restore) NEU.quest.restore(mem.quest);
    write(true);
  })();
  setInterval(function () {
    if (NEU.engine && NEU.engine.running && document.visibilityState !== 'hidden') {
      playPending++; sessSec++;   /* folded into mem at the next real flush: a full sync write a second just for the clock bought nothing */
    }
  }, 1000);
})();
