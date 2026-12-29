/* The Sexton, Paladin's Hammer, and Armour pieces — faithfully recreated from Terraria's Paladin
   (img/act4/terraria/NPC_290.png & Projectile_300.png) on the unified s = 2 pixel grid.

   Every frame is painted at EXACT HALF resolution:
     sexton:  72 x 52 art px  (34 frames, 4 cols -> 288 x 1768)  => 2x upscale => 576 x 3536 (fw 144, fh 104)
     maul:    36 x 36 art px  ( 8 frames, 4 cols -> 144 x  288)  => 2x upscale => 288 x  576 (fw  72, fh  72)
     armour:  32 x 32 art px  (49 frames, 4 cols -> 128 x 1568)  => 2x upscale => 256 x 3136 (fw  64, fh  64)

   Columns: 0 = figure | 1 = lamp-side rim front | 2 = lamp-side rim back | 3 = emissive glow.
   All frames face RIGHT (game flips horizontally when facing left).

   Usage:
     node scripts/dungeon/build-sexton.mjs
     node scripts/dungeon/build-sexton.mjs --sheets <dir>
*/
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const P = createRequire(import.meta.url)(process.env.CODIXEL || process.env.HOME + '/git/tools/codixel/core/pixel.js');
const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'img/act4/church');

const { PI, sin, cos, abs, min, max, round, floor, hypot } = Math;

/* ── Sunken-church palette ramps (matching build-foes.mjs) ────────────── */
const ramp = (s) => s.split(' ').map((h) => parseInt(h, 16));
const INK = 0x07050c;
const BONE = ramp('2c2138 564859 87766f b6a58d dccdae f6ecd0');
const ASH = ramp('15101c 2b2132 493a4b 6b586a 917c88 bba8ac');
const WINE = ramp('17081a 2d0e24 4a1730 6d2540 933c50 bd6a68');
const BRONZE = ramp('1b1722 363029 5a4f3c 847350 b39c68 dec88e');
const VERD = ramp('16201f 24362f 38544a 54786a 7a9f8b a5c4ab');
const IRON = ramp('12101e 272338 423d56 666180 9691ac c9c5d4');
const WAX = ramp('43333c 77645a a8957a cdbc9a e9dcbe fbf4de');
const WOOD = ramp('150f1a 2a1d28 463038 64474a 86645c a88874');
const EMBER = ramp('5c1c22 a03a28 dc7238 f8b660 fff0c4');
const RAMPS = [BONE, ASH, WINE, BRONZE, VERD, IRON, WAX, WOOD, EMBER];

const pack = (c) => (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff)) >>> 0;
const hexStr = (c) => '#' + c.toString(16).padStart(6, '0');
const IRON_HEX = IRON.map(hexStr);
const BRONZE_HEX = BRONZE.map(hexStr);

/* ── Reference load (Terraria Paladin NPC_290 & Hammer Projectile_300) ─ */
const refNpc = P.load(path.join(ROOT, 'img/act4/terraria/NPC_290.png'));
const refProj = P.load(path.join(ROOT, 'img/act4/terraria/Projectile_300.png'));
if (refNpc.w !== 66 || refProj.w !== 38) {
  throw new Error(`Unexpected reference dimensions: NPC_290=${refNpc.w}x${refNpc.h}, Projectile_300=${refProj.w}x${refProj.h}`);
}

/* ── Half-res pixel canvas (exact 1 art px = 2x2 world px) ────────────── */
class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.c = new Int32Array(w * h).fill(-1);
    this.g = new Uint8Array(w * h);
  }
  at(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return this.c[y * this.w + x];
  }
  put(x, y, col, glow = 0) {
    x = round(x);
    y = round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c[y * this.w + x] = col;
    this.g[y * this.w + x] = glow ? 1 : 0;
  }
  /** Overlay a pixel part with an optional 1-art-px internal separator ink edge against what sits behind it. */
  part(drawFn, { sep = false, dim = 0 } = {}) {
    const tmp = new Canvas(this.w, this.h);
    drawFn(tmp);
    if (dim) {
      for (let i = 0; i < tmp.c.length; i++) {
        if (tmp.c[i] >= 0 && !tmp.g[i] && tmp.c[i] !== INK) {
          tmp.c[i] = dimColor(tmp.c[i], dim);
        }
      }
    }
    if (sep) {
      const sepCol = sep === true ? INK : sep;
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (this.at(x, y) >= 0 && tmp.at(x, y) < 0) {
            if (tmp.at(x - 1, y) >= 0 || tmp.at(x + 1, y) >= 0 || tmp.at(x, y - 1) >= 0 || tmp.at(x, y + 1) >= 0) {
              this.put(x, y, sepCol, 0);
            }
          }
        }
      }
    }
    for (let i = 0; i < tmp.c.length; i++) {
      if (tmp.c[i] >= 0) {
        this.c[i] = tmp.c[i];
        this.g[i] = tmp.g[i];
      }
    }
    return this;
  }
  rect(x, y, w, h, col, glow = 0) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, col, glow);
  }
  ellipse(cx, cy, rx, ry, fn) {
    const x0 = floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1);
    const y0 = floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / rx, v = (y - cy) / ry;
        if (u * u + v * v <= 1) {
          const r = fn(u, v, x, y);
          if (r !== null && r !== undefined && r !== false) this.put(x, y, r);
        }
      }
    }
  }
  toBuf() {
    const b = new P.Buf(this.w, this.h);
    for (let i = 0; i < this.c.length; i++) {
      if (this.c[i] >= 0) b.px[i] = pack(this.c[i]);
    }
    return b;
  }
  rim(dir) {
    const m = new Uint8Array(this.w * this.h);
    const isLit = (x, y) => {
      const c = this.at(x, y);
      return c >= 0 && c !== INK && this.at(x + dir, y) === INK && this.at(x + dir * 2, y) < 0;
    };
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (isLit(x, y) && [-1, 0, 1].some((q) => isLit(x + q, y - 1) || isLit(x + q, y + 1))) {
          m[y * this.w + x] = 1;
        }
      }
    }
    return m;
  }
}

function dimColor(col, steps) {
  for (const r of RAMPS) {
    const idx = r.indexOf(col);
    if (idx >= 0) return r[max(0, idx - steps)];
  }
  return col;
}

