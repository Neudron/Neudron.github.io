/* rhythm-attacks.ts — WO-E Merchant attack planning + arena geometry, split from rhythm.ts (P2-10).
   Pure planning only: no DOM, no song/soul state. rhythm.ts keeps the stateful steppers
   (boxAtk/stepThrows/stepSeq/simAttacks) and aliases everything exported here, so callers
   and behaviour are unchanged. tierIndex/WIND_UP mirror rhythm.ts's own reads. */
(function () {
  'use strict';
  var g: any = typeof window !== 'undefined' ? window : globalThis;
  var NEU = g.NEU = g.NEU || {};
  function tierIndex() { return NEU.diff && NEU.diff.fi ? NEU.diff.fi() : 2; }
  var WIND_UP = 0.3;
  var ARENA_SIZE = 320;
  var ARENA_BOX = { AX: 0, AY: 0, AW: ARENA_SIZE, AH: ARENA_SIZE };
  var WALL_SLOTS = 12;
  var WALL_GAPS = [0.2, 0.42, 0.7, 0.95, 0.7, 0.45, 0.2, 0.0, 0.24, 0.5, 0.28, 0.05];
  var BOTTLE_FLOOR = 292;
  var HAZARD_RADIUS = { coin: 12, axe: 12, bottle: 10, wisp: 9 };
  function hitRadius(h) { return HAZARD_RADIUS[h.kind]; }
  function wallSlots(_g?) { return WALL_SLOTS; }
  var RIM = 16, TIP_T = 0.30, TIP_R = 10, HOOK_T = 1.5, HOOK_BOTTLE = 0.65, RETRACT_T = 0.25;
  var DASH_APPROACH = 0.35, DASH_T = 0.48, DASH_REC = 0.55, DASH_R = 16, LURE_R = 42, ROPE_SLACK = 72;
  var TELL: any = { coin: [0.45, 0.35], bottle: [0.5, 0.35], ring: [0.5, 0.35], wall: [0.65, 0.35], hook: [0.7, 0.55], dash: [0.75, 0.6] };
  var PATOF: any = { coin: 0, bottle: 1, ring: 2, wall: 3 };
  var BEATS: any = { coin: [2, 6, 10, 13], bottle: [2, 6, 10, 13], ring: [2, 6, 10, 13], wall: [2, 8],
                     hook: [2, 6, 10], corner: [2, 9], 'corner-alt': [2, 8] };
  /* The objective: a box stays open (the song loops 8 beats back) until the soul has done what the recipe asks.
     need is per tier [bot, easy, medium, hard, vhard, ultrakill, finalbreath]; Bot counts every resolved attack. */
  var OBJ: any = {
    coin:   { label: 'DODGE VOLLEYS', need: [2, 3, 4, 5, 6, 7, 8] },
    bottle: { label: 'DODGE VOLLEYS', need: [2, 3, 4, 5, 6, 7, 8] },
    ring:   { label: 'DODGE VOLLEYS', need: [2, 3, 4, 5, 6, 7, 8] },
    wall:   { label: 'SLIP WALLS', need: [1, 2, 2, 3, 3, 4, 4] },
    hook:   { label: 'DODGE HOOKS', need: [3, 4, 5, 5, 6, 7, 8] },
    corner: { label: 'LURE HIM INTO THE CORNER', need: [1, 1, 1, 2, 2, 2, 3] }
  };
  OBJ['corner-alt'] = OBJ.corner;
  var MAX_LOOPS = 6, LOOP_BEATS = 8, LOOP_AT = 14;
  /* once the authored beats run out the recipe repeats on a grid: (first beat, period) and the least gap after the last */
  var GRID: any = { coin: [2, 4], bottle: [2, 4], ring: [2, 4], wall: [2, 8], hook: [2, 4], dash: [2, 8] };
  var MING: any = { coin: 2, bottle: 2, ring: 2, wall: 4, hook: 3, dash: 6 };
  var FORCED_LINE = "fine. i'll let that one go. don't get used to it.";
  var HAND_Y = [70, 250, 130, 200];
  /* tell = authored base scaled by the tier's 'tele' factor, never under the kind's floor */
  function tellOf(kind) { var t = TELL[kind]; return Math.max(t[1], t[0] * (NEU.boss ? NEU.boss.mul('tele') : 1)); }
  function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  /* x of a lobbed bottle thrown from x0 so that it is at row y with x equal tx (descending root) */
  function lobVx(x0, y0, vy, sy, tx) {
    var D = vy * vy - 560 * (y0 - sy), t = D > 0 ? (-vy + Math.sqrt(D)) / 280 : -vy / 280;
    return Math.max(-280, Math.min(280, (tx - x0) / Math.max(0.3, t)));
  }
  /* planWave: the committed objects of one throw. o = { tell, hand:{x,y}, id, gap } */
  function planWave(pat, n, so, tb, o?) {
    var side = n & 1, out = [], tele = [], k, a, T = (o && o.tell) || WIND_UP;
    var sx = Math.max(24, Math.min(ARENA_SIZE - 24, so ? so.x : ARENA_SIZE / 2));
    var sy = Math.max(24, Math.min(ARENA_SIZE - 24, so ? so.y : ARENA_SIZE / 2));
    if (pat === 0) {
      var hd = (o && o.hand) || { x: side ? ARENA_SIZE + RIM : -RIM, y: HAND_Y[n & 3] };
      for (k = 0; k < (tierIndex() >= 3 ? 2 : 1); k++) {
        var cx = sx + (k ? (sx < 160 ? 70 : -70) : 0), cy = sy + (k ? (sy < 160 ? 70 : -70) : 0);
        a = Math.atan2(cy - hd.y, cx - hd.x);
        out.push({ kind: 'coin', x: hd.x, y: hd.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, grav: false, broke: false });
        tele.push({ kind: 'aim', x0: hd.x, y0: hd.y, x1: cx, y1: cy, col: '#FFE35A', born: tb || 0, ttl: T + 0.28 });
      }
    } else if (pat === 1) {
      var syT = Math.max(80, Math.min(268, sy));
      for (k = 0; k < (tierIndex() >= 2 ? 2 : 1); k++) {
        var from = (k === 0 && o && o.hand) ? (o.hand.x > 160 ? 1 : 0) : (n + k) & 1;
        var x0 = from ? ARENA_SIZE + RIM : -RIM, y0 = 144, vy0 = -210 - k * 35;
        var tx = k ? Math.max(32, Math.min(ARENA_SIZE - 32, sx + (sx < 160 ? 96 : -96))) : sx;
        var lvx = lobVx(x0, y0, vy0, syT, tx);
        out.push({ kind: 'bottle', x: x0, y: y0, vx: lvx, vy: vy0, grav: true, broke: false, age: 0 });
        tele.push({ kind: 'lob', side: from, y: y0, x0: x0, y0: y0, vx: lvx, vy: vy0, tx: tx, ty: syT, col: '#4AC2E0', born: tb || 0, ttl: T + 0.34 });
      }
    } else if (pat === 2) {
      var ph = n * 2.1;
      var ox = Math.max(42, Math.min(ARENA_SIZE - 42, sx + Math.cos(ph) * 108));
      var oy = Math.max(42, Math.min(ARENA_SIZE - 42, sy + Math.sin(ph) * 108));
      if (Math.hypot(ox - sx, oy - sy) < 84) {
        ox = sx < 160 ? 256 : 64;
        oy = sy < 160 ? 256 : 64;
      }
      var aim = Math.atan2(sy - oy, sx - ox);
      var ringTl: any = { kind: 'ring', x: ox, y: oy, aim: aim, col: '#C24AE0', born: tb || 0, ttl: T + 0.18 };
      for (k = 0; k < 8; k++) {
        a = aim + (k - 1) * Math.PI / 4;
        var sp2 = k & 1 ? 145 : 95;
        out.push({ kind: 'axe', x: ox, y: oy, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, grav: false, broke: false, spin: 0 });
      }
      if (n % 4 === 3) {
        var wvx = Math.cos(aim + 1.9) * 42, wvy = Math.sin(aim + 1.9) * 42 + 20;
        out.push({ kind: 'wisp', x: ox, y: oy, vx: wvx, vy: wvy, grav: false, broke: false, age: 0, spin: 0 });
        ringTl.wispAngle = Math.atan2(wvy, wvx);
      }
      tele.push(ringTl);
    } else {
      var ns = WALL_SLOTS, sh = ARENA_SIZE / ns, gap = o && o.gap !== undefined ? o.gap : Math.round(WALL_GAPS[n % WALL_GAPS.length] * (ns - 2)), v2 = ARENA_SIZE / 2.9;
      tele.push({ kind: 'wall', side: side, gap: gap, ns: ns, sh: sh, col: '#FFD34E', born: tb || 0, ttl: T + 0.38 });
      for (k = 0; k < ns; k++) {
        if (k === gap || k === gap + 1) continue;
        out.push({ kind: 'coin', x: side ? ARENA_SIZE + RIM : -RIM, y: sh * (k + 0.5), vx: side ? -v2 : v2, vy: 0, grav: false, broke: false });
      }
    }
    for (k = 0; k < out.length; k++) { out[k].wave = n; out[k].entered = false; if (o && o.id) out[k].id = o.id + ':' + k; }
    return { i: pat, n: n, hazards: out, telegraphs: tele };
  }
  function spawnAt(pat, n, _g, so) { return planWave(pat, n, so, 0).hazards; }
  /* rim path: the Merchant walks the perimeter, never across the box */
  function rimS(x, y) {
    var W = ARENA_SIZE + 2 * RIM, dT = Math.abs(y + RIM), dB = Math.abs(y - ARENA_SIZE - RIM), dL = Math.abs(x + RIM), dR = Math.abs(x - ARENA_SIZE - RIM);
    var m = Math.min(dT, dB, dL, dR);
    if (m === dT) return clampN((x + RIM) / W, 0, 1);
    if (m === dR) return 1 + clampN((y + RIM) / W, 0, 1);
    if (m === dB) return 3 - clampN((x + RIM) / W, 0, 1);
    return 4 - clampN((y + RIM) / W, 0, 1);
  }
  function rimPt(s) {
    var W = ARENA_SIZE + 2 * RIM, q = ((s % 4) + 4) % 4, u = q % 1, e = q | 0;
    if (e === 0) return { x: u * W - RIM, y: -RIM };
    if (e === 1) return { x: ARENA_SIZE + RIM, y: u * W - RIM };
    if (e === 2) return { x: ARENA_SIZE + RIM - u * W, y: ARENA_SIZE + RIM };
    return { x: -RIM, y: ARENA_SIZE + RIM - u * W };
  }
  function rimLerp(p, q, u) {
    var s0 = rimS(p.x, p.y), d = rimS(q.x, q.y) - s0;
    d = ((d + 6) % 4) - 2;
    return u >= 1 ? { x: q.x, y: q.y } : rimPt(s0 + d * u);
  }
  /* first arena-edge crossing of the ray from (px,py) along (dx,dy) */
  function rayExit(px, py, dx, dy) {
    var t = 1e9;
    if (dx > 1e-9) t = Math.min(t, (ARENA_SIZE - px) / dx); else if (dx < -1e-9) t = Math.min(t, -px / dx);
    if (dy > 1e-9) t = Math.min(t, (ARENA_SIZE - py) / dy); else if (dy < -1e-9) t = Math.min(t, -py / dy);
    return { x: px + dx * t, y: py + dy * t };
  }
  /* distance from point (px,py) to segment a-b */
  function segDist(ax, ay, bx, by, px, py) {
    var vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy, t = l2 > 1e-9 ? clampN(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1) : 0;
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }
  NEU.rhythmAttacks = { ARENA_SIZE: ARENA_SIZE, ARENA_BOX: ARENA_BOX, WALL_SLOTS: WALL_SLOTS, WALL_GAPS: WALL_GAPS,
    BOTTLE_FLOOR: BOTTLE_FLOOR, HAZARD_RADIUS: HAZARD_RADIUS, hitRadius: hitRadius, wallSlots: wallSlots,
    RIM: RIM, TIP_T: TIP_T, TIP_R: TIP_R, HOOK_T: HOOK_T, HOOK_BOTTLE: HOOK_BOTTLE, RETRACT_T: RETRACT_T,
    DASH_APPROACH: DASH_APPROACH, DASH_T: DASH_T, DASH_REC: DASH_REC, DASH_R: DASH_R, LURE_R: LURE_R, ROPE_SLACK: ROPE_SLACK,
    TELL: TELL, PATOF: PATOF, BEATS: BEATS, OBJ: OBJ, MAX_LOOPS: MAX_LOOPS, LOOP_BEATS: LOOP_BEATS, LOOP_AT: LOOP_AT,
    GRID: GRID, MING: MING, FORCED_LINE: FORCED_LINE, HAND_Y: HAND_Y, WIND_UP: WIND_UP,
    tellOf: tellOf, clampN: clampN, lobVx: lobVx, planWave: planWave, spawnAt: spawnAt,
    rimS: rimS, rimPt: rimPt, rimLerp: rimLerp, rayExit: rayExit, segDist: segDist };
})();
