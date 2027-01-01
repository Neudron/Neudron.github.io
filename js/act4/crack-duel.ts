/* crack-duel.ts: throw the broken sword, he parries it back!
   ───────────────────────────────────────────────────────────────────
   The sword broke in Act I, so you don't swing it like a normal blade:
   you THROW the broken hilt at the cube's bleeding corner.
   He pops out of the chrome and PARRIES it back with escalating, cheeky
   animations — hands, headbutt, finger-flick, ass-parry, belly-bounce,
   elbow-spike, and high-kick — turning it into a Sans-style volley rally:
     Round 1: hands -> head -> HIT 1!
     Round 2: finger -> ass -> belly -> HIT 2!
     Round 3: elbow -> head -> ass -> foot -> HIT 3 (swallows it -> finale)!

   Click / press Enter during the glowing return window to volley it
   right back faster. Miss a volley and it simply returns to your hand
   (and mercy trims the rally so nobody ever gets stuck). */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const INK = '#08080B', BONE = '#EDE7DE', VIOLET = '#B892FF', DEEP = '#6648AD';
  const PAL = [INK, BONE, VIOLET, DEEP].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));

  type ParryKind = 'hands' | 'head' | 'ass' | 'foot' | 'finger' | 'belly' | 'elbow';
  type Phase = 'sleep' | 'idle' | 'fly' | 'parry' | 'return' | 'volley' | 'stun' | 'miss';

  const ROUNDS: ParryKind[][] = [
    ['hands', 'head'],
    ['finger', 'ass', 'belly'],
    ['elbow', 'head', 'ass', 'foot']
  ];
  const PARRY_CUE: Record<ParryKind, string> = {
    hands:  'he slapped it back! click to volley!',
    head:   'he headbutted it! hit it back!',
    ass:    'he parried it with his ass! send it back!',
    foot:   'he kicked it back! return it!',
    finger: 'he flicked it with one finger! send it back!',
    belly:  'he belly-bounced it! hit it back!',
    elbow:  'elbow parried! volley it back!'
  };
  const PARRY_TAG: Record<ParryKind, string> = {
    hands: 'SLAP!', head: 'BONK!', ass: 'BOOP!', foot: 'KICK!', finger: 'FLICK!', belly: 'BOING!', elbow: 'CLANG!'
  };
  const IDLE_CUE = [
    'throw the broken sword at the bleeding corner.',
    'he is showing off. throw it and volley his parries!',
    'one more hit. keep the rally going!'
  ];

  /* Tiny 3x5 pixel bitmap font for crisp impact pop-words (SLAP!, BONK!, BOOP!, etc.) */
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
      if (NEU.juice) NEU.juice.hit(kind === 'ass' || kind === 'belly' ? 'medium' : 'small');
      if (kind === 'hands' || kind === 'elbow') sound('polt/bat', 0.85);
      else if (kind === 'head' || kind === 'belly') sound('polt/pop', 0.95);
      else if (kind === 'ass') sound('polt/stick', 0.9);
      else if (kind === 'finger') sound('exo/kit-snap', 0.75);
      else sound('exo/thanatos-whip', 0.55);
      say(PARRY_CUE[kind]);
      go('parry', calm() ? 200 : 145);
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
      pos = { x: wound.x + 14, y: wound.y + 8 };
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

  /* ── Pixel-art parry animations, comic pop-words & volley telegraph ─ */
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
    /* Dark ink backing for crisp readability */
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

  function drawParryBody(A: any, x: number, y: number, u: number, pk: number) {
    const pop = pk < 0.15 ? out3(pk / 0.15) : pk > 0.72 ? 1 - (pk - 0.72) / 0.28 : 1;
    if (pop <= 0.02) return;
    const ox = x + 16 * u * pop, oy = y + 10 * u * pop;

    if (impactKind === 'hands') {
      const swing = pk < 0.22 ? mix(-0.75, 0.55, out3(pk / 0.22)) : 0.55 + Math.sin(pk * 14) * 0.06;
      const ex = x + 12 * u * pop, ey = y - 10 * u * pop;
      const hx = x + (34 * Math.cos(swing) + 14) * u * pop, hy = y + (34 * Math.sin(swing) + 4) * u * pop;
      A.paint(g, [A.limb([[x - 10 * u, y - 8 * u, 13 * u * pop], [ex, ey, 11 * u * pop], [hx, hy, 9 * u * pop]])], INK, BONE, 1.5 * u);
      A.paint(g, [A.limb([[ex, ey, 5 * u * pop], [ex - 16 * u * pop, ey - 16 * u * pop, 0.6 * u]])], BONE, INK, 1.1 * u);
      A.hand(g, hx, hy, swing + 0.35, 1.55 * u * pop, pk < 0.18 ? 0.8 : 0.12, 1, 0);
    } else if (impactKind === 'finger') {
      /* ONE SMUG FINGER FLICK: fist curled up, single long clawed finger flicking straight out! */
      const fl = pk < 0.18 ? out3(pk / 0.18) : 1;
      const wx = x + 18 * u * pop, wy = y + 4 * u * pop;
      A.paint(g, [A.limb([[x - 10 * u, y - 4 * u, 13 * u * pop], [wx, wy, 12 * u * pop]])], INK, BONE, 1.5 * u);
      /* Curled fist palm */
      A.paint(g, [oval(wx + 8 * u * pop, wy + 2 * u * pop, 14 * u * pop, 13 * u * pop)], INK, BONE, 1.6 * u);
      /* Curled knuckle ridges */
      for (let i = 0; i < 3; i++) A.paint(g, [oval(wx + 12 * u * pop, wy + (4 + i * 5) * u * pop, 5 * u * pop, 2.8 * u * pop)], DEEP, BONE, 0.8 * u);
      /* Single huge extended flicking finger + bone talon! */
      const fx = wx + (16 + 34 * fl) * u * pop, fy = wy - (6 + 18 * fl) * u * pop;
      A.paint(g, [A.limb([[wx + 12 * u * pop, wy - 4 * u * pop, 5.5 * u * pop], [mix(wx, fx, 0.65), mix(wy, fy, 0.65) - 3 * u * pop, 4.8 * u * pop], [fx, fy, 3.8 * u * pop]])], INK, BONE, 1.6 * u);
      A.paint(g, [A.limb([[fx, fy, 3.6 * u * pop], [fx + 14 * u * pop, fy - 7 * u * pop, 0.5 * u]])], BONE, INK, 1.0 * u);
      /* Sparkle glint at the fingertip */
      A.paint(g, [star(fx + 14 * u * pop, fy - 7 * u * pop, 11 * u * pop, 2.5 * u * pop, 4, pk * 3)], BONE, null, 0);
    } else if (impactKind === 'head') {
      const lunge = pk < 0.2 ? out3(pk / 0.2) : 1 - 0.22 * clamp((pk - 0.2) / 0.5);
      const hx = x + 36 * u * lunge * pop, hy = y - 8 * u * pop;
      A.paint(g, [A.limb([[x - 6 * u, y - 4 * u, 14 * u * pop], [hx, hy, 12 * u * pop]])], INK, BONE, 1.5 * u);
      const R = 26 * u * pop;
      const headPoly = [
        [hx - R, hy - R * 0.72], [hx - R * 0.55, hy - R * 1.2], [hx, hy - R * 0.92],
        [hx + R * 0.55, hy - R * 1.26], [hx + R, hy - R * 0.72],
        [hx + R * 1.05, hy + R * 0.65], [hx + R * 0.55, hy + R], [hx - R * 0.55, hy + R], [hx - R * 1.05, hy + R * 0.65]
      ];
      A.paint(g, [headPoly], INK, BONE, 1.7 * u);
      if (pk < 0.28) {
        A.paint(g, [
          A.limb([[hx - 15 * u * pop, hy - 6 * u * pop, 2.1 * u], [hx - 5 * u * pop, hy, 2.1 * u], [hx - 15 * u * pop, hy + 6 * u * pop, 2.1 * u]]),
          A.limb([[hx + 15 * u * pop, hy - 6 * u * pop, 2.1 * u], [hx + 5 * u * pop, hy, 2.1 * u], [hx + 15 * u * pop, hy + 6 * u * pop, 2.1 * u]])
        ], BONE, null, 0);
      } else {
        for (const d of [-1, 1]) {
          A.paint(g, [oval(hx + d * 10 * u * pop, hy - 1 * u * pop, 7.2 * u * pop, 8.5 * u * pop)], BONE, null, 0);
          A.paint(g, [oval(hx + d * 11 * u * pop, hy, 3.2 * u * pop, 4.2 * u * pop)], INK, null, 0);
          A.paint(g, [[[hx + d * 10 * u * pop - 8 * u * pop, hy - 11 * u * pop], [hx + d * 10 * u * pop + 8 * u * pop, hy - 11 * u * pop], [hx + d * 10 * u * pop + 8 * u * pop, hy - 2.5 * u * pop], [hx + d * 10 * u * pop - 8 * u * pop, hy - 5 * u * pop]]], INK, null, 0);
        }
      }
      for (let i = 0; i < 3; i++) {
        const a = pk * 9 + i * 2.1, sx = hx + Math.cos(a) * 32 * u * pop, sy = hy - 28 * u * pop + Math.sin(a) * 8 * u * pop;
        A.paint(g, [star(sx, sy, 6.5 * u * pop, 2.3 * u * pop, 4, a)], i % 2 ? VIOLET : BONE, null, 0);
      }
    } else if (impactKind === 'ass') {
      const bump = pk < 0.2 ? out3(pk / 0.2) : 1 + Math.sin(pk * 18) * 0.09 * (1 - pk);
      const bx = x + 38 * u * bump * pop, by = y + 8 * u * pop;
      A.paint(g, [A.limb([[x - 10 * u, y - 6 * u, 18 * u * pop], [bx - 12 * u * pop, by, 21 * u * pop]])], INK, BONE, 1.6 * u);
      const c1 = oval(bx + 8 * u * pop, by - 12 * u * pop, 19 * u * pop, 18 * u * pop, -0.15);
      const c2 = oval(bx + 10 * u * pop, by + 13 * u * pop, 20 * u * pop, 18.5 * u * pop, 0.18);
      A.paint(g, [c1, c2], INK, BONE, 1.9 * u);
      A.paint(g, [A.limb([[bx - 2 * u * pop, by + 1 * u * pop, 2.0 * u * pop], [bx + 23 * u * pop, by + 1 * u * pop, 1.3 * u * pop]])], DEEP, null, 0);
      A.paint(g, [oval(bx + 14 * u * pop, by - 17 * u * pop, 6.5 * u * pop, 3.2 * u * pop, -0.35)], BONE, null, 0);
      A.paint(g, [oval(bx + 16 * u * pop, by + 9 * u * pop, 5.5 * u * pop, 2.8 * u * pop, 0.3)], VIOLET, null, 0);
      const px2 = x + 6 * u * pop, py2 = y - 28 * u * pop;
      A.paint(g, [oval(px2, py2, 16 * u * pop, 13.5 * u * pop)], INK, BONE, 1.5 * u);
      A.paint(g, [oval(px2 + 6 * u * pop, py2 - 1 * u * pop, 5.8 * u * pop, 6.2 * u * pop)], BONE, null, 0);
      A.paint(g, [oval(px2 + 8 * u * pop, py2 - 0.5 * u * pop, 2.6 * u * pop, 3.2 * u * pop)], INK, null, 0);
      if (pk < 0.5) {
        for (let i = 0; i < 3; i++) {
          const a = -0.5 + i * 0.5, r0 = (28 + pk * 36) * u, r1 = r0 + 16 * u;
          A.paint(g, [A.limb([[bx + Math.cos(a) * r0, by + Math.sin(a) * r0, 2.1 * u], [bx + Math.cos(a) * r1, by + Math.sin(a) * r1, 0.5 * u]])], i === 1 ? BONE : VIOLET, null, 0);
        }
      }
    } else if (impactKind === 'belly') {
      /* BELLY BOUNCE: puffs out a giant bouncy void belly + smug eyes above! */
      const boing = 1 + Math.sin(pk * 22) * 0.14 * (1 - pk);
      const bx = x + 36 * u * pop, by = y + 8 * u * pop;
      A.paint(g, [oval(bx, by, 28 * u * boing * pop, 26 * u * (2 - boing) * pop)], INK, BONE, 1.9 * u);
      /* Belly button & bouncy violet sheen */
      A.paint(g, [oval(bx + 12 * u * pop, by + 2 * u * pop, 3.2 * u * pop, 4.2 * u * pop)], DEEP, BONE, 0.9 * u);
      A.paint(g, [oval(bx + 10 * u * pop, by - 12 * u * pop, 7 * u * pop, 3.5 * u * pop, -0.3)], BONE, null, 0);
      /* Smug eyes peeking above the belly */
      const hx = bx - 8 * u * pop, hy = by - 30 * u * pop;
      A.paint(g, [oval(hx, hy, 17 * u * pop, 12 * u * pop)], INK, BONE, 1.5 * u);
      for (const d of [-1, 1]) {
        A.paint(g, [oval(hx + d * 6 * u * pop, hy, 4.5 * u * pop, 5 * u * pop)], BONE, null, 0);
        A.paint(g, [oval(hx + d * 7 * u * pop, hy + 0.5 * u * pop, 2 * u * pop, 2.5 * u * pop)], INK, null, 0);
      }
      /* Expanding boing rings */
      if (pk < 0.5) A.paint(g, [oval(bx + 20 * u * pop, by, (14 + pk * 26) * u, (18 + pk * 28) * u)], 'transparent', VIOLET, 1.5 * u);
    } else if (impactKind === 'elbow') {
      /* ELBOW SPIKE PARRY: slams a massive curved bone elbow blade straight into the sword! */
      const slam = pk < 0.16 ? out3(pk / 0.16) : 1;
      const ex = x + 38 * u * slam * pop, ey = y + 4 * u * pop;
      A.paint(g, [A.limb([[x - 10 * u, y - 14 * u, 16 * u * pop], [ex, ey, 19 * u * pop], [x + 12 * u * pop, y + 32 * u * pop, 13 * u * pop]])], INK, BONE, 1.8 * u);
      /* Giant swept bone elbow blade! */
      const blade = [
        [ex - 4 * u * pop, ey - 10 * u * pop],
        [ex + 32 * u * pop, ey - 18 * u * pop],
        [ex + 24 * u * pop, ey + 6 * u * pop],
        [ex - 4 * u * pop, ey + 10 * u * pop]
      ];
      A.paint(g, [blade], BONE, INK, 1.5 * u);
      A.paint(g, [A.limb([[ex + 6 * u * pop, ey - 4 * u * pop, 3.2 * u * pop], [ex + 24 * u * pop, ey - 11 * u * pop, 0.8 * u]])], VIOLET, null, 0);
    } else {
      /* FOOT / HIGH-KICK PARRY */
      const kick = pk < 0.18 ? out3(pk / 0.18) : 1;
      const kx = x + 20 * u * pop, ky = y + 14 * u * pop;
      const fx = x + 56 * u * kick * pop, fy = y - 18 * u * kick * pop;
      A.paint(g, [A.limb([[x - 10 * u, y + 6 * u, 15 * u * pop], [kx, ky, 13 * u * pop], [fx, fy, 10 * u * pop]])], INK, BONE, 1.7 * u);
      const boot = [
        [fx - 8 * u * pop, fy - 8 * u * pop],
        [fx + 18 * u * pop, fy - 22 * u * pop],
        [fx + 28 * u * pop, fy - 7 * u * pop],
        [fx + 8 * u * pop, fy + 13 * u * pop],
        [fx - 8 * u * pop, fy + 8 * u * pop]
      ];
      A.paint(g, [boot], INK, BONE, 1.8 * u);
      A.paint(g, [A.limb([[fx + 5 * u * pop, fy + 8 * u * pop, 4.2 * u * pop], [fx + 20 * u * pop, fy + 18 * u * pop, 0.6 * u]])], VIOLET, null, 0);
    }

    /* Crisp anime parry star at the outer impact edge + floating comic pixel word! */
    if (pk < 0.28) {
      const sk = pk / 0.28, r = (12 + sk * 24) * u;
      A.paint(g, [star(ox + 38 * u, oy + 4 * u, r, r * 0.32, 8, sk * 0.6)], sk < 0.5 ? BONE : VIOLET, null, 0);
      A.paint(g, [star(ox + 38 * u, oy + 4 * u, r * 0.52, r * 0.16, 8, sk * 0.6)], INK, null, 0);
    }
    if (pk < 0.65) {
      const rise = out3(pk / 0.65) * 18 * u;
      drawWord(PARRY_TAG[impactKind], ox + 36 * u, oy - 36 * u - rise, Math.max(1, Math.round(2 * u)), pk < 0.2 ? BONE : VIOLET);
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

    /* 3. Parry animation (hands / head / finger / ass / belly / elbow / foot) */
    const sinceParry = (performance.now() - impactAt) / 760;
    if (impactAt && sinceParry >= 0 && sinceParry < 1) {
      drawParryBody(A, x, y, u, sinceParry);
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
      /* Rally pips below the ring showing how many parries are left in this round */
      const req = needParries();
      for (let i = 0; i < req; i++) {
        const px2 = sx + (i - (req - 1) / 2) * 8 * u, py2 = sy + R + 7 * u;
        A.paint(g, [oval(px2, py2, 2.6 * u, 2.6 * u, 0, 8)], i < stepIdx ? BONE : DEEP, INK, 0.8 * u);
      }
    }

    cv.classList.toggle('is-over', phase === 'parry');

    /* Hard 4-color pixel quantization around the active region */
    const xs = [x, pos.x / cell], ys = [y, pos.y / cell];
    for (const p of trailPts) { xs.push(p.x / cell); ys.push(p.y / cell); }
    const pad = Math.ceil(110 * u);
    const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad)), y0 = Math.max(0, Math.floor(Math.min(...ys) - pad));
    const w = Math.min(W, Math.ceil(Math.max(...xs) + pad)) - x0, n = Math.min(h, Math.ceil(Math.max(...ys) + pad)) - y0;
    if (w < 1 || n < 1) return;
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

  NEU.crackDuel = {
    step, sleep, throwAt, hold, consumeHit,
    get phase() { return phase; },
    get kind() { return impactKind; },
    get isVolley() { return phase === 'volley' || (phase === 'return' && t / Math.max(1, span) > 0.42); },
    get isNear() { return phase !== 'sleep'; },
    get wound() { return wound; }
  };
})();
