/* pie.ts — radial marking menu on holding F2 (tap F2 toggles the full menu).
   Follows Don Hopkins / Kurtenbach & Buxton / Blender rules: 8 fixed compass slots,
   central dead zone, pre-draw quick flicks, directional vector & ink trail,
   click while holding to repeat a slice, Escape/right-click step back one level. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU, S: any = NEU.studio, h = S.h;
  var SVG = 'http://www.w3.org/2000/svg';
  var SIZES: any = { small: 320, normal: 380, large: 440 };

  var CSS = '#studioPie{position:fixed;inset:0;z-index:2147483647;font:14px/1.15 "Pixelify Sans",monospace;user-select:none;touch-action:none}' +
    '#studioPie[hidden]{display:none!important}' +
    '#studioPie .sp-ring{position:fixed;pointer-events:none}' +
    '#studioPie svg.sp-svg{display:block}' +
    '#studioPie svg.sp-trail{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none}' +
    '#studioPie path.sp-w{fill:#08080BEA;stroke:#5C5C70;stroke-width:1.5}' +
    '#studioPie path.sp-w.sp-on{fill:#1E192E}' +
    '#studioPie path.sp-w.sp-hot{fill:#2A2240;stroke:#B892FF;stroke-width:2}' +
    '#studioPie path.sp-w.sp-off{fill:#08080BC4;stroke:#2E2E3A}' +
    '#studioPie circle.sp-c{fill:#08080BF2;stroke:#EDE7DE;stroke-width:1.5}' +
    '#studioPie circle.sp-c.sp-hot{stroke:#B892FF;stroke-width:2}' +
    '#studioPie line.sp-vec{stroke:#5C5C7088;stroke-width:1.5;pointer-events:none}' +
    '#studioPie line.sp-vec.sp-hot{stroke:#B892FF66;stroke-width:2}' +
    '#studioPie circle.sp-dot{fill:#B892FF;pointer-events:none}' +
    '#studioPie polyline.sp-ink{fill:none;stroke:#B892FF99;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '#studioPie .sp-lbl{position:absolute;width:104px;margin:-24px 0 0 -52px;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#EDE7DE;pointer-events:none;overflow:hidden;line-height:1.05}' +
    '#studioPie .sp-lbl.sp-off{color:#6E6A7C}' +
    '#studioPie .sp-lbl.sp-hot{color:#FFFFFF}' +
    '#studioPie .sp-lbl small{font-size:12px;color:#B892FF;line-height:1.1;margin-top:2px}' +
    '#studioPie .sp-lbl span{display:block;max-width:100px;max-height:32px;overflow:hidden;white-space:normal;overflow-wrap:anywhere}' +
    '#studioPie .sp-hub{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;color:#A9A4B6;font-size:13px;pointer-events:none;overflow:hidden}' +
    '#studioPie .sp-tip{position:absolute;left:50%;transform:translateX(-50%);max-width:360px;padding:2px 8px;background:#08080BF2;border:1px solid #5C5C70;color:#EDE7DE;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}' +
    '#studioPie .sp-tip[hidden]{display:none}';

  var root: any = null, ring: any = null, svg: any = null, trailSvg: any = null, inkEl: any = null;
  var vecEl: any = null, dotEl: any = null, tip: any = null;
  var holding = false, sticky = false, isOpen = false, timer: any = 0;
  var mx = 0, my = 0, moved = false, downX = 0, downY = 0, cx = 0, cy = 0;
  var size = 380, half = 190, deadR = 40, outerR = 166, labelR = 112, holdMs = 180, flickPx = 24;
  var items: any[] = [], trail: string[] = [], subName = '', hot = -1, firedAt = -2;
  var wasRate = 1, lastRate = 1, clockHeld = false;

  function loadMetrics() {
    var p = S.prefs || {};
    size = SIZES[p.pieSize] || 380;
    half = size / 2;
    deadR = Math.max(24, Math.min(64, Number(p.pieDeadR) || 40));
    outerR = half - 24;
    labelR = Math.round(deadR + (outerR - deadR) * 0.58);
    holdMs = Math.max(100, Math.min(450, Number(p.pieHoldMs) || 180));
    flickPx = Math.max(18, Math.round(deadR * 0.6));
  }
  function trailOn() { return S.prefs.pieTrail !== false; }

  function ensure() {
    if (root) return;
    document.head.appendChild(h('style', { text: CSS }));
    ring = h('div', { 'class': 'sp-ring' });
    tip = h('div', { 'class': 'sp-tip', hidden: 'hidden' });
    trailSvg = svgEl('svg', { 'class': 'sp-trail' });
    inkEl = svgEl('polyline', { 'class': 'sp-ink', points: '' });
    trailSvg.appendChild(inkEl);
    root = h('div', { id: 'studioPie', role: 'menu', 'aria-label': 'quick menu', hidden: 'hidden' }, [trailSvg, ring]);
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'contextmenu', 'wheel', 'touchstart'].forEach(function (t) {
      root.addEventListener(t, function (e) {
        if (!isOpen) return;
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        if (t === 'pointerdown') onDown(e);
      });
    });
    root.addEventListener('contextmenu', function (e) {
      if (!isOpen) return;
      e.preventDefault();
      if (subName) openSub('');
      else close();
    });
    document.body.appendChild(root);
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG, tag), k;
    for (k in attrs) el.setAttribute(k, String(attrs[k]));
    return el;
  }
  function short(s, max?) { s = String(s || ''); max = max || 24; return s.length > max ? s.slice(0, max - 2) + '..' : s; }
  function cmd(id) { return S.find(id); }
  function cmds(prefix) { return S.commands().filter(function (c) { return c.id.indexOf(prefix) === 0; }); }
  function rateTag(r) { return r === 0 ? 'paused' : r === 0.1 ? '0.1x' : r === 0.25 ? '0.25x' : r === 0.5 ? '0.5x' : r === 1 ? '1x' : r + 'x'; }
  function speedLabel(r) { return r === 0 ? 'stopped' : r === 0.1 ? 'tenth speed' : r === 0.25 ? 'quarter speed' : r === 0.5 ? 'half speed' : r === 1 ? 'full speed' : r + ' x speed'; }
  function activeRate() { return clockHeld ? wasRate : S.clock.rate; }
  function say(t) { if (S.toast) S.toast(t); }

  function pushTrail(x, y) {
    if (!trailOn() || !inkEl) return;
    var last = trail.length ? trail[trail.length - 1].split(',') : null;
    if (last) {
      var dx = x - Number(last[0]), dy = y - Number(last[1]);
      if (dx * dx + dy * dy < 16) return;
    }
    trail.push(Math.round(x) + ',' + Math.round(y));
    if (trail.length > 40) trail.shift();
    inkEl.setAttribute('points', trail.join(' '));
  }
  function clearTrail() { trail.length = 0; if (inkEl) inkEl.setAttribute('points', ''); }

  function toggleClock() {
    if (clockHeld) {
      if (wasRate) { lastRate = wasRate; wasRate = 0; }
      else wasRate = lastRate || 1;
      say(speedLabel(wasRate));
    } else {
      if (S.clock.rate) lastRate = S.clock.rate;
      S.clock.toggle();
      say(speedLabel(S.clock.rate));
    }
  }
  function stepClock() {
    S.clock.step();
    if (clockHeld) wasRate = 0;
    say('one frame on, time stopped');
  }
  function pickSpeed(r) {
    lastRate = r;
    if (clockHeld) wasRate = r;
    else S.clock.set(r);
    say(speedLabel(r));
  }
  function cmdItem(id, label) {
    var c = cmd(id);
    if (!c) return { label: label, off: true };
    var on = c.on ? !!c.on() : undefined;
    return { label: label, full: c.label, on: on, run: function () { S.run(id); } };
  }

  /* 8 fixed compass slices clockwise from North: time (N/NE/E), boss (SE/S/SW), moments (W), more (NW).
     Unavailable slots stay in place dimmed rather than shifting neighbours. */
  function rootItems() {
    var fight = S.boss && S.boss.fight ? S.boss.fight() : null;
    var r = activeRate();
    var recent = fight && S.boss.recent ? S.boss.recent() : [];
    var mCount = S.moments && S.moments.count ? S.moments.count() : (S.prefs.moments || []).length;
    return [
      { label: r === 0 ? 'run' : 'stop', full: r === 0 ? 'run time' : 'stop time', badge: r === 0 ? 'paused' : '', on: r === 0 ? true : undefined, run: toggleClock },
      { label: 'one frame', full: 'advance one frame', run: stepClock },
      { label: 'speed ▸', full: 'game speed: ' + speedLabel(r), badge: rateTag(r), sub: 'speed' },
      { label: 'phases ▸', full: fight ? 'jump to a phase' : 'no fight running', sub: 'phases', off: !fight },
      { label: 'attack again', full: fight ? 'last attack once more' : 'no fight running', off: !fight, run: function () { S.run('boss.again'); } },
      { label: fight ? 'attacks ▸' : 'start fight ▸', full: fight ? 'force a recent attack' : 'start a boss fight', sub: 'attacks', off: fight ? !recent.length : false },
      { label: 'moments ▸', full: 'save or load a moment', badge: mCount ? mCount + ' saved' : '', sub: 'moments' },
      { label: 'more ▸', full: 'cheats, restart, retry, search', sub: 'more' }
    ];
  }

  function subItems(name) {
    var fight = S.boss && S.boss.fight ? S.boss.fight() : null;
    if (name === 'speed') {
      /* 4 cardinal directions clockwise from North: full → half → quarter → tenth */
      var r = activeRate();
      return [
        { label: 'full', full: 'full speed (1x)', on: r === 1 ? true : undefined, run: function () { pickSpeed(1); } },
        { label: 'half', full: 'half speed (0.5x)', on: r === 0.5 ? true : undefined, run: function () { pickSpeed(0.5); } },
        { label: 'quarter', full: 'quarter speed (0.25x)', on: r === 0.25 ? true : undefined, run: function () { pickSpeed(0.25); } },
        { label: 'tenth', full: 'tenth speed (0.1x)', on: r === 0.1 ? true : undefined, run: function () { pickSpeed(0.1); } }
      ];
    }
    if (name === 'phases') {
      if (!fight) return [];
      return cmds('boss.phase:' + fight + ':').slice(0, 8).map(function (c) {
        var lbl = c.label.replace(/^phase:\s*/, '').replace(/\s*\([^)]*\)$/, '');
        return { label: short(lbl, 24), full: c.label, run: function () { S.run(c.id); } };
      });
    }
    if (name === 'attacks') {
      if (!fight) {
        return cmds('boss.start:').slice(0, 8).map(function (c) {
          var lbl = c.label.replace(/^start:\s*/, '');
          return { label: short(lbl, 24), full: c.label, run: function () { S.run(c.id); } };
        });
      }
      return (S.boss.recent ? S.boss.recent() : []).slice(0, 8).map(function (atkId) {
        var c = cmd('boss.force:' + fight + ':' + atkId);
        var lbl = c ? c.label.replace(/^force:\s*/, '').replace(/\s*\([^)]*\)$/, '') : atkId;
        return { label: short(lbl, 24), full: c ? c.label : atkId, off: !c, run: c ? function () { S.run(c.id); } : null };
      });
    }
    if (name === 'moments') {
      var out: any[] = [cmdItem('moment.save', 'save'), cmdItem('moment.load', 'last')];
      cmds('moment.load:').slice(0, 6).forEach(function (c) {
        var lbl = c.label.replace(/^go back to:\s*/, '');
        out.push({ label: short(lbl, 24), full: c.label, run: function () { S.run(c.id); } });
      });
      return out;
    }
    if (name === 'more') {
      var safe = cmd('cheat.safe'), boxes = cmd('cheat.boxes'), cmp = cmd('config.compare'), retry = cmd('boss.retryDeath');
      return [
        { label: 'cannot be hurt', full: 'cannot be hurt', on: safe && safe.on ? !!safe.on() : undefined, off: !safe, run: function () { S.run('cheat.safe'); } },
        { label: 'hit boxes', full: 'show hit boxes', on: boxes && boxes.on ? !!boxes.on() : undefined, off: !boxes, run: function () { S.run('cheat.boxes'); } },
        { label: 'restart fight', full: 'restart the fight', off: !cmd('boss.restart'), run: function () { S.run('boss.restart'); } },
        { label: 'boss to 1 hp', full: 'boss to 1 health', off: !cmd('boss.kill'), run: function () { S.run('boss.kill'); } },
        { label: 'retry on death', full: 'retry saved moment on death', on: retry && retry.on ? !!retry.on() : undefined, off: !retry, run: function () { S.run('boss.retryDeath'); } },
        { label: cmp && cmp.on && cmp.on() ? 'mine' : 'shipped', full: cmp && cmp.on && cmp.on() ? 'show your changes' : 'show as shipped', on: cmp && cmp.on && cmp.on() ? true : undefined, off: !cmp, run: function () { S.run('config.compare'); } },
        { label: 'search', full: 'search everything (Ctrl K)', closeAfter: true, run: function () { close(); S.run('menu.search'); } }
      ];
    }
    return [];
  }

  function wedgePath(a0, a1) {
    var x0 = half + Math.cos(a0) * outerR, y0 = half + Math.sin(a0) * outerR;
    var x1 = half + Math.cos(a1) * outerR, y1 = half + Math.sin(a1) * outerR;
    var xi0 = half + Math.cos(a1) * deadR, yi0 = half + Math.sin(a1) * deadR;
    var xi1 = half + Math.cos(a0) * deadR, yi1 = half + Math.sin(a0) * deadR;
    var big = a1 - a0 > Math.PI ? 1 : 0;
    return 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
      ' A' + outerR + ' ' + outerR + ' 0 ' + big + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
      ' L' + xi0.toFixed(1) + ' ' + yi0.toFixed(1) +
      ' A' + deadR + ' ' + deadR + ' 0 ' + big + ' 0 ' + xi1.toFixed(1) + ' ' + yi1.toFixed(1) + ' Z';
  }

  function sliceAt(px, py, ox, oy, count) {
    if (!count) return -1;
    var dx = px - ox, dy = py - oy;
    if (dx * dx + dy * dy < deadR * deadR) return -1;
    var a = Math.atan2(dy, dx) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    var step = (Math.PI * 2) / count;
    return Math.floor((a + step / 2) / step) % count;
  }

  function render() {
    var n = items.length;
    ring.textContent = '';
    ring.style.width = size + 'px';
    ring.style.height = size + 'px';
    ring.style.left = (cx - half) + 'px';
    ring.style.top = (cy - half) + 'px';
    svg = svgEl('svg', { 'class': 'sp-svg', viewBox: '0 0 ' + size + ' ' + size, width: size, height: size });
    if (n) {
      var step = (Math.PI * 2) / n;
      for (var i = 0; i < n; i++) {
        var it = items[i], a = -Math.PI / 2 + i * step, a0 = a - step / 2, a1 = a + step / 2;
        var cls = 'sp-w' + (it.off ? ' sp-off' : '') + (it.on ? ' sp-on' : '');
        svg.appendChild(svgEl('path', { d: wedgePath(a0, a1), 'class': cls, 'data-i': i }));
      }
    }
    svg.appendChild(svgEl('circle', { cx: half, cy: half, r: deadR, 'class': 'sp-c' }));
    vecEl = svgEl('line', { 'class': 'sp-vec', x1: half, y1: half, x2: half, y2: half, style: 'display:none' });
    dotEl = svgEl('circle', { 'class': 'sp-dot', cx: half, cy: half, r: 3, style: 'display:none' });
    svg.appendChild(vecEl);
    svg.appendChild(dotEl);
    ring.appendChild(svg);
    for (var j = 0; j < n; j++) {
      var item = items[j], ang = -Math.PI / 2 + j * ((Math.PI * 2) / n);
      var lx = half + Math.cos(ang) * labelR, ly = half + Math.sin(ang) * labelR;
      var note = item.badge || (item.on === true ? 'on' : item.on === false ? 'off' : '');
      var lbl = h('div', { 'class': 'sp-lbl' + (item.off ? ' sp-off' : ''), 'data-i': j, style: 'left:' + lx.toFixed(1) + 'px;top:' + ly.toFixed(1) + 'px' }, [
        h('span', { text: item.label }),
        note ? h('small', { text: note }) : null
      ]);
      ring.appendChild(lbl);
    }
    var hubS = deadR * 2 - 8;
    ring.appendChild(h('div', { 'class': 'sp-hub', style: 'left:' + (half - deadR + 4) + 'px;top:' + (half - deadR + 4) + 'px;width:' + hubS + 'px;height:' + hubS + 'px', text: subName ? 'back' : 'cancel' }));
    ring.appendChild(tip);
    paintHot();
  }

  function paintVector() {
    if (!vecEl || !dotEl) return;
    var dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy);
    if (!moved || d < 4) { vecEl.style.display = 'none'; dotEl.style.display = 'none'; return; }
    var len = Math.min(d, outerR + 4), ux = dx / d, uy = dy / d;
    var x1 = half + ux * Math.min(d, deadR), y1 = half + uy * Math.min(d, deadR);
    var x2 = half + ux * len, y2 = half + uy * len;
    var rx = half + ux * deadR, ry = half + uy * deadR;
    if (d <= deadR) { vecEl.style.display = 'none'; dotEl.setAttribute('cx', (half + dx).toFixed(1)); dotEl.setAttribute('cy', (half + dy).toFixed(1)); dotEl.style.display = ''; return; }
    vecEl.setAttribute('x1', x1.toFixed(1)); vecEl.setAttribute('y1', y1.toFixed(1));
    vecEl.setAttribute('x2', x2.toFixed(1)); vecEl.setAttribute('y2', y2.toFixed(1));
    vecEl.classList.toggle('sp-hot', hot >= 0 && !items[hot].off);
    vecEl.style.display = '';
    dotEl.setAttribute('cx', rx.toFixed(1)); dotEl.setAttribute('cy', ry.toFixed(1)); dotEl.style.display = '';
  }

  function paintHot() {
    if (!svg) return;
    var paths = svg.querySelectorAll('path.sp-w'), lbls = ring.querySelectorAll('.sp-lbl');
    for (var i = 0; i < paths.length; i++) paths[i].classList.toggle('sp-hot', i === hot && !items[i].off);
    for (var j = 0; j < lbls.length; j++) lbls[j].classList.toggle('sp-hot', j === hot && !items[j].off);
    var c = svg.querySelector('circle.sp-c');
    if (c) c.classList.toggle('sp-hot', hot < 0);
    var hub = ring.querySelector('.sp-hub');
    if (hub) hub.textContent = hot < 0 ? (subName ? 'back' : 'cancel') : short(subName || 'menu', 12);
    paintVector();
    var it = hot >= 0 ? items[hot] : null;
    if (it && it.full) {
      var st = it.badge ? ' (' + it.badge + ')' : it.on === true ? ': on' : it.on === false ? ': off' : '';
      tip.textContent = it.full + st;
      tip.style.top = (cy + half + 32 > document.documentElement.clientHeight ? -28 : size + 4) + 'px';
      tip.hidden = false;
    } else tip.hidden = true;
  }

  function openSub(name) {
    subName = name;
    items = name ? subItems(name) : rootItems();
    if (name && !items.length) { say('nothing here yet'); subName = ''; items = rootItems(); }
    hot = -1; firedAt = -2;
    render();
  }

  function open(x, y) {
    loadMetrics();
    ensure();
    if (isOpen) return;
    if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys();
    cx = Math.max(half + 8, Math.min(Math.max(half + 8, document.documentElement.clientWidth - half - 8), x));
    cy = Math.max(half + 8, Math.min(Math.max(half + 8, document.documentElement.clientHeight - half - 8), y));
    if (!clockHeld) {
      clockHeld = true;
      wasRate = S.clock.rate;
      if (wasRate) lastRate = wasRate;
      S.clock.set(0);
    }
    isOpen = true; sticky = false;
    root.hidden = false;
    openSub('');
    hot = sliceAt(mx, my, cx, cy, items.length);
    paintHot();
  }

  function close() {
    clearTimeout(timer); timer = 0;
    holding = false; sticky = false;
    clearTrail();
    if (!isOpen) return;
    isOpen = false;
    if (root) root.hidden = true;
    subName = ''; items = []; hot = -1; firedAt = -2;
    if (clockHeld) {
      clockHeld = false;
      S.clock.set(wasRate);
    }
  }

  function runItem(it) {
    if (!it || it.off) return false;
    if (it.sub) { openSub(it.sub); return 'sub'; }
    if (it.run) {
      try { it.run(); } catch (e) { if (window.console) console.error('studio: pie', e); }
    }
    if (it.closeAfter) return 'closed';
    return 'ran';
  }

  function onDown(e) {
    if (!isOpen) return;
    if (e.button === 2) return;
    var i = sliceAt(e.clientX, e.clientY, cx, cy, items.length);
    hot = i; paintHot();
    if (i < 0) {
      if (subName) openSub('');
      else close();
      return;
    }
    var dx = e.clientX - cx, dy = e.clientY - cy;
    if (sticky && dx * dx + dy * dy > (outerR + 8) * (outerR + 8)) { close(); return; }
    var it = items[i], res = runItem(it);
    if (res === 'closed') return;
    if (res === 'sub') { firedAt = -2; return; }
    if (res === 'ran') {
      if (sticky) { close(); return; }
      firedAt = i;
      items = subName ? subItems(subName) : rootItems();
      render();
      hot = sliceAt(e.clientX, e.clientY, cx, cy, items.length);
      paintHot();
    }
  }

  function onMove(e) {
    mx = e.clientX; my = e.clientY; moved = true;
    if (holding) pushTrail(mx, my);
    if (holding && !isOpen && timer) {
      var dx = mx - downX, dy = my - downY;
      if (dx * dx + dy * dy >= flickPx * flickPx) {
        clearTimeout(timer); timer = 0;
        open(downX, downY);
      }
    }
    if (!isOpen) return;
    var next = sliceAt(mx, my, cx, cy, items.length);
    if (next !== hot) {
      if (next !== firedAt) firedAt = -2;
      hot = next;
      paintHot();
    } else paintVector();
  }

  function flickBeforeOpen() {
    var dx = mx - downX, dy = my - downY;
    if (!moved || dx * dx + dy * dy < flickPx * flickPx) return false;
    var list = rootItems(), i = sliceAt(mx, my, downX, downY, list.length), it = i >= 0 ? list[i] : null;
    if (!it || it.off) return true;
    if (it.sub) { open(downX, downY); openSub(it.sub); sticky = true; return true; }
    runItem(it);
    return true;
  }

  function onKey(e) {
    var down = e.type === 'keydown', up = e.type === 'keyup';
    if (e.key === 'F2') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (down && !e.repeat) {
        if (sticky) { close(); return true; }
        loadMetrics();
        holding = true;
        downX = moved ? mx : Math.round(innerWidth / 2);
        downY = moved ? my : Math.round(innerHeight / 2);
        clearTrail(); pushTrail(downX, downY);
        clearTimeout(timer);
        timer = setTimeout(function () { timer = 0; if (holding) open(downX, downY); }, holdMs);
      } else if (up && holding) {
        holding = false;
        clearTimeout(timer); timer = 0;
        if (!isOpen) {
          var flicked = flickBeforeOpen();
          clearTrail();
          if (!flicked) S.show(!S.open);
        } else {
          var i = sliceAt(mx, my, cx, cy, items.length);
          if (i < 0) close();
          else if (i === firedAt) close();
          else {
            var it = items[i], res = runItem(it);
            if (res === 'sub') { sticky = true; clearTrail(); }
            else if (res !== 'closed') close();
          }
        }
      }
      return true;
    }
    if (!isOpen) return false;
    e.preventDefault(); e.stopImmediatePropagation();
    /* Blender rule: Escape and Backspace step back one level before closing */
    if (down && (e.key === 'Escape' || e.key === 'Backspace')) {
      if (subName) openSub('');
      else close();
    }
    return true;
  }

  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('blur', close);
  document.addEventListener('visibilitychange', function () { if (document.hidden) close(); });

  S.pie = {
    key: onKey,
    close: close,
    get open() { return isOpen; }
  };
})();
