/* finale.js — the figure's beam. Night sky and crescent moon, banded purple
   beam tearing through the sky, then the skeleton by the campfire.
   Reduced motion is a fade onto that still frame. The kernel owns the clock. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  var W = 320, H = 180, BEAM_X = 40;
  var HORIZON_Y = 148;
  var START = 28, REST = 132, FIRE = 150;
  /* Owner decision A2: skin-dissolve burst and particles keep snail-acid green (matches snail.ts). */
  var ACID_LO = '#39FF6A', ACID_HI = '#9AFF8A';
  /* finale ramp (ART-BIBLE §4) + sky/moon/lamp constants (ART-BIBLE §3, §5) */
  var R0 = '#09090E', R1 = '#1B1B2B', R2 = '#2F2A4B', R3 = '#4F3B68', R4 = '#755082', R5 = '#996897';
  var RIDGE_FAR = '#141226'; /* R1 (#1B1B2B) mixed 50% toward #0C0920 (ART-BIBLE §1) */
  var WARM = '#FFE2A0', LILAC = '#B892FF', LILAC_RIM = '#6A6AD4', GLINT = '#F7EBF9';
  var SKY_BANDS: any[] = [[0, '#120D2A'], [0.30, '#0C0920'], [0.55, '#080614'], [0.70, '#06050D'], [0.85, '#05040B']];
  var STAR_COLS = ['#E8E4F4', '#8C86A8', '#B892FF']; /* 50 / 30 / 20 % */
  var GRANTS = ['phaseslayer', 'pulse_rifle', 'exoblade', 'magnomaly'];

  var live = false, age = 0, beam = 0, skin = 1, bodyY = START, fade = 1;
  var still = false, granted = false, shook = false, hitOnce = false, burstOnce = false, fxT = -1;
  var parts = [], shedT = 0, shedN = 0;
  var root = null, wordEl = null, g = null, cv = null, off = null;

  function reduced() {
    return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced());
  }
  function noFlash() {
    return !!(NEU.juice && NEU.juice.noFlash);
  }
  function routeKey(e) {
    var key = e.key || '';
    if (NEU.keys && NEU.keys.route) {
      var r = NEU.keys.route(key, null);
      if (r.swallow) return '';
      key = r.to || key;
    }
    if (key.length === 1) key = key.toLowerCase();
    return key;
  }
  function snapshot() {
    var copy = [], i;
    for (i = 0; i < parts.length; i++) copy.push({ x: parts[i].x, y: parts[i].y });
    return {
      beam: beam, skin: skin, bodyY: bodyY, fireY: FIRE, fade: fade,
      still: still, granted: granted, shook: shook, parts: copy
    };
  }
  function grant() {
    var i;
    if (granted) return;
    granted = true;
    still = true;
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('finale', 'grant ' + GRANTS.join(','));
    if (NEU.save) for (i = 0; i < GRANTS.length; i++) NEU.save.give(GRANTS[i]);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large');
    if (NEU.talk) NEU.talk(['Supreme.', 'the snails are done.'], 'figure');
  }
  function spawnAcid() {
    if (parts.length) return;
    parts.push({ x: 140, y: REST, vx: 48, vy: -24, c: ACID_LO });
    parts.push({ x: 168, y: REST + 8, vx: -36, vy: 18, c: ACID_HI });
    parts.push({ x: 152, y: REST + 16, vx: 22, vy: -12, c: ACID_LO });
    if (!burstOnce && NEU.juice && NEU.juice.burst) {
      burstOnce = true;
      fxT = 0;
      NEU.juice.burst(156, REST, 12, ACID_LO, 90);
    }
  }
  function play(t) {
    var u, i;
    age += t;
    if (!hitOnce && NEU.juice && NEU.juice.hit) { hitOnce = true; NEU.juice.hit('large'); }
    if (age < 1.4) {
      beam = age / 1.4;
      bodyY = START;
      skin = 1;
    } else if (age < 2.2) {
      beam = 1;
      u = (age - 1.4) / 0.8;
      bodyY = START + (REST - START) * u;
      skin = 1;
    } else {
      beam = 1;
      bodyY = REST;
      u = (age - 2.2) / 1.6;
      if (u >= 1) skin = 0;
      else skin = u < 0 ? 1 : 1 - u;
      spawnAcid();
      if (!reduced()) {
        for (i = 0; i < parts.length; i++) {
          parts[i].x += parts[i].vx * t;
          parts[i].y += parts[i].vy * t;
        }
      }
      if (skin === 0) grant();
    }
    if (fxT >= 0) { fxT += t; if (fxT > 0.9) fxT = -1; }
    tickShed(t, beam >= 0.999 ? W - BEAM_X + 16 : Math.round(beam * (W - BEAM_X + 16)));
    fade = 1;
  }
  function calm(t) {
    var i;
    age += t;
    beam = 1;
    bodyY = REST;
    skin = 0;
    fade = age / 0.45;
    if (fade >= 1) { fade = 1; still = true; grant(); }
    if (fxT >= 0) { fxT += t; if (fxT > 0.9) fxT = -1; }
    if (!parts.length) {
      for (i = 0; i < 3; i++) parts.push({ x: 144 + i * 10, y: REST, vx: 0, vy: 0, c: ACID_LO });
    }
  }
  /* ── art: sky, moon, ridges, ground, figure, skeleton baked once ──── */
  var art = null, shed = [], embers = [], fxCv = null, fxCtx = null, fgCv = null, fgCtx = null;
  var HAND_X = 40, HAND_Y = 113, BEAM_TOP = 56;
  var FIRE_X = 202, FIRE_Y = 162;
  var MOON_R = Math.max(4, Math.round(HORIZON_Y * 0.07));
  var MOON_X = Math.round(W * 0.82), MOON_Y = Math.round(HORIZON_Y * 0.20);
  var BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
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
  function F(c, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return;
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  /* Crisp 4-band Bayer-dithered circle or ellipse light pool (ART-BIBLE §2). Zero smooth gradients. */
  function ditherPool(c, cx, cy, rx, ry, col, alphas, maxY?) {
    var x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
    var y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(maxY != null ? maxY : H - 1, Math.ceil(cy + ry));
    var n = alphas.length, x, y, dx, dy, d, s, bi, frac, th;
    var prev = c.globalAlpha;
    c.fillStyle = col;
    for (y = y0; y <= y1; y++) {
      dy = (y - cy) / ry;
      for (x = x0; x <= x1; x++) {
        dx = (x - cx) / rx;
        d = Math.sqrt(dx * dx + dy * dy);
        if (d >= 1) continue;
        s = d * n;
        bi = Math.floor(s);
        if (bi >= n) continue;
        frac = s - bi;
        th = (BAYER[y & 3][x & 3] + 0.5) / 16;
        /* 1px Bayer transition strip right at each band edge */
        if (frac > 0.84) {
          if (th < (frac - 0.84) / 0.16) bi++;
          if (bi >= n) continue;
        }
        c.globalAlpha = alphas[bi];
        c.fillRect(x, y, 1, 1);
      }
    }
    c.globalAlpha = prev;
  }
  function ridgeFarY(x) {
    /* Flanking silhouettes framing the beam & player, dipping cleanly behind the campfire */
    var y = 130;
    if (x < 92) {
      var u = 1 - x / 92;
      y = Math.round(130 - u * u * 22 - Math.sin(x * 0.14) * 3.5 - Math.cos(x * 0.27) * 2);
    } else if (x > 214) {
      var v = (x - 214) / (W - 214);
      y = Math.round(131 - v * v * 20 - Math.sin(x * 0.16 + 1) * 3.5 - Math.cos(x * 0.29) * 2);
    } else {
      /* Gentle distant crags across the central valley so the horizon reads layered, never flat */
      y = Math.round(131 + Math.sin(x * 0.07) * 3 - Math.cos(x * 0.19) * 2);
    }
    /* Stepped ruined monolith spire on the far right beneath the moon */
    if (x >= 286 && x <= 298) {
      if (x >= 290 && x <= 294) return Math.min(y, 106);
      return Math.min(y, 114);
    }
    /* Distant leaning obelisk/arch on the left flank */
    if (x >= 60 && x <= 69) {
      if (x >= 62 && x <= 65) return Math.min(y, 112);
      return Math.min(y, 120);
    }
    /* Small broken ruin pillar near the mid-right distance */
    if (x >= 244 && x <= 250) {
      return Math.min(y, 120);
    }
    return Math.max(106, Math.min(HORIZON_Y - 3, y));
  }
  function ridgeNearY(x) {
    var y = 143 + Math.sin(x * 0.065 + 0.8) * 2.2 + Math.cos(x * 0.19) * 1.2;
    if (x < 52) y -= (52 - x) * 0.14;
    if (x > 268) y -= (x - 268) * 0.12;
    return Math.round(Math.max(135, Math.min(HORIZON_Y - 1, y)));
  }
  function bakeSky() {
    var c = mk(W, H), k = c.getContext('2d'), i, y0, y1, y, x;
    F(k, 0, 0, W, H, SKY_BANDS[SKY_BANDS.length - 1][1]);
    for (i = 0; i < SKY_BANDS.length; i++) {
      y0 = Math.round(SKY_BANDS[i][0] * HORIZON_Y);
      y1 = i + 1 < SKY_BANDS.length ? Math.round(SKY_BANDS[i + 1][0] * HORIZON_Y) : HORIZON_Y;
      F(k, 0, y0, W, y1 - y0, SKY_BANDS[i][1]);
    }
    /* Exact 1px Bayer strip where each sky band meets (ART-BIBLE §3) */
    for (i = 1; i < SKY_BANDS.length; i++) {
      y = Math.round(SKY_BANDS[i][0] * HORIZON_Y);
      for (x = 0; x < W; x++) if (BAYER[y & 3][x & 3] < 8) F(k, x, y, 1, 1, SKY_BANDS[i - 1][1]);
    }
    /* Soft stepped Bayer moonlight aura behind the crescent moon (zero smooth gradients) */
    ditherPool(k, MOON_X + 1, MOON_Y, MOON_R + 10, MOON_R + 10, LILAC, [0.09, 0.04], HORIZON_Y - 1);
    return c;
  }
  function bakeStars() {
    /* ART-BIBLE §3: 2x2 clusters (15% 3x3), 1 per 30x30 px, seeded, #E8E4F4 50%, #8C86A8 30%, #B892FF 20%.
       Strictly above the horizon ridge and clear of the moon disc. Three layers for 1 Hz antiphase twinkle. */
    var out = [mk(W, H), mk(W, H), mk(W, H)];
    var ks = [out[0].getContext('2d'), out[1].getContext('2d'), out[2].getContext('2d')];
    var total = Math.round(W * HORIZON_Y / 900);
    var i, x, y, s, rc, tw, col, grp, tries;
    for (i = 0; i < total; i++) {
      s = hs(i, 1, 11) < 0.15 ? 3 : 2;
      for (tries = 0; tries < 10; tries++) {
        x = Math.floor(hs(i, 2 + tries, 17) * (W - s));
        y = Math.floor(hs(i, 3 + tries, 23) * (HORIZON_Y - s - 4));
        if (y + s >= ridgeFarY(x) - 1 || y + s >= ridgeFarY(x + s - 1) - 1) continue;
        if (Math.hypot(x + s * 0.5 - MOON_X, y + s * 0.5 - MOON_Y) < MOON_R + 5) continue;
        break;
      }
      if (y + s >= ridgeFarY(x) - 1 || y + s >= ridgeFarY(x + s - 1) - 1) continue;
      if (Math.hypot(x + s * 0.5 - MOON_X, y + s * 0.5 - MOON_Y) < MOON_R + 5) continue;
      rc = hs(i, 4, 31);
      col = rc < 0.5 ? STAR_COLS[0] : rc < 0.8 ? STAR_COLS[1] : STAR_COLS[2];
      tw = hs(i, 5, 37);
      grp = tw < 0.7 ? 0 : tw < 0.85 ? 1 : 2;
      F(ks[grp], x, y, s, s, col);
      /* Occasional tiny cross glint on larger steady bright stars (clusters, never stray 1x1 speckle) */
      if (s === 3 && rc < 0.5) {
        F(ks[grp], x + 1, y + 1, 1, 1, '#FFFFFF');
      }
    }
    return out;
  }
  function bakeMoon() {
    var D = MOON_R * 2 + 1, c = mk(D, D), k = c.getContext('2d'), x, y, d, lit;
    for (y = -MOON_R; y <= MOON_R; y++) for (x = -MOON_R; x <= MOON_R; x++) {
      d = Math.hypot(x, y);
      if (d > MOON_R) continue;
      lit = Math.hypot(x + MOON_R * 0.45, y - MOON_R * 0.1) > MOON_R * 0.95;
      F(k, x + MOON_R, y + MOON_R, 1, 1, lit ? (d > MOON_R - 2.2 ? '#8E6BD6' : LILAC) : '#1A1430');
    }
    /* Crisp subtle crater notch on the lit crescent */
    F(k, MOON_R + 5, MOON_R - 2, 2, 2, '#8E6BD6');
    return c;
  }
  function bakeRidge() {
    var c = mk(W, H), k = c.getContext('2d'), x, fy, fyNext, ny, nyNext;
    /* Far silhouette ridge: R1 mixed 50% toward #0C0920 (ART-BIBLE §1) */
    for (x = 0; x < W; x++) {
      fy = ridgeFarY(x);
      F(k, x, fy, 1, HORIZON_Y - fy + 4, RIDGE_FAR);
      /* Whisper of moonlight rim on right-facing slopes facing the crescent moon */
      fyNext = x + 1 < W ? ridgeFarY(x + 1) : fy;
      if (fyNext > fy) F(k, x, fy, 1, 1, R2);
      else if (x >= 286 && x <= 298 && fy <= 121 && (x === 294 || x === 298)) F(k, x, fy, 1, 12, R2);
    }
    /* Near ridge ledge: finale step 1 with step 2 top rim */
    for (x = 0; x < W; x++) {
      ny = ridgeNearY(x);
      F(k, x, ny, 1, HORIZON_Y - ny + 4, R1);
      nyNext = x + 1 < W ? ridgeNearY(x + 1) : ny;
      if (ny < 144 || nyNext > ny) F(k, x, ny, 1, 1, R2);
      /* Subtle cool violet catch from beam glow near the left ridge */
      if (x >= 18 && x <= 112 && (x & 3) !== 0 && ny <= 145) F(k, x, ny, 1, 1, x < 72 ? R3 : R2);
    }
    return c;
  }
  function bakeStone(k, x, y, w, h, rimCol, topCol, bodyCol) {
    /* Stepped rock slab with contact shadow, bevelled top, and directional rim */
    F(k, x + 1, y + h, w, 1, R0);
    F(k, x, y + h - 1, w, 1, R0);
    F(k, x, y, w, h, bodyCol);
    F(k, x + 1, y, w - 2, Math.max(1, h >> 1), topCol);
    F(k, x + 1, y, w - 2, 1, rimCol);
  }
  function bakeGround() {
    var c = mk(W, H), k = c.getContext('2d'), x, y, i, sx, sy, sw, sh, rim, top, distF;
    /* Layered ground strata using the finale ramp: #09090E, #1B1B2B, #2F2A4B, #4F3B68, #755082, #996897 */
    F(k, 0, HORIZON_Y, W, H - HORIZON_Y, R1);
    /* Horizon ledge rim (y = 148..150) */
    F(k, 0, HORIZON_Y, W, 1, R3);
    F(k, 0, HORIZON_Y + 1, W, 1, R2);
    /* Midground stone terrace band with crisp 1px Bayer edge transitions */
    F(k, 0, 152, W, 10, R2);
    for (x = 0; x < W; x++) {
      if (BAYER[152 & 3][x & 3] < 8) F(k, x, 152, 1, 1, R1);
      if (BAYER[162 & 3][x & 3] < 8) F(k, x, 162, 1, 1, R2);
      if (BAYER[171 & 3][x & 3] < 8) F(k, x, 171, 1, 1, R1);
    }
    F(k, 0, 162, W, 9, R1);
    F(k, 0, 171, W, 9, R0);
    /* Subtle purple-rose horizon glint beneath the beam emitter and moon */
    for (x = 10; x < 128; x++) if (hs(x, 1, 5) > 0.25) F(k, x, HORIZON_Y, 1, 1, x < 68 ? R5 : R4);
    for (x = 232; x < 312; x++) if (hs(x, 2, 5) > 0.4) F(k, x, HORIZON_Y, 1, 1, R4);
    /* Perspective flagstone courses (stepped cracks separating broad flat slabs) */
    var rows = [
      { y: 152, h: 5, step: 22, off: 0, fill: R2, rim: R3 },
      { y: 157, h: 6, step: 28, off: 11, fill: R2, rim: R3 },
      { y: 163, h: 7, step: 34, off: 6, fill: R1, rim: R2 },
      { y: 170, h: 10, step: 42, off: 19, fill: R1, rim: R2 }
    ];
    for (var ri = 0; ri < rows.length; ri++) {
      var rw = rows[ri];
      for (x = -rw.off; x < W; x += rw.step) {
        var rx = x + Math.round((hs(x, ri, 41) - 0.5) * 4);
        var rwd = rw.step - 2;
        if (rx + rwd <= 0 || rx >= W) continue;
        var cl = Math.max(0, rx), cr = Math.min(W, rx + rwd);
        F(k, cl, rw.y, cr - cl, rw.h - 1, hs(rx, ri, 43) < 0.35 ? R3 : rw.fill);
        F(k, cl, rw.y, cr - cl, 1, rw.rim);
        /* Vertical mortar crevice */
        if (rx >= 0 && rx < W) F(k, rx, rw.y, 1, rw.h, R0);
        /* Horizontal seam */
        F(k, cl, rw.y + rw.h - 1, cr - cl, 1, R0);
      }
    }
    /* Scattered stepped rubble clusters grounded across the mid & foreground */
    var stones = [
      [14, 162, 14, 5], [32, 169, 10, 4], [58, 155, 8, 3], [74, 166, 12, 4],
      [96, 160, 7, 3], [114, 171, 14, 4], [134, 163, 9, 3], [156, 168, 11, 4],
      [172, 157, 8, 3], [182, 166, 7, 3], [220, 167, 8, 3], [231, 158, 10, 3],
      [246, 164, 13, 4], [268, 170, 16, 5], [292, 160, 18, 5], [304, 171, 14, 5],
      [4, 173, 20, 6], [280, 174, 24, 5], [166, 173, 12, 4], [122, 155, 7, 3],
      [84, 174, 12, 4], [210, 173, 10, 3]
    ];
    for (i = 0; i < stones.length; i++) {
      sx = stones[i][0]; sy = stones[i][1]; sw = stones[i][2]; sh = stones[i][3];
      distF = Math.abs(sx + sw * 0.5 - FIRE_X);
      /* Directionally rim-light stones facing the campfire (#FFE2A0), beam (#755082/#996897), or moon (#4F3B68) */
      if (distF < 46) {
        top = R3; rim = distF < 28 ? WARM : R5;
      } else if (sx < 110) {
        top = R3; rim = sx < 68 ? R5 : R4;
      } else if (sx > 240) {
        top = R2; rim = R4;
      } else {
        top = R2; rim = R3;
      }
      bakeStone(k, sx, sy, sw, sh, rim, top, R1);
      /* Warm fire-facing vertical side highlight on stones flanking the campfire */
      if (distF < 52) {
        var faceCol = distF < 30 ? WARM : R5;
        if (sx + sw * 0.5 < FIRE_X) F(k, sx + sw - 1, sy, 1, Math.max(1, sh - 1), faceCol);
        else F(k, sx, sy, 1, Math.max(1, sh - 1), faceCol);
      }
    }
    /* Static raised stone dais directly under the cloaked figure */
    bakeStone(k, 0, 149, 44, 6, R4, R3, R1);
    bakeStone(k, 4, 154, 48, 5, R3, R2, R1);
    /* Irregular rubble tufts breaking up the ruler-straight horizon seam */
    var seams = [[54, 147, 7, 2], [90, 147, 10, 2], [138, 147, 6, 2], [168, 147, 8, 2], [238, 147, 9, 2], [274, 147, 11, 2], [306, 147, 8, 2]];
    for (i = 0; i < seams.length; i++) {
      F(k, seams[i][0], seams[i][1], seams[i][2], seams[i][3], R1);
      F(k, seams[i][0] + 1, seams[i][1], seams[i][2] - 2, 1, Math.abs(seams[i][0] - FIRE_X) < 42 ? R4 : R3);
    }
    /* Crisp single 4-band Bayer warm ground pool over the stone slabs around the campfire (ART-BIBLE §2, §5; keeps palette <= 256) */
    ditherPool(k, FIRE_X, FIRE_Y + 3, 56, 17, WARM, [0.38, 0.24, 0.13, 0.06]);
    /* Subtle lilac-violet cast light pool beneath the figure's beam emitter */
    ditherPool(k, 42, 152, 26, 7, LILAC, [0.22, 0.12, 0.05]);
    /* Crisp contact shadows right beneath the figure & firepit */
    F(k, 5, 150, 29, 2, R0);
    F(k, 189, 166, 26, 3, R0);
    return c;
  }
  function bakeFirePit() {
    var c = mk(W, H), k = c.getContext('2d');
    /* Six ring stones with warm fire-facing inner bevels */
    var ring = [
      [187, 163, 6, 4], [193, 166, 6, 3], [205, 166, 6, 3],
      [211, 163, 6, 4], [190, 160, 5, 3], [209, 160, 5, 3]
    ];
    for (var i = 0; i < ring.length; i++) {
      var st = ring[i];
      F(k, st[0], st[1] + st[3], st[2], 1, R0);
      F(k, st[0], st[1], st[2], st[3], R1);
      F(k, st[0] + 1, st[1], st[2] - 2, 1, R3);
      /* Inner face catching the firelight */
      if (st[0] < FIRE_X) {
        F(k, st[0] + st[2] - 1, st[1], 1, Math.max(1, st[3] - 1), WARM);
        F(k, st[0] + st[2] - 2, st[1], 1, 1, '#F0B866');
      } else {
        F(k, st[0], st[1], 1, Math.max(1, st[3] - 1), WARM);
        F(k, st[0] + 1, st[1], 1, 1, '#F0B866');
      }
    }
    /* Crossed timber logs & ember bed */
    F(k, 193, 162, 18, 5, '#22140A');
    F(k, 194, 162, 16, 4, '#3A2414');
    F(k, 194, 162, 16, 1, '#6E3E1C');
    F(k, 196, 160, 12, 3, '#3A2414');
    F(k, 197, 160, 10, 1, WARM);
    /* Glowing hot coal bed */
    F(k, 198, 161, 8, 2, '#FF7A2E');
    F(k, 200, 161, 4, 1, WARM);
    return c;
  }
  function bakeFigure() {
    var c = mk(42, 56), k = c.getContext('2d'), cx = 16, r, hw, l, wd, i, ox;
    var T = ['#0A080E', '#100E16', '#1E1828', '#2A2236'];
    function row(y, a, wdt, rim) {
      F(k, a, y, wdt, 1, T[1]);
      F(k, a, y, Math.max(1, Math.round(wdt * 0.28)), 1, T[0]);
      F(k, a + Math.round(wdt * 0.56), y, Math.max(1, Math.round(wdt * 0.24)), 1, T[2]);
      F(k, a + Math.round(wdt * 0.80), y, Math.max(1, Math.round(wdt * 0.14)), 1, T[3]);
      if (rim) {
        F(k, a + wdt - 2, y, 1, 1, R4);
        F(k, a + wdt - 1, y, 1, 1, y < 30 ? LILAC : R5);
      }
    }
    for (r = 14; r < 56; r++) {
      hw = Math.round(6 + (r - 14) * 0.22); l = cx - hw; wd = hw * 2 + 1;
      row(r, l, wd, true);
      if (r > 52) F(k, l, r, wd - 1, 1, T[0]);
    }
    /* Deep vertical cloak folds catching beam rim light */
    for (i = 0; i < 4; i++) {
      r = 22 + ((hs(i, 7, 3) * 14) | 0);
      F(k, cx - 6 + i * 4, r, 1, 12 + i * 2, T[0]);
      F(k, cx - 5 + i * 4, r + 2, 1, 8, i >= 2 ? R3 : T[2]);
    }
    for (r = 0; r < 16; r++) {
      ox = Math.round(4 * (1 - r / 15)); hw = r < 2 ? 1 : Math.min(9, Math.round(3 + r * 0.45));
      row(r, cx + ox - hw, hw * 2 + 1, true);
    }
    /* Hood cavity + pale eyes */
    F(k, cx + 1, 5, 7, 8, '#05040B');
    F(k, cx + 2, 7, 2, 2, '#E4E0D4'); F(k, cx + 5, 7, 2, 2, '#E4E0D4');
    /* Raised arm pointing into the beam with crisp lilac backlight */
    F(k, cx + 3, 15, 22, 5, T[1]);
    F(k, cx + 3, 16, 22, 3, T[2]);
    F(k, cx + 3, 15, 22, 1, LILAC);
    F(k, cx + 3, 16, 22, 1, R4);
    F(k, cx + 3, 19, 22, 1, T[0]);
    F(k, 36, 16, 3, 3, '#E4E0D4');
    return c;
  }
  /* the skeleton is a few dozen rects: drawn live at rest, baked only for the dither mix */
  function boneAt(k, ox, oy) {
    var i, f = function (x, y, w, h, c) { F(k, ox + x, oy + y, w, h, c); };
    f(5, 0, 10, 10, '#C9B9A2'); f(5, 0, 9, 9, '#E8DCC8'); f(5, 0, 4, 1, '#F4F0E6'); f(5, 0, 1, 4, '#F4F0E6');
    f(6, 3, 3, 3, '#1A120C'); f(11, 3, 3, 3, '#1A120C'); f(9, 7, 2, 2, '#1A120C');
    f(6, 9, 8, 2, '#E8DCC8');
    f(9, 11, 2, 12, '#E8DCC8'); f(9, 11, 1, 12, '#F4F0E6');
    for (i = 0; i < 4; i++) { f(4, 13 + i * 3, 12, 1, '#E8DCC8'); f(4, 13 + i * 3, 3, 1, '#F4F0E6'); }
    f(5, 22, 10, 3, '#C9B9A2'); f(5, 22, 10, 1, '#E8DCC8');
    f(5, 25, 2, 15, '#E8DCC8'); f(13, 25, 2, 15, '#E8DCC8'); f(5, 25, 1, 15, '#F4F0E6'); f(4, 38, 4, 2, '#C9B9A2'); f(12, 38, 4, 2, '#C9B9A2');
    f(1, 13, 2, 12, '#E8DCC8'); f(17, 13, 2, 12, '#E8DCC8'); f(1, 13, 1, 12, '#F4F0E6');
  }
  function bakeBone() {
    var c = mk(20, 40);
    boneAt(c.getContext('2d'), 0, 0);
    return c;
  }
  function bakeSkin() {
    var c = mk(20, 40), k = c.getContext('2d'), L = NEU.engineLook;
    if (L && L.drawPlayer) L.drawPlayer(k, 10, 40, 'down', 0, false, 2, 0);
    else { F(k, 4, 14, 12, 10, '#C4A882'); F(k, 3, 24, 14, 12, '#6A5A8A'); F(k, 4, 36, 4, 4, '#3A2414'); F(k, 12, 36, 4, 4, '#3A2414'); }
    return c;
  }
  function ensureArt() {
    if (art) return;
    fxCv = mk(W, H); fxCtx = fxCv.getContext('2d');
    fgCv = mk(W, H); fgCtx = fgCv.getContext('2d');
    art = {
      sky: bakeSky(), stars: bakeStars(), moon: bakeMoon(),
      ridge: bakeRidge(), ground: bakeGround(), firePit: bakeFirePit(),
      fig: bakeFigure(), bone: bakeBone(), skin: bakeSkin(), mix: {}
    };
  }
  /* skin -> bones through a 2px ordered dither, cached per level (no alpha) */
  function mixFor(level) {
    var c = art.mix[level], k, bx, by;
    if (c) return c;
    c = mk(20, 40); k = c.getContext('2d');
    for (by = 0; by < 20; by++) for (bx = 0; bx < 10; bx++) {
      k.drawImage(BAYER[by & 3][bx & 3] < level * 2 ? art.skin : art.bone, bx * 2, by * 2, 2, 2, bx * 2, by * 2, 2, 2);
    }
    art.mix[level] = c;
    return c;
  }
  /* Smooth cubic arc from the figure's raised hand up to the player's torso, then gliding slightly down clear of the moon */
  function beamCY(x) {
    if (x <= 142) {
      var u = (x - HAND_X) / 102;
      if (u < 0) u = 0; if (u > 1) u = 1;
      u = u * u * (3 - 2 * u);
      return Math.round(HAND_Y + (BEAM_TOP - HAND_Y) * u);
    }
    var v = (x - 142) / (W - 142);
    if (v > 1) v = 1;
    v = v * v * (3 - 2 * v);
    return Math.round(BEAM_TOP + 22 * v);
  }
  /* Organic cosmic nebula rift wrapping the beam curve — NO rectangular box cutoff ever. */
  function drawWash(c, bw, rm) {
    var full = beam >= 0.999;
    var x1 = full ? W : Math.min(W, HAND_X + bw);
    var x, cy, u, tipTaper, origTaper, hh, yTop, yBot, y, dy, th, col, a;
    var prev = c.globalAlpha;
    for (x = HAND_X - 4; x < x1; x++) {
      if (x < 0) continue;
      cy = beamCY(x);
      u = Math.max(0, Math.min(1, (x - HAND_X) / 102));
      origTaper = Math.min(1, Math.max(0.25, (x - (HAND_X - 4)) / 18));
      tipTaper = full ? 1 : Math.min(1, Math.max(0, (x1 - x) / 36));
      /* Swells around the floating figure, glides thinner past x=142 so the moon floats cleanly above */
      hh = Math.round((11 + Math.sin(u * Math.PI) * 16 + (x > 142 ? Math.max(0, 5 - (x - 142) * 0.04) : 0)) * origTaper * tipTaper);
      if (!rm && tipTaper > 0.3) hh += Math.round(Math.sin(age * 4 + x * 0.09) * 1.4);
      if (hh < 2) continue;
      yTop = Math.max(0, cy - hh);
      yBot = Math.min(HORIZON_Y - 1, cy + hh);
      for (y = yTop; y <= yBot; y++) {
        dy = Math.abs(y - cy) / hh;
        th = (BAYER[y & 3][x & 3] + 0.5) / 16;
        /* Bayer-dithered soft outer dissolve on top, bottom, origin, and leading edge */
        if (dy > 0.72 && th < (dy - 0.72) / 0.28) continue;
        if (!full && tipTaper < 0.85 && th > tipTaper / 0.85) continue;
        if (origTaper < 0.85 && th > origTaper / 0.85) continue;
        if (dy < 0.48) { col = R4; a = 0.24; }
        else { col = R3; a = 0.16; }
        c.globalAlpha = a;
        F(c, x, y, 1, 1, col);
      }
    }
    /* Crisp 2x2 cosmic flecks drifting within the rift envelope (never lone 1x1 noise) */
    for (var i = 0; i < 14; i++) {
      var frac = ((hs(i, 1, 51) + (rm ? 0 : age * (0.04 + hs(i, 2, 53) * 0.04))) % 1);
      var sx = Math.round(HAND_X + 10 + frac * Math.max(1, x1 - HAND_X - 24));
      if (sx < HAND_X + 6 || sx >= x1 - 6 || sx >= W - 2) continue;
      var scy = beamCY(sx) + Math.round((hs(i, 3, 59) - 0.5) * 28);
      if (scy < 4 || scy >= HORIZON_Y - 4) continue;
      c.globalAlpha = i % 3 === 0 ? 0.55 : 0.32;
      F(c, sx, scy, 2, 2, i % 4 === 0 ? GLINT : LILAC);
    }
    c.globalAlpha = prev;
  }
  /* Stepped 5-band purple beam with smooth arc, Bayer-dithered outer edge, and blazing tapered spearhead tip */
  function drawBeam(c, bw, rm) {
    var LAY: any = [['#3A1066', 24], ['#6A2ACC', 18], ['#8E6BD6', 12], [LILAC, 6], ['#F4ECFF', 2]];
    var full = beam >= 0.999;
    var x1 = full ? W : Math.min(W, HAND_X + bw);
    var x, i, cy, hh, wob, origTap, tipTap, rightSlim, y, y0, y1, pulse;
    for (x = HAND_X; x < x1; x += 2) {
      cy = beamCY(x);
      origTap = Math.min(1, 0.42 + (x - HAND_X) / 42);
      tipTap = full ? 1 : Math.min(1, Math.max(0.08, (x1 - x) / 30));
      /* Slightly tighten horizontally past the player for a sleeker cosmic ray */
      rightSlim = x > 152 ? Math.max(0.72, 1 - (x - 152) * 0.003) : 1;
      pulse = rm ? 0 : Math.sin(age * 16 - x * 0.22);
      for (i = 0; i < 5; i++) {
        hh = Math.max(i === 4 ? 1 : 2, Math.round(LAY[i][1] * origTap * tipTap * rightSlim));
        if (i === 0 && !rm) hh += Math.round(pulse * 1.2);
        wob = rm || i >= 3 ? 0 : Math.round(Math.sin(age * 14 + x * 0.28 + i) * 0.7);
        y0 = cy - (hh >> 1) + wob;
        y1 = y0 + hh - 1;
        F(c, x, y0, Math.min(2, x1 - x), hh, LAY[i][0]);
        /* 1px Bayer stipple on the outermost edge so the mantle dissolves into the rift without harsh bricks */
        if (i === 0) {
          y = y0 - 1;
          if (y >= 0 && BAYER[y & 3][x & 3] < 8) F(c, x, y, Math.min(2, x1 - x), 1, R2);
          if (y1 + 1 < HORIZON_Y && BAYER[(y1 + 1) & 3][x & 3] < 8) F(c, x, y1 + 1, Math.min(2, x1 - x), 1, R2);
        }
      }
      /* Crisp cosmic energy streaks racing horizontally inside the outer mantle */
      if (!rm && ((x + Math.floor(age * 96)) % 28) < 4 && x1 - x >= 4) {
        F(c, x, cy + (x % 8 === 0 ? -7 : 6), 4, 1, GLINT);
      }
    }
    /* Leading star-flare spearhead while the beam is actively streaking across the sky (no blunt cutoff!) */
    if (!full && x1 > HAND_X + 6 && x1 < W) {
      var ty = beamCY(x1);
      ditherPool(c, x1 - 2, ty, 13, 13, LILAC, [0.42, 0.18], HORIZON_Y - 1);
      F(c, x1 - 6, ty - 1, 14, 3, LILAC);
      F(c, x1 - 3, ty - 6, 4, 13, LILAC);
      F(c, x1 - 2, ty - 1, 8, 3, GLINT);
      F(c, x1 - 1, ty - 4, 2, 9, GLINT);
    }
  }
  /* Crisp energy sigil & diamond flare at the cloaked figure's raised hand (replaces plain hollow squares) */
  function drawEmitter(c, rm) {
    var pulse = rm ? 0 : (Math.floor(age * 4) & 1);
    var r = 18 + pulse * 2;
    ditherPool(c, HAND_X, HAND_Y, r, r, LILAC, [0.42, 0.18], HORIZON_Y - 1);
    /* Crisp angled diamond rune ring */
    for (var i = -10; i <= 10; i++) {
      var span = 10 - Math.abs(i);
      F(c, HAND_X + i, HAND_Y - span, 1, 1, i % 2 === 0 ? GLINT : LILAC);
      F(c, HAND_X + i, HAND_Y + span, 1, 1, i % 2 === 0 ? GLINT : LILAC);
    }
    /* 4-point star flare */
    F(c, HAND_X - 8, HAND_Y, 17, 1, LILAC);
    F(c, HAND_X, HAND_Y - 8, 1, 17, LILAC);
    F(c, HAND_X - 5, HAND_Y - 1, 11, 3, LILAC_RIM);
    F(c, HAND_X - 1, HAND_Y - 5, 3, 11, LILAC_RIM);
    F(c, HAND_X - 3, HAND_Y - 1, 7, 3, GLINT);
    F(c, HAND_X - 1, HAND_Y - 3, 3, 7, GLINT);
    /* Gauntlet cap */
    F(c, HAND_X - 6, HAND_Y - 2, 6, 4, R0);
    F(c, HAND_X - 6, HAND_Y - 2, 6, 1, R4);
  }
  function drawShed(c, rm) {
    var i, p;
    if (rm) return;
    for (i = 0; i < shed.length; i++) {
      p = shed[i];
      F(c, Math.round(p.x), Math.round(p.y), 2, 2, i & 1 ? LILAC : GLINT);
    }
  }
  function drawEmbers(c, rm) {
    var i, e, ex, ey;
    for (i = 0; i < embers.length; i++) {
      e = embers[i];
      ex = Math.round(e.x + (rm ? 0 : Math.sin(age * 3 + i * 2) * 1.5));
      ey = Math.round(e.y);
      if (ey < 110 || ey > FIRE_Y) continue;
      F(c, ex, ey, 2, 1, e.c);
    }
  }
  function tickShed(t, bw) {
    var i, p, x;
    for (i = shed.length - 1; i >= 0; i--) {
      p = shed[i]; p.y -= 20 * t; p.life -= t;
      if (p.life <= 0) shed.splice(i, 1);
    }
    shedT += t;
    if (shedT >= 0.08 && bw > 24 && shed.length < 16) {
      shedT = 0; shedN++;
      x = HAND_X + 10 + ((hs(shedN, 1, 2) * Math.min(W - HAND_X - 16, bw - 12)) | 0);
      shed.push({ x: x, y: beamCY(x) + (shedN & 1 ? 12 : -14), life: 0.55 });
    }
    if (!embers.length) {
      for (i = 0; i < 6; i++) {
        embers.push({
          x: FIRE_X - 6 + hs(i, 1, 71) * 12,
          y: FIRE_Y - 6 - hs(i, 2, 73) * 28,
          vy: 10 + hs(i, 3, 79) * 14,
          c: i % 2 === 0 ? WARM : '#FF9E4A'
        });
      }
    }
    if (!reduced()) {
      for (i = 0; i < embers.length; i++) {
        embers[i].y -= embers[i].vy * t;
        if (embers[i].y < 122) {
          embers[i].y = FIRE_Y - 6;
          embers[i].x = FIRE_X - 5 + hs(i, Math.floor(age * 10), 83) * 10;
        }
      }
    }
  }
  function draw() {
    var bw, i, rm = reduced(), shookNow, by, lv, phase, tw1, tw2;
    if (!g) return;
    ensureArt();
    g.imageSmoothingEnabled = false;
    if (root) {
      root.style.opacity = fade >= 1 ? '1' : String(Math.round(fade * 100) / 100);
      if (still) root.classList.add('is-still');
    }
    if (wordEl) wordEl.hidden = beam < 0.85;
    shookNow = NEU.juice && NEU.juice.begin && NEU.juice.begin(g, W, H);
    if (shookNow) shook = true;

    /* 1. Night sky (rigid, ungraded, ART-BIBLE §3) with <=1 Hz hard-step star twinkle */
    phase = rm ? 0 : (Math.floor(age * 2) & 1);
    tw1 = rm ? 1 : (phase === 0 ? 1 : 0.4);
    tw2 = rm ? 1 : (phase === 1 ? 1 : 0.4);
    g.drawImage(art.sky, 0, 0);
    g.drawImage(art.stars[0], 0, 0);
    g.globalAlpha = tw1; g.drawImage(art.stars[1], 0, 0);
    g.globalAlpha = tw2; g.drawImage(art.stars[2], 0, 0);
    g.globalAlpha = 1;
    g.drawImage(art.moon, MOON_X - MOON_R, MOON_Y - MOON_R);

    /* 2. Far & near horizon ridges (stars never appear below the ridge or ground!) */
    g.drawImage(art.ridge, 0, 0);
    /* 3. Layered ground plane + stone slabs + warm campfire ground pool + contact shadows */
    g.drawImage(art.ground, 0, 0);
    g.drawImage(art.firePit, 0, 0);
    g.drawImage(art.fig, 3, 96);

    /* 4. Per-frame FX buffer (beam, nebula rift, 4-band fire air glow, flame, embers, emitter sigil) */
    if (fxCtx.clearRect) fxCtx.clearRect(0, 0, W, H);
    fxCtx.imageSmoothingEnabled = false;
    /* Crisp 4-band Bayer warm air glow around campfire flame (replaces smooth radial halo) */
    ditherPool(fxCtx, FIRE_X, FIRE_Y - 5, 22, 20, WARM, [0.30, 0.18, 0.09, 0.04]);
    if (NEU.roomArt && NEU.roomArt.flame) NEU.roomArt.flame(fxCtx, FIRE_X, FIRE_Y + 1, 1, 2, rm ? 0 : age * 1000, 0);
    else { F(fxCtx, FIRE_X - 5, FIRE_Y - 8, 10, 9, '#E25822'); F(fxCtx, FIRE_X - 3, FIRE_Y - 12, 6, 8, '#FF9E4A'); F(fxCtx, FIRE_X - 2, FIRE_Y - 8, 4, 5, WARM); }
    drawEmbers(fxCtx, rm);

    bw = beam >= 0.999 ? (W - BEAM_X + 16) : Math.round(beam * (W - BEAM_X + 16));
    if (bw > 0) {
      drawWash(fxCtx, bw, rm);
      drawBeam(fxCtx, bw, rm);
      drawEmitter(fxCtx, rm);
      drawShed(fxCtx, rm);
    }
    by = Math.round(bodyY);
    /* Falling speed-line wake & lilac motes beside the player while dropping from the beam */
    if (bw > 0 && by > START + 2 && skin >= 1) {
      var wakeTop = Math.max(beamCY(142) + 8, by - 18);
      fxCtx.globalAlpha = 0.50;
      F(fxCtx, 134, wakeTop, 1, Math.max(4, by - wakeTop + 8), LILAC);
      F(fxCtx, 149, wakeTop + 3, 1, Math.max(4, by - wakeTop + 5), LILAC);
      fxCtx.globalAlpha = 0.72;
      F(fxCtx, 133, by - 6, 2, 2, GLINT);
      F(fxCtx, 148, by - 10, 2, 2, LILAC);
      fxCtx.globalAlpha = 1;
      ditherPool(fxCtx, 142, by + 20, 16, 20, LILAC, [0.22, 0.11], HORIZON_Y - 1);
    }
    if (skin < 1 && bw > 0) {
      ditherPool(fxCtx, 142, by + 20, 18, 22, LILAC, [0.30, 0.16, 0.07], HORIZON_Y - 1);
    }
    g.drawImage(fxCv, 0, 0);

    /* 5. Floating player -> ordered-dither dissolve -> skeleton */
    if (skin <= 0) boneAt(g, 132, by);
    else if (skin >= 1) g.drawImage(art.skin, 132, by);
    else { lv = Math.max(1, Math.min(7, Math.round(skin * 8))); g.drawImage(mixFor(lv), 132, by); }

    /* 6. Foreground FX (snail-acid green particles & dissolve burst per owner decision A2) */
    if (fgCtx.clearRect) fgCtx.clearRect(0, 0, W, H);
    fgCtx.imageSmoothingEnabled = false;
    if (skin > 0 && skin < 1 && bw > 0) {
      ditherPool(fgCtx, 142, by + 18, 15, 19, ACID_LO, [0.22, 0.10], HORIZON_Y - 1);
    }
    for (i = 0; i < parts.length; i++) {
      F(fgCtx, Math.round(parts[i].x), Math.round(parts[i].y), 2, 2, parts[i].c);
    }
    g.drawImage(fgCv, 0, 0);
    if (fxT >= 0 && fxT <= 0.9 && NEU.fxBurst && !noFlash()) NEU.fxBurst(g, 'fxGigBoomV', 156, REST, fxT / 0.9, 2.4);

    if (shookNow && NEU.juice.end) NEU.juice.end(g, shookNow);
    if (NEU.juice && NEU.juice.overlay) NEU.juice.overlay(g, W, H);
  }
  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('finale');
    var old = stage.removeChildren(), parent = stage, stack = [], saved = g;
    var ids = drawPixiIds, next = drawPixiNext;
    old.forEach(function (child) { child.destroy({ children: true, context: true }); });
    var ctx: any = {
      globalAlpha: 1, fillStyle: '#000', globalCompositeOperation: 'source-over', imageSmoothingEnabled: false,
      save: function () {
        stack.push({ parent: parent, alpha: ctx.globalAlpha, fill: ctx.fillStyle, blend: ctx.globalCompositeOperation });
        var child = new pixi.Container(); parent.addChild(child); parent = child;
      },
      restore: function () {
        var state = stack.pop(); if (!state) return;
        parent = state.parent; ctx.globalAlpha = state.alpha; ctx.fillStyle = state.fill; ctx.globalCompositeOperation = state.blend;
      },
      translate: function (x, y) { var child = new pixi.Container(); child.position.set(x, y); parent.addChild(child); parent = child; },
      rotate: function (angle) { var child = new pixi.Container(); child.rotation = angle; parent.addChild(child); parent = child; },
      fillRect: function (x, y, w, h) {
        var shape = new pixi.Graphics();
        shape.rect(x, y, w, h).fill({ color: ctx.fillStyle, alpha: ctx.globalAlpha });
        if (ctx.globalCompositeOperation === 'lighter') shape.blendMode = 'add';
        parent.addChild(shape);
      },
      drawImage: function (source) {
        var args = Array.prototype.slice.call(arguments, 1), sx = 0, sy = 0, sw = source.width, sh = source.height, x, y, w, h;
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        var isFx = source === fxCv, isFg = source === fgCv;
        var key;
        if (isFx) key = 'finale/fx';
        else if (isFg) key = 'finale/fg';
        else {
          var id = ids.get(source);
          if (!id) { id = ++next; ids.set(source, id); drawPixiNext = next; }
          key = 'finale/' + id + '/' + [sx, sy, sw, sh].join('/');
        }
        var texture = gfx.texture(key, function () {
          if (isFx) return fxCv;
          if (isFg) return fgCv;
          var canvas = mk(sw, sh); canvas.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh); return canvas;
        });
        if ((isFx || isFg) && texture.source) texture.source.update();
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture); sprite.position.set(x, y); sprite.width = w; sprite.height = h; sprite.alpha = ctx.globalAlpha;
        if (ctx.globalCompositeOperation === 'lighter') sprite.blendMode = 'add';
        parent.addChild(sprite);
      }
    };
    g = ctx;
    try { draw(); } finally { g = saved; }
    gfx.present('finale', cv);
  }
  var drawPixiIds = new WeakMap(), drawPixiNext = 0;
  function paint() {
    if (!NEU.gfx) return;
    drawPixi();
  }
  function step(dtMs) {
    var t;
    if (!live) return null;
    t = Math.min(0.05, Math.max(0, dtMs) / 1000);
    if (reduced()) calm(t);
    else play(t);
    paint();
    return snapshot();
  }
  function close() {
    if (live) grant();
    live = false;
    if (NEU.activeMinigame === 'finale') NEU.activeMinigame = null;
    if (off) off();
    off = null;
    NEU.gfx && NEU.gfx.release('finale');
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    wordEl = null;
    g = null;
    cv = null;
    if (NEU.kernel && NEU.kernel.current() === 'finale') NEU.kernel.pop();
  }
  function onKey(e) {
    var k;
    if (!live || e.type !== 'keydown') return;
    if (NEU.kernel && NEU.kernel.current() !== 'finale') return;
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    k = routeKey(e);
    if (k === 'x' || k === 'Escape' || ((k === 'z' || k === 'Enter' || k === ' ') && granted)) close();
  }
  function open() {
    if (live) return;
    live = true;
    age = 0;
    granted = false;
    shook = false;
    hitOnce = false;
    burstOnce = false;
    fxT = -1;
    shed = [];
    embers = [];
    still = false;
    if (reduced()) {
      beam = 1; skin = 0; bodyY = REST; fade = 0;
      parts = [{ x: 148, y: REST, vx: 0, vy: 0, c: ACID_LO }];
    } else {
      beam = 0; skin = 1; bodyY = START; fade = 1;
      parts = [];
    }
    NEU.activeMinigame = 'finale';
    root = document.createElement('div');
    root.id = 'finale';
    root.className = 'finale';
    root.setAttribute('role', 'dialog');
    root.style.opacity = fade >= 1 ? '1' : '0';
    cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    wordEl = document.createElement('p');
    wordEl.className = 'finale__word';
    wordEl.textContent = 'Supreme.';
    wordEl.hidden = true;
    root.appendChild(cv);
    root.appendChild(wordEl);
    document.body.appendChild(root);
    g = cv.getContext('2d');
    off = function () { removeEventListener('keydown', onKey); };
    addEventListener('keydown', onKey);
    if (NEU.kernel && NEU.kernel.current() !== 'finale') NEU.kernel.push('finale');
    paint();
  }

  NEU.finale = {
    open: open, close: close, step: step,
    get state() { return live ? snapshot() : null; }
  };
  if (NEU.kernel) NEU.kernel.register('finale', {
    tick: step, open: open, close: close,
    running: function () { return live; },
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'finale' ? NEU.gfx.snapshot() : cv; }
  });
})();
