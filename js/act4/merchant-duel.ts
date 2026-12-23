/* merchant-duel.ts — the two singers of the merchant duel, painted with the pen in rhythm-art.ts and
   baked once per pose. The merchant is anchored at the counter line (his boots stand 16 art px lower),
   the hero at his soles. Also the pose table: where the merchant's hands go and where he looks. */

(function () {
  'use strict';
  var NEU: any = (window as any).NEU = (window as any).NEU || {};

  var INKC = '#120F18';
  var pen, up, on, M: any = null;          /* the pen loads after this file, so the materials are mixed on first use */
  function mats() {
    if (M) return M;
    var A = NEU.rhythmArt;
    pen = A.pen; up = A.up; on = A.on;
    return (M = {
      ink: '#1B1426', brown: '#24141C',
      hair: A.ramp(['#241A35', '#2F2542', '#3C2F57', '#4C3B69', '#7560A0', '#A896D2']),
      hood: A.ramp(['#251C4A', '#332860', '#493A80', '#6C57AC', '#9680DA', '#C0AEF4']),
      scarf: A.ramp(['#8872AE', '#B7A2D2', '#D9C9EA', '#F4ECF8']),
      cloak: A.ramp(['#28223A', '#332D43', '#463F58', '#5C5272', '#75698C', '#978BAC']),
      patch: A.ramp(['#2B1F28', '#453540', '#5A4652', '#8E7378', '#B09A98']),
      pale: A.ramp(['#A87F92', '#D2AFAC', '#F3E2D4', '#FFF6EA']),
      trous: A.ramp(['#1F182F', '#2C2138', '#3F314D', '#56456A', '#78648C']),
      coat: A.ramp(['#4A2A1E', '#7A4A24', '#A8742C', '#D09C3E', '#EBC667', '#FBE9AC']),
      vest: A.ramp(['#33102A', '#561A36', '#812942', '#AC4052', '#D2695F']),
      skin: A.ramp(['#6B3F47', '#A56A62', '#D39C80', '#EFC8A4', '#FCE6C8']),
      hairB: A.ramp(['#2E1818', '#4C2B1E', '#724828', '#9C6E3C', '#C79B5C']),
      boot: A.ramp(['#1D1220', '#33202C', '#50343A', '#7A5448']),
      gold: A.ramp(['#7A4E1C', '#B8842E', '#EBC255', '#FFF0B0']),
      steel: A.ramp(['#33324A', '#565A74', '#8A92A8', '#C4CCD8', '#F2F6F8']),
      glass: A.ramp(['#1D4A40', '#2F7258', '#58A47A', '#A8DCB0'])
    });
  }

  /* ── hands ── s = skin, S = shade, g = ring, k = the line between fingers */
  var HANDS: any = {
    point: ['.......ss', '..sssssss', '.ssssssSS', 'ssgksS...', 'ssgksS...', 'sSskSS...', '.SSSS....'],
    open: ['....s.s..', '.s.ss.ss.', '.ss.ssssk', '..ssgksss', '..sssgsS.', '.sssssSS.', '..sssSS..', '...SSS...'],
    fist: ['..ssss..', '.sskskss', 'sgsksksS', 'ssssssSS', '.sSSSSS.', '..SSSS..'],
    rest: ['..ssssss..', '.sssskskss', 'ssgssksksS', 'sSSSSSSSSS']
  };
  function hand(G, kind, x, y, sk, ring, flip, turn?) {
    var r = HANDS[kind], w = r[0].length, h = r.length, L = pen(14, 14), i, j, c, a, b;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      c = { s: sk[2], S: sk[1], g: ring || sk[2], k: sk[1] }[r[j].charAt(i)];
      a = (flip ? w - 1 - i : i) - (w >> 1); b = j - (h >> 1);
      if (c) L.set(7 + (turn ? b * turn : a), 7 + (turn ? -a * turn : b), c);
    }
    L.ink(sk === M.pale ? '#5A3F5C' : '#4A2630');
    G.stamp(L, Math.round(x) - 7, Math.round(y) - 7);
  }

  /* ── the hero ── 68 x 88, soles at (34, 84): the walk hero drawn large, turned three quarters to the left */
  var HERO_W = 68, HERO_H = 88;
  /* lean: how far the chest goes; hx, hy: the head on top of that; squat: knees; far = the arm toward the merchant, mic = the other */
  var HERO: any = {
    idle: { lean: 0, hx: 0, hy: 0, squat: 0, far: [-15, -20, 0.25, 'fist'], mic: [-9, -34], eye: 'open', mouth: 'smile' },
    bounce: { lean: 0, hx: 0, hy: 1, squat: 2, far: [-15, -18, 0.3, 'fist'], mic: [-9, -33], eye: 'open', mouth: 'smile' },
    blink: { lean: 0, hx: 0, hy: 0, squat: 0, far: [-15, -20, 0.25, 'fist'], mic: [-9, -34], eye: 'shut', mouth: 'smile' },
    sing0: { lean: -5, hx: -4, hy: 1, squat: 1, far: [-28, -33, 0.1, 'point'], mic: [-13, -34], eye: 'open', mouth: 'wide' },
    sing1: { lean: -1, hx: -2, hy: 3, squat: 8, far: [-20, -9, -0.15, 'open'], mic: [-10, -34], eye: 'down', mouth: 'o' },
    sing2: { lean: 1, hx: 1, hy: -2, squat: -2, far: [-19, -60, -0.2, 'pointUp'], mic: [-8, -38], eye: 'up', mouth: 'wide' },
    sing3: { lean: 5, hx: 4, hy: 0, squat: 1, far: [27, -40, -0.2, 'pointR'], mic: [-4, -35], eye: 'shut', mouth: 'wide' },
    hurt: { lean: 6, hx: 3, hy: 2, squat: 3, far: [-14, -44, -0.3, 'open'], mic: [16, -14], eye: 'pain', mouth: 'grit' },
    guard: { lean: 0, hx: -1, hy: 3, squat: 6, far: [-7, -24, 0.4, 'fist'], mic: [15, -16], eye: 'shut', mouth: 'flat' },
    victory: { lean: 0, hx: 0, hy: -1, squat: -1, far: [-15, -20, 0.3, 'fist'], mic: [24, -55], eye: 'happy', mouth: 'wide' }
  };
  function heroLegs(G, x, y, sq) {
    var T = M.trous, top = y - 20 + sq, k = sq > 3 ? 4 : 1, L = pen(HERO_W, HERO_H);
    L.poly([x + 1, top - 2, x + 12, top - 2, x + 13 + k, top + 9, x + 11, y - 3, x + 4, y - 3, x + 3, top + 7], T[1]);     /* near leg */
    L.poly([x + 2, top, x + 5, top, x + 6, y - 4, x + 4, y - 4], T[2]);
    L.poly([x - 11, top - 2, x + 1, top - 2, x - 1, top + 8, x - 3, y - 3, x - 10, y - 3, x - 12 - k, top + 7], T[2]);
    L.poly([x - 11, top - 1, x - 8, top - 1, x - 8, y - 4, x - 10, y - 4, x - 12 - k, top + 7], T[3]);
    L.line([x - 6, top + 8, x - 3, top + 7], T[1]); L.line([x + 6, top + 9, x + 10, top + 8], T[0]);
    /* patched boots: a worn toe so the feet read on the boards */
    [[-14, 0], [2, 1]].forEach(function (f) {
      var fx = x + f[0];
      L.poly([fx + 3, y - 6, fx + 11, y - 6, fx + 12, y - 1, fx, y - 1, fx, y - 4], M.patch[f[1] ? 1 : 2]);
      L.rect(fx, y - 4, 4, 2, M.patch[f[1] ? 3 : 4]); L.rect(fx + 5, y - 5, 3, 2, M.patch[3]);
      L.rect(fx, y - 2, 12, 1, M.patch[f[1] ? 0 : 1]); L.rect(fx + 1, y - 1, 11, 1, M.trous[0]);
    });
    L.ink(M.ink); G.stamp(L, 0, 0);
  }
  function heroTorso(G, x, y, p) {
    var H = M.hood, L = pen(HERO_W, HERO_H), t = y - 38 + p.squat, b = y - 18 + p.squat, l = p.lean, dark = p === HERO.guard || p === HERO.hurt;
    /* the hoodie: narrow shoulders, a bell at the hem */
    L.poly([x - 9 + l, t, x + 9 + l, t, x + 12 + l, t + 5, x + 13 + l * 0.4, b - 4, x + 12, b + 1, x - 12, b + 1, x - 13 + l * 0.4, b - 4, x - 12 + l, t + 5], H[3]);
    L.poly([x - 9 + l, t, x - 4 + l, t, x - 7 + l * 0.5, b, x - 12, b, x - 13 + l * 0.4, b - 4, x - 12 + l, t + 5], H[4]);
    L.poly([x + 5 + l, t, x + 10 + l, t, x + 13 + l * 0.4, b - 4, x + 12, b, x + 5, b], H[2]);
    L.poly([x + 9 + l, t + 3, x + 12 + l, t + 5, x + 13 + l * 0.4, b - 4, x + 10, b, x + 9, b - 6], H[1]);
    /* folds, pocket, ribbed hem */
    L.line([x - 9 + l, t + 9, x - 5 + l, t + 11], H[3]); L.line([x + 3 + l, t + 8, x + 7 + l, t + 11], H[1]);
    L.poly([x - 8, b - 7, x + 5, b - 7, x + 8, b - 1, x - 10, b - 1], on(up(-1)));
    L.line([x - 7, b - 7, x + 5, b - 7], H[4]); L.line([x - 9, b - 3, x - 7, b - 7], H[4]);
    for (var i = -12; i < 12; i += 2) L.rect(x + i, b, 1, 1, H[1]);
    /* the small heart on the chest: the soul has left it while he dodges */
    var e = dark ? ['#251C4A', '#251C4A'] : ['#E23B55', '#FF9AAC'];
    L.rows(x - 5 + Math.round(l * 0.7), t + 7, ['a.a', 'baa', '.a.'], { a: e[0], b: e[1] });
    /* hood behind the neck, scarf, its tail in the wind */
    L.poly([x + 5 + l, t - 3, x + 13 + l, t - 1, x + 13 + l, t + 5, x + 6 + l, t + 4], H[2]);
    L.poly([x + 9 + l, t, x + 13 + l, t, x + 13 + l, t + 5, x + 9 + l, t + 4], H[1]);
    var S = M.scarf;
    L.poly([x - 12 + l, t - 8, x + 11 + l, t - 8, x + 14 + l, t - 2, x + 12 + l, t + 3, x + 7 + l, t + 6, x - 7 + l, t + 7, x - 13 + l, t + 3, x - 14 + l, t - 3], S[2]);
    L.poly([x - 12 + l, t - 7, x + 2 + l, t - 7, x - 2 + l, t - 3, x - 13 + l, t - 2], S[3]);
    L.poly([x - 12 + l, t + 1, x + 1 + l, t + 2, x + 13 + l, t - 2, x + 12 + l, t + 3, x + 7 + l, t + 6, x - 7 + l, t + 7], S[1]);
    L.line([x - 12 + l, t + 1, x + 1 + l, t + 2, x + 12 + l, t - 2], S[0]); L.line([x - 8 + l, t + 4, x + 2 + l, t + 5], S[2]);
    L.poly([x + 8 + l, t, x + 13 + l, t + 1, x + 18 + l * 0.6, t + 9, x + 17 + l * 0.6, t + 15, x + 13 + l * 0.6, t + 12, x + 11 + l, t + 6], S[2]);
    L.poly([x + 12 + l, t + 3, x + 18 + l * 0.6, t + 9, x + 17 + l * 0.6, t + 15, x + 14 + l * 0.6, t + 11], S[1]);
    L.ink(M.ink); G.stamp(L, 0, 0);
  }
  /* the torn cloak: hangs open behind him from the shoulders to the shins, the hem in rags */
  function heroCloak(G, x, y, p) {
    var C = M.cloak, L = pen(HERO_W, HERO_H), t = y - 39 + p.squat, l = p.lean, h = y - 9;
    L.poly([x - 9 + l, t, x + 10 + l, t, x + 17 + l, t + 7, x + 20 + l * 0.4, h - 4, x + 21, h + 2, x + 17, h - 3, x + 15, h + 4, x + 11, h - 2, x + 8, h + 1, x - 7, h + 1, x - 10, h - 3, x - 13, h + 4, x - 16, h - 2, x - 20, h + 2, x - 19 + l * 0.4, h - 5, x - 16 + l, t + 7], C[2]);
    L.poly([x - 9 + l, t, x - 12 + l, t + 7, x - 15 + l * 0.4, h - 3, x - 20, h + 2, x - 19 + l * 0.4, h - 5, x - 16 + l, t + 7], C[4]);
    L.poly([x + 10 + l, t, x + 17 + l, t + 7, x + 20 + l * 0.4, h - 4, x + 21, h + 2, x + 17, h - 3, x + 13 + l * 0.4, t + 14], C[1]);
    L.line([x + 16 + l, t + 8, x + 18, h - 4], C[3]); L.line([x - 14 + l, t + 9, x - 17, h - 5], C[5]);
    L.ink(M.ink); G.stamp(L, 0, 0);
  }
  function heroHead(G, cx, cy, p) {
    var H = M.hair, S = M.pale, L = pen(HERO_W, HERO_H), k = M.ink;
    /* the round mass of hair, a cowlick, tufts at the nape */
    L.ball(cx + 1, cy - 2, 18, 17, H.slice(0, 5), -0.4);
    L.poly([cx + 1, cy - 17, cx + 3, cy - 22, cx + 8, cy - 23, cx + 6, cy - 20, cx + 8, cy - 16], H[2]);
    L.poly([cx + 2, cy - 18, cx + 4, cy - 22, cx + 7, cy - 23, cx + 4, cy - 18], H[3]);
    L.poly([cx + 12, cy + 4, cx + 20, cy + 2, cx + 21, cy + 10, cx + 17, cy + 9, cx + 16, cy + 15, cx + 12, cy + 12, cx + 9, cy + 16, cx + 7, cy + 11], H[1]);
    L.line([cx + 12, cy + 12, cx + 14, cy + 6], H[0]); L.line([cx + 17, cy + 9, cx + 17, cy + 4], H[0]);
    /* the face: round cheek, small chin, turned left */
    L.poly([cx - 14, cy - 5, cx + 7, cy - 6, cx + 9, cy + 6, cx + 6, cy + 11, cx + 1, cy + 14, cx - 7, cy + 14, cx - 12, cy + 11, cx - 14, cy + 6], S[2]);
    L.poly([cx + 3, cy - 4, cx + 9, cy - 4, cx + 9, cy + 6, cx + 6, cy + 11, cx + 1, cy + 14, cx - 3, cy + 14, cx + 3, cy + 10, cx + 5, cy + 4], S[1]);
    L.rect(cx - 12, cy + 8, 4, 2, '#E59AA4'); L.rect(cx + 1, cy + 8, 4, 2, '#E59AA4');
    /* bangs: five locks over the brow, the side lock in front of the ear */
    L.poly([cx - 15, cy - 8, cx + 10, cy - 10, cx + 13, cy + 5, cx + 10, cy + 11, cx + 8, cy + 3, cx + 6, cy + 1, cx + 5, cy - 2, cx + 1, cy + 2, cx, cy - 3, cx - 4, cy + 3, cx - 6, cy - 3, cx - 10, cy + 1, cx - 11, cy - 3, cx - 15, cy + 4, cx - 17, cy - 1], H[2]);
    L.line([cx - 15, cy + 2, cx - 15, cy - 4], H[3]); L.line([cx - 10, cy - 1, cx - 9, cy - 6, cx - 6, cy - 11], H[3]);
    L.line([cx - 4, cy + 1, cx - 3, cy - 5, cx, cy - 11], H[3]); L.line([cx + 1, cy, cx + 3, cy - 6], H[1]);
    L.line([cx + 9, cy + 8, cx + 9, cy - 1, cx + 7, cy - 7], H[1]); L.line([cx + 11, cy + 4, cx + 11, cy - 3], H[3]);
    /* the sheen: a broken band along the crown */
    L.poly([cx - 11, cy - 10, cx - 7, cy - 14, cx - 1, cy - 16, cx, cy - 14, cx - 5, cy - 12, cx - 9, cy - 8], H[4]);
    L.rect(cx + 2, cy - 15, 3, 2, H[4]); L.line([cx - 9, cy - 11, cx - 6, cy - 13], H[5]);
    L.line([cx + 14, cy - 9, cx + 17, cy - 3, cx + 17, cy + 1], H[3]);
    L.ink(k);
    /* features */
    var ex = cx - 10, fx = cx + 1, ey = cy + 2;
    function eye(x) {
      if (p.eye === 'shut') { L.line([x, ey + 3, x + 1, ey + 4, x + 3, ey + 4], k); return; }
      if (p.eye === 'happy') { L.line([x, ey + 3, x + 1, ey + 2, x + 2, ey + 2, x + 3, ey + 3], k); return; }
      if (p.eye === 'pain') { L.line([x, ey + 1, x + 3, ey + 3, x, ey + 5], k); return; }
      L.rect(x, ey, 4, 6, k); L.cut(x, ey, 0, 0); L.set(x, ey, S[2]); L.set(x + 3, ey + 5, S[2]);
      L.rect(x + 1, ey + 3, 2, 2, '#7560A0');
      L.rect(x + (p.eye === 'up' ? 1 : 0) + 1, ey + (p.eye === 'down' ? 3 : 1), 1, 2, '#FFFFFF');
    }
    eye(ex); eye(fx);
    if (p.eye === 'pain') L.rows(cx + 16, cy - 12, ['.a.', '.a.', 'aba', 'aaa', '.a.'], { a: '#8AD2EA', b: '#FFFFFF' });
    var mx = cx - 6, my = cy + 10;
    if (p.mouth === 'wide') { L.rows(mx - 1, my - 1, ['kkkkkk', 'kwwwwk', 'kmmmmk', '.krrk.', '..kk..'], { k: k, m: '#5A1A34', r: '#E0647A', w: '#FFFFFF' }); }
    else if (p.mouth === 'o') L.rows(mx, my - 1, ['.kk.', 'kmmk', 'kmrk', '.kk.'], { k: k, m: '#5A1A34', r: '#E0647A' });
    else if (p.mouth === 'grit') L.rows(mx - 1, my, ['kkkkkk', 'kwkwkw', 'kkkkkk'], { k: k, w: '#FFFFFF' });
    else if (p.mouth === 'flat') L.rect(mx, my + 1, 3, 1, k);
    else L.line([mx - 1, my, mx, my + 1, mx + 2, my + 1, mx + 3, my], k);
    G.stamp(L, 0, 0);
  }
  function heroArm(G, x0, y0, x1, y1, bend, kind, bias) {
    var L = pen(HERO_W, HERO_H), k = kind === 'pointUp' || kind === 'pointR' ? 'point' : kind, d = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / d, uy = (y1 - y0) / d;
    L.limb(x0, y0, x1 - ux * 4, y1 - uy * 4, bend, 4.6, 4, M.hood, bias);
    L.limb(x1 - ux * 5, y1 - uy * 5, x1 - ux * 4, y1 - uy * 4, 0, 4, 4, M.hood, bias - 1);
    L.ink(M.ink);
    hand(L, k, x1, y1, M.pale, null, kind === 'point' || kind === 'open' ? x1 < x0 : false, kind === 'pointUp' ? 1 : 0);
    G.stamp(L, 0, 0);
  }
  function microphone(G, x, y, dx, dy) {
    var L = pen(HERO_W, HERO_H), S = M.steel, i;
    for (i = 0; i < 9; i++) L.rect(Math.round(x + dx * i) - 1, Math.round(y + dy * i) - 1, 3, 3, i < 6 ? '#3A3350' : S[1]);
    var hx = x + dx * 11, hy = y + dy * 11;
    L.ball(hx, hy, 4, 4, S.slice(1), 0.2);
    L.rect(Math.round(hx) - 2, Math.round(hy), 1, 1, S[1]); L.rect(Math.round(hx), Math.round(hy) + 1, 1, 1, S[1]); L.rect(Math.round(hx), Math.round(hy) - 2, 1, 1, S[2]);
    L.ink(M.ink); G.stamp(L, 0, 0);
  }
  function hero(name) {
    var p = HERO[name] || HERO.idle, G = pen(HERO_W, HERO_H), x = 34, y = 84, s = p.squat, l = p.lean, top = y - 32 + s;
    heroCloak(G, x, y, p);
    heroLegs(G, x, y, s);
    var back = p === HERO.sing3 || p === HERO.victory;
    if (p === HERO.victory) { heroArm(G, x + 9 + l, top - 1, x + p.mic[0], y + p.mic[1], -0.25, 'fist', 0); microphone(G, x + p.mic[0], y + p.mic[1] - 3, 0.1, -1); }
    heroTorso(G, x, y, p);
    if (p === HERO.sing2) heroArm(G, x - 9 + l, top - 1, x + p.far[0], y + p.far[1], p.far[2], p.far[3], 0.4);
    if (p === HERO.sing3) heroArm(G, x + 9 + l, top, x + p.far[0], y + p.far[1], p.far[2], 'pointR', 0);
    heroHead(G, x - 1 + l + p.hx, y - 53 + s + p.hy, p);
    if (!back && p !== HERO.sing2) heroArm(G, x - 9 + l, top, x + p.far[0], y + p.far[1] + (s > 3 ? 0 : s), p.far[2], p.far[3], 0.4);
    if (p === HERO.victory) heroArm(G, x - 9 + l, top, x + p.far[0], y + p.far[1], p.far[2], 'fist', 0.4);
    else if (p === HERO.hurt || p === HERO.guard) { microphone(G, x + p.mic[0], y + p.mic[1], 0.5, 0.86); heroArm(G, x + 9 + l, top, x + p.mic[0], y + p.mic[1], -0.2, 'fist', -0.4); }
    else { microphone(G, x + p.mic[0] + 6 + l, y + p.mic[1] + s + 5, -0.62, -0.5); heroArm(G, x + 9 + l, top + 1, x + p.mic[0] + 6 + l, y + p.mic[1] + s + 6, 0.55, 'fist', -0.2); }
    return G;
  }
  var heroMemo: any = {};
  function heroFrame(name, hot?) {
    mats();
    var key = name + (hot ? '!' : '');
    if (!heroMemo[key]) { var G = hero(name); if (hot) NEU.rhythmArt.embers(G, -1, M.ink); heroMemo[key] = G.bake(); }
    return heroMemo[key];
  }

  /* ── the merchant ── 104 x 96, the counter line at (52, 76); boots 16 lower */
  var MERCH_W = 104, MERCH_H = 96, AX = 52, AY = 76;
  function brocade(x, y, old) {            /* a woven diamond with a gold heart, every 6 x 6, half dropped */
    var V = M.vest, i = ((x + (Math.floor(y / 6) & 1) * 3) % 6 + 6) % 6, j = (y % 6 + 6) % 6, d = Math.abs(i - 2) + Math.abs(j - 2);
    return d === 0 ? M.gold[2] : d === 1 ? V[1] : d === 2 ? V[3] : V[2];
  }
  function merchBody(G, dy, lean) {
    var C = M.coat, B = M.hairB, x = AX, y = AY, L = pen(MERCH_W, MERCH_H), t = y - 27 + dy, l = lean;
    /* boots and breeches, hidden behind the counter while he is at the stall */
    [[-15, 1], [3, 0]].forEach(function (f) {
      L.poly([x + f[0] + 1, y + 4, x + f[0] + 11, y + 4, x + f[0] + 10, y + 11, x + f[0] + 2, y + 11], M.vest[f[1]]);
      L.poly([x + f[0], y + 9, x + f[0] + 11, y + 9, x + f[0] + 13, y + 16, x + f[0] - 1, y + 16], M.boot[1 + f[1]]);
      L.rect(x + f[0], y + 9, 11, 1, M.gold[1]); L.rect(x + f[0] + 1, y + 12, 3, 2, M.boot[3]);
    });
    /* the coat: heavy shoulders, a belly, skirts that split */
    L.poly([x - 14 + l, t, x + 14 + l, t, x + 22 + l, t + 5, x + 25 + l * 0.5, t + 15, x + 23, y - 2, x + 25, y + 9, x + 7, y + 10, x + 5, y + 4, x - 5, y + 4, x - 7, y + 10, x - 25, y + 9, x - 23, y - 2, x - 25 + l * 0.5, t + 15, x - 22 + l, t + 5], C[3]);
    L.poly([x - 14 + l, t, x - 7 + l, t, x - 13, y - 6, x - 17, y + 9, x - 25, y + 9, x - 23, y - 2, x - 25 + l * 0.5, t + 15, x - 22 + l, t + 5], C[4]);
    L.poly([x + 12 + l, t, x + 22 + l, t + 5, x + 25 + l * 0.5, t + 15, x + 23, y - 2, x + 25, y + 9, x + 15, y + 9, x + 16, y - 6], C[2]);
    L.poly([x + 20 + l, t + 5, x + 25 + l * 0.5, t + 15, x + 23, y - 2, x + 25, y + 9, x + 20, y + 9, x + 20, y - 4], C[1]);
    L.line([x - 21, y + 7, x - 17, y - 8, x - 18 + l, t + 12], C[3]); L.line([x + 18, y + 8, x + 16, y - 5], C[1]);
    L.line([x - 20 + l, t + 6, x - 15 + l, t + 3], C[5]);
    L.line([x - 24, y + 7, x - 8, y + 8], M.gold[1]); L.line([x + 8, y + 8, x + 24, y + 7], M.gold[0]);
    /* the waistcoat over the belly */
    L.poly([x - 7 + l, t, x + 7 + l, t, x + 11, y - 12, x + 10, y, x + 5, y + 5, x - 5, y + 5, x - 10, y, x - 11, y - 12], brocade);
    L.poly([x + 5 + l, t + 4, x + 8 + l, t + 2, x + 11, y - 12, x + 10, y, x + 5, y + 5, x + 6, y - 8], on(up(-1)));
    L.poly([x - 9, y + 1, x + 9, y + 1, x + 5, y + 5, x - 5, y + 5], on(up(-1)));
    L.line([x + Math.round(l / 2), t + 9, x, y + 4], M.vest[0]);
    for (var i = 0; i < 4; i++) { L.rect(x - 2, t + 10 + i * 6, 2, 2, M.gold[2]); L.set(x - 2, t + 10 + i * 6, M.gold[3]); L.set(x - 1, t + 11 + i * 6, M.gold[1]); }
    L.line([x + 1, y - 9, x + 4, y - 6, x + 8, y - 8], M.gold[2]); L.rect(x + 7, y - 8, 3, 3, M.gold[2]); L.set(x + 7, y - 8, M.gold[3]);
    /* pocket flaps */
    L.rect(x - 21, y - 3, 8, 3, C[3]); L.rect(x - 21, y - 3, 8, 1, C[5]); L.rect(x - 21, y, 8, 1, C[1]);
    L.rect(x + 13, y - 3, 7, 3, C[1]); L.rect(x + 13, y - 3, 7, 1, C[3]);
    /* a fur collar down to the first button */
    L.poly([x - 15 + l, t - 3, x - 5 + l, t - 4, x - 3 + l, t + 2, x - 6 + l, t + 9, x - 9 + l, t + 14, x - 12 + l, t + 10, x - 15 + l, t + 9, x - 16 + l, t + 5, x - 19 + l, t + 3], B[2]);
    L.poly([x + 5 + l, t - 4, x + 15 + l, t - 3, x + 19 + l, t + 3, x + 16 + l, t + 5, x + 15 + l, t + 9, x + 12 + l, t + 10, x + 9 + l, t + 14, x + 6 + l, t + 9, x + 3 + l, t + 2], B[1]);
    [[-15, 0], [-11, 3], [-14, 5], [-9, 7], [-10, -1], [-7, 1]].forEach(function (q) { L.line([x + q[0] + l, t + q[1], x + q[0] + 2 + l, t + q[1] + 2], B[3]); });
    [[-16, 1], [-12, -2], [-8, 4]].forEach(function (q) { L.rect(x + q[0] + l, t + q[1], 2, 1, B[4]); });
    [[8, 0], [12, 3], [9, 6], [13, -1]].forEach(function (q) { L.line([x + q[0] + l, t + q[1] + 1, x + q[0] + 1 + l, t + q[1] + 3], B[2]); });
    /* cravat and its pin */
    L.poly([x - 5 + l, t - 4, x + 5 + l, t - 4, x + 4 + l, t + 3, x + 6 + l, t + 8, x + l, t + 11, x - 5 + l, t + 8, x - 4 + l, t + 3], M.scarf[2]);
    L.poly([x + 1 + l, t - 4, x + 5 + l, t - 4, x + 4 + l, t + 3, x + 6 + l, t + 8, x + 1 + l, t + 10], M.scarf[1]);
    L.line([x - 3 + l, t + 5, x - 2 + l, t + 8], M.scarf[1]);
    L.rect(x - 2 + l, t + 2, 3, 3, '#4AC2A0'); L.set(x - 2 + l, t + 2, '#D8FFE8'); L.set(x + l, t + 4, '#1F6E5E');
    L.ink(M.brown); G.stamp(L, 0, 0);
  }
  /* eyes: open | shut | wince | glare; mouth: hum | sing | laugh | grim */
  function merchHead(G, hx, hy, f) {
    var S = M.skin, B = M.hairB, H = M.coat, L = pen(MERCH_W, MERCH_H), x = AX + hx, y = AY - 27 + hy, k = M.brown, i;
    /* sideburns, ears, the long face */
    L.poly([x - 13, y - 21, x + 13, y - 21, x + 14, y - 10, x + 12, y - 4, x - 12, y - 4, x - 14, y - 10], B[1]);
    L.line([x - 13, y - 17, x - 12, y - 7], B[3]); L.line([x - 11, y - 16, x - 11, y - 6], B[2]);
    L.poly([x - 16, y - 15, x - 12, y - 15, x - 12, y - 8, x - 15, y - 9], S[2]); L.rect(x - 14, y - 13, 1, 3, S[1]);
    L.poly([x + 12, y - 15, x + 16, y - 15, x + 15, y - 9, x + 12, y - 8], S[1]);
    L.poly([x - 10, y - 21, x + 11, y - 21, x + 11, y - 6, x + 8, y + 1, x + 3, y + 4, x - 4, y + 4, x - 8, y + 1, x - 10, y - 6], S[3]);
    L.poly([x + 7, y - 21, x + 11, y - 21, x + 11, y - 6, x + 8, y + 1, x + 3, y + 4, x - 1, y + 4, x + 5, y, x + 8, y - 6], S[2]);
    L.rect(x - 10, y - 21, 21, 3, S[1]); L.rect(x - 9, y - 18, 17, 1, S[2]);                          /* the brim's shade */
    L.rect(x - 9, y - 8, 4, 2, '#E08E7C'); L.rect(x + 7, y - 8, 3, 2, '#C9705F');
    /* eyes under heavy lids, looking where the note goes */
    [x - 8, x + 3].forEach(function (ex, n) {
      if (f.eye === 'open' || f.eye === 'glare') {
        L.rect(ex, y - 14, 6, 5, k); L.rect(ex + 1, y - 13, 4, 3, '#FFF2C4');
        L.rect(ex + 2 + Math.max(-1, Math.min(1, f.px)), y - 13 + (f.py > 0 ? 1 : 0), 2, 2, k);
        L.rect(ex, y - 14, 6, 1, f.py < 0 ? k : S[1]); L.rect(ex, y - 15, 6, 1, S[2]); L.rect(ex, y - 9, 6, 1, S[2]);
      } else if (f.eye === 'wince') L.line(n ? [ex + 4, y - 13, ex, y - 11, ex + 4, y - 9] : [ex, y - 13, ex + 4, y - 11, ex, y - 9], k);
      else L.line([ex, y - 11, ex + 1, y - 12, ex + 4, y - 12, ex + 5, y - 11], k);
      /* brows like two brushes */
      var g = f.eye === 'glare' ? 2 : 0, r = f.py < 0 || f.eye === 'shut' ? 1 : 0;
      L.poly(n ? [ex - 1, y - 17 + g - r, ex + 6, y - 18 - r, ex + 8, y - 15 - r, ex - 1, y - 14 + g - r] : [ex - 2, y - 15 - r, ex, y - 18 - r, ex + 7, y - 17 + g - r, ex + 7, y - 14 + g - r], B[n ? 1 : 2]);
      if (!n) L.rect(ex + 1, y - 17 - r, 3, 1, B[3]);
    });
    /* the mouth first, so the moustache hangs over it */
    if (f.mouth === 'sing') { L.oval(x + 1, y + 1, 4, 4, '#4A1226'); L.rect(x - 1, y + 3, 4, 1, '#D2606A'); L.rect(x - 1, y - 1, 4, 1, '#FFF6EA'); }
    else if (f.mouth === 'laugh') { L.poly([x - 7, y - 3, x + 9, y - 3, x + 6, y + 3, x + 1, y + 5, x - 4, y + 3], '#4A1226'); L.rect(x - 5, y - 1, 12, 1, '#FFF6EA'); L.rect(x - 2, y + 2, 6, 2, '#D2606A'); }
    else if (f.mouth === 'grim') L.line([x - 3, y + 2, x + 1, y + 1, x + 5, y + 2], k);
    else L.line([x - 2, y + 1, x + 4, y + 1], S[0]);
    L.rect(x - 1, y + 5, 4, 2, B[2]); L.rect(x, y + 7, 2, 1, B[1]);                                       /* chin tuft */
    /* the moustache: two swept wings, waxed tips */
    var d = f.mouth === 'grim' ? 2 : f.mouth === 'laugh' ? -1 : 0, m = y - 3;
    L.poly([x, m - 3, x - 5, m - 3, x - 10, m, x - 14, m - 1 + d, x - 17, m - 5 + d * 3, x - 15, m - 6 + d * 3, x - 18, m - 6 + d * 4, x - 19, m - 1 + d * 2, x - 14, m + 4 + d, x - 7, m + 4, x, m + 1], B[3]);
    L.poly([x + 1, m - 3, x + 6, m - 3, x + 11, m, x + 15, m - 1 + d, x + 18, m - 5 + d * 3, x + 16, m - 6 + d * 3, x + 19, m - 6 + d * 4, x + 20, m - 1 + d * 2, x + 15, m + 4 + d, x + 8, m + 4, x + 1, m + 1], B[2]);
    L.line([x - 16, m + d, x - 11, m + 3, x - 5, m + 3], B[1]); L.line([x + 17, m + d, x + 12, m + 3, x + 6, m + 3], B[1]);
    L.line([x - 11, m + 1, x - 5, m - 2, x - 2, m - 2], B[4]); L.line([x + 5, m - 1, x + 10, m + 1], B[3]);
    /* the nose */
    L.poly([x - 1, y - 13, x + 3, y - 13, x + 5, y - 7, x + 5, y - 4, x + 2, y - 3, x - 3, y - 4, x - 3, y - 7], S[3]);
    L.poly([x + 2, y - 13, x + 3, y - 13, x + 5, y - 7, x + 5, y - 4, x + 1, y - 3, x + 3, y - 6], S[2]);
    L.rect(x - 2, y - 7, 2, 2, S[4]); L.line([x - 3, y - 4, x + 3, y - 3], S[1]);
    /* the hat: a flared stovepipe, a wine band, a price tag nobody has paid */
    L.poly([x - 11, y - 21, x - 13, y - 37, x + 14, y - 37, x + 12, y - 21], H[3]);
    L.poly([x - 11, y - 21, x - 13, y - 37, x - 7, y - 37, x - 6, y - 21], H[4]); L.line([x - 10, y - 24, x - 11, y - 35], H[5]);
    L.poly([x + 5, y - 21, x + 6, y - 37, x + 14, y - 37, x + 12, y - 21], H[2]); L.poly([x + 9, y - 21, x + 10, y - 37, x + 14, y - 37, x + 12, y - 21], H[1]);
    L.oval(x + 0.5, y - 37, 13.5, 2.5, H[4]); L.oval(x + 1.5, y - 37, 10, 1.5, H[2]);
    L.poly([x - 11, y - 26, x + 13, y - 26, x + 12, y - 21, x - 11, y - 21], M.vest[3]); L.line([x - 11, y - 26, x + 3, y - 26], M.vest[4]); L.rect(x + 6, y - 26, 7, 5, M.vest[1]);
    L.rect(x - 3, y - 27, 7, 6, M.gold[2]); L.rect(x - 1, y - 25, 3, 3, M.vest[1]); L.rect(x - 3, y - 27, 7, 1, M.gold[3]); L.rect(x + 3, y - 26, 1, 5, M.gold[1]);
    L.poly([x + 7, y - 25, x + 12, y - 33, x + 17, y - 30, x + 12, y - 22], M.scarf[2]); L.line([x + 10, y - 27, x + 13, y - 30], M.vest[2]); L.line([x + 11, y - 25, x + 14, y - 28], M.vest[2]);
    L.poly([x - 20, y - 20, x - 17, y - 23, x - 9, y - 21, x + 10, y - 21, x + 18, y - 23, x + 21, y - 20, x + 16, y - 17, x - 15, y - 17], H[4]);
    L.poly([x - 18, y - 19, x + 19, y - 19, x + 16, y - 17, x - 15, y - 17], H[1]); L.line([x - 18, y - 21, x - 9, y - 20, x + 8, y - 20], H[5]);
    L.poly([x + 8, y - 21, x + 18, y - 23, x + 21, y - 20, x + 18, y - 19, x + 8, y - 19], H[2]);
    L.ink(k); G.stamp(L, 0, 0);
    if (f.eye === 'wince') { G.rows(x - 22, y - 26, ['.a.', 'aba', 'aaa'], { a: '#8AD2EA', b: '#FFFFFF' }); G.rows(x + 21, y - 30, ['.a.', 'aba', 'aaa'], { a: '#8AD2EA', b: '#FFFFFF' }); }
  }
  function merchArm(G, a, kind, flip, turn, bias) {
    var L = pen(MERCH_W, MERCH_H), x0 = AX + a[0], y0 = AY + a[1], x1 = AX + a[2], y1 = AY + a[3], d = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / d, uy = (y1 - y0) / d, C = M.coat;
    L.limb(x0, y0, x1 - ux * 6, y1 - uy * 6, a[4] || 0, 6, 5.5, C, bias);
    L.limb(x1 - ux * 7, y1 - uy * 7, x1 - ux * 5, y1 - uy * 5, 0, 6, 6, M.hairB, 0.4);                          /* fur cuff */
    L.ink(M.brown);
    hand(L, kind, x1, y1, M.skin, M.gold[2], flip, turn);
    G.stamp(L, 0, 0);
  }
  /* the wares he winds up with, drawn at the hand */
  function prop(G, kind, x, y) {
    var L = pen(MERCH_W, MERCH_H), D = M.gold, T = M.steel, W = M.hairB, E = M.glass;
    x += AX; y += AY;
    if (kind === 'coin') { L.ball(x, y - 7, 5, 5, D, 0.2); L.oval(x, y - 7, 3, 3, D[1]); L.rect(x - 1, y - 9, 1, 4, D[3]); L.rect(x, y - 9, 1, 4, D[2]); }
    else if (kind === 'bottle') {
      L.poly([x - 2, y - 15, x + 2, y - 15, x + 2, y - 9, x + 5, y - 6, x + 5, y + 3, x - 5, y + 3, x - 5, y - 6, x - 2, y - 9], E[1]);
      L.line([x - 4, y + 1, x - 4, y - 5, x - 1, y - 9], E[3]); L.rect(x - 2, y - 4, 6, 4, M.scarf[2]); L.rect(x - 1, y - 3, 4, 1, M.vest[2]); L.rect(x - 2, y - 17, 4, 3, W[3]);
    } else if (kind === 'axe') axe(L, x, y - 4, 0);
    else {
      L.poly([x - 5, y - 9, x + 5, y - 9, x + 9, y - 2, x + 8, y + 4, x - 8, y + 4, x - 9, y - 2], W[3]); L.poly([x - 5, y - 9, x - 1, y - 9, x - 4, y + 3, x - 8, y + 3, x - 9, y - 2], W[4]);
      L.poly([x - 6, y - 14, x + 6, y - 14, x + 3, y - 9, x - 3, y - 9], W[2]); L.rect(x - 4, y - 10, 9, 2, M.vest[3]); L.ball(x, y - 2, 3, 3, D, 0.2); L.rect(x - 3, y - 15, 3, 2, D[2]); L.rect(x + 1, y - 16, 3, 2, D[3]);
    }
    L.ink(M.brown); G.stamp(L, 0, 0);
  }
  /* the axe itself: a bearded blade on an ash haft, standing on (x, y) */
  function axe(L, x, y, tip) {
    var T = M.steel, W = M.hairB;
    L.rect(x - 1, y - 14, 3, 22, W[3]); L.rect(x - 1, y - 14, 1, 22, W[4]); L.rect(x + 1, y - 14, 1, 22, W[1]);
    L.rect(x - 1, y + 2, 3, 1, M.vest[3]); L.rect(x - 1, y + 4, 3, 1, M.vest[3]);
    L.poly([x - 2, y - 13, x + 4, y - 14, x + 10, y - 17, x + 12, y - 11, x + 11, y - 4, x + 7, y - 2, x + 5, y - 7, x - 2, y - 7], T[2]);
    L.poly([x + 8, y - 16, x + 10, y - 17, x + 12, y - 11, x + 11, y - 4, x + 7, y - 2, x + 9, y - 8], T[4]);
    L.poly([x - 2, y - 13, x + 4, y - 14, x + 8, y - 16, x + 7, y - 12, x - 2, y - 11], T[3]); L.rect(x - 3, y - 13, 6, 6, T[1]); L.rect(x - 3, y - 13, 6, 1, T[3]); L.rect(x - 1, y - 11, 2, 2, M.gold[2]);
  }

  /* pose -> the hand he sings with (tx, ty from the shoulder shX, shY), the other hand, what he holds, where he looks */
  function merchantPose(st: any) {
    st = st || {};
    var pose = st.pose || 'idle', b = st.breath ? 1 : 0;
    var r: any = { shX: 17, shY: -19 + b, tx: 21, ty: -5, prop: null, px: 1, py: 0, secondArm: [-17, -19 + b, -21, -5], hand: 'rest', hand2: 'rest', flip: false, turn: 0, bend: -0.25, dx: 0, dy: b };
    function go(o) { for (var k in o) r[k] = o[k]; }
    if (pose === 'call0') go({ secondArm: [-17, -20, -33, -27], hand2: 'point', px: -1, dx: -4, dy: 1 });
    else if (pose === 'call1') go({ tx: 27, ty: -11, hand: 'open', px: 0, py: 1, dy: 5, bend: 0.1 });
    else if (pose === 'call2') go({ tx: 27, ty: -50, hand: 'point', turn: -1, px: 0, py: -1, dy: -2, bend: 0.12 });
    else if (pose === 'call3') go({ tx: 36, ty: -28, hand: 'point', px: 1, dx: 4, dy: 1, bend: 0.1 });
    else if (pose === 'raise0') go({ tx: 27, ty: -44, prop: 'coin', hand: 'fist', dx: -2, bend: 0.2 });
    else if (pose === 'raise1') go({ tx: 31, ty: -27, prop: 'bottle', hand: 'fist', py: 1, bend: 0.3 });
    else if (pose === 'raise2') go({ tx: 26, ty: -50, prop: 'axe', hand: 'fist', py: -1, dx: -2, dy: -1, bend: 0.15 });
    else if (pose === 'raise3') go({ tx: 24, ty: -50, prop: 'sack', hand: 'open', dy: 2, bend: 0.2, secondArm: [-17, -19, -24, -50], hand2: 'open' });
    else if (pose === 'release') {
      var pat = st.pattern | 0, ang = typeof st.aimAngle === 'number' ? st.aimAngle : 0;
      if (pat === 0) go({ tx: 37, ty: -29, hand: 'open', dx: 3 });
      else if (pat === 1) go({ tx: 30, ty: -46, hand: 'open', py: -1, bend: 0.1 });
      else if (pat === 2) go({ tx: Math.round(17 + Math.cos(ang) * 20), ty: Math.round(-19 + Math.sin(ang) * 20), hand: 'open', bend: 0, px: Math.cos(ang) >= -0.2 ? 1 : -1, py: Math.sin(ang) > 0.35 ? 1 : Math.sin(ang) < -0.35 ? -1 : 0 });
      else go({ tx: 34, ty: -22, hand: 'open', py: 1, secondArm: [-17, -19, -34, -22], hand2: 'open', dy: 2 });
    } else if (pose === 'flinch') go({ tx: 30, ty: -38, hand: 'open', px: -1, dx: -5, dy: 2, bend: 0.3 });
    else if (pose === 'laugh') go({ tx: 7, ty: -10 + b, hand: 'rest', bend: -0.7, secondArm: [-17, -19 + b, -7, -10 + b], hand2: 'rest', px: 0, dy: b });
    else if (pose === 'slump') go({ tx: 15, ty: -5, px: 0, py: 1, dy: 6, secondArm: [-17, -15, -15, -5] });
    if (typeof st.aimX === 'number' || typeof st.aimY === 'number') {
      r.px = (st.aimX || 0) > 0 ? 1 : (st.aimX || 0) < 0 ? -1 : r.px;
      r.py = (st.aimY || 0) > 0 ? 1 : (st.aimY || 0) < 0 ? -1 : r.py;
    }
    return r;
  }
  /* the whole man in one baked frame. bare = no arms (on the rim his arm has to reach for the throw) */
  var merchMemo: any = {};
  function merchantFrame(st, bare?) {
    var m = merchantPose(st), laugh = st.laugh || st.pose === 'laugh', bob = laugh ? st.laughBob | 0 : 0;
    var eye = st.flinch ? 'wince' : st.slump || laugh ? 'shut' : st.glare ? 'glare' : 'open', mouth = laugh ? 'laugh' : st.sing ? 'sing' : st.slump || st.flinch || st.glare ? 'grim' : 'hum';
    var key = [st.pose, m.tx, m.ty, m.dx, m.dy, m.px, m.py, eye, mouth, bob, bare ? 1 : 0, st.hot ? 1 : 0].join();
    if (merchMemo[key]) return merchMemo[key];
    mats();
    var G = pen(MERCH_W, MERCH_H), s = m.secondArm, behind = m.ty < -36;
    if (!bare && behind) merchArm(G, [m.shX + m.dx, m.shY + m.dy, m.tx, m.ty, m.bend], m.hand, false, m.turn, -0.3);
    if (!bare && s[3] < -36) merchArm(G, [s[0] + m.dx, s[1] + m.dy, s[2], s[3], -0.2], m.hand2, true, 0, 0.3);
    merchBody(G, m.dy, m.dx);
    if (m.prop && !bare && behind) prop(G, m.prop, m.tx, m.ty);
    merchHead(G, Math.round(m.dx * 1.6), Math.round(m.dy * 1.4) - bob, { eye: eye, mouth: mouth, px: m.px, py: m.py });
    if (!bare && s[3] >= -36) merchArm(G, [s[0] + m.dx, s[1] + (m.dy > 1 ? m.dy : 0), s[2], s[3], m.hand2 === 'rest' && !laugh ? 0.25 : laugh ? 0.7 : 0], m.hand2, true, 0, 0.3);
    if (!bare && !behind) { merchArm(G, [m.shX + m.dx, m.shY + (m.dy > 1 ? m.dy : 0), m.tx, m.ty, m.bend], m.hand, false, m.turn, -0.3); if (m.prop) prop(G, m.prop, m.tx, m.ty); }
    if (st.hot) NEU.rhythmArt.embers(G, 1, M.brown);
    return (merchMemo[key] = G.bake());
  }

  /* on the rim: the throwing arm alone, (tx, ty) from the counter line. x, y = its hand inside the image */
  function rimArm(tx, ty) {
    tx = Math.max(-46, Math.min(46, Math.round(tx / 3) * 3)); ty = Math.max(-70, Math.min(14, Math.round(ty / 3) * 3));
    var key = 'rim' + tx + ',' + ty;
    if (!merchMemo[key]) { mats(); var G = pen(MERCH_W, MERCH_H); merchArm(G, [17, -19, tx, ty, -0.1], 'open', tx < 17, 0, -0.3); merchMemo[key] = G.bake(); }
    return { img: merchMemo[key], x: AX + tx, y: AY + ty };
  }

  NEU.merchantDuel = {
    INKC: INKC, MERCHANT_PAL: { hat: '#EBC255' }, rimArm: rimArm, heroFrame: heroFrame, HERO_W: HERO_W, HERO_H: HERO_H, HERO: HERO,
    merchantPose: merchantPose, merchantFrame: merchantFrame, MERCH_W: MERCH_W, MERCH_H: MERCH_H, AX: AX, AY: AY, axe: axe, mats: mats
  };
})();
