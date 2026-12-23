/* ui.ts — Tab C of the studio: the whole game's design tokens, and a picker that restyles any DOM part on screen. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU, S: any = NEU.studio;

  var FONTS = {
    'Pixelify Sans (pixel)': '"Pixelify Sans", sans-serif',
    'Comic Neue (dialogue)': "'Comic Neue', 'Comic Sans MS', cursive",
    'VT323 (terminal)': '"VT323", monospace',
    'Cormorant Garamond (serif)': '"Cormorant Garamond", Georgia, serif',
    'plain monospace': 'monospace'
  };
  /* [css variable, plain name, slider max]: a max makes a px slider, --font* a list, the rest colours */
  var TOKENS: any = {
    'page and text colours': [['--page', 'page background'], ['--ink', 'panel surface'], ['--crypt', 'raised surface'], ['--text', 'main text'], ['--dim', 'quiet text'],
      ['--accent', 'highlight colour'], ['--edge', 'button border'], ['--rule', 'divider line'], ['--blood', 'blood red'], ['--void', 'deep black'], ['--bone', 'game screen text'], ['--ghost', 'game screen dim']],
    'menu colours': [['--dr-rim', 'menu box text'], ['--dr-sel', 'chosen row'], ['--dr-off', 'disabled row'], ['--dr-gold', 'gold highlight'], ['--dr-line', 'menu divider'], ['--dr-hint', 'menu hint text'], ['--dr-bad', 'danger row']],
    'box frames and margins': [['--frame-w', 'box outer border', 16], ['--frame-gap', 'box inner gap', 16], ['--frame-rule', 'box inner line', 12], ['--gutter', 'page side margin', 200]],
    'fonts': [['--font', 'main font'], ['--font-talk', 'dialogue font'], ['--font-quest', 'objectives font'], ['--font-display', 'heading font']]
  };
  /* sliders for a picked element: [plain name, css property, min, max] */
  var SIZES: any[] = [['text size', 'font-size', 8, 128], ['border width', 'border-width', 0, 32], ['padding', 'padding', 0, 64], ['margin', 'margin', -64, 128],
    ['gap', 'gap', 0, 64], ['width', 'width', 0, 1200], ['height', 'height', 0, 900]];
  var PLAIN: any = { 'font-size': 'text size', color: 'colour', 'background-color': 'background', 'border-color': 'border colour', 'border-width': 'border width',
    'border-style': 'border style', translate: 'moved', 'z-index': 'layer', display: 'hidden', 'text-align': 'align' };
  var THEMES: any = { dark: ':root:not(:has(body.is-lit-mode)), html body:not(.is-lit-mode)', light: ':root:has(body.is-lit-mode), html body.is-lit-mode' };
  /* classes that come and go with what the game is doing: useless in a selector */
  var PASSING = /^(is-|st-|rm$|ui-hidden$|neu-contrast$)/;

  var picking = false, hov: any = null, picked = '', pickedEl: any = null, drag: any = null, eat = false, held = false;
  var overlay: any = null, hovBox: any, selBox: any, raf = 0, wasLit = false, before: any = null, hints: any[] = [], mine: any = {};

  function byId(id) { return document.getElementById(id) as any; }
  function recs(section) { return S.config.changes[section] || {}; }
  function theme() { return document.body.classList.contains('is-lit-mode') ? 'light' : 'dark'; }

  /* ── what the record does to the running game ─────────────────── */
  var sheet: any = document.createElement('style');
  sheet.id = 'studioCss';
  function paint() {
    var out = '', k, bar, to, r = recs('cssvar');
    for (k in r) { bar = k.indexOf('|'); out += THEMES[k.slice(0, bar)] + '{' + k.slice(bar + 1) + ':' + r[k].to + ' !important}\n'; }
    r = recs('css');
    for (k in r) {
      bar = k.lastIndexOf('|'); to = r[k].to;
      /* display other than none must not reveal what the game itself has hidden */
      out += ':root ' + k.slice(0, bar) + (k.slice(bar + 1) === 'display' && to !== 'none' ? ':not([hidden])' : '') + '{' + k.slice(bar + 1) + ':' + to + ' !important}\n';
    }
    sheet.textContent = out;
    if (!sheet.parentNode) document.head.appendChild(sheet);
    syncHints();
  }
  /* New words replace only the words they were written over, so a box whose text the game rewrites is left alone.
     `gone` = the sections map: it holds the shipped words of a record that has just been removed. */
  function reword(gone?) {
    var all = recs('words');
    Object.keys(Object.assign({}, gone, all)).forEach(function (sel) {
      var r = all[sel];
      document.querySelectorAll(sel).forEach(function (n: any) {
        if (n.children.length) return;
        var ours = n.stWords != null && n.textContent === n.stWords;
        if (r && (ours || n.textContent === r.from)) { if (n.textContent !== r.to) n.textContent = r.to; n.stWords = r.to; }
        else if (!r && ours) { n.textContent = gone[sel]; n.stWords = null; }
      });
    });
  }
  new MutationObserver(function () { if (S.config.changes.words) reword(); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  S.conv.pxs = { out: function (v) { var n = parseFloat(v); return isNaN(n) ? 72 : n; }, to: function (n) { return n + 'px'; } };
  S.conv.font = { out: function (v) { return Object.keys(FONTS).find(function (name) { return (FONTS as any)[name] === v; }); }, to: function (name) { return (FONTS as any)[name]; } };
  S.section('cssvar', {
    get: function (key) { var r = recs('cssvar')[key]; return r ? r.to : getComputedStyle(document.body).getPropertyValue(key.slice(key.indexOf('|') + 1)).trim(); },
    apply: paint,
    name: function (key) {
      var p = key.split('|'), label = p[1];
      Object.keys(TOKENS).forEach(function (g) { TOKENS[g].forEach(function (t) { if (t[0] === p[1]) label = t[1] + ' (' + p[1] + ')'; }); });
      return p[0] + ' theme, ' + label;
    }
  });
  S.section('css', { apply: paint, name: function (key) { var bar = key.lastIndexOf('|'), prop = key.slice(bar + 1); return (PLAIN[prop] || prop) + ' of ' + key.slice(0, bar); } });
  S.section('words', { apply: function (map) { reword(map); syncHints(); }, name: function (key) { return 'words of ' + key; } });

  /* ── naming and finding elements ──────────────────────────────── */
  /* a selector that finds the same element after a reload: stops at the first id or class path that is unique */
  function selectorOf(el) {
    var path = '';
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      var cls = Array.from(n.classList as any).filter(function (c: any) { return !PASSING.test(c); }).map(function (c: any) { return '.' + CSS.escape(c); }).join('');
      var step = n.id ? '#' + CSS.escape(n.id) : cls || n.tagName.toLowerCase();
      if (!n.id && n.parentElement.querySelectorAll(':scope > ' + step).length > 1) {
        step += ':nth-of-type(' + (Array.from(n.parentElement.children).filter(function (c: any) { return c.tagName === n.tagName; }).indexOf(n) + 1) + ')';
      }
      path = path ? step + ' > ' + path : step;
      if ((n.id || cls) && document.querySelectorAll(path).length === 1) return path;
    }
    return 'body > ' + path;
  }
  function nameOf(el) {
    var tag = el.tagName.toLowerCase(), text = el.children.length ? '' : el.textContent.trim();
    var kind = ({ button: 'button', a: 'link', img: 'picture', p: 'text line', li: 'row', span: 'label' } as any)[tag] || (/^h\d$/.test(tag) ? 'heading' : 'box');
    return kind + (text ? ' "' + (text.length > 26 ? text.slice(0, 24) + '..' : text) + '"' : '');
  }
  function inStudio(n) { return !!(n && n.closest && n.closest('#studio, #studioHud, #studioPal, #studioToast, #studioPie, #studioUiOv')); }
  function usable(n) {
    if (inStudio(n) || n === document.body || n === document.documentElement || /^(CANVAS|SCRIPT|STYLE)$/.test(n.tagName) || n.classList.contains('sr-only')) return false;
    var r = n.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2 && getComputedStyle(n).visibility !== 'hidden';
  }
  /* the topmost part under the mouse, including ones that ignore the mouse; full-screen backdrops are walked to, not hovered */
  function pickAt(x, y) {
    var probe = document.head.appendChild(S.h('style', { text: 'body *:not(#studio, #studio *, #studioHud, #studioHud *, #studioPal, #studioPal *, #studioToast, #studioPie, #studioPie *, #studioUiOv, #studioUiOv *){pointer-events:auto !important}' }));
    var stack = document.elementsFromPoint(x, y);
    probe.remove();
    return stack.find(function (n: any) {
      if (!usable(n) || getComputedStyle(n).opacity === '0') return false;
      var r = n.getBoundingClientRect();
      return r.width < innerWidth * 0.95 || r.height < innerHeight * 0.95;
    }) || null;
  }
  function current() {
    if (!pickedEl || !pickedEl.isConnected) pickedEl = picked ? document.querySelector(picked) : null;
    return pickedEl;
  }
  function select(el) { pickedEl = el; picked = el ? selectorOf(el) : ''; S.refresh(); }
  function relative(el, up) {
    if (up) return el.parentElement && usable(el.parentElement) ? el.parentElement : null;
    return Array.from(el.children).find(usable) || null;
  }
  function walk(up) {
    var from = picking ? hov : current(), to: any = from && relative(from, up);
    if (!to) return false;
    if (picking) { hov = to; S.say(nameOf(to)); } else select(to);
    return true;
  }

  /* ── outlines, clicking and dragging on the game ──────────────── */
  function mark(box, el, label) {
    var r = el && el.getBoundingClientRect();
    box.hidden = !r || (!r.width && !r.height);
    if (box.hidden) return;
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    box.firstChild.textContent = label;
    box.firstChild.style.top = r.top < 26 ? '2px' : '-24px';
  }
  function tick() {
    var el = current();
    mark(selBox, el, el ? nameOf(el) : '');
    mark(hovBox, picking ? hov : null, picking && hov ? nameOf(hov) : '');
    raf = requestAnimationFrame(tick);
  }
  function stop(e) { e.preventDefault(); e.stopImmediatePropagation(); }
  function moved(e) { return (drag.x + Math.round(e.clientX - drag.sx)) + 'px ' + (drag.y + Math.round(e.clientY - drag.sy)) + 'px'; }
  function onMove(e) {
    if (drag) {
      stop(e);
      if (!drag.on && Math.abs(e.clientX - drag.sx) < 3 && Math.abs(e.clientY - drag.sy) < 3) return;
      drag.on = true;
      drag.el.style.setProperty('translate', moved(e), 'important');
    } else if (picking) hov = inStudio(e.target) ? null : pickAt(e.clientX, e.clientY);
  }
  function onDown(e) {
    held = true;
    eat = false;   /* true: the rest of this click is ours, the game must not see it */
    if (e.button !== 0 || inStudio(e.target)) return;
    var el = current();
    if (picking) {
      stop(e); eat = true; picking = false;
      select(pickAt(e.clientX, e.clientY) || el);
    } else if (el) {
      var r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      stop(e); eat = true;
      var from = read('translate'), xy = from.split(' ').map(parseFloat);
      drag = { el: el, from: from, x: xy[0] || 0, y: xy[1] || 0, sx: e.clientX, sy: e.clientY, on: false };
    }
  }
  function onUp(e) {
    held = false; setTimeout(syncHints);
    if (eat) stop(e);
    if (!drag) return;
    var d = drag, to = moved(e);
    drag = null;
    if (!d.on) return;
    d.el.style.removeProperty('translate');
    set('translate', d.from, to);
    S.refresh();
  }
  function onClick(e) { if (eat && !inStudio(e.target)) stop(e); }
  function onWheel(e) { if (!inStudio(e.target) && e.deltaY && walk(e.deltaY < 0)) stop(e); }
  var EVENTS: any[] = [['pointermove', onMove], ['pointerdown', onDown], ['pointerup', onUp], ['mousedown', onClick], ['mouseup', onClick], ['click', onClick], ['wheel', onWheel]];

  /* ── reading and changing the picked element ──────────────────── */
  function read(prop) {
    var r = recs('css')[picked + '|' + prop], el = current();
    if (r) return r.to;
    if (!el) return '';
    return getComputedStyle(el).getPropertyValue(prop).replace(/rgb\((\d+), (\d+), (\d+)\)/g, function (_, a, b, c) {
      return '#' + [a, b, c].map(function (n) { return (+n).toString(16).padStart(2, '0'); }).join('').toUpperCase();
    });
  }
  /* one change, plus what it needs in order to show */
  function set(prop, from, to) {
    var el = current(), cs = getComputedStyle(el), entries = [{ key: picked + '|' + prop, from: from, to: to }];
    function also(p, was, now) { entries.push({ key: picked + '|' + p, from: was, to: now }); }
    if (/^(translate|width|height)$/.test(prop) && cs.display === 'inline') also('display', 'inline', 'inline-block');
    if (prop === 'border-width' && parseFloat(to) && cs.borderTopStyle === 'none') also('border-style', 'none', 'solid');
    if (prop === 'z-index' && cs.position === 'static') also('position', 'static', 'relative');
    S.commit('css', entries);
  }
  function bind(prop) { return { get: function () { return read(prop); }, set: function (v) { set(prop, read(prop), v); } }; }
  function num(prop, unit, i?) {
    function parts() { return read(prop).split(' '); }
    return {
      get: function () { var n = parseFloat(parts()[i || 0]); return isNaN(n) ? (prop === 'opacity' ? 1 : 0) : n; },
      set: function (n) {
        var v = n + unit;
        if (i != null) { var p = parts(); v = [0, 1].map(function (j) { return j === i ? n + unit : (parseFloat(p[j]) || 0) + unit; }).join(' '); }
        set(prop, read(prop), v);
      }
    };
  }

  /* "shipped: X · back to shipped" under a changed control */
  function hinted(row, section, key) { var sm = S.h('small'); row.appendChild(sm); hints.push([sm, section, key]); return row; }
  function syncHints() {
    /* a text box commits when the mouse goes down elsewhere: a hint appearing then would move that target and lose the click */
    if (held) return;
    hints.forEach(function (h) {
      var r = recs(h[1])[h[2]], was = r ? String(r.from) : '';
      h[0].textContent = '';
      if (r) h[0].append('shipped: ' + (was.length > 34 ? was.slice(0, 32) + '..' : was) + ' · ',
        S.h('a', { href: '#', text: 'back to shipped', onclick: function (e) { e.preventDefault(); S.commit(h[1], [{ key: h[2], from: r.to, to: r.from }]); S.refresh(); } }));
    });
  }

  function drawPicked(el) {
    var node = current();
    if (!node) { if (picked) el.appendChild(S.note('The part you picked is not on screen. Open its screen above to edit it.')); return; }
    function add(row, prop) { el.appendChild(hinted(row, 'css', picked + '|' + prop)); }
    el.appendChild(S.title('picked: ' + nameOf(node)));
    el.appendChild(S.note(picked + ' · drag it with the mouse to move it; wheel or up/down arrows pick the box around or inside it'));
    var up = S.button('box around it', function () { walk(true); }), down = S.button('first part inside', function () { walk(false); });
    up.disabled = !relative(node, true); down.disabled = !relative(node, false);
    el.appendChild(S.h('div', { 'class': 'st-list' }, [up, down, S.button('let go', function () { select(null); }),
      S.button('all back to shipped', function () {
        var css = recs('css'), words = recs('words')[picked];
        S.commit('css', Object.keys(css).filter(function (k) { return k.slice(0, k.lastIndexOf('|')) === picked; }).map(function (k) { return { key: k, from: css[k].to, to: css[k].from }; }));
        if (words) S.commit('words', [{ key: picked, from: words.to, to: words.from }]);
        S.refresh();
      })]));

    if (!node.children.length && (node.textContent.trim() || recs('words')[picked])) {
      var words = { get: function () { var r = recs('words')[picked]; return r ? r.to : current().textContent; }, set: function (v) { S.commit('words', [{ key: picked, from: words.get(), to: v }]); } };
      el.appendChild(hinted(S.text('words', words, words.get().length > 30), 'words', picked));
    }
    SIZES.forEach(function (s) { add(S.slider(s[0], num(s[1], 'px'), s[2], s[3], 1), s[1]); });
    add(S.color('colour', bind('color')), 'color');
    add(S.color('background', bind('background-color')), 'background-color');
    add(S.color('border colour', bind('border-color')), 'border-color');
    add(S.slider('move left/right', num('translate', 'px', 0), -600, 600, 1), 'translate');
    add(S.slider('move up/down', num('translate', 'px', 1), -600, 600, 1), 'translate');
    add(S.slider('layer', num('z-index', ''), -10, 200, 1), 'z-index');
    add(S.slider('see-through', num('opacity', ''), 0, 1, 0.05), 'opacity');
    add(S.check('hidden', {
      get: function () { return read('display') === 'none'; },
      set: function (on) { var was = S.original('css', picked + '|display', 'block'); set('display', read('display'), on ? 'none' : was === 'none' ? 'block' : was); }
    }), 'display');
    add(S.select('align', bind('text-align'), ['left', 'center', 'right']), 'text-align');
  }

  function drawTokens(el) {
    el.appendChild(S.title('whole game'));
    el.appendChild(S.h('div', { 'class': 'st-list' }, ['dark', 'light'].map(function (t) {
      return S.button(t + ' theme', function () { document.body.classList.toggle('is-lit-mode', t === 'light'); S.refresh(); }, theme() === t);
    })));
    Object.keys(TOKENS).forEach(function (group) {
      el.appendChild(S.title(group));
      TOKENS[group].forEach(function (t) {
        var v = t[0], key = theme() + '|' + v, row;
        function get() { var r = recs('cssvar')[key]; return r ? r.to : getComputedStyle(document.body).getPropertyValue(v).trim(); }
        var b = S.bind('cssvar', key, get);
        /* the page margin ships as a clamp(): the slider starts in the middle of its range */
        function as(c) { return { section: 'cssvar', key: key, conv: c, get: function () { return S.conv[c].out(get()); }, set: function (v) { b.set(S.conv[c].to(v)); } }; }
        if (t[2]) row = S.slider(t[1], as('pxs'), 0, t[2], 1);
        else if (group === 'fonts') row = S.select(t[1], as('font'), Object.keys(FONTS));
        else row = S.color(t[1], b);
        el.appendChild(hinted(row, 'cssvar', key));
      });
    });
  }

  /* ── screens to pick from ─────────────────────────────────────── */
  /* [button, is it up?, open, close] */
  var SCREENS: any[] = [
    /* filled in by hand: NEU.talk would close it again after a few seconds and write the line into the save */
    ['show the dialogue box', function () { return !byId('tbox').hidden; },
      function () { byId('tboxTxt').textContent = 'A sample line, so you can pick and style this box.'; byId('tbox').setAttribute('data-who', 'sans'); byId('tboxFace').hidden = byId('tbox').hidden = false; },
      function () { NEU.talk.close(); }],
    ['show the pause menu', function () { return NEU.menu.active; }, function () { NEU.menu.pause(); }, function () { NEU.menu.close(true); }],
    ['show settings', function () { return NEU.settings.open_; }, function () { NEU.settings.open(); }, function () { NEU.settings.close(); }],
    ['show the bag', function () { return NEU.inv.isOpen(); }, function () { NEU.inv.open(); }, function () { NEU.inv.close(); }],
    ['show the shop', function () { return NEU.shop.active; }, function () { NEU.shop.open(); }, function () { NEU.shop.close(); }],
    ['show objectives', function () { return byId('quest').classList.contains('is-open'); }, function () { NEU.quest.lock(false); NEU.quest.open(); }, function () { NEU.quest.hide(); }],
    ['show the fight HUD', function () { return NEU.tphud.demo(); }, function () { NEU.tphud.demo(true); }, function () { NEU.tphud.demo(false); }]
  ];
  function upByUs() { return SCREENS.filter(function (s) { return mine[s[0]] && s[1](); }); }
  /* the shop and the objectives leave the quest tab and is-playing changed: put both back once nothing of ours is up */
  function restore() {
    if (!before || upByUs().length) return;
    document.body.classList.toggle('is-playing', before[0]);
    if (byId('questToggle').hidden !== before[1]) NEU.quest.lock(before[1]);
    before = null;
  }
  function toggle(s) {
    if (s[1]()) { s[3](); mine[s[0]] = false; restore(); }
    else {
      if (!upByUs().length) before = [document.body.classList.contains('is-playing'), byId('questToggle').hidden];
      s[2](); mine[s[0]] = true;
    }
    S.refresh();
  }

  S.tab({
    id: 'ui',
    label: 'ui',
    sections: ['cssvar', 'css', 'words'],
    enter: function () {
      var font = 'position:absolute;left:-2px;top:-24px;color:#08080B;font:16px/1.2 "Pixelify Sans",monospace;padding:2px 6px;white-space:nowrap;background:';
      selBox = S.h('div', { style: 'position:fixed;border:2px solid #B892FF' }, [S.h('span', { style: font + '#B892FF' })]);
      hovBox = S.h('div', { style: 'position:fixed;border:2px dashed #EDE7DE;background:rgba(184,146,255,0.14)' }, [S.h('span', { style: font + '#EDE7DE' })]);
      overlay = document.body.appendChild(S.h('div', { id: 'studioUiOv', style: 'position:fixed;inset:0;z-index:2147483645;pointer-events:none' }, [selBox, hovBox]));
      EVENTS.forEach(function (ev) { window.addEventListener(ev[0], ev[1], { capture: true, passive: false }); });
      wasLit = theme() === 'light';
      tick();
    },
    /* the game goes back to how it was: screens we opened close, the theme returns */
    leave: function () {
      upByUs().reverse().forEach(function (s) { s[3](); });
      mine = {}; restore(); picking = false; hov = null; drag = null; eat = false; hints = [];
      document.body.classList.toggle('is-lit-mode', wasLit);
      cancelAnimationFrame(raf);
      EVENTS.forEach(function (ev) { window.removeEventListener(ev[0], ev[1], true); });
      overlay.remove();
    },
    cancel: function () { if (!picking) return false; picking = false; S.refresh(); return true; },
    key: function (e) { if (/^Arrow(Up|Down)$/.test(e.key) && e.target.type !== 'range' && walk(e.key === 'ArrowUp')) e.preventDefault(); },
    draw: function (el) {
      hints = [];
      el.appendChild(S.title('pick a part on screen'));
      el.appendChild(S.button('pick something on screen', function () { picking = !picking; hov = null; S.refresh(); }, picking));
      if (picking) el.appendChild(S.note('Point at any menu, box or button and click it. Wheel or up/down arrows pick the box around or inside it. Escape stops.'));
      el.appendChild(S.h('p', {}, ['Parts drawn on canvas cannot be picked: pin them in the ', S.h('a', { href: '#', text: 'notes tab', onclick: function (e) { e.preventDefault(); S.go('notes'); } }), '.']));
      el.appendChild(S.title('open a screen to pick'));
      el.appendChild(S.h('div', { 'class': 'st-list' }, SCREENS.map(function (s) {
        return S.button(s[0], function () { toggle(s); }, !!s[1]());
      })));
      drawPicked(el);
      drawTokens(el);
      syncHints();
    }
  });
})();
