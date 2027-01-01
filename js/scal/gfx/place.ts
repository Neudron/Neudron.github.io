/* The Calamitas arena: smoky fire rivers outside (SCalFireBGShader-inspired two-scale warped smoke), 16x16 runic brimstone
   brick, 8 px studded brimstone wall with lit top-left bevels + 6 px dark moat, black interior with torn wall smoke,
   cinders, phase burn wave, desperation surge, win ash die-down, and full Part.reset(). */
import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { pix, quad, quadSrc, type Quad } from '../../exo/gfx/post.ts';
import { PLACE, RAMP, type Ev, type Frame, type Layers, type Place } from './types.ts';

/* ── shared textures (built once, freed on release) ── */

const ASH_HEX: readonly number[] = [0x060608, 0x101013, 0x1E1E23, 0x323238, 0x4C4C54, 0x6B6B74, 0x919199, 0xBFBFCA];

/** 8x5 nearest palette texture: rows 0..3 = RAMP[PLACE[0..3]], row 4 = ash */
function makePaletteTex(): Texture {
  return pix(8, 5, (g) => {
    const d = g.createImageData(8, 5), px = d.data;
    const rows = [...PLACE.map((id) => RAMP[id]), ASH_HEX];
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 8; x++) {
        const c = rows[y][x], o = (y * 8 + x) * 4;
        px[o] = (c >> 16) & 255;
        px[o + 1] = (c >> 8) & 255;
        px[o + 2] = c & 255;
        px[o + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
  }, false, false);
}

/** 256x256 seamless fire noise loaded from Infernum's GrayscaleWater.png, seeded with a wave fallback until decode completes */
function makeFireNoise(): { src: CanvasSource; destroy(): void } {
  const N = 256, c = document.createElement('canvas'); c.width = N; c.height = N;
  const g = c.getContext('2d')!, d = g.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    const v = y / N * Math.PI * 2;
    for (let x = 0; x < N; x++) {
      const u = x / N * Math.PI * 2;
      const w = 0.45 + 0.28 * Math.sin(v * 2 + Math.sin(u * 2) * 1.1) + 0.16 * Math.cos(v * 4 - u + Math.sin(u * 3) * 0.7) + 0.11 * Math.sin(v * 6 + u * 2);
      const b = Math.max(0, Math.min(255, Math.round(w * 255))), o = (y * N + x) * 4;
      d.data[o] = b; d.data[o + 1] = b; d.data[o + 2] = b; d.data[o + 3] = 255;
    }
  }
  g.putImageData(d, 0, 0);
  const src = new CanvasSource({ resource: c, scaleMode: 'linear', addressMode: 'repeat' });
  let alive = true;
  const im = new Image();
  im.onload = () => { if (!alive) return; g.drawImage(im, 0, 0, N, N); src.update(); };
  im.src = 'img/act4/scal/fire-noise.png';
  return { src, destroy() { alive = false; src.destroy(); } };
}

/* 5 pixel-art alchemical runes (11x11 inside 16x16), redrawn as crisp pixels from Infernum's Symbols + film frames */
const RUNES: readonly string[][] = [
  /* 1: horseshoe Omega (Ω) */
  [
    '................',
    '................',
    '.....#####......',
    '....##...##.....',
    '...##.....##....',
    '...#.......#....',
    '...#.......#....',
    '...#.......#....',
    '....#.....#.....',
    '.....#...#......',
    '.....#...#......',
    '...###...###....',
    '................',
    '................',
    '................',
    '................'
  ],
  /* 2: brimstone / Leviathan cross */
  [
    '................',
    '.......#........',
    '.....#####......',
    '.......#........',
    '....#######.....',
    '.......#........',
    '.......#........',
    '...###.#.###....',
    '..#...###...#...',
    '..#....#....#...',
    '..#...#.#...#...',
    '...###...###....',
    '................',
    '................',
    '................',
    '................'
  ],
  /* 3: triangle (Δ / Fire) */
  [
    '................',
    '................',
    '.......#........',
    '......###.......',
    '......#.#.......',
    '.....##.##......',
    '.....#...#......',
    '....##...##.....',
    '....#.....#.....',
    '...##.....##....',
    '...#.......#....',
    '..###########...',
    '................',
    '................',
    '................',
    '................'
  ],
  /* 4: fire triangle (sulfur: upward triangle over cross) */
  [
    '................',
    '................',
    '.......#........',
    '......#.#.......',
    '.....#...#......',
    '....#.....#.....',
    '...#.......#....',
    '...#########....',
    '.......#........',
    '.....#####......',
    '.......#........',
    '.......#........',
    '................',
    '................',
    '................',
    '................'
  ],
  /* 5: salt (circle with horizontal bar) */
  [
    '................',
    '................',
    '.....#####......',
    '....##...##.....',
    '...#.......#....',
    '..##.......##...',
    '..#.........#...',
    '..###########...',
    '..#.........#...',
    '..##.......##...',
    '...#.......#....',
    '....##...##.....',
    '.....#####......',
    '................',
    '................',
    '................'
  ]
];

