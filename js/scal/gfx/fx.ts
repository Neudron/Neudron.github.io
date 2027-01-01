/* Calamitas event VFX: 900-particle pixel pool, thin non-blooming shock rings, 3-beat choreographies, witch & soul guards. */
import { Particle, ParticleContainer, Rectangle, Texture } from 'pixi.js';
import { pix, quad, quadSrc, type Quad } from '../../exo/gfx/post.ts';
import type { ScalPost } from './post.ts';
import { PLACE, RAMP, type Ev, type Frame, type Fx, type Layers, type RampId } from './types.ts';

const TAU = Math.PI * 2;
const CELL = 16, COLS = 16, ROWS = 8;
const NG = 620, NS = 280, N = NG + NS;
const RING_MAIN = 8, RING_DARK = 4, RINGS = RING_MAIN + RING_DARK;
const MAX_BEATS = 12;

const RAMP_KEYS: readonly RampId[] = ['blood', 'ember', 'shade', 'lament', 'cold', 'soul'];
const RAMP_IDX: Record<RampId, number> = { blood: 0, ember: 1, shade: 2, lament: 3, cold: 4, soul: 5 };
const RAMP_ARR: readonly (readonly number[])[] = RAMP_KEYS.map((k) => RAMP[k]);

/* Particle kinds stored as compact uint8 codes (no enums). */
const K_SPARK = 0, K_STAR = 1, K_CINDER = 2, K_SMOKE = 3, K_RUNE = 4, K_BRICK = 5, K_BONE = 6, K_ASH = 7, K_BLOOM = 8, K_GATHER = 9;

/* Scheduled 3-beat choreography kinds (large + huge events). */
const B_GIGA = 1, B_BOMB = 2, B_REND = 3, B_PILLAR = 4, B_HEX = 5;
const B_WAKE = 6, B_PHASE = 7, B_DESP = 8, B_BREAK = 9, B_WIN = 10, B_WORMDIE = 11, B_BRODIE = 12;

/* Thin 2 px shock ring: step 6 fading to step 4 rim + <=12 px Bayer-dithered step-2 inner falloff, snapped to world px. */
const RING_FRAG = `uniform vec2 uCenter;
uniform vec4 uParams;
uniform vec3 uCol0, uCol1, uCol2, uCol3;
uniform float uTime;

void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 d = px - uCenter;
  float dist = length(d);
  float r = uParams.x;
  float thick = uParams.y;
  float innerW = uParams.z;
  float k = uParams.w;
  float fromEdge = r - dist;
  if (fromEdge < 0.0 || fromEdge > thick + innerW) discard;

  float b4 = bayer(px);
  float fade = 1.0 - k;

  if (fromEdge <= thick) {
    if (k > 0.62 && step(b4, clamp((1.0 - k) / 0.38, 0.0, 1.0)) < 0.5) discard;
    /* Rim steps down from step 6 -> 5 -> 4 as it grows (never core white). */
    vec3 col = k < 0.34 ? uCol3 : k < 0.68 ? uCol2 : uCol1;
    frag = vec4(col, 1.0);
    return;
  }

  /* <=12 px inner falloff at step 2, thinned strictly by ordered Bayer dither. */
  float u = clamp(1.0 - (fromEdge - thick) / max(innerW, 1.0), 0.0, 1.0);
  float v = u * u * fade;
  if (v < 0.14 || step(b4, v) < 0.5) discard;
  frag = vec4(uCol0, 1.0);
}`;
export const SRC = [quadSrc('scalRingMain', RING_FRAG)];

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hexCss(c: number): string { return '#' + c.toString(16).padStart(6, '0'); }

/** Build 256x128 1:1 world-px atlas: spark streaks, 3-step torn smoke, 5x5/7x7 stars, runes, cinders, chips, ash. */
function buildAtlas(): { tex: Texture; f: Texture[][] } {
  const tex = pix(CELL * COLS, CELL * ROWS, (g) => {
    g.fillStyle = '#fff';
    const dot = (x: number, y: number) => g.fillRect(x | 0, y | 0, 1, 1);
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) dot(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n));
    };
    const stamp = (col: number, row: number, rows: string[]) => {
      const h = rows.length, w = rows[0].length;
      const ox = col * CELL + 8 - (w >> 1), oy = row * CELL + 8 - (h >> 1);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y][x] === '#') dot(ox + x, oy + y);
    };

    /* Rows 0..2: spark streaks in 16 angles (short 5px, med 9px, long 13px CritSpark). */
    const lens = [4.5, 8.5, 13];
    for (let l = 0; l < 3; l++) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * TAU, c = Math.cos(ang), sn = Math.sin(ang);
        const h = lens[l] * 0.5, cx = a * CELL + 7.5, cy = l * CELL + 7.5;
        line(cx - c * h, cy - sn * h, cx + c * h, cy + sn * h);
        if (l >= 1) {
          const nx = -sn * 0.8, ny = c * 0.8;
          line(cx + c * (h * 0.05) + nx, cy + sn * (h * 0.05) + ny, cx + c * (h * 0.65) + nx, cy + sn * (h * 0.65) + ny);
          if (l === 2) line(cx - c * (h * 0.1) - nx, cy - sn * (h * 0.1) - ny, cx + c * (h * 0.45) - nx, cy + sn * (h * 0.45) - ny);
        }
      }
    }

    /* Row 3: genuinely torn multi-step rising smoke wisps (3 silhouettes x 5 dither-thinning frames) in exact RAMP.blood[1..3]. */
    const smokeCol = [hexCss(RAMP.blood[1]), hexCss(RAMP.blood[2]), hexCss(RAMP.blood[3])];
    const wisps: string[][] = [
      /* Small torn wisp (9x9) */
      [
        '....33...',
        '...3322..',
        '.2322.21.',
        '.221...1.',
        '..1221...',
        '.122.1...',
        '..11.....',
        '...1.....'
      ],
      /* Medium ragged curl (12x11) */
      [
        '.....33.....',
        '...33322....',
        '..322..221..',
        '.221....21..',
        '..1..2211...',
        '.222321.....',
        '.12211..1...',
        '..11...11...',
        '...1..1.....',
        '....11......'
      ],
      /* Large shredded plume (14x13) */
      [
        '......333.....',
        '....333222....',
        '..2322...221..',
        '.2221....221..',
        '..11..23211...',
        '...2233221..1.',
        '.22221.11..11.',
        '.1211....111..',
        '..11..2211....',
        '....1221......',
        '...11.1.......',
        '....1.........'
      ]
    ];
    for (let sz = 0; sz < 3; sz++) {
      const pat = wisps[sz], ph = pat.length, pw = pat[0].length;
      for (let fr = 0; fr < 5; fr++) {
        const ox = (sz * 5 + fr) * CELL + 8 - (pw >> 1);
        const oy = 3 * CELL + 8 - (ph >> 1);
        for (let y = 0; y < ph; y++) {
          for (let x = 0; x < pw; x++) {
            const ch = pat[y][x];
            if (ch === '.') continue;
            let lvl = Number(ch) - 1; /* 0 = step 1, 1 = step 2, 2 = step 3 */
            const bv = BAYER4[((y + sz) & 3) * 4 + ((x + fr) & 3)] / 16;
            /* Cool down and thin aggressively by Bayer dither across frames 0..4. */
            if (fr >= 2) lvl = Math.max(0, lvl - 1);
            if (fr >= 4) lvl = 0;
            const keep = fr === 0 ? 1 : fr === 1 ? (lvl >= 1 ? 0.92 : 0.65) : fr === 2 ? (lvl >= 1 ? 0.72 : 0.45) : fr === 3 ? (lvl >= 1 ? 0.48 : 0.28) : 0.22;
            if (bv >= keep) continue;
            g.fillStyle = smokeCol[lvl];
            dot(ox + x, oy + y);
          }
        }
      }
    }
    g.fillStyle = '#fff';

    /* Row 4: 5x5 + and x stars (0..5), 7x7 hero + and x stars (6..11), StrongBloom diamond cores (12..14). */
    stamp(0, 4, ['..#..', '..#..', '#####', '..#..', '..#..']);
    stamp(1, 4, ['..#..', '.###.', '#####', '.###.', '..#..']);
    stamp(2, 4, ['.#.', '###', '.#.']);
    stamp(3, 4, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']);
    stamp(4, 4, ['#...#', '.###.', '.###.', '.###.', '#...#']);
    stamp(5, 4, ['#.#', '.#.', '#.#']);
    stamp(6, 4, ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...']);
    stamp(7, 4, ['..#..', '..#..', '#####', '..#..', '..#..']);
    stamp(8, 4, ['.#.', '###', '.#.']);
    stamp(9, 4, ['#.....#', '.#...#.', '..###..', '..###..', '..###..', '.#...#.', '#.....#']);
    stamp(10, 4, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']);
    stamp(11, 4, ['#.#', '.#.', '#.#']);
    stamp(12, 4, ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '..#####..', '...###...', '....#....']);
    stamp(13, 4, ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...']);
    stamp(14, 4, ['..#..', '.###.', '#####', '.###.', '..#..']);

    /* Row 5: alchemical rune shards (0..7) and crisp square cinders (8..11). */
    stamp(0, 5, ['.###.', '#...#', '#...#', '.#.#.', '##.##']);
    stamp(1, 5, ['..#..', '.#.#.', '.#.#.', '#...#', '#####']);
    stamp(2, 5, ['..#..', '#####', '..#..', '.###.', '..#..', '.#.#.']);
    stamp(3, 5, ['..#..', '.#.#.', '#...#', '.#.#.', '..#..']);
    stamp(4, 5, ['#...#', '.#.#.', '..#..', '..#..', '.###.']);
    stamp(5, 5, ['.###.', '#....', '#....', '#....', '.###.']);
    stamp(6, 5, ['..#..', '.#.#.', '#...#', '#...#']);
    stamp(7, 5, ['###..', '..##.', '...##']);
    g.fillRect(8 * CELL + 7, 5 * CELL + 7, 1, 1);
    g.fillRect(9 * CELL + 7, 5 * CELL + 7, 2, 2);
    g.fillRect(10 * CELL + 6, 5 * CELL + 6, 3, 3);
    stamp(11, 5, ['.###', '####', '####', '###.']);

    /* Row 6: brick chips (0..7) and bone splinters (8..15). */
    const bricks = [
      ['###', '###'], ['##.', '###', '.##'], ['####', '###.'], ['##', '##', '#.'],
      ['.###', '####', '##..'], ['###', '.##'], ['##', '##'], ['####', '.###', '..##']
    ];
    for (let i = 0; i < 8; i++) stamp(i, 6, bricks[i]);
    const bones = [
      ['#...#', '#####', '#...#'], ['#####', '.###.'], ['#..', '##.', '.##', '..#'], ['####', '....'],
      ['.#..', '####', '..#.'], ['##.#', '.###'], ['###', '#.#'], ['..#', '.##', '##.', '#..']
    ];
    for (let i = 0; i < 8; i++) stamp(8 + i, 6, bones[i]);

    /* Row 7: lightweight tumbling ash flakes (0..7). */
    const ashes = [
      ['###', '.##'], ['##.', '.##'], ['####'], ['##', '#.'],
      ['.##', '##.'], ['###'], ['##', '##'], ['#.#', '.#.']
    ];
    for (let i = 0; i < 8; i++) stamp(i, 7, ashes[i]);
  });
  const f = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLS }, (_, col) => new Texture({ source: tex.source, frame: new Rectangle(col * CELL, row * CELL, CELL, CELL) }))
  );
  return { tex, f };
}

