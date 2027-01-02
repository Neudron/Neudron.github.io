/* The maze behind the light switch, as text. One letter is one cell, C metres wide.
   .  corridor      _  hall (high ceiling)    S  where you fall in    I  pillar    c  chair    r  relay room
   -  vent: you crawl    g  vent with a grille you break open    n s  one that only gives from the north, from the south
   =  vent up in the wall
   ~  black water, 1.6 m down    o  a stone standing in it    q Q  crates, low and high
   a b d e  places it walks between      1-4  dead breakers, on the wall beside the letter
   D  the door, in the east wall of the cell before it */
export const C = 2.4;
export const H = { low: 1.15, mid: 3, high: 5.2 };
const ROWS = [
  '###########################################',
  '###########################################',
  '######________#################__________##',
  '######________#################__c_c_c_c_##',
  '####==Q_I__I__#################__________##',
  '####=#qq______#############...._dc_c_c_c1##',
  '####=#______a_#############.###__________##',
  '####=#__I__I__#############.###__c_c_c_c_##',
  '##___#________..###########.###__________##',
  '##___####-#####.###########.###-###########',
  '##3__####-#####.............###-###########',
  '##___####-#####.#####.#####.###g###########',
  '###n#####g#####.#####.#####.###-###########',
  '###-#####-#####.#####.#####.##___________##',
  '###-#####-#####.####SS#####.##__I__I__I__##',
  '##------g------.....SS#####...___________D#',
  '##-############.####.######.##_e_________##',
  '##-############.####.######.##__I__I__I__##',
  '##s############.####.######.##___________##',
  '##-############.####.######.#####-#########',
  '##-###########..............----#-#########',
  '##-~~~~~~~~__b.########.#####-#-#-#########',
  '##-~~~~~~~~___#########.#####-#-#-----#####',
  '##-~~~I~~~~o~~#########.#####-#-#####g#####',
  '##-~~~~~oooo~~#########.#####-#--g-rrrrrr##',
  '##-~~~~~o~~~~~#########.#####-###-#rrrrr4##',
  '##___oooo~~I~~#########.#####-###-#rrrrrr##',
  '##2__~~~~~~~~~#########.----g-----#rrrrrr##',
  '##___~~~~~~~~~#############################',
  '###########################################'
];
export type Zone = 'duct' | 'wait' | 'relay' | 'stacks' | 'cell' | 'water' | 'door' | 'hall';
export interface Spot { i: number; j: number; x: number; z: number; }
export const W = ROWS[0].length, D = ROWS.length;
export const at = (i: number, j: number): string => (j < 0 || i < 0 || j >= D || i >= W ? '#' : ROWS[j][i]);
export const mid = (i: number, j: number): Spot => ({ i, j, x: (i + 0.5) * C, z: (j + 0.5) * C });
export const cellOf = (x: number, z: number): [number, number] => [Math.floor(x / C), Math.floor(z / C)];
export const open = (i: number, j: number): boolean => { const c = at(i, j); return c !== '#' && c !== 'D'; };
export const isDuct = (i: number, j: number): boolean => '-=gns'.includes(at(i, j));
export const isWater = (i: number, j: number): boolean => '~o'.includes(at(i, j)) || (at(i, j) === 'I' && at(i - 1, j) === '~');
/** how high you stand there; the stones are STONES */
export const POOL = -1.6;
export const floorAt = (i: number, j: number): number => { const c = at(i, j); return isWater(i, j) ? POOL : c === '=' ? 1.9 : c === 'q' ? 0.8 : c === 'Q' ? 1.5 : 0; };
/** the pillar stands in the middle of its cell: a body passes beside it, the thing walks round the cell */
export const PILLAR = 0.55;
/** bolted chair benches in the waiting room: shared by collision and rendering */
export const CHAIR = 0.25;
export const SEATS: Spot[] = [], STONES: { x: number; z: number; r: number; top: number }[] = [];
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
  if (at(i, j) === 'c') for (const s of [-0.62, 0, 0.62]) SEATS.push({ i, j, x: (i + 0.5) * C, z: (j + 0.5) * C + s });
  /* never in a straight line and never quite level, but always a slow hop apart */
  if (at(i, j) === 'o') STONES.push({ x: (i + 0.5) * C + ((i * 7 + j) % 3 - 1) * 0.14, z: (j + 0.5) * C + ((i + j * 5) % 3 - 1) * 0.14, r: 0.86, top: [0, 0.18, -0.16][(i + j) % 3] });
}
export const ROOMS: Record<'wait' | 'relay' | 'stacks' | 'cell' | 'water' | 'door', [number, number, number, number]> = { wait: [31, 2, 40, 8], relay: [35, 24, 40, 27], stacks: [6, 2, 13, 8], cell: [2, 8, 4, 11], water: [2, 21, 13, 28], door: [28, 13, 41, 18] };
export function zone(i: number, j: number): Zone {
  if (isDuct(i, j)) return 'duct';
  for (const k in ROOMS) { const [a, b, c, d] = ROOMS[k as keyof typeof ROOMS]; if (i >= a && i <= c && j >= b && j <= d) return k as Zone; }
  return 'hall';
}
export function roof(i: number, j: number): number {
  const c = at(i, j), z = zone(i, j);
  return c === '=' ? 3.05 : z === 'duct' ? H.low : z === 'relay' ? 3.5 : z === 'hall' || (z === 'door' && i < 30) ? H.mid : H.high;
}
function find(ch: string): Spot[] {
  const out: Spot[] = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (ROWS[j][i] === ch) out.push(mid(i, j));
  return out;
}
export const START = find('S')[2], DOOR = find('D')[0], PATROL = ['a', 'b', 'd', 'e'].map((c) => find(c)[0]), GRILLES = [...find('g'), ...find('n'), ...find('s')];
/** a breaker hangs on the wall its cell touches; nx,nz points into the room */
export interface Breaker extends Spot { nx: number; nz: number; wx: number; wz: number; }
export const BREAKERS: Breaker[] = ['1', '2', '3', '4'].map((ch) => {
  const s = find(ch)[0];
  const n = [[1, 0], [-1, 0], [0, -1], [0, 1]].find(([a, b]) => at(s.i + a, s.j + b) === '#')!;
  return { ...s, nx: -n[0], nz: -n[1], wx: s.x + n[0] * C / 2, wz: s.z + n[1] * C / 2 };
});
/** straight sight between two points: walls stop it */
export function sees(ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
  for (let k = 1; k < n; k++) {
    const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, [i, j] = cellOf(x, z);
    if (!open(i, j)) return false;
    if (at(i, j) === 'I' && Math.abs(x - (i + 0.5) * C) < PILLAR && Math.abs(z - (j + 0.5) * C) < PILLAR) return false;
  }
  return true;
}
/** you: over the stones, up the crates, never through the water unless you are in it.
    tall: it wades, but no vents, pillars, stones or crates. crawl: and through the vents on the floor */
