/* Streams of fire: rays, the giant beam, pillars, lightning, the rend, the burning floor, ceiling and veil.
   One pooled quad per thing, turned by writing its four corners (no overdraw, nothing allocated per frame); shapes are in beams-glsl.ts. */
import { Container } from 'pixi.js';
import { pix, quad, type Quad } from '../../exo/gfx/post.ts';
import * as G from './beams-glsl.ts';
import { RAMP, type Beams, type Frame, type Layers, type RampId } from './types.ts';

const RAMPF = {} as Record<RampId, Float32Array>;
for (const id of Object.keys(RAMP) as RampId[]) {
  const a = RAMPF[id] = new Float32Array(32);
  RAMP[id].forEach((h, i) => { a[i * 4] = (h >> 16 & 255) / 255; a[i * 4 + 1] = (h >> 8 & 255) / 255; a[i * 4 + 2] = (h & 255) / 255; a[i * 4 + 3] = 1; });
}

interface Item { q: Quad; corners: Float32Array; ramp: RampId | null; }
interface Pool {
  put(ramp: RampId, lit: boolean, c: ArrayLike<number>, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bw: number, flag?: number): void;
  reset(): void;
  trim(): void;
  release(): void;
}
export const makeBeams = (): Beams => {
  const noise = pix(256, 256, () => {}, false, true), img = new Image();
  img.onload = () => { (noise.source.resource as HTMLCanvasElement).getContext('2d')!.drawImage(img, 0, 0); noise.source.update(); };
  img.src = 'img/act4/scal/beam-noise.png';
  const main = new Container(), glow = new Container(), pools: Pool[] = [];
  let f: Frame, time = 0, count = 0;

  /* draw order is the order of these: the first pool is under the rest */
  function pool(name: string, frag: string) {
    const sides = [main, glow].map((root) => { const at = new Container(); root.addChild(at); return { at, items: [] as Item[], n: 0 }; });
    const take = (light: number): Item => {
      const s = sides[light];
      if (s.n === s.items.length) {
        const v = () => ({ value: new Float32Array(4), type: 'vec4<f32>' });
        const q = quad(name, frag, { uA: v(), uB: v(), uC: v(), uR: { value: new Float32Array(32), type: 'vec4<f32>', size: 8 } }, { uN: noise.source });
        q.u.uC[0] = light; if (light) q.mesh.blendMode = 'add'; s.at.addChild(q.view);
        s.items.push({ q, corners: q.mesh.geometry.getBuffer('aPosition').data as Float32Array, ramp: null });
      }
      const it = s.items[s.n++]; it.q.view.visible = true; return it;
    };
    const p = {
      /** a quad with corners x0,y0 .. x3,y3 in world px; lit = it also glows */
      put(ramp: RampId, lit: boolean, c: ArrayLike<number>, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bw: number, flag = 0): void {
        for (let light = 0; light < (lit ? 2 : 1); light++) {
          const it = take(light), u = it.q.u;
          it.corners.set(c); it.q.mesh.geometry.getBuffer('aPosition').update();
          u.uA[0] = ax; u.uA[1] = ay; u.uA[2] = az; u.uA[3] = aw;
          u.uB[0] = bx; u.uB[1] = by; u.uB[2] = time; u.uB[3] = bw; u.uC[1] = flag;
          if (it.ramp !== ramp) { it.ramp = ramp; u.uR.set(RAMPF[ramp]); }
        }
      },
      reset() { for (const s of sides) s.n = 0; },
      trim() { for (const s of sides) for (let i = s.n; i < s.items.length; i++) s.items[i].q.view.visible = false; },
      release() { for (const s of sides) for (const it of s.items) it.q.destroy(); }
    };
    pools.push(p); return p;
  }
  const veil = pool('scalVeil', G.VEIL), crust = pool('scalCrust', G.CRUST), pillar = pool('scalPillar', G.PILLAR), ray = pool('scalRay', G.RAY),
    giant = pool('scalGiant', G.GIANT), bolt = pool('scalBolt', G.BOLT), splash = pool('scalSplash', G.SPLASH), mouth = pool('scalMouth', G.MOUTH), cut = pool('scalCut', G.CUT);

  const C = new Float32Array(8);
  const box = (x0: number, y0: number, x1: number, y1: number): Float32Array => { C[0] = x0; C[1] = y0; C[2] = x1; C[3] = y0; C[4] = x1; C[5] = y1; C[6] = x0; C[7] = y1; return C; };
  /** the oriented box round a segment, `side` px to each side */
  const strip = (x0: number, y0: number, x1: number, y1: number, side: number): Float32Array | null => {
    const l = Math.hypot(x1 - x0, y1 - y0); if (!(l > 0.5)) return null;
    const nx = -(y1 - y0) / l * side, ny = (x1 - x0) / l * side;
    C[0] = x0 + nx; C[1] = y0 + ny; C[2] = x1 + nx; C[3] = y1 + ny; C[4] = x1 - nx; C[5] = y1 - ny; C[6] = x0 - nx; C[7] = y0 - ny; return C;
  };
  /* a seed that stays with a thing while it holds still */
  const seedOf = (x: number, y: number) => { const s = Math.sin(Math.round(x) * 12.9898 + Math.round(y) * 78.233) * 43758.5453; return s - Math.floor(s); };

  function burst(x0: number, y0: number, x1: number, y1: number, half: number, ramp: RampId): void {
    /* which wall of the box it hit; off the walls, fire stands against the beam */
    const b = f.box, d = [x1 - b.x, b.x + b.w - x1, y1 - b.y, b.y + b.h - y1];
    let w = 0; for (let i = 1; i < 4; i++) if (Math.abs(d[i]) < Math.abs(d[w])) w = i;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    let nx = (x0 - x1) / l, ny = (y0 - y1) / l;
    if (Math.abs(d[w]) < 24) { nx = w === 0 ? 1 : w === 1 ? -1 : 0; ny = w === 2 ? 1 : w === 3 ? -1 : 0; }
    const W = Math.round(half * 4 + 18), H = Math.round(half * 1.6 + 9), R = W * 1.3 + 2, T = H * 1.8 + 2, x = Math.round(x1), y = Math.round(y1);
    C[0] = x - ny * R; C[1] = y + nx * R; C[2] = x + ny * R; C[3] = y - nx * R; C[4] = C[2] + nx * T; C[5] = C[3] + ny * T; C[6] = C[0] + nx * T; C[7] = C[1] + ny * T;
    splash.put(ramp, true, C, x, y, nx, ny, W, H, seedOf(x, y));
  }

  return {
    begin(fr: Frame, L: Layers) {
      f = fr; time = fr.still ? 0 : fr.t % 600; count = 0;
      if (main.parent !== L.shots) { L.shots.addChild(main); L.light.addChild(glow); }
      for (const p of pools) p.reset();
    },
    end() { for (const p of pools) p.trim(); },
    reset() { time = 0; count = 0; for (const p of pools) { p.reset(); p.trim(); } },
    release() { for (const p of pools) p.release(); main.destroy({ children: true }); glow.destroy({ children: true }); noise.destroy(true); },

    ray(x0, y0, x1, y1, half, o = {}) {
      const g = o.grow ?? 1, fade = o.fade ?? 1; if (g <= 0 || fade <= 0 || half <= 0) return;
      const m = Math.min(1, g) - 1, open = 1 + 2.4 * m * m * m + 1.4 * m * m;   /* opens past itself, settles */
      const w = Math.max(0.6, half * open * fade), c = strip(x0, y0, x1, y1, w + 7), ramp = o.ramp ?? 'blood'; if (!c) return;
      ray.put(ramp, !o.wall, c, x0, y0, x1, y1, half, w, (count++ * 0.618) % 1, o.wall ? 1 : 0);
      if (o.mouth) {
        const l = Math.hypot(x1 - x0, y1 - y0), len = Math.round((half * 2.6 + 9) * fade * Math.min(1, g * 1.5)), r = Math.round(w * 0.95), S = Math.max(len * 1.2, r * 2.2, 10);
        const x = Math.round(x0), y = Math.round(y0);
        mouth.put(ramp, true, box(x - S, y - S, x + S, y + S), x, y, (x1 - x0) / l, (y1 - y0) / l, len, r, 0);
      }
      if (o.splash && g > 0.5) burst(x0, y0, x1, y1, half * fade, ramp);
    },
    giant(x0, y0, a, len, half, grow, fade, ramp = 'blood') {
      const w = half * Math.min(1, grow) * fade; if (!(w > 0.6)) return;
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len, c = strip(x0, y0, x1, y1, w + 52);
      if (c) giant.put(ramp, true, c, x0, y0, x1, y1, half, w, 0);
    },
    pillar(x, y0, y1, half, k, fade) {
      if (k <= 0 || fade <= 0) return;
      const X = Math.round(x), S = half * 3.6 + 8;
      pillar.put('blood', true, box(X - S, y0 - 4, X + S, y1 + 6), X, Math.round(y0), X, Math.round(y1), half, Math.min(1, k), seedOf(X, 0), Math.min(1, fade));
    },
    bolt(segs, half, fade) {
      if (fade <= 0) return;
      for (const s of segs) {
        const c = strip(s.x0, s.y0, s.x1, s.y1, half + 34);
        if (c) bolt.put('blood', fade >= 0.6, c, s.x0, s.y0, s.x1, s.y1, half, 0, seedOf(s.x0 + s.x1, s.y0 + s.y1) * 100, Math.min(1, fade));
      }
    },
    cut(x0, y0, x1, y1, half, k) {
      const c = strip(x0, y0, x1, y1, half + 8);
      if (c && k < 1) cut.put('blood', true, c, x0, y0, x1, y1, half, Math.max(0, k), 0);
    },
    lava(x0, x1, y, bottom, k, lit) {
      const Y = Math.round(y);
      crust.put('blood', lit, box(x0, Y - 18, x1, bottom), x0, Y, x1, bottom, 0, Math.min(1, Math.max(0, k)), lit ? 1 : 0, 0);
    },
    ceiling(y, k, lit) {
      const b = f.box, Y = Math.round(y);
      crust.put('blood', lit, box(b.x, b.y, b.x + b.w, Y + 34), b.x, Y, b.x + b.w, b.y, 0, Math.min(1, Math.max(0, k)), lit ? 1 : 0, 1);
    },
    veil(h) {
      const b = f.box;
      veil.put('blood', true, box(b.x, b.y, b.x + b.w, b.y + b.h), Math.round(h.x), Math.round(h.y), Math.round(h.w), Math.round(h.h), 0, 0, 0);
    }
  };
};
