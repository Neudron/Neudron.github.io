/* Exo Mechs hazard shaders (WebGL2 / GLSL ES 3.00) + procedural 256x256 seamless noise atlas + palette ramps.
   Lane F2 owns this file. Zero allocations per frame: GlPrograms and unit geometries are compiled once and shared;
   each pooled Mesh slot holds its own UniformGroup with pre-allocated Float32Arrays.
   Shaders ported from Wrath of the Machines (Lucille Karma, MIT) and Luminance (MIT); see research/R5-shaders.md. */
import { BufferImageSource, MeshGeometry, GlProgram, Shader, Texture, UniformGroup } from 'pixi.js';
import type { Tone } from '../types.ts';

export type Vec3 = readonly [number, number, number];
export interface ToneRamp {
  hex: readonly [number, number, number, number];
  rgb: readonly [Vec3, Vec3, Vec3, Vec3];
}

const rgb = (h: number): Vec3 => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const mkRamp = (c0: number, c1: number, c2: number, c3: number): ToneRamp => ({
  hex: [c0, c1, c2, c3],
  rgb: [rgb(c0), rgb(c1), rgb(c2), rgb(c3)]
});

/** PLAN section 5 dark-goth palette: [bright, mid, shade, dark]. Core is near-white BONE_CORE. */
export const PAL = {
  void: 0x05060B,
  ground: 0x10111C,
  steelDark: 0x1B2028,
  steelMid: 0x414D5E,
  steelLight: 0x8C9FB4,
  steelHi: 0xC3D0DB,
  bone: 0xEDE7DE,
  core: 0xFAF7F2
} as const;

export const RAMPS: Record<Tone, ToneRamp> = {
  red: mkRamp(0xFF6A4A, 0xE0402E, 0x8E1F22, 0x3E1018),
  orange: mkRamp(0xFFC27A, 0xF28A2E, 0xA84E18, 0x42200F),
  green: mkRamp(0xC8FFB0, 0x5FD06A, 0x2A7A44, 0x12301F),
  cyan: mkRamp(0xD8FFFF, 0x3BD0E2, 0x1C7A94, 0x0D2E40),
  violet: mkRamp(0xD9CCFF, 0x9A7CFF, 0x5B46A8, 0x2C2358),
  gold: mkRamp(0xFFF1B0, 0xE6C15A, 0x96702A, 0x3C2C12),
  white: mkRamp(0xFFFFFF, 0xEDE7DE, 0x8C9FB4, 0x2A323E)
};

const BATTED_RAMP: ToneRamp = mkRamp(0xFFFFFF, 0xEDE7DE, 0x8C9FB4, 0x05060B);

/** Write 4-step tone ramp into a 16-float uniform array (vec4[4]) without allocating. */
export function writeRamp(out: Float32Array, tone: Tone, batted = false): void {
  const r = batted ? BATTED_RAMP.rgb : RAMPS[tone].rgb;
  for (let i = 0; i < 4; i++) {
    const o = i * 4, c = r[i];
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 1;
  }
}

/* --------------------------------------------------------------------------
   Procedural 256x256 seamless tiling RGBA8 noise atlas (R5 section 2):
   R = smooth 3-octave tileable Perlin/value blotch noise
   G = sharp ridged dendritic / Worley-edge electric veins
   B = cellular bubbly Worley f1 inverted
   A = 4-octave high-frequency fBm turbulent noise
   -------------------------------------------------------------------------- */
let cachedNoise: Texture | null = null;

function hash2(ix: number, iy: number, p: number, salt: number): number {
  const x = ((ix % p) + p) % p, y = ((iy % p) + p) % p;
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileValue(u: number, v: number, period: number, salt: number): number {
  const x = u * period, y = v * period;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, period, salt);
  const b = hash2(x0 + 1, y0, period, salt);
  const c = hash2(x0, y0 + 1, period, salt);
  const d = hash2(x0 + 1, y0 + 1, period, salt);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function tileWorley(u: number, v: number, period: number, salt: number): [number, number] {
  const x = u * period, y = v * period;
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 81, f2 = 81;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const px = cx + hash2(cx, cy, period, salt);
      const py = cy + hash2(cx, cy, period, salt + 17);
      const d = (px - x) * (px - x) + (py - y) * (py - y);   /* squared: Math.hypot is most of this bake, and it runs on the way into a fight */
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
  }
  return [Math.sqrt(f1), Math.sqrt(f2)];
}

export function noiseTexture(): Texture {
  if (cachedNoise && !cachedNoise.destroyed) return cachedNoise;
  const N = 256, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      /* R: wavy smooth blotch */
      const rVal = tileValue(u, v, 8, 1) * 0.55 + tileValue(u, v, 16, 2) * 0.30 + tileValue(u, v, 32, 3) * 0.15;
      /* G: dendritic / electric Worley ridges + ridged fBm */
      const [w1, w2] = tileWorley(u, v, 10, 11);
      const edge1 = Math.pow(Math.max(0, 1 - (w2 - w1) * 2.6), 2.2);
      const [w3, w4] = tileWorley(u, v, 20, 29);
      const edge2 = Math.pow(Math.max(0, 1 - (w4 - w3) * 2.8), 2.4);
      const ridge = 1 - Math.abs(tileValue(u, v, 16, 41) * 2 - 1);
      const gVal = Math.min(1, edge1 * 0.68 + edge2 * 0.42 + Math.pow(ridge, 3) * 0.25);
      /* B: cellular bubbles */
      const [c1] = tileWorley(u, v, 9, 53);
      const [c2] = tileWorley(u, v, 18, 71);
      const bVal = Math.min(1, Math.max(0, (1 - Math.min(1, c1 * 1.35)) * 0.7 + (1 - Math.min(1, c2 * 1.35)) * 0.3));
      /* A: turbulent 4-octave fBm */
      const aVal = tileValue(u, v, 12, 83) * 0.48 + tileValue(u, v, 24, 97) * 0.26 + tileValue(u, v, 48, 109) * 0.16 + tileValue(u, v, 96, 127) * 0.10;
      const o = (y * N + x) * 4;
      data[o] = Math.round(Math.max(0, Math.min(1, rVal)) * 255);
      data[o + 1] = Math.round(Math.max(0, Math.min(1, gVal)) * 255);
      data[o + 2] = Math.round(Math.max(0, Math.min(1, bVal)) * 255);
      data[o + 3] = Math.round(Math.max(0, Math.min(1, aVal)) * 255);
    }
  }
  cachedNoise = new Texture({
    source: new BufferImageSource({
      resource: data, width: N, height: N, format: 'rgba8unorm',
      scaleMode: 'linear', addressMode: 'repeat', alphaMode: 'no-premultiply-alpha'
    })
  });
  return cachedNoise;
}

/* --------------------------------------------------------------------------
   Shared Vertex Shader + Geometries
   -------------------------------------------------------------------------- */
