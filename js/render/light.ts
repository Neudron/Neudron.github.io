/* Deferred light for the walk scenes.
   Pass 1 paints a light map at ART resolution (1 texel = 1 world px): wall-occluded lamps with penumbra, figure shadows,
   a low key light with cast shadows, wet-floor streaks. Pass 2 is one filter on the art container: relief from the
   albedo's own slopes, emissive pixels, ground mist, tone curve and split tone. Both work on the world's pixel grid. */
import { BufferImageSource, Container, Filter, Geometry, GlProgram, Mesh, RenderTexture, Shader, Texture, UniformGroup, type Application } from 'pixi.js';

export const LMAX = 64, CMAX = 8;

const MAP_VERT = `#version 300 es
in vec2 aPosition; void main(){ gl_Position = vec4(aPosition, 0.0, 1.0); }`;

const MAP_FRAG = `#version 300 es
precision highp float; precision highp int;
out vec4 finalColor;
uniform sampler2D uOcc;
uniform vec4 uL[${LMAX}];   /* x, y (world px), radius, power */
uniform vec4 uC[${LMAX}];   /* rgb, y shift of the shadow origin (a sconce in a wall shines from the floor in front) */
uniform vec4 uP[${CMAX}];   /* foot x, y, half width, height of a figure that casts */
uniform vec4 uBase;         /* world px of texel 0,0; light count; figure count */
uniform vec4 uRoom;         /* tiles w, h; wall face height px, < 0 = side view; wet 0..1 */
uniform vec4 uAmb;          /* ambient rgb; share of it a wall top keeps */
uniform vec4 uKeyC;         /* key rgb; cloud amount */
uniform vec4 uKeyD;         /* direction to the key (xy); shadow length px; time s */

float solidT(vec2 t){
  if (t.x < 0.0 || t.y < 0.0 || t.x >= uRoom.x || t.y >= uRoom.y) return 1.0;
  return texelFetch(uOcc, ivec2(t), 0).r;
}
float solidAt(vec2 p){ return solidT(floor(p / 16.0)); }
/* what the sun meets: nothing stands beyond the edge of the world, and a block's shadow has round, ragged corners */
float tall(vec2 t){ return t.x < 0.0 || t.y < 0.0 || t.x >= uRoom.x || t.y >= uRoom.y ? 0.0 : texelFetch(uOcc, ivec2(t), 0).r; }
float tallAt(vec2 p){ vec2 q = p / 16.0 - 0.5, i = floor(q), f = q - i;
  return mix(mix(tall(i), tall(i + vec2(1, 0)), f.x), mix(tall(i + vec2(0, 1)), tall(i + vec2(1, 1)), f.x), f.y); }
float pathT(vec2 t){ return texelFetch(uOcc, ivec2(clamp(t, vec2(0.0), uRoom.xy - 1.0)), 0).g; }
float pathAt(vec2 p){ vec2 q = p / 16.0 - 0.5, i = floor(q), f = smoothstep(0.0, 1.0, fract(q));
  return mix(mix(pathT(i), pathT(i + vec2(1, 0)), f.x), mix(pathT(i + vec2(0, 1)), pathT(i + vec2(1, 1)), f.x), f.y); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float bayer(ivec2 p){ int x = p.x & 3, y = p.y & 3;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[y * 4 + x]) + 0.5) / 16.0; }

/* 1 = the segment a -> b is clear of walls; the last px near b never block (a lamp stands in its own tile) */
float clear(vec2 a, vec2 b){
  vec2 d = b - a; float len = length(d); if (len < 9.0) return 1.0;
  float n = min(28.0, ceil(len / 5.0)); vec2 s = d / n;
  for (float i = 1.0; i < n; i++) { vec2 q = a + s * i; if (length(b - q) < 9.0 || floor(q / 16.0) == floor(b / 16.0)) break; if (solidAt(q) > 0.5) return 0.0; }
  return 1.0;
}

/* side view: stone soaks light up instead of cutting it off, so the first bricks round a lamp still glow */
float rock(vec2 p){ return texelFetch(uOcc, ivec2(clamp(floor(p / 16.0), vec2(0.0), uRoom.xy - 1.0)), 0).r; }
float soak(vec2 a, vec2 b){
  vec2 d = b - a; float len = length(d), n = clamp(ceil(len / 6.0), 1.0, 26.0), k = 0.0; vec2 s = d / n;
  for (float i = 0.0; i < n; i++) k += rock(a + s * i);
  return exp(-k * len / n / 13.0);
}

void main(){
  vec2 px = uBase.xy + floor(gl_FragCoord.xy) + 0.5;
  vec2 t = floor(px / 16.0);
  bool side = uRoom.z < 0.0;
  float wall = side ? rock(px) : solidT(t), face = 0.0, h = 0.0;
  vec2 q = px;
  if (!side && wall > 0.5) {
    for (float k = 1.0; k <= 6.0; k++) if (solidT(t + vec2(0, k)) < 0.5) {
      float bot = (t.y + k) * 16.0; h = bot - px.y;
      if (h <= uRoom.z) { face = 1.0; q = vec2(px.x, bot + 2.0); }
      break;
    }
  }
  float cap = side ? 0.0 : wall * (1.0 - face);
  /* side view: G of the map is the sky's light after a flood fill, B a floor of light under spikes and ledges */
  vec3 sum = side ? uAmb.rgb * mix(1.0, uAmb.w, wall) + uKeyC.rgb * pathAt(px) + vec3(0.26, 0.25, 0.32) * texelFetch(uOcc, ivec2(clamp(t, vec2(0.0), uRoom.xy - 1.0)), 0).b
    : uAmb.rgb * mix(1.0 + 0.7 * pathAt(q), uAmb.w, cap);
  vec2 dirSum = vec2(0.0); float wSum = dot(uAmb.rgb, vec3(0.33)) * 1.5;

  /* the key: sun or moon, low, from uKeyD; walls throw a shadow uKeyD.z long */
  if (!side && dot(uKeyC.rgb, vec3(1.0)) > 0.0) {
    float lit = 1.0;
    if (cap < 0.5) {
      float n = ceil(uKeyD.z / 4.0);
      float rag = 0.5 + (vnoise(q / 5.0) - 0.5) * 0.36;
      for (float i = 1.0; i <= n; i++) if (tallAt(q + uKeyD.xy * i * 4.0) > rag + 0.14 * i / n) { lit = 0.0; break; }
      if (face > 0.5) lit = max(lit * 0.55, 0.0);
    }
    for (int c = 0; c < ${CMAX}; c++) { if (float(c) >= uBase.w) break;
      vec2 f = uP[c].xy, r = f - px; float al = dot(r, uKeyD.xy);
      if (al > 0.0 && al < uP[c].w * 1.1 && abs(r.x * uKeyD.y - r.y * uKeyD.x) < uP[c].z && !(abs(r.x) <= uP[c].z + 2.0 && r.y >= 0.0 && r.y < uP[c].w)) lit *= 0.35; }
    float cl = floor(smoothstep(0.32, 0.68, vnoise(px / 90.0 + vec2(uKeyD.w * 0.05, uKeyD.w * 0.02))) * 5.0 + bayer(ivec2(px))) / 5.0;
    lit *= mix(1.0, 0.35 + 0.65 * cl, uKeyC.a);
    sum += uKeyC.rgb * lit; dirSum += uKeyD.xy * lit * dot(uKeyC.rgb, vec3(0.33)); wSum += lit * 0.2;
  }

  vec3 base = sum;   /* air and key are flat: only the lamps on top of them are stepped and dithered */
  float pud = uRoom.w > 0.0 ? smoothstep(0.52, 0.62, vnoise(px / vec2(34.0, 20.0))) : 0.0;
  for (int i = 0; i < ${LMAX}; i++) {
    if (float(i) >= uBase.z) break;
    vec4 L = uL[i]; vec2 d = L.xy - q;
    float r = L.z, dist = length(vec3(d.x, d.y * 1.25, face > 0.5 ? (h - 12.0) * 0.8 : 5.0));
    bool wet = uRoom.w > 0.0 && wall < 0.5 && abs(d.x) < 14.0 && -d.y > 0.0 && -d.y < 90.0;
    if (dist >= r && !wet) continue;
    vec2 o = L.xy + vec2(0.0, uC[i].a), s = vec2(-(o - q).y, (o - q).x); s /= max(1.0, length(s));
    float vis = side ? (soak(q, o) + soak(q, o + s * 5.0) + soak(q, o - s * 5.0)) / 3.0 : (clear(q, o) + clear(q, o + s * 4.0) + clear(q, o - s * 4.0)) / 3.0;
    if (cap > 0.5) vis = 0.16;
    if (vis <= 0.0) continue;
    if (!side && cap < 0.5 && r > 26.0) for (int c = 0; c < ${CMAX}; c++) { if (float(c) >= uBase.w) break;
      vec2 f = uP[c].xy, qf = f - q, ql = o - q; float len = length(ql); if (len < 6.0) break;
      vec2 u = ql / len; float al = dot(qf, u);
      if (length(o - f) < 7.0 || (abs(qf.x) <= uP[c].z + 2.0 && qf.y >= -1.0 && qf.y < uP[c].w)) continue;
      if (al > 0.0 && al < len && al < uP[c].w * 1.6 && abs(qf.x * u.y - qf.y * u.x) < uP[c].z * (1.0 + al * 0.015)) vis *= mix(0.3, 1.0, al / (uP[c].w * 1.6)); }
    float k = dist / r, w = max(0.0, 1.0 - k * k); w = w * w / (1.0 + 5.0 * k * k);
    vec3 add = uC[i].rgb * L.w * w * vis;
    if (wet) { float dy = -d.y, wd = 1.5 + dy * 0.05, st = exp(-d.x * d.x / (2.0 * wd * wd)) * exp(-dy / 34.0);
      st *= 0.35 + 0.65 * step(0.38, h21(vec2(floor(px.y / 2.0), float(i)))); add += uC[i].rgb * L.w * st * uRoom.w * (0.25 + 0.9 * pud) * vis; }
    sum += add; float g = dot(add, vec3(0.33)); wSum += g; dirSum += normalize(d + 0.001) * g;
  }

  /* value steps on a perceptual scale, one ordered-dither px between two steps: pools without rings */
  vec3 lamp = sum - base; float v = max(lamp.r, max(lamp.g, lamp.b)), lv = sqrt(v) * 12.0, qv = floor(lv + (bayer(ivec2(px)) - 0.5) * 0.7 + 0.5) / 12.0;
  sum = base + lamp * (v > 0.0 ? qv * qv / v : 0.0);
  float ang = floor(mod(atan(dirSum.y, dirSum.x) / 6.2831853 * 16.0 + 16.5, 16.0));
  float mag = floor(clamp(length(dirSum) / max(wSum, 0.001), 0.0, 1.0) * 15.0 + 0.5);
  finalColor = vec4(sum / 4.0, (ang * 16.0 + mag) / 255.0);
}`;