/* ── Hand-pixelled stamps mapped faithfully from Terraria NPC_290 & Projectile_300 ──
   Legend:
     '.' = transparent
     '#' = INK (0x07050c)
     '0'..'5' = IRON (cool steel armor plates, dark -> bright specular)
     'g','b','B','G','Y' = BRONZE (1..5: oxidized bronze trim/gold!)
     'v','V' = VERD (oxidized verdigris patina: v=2, V=3)
     'w','r','R','C' = WINE (church tabard & crest: w=1, r=2, R=3, C=4)
     'a','A' = ASH (dust/border: a=3, A=4)
     'h','H' = WOOD (hammer haft: h=2, H=3)
     'x' = WAX (grip wrap: WAX[4])
     'e','E' = EMBER (glowing visor eyes / rune core: e=EMBER[2], E=EMBER[4], col 3 glow!)
*/
const CHAR_MAP = {
  '#': [INK, 0],
  '0': [IRON[0], 0], '1': [IRON[1], 0], '2': [IRON[2], 0],
  '3': [IRON[3], 0], '4': [IRON[4], 0], '5': [IRON[5], 0],
  'g': [BRONZE[1], 0], 'b': [BRONZE[2], 0], 'B': [BRONZE[3], 0],
  'G': [BRONZE[4], 0], 'Y': [BRONZE[5], 0],
  'v': [VERD[2], 0], 'V': [VERD[3], 0],
  'w': [WINE[1], 0], 'r': [WINE[2], 0], 'R': [WINE[3], 0], 'C': [WINE[4], 0],
  'a': [ASH[3], 0], 'A': [ASH[4], 0],
  'h': [WOOD[2], 0], 'H': [WOOD[3], 0], 'x': [WAX[4], 0],
  'e': [EMBER[2], 1], 'E': [EMBER[4], 1],
};

function stamp(cv, x0, y0, rows, { flipX = false, flipY = false, transpose = false, map = null, noGlow = false } = {}) {
  const h = rows.length;
  const w = max(...rows.map((r) => r.length));
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const entry = (map && map[ch]) || CHAR_MAP[ch];
      if (!entry) continue;
      let dx = flipX ? w - 1 - x : x;
      let dy = flipY ? h - 1 - y : y;
      if (transpose) { const t = dx; dx = dy; dy = t; }
      cv.put(x0 + dx, y0 + dy, entry[0], noGlow ? 0 : entry[1]);
    }
  }
}

/** Nearest-neighbor integer rotation of a Stamp (for armour.png 8-frame spin at exact half-res). */
function stampRotated(cv, cx, cy, rows, angle, { noGlow = false } = {}) {
  const h = rows.length;
  const w = max(...rows.map((r) => r.length));
  const hw = (w - 1) / 2, hh = (h - 1) / 2;
  const ca = cos(angle), sa = sin(angle);
  const rad = Math.ceil(hypot(w, h) / 2) + 1;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const sx = round(dx * ca + dy * sa + hw);
      const sy = round(-dx * sa + dy * ca + hh);
      if (sy < 0 || sy >= h || sx < 0 || sx >= w) continue;
      const ch = (rows[sy] || '')[sx];
      if (!ch || ch === '.' || ch === ' ') continue;
      const entry = CHAR_MAP[ch];
      if (!entry) continue;
      cv.put(round(cx + dx), round(cy + dy), entry[0], noGlow ? 0 : entry[1]);
    }
  }
}

/* ── 1. Iconic Terraria Paladin Beak Helm (NPC_290 rows 1-7, mirrored RIGHT) ──
   Rounded iron skullcap, bold golden/bronze crest ridge across the brow,
   dramatic sweeping forward-right visor beak, stepped neck gorget, glowing ember slit! */
const HELM_LIT = [
  '...234432...',
  '..2455432BY.',
  '.1234432BGY.',
  '.122332BGGY.',
  '.1222bBGG#..',
  '..12bB#eE##.',
  '..12bB#E#GY.',
  '..122BGGGY..',
  '...12bBGGg..',
  '...1122bb1..',
];
const HELM_IDLE = [
  '...234432...',
  '..2455432BY.',
  '.1234432BGY.',
  '.122332BGGY.',
  '.1222bBGG#..',
  '..12bB###e#.',
  '..12bB##GG..',
  '..122BGGGY..',
  '...12bBGGg..',
  '...1122bb1..',
];
const HELM_BOW = [
  '....23432...',
  '...245542BY.',
  '..1234432GY.',
  '..122332BGY.',
  '..122bBG##..',
  '...12b#e##..',
  '...122BGGY..',
  '....12bBGg..',
  '....1122b1..',
];
const HELM_UP = [
  '..2345432Y..',
  '.2455432BGY.',
  '.123432BGGY.',
  '.1223bB#E##.',
  '..122b#e##..',
  '..122bBGGY..',
  '..1122BGGg..',
  '...1122bb1..',
];

/* ── 2. Massive Domed Paladin Pauldron (NPC_290 rows 8-17, mirrored RIGHT) ──
   The unmistakable huge round shoulder plate dominating the near (left) shoulder:
   bright top-left steel dome, subtle verdigris patina drip, thick bronze lower rim & rivets! */
const PAULDRON_NEAR = [
  '....34543....',
  '..234555432..',
  '.1234554321..',
  '.1223443211..',
  '1222333211v..',
  '1b2222211Vv..',
  'gBBb111bBGY..',
  '.gBBGGGYBGg..',
  '..gBBBBGGg...',
  '...1222111...',
];
const PAULDRON_SMALL = [
  '...34543...',
  '.23455432..',
  '.12344321..',
  '12233221v..',
  '1b22221bB..',
  'gBBGGGYBg..',
  '.gBBBBGg...',
];
const PAULDRON_CHARGE = [
  '.....45432...',
  '...23455543..',
  '..123455432..',
  '.1223443221..',
  '.122233221v..',
  '.1b22222bBG..',
  '.gBB111bBGY..',
  '..gBBGGGYBg..',
  '...gBBBBGg...',
];

/* ── 3. Tall Pointed Paladin Kite Shield (NPC_290 rows 7-26, mirrored RIGHT) ──
   Tall Gothic shield on the front flank: bright bronze outer rim, curved steel face,
   wine-red church stripe, and iconic protruding central bronze spike/boss! */
const SHIELD = [
  '...bGb...',
  '..bGYGb..',
  '..G543G..',
  '.gG4r3Gg.',
  '.G45r34G.',
  '.G54r34G.',
  '.G54R34G.',
  '.G54R34GY',
  '.G54R3BGY',
  '.G54R4GGY',
  '.G54R3BGY',
  '.G44r34G.',
  '.g43r22G.',
  '.g32r22g.',
  '..G322G..',
  '..G222G..',
  '..gBBBg..',
  '...GgG...',
  '....b....',
];
const SHIELD_SIDE = [
  '..bG..',
  '.bGYb.',
  '.G43G.',
  '.G4rG.',
  '.G5rGY',
  '.G5RGY',
  '.G5RGY',
  '.G4rGY',
  '.G3rG.',
  '.g32g.',
  '..G2G.',
  '..gBg.',
  '...g..',
];

