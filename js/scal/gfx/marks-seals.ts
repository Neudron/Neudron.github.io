/* The atlas of the seals: per kind (row) and radius (column), runes in red, the inner figure in green, one px strokes.
   The runes are Infernum's eight Symbols (MIT) redrawn by hand at 9x11. */
export const SIZES = [24, 40, 64, 96] as const;
export const KINDS = { cast: 0, hex: 1, portal: 2, ritual: 3 } as const;
const GLYPHS = [
  /* brimstone */ '....#....|...###...|....#....|..#####..|....#....|....#....|.##.#.##.|#..###..#|#...#...#|#..###..#|.##...##.',
  /* elements  */ '....#....|....#....|....#....|....#....|#########|....#....|....#....|....#....|....#....|....#....|.........',
  /* fire      */ '.........|....#....|....#....|...#.#...|...#.#...|..#...#..|..#...#..|.#.....#.|.#.....#.|#########|.........',
  /* jupiter   */ '..###....|.#...#...|.....#...|.....#...|....#....|...#..#..|..#...#..|.#....#..|########.|......#..|......#..',
  /* lead      */ '..#......|.###.....|..#......|..#.##...|..##..#..|..#....#.|..#....#.|......#..|.....#...|....#..#.|.....##..',
  /* stone     */ '..#####..|.#..#..#.|#..#.#..#|#..#.#..#|#.#####.#|#.#.#.#.#|#.##.##.#|##.#.#.##|#########|.#.....#.|..#####..',
  /* platinum  */ '..#####..|.#.....#.|#.......#|#.......#|#..###..#|#..###..#|#..###..#|#.......#|#.......#|.#.....#.|..#####..',
  /* salt      */ '..#####..|.#.....#.|#.......#|#.......#|#.......#|#########|#.......#|#.......#|#.......#|.#.....#.|..#####..'
].map((s) => s.split('|'));

export function sealCell(kind: number, size: number): [number, number] {
  let x = 0; for (let i = 0; i < size; i++) x += SIZES[i] * 2 + 1;
  return [x, kind * (SIZES[3] * 2 + 1)];
}
export function bakeSeals(): HTMLCanvasElement {
  const c = document.createElement('canvas'), W = sealCell(0, 3)[0] + SIZES[3] * 2 + 1, H = 4 * (SIZES[3] * 2 + 1);
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, img = g.createImageData(W, H), px = img.data;
  for (let i = 3; i < px.length; i += 4) px[i] = 255;   /* opaque: the channels are data, not colour */
  for (let kind = 0; kind < 4; kind++) for (let s = 0; s < 4; s++) {
    const R = SIZES[s], [ox, oy] = sealCell(kind, s), cx = ox + R, cy = oy + R;
    let ch = 1;
    const dot = (x: number, y: number) => { px[((cy + Math.round(y)) * W + cx + Math.round(x)) * 4 + ch] = 255; };
    const line = (x0: number, y0: number, x1: number, y1: number) => { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); };
    const ring = (x: number, y: number, r: number) => { const n = Math.ceil(r * 7); for (let i = 0; i < n; i++) dot(x + Math.cos(i / n * Math.PI * 2) * r, y + Math.sin(i / n * Math.PI * 2) * r); };
    const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
    const poly = (n: number, r: number, a0: number) => { for (let i = 0; i < n; i++) line(...at(a0 + i / n * Math.PI * 2, r), ...at(a0 + (i + 1) / n * Math.PI * 2, r)); };
    const gap = [6, 12, 15, 17][s], r0 = R - gap, up = -Math.PI / 2, down = Math.PI / 2;

    ch = 0;
    if (R < 30) for (let i = 0; i < 16; i++) line(...at(i / 16 * Math.PI * 2, R - 4), ...at(i / 16 * Math.PI * 2, R - (i % 2 ? 3 : 2)));
    else {
      const n = Math.floor((R - gap / 2) * Math.PI * 2 / (R < 50 ? 18 : 20));
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, [x, y] = at(a, R - gap / 2 - (R > 50 ? 1 : 0)), G = GLYPHS[(i * 3 + kind) % 8];
        const gx = Math.cos(a + down), gy = Math.sin(a + down);   /* the glyph stands on the circle, head outward */
        for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) {
          /* inverse turn, so a turned glyph has no holes */
          const lu = Math.round(u * gx + v * gy) + 4, lv = Math.round(-u * gy + v * gx) + 5;
          if (G[lv]?.[lu] === '#') dot(Math.round(x) + u, Math.round(y) + v);
        }
      }
    }
    ch = 1;
    const f = r0 - 2;
    if (kind === 0) {                                    /* cast: a triangle, three small circles */
      poly(3, f, up); ring(0, 0, f * 0.5);
      for (let i = 0; i < 3; i++) { const [x, y] = at(down + i / 3 * Math.PI * 2, f * 0.68); ring(x, y, Math.max(2, f * 0.17)); if (R > 50) ring(x, y, 2); }
      if (R > 30) ring(0, 0, Math.max(2, f * 0.14));
    } else if (kind === 1) { ring(0, 0, f * 0.42); if (R > 30) poly(6, f * 0.42, up); }   /* hex: the hexagram itself is drawn live */
    else if (kind === 3) {                               /* ritual: the bomber's circle */
      poly(3, f, down); ring(0, 0, f); if (R > 30) { poly(6, f * 0.82, 0); ring(0, 0, f * 0.5); }
      for (let i = 0; i < 3; i++) { const [x, y] = at(up + i / 3 * Math.PI * 2, f * 0.62); ring(x, y, Math.max(2, f * 0.13)); }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
