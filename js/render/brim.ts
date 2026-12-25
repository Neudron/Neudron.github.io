/* Calamitas's brimstone material: one baked pixel atlas (bullets with trails, her flame, floor light, arena seam)
   and pooled beam / flame-column quads painted by the Exo hazard programs under a blood ramp.
   Everything is pooled; the fight's per-frame stage wipe must call detach() first. */
import { Container, Mesh, Rectangle, Sprite, Texture, TilingSprite, type MeshGeometry, type Shader } from 'pixi.js';
import { beamQuad, makeShaderSlot, type HzShaderSlot, type ShaderKind } from '../exo/gfx/shaders.ts';

/* rim, dried blood, blood, red, ember, bone white, violet, pale violet */
const INK = ['#12020A', '#4A0610', '#8E0E18', '#DA2A1C', '#FF8050', '#FFF4E8', '#5A2E90', '#B49AFF'];
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x: number, y: number): number => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const hash = (x: number, y: number, s: number): number => {
  let n = Math.imul(x + 37, 374761393) + Math.imul(y + 91, 668265263) + Math.imul(s + 7, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/* [bright, mid, shade, dark] of the shader ramp */
const RAMP = [1, 0.48, 0.29, 1, 0.82, 0.13, 0.1, 1, 0.49, 0.04, 0.08, 1, 0.1, 0.01, 0.03, 1];

/* head half-height (= half the hit radius in art px), head half-length, tail at full speed */
export const SHOTS = [
  { R: 2, L: 4, T: 20 },   /* dart */
  { R: 3, L: 4, T: 22 },   /* hellblast */
  { R: 4, L: 5, T: 24 },   /* fireblast */
  { R: 6, L: 6, T: 30 }    /* gigablast */
];
const FRAMES = 4, FLAMES = 6;

export interface Brim {
  /** kind 0 dart, 1 hellblast, 2 fireblast, 3 gigablast; tier 0 still, 1 slow, 2 fast. `.ax` is the head's anchor x. */
  shot(kind: number, tier: number, frame: number): Texture;
  /** tail alone, to lay behind a sheet sprite */
  tail(frame: number): Texture;
  flame(frame: number): Texture;
  /** start a frame: the layer is re-hung on `parent`, every pooled piece is free again */
  begin(parent: Container): void;
  /** lift the layer above what was drawn since begin() */
  top(parent: Container): void;
  /** a brimstone ray, hurt half-width `half` */
  ray(x0: number, y0: number, x1: number, y1: number, half: number, time: number, alpha?: number): void;
  /** a tongue of flame from (x0, y0) toward (x1, y1) */
  jet(x0: number, y0: number, x1: number, y1: number, half: number, time: number, alpha?: number): void;
  /** a pool of light on the floor */
  light(x: number, y: number, w: number, alpha: number): void;
  ember(x: number, y: number, size: number, step: number, alpha: number): void;
  /** a pooled shot of the atlas for bodies that keep their own lists (worm, seekers) */
  dart(x: number, y: number, vx: number, vy: number, kind: number, frame: number): void;
  /** the molten seam round the fight box */
  edge(parent: Container, x: number, y: number, w: number, h: number, time: number, heat: number): void;
  detach(): void;
}

type Put = (x: number, y: number, c: number) => void;

function inShot(dx: number, dy: number, R: number, L: number, grow: number): number {
  const u = dx / (L + grow), v = dy / (R + 0.5 + grow);
  return Math.sqrt(u * u + v * v);
}

function paintShot(put: Put, w: number, h: number, hx: number, kind: number, tier: number, f: number): void {
  const s = SHOTS[kind], cy = h >> 1, T = tier === 0 ? 0 : tier === 1 ? s.T * 0.55 : s.T;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - hx, dy = y - cy, b = bay(x, y);
    const u = inShot(dx, dy, s.R, dx < 0 ? s.R + 1 : s.L, 0);
    if (u <= 1) {
      /* core leans to the nose */
      const c = inShot(dx - (tier ? 1 : 0), dy, s.R, s.R, 0) * (kind === 3 ? 1.25 : 1) + (b - 0.5) * 0.3;
      put(x, y, c < 0.55 ? 5 : c < 0.75 ? 4 : c < 1.05 ? 3 : 2);
      continue;
    }
    /* the rim stays open where the trail leaves the head */
    if (inShot(dx, dy, s.R, dx < 0 ? s.R + 1 : s.L, 1) <= 1 && !(T && dx < 0 && Math.abs(dy) < s.R)) { put(x, y, 0); continue; }
    if (kind === 3) {
      const r = Math.hypot(dx, dy) / (s.R + 0.5), a = Math.atan2(dy, dx);
      if (r > 1.3 && r < 1.75 && Math.sin(a * 3 + f * Math.PI / 2 + r * 4) > 0.1) { put(x, y, r < 1.5 ? 7 : 6); continue; }
    }
    if (T && dx < 0 && -dx < T + s.R) {
      const p = -dx / (T + s.R), hw = (s.R + 0.6) * (1 - p) + 0.6, wob = Math.sin(dx * 0.7 + f * Math.PI / 2) * p * 1.6;
      const d = Math.abs(dy - wob) / hw;
      if (d <= 1 && b > p * 0.8 + d * 0.25 - 0.4) { put(x, y, p + d * 0.3 < 0.3 ? 4 : p < 0.56 ? 3 : p < 0.82 ? 2 : 1); continue; }
      if (Math.abs(dy) <= s.R + 2 && hash((dx + f * 3) | 0, dy, kind) > 0.96) put(x, y, p < 0.5 ? 4 : 2);
    }
  }
  if (!tier) for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + f * Math.PI / 6;
    put(Math.round(hx + Math.cos(a) * (s.R + 3)), Math.round(cy + Math.sin(a) * (s.R + 3)), 4);
  }
}

