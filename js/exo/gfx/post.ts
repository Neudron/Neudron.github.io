/* Post for the exo picture: full-target shader quads, bloom from the add layer only, warp/heat, grade, dither, impact frames.
   Everything here is in art px. Lane F1. */
import { CanvasSource, Container, Geometry, GlProgram, Matrix, Mesh, RenderTexture, Shader, Texture, UniformGroup, type Application, type TextureSource } from 'pixi.js';

const VERT = `#version 300 es
in vec2 aPosition;
out vec2 vUV; out vec2 vP;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
uniform vec4 uRect;
void main(){
  vUV = aPosition; vP = uRect.xy + aPosition * uRect.zw;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(vP, 1.0)).xy, 0.0, 1.0);
}`;
const HEAD = `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vP;
out vec4 frag;
float bayer(vec2 p){ ivec2 q = ivec2(mod(floor(p), 4.0));
  const float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[q.y * 4 + q.x] + 0.5) / 16.0; }
`;

export type Uni = Record<string, { value: any; type: string; size?: number }>;
export interface Quad { view: Container; mesh: Mesh<any, any>; u: any; rect(x: number, y: number, w: number, h: number): void; destroy(): void; }
/** what quad() hands the driver. A module lists its shaders as SRC, so gfx.ts can have them linked before a fight asks for them */
export const quadSrc = (name: string, frag: string) => ({ vertex: VERT, fragment: HEAD + frag, name });
/** a rectangle drawn by one fragment shader; vP = the rectangle's own coords, vUV = 0..1 */
export function quad(name: string, frag: string, uni: Uni, tex: Record<string, TextureSource> = {}): Quad {
  const group = new UniformGroup({ uRect: { value: new Float32Array([0, 0, 1, 1]), type: 'vec4<f32>' }, ...uni } as any);
  const shader = new Shader({ glProgram: GlProgram.from(quadSrc(name, frag)), resources: { g: group, ...tex } });
  const geometry = new Geometry({ attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] });
  const mesh = new Mesh({ geometry, shader }), view = new Container(); view.addChild(mesh);
  const u: any = group.uniforms;
  return {
    view, mesh, u,
    rect(x, y, w, h) { u.uRect[0] = x; u.uRect[1] = y; u.uRect[2] = w; u.uRect[3] = h; },
    destroy() { view.destroy({ children: true }); shader.destroy(); geometry.destroy(true); }
  };
}
/** an art-px canvas and its nearest texture; the caller destroys it with destroy(true) */
export function pix(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, smooth = false, repeat = false): Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; paint(g, w, h);
  return new Texture({ source: new CanvasSource({ resource: c, scaleMode: smooth ? 'linear' : 'nearest', addressMode: repeat ? 'repeat' : 'clamp-to-edge' }) });
}

