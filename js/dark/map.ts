/* The maze behind the light switch, as text. One letter is one cell, C metres wide.
   .  corridor      _  hall (high ceiling)    -  duct: you duck, it cannot follow
   S  where you fall in      I  pillar      c  chair (floor)      r  relay room
   a b d  halls it walks between      1-4  dead breakers, on the wall behind the letter
   D  the door, in the east wall of the cell before it */
export const C = 2.4;
export const H = { low: 1.15, mid: 3, high: 5.2 };
const ROWS = [
  '#######################',
  '#_______#####________2#',
  '#_I_I_I_......_I__I___#',
  '#___a___###.##___d____#',
  '#_I_I_I3###.##_I__I___#',
  '####.######.#####.##-##',
  '#rrr.######.#####.##-##',
  '#rrr.######.##________#',
  '#4rr.........._c_c_c_1#',
  '##.###-####.##________#',
  '##.###-####.##_c_c_c__#',
  '##.###-####.--________#',
  '#SS###-####.###########',
  '#SS###-#_I__I__I__I___#',
  '######--___________b__D',
  '########_I__I__I__I___#',
  '#######################'
];
export type Zone = 'duct' | 'wait' | 'relay' | 'west' | 'east' | 'door' | 'hall';
export interface Spot { i: number; j: number; x: number; z: number; }
export const W = ROWS[0].length, D = ROWS.length;
export const at = (i: number, j: number): string => (j < 0 || i < 0 || j >= D || i >= W ? '#' : ROWS[j][i]);
export const mid = (i: number, j: number): Spot => ({ i, j, x: (i + 0.5) * C, z: (j + 0.5) * C });
export const cellOf = (x: number, z: number): [number, number] => [Math.floor(x / C), Math.floor(z / C)];
export const open = (i: number, j: number): boolean => { const c = at(i, j); return c !== '#' && c !== 'D'; };
export const isDuct = (i: number, j: number): boolean => at(i, j) === '-';
/** the pillar stands in the middle of its cell: a body passes beside it, the thing walks round the cell */
export const PILLAR = 0.55;
/** bolted chair benches in the waiting room: shared by collision and rendering */
export const CHAIR = 0.25;
export const SEATS: Spot[] = [];
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (at(i, j) === 'c') {
  for (const s of [-0.62, 0, 0.62]) SEATS.push({ i, j, x: (i + 0.5) * C, z: (j + 0.5) * C + s });
}
const hall = '_Icabd12';
export function zone(i: number, j: number): Zone {
  const c = at(i, j);
  if (c === '-') return 'duct';
  if (c === 'r' || c === '4') return 'relay';
  if (j >= 7 && j <= 11 && i >= 14 && i <= 21) return 'wait';
  if (j <= 4 && i <= 7) return 'west';
  if (j <= 4 && i >= 14) return 'east';
  if (j >= 13 && i >= 8) return 'door';
  return 'hall';
}
export function roof(i: number, j: number): number {
  const c = at(i, j);
  return c === '-' ? H.low : hall.includes(c) || c === '3' ? H.high : c === 'r' || c === '4' ? 3.5 : H.mid;
}
function find(ch: string): Spot[] {
  const out: Spot[] = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (ROWS[j][i] === ch) out.push(mid(i, j));
  return out;
}
export const START = find('S')[2], DOOR = find('D')[0], PATROL = [find('a')[0], find('b')[0], find('d')[0]];
/** a breaker hangs on the wall its cell touches; nx,nz points into the room */
export interface Breaker extends Spot { nx: number; nz: number; wx: number; wz: number; }
export const BREAKERS: Breaker[] = ['1', '2', '3', '4'].map((ch) => {
  const s = find(ch)[0];
  const n = [[1, 0], [-1, 0], [0, -1], [0, 1]].find(([a, b]) => at(s.i + a, s.j + b) === '#')!;
  return { ...s, nx: -n[0], nz: -n[1], wx: s.x + n[0] * C / 2, wz: s.z + n[1] * C / 2 };
});
/** straight sight between two points: walls stop it, and so does a duct roof unless you look from inside one */
export function sees(ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
  for (let k = 1; k < n; k++) {
    const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, [i, j] = cellOf(x, z);
    if (!open(i, j)) return false;
    if (at(i, j) === 'I' && Math.abs(x - (i + 0.5) * C) < PILLAR && Math.abs(z - (j + 0.5) * C) < PILLAR) return false;
  }
  return true;
}
/** next cells from one cell to another for something tall (no ducts, no pillar cells) or for you */
export function route(fi: number, fj: number, ti: number, tj: number, tall: boolean): Spot[] {
  const key = (i: number, j: number) => j * W + i, prev = new Map<number, number>([[key(fi, fj), -1]]), q = [[fi, fj]];
  for (let k = 0; k < q.length; k++) {
    const [i, j] = q[k];
    if (i === ti && j === tj) break;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, y = j + b;
      if (prev.has(key(x, y)) || !open(x, y) || at(x, y) === 'I' || at(x, y) === 'c' || (tall && isDuct(x, y))) continue;
      prev.set(key(x, y), key(i, j)); q.push([x, y]);
    }
  }
  const out: Spot[] = [];
  if (!prev.has(key(ti, tj))) return out;
  for (let c = key(ti, tj); c !== -1; c = prev.get(c)!) out.unshift(mid(c % W, Math.floor(c / W)));
  return out;
}
