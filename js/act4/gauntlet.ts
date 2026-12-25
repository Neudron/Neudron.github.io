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

  /* 0 outline … 6 lit edge, 7 shut, 8 open */
  var IRONWORK = ['#0B0A12', '#1E1B2A', '#322F42', '#4C4A5E', '#6E6E84', '#9A9CAC', '#C8CCD6', '#E0402E', '#4A3A5E'], STEELWORK = ['#05060B', '#10111C', '#1B2028', '#2A323E', '#414D5E', '#5F7188', '#8C9FB4', '#E0402E', '#3BD0E2'];
  if (KK) KK.kind('gdoor', {
    interactive: function () { return false; },
    /* the frame always stands: raised, its spikes hang in the arch; shut, they are in the floor */
    draw: function (g, e, d) {
      var S = d.S, x = Math.round(d.sx) - 8 * S, y = Math.round(d.sy) - 16 * S, k = 1 - (e.open === undefined ? 0 : e.open);
      function R(a, b, w, h, c) { if (w > 0 && h > 0) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); } }
      var iron = e.look === 'iron', C = iron ? IRONWORK : STEELWORK, first = !e.part, last = e.part === (e.parts || 1) - 1, i, h = e.dir === 'h', drop = Math.round(k * k * (h ? 27 : 6));
      function bolt(a, b) { R(a, b, 2, 2, C[1]); R(a, b, 1, 1, C[6]); }
      if (h) {
        /* a gate across a way north: jambs, a lintel with the winch chain, and the grille that falls out of it */
        R(0, -16, 16, 32, '#000000' + Math.round(40 + 90 * k).toString(16).padStart(2, '0'));
        R(0, 14, 16, 2, C[1]); R(0, 14, 16, 1, C[3]); for (i = 1; i < 16; i += 5) R(i + 1, 14, 2, 2, '#05060B');   /* the sockets in the sill */
        var top = -11, bot = top + drop + 1;
        for (i = 1; i < 16; i += 5) { R(i, top, 4, bot - top + 3, C[0]); R(i, top, 3, bot - top + 1, C[3]); R(i, top, 1, bot - top + 1, C[5]); R(i + 2, top, 1, bot - top + 1, C[2]); R(i, bot + 1, 3, 1, C[4]); R(i + 1, bot + 2, 1, 2, C[6]); }
        for (i = bot - 5; i > top; i -= 7) { R(0, i, 16, 3, C[0]); R(0, i, 16, 2, C[3]); R(0, i, 16, 1, C[5]); for (var q = 1; q < 16; q += 5) bolt(q + 1, i); }
        R(0, -17, 16, 7, C[0]); R(0, -17, 16, 5, C[3]); R(0, -17, 16, 1, C[5]); R(0, -13, 16, 1, C[2]); for (i = 3; i < 16; i += 6) bolt(i, -15);
        if (first) { R(0, -17, 4, 33, C[0]); R(0, -17, 3, 32, C[4]); R(0, -17, 1, 32, C[6]); R(2, -17, 1, 32, C[2]); for (i = -12; i < 14; i += 7) R(0, i, 3, 1, C[1]); }
        if (last) { R(12, -17, 4, 33, C[0]); R(13, -17, 3, 32, C[3]); R(13, -17, 1, 32, C[5]); R(15, -17, 1, 32, C[1]); for (i = -12; i < 14; i += 7) R(13, i, 3, 1, C[1]); }
        if (e.part === (e.parts >> 1)) { R(-6, -21, 12, 9, C[0]); R(-5, -20, 10, 7, C[4]); R(-5, -20, 10, 1, C[6]); R(-3, -18, 6, 3, C[0]); R(-2, -17, 4, 1, k > 0.5 ? C[7] : C[8]); }
      } else {
        /* across a way east: seen edge on, a row of posts that rise out of the threshold */
        R(3, 0, 10, 16, C[1]); R(3, 0, 1, 16, C[3]); R(12, 0, 1, 16, '#05060B'); for (i = 0; i < 16; i += 8) R(4, i, 8, 1, C[0]);
        for (i = 3; i < 16; i += 8) {
          R(5, i - 1, 6, 4, '#05060B');
          if (drop < 2) { R(6, i, 4, 1, C[4]); R(7, i - 1, 2, 1, C[6]); continue; }   /* down: the tips still show */
          var u = i - drop;   /* a spearhead on its shaft, black round it so each one stands apart */
          R(3, u - 2, 10, drop + 5, '#05060B'); R(5, u - 5, 6, 3, '#05060B'); R(6, u - 7, 4, 2, '#05060B');
          R(6, u + 2, 4, drop, C[2]); R(6, u + 2, 1, drop, C[4]); R(4, u - 1, 8, 3, C[3]); R(4, u - 1, 3, 3, C[5]); R(4, u - 1, 1, 2, C[6]); R(10, u, 2, 2, C[1]);
          R(6, u - 4, 4, 3, C[4]); R(6, u - 4, 1, 3, C[6]); R(7, u - 6, 2, 2, C[6]); if (drop > 4) R(7, u - 4, 1, 2, C[7]);
        }
        if (first) post(-19); if (last) post(4);
      }
      /* the stone the gate runs in: a squat pier with a lamp that says whether you may pass */
      function post(b) { R(1, b, 14, 13, C[0]); R(2, b, 12, 12, C[3]); R(2, b, 12, 4, C[4]); R(2, b, 12, 1, C[6]); R(2, b + 4, 1, 8, C[5]); R(12, b + 4, 2, 8, C[2]); R(6, b + 6, 4, 4, '#05060B'); R(7, b + 7, 2, 2, k > 0.5 ? C[7] : C[8]); }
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
    /* one of the pair that strings the wire: a little rotor drone, its coil toward you */
    drone: { n: 2, beat: 2, turn: false, draw: function (R, a, st, f, tone) {
      var hot = st === 'fire', x = f ? 11 : 7;
      R(-x - 4, -9, x * 2 + 8, 1, '#8C9FB4'); R(-12, -8, 3, 4, '#414D5E'); R(9, -8, 3, 4, '#414D5E'); R(-10, -5, 20, 2, '#2A323E'); R(-10, -5, 20, 1, '#5F7188');
      disc(R, 8, '#05060B', 0, 1); disc(R, 7, '#2A323E', 0, 1); R(-5, -5, 10, 1, '#8C9FB4'); disc(R, 5, '#10111C', 0, 2); disc(R, st === 'idle' ? 2 : 3, tone, 0, 2); disc(R, hot ? 2 : 1, '#EDE7DE', 0, 2);
      R(-7, 8, 2, 4, '#414D5E'); R(5, 8, 2, 4, '#414D5E'); if (st !== 'idle') { R(-10, 2, 2, 2, tone); R(8, 2, 2, 2, tone); }
    } },
    /* a projector: comes up through the floor, lights, fires, goes down again */
    node: { n: 4, beat: 4, size: 48, turn: false, draw: function (R, a, st, f, tone) {
      var up = st === 'rise' ? [3, 9, 16, 22][f] : st === 'sink' ? [18, 12, 6, 2][f] : 24, hot = st === 'fire', y = 10 - up;
      disc(R, 10, '#05060B', 0, 10); disc(R, 9, '#1B2028', 0, 10); R(-6, 3, 12, 1, '#5F7188'); disc(R, 6, '#05060B', 0, 10);
      R(-6, y, 12, up + 2, '#05060B'); R(-5, y, 10, up + 1, '#2A323E'); R(-5, y, 2, up + 1, '#5F7188'); R(3, y, 2, up + 1, '#1B2028');
      for (var i = y + 9; i < 10; i += 4) R(-5, i, 10, 1, '#10111C');
      if (up > 8) { R(-7, y - 2, 14, 9, '#05060B'); R(-6, y - 1, 12, 7, '#414D5E'); R(-6, y - 1, 12, 1, '#8C9FB4'); disc(R, 3, '#05060B', 0, y + 2); disc(R, 2, st === 'rise' || st === 'sink' ? '#5B46A8' : tone, 0, y + 2); if (hot || f & 1) R(-1, y + 1, 2, 2, '#EDE7DE'); }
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
