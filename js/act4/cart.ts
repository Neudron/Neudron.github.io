/* cart.js — the mine ride after the painting. Four rails, oncoming
   carts, gaps you jump. Kernel scene "cart". One 60 Hz frame per step. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  function dbgLog(k,m){try{var D=NEU.debugger||(NEU.settings&&NEU.settings.debug);if(D&&D.log)D.log(k,m);}catch(e){}}
  var STEP = 1 / 60, RIDE = 4500, MID = 2250, HOLE = 48, HIT = 18, TELE = 30, AIR = 36, RAIL = 27;
  var GAP_LEAD = 48; /* 0.8 s floor: gaps must be painted before impact at full speed */
  var EV = [], CLEAR, overlay, canvas, ctx;
  var live = false, reduced = false;
  var spk = [], leanX = 0, rideSparkT = 0;
  var frames, lane, jumpN, dead, done, phase, holeN, checkpoint, cpLane, sparks, dust, held, sent;
  var deathT, respT, respLane, respFrames, deathLane, deathKind, respX, respY;

  (function () {
    var f = 180, n = 0, cartLane = 1;
    while (f < 4380) {
      if (n % 3 === 2) EV.push({ f: f, kind: 'gap' });
      else {
        EV.push({ f: f, kind: 'cart', lane: cartLane % 4 });
        cartLane++;
      }
      f += 186;
      n++;
    }
  })();

  function buildClear() {
    var rec = [], cursor = 0, here = 1, i, ev, dir;
    function emit(at, key) {
      var gap = (at - 1) - cursor;
      if (gap > 0) rec.push([gap, '']);
      rec.push([1, key]);
      cursor = at;
    }
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (ev.kind === 'cart' && ev.lane === here) {
        dir = here < 3 ? 'down' : 'up';
        emit(ev.f - TELE, dir);
        here += dir === 'down' ? 1 : -1;
      } else if (ev.kind === 'gap') emit(ev.f - 10, 'jump');
    }
    if (cursor < RIDE + HOLE) rec.push([RIDE + HOLE - cursor, '']);
    return rec;
  }
  CLEAR = buildClear();

  function motion() {
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function deathLen() { return reduced ? 40 : 66; }
  function respawnLen() { return reduced ? 28 : 48; }
  function reset() {
    frames = 0; lane = 1; jumpN = 0; dead = false; done = false;
    phase = 'ride'; holeN = 0; checkpoint = false; cpLane = 1;
    sparks = 0; dust = []; spk = []; leanX = 0; rideSparkT = 0; sent = false;
    deathT = 0; respT = 0; respLane = 1; respFrames = 0;
    deathLane = 1; deathKind = ''; respX = 0; respY = 0;
    held = { up: false, down: false, jump: false };
  }
  function ensure() {
    overlay = document.getElementById('cart');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'cart';
      overlay.className = 'cart';
      overlay.hidden = true;
      canvas = document.createElement('canvas');
      canvas.id = 'cartCanvas';
      canvas.width = 480;
      canvas.height = 270;
      var hint = document.createElement('p');
      hint.className = 'cart__hint';
      hint.innerHTML = '<span class="glyph__copy">lanes </span><span class="glyph__shape" aria-hidden="true">↔</span> <span data-k="a"></span>/<span data-k="d"></span>/←→  <span class="glyph__copy">jump </span><span class="glyph__shape" aria-hidden="true">↑</span> <span data-k="z"></span>/<span data-k="e"></span>/<span data-k="w"></span>/space/↑';
      overlay.appendChild(canvas);
      overlay.appendChild(hint);
      document.body.appendChild(overlay);
    }
    if (!(NEU.gfx && NEU.gfx.mounted === 'cart')) canvas = document.getElementById('cartCanvas');
    ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) ctx.imageSmoothingEnabled = false;
  }
  function keyString() {
    var s = '';
    if (keys.up) s += 'up ';
    if (keys.down) s += 'down ';
    if (keys.jump) s += 'jump ';
    return s;
  }
  function shift(dir) {
    lane += dir;
    sparks++;
    leanX = dir * 2;
    for (var q = 0; q < 6; q++) spk.push({ x: lx(lane, 226) - dir * 14, y: 220, vx: dir * (1 + q * 0.4), vy: -2 - (q % 3), life: 18 });
    if (NEU.juice) {
      NEU.juice.burst(240, 190, 10, '#ffb040', 160);
      NEU.juice.hit('small', { dx: dir, dy: 0 });
    }
  }
  function die(kind) {
    dead = true;
    jumpN = 0;
    phase = 'dying';
    deathT = 0;
    deathLane = lane;
    deathKind = kind || 'cart';
    respFrames = checkpoint ? MID : 0;
    respLane = checkpoint ? cpLane : 1;
    if (NEU.juice) {
      NEU.juice.hit('medium', { dx: 0, dy: 1 });
      if (NEU.juice.burst) NEU.juice.burst(lx(lane, 226), 176, 14, '#FFC46A', 180);
    }
  }
  function finish() {
    phase = 'done';
    done = true;
    if (sent) return;
    sent = true;
    if (NEU.save) NEU.save.flag('cart_done', 1);
    if (NEU.elevator && typeof NEU.elevator.open === 'function') NEU.elevator.open();
  }
  /* ── art: baked once, composed per frame (ART-BIBLE §1–§7, cart ramp) ─── */
  var C0 = '#12070D', C1 = '#2E121A', C2 = '#4C1D1D', C3 = '#683928', C4 = '#845E34', C5 = '#9E8B41';
  var HAZE0 = '#120A1D', HAZE1 = '#1D0D1D', HAZE2 = '#261428', HAZE3 = '#311B2E';
  var INK = '#060307';
  var N0 = '#0A0A0B', N1 = '#1E1E23', N2 = '#34313B', N3 = '#4C4554', N4 = '#675B6A', N5 = '#807180';
  var BALLAST_DARK = '#151319', BALLAST_MID = '#201D26';
  var WARM = '#FFE2A0', FLAME = '#FFF6C0';
  var ORE_GLINT = '#FFD25E', ORE_DARK = '#8A5A10';
  var LILAC_RIM = '#6A6AD4', LILAC = '#B892FF', LILAC_GLINT = '#F7EBF9';
  var HAZARD = '#FF7A2E', HAZARD_DARK = '#3A1408';
  var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var ZS = [12, 7.5, 5, 3.6, 2.7, 2, 1.6, 1.25];
  var IRON = ['#2A2420', '#4A3E34', '#6A5A4A', '#9A8A70', '#8A7A60'];
  var RUST = ['#5A2A18', '#8A4A2A', '#B06A3A', '#C8844E', '#8A5A32'];
  /* Tunnel mouth portal bounds opening onto the ungraded stepped night sky */
  var MOUTH_X = 148, MOUTH_Y = 12, MOUTH_W = 184, MOUTH_H = 58;
  var art = null;
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function bayerAt(x, y) { return BAYER4[((y & 3) << 2) | (x & 3)]; }
  function rect(z) {
    var s = 1 / z;
    return [Math.round(240 - 330 * s), Math.round(60 - 90 * s), Math.round(240 + 330 * s), Math.round(60 + 230 * s)];
  }
  function sc(y) { return (y - 60) / 230; }
  function lx(i, y) { return Math.round(240 + (i - 1.5) * 130 * sc(y)); }
  /* Perspective cavern wall edge: chiseled angular rock ledges converging to portal mouth */
  function wallEdge(y, side) {
    var t = Math.max(0, Math.min(1, (y - 64) / 206));
    var qy = (y / 14) | 0;
    var step = Math.round((hs(qy, side, 29) - 0.5) * (6 + 16 * t));
    var halfW = Math.round(92 + 132 * t) + step;
    return side === 0 ? Math.max(0, 240 - halfW) : Math.min(480, 240 + halfW);
  }
  function mouthEdge(x, y) {
    var dx = (x - 240) / (MOUTH_W * 0.5);
    var dy = y < MOUTH_Y + 26 ? (MOUTH_Y + 26 - y) / 26 : 0;
    return y >= MOUTH_Y && y < MOUTH_Y + MOUTH_H && (dx * dx + dy * dy <= 1);
  }
  function drawBayerGlow(x, y, r, a) {
    if (!art || !art.lanternHalo || r <= 0) return;
    var prev = ctx.globalAlpha, d = Math.round(r * 2);
    ctx.globalAlpha = prev * a;
    ctx.drawImage(art.lanternHalo, Math.round(x - r), Math.round(y - r), d, d);
    ctx.globalAlpha = prev;
  }
  /* 4-band Bayer-dithered circular halo sprite (ART-BIBLE §2 light law B): flat bands, narrow dither border */
  function bakeHalo(col, D) {
    var c = mk(D, D), g = c.getContext('2d'), R = D >> 1, x, y, dx, dy, dist, u, band, frac, lvl;
    if (!g) return c;
    g.fillStyle = col;
    for (y = 0; y < D; y++) {
      for (x = 0; x < D; x++) {
        dx = x - R + 0.5; dy = y - R + 0.5;
        dist = Math.sqrt(dx * dx + dy * dy) / R;
        if (dist >= 1) continue;
        u = dist * 4;
        band = u | 0;
        frac = u - band;
        /* Narrow 25% transition strip only at band edges (flat calm interiors) */
        lvl = frac > 0.72 && ((frac - 0.72) / 0.28) * 16 > bayerAt(x, y) ? band + 1 : band;
        if (lvl >= 4) continue;
        g.globalAlpha = (4 - lvl) * 0.25;
        g.fillRect(x, y, 1, 1);
      }
    }
    g.globalAlpha = 1;
    return c;
  }
  /* True perspective cavern: dark stratified walls converging toward portal mouth + rich dark ballast bed */
  function bakeTunnel() {
    var c = mk(480, 270), g = c.getContext('2d');
    var x, y, i, sy, sh, bx, by, bw, bh, s, cx, hw, col, topY, wL, wR, seamY, crkX;
    if (!g) return c;
    function F(a, b, w, h, colS) { g.fillStyle = colS; g.fillRect(a, b, w, h); }
    /* Deep cavern base — dark plane (< 0.135 graded) so unlit mine stays moody & dramatic */
    F(0, 0, 480, 270, C0);
    /* Perspective-converging rock ceiling & upper vault strata */
    for (y = 0; y < 70; y += 5) {
      sh = 3 + ((hs(y, 1, 21) * 4) | 0);
      col = y < 22 ? C0 : (hs(y, 2, 21) < 0.45 ? HAZE1 : C1);
      F(0, y, 480, Math.min(sh, 70 - y), col);
      F(0, y, 480, 1, y < 26 ? INK : HAZE0);
    }
    /* Dark gravel / ballast floor corridor between the converging cave walls */
    for (y = 64; y < 270; y++) {
      s = sc(y);
      wL = wallEdge(y, 0);
      wR = wallEdge(y, 1);
      /* Floor dark plane progression: cool haze near portal → dark mine earth foreground */
      col = y < 86 ? HAZE0 : y < 120 ? HAZE1 : y < 168 ? C0 : ((y >> 2) & 1 ? C0 : C1);
      F(wL, y, wR - wL, 1, col);
      /* Raised dark-slate rail-bed shoulders (stays in dark plane outside headlight!) */
      if (y >= 72) {
        hw = Math.max(2, Math.round(35 * s));
        for (i = 0; i < 4; i++) {
          cx = lx(i, y);
          F(cx - hw, y, hw * 2, 1, y < 108 ? HAZE1 : (y < 164 ? BALLAST_DARK : BALLAST_MID));
          if (hw > 7) {
            F(cx - hw, y, 1, 1, INK);
            F(cx + hw - 1, y, 1, 1, INK);
          }
        }
      }
      /* Left & right perspective rock walls (true cave enclosure) */
      var rockBand = ((y + ((hs(y >> 3, 1, 23) * 6) | 0)) / 9 | 0);
      var wallCol = y < 96 ? (rockBand & 1 ? HAZE1 : HAZE2) : (rockBand % 3 === 0 ? C0 : (rockBand % 3 === 1 ? C1 : (hs(rockBand, 2, 23) < 0.35 ? N1 : C1)));
      if (wL > 0) {
        F(0, y, wL, 1, wallCol);
        /* Stepped chiseled inner wall rim + ink shadow crease */
        F(Math.max(0, wL - 4), y, 4, 1, INK);
        F(Math.max(0, wL - 6), y, 2, 1, y < 96 ? HAZE3 : C2);
        if (y % 14 === 0) F(0, y, Math.max(0, wL - 4), 1, INK);
        if (y % 14 === 1 && wL > 10) F(2, y, Math.max(4, wL - 10), 1, y < 96 ? HAZE3 : C2);
      }
      if (wR < 480) {
        F(wR, y, 480 - wR, 1, wallCol);
        F(wR, y, 4, 1, INK);
        F(wR + 4, y, 2, 1, y < 96 ? HAZE3 : C2);
        if (y % 14 === 0) F(wR + 4, y, 480 - wR - 4, 1, INK);
        if (y % 14 === 1 && wR < 470) F(wR + 8, y, Math.max(4, 476 - wR - 8), 1, y < 96 ? HAZE3 : C2);
      }
    }
    /* Crisp vertical fissure cracks & rock block courses in side walls */
    for (i = 0; i < 24; i++) {
      var side = i & 1;
      seamY = 66 + ((hs(i, 1, 25) * 190) | 0);
      var edge = wallEdge(seamY, side);
      bh = 8 + ((hs(i, 2, 25) * 16) | 0);
      crkX = side === 0 ? Math.max(4, edge - 10 - ((hs(i, 3, 25) * Math.max(4, edge - 16)) | 0))
                        : Math.min(474, edge + 10 + ((hs(i, 3, 25) * Math.max(4, 470 - edge - 16)) | 0));
      F(crkX, seamY, 1, Math.min(bh, 270 - seamY), INK);
      F(crkX + (side === 0 ? -1 : 1), seamY + 1, 1, Math.max(1, bh - 2), C2);
    }
    /* Subtle dark step-0 rock floor strata cracks across the track bed (breaks flat areas cleanly) */
    for (y = 84; y < 270; y += 14) {
      wL = wallEdge(y, 0); wR = wallEdge(y, 1);
      F(wL, y, wR - wL, 1, INK);
    }
    /* Clustered ballast stones strictly on the gravel bed (2x1, 3x1, 3x2 — no 1px speckle noise) */
    for (i = 0; i < 190; i++) {
      y = 74 + (hs(i, 1, 31) * 192 | 0);
      wL = wallEdge(y, 0) + 4; wR = wallEdge(y, 1) - 6;
      if (wR <= wL) continue;
      x = wL + ((hs(i, 2, 31) * (wR - wL)) | 0);
      s = sc(y);
      bw = 2 + (s > 0.35 ? ((hs(i, 3, 31) * 3) | 0) : 0);
      bh = s > 0.55 && hs(i, 4, 31) < 0.48 ? 2 : 1;
      col = y < 108 ? HAZE2 : (hs(i, 5, 31) < 0.38 ? N2 : (hs(i, 6, 31) < 0.45 ? C2 : INK));
      F(x, y, bw, bh, col);
      if (col !== INK && y >= 112) F(x, y + bh, bw, 1, INK);
    }
    /* Outer dark rock stalactite teeth framing upper edges */
    for (i = 0; i < 28; i++) {
      bx = ((i * 18) + ((hs(i, 1, 51) * 6) | 0)) | 0;
      if (bx > MOUTH_X - 16 && bx < MOUTH_X + MOUTH_W + 16) continue;
      bh = 8 + ((hs(i, 2, 51) * 24) | 0);
      bw = 5 + ((hs(i, 3, 51) * 7) | 0);
      for (sy = 0; sy < bh; sy++) {
        var sw = Math.max(1, Math.round(bw * (1 - sy / bh)));
        F(bx - (sw >> 1), sy, sw, 1, INK);
        if (sw > 2) F(bx - (sw >> 1) + 1, sy, Math.max(1, sw - 2), 1, C1);
        if (sw > 3) F(bx - (sw >> 1) + 1, sy, 1, 1, C2);
      }
    }
    /* Sparse rock wall ore veins & rare lilac crystals embedded strictly inside cave walls */
    for (i = 0; i < 12; i++) {
      var ws = i < 6 ? 0 : 1;
      by = 86 + ((hs(i, 2, 41) * 160) | 0);
      var edgeW = wallEdge(by, ws);
      if (ws === 0 && edgeW < 18) continue;
      if (ws === 1 && 480 - edgeW < 18) continue;
      bx = ws === 0 ? (6 + ((hs(i, 1, 41) * Math.max(1, edgeW - 18)) | 0))
                    : (edgeW + 8 + ((hs(i, 1, 41) * Math.max(1, 466 - edgeW - 14)) | 0));
      if (hs(i, 3, 41) < 0.34) {
        F(bx - 1, by - 3, 6, 8, INK);
        F(bx, by - 2, 2, 6, LILAC_RIM);
        F(bx + 2, by, 2, 4, LILAC);
        F(bx + 1, by - 1, 1, 2, LILAC_GLINT);
      } else {
        F(bx - 1, by - 1, 6, 4, INK);
        F(bx, by, 4, 2, ORE_DARK);
        F(bx + 1, by, 2, 1, ORE_GLINT);
      }
    }
    /* Arched tunnel portal mouth: cut transparent window so ungraded night sky + moon show through */
    g.globalCompositeOperation = 'destination-out';
    for (y = MOUTH_Y; y < MOUTH_Y + MOUTH_H; y++) {
      for (x = MOUTH_X; x < MOUTH_X + MOUTH_W; x++) {
        if (mouthEdge(x, y)) g.fillRect(x, y, 1, 1);
      }
    }
    g.globalCompositeOperation = 'source-over';
    /* Step-0 ink rim & rocky bevel framing the portal arch */
    for (y = MOUTH_Y - 3; y < MOUTH_Y + MOUTH_H; y++) {
      for (x = MOUTH_X - 3; x < MOUTH_X + MOUTH_W + 3; x++) {
        if (mouthEdge(x, y)) continue;
        if (mouthEdge(x, y + 1) || mouthEdge(x + 1, y) || mouthEdge(x - 1, y)) {
          F(x, y, 1, 1, INK);
        } else if (y < MOUTH_Y + 28 && (mouthEdge(x, y + 2) || mouthEdge(x + 2, y) || mouthEdge(x - 2, y))) {
          F(x, y, 1, 1, HAZE3);
        }
      }
    }
    /* Distant mountain silhouette ridge along bottom of portal mouth */
    for (x = MOUTH_X; x < MOUTH_X + MOUTH_W; x++) {
      if (!mouthEdge(x, MOUTH_Y + MOUTH_H - 1)) continue;
      topY = MOUTH_Y + MOUTH_H - 6 - ((Math.sin(x * 0.08) * 3 + hs(x >> 2, 1, 61) * 3) | 0);
      if (topY < MOUTH_Y + MOUTH_H - 1) F(x, topY, 1, MOUTH_Y + MOUTH_H - topY, HAZE0);
    }
    return c;
  }
  /* Crisp neutral-iron steel rails (cool sheen contrasts warm mine timber) */
  function bakeRails(only?, body?, top?) {
    var c = mk(480, 270), g = c.getContext('2d'), i, y, s, cx, hw, rw, side, x0;
    if (!g) return c;
    for (i = (only === undefined ? 0 : only); i < (only === undefined ? 4 : only + 1); i++) {
      for (y = 64; y < 270; y++) {
        s = sc(y); cx = lx(i, y); hw = Math.round(29 * s); rw = Math.max(1, Math.round(5 * s));
        for (side = -1; side <= 1; side += 2) {
          x0 = cx + side * hw - (rw >> 1);
          g.fillStyle = only === undefined ? INK : HAZARD_DARK;
          g.fillRect(x0 - (rw > 2 ? 1 : 0), y, rw + (rw > 2 ? 2 : 0), 1);
          g.fillStyle = body || N3;
          g.fillRect(x0, y, Math.max(1, rw - 1), 1);
          if (rw > 1) { g.fillStyle = top || '#9AA4BA'; g.fillRect(x0, y, Math.max(1, rw > 3 ? 2 : 1), 1); }
        }
      }
    }
    return c;
  }
  function bakeCart(P, wheels) {
    var c = mk(64, 40), g = c.getContext('2d'), r, ins, x, y;
    if (!g) return c;
    function F(a, b, w, h, s) { g.fillStyle = s; g.fillRect(a, b, w, h); }
    for (r = 0; r < 28; r++) {
      ins = (6 * r / 27) | 0; y = 6 + r;
      F(ins, y, 64 - 2 * ins, 1, INK);
      F(ins + 1, y, 62 - 2 * ins, 1, P[1]);
      F(ins + 1, y, 4, 1, P[2]);
      F(ins + 1, y, 1, 1, P[3]);
      F(63 - ins - 4, y, 3, 1, P[0]);
      if (r > 23) F(ins + 1, y, 62 - 2 * ins, 1, P[0]);
    }
    /* Heavy iron lip & reinforcement strap */
    F(2, 5, 60, 1, INK);
    F(3, 6, 58, 1, P[3]);
    F(3, 7, 58, 2, P[2]);
    F(2, 18, 60, 1, P[0]);
    F(2, 19, 60, 1, P[2]);
    F(2, 20, 60, 1, INK);
    /* Riveted iron bracing */
    for (x = 8; x < 58; x += 8) {
      F(x, 10, 2, 2, P[4]); F(x + 1, 11, 1, 1, INK);
      F(x, 22, 2, 2, P[4]); F(x + 1, 23, 1, 1, INK);
    }
    if (!wheels) return c;
    /* Rust trim band on player cart bottom to unify with cart timber palette */
    F(6, 26, 52, 2, C2);
    F(6, 26, 52, 1, C3);
    return c;
  }
  function bakeWheels() {
    var out = [], f, c, g, W = [4, 8, 10, 12, 12, 12, 12, 12, 12, 10, 8, 4], y, i;
    for (f = 0; f < 4; f++) {
      c = mk(12, 12); g = c.getContext('2d');
      if (!g) { out.push(c); continue; }
      for (y = 0; y < 12; y++) { g.fillStyle = INK; g.fillRect((12 - W[y]) >> 1, y, W[y], 1); }
      g.fillStyle = N3;
      if (f & 1) { for (i = 2; i < 10; i++) { g.fillRect(i, i, 1, 1); g.fillRect(11 - i, i, 1, 1); } }
      else { g.fillRect(5, 2, 2, 8); g.fillRect(2, 5, 8, 2); }
      out.push(c);
    }
    return out;
  }
  /* 4-band Bayer-dithered headlight cone aligned straight ahead of the cart headlamp (ART-BIBLE §2 B) */
  function bakeCone() {
    var W = 240, H = 152, c = mk(W, H), g = c.getContext('2d'), y, x, t, hw, ax, u, band, frac, lvl;
    if (!g) return c;
    var A = [0.44, 0.29, 0.16, 0.07];
    for (y = 0; y < H; y++) {
      /* t = 0 at cart headlamp (bottom), 1 far down the rails (top) */
      t = 1 - y / (H - 1);
      hw = Math.round(18 + t * 96);
      for (x = (W >> 1) - hw; x < (W >> 1) + hw; x++) {
        if (x < 0 || x >= W) continue;
        ax = Math.abs(x - (W >> 1)) / Math.max(1, hw);
        /* Flat 4-band wedge with narrow 1–2 px Bayer strip only at band transitions */
        u = Math.max(0, Math.min(1, ax * 0.86 + t * 0.26)) * 4;
        band = u | 0;
        if (band >= 4) continue;
        frac = u - band;
        lvl = frac > 0.78 && ((frac - 0.78) / 0.22) * 16 > bayerAt(x, y) ? band + 1 : band;
        if (lvl >= 4) continue;
        g.fillStyle = lvl === 0 && t < 0.24 ? FLAME : WARM;
        g.globalAlpha = A[lvl];
        g.fillRect(x, y, 1, 1);
      }
    }
    g.globalAlpha = 1;
    return c;
  }
  /* Stronger Bayer-dithered cavern edge vignette so outer rock stays moody & center action pops */
  function bakeVignette() {
    var c = mk(480, 270), g = c.getContext('2d'), x, y, nx, ny, d, u, band, frac, lvl;
    if (!g) return c;
    var A = [0, 0.16, 0.30, 0.44];
    g.fillStyle = '#09050F';
    for (y = 0; y < 270; y += 2) {
      ny = (y - 126) / 146;
      for (x = 0; x < 480; x += 2) {
        nx = (x - 240) / 242;
        d = Math.sqrt(nx * nx * 1.05 + ny * ny * 0.72);
        if (d < 0.62) continue;
        u = Math.min(1, (d - 0.62) / 0.52) * 3.2;
        band = u | 0;
        frac = u - band;
        lvl = frac > 0.72 && ((frac - 0.72) / 0.28) * 16 > bayerAt(x >> 1, y >> 1) ? band + 1 : band;
        if (lvl <= 0) continue;
        g.globalAlpha = A[Math.min(3, lvl)];
        g.fillRect(x, y, 2, 2);
      }
    }
    g.globalAlpha = 1;
    return c;
  }
  function ensureArt() {
    if (art) return;
    art = {
      tun: bakeTunnel(), rails: bakeRails(), hot: [], iron: bakeCart(IRON, true), rust: bakeCart(RUST, false),
      wheels: bakeWheels(), cone: bakeCone(), lanternHalo: bakeHalo(WARM, 64), lilacHalo: bakeHalo(LILAC, 32),
      vig: bakeVignette()
    };
    for (var i = 0; i < 4; i++) art.hot.push(bakeRails(i, HAZARD, WARM));
  }
  function railHot(i) {
    var k, ev, left;
    for (k = 0; k < EV.length; k++) {
      ev = EV[k];
      if (ev.kind !== 'cart' || ev.lane !== i) continue;
      left = ev.f - frames;
      if (left > 0 && left <= RAIL) return true;
    }
    return false;
  }
  /* reduced motion quantises approach to quarter steps (a 1.6 Hz hold) */
  function qu(u) { return reduced ? Math.floor(u * 4) / 4 : u; }
  function dispImg(im, x, y, w, h) { ctx.drawImage(im, Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  /* Distant unlit support ribs in cool 50% #0C0920 haze (parallax depth plane behind main timber) */
  function drawFarArches(fr) {
    var ph = (fr * 0.032) % 2.1, j, z, s, r, pw, lh;
    for (j = 4; j >= 0; j--) {
      z = 7.2 + j * 2.1 - ph;
      if (z < 6.4) continue;
      s = 1 / z; r = rect(z);
      pw = Math.max(2, Math.round(30 * s));
      lh = Math.max(2, Math.round(22 * s));
      ctx.fillStyle = HAZE1;
      ctx.fillRect(r[0], r[1], pw, r[3] - r[1]);
      ctx.fillRect(r[2] - pw, r[1], pw, r[3] - r[1]);
      ctx.fillRect(r[0], r[1], r[2] - r[0], lh);
      ctx.fillStyle = HAZE2;
      ctx.fillRect(r[0], r[1], r[2] - r[0], 1);
      ctx.fillRect(r[0] + pw - 1, r[1] + lh, 1, r[3] - r[1] - lh);
    }
  }
  /* Scrolling stalactites, wall-mounted ore glints/lilac crystals (NEVER floating on track bed!) & rubble */
  function drawWallProps(fr) {
    var ph = (fr * 0.06) % 1.9, nf = Math.floor(fr * 0.06 / 1.9), j, z, s, r, id, side, bx, by, bw, bh, stH, stX, i, eX;
    for (j = 5; j >= 0; j--) {
      z = 1.25 + j * 1.9 - ph; id = j + nf;
      if (z < 1.15 || z > 10.5) continue;
      s = 1 / z; r = rect(z);
      /* Ceiling stalactite flanking the portal */
      if (hs(id, 1, 71) < 0.65 && r[1] >= 0) {
        stX = r[0] + Math.round((r[2] - r[0]) * (0.14 + hs(id, 2, 71) * 0.72));
        stH = Math.max(2, Math.round((18 + hs(id, 3, 71) * 24) * s));
        bw = Math.max(2, Math.round(14 * s));
        for (i = 0; i < stH; i++) {
          var w1 = Math.max(1, Math.round(bw * (1 - i / stH)));
          ctx.fillStyle = INK; ctx.fillRect(stX - (w1 >> 1), r[1] + i, w1, 1);
          if (w1 > 2) { ctx.fillStyle = C1; ctx.fillRect(stX - (w1 >> 1) + 1, r[1] + i, w1 - 2, 1); }
        }
      }
      /* Embed ore glints & rare lilac crystals STRICTLY inside the left/right rock wall faces */
      for (side = 0; side < 2; side++) {
        by = Math.max(76, Math.min(248, r[1] + Math.round((r[3] - r[1]) * (0.36 + hs(id, side, 72) * 0.34))));
        eX = wallEdge(by, side);
        bw = Math.max(3, Math.round(10 * s));
        bh = Math.max(3, Math.round(9 * s));
        bx = side === 0 ? Math.min(eX - bw - 4, Math.max(6, Math.round(eX * (0.35 + hs(id, side, 77) * 0.45))))
                        : Math.max(eX + 4, Math.min(474 - bw, Math.round(eX + (480 - eX) * (0.2 + hs(id, side, 77) * 0.45))));
        if (side === 0 && bx < 4) continue;
        if (side === 1 && bx + bw > 476) continue;
        if (hs(id, side, 73) < 0.3) {
          /* Rare lilac crystal shard cluster (neu's thread) */
          if (art && art.lilacHalo && s > 0.22) {
            var prev = ctx.globalAlpha, hr = Math.round(20 * s) + 3;
            ctx.globalAlpha = 0.24;
            ctx.drawImage(art.lilacHalo, Math.round(bx + bw / 2 - hr), Math.round(by + bh / 2 - hr), hr * 2, hr * 2);
            ctx.globalAlpha = prev;
          }
          ctx.fillStyle = INK; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
          ctx.fillStyle = LILAC_RIM; ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = LILAC; ctx.fillRect(bx + 1, by, Math.max(1, bw - 2), Math.max(1, bh - 1));
          ctx.fillStyle = LILAC_GLINT; ctx.fillRect(bx + 1, by, 1, Math.max(1, bh >> 1));
        } else if (hs(id, side, 74) < 0.55) {
          /* Warm gold ore glint pocket */
          ctx.fillStyle = INK; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 1);
          ctx.fillStyle = ORE_DARK; ctx.fillRect(bx, by, bw, Math.max(1, bh - 1));
          ctx.fillStyle = ORE_GLINT; ctx.fillRect(bx + 1, by, Math.max(1, bw - 2), Math.max(1, (bh >> 1)));
        }
        /* Foreground rock boulder anchored firmly along the wall base */
        if (s > 0.26 && hs(id, side, 75) < 0.65) {
          var fy = Math.round(Math.min(254, r[3] - 18 * s));
          var fe = wallEdge(fy, side);
          var rw = Math.max(4, Math.round(22 * s)), rh = Math.max(3, Math.round(12 * s));
          var fx = side === 0 ? Math.max(2, fe - 4) : Math.min(478 - rw, fe - rw + 4);
          ctx.fillStyle = INK; ctx.fillRect(fx, fy, rw, rh + 1);
          ctx.fillStyle = hs(id, side, 76) < 0.5 ? N1 : C1; ctx.fillRect(fx + 1, fy + 1, Math.max(1, rw - 2), Math.max(1, rh - 1));
          ctx.fillStyle = hs(id, side, 76) < 0.5 ? N3 : C3; ctx.fillRect(fx + 1, fy + 1, Math.max(1, rw - 2), 1);
        }
      }
    }
  }
  /* Hero mine timber support beams: moody C1/C2/C3 timber, contiguous diagonal knee braces, rivets & lanterns */
  function drawFrames(fr) {
    var ph = (fr * 0.06) % 1.9, nf = Math.floor(fr * 0.06 / 1.9), j, z, s, r, pw, lh, id, lx0, ly, lw, lhh, sway, br, k, stepW;
    for (j = 5; j >= 0; j--) {
      z = 1.25 + j * 1.9 - ph; id = j + nf;
      if (z < 1.25) continue;
      s = 1 / z; r = rect(z);
      /* Skip outer frame clipped completely past viewport edges */
      if (r[0] < -40 || r[2] > 520) continue;
      pw = Math.max(2, Math.round(42 * s)); lh = Math.max(2, Math.round(28 * s));
      var topY = Math.max(0, r[1]);
      var postH = r[3] - topY;
      if (r[1] < 0) lh = Math.max(6, Math.min(12, lh + r[1]));
      /* Step-0 ink silhouette wrapping left post, right post, and overhead lintel */
      ctx.fillStyle = INK;
      ctx.fillRect(r[0] - 1, topY - 1, pw + 2, postH + 2);
      ctx.fillRect(r[2] - pw - 1, topY - 1, pw + 2, postH + 2);
      ctx.fillRect(r[0] - 1, topY - 1, r[2] - r[0] + 2, lh + 2);
      /* Timber base (step 1 dark wood) */
      ctx.fillStyle = C1;
      ctx.fillRect(r[0], topY, pw, postH);
      ctx.fillRect(r[2] - pw, topY, pw, postH);
      ctx.fillRect(r[0], topY, r[2] - r[0], lh);
      if (pw > 3) {
        /* Timber mid body (step 2) */
        ctx.fillStyle = C2;
        ctx.fillRect(r[0] + 1, topY + lh, pw - 2, postH - lh);
        ctx.fillRect(r[2] - pw + 1, topY + lh, pw - 2, postH - lh);
        ctx.fillRect(r[0] + 1, topY + 1, r[2] - r[0] - 2, Math.max(1, lh - 2));
        /* Inner warm catchlight facing track/lantern (step 3) */
        ctx.fillStyle = C3;
        ctx.fillRect(r[0] + pw - 2, topY + lh, 1, postH - lh);
        ctx.fillRect(r[2] - pw + 1, topY + lh, 1, postH - lh);
        ctx.fillRect(r[0] + 1, topY + lh - 2, r[2] - r[0] - 2, 1);
        /* Top lantern bounce highlight (step 4, only on lantern frames) */
        if (id % 2 === 0) {
          ctx.fillStyle = C4;
          ctx.fillRect(240 - Math.round(62 * s), topY + lh - 2, Math.round(124 * s), 1);
        }
        /* Wood grain seam on wide foreground posts */
        if (pw >= 12) {
          ctx.fillStyle = C0;
          ctx.fillRect(r[0] + (pw >> 1), topY + lh + 2, 1, postH - lh - 4);
          ctx.fillRect(r[2] - (pw >> 1), topY + lh + 2, 1, postH - lh - 4);
        }
        /* Solid contiguous diagonal knee braces (bold silhouette, framed cleanly inside viewport) */
        if (pw >= 5 && r[1] >= 4) {
          br = Math.round(42 * s);
          stepW = Math.max(2, Math.round(8 * s));
          for (k = 0; k < br; k++) {
            var yy = topY + lh + br - k - 1;
            /* Left brace */
            ctx.fillStyle = INK; ctx.fillRect(r[0] + pw + k - 1, yy - 1, stepW + 2, 3);
            ctx.fillStyle = C2; ctx.fillRect(r[0] + pw + k, yy, stepW, 1);
            if (k < 2 || k > br - 3) { ctx.fillStyle = C4; ctx.fillRect(r[0] + pw + k, yy, stepW, 1); }
            /* Right brace */
            ctx.fillStyle = INK; ctx.fillRect(r[2] - pw - k - stepW - 1, yy - 1, stepW + 2, 3);
            ctx.fillStyle = C2; ctx.fillRect(r[2] - pw - k - stepW, yy, stepW, 1);
            if (k < 2 || k > br - 3) { ctx.fillStyle = C4; ctx.fillRect(r[2] - pw - k - stepW, yy, stepW, 1); }
          }
        }
        /* Iron joinery straps + nailed rivets at top corners */
        var sw = Math.max(2, Math.round(7 * s));
        ctx.fillStyle = N1;
        ctx.fillRect(r[0] + 1, topY + lh - 1, pw - 2, sw);
        ctx.fillRect(r[2] - pw + 1, topY + lh - 1, pw - 2, sw);
        if (pw >= 8) {
          ctx.fillStyle = N4;
          ctx.fillRect(r[0] + 3, topY + lh + 1, 2, 2);
          ctx.fillRect(r[0] + pw - 5, topY + lh + 1, 2, 2);
          ctx.fillRect(r[2] - pw + 3, topY + lh + 1, 2, 2);
          ctx.fillRect(r[2] - 5, topY + lh + 1, 2, 2);
        }
      }
      /* Hanging mine lanterns on every 2nd frame with tighter 4-band Bayer warm halo */
      if (id % 2 === 0 && r[1] >= 0) {
        sway = reduced ? 0 : Math.round(Math.sin(fr * 0.09 + id * 1.7) * Math.max(1, 2 * s));
        lw = Math.max(2, Math.round(6 * s)); lhh = Math.max(3, Math.round(8 * s));
        lx0 = 240 + sway - (lw >> 1);
        ly = topY + lh + Math.max(2, Math.round(5 * s));
        drawBayerGlow(240 + sway, ly + (lhh >> 1), Math.round(36 * s) + 8, 0.42);
        ctx.fillStyle = N2; ctx.fillRect(240 + (sway >> 1), topY + lh, 1, Math.max(1, ly - topY - lh));
        ctx.fillStyle = INK; ctx.fillRect(lx0 - 1, ly - 1, lw + 2, lhh + 2);
        ctx.fillStyle = N3; ctx.fillRect(lx0 - 1, ly - 1, lw + 2, 1);
        ctx.fillStyle = WARM; ctx.fillRect(lx0, ly, lw, lhh);
        if (lw > 2) { ctx.fillStyle = FLAME; ctx.fillRect(240 + sway - 1, ly + 1, Math.max(1, lw - 3), Math.max(1, lhh - 2)); }
      }
    }
  }
  function drawSleepers(fr) {
    var ph = (fr * 0.045) % 0.9, k, d, y, s, h, i, cx, hw;
    for (k = 12; k >= 0; k--) {
      d = 1.1 + k * 0.9 - ph;
      if (d < 1.1 || d > 12) continue;
      s = 1 / d; y = Math.round(60 + 230 * s);
      if (y > 268) continue;
      h = Math.max(2, Math.round(7 * s)); hw = Math.round(42 * s);
      for (i = 0; i < 4; i++) {
        cx = lx(i, y);
        ctx.fillStyle = INK;
        ctx.fillRect(cx - hw, y + h, hw * 2, Math.max(1, h >> 1));
        ctx.fillStyle = d > 6.5 ? HAZE2 : C2;
        ctx.fillRect(cx - hw, y, hw * 2, h);
        if (h > 2) {
          ctx.fillStyle = d > 6.5 ? HAZE3 : C3;
          ctx.fillRect(cx - hw, y, hw * 2, 1);
          if (h > 4) {
            ctx.fillStyle = C4;
            ctx.fillRect(cx - hw + 2, y + 1, Math.max(1, hw * 2 - 4), 1);
          }
          /* Iron rail spikes */
          ctx.fillStyle = N4;
          ctx.fillRect(cx - Math.round(29 * s), y + 1, 1, Math.max(1, h - 2));
          ctx.fillRect(cx + Math.round(29 * s), y + 1, 1, Math.max(1, h - 2));
        }
      }
    }
  }
  /* Threatened lane telegraph: crisp ungraded #FF7A2E hazard bars with bright #ffe080 core */
  function drawLit(i, fr) {
    var y, s, cx, hw, rw, h, off = (fr * 0.65) % 14 | 0;
    for (y = 64 + off; y < 262; y += 14) {
      s = sc(y); cx = lx(i, y); hw = Math.round(29 * s); rw = Math.max(2, Math.round(6 * s)); h = 6 + Math.round(6 * s);
      ctx.fillStyle = HAZARD;
      ctx.fillRect(cx - hw - (rw >> 1) - 1, y - 1, rw + 2, h + 2);
      ctx.fillRect(cx + hw - (rw >> 1) - 1, y - 1, rw + 2, h + 2);
      ctx.fillStyle = '#ffe080';
      ctx.fillRect(cx - hw - (rw >> 1), y, rw, h);
      ctx.fillRect(cx + hw - (rw >> 1), y, rw, h);
    }
  }
  /* Track gap hazard: 4x4 Bayer #FF7A2E / #3A1408 caution lip (ART-BIBLE §7) + abyss pit */
  function drawHole(ev) {
    var t = frames - (ev.f - GAP_LEAD), u, s, y, h, x0, x1, i, xx, yy;
    if (t < 0 || frames > ev.f + HIT) return;
    u = qu(Math.min(1, t / (GAP_LEAD + 22)));
    s = 0.12 + 0.88 * u;
    y = Math.round(64 + 176 * u * u * 0.98 + 14 * u);
    h = Math.max(4, Math.round(36 * s));
    x0 = lx(0, y + h) - Math.round(44 * s); x1 = lx(3, y + h) + Math.round(44 * s);
    /* Abyssal pit */
    ctx.fillStyle = '#080614'; ctx.fillRect(x0, y, x1 - x0, h);
    /* 4x4 Bayer caution strip along both hazard lips */
    var lipH = Math.max(2, Math.round(4 * s));
    for (yy = 0; yy < lipH; yy++) {
      for (xx = x0; xx < x1; xx += 2) {
        ctx.fillStyle = ((xx >> 2) + (yy >> 1)) & 1 ? HAZARD : HAZARD_DARK;
        ctx.fillRect(xx, y - lipH + yy, 2, 1);
        ctx.fillRect(xx, y + h + yy, 2, 1);
      }
    }
    ctx.fillStyle = '#E4602A'; ctx.fillRect(x0, y - 1, x1 - x0, 1);
    ctx.fillRect(x0, y + h, x1 - x0, 1);
    /* Falling warning sparks / gravel */
    ctx.fillStyle = ORE_GLINT;
    for (i = 0; i < 4; i++) ctx.fillRect(x0 + 8 + ((hs(i, ev.f, 1) * (x1 - x0 - 16)) | 0), y + 2 + ((hs(i, ev.f, 2) * (h - 4)) | 0), 2, 1);
  }
  /* A heap of ore rides in every oncoming cart with warm gold ore glints */
  function ore(cx, yt, s) {
    var r = function (dx, dy, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(cx + dx * s), Math.round(yt + dy * s), Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))); };
    r(-21, 0, 42, 6, INK); r(-14, -4, 28, 6, INK); r(-4, -7, 10, 5, INK);
    r(-20, 1, 40, 5, '#6a5038'); r(-13, -3, 26, 5, '#6a5038'); r(-3, -6, 8, 4, '#6a5038');
    r(-20, 1, 40, 1, C4); r(-13, -3, 26, 1, C4); r(-3, -6, 8, 1, C4);
    r(-8, 3, 3, 2, C1); r(6, 2, 4, 2, C1);
    r(-2, -2, 3, 2, ORE_GLINT); r(10, 1, 2, 2, ORE_GLINT);
  }
  function drawCart(ev) {
    var u = qu(Math.max(0, Math.min(1, 1 - (ev.f - frames) / 150))), s = 0.3 + 0.7 * u, w = 64 * s, h = 40 * s, yt = 70 + 116 * u, cx = lx(ev.lane, yt + h);
    ctx.fillStyle = INK;
    ctx.fillRect(Math.round(cx - w / 2 + 2 * s), Math.round(yt + h - 3 * s), Math.round(w - 4 * s), Math.max(1, Math.round(4 * s)));
    dispImg(art.rust, cx - w / 2, yt, w, h);
    ore(cx, yt, s);
    ctx.fillStyle = INK;
    ctx.fillRect(Math.round(cx - w / 2 + 5 * s), Math.round(yt + h - 11 * s), Math.round(12 * s), Math.round(11 * s));
    ctx.fillRect(Math.round(cx + w / 2 - 17 * s), Math.round(yt + h - 11 * s), Math.round(12 * s), Math.round(11 * s));
    ctx.fillStyle = N3;
    ctx.fillRect(Math.round(cx - w / 2 + 9 * s), Math.round(yt + h - 7 * s), Math.max(1, Math.round(4 * s)), Math.max(1, Math.round(4 * s)));
    ctx.fillRect(Math.round(cx + w / 2 - 13 * s), Math.round(yt + h - 7 * s), Math.max(1, Math.round(4 * s)), Math.max(1, Math.round(4 * s)));
  }
  /* Crisp ungraded orange #FF7A2E hazard beacon on oncoming cart front lip */
  function drawCartBeacon(ev) {
    var u = qu(Math.max(0, Math.min(1, 1 - (ev.f - frames) / 150))), s = 0.3 + 0.7 * u, w = 64 * s, h = 40 * s, yt = 70 + 116 * u, cx = lx(ev.lane, yt + h);
    var lw = Math.max(2, Math.round(6 * s)), lh = Math.max(2, Math.round(4 * s));
    var lxL = Math.round(cx - w * 0.32 - lw / 2), lxR = Math.round(cx + w * 0.32 - lw / 2), ly = Math.round(yt + 12 * s);
    var blink = reduced || ((frames >> 3) & 1) === 0;
    ctx.fillStyle = blink ? HAZARD : HAZARD_DARK;
    ctx.fillRect(lxL, ly, lw, lh);
    ctx.fillRect(lxR, ly, lw, lh);
    if (blink && lw >= 3) {
      ctx.fillStyle = WARM;
      ctx.fillRect(lxL + 1, ly + 1, lw - 2, Math.max(1, lh - 2));
      ctx.fillRect(lxR + 1, ly + 1, lw - 2, Math.max(1, lh - 2));
    }
  }
  /* the hub is live so the socket, cap and sheen stay crisp over the spinning spokes */
  function hub(x, y) {
    ctx.fillStyle = '#14110e'; ctx.fillRect(x + 3, y + 3, 6, 6);
    ctx.fillStyle = N3; ctx.fillRect(x + 4, y + 4, 4, 4);
    ctx.fillStyle = N5; ctx.fillRect(x + 4, y + 4, 2, 1);
  }
  function drawPlayerCart(px, py) {
    var L = NEU.engineLook, wf = reduced ? 0 : ((frames / 7) | 0) & 3, lean = reduced ? 0 : leanX;
    ctx.fillStyle = INK;
    ctx.fillRect(px - 30, py + 36, 60, 5);
    ctx.fillStyle = C0;
    ctx.fillRect(px - 32, py + 38, 64, 2);
    if (L && L.drawPlayer) L.drawPlayer(ctx, px + lean, py + 16, 'up', 0, false, 2, reduced ? 0 : frames * 16);
    else {
      ctx.fillStyle = '#f0d8a8'; ctx.fillRect(px - 8 + lean, py - 8, 16, 14);
      ctx.fillStyle = '#3a2418'; ctx.fillRect(px - 8 + lean, py - 12, 16, 6);
    }
    dispImg(art.iron, px - 32, py, 64, 40);
    ctx.drawImage(art.wheels[wf], px - 27, py + 28);
    ctx.drawImage(art.wheels[wf], px + 15, py + 28);
    hub(px - 27, py + 28); hub(px + 15, py + 28);
    /* Center-front brass headlamp aligned precisely with the 4-band Bayer beam */
    ctx.fillStyle = INK; ctx.fillRect(px - 5, py - 1, 10, 7);
    ctx.fillStyle = C5; ctx.fillRect(px - 4, py, 8, 5);
    ctx.fillStyle = WARM; ctx.fillRect(px - 3, py + 1, 6, 3);
    ctx.fillStyle = '#fff6c0'; ctx.fillRect(px - 2, py + 1, 4, 2);
  }
  /* Compute player cart draw coordinates for the active phase */
  function playerPos() {
    var py = 186 - (jumpN > 0 ? 18 : 0), px = lx(lane, 226), alpha = 1, dk, fall, rk, ease;
    if (phase === 'dying') {
      dk = Math.min(1, deathT / deathLen());
      fall = reduced ? 0 : Math.round(dk * dk * (deathKind === 'gap' ? 64 : 40));
      px = lx(deathLane, 226) + (reduced ? 0 : Math.round(dk * dk * (deathLane < 1 ? -12 : 12)));
      py += fall;
      alpha = Math.max(0.35, 1 - dk * 0.65);
    } else if (phase === 'respawn') {
      rk = Math.min(1, respT / respawnLen());
      ease = 1 - Math.pow(1 - rk, 3);
      px = Math.round(respX + (lx(respLane, 226) - respX) * ease);
      py = Math.round(respY + (186 - respY) * ease);
    }
    return { px: px, py: py, alpha: alpha };
  }
  function drawSkyFallback() {
    var bands = [[0, '#120D2A'], [0.30, '#0C0920'], [0.55, '#080614'], [0.70, '#06050D'], [0.85, '#05040B']], i, y0, y1;
    for (i = 0; i < bands.length; i++) {
      y0 = MOUTH_Y + Math.round((bands[i][0] as number) * MOUTH_H);
      y1 = i + 1 < bands.length ? MOUTH_Y + Math.round((bands[i + 1][0] as number) * MOUTH_H) : MOUTH_Y + MOUTH_H;
      ctx.fillStyle = bands[i][1] as string;
      ctx.fillRect(MOUTH_X, y0, MOUTH_W, y1 - y0);
    }
    ctx.fillStyle = LILAC;
    ctx.fillRect(MOUTH_X + Math.round(MOUTH_W * 0.82) - 4, MOUTH_Y + Math.round(MOUTH_H * 0.20) - 4, 8, 8);
    ctx.fillStyle = '#1A1430';
    ctx.fillRect(MOUTH_X + Math.round(MOUTH_W * 0.82) - 6, MOUTH_Y + Math.round(MOUTH_H * 0.20) - 4, 5, 6);
  }
  /* Pass 1 (graded 'cart'): mine cavern, far arches, wall props, timber, sleepers, base rails, headlight cone, vignette */
  function drawArtBg(lp, pos) {
    ctx.drawImage(art.tun, 0, 0);
    drawFarArches(lp);
    drawWallProps(lp);
    drawFrames(lp);
    drawSleepers(lp);
    ctx.drawImage(art.rails, 0, 0);
    /* Centered 4-band Bayer headlight cone shining forward down the tracks */
    ctx.drawImage(art.cone, Math.round(pos.px - 120), Math.round(pos.py - 148));
    /* Subtle headlamp-punched ambient cave dim (evenodd cut keeps the cone bright) */
    ctx.beginPath();
    ctx.rect(0, 0, 480, 270);
    ctx.moveTo(pos.px, pos.py + 2);
    ctx.lineTo(pos.px - 114, 16);
    ctx.lineTo(pos.px + 114, 16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(12,7,20,0.09)';
    ctx.fill('evenodd');
    ctx.drawImage(art.vig, 0, 0);
  }
  /* Pass 2 (ungraded): ground hazard telegraphs & track gaps */
  function drawFxMid(lp) {
    var i, ev;
    for (i = 0; i < 4; i++) if (railHot(i)) { ctx.drawImage(art.hot[i], 0, 0); drawLit(i, lp); }
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (ev.kind === 'gap') drawHole(ev);
    }
  }
  /* Pass 3 (graded 'cart'): oncoming carts, player cart & drifting dust motes */
  function drawArtFg(pos) {
    var i, ev, p;
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (ev.kind === 'gap') continue;
      if (frames < ev.f - 150 || frames > ev.f + 8) continue;
      drawCart(ev);
    }
    ctx.globalAlpha = pos.alpha;
    drawPlayerCart(pos.px, pos.py);
    ctx.globalAlpha = 1;
    if (!reduced) {
      ctx.fillStyle = WARM;
      for (i = 0; i < dust.length; i++) {
        p = dust[i];
        ctx.globalAlpha = 0.55;
        ctx.fillRect(p.x | 0, p.y | 0, 1, 1 + (p.life > 22 ? 1 : 0));
      }
      ctx.globalAlpha = 1;
    }
  }
  /* Pass 4 (ungraded): oncoming cart warning beacons, crisp rail sparks, blackout fades & juice particles */
  function drawFxTop() {
    var i, ev, fade;
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (ev.kind !== 'cart' || frames < ev.f - 150 || frames > ev.f + 8) continue;
      drawCartBeacon(ev);
    }
    if (!reduced) {
      for (i = 0; i < spk.length; i++) {
        var sp = spk[i];
        ctx.fillStyle = sp.life > 12 ? FLAME : (sp.life > 6 ? WARM : HAZARD);
        ctx.fillRect(sp.x | 0, sp.y | 0, sp.life > 10 ? 2 : 1, sp.life > 10 ? 2 : 1);
      }
    }
    if (phase === 'hole' || phase === 'done') {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 270 - (phase === 'done' ? 270 : holeN * 8), 480, 270);
    }
    fade = 0;
    if (phase === 'dying') fade = Math.max(0, Math.min(1, (deathT - (deathLen() - 18)) / 18));
    else if (phase === 'respawn') fade = Math.max(0, Math.min(1, 1 - respT / 18));
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 480, 270);
      ctx.globalAlpha = 1;
    }
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, STEP);
  }
  function draw2d() {
    var shook, lp = reduced ? 0 : frames, pos = playerPos();
    ctx.imageSmoothingEnabled = false;
    shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, 480, 270) : false;
    drawSkyFallback();
    drawArtBg(lp, pos);
    drawFxMid(lp);
    drawArtFg(pos);
    drawFxTop();
    if (NEU.juice && NEU.juice.end) NEU.juice.end(ctx, shook);
  }
  var pixiImgIds = new WeakMap(), pixiImgNext = 0;
  var pixiLayers: any = null;
  function pixiTexture(gfx, source) {
    var id = pixiImgIds.get(source);
    if (id === undefined) { id = ++pixiImgNext; pixiImgIds.set(source, id); }
    var texture = gfx.texture('cart/img/' + id, function () { return source; });
    texture.source.scaleMode = 'nearest';
    return texture;
  }
  function makePainter(gfx, pixi, rootLayer) {
    var matrix = new DOMMatrix(), stack = [], pathOps = [];
    var layer = rootLayer, batch = null;
    function ensureLayer() {
      if (!layer) {
        if (matrix.isIdentity) layer = rootLayer;
        else {
          layer = new pixi.Container();
          layer.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
          rootLayer.addChild(layer);
        }
      }
      return layer;
    }
    function flushBatch() { batch = null; }
    function resetLayer() { layer = null; batch = null; }
    var paint: any = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      globalAlpha: 1,
      lineWidth: 1,
      imageSmoothingEnabled: false,
      getTransform: function () { return DOMMatrix.fromMatrix(matrix); },
      save: function () {
        stack.push({
          matrix: DOMMatrix.fromMatrix(matrix),
          fillStyle: paint.fillStyle,
          strokeStyle: paint.strokeStyle,
          globalAlpha: paint.globalAlpha,
          lineWidth: paint.lineWidth,
          imageSmoothingEnabled: paint.imageSmoothingEnabled
        });
      },
      restore: function () {
        var state = stack.pop();
        if (!state) return;
        matrix = state.matrix;
        paint.fillStyle = state.fillStyle;
        paint.strokeStyle = state.strokeStyle;
        paint.globalAlpha = state.globalAlpha;
        paint.lineWidth = state.lineWidth;
        paint.imageSmoothingEnabled = state.imageSmoothingEnabled;
        resetLayer();
      },
      translate: function (x, y) { matrix.translateSelf(x, y); resetLayer(); },
      rotate: function (a) { matrix.rotateSelf(a * 180 / Math.PI); resetLayer(); },
      scale: function (sx, sy) { matrix.scaleSelf(sx, sy); resetLayer(); },
      fillRect: function (x, y, w, h) {
        if (!w || !h || paint.globalAlpha <= 0) return;
        if (w < 0) { x += w; w = -w; }
        if (h < 0) { y += h; h = -h; }
        if (!batch) {
          batch = new pixi.Graphics();
          ensureLayer().addChild(batch);
        }
        batch.rect(x, y, w, h).fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
      },
      drawImage: function (source) {
        var args = Array.prototype.slice.call(arguments, 1);
        var sx = 0, sy = 0, sw = source.width, sh = source.height, x, y, w, h;
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        if (!source || sw <= 0 || sh <= 0 || !w || !h || paint.globalAlpha <= 0) return;
        flushBatch();
        var texture = pixiTexture(gfx, source);
        if (sx || sy || sw !== source.width || sh !== source.height) {
          texture = new pixi.Texture({ source: texture.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
        }
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x, y);
        sprite.width = w;
        sprite.height = h;
        sprite.alpha = paint.globalAlpha;
        ensureLayer().addChild(sprite);
      },
      beginPath: function () { pathOps = []; },
      rect: function (x, y, w, h) { pathOps.push({ kind: 'rect', x: x, y: y, w: w, h: h }); },
      moveTo: function (x, y) { pathOps.push({ kind: 'poly', pts: [x, y], closed: false }); },
      lineTo: function (x, y) {
        var last = pathOps[pathOps.length - 1];
        if (last && last.kind === 'poly') last.pts.push(x, y);
        else pathOps.push({ kind: 'poly', pts: [x, y], closed: false });
      },
      closePath: function () {
        var last = pathOps[pathOps.length - 1];
        if (last && last.kind === 'poly') last.closed = true;
      },
      arc: function (x, y, r, a0, a1, ccw?) {
        pathOps.push({ kind: 'arc', x: x, y: y, r: r, a0: a0, a1: a1, ccw: !!ccw });
      },
      fill: function (rule?) {
        var i, op, g, style;
        if (!pathOps.length || paint.globalAlpha <= 0) return;
        flushBatch();
        g = new pixi.Graphics();
        style = { color: paint.fillStyle, alpha: paint.globalAlpha };
        for (i = 0; i < pathOps.length; i++) {
          op = pathOps[i];
          if (op.kind === 'rect') g.rect(op.x, op.y, op.w, op.h);
          else if (op.kind === 'poly') g.poly(op.pts, op.closed);
          else if (op.kind === 'arc') {
            if (Math.abs(op.a1 - op.a0) >= Math.PI * 2 - 1e-4) g.circle(op.x, op.y, op.r);
            else g.arc(op.x, op.y, op.r, op.a0, op.a1, op.ccw);
          }
          if (i === 0) g.fill(style);
          else if (rule === 'evenodd') g.cut();
          else g.fill(style);
        }
        ensureLayer().addChild(g);
      },
      stroke: function () {
        var i, op, g, style;
        if (!pathOps.length || paint.globalAlpha <= 0) return;
        flushBatch();
        g = new pixi.Graphics();
        style = { color: paint.strokeStyle, alpha: paint.globalAlpha, width: paint.lineWidth };
        for (i = 0; i < pathOps.length; i++) {
          op = pathOps[i];
          if (op.kind === 'rect') g.rect(op.x, op.y, op.w, op.h);
          else if (op.kind === 'poly') g.poly(op.pts, op.closed);
          else if (op.kind === 'arc') {
            if (Math.abs(op.a1 - op.a0) >= Math.PI * 2 - 1e-4) g.circle(op.x, op.y, op.r);
            else g.arc(op.x, op.y, op.r, op.a0, op.a1, op.ccw);
          }
        }
        g.stroke(style);
        ensureLayer().addChild(g);
      }
    };
    return paint;
  }
  function ensurePixiLayers(pixi, stage) {
    if (pixiLayers && pixiLayers.stage === stage && !stage.destroyed) return pixiLayers;
    var sky = new pixi.Container();
    sky.__neuFrameRoot = true;
    sky.position.set(MOUTH_X, MOUTH_Y);
    var artBg = new pixi.Container();
    artBg.__neuFrameRoot = true;
    var fxMid = new pixi.Container();
    var artFg = new pixi.Container();
    artFg.__neuFrameRoot = true;
    var fxTop = new pixi.Container();
    stage.addChild(sky);
    stage.addChild(artBg);
    stage.addChild(fxMid);
    stage.addChild(artFg);
    stage.addChild(fxTop);
    pixiLayers = { stage: stage, sky: sky, artBg: artBg, fxMid: fxMid, artFg: artFg, fxTop: fxTop };
    return pixiLayers;
  }
  function clearLayer(layer) {
    layer.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
  }
  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('cart'), L = NEU.engineLook;
    var layers = ensurePixiLayers(pixi, stage);
    var saved = ctx, lp = reduced ? 0 : frames, pos = playerPos(), shook;
    var camX = (lane - 1.5) * 40, camY = -frames * 0.25;
    /* Ungraded stepped night sky + crescent moon behind the arched tunnel mouth */
    if (L && L.resetPixiPool && L.sky) {
      L.resetPixiPool(layers.sky);
      L.sky(layers.sky, MOUTH_W, MOUTH_H, camX, camY, 'cart', { horizon: MOUTH_H });
    }
    clearLayer(layers.artBg);
    clearLayer(layers.fxMid);
    clearLayer(layers.artFg);
    clearLayer(layers.fxTop);
    /* Grade ONLY the world art containers, never sky, telegraphs, hazards, sparks, or fades */
    if (L && L.grade) {
      L.grade(layers.artBg, 'cart');
      L.grade(layers.artFg, 'cart');
    }
    var pBg = makePainter(gfx, pixi, layers.artBg);
    var pMid = makePainter(gfx, pixi, layers.fxMid);
    var pFg = makePainter(gfx, pixi, layers.artFg);
    var pTop = makePainter(gfx, pixi, layers.fxTop);
    try {
      ctx = pTop;
      shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, 480, 270) : false;
      ctx = pBg;
      drawArtBg(lp, pos);
      ctx = pMid;
      drawFxMid(lp);
      ctx = pFg;
      drawArtFg(pos);
      ctx = pTop;
      drawFxTop();
      if (NEU.juice && NEU.juice.end) NEU.juice.end(ctx, shook);
    } finally { ctx = saved; }
    gfx.present('cart', canvas);
  }
  function draw() {
    if (!ctx) return;
    ensureArt();
    if (!NEU.gfx) return;
    drawPixi();
  }
  function getState() {
    var g = [], i;
    for (i = 0; i < EV.length; i++) {
      if (EV[i].kind === 'cart' && frames >= EV[i].f - TELE && frames < EV[i].f) g.push(EV[i].lane);
    }
    return {
      t: frames / 60, frames: frames, lane: lane, jumping: jumpN > 0,
      dead: dead, done: done, phase: phase, checkpoint: checkpoint,
      glints: g, dust: dust.length, sparks: sparks, hole: phase === 'hole' || phase === 'done'
    };
  }
  function open() {
    if (live) close();
    ensure();
    motion();
    reset();
    if (NEU.save) NEU.save.flag('cart_mid', null);
    live = true;
    overlay.hidden = false;
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
    NEU.activeMinigame = 'cart';
    document.body.classList.add('is-playing');
    if (NEU.kernel) NEU.kernel.push('cart');
    dbgLog('cart','open scene=cart');
    draw();
    return true;
  }
  function close() {
    if (!live && (!overlay || overlay.hidden)) return;
    if (live) dbgLog('cart','close scene=cart phase='+phase);
    live = false;
    pixiLayers = null;
    if (NEU.gfx) NEU.gfx.release('cart');
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'cart') NEU.activeMinigame = null;
    document.body.classList.remove('is-playing');
    if (NEU.kernel && NEU.kernel.current() === 'cart') NEU.kernel.pop();
  }
  function deathStep() {
    deathT++;
    if (deathT >= deathLen()) startRespawn();
  }
  function startRespawn() {
    frames = respFrames;
    lane = respLane;
    jumpN = 0;
    held = { up: false, down: false, jump: false };
    phase = 'respawn';
    respT = 0;
    respX = lx(deathLane, 226);
    respY = 186 + (reduced ? 0 : 54);
  }
  function respawnStep() {
    respT++;
    if (respT >= respawnLen()) {
      phase = 'ride';
      dead = false;
    }
  }
  function step(dt, input?) {
    var up, down, jp, i, ev, p;
    if (!live) return null;
    /* ponytail: one fixed 60 Hz frame; kernel tick slices real time. */
    if (arguments.length < 2) input = keyString();
    if (phase === 'done') return getState();
    if (phase === 'hole') {
      holeN++;
      if (reduced || holeN >= HOLE) finish();
      draw();
      return getState();
    }
    if (phase === 'dying') {
      deathStep();
      draw();
      return getState();
    }
    if (phase === 'respawn') {
      respawnStep();
      draw();
      return getState();
    }
    dead = false;
    frames++;
    up = input.indexOf('up') >= 0;
    down = input.indexOf('down') >= 0;
    jp = input.indexOf('jump') >= 0;
    if (up && !held.up && lane > 0) shift(-1);
    if (down && !held.down && lane < 3) shift(1);
    if (jp && !held.jump && jumpN <= 0) jumpN = AIR;
    held.up = up; held.down = down; held.jump = jp;
    if (jumpN > 0) jumpN--;
    if (leanX) leanX += leanX > 0 ? -1 : 1;
    if (!reduced && jumpN <= 0 && ++rideSparkT >= 5) {
      rideSparkT = 0;
      var sideS = (frames & 1) ? 1 : -1;
      var wX = lx(lane, 226) + sideS * 21;
      spk.push({ x: wX, y: 221, vx: sideS * (0.9 + hs(frames, 1, 88) * 1.4), vy: -1.4 - hs(frames, 2, 88) * 1.2, life: 13 });
    }
    for (i = spk.length - 1; i >= 0; i--) {
      p = spk[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.5;
      if (--p.life <= 0) spk.splice(i, 1);
    }
    if (frames % 8 === 0) {
      if (dust.length > 40) dust.shift();
      dust.push({ x: lx(lane, 226) + 23 + ((frames * 17) % 60) - 30, y: 70 + (frames * 13) % 110, life: 36 });
    }
    for (i = dust.length - 1; i >= 0; i--) {
      p = dust[i];
      p.y += 1; p.x -= 1; p.life--;
      if (p.life <= 0) dust.splice(i, 1);
    }
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (frames < ev.f || frames >= ev.f + HIT) continue;
      if (ev.kind === 'cart' && ev.lane === lane) { die('cart'); break; }
      if (ev.kind === 'gap' && jumpN <= 0) { die('gap'); break; }
    }
    if (!dead && !checkpoint && frames >= MID) {
      checkpoint = true;
      cpLane = lane;
      if (NEU.save) NEU.save.flag('cart_mid', { t: 37.5, lane: lane });
    }
    if (!dead && frames >= RIDE) {
      phase = 'hole';
      holeN = 0;
      if (reduced) finish();
    }
    draw();
    return getState();
  }
  /* P2-4: fixed stepping comes from the kernel accumulator; the frozen
     (hit-stop) gate stays here, redraw without advancing the sim. */
  var stepper = null;
  function fixedStep(dt) {
    if (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) { draw(); return; }
    step(dt);
  }
  function tick(dtMs) {
    if (!live) return;
    if (!stepper) stepper = NEU.kernel && NEU.kernel.createStepper ? NEU.kernel.createStepper() : null;
    if (!stepper) { fixedStep(STEP); return; }
    stepper.advance(dtMs, fixedStep);
  }
  function replay(recording) {
    var old = NEU.kernel ? NEU.kernel.stack.slice() : null;
    var i, j, pair, st, framesN = 0, deaths = 0, was = false, stop = false, cleared;
    open();
    for (i = 0; i < recording.length && !stop; i++) {
      pair = recording[i];
      for (j = 0; j < pair[0] && !stop; j++) {
        st = step(STEP, pair[1]);
        framesN++;
        if (st.dead && !was) deaths++;
        was = st.dead;
        if (st.done) stop = true;
      }
    }
    cleared = !!(st && st.done);
    close();
    if (old && NEU.kernel) {
      NEU.kernel.stack.length = 0;
      for (i = 0; i < old.length; i++) NEU.kernel.stack.push(old[i]);
    }
    return { cleared: cleared, deaths: deaths, frames: framesN };
  }
  var keys = { up: false, down: false, jump: false };
  function onKey(e) {
    var routed, k, kk, down;
    if (!live) return;
    routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (routed.swallow) return;
    k = routed.to;
    kk = k.length === 1 ? k.toLowerCase() : k;
    down = e.type === 'keydown';
    if (kk === 'a' || k === 'ArrowLeft') { keys.up = down; e.preventDefault(); }
    else if (kk === 'd' || k === 'ArrowRight') { keys.down = down; e.preventDefault(); }
    else if (kk === 'z' || kk === 'e' || kk === 'w' || k === ' ' || k === 'Spacebar' || k === 'ArrowUp') { keys.jump = down; e.preventDefault(); }
    else if (down && k === 'Escape') close();
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  NEU.cart = {
    open: open, close: close, step: step, replay: replay,
    get state() { return live ? getState() : null; },
    get running() { return live; },
    events: EV,
    CLEAR: CLEAR
  };
  if (NEU.kernel) {
    if (!stepper && NEU.kernel.createStepper) stepper = NEU.kernel.createStepper();
    NEU.kernel.register('cart', {
    tick: tick, fixed: true, step: fixedStep, stepper: stepper, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'cart' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
    });
  }
})();
