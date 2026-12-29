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

/* ── unified dungeon palette (cool violet-black ink, cohesive ramps) ──── */
const INK = 0x07050c;
const ramp = (s) => s.split(' ').map((h) => parseInt(h, 16));
const BONE = ramp('2c2138 564859 87766f b6a58d dccdae f6ecd0');
const BLUE = ramp('141a32 233158 354e82 4f73ad 7aa2d8 b4d4f6');
const WINE = ramp('2a0e22 4c1832 7a2444 ac3858 d85c70 f4949c');
const VIOLET = ramp('1d1438 342264 523694 7852c2 a078e4 ccb0f8');
const MAGENTA = ramp('381236 661e60 9c3290 cc54b8 ec82dc fcb8f0');
const GOLD = ramp('2c2012 584220 8c6830 c09446 e8c268 fce69c');
const IRON = ramp('1a182a 322e48 524c6c 7a7496 aaa4c0 d8d4e6');
const SHADE = ramp('0b0814 141022 221b38 352a54 4e3e76 725ea0');
const EMBER = ramp('5c1c22 a03a28 dc7238 f8b660 fff0c4');
const EYE = 0xff3b52;
const EYE_HI = 0xffb8c2;
const SOUL = 0x7ef2ff;
const SOUL_HI = 0xe8ffff;
const PURPLE_GLOW = 0xd674ff;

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
    /* Terraria sprites are 2x2 baked; sample the 2x2 cell cleanly (prefer opaque pixel) */
    const px = x * 2, py = yOff + y * 2;
    let col = buf.get(px, py);
    if ((col >>> 24) < 128) col = buf.get(px + 1, py);
    if ((col >>> 24) < 128) col = buf.get(px, py + 1);
    if ((col >>> 24) < 128) col = buf.get(px + 1, py + 1);
    if ((col >>> 24) < 128) continue;
    const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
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
const isRedEye = (r, g, b) => r > 150 && r > g * 1.8 && r > b * 1.8;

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
    if (lum < 0.16) return INK;
    return pickStep(r, g, b, BONE);
  };
  const base = loadTerr('NPC_34.png', 28, 30, 0, { flip: false, remap: remapSkull });
  const frames = [];
  const place = (dy, dx, jawDrop, eyeGlow, flame, rot = 0) => {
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
      /* dark mouth interior + teeth */
      for (let y = 10; y < 11 + jawDrop; y++) for (let x = 5; x <= 11; x++) if (sk.at(x, y) < 0) sk.put(x, y, INK);
      sk.put(7, 11, BONE[4]); sk.put(9, 11, BONE[4]); sk.put(11, 11, BONE[3]);
    }
    /* glowing cursed eyes in socket (x=9..10, y=7..8 on right-facing NPC_34) */
    sk.put(9, 7, eyeGlow ? EYE_HI : EYE, 1);
    sk.put(10, 7, EYE, 1);
    if (eyeGlow) { sk.put(9, 8, EYE, 1); sk.put(8, 7, EMBER[3], 1); }
    f.blit(sk, ox, oy, { rot });
    /* trailing cursed wisps behind skull */
    if (flame) {
      const wisp = flame === 2 ? EMBER[3] : VIOLET[4];
      const wispHi = flame === 2 ? EMBER[4] : PURPLE_GLOW;
      f.put(ox - 2, oy + 5 + (flame & 1), wisp, 1);
      f.put(ox - 3, oy + 6, wispHi, 1);
      f.put(ox - 1, oy + 8 - (flame & 1), wisp, 1);
    }
    return f.clean().outline();
  };
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(place([0, -1, 0, 1][i], 0, 0, false, i & 1));
  /* warn (3): pulls back, jaw opens, eyes flare */
  frames.push(place(-1, -1, 1, true, 1));
  frames.push(place(-1, -2, 2, true, 2));
  frames.push(place(-2, -2, 2, true, 2));
  /* hit (3): lunges forward biting */
  frames.push(place(0, 3, 2, true, 2, 0.1));
  frames.push(place(0, 4, 1, true, 2, 0.05));
  frames.push(place(0, 2, 0, true, 1));
  /* hurt (1) */
  frames.push(place(-1, -2, 1, false, 0, -0.2));
  /* die (5): cracks and collapses to bone shards */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) {
      f.blit(base, 9 - i, 7 + i * 2, { rot: -0.25 * (i + 1) });
      f.put(14, 11 + i, INK); f.put(15, 12 + i, INK);
    } else {
      const y0 = 18 + min(4, (i - 2) * 2);
      stampArt(f, 10, y0, [
        '..2343..', '.134542.', '..1232..'
      ], { '1': BONE[1], '2': BONE[2], '3': BONE[3], '4': BONE[4], '5': BONE[5] });
      f.put(19 + i, y0 + 2, BONE[3]); f.put(8 - (i - 2), y0 + 1, BONE[2]);
    }
    frames.push(f.clean().outline());
  }
  return { name: 'skull', aw, ah, frames, floor: false };
}

