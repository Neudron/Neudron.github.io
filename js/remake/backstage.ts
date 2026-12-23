/* backstage.ts — "nine curtains, five seconds".
   Behind every curtain of the prize hall Tenna runs a five-second game with a
   one-word order. Arrows and Z. Four antennas are your lives.

   REPLACES: js/act4/rooms-g.ts PRIZES one-line gags as the content of the nine
   stages (lines 48-70 stay only as the after-line), and the prizenpc `lines`
   read for prize0..prize8. Plaques, ropes, rank gating, the room Z pen
   (rankCheat) and the staircase to h1_storm are untouched.
   ENGINE CHANGES IF ACCEPTED: NEU.engineKinds.all.prizenpc.fire is wrapped so
   an open exhibit launches NEU.backstage.open({ only: n }) (in the real port:
   give each prize npc a `run` in rooms-g.ts).

   The sim is pure (no drawing, seeded), so proof() and the live show run the
   same code. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU = (window as any).NEU || {};
  NEU.remakes = NEU.remakes || {};

  var W = 480, H = 270, SX = 112, SY = 34, SW = 360, SH = 196;
  var KEYS = ['l', 'r', 'u', 'd', 'z'];

  var MAG = ['#250C26', '#451840', '#6A2650', '#903A62', '#B25676', '#D28496', '#ECB6BA'];
  var TEA = ['#0B1E2C', '#153846', '#22565E', '#357672', '#52968A', '#80B6A0', '#B8D6BC'];
  var VIO = ['#181034', '#2C1E54', '#463274', '#644E98', '#866EB4', '#AC98CC', '#D4C8E4'];
  var COB = ['#0C1130', '#161F4A', '#243468', '#38508C', '#5474AE', '#84A2C8', '#BCD0E0'];
  var GLD = ['#2A1618', '#56301E', '#865828', '#B08238', '#C89C50', '#E4CC98', '#F8F0D0'];
  var STE = ['#14121E', '#242234', '#3A3A50', '#56586E', '#7A7E92', '#A4A8B6', '#D0D2D8'];
  var WOD = ['#1E1018', '#382024', '#58342E', '#7A4C3C', '#9C6A4E', '#BC8E6A', '#DCBC98'];
  var CRM = ['#3A2A3C', '#604C60', '#8A7680', '#B0A09C', '#CEC0B4', '#E4DACA', '#F8F2E4'];
  var PLM = ['#170E20', '#281A36', '#3E2A50', '#584070', '#765A8A', '#9A80A4', '#C2B0C6'];
  var RED = ['#22060C', '#4A0A16', '#741224', '#A01C30', '#C83A44', '#E4706A', '#F6B4A4'];
  var BONE = '#EDE7DE', INK = '#08080B', LILAC = '#B892FF';

  /* ══ the nine games (sim) ═══════════════════════════════════════ */
  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function irnd(r, n) { return Math.floor(r() * n); }
  function shuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = irnd(r, i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function none() { return { h: {} as any, p: {} as any }; }
  function lose(g, why) { g.why = why; return 'lose'; }
  function ev(g, name, x?, y?) { g.ev.push({ n: name, x: x, y: y }); }
  var DIRS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };

  /* 1 · Z — SIGN! trace your own name before the ink runs out */
  var SIGN = {
    T: 330,
    word: function () { return 'SIGN!'; },
    init: function (g, r) {
      var n = 6 + Math.min(g.v, 3), x = 0, y = 1, pts = [[0, 1]], dirs = [] as string[], used = {} as any, i, k, tries = 0;
      while (dirs.length < n && tries++ < 400) {
        var last = dirs[dirs.length - 1];
        /* a signature wanders: mostly turn, so it never reads as "press right six times" */
        if (last === 'r' || last === 'l') k = ['u', 'd', 'u', 'd', last][irnd(r, 5)];
        else k = ['r', 'r', 'r', 'l', y === 1 && last ? last : 'r'][irnd(r, 5)];
        var nx = x + DIRS[k][0], ny = y + DIRS[k][1], e = Math.min(x, nx) + ',' + Math.min(y, ny) + ',' + (x === nx ? 'v' : 'h');
        if (nx < 0 || nx > 7 || ny < 0 || ny > 2 || used[e]) continue;
        used[e] = 1; x = nx; y = ny; pts.push([x, y]); dirs.push(k);
      }
      var maxx = 0; for (i = 0; i < pts.length; i++) maxx = Math.max(maxx, pts[i][0]);
      g.pts = pts; g.dirs = dirs; g.at = 0; g.blot = 0; g.blots = []; g.off = (7 - maxx) / 2;
    },
    left: function (g) { return 1 - g.t / SIGN.T - g.blot; },
    step: function (g, p) {
      var k, want = g.at < g.dirs.length ? g.dirs[g.at] : 'z';
      for (var i = 0; i < KEYS.length; i++) {
        k = KEYS[i]; if (!p.p[k]) continue;
        if (k === want) {
          if (k === 'z') { g.at++; ev(g, 'good'); return 'win'; }
          g.at++; ev(g, 'tick'); want = g.at < g.dirs.length ? g.dirs[g.at] : 'z';
        } else { g.blot += 0.2; g.blots.push(g.at); ev(g, 'bad'); }
      }
      return SIGN.left(g) <= 0 ? lose(g, 'ink') : null;
    },
    bot: function (g) { var o = none(); if (g.f % 13 === 12) o.p[g.at < g.dirs.length ? g.dirs[g.at] : 'z'] = 1; return o; }
  };

  /* 2 · C– — STAY! the chair must stay under the light; the signs lie */
  var LURES = [['cake', 'CAKE'], ['phone', 'CALL'], ['gift', 'FREE'], ['tenna', 'HELLO'], ['coin', 'MONEY']];
  var STAY = {
    T: 285,
    word: function () { return 'STAY!'; },
    init: function (g, r) {
      var at = 180, hops = [] as any[], t = 30, i;
      for (i = 0; i < 4; i++) {
        var to, n = 0;
        do { to = 56 + irnd(r, 249); } while ((Math.abs(to - at) < 70 || Math.abs(to - at) > 116) && n++ < 60);
        hops.push({ at: t, from: at, to: to, lure: irnd(r, LURES.length) });
        at = to; t += 64;
      }
      g.hops = hops; g.x = 180; g.lx = 180; g.out = 0; g.rad = Math.max(35, 41 - g.v * 3); g.lean = 0;
    },
    light: function (g, t) {
      var x = 180, i, h;
      for (i = 0; i < g.hops.length; i++) {
        h = g.hops[i];
        if (t < h.at + 14) break;   /* 14t of warning: the ring shows where it goes */
        x = h.from + (h.to - h.from) * Math.min(1, (t - h.at - 14) / 52);
      }
      return x;
    },
    step: function (g, p) {
      var v = (p.h.r ? 1 : 0) - (p.h.l ? 1 : 0);
      g.x = Math.max(20, Math.min(340, g.x + v * 3.3 * g.s)); g.lean = v;
      g.lx = STAY.light(g, g.t);
      if (Math.abs(g.x - g.lx) > g.rad) { g.out += g.s; if (Math.floor((g.out - g.s) / 8) !== Math.floor(g.out / 8)) ev(g, 'warn'); }
      else g.out = Math.max(0, g.out - g.s * 0.4);
      if (g.out > 34) return lose(g, 'dark');
      return g.t >= STAY.T ? 'win' : null;
    },
    bot: function (g) {
      var o = none(), aim = STAY.light(g, g.t - 6 * g.s);
      if (g.x < aim - 6) o.h.r = 1; else if (g.x > aim + 6) o.h.l = 1;
      return o;
    }
  };

  /* 3 · C — PRESS! / DON'T! one button; the lamp lies once */
  var BEAT = 50, SHOW = 40, LIE = 19;
  var PRESS = {
    T: 6 * BEAT,
    word: function (v) { return v % 2 ? "DON'T!" : 'PRESS!'; },
    init: function (g, r) {
      var major = g.v % 2 ? 0 : 1, beats = [major, major, major, major, 1 - major, 1 - major], i;
      shuffle(beats, r);
      g.beats = beats.map(function (go) { return { go: go, lie: 0, done: 0 }; });
      /* one lie, never on the first beat: it starts as "press" and turns into "don't" */
      var c = [] as number[]; for (i = 1; i < 6; i++) if (!g.beats[i].go) c.push(i);
      if (!c.length) { g.beats[1].go = 0; c = [1]; }
      g.beats[c[irnd(r, c.length)]].lie = 1;
      g.T = 6 * BEAT; g.push = 0;
    },
    face: function (g) {   /* what the lamp shows now: -1 dark, 1 press, 0 don't */
      var i = Math.floor(g.t / BEAT), u = g.t - i * BEAT, b = g.beats[i];
      if (!b || u < BEAT - SHOW) return -1;
      if (b.lie && u < BEAT - SHOW + LIE) return 1;
      return b.go;
    },
    step: function (g, p) {
      var i = Math.floor(g.t / BEAT), b = g.beats[i], prev = Math.floor((g.t - g.s) / BEAT);
      if (g.push > 0) g.push--;
      if (prev !== i && prev >= 0 && g.beats[prev] && g.beats[prev].go && !g.beats[prev].done) return lose(g, 'slow');
      if (!b) return 'win';
      if (g.t - i * BEAT >= BEAT - SHOW && g.t - g.s - i * BEAT < BEAT - SHOW) ev(g, 'tick');
      if (p.p.z) {
        g.push = 8;
        if (PRESS.face(g) < 0) return lose(g, 'dark');
        if (!b.go) return lose(g, b.lie ? 'lied' : 'cross');
        if (!b.done) { b.done = 1; ev(g, 'good'); }
      }
      return null;
    },
    bot: function (g) {
      var o = none(), i = Math.floor(g.t / BEAT), b = g.beats[i];
      if (b && b.go && !b.done && g.t - i * BEAT >= BEAT - SHOW + 22) o.p.z = 1;
      return o;
    }
  };

  /* 4 · B– — CATCH! the fish leave the dry tank */
  var CATCH = {
    T: 330,
    word: function () { return 'CATCH!'; },
    init: function (g, r) {
      var n = 4 + Math.min(g.v, 2), fish = [] as any[], t = 24, x = 180, i, gap;
      var boot = 1 + irnd(r, n - 1);
      for (i = 0; i <= n; i++) {
        var bad = i === boot, nx, tries = 0;
        gap = i === 2 ? 86 : 46 - Math.min(g.v, 2) * 4;
        do { nx = 40 + irnd(r, 281); } while ((Math.abs(nx - x) < 60 || Math.abs(nx - x) > (bad ? 260 : 105)) && tries++ < 60);
        t += i ? gap : 0;
        fish.push({ land: t + 66, x: nx, bad: bad ? 1 : 0, gold: 0, got: 0, sx: 128 + irnd(r, 104) });
        if (!bad) x = nx;
      }
      /* the golden one: optional, off to the side of the long gap */
      var a = fish[1], b = fish[2], side = (a.x + b.x) / 2 < 180 ? 1 : -1;
      var gx = Math.max(24, Math.min(336, (a.x + b.x) / 2 + side * 86));
      fish.push({ land: (a.land + b.land) / 2, x: gx, bad: 0, gold: 1, got: 0, sx: 180 });
      g.fish = fish; g.x = 180; g.T = fish[n].land + 14;
    },
    step: function (g, p) {
      var v = (p.h.r ? 1 : 0) - (p.h.l ? 1 : 0), i, f;
      g.x = Math.max(24, Math.min(336, g.x + v * 4 * g.s));
      for (i = 0; i < g.fish.length; i++) {
        f = g.fish[i];
        if (f.got || g.t < f.land) continue;
        var near = Math.abs(g.x - f.x) <= 23;
        f.got = near ? 1 : -1;
        if (f.bad) { if (near) return lose(g, 'boot'); ev(g, 'tick', f.x, 176); continue; }
        if (near) { ev(g, f.gold ? 'gold' : 'good', f.x, 136); }
        else if (!f.gold) { ev(g, 'splat', f.x, 176); return lose(g, 'floor'); }
      }
      return g.t >= g.T ? 'win' : null;
    },
    bot: function (g, greedy?) {
      var o = none(), best = null, i, f;
      for (i = 0; i < g.fish.length; i++) {
        f = g.fish[i];
        if (f.got || f.bad || (f.gold && !greedy) || g.t < f.land - 66) continue;
        if (!best || f.land < best.land) best = f;
      }
      if (best) { if (g.x < best.x - 8) o.h.r = 1; else if (g.x > best.x + 8) o.h.l = 1; }
      /* step out from under a boot */
      for (i = 0; i < g.fish.length; i++) {
        f = g.fish[i];
        if (f.bad && !f.got && f.land - g.t < 14 && Math.abs(g.x - f.x) < 34) { o.h = {}; o.h[g.x < f.x && f.x > 70 ? 'l' : 'r'] = 1; }
      }
      return o;
    }
  };

  /* 5 · B — SPOT! one of these rooms is real */
  var TELLS = ['flame', 'clock', 'cat', 'rain'];
  var SPOT = {
    T: 300,
    word: function () { return 'SPOT!'; },
    init: function (g, r) {
      g.m = g.v ? 4 : 3; g.real = irnd(r, g.m); g.tell = TELLS[g.v % 4]; g.sel = (g.real + 1 + irnd(r, g.m - 1)) % g.m;
      g.sway = []; for (var i = 0; i < g.m; i++) g.sway.push(irnd(r, 100));
    },
    step: function (g, p) {
      var d = (p.p.r ? 1 : 0) - (p.p.l ? 1 : 0);
      if (d) { g.sel = (g.sel + d + g.m) % g.m; ev(g, 'tick'); }
      if (p.p.z) return g.sel === g.real ? 'win' : lose(g, 'poster');
      return g.t >= SPOT.T ? lose(g, 'late') : null;
    },
    bot: function (g) {
      var o = none();
      if (g.f > 30 && g.f % 12 === 0) o.p[g.sel === g.real ? 'z' : 'r'] = 1;
      return o;
    }
  };

  /* 6 · A– — PLAY! three keys, all middle c, on the beat */
  var LANE = ['l', 'd', 'r'];
  var PLAY = {
    T: 330,
    word: function () { return 'PLAY!'; },
    init: function (g, r) {
      var n = 7 + Math.min(g.v, 3), notes = [] as any[], t = 62, i, lane = 1, rest = g.v ? 2 + irnd(r, n - 3) : -1;
      var rhythm = [[34, 34, 34], [24, 24, 48], [48, 24, 24], [34, 17, 34]];
      var bar = rhythm[irnd(r, rhythm.length)];
      for (i = 0; i < n; i++) {
        lane = (lane + 1 + irnd(r, 2)) % 3;
        if (i && i % 3 === 0) bar = rhythm[irnd(r, rhythm.length)];
        notes.push({ at: t, lane: lane, rest: i === rest ? 1 : 0, got: 0 });
        t += Math.max(24, bar[i % 3]);
      }
      g.notes = notes; g.miss = 0; g.T = t + 4; g.flash = [0, 0, 0];
    },
    win: function (g) { return 10 * Math.sqrt(g.s); },
    step: function (g, p) {
      var i, k, n, w = PLAY.win(g);
      for (k = 0; k < 3; k++) if (g.flash[k] > 0) g.flash[k]--;
      for (k = 0; k < 3; k++) {
        if (!p.p[LANE[k]]) continue;
        g.flash[k] = 9;
        n = null;
        for (i = 0; i < g.notes.length; i++) {
          var c = g.notes[i];
          if (!c.got && c.lane === k && Math.abs(c.at - g.t) <= w) { n = c; break; }
        }
        if (n && !n.rest) { n.got = 1; ev(g, 'note', k); }
        else { if (n) n.got = -1; g.miss++; ev(g, 'bad'); }
      }
      for (i = 0; i < g.notes.length; i++) {
        n = g.notes[i];
        if (!n.got && g.t > n.at + w) { n.got = n.rest ? 1 : -1; if (!n.rest) { g.miss++; ev(g, 'bad'); } }
      }
      if (g.miss >= 2) return lose(g, 'clang');
      return g.t >= g.T ? 'win' : null;
    },
    bot: function (g) {
      var o = none(), i, n;
      for (i = 0; i < g.notes.length; i++) { n = g.notes[i]; if (!n.got && !n.rest && g.t >= n.at - 2) o.p[LANE[n.lane]] = 1; }
      return o;
    }
  };

  /* 7 · A — FIND! the one other book */
  var FIND = {
    T: 390,
    word: function () { return 'FIND!'; },
    init: function (g, r) {
      g.cols = g.v ? 9 : 8; g.rows = g.v ? 4 : 3;
      g.kind = g.v % 4;
      g.tx = irnd(r, g.cols); g.ty = irnd(r, g.rows);
      do { g.cx = irnd(r, g.cols); g.cy = irnd(r, g.rows); } while (Math.abs(g.cx - g.tx) + Math.abs(g.cy - g.ty) < 3);
    },
    step: function (g, p) {
      var x = g.cx, y = g.cy;
      if (p.p.l) x = (x + g.cols - 1) % g.cols;
      if (p.p.r) x = (x + 1) % g.cols;
      if (p.p.u) y = (y + g.rows - 1) % g.rows;
      if (p.p.d) y = (y + 1) % g.rows;
      if (x !== g.cx || y !== g.cy) { g.cx = x; g.cy = y; ev(g, 'tick'); }
      if (p.p.z) return g.cx === g.tx && g.cy === g.ty ? 'win' : lose(g, 'same');
      return g.t >= FIND.T ? lose(g, 'late') : null;
    },
    bot: function (g) {
      var o = none();
      if (g.f > 34 && g.f % 9 === 0) o.p[g.cx < g.tx ? 'r' : g.cx > g.tx ? 'l' : g.cy < g.ty ? 'd' : g.cy > g.ty ? 'u' : 'z'] = 1;
      return o;
    }
  };

  /* 8 · S — DUCK! door inside door inside door */
  var DUCK = {
    T: 400,
    word: function () { return 'DUCK!'; },
    init: function (g, r) {
      var n = 5 + Math.min(g.v, 2), doors = [] as any[], t = 96, i, kind = '', prev = '';
      var gap = 54 - Math.min(g.v, 2) * 4;
      var bag = shuffle(['low', 'low', 'l', 'r', 'c', 'l', 'r'], r);
      for (i = 0; i < n; i++) {
        kind = bag[i];
        if (kind === prev && kind !== 'low') kind = kind === 'c' ? 'l' : 'c';
        doors.push({ at: t, kind: kind, done: 0 }); prev = kind; t += gap;
      }
      g.doors = doors; g.lane = 0; g.duck = 0; g.x = 0; g.T = t - gap + 18;
    },
    step: function (g, p) {
      if (p.p.l && g.lane > -1) { g.lane--; ev(g, 'tick'); }
      if (p.p.r && g.lane < 1) { g.lane++; ev(g, 'tick'); }
      if (p.p.d) { g.duck = 30; ev(g, 'tick'); }
      else if (g.duck > 0) g.duck = Math.max(0, g.duck - g.s);
      g.x += (g.lane * 100 - g.x) * 0.4;
      for (var i = 0; i < g.doors.length; i++) {
        var d = g.doors[i];
        if (d.done || g.t < d.at) continue;
        d.done = 1;
        var ok = d.kind === 'low' ? g.duck > 0 : g.lane === (d.kind === 'l' ? -1 : d.kind === 'r' ? 1 : 0);
        if (!ok) return lose(g, d.kind === 'low' ? 'head' : 'frame');
        ev(g, 'pass');
      }
      return g.t >= g.T ? 'win' : null;
    },
    bot: function (g) {
      var o = none(), i, d;
      for (i = 0; i < g.doors.length; i++) {
        d = g.doors[i];
        if (d.done) continue;
        if (d.kind === 'low') { if (d.at - g.t < 18 && g.duck <= 6) o.p.d = 1; }
        else if (g.f % 9 === 0 && d.at - g.t < 46) {
          var want = d.kind === 'l' ? -1 : d.kind === 'r' ? 1 : 0;
          if (g.lane < want) o.p.r = 1; else if (g.lane > want) o.p.l = 1;
        }
        break;
      }
      return o;
    }
  };

  /* 9 · T — WAIT. every prompt is a trap */
  var BAITS = ['key', 'fish', 'lamp', 'sign', 'run', 'door', 'done'];
  var WAIT = {
    T: 320,
    word: function () { return 'WAIT.'; },
    init: function (g, r) { g.baits = shuffle(BAITS.slice(), r).slice(0, 5); g.side = irnd(r, 2); },
    step: function (g, p) {
      for (var i = 0; i < KEYS.length; i++) if (p.p[KEYS[i]]) return lose(g, 'moved');
      var a = Math.floor((g.t - g.s - 16) / 58), b = Math.floor((g.t - 16) / 58);
      if (a !== b && b >= 0 && b < 5) ev(g, 'bait');
      return g.t >= WAIT.T ? 'win' : null;
    },
    bot: function () { return none(); }
  };

  var GAMES: any[] = [SIGN, STAY, PRESS, CATCH, SPOT, PLAY, FIND, DUCK, WAIT];
  var IDS = ['sign', 'stay', 'press', 'catch', 'spot', 'play', 'find', 'duck', 'wait'];
  var RANKS = ['Z', 'C–', 'C', 'B–', 'B', 'A–', 'A', 'S', 'T'];

  function makeGame(n, v, s, seed) {
    var G = GAMES[n], g: any = { n: n, v: v, s: s, t: 0, f: 0, T: G.T, ev: [], why: '' };
    G.init(g, rng(seed));
    return g;
  }
  function stepGame(g, p) {
    g.t += g.s; g.f++;
    return GAMES[g.n].step(g, p);
  }

  /* ══ the show (sim) ═════════════════════════════════════════════ */
  var OPEN_F = 20, WORD_F = 36, END_F = 72, SHUT_F = 16;
  var WIN_SAY = [
    ['signed. legally you are somebody now.', 'a certificate! with your name! mostly!'],
    ['you stayed. the chair is touched.', 'did not budge. unnerving.'],
    ['the filing cabinet agrees with you.', 'you read the lamp. rude to the lamp.'],
    ['the fish are fine. they were always fine.', 'wet hands. from what, exactly?'],
    ['correct. that one has weather.', 'a real room! we only had the one.'],
    ['bravo. all of it middle c.', 'the most decisive recital in history.'],
    ['the other book! do not open it.', 'you found it. it was hiding badly.'],
    ['small doors, smaller head.', 'you fit. nobody has ever fit.'],
    ['you did nothing. PERFECTLY.', 'nothing. and so well.']
  ];
  var LOSE_SAY = {
    ink: 'out of ink. the certificate stays anonymous.', dark: 'you left the light. it noticed.',
    cross: 'the sign said no. it was quite clear.', lied: 'the lamp lied. it does that once.',
    slow: 'too slow. the button lost interest.', boot: 'that was a boot.', floor: 'a fish hit the floor. it is fine. you are not.',
    poster: 'that one was paper.', late: 'we have to break for commercial.', clang: 'two wrong notes. three keys.',
    same: 'that is THE BOOK. you wanted the other book.', head: 'the lintel wins.', frame: 'door frame. face.',
    moved: 'you could not help yourself.'
  } as any;

  function speedFor(i) { return i < 9 ? 1 + 0.13 * Math.floor(i / 3) : Math.min(2.1, 1.38 + 0.07 * (i - 9)); }
  var show: any = null;

  function newShow(seed, only?) {
    var s: any = { seed: seed, r: rng(seed), i: 0, lives: 4, score: 0, gold: 0, marks: [], phase: 'intro', pf: 0, g: null, only: only == null ? -1 : only, seen: [0, 0, 0, 0, 0, 0, 0, 0, 0], order: [], line: '', ev: [], from: 0 };
    if (only != null) { s.i = only; curtain(s); }
    else s.line = 'five seconds each.\nfour antennas.';
    return s;
  }
  function gameAt(s, i) {
    if (s.only >= 0) return s.only;
    if (i < 9) return i;
    while (s.order.length <= i - 9) {
      var bag = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], s.r), last = s.order.length ? s.order[s.order.length - 1] : 8;
      if (bag[0] === last) bag.push(bag.shift() as number);
      s.order = s.order.concat(bag);
    }
    return s.order[i - 9];
  }
  function curtain(s) {
    var n = gameAt(s, s.i), v = s.seen[n]++;
    s.g = makeGame(n, v, s.only >= 0 ? 1 : speedFor(s.i), (s.seed * 31 + s.i * 7919 + v * 101 + n) >>> 0);
    s.phase = 'open'; s.pf = 0;
    s.line = s.i && s.i % 3 === 0 && s.i <= 9 && s.only < 0 ? (s.i === 9 ? 'ENCORE! faster now.\nuntil you drop.' : 'FASTER!') : '';
  }
  function verdict(s, res) {
    var g = s.g;
    s.phase = 'end'; s.pf = 0; s.res = res;
    if (res === 'win') { s.score++; var w = WIN_SAY[g.n]; s.line = w[g.v % w.length]; s.ev.push({ n: 'win' }); }
    else { if (s.only < 0) s.lives--; s.line = LOSE_SAY[g.why] || 'no.'; s.ev.push({ n: 'lose' }); }
    if (s.i < 9) s.marks[s.i] = res === 'win' ? 1 : 0;
  }
  function stepShow(s, p) {
    var z = p.p.z;
    s.pf++;
    if (s.phase === 'intro') { if (s.pf > 110 || (z && s.pf > 10)) curtain(s); return; }
    if (s.phase === 'open') { if (s.pf >= OPEN_F) { s.phase = 'word'; s.pf = 0; } return; }
    if (s.phase === 'word') { if (s.pf >= WORD_F) { s.phase = 'play'; s.pf = 0; } return; }
    if (s.phase === 'play') {
      var res = stepGame(s.g, p), i, e;
      for (i = 0; i < s.g.ev.length; i++) {
        e = s.g.ev[i];
        if (e.n === 'gold') { s.gold++; if (s.lives < 4 && s.only < 0) s.lives++; s.line = 'the golden one! an antenna grows back.'; }
        s.ev.push(e);
      }
      s.g.ev.length = 0;
      if (res) verdict(s, res);
      return;
    }
    if (s.phase === 'end') {
      if (s.only >= 0) { if (s.pf > 30 && z) { s.lives = 4; curtain(s); } return; }
      if (s.pf >= END_F || (z && s.pf > 36)) { s.phase = 'shut'; s.pf = 0; s.ev.push({ n: 'shut' }); }
      return;
    }
    if (s.phase === 'shut') {
      if (s.pf < SHUT_F) return;
      if (s.lives <= 0) { s.phase = 'dead'; s.pf = 0; s.line = s.i < 9 ? 'off air.\nwe will take that again.' : 'off air. what a RUN.'; return; }
      s.i++;
      if (s.i === 9 && !s.from) { s.phase = 'tally'; s.pf = 0; s.line = 'the best room is empty.\nthe stairs are yours.'; s.ev.push({ n: 'tally' }); return; }
      curtain(s);
      return;
    }
    if (s.phase === 'tally') {
      if (s.pf < 40) return;
      if (z) { s.from = 9; curtain(s); }
      else if (p.p.d) s.leave = 'stairs';
      return;
    }
    if (s.phase === 'dead') {
      if (s.pf < 30) return;
      if (z) {   /* back to the top of this act: seconds, never minutes */
        var at = s.i < 9 ? Math.floor(s.i / 3) * 3 : 9, k;
        s.i = at; s.lives = 4; s.marks.length = Math.min(at, 9); s.score = 0;
        for (k = 0; k < s.marks.length; k++) s.score += s.marks[k] || 0;
        curtain(s);
      } else if (p.p.d) s.leave = 'hall';
    }
  }

  /* ══ drawing ════════════════════════════════════════════════════ */
  var cv: any = null, ctx: any = null, plate: any = null, c: any = null, overlay: any = null;
  var live = false, keys = { h: {} as any, p: {} as any }, clock = 0, baked = {} as any, texts = {} as any, imgs = {} as any;
  var pose = 'idle', poseAt = 0, fx = [] as any[];

  function reduced() { return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()); }
  function R(x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function mk(w, h, fn) {
    var v = document.createElement('canvas'); v.width = w; v.height = h;
    var old = c; c = v.getContext('2d'); if (c) { c.imageSmoothingEnabled = false; fn(); } c = old;
    return v;
  }
  function bake(key, w, h, fn) { return baked[key] || (baked[key] = mk(w, h, fn)); }
  function disc(x, y, rx, col, ry?) {
    ry = ry || rx;
    for (var j = -ry; j < ry; j++) {
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((j + 0.5) / ry) * ((j + 0.5) / ry))));
      R(x - w, y + j, w * 2, 1, col);
    }
  }
  function line(x0, y0, x1, y1, col, w?) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), i;
    w = w || 1;
    for (i = 0; i <= n; i++) R(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, w, w, col);
  }
  function box(x, y, w, h, P) {
    R(x - 1, y - 1, w + 2, h + 2, P[0]); R(x, y, w, h, P[3]); R(x, y, w, 2, P[5]); R(x, y, 2, h, P[4]); R(x, y + h - 3, w, 3, P[2]); R(x + w - 2, y, 2, h, P[1]);
  }
  function shadow(x, y, hw) { R(x - hw, y, hw * 2, 2, '#07040A'); R(x - hw + 3, y + 2, hw * 2 - 6, 1, '#07040A'); R(x - hw + 3, y - 1, hw * 2 - 6, 1, '#07040A'); }
  function candle(x, y, seed) {
    var t = Math.floor(clock * 6 + seed * 1.7) % 3;
    R(x - 2, y, 4, 9, CRM[4]); R(x - 2, y, 1, 9, CRM[6]); R(x + 1, y, 1, 9, CRM[2]); R(x - 4, y + 9, 8, 2, GLD[3]); R(x - 2, y + 11, 4, 1, GLD[1]);
    R(x - 1, y - 5 - (t === 1 ? 1 : 0), 2, 5 + (t === 1 ? 1 : 0), '#E8823A'); R(x - 1 + (t === 2 ? 1 : 0), y - 3, 1, 3, '#FFE9B0');
  }
  /* pixel text: threshold the glyphs so upscaling never blurs, then a 1px ink edge */
  function glyphs(str, size, col, flat?) {
    str = String(str).replace(/f(?=[fil])/gi, 'f\u200C');   /* Pixelify Sans fuses fi/fl on canvas */
    var key = size + col + (flat ? '!' : '') + str, t = texts[key];
    if (t) return t;
    var font = size + 'px "Pixelify Sans", monospace', m = document.createElement('canvas').getContext('2d') as any;
    m.font = font;
    var w = Math.ceil(m.measureText(str).width) + 4, h = Math.ceil(size * 1.3) + 4;
    var raw = mk(w, h, function () { c.font = font; c.textBaseline = 'top'; c.fillStyle = col; c.fillText(str, 2, 2); });
    var g = raw.getContext('2d') as any, d = g.getImageData(0, 0, w, h), i;
    for (i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 100 ? 255 : 0;
    g.putImageData(d, 0, 0);
    var ink = mk(w, h, function () { c.drawImage(raw, 0, 0); c.globalCompositeOperation = 'source-in'; R(0, 0, w, h, INK); });
    var out = flat ? raw : mk(w, h, function () {
      var o = size > 20 ? 2 : 1;
      [[-o, 0], [o, 0], [0, -o], [0, o], [o, o]].forEach(function (q) { c.drawImage(ink, q[0], q[1]); });
      c.drawImage(raw, 0, 0);
    });
    return (texts[key] = out);
  }
  function tx(str, x, y, size?, col?, align?, flat?) {
    var t = glyphs(str, size || 16, col || BONE, flat);
    c.drawImage(t, Math.round(x - (align === 'l' ? 0 : align === 'r' ? t.width : t.width / 2)), Math.round(y - 2));
  }
  function cap(x, y, label, down) {   /* a keycap */
    var w = Math.max(19, glyphs(label, 16, BONE).width + 8), dy = down ? 2 : 0;
    R(x - w / 2 - 1, y - 1 + dy, w + 2, 20 - dy, INK); R(x - w / 2, y + dy, w, 16, STE[2]); R(x - w / 2, y + dy, w, 2, STE[4]); R(x - w / 2, y + 16 + dy, w, 3 - dy, STE[0]);
    tx(label, x, y + dy - 1, 16);
  }
  function arrow(x, y, k, col, sz?) {
    var d = DIRS[k], n = sz || 5, i;
    for (i = 0; i < n; i++) {
      if (d[0]) R(x + d[0] * (n / 2 - i), y - i, 2, i * 2 + 1, col);
      else R(x - i, y + d[1] * (n / 2 - i), i * 2 + 1, 2, col);
    }
  }
  function star(x, y, P) { R(x - 1, y - 4, 2, 3, P[5]); R(x - 4, y - 1, 8, 2, P[4]); R(x - 2, y + 1, 4, 1, P[4]); R(x - 3, y + 2, 2, 2, P[3]); R(x + 1, y + 2, 2, 2, P[3]); R(x - 1, y - 1, 2, 2, P[6]); }

  /* ── the fixed set: walls, proscenium, curtains ── */
  function velvet(x, y, w, h, P) {
    var i, u, t;
    for (i = 0; i < w; i++) {
      u = (i % 18) / 18;
      t = u < 0.12 ? 0 : u < 0.3 ? 1 : u < 0.46 ? 2 : u < 0.6 ? 3 : u < 0.72 ? 2 : u < 0.9 ? 1 : 0;
      R(x + i, y, 1, h, P[t + 1]);
      if (t === 3) R(x + i, y + 6 + (i * 7) % 11, 1, h - 22, P[5]);
    }
    R(x, y + h - 6, w, 2, GLD[2]); R(x, y + h - 4, w, 1, GLD[4]);
  }
  function backdrop() {
    return bake('set', W, H, function () {
      var x, y;
      R(0, 0, W, H, '#0B0710');
      for (y = 0; y < H; y += 10) for (x = (y / 10 % 2) * -16; x < W; x += 32) { R(x, y, 31, 9, '#120B19'); R(x, y, 31, 1, '#1A1124'); }
      /* floor under the host */
      R(0, 246, W, 24, WOD[0]); for (x = 0; x < W; x += 23) { R(x, 246, 1, 24, '#10080E'); R(x + 1, 246, 1, 24, WOD[1]); } R(0, 246, W, 1, WOD[2]);
      /* proscenium */
      R(SX - 8, SY - 8, SW + 16, SH + 16, INK); R(SX - 7, SY - 7, SW + 14, SH + 14, GLD[2]); R(SX - 7, SY - 7, SW + 14, 2, GLD[4]); R(SX - 5, SY - 5, SW + 10, SH + 10, GLD[1]); R(SX - 2, SY - 2, SW + 4, SH + 4, INK);
      for (x = SX - 4; x < SX + SW + 4; x += 12) { R(x, SY - 5, 2, 2, GLD[5]); R(x, SY + SH + 3, 2, 2, GLD[3]); }
      /* podium shadow */
      shadow(54, 250, 34);
    });
  }
  var BOOTH = [PLM, COB, TEA, TEA, MAG, VIO, MAG, VIO, COB];
  function booth(n) {
    return bake('booth' + n, SW, SH, function () {
      var P = BOOTH[n], x, y, i;
      R(0, 0, SW, SH, P[1]);
      if (n === 8 || n === 7) { for (x = 0; x < SW; x += 24) { R(x, 0, 2, 150, P[0]); R(x + 2, 0, 1, 150, P[2]); } }
      else for (x = 6; x < SW; x += 30) {
        R(x, 0, 12, 150, P[2]); R(x, 0, 1, 150, P[0]); R(x + 12, 0, 1, 150, P[0]);
        for (y = 12 + (x / 30 % 2) * 14; y < 140; y += 28) { R(x + 5, y - 3, 2, 7, P[3]); R(x + 3, y - 1, 6, 3, P[3]); R(x + 5, y, 2, 1, P[5]); }
      }
      R(0, 150, SW, 8, WOD[1]); R(0, 150, SW, 1, WOD[4]); R(0, 157, SW, 1, INK);
      R(0, 158, SW, SH - 158, WOD[1]);
      for (y = 158, i = 0; y < SH; y += 7 + i * 2, i++) { R(0, y, SW, 1, WOD[3]); for (x = (i * 37) % 50; x < SW; x += 62) R(x, y, 1, 7 + i * 2, WOD[0]); }
      /* corners fall off into the dark */
      for (i = 0; i < 5; i++) { c.globalAlpha = 0.16; R(0, 0, 40 - i * 7, SH, INK); R(SW - 40 + i * 7, 0, 40 - i * 7, SH, INK); R(0, 0, SW, 26 - i * 5, INK); }
      c.globalAlpha = 1;
    });
  }
  function sconces(n) { candle(16, 62, n); candle(SW - 16, 62, n + 2); }
  function curtains(k) {   /* k: 0 closed, 1 open */
    var half = bake('curtain', SW / 2, SH, function () { velvet(0, 0, SW / 2, SH, RED); R(SW / 2 - 3, 0, 3, SH, GLD[2]); R(SW / 2 - 3, 0, 1, SH, GLD[4]); });
    var off = Math.round((SW / 2 - 12) * k);
    c.drawImage(half, -off, 0);
    c.save(); c.translate(SW, 0); c.scale(-1, 1); c.drawImage(half, -off, 0); c.restore();
  }
  function valance() {
    var v = bake('valance', SW, 22, function () {
      var x;
      velvet(0, 0, SW, 12, RED);
      for (x = 0; x < SW; x += 36) { disc(x + 18, 11, 18, RED[3], 8); disc(x + 18, 9, 17, RED[2], 7); disc(x + 18, 7, 15, RED[1], 5); R(x - 2, 8, 4, 8, GLD[3]); R(x - 1, 16, 2, 4, GLD[5]); }
      R(0, 0, SW, 8, RED[1]); R(0, 7, SW, 1, GLD[4]);
    });
    c.drawImage(v, 0, 0);
  }

  /* ── Tenna, from the game's own sheets ── */
  var POSE: any = { idle: 'tvTenPodium', point: 'tvTenPoint', cheer: 'tvTenCheer', shrug: 'tvTenShrug', shock: 'tvTenShock', bow: 'tvTenBow' };
  function setPose(p) { if (p !== pose) { pose = p; poseAt = clock; } }
  function sheet(k) {
    var sh = NEU.sheets && NEU.sheets[k];
    if (!sh) return null;
    if (!imgs[k]) { imgs[k] = new Image(); imgs[k].src = '/' + String(sh.src).replace(/^\//, ''); }
    return imgs[k].complete && imgs[k].naturalWidth ? { im: imgs[k], sh: sh } : null;
  }
  function tenna(x, y) {
    var q = sheet(POSE[pose]);
    if (!q) return;
    var sh = q.sh, fr = 0, step = Math.floor((clock - poseAt) * (sh.fps || 1));
    if (!reduced() && sh.fps) fr = pose === 'cheer' ? (step < 3 ? step : 3 + Math.floor((step - 3) / 3) % 2) : Math.min((sh.cols || 1) - 1, step);
    var bob = reduced() ? 0 : Math.floor(clock * 2.5) % 2, hop = reduced() ? 0 : Math.max(0, Math.round(6 - (clock - poseAt) * 40));
    c.drawImage(q.im, fr * sh.fw, 0, sh.fw, sh.fh, x - sh.ax, y - sh.ay - bob - hop, sh.fw, sh.fh);
  }

  /* ── per game pictures (stage space, 360 x 196) ── */
  function kid(x, y, face, duck?) {   /* you: the dark-haired one, from behind unless face */
    var h = duck ? 0 : 14;
    shadow(x, y, 13);
    R(x - 8, y - 6, 6, 6, VIO[0]); R(x + 2, y - 6, 6, 6, VIO[0]); R(x - 9, y - 2, 7, 3, INK); R(x + 2, y - 2, 7, 3, INK);
    R(x - 11, y - 14 - h, 22, 9 + h, INK); R(x - 10, y - 13 - h, 20, 8 + h, COB[4]); R(x - 10, y - 13 - h + 4, 20, 3, MAG[4]); R(x - 10, y - 13 - h, 3, 8 + h, COB[5]); R(x + 7, y - 13 - h, 3, 8 + h, COB[3]);
    var hy = y - 30 - h;
    R(x - 11, hy + 1, 22, 17, INK); R(x - 12, hy + 4, 24, 11, INK);
    R(x - 10, hy + 2, 20, 15, VIO[2]); R(x - 11, hy + 5, 22, 9, VIO[2]); R(x - 8, hy + 3, 10, 2, VIO[5]); R(x - 9, hy + 5, 3, 3, VIO[4]);
    if (face) { R(x - 7, hy + 10, 14, 7, '#D9BCD0'); R(x - 8, hy + 8, 16, 3, VIO[2]); R(x - 5, hy + 12, 2, 2, INK); R(x + 3, hy + 12, 2, 2, INK); }
  }

  var DRAW: any[] = [
    function sign(g) {
      var x0 = 47 + g.off * 32, oy = 86, i;
      shadow(166, 184, 140);
      box(22, 40, 288, 138, GLD); R(28, 46, 276, 126, CRM[5]); R(28, 46, 276, 2, CRM[3]);
      for (i = 0; i < 268; i += 8) { R(32 + i, 50, 4, 1, GLD[3]); R(32 + i, 168, 4, 1, GLD[3]); }
      tx('certificate of attendance', 166, 52, 16, PLM[2], '', true);
      R(44, 156, 244, 1, CRM[2]); R(46, 154, 2, 5, CRM[2]); disc(288, 62, 11, RED[2]); star(288, 62, GLD);
      var at = function (k) { return [x0 + g.pts[k][0] * 32, oy + g.pts[k][1] * 28]; };
      var ahead = g.v >= 2 ? 3 : 99;
      for (i = g.dirs.length - 1; i >= g.at; i--) {
        if (i >= g.at + ahead) continue;
        var a = at(i), b = at(i + 1), n = 6, j;
        for (j = 1; j < n; j++) R(a[0] + (b[0] - a[0]) * j / n - 1, a[1] + (b[1] - a[1]) * j / n - 1, 3, 3, i === g.at ? RED[3] : CRM[2]);
        arrow((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, g.dirs[i], i === g.at ? RED[3] : CRM[1], i === g.at ? 8 : 5);
      }
      for (i = 0; i < g.at && i < g.dirs.length; i++) { var p = at(i), q = at(i + 1); line(p[0] - 2, p[1] - 2, q[0] - 2, q[1] - 2, VIO[1], 5); line(p[0] - 1, p[1] - 1, q[0] - 1, q[1] - 1, VIO[0], 2); }
      for (i = 0; i < g.blots.length; i++) { var bp = at(Math.min(g.blots[i], g.pts.length - 1)); disc(bp[0] + 9, bp[1] + 8, 6, VIO[0]); R(bp[0] + 16, bp[1] + 12, 3, 3, VIO[0]); R(bp[0] + 4, bp[1] + 16, 2, 2, VIO[0]); }
      var pen = at(Math.min(g.at, g.pts.length - 1));
      if (g.at >= g.dirs.length) {
        var last = pen, done = g.at > g.dirs.length;
        disc(last[0], last[1], done ? 7 : 9, done ? VIO[0] : RED[3]); if (!done) { disc(last[0], last[1], 6, CRM[5]); cap(last[0], last[1] - 34, label('z'), Math.floor(clock * 3) % 2 === 1); }
      }
      line(pen[0], pen[1], pen[0] + 16, pen[1] - 24, INK, 6); line(pen[0] + 1, pen[1] - 1, pen[0] + 16, pen[1] - 24, MAG[3], 4); line(pen[0] + 6, pen[1] - 9, pen[0] + 16, pen[1] - 24, MAG[5], 2); R(pen[0], pen[1], 3, 3, GLD[5]);
      /* the ink bottle is the clock */
      var left = Math.max(0, SIGN.left(g));
      box(320, 74, 20, 74, STE); R(323, 77, 14, 68, INK); R(323, 77 + 68 * (1 - left), 14, 68 * left, left < 0.3 ? RED[3] : VIO[3]); R(323, 77 + 68 * (1 - left), 14, 2, left < 0.3 ? RED[5] : VIO[5]); box(325, 66, 10, 6, GLD);
      tx('ink', 330, 153, 16, VIO[5]);
    },

    function stay(g) {
      var i, lx = g.lx, t = g.t;
      /* the rig and the cone */
      R(0, 24, SW, 4, STE[1]); R(0, 24, SW, 1, STE[3]);
      box(lx - 9, 28, 18, 12, STE); R(lx - 6, 40, 12, 3, '#FFE9B0');
      c.globalAlpha = 0.16;
      for (i = 0; i < 138; i += 2) R(lx - 6 - (g.rad - 6) * i / 138, 43 + i, 12 + (g.rad - 6) * 2 * i / 138, 2, '#FFE2B0');
      c.globalAlpha = 0.5; disc(lx, 182, g.rad + 6, '#E4B46A', 9); c.globalAlpha = 1; disc(lx, 182, g.rad - 2, '#C89C62', 6);
      /* where it goes next: a ring on the floor before it moves */
      for (i = 0; i < g.hops.length; i++) {
        var h = g.hops[i];
        if (t >= h.at && t < h.at + 46) {
          for (var a = 0; a < 20; a++) R(h.to + Math.cos(a / 20 * 6.283) * g.rad - 1, 182 + Math.sin(a / 20 * 6.283) * 9 - 1, 3, 2, BONE);
          arrow(h.to, 166, 'd', BONE, 7);
        }
        /* the temptation, on the other side */
        if (t >= h.at + 6 && t < h.at + 62) lure(h.to > 180 ? 46 : 314, 96, h.lure, h.to > 180 ? 'l' : 'r');
      }
      /* you on the chair, facing the wall */
      var x = Math.round(g.x), tip = g.lean * 2;
      shadow(x, 186, 24);
      R(x - 18, 166, 3, 20, WOD[4]); R(x + 15, 166, 3, 20, WOD[2]); R(x - 19, 161, 38, 6, MAG[1]); R(x - 19, 161, 38, 2, MAG[4]);
      kid(x + tip, 160, false);
      R(x - 17 + tip, 128, 4, 34, WOD[4]); R(x + 13 + tip, 128, 4, 34, WOD[2]); box(x - 19 + tip, 130, 38, 14, MAG); star(x + tip, 137, GLD); R(x - 18 + tip, 126, 6, 3, WOD[6]); R(x + 12 + tip, 126, 6, 3, WOD[5]);
      if (g.out > 6) tx('!', x, 74, 32, RED[5]);
      for (i = 0; i < 5; i++) R(152 + i * 12, 189, 9, 4, i * 34 / 5 < g.out ? RED[4] : STE[1]);
    },

    function press(g) {
      var f = g.t > 0 ? PRESS.face(g) : -1, i = Math.floor(g.t / BEAT), b = g.beats[i];
      shadow(180, 180, 92);
      box(100, 14, 160, 164, TEA); R(108, 22, 144, 78, INK); R(110, 24, 140, 74, '#0A1A20');
      for (var y = 26; y < 98; y += 4) R(110, y, 140, 1, '#102A30');
      var lying = b && b.lie && g.t - i * BEAT < BEAT - SHOW + LIE, jit = lying && !reduced() ? (Math.floor(clock * 6) % 2) * 2 - 1 : 0;
      if (f === 1) { disc(180 + jit, 60, 28, TEA[5]); disc(180 + jit, 60, 22, '#0A1A20'); disc(180 + jit, 60, 15, TEA[6]); if (lying) { line(182 + jit, 31, 176 + jit, 48, '#0A1A20', 3); line(176 + jit, 48, 188 + jit, 55, '#0A1A20', 2); } }
      else if (f === 0) { line(156, 36, 201, 81, RED[5], 8); line(201, 36, 156, 81, RED[5], 8); }
      else { R(170, 58, 4, 4, TEA[3]); R(178, 58, 4, 4, TEA[3]); R(186, 58, 4, 4, TEA[3]); }
      /* beat lamps */
      for (var k = 0; k < 6; k++) { var bx = 124 + k * 20; disc(bx + 6, 108, 4, k < i ? TEA[5] : k === i ? BONE : TEA[1]); }
      /* the one button */
      var d = g.push > 0 ? 5 : 0;
      disc(180, 140, 34, INK, 18); disc(180, 138, 31, STE[3], 15); disc(180, 136, 26, RED[1], 13); disc(180, 130 + d, 24, RED[3], 12); disc(180, 128 + d, 18, RED[4], 8); R(168, 123 + d, 10, 2, RED[6]);
      R(118, 160, 124, 10, INK); R(122, 163, 116, 2, STE[4]);
      cap(294, 126, label('z'), g.push > 0);
      /* the rule, printed on the machine */
      box(276, 24, 72, 70, CRM); disc(294, 44, 9, TEA[1]); disc(294, 44, 5, CRM[5]); disc(294, 44, 3, TEA[1]); tx('yes', 326, 36, 16, TEA[1]);
      line(287, 66, 300, 79, RED[2], 3); line(300, 66, 287, 79, RED[2], 3); tx('no', 326, 65, 16, RED[2]);
      sconces(2);
    },

    function catchFish(g) {
      var i, f;
      /* the tank, dry */
      box(108, 30, 144, 8, STE); R(112, 38, 136, 46, INK); R(115, 40, 130, 42, '#0C1C26');
      c.globalAlpha = 0.5; line(122, 44, 140, 78, TEA[4], 2); line(132, 42, 146, 68, TEA[3], 1); c.globalAlpha = 1;
      R(115, 76, 130, 6, GLD[2]); for (i = 0; i < 26; i++) R(116 + i * 5, 76 + (i * 7) % 4, 3, 2, GLD[4]);
      R(212, 52, 14, 24, STE[3]); R(212, 48, 3, 4, STE[4]); R(218, 48, 3, 4, STE[4]); R(223, 48, 3, 4, STE[4]); R(216, 62, 4, 8, INK);
      box(104, 84, 152, 8, STE); box(116, 92, 128, 12, WOD);
      for (i = 0; i < g.fish.length; i++) {
        f = g.fish[i];
        var u = (g.t - (f.land - 66)) / 66;
        if (u < 0 || (f.got === 1) || u > 1.3) continue;
        /* shadow first: it lands there */
        var sw = 8 + 14 * Math.min(1, u);
        if (!f.got) {
          shadow(f.x, 188, Math.round(sw));
          if (f.bad) { line(f.x - 5, 184, f.x + 5, 193, RED[4], 2); line(f.x + 5, 184, f.x - 5, 193, RED[4], 2); }
          else arrow(f.x, 192, 'u', f.gold ? GLD[5] : TEA[5], 4);
        }
        var v = Math.min(1, u), px = f.sx + (f.x - f.sx) * v, py = 64 + (140 - 64) * v * v - Math.sin(v * Math.PI) * 30;
        if (f.got === -1) py = 182;
        if (f.bad) boot(px, py, v * 6); else fish(px, py, f.x >= f.sx ? 1 : -1, f.gold ? GLD : i % 2 ? MAG : TEA, f.gold);
      }
      /* you and the bucket */
      var x = Math.round(g.x);
      kid(x, 193, true);
      [-1, 1].forEach(function (d) { line(x + d * 10 - 1, 166, x + d * 17 - 1, 148, INK, 5); line(x + d * 10, 165, x + d * 17, 148, COB[4], 3); });
      R(x - 21, 130, 42, 5, INK); R(x - 20, 131, 40, 3, STE[5]); R(x - 19, 134, 38, 15, INK); R(x - 18, 134, 36, 14, STE[3]); R(x - 15, 148, 30, 2, STE[2]); R(x - 18, 134, 5, 14, STE[4]); R(x + 12, 134, 6, 14, STE[1]); R(x - 16, 140, 32, 2, STE[1]); R(x - 18, 130, 36, 2, '#0C1C26');
      sconces(3);
    },

    function spot(g) {
      var w = g.m === 3 ? 96 : 74, gap = g.m === 3 ? 12 : 8, x0 = 180 - (g.m * w + (g.m - 1) * gap) / 2, i;
      for (i = 0; i < g.m; i++) {
        var x = x0 + i * (w + gap), sel = g.sel === i, y = sel ? 36 : 44, real = g.real === i;
        var sway = !real && g.v >= 2 && !reduced() ? Math.round(Math.sin(clock * 2 + g.sway[i])) : 0;
        shadow(x + w / 2, 182, w / 2 - 4);
        line(x + 10, y + 100, x + 6, 180, WOD[3], 3); line(x + w - 12, y + 100, x + w - 8, 180, WOD[2], 3);
        x += sway;
        box(x, y, w, 110, GLD);
        room(x + 4, y + 4, w - 8, 102, g.tell, real, i);
        if (!real) {   /* paper: a curled corner and a printed glare */
          c.globalAlpha = 0.18; line(x + 14 + (g.sway[i] % 20), y + 6, x + 6, y + 30, BONE, 3); c.globalAlpha = 1;
          for (var k = 0; k < 9; k++) R(x + w - 4 - 9 + k, y + 4 + k, 9 - k, 1, k === 0 ? INK : CRM[3]);
        } else { for (k = 0; k < 9; k++) R(x + w - 4 - 9 + k, y + 4 + k, 9 - k, 1, k === 0 ? INK : CRM[3]); }
        if (sel) { frameSel(x - 4, y - 4, w + 8, 118); cap(x + w / 2, 158, label('z'), false); }
      }
    },

    function play(g) {
      var i, k, xs = [116, 180, 244], HIT_Y = 130;
      box(72, 8, 216, 146, WOD);
      R(80, 14, 200, 130, INK);
      for (k = 0; k < 3; k++) { R(xs[k] - 1, 16, 2, 126, PLM[1]); }
      R(84, HIT_Y - 1, 192, 3, GLD[4]); R(84, HIT_Y + 2, 192, 1, GLD[1]);
      for (i = 0; i < g.notes.length; i++) {
        var n = g.notes[i], y = HIT_Y - (n.at - g.t) * 1.55;
        if (n.got === 1 || y < 14 || y > 142) continue;
        var x = xs[n.lane];
        if (n.rest) { disc(x, y, 11, INK, 8); line(x - 8, y - 6, x + 7, y + 5, RED[5], 3); line(x + 7, y - 6, x - 8, y + 5, RED[5], 3); }
        else { disc(x, y, 11, INK, 8); disc(x, y, 10, n.got ? RED[3] : BONE, 7); disc(x - 2, y - 2, 5, n.got ? RED[5] : CRM[6], 3); R(x + 8, y - 20, 2, 18, BONE); R(x + 10, y - 20, 5, 3, BONE); tx('c', x, y - 10, 16, PLM[1]); }
      }
      /* three keys, one opinion */
      R(60, 156, 240, 36, INK); R(64, 156, 232, 4, WOD[5]);
      for (k = 0; k < 3; k++) {
        var on = g.flash[k] > 0, kx = xs[k] - 30, d = on ? 3 : 0;
        R(kx, 160 + d, 60, 28 - d, CRM[5]); R(kx, 160 + d, 60, 2, CRM[6]); R(kx, 184, 60, 4, CRM[3]); R(kx + 56, 160 + d, 4, 28 - d, CRM[4]);
        arrow(xs[k], 173 + d, LANE[k], on ? RED[3] : PLM[2], 7);
      }
      candle(46, 112, 1); candle(314, 112, 4); box(36, 124, 20, 62, WOD); box(304, 124, 20, 62, WOD);
    },

    function find(g) {
      var cw = 28, ch = g.rows === 4 ? 38 : 46, x0 = 180 - g.cols * cw / 2, y0 = 26 + (g.rows === 4 ? 0 : 8), i, j;
      box(x0 - 10, y0 - 8, g.cols * cw + 20, g.rows * ch + 12, WOD); R(x0 - 4, y0 - 2, g.cols * cw + 8, g.rows * ch + 2, '#12080E');
      for (j = 0; j < g.rows; j++) {
        R(x0 - 8, y0 + (j + 1) * ch - 3, g.cols * cw + 16, 4, WOD[4]); R(x0 - 8, y0 + (j + 1) * ch - 3, g.cols * cw + 16, 1, WOD[6]);
        for (i = 0; i < g.cols; i++) book(x0 + i * cw + 4, y0 + j * ch + 4, 20, ch - 7, i === g.tx && j === g.ty ? g.kind : -1);
      }
      var sx = x0 + g.cx * cw + 2, sy = y0 + g.cy * ch + 1;
      frameSel(sx, sy, 24, ch - 3);
      cap(326, 168, label('z'), false);
      sconces(6);
    },

    function duck(g) {
      var i, t = g.t;
      var VX = 180, VY = 62;
      /* the corridor */
      for (i = 0; i < 9; i++) line(VX, VY, -60 + i * 60, 196, PLM[1]);
      disc(VX, VY, 7, '#2A1830');
      for (i = g.doors.length - 1; i >= 0; i--) {
        var d = g.doors[i], z = d.at - t;
        if (z > 190 || z < -5) continue;
        var k = 1 / (1 + Math.max(0, z) / 46);
        if (reduced()) k = Math.max(0.2, Math.round(k * 5) / 5);
        door(VX, VY, k, d.kind, z < 30);
      }
      /* you, at the front plane */
      kid(180 + Math.round(g.x), 192, false, g.duck > 0);
      var next = null; for (i = 0; i < g.doors.length; i++) if (!g.doors[i].done) { next = g.doors[i]; break; }
      for (i = 0; i < g.doors.length; i++) R(180 - g.doors.length * 6 + i * 12, 8, 8, 8, g.doors[i].done ? GLD[5] : STE[2]);
      ['l', 'd', 'r'].forEach(function (k, j) { cap(30 + j * 24, 24, ' ', k === 'd' && g.duck > 0); arrow(30 + j * 24, 32 + (k === 'd' && g.duck > 0 ? 2 : 0), k, BONE, 5); });
    },

    function wait(g) {
      var i, t = g.t, won = g.won;
      c.globalAlpha = 0.45; R(0, 0, SW, 158, INK); c.globalAlpha = 1;
      /* the empty plinth: the prize is nothing at all */
      shadow(66, 172, 22); box(50, 150, 32, 20, STE); box(46, 144, 40, 6, GLD);
      /* one lamp, one stair */
      R(179, 0, 2, 26, STE[1]); box(168, 26, 24, 8, GLD); R(174, 35, 12, 4, '#FFE9B0');
      c.globalAlpha = 0.09; for (i = 0; i < 144; i += 2) R(174 - i * 0.6, 39 + i, 12 + i * 1.2, 2, '#FFE2B0'); c.globalAlpha = 1;
      var rise = won ? Math.min(1, (g.wonT || 0) / 40) : 0;
      stairs(284, 150, rise);
      kid(180, 182, true);
      var bi = Math.floor((t - 16) / 58), u = (t - 16) - bi * 58;
      if (!won && g.live && bi >= 0 && bi < 5 && u < 50) bait(g.baits[bi], g.side ^ (bi & 1), u / 50);
    }
  ];
  function label(k) { return NEU.keys && NEU.keys.label ? String(NEU.keys.label(k)) : k; }
  function frameSel(x, y, w, h) {
    var p = !reduced() && Math.floor(clock * 2.5) % 2 ? 1 : 0, L = 9;
    x -= p; y -= p; w += p * 2; h += p * 2;
    [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(function (q) {
      R(q[0] - (q[2] < 0 ? L : 0), q[1] - (q[3] < 0 ? 3 : 0), L, 3, BONE); R(q[0] - (q[2] < 0 ? 3 : 0), q[1] - (q[3] < 0 ? L : 0), 3, L, BONE);
    });
  }
  function lure(x, y, n, dir) {
    var bob = reduced() ? 0 : Math.round(Math.sin(clock * 4) * 2);
    y += bob;
    box(x - 30, y - 30, 60, 64, VIO); R(x - 27, y - 27, 54, 58, INK);
    var k = LURES[n][0];
    if (k === 'cake') { box(x - 14, y - 6, 28, 16, CRM); R(x - 14, y - 9, 28, 5, MAG[4]); R(x - 9, y - 5, 3, 4, MAG[4]); R(x + 5, y - 5, 3, 3, MAG[4]); R(x - 1, y - 16, 2, 7, CRM[5]); R(x - 1, y - 20, 2, 4, '#E8823A'); R(x - 18, y + 11, 36, 2, STE[4]); }
    else if (k === 'phone') { box(x - 14, y - 2, 28, 14, RED); disc(x, y + 5, 6, CRM[4]); disc(x, y + 5, 2, INK); R(x - 17, y - 12, 34, 6, RED[3]); R(x - 17, y - 12, 34, 2, RED[5]); R(x - 17, y - 6, 8, 4, RED[2]); R(x + 9, y - 6, 8, 4, RED[2]); }
    else if (k === 'gift') { box(x - 13, y - 8, 26, 20, TEA); R(x - 2, y - 8, 4, 20, GLD[4]); R(x - 13, y - 1, 26, 4, GLD[4]); disc(x - 5, y - 11, 4, GLD[5]); disc(x + 5, y - 11, 4, GLD[5]); }
    else if (k === 'tenna') { box(x - 14, y - 14, 28, 22, RED); R(x - 10, y - 10, 20, 14, INK); R(x - 7, y - 7, 4, 3, BONE); R(x + 3, y - 7, 4, 3, BONE); R(x - 6, y - 1, 12, 2, BONE); line(x - 4, y - 14, x - 12, y - 24, STE[5]); line(x + 4, y - 14, x + 12, y - 24, STE[5]); R(x - 3, y + 8, 6, 5, STE[3]); }
    else { disc(x, y - 2, 14, GLD[3]); disc(x, y - 3, 11, GLD[5]); star(x, y - 3, GLD); }
    tx(LURES[n][1], x, y + 16, 16, GLD[5]);
    for (var i = 0; i < 2; i++) arrow(x + (dir === 'l' ? -38 - i * 9 : 38 + i * 9), y, dir, i ? CRM[3] : BONE, 7);
  }
  function fish(x, y, f, P, gold) {
    x = Math.round(x); y = Math.round(y);
    disc(x, y, 14, INK, 9); disc(x, y, 13, P[3], 8); disc(x, y - 2, 10, P[4], 4); R(x - 6, y + 4, 12, 2, P[2]);
    var t = x - f * 13;
    R(t - (f > 0 ? 7 : 0), y - 8, 7, 16, INK); R(t - (f > 0 ? 6 : -1), y - 7, 5, 5, P[4]); R(t - (f > 0 ? 6 : -1), y + 2, 5, 5, P[2]); R(t - (f > 0 ? 2 : 0), y - 2, 3, 4, P[3]);
    R(x + f * 6 - 2, y - 4, 5, 5, BONE); R(x + f * 7 - 1, y - 3, 2, 3, INK); R(x - f * 1, y - 10, 5, 3, P[2]);
    if (gold) { var s = Math.floor(clock * 2.5) % 3; R(x - 14 + s * 9, y - 14, 1, 5, GLD[6]); R(x - 16 + s * 9, y - 12, 5, 1, GLD[6]); }
  }
  function boot(x, y, a) {
    x = Math.round(x); y = Math.round(y);
    var w = reduced() ? 0 : Math.round(Math.sin(a) * 3);
    R(x - 6 + w, y - 13, 13, 18, INK); R(x - 5 + w, y - 12, 11, 17, WOD[3]); R(x - 5 + w, y - 12, 11, 3, WOD[5]); R(x - 7, y + 2, 21, 10, INK); R(x - 6, y + 3, 19, 6, WOD[3]); R(x - 6, y + 3, 19, 2, WOD[4]); R(x - 6, y + 9, 19, 2, STE[3]);
    R(x - 2 + w, y - 6, 5, 1, CRM[4]); R(x - 2 + w, y - 2, 5, 1, CRM[4]);
  }
  function room(x, y, w, h, tell, real, i) {
    var t = real ? clock : 0.4, mid = x + w / 2;
    R(x, y, w, h, MAG[0]); for (var k = 6; k < w; k += 14) R(x + k, y, 5, h - 30, MAG[1]);
    R(x, y + h - 30, w, 30, WOD[2]); R(x, y + h - 30, w, 2, WOD[4]); for (k = 6; k < 30; k += 8) R(x, y + h - 30 + k, w, 1, WOD[1]);
    /* chandelier */
    R(mid, y, 1, 12, GLD[3]); R(mid - 14, y + 12, 29, 3, GLD[4]); R(mid - 14, y + 15, 2, 4, GLD[5]); R(mid + 13, y + 15, 2, 4, GLD[5]); R(mid - 2, y + 15, 5, 5, GLD[3]); [-14, -6, 6, 13].forEach(function (p) { R(mid + p, y + 8, 2, 4, CRM[5]); R(mid + p, y + 5, 2, 3, '#E8B060'); });
    /* window, rain */
    R(x + 6, y + 24, 24, 30, WOD[4]); R(x + 8, y + 26, 20, 26, COB[1]); R(x + 17, y + 26, 2, 26, WOD[4]); R(x + 8, y + 38, 20, 2, WOD[4]); disc(x + 23, y + 31, 3, CRM[5]);
    for (k = 0; k < 7; k++) { var ry = (tell === 'rain' ? Math.floor(t * 34) : 9) + k * 11; R(x + 9 + (k * 7) % 18, y + 26 + ry % 23, 1, 3, COB[5]); }
    /* clock with a pendulum */
    var cx = x + w - 17, a = tell === 'clock' && !reduced() ? Math.round(Math.sin(t * 4.5) * 5) : tell === 'clock' ? (Math.floor(t * 1.2) % 2) * 8 - 4 : 3;
    box(cx - 8, y + 24, 16, 16, WOD); disc(cx, y + 32, 6, CRM[5]); R(cx, y + 28, 1, 5, INK); R(cx, y + 32, 4, 1, INK); R(cx - 5, y + 40, 10, 18, WOD[1]); line(cx, y + 40, cx + a, y + 52, GLD[4]); disc(cx + a, y + 54, 3, GLD[5]);
    /* table and candle */
    R(mid - 14, y + h - 30, 28, 4, WOD[5]); R(mid - 11, y + h - 26, 3, 14, WOD[3]); R(mid + 8, y + h - 26, 3, 14, WOD[3]);
    var fl = tell === 'flame' && !reduced() ? Math.floor(t * 6) % 4 : tell === 'flame' ? Math.floor(t * 2) % 2 * 2 : 0;
    var lean = [0, 3, 0, -3][fl], tall = [12, 17, 10, 15][fl], by = y + h - 41;
    c.globalAlpha = 0.14; disc(mid, by - 8, tell === 'flame' ? [15, 20, 13, 18][fl] : 15, '#FFC870'); c.globalAlpha = 1;
    R(mid - 3, by, 6, 11, CRM[5]); R(mid - 3, by, 2, 11, CRM[6]);
    R(mid - 3, by - tall * 0.6, 6, tall * 0.6, '#E8823A'); R(mid - 2 + lean / 2, by - tall * 0.85, 4, tall * 0.4, '#E8823A'); R(mid - 1 + lean, by - tall, 2, tall * 0.3, '#E8823A'); R(mid - 1, by - 6, 3, 5, '#FFE9B0');
    /* a cat */
    var cy = y + h - 9, bl = tell === 'cat' && t % 1.6 < 0.22, tail = tell === 'cat' ? Math.round(Math.sin(t * 3) * 4) : 1;
    R(x + 8, cy - 9, 15, 10, INK); R(x + 6, cy - 16, 11, 9, INK); R(x + 6, cy - 19, 3, 3, INK); R(x + 14, cy - 19, 3, 3, INK); line(x + 22, cy - 2, x + 28, cy - 8 + tail, INK, 2);
    if (!bl) { R(x + 8, cy - 13, 2, 2, '#E8C060'); R(x + 13, cy - 13, 2, 2, '#E8C060'); }
  }
  function book(x, y, w, h, kind) {
    var short = kind === 2 ? 5 : 0;
    y += short; h -= short;
    R(x - 1, y - 1, w + 2, h + 1, INK); R(x, y, w, h, MAG[2]); R(x, y, 3, h, MAG[4]); R(x + w - 3, y, 3, h, MAG[1]);
    var top = kind === 1 ? h - 9 : 4, low = kind === 1 ? h - 14 : h - 8;
    R(x, y + top, w, 2, GLD[4]); R(x, y + low, w, 2, GLD[4]); if (kind !== 1) R(x, y + low + 3, w, 1, GLD[2]); else R(x, y + top + 3, w, 1, GLD[2]);
    var mx = x + w / 2, my = y + Math.floor(h / 2) - 1;
    if (kind === 0) { disc(mx, my, 5, GLD[5]); disc(mx + 3, my - 1, 4, MAG[2]); }
    else if (kind === 3) { R(mx - 5, my - 2, 10, 5, BONE); if (clock % 2.2 < 0.25) R(mx - 5, my - 2, 10, 5, MAG[1]); else R(mx - 1, my - 2, 3, 5, INK); }
    else star(mx, my, GLD);
  }
  function door(VX, VY, k, kind, near) {
    var px = function (x) { return VX + (x - 180) * k; }, py = function (y) { return VY + (y - VY) * k; };
    var x0 = px(8), x1 = px(352), y0 = py(14), y1 = py(196);
    var hx0, hx1, hy0, hy1 = y1;
    if (kind === 'low') { hx0 = px(28); hx1 = px(332); hy0 = py(138); }
    else { var cx = 180 + (kind === 'l' ? -100 : kind === 'r' ? 100 : 0); hx0 = px(cx - 30); hx1 = px(cx + 30); hy0 = py(92); }
    var P = kind === 'low' ? WOD : VIO, far = k < 0.45;
    var fill = far ? P[2] : P[3];
    if (near) c.globalAlpha = 0.93;
    R(x0, y0, x1 - x0, hy0 - y0, fill); R(x0, hy0, hx0 - x0, hy1 - hy0, fill); R(hx1, hy0, x1 - hx1, hy1 - hy0, fill);
    /* planks, lintel, jambs */
    var i, s = Math.max(1, Math.round(2 * k));
    for (i = 1; i < 12; i++) { var gx = px(8 + i * 28.7); if (gx < hx0 || gx > hx1) R(gx, y0, 1, y1 - y0, P[1]); else R(gx, y0, 1, hy0 - y0, P[1]); }
    R(x0, y0, x1 - x0, s * 2, P[4]); R(x0, y0, s, y1 - y0, P[3]); R(x1 - s, y0, s, y1 - y0, P[0]);
    R(hx0 - s * 3, hy0 - s * 3, hx1 - hx0 + s * 6, s * 3, P[4]); R(hx0 - s * 3, hy0 - s * 3, hx1 - hx0 + s * 6, s, P[6]);
    R(hx0 - s * 3, hy0, s * 3, hy1 - hy0, P[4]); R(hx1, hy0, s * 3, hy1 - hy0, P[3]); R(hx0, hy0, hx1 - hx0, s, INK);
    /* the arrow painted on the lintel tells the move */
    if (k > 0.22) {
      var mx = (hx0 + hx1) / 2, my = hy0 - 16 * k;
      if (kind === 'low') arrow(mx, my, 'd', BONE, Math.max(3, Math.round(11 * k)));
      else { star(mx, my, GLD); R(hx1 - 8 * k, (hy0 + hy1) / 2, 4 * k, 5 * k, GLD[5]); }
    }
    c.globalAlpha = 1;
  }
  function stairs(x, y, rise) {
    var i;
    if (rise <= 0) { R(x - 34, y + 12, 68, 14, INK); box(x - 32, y + 14, 64, 8, WOD); R(x - 4, y + 16, 8, 3, GLD[4]); return; }
    R(x - 36, y - 26, 72, 56, INK);
    for (i = 0; i < 6; i++) { var w = 64 - i * 7; R(x - w / 2, y + 26 - i * 9 * rise, w, 6, VIO[Math.max(1, 5 - i)]); R(x - w / 2, y + 26 - i * 9 * rise, w, 1, VIO[6]); }
    box(x - 38, y - 30, 4, 60, GLD); box(x + 34, y - 30, 4, 60, GLD); box(x - 38, y - 34, 76, 4, GLD); candle(x - 46, y - 10, 1); candle(x + 46, y - 10, 2);
  }
  /* WAIT's traps quote every game before it */
  function bait(kind, side, u) {
    var x = side ? 74 : 286, y = 70;
    if (kind === 'key') { box(148, 56, 64, 42, STE); tx(label('z'), 180, 57, 32); tx('PRESS ' + label('z') + '!', 180, 104, 32, GLD[5]); }
    else if (kind === 'fish') { fish(x, 40 + u * 120, side ? 1 : -1, GLD, true); shadow(x, 186, 18); tx('CATCH IT!', x, 16, 16, GLD[5]); }
    else if (kind === 'lamp') { disc(x, y, 28, TEA[5]); disc(x, y, 22, '#0A1A20'); disc(x, y, 15, TEA[6]); tx('now now now', x, y + 34, 16, TEA[6]); }
    else if (kind === 'sign') { box(x - 52, y - 24, 104, 52, CRM); for (var i = 0; i < 5; i++) R(x - 36 + i * 13, y + 10, 5, 3, RED[3]); arrow(x + 34, y + 11, 'r', RED[3], 8); tx('sign here', x, y - 20, 16, PLM[1]); }
    else if (kind === 'run') { for (i = 0; i < 3; i++) arrow(x + (side ? -1 : 1) * i * 14 - (side ? -14 : 14), y, side ? 'l' : 'r', BONE, 11); tx('the stairs are open!', x, y + 20, 16, BONE); }
    else if (kind === 'door') { var k = 0.25 + u * 0.75; door(180, 62, k, 'low', false); tx('DUCK!', 180, 42, 32, RED[6]); }
    else { tx('time is up.', 180, 52, 32, BONE); tx('press any key to claim your prize', 180, 92, 16, GLD[5]); }
  }

  /* ── the frame ── */
  var shakeOn = false;
  function antenna(x, y, ok) {
    R(x - 7, y + 12, 15, 9, INK); R(x - 6, y + 13, 13, 7, ok ? RED[3] : STE[1]); R(x - 4, y + 15, 6, 3, ok ? BONE : STE[0]);
    if (ok) { line(x - 2, y + 11, x - 8, y + 1, STE[5]); line(x + 2, y + 11, x + 8, y + 1, STE[5]); R(x - 9, y - 1, 3, 3, GLD[5]); R(x + 7, y - 1, 3, 3, GLD[5]); }
    else { line(x - 2, y + 11, x - 6, y + 7, STE[3]); line(x - 6, y + 7, x - 10, y + 11, STE[3]); line(x + 2, y + 11, x + 4, y + 8, STE[3]); }
  }
  function paint() {
    var s = show, g = s.g, i;
    c = plate.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(backdrop(), 0, 0);
    /* marquee bulbs, a slow chase */
    for (i = 0; i < 16; i++) { var on = (i + (reduced() ? 0 : Math.floor(clock * 2))) % 4 === 0; R(SX + 6 + i * 23, SY - 14, 4, 4, on ? '#F4CE88' : GLD[1]); }
    c.save();
    c.translate(SX, SY);
    c.beginPath(); c.rect(0, 0, SW, SH); c.clip();
    var n = g ? g.n : 0, k = 0;
    if (g) {
      c.drawImage(booth(n), 0, 0);
      g.live = s.phase === 'play';
      DRAW[n](g);
    } else c.drawImage(booth(0), 0, 0);
    if (s.phase === 'open') k = reduced() ? (s.pf > OPEN_F / 2 ? 1 : 0) : s.pf / OPEN_F;
    else if (s.phase === 'shut') k = reduced() ? (s.pf > SHUT_F / 2 ? 0 : 1) : 1 - s.pf / SHUT_F;
    else if (s.phase === 'word' || s.phase === 'play' || s.phase === 'end') k = 1;
    if (s.phase === 'tally' || s.phase === 'dead' || s.phase === 'intro') k = 0;
    curtains(Math.max(0, Math.min(1, k)));
    valance();
    if (g && (s.phase === 'word' || s.phase === 'open')) {
      var word = GAMES[g.n].word(g.v), pop = s.phase === 'word' && s.pf < 5 && !reduced() ? (5 - s.pf) * 2 : 0;
      var bw = glyphs(word, 48, BONE).width + 26 + pop * 2, bx = 180 - bw / 2;
      R(bx, 74 - pop / 2, bw, 62 + pop, INK); R(bx + 2, 76 - pop / 2, bw - 4, 1, GLD[4]); R(bx + 2, 133 + pop / 2, bw - 4, 1, GLD[4]);
      tx(word, 180, 75, 48, g.n === 8 ? LILAC : BONE);
    } else if (g && s.phase === 'play') { R(146, 19, 68, 19, INK); R(146, 37, 68, 1, GLD[3]); tx(GAMES[g.n].word(g.v), 180, 19, 16, BONE); }
    if (s.phase === 'end') stamp(s);
    if (s.phase === 'intro') { R(0, 70, SW, 64, INK); tx('NINE CURTAINS!', 180, 72, 32, GLD[5]); tx('arrows and ' + label('z'), 180, 110, 16, LILAC); }
    if (s.phase === 'tally' || s.phase === 'dead') card(s);
    c.restore();
    /* fuse: the clock, burning down along the lip of the stage */
    if (g && s.phase === 'play' && g.n !== 0) {
      var left = Math.max(0, 1 - g.t / g.T), fx0 = SX + 20, fw = SW - 40, fy = SY + SH + 2;
      R(fx0 - 2, fy, fw + 4, 6, INK); R(fx0, fy + 2, fw * left, 2, CRM[4]); R(fx0 + fw * left - 3, fy - 2, 6, 8, '#E8823A'); R(fx0 + fw * left - 1, fy, 3, 4, '#FFE9B0');
    }

    /* the host */
    setPose(s.phase === 'end' ? (s.res === 'win' ? (s.g.n === 8 ? 'bow' : 'cheer') : (s.lives <= 0 ? 'shock' : 'shrug')) : s.phase === 'word' || s.phase === 'open' ? 'point' : s.phase === 'tally' ? 'cheer' : s.phase === 'dead' ? 'shock' : s.phase === 'intro' ? 'cheer' : 'idle');
    tenna(54, 248);

    /* antennas, counter */
    if (s.only < 0) for (i = 0; i < 4; i++) antenna(20 + i * 24, 6, i < s.lives);
    if (s.only < 0) {
      tx(s.i < 9 || s.phase === 'tally' ? 'curtain ' + Math.min(9, s.i + 1) + ' / 9' : 'encore ' + (s.i - 8), W - 10, 6, 16, BONE, 'r');
      tx('score ' + s.score, W - 110, 6, 16, GLD[5], 'r');
      if (s.g && s.g.s > 1) tx('speed ' + (1 + Math.round((s.g.s - 1) / 0.13)), 122, 6, 16, RED[5], 'l');
    } else tx('rank ' + RANKS[s.only].replace('–', '-'), W - 10, 6, 16, BONE, 'r');

    /* what he says */
    var say = s.line;
    if (s.only >= 0 && s.phase === 'end' && s.pf > 30) say = s.line + '\n' + label('z') + ' again  ·  esc leaves';
    if (say) {
      var ls = say.split('\n');
      for (i = 0; i < ls.length && i < 2; i++) tx(ls[i], SX + SW / 2, (ls.length > 1 ? 240 : 244) + i * 14, 16, i && s.only >= 0 ? LILAC : BONE);
    }
    for (i = 0; i < fx.length; i++) { var p = fx[i]; R(p.x, p.y, p.s, p.s, p.c); }
    c = null;
  }
  function stamp(s) {
    var u = Math.min(1, s.pf / 8), win = s.res === 'win', y = 80 - Math.round((1 - u) * 30), big = s.pf < 8 && !reduced() ? 4 : 0;
    var x = 300;
    disc(x, y, 34 + big, INK); disc(x, y, 31 + big, win ? GLD[4] : RED[3]); disc(x, y, 26 + big, win ? GLD[2] : RED[1]);
    if (win) { line(x - 15, y, x - 5, y + 11, BONE, 6); line(x - 5, y + 11, x + 14, y - 12, BONE, 6); }
    else { line(x - 13, y - 13, x + 10, y + 10, BONE, 6); line(x + 10, y - 13, x - 13, y + 10, BONE, 6); }
  }
  function card(s) {
    var i, dead = s.phase === 'dead';
    R(30, 30, 300, 130, INK); R(32, 32, 296, 126, GLD[2]); R(34, 34, 292, 122, '#0E0814');
    tx(dead ? 'OFF AIR' : 'THE SHOW!', 180, 36, 32, dead ? RED[5] : GLD[5]);
    for (i = 0; i < 9; i++) {
      var x = 58 + i * 30.5, m = s.marks[i];
      box(x - 11, 76, 22, 24, m === 1 ? GLD : m === 0 ? RED : STE);
      if (m === 1) star(x, 87, GLD); else if (m === 0) { line(x - 5, 82, x + 4, 92, BONE, 2); line(x + 4, 82, x - 5, 92, BONE, 2); }
      tx(RANKS[i].replace('–', '-'), x, 102, 16, CRM[4]);
    }
    var best = NEU.save ? NEU.save.flag('backstage_best') || 0 : 0;
    tx('score ' + s.score + (s.gold ? '  ·  golden fish ' + s.gold : '') + '  ·  best ' + best, 180, 118, 16, BONE);
    if (s.pf > 30) tx(label('z') + (dead ? '  again' : '  encore') + '        ↓  ' + (dead ? 'leave' : 'the stairs'), 180, 138, 16, LILAC);
  }
  function render() {
    if (!live || !ctx) return;
    paint();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(plate, 0, 0);
    var shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, W, H) : false;
    if (shook) ctx.drawImage(plate, 0, 0);
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, 1 / 60);
    if (shook) NEU.juice.end(ctx, shook);
    var gfx = NEU.gfx;
    if (!gfx) return;
    var stage = gfx.root('backstage'), tex = gfx.texture('backstage/frame', function () { return cv; });
    if (!stage.children.length) stage.addChild(new gfx.pixi.Sprite(tex));
    tex.source.update();
    gfx.present('backstage', cv);
  }

  /* ══ feedback ═══════════════════════════════════════════════════ */
  function sfx(n) { try { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); } catch (e) {} }
  function juice(tier, opts?) { if (NEU.juice && NEU.juice.hit) NEU.juice.hit(tier, opts); }
  function sparks(x, y, n, col) { if (NEU.juice && NEU.juice.burst) NEU.juice.burst(x, y, n, col, 150); }
  function react(e) {
    var g = show.g, x = e.x != null && e.n !== 'note' ? SX + e.x : SX + SW / 2, y = e.y != null ? SY + e.y : SY + 110;
    if (e.n === 'tick') sfx('tick');
    else if (e.n === 'good') { sfx('tick'); juice('small'); sparks(x, y, 8, GLD[5]); }
    else if (e.n === 'note') { sfx('tick'); juice('small'); sparks(SX + 116 + e.x * 64, SY + 130, 8, BONE); }
    else if (e.n === 'gold') { sfx('rise'); juice('medium'); sparks(x, y, 24, GLD[6]); }
    else if (e.n === 'bad' || e.n === 'warn') { sfx('locked'); juice('small'); }
    else if (e.n === 'splat') { juice('medium', { dy: 1 }); sparks(x, y, 12, TEA[5]); }
    else if (e.n === 'pass') { sfx('whoosh'); juice('small', { dy: 1 }); }
    else if (e.n === 'bait') sfx('whoosh');
    else if (e.n === 'shut') sfx('whoosh');
    else if (e.n === 'win') {
      if (g && g.n === 8) { g.won = 1; g.wonT = 0; sfx('rise'); juice('large'); sparks(SX + 284, SY + 140, 30, LILAC); }
      else { sfx('rise'); juice('medium', { dy: -1 }); sparks(SX + 300, SY + 80, 22, GLD[5]); }
    }
    else if (e.n === 'lose') { sfx('snap'); juice('large', { dx: -1, dy: 0 }); if (show.only < 0) sparks(20 + show.lives * 24, 16, 14, RED[5]); }
    else if (e.n === 'tally') { sfx('stinger'); juice('huge'); }
  }

  /* ══ scene ══════════════════════════════════════════════════════ */
  var auto = false;
  function fit() {
    if (!overlay) return;
    var k = Math.min(window.innerWidth / W, window.innerHeight / H), el = overlay.firstChild as any;
    el.style.width = Math.round(W * k) + 'px'; el.style.height = Math.round(H * k) + 'px';
  }
  function fixedStep() {
    if (!live) return;
    clock += 1 / 60;
    if (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) return;
    var p = keys, s = show;
    if (auto && s.phase === 'play') p = GAMES[s.g.n].bot(s.g);
    stepShow(s, p);
    keys.p = {};
    if (s.g && s.g.won) s.g.wonT++;
    while (s.ev.length) react(s.ev.shift());
    if (NEU.save && s.score > (NEU.save.flag('backstage_best') || 0) && s.only < 0) NEU.save.flag('backstage_best', s.score);
    if (s.leave) leave(s.leave);
  }
  function leave(to) {
    var from = show && show.only;
    close();
    if (from >= 0 || !NEU.engine || !NEU.engine.enter) return;
    NEU.engine.enter('g_hall', to === 'stairs' ? 'stage8' : 'hall');
  }
  function onKey(e) {
    if (!live) return;
    var routed = NEU.keys && NEU.keys.route ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    var k = routed.to, kk = k.length === 1 ? k.toLowerCase() : k, down = e.type === 'keydown';
    var n = kk === 'ArrowLeft' || kk === 'a' ? 'l' : kk === 'ArrowRight' || kk === 'd' ? 'r' : kk === 'ArrowUp' || kk === 'w' ? 'u' : kk === 'ArrowDown' || kk === 's' ? 'd' : kk === 'z' ? 'z' : '';
    if (k === 'Escape' && down) { e.preventDefault(); e.stopImmediatePropagation(); leave('hall'); return; }
    if (!n) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (routed.swallow) return;
    keys.h[n] = down ? 1 : 0;
    if (down && !e.repeat) keys.p[n] = 1;
  }
  function onBlur() { keys.h = {}; keys.p = {}; }
  function open(o?) {
    o = o || {};
    if (live) close();
    overlay = document.createElement('div');
    overlay.id = 'backstage';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#08080B;display:flex;align-items:center;justify-content:center';
    cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.cssText = 'image-rendering:pixelated';
    overlay.appendChild(cv); document.body.appendChild(overlay);
    plate = document.createElement('canvas'); plate.width = W; plate.height = H;
    ctx = cv.getContext('2d'); if (ctx) ctx.imageSmoothingEnabled = false;
    fit();
    show = newShow(o.seed || ((Date.now() & 0xffffff) || 1), o.only);
    live = true; clock = 0; pose = 'idle'; poseAt = 0; keys = { h: {}, p: {} }; auto = false;
    Object.keys(POSE).forEach(function (k) { sheet(POSE[k]); });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', fit);
    if (document.fonts && document.fonts.load) document.fonts.load('16px "Pixelify Sans"').then(function () { texts = {}; }, function () {});
    NEU.activeMinigame = 'backstage';
    if (NEU.kernel) NEU.kernel.push('backstage');
    render();
  }
  function close() {
    if (!live) return;
    live = false;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('resize', fit);
    if (NEU.gfx) NEU.gfx.release('backstage');
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    if (NEU.activeMinigame === 'backstage') NEU.activeMinigame = null;
    if (NEU.kernel && NEU.kernel.current() === 'backstage') NEU.kernel.pop();
  }

  NEU.backstage = { open: open, close: close, get running() { return live; } };
  if (NEU.kernel) NEU.kernel.register('backstage', {
    fixed: true, step: fixedStep, render: render, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'backstage' ? NEU.gfx.snapshot() : cv; },
    running: function () { return live; }
  });

  /* the shipped hall: an open exhibit is now its curtain */
  var npc = NEU.engineKinds && NEU.engineKinds.all && NEU.engineKinds.all.prizenpc;
  if (npc && !npc.__backstage) {
    var was = npc.fire;
    npc.__backstage = 1;
    npc.fire = function (e, sys) {
      var m = /^prize([0-8])$/.exec(e.v || '');
      if (m) { open({ only: +m[1] }); return; }
      was.call(npc, e, sys);
    };
  }

  /* ══ proof ══════════════════════════════════════════════════════ */
  function run(n, v, s, seed, bot, greedy?) {
    var g = makeGame(n, v, s, seed), res = null, gold = 0, i;
    while (!res && g.f < 900) {
      res = stepGame(g, bot(g, greedy));
      for (i = 0; i < g.ev.length; i++) if (g.ev[i].n === 'gold') gold++;
      g.ev.length = 0;
    }
    return { res: res, gold: gold, frames: g.f, why: g.why };
  }
  function proof() {
    var bad = [] as string[], n, v, s, k, o, runs = 0, golds = 0, goldTries = 0;
    var speeds = [1, 1.26, 1.7, 2.1];
    for (n = 0; n < 9; n++) for (v = 0; v < 4; v++) for (s = 0; s < speeds.length; s++) for (k = 1; k <= 8; k++) {
      var seed = k * 977 + v * 13 + n;
      o = run(n, v, speeds[s], seed, GAMES[n].bot); runs++;
      if (o.res !== 'win') bad.push(IDS[n] + ' v' + v + ' x' + speeds[s] + ' seed' + k + ' bot:' + o.res + '/' + o.why);
      /* doing nothing and mashing must both fail (WAIT is the opposite) */
      o = run(n, v, speeds[s], seed, none); runs++;
      if ((n === 8) !== (o.res === 'win')) bad.push(IDS[n] + ' v' + v + ' idle:' + o.res);
      o = run(n, v, speeds[s], seed, function (g) { var q = none(); if (g.f % 5 === 1) q.p.z = 1; return q; }); runs++;
      if (o.res === 'win' && n !== 4) bad.push(IDS[n] + ' v' + v + ' mash wins');
      if (n === 3) { o = run(n, v, speeds[s], seed, CATCH.bot, true); goldTries++; if (o.res === 'win' && o.gold) golds++; }
    }
    if (golds < goldTries * 0.8) bad.push('golden fish reachable only ' + golds + '/' + goldTries);
    /* the whole show: nine curtains to the stairs card, then the encore to 18 */
    var sh = newShow(12345), f = 0, at9 = 0, p;
    while (f++ < 30000 && sh.i < 18 && sh.phase !== 'dead') {
      p = sh.phase === 'play' ? GAMES[sh.g.n].bot(sh.g) : none();
      if (sh.phase === 'tally' && sh.pf > 45) { at9 = f; p.p.z = 1; }
      stepShow(sh, p); sh.ev.length = 0;
    }
    if (!at9 || sh.i < 18 || sh.lives !== 4) bad.push('show: i=' + sh.i + ' lives=' + sh.lives + ' tally=' + at9);
    return {
      ok: !bad.length,
      note: bad.length ? bad.slice(0, 8).join('; ') + ' (' + bad.length + ' bad)'
        : runs + ' runs: a delayed bot wins all nine games, 4 variants, x1-x2.1; idle and mash lose; golden fish ' + golds + '/' + goldTries + '; show reaches the stairs in ' + Math.round(at9 / 60) + 's and encore 9'
    };
  }

  NEU.remakes.backstage = {
    title: 'backstage: nine curtains, five seconds',
    start: function () { open(); },
    proof: proof,
    /* test hooks: the bot's next move, and self-play for screenshots */
    state: function () {
      if (!show) return null;
      var g = show.g, hint = live && show.phase === 'play' ? GAMES[g.n].bot(Object.assign({}, g, { f: 324 })) : null;
      return { live: live, phase: show.phase, i: show.i, id: g ? IDS[g.n] : '', v: g ? g.v : 0, t: g ? Math.round(g.t) : 0, lives: show.lives, score: show.score, line: show.line, why: g ? g.why : '', hint: hint };
    },
    auto: function (on) { auto = !!on; },
    jump: function (i, v?) { if (!show) return; show.i = i; show.seen[gameAt(show, i)] = v || 0; show.lives = 4; curtain(show); }
  };
})();