/* ── 4. Broad Paladin Cuirass (overlapping waist & hips seamlessly — ZERO gap!) ── */
const CUIRASS = [
  '...gBBBBGGg..',
  '..123443221..',
  '.123v443221..',
  '.12bBGG4321..',
  '.122bBG3221..',
  '.1222bB2211..',
  '.1222222211..',
  '.gBBGGGGGGg..',
  '.12bBGGbB21..',
  '.122bBB2211..',
  '..12211221...',
];
const CUIRASS_LEAN = [
  '....gBBBBGGg.',
  '...123443221.',
  '..123v443221.',
  '..12bBGG4321.',
  '.1222bBG3211.',
  '.12222bB221..',
  '.1222222211..',
  '..gBBGGGGGg..',
  '..12bBGGb21..',
  '...1221121...',
];

/* ── 5. Wine-Red Church Tabard (with worn bronze bell sigil & ash border) ── */
const TABARD = [
  '.aBBBBBBBa.',
  '.aRRRRRRRa.',
  '.arRBRRBRa.',
  '.arRBBBRra.',
  '.arRBBBRra.',
  '.arRBBBRra.',
  '.arRwRwrra.',
  '..arwrwra..',
  '..ar.r.ra..',
];
const TABARD_SWAY = [
  '.aBBBBBBBa.',
  '.aRRRRRRRa.',
  'arRBRRBRa..',
  'arRBBBRra..',
  'arRBBBRra..',
  'arRBBBRra..',
  'arRwRwrra..',
  'arwr.wra...',
];

/* ── 6. Thick Plated Thighs + Greaves + Sabatons (14 art px tall — connects directly into cuirass!) ── */
const LEG_STAND = [
  '.123321',
  '.123321',
  '.122211',
  '.23442.',
  '.23332.',
  '.gBGGg.',
  '.24432.',
  '.23321.',
  '.13321.',
  '.12211.',
  '.12211.',
  '123454.',
  'gBBBBG.',
];
const LEG_STEP = [
  '.123321',
  '.123321',
  '.23442.',
  '.gBGGg.',
  '.24432.',
  '.23321.',
  '.13321.',
  '.12211.',
  '123454.',
  'gBBBBG.',
];
const LEG_KNEEL_NEAR = [
  '.123321.',
  '.123321.',
  '.234421.',
  '.gBGGg1.',
  '.233321.',
  '.123321.',
  '.122111.',
];
const LEG_KNEEL_SHIN = [
  '122334422',
  'gBBBBGGg1',
];

/* ── 7. Gauntlet ── */
const GAUNTLET = [
  '.gBG.',
  '24542',
  '13431',
  '12221',
];

/* ── 8. Iconic Terraria Paladin's Hammer (Projectile_300!) ─────────────
   Bold double-headed flared steel warhammer, bright beveled rims,
   warm oxidized-bronze diamond boss collar & rune core, thick haft
   wrapped in wax leather, and bronze diamond pommel! */

/* 45° Diagonal — faithful recreation of Projectile_300.png (head upper-right, handle lower-left) */
const HAMMER_45 = [
  '........123432.....',
  '.......2345542.....',
  '......24554432g2...',
  '.....2455433bBGg...',
  '....2344332bBGYg2..',
  '....223322bBGG3452.',
  '.....2222bBGe455542',
  '.......11bBG345542.',
  '......1h1hBG24432..',
  '.....1hHx1g22332...',
  '....1hH11..2222....',
  '...1hx1............',
  '..1hH1.............',
  '.1hH1..............',
  '1hx1...............',
  'gBGg...............',
  'BGYg...............',
  '.gg................',
];

/* 0° Upright — head on top (broad flared twin faces), handle straight down */
const HAMMER_UP = [
  '..23443...34432..',
  '.2455432bB234542.',
  '.245543BGYB34552.',
  '.234432BGeB23442.',
  '..23322bBGb2233..',
  '...22221hh12222..',
  '.......1hH1......',
  '.......1x1.......',
  '.......1h1.......',
  '.......1H1.......',
  '.......1x1.......',
  '.......1h1.......',
  '.......1H1.......',
  '.......gBg.......',
  '......gBGYg......',
  '.......gBg.......',
];

/* 90° Horizontal — handle left, broad flared twin head on right */
const HAMMER_RIGHT = [
  '..........22222..',
  '.........2455432.',
  '.........2455432.',
  '.........2344322.',
  '.........123321..',
  '..........1bb1...',
  '.gBg.1hHxH1BGB1..',
  'gBGY1hHxHh1GeG1..',
  '.gBg.1hHxH1BGB1..',
  '..........1bb1...',
  '.........123321..',
  '.........2344322.',
  '.........2455432.',
  '.........2455432.',
  '..........22222..',
];

/* Compact vertical hammer planted on floor for idle vigil */
const HAMMER_PLANT = [
  '..2343..3432..',
  '.24554bB45542.',
  '.23443BG34432.',
  '..222bBGb222..',
  '......1H1.....',
  '......1x1.....',
  '......1h1.....',
  '......1H1.....',
  '......1x1.....',
  '......1h1.....',
  '......1H1.....',
  '......1h1.....',
  '......1H1.....',
  '......1h1.....',
  '......gBg.....',
  '.....gBGYg....',
  '......gBg.....',
];

/* Heavy dropped warhammer resting flat on the floor (stagger frames 1..2) */
const HAMMER_FLOOR = [
  '..23432.......23432..',
  '.2455432.....2345542.',
  'gB23321hHxHh122332Bg.',
  'BGY221hHxHhH12BGeBgB.',
  'gB23321hHxHh122332Bg.',
  '.2455432.....2345542.',
  '..23432.......23432..',
];

/* ── Helpers for organic cloth, dust plumes, arcs, and speed wakes ────── */
function drawCloak(cv, topX, topY, botY, sway, lenW = 9) {
  const h = max(1, botY - topY);
  for (let y = topY; y <= botY; y++) {
    const k = (y - topY) / h;
    const cx = topX - k * (2 + sway * 4.5) - sin(k * PI) * 1.4;
    const hw = 3.2 + k * (lenW * 0.44);
    for (let x = floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      if (k > 0.72) {
        const tooth = abs(((x * 0.7 + 10) % 2) - 1);
        if (k > 0.8 + tooth * 0.2) continue;
      }
      const u = (x - cx) / hw;
      const fold = sin(u * 4.5 + k * 2.2) > 0.25 ? 1 : 0;
      const col = u < -0.45 ? ASH[1] : fold ? ASH[3] : ASH[2];
      cv.put(x, y, col);
    }
  }
}

