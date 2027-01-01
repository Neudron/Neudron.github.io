/* The atlas of the shots: every sheet turned 32 ways from its art pixels, plus the few painted pieces. One canvas, so the whole lane is a few draw calls. */
import { CanvasSource, Texture } from 'pixi.js';
import { RAMP, type RampId } from './types.ts';

export const SIZE = 2048, DIRS = 32;
export interface Cell { x: number; y: number; w: number; h: number; }
/** front = the way the art looks; side = drawn side-on, so it is mirrored instead of hanging upside down; body = the width of its body in art px */
export interface Def { src: string; of: number; n: number; fps: number; front: number; side?: boolean; still?: boolean; nose?: boolean; body: number; ramp: RampId; }
const C = 'calamity/', S = 'scal/', UP = -Math.PI / 2;
export const DEFS = {
  dart: { src: C + 'BrimstoneBarrage', of: 4, n: 4, fps: 14, front: UP, nose: true, body: 9, ramp: 'blood' },
  hellblast: { src: S + 'BrimstoneHellblast', of: 4, n: 4, fps: 14, front: 0, side: true, body: 22, ramp: 'blood' },
  fireblast: { src: C + 'SCalBrimstoneFireblast', of: 5, n: 5, fps: 12, front: UP, nose: true, body: 18, ramp: 'blood' },
  giga: { src: C + 'SCalBrimstoneGigablast', of: 6, n: 6, fps: 12, front: UP, nose: true, body: 26, ramp: 'blood' },
  arrow: { src: C + 'CondemnationArrowSCal', of: 1, n: 1, fps: 0, front: UP, body: 12, ramp: 'blood' },
  flame: { src: C + 'AcceleratingDarkMagicFlame', of: 5, n: 5, fps: 12, front: 0, still: true, body: 16, ramp: 'blood' },
  demon: { src: C + 'SuicideBomberDemonHostile', of: 12, n: 5, fps: 12, front: 0, side: true, body: 23, ramp: 'blood' },
  soul: { src: S + 'LostSoulProj', of: 4, n: 4, fps: 12, front: 0, side: true, body: 10, ramp: 'shade' },
  shadow: { src: S + 'ShadowFlameBlast', of: 8, n: 5, fps: 0, front: Math.PI / 2, body: 20, ramp: 'shade' },
  fist: { src: C + 'SupremeCataclysmFist', of: 4, n: 4, fps: 16, front: 0, side: true, body: 28, ramp: 'blood' },
  slash: { src: C + 'SupremeCatastropheSlash', of: 4, n: 4, fps: 16, front: 0, side: true, body: 30, ramp: 'blood' }
} satisfies Record<string, Def>;
export type SheetId = keyof typeof DEFS;
const IDS = Object.keys(DEFS) as SheetId[];
export const RAMPS: RampId[] = ['blood', 'shade', 'soul'];

interface Art { w: number; h: number; px: number; py: number; reach: number; frames: Int8Array[]; }
/** every frame of one size: cells[frame * dirs + dir] baked lazily on first use, pivot in the middle */
export interface Variant { cells: (Cell | null)[]; dirs: number; size: number; get(frame: number, dir: number): Cell; }