/* her flame: a dark-rimmed tongue that licks upward, loops in FLAMES frames */
function paintFlame(put: Put, w: number, h: number, f: number): void {
  const ph = f / FLAMES * Math.PI * 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const up = 1 - y / h, dx = (x - w / 2 + 0.5) / (w / 2);
    const lick = Math.sin(up * 11 - ph + dx * 3) * 0.16 + Math.sin(up * 19 - ph * 2 - dx * 7) * 0.11 + Math.sin(dx * 13 + ph) * 0.07;
    const wide = Math.max(0, Math.sin(Math.min(1, up * 1.15 + 0.18) * Math.PI * 0.92)) * (1 - up * 0.35);
    const v = wide - Math.abs(dx + Math.sin(up * 6 - ph) * 0.14 * up) + lick * (0.4 + up);
    if (v <= 0) continue;
    const k = v + (bay(x, y) - 0.5) * 0.14;
    if (k < 0.07) put(x, y, 0);
    else if (k < 0.18) put(x, y, 2);
    else if (up > 0.7) { if (bay(x, y) > up - 0.4) put(x, y, 3); }
    else put(x, y, k < 0.34 ? 3 : k < 0.5 ? 2 : k > 0.74 && up < 0.45 ? 4 : 1);
  }
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function bake() {
  const [cv, g] = canvas(256, 512);
  let ax = 0, ay = 0, rowH = 0;
  const rects: number[][] = [];
  function cell(w: number, h: number, paint: (put: Put) => void): number[] {
    if (ax + w > cv.width) { ax = 0; ay += rowH + 1; rowH = 0; }
    const x0 = ax, y0 = ay;
    paint((x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) { g.fillStyle = INK[c]; g.fillRect(x0 + x, y0 + y, 1, 1); } });
    ax += w + 1; rowH = Math.max(rowH, h);
    const r = [x0, y0, w, h]; rects.push(r);
    return r;
  }
  const shots = SHOTS.map((s, kind) => [0, 1, 2].map((tier) => {
    const T = tier === 0 ? 0 : tier === 1 ? Math.round(s.T * 0.55) : s.T;
    const hx = T + s.R + (kind === 3 ? 7 : 4), w = hx + s.L + (kind === 3 ? 7 : 4), h = (s.R + (kind === 3 ? 8 : 4)) * 2 + 1;
    return Array.from({ length: FRAMES }, (_, f) => ({ r: cell(w, h, (put) => paintShot(put, w, h, hx, kind, tier, f)), ax: (hx + 0.5) / w }));
  }));
  const tails = Array.from({ length: FRAMES }, (_, f) => cell(24, 9, (put) => {
    for (let y = 0; y < 9; y++) for (let x = 0; x < 24; x++) {
      const p = 1 - x / 23, d = Math.abs(y - 4 - Math.sin(x * 0.7 + f * Math.PI / 2) * p * 1.6) / (3.5 * (1 - p) + 0.6);
      if (d <= 1 && bay(x, y) > p * 0.85 + d * 0.35 - 0.2) put(x, y, p < 0.25 ? 3 : p < 0.6 ? 2 : 1);
    }
  }));
  const flames = Array.from({ length: FLAMES }, (_, f) => cell(48, 68, (put) => paintFlame(put, 48, 68, f)));
  const pool = cell(32, 7, (put) => {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 32; x++) {
      const d = Math.hypot((x - 15.5) / 16, (y - 6) / 7);
      if (bay(x, y) < (1 - d) * 1.1) put(x, y, d < 0.35 ? 3 : 2);
    }
  });
  const dot = cell(2, 2, (put) => { put(0, 0, 5); put(1, 0, 5); put(0, 1, 5); put(1, 1, 5); });
  const base = Texture.from(cv);
  base.source.scaleMode = 'nearest';
  const sub = (r: number[]): Texture => new Texture({ source: base.source, frame: new Rectangle(r[0], r[1], r[2], r[3]) });
  const [sc, sg] = canvas(64, 5);
  for (let x = 0; x < 64; x++) {
    const n = Math.sin(x / 64 * Math.PI * 6) + Math.sin(x / 64 * Math.PI * 14 + 2) * 0.7;
    const col = [n > 0.9 ? 4 : n > 0 ? 3 : 2, n > 1.2 ? 3 : 2, hash(x >> 1, 3, 1) > 0.45 ? 1 : 0, bay(x, 3) < 0.45 ? 1 : -1, bay(x, 4) < 0.12 ? 1 : -1];
    col.forEach((c, y) => { if (c >= 0) { sg.fillStyle = INK[c]; sg.fillRect(x, y, 1, 1); } });
  }
  const seam = Texture.from(sc);
  seam.source.scaleMode = 'nearest';
  return {
    shots: shots.map((k) => k.map((t) => t.map((c) => {
      const tx = sub(c.r); (tx as any).ax = c.ax; return tx;
    }))),
    tails: tails.map(sub), flames: flames.map(sub), pool: sub(pool), dot: sub(dot), seam
  };
}

