/* gauntlet.js — dodge rooms: bullet hell you walk through. A room file calls NEU.gauntlet.room(id, def, spec):
     def   an engine room (one tile map, entities, spawns)
     spec  { chambers: [Chamber] }, see js/exo/walk.ts: rect, goal 'cross' or 'hold', out, back, foes, *run(c)
           { doors: [{ x, y, n, dir: 'v' | 'h', ch, way: 'in' | 'out', look }] }, n tiles each
   NEU.gfx.walk (js/exo/walk-host.ts) runs and paints it. NEU.gauntlet.art[look] draws a machine:
     { n: frames, beat, size, turn, draw(R, angle, state, frame, tone) }, R(x, y, w, h, colour) round its centre. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, KK = NEU.engineKinds;
  if (!E || !E.register) return;
  var specs: any = {};

  function flag(room, ch) { return 'g_' + room + '_' + ch; }
  function host() { return NEU.gfx && NEU.gfx.walk; }
  function chain(a, b) { return a ? function (c) { a(c); b(c); } : b; }

  /* a room that already exists gets chambers too: its own hooks keep running */
  function hang(id, def, spec) {
    var ents = def.entities = (def.entities || []).slice(), tick = def.tick, seen: any = null;
    spec.room = id; specs[id] = spec;
    (spec.doors || []).forEach(function (d) {
      for (var i = 0; i < (d.n || 1); i++) ents.push({ t: 'gdoor', x: d.x + (d.dir === 'h' ? i : 0), y: d.y + (d.dir === 'h' ? 0 : i), dir: d.dir || 'v', part: i, parts: d.n || 1, ch: d.ch, way: d.way || 'out', look: d.look || spec.look || 'steel', solid: true });
    });
    def.onEnter = chain(def.onEnter, function () { seen = null; });
    def.onExit = chain(def.onExit, function () { seen = null; if (host()) host().leave(); });
    def.tick = function (dt, c) {
      var h = host();
      if (tick) tick(dt, c);
      if (!h) return;
      if (seen !== h || h.spec !== spec) { seen = h; h.enter(spec, c); }   /* the renderer loads after the page */
      h.tick(dt);
    };
    var over = def.over, glow = def.glow;
    def.over = function (node, o) { var h = host(); if (over) over(node, o); if (h && h.spec === spec) h.over(node, o); };
    def.glow = function (out) { var h = host(); if (glow) glow(out); if (h && h.spec === spec) h.glow(out); };
  }
  function room(id, def, spec) { hang(id, def, spec); E.register(id, def); }

  if (KK) KK.kind('gdoor', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var S = d.S, x = Math.round(d.sx) - 8 * S, y = Math.round(d.sy) - 16 * S, k = 1 - (e.open === undefined ? 0 : e.open), n = Math.round(16 * k), red = e.look === 'iron', hot = red ? '#8E1F22' : '#5B46A8';
      function R(a, b, w, h, c) { if (w > 0 && h > 0) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); } }
      R(0, 0, 16, 16, '#05060B');
      if (e.dir === 'h') { R(0, 16 - n, 16, n, red ? '#1A1016' : '#1B2028'); R(0, 16 - n, 16, 1, red ? '#5A2A30' : '#5F7188'); for (var i = 2; i < 16; i += 5) R(i, 16 - n + 2, 2, n - 3, red ? '#2C161C' : '#2A323E'); R(7, 16 - n + 6, 2, Math.min(3, n - 7), hot); }
      else { R(3, 0, 10, n, red ? '#1A1016' : '#1B2028'); R(3, 0, 1, n, red ? '#5A2A30' : '#5F7188'); R(12, 0, 1, n, '#10111C'); for (var j = 3; j < n; j += 5) R(5, j, 6, 1, red ? '#2C161C' : '#2A323E'); R(7, Math.min(6, n - 4), 2, Math.min(4, n), hot); }
    }
  });

  /* the plain machines; a wing brings its own coats (art[look]) */
  function line(R, a, r0, r1, w, col) { for (var r = r0; r <= r1; r++) R(Math.cos(a) * r - (w >> 1), Math.sin(a) * r - (w >> 1), w, w, col); }
  function disc(R, r, col, dx?, dy?) { for (var y = -r; y <= r; y++) { var w = Math.floor(Math.sqrt(r * r - y * y)); R((dx || 0) - w, (dy || 0) + y, w * 2 + 1, 1, col); } }
  var art: any = {
    turret: { draw: function (R, a, st, f, tone) {
      disc(R, 9, '#05060B', 0, 2); disc(R, 8, '#1B2028', 0, 1); disc(R, 6, '#2A323E'); R(-5, -5, 7, 1, '#5F7188');
      line(R, a, 4, 12, 5, '#05060B'); line(R, a, 4, 11, 3, '#414D5E'); line(R, a, 10, 11, 3, st === 'aim' || st === 'fire' ? '#EDE7DE' : tone);
      disc(R, 2, st === 'idle' ? '#5B46A8' : tone); R(-1, -1, 1, 1, '#EDE7DE');
    } },
    hunter: { n: 2, draw: function (R, a, st, f, tone) {
      var w = f ? 2 : 0;
      R(-13, -4 + w, 7, 2, '#5F7188'); R(6, -4 + w, 7, 2, '#5F7188'); R(-12, -2, 5, 5, '#1B2028'); R(7, -2, 5, 5, '#1B2028');
      disc(R, 7, '#05060B'); disc(R, 6, '#2A323E'); R(-4, -5, 6, 1, '#8C9FB4'); disc(R, 3, '#05060B', Math.cos(a) * 3, Math.sin(a) * 3);
      disc(R, 1, st === 'aim' ? '#EDE7DE' : tone, Math.cos(a) * 4, Math.sin(a) * 4);
    } },
    lancer: { n: 2, beat: 4, draw: function (R, a, st, f, tone) {
      line(R, a, -11, 8, 9, '#05060B'); line(R, a, -10, 7, 7, '#2A323E'); line(R, a, -9, 5, 3, '#5F7188'); line(R, a, 8, 15, 3, '#C3D0DB'); line(R, a, 14, 17, 1, '#EDE7DE');
      if (st === 'charge') line(R, a, -16 - f * 2, -11, 3, tone); R(-1, -1, 3, 3, st === 'stun' ? '#414D5E' : tone);
    } },
    sower: { n: 2, draw: function (R, a, st, f, tone) {
      disc(R, 9, '#05060B'); disc(R, 8, '#191A2A'); R(-6, -6, 9, 1, '#5F7188'); for (var i = 0; i < 6; i++) { var b = i / 6 * 6.283 + f * 0.5; R(Math.cos(b) * 6 - 1, Math.sin(b) * 6 - 1, 2, 2, i % 2 ? tone : '#414D5E'); } disc(R, 2, '#EDE7DE');
    } }
  };
  /** a baked room, brighter by `a`: added to itself, so floors rise and the black stays black */
  function lift(c, a) {
    var g = c.getContext('2d'); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(c, 0, 0); g.restore();
    return c;
  }
  NEU.gauntlet = { room: room, lift: lift, hang: hang, specs: specs, art: art, flag: flag, line: line, disc: disc,
    /** forget (or finish) every chamber of a room: the console's `rooms` */
    set: function (id, on) { (specs[id] ? specs[id].chambers : []).forEach(function (c) { NEU.save.flag(flag(id, c.id), on ? 1 : 0); }); } };
})();
