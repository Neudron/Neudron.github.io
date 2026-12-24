/* Sparks, smoke, shells, embers: one pool of 1500, two ParticleContainers, nothing allocated per frame.
   Lane F1 owns this file; rigs and the hazard painter call add(). Positions are logical px; every texel lands on one art px. */
import { Particle, ParticleContainer, Rectangle, Texture, type Container } from 'pixi.js';
import { TAU, type Ev, type Tone } from '../types.ts';
import { pix } from './post.ts';

export type PartKind = 'spark' | 'smoke' | 'ember' | 'ring' | 'star' | 'shard' | 'arc' | 'streak' | 'pixel';
export interface PartOpts { a?: number; spread?: number; v?: number; life?: number; size?: number; tone?: Tone; n?: number; g?: number; front?: boolean; }

/* core, light, tone, deep, dark: danger is one look */
const RAMP: Record<Tone, number[]> = {
  red: [0xFFF1E8, 0xFF6A4A, 0xE0402E, 0x8E1F22, 0x3E1018], orange: [0xFFF4E0, 0xFFC27A, 0xF28A2E, 0xA84E18, 0x42200F],
  green: [0xF2FFE8, 0xC8FFB0, 0x5FD06A, 0x2A7A44, 0x12301F], cyan: [0xFFFFFF, 0xD8FFFF, 0x3BD0E2, 0x1C7A94, 0x0D2E40],
  violet: [0xF6F2FF, 0xD9CCFF, 0x9A7CFF, 0x5B46A8, 0x2C2358], gold: [0xFFFCE8, 0xFFF1B0, 0xE6C15A, 0x96702A, 0x3C2C12],
  white: [0xFFFFFF, 0xEDE7DE, 0xC3D0DB, 0x8C9FB4, 0x414D5E]
};
const SMOKE = [0x5F7188, 0x414D5E, 0x2A323E, 0x1B2028, 0x151722];
const CELL = 16, ANG = 16, LENS = [3, 6, 11];
/* atlas rows: 0..2 streak by length, 3 zigzags, 4 smoke 5 frames x 3 sizes (15 cells), 5 star 3 frames, 6 shard 8 turns, 7 pixel 1/2/3 */
function atlas(): { tex: Texture; f: Texture[][] } {
  const tex = pix(CELL * ANG, CELL * 8, (g) => {
    g.fillStyle = '#fff';
    const dot = (x: number, y: number) => g.fillRect(x | 0, y | 0, 1, 1);
    const line = (x0: number, y0: number, x1: number, y1: number) => { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) dot(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n)); };
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let l = 0; l < 3; l++) for (let a = 0; a < ANG; a++) {
      const c = Math.cos(a / ANG * TAU), s = Math.sin(a / ANG * TAU), h = LENS[l] / 2, cx = a * CELL + 7, cy = l * CELL + 7;
      line(cx - c * h, cy - s * h, cx + c * h, cy + s * h);
      if (l === 2) line(cx + c * h * 0.1 - s, cy + s * h * 0.1 + c, cx + c * h * 0.8 - s, cy + s * h * 0.8 + c);
    }
    for (let z = 0; z < ANG; z++) {
      const a = z / ANG * TAU, c = Math.cos(a), s = Math.sin(a); let x = z * CELL + 7 - c * 6, y = 3 * CELL + 7 - s * 6;
      for (let k = 1; k <= 4; k++) { const j = k === 4 ? 0 : (r() - 0.5) * 7, nx = z * CELL + 7 + c * (-6 + k * 3) - s * j, ny = 3 * CELL + 7 + s * (-6 + k * 3) + c * j; line(x, y, nx, ny); x = nx; y = ny; }
    }
    for (let size = 0; size < 3; size++) for (let fr = 0; fr < 5; fr++) {
      const cx = (size * 5 + fr) * CELL + 7, cy = 4 * CELL + 7, R = [2.5, 4, 6][size] * (0.8 + fr * 0.09);
      const lobes = [0, 1, 2, 3].map(() => [(r() - 0.5) * R, (r() - 0.5) * R, R * (0.45 + r() * 0.3)]);
      for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (lobes.some(([lx, ly, lr]) => Math.hypot(x - lx, y - ly) < lr) && (fr < 2 || (x + y) % 2 === 0 || (fr < 4 && r() > 0.45))) dot(cx + x, cy + y);
    }
    for (let fr = 0; fr < 3; fr++) {
      const cx = fr * CELL + 7, cy = 5 * CELL + 7, L = [7, 5, 3][fr];
      line(cx - L, cy, cx + L, cy); line(cx, cy - L, cx, cy + L);
      if (fr < 2) { g.fillRect(cx - 1, cy - 1, 3, 3); for (const d of [-2, 2]) { dot(cx + d, cy + d); dot(cx + d, cy - d); } }
    }
    for (let z = 0; z < 8; z++) {
      const a = z / 8 * TAU, cx = z * CELL + 7, cy = 6 * CELL + 7, p = [0, 2.4, 3.9].map((o, i) => [Math.cos(a + o) * [4.5, 3, 2.5][i], Math.sin(a + o) * [4.5, 3, 2.5][i]]);
      for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
        const e = p.map(([ax, ay], i) => { const [bx, by] = p[(i + 1) % 3]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax); });
        if (e.every((v) => v >= -1) || e.every((v) => v <= 1)) dot(cx + x, cy + y);
      }
    }
    for (let k = 0; k < 3; k++) g.fillRect(k * CELL + 7 - (k >> 1), 7 * CELL + 7 - (k >> 1), k + 1, k + 1);
  });
  const f = Array.from({ length: 8 }, (_, row) => Array.from({ length: ANG }, (_, i) => new Texture({ source: tex.source, frame: new Rectangle(i * CELL, row * CELL, CELL, CELL) })));
  return { tex, f };
}

