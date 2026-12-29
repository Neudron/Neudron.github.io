/* The duel's things on the cloth: cards, the stake, the speech box, the two answers. Everything is baked once into
   small canvases and blitted; `paint` draws one View (js/mage/duel.ts) on a 640x360 context over the table. */
import type { View } from './duel.ts';

type Ctx2D = CanvasRenderingContext2D;
export const CW = 38, CH = 60, SW = 21, SH = 30;
const OUT = '#120b14', FACE = '#c0b298', EDGE = '#d6cab2', EDGE_HI = '#e4dac4', EDGE_LO = '#988870', FLECK = '#ae9e84', FLECK_HI = '#cec0a6', INK = '#3a1c28', WAXC = '#7a6664', WICK = '#962c28', FIRE = '#c45c34';
const BONE = '#e8e0dc', GOLD = '#f0d6aa', RED = '#d8485a';

/* roman numerals as strokes: I 2 px, V and X 5 px, one px apart. 7 px high. */
const G: Record<string, string[]> = {
  I: ['##', '##', '##', '##', '##', '##', '##'],
  V: ['#...#', '#...#', '#...#', '##.##', '.#.#.', '.###.', '..#..'],
  X: ['#...#', '##.##', '.###.', '..#..', '.###.', '##.##', '#...#'],
};
const NUM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const ROWS = [[], [1], [2], [3], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4], [5, 4]];
/* the moth that eats the IX: two feelers, pale upper wings with an eye on each, small lower wings */
const MOTH = [
  '...o.........o...',
  '....o.......o....',
  '.oooo.o...o.oooo.',
  'owwwwo.o.o.owwwwo',
  'owWWwwo.b.owwWWwo',
  'owWowwwobowwwoWwo',
  '.owwwwwwbwwwwwwo.',
  '..oowwwobowwwoo..',
  '...owwo.b.owwo...',
  '..owwwo.b.owwwo..',
  '..owwo..b..owwo..',
  '...oo.......oo...',
];
const MOTHC: Record<string, string> = { o: INK, w: '#8a6a68', W: '#f2e8d2', b: INK };
const KEY = ['..GGGG..........', '.GggggG.........', 'Gg.kk.gGGGGGGGGG', 'Gg.kk.gggggggggg', '.GggggG....gg.gg', '..GGGG.....gg.gg'];

export const numeralWidth = (n: number): number => [...NUM[n]].reduce((w, ch) => w + G[ch][0].length + 1, -1);