const VERT = `#version 300 es
in vec2 aPosition; out vec2 vTextureCoord;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
void main(){ vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0; p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0); vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 vTextureCoord; out vec4 finalColor;
uniform sampler2D uTexture; uniform sampler2D uMap;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uInputClamp;
uniform vec4 uView;    /* device px per world px; camera offset px (xy); time s */
uniform vec4 uOrg;     /* world px of texel 0,0; relief; exposure */
uniform vec4 uFog;     /* mist rgb, amount */
uniform vec4 uShade;   /* split tone: shadow rgb, amount */
uniform vec4 uHi;      /* split tone: light rgb, saturation */
uniform vec4 uFx;      /* bloom, haze, contrast, zone ramp active */
uniform vec4 uZRamp[12]; /* 0..5 shipped zone ramp, 6..11 live zone ramp */
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 zRampAt(float y, int b){
  float k = clamp(y / 0.65, 0.0, 1.0) * 5.0, i = min(4.0, floor(k));
  return mix(uZRamp[b + int(i)].rgb, uZRamp[b + int(i) + 1].rgb, k - i);
}
vec3 at(vec2 uv){ vec4 c = texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw)); return c.a > 0.0 ? c.rgb / c.a : vec3(0.0); }
/* bright AND saturated = it shines by itself: flames, neon, lit panes */
float emit(vec3 c){ float m = max(c.r, max(c.g, c.b)), n = min(c.r, min(c.g, c.b)); return smoothstep(0.70, 0.92, m) * smoothstep(0.30, 0.55, (m - n) / max(m, 0.001)); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec4 src = texture(uTexture, vTextureCoord);
  if (src.a <= 0.0) { finalColor = vec4(0.0); return; }
  vec3 alb = src.rgb / src.a;
  vec2 scr = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
  vec2 w = floor((scr + uView.yz) / uView.x);
  ivec2 ix = clamp(ivec2(w - uOrg.xy), ivec2(0), textureSize(uMap, 0) - 1);
  vec4 m = texelFetch(uMap, ix, 0); vec3 L = m.rgb * 4.0;
  float pk = floor(m.a * 255.0 + 0.5), ang = floor(pk / 16.0) / 16.0 * 6.2831853, mag = mod(pk, 16.0) / 15.0;
  vec2 st = uView.x * uInputSize.zw;
  vec2 g = vec2(luma(at(vTextureCoord + vec2(st.x, 0))) - luma(at(vTextureCoord - vec2(st.x, 0))),
                luma(at(vTextureCoord + vec2(0, st.y))) - luma(at(vTextureCoord - vec2(0, st.y))));
  float rel = clamp(-dot(g, vec2(cos(ang), sin(ang))) * 7.0, -0.55, 0.9) * mag * uOrg.z;
  float e = emit(alb);
  if (uFx.w > 0.0) {
    float ay = luma(alb);
    alb = mix(clamp(alb * (zRampAt(ay, 6) / max(zRampAt(ay, 0), vec3(0.03))), 0.0, 1.0), alb, e);
  }
  vec3 c = alb * L * (1.0 + rel) * uOrg.w;
  c = max(c, alb * e * 1.15);
  c += L * uFx.y * (1.0 - e);
  if (uFog.a > 0.0) { vec2 fp = w / vec2(70.0, 26.0) + vec2(uView.w * 0.06, 0.0); float f = vnoise(fp) * 0.65 + vnoise(fp * 2.3 + 7.0) * 0.35;
    f = floor(smoothstep(0.42, 0.85, f) * 4.0 + 0.5) / 4.0 * uFog.a; c = mix(c, uFog.rgb * (0.35 + 0.65 * min(L, vec3(1.6))), f * (1.0 - e)); }
  if (uFx.x > 0.0) { vec3 b = vec3(0.0); for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, r = 1.5 + float(i) * 0.62;
      vec3 s = at(vTextureCoord + floor(vec2(cos(a), sin(a)) * r + 0.5) * st); b += s * emit(s) * (1.0 - float(i) / 14.0); }
    c += b * uFx.x * 0.12; }
  c = 1.0 - exp(-c * 1.25);
  float y = luma(c); c = mix(vec3(y), c, uHi.a);
  c = mix(c, c * c * (3.0 - 2.0 * c), uFx.z);
  c += (uShade.rgb - y) * uShade.a * (1.0 - smoothstep(0.0, 0.35, y));
  c *= mix(vec3(1.0), uHi.rgb, smoothstep(0.25, 0.8, y));
  finalColor = vec4(clamp(c, 0.0, 1.0) * src.a, src.a);
}`;
export const SRC = [{ vertex: MAP_VERT, fragment: MAP_FRAG, name: 'neu-light-map' }, { vertex: VERT, fragment: FRAG, name: 'neu-lit' }];