function drawDust(cv, x, y, count, spread, t = 0) {
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : i / (count - 1);
    const a = -PI * (0.12 + 0.76 * u);
    const d = 2 + t * spread;
    const px = round(x + cos(a) * d * 1.5);
    const py = min(48, round(y + sin(a) * d * 0.7));
    const r = t > 0.65 ? 1.2 : 1.7;
    cv.ellipse(px, py, r, r, (uu, vv) => (uu * uu + vv * vv < 0.45 ? ASH[4] : ASH[3]));
  }
}

function drawSpeedWake(cv, x, y, frame) {
  const rows = [
    [-11, 14 + (frame % 2) * 3, 2],
    [-5, 20 + ((frame + 1) % 2) * 4, 3],
    [1, 13 + (frame % 2) * 2, 2],
  ];
  for (const [dy, len, shade] of rows) {
    for (let dx = 0; dx < len; dx++) {
      const k = 1 - dx / len;
      if (k < 0.16) continue;
      const col = k > 0.65 ? ASH[shade + 1] : ASH[shade];
      cv.put(x - 10 - dx, y + dy, col);
      cv.put(x - 10 - dx, y + dy + 1, k > 0.5 ? ASH[shade] : ASH[shade - 1]);
    }
  }
}

/** Crisp, continuous motion swoosh arc (zero stray nubs, clean rounded outer edge). */
function drawArc(cv, cx, cy, r, a0, a1, width, rampArr) {
  const x0 = max(2, floor(cx - r - 2)), x1 = min(cv.w - 3, Math.ceil(cx + r + 2));
  const y0 = max(2, floor(cy - r - 2)), y1 = min(cv.h - 3, Math.ceil(cy + r + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx, dy = y - cy;
      const d = hypot(dx, dy);
      if (d > r - 0.1 || d < r - width) continue;
      let a = Math.atan2(dy, dx);
      while (a < a0) a += 2 * PI;
      while (a > a0 + 2 * PI) a -= 2 * PI;
      const k = (a - a0) / (a1 - a0);
      if (k < 0.02 || k > 0.98) continue;
      const thick = max(1.3, width * sin(PI * min(1, k * 0.85 + 0.05)));
      if (d < r - thick) continue;
      const idx = d > r - 1.3 && k > 0.35 ? 5 : k > 0.68 ? 4 : k > 0.35 ? 3 : 2;
      cv.put(x, y, rampArr[idx]);
    }
  }
}

function drawArmSeg(l, x0, y0, x1, y1) {
  const steps = max(abs(x1 - x0), abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const px = round(x0 + (x1 - x0) * k);
    const py = round(y0 + (y1 - y0) * k);
    l.put(px, py, IRON[3]);
    l.put(px, py - 1, IRON[4]);
    l.put(px, py + 1, IRON[2]);
  }
  stamp(l, x1 - 2, y1 - 1, GAUNTLET);
}

/* ── Compose one compact, monumental Paladin frame (72x52 half-res art px, feet on y = 49) ── */
const CX = 36;
const FLOOR = 50; // sabaton bottom lands at y=49, outline on y=50 (upscaled 2x => rows 100..101 flush with floor!)

function drawPaladin(cv, p) {
  const bx = CX + (p.dx || 0);
  const by = FLOOR + (p.dy || 0);
  const bob = p.bob || 0;
  const lean = p.lean || 0;
  // Compact heroic NPC_290 proportions: legs overlap cuirass/tabard cleanly with ZERO floating gap!
  const tall = p.tall ?? 33;
  const helmY = by - tall + bob;
  const torsoY = helmY + 8;       // overlaps helm neck by 2 art px
  const waistY = torsoY + 8;      // tabard sits flush under cuirass belt
  const hipY = by - 13;           // thighs start right inside cuirass/tabard!

  // Back tattered ash cloak
  if (!p.noCloak) {
    cv.part((l) => drawCloak(l, bx - 4 + round(lean * 0.3), torsoY + 1, min(FLOOR - 3, by - 4), p.sway || 0, 10));
  }

  // Far/back arm & weapon behind body when flagged
  if (p.hammer && p.hammer.back) {
    cv.part((l) => p.hammer.draw(l, bx, by, torsoY, lean, bob), { sep: true });
  }

  // Far leg (overlaps up under hip/tabard)
  if (p.farLeg) {
    cv.part((l) => p.farLeg(l, bx, by, hipY), { sep: true, dim: 1 });
  }

  // Near leg (overlaps up under hip/tabard)
  if (p.nearLeg) {
    cv.part((l) => p.nearLeg(l, bx, by, hipY), { sep: true });
  }

  // Back/far pauldron tucked behind chest edge
  if (!p.noFarPauldron) {
    cv.part((l) => stamp(l, bx + 2 + lean, torsoY - 1, PAULDRON_SMALL), { sep: true, dim: 1 });
  }

  // Broad Paladin armored cuirass (connects helm, shoulders, waist & thighs solidly!)
  cv.part((l) => stamp(l, bx - 6 + lean, torsoY, lean >= 2 ? CUIRASS_LEAN : CUIRASS), { sep: true });

  // Wine-red church tabard hanging cleanly from the waist belt between the thighs
  cv.part((l) => stamp(l, bx - 5 + round(lean * 0.4), waistY, p.tabardSway ? TABARD_SWAY : TABARD), { sep: true });

  // Twin tiny bronze bells hung from the Sexton's belt (sunken-church identity!)
  if (!p.noBells) {
    cv.part((l) => {
      l.put(bx - 3 + lean, waistY, BRONZE[3]);
      l.put(bx - 2 + lean, waistY, BRONZE[4]);
      l.put(bx - 3 + lean, waistY + 1, BRONZE[2]);
      l.put(bx + 2 + lean, waistY, BRONZE[3]);
      l.put(bx + 3 + lean, waistY, BRONZE[4]);
      l.put(bx + 2 + lean, waistY + 1, BRONZE[2]);
    });
  }

  // Under VFX (e.g. toll bronze crescent arc or charge speed wakes)
  if (p.under) cv.part((l) => p.under(l, bx, by, torsoY));

  // Tall iconic Paladin kite shield on the front flank (NPC_290!)
  if (p.shield !== false) {
    const sx = bx + (p.shieldX ?? 4) + lean;
    const sy = torsoY + (p.shieldY ?? -2);
    cv.part((l) => stamp(l, sx, sy, p.shieldSide ? SHIELD_SIDE : SHIELD), { sep: true });
  }

  // Iconic crested beak Paladin Helm sitting squarely atop the cuirass!
  const hStamp = p.helm === 'bow' ? HELM_BOW : p.helm === 'up' ? HELM_UP : p.lit === false ? HELM_IDLE : HELM_LIT;
  cv.part((l) => stamp(l, bx - 5 + (p.headX ?? 0) + lean, helmY + (p.headY ?? 0), hStamp, { noGlow: p.lit === false }), { sep: true });

  // Near armored arm + gauntlet
  if (p.arm) {
    cv.part((l) => p.arm(l, bx, torsoY, lean, bob), { sep: true });
  }

  // Foreground Paladin's Hammer (held cleanly IN the near gauntlet!)
  if (p.hammer && !p.hammer.back) {
    cv.part((l) => p.hammer.draw(l, bx, by, torsoY, lean, bob), { sep: true });
  }

  // Massive iconic Terraria Paladin domed pauldron on the near (left/back) shoulder!
  cv.part((l) => {
    const px = bx - 11 + (p.paulX ?? 0) + lean;
    const py = torsoY + (p.paulY ?? -1);
    stamp(l, px, py, p.paulCharge ? PAULDRON_CHARGE : PAULDRON_NEAR);
  }, { sep: true });

  // Foreground VFX (e.g. dust plumes)
  if (p.over) cv.part((l) => p.over(l, bx, by));
}