export const MESH_VERT = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
out vec2 vUv;
out vec4 vColor;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUv = aUV;
  vColor = uColor * uWorldColorAlpha;
}`;

let beamQuadGeom: MeshGeometry | null = null;
let centerQuadGeom: MeshGeometry | null = null;

/** Unit quad with origin at left-middle (0,0) extending +X to 1, Y in [-0.5, 0.5]. */
export function beamQuad(): MeshGeometry {
  if (!beamQuadGeom) {
    beamQuadGeom = new MeshGeometry({
      positions: new Float32Array([0, -0.5, 1, -0.5, 1, 0.5, 0, 0.5]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3])
    });
  }
  return beamQuadGeom;
}

/** Unit quad centered at (0,0) spanning [-0.5, 0.5] x [-0.5, 0.5]. */
export function centerQuad(): MeshGeometry {
  if (!centerQuadGeom) {
    centerQuadGeom = new MeshGeometry({
      positions: new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3])
    });
  }
  return centerQuadGeom;
}

/** Dynamic ribbon geometry for jagged tesla arcs (pre-allocated typed arrays). */
export function makeArcGeometry(segs = 20): MeshGeometry {
  const verts = (segs + 1) * 2;
  const positions = new Float32Array(verts * 2);
  const uvs = new Float32Array(verts * 2);
  const indices = new Uint32Array(segs * 6);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    uvs[i * 4] = t; uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = t; uvs[i * 4 + 3] = 1;
  }
  for (let i = 0; i < segs; i++) {
    const v = i * 2, o = i * 6;
    indices[o] = v; indices[o + 1] = v + 1; indices[o + 2] = v + 2;
    indices[o + 3] = v + 2; indices[o + 4] = v + 1; indices[o + 5] = v + 3;
  }
  return new MeshGeometry({ positions, uvs, indices });
}

/* --------------------------------------------------------------------------
   Shared Fragment Library: 4x4 Bayer dither, 5-step weapon ramp, art-pixel snap
   -------------------------------------------------------------------------- */
const COMMON_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
out vec4 fragColor;

uniform sampler2D uNoise;
uniform vec4 uA;      /* time, alpha, lifeOrFadeU, seed */
uniform vec4 uB;      /* sizeW(logical), sizeH(logical), mode, param */
uniform vec4 uC;      /* rule(0/1/2), batted(0/1), extra, isAdd(0/1) */
uniform vec4 uRamp[4]; /* [bright, mid, shade, dark] */

const vec3 BONE_CORE = vec3(0.980, 0.969, 0.949);

float sstep(float a, float b, float x) {
  float d = b - a;
  if (abs(d) < 1e-5) return step(a, x);
  float t = clamp((x - a) / d, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(floor(p), 4.0));
  const float m[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[(q.y << 2) | q.x] + 0.5) / 16.0;
}

/* Quantize local UV to 1 art px (= 2 logical px) so rotated shapes stay pixel-crisp */
vec2 snapUv(vec2 uv, vec2 sizeLogical) {
  vec2 px = max(floor(sizeLogical * 0.5), vec2(2.0));
  return (floor(uv * px) + 0.5) / px;
}

/* Edge-only Bayer transition between adjacent ramp stops (band interiors stay solid) */
float edgeDither(float f, float edge) {
  float t = clamp((f - (1.0 - edge)) / max(edge, 1e-3), 0.0, 1.0);
  return step(bayer4(gl_FragCoord.xy), t);
}

/* Map intensity 0..1 to 5-step weapon ramp: dark -> shade -> mid -> bright -> near-white core */
vec3 mapWeaponRamp(float v) {
  float s = clamp(v, 0.0, 0.9999) * 4.0;
  int idx = int(floor(s));
  float f = edgeDither(fract(s), 0.30);
  vec3 c0 = (idx == 0) ? uRamp[3].rgb : (idx == 1) ? uRamp[2].rgb : (idx == 2) ? uRamp[1].rgb : uRamp[0].rgb;
  vec3 c1 = (idx == 0) ? uRamp[2].rgb : (idx == 1) ? uRamp[1].rgb : (idx == 2) ? uRamp[0].rgb : BONE_CORE;
  return mix(c0, c1, f);
}

/* Quantize arbitrary RGB onto stepped Bayer-dithered levels (multi-color shaders) */
vec3 quantizeRgb(vec3 c, float steps) {
  float b = bayer4(gl_FragCoord.xy);
  vec3 s = clamp(c, 0.0, 1.0) * steps;
  vec3 t = clamp((fract(s) - 0.72) / 0.28, 0.0, 1.0);
  return min((floor(s) + step(vec3(b), t)) / steps, vec3(1.0));
}

/* Stepped additive glow (2-3 crisp dithered rings, zero smooth airbrush haze) */
vec4 addGlow(float inten, vec3 toneCol, float alpha) {
  float b = bayer4(gl_FragCoord.xy);
  float s = clamp(inten, 0.0, 1.0) * 3.0;
  float q = (floor(s) + step(b, clamp((fract(s) - 0.65) / 0.35, 0.0, 1.0))) / 3.0;
  float a = q * alpha;
  return vec4(toneCol * a, a);
}

/* Rule motif in art-pixel coordinates: 1 = running chevrons (move), 2 = still diamonds (still) */
float ruleMotif(vec2 artP, float rule, float time) {
  if (rule < 0.5) return 0.0;
  if (rule < 1.5) {
    /* Running chevrons >>> marching in +X */
    float spacing = 10.0;
    float x = mod(artP.x - floor(time * 28.0) + abs(artP.y) * 1.0, spacing);
    return step(x, 2.2) * (1.0 - step(abs(artP.y), 0.0));
  }
  /* Still diamonds <> stationary lattice */
  float sx = 12.0;
  vec2 cell = vec2(mod(artP.x + sx * 0.5, sx) - sx * 0.5, artP.y);
  float d = abs(cell.x) + abs(cell.y);
  return step(abs(d - 3.2), 1.0);
}
`;

/* 1. Beams: mode 0 = laser (04 HadesLaser), 1 = exolaser (01 Blazing/Cannon), 2 = light ray, 3 = pulse (13 PulseBlast), 4 = the wake of a dash */
const FRAG_BEAM_LASER = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  vec2 artP = vec2(uv.x * uB.x * 0.5, (uv.y - 0.5) * uB.y * 0.5);

  /* Whole-pixel edge flicker */
  float streak = texture(uNoise, vec2(uv.x * max(1.0, uB.x / 180.0) - time * 2.8 + seed, uv.y * 1.4)).g;
  float turb = texture(uNoise, vec2(uv.x * max(1.0, uB.x / 140.0) - time * 3.6 + seed, uv.y)).a;
  float dist = abs(uv.y - 0.5) * 2.0; /* 0 at center, 1 at outer hurt edge */

  if (isAdd > 0.5) {
    /* Additive outer halo in st.L.add: 2-3 stepped dithered bands, no smooth blur */
    float halo = (1.0 - smoothstep(0.15, 0.98, dist)) * (0.65 + 0.35 * streak);
    float tip = smoothstep(0.0, 0.03, uv.x) * (1.0 - smoothstep(0.96, 1.0, uv.x));
    bool ray = (mode > 1.5 && mode < 2.5) || mode > 3.5;
    fragColor = addGlow(halo * tip * (ray ? 0.6 : 0.78), ray ? uRamp[2].rgb : mix(uRamp[1].rgb, uRamp[0].rgb, 0.45), alpha * (ray ? 0.36 : 0.65));
    return;
  }

  float edgeFlicker = (mode < 0.5) ? (streak - 0.5) * 0.22
                    : (mode < 1.5) ? (turb - 0.5) * 0.16
                    : (mode < 2.5) ? 0.04 * sin(artP.x * 0.45 - time * 20.0)
                    : 0.12 * sin(uv.x * 24.0 - time * 22.0);
  float d = max(dist + edgeFlicker, 0.0);
  if (d > 1.0) discard;

  float tipMask = smoothstep(0.0, 0.015, uv.x) * (1.0 - smoothstep(0.985, 1.0, uv.x));
  float inten = 0.0;
  vec3 col = vec3(0.0);

  if (mode < 0.5) {
    /* 04 HadesLaser: razor ridge + crack-noise offset + hard dark rim */
    float ridge = pow(max(clamp(1.0 - d, 0.0, 1.0), 1e-4), 1.35) * (0.85 + 0.35 * streak);
    inten = clamp(ridge * 1.15, 0.0, 1.0);
    col = mapWeaponRamp(inten);
  } else if (mode < 1.5) {
    /* 01 ExoLaser: cyan scrolling veins + crisp cream-gold outer rails + hot core */
    float rail = 1.0 - smoothstep(0.0, 0.16, abs(d - 0.78));
    float core = clamp((1.0 - d * 1.05) + turb * 0.22, 0.0, 1.0);
    col = mapWeaponRamp(core);
    vec3 cyanVein = vec3(0.23, 0.82, 0.89) * step(0.58, streak) * (1.0 - smoothstep(0.55, 0.85, d));
    col = mix(col, quantizeRgb(col + cyanVein * 0.45 + vec3(0.98, 0.92, 0.75) * rail * 0.45, 5.0), 0.7);
  } else if (mode < 2.5) {
    /* Light Ray: a needle of white in a sheath of its tone, three hard steps, motes running down it */
    col = d < 0.26 + 0.1 * step(0.62, streak) ? BONE_CORE : d < 0.44 ? uRamp[1].rgb : uRamp[2].rgb * 0.72;
  } else if (mode > 3.5) {
    /* Wake: speed lines torn down the lane, air between them, both edges shut */
    float run = texture(uNoise, vec2(uv.x * uB.x / 900.0 - time * 2.6 + seed, uv.y * uB.y / 90.0)).g;
    float thin = texture(uNoise, vec2(uv.x * uB.x / 1400.0 - time * 4.2, uv.y * uB.y / 34.0 + seed)).a;
    bool line = run > 0.5 || thin > 0.62;
    if (!line && dist < 0.9 && bayer4(gl_FragCoord.xy) > 0.2) discard;
    col = dist > 0.9 ? uRamp[1].rgb : run > 0.72 ? BONE_CORE : line ? (thin > 0.55 ? uRamp[0].rgb : uRamp[1].rgb) : uRamp[2].rgb;
    d = dist * 0.8;
  } else {
    /* 13 PulseBlast: oscillating kinetic rail + glowing tip cap */
    float wave = 0.09 * sin(uv.x * 28.0 - time * 26.0);
    float d2 = abs(uv.y - 0.5 + wave * (1.0 - uv.x * 0.5)) * 2.0;
    if (d2 > 1.0) discard;
    float endCap = smoothstep(0.84, 0.96, uv.x) * 0.35;
    float core = clamp(1.08 - d2 * 0.98 + streak * 0.20 + endCap, 0.0, 1.0);
    col = mapWeaponRamp(core);
  }

  /* Hard 1-art-px dark silhouette rim on beam edges */
  float rim = step(0.84, d);
  col = mix(col, uRamp[3].rgb, rim * 0.9);

  /* Rule pattern overlay inside beam body */
  float rm = ruleMotif(artP, uC.x, time);
  if (rm > 0.5 && d < 0.78) col = mix(col, BONE_CORE, 0.85);

  float a = step(bayer4(gl_FragCoord.xy), alpha * tipMask);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* 2. Heavy Energy Beams: mode 0 = 02a Exothermal/Hades Blast (cyan -> red), mode 1 = 05 PlasmaFlameJet */
