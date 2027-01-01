/* crack-cine.js — the third knock.
   ───────────────────────────────────────────────────────────────────
   The cube runs over with chrome, spins, grows two clawed arms and
   becomes the Roaring Knight (Deltarune; drawn here from polygons, no
   sprite is copied). It spins at you, hooks its claws in the glass and
   tears the screen in two. You fall out of the tear into the dungeon.

   Split of work: this file owns the clock and the drawing of the figure
   on a small canvas, where red = body, green = white line, blue =
   afterimage. scene.ts reads `act` every frame, turns those colours into
   chrome and ink, and throws the pieces of the torn picture about.
   Z / X / Enter / a click jumps to the tear. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const MELT = 0.85, TURN = 2.0;                     /* the cube itself, in scene.ts */
  const ARMS = 2.0, MORPH = 2.85, ROAR = 3.55, WHIRL = 4.5, GRIP = 5.25, RIP = 6.1;
  const FALL = 1.25, AFTER = 1.1;                    /* seconds after the tear: falling, then the landing */
  const BODY = '#f00', LINE = '#0f0', GHOST = '#00f';

  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
  const ease = (k: number) => k * k * (3 - 2 * k);
  const out = (k: number) => 1 - Math.pow(1 - k, 3);
  const back = (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  type P = number[];

  /* ── the figure ─────────────────────────────────────────────────── */
  /* right half of the body from the neck down and back up the left: shoulder blades, waist, hip spikes, two needle legs */
  const TORSO: P[] = [[0, -62], [16, -60], [34, -68], [64, -80], [98, -98], [80, -76], [56, -56], [40, -42], [27, -22], [13, -4], [10, 5], [36, -4], [27, 12], [15, 20],
    [17, 62], [12, 112], [4, 156], [-3, 112], [-3, 62], [-5, 30], [-12, 42], [-21, 66], [-4, 126], [-25, 98], [-39, 66], [-25, 36], [-15, 20], [-27, 12], [-36, -4],
    [-10, 5], [-13, -4], [-27, -22], [-40, -42], [-56, -56], [-80, -76], [-98, -98], [-64, -80], [-34, -68], [-16, -60]];
  const HELM: P[] = [[0, -36], [9, -25], [22, -23], [35, -26], [30, -8], [17, 6], [0, 18], [-17, 6], [-30, -8], [-35, -26], [-22, -23], [-9, -25]];
  /* every edge cut in six and tied to the same stretch of a rounded square, so one outline can flow into the other */
  const SUB = 6, body: P[] = [], box: P[] = [];
  (function () {
    const n = TORSO.length, run: number[] = [0];
    for (let i = 0; i < n; i++) { const a = TORSO[i], b = TORSO[(i + 1) % n]; run.push(run[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    for (let i = 0; i < n; i++) for (let j = 0; j < SUB; j++) {
      const a = TORSO[i], b = TORSO[(i + 1) % n], k = j / SUB;
      body.push([mix(a[0], b[0], k), mix(a[1], b[1], k)]);
      const th = (run[i] + (run[i + 1] - run[i]) * k) / run[n] * Math.PI * 2, c = Math.sin(th), s = -Math.cos(th);
      const q = Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), -1 / 5);      /* a superellipse is the cube face on */
      box.push([c * q, s * q, th]);
    }
  })();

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
  /* an open hand: palm, four hooked claws and a thumb. a = where it points, z = size, curl 0 flat .. 1 hooked */
  function hand(x: number, y: number, a: number, z: number, curl: number, side: number) {
    const ca = Math.cos(a), sa = Math.sin(a), at = (u: number, v: number, w = 0): P => [x + (u * ca - v * side * sa) * z, y + (u * sa + v * side * ca) * z, w * z];
    const polys = [[at(-5, -4), at(3, -9), at(12, -8), at(14, 0), at(12, 8), at(2, 8), at(-5, 4)]];
    const claw = (u: number, v: number, dir: number, len: number, w: number) => {
      const b = dir + curl * 0.75, c = b + 0.35 + curl * 1.1, u1 = u + Math.cos(b) * len * 0.55, v1 = v + Math.sin(b) * len * 0.55;
      polys.push(limb([at(u, v, w), at(u1, v1, w * 0.85), at(u1 + Math.cos(c) * len * 0.6, v1 + Math.sin(c) * len * 0.6, 0.1)]));
    };
    claw(10, -7, -0.55, 26, 3); claw(13, -2.5, -0.2, 31, 3.1); claw(13, 2.5, 0.12, 30, 3); claw(10, 7, 0.45, 25, 2.8); claw(0, 7, 1.25, 19, 2.8);
    return { polys, hole: [at(1, 0), at(5, -3.6), at(9, 0), at(5, 3.6)] };
  }

  interface Pose { x: number; y: number; s: number; sx: number; m: number; half: number; arm: number; head: number; roar: number; jaw: number; wob: number; t: number;
    L: P; R: P }                                    /* hands: x, y (from the middle), angle, size, curl */
  function figure(g: any, p: Pose, fill = BODY, line: string | null = LINE, lw = 1.4) {
    const X = (x: number) => p.x + x * p.s * p.sx, Y = (y: number) => p.y + y * p.s, at = (q: P): P => [X(q[0]), Y(q[1])];
    const shX = mix(p.half * 0.86, 46, p.m), shY = mix(0, -60, p.m), white = line || fill, hands: any[] = [];
    /* arms: shoulder, an elbow pushed out to the side, wrist */
    if (p.arm > 0.01) for (const side of [-1, 1]) {
      const h = side < 0 ? p.L : p.R, sx = side * shX, tx = mix(sx, h[0], p.arm), ty = mix(shY, h[1], p.arm), d = Math.hypot(tx - sx, ty - shY);
      const bend = clamp(170 - d, 12, 80) * 0.5 * p.arm, ex = (sx + tx) / 2 + side * bend * 0.8, ey = (shY + ty) / 2 - bend * 0.35;
      const arm = limb([[X(sx), Y(shY), 9 * p.s], [X(ex), Y(ey), 5.5 * p.s], [X(tx), Y(ty), 4.2 * p.s * Math.max(1, h[3] * 0.6)]]);
      const hd = hand(X(tx), Y(ty), Math.PI / 2 - side * (Math.PI / 2 - h[2]), h[3] * p.s * p.arm, h[4], side);
      hands.push({ near: h[3] > 1.6, polys: [arm].concat(hd.polys), hole: hd.hole });
    }
    const drawHand = (h: any) => { paint(g, h.polys, fill, line, h.near ? lw * 1.8 : lw); if (line) paint(g, [h.hole], white, null, 0); };
    hands.forEach((h) => { if (!h.near) drawHand(h); });
    /* body: the cube's face flowing into the torso */
    const trunk = body.map((b, i) => {
      const q = box[i], w = p.wob * (Math.sin(q[2] * 5 + p.t * 9) + Math.sin(q[2] * 9 - p.t * 13) * 0.7) * 4, k = clamp(p.m * 1.5 - 0.5 * Math.abs(q[1]));
      return at([mix(q[0] * p.half, b[0], k) + w * q[0], mix(q[1] * p.half, b[1], k) + w * q[1]]);
    });
    paint(g, [trunk], fill, line, lw);
    if (p.roar > 0 && line) {
      /* ribs thrown open round the eye in the chest */
      const r = p.roar, ribs: P[][] = [];
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) ribs.push(limb([[...at([side * 8, -46 + i * 9]), 3 * p.s], [...at([side * (34 + i * 2) * r, -62 + i * 13]), 2.4 * p.s], [...at([side * (66 - i * 7) * r, -84 + i * 22]), 0.2]] as any));
      paint(g, ribs, fill, line, lw);
      const eye: P[] = []; for (let i = 0; i < 14; i++) eye.push(at([Math.cos(i / 14 * 6.283) * 13 * r, -34 + Math.sin(i / 14 * 6.283) * 13 * r]));
      paint(g, [eye], white, fill, 2); paint(g, [[at([0, -43]), at([3.5, -34]), at([0, -25]), at([-3.5, -34])]], fill, null, 0);
    }
    if (p.head > 0.01) {
      const h = p.head, hy = mix(-40, -88, h) - p.roar * 8, H = (q: P): P => at([q[0] * h, hy + q[1] * h]), horns: P[][] = [];
      for (const d of [-1, 1]) {
        const q = (x: number, y: number, w: number): P => [...H([d * x, y]), w * p.s * h], k = h * (1 + p.roar * 0.25);
        horns.push(limb([q(26, -16, 5), q(44 * k, -26, 4.2), q(41 * k, -48 * k, 3.4), q(50 * k, -72 * k, 3), q(47 * k, -92 * k, 0.2)]));
        horns.push(limb([q(48 * k, -66 * k, 3), q(34 * k, -74 * k, 0.2)]), limb([q(48 * k, -66 * k, 3), q(68 * k, -76 * k, 0.2)]));
      }
      paint(g, horns.concat([HELM.map(H)]), fill, line, lw);
      if (line) {
        if (p.jaw > 0.05) {      /* the mouth: teeth are the body's colour biting into white */
          const o = p.jaw, top: P[] = [], low: P[] = [];
          for (let i = 0; i <= 8; i++) { const x = (i - 4) * 5.4, c = 1 - Math.abs(i - 4) / 5; top.push(H([x, -14 * o * c + (i % 2 ? 6 * o : 0)])); low.unshift(H([x, 14 * o * c + 2 - (i % 2 ? 6 * o : 0)])); }
          paint(g, [top.concat(low)], white, null, 0);
          for (const d of [-1, 1]) paint(g, [[H([d * 10, -21]), H([d * 24, -27 - 4 * o]), H([d * 21, -19])]], white, null, 0);
        } else paint(g, [[H([-24, -6]), H([0, 5]), H([24, -6]), H([14, 2]), H([0, 9]), H([-14, 2])]], white, null, 0);
      }
    }
    hands.forEach((h) => { if (h.near) drawHand(h); });
  }

  const REST_L: P = [-104, 34, 1.9, 1, 0.35], REST_R: P = [104, 34, 1.9, 1, 0.35];
  const mirror = (h: P): P => [-h[0], h[1], h[2], h[3], h[4]], lerp = (a: P, b: P, k: number): P => a.map((v, i) => mix(v, b[i], k));
  function poseAt(t: number, W: number, H: number, half: number): Pose {
    const u = H / 360, arm = seg(t, ARMS, ARMS + 0.3), m = seg(t, MORPH, MORPH + 0.55), roar = ease(seg(t, ROAR, ROAR + 0.16)) * (1 - ease(seg(t, WHIRL - 0.15, WHIRL + 0.05)));
    const wh = seg(t, WHIRL, GRIP), lunge = Math.pow(seg(t, GRIP - 0.3, GRIP + 0.12), 2), pull = ease(seg(t, GRIP + 0.25, RIP));
    /* straight out with the claws wide, then flexed, then hanging, then thrown open for the roar */
    let R: P = [176, -12, 0.15 + 0.5 * seg(t, ARMS + 0.2, ARMS + 0.5), 1.35, 0.1 + 0.8 * Math.max(0, Math.sin((t - ARMS) * 11)) * seg(t, ARMS + 0.25, ARMS + 0.4)];
    R = lerp(R, REST_R, ease(m));
    R = lerp(R, [138, -84, -0.75, 1.25, 0.55], roar);
    R = lerp(R, [34, -30, 2.2, 0.9, 1], ease(seg(t, WHIRL, WHIRL + 0.2)));
    /* both hands at the glass: the seam down the middle of the screen, in screen units */
    const s = u * mix(1, 0.8, ease(m)) * (1 + lunge * 1.3 - 0.35 * Math.sin(wh * Math.PI)), grip: P = [(132 + pull * 34) * u / s, (-20 - pull * 8) * u / s, Math.PI * (1.04 - pull * 0.06), 3.5 * u / s, 0.3 + pull * 0.35];
    R = lerp(R, [215 * u / s, -70 * u / s, Math.PI * 1.14, 3.3 * u / s, 0], ease(seg(t, GRIP - 0.3, GRIP - 0.05)));
    R = lerp(R, grip, out(seg(t, GRIP - 0.05, GRIP + 0.14)));
    const turns = ease(wh) * Math.PI * 8, sx = t > WHIRL && t < GRIP ? Math.cos(turns) : 1;
    return { x: W / 2, y: H * mix(0.44, 0.535, ease(m)) + Math.sin(t * 3) * 3 * u + lunge * 44 * u - roar * 6 * u + seg(t, ROAR - 0.25, ROAR) * (1 - roar) * (t < ROAR + 0.2 ? 12 : 0) * u,
      s, sx: Math.abs(sx) < 0.08 ? 0.08 : sx, m, half: half / u, arm: arm ? back(arm) : 0, head: back(seg(t, MORPH + 0.25, MORPH + 0.6)) * (t > MORPH + 0.25 ? 1 : 0), roar, jaw: Math.max(roar, ease(seg(t, GRIP + 0.25, GRIP + 0.45))),
      wob: t < MORPH ? 0.5 + seg(t, ARMS, ARMS + 0.1) * (1 - seg(t, ARMS, ARMS + 0.5)) * 1.5 : 1.8 * (1 - m), t, L: mirror(R), R };
  }

  /* everything up to the tear, in the three key colours */
  function drawAct(g: any, W: number, H: number, t: number, half: number, calm: boolean) {
    const u = H / 360, p = poseAt(t, W, H, half);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'miter'; g.miterLimit = 3;
    const quake = calm ? 0 : (p.roar * 3 + seg(t, GRIP, GRIP + 0.1) * (1 - seg(t, GRIP + 0.1, GRIP + 0.4)) * 6 + seg(t, GRIP + 0.3, RIP) * 2.5) * u;
    g.setTransform(1, 0, 0, 1, Math.round(Math.sin(t * 71) * quake), Math.round(Math.sin(t * 53 + 1) * quake));
    if (p.roar > 0.3) for (let i = 0; i < 4; i++) {       /* the roar, rolling out in broken rings */
      const k = ((t - ROAR) * 1.5 + i / 4) % 1, r = (50 + k * 330) * u;
      g.strokeStyle = GHOST; g.lineWidth = (1 - k) * 7 * u; g.beginPath();
      for (let a = 0; a <= 60; a++) { const th = a / 60 * 6.2832, q = r * (1 + 0.06 * Math.sin(th * 9 + i * 2 + t * 20)); g.lineTo(p.x + Math.cos(th) * q, p.y - 50 * u + Math.sin(th) * q * 0.8); }
      g.stroke();
    }
    if (t > MORPH) for (let i = 3; i > 0; i--) {           /* afterimages, as it has in its own game */
      const q = poseAt(t - i * 0.055, W, H, half);
      if (t > WHIRL || p.roar > 0) { q.x += Math.sin(t * 2.2) * i * 5 * u; figure(g, q, GHOST, null); } else if (i === 1) { q.x += 7 * u; figure(g, q, GHOST, null); }
    }
    figure(g, p, BODY, LINE, 1.3 * u);
    const c = seg(t, GRIP + 0.1, RIP);
    if (c > 0) {                                           /* the glass goes round the claws, then all the way down the seam */
      g.strokeStyle = LINE; g.lineJoin = 'bevel';
      const hx = W / 2, hy = p.y - 24 * u;
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * 6.283 + rnd(i) * 0.4, len = (130 + rnd(i + 20) * 190) * u * out(clamp(c * 1.6));
        g.lineWidth = (i % 3 ? 1 : 2) * u; g.beginPath();      /* from outside the claws: they have to stay readable */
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
      paint(g, [star.map((p) => [cx + (p[0] - cx) * 0.78, cy + (p[1] - cy) * 0.78])], V2, null, 0);
      const q = poseAt(ROAR - 0.1, W, H, 60); q.x = cx; q.y = cy + 30 * s * u; q.s = 0.85 * s * u;
      figure(g, q, INK, BONE, 1);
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
  const CUES: [number, string, number][] = [[0, 'polt/flood', 0.8], [MELT, 'scal/dash-wind', 0.7], [ARMS, 'polt/claw-wind', 0.9], [ARMS + 0.05, 'polt/claw-swing', 0.8], [MORPH, 'scal/darken', 0.8],
    [ROAR, 'polt/roar', 1], [WHIRL, 'scal/dash-go-1', 0.8], [GRIP - 0.3, 'polt/claw-sweep', 0.9], [GRIP + 0.1, 'polt/crumble', 1], [RIP, 'exo/twins-shatter', 1], [RIP, 'scal/break', 0.8],
    [RIP + 0.1, 'polt/fall', 0.7]];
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
    const act = q.act = { melt: 0, yaw: 0, lift: 0, size: 1, dark: 0, fig: null as any, rip: -1, ink: 1, bg: 0, tear: (y: number) => tear(y * H, H) * (H / 360) / W };
    let t = 0, last = performance.now(), cue = 0, entered = false, dropped = 0, landed = 0, half = 0, over = false;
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
        if (!half) half = q.half() / cell;
        act.fig = fig; act.bg = seg(t, ARMS, ARMS + 0.6); act.ink = mix(1, 0.3, ease(seg(t, MORPH + 0.1, ROAR))); drawAct(g, W, H, t, half, calm); q.paint();
        /* the room is built while the picture is held still: the hitch has nothing to show in */
        if (t > GRIP + 0.3 && !entered) { entered = true; view.hidden = false; v.fillStyle = INK; v.fillRect(0, 0, W, H); enter(); last = performance.now(); }
      } else {
        if (!entered) { entered = true; view.hidden = false; enter(); last = performance.now(); }
        act.fig = fig; act.bg = 1;
        if (act.rip < 0) { half = half || q.half() / cell; drawAct(g, W, H, RIP - 0.01, half, true); q.paint(); }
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
