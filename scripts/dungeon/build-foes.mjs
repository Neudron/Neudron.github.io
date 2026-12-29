/* Recreates all 9 dungeon enemy sheets in img/act4/church/*.png from the original Terraria dungeon sprites
   using codixel/core/pixel.js at a unified 2x pixel density (1 art px = 2 world px, matching the hero & NPCs).
     node scripts/dungeon/build-foes.mjs
     node scripts/dungeon/build-foes.mjs --only skull,bones
   Every frame is built on the true half-res art grid (fw/2 x fh/2), cleaned, outlined at 1 art px,
   given front/back rim + unlit glow columns, and nearest-neighbor upscaled 2x into the exact fw x fh sheet. */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const P = createRequire(import.meta.url)(process.env.CODIXEL || process.env.HOME + '/git/tools/codixel/core/pixel.js');
const ROOT = path.resolve(import.meta.dirname, '../..');
const TERR = ROOT + '/img/act4/terraria/';
const OUT = ROOT + '/img/act4/church/';
const { PI, sin, cos, abs, min, max, round, floor } = Math;

/* ── unified dungeon palette (cool violet-black ink, cohesive church ramps) ─ */
const INK = 0x07050c;
const ramp = (s) => s.split(' ').map((h) => parseInt(h, 16));
const BONE = ramp('2c2138 564859 87766f b6a58d dccdae f6ecd0');
const ASH = ramp('15101c 2b2132 493a4b 6b586a 917c88 bba8ac');
const NIGHT = ramp('0b0814 141022 1f1932 2e2546 43375e 5f5080');
const WINE = ramp('17081a 2d0e24 4a1730 6d2540 933c50 bd6a68');
const BRONZE = ramp('1b1722 363029 5a4f3c 847350 b39c68 dec88e');
const VERD = ramp('16201f 24362f 38544a 54786a 7a9f8b a5c4ab');
const IRON = ramp('12101e 272338 423d56 666180 9691ac c9c5d4');
const SLATE = ramp('14192a 222c44 334566 4b648b 728cb4 a6bcd9'); /* church oxidized slate-blue steel for Blue Armored Bones */
const WAX = ramp('43333c 77645a a8957a cdbc9a e9dcbe fbf4de');
const WOOD = ramp('150f1a 2a1d28 463038 64474a 86645c a88874');
const EMBER = ramp('5c1c22 a03a28 dc7238 f8b660 fff0c4');
/* kept for buildSexton/buildMaul/buildArmour compatibility */
const BLUE = SLATE;
const VIOLET = NIGHT;
const MAGENTA = WINE;
const GOLD = BRONZE;
const SHADE = NIGHT;
const EYE = EMBER[2];
const EYE_HI = EMBER[4];
const SOUL = WAX[4];
const SOUL_HI = WAX[5];
const PURPLE_GLOW = WINE[5];

/* ── half-res art buffer helpers ──────────────────────────────────────── */
class Art {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.c = new Int32Array(w * h).fill(-1);
    this.g = new Uint8Array(w * h);
  }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.c[y * this.w + x]; }
  put(x, y, c, glow = 0) {
    x = round(x); y = round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c[y * this.w + x] = c;
    this.g[y * this.w + x] = glow ? 1 : 0;
  }
  clr(x, y) {
    x = round(x); y = round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c[y * this.w + x] = -1;
    this.g[y * this.w + x] = 0;
  }
  clone() {
    const a = new Art(this.w, this.h);
    a.c.set(this.c); a.g.set(this.g);
    return a;
  }
  /* blit another Art onto this one at (ox, oy) with optional horizontal flip, rotation, and tint/glow map */
  blit(src, ox, oy, { flip = false, rot = 0, map = null, skipInk = false } = {}) {
    if (!rot) {
      for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
        const sx = flip ? src.w - 1 - x : x;
        const c = src.c[y * src.w + sx];
        if (c < 0 || (skipInk && c === INK)) continue;
        let g = src.g[y * src.w + sx], nc = c;
        if (map) {
          const r = map(c, sx, y, g);
          if (r === null || r === undefined) continue;
          if (typeof r === 'number') nc = r;
          else { nc = r.c; g = r.g ? 1 : 0; }
        }
        this.put(ox + x, oy + y, nc, g);
      }
      return this;
    }
    const cx = src.w / 2, cy = src.h / 2, co = cos(rot), si = sin(rot);
    const rad = Math.ceil(Math.hypot(cx, cy)) + 1;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const rx = dx * co + dy * si + cx, ry = -dx * si + dy * co + cy;
      let sx = floor(rx), sy = floor(ry);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      if (flip) sx = src.w - 1 - sx;
      const c = src.c[sy * src.w + sx];
      if (c < 0 || (skipInk && c === INK)) continue;
      let g = src.g[sy * src.w + sx], nc = c;
      if (map) {
        const r = map(c, sx, sy, g);
        if (r === null || r === undefined) continue;
        if (typeof r === 'number') nc = r;
        else { nc = r.c; g = r.g ? 1 : 0; }
      }
      this.put(ox + cx + dx, oy + cy + dy, nc, g);
    }
    return this;
  }
  /* add 1 art-px ink outline around non-ink pixels (avoids doubling existing baked outlines) */
  outline(col = INK) {
    const out = this.clone();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.at(x, y) >= 0) continue;
      const n1 = this.at(x - 1, y), n2 = this.at(x + 1, y), n3 = this.at(x, y - 1), n4 = this.at(x, y + 1);
      if ((n1 >= 0 && n1 !== INK) || (n2 >= 0 && n2 !== INK) || (n3 >= 0 && n3 !== INK) || (n4 >= 0 && n4 !== INK)) {
        out.put(x, y, col, 0);
      }
    }
    this.c = out.c; this.g = out.g;
    return this;
  }
  /* remove isolated 1px non-glow specks */
  clean() {
    const out = this.clone();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.at(x, y);
      if (c < 0 || this.g[y * this.w + x]) continue;
      let n = 0;
      if (this.at(x - 1, y) >= 0) n++; if (this.at(x + 1, y) >= 0) n++;
      if (this.at(x, y - 1) >= 0) n++; if (this.at(x, y + 1) >= 0) n++;
      if (n === 0) out.clr(x, y);
    }
    this.c = out.c; this.g = out.g;
    return this;
  }
  /* lamp-side rim pixels (side = 1 front/right, -1 back/left) */
  rim(side) {
    const m = new Uint8Array(this.w * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.at(x, y);
      if (c < 0 || c === INK) continue;
      if (this.at(x + side, y) === INK && this.at(x + side * 2, y) < 0) m[y * this.w + x] = 1;
    }
    const out = new Uint8Array(this.w * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!m[y * this.w + x]) continue;
      if ((y > 0 && m[(y - 1) * this.w + x]) || (y + 1 < this.h && m[(y + 1) * this.w + x])) out[y * this.w + x] = 1;
    }
    return out;
  }
}