interface Quad { core: Mesh<MeshGeometry, Shader>; slot: HzShaderSlot; }

export function attachBrim(): Brim {
  let art: ReturnType<typeof bake> | null = null;
  const A = () => art || (art = bake());
  let layer: Container | null = null, under: Container, over: Container, dots: Container, edges: TilingSprite[] = [], edgeBox: Container;
  const quads: Record<string, Quad[]> = {}, used: Record<string, number> = {};
  let lights: Sprite[] = [], embers: Sprite[] = [], darts: Sprite[] = [], nl = 0, ne = 0, nd = 0;

  function ensure(): Container {
    if (layer && !layer.destroyed) return layer;
    layer = new Container(); under = new Container(); over = new Container(); dots = new Container();
    layer.addChild(under, over, dots);
    for (const k in quads) delete quads[k];
    lights = []; embers = []; darts = [];
    return layer;
  }
  function quad(kind: ShaderKind, x0: number, y0: number, x1: number, y1: number, h: number, time: number, alpha: number, mode: number): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (!layer || len < 2 || alpha <= 0) return;
    const list = quads[kind] || (quads[kind] = []), i = used[kind] || 0;
    if (i >= 96) return;
    let q = list[i];
    if (!q) {
      const slot = makeShaderSlot(kind);
      slot.u.uRamp.set(RAMP);
      q = list[i] = { slot, core: new Mesh({ geometry: beamQuad(), shader: slot.shader }) as Mesh<MeshGeometry, Shader> };
      over.addChild(q.core);
    }
    used[kind] = i + 1;
    const m = q.core, u = q.slot.u;
    m.visible = true;
    m.position.set(x0, y0); m.rotation = Math.atan2(y1 - y0, x1 - x0); m.scale.set(len, h);
    u.uA[0] = time; u.uA[1] = alpha; u.uA[2] = 0.5; u.uA[3] = (i * 0.37) % 1;
    u.uB[0] = len; u.uB[1] = h; u.uB[2] = mode; u.uB[3] = 0;
    q.slot.group.update();
  }
  function sprite(list: Sprite[], i: number, parent: Container, tex: Texture): Sprite {
    let s = list[i];
    if (!s) { s = list[i] = new Sprite(tex); parent.addChild(s); }
    s.visible = true;
    return s;
  }

  return {
    shot: (kind, tier, frame) => A().shots[kind][tier][frame % FRAMES],
    tail: (frame) => A().tails[frame % FRAMES],
    flame: (frame) => A().flames[frame % FLAMES],
    begin(parent) {
      const l = ensure();
      for (const k in quads) for (const q of quads[k]) q.core.visible = false;
      for (const k in used) used[k] = 0;
      for (const s of lights) s.visible = false;
      for (const s of embers) s.visible = false;
      for (const s of darts) s.visible = false;
      nl = ne = nd = 0;
      parent.addChild(l);
    },
    top(parent) { if (layer) parent.addChild(layer); },
    ray(x0, y0, x1, y1, half, time, alpha = 1) {
      /* the program's dark rim sits past 0.84 of the half-height and its edge flickers: pad so the body is `half` */
      quad('beam_laser', x0, y0, x1, y1, half * 2 + 4, time, alpha, 0);
    },
    jet(x0, y0, x1, y1, half, time, alpha = 1) {
      quad('beam_overdrive', x0, y0, x1, y1, half * 2.5, time, alpha, 1);
    },
    light(x, y, w, alpha) {
      if (!layer || nl >= 96) return;
      const s = sprite(lights, nl++, under, A().pool);
      s.anchor.set(0.5, 1); s.position.set(x | 0, y | 0); s.width = w; s.height = 14; s.alpha = alpha;
    },
    ember(x, y, size, step, alpha) {
      if (!layer || ne >= 160) return;
      const s = sprite(embers, ne++, dots, A().dot);
      s.position.set((x | 0) & ~1, (y | 0) & ~1); s.scale.set(size / 2);
      s.tint = step > 1 ? 0xFFF4E8 : step > 0 ? 0xFF8050 : 0xB81A18; s.alpha = alpha;
    },
    dart(x, y, vx, vy, kind, frame) {
      if (!layer || nd >= 96) return;
      const tex = A().shots[kind][vx * vx + vy * vy > 62500 ? 2 : 1][frame % FRAMES];
      const s = sprite(darts, nd++, dots, tex);
      s.texture = tex; s.anchor.set((tex as any).ax, 0.5); s.position.set(x, y); s.rotation = Math.atan2(vy, vx); s.scale.set(2);
    },
    edge(parent, x, y, w, h, time, heat) {
      if (!edgeBox || edgeBox.destroyed) {
        edgeBox = new Container();
        edges = [0, 1, 2, 3].map(() => edgeBox.addChild(new TilingSprite({ texture: A().seam, width: 8, height: 10 })));
        for (const e of edges) e.tileScale.set(2);
      }
      const scroll = Math.round(time * (10 + heat * 8)) * 2;
      /* each side's hot line lies on the box's border, its crust falls inward */
      const side = [[x, y, 0, w], [x + w, y, Math.PI / 2, h], [x + w, y + h, Math.PI, w], [x, y + h, -Math.PI / 2, h]];
      for (let i = 0; i < 4; i++) {
        const e = edges[i], s = side[i];
        e.position.set(s[0], s[1]); e.rotation = s[2]; e.width = s[3]; e.height = 10;
        e.tilePosition.x = i & 1 ? -scroll : scroll;
      }
      parent.addChild(edgeBox);
    },
    detach() {
      layer?.parent?.removeChild(layer);
      edgeBox?.parent?.removeChild(edgeBox);
    }
  };
}
