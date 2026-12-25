/* chase.js — Draedon on the village grid after the nuke.
   The kind is registered here. engine-kinds.js stays untouched.
   The kernel ticks the engine scene; this file hangs the chase
   off that tick. There is no second animation frame. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  /* walk is 96, sprint 154: scales by difficulty tier (bot..finalbreath); always slower than sprint */
  var TIER_SPEED = [68, 78, 92, 108, 116, 124, 130];
  var TIER_OPEN  = [88, 106, 128, 142, 146, 149, 151];
  var PERIOD = 400;
  var catching = false, wakeOff: any = null, wakeLineTimer: any = 0;
  /* where the elder waits, and the hunt ends */
  var FIG = { s_village: { x: 41, y: 54 }, s11_elder: { x: 5, y: 6 } };
  var NEAR = 8, LOST = 24, HOLD = 1.3;

  function tierIndex() {
    return NEU.diff && NEU.diff.index ? NEU.diff.index() : 2;
  }
  function speedNow() { return TIER_SPEED[tierIndex()] || TIER_SPEED[2]; }
  function openNow() { return TIER_OPEN[tierIndex()] || TIER_OPEN[2]; }
  function calm() {
    if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
    try { return !!matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function noFlash() {
    return calm() || !!(NEU.motion && NEU.motion.calmFlash && NEU.motion.calmFlash()) ||
      !!(NEU.juice && (NEU.juice.noFlash || NEU.juice.flashCalm));
  }
  function figureMet() {
    return !!(NEU.save && NEU.save.flagged && NEU.save.flagged('s_figure'));
  }
  function lockdown() {
    if (!NEU.save || !NEU.save.flagged) return false;
    if (figureMet()) {
      if (NEU.chase) NEU.chase.over = true;
      return false;
    }
    return !!(NEU.save.flagged('s_lockdown') || NEU.save.flagged('draedon_won'));
  }
  function openTile(room, x, y) {
    var ts, solid, row;
    if (!room || y < 0 || x < 0 || y >= room.h) return false;
    row = room.grid[y];
    if (!row || x >= row.length) return false;
    ts = NEU.engine && NEU.engine.tilesets ? NEU.engine.tilesets()[room.tileset] : null;
    solid = (ts && ts.solid) || '#';
    return solid.indexOf(row.charAt(x)) < 0;
  }
  /* BFS distance from one cell to every cell it can reach */
  function field(room, sx, sy) {
    var D = new Int32Array(room.w * room.h), q = [sx + sy * room.w], head = 0, i, x, y, d, nx, ny, k;
    var dirs = [1, 0, -1, 0, 0, 1, 0, -1];
    D.fill(-1); D[q[0]] = 0;
    while (head < q.length) {
      i = q[head++]; x = i % room.w; y = (i / room.w) | 0;
      for (d = 0; d < 8; d += 2) {
        nx = x + dirs[d]; ny = y + dirs[d + 1]; k = nx + ny * room.w;
        if (!openTile(room, nx, ny) || D[k] >= 0) continue;
        D[k] = D[i] + 1; q.push(k);
      }
    }
    return { D: D, cells: q };
  }
  /* half the view in tiles: "off screen" is past this */
  function halfView() {
    var E = NEU.engine, f = E.frame, S = E.SCALE, T = E.TILE || 16;
    return f && S ? { w: f.w / (2 * T * S) + 1, h: f.h / (2 * T * S) + 1 } : { w: 14, h: 9 };
  }
  /* Off screen but near, and behind you: farther from the elder than you are when there is such a cell. */
  function place(ch, room) {
    var goal = playerCell(), from = field(room, goal.x, goal.y), fig = FIG[room.id];
    var elder = fig ? field(room, fig.x, fig.y).D : null, hv = halfView(), best = -1, bestS = 1e9, far = -1, i, k, x, y, d, s;
    for (i = 0; i < from.cells.length; i++) {
      k = from.cells[i]; x = k % room.w; y = (k / room.w) | 0; d = from.D[k];
      far = k;
      if (d < NEAR || Math.abs(x - goal.x) + Math.abs(y - goal.y) < NEAR || (Math.abs(x - goal.x) <= hv.w && Math.abs(y - goal.y) <= hv.h)) continue;
      s = d + (elder && elder[k] <= elder[goal.x + goal.y * room.w] ? 1000 : 0);
      if (s < bestS) { bestS = s; best = k; }
      if (s < 1000) break;
    }
    if (best < 0) best = far;
    if (best < 0) return;
    ch.x = best % room.w; ch.y = (best / room.w) | 0;
    ch.drawX = ch.drawY = null; ch.acc = 0; ch.hold = HOLD; ch.unplaced = 0; ch.check = 0;
  }
  /* The way to the elder, said by the world: lit lamps along every route there and villagers pointing down the gate road. */
  function guides(room) {
    var fig = FIG[room.id], D, out = [], marks = [], k, s, x, y, n, i, gate, pts = 0;
    if (!fig) return out;
    D = field(room, fig.x, fig.y).D;
    function at(cx, cy) { return cx < 0 || cy < 0 || cx >= room.w || cy >= room.h ? -1 : D[cx + cy * room.w]; }
    function down(cx, cy) {
      var d = at(cx, cy), dirs = [[0, 1], [1, 0], [-1, 0], [0, -1]], j;
      for (j = 0; j < 4; j++) if (at(cx + dirs[j][0], cy + dirs[j][1]) === d - 1) return { x: cx + dirs[j][0], y: cy + dirs[j][1] };
      return null;
    }
    function near(cx, cy, r) {
      for (var j = 0; j < marks.length; j++) if (Math.abs(marks[j].x - cx) + Math.abs(marks[j].y - cy) < r) return true;
      return false;
    }
    gate = room.spawns && (room.spawns.s1_gate_south || room.spawns.south);
    if (gate && at(gate.x, gate.y) > 0) {
      x = gate.x; y = gate.y; n = 0;
      while (pts < 4 && (s = down(x, y))) {
        x = s.x; y = s.y; n++;
        if (n % 11 !== 5) continue;
        var ahead = { x: x, y: y }, t;
        for (i = 0; i < 4 && (t = down(ahead.x, ahead.y)); i++) ahead = t;
        for (i = -1; i <= 1; i += 2) {
          var px = x + (ahead.y !== y ? i : 0), py = y + (ahead.y !== y ? 0 : i);
          if (!openTile(room, px, py)) continue;
          out.push({ t: 'pointer', x: px, y: py, dx: Math.sign(ahead.x - px), dy: Math.sign(ahead.y - py), n: pts });
          marks.push({ x: px, y: py }); pts++;
          break;
        }
      }
    }
    for (k in room.spawns || {}) {
      s = room.spawns[k];
      if (!s || at(s.x, s.y) < 0) continue;
      x = s.x; y = s.y;
      while ((s = down(x, y))) {
        x = s.x; y = s.y;
        if (at(x, y) % 6 || near(x, y, 4)) continue;
        out.push({ t: 'guide', x: x, y: y }); marks.push({ x: x, y: y });
      }
    }
    return out;
  }
  function playerCell() {
    var p, T;
    if (!NEU.engine || !NEU.engine.api) return { x: 0, y: 0 };
    p = NEU.engine.api.player;
    T = NEU.engine.TILE || 16;
    return { x: Math.floor(p.x / T), y: Math.floor((p.y - 1) / T) };
  }
  function blocked(room, x, y) {
    return !openTile(room, x, y);
  }
  /* First step of a BFS from the chaser to the player. */
  function nextCell(room, sx, sy, gx, gy) {
    var q, seen, prev, head, dirs, d, cur, nx, ny, key, pk, parts, cx, cy;
    if (sx === gx && sy === gy) return { x: sx, y: sy };
    q = [{ x: sx, y: sy }];
    seen = {};
    prev = {};
    seen[sx + ',' + sy] = 1;
    head = 0;
    dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      cur = q[head++];
      for (d = 0; d < 4; d++) {
        nx = cur.x + dirs[d][0];
        ny = cur.y + dirs[d][1];
        key = nx + ',' + ny;
        if (seen[key] || blocked(room, nx, ny)) continue;
        seen[key] = 1;
        prev[key] = cur.x + ',' + cur.y;
        if (nx === gx && ny === gy) {
          cx = nx;
          cy = ny;
          while (prev[cx + ',' + cy]) {
            pk = prev[cx + ',' + cy];
            parts = pk.split(',');
            if (+parts[0] === sx && +parts[1] === sy) return { x: cx, y: cy };
            cx = +parts[0];
            cy = +parts[1];
          }
          return { x: nx, y: ny };
        }
        q.push({ x: nx, y: ny });
      }
    }
    return null;
  }
  function clearWakeLine() {
    var el = document.getElementById('wakeLine');
    if (wakeLineTimer) { clearTimeout(wakeLineTimer); wakeLineTimer = 0; }
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function syncDom() {
    var id, on, el;
    id = NEU.engine && NEU.engine.room;
    on = lockdown() && !NEU.chase.over && !NEU.chase.waking && id && id.charAt(0) === 's';
    el = document.getElementById('sAlarm');
    if (!on) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
      clearWakeLine();
      return;
    }
    if (el) return;
    el = document.createElement('div');
    el.id = 'sAlarm';
    el.className = 's-alarm';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  function arrive() {
    var ents, i, el;
    if (NEU.chase.over) return;
    NEU.chase.over = true;
    if (NEU.save) NEU.save.flag('s_figure', 1);
    ents = (NEU.engine && NEU.engine.api) ? NEU.engine.api.ents() : [];
    for (i = 0; i < ents.length; i++) if (ents[i].t === 'chaser') ents[i].dead = true;
    el = document.getElementById('sAlarm');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    clearWakeLine();
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('medium');
    if (NEU.finale && NEU.finale.open) NEU.finale.open();
  }
  function overlay(cls, html?) {
    var el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = html || '';
    document.body.appendChild(el);
    return el;
  }
  function cine(on) { var api = NEU.engine && NEU.engine.api; if (api && api.cine) api.cine(on); }
  /* White, black, a breath, eyes open at the gate. The hunt (and its alarm) starts when the stick comes back.
     enter() lands the room underneath, already held still. */
  function wake(enter?) {
    var still = calm(), flash = !noFlash(), el, timer: any = 0, line;
    NEU.chase.over = figureMet();
    if (NEU.save && !NEU.chase.over) { NEU.save.flag('s_lock_said', 1); NEU.save.flag('s1_seen', 1); }
    NEU.chase.waking = true;
    if (enter) enter();
    if (NEU.talk && NEU.talk.close) NEU.talk.close();
    cine(true);
    el = overlay('wake' + (still ? ' wake--still' : ''), '<i></i><i></i>' + (flash ? '<b></b>' : ''));
    el.id = 'wake';
    function done() {
      if (!wakeOff) return;
      wakeOff();
      cine(false);
      NEU.chase.waking = false;
      syncDom();
      if (NEU.chase.over) return;
      if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small');
      clearWakeLine();
      line = overlay('wake-line', 'the alarm is for you. hold shift to run — follow the lit lamps to the elder.');
      line.id = 'wakeLine';
      line.setAttribute('role', 'status'); line.removeAttribute('aria-hidden');
      wakeLineTimer = setTimeout(clearWakeLine, 7000);
    }
    function key(e) {
      if (e.repeat || !/^(Escape|Enter|z|Z|x|X| )$/.test(e.key)) return;
      e.preventDefault(); e.stopImmediatePropagation(); done();
    }
    wakeOff = function () {
      wakeOff = null; clearTimeout(timer);
      removeEventListener('keydown', key, true);
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    addEventListener('keydown', key, true);
    timer = setTimeout(done, still ? 700 : 3800);
  }
  function caught() {
    var w, el;
    if (catching) return;
    catching = true;
    NEU.chase.catches += 1;
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small');
    w = NEU.engine.where();
    if (w) NEU.engine.warp(w.room, w.spawn);
    el = overlay('wake wake--caught', '<i></i><i></i>');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 500);
    catching = false;
  }
  function open4(room, x, y) {
    return openTile(room, x + 1, y) && openTile(room, x - 1, y) && openTile(room, x, y + 1) && openTile(room, x, y - 1);
  }
  function step(dt) {
    var sec, room, ents, ch, goal, fig, i, need, nxt, k;
    syncDom();
    if (!lockdown() || NEU.chase.over || NEU.chase.waking) return;
    if (!NEU.engine || !NEU.engine.api || !NEU.engine.room || NEU.engine.room.charAt(0) !== 's') return;
    /* read-grace: the chaser holds still while a dialogue box is open */
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    sec = typeof dt === 'number' ? dt : 0;
    if (sec > 2) sec = sec / 1000;
    if (!(sec > 0)) return;
    if (sec > 0.25) sec = 0.25;
    room = NEU.engine.api.room;
    ents = NEU.engine.api.ents();
    goal = playerCell();
    for (i = 0; i < ents.length; i++) if (ents[i].figure && ents[i].x === goal.x && ents[i].y === goal.y) fig = ents[i];
    if (fig) { arrive(); return; }
    ch = null;
    for (i = 0; i < ents.length; i++) if (ents[i].t === 'chaser' && !ents[i].dead) ch = ents[i];
    if (!ch) return;
    if (ch.unplaced) { place(ch, room); return; }
    if (ch.x === goal.x && ch.y === goal.y) { caught(); return; }
    if (ch.hold > 0) { ch.hold -= sec; return; }
    /* shaken off: it comes round again, near and off screen */
    ch.check = (ch.check || 0) + sec;
    if (ch.check > 2) {
      ch.check = 0;
      k = field(room, goal.x, goal.y).D[ch.x + ch.y * room.w];
      if (k > LOST) { place(ch, room); ch.hold = 0; return; }
    }
    ch.acc = (ch.acc || 0) + sec;
    need = (NEU.engine.TILE || 16) / (open4(room, ch.x, ch.y) ? openNow() : speedNow());
    if (ch.acc < need) return;
    ch.acc -= need;
    nxt = nextCell(room, ch.x, ch.y, goal.x, goal.y);
    if (!nxt) return;
    ch.drawX = ch.x; ch.drawY = ch.y;
    ch.x = nxt.x;
    ch.y = nxt.y;
    if (ch.x === goal.x && ch.y === goal.y) caught();
  }
  function rect(g, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(x | 0, y | 0, w | 0, h | 0);
  }
  function A() { return NEU.roomArt; }
  var droneSp = null, lampSp = null;
  function droneSprite() {
    if (droneSp || !A()) return droneSp;
    droneSp = A().sprite('vzs:drone', 32, 42, 16, 40, function (R, g) {
      var i, d, o = [], x, y;
      R(-11, -21, 4, 9, '#3A4048'); R(-11, -21, 1, 9, '#8E98A2'); R(-10, -21, 3, 1, '#5A6470');
      R(8, -21, 4, 9, '#3A4048'); R(8, -21, 1, 9, '#5A6470'); R(8, -21, 4, 1, '#5A6470');
      R(-8, -23, 16, 15, '#5A6470');
      R(-8, -23, 3, 15, '#8E98A2'); R(-8, -23, 16, 1, '#C5D0D8'); R(-8, -22, 1, 14, '#C5D0D8');
      R(5, -22, 3, 14, '#3A4048'); R(-8, -10, 16, 2, '#3A4048');
      R(-5, -17, 10, 1, '#3A4048'); R(-5, -15, 10, 1, '#8E98A2');
      for (i = 0; i < 3; i++) R(-4 + i * 3, -13, 2, 2, '#3A4048');
      R(-1, -20, 2, 2, '#20C8D0');
      R(-5, -9, 10, 2, '#3A4048'); R(-5, -9, 10, 1, '#5A6470');
      R(-3, -25, 6, 2, '#3A4048');
      R(-7, -34, 14, 10, '#5A6470');
      R(-7, -34, 14, 1, '#C5D0D8'); R(-7, -33, 2, 9, '#8E98A2'); R(5, -33, 2, 9, '#3A4048'); R(-7, -25, 14, 1, '#3A4048');
      R(-5, -31, 10, 4, '#0A0C10');
      R(3, -38, 1, 4, '#3A4048'); R(3, -38, 1, 1, '#C5D0D8');
      /* ink outline so it reads as one shape */
      try { d = g.getImageData(0, 0, 32, 42).data; } catch (err) { return; }
      for (y = 0; y < 42; y++) for (x = 0; x < 32; x++) {
        if (d[(y * 32 + x) * 4 + 3] > 40) continue;
        if ((x > 0 && d[(y * 32 + x - 1) * 4 + 3] > 40) || (x < 31 && d[(y * 32 + x + 1) * 4 + 3] > 40) ||
            (y > 0 && d[((y - 1) * 32 + x) * 4 + 3] > 40) || (y < 41 && d[((y + 1) * 32 + x) * 4 + 3] > 40)) o.push(x, y);
      }
      g.fillStyle = '#0A0C10';
      for (i = 0; i < o.length; i += 2) g.fillRect(o[i], o[i + 1], 1, 1);
    });
    return droneSp;
  }
  function chaserDir(e, d) {
    var room, goal, fn, key, n;
    room = (d && d.room) || (NEU.engine && NEU.engine.api && NEU.engine.api.room);
    if (!room) return null;
    goal = playerCell();
    fn = NEU.chase && NEU.chase.nextCell;
    key = e.x + ',' + e.y + ',' + goal.x + ',' + goal.y;
    if (e._nk !== key || e._nf !== fn) {
      e._nk = key;
      e._nf = fn;
      n = fn ? fn(room, e.x, e.y, goal.x, goal.y) : null;
      e._nd = n ? { x: n.x - e.x, y: n.y - e.y } : null;
    }
    return e._nd;
  }
  /* The telegraph: a searchlight on the floor toward the next cell. */
  function cone(g, x, y, dir, S) {
    var lens = [44, 30, 16], alphas = [0.03, 0.06, 0.10], l, i, n, hw, o;
    g.fillStyle = '#FFE8A0';
    for (l = 0; l < 3; l++) {
      g.globalAlpha = alphas[l];
      n = lens[l] >> 2;
      for (i = 0; i < n; i++) {
        hw = 4 + ((i * 10 / n) | 0);
        o = 8 + i * 4;
        if (dir.x) g.fillRect(x + (dir.x > 0 ? o : -o - 4) * S, y - hw * S, 4 * S, hw * 2 * S);
        else g.fillRect(x - hw * S, y + (dir.y > 0 ? o : -o - 4) * S, hw * 2 * S, 4 * S);
      }
    }
    g.globalAlpha = 1;
  }
  function drawChaser(g, e, d) {
    var S, x, y, now, hold, bob, f, sp, dir, lk;
    S = (d && d.S) || 1;
    x = d.sx;
    y = d.sy;
    lk = NEU.engineLook;
    now = d.now || 0;
    hold = calm();
    try { g.imageSmoothingEnabled = false; } catch (err) {}
    dir = chaserDir(e, d);
    if (dir && (dir.x || dir.y)) cone(g, x, y - 6 * S, dir, S);
    if (lk && lk.shadow) lk.shadow(g, x, y, 22, S, 0.35);
    f = hold ? 0 : ((now / 330) | 0) & 1;
    g.fillStyle = '#20C8D0';
    g.globalAlpha = 0.06; g.fillRect(x - 12 * S, y - 3 * S, 24 * S, 3 * S);
    g.globalAlpha = 0.12; g.fillRect(x - 9 * S, y - 3 * S, 18 * S, 2 * S);
    g.globalAlpha = 0.2; g.fillRect(x - 6 * S, y - 2 * S, 12 * S, S);
    g.globalAlpha = 1;
    bob = hold ? 0 : [0, 0, -1, -1][((now / 250) | 0) & 3];
    sp = droneSprite();
    if (sp) A().blit(g, sp, { S: S, sx: x, sy: y + bob * S });
    else rect(g, x - 8 * S, y - 30 * S, 16 * S, 24 * S, '#5A6470');
    rect(g, x - 4 * S, y + (bob - 30) * S, 8 * S, 2 * S, '#E04A3A');
    rect(g, x - 4 * S, y + (bob - 30) * S, 3 * S, S, '#FF8A70');
    if (lk && lk.glow) lk.glow(g, x, y + (bob - 29) * S, 10 * S, '#E04A3A', 0.25);
    rect(g, x - 4 * S, y + (bob - 7) * S, 2 * S, (1 + f) * S, '#20C8D0');
    rect(g, x + 2 * S, y + (bob - 7) * S, 2 * S, (2 - f) * S, '#20C8D0');
  }
  function lampSprite() {
    if (lampSp || !A()) return lampSp;
    lampSp = A().sprite('vzs:alarm', 16, 30, 8, 28, function (R, g) {
      R(-1, -20, 3, 20, '#3A2410'); R(-1, -20, 1, 20, '#8A5A28');
      R(-4, -2, 9, 2, '#2A1A0C'); R(-3, -3, 7, 1, '#5C3A18');
      R(-4, -26, 9, 7, '#2A1218'); R(-4, -26, 9, 1, '#5A2A30'); R(-4, -26, 1, 7, '#5A2A30');
      R(-3, -19, 7, 1, '#12081E');
      R(-1, -27, 3, 1, '#5C3A18');
      var d, o = [], x, y, i;
      try { d = g.getImageData(0, 0, 16, 30).data; } catch (err) { return; }
      for (y = 0; y < 30; y++) for (x = 0; x < 16; x++) {
        if (d[(y * 16 + x) * 4 + 3] > 40) continue;
        if ((x > 0 && d[(y * 16 + x - 1) * 4 + 3] > 40) || (x < 15 && d[(y * 16 + x + 1) * 4 + 3] > 40) ||
            (y > 0 && d[((y - 1) * 16 + x) * 4 + 3] > 40) || (y < 29 && d[((y + 1) * 16 + x) * 4 + 3] > 40)) o.push(x, y);
      }
      g.fillStyle = '#12081E';
      for (i = 0; i < o.length; i += 2) g.fillRect(o[i], o[i + 1], 1, 1);
    });
    return lampSp;
  }
  function alarmOn(d) {
    return noFlash() || (Math.floor(((d && d.now) || 0) / PERIOD) % 2) === 0;
  }
  function drawAlarm(g, e, d) {
    var S, x, y, on, sp, lk;
    S = (d && d.S) || 1;
    x = d.sx;
    y = d.sy;
    lk = NEU.engineLook;
    try { g.imageSmoothingEnabled = false; } catch (err) {}
    on = alarmOn(d);
    sp = lampSprite();
    if (sp) A().blit(g, sp, d);
    else rect(g, x - 3 * S, y - 14 * S, 6 * S, 4 * S, '#2A1218');
    rect(g, x - 3 * S, y - 25 * S, 7 * S, 5 * S, on ? '#E04A3A' : '#5A1810');
    rect(g, x - 3 * S, y - 25 * S, 3 * S, 2 * S, on ? '#FFB0A0' : '#7A2A20');
    if (on && lk && lk.glow) lk.glow(g, x, y - 22 * S, 18 * S, '#E04A3A', 0.3);
  }
  function drawFigure(g, e, d) {
    var S, x, y, sk;
    S = (d && d.S) || 1;
    x = d.sx;
    y = d.sy;
    sk = A() && A().skins && A().skins.hood;
    if (sk && sk.draw) { sk.draw(g, e, d); return; }
    try { g.imageSmoothingEnabled = false; } catch (err) {}
    rect(g, x - 5 * S, y - 18 * S, 10 * S, 16 * S, '#100E16');
    rect(g, x - 4 * S, y - 24 * S, 8 * S, 8 * S, '#100E16');
    rect(g, x - 2 * S, y - 18 * S, 2 * S, 2 * S, '#E4E0D4');
    rect(g, x + 1 * S, y - 18 * S, 2 * S, 2 * S, '#E4E0D4');
  }
  /* a post with one candle: the road to the elder */
  function guide(g, e, d) {
    var S = (d && d.S) || 1, x = d.sx, y = d.sy, f = calm() ? 0 : (((d.now || 0) / 180 + e.x) | 0) & 1;
    rect(g, x - S, y - 14 * S, 2 * S, 14 * S, '#2A1A22'); rect(g, x - 3 * S, y - 2 * S, 6 * S, 2 * S, '#1B1426');
    rect(g, x - 3 * S, y - 16 * S, 6 * S, 2 * S, '#4A3050');
    rect(g, x - 2 * S, y - (20 + f) * S, 4 * S, (4 + f) * S, '#FF9A3C'); rect(g, x - S, y - 19 * S, 2 * S, 3 * S, '#FFF0B0');
  }
  /* a villager in a doorway, arm out: that way */
  function pointer(g, e, d) {
    var S = (d && d.S) || 1, x = d.sx, y = d.sy, robe = ['#8A5A28', '#6C57AC', '#9C3A2A', '#5C6A38'][e.n % 4], i;
    rect(g, x - 5 * S, y - 2 * S, 10 * S, 2 * S, '#0A080E');
    rect(g, x - 4 * S, y - 13 * S, 8 * S, 11 * S, robe); rect(g, x - 4 * S, y - 13 * S, 2 * S, 11 * S, '#1B1426');
    rect(g, x - 3 * S, y - 20 * S, 6 * S, 7 * S, '#B07A50'); rect(g, x - 3 * S, y - 21 * S, 6 * S, 3 * S, '#1B1426');
    rect(g, x + (e.dx - 2) * S, y - 17 * S, S, 2 * S, '#0A080E'); rect(g, x + (e.dx + 1) * S, y - 17 * S, S, 2 * S, '#0A080E');
    /* the arm, held straight out, with a candle in the hand so it reads in the dark */
    for (i = 3; i <= 12; i++) rect(g, x + e.dx * i * S - S, y + (-12 + e.dy * (i - 3)) * S, 3 * S, 3 * S, i > 7 ? '#E4C0A0' : robe);
    rect(g, x + e.dx * 14 * S - S, y + (-14 + e.dy * 11) * S, 3 * S, 4 * S, '#FF9A3C');
    rect(g, x + e.dx * 14 * S, y + (-13 + e.dy * 11) * S, S, 2 * S, '#FFF0B0');
  }
  function guidePixi(root, e, d) {
    var S = (d && d.S) || 1, lk = NEU.engineLook;
    guide(lk.pixiContext(root, { prefix: 'engine/room/' }), e, d);
    if (lk.glowPixi) lk.glowPixi(root, d.sx, d.sy - 18 * S, 16 * S, '#FF9A3C', 0.3);
  }
  function pointerPixi(root, e, d) { pointer(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d); }
  function guideLight() { return { r: 30, col: '#FF9A3C', glow: 0.22, a: 0.85 }; }

  function lampLight(e, d) {
    if (noFlash()) return { r: 28, col: '#E04A3A', glow: 0.2, a: 0.7 };
    if (alarmOn(d)) return { r: 36, col: '#E04A3A', glow: 0.35, a: 1 };
    return null;                       /* off half of the 400 ms flash: dark, the engine skips a null light */
  }

  function drawChaserPixi(root, e, d) {
    var S = (d && d.S) || 1, x = d.sx, y = d.sy, lk = NEU.engineLook, now = d.now || 0, hold = calm();
    var g = lk.pixiContext(root, { prefix: 'engine/room/' });
    var dir = chaserDir(e, d);
    if (dir && (dir.x || dir.y)) cone(g, x, y - 6 * S, dir, S);
    if (lk && lk.shadowPixi) lk.shadowPixi(root, x, y, 22, S, 0.35);
    var g2 = lk.pixiContext(root, { prefix: 'engine/room/' });
    var f = hold ? 0 : ((now / 330) | 0) & 1;
    g2.fillStyle = '#20C8D0';
    g2.globalAlpha = 0.06; g2.fillRect(x - 12 * S, y - 3 * S, 24 * S, 3 * S);
    g2.globalAlpha = 0.12; g2.fillRect(x - 9 * S, y - 3 * S, 18 * S, 2 * S);
    g2.globalAlpha = 0.2; g2.fillRect(x - 6 * S, y - 2 * S, 12 * S, S);
    g2.globalAlpha = 1;
    var bob = hold ? 0 : [0, 0, -1, -1][((now / 250) | 0) & 3];
    var sp = droneSprite();
    if (sp) A().blit(g2, sp, { S: S, sx: x, sy: y + bob * S });
    else rect(g2, x - 8 * S, y - 30 * S, 16 * S, 24 * S, '#5A6470');
    rect(g2, x - 4 * S, y + (bob - 30) * S, 8 * S, 2 * S, '#E04A3A');
    rect(g2, x - 4 * S, y + (bob - 30) * S, 3 * S, S, '#FF8A70');
    if (lk && lk.glowPixi) lk.glowPixi(root, x, y + (bob - 29) * S, 10 * S, '#E04A3A', 0.25);
    var g3 = lk.pixiContext(root, { prefix: 'engine/room/' });
    rect(g3, x - 4 * S, y + (bob - 7) * S, 2 * S, (1 + f) * S, '#20C8D0');
    rect(g3, x + 2 * S, y + (bob - 7) * S, 2 * S, (2 - f) * S, '#20C8D0');
  }
  function drawAlarmPixi(root, e, d) {
    var S = (d && d.S) || 1, x = d.sx, y = d.sy, lk = NEU.engineLook, on = alarmOn(d), sp = lampSprite();
    var g = lk.pixiContext(root, { prefix: 'engine/room/' });
    if (sp) A().blit(g, sp, d);
    else rect(g, x - 3 * S, y - 14 * S, 6 * S, 4 * S, '#2A1218');
    rect(g, x - 3 * S, y - 25 * S, 7 * S, 5 * S, on ? '#E04A3A' : '#5A1810');
    rect(g, x - 3 * S, y - 25 * S, 3 * S, 2 * S, on ? '#FFB0A0' : '#7A2A20');
    if (on && lk && lk.glowPixi) lk.glowPixi(root, x, y - 22 * S, 18 * S, '#E04A3A', 0.3);
  }
  function drawFigurePixi(root, e, d) {
    var sk = A() && A().skins && A().skins.hood;
    if (sk && A().skinPixi) { A().skinPixi(root, 'hood', e, d); return; }
    drawFigure(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d);
  }

  if (NEU.engineKinds && NEU.engineKinds.kind) {
    NEU.engineKinds.kind('chaser', {
      interactive: function () { return false; },
      draw: drawChaser,
      drawPixi: drawChaserPixi,
      width: function () { return 12; }
    });
    NEU.engineKinds.kind('alarm', {
      interactive: function () { return false; },
      draw: drawAlarm,
      drawPixi: drawAlarmPixi,
      light: lampLight,
      width: function () { return 6; }
    });
    NEU.engineKinds.kind('guide', {
      interactive: function () { return false; },
      draw: guide,
      drawPixi: guidePixi,
      light: guideLight,
      width: function () { return 6; }
    });
    NEU.engineKinds.kind('pointer', {
      interactive: function () { return false; },
      draw: pointer,
      drawPixi: pointerPixi,
      width: function () { return 10; }
    });
    NEU.engineKinds.kind('figure', {
      interactive: function () { return false; },
      draw: drawFigure,
      drawPixi: drawFigurePixi,
      width: function () { return 10; }
    });
  }

  NEU.chase = {
    get SPEED() { return speedNow(); },
    get OPEN() { return openNow(); },
    PERIOD: PERIOD,
    catches: 0,
    over: figureMet(),
    waking: false,
    wake: wake,
    hunting: function () { return lockdown() && !figureMet(); },
    step: step,
    nextCell: nextCell,
    arrive: arrive,
    bind: function (room) {
      var base, prev, way: any = null;
      if (!room || !room.entities || !room.entities.slice) return;
      base = room.entities.slice();
      prev = room.onEnter;
      Object.defineProperty(room, 'entities', {
        configurable: true,
        get: function () {
          var out, i, e, fig;
          if (!lockdown()) return base;
          out = [];
          for (i = 0; i < base.length; i++) {
            e = base[i];
            if (e.t === 'npc') continue;
            out.push(e);
          }
          if (!NEU.chase.over) {
            /* off the map until the first tick drops it near you */
            out.push({ t: 'chaser', x: -20, y: -20, acc: 0, unplaced: 1 });
            out.push({ t: 'alarm', x: 1, y: 1 });
            out.push({ t: 'alarm', x: Math.max(1, room.w - 2), y: 1 });
          }
          fig = FIG[room.id];
          if (fig && !NEU.chase.over) {
            if (!way) way = guides(room);
            out.push.apply(out, way.map(function (w) { return Object.assign({}, w); }));
            out.push({ t: 'figure', x: fig.x, y: fig.y, figure: 1 });
            out.push({ t: 'trigger', x: fig.x, y: fig.y, once: 1, run: function () { arrive(); } });
          }
          return out;
        }
      });
      room.onEnter = function (c) {
        syncDom();
        /* a reload in the middle of the ending: it plays again */
        if (c.flagged('s_figure') && c.flagged('draedon_won') && !c.flagged('finale_seen') && NEU.finale) NEU.finale.open();
        if (lockdown()) {
          if (!NEU.chase.over && NEU.talk && !c.flagged('s_lock_said')) {
            c.flag('s_lock_said', 1);
            NEU.talk(['the village is shut. the doors are barred from the inside.'], 'narr');
          }
          return;
        }
        if (prev) prev(c);
      };
    }
  };

  if (NEU.kernel) {
    NEU.kernel.register('chase', {
      open: function () {},
      close: function () {},
      running: function () { return lockdown() && !NEU.chase.over && !NEU.chase.waking; },
      tick: function (dt) { step(dt); }
    });
    if (NEU.kernel.scenes && NEU.kernel.scenes.engine && !NEU.kernel.scenes.engine.__chase) {
      (function (eng) {
        var prev = eng.tick;
        eng.tick = function (dt) {
          if (prev) prev(dt);
          step(dt);
        };
        eng.__chase = 1;
      })(NEU.kernel.scenes.engine);
    }
  }
})();
