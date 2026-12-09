/* merchant-duel.ts — pure sprite data & pose helpers for the Merchant duel.
   Ports shop.ts merchant() to half scale (42x63 logical) with shifting
   2x2 pupils inside 4x4 eyes, duelArm() at 2-logical limb + 3x3 hand,
   Merchant props (coin, bottle, axe, coin sack), and 36x52 Player row frames
   refined from a 4x nearest upscale of engine-look playerRows('left',0,false). */

(function () {
  'use strict';
  var NEU: any = (window as any).NEU = (window as any).NEU || {};

  var INKC = '#120F18';

  var MERCHANT_PAL: Record<string, string> = {
    k: '#2A1E14',
    o: INKC,
    hat: '#E4C46A',
    hatHi: '#F4DE92',
    hatLo: '#A8842E',
    band: '#8A2E40',
    bandHi: '#B2455A',
    buckle: '#E4C46A',
    buckleHi: '#FFF2C4',
    skin: '#E8DCC8',
    skinLo: '#BFAF98',
    eye: '#FFF2C4',
    pupil: '#2A1E14',
    stache: '#6B4F2F',
    mouth: '#2A1020',
    cloak: '#E4C46A',
    cloakMid: '#C4A24A',
    cloakLo: '#8E6E2A',
    front: '#6B4F2F',
    frontLo: '#4A3620'
  };

  var PLAYER_PAL: Record<string, string> = {
    k: INKC,
    h: '#241d2e',
    H: '#3a2f4a',
    s: '#E8DCC8',
    S: '#c9b9a2',
    e: '#241d2e',
    w: '#FFFFFF',
    c: '#6F5FA6',
    C: '#8a7bc4',
    d: '#54468a',
    r: '#E23B55',
    b: '#191426'
  };

  /* Helper to expand a 9x13 base grid (4x each cell) and apply clean 1-logical
     refinements so every row in PLAYER_FRAMES is exact 36x52 row strings. */
  function buildPlayerStrings(variant: string): string[] {
    var base9x13 = [
      '..hhhh...',
      '.hHhhhh..',
      '.hssssh..',
      '.hssssh..',
      '.hssssh..',
      '..sssss..',
      '..cCccc..',
      '.dccccc..',
      '..cdccc..',
      '..cccc...',
      '..c...c..',
      '..b...b..',
      '..b...b..'
    ];
    var grid: string[][] = [];
    var r: number, c: number, dr: number, dc: number;
    for (r = 0; r < 52; r++) {
      grid.push([]);
      for (c = 0; c < 36; c++) grid[r].push('.');
    }
    var yShift = variant === 'guard' ? 1 : 0;
    var xShift = variant === 'hurt' ? 1 : 0;
    for (r = 0; r < 13; r++) {
      for (c = 0; c < 9; c++) {
        var ch = base9x13[r].charAt(c);
        if (ch === '.') continue;
        for (dr = 0; dr < 4; dr++) {
          for (dc = 0; dc < 4; dc++) {
            var ty = r * 4 + dr + (r < 10 ? yShift : 0);
            var tx = c * 4 + dc + (r < 10 ? xShift : 0);
            if (ty >= 1 && ty < 51 && tx >= 1 && tx < 35) grid[ty][tx] = ch;
          }
        }
      }
    }
    /* Refine head crown, jaw, hair & shoulder contours cleanly without breaking interior continuity */
    var clear = function (x: number, y: number) { if (y >= 0 && y < 52 && x >= 0 && x < 36) grid[y][x] = '.'; };
    var put = function (x: number, y: number, ch: string) { if (y >= 0 && y < 52 && x >= 0 && x < 36) grid[y][x] = ch; };

    /* Hair crown top corner bevels */
    clear(8 + xShift, 1 + yShift); clear(9 + xShift, 1 + yShift);
    clear(22 + xShift, 1 + yShift); clear(23 + xShift, 1 + yShift);
    clear(4 + xShift, 4 + yShift); clear(4 + xShift, 5 + yShift);
    clear(26 + xShift, 4 + yShift); clear(27 + xShift, 4 + yShift);
    put(8 + xShift, 4 + yShift, 'H'); put(9 + xShift, 4 + yShift, 'H');
    put(10 + xShift, 5 + yShift, 'H'); put(11 + xShift, 5 + yShift, 'H');
    /* Solid lower jaw & neck (connects face cleanly into jacket collar) */
    for (c = 8; c < 24; c++) put(c + xShift, 18 + yShift, 'S');
    for (c = 9; c < 23; c++) put(c + xShift, 19 + yShift, 'S');
    for (c = 10; c < 22; c++) { put(c + xShift, 22 + yShift, 'S'); put(c + xShift, 23 + yShift, 'S'); }
    /* Left-facing 2x2 eye with 1x1 glint (or wince in hurt) */
    if (variant === 'hurt') {
      put(6 + xShift, 13 + yShift, 'k'); put(7 + xShift, 13 + yShift, 'k');
    } else {
      put(6 + xShift, 12 + yShift, 'e'); put(7 + xShift, 12 + yShift, 'w');
      put(6 + xShift, 13 + yShift, 'e'); put(7 + xShift, 13 + yShift, 'e');
    }
    /* Stepped jacket shoulders & hem without cutting leg connection */
    clear(26 + xShift, 24 + yShift); clear(27 + xShift, 24 + yShift);
    clear(8 + xShift, 39 + yShift); clear(23 + xShift, 39 + yShift);
    for (c = 10; c < 25; c++) {
      if (grid[25 + yShift] && grid[25 + yShift][c + xShift] === 'c') put(c + xShift, 25 + yShift, 'C');
    }
    for (r = 28; r < 39; r++) {
      for (c = 21; c < 27; c++) {
        if (grid[r + yShift] && grid[r + yShift][c + xShift] === 'c') put(c + xShift, r + yShift, 'd');
      }
    }
    /* 3x3 heart-red chest mark in idle/victory; dark socket in guard/hurt */
    var mark = (variant === 'guard' || variant === 'hurt') ? 'b' : 'r';
    for (dr = 0; dr < 3; dr++) {
      for (dc = 0; dc < 3; dc++) {
        put(11 + dc + xShift, 29 + dr + yShift, mark);
      }
    }
    if (variant === 'victory') {
      put(12 + xShift, 28 + yShift, 'C');
      put(12 + xShift, 32 + yShift, 'C');
    }

    /* 1-logical outline around all non-empty cells (staying inside 36x52) */
    var out: string[][] = [];
    for (r = 0; r < 52; r++) {
      out.push([]);
      for (c = 0; c < 36; c++) out[r].push(grid[r][c]);
    }
    for (r = 0; r < 52; r++) {
      for (c = 0; c < 36; c++) {
        if (grid[r][c] !== '.') continue;
        var touches = false;
        for (dr = -1; dr <= 1 && !touches; dr++) {
          for (dc = -1; dc <= 1; dc++) {
            var nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < 52 && nc >= 0 && nc < 36 && grid[nr][nc] !== '.') {
              touches = true; break;
            }
          }
        }
        if (touches) out[r][c] = 'k';
      }
    }
    var rows: string[] = [];
    for (r = 0; r < 52; r++) rows.push(out[r].join(''));
    return rows;
  }

  var PLAYER_FRAMES: Record<string, string[]> = {
    idle: buildPlayerStrings('idle'),
    guard: buildPlayerStrings('guard'),
    hurt: buildPlayerStrings('hurt'),
    victory: buildPlayerStrings('victory')
  };

  /* 2-logical limb ending in a 3x3 hand, integer-snapped on pitch P.
     Drawn before the counter so the counter hides its root. */
  function duelArm(g: any, x0: number, y0: number, x1: number, y1: number, P: number, cloth?: string, light?: string, ink?: string) {
    var dx = x1 - x0, dy = y1 - y0;
    var n = Math.max(2, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2));
    var i: number, lx: number, ly: number;
    var inkC = ink || INKC;
    var sleeve = cloth || '#B8923E';
    var sleeveHi = light || '#E4C46A';
    var hand = '#E8DCC8';
    /* Ink pass */
    g.fillStyle = inkC;
    for (i = 0; i <= n; i++) {
      lx = Math.round(x0 + dx * i / n);
      ly = Math.round(y0 + dy * i / n);
      if (i === n) g.fillRect((lx - 2) * P, (ly - 2) * P, 5 * P, 5 * P);
      else g.fillRect((lx - 2) * P, (ly - 2) * P, 4 * P, 4 * P);
    }
    /* Fill pass: 2x2 sleeve segments ending in 3x3 hand */
    for (i = 0; i <= n; i++) {
      lx = Math.round(x0 + dx * i / n);
      ly = Math.round(y0 + dy * i / n);
      if (i === n) {
        g.fillStyle = hand;
        g.fillRect((lx - 1) * P, (ly - 1) * P, 3 * P, 3 * P);
      } else {
        g.fillStyle = sleeve;
        g.fillRect((lx - 1) * P, (ly - 1) * P, 2 * P, 2 * P);
        g.fillStyle = sleeveHi;
        g.fillRect((lx - 1) * P, (ly - 1) * P, 2 * P, P);
      }
    }
  }

  /* Props held in the Merchant's raise poses (drawn at logical pitch P) */
  function drawMerchantProp(g: any, kind: string, hx: number, hy: number, P: number) {
    var R = function (ox: number, oy: number, w: number, h: number, col: string) {
      g.fillStyle = col;
      g.fillRect((hx + ox) * P, (hy + oy) * P, w * P, h * P);
    };
    if (kind === 'coin') {
      /* 3x3 coin with 1-logical ink border */
      R(-2, -2, 5, 5, INKC);
      R(-1, -1, 3, 3, '#C89A1A');
      R(-1, -1, 2, 2, '#FFE35A');
      R(0, 0, 1, 1, '#FFF6C0');
    } else if (kind === 'bottle') {
      /* 3x6 bottle */
      R(-2, -4, 5, 8, INKC);
      R(-1, -3, 3, 1, '#8A6040');
      R(-1, -2, 3, 5, '#4A8A5A');
      R(-1, -2, 1, 5, '#8AC8A0');
      R(-1, 0, 3, 2, '#E8DCC0');
    } else if (kind === 'axe') {
      /* 5x7 axe */
      R(-3, -6, 7, 9, INKC);
      R(0, -4, 1, 6, '#8A5A32');
      R(-2, -5, 4, 3, '#5A6470');
      R(-2, -5, 3, 1, '#9AA0A8');
      R(-2, -4, 1, 2, '#E4E4EC');
    } else if (kind === 'sack') {
      /* 7x7 coin sack */
      R(-4, -6, 9, 9, INKC);
      R(-2, -5, 5, 1, '#8E6E2A');
      R(-1, -4, 3, 1, '#FFE35A');
      R(-3, -3, 7, 5, '#C89A1A');
      R(-2, -3, 3, 2, '#E4C46A');
      R(-1, -1, 2, 2, '#FFE35A');
    }
  }

  /* Half-scale Merchant body (42x63 logical, centered at cx, fy = baseline - 16*P).
     Odd offsets from shop.ts merchant() snap toward face center x=0.
     Poses use breath (0|1), pupilX/pupilY (-1..1), sing, flinch, slump. */
  function drawMerchant(g: any, cx: number, fy: number, P: number, st: any) {
    st = st || {};
    var breath = st.breath ? 1 : 0;
    var slump = st.slump ? 3 : 0;
    var headDy = breath + slump + (st.laugh ? (st.laughBob | 0) : 0);
    var px = Math.max(-1, Math.min(1, st.pupilX || 0));
    var py = Math.max(-1, Math.min(1, st.pupilY || 0));
    var R = function (x: number, y: number, w: number, h: number, col: string) {
      g.fillStyle = col;
      g.fillRect(cx + x * P, fy + y * P, w * P, h * P);
    };
    /* Shoulders and cloak: hem anchored at fy+2 so foot anchor never moves */
    R(-21, -26 + breath, 42, 28 - breath, MERCHANT_PAL.k);
    R(-20, -25 + breath, 40, 27 - breath, MERCHANT_PAL.cloakMid);
    R(-20, -25 + breath, 40, 3, MERCHANT_PAL.cloak);
    R(-20, -25 + breath, 3, 27 - breath, MERCHANT_PAL.cloak);
    R(15, -22 + breath, 5, 24 - breath, MERCHANT_PAL.cloakLo);
    R(-7, -26 + breath, 14, 28 - breath, MERCHANT_PAL.k);
    R(-6, -25 + breath, 12, 27 - breath, MERCHANT_PAL.front);
    R(-6, -25 + breath, 12, 2, MERCHANT_PAL.frontLo);
    R(-1, -25 + breath, 2, 27 - breath, MERCHANT_PAL.frontLo);
    R(-11, -23 + breath, 4, 5, MERCHANT_PAL.cloakLo);
    R(7, -23 + breath, 4, 5, MERCHANT_PAL.cloakLo);

    /* Neck & head (snapped half-scale) */
    R(-7, -28 + headDy, 14, 4, MERCHANT_PAL.k);
    R(-6, -28 + headDy, 12, 3, MERCHANT_PAL.skinLo);
    R(-10, -46 + headDy, 20, 19, MERCHANT_PAL.k);
    R(-9, -45 + headDy, 18, 17, MERCHANT_PAL.skin);
    R(-9, -32 + headDy, 18, 4, MERCHANT_PAL.skinLo);
    R(-9, -45 + headDy, 18, 4, MERCHANT_PAL.skinLo);

    /* 4x4 eyes with 2x2 shifting pupils (or wince on flinch/slump) */
    R(-7, -40 + headDy, 5, 1, MERCHANT_PAL.k);
    R(2, -40 + headDy, 5, 1, MERCHANT_PAL.k);
    if (st.flinch || st.slump || st.laugh) {
      R(-6, -38 + headDy, 4, 1, MERCHANT_PAL.k);
      R(2, -38 + headDy, 4, 1, MERCHANT_PAL.k);
    } else {
      R(-6, -39 + headDy, 4, 4, MERCHANT_PAL.eye);
      R(2, -39 + headDy, 4, 4, MERCHANT_PAL.eye);
      R(-6 + 1 + px, -39 + 1 + py + headDy, 2, 2, MERCHANT_PAL.pupil);
      R(2 + 1 + px, -39 + 1 + py + headDy, 2, 2, MERCHANT_PAL.pupil);
    }
    if (st.glare && !st.flinch && !st.laugh) {
      R(-7, -41 + headDy, 3, 1, MERCHANT_PAL.k);
      R(-4, -40 + headDy, 2, 1, MERCHANT_PAL.k);
      R(2, -40 + headDy, 2, 1, MERCHANT_PAL.k);
      R(4, -41 + headDy, 3, 1, MERCHANT_PAL.k);
    }
    R(-1, -36 + headDy, 2, 3, MERCHANT_PAL.skinLo);

    /* Moustache & mouth */
    R(-6, -32 + headDy, 12, 3, MERCHANT_PAL.stache);
    R(-6, -32 + headDy, 12, 1, MERCHANT_PAL.k);
    if (st.laugh) R(-4, -30 + headDy, 8, 2, MERCHANT_PAL.mouth);
    else if (st.sing) R(-2, -30 + headDy, 4, 2, MERCHANT_PAL.mouth);
    else R(-2, -29 + headDy, 4, 1, MERCHANT_PAL.k);

    /* Broad brim, wine band with brass buckle, crown */
    R(-17, -49 + headDy, 34, 5, MERCHANT_PAL.k);
    R(-16, -48 + headDy, 32, 3, MERCHANT_PAL.hat);
    R(-16, -48 + headDy, 32, 1, MERCHANT_PAL.hatHi);
    R(-16, -46 + headDy, 32, 1, MERCHANT_PAL.hatLo);
    R(-11, -61 + headDy, 22, 13, MERCHANT_PAL.k);
    R(-10, -60 + headDy, 20, 11, MERCHANT_PAL.hat);
    R(-10, -60 + headDy, 20, 2, MERCHANT_PAL.hatHi);
    R(-10, -60 + headDy, 2, 11, MERCHANT_PAL.hatHi);
    R(6, -59 + headDy, 4, 10, MERCHANT_PAL.hatLo);
    R(-10, -52 + headDy, 20, 3, MERCHANT_PAL.band);
    R(-10, -52 + headDy, 20, 1, MERCHANT_PAL.bandHi);
    R(-2, -52 + headDy, 4, 3, MERCHANT_PAL.buckle);
    R(-1, -52 + headDy, 2, 1, MERCHANT_PAL.buckleHi);
  }

  /* Resolve Merchant pose -> arm target(s), prop & gaze */
  function merchantPose(st: any) {
    st = st || {};
    var pose = st.pose || 'idle';
    var breath = st.breath ? 1 : 0;
    var shX = 12, shY = -17 + breath;
    var tx = 16, ty = -19 + breath, prop: string | null = null;
    var px = 1, py = 0, secondArm: number[] | null = null;
    if (pose === 'call0') { tx = -24; ty = -26; px = -1; py = 0; }
    else if (pose === 'call1') { tx = 24; ty = -20; px = 0; py = 1; }
    else if (pose === 'call2') { tx = 18; ty = -48; px = 0; py = -1; }
    else if (pose === 'call3') { tx = 30; ty = -28; px = 1; py = 0; }
    else if (pose === 'raise0') { tx = 16; ty = -46; prop = 'coin'; px = 1; py = 0; }
    else if (pose === 'raise1') { tx = 24; ty = -21; prop = 'bottle'; px = 1; py = 1; }
    else if (pose === 'raise2') { tx = 12; ty = -57; prop = 'axe'; px = 1; py = -1; }
    else if (pose === 'raise3') {
      tx = 14; ty = -46; prop = 'sack'; px = 1; py = 0;
      secondArm = [-12, -17 + breath, -14, -46];
    } else if (pose === 'release') {
      var pat = st.pattern | 0;
      if (pat === 0) { tx = 32; ty = -28; px = 1; py = 0; }
      else if (pat === 1) { tx = 22; ty = -46; px = 1; py = -1; }
      else if (pat === 2) {
        var ang = typeof st.aimAngle === 'number' ? st.aimAngle : 0;
        tx = Math.round(shX + Math.cos(ang) * 18);
        ty = Math.round(shY + Math.sin(ang) * 18);
        px = Math.cos(ang) >= -0.2 ? 1 : -1;
        py = Math.sin(ang) > 0.35 ? 1 : Math.sin(ang) < -0.35 ? -1 : 0;
      } else {
        tx = 18; ty = -20; px = 1; py = 1;
        secondArm = [-12, -17 + breath, -18, -20];
      }
    } else if (pose === 'flinch') { tx = -14; ty = -26; px = -1; py = 0; }
    else if (pose === 'laugh') {            /* both hands on the belly */
      tx = -2; ty = -14 + breath; px = 0; py = 0;
      secondArm = [-12, -17 + breath, -6, -14 + breath];
    }
    else if (pose === 'slump') { tx = 16; ty = -19; px = 0; py = 1; }
    if (typeof st.aimX === 'number' || typeof st.aimY === 'number') {
      px = (st.aimX || 0) > 0 ? 1 : (st.aimX || 0) < 0 ? -1 : px;
      py = (st.aimY || 0) > 0 ? 1 : (st.aimY || 0) < 0 ? -1 : py;
    }
    return { shX: shX, shY: shY, tx: tx, ty: ty, prop: prop, px: px, py: py, secondArm: secondArm };
  }

  function duelFrame(side: number, state: any) {
    if (side === 1) {
      var name = (state && PLAYER_FRAMES[state.frame]) ? state.frame : 'idle';
      return PLAYER_FRAMES[name];
    }
    return merchantPose(state);
  }

  NEU.merchantDuel = {
    INKC: INKC,
    MERCHANT_PAL: MERCHANT_PAL,
    PLAYER_PAL: PLAYER_PAL,
    PLAYER_FRAMES: PLAYER_FRAMES,
    duelFrame: duelFrame,
    duelArm: duelArm,
    drawMerchant: drawMerchant,
    drawMerchantProp: drawMerchantProp,
    merchantPose: merchantPose
  };
})();
