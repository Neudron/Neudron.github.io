/* Texture loader and 64-direction nearest-neighbor baker for the Calamitas cast (brothers, Sepulcher, hearts, seekers).
   Every sprite is sampled at exact 1/2 (lossless 2x2 Terraria art pixel -> 1 world px) so rotated draws never shimmer or blur. */
import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import { RAMP } from './types.ts';

export const DIRS = 64;
const TAU = Math.PI * 2;

export function dirIdx(rot: number): number {
  return ((Math.round((rot / TAU) * DIRS) % DIRS) + DIRS) % DIRS;
}

export interface SheetFrames {
  tex: Texture;
  frames: Texture[];
  fw: number;
  fh: number;
  cols: number;
  rows: number;
}

export interface RotFrames {
  tex: Texture;
  /** [frame][dir] */
  dirs: Texture[][];
  cell: number;
  frames: number;
}

export interface CastTex {
  ready: boolean;
  cata: SheetFrames | null;
  cataGlow: SheetFrames | null;
  cataRim: SheetFrames | null;
  cataWhite: SheetFrames | null;
  kat: SheetFrames | null;
  katGlow: SheetFrames | null;
  katRim: SheetFrames | null;
  katWhite: SheetFrames | null;
  sepHead: RotFrames | null;
  sepHeadWhite: RotFrames | null;
  sepBody: RotFrames | null;
  sepBodyAlt: RotFrames | null;
  sepTail: RotFrames | null;
  sepArm: RotFrames | null;
  sepFore: RotFrames | null;
  sepHand: RotFrames | null;
  sepOrb: SheetFrames | null;
  heart: SheetFrames | null;
  heartWhite: SheetFrames | null;
  heartCrack: SheetFrames | null;
  seeker: SheetFrames | null;
  seekerRim: SheetFrames | null;
  seekerGlow: SheetFrames | null;
  seekerWhite: SheetFrames | null;
  px: Texture;
  ring: Texture;
  soul: Texture;
  bone: Texture;
  star: Texture;
  release(): void;
}