/* ── load original Terraria sprite at true 1x art resolution (half of 2x baked PNG) ── */
const sheetCache = new Map();
function loadTerr(file, fw, fh, frameIdx, { flip = false, remap = null } = {}) {
  let buf = sheetCache.get(file);
  if (!buf) { buf = P.load(TERR + file); sheetCache.set(file, buf); }
  const aw = fw >> 1, ah = fh >> 1;
  const art = new Art(aw, ah);
  const yOff = frameIdx * fh;
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
    /* Terraria sprites have occasional 1px offsets/details (eyes, teeth, horns):
       sample all 4 sub-pixels in the 2x2 cell and pick the feature pixel cleanly
       (glowing red eye > majority opaque body > highest-contrast pixel). */
    const px = x * 2, py = yOff + y * 2;
    const samples = [];
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const col = buf.get(px + dx, py + dy);
      if ((col >>> 24) >= 128) samples.push([col & 255, (col >>> 8) & 255, (col >>> 16) & 255]);
    }
    if (samples.length < 2) {
      /* keep thin 1px feature if it's a red eye or bright bone tip */
      const eyeHit = samples.find(([r, g, b]) => isRedEye(r, g, b));
      if (!eyeHit) continue;
    }
    let chosen = samples.find(([r, g, b]) => isRedEye(r, g, b));
    if (!chosen) {
      /* average opaque sub-pixels when mostly solid, avoiding black-outline washout */
      const nonDark = samples.filter(([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) > 32);
      const pool = nonDark.length >= 2 ? nonDark : samples;
      let sr = 0, sg = 0, sb = 0;
      for (const [r, g, b] of pool) { sr += r; sg += g; sb += b; }
      chosen = [round(sr / pool.length), round(sg / pool.length), round(sb / pool.length)];
    }
    const [r, g, b] = chosen;
    const dx = flip ? aw - 1 - x : x;
    const res = remap ? remap(r, g, b, dx, y) : ((r << 16) | (g << 8) | b);
    if (res === null || res === undefined) continue;
    if (typeof res === 'number') art.put(dx, y, res, 0);
    else art.put(dx, y, res.c, res.g ? 1 : 0);
  }
  return art;
}

/* tone helper: map RGB luminance into a 6-step ramp */
function pickStep(r, g, b, pal, bias = 0) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.14) return INK;
  const i = max(0, min(pal.length - 1, floor(((lum - 0.14) / 0.86) * pal.length * 0.999) + bias));
  return pal[i];
}
const isRedEye = (r, g, b) => r > 140 && r > g * 1.65 && r > b * 1.65;

/* codixel post-process at half resolution: cleanup -> optional smoothEdge -> rimLight -> outline
   while strictly preserving intentional glow pixels and exact (aw x ah) frame bounds. */
const rgb2rgba = (c) => P.rgb((c >>> 16) & 255, (c >>> 8) & 255, c & 255);
const rgba2rgb = (v) => ((v & 255) << 16) | (v & 0xff00) | ((v >>> 16) & 255);
function finishArt(art, { rimRamp = null, smooth = false, skipOutline = false } = {}) {
  const aw = art.w, ah = art.h;
  const iw = aw - 2, ih = ah - 2;
  const inner = new P.Buf(iw, ih);
  const glowMask = new Uint8Array(iw * ih);
  const inkMask = new Uint8Array(iw * ih);
  for (let y = 1; y < ah - 1; y++) for (let x = 1; x < aw - 1; x++) {
    const c = art.at(x, y);
    if (c < 0) continue;
    const j = (y - 1) * iw + (x - 1);
    if (c === INK) { inkMask[j] = 1; continue; }
    inner.px[j] = rgb2rgba(c);
    glowMask[j] = art.g[y * aw + x];
  }
  let b = P.cleanup(inner, { tol: 20, keepLone: true });
  if (smooth) b = P.smoothEdge(b, { fill: true });
  if (rimRamp && rimRamp.length) {
    const palRgba = rimRamp.map(rgb2rgba);
    const allowed = new Set(palRgba);
    const lit = P.rimLight(b, palRgba, { dir: [1, -1], steps: 1 });
    for (let i = 0; i < lit.px.length; i++) {
      if (glowMask[i] && inner.px[i] >>> 24) lit.px[i] = inner.px[i];
      else if ((lit.px[i] >>> 24) && !allowed.has(lit.px[i])) lit.px[i] = b.px[i];
    }
    b = lit;
  }
  /* restore internal ink features (eye sockets, teeth gaps) and glow pixels */
  for (let i = 0; i < inner.px.length; i++) {
    if (inkMask[i]) b.px[i] = rgb2rgba(INK);
    else if (glowMask[i] && inner.px[i] >>> 24) b.px[i] = inner.px[i];
  }
  const done = skipOutline ? (() => {
    const o = new P.Buf(aw, ah);
    for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) o.px[(y + 1) * aw + (x + 1)] = b.px[y * iw + x];
    return o;
  })() : P.outline(b, rgb2rgba(INK));
  const out = new Art(aw, ah);
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
    const v = done.px[y * aw + x];
    if (!(v >>> 24)) continue;
    const isGlow = x > 0 && x < aw - 1 && y > 0 && y < ah - 1 ? glowMask[(y - 1) * iw + (x - 1)] : 0;
    out.put(x, y, rgba2rgb(v), isGlow);
  }
  return out;
}

