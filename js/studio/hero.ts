/* hero.ts — the hero tab: pick one of the ten drawn heroes (heroes.json) and recolour it. The game redraws at once through NEU.engineLook.hero. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU, S: any = NEU.studio, L: any = NEU.engineLook;
  var SHIPPED = 'grave-wrap', list: any[] = [], pick = SHIPPED, pal: any = {}, timer: any = 0, frame = 0, views: any[] = [], hot = '';
  var original = clone(L.hero);

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function byId(id) { return list.filter(function (h) { return h.id === id; })[0]; }
  function source(id) { var h = byId(id); return h && !h.shipped ? h : original; }
  /* a fresh copy each time: the renderer keeps baked sprites on the row arrays */
  function dressed(id) { var h = source(id), v = clone({ PAL: h.PAL, BODY: h.BODY, BLINK: h.BLINK, LEGS: h.LEGS, SIT: h.SIT, CROUCH: h.CROUCH }), p = pal[id] || {}; for (var k in p) v.PAL[k] = p[k]; return v; }
  function wear() { L.hero = dressed(pick); if (NEU.gfx && NEU.gfx.repaint) NEU.gfx.repaint(); }

  S.section('hero', {
    get: function (key) { var p = key.split('/'); return p[0] === 'look' ? pick : (pal[p[1]] || {})[p[2]] || source(p[1]).PAL[p[2]]; },
    apply: function (map) {
      Object.keys(map).forEach(function (key) {
        var p = key.split('/'), v = map[key];
        if (p[0] === 'look') { pick = v || SHIPPED; return; }
        var own = pal[p[1]] || (pal[p[1]] = {});
        if (v === source(p[1]).PAL[p[2]]) delete own[p[2]]; else own[p[2]] = v;
      });
      wear();
    },
    name: function (key) { var p = key.split('/'); return p[0] === 'look' ? 'the hero' : 'hero colour ' + p[2] + ' of ' + (byId(p[1]) || { name: p[1] }).name; }
  });

  /* the poses, as rows of pixels */
  var DIR = { front: 'down', side: 'left', back: 'up' };
  function rows(h, pose) {
    if (pose === 'sit') return h.SIT;
    if (pose === 'crouch') return h.CROUCH;
    return h.BODY[DIR[pose]].concat(h.LEGS[pose === 'side' ? 'side' : 'front'][[0, 1, 0, 2][frame % 4]]);
  }
  function paint(cv, id, poses, s) {
    var h = dressed(id), c = cv.getContext('2d'), max = 26;
    c.clearRect(0, 0, cv.width, cv.height);
    poses.forEach(function (pose, i) {
      var r = rows(h, pose);
      r.forEach(function (line, y) { for (var x = 0; x < line.length; x++) if (line[x] !== '.') {
        c.globalAlpha = hot && line[x] !== hot ? 0.2 : 1; c.fillStyle = h.PAL[line[x]]; c.fillRect((i * 17 + 1 + x) * s, (max - r.length + 1 + y) * s, s, s);
      } });
    });
    c.globalAlpha = 1;
  }
  function view(id, poses, s, style?) {
    var cv = S.h('canvas', { width: poses.length * 17 * s, height: 28 * s, style: 'image-rendering:pixelated;background:#221B30;flex:none;' + (style || '') });
    views.push(function () { paint(cv, id, poses, s); });
    paint(cv, id, poses, s);
    return cv;
  }

  S.provide('heroes', function () {
    return list.map(function (v) {
      return { id: 'hero:' + v.id, label: 'wear ' + v.name, words: 'hero character skin ' + v.note, on: function () { return pick === v.id; },
        run: function () { S.commit('hero', [{ key: 'look', from: pick, to: v.id }]); } };
    });
  });

  S.tab({ id: 'hero', label: 'hero', sections: ['hero'],
    enter: function () { timer = setInterval(function () { frame++; views.forEach(function (f) { f(); }); }, 180); },
    leave: function () { clearInterval(timer); hot = ''; },
    draw: function (el) {
      var h = S.h, now = source(pick), used: any = {};
      views = [];
      el.appendChild(S.title((byId(pick) || { name: 'Grave Wrap' }).name));
      el.appendChild(view(pick, ['front', 'side', 'back', 'sit', 'crouch'], 4));
      ['front', 'side', 'back'].forEach(function (p) { rows(now, p).forEach(function (line) { for (var i = 0; i < line.length; i++) used[line[i]] = (used[line[i]] || 0) + 1; }); });
      el.appendChild(S.note('Colours, most used first. Point at one to see where it sits.'));
      el.appendChild(h('div', { 'class': 'st-list' }, Object.keys(now.PAL).filter(function (k) { return used[k]; }).sort(function (a, b) { return used[b] - used[a]; }).map(function (k, i) {
        var key = 'pal/' + pick + '/' + k, inp = h('input', { type: 'color', value: ((pal[pick] || {})[k] || now.PAL[k]).toLowerCase(), 'aria-label': 'hero colour ' + (i + 1),
          onpointerenter: function () { hot = k; }, onpointerleave: function () { hot = ''; },
          oninput: function () { S.commit('hero', [{ key: key, from: (pal[pick] || {})[k] || now.PAL[k], to: inp.value }]); } });
        return inp;
      })));
      var mine = pal[pick] || {};
      if (Object.keys(mine).length) el.appendChild(S.button('original colours', function () {
        S.commit('hero', Object.keys(mine).map(function (k) { return { key: 'pal/' + pick + '/' + k, from: mine[k], to: now.PAL[k] }; })); S.refresh();
      }));
      el.appendChild(S.title('ten heroes'));
      list.forEach(function (v) {
        el.appendChild(h('div', { 'class': 'st-item' }, [view(v.id, ['front', 'side', 'back'], 2), h('span', { style: 'flex:1', text: v.name + ': ' + v.note }),
          S.button(v.id === pick ? 'wearing' : 'wear', function () { S.commit('hero', [{ key: 'look', from: pick, to: v.id }]); S.refresh(); }, v.id === pick)]));
      });
      el.appendChild(S.note('The ending, the quiz podium and the rhythm duel have their own larger drawings of the hero, still Grave Wrap. They follow when you hand your config over.'));
    } });

  fetch('/js/studio/heroes.json').then(function (r) { return r.json(); }).then(function (l) { list = l; wear(); if (S.open && S.tabName === 'hero') S.refresh(); },
    function (e) { console.error('studio: heroes.json did not load', e); });
})();
