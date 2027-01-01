/* elevator.js — dusty cabin after the mine. Buttons 0 and ?.
   Kernel scene "elevator". One 60 Hz frame per step. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  function dbgLog(k,m){try{var D=NEU.debugger||(NEU.settings&&NEU.settings.debug);if(D&&D.log)D.log(k,m);}catch(e){}}
  var STEP = 1 / 60;
  var W = 480, H = 270;
  var overlay, canvas, ctx, screen, live, reduced;
  var phase, y, yFrom, t, door, light, lightT, gear, piston, mountain, sent;
  var sirenOn, dust, actx, sirenOsc, sirenGain;
  var mountainFrame, mountainOpened;
  var clock, needle, keyLook;   /* drawing only: idle time, the dial hand, how the keys are lit */

  function motion() {
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function reset() {
    phase = 'cabin'; y = 0; yFrom = 0; t = 0; door = 0; gear = 0; piston = 0;
    light = false; lightT = 0; mountain = false; sent = false; sirenOn = false;
    mountainFrame = null; mountainOpened = false;
    clock = 0; needle = 2; keyLook = '';
    dust = [];
    stopSiren();
    if (screen) screen.textContent = '';
  }
  function ensure() {
    var pad, b0, bm, bq;
    overlay = document.getElementById('elevator');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'elevator';
      overlay.className = 'elv';
      overlay.hidden = true;
      canvas = document.createElement('canvas');
      canvas.id = 'elvCanvas';
      canvas.width = W;
      canvas.height = H;
      screen = document.createElement('p');
      screen.id = 'elvScreen';
      screen.className = 'elv__screen';
      pad = document.createElement('div');
      pad.className = 'elv__pad';
      b0 = document.createElement('button');
      b0.type = 'button';
      b0.id = 'elv0';
      b0.textContent = '0';
      bm = document.createElement('button');
      bm.type = 'button';
      bm.id = 'elvM';
      bm.textContent = '-1';
      bq = document.createElement('button');
      bq.type = 'button';
      bq.id = 'elvQ';
      bq.textContent = '?';
      pad.appendChild(b0);
      pad.appendChild(bm);
      pad.appendChild(bq);
      screen.style.cssText = 'color:#f4eee8;background:#0e0a1a;border-color:#d8d0d4 #8a7fa6 #5a4e7a #b8b0c4;box-shadow:0 0 0 4px #08060f';
      overlay.appendChild(canvas);
      overlay.appendChild(screen);
      overlay.appendChild(pad);
      document.body.appendChild(overlay);
      b0.addEventListener('click', function () { press('0'); });
      bm.addEventListener('click', function () { press('-1'); });
      bq.addEventListener('click', function () { press('?'); });
    }
    canvas = document.getElementById('elvCanvas');
    screen = document.getElementById('elvScreen');
    ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) ctx.imageSmoothingEnabled = false;
  }
  function audio() {
    var AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    if (!actx) {
      try { actx = new AC(); } catch (e) { return null; }
    }
    if (actx.state === 'suspended' && actx.resume) actx.resume();
    return actx;
  }
  function buzz(freq, type, dur, hold) {
    var a = audio(), o, g, t0;
    if (!a) return null;
    o = a.createOscillator();
    g = a.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = 0.06;
    o.connect(g);
    g.connect(a.destination);
    t0 = a.currentTime || 0;
    o.start(t0);
    if (!hold) o.stop(t0 + dur);
    return { o: o, g: g };
  }
  function grind() { buzz(55, 'sawtooth', 0.35, false); }
  function startSiren() {
    var node;
    if (sirenOsc) { sirenOn = true; return; }
    node = buzz(740, 'square', 0, true);
    if (!node) return;
    sirenOsc = node.o;
    sirenGain = node.g;
    sirenGain.gain.value = 0.06;
    sirenOn = true;
  }
  function stopSiren() {
    sirenOn = false;
    if (!sirenOsc) return;
    try { sirenOsc.stop(actx && actx.currentTime ? actx.currentTime : 0); } catch (e) {}
    sirenOsc = null;
    sirenGain = null;
  }
  function pulse() {
    if (sirenGain) sirenGain.gain.value = light ? 0.06 : 0;
  }
  /* floor 0, once the two clues are in: out of the cabin and into the workshop memory */
  function descend() {
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('elevator', 'floor 0 -> e_home');
    close();
    if (NEU.cart && NEU.cart.close) NEU.cart.close();
    if (NEU.plat && NEU.plat.close && NEU.plat.running && NEU.plat.running()) NEU.plat.close();
    if (NEU.save) NEU.save.flag('home_open', 1);   /* floor 0 is inside the house: the house exists once you are in it */
    if (NEU.engine && NEU.engine.warp) NEU.engine.warp('e_home', 'lift');
  }
  function press(which) {
    if (!live || sent) return;
    if (which === '-1') {   /* the lower shaft: optional mod rooms (cel-mode.js) */
      if (phase !== 'cabin' && phase !== 'floor') return;
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('elevator', 'floor -1 (cel rooms)');
      if (NEU.celMode) NEU.celMode.open();
      return;
    }
    if (which === '0') {
      if (phase !== 'cabin' && phase !== 'floor') return;
      /* a button that stays pressed in opens the floor: the second press goes down */
      if (NEU.save && NEU.save.flagged && NEU.save.flagged('floor0_open')) { descend(); return; }
      var clue = !!(NEU.save && NEU.save.flagged && NEU.save.flagged('throne_zero') && NEU.save.flagged('tv_zero'));
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('elevator', 'floor 0' + (clue ? ' stays in' : ' not pressed in'));
      phase = 'floor';
      if (screen) paintFloor();
      if (NEU.save) { NEU.save.flag('elevator_floor', 1); if (clue) NEU.save.flag('floor0_open', 1); }
      var fl = clue ? ['* YOU ARE ON FLOOR 0.', '* the button stays pressed in.'] : ['* YOU ARE ON FLOOR 0.', '* not pressed in. a throne room above the woods. a television in the city.'];
      /* P1-29: the city secret (rooms-d bench) reads from afar, here. */
      if (!clue && NEU.save && NEU.save.flagged && NEU.save.flagged('city_secret')) fl.push('* the city below keeps every window on. one of them is dark.');
      if (NEU.talk) NEU.talk(fl, 'narr');
      draw();
      return;
    }
    if (which !== '?' || phase === 'drop' || phase === 'rise' || phase === 'doors' || phase === 'vista') return;
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('elevator', 'call ? from ' + phase);
    phase = 'drop';
    dbgLog('elevator','ride-start phase=drop');
    t = 0;
    yFrom = y;
    light = true;
    lightT = 0;
    grind();
    startSiren();
    if (!reduced && NEU.juice && NEU.juice.hit) NEU.juice.hit('large', { dy: 1, colour: '#ff2040' });
    draw();
  }
  /* the reveal is the mode-bridge snapshot of the live m0 frame, so the picture
     behind the doors and the level the player steps into are one and the same */
  function openMountain() {
    if (mountainOpened) return true;
    if (!NEU.plat || typeof NEU.plat.open !== 'function') return false;
    if (NEU.plat.open('m0') !== true) return false;
    mountainOpened = true;
    if (NEU.save) NEU.save.flag('elevator_out', 1);
    if (NEU.kernel && NEU.kernel.bridge) {
      try { mountainFrame = NEU.kernel.bridge(); } catch (e) { mountainFrame = null; }
    }
    return true;
  }
  function finish() {
    if (sent) return;
    sent = true;
    dbgLog('elevator','ride-end phase=vista');
    phase = 'vista';
    door = 1;
    piston = 1;
    mountain = true;
    stopSiren();
    if (NEU.save) NEU.save.flag('elevator_out', 1);
    if (!openMountain()) return;
    live = false;
    if (NEU.gfx) NEU.gfx.release('elevator');
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'elevator') NEU.activeMinigame = null;
    if (document.body && !(NEU.cart && NEU.cart.running)) document.body.classList.remove('is-playing');
    if (NEU.kernel && NEU.kernel.stack) {
      var i = NEU.kernel.stack.indexOf('elevator');
      if (i >= 0) NEU.kernel.stack.splice(i, 1);
    }
    if (NEU.cart && NEU.cart.close) NEU.cart.close();
  }
  /* ── art: the cabin is painted once as material, tone and height, then lit per lamp state and baked ── */
  var VX = 240, VY = 112, DX0 = 160, DX1 = 320, DY0 = 60, FY = 198;
  var WAL = 1, EBO = 2, BRA = 3, NIC = 4, WIN = 5, VIO = 6, ENA = 7, PLU = 8, NAV = 9, GLA = 10;
  var RAMP = [[],
    ['#150d19', '#241522', '#38202a', '#502e33', '#6d4039', '#8d5640', '#b0744c', '#d29a62'],
    ['#0d0912', '#17101d', '#231929', '#322437', '#443347', '#5a4558', '#745d6c', '#947d84'],
    ['#1f1422', '#3c2423', '#613e26', '#8a5e2d', '#b58439', '#d8ac4d', '#efcf78', '#fdf1ba'],
    ['#14110E', '#2b2a38', '#454859', '#626a78', '#8E98A2', '#b5c0c7', '#D5DDE4', '#f6faf7'],
    ['#190b1b', '#2d1025', '#481831', '#68223d', '#8b3247', '#ad4853', '#ca6961', '#e29278'],
    ['#140e25', '#20173a', '#302352', '#45336d', '#5d498b', '#7867a9', '#9888c4', '#bdb0de'],
    ['#201a26', '#3f343d', '#645455', '#907b6e', '#b9a289', '#d9c5a5', '#eee0c2', '#fcf5e0'],
    ['#110b1c', '#1d132c', '#2c1c3e', '#3f2952', '#553968', '#6f4e7e', '#8d6996', '#ad88ae'],
    ['#0e0f20', '#171a36', '#232a50', '#333d6c', '#4a588a', '#6778a6', '#8b9cc0', '#b4c3d6'],
    ['#0e1024', '#171c3a', '#232d55', '#354677', '#5270a2', '#81a6cc', '#bcdaea', '#f1faf4']];
  /* half of a pair, mirrored on the seam: the two wings of the door moth, in px from the seam */
  var FORE = [[4, 120], [18, 109], [42, 99], [64, 93], [71, 95], [71, 101], [66, 114], [57, 127], [41, 135], [18, 135], [4, 131]];
  var HIND = [[4, 133], [19, 138], [38, 138], [48, 144], [47, 156], [38, 166], [32, 161], [25, 171], [17, 165], [11, 158], [4, 147]];
  var TULIP = ['..p....p....p..', '..pp..pPp..pp..', '..pPp.pPp.pPp..', '..pPPppPppPPp..', '..pPWPpWpPWPp..', '..pPWWPWPWWPp..',
    '..pPWWWWWWWPp..', '..pPWWWWWWWPp..', '...pPWWWWWPp...', '...ppPWWWPpp...', '....ppPPPpp....', '.....bBBBb.....', '......bBb......',
    '...b..bBb..b...', '..bBb.bBb.bBb..', '...bBbbBbbBb...', '.....bbBbb.....', '......bBb......', '.....bBBBb.....', '....bbBBBbb....', '.....bbBbb.....', '.......b.......'];
  var mat, tone, high, near, layer = 0, art = null, artKeys = 0;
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
  function F(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function P(x, y, m, t, z) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    var i = y * W + x; mat[i] = m; tone[i] = t; high[i] = z; near[i] = layer;
  }
  function R(x, y, w, h, m, t, z) { for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) P(i, j, m, t, z); }
  function edge(poly, x, y) {   /* signed distance: negative inside */
    var i, j, a, b, dx, dy, k, d = 1e9, inside = false;
    for (i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      a = poly[i]; b = poly[j]; dx = b[0] - a[0]; dy = b[1] - a[1];
      k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
      d = Math.min(d, Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k));
      if ((a[1] > y) !== (b[1] > y) && x < dx * (y - a[1]) / dy + a[0]) inside = !inside;
    }
    return inside ? -d : d;
  }
  /* which plane a screen px lies on, and where in the room: [plane, X, Y, Z] with the door wall at Z 300 */
  function place(x, y) {
    var side = Math.abs(x + 0.5 - VX) / 140, ver = y >= VY ? (y - VY) / 86 : (VY - y) / 78, s = Math.max(1, side, ver);
    return { p: s === 1 ? 0 : s === side ? (x < VX ? 1 : 2) : (y >= VY ? 3 : 4), X: (x + 0.5 - VX) / s, Y: (y - VY) / s, z: 300 / s };
  }
  function panelling(x, y, u, v) {
    var b = u % 42, q, z = 0, m = WAL, t = 2.4;
    if (v < 10) { m = EBO; t = 1.6; z = v < 3 ? 5 : v < 5 ? 4 : v < 7 ? 2 : 1; if (v === 7) { m = BRA; t = 2; z = 3; } }
    else if (v < 24) {
      m = PLU; t = 2; q = Math.hypot((u % 28) - 13.5, (v - 25) * 1.15);
      if (q < 13.5) { z = 1; if (q > 11.5 || q < 4) { m = BRA; t = q < 4 ? 2.6 : 2; z = 2; } else t = 3.2; }
    } else if (v < 26) { m = BRA; t = 2; z = 3; }
    else if (v < 118 || v >= 124 && v < 152) {
      if (b < 11) { m = EBO; t = 1.8; z = b === 0 || b === 10 ? 1 : 2 + (b % 3 === 1 ? 1 : 0); }
      else {
        q = Math.min(b - 11, 41 - b, v < 118 ? Math.min(v - 26, 117 - v) : Math.min(v - 124, 151 - v));
        if (q < 3) z = 3; else if (q === 3) { m = BRA; t = 1; z = 1; }
        else { q = Math.abs(b - 26); t = 2.2 + ((((q * q * 0.05 + v * 0.55 + hs(u / 42 | 0, 3, 9) * 9) / 4) | 0) % 3) * 0.45; }
        if (v >= 124) t -= 0.5;
      }
    } else if (v < 124) { m = BRA; t = 1.8; z = [5, 7, 8, 8, 6, 3][v - 118]; }
    else { m = EBO; t = 1.5; z = 4; if (v === 152) { m = BRA; t = 2; z = 5; } }
    P(x, y, m, t, z);
  }
  function paintRoom() {
    var x, y, a, X, D, k, q, m, t, z;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      a = place(x, y);
      if (a.p === 0) panelling(x, y, a.X < 0 ? 139 - Math.floor(-a.X) : 139 - Math.floor(a.X), y - 34);
      else if (a.p < 3) panelling(x, y, Math.floor(300 - a.z) + 3, Math.floor(a.Y + 78));
      else if (a.p === 4) {
        X = Math.floor(Math.abs(a.X)); D = Math.floor(300 - a.z); k = X % 35; q = D % 30;
        m = PLU; t = 1.6; z = 0;
        if (k < 5 || q < 5) { m = EBO; t = 1.8; z = 3; }
        else if (k === 6 || k === 33 || q === 7 || q === 27) { m = BRA; t = 1.4; z = 1; }
        P(x, y, m, t, z);
      } else {
        X = Math.floor(Math.abs(a.X)); D = Math.floor(300 - a.z); m = WAL; t = 2; z = 0;
        if (X > 62) {   /* parquet, laid in blocks */
          k = Math.floor((X - 63) / 13); q = Math.floor(D / 16); t = 1.7 + ((k + q) & 1) * 0.7;
          if ((X - 63) % 13 === 0) t = 0.8;
        } else {
          z = 2; m = WIN; t = 2.4;
          if (X > 60 || D < 5) t = 1.2;
          else if (X > 56) { m = BRA; t = 2; }
          else if (X > 47) { m = VIO; t = 2 + ((Math.floor(D / 11) + (X > 51 ? 1 : 0)) & 1) * 1.2; }
          else if (X > 45) { m = BRA; t = 1.8; }
          else {
            k = Math.abs(X % 30 - 15) / 15 + Math.abs(D % 34 - 17) / 17;
            if (k > 0.9 && k < 1.12) t = 3.5; else if (k < 0.42) t = 1.6;
            /* the path everyone took to the door is worn to the weave */
            if (X + Math.floor(hs(Math.floor(D / 4), x > VX ? 1 : 0, 5) * 5) < 13) t = 3.1;
          }
        }
        P(x, y, m, t, z);
      }
    }
  }
  function paintDoors() {
    var x, y, dx, d, m, t, z, f, h, k, r, q;
    for (y = 48; y < FY; y++) for (x = 148; x < 332; x++) {   /* stepped surround */
      d = Math.max(DX0 - x, x - DX1 + 1, DY0 - y); if (d <= 0) continue;
      if (d < 3) P(x, y, EBO, 1, 1); else if (d < 7) P(x, y, NIC, 2.4, 5); else if (d === 7) P(x, y, BRA, 2, 3);
      else if (d < 12) P(x, y, PLU, 2.6, 3); else P(x, y, BRA, 2, 2);
    }
    for (y = DY0; y < FY; y++) for (x = DX0; x < DX1; x++) {
      dx = x < VX ? VX - 1 - x : x - VX; m = PLU; t = 2.2; z = 2;
      q = Math.min(79 - dx, y - DY0, FY - 1 - y);
      f = edge(FORE, dx, y); h = edge(HIND, dx, y); d = Math.min(f, h);
      /* rays from the crescent, engraved */
      r = Math.hypot(dx + 0.5, y - 82); k = Math.atan2(dx + 0.5, y - 82) * 180 / Math.PI;
      if (r > 22 && y < 176 && Math.abs((k + 5) % 15 - 7.5) * r / 57 < 0.55) { m = BRA; t = 1.2; z = 1; }
      if (y >= 172 && y < 190) { k = (y - 172 + Math.floor(dx / 2)) % 12; m = PLU; t = 2.8; z = 2; if (k === 0) { m = BRA; t = 1.8; z = 3; } }
      if (y === 171 || y === 190) { m = BRA; t = 1.8; z = 4; }
      if (y > 190) { m = NIC; t = 2; z = 3; if (q === 3 && dx % 12 === 5) { t = 4; z = 5; } }
      if (q < 2) { m = NIC; t = 2; z = 4; } else if (q === 2) { m = BRA; t = 1.8; z = 3; } else if (q === 3) { z = 0; t = 1; }
      if (d < 3 && d >= 0) t = 1.2;   /* contact line round the relief */
      if (d < 0) {
        if (d > -2.2) { m = BRA; t = 2.6; z = 6; }
        else {
          k = f < 0 ? Math.atan2(y - 122, dx) : Math.atan2(y - 138, dx);
          r = Math.hypot(dx, y - (f < 0 ? 122 : 138)); q = Math.floor((k * 57.3 + 188.5) / 17);
          m = GLA; t = (r < 18 ? 2.6 : r < 36 ? 1.9 : 1.2) + (q & 1) * 0.6 + ((x + y) % 46 < 5 ? 1.5 : 0); z = 3;   /* leaded panes, deeper blue to the tip */
          if (Math.abs(((k * 57.3 + 180) % 17) - 8.5) * Math.hypot(dx, y - (f < 0 ? 122 : 138)) / 57 < 0.6) { m = BRA; t = 2; z = 5; }
          r = f < 0 ? Math.hypot(dx - 50, y - 111) : Math.hypot(dx - 32, y - 151);
          if (r < 6.6) { m = BRA; t = 2.8; z = 6; } if (r < 4.6) { m = GLA; t = 9; z = 3; } if (r < 1.8) { m = EBO; t = 0; z = 3; }
        }
      }
      /* crescent, horns up, cradling a star */
      r = Math.hypot(dx + 0.5, y - 82); k = Math.hypot(dx + 0.5, y - 77);
      if (r < 15 && k >= 12) { m = ENA; t = 3; z = 7; }
      if (Math.abs(dx + 0.5) + Math.abs(y - 78) < 4) { m = BRA; t = 3.4; z = 6; }
      /* body, ruff and feathered antennae */
      if (y >= 112 && y < 152 && dx < (y < 116 ? 3 : y < 124 ? 5 : y < 130 ? 4 : 4 - (y - 130) / 7)) { m = y < 124 ? ENA : BRA; t = y >= 124 && y % 4 === 0 ? 1.4 : y < 124 ? 4 : 3.2; z = 9 - dx; }
      k = 2 + (113 - y) * 0.9 + (y < 106 ? (106 - y) * 0.4 : 0);
      if (y > 98 && y < 113 && Math.abs(dx - k) < 1.1 + (y % 2 ? 1 : 0)) { m = BRA; t = 3; z = 6; }
      if (dx === 0) { m = EBO; t = 0; z = 0; }
      P(x, y, m, t, z);
    }
    R(DX0 - 2, FY, 164, 3, BRA, 2, 4); R(DX0 - 2, FY + 1, 164, 1, BRA, 1, 1);
  }
  /* art px of a string map; the colour letters are looked up in pal: letter -> [material, tone, height] */
  function stampMat(rows, x, y, pal) {
    for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) {
      var c = pal[rows[j].charAt(i)]; if (c) P(x + i, y + j, c[0], c[1], c[2]);
    }
  }
  function paintFittings() {
    var x, y, r, i, d;
    /* dial */
    for (y = 32; y < 60; y++) for (x = 212; x < 268; x++) {
      r = Math.hypot(x + 0.5 - VX, y + 0.5 - 58);
      if (r < 26 && y < 60) {
        if (r > 24) P(x, y, BRA, 2.4, 5); else if (r > 22.5) P(x, y, EBO, 1, 2); else P(x, y, ENA, r > 20.5 ? 3.4 : 4.2, 3);
      }
    }
    for (i = 0; i <= 8; i++) {
      d = Math.PI * i / 8;
      for (r = i & 1 ? 18 : 15; r < 20; r++) P(Math.round(VX - 0.5 - Math.cos(d) * r), Math.round(57 - Math.sin(d) * r), i & 1 ? WIN : EBO, i & 1 ? 3 : 0.5, 3);
    }
    R(212, 58, 56, 3, BRA, 2.4, 6);
    /* call lamps' brass collars beside it */
    for (i = 0; i < 2; i++) { x = i ? 288 : 183; R(x, 50, 9, 2, BRA, 2.4, 6); R(x + 1, 40, 7, 10, EBO, 1, 4); }
    /* arched mirror */
    for (y = 88; y < 150; y++) for (x = 110; x < 150; x++) {
      d = y < 106 ? Math.hypot(x + 0.5 - 130, y + 0.5 - 106) : Math.abs(x + 0.5 - 130);
      if (d > 18 || y > 148) continue;
      if (d > 15.5 || y > 146) P(x, y, BRA, 2.6, 6 - Math.abs(d - 17)); else if (d > 14.5 || y > 145) P(x, y, EBO, 0.6, 2);
      else P(x, y, 0, 0, 0);
    }
    R(127, 86, 6, 3, BRA, 3, 7); R(128, 84, 4, 2, BRA, 3, 7); R(124, 149, 12, 2, BRA, 2.4, 5);
    /* certificate of inspection, never renewed */
    R(334, 92, 34, 28, NIC, 2.4, 5); R(336, 94, 30, 24, EBO, 1, 2); R(337, 95, 28, 22, ENA, 4, 2);
    R(344, 97, 14, 2, EBO, 1.4, 2); R(340, 101, 22, 1, ENA, 2.4, 2); R(340, 104, 19, 1, ENA, 2.4, 2); R(340, 107, 21, 1, ENA, 2.4, 2); R(340, 112, 9, 1, NAV, 2, 2);
    R(355, 109, 6, 6, WIN, 3.4, 3); R(356, 110, 4, 4, WIN, 4.6, 4);
    /* the car telephone */
    R(340, 125, 22, 24, EBO, 3, 4); R(341, 126, 20, 22, EBO, 3.6, 5); R(343, 147, 16, 1, BRA, 2, 5);
    for (y = 131; y < 146; y++) for (x = 343; x < 359; x++) {
      r = Math.hypot(x + 0.5 - 351, y + 0.5 - 138.5); if (r >= 7) continue;
      P(x, y, r > 6 ? EBO : r < 2.2 ? ENA : BRA, r > 6 ? 0.4 : r < 2.2 ? 4 : 3, r > 6 ? 3 : 6);
    }
    for (i = 0; i < 8; i++) P(Math.round(350.5 + Math.cos(i * 0.7 - 2.2) * 4.2), Math.round(138 + Math.sin(i * 0.7 - 2.2) * 4.2), EBO, 0, 4);
    R(339, 122, 24, 4, EBO, 4, 9); R(336, 121, 7, 8, EBO, 4, 10); R(359, 121, 7, 8, EBO, 4, 10); R(337, 129, 5, 1, BRA, 3, 6); R(360, 129, 5, 1, BRA, 3, 6);
  }
  function paintDesk() {
    var x, y, r, i, d, c;
    for (y = 226; y < H; y++) for (x = 0; x < W; x++) {
      if (y < 233) P(x, y, WAL, 2.6 + (((x + y * 9) / 37 | 0) % 2) * 0.5, 2);
      else if (y < 235) P(x, y, BRA, 2.2, y === 233 ? 6 : 4);
      else {
        i = (x + 16) % 64; d = Math.min(i, 63 - i, y - 235);
        if (d < 4) P(x, y, EBO, 2, 3); else if (d === 4) P(x, y, BRA, 1.2, 1); else P(x, y, WAL, 1.9 + (hs(x / 23 | 0, y / 3 | 0, 7) > 0.66 ? 0.5 : 0), 1);
      }
    }
    for (y = 236; y < 268; y++) for (x = 170; x < 310; x++) {   /* key plate, notched corners */
      d = Math.min(x - 170, 309 - x) + Math.min(y - 236, 267 - y); if (d < 5) continue;
      r = Math.min(x - 170, 309 - x, y - 236, 267 - y);
      P(x, y, r < 1 || d < 7 ? NIC : BRA, r < 2 ? 2.6 : r === 4 ? 1 : 2, r < 2 ? 5 : r === 4 ? 1 : 3);
    }
    for (i = 0; i < 4; i++) { x = i & 1 ? 299 : 178; y = i > 1 ? 258 : 243; R(x, y, 3, 3, BRA, 3.4, 5); P(x + 1, y + 1, EBO, 0, 2); }
    /* the attendant's cap: pillbox, brass band, a moth pin */
    for (y = 203; y < 231; y++) for (x = 50; x < 92; x++) {
      d = Math.abs(x + 0.5 - 71); c = Math.sqrt(Math.max(0, 1 - d * d / 324)) * 4.6;
      if (d < 18 && y >= 208 - c && y < 208 + c) P(x, y, WIN, 3.4, 3);
      else if (d < 18 && y >= 208 + c - 0.5 && y < 225 + c) {
        r = y - c; P(x, y, r > 219.5 ? BRA : WIN, (r > 219.5 ? 2.4 : 2.2) + (r > 219.5 && r < 220.6 ? 1 : 0), 12 - d * d / 27);
        if (r >= 208 && r < 209.4) P(x, y, BRA, 2.6, 12 - d * d / 27);
      }
    }
    stampMat(['b.....b', 'bb.e.bb', 'bbbebbb', '.bbebb.', '..beb..'], 68, 218, { b: [ENA, 4.5, 14], e: [BRA, 3, 15] });
    /* his gloves, one laid on the other */
    stampMat(['.................www..........', '....wwwww......wwWWw..........', '..wwWWWWWwwwwwwWWWw...........', 'wwWWWWWWdddddwWWWw............', 'wWWWWWWWWWWWWWWWWWwwwwwwww....', 'WWWWWWWWWWWWWWWWWWWWWWWWWWw...',
      'WWWWbWWWWWWWWWWddddddddddwwwww', 'WWWWbWWWWWWWWWWWWWWWWWWWWWWWWw', 'WWWWbWWWWWWWWWddddddddddddwww.', 'wWWWWWWWWWWWWWWWWWWWWWWWWw....', '.wwwwwwwwwwwwwwwwwwwwwwww.....'],
      98, 220, { w: [ENA, 2.2, 3], W: [ENA, 3.4, 5], d: [ENA, 1.4, 3], b: [BRA, 2, 5] });
    /* car switch: half-moon brass housing */
    for (y = 205; y < 230; y++) for (x = 374; x < 424; x++) {
      r = Math.hypot(x + 0.5 - 399, y + 0.5 - 230); if (r > 24) continue;
      P(x, y, r > 21.5 ? NIC : r > 13 && r < 17 ? EBO : BRA, r > 13 && r < 17 ? 0.4 : r > 21.5 ? 2.6 : 2.4, r > 21.5 ? 6 : r > 13 && r < 17 ? 1 : 4);
    }
    for (i = 1; i < 6; i++) { d = Math.PI * i / 6; R(Math.round(398 - Math.cos(d) * 19), Math.round(229 - Math.sin(d) * 19), 2, 2, EBO, 0.6, 3); }
    R(370, 228, 58, 3, BRA, 2.4, 6);
  }
  var LUX = {   /* X, Y, Z in the room, power, reach, hue (0 lamp, 1 alarm, 2 outside) */
    left: [-110, -34, 268, 4.6, 104, 0], right: [110, -34, 268, 4.6, 104, 0],
    alarm: [0, -62, 256, 5, 110, 1], faint: [110, -34, 268, 2, 90, 0]
  };
  function lampsFor(name) {
    var out = [], n = Number(name.charAt(1)) || 0;
    if (name === 'warm') return [LUX.left, LUX.right];
    if (name === 'half') return [LUX.right];
    if (name === 'zero') return [LUX.faint, [0, 80, 292, 2.2, 46, 2]];
    if (name.charAt(0) === 'r') out.push(LUX.alarm);
    if (name.charAt(0) === 'o') out.push(LUX.left, LUX.right);
    if (name.charAt(0) === 'o' && n) out.push([0, 30, 296, 1.6 + n * 1.1, 60 + n * 30, 2]);
    else if (n) out.push([0, [0, -2, 20, 42][n], 292, 3.2, 90, 2]);
    return out;
  }
  var inks: any = {};
  function ink(m, hue, l) {
    var k = m * 100 + hue * 10 + l, n, r, g, b;
    if (inks[k]) return inks[k];
    n = parseInt(RAMP[m][l].slice(1), 16); r = n >> 16; g = n >> 8 & 255; b = n & 255;
    if (hue === 1) { r = r * 1.02 + 14 + l * 3; g *= 0.52; b = b * 0.6 + 6; }
    if (hue === 2) { r = r * 0.62 + l * 3; g = g * 0.8 + l * 5; b = b * 0.92 + 16 + l * 8; }
    if (hue === 3) { r *= 0.72; g *= 0.7; b = b * 0.95 + 8; }
    return (inks[k] = hue ? '#' + [r, g, b].map(function (v) { return ('0' + Math.min(255, Math.round(v)).toString(16)).slice(-2); }).join('') : RAMP[m][l]);
  }
  var inks32: any = {};
  function ink32(m, hue, l) { var k = m * 100 + hue * 10 + l, n; if (inks32[k]) return inks32[k]; n = parseInt(ink(m, hue, l).slice(1), 16); return (inks32[k] = (255 << 24 | (n & 255) << 16 | (n & 65280) | n >> 16) >>> 0); }
  function shine(name) {
    var c = mk(W, H), g = c.getContext('2d'), px32 = new Uint32Array(W * H), L = lampsFor(name), n = Number(name.charAt(1)) || 0, out = name.charAt(0) === 'o', red = name.charAt(0) === 'r';
    var dark = !red && !out && name !== 'warm' && name !== 'half' && name !== 'zero';
    var x, y, i, j, a, m, l, hue, best, nx, ny, nz, zx, zy, X, Y, Z, lx, ly, lz, d, v, sum, hole = out;
    var at = [NaN, 0, 0], lamp = L.map(function () { return { x: 0, y: 0, z: 0, d: 0, far: 0 }; }), q;   /* the lamps as the last board saw them: its neighbours on the same step see the same */
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        if ((m = mat[i]) && !(hole && x >= DX0 && x < DX1 && y >= DY0 && y < FY)) {
          a = near[i] ? { p: 5, X: (x - VX) / 1.5, Y: (y - VY) / 1.5, z: 200 } : place(x, y);
          zx = x > 0 && x < W - 1 ? Math.max(-3, Math.min(3, high[i - 1] - high[i + 1])) : 0;
          zy = y > 0 && y < H - 1 ? Math.max(-3, Math.min(3, high[i - W] - high[i + W])) : 0;
          nx = zx * 0.34; ny = zy * 0.34; nz = 1;
          /* light is sampled per board, so its steps follow the joinery */
          X = Math.round(a.X / 6) * 6; Y = Math.round(a.Y / 6) * 6; Z = a.p && a.p < 5 ? Math.round(a.z / 9) * 9 : a.z;
          sum = tone[i] * 0.62 - ny * 0.7 - nx * 0.4; hue = 3; best = 0.42;
          if (X !== at[0] || Y !== at[1] || Z !== at[2]) {
            at[0] = X; at[1] = Y; at[2] = Z;
            for (j = 0; j < L.length; j++) {
              q = lamp[j]; q.x = lx = L[j][0] - X; q.y = ly = L[j][1] - Y; q.z = lz = Z - L[j][2]; q.d = d = Math.sqrt(lx * lx + ly * ly + lz * lz) + 0.01; q.far = 1 + d * d / (L[j][4] * L[j][4]);
            }
          }
          for (j = 0; j < L.length; j++) {
            q = lamp[j]; lx = q.x; ly = q.y; lz = q.z; d = q.d;
            if (a.p === 1) v = lx + ny * ly; else if (a.p === 2) v = -lx + ny * ly; else if (a.p === 3) v = -ly + nx * lx; else if (a.p === 4) v = ly + nx * lx;
            else v = (a.p === 5 ? -lz * 0.55 + -ly * 0.5 : lz) + nx * lx + ny * ly;
            v = Math.max(0, v / d) * L[j][3] * (a.p === 5 && L[j][5] === 2 ? 0.5 : 1) / q.far;
            if (a.p === 0 && L[j][5] === 2) v = 0;
            sum += v * (0.55 + tone[i] * 0.2); if (v > best) { best = v; hue = L[j][5]; }
          }
          if (a.p === 3) {   /* what falls in through the doorway lands on the carpet as a shape */
            X = Math.abs(a.X); d = 300 - a.z;
            if (out && n && X < 80 * n / 3 + d * 0.3) { sum += 1.4; hue = 2; }
            if (!out && n && y < 226 && edge(FORE, X, 136 - (d - [0, 34, 18, 2][n])) < 0) { sum += 2; hue = 2; }
          }
          if (dark && !n) sum -= 0.3;
          l = Math.max(0, Math.min(7, Math.floor(sum + 0.2)));
          if (tone[i] === 9) { m = BRA; l = red || dark ? 4 : 6; hue = 0; }
          px32[i] = ink32(m, hue, l);
        }
      }
    }
    if (window.ImageData) g.putImageData(new ImageData(new Uint8ClampedArray(px32.buffer), W, H), 0, 0);
    return c;
  }
  /* the view the doors open on: the foot of the mountain, in the level's own night blues */
  function bakeVista() {
    var c = mk(W, H), g = c.getContext('2d'), SKY = ['#0c1626', '#102036', '#152c44', '#1c3b52', '#285064', '#3a6a7a'], i, x, y, h, k, a, b, top;
    var cut = [0, 62, 104, 136, 160, 178];
    for (i = 0; i < 6; i++) for (x = 0; x < W; x += 24) F(g, x, i ? cut[i] + ((hs(x / 72 | 0, i, 3) * 3) | 0) * 2 : 0, 24, 100, SKY[i]);
    for (i = 0; i < 34; i++) { x = (hs(i, 1, 2) * 476) | 0; y = (hs(i, 2, 2) * 96) | 0; k = hs(i, 3, 2); F(g, x, y, k > 0.8 ? 2 : 1, k > 0.8 ? 2 : 1, k > 0.5 ? '#cfe3ea' : '#7396aa'); }
    function peak(px, py, w, base, body, shade, snow, snowD, line, rib) {
      for (y = py; y < base; y++) {
        h = (y - py) * w; a = Math.round(px - h - Math.sin(y * 0.31 + px) * 3 - Math.sin(y * 0.11) * 4); b = Math.round(px + h * 0.92 + Math.sin(y * 0.27 + px) * 3);
        k = Math.round(px + Math.sin(y * 0.23) * 3 + (y - py) * 0.22 + ((y >> 2) % 3) * 2);   /* the ridge */
        F(g, a, y, k - a, 1, body); F(g, k, y, b - k, 1, shade);
        for (x = a; x < b; x += 2) {   /* snow lies in tongues down the gullies, rock ribs show between */
          h = Math.abs(((x + py * 3 + (y >> 3)) % 26) - 13) / 13; i = line + (1 - h) * 30 + Math.abs(x - px) * 0.1 + ((hs(x >> 2, py, 4) * 6) | 0);
          if (y < i) F(g, x, y, Math.min(2, b - x), 1, x < k ? snow : snowD);
          else if (h > 0.86 && y < line + 74 && (y >> 2) % 5 !== 2) F(g, x, y, Math.min(2, b - x), 1, x < k ? rib : body);
        }
      }
    }
    peak(74, 128, 1.5, 226, '#2c4a62', '#223c54', '#a9c4d2', '#7f9fb4', 146, '#3a5c74');
    peak(438, 118, 1.35, 226, '#2c4a62', '#223c54', '#a9c4d2', '#7f9fb4', 138, '#3a5c74');
    peak(286, 56, 1.02, 230, '#2c4256', '#1b2c3e', '#f2f7f8', '#a8c2d4', 88, '#44607a');
    /* cloud banks lying against the slopes, lit from above */
    [[104, 158, 7], [352, 146, 6], [12, 178, 6], [214, 182, 9], [420, 180, 8]].forEach(function (s) {
      for (k = 0; k < 3; k++) for (i = 0; i < s[2]; i++) {
        h = Math.round((1 - Math.pow((i + 0.5) / s[2] * 2 - 1, 2)) * 8 + hs(i, s[0], 3) * 4 + 2) - k * 3; if (h < 1) continue;
        for (y = -h; y < 3; y++) { a = Math.round(Math.sqrt(Math.max(0, h * h - (y < 0 ? y * y : 0))) * 1.5); F(g, Math.round(s[0] + (i - s[2] / 2) * 11 - a), s[1] + y + (k ? 0 : 2), a * 2, 1, ['#5c8196', '#9dbccb', '#dcebf0'][k]); }
      }
    });
    /* two ranks of pines, snow on their windward arms */
    function pines(base, n, tall, col, snow) {
      for (i = 0; i < n; i++) {
        x = Math.round((i + 0.5) * W / n + (hs(i, base, 6) - 0.5) * 14); h = tall + ((hs(i, base, 7) * tall * 0.7) | 0);
        for (y = 0; y < h; y++) { k = 1 + Math.floor((y % 7) * 0.9 + y * 0.16); F(g, x - k, base - h + y, k * 2, 1, col); if (y % 7 === 6 || y < 2) F(g, x - k, base - h + y - 1, k, 1, snow); }
      }
      F(g, 0, base, W, H - base, col);
    }
    pines(214, 30, 14, '#1c3142', '#5d8296');
    pines(232, 17, 26, '#101d2a', '#8fb1c0');
    /* the landing */
    for (x = 0; x < W; x += 4) { k = (Math.sin(x * 0.05) * 2 + hs(x / 12 | 0, 1, 8) * 2) | 0; F(g, x, 238 - k, 4, 5, '#f2f7f8'); F(g, x, 242 - k + ((hs(x / 8 | 0, 2, 8) * 3) | 0), 4, 4, '#a8c2d4'); }
    F(g, 0, 246, W, 24, '#33465a');
    for (y = 0; y < 3; y++) for (x = -(y * 17); x < W; x += 34) {
      k = 26 + ((hs(x, y, 9) * 8) | 0); F(g, x, 247 + y * 8, k, 7, y ? '#2a3a4d' : '#3f556a'); F(g, x, 247 + y * 8, k, 1, y ? '#3f556a' : '#6d8ba0'); F(g, x + k, 247 + y * 8, 34 - k, 8, '#17222f');
    }
    /* a lantern somebody left burning */
    F(g, 344, 204, 2, 36, '#1d1622'); F(g, 338, 202, 14, 2, '#1d1622'); F(g, 338, 201, 14, 1, '#f2f7f8'); F(g, 336, 238, 18, 3, '#1d1622');
    F(g, 341, 206, 9, 2, '#8a5e2d'); F(g, 342, 208, 7, 10, '#5c3a22'); F(g, 343, 209, 5, 8, '#ffb347'); F(g, 344, 211, 3, 5, '#fff0b0'); F(g, 341, 218, 9, 2, '#8a5e2d'); F(g, 343, 204, 5, 2, '#d8ac4d');
    F(g, 332, 240, 28, 2, '#ffdf9e'); F(g, 324, 242, 44, 2, '#d9b48c');
    return c;
  }
  /* the hero as the rooms draw him, doubled with corner-aware scaling so the glass shows a person, not blocks */
  function bakeMirror(kind) {
    var c = mk(36, 62), g = c.getContext('2d'), s = mk(15, 26), k = s.getContext('2d'), L = NEU.engineLook, px, x, y, i, r, gg, b, d, v;
    var tintBy = { warm: [0.74, 0.66, 0.82, 4], half: [0.56, 0.5, 0.68, 4], zero: [0.36, 0.42, 0.66, 8], red: [0.92, 0.34, 0.4, 14], dark: [0.24, 0.24, 0.42, 6] }[kind];
    function tinted(r, gg, b) { return '#' + [r * tintBy[0] + tintBy[3], gg * tintBy[1] + tintBy[3], b * tintBy[2] + tintBy[3] * 1.6].map(function (v) { return ('0' + Math.min(255, Math.round(v)).toString(16)).slice(-2); }).join(''); }
    function inside(x, y) { d = y < 16 ? Math.hypot(x + 0.5 - 18, y + 0.5 - 16) : Math.abs(x + 0.5 - 18); return d <= 14.6 && y < 57; }
    for (y = 0; y < 62; y++) for (x = 0; x < 36; x++) if (inside(x, y)) {
      i = y === 40 ? [0xd8, 0xac, 0x4d] : y > 40 ? [0x6a, 0x46, 0x4e] : (x + 40) % 12 < 2 ? [0x5c, 0x40, 0x5a] : [0x7c, 0x56, 0x62];
      F(g, x, y, 1, 1, tinted(i[0], i[1], i[2]));
    }
    if (L && L.drawPlayer) {
      L.drawPlayer(k, 7, 26, kind === 'zero' ? 'up' : 'down', 0, false, 1, kind === 'blink' ? 1 : 1000);
      px = k.getImageData(0, 0, 15, 26).data;
      v = function (x, y) { return x < 0 || y < 0 || x > 14 || y > 25 || px[(y * 15 + x) * 4 + 3] < 128 ? -1 : px[(y * 15 + x) * 4] << 16 | px[(y * 15 + x) * 4 + 1] << 8 | px[(y * 15 + x) * 4 + 2]; };
      for (y = 0; y < 26; y++) for (x = 0; x < 15; x++) {
        var e = v(x, y), n = v(x, y - 1), s1 = v(x, y + 1), w = v(x - 1, y), o = v(x + 1, y);
        var q = [w === n && w !== s1 && n !== o ? n : e, n === o && n !== w && o !== s1 ? o : e, w === s1 && w !== n && s1 !== o ? w : e, s1 === o && w !== s1 && n !== o ? o : e];
        for (i = 0; i < 4; i++) { r = 3 + x * 2 + (i & 1); gg = 7 + y * 2 + (i >> 1); b = q[i]; if (b >= 0 && inside(r, gg)) F(g, r, gg, 1, 1, tinted(b >> 16, b >> 8 & 255, b & 255)); }
      }
    }
    for (y = 8; y < 24; y++) F(g, 13 - (y >> 1), y, 2, 1, tinted(0xc8, 0xb0, 0xc8));   /* one streak on the glass */
    for (y = 40; y < 52; y++) F(g, 50 - (y >> 1), y, 1, 1, tinted(0xc8, 0xb0, 0xc8));
    return c;
  }
  /* floors going by behind the wings: one strip of shaft, 3 landings long, a pane per 4 px of travel */
  function bakePane(step) {
    var c = mk(DX1 - DX0, FY - DY0), g = c.getContext('2d'), x, y, i, v, l, hue, LAND = [['#8a5a34', '#e0a052', '#ffd98a'], ['#4b3f86', '#8d78d8', '#d4c4ff'], ['#2a6470', '#58b0ae', '#c2f2e0']];
    for (y = DY0; y < FY; y++) for (x = DX0; x < DX1; x++) {
      i = y * W + x; if (mat[i] !== GLA || tone[i] === 9) continue;
      v = (((y - step * 4) % 192) + 192) % 192; hue = LAND[(v / 64) | 0]; v %= 64;
      l = v < 3 ? '#0a0b18' : v < 6 ? hue[1] : v < 16 ? hue[2] : v < 21 ? hue[1] : v < 26 ? hue[0] : v < 29 ? '#0a0b18' : ((v - 29) % 9 === 0 || (x + (((v - 29) / 9) | 0) * 7) % 16 === 0) ? '#10122a' : '#1c2145';
      F(g, x - DX0, y - DY0, 1, 1, l);
    }
    return c;
  }
  function bakeTulip(on) {
    var c = mk(15, 22), g = c.getContext('2d'), x, y, pal = { p: on ? '#e8934a' : '#4f3a4e', P: on ? '#ffcf7a' : '#7d6470', W: on ? '#fff3c4' : '#a08a88', b: on ? '#8a5e2d' : '#3c2423', B: on ? '#efcf78' : '#8a5e2d' };
    for (y = 0; y < 22; y++) for (x = 0; x < 15; x++) if (pal[TULIP[y].charAt(x)]) F(g, x, y, 1, 1, pal[TULIP[y].charAt(x)]);
    return c;
  }
  function bakeLeaf(right) {
    var c = mk(80, FY - DY0);
    c.getContext('2d').drawImage(art.warm, right ? VX : DX0, DY0, 80, FY - DY0, 0, 0, 80, FY - DY0);
    return c;
  }
  /* walls of the last bake cut into the pieces that slide past as you walk out */
  function bakePart(which) {
    var src = lit('o3'), c, g, x;
    if (which === 'top') {
      c = mk(W, DY0); g = c.getContext('2d');
      for (x = 0; x < W; x += 14) g.drawImage(src, 164, 0, 14, DY0, x, 0, 14, DY0);
      g.drawImage(src, DX0 - 12, 0, 184, DY0, DX0 - 12, 0, 184, DY0);
      return c;
    }
    if (which === 'low') { c = mk(W, H - FY); c.getContext('2d').drawImage(src, 0, FY, W, H - FY, 0, 0, W, H - FY); return c; }
    c = mk(DX0, H); g = c.getContext('2d'); g.drawImage(src, which === 'right' ? DX1 : 0, 0, DX0, H, 0, 0, DX0, H);
    F(g, 0, FY, DX0, H - FY, '#0d0912'); F(g, 0, FY, DX0, 3, '#8a5e2d');   /* the sill, once the floor has dropped away */
    return c;
  }
  function lit(name) { return art[name] || (art[name] = shine(name)); }
  function part(name) { return art[name] || (art[name] = bakePart(name)); }
  function mirror(name) { return art['m-' + name] || (art['m-' + name] = bakeMirror(name)); }
  function pane(step) { step = ((step % 48) + 48) % 48; return art['p' + step] || (art['p' + step] = bakePane(step)); }
  function ensureArt() {
    if (art) return;
    mat = new Uint8Array(W * H); tone = new Float32Array(W * H); high = new Float32Array(W * H); near = new Uint8Array(W * H);
    art = {};
    layer = 0; paintRoom(); paintDoors(); paintFittings(); layer = 1; paintDesk();
    art.vista = bakeVista();
    art.on = bakeTulip(true); art.off = bakeTulip(false);
    lit('warm');
    art.leafL = bakeLeaf(false); art.leafR = bakeLeaf(true);
  }
  /* bake what the ride will need while the player is still reading the buttons */
  var AHEAD = ['half', 'r0', 'd0', 'r1', 'd1', 'r2', 'd2', 'r3', 'd3', 'zero', 'o0', 'o1', 'o2', 'o3'];
  function bakeAhead() { for (var i = 0; i < AHEAD.length; i++) if (!art[AHEAD[i]]) { lit(AHEAD[i]); return; } }

  function tulips(l, r, dy) { ctx.drawImage(l ? art.on : art.off, 123, 62 + dy); ctx.drawImage(r ? art.on : art.off, 343, 62 + dy); }
  function bulbs(on, dy) {
    for (var i = 0; i < 2; i++) {
      var x = i ? 289 : 184;
      F(ctx, x, 43 + dy, 7, 7, on ? '#ff4a3a' : '#6a1e2a'); F(ctx, x + 1, 41 + dy, 5, 2, on ? '#ff4a3a' : '#6a1e2a'); F(ctx, x + 5, 43 + dy, 2, 7, on ? '#c82a30' : '#451420');
      F(ctx, x + 1, 43 + dy, 2, on ? 5 : 2, on ? '#ffe0b0' : '#b0606a'); F(ctx, x - 1, 50 + dy, 9, 1, '#efcf78');
    }
  }
  function drawNeedle(dy) {
    var a = Math.PI * (1 - needle / 4), k, x, y;
    for (k = 3; k <= 20; k++) { x = Math.round(239.5 + Math.cos(a) * k); y = Math.round(56 - Math.sin(a) * k); F(ctx, x, y + dy, k < 15 ? 2 : 1, 1, k < 15 ? '#231929' : '#ad4853'); }
    F(ctx, 236, 54 + dy, 8, 4, '#8a5e2d'); F(ctx, 237, 53 + dy, 6, 4, '#efcf78'); F(ctx, 238, 54 + dy, 2, 1, '#fdf1ba');
  }
  function drawSwitch(tilt, red) {   /* the car switch follows the ride by itself */
    var a = Math.PI / 2 - tilt * 0.7, k, x = 0, y = 0;
    for (k = 6; k <= 30; k++) { x = Math.round(398 + Math.cos(a) * k); y = Math.round(228 - Math.sin(a) * k); F(ctx, x, y, 3, 1, red ? '#7a5a34' : '#8a5e2d'); F(ctx, x, y, 1, 1, red ? '#c89048' : '#efcf78'); }
    F(ctx, x - 2, y - 5, 7, 7, '#231929'); F(ctx, x - 1, y - 6, 5, 9, '#231929'); F(ctx, x - 1, y - 5, 5, 6, red ? '#8a3a44' : '#645455'); F(ctx, x - 1, y - 5, 3, 3, red ? '#e06a60' : '#d9c5a5');
  }
  function drawMoth() {   /* it only wants the good lamp */
    var f = Math.floor(clock * 7.5), a = f * 0.42, x = Math.round(351 + Math.cos(a) * 15 + Math.sin(a * 0.37) * 4), y = Math.round(68 + Math.sin(a * 1.7) * 9);
    if (reduced) { f = 0; x = 362; y = 86; }
    F(ctx, x, y, 1, 3, '#eee0c2');
    if (f & 1) { F(ctx, x - 1, y - 2, 1, 3, '#d9c5a5'); F(ctx, x + 1, y - 2, 1, 3, '#d9c5a5'); }
    else { F(ctx, x - 3, y - 1, 3, 2, '#d9c5a5'); F(ctx, x + 1, y - 1, 3, 2, '#d9c5a5'); F(ctx, x - 2, y + 1, 2, 1, '#907b6e'); F(ctx, x + 1, y + 1, 2, 1, '#907b6e'); }
  }
  function drawCord(red) {
    var s = reduced ? 0 : [0, 0, 1, 1, 0, 0, -1, -1][Math.floor(clock * 2.5) & 7], i;
    if (phase === 'drop' || phase === 'rise') s *= 2;
    for (i = 0; i < 9; i++) F(ctx, 345 + (i & 1) + Math.round(s * i / 5), 148 + i * 2, 2, 2, red ? '#5a2030' : '#3f334c');
  }
  function drawDustLayer() {
    var i, p;
    for (i = 0; i < dust.length; i++) {
      p = dust[i];
      F(ctx, Math.round(p.x + Math.sin(clock * 0.7 + i) * 5), Math.round(p.y + Math.floor((clock * 5 + i * 7) % 26)), i % 3 ? 1 : 2, 1, i & 1 ? '#b9a289' : '#8d6996');
    }
  }
  function drawCabin() {
    var ride = phase === 'drop' || phase === 'rise', far = Math.round(y * 0.62), bar, n = 0, name, k = clock % 6.4, dy = 0, on = phase === 'cabin', goodL = on;
    if (on) {
      if (!reduced && (k > 4.2 && k < 4.6 || k > 5 && k < 5.2)) goodL = false;
      name = goodL ? 'warm' : 'half';
    } else if (ride) {
      bar = ((far * 4 + 10) % 64 + 64) % 64 + 64;   /* the landing's light, in door px */
      n = reduced ? 0 : bar < 82 || bar > 150 ? bar < 74 ? 1 : 0 : bar < 98 ? 1 : bar < 124 ? 2 : 3;
      name = (light ? 'r' : 'd') + n;
      dy = reduced ? 0 : Math.floor(t * 15) & 1;
    } else name = 'zero';
    ctx.drawImage(lit(name), 0, 0);
    if (ride && !reduced) ctx.drawImage(pane(far), DX0, DY0);
    ctx.drawImage(mirror(on ? name : ride ? (light ? 'red' : 'dark') : 'zero'), 112, 88);
    tulips(goodL, on, dy);
    bulbs(ride && light, dy);
    drawNeedle(0);
    drawCord(ride);
    drawSwitch(phase === 'drop' ? -1 : phase === 'rise' ? 1 : 0, ride);
    if (on) drawMoth();
    if (!reduced) drawDustLayer();
    if (on) bakeAhead();
  }
  function drawSnow() {
    var i, s, x, y;
    for (i = 0; i < 34; i++) {
      s = reduced ? 0 : Math.floor(clock * 12) / 12; x = (hs(i, 1, 40) * W + s * (14 + i % 5 * 6)) % W; y = (hs(i, 2, 40) * H + s * (22 + i % 4 * 9)) % H;
      F(ctx, x | 0, y | 0, i % 4 ? 1 : 2, i % 4 ? 1 : 2, i % 3 ? '#cfe3ea' : '#f2f7f8');
    }
  }
  function walkOut() { var k = phase === 'doors' || phase === 'vista' ? Math.max(0, Math.min(1, (door - 0.42) / 0.54)) : 0; return k * k * (2 - k); }
  function walkDrop() { return Math.round(walkOut() * 76); }
  /* the leaves part, then the cabin slides past on every side until only the mountain is left */
  function drawDoors() {
    var gap = Math.min(1, door / 0.42), walk = walkOut(), out, k;
    gap = Math.round((1 - Math.pow(1 - gap, 3)) * 80);
    ctx.drawImage(mountainFrame || art.vista, 0, 0);
    drawSnow();
    if (walk >= 1) return;
    if (!walk) {
      if (gap < 80) { ctx.drawImage(art.leafL, DX0 - gap, DY0); ctx.drawImage(art.leafR, VX + gap, DY0); }
      ctx.drawImage(lit('o' + Math.min(3, Math.ceil(gap / 27))), 0, 0);
      ctx.drawImage(mirror('warm'), 112, 88);
      tulips(true, true, 0); bulbs(light, 0); drawNeedle(0); drawCord(false); drawSwitch(0, false);
      return;
    }
    out = Math.round(walk * 166);
    k = Math.round(walk * 62); ctx.drawImage(part('top'), 0, -k); bulbs(light, -k); drawNeedle(-k);
    ctx.drawImage(part('left'), -out, 0); ctx.drawImage(part('right'), DX1 + out, 0);
    ctx.drawImage(mirror('warm'), 112 - out, 88); ctx.drawImage(art.on, 123 - out, 62); ctx.drawImage(art.on, 343 + out, 62);
    ctx.drawImage(part('low'), 0, FY + walkDrop());
  }
  function drawPixi() {
    if (!live) return;
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('elevator');
    root.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    var old = ctx, matrix = new DOMMatrix(), stack = [], path;
    var paint: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      save: function () { stack.push({ matrix: matrix, fillStyle: paint.fillStyle, strokeStyle: paint.strokeStyle, globalAlpha: paint.globalAlpha, lineWidth: paint.lineWidth }); matrix = DOMMatrix.fromMatrix(matrix); },
      restore: function () { var state = stack.pop(); if (state) { matrix = state.matrix; paint.fillStyle = state.fillStyle; paint.strokeStyle = state.strokeStyle; paint.globalAlpha = state.globalAlpha; paint.lineWidth = state.lineWidth; } },
      translate: function (x, y) { matrix.translateSelf(x, y); },
      rotate: function (a) { matrix.rotateSelf(a * 180 / Math.PI); },
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        var shape = new pixi.Graphics().rect(x, y, w, h).fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      },
      drawImage: function (image, x, y) {
        var key = image.artKey || (image.artKey = 'art' + (++artKeys));
        var texture = gfx.texture('elevator/' + key, function () { return image; });
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture);
        sprite.x = x; sprite.y = y; sprite.alpha = paint.globalAlpha;
        var group = new pixi.Container();
        group.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        group.addChild(sprite); root.addChild(group);
      },
      beginPath: function () { path = null; },
      arc: function (x, y, r) { path = { x: x, y: y, r: r }; },
      stroke: function () {
        if (!path) return;
        var shape = new pixi.Graphics().circle(path.x, path.y, path.r).stroke({ color: paint.strokeStyle, alpha: paint.globalAlpha, width: paint.lineWidth });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      }
    };
    ctx = paint;
    try {
      var shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, W, H) : false;
      if (phase === 'doors' || phase === 'vista') drawDoors();
      else drawCabin();
      if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, STEP);
      if (NEU.juice && NEU.juice.end) NEU.juice.end(ctx, shook);
      if (NEU.juice && NEU.juice.overlay) NEU.juice.overlay(ctx, W, H);
    } finally { ctx = old; }
    gfx.present('elevator', canvas);
  }
  /* black keys with a bone edge, dim in the dark; the called floor burns blood red */
  function dressKeys() {
    var ride = phase === 'drop' || phase === 'rise', called = phase === 'cabin' ? '' : phase === 'floor' ? 'elv0' : 'elvQ', look = phase + (ride && light), i, b, on, k;
    if (look === keyLook) return;
    keyLook = look;
    for (i = 0; i < 3; i++) {
      b = document.getElementById(['elv0', 'elvM', 'elvQ'][i]); on = b.id === called;
      k = on ? ['#fff3dc', '#5a1020', '#c8485a', '#7a1c30', '#3a0a16', '#a83048'] : ride && light ? ['#ffb8b0', '#2a0a14', '#7a2434', '#4a1420', '#2a0a14', '#66202e'] :
        ride ? ['#a9a2c4', '#0c0a16', '#4a4260', '#2f2946', '#201c34', '#3e3756'] : ['#f4eee8', '#0e0a1a', '#d8d0d4', '#8a7fa6', '#5a4e7a', '#b8b0c4'];
      b.style.cssText = 'color:' + k[0] + ';background:' + k[1] + ';border-color:' + (on ? k[4] + ' ' + k[5] + ' ' + k[2] + ' ' + k[3] : k[2] + ' ' + k[3] + ' ' + k[4] + ' ' + k[5]) + ';box-shadow:0 0 0 4px #08060f';
    }
  }
  function draw() {
    if (!ctx) return;
    ensureArt();
    if (NEU.gfx) drawPixi();
    if (screen && phase === 'floor' && !screen.textContent) paintFloor();
    if (screen) screen.style.visibility = screen.textContent ? '' : 'hidden';
    dressKeys();
    if (overlay) overlay.lastChild.style.transform = walkDrop() ? 'translateY(' + (walkDrop() / 2.7).toFixed(2) + 'vh)' : '';   /* the keys go down with the desk */
  }
  function paintFloor() {
    screen.textContent = 'YOU ARE ON FLOOR 0';
    if (!NEU.glyph) return;
    var copy = document.createElement('span');
    copy.className = 'glyph__copy';
    copy.textContent = screen.textContent;
    var floor = document.createElement('span');
    floor.className = 'glyph__shape glyph__key';
    floor.setAttribute('aria-hidden', 'true');
    floor.textContent = '0';
    screen.textContent = '';
    screen.appendChild(copy);
    screen.appendChild(floor);
  }
  function getState() {
    if (!live) return null;
    return {
      phase: phase, y: y, door: door, light: light, siren: sirenOn,
      dust: dust.length, gear: gear, piston: piston, mountain: mountain
    };
  }
  function step(dt, key?) {
    var span, raw, u, period;
    if (!live) return null;
    if (key === '0' || key === '?' || key === '-1') press(key);
    if (!live) return null;
    if (dt > 0.05) dt = 0.05;
    if (phase === 'drop' || phase === 'rise' || phase === 'doors') {
      t += dt;
      lightT += dt;
      period = reduced ? 0.7 : 0.4;
      if (lightT >= period) {
        lightT -= period;
        light = !light;
        pulse();
      }
    }
    if (phase === 'drop') {
      span = reduced ? 0.2 : 0.8;
      raw = t / span;
      if (raw > 1) raw = 1;
      y = yFrom + 64 * raw;
      if (t >= span) { phase = 'rise'; t = 0; yFrom = y; }
    } else if (phase === 'rise') {
      span = reduced ? 0.35 : 1.6;
      raw = t / span;
      if (raw > 1) raw = 1;
      u = raw * raw * (3 - 2 * raw);
      y = yFrom + (-96 - yFrom) * u;
      if (t >= span) { phase = 'doors'; t = 0; }
    } else if (phase === 'doors') {
      span = reduced ? 0.4 : 2.8;
      raw = t / span;
      if (raw > 1) raw = 1;
      door = raw;
      piston = raw;
      gear += 1;
      if (dust.length < 36) dust.push({ x: (dust.length * 23 + 40) % W, y: (dust.length * 17 + 24) % (H - 8) });
      if (t >= span) finish();
    } else if (dust.length < 8 && phase !== 'vista') {
      dust.push({ x: (dust.length * 37 + 24) % W, y: 60 + (dust.length * 19) % 140 });
    }
    clock += dt;
    raw = { cabin: 2, floor: 0, drop: 3.4, rise: 4, doors: 4, vista: 4 }[phase];
    needle = reduced ? raw : needle + (raw - needle) * 0.06;
    draw();
    return getState();
  }
  function tick(dtMs) {
    var acc = (tick as any).acc || 0, n = 0;
    if (!live) return;
    if (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) { draw(); return; }
    acc += Math.min(0.25, Math.max(0, dtMs) / 1000);
    while (acc >= STEP && n < 8) { step(STEP); acc -= STEP; n++; }
    (tick as any).acc = acc;
  }
  function open() {
    if (live) close();
    ensure();
    motion();
    reset();
    live = true;
    overlay.hidden = false;
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
    NEU.activeMinigame = 'elevator';
    document.body.classList.add('is-playing');
    if (NEU.kernel) NEU.kernel.push('elevator');
    draw();
    return true;
  }
  function close() {
    if (!live && (!overlay || overlay.hidden)) return;
    live = false;
    stopSiren();
    if (NEU.gfx) NEU.gfx.release('elevator');
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'elevator') NEU.activeMinigame = null;
    if (document.body) document.body.classList.remove('is-playing');
    if (NEU.kernel && NEU.kernel.current() === 'elevator') NEU.kernel.pop();
    /* a finished ride sits live under the cabin (finish() closes it, close() must too) */
    if (NEU.cart && NEU.cart.state && NEU.cart.state.phase === 'done') NEU.cart.close();
  }
  function onKey(e) {
    var routed, k;
    if (!live || e.repeat || e.type !== 'keydown') return;
    routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (routed.swallow) return;
    k = routed.to;
    if (k === '0' || k === 'Digit0') { press('0'); e.preventDefault(); }
    else if (k === '?' || k === '/') { press('?'); e.preventDefault(); }
    else if (k === '-' || k === 'Minus') { press('-1'); e.preventDefault(); }
    else if (k === 'Escape') close();
  }
  window.addEventListener('keydown', onKey);

  NEU.elevator = {
    open: open, close: close, step: step,
    get state() { return getState(); },
    get running() { return live; }
  };
  if (NEU.kernel) NEU.kernel.register('elevator', {
    tick: tick, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'elevator' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
  });
})();
