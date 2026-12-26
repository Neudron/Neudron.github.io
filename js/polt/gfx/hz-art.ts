/* Every small picture of the hazards and effects, baked once per (shape, size, colours, frame). Lane G3.
   1 pixel = 1 room px; what hurts stays inside radius r, the dark rim is the 1 px allowed outside it. */
export type Cv = HTMLCanvasElement;
export interface Pal { edge: string; deep: string; body: string; lit: string; hi: string; bone: string; shade: string; }

export const INK = '#0B0A12';
/** red only hurts, gold only can be struck, `end` marks the edges of a ring's gap */
export const PALS: Pal[] = [
  { edge: '#E0402E', deep: '#8E1F22', body: '#1D4B55', lit: '#3F8C86', hi: '#7FE3C4', bone: '#F6F0E2', shade: '#B4A996' },
  { edge: '#FFD36A', deep: '#96702A', body: '#4A3414', lit: '#B8892E', hi: '#FFF1B0', bone: '#FFFCE8', shade: '#E6C15A' },
  { edge: '#E0402E', deep: '#8E1F22', body: '#5FB39C', lit: '#A6F0D8', hi: '#FFFFFF', bone: '#FFFFFF', shade: '#CFE8DC' },
  { edge: '#3F8C86', deep: '#2F6E6C', body: '#5FB39C', lit: '#A6F0D8', hi: '#FFFFFF', bone: '#FFFFFF', shade: '#CFE8DC' }
];
export const RED = 0, GOLD = 1, END = 2;
/** the first, thin state of every outline: red enough to be seen on black */
const FIRST = '#C4382E';