function mkCanvas(w: number, h: number, readFreq = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const g = readFreq ? c.getContext('2d', { willReadFrequently: true })! : c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function toTex(c: HTMLCanvasElement): Texture {
  return new Texture({ source: new CanvasSource({ resource: c, scaleMode: 'nearest', addressMode: 'clamp-to-edge' }) });
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

function getPixels(im: HTMLImageElement, sx = 0, sy = 0, sw = im.width, sh = im.height): ImageData {
  const [c, g] = mkCanvas(sw, sh, true);
  g.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
  return g.getImageData(0, 0, sw, sh);
}

/** Downsample an exact 2x2 Terraria sheet to 1x1 world px per art pixel, per cell. */
function sampleHalf(im: HTMLImageElement, cols: number, rows: number, srcFW: number, srcFH: number): { canvas: HTMLCanvasElement; data: Uint8ClampedArray; fw: number; fh: number } {
  const fw = srcFW >> 1, fh = srcFH >> 1;
  const [c, g] = mkCanvas(fw * cols, fh * rows);
  const out = g.createImageData(fw * cols, fh * rows);
  const src = getPixels(im, 0, 0, im.width, im.height);
  const sd32 = new Uint32Array(src.data.buffer), od32 = new Uint32Array(out.data.buffer);
  const sw = im.width, sh = im.height, ow = out.width;
  for (let row = 0; row < rows; row++) {
    const oy0 = row * fh, sy0 = row * srcFH;
    for (let col = 0; col < cols; col++) {
      const ox0 = col * fw, sx0 = col * srcFW;
      for (let y = 0; y < fh; y++) {
        const sy = sy0 + y * 2;
        if (sy >= sh) continue;
        const sRow = sy * sw + sx0, oRow = (oy0 + y) * ow + ox0;
        const maxX = Math.min(fw, (sw - sx0 + 1) >> 1);
        for (let x = 0; x < maxX; x++) od32[oRow + x] = sd32[sRow + x * 2];
      }
    }
  }
  g.putImageData(out, 0, 0);
  return { canvas: c, data: out.data, fw, fh };
}

function rgbOf(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

const isLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
function packRGBA(r: number, g: number, b: number, a: number): number {
  return isLE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

/** Build a 1px outer rim silhouette around opaque pixels in each cell. */
function bakeRim(src: HTMLCanvasElement, cols: number, rows: number, fw: number, fh: number, hex: number, sdIn?: Uint8ClampedArray): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const [c, g] = mkCanvas(w, h);
  const sd = sdIn || src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const out = g.createImageData(w, h);
  const od32 = new Uint32Array(out.data.buffer);
  const [r, gr, b] = rgbOf(hex);
  const col32 = packRGBA(r, gr, b, 255);
  for (let row = 0; row < rows; row++) {
    const y0 = row * fh, y1 = y0 + fh;
    for (let col = 0; col < cols; col++) {
      const x0 = col * fw, x1 = x0 + fw;
      for (let y = y0; y < y1; y++) {
        const rowOff = y * w, upOff = rowOff - w, dnOff = rowOff + w;
        const hasUp = y > y0, hasDn = y + 1 < y1;
        for (let x = x0; x < x1; x++) {
          const p = rowOff + x;
          if (sd[(p << 2) + 3] > 20) continue;
          if ((x > x0 && sd[((p - 1) << 2) + 3] > 20) ||
              (x + 1 < x1 && sd[((p + 1) << 2) + 3] > 20) ||
              (hasUp && sd[((upOff + x) << 2) + 3] > 20) ||
              (hasDn && sd[((dnOff + x) << 2) + 3] > 20)) {
            od32[p] = col32;
          }
        }
      }
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

/** Solid flat silhouette of all opaque pixels in the sheet. */
function bakeSolid(src: HTMLCanvasElement, hex: number, sdIn?: Uint8ClampedArray): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const [c, g] = mkCanvas(w, h);
  const sd = sdIn || src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const out = g.createImageData(w, h);
  const od32 = new Uint32Array(out.data.buffer);
  const [r, gr, b] = rgbOf(hex);
  const rgbBase = isLE ? ((b << 16) | (g_or(gr) << 8) | r) : ((r << 24) | (gr << 16) | (b << 8));
  for (let p = 0, i = 3, n = sd.length; i < n; p++, i += 4) {
    const a = sd[i];
    if (a > 20) od32[p] = (isLE ? ((a << 24) | rgbBase) : (rgbBase | a)) >>> 0;
  }
  g.putImageData(out, 0, 0);
  return c;
}
function g_or(v: number): number { return v; }

/** Bake a fissure crack overlay onto the heart sheet frames. */
function bakeHeartCracks(src: HTMLCanvasElement, frames: number, fw: number, fh: number, sdIn?: Uint8ClampedArray): HTMLCanvasElement {
  const [c, g] = mkCanvas(src.width, src.height);
  const sd = sdIn || src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data;
  const w = src.width;
  g.fillStyle = `#${RAMP.blood[7].toString(16).padStart(6, '0')}`;
  const dark = `#${RAMP.blood[0].toString(16).padStart(6, '0')}`;
  const pts: [number, number][] = [
    [0, -6], [1, -4], [-1, -2], [2, 0], [0, 3], [-2, 5],
    [1, -4], [4, -3], [5, -1],
    [-1, -2], [-4, -1], [-5, 1]
  ];
  for (let fr = 0; fr < frames; fr++) {
    const cx = fw >> 1, cy = fr * fh + (fh >> 1);
    for (const [dx, dy] of pts) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < w && y < src.height && sd[(y * w + x) * 4 + 3] > 20) {
        g.fillStyle = dark;
        g.fillRect(x, y, 1, 1);
        if (dx === 0 || dx === 2 || dx === -1) {
          g.fillStyle = `#${RAMP.ember[7].toString(16).padStart(6, '0')}`;
          if (x + 1 < w && sd[(y * w + x + 1) * 4 + 3] > 20) g.fillRect(x + 1, y, 1, 1);
        }
      }
    }
  }
  return c;
}

function sliceSheet(c: HTMLCanvasElement, cols: number, rows: number, fw: number, fh: number, colMajor = false): SheetFrames {
  const tex = toTex(c);
  const frames: Texture[] = [];
  if (colMajor) {
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        frames.push(new Texture({ source: tex.source, frame: new Rectangle(col * fw, row * fh, fw, fh) }));
      }
    }
  } else {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        frames.push(new Texture({ source: tex.source, frame: new Rectangle(col * fw, row * fh, fw, fh) }));
      }
    }
  }
  return { tex, frames, fw, fh, cols, rows };
}

