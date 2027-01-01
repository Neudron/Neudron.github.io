/* tphud.js — the TP bar and ability chips shown during kit fights.
   ───────────────────────────────────────────────────────────────────
   Every NEU.kit.create registers itself as NEU.kitLive with the minigame
   it was born in. Each frame this picks the kit that is actually live —
   a boss minigame's own kit, or the dungeon's foe kit while the dgn
   level is open — tweens the displayed TP toward the real value, flashes
   green on gains and red on spends, and drains a cooldown sweep on the
   melee / ranged / heal chips. Spells show their TP cost instead.
   z 90: over every fight canvas (76-78), under .tbox (96). Reduced motion
   snaps the tween instead of animating it.
   In the dungeon it docks (.is-dock) as three pieces: hearts with n/n
   bottom-centre, the TP gauge a column on the left edge and the difficulty
   tag top-right (BOT in rainbow, swaying in 3D); the same in exploration and
   in the Polterghast fight. No chips, key labels or heal icons there. Boss
   fights keep the floating strip untouched. */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  var el = null, fill = null, num = null, deltaEl = null, tierEl = null, chips = {}, hpEl = null, hpnEl = null, hpRowEl = null, useEl = null, clear = false, hs = 1, dock = false, hpShown = -1, hpMax = 0, useSig = '', hurtT = 0;
  var hpRect = null, hpRectAt = 0, lastNum = '', lastFillW = '', lastFillH = '';
  addEventListener('resize', function () { hpRect = null; }, { passive: true });
  var shown = 0, kit = null, chip = null, demo = false;
  var DEMO_KIT = {
    tp: 0.65,
    drainTp: function () { return []; },
    cooldowns: function () { return { melee: 0, ranged: 0.35, heal: 0 }; }
  };
  var flashT = 0, last = 0, raf = 0;

  /* hold: the dock shows 'hold Z' for the soul shot; def is the key binding the label reads */
  var SLOTS = [
    { key: 'melee', slot: 'melee', cd: 'melee', label: 'MELEE', def: 'z', name: 'AXE' },
    { key: 'ranged', slot: 'ranged', cd: 'ranged', label: 'RANGED', def: 'z', hold: 1 },
    { key: 'spell1', slot: 'spell1', cd: '', label: 'SPELL I', def: 'c' },
    { key: 'spell2', slot: 'spell2', cd: '', label: 'SPELL II', def: 'c' },
    { key: 'heal', slot: '', cd: 'heal', label: 'HEAL', def: 'c' }
  ];

  function build() {
    el = document.createElement('div');
    el.id = 'tphud'; el.className = 'tphud'; el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    var html = '<div class="tphud__tabs"><span class="tphud__tab"></span><span class="tphud__tier"></span></div>'
      + '<div class="tphud__stats"><div class="tphud__hprow" role="status"><span class="tphud__hl"></span><div class="tphud__hp"></div><span class="tphud__hpn"></span></div>'
      + '<div class="tphud__tp"><span class="tphud__label">TP</span>'
      + '<div class="tphud__bar"><div class="tphud__fill"></div></div>'
      + '<span class="tphud__num">0%</span><span class="tphud__delta"></span></div></div><div class="tphud__acts">';
    for (var i = 0; i < SLOTS.length; i++) {
      html += '<div class="tphud__chip" data-slot="' + SLOTS[i].key + '">'
        + '<canvas class="tphud__icon" width="16" height="16"></canvas>'
        + '<i class="tphud__cd"></i><b class="tphud__cost"></b><u class="tphud__key"></u></div>';
    }
    el.innerHTML = html + '</div><div class="tphud__use"></div>';
    document.body.appendChild(el);
    chip = document.createElement('button');
    chip.id = 'uiRestore'; chip.type = 'button'; chip.hidden = true; chip.textContent = 'show ui';
    chip.addEventListener('click', function () { setUIHidden(false); });
    document.body.appendChild(chip);
    chip = document.createElement('button');
    chip.id = 'uiRestore'; chip.type = 'button'; chip.hidden = true; chip.textContent = 'show ui';
    chip.addEventListener('click', function () { setUIHidden(false); });
    document.body.appendChild(chip);
    fill = el.querySelector('.tphud__fill');
    num = el.querySelector('.tphud__num');
    deltaEl = el.querySelector('.tphud__delta'); tierEl = el.querySelector('.tphud__tier');
    var nodes = el.querySelectorAll('.tphud__chip');
    for (i = 0; i < nodes.length; i++) chips[SLOTS[i].key] = nodes[i];
    hpRowEl = el.querySelector('.tphud__hprow'); hpEl = el.querySelector('.tphud__hp'); useEl = el.querySelector('.tphud__use'); hpnEl = el.querySelector('.tphud__hpn');
    /* the YOU tab and the HP label read as the Console panel's: a word, or its pixel glyph under compact hints */
    label(el.querySelector('.tphud__tab'), 'player', 'YOU'); label(el.querySelector('.tphud__hl'), 'heart', 'HP');
    el.addEventListener('click', onDockClick);
  }

  function label(n, glyph, text) { if (NEU.glyph && NEU.glyph.put) NEU.glyph.put(n, glyph, text); else n.textContent = text; }

  /* a dock chip does what its key does, and only when the key would: C opens (or closes) the TP strip, never over a dialogue, the inventory,
     Settings or another screen. The keyboard path is C itself (the chips are not tab stops: Space is the jump). */
  function legal() {
    return !(NEU.tboxOpen && NEU.tboxOpen()) && !(NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen()) && !(NEU.settings && NEU.settings.open_) &&
      !(NEU.kernel && NEU.kernel.current && NEU.kernel.current() !== 'plat') && !(NEU.plat && NEU.plat.replaying && NEU.plat.replaying());
  }
  function onDockClick(e) {
    var L = NEU.plat && NEU.plat.level0 ? NEU.plat.level0() : null;
    if (!dock || !L || !L.key || !e.target.closest || !e.target.closest('.tphud__chip, .tphud__use')) return;
    if (e.target.closest('[data-slot="melee"], [data-slot="ranged"]') || !legal()) return;
    L.key('c', true);
  }

  function keyText(def) { return NEU.keys && NEU.keys.label ? String(NEU.keys.label(def)).toUpperCase() : def.toUpperCase(); }
  /* hearts: one 7x7 pixel heart per max HP, full or empty; the row shakes once when HP drops */
  var HEART = ['.kk.kk.', 'krrkrrk', 'krwrrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'];
  function heartPaint(cv, on) {
    var g = cv.getContext && cv.getContext('2d'), pal = on ? { k: '#12081E', r: '#E8304A', w: '#FFC8D0' } : { k: '#12081E', r: '#3A2030', w: '#4A2A3A' }, y, x, c;
    if (!g) return;
    for (y = 0; y < 7; y++) for (x = 0; x < 7; x++) { c = HEART[y].charAt(x); if (c !== '.') { g.fillStyle = pal[c]; g.fillRect(x, y, 1, 1); } }
  }
  function paintHearts(L) {
    var st = NEU.plat && NEU.plat.state, hp = st ? st.hp : 0, max = (L && L.hp) || 0, i, cv, nodes;
    if (max !== hpMax) {
      hpMax = max; hpShown = -1; hpEl.innerHTML = '';
      for (i = 0; i < max; i++) { cv = document.createElement('canvas'); cv.width = 7; cv.height = 7; cv.className = 'tphud__heart'; hpEl.appendChild(cv); }
    }
    if (hp === hpShown) return;
    hpnEl.textContent = hp + '/' + max;
    if (hpShown > hp && !reduced() && !(NEU.motion && NEU.motion.calmFlash && NEU.motion.calmFlash())) { hurtT = 0.35; hpEl.classList.add('is-hurt'); }
    nodes = hpEl.children;
    for (i = 0; i < nodes.length; i++) { nodes[i].width = 7; heartPaint(nodes[i], i < hp); }
    hpShown = hp; hpEl.setAttribute('data-hp', hp);
  }

  /* the band fades while the hero stands behind it, so it never hides the player at floor level */
  function paintClear() {
    var P = NEU.plat, h = P.hero && P.hero(), c = P.cam && P.cam(), v = P.view && P.view(), r, x, y, on, dpr, sc;
    if (!h || !c || !v) return;
    /* plat scale is DEVICE px (canvas is innerWidth*dpr); strip rect is CSS px, so /dpr like
       plat spawnScreen, letterbox offset (ox/oy in draw) included */
    dpr = window.devicePixelRatio || 1; sc = v.scale / dpr;
    var nowMs = performance.now();
    if (!hpRect || nowMs - hpRectAt > 250) { hpRect = hpRowEl.getBoundingClientRect(); hpRectAt = nowMs; }
    r = hpRect;
    x = (h.x - c.x) * sc + Math.round((Math.round(window.innerWidth * dpr) - v.w * v.scale) / 2) / dpr;
    y = (h.y - c.y) * sc + Math.round((Math.round(window.innerHeight * dpr) - v.h * v.scale) / 2) / dpr;
    on = x + 12 * sc > r.left && x - 12 * sc < r.right && y > r.top && y - 28 * sc < r.bottom;
    if (on !== clear) { clear = on; el.classList.toggle('is-clear', on); }
  }

  function reduced() {
    return document.documentElement.classList.contains('rm') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function itemDef(slot) {
    if (slot === 'heal') return { id: 'mend', name: 'HEAL', kind: 'spell', fx: 'heal', stats: {} };
    var d = NEU.items && NEU.items.get ? NEU.items.get(NEU.save && NEU.save.equipped ? NEU.save.equipped(slot) : '') : null;
    if (!d && demo) d = (NEU.items && NEU.items.get && NEU.items.get('axe')) || { id: slot, name: slot.toUpperCase(), kind: 'spell', stats: { tp: 25 } };
    return d;
  }

  function paintChips(k) {
    var i, s, def, cost, cv;
    for (i = 0; i < SLOTS.length; i++) {
      s = SLOTS[i];
      def = itemDef(s.key);
      var node = chips[s.key];
      /* the dungeon swings the axe on Z; the equipped blade is only for the boss rooms */
      if (dock && s.key === 'melee' && NEU.items && NEU.items.get && NEU.items.get('axe')) def = NEU.items.get('axe');
      if (!def) { node.hidden = true; continue; }
      node.hidden = false;
      if (s.key === 'melee' && k.noMelee && !dock) node.classList.add('is-off'); else node.classList.remove('is-off');
      if (!node.__icon) {
        cv = node.querySelector('canvas');
        if (NEU.itemIcon && cv) { NEU.itemIcon(cv, def); node.__icon = def.id; }
      } else if (node.__icon !== def.id && NEU.itemIcon) {
        cv = node.querySelector('canvas'); NEU.itemIcon(cv, def); node.__icon = def.id;
      }
      cost = node.querySelector('.tphud__cost');
      if (s.cd) cost.textContent = '';
      else {
        var tp = def.stats && def.stats.tp;
        cost.textContent = tp ? Math.round(tp) + '%' : '';
      }
      node.title = def.name + (def.desc ? ' — ' + def.desc : '');
      node.setAttribute('role', s.cd === 'melee' || s.cd === 'ranged' ? 'img' : 'button'); node.setAttribute('aria-label', def.name);
    }
  }

  /* The dungeon's kit while a dungeon level is the live plat level. The kit is born in onOpen, before plat
     sets activeMinigame to 'plat', so it never carries that tag; a closed nested mode may also have nulled
     the flag. Level and liveness decide, not the tag, and a stale kit never matches a closed plat. */
  function dungeonKit() {
    var L = NEU.plat && NEU.plat.level0 ? NEU.plat.level0() : null;
    if (!L || L.tileset !== 'dungeon' || !NEU.plat.running()) return null;
    return L.kit || (NEU.dgnFoes && NEU.dgnFoes.kit ? NEU.dgnFoes.kit() : null);
  }

  /* The kit that is actually live: a minigame kit while its minigame runs,
     or the dungeon's kit while a dungeon level is the open plat level. */
  function pick() {
    var m = NEU.activeMinigame, cands = [], i;
    var draedon = document.getElementById('draedon');
    if (m === 'draedon' && draedon && !draedon.hidden && NEU.kitLive) return NEU.kitLive;
    if (m === 'plat' || !m) return dungeonKit() || (demo ? DEMO_KIT : null);
    if (NEU.kitLive) cands.push(NEU.kitLive);
    for (i = 0; i < cands.length; i++) if (cands[i]._mini && cands[i]._mini === m) return cands[i];
    return demo ? DEMO_KIT : null;
  }

  /* one signed percent for the gain/spend flash; text, so calm motion keeps it */
  function deltaT(evs) {
    var sum = 0, i;
    for (i = 0; i < evs.length; i++) sum += evs[i];
    deltaEl.textContent = (sum > 0 ? '+' : '-') + Math.abs(Math.round(sum * 100)) + '%';
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!el) return;
    var now = ts || 0, dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    var k = pick(), isDock = !!k && k === dungeonKit(), id, txt;
    if (isDock !== dock) {
      dock = isDock; el.classList.toggle('is-dock', dock); hpShown = -1; if (k && !el.hidden) paintChips(k);
      if (dock) { el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'player status'); el.removeAttribute('aria-hidden'); }
      else { el.removeAttribute('role'); el.removeAttribute('aria-label'); el.setAttribute('aria-hidden', 'true'); }
    }
    /* the tier tag is a dock-only reading of the one difficulty authority */
    if (dock && NEU.diff && NEU.diff.glyph) {
      id = String(NEU.diff.name()).toLowerCase();
      txt = id === 'bot' ? 'BOT' : NEU.diff.glyph() + ' ' + NEU.diff.name().toUpperCase();   /* BOT is a word of its own: big, rainbow, in 3D (CSS) */
      if (tierEl.textContent !== txt) tierEl.textContent = txt;
      if (tierEl.getAttribute('data-tier') !== id) tierEl.setAttribute('data-tier', id);
    } else if (tierEl.textContent) { tierEl.textContent = ''; tierEl.removeAttribute('data-tier'); }
    if (k !== kit) {
      kit = k; shown = kit ? kit.tp : 0;
      if (kit && !el.hidden) paintChips(kit);
    }
    if (!kit) { if (!el.hidden) el.hidden = true; return; }
    if (el.hidden) { el.hidden = false; shown = kit.tp; paintChips(kit); }
    if (dock) {
      if (scale() !== hs) { hs = scale(); el.style.setProperty('--hs', hs); }
      paintHearts(NEU.plat.level0()); paintClear();   /* hearts and the difficulty only: no chips, key labels or heal icons here */
      if (hurtT > 0 && (hurtT -= dt) <= 0) hpEl.classList.remove('is-hurt');
    }
    var target = kit.tp, evs = kit.drainTp ? kit.drainTp() : [], i, hasGain = false, hasSpend = false;
    for (i = 0; i < evs.length; i++) {
      if (evs[i] > 0.0001) hasGain = true;
      else if (evs[i] < -0.0001) hasSpend = true;
    }
    /* A gain and a spend inside one frame still reads as a spend: the
       player just paid TP, whatever grazed in the same beat. Gain -> spend
       upgrades at once; spend -> gain waits out the flash, so colour flips
       at most every 0.4 s (<= 3 Hz). */
    if (hasSpend) {
      if (flashT <= 0 || el.classList.contains('is-gain')) {
        flashT = 0.4; el.classList.add('is-spend'); el.classList.remove('is-gain'); deltaT(evs);
      }
    } else if (hasGain && flashT <= 0) {
      flashT = 0.4; el.classList.add('is-gain'); el.classList.remove('is-spend'); deltaT(evs);
    }
    if (flashT > 0) {
      flashT -= dt;
      if (flashT <= 0) { el.classList.remove('is-gain'); el.classList.remove('is-spend'); deltaEl.textContent = ''; }
    }
    if (reduced()) shown = target;
    else shown += (target - shown) * Math.min(1, dt * 10);
    if (Math.abs(target - shown) < 0.0005) shown = target;
    var numTxt = Math.round(shown * 100) + '%';
    if (numTxt !== lastNum) { lastNum = numTxt; num.textContent = numTxt; }
    var pctStr = (shown * 100).toFixed(1) + '%';
    if (pctStr !== lastFillW) { lastFillW = pctStr; fill.style.width = pctStr; }
    var hStr = dock ? pctStr : '';
    if (hStr !== lastFillH) { lastFillH = hStr; fill.style.height = hStr; }   /* the dock's gauge is a column */
    var cds = kit.cooldowns ? kit.cooldowns() : null, j;
    for (j = 0; j < SLOTS.length; j++) {
      var s = SLOTS[j], node = chips[s.key];
      if (!node || node.hidden) continue;
      var ov = node.querySelector('.tphud__cd');
      if (cds && s.cd) ov.style.height = (Math.round((cds[s.cd] || 0) * 100)) + '%';
      else ov.style.height = '0%';
    }
  }

  function start() {
    if (!el) build();
    if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* the HUD scale the Scal fight uses (its quarter steps above 860 x 660), so the panel and the boss bar match it at every window size */
  function scale() { return NEU.scal && NEU.scal.scaleFor ? NEU.scal.scaleFor(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1) : 1; }
  /* P0-42: hide ambient chrome below .tbox (CSS owns the list); PNG export reuses the largest live canvas. */
  /* P2-8: hidden UI is photo mode - freeze sim+draw, bounded free-look
     (arrows/WASD pan, +/- engine zoom, P PNG, Esc/chip exit). A dummy kernel
     scene on top pauses every kernel scene (plat included); engine gates via
     frozenNow + draw skip. Exit resets the kernel clock (last=0, the perf
     visibilitychange pattern) so resume carries no dt debt. */
  var photoFrozen = false, photoDirty = false, photoZoom = 1;
  var PHOTO_ZOOMS = [1, 1.25, 1.5, 1.75, 2], PHOTO_PAN = 32;
  function photoEng() { return (NEU.engine && NEU.engine.running && NEU.engine.api && NEU.engine.debug) ? NEU.engine : null; }
  function photoPan(dx, dy) {
    if (!photoFrozen) return false;
    if (NEU.plat && NEU.plat.running && NEU.plat.running() && NEU.plat.panCam) return NEU.plat.panCam(dx, dy);
    var E = photoEng(), d, v;
    if (!E || !E.api.cam) return false;
    d = E.debug; v = d.view;
    E.api.cam.to(d.cam.x + v.w / 2 + dx, d.cam.y + (v.uh || v.h) / 2 + dy, 0);
    photoDirty = true;
    return true;
  }
  function photoZoomStep(dir) {
    if (!photoFrozen) return false;
    var i = PHOTO_ZOOMS.indexOf(photoZoom);
    i = Math.max(0, Math.min(PHOTO_ZOOMS.length - 1, (i < 0 ? 0 : i) + (dir > 0 ? 1 : -1)));
    photoZoom = PHOTO_ZOOMS[i];
    var E = photoEng();
    if (E && E.api.cam && E.api.cam.zoom) E.api.cam.zoom(photoZoom, 0);
    return true;
  }
  function setUIHidden(on) {
    on = !!on;
    document.documentElement.classList.toggle('ui-hidden', on);
    if (chip) chip.hidden = !on;
    if (on && !photoFrozen) {
      photoFrozen = true; photoDirty = false; photoZoom = 1;
      if (NEU.kernel) {
        if (NEU.kernel.register && !(NEU.kernel.scenes && NEU.kernel.scenes.photoMode))
          NEU.kernel.register('photoMode', { tick: function () {}, running: function () { return photoFrozen; } });
        NEU.kernel.push('photoMode');
      }
      var E = photoEng();
      if (E && E.api.cam) E.api.cam.hold();
    } else if (!on && photoFrozen) {
      photoFrozen = false; photoDirty = false; photoZoom = 1;
      if (NEU.kernel) {
        if (NEU.kernel.current && NEU.kernel.current() === 'photoMode') NEU.kernel.pop();
        if (NEU.kernel.resetClock) NEU.kernel.resetClock();
      }
      var E2 = photoEng();
      if (E2 && E2.api.cam) { if (E2.api.cam.zoom) E2.api.cam.zoom(1, 0); if (E2.api.cam.release) E2.api.cam.release(); }
    }
    return on;
  }
  window.addEventListener('keydown', function (e) {
    if (!photoFrozen || e.type !== 'keydown') return;
    var routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (routed.swallow && routed.to !== 'Escape') return;
    var k = routed.to, handled = true;
    if (k === 'Escape') setUIHidden(false);
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') photoPan(-PHOTO_PAN, 0);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') photoPan(PHOTO_PAN, 0);
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') photoPan(0, -PHOTO_PAN);
    else if (k === 'ArrowDown' || k === 's' || k === 'S') photoPan(0, PHOTO_PAN);
    else if (k === '+' || k === '=') photoZoomStep(1);
    else if (k === '-' || k === '_') photoZoomStep(-1);
    else if (k === 'p' || k === 'P') exportPNG();
    else handled = false;
    if (handled) { if (e.preventDefault) e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); }
  }, true);
  function exportPNG() {
    var best = null, bestArea = 0, nodes = document.querySelectorAll('canvas'), i, r, area;
    for (i = 0; i < nodes.length; i++) {
      if (!nodes[i].width || !nodes[i].height) continue;
      r = nodes[i].getBoundingClientRect();
      area = r.width * r.height;
      if (area > bestArea) { best = nodes[i]; bestArea = area; }
    }
    if (!best) return false;
    requestAnimationFrame(function () {
      try {
        var cv = document.createElement('canvas');
        cv.width = best.width; cv.height = best.height;
        cv.getContext('2d').drawImage(best, 0, 0);
        cv.toBlob(function (b) {
          if (!b || !window.URL) return;
          var a = document.createElement('a'), url = window.URL.createObjectURL(b);
          a.href = url; a.download = 'neu.png';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { window.URL.revokeObjectURL(url); }, 1000);
        }, 'image/png');
      } catch (e) { /* tainted canvas: nothing to save */ }
    });
    return true;
  }
  NEU.tphud = {
    pick: pick, frame: frame, scale: scale, setUIHidden: setUIHidden, exportPNG: exportPNG,
    pan: photoPan, zoomStep: photoZoomStep,
    /* the studio's "show the fight HUD": the strip with sample numbers while no fight owns it */
    demo: function (on) {
      if (on === undefined) return demo;
      demo = !!on;
      if (demo) { start(); paintChips(pick()); }
      else if (el && !pick()) el.hidden = true;
      return demo;
    },
    get photoFrozen() { return photoFrozen; },
    get photoDirty() { return photoDirty; },
    set photoDirty(v) { photoDirty = !!v; },
    get photoLook() { return { zoom: photoZoom }; }
  };
})();