export interface LightFrame {
  w: number; h: number; scale: number; ox: number; oy: number; time: number;
  occ: { key: unknown; w: number; h: number; data: Uint8Array };
  lights: { x: number; y: number; r: number; p: number; c: number[]; s: number }[];
  figures: { x: number; y: number; w: number; h: number }[];
  cfg: { amb: number[]; cap: number; key: number[]; dir: number[]; len: number; cloud: number; wallH: number; wet: number; relief: number; expo: number;
    fog: number[]; fogA: number; shade: number[]; shadeA: number; hi: number[]; sat: number; bloom: number; haze: number; contrast: number;
    zRamp0?: number[][]; zRamp?: number[][] };
}

/* the game is a deep night: air stays dark while warm lamps still cut through cleanly */
function night(c: LightFrame['cfg']): LightFrame['cfg'] {
  if (c.wallH < 0) return { ...c, amb: c.amb.map((v) => v * 1.42), expo: c.expo * 1.12, bloom: c.bloom * 0.54, haze: c.haze * 0.55 };   /* the side views were caves already: their stone has to stay readable */
  return { ...c, amb: c.amb.map((v) => v * 0.77), key: c.key.map((v) => v * 0.68), fogA: c.fogA * 0.64, bloom: c.bloom * 0.54, haze: c.haze * 0.55 };
}

