/* The mood of the whole game, once, over every scene: deep night shadows with real zone colours kept alive,
   plus a crisp screen-space pixelation pass so smooth lighting, shadows and effects snap to a unified pixel grid. */
import { Filter, GlProgram, UniformGroup } from 'pixi.js';

const VERT = `#version 300 es
in vec2 aPosition; out vec2 vTextureCoord;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
void main(){ vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0; p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0); vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vTextureCoord; out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uMood;   /* colour kept, darkness, pixel block size (px), hud guard (+top/bot strip, -top-left/bot) */
uniform vec4 uSharp[4];   /* boxes left out of the pixel grid, px: left, top, right, bottom */
uniform vec3 uRamp[8];   /* what black to white becomes */
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
/* deep night ramp: dark in the lows, gently lifted (~5%) so stone, foliage and sprites read clearly */
vec3 ash(float y){
  float k = clamp(y / 0.97, 0.0, 1.0) * 7.0, i = min(6.0, floor(k)); return mix(uRamp[int(i)], uRamp[int(i) + 1], k - i); }
float near(float h, float at, float wide){ float d = abs(h - at); d = min(d, 6.0 - d); return max(0.0, 1.0 - d / wide); }
void main(){
  vec2 uv = vTextureCoord;
  vec2 px = uv * uInputSize.xy;
  bool hud = uMood.w > 0.0 ? (px.y < uMood.w || px.y > uOutputFrame.w - uMood.w - 10.0)
           : uMood.w < 0.0 ? ((px.x < 220.0 && px.y < -uMood.w) || px.y > uOutputFrame.w + uMood.w) : false;
  for (int n = 0; n < 4; n++) hud = hud || (px.x >= uSharp[n].x && px.y >= uSharp[n].y && px.x < uSharp[n].z && px.y < uSharp[n].w);
  if (uMood.z > 1.0 && !hud) {
    vec2 cell = vec2(uMood.z) * uInputSize.zw;
    vec2 hiUv = max(0.5 * uInputSize.zw, (uOutputFrame.zw - 0.5) * uInputSize.zw);
    uv = clamp((floor(uv / cell) + 0.5) * cell, 0.5 * uInputSize.zw, hiUv);
  }
  vec4 src = texture(uTexture, uv);
  if (src.a <= 0.0) { finalColor = vec4(0.0); return; }
  vec3 c = src.rgb / src.a; float y = luma(c), hi = max(c.r, max(c.g, c.b)), d = hi - min(c.r, min(c.g, c.b));
  float h = d < 0.001 ? 0.0 : hi == c.r ? mod((c.g - c.b) / d, 6.0) : hi == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  float keep = 0.51 + 0.40 * near(h, 4.4, 0.85) + (0.44 * near(h, 0.0, 0.40) + 0.34 * near(h, 0.68, 0.55)) * smoothstep(0.08, 0.42, y + d * 0.25);
  vec3 a = ash(y); float ya = luma(a);
  /* a small vivid red, flame or violet thing is a heart, a bullet, a lamp: it keeps its strength */
  float vivid = smoothstep(0.48, 0.78, d) * max(near(h, 0.14, 0.48), near(h, 4.4, 0.85));
  vec3 own = c * mix(ya / max(y, 0.002), 0.95, vivid);
  vec3 g = mix(a, own, min(1.0, max(keep, vivid) * uMood.x));
  finalColor = vec4(clamp(mix(c, g, uMood.y), 0.0, 1.0) * src.a, src.a);
}`;
export const SRC = [{ vertex: VERT, fragment: FRAG, name: 'neu-grade' }];

const RAMP = [0.0, 0.0, 0.004, 0.063, 0.055, 0.098, 0.128, 0.107, 0.194, 0.228, 0.196, 0.324, 0.374, 0.332, 0.486, 0.564, 0.518, 0.656, 0.800, 0.762, 0.832, 0.958, 0.935, 0.906];

export function makeGrade() {
  const fu = new UniformGroup({ uMood: { value: new Float32Array([1, 0.90, 3, 0]), type: 'vec4<f32>' as const }, uSharp: { value: new Float32Array(16), type: 'vec4<f32>' as const, size: 4 }, uRamp: { value: new Float32Array(RAMP), type: 'vec3<f32>' as const, size: 8 } });
  const filter = new Filter({ glProgram: GlProgram.from(SRC[0]), resources: { fu } });
  filter.resolution = 'inherit';
  return filter;
}
