/* The dungeon's light: which lamps count this frame, how they flicker, and the one formula they all follow, written twice:
   GLSL for the stone (layer.ts), TypeScript for whoever walks through it (probe). Numbers: plans/dungeon-mage/SPEC-LOOK.md, "Numbers for the light". */
export const MAX = 32;
interface Look { /** its colour */ c: readonly [number, number, number]; /** px in front of the wall */ z: number; /** a flame: it flickers */ fire?: boolean; /** goes through stone: the hero's own light must not throw his shadow */ soft?: boolean; }
export const LOOK: Record<string, Look> = {
  stand: { c: [1.10, 0.66, 0.40], z: 20, fire: true }, candle: { c: [1.05, 0.64, 0.38], z: 20, fire: true }, lantern: { c: [1.0, 0.60, 0.34], z: 20, fire: true }, wax: { c: [1.25, 0.80, 0.50], z: 20, fire: true },
  moon: { c: [0.34, 0.42, 0.68], z: 40 }, glass: { c: [0.26, 0.44, 0.50], z: 40 },
  chandelier: { c: [0.84, 0.512, 0.304], z: 24, fire: true }, mage: { c: [1.25, 0.80, 0.50], z: 30, soft: true, fire: true }, hero: { c: [0.50, 0.42, 0.70], z: 26, soft: true }
};
export const AMBIENT: readonly [number, number, number] = [0.34, 0.30, 0.46];
/** the lamps of this frame as the shader wants them: L = x, y, r, z (world px); C = colour times strength, soft */
export class Lights {
  readonly L = new Float32Array(MAX * 4); readonly C = new Float32Array(MAX * 4); n = 0;
  private far = new Float32Array(MAX); private x0 = 0; private y0 = 0; private x1 = 0; private y1 = 0; private beat = -1;
  /** t in ticks, held still for reduced motion */
  begin(x: number, y: number, w: number, h: number, t: number): void { this.n = 0; this.x0 = x; this.y0 = y; this.x1 = x + w; this.y1 = y + h; this.beat = t ? Math.floor(t / 8) : -1; }
  /** world px. More than 32 near: the farthest from the middle goes, never a stand on the screen */
  add(kind: string, x: number, y: number, r: number, k = 1): void {
    const { x0, y0, x1, y1 } = this, q = LOOK[kind]; if (!q || r < 1 || x + r < x0 || x - r > x1 || y + r < y0 || y - r > y1) return;
    const on = x > x0 && x < x1 && y > y0 && y < y1, far = kind === 'hero' || (kind === 'stand' && on) ? -1 : Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2); let i = this.n;
    if (i === MAX) { i = 0; for (let j = 1; j < MAX; j++) if (this.far[j] > this.far[i]) i = j; if (this.far[i] <= far) return; } else this.n++;
    if (q.fire && this.beat >= 0) k *= 0.94 + 0.03 * ((this.beat * 7 + (x >> 4) * 5 + (y >> 4) * 3) & 3);   /* held 8 ticks, each on its own beat */
    const L = this.L, C = this.C, o = i * 4; this.far[i] = far;
    L[o] = x; L[o + 1] = y; L[o + 2] = r; L[o + 3] = q.z; C[o] = q.c[0] * k; C[o + 1] = q.c[1] * k; C[o + 2] = q.c[2] * k; C[o + 3] = q.soft ? 1 : 0;
  }
  /** 0xRRGGBB to multiply a sprite with, its middle at (x, y): the same lamps, no shadows, 8 steps */
  probe(x: number, y: number): number {
    const L = this.L, C = this.C; let r = 0, g = 0, b = 0;
    for (let i = 0, e = this.n * 4; i < e; i += 4) {
      const dx = L[i] - x, dy = L[i + 1] - y, d = Math.sqrt(dx * dx + dy * dy), R = L[i + 2]; if (d >= R) continue;
      const k = 1 - d / R, v = k * k * L[i + 3] / Math.sqrt(dx * dx + dy * dy + L[i + 3] * L[i + 3]) * 2.1 + k * k * 0.5; r += C[i] * v; g += C[i + 1] * v; b += C[i + 2] * v;
    }
    r = 0.62 + r * 0.45; g = 0.57 + g * 0.45; b = 0.74 + b * 0.45;   /* he and they stay readable where no lamp reaches */
    const m = Math.max(r, g, b), q = Math.min(1, Math.round(Math.min(1, m) * 8) / 8) / m;
    return Math.min(255, r * q * 255) << 16 | Math.min(255, g * q * 255) << 8 | Math.min(255, b * q * 255);
  }
}
/** what a lamp does to a px: N·L, falling off with the square, cut off by the first stone after open air, snapped to ninths with one ordered px where two bands meet.
    Needs: uL, uC, uCam.w = how many, solidAt(ivec2 world px) */
export const LIGHT_GLSL = `
float bayer(ivec2 p){ int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0; }
vec3 lamps(ivec2 w, vec3 n, float plane){
  vec3 sum = vec3(0.0); vec2 p = vec2(w); bool in0 = solidAt(w);
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= int(uCam.w)) break;
    vec4 L = uL[i]; vec2 d = L.xy - p; float len = length(d); if (len >= L.z) continue;
    float k = 1.0 - len / L.z, v = k * k * max(0.0, dot(n, normalize(vec3(d, L.w - plane * 7.0))) + (plane == 2.0 ? 0.12 : 0.0)) * 2.1;
    if (v < 0.012) continue;
    if (uC[i].w < 0.5) {   /* 5 px a step. A stone's own face looks out through 16 px of itself */
      bool inside = in0; float own = 16.0; vec2 s = d * 5.0 / max(len, 1.0); int m = int(ceil(len / 5.0));
      for (int j = 1; j < m; j++) { bool S = solidAt(ivec2(floor(p + s * float(j))));
        if (inside) { own -= 5.0; if (!S) inside = false; else if (own < 0.0) { v *= 0.08; break; } } else if (S) { v *= 0.12; break; } }
    }
    sum += uC[i].rgb * v;
  }
  float m = max(sum.r, max(sum.g, sum.b));
  return m > 0.0 ? sum * (floor(m * 9.0 + 0.5 + (bayer(w) - 0.5) * 0.45) / 9.0 / m) : sum;
}`;