const FRAG_BEAM_OVERDRIVE = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, lifeU = uA.z, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  float dist = abs(uv.y - 0.5) * 2.0;
  float scrollX = max(1.0, uB.x / 220.0);

  if (isAdd > 0.5) {
    float n = texture(uNoise, vec2(uv.x * scrollX - time * 2.6 + seed, uv.y * 1.5)).g;
    float halo = (1.0 - smoothstep(0.1, 0.98, dist)) * (0.7 + 0.3 * n);
    vec3 glowC = (mode < 0.5) ? mix(vec3(0.23, 0.82, 0.89), vec3(0.95, 0.28, 0.20), smoothstep(0.25, 0.78, lifeU)) : uRamp[0].rgb;
    fragColor = addGlow(halo * 0.85, glowC, alpha * 0.7);
    return;
  }

  if (mode < 0.5) {
    /* 02a Exothermal / Hades Super Blast: cyan heating to red over lifetime */
    float n = texture(uNoise, vec2(uv.x * scrollX * 0.9 - time * 3.1 + seed, uv.y * 1.75)).r;
    float bolt = texture(uNoise, vec2(uv.x * scrollX * 1.1 - time * 2.2 + seed, uv.y * 2.0)).g;
    float env = dist + (n - 0.5) * 0.26;
    if (env > 1.0) discard;
    float heat = smoothstep(0.22, 0.82, lifeU);
    /* Cyan ramp -> Red ramp blend */
    vec3 cBright = mix(vec3(0.847, 1.000, 1.000), vec3(1.000, 0.416, 0.290), heat);
    vec3 cMid    = mix(vec3(0.231, 0.816, 0.886), vec3(0.878, 0.251, 0.180), heat);
    vec3 cShade  = mix(vec3(0.110, 0.478, 0.580), vec3(0.557, 0.122, 0.133), heat);
    vec3 cDark   = mix(vec3(0.051, 0.180, 0.251), vec3(0.243, 0.063, 0.094), heat);
    float inten = clamp((1.0 - env) * 1.12 + bolt * 0.32, 0.0, 0.9999);
    float s = inten * 4.0; int idx = int(floor(s)); float f = edgeDither(fract(s), 0.3);
    vec3 a0 = (idx == 0) ? cDark : (idx == 1) ? cShade : (idx == 2) ? cMid : cBright;
    vec3 a1 = (idx == 0) ? cShade : (idx == 1) ? cMid : (idx == 2) ? cBright : BONE_CORE;
    vec3 col = mix(a0, a1, f);
    if (env > 0.86) col = cDark;
    float a = step(bayer4(gl_FragCoord.xy), alpha * (1.0 - smoothstep(0.95, 1.0, uv.x)));
    if (a < 0.5) discard;
    fragColor = vec4(col, 1.0);
  } else {
    /* 05 PlasmaFlameJet: domain-warped flickering flame tongues + burning core spine */
    float n1 = texture(uNoise, vec2(uv.x * scrollX * 2.2 - time * 3.4 + seed, uv.y * 0.8 + 0.3)).r;
    float n2 = texture(uNoise, vec2(uv.x * scrollX * 3.4 - time * 5.2 - n1 * 0.35, uv.y * 1.1 - n1 * 0.12)).r;
    float cutoff = dist + (n2 - 0.38) * 0.52 + smoothstep(0.82, 1.0, uv.x) * 0.45;
    if (cutoff > 1.0) discard;
    float core = clamp((1.0 - cutoff) * 1.15 + max(n1 - dist * 0.6, 0.0) * 0.4, 0.0, 1.0);
    vec3 col = mapWeaponRamp(core);
    if (cutoff > 0.84) col = uRamp[3].rgb;
    float a = step(bayer4(gl_FragCoord.xy), alpha);
    if (a < 0.5) discard;
    fragColor = vec4(col, 1.0);
  }
}`;

/* 3. 03 ExoOverloadDeathray: 3D cylinder projection + white turbulent core + bands of its own tone scrolling round it */
const FRAG_BEAM_DEATHRAY = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float isAdd = uC.w;
  float dist = abs(uv.y - 0.5) * 2.0;

  if (isAdd > 0.5) {
    float halo = (1.0 - smoothstep(0.12, 0.98, dist));
    fragColor = addGlow(halo * 0.9, mix(uRamp[1].rgb, uRamp[0].rgb, 0.3), alpha * 0.72);
    return;
  }

  if (dist > 1.0) discard;
  /* Cylindrical wrap UV across beam width */
  float cylY = asin(clamp((uv.y - 0.5) * 2.0, -0.99, 0.99)) / 3.14159265 + 0.5;
  float scrollX = max(1.0, uB.x / 240.0);
  float n = texture(uNoise, vec2(uv.x * scrollX - time * 3.2 + seed, cylY * 1.4)).a;
  float coreBand = (1.0 - smoothstep(0.38, 0.54, n)) + (1.0 - smoothstep(0.0, 0.28, dist)) * 0.85;
  float band = fract(uv.x * scrollX * 0.9 + coreBand * 0.25 + cylY * 0.6 - time * 1.45 + seed);
  vec3 skin = band < 0.4 ? uRamp[1].rgb : band < 0.62 ? uRamp[2].rgb : uRamp[0].rgb;
  vec3 col = mix(skin, BONE_CORE, clamp(coreBand, 0.0, 1.0));
  /* Cylindrical shading & crisp dark outer rim */
  col *= mix(1.0, 0.55, smoothstep(0.62, 0.92, dist));
  col = quantizeRgb(col, 5.0);
  if (dist > 0.88) col = uRamp[3].rgb;
  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* 4. 06 TeslaArc & Chain on dynamic jagged strip */
const FRAG_ARC_TESLA = COMMON_FRAG + `
void main() {
  float time = uA.x, alpha = uA.y, fadeU = uA.z, seed = uA.w;
  float isChain = uB.z, isAdd = uC.w;
  float dist = abs(vUv.y - 0.5) * 2.0;

  if (isAdd > 0.5) {
    float halo = (1.0 - smoothstep(0.1, 1.0, dist)) * fadeU;
    fragColor = addGlow(halo * 0.85, uRamp[0].rgb, alpha * 0.7);
    return;
  }

  float erasureN = texture(uNoise, vec2(vUv.x * 2.2 + seed, vUv.y * 0.5)).g;
  float dissolve = (1.0 - fadeU) * 1.35;
  if (erasureN + dissolve * (1.0 - vUv.x * 0.4) > 0.95 && fadeU < 0.99) discard;

  float linkPulse = isChain > 0.5 ? step(0.45, fract(vUv.x * max(4.0, uB.x / 22.0) - time * 2.0)) * 0.35 : 0.0;
  float inten = clamp(1.12 - dist * 1.05 + linkPulse, 0.0, 1.0);
  vec3 col = mapWeaponRamp(inten);
  if (dist < 0.34) col = BONE_CORE;
  if (dist > 0.82) col = uRamp[3].rgb;

  /* Rule glyphs along arc */
  vec2 artP = vec2(vUv.x * uB.x * 0.5, (vUv.y - 0.5) * uB.y * 0.5);
  if (ruleMotif(artP, uC.x, time) > 0.5) col = BONE_CORE;

  float a = step(bayer4(gl_FragCoord.xy), alpha * fadeU);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* 5. Orb Shader: mode 0 = 08 LargeTeslaSphere, 1 = 02b HadesEnergyOrb, 2 = Gas Cloud, 3 = Rotor, 4 = Glass Lens, 5 = Weapon Orb */
const FRAG_ORB_ENERGY = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  vec2 c = (uv - 0.5) * 2.0; /* unit circle at r = 1.0 */
  float r = length(c);
  float ang = atan(c.y, c.x);
  vec2 polar = vec2(r * 0.5, ang / 6.2831853 + 0.5);

  if (isAdd > 0.5) {
    float n = texture(uNoise, polar * vec2(2.0, 2.0) - vec2(time * 1.5, seed)).g;
    float halo = (1.0 - smoothstep(0.25, 1.0, r)) * (0.68 + 0.32 * n);
    fragColor = addGlow(halo * 0.78, uRamp[0].rgb, alpha * 0.62);
    return;
  }

  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;

  if (mode < 0.5) {
    /* 08 AresLargeTeslaSphere: counter-shearing dendritic arcs + blinding core + electric shell */
    float nDist = texture(uNoise, polar * vec2(3.0, 4.0) + vec2(-2.2 * time + seed, 0.0)).r * 0.07;
    float rd = r + nDist;
    if (rd > 1.0) discard;
    float nA = texture(uNoise, vec2(r * 0.65, polar.y * 2.0) + vec2(-1.8 * time + seed, -r * 0.5)).g;
    float nB = texture(uNoise, vec2(r * 0.35, polar.y * 4.0) + vec2(-1.1 * time, 0.15 * time + r * 0.5)).g;
    float elec = pow(max((nA + nB) * 0.62, 1e-4), 3.4) * 2.6;
    float rimGlow = 0.20 / max(abs(rd - 0.74), 0.08);
    float core = (1.0 - smoothstep(0.0, 0.34, rd)) * 1.35;
    float inten = clamp(core + elec * 0.6 + rimGlow * 0.22, 0.0, 1.0);
    vec3 col = mapWeaponRamp(inten);
    if (rd > 0.88) col = uRamp[3].rgb;
    fragColor = vec4(col, 1.0);
  } else if (mode < 1.5) {
    /* 02b HadesExoEnergyOrb: sharp concentric pulsing shock ripples + dendritic corona */
    float wave = sin(r * 18.0 - time * 18.0) * 0.5 + 0.5;
    float n = texture(uNoise, polar * vec2(1.6, 3.0) - vec2(time * 2.2 + seed, 0.0)).g;
    float spikes = pow(max(n, 1e-4), 2.2) * 0.16;
    float rd = r - spikes;
    if (rd > 1.0) discard;
    float core = 1.0 - smoothstep(0.0, 0.42, rd);
    float ring = smoothstep(0.52, 0.78, rd) * (1.0 - smoothstep(0.78, 0.94, rd)) * (0.45 + 0.55 * wave);
    float inten = clamp(core * 1.2 + ring * 0.75 + n * 0.28, 0.0, 1.0);
    vec3 col = mapWeaponRamp(inten);
    if (rd > 0.86) col = uRamp[3].rgb;
    fragColor = vec4(col, 1.0);
  } else if (mode < 2.5) {
    /* Gas Cloud: cellular billowing pixel bubbles + toxic core */
    float cell = texture(uNoise, uv * 1.9 + vec2(time * 0.35 + seed, -time * 0.25)).b;
    float turb = texture(uNoise, uv * 2.6 - vec2(time * 0.45, time * 0.3)).a;
    float rd = r + (cell - 0.5) * 0.36;
    if (rd > 1.0) discard;
    float inten = clamp((1.0 - rd) * 0.82 + cell * 0.36 + turb * 0.16, 0.0, 1.0);
    vec3 col = mapWeaponRamp(inten);
    if (rd > 0.82) col = uRamp[3].rgb;
    fragColor = vec4(col, 1.0);
  } else if (mode < 3.5) {
    /* Refraction Rotor: spinning 6-blade steel turbine + refracting prism core */
    if (r > 1.0) discard;
    float rot = ang + time * 4.5 + seed * 6.28;
    float sector = mod(rot, 1.04719755) / 1.04719755; /* 6 blades */
    float blade = step(0.18, sector) * step(sector, 0.74) * step(0.32, r);
    float ringRim = step(0.80, r);
    float innerHub = 1.0 - step(0.36, r);
    vec3 steelDark = vec3(0.106, 0.125, 0.157);
    vec3 steelMid  = vec3(0.255, 0.302, 0.369);
    vec3 steelHi   = vec3(0.765, 0.816, 0.859);
    vec3 col = mix(steelDark, steelMid, blade);
    if (blade > 0.5 && sector > 0.54) col = steelHi;
    if (ringRim > 0.5) col = mix(uRamp[1].rgb, uRamp[3].rgb, step(0.90, r));
    if (innerHub > 0.5) {
      float prism = clamp(1.15 - r * 2.6 + 0.25 * sin(rot * 3.0), 0.0, 1.0);
      col = mapWeaponRamp(prism);
    }
    fragColor = vec4(col, 1.0);
  } else if (mode < 4.5) {
    /* Glass Lens: faceted octagonal steel bezel + crisp sweeping diagonal double-glint + focal crystal */
    float octR = max(max(abs(c.x), abs(c.y)), (abs(c.x) + abs(c.y)) * 0.7071);
    if (r > 1.0) discard;
    float diag = c.x * 0.707 + c.y * 0.707;
    float sweep = sin(time * 2.4 + seed * 6.28) * 0.22;
    float glint1 = 1.0 - step(0.13, abs(diag - 0.18 - sweep));
    float glint2 = 1.0 - step(0.06, abs(diag + 0.24 - sweep));
    float bezel = step(0.74, octR);
    float outerRim = step(0.88, r);
    float glassVal = clamp(0.32 + (1.0 - r) * 0.34 + (glint1 * 0.55 + glint2 * 0.38) * (1.0 - bezel), 0.0, 1.0);
    vec3 col = mapWeaponRamp(glassVal);
    if (bezel > 0.5) col = mix(vec3(0.373, 0.443, 0.533), vec3(0.765, 0.816, 0.859), step(0.0, -c.x - c.y));
    if (outerRim > 0.5) col = vec3(0.106, 0.125, 0.157);
    if (abs(c.x) + abs(c.y) < 0.28) col = BONE_CORE;
    fragColor = vec4(col, 1.0);
  } else {
    /* Weapon Orb (plasma / pulse / fire / field): solid core + scrolling veins + dark rim */
    if (r > 1.0) discard;
    float n = texture(uNoise, polar * vec2(1.5, 2.0) - vec2(time * 2.2 + seed, 0.0)).g;
    float inten = clamp((1.0 - r) * 1.12 + n * 0.24, 0.0, 1.0);
    vec3 col = mapWeaponRamp(inten);
    if (r > 0.84) col = uRamp[3].rgb;
    fragColor = vec4(col, 1.0);
  }
}`;

/* 6. 09 GaussNukeExplosion & Shockwave Blast */
const FRAG_BLAST_NUKE = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  vec2 c = (uv - 0.5) * 2.0;
  float r = length(c);
  float ang = atan(c.y, c.x);
  vec2 polar = vec2(ang / 3.14159265 + 0.5, r * 0.5);

  if (isAdd > 0.5) {
    /* Tight, serrated dithered outer corona (never a flat donut outside the hurt radius!) */
    float n = texture(uNoise, polar * vec2(1.0, 3.0) - vec2(0.0, time * 0.8)).g;
    float halo = (1.0 - smoothstep(0.55, 1.0, r + (n - 0.5) * 0.14)) * smoothstep(0.25, 0.85, r);
    fragColor = addGlow(halo * 0.72, uRamp[0].rgb, alpha * 0.58);
    return;
  }

  float genNoise = sin(r * 6.35 - time * 2.2 + ang * 8.0 + seed * 6.28)
                 * sin(r * -11.07 + time * 0.9 - ang * 4.0) * 0.5 + 0.5;
  float g1 = texture(uNoise, polar * vec2(0.5, 2.2) + vec2(time * 0.35 + seed, -time * 0.45)).g;
  float g2 = texture(uNoise, polar * vec2(0.5, 5.2) + vec2(-time * 0.3, -time * 1.15)).g;
  float erod = (mode < 0.5) ? genNoise * 0.08 : (g1 - 0.5) * 0.08;
  float rd = r + erod;
  if (rd > 1.0) discard;

  float shockLip = smoothstep(0.76, 0.92, rd);
  float coreHeat = 1.0 - smoothstep(0.0, 0.48, rd);
  float inten = clamp(coreHeat * 1.05 + shockLip * 0.82 + (g1 - g2) * 0.42, 0.0, 1.0);
  vec3 col = mapWeaponRamp(inten);
  if (rd > 0.92) col = uRamp[3].rgb;

  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* 7. 10b EnergyKatanaSlash / Crescent Slash that swells and thins */
const FRAG_SLASH_KATANA = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, lifeU = uA.z, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  vec2 c = (uv - 0.5) * 2.0;

  if (mode < 0.5) {
    /* Focused Crescent Slash: swells sharply then thins, spanning full box width with needle tips */
    float swell = sin(clamp(lifeU, 0.05, 0.98) * 3.14159265);
    float thick = mix(0.26, 0.86, clamp(swell * 1.3, 0.0, 1.0));
    float arch = (c.x * c.x) * 0.62 - 0.42;
    float dCurve = c.y - arch;
    float widthAtX = thick * max(0.0, 1.0 - c.x * c.x * 0.96);
    if (widthAtX < 0.02) discard;
    float normY = dCurve / widthAtX;
    float streak = texture(uNoise, vec2(uv.x * 2.4 - time * 4.0 + seed, uv.y * 1.6)).g;

    if (isAdd > 0.5) {
      float halo = (1.0 - smoothstep(0.0, 1.1, abs(normY - 0.1))) * (1.0 - c.x * c.x * 0.92);
      fragColor = addGlow(halo * 0.85, uRamp[0].rgb, alpha * 0.68);
      return;
    }

    if (normY < -0.16 || normY > 1.0 - streak * 0.38) discard;
    float inten = clamp(1.12 - abs(normY - 0.04) * 0.98 + streak * 0.22, 0.0, 1.0);
    vec3 col = mapWeaponRamp(inten);
    if (abs(normY) < 0.15) col = BONE_CORE;
    if (normY < -0.09 || normY > 0.84 - streak * 0.34) col = uRamp[3].rgb;
    float a = step(bayer4(gl_FragCoord.xy), alpha);
    if (a < 0.5) discard;
    fragColor = vec4(col, 1.0);
  } else {
    /* 10b Spinning Katana Cyclone: 4 razor sweeping curved plasma blades around notched X-rotor hub */
    vec2 ec = vec2(c.x, c.y * 1.08);
    float r = length(ec);
    if (r > 1.0) discard;
    float ang = atan(ec.y, ec.x);
    float spin = floor(time * 24.0) * 0.45 + seed * 6.28;
    /* 4 sweeping spiral blade arms */
    float armPhase = mod(ang - spin + r * 2.3 + 6.2831853, 1.5707963) / 1.5707963; /* 0..1 per blade */
    float trailN = texture(uNoise, vec2(r * 4.0, (ang - spin) / 3.14159265)).g;

    if (isAdd > 0.5) {
      float halo = smoothstep(0.22, 0.58, r) * (1.0 - smoothstep(0.84, 1.0, r)) * (1.0 - smoothstep(0.0, 0.55, armPhase));
      fragColor = addGlow(halo * 0.88, uRamp[0].rgb, alpha * 0.68);
      return;
    }

    /* Central notched steel X-cross rotor (no eyeball circle!) */
    if (r < 0.30) {
      float ra = ang - spin;
      float crossMask = max(step(abs(sin(ra * 2.0)), 0.38), 1.0 - step(0.14, r));
      if (crossMask < 0.5) discard;
      vec3 steel = r < 0.12 ? BONE_CORE : mix(vec3(0.165, 0.196, 0.243), vec3(0.765, 0.816, 0.859), step(0.5, armPhase));
      fragColor = vec4(steel, 1.0);
      return;
    }

    /* Blade sweep arcs: sharp bone-white leading edge (armPhase ~ 0) eroding into crimson sparks */
    float bladeWidth = mix(0.62, 0.28, r) - trailN * 0.24;
    float outerRing = smoothstep(0.78, 0.90, r) * (1.0 - smoothstep(0.95, 1.0, r)) * (1.0 - armPhase * 0.7);
    if (armPhase > bladeWidth && outerRing < 0.25) discard;

    float lead = 1.0 - smoothstep(0.0, max(0.08, bladeWidth), armPhase);
    float inten = clamp(max(lead * 1.15, outerRing * 1.1) + trailN * 0.2, 0.0, 1.0);
    vec3 col = mapWeaponRamp(inten);
    if (armPhase < 0.085 && r > 0.28 && r < 0.94) col = BONE_CORE;
    if (r > 0.92 || armPhase > bladeWidth - 0.06) col = uRamp[3].rgb;
    float a = step(bayer4(gl_FragCoord.xy), alpha);
    if (a < 0.5) discard;
    fragColor = vec4(col, 1.0);
  }
}`;

