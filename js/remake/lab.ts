/* lab.ts — loads ONE playable remake over the shipped game: /?remake=<id>.
   Dev server only: scripts/dev.mjs injects it, index.html and the build never name it.
   A remake file hangs { title, start(), proof?(), state?() } on NEU.remakes[id]. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  NEU.remakes = NEU.remakes || {};
  var id = new URLSearchParams(location.search).get('remake');
  if (!id || !/^[a-z]+$/.test(id)) return;
  var bar = document.createElement('div');
  bar.id = 'remakeBar';
  bar.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99998;font:16px "Pixelify Sans",monospace;color:#8A8598;background:#08080B;border:1px solid #2a2a35;padding:4px 8px;transition:opacity .4s';
  bar.innerHTML = 'remake <b style="color:#EDE7DE;font-weight:400"></b> &middot; <a style="color:#B892FF" href="">restart</a> &middot; <a style="color:#B892FF" href="/remakes">all remakes</a>';
  (bar.querySelector('b') as any).textContent = id;
  (bar.querySelector('a') as any).href = location.pathname + location.search;
  function fail(m) { (bar.querySelector('b') as any).textContent = id + ' BROKE: ' + m; bar.style.borderColor = '#B01018'; bar.style.opacity = '1'; NEU.remakeError = String(m); }
  window.addEventListener('error', function (e) { fail(e.message); });
  function begin() {
    document.body.appendChild(bar);
    /* it covers a corner of the scene: fade after 5 s, come back under the mouse or when something broke */
    var dim = function () { bar.style.opacity = NEU.remakeError ? '1' : '.12'; };
    setTimeout(dim, 5000);
    bar.onmouseenter = function () { bar.style.opacity = '1'; };
    bar.onmouseleave = dim;
    var before = places(), s = document.createElement('script');
    s.src = '/js/remake/' + id + '.js';
    s.onerror = function () { fail('js/remake/' + id + '.ts did not load'); };
    s.onload = function () {
      var r = NEU.remakes[id];
      if (!r || !r.start) { fail('no NEU.remakes.' + id); return; }
      (bar.querySelector('b') as any).textContent = r.title || id;
      try { r.start(); NEU.remakeOn = id; own(before); if (NEU.studio) NEU.studio.reapply(); } catch (e) { fail(e && e.message); throw e; }
    };
    document.head.appendChild(s);
  }
  /* A remake may reuse a shipped room's id or carve the shipped level in place. NEU.remakeRooms names those, so the
     studio saves an edit to one as '<remake>:<room>' and never puts it on the shipped room. */
  function places() {
    var out: any = {};
    (NEU.engine.rooms || []).forEach(function (k) { var d = NEU.engine.def(k); if (d) out['engine/' + d.id] = [d, d.tiles]; });
    Object.keys(NEU.plat.levels).forEach(function (k) { var d = NEU.plat.levels[k]; out['plat/' + k] = [d, d.grid.join('\n')]; });
    return out;
  }
  function own(before) {
    var now = places(), k, d;
    NEU.remakeRooms = {};
    for (k in now) if (!before[k] || before[k][0] !== now[k][0] || before[k][1] !== now[k][1]) {
      NEU.remakeRooms[k] = 1; d = now[k][0];
      if (k.indexOf('plat/') === 0 && d.rows) d.rows = d.grid.slice();   /* carved in the grid only: a rebuild reads the rows */
    }
  }
  /* Pixi arrives as an async bundle: a scene opened before it is a black canvas */
  function ready() { if (NEU.gfx && NEU.engine && document.body) begin(); else setTimeout(ready, 50); }
  if (NEU.onReady) NEU.onReady(ready); else ready();
})();
