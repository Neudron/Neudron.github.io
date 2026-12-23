/* pie.ts — radial menu on holding F2 (tap F2 toggles the full menu).
   Follows Don Hopkins / Blender rules: up to 8 fixed slices, dead centre,
   quick flicks before the menu draws, click while holding to repeat a slice. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU, S: any = NEU.studio, h = S.h;
  var HOLD_MS = 180, FLICK_PX = 24, SIZE = 380, HALF = SIZE / 2;
  var DEAD_R = 40, OUTER_R = 166, LABEL_R = 112;
  var SVG = 'http://www.w3.org/2000/svg';

  var CSS = '#studioPie{position:fixed;inset:0;z-index:2147483647;font:14px/1.15 "Pixelify Sans",monospace;user-select:none;touch-action:none}' +
    '#studioPie[hidden]{display:none!important}' +
    '#studioPie .sp-ring{position:fixed;width:' + SIZE + 'px;height:' + SIZE + 'px;pointer-events:none}' +
    '#studioPie svg{display:block;width:' + SIZE + 'px;height:' + SIZE + 'px}' +
    '#studioPie path.sp-w{fill:#08080BE8;stroke:#5C5C70;stroke-width:1.5}' +
    '#studioPie path.sp-w.sp-on{fill:#1E192E}' +
    '#studioPie path.sp-w.sp-hot{fill:#2A2240;stroke:#B892FF;stroke-width:2}' +
    '#studioPie path.sp-w.sp-off{fill:#08080BC4;stroke:#2E2E3A}' +
    '#studioPie circle.sp-c{fill:#08080BF2;stroke:#EDE7DE;stroke-width:1.5}' +
    '#studioPie circle.sp-c.sp-hot{stroke:#B892FF}' +
    '#studioPie .sp-lbl{position:absolute;width:104px;margin:-24px 0 0 -52px;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#EDE7DE;pointer-events:none;overflow:hidden;line-height:1.05}' +
    '#studioPie .sp-lbl.sp-off{color:#6E6A7C}' +
    '#studioPie .sp-lbl.sp-hot{color:#FFFFFF}' +
    '#studioPie .sp-lbl small{font-size:12px;color:#B892FF;line-height:1.1;margin-top:2px}' +
    '#studioPie .sp-lbl span{display:block;max-width:100px;max-height:32px;overflow:hidden;white-space:normal;overflow-wrap:anywhere}' +
    '#studioPie .sp-hub{position:absolute;left:' + (HALF - DEAD_R + 4) + 'px;top:' + (HALF - DEAD_R + 4) + 'px;width:' + (DEAD_R * 2 - 8) + 'px;height:' + (DEAD_R * 2 - 8) + 'px;display:flex;align-items:center;justify-content:center;text-align:center;color:#A9A4B6;font-size:13px;pointer-events:none;overflow:hidden}' +
    '#studioPie .sp-tip{position:absolute;left:50%;top:' + (SIZE + 4) + 'px;transform:translateX(-50%);max-width:340px;padding:2px 8px;background:#08080BF2;border:1px solid #5C5C70;color:#EDE7DE;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}' +
    '#studioPie .sp-tip[hidden]{display:none}';

  var root: any = null, ring: any = null, svg: any = null, tip: any = null;
  var holding = false, sticky = false, isOpen = false, timer: any = 0;
  var mx = 0, my = 0, moved = false, downX = 0, downY = 0, cx = 0, cy = 0;
  var items: any[] = [], subName = '', hot = -1, firedAt = -2;
  var wasRate = 1, lastRate = 1, clockHeld = false;

  function ensure() {
    if (root) return;
    document.head.appendChild(h('style', { text: CSS }));
    ring = h('div', { 'class': 'sp-ring' });
    tip = h('div', { 'class': 'sp-tip', hidden: 'hidden' });
    root = h('div', { id: 'studioPie', role: 'menu', 'aria-label': 'quick menu', hidden: 'hidden' }, [ring]);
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
  function short(s, max?) { s = String(s || ''); max = max || 16; return s.length > max ? s.slice(0, max - 2) + '..' : s; }
  function cmd(id) { return S.find(id); }
  function cmds(prefix) { return S.commands().filter(function (c) { return c.id.indexOf(prefix) === 0; }); }
  function speedLabel(r) { return r === 0 ? 'stopped' : r === 0.25 ? 'quarter speed' : r === 0.5 ? 'half speed' : r === 1 ? 'full speed' : r + ' x speed'; }
  function activeRate() { return clockHeld ? wasRate : S.clock.rate; }
  function say(t) { if (S.toast) S.toast(t); }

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
  function cmdItem(id, label, extra?) {
    var c = cmd(id);
    if (!c) return { label: label, off: true };
    var on = c.on ? !!c.on() : undefined;
    var out: any = {
      label: label, full: c.label, on: on,
      run: function () { S.run(id); },
      closeAfter: extra && extra.closeAfter
    };
    return out;
  }

  function rootItems() {
    var fight = S.boss && S.boss.fight ? S.boss.fight() : null;
    var r = activeRate();
    var recent = fight && S.boss.recent ? S.boss.recent() : [];
    var atkList = fight ? recent : cmds('boss.start:');
    return [
      { label: r === 0 ? 'run' : 'stop', full: r === 0 ? 'run time' : 'stop time', on: r === 0 ? true : undefined, run: toggleClock },
      { label: 'one frame', full: 'advance one frame', run: stepClock },
      { label: 'speed ▸', full: 'game speed: ' + speedLabel(r), sub: 'speed' },
      { label: 'phases ▸', full: fight ? 'jump to a phase' : 'no fight running', sub: 'phases', off: !fight },
      { label: 'attack again', full: fight ? 'last attack once more' : 'no fight running', off: !fight, run: function () { S.run('boss.again'); } },
      { label: fight ? 'attacks ▸' : 'start fight ▸', full: fight ? 'force a recent attack' : 'start a boss fight', sub: 'attacks', off: fight ? !atkList.length : false },
      { label: 'moments ▸', full: 'save or load a moment', sub: 'moments' },
      { label: 'more ▸', full: 'cheats, restart, search', sub: 'more' }
    ];
  }

  function subItems(name) {
    var fight = S.boss && S.boss.fight ? S.boss.fight() : null;
    if (name === 'speed') {
      var r = activeRate();
      return [
        { label: 'quarter', full: 'quarter speed (0.25x)', on: r === 0.25 ? true : undefined, run: function () { pickSpeed(0.25); } },
        { label: 'half', full: 'half speed (0.5x)', on: r === 0.5 ? true : undefined, run: function () { pickSpeed(0.5); } },
        { label: 'full', full: 'full speed (1x)', on: r === 1 ? true : undefined, run: function () { pickSpeed(1); } }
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
      var out: any[] = [
        cmdItem('moment.save', 'save'),
        cmdItem('moment.load', 'last')
      ];
      cmds('moment.load:').slice(0, 6).forEach(function (c) {
        var lbl = c.label.replace(/^go back to:\s*/, '');
        out.push({ label: short(lbl, 24), full: c.label, run: function () { S.run(c.id); } });
      });
      return out;
    }
    if (name === 'more') {
      var safe = cmd('cheat.safe'), boxes = cmd('cheat.boxes'), cmp = cmd('config.compare');
      return [
        { label: 'cannot be hurt', full: 'cannot be hurt', on: safe && safe.on ? !!safe.on() : undefined, off: !safe, run: function () { S.run('cheat.safe'); } },
        { label: 'hit boxes', full: 'show hit boxes', on: boxes && boxes.on ? !!boxes.on() : undefined, off: !boxes, run: function () { S.run('cheat.boxes'); } },
        { label: 'restart fight', full: 'restart the fight', off: !cmd('boss.restart'), run: function () { S.run('boss.restart'); } },
        { label: 'boss to 1 hp', full: 'boss to 1 health', off: !cmd('boss.kill'), run: function () { S.run('boss.kill'); } },
        { label: cmp && cmp.on && cmp.on() ? 'mine' : 'shipped', full: cmp && cmp.on && cmp.on() ? 'show your changes' : 'show as shipped', on: cmp && cmp.on && cmp.on() ? true : undefined, off: !cmp, run: function () { S.run('config.compare'); } },
        { label: 'search', full: 'search everything (Ctrl K)', closeAfter: true, run: function () { close(); S.run('menu.search'); } }
      ];
    }
    return [];
  }

  function wedgePath(a0, a1) {
    var x0 = HALF + Math.cos(a0) * OUTER_R, y0 = HALF + Math.sin(a0) * OUTER_R;
    var x1 = HALF + Math.cos(a1) * OUTER_R, y1 = HALF + Math.sin(a1) * OUTER_R;
    var xi0 = HALF + Math.cos(a1) * DEAD_R, yi0 = HALF + Math.sin(a1) * DEAD_R;
    var xi1 = HALF + Math.cos(a0) * DEAD_R, yi1 = HALF + Math.sin(a0) * DEAD_R;
    var big = a1 - a0 > Math.PI ? 1 : 0;
    return 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
      ' A' + OUTER_R + ' ' + OUTER_R + ' 0 ' + big + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
      ' L' + xi0.toFixed(1) + ' ' + yi0.toFixed(1) +
      ' A' + DEAD_R + ' ' + DEAD_R + ' 0 ' + big + ' 0 ' + xi1.toFixed(1) + ' ' + yi1.toFixed(1) + ' Z';
  }

  function sliceAt(px, py, ox, oy, count) {
    if (!count) return -1;
    var dx = px - ox, dy = py - oy;
    if (dx * dx + dy * dy < DEAD_R * DEAD_R) return -1;
    var a = Math.atan2(dy, dx) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    var step = (Math.PI * 2) / count;
    return Math.floor((a + step / 2) / step) % count;
  }

  function render() {
    var n = items.length;
    ring.textContent = '';
    ring.style.left = (cx - HALF) + 'px';
    ring.style.top = (cy - HALF) + 'px';
    svg = svgEl('svg', { viewBox: '0 0 ' + SIZE + ' ' + SIZE });
    if (n) {
      var step = (Math.PI * 2) / n;
      for (var i = 0; i < n; i++) {
        var it = items[i], a = -Math.PI / 2 + i * step, a0 = a - step / 2, a1 = a + step / 2;
        var cls = 'sp-w' + (it.off ? ' sp-off' : '') + (it.on ? ' sp-on' : '');
        svg.appendChild(svgEl('path', { d: wedgePath(a0, a1), 'class': cls, 'data-i': i }));
      }
    }
    svg.appendChild(svgEl('circle', { cx: HALF, cy: HALF, r: DEAD_R, 'class': 'sp-c' }));
    ring.appendChild(svg);
    for (var j = 0; j < n; j++) {
      var item = items[j], ang = -Math.PI / 2 + j * ((Math.PI * 2) / n);
      var lx = HALF + Math.cos(ang) * LABEL_R, ly = HALF + Math.sin(ang) * LABEL_R;
      var lbl = h('div', { 'class': 'sp-lbl' + (item.off ? ' sp-off' : ''), 'data-i': j, style: 'left:' + lx.toFixed(1) + 'px;top:' + ly.toFixed(1) + 'px' }, [
        h('span', { text: item.label }),
        item.on === true ? h('small', { text: 'on' }) : item.on === false ? h('small', { text: 'off' }) : null
      ]);
      ring.appendChild(lbl);
    }
    ring.appendChild(h('div', { 'class': 'sp-hub', text: subName ? 'back' : 'cancel' }));
    ring.appendChild(tip);
    paintHot();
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
    var it = hot >= 0 ? items[hot] : null;
    if (it && it.full) {
      tip.textContent = it.full + (it.on === true ? ': on' : it.on === false ? ': off' : '');
      tip.style.top = (cy + HALF + 32 > document.documentElement.clientHeight ? -28 : SIZE + 4) + 'px';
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
    ensure();
    if (isOpen) return;
    if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys();
    cx = Math.max(HALF + 8, Math.min(Math.max(HALF + 8, document.documentElement.clientWidth - HALF - 8), x));
    cy = Math.max(HALF + 8, Math.min(Math.max(HALF + 8, document.documentElement.clientHeight - HALF - 8), y));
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
    if (sticky && dx * dx + dy * dy > (OUTER_R + 8) * (OUTER_R + 8)) { close(); return; }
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
    if (holding && !isOpen && timer) {
      var dx = mx - downX, dy = my - downY;
      if (dx * dx + dy * dy >= FLICK_PX * FLICK_PX) {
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
    }
  }

  function flickBeforeOpen() {
    var dx = mx - downX, dy = my - downY;
    if (!moved || dx * dx + dy * dy < FLICK_PX * FLICK_PX) return false;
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
        holding = true;
        downX = moved ? mx : Math.round(innerWidth / 2);
        downY = moved ? my : Math.round(innerHeight / 2);
        clearTimeout(timer);
        timer = setTimeout(function () { timer = 0; if (holding) open(downX, downY); }, HOLD_MS);
      } else if (up && holding) {
        holding = false;
        clearTimeout(timer); timer = 0;
        if (!isOpen) {
          if (!flickBeforeOpen()) S.show(!S.open);
        } else {
          var i = sliceAt(mx, my, cx, cy, items.length);
          if (i < 0) close();
          else if (i === firedAt) close();
          else {
            var it = items[i], res = runItem(it);
            if (res === 'sub') sticky = true;
            else if (res !== 'closed') close();
          }
        }
      }
      return true;
    }
    if (!isOpen) return false;
    e.preventDefault(); e.stopImmediatePropagation();
    if (down && e.key === 'Escape') close();
    else if (down && e.key === 'Backspace' && subName) openSub('');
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