function rows(c: Ctx2D, art: string[], x: number, y: number, col: (ch: string) => string | undefined): void {
  art.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const k = col(r[i]); if (k) { c.fillStyle = k; c.fillRect(x + i, y + j, 1, 1); } } });
}
function numeral(c: Ctx2D, n: number, x: number, y: number, col: string): void {
  for (const ch of NUM[n]) { rows(c, G[ch], x, y, (p) => (p === '#' ? col : undefined)); x += G[ch][0].length + 1; }
}
const rect = (c: Ctx2D, x: number, y: number, w: number, h: number, col: string): void => { c.fillStyle = col; c.fillRect(x, y, w, h); };
function sheet(w: number, h: number): [HTMLCanvasElement, Ctx2D] {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  return [cv, cv.getContext('2d')!];
}
/** the card's blank: dark edge with the four corners cut, 1 px worn bevel, face */
function blank(c: Ctx2D, w: number, h: number, rim: string, rimHi: string, rimLo: string, face: string): void {
  rect(c, 1, 0, w - 2, h, OUT); rect(c, 0, 1, w, h - 2, OUT);
  rect(c, 1, 1, w - 2, h - 2, rim);
  /* 1 px worn bevel: light along top/left, shade along bottom/right */
  rect(c, 1, 1, w - 2, 1, rimHi); rect(c, 1, 1, 1, h - 2, rimHi);
  rect(c, 2, h - 2, w - 3, 1, rimLo); rect(c, w - 2, 2, 1, h - 3, rimLo);
  rect(c, 2, 2, w - 4, h - 4, face);
  /* subtle inner worn corner nicks */
  rect(c, 2, 2, 1, 1, rim); rect(c, w - 3, h - 3, 1, 1, rimLo);
}
const grain = (x: number, y: number, s: number): number => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147001325)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) % 100; };
/** a little candle on a card: the flame, then the body, 3 wide, foot at (x, y) */
function pip(c: Ctx2D, x: number, y: number, tall: number): void {
  rect(c, x - 1, y - tall, 3, tall, WAXC); rect(c, x - 1, y - tall, 1, tall, '#8c7874');
  rect(c, x, y - tall - 4, 1, 1, FIRE); rect(c, x - 1, y - tall - 3, 3, 2, WICK); rect(c, x, y - tall - 3, 1, 2, FIRE);
}
function face(n: number): HTMLCanvasElement {
  const [cv, c] = sheet(CW, CH);
  blank(c, CW, CH, EDGE, EDGE_HI, EDGE_LO, FACE);
  /* parchment grain + faint worn bottom/right edge shading */
  for (let j = 2; j < CH - 2; j++) for (let i = 2; i < CW - 2; i++) {
    const g = grain(i, j, n * 17 + 3);
    if (g < 8 || (j >= CH - 4 && g < 38) || (i >= CW - 4 && g < 32)) rect(c, i, j, 1, 1, FLECK);
    else if (g > 93 || (j <= 3 && g > 76) || (i <= 3 && g > 78)) rect(c, i, j, 1, 1, FLECK_HI);
    else if ((i * 7 + j * 3 + n) % 47 === 0) rect(c, i, j, 1, 1, FLECK);
  }
  numeral(c, n, 4, 5, INK);
  if (n === 1) { rows(c, MOTH, 17, 12, (p) => MOTHC[p]); pip(c, 13, 50, 12); return cv; }
  const lay = ROWS[n];
  lay.forEach((m, r) => { for (let q = 0; q < m; q++) pip(c, Math.round(19 + (q - (m - 1) / 2) * 6), lay.length === 1 ? 46 : 34 + r * 18, 9); });
  return cv;
}
/** half size, dim, lying burnt: the numeral first, so a card laid twice is seen at a glance */
function small(n: number): HTMLCanvasElement {
  const [cv, c] = sheet(SW, SH);
  blank(c, SW, SH, '#8a7e6c', '#9c907c', '#584e42', '#766a5c');
  for (let j = 2; j < SH - 2; j++) for (let i = 2; i < SW - 2; i++) {
    const g = grain(i, j, n * 29 + 7);
    if (g < 10) rect(c, i, j, 1, 1, '#685c4e');
    else if (g > 93) rect(c, i, j, 1, 1, '#847868');
  }
  numeral(c, n, Math.floor((SW - numeralWidth(n)) / 2), 4, '#140910');
  if (n === 1) rows(c, ['o.....o', 'oo.o.oo', 'ooooooo', '.o.o.o.'], 7, 17, (p) => (p === 'o' ? '#2a1620' : undefined));
  else ROWS[n].forEach((m, r, all) => { for (let q = 0; q < m; q++) { const x = 10 + Math.round((q - (m - 1) / 2) * 3), y = all.length === 1 ? 22 : 19 + r * 7; rect(c, x, y - 4, 1, 1, '#8a3a28'); rect(c, x, y - 3, 1, 4, '#3a2a30'); } });
  return cv;
}
function back(): HTMLCanvasElement {
  const [cv, c] = sheet(CW, CH);
  blank(c, CW, CH, '#8a4650', '#a45a64', '#34141e', '#4e222e');
  for (let j = 3; j < CH - 3; j++) for (let i = 3; i < CW - 3; i++) if ((i + j) % 6 === 0 || (i - j + 60) % 6 === 0) rect(c, i, j, 1, 1, '#70343a');
  return cv;
}
let bank: { face: HTMLCanvasElement[]; small: HTMLCanvasElement[]; back: HTMLCanvasElement } | null = null;
export function art() {
  if (!bank) bank = { face: NUM.map((_, n) => (n ? face(n) : sheet(1, 1)[0])), small: NUM.map((_, n) => (n ? small(n) : sheet(1, 1)[0])), back: back() };
  return bank;
}