/* 8. 11 HyperfuturisticPortal: hexagonal/diamond warp rift + iridescent 7-stop swirl */
const FRAG_PORTAL = COMMON_FRAG + `
float hexEdge(float a) {
  float sec = 1.04719755;
  return (1.0 / max(cos(mod(a + 6.2831853, sec) - 0.52359878), 0.15)) * 0.85;
}
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, openS = clamp(uA.z, 0.2, 1.0), seed = uA.w;
  float shapeMode = uB.z, isAdd = uC.w;
  vec2 c = (uv - 0.5) * 2.0;
  float r = length(c);
  float ang = atan(c.y, c.x);
  vec2 polar = vec2(r * 0.5, ang / 3.14159265 + 0.5);

  float nDist = texture(uNoise, polar * 2.2 + vec2(2.4 * time + seed, 0.0)).g * 0.10 + 0.88;
  float polyDist = mix(hexEdge(ang), clamp(0.98 - (abs(c.x) * 0.42 + abs(c.y) * 0.18), 0.45, 0.98), shapeMode);
  float edge = min(0.99, mix(polyDist, nDist, openS * openS * openS) * openS);

  if (isAdd > 0.5) {
    float halo = smoothstep(edge * 0.42, edge * 0.86, r) * (1.0 - smoothstep(edge * 0.86, edge * 1.2, r));
    fragColor = addGlow(halo * 0.8, uRamp[1].rgb, alpha * 0.7);
    return;
  }

  if (r > edge) discard;
  /* a hole: black in the middle, arms of light winding down into it from a ragged white rim */
  float u = r / edge;
  float arms = sin(ang * 3.0 + 9.0 * pow(max(1.0 - u, 1e-4), 0.7) - time * 7.0 + seed * 6.28);
  float n = texture(uNoise, vec2(u * 0.9 + time * 0.9, polar.y * 2.0 + seed)).g;
  float lit = smoothstep(0.24, 0.95, u) * (0.5 + 0.5 * arms) + (n - 0.5) * 0.5 * u;
  vec3 col = lit > 0.78 ? uRamp[0].rgb : lit > 0.52 ? uRamp[1].rgb : lit > 0.3 ? uRamp[2].rgb : lit > 0.14 ? uRamp[3].rgb : vec3(0.02, 0.02, 0.043);
  if (u > 0.8) col = u > 0.93 ? uRamp[2].rgb : n > 0.42 ? BONE_CORE : uRamp[0].rgb;
  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* 9. Gap-Respecting Shockwave / Energy Ring */
const FRAG_RING = COMMON_FRAG + `
uniform vec4 uGaps[4]; /* up to 8 gaps packed as (ang0, half0, ang1, half1) */
uniform vec4 uRing;    /* radius, thickness, rotation, gapCount */

