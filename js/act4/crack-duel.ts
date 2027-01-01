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
   Throw then, and land it on the corner. It shies away from a blade held close.

   It hits back (strike): a claw comes down where you hold the sword, or the
   corner spits chrome at you, or both hands clap shut on it, or the whole cube
   rams the place you are in (MOVES, in turn). Get out of the way: every blow and every throw it
   has to dodge wears it down, until the claw stays stuck in the screen. Get hit
   and the sword flies out of your hand. TIRES misses and hits in a round and it
   slows down and stops hitting.

   Click / press Enter during the glowing return window to volley it
   right back. Miss a volley and it returns safely to your hand. */
(function () {
  'use strict';
  const NEU: any = window.NEU = window.NEU || {};
  const INK = '#08080B', BONE = '#EDE7DE', VIOLET = '#B892FF', DEEP = '#6648AD', DUSK = '#3A2B60';
  const PAL = [INK, BONE, VIOLET, DEEP, DUSK].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));

  type ParryKind = 'right-swat' | 'left-swat' | 'double-shove' | 'cube-spin' | 'claw-flick';
  type Phase = 'sleep' | 'idle' | 'fly' | 'parry' | 'return' | 'volley' | 'stun' | 'miss' | 'flung';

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
  const DODGES = [2, 3, 4], BREATH = [1900, 1500, 1200], WINDOW = [560, 440, 340], BACK = [760, 670, 590], TIRES = 6;      /* ms; TIRES: misses and hits taken in a round before it slows down */
  const WIND = [780, 660, 560], STUCK = [1150, 950, 800], REST = [1900, 1500, 1100], LOCK = 0.55, HURT = 62;      /* its own attacks: ms; LOCK: when in the wind-up the claw stops following you; HURT: px at 720 */
  const TAUNT = ['too slow! it slipped right out.', 'missed again! it is having fun.', 'nothing but air! it shakes with laughter.'];
  let dodges = 1, breath = 0, clock = 0, dartIn = 0, dartX = 0, dartY = 0, away: any = null, slipped = false, locked = 0, fury = 0;
  /* the claw: wind, strike, stuck, back. the chrome: spit */
  type Move = 'claw' | 'clap' | 'ram' | 'spit';
  const MOVES: Move[][] = [['claw', 'clap'], ['ram', 'spit', 'claw', 'clap'], ['clap', 'ram', 'claw', 'spit']];
  const CALL: Record<Move, string> = { claw: 'its claw is up. get out of the way!', clap: 'both hands! get out from between them!', ram: 'it is going to ram you. get out of the box!', spit: 'it is going to spit. move!' };
  const SLOW: Record<Move, number> = { claw: 1, clap: 1.1, ram: 1.5, spit: 1 }, BLOW: Record<Move, number> = { claw: 110, clap: 110, ram: 210, spit: 0 };      /* a longer warning for the bigger ones; ms from the wind-up to the blow */
  let atk: { kind: Move; st: string; t: number; x: number; y: number; side: number; left: number; clean: boolean } | null = null, atkIn = 2200, turnN = 0, off = [0, 0];
  let drops: { x: number; y: number; vx: number; vy: number }[] = [];
  const mercy = () => calm() || misses >= TIRES;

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
    if (phase === 'idle' && breath > 0) { breath -= ms; if (breath <= 0) { dodges = Math.max(1, dodges); dart(150); } }
    if (atk && atk.st !== 'back' && atk.st !== 'spit') {      /* it leans in after you, so the arm stays short; then hauls at its stuck claw */
      const b = Q.box(), hx = b.x - off[0], hy = b.y - off[1], dx = atk.x - hx, dy = atk.y - hy, pull = atk.st === 'stuck' && breath > 0 ? Math.sin(atk.t * 0.045) * 9 * s : 0, side = Math.max(0, innerWidth / 2 - 240 * s), d = Math.hypot(dx, dy) || 1, l = Math.max(0, d - b.half - 130 * s) / d, tug = atk.st === 'stuck' ? Math.sin(atk.t * 0.045) * 9 * s : 0;
      if (atk.kind === 'ram') {                        /* it backs off and trembles, then it is there */
        const p = slam(), w = clamp(atk.t / windMs()), q = Math.hypot(p.x - hx, p.y - hy) || 1, j = Math.sin(atk.t * 0.08) * 6 * s * w;
        off = (atk.st === 'wind' ? Q.float(-(p.x - hx) / q * 70 * s * w + j, -(p.y - hy) / q * 40 * s * w, 12) : Q.float(p.x - hx + pull, p.y - hy, 26)) || off;
        return;
      }
      if (atk.kind === 'clap') { off = Q.float(clamp(dx, -side, side), clamp(dy - 20 * s, -0.12 * H, 0.14 * H) + pull * 0.5, 13) || off; return; }      /* right behind what it wants to catch */
      off = Q.float(clamp(dx * l, -side, side) - atk.side * tug, clamp(dy * l, -0.12 * H, 0.16 * H), 13) || off;
      return;
    }
    const tired = breath > 0 || mercy(), k = tired ? 0.3 : 1;
    clock += ms / 1000 * (tired ? 1.1 : 2.2 + r * 0.6);
    if (!tired && (dartIn -= ms) <= 0) { dartIn = [1100, 800, 560][r] * (0.6 + Math.random() * 0.8); dart([170, 220, 260][r]); }
    if (!tired && phase === 'idle' && dartIn < 700 && Math.hypot(pos.x - wound.x, pos.y - wound.y) < 105 * s) { dartIn = 1000; dart([170, 220, 260][r]); }      /* a blade that close: gone */
    if (tired) { dartX *= 0.95; dartY *= 0.95; }
    const shake = fury > 0 ? Math.sin(fury * 0.05) * 26 * s : 0, pant = breath > 0 ? Math.sin(clock * 9) * 7 * s : 0;
    const room = Math.max(0, innerWidth / 2 - 240 * s);      /* never off the side of a narrow window */
    off = Q.float(clamp(dartX + Math.sin(clock) * 52 * s * k + shake, -room, room), dartY + Math.sin(clock * 2) * 26 * s * k + pant, 12 + r * 2) || off;
  }

  /* ── it hits back ── */
  const REACH = 330;
  function strike() {
    const b = NEU.cubeCrack.box(), far = Math.hypot(pos.x - b.x, pos.y - b.y) > b.half + REACH * H / 720, r = clamp(round, 0, 2);
    let k = MOVES[r][turnN++ % MOVES[r].length];
    atk = { kind: k, st: 'wind', t: 0, x: pos.x, y: pos.y, side: pos.x < b.x ? -1 : 1, left: 1, clean: true };
    if (k === 'ram' ? !struck() : k === 'claw' && far) { k = atk.kind = 'spit'; }      /* out of reach there is only chrome */
    if (k === 'spit') { atk.st = 'spit'; atk.left = r + 1; } else if (k === 'claw' && r === 2) atk.left = 2;
    sound(k === 'spit' || k === 'ram' ? 'scal/dash-wind' : 'polt/claw-wind', 0.9);
    say(CALL[k]);
  }
  const windMs = () => WIND[clamp(round, 0, 2)] * SLOW[atk!.kind] * (atk!.clean ? 1 : 0.72);
  /* is the sword where the blow lands */
  function struck() {
    const p = slam(), s = H / 720, dx = Math.abs(pos.x - p.x), dy = Math.abs(pos.y - p.y), half = NEU.cubeCrack.box().half;
    return atk!.kind === 'ram' ? Math.max(dx, dy) < half * 0.95 : atk!.kind === 'clap' ? dx < 100 * s && dy < 66 * s : Math.hypot(dx, dy) < HURT * s;
  }
  /* a throw it slipped or a blow you got away from: each wears it down, and at the last one it cannot dodge */
  function wear(open: string, more: string, ms: number) {
    atkIn = REST[clamp(round, 0, 2)];
    if (--dodges > 0) { say(more); return; }
    breath = ms; say(open);
  }
  function hurt(dx: number, dy: number) {
    const d = Math.hypot(dx, dy) || 1, s = H / 720;
    misses++; dodges = Math.min(DODGES[clamp(round, 0, 2)], dodges + 1); breath = 0; atkIn = REST[clamp(round, 0, 2)];
    from = { x: pos.x, y: pos.y }; to = { x: clamp(pos.x + dx / d * 260 * s, 60, innerWidth - 60), y: clamp(pos.y + dy / d * 200 * s, 70, H - 70) };
    trailPts = []; drops = []; fury = 700;
    sound('polt/bat', 1); sound('scal/shield-hit-1', 0.7);
    if (NEU.juice) NEU.juice.hit('large');
    say(misses >= TIRES ? 'it is wearing itself out. now throw!' : 'it knocked the sword out of your hand!');
    go('flung', 560);
  }
  function stepAtk(ms: number) {
    const r = clamp(round, 0, 2), s = H / 720;
    if (!atk) {
      if (phase === 'idle' && breath <= 0 && !mercy() && (atkIn -= ms) <= 0) strike();
      return;
    }
    atk.t += ms;
    if (phase === 'parry' || phase === 'stun' || mercy()) { if (atk.st !== 'back') { atk.st = 'back'; atk.t = 0; } drops = []; }
    if (atk.st === 'spit') {
      if (atk.left > 0 && atk.t > 460) {
        const a = Math.atan2(pos.y - wound.y, pos.x - wound.x), n = 3 + 2 * (atk.left % 2), v = (500 + r * 70) * s;
        for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * 0.3; drops.push({ x: wound.x, y: wound.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v }); }
        atk.left--; atk.t = 60;
        if (NEU.cubeCrack.shove) NEU.cubeCrack.shove(Math.cos(a) * -4, Math.sin(a) * -3, 0.8);
        NEU.cubeCrack.drip(5); sound('polt/claw-swing', 0.6); sound('scal/graze', 0.5);
      }
      for (const d of drops) {
        d.x += d.vx * ms / 1000; d.y += d.vy * ms / 1000;
        if (phase === 'idle' && Math.hypot(d.x - pos.x, d.y - pos.y) < 30 * s) { atk = null; hurt(d.vx, d.vy); return; }
      }
      drops = drops.filter((d) => d.x > -40 && d.x < innerWidth + 40 && d.y > -40 && d.y < H + 40 && Math.hypot(d.x - wound.x, d.y - wound.y) < 620 * s);
      if (!atk.left && !drops.length) { atk = null; if (phase === 'idle') wear('it spat itself dry. throw!', 'it is running out of spit. keep at it!', STUCK[r]); }
    } else if (atk.st === 'wind') {
      const span0 = windMs();
      if (atk.t < span0 * LOCK) {                      /* follows you, then commits */
        const f = 1 - Math.exp(-ms * 0.03), b = NEU.cubeCrack.box(); atk.x = mix(atk.x, pos.x, f); atk.y = mix(atk.y, pos.y, f);
        if (Math.abs(atk.x - b.x) > b.half * 0.5) atk.side = atk.x < b.x ? -1 : 1;
      }
      if (atk.t >= span0) { atk.st = 'strike'; atk.t = 0; sound(atk.kind === 'ram' ? 'scal/dash-go-1' : 'polt/claw-swing', 1); }
    } else if (atk.st === 'strike') {
      if (atk.t < BLOW[atk.kind]) return;
      const p = slam(), b = NEU.cubeCrack.box(), hitHim = phase === 'idle' && struck();
      sound('polt/boom', atk.kind === 'claw' ? 0.6 : 0.9); if (atk.kind === 'clap') sound('exo/twins-clash', 0.3);
      if (NEU.juice) NEU.juice.hit(atk.kind === 'ram' ? 'large' : 'medium');
      if (atk.kind === 'ram') { NEU.cubeCrack.shove(0, 0, 1); NEU.cubeCrack.drip(10); }
      if (hitHim) { const k = atk.kind; atk.st = 'back'; atk.t = 0; hurt(pos.x - b.x, k === 'ram' ? pos.y - b.y : k === 'clap' ? -200 : pos.y - p.y - 40); return; }
      if (--atk.left > 0) { atk.st = 'wind'; atk.t = 0; atk.clean = false; say('again! keep moving!'); return; }
      atk.st = 'stuck'; atk.t = 0; wear(atk.kind === 'ram' ? 'it knocked itself silly. throw!' : atk.kind === 'clap' ? 'its hands are stuck together. throw!' : 'its claw is stuck in the screen. throw!',
        atk.kind === 'ram' ? 'it hit nothing but air. it is getting tired!' : atk.kind === 'clap' ? 'it caught nothing. it is getting tired!' : 'it tore its claw loose. it is getting tired!', STUCK[r]);
    } else if (atk.st === 'stuck') {
      if (atk.t >= (breath > 0 ? STUCK[r] : 320) || phase === 'fly') { atk.st = 'back'; atk.t = 0; }
    } else if (atk.t >= 300) atk = null;
  }
  /* where the claw lands: the mark, or as near to it as the arm reaches */
  function slam() {
    if (atk!.kind === 'clap') return { x: atk!.x, y: atk!.y };
    if (atk!.kind === 'ram') { const b = NEU.cubeCrack.box(), hx = b.x - off[0], hy = b.y - off[1], side = Math.max(0, innerWidth / 2 - 240 * H / 720); return { x: hx + clamp(atk!.x - hx, -side, side), y: hy + clamp(atk!.y - hy, -0.1 * H, 0.14 * H) }; }
    const b = NEU.cubeCrack.box(), dx = atk!.x - b.x, dy = atk!.y - b.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, (b.half + REACH * H / 720) / d);
    return { x: b.x + dx * k, y: b.y + dy * k };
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
    return Math.max(1, base - Math.max(0, misses - 2));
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

    if (phase === 'fly' || phase === 'parry' || phase === 'stun' || phase === 'miss' || phase === 'flung') return 'busy';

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

    if (atk && atk.st !== 'stuck' && atk.st !== 'back') return 'busy';      /* dodge first */
    /* Fresh throw from hand */
    rally = 0;
    from = { x: sx, y: sy };
    to = { x: c.x, y: c.y };
    /* off the corner it flies where it was sent; on it, the cube may still slip away */
    away = tx != null && Math.hypot(tx - c.x, ty! - c.y) > c.r ? { x: tx, y: ty, off: true } : !mercy() && breath <= 0 && dodges > 0 ? { x: c.x, y: c.y, off: false } : null;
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
      const wide = away.off;
      to = { x: away.x, y: away.y }; away = null; trailPts = [];
      sound('scal/graze', 0.9);
      if (wide) { misses++; say(misses >= TIRES ? 'it is getting sloppy. aim for the bleeding corner.' : 'wide! hit the bleeding corner, not the glass.'); }
      else {
        wear('it is out of breath. now!', TAUNT[(DODGES[clamp(round, 0, 2)] - dodges + 1) % 3], BREATH[clamp(round, 0, 2)]);
        atkIn = 140;                                   /* and it answers at once */
      }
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
    if (round !== C.clicks) { round = Math.min(2, C.clicks); stepIdx = 0; misses = 0; rally = 0; trailPts = []; parryClock = 999; dodges = DODGES[round]; breath = 0; away = null; atk = null; drops = []; atkIn = round ? 1300 : 2200; turnN = 0; fury = round && !calm() ? 900 : 0; go('idle'); }
    if (phase === 'sleep') { go('idle'); say(IDLE_CUE[round]); }

    /* Respect hit-stop so the impact frame holds cleanly without jumping */
    const stepMs = (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) ? dt * 150 : dt * 1000;
    t += stepMs; locked -= stepMs; if (phase === 'idle') pos = { x: at.x, y: at.y }; stepAtk(stepMs); move(stepMs);
    if (parryClock < parryDur) parryClock += stepMs;

    if (phase === 'idle') {
      pos = { x: at.x, y: at.y };
      if (!atk) say(breath > 0 ? 'now! throw!' : IDLE_CUE[round]);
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
        const retMs = Math.max(580, (calm() ? 940 : mercy() ? 760 : BACK[clamp(round, 0, 2)]) - rally * 45);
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
    } else if (phase === 'flung') {                    /* out of your hand, end over end */
      const k = out3(t / span);
      pos = { x: mix(from.x, to.x, k), y: mix(from.y, to.y, k) - Math.sin(k * Math.PI) * H * 0.07 };
      trailPts.push({ x: pos.x, y: pos.y }); if (trailPts.length > 8) trailPts.shift();
      spin += stepMs * 1.5 * (1 - k * 0.7);
      if (t >= span) { trailPts = []; go('miss', 420); }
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
    if (phase !== 'sleep') { phase = 'sleep'; dartX = dartY = 0; away = null; atk = null; drops = []; if (NEU.cubeCrack && NEU.cubeCrack.float) NEU.cubeCrack.float(0, 0); }
    pendingHit = false; cue = ''; trailPts = []; parryClock = 999;
    if (drawn && g && cv) { g.clearRect(0, 0, cv.width, cv.height); drawn = false; }
  }

  function hold() {
    if (phase === 'fly' || phase === 'parry' || phase === 'return' || phase === 'volley' || phase === 'miss' || phase === 'flung') {
      return { x: pos.x, y: pos.y, spin, trail: phase === 'fly' || phase === 'return' || phase === 'flung' ? 0.9 : 0.35 };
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

  /* The liquid it comes out of: a wet swell over the shoulder, running up the arm in tongues */
  function drawCuff(A: any, x: number, y: number, a: number, r: number, k: number) {
    const c = Math.cos(a), s = Math.sin(a), now = calm() ? 0 : performance.now() / 260, R = r * 1.42 * k, put = (l: number, w: number) => [x + c * l - s * w, y + s * l + c * w];
    const blob = (m: number, dx: number) => {
      const o: number[][] = [];
      for (let i = 0; i < 28; i++) {
        const v = i / 28 * 6.2832, f = Math.max(0, Math.cos(v)), tongue = f * (0.28 + 0.4 * Math.max(0, Math.sin(v * 5 + 0.9)) * (0.8 + 0.2 * Math.sin(now + i)));
        const p = put(Math.cos(v) * R * m * (0.8 + tongue), Math.sin(v) * R * m);
        o.push([p[0] + dx * R, p[1] + dx * R]);
      }
      return o;
    };
    A.paint(g, [blob(1, 0)], DEEP, INK, 1.6);
    A.paint(g, [blob(0.84, 0.13)], DUSK, null, 0);                                  /* turned from the light */
    A.paint(g, [blob(0.56, 0.3)], INK, null, 0);
    const arc = (r0: number, w: number, a0: number, a1: number) => { const o: number[][] = []; for (let i = 0; i <= 8; i++) { const v = a0 + (a1 - a0) * i / 8; o.push([x + Math.cos(v) * R * r0, y + Math.sin(v) * R * r0, Math.sin(Math.PI * (0.05 + 0.9 * i / 8)) * w * R]); } return A.limb(o); };
    A.paint(g, [arc(0.7, 0.12, 3.0, 4.9)], VIOLET, null, 0);
    A.paint(g, [arc(0.72, 0.055, 3.5, 4.3)], BONE, null, 0);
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

  /* where the cube will be: four corners of a box that close in and turn white once it has chosen */
  function drawRam(A: any, cell: number, u: number) {
    const a = atk!, p = slam(), half = NEU.cubeCrack.box().half / cell, x = p.x / cell, y = p.y / cell, wk = a.st === 'wind' ? clamp(a.t / windMs()) : 1, set = wk > LOCK;
    if (a.st === 'wind') {
      const R = half * (set ? 0.98 : mix(1.25, 1.02, wk / LOCK)), l = (set ? 46 : 32) * u, w = (set ? 4.2 : 3) * u, blink = set && Math.floor(a.t / 70) % 2;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const cx = x + sx * R, cy = y + sy * R;
        A.paint(g, [[[cx + sx * w, cy + sy * w], [cx - sx * l, cy + sy * w], [cx - sx * (l + w * 2), cy], [cx, cy], [cx, cy - sy * (l + w * 2)], [cx + sx * w, cy - sy * l]]], set && !blink ? BONE : VIOLET, INK, 1.3 * u);
      }
      return;
    }
    if (a.st === 'back') return;
    const t = a.st === 'strike' ? 0 : a.t, now = NEU.cubeCrack.box(), vx = p.x - (now.x - off[0]), vy = p.y - (now.y - off[1]), v = Math.hypot(vx, vy) || 1, dx = vx / v, dy = vy / v;
    if (t < 110) for (let i = 0; i < 9; i++) {         /* the air it tore through */
      const o = (i - 4) * half * 0.24, q = (0.75 + (i * 53 % 10) * 0.06) * half, l = (1.0 + (i * 37 % 10) * 0.09) * half * (1 - t / 110), bx = now.x / cell - dx * q - dy * o, by = now.y / cell - dy * q + dx * o;
      A.paint(g, [A.limb([[bx, by, (i % 2 ? 1.6 : 3) * u], [bx - dx * l, by - dy * l, 0.2]])], i % 3 ? VIOLET : BONE, null, 0);
    }
    if (a.st === 'stuck' && t < 420) {                 /* the screen breaks round it */
      const k = out3(t / 110), fade = 1 - in2((t - 200) / 220);
      for (let i = 0; i < 16; i++) {
        const b = i / 16 * 6.2832 + 0.15, m = half * 1.02 / Math.max(Math.abs(Math.cos(b)), Math.abs(Math.sin(b))) * (0.93 + 0.07 * Math.abs(Math.sin(2 * b))), l = (18 + (i * 41 % 34)) * u * k, c = b + (i % 2 ? 0.05 : -0.06);
        A.paint(g, [A.limb([[x + Math.cos(b) * m, y + Math.sin(b) * m, 2.6 * u * fade], [x + Math.cos(c) * (m + l * 0.5), y + Math.sin(c) * (m + l * 0.5), 1.5 * u * fade], [x + Math.cos(b) * (m + l), y + Math.sin(b) * (m + l), 0.2]])], i % 3 ? VIOLET : BONE, null, 0);
      }
    }
  }
  /* two hands, one either side of the sword, and then no room between them */
  function drawClap(A: any, W: number, h: number, cell: number, u: number) {
    const a = atk!, x = a.x / cell, y = a.y / cell, wk = a.st === 'wind' ? clamp(a.t / windMs()) : 1, set = wk > LOCK, hw = NEU.cubeCrack.box().half / cell;
    const grow = a.st === 'wind' ? out3(wk / 0.45) : a.st === 'back' ? 1 - inOut3(a.t / 300) : 1, shut = a.st === 'wind' ? 0 : a.st === 'strike' ? in2(a.t / BLOW.clap) : 1;
    const j = a.st === 'wind' && set ? Math.sin(a.t * 0.09) * 2 * u : a.st === 'stuck' ? Math.sin(a.t * 0.05) * 2.5 * u : 0;
    if (a.st === 'wind') for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {      /* arrows closing on it */
      const R = (20 + i * 13 + (set ? 0 : 12 * (1 - wk / LOCK))) * u, s1 = (7 - i * 1.2) * u;
      A.paint(g, [[[x + d * R, y], [x + d * (R + s1), y - s1 * 1.4], [x + d * (R + s1 * 1.7), y - s1 * 1.4], [x + d * (R + s1 * 0.7), y], [x + d * (R + s1 * 1.7), y + s1 * 1.4], [x + d * (R + s1), y + s1 * 1.4]]], set ? BONE : VIOLET, INK, 1.1 * u);
    }
    for (const side of [-1, 1]) {
      const q = NEU.cubeCrack.at(side * 1.04, -0.05, 0.15), sx = q[0] / cell, sy = q[1] / cell;
      const pose = (k: number) => ({ x: x + side * mix(mix(70, 112, out3(wk)), 15, k) * u + side * j, y: y + mix(34, 30, k) * u, a: mix(-1.15, -1.72, k), z: 2.25, curl: mix(0.3, 0.12, k), wig: 0, bend: 0.55, turn: 0.8, lag: 0 });
      const now = pose(shut), late = pose(Math.max(0, shut - 0.25));
      if (a.st === 'strike' || a.st === 'stuck' && a.t < 90) for (let i = 0; i < 3; i++) { const yy = y + (i - 1) * 20 * u; A.paint(g, [A.limb([[now.x + side * 20 * u, yy, 2.4 * u], [now.x + side * 92 * u * (a.st === 'stuck' ? 1 - a.t / 90 : 1), yy - 4 * u, 0.2]])], i === 1 ? BONE : VIOLET, null, 0); }
      A.arm(g, sx, sy, now, late, side, u, grow, W, h);
      drawCuff(A, sx, sy, Math.atan2(now.y - sy, now.x - sx), Math.min(17 * u, hw * 0.4), grow);
    }
    if (a.st === 'stuck' && a.t < 190) { const k = out3(a.t / 190), R = (18 + 46 * k) * u; A.paint(g, [star(x, y - 20 * u, R, R * 0.3, 10, k * 0.5)], k < 0.6 ? BONE : VIOLET, INK, 1.2 * u); A.paint(g, [star(x, y - 20 * u, R * 0.5, R * 0.16, 10, k * 0.5)], INK, null, 0); }
  }

  /* its claw coming down on you, the mark it comes down on, and the chrome it spits */
  function drawAtk(A: any, W: number, h: number, cell: number, u: number) {
    for (const d of drops) {
      const x = d.x / cell, y = d.y / cell, v = Math.hypot(d.vx, d.vy), cx = d.vx / v, cy = d.vy / v, w = 1 + 0.16 * Math.sin((d.x + d.y) * 0.05), tail = (k: number, r: number) => [x - cx * k * u, y - cy * k * u, r * u];
      A.paint(g, [A.limb([tail(-7, 1.5), tail(-5, 5 * w), tail(0, 7.5 * w), tail(8, 4.5), tail(17, 1.8), tail(27, 0.2)])], DEEP, INK, 1.4 * u);
      A.paint(g, [A.limb([tail(-5, 2), tail(0, 5 * w), tail(8, 2.4), tail(15, 0.3)])], VIOLET, null, 0);
      A.paint(g, [oval(x + cx * 2 * u - 1.6 * u, y + cy * 2 * u - 1.8 * u, 2.5 * u, 1.8 * u, 0, 8)], BONE, null, 0);
    }
    if (!atk || atk.st === 'spit' || !A.arm) return;
    if (atk.kind === 'ram') { drawRam(A, cell, u); return; }
    if (atk.kind === 'clap') { drawClap(A, W, h, cell, u); return; }
    const box = NEU.cubeCrack.box(), side = atk.side, p = slam(), q = NEU.cubeCrack.at(side * 1.04, -0.05, 0.15), sx = q[0] / cell, sy = q[1] / cell, tx = p.x / cell, ty = p.y / cell;
    const wk = atk.st === 'wind' ? clamp(atk.t / windMs()) : 1;
    const ang = Math.atan2(ty - sy, (tx - sx) * side), hw = box.half / cell;
    /* drawn back high beside the cube, fingers spread; down through the mark; dug in; let go */
    const up = { x: sx + side * (34 + 16 * out3(wk)) * u, y: sy - (28 + 58 * out3(wk)) * u, a: -1.0 - 0.25 * wk, z: 2.1 + 0.35 * wk, curl: 0.42 - 0.34 * wk };
    const dn = { x: tx - Math.cos(ang) * side * 44 * u, y: ty - Math.sin(ang) * 44 * u, a: ang, z: 2.6, curl: 0.05 };
    const at = (k: number) => ({ x: mix(up.x, dn.x, k), y: mix(up.y, dn.y, k) - Math.sin(k * Math.PI) * 22 * u, a: mix(up.a, dn.a, k), z: mix(up.z, dn.z, k), curl: mix(up.curl, dn.curl, k), wig: 0, bend: mix(0.35, 0.7, k), turn: 1, lag: 0 });
    const k = atk.st === 'wind' ? 0 : atk.st === 'strike' ? in2(atk.t / BLOW.claw) : 1, pose = at(k), late = at(Math.max(0, k - 0.2));
    if (atk.st === 'wind' && wk > LOCK) { const j = Math.sin(atk.t * 0.09) * 2.2 * u; pose.x += j; pose.y -= j; }
    if (atk.st === 'stuck') { const j = Math.sin(atk.t * 0.045) * 2.5 * u; pose.curl = 0.5; pose.x -= side * 6 * u + j; pose.bend = 0.5 + j * 0.03; }
    const grow = atk.st === 'wind' ? (atk.clean ? out3(wk / 0.4) : 1) : atk.st === 'back' ? 1 - inOut3(atk.t / 300) : 1;
    if (atk.st === 'wind') {                           /* the mark: four claws closing on it, white once it has chosen */
      const set = wk > LOCK, R = (set ? 21 : mix(40, 23, wk / LOCK)) * u, spin0 = set ? 0.785 : atk.t * 0.004;
      for (let i = 0; i < 4; i++) {
        const a = spin0 + i * 1.5708, pt = (rr: number, d: number, w: number) => [tx + Math.cos(a + d) * rr, ty + Math.sin(a + d) * rr, w * u];
        A.paint(g, [A.limb([pt(R * 1.35, 0.3, 0.3), pt(R * 1.28, 0.05, 2.6), pt(R, -0.12, 2.2), pt(R * 0.6, -0.1, 0.2)])], set ? BONE : VIOLET, INK, 1.2 * u);
      }
    }
    if (atk.st === 'strike' || (atk.st === 'stuck' && atk.t < 120)) for (let i = 0; i < 4; i++) {      /* four rakes through the air */
      const o = (i - 1.5) * 15 * u, nx = -Math.sin(ang) * o * side, ny = Math.cos(ang) * o, b = at(atk.st === 'stuck' ? clamp(atk.t / 120) * 0.8 : 0);
      A.paint(g, [A.limb([[b.x + nx * 1.2, b.y + ny * 1.2, 0.2], [mix(b.x, pose.x, 0.6) + nx, mix(b.y, pose.y, 0.6) + ny - 8 * u, (i % 2 ? 1.6 : 2.8) * u], [pose.x + nx, pose.y + ny, 0.4]])], i % 2 ? VIOLET : BONE, null, 0);
    }
    if (atk.st === 'stuck') {                          /* the screen gives where it dug in */
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.4, l = (26 + (i * 37 % 19)) * u * out3(atk.t / 90), m = a + (i % 2 ? 0.22 : -0.2);
        A.paint(g, [A.limb([[tx, ty, 2.2 * u], [tx + Math.cos(m) * l * 0.55, ty + Math.sin(m) * l * 0.55, 1.3 * u], [tx + Math.cos(a) * l, ty + Math.sin(a) * l, 0.2]])], i % 3 ? VIOLET : BONE, null, 0);
      }
    }
    A.arm(g, sx, sy, pose, late, side, u, grow, W, h);
    drawCuff(A, sx, sy, Math.atan2(pose.y - sy, pose.x - sx), Math.min(17 * u, hw * 0.4), grow);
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

    drawAtk(A, W, h, cell, u);                         /* under the split: that is what you have to hit */

    /* 1. The bleeding void target split on the corner */
    const open = phase === 'stun' ? 1.35 : atk && atk.st === 'spit' && atk.left ? 0.5 + 0.7 * clamp(atk.t / 460) : phase === 'fly' ? 0.65 : 0.32 + (still ? 0 : 0.08 * Math.sin(performance.now() / 180));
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
    if (phase === 'idle' && (!atk || atk.st === 'stuck')) {
      const sx = pos.x / cell, sy = pos.y / cell, d = Math.hypot(x - sx, y - sy);
      if (d > 22 * u && d < 240 * u) {
        for (let i = 1; i < 6; i++) {
          const k = i / 6, px2 = mix(sx, x, k), py2 = mix(sy, y, k) - Math.sin(k * Math.PI) * 18 * u;
          A.paint(g, [oval(px2, py2, 2.2 * u, 2.2 * u, 0, 8)], i % 2 ? BONE : VIOLET, null, 0);
        }
      }
    }

    /* 2b. Smooth volley speed streak behind the flying broken sword */
    if (!still && trailPts.length > 2 && (phase === 'fly' || phase === 'return' || phase === 'flung')) {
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

    /* Hard 5-color pixel quantization across the active canvas */
    const im = g.getImageData(0, 0, W, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
      let b = 0, best = 1e9;
      for (let p = 0; p < PAL.length; p++) {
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
    get attack() { return atk ? { kind: atk.kind, st: atk.st, ...slam(), drops } : null; },
    get isVolley() { return phase === 'volley' || (phase === 'return' && t / Math.max(1, span) > 0.6); },
    get isNear() { return phase !== 'sleep'; },
    get wound() { return wound; }
  };
})();
