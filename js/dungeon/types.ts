/* The church that sank: the shared contract. Tiles are 16 world px, +y down; a thing's (x, y) is its top left tile unless its kind says otherwise. 60 ticks a second. */

import type { DungeonSound, PlayOpts } from './audio.ts';

/** one character of the blueprint: ' ' sky  '.' air with a back wall  '#' stone  'g' turf  '=' one-way beam  'b' bookcase (solid)  '^' floor spikes  'o' solid bronze */
export type Tile = ' ' | '.' | '#' | 'g' | '=' | 'b' | '^' | 'o';
export type LampKind = 'stand' | 'candle' | 'lantern' | 'wax' | 'moon' | 'glass' | 'chandelier' | 'mage' | 'soul';
/** r in tiles. c = the stand's number (flag dgn_lit_<c>); lit = burns from the start */
export interface Lamp { x: number; y: number; kind: LampKind; r: number; z: number; c?: number; lit?: boolean; }
/** scenery, no rule */
export interface Prop { t: string; x: number; y: number; z: number; len?: number; n?: number; v?: number; h?: number; }
export interface Foe { k: string; x: number; y: number; z: number; len?: number; }
/** a floor of the hole: stone until its flag is set. Several may share one flag */
export interface Plug { id: string; x0: number; y0: number; x1: number; y1: number; flag: string; }
export interface Box { x0: number; y0: number; x1: number; y1: number; }
export interface Zone { id: string; n: number; name: string; x: number; y: number; spawn: { x: number; y: number }; }

/** NEU.dungeon.lamps(out): fills `out` with every lamp that burns this frame (the blueprint's, the lit stands, what the kinds carry) and returns it. The renderer calls it once a frame; the objects are reused */
export type Lamps = (out: Lamp[]) => Lamp[];

/** anything with a rule, as the blueprint writes it */
export interface Thing {
  t: string; x: number; y: number; /** zone number 0..11 */ z: number; w?: number; h?: number;
  id?: string; /** the saved flag it sets */ flag?: string; /** needs this flag first */ req?: string;
  /** gate or plug ids */ opens?: string | string[]; keep?: boolean; size?: number; coins?: number; swap?: boolean;
  set?: 'A' | 'B'; hi?: number; lo?: number; sw?: number; chain?: number; pair?: string; up?: number | boolean; tile?: string;
  x0?: number; x1?: number; levels?: number[]; to?: number; n?: number; c?: number; lit?: boolean; heart?: number; len?: number;
}
/** a thing while the level runs: a plat entity. x and y may be fractions (a mover writes them; the kernel carries whoever stands on it). dead = gone: no body, no touch, no draw */
export interface Live extends Thing { dead: boolean; solid: boolean; /** ticks, free for the kind */ f?: number; [k: string]: any; }

/** 'axe' any swing, 'full' a held one, 'soul' a kit shot, 'dash' the hero dashing through it */
export type Blow = 'axe' | 'full' | 'soul' | 'dash';

/** what a kind may use of the running dungeon. One object for the whole session; never keep `level` */
export interface Dgn {
  NEU: any; P: any; readonly level: any;
  hero(): any;
  /** every live thing of a kind; every one with this id (a plug is several pieces) */ all(t: string): Live[]; byId(id: string): Live[];
  /** the kernel's own body of a thing that has one (`water`, `crumb`, `dashwall`): js/core/cel.ts */ cel(e: Live): any;
  flag(k: string): boolean; setFlag(k: string): void;
  say(lines: string | string[]): void;
  /** opens gates and plugs by id. keep: the flag dgn_<id> is saved, so it stays open */ open(ids: string | string[] | undefined, keep?: boolean): void;
  /** tells every kind with `rung` that this bell rang */ ring(bell: Live): void;
  /** world px: does the light of a burning stand reach here? 5 tiles, line of sight. The shades ask this */ lit(x: number, y: number): boolean;
  /** world px: stone, a shut gate, a plug or a dash wall */ stone(x: number, y: number): boolean;
  /** the renderer: tells it that stone went or came. Safe while it is missing */ scene: Scene;
  /** js/dungeon/audio.ts, panned by where it is */ sound(name: DungeonSound, e?: { x: number }, o?: PlayOpts): void;
  /** no shake, no swing, no easing */ reduced(): boolean;
}
/** js/dungeon/gfx/layer.ts implements this */
export interface Scene {
  draw(root: any, cam: { x: number; y: number }, view: { w: number; h: number; scale: number }, now: number): void;
  /** 0xRRGGBB for a sprite whose middle is at (x, y) world px */ tint(x: number, y: number): number;
  /** these tiles are air now */ open(x0: number, y0: number, x1: number, y1: number): void;
  /** repaint this tile */ dirty(tx: number, ty: number): void;
  /** world px of the waterline, null = dry */ water(y: number | null): void;
}

/** one record per kind of thing. Its body (e.solid, e.w, e.h) is set in js/act4/dungeon.ts things(); a kind may move or resize it, or take it away with e.dead. e is the live thing, d the running dungeon. Draw gets the plat context with the camera already taken off: (px, py) is e's top left on screen */
export interface Kind {
  /** for the reader: this kind has a body. The body itself is e.solid, set in things() */ solid?: boolean;
  /** when the level opens, and again after a respawn in place: read the flags, set the state without a show */ init?(e: Live, d: Dgn): void;
  tick?(e: Live, d: Dgn): void;
  /** the hero is within reach (plat's touch box, or `reach` px around the body). melee: his axe swings this tick */ touch?(e: Live, d: Dgn, melee: boolean): void;
  /** hit by the axe, a soul shot or a dash; return true when it counted. `reach` is the body grown by this many px */ shot?(e: Live, d: Dgn, by: Blow): boolean;
  reach?: number;
  /** false = the kit's soul shot does not look for it now */ target?(e: Live, d: Dgn): boolean;
  /** Dgn.open() reached it */ open?(e: Live, d: Dgn): void;
  /** a bell rang somewhere */ rung?(e: Live, bell: Live, d: Dgn): void;
  /** the key that works it ('z', 'x'): shown over the thing until it was used once (flag dgn_cue_<kind>) */ cue?: string; /** px the key cap stands over its top (22) */ cueUp?: number;
  draw?(c: any, px: number, py: number, e: Live, now: number, d: Dgn): void;
  /** push lamps for this frame: x, y in tiles, r in tiles */ lights?(e: Live, out: Lamp[], d: Dgn): void;
}
