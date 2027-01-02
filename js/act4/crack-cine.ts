/* crack-cine.js — the third knock.
   ───────────────────────────────────────────────────────────────────
   The cube runs over with chrome and spins. Two void arms with claws
   burst out of it and two void eyes open in its face, and that is all
   there is of it: the cube is never given a body. It is startled by its
   own hands, loves them, notices you, loses its temper, spins till it is
   dizzy, beats at the inside of the screen, hooks its claws in the seam
   and pulls the screen apart. You fall out of the tear into the dungeon.

   Split of work: this file owns the clock, the eyes and the glass, void-arms.ts
   the arms and what they act, all on one small canvas in key colours (KEYS below).
   scene.ts reads `act` every frame, poses the 3D cube, turns those colours
   into ink, chrome and light, and throws the pieces of the torn picture
   about. Everything drawn is a function of the clock alone: a skip can
   land on any second. Z / X / Enter / a click jumps to the tear. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const MELT = 0.85, TURN = 1.7;                     /* the chrome, the first spin */
  const ARMS = 1.7, EYES = 1.95, LOOK = 2.45, LOVE = 3.2, YOU = 3.9, RAGE = 4.35, WHIRL = 5.0, DIZZY_AT = 5.72, SLAM = 6.25, GRIP = 7.75, STRAIN = 8.0, RIP = 8.65;
  const BEATS = { ARMS, EYES, LOOK, LOVE, YOU, RAGE, WHIRL, DIZZY: DIZZY_AT, SLAM, GRIP, STRAIN, RIP };
  const HEAVES = [STRAIN, STRAIN + 0.21, STRAIN + 0.42];            /* three pulls at the seam, each wider */
  const FALL = 1.25, AFTER = 1.1;                    /* seconds after the tear: falling, then the landing */
  /* void, bone, violet, its shadow side, liquid chrome, the hole in the seam; then what lies behind the cube */
  const VOID = '#f00', LINE = '#0f0', GLOW = '#f0f', SHADE = '#0ff', CHROME = '#fff', HOLE = '#ff0', GHOST = '#00f';
  const INK = '#08080B', V1 = '#3A2B60', V2 = '#6648AD', V3 = '#B892FF', BONE = '#EDE7DE';

  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
  const ease = (k: number) => k * k * (3 - 2 * k);
  const out = (k: number) => 1 - Math.pow(1 - k, 3);
  const back = (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  type P = number[];
  interface Ink { body: string; line: string; glow: string; shade: string }
  const KEYS: Ink = { body: VOID, line: LINE, glow: GLOW, shade: SHADE }, REAL: Ink = { body: INK, line: BONE, glow: V3, shade: V2 };

  function trace(g: any, q: P[], dx = 0, dy = 0) { g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0] + dx, p[1] + dy) : g.moveTo(p[0] + dx, p[1] + dy)); g.closePath(); }
  function paint(g: any, polys: P[][], fill: string, line: string | null, lw: number) {
    if (line) for (const q of polys) { trace(g, q); g.strokeStyle = line; g.lineWidth = lw * 2; g.stroke(); }
    g.fillStyle = fill; for (const q of polys) { trace(g, q); g.fill(); }
  }
  /* an edge in two tones, lit from the upper left: bone where the light falls, violet on the side away from it */
  function edge(g: any, polys: P[][], ink: Ink, lw: number) {
    for (const [c, d] of [[ink.shade, 0.55], [ink.line, -0.45]] as [string, number][]) for (const q of polys) { trace(g, q, d * lw, d * lw); g.strokeStyle = c; g.lineWidth = lw * 1.25; g.stroke(); }
  }
  /* a tapering limb through points [x, y, half width]; roundly() rounds the corners, tube() is both */
  function limb(pts: P[]): P[] {
    const l: P[] = [], r: P[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / d * p[2], ny = (b[0] - a[0]) / d * p[2];
      l.push([p[0] + nx, p[1] + ny]); r.unshift([p[0] - nx, p[1] - ny]);
    });
    return l.concat(r);
  }
  function roundly(pts: P[]): P[] {
    const o: P[] = [], at = (i: number) => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) {
      const k = j / 4, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      o.push(b.map((v, n) => v + 0.5 * k * (c[n] - a[n] + k * (2 * a[n] - 5 * v + 4 * c[n] - d[n] + k * (3 * (v - c[n]) + d[n] - a[n])))));
    }
    o.push(pts[pts.length - 1]); return o;
  }
  const tube = (pts: P[]) => limb(roundly(pts));

  /* a drop of it, falling since `age` */
  function bead(g: any, x: number, y: number, r: number, age: number, u: number, fill: string) {
    const fall = age < 0.16 ? 0 : 0.5 * 760 * (age - 0.16) ** 2, v = clamp((age - 0.16) * 3.4, 0, 2.6), w = r * clamp(age / 0.16, 0.2, 1);
    const o: P[] = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, up = Math.max(0, -Math.sin(a)); o.push([x + Math.cos(a) * w * (1 - 0.45 * up * clamp(v)), y + (fall + 3) * u + Math.sin(a) * w * (1 + up * (0.5 + v))]); }
    paint(g, [o], fill, null, 0);
  }

  /* ── the eyes ─────────────────────────────────────────────────────
     Two holes in the chrome with a light in each. Everything it feels is in
     the cut of the hole (w h tilt, lids from above and below), the light
     (where, how big, what shape) and what spills out of the corners.
     `mark` puts a drawn sign of light in the hole: '>' squeezed shut, '^' a smile. */
  type At = (x: number, y: number) => P;            /* the cube's face, -1..1 with y up, to canvas px */
  interface Eye { w: number; h: number; tilt: number; top: number; bot: number; px: number; py: number; pr: number; lamp: string; flare: number; mark?: string }
  const eye = (o: Partial<Eye>): Eye => ({ w: 0.27, h: 0.34, tilt: 0, top: 0, bot: 0, px: 0, py: 0, pr: 0.1, lamp: 'dot', flare: 0, ...o });
  const SHUT = eye({ w: 0.27, h: 0.035, pr: 0 }), WIDE = eye({ w: 0.34, h: 0.5, pr: 0.05 }), CALM = eye({});
  const BIG = (px: number) => eye({ w: 0.33, h: 0.44, px, py: -0.1, pr: 0.16 }), PEER = (px: number) => eye({ w: 0.27, h: 0.33, top: 0.3, px, py: -0.1, pr: 0.12 });
  const STAR = eye({ w: 0.36, h: 0.47, pr: 0.27, lamp: 'star' }), SMILE = eye({ w: 0.35, h: 0.32, mark: '^', pr: 0 }), FLAT = eye({ w: 0.34, h: 0.3, top: 0.46, pr: 0.1, py: -0.06 });
  const FURY = eye({ w: 0.36, h: 0.42, tilt: 1.05, top: 0.28, bot: 0.1, pr: 0.085, lamp: 'slit', flare: 1, py: -0.07 }), DIZZY = eye({ w: 0.37, h: 0.4, pr: 0.32, lamp: 'spiral' });
  const MAD_L = eye({ w: 0.4, h: 0.52, pr: 0.055, lamp: 'ring' }), MAD_R = eye({ w: 0.28, h: 0.27, top: 0.2, tilt: 0.5, bot: 0.2, pr: 0.05, lamp: 'ring' }), SQUEEZE = eye({ w: 0.38, h: 0.32, mark: '>', pr: 0 });
  const MANIC = eye({ w: 0.4, h: 0.45, tilt: 0.5, top: 0.1, bot: 0.24, pr: 0.15, lamp: 'slit', flare: 0.9 });
  /* when, left eye, right eye (as seen), seconds to get there */
  const FACE: [number, Eye, Eye, number][] = [[EYES, SHUT, SHUT, 0.01], [EYES + 0.12, WIDE, WIDE, 0.1], [LOOK, BIG(-0.14), PEER(-0.13), 0.1], [LOOK + 0.3, BIG(-0.14), BIG(-0.14), 0.08],
    [LOOK + 0.42, PEER(0.13), BIG(0.14), 0.08], [LOOK + 0.62, BIG(0.14), BIG(0.14), 0.07], [LOVE - 0.05, SHUT, SHUT, 0.05], [LOVE, STAR, STAR, 0.12], [LOVE + 0.34, SMILE, SMILE, 0.04], [YOU - 0.04, SHUT, SHUT, 0.05],
    [YOU + 0.02, CALM, CALM, 0.07], [YOU + 0.17, FLAT, FLAT, 0.12], [RAGE, FURY, FURY, 0.09], [WHIRL, DIZZY, DIZZY, 0.1], [SLAM - 0.3, MAD_L, MAD_R, 0.1], [SLAM + 0.62, MAD_R, MAD_L, 0.06], [SLAM + 1.0, FURY, FURY, 0.06], [GRIP - 0.12, MAD_L, MAD_R, 0.1], [STRAIN, SQUEEZE, SQUEEZE, 0.03], [RIP - 0.24, MANIC, MANIC, 0.07]];
  const blend = (a: Eye, b: Eye, k: number): Eye => {
    if (b.mark) return { ...b, h: b.h * mix(0.3, 1, k) };
    const o: any = { ...b }; for (const n of ['w', 'h', 'tilt', 'top', 'bot', 'px', 'py', 'pr', 'flare']) o[n] = mix((a as any)[n], (b as any)[n], k);
    if (a.lamp !== b.lamp || a.mark) o.pr = b.pr * clamp(k);      /* a new light is lit from nothing: an old one's size never fills the eye */
    return o;
  };
  function faceAt(t: number): Eye[] | null {
    let i = FACE.length - 1; while (i >= 0 && t < FACE[i][0]) i--;
    if (i < 0) return null;
    const c = FACE[i], p = FACE[Math.max(0, i - 1)], k = back(seg(t, c[0], c[0] + c[3]));
    return [blend(p[1], c[1], k), blend(p[2], c[2], k)];
  }

  function drawEye(g: any, at: At, cx: number, cy: number, e: Eye, side: number, t: number, u: number, ink: Ink) {
    const q = (x: number, y: number): P => at(cx + x, cy + y), q2 = (x: number, y: number, w: number): P => { const p = q(x, y); return [p[0], p[1], w]; }, lw = 2 * u, px = Math.hypot(q(0.1, 0)[0] - q(0, 0)[0], q(0.1, 0)[1] - q(0, 0)[1]) * 10;      /* x runs to the screen's right; side * x < 0 is toward the nose */
    /* fire torn out of the outer corner: flat tongues, no outline, a new shape twelve times a second */
    if (e.flare > 0.05) for (let i = 0; i < 4; i++) {
      const n = Math.floor(t * 12), k = e.flare * (0.7 + 0.5 * rnd(n * 7 + i + side)), x = side * e.w * (0.98 - i * 0.24), y = e.h * (0.42 + i * 0.04) + e.tilt * 0.13 * (1 - i * 0.5), len = (0.62 - i * 0.12) * k, s = (rnd(n + i * 5) - 0.5) * 0.2;
      const lick = (w: number, l: number, c: string) => paint(g, [tube([q2(x - side * 0.05, y - 0.12, px * 0.068 * w), q2(x + side * l * 0.34, y + l * 0.3, px * 0.055 * w), q2(x + side * l * (0.42 + s), y + l * 0.72, px * 0.03 * w), q2(x + side * l * (0.75 + s), y + l * 1.12, 0.1)])], c, null, 0);
      lick(1.45, len * 1.05, ink.body); lick(1, len, ink.glow); if (i < 2) lick(0.45, len * 0.62, ink.line);
    }
    const rim: P[] = [], N = 40;
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.2832, c = Math.cos(a), s = Math.sin(a), p = Math.pow(Math.pow(Math.abs(c), 2.5) + Math.pow(Math.abs(s), 2.5), -0.4);
      const x = c * p * e.w, nose = -side * x / e.w;
      let y = s * p * e.h;
      y = Math.min(y, e.h * (1 - 2 * e.top - e.tilt * nose * 0.55));
      y = Math.max(y, -e.h * (1 - 2 * e.bot * (1.3 - 0.9 * (x / e.w) * (x / e.w))));
      rim.push(q(x, y));
    }
    edge(g, [rim], ink, lw); paint(g, [rim], ink.body, null, 0);
    if (e.mark) {
      const n = -side, o = (x: number, y: number, w: number): P => q2(x, y, w * px);
      const bar = e.mark === '>' ? [[-n * e.w * 0.64, e.h * 0.58, 0.045], [n * e.w * 0.58, 0, 0.064], [-n * e.w * 0.64, -e.h * 0.58, 0.045]] : [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((k) => [k * e.w * 0.7, e.h * (0.4 - 0.9 * k * k), 0.065 - 0.032 * k * k]);
      const sign = (w: number) => [limb(bar.map((b) => o(b[0], b[1], b[2] * w)))];
      paint(g, sign(1.65), ink.glow, null, 0); paint(g, sign(1), ink.line, null, 0);
      if (e.mark === '>') for (const s of [-1, 0, 1]) paint(g, [limb([o(side * e.w * 1.12, s * 0.14, 0.028), o(side * e.w * 1.48, s * 0.3, 0.004)])], ink.body, ink.line, lw * 0.5);      /* the skin of it creases */
      return;
    }
    if (e.pr < 0.012) return;
    g.save(); trace(g, rim); g.clip();
    const blob = (r: number, n: number, f: (i: number) => number, turn = 0) => { const o: P[] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + turn, k = r * f(i); o.push(q(e.px + Math.cos(a) * k, e.py + Math.sin(a) * k)); } return o; };
    const one = () => 1, R = e.pr;
    if (e.lamp === 'dot') { paint(g, [blob(R * 1.9, 18, one)], ink.shade, null, 0); paint(g, [blob(R * 1.5, 16, one)], ink.glow, null, 0); paint(g, [blob(R, 14, one)], ink.line, null, 0); paint(g, [blob(R * 0.36, 8, one)], ink.body, null, 0); }
    else if (e.lamp === 'star') {
      const tw = Math.floor(t * 12) % 2 ? 0 : 0.16;
      paint(g, [blob(R * 1.45, 8, (i) => i % 2 ? 0.5 : 1, Math.PI / 2 + tw)], ink.shade, null, 0); paint(g, [blob(R * 1.22, 8, (i) => i % 2 ? 0.42 : 1, Math.PI / 2 + tw)], ink.glow, null, 0); paint(g, [blob(R, 8, (i) => i % 2 ? 0.34 : 1, Math.PI / 2 + tw)], ink.line, null, 0);
      for (const d of [-1, 1]) { const r = 0.055 + 0.02 * d * (tw ? 1 : -1), x = d * e.w * 0.58, y = d * -e.h * 0.6; paint(g, [[q(x, y + r), q(x + r * 0.35, y), q(x, y - r), q(x - r * 0.35, y)], [q(x + r, y), q(x, y + r * 0.35), q(x - r, y), q(x, y - r * 0.35)]], ink.line, null, 0); }
    } else if (e.lamp === 'slit') {
      paint(g, [blob(R * 2.4, 18, one)], ink.shade, null, 0); paint(g, [blob(R * 2, 16, one)], ink.glow, null, 0); paint(g, [blob(R * 1.35, 16, one)], ink.line, null, 0);
      paint(g, [[q(e.px, e.py + R * 1.9), q(e.px + R * 0.42, e.py), q(e.px, e.py - R * 1.9), q(e.px - R * 0.42, e.py)]], ink.body, null, 0);
    } else if (e.lamp === 'ring') { paint(g, [blob(R * 3.3, 20, one)], ink.shade, null, 0); paint(g, [blob(R * 2.6, 18, one)], ink.glow, null, 0); paint(g, [blob(R * 1.9, 18, one)], ink.body, null, 0); paint(g, [blob(R, 12, one)], ink.line, null, 0); }
    else {                                                   /* spiral */
      const sp = (w: number) => { const o: P[] = []; for (let i = 0; i < 30; i++) { const a = i * 0.5 - side * Math.floor(t * 12) * 0.9, k = R * (i / 29), m = q(e.px + Math.cos(a) * k * side, e.py + Math.sin(a) * k); o.push([m[0], m[1], (1.3 + i * 0.05) * u * w]); } return limb(o); };
      paint(g, [sp(1.9)], ink.shade, null, 0); paint(g, [sp(1)], ink.line, null, 0);
    }
    g.restore();
  }
  /* the signs that fly off a cartoon head. bone with a void edge, so they read on anything */
  function bang(g: any, x: number, y: number, z: number, lean: number) {
    const o = (a: number, b: number): P => [x + (a + b * lean) * z, y - b * z], p = [[o(-6, 46), o(6, 46), o(2.6, 15), o(-2.6, 15)], [o(-4, 8), o(4, 8), o(3.4, 0), o(-3.4, 0)]];
    paint(g, p, LINE, VOID, 2.4 * z); paint(g, [[o(1, 46), o(6, 46), o(2.6, 15), o(0.6, 15)]], GLOW, null, 0);
  }
  function vein(g: any, x: number, y: number, z: number) {
    const four: P[][] = [];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3, c = Math.cos(a), s = Math.sin(a), o = (p: number, q: number, w: number): P => [x + (p * c - q * s) * z, y + (p * s + q * c) * z, w * z]; four.push(limb([o(21, 5.5, 0.8), o(8, 7.5, 3.4), o(5.5, 21, 0.8)])); }
    paint(g, four, VOID, VOID, 3.4 * z); paint(g, four, GLOW, LINE, 1 * z);
  }

  /* ── the acting ───────────────────────────────────────────────────── */
  /* the beating the screen takes: when it lands, which hand, where, and whether it is a slap or a rake of the claws */
  const BLOWS: { t: number; side: number; x: number; y: number; rake: boolean }[] = [{ t: SLAM, side: 1, x: 138, y: 26, rake: false }, { t: SLAM + 0.3, side: -1, x: -142, y: 50, rake: false },
    { t: SLAM + 0.66, side: 1, x: -70, y: 96, rake: true }, { t: SLAM + 0.94, side: -1, x: 118, y: 84, rake: true }];
  /* how far the seam stands open on either side, in the same units */
  function gape(t: number) {
    const k = HEAVES.map((h) => t < h ? 0 : back(seg(t, h, h + 0.09)) - 0.14 * ease(seg(t, h + 0.09, h + 0.2)));
    return 2.5 * seg(t, GRIP, GRIP + 0.05) + 9 * k[0] + 18 * k[1] + 30 * k[2];
  }
  /* the cube: offset from its place on the page (1/360 of the height), size, stretch, and the three turns */
  function cubeAt(t: number) {
    const look = -seg(t, LOOK, LOOK + 0.12) * (1 - seg(t, LOOK + 0.42, LOOK + 0.56)) + seg(t, LOOK + 0.42, LOOK + 0.56) * (1 - seg(t, LOVE - 0.05, LOVE + 0.05));
    const jolt = (at: number, d: number) => t < at ? 0 : Math.exp(-(t - at) * d) * Math.sin((t - at) * 30), hop = t > LOVE && t < YOU ? Math.abs(Math.sin((t - LOVE) * 15)) : 0;
    const wh = seg(t, WHIRL, DIZZY_AT), daze = seg(t, DIZZY_AT - 0.05, DIZZY_AT + 0.05) * (1 - seg(t, SLAM - 0.3, SLAM - 0.18)), blow = BLOWS.reduce((v, b) => v + b.side * (t < b.t - 0.07 ? 0 : Math.exp(-(t - b.t + 0.07) * 9)), 0), lunge = Math.pow(seg(t, GRIP - 0.34, GRIP - 0.02), 2), wind = seg(t, RAGE - 0.14, RAGE) * (1 - seg(t, RAGE, RAGE + 0.05)), fury = seg(t, RAGE, RAGE + 0.06) * (1 - seg(t, WHIRL, WHIRL + 0.1));
    const st = 0.16 * jolt(ARMS, 8) + 0.26 * jolt(EYES + 0.12, 7) + 0.16 * hop - 0.05 * (hop > 0 ? 1 : 0) - 0.2 * wind + 0.14 * jolt(RAGE, 5) + 0.12 * jolt(GRIP, 9) + 0.1 * BLOWS.reduce((v, b) => v + jolt(b.t, 9), 0) + 0.07 * HEAVES.reduce((v, h) => v + jolt(h, 10), 0), strain = seg(t, STRAIN, STRAIN + 0.06) * (1 - seg(t, RIP - 0.24, RIP - 0.18));
    const hug = seg(t, LOVE + 0.36, LOVE + 0.44) * (1 - seg(t, YOU, YOU + 0.1)), sway = daze * Math.sin((t - DIZZY_AT) * 15);
    return { x: look * 10 - blow * 16 + sway * 9, y: 11 - hop * 20 - 24 * Math.max(0, jolt(EYES + 0.12, 6)) + 12 * wind - lunge * 8 + Math.sin(t * 3) * 2, size: 0.86 + 0.12 * fury + 0.12 * seg(t, SLAM - 0.3, SLAM) + lunge * 0.24 - 0.1 * Math.sin(wh * Math.PI), sx: 1 - st * 0.7 + strain * 0.08 - hug * 0.07, sy: 1 + st - strain * 0.1 + hug * 0.05,
      yaw: look * 0.5 + (t < DIZZY_AT ? (wh < 1 ? 1 - Math.pow(1 - wh, 1.8) : 1) * Math.PI * 2 : 0) + blow * 0.45, pitch: 0.1 * Math.abs(look) + 0.14 * seg(t, YOU + 0.17, YOU + 0.3) * (1 - lunge), roll: look * -0.13 - blow * 0.16 + strain * 0.05 * Math.sin(t * 70) + (hop ? 0.09 * Math.sin((t - LOVE) * 15) : 0) + sway * 0.13 };
  }

  /* ── what it does to the glass ────────────────────────────────────── */
  let scar = LINE;
  function crackLine(g: any, pts: P[], w0: number, w1: number) {
    const l = limb(pts.map((p, i) => [p[0], p[1], mix(w0, w1, i / (pts.length - 1))]));
    trace(g, l, 1.2, 1.2); g.fillStyle = VOID; g.fill(); paint(g, [l], scar, null, 0);
  }
  function wander(x: number, y: number, a: number, len: number, n: number, seed: number): P[] {
    const o: P[] = [[x, y]]; for (let j = 1; j <= n; j++) { const b = a + (rnd(seed + j * 3.7) - 0.5) * 0.9, l = len / n * (0.7 + 0.6 * rnd(seed + j)); x += Math.cos(b) * l; y += Math.sin(b) * l; o.push([x, y]); } return o;
  }
  /* a slap leaves a crushed heart, long forked cracks and a few facets that no longer sit flat */
  function star(g: any, x: number, y: number, n: number, u: number, k: number) {
    const N = 10, ang: number[] = [], rays: P[][] = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.283 + (rnd(i + n * 40) - 0.5) * 0.5, len = (i % 3 === n % 3 ? 190 + rnd(i + n * 31) * 90 : 55 + rnd(i + n * 31) * 60) * u * k;
      ang.push(a); rays.push(wander(x + Math.cos(a) * 9 * u, y + Math.sin(a) * 9 * u, a, len, 5, i * 11 + n * 70));
    }
    for (let i = 0; i < N; i++) {                          /* chords: straight, at their own distance, never a ring */
      const p = rays[i], q = rays[(i + 1) % N], a = rnd(i + n * 17), j = a < 0.5 ? 1 : 2, m = rnd(i + n * 23) < 0.5 ? 1 : 2;
      if (a > 0.82) continue;
      if (a < 0.3) paint(g, [[p[0], p[j], q[m], q[0]]], a < 0.14 ? SHADE : VOID, null, 0);
      crackLine(g, [p[j], q[m]], 0.8 * u, 0.6 * u);
    }
    rays.forEach((r, i) => { crackLine(g, r, 1.9 * u, 0.5 * u); if (i % 3 === n % 3) crackLine(g, wander(r[2][0], r[2][1], ang[i] + (i % 2 ? 0.7 : -0.7), 70 * u * k, 3, i * 5 + n), 1.1 * u, 0.4 * u); });
    for (let i = 0; i < N; i++) {                          /* the crushed heart: wedges, each tipped its own way */
      const a = ang[i], b = ang[(i + 1) % N] + (i === N - 1 ? 6.283 : 0), r = (11 + rnd(i + n * 9) * 13) * u, r2 = (11 + rnd(i + 1 + n * 9) * 13) * u;
      paint(g, [[[x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * r2, y + Math.sin(b) * r2]]], [scar, VOID, scar === LINE ? GLOW : VOID, SHADE, scar, VOID][Math.floor(rnd(i + n * 3) * 6)], VOID, 0.6 * u);
    }
  }
  /* a rake leaves four dark cuts with one bright lip, wide as they open and thin once the glass has settled */
  const CUTS = [[-60, 0.8, 0.8], [-27, 1, 1.15], [14, 0.94, 1], [44, 0.66, 0.7]];
  function cutAt(b: { side: number }, i: number, q: number, u: number, W: number, H: number): P {
    const o = CUTS[i][0], x0 = (b.side > 0 ? 190 : -152) + o * 0.75, y0 = -118 + o * b.side * 0.65 + i * 5, x1 = (b.side > 0 ? -150 : 96) + o * 0.9, y1 = 118 + o * b.side * 0.5;
    return [W / 2 + (mix(x0, x1, q) + Math.sin(q * 3.1) * 20 * b.side) * u, H * 0.47 + (mix(y0, y1, q) + Math.sin(q * 3.1) * 22) * u];
  }
  function gouge(g: any, b: { side: number }, n: number, u: number, age: number, W: number, H: number) {
    const k = seg(age, 0, 0.13), fat = mix(5.4, 2.5, ease(seg(age, 0.12, 0.34)));
    CUTS.forEach(([, len, fw], i) => {
      const at = (q: number) => cutAt(b, i, q, u, W, H), c: P[] = [], N = 12, go = k * len;
      for (let j = 0; j <= N; j++) { const q = at(j / N * go), w = Math.pow(Math.sin(clamp(j / N * 0.94 + 0.05) * Math.PI), 0.7) * fat * fw * (0.72 + 0.5 * rnd(i * 31 + j + n * 7)); c.push([q[0], q[1], Math.max(0.2, w) * u]); }
      if (go < 0.06) return;
      const l = limb(c);
      trace(g, l, 1.1 * u, 1.1 * u); g.fillStyle = SHADE; g.strokeStyle = SHADE; g.lineWidth = 1.2 * u; g.fill(); g.stroke();
      for (let j = 1; j < N - 1; j++) if (rnd(i * 13 + j + n * 3) < 0.62) { trace(g, limb(c.slice(j, j + 2).map((p) => [p[0], p[1], p[2] + 1.1 * u])), -0.9 * u, -0.9 * u); g.fillStyle = scar; g.fill(); }
      paint(g, [l], VOID, null, 0);
      for (const j of [3, 6, 9]) if (rnd(i * 7 + j + n) < 0.6) crackLine(g, wander(c[j][0], c[j][1], (b.side > 0 ? 2.4 : 0.8) + (j % 2 ? 1.5 : -1.5), (16 + 20 * rnd(i + j)) * u * k, 2, i * 9 + j), 0.9 * u, 0.4 * u);
    });
  }
  /* splinters thrown off a blow */
  function chips(g: any, x: number, y: number, age: number, n: number, many: number, u: number) {
    for (let i = 0; i < many; i++) {
      const a = rnd(i + n * 13) * 6.283, v = (110 + rnd(i * 3 + n) * 330) * u, px = x + Math.cos(a) * (v * age + 12 * u), py = y + Math.sin(a) * (v * age + 12 * u) - 60 * u * age + 520 * u * age * age, r = (2.5 + rnd(i + n * 7) * 6.5) * u * (1 - age * 0.7), w = age * (9 + rnd(i) * 14) + i;
      if (r < 1) continue;
      const q: P[] = [0, 2.3, 4.3].map((b, j) => [px + Math.cos(w + b) * r * (j ? 0.8 : 1.7), py + Math.sin(w + b) * r * (j ? 0.8 : 1.7) * (0.35 + 0.65 * Math.abs(Math.cos(w * 1.7)))]);
      paint(g, [q], [LINE, GLOW, SHADE][i % 3], VOID, 0.9 * u);
    }
  }
  /* everything up to the tear, in the key colours. q poses the cube and says where its face is */
  function drawAct(g: any, q: any, cell: number, W: number, H: number, real: number, calm: boolean) {
    const t = Math.floor(real * 24 + 0.001) / 24, u = H / 360, cy = H * 0.47;       /* arms and eyes are drawn on twenty-fourths: poses are held, not slid */
    Object.assign(q.act, { cube: cubeAt(t) });
    const fury = t > RAGE && t < WHIRL ? 1 : 0, quake = calm ? 0 : (fury * 3 + BLOWS.reduce((v, b) => v + (t < b.t ? 0 : Math.exp(-(t - b.t) * 11)), 0) * 9 + seg(t, GRIP, GRIP + 0.05) * (1 - seg(t, GRIP + 0.05, GRIP + 0.25)) * 6 + HEAVES.reduce((v, h, i) => v + (t < h ? 0 : Math.exp(-(t - h) * 12) * (4 + i * 3)), 0) + seg(t, STRAIN, RIP) * 1.5) * u;
    const sx = Math.round(Math.sin(t * 71) * quake), sy = Math.round(Math.sin(t * 53 + 1) * quake);
    q.act.shake = [sx, sy];
    /* the metal stands up in points when it is angry, and where it is hurt */
    q.act.spike = Math.max(seg(t, RAGE, RAGE + 0.08) * (1 - 0.35 * seg(t, RAGE + 0.2, WHIRL)) * (1 - seg(t, WHIRL, WHIRL + 0.15)), 0.55 * BLOWS.reduce((v, b) => Math.max(v, t < b.t ? 0 : Math.exp(-(t - b.t) * 9)), 0), 0.8 * seg(t, RIP - 0.24, RIP - 0.14), t < ARMS + 0.3 ? 0.8 * seg(t, ARMS - 0.02, ARMS) * (1 - seg(t, ARMS + 0.08, ARMS + 0.3)) : 0);
    q.act.gaze = [seg(t, EYES - 0.1, EYES + 0.1), t > GRIP - 0.34 ? 0.36 : 0.12];
    q.pose();
    const on = (x: number, y: number, z: number): P => { const p = q.at(x, y, z); return [p[0] / cell - sx, p[1] / cell - sy, p[2]]; }, at: At = (x, y) => on(x, y, 1.09);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'miter'; g.miterLimit = 3;
    g.setTransform(1, 0, 0, 1, sx, sy);
    const mid = on(0, 0, 0);
    /* behind the cube: shock lines, lightning while it rages, the far arm of the spin */
    if (t > EYES + 0.12 && t < LOOK || t > GRIP - 0.05 && t < STRAIN || BLOWS.some((b) => t >= b.t && t < b.t + 0.13)) for (let i = 0; i < 26; i++) {
      const a = i / 26 * 6.283 + rnd(i) * 0.2, r0 = (150 + rnd(i + 5 + Math.floor(t * 12)) * 60) * u, w = 0.012 + rnd(i + 9) * 0.03;
      paint(g, [[[mid[0] + Math.cos(a) * r0, mid[1] + Math.sin(a) * r0], [mid[0] + Math.cos(a - w) * W, mid[1] + Math.sin(a - w) * W], [mid[0] + Math.cos(a + w) * W, mid[1] + Math.sin(a + w) * W]]], GHOST, null, 0);
    }
    if (fury) for (let i = 0; i < 9; i++) {
      const n = Math.floor(t * 12 + i / 3), s = i * 17 + Math.floor(n / 2) * 5, a = i / 9 * 6.283 + (rnd(s) - 0.5) * 0.5, l = wander(mid[0] + Math.cos(a) * 70 * u, mid[1] + Math.sin(a) * 70 * u, a, 330 * u, 8, s), w = (n % 2 ? 3.2 : 5.6) * u, f = l[3 + Math.floor(rnd(s + 1) * 3)];
      paint(g, [limb(l.map((p, j) => [p[0], p[1], Math.max(0.4, w * (1 - j / 8))])), limb(wander(f[0], f[1], a + (rnd(s + 2) < 0.5 ? 0.8 : -0.8), 110 * u, 4, s + 3).map((p, j) => [p[0], p[1], Math.max(0.4, w * 0.5 * (1 - j / 4))]))], GHOST, null, 0);
    }
    /* the arms: void-arms.ts acts them, this says where things are */
    const spin = t > WHIRL && t < DIZZY_AT, V = NEU.voidArms, scr = (x: number, y: number): P => [W / 2 + x * u, cy + y * u], stage = V && { g, c: mid, half: 100 * u, u, t, calm: false, hull: V.outline(on), on };
    const show = V && { B: BEATS, blows: BLOWS, scr, gape: gape(t), cut: (b: any, i: number, k: number) => cutAt(b, i, k * CUTS[i][1], u, W, H), lip: (d: number, y: number): P => [W / 2 + (tear(cy + y * u, H) + d * (gape(t) - Math.min(20, 1 + gape(t) * 0.6))) * u, cy + y * u],
      spin: (d: number, r: number, b: number): P => { const p = on(d * r * Math.cos(b), -0.1, -d * r * Math.sin(b)); return [p[0], p[1], p[2] - mid[2]]; } };
    const drawn = V ? [V.show(stage, show, t, 'far'), V.show(stage, show, t, 'near')] : [];
    /* the damage is on the glass, but its eyes always come first */
    scar = t > GRIP - 0.05 ? SHADE : LINE;                       /* old cracks go dim, so that the hands on the seam stand out */
    BLOWS.forEach((b, n) => {
      const age = t - b.t;
      if (age >= 0) {
        if (b.rake) gouge(g, b, n, u, age, W, H);
        else {
          star(g, W / 2 + b.x * u, cy + (b.y - 46) * u, n, u, out(seg(age, -0.03, 0.08)));
          if (age < 0.11 && !calm) {                                 /* crisp glass shock ring right behind the slap */
            const rx = W / 2 + b.x * u, ry = cy + (b.y - 46) * u, r = (24 + age * 460) * u;
            g.beginPath(); g.arc(rx, ry, r, 0, 6.283); g.strokeStyle = age < 0.05 ? LINE : GLOW; g.lineWidth = Math.max(1, (3.2 - age * 24) * u); g.stroke();
          }
        }
      }
    });
    scar = LINE;
    /* the liquid runs down them and drips off the elbows and the points */
    if (t < GRIP && !spin) for (const o of drawn) for (const side of [-1, 1]) if (o[side]) for (let i = 0; i < 5; i++) {
      const T = 0.62 + rnd(i + side * 3) * 0.4, n = Math.floor((t + rnd(i * 5 + side)) / T), age = (t + rnd(i * 5 + side)) - n * T, p = i % 2 ? o[side].el : o[side].tip;
      if (t - age > ARMS + 0.2) bead(g, p[0] + (rnd(n * 3 + i) - 0.5) * 12 * u, p[1], (2 + rnd(n + i * 7) * 2.2) * u, age, u, CHROME);
    }
    const eyes = faceAt(t), front = on(0, 0, 1.2)[2] > mid[2] + (spin ? 0.15 : 0.35), big = t > GRIP - 0.34, y = big ? 0.36 : 0.12;
    if (eyes && front) {
      const jit = t > RIP - 0.24 || fury ? 0.012 : t > EYES + 0.12 && t < LOOK ? 0.008 : 0, j = (n: number) => jit * (rnd(Math.floor(t * 24) + n) - 0.5) * 2;
      drawEye(g, at, -0.43 + j(1), y + j(2), eyes[0], -1, t, u, KEYS); drawEye(g, at, 0.43 + j(3), y + j(4), eyes[1], 1, t, u, KEYS);
    }
    if (t > EYES + 0.12 && t < LOOK - 0.08) { const k = back(seg(t, EYES + 0.12, EYES + 0.26)) * u * 1.05, p = on(0, 1.15, 0), y1 = Math.max(p[1] - 5 * u, 56 * u); bang(g, p[0] - 12 * u, y1, k, -0.14); bang(g, p[0] + 12 * u, y1, k, 0.14); }
    if (t > YOU + 0.26 && t < WHIRL) { const p = on(0.5, 1.08, 0.7); vein(g, p[0], p[1], back(seg(t, YOU + 0.26, YOU + 0.38)) * (1.15 + 0.3 * (Math.floor(t * 12) % 2)) * u); }
    const c = seg(t, GRIP, RIP);
    if (c > 0) seam(g, W, H, u, t, c);
    if (V) V.show(stage, show, t, 'over');
    BLOWS.forEach((b, n) => { const age = t - b.t; if (age >= 0 && age < 0.62) chips(g, W / 2 + b.x * u, cy + (b.y - 46) * u, age, n, b.rake ? 14 : 18, u); });
    HEAVES.forEach((h, n) => { const age = t - h; if (age >= 0 && age < 0.5) chips(g, W / 2, cy + (30 + n * 24) * u, age, n + 5, 12 + n * 4, u); });
  }
  /* the seam between its hands: teeth of glass either side of a hole with the air of the fall already in it */
  function seam(g: any, W: number, H: number, u: number, t: number, c: number) {
    const hx = W / 2, hy = H * 0.47 + 70 * u, half = gape(t) * u, reach = out(clamp(c * 2.2)) * H, L: P[] = [], R: P[] = [], N = 30;
    for (let i = 0; i <= N; i++) {
      const y = mix(-20 * u, H + 20 * u, i / N), far = Math.abs(y - hy); if (far > reach) continue;
      const x = hx + tear(y, H) * u, w = half * (1 - 0.35 * far / H) * clamp((reach - far) / (60 * u)) + 0.8 * u, tooth = (k: number) => (i % 2 ? 1 : 0) * rnd(i * 3 + k) * Math.min(half * 0.5, 13 * u);
      L.push([x - w + tooth(1), y]); R.unshift([x + w - tooth(2), y]);
    }
    if (L.length < 2) return;
    /* cracks run off it, but never up across the eyes */
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, y = hy + (i * 15 - 62) * u, len = (60 + rnd(i + 20) * 150) * u * out(clamp(c * 2 - i * 0.05));
      if (len > 4 * u && y < H) crackLine(g, wander(hx + tear(y, H) * u + s * half, y, (s > 0 ? 0 : Math.PI) + s * (i * 0.1 - 0.35), len, 5, i * 7), (i % 3 ? 1 : 1.9) * u, 0.4 * u);
    }
    const hole = L.concat(R);
    edge(g, [hole], KEYS, 3.4 * u); paint(g, [hole], HOLE, null, 0);
    g.save(); trace(g, hole); g.clip();
    for (let i = 0; i < 16; i++) { const len = (30 + rnd(i) * 70) * u, y = H + len - ((rnd(i + 90) * (H + len * 2) + t * 900 * u) % (H + len * 2)); g.fillStyle = i % 3 ? SHADE : GLOW; g.fillRect(Math.round(hx + (rnd(i + 40) - 0.5) * 130 * u), Math.round(y), 1, Math.round(len)); }
    g.restore();
  }
  /* the seam's line: how far it wanders from the middle at height y. scene.ts cuts the picture along the same one */
  function tear(y: number, H: number) { const k = y / H * 9, i = Math.floor(k), f = k - i; return mix(rnd(i + 3) - 0.5, rnd(i + 4) - 0.5, f) * 46; }

  /* ── falling, and the landing ─────────────────────────────────────
     Real colours here. The canvas draws soft edges, so each picture is put
     back on its seven colours before he is drawn on top of it. */
  let snapTo: Uint32Array | null = null;
  function snap(g: any, W: number, H: number) {
    const pal = [INK, '#22222E', V1, V2, '#9A74EB', V3, BONE].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    if (!snapTo) {
      snapTo = new Uint32Array(4096);
      for (let i = 0; i < 4096; i++) { const c = [(i >> 8) * 17, (i >> 4 & 15) * 17, (i & 15) * 17]; let b = pal[0], d = 1e9; for (const p of pal) { const e = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (e < d) { d = e; b = p; } } snapTo[i] = (255 << 24 | b[2] << 16 | b[1] << 8 | b[0]) >>> 0; }
    }
    const im = g.getImageData(0, 0, W, H), px = new Uint32Array(im.data.buffer);
    for (let i = 0; i < px.length; i++) { const v = px[i]; if (v) px[i] = (v >>> 24) < 128 ? 0 : snapTo[(v & 240) << 4 | v >> 8 & 240 | v >> 20 & 15]; }
    g.putImageData(im, 0, 0);
  }
  function shard(g: any, x: number, y: number, r: number, a: number, k: number) {
    const q: P[] = [0, 2.2, 4.1].map((b, i) => [x + Math.cos(a + b) * r * (i ? 1 : 1.5), y + Math.sin(a + b) * r * (i ? 1 : 1.5) * Math.max(0.25, k)]);
    paint(g, [q], k > 0.6 ? V3 : V2, k > 0.3 ? BONE : V1, 1);
    if (r > 5) paint(g, [[q[0], [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], q[2]]], INK, null, 0);
  }
  /* the way out, seen from below: a rip in the dark, drawing shut. open 1 .. 0, s its size */
  function rift(g: any, x: number, y: number, s: number, open: number, u: number, n: number) {
    const side = (d: number, k: number) => { const o: P[] = []; for (let i = 0; i <= 14; i++) { const v = i / 7 - 1, w = (1 - Math.pow(Math.abs(v), 1.7)) * 118 * open * k * (i % 2 ? 1.16 : 0.8) * (0.8 + 0.4 * rnd(i + d * 9 + n)); o.push([x + (d * w + tear((v + 1) * 180, 360) * 0.7) * s * u, y + v * 176 * (0.9 + 0.1 * k) * s * u]); } return o; };
    for (const [k, c] of [[1.34, V1], [1.16, V2], [1.07, BONE], [1, INK]] as [number, string][]) paint(g, [side(-1, k).concat(side(1, k).reverse())], c, null, 0);
    return (d: number, v: number): P => [x + (d * (1 - Math.pow(Math.abs(v), 1.7)) * 118 * open + tear((v + 1) * 180, 360) * 0.7) * s * u, y + v * 176 * s * u];
  }
  /* pieces of the screen that come down with him, into the room as well */
  function debris(g: any, W: number, H: number, t: number, u: number, many: number, floor: number) {
    for (let i = 0; i < many; i++) {
      const z = 0.5 + rnd(i + 7) * 1.5, y = floor ? -H * 0.9 * rnd(i + 31) + t * (420 + 260 * z) * u : H * 1.2 - ((rnd(i + 31) * H * 1.5 + t * 330 * z * u) % (H * 1.5));
      if (floor && y > floor) continue;
      shard(g, W * rnd(i + 11) + Math.sin(t * 2 + i) * 14, y, (3 + 7 * z) * u, t * (3 + rnd(i) * 5) + i, Math.abs(Math.sin(t * 4 + i * 1.7)));
    }
  }
  function drawFall(g: any, W: number, H: number, real: number, man: (flail: number) => HTMLCanvasElement) {
    const t = Math.floor(real * 24 + 0.001) / 24, u = H / 360, k = clamp(t / FALL), s = 1 / (1 + 0.9 * t + 2.5 * t * t), cx = W / 2, cy = mix(H * 0.5, H * 0.17, out(k));
    g.globalAlpha = 1; g.fillStyle = INK; g.fillRect(0, 0, W, H); g.lineJoin = 'miter'; g.miterLimit = 3;
    for (let i = 0; i < 64; i++) {                         /* air, streaming up toward the rip */
      const z = 0.35 + rnd(i) * 1.3, len = (20 + 90 * z) * u * (0.4 + k), y = H + len - ((rnd(i + 90) * (H + len * 2) + t * 1150 * z * u) % (H + len * 2));
      g.fillStyle = z > 1.3 ? V3 : z > 0.8 ? V2 : V1; g.fillRect(Math.round(rnd(i + 40) * W), Math.round(y), z > 1.3 ? 2 : 1, Math.round(len));
    }
    /* what tore it looks down through the opening once the torn halves have parted, makes a grab, misses, and waves him off */
    const show = seg(t, 0.42, 0.56);
    if (show > 0.02) {
      const s2 = s * mix(0.65, 1, out(show)), ry = mix(H * 0.26, H * 0.17, out(seg(t, 0.42, FALL))), lip = rift(g, cx, ry, s2, mix(1, 0.62, k), u, 0), z = 104 * s2 * u, bye = t > 0.72, at: At = (x, y) => [cx + x * z, ry - 26 * s2 * u - y * z];
      for (const d of [-1, 1]) drawEye(g, at, d * 0.4, 0.12, bye ? SMILE : MANIC, d, t, Math.max(0.5, s2 * u), REAL);
      /* an arm comes down through the rip after him, shuts on nothing, and then waves. the other hand holds the edge open */
      const V = NEU.voidArms, k2 = Math.max(0.3, s2 * 1.45), n = Math.floor(t * 12), reach = ease(seg(t, 0.44, 0.56)), miss = t > 0.62, off = (x: number, y: number): P => [cx + x * s2 * u, ry + y * s2 * u];
      if (V && s2 > 0.14) {
        const o = { u: k2 * u, t }, grab = off(mix(120, 104, reach), mix(0, miss ? 128 : 168, reach)), by = off(150, -50), edge0 = lip(-1, 0.25);
        V.arm(g, edge0, { x: edge0[0] + 6 * k2 * u, y: edge0[1], a: 2.7, fan: 0.9, hook: 0.9, e: -1, z: 0.9 }, { ...o, side: -1, bare: true });
        V.arm(g, lip(1, 0.1), bye ? { x: by[0], y: by[1], a: -1.3 + 0.35 * Math.sin(n * 2.1), fan: 1.3, hook: 0.1 + 0.25 * Math.sin(n * 2.1 + 1), el: 1, e: 1 }
          : { x: grab[0] + (miss ? 16 * s2 * u : 0), y: grab[1], a: miss ? 1.75 : 2.0, fan: miss ? 0.45 : 1.45, hook: miss ? 1.1 : -0.1, el: -1, e: miss ? -1 : 1, z: 1.4 }, { ...o, side: 1 });
      }
    }
    debris(g, W, H, t, u, 20, 0);
    /* him, at the size he is everywhere: thrown end over end in quarter turns, then upright and ready for it */
    const hx = Math.round(cx + Math.sin(t * 5) * 8 * u), hy = Math.round(mix(H * 0.36, H * 0.66, back(clamp(k * 1.35))) + Math.pow(seg(k, 0.86, 1), 2) * H * 0.5), up = t > 0.66, spr = man(Math.floor(t * 12) % 2);
    for (let i = 0; i < 7; i++) { const x = hx + (i - 3) * 5 * u, l = (50 + rnd(i + Math.floor(t * 12)) * 90) * u; g.fillStyle = i % 3 ? V2 : V3; g.fillRect(Math.round(x), Math.round(hy - 22 * u - l), 2, Math.round(l)); }
    snap(g, W, H);
    g.save(); g.translate(hx, hy); g.rotate(up ? 0 : Math.floor(t * 9) * Math.PI / 2); g.imageSmoothingEnabled = false; g.drawImage(spr, -20, -34); g.restore();
  }
  /* in the room: the dark lifts off it, the rip draws shut in its sky, and he comes down out of that */
  function drawArrive(g: any, W: number, H: number, real: number, land: number, x: number, y: number, calm: boolean) {
    const t = Math.floor(real * 24 + 0.001) / 24, u = H / 360, ry = H * 0.17, open = 1 - ease(seg(t, 0.1, 0.52));
    g.clearRect(0, 0, W, H); g.lineJoin = 'miter'; g.miterLimit = 3;
    if (t < 0.55) {
      const s = 0.17 + 0.05 * Math.sin(t * 40) * (calm ? 0 : 1);
      if (open > 0.04) rift(g, x, ry, s, 0.62 * open, u, 0);
      else { const r = 26 * (1 - seg(t, 0.44, 0.55)) * u; paint(g, [[[x, ry - r], [x + 2 * u, ry], [x, ry + r], [x - 2 * u, ry]], [[x - r, ry], [x, ry - 2 * u], [x + r, ry], [x, ry + 2 * u]]], BONE, null, 0); }
    }
    if (land < 0) for (let i = 0; i < 7; i++) { const l = (40 + rnd(i) * 80) * u; g.fillStyle = i % 3 ? V2 : V3; g.fillRect(Math.round(x + (i - 3) * 5 * u), Math.round(ry + (rnd(i + 4) * 60 + t * 300) * u), 2, Math.round(l)); }
    debris(g, W, H, t, u, 26, y);
    if (t < 0.17) {                                        /* the dark goes up like a torn curtain */
      const e = H * (1 - seg(t, -0.02, 0.17)), c: P[] = [[0, -5]]; for (let i = 0; i <= 24; i++) c.push([W * i / 24, e - rnd(i + 8) * 50 * u * (i % 2)]); c.push([W, -5]);
      paint(g, [c], INK, V2, 1.6 * u);
    }
    if (land >= 0) splash(g, Math.floor(land * 24 + 0.001) / 24, x, y, u);
    snap(g, W, H);
  }
  /* he lands in what he fell with: a crown of the liquid stands up round him, breaks into beads and drains into the cracks */
  function splash(g: any, t: number, x: number, y: number, u: number) {
    const up = t < 0.1 ? out(t / 0.1) : 1 - Math.pow(seg(t, 0.1, 0.42), 2), wide = (26 + 52 * out(clamp(t / 0.4))) * u, k = clamp(t / AFTER);
    for (let i = 0; i < 10; i++) {                          /* cracks along the ground that drain away */
      const d = i % 2 ? 1 : -1, len = (30 + rnd(i) * 120) * u * out(clamp(t / 0.14)), a = clamp(k * 1.6 - rnd(i + 3) * 0.35);
      if (a < 1) paint(g, [limb([[x + d * len * a, y + 1, 1.9 * (1 - a) + 0.5], [x + d * len * mix(a, 1, 0.5), y + (rnd(i + 5) * 6 + 2) * u, 1.3 * (1 - a) + 0.4], [x + d * len, y + rnd(i + 9) * 11 * u, 0.5]])], i % 3 ? V3 : BONE, null, 0);
    }
    for (let i = 0; i < 2; i++) {                           /* two low waves running out along the floor */
      const r = out(clamp(t / 0.6 - i * 0.16)) * (190 - i * 70) * u, h = (1 - clamp(t / 0.6)) * (9 - i * 2) * u;
      if (h > 0.8 && t > i * 0.08) for (const d of [-1, 1]) { const w: P[] = [[x + d * r, y]]; for (let j = 1; j < 6; j++) w.push([x + d * (r - j * 9 * u), y - h * Math.sin(j / 6 * Math.PI) * (j % 2 ? 1.25 : 0.7)]); w.push([x + d * (r - 54 * u), y]); paint(g, [w], i ? V2 : V3, BONE, 0.8); }
    }
    if (up > 0.02) for (const [q, c] of [[1, V1], [0.86, V2], [0.6, INK]] as [number, string][]) {      /* the crown */
      const o: P[] = [[x - wide * 0.8, y + 2]], N = 9;
      for (let i = 0; i < N; i++) { const v = (i / (N - 1) - 0.5) * 2, h = (34 + rnd(i + 2) * 44) * u * up * q * (0.55 + 0.6 * Math.abs(v)); o.push([x + v * wide * (1 + 0.28 * up) * (0.7 + 0.3 * q), y - h], [x + (v + 1 / (N - 1)) * wide * 0.82, y - h * 0.3]); }
      o[o.length - 1] = [x + wide * 0.8, y + 2]; paint(g, [o], c, c === V1 ? BONE : null, 1.1 * u);
    }
    for (let i = 0; i < 30; i++) {                          /* beads off its points, up and back down */
      const a = -Math.PI * (0.1 + 0.8 * rnd(i + 50)), v = (120 + rnd(i + 60) * 300) * u, px = x + Math.cos(a) * v * t * 0.8, py = y - 14 * u + Math.sin(a) * v * t + 560 * u * t * t, r = (1.4 + rnd(i + 70) * 2.6) * u;
      if (py < y) { const o: P[] = []; for (let j = 0; j < 8; j++) o.push([px + Math.cos(j * 0.785) * r, py + Math.sin(j * 0.785) * r * 1.35]); paint(g, [o], i % 3 ? V3 : V2, null, 0); g.fillStyle = BONE; g.fillRect(Math.round(px - r * 0.5), Math.round(py - r), 1, 1); }
    }
  }

  /* ── sound: what the bosses already use ───────────────────────────
     when, file, how loud, and the word for it when captions are on */
  const CUES: [number, string, number, string?][] = [[0, 'polt/flood', 0.8], [MELT, 'scal/dash-wind', 0.7], [ARMS, 'polt/claw-wind', 0.9], [ARMS + 0.05, 'polt/claw-swing', 0.8], [EYES + 0.1, 'scal/eye-open', 1],
    [LOOK, 'polt/claw-wind', 0.4], [LOOK + 0.42, 'polt/claw-wind', 0.4], [LOVE, 'scal/shield-up', 0.6], [YOU, 'scal/darken', 0.9], [RAGE, 'polt/roar', 0.45, '[roar]'], [WHIRL, 'scal/dash-go-1', 0.8], [SLAM, 'polt/boom', 0.9, '[glass slams]'], [SLAM, 'exo/twins-clash', 0.28], [SLAM + 0.3, 'polt/boom', 0.9], [SLAM + 0.3, 'exo/twins-clash', 0.28], [SLAM + 0.62, 'polt/claw-swing', 1, '[claws on glass]'], [SLAM + 0.68, 'scal/rend-cut', 0.8], [SLAM + 0.9, 'polt/claw-swing', 1], [SLAM + 0.96, 'scal/rend-cut', 0.8],
    [GRIP - 0.3, 'polt/claw-sweep', 0.9], [GRIP, 'polt/crumble', 1], [RIP, 'exo/twins-shatter', 0.45, '[screen tears]'], [RIP, 'scal/break', 0.38], [RIP + 0.1, 'polt/fall', 0.7]];
  const bank: { [name: string]: HTMLAudioElement[] } = {};
  function loud() { const S = NEU.settings; return S && S.muted ? 0 : S && S.gain ? S.gain('sfx') : 1; }
  /* fetch every sound once, before it is needed; a name asked for twice gets two players */
  /* play the show once to nobody, a frame whenever the page is idle: the first time it is drawn is three times slower than the next */
  let rehearsed = false;
  function rehearse() {
    const idle = (window as any).requestIdleCallback, Q = NEU.cubeCrack, c = document.createElement('canvas'), g = idle && Q && Q.cell && c.getContext && c.getContext('2d');
    if (rehearsed || !g || !NEU.voidArms || NEU.motion && NEU.motion.reduced()) return;
    rehearsed = true;
    const cell = Q.cell(), W = c.width = Math.ceil(innerWidth / cell), H = c.height = Math.ceil(innerHeight / cell), k = H * 0.24 * cell;
    const q = { act: {}, pose() {}, at: (x: number, y: number, z: number) => [innerWidth / 2 + x * k * (1 + z * 0.14), innerHeight * 0.47 - y * k * (1 + z * 0.14), z] };
    let t = ARMS;
    const next = () => { if (Q.act || t > RIP) return; drawAct(g, q, cell, W, H, t, false); t += 1 / 12; idle(next); };
    idle(next);
  }
  function audioUrl(u: string) {
    const n = (window as any).NEU;
    return n && n.audioUrl ? n.audioUrl(u) : u;
  }
  function warm() {
    rehearse();
    if (!loud()) return;
    for (const c of CUES) { const l = bank[c[1]] = bank[c[1]] || [], n = CUES.filter((d) => d[1] === c[1]).length; while (l.length < Math.min(2, n)) { try { const a = new Audio(audioUrl('audio/act4/' + c[1] + '.ogg')); a.preload = 'auto'; l.push(a); } catch (e) { return; } } }
  }
  function sound(name: string, vol: number) {
    const v = loud();
    if (!v) return;
    let l = bank[name];
    if (!l) {
      l = bank[name] = [];
      for (let i = 0; i < 2; i++) { try { const a = new Audio(audioUrl('audio/act4/' + name + '.ogg')); a.preload = 'auto'; l.push(a); } catch (e) { break; } }
    }
    const a = l.find((b) => b.paused || b.ended) || l[0];
    if (!a) return;
    try { a.currentTime = 0; a.volume = clamp(vol * 0.7 * v); const p = a.play(); if (p) p.catch(() => {}); } catch (e) {}
  }

  /* enter() opens the dungeon behind the picture; done() runs when nothing of this is left on screen */
  function play(q: any, enter: () => void, done: () => void) {
    const calm = !!(NEU.juice && (NEU.juice.noShake || NEU.juice.noFlash)), cell = q.cell(), W = Math.ceil(innerWidth / cell), H = Math.ceil(innerHeight / cell);
    const mk = (w: number, h: number) => { const c: any = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const fig = mk(W, H), view = mk(W, H), g = fig.getContext('2d', { willReadFrequently: false }), v = view.getContext('2d', { willReadFrequently: true });
    const men = [1, 3].map((n) => { const c = mk(40, 60), x = c.getContext('2d'); if (x && NEU.engineLook && NEU.engineLook.drawPlayer) NEU.engineLook.drawPlayer(x, 20, 56, 'right', n * 6, true, 2, 0, {}); return c; }), man = (i: number) => men[i];
    view.className = 'crack-view'; view.hidden = true; document.body.appendChild(view);
    document.body.classList.add('is-flood'); warm();
    const act = q.act = { melt: 0, yaw: 0, lift: 0, size: 1, dark: 0, spike: 0, fig: null as any, rip: -1, bg: 0, cube: null as any, shake: [0, 0], tear: (y: number) => tear(y * H, H) * (H / 360) / W };
    let t = 0, last = performance.now(), cue = 0, entered = false, dropped = 0, landed = 0, over = false, held = -1;
    /* keys and clicks are swallowed from the first frame until stop(), so nothing leaks into the dungeon during the fall */
    const key = (e: any) => {
      const tap = e.type !== 'keydown';
      if (!tap && (e.ctrlKey || e.metaKey || /^F\d/.test(e.key))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (t >= RIP || e.repeat) return;
      if (!tap && !/^(z|x|enter|escape| )$/i.test(e.key)) return;
      if (t > (tap ? 2.4 : 2)) { t = RIP - 0.12; while (cue < CUES.length && CUES[cue][0] < t) cue++; }
    };
    addEventListener('keydown', key, true); addEventListener('pointerdown', key, true);
    function frame(now: number) {
      if (over) return;
      t += clamp((now - last) / 1000, 0, 0.05); last = now;
      while (cue < CUES.length && t >= CUES[cue][0]) { const c = CUES[cue++]; sound(c[1], c[2]); if (c[3] && NEU.sfx && NEU.sfx.caption) NEU.sfx.caption(c[3]); }
      if (t > WHIRL) for (const a of bank['polt/roar'] || []) if (!a.paused) { a.volume = Math.max(0, a.volume - 0.025); if (!a.volume) a.pause(); }      /* the roar goes under the whirl */
      const step = Math.floor(t * 24 + 0.001);
      if (t < ARMS) {
        const k = seg(t, MELT * 0.6, TURN);
        act.melt = ease(seg(t, 0, MELT)); act.dark = ease(seg(t, 0.2, MELT)); act.lift = ease(seg(t, 0.2, MELT + 0.3));
        act.yaw = (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2) * Math.PI * 8; act.size = 1 - 0.3 * Math.sin(k * Math.PI) + 0.06 * Math.sin(k * Math.PI * 6) * (1 - k);
        act.spike = 0.9 * seg(t, 0, 0.1) * (1 - seg(t, 0.15, 0.6)) + 0.5 * seg(k, 0.55, 0.95);
      } else if (t < RIP) {
        act.fig = fig; act.bg = seg(t, ARMS, ARMS + 0.6);
        if (step !== held) { held = step; drawAct(g, q, cell, W, H, t, calm); q.paint(); }
        /* the room is built while the picture is held still: the hitch has nothing to show in */
        if (t > STRAIN + 0.1 && !entered) { entered = true; view.hidden = false; v.fillStyle = INK; v.fillRect(0, 0, W, H); enter(); last = performance.now(); }
      } else {
        if (!entered) { entered = true; view.hidden = false; enter(); last = performance.now(); }
        act.fig = fig; act.bg = 1;
        if (act.rip < 0) { drawAct(g, q, cell, W, H, RIP - 0.01, true); q.paint(); }
        act.rip = t - RIP;
        if (act.rip < FALL) { if (step !== held) drawFall(v, W, H, act.rip, man); }
        else {
          const P0 = NEU.plat, h = P0 && P0.hero && P0.hero(), at = P0 && P0.spawnScreen && P0.spawnScreen('d0');
          if (!dropped) { dropped = t; if (h) { h.y -= 96; h.vy = 320; } }
          if (!landed && (!h || t - dropped > 1 || (t - dropped > 0.05 && h.onGround))) { landed = t; sound('polt/boom', 0.9); if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large'); }
          if (step !== held) drawArrive(v, W, H, t - dropped, landed ? t - landed : -1, at ? at.x / cell : W / 2, at ? at.y / cell : H * 0.66, calm);
          if (landed && t - landed > AFTER) { stop(); return; }
        }
        held = step;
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
  const art = {
    paint, limb, sound
  };
  NEU.crackCine = { play, warm, art };
})();