/** 96x16 nearest atlas: 6 tiles of 16x16 (tile 0 = plain brick, 1..5 = runic bricks).
 *  Alpha is always 255 so premultiplied canvas upload preserves RGB: R = rune, G = mortar joint, B = relief (255 hi, 128 mid, 0 lo) */
function makeBrickAtlas(): Texture {
  return pix(96, 16, (g) => {
    const d = g.createImageData(96, 16), px = d.data;
    for (let t = 0; t < 6; t++) {
      const rune = t > 0 ? RUNES[t - 1] : null;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const r = rune && rune[y][x] === '#' ? 255 : 0;
          const joint = x === 0 || y === 0 ? 255 : 0;
          const bevel = !joint && ((y === 1 && x < 15) || (x === 1 && y < 15));
          const shade = !joint && (y === 15 || x === 15);
          const b = bevel ? 255 : shade ? 0 : 128;
          const o = (y * 96 + t * 16 + x) * 4;
          px[o] = r; px[o + 1] = joint; px[o + 2] = b; px[o + 3] = 255;
        }
      }
    }
    g.putImageData(d, 0, 0);
  }, false, false);
}

/** 16x4 pixel atlas for cinders: 2x2, 2x1, 1x2, and 1x3 vertical streak */
function makeCinderAtlas(): { tex: Texture; frames: Texture[] } {
  const tex = pix(16, 4, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(1, 1, 2, 2);   /* 2x2 ember */
    g.fillRect(5, 1, 2, 1);   /* 2x1 ember */
    g.fillRect(9, 1, 1, 2);   /* 1x2 ember */
    g.fillRect(13, 0, 1, 3);  /* 1x3 streak */
  });
  const frames = [0, 1, 2, 3].map((i) => new Texture({ source: tex.source, frame: new Rectangle(i * 4, 0, 4, 4) }));
  return { tex, frames };
}

/* ── shared GLSL helpers for both background and additive light quads ── */