/* ── Sexton 34 frames (72 x 52 half-res art px) ───────────────────────── */
const SEXTON_CLIPS = {
  /* idle [0..3]: kneeling vigil facing the bell, head bowed, hammer planted upright in front */
  idle: [4, (cv, i) => {
    const br = [0, 0, 1, 1][i];
    drawPaladin(cv, {
      tall: 29, bob: br, lean: 1, helm: 'bow', lit: false,
      sway: 0.05 + sin(i * PI / 2) * 0.06,
      shieldX: 3, shieldY: 0, shieldSide: true,
      nearLeg: (l, bx, by) => {
        stamp(l, bx - 7, by - 7, LEG_KNEEL_NEAR);
        stamp(l, bx - 14, by - 2, LEG_KNEEL_SHIN, { flipX: true });
      },
      farLeg: (l, bx, by) => stamp(l, bx + 1, by - 10, LEG_STEP),
      hammer: {
        back: false,
        draw: (l, bx, by) => stamp(l, bx + 5, by - 17, HAMMER_PLANT),
      },
      arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 3 + ln, ty + 4, bx + 11, ty + 5 + br),
    });
  }],

  /* guard [4..7]: unmistakable Terraria Paladin F0/F9 broad-shouldered battle stance!
     Hammer rested back-high behind pauldron so helm visor, massive pauldron, tabard & kite shield ALL read cleanly! */
  guard: [4, (cv, i) => {
    const br = [0, 0, 1, 0][i];
    drawPaladin(cv, {
      tall: 33, bob: br, lean: 0, lit: true,
      sway: 0.1 + sin(i * PI / 2) * 0.08,
      shieldX: 5, shieldY: -2,
      nearLeg: (l, bx, by) => stamp(l, bx - 7, by - 13, LEG_STAND),
      farLeg: (l, bx, by) => stamp(l, bx + 0, by - 13, LEG_STAND),
      hammer: {
        back: true,
        draw: (l, bx, by, ty) => stamp(l, bx - 22, ty - 11 + br, HAMMER_45, { flipX: true }),
      },
      arm: (l, bx, ty) => drawArmSeg(l, bx - 4, ty + 4, bx - 9, ty + 3 + br),
    });
  }],

  /* walk [8..13]: heavy armored Paladin march matching NPC_290 F0-F8 weight */
  walk: [6, (cv, i) => {
    const bob = [0, -1, 0, 0, -1, 0][i];
    const nearOff = [-8, -5, -2, 1, -2, -5][i];
    const farOff = [1, -2, -5, -8, -5, -2][i];
    const nearUp = [0, 1, 1, 0, 0, 0][i];
    const farUp = [0, 0, 0, 0, 1, 1][i];
    drawPaladin(cv, {
      tall: 33, bob, lean: 1, lit: true, tabardSway: i % 2 === 1,
      sway: 0.4 + sin((i / 6) * 2 * PI) * 0.25,
      shieldX: 5 + (i % 3 === 0 ? 1 : 0), shieldY: -2,
      nearLeg: (l, bx, by) => stamp(l, bx + nearOff, by - (nearUp ? 11 : 13), nearUp ? LEG_STEP : LEG_STAND),
      farLeg: (l, bx, by) => stamp(l, bx + farOff, by - (farUp ? 11 : 13), farUp ? LEG_STEP : LEG_STAND),
      hammer: {
        back: true,
        draw: (l, bx, by, ty) => stamp(l, bx - 22 + (i % 2), ty - 11 + bob, HAMMER_45, { flipX: true }),
      },
      arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 4 + ln, ty + 4, bx - 9 + ln + (i % 2), ty + 3 + bob),
      over: i % 3 === 0 ? (l, bx, by) => drawDust(l, bx - 9, by - 2, 2, 2.5, 0.2) : null,
    });
  }],

  /* hammer [14..18]: throw animation (hands EMPTY — projectile is drawn by chMaul!) */
  hammer: [5, (cv, i) => {
    const poses = [
      { lean: -1, dx: -1, bob: 1, armX: -12, armY: 1, sx: 6, helm: null, tab: false },
      { lean: -2, dx: -3, bob: 2, armX: -16, armY: -2, sx: 6, helm: 'up', tab: true },
      { lean: 3, dx: 2, bob: 2, armX: 16, armY: 3, sx: 3, helm: null, tab: true },
      { lean: 2, dx: 2, bob: 1, armX: 14, armY: 1, sx: 4, helm: null, tab: true },
      { lean: 0, dx: 0, bob: 1, armX: 7, armY: 5, sx: 5, helm: null, tab: false },
    ][i];
    drawPaladin(cv, {
      tall: 33, dx: poses.dx, bob: poses.bob, lean: poses.lean, lit: true,
      helm: poses.helm, tabardSway: poses.tab,
      sway: i === 2 ? 0.85 : i === 1 ? -0.4 : 0.2,
      shieldX: poses.sx, shieldY: -2,
      nearLeg: (l, bx, by) => stamp(l, bx - 8 - (i === 2 ? 1 : 0), by - 13, LEG_STAND),
      farLeg: (l, bx, by) => stamp(l, bx + 1 + (i === 2 ? 2 : 0), by - (i === 1 ? 11 : 13), i === 1 ? LEG_STEP : LEG_STAND),
      arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 3 + ln, ty + 4, bx + poses.armX, ty + poses.armY),
      over: i === 2 ? (l, bx, by) => drawArc(l, bx + 4, by - 22, 15, -1.4, 0.5, 3, BONE) : null,
    });
  }],

  /* charge [19..24]: brutal shoulder & shield ram with speed wakes + dust! */
  charge: [6, (cv, i) => {
    if (i < 2) {
      drawPaladin(cv, {
        tall: 29 - i, dx: -3 - i, bob: 1, lean: 3 + i, helm: 'bow', lit: true,
        paulCharge: true, tabardSway: true, sway: -0.2,
        shieldX: 5, shieldY: -2,
        nearLeg: (l, bx, by) => stamp(l, bx - 10, by - 10, LEG_STEP),
        farLeg: (l, bx, by) => stamp(l, bx + 1, by - 10, LEG_STEP),
        hammer: {
          back: true,
          draw: (l, bx, by, ty, ln) => stamp(l, bx - 22 + ln, ty + 1, HAMMER_RIGHT, { flipX: true }),
        },
        arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 4 + ln, ty + 5, bx - 8 + ln, ty + 8),
        over: i === 1 ? (l, bx, by) => drawDust(l, bx - 12, by - 2, 3, 3.0, 0.3) : null,
      });
    } else {
      const k = i - 2;
      const off = [[-9, 2], [-5, -1], [-1, -6], [-6, 3]][k];
      drawPaladin(cv, {
        tall: 28, dx: 0, bob: k % 2, lean: 4, helm: 'bow', lit: true,
        paulCharge: true, tabardSway: true, sway: 1.0,
        shieldX: 6, shieldY: -2,
        under: (l, bx, by) => drawSpeedWake(l, bx, by - 14, i),
        nearLeg: (l, bx, by) => stamp(l, bx + off[0], by - 10 - (k % 2), LEG_STEP),
        farLeg: (l, bx, by) => stamp(l, bx + off[1], by - 10 - ((k + 1) % 2), LEG_STEP),
        hammer: {
          back: true,
          draw: (l, bx, by, ty, ln) => stamp(l, bx - 24 + ln, ty + 1 + (k % 2), HAMMER_RIGHT, { flipX: true }),
        },
        arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 3 + ln, ty + 5, bx - 8 + ln, ty + 8),
        over: (l, bx, by) => drawDust(l, bx - 14, by - 2, 3, 3.2, 0.25 + (k % 2) * 0.3),
      });
    }
  }],

  /* toll [25..29]: mighty overhead Paladin's Hammer slam ringing the great bell! */
  toll: [5, (cv, i) => {
    if (i === 0) {
      drawPaladin(cv, {
        tall: 33, bob: 0, lean: -1, helm: 'up', lit: true, sway: -0.15,
        shieldX: 5, shieldY: -1, shieldSide: true,
        nearLeg: (l, bx, by) => stamp(l, bx - 7, by - 13, LEG_STAND),
        farLeg: (l, bx, by) => stamp(l, bx + 1, by - 13, LEG_STAND),
        hammer: { back: false, draw: (l, bx, by, ty) => stamp(l, bx - 7, ty - 20, HAMMER_45) },
        arm: (l, bx, ty) => drawArmSeg(l, bx - 3, ty + 3, bx + 1, ty - 6),
      });
    } else if (i === 1) {
      // Peak overhead lift — safely inside y >= 2 (zero top-edge clipping!)
      drawPaladin(cv, {
        tall: 33, bob: 0, lean: -2, helm: 'up', lit: true, sway: -0.35,
        shieldX: 5, shieldY: -1, shieldSide: true,
        nearLeg: (l, bx, by) => stamp(l, bx - 8, by - 13, LEG_STAND),
        farLeg: (l, bx, by) => stamp(l, bx + 2, by - 11, LEG_STEP),
        hammer: { back: false, draw: (l, bx, by, ty) => stamp(l, bx - 9, max(2, ty - 22), HAMMER_UP) },
        arm: (l, bx, ty) => drawArmSeg(l, bx - 3, ty + 2, bx - 1, ty - 7),
      });
    } else if (i === 2) {
      // Sweeping downward slam — hammer handle connects cleanly to extended forward arm!
      drawPaladin(cv, {
        tall: 31, bob: 1, lean: 2, helm: null, lit: true, tabardSway: true, sway: 0.9,
        shieldX: 1, shieldY: -1, shieldSide: true,
        under: (l, bx, by) => drawArc(l, bx + 6, by - 21, 21, -1.85, 0.55, 5, BRONZE),
        nearLeg: (l, bx, by) => stamp(l, bx - 9, by - 13, LEG_STAND),
        farLeg: (l, bx, by) => stamp(l, bx + 3, by - 13, LEG_STAND),
        hammer: { back: false, draw: (l, bx, by, ty, ln) => stamp(l, bx + 7 + ln, ty - 2, HAMMER_RIGHT) },
        arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 3 + ln, ty + 4, bx + 11 + ln, ty + 6),
      });
    } else {
      const k = i - 3;
      drawPaladin(cv, {
        tall: 29, bob: 1 + k, lean: 3, helm: 'bow', lit: true, tabardSway: true, sway: k ? 0.1 : 0.5,
        shieldX: 0, shieldY: -1, shieldSide: true,
        nearLeg: (l, bx, by) => stamp(l, bx - 10, by - 10, LEG_STEP),
        farLeg: (l, bx, by) => stamp(l, bx + 3, by - 10, LEG_STEP),
        hammer: { back: false, draw: (l, bx, by, ty, ln) => stamp(l, bx + 8 + ln, by - 18, HAMMER_45, { flipY: true }) },
        arm: (l, bx, ty, ln) => drawArmSeg(l, bx - 3 + ln, ty + 4, bx + 12 + ln, ty + 9),
        over: (l, bx, by) => drawDust(l, bx + 20, by - 2, 4, 4.0, k ? 0.8 : 0.3),
      });
    }
  }],

  /* stagger [30..32]: parried! Hammer dropped flat on the floor behind him in frames 1..2 */
  stagger: [3, (cv, i) => {
    if (i > 0) {
      cv.part((l) => stamp(l, CX - 29, FLOOR - 8, HAMMER_FLOOR));
    }
    if (i === 0) {
      drawPaladin(cv, {
        tall: 32, dx: -2, bob: 0, lean: -3, helm: 'up', lit: true, sway: -0.7,
        shieldX: 6, shieldY: -2, shieldSide: true,
        nearLeg: (l, bx, by) => stamp(l, bx - 8, by - 13, LEG_STAND),
        farLeg: (l, bx, by) => stamp(l, bx + 2, by - 12, LEG_STEP),
        arm: (l, bx, ty) => drawArmSeg(l, bx - 4, ty + 3, bx - 12, ty - 4),
      });
    } else if (i === 1) {
      drawPaladin(cv, {
        tall: 29, dx: -1, bob: 1, lean: 1, helm: 'bow', lit: true, sway: 0.3,
        shieldX: 3, shieldY: 0, shieldSide: true,
        nearLeg: (l, bx, by) => {
          stamp(l, bx - 7, by - 7, LEG_KNEEL_NEAR);
          stamp(l, bx - 14, by - 2, LEG_KNEEL_SHIN, { flipX: true });
        },
        farLeg: (l, bx, by) => stamp(l, bx + 1, by - 10, LEG_STEP),
        arm: (l, bx, ty) => drawArmSeg(l, bx - 3, ty + 4, bx - 9, ty + 7),
        over: (l, bx, by) => drawDust(l, bx - 2, by - 2, 3, 2.5, 0.3),
      });
    } else {
      drawPaladin(cv, {
        tall: 27, dx: 0, bob: 1, lean: 2, helm: 'bow', lit: false, sway: 0.05,
        shieldX: 3, shieldY: 1, shieldSide: true,
        nearLeg: (l, bx, by) => {
          stamp(l, bx - 7, by - 7, LEG_KNEEL_NEAR);
          stamp(l, bx - 14, by - 2, LEG_KNEEL_SHIN, { flipX: true });
        },
        farLeg: (l, bx, by) => stamp(l, bx + 1, by - 10, LEG_STEP),
        arm: (l, bx, ty) => drawArmSeg(l, bx - 3, ty + 5, bx + 4, ty + 10),
      });
    }
  }],

  /* hurt [33]: sharp flinch behind shield & massive pauldron */
  hurt: [1, (cv) => {
    drawPaladin(cv, {
      tall: 32, dx: -2, bob: 1, lean: -2, helm: 'up', lit: true, sway: -0.5,
      shieldX: 5, shieldY: -2,
      nearLeg: (l, bx, by) => stamp(l, bx - 8, by - 13, LEG_STAND),
      farLeg: (l, bx, by) => stamp(l, bx + 1, by - 11, LEG_STEP),
      arm: (l, bx, ty) => drawArmSeg(l, bx - 4, ty + 4, bx - 10, ty + 1),
    });
  }],
};

