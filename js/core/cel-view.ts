/* cel-view.js: draws NEU.cel at native 320x180 and scales it up by whole pixels (work order CEL-1, local-only).
   Mapper-shipped art renders from its own PNGs. Game-owned visuals (player, spinners, refills, springs, vanilla tilesets)
   are flat placeholders drawn on the exact hitboxes. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var VW = 320, VH = 180, imgs = {}, imgSrc = new WeakMap(), subTexCache = new WeakMap(), buf = null, bx = null, out = null, ox = null, styleT = 0, host = false;
  var PH = { fg9: '#7a5230', bg1: '#2a2033' };
  function dbgView(msg) { if (NEU.debugger && NEU.debugger.log) NEU.debugger.log('cel-view', msg); else if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) NEU.settings.debug.log('cel-view', msg); }
  /* P1-20 cel fills per colour preset; the hatch direction below already
     twins each colour by shape, so the fill never carries it alone. */
  function celFill(col) {
    var p = (NEU.settings && NEU.settings.colourPreset) || 'standard';
    if (p === 'mono') return col === 'red' ? '#8c8c8c' : col === 'green' ? '#d9d9d9' : '#b3b3b3';
    if (p === 'deuteranopia') return col === 'red' ? '#e08a2e' : col === 'green' ? '#3a86c8' : '#c9a53a';
    if (p === 'tritanopia') return col === 'red' ? '#e0567a' : col === 'green' ? '#2aa198' : '#c9a53a';
    return col === 'red' ? '#a84444' : col === 'green' ? '#43a05a' : '#c9a53a';
  }
  function img(src) {
    if (!imgs[src]) { imgs[src] = new Image(); imgs[src].src = src; imgSrc.set(imgs[src], src); }
    return imgs[src].complete && imgs[src].naturalWidth ? imgs[src] : null;
  }
  function attach(canvas) {
    out = canvas; ox = canvas.getContext('2d');
    buf = document.createElement('canvas'); buf.width = VW; buf.height = VH; bx = buf.getContext('2d');
    resize();
    window.removeEventListener('resize', resize);
    window.addEventListener('resize', resize);
    dbgView('attach map=' + ((NEU.cel && NEU.cel.map && (NEU.cel.map.id || NEU.cel.map.name)) || '-') + ' room=' + ((NEU.cel && NEU.cel.room && NEU.cel.room.name) || '-'));
  }
  function resize() {
    /* integer scale in DEVICE px (engine rule): CSS-integer at fractional DPR made texels fractional device px */
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var sd = Math.max(Math.ceil(dpr), Math.floor(Math.min(window.innerWidth * dpr / VW, window.innerHeight * dpr / VH)));
    out.width = VW * sd; out.height = VH * sd;
    out.style.width = (VW * sd / dpr) + 'px'; out.style.height = (VH * sd / dpr) + 'px';
    if (ox) ox.imageSmoothingEnabled = false;
  }
  function visibleRooms(M, cx, cy) {
    var a = [], i, r;
    for (i = 0; i < M.rooms.length; i++) { r = M.rooms[i]; if (r.x < cx + VW && r.x + r.w > cx && r.y < cy + VH && r.y + r.h > cy) a.push(r); }
    return a;
  }
  function onlyMatch(s, name) {
    if (s.exclude && s.exclude.split(',').indexOf(name) >= 0) return false;
    if (!s.only || s.only === '*') return true;
    var list = s.only.split(','), i;
    for (i = 0; i < list.length; i++) { var o = list[i].trim(); if (o === name || (o.charAt(o.length - 1) === '*' && name.indexOf(o.slice(0, -1)) === 0)) return true; }
    return false;
  }
  function styles(M, fg, cx, cy, room) {
    var i, s, im, x, y, w, h;
    for (i = 0; i < M.styles.length; i++) {
      s = M.styles[i]; if (s.fg !== fg || !onlyMatch(s, room.name) || !(im = img(s.f))) continue;
      w = im.width; h = im.height;
      x = Math.floor(s.x + s.spx * styleT - cx * s.scx); y = Math.floor(s.y + s.spy * styleT - cy * s.scy);
      if (s.lx) { while (x < 0) x += w; while (x > 0) x -= w; }
      if (s.ly) { while (y < 0) y += h; while (y > 0) y -= h; }
      bx.globalAlpha = s.a;
      for (var xx = x; xx < VW; xx += w) { for (var yy = y; yy < VH; yy += h) { bx.drawImage(im, xx, yy); if (!s.ly) break; } if (!s.lx) break; }
      bx.globalAlpha = 1;
    }
  }
  function tiles(M, rooms, layer, cx, cy) {
    var i, j, r, a, ts, im, px, py;
    for (i = 0; i < rooms.length; i++) {
      r = rooms[i]; a = r[layer + 'Art']; if (!a) continue;
      for (j = 0; j < a.length; j += 5) {
        px = r.x + a[j] * 8 - cx; py = r.y + a[j + 1] * 8 - cy;
        if (px <= -8 || py <= -8 || px >= VW || py >= VH) continue;
        ts = a[j + 2];
        if (ts < 0) { bx.fillStyle = PH[layer + String.fromCharCode(a[j + 3])] || 'hsl(' + (a[j + 3] * 47 % 360) + ',25%,' + (layer === 'fg' ? 38 : 18) + '%)'; bx.fillRect(px, py, 8, 8); continue; }
        if ((im = img(M.tilesets[ts]))) bx.drawImage(im, a[j + 3] * 8, a[j + 4] * 8, 8, 8, px, py, 8, 8);
      }
    }
  }
  function decals(rooms, fg, cx, cy) {
    var i, j, d, im;
    for (i = 0; i < rooms.length; i++) for (j = 0; j < rooms[i].decals.length; j++) {
      d = rooms[i].decals[j]; if (!!d.fg !== fg || !(im = img(d.f))) continue;
      bx.save(); bx.translate(Math.floor(d.x - cx), Math.floor(d.y - cy)); if (d.rot) bx.rotate(d.rot * Math.PI / 180); bx.scale(d.sx, d.sy);
      bx.drawImage(im, -im.width / 2, -im.height / 2); bx.restore();
    }
  }
  function entities(ents, cx, cy) {
    var i, e, x, y;
    for (i = 0; i < ents.length; i++) {
      e = ents[i]; x = e.x - cx; y = e.y - cy;
      /* host draw only: a level look may skin an entity at its live bounds (plat.celSkin); the standalone route never calls it */
      if (host && NEU.plat && NEU.plat.celSkin && NEU.plat.celSkin(bx, e, x, y)) continue;
      if (e.t === 'water') { bx.fillStyle = 'rgba(80,160,255,0.35)'; bx.fillRect(x, y, e.w, e.h); bx.fillStyle = 'rgba(200,235,255,0.8)'; bx.fillRect(x, y, e.w, 1); }
      else if (e.t === 'spinner' || e.t === 'rotSpinner' || e.t === 'trkSpinner') {
        bx.fillStyle = e.vis && e.coll ? '#7fe0ff' : '#4a7f99';
        bx.beginPath(); bx.arc(x, y, 6, 0, Math.PI * 2); bx.fill();
        if (e.look !== 'star') bx.fillRect(x - 8, y - 3, 16, 4); else bx.fillRect(x - 5, y - 5, 10, 10);
        if (e.nx !== undefined) { bx.strokeStyle = 'rgba(255,255,255,0.15)'; bx.beginPath(); bx.moveTo(e.nx - cx, e.ny - cy); bx.lineTo(x, y); bx.stroke(); } }
      else if (e.t === 'colorBlock' || e.t === 'clutterDoor' || e.t === 'fakeWall' || e.t === 'clutterCabinet' || e.t === 'door' || e.t === 'lockBlock' || e.t === 'lightningBlock' || e.t === 'movingPlatform' || e.t === 'cloud') {
        if ((e.t === 'fakeWall' && e.broken) || (e.t === 'cloud' && !e.coll)) continue;
        bx.globalAlpha = (e.t === 'colorBlock' && !e.coll) ? 0.18 : 1;
        bx.fillStyle = e.t === 'colorBlock' ? celFill(e.col)
          : e.t === 'clutterDoor' ? '#4a4787' : e.t === 'lightningBlock' ? '#cfe9ef' : '#6b6257';
        bx.fillRect(x, y, e.w, e.h); bx.globalAlpha = 1;
        if (e.t === 'fakeWall' || e.t === 'colorBlock' || e.t === 'lockBlock') { bx.strokeStyle = '#c9b79a'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
        if (e.t === 'colorBlock') {
          /* shape twin: hatch direction per colour (red \, green /, other --), survives greyscale */
          bx.save(); bx.beginPath(); bx.rect(x, y, e.w, e.h); bx.clip();
          bx.strokeStyle = 'rgba(0,0,0,0.35)'; bx.lineWidth = 1; bx.beginPath();
          var hx, hy;
          if (e.col === 'red') { for (hx = x - e.h; hx < x + e.w; hx += 4) { bx.moveTo(hx, y); bx.lineTo(hx + e.h, y + e.h); } }
          else if (e.col === 'green') { for (hx = x; hx < x + e.w + e.h; hx += 4) { bx.moveTo(hx, y); bx.lineTo(hx - e.h, y + e.h); } }
          else { for (hy = y + 2; hy < y + e.h; hy += 4) { bx.moveTo(x, hy); bx.lineTo(x + e.w, hy); } }
          bx.stroke(); bx.restore();
        } }
      else if (e.t === 'lightning') { if (!e.on) continue; bx.fillStyle = '#fff7a0'; bx.fillRect(e.box.x - cx, e.box.y - cy, e.w, e.h); }
      else if (e.t === 'colorSwitch') { bx.strokeStyle = '#e8d05a'; bx.strokeRect(e.x - 8 - cx, e.y - 8 - cy, 16, 16); bx.fillStyle = bx.strokeStyle; bx.fillRect(e.x - 2 - cx, e.y - 2 - cy, 4, 4); }
      else if (e.t === 'key') { if (!e.coll) continue; bx.fillStyle = '#f0d060'; bx.fillRect(x - 4, y - 4, 8, 8); }
      else if (e.t === 'vanillaDecor') { bx.fillStyle = 'rgba(180,180,200,0.28)'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'refill' || e.t === 'dreamRefill') {
        if (!e.coll) { bx.strokeStyle = 'rgba(255,255,255,0.3)'; bx.strokeRect(x - 4, y - 4, 8, 8); continue; }
        bx.fillStyle = e.t === 'dreamRefill' ? '#ffd23a' : e.two ? '#ff6def' : '#5ef05e';
        /* shape twins: double refill = two conjoined diamonds; dream = centre dot */
        var ro = e.two && e.t !== 'dreamRefill' ? [-3.5, 3.5] : [0], ri;
        for (ri = 0; ri < ro.length; ri++) { bx.beginPath(); bx.moveTo(x + ro[ri], y - 6); bx.lineTo(x + ro[ri] + 5, y); bx.lineTo(x + ro[ri], y + 6); bx.lineTo(x + ro[ri] - 5, y); bx.closePath(); bx.fill(); }
        if (e.t === 'dreamRefill') { bx.fillStyle = '#fff'; bx.fillRect(x - 1, y - 1, 2, 2); }
      }
      else if (e.t === 'spring') { bx.fillStyle = e.flash > 0 ? '#fff' : '#e8b42a'; bx.fillRect(e.box.x - cx, e.box.y - cy, e.box.w, e.box.h); }
      else if (e.t === 'jumpThru') { bx.fillStyle = '#c9a56b'; bx.fillRect(x, y, e.w, 2); }
      else if (e.t === 'berry' && !e.got) { bx.fillStyle = e.kind === 'strawberry' ? '#e23b3b' : '#cfd6e0'; bx.beginPath(); bx.arc(x, y, 5, 0, Math.PI * 2); bx.fill(); }
      else if (e.t === 'heart' && e.coll) { bx.fillStyle = '#5ab8ff'; bx.fillRect(x - 6, y - 6, 12, 12); }
      else if (e.t === 'zipMover' || e.t === 'switchGate') { bx.strokeStyle = 'rgba(255,255,255,0.25)'; bx.beginPath(); bx.moveTo(e.x0 + e.w / 2 - cx, e.y0 + e.h / 2 - cy); bx.lineTo(e.nx + e.w / 2 - cx, e.ny + e.h / 2 - cy); bx.stroke();
        bx.fillStyle = e.t === 'zipMover' ? '#3d3329' : '#5a4d6e'; bx.fillRect(x, y, e.w, e.h); bx.fillStyle = e.t === 'zipMover' ? (e.cs > 0 ? '#e85d3a' : '#69d16b') : (e.cs !== 0 ? '#f141df' : '#5fcde4'); bx.fillRect(x + e.w / 2 - 2, y + e.h / 2 - 2, 4, 4); }
      else if (e.t === 'dashBlock') { if (e.broken) { bx.fillStyle = 'rgba(122,106,88,0.28)'; bx.fillRect(x + 2, y + 2, e.w - 4, e.h - 4); bx.strokeStyle = 'rgba(201,183,154,0.45)'; bx.strokeRect(x + 2.5, y + 2.5, e.w - 5, e.h - 5); }
        else { bx.fillStyle = '#7a6a58'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#c9b79a'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); } }
      else if (e.t === 'touchSwitch') { bx.strokeStyle = e.on ? '#f141df' : '#5fcde4'; bx.strokeRect(x - 7.5, y - 7.5, 15, 15); bx.fillStyle = bx.strokeStyle; bx.fillRect(x - 2, y - 2, 4, 4); }
      else if (e.t === 'floaty') { bx.fillStyle = '#6b7a8a'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'crumble') { if (!e.coll) continue; bx.fillStyle = e.cs === 1 ? '#e8d27a' : '#8a7a5c'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'sideJT') { bx.fillStyle = '#c9a56b'; bx.fillRect(e.allowLR ? x + 2 : x, y, 2, e.h); }
      else if (e.t === 'bubbleRegion') { bx.strokeStyle = 'rgba(255,120,220,0.6)'; bx.beginPath(); bx.arc(x + e.w / 2, y + e.h / 2, e.w / 2, 0, Math.PI * 2); bx.stroke(); }
      else if (e.t === 'fakeWall') { if (e.gone) continue; bx.fillStyle = 'rgba(190,150,110,0.35)'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'fallingBlock' && !e.gone) { bx.fillStyle = '#8a6a48'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#c2a276'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'wallBooster') { bx.fillStyle = e.ice ? '#8fd8ff' : '#ff9a3c'; bx.fillRect(x, y, e.w, e.h); bx.fillStyle = e.ice ? '#d8f3ff' : '#ffd27a'; bx.fillRect(x, y, e.w, 2); }
      else if (e.t === 'crumbleWall' && !e.gone) { bx.fillStyle = e.on ? '#6a5a4a' : '#9c8260'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#4a3a2a'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'dashSwitch') { bx.fillStyle = e.on ? '#f141df' : '#e8c84a'; bx.fillRect(x + 1, y + 1, e.w - 2, e.h - 2); }
      else if (e.t === 'templeGate') { bx.fillStyle = e.opened ? 'rgba(90,80,110,0.35)' : '#6b5f7a'; bx.fillRect(x, y, e.w, e.h); bx.fillStyle = '#181428'; bx.fillRect(x, y, e.w, 4); }
      else if (e.t === 'dreamBlock' && !e.gone) { bx.fillStyle = 'rgba(90,200,255,0.35)'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#bff0ff'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'lightning') { bx.fillStyle = e.on ? 'rgba(120,240,230,0.7)' : 'rgba(120,240,230,0.12)'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'badelineBoost') { bx.fillStyle = '#ff8fd0'; bx.beginPath(); bx.arc(x, y, 6, 0, Math.PI * 2); bx.fill();
        if (e.nodes) for (var q = 1; q < e.nodes.length; q++) { bx.strokeStyle = 'rgba(255,143,208,0.25)'; bx.beginPath(); bx.moveTo(e.nodes[q-1][0]-cx, e.nodes[q-1][1]-cy); bx.lineTo(e.nodes[q][0]-cx, e.nodes[q][1]-cy); bx.stroke(); } }
      else if (e.t === 'spikes') { if (e.gone) continue; var b = e.box, n2, k2, s2 = 8; bx.fillStyle = '#d8dde6'; bx.beginPath();
        if (e.d === 'U' || e.d === 'D') { n2 = Math.max(1, Math.round(b.w / s2)); for (k2 = 0; k2 < n2; k2++) { var x0 = b.x - cx + k2 * s2, yb = e.d === 'U' ? b.y + b.h - cy : b.y - cy, yt = e.d === 'U' ? yb - 4 : yb + 4; bx.moveTo(x0, yb); bx.lineTo(x0 + 4, yt); bx.lineTo(x0 + 8, yb); } }
        else { n2 = Math.max(1, Math.round(b.h / s2)); for (k2 = 0; k2 < n2; k2++) { var y0 = b.y - cy + k2 * s2, xb = e.d === 'L' ? b.x + b.w - cx : b.x - cx, xt = e.d === 'L' ? xb - 4 : xb + 4; bx.moveTo(xb, y0); bx.lineTo(xt, y0 + 4); bx.lineTo(xb, y0 + 8); } }
        bx.fill(); }
      else if ((e.t === 'exitBlock' || e.t === 'barrier') && e.coll && e.t === 'exitBlock') { bx.fillStyle = '#6b5f7a'; bx.fillRect(x, y, e.w, e.h); }
      /* Spring Collab 2020: base-game entities, flat placeholders on exact hitboxes */
      else if (e.t === 'dreamBlock' && e.coll) { bx.fillStyle = '#3a3a5c'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#7a6ad0'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'blockField') { bx.strokeStyle = 'rgba(255,200,80,0.4)'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'swapBlock' && !e.gone) { bx.fillStyle = '#7a5a8a'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#d0a0e0'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'booster' && !e.gone) { bx.fillStyle = e.red ? '#ff5a5a' : '#5ab8ff'; bx.beginPath(); bx.arc(x, y, 7, 0, Math.PI * 2); bx.fill();
        /* shape twin: single chevron = short hop, double = indefinite */
        bx.strokeStyle = '#fff'; bx.lineWidth = 1.5; bx.beginPath();
        bx.moveTo(x - 3, y + 2); bx.lineTo(x, y - 1); bx.lineTo(x + 3, y + 2);
        if (e.red) { bx.moveTo(x - 3, y + 5); bx.lineTo(x, y + 2); bx.lineTo(x + 3, y + 5); }
        bx.stroke(); }
      else if (e.t === 'dashSwitch') { bx.fillStyle = e.on ? '#ffd23a' : '#88a0b0'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'seeker' && !e.gone) { bx.fillStyle = '#ff8a3a'; bx.beginPath(); bx.arc(x, y, 6, 0, Math.PI * 2); bx.fill(); bx.fillStyle = '#fff'; bx.beginPath(); bx.arc(x, y, 2, 0, Math.PI * 2); bx.fill(); }
      else if (e.t === 'seekerBarrier') { bx.fillStyle = 'rgba(120,180,255,0.25)'; bx.fillRect(x, y, e.w, e.h); }
      else if (e.t === 'templeGate' && !e.gone) { bx.fillStyle = '#5a4d3a'; bx.fillRect(x, y, e.w, e.h); bx.fillStyle = '#d0b070'; bx.fillRect(x, y, 4, e.h); }
      else if (e.t === 'templeCrackedBlock' && !e.gone) { bx.fillStyle = '#8a7050'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#c0a070'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if ((e.t === 'trackSpinner' || e.t === 'rotateSpinner') && !e.gone) { bx.fillStyle = '#7fe0ff'; bx.beginPath(); bx.arc(x, y, 6, 0, Math.PI * 2); bx.fill(); }
      else if (e.t === 'fakeWall' && !e.gone) { bx.fillStyle = '#6a6a7a'; bx.fillRect(x, y, e.w, e.h); bx.strokeStyle = '#9090a0'; bx.strokeRect(x + 0.5, y + 0.5, e.w - 1, e.h - 1); }
      else if (e.t === 'lockBlock' && !e.gone) { bx.fillStyle = e.open ? 'rgba(150,150,100,0.3)' : '#b0a050'; bx.fillRect(x, y, 16, 16); }
      else if (e.t === 'key' && !e.gone) { bx.fillStyle = '#ffd23a'; bx.fillRect(x - 5, y - 7, 10, 14); }
    }
  }
  function player(p, cx, cy, S) {
    var hb = p.hb, x = p.x + hb[2] - cx, y = p.y + hb[3] - cy;
    bx.fillStyle = p.dead ? 'rgba(255,80,80,0.4)' : p.st === S.TUNNEL ? '#ffe46b' : p.dashes > 1 ? '#ff6def' : p.dashes ? '#ac3232' : '#44b7ff';
    bx.fillRect(x, y, hb[0], hb[1]);
    bx.fillStyle = '#fff'; bx.fillRect(p.facing > 0 ? x + hb[0] - 2 : x + 1, y + 2, 1, 1);
    /* shape twin: dash pips above the player, one filled per dash left */
    var nd = Math.max(0, Math.min(2, p.dashes | 0)), pi2, pcx = x + hb[0] / 2;
    for (pi2 = 0; pi2 < 2; pi2++) {
      var px2 = pcx + (pi2 === 0 ? -4 : 4), py2 = y - 5;
      bx.beginPath(); bx.moveTo(px2, py2 - 3); bx.lineTo(px2 + 3, py2); bx.lineTo(px2, py2 + 3); bx.lineTo(px2 - 3, py2); bx.closePath();
      if (pi2 < nd) { bx.fillStyle = '#fff'; bx.fill(); }
      else { bx.strokeStyle = 'rgba(255,255,255,0.45)'; bx.lineWidth = 1; bx.stroke(); }
    }
  }
  function drawPixi(M, p, C, cx, cy, rooms, room) {
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('cel');
    var old = root.removeChildren(), i;
    for (i = 0; i < old.length; i++) old[i].destroy({ children: true, context: true });
    var stage = new pixi.Container();
    var scale = out.width / VW || 1;
    stage.scale.set(scale, scale);
    root.addChild(stage);
    var curGfx: any = null, m = [1, 0, 0, 1, 0, 0], stack: any[] = [], pathOps: any[] = [];
    function isIdentity() {
      return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0;
    }
    function ensureGfx() {
      if (isIdentity()) {
        if (!curGfx) { curGfx = new pixi.Graphics(); stage.addChild(curGfx); }
        return curGfx;
      }
      curGfx = null;
      var g = new pixi.Graphics();
      g.setFromMatrix(new pixi.Matrix(m[0], m[1], m[2], m[3], m[4], m[5]));
      stage.addChild(g);
      return g;
    }
    function applyPath(g) {
      if (pathOps.length === 1 && pathOps[0][0] === 'a' && Math.abs(Math.abs(pathOps[0][5] - pathOps[0][4]) - Math.PI * 2) < 1e-6) {
        if (pathOps[0][3] > 0) g.circle(pathOps[0][1], pathOps[0][2], pathOps[0][3]);
        return;
      }
      for (var k = 0; k < pathOps.length; k++) {
        var op = pathOps[k];
        if (op[0] === 'm') g.moveTo(op[1], op[2]);
        else if (op[0] === 'l') g.lineTo(op[1], op[2]);
        else if (op[0] === 'c') g.closePath();
        else if (op[0] === 'a') g.arc(op[1], op[2], op[3], op[4], op[5], op[6]);
      }
    }
    var paint: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      save: function () {
        stack.push({ m: m.slice(), fillStyle: paint.fillStyle, strokeStyle: paint.strokeStyle, globalAlpha: paint.globalAlpha, lineWidth: paint.lineWidth });
      },
      restore: function () {
        var st = stack.pop();
        if (!st) return;
        m = st.m; paint.fillStyle = st.fillStyle; paint.strokeStyle = st.strokeStyle; paint.globalAlpha = st.globalAlpha; paint.lineWidth = st.lineWidth;
      },
      translate: function (x, y) { m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; },
      rotate: function (rad) {
        var cs = Math.cos(rad), sn = Math.sin(rad);
        var na = m[0] * cs + m[2] * sn, nb = m[1] * cs + m[3] * sn;
        var nc = m[2] * cs - m[0] * sn, nd = m[3] * cs - m[1] * sn;
        m[0] = na; m[1] = nb; m[2] = nc; m[3] = nd;
      },
      scale: function (sx, sy) { m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; },
      fillRect: function (x, y, w, h) {
        if (!w || !h || paint.globalAlpha <= 0) return;
        if (w < 0) { x += w; w = -w; }
        if (h < 0) { y += h; h = -h; }
        ensureGfx().rect(x, y, w, h).fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
      },
      strokeRect: function (x, y, w, h) {
        if ((!w && !h) || paint.globalAlpha <= 0) return;
        if (w < 0) { x += w; w = -w; }
        if (h < 0) { y += h; h = -h; }
        ensureGfx().rect(x, y, w, h).stroke({ color: paint.strokeStyle, alpha: paint.globalAlpha, width: paint.lineWidth });
      },
      beginPath: function () { pathOps = []; },
      moveTo: function (x, y) { pathOps.push(['m', x, y]); },
      lineTo: function (x, y) { pathOps.push(['l', x, y]); },
      closePath: function () { pathOps.push(['c']); },
      arc: function (x, y, r, a0, a1, ccw) { pathOps.push(['a', x, y, r, a0, a1, !!ccw]); },
      fill: function () {
        if (!pathOps.length || paint.globalAlpha <= 0) return;
        var g = ensureGfx();
        applyPath(g);
        g.fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
      },
      stroke: function () {
        if (!pathOps.length || paint.globalAlpha <= 0) return;
        var g = ensureGfx();
        applyPath(g);
        g.stroke({ color: paint.strokeStyle, alpha: paint.globalAlpha, width: paint.lineWidth });
      },
      drawImage: function (im) {
        curGfx = null;
        if (!im || paint.globalAlpha <= 0) return;
        var src = imgSrc.get(im);
        if (!src) return;
        var imW = im.naturalWidth || im.width, imH = im.naturalHeight || im.height;
        if (!imW || !imH) return;
        var baseTex = gfx.texture('cel/img/' + src, function () {
          var c = document.createElement('canvas');
          c.width = imW; c.height = imH;
          c.getContext('2d').drawImage(im, 0, 0);
          return c;
        });
        baseTex.source.scaleMode = 'nearest';
        var sx = 0, sy = 0, sw = imW, sh = imH, dx, dy, dw = imW, dh = imH;
        if (arguments.length === 3) {
          dx = arguments[1]; dy = arguments[2];
        } else if (arguments.length === 5) {
          dx = arguments[1]; dy = arguments[2]; dw = arguments[3]; dh = arguments[4];
        } else {
          sx = arguments[1]; sy = arguments[2]; sw = arguments[3]; sh = arguments[4];
          dx = arguments[5]; dy = arguments[6]; dw = arguments[7]; dh = arguments[8];
        }
        var tex = baseTex;
        if (sx !== 0 || sy !== 0 || sw !== imW || sh !== imH) {
          if (sx < 0 || sy < 0 || sx >= imW || sy >= imH) return;
          if (sx + sw > imW) sw = imW - sx;
          if (sy + sh > imH) sh = imH - sy;
          if (sw <= 0 || sh <= 0) return;
          var bySource = subTexCache.get(baseTex.source);
          if (!bySource) { bySource = new Map(); subTexCache.set(baseTex.source, bySource); }
          var key = sx + ',' + sy + ',' + sw + ',' + sh;
          tex = bySource.get(key);
          if (!tex) {
            tex = new pixi.Texture({ source: baseTex.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
            bySource.set(key, tex);
          }
        }
        var sprite = new pixi.Sprite(tex);
        sprite.alpha = paint.globalAlpha;
        if (isIdentity()) {
          sprite.position.set(dx, dy);
          if (dw !== sw || dh !== sh) { sprite.width = dw; sprite.height = dh; }
        } else {
          var kx = sw ? dw / sw : 1, ky = sh ? dh / sh : 1;
          sprite.setFromMatrix(new pixi.Matrix(
            m[0] * kx, m[1] * kx, m[2] * ky, m[3] * ky,
            m[4] + m[0] * dx + m[2] * dy,
            m[5] + m[1] * dx + m[3] * dy
          ));
        }
        stage.addChild(sprite);
      }
    };
    var keep = bx;
    bx = paint;
    try {
      bx.fillStyle = '#0b0a12'; bx.fillRect(0, 0, VW, VH);
      styles(M, false, cx, cy, room);
      tiles(M, rooms, 'bg', cx, cy);
      decals(rooms, false, cx, cy);
      entities(C.ents, cx, cy);
      player(p, cx, cy, C.STATES);
      tiles(M, rooms, 'fg', cx, cy);
      decals(rooms, true, cx, cy);
      styles(M, true, cx, cy, room);
    } finally {
      bx = keep;
    }
    gfx.present('cel', out);
  }
  function draw(dt) {
    var C = NEU.cel, M = C.map, L = C.level, p = C.player;
    if (!M || !out) return;
    styleT += dt || 0;
    var cx = Math.floor(L.cam.x), cy = Math.floor(L.cam.y), rooms = visibleRooms(M, cx, cy), room = C.room;
    if (!NEU.gfx) return;
    drawPixi(M, p, C, cx, cy, rooms, room);
  }
  /* host draw: the same entity art onto another canvas (plat.js), native px scaled by k, camera in the host's px */
  function drawEnts(ctx, camX, camY, k) {
    var C = NEU.cel, keep = bx;
    if (!C.ents) return;
    bx = ctx; host = true; ctx.save(); ctx.translate(-camX, -camY); ctx.scale(k, k);
    try { entities(C.ents, 0, 0); } finally { ctx.restore(); bx = keep; host = false; }
  }
  NEU.celView = { attach: attach, draw: draw, drawEnts: drawEnts };
})();