float wrapA(float a) { return mod(a + 3.14159265, 6.2831853) - 3.14159265; }

void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  float R = max(uRing.x, 2.0), W = max(uRing.y, 4.0), rot = uRing.z;
  int nGaps = int(uRing.w + 0.5);

  vec2 pos = (uv - 0.5) * uB.xy; /* logical px from ring center */
  float d = length(pos);
  float halfW = W * 0.5;
  float bandDist = abs(d - R) / max(halfW, 1.0); /* 0 at centerline, 1 at hurt boundary */
  if (isAdd < 0.5 && bandDist > 1.0) discard;
  if (isAdd > 0.5 && bandDist > 1.75) discard;

  float ang = atan(pos.y, pos.x);
  for (int i = 0; i < 4; i++) {
    int g0 = i * 2;
    if (g0 < nGaps && abs(wrapA(ang - uGaps[i].x - rot)) < uGaps[i].y) discard;
    int g1 = g0 + 1;
    if (g1 < nGaps && abs(wrapA(ang - uGaps[i].z - rot)) < uGaps[i].w) discard;
  }

  float circum = (ang / 6.2831853 + 0.5) * max(2.0, R / 32.0);
  float n = texture(uNoise, vec2(circum - time * 1.4 + seed, bandDist * 0.8)).g;

  if (isAdd > 0.5) {
    float halo = (1.0 - smoothstep(0.2, 1.75, bandDist)) * (0.72 + 0.28 * n);
    fragColor = addGlow(halo * 0.8, uRamp[0].rgb, alpha * 0.65);
    return;
  }

  float inten = clamp(1.12 - bandDist * 1.02 + (mode > 0.5 ? n * 0.28 : n * 0.14), 0.0, 1.0);
  vec3 col = mapWeaponRamp(inten);
  if (bandDist < 0.26) col = BONE_CORE;
  if (bandDist > 0.82) col = uRamp[3].rgb;

  /* Rule glyphs right along the ring circumference */
  vec2 artP = vec2((ang - rot) * R * 0.5, (d - R) * 0.5);
  if (ruleMotif(artP, uC.x, time) > 0.5) col = BONE_CORE;

  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* 10. Oriented Zone: mode 0 = Field/Energy Sheet, 1 = 14 Holo Scanlines, 2 = Fire/Molten, 3 = Gas, 4 = Tesla Grid, 5 = Background Core Beam */
