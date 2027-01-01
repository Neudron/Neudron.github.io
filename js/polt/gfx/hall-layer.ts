/* The nave goes under the whole world layer (behind the tiles, the shelves, the hero), outside the dungeon's light:
   it carries its own, computed per art px from the planes' normals. */
import { Geometry, GlProgram, Mesh, Shader, Sprite, UniformGroup } from 'pixi.js';
import { R } from '../types.ts';
import { ROUTE } from '../climb.ts';
import { W, H, STANDS, CENSERS, STAND_TOP, planes, flame, censer } from './hall-paint.ts';

const VERT = `#version 300 es
in vec2 aPosition; out vec2 vAt;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main(){ vAt = aPosition - vec2(${R.x0}.0, ${R.y0}.0);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 vAt; out vec4 finalColor;
uniform sampler2D uAlb; uniform sampler2D uDat;
uniform vec4 uCore;      /* his core: x, y, strength, radius */
uniform vec4 uCandle;    /* the four stands' strength, stepped */
uniform vec4 uRoom;      /* red 0..1, dim 0..1 (the choir puts the room out, not him), the red water's line and its strength */
float bayer(ivec2 p){ int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0; }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 lamp(vec3 p, vec3 n, vec2 at, float z, float r, vec3 col){
  vec3 d = vec3(at, z) - p; float k = clamp(1.0 - length(d.xy) / r, 0.0, 1.0);
  return col * k * k * max(dot(n, normalize(d)), 0.0);
}
vec3 scene(vec2 q){
  /* above the room the wall repeats its upper half: p is the place in the painting, q the place in the world */
  vec2 p = q.y < 0.0 ? vec2(q.x, mod(q.y, 176.0)) : q;
  ivec2 ix = clamp(ivec2(p), ivec2(0), ivec2(${W - 1}, ${H - 1}));
  vec3 alb = texelFetch(uAlb, ix, 0).rgb, dat = texelFetch(uDat, ix, 0).rgb;
  float red = uRoom.x, dark = 1.0 - 0.45 * uRoom.y;
  bool mid = dat.b > 0.5;
  float ao = clamp((dat.b * 255.0 - (mid ? 136.0 : 0.0)) / 118.0, 0.0, 1.0);
  vec3 haze = mix(vec3(0.050, 0.036, 0.092), vec3(0.075, 0.018, 0.040), red);
  if (dat.r < 0.02) {   /* leaded glass: a dim night behind it */
    float g = 1.0 + 0.28 * clamp(1.0 - p.y / 170.0, 0.0, 1.0);
    return mix(mix(alb * g * 1.12, vec3(luma(alb)) * vec3(1.35, 0.42, 0.56), red), haze, 0.22);
  }
  vec2 nxy = (dat.rg * 255.0 - 128.0) / 120.0;
  vec3 n = vec3(nxy, sqrt(max(0.04, 1.0 - dot(nxy, nxy)))), at = vec3(p, mid ? 8.0 : 0.0);
  /* what stands in front of the wall throws its shadow away from him, and it swings as he moves */
  float shade = 1.0;
  if (!mid) {
    vec2 off = (q - uCore.xy) * 0.11; off *= min(1.0, 18.0 / max(length(off), 0.001));
    if (texelFetch(uDat, clamp(ivec2(p - off), ivec2(0), ivec2(${W - 1}, ${H - 1})), 0).b > 0.5) shade = 0.34;
  }
  vec3 amb = mix(vec3(0.31, 0.26, 0.47), vec3(0.50, 0.13, 0.22), red) * (0.82 + 0.3 * p.y / ${H}.0) * dark;
  vec3 key = mix(vec3(0.46, 0.93, 0.90), vec3(1.05, 0.20, 0.30), red);
  vec3 L = lamp(vec3(q, at.z), n, uCore.xy, 46.0, uCore.w, key) * uCore.z * shade * 1.6;
  float up = clamp(1.0 - (uRoom.z - q.y) / 170.0, 0.0, 1.0); L += vec3(0.95, 0.16, 0.14) * up * up * uRoom.w * (0.55 + 0.45 * max(n.y, 0.0));
  vec3 warm = vec3(1.05, 0.64, 0.42);
  ${STANDS.map((x, i) => `L += lamp(at, n, vec2(${x}.0, ${STAND_TOP - 10}.0), 30.0, 88.0, warm) * uCandle[${i}] * 1.55 * dark;`).join('\n  ')}
  vec3 moon = mix(vec3(0.20, 0.36, 0.48), vec3(0.40, 0.10, 0.18), red);
  L += (lamp(at, n, vec2(144.0, 112.0), 26.0, 92.0, moon) + lamp(at, n, vec2(288.0, 100.0), 26.0, 108.0, moon) + lamp(at, n, vec2(432.0, 112.0), 26.0, 92.0, moon)) * shade * dark;
  /* stepped light, one ordered px of mix at each band edge only */
  float v = max(L.r, max(L.g, L.b));
  if (v > 0.0) { float q = floor(v * 9.0 + 0.5 + (bayer(ix) - 0.5) * 0.45) / 9.0; L *= q / v; }
  vec3 c = alb * (amb + L) * ao;
  c = mix(c, haze, mid ? 0.10 : 0.27);
  float y = luma(c);
  return y > 0.215 ? c * (0.215 / y) : c;   /* never bright enough to hide a hazard */
}
void main(){ finalColor = vec4(scene(floor(vAt) + 0.5), 1.0); }
`;
export const SRC = [{ vertex: VERT, fragment: FRAG, name: 'neu-polt-hall' }];

