/* dgn-foes.js — the dungeon's foes (B4) and the hero's soul kit.
   Terraria hardmode dungeon + Calamity dungeon foes, by AI family (terraria.wiki.gg / calamitymod.wiki.gg numbers,
   speeds are Terraria px/tick x 60; a Terraria px is a world px here). HP counts hits, not Terraria numbers.
   The hero swings the axe (Z, plat.js) and runs a NEU.kit: hold Z for the equipped soul shot, C for the TP strip.
   Every attack shows its own shape first (aim line, beam path, mark, sparkle), then fires along it. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var P = NEU.plat, def = P && P.levels && P.levels.dgn;
  if (!def) return;
  var T = 16, GRAV = 1080, MAXF = 600, HOP = -330, PIT = 1 / 60;
  var KIND = {
    u: { s: 'dgSkull', ai: 'skull', hp: 2, v: 60 },
    U: { s: 'dgSkullG', ai: 'skull', hp: 6, v: 50, flame: 1, big: 1 },
    a: { s: 'dgBonesB', ai: 'fighter', hp: 3, v: 90, big: 1 },
    t: { s: 'dgBonesR', ai: 'fighter', hp: 3, v: 80, big: 1 },
    h: { s: 'dgBonesH', ai: 'fighter', hp: 3, v: 100, big: 1 },
    j: { s: 'dgBoneLee', ai: 'fighter', hp: 6, v: 220, leap: 1, big: 1 },
    /* D3: axe-only TTK (fixes600.mjs, 1 dmg per ~0.227 s swing) measured 14.63 s at hp 62. */
    E: { s: 'dgPaladin', ai: 'fighter', hp: 62, v: 50, hammer: 1, big: 1, stiff: 1 },
    y: { s: 'dgSniper', ai: 'ranged', hp: 3, v: 59, gun: 'sniper', big: 1 },
    T: { s: 'dgTactic', ai: 'ranged', hp: 3, v: 70, gun: 'shotgun', big: 1 },
    C: { s: 'dgCommando', ai: 'ranged', hp: 3, v: 70, gun: 'rocket', big: 1 },
    N: { s: 'dgNecro', ai: 'caster', hp: 4, spell: 'beam', big: 1 },
    G: { s: 'dgRagged', ai: 'caster', hp: 4, spell: 'souls', big: 1 },
    X: { s: 'dgDiabol', ai: 'caster', hp: 4, spell: 'inferno', big: 1 },
    Y: { s: 'dgWarlock', ai: 'warlock', hp: 4, v: 120, big: 1 },
    Q: { s: 'dgPhantom', ai: 'spirit', hp: 2, v: 1020, phantom: 1 },
    s: { s: 'dgSpirit', ai: 'spirit', hp: 2, v: 600 },
    O: { s: 'dgBall', ai: 'ball', hp: 0 },
    W: { s: 'dgWheel', ai: 'wheel', hp: 0, v: 90 }
  };
  /* Calamity's four Phantom Spirits: normal, sad, angry, happy (the only one that shoots), equal odds */
  var MOODS = [['dgPhantom', 1020, 0], ['dgPhantomS', 900, 0], ['dgPhantomM', 810, 0], ['dgPhantomL', 720, 1]];
  /* D8: seconds each attack shows its shape before its hit can land. Single source of truth for
     the windups below and for fixes601.mjs, which asserts every lead >= 0.4 s. */
  var TELEGRAPH = { hammer: 0.6, ranged: 1.67, beam: 0.5, souls: 0.5, inferno: 1.67, lunge: 0.4, flame: 0.4, ghost: 0.4 };
  /* all three guns: first shot 1.67 s after they see you (the ranged lead), then every
     3.33/3/4 s; a hit sets it back to 2.17/2/2.5 s */
  var GUN = { sniper: { first: TELEGRAPH.ranged, every: 3.33, hit: 2.17, range: 700, v: 1600 }, shotgun: { first: TELEGRAPH.ranged, every: 3, hit: 2, range: 420, v: 700 },
    rocket: { first: TELEGRAPH.ranged, every: 4, hit: 2.5, range: 520, v: 300 } };
  /* casters: first windup 1.67 s; necromancer beams every 0.83 s after, five per cycle; ragged 3 volleys of 3 souls
     0.33 s apart, 1 s between volleys; diabolist 3 bolts, 1.67 s each, then it teleports */
  var SPELL = { beam: { first: 1.67, next: 0.83, per: 5, cycle: 7.5, hitTp: 0.5 }, souls: { first: 1.67, next: 1, per: 3, cycle: 9, hitTp: 0 },
    inferno: { first: TELEGRAPH.inferno, next: 1.67, per: 3, cycle: 6.67, hitTp: 1 } };
  var PHANTOM = ['* Wails echo through the dilapidated dungeon halls...', '* Long-dead prisoners seek their zealous revenge...'];
  var foes = [], shots = [], pops = [], fxs = [], dying = [], kit = null, F = { x: 0, y: 0, fx: 1, fy: 0 }, box = { AX: 0, AY: 0, AW: 640, AH: 360 }, lastDir = 0;

  function sheet(k) { return NEU.dgSheets && NEU.dgSheets[k]; }
  function enc() { return !!(NEU.dgnPolt && NEU.dgnPolt.on && NEU.dgnPolt.on()); }   /* the chamber fight is engaged: it answers for the kit's targets, damage and hits */
  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function rnd() { return Math.random(); }
  function hero() { return P.hero(); }
  function hx() { return hero().x; }
  function hy() { return hero().y - P.hh / 2; }
  function solidAt(px, py) { return P.solid(Math.floor(px / T), Math.floor(py / T)); }
  function seeLine(x0, y0, x1, y1) {
    var d = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)), n = Math.ceil(d / 8), i;
    for (i = 1; i < n; i++) if (solidAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  /* a ground foe's feet belong on the first standable tile under its spawn char — a char that floats
     (d3's 'a' sits two tiles over the floor) must not materialize with its head inside the ceiling */
  function floorBelow(x, y) { var fy = y + 1; while (fy < y + 200 && !P.solid(x, fy) && P.cell(x, fy) !== '=') fy++; return fy; }
  function spawn(k, x, y, sp?) {
    var d = KIND[k], sh, m, f;
    if (!d) return null;
    f = { k: k, d: d, s: d.s, v: d.v, x: (x + 0.5) * T, y: 0, vx: 0, vy: 0, hp: d.hp, face: -1, t: 0, a: 0, n: 0, st: 0, sp: sp || null, walked: 0, flash: 0, cd: 0, shoots: 0, born: 0 };
    /* R6: summoned foes have no spawner, so remember the zone they were created in. */
    if (!sp && def.zoneAt) { var oz = def.zoneAt(f.x, (y + 0.5) * T); if (oz) f.zoneId = oz.id; }
    if (d.phantom) { m = MOODS[(rnd() * 4) | 0]; f.s = m[0]; f.v = m[1]; f.shoots = m[2]; }
    sh = sheet(f.s); f.w = sh && sh.hit ? sh.hit.w : 16; f.h = sh && sh.hit ? sh.hit.h : 16; f.r = Math.min(f.w, f.h) / 2;
    f.y = d.ai === 'fighter' || d.ai === 'ranged' || d.ai === 'caster' || d.ai === 'warlock' ? floorBelow(x, y) * T - f.h / 2 : (y + 0.5) * T;
    if (d.ai === 'ball') { f.px = f.x; f.py = (y + 0.5) * T; f.len = 9 * T; }
    if (d.ai === 'wheel') { f.dx = 1; f.dy = 0; f.cx = x; f.cy = y; f.pr = 0; }
    if (d.ai === 'ranged') f.t = -1;
    if (d.ai === 'caster') { f.t = SPELL[d.spell].first; f.cyc = SPELL[d.spell].cycle; }
    foes.push(f); return f;
  }
  /* ── bodies that walk: Terraria NPC gravity (0.3 px/tick^2) and tile collision, jumpthru shelves from above ── */
  function boxHits(f, x, y, dy, oldB) {
    var x0 = Math.floor((x - f.w / 2) / T), x1 = Math.floor((x + f.w / 2 - 0.01) / T), y0 = Math.floor((y - f.h / 2) / T), y1 = Math.floor((y + f.h / 2 - 0.01) / T), tx, ty;
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++)
      if (P.solid(tx, ty) || (dy > 0 && P.cell(tx, ty) === '=' && oldB <= ty * T + 0.01)) return true;
    return false;
  }
  function body(f, dt) {
    var n, i, sx, sy, ob, hitX = false;
    f.vy = Math.min(MAXF, f.vy + GRAV * dt); f.ground = false;
    n = Math.max(1, Math.ceil(Math.max(Math.abs(f.vx), Math.abs(f.vy)) * dt / 4)); sx = f.vx * dt / n; sy = f.vy * dt / n;
    for (i = 0; i < n; i++) {
      if (!boxHits(f, f.x + sx, f.y, 0, 0)) f.x += sx; else hitX = true;
      ob = f.y + f.h / 2;
      if (!boxHits(f, f.x, f.y + sy, sy, ob)) f.y += sy; else { if (sy > 0) f.ground = true; f.vy = 0; sy = 0; }
    }
    if (f.ground) f.walked += Math.abs(f.vx) * dt;
    return hitX;
  }
  function touchHero(f) {
    var h = hero();
    return h.x + P.hw > f.x - f.w / 2 && h.x - P.hw < f.x + f.w / 2 && h.y > f.y - f.h / 2 && h.y - P.hh < f.y + f.h / 2;
  }
  function hurtHero(n, dir) {
    var h = hero();
    if (h.dead > 0 || h.inv > 0 || P.replaying()) return;
    lastDir = dir || sgn(h.x - F.x) || 1;
    if (kit && kit.hit(n)) { h.inv = P.C.hurtInv; fxs.push({ x: h.x, y: h.y - 6, t: 0.4, d: 0.4, k: 'fxGigHitV' }); }
  }
  function shoot(o) { o.age = 0; o.r = o.r || 4; shots.push(o); return o; }
  function aimAt(f, sp, spread?) { var a = Math.atan2(hy() - f.y, hx() - f.x) + (spread || 0); return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a: a }; }

  /* foe shot sprites (img/act4/vfx, CC0/AI sources — see .opencode/plans/vfx-assets.md).
     A missing file just falls back to the old glow+rect, same as before. */
  var FXS = { bullet: 'dgFxBullet', pellet: 'dgFxPellet', soul: 'dgFxSoul', flame: 'dgFxFlame', ghost: 'dgFxGhost', bolt: 'dgFxBolt' };
  function fxIm(k) {
    var sh = k && NEU.dgSheets && NEU.dgSheets[k];
    if (!sh) return null;
    /* Draw the alpha-cleaned dungeon sprites for projectiles too. */
    return NEU.dungeonLook && NEU.dungeonLook.sheet ? NEU.dungeonLook.sheet(k) : NEU.sheetReady(sh);
  }
  /* ART-BIBLE §7 colour roles + dungeon ramp helpers (fallbacks match core/juice.ts ROLE). */
  function roleCol(k, prop, fb) { var r = NEU.juice && NEU.juice.role && NEU.juice.role[k]; return (r && r[prop]) || fb; }
  function dgnStep(i, fb) { var r = NEU.engineLook && NEU.engineLook.ramp && NEU.engineLook.ramp('dungeon'); return (r && r[i]) || fb; }
  /* Crisp pixel-art role-coded enemy projectile (1px dark rim + core + small glint, integer px)
     so bullet/pellet/rocket/bolt never clash with pickup gold (#FFD25E) or hazard orange (#FF7A2E). */
  function drawRoleShot(c, s, core, rim) {
    var x = s.dx | 0, y = s.dy | 0;
    if (s.k === 'pellet') {
      P.fr(c, x - 3, y - 3, 6, 6, rim);
      P.fr(c, x - 2, y - 2, 4, 4, core);
      P.fr(c, x - 1, y - 1, 2, 1, '#FFB0C4');
      return;
    }
    if (s.k === 'bolt') {
      /* Diamond enemy bolt: distinct shape + crimson role hue */
      P.fr(c, x - 1, y - 5, 2, 10, rim);
      P.fr(c, x - 3, y - 3, 6, 6, rim);
      P.fr(c, x - 5, y - 1, 10, 2, rim);
      P.fr(c, x - 1, y - 4, 2, 8, core);
      P.fr(c, x - 2, y - 2, 4, 4, core);
      P.fr(c, x - 4, y - 1, 8, 2, core);
      P.fr(c, x - 1, y - 1, 2, 2, '#FFD0DC');
      return;
    }
    if (s.k === 'rocket') {
      var horiz = Math.abs(s.vx || 0) >= Math.abs(s.vy || 0);
      var sx = s.vx >= 0 ? 1 : -1, sy = s.vy >= 0 ? 1 : -1;
      if (horiz) {
        P.fr(c, x - 6, y - 3, 12, 6, rim);
        P.fr(c, x - 5, y - 2, 10, 4, core);
        P.fr(c, x + sx * 4, y - 1, 2, 2, '#FFD0DC');
        P.fr(c, x - sx * 7, y - 1, 2, 2, roleCol('hazard', 'core', '#FF7A2E'));
      } else {
        P.fr(c, x - 3, y - 6, 6, 12, rim);
        P.fr(c, x - 2, y - 5, 4, 10, core);
        P.fr(c, x - 1, y + sy * 4, 2, 2, '#FFD0DC');
        P.fr(c, x - 1, y - sy * 7, 2, 2, roleCol('hazard', 'core', '#FF7A2E'));
      }
      return;
    }
    /* 'bullet': crisp elongated round/streak with dark rim */
    var bh = Math.abs(s.vx || 0) >= Math.abs(s.vy || 0);
    if (bh) {
      P.fr(c, x - 5, y - 3, 10, 6, rim);
      P.fr(c, x - 4, y - 2, 8, 4, core);
      P.fr(c, x - 2, y - 1, 4, 1, '#FFB0C4');
    } else {
      P.fr(c, x - 3, y - 5, 6, 10, rim);
      P.fr(c, x - 2, y - 4, 4, 8, core);
      P.fr(c, x - 1, y - 2, 1, 4, '#FFB0C4');
    }
  }
  function fxShot(c, s, k) {
    var im = fxIm(k), sh = im && NEU.dgSheets[k], w, h;
    if (!im) return false;
    w = sh.fw || sh.w; h = sh.fh || sh.h;
    c.save(); c.translate(s.dx | 0, s.dy | 0); c.rotate(Math.atan2(s.vy || 0, s.vx || 1));
    c.drawImage(im, 0, 0, w, h, (-w / 2) | 0, (-h / 2) | 0, w, h); c.restore();
    return true;
  }

    /* ── AI families ───────────────────────────────────────────────────── */
  function fighter(f, dt) {
    var d = f.d, dx = hx() - f.x, stuck, v;
    if (f.st === 1) { f.t -= dt; f.vx *= 0.8; if (f.t <= 0) { throwHammer(f); f.st = 0; f.cd = 3; } body(f, dt); return; }
    if (f.turn > 0) f.turn -= dt; else f.face = sgn(dx) || f.face;
    v = f.face * f.v;
    f.vx += Math.max(-f.v * 4 * dt, Math.min(f.v * 4 * dt, v - f.vx));
    stuck = body(f, dt);
    if (stuck && f.ground) f.vy = HOP;
    if (Math.abs(f.vx) < 8) f.stall = (f.stall || 0) + dt; else f.stall = 0;
    if (f.stall > 2) { f.turn = 2; f.face = -f.face; f.stall = 0; }
    if (d.leap && f.ground && (f.cd -= dt) <= 0 && Math.abs(dx) < 96 && Math.abs(hy() - f.y) < 40) { f.vx = sgn(dx) * 360; f.vy = -300; f.cd = 2; }
    if (d.hammer && (f.cd -= dt) <= 0 && Math.abs(dx) < 25 * T && onScreen(f.x, f.y, 2 * T) && seeLine(f.x, f.y, hx(), hy())) { f.st = 1; f.t = TELEGRAPH.hammer; f.aim = { x: hx(), y: hy() }; }
  }
  function throwHammer(f) { var a = Math.atan2(f.aim.y - f.y, f.aim.x - f.x); shoot({ k: 'hammer', x: f.x, y: f.y - 8, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, r: 12, life: 2.2, back: 0.9, home: f, ghost: 1 }); }
  function ranged(f, dt) {
    var g = GUN[f.d.gun], dx = hx() - f.x, d = Math.sqrt(dx * dx + (hy() - f.y) * (hy() - f.y)), see = d < g.range && onScreen(f.x, f.y, 2 * T) && seeLine(f.x, f.y - 6, hx(), hy());
    if (see && f.ground) {
      f.vx *= 0.7; f.face = sgn(dx) || f.face; body(f, dt);
      if (f.t < 0) f.t = g.first;
      f.t -= dt;
      if (f.t > 0.25) f.aim = { x: hx(), y: hy() };
      f.warn = f.t < 1;
      if (f.t <= 0) { fire(f, g); f.t = g.every; f.warn = false; }
      return;
    }
    f.warn = false; if (f.t >= 0 && !see) f.t = Math.max(f.t, 0.5);
    f.face = sgn(dx) || f.face; f.vx += Math.max(-f.v * 4 * dt, Math.min(f.v * 4 * dt, f.face * f.v - f.vx));
    if (body(f, dt) && f.ground) f.vy = HOP;
  }
  function fire(f, g) {
    var a = Math.atan2(f.aim.y - (f.y - 6), f.aim.x - f.x), k;
    if (f.d.gun === 'shotgun') { for (k = -1; k <= 1; k++) shoot({ k: 'pellet', x: f.x, y: f.y - 6, vx: Math.cos(a + k * 0.15) * g.v, vy: Math.sin(a + k * 0.15) * g.v, life: 1 }); }
    else shoot({ k: f.d.gun === 'rocket' ? 'rocket' : 'bullet', x: f.x + f.face * 10, y: f.y - 6, vx: Math.cos(a) * g.v, vy: Math.sin(a) * g.v, life: 2, boom: f.d.gun === 'rocket' ? 32 : 0 });
  }
  /* Terraria Caster AI: a floor tile with 3x4 clear air above and a dungeon wall behind, inside 41x41 tiles round you
     (where you will be in 0.33 s) and more than 5 tiles away; prefer one on screen */
  function spot(f) {
    var h = hero(), cx = Math.floor((h.x + h.vx * 0.33) / T), cy = Math.floor((h.y + h.vy * 0.33) / T), i, x, y, a, b, ok, v = P.view(), c = P.cam();
    for (i = 0; i < 80; i++) {
      x = cx - 20 + ((rnd() * 41) | 0); y = cy - 20 + ((rnd() * 41) | 0);
      if (Math.abs(x - cx) <= 5 && Math.abs(y - cy) <= 5) continue;
      if (!P.solid(x, y) || P.solid(x, y - 1)) continue;
      ok = P.cell(x, y - 1) !== ' ';
      for (a = -1; a <= 1 && ok; a++) for (b = 1; b <= 4 && ok; b++) if (P.solid(x + a, y - b)) ok = false;
      if (ok && i < 60 && ((x * T < c.x || x * T > c.x + v.w || y * T < c.y || y * T > c.y + v.h))) continue;
      if (ok) return zoneClamp(f, { x: (x + 0.5) * T, y: y * T - f.h / 2, t: 0.5 });
    }
    return null;
  }
  function caster(f, dt) {
    var sp = SPELL[f.d.spell];
    body(f, dt); f.vx = 0; f.face = sgn(hx() - f.x) || f.face;
    if (f.tp) { f.tp.t -= dt; if (f.tp.t <= 0) { f.x = f.tp.x; f.y = f.tp.y; f.tp = null; f.n = 0; f.t = sp.first; f.mute = false; f.cyc = sp.cycle; } return; }
    f.cyc -= dt;
    if (f.cyc <= 0 || f.n >= sp.per * (f.d.spell === 'souls' ? 3 : 1)) { f.tp = spot(f); if (!f.tp) { f.n = 0; f.cyc = sp.cycle; } return; }
    if (f.mute || !onScreen(f.x, f.y, 2 * T)) return;
    f.t -= dt;
    if (f.d.spell === 'beam') {
      if (f.t < TELEGRAPH.beam && !f.path) f.path = beamPath(f.x, f.y - 8, Math.atan2(hy() - f.y + 8, hx() - f.x) + (rnd() - 0.5) * 0.1);
      if (f.t <= 0) { shoot({ k: 'beam', x: f.x, y: f.y, vx: 0, vy: 0, life: 0.15, path: f.path, hit: 1 }); f.path = null; f.n++; f.t = sp.next; }
    } else if (f.d.spell === 'souls') {
      if (f.t <= 0) { var o = aimAt(f, 120); shoot({ k: 'soul', x: f.x, y: f.y - 10, vx: o.vx, vy: o.vy, life: 2.5, home: 1, ghost: 1 }); f.n++; f.t = f.n % 3 ? 0.33 : sp.next; }
    } else {
      if (!f.mark) f.mark = { x: hx(), y: hy(), t: f.t };
      if (f.t <= 0) { shoot({ k: 'bolt', x: f.x, y: f.y - 10, tx: f.mark.x, ty: f.mark.y, vx: 0, vy: 0, life: 3, ghost: 1 }); f.mark = null; f.n++; f.t = sp.next; }
    }
  }
  /* Necromancer shadow beam: an instant ray that bounces off walls, 112.5 tiles long */
  function beamPath(x, y, a) {
    var pts = [x, y], vx = Math.cos(a) * 4, vy = Math.sin(a) * 4, n, len = 1800, b = 0;
    for (n = 0; n < len / 4 && b < 4; n++) {
      if (solidAt(x + vx, y)) { vx = -vx; pts.push(x, y); b++; }
      if (solidAt(x, y + vy)) { vy = -vy; pts.push(x, y); b++; }
      x += vx; y += vy;
    }
    pts.push(x, y); return pts;
  }
  /* Cursed Skull: drifts at you through walls on a wobble; every 4 s it stops, glows, and lunges */
  function skull(f, dt) {
    var a = Math.atan2(hy() - f.y, hx() - f.x), w;
    f.t += dt; f.face = sgn(hx() - f.x) || f.face;
    if (f.st === 0) {
      w = Math.sin(f.t * 4) * 30;
      f.vx = Math.cos(a) * f.v - Math.sin(a) * w; f.vy = Math.sin(a) * f.v + Math.cos(a) * w;
      if (f.t > 4 && onScreen(f.x, f.y, 2 * T)) { f.st = 1; f.t = 0; }
      if (f.d.flame && (f.cd -= dt) <= 0) { f.cd = 2; if ((!solidAt(f.x, f.y) || f.angry) && onScreen(f.x, f.y, 2 * T)) f.glow = TELEGRAPH.flame; }
    } else if (f.st === 1) { f.vx *= 0.9; f.vy *= 0.9; if (f.t > TELEGRAPH.lunge) { f.st = 2; f.t = 0; f.lx = Math.cos(a) * 240; f.ly = Math.sin(a) * 240; } }
    else { f.vx = f.lx; f.vy = f.ly; if (f.t > 0.6) { f.st = 0; f.t = 0; } }
    if (f.glow > 0 && (f.glow -= dt) <= 0) { var o = aimAt(f, 360); shoot({ k: 'flame', x: f.x, y: f.y, vx: o.vx, vy: o.vy, life: 3, ghost: 1 }); }
    f.x += f.vx * dt; f.y += f.vy * dt;
  }
  /* DungeonSpiritAI (CalamityRegularEnemyAI.cs): velocity = (velocity*100 + toward*speed) / 101 per tick */
  function spirit(f, dt) {
    var dx = hx() - f.x, dy = hy() - f.y, d = Math.sqrt(dx * dx + dy * dy) || 1, k = 1 - Math.pow(100 / 101, dt * 60);
    f.vx += (dx / d * f.v - f.vx) * k; f.vy += (dy / d * f.v - f.vy) * k; f.x += f.vx * dt; f.y += f.vy * dt; f.face = sgn(f.vx) || f.face;
    if (f.shoots) {
      /* REVIEW: a windup may only build while the ring is on screen, so the 0.4 s tell is always seen. */
      if (!onScreen(f.x, f.y, 2 * T)) { f.warn = false; return; }
      f.t += dt;
      f.warn = f.t >= 2.5 - TELEGRAPH.ghost;
      if (f.t >= 2.5) { f.t = 0; f.warn = false; var o = aimAt(f, 600); shoot({ k: 'ghost', x: f.x, y: f.y, vx: o.vx, vy: o.vy, life: 2, ghost: 1 }); }
    }
  }
  /* Renegade Warlock: a fighter (Chaos Elemental AIType) that blinks next to you when it cannot reach you */
  function warlock(f, dt) {
    var h = hero(), c, i, x, y;
    if (f.tp) { f.tp.t -= dt; if (f.tp.t <= 0) { f.x = f.tp.x; f.y = f.tp.y; f.tp = null; f.lost = 0; } return; }
    fighter(f, dt);
    f.lost = (Math.abs(hy() - f.y) > 4 * T || f.stall > 1.2) ? (f.lost || 0) + dt : 0;
    if (f.lost > 1.5) {
      c = Math.floor(h.x / T); y = Math.floor(h.y / T);
      for (i = 0; i < 20 && !f.tp; i++) { x = c + (rnd() < 0.5 ? -1 : 1) * (3 + ((rnd() * 4) | 0)); if (P.solid(x, y) && !P.solid(x, y - 1) && !P.solid(x, y - 2) && !P.solid(x, y - 3)) f.tp = zoneClamp(f, { x: (x + 0.5) * T, y: y * T - f.h / 2, t: 0.5 }); else if (!P.solid(x, y) && P.solid(x, y + 1) && !P.solid(x, y - 1) && !P.solid(x, y - 2)) f.tp = zoneClamp(f, { x: (x + 0.5) * T, y: (y + 1) * T - f.h / 2, t: 0.5 }); }
      f.lost = 0;
    }
  }
  function ball(f, dt) { f.t += dt; var a = Math.sin(f.t * Math.PI * 2 / 2.4) * 0.6; f.x = f.px + Math.sin(a) * f.len; f.y = f.py + Math.cos(a) * f.len; }
  /* Blazing Wheel: crawls round block edges, keeping the wall on its right */
  function wheel(f, dt) {
    var tries, nx, ny, r, d = null;
    f.pr += f.v * dt / T;
    while (f.pr >= 1) {
      f.pr -= 1; f.cx += f.dx; f.cy += f.dy;
      for (tries = 0; tries < 4; tries++) {
        r = tries === 0 ? [-f.dy, f.dx] : tries === 1 ? [f.dx, f.dy] : tries === 2 ? [f.dy, -f.dx] : [-f.dx, -f.dy];
        nx = f.cx + r[0]; ny = f.cy + r[1];
        if (!P.solid(nx, ny)) { d = r; break; }
      }
      if (d) { f.dx = d[0]; f.dy = d[1]; }
    }
    f.x = (f.cx + 0.5 + f.dx * f.pr) * T; f.y = (f.cy + 0.5 + f.dy * f.pr) * T;
  }
  var AI = { fighter: fighter, ranged: ranged, caster: caster, skull: skull, spirit: spirit, warlock: warlock, ball: ball, wheel: wheel };

  /* ── hits ──────────────────────────────────────────────────────────── */
  function pop(x, y, text) { pops.push({ x: x, y: y, t: 0.8, s: text }); }
  function hitFoe(f, n, dir) {
    var sp;
    if (!f || f.dead) return;
    if (!f.d.hp) { if (!f.said || f.said < 0) pop(f.x, f.y - 20, 'INVULNERABLE'); f.said = 0.6; return; }
    f.hp -= n; f.flash = 0.12;
    if (!f.d.stiff && f.d.ai !== 'spirit' && f.d.ai !== 'skull') { f.vx = dir * 180; f.vy = -120; }
    if (f.d.ai === 'ranged') f.t = GUN[f.d.gun].hit;
    if (f.d.ai === 'caster') { sp = SPELL[f.d.spell]; if (rnd() < sp.hitTp) f.tp = spot(f); else if (f.d.spell === 'souls') { f.mute = true; f.cyc = Math.min(f.cyc, 2.33); } }
    if (f.d.flame) f.angry = true;
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small', { zone: 'dungeon' });
    if (f.hp <= 0) die(f);
  }
  function die(f) {
    var n;
    var sh0 = sheet(f.s);
    f.dead = true; if (f.sp) f.sp.cd = 20;
    if (sh0 && !P.replaying()) dying.push({ s: f.s, fr: frameOf(f, sh0), x: f.x, y: f.y, face: f.face, h: f.h, ay: f.d.ai === 'skull' || f.d.ai === 'spirit' || f.d.ai === 'ball' || f.d.ai === 'wheel' ? (sh0.fh - f.h) / 2 : 2, t: 0.3, d: 0.3, sh: sh0 });
    if (NEU.juice && NEU.juice.burst) NEU.juice.burst(f.x, f.y, 10, dgnStep(5, '#E8DCC8'), 120);
    fxs.push({ x: f.x, y: f.y, t: 0.45, d: 0.45, k: f.d.hammer ? 'fxHolySmite' : 'fxGigHitY' });
    if (NEU.save && NEU.save.addCoins && !P.replaying()) NEU.save.addCoins(1 + ((rnd() * 2) | 0));
    if (f.d.big && rnd() < 1 / 6) spawn('s', f.x / T - 0.5, f.y / T - 0.5);
    if (f.d.phantom && NEU.save && NEU.save.flag) {
      n = (NEU.save.flag('dgn_phantoms') | 0) + 1; NEU.save.flag('dgn_phantoms', n);
      if ((n === 10 || n === 20) && NEU.talk) NEU.talk([PHANTOM[n / 10 - 1]], 'narr');
    }
  }
  /* the axe: a front arc 28 px out, or under the feet on a down-swing; it breaks pots and hits foes */
  function axe(h, down, charged) {
    var x0 = down ? h.x - (charged ? 26 : 14) : h.face > 0 ? h.x - (charged ? 2 : 0) : h.x - (charged ? 48 : 30);
    var x1 = down ? h.x + (charged ? 26 : 14) : h.face > 0 ? h.x + (charged ? 48 : 30) : h.x + (charged ? 2 : 0);
    var y0 = down ? h.y - (charged ? 8 : 4) : h.y - (charged ? 44 : 30), y1 = down ? h.y + (charged ? 26 : 18) : h.y + (charged ? 8 : 2), i, f, e, hits = 0, L = P.level0();
    for (i = 0; i < foes.length; i++) {
      f = foes[i];
      if (!f.dead && f.x + f.w / 2 > x0 && f.x - f.w / 2 < x1 && f.y + f.h / 2 > y0 && f.y - f.h / 2 < y1) { hitFoe(f, charged ? 2 : 1, h.face); hits++; }
    }
    for (i = 0; i < L.entities.length; i++) {
      e = L.entities[i];
      if (e.t === 'pot' && !e.dead && (e.x + 2) * T > x0 && e.x * T < x1 && (e.y + 1) * T > y0 && (e.y - 1) * T < y1) {
        e.dead = true; hits++;
        if (NEU.juice && NEU.juice.burst) NEU.juice.burst((e.x + 1) * T, e.y * T, 8, '#8A9AB8', 90);
        if (NEU.save && NEU.save.addCoins && !P.replaying()) NEU.save.addCoins(1 + ((rnd() * 2) | 0));
      }
    }
    return hits;
  }

  /* ── the level hooks ──────────────────────────────────────────────── */
  function active(f) { var v = P.view(); return Math.abs(f.x - hx()) < v.w * 1.5 && Math.abs(f.y - hy()) < v.h * 1.5; }
  function onScreen(x, y, m) { var v = P.view(), c = P.cam(); return x > c.x - m && x < c.x + v.w + m && y > c.y - m && y < c.y + v.h + m; }
  /* P1-19: clamped edge point for an off-view threat, or null when visible.
     Pure (world coords in, world coords out) so HUD and tests share it. */
  function caret(x, y, cx, cy, w, h) {
    var m = 14;
    if (x >= cx && x <= cx + w && y >= cy && y <= cy + h) return null;
    var px = Math.max(cx + m, Math.min(cx + w - m, x)), py = Math.max(cy + m, Math.min(cy + h - m, y));
    var side = x < cx ? 'l' : x > cx + w ? 'r' : y < cy ? 't' : 'b';
    if ((side === 'l' || side === 'r') && (y < cy || y > cy + h)) side = Math.abs(x - px) >= Math.abs(y - py) ? side : (y < cy ? 't' : 'b');
    return { x: px, y: py, side: side };
  }
  /* D7: a foe belongs to the zone it spawned in; it never wanders into its neighbour. */
  function zoneOf(f) {
    var zs = def.zones, i, id = f.sp ? f.sp.zone : f.zoneId;
    if (!id || !zs) return null;
    for (i = 0; i < zs.length; i++) if (zs[i].id === id) return zs[i];
    return null;
  }
  function zoneClamp(f, p) {
    var z = zoneOf(f);
    if (!z || !p) return p;
    p.x = Math.max((z.x + 0.5) * T, Math.min((z.x + 39.5) * T, p.x));
    p.y = Math.max((z.y + 0.5) * T, Math.min((z.y + 23.5) * T, p.y));
    return p;
  }
  function leash(f) {
    var z = zoneOf(f);
    if (!z) return;
    f.x = Math.max((z.x + 0.5) * T, Math.min((z.x + 39.5) * T, f.x));
    f.y = Math.max((z.y + 0.5) * T, Math.min((z.y + 23.5) * T, f.y));
  }
  /* D7: a chasing foe stuck on geometry for 2 s drops its target and picks a fresh one. */
  function chaseRetarget(f, dt) {
    var a = f.d.ai;
    if (a !== 'fighter' && a !== 'ranged' && a !== 'warlock' && a !== 'skull' && a !== 'spirit') return;
    if (f.rx === undefined) { f.rx = f.x; f.ry = f.y; f.rt = 0; f.retarget = 0; }
    f.rt += dt;
    if (f.rt < 2) return;
    if (Math.abs(f.x - f.rx) + Math.abs(f.y - f.ry) < 4) {
      f.retarget++;
      if (a === 'ranged' || a === 'fighter' || a === 'warlock') { f.turn = 1; f.face = -f.face; f.vx = f.face * f.v; f.vy = HOP; }
      else { f.vx += (rnd() - 0.5) * 120; f.vy += (rnd() - 0.5) * 120; }
    }
    f.rt = 0; f.rx = f.x; f.ry = f.y;
  }
  function fade(dt) {
    var i;
    for (i = dying.length - 1; i >= 0; i--) if ((dying[i].t -= dt) <= 0) dying.splice(i, 1);
    for (i = pops.length - 1; i >= 0; i--) if ((pops[i].t -= dt) <= 0) pops.splice(i, 1);
    for (i = fxs.length - 1; i >= 0; i--) if ((fxs[i].t -= dt) <= 0) fxs.splice(i, 1);
  }
  function gateBusy(sp) {
    var G = NEU.dungeon && NEU.dungeon.gate, D = NEU.dungeon && NEU.dungeon.chamber;
    return !!(G && D && G.state() !== 'closed' && Math.abs(sp.x - D.door.x) < 24 && Math.abs(sp.y - D.door.y) < 12);
  }
  function tick(dt) {
    var i, f, s, sp, sps = def.spawners, h = hero(), dx, dy, d;
    F.x = h.x; F.y = h.y - P.hh / 2; F.fx = h.face; F.fy = 0;
    if (kit) { if (P.level0().hp) kit.maxHp = P.level0().hp; kit.hp = h.hp; kit.tick(dt); }
    if (P.replaying()) return;
    /* the chamber fight (dgn-polt.js) owns the tick once it has engaged: the foes sleep and no hostile shot from outside is left to reach it */
    if (NEU.dgnPolt && NEU.dgnPolt.step && NEU.dgnPolt.step(dt)) { shots.length = 0; fade(dt); return; }
    for (i = 0; i < foes.length; i++) { foes[i].ox = foes[i].x; foes[i].oy = foes[i].y; }
    for (i = 0; i < shots.length; i++) { shots[i].ox = shots[i].x; shots[i].oy = shots[i].y; }
    for (i = 0; i < foes.length; i++) {
      f = foes[i]; if (f.dead) continue;
      if (!active(f)) { leash(f); continue; }
      if (f.flash > 0) f.flash -= dt; if (f.said > 0) f.said -= dt; f.born += dt;
      AI[f.d.ai](f, dt);
      leash(f); chaseRetarget(f, dt);
      if (!f.dead && touchHero(f)) hurtHero(1, sgn(h.x - f.x));
    }
    for (i = shots.length - 1; i >= 0; i--) {
      s = shots[i]; s.age += dt;
      if (s.k === 'hammer' && s.age > s.back) { dx = s.home.x - s.x; dy = s.home.y - s.y; d = Math.sqrt(dx * dx + dy * dy) || 1; s.vx = dx / d * 360; s.vy = dy / d * 360; if (d < 12 || s.home.dead) s.age = s.life; }
      if (s.k === 'soul' && Math.abs(hx() - s.x) + Math.abs(hy() - s.y) < 200) { dx = hx() - s.x; dy = hy() - s.y; d = Math.sqrt(dx * dx + dy * dy) || 1; s.vx += (dx / d * Math.min(160, d * 2) - s.vx) * 0.05; s.vy += (dy / d * Math.min(160, d * 2) - s.vy) * 0.05; }
      if (s.k === 'bolt') { dx = s.tx - s.x; dy = s.ty - s.y; d = Math.sqrt(dx * dx + dy * dy); if (d < 12) { s.k = 'fire'; s.age = 0; s.life = 2; s.r = 28; s.vx = s.vy = 0; } else { s.vx = dx / d * 700; s.vy = dy / d * 700; } }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.age >= s.life) { shots.splice(i, 1); continue; }
      if (!s.ghost && s.k !== 'beam' && s.k !== 'fire' && s.k !== 'boom' && solidAt(s.x, s.y)) { if (s.boom) explode(s); else shots.splice(i, 1); continue; }
      if (s.k === 'beam') { if (s.hit && onBeam(s.path)) hurtHero(1, 0); s.hit = 0; continue; }
      if (kit) kit.graze(s);
      if (Math.abs(hx() - s.x) < P.hw + s.r && Math.abs(hy() - s.y) < P.hh / 2 + s.r) {
        if (s.boom) explode(s); else hurtHero(1, sgn(s.vx));
        if (s.k === 'hammer' && !s.smit) { s.smit = 1; fxs.push({ x: s.x, y: s.y, t: 0.4, d: 0.4, k: 'fxHolySmite' }); }
        if (s.k !== 'fire' && s.k !== 'boom' && s.k !== 'hammer') shots.splice(i, 1);
      }
    }
    fade(dt);
    /* Terraria-style respawn: a spawner refills off screen and far away after 20 s; a fighter is Bone Lee 1 in 30 */
    for (i = 0; i < sps.length; i++) {
      sp = sps[i]; if (sp.foe && !sp.foe.dead) continue;
      if (sp.cd > 0) { sp.cd -= dt; continue; }
      if (onScreen((sp.x + 0.5) * T, (sp.y + 0.5) * T, 48) || Math.abs((sp.x + 0.5) * T - h.x) < 24 * T) continue;
      if (gateBusy(sp)) continue;   /* nothing new walks out near the bone door once it is open */
      sp.foe = spawn('ath'.indexOf(sp.k) >= 0 && rnd() < 1 / 30 ? 'j' : sp.k, sp.x, sp.y, sp);
    }
    for (i = foes.length - 1; i >= 0; i--) if (foes[i].dead) foes.splice(i, 1);
  }
  function explode(s) { if (s.k === 'boom') return; s.k = 'boom'; s.age = 0; s.life = 0.3; s.r = s.boom; s.vx = s.vy = 0; if (Math.abs(hx() - s.x) < s.boom + P.hw && Math.abs(hy() - s.y) < s.boom + P.hh / 2) hurtHero(1, sgn(hx() - s.x)); }
  function onBeam(p) {
    var i, ax, ay, bx, by, t, qx, qy, L;
    for (i = 0; i + 3 < p.length; i += 2) {
      ax = p[i]; ay = p[i + 1]; bx = p[i + 2]; by = p[i + 3]; L = (bx - ax) * (bx - ax) + (by - ay) * (by - ay) || 1;
      t = Math.max(0, Math.min(1, ((hx() - ax) * (bx - ax) + (hy() - ay) * (by - ay)) / L)); qx = ax + (bx - ax) * t; qy = ay + (by - ay) * t;
      if (Math.abs(hx() - qx) < P.hw + 2 && Math.abs(hy() - qy) < P.hh / 2 + 2) return true;
    }
    return false;
  }
  function open() {
    var i, sps = def.spawners;
    foes.length = 0; shots.length = 0; pops.length = 0; fxs.length = 0; dying.length = 0;
    kit = NEU.kit ? NEU.kit.create({ F: F, box: box, noMelee: true, maxHp: P.level0().hp || 6, adapter: {
      targets: function () { var out = [], i; if (enc()) return NEU.dgnPolt.targets(); for (i = 0; i < foes.length; i++) if (!foes[i].dead && foes[i].d.hp && onScreen(foes[i].x, foes[i].y, 0)) out.push(foes[i]); return out; },
      damage: function (t, n, kind) { if (enc()) NEU.dgnPolt.damage(t, n, kind); else if (kind !== 'melee') hitFoe(t, 1, sgn(t.x - F.x)); },
      hurtPlayer: function (n) { P.hurt(n, enc() ? NEU.dgnPolt.lastDir() : lastDir); }
    } }) : null;
    if (P.replaying()) return;
    for (i = 0; i < sps.length; i++) { sps[i].cd = 0; sps[i].foe = spawn(sps[i].k, sps[i].x, sps[i].y, sps[i]); }
  }

  /* ── drawing: bodies under the light map, telegraphs and shots above it ──
     Bodies and shots are drawn between their last two fixed steps with the render alpha the camera and the hero use
     (P.alpha), so nothing judders against the interpolated camera. A jump over 32 px (a blink, a lunge) is not blended. */
  function ip(o, c, a) { return o == null || Math.abs(c - o) > 32 ? c : o + (c - o) * a; }
  function lerp() {
    var a = P.alpha ? P.alpha() : 1, i, f, s;
    for (i = 0; i < foes.length; i++) { f = foes[i]; f.dx = ip(f.ox, f.x, a); f.dy = ip(f.oy, f.y, a); }
    for (i = 0; i < shots.length; i++) { s = shots[i]; s.dx = ip(s.ox, s.x, a); s.dy = ip(s.oy, s.y, a); }
  }
  /* Every pick stays inside the sheet (short sheets never index past their last frame); `now` (ms) overrides the sim clock for tests. */
  function frameOf(f, sh, now?) {
    var n = Math.max(1, sh.frames | 0), d = f.d, a, idx,
      t = now !== undefined ? (now / 160) | 0 : P.reduced() ? 0 : (P.time() * 1000 / 160) | 0,   /* the sim clock: it stops with hit-stop and pause */
      walk = ((f.walked || 0) / 8) | 0, moving = Math.abs(f.vx || 0) > 8;
    if (d.ai === 'fighter' || d.ai === 'warlock') idx = !f.ground ? 1 : moving ? 2 + walk % Math.max(1, n - 2) : 0;
    else if (d.ai === 'ranged') {
      if (f.warn || f.t >= 0 && !moving) { a = Math.atan2((f.aim ? f.aim.y : f.y) - f.y, Math.abs((f.aim ? f.aim.x : f.x) - f.x) || 1); idx = Math.round(2 + a / 0.6); }
      else idx = moving ? 5 + walk % Math.max(1, n - 5) : 0;
    }
    else if (d.ai === 'caster') idx = f.t < 0.5 ? (f.t < 0.15 ? 2 : 1) : 0;
    else if (d.ai === 'skull') idx = n > 3 ? (f.glow > 0 ? 3 + t % 3 : t % 3) : f.st ? 2 : 0;
    else idx = t % n;
    return Math.max(0, Math.min(n - 1, idx));
  }
  function draw(c, cx, cy) {
    var i, f, sh, k, L = NEU.dungeonLook, x, y, fl, still = P.reduced(), d, g;
    lerp();
    if (!NEU.gfx) return;
    for (i = 0; i < foes.length; i++) {
      f = foes[i]; if (f.dead || enc() || !onScreen(f.dx, f.dy, 64)) continue;   /* the fight hides the sleeping foes of the vault behind it */
      sh = sheet(f.s); if (!sh) continue;
      if (f.d.ai === 'ball') for (k = 0; k < f.len; k += 12) L.cut(c, 'dgLink', 0, 0, 12, 12, f.px + (f.dx - f.px) * k / f.len - 6 - cx, f.py + (f.dy - f.py) * k / f.len - 6 - cy);
      x = f.dx - sh.fw / 2 - cx; y = f.dy + f.h / 2 - sh.fh - cy + (f.d.ai === 'skull' || f.d.ai === 'spirit' || f.d.ai === 'ball' || f.d.ai === 'wheel' ? (sh.fh - f.h) / 2 : 2);
      /* a blink while it blinks to a new spot; a stepped fade-in for the first 0.3 s of a spawn (a dead brute's spirit rises where it fell) */
      if (f.tp && (still || ((P.time() * 1000 / 150) | 0) & 1)) c.globalAlpha = 0.5;
      else if (!still && f.born < 0.3) c.globalAlpha = Math.ceil(f.born / 0.3 * 4) / 4 || 0.25;
      L.cut(c, f.s, 0, frameOf(f, sh) * sh.fh, sh.fw, sh.fh, x, y, f.face > 0);
      c.globalAlpha = 1;
      /* the hurt frame: the sprite's own silhouette floods white for the 0.12 s hit window (dim under the calm-flash setting) */
      if (f.flash > 0) {
        fl = P.flashCol();
        P.tint(c, x, y, sh.fw, sh.fh, function (gg) { L.cut(gg, f.s, 0, frameOf(f, sh) * sh.fh, sh.fw, sh.fh, 0, 0, f.face > 0); }, fl.c, fl.a * Math.min(1, f.flash / 0.08));
        c.globalAlpha = 1;
      }
    }
    /* death: the body whitens and folds into the floor over 0.3 s while the burst plays (reduced motion: the burst alone) */
    if (!still) for (i = 0; i < dying.length; i++) {
      d = dying[i]; k = 1 - d.t / d.d; sh = d.sh; if (!onScreen(d.x, d.y, 64)) continue;
      fl = P.flashCol();
      c.save(); c.translate((d.x - cx) | 0, (d.y + d.h / 2 + d.ay - cy) | 0); c.scale(1 + 0.3 * k, Math.max(0.05, 1 - k));
      P.tint(c, -sh.fw / 2, -sh.fh, sh.fw, sh.fh, function (gg) { L.cut(gg, d.s, 0, d.fr * sh.fh, sh.fw, sh.fh, 0, 0, d.face > 0); }, fl.c, fl.a * (1 - k * 0.6));
      c.restore(); c.globalAlpha = 1;
    }
  }
  function line(c, x0, y0, x1, y1, col, step) {
    var d = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)), n = Math.max(1, Math.floor(d / (step || 4))), i;
    c.fillStyle = col;
    for (i = 0; i <= n; i++) c.fillRect((x0 + (x1 - x0) * i / n) | 0, (y0 + (y1 - y0) * i / n) | 0, 2, 2);
  }
  function ring(c, x, y, r, col) { var k; c.fillStyle = col; for (k = 0; k < 16; k++) c.fillRect((x + Math.cos(k * 0.3927) * r) | 0, (y + Math.sin(k * 0.3927) * r) | 0, 2, 2); }
  function hud(c, cx, cy) {
    var i, f: any, s, v = P.view(), k, p, still = P.reduced();
    lerp();
    box.AX = cx; box.AY = cy; box.AW = v.w; box.AH = v.h;
    if (!NEU.gfx) return;
    c.save(); c.translate(-cx, -cy);
    var bulCore = roleCol('bullet', 'core', '#FF4A6E'), bulRim = roleCol('bullet', 'rim', '#5A0A22');
    var bulAlt = roleCol('bullet', 'alt', '#4AE0FF'), bulAltRim = roleCol('bullet', 'altRim', '#0A3A4A');
    var hazCore = roleCol('hazard', 'core', '#FF7A2E');
    var blink2Hz = still || (((P.time() * 4) | 0) & 1) === 0;
    for (i = 0; i < foes.length; i++) {
      f = foes[i]; if (f.dead) continue;
      if (f.d.ai === 'ranged' && f.aim && f.t >= 0 && f.t < TELEGRAPH.ranged) line(c, f.dx + f.face * 10, f.dy - 6, f.aim.x, f.aim.y, f.t < 0.25 ? hazCore : (blink2Hz ? 'rgba(255,122,46,0.55)' : 'rgba(255,122,46,0.28)'), f.t < 0.25 ? 3 : 6);
      if (f.st === 1 && f.aim && f.d.hammer) line(c, f.dx, f.dy - 8, f.aim.x, f.aim.y, 'rgba(255,224,128,0.6)', 8);
      if (f.path) for (p = 0; p + 3 < f.path.length; p += 2) line(c, f.path[p], f.path[p + 1], f.path[p + 2], f.path[p + 3], 'rgba(176,96,255,0.5)', 6);
      if (f.mark) ring(c, f.mark.x, f.mark.y, 28, f.t < 0.5 ? hazCore : (blink2Hz ? 'rgba(255,122,46,0.55)' : 'rgba(255,122,46,0.28)'));
      if (f.tp) { ring(c, f.tp.x, f.tp.y, 6 + (still ? 0 : (f.tp.t * 20) | 0), '#E8D8FF'); P.fr(c, f.tp.x - 1, f.tp.y - 1, 2, 2, '#FFFFFF'); }
      if (f.glow > 0 || f.st === 1 && f.d.ai === 'skull') ring(c, f.dx, f.dy, f.r + 4, hazCore);
      if (f.d.ai === 'caster' && f.d.spell === 'souls' && f.t < TELEGRAPH.souls && !f.tp && !f.mute) P.fr(c, (f.dx + f.face * 10 - 2) | 0, (f.dy - 12) | 0, 4, 4, bulAlt);
      if (f.warn && f.d.ai === 'spirit') ring(c, f.dx, f.dy, f.r + 6, '#7FE3C4');
    }
    /* P1-19: off-screen threat carets at the view edge (world coords here). */
    for (i = 0; i < foes.length; i++) {
      f = foes[i]; if (f.dead) continue;
      var cp = caret(f.dx, f.dy, cx, cy, v.w, v.h);
      if (!cp) continue;
      var cc = f.d.ai === 'caster' ? bulAlt : bulCore;
      c.fillStyle = cc; c.beginPath();
      if (cp.side === 'l') { c.moveTo(cp.x - 6, cp.y); c.lineTo(cp.x + 4, cp.y - 6); c.lineTo(cp.x + 4, cp.y + 6); }
      else if (cp.side === 'r') { c.moveTo(cp.x + 6, cp.y); c.lineTo(cp.x - 4, cp.y - 6); c.lineTo(cp.x - 4, cp.y + 6); }
      else if (cp.side === 't') { c.moveTo(cp.x, cp.y - 6); c.lineTo(cp.x - 6, cp.y + 4); c.lineTo(cp.x + 6, cp.y + 4); }
      else { c.moveTo(cp.x, cp.y + 6); c.lineTo(cp.x - 6, cp.y - 4); c.lineTo(cp.x + 6, cp.y - 4); }
      c.closePath(); c.fill();
    }
    for (i = 0; i < shots.length; i++) {
      s = shots[i];
      if (s.k === 'beam') { for (p = 0; p + 3 < s.path.length; p += 2) line(c, s.path[p], s.path[p + 1], s.path[p + 2], s.path[p + 3], '#D8A0FF', 2); continue; }
      if (s.k === 'fire' || s.k === 'boom') {
        P.glow(c, s.dx, s.dy, s.r * 1.5, hazCore, 0.3); ring(c, s.dx, s.dy, s.r, hazCore); ring(c, s.dx, s.dy, s.r * 0.6, '#FFE0A0');
        var bim = fxIm(s.k === 'fire' ? 'dgFxFire' : 'dgFxBoom');
        if (bim) {
          if (s.k === 'fire') { var f: any = (s.age * 6) | 0, fs = 32; c.drawImage(bim, (f % 4) * fs, 0, fs, fs, (s.dx - fs / 2) | 0, (s.dy - fs / 2) | 0, fs, fs); }
          else { var bs = Math.max(48, Math.min(160, (s.r * 1.4) | 0)); c.drawImage(bim, 0, 0, 48, 48, (s.dx - bs / 2) | 0, (s.dy - bs / 2) | 0, bs, bs); }
        }
        continue;
      }
      if (s.k === 'hammer') {
        /* the mace turns with its flight — same rule fxShot applies to
           the other projectiles */
        var him = fxIm('dgHammer');
        if (him) {
          c.save(); c.translate(s.dx | 0, s.dy | 0);
          c.rotate(Math.atan2(s.vy || 0, s.vx || 1));
          c.drawImage(him, -19, -19, 38, 38);
          c.restore();
        } else NEU.dungeonLook.cut(c, 'dgHammer', 0, 0, 38, 38, s.dx - 19, s.dy - 19);
        continue;
      }
      if (s.k === 'bullet' || s.k === 'pellet' || s.k === 'rocket' || s.k === 'bolt') {
        P.glow(c, s.dx, s.dy, 12, bulCore, 0.25);
        drawRoleShot(c, s, bulCore, bulRim);
        continue;
      }
      k = { soul: bulAlt, flame: '#E8E8FF', ghost: '#7FE3C4' }[s.k] || bulCore;
      var sRim = s.k === 'soul' || s.k === 'ghost' ? bulAltRim : dgnStep(0, '#0A0A0E');
      P.glow(c, s.dx, s.dy, 12, k, 0.25);
      /* Subtle 1px dark contrast halo behind sprite shots so they read cleanly on purple dungeon stone. */
      P.fr(c, (s.dx - s.r / 2 - 1) | 0, (s.dy - s.r / 2 - 1) | 0, Math.max(4, (s.r + 2) | 0), Math.max(4, (s.r + 2) | 0), sRim);
      if (!fxShot(c, s, FXS[s.k])) P.fr(c, (s.dx - s.r / 2) | 0, (s.dy - s.r / 2) | 0, Math.max(2, s.r), Math.max(2, s.r), k);
    }
    for (i = 0; i < fxs.length; i++) {
      if (c.__pixi && NEU.gfx && NEU.fxBurstPixi) NEU.fxBurstPixi(c.__pixi, fxs[i].k, fxs[i].x, fxs[i].y, 1 - fxs[i].t / fxs[i].d, 1.4);
    }
    c.font = '16px "Pixelify Sans"'; c.textAlign = 'center'; c.textBaseline = 'bottom';
    for (i = 0; i < pops.length; i++) { c.fillStyle = '#12081E'; c.fillText(pops[i].s, (pops[i].x + 1) | 0, (pops[i].y + 1) | 0); c.fillStyle = '#FFE8A0'; c.fillText(pops[i].s, pops[i].x | 0, pops[i].y | 0); }
    c.textAlign = 'left';
    if (NEU.dgnPolt && NEU.dgnPolt.hudWorld) NEU.dgnPolt.hudWorld(c, cx, cy);   /* the chamber fight: boss, shots and soul box under the kit strip */
    if (kit && c.__pixi && NEU.gfx && kit.drawPixi) kit.drawPixi(c.__pixi);
    if (kit && kit.stripOpen) {
      c.font = '16px "Pixelify Sans"'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillStyle = '#FF9E30';
      c.fillText('< >', box.AX + (box.AW + Math.min(box.AW - 24, 464)) / 2 + 12 | 0, box.AY + box.AH / 2 - 16 | 0);
      c.fillText('ITEMS', box.AX + (box.AW + Math.min(box.AW - 24, 464)) / 2 + 12 | 0, box.AY + box.AH / 2 | 0);
    }
    c.restore();
    if (NEU.dgnPolt && NEU.dgnPolt.hudScreen) NEU.dgnPolt.hudScreen(c, cx, cy);   /* its name card and boss bar sit on screen pixels */
  }
  /* R7: e.key is routed by plat.js before it reaches us; a rebound key arrives here as its
     definition token already. Re-route explicitly so direct callers and rebound keys agree. */
  function key(k, down) {
    var lk = String(k).toLowerCase(), h = hero(), routed;
    if (!kit) return false;
    if (NEU.keys && NEU.keys.route) { routed = NEU.keys.route(k, {}); if (routed && !routed.swallow && routed.to) lk = String(routed.to).toLowerCase(); }
    /* the strip owns C (C again closes it); Left / Right hands over to the full C menu: items, equip, the recall potion */
    if (down && kit.stripOpen && (lk === 'arrowleft' || lk === 'arrowright') && NEU.inv) { kit.keydown('x'); NEU.inv.open(); return true; }
    if (down && kit.stripOpen) { kit.hp = h.hp; kit.keydown(lk); h.hp = Math.max(h.hp, kit.hp); return true; }
    if (down && lk === 'c') { kit.keydown('c'); return true; }
    if (lk === 'z') { if (down) kit.keydown('z'); else kit.keyup('z'); }
    return false;
  }
  function lights(list) {
    var h = hero(), i;
    list.push(h.x / T, (h.y - 11) / T, 0.8);
    if (kit) for (i = 0; i < kit.shots.length; i++) list.push(kit.shots[i].x / T, kit.shots[i].y / T, 0.75);
    for (i = 0; i < shots.length; i++) if (shots[i].k !== 'beam') list.push(shots[i].x / T, shots[i].y / T, shots[i].k === 'fire' || shots[i].k === 'boom' ? 1 : 0.5);
    if (NEU.dgnPolt && NEU.dgnPolt.lights) NEU.dgnPolt.lights(list);
    if (NEU.dgnHalls) NEU.dgnHalls.lights(list);
  }
  function chain(name, fn) { var prev = def[name]; def[name] = prev ? function (a, b, c2, d) { prev(a, b, c2, d); return fn(a, b, c2, d); } : fn; }
  chain('onOpen', open); chain('tick', tick);
  def.draw = function (c, cx, cy) { draw(c, cx, cy); if (NEU.dgnHalls) NEU.dgnHalls.draw(c, cx, cy); }; def.hud = hud; def.key = key; def.lights = lights;
  def.swing = function (h, down, charged) { return enc() ? NEU.dgnPolt.axe(h, down, charged) : axe(h, down, charged) + (NEU.dgnHalls ? NEU.dgnHalls.swing(h, down) : 0); };
  def.assist = function (keys) { return enc() && NEU.dgnPolt.assist ? NEU.dgnPolt.assist(keys) : null; };   /* the Bot tier dodges for the hero in the chamber fight */
  def.slow = function () { return kit ? kit.slow : 1; };
  def.tp = function () { return kit ? kit.tp : 0; };
  def.onClose = function () {
    if (NEU.dgnHalls) NEU.dgnHalls.close();
    if (NEU.dgnPolt && NEU.dgnPolt.abort) NEU.dgnPolt.abort();   /* an engaged fight lets go of its holds, shots, music and timers with the level */
    foes.length = 0; shots.length = 0; pops.length = 0; fxs.length = 0; dying.length = 0; kit = null;
  };
  NEU.dgnFoes = { F: F, kinds: KIND, foes: foes, shots: shots, pops: pops, dying: dying, frameOf: frameOf, spawn: spawn, hit: hitFoe, axe: axe, kit: function () { return kit; },
    gun: GUN, spell: SPELL, moods: MOODS, beamPath: beamPath, spot: spot, telegraph: TELEGRAPH, caret: caret };
})();
