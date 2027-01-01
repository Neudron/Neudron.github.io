/* Polterghast's ectoplasm: the shader of his legs and of the dark that closes in. After Infernum Mode's PolterghastEctoplasmShader.fx
   and CircleCutout2 (Copyright (c) 2025 Javyz, MIT). Every petal is a quad in one mesh, drawn once into a room-sized texture
   (1 texel = 1 room px, so it comes out pixelated) and laid over the light as one additive quad. Nothing is made per frame. */
import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader, Sprite, UniformGroup, type Renderer } from 'pixi.js';
import { noiseTexture } from '../exo/gfx/shaders.ts';

const W = 640, H = 384, MAX = 192, STRIDE = 9;

const VERT = `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aColor; in float aSeed;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
out vec2 vUv; out vec4 vColor; out float vSeed; out vec2 vPos;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUv = aUV; vColor = aColor; vSeed = aSeed; vPos = aPosition;
}`;

/* uHole: where a leg goes behind him and behind the hero (centre, half size) */
const PETAL = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vColor; in float vSeed; in vec2 vPos;
uniform sampler2D uNoise;
uniform vec4 uA;            /* time, the texture's top */
uniform vec4 uClip;         /* x0, y0, x1, y1: the air of the room, under the boss bar */
uniform vec4 uHole[2];
out vec4 o;
void main() {
  float t = uA.x;
  vec4 base = texture(uNoise, vUv * vec2(0.6, 0.25) + vSeed);
  float mul = base.b * 0.1 + sin(t * 22.0 + vUv.x * 6.283) * 0.09;
  vec2 nc = vec2(vUv.x + base.g * mul - mul * 0.5 - t * 0.46, vUv.y * 0.35 + vSeed);
  float n = texture(uNoise, nc).r, vein = texture(uNoise, nc * vec2(1.6, 1.4)).g;
  /* a petal: fat in the middle, pointed at both ends */
  float wide = 0.2 + 0.8 * pow(max(0.0, sin(3.14159 * clamp(vUv.x, 0.0, 1.0))), 0.6);
  float across = (vUv.y - 0.5) / wide;
  float d = length(vec2(vUv.x - 0.5, across)) * 1.414;
  if (d > 0.8) discard;
  /* flat steps only: a rim, two shades of body, a light streak, the core. Nothing fades between them */
  float mid = 1.0 - smoothstep(0.1, 0.45, abs(vUv.x - 0.5)), line = abs(across + (base.g - 0.5) * 0.12);
  int step_ = d > 0.66 ? 0 : d > 0.5 ? 1 : 2;
  if (step_ == 2 && (vein > 0.7 || (line < 0.22 && mid > 0.3))) step_ = 3;
  if (step_ == 3 && line < 0.11 && mid * (0.5 + n) > 0.55) step_ = 4;
  vec3 c = vColor.rgb;
  vec3 col = step_ == 0 ? c * 0.34 : step_ == 1 ? c * 0.68 : step_ == 2 ? c : mix(c, vec3(1.0), step_ == 3 ? 0.4 : 0.82);
  float fade = 1.0;
  vec2 p = floor(vPos) + 0.5;
  for (int i = 0; i < 2; i++) if (uHole[i].z > 0.0) fade *= smoothstep(0.7, 1.15, length((p - uHole[i].xy) / uHole[i].zw));
  fade = floor(fade * 3.0 + 0.5) / 3.0 * step(uClip.y, p.y) * step(uClip.x, p.x) * step(p.x, uClip.z) * step(p.y, uClip.w);
  float a = vColor.a * fade;
  o = vec4(col * a, (step_ == 0 ? 0.3 : 1.0) * a);
}`;

/* black outside the circle, its edge a ragged band of flowing ectoplasm */
const SHROUD = `#version 300 es
precision highp float;
in vec2 vPos;
uniform sampler2D uNoise;
uniform vec4 uS;            /* x, y, r, a */
uniform vec4 uT;            /* time, hero x, hero y */
out vec4 o;
void main() {
  vec2 p = floor(vPos) + 0.5;
  float t = uT.x, r = uS.z, d = distance(p, uS.xy), cut = min(r * 0.3, 50.0);
  vec2 warp = vec2(texture(uNoise, p / 310.0 + vec2(t * 0.05, 0.0)).r, texture(uNoise, p / 270.0 - vec2(0.0, t * 0.07)).r) - 0.5;
  float n = texture(uNoise, p / 190.0 + warp * 0.55 + vec2(0.0, t * 0.11)).r;
  float m = texture(uNoise, p / 96.0 - warp * 0.8 - vec2(t * 0.13, t * 0.05)).a;
  float e = d - r + (n + m * 0.6 - 0.8) * cut * 1.35 + warp.x * cut * 0.4;
  if (e < -3.0) { discard; }
  if (e < 0.0) { float g = (e + 3.0) / 3.0 * 0.35 * uS.w; o = vec4(vec3(0.1, 0.75, 0.82) * g, g * 0.6); return; }
  float band = 1.0 - smoothstep(4.0, 26.0 + cut * 0.9, e + (m - 0.5) * 34.0);
  float swirl = texture(uNoise, p / 130.0 + warp * 0.9 + vec2(t * 0.09, -t * 0.04)).g;
  vec3 col = mix(vec3(0.0, 0.0, 0.004), mix(vec3(0.02, 0.2, 0.3), vec3(0.36, 0.95, 1.0), clamp(band * (0.55 + swirl) - 0.12, 0.0, 1.0)), band);
  if (e < 2.5) col = mix(col, vec3(0.7, 0.98, 1.0), 0.75);
  col = floor(col * 14.0 + 0.5) / 14.0;
  /* whoever stands in it must still be seen */
  float a = uS.w * (e < 26.0 ? 1.0 : 0.985) * mix(0.25, 1.0, smoothstep(0.8, 1.5, length((p - uT.yz) / vec2(11.0, 17.0))));
  o = vec4(col * a, a);
}`;
export const SRC = [{ vertex: VERT, fragment: PETAL, name: 'polt-petal' }, { vertex: VERT, fragment: SHROUD, name: 'polt-shroud' }];

export interface Ecto {
  /** start a frame of petals */
  begin(): void;
  /** a petal from (ax, ay) to (bx, by) in room px, `half` px to each side */
  petal(ax: number, ay: number, bx: number, by: number, half: number, r: number, g: number, b: number, a: number, seed: number): void;
  hole(i: 0 | 1, x: number, y: number, rx: number, ry: number): void;
  /** nothing of a petal shows outside this box */
  clip(x0: number, y0: number, x1: number, y1: number): void;
  /** draw them into the texture and hang it on `node` (room px); (0, top) = the texture's corner */
  end(node: Container, top: number, time: number): void;
  shroud(node: Container, x: number, y: number, r: number, a: number, top: number, time: number, heroX: number, heroY: number): void;
  destroy(): void;
}

export function makeEcto(renderer: Renderer): Ecto {
  const noise = noiseTexture().source;
  const data = new Float32Array(MAX * 4 * STRIDE), index = new Uint32Array(MAX * 6);
  for (let i = 0; i < MAX; i++) index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
  const buffer = new Buffer({ data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  const stride = STRIDE * 4;
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer, format: 'float32x2', stride, offset: 0 },
      aUV: { buffer, format: 'float32x2', stride, offset: 8 },
      aColor: { buffer, format: 'float32x4', stride, offset: 16 },
      aSeed: { buffer, format: 'float32', stride, offset: 32 }
    },
    indexBuffer: index
  });
  const uA = new Float32Array(4), uHole = new Float32Array(8), uClip = new Float32Array(4);
  const group = new UniformGroup({ uA: { value: uA, type: 'vec4<f32>' }, uHole: { value: uHole, type: 'vec4<f32>', size: 2 }, uClip: { value: uClip, type: 'vec4<f32>' } });
  const shader = new Shader({ glProgram: GlProgram.from(SRC[0]), resources: { group, uNoise: noise } });
  const mesh = new Mesh({ geometry, shader });
  /* within the texture a petal covers what is under it: summed, the four roots burn out to a white knot */
  const stage = new Container(); stage.addChild(mesh);
  const rt = RenderTexture.create({ width: W, height: H, scaleMode: 'nearest' });
  /* the plat layer owns the tree these hang in and may destroy them with it: they are made again */
  type Hung<T> = T & { __neuPlatPoolKind?: string };
  let out: Hung<Sprite> | null = null, dark: Hung<Mesh<Geometry, Shader>> | null = null;

  /* the dark: one quad far bigger than the room */
  const sq = new Float32Array(4 * STRIDE), sbuf = new Buffer({ data: sq, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  const sgeo = new Geometry({ attributes: { aPosition: { buffer: sbuf, format: 'float32x2', stride, offset: 0 }, aUV: { buffer: sbuf, format: 'float32x2', stride, offset: 8 }, aColor: { buffer: sbuf, format: 'float32x4', stride, offset: 16 }, aSeed: { buffer: sbuf, format: 'float32', stride, offset: 32 } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) });
  const uS = new Float32Array(4), uT = new Float32Array(4);
  const sgroup = new UniformGroup({ uS: { value: uS, type: 'vec4<f32>' }, uT: { value: uT, type: 'vec4<f32>' } });
  const sshader = new Shader({ glProgram: GlProgram.from(SRC[1]), resources: { sgroup, uNoise: noise } });

  let n = 0, was = 0;
  const vert = (i: number, x: number, y: number, u: number, v: number, r: number, g: number, b: number, a: number, seed: number): void => {
    data[i] = x; data[i + 1] = y; data[i + 2] = u; data[i + 3] = v; data[i + 4] = r; data[i + 5] = g; data[i + 6] = b; data[i + 7] = a; data[i + 8] = seed;
  };
  return {
    begin() { n = 0; uHole.fill(0); },
    petal(ax, ay, bx, by, half, r, g, b, a, seed) {
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (n >= MAX || len < 1 || a <= 0.01) return;
      const nx = -dy / len * half, ny = dx / len * half, i = n++ * 4 * STRIDE;
      vert(i, ax - nx, ay - ny, 0, 0, r, g, b, a, seed); vert(i + STRIDE, bx - nx, by - ny, 1, 0, r, g, b, a, seed);
      vert(i + STRIDE * 2, bx + nx, by + ny, 1, 1, r, g, b, a, seed); vert(i + STRIDE * 3, ax + nx, ay + ny, 0, 1, r, g, b, a, seed);
    },
    hole(i, x, y, rx, ry) { uHole[i * 4] = x; uHole[i * 4 + 1] = y; uHole[i * 4 + 2] = rx; uHole[i * 4 + 3] = ry; },
    clip(x0, y0, x1, y1) { uClip[0] = x0; uClip[1] = y0; uClip[2] = x1; uClip[3] = y1; },
    end(node, top, time) {
      if (n < was) data.fill(0, n * 4 * STRIDE, was * 4 * STRIDE);
      was = n; if (!n) return;
      buffer.update(); uA[0] = time; uA[1] = top; group.update();
      mesh.position.set(0, -top);
      renderer.render({ container: stage, target: rt, clear: true, clearColor: [0, 0, 0, 0] });
      if (!out || out.destroyed) { out = new Sprite(rt); out.__neuPlatPoolKind = 'poltEcto'; }
      out.blendMode = 'add'; out.position.set(0, top); node.addChild(out);
    },
    shroud(node, x, y, r, a, top, time, heroX, heroY) {
      uS[0] = x; uS[1] = y; uS[2] = r; uS[3] = a; uT[0] = time; uT[1] = heroX; uT[2] = heroY; sgroup.update();
      const x0 = -240, x1 = W + 240, y0 = top - 200, y1 = top + H + 200;
      vert0(0, x0, y0); vert0(1, x1, y0); vert0(2, x1, y1); vert0(3, x0, y1); sbuf.update();
      if (!dark || dark.destroyed) { dark = new Mesh({ geometry: sgeo, shader: sshader }); dark.__neuPlatPoolKind = 'poltShroud'; }
      node.addChild(dark);
    },
    destroy() {
      if (out && !out.destroyed) out.destroy(); if (dark && !dark.destroyed) dark.destroy(); stage.destroy({ children: true }); geometry.destroy(true); sgeo.destroy(true); shader.destroy(); sshader.destroy(); rt.destroy(true);
    }
  };
  function vert0(i: number, x: number, y: number): void { sq[i * STRIDE] = x; sq[i * STRIDE + 1] = y; }
}