/* bloom: 4x4 box down with a threshold, then two tent blurs */
const DOWN = `uniform sampler2D uSrc; uniform vec2 uTexel;
void main(){
  vec3 c = vec3(0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += texture(uSrc, vUV + (vec2(x, y) * 2.0 - 1.0) * uTexel).rgb;
  c *= 0.25;
  frag = vec4(max(c - 0.08, 0.0) * 1.3, 1.0);
}`;
const BLUR = `uniform sampler2D uSrc; uniform vec2 uTexel;
void main(){
  vec3 c = vec3(0); float t = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float w = (3.0 - abs(float(x))) * (3.0 - abs(float(y))); c += texture(uSrc, vUV + vec2(x, y) * uTexel).rgb * w; t += w; }
  frag = vec4(c / t, 1.0);
}`;
const COMP = `uniform sampler2D uScene, uNear, uWide;
uniform vec2 uSize, uOrigin; uniform vec3 uFlashCol; uniform float uTime, uFlash, uImpact;
uniform vec4 uWarp[8], uHeat[16];
void main(){
  vec2 px = floor(vUV * uSize) + 0.5, off = vec2(0);
  for (int i = 0; i < 8; i++) { vec4 w = uWarp[i]; if (w.w <= 0.0) continue;
    vec2 d = px - w.xy; float l = length(d), k = 1.0 - abs(l - w.z) / 16.0;
    if (k > 0.0 && l > 0.5) off -= d / l * k * k * w.w; }
  for (int i = 0; i < 16; i++) { vec4 h = uHeat[i]; if (h.w <= 0.0 || h.z <= 0.5) continue;
    float k = 1.0 - length((px - h.xy) * vec2(1.0, 0.8)) / h.z;
    if (k > 0.0) off += vec2(sin(px.y * 0.55 - uTime * 11.0 + h.x), 0.35 * sin(px.x * 0.4 + uTime * 7.0)) * min(1.0, k * 2.0) * h.w * 2.2; }
  off = floor(off + 0.5);
  vec2 uv = clamp(px + off, vec2(0.5), uSize - 0.5) / uSize;
  vec3 c = texture(uScene, uv).rgb;
  float b4 = bayer(px);
  /* grade: shadows lean violet, the whole picture sits a step down */
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  c *= mix(vec3(0.95, 0.93, 1.04), vec3(1.0), smoothstep(0.0, 0.5, lum));
  vec3 bl = texture(uNear, uv).rgb * 0.7 + texture(uWide, uv).rgb * 0.9;
  float m = max(bl.r, max(bl.g, bl.b));
  if (m > 0.004) c += bl / m * floor(min(m, 1.0) * 7.0 + b4) / 7.0 * 0.62;
  float vg = smoothstep(0.34, 0.74, length((px / uSize - 0.5) * vec2(1.0, 1.1)));
  c *= 1.0 - floor(vg * 5.0 + b4) / 5.0 * 0.5;
  c = mix(c, uFlashCol, floor(uFlash * 5.0 + b4) / 5.0 * 0.6);
  if (uImpact > 0.5) {
    vec2 d = px - uOrigin; float r = length(d), a = atan(d.y, d.x);
    /* speed lines: thin spikes that taper toward the hit */
    float k = a * 34.0, h = fract(sin(floor(k) * 91.7) * 43758.5), r0 = 46.0 + 70.0 * fract(h * 7.3);
    float ray = step(0.76, h) * step(r0, r) * step(abs(fract(k) - 0.5), min(0.34, (r - r0) / 520.0));
    bool lit = dot(c, vec3(0.3, 0.6, 0.1)) > 0.2 || ray > 0.5;
    c = lit ? vec3(0.93, 0.906, 0.87) : vec3(0.02, 0.024, 0.043);
  }
  frag = vec4(c, 1.0);
}`;
export const SRC = [quadSrc('exoDown', DOWN), quadSrc('exoBlur', BLUR), quadSrc('exoComp', COMP)];

const WARPS = 8, HEATS = 16;
export class Post {
  out = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
  private scene = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
  private add = RenderTexture.create({ width: 8, height: 8, scaleMode: 'linear' });
  private q1 = RenderTexture.create({ width: 2, height: 2, scaleMode: 'linear' });
  private q2 = RenderTexture.create({ width: 2, height: 2, scaleMode: 'linear' });
  private q3 = RenderTexture.create({ width: 2, height: 2, scaleMode: 'linear' });
  private down: Quad; private blurA: Quad; private blurB: Quad; private comp: Quad;
  private warps = Array.from({ length: WARPS }, () => ({ x: 0, y: 0, t: 1, life: 0, r: 0, s: 0 })); private wi = 0; private hi = 0; private impactT = 0; private flashV = 0;
  private clearScene = [0.0196, 0.0235, 0.043, 1]; private clearBlack = [0, 0, 0, 1];
  private aw = 8; private ah = 8;

