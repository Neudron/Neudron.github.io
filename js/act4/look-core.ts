/* look-core.ts — the art of the reactor hall (wing-core.ts, x_core_hall). Lane L4 owns it.
   A gothic machine cathedral built round a colossal circular shaft: near-black void, dark quiet
   bridge decks so bullets read, steel ribs & railings, root-like cables across the abyss, three
   core sockets that light up when filled, Draedon's empty chair high on the north wall, and a
   violet reactor in the center that beats like a heart. Whole art pixels only; no gradients/blur. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, G = NEU.gauntlet;
  if (!KK || !KK.kind) return;
  var T = 16;

  /* ── Palette (matches look-lab.ts / look-oldwing.ts gothic dark) ── */
  var VOID = '#05060B', D0 = '#07060C', D1 = '#0A0913', D2 = '#10111C', D3 = '#151624', D4 = '#1B1D2E';
  var S0 = '#1B2028', S1 = '#2A323E', S2 = '#414D5E', S3 = '#5F7188', S4 = '#8C9FB4', S5 = '#C3D0DB', BONE = '#EDE7DE';
  var V0 = '#1C163B', V1 = '#2C2358', V2 = '#5B46A8', V3 = '#9A7CFF', V4 = '#D9CCFF';
  var C0 = '#0D2E40', C1 = '#1C7A94', C2 = '#3BD0E2', C3 = '#D8FFFF';
  var R0 = '#3E1018', R1 = '#8E1F22', R2 = '#E0402E', R3 = '#FF6A4A';
  var A0 = '#3C2C12', A1 = '#96702A', A2 = '#E6C15A', A3 = '#FFF1B0';

  function reduced() {
    try {
      if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  function hash(a: number, b: number, s: number) {
    var h = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function mk(w: number, h: number) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function ctx(c: HTMLCanvasElement) { var g = c.getContext('2d'); if (g) g.imageSmoothingEnabled = false; return g; }
  function disc(R: any, cx: number, cy: number, rx: number, ry: number, c: string) {
    for (var y = -ry; y <= ry; y++) {
      var k = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))));
      R(cx - k, cy + y, k * 2 + 1, 1, c);
    }
  }
  function ring(R: any, cx: number, cy: number, rx: number, ry: number, thick: number, c: string) {
    var n = Math.max(48, Math.round(Math.max(rx, ry) * 3.5));
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2;
      R(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), thick, thick, c);
    }
  }
  function limb(R: any, x0: number, y0: number, x1: number, y1: number, w: number, c: string) {
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2));
    for (var i = 0; i <= n; i++) {
      R(Math.round(x0 + (x1 - x0) * i / n - w / 2), Math.round(y0 + (y1 - y0) * i / n - w / 2), w, w, c);
    }
  }
  function bezierCable(R: any, p0: number[], p1: number[], p2: number[], w: number, body: string, hi: string) {
    var steps = Math.max(24, Math.ceil(Math.hypot(p2[0] - p0[0], p2[1] - p0[1]) / 3));
    for (var i = 0; i <= steps; i++) {
      var u = i / steps, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), d = u * u;
      var px = Math.round(a * p0[0] + b * p1[0] + d * p2[0]);
      var py = Math.round(a * p0[1] + b * p1[1] + d * p2[1]);
      R(px - (w >> 1) - 1, py - (w >> 1) + 1, w + 2, w + 1, VOID);
      R(px - (w >> 1), py - (w >> 1), w, w, body);
      if (w >= 3) R(px - (w >> 1), py - (w >> 1), 1, 1, hi);
    }
  }

  function view(g: CanvasRenderingContext2D, e: any, d: any) {
    var S = d.S || 1;
    var ox = Math.round(d.sx - (e.x + 0.5) * T * S);
    var oy = Math.round(d.sy - (e.y + 1) * T * S);
    try { g.imageSmoothingEnabled = false; } catch (x) {}
    return {
      S: S,
      R: function (x: number, y: number, w: number, h: number, c: string) {
        if (w <= 0 || h <= 0) return;
        g.fillStyle = c;
        g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S);
      },
      I: function (cv: HTMLCanvasElement | null, x: number, y: number) {
        if (cv && cv.width) g.drawImage(cv, ox + Math.round(x) * S, oy + Math.round(y) * S, cv.width * S, cv.height * S);
      }
    };
  }

  /* ── Custom Machine Coats (24-40 px, real silhouettes, visible states) ─ */
  if (G && G.art) {
    var gLine = G.line, gDisc = G.disc;
    /* Heavy rail-mounted artillery mortar (Chamber 1: Hands) */
    G.art.core_cannon = {
      size: 38, n: 2, beat: 6,
      draw: function (R: any, a: number, st: string, f: number, tone: string) {
        var hot = st === 'aim' || st === 'fire';
        gDisc(R, 12, VOID, 0, 2); gDisc(R, 11, S0, 0, 1); gDisc(R, 9, S1);
        R(-8, -8, 12, 1, S4); R(-9, 6, 18, 2, S0);
        gLine(R, a, -6, 15, 7, VOID); gLine(R, a, -5, 14, 5, S2);
        gLine(R, a, -4, 12, 2, S4);
        /* breach vents and glowing muzzle */
        gLine(R, a, 12, 16, 5, hot ? (f ? BONE : tone) : S3);
        gDisc(R, 4, VOID); gDisc(R, 3, hot ? tone : V1);
        R(-1, -1, 2, 2, hot ? BONE : S4);
      }
    };
    /* Gothic tesla arc spire (Chamber 2: Hands) */
    G.art.core_tesla = {
      size: 36, n: 2, beat: 5, turn: false,
      draw: function (R: any, _a: number, st: string, f: number, tone: string) {
        var hot = st === 'aim' || st === 'fire';
        gDisc(R, 10, VOID, 0, 4); gDisc(R, 9, S0, 0, 3); gDisc(R, 7, S1, 0, 2);
        R(-5, -10, 10, 14, VOID); R(-4, -9, 8, 12, S2); R(-4, -9, 2, 12, S4);
        /* twin copper-steel coil rings */
        R(-8, -7, 16, 3, VOID); R(-7, -6, 14, 2, hot ? tone : A1); R(-7, -6, 14, 1, hot ? BONE : A2);
        R(-7, -1, 14, 3, VOID); R(-6, 0, 12, 2, hot ? tone : S3);
        /* crown sphere */
        gDisc(R, 5, VOID, 0, -12); gDisc(R, 4, hot ? tone : S3, 0, -12);
        R(-2, -14, 2, 2, BONE);
        if (hot) {
          var o = f ? 2 : -2;
          R(-11 + o, -14, 4, 1, C3); R(7 - o, -11, 4, 1, C3);
          R(-2, -17, 4, 1, BONE);
        }
      }
    };
    /* Twins-style armored prism lens (Chamber 3: Eyes) */
    G.art.core_lens = {
      size: 36, n: 2, beat: 6,
      draw: function (R: any, a: number, st: string, f: number, tone: string) {
        var hot = st === 'aim' || st === 'fire';
        gDisc(R, 12, VOID); gDisc(R, 11, S1); gDisc(R, 9, S2);
        R(-7, -9, 10, 2, S5); R(-8, 7, 16, 2, S0);
        /* aiming iris housing */
        var dx = Math.round(Math.cos(a) * 4), dy = Math.round(Math.sin(a) * 4);
        gDisc(R, 6, VOID, dx, dy); gDisc(R, 5, hot ? tone : S0, dx, dy);
        gDisc(R, 3, hot ? (f ? BONE : tone) : tone, dx + Math.round(Math.cos(a) * 2), dy + Math.round(Math.sin(a) * 2));
        R(dx - 1, dy - 1, 2, 2, BONE);
        /* armored wing plates */
        gLine(R, a + Math.PI, 7, 13, 4, S2); gLine(R, a + Math.PI, 7, 12, 2, S4);
      }
    };
    /* Reactor light-rotor emitter hub (Chamber 3: Steel) */
    G.art.core_rotor = {
      size: 38, n: 2, beat: 5, turn: false,
      draw: function (R: any, _a: number, st: string, f: number, tone: string) {
        var open = st === 'fire' || st === 'aim';
        var sp = open ? 3 : 0;
        gDisc(R, 13, VOID); gDisc(R, 12, S0);
        /* four armored petals that open when emitting */
        R(-11 - sp, -4, 7, 8, S2); R(-11 - sp, -4, 7, 1, S5);
        R(4 + sp, -4, 7, 8, S2);   R(4 + sp, -4, 7, 1, S5);
        R(-4, -11 - sp, 8, 7, S2); R(-4, -11 - sp, 8, 1, BONE);
        R(-4, 4 + sp, 8, 7, S2);   R(-4, 4 + sp, 8, 1, S4);
        gDisc(R, 6, VOID); gDisc(R, 5, open ? tone : V1);
        gDisc(R, 3, open && f ? BONE : (open ? C3 : V2));
      }
    };
  }

  /* ── Baked Room Canvas (built once per room: 2080x1440) ─────────── */
  var baked: any = {};
  function once(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D, R: any) => void) {
    if (baked[key]) return baked[key];
    var c = mk(w, h), g = ctx(c);
    if (!g) return null;
    paint(g, function (x: number, y: number, ww: number, hh: number, col: string) {
      if (ww <= 0 || hh <= 0) return;
      g.fillStyle = col; g.fillRect(x | 0, y | 0, ww | 0, hh | 0);
    });
    return (baked[key] = c);
  }

  /* Distinguish architectural cathedral wall (north gallery / south entry / dais gate) from chasm void */
  function isCathedralWall(x: number, y: number) {
    if (y <= 8 && x >= 42 && x <= 86) return true;          /* North high wall holding Draedon's chair */
    if (y >= 15 && y <= 18 && x >= 59 && x <= 71) return true; /* Dais Gate bulkhead wall */
    if (y >= 77 && x >= 54 && x <= 76) return true;          /* South entry outer masonry */
    return false;
  }

  function bakeRoom(room: any) {
    var H = NEU.coreHall;
    var W = room.w * T, HH = room.h * T;
    return once('core_' + room.id + '_' + room.w + 'x' + room.h, W, HH, function (g, R) {
      function wall(a: number, b: number) {
        return a < 0 || b < 0 || a >= room.w || b >= room.h || room.grid[b].charAt(a) === '#';
      }
      var cx = (H.HEART_CX + 0.5) * T, cy = (H.HEART_CY + 0.5) * T;
      var x: number, y: number, i: number;

      /* 1. The great circular abyss: concentric stepped shaft rings + deep structural trusses */
      R(0, 0, W, HH, VOID);
      disc(R, cx, cy, 980, 680, '#080710');
      disc(R, cx, cy, 860, 600, '#0B0A16');
      disc(R, cx, cy, 720, 500, '#090814');
      disc(R, cx, cy, 560, 390, '#070610');
      disc(R, cx, cy, 380, 270, '#0A081A');
      disc(R, cx, cy, 240, 175, '#0F0C24');
      /* Concentric dark structural rings receding down the shaft */
      [840, 680, 520, 370, 250].forEach(function (rx, idx) {
        var ry = Math.round(rx * 0.71);
        ring(R, cx, cy, rx, ry, 2, idx % 2 ? '#1A1834' : '#141328');
        ring(R, cx, cy - 2, rx, ry, 1, '#262448');
      });
      /* Radial abyss girders & distant catwalks disappearing into the shaft */
      for (i = 0; i < 16; i++) {
        var a = i / 16 * Math.PI * 2 + 0.12;
        var x0 = cx + Math.cos(a) * 180, y0 = cy + Math.sin(a) * 130;
        var x1 = cx + Math.cos(a) * 960, y1 = cy + Math.sin(a) * 670;
        limb(R, x0, y0, x1, y1, 5, '#111022');
        limb(R, x0, y0 - 2, x1, y1 - 2, 1, '#262742');
      }
      /* Deep abyss cross-trusses visible in the Four Platforms chasm */
      for (i = 0; i < 6; i++) {
        var cy2 = (14 + i * 5) * T;
        R(85 * T, cy2, 35 * T, 2, '#141426'); R(85 * T, cy2, 35 * T, 1, '#22243E');
      }
      R(102 * T, 10 * T, 3, 34 * T, '#141426'); R(102 * T, 10 * T, 1, 34 * T, '#252742');
      /* Deep abyss tiny machinery silhouettes & distant indicator pips */
      for (i = 0; i < 90; i++) {
        var ang = hash(i, 1, 7) * Math.PI * 2;
        var dist = 260 + hash(i, 2, 7) * 660;
        var gx = Math.round(cx + Math.cos(ang) * dist), gy = Math.round(cy + Math.sin(ang) * dist * 0.71);
        var gw = 14 + ((hash(i, 3, 7) * 28) | 0), gh = 8 + ((hash(i, 4, 7) * 18) | 0);
        R(gx, gy, gw, gh, '#111122'); R(gx, gy, gw, 1, '#242640');
        if (hash(i, 5, 7) > 0.62) R(gx + 3, gy + 3, 2, 1, i % 4 === 0 ? V2 : i % 3 === 0 ? C1 : R1);
      }

      /* 2. Massive root-like cables sweeping across the abyss toward the central reactor */
      var ROOTS: number[][][] = [
        /* From the three south sockets directly north to the heart */
        [[60 * T + 8, 79 * T], [61 * T, 64 * T], [cx - 26, cy + 28]],
        [[65 * T + 8, 79 * T], [65 * T + 8, 63 * T], [cx, cy + 32]],
        [[70 * T + 8, 79 * T], [69 * T, 64 * T], [cx + 26, cy + 28]],
        /* From outer west shaft & ring bridge to heart */
        [[18 * T, 52 * T], [38 * T, 50 * T], [cx - 38, cy + 8]],
        [[24 * T, 28 * T], [42 * T, 34 * T], [cx - 34, cy - 12]],
        [[30 * T, 72 * T], [46 * T, 56 * T], [cx - 28, cy + 20]],
        /* From east four platforms & outer east wall to heart */
        [[90 * T, 22 * T], [78 * T, 30 * T], [cx + 34, cy - 14]],
        [[92 * T, 40 * T], [80 * T, 42 * T], [cx + 38, cy + 4]],
        [[104 * T, 58 * T], [84 * T, 52 * T], [cx + 30, cy + 18]],
        /* From north gallery & Draedon's high chair down into the heart */
        [[56 * T, 13 * T], [59 * T, 26 * T], [cx - 18, cy - 28]],
        [[65 * T + 8, 10 * T], [65 * T + 8, 24 * T], [cx, cy - 30]],
        [[74 * T, 13 * T], [71 * T, 26 * T], [cx + 18, cy - 28]],
        /* Extra root tendrils framing the deep chasm */
        [[14 * T, 14 * T], [36 * T, 22 * T], [48 * T, 28 * T]],
        [[118 * T, 14 * T], [100 * T, 24 * T], [82 * T, 30 * T]],
        [[118 * T, 76 * T], [94 * T, 68 * T], [76 * T, 54 * T]],
        [[16 * T, 82 * T], [38 * T, 76 * T], [52 * T, 60 * T]]
      ];
      ROOTS.forEach(function (pts, idx) {
        bezierCable(R, pts[0], pts[1], pts[2], idx < 3 ? 6 : 4, idx % 2 ? '#231E3E' : S1, idx < 3 ? V3 : S3);
      });

      /* 3. Bridge under-deck steel girders (drop shadow & structural struts below south floor edges) */
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
        if (wall(x, y) || !wall(x, y + 1)) continue;
        var X = x * T, Y = (y + 1) * T;
        R(X, Y, T, 10, VOID);
        R(X, Y, T, 6, S0); R(X, Y, T, 1, S3); R(X, Y + 5, T, 1, '#0D1016');
        if (x % 3 === 0) { R(X + 5, Y + 1, 6, 11, S1); R(X + 5, Y + 1, 1, 11, S3); R(X + 6, Y + 7, 4, 2, S0); }
        else R(X + 2, Y + 2, 12, 2, '#10131C');
      }

      /* 4. Walkable floors (quiet dark deck plates so bullets read crisply) */
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
        if (wall(x, y)) continue;
        var ch = room.grid[y].charAt(x), fx = x * T, fy = y * T;
        var inHeart = x >= 47 && x <= 83 && y >= 25 && y <= 53;
        var inSpiral = x >= 46 && x <= 117 && y >= 54 && y <= 75;
        var q = hash(x >> 1, y >> 1, 3);
        var base = inHeart ? (q > 0.65 ? '#161526' : '#131222') : (q > 0.72 ? D4 : q > 0.3 ? D3 : '#121320');
        R(fx, fy, T, T, base);
        if (y & 1) R(fx, fy + 15, T, 1, '#0A0A14'); else R(fx, fy, T, 1, '#202236');
        if (x & 1) R(fx + 15, fy, 1, T, '#0A0A14'); else R(fx, fy, 1, T, '#1C1E30');
        /* Subtle rivets / floor-board seam inlays inside the Heart (4-tile = 128 logical px grid!) */
        if (inHeart) {
          if ((x - 47) % 4 === 0) R(fx, fy, 1, T, '#23203C');
          if ((y - 25) % 4 === 0) R(fx, fy, T, 1, '#23203C');
        } else if (inSpiral) {
          /* Subtle incline ramp ribs */
          if (y >= 68 && x % 4 === 0) { R(fx, fy + 2, 2, T - 4, '#0B0C16'); R(fx + 2, fy + 2, 1, T - 4, '#24273E'); }
          else if (x >= 109 && y % 3 === 0) { R(fx + 2, fy, T - 4, 2, '#0B0C16'); R(fx + 2, fy + 2, T - 4, 1, '#24273E'); }
        }
        if (hash(x, y, 9) > 0.94) R(fx + 3, fy + 3, 2, 2, '#2B2D46');
        if (ch === ',') {
          /* Lit violet-cyan power conduit seam */
          R(fx + 5, fy, 6, T, VOID); R(fx + 6, fy, 4, T, V0); R(fx + 7, fy + 2, 2, 6, V2);
          R(fx + 4, fy, 1, T, S1); R(fx + 11, fy, 1, T, S1);
        }
        /* Bridge edge parapet trim wherever floor meets abyss */
        if (wall(x, y - 1)) { R(fx, fy, T, 2, S2); R(fx, fy, T, 1, S4); }
        if (wall(x, y + 1)) { R(fx, fy + 14, T, 2, S2); R(fx, fy + 14, T, 1, S4); }
        if (wall(x - 1, y)) { R(fx, fy, 2, T, S2); R(fx, fy, 1, T, S4); }
        if (wall(x + 1, y)) { R(fx + 14, fy, 2, T, S1); R(fx + 15, fy, 1, T, S3); }
      }

      /* 5. Structural walls (cathedral walls, cover pylons, rotor spindles, central spire base) */
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
        if (!wall(x, y)) continue;
        var wx = x * T, wy = y * T;
        var f1 = !wall(x, y + 1), f2 = !f1 && !wall(x, y + 2);
        if (isCathedralWall(x, y) && (f1 || f2 || (y <= 8 && x >= 44 && x <= 84))) {
          var rib = x % 4 === 1;
          R(wx, wy, T, T, f1 ? '#0E0D18' : '#0A0913');
          if (f1) { R(wx, wy + 13, T, 3, VOID); R(wx, wy + 12, T, 1, S2); }
          if (rib) {
            R(wx + 4, wy, 8, T, VOID); R(wx + 5, wy, 6, T, S1); R(wx + 5, wy, 1, T, S4); R(wx + 10, wy, 1, T, S0);
            if (f1) { R(wx + 3, wy + 10, 10, 6, VOID); R(wx + 4, wy + 10, 8, 4, S2); R(wx + 4, wy + 10, 8, 1, BONE); }
          } else if (f1 && x % 4 === 3) {
            R(wx + 4, wy + 5, 8, 3, VOID); R(wx + 5, wy + 6, 6, 1, V2);
          }
          if (!wall(x, y - 1) || y === 0) { R(wx, wy, T, 1, S4); R(wx, wy + 1, T, 1, S2); }
        }
      }

      /* 6. Chamber 1 baked twin steel rails & cover pylons */
      function drawRail(pts: [number, number][]) {
        for (var k = 1; k < pts.length; k++) {
          var ax = pts[k - 1][0] * T, ay = pts[k - 1][1] * T, bx = pts[k][0] * T, by = pts[k][1] * T;
          limb(R, ax, ay, bx, by, 7, VOID);
          limb(R, ax, ay, bx, by, 5, '#121521');
          limb(R, ax, ay, bx, by, 1, S4);
          /* Cross-ties */
          var mx = Math.round((ax + bx) / 2), my = Math.round((ay + by) / 2);
          R(mx - 3, my - 1, 7, 2, S2); R(mx - 2, my - 1, 5, 1, C1);
        }
      }
      drawRail(H.RAIL_OUTER);
      drawRail(H.RAIL_INNER);
      H.RING_PYLONS.forEach(function (p: number[]) {
        var px = p[0] * T, py = p[1] * T;
        R(px, py, 32, 32, VOID); R(px + 2, py + 2, 28, 28, S1); R(px + 2, py + 2, 28, 2, S5);
        R(px + 2, py + 2, 2, 28, S4); R(px + 6, py + 6, 20, 20, S0); R(px + 10, py + 10, 12, 12, D2);
        R(px + 14, py + 14, 4, 4, C1); R(px + 5, py + 5, 2, 2, BONE); R(px + 25, py + 5, 2, 2, S4);
      });
      /* Cantilevered steel cannon piers connecting Chamber 1 cannons to the inner ring bridge */
      H.RING_CANNONS.forEach(function (c: any) {
        var bx = c.x * T + 8, by = c.y * T + 8;
        var gx = (c.x - 3) * T, gy = by;
        limb(R, gx, gy, bx, by, 12, VOID);
        limb(R, gx, gy, bx, by, 8, S1);
        limb(R, gx, gy - 3, bx, by - 3, 2, S4);
        disc(R, bx, by, 14, 12, VOID);
        disc(R, bx, by, 12, 10, S1);
        disc(R, bx, by - 1, 10, 8, S2);
        disc(R, bx, by, 8, 6, S0);
      });

      /* 7. Chamber 2 baked tesla floor conduits between pylon mounts */
      var tp = H.TESLA_PTS;
      [[0, 1], [1, 3], [3, 2], [2, 0], [4, 0], [5, 1], [6, 2], [7, 3]].forEach(function (pr) {
        var ax = tp[pr[0]][0] * T + 8, ay = tp[pr[0]][1] * T + 8;
        var bx = tp[pr[1]][0] * T + 8, by = tp[pr[1]][1] * T + 8;
        limb(R, ax, ay, bx, by, 3, '#0B0E18');
        limb(R, ax, ay, bx, by, 1, '#1A2438');
      });
      tp.forEach(function (p: number[]) {
        disc(R, p[0] * T + 8, p[1] * T + 8, 9, 7, VOID);
        disc(R, p[0] * T + 8, p[1] * T + 8, 7, 5, S1);
        R(p[0] * T + 6, p[1] * T + 6, 4, 2, C1);
      });

      /* 8. Chamber 3 baked rotor hub bases & bolted lens turret pads */
      [[82, 70], [51, 65]].forEach(function (p) {
        var hx = p[0] * T + 8, hy = p[1] * T + 8;
        disc(R, hx, hy, 15, 15, VOID); disc(R, hx, hy, 13, 13, S1); disc(R, hx, hy, 10, 10, S0);
        ring(R, hx, hy, 19, 19, 1, '#26384E');
      });
      H.SPIRAL_LENSES.forEach(function (ln: any) {
        var lx = ln.x * T + 8, ly = ln.y * T + 8;
        disc(R, lx, ly, 12, 10, VOID); disc(R, lx, ly, 10, 8, S1); disc(R, lx, ly - 1, 8, 6, S2);
      });

      /* 9. Chamber 4 (Heart) inlaid reactor deck rings */
      ring(R, cx, cy, 170, 130, 2, '#1E1A36');
      ring(R, cx, cy, 110, 84, 2, '#261F48');
      ring(R, cx, cy, 56, 44, 2, V1);
      disc(R, cx, cy, 34, 28, VOID);
      disc(R, cx, cy, 30, 24, S0);
      disc(R, cx, cy, 26, 20, V0);

      /* 10. Draedon's Empty Chair high on the north cathedral wall (65, 5) */
      drawEmptyChair(R, H.CHAIR.x * T + 8, H.CHAIR.y * T + 28);
      NEU.gauntlet.lift(g.canvas, 0.7);
    });
  }

  /* Draedon's empty gothic high-backed chair suspended on the high north wall */
  function drawEmptyChair(R: any, cx: number, cy: number) {
    /* Recessed gothic cathedral alcove with flanking steel buttresses */
    R(cx - 58, cy - 56, 116, 78, VOID);
    R(cx - 54, cy - 52, 108, 72, '#0B0A18');
    /* Pointed gothic arch background glow (subtle dark violet) */
    for (var row = 0; row < 48; row++) {
      var hw = Math.min(44, Math.round(14 + Math.sqrt(row) * 5.2));
      R(cx - hw, cy - 48 + row, hw * 2, 1, row < 14 ? '#15122C' : '#100E22');
    }
    R(cx - 58, cy - 56, 8, 78, S1); R(cx - 58, cy - 56, 2, 78, S4); R(cx - 56, cy - 56, 1, 78, BONE);
    R(cx + 50, cy - 56, 8, 78, S1); R(cx + 50, cy - 56, 2, 78, S4);
    R(cx - 58, cy + 18, 116, 4, S2); R(cx - 58, cy + 18, 116, 1, BONE);
    /* Heavy articulated gantry arms suspending the throne */
    limb(R, cx - 50, cy - 36, cx - 22, cy - 16, 7, VOID); limb(R, cx - 50, cy - 36, cx - 22, cy - 16, 5, S2); limb(R, cx - 50, cy - 38, cx - 22, cy - 18, 1, BONE);
    limb(R, cx + 50, cy - 36, cx + 22, cy - 16, 7, VOID); limb(R, cx + 50, cy - 36, cx + 22, cy - 16, 5, S2); limb(R, cx + 50, cy - 38, cx + 22, cy - 18, 1, BONE);
    /* Hanging root cables beneath the throne */
    limb(R, cx - 18, cy + 6, cx - 32, cy + 44, 4, V1); limb(R, cx - 19, cy + 6, cx - 33, cy + 44, 1, V3);
    limb(R, cx + 18, cy + 6, cx + 32, cy + 44, 4, V1); limb(R, cx + 17, cy + 6, cx + 31, cy + 44, 1, V3);
    limb(R, cx, cy + 10, cx, cy + 48, 5, S0); limb(R, cx - 1, cy + 10, cx - 1, cy + 48, 1, S4);
    /* High-backed gothic steel throne — deliberately EMPTY */
    R(cx - 21, cy - 45, 42, 54, VOID);
    R(cx - 19, cy - 43, 38, 50, S2);
    R(cx - 19, cy - 43, 38, 2, BONE);
    R(cx - 19, cy - 41, 2, 46, S5);
    R(cx + 17, cy - 41, 2, 46, S1);
    /* Pointed cathedral crest */
    R(cx - 12, cy - 50, 24, 7, VOID); R(cx - 10, cy - 49, 20, 6, S3); R(cx - 10, cy - 49, 20, 1, BONE);
    R(cx - 3, cy - 55, 6, 6, S4); R(cx - 2, cy - 55, 4, 1, BONE);
    /* Empty cushioned dark-violet backrest & seat (starkly vacant) */
    R(cx - 12, cy - 35, 24, 27, D0);
    R(cx - 10, cy - 33, 20, 23, V0);
    R(cx - 8, cy - 29, 16, 1, V3); R(cx - 8, cy - 21, 16, 1, V2); R(cx - 8, cy - 13, 16, 1, V1);
    /* Seat ledge & wide armrests with cyan monitor slits */
    R(cx - 25, cy - 9, 9, 19, VOID); R(cx - 24, cy - 8, 7, 17, S3); R(cx - 24, cy - 8, 7, 1, BONE);
    R(cx + 16, cy - 9, 9, 19, VOID); R(cx + 17, cy - 8, 7, 17, S3); R(cx + 17, cy - 8, 7, 1, BONE);
    R(cx - 16, cy - 5, 32, 12, VOID); R(cx - 15, cy - 4, 30, 10, '#221B42'); R(cx - 15, cy - 4, 30, 2, V3);
    /* Cold console slits on both armrests */
    R(cx - 23, cy - 5, 5, 2, C1); R(cx + 18, cy - 5, 5, 2, C1);
  }

  /* ── Live animated floor layer: heartbeat rings, cable pulses, chair blink ─ */
  function liveFloor(v: any, room: any, t: number) {
    var H = NEU.coreHall;
    if (!H) return;
    var still = reduced(), done = H.done();
    var cx = (H.HEART_CX + 0.5) * T, cy = (H.HEART_CY + 0.5) * T;
    var phase = still ? 0.15 : H.beatPhase(t);
    function isChasm(px: number, py: number) {
      var tx = Math.floor(px / T), ty = Math.floor(py / T);
      return ty < 0 || ty >= room.h || tx < 0 || tx >= room.w || room.grid[ty].charAt(tx) === '#';
    }

    /* Slow concentric rings of violet light expanding from the beating heart across the hall */
    var rings = done ? 1 : 3;
    for (var i = 0; i < rings; i++) {
      var u = (phase + i / rings) % 1;
      var rx = Math.round(44 + u * (done ? 140 : 280));
      var ry = Math.round(rx * 0.76);
      var col = done ? V1 : (u < 0.25 ? V3 : u < 0.6 ? V2 : V1);
      ring(v.R, cx, cy, rx, ry, u < 0.2 ? 2 : 1, col);
    }

    /* Animated power pulses traveling along lit socket root cables ONLY across open chasm (under decks!) */
    var step = still ? 0 : Math.floor(t / 110);
    H.SOCKETS.forEach(function (sk: any, idx: number) {
      if (!H.socketLit(sk.flag)) return;
      var sx = sk.x * T + 8, sy = sk.y * T;
      var ex = cx + (idx - 1) * 26, ey = cy + 28;
      for (var k = 0; k < 5; k++) {
        var u = ((step * 0.04 + k * 0.2) % 1);
        var px = Math.round(sx + (ex - sx) * u), py = Math.round(sy + (ey - sy) * u);
        if (!isChasm(px, py)) continue;
        v.R(px - 2, py - 2, 4, 4, sk.col);
        v.R(px - 1, py - 1, 2, 2, BONE);
      }
    });

    /* Subtle blink on Draedon's empty chair armrests */
    var chx = H.CHAIR.x * T + 8, chy = H.CHAIR.y * T + 28;
    var blink = still || ((t / 650 | 0) % 5 !== 0);
    if (blink) {
      v.R(chx - 23, chy - 5, 5, 2, C2); v.R(chx - 22, chy - 5, 2, 1, C3);
      v.R(chx + 18, chy - 5, 5, 2, C2); v.R(chx + 19, chy - 5, 2, 1, C3);
    }

    /* Steam / abyss sparks near bridge edges */
    if (!still) {
      var sf = (t / 140 | 0);
      [[44 * T, 81 * T], [46 * T, 13 * T], [104 * T, 44 * T], [60 * T, 59 * T]].forEach(function (p, n) {
        var k = (sf + n * 7) % 20;
        if (k < 14) {
          v.R(p[0] + (k >> 2), p[1] - k, 2 + (k >> 3), 2, k < 6 ? S3 : S1);
        }
      });
    }
  }

  /* ── Entity Kinds ───────────────────────────────────────────────── */
  KK.kind('corefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g: CanvasRenderingContext2D, e: any, d: any) {
      var room = d.room;
      if (!room || !room.grid || !NEU.coreHall) return;
      var v = view(g, e, d);
      v.I(bakeRoom(room), 0, 0);
      liveFloor(v, room, d.now || 0);
    }
  });

  /* The monumental beating violet reactor spire in the middle of the hall */
  function heartFrame(f: number, quiet: boolean) {
    return once('heart_spire_' + (quiet ? 'q' : f), 96, 104, function (_g, R) {
      var cx = 48, cy = 48;
      var r = quiet ? 15 : 17 + f * 2;
      /* Stepped gothic steel plinth */
      disc(R, cx, 84, 40, 14, VOID); disc(R, cx, 81, 38, 13, S1); disc(R, cx, 79, 36, 11, S2);
      disc(R, cx, 79, 28, 9, S0); disc(R, cx, 78, 20, 7, quiet ? V0 : (f > 1 ? V2 : V1));
      /* Neck column */
      R(cx - 8, 62, 16, 18, S1); R(cx - 8, 62, 2, 18, S4);
      for (var y = 65; y < 78; y += 4) R(cx - 10, y, 20, 2, S2);
      /* Pulsing violet reactor core (hard pixel steps, brightest off-center) */
      disc(R, cx, cy, r + 4, r + 3, V0);
      disc(R, cx, cy, r, r, quiet ? V1 : V2);
      disc(R, cx - 1, cy - 1, r - 4, r - 4, quiet ? V2 : V3);
      if (!quiet) {
        disc(R, cx - 2, cy - 2, Math.max(4, r - 8), Math.max(4, r - 8), V4);
        disc(R, cx - 3, cy - 3, Math.max(2, r - 12), Math.max(2, r - 12), BONE);
      } else {
        disc(R, cx - 2, cy - 2, 5, 5, V4);
      }
      /* Broken turning containment ring */
      for (var i = 0; i < 20; i++) {
        if (i % 5 < 3) {
          var a = (i + f) / 20 * Math.PI * 2;
          R(cx + Math.round(Math.cos(a) * (r + 5)) - 1, cy + Math.round(Math.sin(a) * (r - 4)), 2, 1, quiet ? S4 : BONE);
        }
      }
      /* Four curved gothic steel containment claws */
      [-28, -11, 11, 28].forEach(function (ox) {
        var inner = Math.abs(ox) < 16;
        for (var k = 0; k <= 34; k++) {
          var u = k / 34;
          var x = cx + ox * (1 - u * u * 0.82) + (ox < 0 ? -1 : 1) * Math.sin(u * Math.PI) * (inner ? 11 : 7);
          var yy = 78 - u * 64;
          var w = Math.max(2, Math.round((1 - u) * 5) + 1);
          R(x - (w >> 1) - 1, yy - 1, w + 2, 3, VOID);
          R(x - (w >> 1), yy, w, 2, S2);
          R(x - (w >> 1), yy, 1, 2, ox < 0 ? BONE : S4);
        }
      });
      /* Crown finial */
      R(cx - 10, 10, 20, 6, VOID); R(cx - 8, 11, 16, 4, S2); R(cx - 8, 11, 16, 1, BONE);
      R(cx - 2, 3, 4, 8, S1); R(cx - 2, 3, 1, 8, S5);
    });
  }

  KK.kind('coreheart', {
    interactive: function () { return false; },
    width: function () { return 0; },
    draw: function (g: CanvasRenderingContext2D, e: any, d: any) {
      var H = NEU.coreHall;
      if (!H) return;
      var quiet = H.done();
      var ph = reduced() ? 0 : H.beatPhase(d.now || 0);
      /* Lub-dub-rest heartbeat frame 0..3 */
      var f = quiet ? 0 : (ph < 0.09 ? 3 : ph < 0.18 ? 1 : ph < 0.27 ? 2 : ph < 0.38 ? 1 : 0);
      var cv = heartFrame(f, quiet);
      var S = d.S || 1;
      if (cv) {
        g.imageSmoothingEnabled = false;
        g.drawImage(cv, Math.round(d.sx - 48 * S), Math.round(d.sy - 84 * S), cv.width * S, cv.height * S);
      }
    },
    light: function (_e: any, d: any) {
      var H = NEU.coreHall;
      if (!H) return { r: 120, col: V3, glow: 0.14, a: 0.75 };
      if (H.done()) return { r: 110, col: V3, glow: 0.10, a: 0.52 };
      var ph = reduced() ? 0.1 : H.beatPhase((d && d.now) || 0);
      var pulse = ph < 0.12 ? 1.0 : ph < 0.28 ? 0.85 : 0.65;
      return { r: Math.round(130 + pulse * 40), col: V3, glow: 0.16, a: 0.55 + pulse * 0.32 };
    }
  });

  /* Three dead sockets that light up as each wing's core goes in */
  KK.kind('coresocket', {
    interactive: function () { return true; },
    fire: function (e: any, sys: any) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      var sk = e.sk, lit = NEU.coreHall && NEU.coreHall.socketLit(sk.flag);
      sys.say(lit
        ? ['* ' + sk.label + ': core seated. conduit feeding the heart.']
        : ['* ' + sk.label + ': empty cradle. cold to the touch.'], 'narr');
    },
    width: function () { return 14; },
    draw: function (g: CanvasRenderingContext2D, e: any, d: any) {
      var sk = e.sk, lit = !!(NEU.coreHall && NEU.coreHall.socketLit(sk.flag));
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1;
      var f = reduced() ? 0 : (((d.now || 0) / 360) | 0) & 1;
      function R(a: number, b: number, w: number, h: number, c: string) {
        g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S);
      }
      /* Heavy steel hexagonal pedestal cradle */
      R(-10, -18, 20, 20, VOID);
      R(-9, -17, 18, 18, S1);
      R(-9, -17, 18, 2, S5);
      R(-9, -15, 2, 16, S4);
      R(-6, -13, 12, 10, VOID);
      if (lit) {
        R(-5, -12, 10, 8, sk.dim);
        R(-4, -11, 8, 6, sk.col);
        R(-2, -10 + f, 4, 3, BONE);
        R(-8, -1, 16, 2, sk.col);
      } else {
        R(-5, -12, 10, 8, '#090912');
        R(-3, -9, 6, 2, R0);
        R(-2, -9, 4, 1, R1);
      }
    },
    light: function (e: any) {
      var sk = e.sk, lit = !!(NEU.coreHall && NEU.coreHall.socketLit(sk.flag));
      return lit
        ? { r: 52, col: sk.col, glow: 0.16, a: 0.85 }
        : { r: 22, col: R1, glow: 0.08, a: 0.35 };
    }
  });

  /* North Dais Gate visual frame & energy bars while shut */
  KK.kind('coregate', {
    interactive: function () { return false; },
    draw: function (g: CanvasRenderingContext2D, e: any, d: any) {
      var open = !!(NEU.coreHall && NEU.coreHall.done());
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1;
      var f = reduced() ? 0 : (((d.now || 0) / 180) | 0) & 1;
      function R(a: number, b: number, w: number, h: number, c: string) {
        g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S);
      }
      /* Heavy cathedral gate lintel & jambs */
      R(-22, -26, 44, 10, VOID); R(-20, -25, 40, 8, S2); R(-20, -25, 40, 2, BONE);
      R(-22, -16, 8, 20, VOID); R(-21, -16, 6, 18, S1); R(-21, -16, 2, 18, S4);
      R(14, -16, 8, 20, VOID);  R(15, -16, 6, 18, S1);  R(15, -16, 2, 18, S4);
      /* Status lamp on lintel */
      R(-5, -22, 10, 4, VOID); R(-4, -21, 8, 2, open ? A2 : R2); R(-2, -21, 3, 1, open ? A3 : R3);
      if (!open) {
        for (var i = 0; i < 3; i++) {
          var by = -13 + i * 5;
          R(-14, by - 1, 28, 3, VOID); R(-14, by, 28, 2, V2); R(-10 + ((i + f) & 1) * 6, by, 14, 1, V4);
        }
      }
    },
    light: function () {
      var open = !!(NEU.coreHall && NEU.coreHall.done());
      return open
        ? { r: 44, col: A2, glow: 0.12, a: 0.7 }
        : { r: 36, col: V3, glow: 0.12, a: 0.6 };
    }
  });

  /* Draedon log terminals in the calm corridors */
  KK.kind('coreterm', {
    interactive: function () { return true; },
    fire: function (e: any, sys: any) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      sys.say(e.lines || ['* no signal.'], 'narr');
    },
    width: function () { return 12; },
    draw: function (g: CanvasRenderingContext2D, e: any, d: any) {
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1;
      var f = reduced() ? 0 : (((d.now || 0) / 700 + e.x) | 0) & 1;
      function R(a: number, b: number, w: number, h: number, c: string) {
        g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S);
      }
      R(-2, -7, 4, 7, VOID); R(-1, -7, 2, 6, S2); R(-5, -2, 10, 2, S0);
      R(-8, -20, 16, 13, VOID); R(-7, -19, 14, 11, S1); R(-7, -19, 14, 1, S5);
      R(-6, -17, 12, 8, V0); R(-5, -16, 7, 1, V3); R(-5, -14, 9, 1, V2); R(-5, -12, 5, 1, C2);
      if (f) R(1, -12, 2, 1, BONE);
    },
    light: function () { return { r: 24, col: V3, glow: 0.10, a: 0.55 }; }
  });

  /* Ambient gothic wall/deck lamps */
  KK.kind('corelamp', {
    interactive: function () { return false; },
    hidden: true,
    draw: function () {},
    light: function (e: any) {
      var boost = NEU.coreHall && NEU.coreHall.done() ? 1.25 : 1.0;
      return { r: e.r, col: e.col, glow: 0.08, a: Math.min(0.85, e.a * boost) };
    }
  });
})();
