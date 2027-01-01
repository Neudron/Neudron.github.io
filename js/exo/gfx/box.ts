/* The containment field: one shader over the box's rect (exact rim at any shape or turn), springy rim vertices, corner emitters.
   Lane F1. The dents are picture only: the sim's polygon is never touched. */
import { Container, Sprite } from 'pixi.js';
import type { Ev, Mech, MechId, Tone } from '../types.ts';
import type { Sim } from '../sim.ts';
import { scaleOf } from '../mech.ts';
import { armed, blastR } from '../hz.ts';
import { pix, quad, quadSrc, type Quad } from './post.ts';
import { INK, type Light } from './stage.ts';

const N = 72, LIGHTS = 8, PAD = 12;
const FIELD = `uniform vec2 uPoly[72], uSoul;
uniform vec4 uLight[8]; uniform vec3 uCol[8], uHurtCol; uniform float uTime, uNear, uHurt, uTop, uBot;
/* signed distance to the dented outline, logical px; side = the nearest edge's index */
float sdPoly(vec2 p, out int side){
  float d = 1e9, s = 1.0; side = 0;
  for (int i = 0, j = 71; i < 72; j = i, i++) {
    vec2 e = uPoly[j] - uPoly[i], w = p - uPoly[i];
    vec2 b = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-6), 0.0, 1.0);
    float l = dot(b, b); if (l < d) { d = l; side = i; }
    bvec3 c = bvec3(p.y >= uPoly[i].y, p.y < uPoly[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
float hex(vec2 p){ vec2 q = vec2(p.x * 1.1547, p.y + p.x * 0.57735); vec2 f = fract(q / 9.0) * 9.0; vec2 c = floor(q / 9.0);
  float m = mod(c.x + c.y, 3.0); vec2 v = m < 1.0 ? f : m < 2.0 ? vec2(9.0) - f.yx : f.yx;
  return step(min(min(v.x, v.y), abs(v.x - v.y)), 0.9); }
void main(){
  vec2 art = floor(vP * 0.5), p = art * 2.0 + 1.0;
  int side; float d = sdPoly(p, side);
  if (d > 10.0) discard;
  float b4 = bayer(art);
  vec4 o = vec4(0);
  if (d <= -4.0) {
    vec3 c = vec3(5.0, 6.0, 11.0) / 255.0; float a = 0.72;
    /* stage light on the floor of the field: stepped, strongest low down */
    float low = clamp((p.y - uTop) / max(uBot - uTop, 1.0), 0.0, 1.0);
    vec3 lit = vec3(0);
    for (int i = 0; i < 8; i++) { vec4 l = uLight[i]; if (l.w <= 0.0) continue;
      float k = clamp(1.0 - length((p - vec2(l.x, clamp(l.y, uTop, uBot))) * vec2(0.8, 1.25)) / l.z, 0.0, 1.0);
      float fl = clamp(1.0 - (uBot - p.y) / 90.0, 0.0, 1.0);
      lit += uCol[i] * l.w * k * (0.25 * k + 0.75 * fl * fl); }
    float m = max(lit.r, max(lit.g, lit.b));
    vec3 add = m > 0.0 ? lit / m * floor(min(m, 1.0) * 5.0 + b4) / 5.0 * 0.34 : vec3(0);
    /* a cold floor even in the dark, and a slow scan */
    add += vec3(44.0, 35.0, 88.0) / 255.0 * floor(low * low * low * 3.0 + b4) / 3.0 * 0.22;
    if (mod(art.y - floor(uTime * 9.0), 7.0) < 1.0) add += vec3(0.012, 0.012, 0.028);
    if (mod(art.y - floor(uTime * 40.0), 260.0) < 2.0) add += vec3(0.03, 0.028, 0.06) * step(0.5, b4);
    /* the lattice wakes where the soul leans on the wall */
    float near = uNear * clamp(1.0 - length(p - uSoul) / 62.0, 0.0, 1.0);
    float wall = clamp(1.0 + d / 40.0, 0.0, 1.0);
    float h = floor(near * (0.35 + wall) * 4.0 + b4) / 4.0;
    if (h > 0.0 && hex(art) > 0.5) add += vec3(154.0, 124.0, 255.0) / 255.0 * h * 0.62;
    /* inner lip */
    float lip = floor(clamp(1.0 + (d + 4.0) / 12.0, 0.0, 1.0) * 3.0 + b4) / 3.0;
    add += vec3(91.0, 70.0, 168.0) / 255.0 * lip * 0.3;
    add += uHurtCol * floor(uHurt * clamp(1.0 + d / 70.0, 0.0, 1.0) * 4.0 + b4) / 4.0 * 0.55;
    o = vec4(c * a + add, a);
  } else if (d <= 0.0) {
    vec2 e = uPoly[side] - uPoly[(side + 71) % 72];
    float shade = abs(e.x) >= abs(e.y) ? (p.y < (uTop + uBot) * 0.5 ? 1.0 : 0.72) : 0.84;
    vec3 c = vec3(237.0, 231.0, 222.0) / 255.0 * shade;
    if (d <= -2.0) c *= vec3(0.72, 0.72, 0.82);
    /* power running round the rim */
    if (mod(float(side) - floor(uTime * 26.0), 36.0) < 2.0) c = vec3(0.93, 0.92, 1.0);
    c = mix(c, uHurtCol, step(b4, uHurt * 1.6));
    o = vec4(c, 1.0);
  } else if (d <= 2.0) o = vec4(vec3(5.0, 6.0, 11.0) / 255.0, 1.0) * 0.92;
  else {
    float g = floor((1.0 - (d - 2.0) / 8.0) * 3.0 + b4) / 3.0 * (0.42 + uHurt * 0.5);
    o = vec4(mix(vec3(91.0, 70.0, 168.0) / 255.0, uHurtCol, min(1.0, uHurt * 1.5)), 1.0) * g;
  }
  frag = o;
}`;
export const SRC = [quadSrc('exoField', FIELD)];