/* integer pixel line helper */
function drawLine(art, x0, y0, x1, y1, col, glow = 0) {
  let ix = round(x0), iy = round(y0), ex = round(x1), ey = round(y1);
  const dx = abs(ex - ix), dy = -abs(ey - iy), sx = ix < ex ? 1 : -1, sy = iy < ey ? 1 : -1;
  let err = dx + dy;
  for (let g = 0; g < 120; g++) {
    art.put(ix, iy, col, glow);
    if (ix === ex && iy === ey) break;
    const e2 = err * 2;
    if (e2 >= dy) { err += dy; ix += sx; }
    if (e2 <= dx) { err += dx; iy += sy; }
  }
}

/* draw a small hand-pixelled ASCII stamp onto an Art buffer */
function stampArt(art, ox, oy, rows, pal, glowChars = '') {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = pal[ch];
      if (col === undefined) continue;
      art.put(ox + x, oy + y, col, glowChars.includes(ch) ? 1 : 0);
    }
  }
}

/* ── 1. SKULL (u) — Cursed Skull (NPC_34, 14x15 art -> 32x28 art -> 64x56 world) ── */
function buildSkull() {
  const aw = 32, ah = 28;
  const remapSkull = (r, g, b) => {
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.15) return INK;
    return pickStep(r, g, b, BONE);
  };
  const base = loadTerr('NPC_34.png', 28, 30, 0, { flip: false, remap: remapSkull });
  const frames = [];
  const place = (dy, dx, jawDrop, eyeGlow, flame, rot = 0, crack = false) => {
    const f = new Art(aw, ah);
    const ox = 9 + dx, oy = 6 + dy;
    /* draw cranium (rows 0..10) and optionally dropped jaw (rows 11..14) */
    const sk = new Art(base.w, base.h + jawDrop);
    for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) {
      const c = base.at(x, y);
      if (c < 0) continue;
      const ty = y >= 11 ? y + jawDrop : y;
      sk.put(x, ty, c, 0);
    }
    if (jawDrop > 0) {
      /* dark mouth interior + bone teeth */
      for (let y = 10; y < 11 + jawDrop; y++) for (let x = 5; x <= 11; x++) if (sk.at(x, y) < 0) sk.put(x, y, INK);
      sk.put(6, 10, BONE[5]); sk.put(8, 10, BONE[4]); sk.put(10, 10, BONE[5]);
      sk.put(7, 11 + jawDrop - 1, BONE[4]); sk.put(9, 11 + jawDrop - 1, BONE[5]);
    }
    /* keep socket dark around glowing ember iris */
    sk.put(8, 6, INK); sk.put(9, 6, INK); sk.put(10, 6, INK);
    sk.put(8, 7, INK); sk.put(9, 7, eyeGlow ? EMBER[4] : EMBER[3], 1); sk.put(10, 7, eyeGlow ? EMBER[3] : EMBER[2], 1);
    if (eyeGlow) { sk.put(9, 8, EMBER[2], 1); sk.put(8, 7, EMBER[3], 1); }
    if (crack) { sk.put(5, 2, INK); sk.put(6, 3, INK); sk.put(5, 4, INK); sk.put(6, 5, INK); }
    /* trailing cursed bone-and-violet aura wisps behind skull */
    if (flame >= 0) {
      const wCol = flame >= 2 ? WINE[4] : NIGHT[5];
      const wDim = flame >= 2 ? WINE[3] : NIGHT[4];
      const j = flame & 1;
      f.put(ox - 1, oy + 4 + j, wCol); f.put(ox - 2, oy + 5 + j, wDim);
      f.put(ox - 3, oy + 6 - j, flame >= 2 ? EMBER[2] : wCol, flame >= 2 ? 1 : 0);
      f.put(ox - 1, oy + 8 - j, wCol); f.put(ox - 2, oy + 9, wDim);
      f.put(ox - 1, oy + 11 + j, wDim);
    }
    f.blit(sk, ox, oy, { rot });
    return finishArt(f, { rimRamp: BONE });
  };
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(place([0, -1, 0, 1][i], 0, i & 1, false, i & 1));
  /* warn (3): pulls back, jaw opens snapping, ember eyes flare */
  frames.push(place(-1, -1, 1, true, 1));
  frames.push(place(-1, -2, 2, true, 2));
  frames.push(place(-2, -2, 2, true, 2));
  /* hit (3): lunges forward biting with hard-edged wine/bone wake */
  for (let i = 0; i < 3; i++) {
    const f = new Art(aw, ah);
    /* stepped speed wake */
    for (let y = 10; y <= 16; y += 3) {
      drawLine(f, 4 + i, y, 10, y, y === 13 ? WINE[4] : WINE[3]);
    }
    const baseF = place(0, [3, 4, 2][i], [2, 1, 0][i], true, 2, [0.1, 0.05, 0][i]);
    f.blit(baseF, 0, 0);
    frames.push(finishArt(f, { skipOutline: true }));
  }
  /* hurt (1) */
  frames.push(place(-1, -2, 1, false, -1, -0.2, true));
  /* die (5): splits into cranium shards + jaw + fading embers */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) {
      f.blit(base, 9 - i * 2, 6 + i, { rot: -0.22 * (i + 1) });
      f.put(15, 10 + i, INK); f.put(16, 12 + i, INK); f.put(14, 14 + i, INK);
      f.put(18 + i * 2, 9 - i, EMBER[3], 1);
    } else {
      const y0 = 18 + min(4, (i - 2) * 2);
      stampArt(f, 10, y0, [
        '..2343..', '.134542.', '..1232..'
      ], { '1': BONE[1], '2': BONE[2], '3': BONE[3], '4': BONE[4], '5': BONE[5] });
      f.put(19 + i, y0 + 2, BONE[3]); f.put(8 - (i - 2), y0 + 1, BONE[2]);
      f.put(14, y0 - 3 - i, EMBER[max(0, 4 - i)], 1);
    }
    frames.push(finishArt(f, { rimRamp: BONE }));
  }
  return { name: 'skull', aw, ah, frames, floor: false };
}

