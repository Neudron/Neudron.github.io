/* touch.js — zero-porting context-adaptive virtual controller for mobile.
   ───────────────────────────────────────────────────────────────────
   Drives the entire game through NEU.keys.emitDef (the same synthetic
   KeyboardEvent door gamepad polling uses), so every scene, boss,
   platformer, menu, and minigame works on phones and tablets without
   rewriting a single scene.

   Auto-enables on touch devices (pointer: coarse / maxTouchPoints /
   first touch), stays out of the way on the landing page as a small
   corner dock, and adapts its buttons automatically to the active
   NEU.kernel scene (8-way thumbstick or slide D-pad, 4-lane multi-touch
   bar for rhythm, jump/dash/grab for platformer, fire/dash/focus/menu
   for bosses, A/B/C/D for quiz, Shift latch lock for two-thumb play). */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  var K_MODE    = 'opt_touch';        /* 'auto' | 'on' | 'off' */
  var K_LAYOUT  = 'opt_touchLayout';  /* 'stick' | 'dpad' */
  var K_SIZE    = 'opt_touchSize';    /* 's' | 'm' | 'l' */
  var K_OPACITY = 'opt_touchOpacity'; /* 'low' | 'mid' | 'high' */

  var BOSS_SCENES = { bullet: 1, polt: 1, scal: 1, exo: 1, draedon: 1, craft: 1 };
  var PLAT_SCENES = { plat: 1, cel: 1, bolt: 1 };
  var MENU_SCENES = { deck: 1, snail: 1, cards: 1, note: 1, photo: 1, chair: 1, finale: 1 };
  var SHIFT_CTXS  = { overworld: 1, plat: 1, boss: 1, 'rhythm-dodge': 1 };

  var SLOTS = {
    overworld: {
      a: { key: 'z',     label: 'ACT',  sub: 'Z' },
      b: { key: 'x',     label: 'SKIP', sub: 'X' },
      x: { key: 'Shift', label: 'RUN',  sub: '⇧' },
      y: { key: 'c',     label: 'BAG',  sub: 'C' }
    },
    boss: {
      a: { key: 'z',     label: 'FIRE',  sub: 'Z' },
      b: { key: 'x',     label: 'DASH',  sub: 'X' },
      x: { key: 'Shift', label: 'FOCUS', sub: '⇧' },
      y: { key: 'c',     label: 'MENU',  sub: 'C' }
    },
    plat: {
      a: { key: ' ',     label: 'JUMP', sub: '⎵' },
      b: { key: 'x',     label: 'DASH', sub: 'X' },
      x: { key: 'Shift', label: 'GRAB', sub: '⇧' },
      y: { key: 'z',     label: 'HIT',  sub: 'Z' }
    },
    'rhythm-dodge': {
      a: { key: 'x',     label: 'DASH',  sub: 'X' },
      b: { key: 'Shift', label: 'FOCUS', sub: '⇧' },
      x: { key: 'z',     label: 'OK',    sub: 'Z' },
      y: { key: 'c',     label: 'CAST',  sub: 'C' }
    },
    quiz: {
      a: { key: '1', label: 'A', sub: '1' },
      b: { key: '2', label: 'B', sub: '2' },
      x: { key: '3', label: 'C', sub: '3' },
      y: { key: '4', label: 'D', sub: '4' }
    },
    photo: {
      a: { key: 'p',      label: 'SAVE', sub: 'P' },
      b: { key: 'Escape', label: 'EXIT', sub: 'ESC' },
      x: { key: '+',      label: 'IN',   sub: '+' },
      y: { key: '-',      label: 'OUT',  sub: '-' }
    },
    menu: {
      a: { key: 'z', label: 'OK',   sub: 'Z' },
      b: { key: 'x', label: 'BACK', sub: 'X' },
      x: null,
      y: null
    },
    talk: {
      a: { key: 'z', label: 'NEXT', sub: 'Z' },
      b: { key: 'x', label: 'SKIP', sub: 'X' },
      x: null,
      y: null
    },
    'rhythm-lanes': {
      a: null, b: null, x: null, y: null
    }
  };

  var EXTRA_KEYS = [
    { key: 'e',      label: 'E · USE' },
    { key: 'u',      label: 'U · UNDO' },
    { key: 'r',      label: 'R · RST' },
    { key: 'v',      label: 'V · WALK' },
    { key: 'Tab',    label: 'TAB · LOG' },
    { key: 'c',      label: 'C · BAG' },
    { key: ' ',      label: 'SPACE' },
    { key: 'Enter',  label: 'ENTER' },
    { key: '1',      label: '1' },
    { key: '2',      label: '2' },
    { key: '3',      label: '3' },
    { key: '4',      label: '4' },
    { key: 'm',      label: 'M · MUTE' },
    { key: 'F3',     label: 'F3 · BOX' }
  ];

  /* ── saved preferences ────────────────────────────────────────── */
  function flag(k, dflt) {
    var f = NEU.save && NEU.save.data && NEU.save.data.flags;
    if (!f || f[k] === undefined || f[k] === null) return dflt;
    return f[k];
  }
  function saveFlag(k, v) {
    if (NEU.save && NEU.save.flag) NEU.save.flag(k, v);
  }
  function prefMode() {
    var v = flag(K_MODE, 'auto');
    return v === 'on' || v === 'off' ? v : 'auto';
  }
  function prefLayout() {
    return flag(K_LAYOUT, 'stick') === 'dpad' ? 'dpad' : 'stick';
  }
  function prefSize() {
    var v = flag(K_SIZE, 'm');
    return v === 's' || v === 'l' ? v : 'm';
  }
  function prefOpacity() {
    var v = flag(K_OPACITY, 'mid');
    return v === 'low' || v === 'high' ? v : 'mid';
  }

  /* ── touch-device detection ───────────────────────────────────── */
  var touchSeen = false;
  var queryOn = false;
  try {
    queryOn = /[?&]touch=(1|on|true)\b/i.test(window.location.search || '');
  } catch (e) {}

  function isTouchDevice() {
    if (touchSeen || queryOn) return true;
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    } catch (e) {}
    try {
      if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) return true;
    } catch (e) {}
    return false;
  }

  function isEnabled() {
    var m = prefMode();
    if (m === 'off') return false;
    if (m === 'on') return true;
    return isTouchDevice();
  }

  /* ── reference-counted synthetic key dispatch ─────────────────── */
  var tokenKeys = {};   /* token -> string[] */
  var keyCounts = {};   /* key -> number */
  var shiftLocked = false;

  function emitKey(def, type) {
    if (NEU.keys && NEU.keys.emitDef) {
      NEU.keys.emitDef(def, type);
      return;
    }
    var t = document.body || document;
    if (t && typeof KeyboardEvent !== 'undefined') {
      t.dispatchEvent(new KeyboardEvent(type, {
        key: def,
        shiftKey: def === 'Shift',
        bubbles: true,
        cancelable: true
      }));
    }
  }

  function haptic(ms?) {
    try {
      if (NEU.motion && NEU.motion.reduced && NEU.motion.reduced()) return;
      if (navigator && navigator.vibrate) navigator.vibrate(ms || 6);
    } catch (e) {}
  }

  function incKey(k) {
    var n = keyCounts[k] || 0;
    keyCounts[k] = n + 1;
    if (n === 0) emitKey(k, 'keydown');
  }

  function decKey(k) {
    var n = keyCounts[k] || 0;
    if (n <= 0) return;
    if (n === 1) {
      delete keyCounts[k];
      emitKey(k, 'keyup');
    } else {
      keyCounts[k] = n - 1;
    }
  }

  function setTokenKeys(token, nextList) {
    var prev = tokenKeys[token] || [];
    var i, k;
    /* press newly added keys first, then release removed ones — prevents
       micro-gaps when rolling diagonally on the stick or D-pad. */
    for (i = 0; i < nextList.length; i++) {
      k = nextList[i];
      if (prev.indexOf(k) < 0) incKey(k);
    }
    for (i = 0; i < prev.length; i++) {
      k = prev[i];
      if (nextList.indexOf(k) < 0) decKey(k);
    }
    if (nextList.length) tokenKeys[token] = nextList.slice();
    else delete tokenKeys[token];
  }

  function releaseToken(token) {
    setTokenKeys(token, []);
  }

  function releasePointers() {
    var tok;
    for (tok in tokenKeys) {
      if (tok !== 'lock:Shift') releaseToken(tok);
    }
    paintMoveVisual([]);
    clearActiveButtons();
  }

  function releaseAll() {
    var tok;
    for (tok in tokenKeys) releaseToken(tok);
    shiftLocked = false;
    paintLockState();
    paintMoveVisual([]);
    clearActiveButtons();
  }

  function toggleShiftLock(force?) {
    var next = typeof force === 'boolean' ? force : !shiftLocked;
    if (next === shiftLocked) return;
    shiftLocked = next;
    if (shiftLocked) setTokenKeys('lock:Shift', ['Shift']);
    else releaseToken('lock:Shift');
    paintLockState();
    haptic(8);
  }

  /* ── scene & overlay context detection ────────────────────────── */
  function elShown(id) {
    var el: any = document.getElementById(id);
    if (!el || el.hidden) return false;
    if (el.open === true) return true;
    if (el.classList.contains('is-open') || el.classList.contains('open')) return true;
    return false;
  }

  function isSuppressed() {
    if (NEU.settings && NEU.settings.open_) return true;
    if (NEU.menu && NEU.menu.active) return true;
    if (elShown('alphaWarn') || elShown('confirmExit') || elShown('dev')) return true;
    return false;
  }

  function detectContext() {
    var cur = (NEU.kernel && NEU.kernel.current) ? NEU.kernel.current() : null;
    if (cur === 'photoMode') return 'photo';
    if (NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen()) return 'menu';
    if (elShown('shop') || elShown('quest')) return 'menu';

    if (cur === 'rhythm') {
      if (NEU.rhythm && NEU.rhythm.cast && NEU.rhythm.cast.isOpen) return 'menu';
      if (NEU.rhythm && NEU.rhythm.state && NEU.rhythm.state.mode === 'break' && NEU.rhythm.state.brk === 'dodge') {
        return 'rhythm-dodge';
      }
      return 'rhythm-lanes';
    }
    if (cur && PLAT_SCENES[cur]) return 'plat';
    if (cur && BOSS_SCENES[cur]) return 'boss';
    if (cur === 'quiz') return 'quiz';
    if (cur && MENU_SCENES[cur]) return 'menu';
    if (cur) return 'overworld';

    var am = NEU.activeMinigame;
    if (am) {
      if (am === 'rhythm') return 'rhythm-lanes';
      if (am === 'quiz') return 'quiz';
      if (BOSS_SCENES[am]) return 'boss';
      if (PLAT_SCENES[am]) return 'plat';
      return 'overworld';
    }
    if (document.body && document.body.classList.contains('is-playing')) return 'overworld';
    if (NEU.tboxOpen && NEU.tboxOpen()) return 'talk';
    return 'landing';
  }

  /* ── DOM construction ─────────────────────────────────────────── */
  var root: any = null;
  var dockEl: any = null;
  var playEl: any = null;
  var topCtx1: any = null;
  var topCtx2: any = null;
  var lockBtn: any = null;
  var moreBtn: any = null;
  var drawerEl: any = null;
  var stickEl: any = null;
  var nubEl: any = null;
  var dpadEl: any = null;
  var lanesEl: any = null;
  var slotBtns: any = {};
  var optLayoutBtn: any = null;
  var optSizeBtn: any = null;
  var optOpBtn: any = null;
  var optFsBtn: any = null;

  var currentCtx = 'landing';
  var lastSceneKey = '';
  var userExpanded = false;   /* user opened pad on landing */
  var userCollapsed = false;  /* user minimized pad during a scene */
  var drawerOpen = false;
  var movePid: number | null = null;
  var lanePtrs: any = {};     /* pointerId -> { key, el } */
  var btnPtrs: any = {};      /* pointerId -> { key, el } */

  function mk(tag, cls, text?) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function clearActiveButtons() {
    if (!root) return;
    var act = root.querySelectorAll('.is-down');
    for (var i = 0; i < act.length; i++) act[i].classList.remove('is-down');
    lanePtrs = {};
    btnPtrs = {};
    movePid = null;
  }

  function paintLockState() {
    if (!lockBtn) return;
    var latched = shiftLocked || !!(NEU.keys && NEU.keys.isLatched && NEU.keys.isLatched('Shift'));
    lockBtn.classList.toggle('is-locked', latched);
    lockBtn.setAttribute('aria-pressed', latched ? 'true' : 'false');
    if (slotBtns.x && slotBtns.x._key === 'Shift') {
      slotBtns.x.classList.toggle('is-locked', latched);
    }
    if (slotBtns.b && slotBtns.b._key === 'Shift') {
      slotBtns.b.classList.toggle('is-locked', latched);
    }
  }

  function paintMoveVisual(dirs, dx?, dy?, maxR?) {
    if (!root) return;
    var u = dirs.indexOf('ArrowUp') >= 0;
    var d = dirs.indexOf('ArrowDown') >= 0;
    var l = dirs.indexOf('ArrowLeft') >= 0;
    var r = dirs.indexOf('ArrowRight') >= 0;
    if (stickEl) {
      stickEl.classList.toggle('dir-u', u);
      stickEl.classList.toggle('dir-d', d);
      stickEl.classList.toggle('dir-l', l);
      stickEl.classList.toggle('dir-r', r);
    }
    if (dpadEl) {
      dpadEl.classList.toggle('dir-u', u);
      dpadEl.classList.toggle('dir-d', d);
      dpadEl.classList.toggle('dir-l', l);
      dpadEl.classList.toggle('dir-r', r);
    }
    if (nubEl) {
      if (dx !== undefined && dy !== undefined && maxR) {
        nubEl.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0)';
      } else {
        nubEl.style.transform = 'translate3d(0,0,0)';
      }
    }
  }

  /* 8-way vector -> Arrow keys with crisp 22.5° sectors and 18% deadzone */
  function dirsFromOffset(dx, dy, radius) {
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < radius * 0.18) return [];
    var ang = Math.atan2(dy, dx); /* -PI..PI, 0 = right, PI/2 = down */
    var oct = Math.round(ang / (Math.PI / 4));
    if (oct === -4) oct = 4;
    if (oct === 0)  return ['ArrowRight'];
    if (oct === 1)  return ['ArrowRight', 'ArrowDown'];
    if (oct === 2)  return ['ArrowDown'];
    if (oct === 3)  return ['ArrowLeft', 'ArrowDown'];
    if (oct === 4)  return ['ArrowLeft'];
    if (oct === -3) return ['ArrowLeft', 'ArrowUp'];
    if (oct === -2) return ['ArrowUp'];
    if (oct === -1) return ['ArrowRight', 'ArrowUp'];
    return [];
  }

  function handleMovePoint(el, e) {
    var rect = el.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var maxR = Math.max(24, rect.width * 0.38);
    var dx = e.clientX - cx;
    var dy = e.clientY - cy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var clampedDx = dx, clampedDy = dy;
    if (dist > maxR && dist > 0) {
      clampedDx = (dx / dist) * maxR;
      clampedDy = (dy / dist) * maxR;
    }
    var dirs = dirsFromOffset(dx, dy, rect.width * 0.5);
    setTokenKeys('move:' + e.pointerId, dirs);
    paintMoveVisual(dirs, clampedDx, clampedDy, maxR);
  }

  function bindMoveSurface(el) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (movePid !== null && movePid !== e.pointerId) return;
      movePid = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      el.classList.add('is-active');
      handleMovePoint(el, e);
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== movePid) return;
      e.preventDefault();
      handleMovePoint(el, e);
    });
    function endMove(e) {
      if (e.pointerId !== movePid) return;
      movePid = null;
      el.classList.remove('is-active');
      releaseToken('move:' + e.pointerId);
      paintMoveVisual([]);
    }
    el.addEventListener('pointerup', endMove);
    el.addEventListener('pointercancel', endMove);
    el.addEventListener('lostpointercapture', endMove);
  }

  function bindKeyButton(btn, getKey) {
    btn.tabIndex = -1;
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var k = typeof getKey === 'function' ? getKey() : getKey;
      if (!k) return;
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      btn.classList.add('is-down');
      btnPtrs[e.pointerId] = { key: k, el: btn };
      setTokenKeys('btn:' + e.pointerId, [k]);
      haptic(6);
      paintLockState();
    });
    function endBtn(e) {
      var rec = btnPtrs[e.pointerId];
      if (!rec) return;
      delete btnPtrs[e.pointerId];
      rec.el.classList.remove('is-down');
      releaseToken('btn:' + e.pointerId);
      paintLockState();
    }
    btn.addEventListener('pointerup', endBtn);
    btn.addEventListener('pointercancel', endBtn);
    btn.addEventListener('lostpointercapture', endBtn);
  }

  function bindRhythmBar(bar) {
    function laneAt(x, y) {
      var target: any = document.elementFromPoint(x, y);
      while (target && target !== bar) {
        if (target.getAttribute && target.getAttribute('data-lane-key')) return target;
        target = target.parentNode;
      }
      return null;
    }
    function setLane(pid, laneEl) {
      var prev = lanePtrs[pid];
      var nextKey = laneEl ? laneEl.getAttribute('data-lane-key') : null;
      if (prev && prev.el === laneEl) return;
      if (prev) {
        prev.el.classList.remove('is-down');
        delete lanePtrs[pid];
      }
      if (laneEl && nextKey) {
        laneEl.classList.add('is-down');
        lanePtrs[pid] = { key: nextKey, el: laneEl };
        setTokenKeys('lane:' + pid, [nextKey]);
        haptic(4);
      } else {
        releaseToken('lane:' + pid);
      }
    }
    bar.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var lane = laneAt(e.clientX, e.clientY);
      if (!lane) return;
      try { bar.setPointerCapture(e.pointerId); } catch (err) {}
      setLane(e.pointerId, lane);
    });
    bar.addEventListener('pointermove', function (e) {
      if (!lanePtrs[e.pointerId]) return;
      e.preventDefault();
      var lane = laneAt(e.clientX, e.clientY);
      if (lane) setLane(e.pointerId, lane);
    });
    function endLane(e) {
      if (!lanePtrs[e.pointerId]) return;
      setLane(e.pointerId, null);
    }
    bar.addEventListener('pointerup', endLane);
    bar.addEventListener('pointercancel', endLane);
    bar.addEventListener('lostpointercapture', endLane);
  }

  function fsSupported() {
    var d: any = document.documentElement;
    return !!(d && (d.requestFullscreen || d.webkitRequestFullscreen));
  }
  function fsActive() {
    var doc: any = document;
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  }
  function toggleFullscreen() {
    var doc: any = document;
    var el: any = document.documentElement;
    try {
      if (fsActive()) {
        if (doc.exitFullscreen) doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      } else {
        if (el.requestFullscreen) el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      }
    } catch (e) {}
  }

  function setDrawer(open) {
    drawerOpen = !!open;
    if (drawerEl) drawerEl.hidden = !drawerOpen;
    if (moreBtn) {
      moreBtn.setAttribute('aria-expanded', drawerOpen ? 'true' : 'false');
      moreBtn.classList.toggle('is-active', drawerOpen);
    }
    paintDrawerOpts();
  }

  function paintDrawerOpts() {
    if (optLayoutBtn) optLayoutBtn.textContent = prefLayout() === 'dpad' ? 'MOVE: D-PAD' : 'MOVE: STICK';
    if (optSizeBtn)   optSizeBtn.textContent   = 'SIZE: ' + prefSize().toUpperCase();
    if (optOpBtn)     optOpBtn.textContent     = 'ALPHA: ' + prefOpacity().toUpperCase();
    if (optFsBtn) {
      optFsBtn.hidden = !fsSupported();
      optFsBtn.textContent = fsActive() ? 'EXIT FULL' : 'FULLSCREEN';
    }
  }

  function buildDom() {
    if (root || !document.body) return;
    root = mk('div', 'nt');
    root.id = 'neuTouch';
    root.hidden = true;
    root.setAttribute('aria-label', 'Touch controls');

    /* 1. Compact landing / minimized dock */
    dockEl = mk('div', 'nt__dock');
    var padPill = mk('button', 'nt__pill nt__dock-pad', 'PAD');
    padPill.type = 'button';
    padPill.tabIndex = -1;
    padPill.setAttribute('aria-label', 'Show touch controls');
    padPill.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      toggleExpand(true);
      haptic(8);
    });
    var escPill = mk('button', 'nt__pill nt__dock-esc', 'MENU');
    escPill.type = 'button';
    escPill.setAttribute('aria-label', 'Open pause menu');
    bindKeyButton(escPill, 'Escape');
    dockEl.appendChild(padPill);
    dockEl.appendChild(escPill);
    root.appendChild(dockEl);

    /* 2. Full active play surface */
    playEl = mk('div', 'nt__play');

    /* Top utility strip */
    var topBar = mk('div', 'nt__top');
    var escChip = mk('button', 'nt__chip', 'ESC');
    escChip.type = 'button';
    escChip.setAttribute('aria-label', 'Pause or Back');
    bindKeyButton(escChip, 'Escape');

    topCtx1 = mk('button', 'nt__chip nt__top-ctx1', 'QUEST');
    topCtx1.type = 'button';
    topCtx1._key = 'Tab';
    bindKeyButton(topCtx1, function () { return topCtx1._key; });

    topCtx2 = mk('button', 'nt__chip nt__top-ctx2', 'RST');
    topCtx2.type = 'button';
    topCtx2._key = 'r';
    bindKeyButton(topCtx2, function () { return topCtx2._key; });

    lockBtn = mk('button', 'nt__chip nt__lock', 'LOCK');
    lockBtn.type = 'button';
    lockBtn.tabIndex = -1;
    lockBtn.setAttribute('aria-pressed', 'false');
    lockBtn.setAttribute('aria-label', 'Toggle Shift lock');
    lockBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      toggleShiftLock();
    });

    moreBtn = mk('button', 'nt__chip nt__more-btn', '···');
    moreBtn.type = 'button';
    moreBtn.tabIndex = -1;
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.setAttribute('aria-label', 'More keys and pad options');
    moreBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      setDrawer(!drawerOpen);
      haptic(6);
    });

    topBar.appendChild(escChip);
    topBar.appendChild(topCtx1);
    topBar.appendChild(topCtx2);
    topBar.appendChild(lockBtn);
    topBar.appendChild(moreBtn);
    playEl.appendChild(topBar);

    /* Expandable More drawer */
    drawerEl = mk('div', 'nt__drawer');
    drawerEl.hidden = true;
    var keyGrid = mk('div', 'nt__drawer-keys');
    for (var i = 0; i < EXTRA_KEYS.length; i++) {
      (function (item) {
        var kb = mk('button', 'nt__kbtn', item.label);
        kb.type = 'button';
        bindKeyButton(kb, item.key);
        keyGrid.appendChild(kb);
      })(EXTRA_KEYS[i]);
    }
    var optRow = mk('div', 'nt__drawer-opts');

    optLayoutBtn = mk('button', 'nt__obtn', 'MOVE: STICK');
    optLayoutBtn.type = 'button';
    optLayoutBtn.tabIndex = -1;
    optLayoutBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      setLayout(prefLayout() === 'stick' ? 'dpad' : 'stick');
      haptic(6);
    });

    optSizeBtn = mk('button', 'nt__obtn', 'SIZE: M');
    optSizeBtn.type = 'button';
    optSizeBtn.tabIndex = -1;
    optSizeBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var s = prefSize();
      setSize(s === 's' ? 'm' : s === 'm' ? 'l' : 's');
      haptic(6);
    });

    optOpBtn = mk('button', 'nt__obtn', 'ALPHA: MID');
    optOpBtn.type = 'button';
    optOpBtn.tabIndex = -1;
    optOpBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var o = prefOpacity();
      setOpacity(o === 'low' ? 'mid' : o === 'mid' ? 'high' : 'low');
      haptic(6);
    });

    optFsBtn = mk('button', 'nt__obtn', 'FULLSCREEN');
    optFsBtn.type = 'button';
    optFsBtn.tabIndex = -1;
    optFsBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      toggleFullscreen();
      haptic(6);
    });

    var hideBtn = mk('button', 'nt__obtn nt__obtn--hide', 'HIDE PAD');
    hideBtn.type = 'button';
    hideBtn.tabIndex = -1;
    hideBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      setDrawer(false);
      toggleExpand(false);
      haptic(6);
    });

    optRow.appendChild(optLayoutBtn);
    optRow.appendChild(optSizeBtn);
    optRow.appendChild(optOpBtn);
    optRow.appendChild(optFsBtn);
    optRow.appendChild(hideBtn);
    drawerEl.appendChild(keyGrid);
    drawerEl.appendChild(optRow);
    playEl.appendChild(drawerEl);

    /* Left movement zone */
    var leftZone = mk('div', 'nt__left');

    stickEl = mk('div', 'nt__stick');
    stickEl.setAttribute('aria-label', 'Move stick');
    stickEl.appendChild(mk('span', 'nt__dir nt__dir--u', '▲'));
    stickEl.appendChild(mk('span', 'nt__dir nt__dir--d', '▼'));
    stickEl.appendChild(mk('span', 'nt__dir nt__dir--l', '◀'));
    stickEl.appendChild(mk('span', 'nt__dir nt__dir--r', '▶'));
    nubEl = mk('div', 'nt__nub');
    stickEl.appendChild(nubEl);
    bindMoveSurface(stickEl);

    dpadEl = mk('div', 'nt__dpad');
    dpadEl.setAttribute('aria-label', 'Directional pad');
    dpadEl.appendChild(mk('span', 'nt__dp nt__dp--u', '▲'));
    dpadEl.appendChild(mk('span', 'nt__dp nt__dp--d', '▼'));
    dpadEl.appendChild(mk('span', 'nt__dp nt__dp--l', '◀'));
    dpadEl.appendChild(mk('span', 'nt__dp nt__dp--r', '▶'));
    dpadEl.appendChild(mk('span', 'nt__dp-mid'));
    bindMoveSurface(dpadEl);

    leftZone.appendChild(stickEl);
    leftZone.appendChild(dpadEl);
    playEl.appendChild(leftZone);

    /* Right 4-button action cluster */
    var rightZone = mk('div', 'nt__right');
    ['x', 'y', 'b', 'a'].forEach(function (slot) {
      var b: any = mk('button', 'nt__btn nt__btn--' + slot);
      b.type = 'button';
      var lbl = mk('span', 'nt__btn-lbl', '');
      var sub = mk('span', 'nt__btn-sub', '');
      b.appendChild(lbl);
      b.appendChild(sub);
      b._lbl = lbl;
      b._sub = sub;
      b._key = null;
      bindKeyButton(b, function () { return b._key; });
      slotBtns[slot] = b;
      rightZone.appendChild(b);
    });
    playEl.appendChild(rightZone);

    /* Rhythm 4-lane multi-touch bar */
    lanesEl = mk('div', 'nt__lanes');
    var laneDefs = [
      { key: 'ArrowLeft',  glyph: '←', cls: '0' },
      { key: 'ArrowDown',  glyph: '↓', cls: '1' },
      { key: 'ArrowUp',    glyph: '↑', cls: '2' },
      { key: 'ArrowRight', glyph: '→', cls: '3' }
    ];
    for (var j = 0; j < laneDefs.length; j++) {
      var lb = mk('div', 'nt__lane nt__lane--' + laneDefs[j].cls, laneDefs[j].glyph);
      lb.setAttribute('data-lane-key', laneDefs[j].key);
      lb.setAttribute('role', 'button');
      lb.setAttribute('aria-label', laneDefs[j].key);
      lanesEl.appendChild(lb);
    }
    bindRhythmBar(lanesEl);
    playEl.appendChild(lanesEl);

    root.appendChild(playEl);
    document.body.appendChild(root);
    applySlots(currentCtx);
    paintDrawerOpts();
  }

  /* ── layout / context sync ────────────────────────────────────── */
  function applySlots(ctx) {
    var effective = ctx === 'landing' ? 'overworld' : ctx;
    var map = SLOTS[effective] || SLOTS.overworld;
    ['a', 'b', 'x', 'y'].forEach(function (slot) {
      var btn = slotBtns[slot];
      if (!btn) return;
      var def = map[slot];
      if (!def) {
        btn.hidden = true;
        btn._key = null;
      } else {
        btn.hidden = false;
        btn._key = def.key;
        btn._lbl.textContent = def.label;
        btn._sub.textContent = def.sub;
        btn.setAttribute('aria-label', def.label + ' (' + def.sub + ')');
      }
    });

    /* Top utility chips */
    if (topCtx1 && topCtx2 && lockBtn) {
      if (effective === 'overworld') {
        topCtx1.hidden = false; topCtx1._key = 'Tab'; topCtx1.textContent = 'QUEST';
        topCtx2.hidden = false; topCtx2._key = 'r';   topCtx2.textContent = 'RST';
        lockBtn.hidden = false; lockBtn.textContent = 'RUN 🔒';
      } else if (effective === 'plat') {
        topCtx1.hidden = false; topCtx1._key = 'r';   topCtx1.textContent = 'RST';
        topCtx2.hidden = true;
        lockBtn.hidden = false; lockBtn.textContent = 'GRAB 🔒';
      } else if (effective === 'boss' || effective === 'rhythm-dodge') {
        topCtx1.hidden = true;
        topCtx2.hidden = effective === 'rhythm-dodge' ? false : true;
        if (effective === 'rhythm-dodge') { topCtx2._key = 'r'; topCtx2.textContent = 'RST'; }
        lockBtn.hidden = false; lockBtn.textContent = 'FOCUS 🔒';
      } else if (effective === 'rhythm-lanes') {
        topCtx1.hidden = false; topCtx1._key = 'z'; topCtx1.textContent = 'OK';
        topCtx2.hidden = false; topCtx2._key = 'c'; topCtx2.textContent = 'CAST';
        lockBtn.hidden = true;
      } else if (effective === 'quiz') {
        topCtx1.hidden = false; topCtx1._key = 'z'; topCtx1.textContent = 'OK';
        topCtx2.hidden = true;
        lockBtn.hidden = true;
      } else {
        topCtx1.hidden = true;
        topCtx2.hidden = true;
        lockBtn.hidden = true;
      }
    }
    paintLockState();
  }

  function refresh() {
    if (!document.body) return;
    var enabled = isEnabled();
    if (!enabled) {
      if (root && !root.hidden) {
        releaseAll();
        root.hidden = true;
      }
      return;
    }

    buildDom();
    if (!root) return;

    if (isSuppressed()) {
      if (!root.hidden) {
        releaseAll();
        setDrawer(false);
        root.hidden = true;
      }
      return;
    }

    var ctx = detectContext();
    var sceneId = (NEU.kernel && NEU.kernel.current && NEU.kernel.current()) || (ctx === 'talk' ? 'talk' : 'landing');
    if (sceneId !== lastSceneKey) {
      /* Reset temporary collapse when entering a new scene */
      if (sceneId !== 'landing') userCollapsed = false;
      lastSceneKey = sceneId;
    }

    if (ctx !== currentCtx) {
      releasePointers();
      if (!SHIFT_CTXS[ctx] && shiftLocked) toggleShiftLock(false);
      currentCtx = ctx;
      applySlots(ctx);
    }

    var showFull = ctx === 'landing' ? userExpanded : !userCollapsed;
    var talkOpen = !!(NEU.tboxOpen && NEU.tboxOpen());

    root.hidden = false;
    root.setAttribute('data-ctx', ctx);
    root.setAttribute('data-layout', prefLayout());
    root.setAttribute('data-size', prefSize());
    root.setAttribute('data-op', prefOpacity());
    root.setAttribute('data-state', showFull ? 'full' : 'dock');
    root.setAttribute('data-talk', talkOpen ? '1' : '0');

    if (dockEl) dockEl.hidden = showFull;
    if (playEl) playEl.hidden = !showFull;
    if (!showFull && drawerOpen) setDrawer(false);

    paintLockState();
    paintDrawerOpts();
  }

  /* ── public setters (used by Settings UI + quick drawer) ──────── */
  function setMode(m) {
    if (m !== 'auto' && m !== 'on' && m !== 'off') return;
    saveFlag(K_MODE, m);
    if (m === 'off') releaseAll();
    refresh();
  }
  function setLayout(l) {
    if (l !== 'stick' && l !== 'dpad') return;
    saveFlag(K_LAYOUT, l);
    refresh();
  }
  function setSize(s) {
    if (s !== 's' && s !== 'm' && s !== 'l') return;
    saveFlag(K_SIZE, s);
    refresh();
  }
  function setOpacity(o) {
    if (o !== 'low' && o !== 'mid' && o !== 'high') return;
    saveFlag(K_OPACITY, o);
    refresh();
  }
  function toggleExpand(open?) {
    var ctx = detectContext();
    if (ctx === 'landing') {
      userExpanded = typeof open === 'boolean' ? open : !userExpanded;
      if (!userExpanded) releaseAll();
    } else {
      var wantFull = typeof open === 'boolean' ? open : userCollapsed;
      userCollapsed = !wantFull;
      if (userCollapsed) releaseAll();
    }
    refresh();
  }

  /* ── global safety & detection hooks ──────────────────────────── */
  function onFirstTouch(e) {
    if (e.type === 'touchstart' || e.pointerType === 'touch') {
      if (!touchSeen) {
        touchSeen = true;
        refresh();
      }
    }
  }
  addEventListener('pointerdown', onFirstTouch, true);
  addEventListener('touchstart', onFirstTouch, { capture: true, passive: true });
  addEventListener('blur', releaseAll);
  addEventListener('pagehide', releaseAll);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) releaseAll();
  });
  document.addEventListener('fullscreenchange', paintDrawerOpts);
  document.addEventListener('webkitfullscreenchange', paintDrawerOpts);

  var pollTimer = 0;
  function start() {
    applySlots(currentCtx);
    refresh();
    if (!pollTimer) pollTimer = window.setInterval(refresh, 150);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  NEU.touch = {
    refresh: refresh,
    releaseAll: releaseAll,
    setMode: setMode,
    setLayout: setLayout,
    setSize: setSize,
    setOpacity: setOpacity,
    toggleExpand: toggleExpand,
    toggleShiftLock: toggleShiftLock,
    context: function () { return currentCtx; },
    isEnabled: isEnabled,
    isVisible: function () { return !!(root && !root.hidden); },
    held: function () { return Object.keys(keyCounts); }
  };
})();