const NG = 1100, NS = 400, N = NG + NS;
const K = { spark: 0, smoke: 1, ember: 2, ring: 3, star: 4, shard: 5, arc: 6, streak: 7, pixel: 8 } as const;
type Kn = typeof K[keyof typeof K];
const KIND: Record<PartKind, Kn> = { spark: K.spark, smoke: K.smoke, ember: K.ember, ring: K.ring, star: K.star, shard: K.shard, arc: K.arc, streak: K.streak, pixel: K.pixel };

export class Parts {
  private a = atlas();
  private x = new Float32Array(N); private y = new Float32Array(N); private vx = new Float32Array(N); private vy = new Float32Array(N);
  private t = new Float32Array(N); private life = new Float32Array(N); private gr = new Float32Array(N); private size = new Float32Array(N);
  private kind = new Uint8Array(N); private stage = new Int8Array(N); private ramp: number[][] = new Array(N);
  private p: Particle[] = []; private glow: ParticleContainer; private solid: ParticleContainer; private ig = 0; private is = 0;
  /** live last frame (for tests) */
  live = 0;

  /** add = the light layer (blooms); front = smoke and debris */
  constructor(front: Container, add: Container) {
    const mk = (n: number, at: Container) => {
      const c = new ParticleContainer({ dynamicProperties: { position: true, vertex: true, uvs: true, color: true }, texture: this.a.f[7][0] });
      for (let i = 0; i < n; i++) { const p = new Particle({ texture: this.a.f[7][0], x: -9999, y: -9999, scaleX: 2, scaleY: 2 }); c.addParticle(p); this.p.push(p); }
      at.addChild(c); return c;
    };
    this.glow = mk(NG, add); this.solid = mk(NS, front);
  }

  private one(k: Kn, x: number, y: number, vx: number, vy: number, life: number, size: number, g: number, ramp: number[], solid: boolean): void {
    const i = solid ? NG + (this.is++ % NS) : this.ig++ % NG;
    this.kind[i] = k; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.t[i] = 0; this.life[i] = life; this.size[i] = size; this.gr[i] = g; this.ramp[i] = ramp; this.stage[i] = -1;
  }