export interface Matrix2 { a: number; b: number; c: number; d: number; tx: number; ty: number; }
/* the shaft over the room (the climb): the nave's own upper wall again and again, windows and all */
const SX0 = ROUTE.x * 16, SX1 = (ROUTE.x + ROUTE.w) * 16, SY0 = ROUTE.top * 16;
const TAG = 'poltHall';   /* plat empties its root every frame and destroys what it cannot name; a named node is only detached */

export class HallLayer {
  private root: any; private m!: Matrix2; private at = 0;
  private put = (n: any, px: number, py: number): void => {
    const m = this.m, k = Math.hypot(m.a, m.b);
    n.position.set(m.tx + px * m.a + py * m.c, m.ty + px * m.b + py * m.d); n.scale.set(k, k); n.rotation = Math.atan2(m.b, m.a); this.root.addChildAt(n, this.at++);
  };
  private mesh: any; private u: any; private flames: any[] = []; private censers: any[] = []; private fTex: any[]; private cTex: any[];
  constructor(gfx: any) {
    const alb = gfx.texture('polthall/alb', () => planes().alb), dat = gfx.texture('polthall/dat', () => planes().dat);
    this.u = new UniformGroup({ uCore: { value: new Float32Array(4), type: 'vec4<f32>' }, uCandle: { value: new Float32Array(4), type: 'vec4<f32>' }, uRoom: { value: new Float32Array(4), type: 'vec4<f32>' } });
    const shader = new Shader({ glProgram: GlProgram.from(SRC[0]), resources: { hu: this.u, uAlb: alb.source, uDat: dat.source } });
    this.mesh = new Mesh({ geometry: new Geometry({ attributes: { aPosition: [R.x0, R.y0, R.x1, R.y0, R.x1, R.y1, R.x0, R.y1, SX0, SY0, SX1, SY0, SX1, R.y0, SX0, R.y0] }, indexBuffer: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] }), shader: shader as any });
    this.mesh.__neuPlatPoolKind = TAG;
    this.fTex = [0, 1, 2].map((i) => gfx.texture('polthall/flame' + i, () => flame(i)));
    this.cTex = [-2, -1, 0, 1, 2].map((k) => gfx.texture('polthall/censer' + k, () => censer(k)));
    const spr = (): any => { const s: any = new Sprite(); s.__neuPlatPoolKind = TAG; return s; };
    for (let i = 0; i < 12; i++) this.flames.push(spr());
    for (let i = 0; i < 2; i++) this.censers.push(spr());
  }
  get dead(): boolean { return this.mesh.destroyed || this.flames[0].destroyed; }
  /** m = room px to the plat root (rotated a hair while the screen shakes); t in ticks, already held still for reduced motion */
  show(root: any, view: any, m: Matrix2, t: number, core: { x: number; y: number; alpha: number }, water: number, red: number, dim: number, tide = 1e4): void {
    const U = this.u.uniforms, step = Math.floor(t / 8);
    U.uCore[0] = Math.round(core.x) - R.x0; U.uCore[1] = Math.round(core.y) - R.y0; U.uCore[2] = 0.35 + 0.75 * core.alpha; U.uCore[3] = 270;
    for (let i = 0; i < 4; i++) U.uCandle[i] = 0.78 + 0.08 * ((step * 7 + i * 5) % 4);
    U.uRoom[0] = red; U.uRoom[1] = Math.round(dim * 8) / 8; U.uRoom[2] = tide - R.y0; U.uRoom[3] = tide < 9e3 ? 1 : 0;
    this.u.update();
    this.root = root; this.m = m; this.at = root.getChildIndex(view);
    const put = this.put;
    put(this.mesh, 0, 0);
    for (let i = 0; i < 2; i++) { const s = this.censers[i]; s.texture = this.cTex[Math.round(Math.sin(Math.floor(t / 12) * 0.42 + i * 0.8) * 2) + 2]; put(s, R.x0 + CENSERS[i] - 12, R.y0 - (i ? 8 : 0)); }
    for (let i = 0; i < 12; i++) {
      const stand = Math.floor(i / 3), k = i % 3;
      const fx = R.x0 + STANDS[stand] + (k - 1) * 10, fy = R.y0 + STAND_TOP - 2 - (k === 1 ? 6 : 0) - 8;
      if (fy + 8 >= R.y1 - water && water > 0) continue;
      const s = this.flames[i]; s.texture = this.fTex[(step + i * 2 + stand) % 3]; put(s, fx - 2, fy);
    }
  }
  destroy(): void { for (const n of [this.mesh, ...this.flames, ...this.censers]) if (!n.destroyed) n.destroy(); }
}