const COMMON = `
uniform sampler2D uNoise, uBrick, uPal;
uniform vec4 uBox;       /* x0, y0, x1, y1 (world px) */
uniform vec4 uP0;        /* flowT, breathT, rage (0..7), desp (0..1) */
uniform vec4 uP1;        /* dark (0..1), trans (0..1), winK (0..1), calm (0|1) */
uniform vec4 uP2;        /* pulseK (0..1), curPh (0..3), prevPh (0..3), 0 */

float hash21(vec2 c) {
  c = fract(c * vec2(234.34, 435.345));
  c += dot(c, c + 34.23);
  return fract(c.x * c.y);
}

vec3 palAt(int idx, float row) {
  float u = (float(clamp(idx, 0, 7)) + 0.5) / 8.0;
  float v = (row + 0.5) / 5.0;
  return texture(uPal, vec2(u, v)).rgb;
}

vec3 rampStep(int idx, float useNew, float winK) {
  vec3 cPrev = palAt(idx, uP2.z);
  vec3 cNew = palAt(idx, uP2.y);
  vec3 c = mix(cPrev, cNew, useNew);
  return winK > 0.001 ? mix(c, palAt(idx, 4.0), winK) : c;
}

/* flat steps along ramp with ordered Bayer dither only in a narrow edge strip */
vec3 quantRamp(float v, float maxStep, float useNew, float winK, float b4) {
  float s = clamp(v, 0.0, maxStep);
  float fl = floor(s);
  float fr = s - fl;
  float edge = clamp((fr - 0.72) / 0.28, 0.0, 1.0);
  int idx = int(fl) + (edge > b4 ? 1 : 0);
  return rampStep(min(idx, int(maxStep)), useNew, winK);
}

vec2 rot2(vec2 v, float c, float s) { return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }

/* Two-scale warped smoke rivers (200-400 px long forking plumes separated by wide dark voids).
   Oblique rotations break GrayscaleWater's internal 4-way mirror symmetry so no eyes or mirror seams form. */
float fireField(vec2 p, float flowT, float desp) {
  /* slow oblique domain warp so rivers curve, fork and dissolve without symmetry */
  vec2 wp1 = rot2(p, 0.94, 0.34);
  vec2 wp2 = rot2(p, 0.82, -0.57);
  float wX = texture(uNoise, vec2(wp1.x / 640.0 + 0.17, wp1.y / 430.0 + 0.31) + vec2(flowT * 0.014, -flowT * 0.022)).r;
  float wY = texture(uNoise, vec2(wp2.x / 510.0 + 0.63, wp2.y / 390.0 + 0.11) + vec2(-flowT * 0.018, flowT * 0.026)).r;
  vec2 q = p + vec2((wX - 0.5) * 125.0, (wY - 0.5) * 145.0);

  /* coarse dark-void envelope: wide dark gaps let whole regions go black for seconds */
  vec2 eq1 = rot2(q, 0.91, -0.41);
  vec2 eq2 = rot2(q, 0.77, 0.64);
  float e1 = texture(uNoise, vec2(eq1.x / 790.0 + 0.09, eq1.y / 530.0 + 0.43) + vec2(flowT * 0.011, -flowT * 0.028)).r;
  float e2 = texture(uNoise, vec2(eq2.x / 670.0 + 0.57, eq2.y / 470.0 + 0.19) + vec2(-flowT * 0.016, flowT * 0.021)).r;
  float env = smoothstep(mix(0.40, 0.35, desp), mix(0.86, 0.82, desp), (e1 + e2) * 0.5);

  /* medium smoky rivers (200-400 px long): obliquely rotated counter-sliding copies, summed & cubed */
  vec2 rq1 = rot2(q, 0.97, 0.24);
  vec2 rq2 = rot2(q, 0.87, -0.49);
  float n1 = texture(uNoise, vec2(rq1.x / 470.0 + 0.13, rq1.y / 290.0 + 0.22) + vec2(flowT * 0.008, flowT * 0.044)).r;
  float n2 = texture(uNoise, vec2(rq2.x / 380.0 + 0.47, rq2.y / 240.0 + 0.61) + vec2(-flowT * 0.019, -flowT * 0.036)).r;
  float plume = pow(max((n1 + n2) * mix(0.56, 0.59, desp), 0.0), 3.0);

  /* fine oblique smoke wisp curl for forking tendrils */
  vec2 cq = rot2(q, 0.71, 0.70);
  float curl = texture(uNoise, vec2(cq.x / 235.0 + 0.29, cq.y / 175.0 + 0.14) + vec2(flowT * 0.024, -flowT * 0.031)).r;
  return env * plume * (0.65 + 0.65 * curl);
}

/* phase turn wave spreading outward from the box with a two-octave torn noise front */
void phaseWave(vec2 p, float dOut, out float useNew, out float frontHot) {
  float trans = uP1.y, calm = uP1.w, pulse = uP2.x;
  float nA = texture(uNoise, p * vec2(1.0 / 210.0, 1.0 / 135.0) + vec2(0.17, -uP0.x * 0.04)).r;
  float nB = texture(uNoise, p * vec2(1.0 / 92.0, 1.0 / 68.0) + vec2(0.61, uP0.x * 0.07)).r;
  float torn = dOut + (nA * 0.65 + nB * 0.35 - 0.5) * 104.0;
  if (trans >= 0.999) {
    useNew = 1.0;
    frontHot = 0.0;
  } else {
    float frontR = trans * 460.0 - 24.0;
    float diff = torn - frontR;
    useNew = diff < 0.0 ? 1.0 : 0.0;
    float band = 1.0 - smoothstep(0.0, 24.0, abs(diff));
    frontHot = band * (1.0 - smoothstep(0.86, 1.0, trans)) * (calm > 0.5 ? 0.32 : 0.78);
  }
  if (pulse > 0.001) {
    float pR = (1.0 - pulse) * 440.0;
    float pBand = 1.0 - smoothstep(0.0, 20.0, abs(torn - pR));
    frontHot = max(frontHot, pBand * pulse * (calm > 0.5 ? 0.28 : 0.65));
  }
}

/* evaluate the 8 px studded brimstone brick wall around the box; returns x=step (0..6), y=light core (0..1), z=insideFrame (0|1) */
vec3 frameEval(vec2 p) {
  float x0 = uBox.x, y0 = uBox.y, x1 = uBox.z, y1 = uBox.w;
  float bx = p.x, by = p.y;
  bool inL = bx >= x0 - 8.0 && bx < x0;
  bool inR = bx >= x1 && bx < x1 + 8.0;
  bool inT = by >= y0 - 8.0 && by < y0;
  bool inB = by >= y1 && by < y1 + 8.0;
  bool spanX = bx >= x0 - 8.0 && bx < x1 + 8.0;
  bool spanY = by >= y0 - 8.0 && by < y1 + 8.0;
  if (!((inL || inR) && spanY) && !((inT || inB) && spanX)) return vec3(0.0);

  float rageK = clamp(uP0.z / 7.0, 0.0, 1.0);
  float breath = 0.5 + 0.5 * sin(uP0.y * 1.8);
  float winK = uP1.z;

  /* 4 cut-stone cornerstones with 45-degree chamfered outer bevel */
  bool corner = (inL || inR) && (inT || inB);
  if (corner) {
    float cx = inL ? (x0 - 1.0 - bx) : (bx - x1);
    float cy = inT ? (y0 - 1.0 - by) : (by - y1);
    if (cx + cy >= 12.0) return vec3(0.0); /* chamfered stone corner */
    if (cx < 0.5 && cy < 0.5) {
      float lipS = mix(4.6 + breath * 0.4, 5.8, rageK) * (1.0 - winK * 0.6);
      return vec3(lipS, rageK * 0.45 * (1.0 - winK), 1.0);
    }
    if (cx + cy >= 10.5) return vec3(0.4, 0.0, 1.0);
    if (cx + cy >= 9.5) return vec3((inL || inT) ? 3.5 : 1.5, 0.0, 1.0);
    /* diagonal carved miter seam glows hotter with f.rage */
    if (abs(cx - cy) < 0.5 && cx >= 1.5 && cx <= 5.5) {
      float jS = mix(0.9, 5.4, rageK) * (1.0 - winK * 0.5);
      return vec3(jS, rageK * 0.55 * (1.0 - winK), 1.0);
    }
    /* corner stud centered at (3.5, 3.5) with lit top-left highlight */
    float dx = (inL ? (3.5 - cx) : (cx - 3.5));
    float dy = (inT ? (3.5 - cy) : (cy - 3.5));
    float r2 = dx * dx + dy * dy;
    if (r2 < 2.2) {
      float tl = (dx < 0.0 && dy < 0.0) ? 4.35 : (dx + dy < 0.3) ? 3.55 : 2.35;
      return vec3((tl + breath * 0.25 + rageK * 0.8) * (1.0 - winK * 0.4), 0.0, 1.0);
    }
    /* top-left lit stone bevel vs bottom-right shaded stone */
    bool litEdge = (inL && cx > 5.5) || (inT && cy > 5.5) || (inR && cx < 1.5) || (inB && cy < 1.5);
    return vec3((litEdge ? 3.2 : 2.15) * (1.0 - winK * 0.25), 0.0, 1.0);
  }

  /* straight walls: d = 0..7 from inner box edge outward, u = 0..7 repeating every 8 px */
  float d = inL ? (x0 - 1.0 - bx) : inR ? (bx - x1) : inT ? (y0 - 1.0 - by) : (by - y1);
  float along = (inL || inR) ? (by - y0) : (bx - x0);
  float u = mod(floor(along), 8.0);
  float seg = floor(along / 8.0);
  float wave = 0.5 + 0.5 * sin(uP0.y * 1.8 + seg * 0.32);

  /* world-oriented local offsets inside the 8x8 brick (lx left->right, ly top->bottom) */
  float lx = inL ? (7.0 - d) : inR ? d : u;
  float ly = inT ? (7.0 - d) : inB ? d : u;

  /* 1 px hot inner lip sitting exactly on the box border */
  if (d < 0.5) {
    float lipS = mix(4.6 + wave * 0.5, 5.9, rageK) * (1.0 - winK * 0.6);
    return vec3(lipS, mix(0.0, 0.55, rageK) * (1.0 - winK), 1.0);
  }
  /* 1 px crisp dark outer outline separating the masonry wall from the 6 px moat */
  if (d > 6.5) return vec3(0.35, 0.0, 1.0);
  /* 1 px recessed mortar joint every 8 px: dark at rest, burns hotter with f.rage */
  if (u < 0.5) {
    float jS = mix(0.65, 5.4, rageK) * (1.0 - winK * 0.55);
    return vec3(jS, rageK * 0.58 * (1.0 - winK), 1.0);
  }

  /* prominent round raised stud centered at (u=4, d=3.5) with crisp lit top-left highlight */
  float sdx = lx - (inL ? 3.5 : inR ? 3.5 : 4.0);
  float sdy = ly - (inT ? 3.5 : inB ? 3.5 : 4.0);
  float sr2 = sdx * sdx + sdy * sdy;
  if (sr2 <= 2.35) {
    /* lit top-left crescent (step 4), mid body (step 3), shaded bottom-right (step 1.8) */
    float sStep = (sdx <= -0.2 && sdy <= -0.2) ? 4.35
                : (sdx + sdy <= 0.15) ? 3.55
                : (sdx + sdy <= 1.2) ? 2.65
                : 1.45;
    sStep = (sStep + wave * 0.25 + rageK * 0.75) * (1.0 - winK * 0.35);
    return vec3(sStep, 0.0, 1.0);
  }
  /* cast shadow below-right of stud for 3D relief */
  if (sr2 <= 4.6 && sdx > -0.2 && sdy > -0.2 && (sdx + sdy) > 1.0) {
    return vec3(1.15, 0.0, 1.0);
  }

  /* solid brimstone stone course (steps 2 to 4): top-left lit bevel (step 3.3), stone body (step 2.3), bottom-right shade (step 1.4) */
  bool isTopBevel = (inT && d > 5.5) || (inB && d < 1.5) || ((inL || inR) && u < 1.5);
  bool isLeftBevel = (inL && d > 5.5) || (inR && d < 1.5) || ((inT || inB) && u < 1.5);
  bool isBotBevel = (inT && d < 1.5) || (inB && d > 5.5) || ((inL || inR) && u > 6.5);
  bool isRightBevel = (inL && d < 1.5) || (inR && d > 5.5) || ((inT || inB) && u > 6.5);
  float brickVar = (hash21(vec2(seg, inL ? 1.0 : inR ? 2.0 : inT ? 3.0 : 4.0)) - 0.5) * 0.24;
  float stone = (isTopBevel || isLeftBevel) ? (3.25 + wave * 0.25)
              : (isBotBevel || isRightBevel) ? 1.45
              : (2.35 + brickVar + wave * 0.18);
  return vec3(stone * (1.0 - winK * 0.25), 0.0, 1.0);
}
`;

