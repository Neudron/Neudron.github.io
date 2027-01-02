/* summon.js — b8_arena, the hall where Supreme Calamitas is summoned.
   ───────────────────────────────────────────────────────────────────
   The room itself is data in rooms-a.js. This file is everything that
   makes it read as "the hardest thing in the game is about to happen":

     the look     two entity kinds the engine draws like any other —
                  scalfloor (the whole hall: bloodstone flags, the
                  crimson runner, the tall north wall with her gilded
                  sigil, banners and plaques, the brimstone groove round
                  the circle; then the hex circle and the bloodstone
                  cracks — floor paint, under everything) and scalprop
                  (altar, broken columns, brimstone braziers, sconces,
                  chains and a gibbet, skulls with candles, vents).
                  Procedural integer pixel art baked once into small
                  canvases (see "baked layers"), plus her own
                  BrimstoneHeart and SupremeCalamitasHooded sheets.
     the dread    walking toward the altar ramps a heartbeat, a tremor,
                  the red rim on the screen, the ember speed and the
                  brazier light, and ducks the music.
     the summon   pressing the altar runs a ~9 s scene on a fixed
                  timeline: four rings of the circle catch one by one,
                  six brimstone pillars erupt, the room goes black, an
                  eye opens, her silhouette rises in a ring of fire, she
                  speaks (NEU.talk, her portrait), one white-red flash,
                  and then the SAME fight entry the old door used:
                  c.leave() + NEU.scal.open().
     the after    once she is dead the altar is cold, the circle is
                  cracked through and nothing is summoned again: the
                  groove has crusted over, her sigil is split and shut,
                  a banner is down, every fire is a wisp of smoke, and
                  one pale shaft of light comes down onto the altar
                  through the vault, with motes turning in it.

   Skippable with X once it has been seen (save flag scal_summon_seen).
   Reduced motion / no-shake / no-flash: no shake at all, no flash —
   fades instead, nothing rises, embers hold still.

   Screen effects that must sit ABOVE the room's light layer (embers,
   the vignette, the dark, the eye, her) go on one overlay canvas
   inside #eng, so the z-index ladder is the engine's own: above the
   room, below the textbox and every dialog. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds;
  if (!KK) return;

  var TILE = 16, ROOM = 'b8_arena';
  /* the circle's centre in world px: the middle of the altar block */
  var CX = 14.5 * TILE, CY = 7.75 * TILE;
  var RX = 76, RY = 48;                      /* outer ring; the floor is seen at 3/4 */
  var BASE_DARK = 150, SUMMON_DARK = 34;

  /* timeline, ms from the press */
  var RING_T = [400, 1100, 1800, 2500];
  var ERUPT_T = 3000, ERUPT_STEP = 120;
  var DARK_T = 4100, DARK_LEN = 1000;
  var EYE_T = 5100, EYE_LEN = 900;
  var RISE_T = 6400, RISE_LEN = 1800;
  var TALK_T = 8600, FLASH_LEN = 450, FADE_LEN = 700;
  /* the verified beats above do not move. What is new: the last frame of
     the summon is handed to a `mode` bridge, and over 500 ms the circle
     collapses into the box the fight will occupy. */
  var MODE_MS = 500, SHRINK_MS = 500, FIGHT_Z = 0.45;
  var FIGHT_BOX = { x: Math.round(CX - RX * FIGHT_Z), y: Math.round(CY - RY * FIGHT_Z),
                    w: Math.round(2 * RX * FIGHT_Z), h: Math.round(2 * RY * FIGHT_Z) };
  var LINES = ['"you came all the way down here."',
               '"sit down. this will take a while."',
               '"do not die. i want the whole fight."'];

  var api = null;          /* the room hook API while we are in b8 */
  var near = 0;            /* 0..1, how close the player is to the altar */
  var run = null;          /* the summoning in progress */
  var dbg = { starts: 0, rings: 0, ringOrder: [], erupted: 0, dark: 0, eye: 0, rise: 0,
              shakes: 0, flashes: 0, fades: 0, shrink: 0, bridges: 0 };
  var origin = { x: 0, y: 0, S: 3 };   /* world (0,0) on screen, from the last floor draw */
  var lastShot = null;                 /* the mode bridge's outgoing frame */

  function save() { return NEU.save; }
  var forceDead = null;   /* tests only */
  function dead() { return forceDead !== null ? forceDead : !!(save() && save().flagged('scal_dead')); }
  function seen() { return !!(save() && save().flagged('scal_summon_seen')); }
  function J() { return NEU.juice || {}; }
  function noShake() { var j = J(); return !NEU.juice || !!j.reduced || !!j.noShake; }
  function noFlash() { var j = J(); return !NEU.juice || !!j.reduced || !!j.noFlash; }
  function still() { var j = J(); return !!j.reduced; }
  function sfx(n, a?) { if (NEU.sfx && NEU.sfx[n]) return NEU.sfx[n](a); return null; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function tboxOpen() { return !!(NEU.tboxOpen && NEU.tboxOpen()); }
  function shake(amt) {
    if (noShake()) return;
    dbg.shakes++;
    NEU.juice.hit('small', { shake: amt });
  }
  /* time on the summoning's own clock, or 0 */
  function T() { return run ? run.t : 0; }
  function ringsLit() { return dead() ? 0 : dbg.rings * (run ? 1 : 0); }
  function erupted() { return run ? dbg.erupted : 0; }

  /* how close a world point is to the altar's front, 0 (door) .. 1 */
  function prox(x, y) {
    var dx = x - CX, dy = y - (CY + 12);
    return clamp(1 - (Math.sqrt(dx * dx + dy * dy) - 24) / (8 * TILE));
  }

  /* ── colour ─────────────────────────────────────────────────────── */
  var HEXC = {}, H2 = [];
  for (var hi = 0; hi < 256; hi++) H2.push((hi < 16 ? '0' : '') + hi.toString(16));
  function hex(c) {
    return HEXC[c] || (HEXC[c] = [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]);
  }
  function mix(a, b, k) {
    var A = hex(a), B = hex(b);
    k = clamp(k);
    return '#' + H2[Math.round(A[0] + (B[0] - A[0]) * k)] + H2[Math.round(A[1] + (B[1] - A[1]) * k)] +
                 H2[Math.round(A[2] + (B[2] - A[2]) * k)];
  }
  /* Stepped colour ramps: n+1 strings built once. A colour that follows
     `near` or a pulse is looked up, never mixed per frame, so it costs no
     allocation and a baked mask is re-tinted only when it crosses a step
     (and every step's tint is cached, so after the first beat: never). */
  function ramp(a, b, n) { var r = []; for (var i = 0; i <= n; i++) r.push(mix(a, b, i / n)); return r; }
  function rampAt(rp, k) { return rp[Math.round(clamp(k) * (rp.length - 1))]; }
  var R_DIM = ramp('#6E1A20', '#C42A22', 8), R_CRACK = ramp('#4A0A10', '#C8281C', 8);
  var R_RUNE = ramp('#5A0A10', '#FF4A2A', 8), R_VENT = ramp('#2A0608', '#7A1010', 6);
  var R_LAVA = ramp('#4A060A', '#FF4A1A', 8), R_CORE = ramp('#B0240E', '#FFE0A0', 8);
  var R_SIGIL = ramp('#3A0008', '#FF3A1A', 8);
  var R_BRZ = ramp('#FF8A4A', '#FF3A20', 8), R_ALT = ramp('#FF7A4A', '#FF3420', 8);
  /* a slow pulse, ~1 Hz at full dread: a heartbeat, never a strobe */
  function pulse(now, rate) { return still() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 1000 * Math.PI * 2 * (rate || 0.6)); }
  /* deterministic per-thing noise, so nothing shimmers between frames */
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  /* ── pixel helpers: world px in, screen rects out ──────────────── */
  function P(g, ox, oy, S, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, (w || 1) * S, (h || 1) * S);
  }
  function ellipse(g, ox, oy, S, cx, cy, rx, ry, col, gap?) {
    var n = Math.round(Math.PI * 2 * Math.max(rx, ry)), lx = null, ly = null;
    g.fillStyle = col;
    for (var i = 0; i < n; i++) {
      if (gap && gap(i / n)) continue;
      var a = i / n * Math.PI * 2;
      var x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry);
      if (x === lx && y === ly) continue;
      lx = x; ly = y;
      g.fillRect(ox + x * S, oy + y * S, S, S);
    }
  }
  function line(g, ox, oy, S, x0, y0, x1, y1, col, gap?) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
    g.fillStyle = col;
    for (var i = 0; i <= n; i++) {
      if (gap && gap(i / (n || 1))) continue;
      var k = n ? i / n : 0;
      g.fillRect(ox + Math.round(x0 + (x1 - x0) * k) * S, oy + Math.round(y0 + (y1 - y0) * k) * S, S, S);
    }
  }
  /* the screen position of world (0,0), from an entity's draw context */
  function orig(e, d) {
    return { x: d.sx - (e.x + 0.5) * TILE * d.S, y: d.sy - (e.y + 1) * TILE * d.S };
  }

  /* ── baked layers ───────────────────────────────────────────────────
     PERF. Everything in this room's STATIC paint (the circle, the
     cracks, the altar's stone, the columns, the brazier stands) used to
     be re-issued every frame as procedural fillRects: ~3300 draw calls a
     frame in total, 1700 of them for the circle alone. Each piece is now
     painted ONCE into a small canvas at 1 canvas px per world px (no
     scale in the key, so a resize or a new S costs nothing) and blitted
     with nearest-neighbour scaling, which lands on exactly the pixels
     the fillRects did.

     HOW TO ADD STATIC PAINT (art agents: start here):
       1. write a painter  function (g, ox, oy, S, col)  using the P /
          ellipse / line helpers or plain fillRect on  ox + x*S ;
       2. bake it:   var b = bake('my:key', x0, y0, w, h, painter);
          x0,y0,w,h is its box in WORLD px (or entity-relative px for
          props); `bake` runs the painter once with S = 1;
       3. in the draw function:  blit(g, b, originX, originY, S);
          a layer that must change colour: paint it white and use
          tinted(b, colour)  (re-tints only when the colour changes);
          a colour that FOLLOWS something (near, a pulse) walks a
          stepped ramp (ramp / rampAt) and is drawn with
          blitT(g, b, ox, oy, S, colour), which caches one tinted
          canvas per step: no per-frame tinting, no per-frame strings.
     Anything that MOVES or whose shape changes every frame (flames,
     chains, the eruption, embers) stays immediate-mode. If a canvas is
     unavailable bake() returns a layer with no bitmap and blit()
     paints the same thing immediately, so nothing depends on it.
     `NEU.summon._slow = true` forces the immediate path (A/B checks). */
  var bakes = {}, slow = false;
  function mkc(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function bake(key, x0, y0, w, h, paint) {
    var b = bakes[key];
    if (b) return b;
    b = bakes[key] = { key: key, cv: null, tin: null, col: null, x0: x0, y0: y0, w: w, h: h, paint: paint };
    try {
      var c = mkc(w, h), x = c.getContext && c.getContext('2d');
      if (x && x.drawImage) { paint(x, -x0, -y0, 1, '#FFFFFF'); b.cv = c; }
    } catch (err) { b.cv = null; }
    return b;
  }
  /* at (ox, oy) = where the layer's (0,0) lands on screen, scale S */
  function blit(g, b, ox, oy, S, col?) {
    if (b.cv && !slow) g.drawImage(b.cv, ox + b.x0 * S, oy + b.y0 * S, b.w * S, b.h * S);
    else b.paint(g, ox, oy, S, col || '#FFFFFF');
  }
  /* the layer's mask in `col`, re-tinted only when the colour changes */
  function tinted(b, col) {
    if (!b.cv) return null;
    if (b.col !== col) {
      if (!b.tin) b.tin = mkc(b.w, b.h);
      var t = b.tin.getContext('2d');
      t.globalCompositeOperation = 'copy';
      t.drawImage(b.cv, 0, 0);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = col; t.fillRect(0, 0, b.w, b.h);
      t.globalCompositeOperation = 'source-over';
      b.col = col;
    }
    return b.tin;
  }
  /* the layer's mask in `col`, one cached canvas PER colour. For masks
     whose colour walks a ramp (rampAt): a handful of steps, each tinted
     once, then every frame is a plain drawImage. Painters for these
     masks paint in their 5th argument so the immediate path matches. */
  function tintC(b, col) {
    if (!b.cv) return null;
    var m = b.tc || (b.tc = {}), c = m[col];
    if (c) return c;
    if ((b.tcn = (b.tcn || 0) + 1) > 24) { b.tc = m = {}; b.tcn = 1; }
    c = mkc(b.w, b.h);
    var t = c.getContext('2d');
    t.drawImage(b.cv, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = col; t.fillRect(0, 0, b.w, b.h);
    t.globalCompositeOperation = 'source-over';
    return (m[col] = c);
  }
  function blitT(g, b, ox, oy, S, col) {
    var c = slow ? null : tintC(b, col);
    if (c) g.drawImage(c, ox + b.x0 * S, oy + b.y0 * S, b.w * S, b.h * S);
    else b.paint(g, ox, oy, S, col);
  }
  /* A painter that puts several colours down in a fixed ORDER (the
     cracks: black shadow line, then glow line over it) cannot be split
     into per-colour layers without changing who wins an overlapping
     pixel. Paint it once with one flat role colour per role, read the
     pixels back and keep, per role, only the pixels that survived. */
  function bakeRoles(key, x0, y0, w, h, nRoles, paint) {
    var b = bakes[key];
    if (b) return b;
    b = bakes[key] = { roles: null, x0: x0, y0: y0, w: w, h: h, paint: paint, n: nRoles };
    try {
      var c = mkc(w, h), x = c.getContext && c.getContext('2d');
      if (!x || !x.getImageData) return b;
      var cols = [], i;
      for (i = 0; i < nRoles; i++) cols.push('rgb(' + (i + 1) * 40 + ',0,0)');
      paint(x, -x0, -y0, 1, cols);
      var px = x.getImageData(0, 0, w, h).data, out = [], ctxs = [], ims = [];
      for (i = 0; i < nRoles; i++) {
        out.push(mkc(w, h)); ctxs.push(out[i].getContext('2d')); ims.push(ctxs[i].createImageData(w, h));
      }
      for (var p = 0; p < px.length; p += 4) {
        if (px[p + 3] < 128) continue;
        var r = Math.round(px[p] / 40) - 1;
        if (r < 0 || r >= nRoles) continue;
        var d = ims[r].data;
        d[p] = d[p + 1] = d[p + 2] = 255; d[p + 3] = 255;
      }
      for (i = 0; i < nRoles; i++) ctxs[i].putImageData(ims[i], 0, 0);
      b.roles = out.map(function (cv) { return { cv: cv, tin: null, col: null, w: w, h: h }; });
    } catch (err) { b.roles = null; }
    return b;
  }

  /* ── the hex circle ─────────────────────────────────────────────── */
  var RUNES = [['111', '101', '111', '100', '100'], ['101', '111', '010', '010', '111'],
               ['110', '010', '011', '010', '110'], ['111', '001', '010', '100', '111'],
               ['010', '111', '010', '101', '101'], ['100', '110', '111', '011', '001']];
  function circleState() { return dead() ? 'cracked' : run ? 'lit' : 'dormant'; }
  /* the shrink is a visual scale about the circle's centre: 1 at rest,
     FIGHT_Z when the circle has collapsed into the fight box */
  function circleScale() {
    var k = 1 - (dbg.shrink || 0);
    return FIGHT_Z + (1 - FIGHT_Z) * k;   /* lands on FIGHT_Z exactly */
  }
  function circleBox() {
    var z = circleScale();
    return { x: Math.round(CX - RX * z), y: Math.round(CY - RY * z),
             w: Math.round(2 * RX * z), h: Math.round(2 * RY * z) };
  }

  /* The circle's box in world px: the outer ring is RX/RY wide, the
     scorch RX+6/RY+4, and the cracked state's break runs right across. */
  var CBX = CX - RX - 12, CBY = CY - RY - 11, CBW = 2 * RX + 24, CBH = 2 * RY + 22;
  var GAP_CRACKED = function (t) { return hash(Math.floor(t * 23)) < 0.28; };
  var RY2 = RY - 7, RX2 = RX - 9;
  var P_SCORCH = function (g, ox, oy, S) {
    var r, k;
    for (r = -RY - 4; r <= RY + 4; r += 1) {
      k = 1 - (r * r) / ((RY + 4) * (RY + 4));
      if (k <= 0) continue;
      var hw = Math.round((RX + 6) * Math.sqrt(k));
      g.fillStyle = (r & 3) ? '#14070A' : '#1C0A0E';
      g.fillRect(ox + Math.round(CX - hw) * S, oy + Math.round(CY + r) * S, hw * 2 * S, S);
    }
  };
  /* one painter per ring group; `gap` is only set in the cracked state */
  function circlePainters(gap, st) {
    return {
      glow: function (g, ox, oy, S, c) { ellipse(g, ox, oy, S, CX, CY, RX + 1, RY + 1, c, gap); },
      r0: function (g, ox, oy, S, c) {
        ellipse(g, ox, oy, S, CX, CY, RX, RY, c, gap); ellipse(g, ox, oy, S, CX, CY, RX - 2, RY - 2, c, gap);
      },
      r1: function (g, ox, oy, S, c) { ellipse(g, ox, oy, S, CX, CY, RX2, RY2, c, gap); },
      runes: function (g, ox, oy, S, c) {
        for (var i = 0; i < 12; i++) {
          var a = (i + 0.5) / 12 * Math.PI * 2;
          var gx = Math.round(CX + Math.cos(a) * (RX - 5.5)) - 1, gy = Math.round(CY + Math.sin(a) * (RY - 4.5)) - 2;
          var rn = RUNES[i % RUNES.length];
          if (st === 'cracked' && hash(i + 9) < 0.4) continue;
          for (var ry = 0; ry < 5; ry++) for (var rx = 0; rx < 3; rx++)
            if (rn[ry].charAt(rx) === '1') P(g, ox, oy, S, gx + rx, gy + ry, 1, 1, c);
        }
      },
      star: function (g, ox, oy, S, c) {
        var pts = [], i, a;
        for (i = 0; i < 6; i++) {
          a = -Math.PI / 2 + i * Math.PI / 3;
          pts.push([Math.round(CX + Math.cos(a) * RX2), Math.round(CY + Math.sin(a) * RY2)]);
        }
        for (i = 0; i < 6; i++) {
          var p0 = pts[i], p1 = pts[(i + 2) % 6];
          line(g, ox, oy, S, p0[0], p0[1], p1[0], p1[1], c, gap);
        }
      },
      inner: function (g, ox, oy, S, c) { ellipse(g, ox, oy, S, CX, CY, 30, 19, c, gap); },
      crack: function (g, ox, oy, S, c) {
        var x = CX - RX - 4, y = CY - 10;
        for (var i = 0; i < 20; i++) {
          var nx = x + 8, ny = y + Math.round((hash(i + 3) - 0.5) * 8) + 1;
          line(g, ox, oy, S, x, y, nx, ny, '#060306');
          x = nx; y = ny;
        }
      }
    };
  }
  /* the six ring groups, baked once per state ('cracked' differs from the rest) */
  var CIRC = { cracked: null, normal: null, comp: null, compKey: '', scorch: null };
  function circleLayers(st) {
    var id = st === 'cracked' ? 'cracked' : 'normal';
    if (CIRC[id]) return CIRC[id];
    var pp = circlePainters(id === 'cracked' ? GAP_CRACKED : null, id), L = {}, k;
    for (k in pp) L[k] = bake('circle:' + id + ':' + k, CBX, CBY, CBW, CBH, pp[k]);
    return (CIRC[id] = L);
  }
  /* everything under the hot-core runners, composed into ONE bitmap that
     is rebuilt only when a ring colour changes (every frame while the
     dormant rings pulse on the approach, otherwise never) */
  function circleBitmap(st, cols, key) {
    var L = circleLayers(st);
    if (CIRC.comp && CIRC.compKey === key) return CIRC.comp;
    if (!L.r0.cv) return null;
    if (!CIRC.scorch) CIRC.scorch = bake('circle:scorch', CBX, CBY, CBW, CBH, P_SCORCH);
    if (!CIRC.comp) CIRC.comp = mkc(CBW, CBH);
    var t = CIRC.comp.getContext('2d');
    t.clearRect(0, 0, CBW, CBH);
    t.globalAlpha = 0.5; t.drawImage(CIRC.scorch.cv, 0, 0); t.globalAlpha = 1;
    var order = ['glow', 'r0', 'r1', 'runes', 'star', 'inner', 'crack'];
    for (var i = 0; i < order.length; i++) {
      if (!cols[i]) continue;
      t.drawImage(tinted(L[order[i]], cols[i]), 0, 0);
    }
    CIRC.compKey = key;
    return CIRC.comp;
  }
  /* the dormant rings' colour walks a 9-step ramp, so the composed
     bitmap is rebuilt only when the beat crosses a step; the key is a
     number (no string per frame) */
  var CCOLS: any = ['', '', '', '', '', '', ''];
  function circleColours(st, lit, now) {
    var beat = pulse(now, 0.4 + near * 0.8), li = Math.round(clamp(near * (0.4 + 0.6 * beat)) * 8);
    var dim = st === 'cracked' ? '#2E2830' : R_DIM[li];
    var hot = '#FF3A22', core = '#FFC890';
    CCOLS[0] = lit > 0 ? '#7A0A0E' : ''; CCOLS[1] = 0 < lit ? hot : dim; CCOLS[2] = 1 < lit ? hot : dim;
    CCOLS[3] = lit > 1 ? core : CCOLS[2]; CCOLS[4] = 2 < lit ? hot : dim; CCOLS[5] = 3 < lit ? hot : dim;
    CCOLS[6] = st === 'cracked' ? '#060306' : '';
    CCOLS.key = (st === 'cracked' ? 1000 : 0) + lit * 20 + (st === 'cracked' ? 0 : li);
    return CCOLS;
  }
  /* the shock rings: a ring catching throws a stepped ring outward
     (six baked sizes, one drawImage), and the eruption a bigger one */
  var SHOCK_N = 6, SHOCK_COL = '#FF6A2A', SHOCK_HOT = '#FFD890';
  function shockLayer(k) {
    return bake('shock:' + k, CX - RX - 52, CY - RY - 42, 2 * RX + 104, 2 * RY + 84, function (g2, ox, oy, S2, c) {
      ellipse(g2, ox, oy, S2, CX, CY, RX + 5 + k * 8, RY + 4 + k * 6, c);
      if (k < SHOCK_N - 2) ellipse(g2, ox, oy, S2, CX, CY, RX + 3 + k * 8, RY + 2 + k * 6, c,
                                   function (t) { return ((t * 40) | 0) & 1; });
    });
  }
  function drawShock(g, ox, oy, S, since, len, col) {
    if (since < 0 || since >= len) return;
    var k = since / len, step = Math.min(SHOCK_N - 1, (k * SHOCK_N) | 0);
    g.globalAlpha = 1 - k * 0.8;
    blitT(g, shockLayer(step), ox, oy, S, col);
    g.globalAlpha = 1;
  }
  function drawCircle(g, e, d) {
    var S = d.S, o = orig(e, d), ox = o.x, oy = o.y, now = d.now, i;
    origin.x = ox; origin.y = oy; origin.S = S;
    var z = circleScale(), scaled = z < 0.999;
    if (scaled) {
      g.save(); g.translate(ox + CX * S, oy + CY * S);
      g.scale(z, z); g.translate(-(ox + CX * S), -(oy + CY * S));
    }
    var st = circleState(), lit = st === 'lit' ? dbg.rings : 0;
    var cols: any = circleColours(st, lit, now);
    var bm = slow ? null : circleBitmap(st, cols, cols.key);
    if (!bm) { drawCircleSlow(g, ox, oy, S, st, lit, cols); }
    else {
      var sm = g.imageSmoothingEnabled;
      g.imageSmoothingEnabled = false;
      g.drawImage(bm, ox + CBX * S, oy + CBY * S, CBW * S, CBH * S);
      if (sm) g.imageSmoothingEnabled = sm;
    }
    /* lit rings carry a hot core that runs round them */
    if (lit > 0 && !still()) {
      var run0 = (now / 6) % 360;
      for (i = 0; i < 10; i++) {
        var a = (run0 + i * 36) * Math.PI / 180;
        P(g, ox, oy, S, CX + Math.cos(a) * RX, CY + Math.sin(a) * RY, 1, 1, '#FFC890');
      }
    }
    if (run && !still()) {
      var t = run.t;
      for (i = 0; i < dbg.rings; i++) drawShock(g, ox, oy, S, t - RING_T[i], 480, SHOCK_COL);
      drawShock(g, ox, oy, S, t - ERUPT_T, 640, SHOCK_HOT);
    }
    if (scaled) g.restore();
  }
  /* the original immediate-mode painter: the fallback with no canvas, and
     the reference the baked bitmap is checked against */
  function drawCircleSlow(g, ox, oy, S, st, lit, cols) {
    var L = circlePainters(st === 'cracked' ? GAP_CRACKED : null, st === 'cracked' ? 'cracked' : 'normal');
    g.globalAlpha = 0.5;
    P_SCORCH(g, ox, oy, S);
    g.globalAlpha = 1;
    if (cols[0]) L.glow(g, ox, oy, S, cols[0]);
    L.r0(g, ox, oy, S, cols[1]);
    L.r1(g, ox, oy, S, cols[2]);
    L.runes(g, ox, oy, S, cols[3]);
    L.star(g, ox, oy, S, cols[4]);
    L.inner(g, ox, oy, S, cols[5]);
    if (cols[6]) L.crack(g, ox, oy, S, cols[6]);
  }

  /* ── bloodstone cracks ─────────────────────────────────────────── */
  /* painter: cols = [shadow, glow]; the black line goes down first, the
     glow line (and its branch) over it, per segment */
  function paintCracks(g, ox, oy, S, cols, e, glowPaint?) {
    var seed = e.x * 31 + e.y * 7;
    var x = (e.x + 0.5) * TILE - 10, y = (e.y + 0.5) * TILE;
    for (var i = 0; i < 6; i++) {
      var nx = x + 3 + Math.round(hash(seed + i) * 2), ny = y + Math.round((hash(seed + i + 50) - 0.5) * 6);
      line(g, ox, oy, S, x, y + 1, nx, ny + 1, cols[0]);
      line(g, ox, oy, S, x, y, nx, ny, cols[1]);
      if (hash(seed + i + 90) > 0.6) line(g, ox, oy, S, nx, ny, nx + 2, ny + 3, cols[1]);
      x = nx; y = ny;
    }
  }
  function drawCracks(g, e, d) {
    var S = d.S, o = orig(e, d);
    var glow = dead() ? '#3A1418' : rampAt(R_CRACK, 0.25 + near * 0.5 * pulse(d.now, 0.5 + near));
    var bx = Math.floor((e.x + 0.5) * TILE - 10) - 3, by = Math.floor((e.y + 0.5) * TILE) - 26;
    var b = slow ? null : bakeRoles('cracks:' + e.x + ',' + e.y, bx, by, 48, 56, 2,
                                    function (g2, ox, oy, S2, cols) { paintCracks(g2, ox, oy, S2, cols, e); });
    if (!b || !b.roles) { paintCracks(g, o.x, o.y, S, ['#050204', glow], e); return; }
    var sm = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    /* shadow + glow composed once per glow step: one drawImage */
    var cc = b.cc || (b.cc = {}), c = cc[glow];
    if (!c) {
      c = cc[glow] = mkc(48, 56);
      var t = c.getContext('2d');
      t.drawImage(tintC(b.roles[0], '#050204'), 0, 0); t.drawImage(tintC(b.roles[1], glow), 0, 0);
      b.roles[1].tc = null; b.roles[1].tcn = 0;
    }
    g.drawImage(c, o.x + bx * S, o.y + by * S, 48 * S, 56 * S);
    if (sm) g.imageSmoothingEnabled = sm;
  }

  /* ── the hall ────────────────────────────────────────────────────
     ONE floor entity (scalfloor v:'hall' at 0,0, FIRST in the room's
     list so it is under every other decal) paints the whole room into a
     1x canvas, once per state (burning / after). Everything in it points
     at the altar: the flags are laid in rings round the circle, blood
     channels run in along the joints, the round step carries the runner
     up to the brimstone groove, and behind it stand four rows of wall
     with her eye carved in the middle. The stone is the castle's
     (NEU.castleKit). Live on top: the molten groove and its hot core
     (tinted from stepped ramps), the eye's iris, ten sparks and the
     candles. */
  var HW = 29 * TILE, HH = 17 * TILE, WALL = 4 * TILE;
  var OBS = { mort: '#0E0A13', hi: '#5E5068', lo: '#221B29', t: ['#3A3142', '#41374A', '#342C3C', '#473C50'], burnt: ['#30263A', '#372B40', '#292032'],
              gold: '#B8903A', goldHi: '#E4C46A', goldLo: '#6E5020', out: '#08060B', lip: '#6A5870', bed: '#2A0608', crust: '#1C1216', crustHi: '#3A1A18', blood: '#54141C', bloodLo: '#2C0A12' };
  function kit() { return NEU.castleKit; }
  /* integer hash for the paint: same cell, same slab, every bake */
  function ih(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /* The brimstone groove: a channel inlaid round the circle, outside its
     outer ring (outline / stone bed / molten band, as ellipse radii).
     ringRows() walks an elliptic annulus row by row. */
  var GRV = { out: [RX + 13, RY + 10, RX + 6, RY + 4], bed: [RX + 12, RY + 9, RX + 7, RY + 5],
              hot: [RX + 11, RY + 8, RX + 8, RY + 6] };
  var STEPS = [[RX + 50, RY + 33], [RX + 32, RY + 21]];
  function ringRows(r, fn) {
    var rxo = r[0], ryo = r[1], rxi = r[2], ryi = r[3];
    for (var y = -ryo; y <= ryo; y++) {
      var ko = 1 - (y * y) / ((ryo + 0.5) * (ryo + 0.5));
      if (ko <= 0) continue;
      var wo = Math.round(rxo * Math.sqrt(ko)), ki = 1 - (y * y) / ((ryi + 0.5) * (ryi + 0.5));
      if (ki <= 0) { fn(CY + y, CX - wo, 2 * wo); continue; }
      var wi = Math.round(rxi * Math.sqrt(ki));
      if (wo > wi) { fn(CY + y, CX - wo, wo - wi); fn(CY + y, CX + wi, wo - wi); }
    }
  }
  /* the groove's centre line, sampled once: the sparks ride it */
  var SPK = (function () {
    var out = [], n = 420, lx = null, ly = null;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, x = Math.round(CX + Math.cos(a) * (RX + 9)), y = Math.round(CY + Math.sin(a) * (RY + 7));
      if (x === lx && y === ly) continue;
      lx = x; ly = y; out.push(x, y);
    }
    return out;
  })();
  /* candles stuck to the floor and the foot of the wall: [x, foot y, height] */
  var CANDLES = (function () {
    var out = [], i;
    for (i = 0; i < 12; i++) {
      var a = (i + 0.5) / 12 * Math.PI * 2;
      if (Math.sin(a) < -0.75) continue;                                   /* behind the altar there is wall */
      out.push([Math.round(CX + Math.cos(a) * (RX + 21)), Math.round(CY + Math.sin(a) * (RY + 14)), 4 + (i * 5) % 4]);
    }
    for (i = -1; i < 2; i += 2) out.push([CX + i * 30, WALL + 2, 9], [CX + i * 34, WALL + 3, 6], [CX + i * 39, WALL + 2, 7], [CX + i * 43, WALL + 4, 4]);
    return out;
  })();
  var EYE_X = CX, EYE_Y = 27, EYE_HW = 21, EYE_HH = 8;
  function eyeRow(r) { return Math.round(EYE_HW * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(r) / (EYE_HH + 0.5), 1.5)))); }

  /* a bent, tapering solid: pts are [x, y, radius], lit from the top left, ribbed every few px */
  function tube(R, pts, p, rib) {
    var buf = {}, near2 = {}, n = 0, i, k, x, y;
    for (i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], len = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
      for (k = 0; k < len; k++, n++) {
        var t = k / len, cx = a[0] + (b[0] - a[0]) * t, cy = a[1] + (b[1] - a[1]) * t, r = a[2] + (b[2] - a[2]) * t;
        for (y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
          var dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, q = dx * dx + dy * dy, key = x + ',' + y;
          if (q > 1) { if (q < Math.pow(1 + 1 / r, 2) && buf[key] === undefined) buf[key] = 0; continue; }
          if (near2[key] !== undefined && near2[key] <= q) continue;       /* the slice whose axis is nearest shades the pixel */
          near2[key] = q;
          var l = -dx * 0.6 - dy * 0.55 + Math.sqrt(1 - q) * 0.45;
          buf[key] = Math.max(1, Math.min(6, Math.round(2.4 + l * 3.6) - (rib && n % rib < 2 ? 1 : 0)));
        }
      }
    }
    for (var c in buf) { var xy = c.split(','); R(+xy[0], +xy[1], 1, 1, p[buf[c]]); }
  }
  function mirror(pts) { return pts.map(function (q) { return [-q[0], q[1], q[2]]; }); }

  /* the floor: rings of flags round the circle, foreshortened like it */
  function paintFlags(R) {
    var K = kit(), w = HW, h = HH - WALL, J = new Uint8Array(w * h), C = new Uint8Array(w * h), x, y, sq = RY / RX;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var dx = x - CX + 0.5, dy = (y + WALL - CY + 0.5) / sq, r = Math.hypot(dx, dy) + 0.01, ring = Math.floor((r + 6) / 21), at = (r + 6) - ring * 21;
      var n = Math.max(6, Math.round(2 * Math.PI * ring * 21 / 36)), a = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) * n + (ring & 1) * 0.5 + ih(ring, 3, 90) * 0.4, f = a - Math.floor(a), wd = Math.floor(a) % n;
      var px = 1.05 / (Math.abs(dx / r) + Math.abs(dy / r) * sq), side = 1.05 / (Math.abs(dy / r) + Math.abs(dx / r) * sq);
      J[y * w + x] = at < px || f * (2 * Math.PI * r / n) < side ? 1 : 0;
      C[y * w + x] = r < RX + 6 ? 8 + (ih(ring, wd, 91) * 3 | 0) : ih(ring, wd, 92) < 0.1 ? 4 : ih(ring, wd, 91) * 4 | 0;
    }
    function j(xx, yy) { return xx < 0 || yy < 0 || xx >= w || yy >= h ? 1 : J[yy * w + xx]; }
    K.field(R, 0, WALL, w, h, function (px2, py) {
      var yy = py - WALL, i = yy * w + px2, c = C[i], burnt = c >= 8;
      if (J[i]) return OBS.mort;
      if (c === 4) return j(px2, yy - 1) ? OBS.mort : OBS.lo;                  /* a flag that has sunk */
      if (j(px2, yy - 1) || j(px2 - 1, yy)) return burnt ? '#4E3F58' : OBS.hi;
      if (j(px2, yy + 1) || j(px2 + 1, yy)) return burnt ? '#1C1524' : OBS.lo;
      var worn = K.vn(px2, py, 11, 330);
      if (burnt) return OBS.burnt[c - 8];
      return worn > 0.8 ? '#4E4258' : worn < 0.12 ? '#2A2231' : OBS.t[c];
    });
  }

  function paintHall(g, ox, oy, S, grid, cold) {
    var K = kit();
    function R(x, y, w, h, c) { if (w > 0 && h > 0) { g.fillStyle = c; g.fillRect(ox + x * S, oy + y * S, w * S, h * S); } }
    R(0, 0, HW, HH, '#120D17');
    if (!K) return;
    var i, k, x, y, W0 = TILE, W1 = HW - TILE;
    paintFlags(R);
    /* blood channels run in along eight joints */
    for (i = 0; i < 8; i++) {
      var a = (i + 0.5) / 8 * Math.PI * 2;
      if (Math.sin(a) < -0.5) continue;
      for (k = RX + 16; k < 250; k++) {
        x = Math.round(CX + Math.cos(a) * k + (ih(k >> 3, i, 93) - 0.5) * 1.6); y = Math.round(CY + Math.sin(a) * k * RY / RX);
        if (x < W0 + 2 || x > W1 - 3 || y > HH - TILE - 3) break;
        R(x, y, 2, 2, OBS.bloodLo); R(x, y, 1, 1, cold ? '#241018' : OBS.blood); R(x, y + 2, 2, 1, OBS.hi);
      }
    }
    /* the runner: wine and old gold, burnt off where the groove begins */
    for (y = CY + RY + 8; y < HH; y++) {
      var d0 = y - (CY + RY + 8), burn = d0 < 16 ? Math.round((16 - d0) * ih(3, y >> 1, 94) * 0.9) : 0;
      for (i = -17; i < 17; i++) {
        var e = Math.min(i + 17, 16 - i), hot = d0 < 20 && ih((i + 40) >> 1, y >> 1, 95) * 20 > d0;
        if (e < burn || hot) { if (ih(i + 40, y, 96) < 0.05 && d0 < 16 && !cold) R(CX + i, y, 1, 1, '#A82A18'); continue; }
        var m = (y % 28) - 14, z = Math.abs(i + 0.5), v = Math.abs(m), eye = v / 4.6 + (z / 9.4) * (z / 9.4);
        R(CX + i, y, 1, 1, e === 0 ? K.GOLD[(y >> 1) & 1 ? 4 : 3] : e === 1 ? K.WINE[1] : e < 5 ? ((i + y) & 3) === 0 ? K.GOLD[3] : K.WINE[2] : e === 5 ? K.GOLD[2] : e === 6 ? K.WINE[1] :
          eye < 1 ? eye > 0.76 ? K.GOLD[4] : Math.hypot(z, v) > 3.1 ? K.WINE[1] : z < 1 ? K.WINE[0] : K.GOLD[5] : (z / 5 + v / 7) > 2.75 && z < 4 ? K.WINE[4] : K.WINE[3]);
      }
    }
    /* two round steps up to the circle; you only ever see the near faces */
    STEPS.forEach(function (st, n) {
      for (x = -st[0]; x <= st[0]; x++) {
        var ye = Math.round(CY + st[1] * Math.sqrt(1 - (x * x) / (st[0] * st[0] + 1))), rug = Math.abs(x + 0.5) < 17, X = CX + x;
        if (ye < CY + 6) continue;
        K.ink(g, X, ye + 6, 1, 4, '#050307', 0.45);
        if (rug) { K.ink(g, X, ye - 1, 1, 1, '#F0B0B8', 0.35); K.ink(g, X, ye, 1, 6, '#050307', 0.5); continue; }
        R(X, ye - 1, 1, 1, '#A08CAA'); R(X, ye, 1, 1, '#6E5C78'); R(X, ye + 1, 1, 4, '#2A2132'); R(X, ye + 5, 1, 1, OBS.out);
        var u = (x + 400) % 14;
        if (n && (u === 5 || u === 7)) R(X, ye + 2, 1, 2, cold ? '#3A2A34' : '#8A1E1E'); else if (u === 0) R(X, ye + 1, 1, 4, '#120D17');
      }
    });
    /* the groove (its molten band is the live mask) and the gold set round it */
    ringRows(GRV.out, function (yy, x0, w) { R(x0, yy, w, 1, OBS.out); });
    ringRows(GRV.bed, function (yy, x0, w) { R(x0, yy, w, 1, cold ? OBS.crust : OBS.bed); });
    if (cold) ringRows(GRV.hot, function (yy, x0, w) { if (ih(x0, yy, 41) < 0.4) R(x0 + ((ih(x0, yy, 42) * w) | 0), yy, 1, 1, OBS.crustHi); });
    ellipse(g, ox, oy, S, CX, CY, RX + 14, RY + 11, OBS.lip); ellipse(g, ox, oy, S, CX, CY, RX + 15, RY + 12, K.GOLD[3], function (t) { return ((t * 96) | 0) % 4 === 3; });
    /* wall tops at the sides, and shade under everything that stands up */
    for (y = 0; y < HH; y += 8) for (i = 0; i < 2; i++) {
      x = i ? W1 : 0; R(x, y, TILE, 8, '#120E19'); R(x, y, TILE, 1, '#1E1828'); R(x + ((y * 5) % 13), y, 1, 8, '#0A0810');
      R(i ? W1 : W0 - 5, y, 5, 8, '#2C2438'); R(i ? W1 : W0 - 1, y, 1, 8, '#5A4C66'); R(i ? W1 : W0 - 5, y, 5, 1, '#3E344C');
    }
    for (x = 0; x < HW; x += 12) if (Math.abs(x - CX + 6) > 24) { R(x, HH - TILE, 12, TILE, '#120E19'); R(x, HH - TILE, 12, 5, '#2C2438'); R(x, HH - TILE, 12, 1, '#5A4C66'); R(x, HH - TILE, 1, 5, '#0A0810'); }
    K.ink(g, W0, WALL, 4, HH - WALL - TILE, '#050307', 0.45); K.ink(g, W1 - 4, WALL, 4, HH - WALL - TILE, '#050307', 0.45);
    paintNorth(R, g, W0, W1, cold);
    if (cold) {
      /* after: rubble off the broken circle, and three small pale flowers; the room is allowed to be quiet now */
      [[-58, -8], [-34, 5], [-52, 22], [48, 12], [60, -4], [38, 28], [-20, 34], [16, 38]].forEach(function (q) { R(CX + q[0], CY + q[1], 4, 3, OBS.out); R(CX + q[0], CY + q[1], 3, 2, '#4A4048'); R(CX + q[0], CY + q[1], 2, 1, '#6E6070'); });
      flower(R, CX - 12, CY + RY + 14); flower(R, CX + 70, CY + 30); flower(R, 60, 236);
    } else CANDLES.forEach(function (q) { K.ink(g, q[0] - 3, q[1] - 1, 7, 3, '#050307', 0.5); R(q[0] - 3, q[1] - 1, 7, 2, '#9C8068'); R(q[0] - 2, q[1] - 1, 4, 1, '#CDB694'); K.candle(R, q[0] - 1, q[1], q[2], 3); });
  }
  function flower(R, x, y) {
    R(x, y + 1, 1, 3, '#3A5A3A'); R(x + 1, y + 3, 1, 1, '#4A6E4A');
    R(x - 1, y, 3, 1, '#C8B8E8'); R(x, y - 1, 1, 3, '#C8B8E8'); R(x, y, 1, 1, '#FFF2C4');
  }
  function paintNorth(R, g, x0, x1, cold) {
    var K = kit(), p = K.GRAVE, s;
    K.masonry(R, g, x0, x1, WALL, p, 8);
    R(x0, 0, x1 - x0, 5, '#120E19');
    for (s = -1; s < 2; s += 2) {
      [102, 138, 174].forEach(function (q, n) { K.lancet(R, CX + s * q, WALL, 18, 42 - n * 2, p, cold ? ['#1A1420', '#221A2A', '#2C2436', '#362C40'] : K.glass.ember); });
      [54, 84, 120, 156].forEach(function (q) { K.buttress(R, g, CX + s * q, WALL, 60); });
      var torn = cold && s > 0;
      K.cloth(R, g, CX + s * 84 - 7, 10, 14, torn ? 17 : 44, K.WINE, K.GOLD, !torn);
      if (torn) { R(CX + 76, WALL + 9, 20, 6, OBS.out); R(CX + 77, WALL + 9, 17, 4, K.WINE[3]); R(CX + 79, WALL + 10, 6, 1, K.WINE[5]); R(CX + 86, WALL + 12, 7, 1, K.GOLD[4]); }
      K.cobweb(R, g, s < 0 ? x0 : x1, 10, s > 0);
      paintPlaque(R, CX + s * 64, s > 0);
    }
    K.ink(g, x0, 5, x1 - x0, 8, '#050307', 0.55); K.ink(g, x0, 13, x1 - x0, 8, '#050307', 0.3);
    paintEye(R, g, cold);
  }
  /* her eye: forty blades of black stone round a gilt lid, horns over it. The iris is the live mask;
     it wakes as you come close and goes wide open when hers does. It weeps into the groove. */
  function paintEye(R, g, cold) {
    var K = kit(), p = K.GRAVE, r, horn = [[22, 40, 6], [40, 34, 5.5], [48, 20, 4], [44, 8, 2.6], [36, 1, 1]].map(function (q) { return [q[0], q[1], q[2]]; });
    K.ink(g, EYE_X - 46, 0, 92, WALL, '#050307', 0.4);
    K.field(R, EYE_X - 44, 0, 88, WALL, function (px, py) {
      var dx = px - EYE_X + 0.5, dy = (py - EYE_Y + 0.5) * 1.25, q = Math.hypot(dx * 0.86, dy), a = (Math.atan2(dy, dx) / Math.PI + 1) * 20, n = Math.floor(a), f = a - n;
      var reach = n % 4 === 0 ? 42 : n & 1 ? 30 : 36, taper = (q - 14) / (reach - 14);
      if (q > reach || Math.abs(f - 0.5) > 0.5 - taper * 0.42) return null;
      return f < 0.5 - taper * 0.3 ? p[dy < 0 ? 6 : 5] : f < 0.56 ? p[4] : p[dy < 0 ? 2 : 1];
    });
    [horn, mirror(horn)].forEach(function (h) { tube(R, h.map(function (q) { return [EYE_X + q[0], q[1], q[2]]; }), ['#08060B', '#1C1622', '#2E2536', '#463A50', '#665672', '#8E7C98', '#B8A8BE'], 7); });
    for (r = -EYE_HH - 2; r <= EYE_HH + 2; r++) {
      var hw = eyeRow(r * EYE_HH / (EYE_HH + 2)) + 4;
      R(EYE_X - hw, EYE_Y + r, hw * 2, 1, OBS.out);
      R(EYE_X - hw + 1, EYE_Y + r, hw * 2 - 2, 1, r < 0 ? K.GOLD[5] : K.GOLD[3]); R(EYE_X - hw + 1, EYE_Y + r, 1, 1, K.GOLD[6]);
    }
    for (r = -EYE_HH; r <= EYE_HH; r++) { hw = eyeRow(r); if (hw) { R(EYE_X - hw - 1, EYE_Y + r, hw * 2 + 2, 1, OBS.out); R(EYE_X - hw, EYE_Y + r, hw * 2, 1, cold ? '#1A1218' : '#24060C'); } }
    if (cold) { R(EYE_X - 20, EYE_Y, 40, 1, '#4A3E4C'); R(EYE_X - 16, EYE_Y + 1, 32, 1, OBS.out); K.crack(R, EYE_X + 6, 2, 46, 5, OBS.out, p[5]); }
    /* what it weeps: a basin, a spout, a runnel down to the groove */
    R(EYE_X - 9, 41, 18, 5, OBS.out); R(EYE_X - 8, 41, 16, 1, K.GOLD[5]); R(EYE_X - 8, 42, 16, 3, K.GOLD[2]); R(EYE_X - 6, 42, 12, 1, cold ? OBS.crust : OBS.bed);
    R(EYE_X - 3, 45, 6, CY - RY - 8 - 45, OBS.out); R(EYE_X - 2, 45, 4, CY - RY - 7 - 45, cold ? OBS.crust : OBS.bed);
  }
  function paintPlaque(R, cx, scratched) {
    R(cx - 8, 34, 16, 13, OBS.out); R(cx - 7, 35, 14, 11, '#5A4626'); R(cx - 7, 35, 14, 1, '#96783E'); R(cx - 7, 45, 14, 1, '#382A14');
    R(cx - 6, 36, 1, 1, '#20160A'); R(cx + 5, 36, 1, 1, '#20160A'); R(cx - 6, 44, 1, 1, '#20160A'); R(cx + 5, 44, 1, 1, '#20160A');
    for (var i = 0; i < 3; i++) R(cx - 4, 38 + i * 2, i === 2 ? 5 : 8, 1, '#20160A');
    if (scratched) { R(cx - 6, 49, 3, 1, '#8A7A90'); R(cx - 2, 50, 4, 1, '#8A7A90'); R(cx + 3, 49, 3, 1, '#8A7A90'); }
  }
  /* the live masks: painted in their 5th argument (see tintC). The
     molten band and its dashed hot core share one box and are composed
     into ONE canvas per ramp step (9 at most, built on first use). */
  var LV_X = CX - RX - 14, LV_Y = 40, LV_W = 2 * RX + 28, LV_H = CY + RY + 12 - 40;
  function lavaMask() {
    return bake('hall:lava', LV_X, LV_Y, LV_W, LV_H, function (g, ox, oy, S, c) {
      g.fillStyle = c;
      ringRows(GRV.hot, function (yy, x0, w) { g.fillRect(ox + x0 * S, oy + yy * S, w * S, S); });
      g.fillRect(ox + (EYE_X - 6) * S, oy + 42 * S, 12 * S, S);                                   /* the eye's basin */
      g.fillRect(ox + (EYE_X - 1) * S, oy + 45 * S, 2 * S, (CY - RY - 7 - 45) * S);                /* and what runs out of it */
    });
  }
  function coreMask() {
    return bake('hall:core', LV_X, LV_Y, LV_W, LV_H, function (g, ox, oy, S, c) {
      g.fillStyle = c;
      for (var i = 0; i < SPK.length; i += 2) if (((i >> 1) % 9) < 5) g.fillRect(ox + SPK[i] * S, oy + SPK[i + 1] * S, S, S);
    });
  }
  var LAVA_C = [];
  function lavaComp(li) {
    var c = LAVA_C[li];
    if (c !== undefined) return c;
    var lm = lavaMask(), cm = coreMask(), a = tintC(lm, R_LAVA[li]), b = tintC(cm, R_CORE[Math.round(li * 0.85)]);
    if (!a || !b) return (LAVA_C[li] = null);
    c = mkc(LV_W, LV_H);
    var t = c.getContext('2d');
    t.drawImage(a, 0, 0); t.drawImage(b, 0, 0);
    /* the per-step tints were only scaffolding for this canvas */
    lm.tc = null; lm.tcn = 0; cm.tc = null; cm.tcn = 0;
    return (LAVA_C[li] = c);
  }
  /* the iris: how far the lids are open is baked (0..8 rows either side), the colour is a ramp step */
  function irisMask(open) {
    return bake('hall:iris:' + open, EYE_X - 24, EYE_Y - 10, 48, 20, function (g, ox, oy, S, c) {
      g.fillStyle = c;
      for (var r = -open; r <= open; r++) {
        var hw = Math.min(eyeRow(r), Math.round(9.5 * Math.sqrt(Math.max(0, 1 - r * r / 90)))), slit = Math.abs(r) < 7 ? 1 : 0;
        if (hw > slit) { g.fillRect(ox + (EYE_X - hw) * S, oy + (EYE_Y + r) * S, (hw - slit) * S, S); g.fillRect(ox + (EYE_X + slit) * S, oy + (EYE_Y + r) * S, (hw - slit) * S, S); }
        if (Math.abs(r) === open) g.fillRect(ox + (EYE_X - eyeRow(r)) * S, oy + (EYE_Y + r) * S, eyeRow(r) * 2 * S, S);
      }
    });
  }
  function drawHall(g, e, d) {
    var room = d.room && d.room.grid ? d.room : (d.api && d.api.room);
    if (!room || !room.grid) return;
    var S = d.S, o = orig(e, d), cold = dead(), now = d.now, grid = room.grid, i;
    origin.x = o.x; origin.y = o.y; origin.S = S;
    blit(g, bake(cold ? 'hall:cold' : 'hall:hot', 0, 0, HW, HH, function (g2, ox, oy, S2) { paintHall(g2, ox, oy, S2, grid, cold); }),
         o.x, o.y, S);
    if (cold) return;
    var lv = run ? 1 : 0.3 + 0.25 * pulse(now, 0.45) + 0.45 * near, li = Math.round(clamp(lv) * 8);
    var lc = slow ? null : lavaComp(li);
    if (lc) g.drawImage(lc, o.x + LV_X * S, o.y + LV_Y * S, LV_W * S, LV_H * S);
    else { blitT(g, lavaMask(), o.x, o.y, S, R_LAVA[li]); blitT(g, coreMask(), o.x, o.y, S, R_CORE[Math.round(li * 0.85)]); }
    var sg = run ? (dbg.eye > 0 ? 1 : 0.55 + 0.1 * dbg.rings) : 0.3 + 0.55 * near * pulse(now, 0.4 + near);
    blitT(g, irisMask(run ? 8 : 2 + Math.round(near * 5)), o.x, o.y, S, rampAt(R_SIGIL, sg));
    if (kit()) for (i = 0; i < CANDLES.length; i++) kit().wick(g, o.x + CANDLES[i][0] * S, o.y + (CANDLES[i][1] - CANDLES[i][2]) * S, S, now, i * 3);
    if (still()) return;
    /* sparks running round the groove */
    var n = SPK.length >> 1, step = (now / 40) | 0;
    g.fillStyle = '#FFE6B0';
    for (i = 0; i < 10; i++) {
      var k = ((step + i * 29) % n) * 2;
      g.fillRect(o.x + SPK[k] * S, o.y + SPK[k + 1] * S, S, S);
    }
  }

  /* ── the altar ─────────────────────────────────────────────────── */
  /* black rock waisted like an anvil on two slabs, bent horns, a tongue
     of gold wound across it and one red stone that looks back: static,
     baked once, in altar-relative px. Its runes are a mask tinted from a
     ramp; the fire and the heart are live. */
  var BRIM = ['#9A1016', '#E22C1A', '#FF7426', '#FFB040'];
  var HORN_P = ['#08060B', '#241C2C', '#3C3246', '#5A4C66', '#80708C', '#A896B2', '#D2C6D6'];
  function paintAltarStone(g, x, y, S) {
    var K = kit(), i, s;
    function R(px, py, w, h, c) { g.fillStyle = c; g.fillRect(x + px * S, y + py * S, w * S, h * S); }
    if (!K) { R(-26, -30, 52, 30, '#2A1A28'); return; }
    var p = HORN_P;
    [[-31, -9, 62, 9], [-25, -17, 50, 9]].forEach(function (q) {
      R(q[0] - 1, q[1] - 1, q[2] + 2, q[3] + 2, OBS.out); R(q[0], q[1], q[2], 3, p[4]); R(q[0], q[1], q[2], 1, p[6]); R(q[0], q[1] + 3, q[2], 1, K.GOLD[4]); R(q[0], q[1] + 4, q[2], q[3] - 4, p[2]); R(q[0], q[1] + 4, 1, q[3] - 4, p[4]); R(q[0], q[1] + q[3] - 1, q[2], 1, p[1]);
      for (i = q[0] + 7; i < q[0] + q[2] - 4; i += 8) R(i, q[1] + 4, 1, q[3] - 5, p[1]);
    });
    /* the anvil: broken facets, brighter up its left flank */
    K.field(R, -24, -40, 48, 23, function (px, py) {
      var v = (py + 40) / 22, hw = v < 0.14 ? 21 : 21 - 10 * Math.sin(Math.min(1, (v - 0.14) / 0.86) * Math.PI) * (v < 0.6 ? 1 : 0.92), u = (px + 0.5) / hw;
      if (Math.abs(u) > 1) return Math.abs(px + 0.5) < hw + 1 ? OBS.out : null;
      if (py === -40) return p[6]; if (v < 0.14) return p[u < -0.4 ? 5 : u < 0.5 ? 4 : 3];
      if (v < 0.19) return OBS.out;
      var facet = Math.floor((px + py * 0.7 + 60) / 6) + Math.floor((py - px * 0.4 + 80) / 7), t = 2.6 - u * 1.7 + (ih(facet, 7, 98) - 0.5) * 1.7;
      return p[Math.max(1, Math.min(5, Math.round(t)))];
    });
    for (s = -1; s < 2; s += 2) {
      var m = function (pts) { return s < 0 ? mirror(pts) : pts; };
      tube(R, m([[14, -34, 6], [25, -37, 5.6], [33, -46, 4.6], [34, -57, 3.2], [28, -66, 1.8], [23, -70, 0.8]]), p, 6);
      tube(R, m([[10, -39, 2.6], [13, -45, 1.8], [12, -51, 0.8]]), p, 0);
    }
    /* the gold: one long tongue across the front, curling up the right horn */
    tube(R, [[-20, -27, 1], [-11, -25, 2.4], [-2, -27, 3], [8, -32, 2.6], [18, -31, 2.2], [26, -37, 1.8], [30, -45, 0.8]], K.GOLD, 0);
    tube(R, [[4, -25, 1.8], [12, -23, 1.6], [19, -26, 0.8]], K.GOLD, 0);
    /* the stone */
    R(-4, -32, 8, 10, OBS.out); R(-3, -31, 6, 8, K.GOLD[2]); R(-2, -31, 4, 8, '#7A0E14'); R(-3, -29, 6, 4, '#7A0E14'); R(-2, -30, 4, 6, '#D8261A'); R(-1, -29, 2, 3, '#FF7A4A'); R(-1, -29, 1, 1, '#FFF0E0');
    /* skulls let into the lower slab */
    [-22, 0, 22].forEach(function (q) { R(q - 4, -6, 8, 6, OBS.out); R(q - 3, -5, 6, 3, '#A89E90'); R(q - 3, -5, 6, 1, '#CDC2B0'); R(q - 2, -4, 1, 1, OBS.out); R(q + 1, -4, 1, 1, OBS.out); R(q - 1, -2, 2, 1, '#A89E90'); });
  }
  function paintAltarRunes(g, x, y, S, c) {
    g.fillStyle = c;
    function R(px, py, w, h) { g.fillRect(x + px * S, y + py * S, w * S, h * S); }
    for (var i = 0; i < 6; i++) { R(-21 + i * 8, -12, 1, 3); R(-20 + i * 8, i & 1 ? -12 : -10, 2, 1); }
    R(-16, -5, 2, 1); R(-15, -4, 1, 2); R(-10, -5, 1, 3); R(9, -5, 2, 1); R(9, -4, 1, 2); R(14, -5, 1, 3);
  }
  /* a thin wisp of smoke off something that has gone out (3 rects) */
  function wisp(g, x, y, S, now, seed) {
    if (still()) return;
    g.globalAlpha = 0.35;
    g.fillStyle = '#6A6270';
    for (var i = 0; i < 3; i++) {
      var k = ((now / 1600 + seed * 0.37 + i / 3) % 1);
      g.fillRect(x + Math.round(Math.sin(now / 700 + i * 2 + seed) * 1.5) * S, y - Math.round(k * 16) * S, S, 2 * S);
    }
    g.globalAlpha = 1;
  }
  function drawAltar(g, e, d) {
    var S = d.S, x = d.sx, y = d.sy, now = d.now, cold = dead();
    blit(g, bake('altar:stone', -42, -74, 84, 78, function (g2, ox, oy, S2) { paintAltarStone(g2, ox, oy, S2); }), x, y, S);
    var rc = cold ? '#2A2028' : rampAt(R_RUNE, 0.3 + 0.7 * Math.max(near * pulse(now, 0.5 + near), run ? 1 : 0));
    blitT(g, bake('altar:runes', -42, -74, 84, 78, paintAltarRunes), x, y, S, rc);
    if (cold) {
      g.fillStyle = '#5A5058'; g.fillRect(x - 9 * S, y - 42 * S, 18 * S, 2 * S); g.fillStyle = '#7A6E78'; g.fillRect(x - 5 * S, y - 43 * S, 9 * S, S);
      g.fillStyle = '#4A3E4C'; g.fillRect(x - 3 * S, y - 31 * S, 6 * S, 8 * S); g.fillStyle = '#2C2434'; g.fillRect(x - S, y - 29 * S, 2 * S, 4 * S);   /* the stone has shut */
      wisp(g, x, y - 43 * S, S, now, 1);
      return;
    }
    /* brimstone fire between the horns */
    var big = run ? 9 : Math.round(near * 5);
    if (kit()) kit().blaze(g, x, y - 39 * S, S, 22, 22 + big, now, 3, BRIM);
    /* her heart, floating over the flame */
    var sh = NEU.sheets && NEU.sheets.heart;
    if (sh && NEU.sheetDraw) {
      var bob = still() ? 0 : Math.round(Math.sin(now / 420) * 2);
      NEU.sheetDraw(g, 'heart', x, y - (66 + bob + big) * S, { scale: Math.max(1, Math.round(S / 3)), anchor: 'feet', now: now, glow: !!run });
    }
  }

  /* ── the piers: the long hall's, two whole and two broken ──────── */
  function drawPillar(g, e, d) {
    var K = kit(), s = K && K.props.pier(), h = e.h || 28;
    if (!s || !s.cv) return;
    blit(g, bake('pillar:' + e.x + ':' + e.y, -s.ax - 8, -s.ay, s.w + 16, s.h, function (g2, ox, oy, S2) {
      function Q(px, py, w, hh, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, hh * S2); }
      if (!e.broken) { g2.drawImage(s.cv, ox - s.ax * S2, oy - s.ay * S2, s.w * S2, s.h * S2); return; }
      for (var x = 0; x < s.w; x++) {                                       /* snapped off: every column ends where the stone let go */
        var cut = h + Math.round((hash(e.x * 7 + (x >> 2)) - 0.5) * 9 + (x - s.w / 2) * 0.25), top = s.ay - cut;
        g2.drawImage(s.cv, x, top, 1, s.h - top, ox + (x - s.ax) * S2, oy - cut * S2, S2, (s.h - top) * S2);
        if (Math.abs(x - s.ax) < 11) Q(x - s.ax, -cut, 1, 2, '#9D90A2');
      }
      [[-22, -3, 8, 6], [-16, 0, 5, 3], [14, -4, 9, 7], [21, 0, 5, 3]].forEach(function (q) { Q(q[0], q[1] - 1, q[2], q[3], OBS.out); Q(q[0], q[1] - 1, q[2] - 1, q[3] - 1, '#50445C'); Q(q[0], q[1] - 1, q[2] - 1, 1, '#9D90A2'); });
    }), d.sx, d.sy, d.S);
  }

  /* ── brimstone braziers: a gilt dish held up by three horns ────── */
  function drawBrazier(g, e, d) {
    var S = d.S, x = d.sx, y = d.sy, now = d.now, K = kit();
    blit(g, bake('brazier:stand', -16, -30, 32, 34, function (g2, ox, oy, S2) {
      function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
      if (!K) return;
      K.ink(g2, ox - 11, oy - 1, 22, 4, '#050307', 0.5);
      K.turned(Q, 0, -14, [[1, 5, 1], [2, 3], [1, 5, 1], [2, 4], [4, 3], [1, 4], [1, 6, 1], [2, 8], [2, 10]], HORN_P);
      [1, -1].forEach(function (s) {
        tube(Q, [[s * 9, -17, 2.2], [s * 13, -21, 1.8], [s * 12, -28, 0.8]], HORN_P, 0);
      });
      Q(-12, -19, 24, 6, OBS.out); Q(-11, -19, 22, 1, K.GOLD[6]); Q(-11, -18, 22, 1, K.GOLD[4]); Q(-10, -17, 20, 2, K.GOLD[2]); Q(-7, -15, 14, 2, OBS.out); Q(-6, -15, 12, 1, K.GOLD[1]); Q(-10, -17, 4, 1, K.GOLD[5]);
      Q(-3, -17, 6, 4, OBS.out); Q(-2, -17, 4, 2, '#A89E90'); Q(-2, -16, 1, 1, OBS.out); Q(1, -16, 1, 1, OBS.out); Q(-1, -15, 2, 1, '#A89E90');
    }), x, y, S);
    if (dead()) { g.fillStyle = '#5A5058'; g.fillRect(x - 8 * S, y - 20 * S, 16 * S, S); wisp(g, x, y - 21 * S, S, now, e.x); return; }
    if (K) K.blaze(g, x, y - 18 * S, S, 18, 19 + Math.round(near * 5) + (run ? 5 : 0), now, e.x, BRIM);
  }

  /* ── wall sconces ──────────────────────────────────────────────── */
  function drawSconce(g, e, d) {
    var S = d.S, x = d.sx, y = d.sy, now = d.now;
    function R(px, py, w, h, c) { g.fillStyle = c; g.fillRect(x + px * S, y + py * S, w * S, h * S); }
    blit(g, bake('sconce', -6, -22, 12, 9, function (g2, ox, oy, S2) {
      function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
      Q(-3, -17, 6, 4, '#0B070D'); Q(-2, -16, 4, 2, '#6E5020'); Q(-2, -16, 4, 1, '#B8903A');
      Q(-1, -18, 2, 2, '#3A2C3A');
      Q(-5, -21, 10, 3, '#0B070D'); Q(-4, -21, 8, 1, '#E4C46A'); Q(-4, -20, 8, 1, '#8A6A2A');
    }), x, y, S);
    if (dead()) { wisp(g, x, y - 22 * S, S, now, e.x); return; }
    var w = still() ? 1 : (((now / 85) | 0) + e.x) % 3;
    R(-3, -24 - w, 6, 3 + w, '#B0101A');
    R(-2, -26 - w, 4, 4 + w, '#FF4A1A');
    R(-1, -27 - w, 2, 3, '#FFB070');
  }

  /* ── chains, and a gibbet on the longest ──────────────────────── */
  /* a chain is baked whole per (length, sway step): the sway is rounded
     to a whole px at its foot (-5..5) and spread down the links, so a
     swinging chain is one drawImage plus one for its end */
  var CHAIN_LEN = 66;
  function chainLayer(len, off) {
    return bake('chain:' + len + ':' + off, -7, 0, 15, len, function (g2, ox, oy, S2) {
      for (var i = 0; i < len; i += 3) {
        var cx = ox + Math.round(off * (i + 1.5) / len) * S2;
        g2.fillStyle = '#0B070D'; g2.fillRect(cx - S2, oy + i * S2, 3 * S2, 3 * S2);
        g2.fillStyle = (i / 3) & 1 ? '#4A4256' : '#6A6078';
        if ((i / 3) & 1) g2.fillRect(cx, oy + i * S2, S2, 3 * S2);
        else { g2.fillRect(cx - S2, oy + i * S2, S2, 3 * S2); g2.fillRect(cx + S2, oy + i * S2, S2, 3 * S2); }
      }
    });
  }
  function paintShackle(g2, ox, oy, S2) {
    function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
    Q(-3, 0, 6, 4, '#0B070D'); Q(-2, 0, 4, 1, '#5A5068'); Q(-2, 0, 1, 3, '#5A5068');
  }
  function paintCage(g2, ox, oy, S2) {
    function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
    Q(-1, 0, 2, 2, '#0B070D');
    Q(-6, 2, 12, 3, '#0B070D'); Q(-5, 2, 10, 1, '#6A6078');
    /* who is still in it */
    Q(-2, 6, 4, 4, '#0B070D'); Q(-2, 6, 3, 3, '#B8AEA0'); Q(-1, 7, 1, 1, '#1A1014');
    Q(0, 10, 1, 8, '#8A8078'); Q(-2, 11, 4, 1, '#8A8078'); Q(-2, 13, 4, 1, '#8A8078'); Q(-2, 15, 3, 1, '#7A7068');
    Q(4, 11, 1, 6, '#8A8078'); Q(5, 17, 1, 1, '#8A8078');                          /* an arm out through the bars */
    for (var bx = -6; bx <= 5; bx += 3) { Q(bx, 4, 1, 15, '#0B070D'); Q(bx, 5, 1, 13, (bx & 2) ? '#5A5068' : '#4A4256'); }
    Q(-6, 18, 12, 3, '#0B070D'); Q(-5, 18, 10, 1, '#6A6078');
  }
  function drawChain(g, e, d) {
    var S = d.S, x = d.sx, len = Math.min(CHAIN_LEN, e.len || 30), top = d.sy - (e.y + 1) * TILE * S;
    var sway = still() ? 0 : Math.sin(d.now / 1300 + e.x) * (1 + near * 2 + (run ? 2 : 0));
    var off = Math.max(-5, Math.min(5, Math.round(sway)));
    blit(g, chainLayer(len, off), x, top, S);
    var ex = x + off * S, ey = top + len * S;
    if (e.cage) blit(g, bake('chain:cage', -7, 0, 14, 22, paintCage), ex, ey, S);
    else blit(g, bake('chain:shackle', -3, 0, 6, 4, paintShackle), ex, ey, S);
  }

  /* ── her, spared ─────────────────────────────────────────────────
     Cross-legged on the floor with a cup of tea: head, hair and shoulders are her own
     sheet's idle frame, the lap and the spread robe are drawn to sit under it. */
  var WITCH = {
    top: [
      '.......aaaaaaa..........',
      '......abbcddccdd........',
      '......abccdecceda.......',
      '......acfgcfddfca.......',
      '.....abchgfddddfba......',
      '.....abcghaaddabfa......',
      '.....afcgagijjiaha......',
      '.....ahcgdkkkklaaa......',
      '....achbgcdkkkaca.......',
      '...maaaahgaaaaaacb......',
      '..amnoooagammmmaha......',
      '..ampqrraapmppaaaa......',
      '..ammssstsmpgnpsaa......',
      '...amnnptsmqniqmppa.....',
      '..mpqtrrsmmtiiqmaaa.....',
      '..amnpqssmaurtuamna.....'
    ],
    lap: [
      '.amnooonmmaqtpammnonma..',
      'amnoooonnmmapammnnoonma.',
      'amnnooonnnmaammnnooonnma',
      'ampqnnnmmaakkammmnnnqpma',
      'aapttqppmakkkkampqqttpaa',
      '.aaapppqqpaaaapqqpppaaa.',
      '....aaaaaaaaaaaaaaaa....'
    ],
    pal: { a: '#350515', b: '#514744', c: '#74706E', d: '#4D3D41', e: '#CCC3BD', f: '#8D8C8B', g: '#D3CBC1', h: '#ABA7A3', i: '#FD0910', j: '#62554E',
           k: '#776A64', l: '#837873', m: '#640B23', n: '#86111D', o: '#AC2C30', p: '#937D1E', q: '#B09F5A', r: '#FAE897', s: '#7C561F', t: '#E6C457', u: '#795C12' }
  };
  function paintRows(rows, lid?) {
    return function (g, x, y, S) {
      rows.forEach(function (row, j) {
        for (var i = 0; i < row.length; i++) {
          var k = row.charAt(i); if (k === '.') continue;
          if (lid && j === 6 && k === 'i') k = 'd';
          g.fillStyle = WITCH.pal[k]; g.fillRect(x + i * S, y + j * S, S, S);
        }
      });
    };
  }
  function paintCup(g, x, y, S) {
    function R(px, py, w, h, c) { g.fillStyle = c; g.fillRect(x + px * S, y + py * S, w * S, h * S); }
    R(-5, 2, 10, 2, '#08060B'); R(-4, 2, 8, 1, '#A89E90');                  /* saucer */
    R(-4, -3, 7, 5, '#08060B'); R(-3, -2, 5, 3, '#CDC2B0'); R(-3, 1, 5, 1, '#A89E90'); R(1, -1, 1, 2, '#A89E90'); R(-3, -2, 5, 1, '#5E2A18');
    R(3, -2, 2, 3, '#08060B'); R(3, -1, 1, 1, '#CDC2B0');
  }
  function drawWitch(g, e, d) {
    var S = d.S, x = d.sx - 12 * S, y = d.sy - 22 * S, now = d.now;
    var breath = !still() && now % 2400 > 1300 ? 1 : 0, lid = !still() && now % 4700 < 140;
    g.fillStyle = 'rgba(8,6,11,.5)'; g.fillRect(x + S, d.sy - S, 23 * S, 2 * S); g.fillRect(x + 4 * S, d.sy + S, 17 * S, S);
    blit(g, bake('witch:lap', 0, 0, 24, 7, paintRows(WITCH.lap)), x, y + 16 * S, S);
    blit(g, bake(lid ? 'witch:lid' : 'witch:top', 0, 0, 24, 16, paintRows(WITCH.top, lid)), x, y + breath * S, S);
    blit(g, bake('witch:cup', -6, -4, 12, 9, paintCup), d.sx + 18 * S, d.sy - S, S);
    wisp(g, d.sx + 17 * S, d.sy - 5 * S, S, now, 3);
  }

  /* ── skull piles ───────────────────────────────────────────────── */
  var SKULL = { rows: ['.kkk.', 'kwwwk', 'kdwdk', 'kwwwk', '.kwk.'],
                pal: { k: '#0B070D', w: '#B8AEA0', d: '#1A1014' } };
  var SKULL_DIM = { k: '#0B070D', w: '#7A7068', d: '#1A1014' };
  /* a pile is baked whole (one drawImage, was five stamps + two rects);
     some carry a stub of candle with a live flame */
  function drawSkulls(g, e, d) {
    var S = d.S, seed = e.x * 17 + e.y * 5;
    blit(g, bake('skulls:' + e.x + ',' + e.y, -10, -14, 21, 15, function (g2, ox, oy, S2) {
      function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
      for (var i = 0; i < 5; i++) {
        var dx = Math.round((hash(seed + i) - 0.5) * 12), dy = -Math.round(hash(seed + i + 20) * 4) - (i > 2 ? 3 : 0);
        var pal = i & 1 ? SKULL_DIM : SKULL.pal;
        for (var r = 0; r < 5; r++) for (var c = 0; c < 5; c++) {
          var ch = SKULL.rows[r].charAt(c);
          if (ch !== '.') Q(dx - 2 + c, dy - 5 + r, 1, 1, pal[ch]);
        }
      }
      Q(-6, -1, 2, 1, '#6A6058'); Q(4, -2, 3, 1, '#6A6058');
      if (e.candle) { Q(-1, -13, 3, 6, '#0B070D'); Q(0, -12, 1, 5, '#D8CCB0'); Q(0, -13, 1, 1, '#2A2020'); }
    }), d.sx, d.sy, S);
    if (e.candle && !dead()) {
      var f = still() ? 0 : ((d.now / 110 + e.x) | 0) % 2;
      g.fillStyle = '#FF5A1A'; g.fillRect(d.sx, d.sy - (15 + f) * S, S, (2 + f) * S);
      g.fillStyle = '#FFE0A0'; g.fillRect(d.sx, d.sy - 14 * S, S, S);
    }
  }

  /* ── vents and the pillars of brimstone ────────────────────────── */
  /* the column is baked whole in six wobble frames (26 x 85 world px);
     growing is a source crop, so a column is ONE drawImage (was ~115
     fillRects, ~690 a frame with all six up) */
  function paintErupt(f) {
    return function (g2, ox, oy, S2) {
      function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
      for (var j = 0; j < 80; j += 2) {
        var wob = Math.round(Math.sin(f / 6 * Math.PI * 2 + j * 0.3) * 1.5);
        var wide = 6 + (j < 8 ? 3 : 0) + ((j / 10) & 1) - (j > 66 ? 2 : 0) - (j > 72 ? 2 : 0);
        Q(-wide - 1 + wob, -4 - j, wide * 2 + 2, 2, '#5A0008');
        Q(-wide + wob, -4 - j, wide * 2, 2, '#A80E16');
        Q(-wide + 2 + wob, -4 - j, wide * 2 - 4, 2, '#FF3A1A');
        if (wide > 4) Q(-wide + 4 + wob, -4 - j, wide * 2 - 8, 2, '#FF8A3A');
        Q(-1 + wob, -4 - j, 2, 2, j % 6 ? '#FFC890' : '#FFF0D0');
      }
    };
  }
  function paintSplash(g2, ox, oy, S2) {
    function Q(px, py, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + px * S2, oy + py * S2, w * S2, h * S2); }
    Q(-11, -5, 22, 4, '#5A0008'); Q(-9, -6, 18, 4, '#C0101A'); Q(-7, -7, 14, 3, '#FF5A1A'); Q(-4, -7, 8, 1, '#FFC890');
    Q(-13, -3, 2, 1, '#FF5A1A'); Q(11, -4, 2, 1, '#FF5A1A');
  }
  function drawVent(g, e, d) {
    var S = d.S, x = d.sx, y = d.sy, now = d.now, n = e.n || 0;
    function R(px, py, w, h, c) { g.fillStyle = c; g.fillRect(x + px * S, y + py * S, w * S, h * S); }
    var on = erupted() > n;
    blit(g, bake('vent:rim', -11, -11, 22, 13, function (g2, ox, oy, S2) {
      for (var j = -5; j <= 5; j++) {
        var hw = Math.round(10 * Math.sqrt(1 - j * j / 30.5)), in2 = Math.round(7.5 * Math.sqrt(Math.max(0, 1 - j * j / 12.5)));
        g2.fillStyle = OBS.out; g2.fillRect(ox - hw * S2, oy + (j - 5) * S2, hw * 2 * S2, S2);
        g2.fillStyle = j < 0 ? '#50445C' : '#80708C'; g2.fillRect(ox - (hw - 1) * S2, oy + (j - 5) * S2, (hw - 1) * 2 * S2, S2);
        if (Math.abs(j) < 4) { g2.fillStyle = OBS.out; g2.fillRect(ox - in2 * S2, oy + (j - 5) * S2, in2 * 2 * S2, S2); }
      }
    }), x, y, S);
    blitT(g, bake('vent:glow', -11, -11, 22, 13, function (g2, ox, oy, S2, c) {
      g2.fillStyle = c;
      for (var j = -2; j <= 2; j++) for (var i = -6; i < 6; i++) if ((i + 6) % 3 !== 2 && Math.hypot((i + 0.5) / 7, j / 3) < 1) g2.fillRect(ox + i * S2, oy + (j - 5) * S2, S2, S2);
    }), x, y, S, dead() ? '#1A1418' : on ? '#FF6A2A' : rampAt(R_VENT, near));
    if (!on) return;
    var since = T() - (ERUPT_T + n * ERUPT_STEP), hgt = Math.round(78 * clamp(since / 240)) & ~1;
    blit(g, bake('erupt:splash', -13, -8, 26, 8, paintSplash), x, y, S);
    if (hgt <= 0) return;
    var f = still() ? 0 : (((now / 70) | 0) + n) % 6;
    var b = bake('erupt:' + f, -13, -84, 26, 85, paintErupt(f));
    if (b.cv && !slow) {
      g.drawImage(b.cv, 0, 82 - hgt, 26, hgt, x - 13 * S, y + (-2 - hgt) * S, 26 * S, hgt * S);
      return;
    }
    for (var j = 0; j < hgt; j += 2) {
      var wob = still() ? 0 : Math.round(Math.sin(now / 70 + j * 0.3 + n) * 1.5);
      var wide = 6 + (j < 8 ? 3 : 0) + ((j / 10) & 1) - (j > hgt - 12 ? 2 : 0);
      R(-wide + wob, -4 - j, wide * 2, 2, '#A80E16');
      R(-wide + 2 + wob, -4 - j, wide * 2 - 4, 2, '#FF3A1A');
      R(-1 + wob, -4 - j, 2, 2, j % 6 ? '#FFC890' : '#FFF0D0');
    }
  }

  /* ── lights: brimstone red, redder and wider the closer you are ── */
  function lightAt(e, p) {
    if (dead()) return null;
    var boost = run ? 1 : 0;
    if (e.v === 'brazier') return { r: 66 + 24 * p + 20 * boost, col: rampAt(R_BRZ, p), glow: 0.28 + 0.16 * p, flicker: true };
    if (e.v === 'altar') return { r: 84 + 26 * p + 20 * boost, col: rampAt(R_ALT, p), glow: 0.24 + 0.2 * p + 0.2 * boost, a: 1.1, dy: -16, flicker: true };
    if (e.v === 'witch') return { r: 30, col: '#FFE2C0', glow: 0.08, a: 0.8, dy: -10 };   /* or she is one more red thing on a red floor */
    if (e.v === 'sconce') return { r: 30 + 12 * p, col: '#FF4A2A', glow: 0.22, flicker: true };
    if (e.v === 'vent') return erupted() > (e.n || 0) ? { r: 70, col: '#FF3A1A', glow: 0.42, flicker: true }
                                                     : (p > 0.3 ? { r: 10 + 10 * p, col: '#8A1010', glow: 0.12 } : null);
    return null;
  }

  var FLOOR = { hall: drawHall, circle: drawCircle, cracks: drawCracks };
  KK.kind('scalfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) { var f = FLOOR[e.v] || drawCracks; f(g, e, d); },
    light: function (e) {
      if (e.v !== 'circle') return null;
      if (dead()) return { r: 78, col: '#C8C0F0', glow: 0.08, a: 0.8 };   /* the shaft of day */
      var lit = ringsLit();
      if (lit) return { r: 50 + 18 * lit, col: '#FF2A14', glow: 0.14 + 0.05 * lit };
      return near > 0.2 ? { r: 30 * near, col: '#A0101A', glow: 0.1 * near } : null;
    }
  });

  /* `plaque`: the brass plaques are painted into the wall; this is only
     the thing you press Z at */
  var DRAW = { altar: drawAltar, pillar: drawPillar, brazier: drawBrazier, chain: drawChain,
               skulls: drawSkulls, witch: drawWitch, vent: drawVent, sconce: drawSconce, plaque: function () {} };
  KK.kind('scalprop', {
    interactive: function (e) { return typeof e.run === 'function'; },
    fire: function (e, sys) { if (typeof e.run === 'function') e.run(sys.api); },
    draw: function (g, e, d) { var f = DRAW[e.v]; if (f) f(g, e, d); },
    width: function (e) { return e.v === 'altar' ? 40 : e.v === 'pillar' ? 12 : e.v === 'brazier' ? 10 : 0; },
    light: function (e) { return lightAt(e, near); }
  });

  /* ── the overlay: embers, ash, the vignette, and the summoning ─── */
  var cv = null, g = null, raf = 0, lastNow = 0, beatAcc = 0, quakeAcc = 0;
  var embers = [], ash = [];
  function overlayOn() {
    if (cv) return;
    var wrap = document.getElementById('eng');
    if (!wrap) return;
    cv = document.createElement('canvas');
    cv.className = 'summon';
    cv.setAttribute('aria-hidden', 'true');
    wrap.appendChild(cv);
    g = cv.getContext('2d');
    embers = []; ash = [];
    for (var i = 0; i < 46; i++) embers.push(newEmber(true));
    for (i = 0; i < 26; i++) ash.push({ x: Math.random() * 29 * TILE, y: Math.random() * HH,
                                        s: Math.random() < 0.3 ? 2 : 1, v: 4 + Math.random() * 6, ph: Math.random() * 6 });
    lastNow = 0;
    raf = requestAnimationFrame(frame);
  }
  function overlayOff() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
    cv = null; g = null;
    pdrop();
  }
  /* embers come off the fires: braziers, the altar, the groove (tile units) */
  var SOURCES = [[7.5, 4.6], [21.5, 4.6], [9.5, 12.6], [19.5, 12.6], [14.5, 5.4], [14.5, 5.4], [14.5, 5.4], [9.2, 8], [19.8, 8], [11, 10.6], [18, 10.6], [14.5, 11.3]];
  /* the six vents' feet: once they erupt, most embers come off the columns */
  var VENTS = [[14.5, 5], [20.5, 7], [20.5, 11], [14.5, 13], [8.5, 11], [8.5, 7]];
  /* an ember cools as it dies: white-gold, orange, red, ember-brown */
  var EMBER_COL = ['#7A0A0E', '#FF2A14', '#FF7A2A', '#FFE0A0'];
  /* re-seeds `m` in place (no allocation per respawn) */
  function newEmber(spread, m?) {
    m = m || {};
    var s, col = run && dbg.erupted > 0 && Math.random() < 0.65;
    if (col) {
      s = VENTS[(Math.random() * Math.min(6, dbg.erupted)) | 0];
      m.x = s[0] * TILE + (Math.random() - 0.5) * 16; m.y = s[1] * TILE - Math.random() * 70;
    } else {
      s = SOURCES[(Math.random() * SOURCES.length) | 0];
      m.x = s[0] * TILE + (Math.random() - 0.5) * 10; m.y = s[1] * TILE + (spread ? -Math.random() * 60 : 0);
    }
    m.v = (col ? 22 : 10) + Math.random() * 16; m.life = 1.5 + Math.random() * 2.5; m.ph = Math.random() * 6;
    m.s = Math.random() < 0.25 ? 2 : 1;
    return m;
  }

  function frame(now) {
    raf = 0;
    var eng = NEU.engine;
    if (!eng || !eng.running || eng.room !== ROOM) { abort(); overlayOff(); return; }
    raf = requestAnimationFrame(frame);
    /* the pace cap (perf.js): `lastNow` advances on drawn frames only,
       so dt covers the skipped vsyncs */
    if (NEU.perf && !NEU.perf.paced(now)) return;
    var dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
    lastNow = now;
    if (api && !run) dread(dt);
    if (!pixiOn()) return;
    if (cv.style.display !== 'none') { cv.style.display = 'none'; g.clearRect(0, 0, cv.width, cv.height); }
    paintPixi(now, dt);
  }

  /* the approach: heartbeat, tremor, music down */
  function dread(dt) {
    var p = api.player;
    near = dead() ? 0 : prox(p.x, p.y);
    NEU.duckHold = near > 0.4;
    if (near < 0.12) { beatAcc = 0; quakeAcc = 0; return; }
    beatAcc += dt * 1000;
    if (beatAcc >= 1500 - 950 * near) { beatAcc = 0; sfx('heart'); }
    quakeAcc += dt * 1000;
    if (near > 0.35 && quakeAcc >= 700) { quakeAcc = 0; shake(0.08 + 0.22 * near); }
  }

  /* The overlay is drawn at 1 canvas px per CSS px and scaled up by the
     browser (css: image-rendering: pixelated). Everything on it is an
     integer-CSS-px block, so at dpr 2/3 it lands on the same device
     pixels as a native-resolution canvas would, for a quarter to a
     ninth of the fill cost (the vignette alone covers the screen
     several times over). */
  var vig = null, vigKey = '';
  var rimCv = null, rimKey = '';
  /* the black stepped vignette, cached. near is quantized to 1/20 so
     walking does not rebuild a full-screen bitmap every frame. */
  function vignette(w, h, bw, aStr) {
    var key = w + 'x' + h + ':' + bw + ':' + aStr;
    if (key === vigKey && vig) return vig;
    if (!vig) vig = mkc(w, h);
    if (vig.width !== w || vig.height !== h) { vig.width = w; vig.height = h; }
    var v = vig.getContext('2d');
    v.clearRect(0, 0, w, h);
    v.fillStyle = 'rgba(0,0,0,' + aStr + ')';
    for (var i = 0; i < 10; i++) {
      v.fillRect(0, 0, w, (i + 1) * bw); v.fillRect(0, h - (i + 1) * bw, w, (i + 1) * bw);
      v.fillRect(0, 0, (i + 1) * bw, h); v.fillRect(w - (i + 1) * bw, 0, (i + 1) * bw, h);
    }
    vigKey = key;
    return vig;
  }
  /* red rim: same nested bands, baked once per (size, bw, quantized ra) */
  function redRim(w, h, bw, ra) {
    var raStr = ra.toFixed(2);
    var key = w + 'x' + h + ':' + bw + ':' + raStr;
    if (key === rimKey && rimCv) return rimCv;
    if (!rimCv) rimCv = mkc(w, h);
    if (rimCv.width !== w || rimCv.height !== h) { rimCv.width = w; rimCv.height = h; }
    var r = rimCv.getContext('2d'), i, j, x0, iw, ih;
    r.clearRect(0, 0, w, h);
    for (i = 0; i < 6; i++) {
      j = i; x0 = j * bw; iw = w - 2 * x0; ih = h - 2 * x0;
      if (iw <= 0 || ih <= 0) break;
      r.fillStyle = 'rgba(170,8,14,' + (1 - Math.pow(1 - ra, 6 - j)).toFixed(4) + ')';
      r.fillRect(x0, x0, iw, bw); r.fillRect(x0, h - x0 - bw, iw, bw);
      r.fillRect(x0, x0 + bw, bw, ih - 2 * bw); r.fillRect(w - x0 - bw, x0 + bw, bw, ih - 2 * bw);
    }
    rimKey = key;
    return rimCv;
  }
  /* the after: a hole in the vault and one pale shaft down onto the
     cold altar. Three stepped bands, alpha baked in, world px. */
  var SHAFT_L = CX - 34, SHAFT_DL = 0.08, SHAFT_R = CX + 14, SHAFT_DR = 0.2, SHAFT_H = CY + 6, SHAFT_MOTES = 9;
  function shaftLayer() {
    return bake('shaft', SHAFT_L - 12, 0, 110, SHAFT_H + 16, function (g2, ox, oy, S2) {
      var inset = [0, 5, 11], al = [0.06, 0.06, 0.08], b, y;
      g2.fillStyle = '#E8E0FF';
      for (b = 0; b < 3; b++) {
        g2.globalAlpha = al[b];
        for (y = 0; y < SHAFT_H; y += 2) {
          var l = Math.round(SHAFT_L + y * SHAFT_DL) + inset[b], r = Math.round(SHAFT_R + y * SHAFT_DR) - inset[b];
          g2.fillRect(ox + l * S2, oy + y * S2, (r - l) * S2, 2 * S2);
        }
        /* where it lands: a stepped pool on the floor */
        var cx = Math.round((SHAFT_L + SHAFT_R + SHAFT_H * (SHAFT_DL + SHAFT_DR)) / 2), hw = 30 - inset[b] * 2;
        for (y = -6 + b * 2; y <= 6 - b * 2; y += 2) {
          var w = Math.round(hw * Math.sqrt(1 - (y * y) / 49));
          g2.fillRect(ox + (cx - w) * S2, oy + (SHAFT_H + 4 + y) * S2, w * 2 * S2, 2 * S2);
        }
      }
      g2.globalAlpha = 1;
    });
  }

  /* her shape, black with a red rim, cut from her own hooded sheet */
  var sil = null;
  function silhouette() {
    if (sil) return sil;
    var sh = NEU.sheets && NEU.sheets.scalHood, im = sh && NEU.sheetReady && NEU.sheetReady(sh);
    if (!im) return null;
    var c = document.createElement('canvas'), w = sh.fw + 2, h = sh.fh + 2;
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++)
      if (dx || dy) x.drawImage(im, 0, 0, sh.fw, sh.fh, 1 + dx, 1 + dy, sh.fw, sh.fh);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#FF2A14'; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
    var y = document.createElement('canvas'); y.width = w; y.height = h;
    var yy = y.getContext('2d');
    yy.drawImage(im, 0, 0, sh.fw, sh.fh, 1, 1, sh.fw, sh.fh);
    yy.globalCompositeOperation = 'source-in';
    yy.fillStyle = '#040002'; yy.fillRect(0, 0, w, h);
    x.drawImage(y, 0, 0);
    sil = c;
    return sil;
  }

  /* her eye, baked per opening step (half = rows open each side, 0..10):
     a gold-cornered almond, a red sclera with veins, a stepped iris of
     orange to gold, and a black slit */
  var EYE_W = 34;
  function eyeLayer(half) {
    return bake('eye:' + half, -40, -12, 80, 24, function (g2, ox, oy, S2) {
      function Q(x, y, w, h, c) { if (w > 0) { g2.fillStyle = c; g2.fillRect(ox + x * S2, oy + y * S2, w * S2, h * S2); } }
      for (var r = -10; r <= 10; r++) {
        var hw = Math.round(EYE_W * Math.sqrt(Math.max(0, 1 - (r * r) / 121)));
        if (!hw) continue;
        var ar = Math.abs(r);
        if (ar > half) { Q(-hw, r, hw * 2, 1, ar === half + 1 ? '#6A0A12' : '#1A0004'); continue; }
        Q(-hw - 1, r, hw * 2 + 2, 1, '#E4C46A');
        Q(-hw, r, hw * 2, 1, ar >= half - 1 ? '#FFB070' : '#8A0A12');
        if (ar < half - 1) Q(-hw + 3, r, hw * 2 - 6, 1, '#C0141A');
        var iw = Math.round(12 * Math.sqrt(Math.max(0, 1 - (r * r) / 110)));
        if (iw > 0 && ar < half) {
          Q(-iw, r, iw * 2, 1, '#E0301A');
          if (iw > 3) Q(-iw + 2, r, iw * 2 - 4, 1, '#FF7A2A');
          if (iw > 6) Q(-iw + 5, r, iw * 2 - 10, 1, '#FFC860');
          if (ar <= 8) { Q(-2, r, 4, 1, '#3A0006'); Q(-1, r, 2, 1, '#000000'); }
        }
      }
      if (half >= 6) {
        Q(-29, -1, 6, 1, '#5A0008'); Q(-24, 1, 4, 1, '#5A0008'); Q(-20, 2, 2, 1, '#5A0008');
        Q(23, 0, 6, 1, '#5A0008'); Q(20, -2, 3, 1, '#5A0008'); Q(18, 2, 2, 1, '#5A0008');
      }
    });
  }
  /* the pillar of light behind her: four stepped bands, 1 px tall,
     stretched from the top of the screen to her feet */
  function beamLayer() {
    return bake('beam', -14, 0, 28, 1, function (g2, ox, oy, S2, c, hh) {
      var H = hh || 1, B: any = [[14, '#5A0008'], [10, '#A0101A'], [6, '#FF4A1A'], [2, '#FFD0A0']];
      for (var i = 0; i < 4; i++) { g2.fillStyle = B[i][1]; g2.fillRect(ox - B[i][0] * S2, oy, B[i][0] * 2 * S2, H); }
    });
  }
  /* one tongue of the wreath (fl = height, hot = which side the tip leans) */
  function tongueLayer(fl, hot) {
    return bake('tongue:' + fl + ':' + hot, -3, -(fl + 1), 6, fl + 2, function (g2, ox, oy, S2) {
      function Q(x, y, w, h, c) { g2.fillStyle = c; g2.fillRect(ox + x * S2, oy + y * S2, w * S2, h * S2); }
      Q(-3, -(fl + 1), 6, fl + 2, '#5A0008'); Q(-2, -fl, 4, fl, '#C0101A');
      Q(-1, -(fl - 1), 2, fl - 3, '#FF5A1A'); Q(-hot, -(fl - 1), 1, 2, '#FFD890');
    });
  }

  /* ── Pixi path (engine mounted): the same overlay into a child of
     NEU.gfx.top. The 2D canvas is hidden meanwhile. Pooled sprites in call
     order = draw order; state (embers, ash, run) is the same closure state. ── */
  var pbox = null, ppool = [], pn = 0, pw = 0, ph = 0;
  function pixiOn() { var G = NEU.gfx; return !!(G && G.mounted === 'engine'); }
  function pdrop() {
    if (pbox) { try { pbox.destroy({ children: true, context: true }); } catch (e) {} }
    pbox = null; ppool = []; pn = 0; pw = ph = 0;
    if (NEU.gfx) try { NEU.gfx.release('engine/summon'); } catch (e) {}
  }
  function ptex(key, mk) {
    var t = NEU.gfx.texture('engine/summon/' + key, mk);
    if (t.source.scaleMode !== 'nearest') t.source.scaleMode = 'nearest';   /* the 2D overlay is pixelated */
    return t;
  }
  function pspr(tex, x, y, w, h, tint, a) {
    var s = ppool[pn];
    if (!s) { s = ppool[pn] = new NEU.gfx.pixi.Sprite(); pbox.addChild(s); }
    pn++;
    s.texture = tex; s.visible = true; s.position.set(x, y); s.width = w; s.height = h; s.tint = tint; s.alpha = a;
  }
  function prect(x, y, w, h, hex, a) { pspr(NEU.gfx.pixi.Texture.WHITE, x, y, w, h, hex, a); }
  function pblit(b, ox, oy, S, a) {
    if (b.cv) pspr(ptex(b.key, function () { return b.cv; }), ox + b.x0 * S, oy + b.y0 * S, b.w * S, b.h * S, 0xFFFFFF, a);
  }
  /* one texture per (w, h, bw) over the shared vig/rim canvas; re-upload when its content key changes */
  function pshared(key, cv, ck) {
    var t = ptex(key, function () { return cv; });
    if (t._ck !== ck) { if (t._ck !== undefined) t.source.update(); t._ck = ck; }
    return t;
  }
  function paintPixi(now, dt) {
    var w = innerWidth, h = innerHeight, G = NEU.gfx, ec: any = document.getElementById('engCanvas'), i;
    if (!pbox || pw !== w || ph !== h) { pdrop(); pbox = new G.pixi.Container(); G.top.addChild(pbox); pw = w; ph = h; }
    pbox.scale.set(ec && ec.width ? ec.width / w : 1);
    pn = 0;
    var S = origin.S, ox = origin.x, oy = origin.y, cold = dead(), dk = run ? dbg.dark : 0;
    var bw = Math.max(4, Math.round(Math.min(w, h) / 64)), nearQ = Math.round(near * 20) / 20;
    var bp = (!cold && near >= 0.12 && !still()) ? Math.round(Math.max(0, 1 - beatAcc / 250) * 4) / 4 : 0;
    var aStr = ((cold ? 0.035 : 0.06) * (1 + nearQ) * (1 + 0.6 * nearQ * bp)).toFixed(3);
    var vc = vignette(w, h, bw, aStr);
    pspr(pshared('vig:' + w + ':' + h + ':' + bw, vc, vigKey), 0, 0, w, h, 0xFFFFFF, 1);
    if (!cold) {
      var rim = (0.03 + 0.1 * nearQ + (run ? 0.1 : 0)) * (0.55 + 0.45 * pulse(now, 0.5 + nearQ * 0.7)), ra = Math.round(rim * 100) / 100;
      var rc = redRim(w, h, bw, ra);
      pspr(pshared('rim:' + w + ':' + h + ':' + bw, rc, rimKey), 0, 0, w, h, 0xFFFFFF, 1);
    }
    if (dk > 0) prect(0, 0, w, h, 0x020002, 0.9 * dk);
    var moving = !still() && !(NEU.juice && NEU.juice.noParticles), speed = 1 + near * 2.2 + (run ? 2 : 0);
    if (cold) pblit(shaftLayer(), ox, oy, S, 1);
    for (i = 0; i < ash.length; i++) {
      var f = ash[i];
      if (cold && i < SHAFT_MOTES) {
        if (moving) { f.y += f.v * 0.35 * dt; if (f.y > SHAFT_H) f.y = 0; }
        var sl = SHAFT_L + f.y * SHAFT_DL, sr = SHAFT_R + f.y * SHAFT_DR;
        prect(ox + Math.round(sl + (sr - sl) * (f.ph / 6.3) + (still() ? 0 : Math.sin(now / 1300 + f.ph) * 3)) * S,
              oy + Math.round(f.y) * S, S, S, 0xE8E0FF, 1);
        continue;
      }
      if (moving) { f.y += f.v * dt; f.x += Math.sin(now / 900 + f.ph) * 4 * dt; if (f.y > HH) { f.y = 0; f.x = Math.random() * 29 * TILE; } }
      prect(ox + Math.round(f.x) * S, oy + Math.round(f.y) * S, f.s * S, f.s * S, cold ? 0x8A8290 : 0x5A5260, 1);
    }
    if (!cold) for (i = 0; i < embers.length; i++) {
      var m = embers[i];
      if (moving) {
        m.y -= m.v * speed * dt; m.x += Math.sin(now / 400 + m.ph) * 8 * dt; m.life -= dt * (0.6 + near);
        if (m.life <= 0 || m.y < 0) newEmber(false, m);
      }
      prect(ox + Math.round(m.x) * S, oy + Math.round(m.y) * S, m.s * S, m.s * S,
            parseInt(EMBER_COL[m.life > 3 ? 3 : m.life > 1.6 ? 2 : m.life > 0.6 ? 1 : 0].slice(1), 16), Math.min(1, m.life));
    }
    if (run) paintSummonPixi(now, S, ox + CX * S, oy + CY * S, w, h);
    for (i = pn; i < ppool.length; i++) ppool[i].visible = false;
  }
  function paintSummonPixi(now, S, cx, cy, w, h) {
    var t = T(), u = S, i;
    var eye = dbg.eye, fadeEye = 1 - clamp((t - RISE_T) / 600);
    if (eye > 0 && fadeEye > 0) {
      var ey = cy - 40 * u, half = Math.round(10 * (still() ? 1 : eye)), ea = (still() ? eye : 1) * fadeEye;
      pblit(eyeLayer(half), cx, ey, u, ea);
      for (i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2, rr = 42 + (i & 1) * 7;
        prect(cx + Math.round(Math.cos(a) * rr * eye) * u - u, ey + Math.round(Math.sin(a) * rr * 0.5 * eye) * u - u,
              2 * u, (i & 1 ? 2 : 3) * u, i & 1 ? 0xFFB070 : 0xFF3A1A, ea);
      }
    }
    var rise = dbg.rise;
    if (rise > 0) {
      var sc = Math.max(3, Math.round(S * 1.6)), sy = cy + (12 + (still() ? 0 : Math.round((1 - rise) * 40))) * u;
      var n = 22, spin = still() ? 0 : now / 1600, q = Math.max(2, Math.round(sc / 2)), wr = 36 * sc, wy = sy - 32 * sc;
      var bw = Math.max(1, Math.round(sc * 0.7)), bm = beamLayer();
      if (bm.cv) pspr(ptex('beam', function () { return bm.cv; }), Math.round(cx - 14 * bw), 0, 28 * bw, Math.max(1, Math.round(sy)), 0xFFFFFF, rise * 0.5);
      for (i = 0; i < n; i++) {
        var aa = i / n * Math.PI * 2 + spin, fx = Math.round(cx + Math.cos(aa) * wr * Math.min(1, rise * 1.4)),
            fy = Math.round(wy + Math.sin(aa) * wr * Math.min(1, rise * 1.4)),
            fl = still() ? 7 : 6 + ((i * 7 + ((now / 90) | 0)) % 4);
        pblit(tongueLayer(fl, i & 1), fx, fy, q, rise);
      }
      var dt0 = t - RISE_T;
      if (!still() && dt0 < 800) {
        var kk = dt0 / 800;
        for (i = 0; i < 12; i++) {
          var da = i / 12 * Math.PI * 2 + 0.3, dist = (26 + 64 * kk) * u;
          prect(Math.round(cx + Math.cos(da) * dist),
                Math.round(cy + Math.sin(da) * dist * 0.5 - Math.sin(kk * Math.PI) * (30 + (i % 3) * 12) * u), 2 * u, 2 * u,
                i & 1 ? 0xFF5A1A : 0x3A2A3A, rise);
        }
      }
      var sh = NEU.sheets && NEU.sheets.scalHood, s2 = silhouette();
      var dw = (sh ? sh.fw + 2 : 40) * sc, dh = (sh ? sh.fh + 2 : 60) * sc;
      if (s2) pspr(ptex('sil', function () { return s2; }), Math.round(cx - dw / 2), Math.round(sy - dh), dw, dh, 0xFFFFFF, rise);
      else {
        prect(cx - 9 * u, sy - 46 * u, 18 * u, 46 * u, 0xFF2A14, rise);
        prect(cx - 8 * u, sy - 45 * u, 16 * u, 45 * u, 0x040002, rise);
      }
      var real = clamp((t - (TALK_T - 300)) / 700), him = sh && NEU.sheetReady && NEU.sheetReady(sh);
      if (real > 0 && him) {
        var rw = sh.fw * sc, rh = sh.fh * sc;
        pspr(ptex('hood', function () { var c = mkc(sh.fw, sh.fh); c.getContext('2d').drawImage(him, 0, 0, sh.fw, sh.fh, 0, 0, sh.fw, sh.fh); return c; }),
             cx + ((-rw / 2) | 0), sy - sc + ((-rh) | 0), rw | 0, rh | 0, 0xFFFFFF, real * rise);
      }
      if (real < 1) {
        var ca = rise * (1 - real);
        prect(cx - 4 * sc, sy - 47 * sc, 2 * sc, sc, 0xFF5A2A, ca); prect(cx + 2 * sc, sy - 47 * sc, 2 * sc, sc, 0xFF5A2A, ca);
      }
    }
    if (run.flashAt) {
      var ft = t - run.flashAt;
      if (run.fade) prect(0, 0, w, h, 0, clamp(ft / FADE_LEN));
      else { var fa = 1 - clamp(ft / FLASH_LEN); prect(0, 0, w, h, 0xFFECE2, fa * 0.9); prect(0, 0, w, h, 0xFF2814, fa * 0.5); }
    }
  }

  /* ── the summoning ─────────────────────────────────────────────── */
  function start(c) {
    if (run) return;
    if (dead()) {
      c.say(['the altar is cold. the bowl holds ash and nothing else.',
             'whatever answered this circle will not answer it again.'], 'narr');
      return;
    }
    if (!(NEU.scal && NEU.scal.open)) { c.say(['the circle does not answer. not yet.'], 'narr'); return; }
    dbg.starts++;
    dbg.rings = 0; dbg.ringOrder = []; dbg.erupted = 0; dbg.dark = 0; dbg.eye = 0; dbg.rise = 0;
    dbg.flashes = 0; dbg.fades = 0; dbg.shakes = 0;
    dbg.shrink = 0; dbg.bridges = 0; lastShot = null;
    run = { c: c, t: 0, talked: false, flashAt: 0, fade: false, stop: null };
    api = c;
    near = 1;
    NEU.duckHold = true;
    if (NEU.talk && NEU.talk.close) NEU.talk.close();
    c.busy(true);
    overlayOn();
    run.stop = sfx('rise', 3000);
    shake(0.2);
    c.later(tick, 16);
  }

  function tick() {
    if (!run) return;
    var c = run.c;
    run.t += 16;
    var t = run.t;
    while (dbg.rings < 4 && t >= RING_T[dbg.rings]) {
      dbg.ringOrder.push(dbg.rings);
      dbg.rings++;
      sfx('snap');
      shake(0.14 + dbg.rings * 0.05);
    }
    while (dbg.erupted < 6 && t >= ERUPT_T + dbg.erupted * ERUPT_STEP) {
      if (!dbg.erupted) { sfx('stinger', 2); shake(0.55); } else shake(0.12);
      dbg.erupted++;
    }
    dbg.dark = clamp((t - DARK_T) / DARK_LEN);
    dbg.eye = clamp((t - EYE_T) / EYE_LEN);
    dbg.rise = clamp((t - RISE_T) / RISE_LEN);
    if (dbg.eye > 0 && !run.eyeBeat) { run.eyeBeat = true; sfx('heart'); }
    if (dbg.rise > 0 && !run.riseHum) { run.riseHum = true; sfx('rise', 1800); shake(0.3); }
    if (t >= TALK_T && !run.talked) {
      run.talked = true;
      if (NEU.talk) NEU.talk(LINES, 'scal');
    }
    if (run.talked && !run.flashAt && !tboxOpen()) {
      run.flashAt = t;
      if (noFlash()) { run.fade = true; dbg.fades++; }
      else { dbg.flashes++; sfx('stinger', 3); shake(0.8); }
    }
    if (run.flashAt) {
      var tail = run.fade ? FADE_LEN : FLASH_LEN;
      /* reduced motion lands in the fight box at once, with no bridge */
      dbg.shrink = still() ? 1 : clamp((t - (run.flashAt + tail)) / SHRINK_MS);
      if (!run.bridging && !still() && t >= run.flashAt + tail) {
        run.bridging = 1;
        var T = NEU.engineTrans;
        if (T && T.start) {
          lastShot = pixiOn() ? NEU.gfx.snapshot() : cv;   /* the 2D overlay is hidden while Pixi draws it */
          run.modeActive = !!T.start('mode', lastShot, 'down', false, null, { ms: MODE_MS });
          if (run.modeActive) dbg.bridges++;
        }
      }
      if (t >= run.flashAt + tail + (still() ? 0 : SHRINK_MS)) { launch(); return; }
    }
    c.later(tick, 16);
  }

  /* The fight starts the way it always has: the room closes and
     NEU.scal.open() takes the screen (rooms-a.js enterArena). */
  function launch() {
    if (!run) return;
    var c = run.c, bridged = run.modeActive;
    if (run.stop) run.stop();
    run = null;
    /* the bridge is a hand-off, not a stuck transition: once the fight has
       the screen the mode record is cut, reduced motion or a skip included */
    if (bridged && NEU.engineTrans && NEU.engineTrans.cut) NEU.engineTrans.cut();
    if (save()) save().flag('scal_summon_seen', 1);
    NEU.duckHold = false;
    overlayOff();
    c.busy(false);
    c.leave();
    if (NEU.scal && NEU.scal.open) NEU.scal.open();
  }

  /* left mid-scene (the quit button): drop it, leave nothing behind */
  function abort() {
    if (!run) return;
    if (run.stop) run.stop();
    run = null;
    NEU.duckHold = false;
  }

  /* X skips — once you have sat through it the first time. */
  addEventListener('keydown', function (e) {
    if (!run || (e.key !== 'x' && e.key !== 'X')) return;
    if (!seen()) return;
    e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    if (NEU.talk && NEU.talk.close) NEU.talk.close();
    launch();
  }, true);

  NEU.summon = {
    start: start,
    enter: function (c) { api = c; near = 0; beatAcc = 0; quakeAcc = 0; dbg.shrink = 0; overlayOn(); },
    exit: function () { abort(); api = null; near = 0; NEU.duckHold = false; overlayOff(); },
    /* room.dark / room.light for b8_arena */
    dark: function () {
      if (dead()) return 0;
      return run && dbg.dark > 0.5 ? BASE_DARK + (SUMMON_DARK - BASE_DARK) * dbg.dark : 0;   /* the lamps go under the overlay's own black */
    },
    /* room.air: how much of the castle's own dim light is left in here */
    air: function () {
      if (dead()) return 1.5;
      var low = save() && NEU.settings && NEU.settings.brighterDark ? 0.75 : 0;
      return Math.max(low, 0.85 - 0.3 * near) * (run ? 1 - 0.85 * dbg.dark : 1);
    },
    light: function () {
      if ((run && dbg.dark > 0) || near > 0.2) return { x: CX, y: CY + 8 };
      return api ? api.player : null;
    },
    aftermath: dead,
    prox: prox,
    centre: { x: CX, y: CY },
    /* the verified beats are read-only here so a suite can pin their
       numbers; the two new 500 ms windows sit AFTER the flash */
    timeline: { rings: RING_T.slice(), erupt: ERUPT_T, dark: DARK_T, eye: EYE_T,
                rise: RISE_T, talk: TALK_T, flash: FLASH_LEN, mode: MODE_MS, shrink: SHRINK_MS },
    circleBox: circleBox,
    fightBox: function () { return { x: FIGHT_BOX.x, y: FIGHT_BOX.y,
                                     w: FIGHT_BOX.w, h: FIGHT_BOX.h }; },
    bridge: function () { return { mode: 'fight', box: circleBox(), shot: lastShot }; },
    get active() { return !!run; },
    get near() { return near; },
    debug: dbg,
    /* dev/screenshots: jump the scene's clock (ms from the press) */
    _seek: function (ms) { if (run) run.t = Math.max(run.t, ms); },
    /* tests: pose the room without the engine (near 0..1, dead, rings lit 0..4) */
    _pose: function (o) {
      if ('near' in o) near = o.near;
      if ('dead' in o) forceDead = o.dead === null ? null : !!o.dead;
      if ('rings' in o) { dbg.rings = o.rings; run = o.rings ? { c: api, t: 0, talked: false, flashAt: 0, fade: false, stop: null } : null; }
    },
    set _slow(v) { slow = !!v; }, get _slow() { return slow; },
    _lightAt: lightAt,
    _circleState: circleState
  };
})();