/* ── Maul 8 spinning frames (36 x 36 half-res art px, exact Projectile_300!) ── */
function drawMaulSpinFrame(cv, i) {
  const ang = i * PI / 4;
  // Crisp bronze swoosh arc tucked cleanly close to the spinning hammer head (no stray nubs!)
  cv.part((l) => drawArc(l, 18, 18, 12.2, ang - 1.35, ang - 0.22, 2.8, BRONZE));
  // Crisp pixel-perfect hammer for all 8 eighth-turns!
  cv.part((l) => {
    switch (i) {
      case 0: stamp(l, 10, 10, HAMMER_RIGHT); break;
      case 1: stamp(l, 9, 9, HAMMER_45, { flipY: true }); break;
      case 2: stamp(l, 10, 10, HAMMER_UP, { flipY: true }); break;
      case 3: stamp(l, 9, 9, HAMMER_45, { flipX: true, flipY: true }); break;
      case 4: stamp(l, 10, 10, HAMMER_RIGHT, { flipX: true }); break;
      case 5: stamp(l, 9, 9, HAMMER_45, { flipX: true }); break;
      case 6: stamp(l, 10, 10, HAMMER_UP); break;
      case 7: stamp(l, 9, 9, HAMMER_45); break;
    }
  }, { sep: true });
}