  constructor() {
    this.out.dynamic = true;   /* a sprite shows it: the sprite has to hear about resizes */
    const texel = () => ({ uTexel: { value: new Float32Array(2), type: 'vec2<f32>' } });
    this.down = quad('exoDown', DOWN, texel(), { uSrc: this.add.source });
    this.blurA = quad('exoBlur', BLUR, texel(), { uSrc: this.q1.source });
    this.blurB = quad('exoBlur', BLUR, texel(), { uSrc: this.q2.source });
    this.comp = quad('exoComp', COMP, {
      uSize: { value: new Float32Array(2), type: 'vec2<f32>' }, uOrigin: { value: new Float32Array(2), type: 'vec2<f32>' }, uFlashCol: { value: new Float32Array(3), type: 'vec3<f32>' },
      uTime: { value: 0, type: 'f32' }, uFlash: { value: 0, type: 'f32' }, uImpact: { value: 0, type: 'f32' },
      uWarp: { value: new Float32Array(WARPS * 4), type: 'vec4<f32>', size: WARPS }, uHeat: { value: new Float32Array(HEATS * 4), type: 'vec4<f32>', size: HEATS }
    }, { uScene: this.scene.source, uNear: this.q2.source, uWide: this.q3.source });
  }
  size(aw: number, ah: number): void {
    this.aw = aw; this.ah = ah;
    const qw = Math.ceil(aw / 4), qh = Math.ceil(ah / 4);
    for (const t of [this.out, this.scene, this.add]) t.resize(aw, ah);
    for (const t of [this.q1, this.q2, this.q3]) t.resize(qw, qh);
    this.down.rect(0, 0, qw, qh); this.down.u.uTexel[0] = 1 / aw; this.down.u.uTexel[1] = 1 / ah;
    this.blurA.rect(0, 0, qw, qh); this.blurA.u.uTexel[0] = 1 / qw; this.blurA.u.uTexel[1] = 1 / qh;
    this.blurB.rect(0, 0, qw, qh); this.blurB.u.uTexel[0] = 2 / qw; this.blurB.u.uTexel[1] = 2 / qh;
    this.comp.rect(0, 0, aw, ah); this.comp.u.uSize[0] = aw; this.comp.u.uSize[1] = ah;
  }
  /** a ring of bent picture growing from x,y (art px) to radius r over `life` ticks, `s` art px of push */
  warp(x: number, y: number, r: number, life: number, s: number): void {
    if (!Number.isFinite(x + y + r + life + s) || life <= 0) return;
    const w = this.warps[this.wi++ % WARPS]; w.x = x; w.y = y; w.r = r; w.life = life; w.t = 0; w.s = s;
  }
  /** hot air for this frame only; art px, p 0..1 */
  heat(x: number, y: number, r: number, p: number): void {
    if (this.hi >= HEATS || !Number.isFinite(x + y + r + p) || r <= 0.5 || p <= 0) return;
    const a = this.comp.u.uHeat, i = this.hi++ * 4; a[i] = x; a[i + 1] = y; a[i + 2] = r; a[i + 3] = p;
  }
  flash(n: number, rgb: number): void { if (!Number.isFinite(n)) return; this.flashV = Math.max(this.flashV, Math.min(1, n)); const c = this.comp.u.uFlashCol; c[0] = (rgb >> 16 & 255) / 255; c[1] = (rgb >> 8 & 255) / 255; c[2] = (rgb & 255) / 255; }
  impact(x: number, y: number): void { if (!Number.isFinite(x + y)) return; this.impactT = 2; this.comp.u.uOrigin[0] = x; this.comp.u.uOrigin[1] = y; }
  /** once a frame, before the frame's heat() calls */
  step(ticks: number, time: number): void {
    const u = this.comp.u, a = u.uWarp;
    for (let i = 0; i < WARPS; i++) {
      const w = this.warps[i], k = w.life ? w.t / w.life : 1;
      a[i * 4] = w.x; a[i * 4 + 1] = w.y; a[i * 4 + 2] = w.r * (1 - (1 - k) * (1 - k)); a[i * 4 + 3] = k < 1 ? w.s * (1 - k) : 0;
      w.t += ticks;
    }
    u.uHeat.fill(0); this.hi = 0;
    u.uTime = time; u.uImpact = this.impactT > 0 ? 1 : 0; this.impactT -= ticks;
    u.uFlash = this.flashV; this.flashV = Math.max(0, this.flashV - 0.055 * ticks);
  }
  render(app: Application, world: Container, addLayer: Container, m: Matrix): void {
    const r = app.renderer;
    r.render({ container: addLayer, target: this.add, transform: m, clear: true, clearColor: this.clearBlack });
    r.render({ container: world, target: this.scene, clear: true, clearColor: this.clearScene });
    r.render({ container: this.down.view, target: this.q1 });
    r.render({ container: this.blurA.view, target: this.q2 });
    r.render({ container: this.blurB.view, target: this.q3 });
    r.render({ container: this.comp.view, target: this.out });
  }
  release(): void {
    for (const q of [this.down, this.blurA, this.blurB, this.comp]) q.destroy();
    for (const t of [this.out, this.scene, this.add, this.q1, this.q2, this.q3]) t.destroy(true);
  }
}