function frameRect(c: Ctx2D, x: number, y: number, w: number, h: number, col: string): void {
  rect(c, x, y - 2, w, 1, col); rect(c, x, y + h + 1, w, 1, col); rect(c, x - 2, y, 1, h, col); rect(c, x + w + 1, y, 1, h, col);
  rect(c, x - 1, y - 1, 1, 1, col); rect(c, x + w, y - 1, 1, 1, col); rect(c, x - 1, y + h, 1, 1, col); rect(c, x + w, y + h, 1, 1, col);
}

/* the black box with the bone line. Its text is wrapped once per change */
const FONT = '16px "Pixelify Sans", monospace';
const EYES = [309, 331], said: string[] = [];
let wrapped: string[] = [];
function box(c: Ctx2D, x: number, y: number, w: number, h: number): void {
  rect(c, x, y, w, h, '#000'); rect(c, x + 2, y + 2, w - 4, h - 4, BONE); rect(c, x + 4, y + 4, w - 8, h - 8, '#000');
}
function speech(c: Ctx2D, lines: readonly string[]): void {
  let same = said.length === lines.length;
  for (let i = 0; same && i < lines.length; i++) same = said[i] === lines[i];
  c.font = FONT; c.textBaseline = 'top'; c.textAlign = 'left';
  if (!same) {
    said.length = 0; wrapped = [];
    for (const s of lines) {
      said.push(s);
      let cur = '';
      for (const word of s.split(' ')) {
        const next = cur ? cur + ' ' + word : word;
        if (cur && c.measureText(next).width > 196) { wrapped.push(cur); cur = '  ' + word; } else cur = next;
      }
      wrapped.push(cur);
    }
  }
  if (!wrapped.length) return;
  box(c, 418, 6, 216, 14 + wrapped.length * 17);
  c.fillStyle = BONE;
  for (let i = 0; i < wrapped.length; i++) c.fillText(wrapped[i], 428, 13 + i * 17);
}
/** one answer: the key in a bone cap, then the words */
function answer(c: Ctx2D, x: number, y: number, w: number, key: string, words: string, lit: boolean): void {
  box(c, x, y, w, 26);
  rect(c, x + 8, y + 6, 14, 14, lit ? GOLD : BONE);
  c.font = FONT; c.textBaseline = 'top'; c.textAlign = 'center'; c.fillStyle = '#000'; c.fillText(key, x + 15, y + 5);
  c.textAlign = 'left'; c.fillStyle = lit ? GOLD : BONE; c.fillText(words, x + 28, y + 5);
}