/** Nearest-neighbor inverse-rotation baker: DIRS angles per frame into one atlas texture. */
function bakeRot(src: HTMLCanvasElement, frames: number, fw: number, fh: number, pad = 2, solidHex?: number, sdIn?: Uint8ClampedArray): RotFrames {
  const cell = Math.ceil(Math.hypot(fw, fh)) + pad * 2;
  const evenCell = cell + (cell & 1);
  const half = evenCell / 2;
  const [c, g] = mkCanvas(evenCell * DIRS, evenCell * frames);
  const sd = sdIn || src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data;
  const sd32 = new Uint32Array(sd.buffer, sd.byteOffset, sd.byteLength >> 2);
  const out = g.createImageData(evenCell * DIRS, evenCell * frames);
  const od = out.data, od32 = new Uint32Array(out.data.buffer), ow = out.width, sw = src.width;
  const scx = fw / 2, scy = fh / 2;
  const tint = solidHex !== undefined ? rgbOf(solidHex) : null;

  for (let fr = 0; fr < frames; fr++) {
    const sy0 = fr * fh;
    const oy0 = fr * evenCell;
    for (let d = 0; d < DIRS; d++) {
      const ang = -(d / DIRS) * TAU;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const ox0 = d * evenCell;
      for (let y = 0; y < evenCell; y++) {
        const dy = y + 0.5 - half;
        const baseSx = (0.5 - half) * ca - dy * sa + scx;
        const baseSy = (0.5 - half) * sa + dy * ca + scy;
        const oRow = (oy0 + y) * ow + ox0;
        let sxF = baseSx, syF = baseSy;
        for (let x = 0; x < evenCell; x++, sxF += ca, syF += sa) {
          const sx = Math.floor(sxF);
          const sy = Math.floor(syF);
          if (sx < 0 || sy < 0 || sx >= fw || sy >= fh) continue;
          const siP = (sy0 + sy) * sw + sx;
          const si = siP << 2;
          const a = sd[si + 3];
          if (a <= 20) continue;
          if (tint) {
            const oi = (oRow + x) << 2;
            od[oi] = tint[0]; od[oi + 1] = tint[1]; od[oi + 2] = tint[2]; od[oi + 3] = a;
          } else {
            od32[oRow + x] = sd32[siP];
          }
        }
      }
    }
  }
  g.putImageData(out, 0, 0);
  const tex = toTex(c);
  const dirs: Texture[][] = [];
  for (let fr = 0; fr < frames; fr++) {
    const row: Texture[] = [];
    for (let d = 0; d < DIRS; d++) {
      row.push(new Texture({ source: tex.source, frame: new Rectangle(d * evenCell, fr * evenCell, evenCell, evenCell) }));
    }
    dirs.push(row);
  }
  return { tex, dirs, cell: evenCell, frames };
}

function imgToCanvas(im: HTMLImageElement): HTMLCanvasElement {
  const [c, g] = mkCanvas(im.width, im.height, true);
  g.drawImage(im, 0, 0);
  return c;
}

function makeTiny(): { px: Texture; ring: Texture; soul: Texture; bone: Texture; star: Texture } {
  const [pc, pg] = mkCanvas(2, 2);
  pg.fillStyle = '#fff'; pg.fillRect(0, 0, 2, 2);

  /* crisp 32x32 1px circle ring (zero blocky upscaling) */
  const [rc, rg] = mkCanvas(32, 32);
  rg.fillStyle = '#fff';
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      if (d >= 13.6 && d <= 15.1) rg.fillRect(x, y, 1, 1);
    }
  }

  /* crisp cross-star glint for seeker eye charge / fist charge / jaw fire */
  const [stc, stg] = mkCanvas(15, 15);
  stg.fillStyle = '#fff';
  stg.fillRect(7, 1, 1, 13);
  stg.fillRect(1, 7, 13, 1);
  stg.fillRect(6, 6, 3, 3);
  stg.fillStyle = '#FFE9D6';
  stg.fillRect(5, 5, 1, 1); stg.fillRect(9, 5, 1, 1);
  stg.fillRect(5, 9, 1, 1); stg.fillRect(9, 9, 1, 1);

  /* small lost-soul skull/wisp rising when a seeker dies */
  const [sc, sg] = mkCanvas(9, 13);
  const wisp = [
    '..#####..',
    '.#######.',
    '###.#.###',
    '###.#.###',
    '#########',
    '.###.###.',
    '..#####..',
    '..#.#.#..',
    '...#.#...',
    '...#.#...',
    '....#....',
    '....#....',
    '.........'
  ];
  for (let y = 0; y < wisp.length; y++) {
    for (let x = 0; x < wisp[y].length; x++) {
      if (wisp[y][x] === '#') {
        sg.fillStyle = y < 4 ? '#FFFFFF' : y < 7 ? '#FFE9D6' : '#FF7AA0';
        sg.fillRect(x, y, 1, 1);
      }
    }
  }

  /* bone chip for Sepulcher death */
  const [bc, bg] = mkCanvas(5, 3);
  bg.fillStyle = '#FFE9D6'; bg.fillRect(1, 1, 3, 1);
  bg.fillStyle = '#FFFFFF'; bg.fillRect(0, 0, 1, 3); bg.fillRect(4, 0, 1, 3);

  return { px: toTex(pc), ring: toTex(rc), soul: toTex(sc), bone: toTex(bc), star: toTex(stc) };
}