const FRAG_ZONE = COMMON_FRAG + `
uniform vec4 uClip;   /* [minX, minY, maxX, maxY] logical box clip when maxX > minX (clips Draedon's room-sized proof planes to the box) */
uniform vec4 uXform;  /* [cx, cy, cosA, sinA] logical quad transform */
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float mode = uB.z, isAdd = uC.w;
  vec2 artSize = max(uB.xy * 0.5, vec2(2.0));
  vec2 artP = (uv - 0.5) * artSize;
  vec2 edgeDist = min(uv, 1.0 - uv) * artSize; /* distance in art px from border */
  float minEdge = min(edgeDist.x, edgeDist.y);

  if (uClip.z > uClip.x) {
    vec2 lp = (uv - 0.5) * uB.xy;
    vec2 wp = uXform.xy + vec2(lp.x * uXform.z - lp.y * uXform.w, lp.x * uXform.w + lp.y * uXform.z);
    if (wp.x < uClip.x || wp.x > uClip.z || wp.y < uClip.y || wp.y > uClip.w) discard;
  }

  if (isAdd > 0.5) {
    float rim = 1.0 - smoothstep(0.0, 5.0, minEdge);
    float inner = (mode > 1.5 && mode < 3.5) ? 0.22 : 0.32;
    if (mode > 4.5 || mode < 0.5) { if (mode < 0.5 && minEdge > 15.0) discard; float hx = 1.0 - clamp(minEdge / 12.0, 0.0, 1.0); float gl = (1.0 - hx) * (1.0 - hx); if (gl * 0.9 < bayer4(gl_FragCoord.xy)) discard; fragColor = addGlow(0.3 + gl * 0.3, uRamp[1].rgb, alpha * 0.55); return; }   /* light round a landing beam: no frame */
    fragColor = addGlow(max(rim * 0.75, inner), uRamp[0].rgb, alpha * 0.55);
    return;
  }

  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;

  vec3 col = uRamp[2].rgb;
  bool frameBorder = true;
  if (mode < 0.5) {
    /* A drawn figure, filled in: engraver's hatching, light at the rim, a ruler's marks. The big ones (a proof) only have their inner side, +y. */
    float big = step(75000.0, artSize.x * artSize.y);
    float d = big > 0.5 ? edgeDist.y * step(0.5, uv.y) + 999.0 * step(uv.y, 0.5) : minEdge;
    float n = texture(uNoise, artP / 70.0 + vec2(seed, time * 0.25)).r;
    float hatch = step(fract((artP.x + artP.y - time * 9.0) / 7.0), 0.22 + n * 0.34);
    float cross2 = step(fract((artP.x - artP.y) / 7.0), 0.14) * step(0.62, n);
    float rim = exp(-d / 9.0);
    float lit = rim + (1.0 - smoothstep(0.0, 0.3, uA.z)) * 0.55;
    col = mix(uRamp[3].rgb, uRamp[2].rgb, max(hatch, cross2) * 0.85 + 0.1);
    /* a proof covers the room: the world goes dark, faintly ruled, and only the edge of what is safe burns */
    if (big > 0.5) { lit = d < 20.0 ? rim : 0.0; col = mix(vec3(0.063, 0.067, 0.110), uRamp[2].rgb, hatch * 0.25); }
    if (lit > bayer4(gl_FragCoord.xy) * 0.9 + 0.12) col = lit > 0.62 ? uRamp[0].rgb : uRamp[1].rgb;
    /* marks every 8, long every 40, off the rim */
    vec2 q = abs(mod(artP + 0.5, 8.0)), q5 = abs(mod(artP + 0.5, 40.0));
    float along = edgeDist.x < edgeDist.y && big < 0.5 ? q.y : q.x, along5 = edgeDist.x < edgeDist.y && big < 0.5 ? q5.y : q5.x;
    if (along < 1.0 && d < (along5 < 1.0 ? 9.0 : 5.0)) col = BONE_CORE;
    if (d < 1.6) col = BONE_CORE;
    frameBorder = big < 0.5;
  } else if (mode < 1.5) {
    /* 14 Hologram: horizontal pixel scanlines + glitch offset + bright edge */
    float scan = step(0.5, fract(artP.y * 0.5 + time * 1.5));
    float jitter = sin(artP.y * 1.4 + time * 18.0 + seed * 10.0);
    float n = texture(uNoise, vec2(uv.x + jitter * 0.03, uv.y) * 2.0).g;
    if (scan < 0.5 && minEdge > 2.0) discard;
    float inten = clamp(0.45 + n * 0.35 + (minEdge < 2.2 ? 0.55 : 0.0), 0.0, 1.0);
    col = mapWeaponRamp(inten);
  } else if (mode < 2.5) {
    /* Fire / Molten Pool: organic jagged flames & magma cracks (no rigid picture frame!) */
    frameBorder = false;
    float n1 = texture(uNoise, artP / 38.0 + vec2(time * 1.6 + seed, -time * 1.1)).r;
    float n2 = texture(uNoise, artP / 24.0 - vec2(time * 2.4, n1 * 0.45)).g;
    vec2 boxD = abs(uv - 0.5) * 2.0;
    float boxR = max(boxD.x, boxD.y) + (n1 - 0.45) * 0.24;
    if (boxR > 1.0) discard;
    float inten = clamp((1.0 - boxR * 0.55) * 0.65 + n2 * 0.58 + n1 * 0.22, 0.0, 1.0);
    col = mapWeaponRamp(inten);
    if (boxR > 0.86) col = uRamp[3].rgb;
  } else if (mode < 3.5) {
    /* Gas Bank: billowing pixelated cellular cloud lobes (no rigid picture frame!) */
    frameBorder = false;
    float c1 = texture(uNoise, artP / 36.0 + vec2(time * 0.55 + seed, -time * 0.35)).b;
    float c2 = texture(uNoise, artP / 20.0 - vec2(time * 0.4, time * 0.25)).a;
    vec2 boxD = abs(uv - 0.5) * 2.0;
    float boxR = max(boxD.x, boxD.y) + (c1 - 0.45) * 0.28;
    if (boxR > 1.0) discard;
    float inten = clamp((1.0 - boxR * 0.6) * 0.55 + c1 * 0.42 + c2 * 0.22, 0.0, 1.0);
    col = mapWeaponRamp(inten);
    if (boxR > 0.84) col = uRamp[3].rgb;
  } else if (mode > 4.5) {
    /* Ares background core beam: 4-step ramp + Bayer dither + row-wise shimmer, softly rounded caps (never a noisy crate) */
    frameBorder = false;
    bool vert = artSize.y >= artSize.x;
    float along = vert ? artP.y : artP.x;
    float acrossP = vert ? abs(artP.x) : abs(artP.y);
    float halfW = max(2.0, (vert ? artSize.x : artSize.y) * 0.5);
    float halfL = max(2.0, (vert ? artSize.y : artSize.x) * 0.5);
    float endDist = halfL - abs(along);
    float row = floor(along);
    float shim = sin(row * 0.42 - time * 18.0 + seed * 6.28) * 0.65 + sin(row * 0.17 + time * 11.0 + seed * 3.1) * 0.35;
    float capInset = clamp(1.0 - endDist / 10.0, 0.0, 1.0);
    float effHalf = halfW * (1.0 - capInset * capInset * 0.42) + shim * 2.2;
    if (acrossP > effHalf || endDist < 0.0) discard;
    float u = clamp(acrossP / max(effHalf, 1.0), 0.0, 1.0);
    float wave = 0.5 + 0.5 * sin(row * 0.24 - time * 24.0 + seed * 12.0);
    float inten = clamp((1.0 - u) * 1.12 + wave * 0.16 - capInset * 0.22, 0.0, 1.0);
    col = mapWeaponRamp(inten);
    if (u < 0.26 + wave * 0.08 && endDist > 4.0) col = BONE_CORE;
    if (acrossP > effHalf - 1.5 || endDist < 1.5) col = uRamp[3].rgb;
  } else {
    /* Tesla / Pulse Grid */
    float bolt = texture(uNoise, artP / 36.0 + vec2(-time * 2.4 + seed, time * 1.2)).g;
    float inten = clamp(0.22 + pow(max(bolt, 1e-4), 1.8) * 0.95 + (minEdge < 2.5 ? 0.4 : 0.0), 0.0, 1.0);
    col = mapWeaponRamp(inten);
  }

  if (frameBorder) {
    if (minEdge < 1.1) col = uRamp[3].rgb;
    else if (minEdge < 2.1) col = BONE_CORE;
  }

  /* Rule glyphs inside zone with dark contrast backing */
  if (ruleMotif(artP, uC.x, time) > 0.5 && (!frameBorder || minEdge >= 2.1)) col = BONE_CORE;

  fragColor = vec4(col, 1.0);
}`;

