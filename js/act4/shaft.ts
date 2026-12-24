/* shaft.ts — x1_spiral: the stairwell down into Draedon's place, under his eye.
   Position is one number: s, the arc walked along a helical stair. The eye hangs in the middle of the well;
   its sight is ray-cast in plan view against the pillars, weights and crates on the stair, so the shadow
   drawn on the wall is the shadow that hides you. NEU.shaft is the pure level (no DOM, the suites drive it);
   NEU.house is the scene: one art-pixel canvas, one art pixel = an integer number of screen pixels. */
(function () {
  'use strict';
  var NEU: any = window.NEU = window.NEU || {};

  /* ── the level: data and pure functions ─────────────────────────── */
  var LEN = 3400, DOOR = 3380, WALK = 58, SLOW = 30, R = 250, CONE = 38, LOCK = 0.16, SHUT = 0.9;
  var DUCT0 = 1300, DUCT1 = 1620, LADDERS = [1400, 1620], CONSOLE = 1322;
  var CHECKS = [40, 230, 400, 570, 740, 910, 1070, 1180, 1400, 1620, 1820, 1940, 2060, 2160, 2300, 2440, 2580, 2720, 2860, 3000, 3130, 3260];
  var PILLARS = [230, 400, 570, 740, 910, 1070, 1180, 1400, 1620, 2160, 2300, 2440, 2580, 2720, 2860, 3000, 3130, 3260];
  var CRATES = [[1215, 1365], [1435, 1585]], WEIGHTS = [1820, 1940, 2060], PIPES = [1382, 1565];
  /* over the duct between the pipes: a grate that lets the eye's light down in bars, odd and even by turns */
  var GRATE = [1408, 1556], BARS = [1436, 1470, 1504, 1538], BAR = 8, TURN = 1.2, WARN = 0.35;
  /* zone k starts at ZONES[k]: asleep, still cover, crates, weights, it listens, lights out */
  var ZONES = [0, 150, 1140, 1720, 2170, 2830];

  function tri(x) { x = ((x % 2) + 2) % 2; return x < 1 ? x : 2 - x; }
  function crateAt(i, t) {
    var a = CRATES[i][0], b = CRATES[i][1], go = (b - a) / 44, dwell = 1, c = (t + i * 2.6) % (2 * (go + dwell));
    if (c < dwell) return a;
    if (c < dwell + go) return a + (c - dwell) * 44;
    if (c < 2 * dwell + go) return b;
    return b - (c - 2 * dwell - go) * 44;
  }
  /* 0 = down on the stair (cover), 1 = hauled right up */
  function weightUp(i, t) {
    var c = (t + i * 1.1) % 5;
    if (c < 2.4) return 0;
    if (c < 3) return (c - 2.4) / 0.6;
    if (c < 4.4) return 1;
    return 1 - (c - 4.4) / 0.6;
  }
  /* the crates run on their own clock; the weights keep the eye's, so their rhythm is the same every time you come in */
  function covers(st, lane) {
    var out = [], i, t = st.t;
    if (lane === 1) { for (i = 0; i < PIPES.length; i++) out.push({ s: PIPES[i], w: 18, k: 'pipe' }); return out; }
    for (i = 0; i < PILLARS.length; i++) out.push({ s: PILLARS[i], w: 30, k: 'pillar' });
    for (i = 0; i < CRATES.length; i++) out.push({ s: crateAt(i, t), w: 34, k: 'crate' });
    for (i = 0; i < WEIGHTS.length; i++) out.push({ s: WEIGHTS[i], w: 30, k: 'weight', up: weightUp(i, st.zone === 3 ? st.gt : t), warn: (st.gt + i * 1.1) % 5 > 2 });
    return out;
  }
  /* 1 = bar i is alight, 0.5 = about to be, 0 = dark */
  function barAt(t, i) {
    if (((t / TURN) | 0) % 2 === i % 2) return 1;
    return TURN - t % TURN < WARN ? 0.5 : 0;
  }
  function shutEye(st) {
    return st.zone === 0 || (st.zone === 2 && st.gt % 2.2 > 1.9) || (st.zone === 3 && st.gt % 2.5 > 2.2) || (st.zone === 4 && st.hold <= 0 && st.gt % 6 > 5.6) || (st.zone === 5 && st.gt % 3.2 > 2);
  }
  /* does light from the eye reach the wall at arc u? one ray, from the eye's place in the well to the wall,
     against every piece standing between (at 0.72 of the radius) */
  function lit(st, u, lane, list?) {
    if (lane === 1 && u > GRATE[0] && u < GRATE[1]) {   /* under the grate only its bars reach */
      for (var b = 0; b < BARS.length; b++) if (Math.abs(u - BARS[b]) <= BAR) return !shutEye(st) && barAt(st.t, b) === 1;
      return false;
    }
    if (shutEye(st) || Math.abs(u - st.g) > CONE) return false;
    /* the eye swings on its chain as it comes down with you, and the shadows swing with it */
    var ea = st.s / R + 0.9 * Math.sin(st.t * 0.8), ex = 0.15 * Math.cos(ea), ey = 0.15 * Math.sin(ea);
    var px = Math.cos(u / R), py = Math.sin(u / R), dx = px - ex, dy = py - ey, i, c, d;
    var rho = 0.72, A = dx * dx + dy * dy, B = 2 * (ex * dx + ey * dy), C = ex * ex + ey * ey - rho * rho;
    var k = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A), hit = Math.atan2(ey + dy * k, ex + dx * k);
    list = list || covers(st, lane);
    for (i = 0; i < list.length; i++) {
      c = list[i];
      if (c.up > 0.3 || Math.abs(c.s - u) > 200) continue;
      d = Math.atan2(Math.sin(hit - c.s / R), Math.cos(hit - c.s / R));
      if (Math.abs(d) < c.w / 2 / (rho * R)) return false;
    }
    return true;
  }
  function seen(st) {
    var list = covers(st, st.lane), n = 0, i;
    for (i = -4; i <= 4; i += 4) if (lit(st, st.s + i, st.lane, list)) n++;
    return n >= 2;
  }
  function zoneOf(s) { var z = 0, i; for (i = 0; i < ZONES.length; i++) if (s >= ZONES[i]) z = i; return z; }
  function gaze(st, dt) {
    var z = st.zone, idle;
    st.gt += dt;
    if (z === 1) st.g = 1140 - 1000 * tri(st.gt / 5.5);
    else if (z === 2) st.g = 1750 - 700 * ((st.gt % 2.2) / 1.9);
    else if (z === 3) st.g = 2200 - 480 * ((st.gt % 2.5) / 2.2);
    else if (z === 4) {
      idle = 2820 - 160 * (st.gt % 6);   /* one way, then a blink, then again from ahead */
      if (st.noise >= 1) st.hold = 1.5;
      if (st.hold > 0) { st.hold -= dt; st.g += Math.max(-210 * dt, Math.min(210 * dt, st.s - st.g)); }
      else st.g = Math.abs(idle - st.g) > 90 ? idle : st.g + Math.max(-260 * dt, Math.min(260 * dt, idle - st.g));
    } else if (z === 5) st.g = 3440 - 300 * (st.gt % 3.2);   /* it looks back up from the door, fast, and blinks */
    else st.g = st.s + 300;
  }
  function wake(st, zone) {
    st.zone = zone; st.gt = 0; st.noise = 0; st.hold = 0; st.meter = 0;
    st.g = [0, 1140, 1750, 2200, 2820, 3440][zone];
  }
  function init() {
    return { t: 0, s: 40, lane: 0, zone: 0, gt: 0, g: 340, noise: 0, hold: 0, meter: 0, cp: 40, cpLane: 0, caught: 0, catches: 0, grace: 0, done: false, secret: false };
  }
  /* one tick. inp: { x: -1|0|1, up, down, slow, act }. Returns the names of what happened. */
  function step(st, inp, dt) {
    var ev = [], i, x, sp, old, z;
    if (st.done) return ev;
    st.t += dt;
    if (st.caught > 0) {
      st.caught -= dt;
      if (st.caught <= 0) {
        st.caught = 0; st.s = st.cp; st.lane = st.cpLane; st.grace = 1; wake(st, st.zone); ev.push('back');
      }
      return ev;
    }
    x = inp.x || 0; sp = inp.slow ? SLOW : WALK; old = st.s;
    st.s = Math.max(st.lane ? DUCT0 : 0, Math.min(st.lane ? DUCT1 : LEN, st.s + x * sp * dt));
    for (i = 0; i < LADDERS.length; i++) {
      if (Math.abs(st.s - LADDERS[i]) > 14) continue;
      if ((st.lane === 0 && inp.down) || (st.lane === 1 && inp.up)) { st.lane = 1 - st.lane; ev.push('ladder'); inp.down = inp.up = false; break; }
    }
    if (st.lane === 1 && st.s >= DUCT1 && x > 0) { st.lane = 0; ev.push('ladder'); }
    if (inp.act && st.lane === 1 && Math.abs(st.s - CONSOLE) < 16) { st.secret = true; ev.push('secret'); }
    z = zoneOf(st.s);
    if (z > st.zone) { wake(st, z); ev.push('zone'); }
    st.noise = Math.max(0, Math.min(1.2, st.noise + (st.s !== old && !inp.slow ? 2.5 : -1.5) * dt));
    gaze(st, dt);
    if (st.grace > 0) st.grace -= dt;
    if (st.grace <= 0 && seen(st)) {
      if (st.meter === 0) ev.push('spot');
      st.meter += dt / LOCK;
      if (st.meter >= 1) { st.meter = 0; st.caught = SHUT; st.catches++; ev.push('caught'); }
    } else st.meter = Math.max(0, st.meter - dt * 3);
    /* a landing counts only if you pass it unwatched */
    if (st.meter === 0 && st.lane === 0) for (i = 0; i < CHECKS.length; i++) if (CHECKS[i] > st.cp && st.s >= CHECKS[i]) { st.cp = CHECKS[i]; st.cpLane = 0; }
    if (st.s >= DOOR && st.lane === 0) { st.done = true; ev.push('done'); }
    return ev;
  }
  NEU.shaft = { len: LEN, zones: ZONES, checks: CHECKS, ladders: LADDERS, console: CONSOLE, lock: LOCK, grate: GRATE, bars: BARS, walk: WALK, slow: SLOW, init: init, step: step, lit: lit, seen: seen, covers: covers, crateAt: crateAt };

  /* ── art ────────────────────────────────────────────────────────── */
  var INK = '#05060B', G1 = '#090A12', G2 = '#10111C', G3 = '#191A2A', G4 = '#26273C', G5 = '#3A3B55';
  var S1 = '#1B2028', S2 = '#2A323E', S3 = '#414D5E', S4 = '#5F7188', S5 = '#8C9FB4', S6 = '#C3D0DB';
  var BONE = '#EDE7DE', V1 = '#2C2358', V2 = '#5B46A8', V3 = '#9A7CFF', ICE = '#D8FFFF', CY = '#3BD0E2', RED = '#E0402E', RED2 = '#8E1F22';
  var DROP = 170, TILT = 30, TAU = Math.PI * 2;
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var pats: any = {}, c: any = null, W = 480, H = 270, K = 3, RV = 250, CV = TAU * 250, cx = 240, base = 150, cam = 40, camH = 0;

  function fr(x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  /* ordered dither: the only way anything fades here */
  function dit(col, level) {
    var key = col + level, p = pats[key], cv, g, i;
    if (p !== undefined) return p;
    cv = document.createElement('canvas'); cv.width = cv.height = 4; g = cv.getContext('2d');
    if (g) { g.fillStyle = col; for (i = 0; i < 16; i++) if (BAYER[i] < level) g.fillRect(i % 4, i >> 2, 1, 1); }
    p = pats[key] = (g && c.createPattern && c.createPattern(cv, 'repeat')) || col;
    return p;
  }
  function disc(x, y, r, col) {
    var dy, hw;
    c.fillStyle = col;
    for (dy = -r; dy <= r; dy++) { hw = Math.round(Math.sqrt(r * r + r * 0.6 - dy * dy)); c.fillRect(x - hw, y + dy, hw * 2 + 1, 1); }
  }
  /* height of the stair at arc s, in quantised treads */
  function hOf(s) { return Math.floor(s / 26) * 26 * DROP / CV; }
  function place(s) {   /* screen place of a point of the far stair */
    var phi = Math.max(-1.5, Math.min(1.5, (s - cam) / RV)), cs = Math.cos(phi);
    return { x: Math.round(cx + RV * Math.sin(phi)), y: Math.round(base + hOf(s) - camH + TILT * (1 - cs)), c: cs, on: Math.abs(s - cam) < RV * 1.45 };
  }

  function machines(t, still) {
    var i, x, y, r, a, n, span = W + 260;
    fr(0, 0, W, H, V1);
    c.fillStyle = V2; c.globalAlpha = 0.16; c.fillRect(0, H * 0.3, W, H); c.fillRect(0, H * 0.55, W, H); c.globalAlpha = 1;
    for (i = 0; i < 14; i++) {   /* furthest: towers with a few windows */
      x = Math.round(((i * 71 - cam * 0.12) % span + span) % span) - 130; r = 14 + (i * 13) % 22;
      y = Math.round(((i * 97 - camH * 0.15) % H + H) % H);
      fr(x, y, r, H, G3); fr(x, y, r, 1, S4); fr(x, y, 1, H, G5); for (n = y + 14; n < y + 90; n += 11) fr(x + 3, n, r - 6, 1, G1);
      if (i % 2) fr(x + 4, y + 8, 2, 2, V3);
    }
    for (i = 0; i < 6; i++) {   /* catwalks across the hall, so no window is ever blank */
      y = Math.round((((i * 46 - camH * 0.22) % 276) + 276) % 276) - 6;
      fr(0, y, W, 2, G2); fr(0, y - 7, W, 1, G3);
      for (x = -Math.round((((cam * 0.22 + i * 13) % 29) + 29) % 29); x < W; x += 29) {
        fr(x, y - 7, 1, 9, G2);
        for (n = 0; n < 7; n++) fr(x + n * 4, y + 2 + n, 2, 1, G2);
        if ((x + i * 7) % 3 === 0) fr(x + 9, y + 3, 2, 2, i & 1 ? V3 : S6);
      }
    }
    for (i = 0; i < 6; i++) {
      x = Math.round(((i * 197 - cam * 0.34) % span + span) % span) - 130;
      y = Math.round(((i * 131 - camH * 0.45) % (H + 160) + H + 160) % (H + 160)) - 80;
      r = 26 + (i * 17) % 30;
      disc(x, y, r, G1); disc(x, y, r - 5, G3); disc(x, y, 7, G1);
      for (n = 0; n < 8; n++) {
        a = n / 8 * TAU + (still ? 0 : t * 0.12 * (i & 1 ? 1 : -1));
        fr(x + Math.cos(a) * r - 3, y + Math.sin(a) * r - 3, 7, 7, G1);
        fr(x + Math.cos(a) * (r - 12) - 1, y + Math.sin(a) * (r - 12) - 1, 3, 3, S3);
      }
      fr(x + r + 14, 0, 5, H, G1); fr(x + r + 15, 0, 1, H, S3);
      if (i % 3 === 0) { fr(x - 2, y - 2, 4, 4, V2); fr(x - 1, y - 1, 2, 2, V3); }
    }
    /* someone down there is still welding: one lamp on a crane, crossing the hall */
    x = Math.round((((still ? 0.4 : t * 0.045) % 1) * (W + 80))) - 40; y = Math.round(H * 0.36 + Math.sin((still ? 0 : t) * 0.4) * 34);
    c.fillStyle = V3;
    for (r = 22; r > 6; r -= 5) { c.globalAlpha = 0.09; disc(x, y, r, V3); }
    c.globalAlpha = 1; fr(x, 0, 1, y - 4, S2); fr(x - 3, y - 4, 7, 2, S4); disc(x, y, 2, ICE);
  }
  /* the far wall with tall arched openings onto the machine hall: baked once per shade (230 px of arc by
     two storeys of courses, repeating), then laid down one column per screen column */
  var WU = 230, WV = 352, walls: any = {};
  function wallTile(col, rim) {
    var key = col + (rim ? 'r' : ''), cv = walls[key], g, u, v, a, mm;
    if (cv) return cv;
    cv = walls[key] = document.createElement('canvas'); cv.width = WU; cv.height = WV + H;
    g = cv.getContext('2d');
    if (!g) return cv;
    function px(x, y, w, h, k) { g.fillStyle = k; g.fillRect(x, y, w, h); }
    for (v = 0; v < cv.height; v += 16) {
      px(0, v, WU, 16, col); px(0, v + 15, WU, 1, INK);
      if (rim) px(0, v, WU, 1, G5);
      for (u = ((v >> 4) & 1) ? 10 : 0; u < WU; u += 23) px(u, v, 1, 15, INK);
    }
    for (u = 124; u < 176; u++) {   /* the openings */
      a = (u - 150) / 26;
      for (v = 0; v < cv.height; v++) {
        mm = v % 176;
        if (mm <= 30 + Math.floor(a * a * 6) * 4 || mm >= 108) continue;
        if (Math.abs(a) > 0.8) px(u, v, 1, 1, S3); else if (mm > 101) px(u, v, 1, 1, S1); else g.clearRect(u, v, 1, 1);
      }
    }
    px(0, 0, 2, cv.height, INK); px(2, 0, 2, cv.height, S2); px(4, 0, 8, cv.height, S1); px(12, 0, 2, cv.height, G1); px(14, 0, 2, cv.height, INK);   /* pilaster */
    for (v = 0; v < cv.height; v += 44) { px(0, v, 4, 4, S3); px(4, v, 12, 4, S2); px(0, v + 4, 16, 1, INK); }
    px(80, 0, 2, cv.height, V1);
    return cv;
  }
  function wall() {
    var x, sn, cs, u, v, col;
    for (x = 0; x < W; x++) {
      sn = Math.max(-0.985, Math.min(0.985, (x - cx + 0.5) / RV)); cs = Math.cos(Math.asin(sn));
      u = cam + RV * Math.asin(sn);
      col = cs > 0.86 ? G4 : cs > 0.83 ? ((x & 1) ? G4 : G3) : cs > 0.62 ? G3 : cs > 0.58 ? ((x & 1) ? G3 : G2) : G2;
      v = Math.floor(-base + camH - TILT * (1 - cs) - u * DROP / CV);
      c.drawImage(wallTile(col, cs > 0.62), ((Math.floor(u) % WU) + WU) % WU, ((v % WV) + WV) % WV, 1, H, x, 0, 1, H);
    }
  }
  /* the hall you came from, smaller every turn: an arch between two pillars under a row of lamps,
     and someone standing in it who is not there when you look back */
  function hallAbove(p, figure) {
    var w = Math.round(96 - 76 * p), h = Math.round(w * 0.72), x = cx - 118 - (w >> 1), y = 9, i, k, yt, u, pw = Math.max(2, Math.round(w * 0.08));
    c.fillStyle = S6;
    for (i = 0; i < 60; i += 2) { c.globalAlpha = i < 20 ? 0.07 : i < 40 ? 0.045 : 0.022; c.fillRect(x - (i >> 2), y + h + i, w + (i >> 1), 2); }
    c.globalAlpha = 1;
    for (i = -3; i < w + 3; i++) {   /* the arch, column by column */
      u = Math.max(-1, Math.min(1, (i + 0.5 - w / 2) / (w / 2 + 3)));
      yt = y + Math.round((1 - Math.sqrt(1 - u * u)) * w * 0.34);
      fr(x + i, yt - 4, 1, 1, S5); fr(x + i, yt - 3, 1, 3, S2); fr(x + i, yt, 1, y + h - yt, INK);
      if (i < 0 || i >= w) continue;
      u = (i + 0.5 - w / 2) / (w / 2);
      yt = y + 1 + Math.round((1 - Math.sqrt(Math.max(0, 1 - u * u))) * w * 0.34);
      fr(x + i, yt, 1, y + h - yt, S4);
      k = y + Math.round(h * 0.45); fr(x + i, Math.max(yt, k), 1, y + h - Math.max(yt, k), S5);
      if (Math.abs(u) < 0.66) { k = y + Math.round(h * 0.68); fr(x + i, k, 1, y + h - k, S6); }
      if (Math.abs(u) < 0.34) { k = y + h - (h >> 3); fr(x + i, k, 1, y + h - k, BONE); }
    }
    for (i = -1; i <= 1; i += 2) {   /* pillars: capital, shaft, base */
      k = i < 0 ? x - 5 - pw : x + w + 5; yt = y + Math.round(h * 0.32);
      fr(k - 1, yt - 1, pw + 2, y + h - yt + 1, INK); fr(k, yt, pw, y + h - yt, S2); fr(k, yt, 1, y + h - yt, S4);
      fr(k - 2, yt - 3, pw + 4, 3, S3); fr(k - 2, yt - 3, pw + 4, 1, S5); fr(k - 2, y + h - 3, pw + 4, 3, S3);
    }
    for (i = -pw - 6; i <= w + pw + 6; i += 7) fr(x + i, y - 7, 1, 1, i % 3 ? V3 : BONE);
    fr(x - pw - 8, y + h, w + 2 * pw + 16, 1, BONE); fr(x - pw - 8, y + h + 1, w + 2 * pw + 16, 2, S2);
    if (figure) {
      var fh = Math.round(h * 0.52), fx = x + Math.round(w * 0.56), head = Math.max(2, Math.round(fh * 0.13)), sh = Math.max(3, Math.round(fh * 0.24)), top = y + h - fh;
      /* cloaked Draedon watcher: helm seated directly into high collar and broad sloped shoulders, long coat hem to the floor */
      disc(fx, top + head, head, INK);
      k = top + head * 2 - 1;
      fr(fx - sh + 2, k, sh * 2 - 3, 2, INK);
      fr(fx - sh, k + 2, sh * 2 + 1, Math.round(fh * 0.24), INK);
      var torsoB = k + 2 + Math.round(fh * 0.24), hemH = Math.max(2, y + h - torsoB);
      for (var hy = 0; hy < hemH; hy++) {
        var spread = Math.round(hy / Math.max(1, hemH) * 2);
        fr(fx - sh + 1 - spread, torsoB + hy, sh * 2 - 1 + spread * 2, 1, INK);
      }
      if (head >= 2) fr(fx - 1, top + head, 3, 1, ICE);
    }
  }
  /* the foot of the well opens on the machine hall far below: gantries, a resting hand, a slow fan */
  function glowBelow(t, p, still) {
    var i, x, y, a, n, sn, cs, top = H - 64, span = W + 320, off = Math.round((1 - p) * 10), spin = still ? 0 : t;
    for (x = 0; x < W; x++) {   /* the lip of the opening */
      sn = Math.max(-0.985, Math.min(0.985, (x - cx + 0.5) / RV)); cs = Math.cos(Math.asin(sn));
      y = top - Math.round(9 * (1 - cs));
      fr(x, y, 1, 1, G5); fr(x, y + 1, 1, 2, G3); fr(x, y + 3, 1, 1, S1); fr(x, y + 4, 1, H - y - 4, INK);
    }
    c.fillStyle = V2;
    for (i = 0; i < 18; i++) { y = top + 8 + i * 3; c.globalAlpha = 0.018 + p * 0.004; c.fillRect(0, y, W, H - y); }
    c.globalAlpha = 1;
    function lit_(shape) { shape(-1, V2); shape(0, G1); }   /* dark shapes with one row of light on top */
    lit_(function (d, col) {
      var gy = top + 22 + off, gx = -Math.round(((cam * 0.1) % 26 + 26) % 26), k;
      fr(0, gy + d, W, 3, col); fr(0, gy + 17 + d, W, 2, col);
      for (k = gx; k < W; k += 26) { for (i = 0; i < 14; i++) fr(k + i, gy + 3 + i + d, 2, 1, col), fr(k + 26 - i, gy + 3 + i + d, 2, 1, col); }
      for (k = gx * 3; k < W; k += 104) fr(k, top + 4 + d, 2, gy - top - 4, col);
    });
    x = Math.round((((150 - cam * 0.22) % span) + span) % span) - 90; y = top + 40 + off;
    lit_(function (d, col) {   /* the fan */
      var k;
      for (k = 0; k < 80; k++) { a = k / 80 * TAU; fr(x + Math.cos(a) * 25 - 1, y + Math.sin(a) * 25 - 1 + d, 3, 3, col); }
      for (n = 0; n < 4; n++) for (k = 6; k < 23; k += 2) { a = n / 4 * TAU + spin * 0.45 + k * 0.025; disc(Math.round(x + Math.cos(a) * k), Math.round(y + Math.sin(a) * k) + d, 1 + (k >> 3), col); }
      disc(x, y + d, 6, col); fr(x - 1, y + 25 + d, 3, H - y - 25, col);
    });
    x = Math.round((((430 - cam * 0.22) % span) + span) % span) - 110; y = H - 44 + off;
    c.fillStyle = V2; c.globalAlpha = 0.09;
    for (i = 0; i < 4; i++) c.fillRect(x - 50 + i * 14, y - 16 + i * 5, 190 - i * 28, H);
    c.globalAlpha = 1;
    for (i = 0; i < 9; i++) fr(x - 60 + i * 37, y - 12 + (i * 23) % 14, 1, 1, i % 3 ? V3 : ICE);
    lit_(function (d, col) {   /* a hand as long as the gantry, palm down, at rest */
      var fingers = [[0, -3, 62, 9], [6, 6, 70, 11], [8, 15, 64, 20], [4, 22, 48, 27]], f, k, q;
      for (k = 0; k < 110; k += 4) disc(x + 30 + k, y + 4 - (k >> 4) + d, 13, col);
      disc(x + 22, y + 4 + d, 17, col); disc(x + 36, y + 2 + d, 18, col);
      for (f = 0; f < 4; f++) {
        for (k = 0; k <= 20; k++) {
          q = k / 20;
          disc(Math.round(x + 18 + fingers[f][0] - q * (fingers[f][2] - 16)), Math.round(y + fingers[f][1] - 6 + q * q * (fingers[f][3] + 6)) + d, k % 7 === 6 ? 3 : k > 17 ? 3 : 4, col);
        }
      }
      disc(x + 46, y + 20 + d, 8, col); disc(x + 34, y + 25 + d, 6, col); disc(x + 22, y + 27 + d, 4, col);
    });
    if (still) return;
    for (i = 0; i < 36; i++) {
      x = (i * 97 + Math.round(Math.sin(t * 0.7 + i) * 6)) % W;
      y = H - ((t * (7 + i % 5 * 3) + i * 41) % (H * 0.6));
      fr(x, y, 1, 1, i % 4 ? V3 : ICE);
    }
  }
  /* light on the wall and stair: per column, the same test that decides whether you are seen */
  function light(st, hunting) {
    var x, sn, phi, u, y, list = covers(st, 0), segs = [], seg = null, cone = !shutEye(st) && !st.done;
    if (!cone) return segs;
    for (x = 0; x < W; x++) {
      sn = Math.max(-0.985, Math.min(0.985, (x - cx + 0.5) / RV)); phi = Math.asin(sn); u = cam + RV * phi;
      if (Math.abs(u - st.g) > CONE) { seg = null; continue; }
      y = Math.round(base + hOf(u) - camH + TILT * (1 - Math.cos(phi)));
      if (!lit(st, u, 0, list)) {
        seg = null; c.fillStyle = INK; c.globalAlpha = 0.68; c.fillRect(x, y - 62, 1, 62); c.globalAlpha = 1; continue;
      }
      var edge = Math.abs(u - st.g) > CONE - 7;
      c.fillStyle = hunting ? RED : ICE;
      c.globalAlpha = edge ? 0.04 : 0.08; c.fillRect(x, y - 74, 1, 10);
      c.globalAlpha = edge ? 0.14 : 0.26; c.fillRect(x, y - 64, 1, 28);
      c.globalAlpha = edge ? 0.3 : 0.48; c.fillRect(x, y - 36, 1, 36);
      c.globalAlpha = 1;
      if (!seg) segs.push(seg = { a: x, b: x, ya: y, yb: y }); else { seg.b = x; seg.yb = y; }
    }
    return segs;
  }
  function beams(segs, ex, ey, hunting) {
    var i, j, s, y1, t, a, b;
    for (i = 0; i < segs.length; i++) {
      s = segs[i]; y1 = Math.min(s.ya, s.yb) - 66;
      c.fillStyle = hunting ? RED : ICE;
      for (j = ey; j < y1; j++) {
        t = (j - ey) / Math.max(1, y1 - ey);
        a = Math.round(ex - 5 + (s.a - ex + 5) * t); b = Math.round(ex + 5 + (s.b - ex - 5) * t);
        if (b >= a) { c.globalAlpha = 0.11; c.fillRect(a, j, b - a + 1, 1); c.globalAlpha = 0.45; c.fillRect(a, j, 1, 1); c.fillRect(b, j, 1, 1); }
      }
      c.globalAlpha = 1;
    }
  }
  function stair() {
    var x, sn, phi, cs, u, y, n, uk, m, lip;
    for (x = 0; x < W; x++) {
      sn = Math.max(-0.985, Math.min(0.985, (x - cx + 0.5) / RV)); phi = Math.asin(sn); cs = Math.cos(phi);
      for (n = -1; n <= 1; n++) {
        uk = cam + RV * phi + n * CV;
        if (uk < -30 || uk > LEN + 20) continue;
        y = Math.round(base + hOf(uk) - camH + TILT * (1 - cs));
        if (y < -30 || y > H + 30) continue;
        m = ((uk % 26) + 26) % 26; lip = cs > 0.6;
        fr(x, y - 19, 1, 1, lip ? S3 : S2);                                   /* the rail behind you */
        if (((uk % 20) + 20) % 20 < 1 / Math.max(0.4, cs)) { fr(x, y - 18, 1, 18, S2); fr(x, y - 19, 1, 1, S5); }
        fr(x, y, 1, 1, lip ? S6 : S4); fr(x, y + 1, 1, 3, lip ? S3 : S2); fr(x, y + 4, 1, 1, INK);
        fr(x, y + 5, 1, 6, S1); fr(x, y + 11, 1, 1, INK);
        if (m < 2) { fr(x, y, 1, 4, INK); fr(x, y, 1, 1, S4); }
        if (m > 11 && m < 14) { fr(x, y + 7, 1, 2, S4); }
        c.fillStyle = INK; c.globalAlpha = 0.6; c.fillRect(x, y + 12, 1, 7); c.globalAlpha = 1;
        if (((uk % 104) + 104) % 104 < 4) { fr(x, y + 12, 1, 16, S1); fr(x, y + 27, 1, 1, S3); }
      }
    }
  }
  /* the half turn between you and the eye: the stair wrapping in front. It passes over your head and under your
     feet and never through the play line (cover, crates, duct, door all live between pf - 96 and pf + 54);
     `keep` = [x, half width] of things high up that stay clear, dithering out at each edge */
  function nearStair(keep) {
    var x, sn, phi, cs, y, n, uk, m, pf, clear, i;
    for (x = 0; x < W; x++) {
      sn = Math.max(-0.985, Math.min(0.985, (x - cx + 0.5) / RV)); phi = Math.asin(sn); cs = Math.cos(phi);
      pf = Math.round(base + hOf(cam + RV * phi) - camH + TILT * (1 - cs));
      for (n = -1; n <= 0; n++) {
        uk = cam + RV * (Math.PI - phi) + n * CV;
        if (uk < 0 || uk > LEN) continue;
        y = Math.round(base + uk * DROP / CV - camH + TILT * (1 + cs)) + (n ? -14 : 14);
        y = n ? Math.min(y, pf - 116) : Math.max(pf + 70, Math.min(y, H - 22));
        if (y < -12 || y > H + 10) continue;
        if (n) {
          clear = 99;
          for (i = 0; i < keep.length; i++) clear = Math.min(clear, Math.abs(x - keep[i][0]) - keep[i][1]);
          if (clear <= 0 || (clear < 18 && ((x * 7) % 16) / 16 >= clear / 18)) continue;
        }
        m = ((uk % 34) + 34) % 34;
        fr(x, y, 1, 1, S4); fr(x, y + 1, 1, 1, S2); fr(x, y + 2, 1, 5, G1); fr(x, y + 7, 1, 1, G4); fr(x, y + 8, 1, 2, INK);
        if (m < 2) { fr(x, y - 11, 1, 11, G5); fr(x, y - 12, 1, 1, S5); fr(x, y + 2, 1, 5, G4); }
        fr(x, y - 11, 1, 1, G5);
        if (m < 9) fr(x, y + 10, 1, 9 - Math.floor(m), G1);   /* brackets under the lip */
      }
    }
  }
  function chain(x, y0, y1, a, b) {
    var y;
    for (y = y0 - (((y0 % 6) + 6) % 6); y < y1; y += 6) { fr(x - 1, y, 3, 4, a); fr(x, y + 1, 1, 2, INK); fr(x, y + 4, 1, 2, b); }
  }
  function drum(x, y, w, h, st) {   /* a pillar: base, hoops, a collar with its lamp, a slack cable; lit from the eye's side */
    var i, q, l = x - (w >> 1), side = st.g < cam ? 0 : 1, col = y - Math.round(h * 0.62);
    fr(l - 1, y - h - 1, w + 2, h + 2, INK);
    fr(l, y - h, w, h, S2);
    fr(l + (side ? w - 4 : 1), y - h, 3, h, S4); fr(l + (side ? 0 : w - 5), y - h, 5, h, S1);
    for (i = 8; i < h - 10; i += 12) { fr(l, y - h + i, w, 1, INK); fr(l, y - h + i + 1, w, 1, S3); fr(l + 3, y - h + i + 4, 1, 1, S5); fr(l + w - 4, y - h + i + 4, 1, 1, S5); }
    fr(l - 3, col - 1, w + 6, 8, INK); fr(l - 2, col, w + 4, 6, S3); fr(l - 2, col, w + 4, 1, S6); fr(l - 2, col + 5, w + 4, 1, S1);
    fr(x - 2, col + 2, 4, 2, INK); fr(x - 1, col + 2, 2, 2, V3);
    for (i = 0; i <= 14; i++) {   /* the cable droops from the collar to the tread */
      q = i / 14;
      fr(l + w + 1 + Math.round(i * 0.8), col + 4 + Math.round((y - 2 - col - 4) * q + Math.sin(q * Math.PI) * 7), 2, 2, i % 5 ? INK : S3);
    }
    fr(l - 2, y - h - 4, w + 4, 4, INK); fr(l - 1, y - h - 4, w + 2, 1, S6); fr(l - 1, y - h - 3, w + 2, 2, S3);
    fr(l - 5, y - 8, w + 10, 9, INK); fr(l - 4, y - 7, w + 8, 7, S3); fr(l - 4, y - 7, w + 8, 1, S5); fr(l - 4, y - 2, w + 8, 2, S1);
    fr(l - 2, y - 5, 2, 2, S6); fr(l + w, y - 5, 2, 2, S6);
  }
  var GLYPH: any = { D: ['##.', '#.#', '#.#', '#.#', '##.'], R: ['##.', '#.#', '##.', '#.#', '#.#'], '7': ['###', '..#', '.#.', '.#.', '.#.'], '4': ['#.#', '#.#', '###', '..#', '..#'] };
  function stencil(x, y, str, col) {
    var i, r, k;
    for (i = 0; i < str.length; i++) for (r = 0; r < 5; r++) for (k = 0; k < 3; k++) if (GLYPH[str[i]][r][k] === '#') fr(x + i * 4 + k, y + r, 1, 1, col);
  }
  function crate(x, y, w, broken) {
    var l = x - (w >> 1), top = y - 32, i, j;
    chain(x, 0, top, S4, S2);
    fr(x - 2, top - 4, 5, 3, S4);
    fr(l - 1, top - 1, w + 2, 32, INK); fr(l, top, w, 30, S2);
    for (i = 6; i < 28; i += 7) { fr(l, top + i, w, 1, INK); fr(l, top + i + 1, w, 1, S3); }
    fr(l, top, w, 2, S5); fr(l, top + 28, w, 2, S1); fr(l, top, 2, 30, S4); fr(l + w - 2, top, 2, 30, S1);
    stencil(x - 4, top + 9, broken ? 'R4' : 'D7', BONE);
    for (i = x - 5; i <= x + 4; i += 2) fr(i, top + 17, 1, 1, S5);
    fr(x - 1, top + 20, 2, 5, S5); fr(x - 3, top + 22, 6, 1, S5); fr(x - 2, top + 21, 4, 1, S5);   /* this way up */
    for (j = 0; j < 2; j++) {   /* straps */
      i = j ? l + w - 7 : l + 4;
      fr(i - 1, top - 2, 5, 33, INK); fr(i, top - 1, 3, 31, S3); fr(i, top - 1, 1, 31, S5);
      fr(i + 1, top + 3, 1, 1, S6); fr(i + 1, top + 14, 1, 1, S6); fr(i + 1, top + 25, 1, 1, S6);
    }
    if (broken) {   /* one side has given: something in there is still on */
      for (i = 0; i < 13; i++) { j = [5, 8, 7, 10, 12, 11, 13, 12, 9, 11, 7, 6, 4][i]; fr(l + w - 15 + i, top + 1, 1, j, INK); if (i % 3 === 0) fr(l + w - 15 + i, top + j, 1, 3, S4); }
      fr(l + w - 11, top + 6, 3, 3, V2); fr(l + w - 10, top + 7, 1, 1, ICE); fr(l + w - 6, top + 4, 2, 2, V1);
      for (i = 0; i < 9; i++) fr(l + w - 2 + (i >> 1), top + 12 + i, 2, 2, S3);   /* the board that hangs off it */
    }
    c.fillStyle = dit(INK, 7); c.fillRect(l, y - 2, w, 3);
  }
  function weight(x, y, w, up, warn) {
    var l = x - (w >> 1), top = y - 40 - Math.round(up * 52), i;
    chain(l + 4, 0, top, S3, S2); chain(l + w - 5, 0, top, S3, S2);
    fr(l - 1, top - 1, w + 2, 42, INK); fr(l, top, w, 40, S3); fr(l, top, w, 2, S6); fr(l, top + 2, 3, 36, S4); fr(l + w - 5, top + 2, 5, 36, S1);
    for (i = 7; i < 34; i += 8) { fr(l + 4, top + i, w - 10, 3, S2); fr(l + 4, top + i + 3, w - 10, 1, S4); }
    for (i = 0; i < w - 4; i += 8) { fr(l + 2 + i, top + 35, 4, 3, BONE); fr(l + 6 + i, top + 35, 4, 3, INK); }
    fr(x - 2, top + 3, 4, 3, warn ? RED : RED2);
    c.fillStyle = dit(INK, 8 - Math.round(up * 5)); c.fillRect(l + 2, y - 2, w - 4, 3);
  }
  function pipe(x, y, w) {
    var l = x - (w >> 1), i;
    fr(l - 1, y - 34, w + 2, 35, INK); fr(l, y - 33, w, 33, S2); fr(l + 3, y - 33, 3, 33, S4); fr(l + w - 5, y - 33, 5, 33, S1);
    for (i = 4; i < 30; i += 11) { fr(l - 2, y - 33 + i, w + 4, 3, S3); fr(l - 2, y - 33 + i, w + 4, 1, S5); }
  }
  function duct(st) {   /* the maintenance walk hung under the stair */
    var s, a, b, i, y;
    for (s = DUCT0; s < DUCT1; s += 3) {
      a = place(s); if (!a.on || a.c < 0.1) continue;
      y = a.y + 46; b = place(s + 3);
      fr(a.x, y, Math.max(1, b.x - a.x), 1, S5); fr(a.x, y + 1, Math.max(1, b.x - a.x), 3, S2); fr(a.x, y + 4, Math.max(1, b.x - a.x), 1, INK);
      if (s % 42 === DUCT0 % 42) { fr(a.x, a.y + 12, 1, 34, S1); fr(a.x - 1, y + 1, 3, 2, S4); }
      if ((s <= GRATE[0] || s >= GRATE[1] - 2) && lit(st, s, 1)) { c.fillStyle = ICE; c.globalAlpha = 0.34; c.fillRect(a.x, a.y + 19, Math.max(1, b.x - a.x), 27); c.globalAlpha = 1; fr(a.x, y, Math.max(1, b.x - a.x), 1, ICE); }
    }
    grate(st);
    for (i = 0; i < LADDERS.length; i++) {
      a = place(LADDERS[i]); if (!a.on) continue;
      fr(a.x - 9, a.y + 1, 1, 48, S4); fr(a.x + 8, a.y + 1, 1, 48, S3);
      for (y = a.y + 6; y < a.y + 46; y += 6) fr(a.x - 8, y, 16, 1, S4);
    }
    a = place(CONSOLE);
    if (a.on) {
      y = a.y + 46;
      fr(a.x - 10, y - 20, 20, 20, INK); fr(a.x - 9, y - 19, 18, 18, S2); fr(a.x - 9, y - 19, 18, 1, S5);
      fr(a.x - 7, y - 16, 14, 9, INK); fr(a.x - 6, y - 15, 9, 1, CY); fr(a.x - 6, y - 12, 12, 1, CY); fr(a.x - 6, y - 10, 6, 1, CY);
      if (!st.secret) { fr(a.x + 5, y - 5, 3, 2, V3); c.fillStyle = CY; c.globalAlpha = 0.09; c.fillRect(a.x - 13, y - 24, 26, 24); c.fillRect(a.x - 11, y - 27, 22, 3); c.globalAlpha = 1; }
    }
  }
  /* the eye looks down through the grate: a bar of its light is solid when it can see you, faint just before */
  function grate(st) {
    var i, s, a, b, on, w;
    for (i = 0; i < BARS.length; i++) {
      a = place(BARS[i] - BAR); b = place(BARS[i] + BAR); if (!a.on && !b.on) continue;
      on = shutEye(st) ? 0 : barAt(st.t, i); w = Math.max(2, b.x - a.x);
      if (!on) continue;
      c.fillStyle = ICE; c.globalAlpha = on === 1 ? 0.36 : 0.09; c.fillRect(a.x, a.y + 21, w, 25);
      c.globalAlpha = on === 1 ? 0.7 : 0.3; c.fillRect(a.x, a.y + 21, 1, 25); c.fillRect(a.x + w - 1, a.y + 21, 1, 25); c.globalAlpha = 1;
      if (on === 1) fr(a.x, a.y + 45, w, 2, ICE);
    }
    for (s = GRATE[0]; s < GRATE[1]; s += 3) {   /* the plate, slotted over each bar */
      a = place(s); if (!a.on) continue; b = place(s + 3); w = Math.max(1, b.x - a.x);
      for (i = 0; i < BARS.length && Math.abs(s - BARS[i]) > BAR; i++) {}
      fr(a.x, a.y + 16, w, 1, S4); fr(a.x, a.y + 20, w, 1, INK);
      if (i === BARS.length) fr(a.x, a.y + 17, w, 3, S2); else { fr(a.x, a.y + 17, w, 3, INK); if (s % 2) fr(a.x, a.y + 17, 1, 3, S3); }
    }
  }
  function door(st) {
    var a = place(DOOR + 14); if (!a.on) return;
    var x = a.x, y = a.y, i;
    c.fillStyle = V3; c.globalAlpha = 0.07;
    for (i = 4; i > 0; i--) c.fillRect(x - 14 - i * 5, y - 46 - i * 5, 28 + i * 10, 46 + i * 5);
    c.globalAlpha = 1;
    fr(x - 16, y - 48, 32, 48, INK); fr(x - 14, y - 46, 28, 46, S4); fr(x - 14, y - 46, 28, 2, S6);
    fr(x - 9, y - 40, 18, 40, V2); fr(x - 6, y - 36, 12, 36, V3); fr(x - 3, y - 30, 6, 30, ICE);
  }
  function eyeball(st, ex, ey, gx, t, still, hunting) {
    var i, a, look = Math.max(-1, Math.min(1, (gx - ex) / 200)), shut = shutEye(st), px, py;
    chain(ex, -6, ey - 30, S5, S3); chain(ex - 26, -6, ey - 16, S3, S1); chain(ex + 26, -6, ey - 16, S3, S1);
    for (i = 0; i < 120; i++) {   /* the gimbal ring */
      a = i / 120 * TAU;
      fr(ex + Math.cos(a) * 33 - 1, ey + Math.sin(a) * 33 - 1, 3, 3, S3);
      fr(ex + Math.cos(a) * 34, ey + Math.sin(a) * 34, 1, 1, Math.sin(a) < -0.5 ? S5 : S2);
    }
    for (i = 0; i < 12; i++) {
      a = i / 12 * TAU + (still ? 0 : t * 0.35);
      fr(ex + Math.cos(a) * 33 - 1, ey + Math.sin(a) * 33 - 1, 2, 2, i % 3 === 0 ? S6 : INK);
    }
    fr(ex - 36, ey - 3, 10, 7, S3); fr(ex + 27, ey - 3, 10, 7, S3); fr(ex - 36, ey - 3, 10, 1, S6); fr(ex + 27, ey - 3, 10, 1, S6);
    disc(ex, ey, 25, INK); disc(ex, ey, 24, S2); disc(ex - 2, ey - 2, 21, S3); disc(ex - 5, ey - 6, 12, S4); disc(ex - 9, ey - 11, 3, S6);
    px = ex + Math.round(look * 8); py = ey + 4;
    disc(px, py, 13, INK); disc(px, py, 11, hunting ? RED2 : V1); disc(px, py, 8, hunting ? RED : V2);
    if (!shut) {
      disc(px + Math.round(look * 2), py + 1, 4, hunting ? '#FF6A4A' : CY); disc(px + Math.round(look * 3), py + 2, 2, ICE);
      fr(px - 6, py - 6, 2, 2, BONE);
      for (i = 0; i < 8; i++) { a = i / 8 * TAU; fr(px + Math.cos(a) * 10, py + Math.sin(a) * 10, 1, 1, hunting ? '#FF6A4A' : V3); }
    } else {   /* steel lids */
      disc(px, py, 12, S2); fr(px - 13, py - 1, 27, 2, INK); fr(px - 11, py + 2, 23, 1, S4);
    }
    /* stencil plate under it */
    fr(ex - 7, ey + 26, 14, 6, INK); fr(ex - 6, ey + 27, 12, 4, S3); fr(ex - 4, ey + 28, 2, 2, CY); fr(ex + 1, ey + 28, 4, 1, S6);
  }
  function hero(st, view) {
    var a = place(st.s), L = NEU.engineLook, x = a.x, y = a.y + Math.round(view.ly);
    c.fillStyle = dit(INK, 10); c.fillRect(x - 7, y - 1, 15, 2);
    function body() {
      if (L && L.drawPlayer) L.drawPlayer(c, x, y, view.face, view.walked, view.moving, 1, view.still ? 1000 : st.t * 1000);
      else fr(x - 5, y - 22, 10, 22, BONE);
    }
    return { x: x, y: y, body: body };
  }
  function mark(x, y, n, caught) {   /* an eye over your head, opening: shape as well as colour */
    var k, open = Math.max(1, Math.round(n * 5)), hh;
    for (k = -8; k <= 8; k++) {
      hh = Math.round(open * (1 - k * k / 72));
      fr(x + k, y - hh - 1, 1, hh * 2 + 3, INK); fr(x + k, y - hh, 1, hh * 2 + 1, caught ? RED : BONE);
    }
    fr(x - 1, y - Math.min(2, open), 3, Math.min(2, open) * 2 + 1, INK);
  }
  function fore(t) {   /* nearest plane: chains and a fat conduit sliding past twice as fast */
    var i, x, span = W + 420;
    for (i = 0; i < 4; i++) {
      x = Math.round(((i * 307 + 90 - cam * 1.9) % span + span) % span) - 60;
      if (i & 1 && Math.abs(x - cx) > W * 0.43) {
        fr(x - 7, 0, 15, H, INK); fr(x - 6, 0, 13, H, G2); fr(x - 6, 0, 1, H, S3); fr(x - 3, 0, 3, H, G4); fr(x + 4, 0, 3, H, G1);
        for (var j = Math.round((((-camH * 1.6 + i * 60) % 90) + 90) % 90) - 9; j < H; j += 90) { fr(x - 9, j, 19, 9, INK); fr(x - 8, j + 1, 17, 7, S1); fr(x - 8, j + 1, 17, 1, S4); fr(x - 5, j + 4, 2, 2, S4); fr(x + 4, j + 4, 2, 2, S3); }
      }
      else chain(x, -Math.round(camH * 1.6) % 6, H, G5, G3);
    }
  }
  /* view: { ly, face, walked, moving, still, fade, lift (0..1 or -1) } */
  function paint(st, view) {
    var t = st.t, p = st.s / LEN, i, a, list, gx, ex, ey, segs, hunting, who, d, x, lift = view.lift >= 0;
    cx = W >> 1; base = Math.round(H * 0.56); RV = Math.max(250, Math.round(W * 0.52)); CV = TAU * RV;
    cam = lift ? 1700 : st.s;
    camH = lift ? (view.still ? 0 : (view.lift - 0.5) * 1400) + hOf(cam) : view.ch;
    if (lift) p = view.lift;
    fr(0, 0, W, H, INK);
    machines(t, view.still);
    wall();
    if (!lift && st.s >= 330) view.gone = true;
    if (!lift) hallAbove(p, !view.gone);
    glowBelow(t, p, view.still);
    hunting = st.hold > 0 || st.caught > 0;
    gx = cx + RV * Math.sin(Math.max(-1.5, Math.min(1.5, (st.g - cam) / RV)));
    ex = cx + (view.still ? 0 : Math.round(Math.sin(t * 0.5) * 9)); ey = base - 108;
    segs = lift ? [] : light(st, hunting);
    stair();
    if (!lift) { duct(st); door(st); }
    /* the light's edge along the stair, over the steel */
    for (i = 0; i < segs.length; i++) for (x = segs[i].a; x <= segs[i].b; x++) {
      d = Math.asin(Math.max(-0.985, Math.min(0.985, (x - cx + 0.5) / RV)));
      fr(x, base + hOf(cam + RV * d) - camH + TILT * (1 - Math.cos(d)), 1, 2, hunting ? '#FF6A4A' : ICE);
    }
    who = null;
    if (lift) {
      var ly = base + 2;
      chain(cx - 24, 0, ly, S5, S3); chain(cx + 24, 0, ly, S5, S3);
      fr(cx - 30, ly, 60, 1, S6); fr(cx - 30, ly + 1, 60, 5, S3); fr(cx - 30, ly + 6, 60, 2, INK);
      fr(cx - 30, ly - 14, 2, 14, S4); fr(cx + 28, ly - 14, 2, 14, S4);
      if (NEU.engineLook && NEU.engineLook.drawPlayer) NEU.engineLook.drawPlayer(c, cx, ly, 'down', 0, false, 1, 1000);
    } else {
      who = hero(st, view); who.body();
      list = covers(st, 0);
      var crates = 0;
      for (i = 0; i < list.length; i++) {
        a = place(list[i].s); if (!a.on) continue;
        d = Math.max(8, Math.round(list[i].w * a.c));
        if (list[i].k === 'pillar') drum(a.x, a.y + 3, d, 46, st);
        else if (list[i].k === 'crate') crate(a.x, a.y + 2, d, ++crates === 2);
        else weight(a.x, a.y + 2, d, list[i].up, list[i].warn);
      }
      for (i = 0; i < PIPES.length; i++) { a = place(PIPES[i]); if (a.on) pipe(a.x, a.y + 46, Math.max(8, Math.round(18 * a.c))); }
      /* you, ghosted through whatever stands in front */
      c.globalAlpha = 0.42; who.body(); c.globalAlpha = 1;
    }
    beams(segs, ex, ey, hunting);
    eyeball(st, ex, ey, lift ? cx : gx, t, view.still, hunting);
    if (!lift) nearStair([[ex, 42], [cx - 118, Math.round(48 - 38 * p) + 14]]);   /* nothing crosses the rider */
    fore(t);
    /* the lights die behind you */
    if (st.zone === 5 && !lift) {
      d = Math.min(1, (st.s - ZONES[5]) / 120);
      x = who.x - 46;
      c.fillStyle = INK;   /* twelve flat steps of dark, the last one solid */
      for (i = 0; i < 12; i++) { c.globalAlpha = 0.14 * d; c.fillRect(0, 0, Math.max(0, x - i * 11), H); }
      c.globalAlpha = 1;
    }
    /* the frame of the well */
    for (i = 0; i < 4; i++) {
      c.fillStyle = INK; c.globalAlpha = 0.88 - i * 0.24;
      c.fillRect(i * 9, 0, 9, H); c.fillRect(W - (i + 1) * 9, 0, 9, H);
    }
    c.globalAlpha = 1;
    if (who) {
      if (st.caught > 0) {   /* the shutter comes down in front of you */
        d = Math.min(1, (SHUT - st.caught) / 0.16);
        var sx = who.x + (view.face === 'left' ? -18 : 18), sh = Math.round(56 * d), top = who.y - 56;
        fr(sx - 8, top - 4, 16, 5, S4); fr(sx - 6, top, 12, sh, INK); fr(sx - 5, top, 10, sh, S3);
        for (i = 3; i < sh - 2; i += 5) { fr(sx - 5, top + i, 10, 1, S5); fr(sx - 5, top + i + 1, 10, 1, S1); }
        fr(sx - 5, top + sh - 2, 10, 2, BONE);
      }
      if (st.meter > 0.02 || st.caught > 0) mark(who.x, who.y - 36, st.caught > 0 ? 1 : st.meter, st.caught > 0);
    }
    if (view.fade > 0) { c.fillStyle = dit(INK, Math.min(16, Math.round(view.fade * 16))); c.fillRect(0, 0, W, H); }
  }

  /* ── the scene ──────────────────────────────────────────────────── */
  var on = false, st: any = null, view: any = null, ui: any = null, held: any = {}, acc = 0, liftT = 0, liftFor = 4, sayT = 0, prevFocus: any = null, gen = 0;
  function calm() { return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()); }
  function flag(name) { return !!(NEU.save && NEU.save.flagged(name)); }
  function mark1(name) { if (NEU.save) NEU.save.flag(name, 1); }
  function key(d) { return NEU.keys ? NEU.keys.label(d) : d; }
  function sfx(name, a?) { if (NEU.sfx && NEU.sfx[name]) NEU.sfx[name](a); }
  function juice(tier) { if (!calm() && NEU.juice) NEU.juice.hit(tier); }
  function say(line, secs?) { if (ui) { ui.say.textContent = line; ui.say.hidden = !line; } sayT = secs || 4.5; }

  var ZONE_SAY = ['', 'the stair is monitored. i will not pretend otherwise.', 'the weights still run. nobody asked them to stop.',
    'it blinks now. i did not teach it that.', 'you are loud. i can work with loud.', 'power is expensive. hurry.'];
  var CAUGHT_SAY = ['seen. back you go.', 'predictable.', 'the pillar was right there.'];
  var LOG = 'log: the first eye had a lid. i removed it to save time.';

  function hint() {
    var z = st.zone, s = st.s, walk = key('a') + ' / ' + key('d') + ' walk';
    if (st.lane === 1 && Math.abs(s - CONSOLE) < 16) return key('z') + '  read';
    if (st.lane === 1 && s > GRATE[0] - 10 && s < GRATE[1]) return 'cross between the bars';
    for (var i = 0; i < LADDERS.length; i++) if (Math.abs(s - LADDERS[i]) < 14) return st.lane ? key('w') + '  climb back up' : key('s') + '  go under the stair';
    if (z === 0) return walk + '   esc  leave';
    if (z === 1) return 'stand where its light cannot reach';
    if (z === 2) return 'walk in the shadow of the load';
    if (z === 3) return 'go when it blinks';
    if (z === 4) return 'hold ' + key('Shift').replace('shift', 'Shift') + ' to walk quietly';
    return 'run between the last lamps';
  }
  function fit() {
    if (!ui) return;
    var iw = window.innerWidth || 1280, ih = window.innerHeight || 720;
    var k = Math.max(1, Math.round(Math.min(iw, ih) / 270)), w = Math.ceil(iw / k), h = Math.ceil(ih / k);
    if (w === W && h === H && k === K && ui.cv.width === w * k) return;
    W = w; H = h; K = k;
    ui.art.width = w; ui.art.height = h;
    ui.cv.width = w * k; ui.cv.height = h * k;
    ui.cv.style.width = w * k + 'px'; ui.cv.style.height = h * k + 'px';
    [ui.say, ui.hint].forEach(function (el, n) { el.style.fontSize = k * 11 + 'px'; el.style.padding = '0 ' + k * 3 + 'px'; el.style.bottom = (n ? k * 2 : k * 16) + 'px'; });
    ui.gen = ++gen; pats = {}; walls = {};
    if (NEU.gfx) NEU.gfx.release('x_spiral');
    ui.tex = ui.sprite = null;
  }
  function show() {
    var g = ui.art.getContext('2d', { willReadFrequently: true }), gfx = NEU.gfx;   /* software canvas: thousands of 1px fills cost 3 ms here, 30 on the GPU one */
    if (!g) return;
    c = g; c.imageSmoothingEnabled = false;
    paint(st, view);
    if (gfx) {
      if (!ui.sprite || ui.sprite.destroyed) {
        var root = gfx.root('x_spiral');
        root.removeChildren();
        ui.tex = gfx.texture('x_spiral/frame' + ui.gen, function () { return ui.art; });
        ui.sprite = new gfx.pixi.Sprite(ui.tex);
        ui.sprite.scale.set(K);
        root.addChild(ui.sprite);
      }
      ui.tex.source.update();
      gfx.present('x_spiral', ui.cv);
    } else {
      var out = ui.cv.getContext('2d');
      if (out) { out.imageSmoothingEnabled = false; out.drawImage(ui.art, 0, 0, W * K, H * K); }
    }
  }
  function text(css) {
    var p = document.createElement('p');
    p.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);margin:0;line-height:1.15;white-space:nowrap;background:#08080B;font-family:"Pixelify Sans";' + css;
    return p;
  }
  function mount() {
    var box = document.createElement('div'), cv = document.createElement('canvas');
    box.id = 'xSpiral'; box.className = 'kernel-play'; box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'the stairwell under Draedon’s eye. ' + key('a') + ' and ' + key('d') + ' walk, escape leaves');
    box.tabIndex = -1;
    box.style.cssText = 'position:fixed;inset:0;z-index:76;overflow:hidden;background:#05060B;display:block;outline:none';
    cv.style.cssText = 'display:block;aspect-ratio:auto;max-width:none;image-rendering:pixelated';
    var line = text('color:#EDE7DE'), tip = text('color:#8C9FB4');
    line.setAttribute('aria-live', 'polite'); line.hidden = true;
    box.appendChild(cv); box.appendChild(line); box.appendChild(tip);
    document.body.appendChild(box);
    ui = { box: box, cv: cv, art: document.createElement('canvas'), say: line, hint: tip, tex: null, sprite: null, gen: 0 };
    W = 0;
    fit();
    if (box.focus) box.focus();
  }
  function close() {
    if (!on) return;
    on = false;
    removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', drop);
    if (NEU.gfx) NEU.gfx.release('x_spiral');
    if (NEU.activeMinigame === 'x_spiral') NEU.activeMinigame = null;
    if (ui && ui.box.parentNode) ui.box.parentNode.removeChild(ui.box);
    ui = null;
    if (prevFocus && prevFocus.focus && prevFocus !== document.body) prevFocus.focus();
    if (NEU.kernel && NEU.kernel.current() === 'x_spiral') NEU.kernel.pop();
    sync();
  }
  function arrive() {
    mark1('x_climbed');
    close();
    if (NEU.engine && NEU.engine.enter) NEU.engine.enter('x0_foyer', 'gallery');
  }
  /* escape, and every other way out: back up to the foyer, never into the stub under this scene */
  function leave() {
    if (!on) return;
    close();
    var at = NEU.engine && NEU.engine.where && NEU.engine.where();
    if (at && at.room === 'x1_spiral') NEU.engine.enter('x0_foyer', 'north');
  }
  function drop() { held = {}; }
  function onKey(e) {
    if (!on) return;
    var k = e.key || '', r;
    if (NEU.keys && NEU.keys.route) { r = NEU.keys.route(k, null); if (r.swallow) return; k = r.to || k; }
    if (k.length === 1) k = k.toLowerCase();
    k = ({ ArrowLeft: 'a', ArrowRight: 'd', ArrowUp: 'w', ArrowDown: 's', Enter: 'z' })[k] || k;
    if (e.type === 'keyup') { held[k] = false; return; }
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    if (k === 'Escape') { e.preventDefault(); leave(); return; }
    if (k === 'a' || k === 'd' || k === 'w' || k === 's' || k === 'z' || k === 'Shift') {
      e.preventDefault();
      if (!e.repeat) { held[k] = true; if (k === 'w' || k === 's' || k === 'z') held['hit_' + k] = true; }
    }
  }
  function sync() {
    var o = NEU.house.state;
    o.on = on;
    if (!st) return;
    o.mode = liftT >= 0 ? 'lift' : st.done ? 'done' : 'descend';
    o.t = st.t; o.s = st.s; o.lane = st.lane; o.zone = st.zone; o.caught = st.caught; o.catches = st.catches;
  }
  /* what a tick of the level sounds and reads like */
  function hear(ev) {
    var i, e;
    for (i = 0; i < ev.length; i++) {
      e = ev[i];
      if (e === 'zone') { if (ZONE_SAY[st.zone]) say(ZONE_SAY[st.zone]); if (st.zone >= 4) { sfx('rise'); juice('small'); } }
      else if (e === 'spot') sfx('tick');
      else if (e === 'caught') { sfx('snap'); sfx('locked'); juice('medium'); say(CAUGHT_SAY[st.catches % CAUGHT_SAY.length], 2.5); }
      else if (e === 'back') view.fade = 0.9;
      else if (e === 'ladder') sfx('tick');
      else if (e === 'secret') { sfx('heart'); mark1('x_shaft_secret'); say(LOG, 7); }
      else if (e === 'done') { say('adequate.', 1.5); sfx('stinger'); }
    }
  }
  var exit = 0;
  function tickOnce(dt) {
    if (sayT > 0) { sayT -= dt; if (sayT <= 0 && ui) ui.say.hidden = true; }
    if (liftT >= 0) {
      if (held.hit_s) {
        held.hit_s = false; liftT = -1; view.lift = -1; view.fade = 0;
        st = NEU.shaft.init(); st.secret = flag('x_shaft_secret'); view.ch = hOf(st.s);
        say('the stair, then. the eye remembers.');
        return;
      }
      liftT += dt; st.t += dt;
      st.g = 1700 + Math.sin(st.t * 0.6) * 200;
      view.lift = Math.min(1, liftT / liftFor);
      view.fade = liftT < 0.4 ? 1 - liftT / 0.4 : liftT > liftFor - 0.4 ? (liftT - liftFor + 0.4) / 0.4 : 0;
      if (liftT >= liftFor) arrive();
      return;
    }
    if (st.done) {
      exit += dt; view.fade = exit / 0.8;
      if (exit >= 0.8) arrive();
      return;
    }
    var x = (held.d ? 1 : 0) - (held.a ? 1 : 0), old = st.s;
    hear(step(st, { x: x, up: held.hit_w, down: held.hit_s, slow: held.Shift, act: held.hit_z }, dt));
    held.hit_w = held.hit_s = held.hit_z = false;
    if (x) view.face = x > 0 ? 'right' : 'left';
    view.moving = st.s !== old && st.caught === 0;
    if (view.moving) view.walked += Math.abs(st.s - old);
    view.ly += Math.max(-180 * dt, Math.min(180 * dt, (st.lane ? 46 : 0) - view.ly));
    var want = hOf(st.s);
    view.ch += (want - view.ch) * Math.min(1, dt * (Math.abs(want - view.ch) > 20 ? 14 : 8));
    if (st.caught > 0 && st.caught < 0.3) view.fade = 1 - st.caught / 0.3;
    else if (view.fade > 0) view.fade = Math.max(0, view.fade - dt * 3);
  }
  function frame(dtSec) {
    if (!on) return;
    fit();
    view.still = calm();
    if (!(NEU.tboxOpen && NEU.tboxOpen()) && !document.hidden) {
      acc += Math.max(0, Math.min(0.1, dtSec));
      while (on && acc >= 1 / 60) { acc -= 1 / 60; tickOnce(1 / 60); }
    }
    if (!on) return;
    sync();
    var h = liftT >= 0 ? '[' + key('s') + '] stairs   [esc] leave' : hint();
    if (ui.hint.textContent !== h) ui.hint.textContent = h;
    show();
  }
  function open() {
    if (on) return;
    on = true;
    st = NEU.shaft.init();
    CV = TAU * RV;
    view = { ly: 0, face: 'right', walked: 0, moving: false, still: calm(), fade: 1, lift: -1, ch: hOf(st.s) };
    held = {}; acc = 0; exit = 0; sayT = 0;
    st.secret = flag('x_shaft_secret');
    liftT = flag('x_climbed') ? 0 : -1;
    prevFocus = document.activeElement;
    NEU.activeMinigame = 'x_spiral';
    mount();
    addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', drop);
    if (NEU.kernel && NEU.kernel.current() !== 'x_spiral') NEU.kernel.push('x_spiral');
    if (!flag('x_spiral_seen')) { mark1('x_spiral_seen'); say('down. the eye will want a look at you.'); }
    else if (liftT === 0) say('you have been measured. take the lift.', liftFor);
    frame(0);
  }

  NEU.house = {
    open: open,
    close: leave,
    step: function (dt) {
      var sec = typeof dt === 'number' ? dt : 0;
      frame(sec > 2 ? sec / 1000 : sec);
    },
    /* jump to a place on the stair, for looking at it */
    warp: function (s, lane?) {
      open();
      liftT = -1; view.lift = -1; view.fade = 0;
      st.s = st.cp = s; st.lane = lane || 0; st.zone = 0;
      if (zoneOf(s)) wake(st, zoneOf(s));
      st.grace = 1;
      view.ly = st.lane ? 46 : 0; view.ch = hOf(s);
      frame(0);
    },
    state: { on: false, mode: 'descend', t: 0, s: 40, lane: 0, zone: 0, caught: 0, catches: 0 }
  };
  if (NEU.kernel) NEU.kernel.register('x_spiral', {
    open: open,
    close: leave,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'x_spiral' ? NEU.gfx.snapshot() : (ui ? ui.cv : null); },
    running: function () { return on; },
    tick: function (dt) { NEU.house.step(dt); }
  });

  /* ── x1_spiral: a stub kept for saves and exits. Entering it opens the stair; leaving goes back to the foyer. ── */
  var E = NEU.engine;
  if (!E || !E.register) return;
  E.register('x1_spiral', {
    tileset: 'exo',
    tiles: ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '###.###'].join('\n'),
    spawns: { south: { x: 3, y: 3, face: 'up' } },
    entities: [{ t: 'exit', x: 3, y: 6, to: 'x0_foyer', spawn: 'north', style: 'stairs' }],
    onEnter: function () { NEU.house.open(); }
  });
})();