/* ── Armour 49 frames (32 x 32 half-res art px, order matches ArmorPiece.shape in sexton.ts) ── */
const ARMOUR_STAMPS = [
  HELM_IDLE,        // 0: helm (8f)
  PAULDRON_NEAR,    // 1: pauldron (8f)
  CUIRASS,          // 2: cuirass (8f)
  HAMMER_45,        // 3: maul (8f)
  GAUNTLET,         // 4: gauntlet (8f)
  LEG_STAND,        // 5: greave (8f)
  TABARD,           // 6: tabard (1f)
];
const ARMOUR_KEYS = ['helm', 'pauldron', 'cuirass', 'maul', 'gauntlet', 'greave', 'tabard'];

/* ── Codixel cleanup + smoothEdge + rimLight + outline at half-res, then exact 2x upscale ── */
const known = new Set([INK, ...RAMPS.flat()]);

function finishHalfRes(cv, { floorClip = false, smooth = true, rimDir = [-1, -1] } = {}) {
  if (floorClip) {
    // Keep bottom 1 art-row clear so outline lands cleanly on row 50 (world y=100..101)
    for (let x = 0; x < cv.w; x++) {
      cv.c[(cv.h - 1) * cv.w + x] = -1;
      cv.g[(cv.h - 1) * cv.w + x] = 0;
    }
  }
  const origGlow = cv.g.slice();

  let b = cv.toBuf();
  b = P.cleanup(b, { tol: 18, keepLone: true });
  if (smooth) b = P.smoothEdge(b, { fill: true });
  b = P.rimLight(b, IRON_HEX, { dir: rimDir, steps: 1 });
  b = P.rimLight(b, BRONZE_HEX, { dir: rimDir, steps: 1 });
  b = P.outline(b, hexStr(INK), { corners: false });

  // Center back into original (cv.w, cv.h) frame since P.outline expands by +2x+2
  const out = new Canvas(cv.w, cv.h);
  for (let y = 0; y < cv.h; y++) {
    for (let x = 0; x < cv.w; x++) {
      const sp = b.px[(y + 1) * b.w + (x + 1)];
      if ((sp >>> 24) < 128) continue;
      const rgb = ((sp & 0xff) << 16) | (sp & 0xff00) | ((sp >> 16) & 0xff);
      out.put(x, y, known.has(rgb) ? rgb : INK, origGlow[y * cv.w + x] ? 1 : 0);
    }
  }
  return out;
}