const BG_FRAG = COMMON + `
void main() {
  vec2 p = floor(vP) + 0.5;
  float b4 = bayer(p);
  float x0 = uBox.x, y0 = uBox.y, x1 = uBox.z, y1 = uBox.w;
  float flowT = uP0.x, desp = uP0.w, dark = uP1.x, winK = uP1.z;

  /* inside the fight box: pure black, torn wall smoke <= step 2 gone 60 px in, low bottom 40 px glow */
  if (p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) {
    float vis = (1.0 - dark) * (1.0 - winK);
    if (vis <= 0.01) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
    float dL = p.x - x0, dR = x1 - p.x, dT = p.y - y0, dB = y1 - p.y;
    float dWall = min(min(dL, dR), min(dT, dB));
    if (dWall >= 60.0) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }

    /* torn drifting wisps hugging the walls */
    float nA = texture(uNoise, vec2(p.x / 180.0 + flowT * 0.018, p.y / 115.0 + flowT * 0.045)).r;
    float nB = texture(uNoise, vec2(p.x / 95.0 - flowT * 0.025 + 0.31, p.y / 85.0 + flowT * 0.032)).r;
    float wisp = nA * 0.58 + nB * 0.42;
    float tornDist = dWall + (0.55 - wisp) * 46.0;
    float wallMask = clamp(1.0 - tornDist / 56.0, 0.0, 1.0);
    float smoke = wallMask * smoothstep(0.38, 0.82, wisp) * 1.95;

    /* subtle low glow along the bottom 40 px */
    float botGlow = 0.0;
    if (dB < 40.0) {
      float bFade = clamp(1.0 - (dB + (0.5 - nA) * 16.0) / 40.0, 0.0, 1.0);
      botGlow = pow(bFade, 1.4) * (1.25 + nB * 0.70);
    }
    float v = min(2.0, max(smoke, botGlow)) * vis;
    if (v <= 0.16) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
    float fl = floor(v);
    float edge = clamp((v - fl - 0.58) / 0.42, 0.0, 1.0);
    int idx = int(fl) + (edge > b4 ? 1 : 0);
    vec3 col = idx <= 0 ? vec3(0.0) : rampStep(min(idx, 2), 1.0, winK);
    frag = vec4(col, 1.0);
    return;
  }

  /* distance outside the box: 0..8 = studded brick frame, 8..14 = 6 px dark gap before the fire starts */
  vec2 dBoxV = max(max(vec2(x0, y0) - p, p - vec2(x1, y1)), vec2(0.0));
  float dCheb = max(dBoxV.x, dBoxV.y);
  float dOut = length(dBoxV);
  float useNew, frontHot;
  phaseWave(p, dOut, useNew, frontHot);

  /* 8 px studded brimstone wall */
  vec3 fr = frameEval(p);
  if (fr.z > 0.5) {
    float curLook = useNew > 0.5 ? uP2.y : uP2.z;
    /* keep look 1 (ember) deep scarlet rather than orange */
    float capF = abs(curLook - 1.0) < 0.5 ? 4.0 : 6.0;
    float stepV = min(capF, fr.x + frontHot * 1.1);
    frag = vec4(quantRamp(stepV, capF, useNew, winK, b4), 1.0);
    return;
  }

  /* 6 px dark gap outside the frame (dCheb 8..14), fire fades in smoothly beyond 14 px */
  float gapMask = smoothstep(13.5, 22.0, dCheb);
  float fireV = fireField(p, flowT, desp) * gapMask * (1.0 - winK * 0.88);

  /* calibrate steps outside box: ~60% step 0-1, ~25% step 2, ~11% step 3, ~3.5% step 4, <=0.5% step 5 (desp: >=45% s0-1, <=1% s5) */
  float curLook = useNew > 0.5 ? uP2.y : uP2.z;
  bool isEmber = abs(curLook - 1.0) < 0.5;
  /* cap main river body near step 4; only thin hottest cores nudge into step 5 (never in ember, <=1% even in desperation) */
  float bodyScale = isEmber ? 3.98 : mix(4.24, 3.88, desp);
  float fireStep = pow(clamp(fireV * (isEmber ? 1.66 : mix(1.48, 1.32, desp)), 0.0, 1.25), isEmber ? 0.64 : 0.68) * bodyScale;
  fireStep = min(4.15, fireStep);
  if (!isEmber) fireStep += smoothstep(mix(0.84, 1.04, desp), mix(1.18, 1.42, desp), fireV) * 0.85;
  float maxFire = isEmber ? 4.0 : 5.0;
  fireStep = min(maxFire, fireStep + frontHot * (isEmber ? 1.6 : 2.0));

  /* 16x16 brimstone brick wall + alchemical runes (~1 in 5 blocks, world-px seeded) */
  vec2 cell = floor(p / 16.0);
  vec2 loc = floor(p) - cell * 16.0;
  float h = hash21(cell);
  int tile = h < 0.21 ? (1 + int(floor(hash21(cell + vec2(17.3, 9.1)) * 5.0))) : 0;
  vec2 bUV = (vec2(float(tile) * 16.0, 0.0) + loc + 0.5) / vec2(96.0, 16.0);
  vec4 brick = texture(uBrick, bUV);

  float outStep = fireStep;
  float maxS = maxFire;
  /* faint masonry joints and subtle stone bevel */
  float masonry = mix(0.85, 0.35, smoothstep(2.0, 4.0, fireStep)) * smoothstep(8.0, 14.0, dCheb);
  if (brick.g > 0.5) {
    outStep = max(0.0, outStep - 0.32 * masonry);
  } else if (brick.b > 0.75) {
    outStep = min(maxFire, outStep + 0.14 * masonry);
  } else if (brick.b < 0.25) {
    outStep = max(0.0, outStep - 0.16 * masonry);
  } else {
    outStep = clamp(outStep + (hash21(cell + 3.7) - 0.5) * 0.12 * masonry, 0.0, maxFire);
  }

  /* carved alchemical runes: dim at step 3 when dark (skip cells encroaching on the 6 px moat), brighter where a river passes */
  vec2 cellMid = cell * 16.0 + 8.0;
  vec2 dCellV = max(max(vec2(x0, y0) - cellMid, cellMid - vec2(x1, y1)), vec2(0.0));
  float cellClear = max(dCellV.x, dCellV.y);
  if (brick.r > 0.5 && cellClear >= 19.0) {
    float runeDim = mix(2.75, 1.15, winK);
    float riverBoost = smoothstep(2.2, 4.1, fireStep) * (isEmber ? 1.25 : mix(1.85, 1.45, desp));
    float runeCap = isEmber ? 4.0 : mix(4.85, 4.35, desp);
    float runeLit = min(runeCap, runeDim + riverBoost + frontHot * 1.0);
    outStep = max(outStep, runeLit);
    maxS = max(maxS, isEmber ? 4.0 : 5.0);
  }

  /* torn hot front of phase turn */
  if (frontHot > 0.42) maxS = max(maxS, isEmber ? 4.0 : 5.0);

  frag = vec4(quantRamp(outStep, maxS, useNew, winK, b4), 1.0);
}
`;

