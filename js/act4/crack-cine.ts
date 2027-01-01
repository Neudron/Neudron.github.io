/* crack-cine.js — the third knock.
   ───────────────────────────────────────────────────────────────────
   The cube runs over with chrome and spins. Two void arms with claws
   burst out of it and two void eyes open in its face, and that is all
   there is of it: the cube is never given a body. It is startled by its
   own hands, loves them, notices you, loses its temper, spins, beats at the
   inside of the screen, hooks its claws in the glass and tears the screen in two. You fall out
   of the tear into the dungeon.

   Split of work: this file owns the clock, the acting and the drawing of
   arms and eyes on a small canvas, where red = void, green = bone line,
   red + blue = violet, blue alone = behind the cube. scene.ts reads `act`
   every frame, poses the 3D cube, turns those colours into ink and light,
   and throws the pieces of the torn picture about.
   Z / X / Enter / a click jumps to the tear. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const MELT = 0.85, TURN = 2.0;                     /* the chrome, the first spin */
  const ARMS = 2.0, EYES = 2.25, LOOK = 2.75, LOVE = 3.5, YOU = 4.15, RAGE = 4.6, WHIRL = 5.3, SLAM = 6.25, GRIP = 7.75, STRAIN = 8.0, RIP = 8.65;
  const FALL = 1.25, AFTER = 1.1;                    /* seconds after the tear: falling, then the landing */
  const VOID = '#f00', LINE = '#0f0', GLOW = '#f0f', GHOST = '#00f';

  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
  const ease = (k: number) => k * k * (3 - 2 * k);
  const out = (k: number) => 1 - Math.pow(1 - k, 3);
  const back = (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  type P = number[];

  function paint(g: any, polys: P[][], fill: string, line: string | null, lw: number) {
    for (let pass = line ? 0 : 1; pass < 2; pass++) for (const q of polys) {
      g.beginPath();
      q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
      g.closePath();
      if (pass) { g.fillStyle = fill; g.fill(); } else { g.strokeStyle = line; g.lineWidth = lw * 2; g.stroke(); }
    }
  }
  /* a tapering limb through points [x, y, half width] */
  function limb(pts: P[]): P[] {
    const l: P[] = [], r: P[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / d * p[2], ny = (b[0] - a[0]) / d * p[2];
      l.push([p[0] + nx, p[1] + ny]); r.unshift([p[0] - nx, p[1] - ny]);
    });
    return l.concat(r);
  }
  type At = (x: number, y: number) => P;            /* the cube's face, -1..1 with y up, to canvas px */
  interface Ink { body: string; line: string; glow: string }
  const KEYS: Ink = { body: VOID, line: LINE, glow: GLOW };

  /* an open hand: palm, four hooked claws and a thumb. a = where it points, z = size, curl 0 flat .. 1 hooked, wig = fingers playing */
  function hand(x: number, y: number, a: number, z: number, curl: number, side: number, wig: number) {
    const ca = Math.cos(a), sa = Math.sin(a), at = (u: number, v: number, w = 0): P => [x + (u * ca - v * side * sa) * z, y + (u * sa + v * side * ca) * z, w * z];
    const polys = [[at(-6, -4), at(2, -9.5), at(12, -9), at(15, 0), at(12, 9), at(1, 9), at(-6, 4)]];
    const claw = (u: number, v: number, dir: number, len: number, w: number, i: number) => {
      const h = curl + wig * Math.sin(i * 1.5), b = dir + h * 0.75, c = b + 0.35 + h * 1.1, u1 = u + Math.cos(b) * len * 0.52, v1 = v + Math.sin(b) * len * 0.52;
      polys.push(limb([at(u, v, w), at(u1, v1, w * 0.95), at(u1 + Math.cos(c) * len * 0.66, v1 + Math.sin(c) * len * 0.66, 0.1)]));
    };
    claw(10, -7, -0.55, 28, 4.4, 0); claw(13, -2.5, -0.2, 35, 4.6, 1); claw(13, 2.8, 0.12, 34, 4.5, 2); claw(10, 7.5, 0.45, 27, 4.2, 3); claw(0, 7, 1.25, 22, 4.2, 4);
    return polys;
  }
  /* an arm of void from the cube's side to the wrist: heavy, with a great hooked elbow */
  function arm(g: any, sx: number, sy: number, h: Hand, side: number, u: number, grow: number, ink: Ink, flat: boolean, lw: number) {
    const tx = mix(sx, h.x, grow), ty = mix(sy, h.y, grow), d = Math.hypot(tx - sx, ty - sy) || 1, bend = clamp(190 * u - d, 24 * u, 90 * u) * 0.62 * grow, z = h.z * u * grow;
    const ex = (sx + tx) / 2 + side * bend * 0.75, ey = (sy + ty) / 2 + bend * h.bend, fat = Math.max(1, h.z * 0.55), down = h.bend > 0 ? 1 : -1;
    const up = limb([[sx - side * 9 * u, sy, 25 * u * grow], [sx + side * 9 * u, mix(sy, ey, 0.12), 16 * u], [mix(sx, ex, 0.6), mix(sy, ey, 0.6), 11 * u], [ex, ey, 15 * u]]);
    const low = limb([[ex, ey, 15 * u], [mix(ex, tx, 0.4), mix(ey, ty, 0.4), 15 * u * Math.sqrt(fat)], [tx, ty, 7.5 * u * fat]]);
    const spur = (a: number, b: number, w: number) => limb([[ex - side * 4 * u, ey - down * 4 * u, w * u], [ex + side * a * 0.6 * u * grow, ey + down * b * 0.45 * u * grow, w * 0.7 * u], [ex + side * a * u * grow, ey + down * b * u * grow, 0.1]]);
    const a = Math.PI / 2 - side * (Math.PI / 2 - h.a);
    paint(g, [spur(40, 10, 9), spur(30, 34, 10), spur(8, 42, 8), up, low].concat(hand(tx, ty, a, z, h.curl, side, h.wig)), ink.body, flat ? null : ink.line, lw);
  }

  /* ── the eyes ─────────────────────────────────────────────────────
     Two holes in the chrome with a light in each. Everything it feels is in
     the cut of the hole (w h tilt, lids from above and below), the light
     (where, how big, what shape) and what spills out of the corners.
     `mark` swaps the hole for a drawn sign: '>' squeezed shut, '^' a smile. */
  interface Eye { w: number; h: number; tilt: number; top: number; bot: number; px: number; py: number; pr: number; lamp: string; flare: number; mark?: string }
  const eye = (o: Partial<Eye>): Eye => ({ w: 0.27, h: 0.34, tilt: 0, top: 0, bot: 0, px: 0, py: 0, pr: 0.1, lamp: 'dot', flare: 0, ...o });
  const SHUT = eye({ w: 0.25, h: 0.03, pr: 0 }), WIDE = eye({ w: 0.33, h: 0.47, pr: 0.055 }), CALM = eye({});
  const BIG = (px: number) => eye({ w: 0.32, h: 0.42, px, py: -0.1, pr: 0.15 }), PEER = (px: number) => eye({ w: 0.27, h: 0.33, top: 0.3, px, py: -0.1, pr: 0.12 });
  const STAR = eye({ w: 0.34, h: 0.44, pr: 0.24, lamp: 'star' }), SMILE = eye({ w: 0.31, h: 0.27, mark: '^', pr: 0 }), FLAT = eye({ w: 0.33, h: 0.3, top: 0.46, pr: 0.1, py: -0.06 });
  const FURY = eye({ w: 0.4, h: 0.4, tilt: 0.95, top: 0.3, bot: 0.1, pr: 0.075, lamp: 'slit', flare: 1, py: -0.06 }), DIZZY = eye({ w: 0.34, h: 0.36, pr: 0.28, lamp: 'spiral' });
  const MAD_L = eye({ w: 0.4, h: 0.52, pr: 0.05, lamp: 'ring' }), MAD_R = eye({ w: 0.28, h: 0.26, top: 0.2, tilt: 0.5, bot: 0.2, pr: 0.05, lamp: 'ring' }), SQUEEZE = eye({ w: 0.3, h: 0.28, mark: '>', pr: 0 });
  const MANIC = eye({ w: 0.42, h: 0.5, tilt: 0.55, top: 0.1, bot: 0.22, pr: 0.15, lamp: 'slit', flare: 0.8 });
  /* when, left eye, right eye (as seen), seconds to get there */
  const FACE: [number, Eye, Eye, number][] = [[EYES, SHUT, SHUT, 0.01], [EYES + 0.12, WIDE, WIDE, 0.1], [LOOK, BIG(-0.14), PEER(-0.13), 0.1], [LOOK + 0.3, BIG(-0.14), BIG(-0.14), 0.08],
    [LOOK + 0.42, PEER(0.13), BIG(0.14), 0.08], [LOOK + 0.62, BIG(0.14), BIG(0.14), 0.07], [LOVE - 0.05, SHUT, SHUT, 0.05], [LOVE, STAR, STAR, 0.12], [LOVE + 0.34, SMILE, SMILE, 0.04], [YOU - 0.04, SHUT, SHUT, 0.05],
    [YOU + 0.02, CALM, CALM, 0.07], [YOU + 0.17, FLAT, FLAT, 0.12], [RAGE, FURY, FURY, 0.09], [WHIRL, DIZZY, DIZZY, 0.1], [SLAM - 0.3, MAD_L, MAD_R, 0.1], [SLAM + 0.62, MAD_R, MAD_L, 0.06], [SLAM + 1.0, FURY, FURY, 0.06], [GRIP - 0.12, MAD_L, MAD_R, 0.1], [STRAIN, SQUEEZE, SQUEEZE, 0.03], [RIP - 0.24, MANIC, MANIC, 0.07]];
  const blend = (a: Eye, b: Eye, k: number): Eye => {
    if (b.mark || a.mark) return b;
    const o: any = { ...b }; for (const n of ['w', 'h', 'tilt', 'top', 'bot', 'px', 'py', 'pr', 'flare']) o[n] = mix((a as any)[n], (b as any)[n], k); return o;
  };
  function faceAt(t: number): Eye[] | null {
    let i = FACE.length - 1; while (i >= 0 && t < FACE[i][0]) i--;
    if (i < 0) return null;
    const c = FACE[i], p = FACE[Math.max(0, i - 1)], k = back(seg(t, c[0], c[0] + c[3]));
    return [blend(p[1], c[1], k), blend(p[2], c[2], k)];
  }

  function drawEye(g: any, at: At, cx: number, cy: number, e: Eye, side: number, t: number, u: number, ink: Ink) {
    const q = (x: number, y: number): P => at(cx + x, cy + y), lw = 2 * u;      /* x runs to the screen's right; side * x < 0 is toward the nose */
    if (e.mark) {
      const n = -side, o = (x: number, y: number, w: number): P => { const m = q(x, y), l = q(x + 0.1, y); return [m[0], m[1], w * 10 * Math.hypot(l[0] - m[0], l[1] - m[1])]; };
      const bar = e.mark === '>' ? [[-n * e.w, e.h, 0.05], [n * e.w * 0.85, 0, 0.085], [-n * e.w, -e.h, 0.05]] : [-1, -0.62, 0, 0.62, 1].map((k) => [k * e.w, e.h * (0.75 - 1.5 * k * k), 0.1 - 0.045 * k * k]);
      paint(g, [limb(bar.map((b) => o(b[0], b[1], b[2])))], ink.body, ink.line, lw);
      return;
    }
    /* light and smoke torn out of the outer corner */
    if (e.flare > 0.05) for (let i = 0; i < 4; i++) {
      const k = e.flare * (0.75 + 0.25 * Math.sin(t * 31 + i * 2.1)), x = side * e.w * (0.95 - i * 0.3), y = e.h * (0.5 - i * 0.03) + e.tilt * 0.1 * (1 - i * 0.4), len = (0.62 - i * 0.12) * k;
      const w = Math.abs(q(0.07, 0)[0] - q(0, 0)[0]);
      paint(g, [limb([[...q(x, y - 0.06), w * 1.2], [...q(x + side * len * 0.45, y + len * 0.42), w * 0.9], [...q(x + side * len * (0.55 + 0.12 * Math.sin(t * 23 + i)), y + len * 1.15), 0.1]] as any)], i % 2 ? ink.glow : ink.body, ink.line, lw * 0.8);
    }
    const rim: P[] = [], N = 30;
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.2832, c = Math.cos(a), s = Math.sin(a), p = Math.pow(Math.pow(Math.abs(c), 2.5) + Math.pow(Math.abs(s), 2.5), -0.4);
      const x = c * p * e.w, nose = -side * x / e.w;
      let y = s * p * e.h;
      y = Math.min(y, e.h * (1 - 2 * e.top - e.tilt * nose * 0.55));
      y = Math.max(y, -e.h * (1 - 2 * e.bot * (1.3 - 0.9 * (x / e.w) * (x / e.w))));
      rim.push(q(x, y));
    }
    paint(g, [rim], ink.body, ink.line, lw);
    if (e.pr < 0.012) return;
    g.save(); g.beginPath(); rim.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.clip();
    const blob = (r: number, n: number, f: (i: number) => number, turn = 0) => { const o: P[] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + turn, k = r * f(i); o.push(q(e.px + Math.cos(a) * k, e.py + Math.sin(a) * k)); } return o; };
    const one = () => 1, R = e.pr;
    if (e.lamp === 'dot') { paint(g, [blob(R * 1.55, 16, one)], ink.glow, null, 0); paint(g, [blob(R, 14, one)], ink.line, null, 0); paint(g, [blob(R * 0.34, 8, one)], ink.body, null, 0); }
    else if (e.lamp === 'star') {
      const tw = Math.floor(t * 12) % 2 ? 0 : 0.14;
      paint(g, [blob(R * 1.25, 8, (i) => i % 2 ? 0.42 : 1, Math.PI / 2 + tw)], ink.glow, null, 0); paint(g, [blob(R, 8, (i) => i % 2 ? 0.34 : 1, Math.PI / 2 + tw)], ink.line, null, 0);
    } else if (e.lamp === 'slit') {
      paint(g, [blob(R * 2, 16, one)], ink.glow, null, 0); paint(g, [blob(R * 1.35, 16, one)], ink.line, null, 0);
      paint(g, [[q(e.px, e.py + R * 1.9), q(e.px + R * 0.42, e.py), q(e.px, e.py - R * 1.9), q(e.px - R * 0.42, e.py)]], ink.body, null, 0);
    } else if (e.lamp === 'ring') { paint(g, [blob(R * 2.6, 18, one)], ink.glow, null, 0); paint(g, [blob(R * 1.9, 18, one)], ink.body, null, 0); paint(g, [blob(R, 12, one)], ink.line, null, 0); }
    else {                                                   /* spiral */
      const arm: P[] = []; for (let i = 0; i < 26; i++) { const a = i * 0.52 - side * t * 16, k = R * (i / 25), m = q(e.px + Math.cos(a) * k * side, e.py + Math.sin(a) * k); arm.push([m[0], m[1], (1.2 + i * 0.05) * u]); }
      paint(g, [limb(arm)], ink.line, null, 0);
    }
    g.restore();
  }
  /* the signs that fly off a cartoon head. all of them are void with a bone edge, like the rest of it */
  function bang(g: any, x: number, y: number, z: number, lean: number, ink: Ink) {
    const o = (a: number, b: number): P => [x + (a + b * lean) * z, y - b * z];
    paint(g, [[o(-5, 46), o(5, 46), o(2.5, 14), o(-2.5, 14)], [o(-3.5, 7), o(3.5, 7), o(3, 0), o(-3, 0)]], ink.glow, ink.line, 1.6 * z);
  }
  function vein(g: any, x: number, y: number, z: number, ink: Ink) {
    const four: P[][] = [];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3, c = Math.cos(a), s = Math.sin(a), o = (p: number, q: number, w: number): P => [x + (p * c - q * s) * z, y + (p * s + q * c) * z, w * z]; four.push(limb([o(20, 5, 0.6), o(7, 6.5, 3), o(5.5, 20, 0.6)])); }
    paint(g, four, ink.glow, ink.line, 1.6 * z);
  }

  /* ── the acting ───────────────────────────────────────────────────── */
  interface Hand { x: number; y: number; a: number; z: number; curl: number; wig: number; bend: number }
  /* right hand, from the middle of the screen in 1/360 of its height: when, x, y, points (0 right, + down), size, curl, playing, elbow (+ down), seconds */
  const HANDS: number[][] = [[ARMS, 205, -8, 0.1, 1.9, 0, 0, -0.5, 0.01], [EYES + 0.12, 186, -70, -1.0, 2, -0.15, 0, 0.9, 0.12], [LOOK, 180, 62, 0.9, 1.7, 0.4, 0, 0.5, 0.16],
    [LOVE, 168, -56, -1.5, 1.9, 0.15, 0.45, 1, 0.14], [YOU, 172, 76, 1.35, 1.75, 0.3, 0, 0.35, 0.3], [RAGE - 0.14, 150, 74, 1.9, 1.7, 1, 0, 0.5, 0.12], [RAGE, 200, -92, -0.95, 2.35, 0.35, 0.12, 0.95, 0.1],
    [SLAM - 0.3, 206, -84, -1.1, 2, 0.5, 0, 0.9, 0.16], [GRIP - 0.34, 236, -100, 3.5, 3, 0, 0, 0.6, 0.16], [GRIP - 0.04, 128, 92, 3.3, 3.1, 0.35, 0, 0.9, 0.13], [RIP - 0.24, 162, 84, 3.1, 3.2, 0.7, 0, 0.9, 0.24]];
  /* while it looks at one hand, that one comes up to be looked at */
  const ADMIRE: number[][] = [[LOOK, -196, -34, -1.3, 2.05, 0.1, 0.5, 1, 0.14], [LOOK + 0.42, 196, -34, -1.3, 2.05, 0.1, 0.5, 1, 0.14]];
  /* the beating the screen takes: when it lands, which hand, where, and whether it is a slap or a rake of the claws */
  const BLOWS: { t: number; side: number; x: number; y: number; rake: boolean }[] = [{ t: SLAM, side: 1, x: 96, y: 4, rake: false }, { t: SLAM + 0.3, side: -1, x: -108, y: 30, rake: false },
    { t: SLAM + 0.66, side: 1, x: -130, y: 96, rake: true }, { t: SLAM + 0.94, side: -1, x: 130, y: 96, rake: true }];
  function track(list: number[][], t: number): number[] {
    let i = list.length - 1; while (i > 0 && t < list[i][0]) i--;
    const c = list[i], p = list[Math.max(0, i - 1)], k = back(seg(t, c[0], c[0] + c[8]));
    return c.map((v, n) => mix(p[n], v, k));
  }
  function handAt(t: number, side: number, u: number, W: number, H: number): Hand {
    let h = track(HANDS, t);
    const on = side < 0 ? seg(t, LOOK, LOOK + 0.14) * (1 - seg(t, LOOK + 0.42, LOOK + 0.56)) : seg(t, LOOK + 0.42, LOOK + 0.56) * (1 - seg(t, LOVE, LOVE + 0.1));
    if (on > 0) { const b = ADMIRE[side < 0 ? 0 : 1]; h = h.map((v, n) => mix(v, n === 1 ? Math.abs(b[1]) : b[n], ease(on))); }
    for (const b of BLOWS) if (b.side === side) {
      const wind = ease(seg(t, b.t - 0.2, b.t - 0.07)) * (1 - seg(t, b.t - 0.07, b.t)), land = Math.pow(seg(t, b.t - 0.07, b.t), 2) * (1 - ease(seg(t, b.t + 0.12, b.t + 0.3)));
      if (wind > 0) h = h.map((v, n) => mix(v, [0, 222, -112, -0.9, 1.5, 0.9, 0, 0.9, 0][n], wind));
      if (land > 0) {
        const k = b.rake ? seg(t, b.t, b.t + 0.13) : 0, x = b.rake ? mix(side * 190, b.x, k) : b.x, y = b.rake ? mix(-120, b.y, k) : b.y;
        h = h.map((v, n) => mix(v, [0, x * side, y, b.rake ? mix(-0.6, 2.4, k) : -1.35, b.rake ? 4 : 5, b.rake ? 0.35 : -0.05, 0, 0.9, 0][n], land));
      }
    }
    const shake = (seg(t, STRAIN, STRAIN + 0.1) * 3 + (t > RAGE && t < WHIRL ? 2.5 : 0)) * Math.sin(t * 83 + side), hop = t > LOVE && t < YOU ? Math.abs(Math.sin((t - LOVE) * 15)) * -12 : 0;
    return { x: W / 2 + side * (h[1] + shake) * u, y: H * 0.47 + (h[2] + hop) * u, a: h[3], z: h[4], curl: h[5], wig: h[6] * Math.sin(t * 26 + side), bend: h[7] };
  }
  /* the cube: offset from its place on the page (1/360 of the height), size, stretch, and the three turns */
  function cubeAt(t: number) {
    const look = -seg(t, LOOK, LOOK + 0.12) * (1 - seg(t, LOOK + 0.42, LOOK + 0.56)) + seg(t, LOOK + 0.42, LOOK + 0.56) * (1 - seg(t, LOVE - 0.05, LOVE + 0.05));
    const jolt = (at: number, d: number) => t < at ? 0 : Math.exp(-(t - at) * d) * Math.sin((t - at) * 30), hop = t > LOVE && t < YOU ? Math.abs(Math.sin((t - LOVE) * 15)) : 0;
    const wh = seg(t, WHIRL, SLAM - 0.3), blow = BLOWS.reduce((v, b) => v + b.side * (t < b.t - 0.07 ? 0 : Math.exp(-(t - b.t + 0.07) * 9)), 0), lunge = Math.pow(seg(t, GRIP - 0.34, GRIP - 0.02), 2), wind = seg(t, RAGE - 0.14, RAGE) * (1 - seg(t, RAGE, RAGE + 0.05)), fury = seg(t, RAGE, RAGE + 0.06) * (1 - seg(t, WHIRL, WHIRL + 0.1));
    const st = 0.16 * jolt(ARMS, 8) + 0.26 * jolt(EYES + 0.12, 7) + 0.16 * hop - 0.05 * (hop > 0 ? 1 : 0) - 0.2 * wind + 0.14 * jolt(RAGE, 5) + 0.12 * jolt(GRIP, 9) + 0.1 * (jolt(SLAM, 9) + jolt(SLAM + 0.3, 9) + jolt(SLAM + 0.66, 9) + jolt(SLAM + 0.94, 9)), strain = seg(t, STRAIN, STRAIN + 0.06) * (1 - seg(t, RIP - 0.24, RIP - 0.18));
    return { x: look * 10 - blow * 16, y: 11 - hop * 20 - 24 * Math.max(0, jolt(EYES + 0.12, 6)) + 12 * wind - lunge * 12 + Math.sin(t * 3) * 2, size: 0.86 + 0.12 * fury + 0.14 * seg(t, SLAM - 0.3, SLAM) + lunge * 0.28 - 0.3 * Math.sin(wh * Math.PI), sx: 1 - st * 0.7 + strain * 0.06, sy: 1 + st - strain * 0.1,
      yaw: look * 0.5 + (t < SLAM - 0.3 ? ease(wh) * Math.PI * 6 : 0) + blow * 0.45, pitch: 0.1 * Math.abs(look) + 0.14 * seg(t, YOU + 0.17, YOU + 0.3) * (1 - lunge), roll: look * -0.13 - blow * 0.16 + strain * 0.05 * Math.sin(t * 70) + (hop ? 0.09 * Math.sin((t - LOVE) * 15) : 0) };
  }

  /* what a blow leaves in the glass, and it stays: a star of cracks with two rings, or four long gouges */
  function scar(g: any, x: number, y: number, b: { side: number; rake: boolean }, n: number, u: number, k: number) {
    if (b.rake) {
      for (let i = 0; i < 4; i++) {
        const o = (i - 1.5) * 34 * u, ox = o * 0.56, oy = o * 0.83 * b.side, x0 = x + b.side * 300 * u, y0 = y - 200 * u, p = (q: number): P => [mix(x0, x, q) + ox, mix(y0, y, q) + oy + Math.sin(q * 3.1) * 26 * u];
        const pts: P[] = []; for (let j = 0; j <= 7; j++) { const q = j / 7 * k, at = p(q); pts.push([at[0], at[1], (0.3 + 4.6 * Math.sin(j / 7 * Math.PI)) * u]); }
        if (k > 0.05) paint(g, [limb(pts)], LINE, VOID, 1.4 * u);
      }
      return;
    }
    const spokes: P[][] = [], N = 11;
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.283 + rnd(i + n * 40) * 0.4, len = (70 + rnd(i + n * 31) * 90) * u, line: P[] = [];
      for (let j = 0; j < 5; j++) { const q = a + (rnd(i * 5 + j + n) - 0.5) * 0.3, d = (8 * u + len * j / 4); line.push([x + Math.cos(q) * d, y + Math.sin(q) * d, (2.1 - j * 0.45) * u]); }
      spokes.push(line); paint(g, [limb(line)], LINE, null, 0);
    }
    g.strokeStyle = LINE; g.lineWidth = 1.3 * u;
    for (const j of [1, 2]) { g.beginPath(); for (let i = 0; i <= N; i++) { if ((i + n + j) % 4 === 0) g.moveTo(spokes[(i + 1) % N][j][0], spokes[(i + 1) % N][j][1]); else g.lineTo(spokes[i % N][j][0], spokes[i % N][j][1]); } g.stroke(); }
  }

  /* everything up to the tear, in the key colours. q poses the cube and says where its face is */
  function drawAct(g: any, q: any, cell: number, W: number, H: number, real: number, calm: boolean) {
    const t = Math.floor(real * 24 + 0.001) / 24, u = H / 360;       /* arms and eyes are drawn on twenty-fourths: poses are held, not slid */
    Object.assign(q.act, { cube: cubeAt(t) }); q.pose();
    const on = (x: number, y: number, z: number): P => { const p = q.at(x, y, z); return [p[0] / cell, p[1] / cell, p[2]]; }, at: At = (x, y) => on(x, y, 1.09);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'miter'; g.miterLimit = 3;
    const fury = t > RAGE && t < WHIRL ? 1 : 0, quake = calm ? 0 : (fury * 3 + BLOWS.reduce((v, b) => v + (t < b.t ? 0 : Math.exp(-(t - b.t) * 11)), 0) * 9 + seg(t, GRIP, GRIP + 0.05) * (1 - seg(t, GRIP + 0.05, GRIP + 0.25)) * 6 + seg(t, STRAIN, RIP) * 2.5) * u, mid = on(0, 0, 0);
    q.act.shake = [Math.round(Math.sin(t * 71) * quake), Math.round(Math.sin(t * 53 + 1) * quake)];
    g.setTransform(1, 0, 0, 1, q.act.shake[0], q.act.shake[1]);
    /* behind the cube: shock lines, the rage rolling out, the far arm of the spin */
    if (t > EYES + 0.12 && t < LOOK || t > GRIP - 0.05 && t < STRAIN || BLOWS.some((b) => t >= b.t && t < b.t + 0.13)) for (let i = 0; i < 26; i++) {
      const a = i / 26 * 6.283 + rnd(i) * 0.2, r0 = (150 + rnd(i + 5 + Math.floor(t * 12)) * 50) * u, w = 0.016 + rnd(i + 9) * 0.03;
      paint(g, [[[mid[0] + Math.cos(a) * r0, mid[1] + Math.sin(a) * r0], [mid[0] + Math.cos(a - w) * W, mid[1] + Math.sin(a - w) * W], [mid[0] + Math.cos(a + w) * W, mid[1] + Math.sin(a + w) * W]]], GHOST, null, 0);
    }
    if (fury) for (let i = 0; i < 4; i++) {
      const k = ((t - RAGE) * 1.7 + i / 4) % 1, r = (80 + k * 330) * u; g.strokeStyle = GHOST; g.lineWidth = (1 - k) * 11 * u; g.beginPath();
      for (let a = 0; a <= 72; a++) { const th = a / 72 * 6.2832, n = r * (1 + 0.09 * (a % 4 < 2 ? 1 : -1)); g.lineTo(mid[0] + Math.cos(th) * n, mid[1] + Math.sin(th) * n * 0.8); } g.stroke();
    }
    const grow = back(seg(t, ARMS, ARMS + 0.25)), spin = t > WHIRL && t < SLAM - 0.3, near: (() => void)[] = [], over: (() => void)[] = [];
    for (const side of [-1, 1]) {
      let s = on(side * 0.98, -0.12, 0.1), h = handAt(t, side, u, W, H);
      if (spin) {                                                    /* flung out, riding round with the cube */
        s = on(side * 0.98, 0, 0); const o = on(side * 2.5, -0.1, 0), dir = o[0] < mid[0] ? -1 : 1, k = ease(seg(t, WHIRL, WHIRL + 0.14));
        h = { x: mix(h.x, o[0], k), y: mix(h.y, o[1], k), a: 0.15, z: 1.9, curl: 0.1, wig: 0, bend: 0.2 };
        const behind = on(side, 0, 0)[2] < mid[2] - 0.02, draw = () => arm(g, s[0], s[1], h, dir, u, 1, behind ? { body: GHOST, line: GHOST, glow: GHOST } : KEYS, behind, 1.8 * u);
        if (behind) draw(); else near.push(draw);
      } else (h.z > 2.5 ? over : near).push(() => arm(g, s[0], s[1], h, side, u, grow, KEYS, false, (h.z > 2.5 ? 2.5 : 1.8) * u));
    }
    const big = t > GRIP - 0.34;
    near.forEach((f) => f());
    /* the damage is on the glass, in front of it all; but for the last look its eyes come first */
    const scars = () => BLOWS.forEach((b, n) => { if (t >= b.t) scar(g, W / 2 + b.x * u, H * 0.47 + b.y * u, b, n, u, seg(t, b.t, b.t + 0.13)); });
    if (big) scars();
    const eyes = faceAt(t), front = on(0, 0, 1.2)[2] > mid[2] + 0.35;
    if (eyes && front) {
      const jit = t > RIP - 0.24 || fury ? 0.012 : 0, j = (n: number) => jit * (rnd(Math.floor(t * 24) + n) - 0.5) * 2, y = big ? 0.4 : 0.1;
      drawEye(g, at, -0.43 + j(1), y + j(2), eyes[0], -1, t, u, KEYS); drawEye(g, at, 0.43 + j(3), y + j(4), eyes[1], 1, t, u, KEYS);
    }
    if (t > EYES + 0.12 && t < LOOK - 0.08) { const k = back(seg(t, EYES + 0.12, EYES + 0.26)) * u * 1.15, p = on(0, 1.15, 0), y = Math.max(p[1] - 4 * u, 60 * u); bang(g, p[0] - 12 * u, y, k, -0.12, KEYS); bang(g, p[0] + 12 * u, y, k, 0.12, KEYS); }
    if (t > YOU + 0.3 && t < WHIRL) { const p = on(0.86, 0.9, 0.9); vein(g, p[0], p[1], back(seg(t, YOU + 0.3, YOU + 0.42)) * (1.25 + 0.3 * Math.sin(t * 24)) * u, KEYS); }
    if (!big) scars();
    over.forEach((f) => f());
    const c = seg(t, GRIP, RIP);
    if (c > 0) {                                           /* the glass goes round the claws, then all the way down the seam */
      g.strokeStyle = LINE; g.lineJoin = 'bevel';
      const hx = W / 2, hy = H * 0.47 + 84 * u;
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * 6.283 + rnd(i) * 0.4, len = (130 + rnd(i + 20) * 190) * u * out(clamp(c * 1.6));
        if (Math.sin(a) < -0.3) continue;                  /* not across the eyes */
        g.lineWidth = (i % 3 ? 1 : 2) * u; g.beginPath();
        for (let j = 2; j < 6; j++) g.lineTo(hx + Math.cos(a + (rnd(i * 7 + j) - 0.5) * 0.35) * len * j / 5, hy + Math.sin(a + (rnd(i * 7 + j) - 0.5) * 0.35) * len * j / 5);
        g.stroke();
      }
      const open = (1 + c * c * 9) * u, reach = out(clamp(c * 1.3)) * H, L: P[] = [], R: P[] = [];
      for (let y = -H; y <= H; y += H / 22) { if (Math.abs(y) > reach) continue; const j = tear(hy + y, H) * u, w = open * (1 - Math.abs(y) / (reach + 1)); L.push([hx + j - w, hy + y]); R.unshift([hx + j + w, hy + y]); }
      if (L.length > 1) paint(g, [L.concat(R)], LINE, null, 0);
    }
  }
  /* the seam: how far it wanders from the middle at height y. scene.ts cuts the picture along the same line */
  function tear(y: number, H: number) { const k = y / H * 9, i = Math.floor(k), f = k - i; return mix(rnd(i + 3) - 0.5, rnd(i + 4) - 0.5, f) * 46; }

  /* ── falling, and the landing ───────────────────────────────────── */
  const INK = '#08080B', V1 = '#3A2B60', V2 = '#6648AD', V3 = '#B892FF', BONE = '#EDE7DE';
  function shard(g: any, x: number, y: number, r: number, a: number, k: number) {
    const q: P[] = [0, 2.2, 4.1].map((b, i) => [x + Math.cos(a + b) * r * (i ? 1 : 1.5), y + Math.sin(a + b) * r * (i ? 1 : 1.5) * k]);
    paint(g, [q], k > 0.6 ? V3 : V2, k > 0.3 ? BONE : V1, 0.7);
    paint(g, [[q[0], [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], q[2]]], INK, null, 0);
  }
  function drawFall(g: any, W: number, H: number, t: number, hero: HTMLCanvasElement) {
    const u = H / 360, k = clamp(t / FALL);
    g.globalAlpha = 1; g.fillStyle = INK; g.fillRect(0, 0, W, H); g.lineJoin = 'miter'; g.miterLimit = 3;
    /* the tear, shrinking overhead, with what tore it looking down through it */
    const s = Math.pow(1 - k, 2.2), cx = W / 2, cy = mix(H * 0.42, H * 0.12, out(k)), star: P[] = [];
    if (s > 0.01) {
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = (i % 2 ? 90 : 190 + rnd(i) * 130) * s * u; star.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.15]); }
      paint(g, [star], V1, BONE, 1.2 * u);
      paint(g, [star.map((p) => [cx + (p[0] - cx) * 0.8, cy + (p[1] - cy) * 0.8])], INK, null, 0);
      const z = 120 * s * u, ink = { body: INK, line: BONE, glow: V3 }, at: At = (x, y) => [cx + x * z, cy - y * z], bye = t > 0.3 ? SMILE : MANIC;
      drawEye(g, at, -0.42, 0.12, bye, -1, t, s * u, ink); drawEye(g, at, 0.42, 0.12, bye, 1, t, s * u, ink);
      for (const d of [-1, 1]) {                            /* one hand hooked over the edge, the other waving you off */
        const wave = d > 0 && t > 0.3, h = { x: cx + d * z * 1.5, y: cy + (wave ? -0.55 : 0.5) * z, a: wave ? -1.3 + 0.5 * Math.sin(t * 22) : 2.3, z: 1.5 * s, curl: wave ? 0.1 : 0.7, wig: 0, bend: 0.6 };
        paint(g, hand(h.x, h.y, Math.PI / 2 - d * (Math.PI / 2 - h.a), h.z * u, h.curl, d, 0), INK, BONE, 1.3 * s * u);
      }
    }
    for (let i = 0; i < 70; i++) {                         /* air */
      const z = 0.35 + rnd(i) * 1.3, len = (20 + 90 * z) * u * (0.4 + k), y = H + len - ((rnd(i + 90) * (H + len * 2) + t * 1150 * z * u) % (H + len * 2));
      g.fillStyle = z > 1.25 ? V3 : z > 0.8 ? V2 : V1; g.fillRect(Math.round(rnd(i + 40) * W), Math.round(y), z > 1.25 ? 2 : 1, Math.round(len));
    }
    for (let i = 0; i < 22; i++) {                         /* the pieces of the screen that came down with him */
      const z = 0.5 + rnd(i + 7) * 1.5, y = H * 1.2 - ((rnd(i + 31) * H * 1.5 + t * 330 * z * u) % (H * 1.5));
      shard(g, W * rnd(i + 11) + Math.sin(t * 2 + i) * 14, y, (3 + 7 * z) * u, t * (3 + rnd(i) * 5) + i, Math.abs(Math.sin(t * 4 + i * 1.7)));
    }
    const z = Math.max(1, Math.round(2 * u)) * 1.5;         /* him, turning over in steps, then feet first */
    g.save(); g.translate(cx + Math.sin(t * 5) * 8 * u, mix(-30 * u, H * 0.55, back(clamp(k * 1.5))) + Math.pow(seg(k, 0.82, 1), 2) * H * 0.7);
    g.rotate(k < 0.75 ? Math.round(t * 9 / (Math.PI / 8)) * (Math.PI / 8) : 0); g.imageSmoothingEnabled = false;
    g.drawImage(hero, -hero.width / 2 * z, -hero.height * 0.6 * z, hero.width * z, hero.height * z); g.restore();
  }
  function drawLanding(g: any, W: number, H: number, t: number, x: number, y: number, calm: boolean) {
    const u = H / 360, k = clamp(t / AFTER);
    g.clearRect(0, 0, W, H);
    if (t < 0.09 && !calm) { g.fillStyle = V3; g.globalAlpha = 0.5; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    for (let i = 0; i < 2; i++) {                           /* the shock along the ground */
      const r = out(clamp(t / 0.55 - i * 0.18)) * (150 - i * 50) * u, h = (1 - clamp(t / 0.6)) * (16 - i * 6) * u;
      if (h > 0.5) for (const d of [-1, 1]) paint(g, [[[x + d * r, y], [x + d * (r - 30 * u), y - h], [x + d * (r - 55 * u), y]]], i ? V2 : V3, BONE, 0.8);
    }
    for (let i = 0; i < 12; i++) {                          /* cracks of chrome that drain away */
      const d = i % 2 ? 1 : -1, len = (20 + rnd(i) * 95) * u * out(clamp(t / 0.16)), a = clamp(k * 1.5 - rnd(i + 3) * 0.3);
      if (a < 1) paint(g, [limb([[x + d * len * a, y + 1, 1.6 * (1 - a) + 0.3], [x + d * len * mix(a, 1, 0.5), y + (rnd(i + 5) * 7 + 2) * u, 1.1 * (1 - a) + 0.2], [x + d * len, y + rnd(i + 9) * 12 * u, 0.1]])], i % 3 ? V3 : BONE, null, 0);
    }
    for (let i = 0; i < 34; i++) {                          /* glass and droplets thrown up, coming back down */
      const a = -Math.PI * (0.08 + 0.84 * rnd(i + 50)), v = (90 + rnd(i + 60) * 260) * u, px = x + Math.cos(a) * v * t, py = y + Math.sin(a) * v * t + 420 * u * t * t;
      if (py < y + 3) shard(g, px, py, (1.5 + rnd(i + 70) * 3.4) * u, t * 9 + i, Math.abs(Math.sin(t * 9 + i)));
    }
  }

  /* ── sound: what the bosses already use ─────────────────────────── */
  const CUES: [number, string, number][] = [[0, 'polt/flood', 0.8], [MELT, 'scal/dash-wind', 0.7], [ARMS, 'polt/claw-wind', 0.9], [ARMS + 0.05, 'polt/claw-swing', 0.8], [EYES + 0.1, 'scal/eye-open', 1],
    [LOOK, 'polt/claw-wind', 0.4], [LOOK + 0.42, 'polt/claw-wind', 0.4], [LOVE, 'scal/shield-up', 0.6], [YOU, 'scal/darken', 0.9], [RAGE, 'polt/roar', 1], [WHIRL, 'scal/dash-go-1', 0.8], [SLAM, 'polt/boom', 0.9], [SLAM, 'exo/twins-clash', 0.6], [SLAM + 0.3, 'polt/boom', 0.9], [SLAM + 0.3, 'exo/twins-clash', 0.6], [SLAM + 0.62, 'polt/claw-swing', 1], [SLAM + 0.68, 'scal/rend-cut', 0.8], [SLAM + 0.9, 'polt/claw-swing', 1], [SLAM + 0.96, 'scal/rend-cut', 0.8],
    [GRIP - 0.3, 'polt/claw-sweep', 0.9], [GRIP, 'polt/crumble', 1], [RIP, 'exo/twins-shatter', 1], [RIP, 'scal/break', 0.8], [RIP + 0.1, 'polt/fall', 0.7]];
  function sound(name: string, vol: number) {
    const S = NEU.settings;
    if (S && S.muted) return;
    try { const a = new Audio('audio/act4/' + name + '.ogg'); a.volume = clamp(vol * 0.7 * (S && S.gain ? S.gain('sfx') : 1)); const p = a.play(); if (p) p.catch(() => {}); } catch (e) {}
  }

  /* enter() opens the dungeon behind the picture; done() runs when nothing of this is left on screen */
  function play(q: any, enter: () => void, done: () => void) {
    const calm = !!(NEU.juice && (NEU.juice.noShake || NEU.juice.noFlash)), cell = q.cell(), W = Math.ceil(innerWidth / cell), H = Math.ceil(innerHeight / cell);
    const mk = (w: number, h: number) => { const c: any = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const fig = mk(W, H), view = mk(W, H), hero = mk(40, 60), g = fig.getContext('2d', { willReadFrequently: false }), v = view.getContext('2d'), hg = hero.getContext('2d');
    if (hg && NEU.engineLook && NEU.engineLook.drawPlayer) NEU.engineLook.drawPlayer(hg, 20, 56, 'right', 0, false, 2, 0, { settle: true });
    view.className = 'crack-view'; view.hidden = true; document.body.appendChild(view);
    document.body.classList.add('is-flood');
    const act = q.act = { melt: 0, yaw: 0, lift: 0, size: 1, dark: 0, fig: null as any, rip: -1, bg: 0, cube: null as any, shake: [0, 0], tear: (y: number) => tear(y * H, H) * (H / 360) / W };
    let t = 0, last = performance.now(), cue = 0, entered = false, dropped = 0, landed = 0, over = false;
    const key = (e: any) => {
      if (e.type === 'keydown' && !/^(z|x|enter|escape| )$/i.test(e.key)) return;
      if (t >= RIP) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (t > 0.5 && !e.repeat) { t = RIP - 0.12; while (cue < CUES.length && CUES[cue][0] < t) cue++; }
    };
    addEventListener('keydown', key, true); addEventListener('pointerdown', key, true);
    function frame(now: number) {
      if (over) return;
      t += Math.min(0.05, (now - last) / 1000); last = now;
      while (cue < CUES.length && t >= CUES[cue][0]) { sound(CUES[cue][1], CUES[cue][2]); cue++; }
      if (t < ARMS) {
        const k = seg(t, MELT * 0.7, TURN);
        act.melt = ease(seg(t, 0, MELT)); act.dark = ease(seg(t, 0.2, MELT)); act.lift = ease(seg(t, 0.2, MELT + 0.3));
        act.yaw = (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2) * Math.PI * 8; act.size = 1 - 0.28 * Math.sin(k * Math.PI) + 0.06 * Math.sin(k * Math.PI * 6) * (1 - k);
      } else if (t < RIP) {
        act.fig = fig; act.bg = seg(t, ARMS, ARMS + 0.6); drawAct(g, q, cell, W, H, t, calm); q.paint();
        /* the room is built while the picture is held still: the hitch has nothing to show in */
        if (t > STRAIN + 0.1 && !entered) { entered = true; view.hidden = false; v.fillStyle = INK; v.fillRect(0, 0, W, H); enter(); last = performance.now(); }
      } else {
        if (!entered) { entered = true; view.hidden = false; enter(); last = performance.now(); }
        act.fig = fig; act.bg = 1;
        if (act.rip < 0) { drawAct(g, q, cell, W, H, RIP - 0.01, true); q.paint(); }
        act.rip = t - RIP;
        if (act.rip < FALL) drawFall(v, W, H, act.rip, hero);
        else {
          const P0 = NEU.plat, h = P0 && P0.hero && P0.hero(), at = P0 && P0.spawnScreen && P0.spawnScreen('d0');
          if (!dropped) { dropped = t; v.clearRect(0, 0, W, H); if (h) { h.y -= 96; h.vy = 320; } }
          if (!landed && (!h || t - dropped > 1 || (t - dropped > 0.05 && h.onGround))) { landed = t; sound('polt/boom', 0.9); if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large'); }
          if (landed) drawLanding(v, W, H, t - landed, at ? at.x / cell : W / 2, at ? at.y / cell : H * 0.66, calm);
          if (landed && t - landed > AFTER) { stop(); return; }
        }
      }
      requestAnimationFrame(frame);
    }
    function stop() {
      over = true; q.act = null;
      removeEventListener('keydown', key, true); removeEventListener('pointerdown', key, true);
      document.body.classList.remove('is-flood'); view.remove(); done();
    }
    requestAnimationFrame(frame);
  }
  NEU.crackCine = { play };
})();