export function createCastTex(): CastTex {
  const tiny = makeTiny();
  const out: CastTex = {
    ready: false,
    cata: null, cataGlow: null, cataRim: null, cataWhite: null,
    kat: null, katGlow: null, katRim: null, katWhite: null,
    sepHead: null, sepHeadWhite: null, sepBody: null, sepBodyAlt: null, sepTail: null,
    sepArm: null, sepFore: null, sepHand: null, sepOrb: null,
    heart: null, heartWhite: null, heartCrack: null,
    seeker: null, seekerRim: null, seekerGlow: null, seekerWhite: null,
    px: tiny.px, ring: tiny.ring, soul: tiny.soul, bone: tiny.bone, star: tiny.star,
    release() {
      const sheets = [out.cata, out.cataGlow, out.cataRim, out.cataWhite, out.kat, out.katGlow, out.katRim, out.katWhite, out.sepOrb, out.heart, out.heartWhite, out.heartCrack, out.seeker, out.seekerRim, out.seekerGlow, out.seekerWhite];
      for (const s of sheets) { if (!s) continue; for (const fr of s.frames) fr.destroy(false); s.tex.destroy(true); }
      const rots = [out.sepHead, out.sepHeadWhite, out.sepBody, out.sepBodyAlt, out.sepTail, out.sepArm, out.sepFore, out.sepHand];
      for (const r of rots) { if (!r) continue; for (const row of r.dirs) for (const t of row) t.destroy(false); r.tex.destroy(true); }
      out.px.destroy(true); out.ring.destroy(true); out.soul.destroy(true); out.bone.destroy(true); out.star.destroy(true);
    }
  };

  let alive = true, rafId = 0;
  const oldRel = out.release.bind(out);
  out.release = () => { alive = false; if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } oldRel(); };

  void Promise.all([
    loadImg('img/act4/calamity/SupremeCataclysm.png'),
    loadImg('img/act4/calamity/SupremeCataclysmGlow.png'),
    loadImg('img/act4/calamity/SupremeCatastrophe.png'),
    loadImg('img/act4/calamity/SupremeCatastropheGlow.png'),
    loadImg('img/act4/scal/SepulcherHead.png'),
    loadImg('img/act4/scal/SepulcherBody.png'),
    loadImg('img/act4/scal/SepulcherBodyAlt.png'),
    loadImg('img/act4/scal/SepulcherBodyEnergyBall.png'),
    loadImg('img/act4/scal/SepulcherTail.png'),
    loadImg('img/act4/scal/SepulcherArm.png'),
    loadImg('img/act4/scal/SepulcherForearm.png'),
    loadImg('img/act4/scal/SepulcherHand.png'),
    loadImg('img/act4/calamity/BrimstoneHeart.png'),
    loadImg('img/act4/calamity/SoulSeekerSupreme.png'),
    loadImg('img/act4/calamity/SoulSeekerSupremeGlow.png')
  ]).then(([imC, imCG, imK, imKG, imSH, imSB, imSBA, imSO, imST, imSA, imSF, imSHd, imH, imSk, imSkG]) => {
    if (!alive) return;
    /* Time-slice the 15 sheet bakes across rAF frames (<=4 ms/frame) so opening the fight never hits a ~1s stall. */
    const jobs: (() => void)[] = [];
    if (imH) jobs.push(() => {
      const s = sampleHalf(imH, 1, 6, 44, 61);
      out.heart = sliceSheet(s.canvas, 1, 6, s.fw, s.fh);
      out.heartWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 1, 6, s.fw, s.fh);
      out.heartCrack = sliceSheet(bakeHeartCracks(s.canvas, 6, s.fw, s.fh, s.data), 1, 6, s.fw, s.fh);
    });
    if (imSH) jobs.push(() => {
      const c = imgToCanvas(imSH);
      const sd = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
      out.sepHead = bakeRot(c, 1, c.width, c.height, 2, undefined, sd);
      out.sepHeadWhite = bakeRot(c, 1, c.width, c.height, 2, RAMP.blood[7], sd);
    });
    if (imSB) jobs.push(() => { const c = imgToCanvas(imSB); out.sepBody = bakeRot(c, 1, c.width, c.height, 1); });
    if (imSBA) jobs.push(() => { const c = imgToCanvas(imSBA); out.sepBodyAlt = bakeRot(c, 1, c.width, c.height, 1); });
    if (imST) jobs.push(() => { const c = imgToCanvas(imST); out.sepTail = bakeRot(c, 1, c.width, c.height, 1); });
    if (imSA) jobs.push(() => { const c = imgToCanvas(imSA); out.sepArm = bakeRot(c, 1, c.width, c.height, 1); });
    if (imSF) jobs.push(() => { const c = imgToCanvas(imSF); out.sepFore = bakeRot(c, 1, c.width, c.height, 1); });
    if (imSHd) jobs.push(() => { const c = imgToCanvas(imSHd); out.sepHand = bakeRot(c, 1, c.width, c.height, 1); });
    if (imSO) jobs.push(() => { const c = imgToCanvas(imSO); out.sepOrb = sliceSheet(c, 1, 5, c.width, (c.height / 5) | 0); });
    if (imSk) jobs.push(() => {
      const s = sampleHalf(imSk, 1, 6, 96, 130);
      out.seeker = sliceSheet(s.canvas, 1, 6, s.fw, s.fh);
      out.seekerRim = sliceSheet(bakeRim(s.canvas, 1, 6, s.fw, s.fh, RAMP.blood[4], s.data), 1, 6, s.fw, s.fh);
      out.seekerWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 1, 6, s.fw, s.fh);
    });
    if (imSkG) jobs.push(() => { const s = sampleHalf(imSkG, 1, 6, 96, 130); out.seekerGlow = sliceSheet(s.canvas, 1, 6, s.fw, s.fh); });
    if (imC) jobs.push(() => {
      const s = sampleHalf(imC, 3, 9, 212, 208);
      out.cata = sliceSheet(s.canvas, 3, 9, s.fw, s.fh, true);
      out.cataRim = sliceSheet(bakeRim(s.canvas, 3, 9, s.fw, s.fh, RAMP.ember[5], s.data), 3, 9, s.fw, s.fh, true);
      out.cataWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 3, 9, s.fw, s.fh, true);
    });
    if (imCG) jobs.push(() => { const s = sampleHalf(imCG, 3, 9, 212, 208); out.cataGlow = sliceSheet(s.canvas, 3, 9, s.fw, s.fh, true); });
    if (imK) jobs.push(() => {
      const s = sampleHalf(imK, 2, 8, 400, 230);
      out.kat = sliceSheet(s.canvas, 2, 8, s.fw, s.fh, true);
      out.katRim = sliceSheet(bakeRim(s.canvas, 2, 8, s.fw, s.fh, RAMP.shade[5], s.data), 2, 8, s.fw, s.fh, true);
      out.katWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 2, 8, s.fw, s.fh, true);
    });
    if (imKG) jobs.push(() => { const s = sampleHalf(imKG, 2, 8, 400, 230); out.katGlow = sliceSheet(s.canvas, 2, 8, s.fw, s.fh, true); });

    let ji = 0;
    const pump = () => {
      rafId = 0;
      if (!alive) return;
      const until = performance.now() + 4;
      while (ji < jobs.length) {
        jobs[ji++]();
        if (performance.now() >= until) break;
      }
      if (ji < jobs.length) rafId = requestAnimationFrame(pump);
      else out.ready = true;
    };
    pump();
  });

  return out;
}
