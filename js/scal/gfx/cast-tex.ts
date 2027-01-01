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

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const g = c.getContext('2d')!;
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
  const [c, g] = mkCanvas(sw, sh);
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

/** Build a 1px outer rim silhouette around opaque pixels in each cell. */
function bakeRim(src: HTMLCanvasElement, cols: number, rows: number, fw: number, fh: number, hex: number, sdIn?: Uint8ClampedArray): HTMLCanvasElement {
  const [c, g] = mkCanvas(src.width, src.height);
  const sd = sdIn || src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data;
  const out = g.createImageData(src.width, src.height);
  const od = out.data, w = src.width;
  const [r, gr, b] = rgbOf(hex);
  const solid = (x: number, y: number, x0: number, y0: number) =>
    x >= x0 && y >= y0 && x < x0 + fw && y < y0 + fh && sd[(y * w + x) * 4 + 3] > 20;
  for (let row = 0; row < rows; row++) {
    const y0 = row * fh;
    for (let col = 0; col < cols; col++) {
      const x0 = col * fw;
      for (let y = y0; y < y0 + fh; y++) {
        for (let x = x0; x < x0 + fw; x++) {
          if (solid(x, y, x0, y0)) continue;
          if (solid(x - 1, y, x0, y0) || solid(x + 1, y, x0, y0) || solid(x, y - 1, x0, y0) || solid(x, y + 1, x0, y0)) {
            const i = (y * w + x) * 4;
            od[i] = r; od[i + 1] = gr; od[i + 2] = b; od[i + 3] = 255;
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
  const [c, g] = mkCanvas(src.width, src.height);
  const sd = sdIn || src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data;
  const out = g.createImageData(src.width, src.height);
  const od = out.data;
  const [r, gr, b] = rgbOf(hex);
  for (let i = 0; i < sd.length; i += 4) {
    if (sd[i + 3] > 20) {
      od[i] = r; od[i + 1] = gr; od[i + 2] = b; od[i + 3] = sd[i + 3];
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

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
  const [c, g] = mkCanvas(im.width, im.height);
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

  let alive = true;
  const oldRel = out.release.bind(out);
  out.release = () => { alive = false; oldRel(); };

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
    if (imC) {
      const s = sampleHalf(imC, 3, 9, 212, 208);
      out.cata = sliceSheet(s.canvas, 3, 9, s.fw, s.fh, true);
      out.cataRim = sliceSheet(bakeRim(s.canvas, 3, 9, s.fw, s.fh, RAMP.ember[5], s.data), 3, 9, s.fw, s.fh, true);
      out.cataWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 3, 9, s.fw, s.fh, true);
    }
    if (imCG) {
      const s = sampleHalf(imCG, 3, 9, 212, 208);
      out.cataGlow = sliceSheet(s.canvas, 3, 9, s.fw, s.fh, true);
    }
    if (imK) {
      const s = sampleHalf(imK, 2, 8, 400, 230);
      out.kat = sliceSheet(s.canvas, 2, 8, s.fw, s.fh, true);
      out.katRim = sliceSheet(bakeRim(s.canvas, 2, 8, s.fw, s.fh, RAMP.shade[5], s.data), 2, 8, s.fw, s.fh, true);
      out.katWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 2, 8, s.fw, s.fh, true);
    }
    if (imKG) {
      const s = sampleHalf(imKG, 2, 8, 400, 230);
      out.katGlow = sliceSheet(s.canvas, 2, 8, s.fw, s.fh, true);
    }
    if (imSH) {
      const c = imgToCanvas(imSH);
      const sd = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      out.sepHead = bakeRot(c, 1, c.width, c.height, 2, undefined, sd);
      out.sepHeadWhite = bakeRot(c, 1, c.width, c.height, 2, RAMP.blood[7], sd);
    }
    if (imSB) {
      const c = imgToCanvas(imSB);
      out.sepBody = bakeRot(c, 1, c.width, c.height, 1);
    }
    if (imSBA) {
      const c = imgToCanvas(imSBA);
      out.sepBodyAlt = bakeRot(c, 1, c.width, c.height, 1);
    }
    if (imST) {
      const c = imgToCanvas(imST);
      out.sepTail = bakeRot(c, 1, c.width, c.height, 1);
    }
    if (imSA) {
      const c = imgToCanvas(imSA);
      out.sepArm = bakeRot(c, 1, c.width, c.height, 1);
    }
    if (imSF) {
      const c = imgToCanvas(imSF);
      out.sepFore = bakeRot(c, 1, c.width, c.height, 1);
    }
    if (imSHd) {
      const c = imgToCanvas(imSHd);
      out.sepHand = bakeRot(c, 1, c.width, c.height, 1);
    }
    if (imSO) {
      const c = imgToCanvas(imSO);
      out.sepOrb = sliceSheet(c, 1, 5, c.width, (c.height / 5) | 0);
    }
    if (imH) {
      /* BrimstoneHeart is 44x370 = 6 frames of 44x61 with 4 leftover px at bottom; sample per-frame at exact 1/2. */
      const s = sampleHalf(imH, 1, 6, 44, 61);
      out.heart = sliceSheet(s.canvas, 1, 6, s.fw, s.fh);
      out.heartWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 1, 6, s.fw, s.fh);
      out.heartCrack = sliceSheet(bakeHeartCracks(s.canvas, 6, s.fw, s.fh, s.data), 1, 6, s.fw, s.fh);
    }
    if (imSk) {
      const s = sampleHalf(imSk, 1, 6, 96, 130);
      out.seeker = sliceSheet(s.canvas, 1, 6, s.fw, s.fh);
      out.seekerRim = sliceSheet(bakeRim(s.canvas, 1, 6, s.fw, s.fh, RAMP.blood[4], s.data), 1, 6, s.fw, s.fh);
      out.seekerWhite = sliceSheet(bakeSolid(s.canvas, RAMP.blood[7], s.data), 1, 6, s.fw, s.fh);
    }
    if (imSkG) {
      const s = sampleHalf(imSkG, 1, 6, 96, 130);
      out.seekerGlow = sliceSheet(s.canvas, 1, 6, s.fw, s.fh);
    }
    out.ready = true;
  });

  return out;
}