export function attachLight(app: Application) {
  let map: RenderTexture | null = null, occ: Texture | null = null, occKey: unknown = null;
  const v4 = (n = 1) => ({ value: new Float32Array(4 * n), type: 'vec4<f32>' as const, ...(n > 1 ? { size: n } : {}) });
  const mu = new UniformGroup({ uL: v4(LMAX), uC: v4(LMAX), uP: v4(CMAX), uBase: v4(), uRoom: v4(), uAmb: v4(), uKeyC: v4(), uKeyD: v4() });
  const fu = new UniformGroup({ uView: v4(), uOrg: v4(), uFog: v4(), uShade: v4(), uHi: v4(), uFx: v4(), uZRamp: v4(12) });
  const shader = new Shader({ glProgram: GlProgram.from(SRC[0]), resources: { mu, uOcc: Texture.WHITE.source } });
  const quad = new Mesh({ geometry: new Geometry({ attributes: { aPosition: [-1, -1, 1, -1, 1, 1, -1, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] }), shader: shader as any });
  quad.blendMode = 'none';
  const stage = new Container(); stage.addChild(quad);
  const filter = new Filter({ glProgram: GlProgram.from(SRC[1]), resources: { fu, uMap: Texture.WHITE.source } });
  filter.resolution = 'inherit';

  /* returns the filter to put on the art container; the map is already painted */
  function paint(f: LightFrame): Filter {
    const S = f.scale, bx = Math.floor(f.ox / S), by = Math.floor(f.oy / S), mw = Math.ceil(f.w / S) + 2, mh = Math.ceil(f.h / S) + 2, c = night(f.cfg);
    if (!map || map.destroyed) map = RenderTexture.create({ width: mw, height: mh, scaleMode: 'nearest', dynamic: true });
    else if (map.width !== mw || map.height !== mh) map.resize(mw, mh);
    if (occKey !== f.occ.key || !occ || occ.destroyed) {
      if (occ && !occ.destroyed) occ.destroy(true);
      occ = new Texture({ source: new BufferImageSource({ resource: f.occ.data, width: f.occ.w, height: f.occ.h, format: 'rgba8unorm', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' }) });
      occKey = f.occ.key;
    }
    shader.resources.uOcc = occ.source; filter.resources.uMap = map.source;
    const U = mu.uniforms as any, F = fu.uniforms as any, n = Math.min(LMAX, f.lights.length), m = Math.min(CMAX, f.figures.length);
    for (let i = 0; i < n; i++) { const l = f.lights[i]; U.uL.set([l.x, l.y, l.r, l.p], i * 4); U.uC.set([l.c[0], l.c[1], l.c[2], l.s], i * 4); }
    for (let i = 0; i < m; i++) { const p = f.figures[i]; U.uP.set([p.x, p.y, p.w, p.h], i * 4); }
    U.uBase.set([bx, by, n, m]); U.uRoom.set([f.occ.w, f.occ.h, c.wallH, c.wet]); U.uAmb.set([...c.amb, c.cap]);
    U.uKeyC.set([...c.key, c.cloud]); U.uKeyD.set([...c.dir, c.len, f.time]);
    F.uView.set([S, f.ox, f.oy, f.time]); F.uOrg.set([bx, by, c.relief, c.expo]); F.uFog.set([...c.fog, c.fogA]);
    var zr = !!(c.zRamp && c.zRamp0 && c.zRamp.length === 6 && c.zRamp0.length === 6);
    if (zr) {
      for (let i = 0; i < 6; i++) {
        const a0 = c.zRamp0![i], a1 = c.zRamp![i];
        F.uZRamp.set([a0[0], a0[1], a0[2], 0], i * 4);
        F.uZRamp.set([a1[0], a1[1], a1[2], 0], (i + 6) * 4);
      }
    }
    F.uShade.set([...c.shade, c.shadeA]); F.uHi.set([...c.hi, c.sat]); F.uFx.set([c.bloom, c.haze, c.contrast, zr ? 1 : 0]);
    mu.update(); fu.update();
    app.renderer.render({ container: stage, target: map, clear: true, clearColor: [0, 0, 0, 0] });
    return filter;
  }
  return { paint, LMAX, CMAX };
}
