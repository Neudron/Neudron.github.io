/* crack-duel.ts: throw the broken sword — the whole cube & its big void arms swat it away!
   ───────────────────────────────────────────────────────────────────
   The sword broke in Act I, so you THROW the broken hilt at the cube's
   bleeding corner. The whole 3D cube twists/spins and its massive void
   arms (the exact same arms from crack-cine.ts) burst out from the cube's
   shoulders to swat, bat, catch-and-fling, or spin-deflect it back at you:
     Round 1: right-swat -> left-swat -> HIT 1!
     Round 2: cube-spin -> double-shove -> right-swat -> HIT 2!
     Round 3: left-swat -> claw-flick -> cube-spin -> double-shove -> HIT 3!

   Click / press Enter during the glowing return window to volley it
   right back faster. Miss a volley and it returns safely to your hand. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const INK = '#08080B', BONE = '#EDE7DE', VIOLET = '#B892FF', DEEP = '#6648AD';
  const PAL = [INK, BONE, VIOLET, DEEP].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));

  type ParryKind = 'right-swat' | 'left-swat' | 'double-shove' | 'cube-spin' | 'claw-flick';
  type Phase = 'sleep' | 'idle' | 'fly' | 'parry' | 'return' | 'volley' | 'stun' | 'miss';

  const ROUNDS: ParryKind[][] = [
    ['right-swat', 'left-swat'],
    ['cube-spin', 'double-shove', 'right-swat'],
    ['left-swat', 'claw-flick', 'cube-spin', 'double-shove']
  ];
  const PARRY_CUE: Record<ParryKind, string> = {
    'right-swat':   'swatted away! click to volley it back!',
    'left-swat':    'batted back! hit it again!',
    'double-shove': 'both arms shoved it back! volley!',
    'cube-spin':    'the whole cube spun it off! send it back!',
    'claw-flick':   'caught and flung back! return it!'
  };
  const IDLE_CUE = [
    'throw the broken sword at the bleeding corner.',
    'it is swatting it away. keep the volley going!',
    'one more hit. break through its guard!'
  ];

  let phase: Phase = 'sleep', t = 0, span = 0, round = -1, stepIdx = 0, misses = 0;
  let wound: any = null, H = 720, from = { x: 0, y: 0 }, to = { x: 0, y: 0 }, pos = { x: 0, y: 0 }, spin = 0;
  let kind: ParryKind = 'right-swat', rally = 0, cue = '', impactAt = 0, impactKind: ParryKind = 'right-swat';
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
    const C = NEU.crack, c = (NEU.cubeCrack && NEU.cubeCrack.pos()) || (phase !== 'idle' && phase !== 'sleep' ? wound : null);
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

  /* Sword arrives at the corner: the whole 3D cube shoves/spins and its big void arms swat it away! */
  function arrive() {
    const seq = ROUNDS[clamp(round, 0, 2)], req = needParries();
    if (stepIdx < req) {
      kind = seq[stepIdx % seq.length];
      impactKind = kind;
      impactAt = performance.now();
      stepIdx++;
      const ang = (0.14 + ((stepIdx % 3) - 1) * 0.26) * Math.PI;
      const dist = Math.min(innerWidth * 0.26, H * 0.34);
      to = {
        x: clamp(wound.x + Math.cos(ang) * dist, 90, innerWidth - 90),
        y: clamp(wound.y + Math.sin(ang) * dist * 0.65, 90, H - 110)
      };
      from = { x: wound.x, y: wound.y };
      trailPts = [];

      /* Physically shove / twist / spin the WHOLE 3D cube dramatically! */
      const Q = NEU.cubeCrack;
      if (Q && Q.shove) {
        if (kind === 'right-swat')        Q.shove(-8.2, -2.4, 1.0);
        else if (kind === 'left-swat')    Q.shove(8.8, 2.2, 1.0);
        else if (kind === 'double-shove') Q.shove(-3.2, -5.0, 1.0);
        else if (kind === 'cube-spin')    Q.shove(21.5, -3.2, 1.0);
        else                              Q.shove(-5.5, 3.2, 1.0);
      } else if (NEU.squashCube) NEU.squashCube();
      if (Q && Q.drip) Q.drip(6);
      if (NEU.juice) NEU.juice.hit(kind === 'double-shove' || kind === 'cube-spin' ? 'large' : 'medium');

      if (kind === 'double-shove') { sound('polt/bat', 0.9); sound('polt/claw-swing', 0.8); }
      else if (kind === 'cube-spin') sound('exo/thanatos-whip', 0.65);
      else if (kind === 'claw-flick') { sound('polt/stick', 0.85); sound('exo/kit-snap', 0.7); }
      else { sound('polt/bat', 0.85); sound('polt/claw-swing', 0.75); }
      say(PARRY_CUE[kind]);
      go('parry', calm() ? 220 : kind === 'claw-flick' ? 230 : 165);
    } else {
      sound(['polt/cut', 'scal/rend-cut', 'giga-hit'][clamp(round, 0, 2)], [0.9, 0.8, 0.95][clamp(round, 0, 2)]);
      pendingHit = true;
      stepIdx = 0; rally = 0; trailPts = [];
      go('stun', 240);
    }
  }

  function step(dt: number, at: any) {
    const C = NEU.crack, live = NEU.cubeCrack && NEU.cubeCrack.pos();
    H = innerHeight || 720;
    const busy = phase !== 'idle' && phase !== 'sleep';
    const c = live || (busy ? wound : null);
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
      /* On claw-flick, hold the sword in the big claw right beside the corner before flinging it */
      pos = { x: wound.x + 28, y: wound.y + 8 };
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

  /* Draw the cube's MASSIVE void arms (using crack-cine.ts's exact arm() rig) swatting the sword away! */
  function drawBigArms(A: any, W: number, h: number, cell: number, u: number, pk: number) {
    if (!A.arm) return;
    const box = NEU.cubeCrack && NEU.cubeCrack.box ? NEU.cubeCrack.box() : { x: wound.x - 90, y: wound.y - 90, half: 110 };
    const cx = box.x / cell, cy = box.y / cell, hw = box.half / cell;
    const wx = wound.x / cell, wy = wound.y / cell;
    const grow = pk < 0.14 ? out3(pk / 0.14) : pk > 0.72 ? 1 - (pk - 0.72) / 0.28 : 1;
    if (grow <= 0.04) return;
    /* Clip upper-arm shoulders cleanly behind the 3D cube hull */
    const ch = hw * 0.92;
    const hide = [[cx - ch, cy - ch], [cx + ch, cy - ch], [cx + ch, cy + ch], [cx - ch, cy + ch]];

    const mkArm = (side: number, k: number) => {
      const sw = out3(clamp(k / 0.26));
      const sx = cx + side * hw * 0.88, sy = cy + hw * 0.04;
      let hx = wx, hy = wy, a = 0.2, z = 2.55, curl = 0.15, bend = 0.65, turn = -1;

      if (impactKind === 'right-swat') {
        /* Huge right void arm whips from low-center out to far upper-right in a massive backhand arc! */
        hx = mix(cx - hw * 0.15, wx + 138 * u, sw);
        hy = mix(cy + hw * 0.72, wy - 56 * u, sw);
        a = mix(-1.25, 0.45, sw); z = 2.75; curl = 0.06; bend = 0.58; turn = -1;
      } else if (impactKind === 'left-swat') {
        /* Huge left void arm whips all the way across from far left to far right-bottom! */
        hx = mix(cx - hw * 1.75, wx + 108 * u, sw);
        hy = mix(cy - hw * 0.45, wy + 28 * u, sw);
        a = mix(2.45, 0.22, sw); z = 2.7; curl = 0.1; bend = 0.82; turn = 1;
      } else if (impactKind === 'double-shove') {
        /* BOTH massive arms burst wide out from both sides of the cube and shove outward together! */
        hx = side > 0 ? mix(wx - 24 * u, wx + 128 * u, sw) : mix(cx - hw * 1.45, wx + 46 * u, sw);
        hy = side > 0 ? mix(wy - 76 * u, wy - 28 * u, sw) : mix(wy + 68 * u, wy + 34 * u, sw);
        a = side > 0 ? -0.35 : 0.48; z = 2.65; curl = 0.04; bend = 0.72; turn = -1;
      } else if (impactKind === 'cube-spin') {
        /* Both arms fling wide outward like a cyclone as the whole 3D cube whips in a full spin! */
        const ang = sw * Math.PI * 1.1 * side;
        hx = cx + Math.cos(ang - 0.35) * (hw + 132 * u) * side;
        hy = cy + Math.sin(ang) * 96 * u + hw * 0.15;
        a = side > 0 ? 0.12 : 3.0; z = 2.6; curl = 0.08; bend = 0.48; turn = -1;
      } else {
        /* claw-flick: shoots straight to the sword, clamps shut with a shake, then flings wide open! */
        const snap = clamp((k - 0.22) / 0.16);
        const j = k < 0.22 ? Math.sin(k * 90) * 4 * u : 0;
        hx = mix(wx + 16 * u + j, wx + 136 * u, snap);
        hy = mix(wy + 4 * u - j, wy - 54 * u, snap);
        a = mix(0.55, -0.45, snap); z = 2.85; curl = k < 0.22 ? 1.2 : 0.04; bend = 0.62; turn = -1;
      }
      return { sx, sy, h: { x: hx, y: hy, a, z, curl, wig: 0, bend, turn, lag: 0 } };
    };

    const sides = impactKind === 'right-swat' || impactKind === 'claw-flick' ? [1]
      : impactKind === 'left-swat' ? [-1]
      : [-1, 1];
    for (const side of sides) {
      const nowPose = mkArm(side, pk);
      const latePose = mkArm(side, Math.max(0, pk - 0.07));
      /* Big sweeping crescent smear trail behind the swinging hand! */
      if (pk > 0.02 && pk < 0.32) {
        const prevPose = mkArm(side, Math.max(0, pk - 0.12));
        const midPose = mkArm(side, Math.max(0, pk - 0.06));
        const sm = A.limb([
          [prevPose.h.x, prevPose.h.y, 1.5 * u],
          [midPose.h.x, midPose.h.y, 11 * u],
          [nowPose.h.x, nowPose.h.y, 18 * u * (1 - pk / 0.32)]
        ]);
        A.paint(g, [sm], pk < 0.16 ? BONE : VIOLET, null, 0);
      }
      A.arm(g, nowPose.sx, nowPose.sy, nowPose.h, latePose.h, side, u, grow, W, h, hide);
    }

    /* Crisp bone/violet impact burst + expanding shockwave ring right where the big hand connects */
    if (pk < 0.3) {
      const sk = pk / 0.3, r = (20 + sk * 46) * u;
      A.paint(g, [star(wx + 32 * u, wy + 2 * u, r, r * 0.28, 8, sk * 0.85)], sk < 0.5 ? BONE : VIOLET, null, 0);
      A.paint(g, [star(wx + 32 * u, wy + 2 * u, r * 0.48, r * 0.14, 8, sk * 0.85)], INK, null, 0);
      A.paint(g, [oval(wx + 32 * u, wy + 2 * u, r * 1.1, r * 1.1, 0, 20)], 'transparent', sk < 0.5 ? VIOLET : DEEP, 2.2 * u);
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
    const open = phase === 'stun' ? 1.35 : phase === 'fly' ? 0.65 : 0.32 + (still ? 0 : 0.08 * Math.sin(performance.now() / 180));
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

    /* 2. Dotted throw aim arc when idle with sword in hand */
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

    /* 3. Big void arms erupting from the cube to swat / shove / spin / flick the sword away! */
    const sinceParry = (performance.now() - impactAt) / 760;
    if (impactAt > 0 && sinceParry >= 0 && sinceParry < 1) {
      drawBigArms(A, W, h, cell, u, sinceParry);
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

    cv.classList.toggle('is-over', phase === 'parry');

    /* Hard 4-color pixel quantization across the whole active canvas */
    const im = g.getImageData(0, 0, W, h), d = im.data;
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
    g.putImageData(im, 0, 0);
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