const cache = new Map<number, Cv>();
type Px = (x: number, y: number) => string | 0;
/** an odd square around (0, 0), kept for good: the plat layer keys its texture on the canvas, so a new one each fight would pile up */
function bake(key: number, half: number, px: Px): Cv {
  let cv = cache.get(key); if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = cv.height = half * 2 + 1; (cv as any).__neuStatic = true;
  const g = cv.getContext && cv.getContext('2d');
  if (g) for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) { const col = px(x, y); if (col) { g.fillStyle = col; g.fillRect(x + half, y + half, 1, 1); } }
  cache.set(key, cv); return cv;
}
/** 0 = outside, -1 = the rim just outside, 1 = the outermost ring of the shape, 2 the next, 3 inside */
function depth(m: (x: number, y: number) => boolean, x: number, y: number): number {
  const edge = (x: number, y: number): boolean => m(x, y) && !(m(x - 1, y) && m(x + 1, y) && m(x, y - 1) && m(x, y + 1));
  if (!m(x, y)) return m(x - 1, y) || m(x + 1, y) || m(x, y - 1) || m(x, y + 1) ? -1 : 0;
  if (edge(x, y)) return 1;
  return edge(x - 1, y) || edge(x + 1, y) || edge(x, y - 1) || edge(x, y + 1) ? 2 : 3;
}
const angle = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/* b bone, s shade, k the dark of the sockets, . the flame shows through */
const SKULLS = [
  ['.bbb.', 'bbbbb', 'kkbkk', 'kkbkk', 'sbkbs', '.bkb.'],
  ['..bbb..', '.bbbbb.', 'bbbbbbs', 'bkkbkks', 'bkkbkks', 'sbbkbbs', '.skbks.'],
  ['..bbbbb..', '.bbbbbbb.', 'bbbbbbbbs', 'bkkkbkkks', 'bkkkbkkks', 'bbkkbkkbs', '.sbbkbbs.', '..bkbkb..']
];
const skullAt = (r: number, x: number, y: number): string => {
  const s = SKULLS[r >= 10 ? 2 : r >= 7 ? 1 : 0], w = s[0].length, i = x + (w >> 1), j = y + (s.length >> 1) - 2;
  return j >= 0 && j < s.length && i >= 0 && i < w ? s[j][i] : '.';
};
/* the flame's outline in units of r, clockwise from the left cheek; the three tips reach r and sway with the frame */
const FLAME: number[][] = [[-0.98, 0.12], [-0.9, -0.3], [-0.8, -0.86], [-0.34, -0.46], [-0.04, -1.16], [0.3, -0.48], [0.78, -0.8], [0.86, -0.28], [0.98, 0.12], [0.94, 0.5], [0.56, 0.9], [0, 1.04], [-0.56, 0.9], [-0.94, 0.5]];
const SWAY: number[][][] = [[[0, 0], [0, 0], [0, 0]], [[0.08, 0.1], [0.14, 0.04], [-0.06, -0.04]], [[-0.06, -0.06], [-0.14, 0.06], [0.08, 0.08]]];
/** a skull in a flame: a rounded jaw, a tall tongue and two small ones */
function flame(r: number, f: number): (x: number, y: number) => boolean {
  const pts = FLAME.map(([px, py], i) => { const s = i === 2 ? SWAY[f][0] : i === 4 ? SWAY[f][1] : i === 6 ? SWAY[f][2] : SWAY[0][0]; return [(px + s[0]) * r, (py + s[1]) * r]; });
  return (x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if (pts[i][1] > y !== pts[j][1] > y && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
    return c;
  };
}
export function soul(r: number, pal: number, f: number): Cv {
  const p = PALS[pal], m = flame(r, f);
  return bake(1e6 + r * 100 + pal * 10 + f, r + 2, (x, y) => {
    const k = depth(m, x, y); if (k === 0) return 0; if (k < 0) return INK;
    const s = skullAt(r, x, y); if (s !== '.' && k > 1) return s === 'b' ? p.bone : s === 's' ? p.shade : INK;
    if (k === 1) return p.edge; if (k === 2) return y > 0 ? p.deep : p.lit;
    return y < -r * 0.45 ? p.hi : Math.hypot(x, y - 1) < r - 2 ? p.lit : p.body;
  });
}
/** a soul he lets go: no red on it any more */
export const freed = (f: number): Cv => soul(8, 3, f);
/** the warning: only the shape's edge, broken, with the sockets */
export function outline(r: number, pal: number, hot: boolean): Cv {
  const p = PALS[pal], col = hot || pal === GOLD ? p.edge : FIRST, m = flame(r, 1);
  return bake(2e6 + r * 100 + pal * 10 + +hot, r + 2, (x, y) => {
    const k = depth(m, x, y);
    if (k < 0) return INK;                                        /* so the thin line holds on lit stone too */
    if (k === 1) return Math.floor((Math.atan2(y, x) + Math.PI) * r / 3.2) % 3 < 2 || hot ? col : 0;
    return k > 1 && skullAt(r, x, y) === 'k' ? col : 0;
  });
}
/** a hollow ring of ghost fire, licks turning round its flanks, a flat crown: bone along the top (stand on it), red below */
export function wisp(r: number, f: number): Cv {
  const p = PALS[RED];
  const lick = (a: number): number => { const t = ((a * 6 / (Math.PI * 2) + f / 4) % 1 + 1) % 1; return Math.sin(a) < -0.7 ? r : r - 2.2 + (t < 0.75 ? t / 0.75 : (1 - t) * 4) * 2.6; };
  const m = (x: number, y: number): boolean => { const d = Math.hypot(x, y); return d <= lick(Math.atan2(y, x)) + 0.3 && d >= r - 4; };
  return bake(3e6 + r * 100 + f, r + 2, (x, y) => {
    const k = depth(m, x, y); if (k === 0) return 0; if (k < 0) return INK;
    const d = Math.hypot(x, y), top = y < -r * 0.35;
    if (top && k <= 2) return k === 1 ? p.bone : p.shade;                            /* the crown: where the boot goes */
    if (y > -1) return d < r - 2.9 ? p.deep : p.edge;             /* the lower half burns red */
    return d < r - 2.9 ? p.body : k === 1 ? p.hi : p.lit;
  });
}
export function wispOutline(r: number, hot: boolean): Cv {
  return bake(3.5e6 + r * 100 + +hot, r + 2, (x, y) => {
    const d = Math.hypot(x, y), a = Math.floor((Math.atan2(y, x) + Math.PI) * r / 3);
    return d <= r + 0.3 && d > r - 0.9 && (hot || a % 3 < 2) ? (hot ? PALS[RED].edge : FIRST) : d <= r - 3 && d > r - 4.2 && a % 3 === 0 ? PALS[RED].lit : 0;
  });
}
/** the warning of a vortex: its rim broken, its arms barely begun */
export function vortexOutline(r: number, hot: boolean): Cv {
  const arm = Math.PI * 2 / 3;
  return bake(5.5e6 + r * 100 + +hot, r + 2, (x, y) => {
    const d = Math.hypot(x, y), a = Math.atan2(y, x), m = (((a - d * 0.42) % arm) + arm) % arm;
    if (d <= r + 0.3 && d > r - 0.9) return hot || Math.floor((a + Math.PI) * r / 3) % 3 < 2 ? (hot ? PALS[RED].edge : FIRST) : 0;
    return d > 2 && d < r - 3 && m < 0.5 ? (hot ? PALS[RED].lit : PALS[RED].body) : 0;
  });
}
/** a falling drop of him */
export function drop(r: number): Cv {
  const p = PALS[RED], cy = r * 0.2, rr = r * 0.8;
  const m = (x: number, y: number): boolean => Math.hypot(x, y - cy) <= rr + 0.2 || (y < cy && y >= -r && Math.abs(x) <= (y + r) * 0.66 + 0.2);
  return bake(4e6 + r, r + 2, (x, y) => {
    const k = depth(m, x, y); if (k === 0) return 0; if (k < 0) return INK;
    if (k === 1) return p.edge; if (k === 2) return y > 0 ? p.deep : p.lit;
    if (x === -2 && y >= cy - 4 && y <= cy + 1) return p.bone;
    return x === -1 && y >= cy - 3 && y <= cy ? p.hi : x + y < 0 ? p.lit : p.body;
  });
}
export function vortex(r: number, f: number): Cv {
  const p = PALS[RED], arm = Math.PI * 2 / 3;
  return bake(5e6 + r * 100 + f, r + 2, (x, y) => {
    const d = Math.hypot(x, y); if (d > r + 1.3) return 0; if (d > r + 0.3) return INK;
    const a = Math.atan2(y, x), m = (((a - d * 0.42 + f * arm / 4) % arm) + arm) % arm;
    if (d > r - 1.7) return Math.floor((a + Math.PI) * 3 + f * 0.5) % 4 === 0 ? p.deep : p.edge;
    if (d < 2.6 || m > 1) return INK;
    return d < 5.5 ? p.bone : d < 8 ? (m < 0.5 ? p.hi : p.lit) : m < 0.55 ? p.lit : p.body;
  });
}
/** the leading edge of a moving hurt circle, toward direction d of 16 */
export function crescent(r: number, d: number): Cv {
  const p = PALS[RED], dir = d * Math.PI / 8;
  return bake(7e6 + r * 100 + d, r + 2, (x, y) => {
    const q = Math.hypot(x, y), a = angle(Math.atan2(y, x), dir); if (a > 1.15) return 0;
    const th = 3.2 * (1 - a / 1.3);
    if (q <= r + 0.3 && q > r - th) return q > r - 1.2 ? p.edge : a < 0.45 ? p.bone : p.deep;
    return q <= r + 1.3 && q > r + 0.3 && a < 1 ? INK : 0;
  });
}
/** three claw rakes left in the air behind a moving claw */
export function tear(d: number): Cv {
  const p = PALS[RED], c = Math.cos(d * Math.PI / 8), s = Math.sin(d * Math.PI / 8), RAKES = [[-8, 6, 34], [0, 9, 50], [8, 6, 26]];
  return bake(8e6 + d, 62, (x, y) => {
    const u = -(x * c + y * s), v = -x * s + y * c;
    for (const [v0, from, len] of RAKES) {
      const t = (u - from) / len; if (t < 0 || t > 1) continue;
      const off = Math.abs(v - v0 - Math.sin(t * 2.4) * 2), w = (1 - t) * 1.9 + 0.35;
      if (off <= w) return t < 0.16 && off < 0.9 ? p.bone : t < 0.55 ? p.edge : p.deep;
      if (off <= w + 0.9 && t < 0.7) return INK;
    }
    return 0;
  });
}
export function tail(r: number, pal: number): Cv {
  const p = PALS[pal];
  return bake(9e6 + r * 10 + pal, r + 1, (x, y) => { const d = Math.hypot(x, y); return d > r + 0.3 ? 0 : d > r - 1 ? (pal === RED ? p.body : p.deep) : pal === RED ? (x + y < 0 ? p.hi : p.lit) : p.edge; });
}
/** one link torn off his chain (gold: it was the one you could cut), turned in four held steps */
export function link(f: number): Cv {
  const c = Math.cos(f * Math.PI / 4), s = Math.sin(f * Math.PI / 4);
  const m = (x: number, y: number): boolean => { const u = x * c + y * s, v = -x * s + y * c; return Math.hypot(u / 4.3, v / 6.6) <= 1.04 && Math.hypot(u / 2.2, v / 4.3) > 1; };
  return bake(1.1e7 + f, 8, (x, y) => {
    if (!m(x, y)) return m(x - 1, y) || m(x + 1, y) || m(x, y - 1) || m(x, y + 1) ? INK : 0;
    return x + y < -2 ? '#C8D8DC' : x + y > 2 ? '#3E4C5C' : '#7E929E';   /* iron again: nothing here can be struck any more */
  });
}
/** dust: a low clump of stone powder, dithered at its edge */
export function puff(r: number): Cv {
  const LOBES = [[-0.52, 0.16, 0.5], [-0.08, -0.3, 0.62], [0.5, -0.02, 0.5], [0.12, 0.34, 0.44]];
  return bake(1.2e7 + r, r + 1, (x, y) => {
    let d = 9, lit = 0;
    for (const [lx, ly, lr] of LOBES) { const q = Math.hypot(x - lx * r, y - ly * r) / (lr * r); if (q < d) { d = q; lit = (y - ly * r) / (lr * r) + (x - lx * r) / (lr * r) * 0.4; } }
    if (d > 1 || (d > 0.78 && ((x + y) & 1))) return 0;
    return lit < -0.45 ? '#E4DDEA' : lit < 0.35 ? '#ABA3BA' : '#706984';
  });
}
