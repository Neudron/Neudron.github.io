/* dgn-foes.ts — the church's foes and the hero's soul kit (lane A3, SPEC-FOES).
   Roster: 5 living/shadow foes + 1 trap:
     u  Skull   drifts, stops, opens jaw, bites through; down-swing gives dash back.
     a  Bones   walks/runs dragging its axe, hops 1 tile, lifts it overhead, strikes in front.
     G  Cantor  stands, sings 3 slow souls (95 px/s); swing returns a soul at 2x (2 dmg, dash refill); hit stops his song.
     N  Necro   one beam with 1 bounce, dotted first; blinks after 3 casts to a glowing spot (24 f).
     s  Shade   19x44; stops/leans/circles at candle light; dies in light; never shares a tile.
     O  Censer  pendulum trap on a chain, 7 tiles, period 168 f.
   Sexton (E) lives in js/dungeon/sexton.ts (lane A4).
   State fields exposed on every live foe (for skins/debug):
     st (0 idle/drift, 1 warn, 2 strike, 3 rest, 4 blink-out), t (s left in state), face (-1|1),
     atEdge (boolean, shade stopped at candle light), flash (s remaining), aim ({x,y}|null), path (number[]|null), tp ({x,y,t}|null).
   Single table FOE holds every number and registers on NEU.tune('dungeon.foes').
   Sprites: img/act4/church, painted by scripts/dungeon/build-foes.mjs; paint() lays one frame: body in the room's light, the nearest lamp's rim, what glows. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var P = NEU.plat, def = P && P.levels && P.levels.dgn;
  if (!def) return;
  var T = 16, GRAV = 1080, MAXF = 600, FPS = 60;

  /* ── single source of truth ────────────────────────────────────────── */
  var FOE: any = {
    rules: {
      hurtInv: 60,       /* f safety after a hit (was 40) */
      minWarn: 18,       /* higher tiers never cut a warning under 18 f */
      maxAwake: 3,       /* at most 3 non-trap foes awake at once */
      dashCancel: 9,     /* f after which dash cancels stagger */
      hitFreeze: 3,      /* f */
      hitShake: 0.38,    /* ~2 px (MAXX=14 * trauma^2) */
      killFreeze: 5,     /* f */
      killShake: 0.46,   /* ~3 px */
      returnFreeze: 4,   /* f */
      returnShake: 0.38, /* ~2 px */
      hurtFreeze: 6,     /* f */
      hurtShake: 0.60,   /* ~5 px */
      wine: 8,           /* f wine frame edge on hurt */
      flash: 2,          /* f bone hit flash on foe */
      wakePad: 112       /* px outside view considered active */
    },
    u: {
      name: 'skull', s: 'chSkull', ai: 'skull', hp: 2, v: 60, lungeV: 150,
      warn: 24, hit: 18, rest: 24, cd: 90, range: 180
    },
    a: {
      name: 'bones', s: 'chBones', ai: 'fighter', hp: 3, v: 60, runV: 90, hop: -210,
      warn: 22, hit: 6, rest: 26, reach: 28, runRange: 96
    },
    G: {
      name: 'cantor', s: 'chCantor', ai: 'cantor', hp: 3, v: 0,
      soulV: 95, soulCount: 3, soulSpread: 0.24, returnMult: 2, returnDmg: 2,
      warn: 32, hit: 6, rest: 40, range: 320
    },
    N: {
      name: 'necro', s: 'chNecro', ai: 'necro', hp: 3, v: 0,
      bounces: 1, beamLen: 640, casts: 3, tpGlow: 24,
      warn: 36, hit: 12, rest: 46, range: 360
    },
    s: {
      name: 'shade', s: 'chShade', ai: 'shade', hp: 1, v: 70, lungeV: 135,
      w: 19, h: 44, warn: 28, hit: 20, rest: 32, sepDist: 16, range: 260
    },
    O: {
      name: 'censer', s: 'chCenser', ai: 'censer', hp: 0, v: 0,
      len: 7, period: 168, maxAngle: 0.62
    },
    /* High-tier extra spawns (vhard=4, ultrakill=5, finalbreath=6); every spot >= 5.8 tiles from any room entrance */
    extra: [
      { k: 'u', x: 51, y: 33, z: 1, tier: 4 },   /* d1 belfry */
      { k: 'a', x: 49, y: 43, z: 1, tier: 6 },   /* d1 belfry */
      { k: 'u', x: 100, y: 33, z: 2, tier: 5 },  /* d2 organ loft */
      { k: 'u', x: 106, y: 54, z: 3, tier: 4 },  /* d3 nave */
      { k: 'u', x: 28, y: 53, z: 4, tier: 4 },   /* d4 scriptorium */
      { k: 'u', x: 17, y: 57, z: 4, tier: 6 },   /* d4 scriptorium */
      { k: 'u', x: 98, y: 76, z: 6, tier: 4 },   /* d6 cistern */
      { k: 'u', x: 68, y: 77, z: 6, tier: 6 },   /* d6 cistern */
      { k: 's', x: 96, y: 104, z: 7, tier: 5 },  /* d7 ossuary */
      { k: 's', x: 99, y: 103, z: 7, tier: 6 },  /* d7 ossuary */
      { k: 'a', x: 18, y: 116, z: 8, tier: 4 },  /* d8 oubliette */
      { k: 'u', x: 44, y: 102, z: 8, tier: 5 },  /* d8 oubliette */
      { k: 'a', x: 46, y: 116, z: 8, tier: 6 }   /* d8 oubliette */
    ]
  };
  if (NEU.tune && NEU.tune.table) NEU.tune.table('dungeon.foes', FOE);

  /* Compatibility views derived from FOE (one source of truth for studio, dungeon.ts, tests) */
  var KIND: any = { u: FOE.u, a: FOE.a, G: FOE.G, N: FOE.N, s: FOE.s, O: FOE.O };
  var SPELL: any = {
    souls: { get first() { return FOE.G.warn / FPS; }, get next() { return FOE.G.rest / FPS; }, per: FOE.G.soulCount, get cycle() { return (FOE.G.warn + FOE.G.hit + FOE.G.rest) / FPS; }, hitTp: 0 },
    beam: { get first() { return FOE.N.warn / FPS; }, get next() { return FOE.N.rest / FPS; }, per: FOE.N.casts, get cycle() { return (FOE.N.warn + FOE.N.hit + FOE.N.rest) * FOE.N.casts / FPS; }, hitTp: 0 }
  };
  var TELEGRAPH: any = {
    get skull() { return FOE.u.warn / FPS; },
    get bones() { return FOE.a.warn / FPS; },
    get cantor() { return FOE.G.warn / FPS; },
    get necro() { return FOE.N.warn / FPS; },
    get shade() { return FOE.s.warn / FPS; },
    get souls() { return FOE.G.warn / FPS; },
    get beam() { return FOE.N.warn / FPS; }
  };

  var foes: any[] = [], shots: any[] = [], pops: any[] = [], fxs: any[] = [], dying: any[] = [], heaps: any[] = [];
  var kit: any = null, F = { x: 0, y: 0, fx: 1, fy: 0 }, box = { AX: 0, AY: 0, AW: 640, AH: 360 };
  var lastDir = 0, wineT = 0, hurtStagger = 0, foeFreeze = 0;

  /* ── helpers ───────────────────────────────────────────────────────── */
  function sheet(k) { return k && NEU.dgSheets && NEU.dgSheets[k]; }
  function enc() { return !!(NEU.dgnPolt && NEU.dgnPolt.on && NEU.dgnPolt.on()); }
  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function rnd() { return Math.random(); }
  function hero() { return P.hero(); }
  function hx() { return hero().x; }
  function hy() { return hero().y - P.hh / 2; }
  function solidAt(px, py) { return P.solid(Math.floor(px / T), Math.floor(py / T)); }
  function hasFloor(px, py) { var tx = Math.floor(px / T), ty = Math.floor(py / T); return P.solid(tx, ty) || P.cell(tx, ty) === '='; }
  function nearEdge(x, y, dir) {
    if (!dir) return false;
    var standing = hasFloor(x, y + 4) || hasFloor(x - P.hw, y + 4) || hasFloor(x + P.hw, y + 4);
    if (!standing) return false;
    return !hasFloor(x + dir * T, y + 4);
  }
  function litAt(x, y) { return !!(NEU.dungeon && NEU.dungeon.lit && NEU.dungeon.lit(x, y)); }
  function warnSec(frames) { return Math.max(FOE.rules.minWarn, frames) / FPS; }
  function sound(name, e) {
    if (P.replaying()) return;
    if (NEU.dungeon && NEU.dungeon.sound) NEU.dungeon.sound(name, e ? { x: e.x / T } : undefined);
  }
  function freeze(frames) {
    if (P.reduced() || P.replaying() || (NEU.settings && NEU.settings.hitstop)) return;
    foeFreeze = Math.max(foeFreeze, frames / FPS);
  }
  function seeLine(x0, y0, x1, y1) {
    var d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 8), i;
    for (i = 1; i < n; i++) if (solidAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  function floorBelow(x, y) {
    var fy = y + 1;
    while (fy < y + 200 && !P.solid(x, fy) && P.cell(x, fy) !== '=') fy++;
    return fy;
  }
  function onScreen(x, y, m) {
    var v = P.view(), c = P.cam();
    return x > c.x - m && x < c.x + v.w + m && y > c.y - m && y < c.y + v.h + m;
  }
  function active(f) {
    var v = P.view(), pad = FOE.rules.wakePad;
    return onScreen(f.x, f.y, pad) || (Math.abs(f.x - hx()) < v.w * 0.8 && Math.abs(f.y - hy()) < v.h * 0.8);
  }

  /* ── spawning ──────────────────────────────────────────────────────── */
  function shadeOnTile(tx, ty) {
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (!f.dead && f.k === 's' && Math.floor(f.x / T) === tx && Math.floor(f.y / T) === ty) return true;
    }
    return false;
  }
  function spawn(k, x, y, sp?) {
    var d = KIND[k], sh, f, fx = (x + 0.5) * T, fy;
    if (!d) return null;
    if ((k === 's' || k === 'u') && NEU.save && NEU.save.flagged && NEU.save.flagged('polt_dead')) return null;
    if (k === 's') {
      fy = (y + 0.5) * T;
      /* Shades never spawn in light and never share a tile */
      if (litAt(fx, fy) || shadeOnTile(Math.floor(fx / T), Math.floor(fy / T))) return null;
    }
    sh = sheet(d.s);
    var w = d.w || (sh && sh.hit ? sh.hit.w : 16);
    var h = d.h || (sh && sh.hit ? sh.hit.h : 16);
    f = {
      k: k, d: d, s: d.s, v: d.v, x: fx, y: 0, vx: 0, vy: 0, hp: d.hp,
      face: -1, t: 0, st: 0, n: 0, sp: sp || null, walked: 0, flash: 0, cd: 0,
      x0: fx / T, born: 0, awake: false, atEdge: false, aim: null, path: null, tp: null,
      w: w, h: h, r: Math.min(w, h) / 2
    };
    if (!sp && def.zoneAt) { var oz = def.zoneAt(f.x, (y + 0.5) * T); if (oz) f.zoneId = oz.id; }
    var grounded = d.ai === 'fighter' || d.ai === 'cantor' || d.ai === 'necro';
    f.y = grounded ? floorBelow(x, y) * T - f.h / 2 : (y + 0.5) * T;
    if (d.ai === 'censer') { f.px = f.x; f.py = (y + 0.5) * T; f.len = ((sp && sp.len) || d.len || 7) * T; f.period = d.period; }
    if (d.ai === 'skull') f.cd = 0.6;
    if (d.ai === 'cantor') { f.st = 3; f.t = d.rest / FPS * 0.5; }
    if (d.ai === 'necro') { f.st = 3; f.t = d.rest / FPS * 0.5; }
    if (d.ai === 'shade') { f.cd = 0.3; }
    foes.push(f);
    return f;
  }

  /* ── bodies & collisions ───────────────────────────────────────────── */
  function boxHits(f, x, y, dy, oldB) {
    var x0 = Math.floor((x - f.w / 2) / T), x1 = Math.floor((x + f.w / 2 - 0.01) / T);
    var y0 = Math.floor((y - f.h / 2) / T), y1 = Math.floor((y + f.h / 2 - 0.01) / T), tx, ty;
    for (ty = y0; ty <= y1; ty++) for (tx = x0; tx <= x1; tx++)
      if (P.solid(tx, ty) || (dy > 0 && P.cell(tx, ty) === '=' && oldB <= ty * T + 0.01)) return true;
    return false;
  }
  function body(f, dt) {
    var n, i, sx, sy, ob, hitX = false;
    f.vy = Math.min(MAXF, f.vy + GRAV * dt); f.ground = false;
    n = Math.max(1, Math.ceil(Math.max(Math.abs(f.vx), Math.abs(f.vy)) * dt / 4));
    sx = f.vx * dt / n; sy = f.vy * dt / n;
    for (i = 0; i < n; i++) {
      if (!boxHits(f, f.x + sx, f.y, 0, 0)) f.x += sx; else hitX = true;
      ob = f.y + f.h / 2;
      if (!boxHits(f, f.x, f.y + sy, sy, ob)) f.y += sy;
      else { if (sy > 0) f.ground = true; f.vy = 0; sy = 0; }
    }
    if (f.ground) f.walked += Math.abs(f.vx) * dt;
    return hitX;
  }
  function touchHero(f) {
    var h = hero();
    return h.x + P.hw > f.x - f.w / 2 && h.x - P.hw < f.x + f.w / 2 && h.y > f.y - f.h / 2 && h.y - P.hh < f.y + f.h / 2;
  }
  function hurtHero(n, dir) {
    var h = hero(), before = h.hp, shielded;
    if (h.dead > 0 || h.inv > 0 || P.replaying()) return;
    lastDir = dir || sgn(h.x - F.x) || 1;
    /* kit.hit(n) returns true when the shield absorbed it, false after calling hurtPlayer -> P.hurt() */
    shielded = kit ? kit.hit(n) : (P.hurt(n, lastDir), false);
    var baseInv = P.C.hurtInv !== 0.67 ? P.C.hurtInv : FOE.rules.hurtInv / FPS;
    if (shielded) {
      var mul = NEU.boss && NEU.boss.iframes ? NEU.boss.iframes(1) : 1;
      h.inv = Math.max(h.inv, baseInv * mul);
      pushSpark(h.x, h.y - 6, 'hurt');
      return;
    }
    if (h.hp < before) {
      if (P.C.hurtInv > 0 && baseInv > P.C.hurtInv) h.inv *= baseInv / P.C.hurtInv;
      if (nearEdge(h.x, h.y, lastDir)) h.vx = 0;
      pushSpark(h.x, h.y - 6, 'hurt');
      hurtStagger = FOE.rules.dashCancel / FPS;
      if (!P.reduced()) {
        wineT = FOE.rules.wine / FPS;
        freeze(FOE.rules.hurtFreeze);
        if (NEU.juice && NEU.juice.hit) NEU.juice.hit('medium', { zone: 'dungeon', shake: FOE.rules.hurtShake, colour: '#8C2F4A' });
      }
    }
  }
  function shoot(o) { o.age = 0; o.r = o.r || 6; shots.push(o); return o; }

  /* ── room leash ────────────────────────────────────────────────────── */
  function zoneOf(f) {
    var zs = def.zones, i, id = f.sp ? f.sp.zone : f.zoneId;
    if (f.sp && f.sp.box) return f.sp.box;
    if (!id || !zs) return null;
    for (i = 0; i < zs.length; i++) if (zs[i].id === id) return zs[i];
    return null;
  }
  function zoneClamp(f, p) {
    var z = zoneOf(f);
    if (!z || !p) return p;
    p.x = Math.max((z.x + 0.5) * T, Math.min((z.x + z.w - 0.5) * T, p.x));
    p.y = Math.max((z.y + 0.5) * T, Math.min((z.y + z.h - 0.5) * T, p.y));
    return p;
  }
  function leash(f) { zoneClamp(f, f); }
  function inRoom(f) {
    var z = zoneOf(f), h = hero();
    return !z || (h.x >= z.x * T && h.x < (z.x + z.w) * T && h.y > z.y * T && h.y <= (z.y + z.h) * T);
  }

  /* ── ray for Necro beam (1 bounce max) ─────────────────────────────── */
  function beamPath(x, y, a, maxB?) {
    var lim = maxB !== undefined ? maxB : FOE.N.bounces;
    var pts = [x, y], vx = Math.cos(a) * 4, vy = Math.sin(a) * 4, n, len = FOE.N.beamLen, b = 0;
    for (n = 0; n < len / 4; n++) {
      var hxWall = solidAt(x + vx, y), hyWall = solidAt(x, y + vy);
      if (hxWall || hyWall) {
        if (b >= lim) break;
        if (hxWall) vx = -vx;
        if (hyWall) vy = -vy;
        pts.push(x, y); b++;
      }
      x += vx; y += vy;
    }
    pts.push(x, y);
    return pts;
  }
  function onBeam(p) {
    if (!p) return false;
    var i, ax, ay, bx, by, t, qx, qy, L;
    for (i = 0; i + 3 < p.length; i += 2) {
      ax = p[i]; ay = p[i + 1]; bx = p[i + 2]; by = p[i + 3];
      L = (bx - ax) * (bx - ax) + (by - ay) * (by - ay) || 1;
      t = Math.max(0, Math.min(1, ((hx() - ax) * (bx - ax) + (hy() - ay) * (by - ay)) / L));
      qx = ax + (bx - ax) * t; qy = ay + (by - ay) * t;
      if (Math.abs(hx() - qx) < P.hw + 2 && Math.abs(hy() - qy) < P.hh / 2 + 2) return true;
    }
    return false;
  }

  /* ── teleport spot for Necro ───────────────────────────────────────── */
  function spot(f) {
    var h = hero(), cx = Math.floor(h.x / T), cy = Math.floor(h.y / T), i, x, y, a, b, ok, v = P.view(), c = P.cam();
    for (i = 0; i < 80; i++) {
      x = cx - 16 + ((rnd() * 33) | 0); y = cy - 12 + ((rnd() * 25) | 0);
      if (Math.abs(x - cx) <= 5 && Math.abs(y - cy) <= 5) continue;
      if (!P.solid(x, y) || P.solid(x, y - 1)) continue;
      ok = P.cell(x, y - 1) !== ' ';
      for (a = -1; a <= 1 && ok; a++) for (b = 1; b <= 4 && ok; b++) if (P.solid(x + a, y - b)) ok = false;
      if (ok && i < 60 && (x * T < c.x || x * T > c.x + v.w || y * T < c.y || y * T > c.y + v.h)) continue;
      if (ok) return zoneClamp(f, { x: (x + 0.5) * T, y: y * T - f.h / 2, t: FOE.N.tpGlow / FPS });
    }
    return null;
  }

  /* ── AI families (every warning >= 18 f, drawn where it will hurt) ── */
  function skull(f, dt) {
    var d = f.d, dx = hx() - f.x, dy = hy() - f.y, dist = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx);
    f.bornWob = (f.bornWob || 0) + dt;
    if (f.st === 0) {
      f.face = sgn(dx) || f.face;
      var w = Math.sin(f.bornWob * 4) * 24;
      f.vx = Math.cos(a) * f.v - Math.sin(a) * w;
      f.vy = Math.sin(a) * f.v + Math.cos(a) * w;
      f.cd = Math.max(0, f.cd - dt);
      if (f.cd <= 0 && dist < d.range && onScreen(f.x, f.y, 16)) {
        f.st = 1; f.t = warnSec(d.warn); f.lx = Math.cos(a); f.ly = Math.sin(a);
        f.aim = { x: f.x + f.lx * d.lungeV * (d.hit / FPS), y: f.y + f.ly * d.lungeV * (d.hit / FPS) };
        f.vx *= 0.25; f.vy *= 0.25;
        sound('warn/skull', f);
      }
    } else if (f.st === 1) {
      f.vx *= 0.82; f.vy *= 0.82;
      f.t -= dt;
      if (f.t <= 0) { f.st = 2; f.t = d.hit / FPS; f.vx = f.lx * d.lungeV; f.vy = f.ly * d.lungeV; }
    } else if (f.st === 2) {
      f.t -= dt;
      if (f.t <= 0) { f.st = 3; f.t = d.rest / FPS; f.aim = null; }
    } else {
      f.vx *= 0.82; f.vy *= 0.82;
      f.t -= dt;
      if (f.t <= 0) { f.st = 0; f.cd = d.cd / FPS; }
    }
    f.x += f.vx * dt; f.y += f.vy * dt;
  }

  function bonesBox(f) {
    var reach = f.d.reach || 28;
    return [f.face > 0 ? f.x + 2 : f.x - reach, f.y - 16, f.face > 0 ? f.x + reach : f.x - 2, f.y + 18];
  }
  function fighter(f, dt) {
    var d = f.d, dx = hx() - f.x, dy = hy() - f.y;
    if (f.st === 1) {
      f.vx *= 0.76; f.t -= dt; body(f, dt);
      if (f.t <= 0) { f.st = 2; f.t = d.hit / FPS; f.vx = f.face * 50; }
      return;
    }
    if (f.st === 2) {
      var b = bonesBox(f), h = hero();
      if (h.x + P.hw > b[0] && h.x - P.hw < b[2] && h.y > b[1] && h.y - P.hh < b[3]) hurtHero(1, f.face);
      f.vx *= 0.82; f.t -= dt; body(f, dt);
      if (f.t <= 0) { f.st = 3; f.t = d.rest / FPS; }
      return;
    }
    if (f.st === 3) {
      f.vx *= 0.8; f.t -= dt; body(f, dt);
      if (f.t <= 0) f.st = 0;
      return;
    }
    f.face = sgn(dx) || f.face;
    if (Math.abs(dx) < (d.reach + 6) && Math.abs(dy) < 32 && f.ground) {
      f.st = 1; f.t = warnSec(d.warn); f.vx *= 0.4;
      sound('warn/bones', f);
      body(f, dt); return;
    }
    var spd = Math.abs(dx) < d.runRange && Math.abs(dy) < 64 ? d.runV : f.v;
    var target = f.face * spd;
    f.vx += Math.max(-spd * 5 * dt, Math.min(spd * 5 * dt, target - f.vx));
    var stuck = body(f, dt);
    if (stuck && f.ground) f.vy = d.hop;
  }

  function cantor(f, dt) {
    var d = f.d, dx = hx() - f.x, dy = hy() - f.y, dist = Math.hypot(dx, dy);
    body(f, dt); f.vx *= 0.8; f.face = sgn(dx) || f.face;
    if (f.st === 1) {
      f.t -= dt;
      if (f.t <= 0) {
        f.st = 2; f.t = d.hit / FPS;
        var base = Math.atan2(hy() - (f.y - 10), hx() - f.x);
        var half = Math.floor(d.soulCount / 2);
        for (var i = -half; i <= half; i++) {
          var a = base + i * d.soulSpread;
          shoot({ k: 'soul', x: f.x + f.face * 6, y: f.y - 10, vx: Math.cos(a) * d.soulV, vy: Math.sin(a) * d.soulV, life: 5, r: 7, ghost: 1, returned: false, owner: f, spd: d.soulV });
        }
      }
    } else if (f.st === 2) {
      f.t -= dt;
      if (f.t <= 0) { f.st = 3; f.t = d.rest / FPS; }
    } else {
      f.t -= dt;
      if (f.t <= 0 && dist < d.range && onScreen(f.x, f.y, 24) && seeLine(f.x, f.y - 8, hx(), hy())) {
        f.st = 1; f.t = warnSec(d.warn);
        sound('warn/cantor', f);
      }
    }
  }

  function necro(f, dt) {
    var d = f.d, dx = hx() - f.x, dy = hy() - f.y, dist = Math.hypot(dx, dy);
    body(f, dt); f.vx *= 0.8; f.face = sgn(dx) || f.face;
    if (f.st === 4 && f.tp) {
      f.tp.t -= dt;
      if (f.tp.t <= 0) { f.x = f.tp.x; f.y = f.tp.y; f.tp = null; f.n = 0; f.st = 3; f.t = d.rest / FPS * 0.7; f.back = REFORM; }
      return;
    }
    if (f.st === 1) {
      f.t -= dt;
      if (f.t <= 0) { f.st = 2; f.t = d.hit / FPS; }
    } else if (f.st === 2) {
      if (onBeam(f.path)) hurtHero(1, 0);
      f.t -= dt;
      if (f.t <= 0) {
        f.path = null; f.n++;
        if (f.n >= d.casts) {
          var p = spot(f);
          if (p) { f.tp = p; f.st = 4; return; }
          f.n = 0;
        }
        f.st = 3; f.t = d.rest / FPS;
      }
    } else {
      f.t -= dt;
      if (f.t <= 0 && dist < d.range && onScreen(f.x, f.y, 24) && seeLine(f.x, f.y - 8, hx(), hy())) {
        f.st = 1; f.t = warnSec(d.warn);
        f.path = beamPath(f.x, f.y - 8, Math.atan2(hy() - (f.y - 8), hx() - f.x), d.bounces);
        sound('warn/necro', f);
      }
    }
  }

  function shadeMove(f, dx, dy, spd, dt) {
    var d = Math.hypot(dx, dy) || 1, mx = dx / d * spd, my = dy / d * spd;
    /* Keep shades separated: two may not share a tile */
    var sx = 0, sy = 0;
    for (var i = 0; i < foes.length; i++) {
      var o = foes[i];
      if (o === f || o.dead || o.k !== 's') continue;
      var ox = f.x - o.x, oy = f.y - o.y, od = Math.hypot(ox, oy);
      if (od > 0 && od < f.d.sepDist) { var push = (f.d.sepDist - od) * 6; sx += ox / od * push; sy += oy / od * push; }
      else if (od === 0) { sx += 24; }
    }
    var nx = f.x + (mx + sx) * dt, ny = f.y + (my + sy) * dt;
    var probeX = f.x + (mx + sx) * dt * 4, probeY = f.y + (my + sy) * dt * 4;
    /* At the edge of candle light: stop, lean, circle tangentially */
    if (litAt(nx, ny) || litAt(probeX, probeY)) {
      f.atEdge = true;
      var tx = -my * 0.55, ty = mx * 0.55;
      if (!litAt(f.x + tx * dt * 4, f.y + ty * dt * 4) && !litAt(f.x + tx * dt, f.y + ty * dt)) {
        f.x += tx * dt; f.y += ty * dt;
      } else if (!litAt(f.x - tx * dt * 4, f.y - ty * dt * 4) && !litAt(f.x - tx * dt, f.y - ty * dt)) {
        f.x -= tx * dt; f.y -= ty * dt;
      }
      f.vx = 0; f.vy = 0;
      return false;
    }
    f.atEdge = false;
    f.x = nx; f.y = ny; f.vx = mx; f.vy = my;
    return true;
  }
  function shade(f, dt) {
    var d = f.d, dx = hx() - f.x, dy = hy() - f.y, dist = Math.hypot(dx, dy) || 1;
    f.face = sgn(dx) || f.face;
    /* A stand lit within 5 tiles of it ends it */
    if (litAt(f.x, f.y)) { die(f); return; }
    if (f.st === 1) {
      f.t -= dt;
      /* Check if hero stepped into light; shade holds at the edge */
      f.atEdge = litAt(f.x + f.lx * 14, f.y + f.ly * 14);
      if (f.t <= 0) { f.st = 2; f.t = d.hit / FPS; }
    } else if (f.st === 2) {
      var moved = shadeMove(f, f.lx, f.ly, d.lungeV, dt);
      f.t -= dt;
      if (f.t <= 0 || !moved) { f.st = 3; f.t = d.rest / FPS; f.aim = null; }
    } else if (f.st === 3) {
      f.vx *= 0.8; f.vy *= 0.8;
      f.t -= dt;
      if (f.t <= 0) f.st = 0;
    } else {
      shadeMove(f, dx, dy, f.v, dt);
      if (!f.atEdge && dist < 80 && onScreen(f.x, f.y, 16)) {
        f.st = 1; f.t = warnSec(d.warn); f.lx = dx / dist; f.ly = dy / dist;
        f.aim = { x: f.x + f.lx * d.lungeV * (d.hit / FPS), y: f.y + f.ly * d.lungeV * (d.hit / FPS) };
        sound('warn/shade', f);
      }
    }
  }

  /* Censer trap: swings 7 tiles, period 168 f */
  function censer(f, dt) {
    f.t += dt;
    var period = (f.d.period || 168) / FPS;
    var a = Math.sin(f.t * Math.PI * 2 / period) * (f.d.maxAngle || 0.62);
    f.x = f.px + Math.sin(a) * f.len;
    f.y = f.py + Math.cos(a) * f.len;
  }

  var AI: any = { skull: skull, fighter: fighter, cantor: cantor, necro: necro, shade: shade, censer: censer };

  /* ── hits & death ──────────────────────────────────────────────────── */
  var OUCH = 0.16, REFORM = 0.16, HEAP = 1.4;   /* s, only what is drawn: the struck pose, the necro putting himself together, bones left on the floor */
  function pop(x, y, text) { pops.push({ x: x, y: y, t: 0.8, s: text }); }
  function hitFoe(f, n, dir) {
    if (!f || f.dead) return;
    if (!f.d.hp) { if (!f.said || f.said < 0) pop(f.x, f.y - 20, 'INVULNERABLE'); f.said = 0.6; return; }
    f.hp -= n; f.flash = FOE.rules.flash / FPS; f.ouch = OUCH;
    /* Knockback on ground foes never pushes them over an edge */
    if (f.d.ai === 'fighter' || f.d.ai === 'cantor' || f.d.ai === 'necro') {
      if (!nearEdge(f.x, f.y + f.h / 2, dir)) { f.vx = dir * 160; f.vy = -100; }
      else f.vx = 0;
    }
    /* A hit stops the Cantor's song and cancels Necro's beam windup */
    if (f.k === 'G' && (f.st === 1 || f.st === 2)) { f.st = 3; f.t = f.d.rest / FPS; }
    if (f.k === 'N' && (f.st === 1 || f.st === 2)) { f.path = null; f.st = 3; f.t = f.d.rest / FPS; }
    if (f.hp <= 0) die(f);
    else if (!P.reduced()) {
      freeze(FOE.rules.hitFreeze);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small', { zone: 'dungeon', shake: FOE.rules.hitShake, colour: '#E8DCC8' });
    }
  }
  var sparkSeq = 1;
  function pushSpark(x, y, kind) {
    var dur = kind === 'kill' ? 0.32 : 0.24;
    fxs.push({ x: Math.round(x), y: Math.round(y), t: dur, d: dur, k: kind, seed: (sparkSeq++ * 2654435761) >>> 0 });
  }
  function die(f) {
    if (f.dead) return;
    var sh0 = sheet(f.s);
    f.dead = true;
    /* No mid-run respawn: dead foes stay gone until you leave through the surface */
    if (sh0 && !P.replaying()) dying.push({ s: f.s, k: f.k, d: f.d, x: f.x, y: f.y, face: f.face, h: f.h, t: 0.3, dur: 0.3, sh: sh0 });
    if (NEU.juice && NEU.juice.burst) NEU.juice.burst(f.x, f.y, f.k === 's' ? 12 : 10, f.k === 's' ? '#4A4268' : '#E8DCC8', 120);
    if (f.k !== 's') pushSpark(f.x, f.y, 'kill');
    if (NEU.save && NEU.save.addCoins && !P.replaying()) NEU.save.addCoins(1 + ((rnd() * 2) | 0));
    if (!P.reduced()) {
      freeze(FOE.rules.killFreeze);
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('medium', { zone: 'dungeon', shake: FOE.rules.killShake, colour: '#E8DCC8' });
    }
  }

  /* The axe: checks cantor souls (return at 2x, 2 dmg, dash refill), foes (down-swing skull = dash refill + pogo), pots. */
  function axe(h, down, charged) {
    var x0 = down ? h.x - (charged ? 26 : 14) : h.face > 0 ? h.x - (charged ? 2 : 0) : h.x - (charged ? 48 : 30);
    var x1 = down ? h.x + (charged ? 26 : 14) : h.face > 0 ? h.x + (charged ? 48 : 30) : h.x + (charged ? 2 : 0);
    var y0 = down ? h.y - (charged ? 8 : 4) : h.y - (charged ? 44 : 30), y1 = down ? h.y + (charged ? 26 : 18) : h.y + (charged ? 8 : 2);
    var i, f, s, e, hits = 0, L = P.level0(), dmg = charged ? 2 : 1;
    /* Return cantor souls inside the axe box */
    for (i = 0; i < shots.length; i++) {
      s = shots[i];
      if (s.k !== 'soul' || s.returned) continue;
      if (s.x + s.r > x0 && s.x - s.r < x1 && s.y + s.r > y0 && s.y - s.r < y1) {
        s.returned = true; s.age = 0; s.life = 4;
        var sp = (s.spd || FOE.G.soulV) * FOE.G.returnMult;
        if (s.owner && !s.owner.dead) {
          var rx = s.owner.x - s.x, ry = s.owner.y - s.y, rd = Math.hypot(rx, ry) || 1;
          s.vx = rx / rd * sp; s.vy = ry / rd * sp;
        } else {
          var ov = Math.hypot(s.vx, s.vy) || 1;
          s.vx = -s.vx / ov * sp; s.vy = -s.vy / ov * sp;
        }
        h.dashes = 1;
        hits++;
        if (NEU.juice && NEU.juice.burst) NEU.juice.burst(s.x, s.y, 8, '#F6E0B8', 110);
        pushSpark(s.x, s.y, 'return');
        if (!P.reduced()) {
          freeze(FOE.rules.returnFreeze);
          if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small', { zone: 'dungeon', shake: FOE.rules.returnShake, colour: '#F6E0B8' });
        }
      }
    }
    for (i = 0; i < foes.length; i++) {
      f = foes[i];
      if (!f.dead && f.x + f.w / 2 > x0 && f.x - f.w / 2 < x1 && f.y + f.h / 2 > y0 && f.y - f.h / 2 < y1) {
        hitFoe(f, dmg, h.face); hits++;
        /* Down-swing on a skull gives the dash back and bounces the hero like a stepping stone */
        if (down && f.k === 'u') { h.vy = P.C.pogo; h.varJump = 0; h.pogo = true; h.st = 0; h.dashes = 1; }
      }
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

  /* ── caret for off-screen room threats ─────────────────────────────── */
  function caret(x, y, cx, cy, w, h) {
    var m = 14;
    if (x >= cx && x <= cx + w && y >= cy && y <= cy + h) return null;
    var px = Math.max(cx + m, Math.min(cx + w - m, x)), py = Math.max(cy + m, Math.min(cy + h - m, y));
    var side = x < cx ? 'l' : x > cx + w ? 'r' : y < cy ? 't' : 'b';
    if ((side === 'l' || side === 'r') && (y < cy || y > cy + h)) side = Math.abs(x - px) >= Math.abs(y - py) ? side : (y < cy ? 't' : 'b');
    return { x: px, y: py, side: side };
  }

  function fade(dt) {
    var i;
    for (i = heaps.length - 1; i >= 0; i--) if ((heaps[i].t -= dt) <= 0) heaps.splice(i, 1);
    for (i = dying.length - 1; i >= 0; i--) if ((dying[i].t -= dt) <= 0) { if (grounded(dying[i])) { dying[i].t = HEAP; heaps.push(dying[i]); } dying.splice(i, 1); }
    for (i = pops.length - 1; i >= 0; i--) if ((pops[i].t -= dt) <= 0) pops.splice(i, 1);
    for (i = fxs.length - 1; i >= 0; i--) if ((fxs[i].t -= dt) <= 0) fxs.splice(i, 1);
  }

  /* ── tick ──────────────────────────────────────────────────────────── */
  function tick(dt) {
    var i, f, s, h = hero(), awakeCount = 0;
    F.x = h.x; F.y = h.y - P.hh / 2; F.fx = h.face; F.fy = 0;
    if (kit) { if (P.level0().hp) kit.maxHp = P.level0().hp; kit.hp = h.hp; kit.tick(dt); }
    if (P.replaying()) return;
    if (wineT > 0) wineT = Math.max(0, wineT - dt);
    if (hurtStagger > 0) { hurtStagger = Math.max(0, hurtStagger - dt); if (h.st === 2) hurtStagger = 0; }
    if (foeFreeze > 0) { foeFreeze = Math.max(0, foeFreeze - dt); fade(dt); return; }
    /* the chamber fight (js/polt/host.ts) owns the tick once it has engaged */
    if (NEU.dgnPolt && NEU.dgnPolt.step && NEU.dgnPolt.step(dt)) { shots.length = 0; fade(dt); return; }

    for (i = 0; i < foes.length; i++) { foes[i].ox = foes[i].x; foes[i].oy = foes[i].y; }
    for (i = 0; i < shots.length; i++) { shots[i].ox = shots[i].x; shots[i].oy = shots[i].y; }

    /* Cap awake non-trap foes at FOE.rules.maxAwake (3), picking the nearest to the hero */
    var nearList: any[] = [];
    for (i = 0; i < foes.length; i++) {
      f = foes[i]; f.awake = false;
      if (f.dead || f.d.ai === 'censer') continue;
      if (active(f)) nearList.push(f);
    }
    nearList.sort(function (a, b) {
      return Math.hypot(a.x - hx(), a.y - hy()) - Math.hypot(b.x - hx(), b.y - hy());
    });
    for (i = 0; i < nearList.length && awakeCount < FOE.rules.maxAwake; i++) { nearList[i].awake = true; awakeCount++; }

    for (i = 0; i < foes.length; i++) {
      f = foes[i]; if (f.dead) continue;
      if (f.flash > 0) f.flash -= dt;
      if (f.ouch > 0) f.ouch -= dt;
      if (f.back > 0) f.back -= dt;
      if (f.said > 0) f.said -= dt;
      f.born += dt;
      if (f.d.ai === 'censer') {
        if (active(f)) censer(f, dt);
      } else if (f.awake) {
        AI[f.d.ai](f, dt);
        leash(f);
      } else {
        /* Sleeping/capped foes settle under gravity so they never float */
        if (f.d.ai === 'fighter' || f.d.ai === 'cantor' || f.d.ai === 'necro') { f.vx = 0; body(f, dt); }
        leash(f);
      }
      if (!f.dead && (f.d.ai === 'censer' || (f.awake && f.st === 2 && (f.k === 'u' || f.k === 's'))) && touchHero(f)) hurtHero(1, sgn(h.x - f.x));
    }

    for (i = shots.length - 1; i >= 0; i--) {
      s = shots[i]; s.age += dt;
      if (s.k === 'soul' && s.returned && s.owner && !s.owner.dead) {
        /* Returned soul locks smoothly onto its Cantor at double speed */
        var rx = s.owner.x - s.x, ry = s.owner.y - s.y, rd = Math.hypot(rx, ry) || 1;
        var rsp = (s.spd || FOE.G.soulV) * FOE.G.returnMult;
        s.vx = rx / rd * rsp; s.vy = ry / rd * rsp;
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.age >= s.life) { shots.splice(i, 1); continue; }
      if (!s.ghost && solidAt(s.x, s.y)) { shots.splice(i, 1); continue; }
      if (s.returned) {
        var hit = false;
        for (var j = 0; j < foes.length; j++) {
          var tf = foes[j];
          if (tf.dead || !tf.d.hp) continue;
          if (Math.abs(tf.x - s.x) < tf.w / 2 + s.r && Math.abs(tf.y - s.y) < tf.h / 2 + s.r) {
            hitFoe(tf, FOE.G.returnDmg, sgn(s.vx));
            if (NEU.juice && NEU.juice.burst) NEU.juice.burst(s.x, s.y, 10, '#F6E0B8', 130);
            pushSpark(s.x, s.y, 'return');
            hit = true; break;
          }
        }
        if (hit) { shots.splice(i, 1); continue; }
        continue;
      }
      if (kit) kit.graze(s);
      if (Math.abs(hx() - s.x) < P.hw + s.r && Math.abs(hy() - s.y) < P.hh / 2 + s.r) {
        hurtHero(1, sgn(s.vx));
        shots.splice(i, 1);
      }
    }
    fade(dt);
    for (i = foes.length - 1; i >= 0; i--) if (foes[i].dead) foes.splice(i, 1);
  }

  /* Room entrances in tiles so high-tier extra spawns always stay >= 5.8 tiles clear */
  var ENTRANCES: Record<string, number[][]> = {
    d1: [[57, 43], [60, 27], [69, 27], [81, 40], [81, 43]],
    d2: [[87, 43], [86, 40], [117, 44], [120, 44]],
    d3: [[118, 53], [117, 50], [120, 50], [86, 65], [86, 68]],
    d4: [[57, 68], [59, 56], [59, 68], [8, 68], [11, 68]],
    d6: [[52, 80], [49, 76], [49, 90], [117, 82], [120, 82]],
    d7: [[119, 116], [117, 99], [120, 99], [86, 113], [86, 116]],
    d8: [[57, 116], [59, 104], [59, 116], [8, 116], [11, 116]]
  };
  function clearOfEntrance(zoneId, x, y) {
    var list = ENTRANCES[zoneId];
    if (!list) return true;
    for (var i = 0; i < list.length; i++) {
      if (Math.hypot(x - list[i][0], y - list[i][1]) < 5.8) return false;
    }
    return true;
  }
  function open() {
    var i, sps = def.spawners;
    foes.length = 0; shots.length = 0; pops.length = 0; fxs.length = 0; dying.length = 0; heaps.length = 0;
    wineT = 0; hurtStagger = 0; foeFreeze = 0;
    kit = NEU.kit ? NEU.kit.create({ F: F, box: box, noMelee: true, maxHp: P.level0().hp || 6, adapter: {
      targets: function () {
        var out: any[] = [], j;
        if (enc()) return NEU.dgnPolt.targets();
        for (j = 0; j < foes.length; j++) if (!foes[j].dead && foes[j].d.hp && onScreen(foes[j].x, foes[j].y, 0)) out.push(foes[j]);
        return NEU.dungeon.targets ? out.concat(NEU.dungeon.targets()) : out;
      },
      damage: function (t, n, kind) {
        if (enc()) NEU.dgnPolt.damage(t, n, kind);
        else if (t.thing) NEU.dungeon.struck(t);
        else if (kind !== 'melee') hitFoe(t, 1, sgn(t.x - F.x));
      },
      hurtPlayer: function (n) { P.hurt(n, enc() ? NEU.dgnPolt.lastDir() : lastDir); }
    } }) : null;
    if (P.replaying()) return;
    /* Respawn happens ONLY when entering the dungeon fresh (from surface / open) */
    for (i = 0; i < sps.length; i++) {
      sps[i].cd = 0;
      sps[i].foe = spawn(sps[i].k, sps[i].x, sps[i].y, sps[i]);
    }
    /* High-tier extra spawns per SPEC-FOES (vhard=4, ultrakill=5, finalbreath=6), never within 5.8 tiles of an entrance */
    var tierIdx = NEU.diff && NEU.diff.fi ? NEU.diff.fi() : (NEU.diff && NEU.diff.index ? NEU.diff.index() : 2);
    if (tierIdx >= 4 && def.zones) {
      for (i = 0; i < FOE.extra.length; i++) {
        var ex = FOE.extra[i];
        if (ex.tier > tierIdx) continue;
        var zObj = def.zones[Math.min(ex.z, def.zones.length - 1)];
        if (!zObj || !clearOfEntrance(zObj.id, ex.x, ex.y)) continue;
        spawn(ex.k, ex.x, ex.y, { k: ex.k, x: ex.x, y: ex.y, zone: zObj.id, box: zObj, extra: true });
      }
    }
  }

  /* ── drawing: bodies under light, warnings & shots above ───────────── */
  function ip(o, c, a) { return o == null || Math.abs(c - o) > 32 ? c : o + (c - o) * a; }
  function lerp() {
    var a = P.alpha ? P.alpha() : 1, i, f, s;
    for (i = 0; i < foes.length; i++) { f = foes[i]; f.dx = ip(f.ox, f.x, a); f.dy = ip(f.oy, f.y, a); }
    for (i = 0; i < shots.length; i++) { s = shots[i]; s.dx = ip(s.ox, s.x, a); s.dy = ip(s.oy, s.y, a); }
  }
  function grounded(f) { return f.d.ai === 'fighter' || f.d.ai === 'cantor' || f.d.ai === 'necro'; }
  /* the row of his sheet: the clip of his state, run once over that state's own time, or round and round */
  function frameOf(f, sh, now?) {
    var cl = sh.clips, d = f.d, t = now !== undefined ? now / 1000 : P.reduced() ? 0 : P.time();
    if (!cl) return Math.floor(t * 1000 / 160) % Math.max(1, sh.frames | 0);
    function over(name, k) { var q = cl[name]; return q[0] + Math.max(0, Math.min(q[1] - 1, Math.floor(k * q[1]))); }
    function round(name, fps) { var q = cl[name], n = q[1] === 3 ? 4 : q[1], i = Math.floor(t * fps + f.x0 % 7) % n; return q[0] + (i < q[1] ? i : 1); }   /* three frames go there and back */
    if (d.ai === 'censer') { var a = Math.atan2(f.x - f.px, f.y - f.py) / d.maxAngle; return cl.swing[0] + Math.max(0, Math.min(6, Math.round(a * 3) + 3)) * 3 + Math.floor(t * 8) % 3; }
    if (f.st === 4 && f.tp) return over('blink', 1 - f.tp.t / (d.tpGlow / FPS));
    if (f.back > 0) return over('blink', f.back / REFORM);
    if (cl.hurt && (f.flash > 0 || (f.ouch > 0 && f.st !== 1 && f.st !== 2))) return cl.hurt[0];   /* a blow never hides a warning */
    if (f.st === 1) return over('warn', 1 - f.t / warnSec(d.warn));
    if (f.st === 2) return over('hit', 1 - f.t / (d.hit / FPS));
    if (d.ai === 'fighter' && !f.ground) return cl.walk[0] + 1;
    if (d.ai === 'fighter' && f.st === 0 && Math.abs(f.vx) > 8) return cl.walk[0] + Math.floor(f.walked / 8) % cl.walk[1];
    if (d.ai === 'shade' && f.atEdge) return round('cower', 5);
    if (f.st === 3 && cl.rest && f.awake) return round('rest', 3);
    return round('idle', d.ai === 'fighter' ? 4 : 6);
  }
  /* ── lamp-tinted 1 px directional rim + grounded contact shadow ────── */
  var lampBuf: any[] = [];
  function lampColor(kind) {
    if (kind === 'moon') return 0x8EA4D8;
    if (kind === 'glass') return 0x7CB2C0;
    if (kind === 'wax' || kind === 'mage') return 0xF6D8A2;
    return 0xF0AE72;
  }
  function refreshLamps() {
    lampBuf.length = 0;
    if (NEU.dungeon && NEU.dungeon.lamps) {
      NEU.dungeon.lamps(lampBuf);
    } else if (NEU.dgnMap && NEU.dgnMap.lamps) {
      var ml = NEU.dgnMap.lamps;
      for (var i = 0; i < ml.length; i++) {
        var l = ml[i];
        if (l.kind !== 'stand' || l.lit) lampBuf.push(l);
      }
    }
  }
  /* who lights him, from which side (0: no side), how strongly */
  function nearestRim(px, py) {
    var bestD = 1e9, best: any = null;
    for (var i = 0; i < lampBuf.length; i++) {
      var l = lampBuf[i], lx = (l.x + 0.5) * T, ly = l.y * T + 2, r = (l.r || 8) * T;
      var d = Math.hypot(lx - px, ly - py);
      if (d < r * 1.35 && d < bestD) { bestD = d; best = { lx: lx, r: r, kind: l.kind, d: d }; }
    }
    if (best) return { side: sgn(best.lx - px), col: lampColor(best.kind), a: Math.max(0.4, Math.min(0.9, 1.1 * (1 - best.d / (best.r * 1.45)))) };
    var h = hero();
    if (Math.hypot(h.x - px, h.y - 24 - py) < 110) return { side: sgn(h.x - px), col: 0xA898DC, a: 0.6 };
    return { side: 0, col: 0x8070A8, a: 0.45 };
  }
  function drawShadow(c, x, footY, halfW) {
    var sx = Math.round(x), sy = Math.round(footY), hw = Math.max(5, Math.round(halfW));
    c.fillStyle = 'rgba(7,5,12,0.55)';
    c.fillRect(sx - hw, sy - 1, hw * 2, 1);
    c.fillStyle = 'rgba(7,5,12,0.35)';
    c.fillRect(sx - Math.max(3, hw - 2), sy, Math.max(6, (hw - 2) * 2), 1);
  }
  /* one frame of a church sheet. (x, y) its top left on the screen, (wx, wy) where he is in the world, for the light.
     o.flash 0..1; o.sink: px of him already under the floor */
  function paint(c, key, fr, x, y, flip, wx, wy, o?) {
    var sh = sheet(key), cutTo = NEU.dungeonLook.cut, a = c.globalAlpha, sink = (o && o.sink) || 0, flash = (o && o.flash) || 0, rim = nearestRim(wx, wy);
    if (!sh) return;
    var w = sh.fw, h = sh.fh - sink; x = Math.round(x); y = Math.round(y) + sink;
    function col(n, g, px, py) { cutTo(g, key, n * w, fr * sh.fh, w, h, px, py, flip); }
    P.litOn(c, wx, wy, 0.72); c.globalAlpha = a; col(0, c, x, y); c.restore();
    c.save(); if (c.__tint) c.__tint(rim.col);
    c.globalAlpha = a * rim.a * (rim.side ? 1 : 0.6);
    if (rim.side >= 0) col(flip ? 2 : 1, c, x, y);
    if (rim.side <= 0) col(flip ? 1 : 2, c, x, y);
    c.restore();
    c.globalAlpha = a; col(3, c, x, y);
    if (flash > 0) { P.tint(c, x, y, w, h, function (g) { col(0, g, 0, 0); }, '#E8DCC8', P.flashCol().a * Math.min(1, flash)); c.globalAlpha = a; }
  }
  /* Chunky pixel-snapped iron chain links anchored to a real ceiling ring */
  function drawChain(c, x0, y0, x1, y1, wx, wy) {
    var ax = Math.round(x0), ay = Math.round(y0);
    var bx = Math.round(x1), by = Math.round(y1);
    /* Scan upward from physics pivot (world px) to seat the ceiling plate flush onto stone */
    if (wx !== undefined && wy !== undefined) {
      for (var up = 0; up < 48; up++) {
        if (solidAt(wx, wy - up)) { ay = Math.round(y0 - up) + 1; break; }
      }
    }
    /* Ceiling mounting plate + iron ring */
    c.fillStyle = '#07050C'; c.fillRect(ax - 5, ay - 2, 10, 4);
    c.fillStyle = '#585474'; c.fillRect(ax - 4, ay - 1, 8, 2);
    c.fillStyle = '#706C8C'; c.fillRect(ax - 3, ay - 1, 6, 1);
    c.fillStyle = '#07050C'; c.fillRect(ax - 4, ay + 1, 8, 6);
    c.fillStyle = '#585474'; c.fillRect(ax - 3, ay + 2, 6, 4);
    c.fillStyle = '#8882A4'; c.fillRect(ax - 2, ay + 2, 4, 1);
    c.fillStyle = '#2E2A42'; c.fillRect(ax - 2, ay + 5, 4, 1);
    c.fillStyle = '#07050C'; c.fillRect(ax - 1, ay + 3, 2, 2);
    /* Alternating chunky oval/edge-on iron links snapped to whole pixels */
    var sy = ay + 5, dx = bx - ax, dy = by - sy;
    var dist = Math.hypot(dx, dy), step = 6;
    var links = Math.max(1, Math.floor(dist / step));
    for (var k = 0; k < links; k++) {
      var t = (k + 0.5) / links;
      var lx = Math.round(ax + dx * t), ly = Math.round(sy + dy * t);
      if ((k & 1) === 0) {
        /* Front-facing hollow iron link (6x6 outline, 4x4 body, 2x2 inner hole) */
        c.fillStyle = '#07050C'; c.fillRect(lx - 3, ly - 3, 6, 6);
        c.fillStyle = '#585474'; c.fillRect(lx - 2, ly - 2, 4, 4);
        c.fillStyle = '#8882A4'; c.fillRect(lx - 2, ly - 2, 3, 1);
        c.fillStyle = '#706C8C'; c.fillRect(lx - 2, ly - 1, 1, 2);
        c.fillStyle = '#2E2A42'; c.fillRect(lx + 1, ly - 1, 1, 3);
        c.fillStyle = '#2E2A42'; c.fillRect(lx - 1, ly + 1, 2, 1);
        c.fillStyle = '#07050C'; c.fillRect(lx - 1, ly - 1, 2, 2);
      } else {
        /* Edge-on connecting link (4x6 outline, 2x4 bar) */
        c.fillStyle = '#07050C'; c.fillRect(lx - 2, ly - 3, 4, 6);
        c.fillStyle = '#585474'; c.fillRect(lx - 1, ly - 2, 2, 4);
        c.fillStyle = '#8882A4'; c.fillRect(lx - 1, ly - 2, 1, 3);
        c.fillStyle = '#2E2A42'; c.fillRect(lx, ly - 1, 1, 3);
      }
    }
  }
  /* coals and smoke along the arc it has just swung through: older = higher, smaller, colder */
  function drawIncense(c, f, cx, cy) {
    for (var k = 1; k < 13; k++) {
      var a = Math.sin((f.t - k * 0.055) * Math.PI * 2 * FPS / f.period) * f.d.maxAngle, j = ((k * 7 + Math.floor(f.t * 12)) % 5) - 2;
      var x = Math.round(f.px + Math.sin(a) * f.len + j * (0.6 + k * 0.25) - cx), y = Math.round(f.py + Math.cos(a) * f.len - 6 - k * 1.6 - cy), z = k < 6 ? 2 : 1;
      c.fillStyle = k < 3 ? '#F8B660' : k < 5 ? '#DC7238' : k < 7 ? '#A03A28' : k < 10 ? '#6B586A' : '#493A4B';
      c.fillRect(x, y, z, z);
    }
  }
  function draw(c, cx, cy) {
    var i, f, sh, x, y, d, h, still = P.reduced();
    lerp();
    if (!NEU.gfx) return;
    refreshLamps();
    if (enc()) return;
    if (NEU.sexton && NEU.sexton.draw) NEU.sexton.draw(c, cx, cy);
    for (i = 0; i < heaps.length; i++) {
      h = heaps[i]; if (!onScreen(h.x, h.y, 64)) continue;
      paint(c, h.s, h.sh.clips.die[0] + h.sh.clips.die[1] - 1, h.x - h.sh.fw / 2 - cx, h.y + h.h / 2 - h.sh.fh + 2 - cy, h.face < 0, h.x, h.y, { sink: Math.round(Math.max(0, 1 - h.t / 0.5) * 18) });
    }
    for (i = 0; i < foes.length; i++) {
      f = foes[i]; sh = sheet(f.s); if (f.dead || !sh || !onScreen(f.dx, f.dy, 64)) continue;
      x = f.dx - sh.fw / 2 - cx;
      y = grounded(f) || f.k === 's' ? f.dy + f.h / 2 - sh.fh + 2 - cy : f.dy - sh.fh / 2 - cy;
      if ((grounded(f) || f.k === 's') && hasFloor(f.dx, f.dy + f.h / 2 + 4)) drawShadow(c, f.dx - cx, f.dy + f.h / 2 - cy, 10);
      if (f.k === 'O') {   /* the chain ends in the ring on the censer's crown, 21 px up its own axis */
        var up = Math.atan2(f.dx - f.px, f.dy - f.py);
        if (!still) drawIncense(c, f, cx, cy);
        drawChain(c, f.px - cx, f.py - cy, f.dx - Math.sin(up) * 22 - cx, f.dy - Math.cos(up) * 22 - cy, f.px, f.py);
      }
      if (!still && f.born < 0.3) c.globalAlpha = Math.ceil(f.born / 0.3 * 4) / 4 || 0.25;
      paint(c, f.s, frameOf(f, sh), x, y, f.k !== 'O' && f.face < 0, f.dx, f.dy, { flash: f.flash / 0.033 });
      c.globalAlpha = 1;
    }
    if (!still) for (i = 0; i < dying.length; i++) {
      d = dying[i]; sh = d.sh; if (!onScreen(d.x, d.y, 64)) continue;
      var k = 1 - d.t / d.dur, q = sh.clips.die;
      paint(c, d.s, q[0] + Math.min(q[1] - 1, Math.floor(k * q[1])), d.x - sh.fw / 2 - cx, (grounded(d) || d.k === 's' ? d.y + d.h / 2 - sh.fh + 2 : d.y - sh.fh / 2) - cy, d.face < 0, d.x, d.y, { flash: k < 0.15 ? 0.8 : 0 });
    }
  }

  /* ── crisp 1x-pixel stepped shapes (SPEC-LOOK: wine red + bone, no AA) ── */
  function bres(x0, y0, x1, y1, fn) {
    var ix = Math.round(x0), iy = Math.round(y0), ex = Math.round(x1), ey = Math.round(y1);
    var dx = Math.abs(ex - ix), dy = -Math.abs(ey - iy);
    var sx = ix < ex ? 1 : -1, sy = iy < ey ? 1 : -1;
    var err = dx + dy, step = 0;
    for (var guard = 0; guard < 1200; guard++) {
      fn(ix, iy, step++);
      if (ix === ex && iy === ey) break;
      var e2 = err * 2;
      if (e2 >= dy) { err += dy; ix += sx; }
      if (e2 <= dx) { err += dx; iy += sy; }
    }
  }
  function dotLine(c, x0, y0, x1, y1, col, step, shadow?) {
    var sp = Math.max(2, step || 5);
    bres(x0, y0, x1, y1, function (px, py, i) {
      if (i % sp !== 0) return;
      if (shadow) { c.fillStyle = '#07050C'; c.fillRect(px - 1, py - 1, 3, 3); }
      c.fillStyle = col; c.fillRect(px, py, 1, 1);
    });
  }
  function dotRing(c, x, y, r, col, n?) {
    var cnt = n || 12, ix = Math.round(x), iy = Math.round(y);
    c.fillStyle = col;
    for (var k = 0; k < cnt; k++) {
      var a = k * Math.PI * 2 / cnt;
      c.fillRect(Math.round(ix + Math.cos(a) * r), Math.round(iy + Math.sin(a) * r), 1, 1);
    }
  }
  /* Crisp 1x-pixel stepped energy beam (ink border + wine-red stroke + bone core) */
  function steppedBeam(c, x0, y0, x1, y1, tick) {
    var horiz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    /* Pass 1: hard dark ink edge */
    c.fillStyle = '#07050C';
    bres(x0, y0, x1, y1, function (px, py) {
      if (horiz) { c.fillRect(px, py - 2, 1, 5); }
      else { c.fillRect(px - 2, py, 5, 1); }
    });
    /* Pass 2: wine-red outer energy stroke */
    bres(x0, y0, x1, y1, function (px, py, i) {
      c.fillStyle = ((i + tick) & 3) === 0 ? '#B83E58' : '#8C2F4A';
      if (horiz) { c.fillRect(px, py - 1, 1, 3); }
      else { c.fillRect(px - 1, py, 3, 1); }
    });
    /* Pass 3: crisp 1 px bone core with subtle ritual pulse gaps */
    bres(x0, y0, x1, y1, function (px, py, i) {
      c.fillStyle = ((i + tick * 2) % 7 === 0) ? '#C86478' : '#E8DCC8';
      c.fillRect(px, py, 1, 1);
    });
  }
  function drawPixelSparks(c, fx) {
    var p = Math.max(0, Math.min(1, 1 - fx.t / fx.d));
    var seed = fx.seed || 1;
    var cnt = fx.k === 'kill' ? 12 : 8;
    var pal = fx.k === 'return' ? ['#F6E0B8', '#E8DCC8', '#C66842']
            : fx.k === 'kill'   ? ['#E8DCC8', '#B0A490', '#8C2F4A']
            :                     ['#C84C68', '#8C2F4A', '#E8DCC8'];
    for (var i = 0; i < cnt; i++) {
      var hs = ((seed + i * 19349663) >>> 0);
      var ang = (i / cnt) * Math.PI * 2 + ((hs & 7) - 3) * 0.08;
      var spd = 12 + (hs % 18);
      var dist = Math.round(spd * p + 2);
      var px = Math.round(fx.x + Math.cos(ang) * dist);
      var py = Math.round(fx.y + Math.sin(ang) * dist);
      var sz = p < 0.45 && (i & 1) === 0 ? 2 : 1;
      c.fillStyle = '#07050C';
      c.fillRect(px - 1, py - 1, sz + 2, sz + 2);
      c.fillStyle = pal[i % pal.length];
      c.fillRect(px, py, sz, sz);
    }
  }
  /* where a blade will pass, dotted */
  function dotArc(c, cx, cy, face, radius, col) {
    for (var k = -14; k <= 14; k += 2) {
      var a = (k / 14) * 1.18, px = Math.round(cx + face * Math.cos(a) * radius), py = Math.round(cy + Math.sin(a) * radius * 0.92);
      c.fillStyle = '#07050C'; c.fillRect(px - 1, py - 1, 3, 3);
      c.fillStyle = col; c.fillRect(px, py, 1, 1);
    }
  }

  function hud(c, cx, cy) {
    var i, f: any, s, v = P.view(), p, still = P.reduced();
    var pulse = still ? 0 : ((P.time() * 12) | 0);
    lerp();
    box.AX = cx; box.AY = cy; box.AW = v.w; box.AH = v.h;
    if (!NEU.gfx) return;
    c.save(); c.translate(-cx, -cy);

    for (i = 0; i < foes.length; i++) {
      f = foes[i]; if (f.dead || enc()) continue;
      if (f.d.ai === 'censer' && onScreen(f.px, f.py, f.len + 20)) {
        /* Subtle 1 px pendulum arc at bottom of swing so timing the dash reads cleanly */
        var ma = f.d.maxAngle || 0.62;
        for (var k = -5; k <= 5; k++) {
          var ang = ma * k / 5;
          c.fillStyle = 'rgba(176,164,144,0.28)';
          c.fillRect(Math.round(f.px + Math.sin(ang) * f.len), Math.round(f.py + Math.cos(ang) * f.len), 1, 1);
        }
      }
      if (f.k === 'u' && f.st === 1 && f.aim) {
        dotLine(c, f.dx, f.dy, f.aim.x, f.aim.y, '#C85A70', 5, true);
        dotRing(c, f.aim.x, f.aim.y, 6, '#E8DCC8', 8);
        dotRing(c, f.dx, f.dy, f.r + 3, '#C85A70', 10);
      }
      if (f.k === 'a' && f.st === 1) dotArc(c, f.dx + f.face * 2, f.dy + 1, f.face, 26, f.t < 0.10 ? '#E8DCC8' : '#C85A70');
      if (f.k === 'G' && f.st === 1) {
        var prog = Math.max(0, Math.min(1, 1 - f.t / (f.d.warn / FPS)));
        var cr = Math.max(5, 22 - 17 * prog);
        dotRing(c, f.dx + f.face * 6, f.dy - 10, cr, prog > 0.7 ? '#E8DCC8' : '#B84A68', 12);
        var base = Math.atan2(hy() - (f.dy - 10), hx() - f.dx);
        for (var r = -1; r <= 1; r++) {
          var ra = base + r * f.d.soulSpread;
          dotLine(c, f.dx + f.face * 6, f.dy - 10, f.dx + f.face * 6 + Math.cos(ra) * 32, f.dy - 10 + Math.sin(ra) * 32, '#E8DCC8', 5, true);
        }
      }
      if (f.k === 'N' && f.st === 1 && f.path) {
        var hot = f.t < 0.18;
        for (p = 0; p + 3 < f.path.length; p += 2)
          dotLine(c, f.path[p], f.path[p + 1], f.path[p + 2], f.path[p + 3], hot ? '#E8DCC8' : '#A83E5A', hot ? 3 : 5, true);
      }
      if (f.k === 'N' && f.st === 2 && f.path) {
        for (p = 0; p + 3 < f.path.length; p += 2) {
          steppedBeam(c, f.path[p], f.path[p + 1], f.path[p + 2], f.path[p + 3], pulse);
          /* Hard-edged 1x/2x pixel sparks at muzzle and bounce vertex */
          var vx = Math.round(f.path[p + 2]), vy = Math.round(f.path[p + 3]);
          P.fr(c, vx - 2, vy - 2, 4, 4, '#07050C');
          P.fr(c, vx - 1, vy - 1, 2, 2, '#E8DCC8');
          P.fr(c, vx - 3, vy, 1, 1, '#B83E58'); P.fr(c, vx + 2, vy, 1, 1, '#B83E58');
          P.fr(c, vx, vy - 3, 1, 1, '#B83E58'); P.fr(c, vx, vy + 2, 1, 1, '#B83E58');
        }
        var mx0 = Math.round(f.path[0]), my0 = Math.round(f.path[1]);
        P.fr(c, mx0 - 2, my0 - 2, 4, 4, '#8C2F4A');
        P.fr(c, mx0 - 1, my0 - 1, 2, 2, '#E8DCC8');
      }
      if (f.tp) {
        dotRing(c, f.tp.x, f.tp.y, 6 + (still ? 0 : (f.tp.t * 20) | 0), '#B0A490', 10);
        dotLine(c, f.tp.x, f.tp.y + 18, f.tp.x, f.tp.y - 24, '#8C2F4A', 4, true);
        P.fr(c, Math.round(f.tp.x - 1), Math.round(f.tp.y - 1), 3, 3, '#E8DCC8');
      }
      if (f.k === 's' && f.st === 1 && f.aim) {
        dotLine(c, f.dx, f.dy, f.aim.x, f.aim.y, '#B84A68', 5, true);
        dotRing(c, f.aim.x, f.aim.y, 5, '#E8DCC8', 8);
      }
    }

    /* Off-screen threat carets inside the current room */
    for (i = 0; i < foes.length && !enc(); i++) {
      f = foes[i]; if (f.dead || f.d.ai === 'censer' || !inRoom(f)) continue;
      var cp = caret(f.dx, f.dy, cx, cy, v.w, v.h);
      if (!cp) continue;
      c.fillStyle = f.k === 'G' || f.k === 'N' ? '#B84A68' : '#E8DCC8';
      c.beginPath();
      if (cp.side === 'l') { c.moveTo(Math.round(cp.x - 5), Math.round(cp.y)); c.lineTo(Math.round(cp.x + 3), Math.round(cp.y - 5)); c.lineTo(Math.round(cp.x + 3), Math.round(cp.y + 5)); }
      else if (cp.side === 'r') { c.moveTo(Math.round(cp.x + 5), Math.round(cp.y)); c.lineTo(Math.round(cp.x - 3), Math.round(cp.y - 5)); c.lineTo(Math.round(cp.x - 3), Math.round(cp.y + 5)); }
      else if (cp.side === 't') { c.moveTo(Math.round(cp.x), Math.round(cp.y - 5)); c.lineTo(Math.round(cp.x - 5), Math.round(cp.y + 3)); c.lineTo(Math.round(cp.x + 5), Math.round(cp.y + 3)); }
      else { c.moveTo(Math.round(cp.x), Math.round(cp.y + 5)); c.lineTo(Math.round(cp.x - 5), Math.round(cp.y - 3)); c.lineTo(Math.round(cp.x + 5), Math.round(cp.y - 3)); }
      c.closePath(); c.fill();
    }

    /* Cantor souls (crisp hard-edged wine-red/bone orbs; returned souls turn warm candle/bone; no smooth glow!) */
    for (i = 0; i < shots.length; i++) {
      s = shots[i];
      if (s.k === 'soul') {
        var core = s.returned ? '#F6E0B8' : '#B84A68', mid = s.returned ? '#FFFFFF' : '#E8DCC8', tailCol = s.returned ? '#C66842' : '#8C2F4A';
        var sx = Math.round(s.dx), sy = Math.round(s.dy), sv = Math.hypot(s.vx || 0, s.vy || 0) || 1, ux = -(s.vx || 0) / sv, uy = -(s.vy || 0) / sv;
        /* Trailing hard-edged pixel wisps opposite velocity */
        P.fr(c, Math.round(sx + ux * 8 - 1), Math.round(sy + uy * 8 - 1), 3, 3, '#07050C');
        P.fr(c, Math.round(sx + ux * 8), Math.round(sy + uy * 8), 1, 1, tailCol);
        P.fr(c, Math.round(sx + ux * 5 - 2), Math.round(sy + uy * 5 - 2), 4, 4, '#07050C');
        P.fr(c, Math.round(sx + ux * 5 - 1), Math.round(sy + uy * 5 - 1), 2, 2, core);
        /* Crisp pixel diamond orb core (no radial gradient) */
        P.fr(c, sx - 1, sy - 5, 3, 11, '#07050C');
        P.fr(c, sx - 3, sy - 3, 7, 7, '#07050C');
        P.fr(c, sx - 5, sy - 1, 11, 3, '#07050C');
        P.fr(c, sx - 1, sy - 4, 3, 9, tailCol);
        P.fr(c, sx - 3, sy - 2, 7, 5, core);
        P.fr(c, sx - 4, sy - 1, 9, 3, core);
        P.fr(c, sx - 1, sy - 1, 3, 3, mid);
        if (s.returned && s.owner && !s.owner.dead) dotLine(c, s.dx, s.dy, s.owner.x, s.owner.y, '#F6E0B8', 7, true);
      }
    }

    for (i = 0; i < fxs.length; i++) drawPixelSparks(c, fxs[i]);
    c.font = '16px "Pixelify Sans"'; c.textAlign = 'center'; c.textBaseline = 'bottom';
    for (i = 0; i < pops.length; i++) { c.fillStyle = '#12081E'; c.fillText(pops[i].s, (pops[i].x + 1) | 0, (pops[i].y + 1) | 0); c.fillStyle = '#E8DCC8'; c.fillText(pops[i].s, pops[i].x | 0, pops[i].y | 0); }
    c.textAlign = 'left';

    /* Wine frame edge flash for 8 f when hurt (skipped under reduced motion / calm flash) */
    if (wineT > 0 && !still && !(NEU.juice && NEU.juice.calmFlash)) {
      var wa = Math.min(0.65, wineT / (FOE.rules.wine / FPS) * 0.65);
      c.fillStyle = 'rgba(140,47,74,' + wa.toFixed(2) + ')';
      var bw = 10;
      c.fillRect(cx, cy, v.w, bw);
      c.fillRect(cx, cy + v.h - bw, v.w, bw);
      c.fillRect(cx, cy + bw, bw, v.h - bw * 2);
      c.fillRect(cx + v.w - bw, cy + bw, bw, v.h - bw * 2);
    }

    if (NEU.dgnPolt && NEU.dgnPolt.hudWorld) NEU.dgnPolt.hudWorld(c, cx, cy);
    if (kit && c.__pixi && NEU.gfx && kit.drawPixi) kit.drawPixi(c.__pixi);
    if (kit && kit.stripOpen) {
      c.font = '16px "Pixelify Sans"'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillStyle = '#FF9E30';
      c.fillText('< >', box.AX + (box.AW + Math.min(box.AW - 24, 464)) / 2 + 12 | 0, box.AY + box.AH / 2 - 16 | 0);
      c.fillText('ITEMS', box.AX + (box.AW + Math.min(box.AW - 24, 464)) / 2 + 12 | 0, box.AY + box.AH / 2 | 0);
    }
    c.restore();
  }

  function key(k, down) {
    var lk = String(k).toLowerCase(), h = hero(), routed;
    if (!kit) return false;
    if (NEU.keys && NEU.keys.route) { routed = NEU.keys.route(k, {}); if (routed && !routed.swallow && routed.to) lk = String(routed.to).toLowerCase(); }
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
    for (i = 0; i < shots.length; i++) list.push(shots[i].x / T, shots[i].y / T, 0.6);
    if (NEU.dgnPolt && NEU.dgnPolt.lights) NEU.dgnPolt.lights(list);
  }
  function chain(name, fn) { var prev = def[name]; def[name] = prev ? function (a, b, c2, d) { prev(a, b, c2, d); return fn(a, b, c2, d); } : fn; }
  chain('onOpen', open); chain('tick', tick);
  def.draw = function (c, cx, cy) { draw(c, cx, cy); }; def.hud = hud; def.key = key; def.lights = lights;
  def.swing = function (h, down, charged) {
    if (enc()) return NEU.dgnPolt.axe(h, down, charged);
    var n = axe(h, down, charged);
    if (NEU.dungeon.strike) NEU.dungeon.strike(h, down, charged);
    return n;   /* only flesh stops the axe: a bell or a valve answers with its own sound, no freeze */
  };
  def.assist = function (keys) { return enc() && NEU.dgnPolt.assist ? NEU.dgnPolt.assist(keys) : null; };
  def.slow = function () { return kit ? kit.slow : 1; };
  def.tp = function () { return kit ? kit.tp : 0; };
  def.onClose = function () {
    if (NEU.dgnPolt && NEU.dgnPolt.abort) NEU.dgnPolt.abort();
    foes.length = 0; shots.length = 0; pops.length = 0; fxs.length = 0; dying.length = 0; heaps.length = 0; kit = null;
  };
  NEU.dgnFoes = {
    F: F, FOE: FOE, kinds: KIND, foes: foes, shots: shots, pops: pops, dying: dying,
    frameOf: frameOf, paint: paint, spawn: spawn, hit: hitFoe, axe: axe, kit: function () { return kit; },
    gun: {}, spell: SPELL, moods: [], beamPath: beamPath, spot: spot, telegraph: TELEGRAPH, caret: caret
  };
})();