/* Additive light layer: ONLY true hot cores (burning rage joints / phase burn wave front); never fire bodies or pink wash */
const LIGHT_FRAG = COMMON + `
void main() {
  vec2 p = floor(vP) + 0.5;
  float x0 = uBox.x, y0 = uBox.y, x1 = uBox.z, y1 = uBox.w;
  if (p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) { frag = vec4(0.0); return; }

  float b4 = bayer(p);
  float winK = uP1.z;
  vec2 dBoxV = max(max(vec2(x0, y0) - p, p - vec2(x1, y1)), vec2(0.0));
  float dOut = length(dBoxV);
  float useNew, frontHot;
  phaseWave(p, dOut, useNew, frontHot);

  vec3 fr = frameEval(p);
  if (fr.z > 0.5) {
    if (fr.y <= 0.02) { frag = vec4(0.0); return; }
    frag = vec4(rampStep(6, useNew, winK) * fr.y * 0.35, 0.0);
    return;
  }

  /* torn phase-turn burning front only */
  if (frontHot > b4 * 0.85 + 0.22) {
    frag = vec4(rampStep(6, useNew, winK) * 0.28, 0.0);
    return;
  }

  frag = vec4(0.0);
}
`;
export const SRC = [quadSrc('scalPlaceBg', BG_FRAG), quadSrc('scalPlaceLight', LIGHT_FRAG)];