export class Field {
  private q: Quad; private emit: Sprite[] = []; private root = new Container();
  private tex = pix(11, 11, (g) => {
    const b = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    b('#05060B', 2, 0, 7, 11); b('#05060B', 0, 2, 11, 7); b('#05060B', 1, 1, 9, 9);
    b('#414D5E', 3, 1, 5, 9); b('#414D5E', 1, 3, 9, 5); b('#414D5E', 2, 2, 7, 7);
    b('#8C9FB4', 3, 1, 5, 1); b('#8C9FB4', 1, 3, 1, 5); b('#C3D0DB', 2, 2, 2, 1); b('#2A323E', 3, 9, 5, 1); b('#2A323E', 9, 3, 1, 5);
    b('#1B2028', 3, 3, 5, 5); b('#5B46A8', 4, 4, 3, 3); b('#9A7CFF', 4, 4, 2, 2); b('#EDE7DE', 4, 4, 1, 1);
  });
  private off = new Float32Array(N); private vel = new Float32Array(N); private push = new Float32Array(N); private nx = new Float32Array(N); private ny = new Float32Array(N);
  private hurt = 0; private time = 0; private near = 0;

  constructor(layer: Container) {
    this.q = quad('exoField', FIELD, {
      uPoly: { value: new Float32Array(N * 2), type: 'vec2<f32>', size: N }, uSoul: { value: new Float32Array(2), type: 'vec2<f32>' },
      uLight: { value: new Float32Array(LIGHTS * 4), type: 'vec4<f32>', size: LIGHTS }, uCol: { value: new Float32Array(LIGHTS * 3), type: 'vec3<f32>', size: LIGHTS },
      uHurtCol: { value: new Float32Array(3), type: 'vec3<f32>' }, uTime: { value: 0, type: 'f32' }, uNear: { value: 0, type: 'f32' }, uHurt: { value: 0, type: 'f32' },
      uTop: { value: 0, type: 'f32' }, uBot: { value: 0, type: 'f32' }
    });
    this.root.addChild(this.q.view);
    for (let i = 0; i < 8; i++) { const s = new Sprite(this.tex); s.scale.set(2); s.visible = false; this.emit.push(s); this.root.addChild(s); }
    layer.addChild(this.root);
  }

