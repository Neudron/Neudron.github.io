/* crack-duel.ts: throw the broken sword, he parries it back!
   ───────────────────────────────────────────────────────────────────
   The sword broke in Act I, so you don't swing it like a normal blade:
   you THROW the broken hilt at the cube's bleeding corner.
   He pops out of the chrome and PARRIES it back with escalating, cheeky
   pixel-art sprites (img/act4/parry-sprites.png: hands, headbutt,
   finger-flick, ass-parry, elbow-blade, and high-kick) in a Sans-style
   volley rally:
     Round 1: hands -> head -> HIT 1!
     Round 2: finger -> ass -> elbow -> HIT 2!
     Round 3: hands -> head -> ass -> foot -> HIT 3 (swallows it -> finale)!

   Click / press Enter during the glowing return window to volley it
   right back faster. Miss a volley and it simply returns to your hand
   (and mercy trims the rally so nobody ever gets stuck). */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const INK = '#08080B', BONE = '#EDE7DE', VIOLET = '#B892FF', DEEP = '#6648AD';
  const PAL = [INK, BONE, VIOLET, DEEP].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));

  type ParryKind = 'hands' | 'head' | 'ass' | 'foot' | 'finger' | 'elbow';
  type Phase = 'sleep' | 'idle' | 'fly' | 'parry' | 'return' | 'volley' | 'stun' | 'miss';

  const SPR_IDX: Record<ParryKind, number> = { hands: 0, head: 1, ass: 2, foot: 3, finger: 4, elbow: 5 };
  const SPR_CELL = 88;
  let sprImg: HTMLImageElement | null = null;
  function ensureSheet() {
    if (sprImg) return sprImg;
    sprImg = new Image();
    sprImg.src = 'img/act4/parry-sprites.png';
    return sprImg;
  }

  const ROUNDS: ParryKind[][] = [
    ['hands', 'head'],
    ['finger', 'ass', 'elbow'],
    ['hands', 'head', 'ass', 'foot']
  ];
  const PARRY_CUE: Record<ParryKind, string> = {
    hands:  'he slapped it back! click to volley!',
    head:   'he headbutted it! hit it back!',
    ass:    'he parried it with his ass! send it back!',
    foot:   'he kicked it back! return it!',
    finger: 'he flicked it with one finger! send it back!',
    elbow:  'elbow parried! volley it back!'
  };
  const PARRY_TAG: Record<ParryKind, string> = {
    hands: 'SLAP!', head: 'BONK!', ass: 'BOOP!', foot: 'KICK!', finger: 'FLICK!', elbow: 'CLANG!'
  };
  const IDLE_CUE = [
    'throw the broken sword at the bleeding corner.',
    'he is showing off. throw it and volley his parries!',
    'one more hit. keep the rally going!'
  ];

  /* Tiny 3x5 pixel bitmap font for crisp impact pop-words */
  const GLYPH: Record<string, string[]> = {
    A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'],
    C: ['011', '100', '100', '100', '011'], F: ['111', '100', '110', '100', '100'],
    G: ['011', '100', '101', '101', '011'], I: ['111', '010', '010', '010', '111'],
    K: ['101', '101', '110', '101', '101'], L: ['100', '100', '100', '100', '111'],
    N: ['101', '111', '111', '111', '101'], O: ['010', '101', '101', '101', '010'],
    P: ['110', '101', '110', '100', '100'], S: ['011', '100', '010', '001', '110'],
    '!': ['010', '010', '010', '000', '010']
  };

  let phase: Phase = 'sleep', t = 0, span = 0, round = -1, stepIdx = 0, misses = 0;
  let wound: any = null, H = 720, from = { x: 0, y: 0 }, to = { x: 0, y: 0 }, pos = { x: 0, y: 0 }, spin = 0;
  let kind: ParryKind = 'hands', rally = 0, cue = '', impactAt = 0, impactKind: ParryKind = 'hands';
  let trailPts: { x: number; y: number }[] = [];
  let cv: HTMLCanvasElement | null = null, g: any = null, drawn = false;
  let pendingHit = false;

  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const out3 = (k: number) => 1 - Math.pow(1 - clamp(k), 3);
  const calm = () => !!(NEU.motion && NEU.motion.reduced());
  const sound = (n: string, v: number) => { const A = NEU.crackCine && NEU.crackCine.art; if (A) A.sound(n, v / 0.7); };
  const say = (s: string) => { if (s !== cue) { cue = s; if (NEU.crack && NEU.crack.cue) NEU.crack.cue(s); } };

  function needParries() {
    const base = ROUNDS[clamp(round, 0, 2)].length;
    return Math.max(1, base - Math.min(misses, base - 1));
  }
  function go(p: Phase, ms = Infinity) { phase = p; t = 0; span = ms; }

  /* Player throws the broken sword from (sx, sy) toward the wound, OR volleys it back! */
  function throwAt(sx: number, sy: number) {
    const C = NEU.crack, c = NEU.cubeCrack && NEU.cubeCrack.pos();
    if (!C || C.opened || !c) return null;
    ensureSheet();
    wound = c;
    if (round !== C.clicks) { round = Math.min(2, C.clicks); stepIdx = 0; misses = 0; rally = 0; }

    if (phase === 'fly' || phase === 'parry' || phase === 'stun') return 'busy';

    /* Counter-volley while the parried sword is coming back! */
    if (phase === 'return' || phase === 'volley') {
      const k = phase === 'volley' ? 1 : t / Math.max(1, span);
      if (k < 0.32) return 'busy';
      rally++;
      from = { x: pos.x, y: pos.y };
      to = { x: c.x, y: c.y };
      trailPts = [];
      const flyMs = Math.max(165, (calm() ? 340 : 255) - rally * 26);
      sound('scal/shield-hit-' + (1 + (rally % 3)), 0.85);
      sound('exo/kit-snap', 0.5);
      if (NEU.juice) NEU.juice.hit(rally >= 2 ? 'medium' : 'small');
      say('nice return! keep it up!');
      go('fly', flyMs);
      return 'volley';
    }

    /* Fresh throw from hand */
    rally = 0;
    from = { x: sx, y: sy };
    to = { x: c.x, y: c.y };
    trailPts = [];
    const flyMs = calm() ? 360 : 270;
    sound('polt/claw-wind', 0.75);
    go('fly', flyMs);
    return 'throw';
  }

  /* Sword arrives at the corner: either he parries it with a body part, or he eats the hit! */
  function arrive() {
    const seq = ROUNDS[clamp(round, 0, 2)], req = needParries();
    if (stepIdx < req) {
      kind = seq[stepIdx % seq.length];
      impactKind = kind;
      impactAt = performance.now();
      stepIdx++;
      const ang = (0.16 + ((stepIdx % 3) - 1) * 0.25) * Math.PI;
      const dist = Math.min(innerWidth * 0.25, H * 0.33);
      to = {
        x: clamp(wound.x + Math.cos(ang) * dist, 90, innerWidth - 90),
        y: clamp(wound.y + Math.sin(ang) * dist * 0.65, 90, H - 110)
      };
      from = { x: wound.x, y: wound.y };
      trailPts = [];
      if (NEU.squashCube) NEU.squashCube();
      if (NEU.cubeCrack && NEU.cubeCrack.drip) NEU.cubeCrack.drip(3);
      if (NEU.juice) NEU.juice.hit(kind === 'ass' ? 'medium' : 'small');
      if (kind === 'hands' || kind === 'elbow') sound('polt/bat', 0.85);
      else if (kind === 'head') sound('polt/pop', 0.95);
      else if (kind === 'ass') sound('polt/stick', 0.9);
      else if (kind === 'finger') sound('exo/kit-snap', 0.75);
      else sound('exo/thanatos-whip', 0.55);
      say(PARRY_CUE[kind]);
      go('parry', calm() ? 210 : 155);
    } else {
      sound(['polt/cut', 'scal/rend-cut', 'giga-hit'][clamp(round, 0, 2)], [0.9, 0.8, 0.95][clamp(round, 0, 2)]);
      pendingHit = true;
      stepIdx = 0; rally = 0; trailPts = [];
      go('stun', 240);
    }
  }

  function step(dt: number, at: any) {
    const C = NEU.crack, c = NEU.cubeCrack && NEU.cubeCrack.pos();
    H = innerHeight || 720;
    if (!C || C.opened || !c || c.y < 0 || c.y > H) { sleep(); return; }
    ensureSheet();
    wound = c;
    if (round !== C.clicks) { round = Math.min(2, C.clicks); stepIdx = 0; misses = 0; rally = 0; trailPts = []; go('idle'); }
    if (phase === 'sleep') { go('idle'); say(IDLE_CUE[round]); }

    t += dt * 1000;
    if (phase === 'idle') {
      pos = { x: at.x, y: at.y };
      say(IDLE_CUE[round]);
    } else if (phase === 'fly') {
      const k = clamp(t / span);
      pos = {
        x: mix(from.x, wound.x, k),
        y: mix(from.y, wound.y, k) - Math.sin(k * Math.PI) * H * 0.10
      };
      trailPts.push({ x: pos.x, y: pos.y });
      if (trailPts.length > 7) trailPts.shift();
      spin += dt * (calm() ? 420 : 1450 + rally * 200);
      if (t >= span) arrive();
    } else if (phase === 'parry') {
      pos = { x: wound.x + 20, y: wound.y + 6 };
      if (t >= span) {
        const retMs = Math.max(360, (calm() ? 780 : 540) - rally * 40);
        go('return', retMs);
      }
    } else if (phase === 'return') {
      const k = out3(t / span);
      pos = {
        x: mix(from.x, to.x, k),
        y: mix(from.y, to.y, k) - Math.sin(clamp(t / span) * Math.PI) * H * 0.13
      };
      trailPts.push({ x: pos.x, y: pos.y });
      if (trailPts.length > 6) trailPts.shift();
      spin -= dt * (calm() ? 360 : 1200 + rally * 160);
      if (t >= span) go('volley', calm() ? 760 : 480);
    } else if (phase === 'volley') {
      const bob = calm() ? 0 : Math.sin(t * 0.028) * 5;
      pos = { x: to.x, y: to.y + bob };
      spin -= dt * (calm() ? 180 : 560);
      if (t >= span) {
        misses++; stepIdx = 0; rally = 0; trailPts = [];
        sound('scal/graze', 0.7);
        say('missed the volley! throw it again!');
        go('miss', 380);
      }
    } else if (phase === 'miss') {
      const k = out3(t / span);
      pos = { x: mix(to.x, at.x, k), y: mix(to.y, at.y, k) };
      if (t >= span) go('idle');
    } else if (phase === 'stun') {
      pos = { x: wound.x, y: wound.y };
      if (t >= span) go('idle');
    }
    draw();
  }

  function consumeHit() {
    if (!pendingHit) return false;
    pendingHit = false;
    return true;
  }

  function sleep() {
    if (phase !== 'sleep') phase = 'sleep';
    pendingHit = false; cue = ''; trailPts = [];
    if (drawn && g && cv) { g.clearRect(0, 0, cv.width, cv.height); drawn = false; }
  }

  function hold() {
    if (phase === 'fly' || phase === 'parry' || phase === 'return' || phase === 'volley' || phase === 'miss') {
      return { x: pos.x, y: pos.y, spin, trail: phase === 'fly' || phase === 'return' ? 1 : 0.45 };
    }
    return null;
  }

  function oval(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 16) {
    const o: number[][] = [], cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, lx = Math.cos(a) * rx, ly = Math.sin(a) * ry;
      o.push([cx + lx * cr - ly * sr, cy + lx * sr + ly * cr]);
    }
    return o;
  }
  function star(cx: number, cy: number, r1: number, r2: number, pts = 8, rot = 0) {
    const o: number[][] = [];
    for (let i = 0; i < pts * 2; i++) {
      const a = rot + (i / (pts * 2)) * 6.2832, r = i % 2 ? r2 : r1;
      o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return o;
  }
  function drawWord(word: string, cx: number, cy: number, px: number, col: string) {
    const totalW = word.length * 4 * px - px;
    let x0 = Math.round(cx - totalW / 2), y0 = Math.round(cy);
    g.fillStyle = INK;
    for (let i = 0; i < word.length; i++) {
      const gl = GLYPH[word[i]];
      if (!gl) { x0 += 4 * px; continue; }
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (gl[r][c] === '1') {
        g.fillRect(x0 + c * px - px, y0 + r * px - px, px * 3, px * 3);
      }
      x0 += 4 * px;
    }
    x0 = Math.round(cx - totalW / 2);
    g.fillStyle = col;
    for (let i = 0; i < word.length; i++) {
      const gl = GLYPH[word[i]];
      if (!gl) { x0 += 4 * px; continue; }
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (gl[r][c] === '1') {
        g.fillRect(x0 + c * px, y0 + r * px, px, px);
      }
      x0 += 4 * px;
    }
  }

  function draw() {
    const A = NEU.crackCine && NEU.crackCine.art;
    if (!A || !wound) return;
    const cell = NEU.cubeCrack.cell(), W = Math.ceil(innerWidth / cell), h = Math.ceil(H / cell);
    if (!cv) {
      cv = document.createElement('canvas'); cv.className = 'crack-duel'; cv.setAttribute('aria-hidden', 'true');
      g = cv.getContext && cv.getContext('2d', { willReadFrequently: true }); document.body.appendChild(cv);
    }
    if (!g) return;
    if (cv.width !== W || cv.height !== h) { cv.width = W; cv.height = h; cv.style.width = W * cell + 'px'; cv.style.height = h * cell + 'px'; }
    g.clearRect(0, 0, W, h);
    if (phase === 'sleep') { drawn = false; return; }
    drawn = true;

    const x = wound.x / cell, y = wound.y / cell, u = h / 360, still = calm();

    /* 1. The bleeding void target split on the corner */
    const open = phase === 'stun' ? 1.35 : phase === 'fly' ? 0.65 : 0.35 + (still ? 0 : 0.08 * Math.sin(performance.now() / 180));
    const lens = (len: number, wide: number) => {
      const o: number[][] = [];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * 6.2832, l = Math.cos(a) * len, w = Math.sin(a) * Math.abs(Math.sin(a)) * wide;
        o.push([x + (l + w) * 0.7071, y + (-l + w) * 0.7071]);
      }
      return o;
    };
    const len = 0.068 * h * open, wide = 0.036 * h * open;
    A.paint(g, [lens(len, wide)], INK, BONE, 1.5 * u);
    A.paint(g, [lens(len * 0.55, wide * 0.55)], phase === 'stun' ? BONE : VIOLET, null, 0);

    /* 2. Dotted throw aim line when idle with sword in hand */
    if (phase === 'idle') {
      const sx = pos.x / cell, sy = pos.y / cell, d = Math.hypot(x - sx, y - sy);
      if (d > 22 * u && d < 240 * u) {
        for (let i = 1; i < 6; i++) {
          const k = i / 6, px2 = mix(sx, x, k), py2 = mix(sy, y, k) - Math.sin(k * Math.PI) * 18 * u;
          A.paint(g, [oval(px2, py2, 2.2 * u, 2.2 * u, 0, 8)], i % 2 ? BONE : VIOLET, null, 0);
        }
      }
    }

    /* 2b. Fast volley speed streak behind the flying broken sword */
    if (!still && trailPts.length > 2 && (phase === 'fly' || phase === 'return')) {
      const pts = trailPts.map((p, i) => [p.x / cell, p.y / cell, (1 + i * 0.65 + rally * 0.35) * u]);
      A.paint(g, [A.limb(pts)], phase === 'fly' ? BONE : VIOLET, null, 0);
    }

    /* 3. Anime parry star on impact (quantized with vector effects) */
    const sinceParry = (performance.now() - impactAt) / 760;
    const parryLive = impactAt > 0 && sinceParry >= 0 && sinceParry < 1;
    if (parryLive && sinceParry < 0.28) {
      const sk = sinceParry / 0.28, r = (12 + sk * 26) * u;
      A.paint(g, [star(x + 52 * u, y + 6 * u, r, r * 0.32, 8, sk * 0.6)], sk < 0.5 ? BONE : VIOLET, null, 0);
      A.paint(g, [star(x + 52 * u, y + 6 * u, r * 0.52, r * 0.16, 8, sk * 0.6)], INK, null, 0);
    }

    /* 4. Glowing VOLLEY ring + rally pips around the returning sword */
    if (phase === 'volley' || (phase === 'return' && t / span > 0.42)) {
      const sx = pos.x / cell, sy = pos.y / cell;
      const pulse = phase === 'volley' ? 1 - 0.35 * clamp(t / span) : 1.15;
      const R = 24 * u * pulse;
      A.paint(g, [oval(sx, sy, R, R, 0, 20)], 'transparent', phase === 'volley' ? BONE : VIOLET, 2.2 * u);
      if (phase === 'volley') {
        A.paint(g, [star(sx, sy, R * 1.18, R * 0.92, 8, still ? 0 : t * 0.004)], 'transparent', VIOLET, 1.3 * u);
      }
      const req = needParries();
      for (let i = 0; i < req; i++) {
        const px2 = sx + (i - (req - 1) / 2) * 8 * u, py2 = sy + R + 7 * u;
        A.paint(g, [oval(px2, py2, 2.6 * u, 2.6 * u, 0, 8)], i < stepIdx ? BONE : DEEP, INK, 0.8 * u);
      }
    }

    /* Hard 4-color pixel quantization on vector effects */
    const xs = [x, pos.x / cell], ys = [y, pos.y / cell];
    for (const p of trailPts) { xs.push(p.x / cell); ys.push(p.y / cell); }
    const pad = Math.ceil(110 * u);
    const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad)), y0 = Math.max(0, Math.floor(Math.min(...ys) - pad));
    const w = Math.min(W, Math.ceil(Math.max(...xs) + pad)) - x0, n = Math.min(h, Math.ceil(Math.max(...ys) + pad)) - y0;
    if (w >= 1 && n >= 1) {
      const im = g.getImageData(x0, y0, w, n), d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
        let b = 0, best = 1e9;
        for (let p = 0; p < 4; p++) {
          const q = PAL[p], e = Math.abs(d[i] - q[0]) + Math.abs(d[i + 1] - q[1]) + Math.abs(d[i + 2] - q[2]);
          if (e < best) { best = e; b = p; }
        }
        d[i] = PAL[b][0]; d[i + 1] = PAL[b][1]; d[i + 2] = PAL[b][2]; d[i + 3] = 255;
      }
      g.putImageData(im, x0, y0);
    }

    /* 5. Blit the crisp 6-color Codixel pixel-art parry sprite on top (1:1 art-pixel grid!) */
    if (parryLive && sprImg && sprImg.complete && sprImg.naturalWidth > 0) {
      const pk = sinceParry;
      const pop = pk < 0.14 ? out3(pk / 0.14) : pk > 0.74 ? 1 - (pk - 0.74) / 0.26 : 1;
      if (pop > 0.04) {
        const idx = SPR_IDX[impactKind] || 0;
        const lunge = pk < 0.18 ? out3(pk / 0.18) : 1 - 0.12 * clamp((pk - 0.18) / 0.56);
        const sq = pk < 0.16 && !still ? 1 + 0.16 * Math.sin((pk / 0.16) * Math.PI) : 1;
        const sz = Math.round(SPR_CELL * u * 1.05);
        const dw = Math.max(1, Math.round(sz * pop * sq));
        const dh = Math.max(1, Math.round(sz * pop / sq));
        const dx = Math.round(x + 28 * u * lunge * pop - dw * 0.35);
        const dy = Math.round(y - 2 * u * pop - dh * 0.52);
        g.imageSmoothingEnabled = false;
        g.drawImage(sprImg, idx * SPR_CELL, 0, SPR_CELL, SPR_CELL, dx, dy, dw, dh);
      }
      if (pk < 0.65) {
        const rise = out3(pk / 0.65) * 18 * u;
        drawWord(PARRY_TAG[impactKind], x + 46 * u, y - 42 * u - rise, Math.max(1, Math.round(2 * u)), pk < 0.2 ? BONE : VIOLET);
      }
    }

    cv.classList.toggle('is-over', phase === 'parry');
  }

  NEU.crackDuel = {
    step, sleep, throwAt, hold, consumeHit,
    get phase() { return phase; },
    get kind() { return impactKind; },
    get isVolley() { return phase === 'volley' || (phase === 'return' && t / Math.max(1, span) > 0.42); },
    get isNear() { return phase !== 'sleep'; },
    get wound() { return wound; }
  };
})();