/* ── cinder pool (70 fixed sprites, zero per-frame allocations) ── */
const MAX_IN = 12, MAX_OUT = 58, MAX_CINDERS = MAX_IN + MAX_OUT;
interface CinderSeed {
  u: number; v: number; vy: number; swayA: number; swayF: number; ph: number; shape: number; band: number; bright: boolean;
}
function makeSeeds(): CinderSeed[] {
  const out: CinderSeed[] = [];
  let s = 1337;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < MAX_CINDERS; i++) {
    const inside = i < MAX_IN;
    out.push({
      u: rnd(), v: rnd(),
      vy: inside ? 10 + rnd() * 14 : 18 + rnd() * 24,
      swayA: inside ? 4 + rnd() * 6 : 6 + rnd() * 13,
      swayF: 0.7 + rnd() * 1.1,
      ph: rnd() * Math.PI * 2,
      shape: inside ? (rnd() < 0.5 ? 0 : 1) : (rnd() < 0.42 ? 0 : rnd() < 0.74 ? 1 : rnd() < 0.86 ? 2 : 3),
      band: i % 4,
      bright: !inside && (i % 5 === 0)
    });
  }
  return out;
}

function mixHex(a: number, b: number, k: number): number {
  const r = Math.round(((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k);
  const g = Math.round(((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k);
  const bl = Math.round((a & 255) * (1 - k) + (b & 255) * k);
  return (r << 16) | (g << 8) | bl;
}

export function makePlace(): Place {
  const palTex = makePaletteTex();
  const fireNoise = makeFireNoise();
  const brickTex = makeBrickAtlas();
  const cinderAtlas = makeCinderAtlas();
  const seeds = makeSeeds();

  const makeUni = () => ({
    uBox: { value: new Float32Array(4), type: 'vec4<f32>' },
    uP0: { value: new Float32Array(4), type: 'vec4<f32>' },
    uP1: { value: new Float32Array(4), type: 'vec4<f32>' },
    uP2: { value: new Float32Array(4), type: 'vec4<f32>' }
  });
  const res = { uNoise: fireNoise.src, uBrick: brickTex.source, uPal: palTex.source };
  const bg: Quad = quad('scalPlaceBg', BG_FRAG, makeUni(), res);
  const light: Quad = quad('scalPlaceLight', LIGHT_FRAG, makeUni(), res);
  light.mesh.blendMode = 'add'; /* additive on mesh itself so it never overwrites the scene */

  const cinderBack = new Container();
  const cinderLight = new Container();
  const sprites: Sprite[] = [];
  for (let i = 0; i < MAX_CINDERS; i++) {
    const sp = new Sprite(cinderAtlas.frames[seeds[i].shape]);
    sp.visible = false;
    if (seeds[i].bright) sp.blendMode = 'add';
    (seeds[i].bright ? cinderLight : cinderBack).addChild(sp);
    sprites.push(sp);
  }

  let curPh: 0 | 1 | 2 | 3 = 0;
  let prevPh: 0 | 1 | 2 | 3 = 0;
  let inited = false;
  let lastT = -1;
  let flowT = 0;
  let breathT = 0;
  let cinderT = 0;
  let trans = 1;
  let pulseK = 0;
  let despEvent = false;
  let winActive = false;
  let winK = 0;

  function clearState(): void {
    inited = false;
    lastT = -1;
    curPh = 0; prevPh = 0;
    flowT = 0; breathT = 0; cinderT = 0;
    trans = 1; pulseK = 0;
    despEvent = false; winActive = false; winK = 0;
    for (let i = 0; i < MAX_CINDERS; i++) sprites[i].visible = false;
  }

  return {
    begin(f: Frame, L: Layers) {
      if (bg.view.parent !== L.back) { L.back.addChild(bg.view); L.back.addChild(cinderBack); }
      if (light.view.parent !== L.light) { L.light.addChild(light.view); L.light.addChild(cinderLight); }

      /* reset internal timers cleanly if the fight restarts */
      if (!inited || f.t < lastT - 0.05) {
        inited = true;
        curPh = f.ph; prevPh = f.ph; trans = 1; pulseK = 0;
        despEvent = false; winActive = false; winK = 0;
        flowT = f.t; breathT = f.t; cinderT = f.t;
      } else if (f.ph !== curPh) {
        prevPh = curPh; curPh = f.ph;
        trans = f.still ? 1 : 0;
      }
      lastT = f.t;

      const dt = f.still ? 0 : f.ticks / 60;
      /* normal phases set f.rage 0..3; desperation only starts on event('desperation') or f.rage >= 4 */
      const desp = Math.max(despEvent ? 1 : 0, Math.max(0, Math.min(1, (f.rage - 3) / 3)));
      if (trans < 1 && dt > 0) trans = Math.min(1, trans + f.ticks / 50);
      if (pulseK > 0 && dt > 0) pulseK = Math.max(0, pulseK - f.ticks / 42);
      if (winActive && winK < 1 && dt > 0) winK = Math.min(1, winK + dt / 3.0);

      /* rivers flow 2x faster in desperation, slow to ash on win */
      const speedMul = (1 + desp) * (1 - winK * 0.8);
      flowT += dt * speedMul;
      breathT += dt;
      cinderT += dt * (1 + f.ph * 0.22 + f.rage * 0.14 + desp * 0.35) * (1 - winK * 0.72);

      const x0 = Math.floor(f.box.x), y0 = Math.floor(f.box.y);
      const x1 = Math.floor(f.box.x + f.box.w), y1 = Math.floor(f.box.y + f.box.h);
      const sx = Math.floor(f.seen.x), sy = Math.floor(f.seen.y);
      const sw = Math.ceil(f.seen.w), sh = Math.ceil(f.seen.h);

      bg.rect(sx, sy, sw, sh);
      light.rect(sx, sy, sw, sh);
      for (const q of [bg, light]) {
        const u = q.u;
        u.uBox[0] = x0; u.uBox[1] = y0; u.uBox[2] = x1; u.uBox[3] = y1;
        u.uP0[0] = flowT; u.uP0[1] = breathT; u.uP0[2] = f.rage; u.uP0[3] = desp;
        u.uP1[0] = f.dark; u.uP1[1] = trans; u.uP1[2] = winK; u.uP1[3] = f.calm ? 1 : 0;
        u.uP2[0] = pulseK; u.uP2[1] = curPh; u.uP2[2] = prevPh;
      }

      /* update pooled cinders (world-px wrapped, whole px snapped, <=12 inside) */
      const ramp = RAMP[PLACE[curPh]];
      const isEmber = curPh === 1;
      const nIn = Math.min(MAX_IN, Math.round((6 + f.ph * 1.5 + Math.min(3, f.rage * 0.5)) * (1 - f.dark * 0.9) * (1 - winK * 0.8)));
      const nOut = Math.min(MAX_OUT, Math.round((34 + f.ph * 5 + Math.min(10, f.rage * 2)) * (1 - winK * 0.55)));
      const tileW = 960, tileH = 540;
      const spanW = Math.max(tileW, sw + 32), spanH = Math.max(tileH, sh + 32);
      const ashTone = 0x585862;
      const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);

      for (let i = 0; i < MAX_CINDERS; i++) {
        const sp = sprites[i], sd = seeds[i];
        const inside = i < MAX_IN;
        if (inside ? i >= nIn : (i - MAX_IN) >= nOut) { sp.visible = false; continue; }

        let cx: number, cy: number;
        if (inside) {
          /* keep inside cinders dim and near the walls */
          const edge = sd.band < 2 ? (sd.band === 0 ? x0 + 6 + sd.u * 48 : x1 - 54 + sd.u * 48) : x0 + 10 + sd.u * Math.max(1, bw - 20);
          const rawY = sd.v * bh - cinderT * sd.vy;
          cy = y0 + (((rawY % bh) + bh) % bh);
          cx = edge + Math.sin(cinderT * sd.swayF + sd.ph) * sd.swayA;
          if (sd.band >= 2 && cy > y0 + 52 && cy < y1 - 52) { sp.visible = false; continue; }
          cx = Math.max(x0 + 2, Math.min(x1 - 4, cx));
          sp.tint = mixHex(ramp[2], ashTone, winK);
          sp.alpha = (0.48 + 0.22 * Math.sin(breathT * 3 + sd.ph)) * (1 - f.dark) * (1 - winK * 0.7);
        } else {
          /* world-px tiled so ultra-wide / tall screens stay uniform density */
          const wx = sd.u * spanW + Math.sin(cinderT * sd.swayF + sd.ph) * sd.swayA;
          const relX = (((wx - (sx - 16)) % spanW) + spanW) % spanW;
          cx = sx - 16 + relX;
          const rawY = sd.v * spanH - cinderT * sd.vy;
          cy = sy - 16 + (((rawY % spanH) + spanH) % spanH);
          /* keep outer cinders outside the box and its 6 px dark moat */
          if (cx > x0 - 12 && cx < x1 + 12 && cy > y0 - 12 && cy < y1 + 12) {
            const leftW = Math.max(8, x0 - sx - 16), rightW = Math.max(8, sx + sw - x1 - 16);
            const topH = Math.max(8, y0 - sy - 16), botH = Math.max(8, sy + sh - y1 - 16);
            if (sd.band === 0) cx = sx + sd.u * leftW;
            else if (sd.band === 1) cx = x1 + 16 + sd.u * rightW;
            else if (sd.band === 2) cy = sy + sd.v * topH;
            else cy = y1 + 16 + sd.v * botH;
          }
          const flicker = 0.68 + 0.32 * Math.sin(breathT * 4.5 + sd.ph * 2.0);
          const stepIdx = isEmber ? (flicker > 0.75 ? 4 : 3) : (sd.bright ? 5 : flicker > 0.78 ? 4 : 3);
          sp.tint = mixHex(ramp[stepIdx], ashTone, winK);
          sp.alpha = (sd.bright ? 0.45 : 0.80) * flicker * (1 - winK * 0.55);
        }
        sp.x = Math.round(cx) - 1;
        sp.y = Math.round(cy) - 1;
        sp.visible = sp.alpha > 0.04;
      }
    },
    end() {},
    event(name: Ev) {
      if (name === 'phase') {
        if (trans >= 0.95) pulseK = 1;
      } else if (name === 'desperation') {
        despEvent = true;
        pulseK = Math.max(pulseK, 0.85);
      } else if (name === 'win') {
        winActive = true;
      }
    },
    reset() {
      clearState();
    },
    release() {
      bg.destroy();
      light.destroy();
      cinderBack.destroy({ children: true });
      cinderLight.destroy({ children: true });
      palTex.destroy(true);
      fireNoise.destroy();
      brickTex.destroy(true);
      for (const fr of cinderAtlas.frames) fr.destroy(false);
      cinderAtlas.tex.destroy(true);
    }
  };
}