  add(kind: PartKind, x: number, y: number, o: PartOpts = {}): void {
    const k = KIND[kind], ramp = k === K.smoke ? SMOKE : RAMP[o.tone ?? 'white'], solid = o.front ?? (k === K.smoke || k === K.shard);
    if (k === K.ring) { this.ring(x, y, (o.size ?? 60), o.tone ?? 'white', o.life ?? 18); return; }
    const n = o.n ?? 1, spread = o.spread ?? TAU, a0 = o.a ?? 0;
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.random() - 0.5) * spread;
      const v = (o.v ?? (k === K.smoke ? 1.2 : k === K.ember ? 1.6 : k === K.star ? 0 : 6)) * (0.35 + Math.random() * 0.65);
      const life = (o.life ?? (k === K.smoke ? 40 : k === K.ember ? 50 : k === K.star ? 9 : k === K.arc ? 9 : k === K.shard ? 36 : 20)) * (0.6 + Math.random() * 0.55);
      const g = o.g ?? (k === K.shard ? 0.3 : k === K.smoke ? -0.04 : k === K.ember ? -0.025 : k === K.spark ? 0.12 : 0);
      this.one(k, x, y, Math.cos(a) * v, Math.sin(a) * v, life, o.size ?? (k === K.smoke ? Math.random() * 3 | 0 : 2), g, ramp, solid);
    }
  }
  /** a shockwave of dashes that reaches about radius r in `life` ticks, then breaks up */
  ring(x: number, y: number, r: number, tone: Tone, life = 18): void {
    const n = Math.min(128, Math.max(16, Math.round(r * TAU / 14))), v = r * 0.12 / (1 - Math.pow(0.88, life));
    for (let i = 0; i < n; i++) { const a = i / n * TAU; this.one(K.ring, x + Math.cos(a) * 6, y + Math.sin(a) * 6, Math.cos(a) * v, Math.sin(a) * v, life * (i % 3 ? 1 : 1.35), r > 70 ? 2 : 1, 0, RAMP[tone], false); }
  }

  /** what an event looks like */
  event(e: Ev): void {
    const { x, y, tone } = e, at = (k: PartKind, n: number, o: PartOpts = {}) => this.add(k, x, y, { tone, n, ...o });
    if (e.k === 'burst') {
      const kind = (e.s in KIND ? e.s : 'spark') as PartKind, dir: PartOpts = e.a ? { a: e.a, spread: 1.2 } : {};
      at(kind, Math.min(e.n, 80), dir);
      if (kind === 'spark') { at('ember', Math.min(20, e.n >> 2), dir); if (e.n >= 10) at('star', 1); }
    } else if (e.k === 'ring') this.ring(x, y, e.n, tone, Math.min(34, 14 + e.n / 14));
    else if (e.k === 'debris') { const n = Math.max(3, Math.min(30, e.n)); at('shard', n, { a: e.a || -Math.PI / 2, spread: 2.4, v: 8 }); at('smoke', n >> 1, { v: 2 }); at('ember', n); at('spark', n, { tone: 'white' }); }
    else if (e.k === 'scar') {
      /* a burn left behind: n px long along a, cooling in place */
      const L = Math.max(16, e.n), c = Math.cos(e.a), s = Math.sin(e.a), tn = RAMP[tone];
      for (let d = -L / 2, i = 0; d <= L / 2; d += 4, i++) this.one(K.pixel, x + c * d + (Math.random() - 0.5) * 6, y + s * d + (Math.random() - 0.5) * 6, 0, 0, 60 + Math.random() * 60, i % 3 ? 2 : 1, 0, tn, false);
      at('ember', L >> 3, { v: 1 }); at('smoke', L >> 4, { v: 0.6 });
    } else if (e.k === 'impact') {
      if (e.s === 'hit') {
        const cut = e.a + Math.PI / 2;
        at('streak', 4, { tone: 'white', a: cut, spread: 0.5, v: 11, life: 9 }); at('streak', 4, { tone: 'white', a: cut + Math.PI, spread: 0.5, v: 11, life: 9 });
        at('spark', 5 + Math.round(e.n * 6), { tone: 'gold', a: e.a + Math.PI, spread: 2.2, v: 8 }); at('star', 1, { tone: 'white' });
      } else if (e.s === 'hurt') { at('shard', 10, { v: 7 }); at('spark', 18, { v: 9 }); at('star', 1); this.ring(x, y, 46, tone, 14); }
      else if (e.s === 'shield') { at('arc', 8, { tone: 'cyan', v: 3 }); at('spark', 12, { tone: 'cyan' }); this.ring(x, y, 40, 'cyan', 14); }
      else {
        /* a batted warhead landing, or anything big */
        const big = e.n >= 2;
        at('star', 1, { tone: 'white', life: 16 }); at('spark', big ? 50 : 26, { v: 13, life: 26 }); at('streak', big ? 26 : 12, { tone: 'gold', v: 16, life: 14 });
        at('arc', 12, { tone: 'white', v: 5 }); at('shard', big ? 18 : 6, { v: 9 }); at('ember', big ? 50 : 16, { v: 4, life: 70 }); at('smoke', big ? 24 : 8, { v: 3, life: 60 });
        this.ring(x, y, big ? 190 : 90, tone, big ? 28 : 18); if (big) this.ring(x, y, 110, 'white', 16);
      }
    }
  }

  /** ticks = how many 1/60 s passed */
  draw(ticks: number): void {
    const f = this.a.f; let live = 0;
    for (let i = 0; i < N; i++) {
      if (!this.life[i]) continue;
      const p = this.p[i], k = this.kind[i] as Kn, t = (this.t[i] += ticks), u = t / this.life[i];
      if (u >= 1) { this.life[i] = 0; p.x = p.y = -9999; continue; }
      live++;
      const d = Math.pow(k === K.ring ? 0.88 : k === K.spark ? 0.9 : k === K.smoke ? 0.94 : k === K.shard ? 0.975 : 0.92, ticks);
      this.vx[i] *= d; this.vy[i] = this.vy[i] * d + this.gr[i] * ticks; this.x[i] += this.vx[i] * ticks; this.y[i] += this.vy[i] * ticks;
      const vx = this.vx[i], vy = this.vy[i], sp = vx * vx + vy * vy, dir = (Math.round(Math.atan2(vy, vx) / TAU * ANG) + ANG) % ANG;
      let tex: Texture;
      if (k === K.spark) tex = sp > 2.5 ? f[u < 0.35 && sp > 16 ? 2 : sp > 7 ? 1 : 0][dir] : f[7][u < 0.6 ? 1 : 0];
      else if (k === K.ring) tex = u < 0.75 ? f[this.size[i] > 1 ? 1 : 0][(dir + ANG / 4) % ANG] : f[7][0];
      else if (k === K.streak) tex = f[u < 0.55 ? 2 : 1][dir];
      else if (k === K.smoke) tex = f[4][(this.size[i] % 3) * 5 + Math.min(4, u * 5 | 0)];
      else if (k === K.star) tex = f[5][Math.min(2, u * 3 | 0)];
      else if (k === K.shard) tex = f[6][((t / 3 | 0) + i) & 7];
      else if (k === K.arc) tex = f[3][(i * 7 + (t / 2 | 0) * 5) & 15];
      else tex = f[7][k === K.ember ? ((t / 4 | 0) + i) % 5 === 0 ? 1 : 0 : u > 0.7 ? 0 : (this.size[i] - 1) | 0];
      if (p.texture !== tex) p.texture = tex;
      const stage = k === K.smoke ? Math.min(4, u * 5 | 0) : k === K.ember && ((t / 5 | 0) + i) % 4 === 0 ? 0 : u < 0.14 ? 0 : u < 0.36 ? 1 : u < 0.62 ? 2 : u < 0.84 ? 3 : 4;
      if (stage !== this.stage[i]) { this.stage[i] = stage; p.tint = this.ramp[i][stage]; }
      p.x = Math.round(this.x[i] / 2) * 2 - 14; p.y = Math.round(this.y[i] / 2) * 2 - 14;   /* cells are centred on texel 7 */
    }
    this.live = live;
  }
  release(): void {
    /* Pixi 8.22 frees a particle container's vertex buffers but not its index buffer: take that one ourselves */
    for (const c of [this.glow, this.solid]) {
      const idx = Object.values((c as any)._gpuData as Record<string, any>).map((d) => d?.geometry?.indexBuffer);
      c.destroy(); for (const b of idx) b?.destroy();
    }
    for (const row of this.a.f) for (const t of row) t.destroy(false);
    this.a.tex.destroy(true);
  }
}