export type Walker = 'you' | 'tall' | 'crawl';
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function steps(i: number, j: number, who: Walker): number[][] {
  const here = at(i, j), out: number[][] = [];
  for (const [a, b] of NEXT) {
    const x = i + a, y = j + b, c = at(x, y);
    if (!open(x, y) || c === 'I' || c === 'c') continue;
    if (who === 'you' ? (c === '~' ? here !== '~' : here !== '~' && here !== 'o' && c !== 'o' && floorAt(x, y) - floorAt(i, j) > 1) : 'oqQ='.includes(c) || (who === 'tall' && isDuct(x, y))) continue;
    out.push([x, y]);
  }
  return out;
}
export const key = (i: number, j: number) => j * W + i;
/** a grille still in its frame stops it, and stops you from the side it is bolted on */
export type Shut = (i: number, j: number, fromJ: number) => boolean;
export const grille = (i: number, j: number): number => GRILLES.findIndex((g) => g.i === i && g.j === j);
export const bolted = (i: number, j: number, fromJ: number): boolean => (at(i, j) === 'n' && fromJ > j) || (at(i, j) === 's' && fromJ < j);
/** every cell it can get to from here, and the cell before it */
export function reach(fi: number, fj: number, who: Walker, shut: Shut = who === 'you' ? bolted : () => false): Map<number, number> {
  const prev = new Map<number, number>([[key(fi, fj), -1]]), q = [[fi, fj]];
  for (let k = 0; k < q.length; k++) {
    const [i, j] = q[k];
    for (const [x, y] of steps(i, j, who)) if (!prev.has(key(x, y)) && !shut(x, y, j)) { prev.set(key(x, y), key(i, j)); q.push([x, y]); }
  }
  return prev;
}
export function route(fi: number, fj: number, ti: number, tj: number, who: Walker, shut?: Shut): Spot[] { return trace(reach(fi, fj, who, shut), ti, tj); }
export function trace(prev: Map<number, number>, ti: number, tj: number): Spot[] {
  const out: Spot[] = [];
  if (!prev.has(key(ti, tj))) return out;
  for (let c = key(ti, tj); c !== -1; c = prev.get(c)!) out.unshift(mid(c % W, Math.floor(c / W)));
  return out;
}