/* ── 2. BONES (a) — Blue Armored Bones (NPC_273, 20x28 art -> 48x40 art -> 96x80 world) ── */
function buildBones() {
  const aw = 48, ah = 40;
  const remapBones = (r, g, b) => {
    if (isRedEye(r, g, b)) return { c: EMBER[3], g: 1 };
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    /* warm bone skull/jaw/ribs vs church oxidized slate-blue steel armor */
    if (b > r + 10) return pickStep(r, g, b, SLATE);
    return pickStep(r, g, b, BONE);
  };
  const src = [];
  for (let i = 0; i < 15; i++) src.push(loadTerr('NPC_273.png', 40, 56, i, { flip: true, remap: remapBones }));

  /* Crisp halberd / broad blade held FIRMLY in the knight's outstretched hand (never floating!) */
  const drawHalberd = (f, hx, hy, mode) => {
    if (mode === 'rest' || mode === 'idle') {
      /* upright halberd shaft firmly passing through hand (hx, hy) */
      drawLine(f, hx, hy - 13, hx, hy + 10, WOOD[3]);
      drawLine(f, hx, hy + 10, hx, hy + 11, BRONZE[4]);
      /* spear tip */
      f.put(hx, hy - 16, IRON[5]); f.put(hx, hy - 15, IRON[4]); f.put(hx, hy - 14, IRON[3]);
      /* bronze collar + heavy crescent blade */
      f.put(hx, hy - 12, BRONZE[4]); f.put(hx, hy - 7, BRONZE[3]);
      stampArt(f, hx + 1, hy - 12, [
        '345.',
        '3455',
        '3455',
        '2345',
        '234.',
        '.23.'
      ], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
    } else if (mode === 'walk') {
      /* angled halberd resting through shoulder/hand */
      drawLine(f, hx - 9, hy - 11, hx + 3, hy + 7, WOOD[3]);
      f.put(hx - 10, hy - 12, IRON[5]); f.put(hx - 11, hy - 13, IRON[5]);
      stampArt(f, hx - 12, hy - 11, ['345', '234', '.23'], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
    } else if (mode === 'warn0' || mode === 'warn1') {
      /* raised overhead directly from the hand (no gap!) */
      const lean = mode === 'warn1' ? 2 : 0;
      drawLine(f, hx, hy + 1, hx - 6 - lean, hy - 12, WOOD[3]);
      drawLine(f, hx - 6 - lean, hy - 12, hx - 9 - lean, hy - 15, IRON[4]);
      stampArt(f, hx - 11 - lean, hy - 15, ['455', '345', '234'], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
    } else if (mode === 'swing1') {
      /* cleaving forward with bold crescent axe blade + WINE/BONE slash arc */
      drawLine(f, hx - 2, hy, hx + 12, hy - 5, WOOD[3]);
      stampArt(f, hx + 9, hy - 9, [
        '.345.',
        '34555',
        '34555',
        '2345.',
        '.23..'
      ], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
      stampArt(f, hx + 11, hy - 13, [
        'wwBB..',
        '.wwwB.',
        '..wwBB',
        '..wwBB',
        '..wwB.',
        '.wwB..'
      ], { w: WINE[4], B: BONE[5] });
    } else if (mode === 'swing2') {
      drawLine(f, hx - 2, hy, hx + 12, hy + 1, WOOD[3]);
      stampArt(f, hx + 9, hy - 3, [
        '.234.',
        '34555',
        '45555',
        '3455.',
        '.23..'
      ], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
      stampArt(f, hx + 12, hy - 8, [
        '.wBB..',
        '.wwwB.',
        '..wwBB',
        '..wwBB',
        '..wwB.',
        '.wwB..',
        'wwB...'
      ], { w: WINE[4], B: BONE[5] });
    } else if (mode === 'swing3') {
      drawLine(f, hx - 1, hy, hx + 9, hy + 8, WOOD[3]);
      stampArt(f, hx + 8, hy + 5, ['345', '234', '.23'], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
    } else if (mode === 'low') {
      drawLine(f, hx - 1, hy, hx + 5, hy + 9, WOOD[3]);
      stampArt(f, hx + 4, hy + 6, ['345', '234'], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
    } else if (mode === 'hurt') {
      drawLine(f, hx - 5, hy - 9, hx + 2, hy + 7, WOOD[3]);
      stampArt(f, hx - 7, hy - 11, ['45', '34', '23'], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
    }
  };

  const compose = (fIdx, dx, dy, axeMode, eyeHot = false, behind = false) => {
    const f = new Art(aw, ah);
    const ox = 13 + dx, oy = ah - 2 - 28 + dy;
    /* front hand anchor on flipped NPC_273 is around (ox + 15, oy + 14) */
    const hx = ox + (axeMode.startsWith('warn') ? 10 : axeMode === 'walk' ? 12 : 16);
    const hy = oy + (axeMode.startsWith('warn') ? 11 : axeMode === 'low' ? 17 : 15);
    if (behind) drawHalberd(f, hx, hy, axeMode);
    f.blit(src[fIdx], ox, oy, {
      map: eyeHot ? (c, x, y, g) => (g ? { c: EMBER[4], g: 1 } : c) : null
    });
    /* connect gloved gauntlet wrist squarely onto the weapon shaft */
    if (axeMode.startsWith('warn')) {
      drawLine(f, ox + 12, oy + 13, hx, hy, SLATE[4]);
      f.put(hx, hy, BONE[4]);
    } else if (axeMode !== 'walk') {
      drawLine(f, ox + 13, oy + 15, hx, hy, SLATE[4]);
      f.put(hx, hy, BONE[4]);
    }
    if (!behind) drawHalberd(f, hx, hy, axeMode);
    return finishArt(f, { rimRamp: SLATE });
  };

  const frames = [];
  /* idle (3) */
  frames.push(compose(1, 0, 0, 'idle'));
  frames.push(compose(1, 0, 1, 'idle'));
  frames.push(compose(2, 0, 0, 'idle'));
  /* walk (6) from real Blue Armored Bones walk cycle */
  for (const fi of [2, 4, 6, 9, 11, 13]) frames.push(compose(fi, 0, 0, 'walk', false, true));
  /* warn (3): raises halberd overhead behind helm so horned silhouette stays crisp */
  frames.push(compose(1, -1, 0, 'warn0', true, true));
  frames.push(compose(0, -2, -1, 'warn1', true, true));
  frames.push(compose(0, -2, 0, 'warn1', true, true));
  /* hit (3): cleaves forward with crescent arc */
  frames.push(compose(4, 2, 0, 'swing1', true));
  frames.push(compose(5, 3, 0, 'swing2', true));
  frames.push(compose(2, 2, 0, 'swing3', false));
  /* rest (2) */
  frames.push(compose(1, 1, 1, 'low'));
  frames.push(compose(1, 0, 0, 'low'));
  /* hurt (1) */
  frames.push(compose(0, -2, -1, 'hurt', false));
  /* die (5): collapses into slate-iron armored bone heap + fallen halberd */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) {
      f.blit(src[0], 13 - i * 2, ah - 30 + i * 4, { rot: -0.32 * (i + 1) });
    } else {
      const y0 = ah - 9 + min(2, i - 2);
      drawLine(f, 12, ah - 3, 30, ah - 3, WOOD[3]);
      stampArt(f, 28, ah - 6, ['345', '234'], { '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5] });
      stampArt(f, 16, y0, [
        '..k..k..', '.234432.', '234b5b32', '12344321'
      ], { k: INK, '1': SLATE[1], '2': SLATE[2], '3': SLATE[3], '4': SLATE[4], b: BONE[4], '5': BONE[5] });
    }
    frames.push(finishArt(f, { rimRamp: SLATE }));
  }
  return { name: 'bones', aw, ah, frames, floor: true };
}

/* ── 3. CANTOR (G) — Ragged Caster (NPC_283, 20x28 art -> 44x40 art -> 88x80 world) ── */
function buildCantor() {
  const aw = 44, ah = 40;
  /* Faithful Terraria Ragged Caster NPC_283 silhouette: hunched skull, collar scarf, tattered hooded robe! */
  const remapCaster = (r, g, b, x, y) => {
    if (y <= 12 && isRedEye(r, g, b)) return { c: EMBER[3], g: 1 };
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    /* purple collar/trim -> church WAX/WINE scarf (lifted +1 so it reads against dark stone); blue robe -> ASH (+1) */
    if (r > g + 22 && b > g + 12) return pickStep(r, g, b, WAX, 1);
    if (b > r + 12) return pickStep(r, g, b, ASH, 2);
    return pickStep(r, g, b, BONE, 0);
  };
  const src = [0, 1, 2].map((i) => loadTerr('NPC_283.png', 40, 56, i, { flip: true, remap: remapCaster }));
  const compose = (fIdx, dx, dy, orb) => {
    const f = new Art(aw, ah);
    const ox = 12 + dx, oy = ah - 2 - 28 + dy;
    /* subtle tattered wine hem ribbon behind cloak */
    f.put(ox + 2, oy + 19, WINE[3]); f.put(ox + 1, oy + 20, WINE[2]);
    f.blit(src[fIdx], ox, oy, { map: orb ? (c, x, y, g) => (g ? { c: EMBER[4], g: 1 } : c) : null });
    /* bone/wine casting glow between raised hands on NPC_283 frames 1..2 */
    if (orb) {
      const ocx = ox + 17, ocy = oy + 5;
      const r = orb === 2 ? 3 : 2;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const d = x * x + y * y;
        if (d <= r * r) f.put(ocx + x, ocy + y, d <= 1 ? WAX[5] : d <= 3 ? WINE[4] : WINE[3], 1);
      }
      if (orb === 2) {
        f.put(ocx - 4, ocy, EMBER[3], 1); f.put(ocx + 4, ocy, EMBER[3], 1);
        f.put(ocx, ocy - 4, WAX[4], 1); f.put(ocx, ocy + 4, WAX[4], 1);
      }
    }
    return finishArt(f, { rimRamp: ASH });
  };
  const frames = [];
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(compose(0, 0, [0, 0, 1, 0][i], 0));
  /* warn (3): raises BOTH bony hands overhead (exact NPC_283 f1/f2!) */
  frames.push(compose(1, 0, 0, 1));
  frames.push(compose(2, 0, -1, 1));
  frames.push(compose(2, 0, -1, 2));
  /* hit (2): releases soul volley */
  frames.push(compose(2, 2, 0, 2));
  frames.push(compose(1, 1, 0, 1));
  /* rest (2) */
  frames.push(compose(0, 0, 1, 0));
  frames.push(compose(0, 0, 0, 0));
  /* hurt (1) */
  frames.push(compose(0, -2, -1, 0));
  /* die (5): collapses into tattered ash cloak & skull */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) f.blit(src[0], 12 - i * 2, ah - 30 + i * 4, { rot: -0.3 * (i + 1) });
    else stampArt(f, 13, ah - 7, [
      '...bbB.....', '.12wWW321..', '0123wW3210.'
    ], { '0': ASH[0], '1': ASH[1], '2': ASH[2], '3': ASH[3], w: WAX[3], W: WAX[4], b: BONE[3], B: BONE[5] });
    frames.push(finishArt(f, { rimRamp: ASH }));
  }
  return { name: 'cantor', aw, ah, frames, floor: true };
}

/* ── 4. NECRO (N) — Necromancer (NPC_281, 20x28 art -> 52x48 art -> 104x96 world) ── */
function buildNecro() {
  const aw = 52, ah = 48;
  /* Faithful Terraria Necromancer NPC_281 silhouette: tall skull mage, crimson/wine robe, wide arms flung UP casting! */
  const remapNecro = (r, g, b, x, y) => {
    /* ONLY the eye sockets inside the skull (y <= 11) are glowing eyes — NEVER the red robe! */
    if (y <= 11 && isRedEye(r, g, b)) return { c: EMBER[3], g: 1 };
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    /* red robe -> cohesive church WINE (+1 so folds read cleanly in the dark); chest clasp (center jewel only!) -> glowing ember; skull -> BONE */
    if (y === 15 && x >= 8 && x <= 10 && r > g + 40 && r > b + 30) return { c: EMBER[3], g: 1 };
    if (r > b + 16 && r > g + 12) return pickStep(r, g, b, WINE, 1);
    return pickStep(r, g, b, BONE, 0);
  };
  const src = [0, 1, 2].map((i) => loadTerr('NPC_281.png', 40, 56, i, { flip: true, remap: remapNecro }));
  const drawStaff = (f, sx, sy, raise = 0) => {
    const ty = sy - 11 - raise;
    drawLine(f, sx, ty + 2, sx, sy + 14, WOOD[3]);
    /* crooked bronze finial crook + ember gem */
    f.put(sx, ty + 1, BRONZE[3]); f.put(sx + 1, ty, BRONZE[4]);
    f.put(sx + 2, ty, BRONZE[4]); f.put(sx + 3, ty + 1, BRONZE[3]);
    f.put(sx + 2, ty + 2, BRONZE[3]);
    f.put(sx + 2, ty + 1, raise ? EMBER[4] : EMBER[2], 1);
  };
  const compose = (fIdx, dx, dy, glowAmt, fade = 0, raiseStaff = 0) => {
    const f = new Art(aw, ah);
    const ox = 16 + dx, oy = ah - 2 - 28 + dy;
    /* crooked dungeon staff anchored behind/beside right hand */
    if (!fade) drawStaff(f, ox + 17, oy + 11, raiseStaff);
    f.blit(src[fIdx], ox, oy, {
      map: (c, x, y, g) => {
        if (fade && ((x + y + fade) % (fade + 1) === 0)) return null;
        if (fade >= 2) return { c: WINE[5], g: 1 };
        if (glowAmt && g) return { c: EMBER[4], g: 1 };
        return c;
      }
    });
    if (glowAmt) {
      const r = glowAmt;
      const ocx = ox + 18, ocy = oy + 8;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const d = x * x + y * y;
        if (d <= r * r) f.put(ocx + x, ocy + y, d <= 1 ? BONE[5] : d <= 3 ? EMBER[3] : WINE[4], 1);
      }
    }
    return finishArt(f, { rimRamp: WINE });
  };
  const frames = [];
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(compose(0, 0, [0, 0, 1, 0][i], 0));
  /* warn (3): wide sleeves flung UP & OUT (exact NPC_281 f1/f2!) */
  frames.push(compose(1, 0, 0, 1, 0, 1));
  frames.push(compose(2, 0, -1, 2, 0, 2));
  frames.push(compose(2, 0, -1, 3, 0, 3));
  /* hit (3): fires bouncing beam */
  frames.push(compose(2, 2, 0, 3, 0, 2));
  frames.push(compose(2, 1, 0, 2, 0, 1));
  frames.push(compose(1, 1, 0, 1, 0, 1));
  /* blink (4): dissolves into wine/ember flakes */
  frames.push(compose(1, 0, -1, 1, 1));
  frames.push(compose(1, 0, -2, 2, 2));
  frames.push(compose(0, 0, -2, 1, 3));
  frames.push(compose(0, 0, -1, 0, 1));
  /* rest (2) */
  frames.push(compose(0, 0, 1, 0));
  frames.push(compose(0, 0, 0, 0));
  /* hurt (1) */
  frames.push(compose(0, -2, -1, 0));
  /* die (5): collapses into wine robe, bronze staff & skull */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) f.blit(src[0], 16 - i * 2, ah - 30 + i * 4, { rot: -0.3 * (i + 1) });
    else {
      drawLine(f, 15, ah - 3, 35, ah - 3, WOOD[3]);
      f.put(35, ah - 4, BRONZE[4]); f.put(36, ah - 4, EMBER[2], 1);
      stampArt(f, 18, ah - 7, [
        '...bbB.....', '.12wWW321..', '112343211..'
      ], { '1': NIGHT[1], '2': WINE[2], '3': WINE[3], '4': WINE[4], w: BRONZE[3], W: BRONZE[4], b: BONE[3], B: BONE[5] });
    }
    frames.push(finishArt(f, { rimRamp: WINE }));
  }
  return { name: 'necro', aw, ah, frames, floor: true };
}

/* ── 5. SHADE (s) — Weeping Candle Shade (half 36x32 -> 72x64 world) ── */
function buildShade() {
  const aw = 36, ah = 32;
  const SPAL = {
    '1': NIGHT[1], '2': NIGHT[2], '3': NIGHT[3], '4': NIGHT[4], '5': NIGHT[5],
    k: INK, w: WAX[3], W: WAX[4], b: BONE[3], B: BONE[4], C: BONE[5]
  };
  const make = (dx, dy, pose = 'idle', tear = 0) => {
    const f = new Art(aw, ah);
    const ox = 11 + dx, oy = 7 + dy;
    /* tattered hooded shadow cowl + taller trailing cloak with bright NIGHT[5] rim */
    stampArt(f, ox, oy - 2, [
      '....3454....',
      '...234432...',
      '..234kk321..',
      '..23kkkk21..',
      '..23kkkk21..',
      '...23kk32...',
      '..2344321...',
      '.12343211...',
      '.12332111...',
      '122321111...',
      '12221111....',
      '1222111.....',
      '122111......',
      '12.21.1.....',
      '1..1..1.....',
      '1.....1.....'
    ], SPAL);
    /* bright weeping bone eyes + dripping wax tears */
    f.put(ox + 5, oy + 1, BONE[5], 1);
    f.put(ox + 7, oy + 1, BONE[5], 1);
    for (let t = 0; t < 4 + (tear & 1); t++) f.put(ox + 5, oy + 2 + t, t & 1 ? WAX[4] : WAX[3]);
    for (let t = 0; t < 3 + ((tear + 1) & 1); t++) f.put(ox + 7, oy + 2 + t, WAX[3]);
    /* reaching bony claws */
    if (pose === 'idle' || pose === 'rest') {
      const cy = pose === 'rest' ? 9 : 6;
      drawLine(f, ox + 7, oy + cy, ox + 12, oy + cy + 1, NIGHT[4]);
      f.put(ox + 13, oy + cy, BONE[4]); f.put(ox + 13, oy + cy + 2, BONE[3]);
    } else if (pose === 'cower') {
      drawLine(f, ox + 7, oy + 6, ox + 10, oy + 2, NIGHT[4]);
      f.put(ox + 10, oy + 1, BONE[4]);
    } else if (pose === 'warn') {
      drawLine(f, ox + 2, oy + 6, ox - 1, oy + 1, NIGHT[5]); f.put(ox - 1, oy, BONE[5]);
      drawLine(f, ox + 8, oy + 6, ox + 12, oy + 1, NIGHT[5]); f.put(ox + 12, oy, BONE[5]);
    } else if (pose === 'hit') {
      drawLine(f, ox + 7, oy + 6, ox + 14, oy + 5, NIGHT[5]);
      f.put(ox + 15, oy + 4, BONE[5]); f.put(ox + 15, oy + 6, BONE[4]);
      stampArt(f, ox + 13, oy, ['wwB..', '..wBB', '...wB', '...wB', '..wB.'], { w: WINE[4], B: BONE[5] });
    }
    return finishArt(f, { rimRamp: NIGHT });
  };
  const frames = [];
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(make(0, [0, -1, 0, 1][i], 'idle', i));
  /* cower (2) */
  frames.push(make(-2, 3, 'cower', 1));
  frames.push(make(-3, 4, 'cower', 2));
  /* warn (2) */
  frames.push(make(-1, -1, 'warn', 1));
  frames.push(make(-2, -1, 'warn', 2));
  /* hit (2) */
  frames.push(make(3, 0, 'hit', 2));
  frames.push(make(2, 1, 'hit', 1));
  /* rest (2) */
  frames.push(make(1, 2, 'rest', 0));
  frames.push(make(1, 3, 'rest', 1));
  /* die (4): dissolves into wax & shadow wisps */
  for (let i = 0; i < 4; i++) {
    const f = new Art(aw, ah);
    if (i === 0) {
      f.blit(make(0, 1, 'cower', 1), 0, 0);
      frames.push(f);
      continue;
    }
    for (let k = 0; k < 6 - i; k++) {
      const px = 14 + (k - 2) * 2 + (i & 1), py = 18 - i * 2 + (k & 1) * 2;
      f.put(px, py, k & 1 ? NIGHT[4] : ASH[3]);
      if (k % 2 === 0) f.put(px + 1, py - 1, WAX[max(2, 5 - i)], 1);
    }
    frames.push(finishArt(f, { rimRamp: NIGHT }));
  }
  return { name: 'shade', aw, ah, frames, floor: false };
}

/* ── 6. CENSER (O) — Spiked Dungeon Ball Censer (NPC_70, 17x17 art -> 28x28 art -> 56x56 world) ── */
function buildCenser() {
  const aw = 28, ah = 28;
  /* Classic Terraria NPC_70 8-spike silhouette remapped into oxidized BRONZE + VERD patina + IRON spikes */
  const remapBall = (r, g, b, x, y) => {
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.15) return INK;
    const d = Math.hypot(x - 8, y - 8);
    if (d > 6.2) return pickStep(r, g, b, IRON);
    return pickStep(r, g, b, ((x * 7 + y * 13) & 3) === 0 ? VERD : BRONZE);
  };
  const base = loadTerr('NPC_70.png', 34, 34, 0, { remap: remapBall });
  const frames = [];
  /* 7 angle steps x 3 ember pulse frames = 21 frames */
  for (let a = 0; a < 7; a++) {
    const ang = -((a - 3) / 3) * 0.62;
    const co = cos(ang), si = sin(ang);
    for (let e = 0; e < 3; e++) {
      const f = new Art(aw, ah);
      /* top iron chain ring at (0, -10) half-res (~20 world px above center) */
      const rx = round(14 + 0 * co - (-10) * si);
      const ry = round(15 + 0 * si + (-10) * co);
      f.put(rx - 1, ry, IRON[4]); f.put(rx, ry - 1, IRON[5]); f.put(rx + 1, ry, IRON[3]);
      f.put(rx - 1, ry + 1, IRON[3]); f.put(rx + 1, ry + 1, IRON[2]);
      f.blit(base, 5, 6, { rot: ang });
      /* flickering ember furnace grate vents */
      const hot = [[2, 3, 4], [3, 4, 2], [2, 4, 3]][e];
      for (let i = -1; i <= 1; i++) {
        const vx = round(14 + (i * 3) * co - (-1) * si);
        const vy = round(15 + (i * 3) * si + (-1) * co);
        f.put(vx, vy, EMBER[hot[i + 1]], 1);
      }
      const bx = round(14 + 0 * co - 3 * si), by = round(15 + 0 * si + 3 * co);
      f.put(bx, by, EMBER[hot[(e + 1) % 3]], 1);
      frames.push(finishArt(f, { rimRamp: BRONZE }));
    }
  }
  return { name: 'censer', aw, ah, frames, floor: false };
}

/* ── 7. SEXTON (E) — Paladin (NPC_290, 33x34 art -> 72x52 art -> 144x104 world) ── */
function buildSexton() {
  const aw = 72, ah = 52;
  const remapPal = (r, g, b) => {
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    /* golden armor vs cool steel hammer/trim */
    if (r > b + 20 && g > b + 12) return pickStep(r, g, b, GOLD);
    return pickStep(r, g, b, IRON);
  };
  const src = [];
  for (let i = 0; i < 12; i++) src.push(loadTerr('NPC_290.png', 66, 68, i, { flip: true, remap: remapPal }));
  const compose = (fIdx, dx, dy, glowVisor = false, shock = 0) => {
    const f = new Art(aw, ah);
    const ox = 20 + dx, oy = ah - 2 - 34 + dy;
    f.blit(src[fIdx], ox, oy);
    if (glowVisor) {
      f.put(ox + 19, oy + 7, EMBER[4], 1);
      f.put(ox + 20, oy + 7, EMBER[3], 1);
    }
    if (shock) {
      for (let x = -shock * 5; x <= shock * 5; x++) {
        f.put(ox + 17 + x, ah - 3, abs(x) > shock * 3 ? EMBER[3] : EMBER[4], 1);
        if (abs(x) < shock * 3) f.put(ox + 17 + x, ah - 4, EMBER[2], 1);
      }
    }
    return f.clean().outline();
  };
  const frames = [];
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(compose(0, 0, [0, 0, 1, 0][i]));
  /* guard (4): braced behind shield */
  for (let i = 0; i < 4; i++) frames.push(compose(0, 2, [1, 1, 0, 1][i], true));
  /* walk (6) from Paladin's real walk cycle (frames 1..8) */
  for (const fi of [1, 2, 4, 5, 6, 8]) frames.push(compose(fi, 0, 0));
  /* hammer (5): windup & throw from Paladin's real throw frames (9, 10, 11) */
  frames.push(compose(9, -2, 0, true));
  frames.push(compose(9, -3, -1, true));
  frames.push(compose(10, 2, 0, true));
  frames.push(compose(11, 3, 0, true));
  frames.push(compose(11, 1, 0, false));
  /* charge (6): heavy shield bash stride */
  for (const fi of [2, 3, 5, 6, 7, 8]) frames.push(compose(fi, 3, 0, true));
  /* toll (5): hammer slam shockwave */
  frames.push(compose(9, -1, -2, true));
  frames.push(compose(9, 0, -2, true));
  frames.push(compose(10, 1, 1, true, 1));
  frames.push(compose(11, 1, 2, true, 2));
  frames.push(compose(0, 0, 1, false, 1));
  /* stagger (3) */
  frames.push(compose(11, -2, 2, false));
  frames.push(compose(11, -1, 3, false));
  frames.push(compose(0, -1, 2, false));
  /* hurt (1) */
  frames.push(compose(0, -3, -1, false));
  return { name: 'sexton', aw, ah, frames, floor: true };
}

/* ── 8. MAUL — Paladin's Hammer (Projectile_300, 19x19 art -> 36x36 art -> 72x72 world) ── */
function buildMaul() {
  const aw = 36, ah = 36;
  const remapHam = (r, g, b) => {
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    if (r > b + 20 && g > b + 12) return { c: pickStep(r, g, b, GOLD), g: lum > 0.72 ? 1 : 0 };
    return pickStep(r, g, b, IRON);
  };
  const base = loadTerr('Projectile_300.png', 38, 38, 0, { remap: remapHam });
  const frames = [];
  for (let i = 0; i < 8; i++) {
    const f = new Art(aw, ah);
    f.blit(base, 8, 8, { rot: (i * PI) / 4 });
    frames.push(f.clean().outline());
  }
  return { name: 'maul', aw, ah, frames, floor: false };
}

/* ── 9. ARMOUR — Paladin's dropped gilded armor pieces (32x32 art -> 64x64 world) ── */
function buildArmour() {
  const aw = 32, ah = 32;
  const GPAL = { k: INK, '1': GOLD[1], '2': GOLD[2], '3': GOLD[3], '4': GOLD[4], '5': GOLD[5], i: IRON[3], I: IRON[5], w: WINE[3] };
  const pieces = [
    /* helm */ ['..kkkk..', '.k3454k.', 'k234432k', 'k2kIIk2k', 'k123321k', '.kkkkkk.'],
    /* pauldron */ ['.kkkkk..', 'k34554k.', 'k234432k', 'k123321k', '.kkkkkk.'],
    /* cuirass */ ['.kkkkkk.', 'k345543k', 'k234432k', 'k234432k', 'k123321k', '.kkkkkk.'],
    /* maul head */ ['kkkkkkkk', 'kiI55Iik', 'kiI44Iik', 'kkkkkkkk'],
    /* gauntlet */ ['.kkkk.', 'k3454k', 'k2343k', 'k1232k', '.kkkk.'],
    /* greave */ ['.kkkk.', 'k3454k', 'k2343k', 'k2343k', 'k1221k', '.kkkk.'],
  ];
  const frames = [];
  for (const rows of pieces) {
    const src = new Art(rows[0].length, rows.length);
    stampArt(src, 0, 0, rows, GPAL);
    for (let i = 0; i < 8; i++) {
      const f = new Art(aw, ah);
      f.blit(src, (aw - src.w) >> 1, (ah - src.h) >> 1, { rot: (i * PI) / 4 });
      frames.push(f.clean().outline());
    }
  }
  /* tabard (1 frame) */
  const tab = new Art(aw, ah);
  stampArt(tab, 12, 11, ['kkkkkk', 'k4ww4k', 'k3ww3k', 'k2ww2k', 'k1ww1k', '.kwwk.', '..kk..'], GPAL);
  frames.push(tab.clean().outline());
  return { name: 'armour', aw, ah, frames, floor: false };
}

/* ── pack half-res Art frames into 4-column 2x-upscaled PNG sheet ─────── */
function saveSheet({ name, aw, ah, frames, floor: clipFloor }) {
  const fw = aw * 2, fh = ah * 2;
  const buf = new P.Buf(fw * 4, fh * frames.length);
  const put2 = (bx, by, rgba) => {
    buf.pset(bx, by, rgba); buf.pset(bx + 1, by, rgba);
    buf.pset(bx, by + 1, rgba); buf.pset(bx + 1, by + 1, rgba);
  };
  const rgbToRgba = (c) => P.rgb((c >>> 16) & 255, (c >>> 8) & 255, c & 255);
  const WHITE = P.rgb(255, 255, 255);

  frames.forEach((f, idx) => {
    if (clipFloor) {
      /* keep feet crisp on bottom-2px floor margin */
      for (let y = ah - 1; y < ah; y++) for (let x = 0; x < aw; x++) f.clr(x, y);
    }
    const rf = f.rim(1), rb = f.rim(-1);
    const y0 = idx * fh;
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      const i = y * aw + x;
      const c = f.c[i];
      if (c >= 0) {
        const rgba = rgbToRgba(c);
        put2(x * 2, y0 + y * 2, rgba);
        if (f.g[i]) put2(fw * 3 + x * 2, y0 + y * 2, rgba);
      }
      if (rf[i]) put2(fw + x * 2, y0 + y * 2, WHITE);
      if (rb[i]) put2(fw * 2 + x * 2, y0 + y * 2, WHITE);
    }
  });
  fs.mkdirSync(OUT, { recursive: true });
  P.save(buf, OUT + name + '.png');
  console.log(`wrote ${name}.png: ${buf.w}x${buf.h} (${frames.length} frames, ${fw}x${fh} @ 2x from ${aw}x${ah})`);
}

const ALL = { skull: buildSkull, bones: buildBones, cantor: buildCantor, necro: buildNecro, shade: buildShade, censer: buildCenser, sexton: buildSexton, maul: buildMaul, armour: buildArmour };
const onlyArg = process.argv.indexOf('--only');
const list = onlyArg >= 0 && process.argv[onlyArg + 1] ? process.argv[onlyArg + 1].split(',') : Object.keys(ALL);
for (const k of list) if (ALL[k]) saveSheet(ALL[k]());
