/* look-yard.js — the art of x_yard (rooms-yard.js): a lab far wider than the
   screen, half buried in a dead savanna. The ground and the facade are baked
   once, with the sky left as a hole; behind it a storm and far towers move on
   their own planes, in front of it the machine lives: door, lamps, cranes,
   steam, searchlights. Bright saturated pixels shine by themselves (light.ts). */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.labArt;
  if (!KK || !KK.kind || !A) return;
  var view = A.view, mk = A.mk, ctx = A.ctx, rect = A.rect, hash = A.hash, limb = A.limb, disc = A.disc, reduced = A.reduced;
  var T = 16;
  function yard() { return NEU.yard; }
  var baked: any = {};
  function once(key, w, h, paint) {
    var c = baked[key], g;
    if (c) return c;
    c = mk(w, h); g = ctx(c);
    if (!g) return null;
    paint(g, rect(g));
    return (baked[key] = c);
  }

  var W = 168 * T, H = 70 * T, GY = 46 * T, CX = 112 * T + 8;
  var VOID = '#05040A', STEEL = '#1B1929', PLATE = '#262337', EDGE = '#565174', LIP = '#8A86A8', BONE = '#C9C1AE';
  var WARM = '#FFB040', CYAN = '#40E0FF', RED = '#FF2A2A', VIO = '#B06CFF';
  /* the roofline: [x0, x1, top] in px. Low in the west where you come in, tallest over the door */
  var MASS = [
    [0, 190, 640], [190, 400, 586], [400, 700, 520], [700, 830, 556], [830, 1150, 470],
    [1150, 1330, 388], [1330, 1490, 430], [1470, 2130, 330], [1540, 2060, 244], [1620, 1980, 170],
    [1700, 1900, 104], [1762, 1838, 60], [2130, 2300, 420], [2300, 2470, 500], [2470, 2688, 560]
  ];
  var STACKS = [[905, 300, 44], [975, 356, 36], [2236, 236, 50], [2318, 320, 38]];   /* [x, top, width] */
  /* aviation lamps, in the order they blink */
  var REDS = [[470, 418], [927, 298], [993, 354], [1240, 340], [1582, 242], [1800, 6], [2018, 242], [2261, 234], [2337, 318], [2560, 556]];
  var CRANES = [{ x: 1090, y: 396, w: 330, every: 9 }, { x: 2140, y: 392, w: 300, every: 12 }];

  /* ── the facade ───────────────────────────────────────────────── */
  function block(R, x0, x1, top, k) {
    var x, y, w = x1 - x0, h = GY - top;
    R(x0, top, w, h, k & 1 ? STEEL : '#211F31');
    /* plates: courses 32 px tall, seams staggered */
    for (y = top + 32; y < GY; y += 32) { R(x0, y, w, 2, VOID); R(x0, y + 2, w, 1, '#2A2740'); }
    for (y = top; y < GY; y += 32) for (x = x0 + 24 + ((y / 32) & 1) * 40; x < x1 - 8; x += 80) R(x, y + 3, 1, 28, VOID);
    /* the parapet: a lit lip and teeth */
    R(x0, top, w, 2, LIP); R(x0, top + 2, w, 6, PLATE); R(x0, top + 8, w, 2, VOID);
    for (x = x0 + 4; x < x1 - 8; x += 20) { R(x, top - 4, 9, 4, PLATE); R(x, top - 4, 9, 1, EDGE); }
    R(x0, top, 2, h, EDGE); R(x1 - 4, top, 4, h, VOID);
    /* ribs */
    for (x = x0 + 40; x < x1 - 20; x += 96) {
      R(x, top + 10, 12, h - 10, '#100E19'); R(x, top + 10, 2, h - 10, EDGE); R(x + 10, top + 10, 2, h - 10, VOID);
      for (y = top + 24; y < GY - 8; y += 48) { R(x + 4, y, 4, 4, LIP); R(x + 5, y + 1, 2, 2, VOID); }
    }
    /* rows of tiny windows, most of them dark */
    for (y = top + 18; y < GY - 60; y += 24) {
      if (hash(x0, y, 1) < 0.3) continue;
      for (x = x0 + 10; x < x1 - 10; x += 7) {
        if (hash(x >> 5, y, 2) < 0.45) continue;
        var q = hash(x, y, 3);
        R(x, y, 3, 4, VOID);
        if (q > 0.66) R(x, y, 3, 3, q > 0.94 ? CYAN : q > 0.76 ? WARM : '#B07428');
      }
    }
  }
  /* a stepped black buttress, its foot spread on the ground */
  function buttress(R, x, top, w) {
    var y, i = 0, n = Math.max(1, Math.floor((GY - top) / 40));
    for (y = top; y < GY; y += 40, i++) {
      var ww = w + Math.round(i * i * 24 / (n * n)) * 2, h = Math.min(40, GY - y), x0 = x - (ww >> 1);
      R(x0 + 6, y + 4, ww, h, VOID);   /* its shadow */
      R(x0, y, ww, h, '#0E0D16'); R(x0, y, ww, 2, LIP); R(x0, y + 2, 2, h - 2, EDGE); R(x0 + ww - 5, y + 2, 5, h - 2, VOID);
      R(x0 + (ww >> 1) - 2, y + 10, 4, h - 14, VOID);
    }
  }
  function stack(R, x, top, w) {
    var y, h = GY - top;
    R(x, top, w, h, '#191724'); R(x, top, 5, h, EDGE); R(x + 5, top, 6, h, PLATE); R(x + w - 10, top, 10, h, VOID);
    for (y = top + 30; y < GY; y += 56) { R(x - 3, y, w + 6, 7, '#0C0B13'); R(x - 3, y, w + 6, 2, LIP); }
    R(x - 4, top - 2, w + 8, 8, PLATE); R(x - 4, top - 2, w + 8, 2, LIP); R(x + 4, top, w - 8, 4, VOID);
  }
  function lattice(R, x0, y0, x1, h) {
    var x;
    R(x0, y0, x1 - x0, 3, EDGE); R(x0, y0 + h, x1 - x0, 3, PLATE); R(x0, y0, x1 - x0, 1, LIP);
    for (x = x0; x < x1 - h; x += h) { limb(R, x, y0 + 2, x + h, y0 + h, 2, PLATE); limb(R, x + h, y0 + 2, x, y0 + h, 2, '#100E19'); R(x, y0, 3, h, EDGE); }
  }
  /* a cable as thick as a hut: a ringed tube along a path */
  function tube(R, x, y0, y1, w) {
    var y, h = y1 - y0;
    R(x + 8, y0 + 8, w, h, 'rgba(0,0,0,0.55)');
    R(x, y0, w, h, VOID); R(x + 2, y0, w - 4, h, '#201D2E'); R(x + 6, y0, 8, h, '#35314A'); R(x + 8, y0, 2, h, LIP); R(x + w - 14, y0, 12, h, '#12101C');
    for (y = y0 + 20; y < y1 - 10; y += 46) {
      R(x - 3, y, w + 6, 10, VOID); R(x - 2, y + 1, w + 4, 7, '#2E2A40'); R(x - 2, y + 1, w + 4, 2, LIP);
      for (var k = 4; k < w - 4; k += 10) R(x + k, y + 4, 3, 2, VOID);
    }
    disc(R, x + w / 2, y1, w / 2 + 4, 9, VOID); disc(R, x + w / 2, y1 - 3, w / 2 + 2, 8, '#2E2A40'); disc(R, x + w / 2, y1 - 4, w / 2 - 6, 5, '#12101C');
  }

  function facade(g, R) {
    var i, x, y, k;
    for (i = 0; i < MASS.length; i++) block(R, MASS[i][0], MASS[i][1], MASS[i][2], i);
    /* spire and its mast */
    R(1796, 8, 8, 56, PLATE); R(1796, 8, 2, 56, LIP); for (y = 16; y < 60; y += 12) R(1784, y, 32, 2, EDGE);
    for (i = 0; i < STACKS.length; i++) stack(R, STACKS[i][0], STACKS[i][1], STACKS[i][2]);
    /* the dish on the west wing */
    limb(R, 470, 524, 470, 470, 8, PLATE); limb(R, 440, 522, 470, 484, 4, EDGE);
    disc(R, 470, 462, 58, 40, VOID); disc(R, 470, 462, 54, 36, '#2A2740'); disc(R, 478, 468, 46, 28, '#1A1826'); disc(R, 484, 472, 30, 17, '#110F1A');
    for (i = -40; i <= 40; i += 20) limb(R, 470 + i, 440, 470 + i * 0.2, 466, 1, EDGE);
    limb(R, 470, 462, 470, 420, 3, LIP);
    for (i = 0; i < CRANES.length; i++) {
      var c = CRANES[i];
      lattice(R, c.x, c.y, c.x + c.w, 16);
      for (k = 0; k < 2; k++) { x = k ? c.x + c.w - 8 : c.x; R(x, c.y + 16, 8, GY - c.y - 16, '#100E19'); R(x, c.y + 16, 2, GY - c.y - 16, EDGE); }
    }
    /* patrol rails */
    for (i = 0; i < 2; i++) { x = i ? 2030 : 330; var w = i ? 620 : 1040; R(x, 668, w, 2, LIP); R(x, 670, w, 3, VOID); for (k = x; k < x + w; k += 34) R(k, 666, 3, 8, EDGE); }
    /* buttresses, stepping taller toward the door */
    [[150, 620], [380, 560], [640, 540], [830, 500], [1150, 420], [1400, 440], [1500, 360], [1652, 300], [1948, 300], [2100, 360], [2180, 440], [2460, 520], [2640, 580]]
      .forEach(function (b) { buttress(R, b[0], b[1], 34); });
    /* the core: a recess above the door, violet far inside */
    R(CX - 92, 190, 184, 280, VOID);
    var IN = ['#120A26', '#1D0F3E', '#2E1668', '#4A2496'];
    for (i = 0; i < 4; i++) R(CX - 76 + i * 14, 206 + i * 22, 152 - i * 28, 248 - i * 36, IN[i]);
    for (y = 214; y < 450; y += 30) { R(CX - 92, y, 184, 4, VOID); R(CX - 92, y, 184, 1, EDGE); }
    for (x = CX - 92; x <= CX + 88; x += 44) { R(x, 190, 5, 280, VOID); R(x, 190, 1, 280, EDGE); }
    R(CX - 98, 182, 196, 8, PLATE); R(CX - 98, 182, 196, 2, LIP);
    /* trunks that leave the walls and run off into the west */
    [[0, 662, 330, 26], [1180, 640, 330, 30], [2130, 646, 558, 28]].forEach(function (t) {
      R(t[0], t[1], t[2], t[3], VOID); R(t[0], t[1] + 2, t[2], t[3] - 6, '#201D2E'); R(t[0], t[1] + 5, t[2], 3, '#46425E');
      for (x = t[0] + 30; x < t[0] + t[2]; x += 70) { R(x, t[1] - 3, 10, t[3] + 6, '#2E2A40'); R(x, t[1] - 3, 10, 2, LIP); }
    });
    /* half buried: the savanna has crept up its flanks */
    for (x = 0; x < W; x += 4) {
      var far = Math.max(0, Math.abs(x - CX) - 260) / 1500;
      var d = Math.round((far * far * 40 + far * 24) * (0.7 + 0.3 * Math.sin(x / 130) + 0.14 * Math.sin(x / 31)) / 4) * 4;
      if (d <= 0) continue;
      R(x, GY - d, 4, d, '#2A1F18'); R(x, GY - d, 4, 3, '#6A5236'); R(x, GY - d + 3, 4, 4, '#3E2E20');
      for (y = GY - d + 14; y < GY - 4; y += 18) if (hash(x >> 4, y, 8) > 0.35) R(x, y + Math.round(Math.sin(x / 47 + y) * 3), 4, 2, '#4A3624');
      if (hash(x, 1, 8) > 0.8) { R(x, GY - d - 5, 1, 5, '#8A7040'); R(x + 2, GY - d - 3, 1, 3, '#66522E'); }
      if (d > 24 && hash(x, 2, 8) > 0.82) { y = GY - 8 - (hash(x, 3, 8) * (d - 20) | 0); R(x, y, 7, 4, '#3A2E26'); R(x, y, 7, 1, '#5C4A38'); R(x + 9, y + 1, 1, 4, '#6A5434'); R(x + 11, y + 2, 1, 3, '#6A5434'); }
      if (d > 30 && hash(x, 4, 8) > 0.985) { y = GY - 10 - (hash(x, 5, 8) * (d - 24) | 0); R(x, y, 16, 2, BONE); R(x - 1, y - 1, 3, 4, BONE); R(x + 15, y - 1, 3, 4, BONE); }
    }
    /* the hangar mouth's frame: jambs, teeth, a lintel a cathedral would be proud of */
    var dw = yard().DOOR.w, dh = yard().DOOR.h, x0 = CX - dw / 2, y0 = GY - dh;
    R(x0 - 30, y0 - 26, dw + 60, dh + 26, VOID);
    for (i = 0; i < 3; i++) { R(x0 - 28 + i * 9, y0 - 24 + i * 8, 7, dh + 24 - i * 8, PLATE); R(x0 - 28 + i * 9, y0 - 24 + i * 8, 1, dh + 24 - i * 8, LIP); R(x0 + dw + 21 - i * 9, y0 - 24 + i * 8, 7, dh + 24 - i * 8, PLATE); R(x0 + dw + 21 - i * 9, y0 - 24 + i * 8, 1, dh + 24 - i * 8, EDGE); }
    R(x0 - 34, y0 - 30, dw + 68, 12, '#2A2740'); R(x0 - 34, y0 - 30, dw + 68, 2, BONE);
    for (x = x0 - 24; x < x0 + dw + 20; x += 16) { R(x, y0 - 16, 7, 8, VOID); R(x + 2, y0 - 14, 3, 3, '#8A5A20'); }
  }

  /* ── the ground ───────────────────────────────────────────────── */
  function tuft(R, x, y, s) {
    var c = hash(x, y, 4) > 0.5 ? '#8A7040' : '#66522E';
    R(x, y - s, 1, s, c); R(x - 2, y - s + 2, 1, s - 2, c); R(x + 2, y - s + 3, 1, s - 3, c); R(x - 3, y, 7, 1, '#100C0A');
  }
  function bones(R, x, y, i) {
    R(x, y, 14, 2, BONE); R(x - 2, y - 1, 3, 4, BONE); R(x + 13, y - 1, 3, 4, BONE); R(x, y + 2, 14, 1, VOID);
    if (i & 1) { for (var k = 0; k < 4; k++) { R(x + 2 + k * 5, y - 9, 2, 7, '#A9A292'); R(x + 1 + k * 5, y - 10, 2, 2, BONE); } }
    else { disc(R, x + 22, y - 3, 5, 4, BONE); R(x + 20, y - 4, 2, 2, VOID); R(x + 24, y - 4, 2, 2, VOID); R(x + 17, y - 9, 2, 5, BONE); R(x + 26, y - 9, 2, 5, BONE); }
  }
  /* a clay chimney; a pipe has gone through it */
  function mound(R, x, y, h, pipe) {
    var i;
    for (i = 0; i < h; i += 2) {
      var w = Math.round((3 + (i / h) * 13 + Math.sin(i / 7) * 2));
      R(x - w, y - h + i, w * 2, 2, '#4A2A1C'); R(x - w, y - h + i, Math.ceil(w * 0.5), 2, '#6E422A'); R(x + w - 5, y - h + i, 5, 2, '#2A1812');
    }
    for (i = 0; i < 6; i++) R(x - 8 + (hash(x, i, 6) * 16 | 0), y - (hash(y, i, 6) * h * 0.6 | 0), 2, 2, '#140C08');
    if (pipe) { R(x - 22, y - (h >> 1), 44, 8, VOID); R(x - 21, y - (h >> 1) + 1, 42, 5, '#35314A'); R(x - 21, y - (h >> 1) + 1, 42, 1, LIP); R(x + 15, y - (h >> 1) - 2, 4, 12, EDGE); R(x + 24, y - (h >> 1) + 8, 2, 7, CYAN); }
  }
  /* what is left of an old walking machine */
  function wreck(R, x, y, i) {
    R(x - 24, y + 2, 52, 5, 'rgba(0,0,0,0.5)');
    limb(R, x - 6, y - 14, x - 26, y - 2, 6, '#2A2533'); limb(R, x - 26, y - 2, x - 22, y + 4, 4, '#3A3040');
    limb(R, x + 8, y - 16, x + 26, y - 26, 5, '#2A2533'); limb(R, x + 26, y - 26, x + 22, y - 36, 3, '#1D1A26');
    disc(R, x, y - 12, 18, 14, VOID); disc(R, x, y - 13, 16, 12, '#332C3A'); disc(R, x - 3, y - 17, 9, 6, '#4A404E');
    R(x - 10, y - 14, 20, 3, VOID); R(x - 8, y - 13, 4, 1, i & 1 ? '#7A1414' : '#1C1420');
    R(x - 14, y - 6, 8, 3, '#5A3420'); R(x + 5, y - 22, 6, 4, '#5A3420'); R(x + 8, y - 4, 6, 2, LIP);
  }
  /* a split cargo hull, on its side */
  function hulk(R, x, y, i) {
    R(x - 22, y - 2, 48, 5, 'rgba(0,0,0,0.5)');
    R(x - 22, y - 24, 42, 24, VOID); R(x - 21, y - 23, 40, 22, '#3A2620'); R(x - 21, y - 23, 40, 3, '#6E422A');
    for (var k = -15; k < 17; k += 8) R(x + k, y - 19, 3, 17, '#261814');
    limb(R, x - 4 + (i & 3) * 3, y - 24, x + 6, y - 2, 3, VOID); R(x + 19, y - 18, 5, 14, '#1D1A26');
  }
  /* a thrown track and its wheels */
  function tread(R, x, y, i) {
    var k;
    R(x - 24, y - 10, 48, 12, VOID);
    for (k = -22; k < 22; k += 6) { R(x + k, y - 9, 4, 3, EDGE); R(x + k, y - 1, 4, 2, PLATE); }
    for (k = -14; k <= 14; k += 14) { disc(R, x + k, y - 5, 6, 5, '#2A2533'); disc(R, x + k, y - 5, 2, 2, LIP); }
    limb(R, x + 20, y - 9, x + 24 + (i & 1) * 4, y - 22, 3, PLATE);
  }
  /* a chain fence the building leaned on */
  function fence(R, x0, y0, x1, y1) {
    var y, i = 0;
    R(x0, y0, x1 - x0, y1 - y0, '#141014');
    for (y = y0 + 6; y < y1; y += 26, i++) {
      var lean = (hash(x0, i, 9) * 22 | 0) - 11;
      limb(R, x0 + 6, y + 18, x0 + 14 + lean, y - 2, 3, EDGE); limb(R, x1 - 12, y + 20, x1 - 6 + lean, y + 2, 3, PLATE);
      for (var k = 0; k < 3; k++) { limb(R, x0 + 8, y + k * 7, x1 - 8, y + 10 + k * 5 + lean / 3, 1, '#4A4658'); limb(R, x1 - 8, y + k * 7, x0 + 8, y + 8 + k * 6, 1, '#35303E'); }
      R(x0 + 14 + lean, y - 4, 3, 3, RED);
    }
  }

  function ground(g, R) {
    var room = NEU.engine.api.room, x, y, i;
    R(0, GY, W, H - GY, '#1A1413');
    /* patches of dead earth */
    for (i = 0; i < 2600; i++) {
      x = hash(i, 1, 21) * W | 0; y = GY + (hash(i, 2, 21) * (H - GY) | 0);
      var w = 6 + (hash(i, 3, 21) * 30 | 0), c = ['#221A16', '#2B2119', '#141010', '#1F1718'][i & 3];
      R(x & ~1, y & ~1, w, 3, c); R((x & ~1) + 3, (y & ~1) + 3, w - 6, 2, c);
    }
    for (i = 0; i < 260; i++) {   /* cracks */
      x = hash(i, 1, 22) * W | 0; y = GY + 20 + (hash(i, 2, 22) * (H - GY - 40) | 0);
      for (var k = 0; k < 8; k++) { R(x, y, 4, 1, '#0B0808'); x += 4; y += (hash(i, k, 23) * 5 | 0) - 2; }
    }
    /* the steel apron at the door, and the old road of rails into it */
    for (y = GY; y < GY + 112; y += 16) for (x = CX - 136; x < CX + 136; x += 32) {
      var edge = Math.abs(x + 16 - CX) / 136 + (y - GY) / 112;
      if (hash(x, y, 24) < edge - 0.55) continue;
      R(x, y, 31, 15, '#1C1B2A'); R(x, y, 31, 1, '#3A3852'); R(x + 3, y + 3, 2, 2, EDGE); R(x + 26, y + 3, 2, 2, EDGE);
    }
    for (y = GY; y < H; y += 9) R(CX - 34, y, 68, 3, '#241A14');
    R(CX - 28, GY, 3, H - GY, '#6E6A78'); R(CX + 25, GY, 3, H - GY, '#6E6A78'); R(CX - 28, GY, 1, H - GY, '#A9A4B6');
    /* the walls you cannot pass: rubble wherever the map says rock */
    var B = yard().BLOCKS;
    for (var ty = 46; ty < 70; ty++) for (var tx = 0; tx < 168; tx++) {
      if (room.grid[ty].charAt(tx) !== '#') continue;
      if (B.some(function (b) { return tx >= b[0] && tx <= b[2] && ty >= b[1] && ty <= b[3]; })) continue;
      x = tx * T; y = ty * T;
      R(x, y, T, T, '#0D0A0C');
      if (ty > 46 && room.grid[ty - 1].charAt(tx) !== '#') { R(x, y, T, 2, '#4C3A26'); R(x + 3, y - 2, 7, 3, '#34281C'); }
      if (hash(tx, ty, 25) > 0.55) { R(x + 2, y + 4, 11, 7, '#181214'); R(x + 2, y + 4, 11, 1, '#2E2420'); }
    }
    /* the north rows have the facade behind them: a shadow at its foot */
    R(0, GY, W, 5, 'rgba(0,0,0,0.55)'); R(0, GY + 5, W, 4, 'rgba(0,0,0,0.3)');
    /* dry grass, bones */
    for (i = 0; i < 1500; i++) {
      x = hash(i, 1, 26) * W | 0; y = GY + 14 + (hash(i, 2, 26) * (H - GY - 18) | 0);
      if (Math.abs(x - CX) < 130 && y < GY + 110) continue;
      tuft(R, x, y, 4 + (hash(i, 3, 26) * 6 | 0));
      if (i % 3 === 0) tuft(R, x + 5, y + 2, 4);
    }
    [[90, 980], [330, 790], [610, 1010], [900, 770], [1190, 1000], [1500, 960], [1990, 780], [2250, 990], [2500, 800], [520, 1085]].forEach(function (p, n) { bones(R, p[0], p[1], n); });
    /* what closes the way, drawn over its own tiles */
    B.forEach(function (b, n) {
      var x0 = b[0] * T, y0 = b[1] * T, x1 = (b[2] + 1) * T, y1 = (b[3] + 1) * T, yy;
      if (b[4] === 'trunk') { tube(R, x0 + 2, GY - 70, y1 - 8, x1 - x0 - 4); R(x0 - 2, GY - 80, x1 - x0 + 4, 14, PLATE); R(x0 - 2, GY - 80, x1 - x0 + 4, 2, LIP); return; }
      R(x0 + 2, y0 + 4, x1 - x0 - 4, y1 - y0 - 4, '#0E0B0E');
      if (b[4] === 'fence') { fence(R, x0, y0, x1, Math.min(H, y1)); return; }
      for (yy = y0 + 26, x = 0; yy <= y1; yy += b[4] === 'wreck' ? 34 : 26, x++) {
        var mid = ((x0 + x1) >> 1) + (hash(n, x, 12) * 16 | 0) - 8;
        if (b[4] === 'wreck') (x % 3 === 1 ? hulk : x % 3 === 2 ? tread : wreck)(R, mid, Math.min(yy + 4, y1 - 4), n + x);
        else { mound(R, x0 + 14 + (x & 1 ? 8 : 0), yy, 34, x & 1); mound(R, x1 - 14 - (x & 1 ? 6 : 0), yy - 10, 26, false); }
      }
    });
    /* loose pieces beside the path: scenery, never in the way */
    [[240, 1105], [1330, 1108], [2060, 1108], [2420, 1070]].forEach(function (p, n) { mound(R, p[0], p[1], 40, n & 1); });
    wreck(R, 40 * T, 1104, 1); wreck(R, 162 * T, 63 * T, 0); wreck(R, 140 * T, 49 * T, 1); wreck(R, 76 * T + 20, 68 * T + 10, 1);
    /* the pass you came out of: the mound's own clay */
    for (i = 0; i < 7; i++) mound(R, 6 + (i & 1) * 8, GY - 4 + i * 4 + (i > 2 ? 40 : -4) + i * (i > 2 ? 34 : 0), i > 2 ? 44 : 30, false);
    /* the seam between two buttresses (tile 150) and the room behind it */
    var sx = 150 * T;
    R(sx - 3, 41 * T - 8, T + 6, 5 * T + 8, VOID); R(sx, 41 * T, T, 5 * T, '#1A1520'); R(sx - 3, 41 * T - 8, 2, 5 * T + 8, EDGE);
    R(147 * T - 4, 38 * T - 6, 7 * T + 8, 3 * T + 8, VOID); R(147 * T, 38 * T, 7 * T, 3 * T, '#221A1C'); R(147 * T, 38 * T, 7 * T, 6, '#0E0B10');
    R(152 * T, 39 * T + 4, 22, 10, '#4A1F2A'); R(152 * T, 39 * T + 4, 7, 10, BONE); R(150 * T + 2, 39 * T + 6, 4, 6, '#8A5A20');
    R(sx + 3, 45 * T + 2, 10, 2, '#4C3A26');
    /* the door's mouth: a dark throat up into the hall */
    R(111 * T, 44 * T, 3 * T, 2 * T, '#1C1430'); R(111 * T + 6, 44 * T, 3 * T - 12, 2 * T, '#2E1668');
  }

  function bake() {
    return once('yard', W, H, function (g, R) {
      facade(g, R);
      ground(g, R);
    });
  }

  /* ── behind it: sky, storm, the far towers ────────────────────── */
  function cloudStrip() {
    return once('cloud', 1024, 220, function (g, R) {
      for (var i = 0; i < 90; i++) {
        var x = hash(i, 1, 31) * 960 | 0, y = 30 + (hash(i, 2, 31) * 150 | 0), rx = 24 + (hash(i, 3, 31) * 46 | 0), ry = 7 + (hash(i, 4, 31) * 14 | 0);
        disc(R, x, y, rx, ry, '#1A1434'); disc(R, x - 3, y - 3, rx - 8, Math.max(3, ry - 4), '#241C46');
      }
    });
  }
  function towerStrip() {
    return once('towers', 900, 300, function (g, R) {
      var i, x = 10, y;
      for (i = 0; x < 880; i++) {
        var w = 14 + (hash(i, 1, 33) * 40 | 0), h = 60 + (hash(i, 2, 33) * 200 | 0), top = 300 - h;
        R(x, top, w, h, '#100C22'); R(x, top, 1, h, '#2E2650'); R(x + 3, top - 8, w - 6, 8, '#100C22'); R(x + (w >> 1), top - 26, 1, 20, '#2E2650');
        for (y = top + 8; y < 290; y += 11) if (hash(i, y, 34) > 0.68) R(x + 4 + (hash(y, i, 35) * (w - 9) | 0), y, 2, 1, hash(y, i, 36) > 0.6 ? VIO : '#8A5A20');
        x += w + 6 + (hash(i, 3, 33) * 60 | 0);
      }
    });
  }
  function sky(v, t, camY) {
    var still = reduced(), x, i, x0 = Math.max(0, v.cx - v.w / 2 - 8) | 0, w = (v.w + 16) | 0;
    if (camY > 700) return;
    [[0, '#08071A'], [200, '#0E0B26'], [330, '#171136'], [430, '#221848'], [520, '#2E1E54']].forEach(function (b, n, all) {
      var y1 = all[n + 1] ? (all[n + 1][0] as number) : 760;
      v.R(x0, b[0], w, y1 - (b[0] as number), b[1]);
      if (n) for (x = x0 & ~7; x < x0 + w; x += 8) v.R(x, (b[0] as number) - 2, 4, 2, b[1]);
    });
    /* lightning: rare, one stroke, never with reduced motion */
    var beat = (t / 7000 | 0), flash = !still && t % 7000 < 150;
    var cl = cloudStrip(), tw = towerStrip(), off;
    if (cl) { off = ((v.cx * 0.6 + (still ? 0 : t / 240)) % 1024 + 1024) % 1024; for (i = -1; i < 4; i++) v.I(cl, Math.round(off + i * 1024 - 1024 + (v.cx * 0.4 % 1024)), Math.round(camY * 0.45) + 20); }
    if (flash) {
      var lx = Math.round(v.cx - v.w / 2 + 40 + hash(beat, 1, 37) * (v.w - 80)), ly = Math.round(camY) + 8;
      for (i = 0; i < 9; i++) { var nx = lx + Math.round((hash(beat, i, 38) - 0.5) * 24); limb(v.R, lx, ly, nx, ly + 16, i < 4 ? 3 : 2, '#D9CCFF'); lx = nx; ly += 16; }
    }
    /* towers, far behind: they slide slower than the wall in front */
    if (tw) { off = v.cx * 0.7; var k0 = Math.floor((x0 - off) / 900); for (i = k0; i * 900 + off < x0 + w; i++) v.I(tw, Math.round(i * 900 + off), 280 + Math.round(camY * 0.12)); }
  }

  /* ── what moves on it ─────────────────────────────────────────── */
  function steam(v, t) {
    var still = reduced(), i, k;
    STACKS.forEach(function (s, n) {
      var cx = s[0] + s[2] / 2;
      if (Math.abs(cx - v.cx) > v.w) return;
      for (i = 0; i < 6; i++) {
        k = still ? i * 14 : ((t / 110) + i * 16 + n * 7) % 96 | 0;
        var r = 4 + (k >> 3), x = cx + Math.round(Math.sin(k / 14 + i) * 4) + (k >> 2), y = s[1] - 6 - k, c = k < 34 ? '#565272' : k < 66 ? '#3C3956' : '#2A2842';
        disc(v.R, x, y, r, Math.max(2, r >> 1), c); v.R(x - 2, y - (r >> 1) - 2, r, 2, c);
      }
    });
  }
  function cargo() {
    return once('cargo', 76, 50, function (g, R) {
      disc(R, 38, 26, 30, 17, VOID); disc(R, 38, 25, 28, 15, '#2E2A40'); disc(R, 34, 20, 18, 8, '#46425E');
      R(14, 28, 48, 4, VOID); R(20, 29, 8, 2, RED); R(48, 29, 8, 2, RED);
      limb(R, 10, 24, 2, 46, 5, '#24202F'); limb(R, 66, 24, 74, 44, 5, '#24202F'); R(30, 6, 16, 6, EDGE); R(36, 0, 4, 8, LIP);
    });
  }
  function cranes(v, t) {
    var c0 = cargo();
    CRANES.forEach(function (c, i) {
      var k = reduced() ? 0.5 : 0.5 - 0.5 * Math.cos(t / 1000 / c.every + i * 2);
      var x = Math.round(c.x + 30 + (c.w - 60) * k), sway = reduced() ? 0 : Math.round(Math.sin(t / 900 + i) * 3), drop = 96 + i * 30;
      if (Math.abs(x - v.cx) > v.w) return;
      v.R(x - 12, c.y + 14, 24, 10, VOID); v.R(x - 11, c.y + 14, 22, 8, '#2E2A40'); v.R(x - 11, c.y + 14, 22, 1, LIP); v.R(x - 2, c.y + 17, 4, 3, WARM);
      limb(v.R, x - 6, c.y + 24, x - 8 + sway, c.y + drop, 1, LIP); limb(v.R, x + 6, c.y + 24, x + 8 + sway, c.y + drop, 1, LIP);
      if (c0) v.I(c0, x - 38 + sway, c.y + drop);
    });
  }
  function core(v, t) {
    var k = reduced() ? 1 : (t / 420 | 0) % 6, s = [0, 1, 2, 3, 2, 1][k];
    if (Math.abs(CX - v.cx) > v.w) return;
    v.R(CX - 26, 296 - s * 2, 52, 92 + s * 4, '#4A2496'); v.R(CX - 16, 306 - s * 2, 32, 72 + s * 4, '#7A34E0'); v.R(CX - 8, 318 - s, 16, 48 + s * 2, VIO); v.R(CX - 3, 328, 6, 28, '#E8D4FF');
    for (var y = 214; y < 450; y += 30) { v.R(CX - 92, y, 184, 3, VOID); }
    for (var x = CX - 48; x <= CX + 40; x += 88) v.R(x, 190, 5, 280, VOID);
    v.R(CX - 4, 190, 3, 100, VOID); v.R(CX + 2, 398, 3, 72, VOID);
  }
  function door(v, t) {
    var Y = yard(), d = Y.state.door, dw = Y.DOOR.w, dh = Y.DOOR.h, x0 = CX - dw / 2, y0 = GY - dh, i, x, y;
    /* stage one draws the bolts, two cracks the seam, three throws the leaves wide */
    var bolts = Math.min(1, d / 0.9), open = d < 1.1 ? 0 : d < 2.3 ? Math.min(0.22, (d - 1.1) * 0.35) : 0.22 + Math.min(0.78, (d - 2.3) / 1.2 * 0.78);
    var half = dw / 2, slide = Math.round(half * open);
    if (slide) {
      v.clip(CX - slide, y0, slide * 2, dh, function () {
        v.R(x0, y0, dw, dh, '#160C30');
        /* the hall inside, seen down its length */
        ['#22124E', '#331A72', '#4E2AA0', '#7646CC'].forEach(function (c, n) { v.R(CX - 70 + n * 16, y0 + 70 + n * 34, 140 - n * 32, dh - 70 - n * 34, c); });
        v.R(CX - 10, y0 + 190, 20, dh - 190, '#D9CCFF');
        for (var k = 0; k < 6; k++) { var yy = GY - 6 - k * k * 3; v.R(CX - 80 + k * 10, yy, 160 - k * 20, 2, '#9A70E8'); }
        for (k = -1; k < 2; k += 2) { v.R(CX + k * 56 - 4, y0 + 40, 8, dh - 40, VOID); v.R(CX + k * 30 - 2, y0 + 96, 5, dh - 120, '#120A26'); }
      });
    }
    v.clip(x0, y0, dw, dh, function () {
      [-1, 1].forEach(function (s) {
        var lx = s < 0 ? x0 - slide : CX + slide;
        v.R(lx, y0, half, dh, '#1A1826');
        for (y = y0; y < GY; y += 32) { v.R(lx, y, half, 2, VOID); v.R(lx, y + 2, half, 1, '#35314A'); v.R(lx + 8, y + 12, half - 16, 8, '#12101C'); }
        for (x = lx + 22; x < lx + half - 6; x += 30) { v.R(x, y0, 6, dh, '#23202F'); v.R(x, y0, 1, dh, EDGE); }
        v.R(s < 0 ? lx + half - 5 : lx, y0, 5, dh, '#2E2A40'); v.R(s < 0 ? lx + half - 1 : lx, y0, 1, dh, LIP);
        for (y = GY - 46; y < GY - 30; y += 3) for (x = 0; x < half - 4; x += 12) v.R(lx + x + ((y - GY) & 7), y, 6, 3, '#6A5020');
      });
    });
    /* four bolts across the seam, drawn back one after another */
    for (i = 0; i < 4; i++) {
      var k = Math.max(0, Math.min(1, bolts * 4 - i)), len = Math.round(26 * (1 - k)), by = y0 + 60 + i * 44;
      if (slide < 40) { v.R(CX - slide - 34, by, 12 + len, 8, '#46425E'); v.R(CX + slide + 22 - len, by, 12 + len, 8, '#46425E'); v.R(CX - slide - 34, by, 12 + len, 2, LIP); v.R(CX + slide + 22 - len, by, 12 + len, 2, LIP); }
      v.R(CX - slide - 33, by + 3, 3, 3, k >= 1 ? CYAN : RED); v.R(CX + slide + 30, by + 3, 3, 3, k >= 1 ? CYAN : RED);
    }
    /* the eye over the door: amber until it has seen you */
    disc(v.R, CX, y0 - 44, 12, 9, VOID); disc(v.R, CX, y0 - 44, 8, 6, d ? CYAN : WARM); v.R(CX - 2, y0 - 47, 4, 7, VOID);
    /* light on the apron, stepped */
    if (slide) for (i = 0; i < 11; i++) { var sw = slide + i * 3; for (x = CX - sw + (i & 1) * 9; x < CX + sw - 4; x += 18) v.R(x, GY + 2 + i * i, i < 5 ? 6 : 2, 1, i < 4 ? '#8E6CE0' : '#54389A'); }
    /* dust shaken loose while it moves */
    if (d > 0 && d < Y.OPEN && !reduced()) {
      for (i = 0; i < 46; i++) {
        var p = ((t / 900) + hash(i, 1, 41)) % 1, dx = x0 + hash(i, 2, 41) * dw | 0;
        if (i < 20) v.R(dx, y0 + (p * p * dh | 0), 2, 3, '#6E6A78');
        else v.R(CX + Math.round((hash(i, 3, 41) - 0.5) * (dw + 60 * p)), GY - (p * 22 | 0), 3 + (p * 4 | 0), 2, p < 0.5 ? '#8A7C68' : '#4C3A26');
      }
    }
  }
  function lamps(v, t) {
    var es = NEU.engine.api.ents(), i, e, x;
    for (i = 0; i < es.length; i++) {
      e = es[i];
      if (e.t !== 'yardrail') continue;
      x = Math.round((e.x + 0.5) * T);
      v.R(x - 7, 668, 14, 10, VOID); v.R(x - 6, 669, 12, 7, '#2E2A40'); v.R(x - 6, 669, 12, 1, LIP); v.R(x - 3, 676, 6, 4, WARM); v.R(x - 1, 680, 2, 6, '#8A5A20');
    }
    var on = reduced() ? -1 : (t / 230 | 0) % (REDS.length + 3);
    REDS.forEach(function (p, n) {
      v.R(p[0] - 2, p[1], 5, 4, VOID); v.R(p[0] - 1, p[1] + 1, 3, 2, on === n || on < 0 ? RED : '#4A1014');
      if (on === n) { v.R(p[0] - 4, p[1] + 1, 2, 2, '#A81C1C'); v.R(p[0] + 3, p[1] + 1, 2, 2, '#A81C1C'); v.R(p[0] - 1, p[1] - 3, 3, 2, '#A81C1C'); }
    });
  }

  KK.kind('yardfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = d.room;
      if (!room || !room.grid || !yard()) return;
      var v = view(g, e, d), t = d.now || 0, S = d.S || 1, camY = -Math.round(d.sy - (e.y + 1) * T * S) / S;
      sky(v, t, camY);
      var b = bake();
      if (b) v.I(b, 0, 0);
      if (camY > 760) { door(v, t); return; }
      core(v, t); steam(v, t); cranes(v, t); lamps(v, t); door(v, t);
    }
  });
  KK.kind('yardrail', { interactive: function () { return false; }, hidden: true, draw: function () {}, light: function () { return { r: 46, col: WARM, glow: 0.14, a: 0.8 }; } });
  KK.kind('yardcore', {
    interactive: function () { return false; }, hidden: true, draw: function () {},
    light: function () { return { r: 120, col: VIO, glow: 0.14, a: 0.8 }; }
  });
  KK.kind('yardspot', { interactive: function () { return false; }, hidden: true, draw: function () {}, light: function () { return { r: 58, col: '#CFE0FF', glow: 0.1, a: 1.1 }; } });

  /* the searchlights: a head on the wall, two thin edges, a dithered ring where it looks */
  function ring() {
    return once('ring', 96, 56, function (g, R) {
      for (var a = 0; a < 120; a++) {
        var c = Math.cos(a / 120 * 6.2832), s = Math.sin(a / 120 * 6.2832);
        if (a % 6 < 4) R(Math.round(48 + c * 46), Math.round(28 + s * 25), 2, 1, '#8FA8D8');
        if (a % 3 === 0) R(Math.round(48 + c * 40), Math.round(28 + s * 21), 1, 1, '#566890');
      }
    });
  }
  KK.kind('yardbeams', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var Y = yard();
      if (!Y) return;
      var v = view(g, e, d), r = ring();
      Y.state.beams.forEach(function (b) {
        var x = Math.round(b.x), y = Math.round(b.y), dx = x - b.hx, dy = y - b.hy, len = Math.hypot(dx, dy) || 1, n = (len / 11) | 0, i, s;
        if (Math.abs(x - v.cx) < v.w) {
          for (s = -1; s < 2; s += 2) {
            var ex = x - dy / len * 40 * s, ey = y + dx / len * 24 * s;
            for (i = 2; i < n; i++) v.R(Math.round(b.hx + (ex - b.hx) * i / n), Math.round(b.hy + (ey - b.hy) * i / n), 1, 2, i & 1 ? '#6A80B0' : '#455478');
          }
          if (r) v.I(r, x - 48, y - 28);
        }
        disc(v.R, b.hx, b.hy, 11, 9, VOID); disc(v.R, b.hx, b.hy, 8, 6, '#46425E'); disc(v.R, Math.round(b.hx + dx / len * 4), Math.round(b.hy + dy / len * 3), 4, 3, b.seen ? '#FFFFFF' : '#CFE0FF');
      });
    }
  });
})();
