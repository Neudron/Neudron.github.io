(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var TILE = 16, STEP = 1 / 60, MAX_STEPS = 8, HW = 8, HH = 22, DEATH = 0.6, WIPE = 0.25;
  /* Celeste Player.cs x2 (Celeste tiles are 8 px, ours 16): numbers only, from .opencode/research/celeste-plat.md
     (Player.cs L5880-6205) and the plan's CrumblePlatform / Spikes / Spring / Input numbers. */
  var C = { maxFall: 320, grav: 1800, halfGrav: 80, fastFall: 480, fastAccel: 600, run: 180, runAccel: 2000, runReduce: 800,
    air: 0.65, coyote: 0.1, jump: -210, jumpH: 80, varJump: 0.2, upCorner: 8, dashUpCorner: 10, wallCheck: 6, superWallCheck: 10,
    wallForce: 0.16, wallH: 260, slideStart: 40, slideTime: 1.2, superH: 520, superWallV: -320, superWallH: 340, superWallVar: 0.25,
    dash: 480, endDash: 320, endUp: 0.75, dashTime: 0.15, dashCd: 0.2, refillCd: 0.1, dashCorner: 8, dashAttack: 0.3, jtNudge: 12,
    stamina: 110, climbUp: 45.45, climbStill: 10, climbJump: 27.5, climbUpV: -90, climbDownV: 160, climbSlip: 60, climbAccel: 1800,
    grabY: 0.2, hopY: -240, hopX: 200, hopForce: 0.2, boostTime: 0.2, climbNoMove: 0.1, buffer: 0.08, spring: -370, springVar: 0.2,
    duckX: 1.25, duckY: 0.5, slideMult: 1.2, pogo: -280, swing: 0.15, hurtInv: 1.0, kbX: 270, kbY: -210, dashI: 0.25,
    meleeCharge: 0.4, meleeFull: 1.0,
    flightSpeed: 300, flightAccel: 1800 };   /* free 8-way flight a boss level can switch on (P.setFlight): 5 px/frame, our constant */
  if (NEU.tune) NEU.tune.table('plat', C);
  var levels = {}, kinds: any = {}, current = null, live = false, paused = false, replaying = false;
  var canvas: any = document.getElementById('platCanvas'), overlay = document.getElementById('plat');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  var keys: any = {}, keyLatch = { jump: false, dash: false, melee: false }, accumulator = 0, simClock = 0, camera = { x: 0, y: 0 }, follow = { x: 0, y: 0 }, prevX = 0, prevY = 0, prevCamX = 0, prevCamY = 0, baked = null, afterimages = [], bakeCache = {};
  var reduced = redNow(), view = { w: 640, h: 360, scale: 1 }, area = { x0: 0, y0: 0, x1: 640, y1: 360 };
  var painters = [], padB = {}, sprCache = {}, lastDraw = 0, chunks = {}, chunkOrder = [], CHUNK = 32, LRU = 12;
  var ticked = true;   /* did the last step run the level tick? a frozen step (hit-stop, death, inventory) leaves foes where they were */
  var look = 0;   /* terraria camera: the eased facing look-ahead, px */
  var levelSlide = null;   /* D4: a 400 ms snapshot slide between mountain levels; holds the hero in place */
  /* P1-36: plat forgiveness per tier (Medium = 1, unchanged); cel.ts has its own constants, untouched. */
  function forgive() { return NEU.diff && NEU.diff.p ? NEU.diff.p('platForgive') : 1; }
  function redNow() {
    if (NEU.motion && NEU.motion.reduced) return NEU.motion.reduced();
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  var player = fresh();
  /* Debug hooks: NEU.settings.debug is off by default, so every emit is one
     guarded property read. Dash fires are throttled (first per 5 s, plus a
     count summary on close) because a good run fires hundreds. */
  var dashFires = 0, dashLogAt = -1e9, tierLogged = false, assistLogged = false;
  function dbg(msg) { if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('plat', msg); }
  function dbgT(why) { if (NEU.settings && NEU.settings.debug) NEU.settings.debug.transition(why); }
  function dashFired() {
    var t = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    dashFires++;
    if (t - dashLogAt < 5000) return;
    dashLogAt = t;
    dbg('dash fire #' + dashFires + ' d=' + Math.round(player.dashX * 100) / 100 + ',' + Math.round(player.dashY * 100) / 100);
  }

  function fresh() {
    return { x: 0, y: 0, vx: 0, vy: 0, face: 1, dashes: 1, onGround: false, st: 0, prev: {},
      stamina: C.stamina, dead: 0, wipe: 0, coyote: 0, jumpBuf: 0, dashBuf: 0, meleeBuf: 0, varJump: 0, varSpeed: 0,
      maxFall: C.maxFall, dashTime: 0, dashCd: 0, refillCd: 0, dashAttack: 0, dashX: 0, dashY: 0, duck: false,
      wallSlide: C.slideTime, slideDir: 0, wallBoost: 0, boostDir: 0, forceX: 0, forceDir: 0, climbNoMove: 0, lastClimb: 0,
      swing: 0, pogo: false, squash: 0, stretch: 0, walked: 0, hp: 0, inv: 0, hopWait: 0,
      meleeHold: 0, charging: false, chargeK: 0, swingPow: 1, swingDown: false, hitStop: 0, hurtFlash: 0, flying: false, hold: false };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sign(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function approach(v, target, delta) { return v < target ? Math.min(target, v + delta) : Math.max(target, v - delta); }
  function grid(text) { return String(text || '').split('\n').filter(function (r) { return r.length; }); }
  function level(id, def) {
    def = def || {};
    def.id = id; def.grid = def.rows || grid(def.tiles); def.h = def.grid.length;
    def.w = def.grid.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    def.entities = (def.entities || []).map(function (e, i) {
      var v: any = {}, k;
      for (k in e) if (Object.prototype.hasOwnProperty.call(e, k)) v[k] = e[k];
      v.id = v.id || id + ':' + v.t + ':' + v.x + ',' + v.y + ':' + i;
      v.t0 = 0; v.dead = false; v.solid = !!e.solid || v.t === 'zip' || v.t === 'crumble';
      return v;
    });
    levels[id] = def; return def;
  }
  function cell(x, y) {
    if (!current || y < 0 || y >= current.h || x < 0 || x >= current.w) return '#';
    if (current.broken && current.broken[x + ',' + y]) return '.';
    return (current.grid[y] || '')[x] || '.';
  }
  function solidCell(c) { return c === '#' || c === 'x' || (!!current.solid && current.solid.indexOf(c) >= 0); }
  function solidPoint(px, py) {
    var tx = Math.floor(px / TILE), ty = Math.floor(py / TILE), i, e;
    if (solidCell(cell(tx, ty))) return true;
    for (i = 0; i < current.solids.length; i++) { e = current.solids[i]; if (!e.dead && px >= e.x * TILE && px < (e.x + (e.w || 1)) * TILE && py >= e.y * TILE && py < (e.y + (e.h || 1)) * TILE) return true; }
    return false;
  }
  /* the hero box is HW*2 x HH (Celeste 8x11 x2), feet at y; '=' is a jumpthru, solid only to a body that was above it */
  function blocked(x, y, dy, oldBottom) {
    var x0 = Math.floor((x - HW) / TILE), x1 = Math.floor((x + HW - 0.01) / TILE);
    var y0 = Math.floor((y - HH) / TILE), y1 = Math.floor((y - 0.01) / TILE), tx, ty, c, i, e;
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++) {
      c = cell(tx, ty); if (solidCell(c) || (c === '=' && dy > 0 && oldBottom <= ty * TILE + 0.01)) return true;
    }
    for (i = 0; i < current.solids.length; i++) {
      e = current.solids[i];
      if (!e.dead && x + HW > e.x * TILE && x - HW < (e.x + (e.w || 1)) * TILE && y > e.y * TILE && y - HH < (e.y + (e.h || 1)) * TILE) return true;
    }
    return false;
  }
  function wallAt(dir, d) { return blocked(player.x + dir * d, player.y, 0, player.y); }
  function moveX(dx) {
    var s = dx > 0 ? 1 : -1, left = Math.abs(dx), st;
    while (left > 0) {
      st = Math.min(1, left);
      if (blocked(player.x + s * st, player.y, 0, player.y)) {
        if (!(player.st === 2 && player.vy === 0 && dashCorner(s))) { player.vx = 0; return true; }
        left -= 1; continue;
      }
      player.x += s * st; left -= st;
    }
    return false;
  }
  /* DashCornerCorrection: a level dash slides round a corner of up to 8 px */
  function dashCorner(s) {
    var i, j;
    for (i = 1; i <= C.dashCorner; i++) for (j = 1; j >= -1; j -= 2)
      if (!blocked(player.x + s, player.y + i * j, 0, player.y)) { player.y += i * j; player.x += s; return true; }
    return false;
  }
  function moveY(dy) {
    var s = dy > 0 ? 1 : -1, left = Math.abs(dy), st, i, n;
    while (left > 0) {
      st = Math.min(1, left);
      if (!blocked(player.x, player.y + s * st, s, player.y)) { player.y += s * st; left -= st; continue; }
      if (s < 0) {
        /* UpwardCornerCorrection: a head bump within 8 px of an edge (10 dashing) slides past it */
        n = player.st === 2 ? C.dashUpCorner : C.upCorner;
        for (i = 1; i <= n; i++) {
          if (player.vx <= 0.01 && !blocked(player.x - i, player.y - 1, -1, player.y)) { player.x -= i; break; }
          if (player.vx >= -0.01 && !blocked(player.x + i, player.y - 1, -1, player.y)) { player.x += i; break; }
        }
        if (i <= n) continue;
        player.varJump = 0;
      } else if (player.st === 2 && player.dashX && player.dashY > 0) {
        /* a down-diagonal dash into the floor turns level and ducks: the jump out of it is a hyper (wavedash) */
        player.dashX = sign(player.dashX); player.dashY = 0; player.vx *= C.slideMult; player.duck = true;
      }
      player.vy = 0; return true;
    }
    return false;
  }
  function refill() { player.dashes = 1; }
  function clearLatch() { keyLatch.jump = false; keyLatch.dash = false; keyLatch.melee = false; }
  function latchedInput() {
    if (!keyLatch.jump && !keyLatch.dash && !keyLatch.melee) return keys;
    var o: any = {}, k;
    for (k in keys) if (Object.prototype.hasOwnProperty.call(keys, k)) o[k] = keys[k];
    if (keyLatch.jump) o.jump = true;
    if (keyLatch.dash) o.dash = true;
    if (keyLatch.melee) o.melee = true;
    return o;
  }
  function die() {
    if (player.dead > 0) return;
    clearLatch();
    player.dead = current && current.quickRespawn ? 0.18 : DEATH; player.vx = 0; player.vy = 0; player.st = 0;
    dbg('death ' + (current && current.quickRespawn ? 'quick' : 'wipe') + ' hp=' + player.hp + (replaying ? ' replay' : ''));
    if (NEU.juice && NEU.juice.hit && !replaying) NEU.juice.hit('medium');
    if (NEU.sfx && NEU.sfx.hit && !replaying) NEU.sfx.hit(1);
  }
  /* kit HP: a level that sets hp counts hits; one without it dies on the first (the mountain) */
  function hurt(n, dir) {
    if (player.dead > 0 || player.inv > 0) return false;
    if (NEU.cheat && NEU.cheat.god) return false;
    if (!current || !current.hp) { die(); return true; }
    var frameMul = NEU.boss ? NEU.boss.iframes(1) : forgive();
    player.hp = Math.max(0, player.hp - (n || 1)); player.inv = C.hurtInv * frameMul; player.hurtFlash = 0.14;
    if (frameMul !== 1 && !tierLogged) { tierLogged = true; dbg('tier forgiveness iframes x' + Math.round(frameMul * 100) / 100); }
    player.vx = (dir || -player.face) * C.kbX; player.vy = C.kbY; player.st = 0; player.varJump = 0;
    if (NEU.juice && NEU.juice.hit && !replaying) { NEU.juice.hit('medium', { colour: '#FF5577', dx: player.vx, dy: player.vy }); if (NEU.juice.burst) NEU.juice.burst(player.x, player.y - HH / 2, 10, '#FF5577', 140); }
    if (NEU.sfx && NEU.sfx.hit && !replaying) NEU.sfx.hit(0.8);
    if (player.hp <= 0) die();
    return true;
  }
  function parseInput(input) {
    var out: any = {}, k, parts, i;
    if (typeof input === 'string') {
      parts = input.toLowerCase().split(/[ ,+]+/);
      for (i = 0; i < parts.length; i++) out[parts[i]] = true;
      out.left = out.left || out.a; out.right = out.right || out.d;
      out.up = out.up || out.w; out.down = out.down || out.s;
      out.jump = out.jump || out.space; out.grab = out.grab || out.shift;
    } else if (input) for (k in input) if (Object.prototype.hasOwnProperty.call(input, k)) out[k.toLowerCase()] = !!input[k];
    return out;
  }
  /* Spikes.cs: the hitbox is the 6 px band at the base, and it only hits a body moving into the points.
     Damage goes through hurt(): 1 hp, knockback away from the tile, hurtInv i-frames — never a free instakill. */
  function spikes() {
    var x0 = Math.floor((player.x - HW) / TILE), x1 = Math.floor((player.x + HW - 0.01) / TILE);
    var y0 = Math.floor((player.y - HH) / TILE), y1 = Math.floor((player.y - 0.01) / TILE), tx, ty, ch, bx, by, off;
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++) {
      ch = cell(tx, ty); bx = tx * TILE; by = ty * TILE;
      if ((ch === '^' && player.vy >= 0 && player.y > by + 10) || (ch === 'v' && player.vy <= 0 && player.y - HH < by + 6) ||
        (ch === '<' && player.vx >= 0 && player.x + HW > bx + 10) || (ch === '>' && player.vx <= 0 && player.x - HW < bx + 6)) {
        off = player.x - (bx + TILE / 2);
        return hurt(1, off ? sign(off) : -player.face);
      }
    }
    return false;
  }
  /* down + melee: the axe strikes 12 px under the feet and bounces off spikes and pogo orbs */
  function pogo() {
    var ty = Math.floor((player.y + 12) / TILE), tx0 = Math.floor((player.x - HW) / TILE), tx1 = Math.floor((player.x + HW - 0.01) / TILE), tx;
    for (tx = tx0; tx <= tx1; tx++) if (cell(tx, ty) === '^' || cell(tx, Math.floor(player.y / TILE)) === '^') { bounce(); return true; }
    return false;
  }
  function bounce() { player.vy = C.pogo; player.varJump = 0; player.pogo = true; player.st = 0; refill(); player.swing = 0; }
  function touchEntities(input, melee) {
    var i, e, ex, ey, dx, dy, kind;
    for (i = 0; i < current.entities.length; i++) {
      e = current.entities[i]; if (e.dead || e.celOwn || (e.t === 'refill' && e.t0 > 0)) continue;
      ex = (e.x + 0.5) * TILE; ey = (e.y + 1) * TILE;
      dx = Math.abs(player.x - ex); dy = Math.abs((player.y - HH / 2) - (ey - 8));
      if (dx > 22 || dy > (e.t === 'painting' ? 48 : 24)) continue;
      kind = kinds[e.t]; if (kind && kind.touch) kind.touch(e, input, melee, dx, dy);
    }
  }
  function jump(mx) {
    player.jumpBuf = 0; player.coyote = 0; player.varJump = C.varJump; player.wallSlide = C.slideTime; player.wallBoost = 0;
    player.dashAttack = 0; player.vx += C.jumpH * mx; player.vy = C.jump; player.varSpeed = player.vy; player.onGround = false;
    player.stretch = 0.12; player.st = 0;
  }
  function wallJump(dir, mx) {
    jump(0); if (mx) { player.forceDir = dir; player.forceX = C.wallForce; }
    player.vx = C.wallH * dir; player.face = dir;
  }
  function climbJump(mx) {
    if (!player.onGround) player.stamina -= C.climbJump;
    jump(mx); if (!mx) { player.boostDir = -player.face; player.wallBoost = C.boostTime; }
  }
  function superWallJump(dir) {
    jump(0); player.vx = C.superWallH * dir; player.vy = C.superWallV; player.varJump = C.superWallVar; player.varSpeed = player.vy; player.face = dir;
  }
  function superJump() {
    jump(0); player.vx = C.superH * player.face;
    if (player.duck) { player.vx *= C.duckX; player.vy *= C.duckY; player.varSpeed = player.vy; }
    player.duck = false;
  }
  function dashAttacking() { return player.dashAttack > 0; }
  function superWallAngle() { return Math.abs(player.dashX) <= 0.2 && player.dashY <= -0.75; }
  function wallJumpCheck(dir) { return wallAt(dir, dashAttacking() && superWallAngle() ? C.superWallCheck : C.wallCheck); }
  function wallJumps(input, mx) {
    var d;
    for (d = 1; d >= -1; d -= 2) if (wallJumpCheck(d)) {
      if (player.face === d && input.grab && player.stamina > 0) climbJump(mx);
      else if (dashAttacking() && superWallAngle()) superWallJump(-d);
      else wallJump(-d, mx);
      return true;
    }
    return false;
  }
  function canDash() { return player.dashBuf > 0 && player.dashes > 0 && player.dashCd <= 0; }
  function startDash(mx, my) {
    var dx = mx, dy = my, len, sx;
    if (!dx && !dy) dx = player.face;
    player.dashBuf = 0; player.dashes--; player.dashCd = C.dashCd; player.refillCd = C.refillCd; player.dashAttack = C.dashAttack;
    player.inv = Math.max(player.inv, C.dashI); /* dash i-frames: 250 ms, the 150 ms dash plus a 100 ms tail */
    len = Math.sqrt(dx * dx + dy * dy); player.dashX = dx / len; player.dashY = dy / len;
    sx = player.dashX * C.dash;
    if (sign(player.vx) === sign(sx) && Math.abs(player.vx) > Math.abs(sx)) sx = player.vx;
    player.vx = sx; player.vy = player.dashY * C.dash; player.duck = false;
    if (player.onGround && dx && dy > 0) { player.dashX = sign(dx); player.dashY = 0; player.vy = 0; player.vx *= C.slideMult; player.duck = true; }
    if (dx) player.face = sign(dx);
    player.dashTime = C.dashTime; player.st = 2; player.varJump = 0;
    dashFired();
  }
  function slipCheck() {
    var px = player.face > 0 ? player.x + HW : player.x - HW - 1, py = player.y - HH + 8;
    return !solidPoint(px, py) && !solidPoint(px, py - 8);
  }
  /* ClimbHop: up and over the ledge; while the wall still blocks the side, the push waits (hopWaitX) */
  function climbHop() {
    if (wallAt(player.face, 1)) player.hopWait = player.face; else player.vx = player.face * C.hopX;
    player.vy = Math.min(player.vy, C.hopY); player.forceDir = 0; player.forceX = C.hopForce; player.st = 0;
  }
  function toClimb() {
    var i;
    player.st = 1; player.vx = 0; player.vy *= C.grabY; player.wallSlide = C.slideTime; player.climbNoMove = C.climbNoMove;
    player.wallBoost = 0; player.lastClimb = 0;
    for (i = 0; i < 4 && !wallAt(player.face, 1); i++) player.x += player.face;
  }
  /* Room-authored wind: no RNG and no force during dash/cutscene frames.
     Cycles are anchored to the room simulation clock, so retry starts on the same gust. */
  function windNow() {
    var w = current && current.wind, period, phase, duty, edge, gain = 1;
    if (!w) return { x: 0, y: 0, active: false };
    period = Number(w.period) || 0;
    if (period > 0) {
      phase = ((((simClock + (Number(w.phase) || 0)) % period) + period) % period) / period;
      duty = clamp(w.duty == null ? 0.7 : Number(w.duty), 0, 1);
      if (phase >= duty || duty <= 0) gain = 0;
      else {
        edge = Math.min(0.12, duty / 3);
        gain = edge ? Math.min(1, phase / edge, (duty - phase) / edge) : 1;
      }
    }
    return { x: (Number(w.x) || 0) * gain, y: (Number(w.y) || 0) * gain, active: gain > 0 };
  }
  function normal(dt, input, mx, my) {
    var mult, max, wind;
    if (player.hopWait) {
      if (sign(player.vx) === -player.hopWait || player.vy > 0) player.hopWait = 0;
      else if (!wallAt(player.hopWait, 1)) { player.vx = player.hopWait * C.hopX; player.hopWait = 0; }
    }
    if (mx) player.face = mx;
    if (input.grab && player.stamina > 0 && player.vy >= 0 && sign(player.vx) !== -player.face && wallAt(player.face, 4)) { toClimb(); return; }
    if (canDash()) { startDash(mx, my); return; }
    mult = player.onGround ? 1 : C.air;
    if (Math.abs(player.vx) > C.run && sign(player.vx) === mx) player.vx = approach(player.vx, C.run * mx, C.runReduce * mult * dt);
    else player.vx = approach(player.vx, C.run * mx, C.runAccel * mult * dt);
    player.maxFall = approach(player.maxFall, my === 1 && player.vy >= C.maxFall ? C.fastFall : C.maxFall, C.fastAccel * dt);
    if (!player.onGround) {
      max = player.maxFall;
      if ((mx === player.face || (!mx && input.grab)) && my !== 1 && player.vy >= 0 && player.wallSlide > 0 && wallAt(player.face, 1)) {
        player.slideDir = player.face; max = C.maxFall + (C.slideStart - C.maxFall) * (player.wallSlide / C.slideTime);
      }
      player.vy = approach(player.vy, max, C.grav * (Math.abs(player.vy) < C.halfGrav && input.jump ? 0.5 : 1) * dt);
    }
    if (player.varJump > 0) { if (input.jump) player.vy = Math.min(player.vy, player.varSpeed); else player.varJump = 0; }
    if (!player.onGround && current.wind) {
      wind = windNow();
      /* Preserve deliberate hyper/dash momentum instead of clamping existing high speed. */
      player.vx += wind.x * dt;
      player.vy = clamp(player.vy + wind.y * dt, -C.fastFall, C.fastFall);
    }
    if (player.jumpBuf > 0) { if (player.coyote > 0) jump(mx); else wallJumps(input, mx); }
  }
  /* a boss level's free flight: 8-way, no gravity, the dash still works and refills in the air */
  function flight(dt, input, mx, my) {
    var tx = mx * C.flightSpeed, ty = my * C.flightSpeed, a = C.flightAccel * dt;
    if (mx) player.face = mx;
    if (player.dashes < 1 && player.dashCd <= 0) player.dashes = 1;
    if (canDash()) { startDash(mx, my); return; }
    if (mx && my) { tx *= 0.7071; ty *= 0.7071; }
    player.vx = approach(player.vx, tx, a); player.vy = approach(player.vy, ty, a);
    player.onGround = false; player.varJump = 0;
  }
  function climb(dt, input, mx, my) {
    var target = 0, slip = false;
    player.climbNoMove -= dt;
    if (player.jumpBuf > 0) { if (mx === -player.face) wallJump(-player.face, mx); else climbJump(mx); return; }
    if (canDash()) { startDash(mx, my); return; }
    if (!input.grab) { player.st = 0; return; }
    if (!wallAt(player.face, 1)) { if (player.vy < 0) climbHop(); player.st = 0; return; }
    if (player.climbNoMove <= 0) {
      if (my === -1) {
        target = C.climbUpV;
        if (blocked(player.x, player.y - 1, -1, player.y)) { if (player.vy < 0) player.vy = 0; target = 0; slip = true; }
        else if (slipCheck()) { climbHop(); return; }
      } else if (my === 1) { target = C.climbDownV; if (player.onGround) { if (player.vy > 0) player.vy = 0; target = 0; } }
      else slip = true;
    } else slip = true;
    player.lastClimb = sign(target);
    if (slip && slipCheck()) target = C.climbSlip;
    player.vy = approach(player.vy, target, C.climbAccel * dt);
    if (my !== 1 && player.vy > 0 && !blocked(player.x + player.face, player.y + 1, 0, player.y)) player.vy = 0;
    if (player.climbNoMove <= 0) player.stamina -= (player.lastClimb === -1 ? C.climbUp : player.lastClimb === 0 ? C.climbStill : 0) * dt;
    if (player.stamina <= 0) player.st = 0;
  }
  function dashing(dt, input, mx) {
    var x0, x1, tx, ty, top;
    if (!reduced && !replaying) { afterimages.push({ x: player.x, y: player.y, t: 0.12 }); while (afterimages.length > 3) afterimages.shift(); }
    if (player.dashY === 0) {
      /* DashHJumpThruNudge: a level dash with feet up to 12 px inside a jumpthru pops on top of it */
      ty = Math.floor((player.y - 0.01) / TILE); top = ty * TILE; x0 = Math.floor((player.x - HW) / TILE); x1 = Math.floor((player.x + HW - 0.01) / TILE);
      for (tx = x0; tx <= x1; tx++) if (cell(tx, ty) === '=' && player.y - top <= C.jtNudge && player.y > top) { player.y = top; break; }
      if (player.jumpBuf > 0 && player.coyote > 0) { superJump(); return; }
    }
    if (player.jumpBuf > 0 && wallJumps(input, mx)) return;
    player.dashTime -= dt;
    if (player.dashTime > 1e-6) return;
    player.dashTime = 0; player.st = 0;
    if (player.dashY <= 0) { player.vx = player.dashX * C.endDash; player.vy = player.dashY * C.endDash; }
    if (player.vy < 0) player.vy *= C.endUp;
  }
  /* one swing entry point: armed timer + level hook + juice/sfx. charged = the full-hold payoff */
  function doSwing(down, charged) {
    var hits;
    player.swing = C.swing; player.swingPow = charged ? 2 : 1; player.swingDown = !!down;
    hits = current && current.swing ? current.swing(player, down, charged) : 0;
    if (NEU.sfx && !replaying) { if (charged && NEU.sfx.snap) NEU.sfx.snap(); else if (NEU.sfx.whoosh) NEU.sfx.whoosh(); }
    if (hits > 0 && !replaying) {
      player.hitStop = (NEU.settings && NEU.settings.hitstop) ? 0 : (charged ? 0.09 : 0.045) * (reduced ? 0.33 : 1);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit(charged ? 'medium' : 'small', { dx: player.face, dy: 0 });
      if (NEU.juice && NEU.juice.burst) NEU.juice.burst(player.x + player.face * 22, player.y - 12, charged ? 16 : 8, charged ? '#FFD36A' : '#FFF0A6', charged ? 180 : 120);
      if (NEU.sfx && NEU.sfx.hit) NEU.sfx.hit(charged ? 0.9 : 0.45);
    }
  }
  function breakBlocks() {
    var x0 = Math.floor((player.x + player.vx * STEP - HW) / TILE), x1 = Math.floor((player.x + player.vx * STEP + HW) / TILE);
    var y0 = Math.floor((player.y + player.vy * STEP - HH) / TILE), y1 = Math.floor((player.y + player.vy * STEP - 1) / TILE), tx, ty, broke = false;
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++)
      if (cell(tx, ty) === 'x') { if (!current.broken) current.broken = {}; current.broken[tx + ',' + ty] = true; broke = true; dropChunk(tx, ty); if (cel) NEU.cel.setCell(tx, ty, ''); }
    if (broke && !current.chunked) { delete bakeCache[current.id]; if (!replaying && NEU.gfx) pixiRelease('plat/room/baked/' + current.id); bake(); }
  }
  function step(dt, raw) {
    var input: any = parseInput(raw), prev: any = player.prev, mx, my, i, e, cl = !!cel;
    ticked = false;
    if (!current || current.exited) return getState();
    /* D4: during the level slide the hero is held in place — a Celeste-style
       screen change, not a physics step with the new room already live. */
    if (levelSlide) {
      if (!NEU.engineTrans || !NEU.engineTrans.active) levelSlide = null;
      else { player.vx = 0; player.vy = 0; keys = {}; clearLatch(); return getState(); }
    }
    if (NEU.inv && NEU.inv.isOpen()) { keys = {}; clearLatch(); player.prev = {}; return getState(); }
    dt = clamp(Number(dt) || STEP, 0, 0.1);
    prevX = player.x; prevY = player.y; prevCamX = camera.x; prevCamY = camera.y;
    /* melee hit-stop: a short sim freeze in game time (unlike juice's real-clock freeze,
       this stays deterministic for fixed-step tests and replays) */
    if (player.hitStop > 0) { prevX = player.x; prevY = player.y; prevCamX = camera.x; prevCamY = camera.y; player.hitStop = Math.max(0, player.hitStop - dt); return getState(); }
    simClock += dt;
    player.prev = input;
    if (player.wipe > 0) player.wipe = Math.max(0, player.wipe - dt);
    if (player.dead > 0) {
      player.dead = Math.max(0, player.dead - dt);
      if (!player.dead) { if (!replaying && current.onDeath && current.onDeath() !== false) return getState(); respawn(); }
      return getState();
    }
    if (player.hold) input = {};   /* a level's soul section holds the hero where he stands: no walking, swinging or dashing underneath it */
    player.jumpBuf = input.jump && !prev.jump ? C.buffer * forgive() : Math.max(0, player.jumpBuf - dt);
    player.dashBuf = input.dash && !prev.dash ? C.buffer * forgive() : Math.max(0, player.dashBuf - dt);
    player.meleeBuf = input.melee && !prev.melee ? C.buffer * forgive() : Math.max(0, player.meleeBuf - dt);
    player.dashCd = Math.max(0, player.dashCd - dt); player.dashAttack = Math.max(0, player.dashAttack - dt);
    player.inv = Math.max(0, player.inv - dt); player.swing = Math.max(0, player.swing - dt);
    if (player.slideDir) { player.wallSlide = Math.max(0, player.wallSlide - dt); player.slideDir = 0; }
    if (!cl) {
    player.onGround = player.vy >= 0 && blocked(player.x, player.y + 1, 1, player.y);
    if (player.onGround) { player.stamina = C.stamina; player.wallSlide = C.slideTime; player.coyote = C.coyote * forgive(); player.pogo = false; }
    else player.coyote = Math.max(0, player.coyote - dt);
    if (player.refillCd > 0) player.refillCd -= dt; else if (player.onGround) refill();
    if (player.varJump > 0) player.varJump = Math.max(0, player.varJump - dt);
    }
    mx = (input.right ? 1 : 0) - (input.left ? 1 : 0); my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (!cl && player.forceX > 0) { player.forceX -= dt; mx = player.forceDir; }
    if (!cl && player.wallBoost > 0) {
      player.wallBoost -= dt;
      if (mx && mx === player.boostDir) { player.vx = C.wallH * mx; player.stamina += C.climbJump; player.wallBoost = 0; }
    }
    /* melee charge: a held melee key builds toward a charged release swing */
    var meleeUp = prev.melee && !input.melee, wasHold = player.meleeHold;
    if (input.melee && current.swing) { if (!prev.melee) player.meleeHold = 0; player.meleeHold += dt; }
    else player.meleeHold = 0;
    player.charging = !!current.swing && player.meleeHold > C.meleeCharge;
    player.chargeK = player.charging ? clamp((player.meleeHold - C.meleeCharge) / (C.meleeFull - C.meleeCharge), 0, 1) : 0;
    if (meleeUp && wasHold >= C.meleeFull && current.swing) doSwing(my === 1, true);
    if (player.meleeBuf > 0 && player.swing <= 0) { player.meleeBuf = 0; doSwing(my === 1, false); }
    if (player.hold) { player.vx = player.vy = 0; player.st = 0; }
    else if (cl) { if (player.st === 2) breakBlocks(); celMove(dt, input); }
    else if (player.st === 1) climb(dt, input, mx, my);
    else if (player.st === 2) dashing(dt, input, mx);
    else if (player.flying) flight(dt, input, mx, my);
    else normal(dt, input, mx, my);
    if (!cl) {
    if (player.st === 2) breakBlocks();
    i = player.vy > 0; moveX(player.vx * dt);
    if (moveY(player.vy * dt) && i && player.vy === 0) player.squash = 0.12;
    }
    if (player.swing > 0 && my === 1 && player.vy >= 0 && !player.onGround && pogo()) {}
    else spikes();
    if (NEU.dungeon) NEU.dungeon._liftLock = false;
    touchEntities(input, player.swing === C.swing);
    for (i = 0; i < current.entities.length; i++) { e = current.entities[i]; if (kinds[e.t] && kinds[e.t].tick && !e.celOwn) kinds[e.t].tick(e, dt); }
    if (current.tick) current.tick(dt);
    ticked = true;
    if (player.x < -24 || player.y > current.h * TILE + 64) die();
    player.squash = Math.max(0, player.squash - dt); player.stretch = Math.max(0, player.stretch - dt); player.hurtFlash = Math.max(0, player.hurtFlash - dt);
    if (player.onGround && Math.abs(player.vx) > 8) player.walked += Math.abs(player.vx) * dt;
    for (i = afterimages.length - 1; i >= 0; i--) { afterimages[i].t -= dt; if (afterimages[i].t <= 0) afterimages.splice(i, 1); }
    placeCamera(reduced ? -2 : (current.view === 'terraria' && (Math.abs(player.x - prevX) > 48 || Math.abs(player.y - prevY) > 48) ? -1 : dt));
    return getState();
  }
  /* CEL HOST: a level with cel:true moves the hero on NEU.cel (js/core/cel.js, the frame-exact Celeste kernel the cel.html route plays);
     plat keeps hearts, foes, the kit, the camera and the paint. One plat tile is one 8 px cel tile, plat px = 2 x cel px, hero 16x22 = 8x11. */
  /* plat entities the cel kernel owns outright: it draws, collides and runs them (the cel.html assets); plat skips them */
  var CELKIND = {
    refill: function (e) { return { t: 'refill', x: e.x * 8 + 4, y: e.y * 8 + 4 }; },
    spring: function (e) { return { t: 'spring', o: 'F', use: true, x: e.x * 8 + 4, y: e.y * 8 + 8 }; },
    dgncrumb: function (e) { return { t: 'crumble', x: e.x * 8, y: e.y * 8, w: 8, h: 8 }; },
    chainplat: function (e) {
      var sw = (e.sw || 2) * 8;
      return { t: 'movingPlatform', x: e.ax * 8 - sw - 4, y: e.ay * 8, nx: e.ax * 8 + sw - 4, ny: e.ay * 8, w: 16, h: 8,
        spd: Math.max(8, Math.round(16 * (e.sw || 2) * (e.spd || 1.5) / Math.PI)), at0: 0.5 + 0.49 * Math.sin(e.phase || 0) };
    }
  };
  var cel = null;   /* { map, puppets: [{ e, c }], sync: {x,y,vx,vy,dashes} } while a cel level runs */
  function celMap() {
    var rows = [], ents = [], x, y, r, ch, i, e, pu = [], k;
    for (y = 0; y < current.h; y++) {
      r = '';
      for (x = 0; x < current.w; x++) { ch = cell(x, y); r += solidCell(ch) ? 'A' : '0'; if (ch === '=') ents.push({ t: 'jumpThru', x: x * 8, y: y * 8, w: 8 }); }
      rows.push(r);
    }
    for (i = 0; i < current.entities.length; i++) {
      e = current.entities[i];
      if (CELKIND[e.t] && !e.dead) { e.celOwn = true; e.solid = false; ents.push(CELKIND[e.t](e)); continue; }
      if (e.solid && !e.celOwn) { pu.push({ e: e }); ents.push({ t: 'puppet', x: e.x * 8, y: e.y * 8, w: (e.w || 1) * 8, h: (e.h || 1) * 8, pid: pu.length - 1 }); } }
    for (i = 0; i < (current.celEnts || []).length; i++) { e = {}; for (k in current.celEnts[i]) e[k] = current.celEnts[i][k]; ents.push(e); }
    return { map: { id: 'plat:' + current.id, rooms: [{ name: 'plat', x: 0, y: 0, w: current.w * 8, h: current.h * 8, fg: rows, bg: [], dark: false, down: false,
      spawns: [[(current.spawn.x + 0.5) * 8, (current.spawn.y + 1) * 8]], ents: ents, trig: [] }] }, puppets: pu };
  }
  function celBoot() {
    var m = celMap();
    current.solids = current.entities.filter(function (e) { return e.solid; });
    celAttach(m);
  }
  /* start the kernel on a built map and keep the hero's speed and charge (a carried dash from open opts.carry, or a replay handing the live level back) */
  function celAttach(m) {
    var C_ = NEU.cel, i, j, v = { sx: player.vx / 2, sy: player.vy / 2, dashes: player.dashes };
    C_.start(m.map, { intro: false }); C_.put(v);
    for (i = 0; i < C_.ents.length; i++) if (C_.ents[i].t === 'puppet') m.puppets[C_.ents[i].pid].c = C_.ents[i];
    cel = { map: m.map, puppets: m.puppets, sync: null };
    for (j = 0; j < m.puppets.length; j++) m.puppets[j].c.coll = !m.puppets[j].e.dead;
    celPull();
  }
  function celPull() {
    var cp = NEU.cel.player, was = player.onGround, S = NEU.cel.STATES;
    player.x = cp.x * 2; player.y = cp.y * 2; player.vx = cp.sx * 2; player.vy = cp.sy * 2; player.face = cp.facing;
    player.onGround = !!cp.onGround; player.dashes = cp.dashes; player.stamina = cp.stamina;
    player.st = cp.st === S.DASH ? 2 : cp.st === S.CLIMB ? 1 : 0; player.duck = cp.hb[1] < 11;
    if (player.onGround && !was && player.vy === 0) player.squash = 0.12;
    if (was && cel.sync && cel.sync.vy >= 0 && player.vy < 0) player.stretch = 0.12;   /* a jump, a spring, a wall kick: the take-off pose */
    cel.sync = { x: player.x, y: player.y, vx: player.vx, vy: player.vy, dashes: player.dashes, face: player.face };
  }
  function celMove(dt, input) {
    var C_ = NEU.cel, s = cel.sync, i, pu, o: any = {}, any = false, st0 = player.st, d0 = player.dashes;
    if (player.x !== s.x) { o.x = player.x / 2; any = true; }
    if (player.y !== s.y) { o.y = player.y / 2; any = true; }
    if (player.vx !== s.vx) { o.sx = player.vx / 2; o.free = true; any = true; }
    if (player.vy !== s.vy) { o.sy = player.vy / 2; o.free = true; any = true; }
    if (player.dashes !== s.dashes) { o.dashes = player.dashes; any = true; }
    if (player.face !== s.face) { o.facing = player.face; any = true; }
    if (any) C_.put(o);
    for (i = 0; i < cel.puppets.length; i++) { pu = cel.puppets[i]; if (pu.e.dead) pu.c.coll = false; else { pu.c.w = (pu.e.w || 1) * 8; pu.c.h = (pu.e.h || 1) * 8; C_.puppetTo(pu.c, pu.e.x * 8, pu.e.y * 8); } }
    C_.step({ L: input.left, R: input.right, U: input.up, D: input.down, J: input.jump, X: input.dash, G: input.grab });
    celPull();
    if (player.st === 2 && (st0 !== 2 || player.dashes < d0)) player.inv = Math.max(player.inv, C.dashI);   /* the dash protects here as it does in startDash */
    if (C_.player.dead && !player.dead) die();
  }
  function getState() { return { x: player.x, y: player.y, vx: player.vx, vy: player.vy, face: player.face, st: player.st,
    dashes: player.dashes, onGround: player.onGround, stamina: player.stamina, dead: player.dead > 0, hp: player.hp, inv: player.inv > 0,
    swing: player.swing > 0, charging: !!player.charging, chargeK: player.chargeK }; }
  /* Only opted-in rooms reset interactive entities. Other acts retain their
     original death behavior (including coin/quest state), avoiding regressions. */
  function respawn() {
    var source, checkpoint, i, hadBroken;
    dbg('respawn ' + (current.quickRespawn ? 'quick' : 'wipe') + ' ' + current.id + ' @' + current.spawn.x + ',' + current.spawn.y);
    if (current.resetOnDeath) {
      source = levels[current.id];
      checkpoint = current.spawn;
      hadBroken = !!current.broken;
      current.entities = source.entities.map(function (e) { return Object.assign({}, e); });
      current.solids = current.entities.filter(function (e) { return e.solid; });
      current.broken = {};
      for (i = 0; i < current.entities.length; i++) if (current.entities[i].t === 'checkpoint') {
        current.entities[i].active = checkpoint.x === current.entities[i].x && checkpoint.y === current.entities[i].y - 1;
      }
      if (hadBroken) {
        if (current.chunked) { chunks = {}; chunkOrder = []; if (!replaying && NEU.gfx) pixiRelease('plat/room/chunk'); }
        else { delete bakeCache[current.id]; if (!replaying && NEU.gfx) pixiRelease('plat/room/baked/' + current.id); bake(); bakeCache[current.id] = baked; }
      }
      player = fresh();
    }
    player.x = (current.spawn.x + 0.5) * TILE; player.y = (current.spawn.y + 1) * TILE;
    player.vx = 0; player.vy = 0; player.onGround = false;
    player.dashes = 1; player.st = 0; player.hp = current.hp || 0;
    player.wipe = current.quickRespawn ? 0.07 : WIPE;
    simClock = 0;
    if (current.cel && NEU.cel) celBoot();
    if (current.onRespawn) current.onRespawn();
    if (current.cameraMode === 'mountain' || current.cameraMode === 'static' || current.tileset === 'dungeon') placeCamera(-1);
  }
  function bake() {
    if (!current || !document.createElement) return;
    var tall = (padB[current.tileset] | 0), c, x, y, ch, px, py, i, done = false;
    api._baking = true;
    baked = document.createElement('canvas');
    (baked as any).__neuStatic = true;
    api._baking = false;
    baked.width = current.w * TILE; baked.height = current.h * TILE + tall;
    c = baked.getContext('2d'); if (!c) return;
    c.imageSmoothingEnabled = false;
    if (c.clearRect) c.clearRect(0, 0, baked.width, baked.height);
    for (i = 0; i < painters.length && !done; i++) done = !!painters[i](c, current);
    if (done) return;
    var colors = ['#181725', '#51455c', '#b892ff'];
    c.fillStyle = colors[0]; c.fillRect(0, 0, baked.width, baked.height);
    for (y = 0; y < current.h; y++) for (x = 0; x < current.w; x++) {
      ch = cell(x, y); px = x * TILE; py = y * TILE;
      if (ch === '#' || ch === 'x') { c.fillStyle = ch === 'x' ? '#9a4263' : colors[1]; c.fillRect(px, py, TILE, TILE); c.fillStyle = colors[2]; c.fillRect(px, py, TILE, 2); }
      else if (ch === '=') { c.fillStyle = colors[2]; c.fillRect(px, py, TILE, 3); }
      else if (ch === '^' || ch === 'v' || ch === '<' || ch === '>') spikeTile(c, px, py, ch);
    }
  }
  function spikeTile(c, px, py, ch) {
    var body = '#FF5577', tip = '#FFD0DC';
    if (ch === '^') { fr(c, px + 7, py + 2, 2, 4, tip); fr(c, px + 4, py + 6, 8, 4, body); fr(c, px + 2, py + 10, 12, 6, body); }
    else if (ch === 'v') { fr(c, px + 2, py, 12, 6, body); fr(c, px + 4, py + 6, 8, 4, body); fr(c, px + 7, py + 10, 2, 4, tip); }
    else if (ch === '<') { fr(c, px + 2, py + 7, 4, 2, tip); fr(c, px + 6, py + 4, 4, 8, body); fr(c, px + 10, py + 2, 6, 12, body); }
    else { fr(c, px, py + 2, 6, 12, body); fr(c, px + 6, py + 4, 4, 8, body); fr(c, px + 10, py + 7, 4, 2, tip); }
  }
  /* big levels bake lazily in 32x32-tile chunks (512 px), kept in a 12-chunk LRU; painters get the tile rect */
  function chunk(cx, cy) {
    var k = current.id + ':' + cx + ',' + cy, cv = chunks[k], g, i, n = chunkOrder.indexOf(k);
    if (cv) { chunkOrder.splice(n, 1); chunkOrder.push(k); return cv; }
    cv = mk(CHUNK * TILE, CHUNK * TILE); (cv as any).__neuStatic = true; g = cv.getContext && cv.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false; g.translate(-cx * CHUNK * TILE, -cy * CHUNK * TILE);
      for (i = 0; i < painters.length; i++) if (painters[i](g, current, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK)) break;
    }
    chunks[k] = cv; chunkOrder.push(k);
    while (chunkOrder.length > LRU) {
      var evicted = chunkOrder.shift();
      delete chunks[evicted];
      if (!replaying && NEU.gfx) NEU.gfx.release('plat/room/chunk/' + evicted);
    }
    return cv;
  }
  function dropChunk(tx, ty) {
    var k, i, cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), dx, dy;
    for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
      k = current.id + ':' + (cx + dx) + ',' + (cy + dy); i = chunkOrder.indexOf(k);
      if (i >= 0 && (Math.floor((tx + dx) / CHUNK) !== cx || Math.floor((ty + dy) / CHUNK) !== cy || (!dx && !dy))) {
        chunkOrder.splice(i, 1); delete chunks[k];
        if (!replaying && NEU.gfx) pixiRelease('plat/room/chunk/' + k);
      }
    }
  }
  /* a stepped steel spike pair in any of four directions; pal = { ink, dark, mid, light, tip, base } */
  var STEEL = { ink: '#12081E', dark: '#5A6470', mid: '#9AA0A8', light: '#E4E4EC', tip: '#FFFFFF', base: '#3A4048' };
  function spikeShape(c, px, py, ch, pal) {
    var q = pal || STEEL, W = [2, 2, 2, 4, 4, 4, 6, 6, 6, 8, 8, 8], k, n, cx, wd, v, u;
    function R(uu, vv, ww, hh, col) {
      c.fillStyle = col;
      if (ch === '^') c.fillRect(px + uu, py + vv, ww, hh);
      else if (ch === 'v') c.fillRect(px + uu, py + 16 - vv - hh, ww, hh);
      else if (ch === '<') c.fillRect(px + vv, py + uu, hh, ww);
      else c.fillRect(px + 16 - vv - hh, py + uu, hh, ww);
    }
    R(0, 13, 16, 3, q.ink); R(1, 13, 14, 2, q.dark); R(1, 13, 14, 1, q.mid);
    for (n = 0; n < 2; n++) {
      cx = 4 + n * 8;
      for (k = 0; k < 12; k++) { wd = W[k]; u = cx - (wd >> 1); v = 2 + k; R(u - 1, v, wd + 2, 1, q.ink); }
      for (k = 0; k < 12; k++) {
        wd = W[k]; u = cx - (wd >> 1); v = 2 + k;
        R(u, v, wd, 1, q.mid); R(u, v, Math.max(1, wd >> 1), 1, q.light); R(u + wd - 1, v, 1, 1, q.dark);
      }
      R(cx - 1, 2, 1, 1, q.tip);
    }
  }
  /* Terraria camera. dt -1 = hard cut (open, teleport, respawn: look-ahead resets to the facing); dt -2 = locked follow
     (reduced motion: no easing, the look-ahead stays where the last cut put it, so a turn never jumps the view).
     Horizontal: the facing look-ahead eases (no 48 px flip) and a speed lead cancels the follow lag (steady lag = v / K).
     Vertical: a deadzone while airborne (a jump or hop never moves the view), a slow recentre once grounded, a small lead when falling fast.
     Fixed-step only: foe AI gates on the camera, so it must not depend on the frame rate. */
  var CAM_K = 9.75, CAM_LOOK = 24, CAM_LEAD = 56;
  /* camBox(hero): a level may keep the view inside the room he is in: { x0, y0, x1, y1 } in world px (a room smaller than the view stands in its middle), free: true = follow
     without a box, CAM_LEAD ahead of a fall. The same object = the same room; a new one eases in over 24 steps while he keeps playing */
  var boxNow = null, boxAge = 0, boxDX = 0, boxDY = 0, BOX_T = 24 / 60;
  function boxed(v, a, b, size) { return b - a <= size ? (a + b - size) / 2 : clamp(v, a, b - size); }
  function placeBoxed(dt, worldW, worldH) {
    var b = current.camBox(player), cut = dt < 0 || !boxNow, moved = b !== boxNow, kx, ky, tx, ty, e, dz = view.h * 0.08, fall = player.vy > 60, k, wasX = camera.x, wasY = camera.y;
    if (cut) boxAge = 1;
    if (dt === -1 || !boxNow) look = player.face * CAM_LOOK;
    else if (!cut) look += (player.face * CAM_LOOK - look) * (1 - Math.exp(-5 * dt));
    tx = player.x + look + (cut ? 0 : clamp(player.vx / CAM_K, -CAM_LEAD, CAM_LEAD)) - view.w / 2;
    ty = player.y - HH - view.h / 2 + (cut || !fall ? 0 : b.free ? CAM_LEAD * Math.min(1, player.vy / 320) + player.vy / CAM_K : clamp((player.vy - 300) * 0.2, 0, 40));
    if (!b.free) {
      tx = boxed(tx, b.x0, b.x1, view.w); ty = boxed(ty, b.y0, b.y1, view.h);
      /* never lose him: a passage between two rooms, or a window narrower than the room was made for */
      tx = clamp(tx, player.x + 24 - view.w, player.x - 24); ty = clamp(ty, player.y + 16 - view.h, player.y - 64);
    }
    tx = worldW <= view.w ? (worldW - view.w) / 2 : clamp(tx, 0, worldW - view.w); ty = clamp(ty, 0, Math.max(0, worldH - view.h));
    if (cut || moved) { boxNow = b; follow.x = tx; follow.y = ty; }
    else {
      if (!player.onGround && !(b.free && fall)) { e = ty - follow.y; ty = Math.abs(e) <= dz ? follow.y : ty - (e > 0 ? dz : -dz); }
      kx = 1 - Math.exp(-CAM_K * dt); ky = 1 - Math.exp(-(player.onGround ? 3 : CAM_K) * dt);
      follow.x += (tx - follow.x) * kx; follow.y += (ty - follow.y) * ky;
    }
    if (moved && !cut) { boxAge = 0; boxDX = wasX - follow.x; boxDY = wasY - follow.y; }   /* what is left of the old view fades out */
    if (boxAge < 1) boxAge = Math.min(1, boxAge + dt / BOX_T);
    k = 1 - boxAge * boxAge * (3 - 2 * boxAge);
    camera.x = follow.x + boxDX * k; camera.y = follow.y + boxDY * k;
  }
  function placeTerraria(dt, worldW, worldH) {
    var tx, ty, dz, e, kx, ky;
    if (dt === -1) look = player.face * CAM_LOOK;
    else if (dt > 0) look += (player.face * CAM_LOOK - look) * (1 - Math.exp(-5 * dt));
    tx = player.x + look + (dt > 0 ? clamp(player.vx / CAM_K, -CAM_LEAD, CAM_LEAD) : 0) - view.w / 2;
    ty = player.y - HH - view.h / 2 + (dt > 0 && player.vy > 300 ? clamp((player.vy - 300) * 0.2, 0, 40) : 0);
    tx = clamp(tx, 0, Math.max(0, worldW - view.w)); ty = clamp(ty, 0, Math.max(0, worldH - view.h));
    if (dt <= 0) { camera.x = tx; camera.y = ty; return; }
    dz = view.h * 0.08;
    if (!player.onGround) { e = ty - camera.y; ty = Math.abs(e) <= dz ? camera.y : ty - (e > 0 ? dz : -dz); }
    kx = 1 - Math.exp(-CAM_K * dt); ky = 1 - Math.exp(-(player.onGround ? 3 : CAM_K) * dt);
    camera.x += (tx - camera.x) * kx; camera.y += (ty - camera.y) * ky;
  }
  function placeCamera(dt) {
    var fr = current.frame && current.frame();
    if (fr) { boxNow = null; camera.x = Math.round(fr.x + (fr.w - view.w) / 2); camera.y = Math.round(fr.y + (fr.h - view.h) / 2); return; }
    var worldH = current.h * TILE, worldW = (current.camW ? current.camW(player) : current.w) * TILE, tx, ty, k, cfg;   /* camW: a level may stop the camera short of its far edge */
    if (current.cameraMode === 'static') {
      /* Challenge screens (C16): no follow, no look-ahead, no easing. The
         authored screen is framed once (hard cut on open/respawn); the view
         only cuts again when the hero leaves the framed screen. */
      if (dt < 0) {
        camera.x = worldW <= view.w ? (worldW - view.w) / 2 : clamp(player.x - view.w / 2, 0, worldW - view.w);
        camera.y = worldH <= view.h ? (worldH - view.h) / 2 : clamp(player.y - HH - view.h / 2, 0, worldH - view.h);
        return;
      }
      if (player.x < camera.x || player.x > camera.x + view.w || player.y - HH < camera.y || player.y > camera.y + view.h) placeCamera(-1);
      return;
    }
    if (current.cameraMode === 'arena') {
      /* Bullet-hell arena: per-room mode on the one camera, never a second
         global. 16x16 deadzone, 12-24 px look-ahead, frame-rate-independent
         smoothing, clamp to the room. Shake stays render-only (J.begin in
         draw) and is never fed back into the deadzone. */
      var A = current.arena || {}, dzx = A.deadzone || 16, dzy = A.deadzoneY || dzx;
      var cx0 = camera.x + view.w / 2, cy0 = camera.y + view.h / 2;
      var lead = (player.face < 0 ? -12 : 12) + clamp(player.vx * 0.12, -12, 12);
      var aimX = player.x + lead, aimY = player.y - HH;
      var dx = aimX - cx0, dy = aimY - cy0;
      tx = Math.abs(dx) <= dzx ? camera.x : aimX - (dx > 0 ? dzx : -dzx) - view.w / 2;
      ty = Math.abs(dy) <= dzy ? camera.y : aimY - (dy > 0 ? dzy : -dzy) - view.h / 2;
      tx = clamp(tx, 0, Math.max(0, worldW - view.w));
      ty = clamp(ty, 0, Math.max(0, worldH - view.h));
      if (dt < 0) { camera.x = Math.round(tx); camera.y = Math.round(ty); return; }
      k = 1 - Math.pow(0.80, dt * 60);
      camera.x += (tx - camera.x) * k; camera.y += (ty - camera.y) * k;
      return;
    }
    if (current.cameraMode === 'mountain') {
      cfg = current.camera || {};
      tx = clamp(player.x + clamp(player.vx * 0.12, -50, 50) + player.face * 16 - view.w / 2 + (cfg.offsetX || 0), 0, Math.max(0, worldW - view.w));
      ty = clamp(player.y - HH + clamp(player.vy * 0.16, -70, 70) - view.h * (cfg.focusY || 0.55) + (cfg.offsetY || 0), 0, Math.max(0, worldH - view.h));
      if (dt >= 0) {
        if (Math.abs(tx - camera.x) < 18) tx = camera.x;
        if (Math.abs(ty - camera.y) < 22) ty = camera.y;
      }
      k = dt < 0 ? 1 : 1 - Math.pow(0.72, dt * 60);
      camera.x += (tx - camera.x) * k; camera.y += (ty - camera.y) * k;
      return;
    }
    if (current.camBox) { placeBoxed(dt, worldW, worldH); return; }
    if (current.view === 'terraria') { placeTerraria(dt, worldW, worldH); return; }
    camera.x = clamp(player.x - view.w / 2, 0, Math.max(0, worldW - view.w));
    if (worldH < view.h) camera.y = (worldH - view.h) / 2;
    else camera.y = clamp(player.y - view.h / 2, 0, Math.max(0, worldH - view.h));
  }
  /* The arena boundary is a visible contract: rendered from the room's own
     rect, never from the camera or shake, so the playable edge reads at all
     times. Rooms opt in with level.arena = { x, y, w, h, colour }. */
  function drawArenaBounds(ctx, cx, cy) {
    var r = current.arena, p = r.pad || 2;
    ctx.save(); ctx.globalAlpha = r.alpha || 0.5; ctx.lineWidth = p;
    ctx.strokeStyle = r.colour || '#8A5CFF';
    ctx.strokeRect(Math.round(r.x - cx) + p, Math.round(r.y - cy) + p,
      Math.max(1, Math.round(r.w) - 2 * p), Math.max(1, Math.round(r.h) - 2 * p));
    ctx.restore();
  }
  function mod(a, n) { return ((a % n) + n) % n; }
  /* one cached 1x sprite; fn(R, g) paints it, R(x, y, w, h, colour) is an integer fillRect */
  function spr(key, w, h, fn) {
    var s = sprCache[key], cv, g;
    if (s) return s;
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    (cv as any).__neuStatic = true;
    g = cv.getContext && cv.getContext('2d');
    s = sprCache[key] = { cv: cv, w: w, h: h };
    if (g) { g.imageSmoothingEnabled = false; fn(function (x, y, ww, hh, col) { g.fillStyle = col; g.fillRect(x, y, ww, hh); }, g); }
    return s;
  }
  function put(c, s, x, y) { if (s && s.cv) c.drawImage(s.cv, x | 0, y | 0); }
  function glow(c, x, y, r, col, a) {
    if (c && c.__pixi && NEU.gfx) {
      if (r <= 0) return;
      var qr = Math.max(2, Math.round(r / 2) * 2), qa = Math.max(0.02, Math.round(a * 50) / 50);
      var gfx = NEU.gfx, pixi = gfx.pixi, D = qr * 2;
      var tex = gfx.texture('plat/glow/' + col + '/' + qr + '/' + qa, function () {
        var cv = mk(D, D), g = cv.getContext && cv.getContext('2d');
        if (!g || !g.createRadialGradient) return cv;
        var cc = new pixi.Color(col).toRgbArray();
        var rgb = Math.round(cc[0] * 255) + ',' + Math.round(cc[1] * 255) + ',' + Math.round(cc[2] * 255);
        var gr = g.createRadialGradient(qr, qr, 0, qr, qr, qr);
        gr.addColorStop(0, 'rgba(' + rgb + ',' + qa + ')');
        gr.addColorStop(0.5, 'rgba(' + rgb + ',' + (qa * 0.5) + ')');
        gr.addColorStop(0.51, 'rgba(' + rgb + ',' + (qa * 0.25) + ')');
        gr.addColorStop(1, 'rgba(' + rgb + ',0)');
        g.fillStyle = gr; g.fillRect(0, 0, D, D);
        return cv;
      });
      tex.source.scaleMode = 'nearest';
      var sp = acquirePlat(c.__pixi, 'Sprite');
      sp.texture = tex;
      sp.position.set(Math.round(x - r), Math.round(y - r));
      sp.width = Math.round(r * 2); sp.height = Math.round(r * 2);
      sp.alpha = c.globalAlpha;
      if (c.globalCompositeOperation === 'lighter') sp.blendMode = 'add';
    }
  }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  /* a level's own rows of world px (viewH: the biggest whole zoom that still shows that many), else 540 */
  function zoomOf(L, h) { return Math.max(1, L.viewH ? Math.floor(h / L.viewH) : Math.round(h / 540)); }
  function sizeView(w, h) {
    var fr = current.frame && current.frame();
    if (fr) {   /* a framed room: the biggest whole-number zoom that shows all of it */
      view.scale = Math.max(1, Math.floor(Math.min(w / fr.w, h / fr.h))); view.w = Math.ceil(w / view.scale); view.h = Math.ceil(h / view.scale);
      return;
    }
    if (current.view === 'terraria') {
      /* integer scale only: a bigger window sees more world, never a fractional shimmer */
      view.scale = zoomOf(current, h); view.w = Math.ceil(w / view.scale); view.h = Math.ceil(h / view.scale);
      return;
    }
    /* same rule in device px: integer scale nearest the old 360-high framing, view grows/shrinks to fill */
    var tw = clamp(Math.round(360 * w / h), 240, 640);
    view.scale = Math.max(1, Math.round(Math.min(w / tw, h / 360)));
    view.w = Math.ceil(w / view.scale); view.h = Math.ceil(h / view.scale);
  }
  var pixiImgIds = new WeakMap(), pixiImgNext = 0;
  var pixiImgTex = new WeakMap();
  var pixiUpdated = new Set();
  /* gfx.texture runs bake only on a miss, synchronously: bake reads the canvas set just before the call */
  var bakePlatImg: any = null;
  function bakePlatImgTex() { return bakePlatImg; }
  var pixiFrameCache = new Map();
  var pixiTintPool = [], pixiTintUsed = 0, pixiLastGfx = null;
  var pixiMeasureCtx: any = null;
  /* sprites in the plat root still reference the textures release() destroys; drop them first so swapOut/snapshot never draw dead textures. Not for draw-time paths (chunk eviction): that would wipe the frame being built. */
  function pixiRelease(name) { NEU.gfx.root('plat').removeChildren().forEach(function (c) { c.destroy({ children: true, context: true }); }); NEU.gfx.release(name); }
  function clearPixiCaches(all?) {
    pixiFrameCache.forEach(function (tex) { if (tex && !tex.destroyed) tex.destroy(false); });
    pixiFrameCache.clear();
    if (all) {
      for (var i = 0; i < pixiTintPool.length; i++) if (pixiTintPool[i] && pixiTintPool[i].destroy) pixiTintPool[i].destroy();
      pixiTintPool.length = 0;
      pixiTintUsed = 0;
    }
  }
  function parsePixiFont(fontStr) {
    var m = String(fontStr || '16px "Pixelify Sans"').match(/^(bold\s+|italic\s+)*(\d+(?:\.\d+)?)px\s+(.+)$/i);
    var prefix = m && m[1] ? m[1].trim().toLowerCase() : '';
    return {
      fontFamily: m ? m[3] : 'Pixelify Sans',
      fontSize: m ? parseFloat(m[2]) : 16,
      fontWeight: prefix.indexOf('bold') >= 0 ? 'bold' : 'normal',
      fontStyle: prefix.indexOf('italic') >= 0 ? 'italic' : 'normal'
    };
  }
  function getTintFilter(pixi, col, alpha) {
    var f = pixiTintPool[pixiTintUsed];
    if (!f) { f = new pixi.ColorMatrixFilter(); pixiTintPool[pixiTintUsed] = f; }
    pixiTintUsed++;
    var rgb = new pixi.Color(col).toRgbArray();
    f.matrix = [0, 0, 0, 0, rgb[0], 0, 0, 0, 0, rgb[1], 0, 0, 0, 0, rgb[2], 0, 0, 0, alpha, 0];
    f.alpha = 1;
    return f;
  }
  /* Pixi node pooling (same pattern as engine-look): reuse Graphics/
     Sprite/Container/Text nodes via clear()+replay instead of per-frame
     destroy+recreate. Free lists live under the plat root (tagged
     __neuFrameRoot); resetPlatPool(root) salvages pooled descendants and
     destroys whatever was not pooled (trans/sheet nodes). */
  var platPoolFree = typeof WeakMap === 'function' ? new WeakMap() : null;
  var PLAT_POOL_KINDS = ['Graphics', 'Sprite', 'Container', 'Text', 'TilingSprite'];
  function platPoolOf(root) {
    if (!platPoolFree || !root) return null;
    var p = platPoolFree.get(root);
    if (!p) {
      p = {};
      for (var i = 0; i < PLAT_POOL_KINDS.length; i++) p[PLAT_POOL_KINDS[i]] = [];
      platPoolFree.set(root, p);
    }
    return p;
  }
  function platPoolRootOf(container) {
    var n = container;
    while (n) { if (n.__neuFrameRoot) return n; n = n.parent || null; }
    return container;
  }
  function platPoolDetach(node, parent) {
    if (node.removeFromParent) { node.removeFromParent(); return; }
    var p = parent || node.parent;
    if (p && p.children) { var i = p.children.indexOf(node); if (i >= 0) p.children.splice(i, 1); }
  }
  function platPoolResetNode(node, kind) {
    node.visible = true;
    node.alpha = 1;
    node.blendMode = 'normal';
    node.filters = null; node.filterArea = null;
    node.mask = null;
    if (node.position && node.position.set) node.position.set(0, 0);
    if (node.scale && node.scale.set) node.scale.set(1, 1);
    node.rotation = 0;
    if (node.skew && node.skew.set) node.skew.set(0, 0);
    if ((kind === 'Sprite' || kind === 'TilingSprite' || kind === 'Text') && node.anchor && node.anchor.set) node.anchor.set(0, 0);
    if (kind === 'Container') node.tint = 0xffffff;
    if (kind === 'Sprite' || kind === 'TilingSprite') { node.tint = 0xffffff; node._width = undefined; node._height = undefined; }
    if (kind === 'TilingSprite') {
      if (node.tileScale && node.tileScale.set) node.tileScale.set(1, 1);
      if (node.tilePosition && node.tilePosition.set) node.tilePosition.set(0, 0);
    }
    if (kind === 'Graphics') { if (node.clear) node.clear(); if (node._ops) node._lastRect = null; }
  }
  function acquirePlat(container, kind, addNow?) {
    var pixi = NEU.gfx.pixi;
    var pool = platPoolOf(platPoolRootOf(container));
    var node = null;
    if (pool && pool[kind]) {
      var list = pool[kind];
      while (list.length) { node = list.pop(); if (node && !node.destroyed) break; node = null; }
    }
    if (!node) {
      if (kind === 'Text') node = new pixi.Text({ text: '', style: {} });
      else if (kind === 'TilingSprite') node = new pixi.TilingSprite({ texture: pixi.Texture.EMPTY, width: 1, height: 1 });
      else if (kind === 'Sprite') node = new pixi.Sprite();
      else node = new pixi[kind]();
      node.__neuPlatPoolKind = kind;
    }
    platPoolResetNode(node, kind);
    if (node.parent) platPoolDetach(node, node.parent);
    if (addNow !== false) container.addChild(node);
    return node;
  }
  function resetPlatPool(root) {
    if (!root || !root.children) return;
    var pool = platPoolOf(root);
    var pooled = [], rest = [];
    var restSet = typeof Set === 'function' ? new Set() : null;
    (function walk(node) {
      var ch = node.children ? node.children.slice() : [];
      for (var i = 0; i < ch.length; i++) {
        var c = ch[i];
        if (c.__neuKeep) { platPoolDetach(c, node); continue; }   /* somebody's own picture, taken out whole */
        if (c.__neuPlatPoolKind) pooled.push({ n: c, p: node });
        else { rest.push({ n: c, p: node }); if (restSet) restSet.add(c); }
        walk(c);
      }
    })(root);
    var i, e, list;
    for (i = 0; i < pooled.length; i++) {
      e = pooled[i];
      platPoolDetach(e.n, e.p);
      list = pool && pool[e.n.__neuPlatPoolKind];
      if (list && !e.n.destroyed) list.push(e.n);
    }
    for (i = 0; i < rest.length; i++) {
      e = rest[i];
      if ((!restSet || !restSet.has(e.p)) && e.n.destroy) { try { e.n.destroy({ children: true, context: true }); } catch (_e) {} }
    }
  }
  function createPixiCtx(rootContainer) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var parent = rootContainer, stack = [], matrix = new DOMMatrix();
    var batchGfx: any = null, batchBlend = 'source-over', ops = [];
    function flush() {
      if (batchGfx) { parent.addChild(batchGfx); batchGfx = null; }
    }
    function ensureGfx() {
      var blend = pctx.globalCompositeOperation === 'lighter' ? 'add' : 'normal';
      if (batchGfx && batchBlend !== blend) flush();
      if (!batchGfx) {
        batchGfx = acquirePlat(parent, 'Graphics', false);
        if (blend === 'add') batchGfx.blendMode = 'add';
        batchBlend = blend;
      }
      return batchGfx;
    }
    function applyOps(g) {
      for (var i = 0; i < ops.length; i++) {
        var o = ops[i];
        if (o[0] === 'm') g.moveTo(o[1], o[2]);
        else if (o[0] === 'l') g.lineTo(o[1], o[2]);
        else if (o[0] === 'r') g.rect(o[1], o[2], o[3], o[4]);
        else if (o[0] === 'a') g.arc(o[1], o[2], o[3], o[4], o[5], o[6]);
        else if (o[0] === 'c') g.closePath();
      }
    }
    var pctx: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      lineCap: 'butt', lineJoin: 'miter', font: '16px "Pixelify Sans"', textAlign: 'left',
      textBaseline: 'alphabetic', globalCompositeOperation: 'source-over', imageSmoothingEnabled: false,
      get __pixi() { flush(); return parent; },
      __flush: flush,
      __tint: function (rgb) { flush(); var sub = acquirePlat(parent, 'Container'); sub.tint = rgb; parent = sub; },   /* until the matching restore() */
      __pixiTint: function (x, y, w, h, paint, col, a) {
        flush();
        var sub = acquirePlat(parent, 'Container');
        sub.position.set(x | 0, y | 0);
        var subCtx = createPixiCtx(sub);
        paint(subCtx);
        subCtx.__flush();
        var alpha = pctx.globalAlpha * (a == null ? 1 : a);
        sub.filters = [getTintFilter(pixi, col, alpha)];
        pctx.globalAlpha = alpha;
        return true;
      },
      save: function () {
        stack.push({
          parent: parent, matrix: DOMMatrix.fromMatrix(matrix),
          alpha: pctx.globalAlpha, fillStyle: pctx.fillStyle, strokeStyle: pctx.strokeStyle,
          lineWidth: pctx.lineWidth, lineCap: pctx.lineCap, lineJoin: pctx.lineJoin,
          font: pctx.font, textAlign: pctx.textAlign, textBaseline: pctx.textBaseline,
          blend: pctx.globalCompositeOperation, smooth: pctx.imageSmoothingEnabled
        });
      },
      restore: function () {
        flush();
        var st = stack.pop();
        if (!st) return;
        parent = st.parent; matrix = st.matrix;
        pctx.globalAlpha = st.alpha; pctx.fillStyle = st.fillStyle; pctx.strokeStyle = st.strokeStyle;
        pctx.lineWidth = st.lineWidth; pctx.lineCap = st.lineCap; pctx.lineJoin = st.lineJoin;
        pctx.font = st.font; pctx.textAlign = st.textAlign; pctx.textBaseline = st.textBaseline;
        pctx.globalCompositeOperation = st.blend; pctx.imageSmoothingEnabled = st.smooth;
      },
      translate: function (x, y) {
        flush(); matrix.translateSelf(x, y);
        var child = acquirePlat(parent, 'Container'); child.position.set(x, y); parent = child;
      },
      rotate: function (rad) {
        flush(); matrix.rotateSelf(rad * 180 / Math.PI);
        var child = acquirePlat(parent, 'Container'); child.rotation = rad; parent = child;
      },
      scale: function (sx, sy) {
        var sy2 = sy === undefined ? sx : sy;
        flush(); matrix.scaleSelf(sx, sy2);
        var child = acquirePlat(parent, 'Container'); child.scale.set(sx, sy2); parent = child;
      },
      getTransform: function () { return DOMMatrix.fromMatrix(matrix); },
      setTransform: function (a, b, c2, d, e, f) {
        flush();
        matrix = (typeof a === 'object' && a) ? DOMMatrix.fromMatrix(a) : new DOMMatrix([a, b, c2, d, e, f]);
        var child = acquirePlat(rootContainer, 'Container');
        child.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        parent = child;
      },
      fillRect: function (x, y, w, h) {
        if (w < 0) { x += w; w = -w; }
        if (h < 0) { y += h; h = -h; }
        if (!w || !h || typeof pctx.fillStyle !== 'string') return;
        if (!gfx._trace) {
          var s = pctx.fillStyle;
          if (s.charCodeAt(0) === 35 && s.length === 7) {
            ensureGfx().rect(x, y, w, h).fill({ color: parseInt(s.slice(1), 16), alpha: pctx.globalAlpha });
            return;
          }
        }
        ensureGfx().rect(x, y, w, h).fill({ color: pctx.fillStyle, alpha: pctx.globalAlpha });
      },
      strokeRect: function (x, y, w, h) {
        if (!w || !h || typeof pctx.strokeStyle !== 'string') return;
        ensureGfx().rect(x, y, w, h).stroke({ color: pctx.strokeStyle, alpha: pctx.globalAlpha, width: pctx.lineWidth, cap: pctx.lineCap, join: pctx.lineJoin });
      },
      beginPath: function () { ops.length = 0; },
      moveTo: function (x, y) { ops.push(['m', x, y]); },
      lineTo: function (x, y) { ops.push(['l', x, y]); },
      rect: function (x, y, w, h) { ops.push(['r', x, y, w, h]); },
      arc: function (x, y, r, a0, a1, ccw) { ops.push(['a', x, y, r, a0, a1, !!ccw]); },
      closePath: function () { ops.push(['c']); },
      fill: function () {
        if (!ops.length || typeof pctx.fillStyle !== 'string') return;
        var g = ensureGfx(); applyOps(g); g.fill({ color: pctx.fillStyle, alpha: pctx.globalAlpha });
      },
      stroke: function () {
        if (!ops.length || typeof pctx.strokeStyle !== 'string') return;
        var g = ensureGfx(); applyOps(g); g.stroke({ color: pctx.strokeStyle, alpha: pctx.globalAlpha, width: pctx.lineWidth, cap: pctx.lineCap, join: pctx.lineJoin });
      },
      clip: function () {
        if (!ops.length) return;
        flush();
        var wrap = acquirePlat(parent, 'Container');
        var maskGfx = acquirePlat(wrap, 'Graphics'); applyOps(maskGfx); maskGfx.fill(0xffffff);
        wrap.mask = maskGfx;
        parent = wrap;
      },
      drawImage: function (source) {
        if (!source) return;
        var iw = source.naturalWidth || source.width, ih = source.naturalHeight || source.height;
        if (!iw || !ih) return;
        var args = Array.prototype.slice.call(arguments, 1), sx = 0, sy = 0, sw = iw, sh = ih, x, y, w, h;
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        if (sw <= 0 || sh <= 0 || !w || !h || sx < 0 || sy < 0 || sx + sw > iw || sy + sh > ih) return;
        flush();
        var id = pixiImgIds.get(source);
        if (!id) { id = ++pixiImgNext; pixiImgIds.set(source, id); }
        var baseTex = pixiImgTex.get(source);
        if (!baseTex || baseTex.destroyed) {
          bakePlatImg = source;
          baseTex = gfx.texture('plat/room/img/' + id, bakePlatImgTex);
          pixiImgTex.set(source, baseTex);
        }
        baseTex.source.scaleMode = 'nearest';
        /* one GPU re-upload per canvas source per frame; repeats in the same frame carry identical pixels */
        if (source.tagName === 'CANVAS' && !source.__neuStatic && !pixiUpdated.has(source)) { baseTex.source.update(); pixiUpdated.add(source); }
        var tex = baseTex;
        if (sx !== 0 || sy !== 0 || sw !== iw || sh !== ih) {
          var fkey = id + ':' + sx + ':' + sy + ':' + sw + ':' + sh;
          tex = pixiFrameCache.get(fkey);
          if (!tex || tex.destroyed || tex.source !== baseTex.source) {
            tex = new pixi.Texture({ source: baseTex.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
            pixiFrameCache.set(fkey, tex);
          }
        }
        var sp = acquirePlat(parent, 'Sprite');
        sp.texture = tex;
        sp.position.set(x, y); sp.width = w; sp.height = h; sp.alpha = pctx.globalAlpha;
        if (pctx.globalCompositeOperation === 'lighter') sp.blendMode = 'add';
      },
      fillText: function (text, x, y, maxWidth?) {
        flush();
        var f = parsePixiFont(pctx.font);
        var style = { fontFamily: f.fontFamily, fontSize: f.fontSize, fontWeight: f.fontWeight, fontStyle: f.fontStyle, fill: typeof pctx.fillStyle === 'string' ? pctx.fillStyle : '#ffffff' };
        var useSpr = !!gfx.text;
        var label;
        if (useSpr) {
          label = gfx.text(String(text), style);
          parent.addChild(label);
        } else {
          label = acquirePlat(parent, 'Text');
          label.text = String(text).replace(/f(?=[fil])/gi, 'f\u200C');
          if (label.style) {
            label.style.fontFamily = f.fontFamily; label.style.fontSize = f.fontSize;
            label.style.fontWeight = f.fontWeight; label.style.fontStyle = f.fontStyle;
            label.style.fill = style.fill; label.style.stroke = { color: 'transparent', width: 0 };
          }
        }
        var ax = pctx.textAlign === 'center' ? 0.5 : (pctx.textAlign === 'right' || pctx.textAlign === 'end') ? 1 : 0;
        var ay = (pctx.textBaseline === 'top' || pctx.textBaseline === 'hanging') ? 0 : pctx.textBaseline === 'middle' ? 0.5 : (pctx.textBaseline === 'bottom' || pctx.textBaseline === 'ideographic') ? 1 : 0.8;
        /* gfx.text bakes a 2px pad around the glyphs (Pixi Text does not): undo it per anchor so glyphs land where Text put them */
        label.anchor.set(ax, ay); label.position.set(useSpr ? x + (2 * ax - 1) * 2 : x, useSpr ? y + (1 - 2 * ay) * 2 - 1 : y); label.alpha = pctx.globalAlpha;
        if (maxWidth > 0 && label.width > maxWidth) label.scale.x *= maxWidth / label.width;
      },
      strokeText: function (text, x, y, maxWidth?) {
        flush();
        var f = parsePixiFont(pctx.font);
        var style = { fontFamily: f.fontFamily, fontSize: f.fontSize, fontWeight: f.fontWeight, fontStyle: f.fontStyle, fill: 'transparent', stroke: { color: typeof pctx.strokeStyle === 'string' ? pctx.strokeStyle : '#000000', width: pctx.lineWidth } };
        var useSpr = !!gfx.text;
        var label;
        if (useSpr) {
          label = gfx.text(String(text), style);
          parent.addChild(label);
        } else {
          label = acquirePlat(parent, 'Text');
          label.text = String(text).replace(/f(?=[fil])/gi, 'f\u200C');
          if (label.style) {
            label.style.fontFamily = f.fontFamily; label.style.fontSize = f.fontSize;
            label.style.fontWeight = f.fontWeight; label.style.fontStyle = f.fontStyle;
            label.style.fill = 'transparent';
            label.style.stroke = style.stroke;
          }
        }
        var ax = pctx.textAlign === 'center' ? 0.5 : (pctx.textAlign === 'right' || pctx.textAlign === 'end') ? 1 : 0;
        var ay = (pctx.textBaseline === 'top' || pctx.textBaseline === 'hanging') ? 0 : pctx.textBaseline === 'middle' ? 0.5 : (pctx.textBaseline === 'bottom' || pctx.textBaseline === 'ideographic') ? 1 : 0.8;
        var spad = 2 + (Number(pctx.lineWidth) || 0);
        label.anchor.set(ax, ay); label.position.set(useSpr ? x + (2 * ax - 1) * spad : x, useSpr ? y + (1 - 2 * ay) * spad - 1 : y); label.alpha = pctx.globalAlpha;
        if (maxWidth > 0 && label.width > maxWidth) label.scale.x *= maxWidth / label.width;
      },
      measureText: function (str) {
        if (!pixiMeasureCtx && document.createElement) {
          var mc = document.createElement('canvas');
          pixiMeasureCtx = mc.getContext && mc.getContext('2d');
        }
        if (!pixiMeasureCtx) return { width: String(str).length * 8 };
        pixiMeasureCtx.font = pctx.font;
        return pixiMeasureCtx.measureText(String(str).replace(/f(?=[fil])/gi, 'f\u200C'));
      }
    };
    return pctx;
  }
  function drawChunksPixi(container, cx, cy) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var x0 = Math.floor(cx / (CHUNK * TILE)), y0 = Math.floor(cy / (CHUNK * TILE)), x, y, n = CHUNK * TILE;
    for (y = y0; y * n < cy + view.h; y++) for (x = x0; x * n < cx + view.w; x++) {
      if (x >= 0 && y >= 0 && x * CHUNK < current.w && y * CHUNK < current.h) {
        var ck = current.id + ':' + x + ',' + y, cv = chunk(x, y);
        bakePlatImg = cv;
        var tex = gfx.texture('plat/room/chunk/' + ck, bakePlatImgTex);
        tex.source.scaleMode = 'nearest';
        var sp = acquirePlat(container, 'Sprite');
        sp.texture = tex;
        sp.position.set(x * n - cx, y * n - cy);
      }
    }
  }
  var heroX = 0, heroY = 0, sceneCam = { x: 0, y: 0 };
  /* a level with a scene lights its actors: what is painted until the matching restore() takes the scene's tint at (x, y). floor: no channel under this part of full */
  function litOn(c, x, y, floor?) {
    var S = current && current.scene, v = S && S.tint ? S.tint(x, y) : 0xffffff, m = Math.round(255 * (floor || 0));
    c.save();
    if (floor) v = Math.max(m, v >> 16) << 16 | Math.max(m, v >> 8 & 255) << 8 | Math.max(m, v & 255);
    if (v !== 0xffffff && c.__tint) c.__tint(v);
  }
  function paintHero(c, x, y, now, front) {
    if (player.dead <= 0) {
      if (player.onGround) {
        c.globalAlpha = 0.4; c.fillStyle = '#000000';
        c.fillRect((x - 10) | 0, (y) | 0, 20, 1);
        c.fillRect((x - 7) | 0, (y + 1) | 0, 14, 1);
        c.globalAlpha = 1;
      }
      if (player.inv > (front ? C.dashI : 0)) c.globalAlpha = reduced ? 0.6 : ((((now / 170) | 0) & 1) ? (front ? 0.55 : 0.35) : 1);
      /* a light rim, so he is found at once among souls and chains */
      if (front) {
        x = x | 0; y = y | 0;
        c.save(); c.translate(x, y);
        tint(c, -36, -68, 72, 74, function (g) { for (var k = 0; k < 4; k++) heroPaint(g, 36 + (k === 0 ? -1 : k === 1 ? 1 : 0), 68 + (k === 2 ? -1 : k === 3 ? 1 : 0), player.face, player.onGround); }, '#D8CCF4', 1);
        c.restore();
      }
      drawHero(c, x, y, player.face, player.onGround);
      c.globalAlpha = 1;
    } else {
      var hs = 1 - player.dead / (current.quickRespawn ? 0.18 : DEATH);
      if (current.view === 'terraria' && !reduced && hs < 0.3) heroDissolve(c, x, y, player.face, hs / 0.3);
      deathRing(c, x, y - HH / 2, hs);
    }
  }
  function drawPixi(dpr, w, h, now, dtf, ox, oy, cx, cy, drawX, drawY) {
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('plat'), J = NEU.juice, L = current;
    if (pixiLastGfx !== gfx) { pixiFrameCache.clear(); pixiTintPool.length = 0; pixiLastGfx = gfx; }
    pixiUpdated.clear();
    pixiTintUsed = 0;
    if (!root.__neuFrameRoot) root.__neuFrameRoot = true;
    resetPlatPool(root);
    if (!api.backdrop) { var bgG = acquirePlat(root, 'Graphics'); bgG.rect(0, 0, w, h).fill('#0b0a12'); }
    /* the far view has its own layer: a level's light (P.foreground may put a filter on the world) never falls on the sky */
    var backCtx = null, vm = new pixi.Matrix(view.scale, 0, 0, view.scale, ox, oy);
    if (api.backdrop) { var backLayer = acquirePlat(root, 'Container'); backLayer.setFromMatrix(vm); backCtx = createPixiCtx(backLayer); }
    var viewLayer = acquirePlat(root, 'Container');
    viewLayer.setFromMatrix(vm);
    var worldCtx = createPixiCtx(viewLayer);
    var shook = !!(J && J.begin && !reduced && J.trauma > 0 && !(L.frame && L.frame()) && J.begin(worldCtx, view.w, view.h));
    if (backCtx) { api.backdrop(backCtx, cx, cy, L, now, area); backCtx.__flush(); }
    if (current.arena && current.cameraMode === 'arena') drawArenaBounds(worldCtx, cx, cy);
    if (L.scene) { sceneCam.x = cx; sceneCam.y = cy; L.scene.draw(worldCtx.__pixi, sceneCam, view, now); }
    else if (L.chunked) drawChunksPixi(worldCtx.__pixi, cx, cy);
    else if (baked) {
      bakePlatImg = baked;
      var btex = gfx.texture('plat/room/baked/' + L.id, bakePlatImgTex);
      btex.source.scaleMode = 'nearest';
      var bsp = acquirePlat(worldCtx.__pixi, 'Sprite'); bsp.texture = btex; bsp.position.set(-cx, -cy);
    }
    if (api.live) api.live(worldCtx, cx, cy, L, now, area);
    if (L.behind) L.behind(worldCtx, cx, cy);
    var ai, i, e, hs;
    if (!reduced) for (ai = 0; ai < afterimages.length; ai++) {
      worldCtx.globalAlpha = (afterimages[ai].t / 0.12) * 0.28;
      drawHero(worldCtx, afterimages[ai].x - cx, afterimages[ai].y - cy, player.face, false, true);
    }
    worldCtx.globalAlpha = 1;
    for (i = 0; i < L.entities.length; i++) {
      e = L.entities[i];
      if ((e.dead && e.t !== 'crumble') || e.celOwn) continue;
      if ((e.x + (e.w || 1) - 1) * TILE - cx < area.x0 - 48 || e.x * TILE - cx > area.x1 + 16 || (e.y + (e.h || 1) - 1) * TILE - cy < area.y0 - 64 || e.y * TILE - cy > area.y1 + 16) continue;
      if (L.scene) litOn(worldCtx, (e.x + (e.w || 1) / 2) * TILE, (e.y + (e.h || 1) / 2) * TILE);
      drawEntity(e, worldCtx, cx, cy, now);
      if (L.scene) worldCtx.restore();
    }
    if (cel && NEU.celView) NEU.celView.drawEnts(worldCtx, cx, cy, 2);
    if (L.draw) L.draw(worldCtx, cx, cy, now);
    heroX = drawX; heroY = drawY;
    if (L.scene) litOn(worldCtx, drawX, drawY - HH / 2, 0.8);
    if (!(L.frame && L.frame())) paintHero(worldCtx, drawX - cx, drawY - cy, now, false);   /* a framed fight paints him itself, over the boss (heroFront) */
    if (L.scene) worldCtx.restore();
    if (J && J.drawParts) { worldCtx.save(); worldCtx.translate(-cx, -cy); J.drawParts(worldCtx, dtf || 0.016); worldCtx.restore(); }
    if (L.over) L.over(worldCtx, cx, cy);
    if (api.foreground) api.foreground(worldCtx, cx, cy, L, now, area);
    if (J && J.end) J.end(worldCtx, shook);
    worldCtx.__flush();
    if (L.hud) {
      var lhudCtx = createPixiCtx(viewLayer);
      L.hud(lhudCtx, cx, cy, now);
      lhudCtx.__flush();
    }
    if (L.unlit) {   /* over the light: what must read the same in every corner */
      var over = acquirePlat(root, 'Container'); over.setFromMatrix(vm);
      var overCtx = createPixiCtx(over); L.unlit(overCtx, cx, cy, now); overCtx.__flush();
    }
    if (api.hud) {
      hs = Math.max(1, Math.round(dpr)) * Math.max(1, Math.round(Math.min(w, h) / dpr / 540));
      var hudLayer = acquirePlat(root, 'Container');
      hudLayer.setFromMatrix(new pixi.Matrix(hs, 0, 0, hs, 0, 0));
      var hudCtx = createPixiCtx(hudLayer);
      if (L.marks) L.marks(hudCtx, view, hs);
      api.hud(hudCtx, L, view, now, { x0: 0, y0: 0, x1: Math.floor(w / hs), y1: Math.floor(h / hs) });
      hudCtx.__flush();
    }
    var wipeLayer = acquirePlat(root, 'Container');
    wipeLayer.setFromMatrix(new pixi.Matrix(view.scale, 0, 0, view.scale, ox, oy));
    var wipeCtx = createPixiCtx(wipeLayer);
    wipe(wipeCtx);
    wipeCtx.__flush();
    if (levelSlide && NEU.engineTrans && NEU.engineTrans.active) {
      var slideLayer = acquirePlat(root, 'Container');
      NEU.engineTrans.drawPixi(slideLayer, w, h, view.scale);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    gfx.present('plat', canvas);
  }
  function draw() {
    if (!ctx || !current || !live) return;
    var dpr = window.devicePixelRatio || 1, w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    var now, dtf, ox, oy, shook = false, ai, i, e, J = NEU.juice, L = current, cx, cy, hs;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    reduced = redNow();
    now = reduced ? 0 : (window.performance && performance.now ? performance.now() : Date.now());
    dtf = clamp((now - lastDraw) / 1000, 0, 0.05); lastDraw = now;
    sizeView(w, h);
    ox = Math.round((w - view.w * view.scale) / 2); oy = Math.round((h - view.h * view.scale) / 2);
    area.x0 = Math.floor(-ox / view.scale) - 1; area.y0 = Math.floor(-oy / view.scale) - 1;
    area.x1 = Math.ceil((w - ox) / view.scale) + 1; area.y1 = Math.ceil((h - oy) / view.scale) + 1;
    cx = Math.round(prevCamX + (camera.x - prevCamX) * (reduced ? 1 : Math.min(1, accumulator / STEP))); cy = Math.round(prevCamY + (camera.y - prevCamY) * (reduced ? 1 : Math.min(1, accumulator / STEP)));
    if (L.frame && !reduced && J && J.trauma > 0 && L.frame()) { var sh = J.offset(); if (sh) { cx -= Math.round(sh.x / 2); cy -= Math.round(sh.y / 2); } }   /* a framed room shakes by its camera, so everything in it moves as one */
    var drawX = reduced ? player.x : prevX + (player.x - prevX) * Math.min(1, accumulator / STEP);
    var drawY = reduced ? player.y : prevY + (player.y - prevY) * Math.min(1, accumulator / STEP);
    if (NEU.gfx && !replaying) drawPixi(dpr, w, h, now, dtf, ox, oy, cx, cy, drawX, drawY);
  }
  /* Celeste DeathEffect: eight orbs fly out on a ring and shrink, then a wipe covers the screen */
  function deathRing(c, x, y, t) {
    var k, a, r = reduced ? 10 : 4 + t * 36, s = Math.max(1, Math.round(6 * (1 - t)));
    c.fillStyle = (((t * 8) | 0) & 1) && !reduced ? '#FFFFFF' : '#FF5577';
    for (k = 0; k < 8; k++) { a = k * Math.PI / 4; c.fillRect((x + Math.cos(a) * r - s / 2) | 0, (y + Math.sin(a) * r - s / 2) | 0, s, s); }
  }
  function wipe(c) {
    var t, w = area.x1 - area.x0;
    if (player.dead > 0 && player.dead < DEATH * 0.4) t = 1 - player.dead / (DEATH * 0.4);
    else if (player.wipe > 0) t = player.wipe / WIPE;
    else return;
    c.fillStyle = '#000000';
    if (reduced) { c.globalAlpha = t; c.fillRect(area.x0, area.y0, w, area.y1 - area.y0); c.globalAlpha = 1; }
    else c.fillRect(area.x0, area.y0, Math.ceil(w * t), area.y1 - area.y0);
  }
  var INK = '#12081E', DEF = { key: 'def', ink: INK, deep: '#3A2418', base: '#6A4030', light: '#C4846A', rim: '#E8B090' };
  function skin() { return (api.skin && api.skin(current)) || DEF; }
  function fr(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function ell(g, ox, oy, cx, cy, rx, ry, col) {
    var y, k, hw;
    g.fillStyle = col;
    for (y = -ry; y <= ry; y++) {
      k = 1 - (y * y) / ((ry + 0.5) * (ry + 0.5));
      if (k <= 0) continue;
      hw = Math.round(rx * Math.sqrt(k));
      g.fillRect(ox + cx - hw, oy + cy + y, hw * 2 + 1, 1);
    }
  }
  /* an arched opening: two stepped shoulders, then the straight sides */
  function archFill(c, x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x + 2, y, w - 4, 1); c.fillRect(x + 1, y + 1, w - 2, 1); c.fillRect(x, y + 2, w, h - 2);
  }
  var COIN_W = [10, 8, 4, 8];
  function coinSpr(f) {
    var wd = COIN_W[f];
    return spr('coin' + f, 10, 10, function (R) {
      var x0 = (10 - wd) >> 1, y, ins;
      for (y = 0; y < 10; y++) {
        ins = Math.min((y === 0 || y === 9) ? 2 : (y === 1 || y === 8) ? 1 : 0, Math.max(0, (wd >> 1) - 1));
        R(x0 + ins, y, wd - ins * 2, 1, '#6A4A08');
        if (y > 0 && y < 9) R(x0 + 1 + (ins ? 1 : 0), y, Math.max(1, wd - 2 - (ins ? 2 : 0)), 1, '#C89A1A');
      }
      if (wd >= 8) { R(x0 + 2, 2, wd - 5, 1, '#FFE35A'); R(x0 + 2, 3, 1, 3, '#FFE35A'); R(x0 + 3, 3, 2, 2, '#FFF6C0'); R(x0 + 2, 8, wd - 4, 1, '#A07810'); }
      else R(x0 + 1, 2, 1, 6, '#FFE35A');
    });
  }
  function refillSpr() {
    return spr('refill', 10, 14, function (R) {
      var W = [2, 4, 6, 8, 10, 10, 10, 10, 10, 10, 8, 6, 4, 2], y, wd, x0;
      for (y = 0; y < 14; y++) {
        wd = W[y]; x0 = (10 - wd) >> 1;
        R(x0, y, wd, 1, INK);
        if (wd > 2) { R(x0 + 1, y, wd - 2, 1, '#2AA8C0'); R(x0 + 1, y, Math.max(1, (wd - 2) >> 1), 1, '#64E8FF'); R(x0 + wd - 2, y, 1, 1, '#146878'); }
      }
      R(4, 2, 2, 2, '#E8FFFF'); R(3, 5, 1, 2, '#E8FFFF'); R(5, 12, 4, 1, '#146878');
    });
  }
  function crumbleSpr(s) {
    return spr('crumble' + s.key, 16, 16, function (R) {
      R(0, 0, 16, 16, INK); R(1, 1, 14, 14, s.base);
      R(1, 1, 14, 1, s.light); R(1, 1, 1, 14, s.light); R(1, 14, 14, 1, s.deep); R(14, 1, 1, 14, s.deep);
      R(1, 7, 14, 1, s.deep); R(8, 1, 1, 6, s.deep); R(4, 8, 1, 6, s.deep); R(11, 8, 1, 6, s.deep);
      R(3, 3, 3, 1, s.rim); R(10, 9, 3, 1, s.rim);
      R(6, 5, 2, 1, INK); R(7, 6, 2, 1, INK); R(8, 7, 1, 2, INK); R(9, 9, 2, 1, INK);
    });
  }
  function checkpointSpr() {
    return spr('checkpoint', 12, 24, function (R) {
      /* grounded stone-and-timber plinth flush at y = 24 */
      R(0, 21, 12, 3, INK); R(1, 21, 10, 2, '#4A465C'); R(1, 21, 10, 1, '#787490');
      R(2, 20, 8, 2, INK); R(3, 20, 6, 1, '#9E9AB8');
      /* pole with highlight & shadow */
      R(4, 4, 4, 16, INK); R(5, 4, 2, 16, '#3A2A20'); R(5, 4, 1, 16, '#6E4C36');
      /* gold finial */
      R(4, 0, 4, 4, INK); R(5, 1, 2, 2, '#FFD36A'); R(5, 1, 1, 1, '#FFF4B8');
    });
  }
  function skullSpr() {
    return spr('skull', 16, 14, function (R, g) {
      ell(g, 0, 0, 8, 6, 7, 6, INK); ell(g, 0, 0, 8, 6, 6, 5, '#C4A882'); ell(g, 0, 0, 7, 5, 5, 4, '#E8D2B0');
      R(4, 5, 3, 3, '#1A120C'); R(9, 5, 3, 3, '#1A120C'); R(7, 8, 2, 2, '#1A120C');
      R(3, 11, 10, 3, INK); R(4, 11, 8, 2, '#C4A882'); R(5, 11, 1, 2, '#F4E4CC'); R(7, 11, 1, 2, '#F4E4CC'); R(9, 11, 1, 2, '#F4E4CC');
      R(4, 13, 8, 1, '#8A7456');
    });
  }
  function exitSpr(s) {
    return spr('exit' + s.key, 24, 32, function (R) {
      var y;
      archFill2(R, 0, 0, 24, 32, INK); archFill2(R, 1, 1, 22, 31, s.base);
      R(1, 6, 3, 26, s.light); R(20, 6, 3, 26, s.deep); R(2, 3, 2, 3, s.light); R(8, 1, 8, 2, s.light);
      R(10, 0, 4, 3, s.rim); R(11, 3, 2, 1, INK);
      for (y = 8; y < 32; y += 8) { R(1, y, 3, 1, s.deep); R(20, y + 4, 3, 1, s.base); }
      R(0, 31, 24, 1, INK); R(0, 30, 24, 1, s.deep);
    });
  }
  function archFill2(R, x, y, w, h, col) { R(x + 2, y, w - 4, 1, col); R(x + 1, y + 1, w - 2, 1, col); R(x, y + 2, w, h - 2, col); }

  var ENT = {
    coin: function (c, px, py, e, now) { var t = (current && current.view === 'terraria') ? simClock * 1000 : now; put(c, coinSpr(reduced ? 0 : ((t / 120) | 0) & 3), px + 3, py + 3); },
    refill: function (c, px, py, e, now) {
      var t = (current && current.view === 'terraria') ? simClock * 1000 : now;
      var on = !(e.t0 > 0), dy = (on && !reduced) ? (((t / 400) | 0) & 1) : 0, k;
      if (!on) c.globalAlpha = 0.3;
      else glow(c, px + 8, py + 8, 20, '#64E8FF', 0.15);
      put(c, refillSpr(), px + 3, py + 1 + dy);
      c.globalAlpha = 1;
      if (on) { k = reduced ? 0 : ((t / 400) | 0) & 3; fr(c, px + [1, 13, 12, 2][k], py + [3, 5, 12, 11][k], 1, 1, '#64E8FF'); }
    },
    crumble: function (c, px, py, e, now) {
      var s = skin(), j = (e.cs === 1 && !reduced) ? ((((now / 40) | 0) & 1) ? 1 : -1) : 0, f = fallOf(e);
      if (f < 0) return;
      put(c, crumbleSpr(s), px + j, py + f);
      fr(c, px + 3 + j, py + 2 + f, 4, 1, s.light);
    },
    checkpoint: function (c, px, py, e, now) {
      var f = reduced ? 0 : ((now / 160) | 0) % 3, i, top = py - 5, off, up = e.active ? 0 : 6;
      put(c, checkpointSpr(), px + 2, py - 8);
      for (i = 0; i < 8; i++) {
        off = (((i + f) % 3) === 0) ? 1 : 0;
        fr(c, px + 8 + i, top + up + off, 1, 6 - (i >> 2), '#802048');
        fr(c, px + 8 + i, top + up + off + 1, 1, 3 - (i >> 2), '#C83A7A');
        fr(c, px + 8 + i, top + up + off, 1, 1, '#FF8AC8');
      }
      if (e.active) glow(c, px + 8, py + 2, 18, '#FF8AC8', 0.14);
    },
    skull: function (c, px, py) {
      put(c, skullSpr(), px, py + 1);
      fr(c, px + 5, py + 2, 3, 1, '#F4E4CC'); fr(c, px + 5, py + 6, 1, 1, '#FF5577'); fr(c, px + 10, py + 6, 1, 1, '#FF5577');
    },
    exit: function (c, px, py, e, now) {
      var s = skin(), ix = px, iy = py - 12, p = reduced ? 0 : ((now / 400) | 0) & 1;
      glow(c, px + 8, py - 2, 26, '#5AC85A', 0.12);
      put(c, exitSpr(s), px - 4, py - 16);
      archFill(c, ix, iy, 16, 28, '#1A4020'); archFill(c, ix + 2, iy + 3, 12, 25, '#5AC85A');
      archFill(c, ix + 4 + p, iy + 6 + p, 8 - p * 2, 22 - p, '#A9FF8A');
    },
    spring: function (c, px, py, e) {
      /* Spring.cs wiggle: the plate squashes, then rings at 1 + 0.2 x a decaying sine */
      var w = e.flash > 0 && !reduced ? Math.round(Math.sin((0.25 - e.flash) * 50) * e.flash * 4 * 4) : 0;
      var cmp = clamp(w, -4, 4), t = py + 4 + cmp, k, yy, gap = ((9 - cmp) / 3) | 0;
      fr(c, px + 1, py + 13, 14, 3, INK); fr(c, px + 2, py + 14, 12, 2, '#6A4C10'); fr(c, px + 2, py + 13, 12, 1, '#B8861A');
      fr(c, px + 3, py + 14, 1, 1, '#FFE380'); fr(c, px + 12, py + 14, 1, 1, '#FFE380');
      for (k = 0; k < 3; k++) {
        yy = t + 4 + k * gap;
        fr(c, px + 4, yy, 8, 2, INK); fr(c, px + 5, yy, 6, 1, '#FFCF4A'); fr(c, px + 5, yy, 2, 1, '#FFF4B8'); fr(c, px + 5, yy + 1, 6, 1, '#8A6410');
      }
      fr(c, px + 1, t, 14, 4, INK); fr(c, px + 2, t + 1, 12, 2, '#E8A824'); fr(c, px + 2, t + 1, 12, 1, '#FFF0A0');
      fr(c, px + 2, t + 2, 1, 1, '#8A6410'); fr(c, px + 13, t + 2, 1, 1, '#8A6410');
    },
    zip: function (c, px, py, e, now) {
      var a = reduced ? 0 : ((now / 400) | 0) & 1;
      fr(c, px, py, 16, 16, INK); fr(c, px + 1, py + 1, 14, 14, '#1A3058');
      fr(c, px + 1, py + 1, 14, 1, '#7AA2FF'); fr(c, px + 1, py + 1, 1, 14, '#7AA2FF');
      fr(c, px + 14, py + 2, 1, 13, '#0E1C38'); fr(c, px + 2, py + 14, 13, 1, '#0E1C38');
      fr(c, px + 3, py + 3, 10, 10, INK); fr(c, px + 4, py + 4, 8, 8, '#26407A'); fr(c, px + 4, py + 4, 8, 1, '#4C74C8');
      fr(c, px + 7, py + 6 + a, 2, 4 - a, '#E8F0FF'); fr(c, px + 6, py + 7 + a, 4, 1, '#E8F0FF');
      fr(c, px + 2, py + 2, 1, 1, '#E8F0FF'); fr(c, px + 13, py + 2, 1, 1, '#E8F0FF');
      fr(c, px + 2, py + 13, 1, 1, '#4C74C8'); fr(c, px + 13, py + 13, 1, 1, '#4C74C8');
    },
    barrier: function (c, px, py) {
      var i;
      for (i = 0; i < 6; i++) { fr(c, px + 2 + i * 2, py + 2 + i * 2, 4, 3, INK); fr(c, px + 10 - i * 2, py + 2 + i * 2, 4, 3, INK); }
      for (i = 0; i < 6; i++) { fr(c, px + 3 + i * 2, py + 3 + i * 2, 2, 1, '#E23B4A'); fr(c, px + 11 - i * 2, py + 3 + i * 2, 2, 1, '#E23B4A'); }
      fr(c, px + 3, py + 3, 1, 1, '#FFD0D4'); fr(c, px + 12, py + 3, 1, 1, '#FFD0D4'); fr(c, px + 7, py + 7, 2, 2, '#FF8892');
    },
    pogo: function (c, px, py, e, now) {
      var b = reduced ? 0 : ((now / 400) | 0) & 1;
      glow(c, px + 8, py + 8, 16, '#3DDC97', 0.14);
      ell(c, px, py + b, 8, 7, 6, 6, INK); ell(c, px, py + b, 8, 7, 5, 5, '#146848'); ell(c, px, py + b, 7, 6, 3, 3, '#3DDC97');
      fr(c, px + 5, py + 4 + b, 2, 2, '#C8FFE4'); fr(c, px + 9, py + 9 + b, 2, 1, '#0C402C');
      fr(c, px + 3, py + 13, 10, 3, INK); fr(c, px + 4, py + 14, 8, 2, '#146848'); fr(c, px + 4, py + 14, 8, 1, '#3DDC97');
    },
    door: function (c, px, py) {
      fr(c, px + 1, py, 14, 16, INK); fr(c, px + 2, py + 1, 12, 15, '#8A5A32');
      fr(c, px + 2, py + 1, 12, 1, '#B88454'); fr(c, px + 5, py + 1, 1, 15, '#3A2418'); fr(c, px + 10, py + 1, 1, 15, '#3A2418');
      fr(c, px + 2, py + 4, 12, 2, '#2B2838'); fr(c, px + 2, py + 4, 12, 1, '#5A5670');
      fr(c, px + 2, py + 12, 12, 2, '#2B2838'); fr(c, px + 2, py + 12, 12, 1, '#5A5670');
      fr(c, px + 11, py + 8, 2, 2, '#E8C878'); fr(c, px + 11, py + 8, 1, 1, '#FFF4B8');
    },
    spike: function (c, px, py) { spikeShape(c, px, py, '^', null); }
  };
  /* CrumblePlatform.cs: tiles drop over 0.4 s, staggered 0.05 s by column; back in with a 0.25 s bounce */
  function fallOf(e) {
    if (e.cs === 2) { var t = 2 - e.ct - ((e.x | 0) & 3) * 0.05; return t <= 0 ? 0 : t >= 0.4 ? -1 : Math.round(t * t * 400); }
    if (e.bounce > 0 && !reduced) return -Math.round(Math.sin(e.bounce / 0.25 * Math.PI) * 3);
    return 0;
  }
  function drawEntity(e, c, x, y, now) {
    var px = (e.x * TILE - x) | 0, py = (e.y * TILE - y) | 0, kind = kinds[e.t];
    if (kind && kind.draw) { kind.draw(c, px, py, e, now); return; }
    if (ENT[e.t]) { ENT[e.t](c, px, py, e, now || 0); return; }
    c.fillStyle = '#FF00FF';
    c.fillRect(px, py, 16, 16);
  }
  /* ── Hand-pixelled platformer hero poses on the exact shipped 2x grid (33x34, feet outline at row 31, dy = 2).
     No fractional scaling or rotation: every state uses the shipped head rows (or wind/rise hair variants) and hand-placed body rows. */
  var HP_W = 33, HP_H = 34, HP_OX = 9, HP_OY = 6;
  var HP_ADD = { n: '#6B4A44', q: '#7C7698', g: '#E8C878', G: '#FBEFC4' };
  var HP_BLOW = [
    ['.........kkk......', '....kk..kjHk......', '...khkkkHHkkk.....', '..kHHHHHHhhHhkkk..', '.kHjjjHHHhhhhhhhk.', '.kHjjHHHHHhhhhxkk.', 'kHHHxHHHHxhhhhhkk.', '.kkHxhhxhhhxhhhhhk',
      '..khhxhhxhhhxhhxk.', '..kxzhxhhhhhhhxkk.', '..kzzzzzhxhhxhhhxk', '..ksssSxhhxhhxxkk.', '...kmmsShhhxxkk...', '....kwwkhxxkkwWWk.', '...kwWWwwkkwWwkk..'],
    ['.........kkk......', '....kk..kjHk......', '...khkkkHHkkkk....', '..kHHHHHHhhHhhhkk.', '.kHjjjHHHhhhhhkk..', '.kHjjHHHHHhhhhhhk.', 'kHHHxHHHHxhhhhxxk.', '.kkHxhhxhhhxhhhkk.',
      '..khhxhhxhhhxhhhhk', '..kxzhxhhhhhhhhxk.', '..kzzzzzhxhhxhxkk.', '..ksssSxhhxhhhhxk.', '...kmmsShhhxhxkk..', '....kwwkhxhkkk.k..', '...kwWWwwkkwWWwWk.']
  ];
  var HP_RISE = [
    ['.........kkk.kk...', '....kk..kjHkkhk...', '...khkkkHHkkhhk.k.', '..kHHHHHHhhHhhkkhk', '.kHjjjHHHhhhhhkhhk', '.kHjjHHHHHhhhhhhk.', 'kHHHxHHHHxhhhhhxk.', '.kkHxhhxhhhxhhxk..',
      '..khhxhhxhhhxhhk..', '..kxzhxhhhhhhxk...', '..kzzzzzhxhhxxk...', '..ksssSxhhxhxk.k..', '...kmmsShhxxkkkWk.', '....kwwkhxkkkwWk..', '...kwWWwwkkwWkk...'],
    ['.........kkkkk....', '....kk..kjHkhhk...', '...khkkkHHkkhkkk..', '..kHHHHHHhhHhhhhk.', '.kHjjjHHHhhhhkkhhk', '.kHjjHHHHHhhhhhhhk', 'kHHHxHHHHxhhhhxkk.', '.kkHxhhxhhhxhhhk..',
      '..khhxhhxhhhxhxk..', '..kxzhxhhhhhhxk...', '..kzzzzzhxhhxxk.k.', '..ksssSxhhxhxkkWk.', '...kmmsShhxxkkwWk.', '....kwwkhxkkkwkk..', '...kwWWwwkkwWk....']
  ];
  var HP_AXE = {
    back: ['..kkkk....', '.kwWqqk...', 'kwWWqqnk..', 'kwWqqknnk.', '.kkkk.knnk', '......kknk', '......kssk', '......kCCk', '.....kCCk.'],
    out: ['.kkk.......', 'kwWqk......', 'kwWqqkkkkkk', 'kwWqqnnnnnk', 'kwWqkkkkkkk', '.kkk.......'],
    low: ['.....kkk', '...kknnk', '.kkknnk.', 'kqqqnkk.', 'kWWqqk..', 'kwwWWk..', '.kkkkk..'],
    down: ['.knk..', '.knk..', 'kqnqkk', 'kqqqWk', 'kWWWwk', '.kwwk.', '..kk..']
  };
  var HP_CUT = {
    over: ['.....wwwwww....', '...wwWWWWWWW...', '..wWWCC....CC..', '.wWCC........c.', '.WC............', 'wWC............', 'wC.............'],
    low: ['wW.............', 'wWC............', 'wWC............', '.wWC...........', '.wWCC..........', '..wWWCC........', '....WWCC.......'],
    under: ['W..........C', 'wW........CW', '.wWW....WWw.', '..wwwwwwww..']
  };
  var HP_GOLD_CUT = { W: 'G', w: 'g', C: 'g', c: 'g' };
  var HP_HOT_AXE = { w: 'G', W: 'g', q: 'g' };
  var hpCache = null, hpHeadRef = null, hpPalRef = null, hpPalMerged = null;
  function hpPut(g, x, y, rows, map) {
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j], gy = g[y + j + HP_OY];
      if (!gy) continue;
      for (var i = 0; i < r.length; i++) {
        var c = r.charAt(i), gx = x + i + HP_OX;
        if (c !== '.' && gx >= 0 && gx < HP_W) gy[gx] = (map && map[c]) || c;
      }
    }
  }
  function hpFrame(head, dx, dy, row, col, body, behind, over, cut, cutMap) {
    var g = [], y, x, i;
    for (y = 0; y < HP_H; y++) { var r = []; for (x = 0; x < HP_W; x++) r.push('.'); g.push(r); }
    if (cut) for (i = 0; i < cut.length; i++) hpPut(g, cut[i][0], cut[i][1], cut[i][2], cutMap);
    if (behind) for (i = 0; i < behind.length; i++) {
      var b = behind[i];
      hpPut(g, b[1], b[2], HP_AXE[b[0] === 'hot' ? 'back' : b[0]], b[0] === 'hot' ? HP_HOT_AXE : null);
    }
    hpPut(g, col, row, body, null);
    hpPut(g, dx, dy, head, null);
    if (over) for (i = 0; i < over.length; i++) hpPut(g, over[i][0], over[i][1], over[i][2], null);
    for (y = 0; y < HP_H; y++) g[y] = g[y].join('');
    return g;
  }
  function heroPoses() {
    var look = NEU.engineLook, hero = look && look.hero;
    if (!hero || !hero.BODY || !hero.BODY.left || !hero.LEGS || !hero.LEGS.side) return null;
    if (hpCache && hpHeadRef === hero.BODY.left) return hpCache;
    hpHeadRef = hero.BODY.left;
    var HEAD = hero.BODY.left.slice(0, 15), STAND = hero.BODY.left.slice(15).concat(hero.LEGS.side[0]);
    var shipped = HEAD[0] === '.........kkk...' && HEAD[11] === '..ksssSxhhxhhxk';
    var B0 = shipped ? HP_BLOW[0] : HEAD, B1 = shipped ? HP_BLOW[1] : HEAD;
    var R0 = shipped ? HP_RISE[0] : HEAD, R1 = shipped ? HP_RISE[1] : HEAD;
    var A1 = ['....kccdCCdk', '....kccddCCdk', '....kccdDkCsk', '....kttddkksk'];
    var OUTA = ['....kccddk...', '..kkkCCCdk...', '.kssCCCCdk...', '.kkkkttddk...'];
    var PLANT = ['...kCcccddDk....', '..kbbbkkttttk...', '.kbbbk..kkttk...', '.kbbbk...kttk...', '.kBBBk...kttk...', 'kBtttk..kttttk..', 'kkkkkk..kkkkkk..'];
    var f = function (hd, dx, dy, rw, cl, bd, bh?, ov?, ct?, cm?) { return hpFrame(hd, dx, dy, rw, cl, bd, bh, ov, ct, cm); };
    var sw1 = ['....kccdCCdk....', '....kccdkCCdk...', '....kccdDkCCk...', '....kttddkkk....'].concat(PLANT);
    var sw2 = OUTA.concat(PLANT);
    var sw3 = ['....kccddk......', '....kccddk......', '..kkkCCCdk......', '..kssCCCdk......'].concat(PLANT);
    var chb = ['....kccdCCdk....', '....kccdkCCk....', '....kttddkCk....'].concat(PLANT);
    var stB = ['....kccdkk...', '....kcCCCdk..', '....kttCCdk..', '....kttssdk..', '...kCcssddDk.', '..kttkkkkbbbk', '..kttk..kbbBk', '..kkk....kBtk', '..........kk.'];
    hpCache = {
      idle: [f(HEAD, 0, 0, 15, 0, STAND), f(HEAD, 0, 1, 15, 0, STAND)],
      run: [
        f(B0, -1, 0, 15, 0, ['....kccdCCCdk....', '....kccddCCCdk...', '....kccdDkCCsk...', '....kttddkkssk...', '...kCccdddDkk....', '..kbbbbkktttk....', '.kbbbkk.kktttk...', '.kBBk.....kttttk.', 'kBbtk......kkttk.', 'ktttk........kk..', '.kkk.............']),
        f(B0, -1, 1, 16, 0, ['....kccdCCCdk....', '....kccddCCsk....', '....kttdDkssk....', '...kCccdddDkkkk..', '...kkbbbbkttttk..', '...kbbbbkkkttttk.', '...kbbbk...kkttk.', '...kBBBk....kttk.', '..kBtttk.....kk..', '..kkkkkk.........']),
        f(B1, -1, 0, 15, 0, ['....kccdCCdk.....', '....kccdCCdk.....', '....kccdssdk.....', '....kttdssdk.....', '...kCcccddDk.....', '...kttkbbbbk.....', '..kttttkbbbk.....', '..ktttkkbbbk.....', '..kttk.kBBBk.....', '...kk.kBtttk.....', '......kkkkkk.....']),
        f(B1, -1, 0, 15, 0, ['....kccdCCdk.....', '....kcCCCCdk.....', '...ksCCCddDk.....', '...ksskttddk.....', '...kkcccdddDk....', '..kttttkkbbbk....', '.kttttk.kkbbbk...', '.kttk.....kbbBBk.', 'ktttk......kkBtk.', 'ktttk........kk..', '.kkk.............']),
        f(B0, -1, 1, 16, 0, ['....kccCCCdk.....', '....ksCCCdDk.....', '....kssttddk.....', '...kCkkcddDkkkk..', '...kkttttkbbbbk..', '...kttttkkkbbbbk.', '...ktttk...kkBBk.', '...ktttk....kBtk.', '..kttttk.....kk..', '..kkkkkk.........']),
        f(B1, -1, 0, 15, 0, ['....kccdCCdk.....', '....kccdCCdk.....', '....kccdssdk.....', '....kttdssdk.....', '...kCcccddDk.....', '...kbbbkttk......', '..kbbbbbkttk.....', '..kBBbkktttk.....', '..kBtk.ktttk.....', '...kk.kttttk.....', '......kkkkkk.....'])
      ],
      turn: [f(HEAD, 2, 0, 15, 0, ['......kccdCCdk...', '.....kccdCCdk....', '....kccdCCdDk....', '...kttdssddDk....', '..kCcccddddDk....', '..kkbbbkkttttk...', '.kbbbbk.kktttk...', '.kbbbk....kttk...', 'kBBBk.....kttk...', 'kBttkk...kttttk..', '.kkkkk...kkkkkk..'])],
      jump: [f(HEAD, 0, 0, 15, 0, A1.concat(['...kCccdddDk', '..ktttkkbbbk', '..kttttkbbbk', '..kkttk.kbbbk', '...kkk..kBBBk', '........kBttk', '.........kkk']))],
      top: [f(B1, 0, 0, 15, 0, A1.concat(['...kCccdddDk', '..kttttkbbbbk', '..ktttkkbbbbbk', '..kttk..kkBBtk', '...kk....kBtk', '..........kk']))],
      fall: [
        f(R0, 0, 0, 14, 0, ['............kkk..', '.kkkkccdCCdkkCsk.', 'ksddkccddCCCCCkk.', '.kkdkccdddkkkkk..', '...kkttdddDk', '...kCcccdddDk', '..kCcckbbkddDk', '...kkttkbbbkkk', '..ktttkkbbbk', '..kttk..kBBBk', '..kkk...kBtk', '.........kkk']),
        f(R1, 0, 0, 14, 0, ['............kssk..', '.kk.kccdCCdkCCkk.', 'kssdkccddCCCCdk..', '.kkdkccddkkkkk...', '...kkttdddDk', '...kCcccdddDk', '..kCcckbbkddDk', '...kkttkbbbkkk', '..ktttkkbbbk', '..kttk..kBBBk', '..kkk...kBtk', '.........kkk'])
      ],
      land: [
        f(HEAD, -1, 4, 19, 0, ['...kCccdCCddk', '..kcccddCCdDDk', '..kttttdssdDDk', '..kbbbkkkkbbbk', '..kBBbk..kBBbk', '.kBtttk.kBtttk', '.kkkkkk.kkkkkk']),
        f(HEAD, 0, 2, 17, 0, ['....kccdCCdk', '....kccdCCdk', '....kttdssdk', '...kCcccddDk', '....kbbbbbk', '....kbbkbbk', '....kBBkBBk', '...kBttkttk', '...kkkkkkkk'])
      ],
      duck: [f(HEAD, 0, 5, 20, 0, ['...kCcdCCddk', '..kccddCCdDDk', '..kttddssdDDk', '..kbbbbkkbbbk', '.kBttttkBtttk', '.kkkkkkkkkkkk'])],
      slide: [f(B0, 2, 6, 20, 0, ['......kccCCdkk...', '...kkkkccdCCdDk..', '.kkbbbbbttdsskDk.', 'kBtkbbbbbkkdddDk.', 'kttkkkttttkkkkk..', '.kk..kkkkkk......'])],
      dash: [
        f(B0, -4, 5, 18, 0, ['.......kkccddkkkk.....', '...kkkCCCCcdddDtttkk..', '...kssCCCccdttDttttBk.', '....kkkkkccddDkbbbBtk.', '........kkkkkkbbbbBtk.', '.............kkkkkkk..']),
        f(B1, -4, 5, 18, 0, ['.......kkccddkkkk.....', '...kkkCCCCcdddDtttkk..', '...kssCCCccdttDttttBk.', '....kkkkkccddDkbbbBtk.', '........kkkkkkbbbbBtk.', '.............kkkkkkk..'])
      ],
      dashUp: [f(HEAD, 0, 0, 15, 0, A1.concat(['....kcccddk', '....kkbbkttk', '.....kbbkttk', '.....kbbkttk', '.....kBBktk', '.....kBtkkk', '......kk']))],
      dashDown: [
        f(R0, 0, 2, 17, 0, ['....kccdCCdkkk', '....kccddCCCsk', '....kttddkkkk', '...kCccdddDk', '...kkttkbbbk', '..ktttkkbbbk', '..kttk.kBBk', '..kkk..kkkk']),
        f(R1, 0, 2, 17, 0, ['....kccdCCdkkk', '....kccddCCCsk', '....kttddkkkk', '...kCccdddDk', '...kkttkbbbk', '..ktttkkbbbk', '..kttk.kBBk', '..kkk..kkkk'])
      ],
      climb: [
        f(HEAD, 1, 0, 14, -1, ['..kkk............', '.ksskkccdkk......', '.kssCCCCdCdk.....', '..kkCCCdddDk.....', '..ksskttddDk.....', '...kkcccddDk.....', '...kkbbbbkk......', '.kkbbbbkttk......', '.kBbkkkkttk......', '.kBtk..kttk......', '..kk.kkttk.......', '.....kttk........', '.....kkk.........']),
        f(HEAD, 1, -1, 13, -1, ['.................', '..kkkkccdkk......', '.kssCCCCdCdk.....', '.kssCCCddddk.....', '..kkkkttddDk.....', '...kkcccddDk.....', '...kkbbbbbk......', '..kkbbbkttk......', '.kBBbkkttk.......', '.kBtk.kttk.......', '..kk.kttk........', '.....kkkk........']),
        f(HEAD, 1, 0, 14, -1, ['..kk.............', '.kSSkkccdkk......', '.kkddccdCCdk.....', '..kkkCCCCCDk.....', '..kssCCttdDk.....', '..kskcccddDk.....', '...kktttkbbk.....', '.kkttttkbbbk.....', '.kttkkkkbbbk.....', '.kttk..kbbk......', '..kk.kkBBk.......', '.....kBtk........', '.....kkk.........']),
        f(HEAD, 1, -1, 13, -1, ['.................', '..kkkkccdkk......', '.kssCCCCdCdk.....', '.kssCCCddddk.....', '..kkkkttddDk.....', '...kkcccddDk.....', '...kkbbbbbk......', '..kkbbbkttk......', '.kBBbkkttk.......', '.kBtk.kttk.......', '..kk.kttk........', '.....kkkk........'])
      ],
      wall: [
        f(R0, 1, 0, 13, -1, ['.kkk.............', '.ksskkkkk........', '.kssCCCcdkk......', '..kkCCCCdddk.....', '...kkkccddDk.....', '....kttdddDk.....', '....kcccddDk.....', '..kkkbbbkttk.....', '.kBbbbbkkttk.....', '.kBtkkkkttk......', '..kk.kkttk.......', '.....kttk........', '.....kkk.........']),
        f(R1, 1, 0, 13, -1, ['.kkk.............', '.ksskkkkk........', '.kssCCCcdkk......', '..kkCCCCdddk.....', '...kkkccddDk.....', '....kttdddDk.....', '....kcccddDk.....', '..kkkbbbkttk.....', '.kBbbbbkkttk.....', '.kBtkkkkttk......', '..kk.kkttk.......', '.....kttk........', '.....kkk.........'])
      ],
      hurt: [f(HEAD, 3, 0, 14, 0, ['.....kk..........', '..kkkCckccdkk....', '.kssCCCCcddDk....', '.kkkkkkccddDk....', '......kttddDk....', '.....kcccddDk....', '..kkkkbbbbkk.....', '.kBbbbbbkttkk....', '.kBtkkkktttttk...', '..kk...kkkkttk...', '..........kttk...', '...........kk....'])],
      swing: [
        f(HEAD, 1, 0, 15, 0, sw1, [['back', 12, 1]]),
        f(B0, -1, 0, 15, 0, sw2, [], [[-9, 14, HP_AXE.out]], [[-9, 3, HP_CUT.over]]),
        f(B1, -2, 1, 15, 0, sw3, [], [[-5, 18, HP_AXE.low]], [[-9, 8, HP_CUT.low]])
      ],
      swingGold: [
        f(HEAD, 1, 0, 15, 0, sw1, [['hot', 12, 1]]),
        f(B0, -1, 0, 15, 0, sw2, [], [[-9, 14, HP_AXE.out]], [[-9, 3, HP_CUT.over]], HP_GOLD_CUT),
        f(B1, -2, 1, 15, 0, sw3, [], [[-5, 18, HP_AXE.low]], [[-9, 8, HP_CUT.low]], HP_GOLD_CUT)
      ],
      charge: [f(HEAD, 1, 1, 16, 0, chb, [['back', 12, 2]]), f(HEAD, 1, 1, 16, 0, chb, [['back', 12, 1]])],
      full: [f(HEAD, 1, 1, 16, 0, chb, [['hot', 12, 2]]), f(HEAD, 1, 1, 16, 0, chb, [['hot', 12, 1]])],
      stab: [f(R0, 0, 0, 15, 0, stB, [], [[5, 20, HP_AXE.down]], [[1, 24, HP_CUT.under]])],
      stabGold: [f(R0, 0, 0, 15, 0, stB, [], [[5, 20, HP_AXE.down]], [[1, 24, HP_CUT.under]], HP_GOLD_CUT)]
    };
    return hpCache;
  }
  function heroPal() {
    var base = NEU.engineLook && NEU.engineLook.hero && NEU.engineLook.hero.PAL;
    if (!base) return null;
    if (hpPalRef === base && hpPalMerged) return hpPalMerged;
    hpPalRef = base;
    hpPalMerged = Object.assign({}, base, HP_ADD);
    return hpPalMerged;
  }
  /* Pick the active hand-pixelled hero pose from player state. Returns { name, idx, flash } or null under reduced motion. */
  function heroPose() {
    if (!current || reduced) return null;
    var t = Math.floor(simClock * 60), sp = Math.abs(player.vx), name = 'idle', idx = 0;
    if (player.hurtFlash > 0) { name = 'hurt'; idx = 0; }
    else if (player.swing > 0) {
      if (player.swingDown) { name = player.swingPow === 2 ? 'stabGold' : 'stab'; idx = 0; }
      else { name = player.swingPow === 2 ? 'swingGold' : 'swing'; idx = Math.min(2, Math.floor((1 - player.swing / C.swing) * 3)); }
    } else if (player.charging) {
      name = player.chargeK >= 1 ? 'full' : 'charge'; idx = Math.floor(t / 5) % 2;
    } else if (player.st === 2) {
      if (Math.abs(player.dashX) > 0.2 || (player.dashX === 0 && player.dashY === 0)) { name = 'dash'; idx = Math.floor(t / 4) % 2; }
      else if (player.dashY < 0) { name = 'dashUp'; idx = 0; }
      else { name = 'dashDown'; idx = Math.floor(t / 4) % 2; }
    } else if (player.st === 1) {
      name = 'climb'; idx = Math.abs(player.vy) < 5 ? 0 : (((Math.floor(player.y / 9) % 4) + 4) % 4);
    } else if (player.duck) {
      name = (player.onGround && sp > 60) ? 'slide' : 'duck'; idx = 0;
    } else if (!player.onGround || player.stretch > 0) {
      if (player.slideDir !== 0) { name = 'wall'; idx = Math.floor(t / 6) % 2; }
      else if (player.vy < -70) { name = 'jump'; idx = 0; }
      else if (player.vy < 70) { name = 'top'; idx = 0; }
      else { name = 'fall'; idx = Math.floor(t / 5) % 2; }
    } else if (sp > 20) {
      if (player.vx * player.face < 0) { name = 'turn'; idx = 0; }
      else { name = 'run'; idx = Math.floor(player.walked / 7) % 6; }
    } else if (player.squash > 0) {
      name = 'land'; idx = player.squash > 0.06 ? 0 : 1;
    } else {
      name = 'idle'; idx = Math.floor(t / 24) % 2;
    }
    return { name: name, idx: idx, flash: player.hurtFlash > 0 };
  }
  function heroRowsNow(plain?) {
    var P = heroPoses();
    if (!P) return null;
    if (plain) return P.idle[0];
    var po = heroPose();
    if (!po) {
      /* reduced motion: still show functional pose (duck/climb/swing) without cycling */
      if (player.swing > 0) return (player.swingDown ? P.stab : P.swing)[player.swingDown ? 0 : 1];
      if (player.duck) return P.duck[0];
      if (player.st === 1) return P.climb[0];
      if (player.st === 2) return P.dash[0];
      return P.idle[0];
    }
    var arr = P[po.name] || P.idle;
    return arr[po.idx % arr.length];
  }
  /* a silhouette flood: paint(g) draws into a w x h scratch at (0, 0); the opaque pixels become col, then it is stamped at x, y */
  function tint(c, x, y, w, h, paint, col, a) {
    if (c && c.__pixiTint && NEU.gfx) return c.__pixiTint(x, y, w, h, paint, col, a);
    return false;
  }
  /* flashes dim instead of whitening under the calm-flash setting */
  function flashCol() { return NEU.settings && NEU.settings.flash ? { c: '#C8788C', a: 0.6 } : { c: '#FFFFFF', a: 1 }; }
  function heroPaint(g, x, y, face, moving) {
    var look = NEU.engineLook, rows = heroRowsNow(false), pal = heroPal();
    look.drawPlayer(g, x, y, face > 0 ? 'right' : 'left', player.walked || 0, !!moving && !reduced, 2, 1000, rows && pal ? { rows: rows, pal: pal, dy: 2 } : { settle: false });
  }
  function drawHero(c, wx, wy, face, moving, plain?) {
    var look = NEU.engineLook, rows = heroRowsNow(plain), pal = heroPal(), f;
    if (look && look.drawPlayer) {
      var x0 = wx | 0, y0 = wy | 0;
      look.drawPlayer(c, x0, y0, face > 0 ? 'right' : 'left', player.walked || 0, !!moving && !reduced, 2, 1000, rows && pal ? { rows: rows, pal: pal, dy: 2 } : { settle: player.squash > 0 && !reduced });
      if (!plain && !reduced && player.hurtFlash > 0) {
        f = flashCol(); c.globalAlpha = f.a;
        c.save(); c.translate(x0, y0);
        tint(c, -36, -68, 72, 74, function (g) { heroPaint(g, 36, 68, face, moving); }, f.c, 1);
        c.restore(); c.globalAlpha = 1;
      }
      return;
    }
    c.fillStyle = '#FF00FF';
    c.fillRect((wx - HW) | 0, (wy - HH) | 0, HW * 2, HH);
  }
  function clearLevelSlide() {
    if (levelSlide && NEU.engineTrans && NEU.engineTrans.active === levelSlide) NEU.engineTrans.cut();
    levelSlide = null;
  }
  /* death: the hero whitens and folds up into the ring (t 0..1 across the first 30% of the death timer) */
  function heroDissolve(c, wx, wy, face, t) {
    var f = flashCol();
    c.save(); c.translate(wx | 0, wy | 0); c.scale(1 + 0.3 * t, Math.max(0.05, 1 - t));
    tint(c, -36, -68, 72, 74, function (g) { heroPaint(g, 36, 68, face, false); }, f.c, f.a);
    c.restore(); c.globalAlpha = 1;
  }
  function open(id, opts) {
    var i, carry;
    if (!levels[id]) return false;
    if (NEU.boss) NEU.boss.open('plat');   /* latch the tier for this run (diff.js owns it) */
    clearLevelSlide();
    opts = opts || {};
    carry = live && opts.carry ? { vx: player.vx, vy: player.vy, dashes: player.dashes, face: player.face } : null;
    if (live) closeInner(true);
    if (!replaying) { clearPixiCaches(false); if (NEU.gfx) NEU.gfx.release('plat/room'); }
    current = cloneLevel(levels[id]); player = fresh(); simClock = 0;
    if (opts.spawn) current.spawn = opts.spawn;
    current.solids = current.entities.filter(function (e) { return e.solid; });
    player.x = (current.spawn.x + 0.5) * TILE; player.y = (current.spawn.y + 1) * TILE; player.hp = current.hp || 0;
    if (opts.face) player.face = opts.face;
    if (opts.wipe) player.wipe = Math.min(WIPE, opts.wipe);   /* a wipe-in over the first frames: a respawn lands on a covered screen */
    if (carry) {
      player.vx = carry.vx; player.vy = carry.vy;
      player.dashes = carry.dashes; if (!opts.face) player.face = carry.face;
    }
    accumulator = 0; afterimages = []; clearLatch(); live = true; paused = false; reduced = redNow(); if (overlay) overlay.hidden = false;
    if (current.chunked) { baked = null; for (i in chunks) if (i.indexOf(id + ':') !== 0) delete chunks[i]; chunkOrder = chunkOrder.filter(function (k) { return !!chunks[k]; }); }
    /* ponytail: per-room bake cache, dropped when a crumble breaks; a room bakes on its first open only */
    else if (bakeCache[id]) baked = bakeCache[id]; else { bake(); bakeCache[id] = baked; }
    sizeView(Math.round((window.innerWidth || 640) * (window.devicePixelRatio || 1)), Math.round((window.innerHeight || 360) * (window.devicePixelRatio || 1)));
    placeCamera(-1);
    cel = null; if (current.cel && NEU.cel) celBoot();
    if (current.onOpen) current.onOpen(opts);
    prevX = player.x; prevY = player.y; prevCamX = camera.x; prevCamY = camera.y;
    NEU.activeMinigame = 'plat';
    if (NEU.kernel && NEU.kernel.current() !== 'plat') NEU.kernel.push('plat');
    draw();
    dbg('open ' + id + ' @' + current.spawn.x + ',' + current.spawn.y + (current.quickRespawn ? ' quick' : '') + (NEU.boss ? ' tier ' + NEU.boss.tier : ''));
    dbgT('plat');
    return true;
  }
  function snapCanvas() { return NEU.gfx && NEU.gfx.mounted === 'plat' ? NEU.gfx.snapshot() : canvas; }
  /* D4: change level with the shared snapshot slide. Same engineTrans 'slide'
     used by the engine rooms, but driven from the platformer's own draw/tick so
     the incoming mountain frame is the outgoing picture's neighbour. */
  function slideOpen(id, opts) {
    opts = opts || {};
    if (!levels[id]) return false;
    var ms = opts.ms == null ? 400 : opts.ms;
    if (reduced || !NEU.engineTrans || NEU.engineTrans.active || !document.createElement || !canvas || !ctx) return open(id, opts);
    var src1 = snapCanvas(), before: any = mk(src1.width, src1.height), c = before.getContext('2d');
    before.__neuStatic = true;
    if (c) c.drawImage(src1, 0, 0);
    if (!open(id, opts)) return false;
    var src2 = snapCanvas(), after: any = mk(src2.width, src2.height), c2 = after.getContext('2d');
    after.__neuStatic = true;
    if (c2) c2.drawImage(src2, 0, 0);
    levelSlide = NEU.engineTrans.start('slide', before, opts.dir || 'right', false, after, { ms: ms });
    return true;
  }
  /* B4/J3: the themed dungeon entry — same snapshot driver as slideOpen, 'mode:dungeon' instead of 'slide'. */
  function dungeonFall(open) {
    if (!NEU.engineTrans || NEU.engineTrans.active || !document.createElement || !canvas || !ctx) return open();
    var before = NEU.kernel && NEU.kernel.bridge ? NEU.kernel.bridge() : null;
    if (before) (before as any).__neuStatic = true;
    if (!open()) return false;
    var src2 = snapCanvas(), after: any = mk(src2.width, src2.height), c2 = after.getContext('2d');
    after.__neuStatic = true;
    if (c2) c2.drawImage(src2, 0, 0);
    levelSlide = NEU.engineTrans.start('mode:dungeon', before, 'down', redNow(), after);
    return true;
  }
  function cloneLevel(src) {
    var out: any = {}, k;
    for (k in src) if (Object.prototype.hasOwnProperty.call(src, k) && k !== 'entities') out[k] = src[k];
    out.entities = src.entities.map(function (e) { var v: any = {}, p; for (p in e) if (Object.prototype.hasOwnProperty.call(e, p)) v[p] = e[p]; return v; });
    return out;
  }
  function closeInner(keepGfx) {
    if (!live) return;
    if (NEU.boss) NEU.boss.close('plat');
    clearLevelSlide();
    dbg('close ' + (current ? current.id : '-') + (keepGfx ? ' swap' : ''));
    if (dashFires) dbg('dash fires ' + dashFires);
    dashFires = 0; dashLogAt = -1e9; tierLogged = false;
    dbgT('plat');
    live = false; cel = null; clearLatch();
    /* release first: it draws one last frame, which still uses the tint filters (closing during a hurt flash threw here) */
    if (!keepGfx && !replaying) { if (NEU.gfx) NEU.gfx.release('plat'); clearPixiCaches(true); }
    if (overlay) overlay.hidden = true;
    if (current && current.onClose) current.onClose();
    if (NEU.activeMinigame === 'plat') NEU.activeMinigame = null;
    if (!keepGfx && NEU.kernel && NEU.kernel.current() === 'plat') NEU.kernel.pop();
  }
  function close() { closeInner(false); }
  function tick(dt) {
    if (!live || paused) return;
    if (NEU.tphud && NEU.tphud.photoFrozen) return; /* P2-8: kernel dt still advances outside, accumulator untouched */
    /* dt arrives in ms (kernel rAF delta); convert to seconds before the 0.25 s clamp, or every frame adds 0.00025 s and the hero never moves */
    accumulator += Math.min(0.25, Math.max(0, dt) / 1000) * (current.slow ? current.slow() : 1);
    var n = 0;
    var as;
    while (accumulator >= STEP && n++ < MAX_STEPS && live) {
      var inp = latchedInput();
      as = current.assist ? current.assist(inp) : null;   /* a level's assist (the Bot tier) may speak for the hero when no real key is held */
      if (as && !assistLogged) { assistLogged = true; dbg('tier assist on'); }
      step(STEP, as || inp);
      if (ticked) clearLatch();
      accumulator -= STEP;
    }
    if (levelSlide && NEU.engineTrans && NEU.engineTrans.active) NEU.engineTrans.step(dt / 1000);
    draw();
  }
  function replay(id, recording, opts) {
    var oldLevel = current, oldPlayer = player, oldLive = live, oldPaused = paused;
    var oldAccumulator = accumulator, oldClock = simClock, oldImages = afterimages, oldBaked = baked;
    var oldStack = NEU.kernel ? NEU.kernel.stack.slice() : null;
    var oldMini = NEU.activeMinigame, oldSlide = levelSlide, oldCel = cel;
    replaying = true;
    levelSlide = null;
    dbg('replay start ' + id + ' segments=' + recording.length);
    if (!open(id, opts)) { dbg('replay end ' + id + ' open-failed'); replaying = false; levelSlide = oldSlide; return { reached: false, deaths: 0, frames: 0 }; }
    var frames = 0, deaths = 0, i, j, pair, state, wasDead = false;
    for (i = 0; i < recording.length; i++) {
      pair = recording[i];
      for (j = 0; j < pair[0]; j++) { state = step(STEP, pair[1]); frames++; if (state.dead && !wasDead) deaths++; wasDead = state.dead; if (current.exited) break; }
      if (current.exited) break;
    }
    var reached = !!current.exited, end = getState();
    replaying = false;
    live = oldLive; current = oldLevel; player = oldPlayer; paused = oldPaused;
    cel = null;
    if (oldCel && NEU.cel) { var cx0 = player.x, cy0 = player.y; celAttach(oldCel); NEU.cel.put({ x: cx0 / 2, y: cy0 / 2 }); celPull(); }   /* the live level's kernel comes back where the hero stands */
    accumulator = oldAccumulator; simClock = oldClock; afterimages = oldImages; baked = oldBaked; levelSlide = oldSlide;
    if (oldStack && NEU.kernel) { NEU.kernel.stack.length = 0; for (i = 0; i < oldStack.length; i++) NEU.kernel.stack.push(oldStack[i]); }
    NEU.activeMinigame = oldMini;
    dbg('replay end ' + id + ' reached=' + reached + ' deaths=' + deaths + ' frames=' + frames);
    if (overlay) overlay.hidden = !live; return { reached: reached, deaths: deaths, frames: frames, end: end };
  }
  function getStateSafe() { return live ? getState() : null; }
  function routed(e) {
    /* keys.ts already rewrites trusted remapped keys into synthetic events in capture phase */
    if (e.__neuRouted) return e.key;
    var r = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (r.swallow) return null;
    return r.to;
  }
  function onTop() { return !NEU.kernel || NEU.kernel.current() === 'plat'; }
  function onKey(e) {
    var k, down;
    if (!live || !onTop()) return;
    if (NEU.tphud && NEU.tphud.photoFrozen) return; /* P2-8: look keys belong to photo mode, never arm the hero */
    k = routed(e);
    if (k == null) return;
    down = e.type === 'keydown';
    if (current.key && current.key(k, down)) { e.preventDefault(); return; }
    /* Universal R: plat respawns on demand, not only on death — the same
       verb the walk room resets and cel respawns with. */
    if ((k === 'r' || k === 'R') && down && !e.repeat && current) { e.preventDefault(); respawn(); return; }
    if (k === 'Escape' && down) { close(); e.preventDefault(); return; }
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = down;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = down;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = down;
    if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = down;
    if (k === ' ' || k === 'Space' || k === 'Spacebar') { keys.jump = down; if (down && !e.repeat) keyLatch.jump = true; }
    if (k === 'x' || k === 'X') { keys.dash = down; if (down && !e.repeat) keyLatch.dash = true; }
    if (k === 'Shift') keys.grab = down;
    if (k === 'z' || k === 'Z') { keys.melee = down; if (down && !e.repeat) keyLatch.melee = true; }
    if (down && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'x', 'X'].indexOf(k) >= 0) e.preventDefault();
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  function feetOn(e) { return player.onGround && Math.abs(player.y - e.y * TILE) < 1 && player.x + HW > e.x * TILE && player.x - HW < e.x * TILE + TILE; }
  function climbing(e) { return player.st === 1 && Math.floor((player.x + player.face * (HW + 1)) / TILE) === Math.floor(e.x) && player.y - HH < e.y * TILE + TILE && player.y > e.y * TILE; }
  kinds.refill = { touch: function (e) { if (!(e.t0 > 0)) { refill(); e.t0 = 2.5; } }, tick: function (e, dt) { if (e.t0 > 0) { e.t0 -= dt; if (e.t0 <= 0) e.t0 = 0; } } };
  kinds.spring = { touch: function (e) {
    if (player.vy >= 0 && player.y >= (e.y + 1) * TILE - 12 && Math.abs(player.x - (e.x + 0.5) * TILE) < HW + 8) {
      player.vy = C.spring; player.varJump = C.springVar; player.varSpeed = player.vy; player.st = 0; player.dashAttack = 0; refill(); e.flash = 0.25;
    } }, tick: function (e, dt) { if (e.flash > 0) e.flash = Math.max(0, e.flash - dt); } };
  /* a zip block carries whoever stands on it */
  kinds.zip = { touch: function (e) { if (!e.go) { e.go = true; e.returning = false; e.wait = 0.2; e.sx = e.x; e.sy = e.y; } }, tick: function (e, dt) {
    var tx, ty, ox = e.x, oy = e.y, ride = feetOn(e);
    if (!e.go) return;
    if (e.wait > 0) { e.wait -= dt; return; }
    tx = e.returning ? e.sx : (e.targetX == null ? e.sx : e.targetX); ty = e.returning ? e.sy : (e.targetY == null ? e.sy - 4 : e.targetY);
    e.x = approach(e.x, tx, dt * 3); e.y = approach(e.y, ty, dt * 3);
    if (ride && !cel) { player.x += (e.x - ox) * TILE; player.y += (e.y - oy) * TILE; }
    if (Math.abs(e.x - tx) < 0.05 && Math.abs(e.y - ty) < 0.05) { if (e.returning) e.go = false; else e.returning = true; }
  } };
  /* BLUE WING (WO-DGN): a hanging lamp/chains that swings as a moving platform and
     carries whoever stands on it. One kinds record, no new movement branches. */
  kinds.chainplat = { touch: function (e) { if (!e.go) { e.go = true; e.ph = e.phase || 0; } }, tick: function (e, dt) {
    if (!e.go) return;
    var ox = e.x, oy = e.y;
    e.ph += dt * (e.spd || 1.5);
    e.x = e.ax + Math.sin(e.ph) * (e.sw || 2);
    e.y = e.ay + (1 - Math.cos(e.ph)) * (e.drop || 0.25);
    if (feetOn(e) && !cel) { player.x += (e.x - ox) * TILE; player.y += (e.y - oy) * TILE; }
  }, draw: function (c, px, py, e) {
    var i;
    for (i = 1; i <= 7; i++) fr(c, px + 7, py - i * TILE, 2, 6, i & 1 ? '#6A6878' : '#9A98A8');
    fr(c, px, py + 2, 16, 5, '#2E2C38'); fr(c, px + 1, py + 2, 14, 2, '#8A88A0');
    fr(c, px + 2, py + 7, 12, 1, '#D8D4E8'); fr(c, px + 7, py - 2, 2, 4, '#FFC860');
  } };
  /* PINK WING (WO-DGN): a telegraphed crumbling floor — 0.4 s shake, then it falls
     and respawns after 3 s. Respawn, never mining: the tile is never destroyed. */
  kinds.dgncrumb = { tick: function (e, dt) {
    var on;
    if (e.bounce > 0) e.bounce = Math.max(0, e.bounce - dt);
    if (!e.cs) { on = feetOn(e); if (on || climbing(e)) { e.cs = 1; e.ct = 0.4; e.top = on; } return; }
    if (e.cs === 1) {
      e.ct -= dt;
      if (e.ct <= 0 || (e.top && e.ct < 0.2 && !feetOn(e))) { e.cs = 2; e.ct = 3; e.dead = true; }
      return;
    }
    if (e.ct > 0) { e.ct -= dt; return; }
    if (!overlapsHero(e)) { e.cs = 0; e.dead = false; e.bounce = 0.25; }
  } };
  /* CrumblePlatform.cs: standing shakes 0.2 s (climbing 3 x 0.2), then up to 0.4 s more that ends early when you step off;
     then it falls, and after 2 s it returns once nothing overlaps it */
  kinds.crumble = { tick: function (e, dt) {
    var on;
    if (e.bounce > 0) e.bounce = Math.max(0, e.bounce - dt);
    if (!e.cs) { on = feetOn(e); if (on || climbing(e)) { e.cs = 1; e.ct = on ? 0.6 : 1; e.top = on; } return; }
    if (e.cs === 1) {
      e.ct -= dt;
      if (e.ct <= 0 || (e.top && e.ct < 0.4 && !feetOn(e))) { e.cs = 2; e.ct = 2; e.dead = true; }
      return;
    }
    if (e.ct > 0) { e.ct -= dt; return; }
    if (!overlapsHero(e)) { e.cs = 0; e.dead = false; e.bounce = 0.25; }
  } };
  function overlapsHero(e) { return player.x + HW > e.x * TILE && player.x - HW < e.x * TILE + TILE && player.y > e.y * TILE && player.y - HH < e.y * TILE + TILE; }
  kinds.pogo = { touch: function (e, input, melee) { if (player.swing > 0 && input.down && player.vy > 0) { bounce(); e.dead = e.once ? true : e.dead; } } };
  kinds.checkpoint = { touch: function (e) {
    current.spawn = { x: e.x, y: e.y - 1 };
    if (e.active) return;
    e.active = true;
    dbg('checkpoint ' + e.x + ',' + e.y + (e.id ? ' ' + e.id : ''));
    if (!replaying && current.onCheckpoint) current.onCheckpoint(e);
  } };
  kinds.exit = { touch: function () { current.exited = true; if (!replaying && typeof current.onExit === 'function') current.onExit(); } };
  kinds.coin = { touch: function (e) { e.dead = true; if (!replaying && NEU.save && NEU.save.addCoins && !NEU.save.flagged('plat_coin:' + e.id)) { NEU.save.addCoins(1); NEU.save.flag('plat_coin:' + e.id, 1); } } };
  kinds.npc = { touch: function (e, input, melee) { if (melee && NEU.talk) NEU.talk(e.lines || [e.text || '...'], e.who || 'narr'); } };
  kinds.door = { touch: function (e, input, melee) { if (!melee) return; var ok = !e.locked || (NEU.save && (NEU.save.flagged(e.locked) || NEU.save.has(e.locked))); if (ok) { e.dead = true; } else if (NEU.talk) NEU.talk([e.waits || ('It waits for ' + e.locked + '.')], 'narr'); } };
  kinds.barrier = { touch: function () {} };

  var api: any = { level: level, open: open, slideOpen: slideOpen, dungeonFall: dungeonFall, close: close, running: function () { return live; },
    painters: painters, spr: spr, ell: ell, mod: mod, spike: spikeShape, glow: glow, fr: fr,
    mk: mk, C: C, hw: HW, hh: HH,
    hash: function (x, y, z) {
      var h = (x * 374761393 + y * 668265263 + (z || 0) * 2147483647) | 0;
      h = (h ^ (h >>> 13)) * 1274126177 | 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    },
    reduced: redNow, bakedCanvas: function () { return baked; },
    /* bake a room into the cache without opening it; restores the live level */
    prebake: function (id) {
      var keepLevel = current, keepBaked = baked;
      if (levels[id] && !bakeCache[id] && !levels[id].chunked) { current = cloneLevel(levels[id]); current.solids = []; bake(); bakeCache[id] = baked; }
      current = keepLevel; baked = keepBaked;
    },
    /* PLAN 9.1: CSS px where a terraria level's spawn stands once opened at this window size (same camera and rounding as placeCamera and draw) */
    spawnScreen: function (id) {
      var L = levels[id], dpr = window.devicePixelRatio || 1, w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr), s, vw, vh, px, py, cx, cy, s0;
      if (!L || L.view !== 'terraria') return null;
      s = zoomOf(L, h); vw = Math.ceil(w / s); vh = Math.ceil(h / s);
      px = (L.spawn.x + 0.5) * TILE; py = (L.spawn.y + 1) * TILE;
      cx = Math.round(clamp(px + 24 - vw / 2, 0, Math.max(0, L.w * TILE - vw)));
      cy = Math.round(clamp(py - HH - vh / 2, 0, Math.max(0, L.h * TILE - vh)));
      if (L.camBox) {
        s0 = L.camBox({ x: px, y: py, vy: 0, onGround: true });
        if (!s0.free) { cx = Math.round(clamp(boxed(px + 24 - vw / 2, s0.x0, s0.x1, vw), 0, Math.max(0, L.w * TILE - vw))); cy = Math.round(clamp(boxed(py - HH - vh / 2, s0.y0, s0.y1, vh), 0, Math.max(0, L.h * TILE - vh))); }
      }
      return { x: (Math.round((w - vw * s) / 2) + (px - cx) * s) / dpr, y: (Math.round((h - vh * s) / 2) + (py - cy) * s) / dpr };
    },
    view: function () { return { w: view.w, h: view.h, scale: view.scale }; },
    backdrop: null, live: null, foreground: null, hud: null, skin: null,
    get state() { return getStateSafe(); }, step: step, replay: replay, tick: tick,
    setHold: function (on) { if (player) { player.hold = !!on; if (on) { player.vx = player.vy = 0; player.st = 0; } } },
    holding: function () { return !!(player && player.hold); },
    setFlight: function (on) { if (player) { player.flying = !!on; if (!on) player.vy = Math.max(player.vy, 0); } }, flying: function () { return !!(player && player.flying); },
    hurt: hurt, die: die, heal: function (n) { if (current && current.hp) player.hp = Math.min(current.hp, player.hp + n); },
    grantInvuln: function (s) { if (player) player.inv = Math.max(player.inv || 0, s || 0); },
    hero: function () { return player; }, celOn: function () { return !!cel; }, level0: function () { return current; },
    wind: windNow, time: function () { return simClock; },
    solid: function (tx, ty) { return !!current && solidCell(cell(tx, ty)); }, cell: function (tx, ty) { return current ? cell(tx, ty) : '#'; },
    replaying: function () { return replaying; },
    snap: function () { if (current) placeCamera(-1); }, fallOf: fallOf, dropChunks: function () { chunks = {}; chunkOrder = []; if (!replaying && NEU.gfx) pixiRelease('plat/room/chunk'); }, ent: function (t, c, x, y, e, now) { if (ENT[t]) ENT[t](c, x, y, e, now || 0); },
    levelId: function () { return current ? current.id : ''; },
    /* the studio edits levels[id] (rows, entities), then the run goes on where you stand: what you opened or took stays so */
    rebuild: function (id?) {
      var L = levels[id || (current && current.id)], old = {}, n, h;
      if (!L) return;
      level(L.id, L); delete bakeCache[L.id];
      if (!current || !live || current.id !== L.id) return;
      current.entities.forEach(function (e) { old[e.id] = e; });
      n = cloneLevel(L);
      n.entities.forEach(function (e) { var o = old[e.id]; if (o) { e.dead = o.dead; if (o.active) e.active = o.active; } });
      current.grid = n.grid; current.w = n.w; current.h = n.h; current.entities = n.entities;
      current.solids = current.entities.filter(function (e) { return e.solid; });
      chunks = {}; chunkOrder = []; if (NEU.gfx) pixiRelease('plat/room');
      if (current.chunked) baked = null; else bake();
      if (cel) { h = { x: player.x / 2, y: player.y / 2, sx: player.vx / 2, sy: player.vy / 2 }; celBoot(); NEU.cel.put(h); celPull(); }
      prevX = player.x; prevY = player.y; prevCamX = camera.x; prevCamY = camera.y; draw();
    },
    get levels() { return levels; }, _kinds: kinds,
    cam: function () { return { x: camera.x, y: camera.y }; },
    /* the hero at the frame's own place, in world px: a framed fight calls it after its boss */
    heroFront: function (c) { if (live && !replaying) paintHero(c, heroX, heroY, reduced ? 0 : performance.now(), true); },
    /* P2-8 photo look: hard-clamped to the level rect, draws one frozen frame */
    panCam: function (dx, dy, pad?) {   /* pad: world px the studio panel covers on the right */
      if (!current || !live) return false;
      var top = Math.min(0, (current.h * TILE - view.h) / 2);   /* a level lower than the view stands in its middle */
      var nx = clamp(camera.x + dx, 0, Math.max(0, current.w * TILE - view.w + (pad || 0))), ny = clamp(camera.y + dy, top, Math.max(top, current.h * TILE - view.h));
      if (nx === camera.x && ny === camera.y) return false;
      camera.x = nx; camera.y = ny; prevCamX = nx; prevCamY = ny; draw();
      return true;
    },
    /* the render alpha camera, hero and (dgn-foes) bodies share: prev step to this step */
    forgive: forgive,
    litOn: litOn, pose: heroPose, tint: tint, flashCol: flashCol, alpha: function () { return reduced || !ticked ? 1 : Math.min(1, accumulator / STEP); } };
  NEU.plat = api;
  if (NEU.kernel) NEU.kernel.register('plat', {
    canvas: canvas, tick: tick, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'plat' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
  });
  document.addEventListener('keydown', function (e) {
    var k;
    if (!live || !onTop()) return;
    k = routed(e);
    if (k === 'Escape' && !(current && current.key)) paused = true;
  });
})();
