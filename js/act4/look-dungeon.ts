/* look-dungeon.ts: what the dungeon still draws through plat's 2D context, over its stone: the sheets of its foes, the HUD line and the map, the props of the hut
   and the tutorial, the kernel's own pieces in the crypt. The stone, the light, the water and everything with a rule are js/dungeon/gfx (Pixi, layer.ts).
   Every foe reads its sheet from NEU.dgSheets; a sheet that is not on disk yet draws a LOUD magenta box. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var P = NEU.plat;
  if (!P || !P._kinds || !P.spr) return;
  var kinds = P._kinds, T = 16, INK = '#12081E', MAG = '#FF00FF', MAGD = '#9A009A';
  var FONT = '16px "Pixelify Sans"';
  function reducedNow() { return P.reduced(); }
  /* Some externally prepared PNGs have an opaque black matte instead of
     transparent pixels. Clean only NPC and effect sheets, only when a
     frame's border is predominantly opaque black. Flood filling from the
     border preserves isolated black outlines/eyes inside the silhouette.
     Tiles and background walls are never keyed: black belongs in those. */
  var cleaned = {};
  function isActorSheet(k) {
    return /^dg(?:Keeper|Skull|Bones|BoneLee|Paladin|Sniper|Tactic|Commando|Necro|Ragged|Diabol|Warlock|Phantom|Spirit|Ball|Wheel|Hammer|Link|Fx)/.test(k);
  }
  function cleanMatte(im, sh) {
    var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
    var fw = sh.fw || w, fh = sh.fh || h;
    if (!w || !h || fw > w || fh > h) return im;
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext && cv.getContext('2d');
    if (!g || !g.drawImage || !g.getImageData || !g.putImageData) return im;
    try {
      g.drawImage(im, 0, 0);
      var id = g.getImageData(0, 0, w, h), d = id.data, changed = false;
      if (!d || d.length !== w * h * 4) return im;
      var cols = Math.floor(w / fw), rows = Math.floor(h / fh), col, row, x0, y0, x, y, n, dark, pos, q, seen, head, v;
      function black(px) {
        var j = px * 4;
        return d[j + 3] >= 250 && d[j] <= 12 && d[j + 1] <= 12 && d[j + 2] <= 12;
      }
      for (row = 0; row < rows; row++) for (col = 0; col < cols; col++) {
        x0 = col * fw; y0 = row * fh; n = 0; dark = 0;
        for (x = 0; x < fw; x++) {
          n += 2;
          if (black(y0 * w + x0 + x)) dark++;
          if (black((y0 + fh - 1) * w + x0 + x)) dark++;
        }
        for (y = 1; y < fh - 1; y++) {
          n += 2;
          if (black((y0 + y) * w + x0)) dark++;
          if (black((y0 + y) * w + x0 + fw - 1)) dark++;
        }
        if (!n || dark / n < 0.80) continue;
        q = []; seen = new Uint8Array(fw * fh); head = 0;
        function push(xx, yy) {
          if (xx < 0 || yy < 0 || xx >= fw || yy >= fh) return;
          var p = yy * fw + xx;
          if (seen[p] || !black((y0 + yy) * w + x0 + xx)) return;
          seen[p] = 1; q.push(p);
        }
        for (x = 0; x < fw; x++) { push(x, 0); push(x, fh - 1); }
        for (y = 1; y < fh - 1; y++) { push(0, y); push(fw - 1, y); }
        while (head < q.length) {
          v = q[head++]; x = v % fw; y = (v / fw) | 0;
          pos = ((y0 + y) * w + x0 + x) * 4;
          d[pos] = d[pos + 1] = d[pos + 2] = d[pos + 3] = 0;
          push(x - 1, y); push(x + 1, y); push(x, y - 1); push(x, y + 1);
        }
        if (q.length) changed = true;
      }
      if (changed) { g.putImageData(id, 0, 0); (cv as any).__neuStatic = true; return cv; }
    } catch (e) { /* cross-origin or unsupported canvas: use original PNG */ }
    return im;
  }
  function sheet(k) {
    var sh = NEU.dgSheets && NEU.dgSheets[k], im;
    if (!sh || !NEU.sheetReady) return null;
    im = NEU.sheetImg(sh.src);
    im = NEU.sheetReady(sh);
    if (!im || !isActorSheet(k)) return im;
    if (!cleaned[sh.src] || cleaned[sh.src].original !== im) {
      cleaned[sh.src] = { original: im, result: cleanMatte(im, sh) };
    }
    return cleaned[sh.src].result;
  }
  /* still on its way: leave the spot empty for those frames; the box is for a sheet that is really missing */
  function loading(k) { var sh = NEU.dgSheets && NEU.dgSheets[k], im = sh && NEU.sheetImg ? NEU.sheetImg(sh.src) : null; return !!im && im.complete === false; }
  function mag(c, x, y, w, h) { c.fillStyle = MAG; c.fillRect(x | 0, y | 0, w, h); c.fillStyle = MAGD; c.fillRect(x | 0, (y | 0) + h - 1, w, 1); c.fillRect((x | 0) + w - 1, y | 0, 1, h); }
  /* Source frame in pixels; flip and rotation share the exact frame centre.
     Never sample outside an atlas or interpolate pixel art. */
  function cut(c, k, fx, fy, w, h, x, y, flip?, rot?) {
    var im = sheet(k), iw = im && (im.naturalWidth || im.width), ih = im && (im.naturalHeight || im.height);
    if (!im && loading(k)) return false;
    if (!im || fx < 0 || fy < 0 || fx + w > iw || fy + h > ih) { mag(c, x, y, w, h); return false; }
    c.save();
    c.imageSmoothingEnabled = false;
    if (rot) {
      c.translate(Math.round(x + w / 2), Math.round(y + h / 2));
      c.rotate(rot);
      if (flip) c.scale(-1, 1);
      c.drawImage(im, fx, fy, w, h, -w / 2, -h / 2, w, h);
    } else if (flip) {
      c.translate(Math.round(x) + w, Math.round(y));
      c.scale(-1, 1);
      c.drawImage(im, fx, fy, w, h, 0, 0, w, h);
    } else c.drawImage(im, fx, fy, w, h, Math.round(x), Math.round(y), w, h);
    c.restore();
    return true;
  }
  function rc(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); }

  /* ── HUD: the depth line top-left. Hearts, TP and the slots are the docked bar (tphud.js), one display each ─ */
  function hud(c, L, view, now, a) {
    var s = P.state, y = a.y0 + 12, z, depth;
    if (!s || (L.frame && L.frame())) return;   /* a boss fight has its own bar up here */
    z = L.zoneAt(s.x, s.y - 11);
    depth = Math.round((s.y / T - 15) * 2);
    if (depth > 0 && z && z.n > 0) depth += z.n * 2;
    c.font = FONT; c.textBaseline = 'top'; c.textAlign = 'left';
    var label = L.id === 't0' ? 'training room' : depth > 0 ? depth + "' underground" : 'surface';
    c.fillStyle = INK; c.fillText(label, Math.round(a.x0 + 13), Math.round(y + 1));
    c.fillStyle = '#E8DCC8'; c.fillText(label, Math.round(a.x0 + 12), Math.round(y));
    if (z) { c.fillStyle = '#8A7A9A'; c.fillText(z.id, Math.round(a.x0 + 12), Math.round(y + 18)); }
    if (L.id === 'dgn' && NEU.dungeon && NEU.dungeon.mapOpen) minimap(c, L, a);
  }
  /* MAP REVEAL (WO-DGN): a key-toggled panel (no corner button). Cells light up
     as you pass, each in its zone's colour; stands that burn are dots. One map cell = 4x4 tiles. */
  var ZCOL = ['#565A7A', '#765246', '#705E68', '#4E46A0', '#765844', '#7A625C', '#2E5260', '#847668', '#663A4A', '#5C5E58', '#4A3E70', '#8A4A70'];
  function zoneCol(i, j) {   /* the zone most of the cell's air belongs to; the hut and the turf are the spire's */
    var Z = NEU.dgnMap && NEU.dgnMap.zone, x, y, z;
    for (y = 1; Z && y < 4; y += 2) for (x = 1; x < 4; x += 2) { z = Z[j * 4 + y] ? Z[j * 4 + y][i * 4 + x] : -1; if (z >= 0) return ZCOL[z]; }
    return ZCOL[0];
  }
  function minimap(c, L, a) {
    var seen = NEU.dungeon.mapSeen || {}, s = P.state;
    var cs = 3, cols = Math.ceil(L.w / 4), rows = Math.ceil(L.h / 4);
    var pw = cols * cs + 10, ph = rows * cs + 26, px = a.x1 - pw - 12, py = a.y0 + 72;   /* under the difficulty tag */
    var i, j, k, key, ents = L.entities || [], e, ex, ey;
    c.fillStyle = '#0A0714'; c.fillRect(px, py, pw, ph);
    c.fillStyle = '#5A5468'; c.fillRect(px, py, pw, 2); c.fillRect(px, py + ph - 2, pw, 2);   /* the boss bar's frame grey, 2 px like the combat panels */
    c.fillRect(px, py, 2, ph); c.fillRect(px + pw - 2, py, 2, ph);
    c.font = FONT; c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillStyle = '#C8BCE0'; if (NEU.glyph && NEU.glyph.compact()) { if (c.__pixi && NEU.gfx && NEU.glyph.drawPixi) NEU.glyph.drawPixi(c.__pixi, 'map', px + 5, py + 5, '#C8BCE0'); c.fillText(NEU.glyph.key('e'), px + 25, py + 5); }
    else c.fillText('MAP  ' + (NEU.keys ? NEU.keys.label('e') : 'e'), px + 5, py + 5);
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      key = i + ',' + j;
      if (!seen[key]) continue;
      c.fillStyle = zoneCol(i, j);
      c.fillRect(px + 5 + i * cs, py + 21 + j * cs, cs, cs);
    }
    for (k = 0; k < ents.length; k++) {
      e = ents[k];
      if (e.t !== 'stand' || !e.on) continue;
      ex = px + 5 + Math.floor(e.x / 4) * cs; ey = py + 21 + Math.floor(e.y / 4) * cs;
      c.fillStyle = '#FFD36A'; c.fillRect(ex, ey, 2, 2);
    }
    if (s) { c.fillStyle = '#FFFFFF'; c.fillRect(px + 5 + Math.floor(s.x / T / 4) * cs, py + 21 + Math.floor((s.y - 11) / T / 4) * cs, 2, 2); }
  }

  var prevBack = P.backdrop;
  P.backdrop = function (c, cx, cy, L, now, a) {   /* the scene paints its own sky */
    if (!L || L.tileset !== 'dungeon') { if (prevBack) prevBack(c, cx, cy, L, now, a); return; }
    c.fillStyle = '#05030A'; c.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
  };
  var prevHud = P.hud;
  P.hud = function (c, L, view, now, a) { if (L && L.tileset === 'dungeon') return hud(c, L, view, now, a); if (prevHud) prevHud(c, L, view, now, a); };
  var prevSkin = P.skin;
  P.skin = function (L) {
    if (L && L.tileset === 'dungeon') return { key: 'dgn', ink: INK, deep: '#0B1024', base: '#2B3A67', light: '#3E5490', rim: '#6A82C4' };
    return prevSkin ? prevSkin(L) : null;
  };

  /* ── entity looks: sheet props, story props ───────────────────────── */
  /* gilt frame, a mountain inside: the one prop that opens the cart */
  function paintingSpr() {
    return P.spr('dpaint', 16, 16, function (R) {
      R(0, 0, 16, 16, '#8A6820'); R(1, 1, 14, 14, '#E8C85A'); R(2, 2, 12, 12, '#6A5018'); R(3, 3, 10, 10, '#F4E0A0');
      R(4, 4, 8, 8, '#7EB0D8'); R(4, 9, 8, 3, '#3A6A40'); R(6, 6, 4, 5, '#5A7A68'); R(7, 5, 2, 2, '#E8EEF2');
      R(1, 1, 2, 2, '#FFF4C8'); R(13, 1, 2, 2, '#FFF4C8'); R(1, 13, 2, 2, '#FFF4C8'); R(13, 13, 2, 2, '#FFF4C8');
    });
  }
  function kd(name) { return kinds[name] || (kinds[name] = {}); }
  function inDungeon() { var L = P.level0(); return !!L && L.tileset === 'dungeon'; }
  /* Sleek carved gothic wall-plaque for t0 tutorial stations (replaces the outdoor wooden signpost). */
  function tPlaqueSpr(key) {
    return P.spr('tplq_' + key, 14, 14, function (R) {
      /* dark obsidian bevelled stone tablet */
      R(1, 0, 12, 14, INK); R(0, 1, 14, 12, INK);
      R(1, 1, 12, 12, '#28223A'); R(1, 1, 12, 1, '#4C4268'); R(1, 1, 1, 12, '#3C3454');
      R(1, 12, 12, 1, '#161124'); R(12, 1, 1, 12, '#161124');
      R(2, 2, 10, 10, '#1B152A');
      /* corner studs */
      R(2, 2, 1, 1, '#685E88'); R(11, 2, 1, 1, '#685E88'); R(2, 11, 1, 1, '#685E88'); R(11, 11, 1, 1, '#685E88');
      /* crisp verb glyph in glowing cyan/gold */
      var g = '#8CE8FF', hi = '#E8FFFF', au = '#FFD36A';
      if (key === 'jump') {
        R(6, 3, 2, 8, g); R(5, 4, 4, 2, g); R(4, 5, 6, 1, g); R(6, 3, 2, 2, hi);
      } else if (key === 'dash') {
        R(3, 6, 8, 2, g); R(8, 4, 2, 6, g); R(10, 5, 1, 4, hi); R(3, 6, 3, 1, hi);
      } else if (key === 'crate') {
        R(4, 9, 2, 2, g); R(5, 8, 2, 2, g); R(6, 7, 2, 2, g); R(7, 6, 2, 2, g); R(8, 4, 2, 3, hi); R(9, 4, 1, 1, hi);
      } else if (key === 'armour') {
        R(6, 3, 2, 8, au); R(3, 6, 8, 2, au); R(5, 5, 4, 4, '#FFF4B8'); R(6, 6, 2, 2, '#FFFFFF');
      } else if (key === 'shot') {
        R(4, 5, 6, 4, g); R(5, 4, 4, 6, g); R(6, 5, 3, 3, hi); R(3, 7, 2, 1, '#3AA8CC');
      } else if (key === 'spell') {
        R(6, 3, 2, 8, '#FF7AC4'); R(4, 5, 6, 4, '#FF7AC4'); R(5, 5, 4, 3, '#FFC8E8'); R(6, 6, 2, 2, '#FFFFFF');
      } else {
        /* chest / equip */
        R(4, 5, 6, 5, au); R(4, 5, 6, 1, '#FFF4B8'); R(4, 7, 6, 1, '#6A4C10'); R(6, 7, 2, 2, '#FFFFFF');
      }
    });
  }
  kd('sign').draw = function (c, x, y, e) {
    if (e && e.key) {
      var s = tPlaqueSpr(e.key), py = e.key === 'dash' ? y - 15 : y - 24;
      c.drawImage(s.cv, 0, 0, 14, 14, x + 1, py, 14, 14);
      return;
    }
    cut(c, 'dgSign', 0, 0, 32, 32, x - 8, y - 16);
  };
  kd('keeper').draw = function (c, x, y) { cut(c, 'dgKeeper', 0, 0, 40, 56, x - 12, y + 16 - 56); };
  /* the painting hangs IN the wall: a dark niche recess, a dust sheet over it
     until painting_found, then the gilt frame. The Z prompt floats above in
     reach (same band plat.js uses for the touch), drawn through engine-look so
     a rebound key shows its own letter. */
  kd('painting').draw = function (c, x, y, e, now) {
    var found = !!(NEU.save && NEU.save.flagged && NEU.save.flagged('painting_found'));
    var s;
    c.fillStyle = '#0A0614'; c.fillRect(x - 2, y - 2, 20, 20);
    c.fillStyle = '#1A1028'; c.fillRect(x - 1, y - 1, 18, 18);
    if (found) { s = paintingSpr(); c.drawImage(s.cv, x, y); }
    else {
      c.fillStyle = '#5A5664'; c.fillRect(x - 1, y - 1, 18, 20);
      c.fillStyle = '#77727E'; c.fillRect(x - 1, y - 1, 18, 1);
      c.fillStyle = '#46424E';
      c.fillRect(x + 2, y, 1, 18); c.fillRect(x + 7, y, 1, 18); c.fillRect(x + 12, y, 1, 18);
      c.fillStyle = INK; c.fillRect(x - 1, y + 17, 18, 1);
    }
  };
  /* the key cap goes over every actor */
  function paintingPrompt(c, cx, cy, L, now) {
    var i, e, h = P.state, ex, ey;
    if (!h || !NEU.engineLook || !NEU.engineLook.drawPrompt || P.replaying()) return;
    for (i = 0; i < L.entities.length; i++) {
      e = L.entities[i];
      if (e.t !== 'painting' || e.dead) continue;
      ex = (e.x + 0.5) * T; ey = (e.y + 1) * T;
      if (Math.abs(h.x - ex) <= 22 && Math.abs((h.y - 11) - (ey - 8)) <= 48)
        if (c.__pixi && NEU.gfx && NEU.engineLook.drawPromptPixi) NEU.engineLook.drawPromptPixi(c.__pixi, e.x * T - cx + 8, e.y * T - cy - 3, 1, now);
    }
  }
  var prevFg2 = P.foreground;
  P.foreground = function (c, cx, cy, L, now, a) {
    if (prevFg2) prevFg2(c, cx, cy, L, now, a);
    if (L && L.tileset === 'dungeon') paintingPrompt(c, cx, cy, L, now);
  };
  kd('bossbar').draw = kd('bossdoor').draw = function () {};   /* the scene paints the bone door */
  /* the rematch plinth: a cold stone step with an ecto flame. Only a cleared save ever sees it. */
  kd('rematch').draw = function (c, x, y, e, now) {
    var f = reducedNow() ? 0 : ((now / 200) | 0) % 4, up = f === 1 || f === 3 ? 1 : 0;
    P.fr(c, x + 1, y + 8, 14, 8, INK); P.fr(c, x + 2, y + 9, 12, 7, '#4A4660'); P.fr(c, x + 2, y + 9, 12, 2, '#8E88AC'); P.fr(c, x + 2, y + 14, 12, 2, '#2A2640');
    P.fr(c, x + 4, y + 5, 8, 4, INK); P.fr(c, x + 5, y + 6, 6, 3, '#6A6488');
    P.glow(c, x + 8, y - 2, 44, '#7FE3C4', 0.28);
    P.fr(c, x + 5, y - 3 - up, 6, 9, '#2E9A86'); P.fr(c, x + 6, y - 8 - up, 4, 6, '#2E9A86'); P.fr(c, x + 6, y - 5 - up, 4, 9, '#7FE3C4'); P.fr(c, x + 7, y - 2, 2, 5, '#E8FFF8');
  };
  kd('leave').draw = function () {};
  /* the surface bed (W10): wooden frame, pillow, faded wool blanket. */
  function bedSpr() {
    return P.spr('dbed', 32, 16, function (R) {
      var x;
      R(0, 12, 32, 4, INK); R(1, 11, 30, 3, '#4A3018');            /* frame + legs shadow */
      R(0, 4, 4, 8, INK); R(1, 4, 2, 8, '#6B4A2E');               /* headboard */
      R(1, 5, 30, 6, INK); R(2, 6, 28, 4, '#E8DCC8');             /* mattress */
      R(2, 6, 8, 4, '#F4F0E8');                                   /* pillow */
      R(10, 6, 20, 4, '#5A6A9A'); R(10, 6, 20, 1, '#7A8ABA');     /* blanket */
      for (x = 12; x < 30; x += 4) R(x, 9, 1, 2, '#4A5A8A');       /* blanket fold */
      R(1, 11, 30, 1, '#8A5A32');                                 /* frame top edge */
    });
  }
  kd('bed').draw = function (c, x, y) {
    var s = bedSpr();
    c.drawImage(s.cv, 0, 0, 32, 16, x - 8, y, 32, 16);
  };
  /* W20 tutorial room props: hand-pixelled sprites matching dungeon ink & shading. Dead props draw nothing. */
  function tdoorSpr() {
    return P.spr('tdoor', 24, 32, function (R) {
      var y;
      /* arched stone & timber frame */
      R(2, 0, 20, 1, INK); R(1, 1, 22, 1, INK); R(0, 2, 24, 30, INK);
      R(2, 1, 20, 31, '#5C3A20'); R(1, 2, 22, 30, '#5C3A20');
      R(2, 1, 20, 2, '#8A5A32'); R(1, 2, 2, 30, '#8A5A32'); R(21, 2, 2, 30, '#3A2414');
      R(10, 0, 4, 3, '#9E8A74'); R(11, 1, 2, 1, '#D8C8B0'); /* keystone */
      /* recessed dark doorway */
      R(4, 4, 16, 28, INK); R(5, 5, 14, 27, '#160B24'); R(5, 5, 14, 2, '#0B0514');
      /* iron hinge studs along jambs */
      for (y = 8; y <= 24; y += 8) { R(2, y, 2, 2, '#2B2838'); R(2, y, 1, 1, '#8A86A0'); R(20, y, 2, 2, '#2B2838'); R(20, y, 1, 1, '#686480'); }
    });
  }
  function tcrateSpr(dmg) {
    return P.spr('tcrate' + (dmg ? 'd' : ''), 16, 16, function (R) {
      var base = dmg ? '#704424' : '#8A5A32', hi = dmg ? '#A46E3C' : '#C8924F', sh = '#4A2C16';
      R(0, 0, 16, 16, INK); R(1, 1, 14, 14, base);
      /* outer frame planks */
      R(1, 1, 14, 2, hi); R(1, 1, 2, 14, hi); R(1, 13, 14, 2, sh); R(13, 1, 2, 14, sh);
      R(3, 3, 10, 10, INK); R(4, 4, 8, 8, base);
      /* inner plank seams + diagonal brace */
      R(4, 7, 8, 1, sh); R(4, 8, 8, 1, hi);
      for (var i = 0; i < 8; i++) { R(4 + i, 4 + i, 2, 1, hi); R(4 + i, 5 + i, 1, 1, sh); }
      /* corner nails */
      R(2, 2, 1, 1, '#3A364A'); R(13, 2, 1, 1, '#3A364A'); R(2, 13, 1, 1, '#3A364A'); R(13, 13, 1, 1, '#3A364A');
      if (dmg) { R(6, 2, 1, 4, INK); R(7, 5, 2, 2, INK); R(9, 7, 1, 4, INK); R(8, 11, 2, 2, INK); }
    });
  }
  function tarmSpr() {
    return P.spr('tarm', 16, 16, function (R) {
      R(0, 0, 16, 16, INK); R(1, 1, 14, 14, '#4B5364');
      R(1, 1, 14, 2, '#8C98AE'); R(1, 1, 2, 14, '#768298'); R(1, 13, 14, 2, '#2B303E'); R(13, 1, 2, 14, '#2B303E');
      /* reinforced horizontal iron band + rivets */
      R(1, 6, 14, 4, INK); R(1, 7, 14, 2, '#AEB8C8'); R(1, 7, 14, 1, '#DCE4F0');
      R(3, 3, 2, 2, '#2B303E'); R(3, 3, 1, 1, '#DCE4F0'); R(11, 3, 2, 2, '#2B303E'); R(11, 3, 1, 1, '#DCE4F0');
      R(3, 11, 2, 2, '#2B303E'); R(3, 11, 1, 1, '#8C98AE'); R(11, 11, 2, 2, '#2B303E'); R(11, 11, 1, 1, '#8C98AE');
    });
  }
  function tbridgeSpr() {
    return P.spr('tbridge', 16, 8, function (R) {
      R(0, 0, 16, 8, INK); R(0, 1, 16, 5, '#8A5A32'); R(0, 1, 16, 1, '#C8924F'); R(0, 5, 16, 1, '#5C3A20');
      R(0, 6, 16, 1, '#3A2414');
      R(4, 1, 1, 5, '#4A2C16'); R(11, 1, 1, 5, '#4A2C16');
      R(2, 3, 1, 1, '#AEB8C8'); R(13, 3, 1, 1, '#AEB8C8');
    });
  }
  function tbarSpr() {
    return P.spr('tbar', 16, 16, function (R) {
      /* two glowing magenta dash-barrier energy pillars with dark iron caps */
      [1, 10].forEach(function (ox) {
        R(ox, 0, 5, 16, INK);
        R(ox + 1, 1, 3, 14, '#C82A78'); R(ox + 2, 1, 1, 14, '#FF9AD0');
        R(ox + 1, 0, 3, 2, '#4A465C'); R(ox + 1, 0, 3, 1, '#8A86A0');
        R(ox + 1, 14, 3, 2, '#4A465C'); R(ox + 1, 14, 3, 1, '#8A86A0');
      });
    });
  }
  function tgateSpr() {
    return P.spr('tgate', 16, 16, function (R) {
      /* iron portcullis bars + crossbars */
      [2, 10].forEach(function (ox) {
        R(ox, 0, 4, 16, INK); R(ox + 1, 0, 2, 16, '#5A687A'); R(ox + 1, 0, 1, 16, '#9AAEC4');
      });
      R(0, 2, 16, 3, INK); R(0, 3, 16, 1, '#7A8CA0');
      R(0, 11, 16, 3, INK); R(0, 12, 16, 1, '#7A8CA0');
    });
  }
  function tchestSpr(open) {
    return P.spr('tchest' + (open ? 'o' : ''), 16, 16, function (R) {
      if (open) {
        /* raised lid behind + dark interior */
        R(1, 2, 14, 5, INK); R(2, 3, 12, 3, '#6A4224'); R(2, 3, 12, 1, '#A46E3C');
        R(0, 6, 16, 10, INK); R(1, 7, 14, 8, '#5C3A20'); R(2, 7, 12, 2, '#1A0E26');
        R(1, 10, 14, 1, '#3A2414'); R(3, 7, 1, 8, '#4B5364'); R(12, 7, 1, 8, '#4B5364');
        R(7, 9, 2, 2, '#B8861A');
        return;
      }
      R(0, 4, 16, 12, INK); R(1, 5, 14, 10, '#8A5A32');
      R(1, 5, 14, 2, '#C8924F'); R(1, 8, 14, 1, INK); R(1, 14, 14, 1, '#4A2C16');
      /* iron straps */
      R(3, 5, 2, 10, '#3A4050'); R(3, 5, 1, 10, '#7A8CA0');
      R(11, 5, 2, 10, '#3A4050'); R(11, 5, 1, 10, '#7A8CA0');
      /* gold lockplate */
      R(6, 7, 4, 4, INK); R(7, 8, 2, 2, '#FFD36A'); R(7, 8, 1, 1, '#FFF6C0');
    });
  }
  function ttgtSpr() {
    return P.spr('ttgt', 16, 16, function (R) {
      /* arcane crystal target diamond */
      R(6, 2, 4, 12, INK); R(4, 4, 8, 8, INK); R(2, 6, 12, 4, INK);
      R(6, 3, 4, 10, '#3AA8CC'); R(4, 5, 8, 6, '#3AA8CC'); R(3, 6, 10, 4, '#64E8FF');
      R(6, 5, 4, 6, '#B8F6FF'); R(7, 6, 2, 4, '#FFFFFF'); R(6, 7, 4, 2, '#FFFFFF');
    });
  }
  function tcrySpr() {
    return P.spr('tcry', 16, 16, function (R) {
      /* faceted cyan dash crystal */
      R(6, 1, 4, 14, INK); R(5, 3, 6, 10, INK); R(4, 5, 8, 6, INK);
      R(7, 2, 2, 12, '#2AA8C0'); R(6, 4, 4, 8, '#64E8FF'); R(5, 6, 6, 4, '#64E8FF');
      R(6, 4, 2, 5, '#D8FFFF'); R(7, 3, 1, 2, '#FFFFFF'); R(9, 8, 1, 4, '#146878');
    });
  }
  function tcpSpr(lit) {
    return P.spr('tcp' + (lit ? '1' : '0'), 14, 10, function (R) {
      /* low gothic stone floor brazier flush at y = 10 */
      R(1, 7, 12, 3, INK); R(2, 8, 10, 2, '#3C3650'); R(2, 8, 10, 1, '#686084');
      R(3, 4, 8, 4, INK); R(4, 5, 6, 3, '#28223A'); R(4, 5, 6, 1, '#585072');
      if (lit) {
        R(5, 2, 4, 3, '#FF9E30'); R(6, 1, 2, 3, '#FFD36A'); R(6, 2, 2, 1, '#FFF6C0');
      } else {
        R(5, 4, 4, 1, '#4A4264');
      }
    });
  }
  kd('tdoor').draw = function (c, x, y) { var s = tdoorSpr(); c.drawImage(s.cv, 0, 0, 24, 32, x - 4, y - 16, 24, 32); };
  kd('tcrate').draw = function (c, x, y, e) { if (e.dead) return; var s = tcrateSpr(e.hp < 2); c.drawImage(s.cv, 0, 0, 16, 16, x, y, 16, 16); };
  kd('tarm').draw = function (c, x, y, e) { if (e.dead) return; var s = tarmSpr(); c.drawImage(s.cv, 0, 0, 16, 16, x, y, 16, 16); };
  kd('tbridge').draw = function (c, x, y, e) { if (e.dead) return; var s = tbridgeSpr(); c.drawImage(s.cv, 0, 0, 16, 8, x, y, 16, 8); };
  kd('tbar').draw = function (c, x, y, e, now) {
    if (e.dead) return;
    var s = tbarSpr(), p = reducedNow() ? 0 : (((now / 180) | 0) & 1);
    P.glow(c, x + 8, y + 8, 14, '#FF5FA8', 0.25);
    c.drawImage(s.cv, 0, 0, 16, 16, x, y, 16, 16);
    if (p) { P.fr(c, x + 3, y + 4, 1, 3, '#FFFFFF'); P.fr(c, x + 12, y + 9, 1, 3, '#FFFFFF'); }
  };
  kd('tgate').draw = function (c, x, y, e) { if (e.dead) return; var s = tgateSpr(); c.drawImage(s.cv, 0, 0, 16, 16, x, y, 16, 16); };
  kd('tchest').draw = function (c, x, y, e) { var s = tchestSpr(!!e.opened); c.drawImage(s.cv, 0, 0, 16, 16, x, y, 16, 16); };
  kd('ttgt').draw = function (c, x, y, e, now) {
    var s = ttgtSpr(), dy = reducedNow() ? 0 : (((now / 360) | 0) & 1);
    P.glow(c, x + 8, y + 8 + dy, 14, '#9AF0FF', 0.4);
    c.drawImage(s.cv, 0, 0, 16, 16, x, y + dy, 16, 16);
  };
  kd('tcry').draw = function (c, x, y, e, now) {
    if (e.used) return;
    var s = tcrySpr(), dy = reducedNow() ? 0 : (((now / 360) | 0) & 1);
    P.glow(c, x + 8, y + 8 + dy, 15, '#9AF0FF', 0.45);
    c.drawImage(s.cv, 0, 0, 16, 16, x, y + dy, 16, 16);
  };
  kd('tcp').draw = function (c, x, y, e) {
    var L = P.level0(), lit = !!(L && L.spawn && L.spawn.x === e.x && L.spawn.y === e.y);
    var s = tcpSpr(lit);
    if (lit) P.glow(c, x + 8, y + 8, 14, '#FFD36A', 0.35);
    c.drawImage(s.cv, 0, 0, 14, 10, x + 1, y + 6, 14, 10);
  };
  kd('tleave').draw = function () {};

  /* ── DGN-02: Cel-owned entity skins, painted by cel-view.js on the live collision bounds (host draw only; the cel.html route keeps its own art).
     celSkin(c, e, x, y, k): c is in cel pixels, so we scale back to screen pixels. One painter per entity: a true return tells cel-view to skip its box. ── */
  /* crumble: a bright cap split by a crack that widens when it starts to go; a faint ghost while it is gone */
  function skinCrumble(c, e, X, Y, k, now) {
    var p = ['#9AB4F0', '#3E5490', '#1E2A50'], W = Math.round(e.w * k), H = Math.round(e.h * k), g, j;
    X = Math.round(X); Y = Math.round(Y);
    if (e.coll === false) {
      c.globalAlpha = 0.35;
      for (j = 0; j < W; j += 4) { rc(c, X + j, Y, 2, 1, p[0]); rc(c, X + j, Y + H - 1, 2, 1, p[0]); }
      for (j = 0; j < H; j += 4) { rc(c, X, Y + j, 1, 2, p[0]); rc(c, X + W - 1, Y + j, 1, 2, p[0]); }
      c.globalAlpha = 1; return;
    }
    if (e.cs === 1 && !reducedNow()) X += (((now / 40) | 0) & 1) ? 1 : -1;
    g = e.cs === 1 ? 2 : 1;
    rc(c, X, Y, W, H, INK); rc(c, X + 1, Y + 3, W - 2, H - 4, p[1]); rc(c, X + 1, Y + 1, W - 2, 2, p[0]);
    rc(c, X + 1, Y + H - 3, W - 2, 2, p[2]);
    rc(c, X + (W >> 1) - 1, Y + 1, g, 3, INK); rc(c, X + (W >> 1) - 1 + g, Y + 4, 1, 3, INK); rc(c, X + (W >> 1) - 2, Y + 7, 2, 2, INK);
    rc(c, X + 3, Y + 5, 2, 1, p[2]); rc(c, X + W - 6, Y + 9, 3, 1, p[2]);
  }
  /* refill: a solid gem while ready, a hollow outline with a centre dot while empty; two-dash gems add spikes */
  function skinRefill(c, e, X, Y, k) {
    var half = 9, r, wv, two = !!e.two, full = e.coll !== false, bob = (full && !reducedNow() && ((((P.time() * 1000) / 420) | 0) & 1)) ? 1 : 0, col = two ? '#FF6DEF' : '#5EF05E', dk = two ? '#B02EA8' : '#2E9A3A';
    X = Math.round(X); Y = Math.round(Y) - bob;
    if (!full) {
      c.globalAlpha = 0.6;
      for (r = -half; r <= half; r += 2) { wv = half - Math.abs(r); rc(c, X - wv, Y + r, 1, 1, '#7A9A8A'); rc(c, X + wv, Y + r, 1, 1, '#7A9A8A'); }
      rc(c, X - 1, Y - 1, 2, 2, '#7A9A8A'); c.globalAlpha = 1; return;
    }
    P.glow(c, X, Y, 24, col, 0.28);
    for (r = -half; r <= half; r++) { wv = half - Math.abs(r); rc(c, X - wv - 1, Y + r, 2 * wv + 3, 1, INK); }
    for (r = -half; r <= half; r++) { wv = half - Math.abs(r); rc(c, X - wv, Y + r, wv + 1, 1, col); rc(c, X + 1, Y + r, wv, 1, dk); if (r <= 0) rc(c, X - wv, Y + r, 2, 1, '#E8FFE8'); }
    if (two) { rc(c, X - 1, Y - half - 4, 2, 3, col); rc(c, X - 1, Y + half + 2, 2, 3, col); }
  }
  function skinSpring(c, e, X, Y, k) {
    var W = Math.max(16, Math.round((e.w || 16) * k)), H = Math.max(10, Math.round((e.h || 6) * k));
    var bx = Math.round(X), by = Math.round(Y) - 6, top = by + (e.flash > 0 && !reducedNow() ? 2 : 0), gap = Math.max(2, ((H - 5) / 2) | 0);
    /* base plate flush at bottom */
    rc(c, bx, by + H - 3, W, 3, INK); rc(c, bx + 1, by + H - 2, W - 2, 2, '#6A4C10'); rc(c, bx + 1, by + H - 3, W - 2, 1, '#B8861A');
    rc(c, bx + 2, by + H - 2, 1, 1, '#FFE380'); rc(c, bx + W - 3, by + H - 2, 1, 1, '#FFE380');
    /* coiled metallic ribs */
    for (var i = 0; i < 2; i++) {
      var yy = top + 4 + i * gap;
      if (yy < by + H - 3) {
        rc(c, bx + 4, yy, W - 8, 2, INK); rc(c, bx + 5, yy, W - 10, 1, '#FFCF4A'); rc(c, bx + 5, yy, 3, 1, '#FFF4B8');
      }
    }
    /* top pad */
    rc(c, bx, top, W, 4, INK); rc(c, bx + 1, top + 1, W - 2, 2, '#E8A824'); rc(c, bx + 1, top + 1, W - 2, 1, '#FFF0A0');
    rc(c, bx + 2, top + 2, 1, 1, '#8A6410'); rc(c, bx + W - 3, top + 2, 1, 1, '#8A6410');
  }
  var SKIN = { crumble: skinCrumble, refill: skinRefill, spring: skinSpring };
  /* the kernel draws every entity of the level each frame, and the whole dungeon holds a hundred: one wholly off screen is skipped as handled (a mover's path and chain count) */
  function offscreen(e) {
    var cam = P.cam(), v = P.view(), b = e.box || e, w = b.w || 18, h = b.h || 18, xs = [b.x, e.x0, e.nx], ys = [b.y, e.y0, e.ny], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i;
    for (i = 0; i < 3; i++) {
      if (xs[i] !== undefined) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); }
      if (ys[i] !== undefined) { y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); }
    }
    return x1 + w < cam.x / 2 - 40 || x0 - w > (cam.x + v.w) / 2 + 40 || y1 + h < cam.y / 2 - 40 || y0 - 56 > (cam.y + v.h) / 2 + 40;
  }
  P.celSkin = function (c, e, x, y) {
    var L = P.level0(), fn = SKIN[e.t], ok, k = 2;   /* plat.js hosts the kernel at 2 screen px per cel px */
    if (L && L.scene && (e.tid || e.t === 'jumpThru' || e.t === 'water')) return true;   /* beams, water, cracked walls, books: the scene paints them */
    if (!fn || !L || L.tileset !== 'dungeon') return false;
    if (offscreen(e)) return true;
    c.save(); c.scale(1 / k, 1 / k); ok = fn(c, e, x * k, y * k, k, P.time() * 1000); c.restore();
    return ok !== false;
  };

  NEU.dungeonLook = { sheet: sheet, cut: cut, mag: mag, minimap: minimap };
})();
