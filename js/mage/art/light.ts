/* The one light pass of the alcove: albedo + normals in, candle light out. Only the candles that burn light anything. */
import { Geometry, GlProgram, Mesh, Shader, Texture, UniformGroup, type TextureSource } from 'pixi.js';

/** 18 of his, 16 of yours (15, and one for the Heart of Credit) */
export const LAMPS = 34;

const VERT = `#version 300 es
in vec2 aPosition; void main(){ gl_Position = vec4(aPosition, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
out vec4 finalColor;
uniform sampler2D uA, uN;
uniform vec4 uL[${LAMPS}];  /* x, y, radius, power */
uniform vec4 uE;            /* his two eyes, x y x y */
uniform vec4 uF;            /* reveal 0..1, dark 0..1 */

float bayer(ivec2 p){ int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0; }

void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(uA, p, 0).rgb, n = texelFetch(uN, p, 0).rgb;
  int mode = int(floor(n.b * 255.0 / 50.0 + 0.5));
  float b = bayer(p), near = 1e4;
  vec2 q = vec2(p);
  vec2 nn = n.rg * 2.0 - 1.0;
  if (mode == 1) nn = vec2(nn.x * 0.8, nn.y * 0.6 - 0.35);
  else if (mode == 2) nn = vec2(0.0, -0.5);
  else if (mode == 4) nn.y -= 0.5;
  float v = 0.0;
  for (int i = 0; i < ${LAMPS}; i++) {
    vec4 l = uL[i];
    if (l.w <= 0.0) continue;
    vec2 d = l.xy - q; float len = length(d);
    near = min(near, len);
    float k = 1.0 - len / l.z;
    if (k <= 0.0) continue;
    float z = l.z > 180.0 ? 34.0 : 24.0;
    v += k * k * max(0.1, (dot(d, nn) + z) / length(vec3(d, z))) * l.w;
  }
  v = floor(min(1.5, v) * 9.0 + 0.5 + (b - 0.5) * 0.45) / 9.0;
  if (mode == 1) {
    /* the eyes light the top of the beard: the face still reads when one candle is left */
    float e = max(max(0.0, 1.0 - length(uE.xy - q) / 46.0), max(0.0, 1.0 - length(uE.zw - q) / 46.0));
    v = max(v, floor(e * e * 4.0 + b) / 9.0);
    v = min(v, 1.0);
    c *= vec3(0.34 + v * 0.92, 0.31 + v * 0.8, 0.42 + v * 0.66);
  } else if (mode != 3) {
    if (mode == 2) v = v * 1.25 + 0.1;
    if (mode == 4) v = v * 1.4 + 0.42;
    c *= vec3(0.2 + v * 1.08, 0.17 + v * 0.7, 0.29 + v * 0.46);
  }
  c = floor(min(c, 1.0) * 63.75 + 0.5) / 63.75;
  if (uF.x < 1.0 && near > uF.x * 420.0 + (b - 0.5) * 14.0) c = vec3(0.0);
  c *= 1.0 - floor(uF.y * 4.0 + b) / 4.0;
  finalColor = vec4(max(c, 0.0), 1.0);
}`;
export const SRC = [{ vertex: VERT, fragment: FRAG, name: 'neu-mage-light' }];

export interface LightPass { quad: Mesh; lamps: Float32Array; eyes: Float32Array; fx: Float32Array; update(): void; destroy(): void }

export function lightPass(albedo: TextureSource, normal: TextureSource): LightPass {
  const u = new UniformGroup({
    uL: { value: new Float32Array(LAMPS * 4), type: 'vec4<f32>', size: LAMPS },
    uE: { value: new Float32Array(4), type: 'vec4<f32>' },
    uF: { value: new Float32Array([1, 0, 0, 0]), type: 'vec4<f32>' }
  });
  const shader = new Shader({ glProgram: GlProgram.from(SRC[0]), resources: { u, uA: albedo, uN: normal } });
  const quad = new Mesh({ geometry: new Geometry({ attributes: { aPosition: [-1, -1, 1, -1, 1, 1, -1, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] }), shader: shader as never, texture: Texture.WHITE });
  const un = u.uniforms as unknown as { uL: Float32Array; uE: Float32Array; uF: Float32Array };
  return { quad: quad as unknown as Mesh, lamps: un.uL, eyes: un.uE, fx: un.uF, update: () => u.update(), destroy: () => { quad.destroy(); shader.destroy(); } };
}
