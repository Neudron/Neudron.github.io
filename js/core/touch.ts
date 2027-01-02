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
  var K_HAPTICS = 'opt_touchHaptics'; /* 'on' | 'off' */
  var K_SWAP    = 'opt_touchSwap';    /* 'normal' | 'swap' */
  var K_POS     = 'opt_touchPos';     /* { p?: {lx,ly,rx,ry}, l?: {lx,ly,rx,ry} } */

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
    /* the 3D dark: the stick walks (its edge runs), a finger anywhere else looks round */
    dark: {
      a: { key: 'z', label: 'HIT',  sub: 'Z' },
      b: { key: 'x', label: 'LAMP', sub: 'X' },
      x: { key: ' ', label: 'JUMP', sub: '⎵' },
      y: null
    },
    /* out of the dark, on the page: nothing to do but reach the switch */
    walk: {
      a: { key: 'z', label: 'FIT', sub: 'Z' },
      b: null,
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

  /* arrows turn the head in the dark, so its stick holds the walking keys */
  var WALK_KEYS = { ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd' };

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
  function prefHaptics() {
    return flag(K_HAPTICS, 'on') !== 'off';
  }
  function prefSwap() {
    return flag(K_SWAP, 'normal') === 'swap';
  }
  function orientKey() {
    return (typeof window !== 'undefined' && window.innerWidth > window.innerHeight) ? 'l' : 'p';
  }
  function readPosAll() {
    var raw = flag(K_POS, null);
    if (!raw || typeof raw !== 'object') return {};
    var out: any = {};
    if (raw.p && typeof raw.p === 'object') out.p = { lx: +raw.p.lx || 0, ly: +raw.p.ly || 0, rx: +raw.p.rx || 0, ry: +raw.p.ry || 0 };
    if (raw.l && typeof raw.l === 'object') out.l = { lx: +raw.l.lx || 0, ly: +raw.l.ly || 0, rx: +raw.l.rx || 0, ry: +raw.l.ry || 0 };
    return out;
  }
  function readPos() {
    var all = readPosAll();
    var p = all[orientKey()];
    return p ? { lx: p.lx, ly: p.ly, rx: p.rx, ry: p.ry } : { lx: 0, ly: 0, rx: 0, ry: 0 };
  }
  function writePos(pos) {
    var all = readPosAll();
    all[orientKey()] = {
      lx: Math.round(+pos.lx || 0),
      ly: Math.round(+pos.ly || 0),
      rx: Math.round(+pos.rx || 0),
      ry: Math.round(+pos.ry || 0)
    };
    saveFlag(K_POS, all);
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
      if (!prefHaptics()) return;
      if (NEU.motion && NEU.motion.reduced && NEU.motion.reduced()) return;
      if (navigator && navigator.vibrate) navigator.vibrate(ms || 6);
    } catch (e) {}
  }

  /* ── screen wake lock while a game scene runs on mobile ───────── */
  var wakeSentinel: any = null;
  var wakePending = false;
  function syncWakeLock(want) {
    try {
      var wl = navigator && (navigator as any).wakeLock;
      if (!wl || !wl.request) return;
      if (want && !document.hidden) {
        if (wakeSentinel || wakePending) return;
        wakePending = true;
        wl.request('screen').then(function (s) {
          wakePending = false;
          wakeSentinel = s;
          if (s && s.addEventListener) {
            s.addEventListener('release', function () { if (wakeSentinel === s) wakeSentinel = null; });
          }
        }, function () { wakePending = false; });
      } else if (wakeSentinel) {
        var s = wakeSentinel;
        wakeSentinel = null;
        s.release().catch(function () {});
      }
    } catch (e) { wakePending = false; }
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
    if (cur === 'dark' && NEU.dark) return NEU.dark.mode === 'dark' ? 'dark' : 'walk';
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
  var editBarEl: any = null;
  var drawerEl: any = null;
  var leftZoneEl: any = null;
  var rightZoneEl: any = null;
  var stickEl: any = null;
  var nubEl: any = null;
  var dpadEl: any = null;
  var lanesEl: any = null;
  var slotBtns: any = {};
  var optLayoutBtn: any = null;
  var optSizeBtn: any = null;
  var optOpBtn: any = null;
  var optHapticBtn: any = null;
  var optSwapBtn: any = null;
  var optEditBtn: any = null;
  var optFsBtn: any = null;

  var currentCtx = 'landing';
  var lastSceneKey = '';
  var userExpanded = false;   /* user opened pad on landing */
  var userCollapsed = false;  /* user minimized pad during a scene */
  var drawerOpen = false;
  var editMode = false;
  var lastShiftTap = 0;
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
    var hold = dirs;
    if (currentCtx === 'dark') {
      hold = dirs.map(function (k) { return WALK_KEYS[k]; });
      var runs = dist > rect.width * 0.41;
      if (runs) hold.push('Shift');
      el.classList.toggle('is-run', runs);
    }
    setTokenKeys('move:' + e.pointerId, hold);
    paintMoveVisual(dirs, clampedDx, clampedDy, maxR);
  }

  function bindMoveSurface(el) {
    el.addEventListener('pointerdown', function (e) {
      if (editMode) return;
      e.preventDefault();
      e.stopPropagation();
      if (movePid !== null && movePid !== e.pointerId) return;
      movePid = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      el.classList.add('is-active');
      handleMovePoint(el, e);
    });
    el.addEventListener('pointermove', function (e) {
      if (editMode || e.pointerId !== movePid) return;
      e.preventDefault();
      handleMovePoint(el, e);
    });
    function endMove(e) {
      if (e.pointerId !== movePid) return;
      movePid = null;
      el.classList.remove('is-active', 'is-run');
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
      if (editMode) return;
      e.preventDefault();
      e.stopPropagation();
      var k = typeof getKey === 'function' ? getKey() : getKey;
      if (!k) return;
      if (k === 'Shift' && SHIFT_CTXS[currentCtx]) {
        var now = Date.now();
        if (now - lastShiftTap < 320) {
          lastShiftTap = 0;
          toggleShiftLock();
          return;
        }
        lastShiftTap = now;
      }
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

  /* ── draggable cluster positioning (portrait & landscape saved) ── */
  function clampOffset(el, ox, oy) {
    if (!el || typeof window === 'undefined') return { x: ox, y: oy };
    var vw = window.innerWidth || 0;
    var vh = window.innerHeight || 0;
    if (!vw || !vh) return { x: ox, y: oy };
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return { x: ox, y: oy };
    var curX = +(el.getAttribute('data-ox') || 0);
    var curY = +(el.getAttribute('data-oy') || 0);
    var baseLeft = r.left - curX;
    var baseTop = r.top - curY;
    var minX = 8 - baseLeft;
    var maxX = vw - 8 - r.width - baseLeft;
    var minY = 52 - baseTop;
    var maxY = vh - 8 - r.height - baseTop;
    return {
      x: Math.max(Math.min(minX, maxX), Math.min(Math.max(minX, maxX), ox)),
      y: Math.max(Math.min(minY, maxY), Math.min(Math.max(minY, maxY), oy))
    };
  }

  function applyPositions() {
    if (!root) return;
    var p = readPos();
    if (leftZoneEl) {
      var lc = clampOffset(leftZoneEl, p.lx, p.ly);
      leftZoneEl.setAttribute('data-ox', String(Math.round(lc.x)));
      leftZoneEl.setAttribute('data-oy', String(Math.round(lc.y)));
      leftZoneEl.style.setProperty('--nt-ox', Math.round(lc.x) + 'px');
      leftZoneEl.style.setProperty('--nt-oy', Math.round(lc.y) + 'px');
    }
    if (rightZoneEl) {
      var rc = clampOffset(rightZoneEl, p.rx, p.ry);
      rightZoneEl.setAttribute('data-ox', String(Math.round(rc.x)));
      rightZoneEl.setAttribute('data-oy', String(Math.round(rc.y)));
      rightZoneEl.style.setProperty('--nt-ox', Math.round(rc.x) + 'px');
      rightZoneEl.style.setProperty('--nt-oy', Math.round(rc.y) + 'px');
    }
  }

  function bindClusterDrag(zoneEl, which) {
    var dragPid: number | null = null;
    var startX = 0, startY = 0, origX = 0, origY = 0;
    zoneEl.addEventListener('pointerdown', function (e) {
      if (!editMode) return;
      e.preventDefault();
      e.stopPropagation();
      dragPid = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      var cur = readPos();
      origX = which === 'l' ? cur.lx : cur.rx;
      origY = which === 'l' ? cur.ly : cur.ry;
      try { zoneEl.setPointerCapture(e.pointerId); } catch (err) {}
      zoneEl.classList.add('is-dragging');
    }, true);
    zoneEl.addEventListener('pointermove', function (e) {
      if (!editMode || e.pointerId !== dragPid) return;
      e.preventDefault();
      var c = clampOffset(zoneEl, origX + (e.clientX - startX), origY + (e.clientY - startY));
      zoneEl.setAttribute('data-ox', String(Math.round(c.x)));
      zoneEl.setAttribute('data-oy', String(Math.round(c.y)));
      zoneEl.style.setProperty('--nt-ox', Math.round(c.x) + 'px');
      zoneEl.style.setProperty('--nt-oy', Math.round(c.y) + 'px');
    }, true);
    function endDrag(e) {
      if (e.pointerId !== dragPid) return;
      dragPid = null;
      zoneEl.classList.remove('is-dragging');
      var p = readPos();
      var nx = +(zoneEl.getAttribute('data-ox') || 0);
      var ny = +(zoneEl.getAttribute('data-oy') || 0);
      if (which === 'l') { p.lx = nx; p.ly = ny; }
      else { p.rx = nx; p.ry = ny; }
      writePos(p);
      haptic(6);
    }
    zoneEl.addEventListener('pointerup', endDrag, true);
    zoneEl.addEventListener('pointercancel', endDrag, true);
    zoneEl.addEventListener('lostpointercapture', endDrag, true);
  }

  function setEditMode(on) {
    var next = !!on;
    if (next === editMode) return;
    editMode = next;
    if (editMode) {
      setDrawer(false);
      releaseAll();
    }
    if (root) root.setAttribute('data-edit', editMode ? '1' : '0');
    if (editBarEl) editBarEl.hidden = !editMode;
    paintDrawerOpts();
  }

  function resetPositions() {
    writePos({ lx: 0, ly: 0, rx: 0, ry: 0 });
    applyPositions();
    haptic(8);
  }

  /* ── swipe down on top bar to open drawer, swipe up on drawer to close ── */
  function bindSwipeDrawer(topBar, drawer) {
    var swPid: number | null = null, swY = 0;
    topBar.addEventListener('pointerdown', function (e) {
      if (editMode) return;
      swPid = e.pointerId; swY = e.clientY;
    }, true);
    topBar.addEventListener('pointermove', function (e) {
      if (e.pointerId !== swPid) return;
      if (e.clientY - swY > 28) {
        swPid = null;
        if (!drawerOpen) { setDrawer(true); haptic(6); }
      }
    }, true);
    topBar.addEventListener('pointerup', function (e) { if (e.pointerId === swPid) swPid = null; }, true);
    topBar.addEventListener('pointercancel', function (e) { if (e.pointerId === swPid) swPid = null; }, true);

    var dwPid: number | null = null, dwY = 0;
    drawer.addEventListener('pointerdown', function (e) {
      if (drawer.scrollTop <= 0) { dwPid = e.pointerId; dwY = e.clientY; }
    }, true);
    drawer.addEventListener('pointermove', function (e) {
      if (e.pointerId !== dwPid) return;
      if (e.clientY - dwY < -28) {
        dwPid = null;
        if (drawerOpen) { setDrawer(false); haptic(4); }
      }
    }, true);
    drawer.addEventListener('pointerup', function (e) { if (e.pointerId === dwPid) dwPid = null; }, true);
    drawer.addEventListener('pointercancel', function (e) { if (e.pointerId === dwPid) dwPid = null; }, true);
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
    if (optHapticBtn) optHapticBtn.textContent = prefHaptics() ? 'HAPTICS: ON' : 'HAPTICS: OFF';
    if (optSwapBtn)   optSwapBtn.textContent   = prefSwap() ? 'SIDES: R/L' : 'SIDES: L/R';
    if (optEditBtn)   optEditBtn.textContent   = editMode ? 'DONE MOVING' : 'MOVE UI';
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

    /* Edit-position floating bar (shown only while dragging layout) */
    editBarEl = mk('div', 'nt__editbar');
    editBarEl.hidden = true;
    editBarEl.appendChild(mk('span', 'nt__edit-lbl', 'DRAG PAD / BUTTONS'));
    var rstPosBtn = mk('button', 'nt__chip', 'RESET POS');
    rstPosBtn.type = 'button'; rstPosBtn.tabIndex = -1;
    rstPosBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      resetPositions();
    });
    var donePosBtn = mk('button', 'nt__chip nt__edit-done', 'DONE');
    donePosBtn.type = 'button'; donePosBtn.tabIndex = -1;
    donePosBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      setEditMode(false);
      haptic(6);
    });
    editBarEl.appendChild(rstPosBtn);
    editBarEl.appendChild(donePosBtn);
    playEl.appendChild(editBarEl);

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

    optHapticBtn = mk('button', 'nt__obtn', 'HAPTICS: ON');
    optHapticBtn.type = 'button';
    optHapticBtn.tabIndex = -1;
    optHapticBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      setHaptics(!prefHaptics());
      haptic(6);
    });

    optSwapBtn = mk('button', 'nt__obtn', 'SIDES: L/R');
    optSwapBtn.type = 'button';
    optSwapBtn.tabIndex = -1;
    optSwapBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      setSwap(!prefSwap());
      haptic(6);
    });

    optEditBtn = mk('button', 'nt__obtn', 'MOVE UI');
    optEditBtn.type = 'button';
    optEditBtn.tabIndex = -1;
    optEditBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      setEditMode(!editMode);
      haptic(8);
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
      setEditMode(false);
      toggleExpand(false);
      haptic(6);
    });

    optRow.appendChild(optLayoutBtn);
    optRow.appendChild(optSizeBtn);
    optRow.appendChild(optOpBtn);
    optRow.appendChild(optHapticBtn);
    optRow.appendChild(optSwapBtn);
    optRow.appendChild(optEditBtn);
    optRow.appendChild(optFsBtn);
    optRow.appendChild(hideBtn);
    drawerEl.appendChild(keyGrid);
    drawerEl.appendChild(optRow);
    playEl.appendChild(drawerEl);
    bindSwipeDrawer(topBar, drawerEl);

    /* Left movement zone */
    leftZoneEl = mk('div', 'nt__left');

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

    leftZoneEl.appendChild(stickEl);
    leftZoneEl.appendChild(dpadEl);
    bindClusterDrag(leftZoneEl, 'l');
    playEl.appendChild(leftZoneEl);

    /* Right 4-button action cluster */
    rightZoneEl = mk('div', 'nt__right');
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
      rightZoneEl.appendChild(b);
    });
    bindClusterDrag(rightZoneEl, 'r');
    playEl.appendChild(rightZoneEl);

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
      syncWakeLock(false);
      if (root && !root.hidden) {
        setEditMode(false);
        releaseAll();
        root.hidden = true;
      }
      return;
    }

    buildDom();
    if (!root) return;

    if (isSuppressed()) {
      syncWakeLock(false);
      if (!root.hidden) {
        setEditMode(false);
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
      if (ctx === 'rhythm-lanes' && editMode) setEditMode(false);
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
    root.setAttribute('data-swap', prefSwap() ? '1' : '0');
    root.setAttribute('data-edit', editMode ? '1' : '0');
    root.setAttribute('data-state', showFull ? 'full' : 'dock');
    root.setAttribute('data-talk', talkOpen ? '1' : '0');

    if (dockEl) dockEl.hidden = showFull;
    if (playEl) playEl.hidden = !showFull;
    if (!showFull && drawerOpen) setDrawer(false);
    if (!showFull && editMode) setEditMode(false);

    applyPositions();
    paintLockState();
    paintDrawerOpts();
    syncWakeLock(ctx !== 'landing');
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
  function setHaptics(on) {
    saveFlag(K_HAPTICS, on ? 'on' : 'off');
    refresh();
  }
  function setSwap(on) {
    saveFlag(K_SWAP, on ? 'swap' : 'normal');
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
  addEventListener('blur', function () { setEditMode(false); releaseAll(); });
  addEventListener('pagehide', function () { syncWakeLock(false); releaseAll(); });
  addEventListener('resize', applyPositions);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { syncWakeLock(false); releaseAll(); }
    else refresh();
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
    setMode: setMode,
    setLayout: setLayout,
    setSize: setSize,
    setOpacity: setOpacity,
    setHaptics: setHaptics,
    setSwap: setSwap,
    setEditMode: setEditMode,
    resetPositions: resetPositions,
    toggleShiftLock: toggleShiftLock,
    context: function () { return currentCtx; },
    isEnabled: isEnabled,
    isVisible: function () { return !!(root && !root.hidden); },
    held: function () { return Object.keys(keyCounts); }
  };
})();