/* ── 2. BONES (a) — Blue Armored Bones (NPC_273, 20x28 art -> 48x40 art -> 96x80 world) ── */
function buildBones() {
  const aw = 48, ah = 40;
  const remapBones = (r, g, b) => {
    if (isRedEye(r, g, b)) return { c: EYE, g: 1 };
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    /* warm bone skull/jaw vs cool blue steel armor */
    if (b > r + 12) return pickStep(r, g, b, BLUE);
    return pickStep(r, g, b, BONE);
  };
  const src = [];
  for (let i = 0; i < 15; i++) src.push(loadTerr('NPC_273.png', 40, 56, i, { flip: true, remap: remapBones }));

  const AXE_REST = [
    '....kk..', '...k45k.', '..k345k.', '..k234k.', '...kkwk.', '.....kwk', '.....kwk', '.....kwk', '.....kwk'
  ];
  const AXE_UP = [
    '..kkkk..', '.k4554k.', 'k34543k.', 'k23432k.', '.kkwwkk.', '...kwk..', '...kwk..', '...kwk..'
  ];
  const AXE_SWING = [
    '......kkk..', '.....k454k.', 'kkkkkk345k.', 'kwwwwk234k.', 'kkkkkk23k..', '......kk...'
  ];
  const ARC = [
    '....eee..', '..eeEE...', '.eEE.....', 'eE.......', 'E........'
  ];
  const APAL = { k: INK, '2': IRON[2], '3': IRON[3], '4': IRON[4], '5': IRON[5], w: GOLD[2], e: SOUL, E: SOUL_HI };

  const compose = (fIdx, dx, dy, axeMode, eyeHot = false) => {
    const f = new Art(aw, ah);
    const ox = 14 + dx, oy = ah - 2 - 28 + dy;
    if (axeMode === 'rest') stampArt(f, ox + 14, oy + 8, AXE_REST, APAL);
    if (axeMode === 'up') stampArt(f, ox + 6, oy - 7, AXE_UP, APAL);
    f.blit(src[fIdx], ox, oy, {
      map: eyeHot ? (c, x, y, g) => (g ? { c: EYE_HI, g: 1 } : c) : null
    });
    if (axeMode === 'swing1') {
      stampArt(f, ox + 16, oy + 10, AXE_SWING, APAL);
      stampArt(f, ox + 20, oy + 4, ARC, APAL, 'eE');
    } else if (axeMode === 'swing2') {
      stampArt(f, ox + 17, oy + 14, AXE_SWING, APAL);
      stampArt(f, ox + 22, oy + 10, ARC, APAL, 'eE');
    } else if (axeMode === 'swing3') {
      stampArt(f, ox + 15, oy + 16, AXE_REST, APAL);
    }
    return f.clean().outline();
  };

  const frames = [];
  /* idle (3) */
  frames.push(compose(1, 0, 0, 'rest'));
  frames.push(compose(1, 0, 1, 'rest'));
  frames.push(compose(2, 0, 0, 'rest'));
  /* walk (6) from real walk cycle frames */
  for (const fi of [2, 4, 6, 9, 11, 13]) frames.push(compose(fi, 0, 0, 'rest'));
  /* warn (3): raises axe overhead */
  frames.push(compose(1, -1, 0, 'up', true));
  frames.push(compose(0, -2, -1, 'up', true));
  frames.push(compose(0, -2, 0, 'up', true));
  /* hit (3): cleaves forward */
  frames.push(compose(4, 3, 0, 'swing1', true));
  frames.push(compose(5, 4, 0, 'swing2', true));
  frames.push(compose(2, 2, 0, 'swing3', false));
  /* rest (2) */
  frames.push(compose(1, 1, 1, 'rest'));
  frames.push(compose(1, 0, 0, 'rest'));
  /* hurt (1) */
  frames.push(compose(0, -3, -1, 'rest', false));
  /* die (5): collapses into blue-armored bone heap */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) {
      f.blit(src[0], 14 - i * 2, ah - 30 + i * 4, { rot: -0.35 * (i + 1) });
    } else {
      const y0 = ah - 9 + min(2, i - 2);
      stampArt(f, 15, y0, [
        '....kkk....', '..kk345kk..', '.k2342143k.', 'k12b454b21k', 'kkkkkkkkkkk'
      ], { k: INK, '1': BLUE[1], '2': BLUE[2], '3': BLUE[3], '4': BLUE[4], '5': BLUE[5], b: BONE[4] });
    }
    frames.push(f.clean().outline());
  }
  return { name: 'bones', aw, ah, frames, floor: true };
}

