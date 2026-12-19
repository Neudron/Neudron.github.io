/* look-prize.js — Tenna's prize backstage (g_hall) and the three storm
   rooms behind the T staircase (h1_storm, h2_machine, h3_trip).
   ───────────────────────────────────────────────────────────────────
   One key light from the top left; hue-shifted 5-step ramps (cool
   blue-violet shadows, warm highlights). No gradients, no shadowBlur,
   no Math.random, no per-frame allocation.
     prizefloor  one per room at (0,0): baked once at 1 px per world
                 unit (PAINT[v]), blitted each frame + live floor
                 overlay (ANIM[v]) skipped under reduced motion.
     prizeprop   foot-anchored props sorted with the player. `v` picks
                 PROP[v]. Carries secret-flag + one-shot juice hook.
     prizenpc    the nine prize exhibits (NPCART.prize0..8), the three
                 h2 vending machines (NPCART.vending + vendPunch /
                 vendDrop), and the h3 soup pot (NPCART.pot).
     prizefx     one per room (roomSpan): baked room shade with lamp
                 cut-outs + subtle atmosphere (motes / spores).
     NEU.questIcon  16x16 pixel icons for quest/key inventory items. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.roomArt;
  if (!KK) return;

  var T = 16;
  function Lk() { return NEU.engineLook; }
  function still() { return A ? A.still() : !!(NEU.engineLook && NEU.engineLook.reduced); }
  var _spCache: any = {}, _ptCache: any = {};
  function hash(x, y, s) {
    if (A && A.hash) return A.hash(x, y, s);
    var n = Math.sin(x * 127.1 + y * 311.7 + (s || 0) * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function blob(R, cx, cy, rx, ry, col) {
    if (A && A.blob) { A.blob(R, cx, cy, rx, ry, col); return; }
    for (var dy = -ry; dy <= ry; dy++) {
      var hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry || 1))));
      if (hw > 0) R(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1, col);
    }
  }
  function sprite(key, w, h, ax, ay, fn) {
    if (A && A.sprite) return A.sprite(key, w, h, ax, ay, function (_R, g) { fn(pen(g), g); });
    if (_spCache[key]) return _spCache[key];
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    if (g) fn(pen(g), g);
    return (_spCache[key] = { cv: cv, w: w, h: h, ax: ax, ay: ay });
  }
  function blit(g, sp, d, dx, dy) {
    if (!sp || !sp.cv) return;
    if (A && A.blit) { A.blit(g, sp, d, dx, dy); return; }
    var S = d.S;
    g.drawImage(sp.cv, d.sx + ((dx || 0) - sp.ax) * S, d.sy + ((dy || 0) - sp.ay) * S, sp.w * S, sp.h * S);
  }
  function roomOf(d) {
    if (A && A.roomOf) return A.roomOf(d);
    return (d && d.api && d.api.room) || (NEU.engine && NEU.engine.api && NEU.engine.api.room) || null;
  }
  function roomPaint(room, fn) {
    if (A && A.roomPaint) return A.roomPaint(room, fn);
    var id = room.id || 'room';
    if (_ptCache[id]) return _ptCache[id];
    var cv = document.createElement('canvas');
    cv.width = room.w * T; cv.height = room.h * T;
    var g = cv.getContext('2d'), c: any = { cv: cv, w: cv.width, h: cv.height, lamps: [] };
    if (g) fn(pen(g), g, room, c);
    return (_ptCache[id] = c);
  }
  function drawPaint(g, e, d, c) {
    if (!c || !c.cv) return { x: 0, y: 0 };
    if (A && A.drawPaint) return A.drawPaint(g, e, d, c);
    var S = d.S, ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
    g.drawImage(c.cv, ox, oy, c.w * S, c.h * S);
    return { x: ox, y: oy };
  }
  function punches() { return (NEU.save && NEU.save.flag && NEU.save.flag('punches')) || 0; }
  function pen(g) {
    return function R(x, y, w, h, col) {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    };
  }
  function q(g, d, x, y, w, h, col) {
    var S = d.S;
    g.fillStyle = col;
    g.fillRect(d.sx + x * S, d.sy + y * S, w * S, h * S);
  }
  function at(room, x, y) {
    var r = room.grid[y];
    return r && x >= 0 && x < r.length ? r.charAt(x) : '#';
  }

  /* ── palettes: hue-shifted 5-step ramps (dark → light) ──────────── */
  var SB = ['#0A090F', '#12111A', '#1A1822', '#26232F', '#322E3C'];   /* stage boards */
  var DK = ['#181113', '#2B1D1A', '#422C23', '#5A3F2F', '#73543C'];   /* oak stage deck */
  var VL = ['#1E0A12', '#3B1120', '#5E1A2C', '#82283A', '#A8424D'];   /* red velvet */
  var GD = ['#4A2E14', '#82551C', '#B88428', '#E2B64A', '#F6DF86'];   /* Tenna gold */
  var ST = ['#0D0F16', '#181C26', '#262C38', '#394252', '#525E70'];   /* truss steel */
  var RF = ['#070708', '#0E0D14', '#161520', '#201E2C'];              /* studio dark */
  var MO = ['#080A10', '#11161E', '#1A222A', '#26313A', '#36444E'];   /* storm moor */
  var SN = ['#0D0F16', '#1B1F2A', '#2B313F', '#404858', '#5B6576'];   /* moor stone */
  var WT = ['#05070D', '#0B1220', '#122036', '#1E3452', '#325072'];   /* black pool */
  var TL = ['#0E1216', '#1A2226', '#263236', '#364648', '#4A5E5D'];   /* h2 ceramic tile */
  var CN = ['#121418', '#20242A', '#2E333B', '#40464F', '#565E68'];   /* h2 concrete */
  var MY = ['#0C0814', '#181026', '#28183A', '#3C2452', '#563670'];   /* h3 mycelium */
  var TP = ['#221238', '#3B1D5A', '#5E2A82', '#8A3EA6', '#C864D8'];   /* h3 glow soil */

  /* ── vending punch + drop state (NEU.vendPunch / NEU.vendDrop) ──── */
  var VP = { slot: -1, n: 0, at: 0 };
  var vendPunch: any = function (slot, count) {
    VP.slot = slot;
    VP.n = count;
    VP.at = typeof performance !== 'undefined' ? performance.now() : Date.now();
  };
  vendPunch.state = function () { return { slot: VP.slot, n: VP.n, at: VP.at }; };
  NEU.vendPunch = vendPunch;

  var VD: any = { n: -1, at: 0, cb: null, timer: null };
  var vendDrop: any = function (slot, done) {
    if (VD.timer) { clearTimeout(VD.timer); VD.timer = null; }
    VD.n = slot;
    VD.at = typeof performance !== 'undefined' ? performance.now() : Date.now();
    VD.cb = typeof done === 'function' ? done : null;
    var dur = still() ? 260 : 1050;
    VD.timer = setTimeout(function () { vendDrop.finish(); }, dur);
  };
  vendDrop.state = function () { return { n: VD.n, at: VD.at }; };
  vendDrop.finish = function () {
    if (VD.timer) { clearTimeout(VD.timer); VD.timer = null; }
    var cb = VD.cb;
    VD.n = -1;
    VD.cb = null;
    if (cb) cb();
  };
  NEU.vendDrop = vendDrop;

  /* ══ FLOOR PAINTERS & OVERLAYS (PAINT / ANIM) ════════════════════ */
  var PAINT: any = {};
  var ANIM: any = {};

  /* ── shared pixel helpers (stepped pools, broken rings, 3x5 glyphs) ─ */
  function pool(R, g, cx, cy, rx, ry, col, a) {
    var b = [1, 0.72, 0.44];
    for (var i = 0; i < 3; i++) {
      g.globalAlpha = a;
      blob(R, cx, cy, Math.round(rx * b[i]), Math.round(ry * b[i]), col);
    }
    g.globalAlpha = 1;
  }
  function ringPaint(R, cx, cy, rx, ry, col, gap?) {
    var n = Math.round(Math.PI * 2 * Math.max(rx, ry));
    for (var i = 0; i < n; i++) {
      if (gap && gap(i / n)) continue;
      var a = (i / n) * Math.PI * 2;
      R(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1, col);
    }
  }
  var GL: any = {
    A: ['010', '101', '111', '101', '101'],
    B: ['110', '101', '110', '101', '110'],
    C: ['011', '100', '100', '100', '011'],
    E: ['111', '100', '110', '100', '111'],
    H: ['101', '101', '111', '101', '101'],
    I: ['111', '010', '010', '010', '111'],
    K: ['101', '101', '110', '101', '101'],
    L: ['100', '100', '100', '100', '111'],
    N: ['1001', '1101', '1011', '1001', '1001'],
    O: ['010', '101', '101', '101', '010'],
    P: ['110', '101', '110', '100', '100'],
    R: ['110', '101', '110', '101', '101'],
    S: ['011', '100', '010', '001', '110'],
    T: ['111', '010', '010', '010', '010'],
    U: ['101', '101', '101', '101', '111'],
    W: ['101', '101', '111', '111', '101'],
    Z: ['111', '001', '010', '100', '111'],
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '-': ['000', '000', '111', '000', '000'],
    '.': ['000', '000', '000', '000', '010'],
    ' ': ['00', '00', '00', '00', '00']
  };
  function glyphWord(R, text, cx, y, col, gap?) {
    var pad = gap || 1, total = 0, k, gl;
    for (k = 0; k < text.length; k++) {
      gl = GL[text.charAt(k)];
      if (gl) total += gl[0].length + pad;
    }
    if (total > pad) total -= pad;
    var cur = Math.round(cx - total / 2);
    for (k = 0; k < text.length; k++) {
      gl = GL[text.charAt(k)];
      if (!gl) continue;
      var gw = gl[0].length;
      for (var r = 0; r < 5; r++) for (var cc = 0; cc < gw; cc++) {
        if (gl[r].charAt(cc) === '1') R(cur + cc, y + r, 1, 1, col);
      }
      cur += gw + pad;
    }
  }

  /* ── g_hall: Tenna's TV-World Backstage (Refs 01–08) ────────────── */
  var PL = ['#130918', '#1F1027', '#2C1735', '#3D2148', '#543062'];   /* dark plum 90s carpet */
  var CR = ['#330A14', '#571224', '#7B1A32', '#96233F', '#963B51'];   /* muted burgundy-plum runner */
  var DP = ['#090B14', '#121524', '#1B1F34', '#262C46', '#353D5E'];   /* diagonal stage planks */
  var SG = ['#171E1C', '#25302D', '#34433E', '#455751', '#5B6F67'];   /* abandoned sage tiles */
  var VG = ['#162A1E', '#254732', '#3F744E', '#6CB278', '#A8DC9E'];   /* phosphor glitch void */
  var CB = ['#090D22', '#162052', '#26368A', '#3A52D8', '#6280FF'];   /* giant cobalt CRT */
  var CT = ['#140A1C', '#281434', '#402052', '#5D3270', '#7E4C92'];   /* plush plum curtains */
  var DW = ['#201C16', '#383228', '#544C3C', '#726852', '#90846A'];   /* cracked ochre drywall */

  /* Shared CRT monitor slots [tileX, channel] along corridor north wall (y=11..12) — 13 unique shows */
  var HALL_TVS = [
    [14, 0], [16, 1], [21, 5], [23, 2], [25, 3],
    [30, 6], [32, 7], [34, 4], [39, 8], [41, 9],
    [43, 10], [48, 11], [50, 12]
  ];
  var TV_BOUNCE_COLS = [
    '#64DDE8', '#D8DCE8', '#58F070', '#C884E8', '#F6DF86',
    '#F4789C', '#F2B878', '#FFE068', '#C4CCD6', '#E4E2D0',
    '#74D8F0', '#F09664', '#6E94FF'
  ];
  var BAY_FLOOR: any[] = [
    [16, 3, 22, 12, 'Z'],
    [16, 20, 22, 28, 'C-'],
    [25, 3, 31, 12, 'C'],
    [25, 20, 31, 28, 'B-'],
    [34, 3, 40, 12, 'B'],
    [34, 20, 40, 28, 'A-'],
    [43, 3, 49, 12, 'A'],
    [43, 20, 49, 28, 'S']
  ];
  /* Hard-edged 2-tone gel pool rows [dxSkew, halfW] skewed toward top-left truss can light */
  var SPOT_ROWS = [
    [-8, 12], [-7, 19], [-6, 25], [-5, 30], [-4, 34], [-3, 37], [-2, 39], [-1, 40],
    [0, 40], [1, 39], [2, 37], [3, 34], [4, 29], [5, 24], [6, 17], [7, 10]
  ];
  /* Stepped octagonal Green Room podium mat rows [dy, halfW] */
  var MAT_ROWS = [
    [-11, 11], [-10, 13], [-9, 15], [-8, 17], [-7, 19], [-6, 21],
    [-5, 22], [-4, 22], [-3, 22], [-2, 22], [-1, 22], [0, 22],
    [1, 22], [2, 22], [3, 22], [4, 22], [5, 22],
    [6, 21], [7, 19], [8, 17], [9, 15], [10, 13], [11, 11]
  ];
  /* 14 varied Rank-T plank break lengths along void edge */
  var VOID_PLANK_END = [2, 9, 5, 13, 4, 11, 7, 14, 3, 10, 6, 12, 8, 5];
  var BULB_SWING = [-1, 0, 1, 0];
  var ALCOVE_BROKEN = [
    [3, 23], [5, 22], [9, 23], [4, 26], [6, 26], [8, 25], [10, 24], [3, 27], [7, 28]
  ];
  function bayFloorKind(x, y) {
    for (var bi = 0; bi < BAY_FLOOR.length; bi++) {
      var b = BAY_FLOOR[bi];
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return b[4];
    }
    return '';
  }
  function animGlyphWord(g, text, cx, y, ox, oy, S, col) {
    var total = 0, k, gl;
    for (k = 0; k < text.length; k++) { gl = GL[text.charAt(k)]; if (gl) total += gl[0].length + 1; }
    if (total > 1) total -= 1;
    var cur = Math.round(cx - total / 2);
    g.fillStyle = col;
    for (k = 0; k < text.length; k++) {
      gl = GL[text.charAt(k)];
      if (!gl) continue;
      var gw = gl[0].length;
      for (var r = 0; r < 5; r++) for (var cc = 0; cc < gw; cc++) {
        if (gl[r].charAt(cc) === '1') g.fillRect(ox + (cur + cc) * S, oy + (y + r) * S, S, S);
      }
      cur += gw + 1;
    }
  }
  var HALL_SPOTS: any[] = [
    [7, 15, '#F8F4C8'], [10, 16, '#C8F8D0'],
    [19, 6, '#E8C8FF'], [19, 25, '#E4C0FF'],
    [28, 6, '#DFC4FF'], [28, 25, '#A4F0F8'],
    [37, 6, '#D8F8C4'], [37, 25, '#F8C4D8']
  ];
  var COUCH_STARS = [-11, -2, 7];
  var H3_SPORE_COLS = ['#66E8E0', '#F06AD0', '#F6D078', '#A882F0', '#88F8B4'];
  var POT_STEAM_COLS = ['#F8B4EC', '#C8A8FF', '#96F4EC', '#F8B4EC'];
  var POT_MUSH_COLS = ['#FF6BD6', '#66E8E0', '#FFE078', '#B894FF', '#88F8A4'];
  var H2_MOTH_JIT = [
    [-7, -4], [-2, -6], [5, -3], [8, 2], [2, 5], [-5, 3]
  ];
  var WHEEL_WEDGES = [
    [11, 4, 4, 4], [12, 8, 4, 4], [8, 9, 4, 4], [6, 5, 4, 4]
  ];

  function drawCrtMonitor(R, X, Y, ch, tx?) {
    /* Outer dark plum TV wall housing (32x32 over y=11..12) */
    R(X, Y, 32, 32, '#1A0F22');
    R(X, Y, 32, 2, '#341D40');
    R(X, Y + 30, 32, 2, '#100816');
    /* Chunky retro CRT bezel varied across all 13 broadcast channels */
    var bzDark = (ch === 0 || ch === 4) ? '#1E646C' : (ch === 1 || ch === 8) ? '#545864' : ch === 2 ? '#2A2D3A' : ch === 5 ? '#5E1E32' : ch === 6 ? '#5A4030' : ch === 7 ? '#243464' : ch === 9 ? '#4A4638' : ch === 10 ? '#4E243C' : ch === 11 ? '#6A3824' : ch === 12 ? '#1E2C5E' : '#584452';
    var bzMid  = (ch === 0 || ch === 4) ? '#38AEB8' : (ch === 1 || ch === 8) ? '#888E9C' : ch === 2 ? '#44485A' : ch === 5 ? '#9E3454' : ch === 6 ? '#926A4E' : ch === 7 ? '#3E5AA4' : ch === 9 ? '#827C66' : ch === 10 ? '#884268' : ch === 11 ? '#A85C3C' : ch === 12 ? '#344EA0' : '#8A6C7A';
    var bzHi   = (ch === 0 || ch === 4) ? '#72E4EA' : (ch === 1 || ch === 8) ? '#C6CCD8' : ch === 2 ? '#686E84' : ch === 5 ? '#D86C88' : ch === 6 ? '#C89C7C' : ch === 7 ? '#7294E6' : ch === 9 ? '#BEB69C' : ch === 10 ? '#C478A2' : ch === 11 ? '#DE906E' : ch === 12 ? '#688CE8' : '#B898A6';
    /* 1px bezel-coloured framing jamb on TVs flanking door gaps so each clump reads as one continuous bank */
    if (tx === 21 || tx === 30 || tx === 39 || tx === 48) { R(X, Y + 2, 1, 28, bzHi); R(X + 1, Y + 2, 1, 28, bzDark); }
    if (tx === 16 || tx === 25 || tx === 34 || tx === 43) { R(X + 31, Y + 2, 1, 28, bzMid); R(X + 30, Y + 2, 1, 28, bzDark); }
    /* Hang ONE monitor (ch === 9 at tx === 41) 1px crooked! */
    var tilt = (ch === 9) ? 1 : 0;
    R(X + 2, Y + 3, 14, 25, '#0C0812'); R(X + 16, Y + 3 + tilt, 14, 25, '#0C0812');
    R(X + 3, Y + 4, 13, 23, bzDark);    R(X + 16, Y + 4 + tilt, 13, 23, bzDark);
    R(X + 3, Y + 4, 13, 2, bzHi);       R(X + 16, Y + 4 + tilt, 12, 2, bzHi);
    R(X + 3, Y + 4, 2, 22, bzMid);
    R(X + 27, Y + 5 + tilt, 2, 22, bzDark);
    R(X + 4, Y + 25, 12, 2, bzDark);    R(X + 16, Y + 25 + tilt, 13, 2, bzDark);
    /* Inner 22x19 glowing CRT screen (sx..sx+21, sy..sy+18) */
    var sx = X + 5, sy = Y + 6 + tilt;
    if (ch === 0) {
      /* Weather Host channel (Ref #2: bright sky, radiant sun, crisp cloud-hair host & sunglasses) */
      R(sx, sy, 22, 19, '#5ACCE2');
      R(sx, sy, 22, 6, '#8CEAF8');
      R(sx, sy + 14, 22, 5, '#3E9AB2');
      /* Radiant golden sun + crisp cardinal & diagonal rays on left */
      R(sx + 2, sy + 3, 6, 6, '#E89028');
      R(sx + 3, sy + 4, 4, 4, '#FFE668');
      R(sx + 4, sy + 5, 2, 2, '#FFFCE0');
      R(sx + 4, sy + 1, 2, 2, '#FFE668'); R(sx + 4, sy + 9, 2, 2, '#F2B43E');
      R(sx + 1, sy + 5, 1, 2, '#FFE668'); R(sx + 8, sy + 5, 2, 2, '#F2B43E');
      R(sx + 1, sy + 2, 1, 1, '#FFF8C4'); R(sx + 8, sy + 2, 1, 1, '#FFF8C4');
      /* Crisp puffy cloud-white hair + sunglasses + beaming grin + pointer wand */
      R(sx + 13, sy + 1, 6, 2, '#FFFFFF');
      R(sx + 11, sy + 2, 9, 4, '#ECF6FC');
      R(sx + 11, sy + 4, 7, 5, '#F4C268');
      R(sx + 11, sy + 5, 6, 2, '#101828'); /* cool shades */
      R(sx + 12, sy + 5, 1, 1, '#8CEAF8'); R(sx + 15, sy + 5, 1, 1, '#8CEAF8');
      R(sx + 11, sy + 8, 5, 1, '#FFFFFF'); /* beaming grin */
      R(sx + 10, sy + 9, 10, 8, '#1E3C76');
      R(sx + 13, sy + 9, 3, 5, '#EEF6FC');
      R(sx + 14, sy + 10, 1, 4, '#D83A32'); /* red tie */
      R(sx + 7, sy + 9, 4, 1, '#FFFFFF'); R(sx + 6, sy + 8, 2, 1, '#FFFCE0'); /* pointing wand */
      /* Forecast bottom ribbon */
      R(sx, sy + 17, 22, 2, '#14344C');
      R(sx + 2, sy + 18, 6, 1, '#FFE678'); R(sx + 11, sy + 18, 9, 1, '#A4F4FC');
    } else if (ch === 1) {
      /* Live CRT Static Snow (Ref #2 silver-framed snow) */
      R(sx, sy, 22, 19, '#8E929C');
      for (var py = 0; py < 19; py++) for (var px = 0; px < 22; px += 2) {
        var sh = hash(X + px, Y + py, 113);
        R(sx + px, sy + py, 2, 1, sh < 0.28 ? '#60646E' : sh < 0.56 ? '#9EA2AC' : sh < 0.82 ? '#D0D4DC' : '#F2F5FA');
      }
      R(sx, sy + 7, 22, 1, '#686C78'); R(sx, sy + 13, 22, 1, '#B8BCC8');
    } else if (ch === 2) {
      /* Vibrant Acid-Lime Screen (#4EE848) with Razor-Sharp Dark Geometric Wing-Swoosh (Ref #2!) */
      R(sx, sy, 22, 19, '#24B42E');
      R(sx + 1, sy + 1, 20, 17, '#4EE848');
      R(sx + 1, sy + 9, 20, 1, '#3AD038'); R(sx + 11, sy + 1, 1, 17, '#3AD038');
      /* Razor-sharp angled geometric wing-swoosh silhouette */
      R(sx + 2, sy + 4, 11, 2, '#122A12');
      R(sx + 12, sy + 3, 7, 2, '#122A12');
      R(sx + 5, sy + 6, 12, 2, '#122A12');
      R(sx + 8, sy + 8, 8, 2, '#122A12');
      R(sx + 4, sy + 10, 11, 2, '#122A12');
      R(sx + 6, sy + 12, 7, 2, '#1A3A1A');
      R(sx + 9, sy + 14, 4, 2, '#1A3A1A');
      R(sx + 15, sy + 5, 3, 5, '#122A12');
      R(sx + 2, sy + 2, 7, 1, '#C8FFC8');
    } else if (ch === 3) {
      /* Late-Night Jazz Sax Silhouette (Ref #2 fifth screen!) */
      R(sx, sy, 22, 19, '#2D2442');
      blob(R, sx + 11, sy + 8, 8, 7, '#8A66AE');
      blob(R, sx + 12, sy + 7, 6, 5, '#C49EE2');
      blob(R, sx + 12, sy + 14, 7, 2, '#F2E8BA');
      R(sx + 11, sy + 3, 4, 2, '#08050E');
      R(sx + 9, sy + 4, 8, 1, '#08050E');
      R(sx + 11, sy + 5, 4, 7, '#08050E');
      R(sx + 11, sy + 12, 2, 3, '#08050E');
      R(sx + 14, sy + 12, 2, 3, '#08050E');
      R(sx + 8, sy + 7, 3, 2, '#E0B45C');
      R(sx + 7, sy + 9, 3, 3, '#C89844');
      R(sx + 9, sy + 10, 2, 2, '#F8DC88');
      R(sx, sy + 17, 22, 2, '#100C16');
      R(sx + 1, sy + 17, 5, 2, '#E07A3C');
      R(sx + 8, sy + 18, 12, 1, '#EAE2CC');
    } else if (ch === 4) {
      /* Retro Broadcast SMPTE Color Bars + PLUGE calibration strip */
      var bars = ['#D8D8D8', '#D8C840', '#48C8D0', '#48C858', '#C848B8', '#C83840', '#3848C0'];
      for (var bi = 0; bi < 7; bi++) R(sx + bi * 3, sy, 3, 13, bars[bi]);
      R(sx + 21, sy, 1, 13, '#3848C0');
      var sub = ['#3848C0', '#181A28', '#C848B8', '#181A28', '#48C8D0', '#181A28', '#D8D8D8'];
      for (var sbi = 0; sbi < 7; sbi++) R(sx + sbi * 3, sy + 13, 3, 2, sub[sbi]);
      R(sx, sy + 15, 22, 4, '#141622');
      R(sx + 2, sy + 16, 5, 2, '#2E4078');
      R(sx + 9, sy + 16, 5, 2, '#E8ECF4');
      R(sx + 16, sy + 16, 4, 2, '#482A68');
    } else if (ch === 5) {
      /* Tenna's Maniacal Grinning TV-Host Face with Chevron Teeth & Starburst Pips */
      R(sx, sy, 22, 19, '#2A0C22');
      R(sx, sy, 22, 14, '#441436');
      /* Corner gold broadcast starburst pips */
      R(sx + 2, sy + 2, 1, 3, '#FFE478'); R(sx + 1, sy + 3, 3, 1, '#FFE478');
      R(sx + 19, sy + 2, 1, 3, '#FFE478'); R(sx + 18, sy + 3, 3, 1, '#FFE478');
      /* Retro cream TV-head silhouette + crooked rabbit-ear antennas */
      R(sx + 7, sy + 1, 1, 4, '#C8D4E0'); R(sx + 6, sy + 1, 2, 1, '#FF4862');
      R(sx + 14, sy + 1, 1, 4, '#C8D4E0'); R(sx + 14, sy + 1, 2, 1, '#FF4862');
      R(sx + 4, sy + 4, 14, 11, '#E8E2D4');
      R(sx + 5, sy + 5, 12, 9, '#FFF9EC');
      /* Pointed nose shadow + huge maniacal white grin with black chevron teeth */
      R(sx + 10, sy + 6, 3, 2, '#D84058');
      R(sx + 5, sy + 9, 12, 5, '#120A16');
      R(sx + 6, sy + 10, 10, 3, '#FFFFFF');
      R(sx + 7, sy + 10, 1, 3, '#120A16'); R(sx + 9, sy + 10, 1, 3, '#120A16');
      R(sx + 11, sy + 10, 1, 3, '#120A16'); R(sx + 13, sy + 10, 1, 3, '#120A16');
      R(sx + 15, sy + 10, 1, 3, '#120A16');
      /* Red suit collar & bowtie at bottom */
      R(sx + 5, sy + 15, 12, 4, '#C8223C');
      R(sx + 9, sy + 16, 4, 2, '#FFE068');
    } else if (ch === 6) {
      /* Retro Cooking-Show Stage: Steaming Silver Cloche + Chef Silhouette (Ref #5 nod!) */
      R(sx, sy, 22, 19, '#7A4234');
      R(sx, sy, 22, 11, '#A86246');
      R(sx + 2, sy + 2, 18, 2, '#D89668'); /* warm kitchen studio valence */
      /* Chef silhouette with puffy white chef toque behind counter */
      R(sx + 3, sy + 3, 6, 4, '#FFFFFF'); R(sx + 4, sy + 2, 4, 2, '#F4ECE0');
      R(sx + 4, sy + 7, 4, 3, '#E8B88A');
      R(sx + 2, sy + 10, 8, 4, '#ECE6DA');
      /* Chrome counter & gleaming silver cloche on right */
      R(sx, sy + 13, 22, 6, '#3C545A');
      R(sx, sy + 13, 22, 2, '#7EA4AA');
      R(sx + 11, sy + 9, 9, 4, '#90ACB2');
      R(sx + 12, sy + 7, 7, 5, '#C4D8DC');
      R(sx + 13, sy + 8, 2, 3, '#FFFFFF');
      R(sx + 14, sy + 6, 3, 1, '#E8F4F6'); /* cloche handle */
      R(sx + 10, sy + 12, 11, 1, '#DCEAE8');
    } else if (ch === 7) {
      /* Game-Show Spinning Prize Wheel & Golden Scoreboard */
      R(sx, sy, 22, 19, '#141C3C');
      R(sx + 1, sy + 1, 20, 13, '#1E2C5E');
      /* Colorful 4-quadrant prize wheel */
      blob(R, sx + 11, sy + 8, 6, 5, '#0C1022');
      R(sx + 11, sy + 3, 5, 5, '#E83C52'); /* NE crimson */
      R(sx + 11, sy + 8, 5, 5, '#48C8D4'); /* SE cyan */
      R(sx + 6, sy + 8, 5, 5, '#E8B838');  /* SW gold */
      R(sx + 6, sy + 3, 5, 5, '#B854D8');  /* NW magenta */
      R(sx + 10, sy + 7, 2, 2, '#FFFFFF'); /* wheel hub */
      R(sx + 10, sy + 1, 2, 2, '#FFE878'); /* top flapper arrow */
      /* Flashing golden scoreboard bar along bottom */
      R(sx, sy + 15, 22, 4, '#0C1020');
      R(sx + 2, sy + 16, 4, 2, '#FFE066'); R(sx + 9, sy + 16, 4, 2, '#FFE066'); R(sx + 16, sy + 16, 4, 2, '#FFE066');
    } else if (ch === 8) {
      /* ch === 8: Late-Night Monochrome Broadcast Test-Card with Blinking Center Eye */
      R(sx, sy, 22, 19, '#343840');
      R(sx + 2, sy + 2, 18, 15, '#545A64');
      R(sx + 4, sy + 4, 14, 11, '#2A2E34');
      /* Target crosshairs & corner calibration ticks */
      R(sx, sy + 9, 22, 1, '#98A0AC'); R(sx + 11, sy, 1, 19, '#98A0AC');
      R(sx + 1, sy + 1, 3, 1, '#DCE2EA'); R(sx + 18, sy + 1, 3, 1, '#DCE2EA');
      R(sx + 1, sy + 17, 3, 1, '#DCE2EA'); R(sx + 18, sy + 17, 3, 1, '#DCE2EA');
      /* Eerie concentric target ring + center watching eye */
      blob(R, sx + 11, sy + 9, 5, 4, '#C8D0DA');
      blob(R, sx + 11, sy + 9, 4, 3, '#22262E');
      R(sx + 8, sy + 8, 6, 3, '#ECF2F8');
      R(sx + 10, sy + 8, 2, 3, '#0E1016');
      R(sx + 10, sy + 8, 1, 1, '#FFFFFF');
    } else if (ch === 9) {
      /* ch === 9: Studio Wall Clock Broadcast (crooked monitor!) */
      R(sx, sy, 22, 19, '#24221E');
      blob(R, sx + 11, sy + 9, 8, 7, '#100E0C');
      blob(R, sx + 11, sy + 9, 7, 6, '#EAE2CE');
      R(sx + 10, sy + 3, 2, 1, '#282420'); R(sx + 10, sy + 15, 2, 1, '#282420');
      R(sx + 4, sy + 9, 2, 1, '#282420'); R(sx + 16, sy + 9, 2, 1, '#282420');
      R(sx + 11, sy + 5, 1, 5, '#181412'); R(sx + 11, sy + 9, 4, 1, '#181412'); /* hands */
      R(sx + 10, sy + 9, 2, 1, '#D83842');
    } else if (ch === 10) {
      /* ch === 10: Tall SMPTE colour bars with 1px tone line */
      var bars10 = ['#E2E2E2', '#E2D03C', '#48D4DC', '#48D058', '#CE4EC0', '#D03C44', '#384ECC'];
      for (var b10 = 0; b10 < 7; b10++) R(sx + b10 * 3, sy, 3, 14, bars10[b10]);
      R(sx + 21, sy, 1, 14, '#384ECC');
      R(sx, sy + 14, 22, 5, '#121420');
      R(sx + 1, sy + 16, 20, 1, '#58F0A8'); /* 1px calibration tone line */
    } else if (ch === 11) {
      /* ch === 11: Simmering Cooking Pot broadcast (foreshadows h3!) */
      R(sx, sy, 22, 19, '#3A1D28');
      R(sx, sy + 14, 22, 5, '#201018');
      R(sx + 6, sy + 14, 10, 2, '#E87032'); R(sx + 8, sy + 14, 6, 1, '#FFE070'); /* stove flame */
      R(sx + 5, sy + 8, 12, 6, '#1A1824'); R(sx + 6, sy + 8, 10, 5, '#343044');
      R(sx + 3, sy + 9, 2, 2, '#4A445E'); R(sx + 17, sy + 9, 2, 2, '#4A445E'); /* side handles */
      R(sx + 6, sy + 7, 10, 2, '#F06AD0'); R(sx + 8, sy + 7, 6, 1, '#9CF8F0'); /* bubbling broth */
      R(sx + 8, sy + 4, 2, 2, '#F8CCF0'); R(sx + 12, sy + 3, 2, 2, '#C8A8FF'); /* steam */
    } else {
      /* ch === 12: Big "04" broadcast channel slate drawn as bold shapes (foreshadows h2!) */
      R(sx, sy, 22, 19, '#121C3C');
      R(sx + 1, sy + 1, 20, 17, '#1C2C60');
      R(sx + 2, sy + 2, 18, 1, '#4C74D8'); R(sx + 2, sy + 16, 18, 1, '#4C74D8');
      /* Giant shape-drawn "0" on left */
      R(sx + 3, sy + 4, 6, 11, '#E8F2FF'); R(sx + 5, sy + 6, 2, 7, '#1C2C60');
      /* Giant shape-drawn "4" on right */
      R(sx + 12, sy + 4, 2, 6, '#FFE078'); R(sx + 12, sy + 9, 7, 2, '#FFE078');
      R(sx + 16, sy + 4, 2, 11, '#FFE078');
    }
    /* Give ONE monitor (ch === 8 at tx === 39) a jagged cracked glass screen! */
    if (ch === 8) {
      R(sx + 15, sy + 1, 2, 2, '#0A0C12'); R(sx + 14, sy + 3, 2, 2, '#DCE6F2');
      R(sx + 12, sy + 5, 2, 2, '#0A0C12'); R(sx + 13, sy + 6, 3, 1, '#DCE6F2');
      R(sx + 10, sy + 7, 2, 3, '#0A0C12'); R(sx + 15, sy + 7, 3, 1, '#0A0C12');
      R(sx + 8, sy + 10, 2, 2, '#B0BCC8');
    }
    /* Curved CRT glass top-left reflection glint */
    R(sx + 1, sy + 1, 4, 1, '#FFFFFF');
    R(sx + 1, sy + 2, 1, 2, '#FFFFFF');
    /* Small glowing power LED on bottom bezel */
    R(X + 24, Y + 25 + tilt, 2, 1, ch === 1 || ch === 8 ? '#F25A5A' : '#58F088');
  }

  function drawPeelingDrywall(R, X, Y, x, y, f2) {
    /* Cracked ochre-taupe abandoned drywall with water grime & cobwebs (Ref #7) */
    R(X, Y, T, T, DW[2]);
    R(X, Y, T, 8, hash(x, y, 201) < 0.5 ? DW[3] : DW[2]);
    if (f2) {
      R(X, Y, T, 2, '#141210');
      R(X, Y + 2, T, 2, DW[4]);
      /* Wall crack & water stain dripping from ceiling */
      var dh = hash(x, y, 205);
      if (dh > 0.52) {
        R(X + 5, Y + 3, 1, 5, DW[0]);
        R(X + 6, Y + 8, 2, 1, DW[0]);
        R(X + 8, Y + 9, 1, 6, DW[0]);
      } else if (dh < 0.28) {
        R(X + 10, Y + 4, 3, 9, DW[1]); R(X + 11, Y + 5, 1, 10, '#2C261E'); /* damp leak drip */
      }
      /* Dusty corner cobweb wisps */
      if ((x === 2 || x === 43) && (y === 20 || y === 1)) {
        R(X + 1, Y + 3, 5, 1, '#8A867A'); R(X + 1, Y + 4, 3, 1, '#706C62'); R(X + 1, Y + 5, 2, 2, '#5E5A52');
      }
    } else {
      /* Baseboard scuff, grime drips & fallen plaster line */
      R(X, Y + 12, T, 3, DW[1]);
      R(X, Y + 15, T, 1, '#0C0B0A');
      var dh2 = hash(x, y, 209);
      if (dh2 > 0.58) {
        R(X + 9, Y + 1, 1, 6, DW[0]);
        R(X + 10, Y + 7, 2, 1, DW[0]);
      }
      if (dh2 < 0.42) {
        R(X + 2, Y + 9, 5, 3, '#2E2820'); R(X + 3, Y + 10, 3, 2, '#241F19'); /* baseboard damp stain */
      }
    }
  }

  function drawPeelingPoster(R, px, py, variant?) {
    /* Genuinely skewed/tilted pixel-stepped peeling posters (Ref #7) with 3 distinct variants */
    var v = variant || 0;
    var tilt = v === 1 ? -1 : 1; /* v=0,2 tilt left->right; v=1 tilts right->left */
    var bg = v === 1 ? '#C8C0AA' : v === 2 ? '#8A785A' : '#4E6B78';
    var edge = v === 1 ? '#8C8472' : v === 2 ? '#5A4C38' : '#384E5A';
    for (var row = 0; row < 20; row++) {
      var sh = Math.round(((row - 9) * tilt) / 5);
      var w = (v === 2 && row > 14) ? (14 - (row - 14) * 2) : 14;
      if (w <= 0) continue;
      R(px + sh + 2, py + row + 1, w, 1, '#161714'); /* skewed shadow */
      R(px + sh + 1, py + row, w, 1, (row === 0 || row === 19) ? edge : bg);
      R(px + sh + 1, py + row, 1, 1, edge);
      if (w > 1) R(px + sh + w, py + row, 1, 1, edge);
    }
    if (v === 0) {
      /* Left-tilted faded blue-grey silhouette poster with big curled top-left corner */
      R(px + 5, py + 6, 5, 4, '#344852');
      R(px + 4, py + 10, 7, 6, '#2D3E48');
      R(px + 3, py + 15, 9, 3, '#26363E');
      /* Curled top-left corner flap + shadow */
      R(px - 1, py, 6, 6, DW[2]);
      R(px + 4, py + 1, 2, 5, '#202E34'); R(px + 1, py + 5, 5, 2, '#202E34');
      R(px, py + 1, 5, 5, '#8FA8A4'); R(px + 1, py + 2, 3, 2, '#C8DCDA');
    } else if (v === 1) {
      /* Right-tilted torn ratings-chart poster with plummeting red zigzag */
      for (var gy = 4; gy <= 14; gy += 3) R(px + 3, py + gy, 10, 1, '#A49E8C');
      R(px + 4, py + 6, 3, 1, '#C82C38'); R(px + 6, py + 7, 2, 2, '#C82C38');
      R(px + 8, py + 9, 2, 2, '#A81E2A'); R(px + 10, py + 11, 2, 3, '#D83844');
      R(px + 11, py + 14, 2, 3, '#E84A54');
      /* Torn lower-right notch & top-right tape tab */
      R(px + 10, py + 16, 4, 4, DW[2]);
      R(px + 9, py - 1, 4, 2, '#A89A78');
    } else {
      /* Water-stained half-ripped Tenna showbill with dangling shred */
      R(px + 1, py + 2, 13, 4, '#6A583E'); /* water stain band */
      R(px + 4, py + 7, 8, 5, '#E2D8C2');
      R(px + 5, py + 9, 6, 2, '#1A161E'); R(px + 6, py + 9, 4, 1, '#FFFFFF'); /* tiny Tenna smile */
      R(px + 4, py + 16, 3, 5, '#7E6C50'); R(px + 5, py + 19, 2, 3, '#A6967A'); /* hanging paper shred */
    }
    R(px + 4, py + 21, 1, 3, '#26211A'); R(px + 10, py + 21, 1, 2, '#26211A');
  }

  function drawCrookedFrame(R, fx, fy, floorY?) {
    /* Crooked empty picture frame hanging askew on drywall + fallen frame/glass shards below (Ref #7) */
    for (var fi = 0; fi < 12; fi++) {
      var ox = fx + fi, oy = fy + ((fi / 3) | 0);
      R(ox, oy, 2, 2, '#282218');
      R(ox - 4, oy + 14, 2, 2, '#282218');
    }
    for (var fj = 0; fj < 14; fj++) {
      var lx = fx - ((fj / 3) | 0), ly = fy + fj;
      R(lx, ly, 2, 2, '#282218');
      R(lx + 11, ly + 4, 2, 2, '#282218');
    }
    R(fx + 1, fy + 3, 9, 11, '#443E32');
    R(fx + 2, fy + 5, 6, 7, '#3C362C');
    /* Fallen broken frame wood, glass glints & plaster rubble directly on sage floor below */
    if (floorY) {
      R(fx - 2, floorY + 2, 4, 2, '#241E16'); R(fx + 5, floorY + 4, 3, 1, '#241E16');
      R(fx + 1, floorY + 5, 2, 2, '#7C9896'); R(fx + 8, floorY + 2, 2, 1, '#B4CECA');
      R(fx - 4, floorY + 6, 1, 1, '#9EB8B4'); R(fx + 10, floorY + 6, 2, 2, DW[2]);
      R(fx + 3, floorY + 8, 1, 1, DW[4]); R(fx + 7, floorY + 7, 1, 1, '#A6C0BC');
    }
  }

  PAINT.g_hall = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y, px, py;

    /* 1. Zone-specific Floor Planes */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') { R(X, Y, T, T, '#08060C'); continue; }

      if (ch === '.') {
        /* Calmer dark plum 90s retro carpet: ~40% less noise, muted mauve #7A4A6A loops, cyan in <= 1/4 motifs (item #27) */
        R(X, Y, T, T, PL[2]);
        for (py = 0; py < T; py += 4) for (px = 0; px < T; px += 4) {
          var ph = hash(x * 4 + (px >> 2), y * 4 + (py >> 2), 11);
          if (ph < 0.28) R(X + px, Y + py, 2, 2, PL[1]);
          else if (ph > 0.84) R(X + px, Y + py, 2, 1, PL[3]);
        }
        var mPick = (hash(x, y, 14) * 10) | 0;
        var flip = hash(x, y, 15) > 0.5;
        var fx0 = function (u) { return flip ? (X + 14 - u) : (X + u); };
        if (mPick === 0) {
          /* 1px outlined mauve loop 7px wide */
          R(fx0(3), Y + 4, 7, 1, '#7A4A6A'); R(fx0(3), Y + 8, 7, 1, '#7A4A6A');
          R(fx0(2), Y + 5, 1, 3, '#7A4A6A'); R(fx0(10), Y + 5, 1, 3, '#643A58');
          R(fx0(11), Y + 12, 2, 1, '#925478');
        } else if (mPick === 1) {
          /* Outlined 6px mauve ribbon loop + soft rose speck */
          R(fx0(4), Y + 5, 6, 1, '#7A4A6A'); R(fx0(4), Y + 10, 6, 1, '#643A58');
          R(fx0(3), Y + 6, 1, 4, '#7A4A6A'); R(fx0(10), Y + 6, 1, 4, '#7A4A6A');
          R(fx0(5), Y + 7, 4, 1, '#8E587C'); R(fx0(2), Y + 3, 1, 1, '#A4708E');
        } else if (mPick === 2) {
          /* Sole 1-in-4 soft cyan accent loop + muted violet ring */
          R(fx0(4), Y + 4, 6, 1, '#7A4A6A'); R(fx0(4), Y + 8, 6, 1, '#643A58');
          R(fx0(3), Y + 5, 1, 3, '#7A4A6A'); R(fx0(10), Y + 5, 1, 3, '#643A58');
          R(fx0(9), Y + 11, 3, 1, '#4C9298'); R(fx0(11), Y + 10, 2, 1, '#62AEB2');
        } else if (mPick === 3) {
          /* Low-contrast mauve wave arc + cream fleck */
          R(fx0(2), Y + 6, 4, 1, '#7A4A6A'); R(fx0(5), Y + 7, 4, 1, '#8A5274');
          R(fx0(8), Y + 6, 4, 1, '#7A4A6A'); R(fx0(4), Y + 12, 2, 1, '#A88C84');
        } else if (mPick === 4) {
          /* Delicate 8px outlined oval loop */
          R(fx0(3), Y + 5, 8, 1, '#7A4A6A'); R(fx0(3), Y + 9, 8, 1, '#643A58');
          R(fx0(2), Y + 6, 1, 3, '#7A4A6A'); R(fx0(11), Y + 6, 1, 3, '#643A58');
          R(fx0(12), Y + 12, 1, 1, '#A4708E');
        } else if (mPick === 5) {
          /* Quiet plum breather with two faint mauve flecks */
          R(fx0(4), Y + 5, 2, 1, '#6E4678'); R(fx0(10), Y + 11, 2, 1, '#7A4A6A');
        }
        /* mPick 6..9: calm plain plum carpet tiles! */
        /* Muted rose-burgundy scalloped sawtooth molding along corridor south edge (y=19, Ref #2!) */
        if (y === 19 && at(room, x, y + 1) === '#') {
          R(X, Y + 6, T, 1, '#A8425E');
          R(X, Y + 7, T, 2, '#882744');
          R(X, Y + 9, T, 1, '#521428');
          R(X, Y + 10, T, 5, '#220914');
          for (var sx = 0; sx < T; sx += 8) {
            R(X + sx + 1, Y + 10, 6, 1, '#8E2844');
            R(X + sx + 2, Y + 11, 4, 1, '#6E1C34');
            R(X + sx + 3, Y + 12, 2, 2, '#4E1124');
            R(X + sx + 3, Y + 10, 2, 1, '#B44C68');
          }
          R(X, Y + 15, T, 1, '#12050B');
        }
      } else if (ch === ',') {
        /* Plush muted burgundy-plum broadcast carpet runner with damask weave (pulled ~22% toward dusk/violet) */
        R(X, Y, T, T, '#7D1932');
        /* Subtle darkened foot-traffic sheen down center row (y=16), interrupted by scuffs */
        if (y === 16) R(X, Y + 3, T, 10, '#6F162C');
        /* Intricate repeating star-and-scroll damask weave */
        if ((x & 1) === 0) {
          R(X + 6, Y + 6, 4, 2, '#8B1F3B'); R(X + 7, Y + 5, 2, 4, '#8B1F3B');
          R(X + 2, Y + 3, 3, 1, '#6A1327'); R(X + 11, Y + 11, 3, 1, '#6A1327');
          R(X + 3, Y + 11, 2, 2, '#6A1327'); R(X + 11, Y + 3, 2, 2, '#6A1327');
        } else {
          R(X + 3, Y + 4, 3, 1, '#8B1F3B'); R(X + 10, Y + 10, 3, 1, '#8B1F3B');
          R(X + 6, Y + 7, 4, 1, '#6A1327'); R(X + 7, Y + 6, 2, 3, '#6A1327');
          R(X + 2, Y + 11, 2, 1, '#8B1F3B'); R(X + 12, Y + 4, 2, 1, '#8B1F3B');
        }
        /* Plush top highlight border & deep velvet bottom edge */
        if (at(room, x, y - 1) !== ',') {
          R(X, Y, T, 2, CR[4]);
          R(X, Y + 2, T, 1, '#922842');
        }
        if (at(room, x, y + 1) !== ',') {
          R(X, Y + 12, T, 2, '#611325');
          R(X, Y + 14, T, 2, CR[0]);
        }
        /* Muted antique-brass carpet fringe tassels at Rank T (x=52) end (x=14 meets the doorway sill below) */
        if (x === 52) {
          R(X + 13, Y, 3, T, '#52101F');
          R(X + 12, Y, 1, T, '#C49A42');
          for (var fy2 = 0; fy2 < T; fy2 += 3) {
            R(X + 14, Y + fy2, 2, 2, '#C49A42');
            R(X + 15, Y + fy2, 1, 1, '#DFC46C');
          }
        }
      } else if (bayFloorKind(x, y)) {
        /* Distinct per-stage floors keyed by BAY_FLOOR rect (item #22 — zero recycled floors!) */
        var bk = bayFloorKind(x, y);
        if (bk === 'Z') {
          /* Stage Z: black boards with a gaffer grid */
          R(X, Y, T, T, '#0F0F16');
          R(X, Y + 7, T, 1, '#07070B'); R(X, Y + 15, T, 1, '#07070B');
          R(X + ((y & 1) ? 7 : 12), Y, 1, 7, '#08080D');
          R(X, Y + 1, T, 1, '#1A1A26'); R(X, Y + 8, T, 1, '#181822');
          if (y === 4 || y === 8) R(X, Y + 14, T, 1, '#3C3626');
          if (x === 18 || x === 20) R(X + 1, Y, 1, T, '#3C3626');
          if ((y === 4 || y === 8) && (x === 18 || x === 20)) R(X, Y + 13, 3, 3, '#7C6C3A');
        } else if (bk === 'C-') {
          /* Stage C-: grey office carpet tiles, ONE tile noticeably rotated (19,24) */
          var rotC = (x === 19 && y === 24);
          var cTone = ((x + y) & 1) ? '#323540' : '#3C404C';
          R(X, Y, T, T, cTone);
          if (rotC) {
            for (px = 2; px < 15; px += 3) R(X + px, Y + 1, 1, 14, '#2A2D38');
            R(X + 1, Y + 1, 14, 1, '#4C5160');
          } else {
            for (py = 2; py < 15; py += 3) R(X + 1, Y + py, 14, 1, ((x + y) & 1) ? '#2A2D38' : '#343844');
          }
          R(X, Y, T, 1, '#20222A'); R(X, Y, 1, T, '#20222A');
        } else if (bk === 'C') {
          /* Stage C: speckled pale-beige/grey lunchroom vinyl tiles */
          R(X, Y, T, T, ((x + y) & 1) ? '#5A5854' : '#64625C');
          R(X, Y, T, 1, '#44423E'); R(X, Y, 1, T, '#44423E');
          R(X + 1, Y + 1, 14, 1, '#72706A');
          for (var spC = 0; spC < 6; spC++) {
            var spx = 2 + ((hash(x, y, 71 + spC) * 12) | 0);
            var spy = 2 + ((hash(x, y, 81 + spC) * 12) | 0);
            R(X + spx, Y + spy, 1, 1, (spC % 3 === 0) ? '#32302E' : (spC % 3 === 1) ? '#8A867C' : '#967058');
          }
        } else if (bk === 'B-') {
          /* Stage B-: peeling pale-blue painted "ocean" boards exposing raw timber beneath */
          R(X, Y, T, T, '#2B5668');
          R(X, Y + 5, T, 1, '#1A3442'); R(X, Y + 11, T, 1, '#1A3442');
          R(X, Y + 1, T, 1, '#3D768C'); R(X, Y + 6, T, 1, '#386C80');
          var phB = hash(x, y, 88);
          if (phB > 0.48) {
            R(X + 3, Y + 2, 7, 3, '#523C2C'); R(X + 4, Y + 2, 5, 1, '#6E523C'); /* peeled wood */
            R(X + 9, Y + 2, 2, 2, '#7AC2D4'); /* curled blue paint chip */
          }
          if (phB < 0.35) { R(X + 6, Y + 8, 8, 3, '#4A3628'); R(X + 5, Y + 8, 2, 2, '#6AB0C4'); }
        } else if (bk === 'B') {
          /* Stage B: humble muted shabby linoleum (keep!) */
          for (py = 0; py < T; py += 8) for (px = 0; px < T; px += 8) {
            var oddB = (((X + px) >> 3) + ((Y + py) >> 3)) & 1;
            R(X + px, Y + py, 8, 8, oddB ? '#625650' : '#7E7268');
            R(X + px, Y + py, 8, 1, oddB ? '#70625C' : '#8C7E74');
            R(X + px + 7, Y + py, 1, 8, '#483E3A'); R(X + px, Y + py + 7, 8, 1, '#483E3A');
          }
        } else if (bk === 'A-') {
          /* Stage A-: warm herringbone recital parquet */
          R(X, Y, T, T, '#5A3A26');
          for (py = 0; py < T; py += 4) for (px = 0; px < T; px += 8) {
            var hOdd = ((px >> 3) + (py >> 2)) & 1;
            R(X + px, Y + py, 7, 3, hOdd ? '#6E4930' : '#4E3120');
            R(X + px, Y + py, 7, 1, hOdd ? '#845A3C' : '#64422B');
            R(X + px + 7, Y + py, 1, 4, '#2E1B12'); R(X + px, Y + py + 3, 8, 1, '#2E1B12');
          }
        } else if (bk === 'A') {
          /* Stage A: dark green library baize with parallel book-trolley wheel tracks */
          R(X, Y, T, T, '#234232');
          for (var bf = 0; bf < 5; bf++) {
            var bfx = (hash(x, y, 91 + bf) * 14) | 0, bfy = (hash(x, y, 96 + bf) * 14) | 0;
            R(X + bfx, Y + bfy, 2, 1, (bf & 1) ? '#2C523E' : '#1B3427');
          }
          if (x === 45 || x === 47) {
            /* Parallel flattened trolley tracks running up to THE BOOK shelf */
            R(X + 6, Y, 2, T, '#193024'); R(X + 8, Y, 1, T, '#2F5A44');
          }
        } else {
          /* Stage S: miniature 2px cream-and-plum dollhouse checkerboard (item #22 & #36!) */
          for (py = 0; py < T; py += 2) for (px = 0; px < T; px += 2) {
            var dOdd = (((X + px) >> 1) + ((Y + py) >> 1)) & 1;
            R(X + px, Y + py, 2, 2, dOdd ? '#382B3A' : '#8A7E78');
          }
        }
      } else if (ch === 'g') {
        /* Green Room dusk-violet-muted tiles: warm dusk apricot & muted sage crossed by soft mint shafts */
        for (py = 0; py < T; py += 8) for (px = 0; px < T; px += 8) {
          var wx = X + px, wy = Y + py;
          var odd = ((wx >> 3) + (wy >> 3)) & 1;
          var diag = (wx + wy) % 136;
          var inBeam = (diag >= 14 && diag < 54) || (diag >= 84 && diag < 114);
          var coreBeam = (diag >= 20 && diag < 48) || (diag >= 90 && diag < 108);
          var col;
          if (inBeam) {
            col = odd ? (coreBeam ? '#547058' : '#49624E') : (coreBeam ? '#6E806A' : '#617360');
          } else {
            col = odd ? '#68493E' : '#795A4E';
          }
          R(wx, wy, 8, 8, col);
          R(wx, wy, 8, 1, inBeam ? (odd ? '#66846A' : '#80927C') : (odd ? '#7A584C' : '#8C6C5E'));
          R(wx + 7, wy, 1, 8, inBeam ? '#33483A' : '#47322C');
          R(wx, wy + 7, 8, 1, inBeam ? '#33483A' : '#47322C');
        }
      } else if (ch === 'p') {
        /* Dark Diagonal-Planked Soundstage Floor (Rank T Sanctum & throats) */
        var sanctum = x >= 53;
        R(X, Y, T, T, sanctum ? '#14182C' : DP[2]);
        for (py = 0; py < T; py++) {
          for (px = 0; px < T; px++) {
            var d1 = (X + px + Y + py) % 10;
            var plankId = ((X + px + Y + py) / 10) | 0;
            if (d1 === 0) {
              R(X + px, Y + py, 1, 1, sanctum ? '#070914' : DP[0]);
            } else if (d1 === 1) {
              R(X + px, Y + py, 1, 1, sanctum ? '#242C50' : DP[3]);
            } else if ((plankId & 1) === 0 && d1 > 5) {
              R(X + px, Y + py, 1, 1, sanctum ? '#1A203A' : DP[1]);
            }
          }
        }
        if (hash(x, y, 37) > 0.72) {
          R(X + 6, Y + 5, 2, 1, DP[0]);
          R(X + 8, Y + 7, 1, 1, DP[4]);
        }
      } else if (ch === 's') {
        /* Abandoned Secret Backstage Muted Sage 8x8 Ceramic Tiles + heavy grime & 9 missing/cracked tiles (item #35!) */
        R(X, Y, T, T, SG[2]);
        for (py = 0; py < T; py += 8) for (px = 0; px < T; px += 8) {
          var sh2 = hash(x * 2 + (px >> 3), y * 2 + (py >> 3), 47);
          R(X + px, Y + py, 7, 7, sh2 < 0.25 ? SG[1] : sh2 > 0.82 ? SG[3] : SG[2]);
          R(X + px, Y + py, 7, 1, SG[3]);
          R(X + px + 7, Y + py, 1, 8, SG[0]);
          R(X + px, Y + py + 7, 8, 1, SG[0]);
        }
        /* Darken 2 rows of grime along every alcove wall edge */
        if (at(room, x, y - 1) === '#') { R(X, Y, T, 2, '#0E1413'); R(X, Y + 2, T, 2, '#18201E'); }
        if (at(room, x, y + 1) === '#') { R(X, Y + 14, T, 2, '#0E1413'); R(X, Y + 12, T, 2, '#18201E'); }
        if (at(room, x - 1, y) === '#') { R(X, Y, 2, T, '#0E1413'); R(X + 2, Y, 2, T, '#18201E'); }
        if (at(room, x + 1, y) === '#') { R(X + 14, Y, 2, T, '#0E1413'); R(X + 12, Y, 2, T, '#18201E'); }
        /* 9 high-contrast cracked/missing sage tiles exposing #0A0D0C concrete subfloor */
        for (var abi = 0; abi < ALCOVE_BROKEN.length; abi++) {
          if (ALCOVE_BROKEN[abi][0] === x && ALCOVE_BROKEN[abi][1] === y) {
            var qx = (abi & 1) ? 8 : 0, qy = (abi & 2) ? 8 : 0;
            R(X + qx, Y + qy, 8, 8, '#0A0D0C');
            R(X + qx + 1, Y + qy + 1, 6, 6, '#141918');
            R(X + qx + 2, Y + qy + 2, 3, 2, '#0A0D0C');
            R(X + qx + 1, Y + qy + 6, 3, 1, SG[4]); /* snapped ceramic lip */
            if (abi % 3 === 0) {
              R(X + ((qx + 8) & 8), Y + qy, 7, 7, '#0A0D0C');
              R(X + ((qx + 8) & 8) + 2, Y + qy + 3, 4, 2, SG[1]);
            }
          }
        }
        /* Dark cast-iron manhole ring under HALL_AT.hatch (4,25) */
        if (x === 4 && y === 25) {
          blob(R, X + 8, Y + 9, 7, 5, '#121514');
          blob(R, X + 8, Y + 8, 6, 4, '#242928');
          R(X + 5, Y + 8, 6, 1, '#0E1110');
        }
      } else if (ch === 'v') {
        /* Eerie Ref #8 Glitch-Tree Horizon Void — broken cobalt planks at 14 varied VOID_PLANK_END lengths + splinters (item #34!) */
        var edgeL = at(room, x - 1, y) === 'p', edgeR = at(room, x + 1, y) === 'p';
        var edgeT = at(room, x, y - 1) === 'p', edgeB = at(room, x, y + 1) === 'p';
        var onEdge = edgeL || edgeR || edgeT || edgeB;
        var horizonY = 16 * T + 4;
        if (onEdge) {
          R(X, Y, T, T, '#14182C');
          for (py = 0; py < T; py++) for (px = 0; px < T; px++) {
            var d2 = (X + px + Y + py) % 10;
            if (d2 === 0) R(X + px, Y + py, 1, 1, '#070914');
            else if (d2 === 1) R(X + px, Y + py, 1, 1, '#242C50');
          }
          for (var gb = 0; gb < T; gb += 2) {
            var idxV = (y * 8 + (gb >> 1) + x * 3) % 14;
            var pLenL = VOID_PLANK_END[idxV];
            var pLenR = VOID_PLANK_END[(idxV + 5) % 14];
            var pLenT = VOID_PLANK_END[(x * 4 + (gb >> 1)) % 14];
            var pLenB = VOID_PLANK_END[(x * 4 + (gb >> 1) + 7) % 14];
            var gx0 = edgeL ? pLenL : 0;
            var gx1 = edgeR ? (T - pLenR) : T;
            if (edgeT && gb < (pLenT & 12)) continue;
            if (edgeB && gb > T - (pLenB & 12)) continue;
            if (gx1 > gx0) {
              var wyV = Y + gb;
              var vcol = wyV < horizonY ? ((gb & 2) ? '#64A270' : '#78B884') : ((gb & 2) ? '#9CD4A4' : '#B4E4B4');
              R(X + gx0, Y + gb, gx1 - gx0, 2, vcol);
              /* Crisp cobalt plank splinters poking past break edge */
              if (edgeL && gx0 > 1 && gx0 < T - 2) { R(X + gx0, Y + gb, 2, 1, '#242C50'); R(X + gx0 + 2, Y + gb, 1, 1, '#14182C'); }
              if (edgeR && gx1 > 2 && gx1 < T - 1) { R(X + gx1 - 2, Y + gb, 2, 1, '#242C50'); R(X + gx1 - 3, Y + gb, 1, 1, '#14182C'); }
            }
          }
        } else {
          for (var vy = 0; vy < T; vy++) {
            var wyV2 = Y + vy;
            if (wyV2 < horizonY - 2) R(X, wyV2, T, 1, (wyV2 > horizonY - 12 && (wyV2 & 1)) ? '#88C894' : '#78B884');
            else if (wyV2 < horizonY) R(X, wyV2, T, 1, '#4A805A');
            else if (wyV2 === horizonY) R(X, wyV2, T, 1, '#2E563C');
            else R(X, wyV2, T, 1, ((wyV2 & 3) === 0) ? '#A2DAA8' : '#B4E4B4');
          }
        }
      }
    }

    /* 1b. Continuous Room-Space Floor Storytelling Features (Refs #3, #5, #6, #7, #8) */
    /* (0) Stepped dusk-violet stone & antique-brass doorway threshold sill bridging x=13 (checker) and x=14 (carpet corridor) */
    var thX = 14 * T - 6;
    var thTop = 12 * T;
    var thBot = 20 * T;
    /* Soft transition wear/shadow on both sides so the room steps down into the corridor */
    g.globalAlpha = 0.16; R(thX - 5, thTop, 5, thBot - thTop, '#090912');
    g.globalAlpha = 0.34; R(thX - 2, thTop, 2, thBot - thTop, '#090912');
    g.globalAlpha = 0.32; R(thX + 12, thTop, 2, thBot - thTop, '#090912');
    g.globalAlpha = 0.14; R(thX + 14, thTop, 4, thBot - thTop, '#090912');
    g.globalAlpha = 1;
    /* Stone sill body, stepped bevel & mortar joints */
    R(thX, thTop, 12, thBot - thTop, '#211834');
    R(thX + 1, thTop, 10, thBot - thTop, '#2E243E');
    R(thX + 1, thTop, 2, thBot - thTop, '#463858');
    R(thX + 10, thTop, 1, thBot - thTop, '#161022');
    R(thX, thTop, 1, thBot - thTop, '#0E0A16');
    R(thX + 11, thTop, 1, thBot - thTop, '#0E0A16');
    for (var jy = thTop + 16; jy < thBot; jy += 16) {
      R(thX + 1, jy, 10, 1, '#161022');
      R(thX + 1, jy + 1, 9, 1, '#3D3050');
    }
    /* Stepped end-cap piers anchoring north (y=12) and south (y=19) walls */
    R(thX - 1, thTop, 14, 6, '#1A1424'); R(thX, thTop + 1, 12, 4, '#362A48'); R(thX + 1, thTop + 1, 10, 1, '#544468');
    R(thX - 1, thBot - 10, 14, 10, '#1A1424'); R(thX, thBot - 9, 12, 8, '#322642'); R(thX + 1, thBot - 9, 10, 1, '#504062');
    /* Inset tarnished antique-brass threshold strip + rivets */
    R(thX + 4, thTop + 6, 4, thBot - thTop - 16, '#5A4222');
    R(thX + 5, thTop + 6, 2, thBot - thTop - 16, '#9A7638');
    R(thX + 5, thTop + 6, 1, thBot - thTop - 16, '#C8A458');
    for (var rvy = thTop + 10; rvy < thBot - 12; rvy += 12) {
      R(thX + 5, rvy, 1, 1, '#DFC46C');
      R(thX + 6, rvy + 1, 1, 1, '#4E381B');
    }
    /* Carpet runner threshold border (y=15..17): stepped velvet & brass frame tying the runner to the sill */
    var rtY = 15 * T, rtH = 3 * T;
    R(thX + 9, rtY - 1, 10, rtH + 2, '#1A0C18');
    R(thX + 9, rtY, 9, rtH, '#52101F');
    R(thX + 10, rtY, 2, rtH, '#C49A42');
    R(thX + 10, rtY, 1, rtH, '#DFC46C');
    R(thX + 12, rtY + 1, 5, rtH - 2, '#7B1A32');
    R(thX + 16, rtY, 1, rtH, '#9A7638');
    R(thX + 17, rtY, 2, rtH, '#C49A42');
    for (var rfr = rtY + 1; rfr < rtY + rtH - 1; rfr += 3) {
      R(thX + 19, rfr, 2, 2, '#B08A38');
      R(thX + 20, rfr, 1, 1, '#DFC46C');
    }
    R(thX + 10, rtY, 9, 2, '#963B51');
    R(thX + 10, rtY + rtH - 2, 9, 2, '#330A14');

    /* (i) Stepped Octagonal crimson-and-gold Tenna Star Broadcast Mat (MAT_ROWS) w/ gold fringe + 1 kicked tassel (item #32!) */
    var pmx = 7 * T + 8, pmy = 14 * T + 11;
    for (var mri = 0; mri < MAT_ROWS.length; mri++) {
      var mdy = MAT_ROWS[mri][0], mhw = MAT_ROWS[mri][1];
      R(pmx - mhw - 1, pmy + mdy, (mhw + 1) * 2, 1, '#420E1C');
      R(pmx - mhw, pmy + mdy, mhw * 2, 1, (mri === 0 || mri === MAT_ROWS.length - 1) ? '#C49A42' : '#7B1A32');
      if (mri > 0 && mri < MAT_ROWS.length - 1) {
        R(pmx - mhw, pmy + mdy, 2, 1, '#C49A42');
        R(pmx + mhw - 2, pmy + mdy, 2, 1, '#C49A42');
      }
      /* Gold fringe tassels every 3px along outer left/right edges */
      if (mri > 1 && mri < MAT_ROWS.length - 2 && (mri % 3 === 0)) {
        R(pmx - mhw - 3, pmy + mdy, 2, 1, '#C49A42');
        if (mri === 15) {
          /* One tassel kicked askew! */
          R(pmx + mhw + 2, pmy + mdy + 1, 3, 1, '#DFC46C');
          R(pmx + mhw + 4, pmy + mdy + 2, 2, 1, '#C49A42');
        } else {
          R(pmx + mhw + 1, pmy + mdy, 2, 1, '#C49A42');
        }
      }
    }
    for (var mfx = -9; mfx <= 9; mfx += 3) {
      R(pmx + mfx, pmy - 13, 1, 2, '#C49A42');
      R(pmx + mfx, pmy + 12, 1, 2, '#C49A42');
    }
    R(pmx - 7, pmy - 1, 15, 2, '#C49A42'); R(pmx - 1, pmy - 6, 3, 12, '#C49A42');
    R(pmx - 4, pmy - 3, 9, 6, '#DFC46C'); R(pmx - 2, pmy - 4, 5, 8, '#DFC46C');
    R(pmx - 1, pmy - 1, 3, 2, '#7B1A32');

    /* (i-b) Corridor Red Runner Storytelling: Walk-of-Fame stars, dolly tracks, cue card, confetti & scuffs (item #28!) */
    /* Walk-of-Fame 7px gold star plaques with rank letters at each bay doorway */
    var wof: any[] = [
      [19 * T + 8, 15 * T + 3, 'Z'], [28 * T + 8, 15 * T + 3, 'C'],
      [37 * T + 8, 15 * T + 3, 'B'], [46 * T + 8, 15 * T + 3, 'A'],
      [19 * T + 8, 17 * T + 7, 'C'], [28 * T + 8, 17 * T + 7, 'B'],
      [37 * T + 8, 17 * T + 7, 'A'], [46 * T + 8, 17 * T + 7, 'S'],
      [51 * T + 4, 16 * T + 5, 'T']
    ];
    for (var wi = 0; wi < wof.length; wi++) {
      var wxW = wof[wi][0], wyW = wof[wi][1];
      R(wxW - 4, wyW - 1, 9, 7, '#420E1C'); R(wxW - 3, wyW, 7, 5, '#C49A42');
      R(wxW - 1, wyW - 2, 3, 9, '#C49A42'); R(wxW - 4, wyW + 2, 9, 1, '#DFC46C');
      glyphWord(R, wof[wi][2], wxW, wyW, '#330A14', 1);
    }
    /* Two parallel darker 1px dolly tracks on y=15/17 starting from cameras (15,18) & (50,18) and fading out */
    for (var dt1 = 0; dt1 < 180; dt1 += 2) {
      if (dt1 > 110 && (dt1 & 2)) continue;
      if (dt1 > 150 && (dt1 % 6)) continue;
      R(15 * T + 8 + dt1, 15 * T + 12, 2, 1, '#531020');
      R(15 * T + 8 + dt1, 17 * T + 3, 2, 1, '#531020');
    }
    for (var dt2 = 0; dt2 < 170; dt2 += 2) {
      if (dt2 > 105 && (dt2 & 2)) continue;
      if (dt2 > 140 && (dt2 % 6)) continue;
      R(50 * T + 6 - dt2, 15 * T + 12, 2, 1, '#531020');
      R(50 * T + 6 - dt2, 17 * T + 3, 2, 1, '#531020');
    }
    /* Scuffed footprint trail breaking center sheen along y=16 */
    for (var rfp = 0; rfp < 24; rfp++) {
      var rfpx = 16 * T + 4 + rfp * 22 + ((hash(rfp, 1, 28) * 6) | 0);
      var rfpy = 16 * T + 5 + ((rfp & 1) ? 4 : 0);
      R(rfpx, rfpy, 4, 2, '#561022'); R(rfpx + 1, rfpy, 2, 1, '#450B17');
    }
    /* Dropped cue card near x=30 + confetti & paper streamer spill near Rank T end */
    R(30 * T + 5, 16 * T + 10, 7, 5, '#3A0A14'); R(30 * T + 4, 16 * T + 9, 7, 5, '#D8CEBA');
    R(30 * T + 5, 16 * T + 10, 5, 1, '#C8283C'); R(30 * T + 5, 16 * T + 12, 4, 1, '#68606E');
    var conf: any[] = [
      [49 * T + 6, 15 * T + 8, '#F6DF86'], [50 * T + 3, 16 * T + 4, '#66E8F0'],
      [50 * T + 11, 17 * T + 2, '#FF8CE0'], [51 * T + 2, 15 * T + 11, '#F6DF86'],
      [51 * T + 10, 16 * T + 12, '#88F8A4'], [49 * T + 13, 17 * T + 6, '#FF8CE0']
    ];
    for (var cfi = 0; cfi < conf.length; cfi++) {
      R(conf[cfi][0], conf[cfi][1], 2, 1, conf[cfi][2]);
      if (cfi < 2) { R(conf[cfi][0] + 2, conf[cfi][1] + 1, 3, 1, conf[cfi][2]); R(conf[cfi][0] + 5, conf[cfi][1], 2, 1, conf[cfi][2]); }
    }

    /* (ii) Visible Ref #7 oval iron manhole, fallen face-down poster & coiled phone cord to wall jack in Alcove */
    var mhx = 7 * T + 8, mhy = 26 * T + 8;
    blob(R, mhx, mhy, 12, 8, '#192220');
    blob(R, mhx, mhy, 9, 6, '#0E1211');
    blob(R, mhx, mhy - 1, 8, 5, '#28302E');
    R(mhx - 6, mhy - 2, 12, 1, '#3D4845');
    R(mhx - 5, mhy - 1, 10, 1, '#121615'); R(mhx - 5, mhy + 1, 10, 1, '#121615');
    R(mhx - 1, mhy - 4, 2, 7, '#181E1D'); R(mhx + 4, mhy - 1, 2, 1, '#0A0D0C'); /* lift slot */
    /* Fallen face-down poster on alcove sage tiles at (5,24) */
    R(5 * T + 3, 24 * T + 4, 13, 10, '#0C100F');
    R(5 * T + 2, 24 * T + 3, 13, 9, '#B8AE98'); R(5 * T + 3, 24 * T + 4, 11, 7, '#CCC2AC');
    R(5 * T + 4, 24 * T + 7, 8, 1, '#9E947E'); R(5 * T + 11, 24 * T + 3, 4, 3, '#7C8E88'); /* curled corner */
    /* Coiled 1px zig-zag phone cord running from phone (10,26) east to wall jack on alcove east wall (x=12*T) */
    for (var pcx = 10 * T + 12; pcx < 12 * T - 2; pcx += 2) {
      var pcy = 26 * T + 7 + (((pcx >> 1) & 1) ? -1 : 1);
      R(pcx, pcy + 1, 2, 1, '#080A0A');
      R(pcx, pcy, 1, 2, '#1C1E24'); R(pcx + 1, pcy, 1, 1, '#3E424E');
    }
    R(12 * T - 3, 26 * T + 5, 3, 5, '#4A463C'); R(12 * T - 2, 26 * T + 6, 1, 3, '#101014'); /* wall jack */

    /* (iii) Stage Z (16..22, 3..10): crumpled discarded certificates around bin (17,5) + chain from pen (21,5) to wall hole */
    var zCrump: any[] = [[16 * T + 7, 5 * T + 11], [17 * T + 2, 6 * T + 4], [18 * T + 1, 5 * T + 12], [17 * T + 12, 4 * T + 10], [16 * T + 11, 4 * T + 6]];
    for (var zci = 0; zci < zCrump.length; zci++) {
      var zcx = zCrump[zci][0], zcy = zCrump[zci][1];
      R(zcx, zcy, 4, 3, '#100C18'); R(zcx, zcy, 3, 2, '#EAE2CE'); R(zcx + 1, zcy, 1, 1, '#FFFFFF');
      if ((zci & 1) === 0) R(zcx + 2, zcy + 1, 1, 1, '#C82C3E');
    }
    /* Beaded silver chain running across Stage Z planks from pen (21,5) to dark wall hole at east wall (23*T) */
    for (var chx = 21 * T + 12; chx < 23 * T - 1; chx += 2) {
      var chy = 5 * T + 10 - (((chx - 21 * T - 12) / 6) | 0);
      R(chx, chy + 1, 2, 1, '#08060E');
      R(chx, chy, 1, 1, ((chx >> 1) & 1) ? '#D8E2EE' : '#8C98A8');
    }
    R(23 * T - 2, 5 * T + 6, 2, 4, '#050408'); R(23 * T - 2, 5 * T + 6, 1, 1, '#3E4658');

    /* (iv) Stage C- (16..22, 22..28): dusty Ref #6 footprints trailing up to prize1 (19,26) */
    for (var fp1 = 0; fp1 < 5; fp1++) {
      var fpy1 = 22 * T + 12 + fp1 * 10;
      var fpx1 = 19 * T + 6 + ((fp1 & 1) ? 4 : -1);
      R(fpx1, fpy1, 2, 3, '#585E70'); R(fpx1, fpy1 + 4, 2, 1, '#424858');
    }

    /* (v) Stage C (25..31, 3..10): contestant floor marks 1 2 3 + dusty footprints up to prize2 (28,5) */
    var cMarks: any[] = [[27, '1', '#E0B83C'], [28, '2', '#4CC8D4'], [29, '3', '#E0B83C']];
    for (var cmi = 0; cmi < 3; cmi++) {
      var cmx = cMarks[cmi][0] * T + 3, cmy = 7 * T + 3, cmc = cMarks[cmi][2];
      R(cmx, cmy, 10, 10, '#141728');
      R(cmx, cmy, 10, 1, cmc); R(cmx, cmy + 9, 10, 1, cmc);
      R(cmx, cmy, 1, 10, cmc); R(cmx + 9, cmy, 1, 10, cmc);
      glyphWord(R, cMarks[cmi][1], cmx + 5, cmy + 2, cmc, 1);
    }
    for (var fp2 = 0; fp2 < 4; fp2++) {
      var fpy2 = 9 * T - fp2 * 10;
      var fpx2 = 28 * T + 6 + ((fp2 & 1) ? 4 : -1);
      R(fpx2, fpy2, 2, 3, '#585E70'); R(fpx2, fpy2 - 2, 2, 1, '#424858');
    }

    /* (vi) Stage B- (25..31, 22..28): dry turquoise painted-cardboard "ocean wave" stage rug + cardboard kelp flat */
    var rx0 = 26 * T + 4, ry0 = 24 * T + 6, rw0 = 4 * T + 8, rh0 = 3 * T + 2;
    R(rx0 - 1, ry0 - 1, rw0 + 2, rh0 + 2, '#0B0D18');
    R(rx0, ry0, rw0, rh0, '#2A8CA0');
    R(rx0 + 2, ry0 + 2, rw0 - 4, rh0 - 4, '#38AAC0');
    /* Painted wavy cartoon ocean arcs + taped cardboard corners */
    for (var wvy = 0; wvy < 4; wvy++) {
      for (var wvx = 4; wvx < rw0 - 8; wvx += 10) {
        R(rx0 + wvx, ry0 + 6 + wvy * 11, 5, 1, '#1C5C70');
        R(rx0 + wvx + 2, ry0 + 5 + wvy * 11, 3, 1, '#7CEAF4');
        R(rx0 + wvx + 5, ry0 + 7 + wvy * 11, 4, 1, '#1C5C70');
      }
    }
    R(rx0 - 1, ry0 + 1, 4, 2, '#D8C078'); R(rx0 + rw0 - 3, ry0 + 1, 4, 2, '#D8C078');
    R(rx0 - 1, ry0 + rh0 - 3, 4, 2, '#D8C078'); R(rx0 + rw0 - 3, ry0 + rh0 - 3, 4, 2, '#D8C078');
    /* Tiny painted cardboard kelp flat tucked behind the wave rug */
    R(26 * T + 7, 23 * T + 10, 4, 12, '#1A4E36'); R(26 * T + 8, 23 * T + 9, 2, 11, '#3CA66A');
    R(26 * T + 6, 23 * T + 13, 2, 4, '#2E8052'); R(26 * T + 10, 23 * T + 15, 2, 4, '#2E8052');
    /* Stage B- non-solid beach decals replacing duplicate purple couch: striped beach chair (26,27), empty fish-food tin & seashell (item #24!) */
    var bcx = 26 * T + 2, bcy = 27 * T + 2;
    R(bcx + 1, bcy + 9, 12, 3, '#101820'); /* shadow */
    R(bcx + 1, bcy + 1, 1, 10, '#8A6440'); R(bcx + 12, bcy + 1, 1, 10, '#8A6440'); /* wooden beach chair frame */
    for (var bcs = 0; bcs < 5; bcs++) {
      R(bcx + 2, bcy + 1 + bcs * 2, 10, 1, (bcs & 1) ? '#F2EAE0' : '#E05448');
      R(bcx + 2, bcy + 2 + bcs * 2, 10, 1, (bcs & 1) ? '#D8CEC0' : '#B83C34');
    }
    /* Empty tipped fish-food tin + spilled tan flakes near (29,25) */
    R(29 * T + 5, 25 * T + 8, 6, 4, '#18242C'); R(29 * T + 6, 25 * T + 8, 4, 3, '#D89E38');
    R(29 * T + 10, 25 * T + 9, 2, 2, '#0C1218'); /* open lid cavity */
    R(29 * T + 12, 25 * T + 10, 1, 1, '#C49A64'); R(29 * T + 14, 25 * T + 9, 1, 1, '#B48850'); R(29 * T + 13, 25 * T + 12, 1, 1, '#D4AC78');
    /* Pale ridged seashell decal near (27,27) */
    R(27 * T + 10, 27 * T + 8, 5, 4, '#C8B8A4'); R(27 * T + 11, 27 * T + 7, 3, 2, '#EFE4D4');
    R(27 * T + 11, 27 * T + 9, 1, 2, '#9A8A78'); R(27 * T + 13, 27 * T + 9, 1, 2, '#9A8A78');

    /* (vii) Stage B (34..40, 3..10): sad room decals — peeling tile, plastic garden chair (35,7), drip bucket (36,5), bare ceiling bulb (x=37) (item #23!) */
    R(36 * T + 2, 8 * T + 2, 8, 8, '#2C2A30'); R(36 * T + 3, 8 * T + 3, 6, 6, '#3C3A42');
    R(36 * T + 2, 8 * T + 2, 5, 3, '#988A7E'); R(36 * T + 2, 8 * T + 4, 4, 2, '#504642'); /* curled corner */
    /* Cheap white molded plastic garden chair at (35,7) — completely distinct from h2's foldchair */
    var gcx = 35 * T + 2, gcy = 7 * T + 1;
    blob(R, gcx + 6, gcy + 12, 6, 2, '#342C28');
    R(gcx + 2, gcy + 1, 9, 6, '#C8C6BE'); R(gcx + 3, gcy + 1, 7, 5, '#EAE8E0');
    R(gcx + 4, gcy + 2, 1, 3, '#96948C'); R(gcx + 6, gcy + 2, 1, 3, '#96948C'); R(gcx + 8, gcy + 2, 1, 3, '#96948C'); /* molded vertical slats */
    R(gcx + 1, gcy + 6, 11, 3, '#D8D6CE'); R(gcx + 2, gcy + 6, 9, 2, '#FFFFFF'); /* armrests + seat */
    R(gcx + 2, gcy + 9, 1, 4, '#B8B6AE'); R(gcx + 10, gcy + 9, 1, 4, '#B8B6AE'); /* thin splayed plastic legs */
    R(gcx + 4, gcy + 9, 1, 3, '#96948C'); R(gcx + 8, gcy + 9, 1, 3, '#96948C');
    /* Grey utility bucket catching a dark wet drip stain at (36,5) */
    blob(R, 36 * T + 8, 5 * T + 10, 7, 4, '#3E3632'); /* dark damp drip ring */
    R(36 * T + 5, 5 * T + 4, 7, 7, '#2A2C30'); R(36 * T + 6, 5 * T + 5, 5, 5, '#6A7078');
    R(36 * T + 6, 5 * T + 5, 2, 5, '#8E969E'); R(36 * T + 6, 5 * T + 4, 5, 2, '#3C5462'); /* dark water surface */
    R(36 * T + 5, 5 * T + 3, 7, 1, '#A4ACB4'); /* thin wire rim */

    /* (viii) Stage A- (34..40, 22..28): lush crimson recital carpet with gold trim + scattered middle-C sheet music */
    var acx = 35 * T + 4, acy = 24 * T + 4, acw = 4 * T + 8, ach = 3 * T + 6;
    R(acx - 1, acy - 1, acw + 2, ach + 2, '#2A0810');
    R(acx, acy, acw, ach, '#9E1A30');
    R(acx + 2, acy + 2, acw - 4, ach - 4, '#E2B64A');
    R(acx + 3, acy + 3, acw - 6, ach - 6, '#B41F38');
    R(acx + 5, acy + 5, 4, 4, '#E2B64A'); R(acx + acw - 9, acy + 5, 4, 4, '#E2B64A');
    R(acx + 5, acy + ach - 9, 4, 4, '#E2B64A'); R(acx + acw - 9, acy + ach - 9, 4, 4, '#E2B64A');
    var sheets: any[] = [[36 * T + 4, 24 * T + 2], [39 * T + 3, 25 * T + 6], [38 * T + 6, 27 * T + 4], [35 * T + 8, 25 * T + 12]];
    for (var shi = 0; shi < sheets.length; shi++) {
      var shx2 = sheets[shi][0], shy2 = sheets[shi][1];
      R(shx2 + 1, shy2 + 1, 6, 5, '#180A12');
      R(shx2, shy2, 6, 5, '#F2EAD6'); R(shx2 + 1, shy2 + 1, 4, 1, '#989080');
      R(shx2 + 1, shy2 + 3, 4, 1, '#989080'); R(shx2 + 3, shy2 + 2, 1, 1, '#14101C'); /* stubborn middle C */
    }

    /* (ix) Stage A (43..49, 3..10): open copy of THE BOOK lying flat on tiny carpet square at (46,7) */
    R(46 * T + 1, 7 * T + 2, 14, 12, '#6A1424'); R(46 * T + 2, 7 * T + 3, 12, 10, '#B01E34');
    R(46 * T + 3, 7 * T + 4, 10, 8, '#381218');
    R(46 * T + 4, 7 * T + 5, 4, 6, '#F2E8D2'); R(46 * T + 8, 7 * T + 5, 4, 6, '#E4D8C0');
    R(46 * T + 7, 7 * T + 5, 1, 8, '#E2B64A'); /* gold ribbon bookmark */

    /* (x) Stage S (43..49, 22..28): shortened 4px gold-edged runner ending 1 tile before prize7 + 3x5 bollards & sagging rope (item #36!) */
    var srx = 46 * T + 6;
    R(srx - 1, 22 * T + 2, 6, 2 * T + 12, '#1A0810');
    R(srx, 22 * T + 2, 4, 2 * T + 12, '#E2B64A');
    R(srx + 1, 22 * T + 2, 2, 2 * T + 12, '#B81F36');
    for (var mfp = 0; mfp < 7; mfp++) {
      R(srx + 1 + (mfp & 1), 22 * T + 5 + mfp * 6, 1, 1, '#EAE4D4');
    }
    /* Crisp 3x5 brass stanchion bollards at (45,25) & (47,25) with 1px sagging crimson velvet rope between them */
    var bL = 45 * T + 12, bR = 47 * T + 1, bY = 25 * T + 9;
    R(bL, bY + 5, 3, 1, '#08060C'); R(bL, bY, 3, 5, GD[1]); R(bL + 1, bY, 1, 5, GD[3]); R(bL, bY, 3, 1, GD[4]);
    R(bR, bY + 5, 3, 1, '#08060C'); R(bR, bY, 3, 5, GD[1]); R(bR + 1, bY, 1, 5, GD[3]); R(bR, bY, 3, 1, GD[4]);
    for (var rpxS = bL + 3; rpxS < bR; rpxS++) {
      var distMid = Math.abs(rpxS - (46 * T + 8));
      var sagS = distMid < 4 ? 2 : distMid < 8 ? 1 : 0;
      R(rpxS, bY + 2 + sagS, 1, 1, '#D82C42');
    }

    /* (xi) Rank T Ref #8 Haunting Blocky Horizontally-Sheared Dark-Emerald Glitch TREE + 2 floating sheared planks (item #34!) */
    /* Two loose cobalt soundstage planks floating inside the mint void, sheared horizontally (Ref #8) */
    R(59 * T + 2, 14 * T + 5, 11, 2, '#14182C'); R(59 * T + 4, 14 * T + 7, 11, 2, '#242C50'); R(59 * T + 3, 14 * T + 5, 9, 1, '#3A467A');
    R(62 * T + 1, 18 * T + 4, 10, 2, '#14182C'); R(61 * T + 14, 18 * T + 6, 10, 2, '#242C50'); R(62 * T + 2, 18 * T + 4, 8, 1, '#3A467A');
    var tcx = 60 * T + 8, thy = 16 * T + 4;
    /* Crooked truncated glitch trunk anchored at horizon */
    R(tcx - 6, thy - 12, 11, 15, '#2C5E3E');
    R(tcx - 4, thy - 16, 8, 18, '#2C5E3E');
    R(tcx - 3, thy - 15, 3, 15, '#4A8C5E');
    R(tcx - 8, thy + 1, 16, 3, '#1E442C');
    R(tcx - 11, thy + 3, 7, 2, '#2C5E3E'); R(tcx + 5, thy + 2, 9, 2, '#2C5E3E');
    /* Horizontally-sheared blocky dark-emerald canopy clusters (Ref #8 silhouette!) */
    var tBlocks: any[] = [
      [-24, -22, 46, 8, '#2C5E3E'], [-28, -30, 50, 9, '#2C5E3E'],
      [-20, -39, 44, 10, '#2C5E3E'], [-14, -46, 30, 8, '#2C5E3E'],
      [-22, -29, 22, 5, '#4A8C5E'], [-16, -38, 18, 6, '#4A8C5E'],
      [-10, -45, 14, 4, '#5EA670'], [10, -25, 16, 3, '#1A3E2A'],
      /* Horizontally sheared detached glitch pixel slivers (Ref #8!) */
      [-34, -34, 9, 3, '#2C5E3E'], [25, -28, 10, 3, '#2C5E3E'],
      [-30, -20, 7, 2, '#4A8C5E'], [22, -39, 8, 2, '#4A8C5E'],
      [-22, -48, 6, 2, '#2C5E3E'], [16, -18, 8, 2, '#1E442C']
    ];
    for (var tbi2 = 0; tbi2 < tBlocks.length; tbi2++) {
      var tb = tBlocks[tbi2];
      R(tcx + tb[0], thy + tb[1], tb[2], tb[3], tb[4]);
    }
    /* Internal negative-space horizon cutouts inside canopy so it reads starkly glitched */
    R(tcx - 14, thy - 27, 6, 2, '#78B884'); R(tcx + 8, thy - 34, 7, 2, '#78B884');
    R(tcx - 6, thy - 41, 5, 2, '#78B884');

    /* 2. Soft Contact Shadows along walls */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) === '#') continue;
      X = x * T; Y = y * T;
      if (at(room, x, y - 1) === '#') {
        g.globalAlpha = 0.46; R(X, Y, T, 3, '#000000');
        g.globalAlpha = 0.18; R(X, Y + 3, T, 3, '#000000');
        g.globalAlpha = 1;
      }
      if (at(room, x - 1, y) === '#') { g.globalAlpha = 0.28; R(X, Y, 3, T, '#000000'); g.globalAlpha = 1; }
      if (at(room, x + 1, y) === '#') { g.globalAlpha = 0.28; R(X + T - 3, Y, 3, T, '#000000'); g.globalAlpha = 1; }
    }

    /* 3. Tall 2-Row (32px) TV-World Walls — Context-Styled by Zone! */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (!(f1 || f2)) {
        /* Dark backstage wall cap with crisp rim highlight facing rooms */
        R(X, Y, T, T, '#08060C');
        /* Backstage flat-backs, fly lines w/ sandbags, leaning ladder & stacked road cases between bays on solid # cells (item #31!) */
        var inDividerX = (x === 23 || x === 24 || x === 32 || x === 33 || x === 41 || x === 42);
        var inDividerY = (y >= 2 && y <= 10) || (y >= 21 && y <= 28);
        if (inDividerX && inDividerY) {
          var isLeftCol = (x === 23 || x === 32 || x === 41);
          R(X, Y, T, T, '#100D16');
          /* Plywood scenic flat back with wooden stile framing + diagonal 1x3 braces */
          R(X + (isLeftCol ? 1 : 0), Y, 14, T, '#241B18');
          R(X + (isLeftCol ? 2 : 1), Y + 1, 12, 14, '#322620');
          R(X + (isLeftCol ? 2 : 1), Y + 1, 12, 1, '#44342A'); /* top batten */
          for (var bd = 0; bd < 4; bd++) R(X + (isLeftCol ? 3 : 2) + bd * 2, Y + 3 + bd * 3, 1, 3, '#4A382E'); /* diagonal 1x3 brace */
          if (x === 23 && (y === 4 || y === 23)) {
            /* Fly lines with weighted canvas sandbags hanging on backstage rigging */
            R(X + 6, Y, 1, T, '#6C6458'); R(X + 10, Y, 1, T, '#5A544A');
            R(X + 4, Y + 8, 5, 6, '#5E5242'); R(X + 5, Y + 8, 3, 2, '#82745E'); R(X + 5, Y + 10, 3, 1, '#261E18');
          } else if (x === 33 && (y >= 5 && y <= 8)) {
            /* Tall wooden backstage A-ladder leaning in the service gap */
            R(X + 4, Y, 2, T, '#6A4C32'); R(X + 10, Y, 2, T, '#563C26');
            R(X + 5, Y + 3, 6, 1, '#846242'); R(X + 5, Y + 9, 6, 1, '#846242'); R(X + 5, Y + 14, 6, 1, '#78583A');
          } else if ((x === 32 && y === 25) || (x === 41 && y === 7) || (x === 42 && y === 24)) {
            /* Stacked black flight/road cases with steel corners & stripe stencils (shapes, no text!) */
            R(X + 1, Y + 2, 14, 12, '#14161E'); R(X + 2, Y + 3, 12, 10, '#222634');
            R(X + 1, Y + 2, 2, 2, '#8C96A8'); R(X + 13, Y + 2, 2, 2, '#8C96A8');
            R(X + 1, Y + 12, 2, 2, '#8C96A8'); R(X + 13, Y + 12, 2, 2, '#8C96A8');
            R(X + 3, Y + 6, 10, 2, (x === 41) ? '#D8A838' : '#C83448'); /* stencil stripe */
            R(X + 3, Y + 9, 6, 1, '#6C7890');
          }
          continue;
        }
        if (y > 0 && at(room, x, y - 1) !== '#') R(X, Y, T, 2, '#281A32');
        if (x > 0 && at(room, x - 1, y) !== '#') R(X, Y, 2, T, '#24182E');
        if (x + 1 < Wd && at(room, x + 1, y) !== '#') R(X + T - 2, Y, 2, T, '#1C1224');
        continue;
      }

      var below = f1 ? at(room, x, y + 1) : at(room, x, y + 2);

      /* (A) Corridor North Wall (y=11..12, x=14..52): dark base before CRT monitors paint over */
      if ((y === 11 || y === 12) && x >= 14 && x <= 52) {
        R(X, Y, T, T, '#1A0F22');
        if (f2) R(X, Y, T, 2, '#341D40');
        else R(X, Y + 14, T, 2, '#100816');
        /* Broadcast gateway pier at x=52 framing Rank T Sanctum entrance */
        if (x === 52) {
          R(X + 2, Y, 12, T, CB[1]); R(X + 3, Y, 3, T, CB[3]); R(X + 12, Y, 2, T, CB[0]);
          if (f2) R(X + 5, Y + 6, 5, 3, '#72F094');
        }
        continue;
      }

      /* (B) Green Room (x<=13), Stage B (y<=2), & Stage A- Recital Bay (y>=20) */
      if (below === 'g') {
        if (x <= 13) {
          /* Lush Green Room north wall: crimson velvet valance, vanity bulbs, gold star medallions & wainscoting */
          if (f2) {
            R(X, Y, T, 6, '#6A1022');
            R(X, Y + 1, 6, 4, '#9E1E36'); R(X + 9, Y + 1, 5, 4, '#8A182E');
            R(X, Y + 6, T, 2, '#C8304A');
            R(X, Y + 8, T, 1, '#E2B64A'); /* gold valance fringe rail */
            R(X, Y + 9, T, 7, '#7A6258');
            if ((x & 1) === 0 && x < 4) {
              /* Embossed golden star medallions (nudged clear of x=11..13 APPLAUSE lightbox!) */
              R(X + 6, Y + 11, 4, 2, '#E2B64A'); R(X + 7, Y + 10, 2, 4, '#F6DF86');
            }
          } else {
            /* Warm paneled studio wainscoting */
            R(X, Y, T, 12, '#644E46');
            R(X, Y, T, 2, '#9A8072'); /* chair rail */
            R(X + 2, Y + 3, 12, 7, '#4E3A34');
            R(X + 3, Y + 4, 10, 5, '#5C463E');
            R(X, Y + 12, T, 3, '#382A28');
            R(X, Y + 15, T, 1, '#1A1214');
          }
        } else if (y <= 2) {
          /* Stage B ("a poster of a much better room"): humble shabby plaster wall */
          R(X, Y, T, T, '#5A504A');
          if (f2) {
            R(X, Y, T, 2, '#342C28'); R(X, Y + 2, T, 2, '#70665E');
            if (x === 36 || x === 39) { R(X + 6, Y + 6, 1, 7, '#2E2824'); R(X + 7, Y + 12, 2, 2, '#2E2824'); }
          } else {
            R(X, Y + 12, T, 3, '#3C3430'); R(X, Y + 15, T, 1, '#1C1816');
          }
        } else {
          /* Stage A- ("a piano with three keys"): crimson recital velvet & paneled acoustic wainscoting */
          if (f2) {
            R(X, Y, T, 5, '#5C1020'); R(X, Y + 5, T, 2, '#9C1E36'); R(X, Y + 7, T, 1, '#E2B64A');
            R(X, Y + 8, T, 8, '#3E1C28');
            for (var rx3 = 2; rx3 < 15; rx3 += 4) R(X + rx3, Y + 8, 2, 8, '#542636');
          } else {
            R(X, Y, T, 12, '#4A2832'); R(X, Y, T, 2, '#B88428');
            R(X + 2, Y + 3, 12, 8, '#2C141E'); R(X + 3, Y + 4, 10, 6, '#3C1E2A');
            R(X, Y + 12, T, 3, '#221016'); R(X, Y + 15, T, 1, '#10060A');
          }
        }
        continue;
      }

      /* (C) Abandoned Backstage Alcove & Stages A/S (below === 's', Ref #7) */
      if (below === 's') {
        drawPeelingDrywall(R, X, Y, x, y, f2);
        continue;
      }

      /* (D) Stage 8 (T) Backstage Wall behind Giant Cobalt CRTs (x >= 53, Ref #4) */
      if (x >= 53) {
        R(X, Y, T, T, '#090D1E');
        /* Shadowy heavy cable looms, recessed rack shelves & dark CRT rear-housing silhouettes (Ref #4!) */
        if (f2) {
          R(X, Y, T, 2, '#26368A');
          if (x % 3 === 1) {
            /* Dark CRT rear housing silhouette looming behind the monitors */
            R(X + 1, Y + 3, 14, 13, '#11183E'); R(X + 2, Y + 4, 12, 11, '#1A2458');
            R(X + 3, Y + 5, 10, 2, '#2A3C8C');
            for (var rv = 8; rv <= 12; rv += 2) R(X + 4, Y + rv, 8, 1, '#0A0E24');
          } else {
            /* Recessed steel equipment rack shelf + hanging cable bundles */
            R(X + 2, Y + 4, 12, 2, '#1A2450'); R(X + 2, Y + 11, 12, 2, '#1A2450');
            R(X + 4, Y + 2, 2, 14, '#0D122C'); R(X + 10, Y + 2, 3, 14, '#141C44');
          }
        } else {
          if (x % 3 === 1) {
            R(X + 1, Y, 14, 13, '#11183E'); R(X + 3, Y + 2, 10, 8, '#162052');
            R(X + 5, Y + 4, 6, 4, '#090D22');
          } else {
            /* Heavy tangled cable loom dropping to floor */
            R(X + 3, Y, 3, 14, '#121A40'); R(X + 4, Y, 1, 14, '#26368A');
            R(X + 9, Y, 2, 14, '#0E1432'); R(X + 12, Y + 2, 2, 12, '#1A265A');
          }
          R(X, Y + 14, T, 2, '#05070E');
        }
        continue;
      }

      /* (E) Stage 1 (C-) & Stage 2 (C): Wavy Dark CRT-Static Backdrop + Plum Backstage Wall (Ref #6!) */
      if ((y <= 2 && x >= 25 && x <= 31) || (y >= 20 && y <= 21 && x >= 16 && x <= 22)) {
        var inStatic = (x >= 27 && x <= 29) || (x === 16 || x === 17);
        if (inStatic) {
          R(X, Y, T, T, '#100E1E');
          for (py = 0; py < T; py += 3) {
            for (px = 0; px < T; px += 4) {
              var wy2 = py + (((px >> 2) & 1) ? 1 : 0);
              R(X + px, Y + wy2, 3, 1, '#2A284C');
            }
          }
          if (f2) R(X, Y, T, 2, '#403C6C');
          else {
            R(X, Y + 10, 4, 1, '#C8783A'); R(X + 4, Y + 11, 2, 1, '#C8783A');
            R(X + 6, Y + 12, 2, 1, '#9E5424'); R(X + 8, Y + 10, 3, 1, '#E09248');
            R(X + 11, Y + 9, 2, 1, '#E09248'); R(X + 13, Y + 10, 3, 1, '#C8783A');
          }
        } else {
          R(X, Y, T, T, CT[2]);
          for (px = 0; px < T; px += 4) {
            R(X + px, Y, 2, T, CT[3]);
            R(X + px + 3, Y, 1, T, CT[1]);
          }
          if (f2) R(X, Y, T, 3, CT[4]);
          else {
            R(X, Y + 13, T, 3, CT[0]);
            /* Ref #6 signature dark recessed arched skirting vents along baseboard */
            R(X + 6, Y + 12, 4, 4, '#09060E'); R(X + 7, Y + 11, 2, 1, '#3A244A');
          }
        }
        continue;
      }

      /* (F) Stage 0 (Z) & Stage 3 (B-): Asymmetrical Gathered Purple-Plum Theater Curtains + Tiebacks & Skirting Vents (Ref #1!) */
      R(X, Y, T, T, CT[1]);
      var foldSeed = hash(x, y >> 1, 211);
      for (px = 0; px < T; px++) {
        var gx = X + px;
        var wave = Math.sin(gx * 0.13 + Math.sin(gx * 0.045) * 1.4);
        var foldCol = wave > 0.42 ? CT[4] : wave > -0.12 ? CT[3] : wave > -0.62 ? CT[2] : CT[0];
        R(X + px, Y, 1, T, foldCol);
      }
      if (f2) {
        /* Asymmetrical gathered curtain swags of varied widths */
        var swOff = ((foldSeed * 6) | 0);
        for (px = 0; px < T; px++) {
          var swag = Math.round(4 + Math.abs(Math.sin((X + px + swOff) * 0.078 + Math.cos((X + px) * 0.031) * 0.7)) * 8);
          R(X + px, Y, 1, Math.min(T, swag), CT[3]);
          R(X + px, Y, 1, Math.min(T, Math.max(2, swag - 4)), CT[4]);
          if (swag < T) R(X + px, Y + swag, 1, 2, CT[0]);
        }
        R(X, Y, T, 2, CT[0]);
      } else {
        /* Golden braided tieback cords framing stage openings (left/right edges) */
        if (x === 16 || x === 22 || x === 25 || x === 31) {
          var tbx = (x === 16 || x === 25) ? X + 2 : X + 8;
          R(tbx, Y + 3, 6, 2, GD[2]); R(tbx + 1, Y + 3, 4, 1, GD[4]);
          R(tbx + 2, Y + 5, 2, 4, GD[3]); R(tbx + 2, Y + 8, 2, 2, GD[4]); /* hanging tassel */
        }
        /* Deep scalloped curtain bottom + Ref #1 dark recessed arched skirting vents */
        R(X, Y + 13, T, 3, CT[0]);
        for (px = 0; px < T; px += 6) R(X + px + 1, Y + 12, 4, 1, CT[4]);
        if ((x & 1) === 1) {
          R(X + 6, Y + 12, 4, 4, '#09060E'); R(X + 7, Y + 11, 2, 1, '#3A244A');
        }
      }
    }

    /* 4. Paint All 13 Signature Glowing CRT TV Monitors along North Corridor Wall (Ref #2!) */
    for (var ti = 0; ti < HALL_TVS.length; ti++) {
      drawCrtMonitor(R, HALL_TVS[ti][0] * T, 11 * T, HALL_TVS[ti][1], HALL_TVS[ti][0]);
    }

    /* 5. Special Scenic Wall Art Details */
    /* (a) Glowing "ON AIR" sign, twin vanity bulb strips & 35x9 APPLAUSE lightbox in Green Room (item #33!) */
    R(6 * T + 4, 10 * T + 9, 40, 12, '#1A0A14');
    R(6 * T + 5, 10 * T + 10, 38, 10, '#6E1424');
    R(6 * T + 6, 10 * T + 11, 36, 8, '#D82A3E');
    glyphWord(R, 'ON AIR', 7 * T + 8, 10 * T + 12, '#FFF2C8', 1);
    var vStrips = [4 * T + 6, 9 * T + 2];
    for (var vsi = 0; vsi < 2; vsi++) {
      var vsx = vStrips[vsi];
      R(vsx, 10 * T + 10, 22, 6, '#3A281E'); R(vsx + 1, 10 * T + 11, 20, 4, GD[2]);
      for (var vb = 0; vb < 4; vb++) {
        R(vsx + 2 + vb * 5, 10 * T + 11, 3, 3, '#FFE8A0');
        R(vsx + 3 + vb * 5, 10 * T + 11, 1, 2, '#FFFFFF');
      }
    }
    /* Baked 35x9 dark APPLAUSE lightbox on Green Room north wall at x=11..13, y=10 (lights up 3x/9s in ANIM.g_hall!) */
    R(11 * T, 10 * T + 11, 35, 9, '#140C10');
    R(11 * T + 1, 10 * T + 12, 33, 7, '#2A1D18');
    glyphWord(R, 'APPLAUSE', 11 * T + 17, 10 * T + 13, '#58442C', 1);
    /* Stage B bare ceiling bulb on 1px cord at x=37 ceiling line (item #23 — swings 1px at now/700 in ANIM.g_hall!) */
    R(37 * T + 8, 1 * T + 2, 1, 18, '#201C1A');
    R(37 * T + 7, 2 * T + 4, 3, 2, '#4A443E');
    R(37 * T + 7, 2 * T + 6, 3, 3, '#FFE89A'); R(37 * T + 8, 2 * T + 7, 1, 1, '#FFFFFF');

    /* (a2) Stage Z crooked faded "PARTICIPANT" valance banner (x=17..21, y=2) */
    for (var bxi = 0; bxi < 54; bxi++) {
      var bdy = (bxi / 26) | 0;
      R(17 * T + 10 + bxi, 2 * T + 1 + bdy, 1, 8, '#681626');
      R(17 * T + 10 + bxi, 2 * T + 2 + bdy, 1, 6, '#E8DEC6');
      if ((bxi & 3) === 1 && bxi > 3 && bxi < 50) R(17 * T + 10 + bxi, 2 * T + 4 + bdy, 2, 2, '#5E3838');
    }

    /* (a3) Stage C- ("a chair, facing a wall"): completely blank boring beige drywall patch + brass "THE WALL" placard on solid east wall (x=21..22, y=20..21) */
    R(21 * T + 1, 20 * T + 3, 29, 26, '#38302A');
    R(21 * T + 2, 20 * T + 4, 27, 24, '#C8BC9E');
    R(21 * T + 2, 20 * T + 4, 27, 2, '#DCD2B8');
    R(21 * T + 15, 20 * T + 4, 1, 24, '#B0A488'); /* subtle drywall seam */
    /* Tiny brass museum placard ("THE WALL") mounted neatly on the blank drywall */
    R(21 * T + 9, 21 * T + 5, 13, 6, '#3A2610');
    R(21 * T + 10, 21 * T + 6, 11, 4, GD[3]);
    R(21 * T + 11, 21 * T + 7, 9, 1, '#3A2610'); R(21 * T + 12, 21 * T + 9, 7, 1, '#583A18');

    /* (b) Authentic Ref #7 tilted peeling posters (3 variants!) & crooked frames + broken floor rubble */
    /* Abandoned Service Alcove (x=2..11, y=20..21 -> floor y=22) + plaster crumbs under every poster (item #35!) */
    drawPeelingPoster(R, 2 * T + 6, 20 * T + 5, 0);
    drawPeelingPoster(R, 4 * T + 6, 20 * T + 6, 1);
    drawCrookedFrame(R, 8 * T + 6, 20 * T + 5, 22 * T);
    drawPeelingPoster(R, 10 * T - 2, 20 * T + 6, 2);
    var crumbX = [2 * T + 9, 4 * T + 10, 10 * T + 2];
    for (var cri = 0; cri < crumbX.length; cri++) {
      var crx = crumbX[cri];
      R(crx, 22 * T + 2, 3, 2, DW[3]); R(crx + 4, 22 * T + 3, 2, 1, DW[4]);
      R(crx + 2, 22 * T + 5, 2, 1, DW[2]); R(crx + 7, 22 * T + 2, 1, 1, DW[4]);
    }
    /* Stage 6 (A) north wall: dusty empty library-card wall pockets + single torn checkout slip instead of poster clones */
    for (var lpi = 0; lpi < 5; lpi++) {
      var lpx = 43 * T + 10 + lpi * 19, lpy = 1 * T + 8;
      R(lpx, lpy, 14, 16, '#2A1D16'); R(lpx + 1, lpy + 1, 12, 14, '#543A2A');
      R(lpx + 2, lpy + 2, 10, 5, '#1A120E'); /* empty card slot */
      R(lpx + 3, lpy + 9, 8, 3, GD[2]); R(lpx + 4, lpy + 10, 6, 1, GD[4]); /* brass index label */
      if (lpi === 2) { R(lpx + 4, lpy + 3, 6, 5, '#EFE6CE'); R(lpx + 5, lpy + 5, 4, 1, '#8C7A68'); } /* lone checkout slip */
    }
    /* Stage 7 (S) north wall */
    drawPeelingPoster(R, 43 * T + 6, 20 * T + 6, 2);
    drawCrookedFrame(R, 48 * T + 2, 20 * T + 6, 22 * T);

    /* (c) Stage 8 East Cobalt Bulkhead Frame cleanly on north/east walls (clear of stair treads at 64,16!) (Ref #4!) */
    /* Angled steel-blue bulkhead frame on east solid wall x=66..67, y=14..18 */
    var bkx = 66 * T, bky = 14 * T + 2;
    R(bkx, bky, 22, 62, CB[0]);
    R(bkx + 1, bky + 2, 20, 58, CB[3]);
    R(bkx + 2, bky + 4, 17, 54, CB[2]);
    R(bkx + 4, bky + 24, 12, 30, '#091028');
    R(bkx + 5, bky + 25, 10, 28, '#1B3666');
    /* Recessed cyan square frame + blazing white pixel-flame icon on upper bulkhead */
    R(bkx + 4, bky + 6, 13, 15, '#12384C');
    R(bkx + 5, bky + 7, 11, 13, '#4CE0F0');
    R(bkx + 6, bky + 8, 9, 11, '#081020');
    R(bkx + 8, bky + 11, 5, 6, '#84F4A8');
    R(bkx + 9, bky + 9, 3, 8, '#D8FFE0');
    R(bkx + 10, bky + 8, 1, 8, '#FFFFFF');
    /* Upper steel-blue angled lintel framing north flank above staircase (x=64..65, y=13..14) */
    R(64 * T, 14 * T + 8, 32, 6, CB[0]);
    R(64 * T + 2, 14 * T + 9, 30, 4, CB[3]);
    R(64 * T + 4, 14 * T + 9, 28, 1, CB[4]);
    /* Rank T staircase lit top step & one slack gold rope lying beside it (item #34!) */
    R(64 * T + 1, 16 * T + 1, 3, 14, '#78D896'); R(64 * T + 1, 16 * T + 2, 2, 12, '#D8FFE4');
    R(63 * T + 4, 17 * T + 4, 6, 2, GD[2]); R(63 * T + 9, 17 * T + 5, 5, 2, GD[3]);
    R(63 * T + 13, 17 * T + 4, 5, 2, GD[2]); R(64 * T + 2, 17 * T + 5, 4, 1, GD[4]);
    R(63 * T + 3, 17 * T + 4, 2, 2, GD[4]); /* brass end clasp */

    /* (d) Varied gaffer-tape floor marks: X, T, arrow, crossed box (item #29!) */
    /* Stage Z: gold X */
    R(19 * T + 5, 7 * T + 5, 2, 2, '#E0B83C'); R(19 * T + 7, 7 * T + 7, 2, 2, '#E0B83C'); R(19 * T + 9, 7 * T + 9, 2, 2, '#E0B83C');
    R(19 * T + 9, 7 * T + 5, 2, 2, '#E0B83C'); R(19 * T + 5, 7 * T + 9, 2, 2, '#E0B83C');
    /* Stage C-: cyan T mark */
    R(18 * T + 4, 25 * T + 5, 8, 2, '#4CC8D4'); R(18 * T + 7, 25 * T + 7, 2, 5, '#4CC8D4');
    /* Stage B-: cyan directional arrow pointing north */
    R(28 * T + 7, 24 * T + 4, 2, 7, '#4CC8D4'); R(28 * T + 5, 24 * T + 6, 6, 1, '#7CEAF4'); R(28 * T + 6, 24 * T + 5, 4, 1, '#7CEAF4');
    /* Corridor varied tape marks: T (22,14), arrow (39,18), crossed box (47,14) */
    R(22 * T + 4, 14 * T + 6, 8, 2, '#E0B83C'); R(22 * T + 7, 14 * T + 8, 2, 4, '#E0B83C');
    R(39 * T + 4, 18 * T + 7, 7, 2, '#E0B83C'); R(39 * T + 9, 18 * T + 5, 2, 6, '#F6DF86');
    R(47 * T + 4, 14 * T + 5, 8, 1, '#4CC8D4'); R(47 * T + 4, 14 * T + 11, 8, 1, '#4CC8D4');
    R(47 * T + 4, 14 * T + 5, 1, 7, '#4CC8D4'); R(47 * T + 11, 14 * T + 5, 1, 7, '#4CC8D4');
    R(47 * T + 6, 14 * T + 7, 4, 1, '#7CEAF4'); R(47 * T + 7, 14 * T + 6, 2, 3, '#7CEAF4');

    /* 6. Hard-Edged 2-Tone Gel Spotlight Pools (SPOT_ROWS), Truss Can Lights & 0.07 Stepped Cones (item #30!) */
    var spotStages: any[] = [
      [19 * T + 8, 6 * T + 4, HALL_SPOTS[2][2], '#C896E8', 2 * T + 11],
      [19 * T + 8, 25 * T + 8, HALL_SPOTS[3][2], '#C896E8', 21 * T + 4],
      [28 * T + 8, 6 * T + 4, HALL_SPOTS[4][2], '#B88EE0', 2 * T + 4],
      [28 * T + 8, 25 * T + 8, HALL_SPOTS[5][2], '#6CDCE8', 21 * T + 4]
    ];
    for (var sti = 0; sti < spotStages.length; sti++) {
      var scx = spotStages[sti][0], scy = spotStages[sti][1], sgel = spotStages[sti][2], scol = spotStages[sti][3], trussY = spotStages[sti][4];
      /* Overhead dark steel truss pipe + 3x4 directional can light along top wall */
      R(scx - 36, trussY, 72, 2, ST[1]); R(scx - 36, trussY, 72, 1, ST[3]);
      var canX = scx - 16, canY = trussY + 1;
      R(canX, canY, 3, 4, ST[0]); R(canX + 1, canY, 2, 3, ST[3]); R(canX + 1, canY + 3, 2, 1, sgel);
      /* Stepped 0.07 cone trapezoid descending from can fixture into gel pool */
      g.globalAlpha = 0.07;
      for (var cs = 0; cs < 7; cs++) {
        var fracC = cs / 6;
        var cxL = Math.round(canX + (scx - 32 - canX) * fracC);
        var cxR = Math.round((canX + 4) + (scx + 32 - (canX + 4)) * fracC);
        var cyS = canY + 4 + Math.round((scy - 16 - (canY + 4)) * fracC);
        R(cxL, cyS, Math.max(4, cxR - cxL), 7, sgel);
      }
      /* Hard-edged 2-tone gel pool from SPOT_ROWS skewed toward top-left source (NO ringPaint oval!) */
      for (var sri = 0; sri < SPOT_ROWS.length; sri++) {
        var sd = SPOT_ROWS[sri][0], shw = SPOT_ROWS[sri][1];
        var sry = scy - 16 + sri * 2;
        g.globalAlpha = 0.12;
        R(scx - shw + sd, sry, shw * 2, 2, scol);
        if (sri >= 2 && sri <= 12) {
          var ihw = Math.max(4, (shw * 6) >> 3);
          g.globalAlpha = 0.14;
          R(scx - ihw + sd - 3, sry, ihw * 2, 2, sgel);
        }
      }
      g.globalAlpha = 1;
    }
    /* Host Podium warm spotlight in Green Room */
    pool(R, g, 7 * T + 8, 15 * T, 52, 34, '#C8B698', 0.055);
    /* Humble stark pool in Stage B + warm recital glow in Stage A- */
    pool(R, g, 37 * T + 8, 6 * T + 4, 36, 26, '#E8E0C8', 0.065);
    pool(R, g, 37 * T + 8, 26 * T, 42, 30, '#F6B8C8', 0.075);
    /* Corridor CRT monitor bounce glow onto plum carpet (all 13 channels!) */
    for (ti = 0; ti < HALL_TVS.length; ti++) {
      pool(R, g, HALL_TVS[ti][0] * T + 16, 13 * T + 10, 26, 16, TV_BOUNCE_COLS[HALL_TVS[ti][1] % 13], 0.065);
    }
    /* Stage 8 (T) eerie phosphor-green sanctum aura & cobalt CRT glow */
    pool(R, g, 60 * T + 8, 16 * T + 8, 56, 42, '#78DC8C', 0.075);
    pool(R, g, 65 * T + 4, 16 * T + 8, 32, 28, '#B8F4C0', 0.09);

    /* 7. Lamps for prizefx baked shade cut-outs */
    c.lamps = [
      /* West Green Room & Abandoned Service Alcove */
      { x: 7 * T + 8,  y: 15 * T + 8, r: 98, col: '#9CB0A0', glow: 0.12 },
      { x: 11 * T + 8, y: 15 * T + 8, r: 76, col: '#8AA496', glow: 0.09 },
      { x: 6 * T + 8,  y: 25 * T + 8, r: 78, col: '#9AB8A8', glow: 0.14 },
      /* Corridor CRT TV-Monitor Wall + Cherry-Red Runner */
      { x: 16 * T + 8, y: 15 * T + 8, r: 84, col: '#78E0EA', glow: 0.18 },
      { x: 24 * T + 8, y: 15 * T + 8, r: 88, col: '#72EA84', glow: 0.18 },
      { x: 32 * T + 8, y: 15 * T + 8, r: 88, col: '#C898E8', glow: 0.18 },
      { x: 40 * T + 8, y: 15 * T + 8, r: 88, col: '#78E0EA', glow: 0.18 },
      { x: 49 * T + 8, y: 15 * T + 8, r: 84, col: '#E890C8', glow: 0.18 },
      /* 8 Side Stages */
      { x: 19 * T + 8, y: 6 * T + 8,  r: 72, col: '#D8A4F0', glow: 0.22 },
      { x: 19 * T + 8, y: 25 * T + 8, r: 68, col: '#D09CE8', glow: 0.20 },
      { x: 28 * T + 8, y: 6 * T + 8,  r: 72, col: '#C8A0F0', glow: 0.22 },
      { x: 28 * T + 8, y: 25 * T + 8, r: 68, col: '#78E4F0', glow: 0.20 },
      { x: 37 * T + 8, y: 6 * T + 8,  r: 74, col: '#C8F0B4', glow: 0.20 },
      { x: 37 * T + 8, y: 25 * T + 8, r: 74, col: '#C8F0B4', glow: 0.20 },
      { x: 46 * T + 8, y: 6 * T + 8,  r: 64, col: '#9CB4A8', glow: 0.14 },
      { x: 46 * T + 8, y: 25 * T + 8, r: 64, col: '#9CB4A8', glow: 0.14 },
      /* Stage 8 (T) Giant Cobalt CRT Sanctum & Phosphor Portal */
      { x: 58 * T + 8, y: 14 * T + 8, r: 86, col: '#5C82E8', glow: 0.18 },
      { x: 61 * T + 8, y: 16 * T + 8, r: 88, col: '#84E498', glow: 0.24 },
      { x: 64 * T + 8, y: 16 * T + 8, r: 68, col: '#C4F8CC', glow: 0.26 }
    ];
  };

  ANIM.g_hall = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    /* 1. Alive Corridor CRT TV-Monitor Wall + Synced Floor Bounce Glow (<= 2.5 Hz) */
    var tick = (now / 420) | 0;
    var slow = (now / 840) | 0;
    var sw7 = now % 7000;
    for (var i = 0; i < HALL_TVS.length; i++) {
      var ch = HALL_TVS[i][1];
      var tx = HALL_TVS[i][0] * T + 5, ty = 11 * T + 6 + (ch === 9 ? 1 : 0);
      var beat = (tick + i) & 3;
      /* Every 7s west-to-east channel-surf wave flips each TV to static for 1 beat at 2.4 Hz (item #26!) */
      if (sw7 < 13 * 420 && ((sw7 / 420) | 0) === i) {
        g.fillStyle = '#9EA4AE';
        g.fillRect(ox + tx * S, oy + ty * S, 22 * S, 19 * S);
        for (var sk = 0; sk < 8; sk++) {
          var ssx = ((hash(i * 11 + sk, tick, 309) * 18) | 0);
          var ssy = ((hash(i * 11 + sk, tick, 310) * 16) | 0);
          g.fillStyle = (sk & 1) ? '#F4F8FC' : '#3A3E48';
          g.fillRect(ox + (tx + ssx) * S, oy + (ty + ssy) * S, 4 * S, 2 * S);
        }
        g.globalAlpha = 0.2; g.fillStyle = '#FFFFFF';
        g.fillRect(ox + (tx + 1) * S, oy + (13 * T + 4) * S, 20 * S, 8 * S);
        g.globalAlpha = 1;
        continue;
      }
      if (ch === 0) {
        /* Weather Host: gesturing pointer wand, pulsing sun flare & smiling talk frame */
        var lift = (beat & 1);
        g.fillStyle = '#56BCD2';
        g.fillRect(ox + (tx + 6) * S, oy + (ty + 8) * S, 5 * S, 3 * S);
        g.fillStyle = '#FFFFFF';
        g.fillRect(ox + (tx + 6) * S, oy + (ty + 9 - lift) * S, 4 * S, S);
        if (lift) {
          g.fillStyle = '#FFFCE0';
          g.fillRect(ox + (tx + 5) * S, oy + (ty + 7) * S, 2 * S, S);
          g.fillRect(ox + (tx + 3) * S, oy + (ty + 3) * S, 4 * S, S); /* sun flare */
        }
        g.fillStyle = (beat === 2) ? '#D84438' : '#FFFFFF';
        g.fillRect(ox + (tx + 12) * S, oy + (ty + 8) * S, 2 * S, S); /* talking smile */
      } else if (ch === 1) {
        /* Crackling static snow clusters + sweeping horizontal sync bar */
        for (var k = 0; k < 7; k++) {
          var sx = ((hash(i * 7 + k, tick, 301) * 18) | 0);
          var sy = ((hash(i * 7 + k, tick, 302) * 16) | 0);
          g.fillStyle = (k & 1) ? '#F4F8FC' : '#525664';
          g.fillRect(ox + (tx + sx) * S, oy + (ty + sy) * S, 4 * S, 2 * S);
        }
        var sb = (tick * 2 + i * 5) % 17;
        g.globalAlpha = 0.28; g.fillStyle = '#FFFFFF';
        g.fillRect(ox + tx * S, oy + (ty + sb) * S, 22 * S, 2 * S);
        g.globalAlpha = 1;
      } else if (ch === 2) {
        /* Scrolling phosphor-green oscilloscope waveform pulsing across screen */
        g.fillStyle = '#C8FFD0';
        for (var oxw = 0; oxw < 18; oxw += 2) {
          var oyw = 9 + Math.round(Math.sin((oxw + tick * 2 + i) * 0.7) * 4);
          g.fillRect(ox + (tx + 2 + oxw) * S, oy + (ty + oyw) * S, 2 * S, S);
        }
        g.fillStyle = '#FFFFFF';
        g.fillRect(ox + (tx + 2 + ((tick * 3 + i * 4) % 18)) * S, oy + (ty + 9) * S, 2 * S, S);
      } else if (ch === 3) {
        /* Late-Night Jazz Sax: pulsing lavender spotlight, sax glint, floating note & scrolling ticker */
        if (beat & 1) {
          g.globalAlpha = 0.22; g.fillStyle = '#E8C8FF';
          g.fillRect(ox + (tx + 6) * S, oy + (ty + 3) * S, 11 * S, 11 * S);
          g.globalAlpha = 1;
        }
        g.fillStyle = '#FFF6B8';
        g.fillRect(ox + (tx + 7) * S, oy + (ty + 9 + (beat & 1)) * S, 2 * S, S); /* sax bell flare */
        /* Floating golden musical 8th-note pixel rising from the horn */
        var ny = 6 - (beat % 3);
        g.fillStyle = '#FFE488';
        g.fillRect(ox + (tx + 5) * S, oy + (ty + ny) * S, 2 * S, S);
        g.fillRect(ox + (tx + 6) * S, oy + (ty + ny - 1) * S, S, 2 * S);
        /* Scrolling amber ticker pip */
        g.fillStyle = '#FFE084';
        g.fillRect(ox + (tx + 7 + ((tick * 2 + i * 3) % 13)) * S, oy + (ty + 18) * S, 3 * S, S);
      } else if (ch === 4) {
        /* Animated SMPTE test tone bar sweep & calibration pip */
        var barIdx = (tick + i) % 7;
        g.globalAlpha = 0.32; g.fillStyle = '#FFFFFF';
        g.fillRect(ox + (tx + barIdx * 3) * S, oy + ty * S, 3 * S, 13 * S);
        g.globalAlpha = 1;
        g.fillStyle = (beat & 1) ? '#58F088' : '#FFE066';
        g.fillRect(ox + (tx + 10) * S, oy + (ty + 16) * S, 3 * S, 2 * S);
      } else if (ch === 5) {
        /* Tenna maniacal grin beat + twinkling corner starburst pips */
        g.fillStyle = (beat & 1) ? '#FFFCE8' : '#FFE068';
        g.fillRect(ox + (tx + 6) * S, oy + (ty + 10 + (beat & 1)) * S, 10 * S, S);
        g.fillStyle = '#FFFFFF';
        var pipX = (beat & 1) ? 2 : 19;
        g.fillRect(ox + (tx + pipX) * S, oy + (ty + 3) * S, S, S);
      } else if (ch === 6) {
        /* Cooking show: rising steam wisp + gleaming silver cloche glint */
        var stU = (tick + i) % 3;
        g.globalAlpha = 0.65; g.fillStyle = '#FFFFFF';
        g.fillRect(ox + (tx + 14 + (stU & 1)) * S, oy + (ty + 5 - stU) * S, 2 * S, S);
        if (stU === 0) g.fillRect(ox + (tx + 13) * S, oy + (ty + 8) * S, 2 * S, 2 * S);
        g.globalAlpha = 1;
      } else if (ch === 7) {
        /* Spinning prize wheel wedge highlight + flashing golden scoreboard digits */
        var wdg = WHEEL_WEDGES[(tick + i) & 3];
        g.globalAlpha = 0.45; g.fillStyle = '#FFFFFF';
        g.fillRect(ox + (tx + wdg[0]) * S, oy + (ty + wdg[1]) * S, wdg[2] * S, wdg[3] * S);
        g.globalAlpha = 1;
        g.fillStyle = (beat & 1) ? '#FFFFFF' : '#FFE066';
        g.fillRect(ox + (tx + 2 + ((tick + i) % 3) * 7) * S, oy + (ty + 16) * S, 4 * S, 2 * S);
      } else if (ch === 8) {
        /* ch === 8: Monochrome broadcast test-card with eerie blinking center eye (~2.5s) */
        var eyeBlink = ((tick + i) % 6) === 0;
        if (eyeBlink) {
          g.fillStyle = '#2A2E34';
          g.fillRect(ox + (tx + 8) * S, oy + (ty + 8) * S, 6 * S, 3 * S);
          g.fillStyle = '#98A0AC';
          g.fillRect(ox + (tx + 8) * S, oy + (ty + 9) * S, 6 * S, S);
        } else {
          g.fillStyle = '#FFFFFF';
          g.fillRect(ox + (tx + 10 + (beat === 1 ? 1 : 0)) * S, oy + (ty + 8) * S, S, S);
        }
      } else if (ch === 9) {
        /* ch === 9: Ticking studio clock second-hand dot */
        var cp = beat & 3;
        g.fillStyle = '#D83842';
        var cdx = cp === 0 ? 11 : cp === 1 ? 14 : cp === 2 ? 11 : 8;
        var cdy = cp === 0 ? 6 : cp === 1 ? 9 : cp === 2 ? 12 : 9;
        g.fillRect(ox + (tx + cdx) * S, oy + (ty + cdy) * S, S, S);
      } else if (ch === 10) {
        /* ch === 10: SMPTE bars + pulsing 1px horizontal test-tone oscilloscope spike */
        var tx10 = 2 + ((tick * 3 + i * 2) % 16);
        g.fillStyle = '#B8FFE0';
        g.fillRect(ox + (tx + tx10) * S, oy + (ty + 15) * S, 3 * S, S);
        g.fillRect(ox + (tx + tx10 + 1) * S, oy + (ty + 17) * S, 2 * S, S);
      } else if (ch === 11) {
        /* ch === 11: Simmering pot bubbles + rising iridescent steam pixel */
        var b11 = (tick + i) % 3;
        g.fillStyle = '#FFE4F8';
        g.fillRect(ox + (tx + 8 + b11 * 2) * S, oy + (ty + 7) * S, 2 * S, S);
        g.fillStyle = '#C8A8FF';
        g.fillRect(ox + (tx + 9 + (b11 & 1)) * S, oy + (ty + 4 - b11) * S, 2 * S, S);
      } else {
        /* ch === 12: Big "04" broadcast slate with blinking tally bar */
        g.fillStyle = (beat & 1) ? '#FFFFFF' : '#78A8FF';
        g.fillRect(ox + (tx + 2) * S, oy + (ty + 2) * S, 18 * S, S);
      }
      /* Subtle CRT scanline sweep on every active monitor */
      var sl = (tick * 2 + i * 5) % 17;
      g.globalAlpha = 0.16; g.fillStyle = '#FFFFFF';
      g.fillRect(ox + tx * S, oy + (ty + sl) * S, 22 * S, S);
      /* Synchronized CRT floor bounce glow flickering subtly onto the plum carpet (% 13!) */
      var bcol = TV_BOUNCE_COLS[ch % 13];
      g.globalAlpha = (beat === 0) ? 0.13 : (beat === 2) ? 0.05 : 0.09;
      g.fillStyle = bcol;
      g.fillRect(ox + (tx + 1) * S, oy + (13 * T + 4) * S, 20 * S, 8 * S);
      g.globalAlpha = (beat === 0) ? 0.08 : 0.04;
      g.fillRect(ox + (tx - 2) * S, oy + (13 * T + 12) * S, 26 * S, 7 * S);
      g.globalAlpha = 1;
    }

    /* 2. Green Room: Blinking "ON AIR" Tally Lamp, Pulsing Hollywood Vanity Bulbs & Broad Mint Beam Shimmer */
    var onAir = ((now / 620) | 0) & 1;
    if (onAir) {
      g.globalAlpha = 0.24; g.fillStyle = '#FF4252';
      g.fillRect(ox + (6 * T + 2) * S, oy + (10 * T + 7) * S, 44 * S, 16 * S);
      g.globalAlpha = 0.35; g.fillStyle = '#FF7A84';
      g.fillRect(ox + (6 * T + 5) * S, oy + (10 * T + 10) * S, 38 * S, 10 * S);
      g.globalAlpha = 1;
    }
    /* Twin Hollywood vanity bulb strips pulsing subtly warm */
    var vPulse = (slow & 1);
    g.globalAlpha = vPulse ? 0.24 : 0.12; g.fillStyle = '#FFE89A';
    g.fillRect(ox + (4 * T + 5) * S, oy + (10 * T + 9) * S, 24 * S, 8 * S);
    g.fillRect(ox + (9 * T + 1) * S, oy + (10 * T + 9) * S, 24 * S, 8 * S);
    g.globalAlpha = 1;
    g.fillStyle = '#FFFFFF';
    var litB = (tick & 3);
    g.fillRect(ox + (4 * T + 9 + litB * 5) * S, oy + (10 * T + 11) * S, S, 2 * S);
    g.fillRect(ox + (9 * T + 5 + ((3 - litB) * 5)) * S, oy + (10 * T + 11) * S, S, 2 * S);
    /* APPLAUSE lightbox flashes 3 times every 9s (item #33!) */
    var ap = now % 9000;
    if (ap < 2700 && (((ap / 450) | 0) & 1)) {
      g.globalAlpha = 0.25; g.fillStyle = '#FFC858';
      g.fillRect(ox + (11 * T - 2) * S, oy + (10 * T + 9) * S, 39 * S, 13 * S);
      g.globalAlpha = 1; g.fillStyle = '#D87C1E';
      g.fillRect(ox + (11 * T + 1) * S, oy + (10 * T + 12) * S, 33 * S, 7 * S);
      animGlyphWord(g, 'APPLAUSE', 11 * T + 17, 10 * T + 13, ox, oy, S, '#FFFCE0');
    }
    /* Stage B bare ceiling bulb swings 1px at now / 700 (item #23!) */
    var bSw = BULB_SWING[((now / 700) | 0) & 3];
    if (bSw !== 0) {
      g.fillStyle = '#5A504A';
      g.fillRect(ox + (37 * T + 6) * S, oy + (2 * T + 3) * S, 5 * S, 7 * S);
      g.fillStyle = '#201C1A';
      g.fillRect(ox + (37 * T + 8 + bSw) * S, oy + (2 * T + 2) * S, S, 3 * S);
      g.fillStyle = '#FFE89A';
      g.fillRect(ox + (37 * T + 7 + bSw) * S, oy + (2 * T + 6) * S, 3 * S, 3 * S);
      g.fillStyle = '#FFFFFF';
      g.fillRect(ox + (37 * T + 8 + bSw) * S, oy + (2 * T + 7) * S, S, S);
    }
    /* Stage C- gel spotlight ONLY wobbles 1px every 2.5s at now / 830 (item #30!) */
    if ((((now / 830) | 0) % 3) === 0) {
      g.globalAlpha = 0.08; g.fillStyle = '#E4C0FF';
      for (var wri = 2; wri <= 12; wri++) {
        var wd = SPOT_ROWS[wri][0] + 1, whw = (SPOT_ROWS[wri][1] * 6) >> 3;
        g.fillRect(ox + (19 * T + 8 - whw + wd - 3) * S, oy + (25 * T + 8 - 16 + wri * 2) * S, whw * 2 * S, 2 * S);
      }
      g.globalAlpha = 1;
    }
    var beamStep = (slow & 1);
    g.globalAlpha = beamStep ? 0.09 : 0.045;
    g.fillStyle = '#D8FFD0';
    for (var bs = 0; bs < 7; bs++) {
      var by = 12 * T + bs * 18;
      var bx = 9 * T - bs * 16;
      if (bx >= 2 * T && bx <= 12 * T) g.fillRect(ox + bx * S, oy + by * S, 26 * S, 10 * S);
    }
    g.globalAlpha = 1;

    /* 3. Pulsing Amber Zigzag Waveform on Wavy Static Backdrops (Stages C & C-) */
    var zph = (tick & 3);
    g.fillStyle = (zph & 1) ? '#FFC468' : '#E08A3C';
    /* Stage C north wavy static wall (x=27..29, y=2) */
    for (var zx = 0; zx < 6; zx++) {
      var zpx = 27 * T + zx * 8 + ((zph & 1) ? 2 : 0);
      var zpy = 2 * T + 10 + (((zx + zph) & 1) ? -1 : 1);
      g.fillRect(ox + zpx * S, oy + zpy * S, 4 * S, S);
    }
    /* Stage C- north wavy static wall (x=16..17, y=21) */
    for (var zx2 = 0; zx2 < 4; zx2++) {
      var zpx2 = 16 * T + zx2 * 8 + ((zph & 1) ? 0 : 2);
      var zpy2 = 21 * T + 10 + (((zx2 + zph) & 1) ? 1 : -1);
      g.fillRect(ox + zpx2 * S, oy + zpy2 * S, 4 * S, S);
    }

    /* 4. Dusty Floating Motes specifically inside Circular Spotlights & Green Room */
    var drift = (now / 580) | 0;
    for (var sp = 0; sp < HALL_SPOTS.length; sp++) {
      var spx = HALL_SPOTS[sp][0] * T, spy = HALL_SPOTS[sp][1] * T;
      g.fillStyle = HALL_SPOTS[sp][2];
      for (var m = 0; m < 3; m++) {
        var mx = spx - 16 + ((drift + sp * 11 + m * 17) % 36);
        var my = spy - 14 + (((drift * 2 + sp * 7 + m * 13) % 30));
        g.globalAlpha = ((drift + m + sp) & 1) ? 0.52 : 0.28;
        g.fillRect(ox + mx * S, oy + my * S, S, S);
      }
    }

    /* 5. Rank T Sanctum: Drifting Glitch-Tree Leaf Fragments, Phosphor Pixels & East Bulkhead Flame */
    for (var glf = 0; glf < 4; glf++) {
      var glx = 59 * T + ((tick * 3 + glf * 19) % 68) - 10;
      var gly = 13 * T + 10 + glf * 9 + (((tick + glf) & 1) ? 1 : 0);
      g.globalAlpha = 0.72;
      g.fillStyle = (glf & 1) ? '#2C5E3E' : '#4A8C5E';
      g.fillRect(ox + glx * S, oy + gly * S, (2 + (glf & 1)) * S, 2 * S);
    }
    for (var gi = 0; gi < 6; gi++) {
      var gx = 56 * T + ((hash(gi, tick, 401) * 132) | 0);
      var gy = 11 * T + ((hash(gi, tick, 402) * 144) | 0);
      g.globalAlpha = (gi % 3 === 0) ? 0.5 : 0.28;
      g.fillStyle = (gi & 1) ? '#B8FFC4' : '#6CE088';
      g.fillRect(ox + gx * S, oy + gy * S, (2 + (gi % 3) * 2) * S, S);
    }
    /* East Cobalt Bulkhead crisp blazing white pixel-flame pulse (clean on x=66 wall!) */
    g.globalAlpha = 0.85;
    g.fillStyle = (slow & 1) ? '#FFFFFF' : '#C8FFD8';
    g.fillRect(ox + (66 * T + 9) * S, oy + (14 * T + 10 - (slow & 1)) * S, 3 * S, 6 * S);
    g.fillStyle = '#FFFFFF';
    g.fillRect(ox + (66 * T + 10) * S, oy + (14 * T + 8 - (slow & 1)) * S, S, 7 * S);
    g.globalAlpha = 1;
  };

  /* ── h1_storm: Monumental Storm Sanctuary ("Stone Ring, Rift & Pool") ── */
  /* Shared asymmetrical puddle list [tileX, tileY, halfW, halfH, shapeId] used by PAINT.h1 and ANIM.h1 (item #39!) */
  var H1_PUD = [
    [5, 5, 4, 2, 3],   /* tiny twin drops */
    [7, 6, 10, 4, 0],  /* big seam-L */
    [14, 7, 4, 2, 1],  /* tiny 3-bead chain */
    [7, 9, 11, 4, 2],  /* big kidney */
    [13, 9, 7, 3, 0],  /* medium seam-L */
    [6, 11, 3, 2, 3],  /* tiny twin drops */
    [14, 12, 8, 3, 2], /* medium kidney */
    [8, 13, 4, 1, 1],  /* tiny 3-bead chain */
    [12, 13, 6, 3, 4]  /* medium rivulet */
  ];
  /* Row-offset profiles for 5 puddle shapes [dxShift, wScalePct]: 0=seam-L, 1=3-bead, 2=kidney, 3=twin, 4=rivulet */
  var PUD_SHAPE: any[] = [
    [[-4, 55], [-4, 55], [-2, 100], [1, 90], [3, 60]],
    [[-5, 35], [0, 45], [5, 35]],
    [[-2, 75], [-3, 95], [-1, 80], [2, 95], [1, 70]],
    [[-4, 40], [3, 45]],
    [[-1, 40], [0, 50], [1, 45], [0, 40], [-1, 35]]
  ];
  /* Hand-cut outer ritual ring blocks [dx, dy, w, h, toneIdx, flag: '' | 's'(sunk) | 'o'(shoved out)] + north moss (item #38!) */
  var RING_STONES: any[] = [
    [-6, -50, 12, 5, 3, ''], [10, -49, 10, 5, 2, ''], [23, -46, 11, 5, 1, 's'],
    [37, -39, 10, 5, 3, ''], [50, -30, 9, 6, 2, 'o'], [59, -18, 8, 7, 2, ''],
    [64, -6, 7, 10, 3, ''], [62, 8, 8, 9, 1, 's'], [54, 21, 9, 7, 2, ''],
    [41, 33, 11, 5, 3, ''], [25, 41, 12, 5, 2, ''], [8, 45, 11, 5, 3, ''],
    [-11, 46, 10, 5, 2, ''], [-56, 18, 8, 7, 2, 'o'],
    [-68, 4, 7, 9, 3, ''], [-67, -11, 8, 9, 1, 's'], [-61, -24, 9, 7, 3, ''],
    [-48, -36, 10, 5, 2, ''], [-33, -44, 11, 5, 3, ''], [-19, -49, 10, 5, 2, '']
  ];
  var INNER_KERB: any[] = [
    [-6, -35, 11, 4], [14, -33, 10, 4], [33, -24, 9, 4], [44, -9, 6, 8], [43, 8, 6, 8],
    [30, 23, 10, 4], [10, 31, 11, 4], [-13, 31, 10, 4], [-47, -6, 6, 8], [-35, -24, 10, 4]
  ];
  /* Organic zig-zag rift reflection table [[dx, w], ...] with rows 3 & 6 dropped (item #41!) */
  var RIFT_REF = [
    [-1, 14], [2, 11], [-2, 12], [0, 0], [1, 9],
    [-2, 10], [0, 0], [2, 7], [-1, 6], [1, 4]
  ];
  var MIST_SPEED = [1, 2, 1, 1];
  var MIST_DY = [0, -2, 2];
  var H1_WHITECAPS = [
    [1, 16], [3, 18], [1, 19], [17, 16], [19, 18], [16, 19], [1, 2], [18, 2]
  ];

  PAINT.h1 = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y, i;
    /* Storm ramp (ART-BIBLE §4 storm) + deep indigo sky bands tuned for ambient=0.62 */
    var STN = ['#0A0A0F', '#171727', '#222642', '#2F405A', '#405F6F', '#537E82'];
    var SKYB = ['#231952', '#1C1642', '#18183A', '#17203A', '#1B2C48'];
    var SEA_B = ['#182442', '#1D2F52', '#253C60', '#2F4B6E', '#3D627E'];
    function isOuterOpen(tx, ty) {
      if (at(room, tx, ty) !== '#') return false;
      var f1 = ty + 1 < Ht && at(room, tx, ty + 1) !== '#';
      var f2 = !f1 && ty + 2 < Ht && at(room, tx, ty + 2) !== '#' && at(room, tx, ty + 1) === '#';
      if (f1 || f2) return false;
      var adjWalk = (ty > 0 && at(room, tx, ty - 1) !== '#') || (tx > 0 && at(room, tx - 1, ty) !== '#') || (tx + 1 < Wd && at(room, tx + 1, ty) !== '#');
      return !adjWalk;
    }

    /* 1. Ground planes: storm moor flagstones (.), raised ritual stone dais (,),
          and the Black Mirror Tidal Pool (w) */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') { R(X, Y, T, T, STN[0]); continue; }
      if (ch === '.') {
        /* Rain-slick storm-slate sanctuary flagstones with wet moonlit bevels */
        var fh = hash(x, y, 41);
        var tones = ['#192136', '#1C243A', '#212A42', '#26324B'];
        if (fh < 0.5) {
          R(X, Y, T, T, tones[(hash(x, y, 42) * 4) | 0]);
          R(X, Y + 9, 9, 7, tones[(hash(x, y, 43) * 4) | 0]);
          R(X + 9, Y + 9, 7, 7, tones[(hash(x, y, 44) * 4) | 0]);
          R(X, Y + 8, T, 1, STN[0]); R(X + 8, Y + 9, 1, 7, STN[0]);
        } else {
          for (i = 0; i < 4; i++) R(X + (i & 1) * 8, Y + (i >> 1) * 8, 8, 8, tones[(hash(x, y, 45 + i) * 4) | 0]);
          R(X, Y + 8, T, 1, STN[0]); R(X + 8, Y, 1, 8, STN[0]); R(X + 6, Y + 8, 1, 8, STN[0]);
        }
        R(X, Y, T, 1, STN[0]); R(X, Y, 1, T, STN[0]);
        /* Wet moonlit top-left slab bevels (storm steps 3-5) */
        var wRim = hash(x, y, 48) > 0.62 ? STN[4] : STN[3];
        R(X + 1, Y + 1, 7, 1, wRim); R(X + 1, Y + 2, 2, 1, STN[3]);
        R(X + 1, Y + 9, 5, 1, STN[3]);
        /* Oxidized amber-ochre ironstone & verdigris coastal lichen flecks (natural hue variety) */
        if (hash(x, y, 49) > 0.58 && (x <= 5 || x >= 15 || y >= 12 || y <= 6)) {
          R(X + 3, Y + 11, 4, 2, '#244A40'); R(X + 4, Y + 10, 3, 2, '#346854');
          if (hash(x, y, 50) > 0.45) R(X + 5, Y + 10, 2, 1, '#4C8E70');
        } else if (hash(x, y, 50) > 0.72) {
          R(X + 10, Y + 4, 3, 2, '#4E3C28'); R(X + 10, Y + 4, 2, 1, '#84623C');
        }
      } else if (ch === ',') {
        /* Elevated storm-slate ritual stonework (Dais, Causeway, Stone Ring & Steps) */
        var sh = hash(x, y, 51);
        R(X, Y, T, T, sh < 0.42 ? STN[2] : (sh > 0.78 ? '#31425B' : '#28364F'));
        R(X, Y, T, 1, STN[1]); R(X, Y, 1, T, STN[1]);
        R(X, Y + 8, T, 1, STN[1]); R(X + ((x & 1) ? 8 : 5), Y, 1, 8, STN[1]);
        /* Crisp wet moonlit top-left slate highlights */
        R(X + 1, Y + 1, 8, 1, STN[4]); R(X + 1, Y + 9, 6, 1, STN[4]);
        if (hash(x, y, 52) > 0.65) R(X + 1, Y + 1, 3, 1, STN[5]);
        /* Warm weathered brass/sandstone inlay ticks along dais & ring joints */
        if ((y === 2 || y === 3) && (x === 7 || x === 13)) {
          R(X + 2, Y + 12, 12, 2, '#6A502C'); R(X + 4, Y + 12, 8, 1, '#B48844');
        }
        /* Rift Dais carved rune border (y=2..4) with lilac thread glyphs */
        if (y >= 2 && y <= 4 && x === 10) {
          R(X + 2, Y, 12, T, '#1D2036'); R(X + 4, Y, 8, T, '#2B3252');
          R(X + 2, Y, 1, T, '#6A5434'); R(X + 13, Y, 1, T, '#6A5434');
          R(X + 6, Y + 3, 4, 3, '#3B2D66'); R(X + 7, Y + 4, 2, 2, '#B892FF');
          R(X + 6, Y + 10, 4, 3, '#3B2D66'); R(X + 7, Y + 11, 2, 2, '#8E6BD6');
          R(X + 7, Y + 4, 1, 1, '#F7EBF9');
        }
        /* Beveled front stone step risers along the Rift Dais (y=4) & Coastal Steps (y=14) */
        if ((y === 4 && x >= 5 && x <= 15) || (y === 14 && x >= 8 && x <= 12)) {
          R(X, Y + 9, T, 1, STN[5]);
          R(X, Y + 10, T, 2, STN[4]);
          R(X, Y + 12, T, 3, STN[1]);
          R(X, Y + 15, T, 1, STN[0]);
          if (y === 14 && x === 10) {
            R(X + 5, Y + 3, 6, 4, '#34265A');
            R(X + 6, Y + 4, 4, 2, '#8E6BD6'); R(X + 7, Y + 5, 2, 2, '#B892FF');
            R(X + 7, Y + 4, 1, 1, '#F7EBF9');
          }
        } else if (at(room, x, y + 1) === '.') {
          R(X, Y + 13, T, 1, STN[4]);
          R(X, Y + 14, T, 2, STN[1]);
        }
      } else if (ch === 'w') {
        /* The Black Mirror Tidal Pool: deep indigo-teal storm mirror base */
        var deep = y >= 16 && x >= 7 && x <= 13;
        R(X, Y, T, T, deep ? '#0E162B' : '#14223B');
        if (!deep) R(X + 1, Y + 1, 14, 14, '#182A46');
        /* Irregular stepped wet basalt shoreline rim & moonlit sea-foam wisps */
        if (at(room, x, y - 1) !== 'w') {
          R(X, Y, T, 2, '#1A2B42'); R(X, Y + 2, T, 1, STN[4]);
          if (hash(x, y, 56) > 0.30) R(X + 2, Y + 3, 5, 1, '#6896AE');
          if (hash(x, y, 57) > 0.50) R(X + 10, Y + 2, 4, 1, '#9CC6CE');
        }
        if (at(room, x - 1, y) !== 'w') { R(X, Y, 2, T, '#15253C'); R(X + 2, Y + 2, 1, T - 4, STN[3]); }
        if (at(room, x + 1, y) !== 'w') { R(X + T - 2, Y, 2, T, '#101C30'); }
        if (hash(x, y, 58) > 0.48) R(X + 3, Y + 7, 7, 1, STN[3]);
      }
    }

    /* 1b. Continuous Room-Space Black Mirror Tidal Pool Reflections (rift + lilac moon + amber lamps!) */
    var rcx0 = 10 * T + 8;
    for (var wyR = 15 * T + 3; wyR < 19 * T - 2; wyR++) {
      var depth = wyR - (15 * T + 3);
      var tyR = (wyR / T) | 0;
      if (at(room, (rcx0 / T) | 0, tyR) !== 'w') continue;
      if (depth < 46 && (depth & 1) === 0) {
        var jSway = ((hash(depth, 1, 63) * 3) | 0) - 1;
        if (at(room, 8, tyR) === 'w') R(rcx0 - 24 + jSway, wyR, 8, 1, '#192948');
        if (at(room, 12, tyR) === 'w') R(rcx0 + 16 - jSway, wyR, 8, 1, '#192948');
      }
      /* Warm inverted amber brass stormlamp glints on left (x=7) & right (x=13) pool edges */
      if (depth >= 6 && depth <= 44 && (depth % 3) === 0 && hash(depth, 4, 66) > 0.30) {
        var lw = Math.max(2, 8 - (depth >> 3));
        if (at(room, 7, tyR) === 'w') R(7 * T + 8 - (lw >> 1), wyR, lw, 1, depth < 22 ? '#C48436' : '#7A5024');
        if (at(room, 13, tyR) === 'w') R(13 * T + 8 - (lw >> 1), wyR, lw, 1, depth < 22 ? '#C48436' : '#7A5024');
      }
    }
    /* Baked zig-zag RIFT_REF bars (rows 3 & 6 dropped) + lilac moon shimmer */
    for (var rri = 0; rri < RIFT_REF.length; rri++) {
      var rdx = RIFT_REF[rri][0], rrw = RIFT_REF[rri][1];
      if (!rrw) continue;
      var rry = 15 * T + 4 + rri * 5;
      R(rcx0 - rrw + rdx, rry, rrw * 2, 2, rri < 4 ? '#355078' : '#253A5C');
      R(rcx0 - (rrw >> 1) + rdx, rry, rrw, 1, rri < 5 ? '#7C86E4' : STN[5]);
      if (rri < 3) R(rcx0 - 2 + rdx, rry, 4, 1, '#B892FF');
    }
    /* Detached moonlit & lilac water side glints breaking symmetry */
    R(rcx0 - 18, 16 * T + 2, 5, 1, STN[5]); R(rcx0 - 17, 16 * T + 2, 2, 1, '#C4E0FF');
    R(rcx0 + 14, 17 * T + 3, 5, 1, '#8E6BD6'); R(rcx0 + 15, 17 * T + 3, 2, 1, '#B892FF');
    R(rcx0 + 24, 16 * T + 8, 6, 1, '#6A6AD4'); R(rcx0 + 26, 16 * T + 8, 2, 1, '#E8E4F4');
    /* Irregular wet basalt tide-rocks & sea-foam breaking rectangular shoreline tile borders */
    var tideRocks: any[] = [
      [8 * T + 13, 15 * T + 1, 6, 4], [12 * T - 2, 15 * T + 2, 7, 4],
      [6 * T + 1, 16 * T + 1, 7, 5], [14 * T + 9, 16 * T + 2, 6, 4],
      [6 * T + 4, 18 * T + 9, 8, 5], [14 * T + 4, 18 * T + 8, 8, 5]
    ];
    for (var tri = 0; tri < tideRocks.length; tri++) {
      var tr = tideRocks[tri];
      R(tr[0], tr[1], tr[2], tr[3], STN[0]);
      R(tr[0] + 1, tr[1], tr[2] - 2, tr[3] - 1, STN[2]);
      R(tr[0] + 1, tr[1], tr[2] - 3, 1, STN[5]);
      R(tr[0], tr[1] + tr[3], tr[2], 1, '#7CA8BC');
    }

    /* 1c. Windswept West Causeway Architecture (x=1..4, y=4..6): step risers, rusted handrail posts, cairn & sea-grass */
    R(1 * T + 12, 5 * T + 1, 2, 14, STN[1]); R(1 * T + 11, 5 * T + 1, 1, 14, STN[5]);
    R(3 * T + 13, 5 * T + 1, 2, 14, STN[1]); R(3 * T + 12, 5 * T + 1, 1, 14, STN[5]);
    /* Two warm rusted bronze/iron handrail posts on causeway cliff lip */
    var railP = [[2 * T + 4, 4 * T + 12], [4 * T + 6, 4 * T + 12]];
    for (var rpi = 0; rpi < 2; rpi++) {
      var rpx = railP[rpi][0], rpy = railP[rpi][1];
      R(rpx - 1, rpy + 2, 4, 2, STN[0]);
      R(rpx, rpy - 7, 2, 10, '#5A3624'); R(rpx, rpy - 7, 1, 9, '#A0623E');
      R(rpx, rpy - 7, 1, 2, '#D08B52');
      R(rpx + 2, rpy - 5, rpi === 0 ? 7 : 4, 1, '#7D4E34');
    }
    /* Tiny storm-lashed stacked stone cairn at (2,4) with warm ochre lichen */
    R(2 * T + 11, 4 * T + 9, 5, 3, STN[0]); R(2 * T + 12, 4 * T + 9, 3, 2, STN[2]);
    R(2 * T + 12, 4 * T + 7, 3, 2, STN[4]); R(2 * T + 13, 4 * T + 6, 2, 1, STN[5]);
    R(2 * T + 12, 4 * T + 9, 1, 1, '#9A783C');
    /* Wind-bent coastal sea-grass tufts leaning right in the gale along cliff lips */
    var grassPts: any[] = [[2, 4, 2, 13], [4, 4, 12, 13], [2, 6, 6, 4], [4, 6, 10, 8], [16, 4, 4, 10], [17, 7, 8, 6], [4, 12, 3, 10], [15, 13, 10, 7]];
    for (var gpi = 0; gpi < grassPts.length; gpi++) {
      var gpx = grassPts[gpi][0] * T + grassPts[gpi][2], gpy = grassPts[gpi][1] * T + grassPts[gpi][3];
      R(gpx, gpy, 2, 2, '#1A3830'); R(gpx + 1, gpy - 2, 2, 2, '#2E6250'); R(gpx + 3, gpy - 3, 2, 1, '#4C8E72');
    }

    /* 2. Contact shadows under cliffs and beside canyon walls */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) === '#') continue;
      X = x * T; Y = y * T;
      if (at(room, x, y - 1) === '#') {
        g.globalAlpha = 0.48; R(X, Y, T, 3, STN[0]);
        g.globalAlpha = 0.22; R(X, Y + 3, T, 3, STN[0]);
        g.globalAlpha = 1;
      }
      if (at(room, x - 1, y) === '#') { g.globalAlpha = 0.28; R(X, Y, 3, T, STN[0]); g.globalAlpha = 1; }
      if (at(room, x + 1, y) === '#') { g.globalAlpha = 0.28; R(X + T - 3, Y, 3, T, STN[0]); g.globalAlpha = 1; }
    }

    /* 3. Hand-Cut Ritual Stone Circle from RING_STONES & INNER_KERB */
    var rcx = 10 * T + 8, rcy = 10 * T + 8;
    pool(R, g, rcx, rcy, 78, 56, '#0E1220', 0.22);
    for (var rsi = 0; rsi < RING_STONES.length; rsi++) {
      var st = RING_STONES[rsi];
      var sunk = st[5] === 's';
      var sxR = rcx + st[0], syR = rcy + st[1] + (sunk ? 1 : 0), swR = st[2], shR = st[3];
      R(sxR - 1, syR, swR + 2, shR + 1, STN[0]);
      R(sxR, syR, swR, shR, sunk ? STN[2] : STN[Math.min(4, st[4] + 1)]);
      R(sxR, syR, swR - 1, 1, sunk ? STN[3] : STN[5]);
      if (st[1] < -16 && (rsi & 1) === 0) {
        R(sxR + swR, syR + 1, 2, 2, '#1F443A'); R(sxR + swR, syR + 1, 1, 1, '#3E7A64');
      } else if (rsi % 5 === 1) {
        R(sxR + 1, syR + shR - 2, 2, 1, '#7A5E36');
      }
    }
    /* 10 low hand-cut inner kerb stones */
    for (var iki = 0; iki < INNER_KERB.length; iki++) {
      var ik = INNER_KERB[iki];
      R(rcx + ik[0] - 1, rcy + ik[1], ik[2] + 1, ik[3] + 1, STN[0]);
      R(rcx + ik[0], rcy + ik[1], ik[2], ik[3], (iki & 1) ? STN[3] : STN[2]);
      R(rcx + ik[0], rcy + ik[1], ik[2] - 1, 1, STN[5]);
    }
    /* 8 weathered rune marker tablets inlaid unevenly around perimeter (SW one shattered!) */
    for (var ti2 = 0; ti2 < 8; ti2++) {
      var tang = ti2 * (Math.PI / 4) + (hash(ti2, 3, 73) - 0.5) * 0.16;
      var tmx2 = Math.round(rcx + Math.cos(tang) * 68);
      var tmy2 = Math.round(rcy + Math.sin(tang) * 48);
      if (ti2 === 3) {
        R(tmx2 - 5, tmy2 - 1, 4, 3, STN[2]); R(tmx2 - 4, tmy2 - 1, 2, 1, STN[5]);
        R(tmx2 + 2, tmy2 + 2, 3, 2, STN[3]); R(tmx2 - 1, tmy2 + 3, 4, 2, '#224A3E');
        R(tmx2 + 4, tmy2 - 2, 2, 2, '#3E7A64');
      } else {
        R(tmx2 - 4, tmy2 - 2, 8, 5, STN[0]);
        R(tmx2 - 3, tmy2 - 2, 6, 4, STN[3]); R(tmx2 - 3, tmy2 - 2, 5, 1, STN[5]);
        /* Alternating lilac thread & warm amber-gold storm runes for clear hue richness */
        R(tmx2 - 1, tmy2 - 1, 2, 2, (ti2 & 1) ? '#B892FF' : (ti2 % 4 === 0 ? '#D8A24C' : '#7CA8E4'));
      }
    }
    /* Central carved storm compass stone medallion with brass cardinal pins & lilac core */
    blob(R, rcx, rcy, 10, 7, STN[0]);
    blob(R, rcx, rcy, 8, 5, STN[3]);
    R(rcx - 7, rcy, 15, 1, STN[5]); R(rcx, rcy - 4, 1, 9, STN[5]);
    R(rcx - 7, rcy, 2, 1, '#C49448'); R(rcx + 6, rcy, 2, 1, '#C49448');
    R(rcx, rcy - 4, 1, 2, '#C49448'); R(rcx, rcy + 3, 1, 2, '#C49448');
    R(rcx - 1, rcy - 1, 3, 2, '#8E6BD6'); R(rcx, rcy - 1, 1, 1, '#F7EBF9');

    /* 4. Varied Storm Puddles (H1_PUD + PUD_SHAPE) with sky/amber/lilac sheen + ring-to-pool rivulet */
    for (i = 0; i < H1_PUD.length; i++) {
      var pd = H1_PUD[i], px = pd[0] * T + 8, py = pd[1] * T + 8, pw = pd[2], ph2 = pd[3], sid = pd[4] || 0;
      var prof = PUD_SHAPE[sid % PUD_SHAPE.length];
      var pudHi = (i === 1 || i === 4) ? '#A688DC' : (i === 0 || i === 2) ? '#C89852' : '#7CAEC4';
      if (sid === 1) {
        for (var biP = 0; biP < 3; biP++) {
          var bpx = px + prof[biP][0], bpy = py + (biP - 1);
          var bwP = Math.max(2, Math.round((pw * prof[biP][1]) / 100));
          R(bpx - 1, bpy - 1, bwP + 2, 3, '#10182A');
          R(bpx, bpy, bwP, 2, '#243C5E'); R(bpx, bpy, Math.max(1, bwP - 1), 1, pudHi);
        }
      } else if (sid === 3) {
        for (var tiP = 0; tiP < 2; tiP++) {
          var tpx = px + prof[tiP][0], tpy = py + (tiP ? 1 : -1);
          var twP = Math.max(2, Math.round((pw * prof[tiP][1]) / 100));
          R(tpx - 1, tpy - 1, twP + 2, 3, '#10182A');
          R(tpx, tpy, twP, 2, '#223A5A'); R(tpx, tpy, Math.max(1, twP - 1), 1, pudHi);
        }
      } else {
        var rCnt = prof.length;
        for (var dyi = 0; dyi < rCnt; dyi++) {
          var dyP = Math.round(((dyi - (rCnt - 1) / 2) * (ph2 * 2)) / Math.max(1, rCnt - 1));
          var wwP = Math.max(3, Math.round((pw * 2 * prof[dyi][1]) / 100));
          var sxP = px - (wwP >> 1) + prof[dyi][0];
          if (dyi === 0) R(sxP, py + dyP - 1, wwP, 1, '#10182A');
          R(sxP - 1, py + dyP, 1, 2, '#10182A');
          R(sxP, py + dyP, wwP, 2, (dyi <= (rCnt >> 1)) ? '#1F3554' : '#294466');
          if (dyi === 1) R(sxP + 2, py + dyP, Math.max(2, wwP - 4), 1, STN[5]);
        }
        R(px - (pw >> 1), py - ph2 + 1, Math.max(2, pw - 2), 1, pudHi);
      }
    }
    /* Meandering rainwater rivulet trickling from south ring channel down y=13..14 steps into the Tidal Pool */
    for (var rvY = 13 * T + 5; rvY <= 15 * T + 2; rvY += 2) {
      var rvX = 10 * T + 5 + (((rvY >> 2) % 3) - 1);
      R(rvX - 1, rvY, 1, 2, '#10182A');
      R(rvX, rvY, 2, 2, '#2A486C');
      if ((rvY & 4) === 0) R(rvX, rvY, 1, 1, '#8EC2D4');
    }

    /* 5. Outer # tiles: Stepped Storm Indigo Sky + Distant Peaks + Cloud Banks + Lilac Crescent Moon (top),
          Stormy Horizon Sea + Mist Headlands (bottom), and Wet Basalt Cliffs around the sanctuary! */
    var Wp = Wd * T, Hp = Ht * T;
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (!isOuterOpen(x, y)) continue;
      X = x * T; Y = y * T;
      for (var pyS = 0; pyS < T; pyS++) {
        var wyS = Y + pyS;
        if (wyS < 7 * T) {
          /* Upper sky: stepped deep storm indigo bands with 1px Bayer edge strips */
          var bi = wyS < 28 ? 0 : wyS < 54 ? 1 : wyS < 78 ? 2 : wyS < 98 ? 3 : 4;
          var seamAt = bi === 0 ? 27 : bi === 1 ? 53 : bi === 2 ? 77 : bi === 3 ? 97 : -9;
          for (var pxS = 0; pxS < T; pxS++) {
            var wxS = X + pxS;
            var colS = SKYB[bi];
            if (wyS === seamAt && ((wxS + wyS) & 1) === 0) colS = SKYB[Math.min(4, bi + 1)];
            else if (wyS === seamAt + 1 && ((wxS + wyS) & 1) === 1) colS = SKYB[bi];
            R(wxS, wyS, 1, 1, colS);
          }
        } else {
          /* Coastal flanks & abyss: layered deep storm sea & sea-mist bands (teal-indigo) */
          var si = wyS < 156 ? 0 : wyS < 204 ? 1 : wyS < 252 ? 2 : wyS < 292 ? 3 : 4;
          R(X, wyS, T, 1, SEA_B[si]);
        }
      }
    }
    /* Subtle coastal sea-swell crests along left/right open flanks (y=7..14) */
    for (var fwy = 7 * T + 6; fwy < 14 * T + 6; fwy += 9) {
      for (var fwx = 0; fwx < Wp; fwx += 14) {
        if (!isOuterOpen(((fwx + 4) / T) | 0, (fwy / T) | 0)) continue;
        var fwOff = ((hash(fwx, fwy, 85) * 5) | 0);
        R(fwx + fwOff, fwy, 7, 1, '#3B587A');
        if (hash(fwx, fwy, 86) > 0.5) R(fwx + fwOff + 2, fwy - 1, 3, 1, STN[5]);
      }
    }
    /* Upper-sky distant storm mountain ridge silhouettes (50% haze toward #0C0920) + moonlit rim */
    for (var rxM = 0; rxM < Wp; rxM += 2) {
      var txM = (rxM / T) | 0;
      var peakL = Math.round(62 - Math.abs(rxM - 34) * 0.48 - Math.sin(rxM * 0.14) * 6);
      var peakR = Math.round(74 - Math.abs(rxM - 296) * 0.52 - Math.cos(rxM * 0.12) * 7);
      var pTop = rxM < 120 ? peakL : (rxM > 224 ? peakR : 999);
      for (var ryM = Math.max(12, pTop); ryM < 112; ryM += 2) {
        if (!isOuterOpen(txM, (ryM / T) | 0)) continue;
        var isEdge = ryM <= pTop + 1;
        R(rxM, ryM, 2, 2, isEdge ? (rxM > 224 ? '#4B648E' : '#324066') : (ryM < pTop + 12 ? '#23274A' : '#1B1D3B'));
      }
    }
    /* Layered billowing storm cloud banks tucked into upper sky corners */
    var cloudBanks: any[] = [
      [14, 18, 22, 6], [42, 22, 20, 7], [68, 16, 16, 5],
      [252, 28, 18, 5], [312, 40, 22, 7], [284, 58, 26, 7], [322, 74, 16, 5]
    ];
    for (var cbi = 0; cbi < cloudBanks.length; cbi++) {
      var cb = cloudBanks[cbi];
      var cbx = cb[0], cby = cb[1], crx = cb[2], cry = cb[3];
      for (var cdy = -cry; cdy <= cry; cdy++) {
        var chw = Math.round(crx * Math.sqrt(Math.max(0, 1 - (cdy * cdy) / (cry * cry || 1))));
        for (var cdx = -chw; cdx < chw; cdx += 2) {
          var ccx = cbx + cdx, ccy = cby + cdy;
          if (ccx < 0 || ccx >= Wp || ccy < 0 || ccy >= Hp) continue;
          if (!isOuterOpen((ccx / T) | 0, (ccy / T) | 0)) continue;
          R(ccx, ccy, 2, 1, cdy <= -cry + 2 ? '#344668' : (cdy < 1 ? '#23284A' : '#181834'));
        }
      }
    }
    /* Sparse seeded 2x2 stars where clouds part (strictly inside outer open sky tiles!) */
    var skyStars: any[] = [
      [18, 8, '#E8E4F4'], [54, 10, '#8C86A8'], [82, 6, '#B892FF'], [28, 34, '#E8E4F4'],
      [12, 52, '#8C86A8'], [258, 10, '#E8E4F4'], [316, 10, '#8C86A8'], [298, 36, '#B892FF'],
      [252, 44, '#E8E4F4'], [324, 24, '#E8E4F4'], [310, 62, '#8C86A8'], [14, 118, '#8C86A8']
    ];
    for (var ssi = 0; ssi < skyStars.length; ssi++) {
      var stx = skyStars[ssi][0], sty = skyStars[ssi][1];
      if (isOuterOpen((stx / T) | 0, (sty / T) | 0)) R(stx, sty, 2, 2, skyStars[ssi][2]);
    }
    /* Lilac crescent moon glimpse in the top-right sky opening (ART-BIBLE §3 palette, tuned for ambient=0.62) */
    var mcx = 17 * T + 18, mcy = 1 * T + 8, mr = 9;
    /* Soft stepped halo strictly inside open sky */
    for (var hdy = -14; hdy <= 14; hdy++) for (var hdx = -14; hdx <= 14; hdx++) {
      var hd2 = hdx * hdx + hdy * hdy;
      if (hd2 > 196 || hd2 < 81) continue;
      var hpx = mcx + hdx, hpy = mcy + hdy;
      if (!isOuterOpen((hpx / T) | 0, (hpy / T) | 0)) continue;
      if (hd2 < 130 && ((hdx + hdy) & 1) === 0) R(hpx, hpy, 1, 1, '#3A3070');
      else if (((hdx ^ hdy) & 3) === 0) R(hpx, hpy, 1, 1, '#2B2358');
    }
    for (var mdy = -mr; mdy <= mr; mdy++) for (var mdx = -mr; mdx <= mr; mdx++) {
      var md = mdx * mdx + mdy * mdy;
      if (md > mr * mr) continue;
      var mpx = mcx + mdx, mpy = mcy + mdy;
      if (!isOuterOpen((mpx / T) | 0, (mpy / T) | 0)) continue;
      var cutD = (mdx + 4) * (mdx + 4) + (mdy + 2) * (mdy + 2);
      var mCol = cutD < (mr - 1) * (mr - 1) ? '#261D48' : (md > (mr - 2) * (mr - 2) ? '#A882F0' : '#D5BAFF');
      R(mpx, mpy, 1, 1, mCol);
    }
    /* Lower-flank stormy wave crests, mist bands & distant headland silhouette + lighthouse amber sea glint */
    for (var wyW = 14 * T + 6; wyW < Hp; wyW += 7) {
      for (var wxW = 0; wxW < Wp; wxW += 12) {
        var txW = ((wxW + 4) / T) | 0, tyW = (wyW / T) | 0;
        if (!isOuterOpen(txW, tyW)) continue;
        var wOff = ((hash(wxW, wyW, 87) * 5) | 0);
        var wLen = 6 + ((hash(wxW, wyW, 88) * 6) | 0);
        var isNear = wyW > 17 * T;
        R(wxW + wOff, wyW, wLen, 1, isNear ? STN[4] : STN[3]);
        if (hash(wxW, wyW, 89) > 0.58) R(wxW + wOff + 1, wyW - 1, Math.max(2, wLen - 4), 1, STN[5]);
      }
    }
    /* Warm lighthouse beacon reflection trail on the SE storm sea */
    for (var lry = 18 * T + 2; lry < Hp - 2; lry += 4) {
      if (!isOuterOpen(18, (lry / T) | 0)) continue;
      var lrw = Math.max(3, 10 - ((lry - 18 * T) >> 2));
      R(18 * T + 8 - (lrw >> 1) + (((lry >> 2) & 1) ? 1 : -1), lry, lrw, 1, lry < 19 * T + 8 ? '#C89644' : '#7A5628');
    }

    /* 5b. Asymmetric Gothic Basalt Cliffs, Wet Slate Masonry, Collapsed East Rim, NE Fence & SE Lighthouse */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (f1 || f2) {
        R(X, Y, T, T, STN[1]);
        for (var cr = 0; cr < 4; cr++) {
          var coff = ((y * 4 + cr) & 1) ? 7 : 2;
          R(X, Y + cr * 4, T, 3, hash(x, y * 4 + cr, 81) < 0.42 ? STN[1] : STN[2]);
          R(X + coff, Y + cr * 4, 1, 3, STN[0]);
          R(X, Y + cr * 4 + 3, T, 1, STN[0]);
        }
        if (f2) {
          R(X, Y, T, 1, STN[5]); R(X, Y + 1, T, 1, STN[4]); R(X, Y + 2, T, 1, STN[2]);
          if (y === 0 && (x === 6 || x === 8 || x === 12 || x === 14)) {
            R(X + 3, Y, 10, 16, STN[2]); R(X + 3, Y, 2, 16, STN[4]); R(X + 3, Y, 1, 16, STN[5]); R(X + 12, Y, 1, 16, STN[0]);
          }
        } else {
          if (y === 1 && (x === 6 || x === 8 || x === 12 || x === 14)) {
            R(X + 3, Y, 10, 14, STN[2]); R(X + 3, Y, 2, 14, STN[4]); R(X + 3, Y, 1, 14, STN[5]); R(X + 12, Y, 1, 14, STN[0]);
          }
          if (hash(x, y, 83) > 0.56) { g.globalAlpha = 0.34; R(X + 6, Y + 1, 2, 13, '#06080E'); g.globalAlpha = 1; }
          if (hash(x, y, 84) > 0.68) R(X + 2, Y + 8, 3, 2, '#2B5648');
          R(X, Y + 14, T, 2, STN[0]);
        }
      } else {
        var adjWalk = (y > 0 && at(room, x, y - 1) !== '#') || (x > 0 && at(room, x - 1, y) !== '#') || (x + 1 < Wd && at(room, x + 1, y) !== '#');
        if (adjWalk) {
          /* Wet storm-slate basalt rim cap separating cliffs cleanly from sky & sea */
          R(X, Y, T, T, STN[1]);
          R(X + 2, Y + 4, 5, 4, STN[2]); R(X + 9, Y + 9, 5, 4, STN[0]);
          if (y > 0 && at(room, x, y - 1) !== '#') { R(X, Y, T, 1, STN[5]); R(X, Y + 1, T, 1, STN[4]); R(X, Y + 2, T, 1, STN[2]); }
          if (x > 0 && at(room, x - 1, y) !== '#') { R(X, Y, 1, T, STN[5]); R(X + 1, Y, 1, T, STN[4]); R(X + 2, Y, 1, T, STN[2]); }
          if (x + 1 < Wd && at(room, x + 1, y) !== '#') { R(X + T - 2, Y, 2, T, STN[3]); R(X + T - 3, Y, 1, T, STN[4]); }
          if (x >= 19 && y >= 7 && y <= 13) {
            R(X + 1, Y + 2, 14, 12, '#13213A');
            R(X + 2, Y + 3, 5, 4, STN[2]); R(X + 3, Y + 3, 3, 1, STN[5]);
            R(X + 8, Y + 9, 5, 4, STN[1]); R(X + 9, Y + 9, 3, 1, STN[4]);
            R(X + 6, Y + 6, 2, 1, '#9CC6CE'); R(X + 11, Y + 4, 2, 1, '#7AA8BC');
          }
        }
      }
    }
    /* NE snapped rusted bronze/iron fence on rim at x=16..18, y=3..4 */
    R(16 * T + 4, 3 * T + 2, 2, 11, '#583422'); R(16 * T + 4, 3 * T + 2, 1, 10, '#9E603E');
    R(17 * T + 6, 3 * T + 4, 2, 10, '#583422'); R(17 * T + 6, 3 * T + 4, 1, 9, '#9E603E');
    R(16 * T + 5, 3 * T + 5, 18, 1, '#845034'); R(16 * T + 5, 3 * T + 9, 10, 1, '#663E28');
    R(18 * T + 6, 4 * T + 4, 2, 8, '#583422'); R(18 * T + 2, 4 * T + 7, 5, 1, '#845034');
    /* SE corner distant coastal lighthouse on rocky skerry at (18,17) */
    R(18 * T + 2, 17 * T + 12, 12, 4, STN[0]); R(18 * T + 4, 17 * T + 11, 8, 2, STN[3]);
    R(18 * T + 4, 17 * T + 10, 6, 1, STN[5]);
    R(18 * T + 6, 17 * T + 3, 4, 9, '#B2BEC8'); R(18 * T + 6, 17 * T + 6, 4, 2, '#C03C44');
    R(18 * T + 5, 17 * T + 1, 6, 2, STN[1]); R(18 * T + 7, 17 * T + 2, 2, 2, '#D8A848');

    /* 6. Sculpted Pointed Gothic Ruined Lancet Archway framing the Lightning Rift at (10, 2) */
    var ax0 = 9 * T, ay0 = 1, aw0 = 3 * T, acx = ax0 + 24;
    R(ax0 - 4, ay0 + 6, 9, 25, STN[0]); R(ax0 - 3, ay0 + 7, 7, 24, STN[2]); R(ax0 - 3, ay0 + 7, 2, 24, STN[4]); R(ax0 - 3, ay0 + 7, 1, 24, STN[5]);
    R(ax0 + aw0 - 5, ay0 + 11, 9, 20, STN[0]); R(ax0 + aw0 - 4, ay0 + 12, 7, 19, STN[2]); R(ax0 + aw0 - 4, ay0 + 12, 2, 18, STN[4]);
    /* Dislodged weathered stones tumbled beside the crumbled right shoulder */
    R(ax0 + aw0 + 4, ay0 + 24, 5, 4, STN[0]); R(ax0 + aw0 + 5, ay0 + 24, 3, 2, STN[3]); R(ax0 + aw0 + 5, ay0 + 24, 2, 1, STN[5]);
    R(ax0 + aw0 + 1, ay0 + 28, 4, 3, STN[1]); R(ax0 + aw0 + 2, ay0 + 28, 2, 1, STN[4]);
    for (var vr = 0; vr < 13; vr++) {
      var halfSpan = Math.min(18, 3 + Math.round(vr * 1.45));
      var vy = ay0 + 2 + vr;
      R(acx - halfSpan - 4, vy, 5, 2, (vr & 1) ? STN[4] : STN[3]);
      R(acx - halfSpan - 4, vy, 2, 1, STN[5]);
      if (!(vr >= 3 && vr <= 5)) {
        R(acx + halfSpan - 1, vy, 5, 2, (vr & 1) ? STN[3] : STN[2]);
        R(acx + halfSpan - 1, vy, 1, 1, STN[4]);
      }
      /* Pointed lancet luminous storm-lilac rift cavity */
      R(acx - halfSpan + 1, vy, halfSpan * 2 - 2, 2, '#0D1028');
      if (halfSpan > 5) R(acx - halfSpan + 4, vy, (halfSpan - 4) * 2, 2, '#242C68');
      if (halfSpan > 9) R(acx - halfSpan + 8, vy, (halfSpan - 8) * 2, 2, '#6A6AD4');
      if (halfSpan > 12) R(acx - 4, vy, 8, 2, '#B892FF');
    }
    R(acx - 17, ay0 + 15, 34, 16, '#0D1028');
    R(acx - 13, ay0 + 15, 26, 16, '#242C68');
    R(acx - 9, ay0 + 15, 18, 16, '#6A6AD4');
    R(acx - 4, ay0 + 15, 8, 16, '#B892FF');
    R(acx - 2, ay0 + 17, 4, 14, '#F7EBF9');
    /* Chipped pale-slate keystone with warm brass mount pin */
    R(acx - 3, ay0, 6, 4, STN[0]); R(acx - 2, ay0, 4, 3, STN[4]); R(acx - 2, ay0, 3, 1, STN[5]);
    R(acx - 1, ay0 + 1, 2, 1, '#D8A24C');
    /* Glowing lilac storm sigils on flanking arch jambs */
    R(ax0 - 1, ay0 + 12, 2, 5, '#B892FF'); R(ax0 + aw0 - 2, ay0 + 14, 2, 5, '#B892FF');
    R(ax0 - 1, ay0 + 21, 2, 4, '#6A6AD4'); R(ax0 + aw0 - 2, ay0 + 22, 2, 4, '#6A6AD4');

    /* 7. Grounded storm-lamp pools (cool #BFD3FF halo + warm brass/amber core vs lilac rift) */
    pool(R, g, 10 * T + 8, 3 * T + 4, 72, 34, '#8E78E8', 0.075);
    pool(R, g, 10 * T + 8, 3 * T, 34, 18, '#BFD3FF', 0.055);
    pool(R, g, 7 * T + 8, 3 * T + 10, 44, 26, '#BFD3FF', 0.055);
    pool(R, g, 7 * T + 8, 3 * T + 10, 28, 18, '#FFBE64', 0.09);
    pool(R, g, 13 * T + 8, 3 * T + 10, 44, 26, '#BFD3FF', 0.055);
    pool(R, g, 13 * T + 8, 3 * T + 10, 28, 18, '#FFBE64', 0.09);
    pool(R, g, 10 * T + 8, 16 * T + 8, 66, 28, '#6A8AD0', 0.06);

    c.lamps = [
      { x: 10 * T + 8, y: 2 * T + 8, r: 92, col: '#B892FF', glow: 0.20 },
      { x: 7 * T + 8, y: 3 * T + 6, r: 64, col: '#FFBE64', glow: 0.20 },
      { x: 13 * T + 8, y: 3 * T + 6, r: 64, col: '#FFBE64', glow: 0.20 },
      { x: 1 * T + 8, y: 5 * T + 8, r: 58, col: '#BFD3FF', glow: 0.16 },
      { x: 10 * T + 8, y: 10 * T + 8, r: 78, col: '#6E8CA8', glow: 0.13 },
      { x: 10 * T + 8, y: 16 * T + 8, r: 84, col: '#8CA8E8', glow: 0.18 },
      { x: 18 * T + 8, y: 17 * T + 4, r: 36, col: '#FFD078', glow: 0.16 }
    ];
  };

  ANIM.h1 = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    var Wp = room.w * T, Hp = room.h * T;
    var frozen = still();
    /* One lightning beat per 4.7 s (ART-BIBLE §5 <= 1 per 4s) */
    var ph = frozen ? 2000 : (now % 4700);
    var flash = !frozen && ph < 120;
    if (flash) {
      g.globalAlpha = 0.14;
      g.fillStyle = '#C8D8FF';
      g.fillRect(ox, oy, Wp * S, Hp * S);
      g.globalAlpha = 0.28;
      g.fillStyle = '#9AC4FF';
      g.fillRect(ox + (6 * T) * S, oy + (16 * T) * S, (9 * T) * S, (3 * T) * S);
      g.fillRect(ox + (9 * T) * S, oy + (15 * T + 2) * S, (3 * T) * S, (4 * T - 2) * S);
      g.globalAlpha = 0.58;
      g.fillStyle = '#E8F2FF';
      g.fillRect(ox + (10 * T + 5) * S, oy + (15 * T + 2) * S, 6 * S, 48 * S);
      g.fillRect(ox + (10 * T + 3) * S, oy + (16 * T + 6) * S, 10 * S, 2 * S);
      g.fillRect(ox + (10 * T + 2) * S, oy + (17 * T + 4) * S, 12 * S, 2 * S);
      g.globalAlpha = 0.45;
      g.fillRect(ox + (10 * T + 6) * S, oy + (10 * T + 7) * S, 5 * S, 2 * S);
      g.globalAlpha = 1;
    }
    /* Subtle twinkling 2x2 sky stars (<= 1 Hz, static under reduced motion; strictly outside walkable ground!) */
    var twStars: any[] = [
      [18, 8, '#E8E4F4'], [82, 6, '#B892FF'], [258, 10, '#E8E4F4'], [298, 36, '#B892FF'], [324, 24, '#E8E4F4']
    ];
    var twTick = frozen ? -1 : ((now / 1100) | 0);
    for (var tsi = 0; tsi < twStars.length; tsi++) {
      if (twTick >= 0 && (twTick + tsi * 2) % 5 === 0) {
        g.globalAlpha = 0.85;
        g.fillStyle = '#F7EBF9';
        g.fillRect(ox + twStars[tsi][0] * S, oy + twStars[tsi][1] * S, 2 * S, 2 * S);
      }
    }
    /* Slow moon-veil cloud wisp drifting across the upper-right sky pocket */
    if (!frozen) {
      var cwX = 16 * T + 12 + (((now / 900) | 0) % 44);
      g.globalAlpha = 0.16;
      g.fillStyle = '#344668';
      g.fillRect(ox + cwX * S, oy + (1 * T + 12) * S, 18 * S, 2 * S);
      g.fillRect(ox + (cwX + 4) * S, oy + (1 * T + 11) * S, 10 * S, S);
    }
    /* Grounded cool storm-lamp halo pulse (#BFD3FF) + warm flame shimmer under (7,3) & (13,3) */
    var lpStep = frozen ? 0 : (((now / 420) | 0) & 1);
    for (var lpi = 0; lpi < 2; lpi++) {
      var lxP = (lpi === 0 ? 7 : 13) * T + 8, lyP = 3 * T + 10;
      g.globalAlpha = lpStep === lpi ? 0.12 : 0.08;
      g.fillStyle = '#BFD3FF';
      g.fillRect(ox + (lxP - 18) * S, oy + (lyP - 6) * S, 36 * S, 12 * S);
      g.globalAlpha = lpStep === lpi ? 0.18 : 0.12;
      g.fillStyle = '#FFD078';
      g.fillRect(ox + (lxP - 9) * S, oy + (lyP - 3) * S, 18 * S, 7 * S);
    }
    /* Shared H1_PUD puddles reflect the flash and steady storm sky glints */
    for (var p = 0; p < H1_PUD.length; p++) {
      var pd = H1_PUD[p];
      var fx = pd[0] * T + 8, fy = pd[1] * T + 8;
      var fw = Math.max(2, pd[2] - 2);
      g.globalAlpha = flash ? 0.65 : 0.24;
      g.fillStyle = flash ? '#C8D8FF' : (p === 1 || p === 4 ? '#A688DC' : '#7CAEC4');
      g.fillRect(ox + (fx - fw) * S, oy + (fy - 1) * S, fw * 2 * S, 2 * S);
    }
    /* Live asymmetric ragged lilac-blue corona tendrils licking the gothic lancet jambs (<= 2.5 Hz) */
    var arcTick = frozen ? 0 : ((now / 420) | 0);
    var arcSide = (arcTick & 1) ? 1 : -1;
    var arcY = 10 + ((arcTick * 5) % 16);
    g.globalAlpha = flash ? 0.9 : 0.65;
    g.fillStyle = flash ? '#FFFFFF' : '#B892FF';
    g.fillRect(ox + (10 * T + 8 + arcSide * 11) * S, oy + arcY * S, 4 * S, S);
    g.fillRect(ox + (10 * T + 8 + arcSide * 8) * S, oy + (arcY + 1) * S, 3 * S, S);
    g.fillStyle = '#6A6AD4';
    g.fillRect(ox + (10 * T + 8 - arcSide * 12) * S, oy + (26 - (arcY >> 1)) * S, 4 * S, S);
    g.globalAlpha = 1;
    /* Live rippling Rift reflection rotating RIFT_REF by rt + outer sea whitecaps + SE lighthouse */
    var rt = frozen ? 0 : ((now / 380) | 0);
    for (var rb = 0; rb < RIFT_REF.length; rb++) {
      var rf = RIFT_REF[(rb + rt) % RIFT_REF.length];
      if (!rf[1]) continue;
      g.globalAlpha = flash ? 0.62 : (rb & 1) ? 0.36 : 0.22;
      g.fillStyle = rb < 3 ? '#B892FF' : '#7AA8E8';
      g.fillRect(ox + (10 * T + 8 - (rf[1] >> 1) + rf[0]) * S, oy + (15 * T + 5 + rb * 5) * S, rf[1] * S, S);
    }
    /* Two subtle shifting side glints in the Black Mirror Tidal Pool */
    g.globalAlpha = 0.36; g.fillStyle = '#9EC8FA';
    g.fillRect(ox + (10 * T - 10 + (rt & 1)) * S, oy + (16 * T + 2) * S, 4 * S, S);
    g.globalAlpha = 0.42; g.fillStyle = '#B892FF';
    g.fillRect(ox + (10 * T + 22 - (rt & 1)) * S, oy + (17 * T + 3) * S, 4 * S, S);
    /* Outer sea 2px whitecaps stepping at now / 830 + distant SE lighthouse blink */
    var wcTick = frozen ? 0 : ((now / 830) | 0);
    g.globalAlpha = 0.48; g.fillStyle = '#8EC2D4';
    for (var wi = 0; wi < H1_WHITECAPS.length; wi++) {
      var wcx = H1_WHITECAPS[wi][0] * T + 3 + (((wcTick + wi * 3) % 5) * 2);
      var wcy = H1_WHITECAPS[wi][1] * T + 6 + ((wi & 1) * 3);
      g.fillRect(ox + wcx * S, oy + wcy * S, 2 * S, S);
    }
    if (!frozen && (now % 5600) < 160) {
      g.globalAlpha = 0.92; g.fillStyle = '#FFFCE0';
      g.fillRect(ox + (18 * T + 6) * S, oy + (17 * T + 1) * S, 4 * S, 3 * S);
      g.globalAlpha = 0.28; g.fillStyle = '#FFD078';
      g.fillRect(ox + (18 * T + 1) * S, oy + (17 * T) * S, 14 * S, 5 * S);
      g.fillRect(ox + (18 * T + 5) * S, oy + (18 * T + 4) * S, 7 * S, 2 * S);
    }
    /* Crisp pixel rain-splash flicks on exposed stone ledges (honors prefers-reduced-motion) */
    if (!frozen) {
      var ledgePts: any[] = [
        [6, 4, 4, 10], [9, 4, 12, 10], [12, 4, 6, 10], [14, 4, 10, 10],
        [2, 5, 6, 12], [4, 5, 11, 10], [16, 4, 8, 9],
        [7, 7, 5, 12], [13, 7, 10, 12], [9, 14, 4, 10], [11, 14, 12, 10],
        [8, 16, 6, 9], [12, 17, 10, 8]
      ];
      var spTick = (now / 150) | 0;
      for (var lsi = 0; lsi < ledgePts.length; lsi++) {
        var phL = (spTick + lsi * 3) % 9;
        if (phL > 1) continue;
        var lsx = ledgePts[lsi][0] * T + ledgePts[lsi][2];
        var lsy = ledgePts[lsi][1] * T + ledgePts[lsi][3];
        g.globalAlpha = phL === 0 ? 0.62 : 0.34;
        g.fillStyle = phL === 0 ? '#BFD3FF' : '#537E82';
        if (phL === 0) {
          g.fillRect(ox + lsx * S, oy + (lsy - 2) * S, S, 2 * S);
          g.fillRect(ox + (lsx - 2) * S, oy + lsy * S, 5 * S, S);
        } else {
          g.fillRect(ox + (lsx - 3) * S, oy + (lsy - 1) * S, 2 * S, S);
          g.fillRect(ox + (lsx + 2) * S, oy + (lsy - 1) * S, 2 * S, S);
        }
      }
      /* Held-step coastal mist wisps */
      var mStep = (now / 380) | 0;
      for (var mb = 0; mb < 4; mb++) {
        var my = (5 + mb * 4) * T + 6 + MIST_DY[(mStep + mb) % 3];
        var mx = ((mStep * MIST_SPEED[mb] + mb * 83) % (Wp + 76)) - 76;
        g.fillStyle = '#B8D0EC';
        g.globalAlpha = 0.045;
        g.fillRect(ox + mx * S, oy + (my + 2) * S, 10 * S, S);
        g.fillRect(ox + (mx + 56) * S, oy + (my + 1) * S, 12 * S, S);
        g.globalAlpha = 0.07;
        g.fillRect(ox + (mx + 8) * S, oy + (my + 1) * S, 24 * S, 2 * S);
        g.fillRect(ox + (mx + 34) * S, oy + (my + 2) * S, 24 * S, 2 * S);
        g.globalAlpha = 0.085;
        g.fillRect(ox + (mx + 14) * S, oy + my * S, 14 * S, 2 * S);
        g.fillRect(ox + (mx + 38) * S, oy + (my + 1) * S, 12 * S, S);
      }
      /* Falling storm rain streaks + 1-beat pixel splash rings */
      for (var i = 0; i < 30; i++) {
        var k = ((now * 0.0014 + hash(i, 1, 91)) % 1);
        var sx = 18 + ((hash(i, 2, 92) * (Wp - 36)) | 0);
        var sy = 20 + ((hash(i, 3, 93) * (Hp - 42)) | 0);
        if (k < 0.92) {
          var dropY = sy - Math.round((0.92 - k) * 34);
          var dropX = sx - Math.round((0.92 - k) * 11);
          g.globalAlpha = 0.24;
          g.fillStyle = '#8EB4D4';
          g.fillRect(ox + dropX * S, oy + dropY * S, S, 3 * S);
        } else {
          var sw = k < 0.96 ? 1 : 2;
          g.globalAlpha = 0.42;
          g.fillStyle = '#BFD3FF';
          g.fillRect(ox + (sx - sw) * S, oy + sy * S, (sw * 2 + 1) * S, S);
        }
      }
    }
    g.globalAlpha = 1;
  };

  /* ── h2_machine: oversized tiled liminal vending hall ────────────── */
  PAINT.h2 = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y;
    var STN = ['#0A0A0F', '#171727', '#222642', '#2F405A', '#405F6F', '#537E82'];
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') {
        /* Southern bulkhead wall (y=18): riveted storm-steel cladding instead of flat black bar */
        if (y === Ht - 1) {
          R(X, Y, T, T, STN[1]);
          R(X, Y, T, 1, STN[4]); R(X, Y + 1, T, 1, STN[2]);
          R(X, Y + 7, T, 1, STN[0]); R(X, Y + 8, T, 1, STN[3]);
          R(X + 1, Y + 3, 2, 2, STN[3]); R(X + 13, Y + 3, 2, 2, STN[3]);
          R(X + 1, Y + 12, 2, 2, hash(x, y, 61) > 0.65 ? '#7A5434' : STN[2]);
          R(X + 13, Y + 12, 2, 2, STN[2]);
          R(X, Y + 15, T, 1, STN[0]);
          if (x === 14 || x === 16) {
            R(X + 2, Y + 1, 12, 2, '#9CB2D4');
          }
          continue;
        }
        R(X, Y, T, T, STN[0]); continue;
      }
      if (ch === 't') {
        /* 8x8 ceramic tiles — deeper storm-slate west wing vs aged olive-slate east wing (keeps dark in band!) */
        var oldE = x > 16 || (x === 16 && hash(x, y, 45) > 0.25) || (x === 15 && hash(x, y, 45) > 0.65);
        R(X, Y, T, T, oldE ? '#242C26' : STN[1]);
        for (var ty = 0; ty < T; ty += 8) for (var tx = 0; tx < T; tx += 8) {
          var th = hash(x * 2 + (tx >> 3), y * 2 + (ty >> 3), 17);
          var damp = hash(x >> 1, y >> 1, 29) < 0.28;
          var tFill = oldE
            ? (damp ? '#1E2521' : th < 0.25 ? '#252E28' : th > 0.78 ? '#333F36' : '#2C3730')
            : (damp ? '#131625' : th < 0.2 ? '#15192B' : th > 0.85 ? '#242D46' : '#1D243A');
          var tTop = oldE ? (damp ? '#2D3830' : '#404E42') : (damp ? '#243048' : STN[3]);
          R(X + tx, Y + ty, 7, 7, tFill);
          R(X + tx, Y + ty, 7, 1, tTop);
          R(X + tx + 7, Y + ty, 1, 8, oldE ? '#101412' : STN[0]);
          R(X + tx, Y + ty + 7, 8, 1, oldE ? '#101412' : STN[0]);
        }
      } else if (ch === ',') {
        /* Deeper storm-slate concrete approach with crisp expansion joints & peeling yellow safety stripes */
        R(X, Y, T, T, '#1E2332');
        var chh = hash(x, y, 11);
        if (chh < 0.42) R(X + ((chh * 20) | 0) % 8, Y + ((chh * 30) | 0) % 10, 5, 1, '#141825');
        if (chh > 0.68) R(X + ((chh * 41) | 0) % 10, Y + ((chh * 17) | 0) % 12, 3, 1, STN[3]);
        /* Transverse concrete expansion joints every 2-3 tiles + chipped hairline cracks */
        if (y === 9 || y === 12 || y === 15) {
          R(X, Y, T, 1, STN[0]); R(X, Y + 1, T, 1, STN[3]);
          if (hash(x, y, 13) > 0.45) { R(X + 5, Y + 1, 1, 4, STN[0]); R(X + 6, Y + 4, 2, 1, '#151926'); }
        }
        /* Faded peeling yellow industrial safety border line inset 2px from T-strip edges */
        var wT = at(room, x - 1, y) === 't', eT = at(room, x + 1, y) === 't';
        var nT = at(room, x, y - 1) === 't', sT = at(room, x, y + 1) === 't';
        if (wT) {
          R(X, Y, 1, T, STN[0]);
          if (hash(x, y, 19) > 0.22) R(X + 2, Y + 1, 2, 13, '#8A7230');
          if (hash(x, y, 20) > 0.55) R(X + 2, Y + 3, 1, 5, '#58481E');
        }
        if (eT) {
          R(X + 15, Y, 1, T, STN[0]);
          if (hash(x, y, 21) > 0.22) R(X + 12, Y + 1, 2, 13, '#8A7230');
          if (hash(x, y, 22) > 0.55) R(X + 13, Y + 6, 1, 6, '#58481E');
        }
        if (nT && hash(x, y, 23) > 0.2) R(X + 1, Y + 2, 14, 2, '#8A7230');
        if (sT && hash(x, y, 24) > 0.2) R(X + 1, Y + 12, 14, 2, '#8A7230');
        /* Bolted steel threshold grate framing the southern bulkhead hatch (y=17) */
        if (y === 17 && x >= 14 && x <= 16) {
          R(X, Y + 6, T, 10, '#101420'); R(X + 1, Y + 7, T - 2, 8, STN[2]);
          for (var gx2 = 2; gx2 <= 13; gx2 += 3) R(X + gx2, Y + 8, 2, 6, STN[0]);
          R(X + 1, Y + 6, 2, 1, STN[5]); R(X + 13, Y + 6, 2, 1, STN[5]);
          R(X + 2, Y + 4, 4, 2, '#9A7E34'); R(X + 10, Y + 4, 4, 2, '#9A7E34');
        }
      }
      if (at(room, x, y - 1) === '#') R(X, Y, T, 3, STN[0]);
    }

    /* Cracked & missing ceramic tile clusters exposing dark raw concrete subfloor */
    var brokenT: any[] = [[4, 5], [6, 14], [25, 6], [27, 12], [9, 15], [22, 14]];
    for (var bti = 0; bti < brokenT.length; bti++) {
      var btx = brokenT[bti][0] * T, bty = brokenT[bti][1] * T;
      R(btx + 1, bty + 1, 14, 7, STN[0]); R(btx + 2, bty + 2, 11, 5, '#191E28');
      R(btx + 8, bty + 8, 7, 7, STN[0]); R(btx + 9, bty + 9, 5, 5, '#161B24');
      R(btx + 4, bty + 9, 3, 2, STN[3]); R(btx + 12, bty + 3, 2, 2, STN[4]);
    }

    /* Two asymmetrical recessed rusty brass floor drains with damp wall-vent seepage trails */
    var drains: any[] = [[9, 5], [24, 9]];
    for (var dri = 0; dri < drains.length; dri++) {
      var drx = drains[dri][0] * T + 3, dry = drains[dri][1] * T + 3;
      R(drx + 3, 3 * T + 1, 4, dry - (3 * T), '#121922');
      R(drx + 4, 3 * T + 1, 2, dry - (3 * T), '#0D131B');
      R(drx - 1, dry - 1, 12, 12, '#5A3A1E'); R(drx, dry, 10, 10, '#8A6030');
      R(drx + 1, dry + 1, 8, 8, '#0B0F14');
      for (var dsy = 2; dsy <= 7; dsy += 2) R(drx + 2, dry + dsy, 6, 1, STN[3]);
    }

    /* Bolted steel floor power-conduit channels from hpanels (7,6 & 23,6) to vending machines (12/15/18,8) */
    R(7 * T + 8, 6 * T + 11, 5 * T + 4, 3, '#111624'); R(7 * T + 8, 6 * T + 11, 5 * T + 4, 1, STN[4]);
    R(12 * T + 9, 6 * T + 11, 3, 2 * T - 6, '#111624'); R(12 * T + 9, 6 * T + 11, 1, 2 * T - 6, STN[4]);
    R(12 * T + 12, 7 * T + 5, 3 * T - 2, 3, '#111624'); R(12 * T + 12, 7 * T + 5, 3 * T - 2, 1, STN[4]);
    R(18 * T + 8, 6 * T + 12, 5 * T + 2, 3, '#111624'); R(18 * T + 8, 6 * T + 12, 5 * T + 2, 1, STN[4]);
    R(18 * T + 7, 6 * T + 12, 3, 2 * T - 7, '#111624'); R(18 * T + 7, 6 * T + 12, 1, 2 * T - 7, STN[4]);
    for (var bcx = 8 * T; bcx <= 22 * T; bcx += 16) {
      if (bcx <= 12 * T) R(bcx, 6 * T + 10, 2, 5, '#8C6834');
      if (bcx >= 19 * T) R(bcx, 6 * T + 11, 2, 5, '#8C6834');
    }

    /* Dark ribbed rubber anti-fatigue mat under the 3 machines + stenciled bay numerals 01, 02, 03 + boot scuffs */
    var matX = 11 * T + 4, matY = 8 * T + 4, matW = 8 * T + 8, matH = 20;
    R(matX, matY, matW, matH, STN[0]); R(matX + 1, matY + 1, matW - 2, matH - 2, '#161A26');
    for (var my2 = matY + 3; my2 < matY + matH - 2; my2 += 3) R(matX + 2, my2, matW - 4, 1, STN[0]);
    glyphWord(R, '01', 12 * T + 8, 10 * T + 2, '#9AA8BC', 1);
    glyphWord(R, '02', 15 * T + 8, 10 * T + 2, '#9AA8BC', 1);
    glyphWord(R, '03', 18 * T + 8, 10 * T + 2, '#9AA8BC', 1);
    for (var bsi = 0; bsi < 8; bsi++) {
      var bsx = 15 * T + 5 + ((bsi & 1) ? 5 : -2);
      var bsy = 16 * T - bsi * 12;
      R(bsx, bsy, 3, 4, '#141824'); R(bsx + 1, bsy + 1, 2, 2, STN[0]);
    }
    blob(R, 12 * T + 8, 9 * T + 13, 6, 3, '#171B26');
    blob(R, 15 * T + 8, 9 * T + 14, 7, 3, '#151924');
    blob(R, 18 * T + 8, 9 * T + 13, 6, 3, '#171B26');

    /* 2-row tiled industrial wall with pilasters (x=9, 21), vents, sodium strips & stenciled "04" */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (f1 || f2) {
        R(X, Y, T, T, STN[1]);
        for (var wy = 0; wy < T; wy += 4) {
          R(X, Y + wy, T, 3, STN[2]);
          R(X, Y + wy + 3, T, 1, STN[0]);
          R(X + ((wy & 4) ? 8 : 0), Y + wy, 1, 3, STN[0]);
        }
        /* Two asymmetric pilasters: x=9 mounts red extinguisher cabinet; x=21 loses tiles exposing raw brick */
        if (x === 9) {
          R(X + 1, Y, 14, T, STN[0]); R(X + 2, Y, 12, T, STN[3]);
          R(X + 2, Y, 3, T, STN[4]); R(X + 2, Y, 1, T, STN[5]); R(X + 12, Y, 2, T, STN[1]);
          if (f2) {
            R(X, Y, T, 3, STN[5]); R(X + 1, Y + 3, 14, 2, STN[1]);
            R(X + 4, Y + 6, 8, 10, '#6E141C'); R(X + 5, Y + 7, 6, 9, '#B82834');
            R(X + 6, Y + 8, 4, 7, '#2A363C'); R(X + 7, Y + 10, 2, 5, '#E03A44'); R(X + 7, Y + 9, 2, 1, '#D8C068');
          } else {
            R(X + 4, Y, 8, 5, '#6E141C'); R(X + 5, Y, 6, 4, '#B82834');
            R(X, Y + 12, T, 3, STN[1]); R(X, Y + 15, T, 1, STN[0]);
          }
          continue;
        }
        if (x === 21) {
          R(X + 1, Y, 14, T, '#141816'); R(X + 2, Y, 12, T, '#364236');
          R(X + 2, Y, 3, T, '#4C5A4A'); R(X + 12, Y, 2, T, '#263026');
          if (f2) {
            R(X, Y, T, 3, STN[5]); R(X + 1, Y + 3, 14, 2, '#263026');
            R(X + 4, Y + 6, 8, 9, '#2A1814');
            R(X + 4, Y + 6, 4, 2, '#7C3E2E'); R(X + 9, Y + 6, 3, 2, '#643022');
            R(X + 5, Y + 9, 5, 2, '#8C4834'); R(X + 4, Y + 12, 7, 2, '#6A3628');
          } else {
            R(X + 3, Y + 2, 9, 8, '#2A1814');
            R(X + 3, Y + 2, 5, 2, '#824232'); R(X + 9, Y + 2, 3, 2, '#643022');
            R(X + 4, Y + 5, 4, 2, '#743A2C'); R(X + 9, Y + 5, 3, 2, '#884634');
            R(X + 3, Y + 8, 6, 2, '#623022');
            R(X, Y + 12, T, 3, '#263026'); R(X, Y + 15, T, 1, STN[0]);
          }
          continue;
        }
        if (f2) {
          R(X, Y, T, 1, STN[5]); R(X, Y + 1, T, 1, STN[4]);
          if (x === 12 || x === 15 || x === 18) {
            R(X + 2, Y + 4, 12, 3, '#141620'); R(X + 3, Y + 5, 10, 1, '#D8A854');
            R(X + 7, Y + 7, 2, 9, '#121622'); R(X + 7, Y + 7, 1, 9, '#3B4F66');
          } else if (x % 6 === 3) {
            R(X + 3, Y + 5, 10, 8, STN[0]);
            for (var vy = 6; vy <= 11; vy += 2) R(X + 4, Y + vy, 8, 1, STN[4]);
            R(X + 5, Y + 13, 2, 3, '#182424'); R(X + 10, Y + 13, 1, 3, '#2E2018');
          } else if (x === 7 || x === 23) {
            R(X + 6, Y + 7, 4, 3, '#1D1834'); R(X + 7, Y + 8, 2, 1, '#B892FF');
          }
        } else {
          R(X, Y + 11, T, 3, '#121624'); R(X, Y + 14, T, 2, STN[0]);
          if (x === 12 || x === 15 || x === 18) {
            R(X + 7, Y, 2, 14, '#121622'); R(X + 7, Y, 1, 14, '#3B4F66');
          } else if (x % 6 === 3) {
            R(X + 5, Y, 2, 11, '#142222'); R(X + 10, Y, 1, 9, '#2E1E18');
          } else if (hash(x, y, 41) > 0.62) {
            R(X + 4 + ((hash(x, y, 42) * 8) | 0), Y + 1, 2, 11, '#162624');
            R(X + 6 + ((hash(x, y, 42) * 6) | 0), Y + 6, 1, 7, '#111C1C');
          }
        }
      }
    }
    /* Faded stenciled "04", north-wall ceiling-leak blots (x=8 & x=16), stopped 3:33 wall clock (x=4), & peeling safety stripe */
    glyphWord(R, '04', 5 * T + 4, 1 * T + 12, STN[5], 1);
    blob(R, 8 * T + 7, 1 * T + 6, 6, 4, '#101622'); R(8 * T + 6, 1 * T + 9, 3, 18, '#141D28'); R(8 * T + 7, 1 * T + 10, 1, 17, '#0C121A');
    blob(R, 16 * T + 8, 1 * T + 6, 6, 4, '#141A20'); R(16 * T + 7, 1 * T + 9, 3, 18, '#1A2226'); R(16 * T + 8, 1 * T + 10, 1, 17, '#101418');
    /* Wall clock stopped at 3:33 on north wall at x=4 */
    blob(R, 4 * T + 8, 1 * T + 9, 5, 5, STN[0]); blob(R, 4 * T + 8, 1 * T + 9, 4, 4, '#D8D4C2');
    R(4 * T + 8, 1 * T + 9, 3, 1, '#14161A');
    R(4 * T + 7, 1 * T + 9, 1, 3, '#14161A'); R(4 * T + 6, 1 * T + 11, 1, 1, '#14161A');
    R(4 * T + 8, 1 * T + 9, 1, 1, '#B83038');
    for (var hsi = 0; hsi < 5; hsi++) {
      if (hsi === 2) continue;
      R(25 * T + hsi * 7, 2 * T + 7, 4, 4, '#8A7230');
      R(25 * T + hsi * 7 + 4, 2 * T + 7, 3, 4, '#141822');
    }

    /* Non-solid flank & approach storytelling */
    blob(R, 16 * T + 8, 12 * T + 8, 7, 3, '#101622');
    R(16 * T + 5, 12 * T + 3, 7, 7, STN[0]); R(16 * T + 6, 12 * T + 4, 5, 5, STN[3]);
    R(16 * T + 6, 12 * T + 4, 2, 5, STN[5]); R(16 * T + 6, 12 * T + 3, 5, 2, '#4A8296');
    /* Fallen speckled acoustic ceiling tile decal at (22,10) */
    R(22 * T + 2, 10 * T + 3, 12, 10, '#101418'); R(22 * T + 1, 10 * T + 2, 12, 9, '#5A6458');
    R(22 * T + 2, 10 * T + 3, 10, 7, '#6C7668'); R(22 * T + 7, 10 * T + 2, 1, 9, '#2F362E');
    R(22 * T + 4, 10 * T + 5, 1, 1, '#3C443A'); R(22 * T + 9, 10 * T + 7, 1, 1, '#3C443A'); R(22 * T + 13, 10 * T + 9, 2, 2, '#5A6458');
    /* 5 foot-sticker decals queueing up the approach + WAIT stencilled in prize GL */
    glyphWord(R, 'WAIT', 15 * T + 8, 11 * T + 3, '#C4AE52', 1);
    for (var qf = 0; qf < 5; qf++) {
      var qfy = 12 * T + 4 + qf * 13, qfx = 14 * T + 11 + ((qf & 1) ? 4 : -1);
      R(qfx, qfy, 3, 4, '#A4903A'); R(qfx, qfy + 5, 2, 2, '#7E6E2C');
      R(qfx + 5, qfy + 1, 3, 4, '#A4903A'); R(qfx + 6, qfy + 6, 2, 2, '#7E6E2C');
    }
    /* Mop in a yellow janitorial bucket at (26,9) */
    blob(R, 26 * T + 8, 9 * T + 12, 6, 2, '#12181A');
    R(26 * T + 4, 9 * T + 5, 8, 7, '#6A541C'); R(26 * T + 5, 9 * T + 5, 6, 6, '#C4A036'); R(26 * T + 5, 9 * T + 5, 2, 6, '#E2C258');
    R(26 * T + 5, 9 * T + 4, 6, 2, '#2B4052');
    for (var mp = 0; mp < 11; mp++) R(26 * T + 8 + (mp >> 1), 9 * T + 5 - mp, 1, 2, '#8C6842');
    R(26 * T + 6, 9 * T + 4, 4, 2, '#A8A496');
    /* Faded floor arrow pointing straight at the blank east wall at (27..28, 14) */
    R(27 * T + 3, 14 * T + 7, 16, 2, '#5D6A56');
    R(28 * T + 1, 14 * T + 5, 3, 6, '#5D6A56'); R(28 * T + 4, 14 * T + 6, 2, 4, '#707E68'); R(28 * T + 6, 14 * T + 7, 2, 2, '#707E68');

    /* Damp floor puddles + asymmetric ceiling-tube reflections (left tube DEAD, right tube active) */
    var h2puds = [[8, 9, 10, 4], [22, 9, 10, 4], [11, 11, 8, 3], [19, 11, 8, 3]];
    for (var hp = 0; hp < h2puds.length; hp++) {
      var hpx = h2puds[hp][0] * T + 8, hpy = h2puds[hp][1] * T + 8;
      blob(R, hpx, hpy, h2puds[hp][2], h2puds[hp][3], '#0E1526');
      R(hpx - 4, hpy - 1, 7, 1, STN[5]);
    }
    g.globalAlpha = 0.08; R(3 * T + 4, 12 * T + 6, 36, 4, '#0C1214');
    g.globalAlpha = 0.14; R(25 * T + 2, 10 * T + 6, 40, 5, '#6CA6B8');
    g.globalAlpha = 0.09; R(25 * T + 6, 10 * T + 7, 32, 3, '#BFD3FF');
    for (var gi2 = 0; gi2 < 3; gi2++) {
      g.globalAlpha = 0.065;
      for (var mi = 0; mi < 3; mi++) {
        var mx = (12 + mi * 3) * T + 8, my = 8 * T + 12;
        blob(R, mx, my, 36 - gi2 * 9, 26 - gi2 * 6, '#E0A04A');
      }
    }
    /* Stepped wet-tile reflections of the three overhead sodium tubes */
    for (var ri = 0; ri < 3; ri++) {
      var rx2 = (12 + ri * 3) * T + 2;
      g.globalAlpha = 0.16; R(rx2, 9 * T + 2, 12, 3, '#E0A04A');
      g.globalAlpha = 0.10; R(rx2 + 1, 9 * T + 7, 10, 4, '#C88A38');
      g.globalAlpha = 0.06; R(rx2 + 2, 9 * T + 13, 8, 4, '#A8742E');
    }
    /* Cool storm-draft light spill framing the southern bulkhead hatch */
    pool(R, g, 15 * T + 8, 17 * T + 8, 42, 18, '#BFD3FF', 0.075);
    g.globalAlpha = 1;
    c.lamps = [
      { x: 12 * T + 8, y: 8 * T + 4, r: 58, col: '#E0A04A', glow: 0.22 },
      { x: 15 * T + 8, y: 8 * T + 4, r: 58, col: '#E0A04A', glow: 0.22 },
      { x: 18 * T + 8, y: 8 * T + 4, r: 58, col: '#E0A04A', glow: 0.22 },
      { x: 7 * T + 8,  y: 6 * T + 4, r: 34, col: '#8E6BD6', glow: 0.14 },
      { x: 23 * T + 8, y: 6 * T + 4, r: 34, col: '#5BDBE8', glow: 0.12 },
      { x: 15 * T + 8, y: 17 * T + 4, r: 52, col: '#BFD3FF', glow: 0.18 }
    ];
  };

  ANIM.h2 = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    if (still()) return;
    /* Subtle lilac & cyan telemetry floor reflections under the two service panels */
    var pTick = (now / 500) | 0;
    g.fillStyle = '#B892FF';
    g.globalAlpha = (pTick & 1) ? 0.18 : 0.05;
    g.fillRect(ox + (7 * T + 4) * S, oy + (6 * T + 14) * S, 8 * S, 3 * S);
    g.fillStyle = '#58E4D8';
    g.globalAlpha = ((pTick + 1) & 1) ? 0.16 : 0.05;
    g.fillRect(ox + (23 * T + 4) * S, oy + (6 * T + 14) * S, 8 * S, 3 * S);
    /* Diegetic slow ceiling-pipe water drip #1 into left puddle (8,9) + drip #2 into bucket (16,12) with splash flicks */
    var dPh = now % 1800;
    var dropX = 8 * T + 7, pudY = 9 * T + 8;
    if (dPh < 460) {
      var dyD = 3 * T + Math.round((dPh / 460) * (pudY - 3 * T));
      g.globalAlpha = 0.72; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + dropX * S, oy + dyD * S, S, 3 * S);
    } else if (dPh < 680) {
      var wide = dPh > 560;
      g.globalAlpha = wide ? 0.42 : 0.76; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + (dropX - (wide ? 3 : 1)) * S, oy + pudY * S, (wide ? 7 : 3) * S, S);
      if (!wide) { g.fillRect(ox + dropX * S, oy + (pudY - 2) * S, S, S); }
    }
    var dPh2 = (now + 740) % 2150;
    var dropX2 = 16 * T + 8, buckY = 12 * T + 4;
    if (dPh2 < 500) {
      var dyD2 = 3 * T + Math.round((dPh2 / 500) * (buckY - 3 * T));
      g.globalAlpha = 0.72; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + dropX2 * S, oy + dyD2 * S, S, 3 * S);
    } else if (dPh2 < 720) {
      var wide2 = dPh2 > 600;
      g.globalAlpha = wide2 ? 0.42 : 0.76; g.fillStyle = '#C4F0F4';
      g.fillRect(ox + (dropX2 - (wide2 ? 3 : 1)) * S, oy + buckY * S, (wide2 ? 7 : 3) * S, S);
      if (!wide2) { g.fillRect(ox + dropX2 * S, oy + (buckY - 2) * S, S, S); }
    }
    /* Subtle storm-draft mist wisps drifting in over the southern bulkhead hatch grate */
    var drStep = (now / 460) | 0;
    for (var dw = 0; dw < 2; dw++) {
      var dmx = 14 * T + 4 + (((drStep + dw * 16) % 34));
      var dmy = 17 * T + 4 - (dw * 4);
      g.globalAlpha = 0.08; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + dmx * S, oy + dmy * S, 10 * S, S);
      g.fillRect(ox + (dmx + 2) * S, oy + (dmy - 1) * S, 6 * S, S);
    }
    /* Right ceiling-tube reflection drops out for 1 frame in every 2.9 s */
    if ((now % 2900) < 120) {
      g.globalAlpha = 0.75; g.fillStyle = '#242C26';
      g.fillRect(ox + (25 * T + 2) * S, oy + (10 * T + 6) * S, 40 * S, 5 * S);
    }
    if (punches() >= 6) { g.globalAlpha = 1; return; }
    /* Wet-tile reflections + staggered interior glass hum pulses over the 3 vending panes */
    var blink = ((now / 400) | 0) & 1;
    var hTick = (now / 540) | 0;
    for (var i = 0; i < 3; i++) {
      var mx = (12 + i * 3) * T + 2, my = 9 * T + 2;
      var dimM = (((now / 400) | 0) + i) % 5 === 0;
      g.fillStyle = '#E8AA50';
      g.globalAlpha = dimM ? 0.05 : (blink ? 0.2 : 0.12);
      g.fillRect(ox + mx * S, oy + my * S, 12 * S, 3 * S);
      g.globalAlpha = dimM ? 0.03 : (blink ? 0.12 : 0.07);
      g.fillRect(ox + (mx + 2) * S, oy + (my + 6) * S, 8 * S, 4 * S);
      g.globalAlpha = 0.08;
      g.fillRect(ox + (mx + 3) * S, oy + (my + 12) * S, 6 * S, 2 * S);
      var hum = ((hTick + i * 2) % 4) === 0;
      if (hum) {
        g.globalAlpha = 0.14;
        g.fillStyle = i === 0 ? '#FFE290' : i === 1 ? '#C8DCE8' : '#E8CCFF';
        g.fillRect(ox + (mx - 4) * S, oy + (8 * T - 26) * S, 13 * S, 18 * S);
      }
    }
    /* Erratic 6-step deterministic jitter moths darting toward the sodium lamps & pausing */
    var mStep = (now / 360) | 0;
    for (var d2 = 0; d2 < 6; d2++) {
      var baseX = (12 + (d2 % 3) * 3) * T + 8;
      var baseY = 6 * T + 4 + ((d2 / 3) | 0) * 14;
      var idxJ = ((hash(d2, mStep >> 1, 311) * 6) | 0);
      var jOff = H2_MOTH_JIT[(idxJ + (mStep & 1) * (d2 & 1)) % 6];
      g.globalAlpha = (d2 < 3) ? 0.76 : 0.42;
      g.fillStyle = (d2 < 3) ? '#FFF0B8' : '#E8C47A';
      g.fillRect(ox + (baseX + jOff[0]) * S, oy + (baseY + jOff[1]) * S, (d2 < 3 ? 2 : 1) * S, S);
    }
    g.globalAlpha = 1;
  };

  /* ── h3_trip: bioluminescent mushroom grotto around the soup pot ── */
  /* 5 hand-kinked mycelium veins [col, [[x,y], ...]] with 6-9 organic knots (item #49 — no sine-lerp X!) */
  var H3_VEIN_PTS: any[] = [
    ['#4E8CA6', [[152, 90], [136, 88], [122, 82], [118, 72], [104, 70], [96, 64], [88, 60]]],
    ['#D868C8', [[152, 90], [162, 78], [174, 69], [188, 66], [198, 58], [208, 58], [216, 60]]],
    ['#7A3DA8', [[152, 90], [146, 104], [136, 118], [120, 124], [110, 136], [98, 136], [88, 140]]],
    ['#4E8CA6', [[152, 90], [164, 100], [178, 108], [184, 122], [198, 128], [208, 136], [216, 140]]],
    ['#66E8E0', [[152, 90], [174, 94], [194, 86], [214, 91], [236, 84], [258, 90], [276, 84], [296, 89], [316, 88]]]
  ];
  /* 3-5px kinked rootlet forks branching off vein knots [x, y, dx1, dy1, dx2, dy2] */
  var H3_FORKS = [
    [122, 82, -2, -2, -3, 0], [104, 70, -1, 3, -3, 2],
    [174, 69, 2, -3, 4, -2], [198, 58, 1, 3, 3, 4],
    [136, 118, -3, 1, -4, 3], [110, 136, 2, 2, 4, 1],
    [178, 108, 3, -2, 5, -1], [198, 128, -2, 3, -3, 4],
    [214, 91, 1, -3, 3, -4], [258, 90, 2, 3, 4, 2]
  ];
  var H3_SWAY = [0, 1, 2, 2, 1, 0, -1, -2, -2, -1];
  var H3_ECSTATIC_COLS = ['#FFE478', '#FF6BD6', '#66F0E8'];
  var POT_STEAM_DX = [0, 1, 2, 1, 0, -1, -2, -1];

  PAINT.h3 = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y, i;
    /* 1. Velvety dark-violet grotto earth (m) & feathered spore-soil (g) with zero 32x32 blocks */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') { R(X, Y, T, T, '#0A0612'); continue; }
      if (ch === 'm') {
        R(X, Y, T, T, '#11091C');
        /* Organic mossy earth stipple (no tile-aligned square blocks) */
        for (i = 0; i < 6; i++) {
          var sx = (hash(x, y, 10 + i) * 13) | 0, sy = (hash(x, y, 20 + i) * 13) | 0;
          R(X + sx, Y + sy, (i & 1) ? 3 : 2, (i & 2) ? 2 : 1, i === 0 ? '#1F1230' : i === 1 ? '#291840' : '#0B0514');
        }
        if (hash(x, y, 29) > 0.72) R(X + ((hash(x, y, 30) * 11) | 0), Y + ((hash(x, y, 31) * 11) | 0), 1, 1, '#583A84');
      } else if (ch === 'g') {
        R(X, Y, T, T, '#231138');
        for (i = 0; i < 5; i++) {
          var gx = (hash(x, y, 32 + i) * 12) | 0, gy = (hash(x, y, 42 + i) * 12) | 0;
          R(X + gx, Y + gy, i < 2 ? 4 : 2, i < 2 ? 3 : 1, i === 0 ? '#32194E' : i === 1 ? '#1B0D2C' : i === 2 ? '#66E8E0' : '#F06AD0');
        }
      }
      if (at(room, x, y - 1) === '#') R(X, Y, T, 3, '#07040C');
    }

    /* 1b. Feather every g/m tile boundary with irregular pixel-dithered moss lobes & spore speckles */
    for (y = 2; y < Ht - 1; y++) for (x = 1; x < Wd - 1; x++) {
      if (at(room, x, y) !== 'g') continue;
      X = x * T; Y = y * T;
      if (at(room, x - 1, y) === 'm') {
        for (i = 0; i < 4; i++) {
          var ly = Y + i * 4 + ((hash(x, y, 50 + i) * 2) | 0);
          var lw = 2 + ((hash(x, y, 54 + i) * 4) | 0);
          R(X - lw, ly, lw + 2, 3, (i & 1) ? '#231138' : '#32194E');
          R(X - lw - 1, ly + 1, 1, 1, '#7A3DA8');
        }
      }
      if (at(room, x + 1, y) === 'm') {
        for (i = 0; i < 4; i++) {
          var ry = Y + i * 4 + ((hash(x, y, 60 + i) * 2) | 0);
          var rw = 2 + ((hash(x, y, 64 + i) * 4) | 0);
          R(X + T - 2, ry, rw + 2, 3, (i & 1) ? '#231138' : '#32194E');
          R(X + T + rw, ry + 1, 1, 1, '#58B4BC');
        }
      }
      if (at(room, x, y - 1) === 'm') {
        for (i = 0; i < 4; i++) {
          var tx = X + i * 4 + ((hash(x, y, 70 + i) * 2) | 0);
          var th = 2 + ((hash(x, y, 74 + i) * 4) | 0);
          R(tx, Y - th, 3, th + 2, (i & 1) ? '#231138' : '#32194E');
        }
      }
      if (at(room, x, y + 1) === 'm') {
        for (i = 0; i < 4; i++) {
          var bx = X + i * 4 + ((hash(x, y, 80 + i) * 2) | 0);
          var bh = 2 + ((hash(x, y, 84 + i) * 4) | 0);
          R(bx, Y + T - 2, 3, bh + 2, (i & 1) ? '#231138' : '#32194E');
        }
      }
    }

    /* 1c. Hand-Kinked Bioluminescent Mycelium Veins from H3_VEIN_PTS + H3_FORKS (item #49 — zero sine-lerp X!) */
    var pcx = 9 * T + 8, pcy = 5 * T + 10;
    for (var vi = 0; vi < H3_VEIN_PTS.length; vi++) {
      var vcol = H3_VEIN_PTS[vi][0], pts = H3_VEIN_PTS[vi][1];
      for (var ki = 0; ki < pts.length - 1; ki++) {
        var x0 = pts[ki][0], y0 = pts[ki][1], x1 = pts[ki + 1][0], y1 = pts[ki + 1][1];
        var segN = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        var midBrk = (ki & 1) ? (segN >> 1) : -10;
        for (var st = 0; st <= segN; st++) {
          /* Intentional 2px organic breaks in mycelium strands */
          if (st >= midBrk && st <= midBrk + 1) continue;
          var pxv = Math.round(x0 + ((x1 - x0) * st) / (segN || 1));
          var pyv = Math.round(y0 + ((y1 - y0) * st) / (segN || 1));
          R(pxv, pyv, 1, 1, (st % 8 === 0) ? '#D868C8' : vcol);
        }
        /* 2-3px luminous knot bulbs at each vein bend */
        if (ki > 0) {
          R(x0 - 1, y0 - 1, 3, 2, vcol);
          R(x0, y0 - 1, 1, 1, '#A4F8F0');
        }
      }
    }
    /* Kinked 3-5px rootlet forks branching off vein knots */
    for (var fki = 0; fki < H3_FORKS.length; fki++) {
      var fk = H3_FORKS[fki];
      var fxA = fk[0], fyA = fk[1], fxB = fxA + fk[2], fyB = fyA + fk[3], fxC = fxA + fk[4], fyC = fyA + fk[5];
      R(fxA, fyA, 1, 1, '#7A3DA8');
      R((fxA + fxB) >> 1, (fyA + fyB) >> 1, 1, 1, '#7A3DA8');
      R(fxB, fyB, 1, 1, '#9E58C8');
      R((fxB + fxC) >> 1, (fyB + fyC) >> 1, 1, 1, '#7A3DA8');
      R(fxC, fyC, 1, 1, '#66E8E0');
    }

    /* 1d. Asymmetric Fairy-Ring of Micro-Toadstools hugging the reshaped NW-bulge / SE-notch g/m edge (item #50!) */
    var fIdx = 0;
    for (y = 2; y < Ht - 1; y++) for (x = 1; x < 15; x++) {
      if (at(room, x, y) !== 'g') continue;
      var adjM = at(room, x - 1, y) === 'm' || at(room, x + 1, y) === 'm' || at(room, x, y - 1) === 'm' || at(room, x, y + 1) === 'm';
      if (!adjM) continue;
      fIdx++;
      var fx2 = x * T + 4 + ((hash(x, y, 95) * 8) | 0);
      var fy2 = y * T + 4 + ((hash(x, y, 96) * 8) | 0);
      if (fIdx % 3 !== 2) {
        var mcol = (fIdx % 3 === 0) ? '#66E8E0' : (fIdx & 1) ? '#F278D2' : '#B890F8';
        R(fx2, fy2 + 1, 1, 2, '#D0C2E4');
        R(fx2 - 1, fy2, (fIdx & 1) ? 3 : 2, 2, mcol);
        R(fx2, fy2, 1, 1, '#FFFFFF');
      } else {
        R(fx2 - 1, fy2, 2, 1, '#8A48B8'); R(fx2 + 2, fy2 + 1, 1, 1, '#66E8E0');
      }
    }

    /* 1e. East Portal Neon Paint Splatters (echoing d1_street's painted door!) & Outer Cavern Details */
    var splats: any[] = [
      [18 * T + 10, 4 * T + 11, 5, 3, '#A854F0'], [19 * T + 2, 4 * T + 14, 7, 3, '#F05CC8'],
      [19 * T + 8, 5 * T + 3, 9, 4, '#66F0E8'],   [18 * T + 6, 5 * T + 9, 6, 2, '#F05CC8'],
      [19 * T + 12, 5 * T + 11, 8, 3, '#A854F0'], [18 * T + 14, 6 * T + 2, 6, 3, '#66F0E8'],
      [19 * T + 4, 6 * T + 5, 5, 2, '#F05CC8'],   [20 * T + 1, 4 * T + 10, 6, 12, '#A854F0'],
      [20 * T + 3, 5 * T + 2, 5, 8, '#66F0E8'],   [20 * T + 2, 5 * T + 12, 6, 5, '#F05CC8']
    ];
    for (var spi = 0; spi < splats.length; spi++) {
      var sp = splats[spi];
      R(sp[0], sp[1], sp[2], sp[3], sp[4]);
      R(sp[0] + sp[2] + 1, sp[1] + 1, 2, 1, sp[4]);
      R(sp[0] - 2, sp[1] + sp[3], 1, 1, '#FFFFFF');
    }
    /* Gnarled dark cavern root buttresses creeping out from outer corners */
    var roots: any[] = [
      [1 * T + 1, 2 * T + 2, 1, 1], [1 * T + 1, 9 * T + 6, 1, -1],
      [19 * T + 10, 2 * T + 4, -1, 1], [19 * T + 10, 9 * T + 10, -1, -1],
      [2 * T + 2, 10 * T + 8, 1, -1], [17 * T + 8, 10 * T + 10, -1, -1]
    ];
    for (var rti = 0; rti < roots.length; rti++) {
      var rt0 = roots[rti], rx0 = rt0[0], ry0 = rt0[1], rdx = rt0[2], rdy = rt0[3];
      for (var rs = 0; rs < 16; rs++) {
        var thick = Math.max(1, 5 - (rs >> 2));
        R(rx0 + rs * rdx, ry0 + Math.round(rs * 0.45 * rdy), thick, thick, '#180E26');
        R(rx0 + rs * rdx, ry0 + Math.round(rs * 0.45 * rdy), Math.max(1, thick - 1), 1, '#3B2458');
      }
    }
    /* Delicate glowing bioluminescent fern fronds tucked in outer cavern edges */
    var ferns: any[] = [[2, 3], [2, 8], [18, 2], [18, 8], [15, 10], [4, 10]];
    for (var fni = 0; fni < ferns.length; fni++) {
      var fnx = ferns[fni][0] * T + 6, fny = ferns[fni][1] * T + 6;
      R(fnx - 4, fny + 2, 9, 2, '#1A4652'); R(fnx - 3, fny, 7, 2, '#286878');
      R(fnx - 5, fny + 1, 3, 1, '#66E8E0'); R(fnx + 2, fny - 1, 4, 1, '#66E8E0');
      R(fnx - 1, fny - 2, 3, 2, '#4CC2C8'); R(fnx, fny - 3, 2, 1, '#A4FFF8');
    }
    /* 3 shallow organic iridescent spore-puddles reflecting the glowing mushroom caps above */
    var spuds: any[] = [[3 * T + 6, 9 * T + 6, 9, 4, '#A882F0'], [16 * T + 10, 7 * T + 8, 8, 3, '#66E8E0'], [9 * T + 12, 9 * T + 10, 10, 4, '#F06AD0']];
    for (var pdi = 0; pdi < spuds.length; pdi++) {
      var spd = spuds[pdi];
      for (var dyp = -spd[3]; dyp <= spd[3]; dyp++) {
        var lwS = Math.max(2, Math.round(spd[2] * (1 - Math.abs(dyp) / (spd[3] + 1.2)) + (hash(pdi, dyp + 8, 97) - 0.35) * 4));
        var rwS = Math.max(2, Math.round(spd[2] * (1 - Math.abs(dyp) / (spd[3] + 1.2)) + (hash(pdi, dyp + 18, 97) - 0.35) * 4));
        if (dyp === -spd[3]) R(spd[0] - lwS, spd[1] + dyp - 1, lwS + rwS, 1, '#08040E');
        R(spd[0] - lwS, spd[1] + dyp, lwS + rwS, 1, '#1A1838');
      }
      R(spd[0] - 4, spd[1] - 1, 7, 1, spd[4]);
      R(spd[0] - 1, spd[1] + 1, 4, 1, '#FFFFFF');
    }
    /* Non-solid glowing trickle winding along southmost row (y=10) + 1 fallen mushroom cap decal (item #52!) */
    for (var trx = 3 * T; trx < 18 * T + 8; trx += 2) {
      var tryS = 10 * T + 8 + (((trx >> 4) % 3) - 1);
      R(trx, tryS - 1, 2, 4, '#090512');
      R(trx, tryS, 2, 2, '#1C244A');
      if ((trx % 10) === 0) R(trx, tryS, 2, 1, '#66E8E0');
      else if ((trx % 14) === 4) R(trx, tryS + 1, 2, 1, '#E870D0');
    }
    /* Fallen mushroom cap resting on its side beside the south trickle at (11,10) */
    blob(R, 11 * T + 8, 10 * T + 6, 7, 4, '#08040E');
    blob(R, 11 * T + 7, 10 * T + 5, 6, 3, '#8C2A8E');
    blob(R, 11 * T + 6, 10 * T + 4, 4, 2, '#E064B8');
    R(11 * T + 11, 10 * T + 5, 3, 2, '#F6A8C8'); R(11 * T + 12, 10 * T + 6, 2, 1, '#D0C2E4'); /* exposed gills & snapped stub */

    /* 2. Undulating Bioluminescent Cavern Strata North Wall (NO masonry bricks!) + Moss Curtains & Multi-Tiered Shelf Fungi */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (f1 || f2) {
        R(X, Y, T, T, '#140B22');
        /* Sculpted irregular cavern rock strata & twisted subterranean tree roots */
        for (var cpx = 0; cpx < T; cpx++) {
          var gxW = X + cpx;
          var ridge = Math.round(Math.sin(gxW * 0.11) * 3 + Math.cos(gxW * 0.27) * 2);
          R(gxW, Y + Math.max(0, 4 + ridge), 1, T - Math.max(0, 4 + ridge), '#221436');
          R(gxW, Y + Math.max(0, 8 + ridge), 1, Math.max(2, T - 8 - ridge), '#190E28');
          if ((gxW % 11) === 0 || (gxW % 17) === 3) {
            /* Gnarled vertical subterranean root rib */
            R(gxW, Y, 2, T, '#10081B'); R(gxW, Y, 1, T, '#382254');
          }
        }
        if (f2) {
          /* Asymmetrical undulating hanging curtains of glowing teal/violet cavern moss & dangling tendrils */
          for (var mx3 = 0; mx3 < T; mx3 += 2) {
            var mh = 3 + ((hash(x * 8 + mx3, y, 117) * 10) | 0);
            var isV = hash(x * 8 + mx3, y, 118) > 0.65;
            R(X + mx3, Y, 2, Math.min(T, mh), isV ? '#48286E' : '#1E4C50');
            R(X + mx3, Y, 2, Math.min(T, Math.max(2, mh - 3)), isV ? '#7442A8' : '#347A7E');
            if (mh > 7) R(X + mx3, Y + Math.min(T - 2, mh - 2), 1, 2, isV ? '#C484F8' : '#6CE6DC');
          }
        } else {
          /* 3 single-species north-wall colonies + ~30% bare dark rock with 1px drips (item #51 — zero rainbow repeat!) */
          if (x >= 2 && x <= 7 && x !== 4) {
            /* Colony 1 (NW): big coral-rose shelf colony */
            var shx = X + 1 + ((hash(x, y, 124) * 4) | 0), shy = Y + 2 + ((hash(x, y, 125) * 5) | 0);
            R(shx, shy + 1, 9, 2, '#A8386E'); R(shx + 1, shy, 7, 2, '#E46A9C'); R(shx + 2, shy, 4, 1, '#FFB8D4');
            R(shx + 3, shy + 4, 7, 2, '#A8386E'); R(shx + 4, shy + 3, 5, 2, '#E46A9C'); R(shx + 5, shy + 3, 3, 1, '#FFB8D4');
            if (x === 3 || x === 6) { R(shx - 1, shy + 6, 5, 2, '#E46A9C'); R(shx, shy + 6, 3, 1, '#FFB8D4'); }
          } else if (x >= 15 && x <= 20) {
            /* Colony 2 (East over portal): cyan bioluminescent drip curtain */
            var shx2 = X + 2 + ((hash(x, y, 126) * 4) | 0), shy2 = Y + 2 + ((hash(x, y, 127) * 4) | 0);
            R(shx2, shy2 + 1, 8, 2, '#24748C'); R(shx2 + 1, shy2, 6, 2, '#44B4C8'); R(shx2 + 2, shy2, 3, 1, '#9AF6F8');
            R(shx2 + 2, shy2 + 3, 1, 8, '#3498B0'); R(shx2 + 5, shy2 + 3, 1, 6, '#66E8E0');
            R(shx2 + 2, shy2 + 10, 1, 2, '#A8FFF8');
          } else if (x === 11) {
            /* Colony 3: ONE lonely warm amber bracket */
            R(X + 3, Y + 5, 10, 2, '#9E5C22'); R(X + 4, Y + 4, 8, 2, '#E0923E'); R(X + 5, Y + 4, 4, 1, '#FFE48E');
            R(X + 6, Y + 8, 6, 2, '#9E5C22'); R(X + 7, Y + 7, 4, 2, '#E0923E');
          } else {
            /* ~30%+ bare sculpted rock with subtle 1px wet seepage drips */
            R(X + 4 + ((x * 5) % 8), Y + 2, 1, 10, '#0C0714');
            R(X + 5 + ((x * 5) % 8), Y + 5, 1, 5, '#34244E');
          }
          R(X, Y + 14, T, 2, '#0A0612');
        }
      }
    }

    /* Central pot warmth + east painted portal cyan-magenta shimmer */
    for (var gi3 = 0; gi3 < 3; gi3++) {
      g.globalAlpha = 0.065;
      blob(R, 9 * T + 8, 5 * T + 8, 52 - gi3 * 12, 34 - gi3 * 8, '#FF6BD6');
      blob(R, 9 * T + 8, 5 * T + 8, 26 - gi3 * 6, 18 - gi3 * 4, '#F6C468');
      blob(R, 20 * T + 4, 5 * T + 8, 30 - gi3 * 8, 22 - gi3 * 6, '#66E8E0');
    }
    /* Stepped 0.15 dark veil over outer 2 tile rings so the pot is the ONLY thing in focus (item #52!) */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) === '#') continue;
      if (x >= 18 && y >= 4 && y <= 6) continue; /* keep east portal clear */
      var outer2 = (x <= 2 || x >= Wd - 3 || y <= 3 || y >= Ht - 2);
      var outer3 = !outer2 && (x === 3 || x === Wd - 4 || y === Ht - 3);
      if (outer2 || outer3) {
        g.globalAlpha = outer2 ? 0.15 : 0.08;
        R(x * T, y * T, T, T, '#05020A');
      }
    }
    g.globalAlpha = 1;
    c.lamps = [
      { x: 9 * T + 8, y: 5 * T + 4, r: 84, col: '#FF8AD8', glow: 0.28 },
      { x: 5 * T + 8, y: 3 * T + 4, r: 46, col: '#66E8E0', glow: 0.18 },
      { x: 13 * T + 8, y: 3 * T + 4, r: 46, col: '#F090C8', glow: 0.18 },
      { x: 5 * T + 8, y: 8 * T + 4, r: 46, col: '#A882F0', glow: 0.18 },
      { x: 13 * T + 8, y: 8 * T + 4, r: 46, col: '#70B8E8', glow: 0.18 },
      { x: 20 * T + 8, y: 5 * T + 8, r: 52, col: '#66E8E0', glow: 0.22 }
    ];
  };

  ANIM.h3 = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    var Wp = room.w * T, Hp = room.h * T;
    var ready = !!(NEU.mushrooms && NEU.mushrooms() >= 5);
    /* Breathing organic spore-wave ripple walking the exact H3_VEIN_PTS knots (item #49!) */
    var rTick = (now / 520) | 0;
    for (var vi = 0; vi < H3_VEIN_PTS.length; vi++) {
      var pts = H3_VEIN_PTS[vi][1], nP = pts.length;
      for (var wj = 0; wj < 2; wj++) {
        var ki = (rTick + vi + wj * 3) % nP;
        var pt = pts[ki];
        g.globalAlpha = (ki === 0 || ki === nP - 1) ? 0.35 : (ready ? 0.85 : 0.62);
        g.fillStyle = ready ? H3_ECSTATIC_COLS[(rTick + vi + wj) % 3] : ((vi & 1) ? '#FF8CE2' : '#78F8EE');
        g.fillRect(ox + (pt[0] - 1) * S, oy + (pt[1] - 1) * S, (ready ? 3 : 2) * S, 2 * S);
      }
    }
    /* Held-step bioluminescent spores: now / 480 drift + H3_SWAY indexed by (now / 720) | 0 (item #52 — no Math.sin!) */
    var spStep = (now / 480) | 0;
    var swIdx = (now / 720) | 0;
    for (var i = 0; i < 24; i++) {
      var sway = H3_SWAY[(swIdx + i) % H3_SWAY.length];
      var sx = 20 + ((i * 37 + spStep * (i & 1 ? 1 : -1) + sway + Wp * 2) % (Wp - 40));
      var sy = 24 + ((i * 21 - spStep + Hp * 4) % (Hp - 40));
      var big = (i % 4) === 0;
      g.fillStyle = ready ? H3_ECSTATIC_COLS[i % 3] : H3_SPORE_COLS[i % 5];
      if (big) {
        g.globalAlpha = 0.26;
        g.fillRect(ox + (sx - 1) * S, oy + (sy - 1) * S, 3 * S, 3 * S);
      }
      g.globalAlpha = 0.74;
      g.fillRect(ox + sx * S, oy + sy * S, S, S);
    }
    /* Pot rim bubble pop at now / 700 floating right above pot (9,5) (item #52!) */
    var bub = ((now / 700) | 0) % 4;
    if (bub < 2) {
      g.globalAlpha = bub === 0 ? 0.85 : 0.45;
      g.fillStyle = bub === 0 ? '#FFE8FA' : '#9CF8F0';
      var bxP = 9 * T + 4 + ((rTick % 3) * 4), byP = 4 * T + 5 - bub;
      g.fillRect(ox + bxP * S, oy + byP * S, (bub === 0 ? 2 : 3) * S, (bub === 0 ? 2 : 1) * S);
    }
    /* Gentle cyan-pink shimmer beckoning beside the east painted portal */
    g.globalAlpha = 0.42;
    g.fillStyle = (rTick & 1) ? '#84F8EE' : '#FF96E4';
    g.fillRect(ox + (19 * T + 12) * S, oy + (5 * T + 4 + (rTick % 4) * 2) * S, 2 * S, S);
    g.globalAlpha = 1;
  };

  /* ══ PROPS (PROP) ════════════════════════════════════════════════ */
  /* Order note: PROP.menhir follows ANIM.h1; PROP.hpanel precedes NPCART.vending. */
  var PROP: any = {};

  /* ── H1 Storm Sanctuary props (menhir, stormlamp, rubble, rod, stormpillar) ── */
  PROP.menhir = {
    w: 24, h: 42, ax: 12, ay: 39,
    light: { r: 34, col: '#6E9CE8', glow: 0.12 },
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 12, 38, 10, 3, '#05070C');
      R(4, 34, 16, 5, SN[0]); R(5, 34, 14, 3, SN[1]); R(5, 34, 6, 1, SN[3]);
      if (k === 0) {
        /* k=0: tall narrow slightly leaning wedge monolith with forked triple-prong spiral rune */
        R(6, 20, 11, 15, SN[0]); R(7, 20, 9, 14, SN[2]); R(7, 20, 3, 14, SN[3]);
        R(7, 10, 10, 11, SN[0]); R(8, 10, 8, 11, SN[2]); R(8, 10, 2, 11, SN[4]);
        R(9, 4, 8, 7, SN[0]); R(10, 4, 6, 6, SN[2]); R(10, 3, 4, 3, SN[4]);
        R(15, 11, 2, 23, SN[1]);
        R(7, 30, 4, 4, '#1B342C'); R(8, 29, 2, 1, '#2B4E42');
        /* Forked triple-prong spiral rune (older than the door!) */
        R(11, 14, 2, 12, '#3C5E96'); R(11, 15, 2, 10, '#7AB0F4');
        R(9, 15, 1, 4, '#7AB0F4'); R(14, 15, 1, 4, '#7AB0F4'); R(9, 18, 6, 1, '#7AB0F4'); /* 3-prong fork */
        R(9, 24, 5, 1, '#588AD0'); R(9, 25, 1, 2, '#588AD0'); R(9, 26, 4, 1, '#7AB0F4'); /* spiral base */
        R(11, 15, 1, 3, '#C8E2FF');
      } else {
        /* k=1: broader heavier flat-shouldered weathered slab with diamond-and-crescent tidal rune */
        R(3, 12, 18, 23, SN[0]); R(4, 11, 16, 23, SN[2]);
        R(4, 8, 15, 4, SN[2]); R(5, 7, 13, 2, SN[3]);
        R(4, 11, 3, 23, SN[3]); R(5, 7, 4, 3, SN[4]);
        R(17, 12, 3, 22, SN[1]); R(19, 13, 1, 21, SN[0]);
        R(8, 14, 6, 1, SN[0]); R(13, 15, 2, 2, SN[0]);
        R(14, 31, 4, 3, '#1B342C'); R(15, 30, 2, 1, '#2B4E42');
        /* Carved diamond-and-crescent tidal rune */
        R(11, 16, 2, 1, '#C8E2FF'); R(9, 17, 6, 1, '#7AB0F4');
        R(8, 18, 2, 2, '#7AB0F4'); R(14, 18, 2, 2, '#7AB0F4');
        R(9, 20, 6, 1, '#7AB0F4'); R(11, 21, 2, 1, '#588AD0'); /* hollow diamond */
        R(8, 24, 2, 2, '#588AD0'); R(9, 25, 6, 2, '#7AB0F4'); R(14, 24, 2, 2, '#588AD0'); /* tidal crescent */
        R(11, 16, 2, 1, '#E0F2FF');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var phase = (((now / 620) | 0) + k * 2) % 4;
      g.globalAlpha = phase === 0 ? 0.34 : 0.16;
      g.fillStyle = '#84BCFF';
      g.fillRect(fx - 4 * S, fy - 24 * S, 8 * S, 12 * S);
      g.globalAlpha = 1;
      g.fillStyle = '#E0F2FF';
      if (k === 0) {
        g.fillRect(fx - S, fy - (24 - phase * 3) * S, 2 * S, 2 * S);
        if (phase === 1) { g.fillRect(fx - 3 * S, fy - 24 * S, S, 3 * S); g.fillRect(fx + 2 * S, fy - 24 * S, S, 3 * S); }
      } else {
        g.fillRect(fx - S, fy - (23 - (phase & 1) * 7) * S, 2 * S, 2 * S);
        if (phase === 2) g.fillRect(fx - 3 * S, fy - 14 * S, 6 * S, S);
      }
      g.globalAlpha = 0.45; g.fillStyle = '#98B8E0';
      g.fillRect(fx + (k ? -7 : -5) * S, fy - (26 - ((phase * 5) % 16)) * S, S, 3 * S);
      g.globalAlpha = 1;
    }
  };

  PROP.stormlamp = {
    w: 18, h: 36, ax: 9, ay: 33,
    light: { r: 62, col: '#FFBE64', glow: 0.28 },
    paint: function (R) {
      blob(R, 9, 32, 7, 2, '#05070C');
      /* Carved basalt plinth + wrought-iron post */
      R(4, 28, 10, 5, SN[0]); R(5, 28, 8, 3, SN[2]); R(5, 28, 4, 1, SN[4]);
      R(7, 14, 4, 15, ST[0]); R(8, 14, 2, 15, ST[2]); R(8, 14, 1, 14, ST[4]);
      /* Lantern bracket & hooded iron cage */
      R(4, 13, 10, 2, ST[1]); R(5, 13, 8, 1, ST[3]);
      R(4, 4, 10, 9, ST[0]);
      /* Warm glowing hurricane glass core */
      R(6, 6, 6, 7, '#B85A18'); R(7, 6, 4, 6, '#F2A43A'); R(8, 7, 2, 4, '#FFF2B8');
      /* Iron cage bars & peaked storm hood */
      R(5, 5, 1, 8, ST[2]); R(12, 5, 1, 8, ST[1]);
      R(3, 4, 12, 2, ST[1]); R(5, 2, 8, 2, ST[2]); R(7, 1, 4, 1, ST[4]);
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      if (k === 0) {
        /* k=0 NEVER dims on flash: holds warm and pops a 1-frame bright core at now / 800 (item #43!) */
        var pop = ((now / 800) | 0) % 4 === 0;
        g.globalAlpha = pop ? 0.28 : 0.16;
        g.fillStyle = '#FFD474';
        g.fillRect(fx - 4 * S, fy - 28 * S, 8 * S, 9 * S);
        g.globalAlpha = 1;
        g.fillStyle = pop ? '#FFFFFF' : '#FFF2B8';
        g.fillRect(fx - S, fy - (pop ? 27 : 26) * S, 2 * S, 3 * S);
        g.globalAlpha = 0.35; g.fillStyle = '#FFB85A';
        g.fillRect(fx - 3 * S, fy - 4 * S, 6 * S, S);
        g.globalAlpha = 1;
        return;
      }
      /* ONLY k=1 dims when the door flashes, flickering at now / 520 between flashes! */
      var flash = (now % 4700) < 120;
      var flick = ((now / 520) | 0) % 3;
      if (flash) {
        g.fillStyle = '#5E3012';
        g.fillRect(fx - 3 * S, fy - 27 * S, 6 * S, 7 * S);
        g.fillStyle = '#9A5A20';
        g.fillRect(fx - S, fy - 26 * S, 2 * S, 3 * S);
      } else {
        g.globalAlpha = flick === 0 ? 0.25 : 0.14;
        g.fillStyle = '#FFD474';
        g.fillRect(fx - 4 * S, fy - 28 * S, 8 * S, 9 * S);
        g.globalAlpha = 1;
        g.fillStyle = flick === 0 ? '#FFFFFF' : flick === 1 ? '#FFF4C0' : '#FFD068';
        g.fillRect(fx - S, fy - (26 + (flick === 0 ? 1 : 0)) * S, 2 * S, 3 * S);
        g.globalAlpha = 0.35; g.fillStyle = '#FFB85A';
        g.fillRect(fx - 3 * S, fy - 4 * S, 6 * S, S);
        g.globalAlpha = 1;
      }
    }
  };

  PROP.rubble = {
    w: 22, h: 14, ax: 11, ay: 11,
    paint: function (R, e) {
      blob(R, 11, 10, 9, 3, '#05070C');
      R(3, 6, 7, 5, SN[0]); R(4, 6, 5, 4, SN[2]); R(4, 6, 3, 1, SN[4]);
      R(10, 4, 7, 6, SN[0]); R(11, 4, 5, 5, SN[2]); R(11, 4, 3, 1, SN[3]);
      R(7, 8, 6, 4, SN[1]); R(8, 8, 4, 2, SN[3]);
      R(16, 7, 4, 3, SN[1]); R(16, 7, 2, 1, SN[3]);
      if (e && e.secret) {
        /* Hand-scratched faint cyan rune peeking under the loose stones */
        R(8, 10, 4, 1, '#5882B8'); R(9, 9, 1, 3, '#98C4FF'); R(11, 10, 1, 2, '#98C4FF');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still() || !(e && e.secret)) return;
      /* Crisp 3px pale-cyan rune glint exclusively during the 120ms lightning beat! */
      if ((now % 4700) < 120) {
        g.fillStyle = '#B8DCFF';
        g.fillRect(fx - 3 * S, fy - S, 3 * S, S);
        g.fillRect(fx - 2 * S, fy - 2 * S, S, 3 * S);
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx - 2 * S, fy - S, S, S);
      }
    }
  };

  PROP.rod = {
    w: 16, h: 42, ax: 8, ay: 39,
    light: { r: 28, col: '#8AB8FF', glow: 0.14 },
    paint: function (R) {
      blob(R, 8, 38, 6, 2, '#05070C');
      /* Scorched stone collar base */
      R(4, 34, 8, 5, '#0A0C12'); R(5, 34, 6, 3, SN[2]); R(5, 34, 3, 1, SN[4]);
      /* Ridged wrought-iron conductor mast */
      R(6, 7, 4, 28, ST[0]); R(7, 7, 2, 28, ST[2]); R(7, 7, 1, 27, ST[4]);
      /* Burn-ridged insulator rings */
      R(5, 13, 6, 2, ST[1]); R(5, 13, 5, 1, '#78889E');
      R(5, 20, 6, 2, ST[1]); R(5, 20, 5, 1, '#78889E');
      R(5, 27, 6, 2, ST[1]); R(5, 27, 5, 1, '#606C80');
      /* Forked lightning tip */
      R(7, 2, 2, 6, '#90A4C4'); R(7, 1, 1, 3, '#DCEAFF');
      R(5, 5, 2, 2, ST[3]); R(9, 5, 2, 2, ST[3]);
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var ph = now % 4700;
      var spark = ((now / 580) | 0) % 5;
      if (ph < 160 || spark === 0) {
        g.fillStyle = ph < 160 ? '#FFFFFF' : '#A4CEFF';
        g.fillRect(fx - S, fy - 39 * S, 2 * S, 2 * S);
        /* Occasional branching static arc dancing between prongs & upper insulator ring */
        if (ph < 160) {
          g.fillRect(fx - 3 * S, fy - 36 * S, 2 * S, S);
          g.fillRect(fx - 4 * S, fy - 34 * S, S, 3 * S);
          g.fillRect(fx + 2 * S, fy - 37 * S, 2 * S, S);
          g.fillRect(fx + 3 * S, fy - 35 * S, S, 4 * S);
          g.fillStyle = '#78B4FF';
          g.fillRect(fx - 3 * S, fy - 26 * S, 6 * S, S);
        } else {
          g.fillStyle = '#80B8FF';
          g.fillRect(fx + (((now / 580) | 0) & 1 ? 2 : -3) * S, fy - 36 * S, S, 2 * S);
          g.fillRect(fx - 2 * S, fy - 26 * S, 4 * S, S);
        }
      }
    }
  };

  PROP.stormpillar = {
    w: 28, h: 48, ax: 14, ay: 44,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      var top = k === 1 ? 23 : k === 3 ? 8 : 6;
      blob(R, 14, 43, 11, 3, '#05070C');
      /* Stepped gothic basalt base plinth */
      R(5, 37, 18, 7, MO[0]); R(6, 37, 16, 2, SN[4]); R(6, 39, 16, 4, SN[2]);
      /* Fluted weathered basalt shaft */
      R(7, top, 14, 37 - top, MO[0]);
      R(8, top, 12, 37 - top, SN[2]);
      R(8, top, 3, 37 - top, SN[3]);
      R(17, top, 3, 37 - top, SN[1]);
      for (var fl = 10; fl <= 16; fl += 3) R(fl, top + 2, 1, 33 - top, SN[1]);
      if (k === 0) {
        /* k=0: tall intact fluted gothic column with scroll capital */
        R(5, top - 4, 18, 5, MO[0]); R(6, top - 4, 16, 2, SN[4]); R(6, top - 2, 16, 2, SN[2]);
        R(4, top - 6, 20, 2, SN[3]); R(5, top - 6, 18, 1, SN[4]);
        R(4, top - 4, 3, 3, SN[3]); R(5, top - 3, 1, 1, SN[0]); /* left scroll volute */
        R(21, top - 4, 3, 3, SN[2]); R(22, top - 3, 1, 1, SN[0]); /* right scroll volute */
        R(8, 30, 4, 2, '#1A342C');
      } else if (k === 1) {
        /* k=1: snapped low at mid-shaft + 2 toppled cylindrical drum chunks at base! */
        R(8, top - 3, 5, 3, SN[3]); R(9, top - 5, 3, 2, SN[4]); R(15, top - 2, 4, 2, SN[2]);
        /* Toppled drum chunk left */
        R(1, 38, 7, 6, MO[0]); R(2, 38, 5, 4, SN[2]); R(2, 38, 4, 1, SN[4]);
        /* Toppled drum chunk right */
        R(20, 40, 7, 5, MO[0]); R(21, 40, 5, 3, SN[2]); R(21, 40, 3, 1, SN[3]);
      } else if (k === 2) {
        /* k=2: tall cracked shaft draped with wet dark coastal ivy & hanging moss */
        R(5, top - 3, 18, 4, MO[0]); R(6, top - 3, 16, 2, SN[3]);
        R(10, 15, 5, 1, MO[0]); R(14, 16, 2, 3, MO[0]); R(15, 19, 3, 1, MO[0]); /* crack */
        R(7, 9, 6, 5, '#162F28'); R(8, 10, 4, 4, '#264E40'); R(9, 10, 2, 2, '#3D705C');
        R(7, 14, 3, 10, '#162F28'); R(8, 15, 2, 8, '#264E40');
        R(11, 21, 6, 4, '#162F28'); R(12, 21, 4, 3, '#264E40'); R(14, 25, 3, 8, '#1A342C');
        R(8, 32, 5, 4, '#244B3E'); R(9, 32, 3, 1, '#3D705C');
      } else {
        /* k=3: weathered pillar with inner (left, rift-facing) edge blackened & scorched by lightning! */
        R(6, top - 3, 16, 4, MO[0]); R(7, top - 3, 14, 2, SN[3]); R(7, top - 3, 5, 2, '#0B0D14');
        R(7, top, 5, 28, '#080A10'); R(8, top + 2, 4, 22, '#141824');
        R(11, top + 4, 2, 16, '#1E2434'); /* charred seam */
        R(7, top + 6, 2, 4, '#6A84AE'); R(8, top + 14, 1, 5, '#86A4D4'); /* ozone-blistered lip */
        R(12, top + 10, 3, 2, MO[0]);
      }
    }
  };

  /* ── g_hall Tenna TV-World Backstage Props ─────────────────────── */
  var RANK_LABELS = ['Z', 'C-', 'C', 'B-', 'B', 'A-', 'A', 'S', 'T'];

  PROP.podium = {
    w: 28, h: 36, ax: 14, ay: 33,
    light: { r: 66, col: '#F6DA84', glow: 0.24 },
    paint: function (R) {
      blob(R, 14, 32, 11, 3, '#08050C');
      /* Stepped cherry-red & gold Tenna broadcast dais base */
      R(3, 28, 22, 5, CR[0]); R(4, 28, 20, 3, CR[2]); R(4, 28, 20, 1, GD[3]);
      /* Plum & gold retro TV-host lectern cabinet */
      R(5, 12, 18, 17, '#160B1E');
      R(6, 13, 16, 15, CT[2]);
      R(6, 13, 3, 15, CT[3]);
      R(19, 13, 3, 15, CT[1]);
      /* Glowing retro CRT monitor embedded in front with Tenna's broadcast smile */
      R(8, 15, 12, 10, '#121824');
      R(9, 16, 10, 8, '#38C8D4');
      R(9, 16, 10, 2, '#78F0F4');
      /* Mischievous broadcast smile & chevron teeth */
      R(10, 20, 8, 3, '#FFFFFF');
      R(11, 21, 1, 2, '#1A1224'); R(13, 21, 1, 2, '#1A1224'); R(15, 21, 1, 2, '#1A1224');
      /* Gold desk top lip + broadcast mic, quiz cards, coffee mug & rabbit-ear antennas */
      R(3, 10, 22, 3, GD[1]); R(4, 10, 20, 2, GD[3]); R(4, 10, 14, 1, GD[4]);
      /* Stack of blue studio quiz cue cards on left ledge */
      R(4, 8, 5, 2, '#4A8EC0'); R(4, 7, 5, 1, '#98D8F8'); R(5, 7, 3, 1, '#DCEEFF');
      /* Tiny white studio coffee mug on right ledge */
      R(21, 7, 3, 3, '#D8D4CC'); R(21, 7, 2, 2, '#FFFFFF'); R(24, 8, 1, 2, '#B0ACA4'); R(22, 7, 1, 1, '#4C3020');
      /* Twin retro TV antenna ears */
      R(7, 4, 1, 6, '#C8D2DC'); R(6, 3, 2, 2, CR[4]);
      R(20, 4, 1, 6, '#C8D2DC'); R(20, 3, 2, 2, CR[4]);
      /* Brass gooseneck studio mic */
      R(13, 6, 2, 4, ST[2]); R(12, 4, 4, 3, GD[2]); R(13, 4, 2, 1, GD[4]);
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var tick = (now / 520) | 0;
      var phase = tick % 6;
      /* Glowing CRT scanline highlight */
      g.fillStyle = (tick & 1) ? '#A6FCFF' : '#5CE0EC';
      g.fillRect(fx - 5 * S, fy - 17 * S, 10 * S, S);
      /* Animated Tenna podium CRT face: smiling eyes, periodic blink & cheeky wink! */
      if (phase === 4) {
        /* Crisp 1-beat blink */
        g.fillStyle = '#1A1224';
        g.fillRect(fx - 3 * S, fy - 15 * S, 2 * S, S);
        g.fillRect(fx + 2 * S, fy - 15 * S, 2 * S, S);
      } else if (phase === 2) {
        /* Happy chevron grin & wink */
        g.fillStyle = '#1A1224';
        g.fillRect(fx - 3 * S, fy - 15 * S, 2 * S, S);
        g.fillRect(fx + 2 * S, fy - 15 * S, S, S);
        g.fillStyle = '#FFFCE8';
        g.fillRect(fx - 4 * S, fy - 13 * S, 8 * S, S);
      } else {
        /* Bright attentive studio eyes */
        g.fillStyle = '#1A1224';
        g.fillRect(fx - 3 * S, fy - 15 * S, S, 2 * S);
        g.fillRect(fx + 2 * S, fy - 15 * S, S, 2 * S);
      }
      /* Alternating red rabbit-ear antenna tip glints */
      g.fillStyle = '#FFF2C4';
      g.fillRect(fx + ((tick & 1) ? -8 : 6) * S, fy - 30 * S, S, S);
    }
  };

  PROP.plaque = {
    w: 22, h: 26, ax: 11, ay: 24,
    light: { r: 28, col: '#6CE0EC', glow: 0.14 },
    paint: function (R, e) {
      var idx = (e && typeof e.k === 'number') ? e.k : 0;
      var lbl = RANK_LABELS[idx] || 'Z';
      blob(R, 11, 23, 6, 2, '#08050C');
      /* Stanchion stand progresses from steel -> chrome -> brass -> cobalt */
      var postC = idx === 8 ? CB[3] : idx >= 6 ? '#7E6028' : idx >= 3 ? '#7A96B0' : ST[2];
      var postH = idx === 8 ? CB[4] : idx >= 6 ? '#B89448' : idx >= 3 ? '#B4D0E8' : ST[4];
      R(8, 21, 6, 3, ST[1]); R(9, 21, 4, 1, postH);
      R(10, 13, 2, 9, postC); R(10, 13, 1, 8, postH);
      /* Rank-tier visual progression on the mini-CRT rank display head */
      var fBody = idx === 8 ? CB[3] : idx >= 6 ? '#6E5222' : idx >= 3 ? '#5A7894' : '#323A48';
      var fHi   = idx === 8 ? CB[4] : idx >= 6 ? '#A88642' : idx >= 3 ? '#A8CBE4' : '#6A768A';
      R(1, 4, 20, 11, '#120C1A');
      R(2, 5, 18, 9, fBody);
      R(2, 5, 18, 1, fHi);
      R(3, 6, 16, 7, idx === 8 ? '#0A1424' : '#0E1620');
      if (idx >= 3 && idx <= 5) {
        /* B-..A-: polished studio chrome + twin pastel star pips */
        R(2, 4, 2, 2, '#9CF0D8'); R(18, 4, 2, 2, '#F8B4E0');
      } else if (idx === 6 || idx === 7) {
        /* A..S: tarnished antique brass with verdigris fleck & cracked upper-right corner */
        R(18, 5, 2, 2, '#120C1A'); R(17, 6, 1, 1, '#3A2810');
        R(3, 13, 3, 1, '#4C7A68');
      } else if (idx === 8) {
        /* T: glowing cobalt-and-phosphor VIP monitor topped with a 5x3 golden pixel crown! */
        R(8, 1, 1, 3, GD[3]); R(10, 0, 2, 4, GD[4]); R(13, 1, 1, 3, GD[3]);
        R(8, 2, 6, 2, GD[3]); R(9, 2, 4, 1, GD[4]); R(11, 1, 1, 1, '#FFFFFF');
      }
      glyphWord(R, lbl, 7, 7, idx === 8 ? '#88F89C' : idx >= 6 ? '#DFC27C' : idx >= 3 ? '#F4F8FF' : '#F2B852', 1);
      /* 5x5 prize icon beside the rank letter at x=13..17, y=7..11 (item #29!) */
      if (idx === 0) {
        /* Z: certificate */
        R(13, 7, 5, 4, '#EFE6CE'); R(14, 8, 3, 1, '#8C7A68'); R(16, 10, 1, 1, CR[3]);
      } else if (idx === 1) {
        /* C-: chair */
        R(14, 7, 3, 3, CT[3]); R(14, 10, 1, 2, '#8A6448'); R(16, 10, 1, 2, '#8A6448');
      } else if (idx === 2) {
        /* C: one-button vending box */
        R(13, 7, 5, 5, CR[2]); R(15, 9, 1, 1, '#FFE478');
      } else if (idx === 3) {
        /* B-: dry fish tank */
        R(13, 7, 5, 4, '#4C8EA0'); R(14, 8, 3, 2, '#121822'); R(15, 8, 2, 1, '#F08832');
      } else if (idx === 4) {
        /* B: poster of a much better room */
        R(13, 7, 5, 5, GD[3]); R(14, 8, 3, 3, '#285C6E'); R(15, 8, 1, 1, '#FFFCE0');
      } else if (idx === 5) {
        /* A-: 3 piano keys */
        R(13, 8, 5, 3, '#1C1428'); R(13, 8, 1, 3, '#FFFFFF'); R(15, 8, 1, 3, '#FFFFFF'); R(17, 8, 1, 3, '#FFFFFF');
      } else if (idx === 6) {
        /* A: THE BOOK */
        R(14, 7, 3, 5, CR[2]); R(14, 8, 3, 1, GD[4]); R(14, 10, 3, 1, GD[3]);
      } else if (idx === 7) {
        /* S: tiny door */
        R(14, 7, 3, 5, '#8A5638'); R(16, 9, 1, 1, '#FFF29C');
      } else {
        /* T: blank empty frame */
        R(13, 7, 5, 5, '#122218');
      }
      /* Tier indicator LED */
      R(17, 13, 2, 1, idx === 8 ? '#6CF084' : idx >= 6 ? '#8C6C34' : idx >= 3 ? '#88E8FF' : '#E8A838');
    }
  };

  PROP.rope = {
    w: 16, h: 18, ax: 8, ay: 15,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      var vert = k >= 3;
      var vk = vert ? k - 3 : k;
      if (vert) {
        /* Vertical stanchion rope barrier across Stage 8 east gateway */
        R(6, 0, 4, 18, '#08050C');
        R(7, 0, 2, 18, CR[2]); R(7, 0, 1, 18, CR[4]);
        if (vk === 0 || vk === 2) {
          var py = vk === 0 ? 2 : 12;
          blob(R, 8, py + 4, 4, 2, '#08050C');
          R(6, py, 4, 5, GD[1]); R(7, py, 2, 4, GD[3]); R(7, py - 1, 2, 2, GD[4]);
        }
      } else {
        /* Horizontal plush velvet stanchion barrier across N/S stage doorways */
        R(0, 7, 16, 4, '#0A050C');
        R(0, 8, 16, 2, CR[2]);
        R(0, 8, 16, 1, CR[4]);
        /* Gentle 1px central sag */
        if (vk === 1) {
          R(3, 9, 10, 2, CR[2]); R(5, 10, 6, 1, CR[1]);
        }
        /* Gold brass stanchion posts on outer ends (k=0 left, k=2 right) */
        if (vk === 0) {
          blob(R, 3, 15, 3, 1, '#08050C');
          R(1, 13, 4, 2, GD[1]); R(2, 4, 2, 10, GD[2]); R(2, 4, 1, 9, GD[4]);
          R(1, 2, 4, 3, GD[3]); R(2, 2, 2, 1, GD[4]);
        } else if (vk === 2) {
          blob(R, 13, 15, 3, 1, '#08050C');
          R(11, 13, 4, 2, GD[1]); R(12, 4, 2, 10, GD[2]); R(12, 4, 1, 9, GD[4]);
          R(11, 2, 4, 3, GD[3]); R(12, 2, 2, 1, GD[4]);
        }
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      if (k >= 3) return;
      var sway = (((now / 700) | 0) + k) & 1;
      g.fillStyle = CR[4];
      g.fillRect(fx - 3 * S, fy - (7 - sway) * S, 6 * S, S);
    }
  };

  PROP.bin = {
    w: 16, h: 20, ax: 8, ay: 18,
    paint: function (R) {
      blob(R, 8, 17, 6, 2, '#08050C');
      /* Charcoal studio metal waste bin */
      R(3, 7, 10, 11, ST[0]); R(4, 7, 8, 10, ST[2]); R(4, 7, 2, 10, ST[3]);
      R(2, 6, 12, 2, ST[3]); R(3, 6, 10, 1, ST[4]);
      /* Overflowing crumpled participation certificates */
      R(4, 3, 4, 4, '#DDD4BE'); R(5, 2, 3, 2, '#F4EEDB');
      R(8, 4, 4, 3, '#CFC4AC'); R(9, 3, 3, 2, '#EAE2CE');
      R(6, 5, 2, 1, CR[3]);   /* tiny red seal */
    }
  };

  PROP.pen = {
    w: 14, h: 18, ax: 7, ay: 16,
    light: { r: 24, col: '#F6DF86', glow: 0.14 },
    paint: function (R) {
      blob(R, 7, 15, 4, 1, '#08050C');
      /* Tiny counter stand + gold-and-crimson pen on a string vanishing east */
      R(4, 12, 6, 4, ST[1]); R(5, 12, 4, 2, ST[3]);
      /* Taut beaded chain running right into the wall */
      R(9, 11, 2, 1, '#B8C2D0'); R(11, 10, 2, 1, '#8C98A8'); R(13, 9, 1, 1, '#B8C2D0');
      /* Upright angled pen */
      R(6, 5, 2, 7, CR[2]); R(6, 5, 1, 6, CR[4]);
      R(6, 3, 2, 2, GD[3]); R(7, 2, 1, 1, GD[4]);
    }
  };

  PROP.couch = {
    w: 40, h: 30, ax: 20, ay: 26,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      if (k === 0) {
        /* Ref #3 Iconic L-Shaped Plush Pastel-Mint Star Sectional + TV Remote on Left Armrest */
        blob(R, 18, 23, 16, 3, '#08050C');
        blob(R, 31, 27, 7, 3, '#08050C');
        /* Main horizontal sofa backrest & seat */
        R(2, 4, 34, 18, '#26504A');
        R(3, 5, 32, 16, '#5EA08A');
        R(4, 5, 30, 8, '#76B89A');
        R(4, 5, 30, 2, '#ACE2BC');
        /* Bold pale-mint/butter star-embroidered backrest cushions */
        for (var sx = 7; sx <= 25; sx += 9) {
          R(sx, 8, 5, 1, '#DFF6BA'); R(sx + 2, 6, 1, 5, '#DFF6BA');
          R(sx + 1, 7, 3, 3, '#C2ECAA'); R(sx + 2, 8, 1, 1, '#FFFFFF');
        }
        /* Rolled teal piping & seat cushions */
        R(5, 13, 28, 7, '#82C8A2');
        R(5, 13, 28, 1, '#BAF0C8');
        R(15, 13, 1, 7, '#427A6A'); R(25, 13, 1, 7, '#427A6A');
        /* L-shaped forward-jutting plush corner chaise return on the right! */
        R(25, 14, 13, 14, '#26504A');
        R(26, 15, 11, 12, '#78BE9C');
        R(26, 15, 10, 2, '#B6EBC6');
        R(27, 19, 9, 6, '#88CEA8');
        R(34, 14, 3, 13, '#447A6C'); R(35, 15, 1, 11, '#6CAE96');
        /* Left rolled armrest with tiny abandoned TV remote */
        R(1, 9, 5, 12, '#3C7062'); R(2, 9, 3, 10, '#6EB096');
        R(2, 10, 3, 5, '#181A22'); R(3, 11, 1, 1, '#FF4858'); R(3, 13, 1, 1, '#66E89A'); /* tiny remote! */
        /* Feet */
        R(4, 21, 3, 2, '#1E3A38'); R(27, 27, 3, 2, '#1E3A38'); R(34, 27, 3, 2, '#1E3A38');
      } else {
        /* Plush Horned Purple-Plum Backstage Studio Couch (Ref #1!) */
        blob(R, 20, 25, 15, 3, '#08050C');
        R(7, 4, 3, 6, CT[3]); R(6, 5, 2, 3, CT[4]);
        R(18, 5, 4, 5, CT[3]); R(19, 4, 2, 2, CT[4]);
        R(30, 4, 3, 6, CT[3]); R(32, 5, 2, 3, CT[4]);
        R(5, 9, 30, 16, CT[0]);
        R(6, 10, 28, 14, CT[2]);
        R(7, 10, 12, 7, CT[3]); R(21, 10, 12, 7, CT[3]);
        R(8, 10, 10, 2, CT[4]); R(22, 10, 10, 2, CT[4]);
        R(3, 17, 5, 6, CT[3]); R(4, 17, 3, 2, CT[4]);
        R(32, 17, 5, 6, CT[2]); R(33, 17, 3, 2, CT[3]);
        R(7, 18, 26, 5, CT[3]); R(19, 17, 2, 6, CT[1]);
        for (var st = 9; st <= 29; st += 4) R(st, 21, 2, 1, CT[0]);
        R(6, 24, 5, 2, CT[2]); R(29, 24, 5, 2, CT[2]);
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still() || (e && e.k)) return;
      /* Tiny cozy sparkles twinkling on the Green Room star sectional cushions */
      var sp = ((now / 640) | 0) % 3;
      var sx = COUCH_STARS[sp];
      g.fillStyle = '#F4FFE8';
      g.fillRect(fx + sx * S, fy - 18 * S, 2 * S, S);
      g.fillRect(fx + sx * S, fy - 19 * S, S, 3 * S);
    }
  };

  PROP.cloche = {
    w: 28, h: 26, ax: 14, ay: 23,
    paint: function (R) {
      blob(R, 14, 22, 12, 3, '#08050C');
      /* Green Room chilled chrome serving counter (Ref #5!) */
      R(2, 11, 24, 12, '#34484C');
      R(3, 12, 22, 10, '#628286');
      R(3, 12, 22, 2, '#92B2B4');
      R(13, 17, 2, 4, '#A4C8C6'); R(12, 18, 4, 2, '#A4C8C6');
      /* Gleaming silver serving platter & domed cloche (Ref #5!) */
      R(5, 11, 18, 4, '#6A848A');
      R(6, 11, 16, 2, '#B6CCD0');
      R(7, 6, 14, 6, '#7E98A0');
      R(8, 4, 12, 7, '#A8C0C4');
      R(9, 4, 5, 5, '#D8E8EA');
      R(10, 5, 2, 3, '#FFFFFF');
      /* Top cloche loop handle */
      R(12, 2, 4, 2, '#8CA4AA'); R(13, 2, 2, 1, '#E6F2F4');
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      /* Delicate fragrant steam wisps curling up from beneath the silver cloche */
      for (var si = 0; si < 3; si++) {
        var u = ((now / 1500 + si / 3) % 1);
        var sy = fy - (14 + Math.round(u * 12)) * S;
        var sx = fx + (-4 + si * 4 + Math.round(Math.sin(u * 6 + si) * 2)) * S;
        g.globalAlpha = 0.45 * (1 - u);
        g.fillStyle = '#EEFAF6';
        g.fillRect(sx, sy, (u > 0.5 ? 2 : 1) * S, 2 * S);
      }
      /* Traveling chrome highlight glint on the silver dome */
      g.globalAlpha = 0.85;
      if ((((now / 800) | 0) % 4) === 0) {
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx - 2 * S, fy - 18 * S, 2 * S, 2 * S);
      }
      g.globalAlpha = 1;
    }
  };

  PROP.counter = {
    w: 26, h: 24, ax: 13, ay: 21,
    paint: function (R) {
      blob(R, 13, 20, 11, 3, '#08050C');
      /* Green Room star-embossed chrome dressing sink counter (Ref #5!) */
      R(2, 8, 22, 13, '#304448');
      R(3, 9, 20, 11, '#5D7E84');
      R(3, 9, 20, 2, '#94B4B8');
      /* Recessed basin lip */
      R(6, 11, 14, 3, '#446066'); R(7, 11, 12, 1, '#84A6AC');
      /* Embossed silver star on cabinet front (Ref #5!) */
      R(12, 15, 2, 4, '#B0D0CE'); R(11, 16, 4, 2, '#B0D0CE');
      /* Curved retro twin faucets on top */
      R(11, 5, 4, 4, '#7E9EA4'); R(12, 5, 2, 2, '#C8DCE0');
      R(8, 4, 3, 2, '#96B6BC'); R(15, 4, 3, 2, '#96B6BC');
      R(7, 5, 1, 2, '#C8DCE0'); R(18, 5, 1, 2, '#C8DCE0');
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      /* "the tap only pours static": monochrome TV-snow sparks dripping out of faucets into basin (<= 2 Hz) */
      var k = (e && e.k) || 0;
      var st = ((now / 520) | 0) + k * 3;
      var step = st % 5;
      var side = (st % 10) < 5 ? -6 : 5;
      if (step < 3) {
        g.fillStyle = (step === 1) ? '#FFFFFF' : (step === 0) ? '#788494' : '#141820';
        g.fillRect(fx + side * S, fy - (14 - step * 2) * S, S, 2 * S);
      } else if (step === 3) {
        /* tiny static snow pop in basin */
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx + (side - 1) * S, fy - 9 * S, S, S);
        g.fillStyle = '#141820';
        g.fillRect(fx + (side + 1) * S, fy - 9 * S, S, S);
      }
    }
  };

  PROP.buzzer = {
    w: 16, h: 20, ax: 8, ay: 18,
    light: { r: 30, col: '#F04848', glow: 0.16 },
    paint: function (R) {
      blob(R, 8, 17, 5, 2, '#08050C');
      /* Red studio wall buzzer/slot box on short stanchion (Ref #6!) */
      R(6, 12, 4, 6, ST[1]); R(7, 12, 2, 5, ST[3]);
      R(2, 2, 12, 11, '#220810');
      R(3, 3, 10, 9, CR[2]);
      R(3, 3, 10, 2, CR[4]);
      /* Dark center buzzer slot + bright amber jewel above (Ref #6!) */
      R(5, 6, 6, 4, '#14050C');
      R(7, 4, 2, 2, '#FFE078');
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var on = (((now / 650) | 0) + ((e && e.x) || 0)) & 1;
      g.fillStyle = on ? '#FFF8B8' : '#C86A28';
      g.fillRect(fx - S, fy - 14 * S, 2 * S, 2 * S);
    }
  };

  PROP.phone = {
    w: 20, h: 26, ax: 10, ay: 23,
    paint: function (R) {
      blob(R, 10, 22, 7, 3, '#08050C');
      /* Dark round wooden stool (Ref #7!) */
      R(5, 13, 10, 3, '#1C1B1E'); R(6, 13, 8, 2, '#343238');
      R(6, 16, 2, 6, '#141316'); R(12, 16, 2, 6, '#141316');
      R(9, 16, 2, 5, '#26252B'); R(6, 19, 8, 1, '#26252B');
      /* Vintage black rotary telephone on the stool */
      R(6, 8, 8, 5, '#0C0C10'); R(7, 8, 6, 4, '#22222A');
      /* Pale rotary dial ring */
      R(8, 9, 4, 3, '#889098'); R(9, 10, 2, 1, '#141418');
      /* Cradle prongs (empty — handset is on the floor!) */
      R(7, 6, 1, 2, '#4A4C54'); R(12, 6, 1, 2, '#4A4C54');
      /* Curly cord trailing down to the handset resting on the sage tiles (Ref #7!) */
      R(14, 11, 1, 3, '#1C1E22'); R(15, 14, 1, 4, '#1C1E22'); R(14, 18, 2, 3, '#1C1E22');
      R(13, 15, 1, 2, '#0A0B0D'); R(15, 19, 1, 2, '#0A0B0D'); /* coiled cord grime shadow */
      R(11, 21, 7, 3, '#0E0E12'); R(12, 21, 5, 2, '#2A2C34');
      R(13, 22, 3, 1, '#4A4E5A');
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      /* Occasional eerie faint static hum tick from the off-hook earpiece */
      var p = (((now / 900) | 0) + ((e && e.x) || 0)) % 5;
      if (p === 0) {
        g.globalAlpha = 0.5; g.fillStyle = '#98C4B4';
        g.fillRect(fx + 2 * S, fy - 3 * S, 2 * S, S);
        g.globalAlpha = 1;
      }
    }
  };

  PROP.camera = {
    w: 22, h: 26, ax: 11, ay: 23,
    paint: function (R, e) {
      var flip = !!(e && e.k);
      blob(R, 11, 22, 8, 2, '#08050C');
      /* Studio wheeled tripod legs */
      R(9, 13, 4, 5, ST[1]);
      R(5, 18, 2, 4, ST[2]); R(10, 17, 2, 5, ST[2]); R(15, 18, 2, 4, ST[2]);
      /* Camera housing + twin film reels */
      R(5, 6, 12, 8, ST[0]); R(6, 7, 10, 6, ST[2]); R(6, 7, 10, 1, ST[4]);
      R(6, 2, 4, 4, ST[1]); R(7, 3, 2, 2, ST[3]);
      R(12, 2, 4, 4, ST[1]); R(13, 3, 2, 2, ST[3]);
      /* Matte box lens pointing right (k=0) or left (k=1) */
      if (flip) {
        R(2, 7, 3, 6, ST[1]); R(1, 8, 2, 4, '#5CD4E4');
      } else {
        R(17, 7, 3, 6, ST[1]); R(19, 8, 2, 4, '#5CD4E4');
      }
      /* Red ON-AIR tally housing */
      R(10, 5, 2, 2, CR[2]);
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var on = (((now / 500) | 0) + ((e && e.k) || 0)) & 1;
      g.fillStyle = on ? '#FF4858' : '#4A1018';
      g.fillRect(fx - S, fy - 18 * S, 2 * S, 2 * S);
    }
  };

  PROP.cable = {
    w: 26, h: 14, ax: 13, ay: 10,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      /* Sinuous coiled multi-strand broadcast cable snakes crossing diagonally */
      for (var ci = 0; ci < 22; ci++) {
        var cy = 6 + Math.round(Math.sin((ci + k * 5) * 0.34) * 2.5);
        R(2 + ci, cy + 1, 2, 2, '#0A0910');
        R(2 + ci, cy, 2, 2, '#222636');
        if ((ci & 3) === 0) R(2 + ci, cy, 1, 1, '#3D445E');
      }
      for (var cj = 2; cj < 20; cj++) {
        var cy2 = 8 + Math.round(Math.cos((cj + k * 3) * 0.38) * 2);
        R(2 + cj, cy2 + 1, 2, 1, '#08070E');
        R(2 + cj, cy2, 2, 1, '#2D3248');
      }
      /* Bright crossed gaffer-tape X strips pinning cables to stage floor */
      var tc = k ? '#44B8C4' : '#E0B83C';
      var th = k ? '#90F2FA' : '#FFF098';
      R(9, 4, 2, 2, tc); R(11, 6, 2, 2, th); R(13, 8, 2, 2, tc);
      R(13, 4, 2, 2, tc); R(9, 8, 2, 2, tc);
      R(18, 5, 2, 4, k ? '#E0B83C' : '#44B8C4');
    }
  };

  PROP.giant_tv = {
    w: 56, h: 62, ax: 26, ay: 58,
    light: { r: 68, col: '#5474F4', glow: 0.2 },
    paint: function (R, e, g?) {
      var k = (e && e.k) || 0;
      blob(R, 26, 58, 23, 4, '#04050C');
      /* Chunky dark cobalt-blue VCR deck tucked underneath the CRT (Ref #4!) */
      R(10, 48, 32, 11, CB[0]);
      R(11, 49, 30, 9, CB[2]);
      R(11, 49, 30, 2, CB[4]);
      if (k === 2) {
        /* k=2: missing VCR slot cover + gaping cavity + exposed reel + thick power cable snaking right into void */
        R(13, 51, 18, 5, '#03040A');
        R(16, 52, 3, 3, '#1C2444'); R(25, 52, 3, 3, '#1C2444');
        R(14, 56, 7, 2, CB[3]); /* dangling broken flap */
        R(41, 55, 8, 2, '#0A0D1C'); R(42, 55, 7, 1, '#26368A');
        R(47, 56, 6, 2, '#0A0D1C'); R(48, 56, 5, 1, '#3A52D8');
        R(51, 57, 5, 2, '#0A0D1C'); R(52, 57, 4, 1, '#26368A');
      } else {
        R(14, 52, 16, 3, '#070916');
        R(15, 53, 14, 1, CB[3]);
        R(33, 52, 5, 3, '#0A0D1C');
        R(35, 53, 2, 1, k === 1 ? '#58F088' : '#E84858');
        if (k === 0) {
          /* k=0 intact VCR timecode micro-dots */
          R(16, 50, 2, 1, '#7CE8A8'); R(19, 50, 2, 1, '#7CE8A8');
        }
      }
      R(12, 57, 4, 2, CB[0]); R(36, 57, 4, 2, CB[0]);
      /* Colossal monolithic royal-cobalt CRT television casing (Ref #4!) */
      R(1, 2, 50, 47, CB[0]);
      R(2, 3, 48, 45, CB[2]);
      R(3, 3, 46, 2, CB[4]);
      R(2, 4, 3, 43, CB[3]);
      R(47, 4, 3, 43, CB[1]);
      R(3, 46, 46, 2, CB[1]);
      R(5, 5, 42, 35, CB[3]);
      R(6, 6, 40, 33, CB[1]);
      /* Colossal pitch-black recessed CRT glass tube + 0.12 reflection of the green void & tree (item #34!) */
      R(7, 7, 38, 31, '#03040A');
      if (g) {
        g.globalAlpha = 0.12;
        R(7, 7, 38, 16, '#1C3626');   /* dark upper void sky reflection */
        R(7, 23, 38, 15, '#B4E4B4');  /* mint lower void ground reflection */
        var rtx = k === 0 ? 14 : k === 1 ? 26 : 34; /* 6px tree at different x on each screen */
        R(rtx + 2, 21, 2, 3, '#2C5E3E');
        R(rtx, 17, 6, 4, '#2C5E3E'); R(rtx + 1, 16, 4, 2, '#4A8C5E');
        g.globalAlpha = 1;
      }
      R(8, 8, 12, 1, '#243884');
      R(8, 8, 1, 11, '#243884');
      R(9, 9, 4, 1, '#3A52D8');
      if (k === 1) {
        /* k=1: cracked upper-right CRT glass fracture lines */
        R(38, 7, 2, 2, '#6280FF'); R(36, 9, 2, 2, '#4C6AE0');
        R(34, 11, 2, 3, '#3A52D8'); R(36, 12, 3, 1, '#6280FF');
        R(32, 14, 2, 3, '#2E44B8'); R(39, 10, 4, 1, '#4C6AE0');
        R(30, 17, 2, 2, '#243694');
      }
      /* Bottom control bezel */
      for (var vx = 8; vx <= 18; vx += 2) R(vx, 42, 1, 3, CB[0]);
      R(35, 42, 3, 2, CB[4]); R(39, 42, 3, 2, CB[4]); R(43, 42, 3, 2, CB[4]);
      R(35, 44, 3, 1, CB[0]); R(39, 44, 3, 1, CB[0]); R(43, 44, 3, 1, CB[0]);
      R(29, 43, 2, 1, k === 0 ? '#5CF094' : '#78B4FF');
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var tick = (now / 480) | 0;
      var blink = ((tick + k) & 1);
      /* Eerie CRT scanline hum gliding slowly down the pitch-black giant tube glass */
      var sl = (tick * 2 + k * 9) % 29;
      g.globalAlpha = 0.16; g.fillStyle = '#6280FF';
      g.fillRect(fx - 19 * S, fy - (51 - sl) * S, 38 * S, 2 * S);
      g.globalAlpha = 0.08; g.fillStyle = '#98FFC0';
      g.fillRect(fx - 19 * S, fy - (51 - ((sl + 13) % 29)) * S, 38 * S, S);
      if (k === 1 && (((now / 425) | 0) % 8 === 0)) {
        /* Rare ~3.4s 1-beat ghostly pale-blue Tenna-grin & static band flicker on cracked monolith! */
        g.globalAlpha = 0.42; g.fillStyle = '#6C94FF';
        g.fillRect(fx - 19 * S, fy - 37 * S, 38 * S, 3 * S);
        g.globalAlpha = 0.65; g.fillStyle = '#C8DEFF';
        g.fillRect(fx - 11 * S, fy - 33 * S, 22 * S, 5 * S);
        g.fillStyle = '#0A1028';
        for (var gx2 = -9; gx2 <= 9; gx2 += 4) g.fillRect(fx + gx2 * S, fy - 33 * S, S, 5 * S);
      }
      g.globalAlpha = 0.55;
      for (var gi = 0; gi < 2; gi++) {
        var gx = ((hash(k * 5 + gi, tick, 441) * 32) | 0);
        var gy = ((hash(k * 5 + gi, tick, 442) * 26) | 0);
        g.fillStyle = (gi === 0) ? '#8CF8A4' : '#78A4FF';
        g.fillRect(fx - (18 - gx) * S, fy - (50 - gy) * S, (2 + (gi & 1) * 2) * S, S);
      }
      g.globalAlpha = 1;
      g.fillStyle = blink ? '#98FFC0' : '#285840';
      g.fillRect(fx + 3 * S, fy - 15 * S, 2 * S, S);
      if (k !== 2) {
        g.fillStyle = blink ? '#38202A' : '#FF5464';
        g.fillRect(fx + 9 * S, fy - 5 * S, 2 * S, S);
      }
    }
  };

  PROP.tennacutout = {
    w: 20, h: 32, ax: 10, ay: 29,
    paint: function (R) {
      blob(R, 10, 28, 7, 2, '#08050C');
      /* Cardboard easel rear leg peeking right */
      R(14, 20, 2, 9, '#6C5438'); R(13, 27, 4, 2, '#4A3824');
      /* Flat dark-blue cardboard Tenna silhouette cutout (Stage C) */
      R(5, 2, 1, 5, '#4A6298'); R(13, 2, 1, 5, '#4A6298'); /* rabbit ears */
      R(3, 6, 13, 10, '#141C38'); R(4, 7, 11, 8, '#243464');
      R(4, 7, 11, 1, '#5878C0');
      /* Slightly off-register cyan-white grin printed on cardboard */
      R(6, 11, 8, 3, '#DCEAFF'); R(7, 11, 1, 3, '#141C38'); R(10, 11, 1, 3, '#141C38'); R(12, 11, 1, 3, '#141C38');
      R(5, 16, 9, 12, '#1A2446'); R(6, 16, 7, 11, '#263668');
      R(8, 17, 3, 2, '#D84058'); /* printed bowtie */
      R(6, 27, 3, 2, '#10162E'); R(10, 27, 3, 2, '#10162E');
    }
  };

  PROP.baffle = {
    w: 22, h: 30, ax: 11, ay: 27,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 11, 26, 9, 2, '#08050C');
      /* Studio acoustic sound-baffle panel in walnut/brass frame with crimson velvet wedges */
      R(4, 23, 2, 5, DK[1]); R(16, 23, 2, 5, DK[0]);
      R(2, 26, 5, 2, GD[2]); R(15, 26, 5, 2, GD[1]);
      R(3, 3, 16, 21, '#241418');
      R(4, 4, 14, 19, DK[2]); R(4, 4, 14, 1, GD[3]);
      R(5, 5, 12, 17, '#581224');
      for (var by = 6; by <= 19; by += 3) {
        R(6, by, 10, 2, k ? '#8A1C34' : '#78182E');
        R(6, by, 10, 1, k ? '#B4304C' : '#9E243E');
      }
      R(10, 2, 2, 2, GD[3]); /* brass finial */
    }
  };

  PROP.pianobench = {
    w: 24, h: 16, ax: 12, ay: 14,
    paint: function (R) {
      blob(R, 12, 13, 10, 2, '#08050C');
      /* Tufted crimson-velvet & ebony recital bench */
      R(4, 9, 2, 5, '#140E1C'); R(18, 9, 2, 5, '#0E0A14');
      R(3, 5, 18, 5, '#140E1C');
      R(4, 4, 16, 4, CR[2]); R(5, 4, 14, 2, CR[3]); R(6, 4, 12, 1, CR[4]);
      R(7, 6, 1, 1, CR[0]); R(12, 6, 1, 1, CR[0]); R(16, 6, 1, 1, CR[0]);
      R(4, 8, 16, 1, GD[3]); /* brass trim strip */
    }
  };

  PROP.bookstack = {
    w: 18, h: 20, ax: 9, ay: 18,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 9, 17, 7, 2, '#08050C');
      var cnt = k === 0 ? 5 : k === 1 ? 4 : 3;
      for (var bi = 0; bi < cnt; bi++) {
        var bx = 3 + ((bi === cnt - 1 && k !== 1) ? 1 : (bi & 1) ? -1 : 0);
        var by = 14 - bi * 3;
        R(bx, by, 12, 3, '#260810');
        R(bx + 1, by, 10, 2, CR[2]); R(bx + 1, by, 10, 1, CR[3]);
        R(bx + 3, by, 2, 2, GD[3]); R(bx + 8, by, 1, 2, GD[4]); /* identical gold bands of THE BOOK */
        R(bx + 11, by + 1, 1, 2, '#E8DFC8'); /* page block */
      }
    }
  };

  PROP.micstand = {
    w: 16, h: 28, ax: 8, ay: 25,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 8, 24, 5, 2, '#08050C');
      /* Heavy weighted circular cast-iron studio base & chrome pole */
      R(4, 22, 8, 3, ST[0]); R(5, 22, 6, 2, ST[2]); R(5, 22, 3, 1, ST[4]);
      R(7, 8, 2, 15, ST[2]); R(7, 8, 1, 14, ST[4]);
      /* Vintage silver broadcast ribbon mic head angled gently */
      var mx = k ? 5 : 7;
      R(mx, 3, 5, 6, ST[1]); R(mx + 1, 3, 3, 5, '#B8C4D4'); R(mx + 1, 4, 3, 1, '#FFFFFF');
      R(mx + 1, 6, 3, 1, ST[2]);
      /* Small crimson studio flag on stem */
      R(6, 10, 4, 2, CR[2]); R(7, 10, 2, 1, GD[4]);
    }
  };

  PROP.cuecard = {
    w: 22, h: 28, ax: 11, ay: 25,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 11, 24, 8, 2, '#08050C');
      /* Backstage wooden studio easel */
      R(6, 16, 2, 9, DK[1]); R(14, 16, 2, 9, DK[0]); R(10, 17, 2, 7, DK[2]);
      R(4, 16, 14, 2, DK[3]);
      /* Oversized hand-lettered white cue card */
      R(4, 3, 14, 13, '#1A161E'); R(5, 4, 12, 11, '#EFE8D4'); R(5, 4, 12, 2, '#FFFDF2');
      /* Bold marker cue text lines (red exclamation or gold underline) */
      R(7, 6, 8, 2, k ? CR[2] : '#1E1A28');
      R(6, 9, 10, 1, '#3A3446');
      R(7, 11, 7, 1, k ? CR[3] : GD[2]);
      R(7, 13, 6, 1, k ? CR[2] : '#5A5266');
    }
  };

  PROP.fern = {
    w: 22, h: 28, ax: 11, ay: 25,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 11, 24, 7, 2, '#08050C');
      /* Retro studio planter pot with gold rim */
      R(6, 17, 10, 8, '#3C2224'); R(7, 17, 8, 7, k ? '#5A3236' : '#3C5E58');
      R(5, 16, 12, 2, GD[2]); R(6, 16, 10, 1, GD[4]);
      /* Lush layered studio palm fronds (hue-shifted green-mint) */
      blob(R, 11, 11, 7, 5, '#1D4238');
      blob(R, 10, 10, 6, 4, '#2E6A52');
      R(4, 8, 5, 2, '#3E8A64'); R(13, 7, 5, 2, '#2E6A52');
      R(7, 5, 7, 3, '#52A876'); R(8, 4, 4, 2, '#86D49A');
      R(5, 12, 3, 2, '#4A986E'); R(14, 11, 4, 2, '#3A7C5A');
    }
  };

  PROP.monitor_wedge = {
    w: 20, h: 14, ax: 10, ay: 11,
    paint: function (R, e) {
      var flip = !!(e && e.k);
      blob(R, 10, 10, 8, 2, '#08050C');
      /* Angled dark-steel stage floor monitor speaker */
      R(3, 4, 14, 7, ST[0]); R(4, 4, 12, 6, ST[1]); R(4, 4, 12, 1, ST[3]);
      /* Perforated speaker mesh grille */
      R(5, 6, 10, 4, '#0B0D14');
      for (var gx = 6; gx <= 13; gx += 2) { R(gx, 6, 1, 3, '#222836'); }
      /* Tiny power indicator LED on corner */
      R(flip ? 4 : 15, 5, 1, 1, flip ? '#66F0A8' : '#72B8FF');
    }
  };

  PROP.aframe = {
    w: 18, h: 20, ax: 9, ay: 18,
    paint: function (R) {
      blob(R, 9, 17, 7, 2, '#090C0E');
      /* Splayed hinged rear side-profile leg */
      R(13, 6, 2, 12, '#6E5418'); R(14, 15, 2, 3, '#4A3810');
      /* Crisp folded yellow-and-black industrial hazard A-frame */
      R(3, 3, 11, 15, '#181A1C');
      R(4, 4, 9, 12, '#D8A832'); R(4, 4, 3, 12, '#F4D45C');
      /* Diagonal yellow/black hazard trim top & bottom */
      R(4, 4, 2, 2, '#181A1C'); R(8, 4, 2, 2, '#181A1C'); R(12, 4, 1, 2, '#181A1C');
      R(5, 14, 2, 2, '#181A1C'); R(9, 14, 2, 2, '#181A1C');
      /* Bold dark arrow pointing DOWN and OUTWARD at the room, not at the machines (item #48!) */
      R(9, 7, 2, 2, '#1A181C'); R(8, 8, 2, 2, '#1A181C'); R(7, 9, 2, 2, '#1A181C'); R(6, 10, 2, 2, '#1A181C');
      R(5, 9, 1, 4, '#C82834'); R(5, 12, 4, 1, '#C82834'); R(6, 11, 2, 1, '#E03642'); /* downward-outward arrowhead */
      /* Front splayed feet + tiny wet reflection glint beneath */
      R(3, 16, 2, 2, '#181A1C'); R(11, 16, 2, 2, '#181A1C');
      R(5, 18, 6, 1, '#5A4A1C');
    }
  };

  PROP.coin = {
    w: 16, h: 12, ax: 8, ay: 7,
    paint: function (R) {
      /* 9px painted trompe-l'oeil gold coin with shadow cast WRONGLY toward top-left light + 4 fingernail scratches (item #48!) */
      R(2, 2, 9, 5, '#121216'); R(3, 1, 7, 7, '#121216'); /* wrong top-left painted drop shadow! */
      R(4, 4, 9, 5, '#9E6E1C'); R(5, 3, 7, 7, '#B88424');
      R(5, 4, 7, 5, '#E8BE4A'); R(6, 5, 5, 3, '#F6DA78');
      /* Painted-on white specular streak */
      R(6, 4, 3, 1, '#FFFFFF'); R(6, 5, 1, 1, '#FFF4C0');
      /* 4 pale fingernail-scratch pixels around the rim where people tried to pry it up */
      R(3, 8, 1, 1, '#8A9096'); R(4, 10, 1, 1, '#7C8288'); R(13, 4, 1, 1, '#8A9096'); R(12, 10, 1, 1, '#7C8288');
      /* Tiny stray drop of gold paint spattered off to the right */
      R(14, 7, 2, 1, '#E8BE4A');
    }
  };

  PROP.foldchair = {
    w: 22, h: 26, ax: 11, ay: 23,
    paint: function (R) {
      /* Long dark sodium-tinted shadow cast left away from machines */
      blob(R, 9, 22, 9, 3, '#080C0E');
      /* Angled tubular steel X-legs */
      R(6, 14, 2, 9, ST[1]); R(14, 14, 2, 9, ST[2]);
      R(8, 17, 6, 1, ST[2]); R(9, 15, 2, 8, ST[0]); R(12, 16, 2, 7, ST[1]);
      /* Contoured dull-slate steel seat & backrest catching warm sodium edge on right */
      R(5, 12, 12, 4, ST[0]); R(6, 12, 10, 3, ST[2]); R(13, 12, 3, 3, '#726A54');
      R(5, 4, 11, 8, ST[0]); R(6, 5, 9, 6, ST[2]);
      R(6, 5, 9, 1, ST[4]); R(13, 5, 2, 6, '#84785C'); /* warm sodium edge rim */
      R(5, 11, 2, 3, ST[2]); R(14, 11, 2, 3, ST[3]);
    }
  };

  PROP.trashbit = {
    w: 16, h: 12, ax: 8, ay: 9,
    paint: function (R) {
      /* Crushed unlabeled silver can + torn golden foil wrapper on tile floor */
      blob(R, 6, 8, 4, 2, '#080C0E');
      R(3, 5, 6, 4, '#56626A'); R(4, 5, 4, 3, '#98A8B2'); R(5, 5, 2, 1, '#DCE8F0');
      R(5, 7, 2, 1, '#3A444C'); /* crushed waist crease */
      R(10, 7, 5, 3, '#6A4E16'); R(11, 6, 4, 3, '#D8A838'); R(12, 6, 2, 1, '#FFE684');
    }
  };

  PROP.hpanel = {
    w: 14, h: 24, ax: 7, ay: 22,
    light: { r: 28, col: '#5BDBE8', glow: 0.14 },
    paint: function (R, e) {
      blob(R, 7, 21, 4, 2, '#090C0E');
      R(6, 11, 2, 11, ST[2]); R(5, 20, 4, 2, ST[1]);
      R(2, 3, 10, 9, ST[1]); R(3, 4, 8, 7, ST[2]); R(3, 4, 8, 1, ST[4]);
      /* dark readout screen with row of dashes */
      R(4, 5, 6, 3, '#0B1214'); R(5, 6, 1, 1, '#58A89A'); R(7, 6, 1, 1, '#58A89A'); R(9, 6, 1, 1, '#58A89A');
      /* resting LED housing + secondary telemetry pip */
      R(5, 9, 2, 1, '#26383A');
      R(8, 9, 2, 1, e && e.secret ? '#5A3832' : '#263038');
      if (e && e.secret) {
        /* scratched tally marks under the grime on the second panel ("one, then two, then nothing") */
        R(3, 11, 1, 1, '#8C98A0'); R(5, 11, 1, 1, '#8C98A0'); R(7, 11, 1, 1, '#8C98A0');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var sec = !!(e && e.secret);
      var t1 = ((now / 500) | 0);
      var on = (t1 + (sec ? 1 : 0)) & 1;
      g.fillStyle = on ? '#66F0E0' : '#182A2C';
      g.fillRect(fx - 2 * S, fy - 13 * S, 2 * S, S);
      /* Out-of-step secondary telemetry LED & quiet dash cursor scan (<= 1 Hz) */
      var t2 = t1 >> 1;
      var on2 = (t2 + (sec ? 1 : 0)) % 3 === 0;
      g.fillStyle = on2 ? (sec ? '#FF8A64' : '#E8C864') : '#221C1A';
      g.fillRect(fx + S, fy - 13 * S, 2 * S, S);
      var cur = (t1 + (sec ? 2 : 0)) % 3;
      g.fillStyle = '#9CF8EC';
      g.fillRect(fx + (-2 + cur * 2) * S, fy - 16 * S, S, S);
    }
  };

  /* ── H3 trip grotto props ───────────────────────────────────────── */
  var SHROOM_CAP = [
    ['#481858', '#8C2A8E', '#D852B8', '#FF9AE2'],
    ['#541A3C', '#9E3268', '#E0649A', '#FFB4D0'],
    ['#261A5E', '#4C36A6', '#846CE8', '#C6B8FF'],
    ['#14304C', '#24628A', '#44A2C4', '#98E8F4']
  ];
  PROP.bigshroom = {
    w: 28, h: 38, ax: 14, ay: 35,
    light: { r: 46, col: '#D87AE8', glow: 0.18 },
    paint: function (R, e, g?) {
      var k = (e && e.k) || 0;
      blob(R, 14, 34, 10, 3, '#08040E');
      R(7, 33, 4, 1, '#7A648E'); R(17, 33, 4, 1, '#68547A');
      if (k === 0) {
        /* k=0 (5,3): towering stately bulbous dome LEANING 2px right toward center (item #52!) */
        R(10, 24, 8, 11, '#7E6A90'); R(11, 24, 6, 11, '#B8A4CC'); R(11, 24, 2, 10, '#E4D8F2');
        R(12, 16, 8, 9, '#7E6A90'); R(13, 16, 6, 9, '#B8A4CC'); R(13, 16, 2, 8, '#E4D8F2');
        /* Hanging ruffled veil skirt shifted 2px */
        R(10, 21, 12, 3, '#C4AED8'); R(11, 23, 3, 2, '#9A84B0'); R(18, 23, 3, 2, '#9A84B0'); R(14, 23, 4, 3, '#E4D8F2');
        /* Glowing warm-pink underside gills shifted 2px */
        blob(R, 16, 16, 10, 3, '#883476');
        for (var g0 = 8; g0 <= 24; g0 += 2) R(g0, 15, 1, 3, '#F8A0D0');
        /* Bulbous towering iridescent cap leaning 2px right */
        blob(R, 16, 10, 11, 7, '#641B72');
        blob(R, 15, 8, 9, 6, '#C83EAC');
        blob(R, 14, 6, 6, 4, '#A4EA5C');
        blob(R, 19, 9, 4, 3, '#4ED8E0');
        R(11, 5, 4, 2, '#E4FF98'); R(20, 8, 3, 2, '#A4FFF8'); R(9, 11, 3, 2, '#FF9AE2');
      } else if (k === 1) {
        /* k=1 (13,3): visibly curved stalk leaning LEFT toward pot (9,5), exposing lush soft-pink radial gills! */
        R(13, 25, 7, 10, '#8A769A'); R(14, 25, 4, 10, '#C2B0D4'); R(14, 25, 2, 9, '#E2D6EE');
        R(11, 19, 7, 8, '#8A769A'); R(12, 19, 4, 8, '#C2B0D4'); R(12, 19, 2, 7, '#E2D6EE');
        R(9, 15, 6, 6, '#A894BC'); R(10, 15, 3, 5, '#D8CAE6');
        /* Tilted cap angling left toward (9,5) */
        blob(R, 12, 11, 11, 6, '#5A1B40');
        blob(R, 12, 9, 10, 5, '#C44482');
        blob(R, 10, 7, 6, 3, '#F07CB0');
        R(7, 6, 4, 2, '#FFC4DE'); R(16, 9, 3, 2, '#FFA4C8');
        /* Prominent lush soft-pink radial underside gills exposed to viewer! */
        blob(R, 11, 15, 9, 4, '#C46890');
        blob(R, 11, 15, 8, 3, '#F6A8C8');
        for (var g1 = 4; g1 <= 17; g1 += 2) R(g1, 13, 1, 4, '#FFD6E8');
        R(7, 15, 7, 1, '#FFFFFF');
      } else if (k === 2) {
        /* k=2 (5,8): wide scalloped parasol cap shadowing an expressive deadpan unblinking spore-face! */
        R(9, 16, 10, 19, '#7E6C90'); R(10, 16, 8, 19, '#BDB0D0'); R(10, 16, 3, 18, '#DFD4EC');
        /* Wide scalloped umbrella cap */
        blob(R, 14, 11, 13, 6, '#281C62');
        blob(R, 14, 9, 12, 5, '#523CB2');
        blob(R, 13, 7, 8, 3, '#8872EC');
        /* Scalloped lower umbrella brim */
        for (var sc = 2; sc <= 22; sc += 4) { R(sc, 14, 3, 2, '#3C2886'); R(sc + 1, 13, 2, 1, '#A694FF'); }
        R(7, 7, 4, 2, '#D4C8FF'); R(17, 9, 3, 2, '#B8AAFF');
        /* Expressive deadpan wide-eyed unblinking spore-face staring straight ahead */
        R(10, 20, 3, 3, '#160E24'); R(11, 21, 1, 1, '#E6DCFF'); /* left staring eye */
        R(15, 20, 3, 3, '#160E24'); R(16, 21, 1, 1, '#E6DCFF'); /* right staring eye */
        R(11, 26, 6, 1, '#1A1026'); /* deadpan serene line mouth */
      } else {
        /* k=3 (13,8): drooping deep-indigo/teal cluster half in shadow + TWO baby caps sprouting off curved base */
        R(11, 16, 7, 19, '#4A5272'); R(11, 16, 3, 18, '#8EA0BC'); R(15, 16, 3, 18, '#282E46');
        /* Drooping wet indigo-teal cap (left lit wet teal, right deep shadow) */
        blob(R, 14, 12, 10, 6, '#0E1C34');
        blob(R, 12, 10, 8, 5, '#246088');
        blob(R, 10, 8, 5, 3, '#4CA8CA');
        R(7, 8, 3, 2, '#9CF0FA'); R(16, 11, 5, 5, '#10203A'); /* shadow half */
        R(5, 14, 4, 3, '#1E4E6E'); R(19, 14, 4, 3, '#0B162C'); /* drooping rims */
        /* Baby cap 1 sprouting left off curved base */
        R(5, 29, 3, 6, '#7C8CA8'); R(6, 29, 1, 5, '#B2C4DC');
        R(2, 26, 8, 4, '#1B4666'); R(3, 25, 6, 3, '#449EC0'); R(4, 25, 2, 1, '#9CF0FA');
        /* Baby cap 2 sprouting right off curved base */
        R(20, 30, 3, 5, '#3E4864');
        R(18, 28, 7, 3, '#10203A'); R(19, 27, 5, 2, '#24587A'); R(20, 27, 2, 1, '#6AC6DE');
        /* Bake a crisp 0.4 dark shadow over k=3's right half ("half in shadow", item #52!) */
        if (g) {
          g.globalAlpha = 0.4;
          R(14, 6, 11, 29, '#040610');
          g.globalAlpha = 1;
        }
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0, P = SHROOM_CAP[k & 3];
      var beat = (((now / 620) | 0) + k) % 4;
      /* Gently breathing luminescent cap shimmer */
      if (beat === 0 || beat === 1) {
        g.globalAlpha = beat === 0 ? 0.85 : 0.4;
        g.fillStyle = k === 0 ? '#E4FF98' : k === 1 ? '#FFD6E8' : P[3];
        g.fillRect(fx - 5 * S, fy - (30 + (beat === 0 ? 1 : 0)) * S, 8 * S, S);
        g.globalAlpha = 0.36;
        g.fillRect(fx - 7 * S, fy - 20 * S, 12 * S, S);
        g.globalAlpha = 1;
      }
      if (k === 3) {
        /* Slow 1px shimmering dew-drop beading off k=3's right cap rim every ~1.6s (uses /800 safely!) */
        var dTick = ((now / 800) | 0) % 4;
        if (dTick === 0 || dTick === 1) {
          g.fillStyle = dTick === 0 ? '#E4FCFF' : '#8CE8F8';
          g.fillRect(fx + 8 * S, fy - (19 - dTick * 4) * S, S, 2 * S);
        }
      }
    }
  };

  PROP.tinyshroom = {
    w: 16, h: 16, ax: 8, ay: 13,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      if (k === 1) {
        /* k=1 (11,7): distinct dark rich circular soil ring + tiny twin sprout bud! */
        blob(R, 8, 12, 7, 3, '#07030C');
        blob(R, 8, 12, 5, 2, '#1A0E26');
        R(7, 7, 2, 6, '#C8BAD8'); R(4, 4, 8, 4, '#A6469A'); R(5, 3, 6, 2, '#EC80D4');
        /* Tiny twin sprout bud growing right beside it */
        R(11, 10, 1, 3, '#B8A8CA'); R(10, 9, 3, 2, '#D86AC0'); R(11, 8, 1, 1, '#FFB4EC');
      } else if (k === 2) {
        /* k=2 (3,5): sharply curved stalk bent hard LEFT toward west wall, listening! */
        blob(R, 9, 12, 5, 2, '#08040E');
        R(9, 9, 2, 4, '#B8A8CA'); R(7, 7, 3, 3, '#C8BAD8'); R(5, 6, 3, 2, '#DCD0E8');
        R(2, 3, 5, 6, '#963A8C'); R(3, 3, 4, 4, '#E878CE'); R(4, 3, 2, 2, '#FFC0F0');
      } else if (k === 3) {
        /* k=3 (16,9 — secret!): tilted umbrella cap revealing glowing cyan-lavender spiral spore-print sigil on soil! */
        blob(R, 8, 12, 6, 3, '#08040E');
        /* Glowing cyan-lavender spiral spore-print sigil stamped on soil beneath gills */
        R(6, 11, 5, 1, '#66F0E0'); R(10, 12, 1, 2, '#66F0E0'); R(7, 13, 3, 1, '#C8A8FF'); R(7, 12, 2, 1, '#A4FFF8');
        R(8, 6, 2, 6, '#C8BAD8'); R(3, 3, 10, 4, '#4E30A2'); R(4, 2, 8, 3, '#987CF4');
        R(5, 2, 4, 1, '#D2C4FF'); R(6, 5, 4, 1, '#66F0E0');
      } else {
        /* k=0 (7,7): rose cap with prominent 3x2 luminous lime-green stain blotch */
        blob(R, 8, 12, 5, 2, '#08040E');
        R(7, 7, 2, 6, '#C8BAD8'); R(3, 4, 10, 4, '#B24296'); R(4, 3, 8, 3, '#F082D4');
        R(8, 3, 3, 2, '#78F47A'); R(9, 3, 2, 1, '#C8FFC4'); /* prominent lime-green stain! */
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var on = (((now / 840) | 0) + k) % 3 === 0;
      if (on) {
        g.fillStyle = k === 3 ? '#96FFF6' : k === 0 ? '#A8FF9E' : '#FFC4F2';
        if (k === 3) g.fillRect(fx - S, fy - S, 3 * S, S);
        else g.fillRect(fx - 2 * S, fy - 9 * S, 3 * S, S);
      }
    }
  };

  PROP.spoon = {
    w: 18, h: 18, ax: 9, ay: 15,
    paint: function (R, e) {
      var rightSide = !!(e && e.k === 1);
      if (rightSide) {
        /* Right of pot (11,4): angled silver soup ladle pointing LEFT-DOWN toward pot (9,5) */
        R(3, 7, 6, 4, '#5A6A7C'); R(4, 7, 5, 3, '#B8CBE0'); R(4, 7, 3, 2, '#F4FAFF');
        R(8, 7, 3, 2, '#9CB0C4'); R(10, 6, 3, 2, '#C8DAE8'); R(12, 5, 3, 2, '#E4F0FA'); R(14, 4, 2, 2, '#FFFFFF');
      } else {
        /* Left of pot (7,4): angled silver soup ladle pointing RIGHT-DOWN toward pot (9,5) */
        R(9, 7, 6, 4, '#5A6A7C'); R(9, 7, 5, 3, '#B8CBE0'); R(11, 7, 3, 2, '#F4FAFF');
        R(7, 7, 3, 2, '#9CB0C4'); R(5, 6, 3, 2, '#C8DAE8'); R(3, 5, 3, 2, '#E4F0FA'); R(2, 4, 2, 2, '#FFFFFF');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var st = ((now / 620) | 0) + (k ? 2 : 0);
      var bob = (st % 4 === 1) ? 2 : ((st & 1) ? 1 : 0);
      var gl = st % 4;
      /* Traveling silver specular glint along angled levitating soup ladle */
      g.fillStyle = '#FFFFFF';
      var gx = k ? (-4 + gl * 2) : (3 - gl * 2);
      g.fillRect(fx + gx * S, fy - (9 + bob) * S, 2 * S, S);
    }
  };

  /* ══ PRIZE NPCS & VENDING MACHINES (NPCART) ══════════════════════ */
  var NPCART: any = {};

  /* ── h2 vending machine (32x50, exact olive/teal/sodium contract) ─ */
  NPCART.vending = {
    w: 32, h: 50, ax: 16, ay: 48,
    paint: function (R, e?) {
      var off = punches() >= 6;
      var vid = (e && e.v) || '';
      /* base shadow + olive metal cabinet body */
      R(2, 47, 28, 3, '#090C0C');
      R(2, 2, 28, 45, '#3A4636');
      R(2, 2, 28, 2, '#4E5C48');               /* top lip */
      /* desaturated teal left stile & frame */
      R(2, 4, 3, 42, '#2A403C');
      R(2, 4, 1, 42, '#3B5650');
      /* top sodium light tube housing */
      R(5, 0, 22, 3, '#1C221E');
      R(6, 1, 20, 2, off ? '#1A140C' : '#E0A04A');
      /* glass display window (left side, x=5..19, y=5..25) */
      R(5, 5, 15, 21, '#101818');
      R(6, 6, 13, 19, '#1B2828');
      /* dusty bottles & snacks behind glass (preserves (6,10)=#6B7A6E & (9,15)=#D8E8C0) */
      R(6, 9, 3, 5, '#6B7A6E'); R(7, 8, 1, 1, '#8A9C8E');
      if (vid === 'vend_a') {
        /* "DEEZ NUTZ": bright golden-ochre & crimson crinkly snack bags */
        R(10, 9, 4, 5, '#C8303C'); R(11, 9, 2, 3, '#F26868'); R(11, 10, 2, 1, '#FFE478');
        R(15, 9, 4, 5, '#D8A230'); R(16, 9, 2, 3, '#FFE070'); R(16, 11, 2, 1, '#C8303C');
        R(6, 16, 4, 4, '#C8303C'); R(7, 16, 2, 2, '#F46E6E');
        R(11, 16, 4, 4, '#E0AC34'); R(12, 16, 2, 2, '#FFF098');
        R(16, 16, 3, 4, '#C8303C'); R(16, 17, 2, 1, '#FFE478');
      } else if (vid === 'vend_b') {
        /* Can with no label: stark rows of uncanny blank brushed-silver aluminum cylinders */
        R(11, 9, 3, 5, '#8A98A2'); R(12, 9, 1, 5, '#D8E4EC');
        R(15, 9, 3, 5, '#7E8C96'); R(16, 9, 1, 5, '#C8D6E0');
        R(6, 16, 3, 4, '#8A98A2'); R(7, 16, 1, 4, '#D8E4EC');
        R(11, 16, 3, 4, '#92A0AA'); R(12, 16, 1, 4, '#E6F0F8');
        R(15, 16, 3, 4, '#82909A'); R(16, 16, 1, 4, '#D0DCE4');
      } else if (vid === 'vend_c') {
        /* "HOLD ME": plump pale-lavender & soft-cream pillowy packets */
        R(10, 9, 4, 5, '#B896D8'); R(11, 9, 2, 3, '#EFE2FA');
        R(15, 9, 4, 5, '#DFC6EC'); R(16, 9, 2, 3, '#FFF4FF');
        R(6, 16, 4, 4, '#B896D8'); R(7, 16, 2, 2, '#EAD6F8');
        R(11, 16, 4, 4, '#E8D8F4'); R(12, 16, 2, 2, '#FFFFFF');
        R(16, 16, 3, 4, '#C4A8DE'); R(16, 16, 2, 2, '#F2E6FA');
      } else {
        R(11, 9, 3, 5, '#5E6E64'); R(12, 8, 1, 1, '#7E8E84');
        R(15, 10, 3, 4, '#7E6454');
        R(6, 16, 4, 4, '#8A4848');
        R(11, 16, 4, 4, '#4E6E8A');
        R(16, 16, 3, 4, '#8A7A48');
      }
      R(6, 14, 13, 1, '#2D3C3A'); R(6, 20, 13, 1, '#2D3C3A');
      /* cracked glass highlight (preserves (9,15)=#D8E8C0) */
      R(8, 14, 2, 1, '#D8E8C0'); R(9, 15, 1, 2, '#D8E8C0'); R(10, 17, 2, 1, '#9CB08E');
      /* right control panel + keypad + coin slot (note: (22,20) stays olive #3A4636) */
      R(21, 7, 7, 10, '#242E24');
      R(22, 8, 5, 3, off ? '#1A140C' : '#58826E');
      R(22, 12, 2, 1, '#6C7C68'); R(25, 12, 2, 1, '#6C7C68');
      R(22, 14, 2, 1, '#6C7C68'); R(25, 14, 2, 1, '#B85242');
      R(22, 23, 5, 4, '#242E24'); R(24, 24, 1, 2, '#0D120D');
      /* dispenser flap chute */
      R(5, 33, 16, 9, '#18201A'); R(6, 34, 14, 7, '#0D120E'); R(6, 34, 14, 2, '#2B362C');
      /* green-on-black mould bloom at lower-left seam (preserves (2,28)=#4A6B35, (3,28)=#141A10) */
      R(2, 28, 1, 3, '#4A6B35'); R(3, 28, 2, 2, '#141A10'); R(2, 31, 2, 1, '#344E24');
      /* rust streak running down the right edge (preserves (29,12)=#7A3A22) */
      R(29, 8, 1, 18, '#7A3A22'); R(28, 14, 1, 9, '#5A2A18');
      /* glass specular streaks, spiral coils, price tags, side vent */
      R(6, 6, 2, 1, '#3B5450'); R(6, 7, 1, 2, '#3B5450');
      R(7, 22, 2, 2, vid === 'vend_a' ? '#C89834' : vid === 'vend_b' ? '#8E9CA6' : vid === 'vend_c' ? '#C4A8DE' : '#5E6E64');
      R(11, 22, 2, 2, vid === 'vend_a' ? '#C8343E' : vid === 'vend_b' ? '#92A0AA' : vid === 'vend_c' ? '#DFC6EC' : '#6A5848');
      R(15, 22, 3, 2, vid === 'vend_a' ? '#E0AC38' : vid === 'vend_b' ? '#7E8C96' : vid === 'vend_c' ? '#B896D8' : '#4A6258');
      R(6, 15, 3, 1, '#B8B090'); R(11, 15, 3, 1, '#B8B090'); R(15, 15, 3, 1, '#B8B090');
      R(22, 28, 5, 1, '#263024'); R(22, 30, 5, 1, '#263024'); R(22, 32, 5, 1, '#263024');
      R(23, 35, 3, 4, '#18201A'); R(24, 36, 1, 2, '#0D120E');
      /* Unmistakable per-machine storytelling wear & cabinet accents (strictly avoiding all 9 fixes140 contract pixels! item #46) */
      if (vid === 'vend_a') {
        /* Red side stripe x=27..28, y=30..44 + 2 sticker blocks x=4..6, y=36..40 + header plate & kick scuffs */
        R(27, 30, 2, 15, '#B82C34'); R(27, 30, 1, 15, '#E24A52');
        R(4, 36, 3, 2, '#FFE068'); R(4, 39, 3, 2, '#5CC8E0');
        R(6, 27, 14, 5, '#5E181E'); R(7, 28, 6, 3, '#C8303C'); R(13, 28, 6, 3, '#E8B23A');
        R(8, 29, 4, 1, '#FFF4C8'); R(14, 29, 4, 1, '#5E181E');
        R(6, 42, 4, 2, '#1A2218'); R(12, 43, 6, 2, '#182016'); R(15, 42, 3, 1, '#263024');
      } else if (vid === 'vend_b') {
        /* Cyan marquee y=3..4, x=13..28 + 3px dent shade at (24,38) + taped marquee & knuckle dent */
        R(13, 3, 16, 2, '#349AA8'); R(14, 3, 14, 1, '#7CEAF4');
        R(24, 38, 3, 2, '#1E261E'); R(25, 38, 2, 1, '#586652');
        R(6, 27, 14, 5, '#121518'); R(7, 28, 12, 3, '#22282E'); R(6, 29, 14, 1, '#101216');
        R(23, 21, 4, 2, '#222A20'); R(24, 21, 2, 1, '#546450');
        R(22, 41, 4, 1, '#586654'); R(24, 42, 3, 1, '#263024');
      } else if (vid === 'vend_c') {
        /* 1px light glass crack x=14..20, y=18..26 (misses (9,15)!) + black-and-yellow hazard tape y=33, x=12..26 */
        R(14, 18, 1, 1, '#D8E8D4'); R(15, 19, 1, 1, '#D8E8D4'); R(16, 20, 1, 1, '#B4CCB4');
        R(17, 21, 1, 1, '#D8E8D4'); R(18, 22, 1, 2, '#D8E8D4'); R(19, 24, 1, 1, '#B4CCB4'); R(20, 25, 1, 2, '#D8E8D4');
        for (var txC = 12; txC < 26; txC += 2) {
          R(txC, 33, 2, 2, ((txC >> 1) & 1) ? '#141618' : '#E8C438');
        }
        R(22, 24, 6, 4, '#F4B4CC'); R(22, 24, 2, 2, '#FFE0EC'); R(23, 26, 4, 1, '#9E5A78');
        R(11, 36, 2, 2, '#F2D0E6'); R(14, 36, 2, 2, '#F2D0E6'); R(12, 37, 3, 2, '#E2B4D8'); R(13, 39, 1, 1, '#E2B4D8');
        R(27, 36, 2, 6, '#5A2A18'); R(28, 39, 1, 4, '#7A3A22');
        R(22, 47, 8, 3, '#10181C'); R(24, 48, 5, 1, '#263A42');
      }
      /* cabinet feet */
      R(4, 46, 4, 2, '#181E18'); R(24, 46, 4, 2, '#181E18');
    },
    anim: function (g, fx, fy, S, now) {
      if (still() || punches() >= 6) return;
      var dim = ((now / 200) | 0) & 1;
      g.fillStyle = dim ? '#1A140C' : '#E0A04A';
      g.fillRect(fx - 10 * S, fy - 47 * S, 20 * S, 2 * S);
    },
    light: function () {
      if (punches() >= 6) return { r: 16, col: '#E0A04A', glow: 0.05 };
      return { r: 66, col: '#E0A04A', glow: 0.24 };
    }
  };

  /* ── the nine prize exhibits (NPCART.prize0 .. NPCART.prize8) ───── */
  /* 0: Z — a participation certificate, unsigned */
  NPCART.prize0 = {
    w: 24, h: 30, ax: 12, ay: 27,
    light: { r: 44, col: '#F6E090', glow: 0.16 },
    paint: function (R) {
      blob(R, 12, 26, 9, 3, '#08050C');
      /* Studio tripod display easel */
      R(7, 17, 2, 10, '#3C2820'); R(15, 17, 2, 10, '#2C1C18'); R(11, 18, 2, 8, '#4E3428');
      R(5, 17, 14, 2, '#5E4030');
      /* Gold-framed unsigned participation certificate */
      R(4, 3, 16, 15, GD[1]); R(5, 4, 14, 13, GD[3]);
      R(6, 5, 12, 11, '#EFE6CE'); R(6, 5, 12, 2, '#FFF9E8');
      /* Header lines + ONE scribbled first letter on the signature line */
      R(8, 7, 8, 1, '#6C5E50'); R(9, 9, 6, 1, '#988878');
      R(7, 12, 1, 2, '#1A1C28'); R(8, 13, 1, 1, '#1A1C28'); /* abandoned first letter */
      R(10, 13, 6, 1, '#C8BCA4');
      /* Crimson ribbon seal */
      R(14, 12, 3, 3, CR[2]); R(15, 12, 1, 2, CR[4]); R(15, 15, 1, 2, CR[3]);
    }
  };

  /* 1: C– — a chair, facing a wall */
  NPCART.prize1 = {
    w: 22, h: 26, ax: 11, ay: 23,
    light: { r: 38, col: '#D8A4F0', glow: 0.14 },
    paint: function (R) {
      blob(R, 11, 22, 8, 3, '#08050C');
      /* Wooden legs visible from behind */
      R(5, 17, 2, 6, '#36221C'); R(15, 17, 2, 6, '#261612');
      /* Cozy plush armchair turned AWAY from the viewer, facing north wall */
      R(3, 5, 16, 14, '#180B1E');
      R(4, 6, 14, 12, CT[2]);
      R(4, 6, 14, 3, CT[4]);
      R(4, 9, 4, 9, CT[3]);
      R(14, 9, 4, 9, CT[1]);
      /* Tufted upholstery buttons on the chair's back */
      R(8, 10, 1, 1, CT[0]); R(13, 10, 1, 1, CT[0]);
      R(8, 14, 1, 1, CT[0]); R(13, 14, 1, 1, CT[0]);
      R(3, 12, 2, 6, CT[3]); R(17, 12, 2, 6, CT[1]);
    }
  };

  /* 2: C — a vending machine with one button and no slot */
  NPCART.prize2 = {
    w: 24, h: 34, ax: 12, ay: 31,
    light: { r: 44, col: '#F26A68', glow: 0.16 },
    paint: function (R) {
      blob(R, 12, 30, 9, 3, '#08050C');
      /* Chunky retro crimson & chrome studio vending cabinet */
      R(3, 3, 18, 28, '#280810');
      R(4, 4, 16, 26, CR[2]);
      R(4, 4, 16, 2, CR[4]);
      R(4, 6, 3, 24, CR[3]);
      /* Chrome header marquee */
      R(5, 6, 14, 4, ST[1]); R(6, 7, 12, 2, '#D8E4EE');
      /* Completely smooth blank front panel — NO coin slot, NO chute */
      R(6, 12, 12, 15, CR[1]); R(7, 13, 10, 13, CR[2]);
      /* ONE giant decisive glowing amber button dead center */
      R(9, 16, 6, 6, '#3A180A');
      R(10, 17, 4, 4, '#E89C28');
      R(10, 17, 3, 2, '#FFF098');
      /* Stubby chrome feet */
      R(5, 30, 3, 2, ST[2]); R(16, 30, 3, 2, ST[2]);
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var pulse = ((now / 720) | 0) & 1;
      g.globalAlpha = pulse ? 0.34 : 0.14;
      g.fillStyle = '#FFE478';
      g.fillRect(fx - 3 * S, fy - 15 * S, 6 * S, 6 * S);
      g.globalAlpha = 1;
      if (pulse) {
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx - 2 * S, fy - 14 * S, 2 * S, S);
      }
    }
  };

  /* 3: B– — a fish tank with no water */
  NPCART.prize3 = {
    w: 26, h: 28, ax: 13, ay: 25,
    light: { r: 46, col: '#6CE0EC', glow: 0.18 },
    paint: function (R) {
      blob(R, 13, 24, 10, 3, '#08050C');
      /* Dark studio aquarium stand */
      R(4, 16, 18, 9, '#12101A'); R(5, 17, 16, 7, ST[1]); R(5, 17, 16, 1, ST[3]);
      /* Dry empty glass tank frame (transparent dark air inside, NO water!) */
      R(3, 4, 20, 13, '#263844');
      R(4, 5, 18, 11, '#121620');
      /* Crisp diagonal glass highlights proving it is completely dry */
      R(5, 6, 2, 5, '#68A6B8'); R(7, 6, 1, 2, '#A8DCE8');
      /* Dry gravel + tiny plastic castle */
      R(4, 14, 18, 2, '#6A5A4A'); R(6, 14, 3, 1, '#988672'); R(14, 14, 4, 1, '#988672');
      R(16, 11, 4, 3, '#546070'); R(16, 10, 1, 1, '#78889C'); R(19, 10, 1, 1, '#78889C');
      /* Two orange-gold fish calmly floating in dry air */
      R(7, 9, 4, 2, '#F08832'); R(6, 9, 1, 2, '#D06020'); R(10, 9, 1, 1, '#FFF0A8');
      R(12, 11, 3, 2, '#F4A43C'); R(15, 11, 1, 2, '#D86C24');
      /* Top aquarium light hood */
      R(3, 3, 20, 2, ST[2]); R(6, 4, 14, 1, '#8CF0F8');
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      /* Both orange fish gently drift 2-3px horizontally in dry air + puff a 1px white dry-air bubble! */
      var st = (now / 520) | 0;
      var ph = st % 4;
      var d1 = ph === 0 ? -1 : ph === 1 ? 1 : ph === 2 ? 2 : 0;
      var d2 = ph === 0 ? 1 : ph === 1 ? 0 : ph === 2 ? -2 : -1;
      /* Clear interior dry-air fish lane cleanly (preserving dry gravel/castle & glass shine) */
      g.fillStyle = '#121620';
      g.fillRect(fx - 8 * S, fy - 17 * S, 11 * S, 6 * S);
      g.fillStyle = '#68A6B8';
      g.fillRect(fx - 8 * S, fy - 17 * S, 2 * S, 3 * S);
      /* Top fish drifting right */
      var f1x = -6 + d1, f1y = -16 - (ph & 1);
      g.fillStyle = '#D06020'; g.fillRect(fx + (f1x - 1) * S, fy + f1y * S, S, 2 * S);
      g.fillStyle = '#F08832'; g.fillRect(fx + f1x * S, fy + f1y * S, 4 * S, 2 * S);
      g.fillStyle = '#FFF0A8'; g.fillRect(fx + (f1x + 3) * S, fy + f1y * S, S, S);
      /* Bottom fish drifting opposite */
      var f2x = -1 + d2, f2y = -14 + ((ph + 1) & 1);
      g.fillStyle = '#F4A43C'; g.fillRect(fx + f2x * S, fy + f2y * S, 3 * S, 2 * S);
      g.fillStyle = '#D86C24'; g.fillRect(fx + (f2x + 3) * S, fy + f2y * S, S, 2 * S);
      /* Tiny 1px white dry-air bubble rising from top fish */
      g.fillStyle = '#FFFFFF';
      g.fillRect(fx + (f1x + 4) * S, fy + (f1y - 1 - (ph % 3)) * S, S, S);
    }
  };

  /* 4: B — a poster of a much better room */
  NPCART.prize4 = {
    w: 26, h: 32, ax: 13, ay: 29,
    light: { r: 48, col: '#F6DF98', glow: 0.18 },
    paint: function (R) {
      blob(R, 13, 28, 10, 3, '#08050C');
      /* Ornate studio display frame on a pedestal */
      R(8, 23, 10, 6, '#1E1420'); R(9, 23, 8, 4, GD[1]);
      R(3, 2, 20, 22, GD[1]); R(4, 3, 18, 20, GD[3]); R(4, 3, 18, 1, GD[4]);
      /* Inside the poster: a dazzling grand ballroom with a golden chandelier! */
      R(5, 4, 16, 18, '#1B3A4C');
      R(5, 4, 16, 10, '#285C6E');
      R(5, 14, 16, 8, '#7A4236'); R(7, 16, 12, 6, '#B86248');
      /* Tiny sparkling golden chandelier in the poster */
      R(12, 4, 2, 3, GD[3]);
      R(9, 7, 8, 2, GD[4]); R(8, 6, 2, 2, '#FFFCE0'); R(16, 6, 2, 2, '#FFFCE0');
      R(11, 9, 4, 2, '#FFFCE0'); R(12, 11, 2, 1, GD[3]);
      /* Arched turquoise ballroom windows */
      R(6, 7, 2, 6, '#6CE4E8'); R(18, 7, 2, 6, '#6CE4E8');
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      /* Luxurious twinkling chandelier sparkles inside the poster of a much better room (<= 2 Hz) */
      var tw = ((now / 520) | 0) % 3;
      g.globalAlpha = 0.28; g.fillStyle = '#FFFCE0';
      g.fillRect(fx - 5 * S, fy - 24 * S, 10 * S, 7 * S);
      g.globalAlpha = 1;
      g.fillStyle = '#FFFFFF';
      if (tw === 0) {
        g.fillRect(fx - 5 * S, fy - 23 * S, 2 * S, S);
        g.fillRect(fx + 3 * S, fy - 22 * S, 2 * S, S);
      } else if (tw === 1) {
        g.fillRect(fx - S, fy - 20 * S, 2 * S, 2 * S);
        g.fillRect(fx - 7 * S, fy - 21 * S, S, 2 * S);
      } else {
        g.fillRect(fx - 4 * S, fy - 22 * S, S, S);
        g.fillRect(fx + 4 * S, fy - 23 * S, S, 2 * S);
        g.fillRect(fx + 5 * S, fy - 20 * S, S, 2 * S);
      }
    }
  };

  /* 5: A– — a piano with three keys */
  NPCART.prize5 = {
    w: 28, h: 30, ax: 14, ay: 27,
    light: { r: 44, col: '#DCE8F8', glow: 0.16 },
    paint: function (R) {
      blob(R, 14, 26, 11, 3, '#08050C');
      /* Glossy ebony & plum upright studio piano cabinet */
      R(3, 4, 22, 23, '#0E0A14');
      R(4, 5, 20, 21, '#20182C');
      R(4, 5, 20, 2, '#4A3A62');
      R(4, 7, 3, 19, '#322644');
      /* Sheet music stand with a single middle-C note */
      R(9, 7, 10, 6, '#EDE4CE'); R(10, 9, 8, 1, '#3A3240'); R(13, 10, 2, 2, '#14101C');
      /* Keyboard shelf holding EXACTLY THREE oversized ivory keys (middle C x3!) */
      R(3, 14, 22, 6, '#140E1C');
      R(5, 15, 5, 4, '#F4F0E4'); R(11, 15, 6, 4, '#FFFFFF'); R(18, 15, 5, 4, '#F4F0E4');
      R(5, 18, 5, 1, '#C4BCAE'); R(11, 18, 6, 1, '#D4CCBE'); R(18, 18, 5, 1, '#C4BCAE');
      /* Single brass pedal */
      R(13, 24, 2, 2, GD[3]);
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      /* Single slow golden middle-C eighth-note floating above the three-key keyboard (<= 1.5 Hz) */
      var st = ((now / 700) | 0) % 5;
      var ny = 20 + st * 2;
      var nx = (st & 1) ? 1 : 0;
      g.globalAlpha = st === 4 ? 0.35 : 0.9;
      g.fillStyle = '#FFE680';
      g.fillRect(fx + (nx - 1) * S, fy - ny * S, 2 * S, 2 * S);       /* notehead */
      g.fillRect(fx + (nx + 1) * S, fy - (ny + 3) * S, S, 4 * S);    /* stem */
      g.fillStyle = '#FFF8C8';
      g.fillRect(fx + (nx + 2) * S, fy - (ny + 3) * S, 2 * S, S);    /* eighth flag */
      g.globalAlpha = 1;
    }
  };

  /* 6: A — a shelf of books, all the same book */
  NPCART.prize6 = {
    w: 26, h: 34, ax: 13, ay: 31,
    light: { r: 42, col: '#D8B884', glow: 0.14 },
    paint: function (R) {
      blob(R, 13, 30, 10, 3, '#08050C');
      /* Tall dark-wood backstage bookcase */
      R(3, 2, 20, 29, '#18100E');
      R(4, 3, 18, 27, '#3C2820');
      R(4, 3, 18, 2, '#624436');
      /* Three shelves packed with IDENTICAL crimson-and-gold copies of THE BOOK */
      for (var sy = 6; sy <= 20; sy += 7) {
        R(5, sy, 16, 6, '#140C0A');
        for (var bx = 5; bx < 21; bx += 4) {
          R(bx, sy + 1, 3, 5, CR[2]);
          R(bx, sy + 1, 1, 5, CR[3]);
          R(bx, sy + 2, 3, 1, GD[3]); /* identical gold band on every spine */
          R(bx, sy + 4, 3, 1, GD[2]);
        }
        R(4, sy + 6, 18, 1, '#5A3E30');
      }
    }
  };

  /* 7: S — a very small door you cannot fit through */
  NPCART.prize7 = {
    w: 22, h: 26, ax: 11, ay: 23,
    light: { r: 44, col: '#F6E088', glow: 0.18 },
    paint: function (R) {
      blob(R, 11, 22, 8, 3, '#08050C');
      /* Stark spotlighted grey-plum wall slab holding an absurdly tiny door */
      R(4, 4, 14, 19, '#22242A');
      R(5, 5, 12, 17, '#3C404A');
      R(5, 5, 12, 2, '#585E6C');
      /* Tiny ornate arched wooden door (only 8x12px!) at bottom center */
      R(7, 11, 8, 12, '#1A100C');
      R(8, 12, 6, 11, '#683E28');
      R(8, 12, 2, 11, '#8A5638');
      R(9, 11, 4, 2, '#8A5638');
      /* Tiny bright golden keyhole glowing from the smaller door behind it */
      R(12, 17, 1, 2, '#FFF29C');
      R(12, 16, 1, 1, GD[4]);
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      /* Mysterious warm golden breathing glimmer pulsing out of the tiny keyhole (<= 1.5 Hz) */
      var ph = ((now / 740) | 0) % 3;
      g.globalAlpha = ph === 0 ? 0.55 : ph === 1 ? 0.3 : 0.14;
      g.fillStyle = '#FFE480';
      g.fillRect(fx, fy - 7 * S, 3 * S, 4 * S);
      g.globalAlpha = ph === 0 ? 0.25 : 0.12;
      g.fillRect(fx - S, fy - 2 * S, 5 * S, 3 * S);
      g.globalAlpha = 1;
      if (ph === 0) {
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx + S, fy - 6 * S, S, 2 * S);
      }
    }
  };

  /* 8: T — nothing at all, and a staircase down */
  NPCART.prize8 = {
    w: 26, h: 26, ax: 13, ay: 23,
    light: { r: 60, col: '#8CF09E', glow: 0.24 },
    paint: function (R) {
      /* Empty stark spotlighted exhibition plinth with eerie phosphor-green glitch shimmer (Ref #8!) */
      blob(R, 13, 22, 10, 3, '#0A1610');
      R(5, 16, 16, 7, '#14261C');
      R(6, 17, 14, 5, VG[2]);
      R(6, 17, 14, 1, VG[4]);
      /* Empty velvet display cushion holding... nothing at all */
      R(8, 14, 10, 3, CR[1]);
      R(9, 14, 8, 2, CR[3]);
      R(10, 14, 4, 1, CR[4]);
      /* Subtle floating phosphor-green glitch pixels above the empty cushion */
      R(10, 8, 6, 1, VG[3]);
      R(12, 5, 3, 2, VG[4]);
      R(8, 10, 2, 1, '#C8FAD0');
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var tick = (now / 500) | 0;
      var dy = tick & 1;
      g.fillStyle = '#C8FAD0';
      g.fillRect(fx - 2 * S, fy - (17 + dy) * S, 4 * S, S);
      g.fillStyle = '#7CE090';
      g.fillRect(fx + (dy ? 2 : -4) * S, fy - 14 * S, 2 * S, S);
    }
  };

  /* ── h3 truly enormous boiling soup pot (38x38, reactive to NEU.mushrooms()) ── */
  NPCART.pot = {
    w: 38, h: 38, ax: 19, ay: 33,
    light: function () {
      var ready = !!(NEU.mushrooms && NEU.mushrooms() >= 5);
      return { r: ready ? 96 : 74, col: ready ? '#FF9AE2' : '#D866B8', glow: ready ? 0.34 : 0.24 };
    },
    paint: function (R) {
      /* Carved ring of warm hearth stones cradling glowing embers beneath */
      blob(R, 19, 32, 16, 5, '#1A0818');
      R(9, 31, 20, 3, '#C84422'); R(12, 31, 14, 2, '#F8A644'); R(15, 31, 8, 1, '#FFE688');
      var hStones = [[4, 31], [8, 33], [14, 34], [21, 34], [27, 33], [31, 31]];
      for (var hi = 0; hi < hStones.length; hi++) {
        R(hStones[hi][0], hStones[hi][1], 4, 3, SN[1]); R(hStones[hi][0], hStones[hi][1], 3, 1, SN[3]);
      }
      /* Enormous richly shaded round cast-iron cauldron belly */
      blob(R, 19, 22, 15, 11, '#0E0C16');
      blob(R, 18, 21, 13, 9, '#1F1B2C');
      R(7, 15, 4, 12, '#3A3450'); R(8, 15, 2, 10, '#50486A'); /* top-left iron sheen */
      R(6, 19, 26, 2, '#14111E'); /* forged iron belly band */
      R(9, 19, 2, 2, '#625A7C'); R(18, 19, 2, 2, '#544C6C'); R(27, 19, 2, 2, '#3C3650'); /* rivets */
      /* Chunky forged iron side-rings */
      R(1, 15, 4, 6, '#2A2538'); R(2, 16, 2, 4, '#0C0814'); R(2, 15, 2, 1, '#585070');
      R(33, 15, 4, 6, '#181522'); R(34, 16, 2, 4, '#0C0814');
      /* Wide heavy iron rim + simmering iridescent broth */
      R(5, 10, 28, 6, '#2E2840'); R(6, 9, 26, 5, '#4A4262'); R(7, 9, 24, 1, '#70688E');
      R(7, 10, 24, 4, '#9C2886'); R(9, 10, 20, 3, '#EE5EC8');
      R(12, 11, 12, 2, '#FFAEEB'); R(16, 11, 5, 1, '#9CF8F0');
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var st = (now / 420) | 0;
      var mc = NEU.mushrooms ? Math.min(5, NEU.mushrooms()) : 0;
      /* Flickering warm embers inside hearth stone ring */
      g.fillStyle = (st & 1) ? '#FFE688' : '#E86830';
      g.fillRect(fx - 6 * S, fy - 2 * S, 12 * S, S);
      /* Swirling luminous broth ripples across the wide cauldron rim */
      g.fillStyle = '#FFE4F8';
      var b1x = -9 + ((st * 5) % 17);
      g.fillRect(fx + b1x * S, fy - 23 * S, 3 * S, S);
      g.fillStyle = '#9CF8F0';
      var b2x = -8 + (((st + 3) * 7) % 15);
      g.fillRect(fx + b2x * S, fy - 22 * S, 2 * S, S);
      /* Up to 5 tiny bobbing colored mushroom silhouettes floating inside the simmering soup! */
      for (var mi = 0; mi < mc; mi++) {
        var mx = -8 + mi * 4 + (((st + mi) & 1) ? 1 : 0);
        var my = 22 + (((st + mi * 2) & 1) ? 1 : 0);
        g.fillStyle = POT_MUSH_COLS[mi];
        g.fillRect(fx + mx * S, fy - (my + 1) * S, 3 * S, 2 * S);
        g.fillStyle = '#EFE6F8';
        g.fillRect(fx + (mx + 1) * S, fy - my * S, S, S);
      }
      /* Pot rim bubble pop at now / 700 right on the broth surface (item #52!) */
      var rimB = ((now / 700) | 0) % 3;
      if (rimB === 0) {
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx + (-5 + (st % 3) * 4) * S, fy - 24 * S, 2 * S, 2 * S);
      } else if (rimB === 1) {
        g.fillStyle = '#9CF8F0';
        g.fillRect(fx + (-6 + (st % 3) * 4) * S, fy - 24 * S, 4 * S, S);
      }
      /* Held-step curling iridescent steam ribbons rising above rim (zero Math.sin!) */
      var stStep = (now / 420) | 0;
      for (var i = 0; i < 4; i++) {
        var phS = (stStep + i * 2) & 7;
        var sy = 24 + phS * 2;
        var sx = -7 + i * 5 + POT_STEAM_DX[(phS + i) & 7];
        g.globalAlpha = 0.56 * (1 - phS / 8);
        g.fillStyle = POT_STEAM_COLS[i];
        g.fillRect(fx + sx * S, fy - sy * S, (phS > 4 ? 3 : 2) * S, 2 * S);
      }
      g.globalAlpha = 1;
    }
  };

  /* ── sprite caching helpers ─────────────────────────────────────── */
  function propSprite(e) {
    var p = PROP[e.v];
    if (!p) return null;
    var key = 'pz:p:' + e.v + (e.k ? ':' + e.k : '') + (e.secret ? ':s' : '');
    return sprite(key, p.w, p.h, p.ax, p.ay, function (R, g) { p.paint(R, e, g); });
  }
  function npcSprite(e) {
    var v = (e.look === 'vending' || /^vend_/.test(e.v)) ? 'vending' : e.v;
    var art = NPCART[v];
    if (!art) return null;
    var suffix = v === 'vending' ? (':' + (e.v || 'base') + (punches() >= 6 ? ':off' : ':on')) : '';
    return sprite('pz:n:' + v + suffix, art.w, art.h, art.ax, art.ay, function (R) { art.paint(R, e); });
  }
  function vendSlot(e) {
    if (e.v === 'vend_a') return 0;
    if (e.v === 'vend_b') return 1;
    if (e.v === 'vend_c') return 2;
    return -1;
  }

  /* ══ REGISTER ENGINE KINDS ═══════════════════════════════════════ */
  KK.kind('prizefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var fn = PAINT[e.v];
      if (!fn) return;
      var o = drawPaint(g, e, d, roomPaint(room, fn));
      if (ANIM[e.v] && !still()) ANIM[e.v](g, room, d, o);
    },
    drawPixi: function (root, e, d) {
      KK.all.prizefloor.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  KK.kind('prizeprop', {
    interactive: function (e) {
      return typeof e.run === 'function' || !!e.lines;
    },
    fire: function (e, sys) {
      if (e.secret && e.flag && NEU.save) {
        if (!NEU.save.flagged(e.flag)) {
          NEU.save.flag(e.flag, 1);
          if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small');
          if (NEU.save.flagged('secret_h1') && NEU.save.flagged('secret_h2') && NEU.save.flagged('secret_h3')) {
            NEU.save.flag('hall_secrets_all', 1);
          }
        }
      }
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire && sys && typeof sys.room === 'function') N.fire(e, sys);
      else if (e.lines && sys && sys.say) sys.say(e.lines, 'narr');
    },
    draw: function (g, e, d) {
      var p = PROP[e.v];
      if (!p) {
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
        return;
      }
      var dyOff = e.dy || 0;
      if (e.v === 'spoon') {
        var spStep = still() ? 0 : ((((d.now / 620) | 0) + (e.k ? 2 : 0)) % 4);
        var bob = spStep === 1 ? 2 : (spStep & 1) ? 1 : 0;
        /* Soft translucent lavender psychic-levitation aura underneath floating ladle */
        g.globalAlpha = 0.34; g.fillStyle = '#B878F8';
        g.fillRect(d.sx - 5 * d.S, d.sy - 3 * d.S, 10 * d.S, 3 * d.S);
        g.globalAlpha = 0.5; g.fillStyle = '#E8C4FF';
        g.fillRect(d.sx - 3 * d.S, d.sy - 2 * d.S, 6 * d.S, d.S);
        g.globalAlpha = 1;
        dyOff -= bob;
      }
      blit(g, propSprite(e), d, e.dx || 0, dyOff);
      if (p.anim) p.anim(g, d.sx, d.sy, d.S, d.now, e);
    },
    drawPixi: function (root, e, d) {
      KK.all.prizeprop.draw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e) {
      var p = PROP[e.v];
      if (!p || !p.light) return null;
      return typeof p.light === 'function' ? p.light(e) : { r: p.light.r, col: p.light.col, glow: p.light.glow };
    }
  });

  KK.kind('prizenpc', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire && sys && typeof sys.room === 'function') N.fire(e, sys);
      else if (e.lines && sys && sys.say) sys.say(e.lines, 'narr');
    },
    draw: function (g, e, d) {
      var isVend = e.look === 'vending' || /^vend_/.test(e.v);
      var art = NPCART[isVend ? 'vending' : e.v];
      if (!art) {
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 6 * d.S, d.sy - 12 * d.S, 12 * d.S, 12 * d.S);
        return;
      }
      var kick = 0, slot = isVend ? vendSlot(e) : -1;
      if (isVend && slot >= 0 && VP.slot === slot && !still()) {
        var age = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - VP.at;
        if (age >= 0 && age < 140) kick = (age < 70) ? -2 : 1;
      }
      blit(g, npcSprite(e), d, (e.dx || 0) + kick, e.dy || 0);
      if (isVend && slot >= 0) {
        /* 1 px bag slide per punch inside glass + drop animation */
        var slide = VP.slot === slot ? Math.min(5, VP.n) : 0;
        if (slide > 0 && punches() < 6) {
          q(g, d, -9 + kick, -34 + slide, 4, 4, '#D8A24A');
          q(g, d, -8 + kick, -33 + slide, 2, 1, '#FFF0B0');
        }
        if (VD.n === slot) {
          var dage = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - VD.at;
          var dropY = Math.min(18, (dage / 25) | 0);
          q(g, d, -6, -26 + dropY, 5, 5, '#E4B452');
          q(g, d, -5, -25 + dropY, 3, 2, '#FFF2C0');
        }
      }
      if (art.anim) art.anim(g, d.sx + kick * d.S, d.sy, d.S, d.now, e);
    },
    drawPixi: function (root, e, d) {
      KK.all.prizenpc.draw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e) {
      var isVend = e.look === 'vending' || /^vend_/.test(e.v);
      var art = NPCART[isVend ? 'vending' : e.v];
      if (!art || !art.light) return null;
      return typeof art.light === 'function' ? art.light(e) : { r: art.light.r, col: art.light.col, glow: art.light.glow };
    }
  });

  KK.kind('prizefx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var fn = PAINT[e.v];
      if (!fn) return;
      var bright = NEU.settings && NEU.settings.brighterDark;
      var base = e.v === 'g_hall' ? 0.38 : e.v === 'h1' ? 0.44 : e.v === 'h2' ? 0.34 : 0.32;
      var sa = bright ? base * 0.5 : base;
      if (A && A.drawShade && A.shadeFor) A.drawShade(g, e, d, A.shadeFor(room, sa, function () { return roomPaint(room, fn).lamps || []; }));
    },
    drawPixi: function (root, e, d) {
      KK.all.prizefx.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  /* ══ QUEST ITEM ICONS (16x16 for inventory.ts) ═══════════════════ */
  var QICON: any = {
    axe: function (R) {
      R(7, 4, 2, 11, '#5A3A24'); R(7, 4, 1, 10, '#8A5E3B');
      R(4, 2, 5, 5, '#6C788C'); R(3, 3, 2, 4, '#A4B4CC'); R(3, 3, 1, 3, '#DCE8F8');
    },
    photo: function (R) {
      R(2, 2, 12, 12, '#D8CFC0'); R(3, 3, 10, 8, '#3B4252');
      R(5, 6, 2, 4, '#9AA4B8'); R(9, 5, 2, 5, '#C4B6A4'); R(3, 9, 10, 2, '#242A36');
    },
    boss_key: function (R) {
      R(3, 2, 6, 5, '#D8D0C0'); R(4, 3, 4, 3, '#18141E');
      R(8, 6, 2, 7, '#E8E2D4'); R(10, 9, 3, 1, '#D8D0C0'); R(10, 11, 2, 1, '#D8D0C0');
    },
    dad_card: function (R) {
      R(2, 4, 12, 8, '#C8B89A'); R(3, 5, 10, 6, '#EAE2D0');
      R(4, 7, 6, 1, '#4A3C38'); R(4, 9, 4, 1, '#8A7868');
    },
    ketchup: function (R) {
      R(6, 2, 4, 2, '#D83840'); R(7, 1, 2, 1, '#F26A6A');
      R(5, 4, 6, 10, '#A8222C'); R(6, 4, 2, 9, '#DC3C46');
      R(6, 7, 4, 4, '#F0E8D4'); R(7, 8, 2, 2, '#C82C34');
    },
    pkg_misleading: function (R) {
      R(3, 4, 10, 9, '#7A5434'); R(4, 5, 8, 7, '#9E7048');
      R(7, 4, 2, 9, '#D84050'); R(3, 8, 10, 2, '#D84050'); R(6, 2, 4, 2, '#F26878');
    },
    fish: function (R) {
      R(4, 6, 8, 4, '#5A84A8'); R(5, 5, 6, 2, '#86B4D8'); R(2, 5, 2, 6, '#446888');
      R(10, 7, 1, 1, '#10141C');
    },
    ashes: function (R) {
      R(3, 10, 10, 3, '#4A4854'); R(5, 8, 6, 3, '#6E6C7A'); R(6, 7, 4, 2, '#9A98A8');
      R(8, 9, 1, 1, '#E87842');
    },
    a3_lucky_coin: function (R) {
      R(4, 3, 8, 10, '#8A5C1C'); R(5, 4, 6, 8, '#E4B84A'); R(6, 5, 2, 6, '#FFF0A0');
    },
    flying_chair: function (R) {
      R(5, 3, 2, 9, '#7A4E32'); R(5, 8, 6, 2, '#9A6842'); R(9, 10, 2, 3, '#623C24');
      R(2, 5, 3, 2, '#DCE8F8'); R(11, 5, 3, 2, '#DCE8F8');
    }
  };
  NEU.questIcon = function (canvas, item) {
    if (!canvas || !item || !QICON[item.id]) return false;
    canvas.width = 16; canvas.height = 16;
    var g = canvas.getContext('2d');
    if (!g) return false;
    g.clearRect(0, 0, 16, 16);
    QICON[item.id](pen(g));
    return true;
  };

  NEU.lookPrize = { NPCART: NPCART, PROP: PROP, PAINT: PAINT, ANIM: ANIM, pen: pen };
})();
