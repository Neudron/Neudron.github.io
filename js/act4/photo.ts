/* photo.js — the photograph from the desk compartment.
   Kernel scene "photo". Five places, one crossed out in red.
   The cross is rolled once per save and stays put; z/e enlarges it. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var W = 320, H = 180, RED = '#B01018', RED_HI = '#E04A4A';
  var PLACES = [
    { id: 'woods', name: 'the woods', col: '#1E4A2A' },
    { id: 'city', name: 'the city', col: '#34425E' },
    { id: 'castle', name: 'the castle', col: '#5A4A58' },
    { id: 'savanna', name: 'the savanna village', col: '#713921' },
    { id: 'house', name: 'the mechanical house', col: '#566470' }
  ];
  var SHUT = ['the desk is shut.', 'the seam does not move.'];
  var HINTS = [
    'the seam gives. a photograph was shut inside.',
    'woods, a city, a castle, a savanna village, a mechanical house.',
    'one of them is crossed out. the red is the same red as the cracks.',
    'the painter left red in the grain. the figure kept a fire.',
    'dad kept the door. none of them say who crossed the name out.'
  ];
  var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var SKY_BANDS = [
    { stop: 0.30, col: '#120D2A' },
    { stop: 0.55, col: '#0C0920' },
    { stop: 0.70, col: '#080614' },
    { stop: 0.85, col: '#06050D' },
    { stop: 1.00, col: '#05040B' }
  ];
  var SKY_FALLBACK = 'linear-gradient(180deg, #120D2A 0% 30%, #0C0920 30% 55%, #080614 55% 70%, #06050D 70% 85%, #05040B 85% 100%)';
  var skyUrl = null;
  var overlay, canvas, ctx, mark, footer, closeK, live = false, reduced = false;
  var crossed = 0, drift = 0, look = 0, tick = 0, big = false, crossRolled = false;
  var art = null;

  function motion() {
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function panels() {
    var out = [], i, p, tilts = [-1, 1, 0, -1, 1];
    for (i = 0; i < PLACES.length; i++) {
      p = PLACES[i];
      out.push({ id: p.id, name: p.name, col: p.col, x: 4 + i * 63, y: 52 + tilts[i] * 2, w: 60, h: 76 });
    }
    return out;
  }
  function names() {
    var out = [], i;
    for (i = 0; i < PLACES.length; i++) out.push(PLACES[i].name);
    return out;
  }
  function offsets() {
    var d = reduced ? 0 : drift;
    return { far: Math.round(d * 0.25 + look * 0.25), near: Math.round(d + look) };
  }
  function state() {
    var off = offsets();
    return {
      open: live, places: names(), panels: panels(), crossed: PLACES[crossed].name, big: big,
      lines: HINTS.slice(), drift: reduced ? 0 : drift, far: off.far, near: off.near,
      sky: '#1A2840', ground: '#3A2E24', red: RED
    };
  }
  function showMark() {
    var name = PLACES[crossed].name;
    if (overlay) overlay.setAttribute('data-crossed', name);
    if (mark) mark.textContent = name;
  }
  function stableCross() {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('photo_cross') : undefined;
    if (typeof v === 'number' && v >= 0 && v < PLACES.length) crossed = v | 0;
    else if (!crossRolled) {
      crossed = (Math.random() * PLACES.length) | 0;
      if (NEU.save && NEU.save.flag) NEU.save.flag('photo_cross', crossed);
    }
    crossRolled = true;
    showMark();
  }
  function rr(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function bake(w, h, fn) {
    var cv, g;
    try {
      cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      g = cv.getContext('2d');
      if (!g) return null;
      g.imageSmoothingEnabled = false;
      fn(g);
      return cv;
    } catch (e) { return null; }
  }
  function fitScale() {
    if (!canvas) return;
    var vw = (window.innerWidth || 320) - 32;
    var vh = (window.innerHeight || 180) - 128;
    var k = Math.floor(Math.min(vw / W, vh / H));
    if (k < 1) k = 1;
    canvas.style.width = (W * k) + 'px';
    canvas.style.height = (H * k) + 'px';
    if (footer) footer.style.width = (W * k) + 'px';
  }
  function makeSkyUrl() {
    if (skyUrl !== null) return skyUrl;
    skyUrl = '';
    try {
      var sw = 320, sh = 180;
      var cv = bake(sw, sh, function (g) {
        var y, x, bi, b, by, half = 4, d0, d1, t, colA, colB, thr, bx, sy, sx, p, sc;
        for (y = 0; y < sh; y++) {
          bi = 0;
          while (bi < SKY_BANDS.length - 1 && y >= Math.floor(SKY_BANDS[bi].stop * sh)) bi++;
          colA = SKY_BANDS[bi].col;
          colB = null;
          t = 0;
          /* 8px ordered 4x4 Bayer transition strip centered on each band boundary (2px horizontal pairs avoid isolated 1px islands) */
          for (b = 0; b < SKY_BANDS.length - 1; b++) {
            by = Math.floor(SKY_BANDS[b].stop * sh);
            d0 = by - half;
            d1 = by + half;
            if (y >= d0 && y < d1) {
              colA = SKY_BANDS[b].col;
              colB = SKY_BANDS[b + 1].col;
              t = (y - d0 + 0.5) / (half * 2);
              break;
            }
          }
          if (!colB) {
            rr(g, 0, y, sw, 1, colA);
          } else {
            rr(g, 0, y, sw, 1, colA);
            for (x = 0; x < sw; x += 2) {
              thr = (BAYER4[((x >> 1) & 3) + ((y & 3) << 2)] + 0.5) / 16;
              if (thr < t) rr(g, x, y, 2, 1, colB);
            }
          }
        }
        /* Seeded 2x2 star clusters, ~1 per 30x30 px (bible §3) */
        for (sy = 0; sy < sh; sy += 30) {
          for (sx = 0; sx < sw; sx += 30) {
            bx = sx + 2 + ((hs(sx, sy, 31) * 24) | 0);
            by = sy + 2 + ((hs(sx, sy, 37) * 24) | 0);
            if (bx + 2 > sw || by + 2 > sh) continue;
            p = hs(sx, sy, 41);
            sc = p < 0.5 ? '#E8E4F4' : (p < 0.8 ? '#8C86A8' : '#B892FF');
            rr(g, bx, by, 2, 2, sc);
          }
        }
      });
      if (cv && cv.toDataURL) skyUrl = cv.toDataURL('image/png') || '';
    } catch (e) { skyUrl = ''; }
    return skyUrl;
  }
  function makePointerSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'display:inline-flex;align-items:center;flex:none;line-height:0;';
    if (!document.createElementNS) return wrap;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('style', 'display:block;image-rendering:pixelated;');
    var rects = [
      [1, 1, 2, 2, '#B892FF'], [5, 1, 2, 2, '#B892FF'],
      [0, 2, 8, 2, '#B892FF'], [1, 4, 6, 1, '#B892FF'],
      [2, 5, 4, 1, '#6A6AD4'], [3, 6, 2, 1, '#6A6AD4'],
      [1, 2, 1, 1, '#F7EBF9']
    ];
    for (var i = 0; i < rects.length; i++) {
      var rc = document.createElementNS(ns, 'rect');
      rc.setAttribute('x', String(rects[i][0]));
      rc.setAttribute('y', String(rects[i][1]));
      rc.setAttribute('width', String(rects[i][2]));
      rc.setAttribute('height', String(rects[i][3]));
      rc.setAttribute('fill', String(rects[i][4]));
      svg.appendChild(rc);
    }
    wrap.appendChild(svg);
    return wrap;
  }
  function styleShell() {
    if (overlay) {
      var url = makeSkyUrl();
      overlay.style.backgroundColor = '#080614';
      overlay.style.backgroundImage = url ? 'url("' + url + '")' : SKY_FALLBACK;
      overlay.style.backgroundSize = '100% 100%';
      overlay.style.backgroundRepeat = 'no-repeat';
      overlay.style.imageRendering = 'pixelated';
      overlay.style.padding = '16px';
      overlay.style.boxSizing = 'border-box';
      overlay.style.gap = '16px';
    }
    if (canvas) {
      /* Delicate dark framing shadow separating the cork board from the night sky */
      canvas.style.flex = 'none';
      canvas.style.boxShadow = '0 0 0 4px #000, 0 8px 0 4px #05040B, 0 0 0 8px rgba(18, 13, 42, 0.9)';
      canvas.style.backgroundColor = '#3A2414';
    }
    if (footer) {
      footer.style.cssText = 'position:static;flex:none;box-sizing:border-box;width:min(960px, 100vw - 32px);' +
        'display:flex;align-items:center;justify-content:space-between;gap:24px;' +
        'padding:12px 24px;background:#12101A;color:#F7EBF9;' +
        'border:4px solid #fff;box-shadow:inset 0 0 0 4px #000, inset 0 0 0 6px #fff, 0 8px 0 0 #05040B;' +
        'font:400 16px/1.25 "Pixelify Sans", sans-serif;';
    }
    if (mark) {
      mark.style.cssText = 'margin:0;padding:0;color:#B892FF;font:400 16px/1.25 "Pixelify Sans", sans-serif;';
    }
    if (closeK) {
      closeK.style.cssText = 'margin:0;margin-left:auto;padding:0;color:#E8E4F4;font:400 16px/1.25 "Pixelify Sans", sans-serif;';
    }
  }
  function boardLayer(g) {
    var x, y, gx, gy, p, cw, ch, nx, ny, d;
    /* warm cork base */
    rr(g, 0, 0, W, H, '#8A6A40');
    /* soft elliptical recessed vignette (smooth solid steps, no boxy rectangle or 1px checker) */
    for (y = 4; y < H - 4; y += 2) {
      for (x = 4; x < W - 4; x += 2) {
        nx = (x + 1 - W / 2) / (W / 2 - 4);
        ny = (y + 1 - H / 2) / (H / 2 - 4);
        d = Math.sqrt(nx * nx + ny * ny);
        if (d > 1.06) rr(g, x, y, 2, 2, '#6E502E');
        else if (d > 0.88) rr(g, x, y, 2, 2, '#7B5B36');
        else if (d < 0.52) rr(g, x, y, 2, 2, '#927146');
      }
    }
    /* organic cork grain clusters (>= 3x2px, low-contrast warm browns, zero noisy dots) */
    for (gy = 6; gy < H - 8; gy += 4) {
      for (gx = 6 + ((gy & 4) ? 2 : 0); gx < W - 10; gx += 6) {
        p = hs(gx, gy, 17);
        if (p < 0.28) {
          cw = p < 0.10 ? 6 : (p < 0.20 ? 4 : 3);
          ch = hs(gx, gy, 23) < 0.35 ? 3 : 2;
          rr(g, gx, gy, cw, ch, hs(gx, gy, 29) < 0.5 ? '#9A784C' : '#A28052');
        } else if (p < 0.56) {
          cw = p < 0.38 ? 6 : 4;
          ch = 2;
          rr(g, gx, gy, cw, ch, hs(gx, gy, 31) < 0.4 ? '#6C4F2F' : '#785835');
        }
      }
    }
    /* stepped inner wooden frame shadow/vignette so the cork feels recessed */
    rr(g, 4, 4, W - 8, 2, '#422816'); rr(g, 4, 4, 2, H - 8, '#422816');
    rr(g, 6, 6, W - 12, 2, '#5A3B22'); rr(g, 6, 6, 2, H - 12, '#5A3B22');
    rr(g, 4, H - 6, W - 8, 2, '#4E311B'); rr(g, W - 6, 4, 2, H - 8, '#4E311B');
    rr(g, 6, H - 8, W - 12, 2, '#644428'); rr(g, W - 8, 6, 2, H - 12, '#644428');
    /* outer wooden frame with subtle bevel and horizontal wood grain */
    rr(g, 0, 0, W, 4, '#3A2414'); rr(g, 0, H - 4, W, 4, '#3A2414');
    rr(g, 0, 0, 4, H, '#3A2414'); rr(g, W - 4, 0, 4, H, '#3A2414');
    for (x = 8; x < W - 16; x += 22) {
      rr(g, x, 1, 8, 2, '#4C2E18');
      rr(g, x + 6, H - 3, 10, 2, '#2B190E');
    }
    rr(g, 0, 0, W, 1, '#643B20'); rr(g, 0, 0, 1, H, '#643B20');
    rr(g, 0, H - 1, W, 1, '#1E1008'); rr(g, W - 1, 0, 1, H, '#1E1008');
    /* masking tape header with soft drop shadow */
    g.globalAlpha = 0.28;
    rr(g, 120, 9, 82, 17, '#1A0E08');
    g.globalAlpha = 1;
    rr(g, 120, 6, 80, 18, '#E8DCC0');
    rr(g, 120, 6, 80, 1, '#F4ECD8'); rr(g, 120, 23, 80, 1, '#C8B898');
    rr(g, 118, 8, 2, 14, '#DCCDAE'); rr(g, 200, 8, 2, 14, '#DCCDAE');
    rr(g, 128, 10, 6, 2, '#DFD2B4'); rr(g, 184, 18, 8, 2, '#DFD2B4');
    g.fillStyle = '#2A2A3A';
    g.font = '16px "Pixelify Sans"';
    if (NEU.glyph && NEU.glyph.compact()) NEU.glyph.draw(g, 'camera', 126, 6);
    else g.fillText('PLACES', 133, 19);
  }
  function photoWoods(g, x, y) {
    rr(g, x, y, 56, 56, '#0E1630');
    rr(g, x, y + 38, 56, 18, '#16302A');
    rr(g, x + 8, y + 18, 8, 22, '#0E1A1C'); rr(g, x + 5, y + 22, 14, 4, '#16302A'); rr(g, x + 7, y + 18, 10, 4, '#16302A');
    rr(g, x + 24, y + 14, 8, 26, '#0E1A1C'); rr(g, x + 21, y + 18, 14, 5, '#16302A'); rr(g, x + 23, y + 14, 10, 4, '#16302A');
    rr(g, x + 40, y + 20, 8, 20, '#0E1A1C'); rr(g, x + 38, y + 24, 12, 4, '#16302A');
    rr(g, x + 42, y + 6, 4, 4, '#E6EEF2'); rr(g, x + 43, y + 7, 2, 2, '#B8CCD6');
  }
  function photoCity(g, x, y) {
    rr(g, x, y, 56, 56, '#1A2848');
    rr(g, x, y + 44, 56, 12, '#2A2622');
    rr(g, x + 4, y + 20, 12, 24, '#2A3448'); rr(g, x + 18, y + 12, 14, 32, '#222A3A'); rr(g, x + 36, y + 24, 14, 20, '#2A3448');
    rr(g, x + 6, y + 24, 2, 2, '#E8C878'); rr(g, x + 10, y + 28, 2, 2, '#E8C878'); rr(g, x + 6, y + 34, 2, 2, '#E8C878');
    rr(g, x + 22, y + 16, 2, 2, '#E8C878'); rr(g, x + 26, y + 22, 2, 2, '#E8C878'); rr(g, x + 22, y + 30, 2, 2, '#E8C878'); rr(g, x + 26, y + 36, 2, 2, '#E8C878');
    rr(g, x + 40, y + 28, 2, 2, '#E8C878'); rr(g, x + 44, y + 34, 2, 2, '#E8C878');
    rr(g, x + 12, y + 8, 1, 4, '#4A5A78'); rr(g, x + 30, y + 14, 1, 3, '#4A5A78'); rr(g, x + 48, y + 6, 1, 4, '#4A5A78');
  }
  function photoDungeon(g, x, y) {
    rr(g, x, y, 56, 56, '#1C1814');
    rr(g, x, y + 40, 56, 16, '#2A2622');
    rr(g, x + 8, y + 8, 40, 32, '#120E14');
    rr(g, x + 10, y + 10, 36, 30, '#3A342C');
    rr(g, x + 20, y + 22, 16, 18, '#120E14');
    rr(g, x + 22, y + 20, 12, 2, '#120E14'); rr(g, x + 24, y + 18, 8, 2, '#120E14');
    rr(g, x + 14, y + 30, 4, 10, '#5A3418'); rr(g, x + 15, y + 26, 2, 4, '#FFB347'); rr(g, x + 15, y + 27, 1, 2, '#FFE080');
  }
  function photoSavanna(g, x, y) {
    /* moody violet-indigo dusk sky with subtle Bayer band transitions */
    rr(g, x, y, 56, 56, '#120D2A');
    rr(g, x, y + 18, 56, 18, '#24102A');
    rr(g, x, y + 29, 56, 8, '#3B192C');
    var dx, dy;
    for (dy = 15; dy < 21; dy++) {
      for (dx = 0; dx < 56; dx++) {
        if ((BAYER4[(dx & 3) + ((dy & 3) << 2)] + 0.5) / 16 < (dy - 14.5) / 6) rr(g, x + dx, y + dy, 1, 1, '#24102A');
      }
    }
    for (dy = 26; dy < 32; dy++) {
      for (dx = 0; dx < 56; dx++) {
        if ((BAYER4[(dx & 3) + ((dy & 3) << 2)] + 0.5) / 16 < (dy - 25.5) / 6) rr(g, x + dx, y + dy, 1, 1, '#3B192C');
      }
    }
    /* sparse dusk stars (2x2) */
    rr(g, x + 8, y + 6, 2, 2, '#E8E4F4');
    rr(g, x + 26, y + 8, 2, 2, '#B892FF');
    /* small lilac crescent moon */
    rr(g, x + 40, y + 6, 6, 8, '#B892FF');
    rr(g, x + 42, y + 5, 4, 2, '#B892FF');
    rr(g, x + 42, y + 13, 4, 2, '#B892FF');
    rr(g, x + 40, y + 8, 2, 4, '#E8DCFF');
    rr(g, x + 43, y + 6, 4, 7, '#120D2A');
    rr(g, x + 44, y + 7, 3, 5, '#120D2A');
    /* terracotta dusk sand dunes */
    rr(g, x, y + 36, 56, 10, '#713921');
    rr(g, x, y + 36, 56, 2, '#864628');
    rr(g, x, y + 45, 56, 11, '#521A18');
    rr(g, x + 4, y + 44, 14, 2, '#713921');
    rr(g, x + 30, y + 44, 16, 2, '#713921');
    rr(g, x + 10, y + 50, 12, 2, '#3C1214');
    rr(g, x + 34, y + 49, 14, 2, '#3C1214');
    /* distant village hut silhouette with faint warm doorway/window */
    rr(g, x + 37, y + 32, 10, 6, '#241016');
    rr(g, x + 35, y + 30, 14, 2, '#1A0B10');
    rr(g, x + 38, y + 28, 8, 2, '#2B1418');
    rr(g, x + 41, y + 34, 2, 3, '#E8A85C');
    /* acacia tree silhouette with faint lilac rim facing the moon */
    rr(g, x + 15, y + 21, 4, 18, '#1A0C12');
    rr(g, x + 17, y + 22, 2, 16, '#24101A');
    rr(g, x + 12, y + 19, 4, 3, '#1A0C12');
    rr(g, x + 18, y + 19, 5, 3, '#1A0C12');
    rr(g, x + 13, y + 38, 8, 2, '#3A1214');
    rr(g, x + 4, y + 15, 28, 5, '#180E16');
    rr(g, x + 8, y + 12, 20, 4, '#180E16');
    rr(g, x + 12, y + 10, 12, 2, '#221324');
    rr(g, x + 16, y + 11, 10, 1, '#583C72');
    rr(g, x + 22, y + 14, 8, 2, '#4A3462');
  }
  function photoHouse(g, x, y) {
    rr(g, x, y, 56, 56, '#121820');
    rr(g, x, y + 42, 56, 14, '#1A2230');
    rr(g, x + 10, y + 14, 36, 28, '#3A4A58');
    rr(g, x + 10, y + 14, 36, 2, '#6A7A88'); rr(g, x + 10, y + 14, 2, 28, '#6A7A88');
    rr(g, x + 44, y + 14, 2, 28, '#2A3A48'); rr(g, x + 10, y + 40, 36, 2, '#2A3A48');
    rr(g, x + 22, y + 24, 12, 10, '#101820');
    rr(g, x + 26, y + 27, 4, 4, '#8A0C14'); rr(g, x + 27, y + 28, 2, 2, '#C8202C');
    rr(g, x + 14, y + 18, 4, 2, '#6A7A88'); rr(g, x + 38, y + 18, 4, 2, '#6A7A88');
  }
  function drawPolaroid(g, p, i) {
    var x = p.x, y = p.y, lbl;
    /* drop shadow, then the place colour as a 1px tinted edge, then the card */
    g.globalAlpha = 0.45;
    rr(g, x + 2, y + 2, p.w, p.h, '#000000');
    g.globalAlpha = 1;
    rr(g, x, y, p.w, p.h, p.col);
    rr(g, x + 1, y + 1, p.w - 2, p.h - 2, '#F4F0E6');
    rr(g, x + 1, y + 1, p.w - 2, 1, '#FFFFFF');
    rr(g, x + 1, y + p.h - 2, p.w - 2, 1, '#D8D0C0');
    /* photo window: 56x56, 2px border */
    rr(g, x + 2, y + 2, 56, 56, '#12161E');
    if (p.id === 'woods') photoWoods(g, x + 2, y + 2);
    else if (p.id === 'city') photoCity(g, x + 2, y + 2);
    else if (p.id === 'castle') photoDungeon(g, x + 2, y + 2);
    else if (p.id === 'savanna') photoSavanna(g, x + 2, y + 2);
    else if (p.id === 'house') photoHouse(g, x + 2, y + 2);
    /* the inner edge of the print */
    rr(g, x + 2, y + 57, 56, 1, '#C8C0B0');
    g.fillStyle = '#2A2A3A';
    g.font = '16px "Pixelify Sans"';
    lbl = p.id === 'savanna' ? 'village' : p.id;
    if (!(NEU.glyph && NEU.glyph.compact())) g.fillText(lbl, x + 2, y + p.h - 6);
    /* pin */
    rr(g, x + (p.w >> 1) - 2, y - 2, 4, 4, '#8A0C14');
    rr(g, x + (p.w >> 1) - 2, y - 2, 2, 2, '#C8202C');
    rr(g, x + (p.w >> 1) - 2, y - 2, 1, 1, '#FF8A8A');
  }
  function cross(g, x, y, wob) {
    var i, wx, wy;
    wob = wob || 0;
    for (i = 0; i < 48; i++) {
      wx = (reduced ? 0 : ((i % 4 === 0) ? wob : 0));
      wy = (reduced ? 0 : ((i % 4 === 2) ? -wob : 0));
      rr(g, x + 6 + i + wx, y + 10 + Math.floor(i * 0.9) + wy, 3, 3, RED);
      rr(g, x + 6 + i + wx, y + 10 + Math.floor(i * 0.9) + wy, 1, 1, RED_HI);
      rr(g, x + 54 - i + wx, y + 10 + Math.floor(i * 0.9) + wy, 3, 3, RED);
      rr(g, x + 54 - i + wx, y + 10 + Math.floor(i * 0.9) + wy, 1, 1, RED_HI);
    }
  }
  function focusPointer(g) {
    /* Crisp lilac #B892FF pixel downward cue above the crossed/selected polaroid pin */
    rr(g, 2, 0, 5, 1, '#0A0614'); rr(g, 0, 1, 9, 2, '#0A0614');
    rr(g, 1, 3, 7, 1, '#0A0614'); rr(g, 2, 4, 5, 1, '#0A0614');
    rr(g, 3, 5, 3, 1, '#0A0614'); rr(g, 4, 6, 1, 1, '#0A0614');
    rr(g, 3, 1, 3, 1, '#F7EBF9');
    rr(g, 2, 2, 5, 1, '#B892FF');
    rr(g, 3, 3, 3, 1, '#B892FF');
    rr(g, 4, 4, 1, 1, '#6A6AD4');
  }
  function build() {
    if (art) return art;
    art = { board: bake(W, H, boardLayer) };
    return art;
  }
  function ensure() {
    overlay = document.getElementById('photo');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'photo';
      overlay.className = 'photo';
      overlay.hidden = true;
      canvas = document.createElement('canvas');
      canvas.id = 'photoCanvas';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'PLACES: ' + names().join(', '));
      canvas.width = W;
      canvas.height = H;
      footer = document.createElement('div');
      footer.id = 'photoBar';
      footer.className = 'photo__bar';
      var lead = document.createElement('div');
      lead.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-width:0;';
      lead.appendChild(makePointerSvg());
      mark = document.createElement('p');
      mark.id = 'photoMark';
      mark.setAttribute('role', 'status');
      mark.className = 'photo__mark';
      lead.appendChild(mark);
      closeK = document.createElement('p');
      closeK.className = 'photo__hint';
      closeK.appendChild(document.createTextNode('close '));
      var span = document.createElement('span');
      span.setAttribute('data-k', 'x');
      closeK.appendChild(span);
      footer.appendChild(lead);
      footer.appendChild(closeK);
      overlay.appendChild(canvas);
      overlay.appendChild(footer);
      document.body.appendChild(overlay);
    }
    if (!(NEU.gfx && NEU.gfx.mounted === 'photo')) canvas = document.getElementById('photoCanvas');
    footer = document.getElementById('photoBar');
    mark = document.getElementById('photoMark');
    closeK = overlay ? overlay.querySelector('.photo__hint') : null;
    if (!footer && overlay && mark && closeK && mark.parentNode === overlay) {
      footer = document.createElement('div');
      footer.id = 'photoBar';
      footer.className = 'photo__bar';
      var leadWrap = document.createElement('div');
      leadWrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-width:0;';
      leadWrap.appendChild(makePointerSvg());
      leadWrap.appendChild(mark);
      footer.appendChild(leadWrap);
      footer.appendChild(closeK);
      overlay.appendChild(footer);
    }
    styleShell();
    ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) ctx.imageSmoothingEnabled = false;
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
  }
  function draw() {
    if (!ctx || !NEU.gfx) return;
    drawPixi();
  }
  function drawPixi() {
    var gfx = NEU.gfx, root = gfx.root('photo'), list = panels(), off = offsets();
    root.removeChildren().forEach(function (child) { child.destroy(); });
    function sprite(key, x, y, make) {
      var texture = gfx.texture('photo/' + key, make);
      texture.source.scaleMode = 'nearest';
      var item = new gfx.pixi.Sprite(texture);
      item.position.set(x, y);
      root.addChild(item);
    }
    sprite('board', 0, 0, function () { return bake(W, H, boardLayer); });
    /* pinned scrap clippings keep layers[1] (far) and layers[2] (near) at 4 + off.far / 4 + off.near */
    sprite('sky', 4 + off.far, 10, function () { return bake(62, 22, function (g) {
      /* drop shadow */
      g.globalAlpha = 0.42;
      rr(g, 10, 6, 48, 14, '#000000');
      g.globalAlpha = 1;
      /* taped night-sky polaroid clipping */
      rr(g, 8, 4, 48, 14, '#F4F0E6');
      rr(g, 8, 4, 48, 1, '#FFFFFF');
      rr(g, 8, 17, 48, 1, '#D8D0C0');
      rr(g, 10, 6, 44, 9, '#120D2A');
      rr(g, 10, 11, 44, 4, '#24102A');
      rr(g, 16, 8, 2, 2, '#E8E4F4');
      rr(g, 28, 7, 2, 2, '#B892FF');
      rr(g, 42, 8, 2, 2, '#E8E4F4');
      rr(g, 48, 10, 2, 2, '#8C86A8');
      /* masking tape tab holding clipping to the cork */
      g.globalAlpha = 0.28;
      rr(g, 24, 2, 16, 5, '#1A0E08');
      g.globalAlpha = 1;
      rr(g, 24, 1, 16, 4, '#E8DCC0');
      rr(g, 24, 1, 16, 1, '#F4ECD8');
      rr(g, 24, 4, 16, 1, '#C8B898');
    }); });
    sprite('ground', 4 + off.near, 142, function () { return bake(68, 24, function (g) {
      /* drop shadow */
      g.globalAlpha = 0.42;
      rr(g, 10, 7, 52, 15, '#000000');
      g.globalAlpha = 1;
      /* pinned paper memo scrap with ink notes & red clue mark */
      rr(g, 8, 5, 52, 15, '#E8DCC0');
      rr(g, 8, 5, 52, 1, '#F4ECD8');
      rr(g, 8, 19, 52, 1, '#C8B898');
      rr(g, 56, 16, 4, 4, '#D6C6A4');
      rr(g, 58, 18, 2, 2, '#8A6A40');
      rr(g, 13, 10, 20, 2, '#5A4636');
      rr(g, 37, 10, 12, 2, '#785E48');
      rr(g, 13, 14, 14, 2, '#6E5642');
      rr(g, 30, 14, 18, 2, '#B01018');
      /* matching red thumbtack pin */
      rr(g, 32, 2, 4, 4, '#8A0C14');
      rr(g, 32, 2, 2, 2, '#C8202C');
      rr(g, 32, 2, 1, 1, '#FF8A8A');
    }); });
    list.forEach(function (p, i) {
      sprite('place-' + p.id, p.x, p.y - 2, function () { return bake(62, 80, function (g) {
        g.translate(-p.x, 2 - p.y); drawPolaroid(g, p, i);
      }); });
    });
    var wob = reduced ? 0 : ((Math.floor(tick / 67) % 3) - 1), selected = list[crossed];
    if (selected) {
      sprite('ptr', selected.x + (selected.w >> 1) - 4, selected.y - 10, function () {
        return bake(9, 7, focusPointer);
      });
      sprite('cross-' + wob, selected.x, selected.y, function () {
        return bake(62, 60, function (g) { cross(g, 0, 0, wob); });
      });
    }
    if (big && selected) {
      var bigTex = gfx.texture('photo/big-' + selected.id, function () { return bake(62, 80, function (g) {
        g.translate(-selected.x, 2 - selected.y); drawPolaroid(g, selected, crossed);
      }); });
      bigTex.source.scaleMode = 'nearest';
      var bigItem = new gfx.pixi.Sprite(bigTex);
      bigItem.scale.set(2);
      bigItem.position.set(W / 2 - 62, 10);
      root.addChild(bigItem);
      var bigCross = gfx.texture('photo/bigcross-' + wob, function () { return bake(62, 60, function (g) { cross(g, 0, 0, wob); }); });
      bigCross.source.scaleMode = 'nearest';
      var bigCrossItem = new gfx.pixi.Sprite(bigCross);
      bigCrossItem.scale.set(2);
      bigCrossItem.position.set(W / 2 - 62, 10);
      root.addChild(bigCrossItem);
    }
    showMark();
    gfx.present('photo', canvas);
  }
  function drawPlace(id) {
    var i, p = null;
    ensure();
    if (!ctx) return;
    for (i = 0; i < PLACES.length; i++) if (PLACES[i].id === id) p = PLACES[i];
    if (!p) { ctx.fillStyle = '#FF00FF'; ctx.fillRect(0, 0, 16, 16); }
    else {
      if (p.id === 'woods') photoWoods(ctx, 0, 0);
      else if (p.id === 'city') photoCity(ctx, 0, 0);
      else if (p.id === 'castle') photoDungeon(ctx, 0, 0);
      else if (p.id === 'savanna') photoSavanna(ctx, 0, 0);
      else if (p.id === 'house') photoHouse(ctx, 0, 0);
      else { ctx.fillStyle = '#FF00FF'; ctx.fillRect(0, 0, 16, 16); }
    }
  }
  function advance(dt) {
    if (reduced || !(dt > 0)) return;
    drift += dt * 8;
    if (drift > 16) drift -= 16;
  }
  function speak(lines) {
    if (NEU.talk) NEU.talk(lines, 'narr');
  }
  function reveal() {
    var where;
    if (!NEU.save || !NEU.save.flagged('dad_note')) return;
    if (NEU.note && NEU.note.running) return;
    if (NEU.save.flagged('dad_compartment')) return;
    where = NEU.engine && NEU.engine.where && NEU.engine.where();
    if (where && where.room !== 'e_study') return;
    NEU.save.flag('dad_compartment', 1);
    if (NEU.juice && NEU.juice.burst && !NEU.juice.reduced) NEU.juice.burst(96, 40, 6, '#E4D8C0');
  }
  function open() {
    ensure();
    if (live) return true;
    motion();
    fitScale();
    live = true;
    look = 0;
    tick = 0;
    big = false;
    stableCross();
    if (overlay) overlay.hidden = false;
    NEU.activeMinigame = 'photo';
    if (NEU.kernel) NEU.kernel.push('photo');
    if (NEU.juice && !NEU.juice.reduced) {
      if (NEU.juice.hit) NEU.juice.hit('small');
      if (NEU.juice.burst) NEU.juice.burst(W / 2, 40, 8, '#E4D8C0');
    }
    draw();
    return true;
  }
  function close() {
    if (!live && (!overlay || overlay.hidden)) return;
    if (NEU.gfx) NEU.gfx.release('photo');
    live = false;
    look = 0;
    big = false;
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'photo') NEU.activeMinigame = null;
    if (NEU.kernel && NEU.kernel.current() === 'photo') NEU.kernel.pop();
  }
  function take() {
    if (!NEU.save || !NEU.save.flagged('dad_note')) {
      if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('photo', 'gate blocked (dad_note missing)');
      speak(SHUT);
      return false;
    }
    reveal();
    if (!NEU.save.has('photo')) {
      NEU.save.give('photo');
      if (NEU.quest && NEU.quest.garage) NEU.quest.add(NEU.quest.garage, 'IV the woods', 'a4_photo');
      speak(HINTS);
    }
    NEU.save.flag('photo', 1);
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('photo', 'gate taken');
    open();
    return true;
  }
  function tickFn(dtMs) {
    if (!live) return;
    tick += dtMs || 0;
    advance((dtMs || 0) / 1000);
    draw();
  }
  function step(dt, key) {
    if (!live) return state();
    if (key === 'close') { close(); return state(); }
    if (key === 'enlarge') { big = !big; draw(); return state(); }
    if (key === 'left') look -= 4;
    else if (key === 'right') look += 4;
    if (look < -16) look = -16;
    if (look > 16) look = 16;
    tick += (dt || 0) * 1000;
    advance(dt || 0);
    draw();
    return state();
  }
  function onKey(e) {
    var routed, k;
    if (e.type !== 'keydown' || e.repeat) return;
    reveal();
    if (!live) return;
    routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (routed.swallow) return;
    k = routed.to;
    if (k === 'Escape' || k === 'x' || k === 'X') {
      close();
      if (e.preventDefault) e.preventDefault();
    } else if (k === 'a' || k === 'A' || k === 'ArrowLeft') {
      look -= 4;
      if (look < -16) look = -16;
      draw();
    } else if (k === 'z' || k === 'Z' || k === 'e' || k === 'E' || k === 'Enter') {
      big = !big;
      draw();
    } else if (k === 'd' || k === 'D' || k === 'ArrowRight') {
      look += 4;
      if (look > 16) look = 16;
      draw();
    }
  }
  function hookNote() {
    var orig;
    if (!NEU.note || !NEU.note.close || NEU.note.__seam) return;
    orig = NEU.note.close;
    NEU.note.close = function () {
      orig();
      reveal();
    };
    NEU.note.__seam = 1;
    if (NEU.kernel && NEU.kernel.scenes && NEU.kernel.scenes.note) NEU.kernel.scenes.note.close = NEU.note.close;
  }
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', function () {
    stableCross(); /* tab switches never re-roll the cross */
    if (live) draw();
  });
  window.addEventListener('resize', function () { if (live) fitScale(); });
  hookNote();

  NEU.photo = {
    open: open, close: close, take: take, step: step, drawPlace: drawPlace,
    get state() { return state(); },
    get running() { return live; }
  };
  if (NEU.kernel) NEU.kernel.register('photo', {
    tick: tickFn, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'photo' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
  });
})();