/* 11. Volumetric Cone: mode 0 = Fire Flamethrower (05), 1 = Light/Laser Fan, 2 = Gas Cone, 3 = Field/Holo/Rule Sweep */
const FRAG_CONE = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float mode = uB.z, spread = max(uB.w, 0.05), isAdd = uC.w;

  /* Quad origin is at left-middle (0, 0.5): map to local polar (rNorm, angNorm) */
  vec2 p = vec2(uv.x, (uv.y - 0.5) * 2.0 * sin(min(spread, 1.48)));
  float r = length(p);
  float ang = atan(p.y, max(p.x, 1e-4));
  float angNorm = abs(ang) / spread; /* 0 = center, 1 = cone edge */

  if (r > 1.0 || angNorm > 1.0) discard;

  if (isAdd > 0.5) {
    float halo = (1.0 - smoothstep(0.2, 1.0, angNorm)) * (1.0 - smoothstep(0.5, 1.0, r));
    fragColor = addGlow(halo * (mode > 2.5 ? 0.42 : 0.80), uRamp[mode > 2.5 ? 1 : 0].rgb, alpha * (mode > 2.5 ? 0.4 : 0.62));
    return;
  }

  vec2 polar = vec2(r, ang / max(spread, 0.05) * 0.5 + 0.5);
  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;

  vec3 col = uRamp[1].rgb;
  if (mode < 0.5) {
    /* 05 Flamethrower Cone: domain-warped roaring flame tongues */
    float n1 = texture(uNoise, vec2(r * 2.2 - time * 3.8 + seed, polar.y * 1.4)).r;
    float n2 = texture(uNoise, vec2(r * 3.5 - time * 5.6 - n1 * 0.3, polar.y * 2.0)).r;
    float cut = angNorm + (n2 - 0.45) * 0.42 + smoothstep(0.76, 1.0, r) * 0.55;
    if (cut > 1.0) discard;
    float inten = clamp((1.0 - r * 0.55) * (1.0 - cut * 0.72) + n1 * 0.32, 0.0, 1.0);
    col = mapWeaponRamp(inten);
    if (cut > 0.85) col = uRamp[3].rgb;
  } else if (mode < 1.5) {
    /* Volumetric Light / Laser Projector Fan: crisp radiating beam striations */
    float beams = pow(max(abs(sin((polar.y - 0.5) * 18.85)), 1e-4), 0.75);
    float ray = texture(uNoise, vec2(r * 1.4 - time * 2.6 + seed, polar.y * 3.5)).g;
    float centerLance = 1.0 - smoothstep(0.0, 0.16, angNorm);
    float inten = clamp(0.18 + beams * 0.48 * (1.0 - r * 0.45) + centerLance * 0.48 + ray * 0.22, 0.0, 1.0);
    col = mapWeaponRamp(inten);
    if (angNorm > 0.90 || r > 0.94) col = uRamp[3].rgb;
  } else if (mode < 2.5) {
    /* Gas Cone */
    float cell = texture(uNoise, vec2(r * 2.0 - time * 1.4 + seed, polar.y * 2.0)).b;
    float cut = angNorm + (cell - 0.5) * 0.32;
    if (cut > 1.0) discard;
    col = mapWeaponRamp(clamp(0.32 + (1.0 - r * 0.5) * 0.42 + cell * 0.36, 0.0, 1.0));
    if (cut > 0.84) col = uRamp[3].rgb;
  } else {
    /* Pressure: bowed fronts of light running out, air between them. You see through it. */
    float n = texture(uNoise, vec2(r * 2.0 - time * 1.2 + seed, polar.y * 2.4)).r;
    float front = fract(r * max(5.0, uB.x / 110.0) + angNorm * angNorm * 0.35 - time * 3.0 + n * 0.12);
    bool wall = angNorm > 0.93;
    if (!wall && front < 0.52 && bayer4(gl_FragCoord.xy) > 0.16 + 0.2 * n) discard;
    float inten = clamp((front - 0.5) * 1.7 * (1.0 - angNorm * 0.35) + 0.12, 0.0, 1.0);
    col = mapWeaponRamp(inten);
    if (front > 0.93) col = BONE_CORE;
    if (wall) col = uRamp[1].rgb;
  }

  vec2 artP = vec2(r * uB.x * 0.5, ang * r * uB.x * 0.5);
  if (ruleMotif(artP, uC.x, time) > 0.5) col = BONE_CORE;

  fragColor = vec4(col, 1.0);
}`;

/* 12. 14 Hologram Ghost Orb/Silhouette */
const FRAG_HOLO_ORB = COMMON_FRAG + `
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, alpha = uA.y, seed = uA.w;
  float isAdd = uC.w;
  vec2 artP = (uv - 0.5) * max(uB.xy * 0.5, vec2(2.0));
  float glitch = sin(artP.y * 1.6 + time * 20.0 + seed * 12.0) * 0.06;
  vec2 c = (vec2(uv.x + glitch, uv.y) - 0.5) * 2.0;
  float r = length(c);
  if (r > 1.0) discard;

  if (isAdd > 0.5) {
    float rim = 1.0 - smoothstep(0.0, 0.45, abs(r - 0.82));
    fragColor = addGlow(rim * 0.85, uRamp[0].rgb, alpha * 0.65);
    return;
  }

  float scan = step(0.42, fract(artP.y * 0.5 + time * 1.8));
  if (scan < 0.5 && r < 0.78) discard;
  float rim = smoothstep(0.68, 0.92, r);
  float inten = clamp(0.48 + rim * 0.55 + (1.0 - r) * 0.2, 0.0, 1.0);
  vec3 col = mapWeaponRamp(inten);
  if (r > 0.86) col = BONE_CORE;
  float a = step(bayer4(gl_FragCoord.xy), alpha);
  if (a < 0.5) discard;
  fragColor = vec4(col, 1.0);
}`;

/* The dodge rooms' beam (ray.ts). uB.w = ticks since it fired, uC.z = its far end is in the air, uA.y = 1 .. 0 as it cools */
/* the beams of the dodge rooms: one value field (cross section + moving noise + twisting strands), cut into five flat bands
   that shift hue as they darken; a strip of dither only where two bands meet */
const FRAG_BEAM_RAY = COMMON_FRAG + `
float strand(float x, float y, float r, float a) {
  float w = 0.7 + r * 0.05; return (1.0 - smoothstep(w * 0.6, w + 0.7, abs(y - sin(a) * r))) * (0.3 + 0.7 * smoothstep(-0.6, 0.8, cos(a)));
}
vec3 bands(float v, vec2 p) {
  float s = clamp(v, 0.0, 0.999) * 5.0, i = floor(s), b = bayer4(p);
  i += step(b, clamp((fract(s) - 0.82) / 0.18, 0.0, 1.0) * 0.999);
  vec3 low = mix(uRamp[3].rgb, vec3(0.24, 0.05, 0.36), 0.45), shade = mix(uRamp[2].rgb, vec3(0.36, 0.08, 0.44), 0.22);
  return i < 1.0 ? low : i < 2.0 ? shade : i < 3.0 ? uRamp[1].rgb : i < 4.0 ? mix(uRamp[0].rgb, vec3(1.0, 0.86, 0.6), 0.4) : BONE_CORE;
}
void main() {
  vec2 uv = snapUv(vUv, uB.xy);
  float time = uA.x, f = uA.y, seed = uA.w, kind = uB.z, age = uB.w;
  bool fire = kind > 1.5, light = kind > 0.5 && !fire, open = uC.z > 0.5;
  float len = uB.x * 0.5, H = uB.y * 0.25, x = uv.x * len, y = (uv.y - 0.5) * uB.y * 0.5, d = abs(y) / H;
  vec2 cell = vec2(x, y + 512.0);
  float slow = texture(uNoise, vec2(x / 170.0 - time * 1.3 + seed, y / 60.0 + seed)).g;
  float fast = texture(uNoise, vec2(x / 64.0 - time * 3.6 + seed, y / 34.0 + 0.3)).a;
  /* pulses run from the mouth to the wall: sharp in front, a long tail */
  float p = fract(x / 120.0 - time * 2.6 + seed), pulse = p * p * p * (1.0 - smoothstep(0.92, 1.0, p));

  if (uC.w > 0.5) {
    /* the air round it: long licks that lean back along the beam, flat steps, no haze */
    float side = y < 0.0 ? 0.17 : 0.67, sx = x + abs(y) * 2.6, lick = texture(uNoise, vec2(sx / 230.0 - time * 1.1 + seed, side + d * 0.05)).g * 0.75 + texture(uNoise, vec2(sx / 96.0 - time * 1.9, side + 0.2)).a * 0.25;
    float in0 = smoothstep(0.0, H * 0.6, x), out0 = 1.0 - smoothstep(len - H * 0.7, len, x) * uC.z, v = ((1.0 - d) * 1.35 + (lick - 0.5) * (light ? 0.35 : 1.0) + pulse * 0.25) * in0 * out0 + 0.4 * max(0.0, 1.0 - age / 7.0) * (1.0 - d);
    float q = v > 0.98 ? 1.0 : v > 0.7 ? 0.62 : v > 0.44 ? 0.3 : 0.0, a = q * (light ? 0.26 : 0.36) * f;
    if (a <= 0.0) discard;
    fragColor = vec4(mix(uRamp[2].rgb, uRamp[1].rgb, q) * a, a);
    return;
  }
  /* round at the mouth, and where it stops in the air */
  float m = H - x, e = open ? x - (len - H) : -1.0;
  if ((m > 0.0 && m * m + y * y > H * H) || (e > 0.0 && e * e + y * y > H * H)) discard;
  float edge = 1.0 - (fire ? 0.42 : light ? 0.05 : 0.14) * smoothstep(0.36, 0.72, fast);
  if (fire && open) edge *= 1.0 - 0.8 * smoothstep(len - 3.0 * H, len, x);   /* a tongue ends in a point */
  if (d > edge) discard;
  /* cooling: eaten from the outside in, in shreds */
  float eat = smoothstep(0.25, 0.75, texture(uNoise, vec2(x / 210.0 + seed, y / 34.0 + seed)).g);
  if (f < 1.0 && eat * 0.6 + d * 0.6 > f * 1.2) discard;

  float u = 1.0 - d / edge, v;
  if (fire) v = 0.1 + u * 0.78 + (fast - 0.5) * 0.6 + (slow - 0.5) * 0.35 + pulse * 0.25;
  else if (light) {
    /* a shaft through glass: long still streaks, a slow shimmer, dust */
    float streak = texture(uNoise, vec2(seed + x / 5200.0, y / 40.0 + seed)).g, shim = texture(uNoise, vec2(x / 420.0 - time * 0.7, seed)).g;
    v = 0.3 + u * 0.44 + (streak - 0.5) * 0.55 + (shim - 0.5) * 0.22 + pulse * 0.18;
    if (fract(sin(floor(x - time * 46.0) * 12.9 + floor(y) * 78.2 + seed) * 43758.5) > 0.988) v += 0.4;
  } else {
    /* a thin white wire, and two strands wound round it */
    float a = x * 0.085 - time * 10.0 + seed * 6.28, wire = 1.0 - smoothstep(0.6, 1.3, abs(y) - H * 0.03 - pulse * H * 0.16);
    v = 0.2 + u * 0.32 + (slow - 0.5) * 0.12;
    v = max(v, 0.74 * max(strand(x, y, H * 0.7, a), strand(x, y, H * 0.7, a + 3.14)));
    v = max(v, wire * 0.99); if (d < 0.36 + pulse * 0.2) v = max(v, 0.68);
  }
  if (H > 3.0 && !light && abs(y) > H * edge - 1.0) v = min(v, 0.3);   /* a dark rim, so it stands off any floor */
  if (age < 3.0) v = max(v, 0.62 + u * 0.4);
  if (f < 1.0) v *= 0.35 + 0.65 * f;
  fragColor = vec4(bands(v, cell), 1.0);
}`;

export type ShaderKind =
  | 'beam_laser'
  | 'beam_overdrive'
  | 'beam_deathray'
  | 'beam_ray'
  | 'arc_tesla'
  | 'orb_energy'
  | 'blast_nuke'
  | 'slash_katana'
  | 'portal_rift'
  | 'ring_wave'
  | 'zone_field'
  | 'cone_sweep'
  | 'holo_ghost';

const FRAGS: Record<ShaderKind, string> = {
  beam_laser: FRAG_BEAM_LASER,
  beam_overdrive: FRAG_BEAM_OVERDRIVE,
  beam_deathray: FRAG_BEAM_DEATHRAY,
  beam_ray: FRAG_BEAM_RAY,
  arc_tesla: FRAG_ARC_TESLA,
  orb_energy: FRAG_ORB_ENERGY,
  blast_nuke: FRAG_BLAST_NUKE,
  slash_katana: FRAG_SLASH_KATANA,
  portal_rift: FRAG_PORTAL,
  ring_wave: FRAG_RING,
  zone_field: FRAG_ZONE,
  cone_sweep: FRAG_CONE,
  holo_ghost: FRAG_HOLO_ORB
};

const src = (kind: ShaderKind) => ({ vertex: MESH_VERT, fragment: FRAGS[kind], name: 'exo-hz-' + kind });
export const SRC = (Object.keys(FRAGS) as ShaderKind[]).map(src);
const programCache = new Map<ShaderKind, GlProgram>();

export function getProgram(kind: ShaderKind): GlProgram {
  let p = programCache.get(kind);
  if (!p) {
    p = GlProgram.from(src(kind));
    programCache.set(kind, p);
  }
  return p;
}

export interface HzUniforms {
  uA: Float32Array;
  uB: Float32Array;
  uC: Float32Array;
  uRamp: Float32Array;
  uGaps?: Float32Array;
  uRing?: Float32Array;
  uClip?: Float32Array;
  uXform?: Float32Array;
}

export interface HzShaderSlot {
  shader: Shader;
  group: UniformGroup;
  u: HzUniforms;
}

/** Create one pooled Shader + pre-allocated UniformGroup sharing the compiled GlProgram and uNoise. */
export function makeShaderSlot(kind: ShaderKind): HzShaderSlot {
  const uA = new Float32Array(4);
  const uB = new Float32Array(4);
  const uC = new Float32Array(4);
  const uRamp = new Float32Array(16);
  const u: HzUniforms = { uA, uB, uC, uRamp };
  const defs: Record<string, { value: Float32Array; type: 'vec4<f32>'; size?: number }> = {
    uA: { value: uA, type: 'vec4<f32>' },
    uB: { value: uB, type: 'vec4<f32>' },
    uC: { value: uC, type: 'vec4<f32>' },
    uRamp: { value: uRamp, type: 'vec4<f32>', size: 4 }
  };
  if (kind === 'ring_wave') {
    const uGaps = new Float32Array(16);
    const uRing = new Float32Array(4);
    u.uGaps = uGaps; u.uRing = uRing;
    defs.uGaps = { value: uGaps, type: 'vec4<f32>', size: 4 };
    defs.uRing = { value: uRing, type: 'vec4<f32>' };
  } else if (kind === 'zone_field') {
    const uClip = new Float32Array(4);
    const uXform = new Float32Array([0, 0, 1, 0]);
    u.uClip = uClip; u.uXform = uXform;
    defs.uClip = { value: uClip, type: 'vec4<f32>' };
    defs.uXform = { value: uXform, type: 'vec4<f32>' };
  }
  const group = new UniformGroup(defs);
  const shader = new Shader({
    glProgram: getProgram(kind),
    resources: { group, uNoise: noiseTexture().source }
  });
  return { shader, group, u };
}