interface RingSlot {
  q: Quad;
  active: boolean;
  dark: boolean;
  x: number; y: number;
  r0: number; r1: number;
  startT: number;
  life: number;
  ramp: number;
}

interface BeatSlot {
  active: boolean;
  huge: boolean;
  kind: number;
  x: number; y: number;
  n: number;
  ramp: number;
  startT: number;
  strikeAt: number;
  endAt: number;
  struck: boolean;
  lastTick: number;
}

function setRgb(out: Float32Array, hex: number): void {
  out[0] = ((hex >> 16) & 255) / 255;
  out[1] = ((hex >> 8) & 255) / 255;
  out[2] = (hex & 255) / 255;
}

export function makeFx(post: ScalPost): Fx {
  const atlas = buildAtlas();
  /* Local deterministic PRNG so visuals never touch simulation RNG. */
  let rng = 0x9E3779B9;
  const rnd = () => { rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5; return (rng >>> 0) / 4294967296; };

  /* Typed-array pool of 900 particles (620 additive L.light cores, 280 solid L.front debris/runes/smoke). */
  const px = new Float32Array(N), py = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N);
  const ox = new Float32Array(N), oy = new Float32Array(N);
  const pt = new Float32Array(N), plife = new Float32Array(N), pstartT = new Float32Array(N);
  const pgr = new Float32Array(N), pdrag = new Float32Array(N), psway = new Float32Array(N);
  const pkind = new Uint8Array(N), psub = new Uint8Array(N), pramp = new Uint8Array(N), pquiet = new Uint8Array(N);
  const pstage = new Int8Array(N);

  const parts: Particle[] = new Array(N);
  const mkContainer = (start: number, count: number) => {
    const c = new ParticleContainer({ dynamicProperties: { position: true, vertex: true, uvs: true, color: true }, texture: atlas.f[5][8] });
    for (let i = 0; i < count; i++) {
      const p = new Particle({ texture: atlas.f[5][8], x: -9999, y: -9999, scaleX: 1, scaleY: 1 });
      c.addParticle(p);
      parts[start + i] = p;
    }
    return c;
  };
  const glow = mkContainer(0, NG);
  glow.blendMode = 'add';
  const solid = mkContainer(NG, NS);
  let ig = 0, is = 0;

  /* Pooled thin shock rings on L.front (never bloomed into fat discs); main rings blend additively, dark rings normal. */
  const mkRing = (dark: boolean): RingSlot => {
    const q = quad(dark ? 'scalRingDark' : 'scalRingMain', RING_FRAG, {
      uCenter: { value: new Float32Array(2), type: 'vec2<f32>' },
      uParams: { value: new Float32Array(4), type: 'vec4<f32>' },
      uCol0: { value: new Float32Array(3), type: 'vec3<f32>' },
      uCol1: { value: new Float32Array(3), type: 'vec3<f32>' },
      uCol2: { value: new Float32Array(3), type: 'vec3<f32>' },
      uCol3: { value: new Float32Array(3), type: 'vec3<f32>' },
      uTime: { value: 0, type: 'f32' }
    });
    if (!dark) q.mesh.blendMode = 'add';
    q.view.visible = false;
    return { q, active: false, dark, x: 0, y: 0, r0: 10, r1: 80, startT: 0, life: 22, ramp: 0 };
  };
  const rings: RingSlot[] = [];
  for (let i = 0; i < RING_MAIN; i++) rings.push(mkRing(false));
  for (let i = 0; i < RING_DARK; i++) rings.push(mkRing(true));
  let irMain = 0, irDark = 0;

  const beats: BeatSlot[] = Array.from({ length: MAX_BEATS }, () => ({
    active: false, huge: false, kind: 0, x: 0, y: 0, n: 1, ramp: 0, startT: 0, strikeAt: 8, endAt: 64, struck: false, lastTick: -1
  }));

  /* Track soul (hurt) and witch-quiet centers plus fight clock curT. */
  let soulX = -9999, soulY = -9999, soulT = -999;
  let phaseLastT = -999;
  let attached = false;
  let frame: Frame | null = null;
  let curT = 0, hasT = false;
  let spawnClock = 0;
  let spawnQuiet = 0;

  const clampN = (n: number) => (Number.isFinite(n) ? Math.max(0.5, Math.min(2.2, n)) : 1);
  const phaseRamp = (): number => RAMP_IDX[PLACE[frame ? frame.ph : 0]];

  function reset(): void {
    plife.fill(0);
    pstage.fill(-1);
    pquiet.fill(0);
    for (let i = 0; i < N; i++) { parts[i].x = -9999; parts[i].y = -9999; }
    glow.visible = false;
    solid.visible = false;
    ig = 0; is = 0;
    for (let i = 0; i < RINGS; i++) { rings[i].active = false; rings[i].q.view.visible = false; }
    irMain = 0; irDark = 0;
    for (let i = 0; i < MAX_BEATS; i++) beats[i].active = false;
    soulX = -9999; soulY = -9999; soulT = -999;
    phaseLastT = -999;
    curT = 0; hasT = false; spawnClock = 0; spawnQuiet = 0;
    post.reset?.();
  }

  function spawn(
    kind: number, x: number, y: number, evX: number, evY: number,
    vx0: number, vy0: number, life: number, gr: number, drag: number,
    ramp: number, sub: number, isSolid: boolean
  ): void {
    const i = isSolid ? NG + (is++ % NS) : ig++ % NG;
    pkind[i] = kind;
    px[i] = x; py[i] = y;
    ox[i] = evX; oy[i] = evY;
    vx[i] = vx0; vy[i] = vy0;
    pt[i] = 0; plife[i] = Math.max(2, life);
    pstartT[i] = spawnClock;
    pgr[i] = gr; pdrag[i] = drag;
    psway[i] = rnd() * TAU;
    pramp[i] = ramp; psub[i] = sub;
    pquiet[i] = spawnQuiet;
    pstage[i] = -1;
  }

  function addRing(x: number, y: number, r0: number, r1: number, life: number, ramp: number, dark = false): void {
    const slot = dark ? rings[RING_MAIN + (irDark++ % RING_DARK)] : rings[irMain++ % RING_MAIN];
    slot.active = true;
    slot.x = x; slot.y = y; slot.r0 = r0; slot.r1 = r1;
    slot.startT = spawnClock;
    /* Cap shock rings strictly at <= 26 ticks so they never linger or read as hazards. */
    slot.life = Math.max(4, Math.min(26, life));
    slot.ramp = ramp;
    const rm = RAMP_ARR[ramp];
    const u = slot.q.u;
    if (dark) {
      setRgb(u.uCol0, rm[1]); setRgb(u.uCol1, rm[2]); setRgb(u.uCol2, rm[3]); setRgb(u.uCol3, rm[4]);
    } else {
      /* 2 px rim fades step 6 -> 5 -> 4; inner <=12 px falloff is strictly step 2. */
      setRgb(u.uCol0, rm[2]); setRgb(u.uCol1, rm[4]); setRgb(u.uCol2, rm[5]); setRgb(u.uCol3, rm[6]);
    }
  }

  function addSparks(x: number, y: number, count: number, speed: number, life: number, ramp: number, rStart = 4, a0 = 0, spread = TAU, g = 0.04): void {
    const rsMin = spawnQuiet ? Math.max(36, rStart) : rStart;
    for (let i = 0; i < count; i++) {
      const a = a0 + (rnd() - 0.5) * spread;
      const sp = speed * (0.45 + rnd() * 0.75);
      const rs = rsMin + rnd() * 6;
      spawn(K_SPARK, x + Math.cos(a) * rs, y + Math.sin(a) * rs, x, y, Math.cos(a) * sp, Math.sin(a) * sp, life * (0.65 + rnd() * 0.55), g, 0.91, ramp, 0, false);
    }
  }

  function addStars(x: number, y: number, count: number, spreadR: number, life: number, ramp: number, hero = false): void {
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU;
      const d = spawnQuiet ? (38 + rnd() * Math.max(16, spreadR)) : (i === 0 ? 0 : 6 + rnd() * spreadR);
      const sub = (hero && i < 2 ? 2 : 0) | (i & 1);
      spawn(K_STAR, x + Math.cos(a) * d, y + Math.sin(a) * d, x, y, Math.cos(a) * 0.35, Math.sin(a) * 0.35, life * (0.75 + rnd() * 0.45), 0, 0.88, ramp, sub, false);
    }
  }

  function addCinders(x: number, y: number, count: number, spreadR: number, speed: number, life: number, ramp: number, g = 0.025, vyBias = -0.5, minR = 0): void {
    const rLow = spawnQuiet ? Math.max(36, minR) : minR;
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU;
      const d = rLow + spreadR * (0.3 + rnd() * 0.7);
      const sp = speed * (0.35 + rnd() * 0.75);
      const sub = rnd() < 0.25 ? 2 : rnd() < 0.75 ? 1 : 0;
      spawn(K_CINDER, x + Math.cos(a) * d, y + Math.sin(a) * d, x, y, Math.cos(a) * sp, Math.sin(a) * sp + vyBias, life * (0.7 + rnd() * 0.45), g, 0.96, ramp, sub, false);
    }
  }

  function addSmoke(x: number, y: number, count: number, rMin: number, rMax: number, speed: number, life: number, ramp: number): void {
    const lo = spawnQuiet ? Math.max(36, rMin) : rMin;
    const hi = Math.max(lo + 8, rMax);
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU, d = lo + rnd() * (hi - lo), sp = speed * (0.4 + rnd() * 0.7);
      spawn(K_SMOKE, x + Math.cos(a) * d, y + Math.sin(a) * d, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 0.55, life * (0.7 + rnd() * 0.45), -0.028, 0.94, ramp, (rnd() * 3) | 0, true);
    }
  }

  function addRunes(x: number, y: number, count: number, rMin: number, rMax: number, speed: number, life: number, ramp: number, inward = false): void {
    const lo = spawnQuiet ? Math.max(36, rMin) : rMin;
    const hi = Math.max(lo + 10, rMax);
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * TAU + (rnd() - 0.5) * 0.5;
      const d = lo + rnd() * (hi - lo), sp = speed * (0.55 + rnd() * 0.6);
      const dir = inward ? -1 : 1;
      /* Runes sit on L.front so they never bloom over her body. */
      spawn(K_RUNE, x + Math.cos(a) * d, y + Math.sin(a) * d, x, y, Math.cos(a) * sp * dir, Math.sin(a) * sp * dir, life * (0.75 + rnd() * 0.4), inward ? 0 : -0.015, 0.94, ramp, (rnd() * 8) | 0, true);
    }
  }

  function addChips(x: number, y: number, count: number, bone: boolean, speed: number, life: number, ramp: number, rStart = 10, upBias = -2.2): void {
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU, sp = speed * (0.5 + rnd() * 0.7), rs = rStart + rnd() * 8;
      spawn(bone ? K_BONE : K_BRICK, x + Math.cos(a) * rs, y + Math.sin(a) * rs, x, y, Math.cos(a) * sp, Math.sin(a) * sp + upBias, life * (0.7 + rnd() * 0.45), 0.24, 0.985, ramp, (rnd() * 8) | 0, true);
    }
  }

  function addGather(x: number, y: number, count: number, rMin: number, rMax: number, life: number, ramp: number): void {
    const stopR = spawnQuiet ? 36 : 18;
    const lo = Math.max(stopR + 14, rMin), hi = Math.max(lo + 16, rMax);
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU, d = lo + rnd() * (hi - lo);
      const lf = Math.max(5, life * (0.7 + rnd() * 0.4));
      const sp = Math.max(1.4, (d - stopR) / lf);
      const swirl = (rnd() - 0.5) * 0.35;
      const vx0 = (-Math.cos(a) - Math.sin(a) * swirl) * sp;
      const vy0 = (-Math.sin(a) + Math.cos(a) * swirl) * sp;
      spawn(K_GATHER, x + Math.cos(a) * d, y + Math.sin(a) * d, x, y, vx0, vy0, lf, 0, 0.98, ramp, 0, false);
    }
  }

  function addBloomCore(x: number, y: number, life: number, ramp: number): void {
    if (spawnQuiet) return;
    spawn(K_BLOOM, x, y, x, y, 0, 0, Math.min(5, life), 0, 1, ramp, 0, false);
  }

  function addColumn(x: number, y: number, foldIn: boolean, n: number, ramp: number): void {
    const count = Math.round(32 * n);
    for (let i = 0; i < count; i++) {
      const hy = (rnd() - 0.5) * 102;
      const side = i & 1 ? 1 : -1;
      const dx = foldIn ? side * (14 + rnd() * 26) : side * (3 + rnd() * 5);
      const lf = 10 + rnd() * 9;
      const vx0 = foldIn ? -dx / (lf * 0.72) : side * (2.6 + rnd() * 4.8);
      const vy0 = (rnd() - 0.5) * 1.0 - (foldIn ? hy * 0.03 : 0.3);
      spawn(K_SPARK, x + dx, y + hy, x, y, vx0, vy0, lf, 0, 0.91, ramp, 0, false);
    }
    for (let i = 0; i < Math.round(8 * n); i++) {
      const hy = (rnd() - 0.5) * 86, side = i & 1 ? 1 : -1;
      const dx = foldIn ? side * (16 + rnd() * 16) : side * 5;
      spawn(K_RUNE, x + dx, y + hy, x, y, foldIn ? -dx * 0.1 : side * (1.8 + rnd() * 2.2), -0.35, 14 + rnd() * 9, 0, 0.93, ramp, i & 7, true);
    }
    addCinders(x, y, Math.round(10 * n), 24, 1.7, 28, ramp, -0.025, -0.7);
    post.warp(x, y, (foldIn ? 58 : 82) * n, 14, foldIn ? 2.8 : 3.8);
  }

  function scheduleBeat(kind: number, huge: boolean, x: number, y: number, n: number, ramp: number, strikeAt: number, afterLen: number, quiet = false): void {
    /* Enforce at most one huge beat at a time. */
    if (huge) {
      for (let i = 0; i < MAX_BEATS; i++) {
        const b = beats[i];
        if (b.active && b.huge) {
          const bAge = (curT - b.startT) * 60;
          if (kind === B_WIN || bAge > b.strikeAt + 14) {
            b.active = false;
          } else {
            spawnQuiet = quiet ? 1 : 0;
            addSparks(x, y, Math.round(18 * n), 6.2, 20, ramp, quiet ? 38 : 8);
            if (!quiet) addStars(x, y, 4, 24, 10, ramp, true);
            post.warp(x, y, 130 * n, 16, 4.2);
            spawnQuiet = 0;
            return;
          }
        }
      }
    }
    let slot = beats[0];
    for (let i = 0; i < MAX_BEATS; i++) {
      if (!beats[i].active) { slot = beats[i]; break; }
      if (!beats[i].huge && slot.huge) slot = beats[i];
      else if (beats[i].startT < slot.startT) slot = beats[i];
    }
    slot.active = true; slot.huge = huge; slot.kind = kind;
    slot.x = x; slot.y = y; slot.n = n; slot.ramp = ramp;
    slot.startT = curT; slot.strikeAt = strikeAt; slot.endAt = strikeAt + afterLen;
    slot.struck = false; slot.lastTick = -1;

    spawnClock = curT;
    spawnQuiet = quiet ? 1 : 0;
    addGather(x, y, huge ? Math.round(12 * n) : Math.round(9 * n), huge ? 62 : 44, huge ? 116 : 90, strikeAt + 2, ramp);
    if (huge) addRunes(x, y, 6, 52, 92, 2.0, strikeAt + 3, ramp, true);
    spawnQuiet = 0;
  }

  function runBeatStrike(b: BeatSlot, strikeT: number, nowT: number): void {
    const { x, y, n, ramp, kind } = b;
    const flCol = RAMP_ARR[ramp][6];
    const quiet = kind === B_WAKE || kind === B_PHASE;
    const elapsedSinceStrike = (nowT - strikeT) * 60;
    spawnClock = strikeT;
    spawnQuiet = quiet ? 1 : 0;

    /* Only fire instantaneous post effects if we have not jumped far past their duration. */
    const canPost = elapsedSinceStrike < 14;
    const canImpact = elapsedSinceStrike < 2;

    if (kind === B_GIGA) {
      addRing(x, y, 10, 175 * n, 24, ramp);
      if (canPost) { post.warp(x, y, 195 * n, 22, 7.0); post.flash(0.50, flCol); post.heat(x, y, 110 * n, 0.85); }
      addBloomCore(x, y, 5, ramp);
      addStars(x, y, Math.round(6 * n), 34, 11, ramp, true);
      addSparks(x, y, Math.round(28 * n), 7.8, 24, ramp, 8);
      addSmoke(x, y, Math.round(6 * n), 24, 44, 1.4, 38, ramp);
    } else if (kind === B_BOMB) {
      addRing(x, y, 12, 195 * n, 25, ramp);
      if (canPost) { post.warp(x, y, 215 * n, 24, 7.5); post.flash(0.56, flCol); post.heat(x, y, 120 * n, 0.9); }
      addBloomCore(x, y, 5, ramp);
      addStars(x, y, Math.round(7 * n), 38, 11, ramp, true);
      addSparks(x, y, Math.round(32 * n), 8.2, 26, ramp, 8);
      addChips(x, y, Math.round(7 * n), false, 5.0, 32, ramp, 14, -2.4);
      addSmoke(x, y, Math.round(7 * n), 24, 48, 1.5, 42, ramp);
    } else if (kind === B_REND) {
      if (canPost) { post.warp(x, y, 185 * n, 20, 6.8); post.flash(0.38, flCol); post.heat(x, y, 96 * n, 0.8); }
      addBloomCore(x, y, 4, ramp);
      addStars(x, y, Math.round(6 * n), 36, 10, ramp, true);
      addSparks(x, y, Math.round(14 * n), 9.0, 22, ramp, 6, 0, 0.65, 0.02);
      addSparks(x, y, Math.round(14 * n), 9.0, 22, ramp, 6, Math.PI, 0.65, 0.02);
      addRunes(x, y, Math.round(6 * n), 18, 40, 3.0, 26, ramp);
    } else if (kind === B_PILLAR) {
      if (canPost) { post.warp(x, y, 170 * n, 20, 6.0); post.flash(0.32, flCol); post.heat(x, y, 105 * n, 0.9); }
      addBloomCore(x, y, 5, ramp);
      addStars(x, y, Math.round(5 * n), 30, 10, ramp, true);
      addSparks(x, y, Math.round(24 * n), 8.2, 24, ramp, 8, -Math.PI * 0.5, 1.3, 0.06);
      addChips(x, y, Math.round(9 * n), false, 5.2, 32, ramp, 12, -4.0);
      addSmoke(x, y, Math.round(6 * n), 24, 44, 1.4, 38, ramp);
    } else if (kind === B_HEX) {
      if (canPost) { post.warp(x, y, 190 * n, 22, 6.8); post.flash(0.40, RAMP.shade[6]); post.heat(x, y, 100 * n, 0.75); }
      addBloomCore(x, y, 5, RAMP_IDX.shade);
      addStars(x, y, Math.round(6 * n), 34, 11, RAMP_IDX.shade, true);
      addSparks(x, y, Math.round(24 * n), 7.4, 24, RAMP_IDX.shade, 8);
      addRunes(x, y, Math.round(10 * n), 18, 44, 3.2, 30, RAMP_IDX.shade);
    } else if (kind === B_WAKE) {
      if (canImpact) post.impact(x, y);
      /* One thin ring starting outside the 34 px witch guard, no stars or white particles over her. */
      addRing(x, y, 36, 260 * n, 25, ramp);
      if (canPost) { post.warp(x, y, 270 * n, 24, 8.2); post.flash(0.68, flCol); post.heat(x, y, 135 * n, 0.9); }
      addSparks(x, y, Math.round(32 * n), 8.5, 26, ramp, 38);
      addRunes(x, y, 8, 38, 66, 3.0, 32, ramp);
      addSmoke(x, y, 7, 38, 64, 1.6, 42, ramp);
    } else if (kind === B_PHASE) {
      /* Single box-crossing ring + hanging embers; everything expires strictly before tick 70. */
      if (canImpact) post.impact(x, y);
      addRing(x, y, 36, 430 * n, 26, ramp);
      if (canPost) { post.warp(x, y, 390 * n, 26, 9.0); post.flash(0.70, flCol); post.heat(x, y, 160 * n, 0.9); }
      addSparks(x, y, Math.round(34 * n), 9.6, 24, ramp, 38);
      addRunes(x, y, 10, 38, 76, 3.2, 32, ramp);
      addCinders(x, y, 28, 120, 4.4, 52, ramp, -0.006, -0.2, 38);
      addSmoke(x, y, 7, 38, 68, 1.6, 36, ramp);
    } else if (kind === B_DESP) {
      if (canImpact) post.impact(x, y);
      addRing(x, y, 36, 360 * n, 26, RAMP_IDX.blood);
      if (canPost) { post.warp(x, y, 340 * n, 26, 9.0); post.flash(0.75, RAMP.blood[6]); post.heat(x, y, 155 * n, 0.95); }
      addSparks(x, y, Math.round(36 * n), 9.2, 28, RAMP_IDX.blood, 12);
      addStars(x, y, Math.round(8 * n), 46, 12, RAMP_IDX.blood, true);
      addRunes(x, y, 10, 32, 68, 3.2, 34, RAMP_IDX.blood);
      addSmoke(x, y, 8, 30, 62, 1.6, 44, RAMP_IDX.blood);
    } else if (kind === B_BREAK) {
      if (canImpact) post.impact(x, y);
      if (canPost) { post.warp(x, y, 290 * n, 24, 8.2); post.flash(0.70, flCol); post.heat(x, y, 135 * n, 0.9); }
      addBloomCore(x, y, 5, ramp);
      addStars(x, y, Math.round(8 * n), 44, 12, ramp, true);
      addSparks(x, y, Math.round(34 * n), 8.6, 26, ramp, 10);
      addChips(x, y, 12, false, 6.0, 36, ramp, 16, -2.5);
      addRunes(x, y, 8, 26, 56, 3.2, 32, ramp);
    } else if (kind === B_WIN) {
      addRing(x, y, 18, 240 * n, 26, RAMP_IDX.lament);
      if (canPost) { post.warp(x, y, 230 * n, 24, 6.0); post.flash(0.45, RAMP.lament[6]); }
      addStars(x, y, 6, 36, 12, RAMP_IDX.lament, true);
      addCinders(x, y, 16, 34, 2.0, 54, RAMP_IDX.blood, -0.04, -1.8);
    } else if (kind === B_WORMDIE || kind === B_BRODIE) {
      if (canImpact) post.impact(x, y);
      const rMain = kind === B_WORMDIE ? 300 : 275;
      addRing(x, y, 16, rMain * n, 26, ramp);
      if (canPost) { post.warp(x, y, (rMain + 20) * n, 26, 8.8); post.flash(0.70, flCol); post.heat(x, y, 140 * n, 0.95); }
      addBloomCore(x, y, 5, ramp);
      addStars(x, y, Math.round(9 * n), 46, 12, ramp, true);
      addSparks(x, y, Math.round(36 * n), 8.8, 28, ramp, 10);
      addChips(x, y, kind === B_WORMDIE ? 20 : 14, true, 6.4, 40, RAMP_IDX.lament, 14, -3.2);
      addChips(x, y, 8, false, 5.2, 34, ramp, 14, -2.4);
      addSmoke(x, y, 8, 26, 58, 1.5, 44, ramp);
    }
    spawnQuiet = 0;
  }

  function stepBeats(nowT: number, still: boolean): void {
    for (let i = 0; i < MAX_BEATS; i++) {
      const b = beats[i];
      if (!b.active) continue;
      const age = (nowT - b.startT) * 60;
      if (age >= b.endAt) { b.active = false; continue; }
      if (age < 0) continue;

      const tick = age | 0;
      const quiet = b.kind === B_WAKE || b.kind === B_PHASE;

      if (!b.struck && age >= b.strikeAt) {
        b.struck = true;
        runBeatStrike(b, b.startT + b.strikeAt / 60, nowT);
      }

      if (tick === b.lastTick) continue;
      b.lastTick = tick;

      spawnClock = nowT;
      spawnQuiet = quiet ? 1 : 0;

      if (!b.struck) {
        if (!still && tick % 2 === 0) {
          addGather(b.x, b.y, b.huge ? 5 : 4, b.huge ? 56 : 40, b.huge ? 112 : 84, Math.max(5, b.strikeAt - age + 2), b.ramp);
        }
        if (!still) post.heat(b.x, b.y, b.huge ? 68 : 48, 0.42);
      } else {
        const after = age - b.strikeAt;
        if (b.kind === B_WIN) {
          const fade = Math.max(0.28, 1 - after / 180);
          if (tick % 2 === 0) {
            const cnt = Math.max(3, Math.round(7 * fade));
            for (let k = 0; k < cnt; k++) {
              const sx = b.x + (rnd() - 0.5) * 48, sy = b.y + (rnd() - 0.5) * 52;
              const isChar = rnd() < 0.25;
              spawn(K_ASH, sx, sy, b.x, b.y, (rnd() - 0.32) * 1.3, -(2.6 + rnd() * 2.4), 56 + rnd() * 44, -0.05, 0.985, isChar ? RAMP_IDX.blood : RAMP_IDX.lament, (rnd() * 8) | 0, true);
            }
          }
          if (tick % 3 === 0) addCinders(b.x, b.y, 2, 30, 1.5, 52, RAMP_IDX.blood, -0.055, -2.8);
        } else if (b.kind === B_PHASE) {
          /* Phase aftermath stops early and caps life so nothing remains past tick 70. */
          const rem = b.endAt - age;
          if (tick % 3 === 0 && after < 22 && rem > 6) {
            addCinders(b.x, b.y, 3, 150, 1.3, Math.min(36, rem - 2), b.ramp, -0.005, -0.15, 38);
          }
        } else {
          if (tick % 3 === 0 && after < 54) {
            const cCount = b.huge ? 3 : 2;
            const spread = b.huge ? 76 : 50;
            addCinders(b.x, b.y, cCount, spread, 1.9, 40 + rnd() * 22, b.ramp, 0.045, -0.35);
          }
          if (tick % 7 === 0 && after < 36) {
            addSmoke(b.x, b.y, 1, 28, b.huge ? 68 : 48, 1.0, 34, b.ramp);
          }
          if (!still && after < 16) post.heat(b.x, b.y, (b.huge ? 95 : 68) * (1 - after / 16), 0.5 * (1 - after / 16));
        }
      }
      spawnQuiet = 0;
    }
  }

  function event(name: Ev, x: number, y: number, rawN: number): void {
    const n = clampN(rawN);
    const bl = RAMP_IDX.blood, em = RAMP_IDX.ember, sh = RAMP_IDX.shade, lm = RAMP_IDX.lament, cd = RAMP_IDX.cold, sl = RAMP_IDX.soul;
    const phR = phaseRamp();

    spawnClock = curT;
    spawnQuiet = (name === 'intro' || name === 'wake' || name === 'cast' || name === 'phase' || name === 'shieldUp') ? 1 : 0;

    switch (name) {
      /* ── Player / Soul events (never magenta) ── */
      case 'hurt':
        soulX = x; soulY = y; soulT = curT;
        addRing(x, y, 16, 40 * n, 11, bl, true);
        addChips(x, y, Math.round(7 * n), false, 5.2, 18, bl, 15, -0.9);
        addChips(x, y, Math.round(4 * n), true, 5.4, 18, lm, 15, -1.0);
        addSparks(x, y, Math.round(6 * n), 6.0, 9, bl, 16);
        post.warp(x, y, 52 * n, 10, 2.4);
        break;
      case 'graze':
        soulX = x; soulY = y; soulT = curT;
        addStars(x, y, 1, 6, 7, cd, false);
        addSparks(x, y, Math.round(4 * n), 4.6, 10, cd, 6);
        break;
      case 'soulFire':
        soulX = x; soulY = y; soulT = curT;
        addStars(x, y, 1, 5, 7, sl, false);
        addSparks(x, y, Math.round(5 * n), 4.8, 11, sl, 6);
        addCinders(x, y, 2, 10, 1.4, 18, sl, -0.02, -0.4);
        break;
      case 'soulBeam':
        soulX = x; soulY = y; soulT = curT;
        post.warp(x, y, 88 * n, 14, 3.2);
        addBloomCore(x, y, 4, sl);
        addStars(x, y, Math.round(4 * n), 22, 10, sl, true);
        addSparks(x, y, Math.round(16 * n), 6.6, 18, sl, 10);
        addCinders(x, y, Math.round(7 * n), 20, 2.0, 26, sl, -0.02, -0.4);
        break;

      /* ── Hits & Crits (0:45 film white crosses + spark streaks) ── */
      case 'hit':
        addStars(x, y, Math.round(2 * n), 12, 8, bl, false);
        addSparks(x, y, Math.round(6 * n), 5.8, 13, bl, 4);
        addCinders(x, y, 2, 10, 1.5, 22, bl);
        break;
      case 'crit':
        addBloomCore(x, y, 4, bl);
        addStars(x, y, Math.round(4 * n), 18, 10, bl, true);
        addSparks(x, y, Math.round(13 * n), 7.4, 16, bl, 5);
        addCinders(x, y, Math.round(5 * n), 14, 2.2, 26, bl);
        break;

      /* ── Tiny events ── */
      case 'shoot':
        addStars(x, y, 1, 6, 7, bl, false);
        addSparks(x, y, Math.round(5 * n), 5.2, 12, bl, 4);
        addCinders(x, y, 2, 8, 1.4, 18, bl);
        break;
      case 'cast':
        /* Quiet outside 34 px witch guard: no stars, no white ring, no >step 5 over her. */
        addRunes(x, y, Math.round(4 * n), 36, 48, 1.4, 18, phR);
        addSparks(x, y, Math.round(5 * n), 3.8, 12, phR, 38);
        break;
      case 'arrow':
        addStars(x, y, 1, 6, 7, bl, false);
        addSparks(x, y, Math.round(6 * n), 6.2, 13, bl, 4);
        addCinders(x, y, 2, 8, 1.6, 18, bl);
        break;
      case 'rayWarn':
        addSparks(x, y, Math.round(5 * n), 3.6, 11, bl, 8);
        addRunes(x, y, 2, 10, 22, 1.2, 15, bl, true);
        break;
      case 'boltWarn':
        addSparks(x, y, Math.round(6 * n), 4.4, 10, bl, 6, -Math.PI * 0.5, 1.2);
        addRunes(x, y, 2, 10, 20, 1.2, 14, bl);
        break;
      case 'pillarWarn':
        addCinders(x, y, Math.round(6 * n), 22, 1.4, 22, bl, -0.04, -1.6);
        addRunes(x, y, 3, 12, 26, 1.1, 18, bl);
        post.heat(x, y, 44 * n, 0.45);
        break;
      case 'lavaWarn':
        addCinders(x, y, Math.round(6 * n), 26, 1.5, 22, em, -0.04, -1.4);
        addSparks(x, y, 4, 3.6, 12, em, 8, -Math.PI * 0.5, 1.2);
        post.heat(x, y, 50 * n, 0.5);
        break;
      case 'boneWarn':
        addSparks(x, y, Math.round(5 * n), 3.8, 11, lm, 8);
        addRunes(x, y, 2, 10, 22, 1.2, 15, lm);
        break;
      case 'seekShoot':
        addStars(x, y, 1, 6, 7, em, false);
        addSparks(x, y, Math.round(5 * n), 5.0, 12, bl, 5);
        addCinders(x, y, 2, 8, 1.4, 18, em);
        break;

      /* ── Small / Prep events ── */
      case 'hellblast':
        addStars(x, y, 2, 12, 9, bl, false);
        addSparks(x, y, Math.round(9 * n), 6.0, 16, bl, 5);
        addCinders(x, y, Math.round(4 * n), 14, 1.8, 26, bl);
        addSmoke(x, y, 2, 18, 28, 0.9, 24, bl);
        post.heat(x, y, 40 * n, 0.4);
        break;
      case 'fireblast':
        addStars(x, y, 2, 14, 9, em, false);
        addSparks(x, y, Math.round(10 * n), 6.2, 16, em, 5);
        addCinders(x, y, Math.round(5 * n), 16, 2.0, 28, em);
        addSmoke(x, y, 2, 20, 30, 1.0, 26, em);
        post.heat(x, y, 46 * n, 0.5);
        break;
      case 'bombArm':
        addGather(x, y, Math.round(9 * n), 32, 64, 12, bl);
        addRunes(x, y, 4, 24, 42, 1.8, 14, bl, true);
        addStars(x, y, 1, 6, 8, em, false);
        break;
      case 'beamCharge':
        addGather(x, y, Math.round(14 * n), 44, 98, 15, em);
        addRunes(x, y, 5, 34, 68, 2.0, 16, bl, true);
        post.heat(x, y, 60 * n, 0.6);
        break;
      case 'beamEnd':
        addCinders(x, y, Math.round(10 * n), 26, 2.0, 38, em, 0.02, -0.4);
        addSmoke(x, y, Math.round(5 * n), 24, 42, 1.1, 34, bl);
        addSparks(x, y, Math.round(6 * n), 4.0, 14, bl, 10);
        break;
      case 'rendWarn':
        addGather(x, y, Math.round(9 * n), 36, 78, 12, bl);
        addRunes(x, y, 4, 24, 50, 1.8, 15, bl, true);
        break;
      case 'dashWind':
        addGather(x, y, Math.round(10 * n), 36, 72, 12, bl);
        addRunes(x, y, 3, 24, 46, 1.8, 14, bl, true);
        post.heat(x, y, 44 * n, 0.4);
        break;
      case 'shieldHit':
        addStars(x, y, Math.round(3 * n), 16, 9, bl, false);
        addSparks(x, y, Math.round(11 * n), 6.4, 15, bl, 8);
        addRunes(x, y, 4, 14, 28, 2.2, 18, bl);
        break;
      case 'broHit':
        addStars(x, y, Math.round(3 * n), 16, 9, em, false);
        addSparks(x, y, Math.round(10 * n), 6.2, 15, bl, 6);
        addChips(x, y, Math.round(4 * n), false, 4.4, 24, bl, 8, -1.6);
        break;
      case 'seekSpawn':
        /* Never magenta; crisp crimson sparks & runes. */
        addRunes(x, y, 5, 16, 32, 2.0, 20, bl);
        addSparks(x, y, Math.round(10 * n), 5.0, 16, bl, 8);
        addCinders(x, y, 5, 18, 1.8, 26, em);
        break;
      case 'boneGo':
        addChips(x, y, Math.round(8 * n), true, 5.2, 26, lm, 8, -1.8);
        addSparks(x, y, Math.round(8 * n), 5.6, 14, lm, 6);
        addStars(x, y, 2, 12, 9, lm, false);
        break;
      case 'eyeOpen':
        addRunes(x, y, 5, 14, 28, 1.8, 20, bl);
        addSparks(x, y, Math.round(8 * n), 4.6, 14, bl, 6);
        break;
      case 'darken':
        addRunes(x, y, 7, 30, 72, 1.8, 26, sh, true);
        addGather(x, y, 10, 42, 88, 15, sh);
        break;

      /* ── Teleport column (folds in / opens out) ── */
      case 'teleOut': addColumn(x, y, true, n, phR); break;
      case 'teleIn': addColumn(x, y, false, n, phR); break;

      /* ── Middle events (no shock rings; crisp sparks, stars, chips, subtle warp) ── */
      case 'gigablast':
        addBloomCore(x, y, 4, bl);
        addStars(x, y, Math.round(3 * n), 18, 10, bl, true);
        addSparks(x, y, Math.round(13 * n), 6.4, 17, bl, 6);
        addCinders(x, y, Math.round(5 * n), 18, 2.0, 30, bl);
        addSmoke(x, y, 2, 22, 34, 1.0, 28, bl);
        post.heat(x, y, 50 * n, 0.55);
        break;
      case 'fireBurst':
        post.warp(x, y, 96 * n, 15, 3.6);
        post.heat(x, y, 70 * n, 0.7);
        addBloomCore(x, y, 4, bl);
        addStars(x, y, Math.round(4 * n), 24, 10, bl, true);
        addSparks(x, y, Math.round(20 * n), 7.0, 20, bl, 6);
        addCinders(x, y, Math.round(9 * n), 22, 2.3, 34, em);
        addSmoke(x, y, Math.round(4 * n), 24, 40, 1.2, 32, bl);
        break;
      case 'rayFire':
        post.warp(x, y, 88 * n, 14, 3.2);
        post.heat(x, y, 64 * n, 0.65);
        addBloomCore(x, y, 4, bl);
        addStars(x, y, Math.round(3 * n), 20, 9, bl, true);
        addSparks(x, y, Math.round(16 * n), 7.2, 18, bl, 6);
        addCinders(x, y, Math.round(7 * n), 20, 2.0, 30, bl);
        break;
      case 'boltStrike':
        post.warp(x, y, 104 * n, 16, 4.0);
        post.flash(0.24, RAMP.blood[6]);
        post.heat(x, y, 76 * n, 0.75);
        addBloomCore(x, y, 4, bl);
        addStars(x, y, Math.round(4 * n), 24, 10, bl, true);
        addSparks(x, y, Math.round(18 * n), 7.8, 19, bl, 6, -Math.PI * 0.5, 2.4, 0.08);
        addChips(x, y, Math.round(10 * n), false, 5.2, 30, bl, 10, -3.5);
        addCinders(x, y, Math.round(7 * n), 22, 2.0, 32, bl);
        addSmoke(x, y, Math.round(4 * n), 24, 38, 1.2, 32, bl);
        break;
      case 'broPunch':
        post.warp(x, y, 108 * n, 16, 4.2);
        post.heat(x, y, 74 * n, 0.7);
        addBloomCore(x, y, 4, em);
        addStars(x, y, Math.round(4 * n), 26, 10, em, true);
        addSparks(x, y, Math.round(20 * n), 7.6, 20, em, 8);
        addChips(x, y, Math.round(9 * n), false, 5.4, 30, bl, 12, -2.5);
        addCinders(x, y, Math.round(7 * n), 24, 2.2, 34, em);
        addSmoke(x, y, Math.round(4 * n), 24, 40, 1.2, 32, bl);
        break;
      case 'broSlash':
        post.warp(x, y, 96 * n, 14, 3.5);
        addBloomCore(x, y, 4, bl);
        addStars(x, y, Math.round(4 * n), 24, 10, bl, true);
        addSparks(x, y, Math.round(18 * n), 8.2, 18, bl, 6);
        addCinders(x, y, Math.round(7 * n), 22, 2.2, 32, bl);
        break;
      case 'slash':
        addStars(x, y, Math.round(3 * n), 18, 9, bl, false);
        addSparks(x, y, Math.round(14 * n), 7.8, 16, bl, 6);
        addCinders(x, y, Math.round(5 * n), 18, 2.0, 28, bl);
        break;
      case 'dashGo':
        post.warp(x, y, 82 * n, 13, 3.2);
        addStars(x, y, Math.round(3 * n), 18, 9, bl, false);
        addSparks(x, y, Math.round(16 * n), 7.4, 17, bl, 6);
        addCinders(x, y, Math.round(5 * n), 18, 2.0, 28, bl);
        break;
      case 'hexSet':
        addRunes(x, y, Math.round(8 * n), 16, 38, 2.0, 24, sh);
        addSparks(x, y, Math.round(11 * n), 5.0, 16, sh, 6);
        break;
      case 'boxClose':
        addChips(x, y, Math.round(12 * n), false, 4.8, 30, bl, 14, -2.0);
        addSparks(x, y, Math.round(10 * n), 5.6, 16, bl, 8);
        addSmoke(x, y, Math.round(4 * n), 24, 40, 1.1, 30, bl);
        post.warp(x, y, 82 * n, 14, 3.0);
        break;
      case 'boxOpen':
        addChips(x, y, Math.round(12 * n), false, 5.0, 30, bl, 14, -2.2);
        addCinders(x, y, Math.round(10 * n), 26, 2.0, 34, em);
        addSmoke(x, y, Math.round(4 * n), 24, 40, 1.1, 30, bl);
        break;
      case 'shieldUp':
        /* Quiet outside 34 px witch guard: no ring, no stars, no white over her. */
        addRunes(x, y, Math.round(6 * n), 38, 48, 1.8, 20, bl);
        addSparks(x, y, Math.round(8 * n), 4.6, 14, bl, 38);
        break;
      case 'shieldDown':
        post.warp(x, y, 92 * n, 14, 3.5);
        addRunes(x, y, Math.round(10 * n), 18, 36, 3.0, 24, bl);
        addSparks(x, y, Math.round(13 * n), 6.2, 17, bl, 10);
        addSmoke(x, y, 4, 24, 38, 1.1, 30, bl);
        break;
      case 'breakBeat':
        post.warp(x, y, 118 * n, 15, 3.8);
        addStars(x, y, Math.round(4 * n), 24, 10, phR, true);
        addRunes(x, y, 6, 18, 36, 2.4, 22, phR);
        addSparks(x, y, Math.round(14 * n), 6.6, 17, phR, 8);
        break;
      case 'heartDie':
        post.warp(x, y, 94 * n, 15, 3.6);
        addChips(x, y, Math.round(8 * n), true, 5.2, 28, lm, 10, -2.4);
        addSparks(x, y, Math.round(16 * n), 6.8, 19, bl, 6);
        addStars(x, y, 3, 20, 9, bl, true);
        addCinders(x, y, 6, 20, 2.0, 32, bl);
        break;
      case 'seekDie':
        post.warp(x, y, 88 * n, 14, 3.2);
        addChips(x, y, Math.round(6 * n), true, 5.0, 26, lm, 10, -2.2);
        addSparks(x, y, Math.round(16 * n), 6.6, 18, bl, 6);
        addStars(x, y, 3, 20, 9, bl, true);
        addCinders(x, y, 7, 22, 2.0, 32, em);
        break;
      case 'demonSpawn':
        addRunes(x, y, 8, 16, 34, 2.0, 22, sh);
        addSparks(x, y, Math.round(12 * n), 5.4, 17, sh, 6);
        break;
      case 'demonCharge':
        addSparks(x, y, Math.round(13 * n), 6.6, 16, sh, 6);
        addStars(x, y, 3, 18, 9, sh, false);
        addCinders(x, y, 5, 18, 2.0, 28, bl);
        post.warp(x, y, 70 * n, 13, 2.8);
        break;
      case 'soulsLoose':
        addSparks(x, y, Math.round(14 * n), 6.0, 19, sh, 8);
        addRunes(x, y, 6, 16, 36, 2.0, 24, lm);
        for (let i = 0; i < 6; i++) spawn(K_ASH, x + (rnd() - 0.5) * 36, y + (rnd() - 0.5) * 36, x, y, (rnd() - 0.5) * 2.2, -(1.8 + rnd() * 2), 34 + rnd() * 18, -0.04, 0.97, lm, i & 7, true);
        break;
      case 'lavaRise':
        post.warp(x, y, 96 * n, 15, 3.4);
        post.heat(x, y, 88 * n, 0.85);
        addSparks(x, y, Math.round(15 * n), 6.6, 19, em, 8, -Math.PI * 0.5, 1.6, 0.05);
        addCinders(x, y, Math.round(10 * n), 28, 2.2, 36, em, -0.04, -1.9);
        addSmoke(x, y, 4, 24, 40, 1.2, 32, em);
        break;
      case 'gravity':
        post.warp(x, y, 114 * n, 16, 3.6);
        addStars(x, y, 4, 24, 10, cd, true);
        addSparks(x, y, Math.round(15 * n), 6.0, 19, cd, 8);
        addRunes(x, y, 6, 18, 40, 2.0, 26, cd);
        break;
      case 'eyeFire':
        post.warp(x, y, 88 * n, 14, 3.2);
        post.heat(x, y, 62 * n, 0.65);
        addBloomCore(x, y, 4, bl);
        addStars(x, y, 3, 18, 9, bl, true);
        addSparks(x, y, Math.round(16 * n), 7.0, 17, bl, 6);
        addCinders(x, y, 6, 18, 2.0, 30, bl);
        break;

      /* ── Single-beat spectacle events (no shock rings) ── */
      case 'intro':
        /* Quiet outside 34 px witch guard: no ring, no stars, subtle rising embers & runes. */
        addRunes(x, y, 8, 40, 72, 1.8, 30, bl);
        addCinders(x, y, 12, 48, 1.6, 46, em, -0.03, -1.1, 38);
        break;
      case 'beamFire':
        post.warp(x, y, 165 * n, 20, 6.0);
        post.flash(0.42, RAMP.ember[6]);
        post.heat(x, y, 105 * n, 0.9);
        addBloomCore(x, y, 5, em);
        addStars(x, y, Math.round(5 * n), 30, 11, em, true);
        addSparks(x, y, Math.round(26 * n), 8.2, 22, em, 8);
        addCinders(x, y, Math.round(12 * n), 30, 2.4, 40, em);
        addSmoke(x, y, 5, 24, 44, 1.3, 34, bl);
        break;
      case 'wormSpawn':
        post.warp(x, y, 155 * n, 20, 5.2);
        post.heat(x, y, 90 * n, 0.75);
        addChips(x, y, Math.round(10 * n), true, 5.6, 32, lm, 12, -3.0);
        addChips(x, y, Math.round(8 * n), false, 4.8, 30, bl, 12, -2.4);
        addSparks(x, y, Math.round(20 * n), 7.4, 21, bl, 8);
        addCinders(x, y, 10, 28, 2.2, 38, bl);
        addSmoke(x, y, 6, 26, 46, 1.3, 36, bl);
        break;
      case 'wormDash':
        post.warp(x, y, 82 * n, 14, 3.2);
        addSparks(x, y, Math.round(15 * n), 6.8, 17, bl, 8);
        addChips(x, y, 6, true, 4.8, 26, lm, 10, -2.0);
        addSmoke(x, y, 4, 22, 36, 1.1, 30, bl);
        break;
      case 'brosSpawn':
        /* No magenta, no full-screen flash, no fat ring (F1 sends twice, once at each brother). */
        post.warp(x, y, 120 * n, 16, 4.2);
        addRunes(x, y, 8, 20, 44, 2.6, 28, bl);
        addSparks(x, y, Math.round(20 * n), 6.8, 22, bl, 10);
        addCinders(x, y, 10, 28, 2.2, 38, em);
        addSmoke(x, y, 5, 26, 44, 1.2, 34, bl);
        break;
      case 'death':
        post.warp(x, y, 160 * n, 20, 5.4);
        addChips(x, y, 10, true, 5.2, 32, lm, 12, -2.6);
        addChips(x, y, 7, false, 4.6, 28, bl, 12, -2.0);
        addCinders(x, y, 14, 34, 2.2, 44, bl);
        addSmoke(x, y, 6, 26, 46, 1.2, 38, bl);
        for (let i = 0; i < 10; i++) spawn(K_ASH, x + (rnd() - 0.5) * 32, y + (rnd() - 0.5) * 32, x, y, (rnd() - 0.5) * 2.2, -(2.0 + rnd() * 2), 42 + rnd() * 22, -0.04, 0.98, lm, i & 7, true);
        break;

      /* ── Large 3-beat events: gather -> strike -> 60-tick aftermath ── */
      case 'gigaBurst': scheduleBeat(B_GIGA, false, x, y, n, bl, 8, 60); break;
      case 'bombBurst': scheduleBeat(B_BOMB, false, x, y, n, bl, 8, 60); break;
      case 'rendCut': scheduleBeat(B_REND, false, x, y, n, bl, 7, 60); break;
      case 'pillarRise': scheduleBeat(B_PILLAR, false, x, y, n, bl, 8, 60); break;
      case 'hexClose': scheduleBeat(B_HEX, false, x, y, n, sh, 9, 60); break;

      /* ── Huge 3-beat events: at most one active at a time ── */
      case 'wake': scheduleBeat(B_WAKE, true, x, y, n, bl, 10, 58, true); break;
      case 'phase':
        /* Deduplicate phase so it fires strictly once and leaves nothing after 70 ticks. */
        if (curT - phaseLastT < 1.2) break;
        phaseLastT = curT;
        scheduleBeat(B_PHASE, true, x, y, n, phR, 6, 60, true);
        break;
      case 'desperation': scheduleBeat(B_DESP, true, x, y, n, bl, 12, 60); break;
      case 'break': scheduleBeat(B_BREAK, true, x, y, n, phR, 12, 58); break;
      case 'win': scheduleBeat(B_WIN, true, x, y, n, lm, 10, 180); break;
      case 'wormDie': scheduleBeat(B_WORMDIE, true, x, y, n, bl, 12, 60); break;
      case 'broDie': scheduleBeat(B_BRODIE, true, x, y, n, em, 12, 60); break;
    }
    spawnQuiet = 0;
  }

  function begin(f: Frame, L: Layers): void {
    if (hasT && f.t < curT - 1e-4) reset();
    frame = f;
    curT = f.t;
    hasT = true;
    if (!attached) {
      attached = true;
      L.light.addChild(glow);
      /* All shock rings live on L.front (never L.light) so they stay crisp 2 px lines without bloom discs. */
      for (let i = 0; i < RINGS; i++) L.front.addChild(rings[i].q.view);
      L.front.addChild(solid);
    }
  }

  function end(): void {
    const f = frame;
    if (!f) return;
    const now = f.t, still = f.still;

    stepBeats(now, still);

    /* Update thin shock rings strictly from fight clock f.t. */
    for (let i = 0; i < RINGS; i++) {
      const r = rings[i];
      if (!r.active) continue;
      const age = (now - r.startT) * 60;
      if (age >= r.life) { r.active = false; r.q.view.visible = false; continue; }
      const k = Math.max(0, age) / r.life;
      const ease = 1 - (1 - k) * (1 - k);
      const rad = r.r0 + (r.r1 - r.r0) * ease;
      const thick = 2.0 - k * 0.8;
      /* Inner falloff strictly <= 12 px at step 2 (<= 6 px for dark hurt ring). */
      const innerW = r.dark ? Math.min(6, Math.max(3, rad * 0.16)) : Math.min(12, Math.max(4, rad * 0.14));
      const pad = Math.ceil(rad + 4);
      const u = r.q.u;
      u.uCenter[0] = Math.round(r.x);
      u.uCenter[1] = Math.round(r.y);
      u.uParams[0] = rad;
      u.uParams[1] = thick;
      u.uParams[2] = innerW;
      u.uParams[3] = k;
      u.uTime = now;
      r.q.rect(Math.round(r.x) - pad, Math.round(r.y) - pad, pad * 2, pad * 2);
      r.q.view.visible = true;
    }

    /* Update 900-particle pool strictly from fight clock f.t with witch (34 px) and soul (24 px / 6 tick) guards. */
    const af = atlas.f;
    const checkSoul = (now - soulT) * 60 < 150;
    let glowLive = 0, solidLive = 0;

    for (let i = 0; i < N; i++) {
      const lf = plife[i];
      if (lf <= 0) continue;
      const p = parts[i];
      const t = Math.max(0, (now - pstartT[i]) * 60);
      if (t >= lf) {
        plife[i] = 0;
        p.x = p.y = -9999;
        continue;
      }

      const stepDt = Math.max(0, t - pt[i]);
      pt[i] = t;
      const u = t / lf;
      const k = pkind[i];

      if (!still && stepDt > 0.001) {
        const subSteps = stepDt > 1.5 ? Math.min(16, Math.ceil(stepDt)) : 1;
        const h = stepDt / subSteps;
        const d = Math.pow(pdrag[i], h);
        for (let s = 0; s < subSteps; s++) {
          vx[i] *= d;
          vy[i] = vy[i] * d + pgr[i] * h;
          if (k === K_CINDER) {
            vx[i] += Math.sin((t - stepDt + (s + 1) * h) * 0.16 + psway[i]) * 0.045 * h;
          } else if (k === K_ASH) {
            vx[i] += (Math.sin((t - stepDt + (s + 1) * h) * 0.12 + psway[i]) * 0.09 + 0.025) * h;
          }
          px[i] += vx[i] * h;
          py[i] += vy[i] * h;
        }
      }

      const edx = px[i] - ox[i], edy = py[i] - oy[i];
      const ed2 = edx * edx + edy * edy;

      /* Witch guard: inside 34 px of intro/wake/cast/phase/shieldUp no star, no bloom core, no >step 5 particle. */
      if (pquiet[i] && ed2 < 1156) {
        if (i < NG || k === K_STAR || k === K_BLOOM) {
          p.x = p.y = -9999;
          if (k === K_GATHER) plife[i] = 0;
          continue;
        }
      }

      /* Soul visibility guard: within 24 px of event centre or hurt soul no particle draws past 6 ticks. */
      if (t > 6) {
        if (ed2 < 576) {
          p.x = p.y = -9999;
          if (k === K_GATHER) plife[i] = 0;
          continue;
        }
        if (checkSoul) {
          const sdx = px[i] - soulX, sdy = py[i] - soulY;
          if (sdx * sdx + sdy * sdy < 576) {
            p.x = p.y = -9999;
            continue;
          }
        }
      }

      /* Select 1:1 world-px texture cell and ramp step. */
      let tex: Texture;
      let step: number;
      if (k === K_SPARK || k === K_GATHER) {
        const vxi = vx[i], vyi = vy[i], sp2 = vxi * vxi + vyi * vyi;
        const dir = (Math.round(Math.atan2(vyi, vxi) / TAU * 16) + 16) & 15;
        if (sp2 > 1.6) {
          const row = sp2 > 26 && u < 0.5 ? 2 : sp2 > 6.5 ? 1 : 0;
          tex = af[row][dir];
        } else {
          tex = af[5][u < 0.55 ? 9 : 8];
        }
        step = k === K_GATHER
          ? (u < 0.3 ? 4 : u < 0.65 ? 5 : u < 0.88 ? 6 : 7)
          : (u < 0.16 ? 7 : u < 0.42 ? 6 : u < 0.68 ? 5 : u < 0.86 ? 4 : 3);
      } else if (k === K_STAR) {
        const sub = psub[i];
        const base = (sub >= 2 ? 6 : 0) + ((sub & 1) ? 3 : 0);
        tex = af[4][base + Math.min(2, (u * 3) | 0)];
        step = u < 0.45 ? 7 : u < 0.78 ? 6 : 5;
      } else if (k === K_BLOOM) {
        tex = af[4][12 + Math.min(2, (u * 3) | 0)];
        step = u < 0.5 ? 7 : 6;
      } else if (k === K_CINDER) {
        const sz = psub[i];
        const col = u > 0.76 ? 8 : sz >= 2 && u < 0.32 ? 10 : 9;
        tex = af[5][col];
        step = 7 - Math.min(5, (u * 6) | 0);
      } else if (k === K_SMOKE) {
        /* Torn 3-step smoke wisps already baked in RAMP.blood[1..3]; tint white to keep exact steps. */
        tex = af[3][(psub[i] % 3) * 5 + Math.min(4, (u * 5) | 0)];
        step = -2;
      } else if (k === K_RUNE) {
        tex = af[5][(psub[i] + ((t / 6) | 0)) & 7];
        step = u < 0.3 ? 5 : u < 0.65 ? 4 : 3;
      } else if (k === K_BRICK) {
        tex = af[6][(psub[i] + ((t / 4) | 0)) & 7];
        step = u < 0.35 ? 4 : u < 0.72 ? 3 : 2;
      } else if (k === K_BONE) {
        tex = af[6][8 + ((psub[i] + ((t / 4) | 0)) & 7)];
        step = u < 0.35 ? 7 : u < 0.68 ? 6 : 5;
      } else {
        tex = af[7][(psub[i] + ((t / 5) | 0)) & 7];
        step = pramp[i] === RAMP_IDX.blood
          ? (u < 0.28 ? 4 : u < 0.62 ? 3 : 2)
          : (u < 0.22 ? 6 : u < 0.50 ? 5 : u < 0.78 ? 4 : 3);
      }

      if (pquiet[i] && step > 5) step = 5;

      if (p.texture !== tex) p.texture = tex;
      if (pstage[i] !== step) {
        pstage[i] = step;
        p.tint = step === -2 ? 0xffffff : RAMP_ARR[pramp[i]][step];
      }
      p.x = Math.round(px[i]) - 8;
      p.y = Math.round(py[i]) - 8;

      if (i < NG) glowLive++;
      else solidLive++;
    }

    glow.visible = glowLive > 0;
    solid.visible = solidLive > 0;
  }

  function release(): void {
    for (const c of [glow, solid]) {
      const gpu = (c as any)._gpuData as Record<string, any> | undefined;
      const idx = gpu ? Object.values(gpu).map((d) => d?.geometry?.indexBuffer) : [];
      c.destroy();
      for (const b of idx) b?.destroy();
    }
    for (const r of rings) r.q.destroy();
    for (const row of atlas.f) for (const t of row) t.destroy(false);
    atlas.tex.destroy(true);
  }

  return {
    begin,
    end,
    event,
    reset,
    heat: (x, y, r, p) => post.heat(x, y, r, p),
    release
  };
}