/** dark contact shadow under every duel card, slightly offset further when lifted */
function shadow(c: Ctx2D, img: HTMLCanvasElement, x: number, y: number, squash: number, lifted: boolean): void {
  const w = Math.max(1, Math.round(img.width * squash)), h = img.height;
  const cx = Math.round(x + (img.width - w) / 2), cy = Math.round(y);
  const dx = lifted ? 3 : 2, dy = lifted ? 5 : 2;
  c.fillStyle = '#07020a';
  c.globalAlpha = lifted ? 0.36 : 0.48;
  c.fillRect(cx + dx + 1, cy + dy, Math.max(1, w - 2), h);
  c.fillRect(cx + dx, cy + dy + 1, w, Math.max(1, h - 2));
  /* tight underside anchor */
  c.globalAlpha = lifted ? 0.24 : 0.58;
  c.fillRect(cx + 1, cy + h, Math.max(1, w - 1), lifted ? 2 : 1);
  c.globalAlpha = 1;
}
function card(c: Ctx2D, img: HTMLCanvasElement, x: number, y: number, squash = 1): void {
  const w = Math.max(1, Math.round(img.width * squash));
  c.drawImage(img, Math.round(x + (img.width - w) / 2), Math.round(y), w, img.height);
}
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** loss ending: one fading wick ember at flames[0] (302, 67) casting a faint broken rim across the mage's hat and hood */
function drawLossEmber(c: Ctx2D, fade: number): void {
  const power = Math.max(0.28, 1 - fade * 0.58);
  const pulse = 0.92 + Math.sin(fade * 26) * 0.08;
  const p = power * pulse;
  const ex = 302, ey = 67;
  /* faint organic rim light where the lone ember catches the hat fold, hood arch, and left shoulder */
  const rims: [number, number, number, string][] = [
    /* curved hat tip & brim facing the ember */
    [289, 54, 1, '#2a1820'], [290, 56, 1, '#341c22'], [292, 58, 1, '#3c2024'], [293, 60, 2, '#442426'],
    [295, 62, 2, '#4e2826'], [296, 64, 2, '#5a2d28'], [297, 66, 2, '#643228'], [299, 68, 2, '#6c382a'],
    [304, 65, 2, '#4a2624'], [306, 67, 2, '#3d2022'], [308, 69, 3, '#331c20'], [311, 71, 3, '#2a181e'],
    [294, 71, 14, '#361e22'], [291, 73, 18, '#28161d'], [288, 75, 10, '#1e121a'], [304, 75, 9, '#1b1118'],
    /* faint hood brow & cheek drape */
    [286, 82, 5, '#241720'], [283, 86, 3, '#1f141c'], [281, 91, 2, '#1b121a'], [279, 97, 2, '#181018'],
    [314, 82, 8, '#1e131b'], [324, 85, 5, '#191118'], [330, 90, 3, '#160f16'],
    /* faint hint of white beard tips below the dark hood hollow */
    [304, 118, 4, '#1b161e'], [310, 117, 5, '#1e1820'], [318, 118, 4, '#19141c'],
    [300, 122, 2, '#18141b'], [307, 123, 3, '#1b161e'], [315, 122, 2, '#17131a'],
  ];
  for (const [rx, ry, rw, col] of rims) {
    c.globalAlpha = 0.72 * p;
    rect(c, rx, ry, rw, 1, col);
  }
  /* tiny melted wax stub beneath the dying wick */
  c.globalAlpha = 0.85 * p;
  rect(c, ex - 2, ey + 1, 5, 5, '#2a2224');
  rect(c, ex - 1, ey + 1, 3, 2, '#4a3c3a');
  rect(c, ex - 1, ey + 1, 2, 1, '#6c564c');
  /* single Bayer-dithered dying ember glow (radius 9 px, no smooth gradient) */
  for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
    const d = Math.hypot(dx, dy);
    if (d > 9) continue;
    const k = (1 - d / 9) * p;
    const b = (BAYER4[((ey + dy) & 3) * 4 + ((ex + dx) & 3)] + 0.5) / 16;
    if (k * 0.92 > b) {
      c.globalAlpha = k > 0.52 ? 0.58 : k > 0.28 ? 0.34 : 0.18;
      rect(c, ex + dx, ey + dy, 1, 1, k > 0.55 ? '#c45c34' : k > 0.3 ? '#863022' : '#4a1b1c');
    }
  }
  c.globalAlpha = 1;
  /* ember core */
  rect(c, ex - 1, ey - 1, 3, 2, '#962c28');
  rect(c, ex, ey - 1, 1, 2, p > 0.45 ? '#e8964c' : '#c45c34');
  if (p > 0.32) rect(c, ex, ey - 1, 1, 1, '#fcecc8');
  /* faint rising smoke specks */
  const rise = Math.floor(fade * 24);
  c.globalAlpha = 0.42 * p;
  rect(c, ex + (rise & 1), ey - 4 - (rise % 8), 1, 1, '#6e6478');
  rect(c, ex - 1 + ((rise + 1) & 1), ey - 8 - ((rise + 3) % 10), 1, 1, '#584e64');
  rect(c, ex + ((rise + 2) & 1), ey - 13 - ((rise + 5) % 12), 1, 1, '#3f3849');
  c.globalAlpha = 1;
}

