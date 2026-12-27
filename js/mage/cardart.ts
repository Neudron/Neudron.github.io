/* The duel's things on the cloth: cards, the stake, the speech box, the two answers. Everything is baked once into
   small canvases and blitted; `paint` draws one View (js/mage/duel.ts) on a 640x360 context over the table. */
import type { View } from './duel.ts';

type Ctx2D = CanvasRenderingContext2D;
export const CW = 42, CH = 60, SW = 21, SH = 30;
const OUT = '#120b14', FACE = '#c2b49a', EDGE = '#d6cab2', FLECK = '#b4a48c', INK = '#3a1c28', WAXC = '#7a6664', WICK = '#962c28', FIRE = '#c45c34';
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
/** the card's blank: dark edge with the four corners cut, pale rim, face */
function blank(c: Ctx2D, w: number, h: number, rim: string, face: string): void {
  rect(c, 1, 0, w - 2, h, OUT); rect(c, 0, 1, w, h - 2, OUT);
  rect(c, 1, 1, w - 2, h - 2, rim); rect(c, 2, 2, w - 4, h - 4, face);
}
/** a little candle on a card: the flame, then the body, 3 wide, foot at (x, y) */
function pip(c: Ctx2D, x: number, y: number, tall: number): void {
  rect(c, x - 1, y - tall, 3, tall, WAXC); rect(c, x - 1, y - tall, 1, tall, '#8c7874');
  rect(c, x, y - tall - 4, 1, 1, FIRE); rect(c, x - 1, y - tall - 3, 3, 2, WICK); rect(c, x, y - tall - 3, 1, 2, FIRE);
}
function face(n: number): HTMLCanvasElement {
  const [cv, c] = sheet(CW, CH);
  blank(c, CW, CH, EDGE, FACE);
  for (let j = 4; j < CH - 4; j++) for (let i = 4; i < CW - 4; i++) if ((i * 7 + j * 3) % 41 === 0) rect(c, i, j, 1, 1, FLECK);
  numeral(c, n, 5, 5, INK);
  if (n === 1) { rows(c, MOTH, 20, 12, (p) => MOTHC[p]); pip(c, 16, 50, 12); return cv; }
  const lay = ROWS[n];
  lay.forEach((m, r) => { for (let q = 0; q < m; q++) pip(c, Math.round(21 + (q - (m - 1) / 2) * 7), lay.length === 1 ? 46 : 34 + r * 18, 9); });
  return cv;
}
/** half size, dim, lying burnt: the numeral first, so a card laid twice is seen at a glance */
function small(n: number): HTMLCanvasElement {
  const [cv, c] = sheet(SW, SH);
  blank(c, SW, SH, '#8a7e6c', '#766a5c');
  numeral(c, n, Math.floor((SW - numeralWidth(n)) / 2), 4, '#140910');
  if (n === 1) rows(c, ['o.....o', 'oo.o.oo', 'ooooooo', '.o.o.o.'], 7, 17, (p) => (p === 'o' ? '#2a1620' : undefined));
  else ROWS[n].forEach((m, r, all) => { for (let q = 0; q < m; q++) { const x = 10 + Math.round((q - (m - 1) / 2) * 3), y = all.length === 1 ? 22 : 19 + r * 7; rect(c, x, y - 4, 1, 1, '#8a3a28'); rect(c, x, y - 3, 1, 4, '#3a2a30'); } });
  return cv;
}
function back(): HTMLCanvasElement {
  const [cv, c] = sheet(CW, CH);
  blank(c, CW, CH, '#8a4650', '#4e222e');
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

function card(c: Ctx2D, img: HTMLCanvasElement, x: number, y: number, squash = 1): void {
  const w = Math.max(1, Math.round(img.width * squash));
  c.drawImage(img, Math.round(x + (img.width - w) / 2), Math.round(y), w, img.height);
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
    for (let i = 0; i < v.cards.length; i++) {
      const s = v.cards[i];
      if (!s.on) continue;
      const img = s.small ? A.small[s.n] : s.up ? A.face[s.n] : A.back;
      card(c, img, s.x, s.y, s.squash);
      if (s.shade) { c.globalAlpha = s.shade; rect(c, Math.round(s.x), Math.round(s.y), img.width, img.height, '#0a050f'); c.globalAlpha = 1; }
      if (s.rim) frameRect(c, Math.round(s.x), Math.round(s.y), img.width, img.height, s.rim === 2 ? RED : GOLD);
    }
  }
  if (v.black > 0) { c.globalAlpha = v.black; rect(c, 0, 0, 640, 360, '#000'); c.globalAlpha = 1; }
  if (v.eyes) for (const x of EYES) { rect(c, x - 1, 100, 3, 3, '#de8248'); rect(c, x, 97, 1, 4, '#de8248'); rect(c, x, 100, 1, 2, '#fcecc8'); }
  if (v.ask) { answer(c, 170, 318, 108, v.keys.ok, v.words.go, false); answer(c, 290, 318, 180, v.keys.call, v.words.call, v.hover === 'call'); }
  if (v.key >= 0) {   /* out of his beard, to you */
    const x = 304, y = 176 + Math.round((1 - (1 - v.key) * (1 - v.key)) * 42);
    for (let j = 0; j < KEY.length; j++) for (let i = 0; i < KEY[j].length; i++) { const k = KEY[j][i]; if (k !== '.') rect(c, x + i * 2, y + j * 2, 2, 2, k === 'G' ? GOLD : k === 'g' ? '#b08a4a' : OUT); }
  }
  speech(c, v.say);
}
