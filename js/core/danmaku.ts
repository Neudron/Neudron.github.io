/* danmaku.js — shared bullet-hell layer.
   ───────────────────────────────────────────────────────────────────
   Extracted from bullet.js, boss-scal.js and boss-polt.js.
   One implementation of the soul, i-frames, death shatter, arena math,
   and bullet movement/collision.                                    */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  /* Debugger summaries (guarded): counts only, emitted on fight close /
     thresholds / state edges — never per bullet or per frame. */
  var dbgDeaths = 0, dbgCapHits = 0, dbgDeathOpen = false;
  function dbgDeathHit() { if (!dbgDeathOpen) { dbgDeathOpen = true; dbgDeaths++; } }
  function dLog(msg) {
    var d = NEU.debugger;
    if (!d || !d.log) return false;
    try { d.log('danmaku', msg); } catch (e) {}
    return true;
  }
  function dState(F) {
    var d = NEU.debugger;
    if (!d || !d.log || !F || typeof F !== 'object') return null;
    if (!F._dbg) F._dbg = { hurt: 0, graze: 0, grazeLen: (F.grazes ? F.grazes.length : 0), grazeNext: 25,
      dash: 0, dashBuf: 0, focus: !!F.focus, tint: F.dashI > 0 ? 'dash' : 'normal',
      deaths0: dbgDeaths, cap0: dbgCapHits, closed: false };
    return F._dbg;
  }
  function dTint(F, on) {
    var s = dState(F), t = on ? 'dash' : 'normal';
    if (!s || s.tint === t) return;
    s.tint = t; dLog('tint ' + t);
  }
  function closeFight(F, why?) {
    var s = dState(F);
    if (!s || s.closed) return;
    s.closed = true;
    dLog('fight-close ' + (why || 'end') + ' hurt=' + s.hurt + ' deaths=' + Math.max(0, dbgDeaths - s.deaths0) +
      ' grazes=' + s.graze + ' dash=' + s.dash + ' dashBuf=' + s.dashBuf +
      ' capHits=' + Math.max(0, dbgCapHits - s.cap0) + ' clock=' + ((F.clock || 0).toFixed(1)));
  }

  var HEART = [
    '.##.##.',
    '#######',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '...#...'
  ];

  var COL_BONE = '#EDE7DE';
  var COL_VOID = '#08080B';
  /* One authority for the true hitbox and the graze band. Every fight reads
     these instead of keeping its own copy (VIP-12: no second hitbox owner).
     GRAZE_R is the band's width outside the hitbox edge (P1-9: one rule). */
  var SOUL_R = 3.2;
  var GRAZE_R = 8;
  /* Boss bar: the invulnerable state is plated gold, never a grey fill. */
  var BAR_GOLD = '#E8B83C';
  var BAR_GOLD_LIT = '#FFE08A';
  var BAR_GOLD_DARK = '#7A5A12';

  function stamp(ctx, rows, cx, cy, s, on, off?) {
    var h = rows.length, w = rows[0].length;
    var x0 = Math.round(cx - w * s / 2), y0 = Math.round(cy - h * s / 2);   /* nearest px: the sprite centre lands on the rounded soul centre, not a truncated one */
    /* One colour for the whole sprite unless an off colour can change a
       cell. Same pixels as before, with fewer fillStyle writes. */
    if (!off) ctx.fillStyle = on;
    for (var r = 0; r < h; r++) {
      for (var c = 0; c < w; c++) {
        var ch = rows[r][c];
        if (ch === '.') continue;
        if (off) ctx.fillStyle = ch === 'o' ? off : on;
        ctx.fillRect(x0 + c * s, y0 + r * s, s, s);
      }
    }
  }

  function drawSoul(ctx, x, y, inv, col) {
    if (NEU.juice && NEU.juice.noFlash) {
      if (inv > 0) {
        ctx.globalAlpha = 0.45;
        stamp(ctx, HEART, x, y, 2, col || cols().soul);
        ctx.globalAlpha = 1;
        return;
      }
    }
    if (inv > 0 && ((inv * 14) | 0) % 2 !== 0) return;
    stamp(ctx, HEART, x, y, 2, col || cols().soul);
  }

  function stampPixi(root, rows, cx, cy, s, on, off?, alpha?) {
    var gfx = NEU.gfx;
    if (!gfx || !root) return;
    var pixi = gfx.pixi, h = rows.length, w = rows[0].length;
    var x0 = Math.round(cx - w * s / 2), y0 = Math.round(cy - h * s / 2);   /* nearest px: the sprite centre lands on the rounded soul centre, not a truncated one */
    var a = alpha === undefined ? 1 : alpha;
    if (a <= 0) return;
    if (!off && String(on).indexOf('rgba') !== 0) {
      var tex = gfx.texture('shared/danmaku/stamp/' + s + '/' + rows.join('|'), function () {
        var c = document.createElement('canvas');
        c.width = w * s; c.height = h * s;
        var g = c.getContext('2d');
        g.fillStyle = '#FFFFFF';
        for (var r = 0; r < h; r++) {
          for (var col = 0; col < w; col++) {
            if (rows[r][col] !== '.') g.fillRect(col * s, r * s, s, s);
          }
        }
        return c;
      });
      tex.source.scaleMode = 'nearest';
      var sp = new pixi.Sprite(tex);
      sp.x = x0; sp.y = y0; sp.tint = on; sp.alpha = a;
      root.addChild(sp);
      return;
    }
    var g = new pixi.Graphics();
    for (var r = 0; r < h; r++) {
      for (var c = 0; c < w; c++) {
        var ch = rows[r][c];
        if (ch === '.') continue;
        g.rect(x0 + c * s, y0 + r * s, s, s).fill({ color: (off && ch === 'o') ? off : on, alpha: a });
      }
    }
    root.addChild(g);
  }

  function drawSoulPixi(root, x, y, inv, col?) {
    if (!NEU.gfx || !root) return;
    if (NEU.juice && NEU.juice.noFlash) {
      if (inv > 0) {
        stampPixi(root, HEART, x, y, 2, col || cols().soul, undefined, 0.45);
        return;
      }
    }
    if (inv > 0 && ((inv * 14) | 0) % 2 !== 0) return;
    stampPixi(root, HEART, x, y, 2, col || cols().soul);
  }

  function arena(w, h, maxW, maxH, padY) {
    var winW = w || window.innerWidth || 800;
    var winH = h || window.innerHeight || 600;
    var AW = Math.min(maxW || 760, winW - 48);
    var AH = Math.min(maxH || 520, winH - 190);
    var AX = ((winW - AW) / 2) | 0;
    var AY = ((winH - AH) / 2 + (padY !== undefined ? padY : 22)) | 0;
    return { AX: AX, AY: AY, AW: AW, AH: AH };
  }

  /* View scale for a fight laid out in logical px: the largest quarter step
     of DEVICE px that fits needW x needH, so the box is the same share of the
     screen at every resolution and browser zoom (device px do not change with
     zoom). No floor at 1: a small or zoomed-in window shrinks the whole fight
     uniformly instead of squashing the arena; below 1 device px it is not
     stepped, so a 600 px tall laptop window loses 6%, not 25%. */
  function viewScale(vw, vh, dpr, needW, needH) {
    var d = dpr || 1, r = Math.min(vw / needW, vh / needH) * d;
    return Math.max(0.25, r < 1 ? r : Math.floor(r * 4 + 1e-6) / 4) / d;
  }

  /* ── the camera of a boss fight ──────────────────────────────────
     The box is laid out small, in the middle of the screen; this brings it
     closer. On its own it takes the biggest quarter step at which the whole
     box fits between the boss bar and the player's panel. The player's zoom
     (opt_fightZoom, 50..200 %) multiplies that; past the fit, it follows the
     soul. Only the world goes through it: x, y, z place a container, and AX,
     AY, AW, AH are the part of the box that is on screen, for the HUD. */
  var CAM_TOP = 52, CAM_BOT = 80, CAM_SIDE = 72, camZ = 0, camX = 0, camY = 0, camT = 0;
  function zoomPct() {
    var v = NEU.save && NEU.save.flag ? Number(NEU.save.flag('opt_fightZoom')) : 0;
    return v >= 50 && v <= 200 ? v : 100;
  }
  function setZoom(v) { if (NEU.save && NEU.save.flag) NEU.save.flag('opt_fightZoom', Math.max(50, Math.min(200, Math.round(v / 25) * 25))); }
  function cam(a, w, h, sx, sy, bot?, whole?) {   // whole: a menu is up in the box, so none of it may be cut off
    if (!bot) { var strip = document.getElementById('tphud'); bot = strip && !strip.hidden ? 180 : CAM_BOT; }   // the player's panel sits above the TP strip
    var sw = w - CAM_SIDE * 2, sh = h - CAM_TOP - bot, now = performance.now(), dt = (now - camT) / 1000;
    var z = Math.max(1, Math.max(1, Math.floor(Math.min(sw / a.AW, sh / a.AH) * 4 + 0.001) / 4) * (whole ? Math.min(100, zoomPct()) : zoomPct()) / 100);
    if (dt > 0.5 || !camZ || (NEU.motion && NEU.motion.reduced())) { camZ = z; camX = sx; camY = sy; }
    else { camZ += (z - camZ) * (1 - Math.exp(-dt * 12)); camX += (sx - camX) * (1 - Math.exp(-dt * 8)); camY += (sy - camY) * (1 - Math.exp(-dt * 8)); }
    if (Math.abs(z - camZ) < 0.004) camZ = z;
    camT = now; z = camZ;
    var W = a.AW * z, H = a.AH * z, x = a.AX, y = a.AY;
    if (z > 1) {
      x = W <= sw ? (w - W) / 2 : Math.max(w - CAM_SIDE - W, Math.min(CAM_SIDE, w / 2 - (camX - a.AX) * z));
      y = H <= sh ? Math.max(CAM_TOP, Math.min(h - bot - H, (h - H) / 2 + 24)) : Math.max(h - bot - H, Math.min(CAM_TOP, CAM_TOP + sh / 2 - (camY - a.AY) * z));
    }
    x = Math.round(x); y = Math.round(y);
    var l = Math.max(x, Math.min(x, CAM_SIDE) < CAM_SIDE && z > 1 ? CAM_SIDE : x), t = z > 1 ? Math.max(y, CAM_TOP) : y;
    if (NEU.gfx && NEU.gfx.sharp) NEU.gfx.sharp = {};   // this frame says what is on it
    return seen = { z: z, x: x - a.AX * z, y: y - a.AY * z, AX: l, AY: t,
             AW: Math.min(x + W, z > 1 ? w - CAM_SIDE : x + W) - l, AH: Math.min(y + H, z > 1 ? h - bot : y + H) - t };
  }
  /* Small text at x, y, w, h stays out of the screen's pixel grid. inBox: the numbers are the box's own, seen through the camera. */
  var seen: any = { z: 1, x: 0, y: 0 };
  function sharp(name, x, y, w, h, inBox?) {
    var g = NEU.gfx, c = inBox ? seen : { z: 1, x: 0, y: 0 };
    if (g && g.sharp) g.sharp[name] = [c.x + x * c.z, c.y + y * c.z, w * c.z, h * c.z];
  }
  /* a container on `stage` that sees through it */
  function camLayer(stage, c) {
    var n = new NEU.gfx.pixi.Container();
    n.position.set(c.x, c.y); n.scale.set(c.z); stage.addChild(n);
    NEU.gfx.zoom = c.z;
    return n;
  }
  /* The wheel, or + and -, in the middle of a fight. */
  var wheelSum = 0;
  function inFight(e) {
    var k = NEU.kernel && NEU.kernel.current ? NEU.kernel.current() : '';
    return !e.ctrlKey && !e.metaKey && (k === 'scal' || k === 'polt' || k === 'exo' || k === 'draedon') && !(e.target && e.target.closest && e.target.closest('.menu, .sett, .dev, .studio, input, textarea'));
  }
  if (window.addEventListener) window.addEventListener('wheel', function (e) {
    if (!inFight(e)) return;
    wheelSum = wheelSum * e.deltaY < 0 ? e.deltaY : wheelSum + e.deltaY;
    if (Math.abs(wheelSum) < 50) return;       // a trackpad sends many small ones
    setZoom(zoomPct() - 25 * Math.sign(wheelSum)); wheelSum = 0;
  }, { passive: true });
  if (window.addEventListener) window.addEventListener('keydown', function (e) {
    var d = e.key === '+' || e.key === '=' ? 25 : e.key === '-' ? -25 : 0;
    if (d && inFight(e)) setZoom(zoomPct() + d);
  });

  /* Boss arena: 760x500 at <=800px tall, scaled up to 1.4x on taller
     viewports so the fight fills the screen (A14). One authority so polt,
     exo, draedon and the twins' sub-arenas all agree on the geometry. */
  function arenaFor(w, h) {
    var winH = h || window.innerHeight || 600;
    var k = Math.min(1.4, Math.max(1, winH / 800));
    return arena(w, h, (760 * k) | 0, (500 * k) | 0, 20);
  }

  function rimRectPixi(g, c, x, y, w, h, d, alpha = 1) {
    g.rect(x - d, y - d, w + d * 2, d).rect(x - d, y + h, w + d * 2, d)
      .rect(x - d, y, d, h).rect(x + w, y, d, h).fill({ color: c, alpha: alpha });
  }

  /* The boss rim stays outside the rectangle used for movement and the Pixi mask. */
  function arenaRimPixi(g, x, y, w, h, rim, highlight, pulse) {
    rimRectPixi(g, rim, x - 6, y - 6, w + 12, h + 12, 8, 0.1 + 0.1 * pulse);
    rimRectPixi(g, rim, x - 3, y - 3, w + 6, h + 6, 3, 0.2 + 0.15 * pulse);
    rimRectPixi(g, rim, x, y, w, h, 3);
    rimRectPixi(g, highlight, x, y, w, h, 1);
  }

  function shot(list, x, y, vx, vy, r, colour, kind, maxCap) {
    if (list.length >= (maxCap || 900)) {
      dbgCapHits++;
      if (dbgCapHits === 1 || dbgCapHits % 100 === 0) dLog('bullet-cap hits=' + dbgCapHits + ' cap=' + (maxCap || 900));
      return null;
    }
    var b = {
      x: x, y: y,
      vx: vx, vy: vy,
      r: r || 4,
      c: colour || COL_BONE,
      k: kind || 0,
      age: 0
    };
    list.push(b);
    return b;
  }

  function step(list, dt, bounds) {
    var keep = [];
    var minX = bounds ? bounds.AX - 60 : -60;
    var maxX = bounds ? bounds.AX + bounds.AW + 60 : 10000;
    var minY = bounds ? bounds.AY - 60 : -60;
    var maxY = bounds ? bounds.AY + bounds.AH + 60 : 10000;

    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      b.age = (b.age || 0) + dt;
      b.ox = b.x; b.oy = b.y;   /* hits() sweeps the step: a fast shot must not jump the soul */
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) continue;
      keep.push(b);
    }
    return keep;
  }

  /* Big bullets read bigger than they kill (P1-9): from r 8 the hitbox is
     0.55x the drawn radius, so a wall of huge shots stays fair. */
  function hitR(b) { var r = b.r || 4; return r >= 8 ? r * 0.55 : r; }

  function hits(list, px, py, r) {
    var pr = r || SOUL_R;
    for (var i = 0; i < list.length; i++) {
      var b = list[i], dx, dy;
      if (b.ox !== undefined && b.oy !== undefined) {
        var sx = b.x - b.ox, sy = b.y - b.oy, l2 = sx * sx + sy * sy;
        var u = l2 ? ((px - b.ox) * sx + (py - b.oy) * sy) / l2 : 0;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        dx = b.ox + sx * u - px; dy = b.oy + sy * u - py;
      } else { dx = b.x - px; dy = b.y - py; }
      var rr = hitR(b) + pr;
      if (dx * dx + dy * dy < rr * rr) return b;
    }
    return null;
  }

  /* The one graze test (P1-9): a bullet whose edge is inside the band pays
     once on entry (b.grazed), then the trickle while it stays. 0 = outside,
     1 = first entry, 2 = still inside. Callers own what the pay is. */
  function graze(b, px, py, ox, oy) {
    if (!b) return 0;
    var dx = b.x - px, dy = b.y - py;
    if (ox !== undefined && oy !== undefined) {
      /* swept, like hits(): a fast bullet must not step over the band */
      var sx = b.x - ox, sy = b.y - oy, l2 = sx * sx + sy * sy;
      var u = l2 ? ((px - ox) * sx + (py - oy) * sy) / l2 : 0;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      dx = ox + sx * u - px; dy = oy + sy * u - py;
    }
    var rr = hitR(b) + SOUL_R, gz = rr + GRAZE_R;
    var d2 = dx * dx + dy * dy;
    if (!(d2 < gz * gz)) return 0;   /* also a bullet with no position */
    if (d2 < rr * rr) return 0;   /* inside the hitbox is a hit, not a graze */
    if (b.grazed) return 2;
    b.grazed = true;
    return 1;
  }

  /* Draw order, biggest first, so the smallest bullet lands on top and the
     one the eye must not lose is never hidden (P1-9). */
  function drawOrder(list) {
    var idx = [], i;
    for (i = 0; i < list.length; i++) idx.push(i);
    idx.sort(function (a, b) { return list[b].r - list[a].r; });
    return idx;
  }

  var cachedShards = null;
  var cachedShardsPos = { x: 0, y: 0 };

  function getShards(px, py) {
    if (cachedShards && cachedShardsPos.x === px && cachedShardsPos.y === py) {
      return cachedShards;
    }
    var list = [];
    for (var r = 0; r < 7; r++) {
      for (var c = 0; c < 7; c++) {
        if (HEART[r][c] !== '#') continue;
        var ox = (c - 3) * 2;
        var oy = (r - 3) * 2;
        list.push({
          x: px + ox,
          y: py + oy,
          vx: ox * 15 + (Math.random() - 0.5) * 70,
          vy: oy * 10 - 155 - Math.random() * 90
        });
      }
    }
    cachedShards = list;
    cachedShardsPos = { x: px, y: py };
    return list;
  }

  function death(ctx, px, py, sinceMs, col) {
    /* A death that was interrupted never reaches 1700ms, so the reset
       below never runs, and its shards stay cached on the same (px, py).
       The next death at those coordinates replayed that exact burst.
       Shards are only built after the 420ms held heart, so any frame
       still inside that window belongs to a new death: drop the old
       cache before it can be used. */
    if (sinceMs < 420) { cachedShards = null; dbgDeathHit(); }

    if (sinceMs > 1700) {
      cachedShards = null; dbgDeathOpen = false;
      return false;
    }

    var soulCol = col || cols().soul;

    if (sinceMs < 420) {
      // Held cracked heart
      stamp(ctx, HEART, px, py, 2, soulCol);
      ctx.fillStyle = COL_VOID;
      ctx.fillRect((px - 1) | 0, (py - 8) | 0, 2, 16);
      if (((sinceMs / 55) | 0) % 2 === 0) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect((px - 1) | 0, (py - 8) | 0, 2, 6);
      }
      return true;
    }

    var k = (sinceMs - 420) / 1000;
    var shards = getShards(px, py);
    ctx.fillStyle = soulCol;
    for (var i = 0; i < shards.length; i++) {
      var s = shards[i];
      ctx.globalAlpha = Math.max(0, 1 - k / 1.15);
      ctx.fillRect((s.x + s.vx * k) | 0, (s.y + s.vy * k + 900 * k * k) | 0, 2, 2);
    }
    ctx.globalAlpha = 1;
    return true;
  }

  function resetDeath() {
    cachedShards = null; dbgDeathOpen = false;
  }

  function deathPixi(root, px, py, sinceMs, col?) {
    if (sinceMs < 420) { cachedShards = null; dbgDeathHit(); }
    if (sinceMs > 1700) {
      cachedShards = null; dbgDeathOpen = false;
      return false;
    }
    var gfx = NEU.gfx;
    if (!gfx || !root) return true;
    var pixi = gfx.pixi, soulCol = col || cols().soul;
    if (sinceMs < 420) {
      stampPixi(root, HEART, px, py, 2, soulCol);
      var g = new pixi.Graphics();
      g.rect((px - 1) | 0, (py - 8) | 0, 2, 16).fill(COL_VOID);
      if (((sinceMs / 55) | 0) % 2 === 0) g.rect((px - 1) | 0, (py - 8) | 0, 2, 6).fill('#FFFFFF');
      root.addChild(g);
      return true;
    }
    var k = (sinceMs - 420) / 1000, shards = getShards(px, py), alpha = Math.max(0, 1 - k / 1.15);
    if (alpha > 0) {
      var sg = new pixi.Graphics();
      for (var i = 0; i < shards.length; i++) {
        var s = shards[i];
        sg.rect((s.x + s.vx * k) | 0, (s.y + s.vy * k + 900 * k * k) | 0, 2, 2);
      }
      sg.fill({ color: soulCol, alpha: alpha });
      root.addChild(sg);
    }
    return true;
  }

  /* ── the shared fight feel ───────────────────────────────────────
     Terraria/Calamity movement and resources on top of the Undertale
     soul, one copy for every boss. A fight owns one plain state object
     (fight()) and hands it to move/tick/key every frame; the boss keeps
     its own damage model and only asks mul() how hard a strike lands.
     A dash is 0.12 s of travel, 0.18 s of i-frames, a 0.5 s cooldown.
     Adrenaline fills over 20 s untouched and burns for 5 s. Rage fills
     by standing near the boss and burns for 8 s. */
  var DASH_T = 0.12, DASH_I = 0.18, DASH_CD = 0.5, BOSS_DASH_CD = 0.8, DASH_V = 640;
  var ADREN_FILL = 20, ADREN_ON = 5, ADREN_SLOW = 1.2, RAGE_FILL = 10, RAGE_ON = 8;
  var GRAV = 900, JUMP = 330, EDGE = 7;
  /* P1-20 colour presets: the role colours live in one table; cols()
     reads the live preset (settings) so a pick mid-fight applies. */
  var PRESETS = {
    standard:     { soul: '#E23B55', blue: '#3C6BFF', adren: '#5CF08C', rage: '#FF4A2A' },
    deuteranopia: { soul: '#FF9505', blue: '#3A86FF', adren: '#FFD60A', rage: '#FF477E' },
    tritanopia:   { soul: '#FF5D8F', blue: '#FF8C42', adren: '#2EC4B6', rage: '#D90429' },
    mono:         { soul: '#F2F2F2', blue: '#BFBFBF', adren: '#FFFFFF', rage: '#8C8C8C' }
  };
  function presetName() { return (NEU.settings && NEU.settings.colourPreset) || 'standard'; }
  function cols() { return PRESETS[presetName()] || PRESETS.standard; }
  /* Bullet colour remap by hue bucket, cached per preset+colour. Standard
     passes through; mono keeps the luminance as grey (shape + core carry it). */
  var remapCache: any = {};
  function remapCol(c) {
    var p = presetName();
    if (!c || c.charAt(0) !== '#' || p === 'standard') return c;
    var key = p + '|' + c;
    if (remapCache[key]) return remapCache[key];
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c), out = c;
    if (m) {
      var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
      if (p === 'mono') {
        var gr = Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) * 255), hx = gr.toString(16);
        out = '#' + (hx.length < 2 ? '0' + hx : hx) + (hx.length < 2 ? '0' + hx : hx) + (hx.length < 2 ? '0' + hx : hx);
      } else {
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
        if (d > 0) {
          if (mx === r) h = ((g - b) / d) % 6;
          else if (mx === g) h = (b - r) / d + 2;
          else h = (r - g) / d + 4;
          h *= 60; if (h < 0) h += 360;
        }
        if (p === 'tritanopia')
          out = h < 15 || h >= 345 ? '#FF5D8F' : h < 45 ? '#FFB703' : h < 75 ? '#FFE66D' : h < 150 ? '#06D6A0' : h < 200 ? '#118AB2' : h < 260 ? '#9B5DE5' : '#F15BB5';
        else
          out = h < 15 || h >= 345 ? '#FF9F1C' : h < 45 ? '#FFD60A' : h < 75 ? '#F4F1BB' : h < 150 ? '#4CC9F0' : h < 200 ? '#4361EE' : h < 260 ? '#7209B7' : '#FF477E';
      }
    }
    remapCache[key] = out;
    return out;
  }
  /* Bullet kind shapes (P1-20): kind twins that survive any preset. */
  function shapeOf(k) {
    var n = (((k || 0) % 4) + 4) % 4;
    return ['square', 'circle', 'diamond', 'triangle'][n];
  }
  var POP_MAX = 12, POP_LIFE = 0.7;
  /* P1-18: textScale reaches the canvas HUD (rhythm.ts already had it).
     The settings value leads; the html zoom class is the fallback. */
  function textScale() {
    if (NEU.settings && NEU.settings.textScale) { var s = NEU.settings.textScale(); if (s > 0) return s; }
    var de = document.documentElement;
    if (!de || !de.classList) return 1;
    var c = de.classList;
    return c.contains('text-xl') ? 1.5 : c.contains('text-lg') ? 1.25 : 1;
  }
  function font(px, bold?) {
    return (bold ? 'bold ' : '') + Math.round(px * textScale()) + 'px "Pixelify Sans"';
  }

  /* o.dashCd: this fight's dash cooldown (default DASH_CD). swings and
     grazes are the view's event lists: melee arcs and graze points. */
  function fight(x, y, o) {
    var F = { x: x, y: y, vy: 0, mode: 'red', modeT: 0, ground: false, focus: false,
             fx: 0, fy: -1, dvx: 0, dvy: 0, dashT: 0, dashI: 0, dashCd: 0, dashBuf: 0, dashBufIx: 0, dashBufIy: 0,
             dashCdMax: (o && o.dashCd) || DASH_CD,
             speed: (o && o.speed) || 0, focusSpd: (o && o.focus) || 0,
             trail: [], tapK: '', tapAt: -9, clock: 0,
             adren: 0, adrenT: 0, rage: 0, rageT: 0, rageFull: 0,
             swings: [], grazes: [], grazeAt: -9, grazeFlashT: 0,
             pops: [], chip: 1, hitAt: -9, hudAt: 0, flashT: 0, flashAt: -9, live: '' };
    dState(F);
    dLog('fight-start mode=' + F.mode + ' dashCd=' + F.dashCdMax);
    return F;
  }

  function soulMode(F, m) {
    if (F.mode === m) return;
    F.mode = m; F.modeT = 0.3; F.vy = 0; F.ground = false;
  }

  function dash(F, ix?, iy?) {
    if (ix === undefined) { ix = F.fx; iy = F.fy; }
    if (F.mode === 'blue') { iy = 0; ix = ix || F.fx || 1; }
    /* 0.1 s press buffer (plat dashBuf mirror): a press just before CD end fires at CD 0. */
    if (F.dashCd > 0) { F.dashBuf = 0.1; F.dashBufIx = ix; F.dashBufIy = iy; return false; }
    F.dashBuf = 0;
    var l = Math.sqrt(ix * ix + iy * iy) || 1;
    F.dvx = ix / l * DASH_V; F.dvy = iy / l * DASH_V;
    F.dashT = DASH_T; F.dashI = DASH_I; F.dashCd = F.dashCdMax || DASH_CD;
    var ds = dState(F); if (ds) ds.dash++;
    dTint(F, true);
    if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
    return true;
  }

  /* Double-tap a direction to dash (Terraria's Shield of Cthulhu). Off now:
     TAP is 0 and the dash is X only. Kept so an old caller cannot break. */
  function tap(F, k) {
    var dbl = F.tapK === k && F.clock - F.tapAt < 0;
    F.tapK = dbl ? '' : k; F.tapAt = F.clock;
    if (!dbl || (F.mode === 'blue' && (k === 'up' || k === 'down'))) return false;
    return dash(F, k === 'right' ? 1 : k === 'left' ? -1 : 0, k === 'down' ? 1 : k === 'up' ? -1 : 0);
  }

  /* Red: free 8-way. Blue: gravity, up (or keys.jump) jumps, letting go
     early cuts the jump, and it lands on the box floor or on any
     { x, y, w } platform a pattern passes in. */
  function move(F, keys, dt, b, plats, scale = 1) {
    var ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (ix || iy) { F.fx = ix; F.fy = iy; }
    if (F.dashCd > 0) F.dashCd -= dt;
    if (F.dashBuf > 0) {
      F.dashBuf -= dt;
      if (F.dashBuf > 0 && F.dashCd <= 0) { var dbIx = F.dashBufIx, dbIy = F.dashBufIy; F.dashBuf = 0; if (dash(F, dbIx, dbIy)) { var bs = dState(F); if (bs) bs.dashBuf++; } }
    }
    if (F.dashI > 0) { F.dashI -= dt; if (F.dashI <= 0) dTint(F, false); }
    if (F.modeT > 0) F.modeT -= dt;
    /* Projected arenas still move and clamp in the same screen pixels as SCal. */
    var travel = dt / scale, edge = EDGE / scale;
    /* Shift held: the soul's slow, precise speed. The dash has its own. */
    var y0 = F.y, sp = keys.focus ? (F.focusSpd || NEU.danmaku.FOCUS) : (F.speed || NEU.danmaku.SPEED);
    var nf = !!keys.focus, fs0 = dState(F);
    if (fs0 && fs0.focus !== nf) { fs0.focus = nf; dLog('focus ' + (nf ? 'on' : 'off')); }
    F.focus = nf;
    var up = keys.up || keys.jump;
    if (F.dashT > 0) {
      F.dashT -= dt;
      F.x += F.dvx * travel; F.y += F.dvy * travel;
      F.trail.push({ x: F.x, y: F.y });
      if (F.trail.length > 6) F.trail.shift();
    } else {
      if (F.trail.length) F.trail.shift();
      if (F.mode === 'blue') {
        F.x += ix * sp * travel;
        if (up && F.ground) { F.vy = -JUMP; F.ground = false; }
        if (!up && F.vy < -JUMP * 0.4) F.vy = -JUMP * 0.4;
        F.vy += GRAV * dt; F.y += F.vy * travel;
      } else {
        if (ix && iy) { ix *= 0.7071; iy *= 0.7071; }
        F.x += ix * sp * travel; F.y += iy * sp * travel;
      }
    }
    F.x = Math.min(Math.max(F.x, b.AX + edge), b.AX + b.AW - edge);
    var floor = b.AY + b.AH - edge;
    F.y = Math.min(Math.max(F.y, b.AY + edge), floor);
    if (F.mode !== 'blue') return;
    F.ground = false;
    if (F.y >= floor && F.vy >= 0) { F.y = floor; F.vy = 0; F.ground = true; return; }
    for (var i = 0; plats && i < plats.length; i++) {
      var p = plats[i], top = p.y - edge;
      if (F.vy >= 0 && y0 <= top && F.y >= top && F.x >= p.x && F.x <= p.x + p.w) {
        F.y = top; F.vy = 0; F.ground = true; return;
      }
    }
  }

  function adrenaline(F) {
    if (F.adren < 1 || F.adrenT > 0) return false;
    F.adren = 0; F.adrenT = ADREN_ON;
    if (NEU.juice) NEU.juice.burst(F.x, F.y, 16, cols().adren, 1.2);
    return true;
  }
  function rage(F) {
    if (F.rage < 1 || F.rageT > 0) return false;
    F.rage = 0; F.rageT = RAGE_ON; F.rageFull = 0;
    if (NEU.juice) NEU.juice.burst(F.x, F.y, 14, cols().rage, 1.2);
    return true;
  }

  /* Bot tier: deterministic 27-frame dodge planner. Nine headings, one
     decision per six frames with 1-point hysteresis. It steers the soul;
     it never grants invulnerability or touches the bullet list. */
  var AUTO = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1],
              [-1, -1], [1, -1], [-1, 1], [1, 1]];
  function assist(F, bullets, box) {
    if (!F.auto) F.auto = { n: 0, t: 0, dir: 0, planned: false,
                            res: { left: false, right: false, up: false, down: false, dash: false } };
    var A = F.auto, res = A.res, d, f, i;
    A.t++;
    if (!A.planned || A.t >= 7) {
      if (A.planned) A.n++;
      A.t = 1; A.planned = true;
      var cost = [], early = [], hits = [], sp = NEU.danmaku.SPEED / 60;
      var cx = box.AX + box.AW / 2, cy = box.AY + box.AH / 2;
      /* Flat scratch reused across replans (grows to the largest field seen):
         each bullet's position 1..27 frames out + its squared touch radius,
         computed once per replan instead of once per heading (9x). The
         expressions are the scan's own, so bx/by/rr2 are bit-identical and
         every decision matches the per-heading scan exactly. */
      var n = bullets ? bullets.length : 0;
      if (!A._bx || A._bx.length < 27 * n) {
        A._bx = new Float64Array(27 * n); A._by = new Float64Array(27 * n); A._r2 = new Float64Array(n);
      }
      var pbx = A._bx, pby = A._by, pr2 = A._r2, i2, f2;
      for (i2 = 0; i2 < n; i2++) {
        var bb = bullets[i2], rr = (bb.r === undefined ? 4 : bb.r) + 5.2;
        pr2[i2] = rr * rr;
        for (f2 = 1; f2 <= 27; f2++) {
          pbx[(f2 - 1) * n + i2] = bb.x + (bb.vx || 0) * f2 / 60;
          pby[(f2 - 1) * n + i2] = bb.y + (bb.vy || 0) * f2 / 60;
        }
      }
      for (d = 0; d < 9; d++) {
        var ix = AUTO[d][0], iy = AUTO[d][1], c = 0, hitEarly = 0, sx = F.x, sy = F.y;
        for (f = 1; f <= 27; f++) {
          sx = Math.min(Math.max(F.x + ix * sp * f, box.AX + 7), box.AX + box.AW - 7);
          sy = Math.min(Math.max(F.y + iy * sp * f, box.AY + 7), box.AY + box.AH - 7);
          var touch = 0, base = (f - 1) * n;
          for (i = 0; i < n; i++) {
            var ex = sx - pbx[base + i], ey = sy - pby[base + i];
            if (ex * ex + ey * ey < pr2[i]) { touch = 1; break; }
          }
          if (touch) { c++; if (f <= 6) hitEarly = 1; }
        }
        hits[d] = c;
        cost[d] = c + 0.001 * Math.hypot(sx - cx, sy - cy);
        early[d] = hitEarly;
      }
      var best = A.dir, bc = cost[best];
      for (d = 0; d < 9; d++) if (d !== best && cost[d] < bc - 1) { bc = cost[d]; best = d; }
      /* A 1-frame hit gap dwarfs the 0.001 centre bias, so a safe last heading
         could never yield to still once the field went quiet. Both safe: stop. */
      if (hits[best] === 0 && hits[0] === 0) best = 0;
      A.dir = best;
      res.left = AUTO[best][0] < 0; res.right = AUTO[best][0] > 0;
      res.up = AUTO[best][1] < 0; res.down = AUTO[best][1] > 0;
      res.dash = !!(early[best] && (F.dashCd || 0) <= 0);
    }
    return res;
  }

  function keyName(e) {
    var k = e.key;
    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') return 'left';
    if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
    if (k === 'ArrowUp'    || k === 'w' || k === 'W') return 'up';
    if (k === 'ArrowDown'  || k === 's' || k === 'S') return 'down';
    if (k === 'Shift') return 'focus';
    return null;
  }
  /* The soul's keys: X dashes, and only X. An arrow is for moving, so a
     double-tap no longer dashes. Shift is a held key, read through keyName
     as 'focus'. Returns 'dash' or '' (not ours). Adrenaline and rage fill
     and burn on their own; they have no key. */
  function key(F, e, keys?) {
    if (e.key !== 'x' && e.key !== 'X') return '';
    var ix = keys ? Number(!!keys.right) - Number(!!keys.left) : 0;
    var iy = keys ? Number(!!keys.down) - Number(!!keys.up) : 0;
    if (ix || iy) dash(F, ix, iy);
    else dash(F);
    return 'dash';
  }

  /* near: 0..1 closeness to the boss's hit area, or null when the boss
     runs a rage model of its own. A full bar burns itself after 3 s. */
  function tick(F, dt, near) {
    var gs = dState(F);
    if (gs && F.grazes) {
      var gl = F.grazes.length;
      if (gl > gs.grazeLen) {
        gs.graze += gl - gs.grazeLen;
        if (gs.graze >= gs.grazeNext) { dLog('graze-threshold ' + gs.grazeNext + ' grazes=' + gs.graze); gs.grazeNext += 25; }
      }
      gs.grazeLen = gl;
    }
    F.clock += dt;
    if (F.adrenT > 0) F.adrenT -= dt;
    else F.adren = Math.min(1, F.adren + dt / ADREN_FILL);
    if (F.rageT > 0) F.rageT -= dt;
    else if (near !== null && near !== undefined) {
      F.rage = Math.min(1, F.rage + dt * near / RAGE_FILL);
      if (F.rage >= 1 && (F.rageFull += dt) > 3) rage(F);
    }
    if (F.flashT > 0) F.flashT -= dt;
    if (F.grazeFlashT > 0) F.grazeFlashT -= dt;
    for (var sw = F.swings.length - 1; sw >= 0; sw--)
      if ((F.swings[sw].t += dt) >= F.swings[sw].dur) F.swings.splice(sw, 1);
    /* Terraria's arc: up out of the hit, then falling away. Reduced
       motion holds the number still. */
    var still = !!(NEU.settings && NEU.settings.reduced);
    for (var i = F.pops.length - 1; i >= 0; i--) {
      var p = F.pops[i];
      p.age += dt;
      if (p.age >= POP_LIFE) { F.pops.splice(i, 1); continue; }
      var a = p.age / POP_LIFE;
      if (!still) p.y = p.y0 - 64 * a + 80 * a * a;
    }
  }

  function hurt(F, x, y) { var hs = dState(F); if (hs) hs.hurt++; F.adren = 0; pop(F, x, y, 1, '#FF6B6B'); }
  function mul(F) { return (F.adrenT > 0 ? 2 : 1) * (F.rageT > 0 ? 2 : 1); }
  function slow(F) { return F.adrenT > ADREN_ON - ADREN_SLOW ? 0.45 : 1; }

  /* Reduce particles skips the numbers; at most twelve, oldest dropped. */
  function pop(F, x, y, n, col?) {
    if (NEU.settings && NEU.settings.particles) return;
    if (F.pops.length >= POP_MAX) F.pops.shift();
    F.pops.push({ x: x, y0: y, y: y, n: Math.max(1, Math.round(n)), age: 0, c: col || '#FFC46A' });
  }
  /* A strike landed on the boss: the number, the bar's chip, and a
     white flash that never repeats faster than 3 Hz. */
  function bossHit(F, x, y, n) {
    pop(F, x, y, n);
    F.hitAt = F.clock;
    if (F.clock - F.flashAt >= 0.34) { F.flashAt = F.clock; F.flashT = 0.1; }
  }

  /* One radial sprite per colour+radius, stamped additively: cheap
     enough to put under every bullet on a phone. */
  var glowCache = {};
  function glow(ctx, x, y, r, col, a) {
    r = Math.max(1, r | 0);
    var k = col + r, c = glowCache[k];
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = r * 2;
      var g = c.getContext && c.getContext('2d');
      if (!g) return;
      var gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
      glowCache[k] = c;
    }
    var op = ctx.globalCompositeOperation, ga = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a === undefined ? 1 : a;
    ctx.drawImage(c, (x - r) | 0, (y - r) | 0);
    ctx.globalCompositeOperation = op; ctx.globalAlpha = ga;
  }

  var glowPools = new WeakMap();
  /* With an index, the sprite is a pooled slot (syncPool pattern):
     reused across frames in place, and the unit texture is only
     re-fetched when the colour changes. */
  function glowPixi(root, x, y, r, col, a?, index?) {
    var gfx = NEU.gfx;
    if (!gfx || !root) return;
    var alpha = a === undefined ? 1 : a;
    if (alpha <= 0) return;
    r = Math.max(1, r | 0);
    var sprite: any = null;
    if (index !== undefined && index !== null) {
      var pool = glowPools.get(root);
      if (!pool) { pool = []; glowPools.set(root, pool); }
      sprite = pool[index];
      if (!sprite) {
        sprite = new gfx.pixi.Sprite();
        sprite.blendMode = 'add';
        sprite.__pooled = true;
        pool[index] = sprite;
        root.addChild(sprite);
      }
      if (sprite.__glowCol !== col) {
        bakeDxCol = col;
        sprite.texture = gfx.texture('shared/danmaku/glow-unit/' + col, bakeGlowUnit);
        sprite.texture.source.scaleMode = 'linear';   /* radial gradient, not pixel art: nearest banded it at fractional radii */
        sprite.__glowCol = col;
      }
      sprite.x = (x - r) | 0; sprite.y = (y - r) | 0;
      sprite.scale.set(r / 64);
      sprite.alpha = alpha;
      sprite.visible = true;
      return;
    }
    bakeDxCol = col;
    var tex = gfx.texture('shared/danmaku/glow-unit/' + col, bakeGlowUnit);
    tex.source.scaleMode = 'linear';   /* radial gradient, not pixel art: nearest banded it at fractional radii */
    sprite = new gfx.pixi.Sprite(tex);
    sprite.x = (x - r) | 0; sprite.y = (y - r) | 0;
    sprite.scale.set(r / 64);
    sprite.alpha = alpha; sprite.blendMode = 'add';
    root.addChild(sprite);
  }

  function hideGlowPool(root, used) {
    var pool = glowPools.get(root);
    if (!pool) return;
    for (var i = used; i < pool.length; i++) if (pool[i]) pool[i].visible = false;
  }

  /* One bullet look, shared by every fight: a dark plate separates the
     hazard from the arena, the hue body carries the pattern, and a pale
     core keeps it bright once hue fails (VIP-12 greyscale readability). */
  function bulletPath(ctx, x, y, s, k) {
    var sh = shapeOf(k), cx = x + s / 2, cy = y + s / 2;
    if (sh === 'circle') { ctx.beginPath(); ctx.arc(cx, cy, s / 2, 0, 6.2832); ctx.fill(); }
    else if (sh === 'diamond') { ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(x + s, cy); ctx.lineTo(cx, y + s); ctx.lineTo(x, cy); ctx.closePath(); ctx.fill(); }
    else if (sh === 'triangle') { ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(x + s, y + s); ctx.lineTo(x, y + s); ctx.closePath(); ctx.fill(); }
    else ctx.fillRect(x, y, s, s);
  }
  function drawBullet(ctx, b) {
    var x = (b.x - b.r) | 0, y = (b.y - b.r) | 0, s = (b.r * 2) | 0, bc = remapCol(b.c);
    glow(ctx, b.x, b.y, b.r * 3, bc, 0.35);
    ctx.fillStyle = COL_VOID; ctx.fillRect(x - 1, y - 1, s + 2, s + 2);
    ctx.fillStyle = bc;       bulletPath(ctx, x, y, s, b.k);
    var cs = s > 5 ? 2 : 1;
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect((b.x - cs / 2) | 0, (b.y - cs / 2) | 0, cs, cs);
  }

  /* Hoisted texture bakes: gfx.texture runs bake only on a cache miss, synchronously,
     so each bake reads the scratch params set immediately before its call. No closure per call. */
  var bakeDxR = 0, bakeDxS = 0, bakeDxCs = 0, bakeDxCol = '';
  function bakeGlowUnit() {
    var R = 64, c = document.createElement('canvas'); c.width = c.height = R * 2;
    var g = c.getContext('2d'), gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, bakeDxCol); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, R * 2, R * 2); return c;
  }
  function bakeBulletGlow() {
    var c = document.createElement('canvas'); c.width = c.height = bakeDxR * 2;
    var g = c.getContext('2d'), gr = g.createRadialGradient(bakeDxR, bakeDxR, 0, bakeDxR, bakeDxR, bakeDxR);
    gr.addColorStop(0, bakeDxCol); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, bakeDxR * 2, bakeDxR * 2); return c;
  }
  var bakeDxK = 0;
  function bakeBulletBody() {
    var c = document.createElement('canvas'); c.width = c.height = bakeDxS + 2;
    var g = c.getContext('2d'); g.fillStyle = COL_VOID; g.fillRect(0, 0, bakeDxS + 2, bakeDxS + 2);
    g.fillStyle = bakeDxCol; bulletPath(g, 1, 1, bakeDxS, bakeDxK); return c;
  }
  function bakeBulletCore() {
    var c = document.createElement('canvas'); c.width = c.height = bakeDxCs;
    var g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, bakeDxCs, bakeDxCs); return c;
  }

  var bulletPools = new WeakMap();
  function getBulletPool(root, gfx) {
    var entry = bulletPools.get(root);
    if (!entry) {
      /* Separate additive glow layer and normal body/core layer so Pixi batches 200 bullets in 2 draw calls instead of 400 blendMode breaks */
      var glowL = new gfx.pixi.Container();
      var bodyL = new gfx.pixi.Container();
      root.addChild(glowL, bodyL);
      entry = { list: [], glowL: glowL, bodyL: bodyL };
      bulletPools.set(root, entry);
    }
    return entry;
  }
  function drawBulletPixi(root, b, index) {
    var gfx = NEU.gfx;
    if (!gfx) return;
    var entry = getBulletPool(root, gfx), pool = entry.list;
    index = index || 0;
    var sprites = pool[index];
    if (!sprites) {
      sprites = [new gfx.pixi.Sprite(), new gfx.pixi.Sprite(), new gfx.pixi.Sprite()];
      pool[index] = sprites;
      entry.glowL.addChild(sprites[0]);
      entry.bodyL.addChild(sprites[1], sprites[2]);
    }
    var r = Math.max(1, (b.r * 3) | 0), s = (b.r * 2) | 0, cs = s > 5 ? 2 : 1, col = remapCol(b.c);
    /* texture() only on a param change (or release): a persisting bullet reuses its sprites' textures */
    if (!sprites[0].texture || sprites[0].texture.destroyed || sprites[0].dxbr !== r || sprites[0].dxbc !== col) {
      sprites[0].dxbr = r; sprites[0].dxbc = col; bakeDxR = r; bakeDxCol = col;
      sprites[0].texture = gfx.texture('shared/danmaku/glow/' + r + '/' + col, bakeBulletGlow);
    }
    sprites[0].x = (b.x - r) | 0; sprites[0].y = (b.y - r) | 0;
    sprites[0].alpha = 0.35; sprites[0].blendMode = 'add';
    if (!sprites[1].texture || sprites[1].texture.destroyed || sprites[1].dxbs !== s || sprites[1].dxbc !== col || sprites[1].dxbk !== (b.k || 0)) {
      sprites[1].dxbs = s; sprites[1].dxbc = col; sprites[1].dxbk = b.k || 0; bakeDxS = s; bakeDxCol = col; bakeDxK = b.k || 0;
      sprites[1].texture = gfx.texture('shared/danmaku/body/' + s + '/' + col + '/' + shapeOf(b.k), bakeBulletBody);
    }
    sprites[1].x = ((b.x - b.r) | 0) - 1; sprites[1].y = ((b.y - b.r) | 0) - 1;
    if (!sprites[2].texture || sprites[2].texture.destroyed || sprites[2].dxbcs !== cs) {
      sprites[2].dxbcs = cs; bakeDxCs = cs;
      sprites[2].texture = gfx.texture('shared/danmaku/core/' + cs, bakeBulletCore);
    }
    sprites[2].x = (b.x - cs / 2) | 0; sprites[2].y = (b.y - cs / 2) | 0;
    for (var i = 0; i < sprites.length; i++) sprites[i].visible = true;
  }

  function syncPool(root, bullets) {
    var order = drawOrder(bullets);
    for (var i = 0; i < order.length; i++) drawBulletPixi(root, bullets[order[i]], i);
    var entry = bulletPools.get(root);
    var pool = entry ? entry.list : [];
    for (var j = order.length; j < pool.length; j++)
      for (var k = 0; k < pool[j].length; k++) pool[j][k].visible = false;
  }

  /* The soul with its feel, drawn inside the shake: afterimages, the
     resource glows, the colour swap, the dash pip, the damage numbers. */
  function drawFX(ctx, F, inv) {
    var col = F.mode === 'blue' ? cols().blue : cols().soul;
    var sx = Math.round(F.x), sy = Math.round(F.y);   /* one rounded centre for heart, focus plate and graze ring */
    for (var i = 0; i < F.trail.length; i++) {
      ctx.globalAlpha = 0.12 * (i + 1);
      stamp(ctx, HEART, F.trail[i].x, F.trail[i].y, 2, col);
    }
    ctx.globalAlpha = 1;
    if (F.adrenT > 0) glow(ctx, sx, sy, 44, cols().adren, 0.7);
    if (F.rageT > 0) glow(ctx, sx, sy, 32, cols().rage, 0.6);
    if (F.modeT > 0) glow(ctx, sx, sy, 20, '#FFFFFF', F.modeT / 0.3);
    /* graze outline: a white heart one pixel-step around the soul, on
       the graze flash (at most 3 Hz, set by the fight) */
    if (F.grazeFlashT > 0) {
      stamp(ctx, HEART, sx - 2, sy, 2, '#FFFFFF');
      stamp(ctx, HEART, sx + 2, sy, 2, '#FFFFFF');
      stamp(ctx, HEART, sx, sy - 2, 2, '#FFFFFF');
      stamp(ctx, HEART, sx, sy + 2, 2, '#FFFFFF');
    }
    /* The dash pip that sat here (#B8E6FF, 2x6 at x+9, y-11) read as a
       stray blue-white line stuck to the heart; it now lives in the HUD
       panel (hud, DASH). Nothing but the heart is drawn on the soul. */
    /* dash i-frames: pale tint, distinct from both vulnerable red and inv-blink */
    drawSoul(ctx, sx, sy, F.dashI > 0 ? 0 : inv, F.dashI > 0 ? '#BFEFFF' : col);
    /* focus (Shift) shows the honest hitbox: true r=SOUL_R (3.2, 6.4px across) on a dark
       plate; unfocused, a faint always-on core dot marks the centre. The
       thin ring is the graze boundary. Both are >=3:1 on the arena (VIP-12). */
    if (F.focus) {
      ctx.fillStyle = COL_VOID; ctx.fillRect(sx - 4, sy - 4, 9, 9);
      ctx.fillStyle = COL_BONE; ctx.beginPath(); ctx.arc(sx, sy, SOUL_R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COL_BONE; ctx.lineWidth = 1; ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.arc(sx, sy, SOUL_R + GRAZE_R, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.45; ctx.fillStyle = COL_BONE; ctx.fillRect(sx - 1, sy - 1, 2, 2); ctx.globalAlpha = 1;
    }
    ctx.font = font(16); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var j = 0; j < F.pops.length; j++) {
      var p = F.pops[j], px = Math.round(p.x), py = Math.round(p.y);
      ctx.globalAlpha = Math.max(0, 1 - p.age / POP_LIFE);
      if (p.big) {
        /* a melee number: twice the size, a black outline, a pop-in */
        var sz = p.age < 0.08 ? 48 : 32;
        ctx.font = font(sz, true);
        ctx.fillStyle = '#000000';
        ctx.fillText(String(p.n), px - 2, py); ctx.fillText(String(p.n), px + 2, py);
        ctx.fillText(String(p.n), px, py - 2); ctx.fillText(String(p.n), px, py + 2);
        ctx.fillStyle = p.c;
        ctx.fillText(String(p.n), px, py);
        ctx.font = font(16);
        continue;
      }
      ctx.fillStyle = p.c;
      ctx.fillText(String(p.n), px, py);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  function drawFXPixi(root, F, inv) {
    var gfx = NEU.gfx;
    if (!gfx || !root) return;
    var pixi = gfx.pixi, col = F.mode === 'blue' ? cols().blue : cols().soul;
    var sx = Math.round(F.x), sy = Math.round(F.y);   /* one rounded centre for heart, focus plate and graze ring */
    for (var i = 0; i < F.trail.length; i++) {
      stampPixi(root, HEART, F.trail[i].x, F.trail[i].y, 2, col, undefined, 0.12 * (i + 1));
    }
    if (F.adrenT > 0) glowPixi(root, sx, sy, 44, cols().adren, 0.7);
    if (F.rageT > 0) glowPixi(root, sx, sy, 32, cols().rage, 0.6);
    if (F.modeT > 0) glowPixi(root, sx, sy, 20, '#FFFFFF', F.modeT / 0.3);
    if (F.grazeFlashT > 0) {
      stampPixi(root, HEART, sx - 2, sy, 2, '#FFFFFF');
      stampPixi(root, HEART, sx + 2, sy, 2, '#FFFFFF');
      stampPixi(root, HEART, sx, sy - 2, 2, '#FFFFFF');
      stampPixi(root, HEART, sx, sy + 2, 2, '#FFFFFF');
    }
    drawSoulPixi(root, sx, sy, F.dashI > 0 ? 0 : inv, F.dashI > 0 ? '#BFEFFF' : col);
    if (F.focus) {
      var fg = new pixi.Graphics();
      fg.rect(sx - 4, sy - 4, 9, 9).fill(COL_VOID);
      fg.circle(sx, sy, SOUL_R).fill(COL_BONE);
      fg.circle(sx, sy, SOUL_R + GRAZE_R).stroke({ color: COL_BONE, width: 1, alpha: 0.55 });
      root.addChild(fg);
    } else {
      var fd = new pixi.Graphics();
      fd.circle(sx, sy, 1.5).fill({ color: COL_BONE, alpha: 0.45 });
      root.addChild(fd);
    }
    for (var j = 0; j < F.pops.length; j++) {
      var p = F.pops[j], px = Math.round(p.x), py = Math.round(p.y);
      var pa = Math.max(0, 1 - p.age / POP_LIFE);
      if (pa <= 0) continue;
      var label, st;
      if (p.big) {
        var sz = p.age < 0.08 ? 48 : 32;
        st = {
          fontFamily: ['Pixelify Sans'],
          fontSize: Math.round(sz * textScale()),
          fontWeight: 'bold',
          fill: p.c,
          stroke: { color: '#000000', width: 4 }
        };
      } else {
        st = {
          fontFamily: ['Pixelify Sans'],
          fontSize: Math.round(16 * textScale()),
          fill: p.c
        };
      }
      label = gfx.text ? gfx.text(String(p.n), st) : new pixi.Text({ text: String(p.n), style: st });
      label.anchor.set(0.5, 0);
      label.position.set(px, py);
      label.alpha = pa;
      root.addChild(label);
    }
  }

  /* The boss's own hit flash, at its position (inside the shake). */
  function drawFlash(ctx, F, x, y, r) {
    if (F.flashT <= 0) return;
    if (NEU.juice && NEU.juice.noFlash) return;
    glow(ctx, x, y, r, '#FFFFFF', F.flashT / 0.1);
  }

  function drawFlashPixi(root, F, x, y, r) {
    if (!F || F.flashT <= 0) return;
    if (NEU.juice && NEU.juice.noFlash) return;
    glowPixi(root, x, y, r, '#FFFFFF', F.flashT / 0.1);
  }

  function bar(ctx, x, y, w, h, r, track, fill) {
    ctx.fillStyle = track; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, r))), h);
  }

  /* The HUD, drawn outside the shake. Top: a Calamity boss bar (dark
     frame, red fill, a white chip that trails behind, phase ticks).
     Bottom: a Deltarune party panel for YOU, the adrenaline gauge on
     its left, rage (and tp, when the boss has one) inside it.
     o = { w, h, AY, AH, name, hp, max, ticks, invuln, php, pmax, phase,
           tp?, rage?, rageOn? } */
  /* TP, Deltarune's meter: a vertical bar down the arena's left side.
     tp is 0..1 (the wiki's 0..250 shown as 0..100 %). MAX under 100. */
  function tpMeter(ctx, tp, AX, AY, AH) {
    /* Deltarune's look: a tall dark well with a white rim, orange fill
       (yellow at MAX) with a bright line riding the top of it, the
       letters T and P stacked down its left, the % above it. */
    var f = Math.max(0, Math.min(1, tp)), w = 20, h = AH, max = f >= 1;
    var x = Math.max(40, (AX - 52) | 0), y = AY | 0, slim = AX < 92;
    /* a phone has no room left of the arena: a slim bar in the margin */
    if (slim) { w = 6; x = Math.max(6, (AX - 12) | 0); }
    ctx.fillStyle = '#000000'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x - 2, y - 2, w + 4, 1); ctx.fillRect(x - 2, y + h + 1, w + 4, 1);
    ctx.fillRect(x - 2, y - 2, 1, h + 4); ctx.fillRect(x + w + 1, y - 2, 1, h + 4);
    ctx.fillStyle = '#3A1A06'; ctx.fillRect(x, y, w, h);
    var fh = Math.round(h * f);
    ctx.fillStyle = max ? '#FFD84A' : '#FF8A1E';
    ctx.fillRect(x, y + h - fh, w, fh);
    if (fh > 2) { ctx.fillStyle = max ? '#FFFFFF' : '#FFC88A'; ctx.fillRect(x, y + h - fh, w, 2); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#FF8A1E';
    if (!slim) {
      if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'graze', x - 23, y + (h >> 1) - 8);
      else {
        ctx.fillText('T', x - 16, y + (h >> 1) - 20);
        ctx.fillText('P', x - 16, y + (h >> 1));
      }
    }
    ctx.fillStyle = max ? '#FFD84A' : '#EDE7DE';
    if (slim) ctx.textAlign = 'left';
    ctx.fillText((slim && !(NEU.glyph && NEU.glyph.compact()) ? 'TP ' : '') + (max && !(NEU.glyph && NEU.glyph.compact()) ? 'MAX' : Math.floor(f * 100) + '%'), slim ? x - 2 : x + w / 2, y - 24);
    ctx.textAlign = 'center';
    if (max) { ctx.fillStyle = '#EDE7DE'; ctx.fillText('100%', x + w / 2, y + h + 6); }
    ctx.textAlign = 'left';
  }

  /* one width for every boss bar: clears the esc button with a gap
     down to 390 px. Takes the viewport width (number) or an object o.w. */
  function barW(o) {
    var w = typeof o === 'number' ? o : (o && o.w) || 0;
    return Math.min(480, w - 200) | 0;
  }

  /* The white chip behind the boss fill lags a hit, then drains. F needs { clock, hudAt, chip, hitAt }; returns the life ratio. */
  function trail(F, o) {
    var r = Math.max(0, Math.min(1, o.hp / o.max));
    var d = Math.max(0, F.clock - F.hudAt); F.hudAt = F.clock;
    if (r > F.chip) F.chip = r;
    else if (F.clock - F.hitAt > 0.4) F.chip = Math.max(r, F.chip - d * 0.6);
    return r;
  }

  /* The top-centre boss bar: a Calamity frame, red fill (gold while shielded), a trailing chip, phase ticks, name left and percent right.
     One look for every fight (Scal, the Console, Draedon and the dungeon's Polterghast); a host without a danmaku field passes its own
     { clock, hudAt, chip, hitAt }. o = { w, name, hp, max, ticks, invuln, glitch }. */
  function bossBar(ctx, F, o) {
    var r = trail(F, o);
    ctx.font = font(16); ctx.textBaseline = 'top';
    var bw = barW(o.w), bx = ((o.w - bw) / 2) | 0, by = 36;
    var inv = !!o.invuln;
    ctx.fillStyle = '#05050A'; ctx.fillRect(bx - 4, by - 4, bw + 8, 20);
    ctx.fillStyle = inv ? BAR_GOLD_DARK : '#5A5468'; ctx.fillRect(bx - 2, by - 2, bw + 4, 16);
    ctx.fillStyle = '#1A0A0E'; ctx.fillRect(bx, by, bw, 12);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(bx, by, Math.round(bw * F.chip), 12);
    ctx.fillStyle = inv ? BAR_GOLD : '#C8202E'; ctx.fillRect(bx, by, Math.round(bw * r), 12);
    ctx.fillStyle = inv ? BAR_GOLD_LIT : '#FF5A4A'; ctx.fillRect(bx, by, Math.round(bw * r), 3);
    /* Segment dividers cut through the fill so phase progress reads without
       hue; a plated cap marks each one. Percent stays on the right. */
    for (var i = 0; o.ticks && i < o.ticks.length; i++) {
      var tx = bx + Math.round(bw * o.ticks[i]);
      ctx.fillStyle = '#05050A'; ctx.fillRect(tx, by - 2, 2, 16);
      ctx.fillStyle = inv ? BAR_GOLD_LIT : '#EDE7DE'; ctx.fillRect(tx, by - 2, 2, 3);
    }
    /* Glitch: the last phase look shivers her name at 2 Hz (two pinned
       positions per second, none under reduced motion). */
    var still = !!(NEU.settings && NEU.settings.reduced);
    var glx = (o.glitch && !still) ? ((Math.floor(F.clock * 2) & 1) ? 2 : -2) : 0;
    ctx.textAlign = 'left'; ctx.fillText(o.name, bx + glx, by - 24);
    ctx.textAlign = 'right'; ctx.fillText(Math.ceil(r * 100) + '%', bx + bw, by - 24);
  }

  function hud(ctx, F, o) {
    ctx.font = font(16); ctx.textBaseline = 'top';
    /* panelOnly: fights with their own boss bar still use the YOU panel.
       The bar, name and percentage are skipped; the player panel and the
       screen-reader line below are shared. */
    if (!o.panelOnly) {
      bossBar(ctx, F, o);
    } else trail(F, o);

    var pw = Math.min(300, o.w - 64), ph = 48;
    var px = ((o.w - pw) / 2 + 12) | 0;
    var py = Math.min(o.AY + o.AH + 24, o.h - ph - 4) | 0;
    sharp('panel', px - 24, py - 18, pw + 24, ph + 20);
    var tab = cols().soul;
    ctx.fillStyle = '#000000'; ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = tab;
    ctx.fillRect(px, py, pw, 2); ctx.fillRect(px, py + ph - 2, pw, 2);
    ctx.fillRect(px, py, 2, ph); ctx.fillRect(px + pw - 2, py, 2, ph);
    ctx.fillRect(px + 8, py - 18, 56, 18);
    ctx.textAlign = 'left'; ctx.fillStyle = '#000000'; if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'player', px + 18, py - 17);
    else ctx.fillText('YOU', px + 18, py - 17);
    ctx.fillStyle = '#EDE7DE'; if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'heart', px + 10, py + 3);
    else ctx.fillText('HP', px + 10, py + 6);
    ctx.textAlign = 'right'; ctx.fillText(Math.max(0, o.php) + '/' + o.pmax, px + pw - 10, py + 6);
    bar(ctx, px + 40, py + 8, pw - 110, 12, o.php / o.pmax, '#800000', '#FFFF00');
    var rg = o.rage !== undefined ? o.rage : F.rage;
    var rgOn = o.rageOn !== undefined ? o.rageOn : F.rageT > 0;
    var half = pw - 20;
    ctx.textAlign = 'left'; ctx.fillStyle = cols().rage; if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'fire', px + 10, py + 23);
    else ctx.fillText('RAGE', px + 10, py + 26);
    bar(ctx, px + 58, py + 30, half - 152, 8, rgOn ? 1 : rg, '#3A0E0E', rgOn ? '#FFC46A' : cols().rage);
    /* DASH: the cooldown, moved off the soul */
    var dk = F.dashCd > 0 ? 1 - F.dashCd / (F.dashCdMax || DASH_CD) : 1;
    ctx.fillStyle = dk >= 1 ? '#B8E6FF' : '#6A6480'; if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(ctx, 'dash', px + pw - 102, py + 23);
    else ctx.fillText('DASH', px + pw - 102, py + 26);
    bar(ctx, px + pw - 54, py + 30, 44, 8, dk, '#1A2230', dk >= 1 ? '#B8E6FF' : '#5A7A90');
    if (o.tp !== undefined) tpMeter(ctx, o.tp, o.AX, o.AY, o.AH);
    var gx = px - 22, ar = F.adrenT > 0 ? F.adrenT / ADREN_ON : F.adren;
    var fh = Math.round(ph * Math.max(0, Math.min(1, ar)));
    ctx.fillStyle = '#000000'; ctx.fillRect(gx - 2, py - 2, 18, ph + 4);
    ctx.fillStyle = '#0F2A18'; ctx.fillRect(gx, py, 14, ph);
    ctx.fillStyle = F.adrenT > 0 ? '#B8FFD0' : cols().adren; ctx.fillRect(gx, py + ph - fh, 14, fh);
    if (F.adren >= 1 || F.adrenT > 0) glow(ctx, gx + 7, py + ph / 2, 32, cols().adren, 0.5);
    /* the screen-reader line: HP and phase, written only on a change */
    var s = 'HP ' + Math.max(0, o.php) + '/' + o.pmax + ', ' + o.name + ' phase ' + o.phase;
    if (s !== F.live) {
      F.live = s;
      var el = document.getElementById('bhLive');
      if (el) el.textContent = s;
    }
  }

  function hudText(pixi, text, x, y, col, ax?) {
    var gfx = NEU.gfx, st = {
      fontFamily: ['Pixelify Sans'],
      fontSize: Math.round(16 * textScale()),
      fill: col
    };
    var t = gfx && gfx.text ? gfx.text(text, st) : new pixi.Text({ text: text, style: st });
    t.anchor.set(ax || 0, 0);
    t.position.set(x, y);
    return t;
  }

  /* A label that is kept between frames, drawn from the shared text baker (pixi.Text drops rows of these small letters). */
  function textNode() { var gfx = NEU.gfx; return gfx.text ? new gfx.pixi.Sprite() : new gfx.pixi.Text({ text: '' }); }
  function setText(n, str, st, sx?) {
    var t = NEU.gfx.text ? NEU.gfx.text(str, st) : null;
    if (!t) { n.text = str; Object.assign(n.style, st); n.scale.set(sx || 1, 1); return; }
    n.text = str; n.style = st; n.texture = t.texture; n.scale.set((sx || 1) * t.scale.x, t.scale.y); t.destroy();
  }

  function barPixi(g, x, y, w, h, r, track, fill) {
    if (w > 0 && h > 0) g.rect(x, y, w, h).fill(track);
    var fw = Math.round(w * Math.max(0, Math.min(1, r)));
    if (fw > 0 && h > 0) {
      g.rect(x, y, fw, h).fill(fill);
      g.rect(x, y, fw, 2).fill({ color: '#FFFFFF', alpha: 0.4 }); g.rect(x, y + h - 2, fw, 2).fill({ color: '#000000', alpha: 0.3 });
    }
  }

  function tpMeterPixi(root, tp, AX, AY, AH) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var f = Math.max(0, Math.min(1, tp)), w = 20, h = AH, max = f >= 1;
    var x = Math.max(40, (AX - 52) | 0), y = AY | 0, slim = AX < 92;
    if (slim) { w = 6; x = Math.max(6, (AX - 12) | 0); }
    var g = new pixi.Graphics();
    /* the boss bar's own frame, stood on end: dark lip, iron, a notch every tenth */
    g.rect(x - 4, y - 4, w + 8, h + 8).fill('#05050A');
    g.rect(x - 2, y - 2, w + 4, h + 4).fill('#5A5468');
    g.rect(x, y, w, h).fill('#1E0E08');
    var fh = Math.round(h * f);
    if (fh > 0) g.rect(x, y + h - fh, w, fh).fill(max ? '#FFD84A' : '#FF8A1E');
    if (fh > 2) g.rect(x, y + h - fh, w, 2).fill(max ? '#FFFFFF' : '#FFC88A');
    g.rect(x, y, 2, h).fill({ color: '#FFFFFF', alpha: 0.18 }); g.rect(x + w - 4, y, 4, h).fill({ color: '#000000', alpha: 0.28 });
    if (!slim) for (var ti = 1; ti < 10; ti++) g.rect(x, y + Math.round(h * ti / 10), ti === 5 ? w : 6, 2).fill({ color: '#05050A', alpha: 0.7 });
    root.addChild(g);
    if (!slim) {
      if (NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi) {
        NEU.glyph.drawPixi(root, 'graze', x - 23, y + (h >> 1) - 8, '#FF8A1E');
      } else {
        root.addChild(hudText(pixi, 'T', x - 16, y + (h >> 1) - 20, '#FF8A1E', 0.5));
        root.addChild(hudText(pixi, 'P', x - 16, y + (h >> 1), '#FF8A1E', 0.5));
      }
    }
    var tpCol = max ? '#FFD84A' : '#EDE7DE';
    var tpLabel = (slim && !(NEU.glyph && NEU.glyph.compact()) ? 'TP ' : '') + (max && !(NEU.glyph && NEU.glyph.compact()) ? 'MAX' : Math.floor(f * 100) + '%');
    root.addChild(hudText(pixi, tpLabel, slim ? x - 2 : x + w / 2, y - 24, tpCol, slim ? 0 : 0.5));
    if (max) root.addChild(hudText(pixi, '100%', x + w / 2, y + h + 6, '#EDE7DE', 0.5));
  }

  function bossBarPixi(root, F, o) {
    var gfx = NEU.gfx;
    if (!gfx || !root) return;
    var pixi = gfx.pixi, r = trail(F, o);
    var bw = barW(o.w), bx = ((o.w - bw) / 2) | 0, by = 36;
    var inv = !!o.invuln;
    var g = new pixi.Graphics();
    g.rect(bx - 4, by - 4, bw + 8, 20).fill('#05050A');
    g.rect(bx - 2, by - 2, bw + 4, 16).fill(inv ? BAR_GOLD_DARK : '#5A5468');
    g.rect(bx, by, bw, 12).fill('#1A0A0E');
    var chipW = Math.round(bw * F.chip), fillW = Math.round(bw * r);
    if (chipW > 0) g.rect(bx, by, chipW, 12).fill('#FFFFFF');
    if (fillW > 0) {
      g.rect(bx, by, fillW, 12).fill(inv ? BAR_GOLD : '#C8202E');
      g.rect(bx, by, fillW, 3).fill(inv ? BAR_GOLD_LIT : '#FF5A4A');
    }
    var hasTicks = !!(o.ticks && o.ticks.length);
    for (var i = 0; o.ticks && i < o.ticks.length; i++) {
      var tx = bx + Math.round(bw * o.ticks[i]);
      g.rect(tx, by - 2, 2, 16).fill('#05050A');
      g.rect(tx, by - 2, 2, 3).fill(inv ? BAR_GOLD_LIT : '#EDE7DE');
    }
    root.addChild(g);
    var textCol = hasTicks ? (inv ? BAR_GOLD_LIT : '#EDE7DE') : (inv ? BAR_GOLD_LIT : '#FF5A4A');
    var still = !!(NEU.settings && NEU.settings.reduced);
    var glx = (o.glitch && !still) ? ((Math.floor(F.clock * 2) & 1) ? 2 : -2) : 0;
    root.addChild(hudText(pixi, o.name, bx + glx, by - 24, textCol, 0));
    root.addChild(hudText(pixi, Math.ceil(r * 100) + '%', bx + bw, by - 24, textCol, 1));
  }

  function hudPixi(root, F, o) {
    var gfx = NEU.gfx;
    if (!gfx || !root) return;
    var pixi = gfx.pixi;
    if (!o.panelOnly) bossBarPixi(root, F, o);
    else trail(F, o);

    var pw = Math.min(300, o.w - 64), ph = 48;
    var px = ((o.w - pw) / 2 + 12) | 0;
    var py = Math.min(o.AY + o.AH + 24, o.h - ph - 4) | 0;
    sharp('panel', px - 24, py - 18, pw + 24, ph + 20);
    var tab = cols().soul;
    var g = new pixi.Graphics();
    g.rect(px, py, pw, ph).fill('#000000');
    g.rect(px, py, pw, 2).rect(px, py + ph - 2, pw, 2)
     .rect(px, py, 2, ph).rect(px + pw - 2, py, 2, ph)
     .rect(px + 8, py - 18, 56, 18).fill(tab);
    barPixi(g, px + 40, py + 8, pw - 110, 12, o.php / o.pmax, '#800000', '#FFFF00');
    var rg = o.rage !== undefined ? o.rage : F.rage;
    var rgOn = o.rageOn !== undefined ? o.rageOn : F.rageT > 0;
    var half = pw - 20;
    barPixi(g, px + 58, py + 30, half - 152, 8, rgOn ? 1 : rg, '#3A0E0E', rgOn ? '#FFC46A' : cols().rage);
    var dk = F.dashCd > 0 ? 1 - F.dashCd / (F.dashCdMax || DASH_CD) : 1;
    var dashCol = dk >= 1 ? '#B8E6FF' : '#6A6480';
    barPixi(g, px + pw - 54, py + 30, 44, 8, dk, '#1A2230', dk >= 1 ? '#B8E6FF' : '#5A7A90');
    var gx = px - 22, ar = F.adrenT > 0 ? F.adrenT / ADREN_ON : F.adren;
    var fh = Math.round(ph * Math.max(0, Math.min(1, ar)));
    g.rect(gx - 2, py - 2, 18, ph + 4).fill('#000000');
    g.rect(gx, py, 14, ph).fill('#0F2A18');
    if (fh > 0) g.rect(gx, py + ph - fh, 14, fh).fill(F.adrenT > 0 ? '#B8FFD0' : cols().adren);
    root.addChild(g);

    var compact = !!(NEU.glyph && NEU.glyph.compact() && NEU.glyph.drawPixi);
    if (compact) NEU.glyph.drawPixi(root, 'player', px + 18, py - 17, '#000000');
    else root.addChild(hudText(pixi, 'YOU', px + 18, py - 17, '#000000', 0));
    if (compact) NEU.glyph.drawPixi(root, 'heart', px + 10, py + 3, '#EDE7DE');
    else root.addChild(hudText(pixi, 'HP', px + 10, py + 6, '#EDE7DE', 0));
    root.addChild(hudText(pixi, Math.max(0, o.php) + '/' + o.pmax, px + pw - 10, py + 6, '#EDE7DE', 1));
    if (compact) NEU.glyph.drawPixi(root, 'fire', px + 10, py + 23, cols().rage);
    else root.addChild(hudText(pixi, 'RAGE', px + 10, py + 26, cols().rage, 0));
    if (compact) NEU.glyph.drawPixi(root, 'dash', px + pw - 102, py + 23, dashCol);
    else root.addChild(hudText(pixi, 'DASH', px + pw - 102, py + 26, dashCol, 0));

    if (o.tp !== undefined) tpMeterPixi(root, o.tp, o.AX, o.AY, o.AH);
    if (F.adren >= 1 || F.adrenT > 0) glowPixi(root, gx + 7, py + ph / 2, 32, cols().adren, 0.5);

    var s = 'HP ' + Math.max(0, o.php) + '/' + o.pmax + ', ' + o.name + ' phase ' + o.phase;
    if (s !== F.live) {
      F.live = s;
      var el = document.getElementById('bhLive');
      if (el) el.textContent = s;
    }
  }

  /* stageLook: the staged look of a boss phase (the desperation recipe), in two layers so each sits where it did.
       'under': a tint over the play area, before the sprites and bullets (look.tint).
       'over': after the shaken frame, a fog over the whole viewport, full strength outside the play area and laid at
       look.fog.arena (capped at look.fog.arenaMax) inside it so the field stays readable, then the stage-name card
       (stage.label = { text, t } with t 0..1) above the arena. The boss owns the numbers (look) and the level
       (stage.k: how far into the fight, 0 = none); this draws them. look = {
         tint: { rgb, base, per, max },                   alpha min(max, base + k * per)
         fog: { rgb, r0, rStep, a0, aStep, maxLv, arena, arenaMax } }   radius max(w, h) * (r0 - lv * rStep), edge alpha a0 + lv * aStep
       r = the arena { AX, AY, AW, AH }; stage = { k, w, h, label }. */
  var lookGrad = null, lookKey = '';
  function stageLook(ctx, look, r, stage, layer) {
    var k = stage && stage.k, tn, fg, lv, edge, key, r0, w, h;
    if (!look || !k) return;
    if (layer === 'under') {
      tn = look.tint;
      if (tn) { ctx.fillStyle = 'rgba(' + tn.rgb + ',' + Math.min(tn.max, tn.base + k * tn.per).toFixed(2) + ')'; ctx.fillRect(r.AX, r.AY, r.AW, r.AH); }
      return;
    }
    fg = look.fog; w = stage.w; h = stage.h;
    if (fg) {
      lv = Math.min(fg.maxLv, k); edge = fg.a0 + lv * fg.aStep;
      key = w + '|' + h + '|' + lv + '|' + fg.rgb + '|' + fg.r0 + '|' + fg.rStep;
      if (key !== lookKey) {
        r0 = Math.max(w, h) * (fg.r0 - lv * fg.rStep);
        lookGrad = ctx.createRadialGradient(w / 2, h / 2, r0 * 0.45, w / 2, h / 2, r0);
        lookGrad.addColorStop(0, 'rgba(0,0,0,0)');
        lookGrad.addColorStop(1, 'rgba(' + fg.rgb + ',' + edge.toFixed(2) + ')');
        lookKey = key;
      }
      /* outside the arena at full strength (evenodd: the viewport minus the arena) ... */
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(r.AX, r.AY, r.AW, r.AH); ctx.clip('evenodd');
      ctx.fillStyle = lookGrad; ctx.fillRect(0, 0, w, h);
      ctx.restore();
      /* ... and the same gradient, thinner, inside it */
      ctx.save();
      ctx.beginPath(); ctx.rect(r.AX, r.AY, r.AW, r.AH); ctx.clip();
      ctx.globalAlpha = Math.min(fg.arena, fg.arenaMax / edge);
      ctx.fillStyle = lookGrad; ctx.fillRect(r.AX, r.AY, r.AW, r.AH);
      ctx.restore();
    }
    if (stage.label) {
      var t = stage.label.t, txt = stage.label.text.split('').join(' ');
      ctx.save();
      ctx.globalAlpha = t < 0.5 ? t * 2 : (1 - t) * 2;
      ctx.font = Math.round(32 * textScale()) + 'px "Pixelify Sans"'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      ctx.strokeText(txt, r.AX + r.AW / 2, r.AY - 44);
      ctx.fillStyle = '#FFE0C0';
      ctx.fillText(txt, r.AX + r.AW / 2, r.AY - 44);
      ctx.restore();
    }
  }

  function stageLookPixi(root, look, r, stage, layer) {
    var gfx = NEU.gfx, k = stage && stage.k;
    if (!gfx || !root || !look || !k) return;
    var pixi = gfx.pixi;
    if (layer === 'under') {
      var tn = look.tint;
      if (tn) {
        var ta = Number(Math.min(tn.max, tn.base + k * tn.per).toFixed(2));
        if (ta > 0) root.addChild(new pixi.Graphics().rect(r.AX, r.AY, r.AW, r.AH).fill({ color: 'rgb(' + tn.rgb + ')', alpha: ta }));
      }
      return;
    }
    var fg = look.fog, w = stage.w, h = stage.h;
    if (fg && w > 0 && h > 0) {
      var lv = Math.min(fg.maxLv, k), edge = fg.a0 + lv * fg.aStep;
      var key = w + '|' + h + '|' + lv + '|' + fg.rgb + '|' + fg.r0 + '|' + fg.rStep + '|' + edge.toFixed(2);
      var fogTex = gfx.texture('shared/danmaku/stage-fog/' + key, function () {
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var g = c.getContext('2d'), r0 = Math.max(w, h) * (fg.r0 - lv * fg.rStep);
        var gr = g.createRadialGradient(w / 2, h / 2, r0 * 0.45, w / 2, h / 2, r0);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(' + fg.rgb + ',' + edge.toFixed(2) + ')');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        return c;
      });
      var ax0 = Math.max(0, Math.min(w, r.AX)), ay0 = Math.max(0, Math.min(h, r.AY));
      var ax1 = Math.max(ax0, Math.min(w, r.AX + r.AW)), ay1 = Math.max(ay0, Math.min(h, r.AY + r.AH));
      var slices = [
        [0, 0, w, ay0, 1],
        [0, ay1, w, h - ay1, 1],
        [0, ay0, ax0, ay1 - ay0, 1],
        [ax1, ay0, w - ax1, ay1 - ay0, 1]
      ];
      var innerAlpha = edge > 0 ? Math.min(fg.arena, fg.arenaMax / edge) : fg.arena;
      if (innerAlpha > 0) slices.push([ax0, ay0, ax1 - ax0, ay1 - ay0, innerAlpha]);
      for (var i = 0; i < slices.length; i++) {
        var sl = slices[i];
        if (sl[2] <= 0 || sl[3] <= 0 || sl[4] <= 0) continue;
        var sp = new pixi.Sprite(new pixi.Texture({
          source: fogTex.source,
          frame: new pixi.Rectangle(sl[0], sl[1], sl[2], sl[3])
        }));
        sp.position.set(sl[0], sl[1]);
        sp.alpha = sl[4];
        root.addChild(sp);
      }
    }
    if (stage.label) {
      var t = stage.label.t, txt = stage.label.text.split('').join(' ');
      var la = Math.max(0, Math.min(1, t < 0.5 ? t * 2 : (1 - t) * 2));
      if (la > 0) {
        var cst = { fontFamily: 'Pixelify Sans', fontSize: Math.round(32 * textScale()), fill: '#FFE0C0', stroke: { color: '#000000', width: 3 } };
        var card = gfx.text ? gfx.text(txt, cst) : new pixi.Text({ text: txt, style: cst });
        card.anchor.set(0.5, 1);
        card.position.set(r.AX + r.AW / 2, Math.max(44, r.AY - 44));
        card.alpha = la;
        root.addChild(card);
      }
    }
  }

  /* Shared lowercase key-chip for boss prompts: bordered [z], never Z (reads as 2). */
  function keyChip(k) {
    var lab = String(k === undefined || k === null ? 'z' : k).toLowerCase();
    return '<span class="danmaku-keychip" style="display:inline-block;border:1px solid currentColor;border-radius:3px;padding:0 4px;line-height:1.25;font-size:.9em">[' + lab + ']</span>';
  }

  NEU.danmaku = {
    keyChip: keyChip,
    textScale: textScale, cols: cols, remapCol: remapCol, shapeOf: shapeOf, preset: presetName,
    arena: arena,
    arenaFor: arenaFor, viewScale: viewScale, cam: cam, camLayer: camLayer, sharp: sharp, textNode: textNode, setText: setText, get zoom() { return zoomPct(); }, setZoom: setZoom,
    arenaRimPixi: arenaRimPixi, rimRectPixi: rimRectPixi,
    assist: assist,
    fight: fight, closeFight: closeFight, move: move, dash: dash, key: key, keyName: keyName,
    tick: tick, hurt: hurt, mul: mul, slow: slow, pop: pop, bossHit: bossHit,
    soulMode: soulMode,
    stageLook: stageLook,
    stageLookPixi: stageLookPixi,
    glow: glow, glowPixi: glowPixi, hideGlowPool: hideGlowPool, drawBullet: drawBullet, drawBulletPixi: drawBulletPixi, syncPool: syncPool,
    drawFX: drawFX, drawFXPixi: drawFXPixi, drawFlash: drawFlash, drawFlashPixi: drawFlashPixi,
    hud: hud, hudPixi: hudPixi, bossBarPixi: bossBarPixi, barW: barW,
    BOSS_DASH_CD: BOSS_DASH_CD,
    TAP: 0,      /* double-tap window, s; 0 = off: X is the only dash */
    soul: {
      drawPixi: drawSoulPixi,
      R: SOUL_R,
      stamp: stamp,
      stampPixi: stampPixi,
      get COL() { return cols().soul; }
    },
    GRAZE_R: GRAZE_R,
    BAR_GOLD: BAR_GOLD, BAR_GOLD_LIT: BAR_GOLD_LIT, BAR_GOLD_DARK: BAR_GOLD_DARK,
    shot: shot,
    step: step,
    hits: hits,
    hitR: hitR,
    graze: graze,
    drawOrder: drawOrder,
    death: death,
    deathPixi: deathPixi,
    resetDeath: resetDeath,
    IFRAMES: 1.1,
    PHASE_IFRAMES: 2,
    SPEED: 250,
    FOCUS: 108    /* Shift held: the soul's slow, precise speed */
  };
})();