const bayer = (x: number, y: number): number => ([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const hash = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}

export function makeAtlas() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  const texture = new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'nearest' }) });
  const art: Partial<Record<SheetId, Art>> = {}, cache = new Map<number, any>();
  const imCache = new Map<number, { im: ImageData; u32: Uint32Array }>();
  const pal32: Record<RampId, Uint32Array> = {} as Record<RampId, Uint32Array>;
  const endianProbe = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 0x04;
  for (const r of RAMPS) {
    const src = RAMP[r], dst = new Uint32Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const col = src[i], red = (col >> 16) & 255, grn = (col >> 8) & 255, blu = col & 255;
      dst[i] = endianProbe ? ((255 << 24) | (blu << 16) | (grn << 8) | red) >>> 0 : ((red << 24) | (grn << 16) | (blu << 8) | 255) >>> 0;
    }
    pal32[r] = dst;
  }
  let scratchBuf = new Int8Array(0), scratchClean = new Int8Array(0);
  const scratchN = new Uint8Array(8);
  let cx = 0, cy = 0, row = 0, dirty = false, dead = false;

  function alloc(w: number, h: number): Cell {
    if (cx + w + 1 > SIZE) { cx = 0; cy += row + 1; row = 0; }
    /* shortcut: a full atlas starts over (one wrong frame); give it pages if a fight ever bakes that many sizes */
    if (cy + h > SIZE) { cx = cy = row = 0; cache.clear(); g.clearRect(0, 0, SIZE, SIZE); }
    const c = { x: cx, y: cy, w, h }; cx += w + 1; row = Math.max(row, h); dirty = true; return c;
  }
  function getIm(w: number, h: number): { im: ImageData; u32: Uint32Array } {
    const k = (w << 12) | h;
    let e = imCache.get(k);
    if (!e) {
      const im = g.createImageData(w, h);
      e = { im, u32: new Uint32Array(im.data.buffer) };
      imCache.set(k, e);
    } else {
      e.u32.fill(0);
    }
    return e;
  }
  /** paint a cell pixel by pixel: the ramp step at x,y, or -1 */
  function paint(w: number, h: number, ramp: RampId, at: (x: number, y: number) => number): Cell {
    const c = alloc(w, h), e = getIm(w, h), u32 = e.u32, pal = pal32[ramp];
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) {
      const s = at(x, y);
      if (s >= 0) u32[o] = pal[s];
    }
    g.putImageData(e.im, c.x, c.y); return c;
  }
  function memo<T>(key: number, make: () => T): T { let v = cache.get(key); if (v === undefined) cache.set(key, v = make()); return v; }

  /* the sheet's art pixels are 2x2: read one of each four, and put its brightness on the ramp */
  function read(id: SheetId, im: HTMLImageElement): Art {
    const d: Def = DEFS[id], c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const cg = c.getContext('2d', { willReadFrequently: true })!; cg.drawImage(im, 0, 0);
    const data = cg.getImageData(0, 0, im.width, im.height).data, fh = im.height / d.of, w = im.width >> 1, h = fh >> 1;
    const frames: Int8Array[] = []; let sx = 0, sy = 0, n = 0;
    for (let f = 0; f < d.n; f++) {
      const a = new Int8Array(w * h).fill(-1); let top = h;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const o = ((f * fh + y * 2) * im.width + x * 2) * 4; if (data[o + 3] < 128) continue;
        const l = data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11;
        const step = l > 225 ? 7 : l > 145 ? 6 : l > 95 ? 5 : l > 62 ? 4 : l > 40 || id === 'arrow' ? 3 : 2;
        /* grey horn and skull are lifted, or they are lost on black */
        a[y * w + x] = id === 'demon' ? Math.min(7, step + 2) : id === 'hellblast' && step >= 4 ? Math.min(6, step + 1) : step;
        sx += x + 0.5; sy += y + 0.5; n++; top = Math.min(top, y);
      }
      /* the white-hot nose */
      if (d.nose) for (let y = top + 1; y < top + 4; y++) for (let x = (w >> 1) - 1; x <= (w >> 1); x++) if (a[y * w + x] >= 0) a[y * w + x] = 7;
      frames.push(a);
    }
    /* it turns about the weight of its body, the same point for every frame, so nothing jitters */
    const px = Math.round(sx / n), py = Math.round(sy / n); let reach = 0;
    for (const a of frames) for (let i = 0; i < a.length; i++) if (a[i] >= 0) reach = Math.max(reach, Math.hypot((i % w) + 0.5 - px, Math.floor(i / w) + 0.5 - py));
    return { w, h, px, py, reach, frames };
  }

  /* one turned frame: nine samples a pixel, the commonest step wins, lone specks go, then a one px outline */
  function turned(a: Art, frame: Int8Array, size: number, s: number, phi: number, flip: number, ramp: RampId): Cell {
    const total = size * size;
    if (scratchBuf.length < total) {
      scratchBuf = new Int8Array(total);
      scratchClean = new Int8Array(total);
    }
    const buf = scratchBuf, clean = scratchClean, n = scratchN;
    buf.fill(-1, 0, total);
    const cos = Math.cos(phi), sin = Math.sin(phi), half = size * 0.5, invS = 1 / s;
    const far = a.reach * s + 1, far2 = far * far;
    const y0 = Math.max(0, Math.floor(half - far)), y1 = Math.min(size, Math.ceil(half + far));
    const x0 = Math.max(0, Math.floor(half - far)), x1 = Math.min(size, Math.ceil(half + far));
    const aw = a.w, ah = a.h, apx = a.px, apy = a.py;
    const third = 1 / 3, sixth = 1 / 6;
    const stepX = invS * third, duX = stepX * cos, dvX = -stepX * sin * flip;
    const duY = stepX * sin, dvY = stepX * cos * flip;
    for (let y = y0; y < y1; y++) {
      const cyOff = y + 0.5 - half, cy2 = cyOff * cyOff, rowOff = y * size;
      const baseY = (y + sixth - half) * invS;
      for (let x = x0; x < x1; x++) {
        const cxOff = x + 0.5 - half;
        if (cxOff * cxOff + cy2 > far2) continue;
        n[0] = n[1] = n[2] = n[3] = n[4] = n[5] = n[6] = n[7] = 0;
        let hit = 0;
        const baseX = (x + sixth - half) * invS;
        let ru = apx + baseX * cos + baseY * sin;
        let rv = apy + (baseY * cos - baseX * sin) * flip;
        for (let j = 0; j < 3; j++) {
          let u = ru, v = rv;
          for (let i = 0; i < 3; i++) {
            const ui = Math.floor(u), vi = Math.floor(v);
            if (ui >= 0 && vi >= 0 && ui < aw && vi < ah) {
              const c = frame[vi * aw + ui];
              if (c >= 0) { n[c]++; hit++; }
            }
            u += duX; v += dvX;
          }
          ru += duY; rv += dvY;
        }
        if (hit < 4) continue;
        let best = 0, bestN = n[0];
        for (let c = 1; c < 8; c++) if (n[c] >= bestN) { best = c; bestN = n[c]; }
        buf[rowOff + x] = best;
      }
    }
    clean.set(buf.subarray(0, total));
    for (let y = y0; y < y1; y++) {
      const rowOff = y * size;
      for (let x = x0; x < x1; x++) {
        const idx = rowOff + x;
        if (buf[idx] < 0) continue;
        let k = 0;
        const ym = y > 0, yp = y + 1 < size, xm = x > 0, xp = x + 1 < size;
        if (ym) {
          const r = rowOff - size;
          if (xm && buf[r + x - 1] >= 0) k++;
          if (buf[r + x] >= 0) k++;
          if (xp && buf[r + x + 1] >= 0) k++;
        }
        if (xm && buf[idx - 1] >= 0) k++;
        if (xp && buf[idx + 1] >= 0) k++;
        if (yp) {
          const r = rowOff + size;
          if (xm && buf[r + x - 1] >= 0) k++;
          if (buf[r + x] >= 0) k++;
          if (xp && buf[r + x + 1] >= 0) k++;
        }
        if (k < 2) clean[idx] = -1;
      }
    }
    const c = alloc(size, size), e = getIm(size, size), u32 = e.u32, pal = pal32[ramp], outline = pal[0];
    const py0 = Math.max(0, y0 - 1), py1 = Math.min(size, y1 + 1);
    const px0 = Math.max(0, x0 - 1), px1 = Math.min(size, x1 + 1);
    for (let y = py0; y < py1; y++) {
      const rowOff = y * size;
      for (let x = px0; x < px1; x++) {
        const idx = rowOff + x, v = clean[idx];
        if (v >= 0) u32[idx] = pal[v];
        else if ((x > 0 && clean[idx - 1] >= 0) || (x + 1 < size && clean[idx + 1] >= 0) || (y > 0 && clean[idx - size] >= 0) || (y + 1 < size && clean[idx + size] >= 0)) u32[idx] = outline;
      }
    }
    g.putImageData(e.im, c.x, c.y);
    return c;
  }

  /** the sheet at s dest px per art px (1 = the art itself); null until its image is in.
      Each (frame, dir) cell is baked lazily on first request so opening the fight never stalls for 192 rotations. */
  function sheet(id: SheetId, s: number): Variant | null {
    const a = art[id]; if (!a) return null;
    return memo<Variant>(IDS.indexOf(id) * 1000 + Math.round(s * 20), () => {
      const d: Def = DEFS[id], dirs = d.still ? 1 : DIRS, size = (Math.ceil(a.reach * s) + 2) * 2;
      const cells: (Cell | null)[] = new Array(d.n * dirs).fill(null);
      const get = (fr: number, k: number): Cell => {
        const idx = fr * dirs + k;
        let c = cells[idx];
        if (!c) {
          const th = d.still ? 0 : k / DIRS * Math.PI * 2;
          c = cells[idx] = turned(a, a.frames[fr], size, s, th - d.front, d.side && Math.cos(th) < -1e-6 ? -1 : 1, d.ramp);
        }
        return c;
      };
      return { cells, dirs, size, get };
    });
  }

  for (const id of IDS) {
    const im = new Image();
    im.onload = () => {
      if (dead) return;
      art[id] = read(id, im);
    };
    im.src = 'img/act4/' + DEFS[id].src + '.png';
  }

  const R = (ramp: RampId): number => RAMPS.indexOf(ramp);
  const disc = (cx0: number, r: number) => (x: number, y: number): number => Math.hypot(x + 0.5 - cx0, y + 0.5 - cx0) - r;
  return {
    texture, sheet,
    /** push what was painted to the card */
    flush(): void { if (dirty) { texture.source.update(); dirty = false; } },
    /** the birth spark, i = 0..4 */
    spark: (i: number, ramp: RampId): Cell => memo(100000 + i * 8 + R(ramp), () => {
      const n = [1, 2, 4, 5, 3][i], c = n + 1;
      return paint(c * 2, c * 2, ramp, (x, y) => { const dx = Math.abs(x + 0.5 - c), dy = Math.abs(y + 0.5 - c), m = dx + dy; return m <= n * 0.6 + 0.5 ? 7 : (dx < 1 || dy < 1) && m <= n + 0.5 ? 6 : -1; });
    }),
    /** the hurt rim, 1 px */
    ring: (r: number, ramp: RampId): Cell => memo(110000 + r * 8 + R(ramp), () => { const d = disc(r + 1, r); return paint(r * 2 + 2, r * 2 + 2, ramp, (x, y) => { const e = d(x, y); return e <= 0 && e > -1.15 ? 6 : -1; }); }),
    /** a small hot heart for the additive layer */
    core: (r: number, ramp: RampId): Cell => memo(120000 + r * 8 + R(ramp), () => { const d = disc(r, 0); return paint(r * 2, r * 2, ramp, (x, y) => { const e = d(x, y) / r; return e < 0.55 ? 7 : e <= 1 ? 6 : -1; }); }),
    /** light lying on the floor (or a wall, tall) */
    pool: (rx: number, tall: boolean, ramp: RampId): Cell => memo(130000 + rx * 16 + (tall ? 8 : 0) + R(ramp), () => {
      const ry = 7, w = (tall ? ry : rx) * 2, h = (tall ? rx : ry) * 2;
      return paint(w, h, ramp, (x, y) => { const e = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2)) + (bayer(x, y) - 0.5) * 0.16; return e < 0.38 ? 3 : e < 0.66 ? 2 : e < 0.95 ? 1 : -1; });
    }),
    /** a dash of a bomb's reach, step = its brightness */
    dot: (step: number, ramp: RampId): Cell => memo(140000 + step * 8 + R(ramp), () => paint(3, 3, ramp, (x, y) => ((x === 1 || y === 1) ? step : -1))),
    /** the flame of a ribbon, head at the left; three flickers */
    strip: (v: number, ramp: RampId): Cell => memo(150000 + v * 8 + R(ramp), () => paint(40, 9, ramp, (x, y) => {
      const u = x / 40, e = Math.abs(y - 4) / 4.5, torn = noise(x * 0.28 + v * 7.3, y * 0.7 + v * 3.1);
      if (e + u * 0.45 > 0.45 + torn * 0.85) return -1;
      const heat = (1 - u) * 2.4 + (1 - e) * 1.2 + (bayer(x, y) - 0.5) * 0.5;
      return heat > 2.5 ? 4 : heat > 1.6 ? 3 : heat > 0.9 ? 2 : 1;
    })),
    /** a burst of reach r: 0 gather, 1 flash, 2 dim flash, 3..10 the petals */
    burst: (r: number, f: number, ramp: RampId): Cell => memo(160000 + r * 100 + f * 8 + R(ramp), () => {
      const c = r + 2;
      return paint(c * 2, c * 2, ramp, (x, y) => {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), b = bayer(x, y);
        if (f === 0) return d < r * 0.09 ? 7 : Math.abs(d - r * 0.3) < 0.8 ? 4 : -1;
        if (f < 3) { const top = f === 1 ? 7 : 4; return d < r * 0.22 ? top : d < r * 0.3 ? top - 1 : d < r * 0.36 ? 3 : -1; }
        /* thin tongues tearing outward from a hole that opens, then only smoke: it has stopped hurting */
        const u = (f - 2) / 8, out = r * (0.45 + 0.55 * (1 - (1 - u) * (1 - u))), tongue = noise(Math.cos(a) * 3.2 + 9, Math.sin(a) * 3.2 + r);
        const L = out * (0.38 + 0.4 * Math.pow(Math.abs(Math.cos(a * 4.5 + r)), 6) + 0.3 * tongue), hole = out * (0.12 + u * 0.72);
        const n = noise(dx * 0.19 + r, dy * 0.19 + u * 2);
        if (d < L && d > hole && n > 0.12 + u * 0.62) {
          const heat = (1 - u) * 4 + (1 - (d - hole) / Math.max(1, L - hole)) * 2 + (n - 0.5) * 2 + (b - 0.5) * 0.5;
          return heat > 4.8 ? 6 : heat > 3.7 ? 5 : heat > 2.6 ? 4 : heat > 1.4 ? 3 : 2;
        }
        /* smoke left behind */
        if (u > 0.3 && d < out * 0.7 && noise(dx * 0.12 - r, dy * 0.12 + u * 3) > 0.55 + u * 0.3) return b < 0.3 + u * 0.4 ? -1 : u < 0.6 ? 2 : 1;
        return -1;
      });
    }),
    /** the player's soulfire: dir 0..31, flicker 0..2 */
    mine: (big: boolean, dir: number, fl: number): Cell => memo(170000 + (big ? 100 : 0) + dir * 3 + fl, () => {
      const hr = big ? 5 : 2.6, len = big ? 13 : 7, c = Math.ceil(len) + 2, th = dir / DIRS * Math.PI * 2, cos = Math.cos(th), sin = Math.sin(th);
      const inside = (x: number, y: number): number => {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, u = dx * cos + dy * sin, v = dy * cos - dx * sin;
        const w = u > 0 ? Math.sqrt(Math.max(0, hr * hr - u * u)) : hr * (1 + u / len) + (noise(u * 0.5 + fl * 5, v * 0.5) - 0.5) * 2.4;
        return u < -len || Math.abs(v) > w || u > hr ? -1 : Math.hypot(u * (u < 0 ? 0.55 : 1), v) / hr;
      };
      return paint(c * 2, c * 2, 'soul', (x, y) => {
        const e = inside(x, y);
        if (e >= 0) return e < 0.45 ? 7 : e < 0.75 ? 6 : e < 1.05 ? 5 : 4;
        return inside(x - 1, y) >= 0 || inside(x + 1, y) >= 0 || inside(x, y - 1) >= 0 || inside(x, y + 1) >= 0 ? 1 : -1;
      });
    }),
    destroy(): void { dead = true; texture.destroy(true); }
  };
}
export type Atlas = ReturnType<typeof makeAtlas>;