function drawCard(c: Ctx2D, A: ReturnType<typeof art>, s: View['cards'][number], lifted: boolean): void {
  const img = s.small ? A.small[s.n] : s.up ? A.face[s.n] : A.back;
  shadow(c, img, s.x, s.y, s.squash, lifted);
  card(c, img, s.x, s.y, s.squash);
  if (s.shade) { c.globalAlpha = s.shade; rect(c, Math.round(s.x), Math.round(s.y), img.width, img.height, '#0a050f'); c.globalAlpha = 1; }
  if (s.rim) frameRect(c, Math.round(s.x), Math.round(s.y), img.width, img.height, s.rim === 2 ? RED : GOLD);
}

/** everything of the duel that is not him or his table */
export function paint(c: Ctx2D, v: View): void {
  const A = art();
  c.imageSmoothingEnabled = false;
  if (v.black < 1) {
    if (v.splash >= 0) {   /* the drop goes on from the beard's tip to the cloth and lies there: he lied */
      if (v.splash < 1) { const y = 216 + Math.round(v.splash * v.splash * 14); rect(c, 319, y - 3, 3, 5, OUT); rect(c, 320, y - 2, 1, 4, '#fff4da'); }
      else { rect(c, 313, 229, 15, 4, OUT); rect(c, 315, 229, 11, 2, '#efe4cc'); rect(c, 317, 228, 6, 1, '#fff4da'); rect(c, 314, 231, 13, 1, '#b8ac94'); rect(c, 310, 228, 2, 2, '#efe4cc'); rect(c, 329, 230, 2, 2, '#efe4cc'); }
    }
    /* draw non-lifted cards first, then the player's lifted selected hand card on top of table slots */
    for (let i = 0; i < v.cards.length; i++) {
      const s = v.cards[i];
      if (!s.on || (i < 9 && s.y < 292)) continue;
      drawCard(c, A, s, false);
    }
    for (let i = 0; i < 9 && i < v.cards.length; i++) {
      const s = v.cards[i];
      if (s.on && s.y < 292) drawCard(c, A, s, true);
    }
  }
  if (v.black > 0) { c.globalAlpha = v.black; rect(c, 0, 0, 640, 360, '#000'); c.globalAlpha = 1; }
  if (v.loseFade >= 0 && v.black > 0.25) drawLossEmber(c, v.loseFade);
  if (v.eyes) for (const x of EYES) { rect(c, x - 1, 100, 3, 3, '#de8248'); rect(c, x, 97, 1, 4, '#de8248'); rect(c, x, 100, 1, 2, '#fcecc8'); }
  if (v.ask) { answer(c, 170, 318, 108, v.keys.ok, v.words.go, false); answer(c, 290, 318, 180, v.keys.call, v.words.call, v.hover === 'call'); }
  if (v.key >= 0) {   /* out of his beard, to you */
    const x = 304, y = 176 + Math.round((1 - (1 - v.key) * (1 - v.key)) * 42);
    for (let j = 0; j < KEY.length; j++) for (let i = 0; i < KEY[j].length; i++) { const k = KEY[j][i]; if (k !== '.') rect(c, x + i * 2, y + j * 2, 2, 2, k === 'G' ? GOLD : k === 'g' ? '#b08a4a' : OUT); }
  }
  speech(c, v.say);
}
