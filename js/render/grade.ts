/* The mood of the whole game, once, over every scene: deep night shadows with real zone colours kept alive.
   Darker and moodier than raw full-colour paint, without draining every room to monochrome ash. Near white stays, so text and bullets still read. */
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
uniform vec4 uMood;   /* colour kept, darkness, -, - */
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
/* deep night ramp: dark in the lows, lifted in the mids so stone, foliage and sprites keep crisp detail */
vec3 ash(float y){
  const vec3 R[8] = vec3[8](vec3(0.0, 0.0, 0.004), vec3(0.068, 0.058, 0.106), vec3(0.140, 0.118, 0.208), vec3(0.244, 0.212, 0.342), vec3(0.394, 0.352, 0.506), vec3(0.584, 0.538, 0.672), vec3(0.810, 0.774, 0.840), vec3(0.960, 0.938, 0.910));
  float k = clamp(y / 0.97, 0.0, 1.0) * 7.0, i = min(6.0, floor(k)); return mix(R[int(i)], R[int(i) + 1], k - i); }
float near(float h, float at, float wide){ float d = abs(h - at); d = min(d, 6.0 - d); return max(0.0, 1.0 - d / wide); }
void main(){
  vec4 src = texture(uTexture, vTextureCoord);
  if (src.a <= 0.0) { finalColor = vec4(0.0); return; }
  vec3 c = src.rgb / src.a; float y = luma(c), hi = max(c.r, max(c.g, c.b)), d = hi - min(c.r, min(c.g, c.b));
  float h = d < 0.001 ? 0.0 : hi == c.r ? mod((c.g - c.b) / d, 6.0) : hi == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  float keep = 0.55 + 0.36 * near(h, 4.4, 0.85) + (0.40 * near(h, 0.0, 0.40) + 0.32 * near(h, 0.68, 0.55)) * smoothstep(0.08, 0.42, y + d * 0.25);
  vec3 a = ash(y); float ya = luma(a);
  /* a small vivid red, flame or violet thing is a heart, a bullet, a lamp: it keeps its strength */
  float vivid = smoothstep(0.48, 0.78, d) * max(near(h, 0.14, 0.48), near(h, 4.4, 0.85));
  vec3 own = c * mix(ya / max(y, 0.002), 0.95, vivid);
  vec3 g = mix(a, own, min(1.0, max(keep, vivid) * uMood.x));
  finalColor = vec4(clamp(mix(c, g, uMood.y), 0.0, 1.0) * src.a, src.a);
}`;

export function makeGrade() {
  const fu = new UniformGroup({ uMood: { value: new Float32Array([1, 0.86, 0, 0]), type: 'vec4<f32>' as const } });
  const filter = new Filter({ glProgram: GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'neu-grade' }), resources: { fu } });
  filter.resolution = 'inherit';
  return filter;
}