  /** kick the rim around x,y: v>0 bows it outward */
  dent(x: number, y: number, r: number, v: number): void {
    const P = this.q.u.uPoly;
    for (let i = 0; i < N; i++) { const d = Math.hypot(P[i * 2] - x, P[i * 2 + 1] - y); if (d < r) this.vel[i] += v * (1 - d / r); }
  }
  event(e: Ev, s: Sim): void {
    if (e.k === 'impact') {
      if (e.s === 'hurt' || e.s === 'shield') {
        this.hurt = e.s === 'hurt' ? 1 : 0.5; const c = e.s === 'shield' ? INK.cyan : INK[e.tone], u = this.q.u.uHurtCol;
        u[0] = (c >> 16 & 255) / 255; u[1] = (c >> 8 & 255) / 255; u[2] = (c & 255) / 255;
        this.dent(s.F.x, s.F.y, 260, 2.2);
      } else if (e.n >= 1.6) this.dent(e.x, e.y, 320, -4);
      else this.dent(e.x, e.y, 90, -1.6);
    } else if (e.k === 'ring') this.dent(e.x, e.y, e.n + 80, 1.4);
    else if (e.k === 'shake' && e.n > 0.3) for (let i = 0; i < N; i++) this.vel[i] += (Math.random() - 0.5) * e.n * 2.4;
  }

  /* a part at x,y radius r: where it lies across the rim the wall gives way to the far side */
  private part(x: number, y: number, r: number): void {
    const P = this.q.u.uPoly;
    for (let i = 0; i < N; i++) {
      const dx = x - P[i * 2], dy = y - P[i * 2 + 1];
      if (dx > r || dx < -r || dy > r || dy < -r) continue;
      const k = 1 - Math.sqrt(dx * dx + dy * dy) / r; if (k <= 0) continue;
      const v = (dx * this.nx[i] + dy * this.ny[i] > 0 ? -1 : 1) * Math.min(1, k * 2) * 6;
      if (Math.abs(v) > Math.abs(this.push[i])) this.push[i] = v;
    }
  }

