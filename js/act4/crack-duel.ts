/* crack-duel.ts: throw the broken sword — the whole cube & its big void arms swat it away!
   ───────────────────────────────────────────────────────────────────
   The sword broke in Act I, so you THROW the broken hilt at the cube's
   bleeding corner. As it approaches, the cube's massive void arms emerge
   from behind the glass and coil back in anticipation, then smoothly whip
   through to swat, bat, catch-and-fling, or spin-deflect it back at you:
     Round 1: right-swat -> left-swat -> HIT 1!
     Round 2: cube-spin -> double-shove -> right-swat -> HIT 2!
     Round 3: left-swat -> claw-flick -> cube-spin -> double-shove -> HIT 3!

   Click / press Enter during the glowing return window to volley it
   right back. Miss a volley and it returns safely to your hand. */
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
  let kind: ParryKind = 'right-swat', rally = 0, cue = '', impactKind: ParryKind = 'right-swat';
  let parryClock = 999, parryDur = 1150;
  let trailPts: { x: number; y: number }[] = [];
  let cv: HTMLCanvasElement | null = null, g: any = null, drawn = false;
  let pendingHit = false;

  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const in2 = (k: number) => { const c = clamp(k); return c * c; };
  const out3 = (k: number) => 1 - Math.pow(1 - clamp(k), 3);
  const inOut3 = (k: number) => { const c = clamp(k); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; };
  const backOut = (k: number) => { const c = clamp(k), s = 1.35; return 1 + (s + 1) * Math.pow(c - 1, 3) + s * Math.pow(c - 1, 2); };
  const calm = () => !!(NEU.motion && NEU.motion.reduced());
  const sound = (n: string, v: number) => { const A = NEU.crackCine && NEU.crackCine.art; if (A) A.sound(n, v / 0.7); };
  const say = (s: string) => { if (s !== cue) { cue = s; if (NEU.crack && NEU.crack.cue) NEU.crack.cue(s); } };

  function needParries() {
    const base = ROUNDS[clamp(round, 0, 2)].length;
    return Math.max(1, base - Math.min(misses, base - 1));
  }
  function nextKind(): ParryKind | null {
    const seq = ROUNDS[clamp(round, 0, 2)], req = needParries();
    return stepIdx < req ? seq[stepIdx % seq.length] : null;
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
      if (k < 0.35) return 'busy';
      rally++;
      from = { x: pos.x, y: pos.y };
      to = { x: c.x, y: c.y };
      trailPts = [];
      const flyMs = Math.max(320, (calm() ? 480 : 410) - rally * 24);
      sound('scal/shield-hit-' + (1 + (rally % 3)), 0.8);
      sound('exo/kit-snap', 0.45);
      if (NEU.juice) NEU.juice.hit('small');
      say('nice return! keep it up!');
      go('fly', flyMs);
      return 'volley';
    }

    /* Fresh throw from hand */
    rally = 0;
    from = { x: sx, y: sy };
    to = { x: c.x, y: c.y };
    trailPts = [];
    const flyMs = calm() ? 500 : 430;
    sound('polt/claw-wind', 0.7);
    go('fly', flyMs);
    return 'throw';
  }

  /* Sword arrives at the corner: the whole 3D cube shoves/spins and its big void arms swat it away! */
  function arrive() {
    const upcoming = nextKind();
    if (upcoming) {
      kind = upcoming;
      impactKind = kind;
      parryClock = 0;
      parryDur = calm() ? 1250 : 1150;
      stepIdx++;
      const ang = (0.14 + ((stepIdx % 3) - 1) * 0.24) * Math.PI;
      const dist = Math.min(innerWidth * 0.26, H * 0.34);
      to = {
        x: clamp(wound.x + Math.cos(ang) * dist, 90, innerWidth - 90),
        y: clamp(wound.y + Math.sin(ang) * dist * 0.65, 90, H - 110)
      };
      from = { x: wound.x, y: wound.y };
      trailPts = [];

      /* Weighty, smooth 3D cube impulse */
      const Q = NEU.cubeCrack;
      if (Q && Q.shove) {
        if (kind === 'right-swat')        Q.shove(-6.4, -2.0, 0.9);
        else if (kind === 'left-swat')    Q.shove(6.8, 1.8, 0.9);
        else if (kind === 'double-shove') Q.shove(-2.6, -4.0, 1.0);
        else if (kind === 'cube-spin')    Q.shove(16.0, -2.4, 1.0);
        else                              Q.shove(-4.4, 2.4, 0.85);
      } else if (NEU.squashCube) NEU.squashCube();
      if (Q && Q.drip) Q.drip(5);
      if (NEU.juice) NEU.juice.hit(kind === 'double-shove' || kind === 'cube-spin' ? 'medium' : 'small');

      if (kind === 'double-shove') { sound('polt/bat', 0.85); sound('polt/claw-swing', 0.75); }
      else if (kind === 'cube-spin') sound('exo/thanatos-whip', 0.6);
      else if (kind === 'claw-flick') { sound('polt/stick', 0.8); sound('exo/kit-snap', 0.65); }
      else { sound('polt/bat', 0.8); sound('polt/claw-swing', 0.7); }
      say(PARRY_CUE[kind]);
      go('parry', calm() ? 280 : kind === 'claw-flick' ? 320 : 230);
    } else {
      sound(['polt/cut', 'scal/rend-cut', 'giga-hit'][clamp(round, 0, 2)], [0.9, 0.8, 0.95][clamp(round, 0, 2)]);
      pendingHit = true;
      stepIdx = 0; rally = 0; trailPts = [];
      go('stun', 280);
    }
  }

  function step(dt: number, at: any) {
    const C = NEU.crack, live = NEU.cubeCrack && NEU.cubeCrack.pos();
    H = innerHeight || 720;
    const busy = phase !== 'idle' && phase !== 'sleep';
    const c = live || (busy ? wound : null);
    if (!C || C.opened || !c || c.y < 0 || c.y > H) { sleep(); return; }
    wound = c;
    if (round !== C.clicks) { round = Math.min(2, C.clicks); stepIdx = 0; misses = 0; rally = 0; trailPts = []; parryClock = 999; go('idle'); }
    if (phase === 'sleep') { go('idle'); say(IDLE_CUE[round]); }

    /* Respect hit-stop so the impact frame holds cleanly without jumping */
    const stepMs = (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) ? dt * 150 : dt * 1000;
    t += stepMs;
    if (parryClock < parryDur) parryClock += stepMs;

    if (phase === 'idle') {
      pos = { x: at.x, y: at.y };
      say(IDLE_CUE[round]);
    } else if (phase === 'fly') {
      const k = clamp(t / span), ek = inOut3(k);
      pos = {
        x: mix(from.x, wound.x, ek),
        y: mix(from.y, wound.y, ek) - Math.sin(k * Math.PI) * H * 0.11
      };
      trailPts.push({ x: pos.x, y: pos.y });
      if (trailPts.length > 8) trailPts.shift();
      spin += (stepMs / 1000) * (calm() ? 360 : 1080 + rally * 140);
      if (t >= span) arrive();
    } else if (phase === 'parry') {
      const pk = clamp(t / span);
      const j = kind === 'claw-flick' && !calm() ? Math.sin(t * 0.06) * 3 : 0;
      pos = { x: wound.x + mix(12, 30, out3(pk)) + j, y: wound.y + 6 - j };
      if (t >= span) {
        const retMs = Math.max(580, (calm() ? 940 : 760) - rally * 45);
        go('return', retMs);
      }
    } else if (phase === 'return') {
      const k = clamp(t / span), ek = out3(k);
      pos = {
        x: mix(from.x, to.x, ek),
        y: mix(from.y, to.y, ek) - Math.sin(k * Math.PI) * H * 0.14
      };
      trailPts.push({ x: pos.x, y: pos.y });
      if (trailPts.length > 7) trailPts.shift();
      spin -= (stepMs / 1000) * (calm() ? 300 : 920 + rally * 120);
      if (t >= span) go('volley', calm() ? 960 : 680);
    } else if (phase === 'volley') {
      const bob = calm() ? 0 : Math.sin(t * 0.016) * 5;
      pos = { x: to.x, y: to.y + bob };
      spin -= (stepMs / 1000) * (calm() ? 160 : 420);
      if (t >= span) {
        misses++; stepIdx = 0; rally = 0; trailPts = [];
        sound('scal/graze', 0.7);
        say('missed the volley! throw it again!');
        go('miss', 480);
      }
    } else if (phase === 'miss') {
      const k = inOut3(t / span);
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
    pendingHit = false; cue = ''; trailPts = []; parryClock = 999;
    if (drawn && g && cv) { g.clearRect(0, 0, cv.width, cv.height); drawn = false; }
  }

  function hold() {
    if (phase === 'fly' || phase === 'parry' || phase === 'return' || phase === 'volley' || phase === 'miss') {
      return { x: pos.x, y: pos.y, spin, trail: phase === 'fly' || phase === 'return' ? 0.9 : 0.35 };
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

  /* Smooth anticipation wind-up + eased whip-through + held follow-through + graceful retract */
  function armPoseAt(mode: ParryKind, side: number, sw: number, cx: number, cy: number, hw: number, wx: number, wy: number, u: number, flickClamp: boolean) {
    const sx = cx + side * hw * 0.88, sy = cy + hw * 0.04;
    let hx = wx, hy = wy, a = 0.2, z = 2.55, curl = 0.12, bend = 0.65, turn = -1;

    if (mode === 'right-swat') {
      hx = mix(cx - hw * 0.18, wx + 132 * u, sw);
      hy = mix(cy + hw * 0.72, wy - 48 * u, sw);
      a = mix(-1.2, 0.42, sw); z = 2.7; curl = 0.06; bend = 0.58; turn = -1;
    } else if (mode === 'left-swat') {
      hx = mix(cx - hw * 1.65, wx + 102 * u, sw);
      hy = mix(cy - hw * 0.42, wy + 24 * u, sw);
      a = mix(2.4, 0.22, sw); z = 2.65; curl = 0.1; bend = 0.8; turn = 1;
    } else if (mode === 'double-shove') {
      hx = side > 0 ? mix(wx - 28 * u, wx + 124 * u, sw) : mix(cx - hw * 1.4, wx + 44 * u, sw);
      hy = side > 0 ? mix(wy - 72 * u, wy - 24 * u, sw) : mix(wy + 64 * u, wy + 30 * u, sw);
      a = side > 0 ? -0.32 : 0.46; z = 2.6; curl = 0.04; bend = 0.7; turn = -1;
    } else if (mode === 'cube-spin') {
      const ang = sw * Math.PI * 1.02 * side;
      hx = cx + Math.cos(ang - 0.35) * (hw + 126 * u) * side;
      hy = cy + Math.sin(ang) * 90 * u + hw * 0.14;
      a = side > 0 ? 0.12 : 3.0; z = 2.55; curl = 0.08; bend = 0.48; turn = -1;
    } else {
      const j = flickClamp && !calm() ? Math.sin(parryClock * 0.06) * 3 * u : 0;
      hx = mix(wx + 18 * u + j, wx + 132 * u, sw);
      hy = mix(wy + 4 * u - j, wy - 48 * u, sw);
      a = mix(0.5, -0.42, sw); z = 2.8; curl = flickClamp ? 1.15 : 0.04; bend = 0.62; turn = -1;
    }
    return { sx, sy, h: { x: hx, y: hy, a, z, curl, wig: 0, bend, turn, lag: 0 } };
  }

  function drawBigArms(A: any, W: number, h: number, cell: number, u: number) {
    if (!A.arm) return;
    const box = NEU.cubeCrack && NEU.cubeCrack.box ? NEU.cubeCrack.box() : { x: wound.x - 90, y: wound.y - 90, half: 110 };
    const cx = box.x / cell, cy = box.y / cell, hw = box.half / cell;
    const wx = wound.x / cell, wy = wound.y / cell;
    const ch = hw * 0.92;
    const hide = [[cx - ch, cy - ch], [cx + ch, cy - ch], [cx + ch, cy + ch], [cx - ch, cy + ch]];

    /* Phase A: Anticipation wind-up while the thrown sword is approaching (last 48% of fly!) */
    const incoming = phase === 'fly' ? nextKind() : null;
    if (incoming && parryClock >= parryDur && t / Math.max(1, span) > 0.52) {
      const wk = in2((t / Math.max(1, span) - 0.52) / 0.48);
      const grow = out3(wk) * 0.85;
      const sides = incoming === 'right-swat' || incoming === 'claw-flick' ? [1]
        : incoming === 'left-swat' ? [-1]
        : [-1, 1];
      for (const side of sides) {
        const p = armPoseAt(incoming, side, 0.04 * wk, cx, cy, hw, wx, wy, u, false);
        A.arm(g, p.sx, p.sy, p.h, p.h, side, u, grow, W, h, hide);
      }
      return;
    }

    /* Phase B: Active parry whip-through -> back-out settle -> smooth retract */
    if (parryClock >= parryDur) return;
    const pk = clamp(parryClock / parryDur);
    /* Already grown to 0.85 from anticipation -> eases to 1.0 smoothly, holds, then smoothly retracts */
    const grow = pk < 0.12 ? mix(0.85, 1.0, out3(pk / 0.12)) : pk > 0.64 ? 1 - inOut3((pk - 0.64) / 0.36) : 1;
    if (grow <= 0.03) return;

    const swingK = (k: number) => {
      if (impactKind === 'claw-flick') {
        if (k < 0.24) return 0.02;
        return backOut(clamp((k - 0.24) / 0.26));
      }
      return backOut(clamp(k / 0.28));
    };

    const sides = impactKind === 'right-swat' || impactKind === 'claw-flick' ? [1]
      : impactKind === 'left-swat' ? [-1]
      : [-1, 1];
    for (const side of sides) {
      const flickClamp = impactKind === 'claw-flick' && pk < 0.24;
      const swNow = swingK(pk), swLate = swingK(Math.max(0, pk - 0.06));
      const nowPose = armPoseAt(impactKind, side, swNow, cx, cy, hw, wx, wy, u, flickClamp);
      const latePose = armPoseAt(impactKind, side, swLate, cx, cy, hw, wx, wy, u, flickClamp);

      /* Smooth tapered crescent smear during the active whip-through */
      const smearStart = impactKind === 'claw-flick' ? 0.24 : 0.01;
      const smearEnd = smearStart + 0.26;
      if (!calm() && pk > smearStart && pk < smearEnd) {
        const sk = (pk - smearStart) / (smearEnd - smearStart);
        const p0 = armPoseAt(impactKind, side, swingK(Math.max(0, pk - 0.11)), cx, cy, hw, wx, wy, u, false);
        const p1 = armPoseAt(impactKind, side, swingK(Math.max(0, pk - 0.055)), cx, cy, hw, wx, wy, u, false);
        const sm = A.limb([
          [p0.h.x, p0.h.y, 1.2 * u],
          [p1.h.x, p1.h.y, 9.5 * u * (1 - sk * 0.5)],
          [nowPose.h.x, nowPose.h.y, 15 * u * (1 - sk)]
        ]);
        A.paint(g, [sm], sk < 0.45 ? BONE : VIOLET, null, 0);
      }
      A.arm(g, nowPose.sx, nowPose.sy, nowPose.h, latePose.h, side, u, grow, W, h, hide);
    }

    /* Smoothly expanding bone/violet impact burst + ring right on contact */
    if (pk < 0.26) {
      const sk = out3(pk / 0.26), r = (18 + sk * 42) * u;
      A.paint(g, [star(wx + 30 * u, wy + 2 * u, r, r * 0.28, 8, sk * 0.7)], sk < 0.48 ? BONE : VIOLET, null, 0);
      A.paint(g, [star(wx + 30 * u, wy + 2 * u, r * 0.48, r * 0.14, 8, sk * 0.7)], INK, null, 0);
      A.paint(g, [oval(wx + 30 * u, wy + 2 * u, r * 1.12, r * 1.12, 0, 20)], 'transparent', sk < 0.5 ? VIOLET : DEEP, 2 * u * (1 - sk * 0.5));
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

    /* 2b. Smooth volley speed streak behind the flying broken sword */
    if (!still && trailPts.length > 2 && (phase === 'fly' || phase === 'return')) {
      const pts = trailPts.map((p, i) => [p.x / cell, p.y / cell, (0.9 + i * 0.55 + rally * 0.25) * u]);
      A.paint(g, [A.limb(pts)], phase === 'fly' ? BONE : VIOLET, null, 0);
    }

    /* 3. Big void arms: anticipation wind-up + smooth whip-through + graceful retract */
    drawBigArms(A, W, h, cell, u);

    /* 4. Glowing VOLLEY ring + rally pips around the returning sword */
    if (phase === 'volley' || (phase === 'return' && t / span > 0.42)) {
      const sx = pos.x / cell, sy = pos.y / cell;
      const pulse = phase === 'volley' ? 1 - 0.3 * clamp(t / span) : 1.12;
      const R = 24 * u * pulse;
      A.paint(g, [oval(sx, sy, R, R, 0, 20)], 'transparent', phase === 'volley' ? BONE : VIOLET, 2.1 * u);
      if (phase === 'volley') {
        A.paint(g, [star(sx, sy, R * 1.16, R * 0.94, 8, still ? 0 : t * 0.003)], 'transparent', VIOLET, 1.2 * u);
      }
      const req = needParries();
      for (let i = 0; i < req; i++) {
        const px2 = sx + (i - (req - 1) / 2) * 8 * u, py2 = sy + R + 7 * u;
        A.paint(g, [oval(px2, py2, 2.6 * u, 2.6 * u, 0, 8)], i < stepIdx ? BONE : DEEP, INK, 0.8 * u);
      }
    }

    cv.classList.toggle('is-over', phase === 'parry');

    /* Hard 4-color pixel quantization across the active canvas */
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
