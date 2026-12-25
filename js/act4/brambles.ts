/* brambles.ts — "carry the light": one dark wood instead of 25 copies of the same crossing.
   Thorns grow across every path and pull back from lantern light. Held, the flame is shaded and reaches
   a step; set down, it opens wide. You carry one lantern at a time.

*/
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, KK = NEU.engineKinds;
  if (!E || !E.register || !KK) return;
  if (E.tileset) E.tileset('wex_woods', { solid: '#', colours: { '#': '#0b0e14', '.': '#0d1119', ',': '#1c2333' } });

  var T = 16, ROOM = 'wex_woods_01', W = 56, H = 40;
  var HELD = 1.5, STAND = 3.2, DRUNK = 1.5, THROWN = 5.5, STUMP = 3;

  /* ── the wood ─────────────────────────────────────────────────────────
     # tree   . , ground   w water   P pool (throws light)   r root crawl (empty hands)   = threshold (lantern only)
     * thorn  % old thorn (2 lights)   & old gate (3 lights)   + black hedge (its heart)   H heart
     a b c lantern homes   N someone   S stump (drinks light)   G grave   O moon well */
  var C1 = [
    '#######,##########',
    '#####..,..########',
    '###....,....######',
    '##.....,....#***##',
    '##...N.a....r****b',
    '##.....,....#***##',
    '##*****,****#***##',
    '#*****##,***#****#',
    '#****####,,*#****#',
    '#*****##**,,#*,,,,',
    '#*********,*#**##*',
    '#**##*****,*#*****',
    '#**##***,,,*#**###',
    '##*****,,***##***#',
    '##****,,****##**##',
    '###**,,*****#**###',
    '####*,*****#######',
    '#####,,***########',
    '######,###########'];
  var C2 = [
    '##################', '##################', '##################', '##N..#############', '##...****H########', '##wwrwwwwwwwwwww##',
    '#......**....+...#', '#..**........+...#', '#..***..##...+..##', ',,,,,,,,,,,,,+,,,,', '#...**..##...+..##', '#..****......+...#',
    '##..**...**..+..##', '###....****..+.###', '#######...########', '##################', '##################', '##################', '##################'];
  var C3 = [
    '##################', '######..#w########', '####....,w########', '###.....,r.#######', '##......,w*#######', '##..**..,w*#######',
    '##..**..,w*#######', '#.......,w*#######', '#..##...,w***##..#', ',,,,,,,,,w**b**###', '#..##...,w*****###', '#.......,w#***####',
    '##..***..w##**####', '##.N.**.#w##**####', '###.....#w#***####', '####...##w#**#####', '##########**######', '###########**#####', '############,#####'];
  var C4 = [
    '############,#####', '#########...,..###', '######......,.N.##', '###.........,....#', ',,+,,,,,,,,,,....#', '###.....PPP..**..#',
    '###.....PPP..S**##', '###...........*..#', '#wwwwwwwwwwwwwwrw#', '#####H*********.##', '####G**###**#*.###', '##########**######',
    '##################', '##################', '##################', '##################', '##################', '##################', '##################'];
  var C5 = [
    '##################', '##################', '##################', '##################', '################,,', '################,#',
    '#####..%%***c*.#,#', '#####.wwwwwwwwrw,#', '#####,,,,,,,,,,,,#', ',,,&&,,......N...#', '###&&.........*..#', '#####..**....**..#',
    '####...**..*.*.*##', '####......***b**##', '#####.....*****###', '######....#***####', '##################', '##################', '##################'];
  var C6 = [
    '######,###########',
    '######,###########',
    '#####.,%c#####H###',
    '#####.,#######*###',
    '#####.,#######r###',
    '#####.,,,,,,,....#',
    '#############..*.#',
    '####........#....#',
    '####....OO..#..*.#',
    '####..N.OO..&,,,,,',
    '####........#....#',
    '####........#.**S#',
    '#############....#',
    '##############+###',
    '##############b###',
    '##################',
    '##################',
    '##################',
    '##################'];

  var AT = [null, [0, 0], [19, 0], [38, 0], [38, 20], [19, 20], [0, 20]];   /* clearing origins */
  var GRID: string[][] = [];
  (function () {
    var x, y, k, r;
    for (y = 0; y < H; y++) { GRID[y] = []; for (x = 0; x < W; x++) GRID[y][x] = '#'; }
    var src = [null, C1, C2, C3, C4, C5, C6];
    for (k = 1; k <= 6; k++) for (r = 0; r < src[k].length; r++) for (x = 0; x < 18; x++) GRID[AT[k][1] + r][AT[k][0] + x] = src[k][r].charAt(x) || '#';
    GRID[9][18] = '='; GRID[9][37] = '='; GRID[19][50] = '='; GRID[24][37] = '='; GRID[29][18] = '='; GRID[19][6] = '+';
  })();
  function ch(x, y) { return y < 0 || x < 0 || y >= H || x >= W ? '#' : GRID[y][x]; }
  function zoneOf(x, y) {
    if (y < 19) return x < 18 ? 1 : x > 18 && x < 37 ? 2 : x > 37 ? 3 : 0;
    if (y > 19) return x > 37 ? 4 : x > 18 && x < 37 ? 5 : x < 18 ? 6 : 0;
    return 0;
  }
  /* entry cell of each clearing: where R puts you */
  var ENTRY = [null, [7, 2], [19, 9], [38, 9], [50, 20], [36, 24], [17, 29]];
  var HOMES: any = [null, [], [], [], [], [], []];
  var THORNS = [], CELLS = [], POOL = [], STUMPS = [], HEARTS: any = {};
  (function () {
    var x, y, c;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      c = GRID[y][x];
      if (c === 'a' || c === 'b' || c === 'c') { HOMES[zoneOf(x, y)].push([x, y]); GRID[y][x] = ','; continue; }
      if ('*%&+'.indexOf(c) >= 0) THORNS.push({ x: x, y: y, c: c, k: zoneOf(x, y) || 6, s: 0, open: false, delay: 0 });
      if ('*%&+wPr=SHOGN'.indexOf(c) >= 0) CELLS.push({ x: x, y: y, c: c });
      if (c === 'P') POOL.push([x, y]);
      if (c === 'S') STUMPS.push([x, y]);
      if (c === 'H') HEARTS[zoneOf(x, y)] = [x, y];
    }
  })();

  /* ── the light rule: what the player sees is what the thorns feel ─────── */
  function sight(ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 4), i, x, y;
    for (i = 1; i < n; i++) {
      x = Math.floor(ax + 0.5 + dx * i / n); y = Math.floor(ay + 0.5 + dy * i / n);
      if ((x !== bx || y !== by) && (x !== ax || y !== ay) && ch(x, y) === '#') return false;
    }
    return true;
  }
  function reachOf(x, y, held) {
    if (held) return HELD;
    var i;
    for (i = 0; i < STUMPS.length; i++) if (Math.hypot(x - STUMPS[i][0], y - STUMPS[i][1]) <= STUMP) return DRUNK;
    for (i = 0; i < POOL.length; i++) if (Math.abs(x - POOL[i][0]) <= 1 && Math.abs(y - POOL[i][1]) <= 1) return THROWN;
    return STAND;
  }
  function lights(lx, ly, r, x, y) { var dx = x - lx, dy = y - ly; return dx * dx + dy * dy <= r * r + 0.01 && sight(lx, ly, x, y); }
  var NEED: any = { '*': 1, '%': 2, '&': 3 };
  function hedgeKey(x, y) { return y === 19 ? 6 : zoneOf(x, y); }
  /* count = lights on the cell; dead = hearts touched; stage = clearings left behind */
  function passable(x, y, carrying, count, dead, stage) {
    var c = ch(x, y);
    if (c === '.' || c === ',') return true;
    if (c === 'r') return !carrying || zoneOf(x, y) <= stage;
    if (c === '=') return carrying || stage >= 5;
    if (NEED[c]) return count >= NEED[c] || zoneOf(x, y) <= stage;
    if (c === '+') { var k = hedgeKey(x, y); return !!dead[k] || k < stage; }
    return false;
  }

  /* ── live state ───────────────────────────────────────────────────── */
  var S_: any = null;
  function fresh(stage) { return { k: 1, stage: stage || 0, lamps: HOMES[1].slice(0, stage ? 1 : 9).map(function (h) { return { x: h[0], y: h[1], held: false }; }), dead: {}, secret: false, well: 0, seen: {}, boot: true }; }
  function flag(n, v?) { return !NEU.save ? null : arguments.length === 1 ? NEU.save.flag(n) : NEU.save.flag(n, v); }
  function held() { for (var i = 0; i < S_.lamps.length; i++) if (S_.lamps[i].held) return S_.lamps[i]; return null; }
  function counts(x, y) {
    var n = 0, i, l;
    for (i = 0; i < S_.lamps.length; i++) { l = S_.lamps[i]; if (lights(l.x, l.y, reachOf(l.x, l.y, l.held), x, y)) n++; }
    return n;
  }
  function enterZone(k) {
    var h = held(), i;
    if (k > S_.k && k - 1 > S_.stage) { S_.stage = k - 1; flag('bramble_stage', S_.stage); if (k > 1) feel('large', 'rise'); }
    S_.k = k;
    S_.lamps = h ? [h] : [];
    if (k > S_.stage) for (i = 0; i < HOMES[k].length; i++) S_.lamps.push({ x: HOMES[k][i][0], y: HOMES[k][i][1], held: false });
    else if (!h && !S_.well && HOMES[k] && HOMES[k].length) S_.lamps.push({ x: HOMES[k][0][0], y: HOMES[k][0][1], held: false });
  }

  /* ── screen ───────────────────────────────────────────────────────── */
  var view = { ox: 0, oy: 0, S: 3 }, lastT = 0;
  function still() { return NEU.motion && NEU.motion.reduced ? NEU.motion.reduced() : false; }
  function feel(tier, sfx?) { if (NEU.juice) NEU.juice.hit(tier); if (sfx && NEU.sfx && NEU.sfx[sfx]) NEU.sfx[sfx](); }
  function puff(wx, wy, n, col) { if (NEU.juice && NEU.juice.burst) NEU.juice.burst(view.ox + wx * view.S, view.oy + wy * view.S, n, col, 70); }

  /* sprites are pooled: the engine detaches anything marked __glowPooled each frame and keeps it alive */
  var pool = [], used = 0;
  function put(root, tex, wx, wy, alpha?) {
    var s = pool[used];
    if (!s || s.destroyed) { s = pool[used] = new NEU.gfx.pixi.Sprite(tex); s.__glowPooled = true; }
    used++;
    s.texture = tex;
    s.position.set(Math.round(view.ox + wx * view.S), Math.round(view.oy + wy * view.S));
    s.scale.set(view.S);
    s.alpha = alpha == null ? 1 : alpha;
    root.addChild(s);
  }

  /* ── art ──────────────────────────────────────────────────────────── */
  var texes: any = {};
  function tex(key, w, h, fn) {
    var t = texes[key];
    if (t && !t.destroyed && t.source) return t;
    t = texes[key] = NEU.gfx.texture('brambles/' + key, function () {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var g = cv.getContext('2d');
      fn(function (x, y, ww, hh, c) { g.fillStyle = c; g.fillRect(x | 0, y | 0, ww, hh); });
      return cv;
    });
    t.source.scaleMode = 'nearest';
    return t;
  }
  function rnd(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function disc(R, cx, cy, rx, ry, c) {
    for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - y * y / ((ry + 0.5) * (ry + 0.5))))); R(cx - w, cy + y, w * 2 + 1, 1, c); }
  }
  var SKIN: any = {
    '*': { dark: '#0b0710', back: '#34263e', mid: '#554064', lit: '#9c86b4', tip: '#cfc2e4', knot: '#a02030', n: 6, h: 17, w: 2 },
    '%': { dark: '#0d0a11', back: '#37323f', mid: '#4a4456', lit: '#7e768c', tip: '#b0a89c', knot: '#8a63d8', n: 7, h: 25, w: 3 },
    '&': { dark: '#0d0a11', back: '#433d49', mid: '#564e60', lit: '#928a9e', tip: '#d8ccb4', knot: '#b892ff', n: 8, h: 28, w: 3 },
    '+': { dark: '#0a0305', back: '#250b11', mid: '#45141c', lit: '#7c2c36', tip: '#b8969e', knot: '#d8303c', n: 8, h: 22, w: 3 }
  };
  /* one clump of arching canes: stage 0 stands, stage 3 lies withdrawn at the root */
  function thornTex(c, v, stage) {
    var p = SKIN[c];
    return tex('t' + c.charCodeAt(0) + '-' + v + '-' + stage, 30, 40, function (R) {
      var seed = c.charCodeAt(0) + v * 17, i, j, k = stage / 3, n = Math.max(2, p.n - stage), bx = 15, by = 37;
      disc(R, bx, by, 11 - stage * 2, 2, 'rgba(0,0,0,0.5)');
      for (i = 0; i < n; i++) {
        var side = (i + v) % 2 ? 1 : -1, x0 = bx - side * (2 + rnd(seed + i) * 7), tall = p.h * (0.4 + rnd(seed + i + 40) * 0.6) * (1 - k * 0.8);
        var span = side * (8 + rnd(seed + i + 80) * 11) * (1 - k * 0.45), body = i < n / 2 ? p.back : p.mid, edge = i < n / 2 ? p.mid : p.lit;
        var pts = [];
        for (j = 0; j <= 34; j++) {
          var t = j / 34, x = x0 + span * t, y = by - tall * Math.sin(t * (2.2 + rnd(i + seed) * 0.6)) + Math.sin(t * 9 + i) * 1.2;
          pts.push([Math.max(1, Math.min(27, Math.round(x))), Math.round(Math.min(by, y)), t < 0.6 ? p.w : t < 0.85 ? p.w - 1 : 1]);
        }
        pts.forEach(function (q) { var wd = Math.max(1, q[2]); R(q[0] - 1, q[1] - 1, wd + 2, wd + 2, p.dark); });
        pts.forEach(function (q) { var wd = Math.max(1, q[2]); R(q[0], q[1], wd, wd, body); R(q[0], q[1], wd > 1 ? wd - 1 : 1, 1, edge); });
        for (j = 3; j < 34; j += 5) {
          var q = pts[j], s = (j / 5 | 0) % 2 ? 1 : -1;
          R(q[0] + (s > 0 ? q[2] : -1), q[1] + s, 1, 1, edge); R(q[0] + (s > 0 ? q[2] + 1 : -2), q[1] + s * 2, 1, 1, p.tip);
        }
        if (stage < 2 && rnd(seed + i + 200) > 0.66) { var m = pts[12 + (i * 5 % 14)]; R(m[0] - 1, m[1], 4, 4, p.dark); R(m[0], m[1] + 1, 2, 2, p.knot); R(m[0], m[1] + 1, 1, 1, p.tip); }
      }
    });
  }
  function matTex(v) {
    return tex('mat' + v, 16, 16, function (R) {
      var i, x, y;
      for (i = 0; i < 11; i++) {
        x = rnd(v * 31 + i) * 14; y = rnd(v * 37 + i + 5) * 14;
        for (var j = 0; j < 6; j++) R(x + j * (i % 2 ? 1 : -1), y + (j >> 1), 2, 1, i % 3 ? 'rgba(14,8,18,0.75)' : 'rgba(52,36,58,0.7)');
      }
    });
  }
  function lanternTex(f) {
    return tex('lamp' + f, 14, 20, function (R) {
      disc(R, 7, 18, 6, 1, 'rgba(0,0,0,0.5)');
      R(5, 0, 4, 1, '#8b8494'); R(4, 1, 1, 2, '#8b8494'); R(9, 1, 1, 2, '#5a5464');
      R(3, 3, 8, 2, '#16121c'); R(4, 3, 6, 1, '#6d6678'); R(2, 5, 10, 1, '#16121c');
      R(3, 6, 8, 9, '#16121c'); R(4, 6, 6, 9, '#c4641c'); R(5, 7, 4, 7, '#ef9a30');
      R(6, 8 + (f & 1), 2, 6 - (f & 1), '#ffd86a'); R(6 + (f >> 1), 10, 1, 3, '#fff6d0');
      R(4, 6, 1, 9, '#3a3444'); R(9, 6, 1, 9, '#3a3444'); R(3, 10, 8, 1, '#16121c');
      R(2, 15, 10, 2, '#16121c'); R(3, 15, 8, 1, '#6d6678'); R(4, 17, 2, 2, '#2a2632'); R(8, 17, 2, 2, '#2a2632');
    });
  }
  function handTex(f) {
    return tex('hand' + f, 8, 11, function (R) {
      R(3, 0, 2, 2, '#8b8494'); R(1, 2, 6, 1, '#16121c'); R(2, 2, 4, 1, '#6d6678'); R(1, 3, 6, 6, '#16121c');
      R(2, 3, 4, 6, '#ef9a30'); R(3, 4 + f % 2, 2, 4 - f % 2, '#ffe080'); R(1, 9, 6, 1, '#6d6678'); R(2, 10, 4, 1, '#16121c');
    });
  }
  function moteTex(warm) { return tex('mote' + warm, 2, 2, function (R) { R(0, 0, 2, 2, warm ? '#ffc56a' : '#6a5a90'); R(0, 0, 1, 1, warm ? '#fff0c8' : '#a890e0'); }); }
  function heartTex(f, dead) {
    return tex('heart' + f + dead, 34, 32, function (R) {
      var i, j, x, y, o = '#0c0407', root = dead ? '#2c262c' : '#3a0e16', vein = dead ? '#4a424a' : '#8c1824';
      disc(R, 17, 29, 15, 2, 'rgba(0,0,0,0.55)');
      for (j = 0; j < 6; j++) {   /* roots that run out of it along the ground and up */
        var a = [-1, -0.55, -0.15, 0.15, 0.55, 1][j];
        for (i = 0; i < 18; i++) { x = 17 + a * i + Math.sin(i * 0.6 + j) * 1.5; y = 22 + (j === 2 || j === 3 ? -i * 1.1 : Math.min(7, i * 0.6) - Math.sin(i * 0.3) * 4); R(x - 1, y - 1, 4, 4, o); R(x, y, i < 9 ? 3 : 2, 2, root); if (i < 11 && i % 3 === 0) R(x, y, 1, 1, vein); }
      }
      var r = dead ? 0 : f;
      disc(R, 13, 17, 5 + r, 5 + r, o); disc(R, 21, 17, 5 + r, 5 + r, o); disc(R, 17, 21, 6 + r, 6, o);
      disc(R, 13, 17, 4 + r, 4 + r, dead ? '#3a3238' : '#6a101c'); disc(R, 21, 17, 4 + r, 4 + r, dead ? '#332c32' : '#5a0c18'); disc(R, 17, 21, 5 + r, 5, dead ? '#3a3238' : '#6a101c');
      if (!dead) { disc(R, 15, 18, 3, 3, '#b0202c'); disc(R, 14, 16, 1, 1, '#f06068'); R(13, 15, 1, 1, '#ffd0c8'); R(18, 13, 1, 9, '#2a060c'); R(19, 19, 3, 1, '#2a060c'); }
      else { R(17, 13, 1, 12, o); R(12, 18, 5, 1, o); }
    });
  }
  function archTex() {
    return tex('arch', 28, 26, function (R) {
      var i, x, y;
      for (i = 0; i <= 40; i++) {
        var a = Math.PI * i / 40; x = 14 - Math.cos(a) * 11; y = 23 - Math.sin(a) * 15;
        R(x - 3, y - 3, 6, 6, '#120c0e');
      }
      for (i = 0; i <= 40; i++) {
        a = Math.PI * i / 40; x = 14 - Math.cos(a) * 11; y = 23 - Math.sin(a) * 15;
        R(x - 2, y - 2, 4, 4, '#3d2c2a'); R(x - 2, y - 2, 2, 1, '#6e5650');
        if (i % 7 === 3) { R(x - 1, y + 2, 1, 4 + (i % 3) * 2, '#2a1e1e'); R(x, y - 4, 2, 2, '#4a6a48'); }
      }
      R(1, 22, 6, 3, '#2a1e1e'); R(21, 22, 6, 3, '#2a1e1e');
    });
  }
  function stakeTex(f) {
    return tex('stake' + f, 8, 22, function (R) {
      disc(R, 4, 20, 3, 1, 'rgba(0,0,0,0.5)');
      R(3, 9, 2, 11, '#2a1e1c'); R(3, 9, 1, 11, '#54403a'); R(1, 8, 6, 2, '#6d6678');
      R(3, 4, 2, 4, '#d8d0bc'); R(3, 1 + f, 2, 3 - f, '#ffb347'); R(3, 2 + f, 1, 1, '#fff2c4');
    });
  }
  function stumpTex() {
    return tex('stump', 40, 36, function (R) {
      var i, y, w, o = '#08050a';
      disc(R, 20, 31, 19, 3, 'rgba(0,0,0,0.6)');
      for (y = 9; y < 32; y++) {   /* a trunk that flares into roots, never straight */
        w = 9 + (y > 24 ? Math.pow(y - 24, 1.6) * 0.55 : 0) + Math.round(Math.sin(y * 0.9) * 1.1);
        R(20 - w - 1, y, w * 2 + 3, 1, o); R(20 - w, y, w * 2 + 1, 1, '#2a1d22'); R(20 - w, y, 3, 1, '#4a363a'); R(20 + w - 3, y, 4, 1, '#160f14');
      }
      for (i = 0; i < 6; i++) for (y = 13 + (i % 3) * 2; y < 30; y++) R(13 + i * 3 + Math.round(Math.sin(y * 0.35 + i * 2) * 1.4), y, 1, 1, i % 2 ? '#120a10' : '#3c2c30');
      for (i = 0; i < 4; i++) { R(2 + i * 11 + (i % 2) * 2, 30 + (i % 2), 6, 3, o); R(3 + i * 11 + (i % 2) * 2, 30 + (i % 2), 4, 1, '#3c2c30'); }
      var jag = [6, 3, 8, 7, 1, 9, 8, 5, 9, 2, 8, 6, 9, 4];
      for (i = 0; i < jag.length; i++) { R(10 + i * 1.5, jag[i], 2, 12 - jag[i], o); R(10 + i * 1.5, jag[i] + 1, 1, 10 - jag[i], '#5a4248'); }
      disc(R, 20, 12, 8, 4, '#4a2e62'); disc(R, 20, 12, 7, 3, '#010002');
      R(9, 24, 4, 3, '#2c4434'); R(27, 27, 5, 2, '#2c4434'); R(16, 11, 2, 1, '#8a63d8');
    });
  }
  function graveTex() {
    return tex('grave', 18, 24, function (R) {
      disc(R, 9, 21, 8, 2, 'rgba(0,0,0,0.5)');
      R(3, 6, 12, 16, '#141018'); R(5, 3, 8, 3, '#141018'); R(4, 6, 10, 15, '#6a6478'); R(6, 4, 6, 2, '#6a6478'); R(4, 6, 2, 15, '#948ea4'); R(12, 7, 2, 14, '#4a4458');
      R(8, 8, 2, 8, '#2a2632'); R(6, 10, 6, 2, '#2a2632'); R(3, 19, 4, 3, '#3a5a40'); R(12, 20, 4, 2, '#3a5a40');
    });
  }
  function wellTex(moon, f) {
    return tex('well' + moon + f, 40, 44, function (R) {
      var i;
      disc(R, 20, 38, 19, 4, 'rgba(0,0,0,0.55)');
      R(3, 22, 34, 16, '#141018'); R(4, 23, 32, 14, '#5c5668');
      for (i = 0; i < 12; i++) R(4 + (i * 11) % 30, 24 + (i % 4) * 4, 1, 4, '#2e2a38');
      for (i = 0; i < 4; i++) R(4, 26 + i * 4, 32, 1, '#2e2a38');
      disc(R, 20, 22, 18, 7, '#141018'); disc(R, 20, 22, 17, 6, '#8a8498'); disc(R, 20, 23, 13, 4, '#07060c');
      if (moon) { disc(R, 20, 23, 5 + f, 2, '#e8ecff'); R(13 + f * 2, 25, 4, 1, '#9fb0e8'); R(24 - f, 21, 5, 1, '#9fb0e8'); }
      else R(17 + f, 23, 5, 1, '#2c3050');
      R(5, 3, 2, 20, '#2a1e1c'); R(33, 3, 2, 20, '#2a1e1c'); R(5, 3, 30, 2, '#3d2c2a'); R(19, 5, 1, 9, '#6d6678'); R(17, 13, 5, 4, '#2a2632');
      R(4, 34, 6, 3, '#3a5a40');
    });
  }
  function moonTex() {
    return tex('moon', 40, 40, function (R) { disc(R, 20, 20, 17, 17, 'rgba(159,184,255,0.16)'); disc(R, 20, 20, 11, 11, '#cfd8ff'); disc(R, 18, 18, 8, 8, '#eef0ff'); disc(R, 23, 24, 2, 2, '#a8b0dc'); disc(R, 15, 16, 2, 1, '#b8c0e8'); });
  }
  var CLOAK = [['#2a2036', '#453458', '#6a5284'], ['#301418', '#56222a', '#7c3440'], ['#14242a', '#22424a', '#356068'], ['#262428', '#44414a', '#66626e']];
  function folkTex(v, f) {
    return tex('folk' + v + f, 18, 25, function (R) {
      var p = CLOAK[v % 4], o = '#0a070d', y = f, i, w;
      disc(R, 9, 23, 7, 1, 'rgba(0,0,0,0.5)');
      for (i = y; i < 22; i++) {   /* hood, shoulders, a skirt that widens and frays */
        w = i < 2 ? 3 : i < 9 ? 5 : i < 11 ? 4 : Math.min(8, 4 + ((i - 9) >> 2) + 1);
        R(9 - w - 1, i + 1, w * 2 + 2, 1, o); R(9 - w, i + 1, w * 2, 1, p[1]); R(9 - w, i + 1, 2, 1, p[2]); R(9 + w - 2, i + 1, 2, 1, p[0]);
      }
      R(3, 23, 3, 1, o); R(8, 23, 3, 1, o); R(13, 23, 2, 1, o);
      R(8, 12 + y, 1, 10 - y, p[0]); R(11, 15, 1, 7, p[0]); R(5, 14 + y, 1, 5, p[2]);
      R(6, 4 + y, 6, 6, o); R(7, 3 + y, 4, 1, o); R(7, 7 + y, 1, 1, '#ede7de'); R(10, 7 + y, 1, 1, '#ede7de');
      R(6, 11 + y, 6, 1, p[0]);
      if (v === 1) { R(1, 8, 1, 16, '#54403a'); R(0, 6, 3, 2, '#ffb347'); R(1, 5, 1, 1, '#fff2c4'); }
      if (v === 2) { R(5, 1 + y, 8, 1, p[2]); R(3, 3 + y, 2, 2, p[0]); }
      if (v === 3) { R(7, 10 + y, 4, 4, '#b8b0a0'); R(8, 14 + y, 2, 3, '#8a8478'); }
    });
  }

  /* ── the entities ─────────────────────────────────────────────────── */
  var live: any = { ents: null, lamps: [], held: null };
  function none() { return false; }
  function frame(d, e) { view.S = d.S; view.ox = d.sx - (e.x + 0.5) * T * d.S; view.oy = d.sy - (e.y + 1) * T * d.S; }
  function kind(t, def) { def.draw = def.draw || function () {}; def.width = def.width || function () { return 0; }; def.interactive = def.interactive || none; KK.kind(t, def); }

  var FOLK: any = {
    '1': ['they are not afraid of it.', "they're polite. they make room."],
    '2': ['two roots grown around a door', 'that was never built. mind your head.'],
    '3': ['a watchtower with no ladder', 'and one lit window. not from here.'],
    '4': ['that stump was a lamp-lighter.', "it hasn't stopped drinking."],
    '5': ['one flame is an opinion.', 'the old ones want three.'],
    '6': ['a dry well, reflecting a moon', 'that is not overhead.']
  };

  function populate(list) {
    var i, c, k;
    for (i = 0; i < CELLS.length; i++) {
      c = CELLS[i]; k = zoneOf(c.x, c.y);
      var solid: any = { t: 'bsolid', x: c.x, y: c.y, c: c.c, solid: true };
      list.push(solid);
      if (c.c === 'r') list.push({ t: 'bprop', v: 'arch', x: c.x, y: c.y });
      if (c.c === '=') list.push({ t: 'bprop', v: 'stake', x: c.x, y: c.y });
      if (c.c === 'S') list.push({ t: 'bprop', v: 'stump', x: c.x, y: c.y });
      if (c.c === 'G') list.push({ t: 'bgrave', x: c.x, y: c.y });
      if (c.c === 'H') list.push({ t: 'bheart', x: c.x, y: c.y, k: k });
      if (c.c === 'N') list.push({ t: 'bfolk', x: c.x, y: c.y, k: k });
    }
    var wx = AT[6][0] + 8, wy = AT[6][1] + 9;
    list.push({ t: 'bwell', x: wx, y: wy }, { t: 'bprop', v: 'well', x: wx + 0.5, y: wy });
    list.push({ t: 'bwell', x: wx + 1, y: wy });
    for (i = 1; i <= 6; i++) list.push({ t: 'bmoon', x: AT[i][0] + 8, y: AT[i][1] + 9 });
    for (i = 0; i < H; i++) list.push({ t: 'brow', x: 0, y: i, roomSpan: true, row: THORNS.filter(function (t) { return t.y === i; }) });
    live.lamps = [];
    for (i = 0; i < 3; i++) { var lamp = { t: 'blamp', x: 0, y: 0, i: i, dead: true }; list.push(lamp); live.lamps.push(lamp); }
    live.held = { t: 'bheld', x: 0, y: 0, roomSpan: true, dead: true };
    list.push(live.held);
    live.solids = list.filter(function (e) { return e.t === 'bsolid'; });
  }

  /* the one clock: runs first each frame (a floor entity), moves the light, decides what is solid */
  function tick(api, now) {
    var dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
    var p = api.player, cx = Math.floor(p.x / T), cy = Math.floor((p.y - 1) / T), z = zoneOf(cx, cy), h, i, l, t;
    if (z && z !== S_.k) enterZone(z);
    if (z && S_.boot) { S_.boot = false; if (z > 1 && !S_.well && !held()) S_.lamps.push({ x: cx, y: cy, held: true }); }
    h = held();
    if (h) { h.x = cx; h.y = cy; }
    live.held.dead = !h;
    if (h) { live.held.x = p.x / T - 0.5; live.held.y = p.y / T - 1 + (p.face === 'up' ? -0.02 : 0.02); }
    for (i = 0; i < 3; i++) {
      l = S_.lamps[i]; var e = live.lamps[i];
      e.dead = !l || l.held;
      if (!e.dead) { e.x = l.x; e.y = l.y; }
    }
    /* thorns */
    var opened = 0, closed = 0, feet = [Math.floor((p.x - 5) / T), Math.floor((p.x + 4.9) / T), Math.floor((p.y - 8) / T), cy];
    for (i = 0; i < THORNS.length; i++) {
      t = THORNS[i];
      var near = false, n = 0, best = 9, j;
      for (j = 0; j < S_.lamps.length; j++) {
        l = S_.lamps[j]; var dist = Math.hypot(t.x - l.x, t.y - l.y), r = reachOf(l.x, l.y, l.held);
        if (dist <= r + 1.5 && sight(l.x, l.y, t.x, t.y)) { if (dist <= r + 0.001) { n++; if (dist < best) best = dist; } else near = true; }
      }
      var under = t.x >= feet[0] && t.x <= feet[1] && t.y >= feet[2] && t.y <= feet[3] && t.open;
      var open = under || passable(t.x, t.y, !!h, n, S_.dead, S_.stage) || (S_.well > 0 && now - S_.well > Math.hypot(t.x - 8, t.y - 29) * 60);
      t.n = n; t.near = near || (n > 0 && !open);
      if (open !== t.open) { t.open = open; t.delay = still() ? 0 : Math.min(0.3, (best < 9 ? best : 1) * 0.06); if (open) opened++; else closed++; }
      if (t.delay > 0) t.delay -= dt;
      else {
        var goal = open ? 1 : n > 0 ? 0.34 : 0, was = t.s;
        t.s = t.s < goal ? Math.min(goal, t.s + dt * 4.5) : Math.max(goal, t.s - dt * 2.6);
        if (was < 0.5 && t.s >= 0.5 && !still() && rnd(t.x * 7 + t.y) > 0.6) puff(t.x * T + 8, t.y * T + 6, 3, '#6a5284');
      }
    }
    if (opened > 2 && now - (live.rustle || 0) > 160) { live.rustle = now; if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick(); }
    /* solidity */
    for (i = 0; i < live.solids.length; i++) {
      e = live.solids[i];
      if (e.c === '=') e.solid = !h && S_.stage < 5;
      else if (e.c === 'r') e.solid = !!h && zoneOf(e.x, e.y) > S_.stage;
      else if (NEED[e.c] || e.c === '+') e.solid = true;
    }
    for (i = 0; i < THORNS.length; i++) { t = THORNS[i]; t.ent = t.ent && t.ent.list === live.ents ? t.ent : null; }
    for (i = 0; i < live.solids.length; i++) { e = live.solids[i]; if (e.th) e.solid = !e.th.open; }
    /* a crawl or a threshold that just refused you says why, once per bump */
    var f = p.face === 'left' ? [-1, 0] : p.face === 'right' ? [1, 0] : p.face === 'up' ? [0, -1] : [0, 1];
    var ahead = ch(Math.floor((p.x + f[0] * 9) / T), Math.floor((p.y - 4 + f[1] * 9) / T));
    var why = ahead === 'r' && h && z > S_.stage ? 'the lantern will not fit.' : ahead === '=' && !h && S_.stage < 5 ? 'not without the light.' : '';
    if (why && why !== live.why) { note(why); if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked(); }
    live.why = why;
    if (z !== live.sinceK) { live.sinceK = z; live.since = now; }
    stuck(z && z > S_.stage && !S_.well && now - live.since > 20000 ? keyName('r') + ' returns this clearing\'s lanterns' : '');
  }
  /* its own line, so refusals do not wipe it; it empties itself when the room stops ticking */
  var rl: any = null, rlT: any = 0;
  function stuck(text) {
    if (!rl) {
      if (!text) return;
      rl = document.createElement('div');
      rl.id = 'brambleR';
      rl.style.cssText = 'position:fixed;right:16px;bottom:40px;z-index:99990;pointer-events:none;font:16px "Pixelify Sans",monospace;font-variant-ligatures:none;color:#EDE7DE;background:#08080B;border:1px solid #2a2a35;padding:3px 8px';
      document.body.appendChild(rl);
    }
    rl.textContent = text; rl.hidden = !text;
    clearTimeout(rlT);
    rlT = setTimeout(function () { rl.hidden = true; }, 300);
  }

  /* the small line at the bottom: keys, and refusals */
  var line: any = null, lineT: any = 0;
  function note(text, ms?) {
    if (!line) {
      line = document.createElement('div');
      line.id = 'brambleNote';
      line.style.cssText = 'position:fixed;left:0;right:0;bottom:6%;text-align:center;z-index:99990;pointer-events:none;font:16px "Pixelify Sans",monospace;color:#EDE7DE;text-shadow:2px 2px 0 #08080B,-2px 2px 0 #08080B,2px -2px 0 #08080B,-2px -2px 0 #08080B';
      document.body.appendChild(line);
    }
    line.textContent = text;
    clearTimeout(lineT);
    lineT = setTimeout(function () { if (line) line.textContent = ''; }, ms || 2200);
  }
  function keyName(k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; }

  kind('bdirector', {
    floor: true,
    drawPixi: function (root, e, d) {
      var list = d.api.ents(), now = performance.now(), i, t, l, j;
      if (!S_) S_ = fresh(flag('bramble_stage') || 0); 
      /* only a loaded save: every frame would overwrite the well's own clock and skip the whole payoff */
      if (!S_.well && flag('bramble_well')) { S_.well = -1e9; S_.dead[6] = true; S_.lamps = []; }
      if (live.ents !== list) {
        live.ents = list; populate(list);
        var bySpot: any = {};
        THORNS.forEach(function (q) { bySpot[q.x + ',' + q.y] = q; q.s = 0; q.open = false; });
        live.solids.forEach(function (q) { q.th = bySpot[q.x + ',' + q.y] || null; });
      }
      tick(d.api, now);
      used = 0;
      frame(d, e);
      for (i = 0; i < THORNS.length; i++) { t = THORNS[i]; put(root, matTex((t.x * 3 + t.y) % 4), t.x * T, t.y * T, 1 - t.s * 0.45); }
      /* the pool: slow rings, gold when a flame stands on its edge */
      var gold = false;
      for (j = 0; j < S_.lamps.length; j++) if (!S_.lamps[j].held && reachOf(S_.lamps[j].x, S_.lamps[j].y, false) === THROWN) gold = true;
      for (i = 0; i < POOL.length; i++) {
        var ph = still() ? 0 : Math.floor(now / (gold ? 160 : 420) + i * 5);
        for (j = 0; j < (gold ? 4 : 2); j++) put(root, moteTex(gold ? 1 : 0), POOL[i][0] * T + 2 + ((ph * 5 + j * 7) % 12), POOL[i][1] * T + 3 + ((ph * 3 + j * 4) % 10), gold ? 0.9 : 0.55);
      }
      /* the stump's mouth: flecks falling inward mark how far it drinks */
      for (i = 0; i < STUMPS.length; i++) for (j = 0; j < 26; j++) {
        var k = still() ? 0.5 : ((now / 2600 + j * 0.377) % 1), a = j * 0.2417, rr = STUMP * T * (1 - k * 0.55);
        put(root, moteTex(0), STUMPS[i][0] * T + 8 + Math.cos(a * 6.283 / 6.283 * 26 / 1) * rr, STUMPS[i][1] * T + 8 + Math.sin(a * 26) * rr, 0.35 + k * 0.5);
      }
      if (S_.well) for (i = 0; i < THORNS.length; i += 2) {
        t = THORNS[i];
        var age = (now - S_.well) / 1000 - Math.hypot(t.x - 8, t.y - 29) * 0.06;
        if (age < 0) continue;
        var up = still() ? 0.4 : (age * 0.22 + rnd(i)) % 1;
        put(root, moteTex(i % 3 ? 0 : 1), t.x * T + 8 + Math.sin(up * 6 + i) * 4, t.y * T + 10 - up * 30, Math.min(1, age) * (1 - up));
      }
      /* the rim of every flame: exactly as far as it reaches, and no further */
      for (i = 0; i < S_.lamps.length; i++) {
        l = S_.lamps[i];
        if (l.held) continue;
        var r = reachOf(l.x, l.y, false), N = Math.round(r * 15), spin = still() ? 0 : now / 9000;
        for (j = 0; j < N; j++) {
          var an = j / N * 6.2832 + spin, x = l.x + Math.cos(an) * r, y = l.y + Math.sin(an) * r;
          if (sight(l.x, l.y, Math.round(x), Math.round(y)) && ch(Math.round(x), Math.round(y)) !== '#') put(root, moteTex(1), x * T + 7, y * T + 7, 0.75);
        }
      }
    }
  });
  kind('bsolid', { hidden: true });
  /* a high moon over each clearing, so the canes read against the ground */
  kind('bmoon', { reach: function () { return 170; }, light: function () { return { r: 118, col: '#AEB8F0', glow: 0.03, a: 0.26 }; } });
  kind('brow', {
    drawPixi: function (root, e, d) {
      frame(d, e);
      var i, t, now = performance.now(), row = e.row;
      for (i = 0; i < row.length; i++) {
        t = row[i];
        var stage = Math.min(3, Math.round(t.s * 3)), v = (t.x * 5 + t.y * 11) % 4;
        /* thorns at the edge of the light never quite hold still */
        var jit = still() || !t.near || t.open ? 0 : [0, 1, 0, -1, 0, 0][(Math.floor(now / 110) + t.x * 3 + t.y) % 6];
        put(root, thornTex(t.c, v, stage), t.x * T - 7 + jit + (v - 1), (t.y + 1) * T - 38 + (v % 2) * 2, 1 - t.s * 0.45);
        /* old wood shows how many flames it has, and how many it wants */
        if ((t.c === '%' || t.c === '&') && !t.open && (t.x % 2 === 1 || t.k === 6)) {
          var need = NEED[t.c], j;
          for (j = 0; j < need; j++) put(root, pipTex(j < t.n), t.x * T + 8 - need * 4 + j * 8, t.y * T - 20 + (still() ? 0 : Math.sin(now / 500 + j) > 0 ? 1 : 0));
        }
      }
    }
  });
  function pipTex(on) {
    return tex('pip' + on, 7, 9, function (R) {
      R(2, 0, 3, 9, '#0a070d'); R(1, 2, 5, 6, '#0a070d'); R(0, 4, 7, 3, '#0a070d');
      if (on) { R(3, 1, 1, 2, '#ffb347'); R(2, 3, 3, 4, '#ffb347'); R(1, 4, 5, 2, '#ffb347'); R(3, 4, 1, 3, '#fff2c4'); }
      else { R(3, 2, 1, 1, '#8a8598'); R(2, 4, 1, 2, '#8a8598'); R(4, 4, 1, 2, '#8a8598'); R(3, 6, 1, 1, '#8a8598'); }
    });
  }
  kind('bprop', {
    light: function (e) {
      if (!S_ || !S_.well || e.v !== 'well') return null;
      var up = Math.min(1, (performance.now() - S_.well) / 3500);
      return { r: 30 + up * 130, col: '#9FB8FF', glow: 0.14, a: 0.9, dy: -20 };
    },
    drawPixi: function (root, e, d) {
      frame(d, e);
      var x = e.x * T, y = (e.y + 1) * T, now = performance.now(), f = still() ? 0 : Math.floor(now / 140 + e.x) % 2;
      if (e.v === 'arch') put(root, archTex(), x - 6, y - 22);
      else if (e.v === 'stake') {
        var vert = ch(e.x, e.y - 1) === '#';   /* a gate in a side wall gets its candles north and south */
        put(root, stakeTex(f), vert ? x - 3 : x - 5, vert ? y - 32 : y - 22);
        put(root, stakeTex(1 - f), vert ? x + 11 : x + 13, vert ? y - 14 : y - 22);
      } else if (e.v === 'stump') put(root, stumpTex(), x - 12, y - 32);
      else if (e.v === 'well') {
        var lit = S_.well ? 1 : 0;
        put(root, wellTex(lit, still() ? 0 : Math.floor(now / 600) % 2), x - 12, y - 40);
        if (lit) {
          var up = Math.min(1, (now - S_.well) / 3500);
          put(root, moonTex(), x - 12, y - 50 - up * 56, up);
          put(root, lanternTex(f), x + 24, y - 34);
        }
      }
    }
  });
  kind('blamp', {
    interactive: function () { return !held(); },
    fire: function (e) { take(e.i); },
    drawPixi: function (root, e, d) {
      frame(d, e);
      var f = still() ? 0 : Math.floor(performance.now() / 120 + e.i) % 3;
      put(root, lanternTex(f), e.x * T + 1, e.y * T - 6);
    },
    light: function (e) { var l = S_ && S_.lamps[e.i]; return l && !l.held ? { r: reachOf(l.x, l.y, false) * T * 0.92, col: '#FFB45A', glow: 0.3, flicker: true, a: 1.05 } : null; },
    width: function () { return 9; }
  });
  kind('bheld', {
    drawPixi: function (root, e, d) {
      frame(d, e);
      var p = d.api.player, f = still() ? 0 : Math.floor(performance.now() / 120) % 3, off = p.face === 'left' ? -11 : p.face === 'up' ? 3 : p.face === 'down' ? -10 : 4;
      put(root, handTex(f), p.x + off, p.y - 14);
    },
    light: function () { return held() ? { r: HELD * T * 1.25, col: '#FFB45A', glow: 0.22, flicker: true, a: 0.9 } : null; }
  });
  kind('bfolk', {
    interactive: function () { return true; },
    fire: function (e, sys) { sys.say(FOLK[e.k], 'narr'); feel('tick'); },
    drawPixi: function (root, e, d) {
      frame(d, e);
      put(root, folkTex(e.k % 4, still() ? 0 : Math.floor(performance.now() / 700 + e.k) % 2), e.x * T - 1, (e.y + 1) * T - 24);
    },
    width: function () { return 11; }
  });
  kind('bheart', {
    interactive: function (e) { return !!S_ && !S_.dead[e.k] && e.k > S_.stage; },
    fire: function (e) {
      S_.dead[e.k] = true;
      feel('large', 'stinger');
      puff(e.x * T + 8, e.y * T + 8, 22, '#c02a36');
      note('something far off lets go.');
    },
    drawPixi: function (root, e, d) {
      frame(d, e);
      var dead = !!S_.dead[e.k] || e.k <= S_.stage, f = still() || dead ? 0 : (performance.now() % 1100 < 160 ? 1 : 0);
      put(root, heartTex(f, dead ? 1 : 0), e.x * T - 9, (e.y + 1) * T - 30);
    },
    width: function () { return 12; }
  });
  kind('bgrave', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (!S_.secret) { S_.secret = true; flag('bramble_secret', 1); feel('medium', 'rise'); puff(e.x * T + 8, e.y * T, 14, '#B892FF'); }
      sys.say(['"i carried it this far."', '"take it the rest of the way."'], 'narr');
    },
    drawPixi: function (root, e, d) { frame(d, e); put(root, graveTex(), e.x * T - 1, (e.y + 1) * T - 23); },
    width: function () { return 12; }
  });
  kind('bwell', {
    interactive: function () { return !!S_ && !S_.well && !!held(); },
    fire: function () {
      var h = held();
      if (!h) return;
      S_.lamps = []; S_.dead[6] = true; S_.well = performance.now(); S_.stage = 6; flag('bramble_stage', 6); flag('bramble_well', 1);
      feel('huge', 'stinger');
      for (var i = 0; i < 8; i++) puff((AT[6][0] + 9) * T + Math.cos(i) * 30, (AT[6][1] + 9) * T + Math.sin(i) * 18, 8, i % 2 ? '#cfd8ff' : '#B892FF');
      note('every thorn in the wood lies down.', 5000);
    },
    hidden: true
  });

  /* ── hands ────────────────────────────────────────────────────────── */
  function take(i) {
    var l = S_.lamps[i];
    if (!l || held()) return;
    l.held = true;
    feel('small', 'snap');
    puff(l.x * T + 8, l.y * T + 4, 6, '#ffc56a');
    if (!S_.seen.take) { S_.seen.take = true; note(keyName('z') + ' sets it down  ·  R returns the lanterns', 5000); }
  }
  function setDown() {
    var h = held(), p = E.api.player, x = Math.floor(p.x / T), y = Math.floor((p.y - 1) / T), c = ch(x, y);
    if (!h) return;
    if (c === 'r' || c === '=' || S_.lamps.some(function (l) { return !l.held && l.x === x && l.y === y; })) { if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked(); return; }
    h.x = x; h.y = y; h.held = false;
    var r = reachOf(x, y, false);
    feel(r === THROWN ? 'large' : 'medium', r === DRUNK ? 'whoosh' : 'snap');
    puff(x * T + 8, y * T + 8, r === THROWN ? 26 : r === DRUNK ? 4 : 12, r === DRUNK ? '#6a5a90' : '#ffc56a');
    if (r === DRUNK) note('the stump drinks most of it.');
  }
  function restart() {
    var k = S_.k, carried = k > 1, i;
    if (k <= S_.stage) {
      if (!held() && !S_.well && HOMES[k] && HOMES[k].length) S_.lamps = [{ x: HOMES[k][0][0], y: HOMES[k][0][1], held: false }];
      E.warp(ROOM, 'c' + k); return;
    }
    delete S_.dead[k];
    S_.lamps = [];
    if (carried) S_.lamps.push({ x: ENTRY[k][0], y: ENTRY[k][1], held: true });
    for (i = 0; i < HOMES[k].length; i++) S_.lamps.push({ x: HOMES[k][i][0], y: HOMES[k][i][1], held: false });
    live.ents = null;
    E.warp(ROOM, 'c' + k);
    if (NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh();
  }
  function onKey(ev) {
    if (!S_ || !E.running || E.room !== ROOM) return;
    if (NEU.kernel && NEU.kernel.current() !== 'engine') return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = String(ev.key).toLowerCase();
    if (k === 'r') { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat && !(NEU.tboxOpen && NEU.tboxOpen())) restart(); return; }
    if (k === 'z' || k === 'e' || k === 'enter' || k === ' ') {
      if (ev.repeat || !held() || (NEU.tboxOpen && NEU.tboxOpen()) || document.getElementById('confirmExit')) return;
      if (NEU.juice && NEU.juice.paused) return;
      var near = E.nearest();
      if (near) return;   /* people, the heart, the well, and the door come first */
      ev.preventDefault(); ev.stopImmediatePropagation();
      setDown();
    }
  }
  if (window.addEventListener) window.addEventListener('keydown', onKey, true);

  /* ── the room ─────────────────────────────────────────────────────── */
  var PAINT: any = { '#': '#', ',': ',', '.': '.', w: 'w', P: 'w', r: 'L', '=': ',' };
  var spawns: any = { 'default': { x: 7, y: 2, face: 'down' }, from_forest_trail: { x: 7, y: 1, face: 'down' } };
  for (var k = 1; k <= 6; k++) spawns['c' + k] = { x: ENTRY[k][0], y: ENTRY[k][1], face: k === 1 || k === 4 ? 'down' : k >= 5 ? 'left' : 'right' };
  var def: any = {
    tileset: 'wex_woods',
    tiles: GRID.map(function (row) { return row.map(function (c) { return PAINT[c] || '.'; }).join(''); }).join('\n'),
    spawns: spawns,
    entities: [{ t: 'bdirector', x: 0, y: 0 }, { t: 'exit', x: 7, y: 0, to: 'a_woods', spawn: 'from_wex_woods_01', style: 'tunnel' }],
    onEnter: function () {
      var st = flag('bramble_stage') || 0;
      if (!S_ || def.__spawn === 'from_forest_trail' || def.__spawn === 'default') {
        S_ = fresh(st);
        if (flag('bramble_well')) { S_.well = -1e9; S_.dead[6] = true; S_.lamps = []; }
        if (flag('bramble_secret')) S_.secret = true;
        live.ents = null;
      }
      if (!S_.well && !S_.seen.take) note(keyName('z') + ' takes the lantern', 5000);
    }
  };
  [['dead', 3, 3], ['rock', 12, 3], ['stump', 3, 5], ['bush', 21, 7], ['rock', 34, 12], ['log', 42, 13], ['rock', 41, 5], ['dead', 53, 21], ['menhir', 44, 22],
    ['rock', 26, 28], ['menhir', 2, 28], ['menhir', 15, 31], ['bush', 4, 33], ['dead', 12, 35]].forEach(function (q) { def.entities.push({ t: 'woodsprop', v: q[0], x: q[1], y: q[2] }); });
  E.register(ROOM, def);
  /* every retired side room wakes an old save at the mouth of the wood */
  ['02', '03', '04', '06', '07', '08', '09', '11', '12', '13', '14', '16', '17', '18', '19', '21', '22', '23', '24'].map(function (n) { return 'wex_woods_' + n; })
    .concat('wex_root_cause', 'wex_watchtower', 'wex_glass_clearing').forEach(function (old) { if (E.alias) E.alias(old, ROOM); });

  /* ── proof: search over where the lanterns stand ──────────────────── */
  var GOAL: any = [null, [18, 9], [37, 9], [50, 19], [37, 24], [18, 29], null];
  function solve(k, opt?) {
    opt = opt || {};
    var cells = [], x, y, i, ox = AT[k][0], oy = AT[k][1];
    for (y = oy; y < oy + 19; y++) for (x = ox; x < ox + 18; x++) if ('#wPSHOGN'.indexOf(ch(x, y)) < 0) cells.push(y * W + x);
    var thorns = THORNS.filter(function (t) { return t.k === k && t.c !== '+'; });
    var litBy: any = {};
    function lit(at) {   /* the thorn cells a standing lantern at `at` reaches */
      var s = litBy[at];
      if (s) return s;
      var lx = at % W, ly = at / W | 0, r = reachOf(lx, ly, false), i;
      s = litBy[at] = {};
      for (i = 0; i < thorns.length; i++) if (lights(lx, ly, r, thorns[i].x, thorns[i].y)) s[thorns[i].y * W + thorns[i].x] = 1;
      return s;
    }
    /* two spots that light the same thorns are the same spot */
    var sigs: any = {}, spots: any = {};
    cells.forEach(function (at) {
      var c = ch(at % W, at / W | 0);
      if (c !== '.' && c !== ',') return;
      var sig = Object.keys(lit(at)).join();
      if ((sigs[sig] = (sigs[sig] || 0) + 1) <= 2) spots[at] = 1;
    });
    var homes = HOMES[k].slice(0, opt.homes == null ? 9 : opt.homes).map(function (h) { return h[1] * W + h[0]; });
    var carried = k > 1;
    function walk(st) {   /* flood from the player, the held flame travelling with them */
      var from: any = {}, q = [st.p], n = 0;
      from[st.p] = -1;
      while (n < q.length) {
        var at = q[n++], ax = at % W, ay = at / W | 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nx = ax + d[0], ny = ay + d[1], to = ny * W + nx;
          if (to in from) return;
          if (GOAL[k] && nx === GOAL[k][0] && ny === GOAL[k][1]) { if (st.h) { from[to] = at; q.push(to); } return; }
          if (zoneOf(nx, ny) !== k) return;
          var count = 0, i;
          for (i = 0; i < st.l.length; i++) if (lit(st.l[i])[to]) count++;
          if (st.h && lights(ax, ay, HELD, nx, ny)) count++;
          if (!passable(nx, ny, st.h, count, st.d ? { [k]: 1 } : {}, 0)) return;
          from[to] = at; q.push(to);
        });
      }
      return { from: from, list: q };
    }
    function besides(reach, cx, cy, diag) {
      var i, at;
      for (i = 0; i < reach.list.length; i++) {
        at = reach.list[i];
        var dx = Math.abs(at % W - cx), dy = Math.abs((at / W | 0) - cy);
        if (diag ? dx <= 1 && dy <= 1 : dx + dy === 1) return at;
      }
      return -1;
    }
    var start: any = { p: ENTRY[k][1] * W + ENTRY[k][0], h: carried, l: homes.slice().sort(), d: false, prev: null, act: null };
    var queue = [start], seen: any = {}, head = 0;
    while (head < queue.length && head < 60000) {
      var st = queue[head++], reach = walk(st), gx, gy;
      if (GOAL[k]) { var g = GOAL[k][1] * W + GOAL[k][0]; if (g in reach.from) return plan(st, { do: 'go', at: g, reach: reach }); }
      else if (st.h) { var w = besides(reach, AT[6][0] + 8, AT[6][1] + 9, false); if (w >= 0) return plan(st, { do: 'well', at: w, reach: reach }); }
      var next = [];
      if (HEARTS[k] && !st.d) {
        var hp = besides(reach, HEARTS[k][0], HEARTS[k][1], false);
        if (hp >= 0) next.push({ p: hp, h: st.h, l: st.l, d: true, act: { do: 'heart', at: hp, reach: reach } });
      }
      if (st.h) {
        if (!opt.noPlace) reach.list.forEach(function (at) {
          if (!spots[at] || st.l.indexOf(at) >= 0) return;
          next.push({ p: at, h: false, l: st.l.concat(at).sort(), d: st.d, act: { do: 'place', at: at, reach: reach } });
        });
      } else st.l.forEach(function (lamp) {
        var at = besides(reach, lamp % W, lamp / W | 0, true);
        if (at >= 0) next.push({ p: at, h: true, l: st.l.filter(function (q) { return q !== lamp; }), d: st.d, act: { do: 'take', at: at, lamp: lamp, reach: reach } });
      });
      for (i = 0; i < next.length; i++) {
        var s = next[i], rs = walk(s), min = 1e9, j;
        for (j = 0; j < rs.list.length; j++) if (rs.list[j] < min) min = rs.list[j];
        var key = s.l.join() + '|' + (s.h ? 1 : 0) + (s.d ? 1 : 0) + '|' + min;
        if (!seen[key]) { seen[key] = 1; (s as any).prev = st; queue.push(s as any); }
      }
    }
    return null;
    function plan(st, last) {
      var acts = [last];
      for (var s = st; s && s.act; s = s.prev) acts.unshift(s.act);
      return acts.map(function (a) {
        var path = [], at = a.at;
        while (at >= 0) { path.unshift([at % W, at / W | 0]); at = a.reach.from[at]; }
        return { do: a.do, x: a.at % W, y: a.at / W | 0, lamp: a.lamp == null ? null : [a.lamp % W, a.lamp / W | 0], path: path };
      });
    }
  }
  function proof() {
    var steps = [], lens = [], routes = [], k;
    for (k = 1; k <= 6; k++) {
      var p = solve(k);
      if (!p) return { ok: false, note: 'clearing ' + k + ' has no solution', routes: [] };
      steps.push(p.length); lens.push(p.reduce(function (n, a) { return n + a.path.length - 1; }, 0));
      routes.push(p);
    }
    for (k = 1; k <= 6; k++) if (solve(k, { noPlace: true })) return { ok: false, note: 'clearing ' + k + ' can be walked without ever setting a lantern down', routes: routes };
    if (solve(5, { homes: 1 }) || solve(6, { homes: 1 }) || solve(1, { homes: 1 })) return { ok: false, note: 'an old gate opens with two lanterns, or clearing 1 with one', routes: routes };
    return { ok: true, note: 'clearings 1-6 solvable from their R state; actions ' + steps.join('/') + ', steps ' + lens.join('/') + '; every clearing needs a set-down, both old gates need all three', routes: routes };
  }

  NEU.brambles = {
    proof: proof,
    plan: function (k) { return solve(k); },
    state: function () {
      var p = E.api.player;
      return { zone: S_ && S_.k, stage: S_ && S_.stage, px: Math.round(p.x), py: Math.round(p.y), cell: [Math.floor(p.x / T), Math.floor((p.y - 1) / T)],
        lamps: S_ && S_.lamps.map(function (l) { return [l.x, l.y, l.held ? 1 : 0]; }), dead: S_ && S_.dead, well: !!(S_ && S_.well), secret: !!(S_ && S_.secret), sprites: used };
    }
  };
})();
