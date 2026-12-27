/* The blueprint, typed, for modules and for node. The data is js/dungeon/map-data.ts (a plain script, so the page has it before the renderer's bundle).
   Read only: the running level has its own copy of the things. The crypt and its shaft are in `g` once js/act4/dungeon.ts has called annex(). */
import './map-data.ts';
import type { Box, Foe, Lamp, Plug, Prop, Thing, Tile } from './types.ts';

interface Blueprint {
  W: number; H: number; /** the first row of the ground */ SURF: number;
  /** g[y][x] */ g: Tile[][]; /** zone[y][x]: 0..10, 11 = the crypt, -1 = rock and the open surface */ zone: Int8Array[];
  props: Prop[]; lamps: Lamp[]; foes: Foe[]; ents: Thing[]; plugs: Plug[];
  /** id, name, and the 40x23 tiles its picture shows */ ZONES: [string, string, number, number, number, number][];
  /** feet stand on the bottom of this tile */ SPAWN: Record<string, [number, number]>;
  HUT: { x0: number; x1: number; roof: number; wall0: number; wall1: number };
  /** camera boxes, tiles, inclusive */ BOXES: (Box & { id: string; n: number; free?: boolean; view?: number[] })[];
  annex(CH: any, CLIMB: any): any[];
}
const M: Blueprint = (globalThis as any).NEU.dgnMap;
export const { W, H, SURF, g, zone, props, lamps, foes, ents, plugs, ZONES, SPAWN, HUT, BOXES, annex } = M;
export const solid = (c: string): boolean => c === '#' || c === 'g' || c === 'b' || c === 'o';
