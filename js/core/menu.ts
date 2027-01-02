/* menu.js — the in-game main menu (Play / Config / Save).
   ───────────────────────────────────────────────────────────────────
   A real menu for the hidden game, not for the public landing page:
   nothing here exists until a game script opens it. One authority for
   every value it shows — NEU.save owns the file, NEU.diff owns the
   tiers, NEU.settings owns the options, NEU.act4 owns launching.
   This module only lays out buttons and hands focus between them.

   z 93: under settings (94) and the dialogue box (96), over every
   scene. Arrow keys wrap, Escape goes back one screen, Tab does
   nothing here (it only ever toggles objectives), and every action
   works with a mouse as well.  */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  if (NEU.menu) return;                       /* built already */

  function dbgLog(kind, msg) {
    try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(kind, msg); } catch (e) {}
  }













  /* One short line per tier. These describe the maths in diff.js and
     nothing else — no story, no names of rooms, fights or items. */
  var FX = {
    bot: 'bullets barely move. a very gentle introduction.',
    easy: 'slower bullets and wider gaps.',
    medium: 'the intended balance of speed and room.',
    hard: 'faster bullets, tighter gaps to slip through.',
    vhard: 'tougher fights and longer waits between heals.',
    ultrakill: 'very fast patterns; healing costs more time.',
    finalbreath: 'the fastest patterns, and no healing at all.'
  };
  var FALLBACK_FX = 'changes how hard the fights press you.';

  /* The difficulty detail panel reads these straight off NEU.diff's table,
     so the numbers shown can never drift from the numbers fights use.
     [param, label, word when above 1, word when below 1] */
  var STATS = [
    ['bulletSpeed', 'pattern speed', 'faster', 'slower'],
    ['gap', 'room between shots', 'wider', 'tighter'],
    ['tele', 'warning before attacks', 'longer', 'shorter'],
    ['iframes', 'mercy after a hit', 'longer', 'shorter'],
    ['bossHp', 'enemy toughness', 'tougher', 'softer'],
    ['dmg', 'your damage', 'stronger', 'weaker'],
    ['healCd', 'wait between heals', 'longer', 'shorter']
  ];
  /* Each tier's personality in the detail panel: a banner word, a line of
     attitude, and a mood the CSS animates (sleepy, breathing, stamp,
     speed, thud, glitch, last breath). No numbers here: those come from
     the table, so the copy can never disagree with the fights. */
  var MOOD = {
    bot: ['slow motion', 'sit back. nothing in here is in a hurry.'],
    easy: ['breathing room', 'wider gaps, longer warnings, a softer landing.'],
    medium: ['as intended', 'every dial sits at one. this is the fight as built.'],
    hard: ['faster', 'the patterns stop waiting for you.'],
    vhard: ['tougher foes', 'they take longer to go down. so do your heals.'],
    ultrakill: ['ultrakill', 'less mercy. less room. no time to think.'],
    finalbreath: ['no healing', 'one breath. make it count.']
  };
  /* Final Breath first tells a lie: Easy's numbers, read as good news,
     until her cuts tear each one open. Tags per stat. */
  var LIE_TAG = { bulletSpeed: 'slow!', gap: 'roomy!', tele: 'plenty!', iframes: 'safe!',
                  bossHp: 'soft!', dmg: 'strong!', healCd: 'quick!' };
  var LIE_LINE = 'take your time. nothing in here can hurt you.';
  /* One line under the window for whatever the cursor is on. */
  var HINT = {
    Resume: 'back to where you were.',
    'CONTINUE...': 'back to where you were.',
    CONFIG: 'sound, keys, motion and difficulty.',
    EXIT: 'leave the game. your save is kept.',
    Play: 'carry on, or start from the beginning.',
    Config: 'sound, keys, motion and difficulty.',
    Save: 'three slots, plus copying your save as text.',
    'Cel rooms': 'the lower shaft: mod rooms on their own track.',
    'Copy save text': 'your save as text, to keep or move to another browser.',
    'Load save text': 'paste text you copied earlier to load that save.',
    Exit: 'leave the game. your save is kept.',
    Back: 'go back one screen.',
    Keep: 'leave it as it is.',
    'breathe in': 'start on the last tier. no heals, at all.'
  };
  /* the tier's sound when the cursor lands on it, from the sounds the
     fights already use; the three calm tiers stay quiet */
  var MOOD_SFX = { hard: 'whoosh', vhard: 'hit', ultrakill: 'snap', finalbreath: 'heart' };
  /* Mood animation phase: recorded once per mood so leaving and
     returning (Back in difficulty, breath gate round-trip) resumes the
     pulse where it was instead of restarting it at zero. */
  var moodStart: any = {};
  function setMood(elm: any, id: string) {
    var t = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!moodStart[id]) moodStart[id] = t;
    elm.setAttribute('data-mood', id);
    elm.style.setProperty('--mood-age', String(-Math.round(t - moodStart[id])) + 'ms');
  }
  var TAG = { root: 'menu', difficulty: 'difficulty', progress: 'progress', save: 'save',
              confirm: 'confirm', export: 'export', import: 'import', breath: 'breath' };

  var box = null, screen = 'root', active = false, returnTo = null;
  var list = [], index = 0, announce = null;
  var pending = null, importText = '';
  var paused = false, host: any = null, fitted: any[] = [], fitViews: any = null;

  function reduced() {
    try {
      if (NEU.settings && NEU.settings.reduced) return !!NEU.settings.reduced;
      if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function el(tag, cls?, text?) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function button(label, cls, fn) {
    var b = el('button', 'menu__act' + (cls ? ' ' + cls : ''), label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  function build() {
    box = el('div', 'menu');
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'main menu');
    box.tabIndex = -1;
    /* Title plate above the window, window, description strip, key bar:
       the same four layers as the deck and settings. */
    var head = el('div', 'menu__head');
    var title = el('h2', 'menu__title');
    title.appendChild(el('span', 'menu__title-t', 'neu'));   /* read aloud; the eye gets the drawn logo */
    title.insertAdjacentHTML('beforeend', logoSvg());
    head.appendChild(title);
    var drop = el('span', 'menu__drop');
    drop.setAttribute('aria-hidden', 'true');
    head.appendChild(drop);
    var ver = NEU.save && NEU.save.VERSION ? NEU.save.VERSION : 3;
    head.appendChild(el('span', 'menu__ver', 'v' + ver));
    box.appendChild(head);
    var win = el('div', 'menu__win');
    var cols = el('div', 'menu__cols');
    var body = el('div', 'menu__screen');
    cols.appendChild(body);
    /* A visual copy of what the focused button already says or does;
       screen readers get it from the button itself. */
    var side = el('div', 'menu__side');
    side.setAttribute('aria-hidden', 'true');
    cols.appendChild(side);
    win.appendChild(cols);
    announce = el('p', 'menu__note');
    announce.setAttribute('aria-live', 'polite');
    win.appendChild(announce);
    box.appendChild(win);
    var desc = el('p', 'menu__desc');
    desc.setAttribute('aria-hidden', 'true');
    box.appendChild(desc);
    var legend = el('p', 'menu__keys');
    /* data-k: keys.js relabels these when the player rebinds z or x */
    var kz = NEU.keys ? NEU.keys.label('z') : 'z', kx = NEU.keys ? NEU.keys.label('x') : 'x';
    legend.innerHTML = '<kbd aria-hidden="true">\u2191\u2193</kbd><span class="glyph__copy">choose</span>' +
      '<kbd aria-hidden="true" data-k="z">' + kz + '</kbd><span class="glyph__copy">confirm</span>' +
      '<kbd aria-hidden="true" data-k="x">' + kx + '</kbd><span class="glyph__copy">back</span>';
    box.appendChild(legend);
    document.body.appendChild(box);
    box._body = body;
    box._win = win;
    box._side = side;
    box._desc = desc;
    box.addEventListener('focusin', function (e) { describe(e.target); });
    /* the pointer moves the same cursor the arrows do */
    body.addEventListener('mouseover', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.menu__act, .menu__tier, .breath-letter') : null;
      var i = list.indexOf(b);
      if (i >= 0 && b !== document.activeElement) focusAt(i);
    });
  }

  /* ── the logo ───────────────────────────────────────────────────
     NEU drawn on a pixel grid, not typed: white body, two stepped shade
     rows at the foot, a purple shadow one cell down-right. */
  var LOGO = [
    'XX.....XX..XXXXXXXX..XX.....XX',
    'XXX....XX..XXXXXXXX..XX.....XX',
    'XXXX...XX..XX........XX.....XX',
    'XX.XX..XX..XX........XX.....XX',
    'XX..XX.XX..XXXXXXX...XX.....XX',
    'XX...XXXX..XX........XX.....XX',
    'XX....XXX..XX........XX.....XX',
    'XX.....XX..XXXXXXXX..XXXXXXXXX',
    'XX.....XX..XXXXXXXX...XXXXXXX.'
  ];
  function logoSvg() {
    var w = LOGO[0].length, h = LOGO.length, out = '', pass, x, y, c;
    for (pass = 0; pass < 2; pass++)
      for (y = 0; y < h; y++)
        for (x = 0; x < w; x++) {
          if (LOGO[y].charAt(x) !== 'X') continue;
          c = pass === 0 ? '#4A3A5E' : y < h - 2 ? '#FFFFFF' : y < h - 1 ? '#C8C8E8' : '#9DA2C4';
          out += '<rect x="' + (x + 1 - pass) + '" y="' + (y + 1 - pass) + '" width="1" height="1" fill="' + c + '"/>';
        }
    return '<svg class="menu__logo" viewBox="0 0 ' + (w + 1) + ' ' + (h + 1) + '" aria-hidden="true" focusable="false" shape-rendering="crispEdges">' + out + '</svg>';
  }

  /* ── live preview ───────────────────────────────────────────────
     A small bullet box in the difficulty panel: walls of shots scroll in
     with a hole in each, spaced, sized and timed by this tier's real
     numbers (pattern speed, room between shots, warning time, mercy
     after a hit). The soul steers for the hole by itself; the harder
     tiers clip it, and it goes dark for its mercy time. Seeded, so a tier
     replays the same loop. Calm motion draws one still frame. */
  var PW = 200, PH = 28, SX = 40, pv = null;
  var HEART = ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'];
  function previewStop() { if (pv && pv.raf) cancelAnimationFrame(pv.raf); pv = null; }
  function previewStart(cv, n) {
    previewStop();
    var cx = null;
    try { cx = cv.getContext ? cv.getContext('2d') : null; } catch (e) { cx = null; }
    var T = NEU.diff && NEU.diff.table ? NEU.diff.table() : null;
    if (!cx || !T) return;
    pv = { cx: cx, spd: 40 * T.bulletSpeed[n], gap: 11 * T.gap[n], tele: 0.6 * T.tele[n],
           mercy: 0.7 * T.iframes[n], walls: [], next: 0, y: PH / 2, inv: 0, seed: 11 + n * 7, last: 0, raf: 0 };
    if (reduced()) { for (var s = 0; s < 150; s++) pvStep(1 / 60); pvDraw(); return; }
    pv.raf = requestAnimationFrame(pvTick);
  }
  function pvRand() { pv.seed = (pv.seed * 16807) % 2147483647; return pv.seed / 2147483647; }
  function pvTick(now) {
    if (!pv) return;
    var dt = pv.last ? Math.min(0.05, (now - pv.last) / 1000) : 0;
    pv.last = now;
    pvStep(dt); pvDraw();
    pv.raf = requestAnimationFrame(pvTick);
  }
  function pvStep(h) {
    var i, w, tgt = null;
    pv.next -= h;
    /* walls sit 64px apart, so a faster tier sends them more often */
    if (pv.next <= 0) { pv.walls.push({ x: PW, hole: 2 + pvRand() * (PH - 4 - pv.gap), warn: pv.tele }); pv.next = 64 / pv.spd; }
    if (pv.inv > 0) pv.inv -= h;
    for (i = pv.walls.length - 1; i >= 0; i--) {
      w = pv.walls[i];
      if (w.warn > 0) { w.warn -= h; continue; }
      w.x -= pv.spd * h;
      if (w.x < -4) { pv.walls.splice(i, 1); continue; }
      if (Math.abs(w.x - SX) < 3 && pv.inv <= 0 && (pv.y - 2 < w.hole || pv.y + 2 > w.hole + pv.gap)) pv.inv = pv.mercy;
    }
    for (i = 0; i < pv.walls.length; i++) if (pv.walls[i].x + 2 >= SX - 3) { tgt = pv.walls[i]; break; }
    if (tgt) {
      var aim = tgt.hole + pv.gap / 2, d = aim - pv.y, cap = 20 * h;
      pv.y += d > cap ? cap : d < -cap ? -cap : d;
    }
  }
  function pvDraw() {
    var c = pv.cx, i, y, w, r, x;
    c.fillStyle = '#000'; c.fillRect(0, 0, PW, PH);
    for (i = 0; i < pv.walls.length; i++) {
      w = pv.walls[i];
      if (w.warn > 0) {
        /* the warning: yellow brackets at the box's edge marking the hole */
        c.fillStyle = '#FFFF00';
        c.fillRect(PW - 3, Math.round(w.hole) - 1, 3, 1);
        c.fillRect(PW - 3, Math.round(w.hole + pv.gap), 3, 1);
        continue;
      }
      c.fillStyle = '#FFFFFF';
      for (y = 0; y < PH; y += 4) if (y + 2 <= w.hole || y >= w.hole + pv.gap) c.fillRect(Math.round(w.x), y, 2, 2);
    }
    c.fillStyle = pv.inv > 0 ? '#7A0000' : '#FF0000';
    for (r = 0; r < HEART.length; r++)
      for (x = 0; x < 5; x++) if (HEART[r].charAt(x) === 'X') c.fillRect(SX - 2 + x, Math.round(pv.y) - 2 + r, 1, 1);
  }

  /* ── detail panel + description strip ───────────────────────── */
  function fmtMul(v, up, down) {
    if (v === 1) return 'standard';
    if (v >= 2) return v + '\u00d7 ' + up;
    return Math.round(Math.abs(v - 1) * 100) + '% ' + (v > 1 ? up : down);
  }

  /* Rows type out one after another (a stepped clip per row, --n letters
     from --d), so each line can be read before the next arrives. A row may
     carry a lie (rows[i][3]): it shows instead of the value until cut. The
     lying list does not wait for its rows: it is only the set-up. */
  var CH_MS = 14, ROW_GAP = 90;
  function statList(rows, quick?) {
    var ul = el('ul', 'menu__stats'), d = 0, ch = quick ? 5 : CH_MS;
    for (var i = 0; i < rows.length; i++) {
      var li = el('li', (rows[i][2] ? 'is-new' : '') + (rows[i][3] ? ' is-faking' : ''));
      var shown = rows[i][3] || rows[i][1], n = rows[i][0].length + shown.length + 3, dur = n * ch;
      li.style.setProperty('--n', n);
      li.style.setProperty('--d', d + 'ms');
      li.style.setProperty('--ch', ch + 'ms');
      li.appendChild(el('b', '', rows[i][0]));
      li.appendChild(el('span', '', rows[i][1]));
      if (rows[i][3]) li.appendChild(el('em', 'menu__fake', rows[i][3]));
      /* what this tier changes is shouted, once its row has arrived */
      if (rows[i][2]) { var tag = el('i', 'menu__new', 'new!'); tag.style.animationDelay = (d + dur) + 'ms'; li.appendChild(tag); }
      ul.appendChild(li);
      ul._end = d + dur;
      d += quick ? 40 : dur + ROW_GAP;
    }
    return ul;
  }

  /* ── her cuts ───────────────────────────────────────────────────
     Supreme Calamitas' Calamitous Rend, in the menu: a hairline warning
     growing from its middle, then the white-hot rift with its brimstone
     bloom and embers, then a dark scar. Drawn on a half-resolution canvas
     over the window and scaled up pixelated. Sound and shake are hers:
     NEU.scal.sfx('giga-hit') and NEU.juice. Timers and the canvas die
     with the panel (seqStop). */
  var seq = [], sl = null;
  function seqLater(ms, fn) { seq.push(setTimeout(fn, ms)); }
  function seqStop() {
    for (var i = 0; i < seq.length; i++) clearTimeout(seq[i]);
    seq = [];
    if (sl) { if (sl.raf) cancelAnimationFrame(sl.raf); if (sl.cv.parentNode) sl.cv.parentNode.removeChild(sl.cv); }
    sl = null;
  }
  var canCut = null;
  function cutsOk() {
    if (canCut === null) {
      try { var t = document.createElement('canvas'); canCut = !!(t.getContext && t.getContext('2d')); } catch (e) { canCut = false; }
    }
    return canCut && !reduced();
  }
  function slashLayer() {
    if (sl) return sl;
    var w = box._win, cv = el('canvas', 'menu__slash'), cx = null;
    cv.width = Math.ceil(w.clientWidth / 2); cv.height = Math.ceil(w.clientHeight / 2);
    cv.setAttribute('aria-hidden', 'true');
    try { cx = cv.getContext('2d'); } catch (e) { cx = null; }
    if (!cx) return null;
    w.appendChild(cv);
    sl = { cv: cv, cx: cx, cuts: [], raf: 0 };
    sl.raf = requestAnimationFrame(slashDraw);
    return sl;
  }
  function rendLine(c, a, w, col) {
    c.strokeStyle = col; c.lineWidth = w;
    c.beginPath(); c.moveTo(a.x1, a.y1); c.lineTo(a.x2, a.y2); c.stroke();
  }
  function slashDraw(now) {
    if (!sl) return;
    var c = sl.cx, i, a, age, k, half, mx, my, dx, dy, j, s, d, nx, ny, L;
    c.clearRect(0, 0, sl.cv.width, sl.cv.height);
    c.lineCap = 'round';
    for (i = sl.cuts.length - 1; i >= 0; i--) {
      a = sl.cuts[i]; age = now - a.t0;
      mx = (a.x1 + a.x2) / 2; my = (a.y1 + a.y2) / 2; dx = a.x2 - a.x1; dy = a.y2 - a.y1;
      L = Math.sqrt(dx * dx + dy * dy) || 1; nx = -dy / L; ny = dx / L;
      if (age < a.tele) {
        /* the warning: a red hairline growing out from the middle */
        half = Math.min(1, age / a.tele) * 0.5;
        rendLine(c, { x1: mx - dx * half, y1: my - dy * half, x2: mx + dx * half, y2: my + dy * half },
          a.big ? 10 : 6, 'rgba(255,48,64,0.18)');
        rendLine(c, { x1: mx - dx * half, y1: my - dy * half, x2: mx + dx * half, y2: my + dy * half },
          a.big ? 2 : 1, 'rgba(255,90,100,0.9)');
        continue;
      }
      age -= a.tele;
      if (age < 320) {
        k = 1 - age / 320;
        c.globalCompositeOperation = 'lighter';
        rendLine(c, a, a.big ? 22 : 12, 'rgba(160,16,24,' + (0.5 * k).toFixed(2) + ')');
        rendLine(c, a, a.big ? 12 : 7, 'rgba(255,70,30,' + (0.65 * k).toFixed(2) + ')');
        rendLine(c, a, a.big ? 7 : 4, 'rgba(255,200,150,' + (0.9 * k).toFixed(2) + ')');
        rendLine(c, a, a.big ? 3 : 2, '#FFFFFF');
        /* embers, fixed seeds along the cut, thrown out both ways and up */
        c.fillStyle = 'rgba(255,170,80,' + k.toFixed(2) + ')';
        for (j = 0; j < (a.big ? 28 : 12); j++) {
          s = ((j * 0.618) % 1 - 0.5);
          d = (2 + age * (0.02 + (j % 5) * 0.01)) * (j % 2 ? 1 : -1);
          c.fillRect((mx + dx * s + nx * d) | 0, (my + dy * s + ny * d - age * 0.01) | 0, 1 + (j % 2), 1 + (j % 2));
        }
        c.globalCompositeOperation = 'source-over';
        continue;
      }
      age -= 320;
      if (age < 1400) { rendLine(c, a, 2, 'rgba(120,10,20,' + (0.6 * (1 - age / 1400)).toFixed(2) + ')'); continue; }
      sl.cuts.splice(i, 1);
    }
    sl.raf = requestAnimationFrame(slashDraw);
  }
  /* one cut through some rows, falling or rising, or (big) through the
     whole panel; hit() runs when the rift opens */
  function cutAt(rows, up, big, hit) {
    var L = slashLayer();
    if (!L) { hit(); return; }
    /* canvas space: the window's padding box (inside its 24px rim), at half scale */
    var wb = box._win.getBoundingClientRect(), r = rows[0].getBoundingClientRect(), p = box._side.getBoundingClientRect();
    var ox = wb.left + box._win.clientLeft, oy = wb.top + box._win.clientTop;
    var y1 = (r.top - 6 - oy) / 2, y2 = (rows[rows.length - 1].getBoundingClientRect().bottom + 6 - oy) / 2, a;
    if (big) a = { x1: (p.left - ox - 120) / 2, y1: (p.bottom - oy + 16) / 2, x2: (p.right - ox + 40) / 2, y2: (p.top - oy - 24) / 2 };
    else a = { x1: (r.left - ox - 24) / 2, y1: up ? y2 : y1, x2: (r.left - ox + p.width) / 2, y2: up ? y1 : y2 };
    a.t0 = performance.now(); a.big = big; a.tele = big ? 340 : 120;
    L.cuts.push(a);
    /* her approaching chime before the big one: ticks closing in */
    if (big && NEU.sfx && NEU.sfx.tick) { NEU.sfx.tick(); seqLater(170, function () { NEU.sfx.tick(); }); }
    seqLater(a.tele, hit);
  }
  function scalSfx(n) { if (NEU.scal && NEU.scal.sfx) NEU.scal.sfx(n); }
  /* About two seconds in all, or nobody stays for the end: the lie is up
     at once, three quick strikes tear the numbers open, only "healing: on"
     is left standing, and the big cut goes through the panel itself. The
     two halves drop away and the truth is what was behind them. */
  function tearLies(s, ul, n, cv) {
    var lis = [].slice.call(ul.querySelectorAll('li.is-faking')), last = lis.pop(), t = ul._end + 260;
    function tear(li) {
      li.classList.remove('is-faking');
      li.classList.add('is-cut');
      var lie = li.querySelector('.menu__fake');
      if (lie) setTimeout(function () { lie.hidden = true; }, 480);
    }
    function strike(at, rows, up) {
      seqLater(at, function () {
        cutAt(rows, up, false, function () {
          rows.forEach(tear);
          scalSfx('giga-hit');
          if (NEU.juice && NEU.juice.shakeEl) NEU.juice.shakeEl(box, 'medium');
        });
      });
    }
    strike(t, lis.slice(0, 2), false);
    strike(t += 230, lis.slice(2, 4), true);
    strike(t += 190, lis.slice(4), false);
    seqLater(t += 300, function () { s.classList.add('is-hoping'); if (NEU.sfx && NEU.sfx.heart) NEU.sfx.heart(); });
    seqLater(t + 420, function () {
      cutAt([last], true, true, function () {
        var halves = ['a', 'b'].map(function (k) {
          var h: any = s.cloneNode(true), c = h.querySelector('canvas');
          h.classList.add('menu__half', 'menu__half--' + k);
          h.setAttribute('aria-hidden', 'true');
          if (c && cv) c.getContext('2d').drawImage(cv, 0, 0);
          return h;
        });
        tear(last);
        scalSfx('giga-hit');
        if (NEU.juice && NEU.juice.shakeEl) NEU.juice.shakeEl(box, 'large');
        if (NEU.sfx && NEU.sfx.heart) NEU.sfx.heart();
        s.classList.remove('is-lying', 'is-hoping');
        s.classList.add('is-broken');
        var bb = s.querySelector('.menu__banner b');
        if (bb) bb.textContent = MOOD.finalbreath[0];
        setMood(box._desc, 'finalbreath');
        var m = s.querySelector('.glyph__meter');
        if (m && NEU.glyph) m.parentNode.replaceChild(NEU.glyph.meter(n + 1), m);
        if (cv) previewStart(cv, n);
        if (NEU.glyph && NEU.glyph.type) NEU.glyph.type(box._desc, FX[NEU.diff.list()[n]] || FALLBACK_FX);
        halves.forEach(function (h) { s.appendChild(h); });
        seqLater(620, function () { halves.forEach(function (h) { h.remove(); }); });
      });
    });
  }

  /* ── corroded iron pixel-art sprites for the Bot lock ─────────────
     Lit and quantized on an exact integer pixel grid (shadows #55565e,
     mid #8b8b94, worn highlights #c5c5cc, sparse rust flecks #7d6a55).
     Rendered at exact 2x pixel scale via crispEdges SVG rects (no
     mixels, crisp at 1x and 2x DPR, works identically in jsdom). */
  var IRON_PAL: any = {
    K: '#18191f', D: '#383942', S: '#55565e', G: '#70717a',
    M: '#8b8b94', L: '#a8a9b2', H: '#c5c5cc', W: '#e2e3ea',
    P: '#332920', O: '#574636', R: '#7d6a55', T: '#927b64'
  };
  var IRON_ART: any = {
    padBig: [
      '..........KKKKKK..........',
      '........KKMHHHHMKK........',
      '.......KMHWWWWLLLGK.......',
      '.....KMLHLLMMMMLLMGMK.....',
      '....KMMHMMSSKKMMLLMSMK....',
      '....KMHMMSKM..MGMLLSMK....',
      '....KMHHSSMK..KMLLMMMK....',
      '....KHWMMKM....MGLLGSK....',
      '....KHWLLK......KLLMGK....',
      '....KHWLLK......KLLMGK....',
      '....KHWMMK......KGMGGK....',
      '....KHHGGK......KGOOGK....',
      '..KKKHHGGKKKKKKKKGOOGKKK..',
      '.KWWWHLLLHHHHGHGWHHHHHGGK.',
      'KWHHHKKKKLLLLSLLLKKKKLLLPK',
      'KLLLLLTTTLLLLSLLLLLLLLLLKK',
      'KMMMMMSRRSGMMMGGGGGMMMMDKK',
      'KMMLWGSPPPPPPKKPPPPMGWLDKK',
      'KMMWHGSPDDDDDDDDDPPMGWHDKK',
      'KMMGGGSSSSSPOOGSSDDMGGGDKK',
      'KMMOOOOSSSPPKKGGGSSOOOODKK',
      'KMMMGPPSSSSKKKKGGGSGSGSDKK',
      'KMMLGPDSSSGKKKKMGGGGGMSDKK',
      'KMMMGPDSSSGSKKLGGGGGGMSKKK',
      'KMMMMPDSSGGSKKLGGGSGGMGSPK',
      'KMMMMPDSGGGSKKLGGSSRGMSSPK',
      'KMGGMMMSSGGSKKLGSSRRRODDKK',
      'KMLLGGSSGGGKKKKGGGRROODDKK',
      'KMMWWGSSGGGMMMMMGGGOSWWDKK',
      'KMMWHGSSSSSSSSOOOOOGGHHKKK',
      'KSSSPPDDDDDDDDDPPDDDDDKKKK',
      '.KSPPPPPPPDKKKKKKKKPPKKKK.',
      '..KKKKKKKKKKKKKKKKKKKKKK..'
    ],
    padMini: [
      '....KKKKKK....',
      '...KHHWWLLK...',
      '..KHHWWWWMMK..',
      '..KMMMKKMMMK..',
      '..KMMK..KLLK..',
      '..KMGK..KMGK..',
      '.KKGSKKKKGSKK.',
      'KWHLMLMWWWLLGK',
      'KLLHLLLWWLLSSK',
      'KLHHHHKKMMHHKK',
      'KLLWWWKKHHHDKK',
      'KLHHHHKKLLLSKK',
      'KLLLLLKKLLOOKK',
      'KGLDOSSSSODSDK',
      'KGGPPPKKKKKKKK',
      '.KKKKKKKKKKKK.'
    ],
    rowChains: [
      '.KKKK..............KKKK.',
      'MHHLLKK..........KKMMLLM',
      'MHPMMMGM........MMKKMKSM',
      'MMMKKLLM........MHHKKSSM',
      '.MKMDSGGKK....KKMMWMDKM.',
      '..KKDDGLLS....HMMSKKKK..',
      '....KKKGLLGKKGLLGKKK....',
      '.......KSSK..KSSK.......',
      '.......KDGK..KSSK.......',
      '....KKKSHMGKKMHMGKKK....',
      '..KKMMWWSSHWSGGGLLDDKK..',
      '.MMSDLLLKKSMMDKKWWWGMMM.',
      'MHHKKSSM..KKKK..MGGKKLLM',
      'MLDMPKKM........MDDSMKSM',
      'MSWWWKK..........KKKSDDM',
      '.KKKK..............KKKK.'
    ],
    centerRing: [
      '.......KKKKKKKK.......',
      '.....KKLWLLLLHLKK.....',
      '....KLLWWWWWWHHLMK....',
      '...KLLWMMGGGMHHHMMK...',
      '..LLHWSSOODDSSLLHHGL..',
      '.LLRTKKPKKKKKKGGLHMGL.',
      '.RRTDKKK......KKMHGOL.',
      'KRTDDKR........LOHHGSK',
      'KLLDKK..........KMHGSK',
      'KLWGSK..........KSWGPK',
      'KLWGSK..........KLMGPK',
      'KLWGSK..........KLWGPK',
      'KLWMSK..........KLWGPK',
      'KWWMSK..........KLWGSK',
      'KLWWLGL........LLWGGSK',
      '.LLLLMKK......KKRMMPL.',
      '.LMMLLMSKKKKKKLLRROPL.',
      '..MSMMMLDMMMMMLMSSDR..',
      '...MSSLLLLHHHHGSKKR...',
      '....MSSGGSSSSSSKKM....',
      '.....KKDGKKKKSKKK.....',
      '.......KKKKKKKK.......'
    ],
    cornerRing: [
      '..KKKKKK..',
      '.KHHHHHHK.',
      'KHHHMMMMMK',
      'KMMMKKGGGK',
      'KMMK..KMMK',
      'KMMK..KMMK',
      'KWWWKKTTMK',
      'KMMLLLDDMK',
      '.KSSMMSSK.',
      '..KKKKKK..'
    ],
    openTL: [
      ['..KKKKK.....', '.KHHLLLK....', 'KHHGGLLLKK..', 'KHHHKKLLLLK.', 'KLLGM.MLLMMK', 'KMMMMM.MWWWK', '.KGGGGKKSSSK', '..KKGGLGSSSK', '....KMMSSSK.', '.....KKKKK..'],
      ['..KKKKK.....', '.KHHLLLK....', 'KHHGGGGGKK..', 'KHHHKKKLLLK.', 'KMMGM.GMMMMK', 'KSSLLL.RRSSK', '.KKKKKKKKMMK', '..KKWWWWDDDK', '....KWWWDDK.', '.....KKKKK..'],
      ['..KKKKK.....', 'KMHHHHHK....', 'KPLLLLHHKK..', 'KPLMKKMMMMK.', 'KHHGM.MMMMMK', 'KMMGGG.GWWKK', '.KKGGGKKWWKK', '..KKSSLGDDDK', '....KKMMMMK.', '.....KKKKK..']
    ],
    openTR: [
      ['.....KKKKK..', '....KWWWLLK.', '..KKHHHWWMMK', '.KHHGGKKGGGK', 'KHHGGM.MMSSK', 'KHHHM.GGSSSK', 'KLLLKKSGGGK.', 'KMMMWLSSKK..', '.KSSSSSK....', '..KKKKK.....'],
      ['.....KKKKK..', '....KWWWHHK.', '..KKWWWWWWKK', '.KWWMMKKGGGK', 'KWWMML.MMSSK', 'KWWWL.ROTSSK', 'KHHHKKDOOSK.', 'KHSSWLSSKK..', '.KSSSSSK....', '..KKKKK.....'],
      ['.....KKKKK..', '....KWWWLLK.', '..KKMMMWWMMK', '.KHTTKKKGGGK', 'KHHOOR.MMSSK', 'KHHHM.GGWSSK', 'KLLLKKDSSSK.', 'KLSSWMDDKK..', '.KDDDDDK....', '..KKKKK.....']
    ],
    edgeTL: [
      ['.KKK......', 'KHHHKK....', 'KHHHLLK...', '.KMMMLLK..', '..KMMMMMK.', '...KGGGLLK', '....KKSSSK', '......KKK.'],
      ['.KKK......', 'KHHHKK....', 'KHHHLLK...', '.KMMMLLK..', '..KMMRRRK.', '...KMOOLLK', '....KKSSSK', '......KKK.']
    ],
    edgeTR: [
      ['......KKK.', '....KKLLLK', '...KHHGGGK', '..KHHSSSK.', '.KHHSSSK..', 'KLLSSSK...', 'KSSSKK....', '.KKK......'],
      ['......KKK.', '....KKLLLK', '...KHHGGGK', '..KHHSSSK.', '.KLMMSSK..', 'KLLDDSK...', 'KSSSKK....', '.KKK......']
    ],
    open45TL: [
      ['....KKK.......', '...KHHHK......', '.KMHHLLLK.....', 'KMHHSSMMMK....', 'KMLSSKKLLLK...', 'KMLLGM.KKLLMK.', '.KMMMMM.GLMMMK', '..KMMMMKKWWSMK', '...KMMMHGMMSMK', '....KMGGGGSMK.', '.....KMSSSMK..', '......KKKKK...'],
      ['....KKK.......', '..KGLLLK......', '..KPMMMMK.....', 'KGLLDDDLLK....', 'KMHHDKKGGGK...', 'KMLLGM.KKMMGK.', '.KMMMMM.RTGGMK', '..KMMMMKKDSSMK', '...KMMMMOSSKK.', '....KGSSSSSLK.', '.....KLSSSLK..', '......KKKKK...']
    ],
    open45TR: [
      ['.......KKK....', '......KWWWK...', '.....KWWWHHLK.', '....KWWWHHLLLK', '...KWWWKKWWSLK', '.KLWMML.LMSSLK', 'KLWLLL.LMSSLK.', 'KLWWWKKGHSLK..', 'KLHLLWMSSLK...', '.KLMMMSSLK....', '..KLSSSLK.....', '...KKKKK......'],
      ['.......KKK....', '......KWWWK...', '.....KWWWHHLK.', '....KWWWHHLLLK', '...KWWWKKWWSLK', '.KLWMML.LMSSLK', 'KLWLLL.ROMSLK.', 'KLWWWKKORRLK..', 'KLHLLWMSSLK...', '.KLMMMSSLK....', '..KLSSSLK.....', '...KKKKK......']
    ],
    edge45TL: [
      ['..KK......', '.KLLK.....', 'KHHLLK....', 'KLLLMMK...', '.KMMMMMK..', '..KMMMMMK.', '...KMMMLLK', '....KSSSSK', '.....KLLK.', '......KK..']
    ],
    edge45TR: [
      ['......KK..', '.....KWWK.', '....KHHMMK', '...KHHSSSK', '..KHHHSSK.', '.KHHHSSK..', 'KHHSSSK...', 'KMMMMK....', '.KSSK.....', '..KK......']
    ]
  };
  function gridSvg(rows, cls) {
    var h = rows.length, w = rows[0].length, out = '', y, x, x2, ch, row;
    for (y = 0; y < h; y++) {
      row = rows[y]; x = 0;
      while (x < w) {
        ch = row.charAt(x);
        if (ch === '.' || !IRON_PAL[ch]) { x++; continue; }
        x2 = x + 1;
        while (x2 < w && row.charAt(x2) === ch) x2++;
        out += '<rect x="' + x + '" y="' + y + '" width="' + (x2 - x) + '" height="1" fill="' + IRON_PAL[ch] + '"/>';
        x = x2;
      }
    }
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" focusable="false" shape-rendering="crispEdges">' + out + '</svg>';
  }
  var _padBigSvg = null, _padMiniSvg = null, _rowChainsSvg = null;
  function padBigSvg() { return _padBigSvg || (_padBigSvg = gridSvg(IRON_ART.padBig, '')); }
  function padMiniSvg() { return _padMiniSvg || (_padMiniSvg = gridSvg(IRON_ART.padMini, '')); }
  function rowChainsSvg() { return _rowChainsSvg || (_rowChainsSvg = gridSvg(IRON_ART.rowChains, 'menu__tier-locksvg')); }
  /* Build forged pixel-art diagonal iron chains sized to the detail panel's
     exact 2x art-pixel grid (no stretching / no mixels). Pass 1 stamps
     corner shackles, open links and the center junction ring; Pass 2
     stamps edge-on links on top so the links visibly interlock. */
  function botChainsSvg(gw, gh) {
    gw = Math.max(80, Math.min(420, Math.round(gw || 264)));
    gh = Math.max(60, Math.min(340, Math.round(gh || 188)));
    var buf = new Array(gw * gh);
    function stamp(rows, cx, cy) {
      var sh = rows.length, sw = rows[0].length;
      var ox = Math.round(cx - sw / 2), oy = Math.round(cy - sh / 2), y, x, ch, px, py;
      for (y = 0; y < sh; y++) {
        py = oy + y;
        if (py < 0 || py >= gh) continue;
        for (x = 0; x < sw; x++) {
          ch = rows[y].charAt(x);
          if (ch === '.') continue;
          px = ox + x;
          if (px >= 0 && px < gw) buf[py * gw + px] = ch;
        }
      }
    }
    var cx = (gw - 1) / 2, cy = (gh - 1) / 2 + 6;
    var use45 = (gw / Math.max(1, gh)) < 1.18;
    var openA = use45 ? IRON_ART.open45TL : IRON_ART.openTL;
    var openB = use45 ? IRON_ART.open45TR : IRON_ART.openTR;
    var edgeA = use45 ? IRON_ART.edge45TL : IRON_ART.edgeTL;
    var edgeB = use45 ? IRON_ART.edge45TR : IRON_ART.edgeTR;
    var corners = [[9, 6, 0], [gw - 6, 6, 1], [9, gh - 6, 1], [gw - 6, gh - 6, 0]];
    var pitch = 7.4, pass, arm, c, dx, dy, len, ux, uy, d, idx, set;
    for (arm = 0; arm < 4; arm++) stamp(IRON_ART.cornerRing, corners[arm][0], corners[arm][1]);
    for (pass = 0; pass < 2; pass++) {
      if (pass === 1) stamp(IRON_ART.centerRing, cx, cy);
      for (arm = 0; arm < 4; arm++) {
        c = corners[arm]; dx = c[0] - cx; dy = c[1] - cy;
        len = Math.sqrt(dx * dx + dy * dy) || 1;
        ux = dx / len; uy = dy / len;
        set = pass === 0 ? (c[2] ? openB : openA) : (c[2] ? edgeB : edgeA);
        for (d = 11, idx = 0; d <= len - 4; d += pitch, idx++) {
          if ((idx & 1) !== pass) continue;
          stamp(set[(idx + arm) % set.length], cx + ux * d, cy + uy * d);
        }
      }
    }
    var out = '', y, x, x2, ch;
    for (y = 0; y < gh; y++) {
      x = 0;
      while (x < gw) {
        ch = buf[y * gw + x];
        if (!ch || !IRON_PAL[ch]) { x++; continue; }
        x2 = x + 1;
        while (x2 < gw && buf[y * gw + x2] === ch) x2++;
        out += '<rect x="' + x + '" y="' + y + '" width="' + (x2 - x) + '" height="1" fill="' + IRON_PAL[ch] + '"/>';
        x = x2;
      }
    }
    return '<svg class="botlock__svg" viewBox="0 0 ' + gw + ' ' + gh + '" aria-hidden="true" focusable="false" shape-rendering="crispEdges">' + out + '</svg>';
  }

  /* Menu particle canvas: renders NEU.juice.burst particles over the menu
     while any burst is alive, and tears itself down as soon as the pool empties. */
  var fx: any = null, rattleTimer: any = 0, chainRaf: any = 0, hoverLockAt = 0;
  function fxStop() {
    if (fx) {
      if (fx.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(fx.raf);
      if (fx.cv && fx.cv.parentNode) fx.cv.parentNode.removeChild(fx.cv);
      fx = null;
    }
  }
  function fxTick(now) {
    if (!fx || !active) { fxStop(); return; }
    var w = Math.ceil((window.innerWidth || 1280) / 2), h = Math.ceil((window.innerHeight || 800) / 2);
    if (fx.cv.width !== w || fx.cv.height !== h) { fx.cv.width = w; fx.cv.height = h; }
    var dt = fx.last ? Math.min(0.05, (now - fx.last) / 1000) : 1 / 60;
    fx.last = now;
    fx.cx.clearRect(0, 0, w, h);
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(fx.shim, dt);
    var live = NEU.juice && NEU.juice.activeParticles ? NEU.juice.activeParticles() : 0;
    var booms = NEU.juice && NEU.juice.activeBooms ? NEU.juice.activeBooms : 0;
    if (live > 0 || booms > 0) fx.raf = requestAnimationFrame(fxTick);
    else fxStop();
  }
  function fxStart() {
    if (!active || !box || reduced() || !NEU.juice || !NEU.juice.drawParts) return;
    if (typeof requestAnimationFrame !== 'function') return;
    if (NEU.juice.activeParticles && !NEU.juice.activeParticles()) return;
    if (!fx) {
      var cv = el('canvas', 'menu__fx'), cx = null;
      cv.width = Math.ceil((window.innerWidth || 1280) / 2);
      cv.height = Math.ceil((window.innerHeight || 800) / 2);
      cv.setAttribute('aria-hidden', 'true');
      try { cx = cv.getContext && cv.getContext('2d'); } catch (e) { cx = null; }
      if (!cx) return;
      box.appendChild(cv);
      /* Draw NEU.juice particles snapped to the menu's 2x art-pixel grid. */
      var shim: any = {
        globalAlpha: 1, fillStyle: '#8b8b94', strokeStyle: '#8b8b94', lineWidth: 1,
        save: function () { cx.save(); },
        restore: function () { cx.restore(); },
        beginPath: function () { cx.beginPath(); },
        arc: function (x, y, r, a, b) { cx.arc(x * 0.5, y * 0.5, r * 0.5, a, b); },
        stroke: function () { cx.globalAlpha = shim.globalAlpha; cx.strokeStyle = shim.strokeStyle; cx.lineWidth = shim.lineWidth; cx.stroke(); },
        fillRect: function (x, y, rw, rh) {
          var gx = Math.round(x * 0.5), gy = Math.round(y * 0.5);
          var gw = rw >= 3 ? 2 : 1, gh = rh >= 3 ? 2 : 1;
          cx.globalAlpha = shim.globalAlpha;
          if (gw > 1) { cx.fillStyle = '#18191f'; cx.fillRect(gx + 1, gy + 1, gw, gh); }
          cx.fillStyle = shim.fillStyle;
          cx.fillRect(gx, gy, gw, gh);
        }
      };
      fx = { cv: cv, cx: cx, shim: shim, raf: 0, last: 0 };
    }
    if (!fx.raf) fx.raf = requestAnimationFrame(fxTick);
  }

  /* Bot lock: until Easy is cleared (easy_clear, written by act4's
     ending while Easy is picked) Bot sits chained in its row and detail
     panel: four forged iron chains from the corners to one corroded
     iron padlock at the crossing. Landing on Bot (focus or hover)
     rattles both locks and sheds iron/rust chips; picking it is refused
     with a heavier rattle and shake. */
  function botLocked() {
    /* no predicate (a stubbed diff) means no gate to apply */
    return !!(NEU.diff && NEU.diff.botUnlocked && !NEU.diff.botUnlocked());
  }
  function ironBurst(node, small, strong) {
    if (!node || !NEU.juice || !NEU.juice.burst) return;
    var r = node.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var gN = small ? (strong ? 4 : 3) : (strong ? 6 : 4);
    var hN = small ? (strong ? 3 : 2) : (strong ? 4 : 3);
    var rN = small ? (strong ? 3 : 2) : (strong ? 4 : 3);
    var spd = small ? (strong ? 105 : 82) : (strong ? 138 : 108);
    NEU.juice.burst(cx, cy, gN, '#9c9da6', spd, 'impact');
    NEU.juice.burst(cx, cy, hN, '#d8d9e0', spd + 22, 'impact');
    NEU.juice.burst(cx, cy, rN, '#b07a52', spd - 14, 'impact');
  }
  function botLockFx(sound, strong?) {
    hoverLockAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    var L = box._botlock, R = box._botrowlock;
    if (sound && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    if (!L && !R) return;
    clearTimeout(rattleTimer);
    var targets = [L, R];
    for (var i = 0; i < targets.length; i++) {
      if (!targets[i]) continue;
      targets[i].classList.remove('is-rattling', 'is-denied');
      void targets[i].offsetWidth;
      targets[i].classList.add('is-rattling');
      if (strong) targets[i].classList.add('is-denied');
    }
    rattleTimer = setTimeout(function () {
      for (var j = 0; j < targets.length; j++) {
        if (targets[j]) targets[j].classList.remove('is-rattling', 'is-denied');
      }
    }, strong ? 640 : 560);
    if (L) ironBurst(L.querySelector('.botlock__pad') || L, false, !!strong);
    if (R) ironBurst(R, true, !!strong);
    fxStart();
  }
  function denyBot() {
    if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    var b = box._body.querySelector('.menu__tier[data-i="0"]');
    if (NEU.juice && NEU.juice.shakeEl) {
      if (b) NEU.juice.shakeEl(b, 'medium');
      if (box._botlock) NEU.juice.shakeEl(box._botlock, 'medium');
    }
    botLockFx(false, true);
    note('* locked. clear easy first.');
  }

  function tierPanel(n) {
    var s = box._side, T = NEU.diff && NEU.diff.table ? NEU.diff.table() : null;
    seqStop();
    if (chainRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(chainRaf); chainRaf = 0; }
    s.textContent = '';
    box._botlock = null;
    s.classList.remove('is-lying', 'is-hoping', 'is-broken', 'is-botlocked');
    if (!T) return;
    var id = NEU.diff.list()[n], mood = MOOD[id];
    var lie = id === 'finalbreath' && cutsOk() ? 1 : -1;   /* Easy's numbers, told as good news */
    if (lie >= 0) s.classList.add('is-lying');
    setMood(s, id);
    setMood(box._desc, lie >= 0 ? 'easy' : id);
    var top = el('div', 'menu__side-top');
    top.appendChild(el('h4', 'menu__side-h', NEU.diff.name(n)));
    if (NEU.glyph) top.appendChild(NEU.glyph.meter(lie >= 0 ? lie + 1 : n + 1));
    s.appendChild(top);
    if (mood) {
      var ban = el('div', 'menu__banner');
      ban.appendChild(el('b', '', lie >= 0 ? 'all good!' : mood[0]));
      ban.appendChild(el('small', '', mood[1]));
      s.appendChild(ban);
    }
    var cv = el('canvas', 'menu__preview');
    cv.width = PW; cv.height = PH;
    s.appendChild(cv);
    previewStart(cv, lie >= 0 ? lie : n);
    /* "new" = what changes against the next tier toward Medium, so each
       step up (or down) shows exactly what it adds */
    var ref = n < 2 ? n + 1 : n > 2 ? n - 1 : n, rows = [], key;
    for (var i = 0; i < STATS.length; i++) {
      key = STATS[i][0];
      rows.push([STATS[i][1], fmtMul(T[key][n], STATS[i][2], STATS[i][3]), T[key][n] !== T[key][ref],
        lie >= 0 && T[key][lie] !== T[key][n] ? fmtMul(T[key][lie], STATS[i][2], STATS[i][3]) + ' (' + LIE_TAG[key] + ')' : '']);
    }
    rows.push(['healing', T.heals[n] ? 'on' : 'off', T.heals[n] !== T.heals[ref], lie >= 0 ? 'on (always!)' : '']);
    var ul = statList(rows, lie >= 0);
    s.appendChild(ul);
    if (id === 'bot' && botLocked()) {
      s.classList.add('is-botlocked');
      var lk = el('div', 'botlock');
      lk.setAttribute('aria-hidden', 'true');
      var gw = s.clientWidth > 40 ? Math.round(s.clientWidth / 2) : 264;
      var gh = s.clientHeight > 40 ? Math.round(s.clientHeight / 2) : 188;
      lk.innerHTML = botChainsSvg(gw, gh) + '<span class="botlock__pad">' + padBigSvg() + '</span>';
      s.appendChild(lk);
      box._botlock = lk;
      if (typeof requestAnimationFrame === 'function') {
        chainRaf = requestAnimationFrame(function () {
          chainRaf = 0;
          if (!box || box._botlock !== lk || !s.clientWidth || !s.clientHeight) return;
          var nw = Math.round(s.clientWidth / 2), nh = Math.round(s.clientHeight / 2);
          if (Math.abs(nw - gw) > 2 || Math.abs(nh - gh) > 2) {
            var old = lk.querySelector('.botlock__svg');
            if (old) old.outerHTML = botChainsSvg(nw, nh);
          }
        });
      }
    }
    if (lie >= 0) tearLies(s, ul, n, cv);
  }

  function filePanel() {
    var s = box._side, save = NEU.save && NEU.save.load ? NEU.save.load() : null;
    s.textContent = '';
    s.appendChild(el('h4', 'menu__side-h', 'file'));
    var rows = [['tier', NEU.diff && NEU.diff.name ? NEU.diff.name() : 'Medium']];
    if (save) rows.push(['time', NEU.save.playtime ? fmtTime(NEU.save.playtime()) : '0:00']);
    else rows.push(['progress', 'nothing yet']);
    s.appendChild(statList(rows));
  }

  function configPanel() {
    var s = box._side;
    var st = NEU.settings;
    var tier = NEU.diff && NEU.diff.name ? NEU.diff.name() : 'Medium';
    var motion = st && st.reduced ? 'calm' : 'full';
    var shake = st && st.shakePct !== undefined ? st.shakePct + '%' : '100%';
    s.textContent = '';
    s.appendChild(el('h4', 'menu__side-h', 'config'));
    s.appendChild(statList([['difficulty', tier], ['motion', motion], ['shake', shake]]));
  }

  function slotsPanel() {
    var s = box._side;
    var cards = NEU.save && NEU.save.slots ? NEU.save.slots() : [];
    var rows = [], i, card, m;
    for (i = 0; i < 3; i++) {
      card = cards[i] || { empty: true, ok: true };
      m = card.meta || {};
      rows.push(['slot ' + (i + 1), card.empty ? 'empty' : (!card.ok ? 'unreadable' : (m.diff || 'saved') + (m.pct != null ? ' \u00b7 ' + m.pct + '%' : '') + ' \u00b7 ' + fmtTime(m.t_play))]);
    }
    s.textContent = '';
    s.appendChild(el('h4', 'menu__side-h', 'slots'));
    s.appendChild(statList(rows));
  }

  function celPanel() {
    var s = box._side;
    var f = NEU.save && NEU.save.flag ? NEU.save.flag('cel_route') : null;
    var i = f && typeof f.i === 'number' ? Math.min(11, Math.max(0, f.i)) : 0;
    s.textContent = '';
    s.appendChild(el('h4', 'menu__side-h', 'cel rooms'));
    s.appendChild(statList([['route', i + '/11']]));
  }

  function rootPanel(label) {
    if (label === 'Config') configPanel();
    else if (label === 'Save') slotsPanel();
    else if (label === 'Cel rooms') celPanel();
    else filePanel();
  }

  function describe(n) {
    if (!box || !n || !box._desc) return;
    var text = '';
    if (n.classList && n.classList.contains('menu__tier')) {
      var i = +n.getAttribute('data-i'), snd = MOOD_SFX[NEU.diff.list()[i]];
      tierPanel(i);
      if (NEU.diff.list()[i] === 'bot' && botLocked()) botLockFx(true);
      else if (snd && NEU.sfx && NEU.sfx[snd]) NEU.sfx[snd](snd === 'hit' ? 0.7 : undefined);
      text = n.querySelector('.menu__tier-fx') ? n.querySelector('.menu__tier-fx').textContent : '';
      if (box._side.classList.contains('is-lying')) text = LIE_LINE;
    } else if (n.classList && n.classList.contains('menu__act')) {
      text = HINT[n.textContent] || '';
      if (screen === 'difficulty' && NEU.diff && NEU.diff.index) tierPanel(NEU.diff.index());
      else {
        if (screen === 'root') rootPanel(n.textContent);
        box._desc.removeAttribute('data-mood');
      }
    }
    if (NEU.glyph && NEU.glyph.type) NEU.glyph.type(box._desc, text);
    else box._desc.textContent = text;
  }

  function layout() {
    previewStop();
    seqStop();
    fxStop();
    clearTimeout(rattleTimer);
    if (chainRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(chainRaf); chainRaf = 0; }
    box._win.removeAttribute('data-mood');
    box._side.textContent = '';
    box._side.removeAttribute('data-mood');
    box._side.classList.remove('is-botlocked');
    box._botlock = null;
    box._botrowlock = null;
    box._desc.textContent = '';
    box._desc.removeAttribute('data-mood');
    box._win.setAttribute('data-tag', screen === 'root' ? (paused ? 'paused' : 'start') : (TAG[screen] || 'menu'));
    box._win.classList.toggle('is-wide', screen === 'root' || screen === 'difficulty' || screen === 'breath');
  }

  /* The buttons currently on screen, in visual order. */
  function focusables() {
    var nodes = box._body.querySelectorAll(
      '.menu__act:not(:disabled), .menu__tier:not(:disabled), .breath-letter:not(:disabled), textarea:not(:disabled), input:not(:disabled)');
    return Array.prototype.slice.call(nodes);
  }

  function focusAt(i) {
    list = focusables();
    if (!list.length) return;
    index = (i + list.length) % list.length;
    list[index].focus();
  }

  function note(msg) { if (announce) announce.textContent = msg || ''; }

  function clear() { box._body.textContent = ''; list = []; index = 0; }

  function heading(text) {
    var h = el('h3', 'menu__h', text);
    box._body.appendChild(h);
    return h;
  }

  /* A question with two ways out. Every destructive action in here
     goes through ask(): overwriting a slot, importing a file, starting
     over. One shape, so none of them can be missed. */
  function ask(title, msg, yesLabel, onYes, onNo, mood?) {
    pending = { title: title, msg: msg, yesLabel: yesLabel, onYes: onYes, onNo: onNo, mood: mood };
    setScreen('confirm');
  }

  function ioArea(value, ro, label) {
    var ta = el('textarea', 'menu__io');
    ta.value = value || '';
    ta.readOnly = !!ro;
    ta.rows = 8;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', label);
    return ta;
  }

  function download(name, text) {
    try {
      if (!window.Blob || !window.URL || !window.URL.createObjectURL) return false;
      var url = window.URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      var a = el('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return true;
    } catch (e) { return false; }
  }

  /* ── screens ──────────────────────────────────────────────────── */
  /* Pause console: three actions, then a read-only line per setting.
     Values are read from their owners each time, never cached. */
  function sumRows() {
    var S: any = NEU.settings || {}, d = NEU.diff && NEU.diff.name ? NEU.diff.name() : '';
    return [
      ['difficulty', String(d).toLowerCase() + (host && host.nextSong ? ' \u00b7 next song' : '')],
      ['sound', S.muted ? 'off' : (S.music !== undefined ? S.music + '%' : 'on')],
      ['motion', S.reduced ? 'calm' : 'full'],
      ['shake', S.shakePct === 0 || S.shake && S.shakePct === undefined ? 'off' : (S.shakePct !== undefined ? S.shakePct + '%' : 'on')],
      ['session', NEU.save && NEU.save.sessionPlaytime ? fmtTime(NEU.save.sessionPlaytime()) : '0:00']
    ];
  }
  function sumFill(box_) {
    box_.textContent = '';
    sumRows().forEach(function (r) {
      var row = el('p', 'menu__sum-r');
      row.appendChild(el('span', '', r[0]));
      row.appendChild(el('b', '', r[1]));
      box_.appendChild(row);
    });
  }

  function root() {
    clear();
    if (paused) {
      box._body.appendChild(button('CONTINUE...', 'menu__primary', function () { close(); }));
      box._body.appendChild(button('CONFIG', '', function () {
        dbgLog('menu', 'settings requested paused');
        if (NEU.settings && NEU.settings.open) NEU.settings.open();
      }));
      box._body.appendChild(button('HIDE UI', '', function () {
        dbgLog('menu', 'hide-ui requested');
        if (NEU.tphud && NEU.tphud.setUIHidden) { NEU.tphud.setUIHidden(true); close(); }
      }));
      box._body.appendChild(button('SAVE PNG', '', function () {
        dbgLog('menu', 'png-export requested');
        if (NEU.tphud && NEU.tphud.exportPNG) NEU.tphud.exportPNG();
      }));
      box._body.appendChild(button('EXIT', 'menu__danger', function () {
        NEU.engine.confirmExit(host && host.name || 'the game', function () {
          var h = host;
          close(true);
          if (h) { if (h.exit) h.exit(); } else NEU.engine.leave();
        }, 'leave the game? your save is kept.');
      }));
      var sum = el('div', 'menu__sum');
      sumFill(sum);
      box._body.appendChild(sum);
      note('');
      return;
    }
    var save = NEU.save && NEU.save.load ? NEU.save.load() : null;
    heading(save ? 'the woods are still there.' : 'something is hidden down here.');
    box._body.appendChild(button('Play', 'menu__primary', function () {
      if (NEU.deck && NEU.deck.open) {
        close();
        NEU.deck.open({ shelf: true });
        return;
      }
      setScreen('difficulty');
    }));
    box._body.appendChild(button('Config', '', function () {
      dbgLog('menu', 'settings requested');
      if (NEU.settings && NEU.settings.open) NEU.settings.open();
    }));
    box._body.appendChild(button('Save', '', function () { setScreen('save'); }));
    if (NEU.celMode && NEU.celMode.open) {
      box._body.appendChild(button('Cel rooms', '', function () {
        dbgLog('menu', 'cel rooms requested');
        close();
        NEU.celMode.open(true);
      }));
    }
    filePanel();
    note('');
  }

  function hasSave() { return !!(NEU.save && NEU.save.load && NEU.save.load()); }

  /* Read-only window onto the two owners: quest.view() already hides the
     unreachable steps, and save.js owns every number shown here. No
     room ids or flag counts — those only ever spoiled the chain. */
  function progress() {
    clear();
    heading('where you are.');
    var data = (NEU.save && NEU.save.data) || {};
    var view = NEU.quest && NEU.quest.view ? NEU.quest.view() : [];
    for (var g = 0; g < view.length; g++) {
      var grp = view[g];
      var group = el('div', 'menu__prog');
      group.appendChild(el('h4', '', grp.group + ' ' + grp.n + '/' + grp.total));
      var ul = el('ul', '');
      for (var r = 0; r < grp.rows.length; r++) {
        var row = grp.rows[r];
        var line = (row.done ? '\u00d7 ' : '\u00b7 ') + row.text +
          (row.of ? ' (' + row.count + '/' + row.of + ')' : '');
        ul.appendChild(el('li', '', line));
      }
      group.appendChild(ul);
      box._body.appendChild(group);
    }
    /* P1-1 completion denominators: every category reads n/total. Names
       stay veiled: secrets are a count only, and quest rows above already
       read ??? until reachable. Counts come from the owners (items list,
       save flags), never a second copy here. */
    var flags = data.flags || {};
    function flagN(list: any) { var n = 0; for (var fi = 0; fi < list.length; fi++) if (flags[list[fi]]) n++; return n; }
    var ownedItems: any = {}, itemN = 0, allItems = NEU.items && NEU.items.all ? NEU.items.all : [];
    var held = data.items || [];
    for (var hi = 0; hi < held.length; hi++) if (!ownedItems[held[hi]] && NEU.items && NEU.items.get && NEU.items.get(held[hi])) { ownedItems[held[hi]] = 1; itemN++; }
    var rankN = 0, rk: any;
    for (rk in flags) if (Object.prototype.hasOwnProperty.call(flags, rk) && rk.indexOf('rank:') === 0 && flags[rk]) rankN++;
    var tierIds = NEU.diff && NEU.diff.list ? NEU.diff.list() : [];
    var tierList: any[] = [];
    for (var ti = 0; ti < tierIds.length; ti++) tierList.push('clear:' + tierIds[ti]);
    var celRoute = flags['cel_route'] && typeof flags['cel_route'].i === 'number' ? Math.min(11, Math.max(0, flags['cel_route'].i)) : 0;
    var qp = NEU.quest && NEU.quest.progress ? NEU.quest.progress() : { done: 0, total: 0 };
    var cats: any[] = [
      ['quests', qp.done, qp.total],
      ['items', itemN, allItems.length || 38],
      ['doors', rankN, 9],
      ['hearts', flagN(['dgn_heart_1', 'dgn_heart_2', 'dgn_heart_3', 'dgn_heart_4']), 4],
      ['chambers', flagN(['dgn_bell', 'dgn_book', 'dgn_drain', 'dgn_mimic', 'dgn_bridge', 'dgn_forge', 'dgn_cell', 'dgn_vault']), 8],
      ['cel maps', celRoute, 11],
      ['tiers', flagN(tierList), tierIds.length || 7],
      ['secrets', flagN(['secret_h1', 'secret_h2', 'secret_h3', 'dgn_book', 'dgn_vault']), 5]
    ];
    var catBox = el('div', 'menu__prog');
    catBox.appendChild(el('h4', '', 'the rest'));
    var cul = el('ul', '');
    for (var ci = 0; ci < cats.length; ci++) cul.appendChild(el('li', '', cats[ci][0] + ': ' + cats[ci][1] + '/' + cats[ci][2]));
    catBox.appendChild(cul);
    box._body.appendChild(catBox);
    var info = el('div', 'menu__file');
    info.appendChild(el('span', '', 'coins: ' +
      (NEU.save && NEU.save.coins ? NEU.save.coins() : (data.coins || 0))));
    info.appendChild(el('span', '', 'time: ' +
      (NEU.save && NEU.save.playtime ? fmtTime(NEU.save.playtime()) : '0:00')));
    var items = data.items || [];
    for (var i = 0; i < items.length; i++) {
      var def = NEU.items && NEU.items.get ? NEU.items.get(items[i]) : null;
      if (def && def.name) info.appendChild(el('span', '', 'item: ' + def.name));
    }
    var best = data.best || {};
    for (var b in best)
      if (Object.prototype.hasOwnProperty.call(best, b) && best[b] > 0)
        info.appendChild(el('span', '', b + ': ' + best[b]));
    box._body.appendChild(info);
    box._body.appendChild(button('Back', 'menu__back', function () { setScreen('root'); }));
    note('');
  }

  function difficulty() {
    clear();
    heading('pick how hard it pushes back.');
    var ids = NEU.diff && NEU.diff.list ? NEU.diff.list() : [];
    for (var i = 0; i < ids.length; i++) {
      (function (id, n) {
        var b = el('button', 'menu__tier');
        b.type = 'button';
        b.setAttribute('role', 'option');
        b.setAttribute('data-i', n);
        if (n === (NEU.diff && NEU.diff.index ? NEU.diff.index() : 2)) { b.classList.add('is-selected'); b.setAttribute('aria-selected', 'true'); }
        else b.setAttribute('aria-selected', 'false');
        if (id === 'bot' && botLocked()) {
          b.classList.add('is-locked');
          b.setAttribute('aria-disabled', 'true');
          b.setAttribute('aria-label', 'Bot, locked. Clear Easy first.');
          var lk = el('span', 'menu__tier-lock');
          lk.setAttribute('aria-hidden', 'true');
          lk.innerHTML = rowChainsSvg() + '<span class="menu__tier-lockpad">' + padMiniSvg() + '</span>';
          b.appendChild(lk);
          box._botrowlock = lk;
          b.addEventListener('mouseenter', function () {
            var now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (document.activeElement === b && now - hoverLockAt > 260) botLockFx(true, false);
          });
        }
        b.appendChild(el('b', 'menu__tier-name', NEU.diff.name ? NEU.diff.name(n) : id));
        var desc = el('span', 'menu__tier-fx', FX[id] || FALLBACK_FX);
        if (NEU.glyph) {
          desc.classList.add('glyph__copy');
          b.appendChild(NEU.glyph.meter(n + 1));
        }
        b.appendChild(desc);
        b.addEventListener('click', function () { chooseTier(id); });
        box._body.appendChild(b);
      })(ids[i], i);
    }
    var back = button('Back', 'menu__back', function () { setScreen('root'); });
    box._body.appendChild(back);
    note(hasSave() ? 'your progress is kept.' : 'saved in this browser only. pick again any time you press play.');
  }

  /* ── Final Breath: type the word, then the console boots ──────────
     The last tier cannot be started by a press alone. The word is the
     acceptance: a keyboard just types it, a controller walks the letters
     and presses Z. Both fill one value, and only the next right letter
     goes in: a wrong one shakes and is refused with nothing lost. The
     boot between the gate and the first room keeps the menu open, so the
     engine stays frozen and no key slips in. */
  var BREATH_WORD = 'BREATHE';
  function breathScreen() {
    clear();
    setMood(box._win, 'finalbreath');
    heading('breathe in.');
    box._body.appendChild(el('p', 'menu__file', 'nothing heals on this tier. type the word to accept it.'));
    /* The field comes first, so opening the screen lands in it. It is not
       drawn: the letters are, and they show what is in it. */
    var input = el('input', 'breath-input'), letters = el('div', 'breath-letters');
    for (var i = 0; i < BREATH_WORD.length; i++) {
      (function (n) {
        var b = el('button', 'breath-letter', BREATH_WORD.charAt(n));
        b.type = 'button';
        b.setAttribute('aria-label', 'letter ' + BREATH_WORD.charAt(n));
        b.addEventListener('click', function () { put(typed + BREATH_WORD.charAt(n)); });
        letters.appendChild(b);
      })(i);
    }
    input.type = 'text';
    input.maxLength = BREATH_WORD.length;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'type the word to accept Final Breath');
    var msg = el('p', 'breath-msg');
    msg.setAttribute('aria-live', 'polite');
    msg.textContent = 'just type it. on a controller: each letter, then Z.';
    box._body.appendChild(input);
    box._body.appendChild(letters);
    box._body.appendChild(msg);
    box._body.appendChild(button('Back', 'menu__back', function () {
      setScreen('difficulty');
      focusAt(NEU.diff.list().indexOf('finalbreath'));
    }));
    note('');

    var typed = '';
    function paint() {
      input.value = typed;
      box._win.style.setProperty('--in', String(typed.length / BREATH_WORD.length));
      Array.prototype.forEach.call(letters.children, function (b, n) {
        b.classList.toggle('is-typed', n < typed.length);
        b.classList.toggle('is-next', n === typed.length);
      });
    }
    function put(v) {
      var bad = BREATH_WORD.indexOf(v) !== 0;
      msg.textContent = bad ? 'not that one. the next letter is ' + BREATH_WORD.charAt(typed.length) + '.' : 'just type it. on a controller: each letter, then Z.';
      msg.classList.toggle('is-bad', bad);
      if (bad) {
        box._body.classList.remove('is-wrong');
        void box._body.offsetWidth;
        box._body.classList.add('is-wrong');
      } else {
        if (v.length > typed.length && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
        typed = v;
      }
      paint();
      if (typed === BREATH_WORD) accept();
    }
    var booting = false;
    function accept() {
      if (booting || !active || screen !== 'breath') return;
      booting = true;
      if (NEU.sfx && NEU.sfx.heart) NEU.sfx.heart();
      bootToRoom(function () {
        if (NEU.diff && NEU.diff.set) NEU.diff.set('finalbreath');
        if (!hasSave() && NEU.save && NEU.save.newGame) NEU.save.newGame();
        close();
        if (NEU.act4 && NEU.act4.open) NEU.act4.open();
        var ov = document.getElementById('powerUp');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
      });
    }
    input.addEventListener('input', function () { put(input.value.toUpperCase()); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (typed !== BREATH_WORD) put('?'); }
      /* out of the field and onto the letters, where the next one is */
      if (/^Arrow/.test(e.key)) { e.preventDefault(); focusAt(typed.length + 1); }
    });
    paint();
  }

  /* ── the console boot between the gate and the first room ─────────
     One short frame: the logo wakes, a stepped bar fills, then a cut.
     The menu stays open the whole time (engine frozen), so the room
     cannot receive a key before it exists. Reduced motion gets the
     finished frame, no flicker, no bar sweep. */
  function bootToRoom(done) {
    var old = document.getElementById('powerUp');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ov = el('div', 'powerUp');
    ov.id = 'powerUp';
    ov.setAttribute('aria-hidden', 'true');
    var inner = el('div', 'powerUp__inner');
    var logo = el('div', 'powerUp__logo');
    logo.innerHTML = logoSvg();
    var bar = el('div', 'powerUp__bar');
    var segs = [];
    for (var i = 0; i < 12; i++) { var s = el('i'); bar.appendChild(s); segs.push(s); }
    var line = el('p', 'powerUp__line', 'console waking');
    inner.appendChild(logo);
    inner.appendChild(bar);
    inner.appendChild(line);
    ov.appendChild(inner);
    document.body.appendChild(ov);
    function frame(n) {
      for (var i = 0; i < segs.length; i++) segs[i].className = i < n ? 'is-on' : '';
      line.textContent = n >= segs.length ? 'console ready' : 'console waking';
    }
    if (reduced()) { frame(segs.length); setTimeout(done, 120); return; }
    var start = null;
    function tick(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / 900);
      frame(Math.min(segs.length, Math.ceil(k * segs.length)));
      if (k < 1) requestAnimationFrame(tick); else done();
    }
    requestAnimationFrame(tick);
  }

  function chooseTier(id, sure?) {
    if (id === 'bot' && botLocked()) { denyBot(); return; }
    /* the last tier is not started by a press: type its word first */
    if (id === 'finalbreath' && !sure) { setScreen('breath'); return; }
    if (NEU.diff && NEU.diff.set) NEU.diff.set(id);
    /* Play always lands here: a tier picked over an existing save keeps the save */
    if (!hasSave() && NEU.save && NEU.save.newGame) NEU.save.newGame();
    close();
    if (NEU.act4 && NEU.act4.open) NEU.act4.open();
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fmtDate(ms) {
    var d = new Date(Number(ms) || 0);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) +
      '-' + ('0' + d.getDate()).slice(-2);
  }

  function slotRow(n) {
    var cards = NEU.save && NEU.save.slots ? NEU.save.slots() : [];
    var card = cards[n - 1] || { empty: true, ok: true };
    var row = el('div', 'menu__slot');
    var label;
    if (card.empty) label = 'slot ' + n + ' \u00b7 empty';
    else if (!card.ok) label = 'slot ' + n + ' \u00b7 cannot load';
    else {
      var m = card.meta || {};
      label = 'slot ' + n + ' \u00b7 ' + (m.group || '?') + ' \u00b7 ' + (m.done || 0) +
        ' steps' + (m.pct != null ? ' \u00b7 ' + m.pct + '%' : '') + ' \u00b7 ' + (m.diff || '') + ' \u00b7 ' + fmtTime(m.t_play) +
        ' \u00b7 ' + fmtDate(m.saved);
    }
    row.appendChild(el('span', 'menu__slot-h', label));
    var acts = el('div', 'menu__slot-b');
    acts.appendChild(button('Save', 'menu__mini', function () {
      function write() {
        var saved = NEU.save && NEU.save.saveSlot ? NEU.save.saveSlot(n) : false;
        setScreen('save');
        note(saved ? 'saved \u2713 slot ' + n + '.' : 'could not save.');
      }
      if (card.empty) write();
      else ask('overwrite slot ' + n + '?', 'the file in this slot will be replaced.',
        'overwrite', write, function () { setScreen('save'); });
    }));
    if (card.ok || card.empty) {
      var loadBtn = button('Load', 'menu__mini', function () {
        var loaded = NEU.save && NEU.save.loadSlot ? NEU.save.loadSlot(n) : false;
        if (loaded) setScreen('save');
        note(loaded ? 'loaded slot ' + n + '.' : 'nothing saved in this slot yet.');
      });
      if (card.empty) loadBtn.disabled = true;
      acts.appendChild(loadBtn);
    }
    row.appendChild(acts);
    return row;
  }

  function saveScreen() {
    clear();
    var d = (NEU.save && NEU.save.data) || {};
    var tier = NEU.diff && NEU.diff.name ? NEU.diff.name() : 'Medium';
    var room = d.room || 'not in a room';
    var time = NEU.save && NEU.save.playtime ? fmtTime(NEU.save.playtime()) : '0:00';
    heading('this browser remembers you.');
    var info = el('p', 'menu__file');
    info.appendChild(el('span', '', 'tier: ' + tier));
    info.appendChild(el('span', '', 'last room: ' + room));
    info.appendChild(el('span', '', 'time: ' + time));
    box._body.appendChild(info);
    box._body.appendChild(slotRow(1));
    box._body.appendChild(slotRow(2));
    box._body.appendChild(slotRow(3));
    var util = el('div', 'menu__actions');
    util.appendChild(button('Progress', 'menu__mini', function () { setScreen('progress'); }));
    util.appendChild(button('Copy save text', 'menu__mini', function () { setScreen('export'); }));
    util.appendChild(button('Load save text', 'menu__mini', function () { importText = ''; setScreen('import'); }));
    box._body.appendChild(util);
    box._body.appendChild(button('New Game', 'menu__danger', function () {
      ask('erase this progress and start over?',
        'your save in this browser will be replaced.', 'start over',
        function () {
          if (NEU.save && NEU.save.newGame) NEU.save.newGame();
          setScreen('difficulty');
        }, function () { setScreen('save'); });
    }));
    box._body.appendChild(button('Back', 'menu__back', function () { setScreen('root'); }));
    note('');
  }

  function confirmScreen() {
    clear();
    var p = pending || { title: 'are you sure?', msg: '', yesLabel: 'yes', onNo: null, onYes: null };
    if (p.mood) setMood(box._win, p.mood);
    heading(p.title);
    if (p.msg) box._body.appendChild(el('p', 'menu__file', p.msg));
    box._body.appendChild(button('Keep', 'menu__primary', function () {
      var back = p.onNo; pending = null;
      if (back) back(); else setScreen('save');
    }));
    box._body.appendChild(button(p.yesLabel || 'yes', 'menu__danger', function () {
      var yes = p.onYes; pending = null;
      if (yes) yes();
    }));
    note('this cannot be undone.');
  }

  function exportScreen() {
    clear();
    heading('your save, as text.');
    var json = NEU.save && NEU.save.exportJSON ? NEU.save.exportJSON() : '{}';
    box._body.appendChild(ioArea(json, true, 'save JSON to copy'));
    box._body.appendChild(button('Download .json', '', function () {
      note(download('neu-save.json', json) ? 'downloaded.' : 'select the text and copy it.');
    }));
    box._body.appendChild(button('Back', 'menu__back', function () { setScreen('save'); }));
    note('copy the text, or download the file.');
  }

  function importScreen() {
    clear();
    heading('paste a save to load it.');
    var ta = ioArea(importText, false, 'save JSON to import');
    ta.addEventListener('input', function () { importText = ta.value; });
    box._body.appendChild(ta);
    box._body.appendChild(button('Load this save', 'menu__primary', function () {
      importText = ta.value;
      if (!importText.trim()) { note('paste a save first.'); return; }
      ask('replace this save with the pasted one?',
        'progress in this browser will be overwritten.', 'replace',
        function () {
          var res = NEU.save && NEU.save.importJSON ?
            NEU.save.importJSON(importText) : { ok: false, why: 'no save module' };
          if (res.ok) setScreen('save');
          note(res.ok ? 'loaded.' : 'could not load: ' + res.why);
        }, function () { setScreen('import'); });
    }));
    box._body.appendChild(button('Back', 'menu__back', function () { setScreen('save'); }));
    note('');
  }

  var SCREENS = {
    root: root, difficulty: difficulty, progress: progress, save: saveScreen,
    confirm: confirmScreen, export: exportScreen, import: importScreen,
    breath: breathScreen
  };

  function setScreen(name) {
    screen = SCREENS[name] ? name : 'root';
    layout();
    if (SCREENS[screen]) SCREENS[screen]();
    box.setAttribute('aria-label', 'main menu \u2014 ' + screen);
    /* The tier picker opens on the saved tier, or Medium for a fresh file.
       Focus is the selection here: a stray Enter must not start on Bot. */
    focusAt(screen === 'difficulty' && NEU.diff && NEU.diff.index ? NEU.diff.index() : 0);
  }

  function open(name) {
    if (!box) build();
    if (NEU.engine && NEU.engine.clearKeys) NEU.engine.clearKeys();
    if (!active) { returnTo = document.activeElement; active = true; }
    box.hidden = false;
    box.classList.toggle('is-calm', reduced());
    box.classList.toggle('is-console', paused);
    box.classList.toggle('is-overlay', paused && !!(host && host.overlay));
    box._win.classList.toggle('console-panel', paused);
    setScreen(name || 'root');
    dbgLog('menu', 'open screen=' + screen + ' paused=' + paused);
    /* overlay hosts (boss Esc) float over the untouched scene: never fit it */
    if (paused && !(host && host.overlay)) fitView(host && host.view || defaultView());
  }

  /* silent: the caller is leaving (Exit), so the host is not resumed */
  function close(silent?) {
    if (!active) return;
    active = false;
    var wasPaused = paused;
    paused = false;
    var h = host;
    host = null;
    box.classList.remove('is-console', 'is-under', 'is-overlay');
    box._win.classList.remove('console-panel');
    fitViews = null;
    if (!(NEU.settings && NEU.settings.open_)) unfitView();
    previewStop();
    seqStop();
    fxStop();
    clearTimeout(rattleTimer);
    if (chainRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(chainRaf); chainRaf = 0; }
    box.classList.remove('is-intro');
    box.hidden = true;
    dbgLog('menu', 'close screen=' + screen + ' paused=' + wasPaused + ' silent=' + !!silent);
    var back = returnTo;
    returnTo = null;
    if (back && back !== document.body && document.contains(back) && back.focus) back.focus();
    /* a paused fight or song takes its screen straight back, and a dodge chamber must not freeze under a box */
    if (!silent && wasPaused && !h && !(NEU.gfx && NEU.gfx.walk && NEU.gfx.walk.live) && NEU.quest && NEU.quest.nextText && NEU.talk) { var nt = NEU.quest.nextText(); if (nt) NEU.talk([nt], 'narr'); }
    if (h && !silent && h.resume) h.resume();
  }

  /* ── scene fit ──────────────────────────────────────────────────
     Scale the real presented surface(s) once, uniformly, into the strip
     right of the panel and centred in it; the panels are untransformed
     siblings. Views must not be nested in each other. Simulation never
     sees this: it is one CSS transform per element, undone on close. */
  function defaultView() {
    var e = document.getElementById('eng');
    return e && !e.hidden && e.offsetWidth ? e : null;
  }
  function panelRight() {
    var r = 0;
    [].forEach.call(document.querySelectorAll('.console-panel'), function (n: any) {
      if (n.offsetParent !== null && !n.closest('#confirmExit, .sett')) r = Math.max(r, n.getBoundingClientRect().right);
    });
    return r;
  }
  function unfitView() {
    fitted.forEach(function (f) {
      f.e.style.transform = f.t; f.e.style.transformOrigin = f.o; f.e.style.pointerEvents = f.p;
    });
    fitted = [];
  }
  function fitView(views) {
    unfitView();
    fitViews = views;
    var els = [].concat(views || []).filter(function (e: any) { return e && e.getBoundingClientRect; });
    if (!els.length) return;
    var l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    els.forEach(function (e: any) {
      var q = e.getBoundingClientRect();
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    });
    var pad = 20, ax = panelRight() + pad, ay = pad, aw = innerWidth - pad - ax, ah = innerHeight - 2 * pad;
    var w = r - l, h = b - t;
    if (w <= 0 || h <= 0 || aw <= 0 || ah <= 0) return;
    var k = Math.min(aw / w, ah / h);
    var dx = ax + (aw - w * k) / 2 - l, dy = ay + (ah - h * k) / 2 - t;
    els.forEach(function (e: any) {
      fitted.push({ e: e, t: e.style.transform, o: e.style.transformOrigin, p: e.style.pointerEvents });
      e.style.transformOrigin = '0 0';
      /* rects are device px; a page zoom (larger text) scales the element's own units */
      var z = e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1;
      e.style.transform = 'translate(' + dx / z + 'px,' + dy / z + 'px) scale(' + k + ') ' + e.style.transform;
      e.style.pointerEvents = 'none';
    });
      }
  /* Settings sits above the pause (or opens alone from the gear): the
     pause hides while it is up, and CONFIG gets focus and a fresh
     summary when it closes. */
  addEventListener('neu:settings', function (e: any) {
    var on = !!(e.detail && e.detail.open);
    if (active && box) {
      box.classList.toggle('is-under', on);
      if (!on && paused && screen === 'root') {
        var s = box.querySelector('.menu__sum');
        if (s) sumFill(s);
        var c = list.filter(function (n: any) { return n.textContent === 'CONFIG'; })[0];
        if (c) { index = list.indexOf(c); c.focus(); }
      }
    }
    /* the editor lies over the scene and leaves the fit alone while open; text size may have changed in it
       (panel width and zoom), so a pause underneath refits the scene on close */
    if (!on) { if (!active) unfitView(); else if (fitted.length) fitView(fitViews); }
  });
  addEventListener('resize', function () { if (fitted.length) fitView(fitViews); });

  function toggle() { active ? close() : open('root'); }

  /* ── keyboard ───────────────────────────────────────────────────
     Capture, so a scene underneath never sees the key. Arrows step by
     index so jsdom and every browser agree on the order; Tab is
     swallowed — it belongs to the objectives toggle alone. */
  addEventListener('keydown', function (e) {
    if (!active || !box) return;
    /* Settings opened from Config sits above this overlay, and so does
       Exit's "leave the game?" (z 95): both own the keys while up. */
    if (NEU.settings && NEU.settings.open_) return;
    if (document.getElementById('confirmExit')) return;
    /* A pasted save is text: arrows move the caret, Enter is a newline
       and Space is a space. Escape still belongs to the dialog; Tab
       does nothing anywhere. */
    var t: any = e.target;
    var typing = !!t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT');
    if (e.key === 'Tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.key === 'Escape' || (!typing && (e.key === 'x' || e.key === 'X'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      /* While typing in the export/import area, the first Escape only
         steps focus to the buttons after it: arrows are caret keys in
         a textarea and Tab is dead, so without this the Load/Download
         button could not be reached at all, and Escape threw the
         whole screen away. A second Escape (now on a button) backs out. */
      if (typing && e.key === 'Escape' && (screen === 'export' || screen === 'import')) {
        var fl = focusables(), ti = fl.indexOf(e.target);
        if (ti >= 0 && fl.length > 1) {
          list = fl; index = (ti + 1) % fl.length; fl[index].focus();
          return;
        }
      }
      if (screen === 'root') close();
      else if (screen === 'breath') {
        setScreen('difficulty');
        focusAt(NEU.diff.list().indexOf('finalbreath'));
      }
      else if (screen === 'confirm') {
        var back = pending && pending.onNo; pending = null;
        if (back) back(); else setScreen('save');
      } else if (screen === 'export' || screen === 'import') setScreen('save');
      else setScreen('root');
      return;
    }
    if (typing) return;
    /* the word can be typed whatever the cursor is on (the pointer moves it) */
    if (screen === 'breath' && /^[a-y]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { box._body.querySelector('.breath-input').focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault(); e.stopImmediatePropagation(); focusAt(index + 1); return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault(); e.stopImmediatePropagation(); focusAt(index - 1); return;
    }
    /* no auto-repeat: a held Z from the deck must not also press Play */
    if ((e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') && !e.repeat) {
      if (document.activeElement && list.indexOf(document.activeElement) >= 0) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (NEU.sfx && NEU.sfx.ui) NEU.sfx.ui('press');
        (document.activeElement as any).click();
      }
    }
  }, true);

  /* Escape opens the pause in a room and the settings on the landing, where
     there is nothing to pause (a save alone does not make it a room), but only
     when no other modal owns the key. Their own Escape handlers close them. */
  addEventListener('keydown', function (e) {
    if (active || e.key !== 'Escape' || e.repeat) return;
    if (NEU.activeMinigame || NEU.tboxOpen && NEU.tboxOpen()) return;
    if (NEU.settings && NEU.settings.open_) return;
    if (document.getElementById('confirmExit')) return;
    var on = document.body.classList;
    if (NEU.engine && NEU.engine.running || on.contains('is-playing') && NEU.save && NEU.save.data && NEU.save.data.room) {
      e.preventDefault();
      NEU.menu.pause();
    } else if (!e.defaultPrevented && !on.contains('is-playing') && !on.contains('is-booting') && !document.documentElement.classList.contains('ui-hidden') && NEU.settings) {
      e.preventDefault();
      e.stopImmediatePropagation();   /* or the panel closes on the key that opened it */
      NEU.settings.open();
    }
  });

  /* Built on first open (open() guards it), so the portfolio carries no menu node. */

  NEU.menu = {
    open: open, close: close, toggle: toggle,
    /* A fresh page opens the title menu; Escape in a room pauses into the
       same root screen with Resume/Exit and the MENU heading. Neither path
       claims the keyboard or sets activeMinigame (R26). */
    title: function () {
      if (NEU.save) NEU.save.flag('opt_seenTitle', 1);
      paused = false; open('root');
      /* the soul drops onto the logo each time the title opens */
      box.classList.remove('is-intro'); void box.offsetWidth; box.classList.add('is-intro');
    },
    /* host (optional): { resume, exit, name?, view?, nextSong? } from a scene
       that owns its own pause. CONTINUE/Escape close and call host.resume();
       EXIT confirms, then calls host.exit() instead of leaving the room.
       view = element(s) to fit beside the panel.
       overlay = true: big soul-navigated panel anchored centre-left; the
       scene is left exactly where it is (no fit, no shift). */
    pause: function (h?) {
      if (active && paused) return;
      dbgLog('pause', 'open host=' + (h && h.name || '-'));
      paused = true; host = h && (h.resume || h.exit) ? h : null; open('root');
    },
    /* The settings slider shows the same one-line description as the
       tier picker: one copy of the copy, read lazily after both load. */
    /* a scene's own left panel (the Merchant C strip) fits and frees its view the same way */
    fit: function (v) { fitViews = v; fitView(v); },
    unfit: function () { fitViews = null; unfitView(); },
    effect: function (id) { return FX[id] || FALLBACK_FX; },
    get active() { return active; },
    get screen() { return screen; }
  };
})();
