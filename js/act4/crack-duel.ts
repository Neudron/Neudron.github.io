/* crack-duel.ts: throw the broken sword — the whole cube & its big void arms swat it away!
   ───────────────────────────────────────────────────────────────────
   The sword broke in Act I, so you THROW the broken hilt at the cube's
   bleeding corner. As it approaches, the cube's massive void arms emerge
   from behind the glass and coil back in anticipation, then smoothly whip
   through to swat, bat, catch-and-fling, or spin-deflect it back at you:
     Round 1: right-swat -> left-swat -> HIT 1!
     Round 2: cube-spin -> double-shove -> right-swat -> HIT 2!
     Round 3: left-swat -> claw-flick -> cube-spin -> double-shove -> HIT 3!

   It never holds still, and it is a bad loser: it hovers, darts about and
   slips out from under the first throws (DODGES) until it is out of breath.
   Throw then, and land it on the corner. Three misses and it slows down.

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
  const DODGES = [1, 2, 3], BREATH = [2600, 2100, 1700], WINDOW = [680, 560, 460];
  const TAUNT = ['too slow! it slipped right out.', 'missed again! it is having fun.', 'nothing but air! it shakes with laughter.'];
  let dodges = 1, breath = 0, clock = 0, dartIn = 0, dartX = 0, dartY = 0, away: any = null, slipped = false, locked = 0, fury = 0;
  const mercy = () => calm() || misses >= 3;

  /* A figure of eight with sudden dashes, like an angry thing on a string. It hangs still only to take a hit. */
  function dart(far: number) {
    const s = H / 720, was = dartX, side = Math.abs(was) < 30 * s ? (Math.random() < 0.5 ? -1 : 1) : was > 0 ? -1 : 1;
    dartX = side * (0.55 + Math.random() * 0.45) * far * s * (side < 0 ? 0.75 : 1);      /* the headline is on the left */
    dartY = (Math.random() * 1.1 - 0.5) * far * 0.3 * s;
  }
  function move(ms: number) {
    const Q = NEU.cubeCrack, r = clamp(round, 0, 2), s = H / 720;
    if (!Q.float) return;
    if (fury > 0) fury -= ms;
    if (phase === 'stun' || phase === 'parry') { if (phase === 'stun') { dartX = dartY = 0; Q.float(0, 0); } return; }
    if (phase === 'idle' && breath > 0) { breath -= ms; if (breath <= 0) { dodges = 1; dart(150); } }
    const tired = breath > 0 || mercy(), k = tired ? 0.3 : 1;
    clock += ms / 1000 * (tired ? 1.1 : 1.7 + r * 0.45);
    if (!tired && (dartIn -= ms) <= 0) { dartIn = [1500, 1100, 800][r] * (0.7 + Math.random() * 0.6); dart([130, 180, 220][r]); }
    if (tired) { dartX *= 0.95; dartY *= 0.95; }
    const shake = fury > 0 ? Math.sin(fury * 0.05) * 26 * s : 0, pant = breath > 0 ? Math.sin(clock * 9) * 7 * s : 0;
    Q.float(dartX + Math.sin(clock) * 46 * s * k + shake, dartY + Math.sin(clock * 2) * 22 * s * k + pant);
  }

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
  function throwAt(sx: number, sy: number, tx?: number, ty?: number) {
    const C = NEU.crack, c = (NEU.cubeCrack && NEU.cubeCrack.pos()) || (phase !== 'idle' && phase !== 'sleep' ? wound : null);
    if (!C || C.opened || !c) return null;
    wound = c;
    if (round !== C.clicks) { round = Math.min(2, C.clicks); stepIdx = 0; misses = 0; rally = 0; }

    if (phase === 'fly' || phase === 'parry' || phase === 'stun' || phase === 'miss') return 'busy';

    /* Counter-volley while the parried sword is coming back! */
    if (phase === 'return' || phase === 'volley') {
      const k = phase === 'volley' ? 1 : t / Math.max(1, span);
      if (!mercy() && (locked > 0 || k < 0.6)) { locked = 260; return 'busy'; }      /* too early, and mashing keeps it shut */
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
    /* off the corner it flies where it was sent; on it, the cube may still slip away */
    away = tx != null && Math.hypot(tx - c.x, ty! - c.y) > c.r * 1.25 ? { x: tx, y: ty, off: true } : !mercy() && breath <= 0 && dodges > 0 ? { x: c.x, y: c.y, off: false } : null;
    slipped = false;
    trailPts = [];
    const flyMs = calm() ? 500 : 430;
    sound('polt/claw-wind', 0.7);
    go('fly', flyMs);
    return 'throw';
  }

  /* Sword arrives at the corner: the whole 3D cube shoves/spins and its big void arms swat it away! */
  function arrive() {
    if (away) {                                       /* nothing there any more */
      const off = away.off;
      to = { x: away.x, y: away.y }; away = null; trailPts = [];
      sound('scal/graze', 0.9);
      if (off) { misses++; say(misses >= 3 ? 'it is getting sloppy. aim for the bleeding corner.' : 'wide! hit the bleeding corner, not the glass.'); }
      else if (--dodges > 0) say(TAUNT[(DODGES[clamp(round, 0, 2)] - dodges + 2) % 3]);
      else { breath = BREATH[clamp(round, 0, 2)]; say('it is out of breath. now!'); }
      go('miss', 380);
      return;
    }
    const upcoming = nextKind();
    if (upcoming) {
      breath = 0;                                     /* awake again: it keeps moving through the rally */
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
    if (round !== C.clicks) { round = Math.min(2, C.clicks); stepIdx = 0; misses = 0; rally = 0; trailPts = []; parryClock = 999; dodges = DODGES[round]; breath = 0; away = null; fury = round && !calm() ? 900 : 0; go('idle'); }
    if (phase === 'sleep') { go('idle'); say(IDLE_CUE[round]); }

    /* Respect hit-stop so the impact frame holds cleanly without jumping */
    const stepMs = (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) ? dt * 150 : dt * 1000;
    t += stepMs; locked -= stepMs; move(stepMs);
    if (parryClock < parryDur) parryClock += stepMs;

    if (phase === 'idle') {
      pos = { x: at.x, y: at.y };
      say(breath > 0 ? 'it is out of breath. now!' : IDLE_CUE[round]);
    } else if (phase === 'fly') {
      if (away && !away.off && !slipped && t / span > 0.5) {      /* at the last moment */
        slipped = true; dart(260); dartIn = 900; if (NEU.cubeCrack.shove) NEU.cubeCrack.shove(dartX > 0 ? 5 : -5, 0, 0.9); sound('scal/dash-go-1', 0.6);
      }
      const goal = away || wound;
      const k = clamp(t / span), ek = inOut3(k);
      pos = {
        x: mix(from.x, goal.x, ek),
        y: mix(from.y, goal.y, ek) - Math.sin(k * Math.PI) * H * 0.11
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
      if (t >= span) go('volley', calm() ? 960 : mercy() ? 680 : WINDOW[clamp(round, 0, 2)]);
    } else if (phase === 'volley') {
      const bob = calm() ? 0 : Math.sin(t * 0.016) * 5;
      pos = { x: to.x, y: to.y + bob };
      spin -= (stepMs / 1000) * (calm() ? 160 : 420);
      if (t >= span) {
        misses++; stepIdx = 0; rally = 0; trailPts = []; dodges = Math.min(1, DODGES[round]);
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
    if (phase !== 'sleep') { phase = 'sleep'; dartX = dartY = 0; away = null; if (NEU.cubeCrack && NEU.cubeCrack.float) NEU.cubeCrack.float(0, 0); }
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

  /* Smooth anticipation wind-up + eased whip-through + held follow-through + graceful retract.
     Shoulders anchor directly to the rotating 3D cube's real side via NEU.cubeCrack.at(),
     and left/right arms stay cleanly outside their own sides — never tangled across the face. */
  function shoulderAt(side: number, mode: ParryKind, cx: number, cy: number, hw: number, cell: number) {
    const Q = NEU.cubeCrack;
    if (Q && Q.at) {
      const sy3 = mode === 'left-swat' && side < 0 ? -0.58 : -0.18;
      const p = Q.at(side * 1.04, sy3, 0.15);
      if (p) return { sx: p[0] / cell, sy: p[1] / cell };
    }
    return { sx: cx + side * hw * 0.96, sy: cy + hw * (mode === 'left-swat' && side < 0 ? 0.55 : 0.15) };
  }

  function armPoseAt(mode: ParryKind, side: number, sw: number, cx: number, cy: number, hw: number, wx: number, wy: number, cell: number, u: number, flickClamp: boolean) {
    const { sx, sy } = shoulderAt(side, mode, cx, cy, hw, cell);
    let hx = wx, hy = wy, a = 0.2, z = 2.0, curl = 0.12, bend = 0.72, turn = -1;

    if (mode === 'right-swat') {
      /* Right arm coils up-right outside the cube, then sweeps cleanly down-right through the corner! */
      hx = mix(wx + 24 * u, wx + 62 * u, sw);
      hy = mix(wy - 48 * u, wy + 24 * u, sw);
      a = mix(-0.85, 0.55, sw); z = 2.1; curl = 0.08; bend = 0.75; turn = -1;
    } else if (mode === 'left-swat') {
      /* Left arm sweeps cleanly UNDER the cube's bottom edge, never crossing the cube face! */
      hx = mix(cx - hw * 0.9, wx + 18 * u, sw);
      hy = mix(cy + hw * 1.25, wy + 34 * u, sw);
      a = mix(1.4, -0.15, sw); z = 2.05; curl = 0.1; bend = 0.82; turn = 1;
    } else if (mode === 'double-shove') {
      /* Left arm stays cleanly on the LEFT, right arm on the RIGHT — zero overlap! */
      hx = side > 0 ? mix(wx + 4 * u, wx + 58 * u, sw) : mix(cx - hw * 1.12, cx - hw * 1.48, sw);
      hy = side > 0 ? mix(wy - 22 * u, wy + 8 * u, sw) : mix(cy + hw * 0.2, cy - hw * 0.1, sw);
      a = side > 0 ? 0.15 : 2.95; z = 2.0; curl = 0.06; bend = 0.72; turn = -1;
    } else if (mode === 'cube-spin') {
      /* Both arms stay outside their own sides of the spinning 3D cube (symmetric, never crossed!) */
      const lift = Math.sin(sw * Math.PI) * 38 * u;
      hx = sx + side * (36 + 34 * sw) * u;
      hy = sy - lift + 14 * u * sw;
      a = side > 0 ? mix(-0.5, 0.4, sw) : mix(3.6, 2.7, sw); z = 2.0; curl = 0.08; bend = 0.65; turn = -1;
    } else {
      /* claw-flick: right arm reaches just past the corner, clamps shut, then flicks out right */
      const j = flickClamp && !calm() ? Math.sin(parryClock * 0.06) * 2.5 * u : 0;
      hx = mix(wx + 14 * u + j, wx + 64 * u, sw);
      hy = mix(wy + 4 * u - j, wy - 24 * u, sw);
      a = mix(0.4, -0.35, sw); z = 2.15; curl = flickClamp ? 1.15 : 0.06; bend = 0.74; turn = -1;
    }
    return { sx, sy, h: { x: hx, y: hy, a, z, curl, wig: 0, bend, turn, lag: 0 } };
  }

  /* Dark violet-ink liquid cuff where the arm emerges from the cube (no bright bone zig-zag) */
  function drawCuff(A: any, x: number, y: number, a: number, r: number, k: number) {
    const c = Math.cos(a), s = Math.sin(a), o: number[][] = [];
    for (let i = 0; i <= 6; i++) {
      const v = (i / 6 - 0.5) * 2, len = r * (0.3 + 0.55 * (i % 2 ? 1 : 0.55)) * k, w = r * 0.95 * v;
      o.push([x + c * len - s * w, y + s * len + c * w]);
    }
    o.push([x - c * r * 0.35 - s * r * 0.95, y - s * r * 0.35 + c * r * 0.95], [x - c * r * 0.35 + s * r * 0.95, y - s * r * 0.35 - c * r * 0.95]);
    A.paint(g, [o], INK, DEEP, 1.2);
  }

  function drawBigArms(A: any, W: number, h: number, cell: number, u: number) {
    if (!A.arm) return;
    const box = NEU.cubeCrack && NEU.cubeCrack.box ? NEU.cubeCrack.box() : { x: wound.x - 90, y: wound.y - 90, half: 110 };
    const cx = box.x / cell, cy = box.y / cell, hw = box.half / cell;
    const wx = wound.x / cell, wy = wound.y / cell;

    /* Phase A: Anticipation wind-up while the thrown sword is approaching (last 48% of fly!) */
    const incoming = phase === 'fly' && !away ? nextKind() : null;
    if (incoming && parryClock >= parryDur && t / Math.max(1, span) > 0.52) {
      const wk = in2((t / Math.max(1, span) - 0.52) / 0.48);
      const grow = out3(wk) * 0.85;
      const sides = incoming === 'right-swat' || incoming === 'claw-flick' ? [1]
        : incoming === 'left-swat' ? [-1]
        : [-1, 1];
      for (const side of sides) {
        const p = armPoseAt(incoming, side, 0.04 * wk, cx, cy, hw, wx, wy, cell, u, false);
        A.arm(g, p.sx, p.sy, p.h, p.h, side, u, grow, W, h);
        drawCuff(A, p.sx, p.sy, Math.atan2(p.h.y - p.sy, p.h.x - p.sx), 17 * u, grow);
      }
      return;
    }

    /* Phase B: Active parry whip-through -> back-out settle -> smooth retract */
    if (parryClock >= parryDur) return;
    const pk = clamp(parryClock / parryDur);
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
      const nowPose = armPoseAt(impactKind, side, swNow, cx, cy, hw, wx, wy, cell, u, flickClamp);
      const latePose = armPoseAt(impactKind, side, swLate, cx, cy, hw, wx, wy, cell, u, flickClamp);
      A.arm(g, nowPose.sx, nowPose.sy, nowPose.h, latePose.h, side, u, grow, W, h);
      drawCuff(A, nowPose.sx, nowPose.sy, Math.atan2(nowPose.h.y - nowPose.sy, nowPose.h.x - nowPose.sx), 17 * u, grow);
    }

    /* Compact bone/violet impact burst right behind the sword contact point */
    if (pk < 0.24) {
      const sk = out3(pk / 0.24), r = (14 + sk * 26) * u;
      A.paint(g, [star(wx + 20 * u, wy + 2 * u, r, r * 0.28, 8, sk * 0.65)], sk < 0.48 ? BONE : VIOLET, null, 0);
      A.paint(g, [star(wx + 20 * u, wy + 2 * u, r * 0.48, r * 0.14, 8, sk * 0.65)], INK, null, 0);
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
    if (phase === 'volley' || (phase === 'return' && t / span > 0.6)) {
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

    /* Keep the duel canvas below the sword (z-index 41 vs 42) so the broken sword is ALWAYS visible on top of the claw! */
    cv.classList.remove('is-over');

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
    /* while sans.ts drives the stab: the split stays on the cube as it glides home */
    redraw() { const c = drawn && NEU.cubeCrack.pos(); if (c) { wound = c; draw(); } },
    step, sleep, throwAt, hold, consumeHit,
    get phase() { return phase; },
    get kind() { return impactKind; },
    get isVolley() { return phase === 'volley' || (phase === 'return' && t / Math.max(1, span) > 0.6); },
    get isNear() { return phase !== 'sleep'; },
    get wound() { return wound; }
  };
})();