function buildSheet(key, halfW, halfH, clipDefs, { floorClip = false, smooth = true, hit = [0, 0] } = {}) {
  const names = Object.keys(clipDefs);
  const frameCount = names.reduce((s, k) => s + clipDefs[k][0], 0);
  const halfSheet = new P.Buf(halfW * 4, halfH * frameCount);
  const clips = {};
  const frames = [];
  let row = 0;
  let edgeWarn = 0;

  for (const name of names) {
    const [count, draw] = clipDefs[name];
    clips[name] = [row, count];
    for (let i = 0; i < count; i++, row++) {
      const raw = new Canvas(halfW, halfH);
      draw(raw, i);
      const fin = finishHalfRes(raw, { floorClip, smooth });
      frames.push([name, i, fin]);

      const rimFront = fin.rim(1);
      const rimBack = fin.rim(-1);
      for (let y = 0; y < halfH; y++) {
        for (let x = 0; x < halfW; x++) {
          const j = y * halfW + x;
          const c = fin.c[j];
          if (c < 0) continue;
          const Y = row * halfH + y;
          halfSheet.px[Y * halfSheet.w + x] = pack(c);
          if (rimFront[j]) halfSheet.px[Y * halfSheet.w + halfW + x] = 0xffffffff;
          if (rimBack[j]) halfSheet.px[Y * halfSheet.w + halfW * 2 + x] = 0xffffffff;
          if (fin.g[j]) halfSheet.px[Y * halfSheet.w + halfW * 3 + x] = pack(c);
        }
      }
      for (let x = 0; x < halfW; x++) if (fin.at(x, 0) >= 0) { edgeWarn++; console.log(`  ! edge top: ${key} ${name}${i}`); break; }
      for (let y = 0; y < halfH; y++) if (fin.at(0, y) >= 0 || fin.at(halfW - 1, y) >= 0) { edgeWarn++; console.log(`  ! edge side: ${key} ${name}${i}`); break; }
    }
  }

  // Exact 2x nearest-neighbor upscale -> GUARANTEED 100.0% 2x2 uniform blocks!
  const finalBuf = halfSheet.scaled(2);
  fs.mkdirSync(OUT, { recursive: true });
  P.save(finalBuf, path.join(OUT, `${key}.png`));

  let blocks = 0, uniform = 0;
  for (let y = 0; y < finalBuf.h; y += 2) {
    for (let x = 0; x < finalBuf.w; x += 2) {
      const a = finalBuf.px[y * finalBuf.w + x];
      const b = finalBuf.px[y * finalBuf.w + x + 1];
      const c = finalBuf.px[(y + 1) * finalBuf.w + x];
      const d = finalBuf.px[(y + 1) * finalBuf.w + x + 1];
      if ((a | b | c | d) === 0) continue;
      blocks++;
      if (a === b && a === c && a === d) uniform++;
    }
  }
  const pct = (100 * uniform / max(1, blocks)).toFixed(2);
  console.log(`ch${key[0].toUpperCase() + key.slice(1)}: ${finalBuf.w}x${finalBuf.h} (fw=${halfW * 2}, fh=${halfH * 2}, frames=${frameCount}, cols=4) | 2x2 uniformity=${pct}% (${uniform}/${blocks}) | edgeWarn=${edgeWarn}`);
  if (uniform !== blocks) throw new Error(`${key}: NOT 100% 2x2 uniform!`);
  return { frames, finalBuf, clips, hit };
}

/* ── Build all 3 sheets ───────────────────────────────────────────────── */
const sextonRes = buildSheet('sexton', 72, 52, SEXTON_CLIPS, { floorClip: true, smooth: true, hit: [32, 44] });
const maulRes = buildSheet('maul', 36, 36, { spin: [8, drawMaulSpinFrame] }, { smooth: false, hit: [22, 22] });
const armourClips = Object.fromEntries(
  ARMOUR_KEYS.map((k, n) => [k, [n === 6 ? 1 : 8, (cv, i) => {
    cv.part((l) => {
      if (n === 6) stamp(l, 10, 12, ARMOUR_STAMPS[n]);
      else if (n === 3) {
        switch (i) {
          case 0: stamp(l, 8, 8, HAMMER_RIGHT); break;
          case 1: stamp(l, 6, 6, HAMMER_45, { flipY: true }); break;
          case 2: stamp(l, 8, 8, HAMMER_UP, { flipY: true }); break;
          case 3: stamp(l, 6, 6, HAMMER_45, { flipX: true, flipY: true }); break;
          case 4: stamp(l, 8, 8, HAMMER_RIGHT, { flipX: true }); break;
          case 5: stamp(l, 6, 6, HAMMER_45, { flipX: true }); break;
          case 6: stamp(l, 8, 8, HAMMER_UP); break;
          case 7: stamp(l, 6, 6, HAMMER_45); break;
        }
      } else {
        stampRotated(l, 16, 16, ARMOUR_STAMPS[n], i * PI / 4, { noGlow: true });
      }
    });
  }]])
);
const armourRes = buildSheet('armour', 32, 32, armourClips, { smooth: false, hit: [16, 16] });

/* ── Optional contact/comparison sheets ───────────────────────────────── */
const args = process.argv.slice(2);
const si = args.indexOf('--sheets');
if (si >= 0 && args[si + 1]) {
  const dir = path.resolve(args[si + 1]);
  fs.mkdirSync(dir, { recursive: true });

  const flipH = (buf) => {
    const out = new P.Buf(buf.w, buf.h);
    for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) out.px[y * buf.w + (buf.w - 1 - x)] = buf.px[y * buf.w + x];
    return out;
  };
  const items = [
    { buf: flipH(P.crop(refNpc, 0, 0, 66, 68)), label: 'ORIG NPC290 F0 2X', scale: 2 },
    { buf: P.crop(sextonRes.finalBuf, 0, 4 * 104, 144, 104), label: 'NEW GUARD S2 2X', scale: 2 },
    { buf: flipH(P.crop(refNpc, 0, 9 * 68, 66, 68)), label: 'ORIG NPC290 F9 2X', scale: 2 },
    { buf: P.crop(sextonRes.finalBuf, 0, 0, 144, 104), label: 'NEW IDLE S2 2X', scale: 2 },
    { buf: refProj, label: 'ORIG PROJ300 3X', scale: 3 },
    { buf: P.crop(maulRes.finalBuf, 0, 5 * 72, 72, 72), label: 'NEW MAUL 45 2X', scale: 2 },
    { buf: P.crop(sextonRes.finalBuf, 0, 16 * 104, 144, 104), label: 'NEW HAMMER2', scale: 2 },
    { buf: P.crop(sextonRes.finalBuf, 0, 27 * 104, 144, 104), label: 'NEW TOLL2', scale: 2 },
    { buf: P.crop(sextonRes.finalBuf, 0, 21 * 104, 144, 104), label: 'NEW CHARGE2', scale: 2 },
    { buf: P.crop(sextonRes.finalBuf, 0, 31 * 104, 144, 104), label: 'NEW STAGGER1', scale: 2 },
    { buf: P.crop(armourRes.finalBuf, 0, 0 * 64, 64, 64), label: 'ARM HELM', scale: 2 },
    { buf: P.crop(armourRes.finalBuf, 0, 8 * 64, 64, 64), label: 'ARM PAULDRON', scale: 2 },
  ];
  P.save(P.sheet(items, { cols: 4, gap: 6 }), path.join(dir, 'compare_paladin_vs_sexton.png'));

  const allS = sextonRes.frames.map(([k, i], idx) => ({
    buf: P.crop(sextonRes.finalBuf, 0, idx * 104, 144, 104),
    label: `${k.toUpperCase()}${i}`,
    scale: 1,
  }));
  P.save(P.sheet(allS, { cols: 6, gap: 4 }), path.join(dir, 'all_sexton_frames.png'));

  const allM = maulRes.frames.map(([k, i], idx) => ({
    buf: P.crop(maulRes.finalBuf, 0, idx * 72, 72, 72),
    label: `MAUL${i}`,
    scale: 2,
  }));
  P.save(P.sheet(allM, { cols: 4, gap: 4 }), path.join(dir, 'all_maul_frames.png'));
}