/* ── 3. CANTOR (G) — Ragged Caster (NPC_281, 20x28 art -> 44x40 art -> 88x80 world) ── */
function buildCantor() {
  const aw = 44, ah = 40;
  const remapRagged = (r, g, b) => {
    if (isRedEye(r, g, b)) return { c: EYE, g: 1 };
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    if (r > b + 20 && r > g + 15) return pickStep(r, g, b, WINE);
    return pickStep(r, g, b, BONE);
  };
  const src = [0, 1, 2].map((i) => loadTerr('NPC_281.png', 40, 56, i, { flip: true, remap: remapRagged }));
  const compose = (fIdx, dx, dy, orb) => {
    const f = new Art(aw, ah);
    const ox = 12 + dx, oy = ah - 2 - 28 + dy;
    f.blit(src[fIdx], ox, oy, { map: orb ? (c, x, y, g) => (g ? { c: EYE_HI, g: 1 } : c) : null });
    if (orb) {
      const r = orb === 2 ? 3 : 2;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) f.put(ox + 21 + x, oy + 6 + y, x * x + y * y <= 1 ? SOUL_HI : SOUL, 1);
      }
    }
    return f.clean().outline();
  };
  const frames = [];
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(compose(0, 0, [0, 0, 1, 0][i], 0));
  /* warn (3): raises arms, soul orb gathers */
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
  /* die (5): collapses into crimson rags & skull */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) f.blit(src[0], 12 - i * 2, ah - 30 + i * 4, { rot: -0.3 * (i + 1) });
    else stampArt(f, 13, ah - 8, [
      '...kbbk....', '.kk2343kk..', 'k12343212k.', 'kkkkkkkkkk.'
    ], { k: INK, '1': WINE[1], '2': WINE[2], '3': WINE[3], '4': WINE[4], b: BONE[4] });
    frames.push(f.clean().outline());
  }
  return { name: 'cantor', aw, ah, frames, floor: true };
}

/* ── 4. NECRO (N) — Necromancer (NPC_283, 20x28 art -> 52x48 art -> 104x96 world) ── */
function buildNecro() {
  const aw = 52, ah = 48;
  const remapNecro = (r, g, b) => {
    if (isRedEye(r, g, b)) return { c: EYE, g: 1 };
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.14) return INK;
    if (r > g + 25 && b > g + 15) return pickStep(r, g, b, MAGENTA);
    if (b > r + 15) return pickStep(r, g, b, VIOLET);
    return pickStep(r, g, b, BONE);
  };
  const src = [0, 1, 2].map((i) => loadTerr('NPC_283.png', 40, 56, i, { flip: true, remap: remapNecro }));
  const compose = (fIdx, dx, dy, glowAmt, fade = 0) => {
    const f = new Art(aw, ah);
    const ox = 16 + dx, oy = ah - 2 - 28 + dy;
    f.blit(src[fIdx], ox, oy, {
      map: (c, x, y, g) => {
        if (fade && ((x + y + fade) % (fade + 1) === 0)) return null;
        if (fade >= 2) return { c: PURPLE_GLOW, g: 1 };
        if (glowAmt && g) return { c: EYE_HI, g: 1 };
        return c;
      }
    });
    if (glowAmt) {
      const r = glowAmt;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) f.put(ox + 22 + x, oy + 7 + y, x * x + y * y <= 1 ? SOUL_HI : PURPLE_GLOW, 1);
      }
    }
    return f.clean().outline();
  };
  const frames = [];
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(compose(0, 0, [0, 0, 1, 0][i], 0));
  /* warn (3) */
  frames.push(compose(1, 0, 0, 1));
  frames.push(compose(2, 0, -1, 2));
  frames.push(compose(2, 0, -1, 3));
  /* hit (3): fires bouncing beam */
  frames.push(compose(2, 2, 0, 3));
  frames.push(compose(2, 1, 0, 2));
  frames.push(compose(1, 1, 0, 1));
  /* blink (4): phases into violet shadow wisps */
  frames.push(compose(1, 0, -1, 1, 1));
  frames.push(compose(1, 0, -2, 2, 2));
  frames.push(compose(0, 0, -2, 1, 3));
  frames.push(compose(0, 0, -1, 0, 1));
  /* rest (2) */
  frames.push(compose(0, 0, 1, 0));
  frames.push(compose(0, 0, 0, 0));
  /* hurt (1) */
  frames.push(compose(0, -2, -1, 0));
  /* die (5) */
  for (let i = 0; i < 5; i++) {
    const f = new Art(aw, ah);
    if (i < 2) f.blit(src[0], 16 - i * 2, ah - 30 + i * 4, { rot: -0.3 * (i + 1) });
    else stampArt(f, 17, ah - 8, [
      '...kbbk....', '.kk23m3kk..', 'k12343212k.', 'kkkkkkkkkk.'
    ], { k: INK, '1': VIOLET[1], '2': VIOLET[2], '3': VIOLET[3], '4': VIOLET[4], m: MAGENTA[3], b: BONE[4] });
    frames.push(f.clean().outline());
  }
  return { name: 'necro', aw, ah, frames, floor: true };
}

