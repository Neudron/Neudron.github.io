/* dungeon.ts: the church that sank, as a level. The blueprint is js/dungeon/map-data.ts (tiles, things, lamps, camera boxes); what the things do is js/dungeon/kinds.
   Here: the level definition, the hut, the tutorial t0, the bone door and the crypt behind it, death to the bed, the zone under the hero, and NEU.dungeon.
   Kept contracts: NEU.plat.open('d0'..'d10'), the d10 bone door (boss_key -> a portcullis in the wall; the Polterghast chamber is its annex, js/polt/host.ts),
   the painting (cart + painting_found), every dgn_ flag, NEU.dungeon.{here,spawnPx,bossOpen,bossLine,mageSign,toSurface}. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var P = NEU.plat, M = NEU.dgnMap;
  if (!P || !P._kinds || !M) return;
  var kinds = P._kinds, T = 16, SURF = M.SURF, HUT = M.HUT;
  /* The Polterghast room is an annex of d10 behind the bone door, not a level of its own: one Celeste screen, 40x23 tiles at (x,y), its floor row is d10's floor row 141,
     its mouth is the corridor behind the door. spawn is the retry anchor (chamber-local tile). inner is the world tile column that seals the gate once the hero is past it.
     shelves [x, y, len] (left ledge, right ledge, bridge), crystals [x, y] are chamber-local tiles; js/polt binds the fight to this rectangle.
     The rock above it (rows 87 to 119) holds CLIMB, the shaft of the fight's end. */
  var CH = { x: 120, y: 120, w: 40, h: 23, spawn: { x: 5, y: 20 }, inner: 123, door: { x: 114, y: 138, w: 2, h: 3 },
    shelves: [[2, 17, 7], [31, 17, 7], [14, 12, 12]], movers: [], crystals: [[11, 9], [28, 9]] };
  /* chamber-local tiles, y negative = above the room: a shaft x..x+w up to row top, ledges and crumbling steps [x, y, len]. The same route is in js/polt/climb.ts */
  var CLIMB = { x: 11, w: 18, top: -32,
    ledges: [[11, -1, 6], [21, -3, 5], [13, -5, 5], [23, -7, 6], [15, -9, 5], [11, -11, 6], [24, -15, 5], [11, -16, 5], [23, -20, 6], [14, -28, 12]],
    crumbles: [[18, -21, 3], [12, -22, 3], [18, -24, 3], [26, -26, 3]], crystals: [[19.5, -17]] };
  /* the chamber's cel entities, native cel px (one plat tile is 8): a mover swings between two ends at its old sine's mean speed */
  function chamberCel() {
    var out = [], m, v, i;
    for (m = 0; m < CH.movers.length; m++) {
      v = CH.movers[m];
      out.push({ t: 'movingPlatform', x: (CH.x + v[0] - Math.abs(v[2])) * 8, y: (CH.y + v[1] - Math.abs(v[3])) * 8, nx: (CH.x + v[0] + Math.abs(v[2])) * 8, ny: (CH.y + v[1] + Math.abs(v[3])) * 8,
        w: 24, h: 8, spd: Math.round(16 * Math.max(Math.abs(v[2]), Math.abs(v[3])) * v[4] / Math.PI), at0: (1 + Math.sin(v[5])) / 2 * 0.98 + 0.01 });
    }
    out.push({ t: 'water', polt: 1, x: (CH.x + 2) * 8, y: (CH.y + CH.h - 2) * 8, w: (CH.w - 4) * 8, h: 0 });   /* the flood: js/polt/host.ts raises it */
    for (v = CH.crystals.concat(CLIMB.crystals), i = 0; i < v.length; i++) out.push({ t: 'refill', x: (CH.x + v[i][0]) * 8 + 4, y: (CH.y + v[i][1]) * 8 + 4 });
    for (i = 0; i < CLIMB.crumbles.length; i++) { v = CLIMB.crumbles[i]; out.push({ t: 'crumble', x: (CH.x + v[0]) * 8, y: (CH.y + v[1]) * 8, w: v[2] * 8, h: 8 }); }
    return out;
  }
  /* W10: the surface hut; BED is the respawn cell every death lands on. */
  var BED = { x: 22, y: 14 };
  var zones = [], here = '', live = null, room = null;
  M.ZONES.forEach(function (z, n) {
    var b = M.BOXES.filter(function (q) { return q.id === z[0]; })[0], s = M.SPAWN[z[0]];
    zones.push({ id: z[0], n: n, name: z[1], x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1, spawn: { x: s[0], y: s[1] } });
  });
  /* the zone at a point: the crypt counts as d10, the open surface as d0, solid rock is nobody's */
  function zoneAt(px, py) {
    var tx = Math.floor(px / T), ty = Math.floor(py / T), z = M.zone[ty] ? M.zone[ty][tx] : -1;
    if (tx >= CH.x && tx < CH.x + CH.w && ty >= CH.y && ty < CH.y + CH.h) return zones[10];
    if (z === undefined || z < 0) return ty < SURF && tx < 128 ? zones[0] : null;
    return zones[Math.min(z, 10)];
  }
  /* what the camera keeps to (plat.ts placeBoxed): the box he is in, a tile and a half wider. He leaves a box only when he is out of it; between two boxes the nearer one counts.
     The hole is free: he follows it from the first row that belongs to no room until he lands or steps out of it */
  var boxes = M.BOXES.map(function (b) {
    var p = b.id === 'crypt' || b.free ? 0 : 1.5, v = b.view || [b.x0, b.y0, b.x1, b.y1];
    return { id: b.id, n: b.n, free: !!b.free, b: b, x0: (v[0] - p) * T, y0: (v[1] - p) * T, x1: (v[2] + 1 + p) * T, y1: (v[3] + 1 + p) * T };
  });
  function camBox(h) {
    var tx = Math.floor(h.x / T), ty = Math.floor((h.y - 1) / T), hole = boxes[0], i, q, d, bd = 1e9, at = null, best = null;
    function off(b) { return Math.max(b.x0 - tx, tx - b.x1, 0) + Math.max(b.y0 - ty, ty - b.y1, 0); }
    for (i = 1; i < boxes.length; i++) {
      q = boxes[i]; d = off(q.b);
      if (!d && (!at || q === room)) at = q;
      if (d < bd || (d === bd && q === room)) { bd = d; best = q; }
    }
    if (!off(hole.b) && (!at || (room === hole && !h.onGround))) return (room = hole);
    return (room = at || best);
  }

  /* ── the level's things ── each entry of the blueprint, with its body: solid, w and h in tiles. js/dungeon/kinds moves them. What the kernel owns outright
     (water, crumbling books, walls a dash breaks) also goes into cel entities, tied by tid */
  var FOE = { skull: 'u', bones: 'a', cantor: 'G', necro: 'N', shade: 's', censer: 'O' };
  function copy(e, more?) { var o: any = {}, k; for (k in e) o[k] = e[k]; for (k in more) o[k] = more[k]; return o; }
  function things() {
    var out = M.ents.map(function (e) {
      switch (e.t) {
        case 'bonedoor': return copy(e, { t: 'bossdoor', y: CH.door.y + CH.door.h - 1 });
        case 'gate': return copy(e, { solid: true, w: e.w || 1, h: e.h || 1 });
        case 'pipe': return copy(e, { solid: true, y: e.set === 'A' ? e.hi : e.lo, h: 45 - (e.set === 'A' ? e.hi : e.lo) });
        case 'chandelier': return copy(e, { solid: true, h: 1 });
        case 'cage': return copy(e, { solid: true, y: e.up ? e.hi : e.lo, h: 1 });
        case 'raft': return copy(e, { solid: true, y: e.y - 1, h: 1 });
        case 'water': case 'crumb': case 'dashwall': return copy(e, { id: e.t + ':' + e.x + ',' + e.y, h: e.h || 1 });
        case 'bell': return copy(e, { w: e.size, h: e.size });
      }
      return copy(e);
    }), x, y;
    M.plugs.forEach(function (p) {
      for (y = p.y0; y <= p.y1; y += 2) for (x = p.x0; x <= p.x1; x += 2) out.push({ t: 'plug', id: p.id, flag: p.flag, x: x, y: y, w: 2, h: Math.min(2, p.y1 - y + 1), z: 0, solid: true });
    });
    M.lamps.forEach(function (l) { if (l.kind === 'stand') out.push({ t: 'stand', x: l.x, y: l.y, z: l.z, c: l.c, r: l.r, lit: l.lit }); });
    return out;
  }
  function kernel() {
    var out = chamberCel();
    M.ents.forEach(function (e) {
      var tid = e.t + ':' + e.x + ',' + e.y;
      if (e.t === 'water') out.push({ t: 'water', tid: tid, x: e.x0 * 8, y: e.levels[0] * 8, w: (e.x1 - e.x0 + 1) * 8, h: (93 - e.levels[0]) * 8 });
      else if (e.t === 'crumb') out.push({ t: 'crumble', tid: tid, x: e.x * 8, y: e.y * 8, w: e.w * 8, h: 8 });
      else if (e.t === 'dashwall') out.push({ t: 'dashBlock', tid: tid, x: e.x * 8, y: e.y * 8, w: e.w * 8, h: e.h * 8, canDash: true });
    });
    return out;
  }
  /* the tiles as the level has them: a floor of the hole is made of plugs, not of rock */
  function rows() {
    var g = M.g.map(function (r) { return r.slice(); });
    M.plugs.forEach(function (p) { for (var y = p.y0; y <= p.y1; y++) for (var x = p.x0; x <= p.x1; x++) g[y][x] = '.'; });
    return g.map(function (r) { return r.join(''); });
  }
  function px(cell) { return cell ? { x: (cell.x + 0.5) * T, y: (cell.y + 1) * T } : null; }
  function dN(id) { var m = /^d(\d+)$/.exec(id || ''); return m && +m[1] <= 10 ? +m[1] : -1; }
  function talk(lines, cue?) { if (NEU.talk && !P.replaying()) NEU.talk(lines, 'narr', cue); }
  function flag(k, v) { if (NEU.save && NEU.save.flag && !P.replaying()) NEU.save.flag(k, v); }
  function flagged(k) { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged(k)); }
  var DGN_HP = 6;
  function heartCap() { return (NEU.boss && NEU.boss.withHeart ? NEU.boss.withHeart(DGN_HP) : DGN_HP) + (flagged('dgn_heart_1') ? 1 : 0) + (flagged('dgn_heart_2') ? 1 : 0) + (flagged('dgn_heart_3') ? 1 : 0) + (flagged('dgn_heart_4') ? 1 : 0); }
  var annex = M.annex(CH, CLIMB);
  function boxAt(x, y) { return boxes.filter(function (q) { var b = q.b; return !b.free && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }).map(function (q) { var b = q.b; return { x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 }; })[0]; }
  var spawners = M.foes.map(function (f) { return { k: FOE[f.k], x: f.x, y: f.y, zone: zones[Math.min(f.z, 10)].id, box: boxAt(f.x, f.y), len: f.len }; });   /* box: the room it never leaves */
  var def = P.level('dgn', {
    rows: rows(), spawn: zones[0].spawn, entities: things().concat(annex), tileset: 'dungeon', view: 'terraria', viewH: 360, chunked: true, hp: 6, solid: 'gbo',
    onOpen: function () {
      live = P.level0(); here = '';
      /* saved max-hearts raise only the LIVE cap; the template stays at 6 so
         older suites and fresh saves keep the original contract. The cap goes first and the hero's hearts follow it: plat set them from the template's 6. */
      live.hp = heartCap();
      P.hero().hp = live.hp;
      if (NEU.dungeon.initThings) NEU.dungeon.initThings();
      track();
      rematchOn(flagged('polt_dead'));
      if (flagged('polt_dead') && !P.replaying()) gateTo(true, true);   /* a cleared chamber stands open and quiet */
    },
    /* a fight death retries at the chamber mouth (js/polt/host.ts answers false here and plat respawns); everywhere else it is the surface bed */
    onDeath: function () { if (NEU.dgnPolt && NEU.dgnPolt.on && NEU.dgnPolt.on()) return false; toSurface(); },
    onRespawn: function () { if (NEU.dungeon.initThings) NEU.dungeon.initThings(); if (NEU.dgnPolt && NEU.dgnPolt.retry) NEU.dgnPolt.retry(); },
    unlit: function (c, cx, cy) { if (NEU.dgnPolt && NEU.dgnPolt.hudFront) NEU.dgnPolt.hudFront(c, cx, cy); },
    celEnts: kernel(), chamber: CH, camBox: camBox,
    /* the chamber stays black while its gate is shut and no fight runs: the way in is a keyed door, and nothing past it is shown early */
    chamberHidden: function () { return gateState() === 'closed' && !(NEU.dgnPolt && NEU.dgnPolt.on && NEU.dgnPolt.on()); },
    /* the fight frames its own room: whole-number zoom, no follow */
    frame: function () { return NEU.dgnPolt && NEU.dgnPolt.frame ? NEU.dgnPolt.frame() : null; },
    tick: function () { track(); }
  });
  def.zones = zones; def.spawners = spawners; def.zoneAt = zoneAt; def.cracks = {}; def.decor = []; def.water = []; def.faction = function () { return 'B'; };
  def.cel = true;   /* the dungeon moves on the cel kernel (the cel.html movement) */
  /* backward-compat aliases so suites and links that name d0..d10 resolve to the one map */
  for (var _ai = 0; _ai <= 10; _ai++) P.levels['d' + _ai] = def;

  /* MAP REVEAL: four-tile map cells light up around the hero as they pass. */
  function reveal(h) {
    var tx = Math.floor(h.x / T / 4), ty = Math.floor((h.y - 11) / T / 4), dx, dy;
    for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++)
      NEU.dungeon.mapSeen[(tx + dx) + ',' + (ty + dy)] = 1;
  }
  /* the zone under the hero: entering one keeps the deepest depth reached */
  function track() {
    var h = P.hero(), z = zoneAt(h.x, h.y - 11), depth;
    reveal(h);
    if (!z || z.id === here) return;
    here = z.id;
    depth = NEU.save && NEU.save.flag ? NEU.save.flag('dgn_depth') : undefined;
    if (depth === undefined || depth === null || z.n > depth) flag('dgn_depth', z.n);
    if (z.n === 10) {
      NEU.dungeon.bossOpen = gateState() === 'open'; NEU.dungeon.bossLine = '';
      /* BUG-0032b: the descent pays once at the bottom, through the one coin authority. */
      if (!P.replaying() && NEU.save && NEU.save.addCoins && NEU.save.flagged && !NEU.save.flagged('dgn_descent_paid')) {
        NEU.save.addCoins(25);
        flag('dgn_descent_paid', 1);
      }
    }
    if (z.n === 5) NEU.dungeon.mageSign = '';
  }
  /* o.won: the victory walk home. Only a death records where it happened. */
  function toSurface(o?) {
    if (!(o && o.won)) NEU.dungeon.lastDeath = here;
    if (NEU.mage && NEU.mage.active && NEU.mage.close) NEU.mage.close();
    return origOpen('dgn', { spawn: { x: BED.x, y: BED.y }, zone: 'd0', wipe: 0.25 });   /* the wipe-in the death wipe-out hands over to */
  }

  function kd(name, d) { var k = kinds[name] || (kinds[name] = {}), q; for (q in d) k[q] = d[q]; return k; }
  kd('sign', { touch: function (e, input, melee) { if (melee) { NEU.dungeon.sign = e.lines.join(' '); talk(e.lines, e.textlessCue); } } });   /* the tutorial's */
  kd('keeper', { touch: function (e, input, melee) {
    if (melee) talk(['* the keeper: going down? the bones do not stay dead.', '* the keeper: neither will you. you wake up at my door.']);
  } });
  kd('leave', { touch: function () { if (!P.replaying()) P.close(); } });
  /* ── the bone door (DGN-04): a portcullis in a brick wall ──
     Six solid 'bossbar' tiles are its collision. They clear from the floor up as the panel rises in three ratchet steps, so the gap you see is the gap you can
     walk through; reduced motion shows it open at once. The encounter seals it again once the hero is past the inner threshold. */
  var GATE_H = 48, GATE_STEP = 16, GATE_T0 = 10, GATE_STEP_FR = 16, GATE_MOVE = 6, GATE_DROP = 12;
  function gateEnt() {
    var L = P.level0(), i;
    if (!L || L.id !== 'dgn' || !L.entities) return null;
    if (L._gate) return L._gate;
    for (i = 0; i < L.entities.length; i++) if (L.entities[i].t === 'bossdoor') return (L._gate = L.entities[i]);
    return null;
  }
  function gateState() { var e = gateEnt(); return e ? e.gate || 'closed' : 'closed'; }
  function barsDead(on) {   /* the collision tiles: on = every one cleared, else every one solid */
    var i, es = P.level0().entities;
    for (i = 0; i < es.length; i++) if (es[i].t === 'bossbar') es[i].dead = on;
  }
  function gateRise(e, rise) {   /* rise px of panel travel: a bar tile clears once the panel's foot is above it */
    var i, es = P.level0().entities;
    e.rise = rise;
    for (i = 0; i < es.length; i++) if (es[i].t === 'bossbar') es[i].dead = GATE_H - rise <= (es[i].y - CH.door.y) * T;
  }
  function gateTo(open, instant?) {
    var e = gateEnt();
    if (!e) return;
    e.fr = 0;
    if (instant || P.reduced()) { e.gate = open ? 'open' : 'closed'; gateRise(e, open ? GATE_H : 0); }
    else { e.gate = open ? 'opening' : 'closing'; if (!open) barsDead(false); }
    NEU.dungeon.bossOpen = !!open;
  }
  function gateTick(e) {
    var t, k, u, rise;
    if (e.gate === 'opening') {
      e.fr++; t = e.fr - GATE_T0; k = Math.max(0, Math.floor(t / GATE_STEP_FR));
      u = Math.max(0, Math.min(1, (t - k * GATE_STEP_FR) / GATE_MOVE)); u = 1 - (1 - u) * (1 - u);
      rise = Math.min(GATE_H, (k + u) * GATE_STEP);
      gateRise(e, rise);
      if (rise >= GATE_H) e.gate = 'open';
    } else if (e.gate === 'closing') {
      e.fr++; u = Math.min(1, e.fr / GATE_DROP);
      e.rise = GATE_H * (1 - u * u);
      if (u >= 1) { e.rise = 0; e.gate = 'closed'; }
    }
  }
  function rematchOn(on) { var i, es = P.level0() && P.level0().entities; if (es) for (i = 0; i < es.length; i++) if (es[i].t === 'rematch') es[i].dead = !on; else if (es[i].t === 'poltbar') es[i].dead = true; }   /* the mouth's grille starts raised */
  kd('bossdoor', { touch: function (e, input, melee) {
    if (!melee || P.replaying() || (e.gate && e.gate !== 'closed')) return;
    if (NEU.dgnPolt && NEU.dgnPolt.engage && NEU.save && NEU.save.has && NEU.save.has('boss_key')) { gateTo(true); return; }
    NEU.dungeon.bossOpen = false; NEU.dungeon.bossLine = '* a bone lock. it wants a key.'; talk([NEU.dungeon.bossLine]);
  }, tick: gateTick });
  kd('bossbar', {}); kd('poltbar', { draw: function () {} });   /* the hall paints it */
  kd('poltplug', { draw: function (c, x, y, e) { var half = (e.x + e.y) % 2 ? 4 : 12; c.fillStyle = '#2A2440'; c.fillRect(x, y, T, T); c.fillStyle = '#171324'; c.fillRect(x, y + 7, T, 1); c.fillRect(x, y + 15, T, 1); c.fillRect(x + half, y, 1, 7); c.fillRect(x + 16 - half, y + 8, 1, 7); c.fillStyle = '#4A4266'; c.fillRect(x, y, T, 1); } });
  kd('rematch', { touch: function (e, input, melee) {
    if (!melee || e.dead || P.replaying()) return;
    e.dead = true;
    if (NEU.dgnPolt && NEU.dgnPolt.rematch) NEU.dgnPolt.rematch();
  } });
  kd('painting', { touch: function (e, input, melee) {
    var cv;
    if (P.replaying()) return;
    if (!melee) { e.held = false; return; }
    if (e.held) return;
    e.held = true;
    /* the painting waits for the thing at the bottom of the dungeon; an older save already past it keeps its cart */
    if (!flagged('polt_dead') && !flagged('painting_found')) { talk(['* a painting of somewhere you have not been yet.']); return; }
    flag('painting_found', 1);
    if (NEU.cart && typeof NEU.cart.open === 'function') NEU.cart.open();
    cv = document.getElementById('platCanvas');
    if (cv && NEU.juice && NEU.juice.shakeEl) NEU.juice.shakeEl(cv);
  } });
  /* the bed tops you up and becomes the respawn (toSurface lands here anyway). */
  kd('bed', { touch: function (e, input, melee) {
    var L;
    if (P.replaying()) return;
    L = P.level0();
    if (L) L.spawn = { x: BED.x, y: BED.y };
    P.heal(6);
    if (!flagged('dgn_bed_met')) { flag('dgn_bed_met', 1); talk(['* the bed is warm. whatever waits below, you wake up here.']); }
  } });

  var origOpen = P.open;
  P.open = function (id, opts) {
    var n = dN(id);
    if (n < 0) return origOpen(id, opts);
    return origOpen('dgn', { spawn: zones[n].spawn, zone: id });
  };

  /* t0, the tutorial room (W20): 60x20 tiles behind the hut door (tdoor), no enemies, six stations left to right.
     Each station is a sign plus an obstacle that needs exactly one verb: jump, dash, melee twice, charged melee,
     a soul shot across a pit, a spell on a barrier (TP from the crystal), melee to open the chest. The door back
     (tleave) is always open. Death respawns at the last station checkpoint (tcp). Per-open state lives on the level. */
  var TW = 60, TH = 20, TPIT = [[11, 12], [18, 23], [39, 47]];
  /* D2r supersedes the original station notes: seven listed stations, C opens existing equipment;
     a six-tile dash corridor has a 32px clearance, so jump-only fails without changing player physics. */
  function tpit(x) { var i; for (i = 0; i < TPIT.length; i++) if (x >= TPIT[i][0] && x <= TPIT[i][1]) return true; return false; }
  function tRows() {
    var g = [], x, y, s, ch;
    for (y = 0; y < TH; y++) {
      s = '';
      for (x = 0; x < TW; x++) {
        ch = '.';
        if (y === 0 || x === TW - 1 || (x === 0 && y !== 15)) ch = '#';
        /* vaulted ceiling ribs along top of hall */
        else if (y === 1 && (x < 4 || x > 55 || (x % 12 === 0 || x % 12 === 1))) ch = '#';
        /* low dash corridor lintel (2 tiles thick so y = 11 above is an open upper parkour gallery!) */
        else if ((y === 12 || y === 13) && x >= 13 && x <= 27) ch = '#';
        /* upper parkour ledges (one-way platforms) for fun vertical exploration */
        else if (y === 12 && x >= 2 && x <= 5) ch = '=';
        else if (y === 8 && x >= 7 && x <= 10) ch = '=';
        else if (y === 9 && x >= 17 && x <= 23) ch = '=';
        else if (y === 10 && x >= 50 && x <= 56) ch = '=';
        else if (y === 15 && x === 9) ch = '^';
        else if (y >= 16) ch = tpit(x) ? ' ' : '#';
        s += ch;
      }
      g.push(s);
    }
    return g;
  }
  function kn(def) { return String(NEU.keys && NEU.keys.get ? NEU.keys.get(def) : def).toUpperCase(); }
  var TSIGN = {
    jump: function () { return '* ' + kn(' ') + ' jumps the gap.'; },
    dash: function () { return '* ' + kn('x') + ' dashes the wide gap. the low ceiling blocks a jump.'; },
    crate: function () { return '* ' + kn('z') + ' twice breaks a crate. the wall is two crates high.'; },
    armour: function () { return '* hold ' + kn('z') + ' for a full swing. it breaks armour.'; },
    shot: function () { return '* hold ' + kn('z') + ', then let go: a soul shot. hit the far target.'; },
    spell: function () { return '* the crystal gives TP. ' + kn('c') + ' opens the strip. ' + kn('ArrowDown') + ' picks SPELL I, ' + kn('z') + ' casts it.'; },
    chest: function () { return '* ' + kn('c') + ' opens the chest and equipment. choose EQUIP to practise.'; }
  };
  /* pit widths are measured (tests/fixes561.mjs): jump alone clears 8 tiles at best and never 9; a ground dash
     clears up to 6; a dash in the air clears 9. So the wide gap is 9 wide and the shot pit 9 wide too. */
  /* checkpoints sit two tiles past each pit: a fall touches none of them, only the landing does */
  var TENTS = [
    { t: 'tleave', x: 0, y: 15 }, { t: 'sign', x: 5, y: 15, key: 'jump' },
    { t: 'tcp', x: 14, y: 15 }, { t: 'sign', x: 14, y: 15, key: 'dash' },
    { t: 'tcp', x: 28, y: 15 }, { t: 'sign', x: 28, y: 15, key: 'crate' },
    { t: 'tcrate', x: 30, y: 15, solid: true, hp: 2 }, { t: 'tcrate', x: 30, y: 14, solid: true, hp: 2 },
    { t: 'tcp', x: 32, y: 15 }, { t: 'sign', x: 32, y: 15, key: 'armour' }, { t: 'tarm', x: 34, y: 15, solid: true },
    { t: 'tcp', x: 36, y: 15 }, { t: 'sign', x: 36, y: 15, key: 'shot' },
    { t: 'tbridge', x: 39, y: 16, solid: true }, { t: 'tbridge', x: 40, y: 16, solid: true }, { t: 'tbridge', x: 41, y: 16, solid: true },
    { t: 'tbridge', x: 42, y: 16, solid: true }, { t: 'tbridge', x: 43, y: 16, solid: true }, { t: 'tbridge', x: 44, y: 16, solid: true },
    { t: 'tbridge', x: 45, y: 16, solid: true }, { t: 'tbridge', x: 46, y: 16, solid: true }, { t: 'tbridge', x: 47, y: 16, solid: true },
    { t: 'tcp', x: 49, y: 15 }, { t: 'sign', x: 49, y: 15, key: 'spell' }, { t: 'ttgt', x: 50, y: 13 },
    { t: 'tcry', x: 51, y: 15 }, { t: 'tbar', x: 53, y: 14, solid: true }, { t: 'tbar', x: 53, y: 15, solid: true },
    { t: 'sign', x: 54, y: 15, key: 'chest' }, { t: 'tchest', x: 55, y: 15 },
    { t: 'tgate', x: 57, y: 14, solid: true }, { t: 'tgate', x: 57, y: 15, solid: true },
    /* upper parkour playground: springs, crumble bridges, pogo orbs, refills, coins & hanging chandeliers */
    { t: 'spring', x: 3, y: 11 }, { t: 'coin', x: 8, y: 6 }, { t: 'coin', x: 9, y: 6 },
    { t: 'refill', x: 15, y: 9 }, { t: 'coin', x: 19, y: 7 }, { t: 'coin', x: 20, y: 7 }, { t: 'coin', x: 21, y: 7 },
    { t: 'spring', x: 25, y: 11 },
    { t: 'crumble', x: 30, y: 9, solid: true }, { t: 'crumble', x: 31, y: 9, solid: true },
    { t: 'crumble', x: 34, y: 9, solid: true }, { t: 'crumble', x: 35, y: 9, solid: true },
    { t: 'pogo', x: 40, y: 10 }, { t: 'refill', x: 43, y: 8 }, { t: 'pogo', x: 46, y: 10 },
    { t: 'coin', x: 43, y: 6 }, { t: 'coin', x: 52, y: 8 }, { t: 'coin', x: 54, y: 8 },
    { t: 'chandelier', x: 10, y: 4, w: 3, h: 1, solid: true }, { t: 'chandelier', x: 32, y: 4, w: 3, h: 1, solid: true }, { t: 'chandelier', x: 52, y: 4, w: 3, h: 1, solid: true }
  ];
  function tk() { var L = P.level0(); return L ? L.kit : null; }
  function tTargets() {
    var L = P.level0(), out = [], i, e, s = L.ts;
    for (i = 0; i < L.entities.length; i++) {
      e = L.entities[i];
      if ((e.t === 'ttgt' && !s.hit) || (e.t === 'tbar' && !s.bar)) out.push({ x: (e.x + 0.5) * T, y: (e.y + 0.5) * T, r: 8, e: e });
    }
    return out;
  }
  function tDamage(t, n, kind) {
    var s = P.level0().ts;
    if (!t || !t.e || kind === 'melee') return;
    if (t.e.t === 'ttgt') s.hit = true;
    else if (t.e.t === 'tbar' && kind === 'spell') s.bar = true;
  }
  function tOpen() {
    var L = P.level0(), F = { x: 0, y: 0, fx: 1, fy: 0 }, i, e;
    L.ts = { hit: false, bar: false, gate: false }; L.kitF = F;
    /* the tutorial's live cap: the template's 6 plus the Heart of Credit */
    L.hp = NEU.boss && NEU.boss.withHeart ? NEU.boss.withHeart(6) : 6; P.hero().hp = L.hp;
    L.kit = NEU.kit ? NEU.kit.create({ maxHp: L.hp, F: F, box: { AX: 0, AY: 0, AW: TW * T, AH: TH * T }, noMelee: true, adapter: {
      targets: tTargets, damage: tDamage, hurtPlayer: function (n) { P.hurt(n); } } }) : null;
    for (i = 0; i < L.entities.length; i++) { e = L.entities[i]; if (e.t === 'sign') e.lines = [TSIGN[e.key]()]; }
  }
  function tTick(dt) {
    var L = P.level0(), h = P.hero(), f = L.kitF;
    /* the pits open to a solid floor below the map: feet past the floor line (y 256) means a fall, so wake at the checkpoint */
    /* D2r correction: pits are open below the map; the actual fall threshold is y 272. */
    if (h.y > 17 * T) { P.die(); return; }
    if (!L.kit) return;
    f.x = h.x; f.y = h.y - P.hh / 2; f.fx = h.face; f.fy = 0;
    L.kit.hp = h.hp; L.kit.tick(dt);
  }
  function tKey(k, down) {
    var lk = String(k).toLowerCase(), h = P.hero(), kt = tk(), L = P.level0(), i, e;
    if (!kt) return false;
    if (down && lk === 'c' && !kt.stripOpen && NEU.inv) {
      for (i = 0; i < L.entities.length; i++) {
        e = L.entities[i];
        if (e.t === 'tchest' && Math.abs(h.x - (e.x + 0.5) * T) <= 22 && Math.abs(h.y - (e.y + 1) * T) < 24) {
          e.opened = true; L.ts.gate = true; NEU.inv.open(); return true;
        }
      }
    }
    if (down && kt.stripOpen) { kt.hp = h.hp; kt.keydown(k); h.hp = Math.max(h.hp, kt.hp); return true; }
    if (down && lk === 'c') { kt.keydown('c'); return true; }
    if (lk === 'z') { if (down) kt.keydown('z'); else kt.keyup('z'); }
    return false;
  }
  function tLights(list) { var h = P.hero(); list.push(h.x / T, (h.y - 11) / T, 0.8); }
  function tDraw(c, cx, cy) { var kt = tk(); if (!kt) return; c.save(); c.translate(-cx, -cy); kt.draw(c); c.restore(); }
  P.level('t0', {
    rows: tRows(), spawn: { x: 2, y: 15 }, entities: TENTS, tileset: 'dungeon', view: 'terraria', viewH: 360, chunked: true, hp: 6, solid: '#', cel: true,
    faction: function () { return 'B'; }, zoneAt: function () { return null; }, cracks: {},
    decor: [{ k: 'w', x: 5, y: 15, f: 'B' }, { k: 'w', x: 16, y: 15, f: 'B' }, { k: 'w', x: 28, y: 15, f: 'B' }, { k: 'w', x: 36, y: 15, f: 'B' }, { k: 'w', x: 49, y: 15, f: 'B' }, { k: 'w', x: 55, y: 15, f: 'B' }],
    onOpen: tOpen, tick: tTick, key: tKey, draw: tDraw, lights: tLights, swing: function () { return 0; }   /* a hook: plat charges melee only when the level has one */
  });
  kd('tdoor', { touch: function (e, input, melee) { if (melee && !P.replaying()) origOpen('t0', {}); } });
  kd('tleave', { touch: function () { if (!P.replaying()) origOpen('dgn', { spawn: { x: 29, y: HUT.wall1 }, zone: 'd0' }); } });
  kd('tcp', { touch: function (e) { var L = P.level0(); if (L && (L.spawn.x !== e.x || L.spawn.y !== e.y)) L.spawn = { x: e.x, y: e.y }; } });
  kd('tcrate', { touch: function (e, input, melee) { if (!melee || e.dead) return; e.hp -= 1; if (e.hp <= 0) e.dead = true; } });
  kd('tarm', { touch: function (e, input, melee) {
    if (!melee || e.dead) return;
    if (P.hero().swingPow === 2) { e.dead = true; return; }
    if (!e.said && !P.replaying()) { e.said = true; talk(['* the armour holds. hold ' + kn('z') + ' for a full swing.']); }
  } });
  kd('tbridge', { tick: function (e) { e.dead = !P.level0().ts.hit; } });
  kd('tbar', { tick: function (e) { e.dead = !!P.level0().ts.bar; } });
  kd('tgate', { tick: function (e) { e.dead = !!P.level0().ts.gate; } });
  kd('tcry', { touch: function (e) { var kt = tk(); if (e.used) return; e.used = true; if (kt && !P.replaying()) kt.addTp(0.6); } });
  kd('tchest', { touch: function (e, input, melee) {
    if (melee && !e.opened) talk(['* press ' + kn('c') + ' to open the chest and equipment.']);
  } });

  function enterDungeon(opts) {
    var id = typeof opts === 'string' ? opts : (opts && opts.id) || 'd0';
    var zone = typeof opts === 'string' ? opts : opts && opts.zone;
    /* B4/J3: the first surface entry falls through the dungeon shaft. Other zones keep the direct open. */
    if (zone !== 'd0' || P.replaying()) return P.open(id, opts);
    return P.dungeonFall(function () { return P.open(id, opts); });
  }

  /* MAP TOGGLE (WO-DGN): goes through NEU.keys routing, so a rebound key works
     and the old key is swallowed. No screen-corner button (F-02). */
  NEU.dungeon = {
    mapOpen: false, mapSeen: {}, bossOpen: false, bossLine: '', mageSign: '', sign: '', lastDeath: null,
    /* B3: a won mage duel hands the dungeon back safely. calmUntil is the
       foe-stun window; the shared plat hook grants player i-frames. */
    calmUntil: 0,
    calm: function (invSec, stunSec) {
      var fs, i, f, n;
      if (P.grantInvuln) P.grantInvuln(invSec || 1.5);
      n = stunSec || 1;
      NEU.dungeon.calmUntil = Date.now() + n * 1000;
      fs = NEU.dgnFoes && NEU.dgnFoes.foes;
      if (fs) for (i = 0; i < fs.length; i++) {
        f = fs[i];
        f.vx = 0; f.vy = 0;
        if (typeof f.cd === 'number') f.cd = Math.max(f.cd, n);
      }
    },
    zones: zones, zoneAt: zoneAt,
    chamber: CH, rematchOn: rematchOn,
    /* the bone door: open / seal (instant skips the animation) and its state, 'closed' | 'opening' | 'open' | 'closing' */
    gate: { state: gateState, open: function (instant) { gateTo(true, instant); }, seal: function (instant) { gateTo(false, instant); } },
    here: function () { return P.running() && P.levelId() === 'dgn' ? here : ''; },
    spawnPx: function (id) { var n = dN(id); return n < 0 ? null : px(zones[n].spawn); },
    enter: enterDungeon,
    /* a life crystal: one more heart, now and for ever */
    heart: function (n) { flag('dgn_heart_' + n, 1); if (live) live.hp = heartCap(); P.heal(1); },
    bed: BED, bedPx: function () { return px(BED); },
    toSurface: toSurface
  };
  var dgnFoeBase: any = null, dgnFoeSpd = 1, dgnFoeHp = 1, dgnFoeFire = 1;
  function dgnBase() {
    var F = NEU.dgnFoes, k;
    if (dgnFoeBase || !F) return dgnFoeBase;
    dgnFoeBase = { v: {}, hp: {}, moods: (F.moods || []).map(function (m) { return m[1]; }), gun: {}, spell: {} };
    for (k in F.kinds) { dgnFoeBase.v[k] = F.kinds[k].v || 0; dgnFoeBase.hp[k] = F.kinds[k].hp || 0; }
    for (k in F.gun) dgnFoeBase.gun[k] = F.gun[k].every;
    for (k in F.spell) dgnFoeBase.spell[k] = { next: F.spell[k].next, cycle: F.spell[k].cycle };
    return dgnFoeBase;
  }
  if (NEU.tune) NEU.tune.table('dungeon', {
    get playerHp() { return DGN_HP; },
    set playerHp(v) { var n = Math.max(1, Math.round(v)), d = n - DGN_HP; DGN_HP = n; def.hp = n; if (P.running() && P.levelId() === 'dgn' && P.level0()) { P.level0().hp = heartCap(); P.hero().hp = Math.max(1, Math.min(P.level0().hp, P.hero().hp + d)); } },
    get hurtInv() { return P.C.hurtInv; },
    set hurtInv(v) { P.C.hurtInv = Math.max(0.05, v); },
    get foeSpeed() { return dgnFoeSpd; },
    set foeSpeed(v) { var b = dgnBase(), F = NEU.dgnFoes, k, i; dgnFoeSpd = Math.max(0.1, v); if (!b) return; for (k in b.v) if (b.v[k]) F.kinds[k].v = Math.round(b.v[k] * dgnFoeSpd); for (i = 0; i < b.moods.length; i++) F.moods[i][1] = Math.round(b.moods[i] * dgnFoeSpd); for (i = 0; i < F.foes.length; i++) if (F.foes[i].v) F.foes[i].v = Math.round((b.v[F.foes[i].k] || 60) * dgnFoeSpd); },
    get foeHp() { return dgnFoeHp; },
    set foeHp(v) { var b = dgnBase(), F = NEU.dgnFoes, k, i; dgnFoeHp = Math.max(0.25, v); if (!b) return; for (k in b.hp) if (b.hp[k]) F.kinds[k].hp = Math.max(1, Math.round(b.hp[k] * dgnFoeHp)); for (i = 0; i < F.foes.length; i++) if (F.foes[i].hp > 0 && b.hp[F.foes[i].k]) F.foes[i].hp = Math.max(1, Math.round(b.hp[F.foes[i].k] * dgnFoeHp)); },
    get foeFire() { return dgnFoeFire; },
    set foeFire(v) { var b = dgnBase(), F = NEU.dgnFoes, k; dgnFoeFire = Math.max(0.2, v); if (!b) return; for (k in b.gun) F.gun[k].every = +(b.gun[k] / dgnFoeFire).toFixed(3); for (k in b.spell) { F.spell[k].next = +(b.spell[k].next / dgnFoeFire).toFixed(3); F.spell[k].cycle = +(b.spell[k].cycle / dgnFoeFire).toFixed(3); } }
  });
  if (window.addEventListener) window.addEventListener('keydown', function (e) {
    if (!P.running() || P.levelId() !== 'dgn' || P.replaying() || e.repeat) return;
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    if (NEU.dgnPolt && NEU.dgnPolt.on && NEU.dgnPolt.on()) return;   /* the fight owns the keys; its map stays shut */
    if (NEU.kernel && NEU.kernel.current && NEU.kernel.current() !== 'plat') return;
    /* routed() has already turned the player's bound key into 'e' */
    if (String(e.key).toLowerCase() !== 'e') return;
    NEU.dungeon.mapOpen = !NEU.dungeon.mapOpen;
    e.preventDefault();
  });
})();
