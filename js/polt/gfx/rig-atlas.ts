/* His baked pictures: the layout of img/act4/polt/*.png (shared with the bake, scripts/polt/rig.mjs) and their loader. Lane G2. */
export const CELL = 100;
/** body{phase}.png: a row per pose, a column per frame; his centre is the cell's centre */
export const POSES = { hang: 8, wind: 4, lunge: 2, cling: 4, stuck: 6, fallen: 4, bud: 4, spent: 4, dying: 8 } as const;
/** gear.png: 32 px cells, 32 columns of angle (a half turn for chain, a full turn for claws, 0 = as drawn, horns up); iron and gold are two links each */
export const GEAR = { cell: 32, turns: 32, iron: 0, gold: 1, dead: 2, shut: 3, open: 4, hot: 5, cut: 6, loose: 7 } as const;
/** lean comes in steps, never a smooth turn of a small sprite */
export const STEPS = 24;
export const PLAIN = 0, FLASH = 1, PALE = 2, RIM = 3, CYAN = 4, RED = 5;

const pics: any[] = [], pixels: (Uint32Array | null)[] = [null, null, null], made = new Map<number, any>();
/** the file, once it has arrived; null until then */
export function pic(name: string): any {
  let im = (pics as any)[name];
  if (!im) { im = (pics as any)[name] = new Image(); im.src = 'img/act4/polt/' + name + '.png'; }
  return im.complete && im.naturalWidth ? im : null;
}
function canvas(w: number, h: number): any { const c: any = document.createElement('canvas'); c.width = w; c.height = h; c.__neuStatic = true; return c; }
function read(ph: number): Uint32Array | null {
  if (pixels[ph]) return pixels[ph];
  const im = pic('body' + ph); if (!im) return null;
  const g = canvas(im.width, im.height).getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  return (pixels[ph] = new Uint32Array(g.getImageData(0, 0, im.width, im.height).data.buffer));
}

/* RotSprite: Scale2x twice, turn that, take each pixel's middle */
function scale2x(s: Uint32Array, w: number): Uint32Array {
  const h = s.length / w, o = new Uint32Array(s.length * 4), W = w * 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, e = s[i], b = y ? s[i - w] : 0, d = x ? s[i - 1] : 0, f = x < w - 1 ? s[i + 1] : 0, g = y < h - 1 ? s[i + w] : 0, j = y * 2 * W + x * 2, ok = b !== g && d !== f;
    o[j] = ok && d === b ? d : e; o[j + 1] = ok && b === f ? f : e; o[j + W] = ok && d === g ? d : e; o[j + W + 1] = ok && g === f ? f : e;
  }
  return o;
}
/* a lean sweeps through the steps of one drawing: its big copy is made once */
let bigOf = -1, big: Uint32Array = new Uint32Array(0);
function turn(src: Uint32Array, id: number, a: number): Uint32Array {
  if (id !== bigOf) { bigOf = id; big = scale2x(scale2x(src, CELL), CELL * 2); }
  const N = CELL * 4, out = new Uint32Array(CELL * CELL), c = Math.cos(a), s = Math.sin(a), half = CELL / 2;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const dx = x + 0.5 - half, dy = y + 0.5 - half, u = Math.floor((dx * c + dy * s + half) * 4), v = Math.floor((dy * c - dx * s + half) * 4);
    if (u >= 0 && v >= 0 && u < N && v < N) out[y * CELL + x] = big[v * N + u];
  }
  return out;
}
const abgr = (r: number, g: number, b: number): number => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
const BONE = abgr(246, 240, 226), GOLD = abgr(255, 211, 106), AMBER = abgr(206, 142, 48);
function tone(p: Uint32Array, kind: number): Uint32Array {
  const o = new Uint32Array(p.length);
  for (let i = 0; i < p.length; i++) {
    const v = p[i];
    if (kind === FLASH) o[i] = v ? BONE : 0;
    /* one step paler: toward the colour of old breath, the same for every ghost */
    else if (kind === PALE) o[i] = v ? abgr((v & 255) * 0.66 + 62, ((v >> 8) & 255) * 0.66 + 70, ((v >> 16) & 255) * 0.66 + 80) : 0;
    /* his ectoplasm and his fury: the same drawing in one light, to be laid on additively */
    else if (kind === CYAN || kind === RED) { const l = (v & 255) * 0.3 + ((v >> 8) & 255) * 0.5 + ((v >> 16) & 255) * 0.2; o[i] = !v ? 0 : kind === CYAN ? abgr(l * 0.12, 50 + l * 0.8, 70 + l * 0.72) : abgr(170 + l * 0.34, l * 0.1, 24 + l * 0.14); }
    else {
      const edge = p[i - 1] === 0 || p[i + 1] === 0 || p[i - CELL] === 0 || p[i + CELL] === 0;
      o[i] = v ? (edge ? AMBER : 0) : p[i - 1] || p[i + 1] || p[i - CELL] || p[i + CELL] ? GOLD : 0;
    }
  }
  return o;
}

/** draw one cell with its centre at (x, y). Turned or tinted cells are made once and kept */
export function cell(c: any, ph: number, kind: number, row: number, col: number, step: number, x: number, y: number): void {
  const im = pic('body' + ph); if (!im) return;
  const X = x - CELL / 2, Y = y - CELL / 2;
  if (!kind && !step) { c.drawImage(im, col * CELL, row * CELL, CELL, CELL, X, Y, CELL, CELL); return; }
  const key = (((ph * 8 + kind) * 16 + row) * 8 + col) * STEPS + step;
  let cv = made.get(key);
  if (!cv) {
    const all = read(ph); if (!all) return;
    let p: Uint32Array = new Uint32Array(CELL * CELL);
    for (let j = 0; j < CELL; j++) { const at = (row * CELL + j) * CELL * 8 + col * CELL; p.set(all.subarray(at, at + CELL), j * CELL); }
    if (step) p = turn(p, (ph * 16 + row) * 8 + col, step / STEPS * Math.PI * 2);
    if (kind) p = tone(p, kind);
    cv = canvas(CELL, CELL); const g = cv.getContext('2d'), id = g.createImageData(CELL, CELL); new Uint32Array(id.data.buffer).set(p); g.putImageData(id, 0, 0);
    made.set(key, cv);
  }
  c.drawImage(cv, X, Y);
}
/** fetch and read everything before he needs it, so the first flash or lean does not stall a frame */
export function preload(): void { pic('gear'); for (let ph = 0; ph < 3; ph++) if (!pixels[ph]) { read(ph); return; } }