/* ── 5. SHADE (s) — Dark Dungeon Wraith (10x22 art -> 36x32 art -> 72x64 world) ── */
function buildShade() {
  const aw = 36, ah = 32;
  const SPAL = { k: INK, '1': SHADE[1], '2': SHADE[2], '3': SHADE[3], '4': SHADE[4], '5': SHADE[5], e: SOUL, E: SOUL_HI, r: EYE };
  const BODY_IDLE = [
    '...kkkk...', '..k3443k..', '.k233322k.', '.k2111eEk.', '.k211112k.',
    '..k2332k..', '.k234432k.', 'k2343322k.', 'k2333221k.', 'k2332211k.',
    '.k232211k.', '.k222111k.', '.k221112k.', '.k211112k.', '..k11k12k.', '..k1k.k1k.'
  ];
  const BODY_LUNGE = [
    '....kkkk..', '...k3443k.', '..k233322k', '..k2111eEk', '..k211112k',
    '.k234432kk', 'k23433234k', 'k2332222kk', '.k22211k..', '.k2111k...',
    '.k11k1k...', 'k1k..kk...'
  ];
  const BODY_COWER = [
    '..........', '..........', '...kkkk...', '..k2332k..', '.k211112k.',
    '.k211e12k.', '.k223322k.', 'k1233221k.', 'k1222111k.', '.k12111k..',
    '.k11111k..', '..k1k1k...'
  ];
  const frames = [];
  const make = (rows, dx, dy, glow = 'eE') => {
    const f = new Art(aw, ah);
    stampArt(f, 13 + dx, 11 + dy, rows, SPAL, glow);
    return f.clean().outline();
  };
  /* idle (4) */
  for (let i = 0; i < 4; i++) frames.push(make(BODY_IDLE, 0, [0, -1, 0, 1][i]));
  /* cower (2) */
  frames.push(make(BODY_COWER, -1, 3));
  frames.push(make(BODY_COWER, -2, 4));
  /* warn (2) */
  frames.push(make(BODY_IDLE, -2, -1, 'eEr'));
  frames.push(make(BODY_LUNGE, -1, -1, 'eEr'));
  /* hit (2) */
  frames.push(make(BODY_LUNGE, 4, 0, 'eE'));
  frames.push(make(BODY_LUNGE, 3, 1, 'eE'));
  /* rest (2) */
  frames.push(make(BODY_IDLE, 1, 1));
  frames.push(make(BODY_IDLE, 0, 0));
  /* die (4): dissolves into shadow wisps */
  for (let i = 0; i < 4; i++) {
    const f = new Art(aw, ah);
    if (i === 0) stampArt(f, 13, 12, BODY_COWER, SPAL, 'eE');
    else {
      for (let k = 0; k < 5 - i; k++) {
        f.put(15 + (k - 2) * 2, 16 + (k & 1) * 2 - i * 2, SHADE[3 + (k & 1)]);
        f.put(16 + (k - 2) * 2, 17 - i * 2, SOUL, 1);
      }
    }
    frames.push(f.clean().outline());
  }
  return { name: 'shade', aw, ah, frames, floor: false };
}

/* ── 6. CENSER (O) — Spiked Dungeon Ball (NPC_70, 17x17 art -> 28x28 art -> 56x56 world) ── */
function buildCenser() {
  const aw = 28, ah = 28;
  const remapBall = (r, g, b) => {
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.15) return INK;
    return pickStep(r, g, b, IRON);
  };
  const base = loadTerr('NPC_70.png', 34, 34, 0, { remap: remapBall });
  const frames = [];
  /* 7 angle steps x 3 ember pulse frames = 21 frames */
  for (let a = 0; a < 7; a++) {
    const ang = ((a - 3) / 3) * 0.62;
    for (let e = 0; e < 3; e++) {
      const f = new Art(aw, ah);
      f.blit(base, 5, 5, { rot: ang });
      /* subtle glowing core rivet */
      f.put(14, 14, EMBER[2 + e], 1);
      frames.push(f.clean().outline());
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
