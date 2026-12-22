/* The mood of the whole game, once, over every scene: darks fall to black, colour drains to ash violet.
   Violet and blood red keep their colour, a flame keeps some, everything else is almost ash. Near white stays, so text and bullets still read. */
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
/* ash: the ramp of the landing page's night */
vec3 ash(float y){
  const vec3 R[8] = vec3[8](vec3(0.0, 0.0, 0.004), vec3(0.066, 0.056, 0.104), vec3(0.132, 0.110, 0.202), vec3(0.226, 0.190, 0.330), vec3(0.372, 0.326, 0.494), vec3(0.560, 0.510, 0.660), vec3(0.800, 0.760, 0.832), vec3(0.957, 0.933, 0.902));
  float k = clamp(y / 0.97, 0.0, 1.0) * 7.0, i = min(6.0, floor(k)); return mix(R[int(i)], R[int(i) + 1], k - i); }
float near(float h, float at, float wide){ float d = abs(h - at); d = min(d, 6.0 - d); return max(0.0, 1.0 - d / wide); }
void main(){
  vec4 src = texture(uTexture, vTextureCoord);
  if (src.a <= 0.0) { finalColor = vec4(0.0); return; }
  vec3 c = src.rgb / src.a; float y = luma(c), hi = max(c.r, max(c.g, c.b)), d = hi - min(c.r, min(c.g, c.b));
  float h = d < 0.001 ? 0.0 : hi == c.r ? mod((c.g - c.b) / d, 6.0) : hi == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  float keep = 0.24 + 0.66 * near(h, 4.4, 0.8) + (0.58 * near(h, 0.0, 0.36) + 0.40 * near(h, 0.62, 0.5)) * smoothstep(0.10, 0.45, y + d * 0.25);
  vec3 a = ash(y); float ya = luma(a);
  /* a small vivid red or violet thing is a heart, a bullet, a blade: it keeps its strength */
  float vivid = smoothstep(0.52, 0.80, d) * max(near(h, 0.12, 0.44), near(h, 4.4, 0.8));
  vec3 own = c * mix(ya / max(y, 0.002), 0.94, vivid);
  vec3 g = mix(a, own, min(1.0, max(keep, vivid) * uMood.x));
  finalColor = vec4(clamp(mix(c, g, uMood.y), 0.0, 1.0) * src.a, src.a);
}`;

export function makeGrade() {
  const fu = new UniformGroup({ uMood: { value: new Float32Array([1, 1, 0, 0]), type: 'vec4<f32>' as const } });
  const filter = new Filter({ glProgram: GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'neu-grade' }), resources: { fu } });
  filter.resolution = 'inherit';
  return filter;
}
