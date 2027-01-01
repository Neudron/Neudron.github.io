/* Warnings, scars, seals, eyes and the blue soul's things. Each call writes one quad into a batch (one mesh, one draw call);
   the pictures themselves are in marks-glsl.ts. Nothing is allocated per frame. */
import { Buffer, BufferUsage, CanvasSource, Geometry, GlProgram, Mesh, Shader, UniformGroup, type Container } from 'pixi.js';
import { SEAL, SHAPE, VERT } from './marks-glsl.ts';
import { KINDS, SIZES, bakeSeals, sealCell } from './marks-seals.ts';
import { RAMP, type Frame, type Layers, type Marks, type RampId } from './types.ts';

const RAMPS: RampId[] = ['blood', 'ember', 'shade', 'lament', 'cold', 'soul'];
export const SRC = [{ vertex: VERT, fragment: SHAPE, name: 'scalShape' }, { vertex: VERT, fragment: SEAL, name: 'scalSeal' }];
const F = 14;   /* floats a vertex: position, A, B, C */

function makeBatch(cap: number, on: keyof Layers, frag: string, name: string, uni: UniformGroup, tex: Record<string, any> = {}) {
  const data = new Float32Array(cap * 4 * F), idx = new Uint16Array(cap * 6);
  for (let i = 0; i < cap; i++) idx.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6);
  const buffer = new Buffer({ data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  const at = (offset: number, format: 'float32x2' | 'float32x4') => ({ buffer, format, stride: F * 4, offset: offset * 4 });
  const geometry = new Geometry({ attributes: { aPosition: at(0, 'float32x2'), aA: at(2, 'float32x4'), aB: at(6, 'float32x4'), aC: at(10, 'float32x4') }, indexBuffer: idx });
  const shader = new Shader({ glProgram: GlProgram.from({ vertex: VERT, fragment: frag, name }), resources: { g: uni, ...tex } });
  const mesh = new Mesh({ geometry, shader });
  let n = 0, drawn = 0;
  return {
    on, mesh,
    begin(L: Layers) { n = 0; const to: Container = L[on]; if (mesh.parent !== to) to.addChild(mesh); },
    end() {
      if (n < drawn) data.fill(0, n * 4 * F, drawn * 4 * F);
      mesh.visible = n > 0; if (n || drawn) buffer.update(); drawn = n;
    },
    /* the quad's corners x0y0..x3y3, then the twelve numbers. shortcut: past `cap` a thing is dropped; raise cap if a fight ever has that many */
    add(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number,
      a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i = 0, j = 0, k = 0, l = 0) {
      if (n >= cap) return;
      let o = n++ * 4 * F;
      for (let v = 0; v < 4; v++) {
        data[o++] = v === 0 ? x0 : v === 1 ? x1 : v === 2 ? x2 : x3; data[o++] = v === 0 ? y0 : v === 1 ? y1 : v === 2 ? y2 : y3;
        data[o++] = a; data[o++] = b; data[o++] = c; data[o++] = d; data[o++] = e; data[o++] = f; data[o++] = g; data[o++] = h;
        data[o++] = i; data[o++] = j; data[o++] = k; data[o++] = l;
      }
    },
    destroy() { mesh.destroy(); shader.destroy(); geometry.destroy(true); }
  };
}
type Batch = ReturnType<typeof makeBatch>;
/* an upright quad */
const up = (s: Batch, x0: number, y0: number, x1: number, y1: number, a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i = 0, j = 0, k = 0) =>
  s.add(x0, y0, x1, y0, x1, y1, x0, y1, a, b, c, d, e, f, g, h, i, j, k);

export const makeMarks = (): Marks => {
  const rgb = new Float32Array(48 * 3);
  RAMPS.forEach((r, i) => RAMP[r].forEach((c, j) => rgb.set([(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255], (i * 8 + j) * 3)));
  const uni = new UniformGroup({ uRamp: { value: rgb, type: 'vec3<f32>', size: 48 }, uT: { value: 0, type: 'f32' }, uFlash: { value: 1, type: 'f32' } });
  const atlas = new CanvasSource({ resource: bakeSeals(), scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
  const under = makeBatch(16, 'floor', SHAPE, 'scalShape', uni);             /* portals' mouths, under their rims */
  const seals = makeBatch(32, 'floor', SEAL, 'scalSeal', uni, { uAtlas: atlas });
  const floor = makeBatch(384, 'floor', SHAPE, 'scalShape', uni);
  const bones = makeBatch(96, 'shots', SHAPE, 'scalShape', uni);
  const glow = makeBatch(48, 'light', SHAPE, 'scalShape', uni);
  glow.mesh.blendMode = 'add';
  const all = [under, seals, floor, bones, glow];
  let f!: Frame, isBlue = false;
  /* the same, cut at the box: a warning never runs over the wall and the HUD */
  const upIn: typeof up = (s, x0, y0, x1, y1, ...n) => {
    const b = f.box; x0 = Math.max(x0, b.x); y0 = Math.max(y0, b.y); x1 = Math.min(x1, b.x + b.w); y1 = Math.min(y1, b.y + b.h);
    if (x1 > x0 && y1 > y0) up(s, x0, y0, x1, y1, ...n);
  };

  /* Liang-Barsky clip of segment (x0,y0)-(x1,y1) against box b; returns [cx0,cy0,cx1,cy1,t0,t1] or null */
  function clipSeg(x0: number, y0: number, x1: number, y1: number): [number, number, number, number, number, number] | null {
    const b = f.box, dx = x1 - x0, dy = y1 - y0;
    let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dy, dy], q = [x0 - b.x, b.x + b.w - x0, y0 - b.y, b.y + b.h - y0];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return null; }
      else {
        const r = q[i] / p[i];
        if (p[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
        else { if (r < t0) return null; if (r < t1) t1 = r; }
      }
    }
    return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1, t0, t1];
  }

  /* a strip from one end to the other, `pad` wide on each side */
  function strip(s: Batch, x0: number, y0: number, x1: number, y1: number, pad: number, h: number, k: number, type: number, w: number, s0 = 0, total = 0, dotted = 0) {
    const origL = Math.hypot(x1 - x0, y1 - y0); if (origL < 1) return;
    const cl = clipSeg(x0, y0, x1, y1); if (!cl) return;
    const [cx0, cy0, cx1, cy1, t0] = cl;
    const l = Math.hypot(cx1 - cx0, cy1 - cy0); if (l < 1) return;
    const ux = (cx1 - cx0) / l * 2, uy = (cy1 - cy0) / l * 2, nx = -(cy1 - cy0) / l * pad, ny = (cx1 - cx0) / l * pad;
    s.add(cx0 - ux + nx, cy0 - uy + ny, cx1 + ux + nx, cy1 + uy + ny, cx1 + ux - nx, cy1 + uy - ny, cx0 - ux - nx, cy0 - uy - ny,
      cx0, cy0, cx1, cy1, h, k, type, w, s0 + t0 * origL, total || origL, dotted);
  }
  const k01 = (k: number) => k < 0 ? 0 : k > 1 ? 1 : k;

  return {
    begin(fr: Frame, L: Layers) {
      f = fr; isBlue = false;
      uni.uniforms.uT = fr.still ? 0 : fr.t; uni.uniforms.uFlash = fr.calm || fr.still ? 0 : 1;
      for (const b of all) b.begin(L);
    },
    end() {
      if (isBlue) { const b = f.box; up(floor, b.x, b.y + b.h - 64, b.x + b.w, b.y + b.h, b.x, b.y + b.h, b.w, 0, 0, 0, 7, 0); }
      for (const b of all) b.end();
    },
    reset() { isBlue = false; },
    release() { for (const b of all) b.destroy(); atlas.destroy(); },

    lane(x0, y0, x1, y1, half, k, safe) { if (f.tele) strip(floor, x0, y0, x1, y1, Math.max(half, 4) + 1, half, k01(k), 1, safe ? 1 : 0); },
    curve(p, k, safe) {
      if (!f.tele) return;
      let total = 0, s = 0;
      for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      for (let i = 2; i < p.length; i += 2) {
        strip(floor, p[i - 2], p[i - 1], p[i], p[i + 1], 3, 0, k01(k), 1, safe ? 1 : 0, s, total, 1);
        s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      }
    },
    ring(x, y, r, k, safe) { if (!f.tele || r < 1) return; const e = r * 1.6 + 18; upIn(floor, x - e, y - e, x + e, y + e, x, y, r, 0, 0, k01(k), 2, safe ? 1 : 0); },
    rect(x, y, w, h, k, safe) { if (f.tele) up(floor, x - 1, y - 1, x + w + 1, y + h + 1, x, y, w, h, 0, k01(k), 3, safe ? 1 : 0); },
    fan(x, y, r, a0, a1, k, safe) { if (f.tele) upIn(floor, x - r - 2, y - r - 2, x + r + 2, y + r + 2, x, y, r, 0, 0, k01(k), 4, safe ? 1 : 0, a0, a1); },
    scar(x0, y0, x1, y1, k) {
      if (k >= 1) return;
      strip(floor, x0, y0, x1, y1, 6, 0, k01(k), 5, 0);
      if (k < 0.3) strip(glow, x0, y0, x1, y1, 6, 0, k01(k), 5, 1);
    },
    seal(x, y, r, k, kind, ramp = 'blood') {
      if (r < 4 || k >= 1) return;
      const rp = RAMPS.indexOf(ramp), kd = KINDS[kind], t = f.still ? 0 : f.t;
      let s = 0; while (s < 3 && SIZES[s + 1] <= r + 0.5) s++;
      const R = SIZES[s], [ax, ay] = sealCell(kd, s), turn = t * Math.PI * 2, e = R + 18;
      const spin = [0.07, -0.1, 0.16, -0.06][kd], inner = [-0.12, 0.15, -0.22, 0.11][kd];
      if (kind === 'portal') { const m = r + 8; up(under, x - m, y - m, x + m, y + m, x, y, r, 0, 0, k01(k), 11, rp); }
      up(seals, x - e, y - e, x + e, y + e, x, y, R, turn * spin, k01(k), kd, ax, ay, turn * inner, rp);
      if (kind === 'hex') { const m = r + 14; up(floor, x - m, y - m, x + m, y + m, x, y, r, 0, turn * 0.04, k01(k), 10, rp); }
    },
    eye(x, y, k, hot) {
      const b = f.box, dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y, l = Math.hypot(dx, dy) || 1;
      up(floor, x - 30, y - 20, x + 30, y + 20, x, y, k01(k), hot, 0, 0, 9, 0, dx / l, dy / l, 0);
      if (hot > 0 && k > 0) up(glow, x - 14, y - 9, x + 14, y + 9, x, y, k01(k), hot, 0, 0, 9, 0, dx / l, dy / l, 1);
    },
    bone(x, y0, y1, half, cold, alpha, side) {
      if (alpha <= 0 || y1 - y0 < 2) return;
      up(bones, x - half - 38, y0 - 1, x + half + 38, y1 + 1, x, y0, y1, half, side, alpha, 8, cold ? 1 : 0);
    },
    ledge(x, y, w) { up(floor, x, y, x + w, y + 14, x, y, w, 0, 0, 0, 6, 0); },
    blue(on) { if (on) isBlue = true; }
  };
};
