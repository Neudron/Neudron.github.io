/* crack-duel.js: the corner fights back.
   ───────────────────────────────────────────────────────────────────
   One rule: it is only open while it is busy. Three rounds, one per stab:
     1  it breathes. Stab while it gapes.
     2  it lashes out along a thin line. Step off the line, stab the gap.
     3  three lashes, then it gapes, and it is a trap: a claw takes the blade.
        Yank it back three times and the corner tears wide open.
   Nothing is ever lost: a hit knocks the sword away and it comes back by
   itself, and after two misses in a round it stays open until it is stabbed.

   sans.ts moves the sword and asks: strike() when it is let go over the
   corner, step() every frame, hold() where the corner has it. The round is
   NEU.crack.clicks, so there is nothing of its own to save. Shares are of
   the window's height. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const INK = '#08080B', BONE = '#EDE7DE', VIOLET = '#B892FF', DEEP = '#6648AD';
  const PAL = [INK, BONE, VIOLET, DEEP].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const NEAR = 0.5;                                     /* further off than this it sleeps */
  const EARLY = 80, LATE = 120;                         /* ms of grace on either side of an opening */
  const LASH = 0.065;                                   /* half the spike and the sword's core */
  const TELLS = [[], [820, 640], [760, 660, 600]];
  const CUE = ['it is breathing. stab it while it gapes.', 'it lashes along the line. step off it, then stab.', 'it wants the sword. dodge, then go in.'];

  type Phase = 'sleep' | 'guard' | 'swell' | 'open' | 'clench' | 'tell' | 'lash' | 'gap' | 'caught' | 'tug' | 'free' | 'final' | 'knocked';
  let phase: Phase = 'sleep', t = 0, span = 0, round = -1, lash = 0, misses = 0, total = 0, slips = 0, gape = 0, lastOpen = 1e9;
  let wound: any = null, H = 720, line: any = null, hit = false, knock: any = null, hand = { x: 0, y: 0 }, far = 0, pulled = 0, wait = 0, cue = '';
  let cv: HTMLCanvasElement | null = null, g: any = null, drawn = false;

  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const calm = () => !!(NEU.motion && NEU.motion.reduced());
  const mercy = () => misses >= 2 || total >= 4;
  const sound = (n: string, v: number) => { const A = NEU.crackCine && NEU.crackCine.art; if (A) A.sound(n, v / 0.7); };
  const say = (s: string) => { if (s !== cue) { cue = s; if (NEU.crack.cue) NEU.crack.cue(s); } };
  const dist = (p: any) => Math.hypot(p.x - wound.x, p.y - wound.y);

  function go(p: Phase, ms = Infinity) {
    phase = p; t = 0; span = ms;
    if (p === 'open' || p === 'final') sound('polt/pop', 0.8);
    if (p === 'swell') sound('scal/eye-open', 0.5);
    if (p === 'tell') {
      const a = dist(hand) > 0.02 * H ? Math.atan2(hand.y - wound.y, hand.x - wound.x) : Math.PI / 4;
      line = { a, len: Math.max(0.3 * H, dist(hand) + 0.1 * H) }; hit = false;
      sound('polt/claw-wind', 0.9);
    }
    if (p === 'lash') sound('exo/thanatos-whip', 0.3);
  }
  const tell = () => go('tell', TELLS[round][Math.min(lash, TELLS[round].length - 1)] * (calm() ? 1.5 : 1) * (misses ? 1.25 : 1));
  function miss() { misses++; total++; }
  function open() { lastOpen = 1e9; if (mercy()) say('it is worn out. stab it.'); go('open', mercy() ? Infinity : round ? 1000 : 800); }

  /* what comes after the phase that just ran out */
  function next() {
    if (phase === 'guard' || phase === 'clench') { if (mercy()) open(); else if (round) tell(); else go('swell', 700); }
    else if (phase === 'swell') open();
    else if (phase === 'open') { lastOpen = 0; miss(); lash = Math.max(0, TELLS[round].length - 1); go('clench', 500); }
    else if (phase === 'tell') go('lash', 270);
    else if (phase === 'lash') { if (!hit && near(hand) < 0.12 * H) sound('scal/graze', 0.9); go('gap', 260); if (NEU.cubeCrack.drip) NEU.cubeCrack.drip(2); }
    else if (phase === 'gap') { lash++; if (mercy() || lash >= TELLS[round].length) open(); else tell(); }
    else if (phase === 'caught') { far = dist(hand); pulled = 0; wait = 0; say('it has the blade. yank it back!'); go('tug', 1800); }
    else if (phase === 'tug') loose();
    else if (phase === 'free') { say('torn wide open. finish it.'); go('final'); }
    else if (phase === 'knocked') { if (mercy()) open(); else tell(); }
  }
  /* how far a point is from the spike, as far as it has come out */
  function near(p: any) {
    const L = line.len * (calm() ? 1 : clamp(t / 110)), c = Math.cos(line.a), s = Math.sin(line.a), x = p.x - wound.x, y = p.y - wound.y, k = clamp(x * c + y * s, 0, L);
    return Math.hypot(x - c * k, y - s * k);
  }
  function loose() {
    sound('exo/ares-unsheathe', 0.7); if (NEU.juice) NEU.juice.hit('medium'); if (NEU.cubeCrack.drip) NEU.cubeCrack.drip(8);
    go('free', 250);
  }
  /* one finger of the claw lets go */
  function slip() {
    if (phase !== 'tug' || t < wait) return;
    slips++; wait = t + 130; pulled = 0;
    sound('exo/kit-snap', 0.35); if (NEU.juice) NEU.juice.hit('small'); if (NEU.cubeCrack.drip) NEU.cubeCrack.drip(3);
    if (slips >= 3) loose();
  }

  /* dt in s; at = the sword, aim = the hand that leads it, both in page px */
  function step(dt: number, at: any, aim: any) {
    const C = NEU.crack, c = NEU.cubeCrack.pos();
    H = innerHeight;
    if (!C || C.opened || !c || c.y < 0 || c.y > H) { sleep(); return; }
    wound = c; hand = at;
    if (round !== C.clicks) { round = Math.min(2, C.clicks); lash = misses = slips = 0; lastOpen = 1e9; phase = 'sleep'; }
    if (phase === 'sleep') { if (dist(at) < NEAR * H || !at.free) go('guard', round ? 1400 : 1100); say(CUE[round]); }
    else if (/guard|swell|open|clench/.test(phase) && dist(at) > NEAR * H * 1.15) go('sleep');
    t += dt * 1000; lastOpen += dt * 1000;
    if (phase === 'lash' && !hit && near(at) < LASH * H) {
      hit = true; miss(); knock = { x: at.x, y: at.y };
      sound('polt/bat', 0.7); if (NEU.juice) NEU.juice.hit('medium');
      go('knocked', 1200);
    }
    if (phase === 'tug') {                              /* only outward travel counts, and it leaks away: a yank, not a drag */
      const d = Math.hypot(aim.x - wound.x, aim.y - wound.y);
      pulled = (pulled + Math.max(0, d - far)) * Math.exp(-2.2 * dt); far = d;
      if (pulled > 0.1 * H) slip();
    }
    if (t >= span) next();
    const want = phase === 'open' || phase === 'caught' || phase === 'tug' ? 1 : phase === 'free' || phase === 'final' ? 1.35 : phase === 'swell' ? 0.33 : phase === 'lash' || phase === 'gap' ? 0.4 : 0.06;
    gape += (want - gape) * (calm() ? 1 : 1 - Math.exp(-dt * 24));
    draw();
  }
  function sleep() {
    if (phase !== 'sleep') phase = 'sleep';
    gape = 0; cue = '';
    if (drawn && g && cv) { g.clearRect(0, 0, cv.width, cv.height); drawn = false; }
  }

  /* the sword is let go over the corner: 'hit' is a stab, 'caught' the trap, 'no' a clang; null = it was not listening */
  function strike() {
    if (round < 0 || phase === 'sleep') { misses = total = 0; return 'no'; }
    if (/caught|tug|free|knocked/.test(phase)) return null;
    const good = phase === 'open' || phase === 'final' || (phase === 'swell' && span - t < EARLY) || (phase === 'clench' && lastOpen < LATE);
    if (good && round === 2 && phase !== 'final') { slips = 0; sound('polt/stick', 0.8); go('caught', 570); return 'caught'; }
    if (good) { sound(['polt/cut', 'scal/rend-cut', 'giga-hit'][round], [0.9, 0.7, 0.9][round]); return 'hit'; }
    if (phase === 'clench') return null;                /* already shut for this beat: a mash is one miss */
    sound('scal/shield-hit-' + (1 + total % 3), 0.8); miss();
    if (phase !== 'tell' && phase !== 'lash') go('clench', 500);
    return 'no';
  }

  /* where the corner has the sword: { deep } in the wound, { x, y } knocked off, null = it is back in the hand */
  function hold() {
    if (phase === 'caught') return { deep: 0.3 - 0.06 * clamp(t / 170), shake: 0 };
    if (phase === 'tug') return { deep: 0.24 - 0.07 * slips - 0.05 * clamp(pulled / (0.1 * H)), shake: calm() ? 0 : 1 };
    if (phase === 'knocked') {
      if (t > 800) return null;
      const k = calm() ? 1 : clamp(t / 500), e = 1 - Math.pow(1 - k, 2), to = { x: wound.x - 0.3 * H, y: wound.y - 0.3 * H };
      return { x: mix(knock.x, to.x, e), y: mix(knock.y, to.y, e) - Math.sin(k * Math.PI) * 0.16 * H + (k >= 1 && !calm() ? Math.sin(t * 0.09) * 4 * clamp((800 - t) / 300) : 0) };
    }
    return null;
  }

  /* ── the picture: small pixels over the cube, four flat colours ── */
  function draw() {
    const A = NEU.crackCine && NEU.crackCine.art;
    if (!A) return;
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
    /* the split, across the blade's way in */
    const lens = (len: number, wide: number) => { const o: number[][] = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, l = Math.cos(a) * len, w = Math.sin(a) * Math.abs(Math.sin(a)) * wide * (i % 2 ? 0.86 : 1); o.push([x + (l + w) * 0.7071, y + (-l + w) * 0.7071]); } return o; };
    const len = mix(0.06, 0.075, clamp(gape)) * h * Math.max(1, gape * 0.9), wide = gape * 0.05 * h + 0.005 * h;
    A.paint(g, [lens(len, wide)], INK, BONE, 1.6 * u);
    if (gape > 0.2) { const k = still ? 0.6 : 0.6 + 0.06 * Math.sin(performance.now() / 60); A.paint(g, [lens(len * k, wide * k)], DEEP, null, 0); A.paint(g, [lens(len * k * 0.55, wide * k * 0.5)], phase === 'open' || phase === 'final' ? BONE : VIOLET, null, 0); }

    if (line && (phase === 'tell' || phase === 'lash' || phase === 'gap')) {
      const c = Math.cos(line.a), s = Math.sin(line.a), L = line.len / cell, at = (d: number, off = 0, w = 0) => [x + c * d - s * off, y + s * d + c * off, w];
      if (phase === 'tell') {
        const k = clamp(t / 160), last = span - t < 160;
        A.paint(g, [A.limb([at(0, 0, last ? 2 * u : 1 * u), at(L * k, 0, last ? 1.6 * u : 0.8 * u)])], last ? BONE : VIOLET, null, 0);
        if (!last) for (let d = (still ? 0 : (t / 30) % 14) * u; d < L * k; d += 14 * u) A.paint(g, [A.limb([at(d, 0, 1.5 * u), at(Math.min(L, d + 6 * u), 0, 1.5 * u)])], BONE, null, 0);
      } else {
        const k = phase === 'lash' ? (still ? 1 : clamp(t / 110)) : 1 - clamp(t / 260), droop = phase === 'gap' ? (1 - k) * 26 * u : 0, E = L * k, w = 0.035 * h;
        const body = [at(0, 0, w * 0.7), at(E * 0.3, droop * 0.3, w), at(E * 0.72, droop * 0.7, w * 0.62), at(E, droop, 0.2)], barbs = [0.38, 0.56, 0.72].map((b, i) => { const q = i % 2 ? 1 : -1; return A.limb([at(E * b, q * w * 0.4 + droop * b, w * 0.45), at(E * b - 12 * u * k, q * w * 1.9 + droop * b, 0.2)]); });
        A.paint(g, barbs.concat([A.limb(body)]), INK, BONE, 1.6 * u);
        A.paint(g, [A.limb([at(E * 0.06, droop * 0.1, w * 0.12), at(E * 0.5, droop * 0.5, w * 0.24), at(E * 0.85, droop * 0.85, 0.1)])], DEEP, null, 0);
      }
    }
    if (phase === 'caught' || phase === 'tug' || phase === 'free') {        /* the claw, out of the split and shut on the blade */
      const out = phase === 'caught' ? clamp(t / 170) : phase === 'free' ? 1 - clamp(t / 250) : 1, strain = phase === 'tug' ? clamp(pulled / (0.1 * H)) : 0;
      const z = 1.5 * u * (0.4 + 0.6 * out), reach = (phase === 'tug' ? 10 + slips * 5 + strain * 6 : 10 * out) * u, j = phase === 'tug' && !still ? Math.sin(t * 0.08) * u : 0, hx = x + reach * 0.7071 + j, hy = y + reach * 0.7071 - j;
      const curl = phase === 'free' ? 0 : mix(0, 1.15 - slips * 0.24 - strain * 0.1, clamp((t - 60) / 110 + (phase === 'tug' ? 1 : 0)));
      if (out > 0.02) {
        A.paint(g, [A.limb([[x - 14 * u, y - 14 * u, 13 * u * out], [x, y, 10 * u * out], [hx, hy, 9 * u * out]])], INK, BONE, 1.6 * u);
        A.hand(g, hx, hy, Math.PI / 4, z, curl, 1, 0);
      }
    }
    if (cv) cv.classList.toggle('is-over', phase === 'caught' || phase === 'tug');
    /* hard edges: every pixel is one of the four colours or nothing */
    const R = Math.ceil(Math.max(0.32 * h, line ? line.len / cell + 20 * u : 0)), x0 = Math.max(0, Math.floor(x - R)), y0 = Math.max(0, Math.floor(y - R)), w = Math.min(W, Math.ceil(x + R)) - x0, n = Math.min(h, Math.ceil(y + R)) - y0;
    if (w < 1 || n < 1) return;
    const im = g.getImageData(x0, y0, w, n), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
      let b = 0, best = 1e9;
      for (let p = 0; p < 4; p++) { const q = PAL[p], e = Math.abs(d[i] - q[0]) + Math.abs(d[i + 1] - q[1]) + Math.abs(d[i + 2] - q[2]); if (e < best) { best = e; b = p; } }
      d[i] = PAL[b][0]; d[i + 1] = PAL[b][1]; d[i + 2] = PAL[b][2]; d[i + 3] = 255;
    }
    g.putImageData(im, x0, y0);
  }

  NEU.crackDuel = {
    step, sleep, strike, hold, slip,
    get phase() { return phase; },
    get isOpen() { return phase === 'open' || phase === 'final'; },
    get isTell() { return phase === 'tell'; },
    get isNear() { return phase !== 'sleep'; },
    /* the line it is about to lash along, for whoever has to step off it: the way across it */
    get across() { return line && (phase === 'tell' || phase === 'lash') ? [-Math.sin(line.a), Math.cos(line.a)] : null; },
    get wound() { return wound; }
  };
})();