  draw(s: Sim, lights: Light[], ticks: number): void {
    const u = this.q.u, P = u.uPoly, src = s.fb.poly as Float32Array, F = s.F;
    let cx = 0, cy = 0, area = 0;
    for (let i = 0; i < N; i++) { cx += src[i * 2] / N; cy += src[i * 2 + 1] / N; const j = (i + 1) % N; area += src[i * 2] * src[j * 2 + 1] - src[j * 2] * src[i * 2 + 1]; }
    const wind = area >= 0 ? 1 : -1;
    for (let i = 0; i < N; i++) {
      const a = (i + N - 1) % N, b = (i + 1) % N, ex = src[b * 2] - src[a * 2], ey = src[b * 2 + 1] - src[a * 2 + 1], l = Math.hypot(ex, ey) || 1;
      this.nx[i] = ey / l * wind; this.ny[i] = -ex / l * wind;
    }
    /* what leans on the wall this frame */
    this.push.fill(0);
    for (const id in s.mechs) {
      const m: Mech = s.mechs[id as MechId];
      if (!m.on || m.alpha < 0.5 || Math.abs(m.z) > 0.6) continue;
      const k = scaleOf(m); this.part(m.x, m.y, 54 * k);
      for (const g of m.segs) if (!g.dead) this.part(g.x, g.y, 36 * k);
      for (const g of m.arms) if (g.on) this.part(g.x, g.y, 44 * k);
    }
    for (const h of s.hz) if (armed(h)) { if (h.k === 'orb' && h.r >= 18) this.part(h.x, h.y, h.r + 8); else if (h.k === 'blast') this.part(h.x, h.y, blastR(h) + 6); }
    /* springs, coupled to their neighbours so a hit runs round the rim */
    for (let t = Math.min(4, Math.round(ticks) || 1); t > 0; t--) {
      for (let i = 0; i < N; i++) this.vel[i] += (this.push[i] - this.off[i]) * 0.09 + (this.off[(i + 1) % N] + this.off[(i + N - 1) % N] - 2 * this.off[i]) * 0.16;
      for (let i = 0; i < N; i++) { this.vel[i] *= 0.86; this.off[i] = Math.max(-9, Math.min(9, this.off[i] + this.vel[i])); }
    }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, dw = 1e9;
    for (let i = 0; i < N; i++) {
      const x = src[i * 2] + this.nx[i] * this.off[i], y = src[i * 2 + 1] + this.ny[i] * this.off[i];
      P[i * 2] = x; P[i * 2 + 1] = y;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      const j = (i + 1) % N, ex = src[j * 2] - src[i * 2], ey = src[j * 2 + 1] - src[i * 2 + 1], k = Math.max(0, Math.min(1, ((F.x - src[i * 2]) * ex + (F.y - src[i * 2 + 1]) * ey) / (ex * ex + ey * ey || 1)));
      dw = Math.min(dw, Math.hypot(F.x - src[i * 2] - ex * k, F.y - src[i * 2 + 1] - ey * k));
    }
    this.near += (Math.max(0, Math.min(1, 1.25 - dw / 30)) - this.near) * Math.min(1, 0.25 * ticks);
    const rx = Math.floor((x0 - PAD) / 2) * 2, ry = Math.floor((y0 - PAD) / 2) * 2;
    this.q.rect(rx, ry, Math.ceil((x1 + PAD - rx) / 2) * 2, Math.ceil((y1 + PAD - ry) / 2) * 2);
    this.time += ticks / 60; u.uTime = this.time; u.uNear = this.near; u.uSoul[0] = F.x; u.uSoul[1] = F.y; u.uTop = y0; u.uBot = y1;
    u.uHurt = this.hurt; this.hurt = Math.max(0, this.hurt - 0.045 * ticks);
    u.uLight.fill(0);
    for (let i = 0; i < Math.min(LIGHTS, lights.length); i++) {
      const l = lights[i], c = INK[l.tone as Tone];
      u.uLight[i * 4] = l.x; u.uLight[i * 4 + 1] = l.y; u.uLight[i * 4 + 2] = Math.max(60, l.r); u.uLight[i * 4 + 3] = l.p;
      u.uCol[i * 3] = (c >> 16 & 255) / 255; u.uCol[i * 3 + 1] = (c >> 8 & 255) / 255; u.uCol[i * 3 + 2] = (c & 255) / 255;
    }
    this.emitters(src);
  }
  /* emitters sit on the real corners; a round box gets four at the quarters */
  private emitters(src: Float32Array): void {
    let n = 0, last = -9;
    const put = (i: number) => { const e = this.emit[n++], P = this.q.u.uPoly; e.visible = true; e.position.set(Math.round((P[i * 2] - 11) / 2) * 2, Math.round((P[i * 2 + 1] - 11) / 2) * 2); };
    for (let i = 0; i < N && n < 8; i++) {
      const a = (i + N - 1) % N, b = (i + 1) % N;
      const t = Math.atan2(src[b * 2 + 1] - src[i * 2 + 1], src[b * 2] - src[i * 2]) - Math.atan2(src[i * 2 + 1] - src[a * 2 + 1], src[i * 2] - src[a * 2]);
      const bend = Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
      if (bend > 0.3 && i - last > 4) { put(i); last = i; }
    }
    if (n < 3) { n = 0; for (let i = 0; i < 4; i++) put(i * N / 4); }
    for (; n < 8; n++) this.emit[n].visible = false;
  }
  release(): void { this.q.destroy(); this.root.destroy({ children: true }); this.tex.destroy(true); }
}
