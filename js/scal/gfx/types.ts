/* The contract of the Calamitas picture. The fight (js/act4/boss-scal.ts, scal-attacks.ts, scal-worm.ts, scal-seekers.ts) keeps its simulation and
   says every frame what is there; the parts below draw it. Calls are immediate-mode: say it again each frame, or it is gone.
   WORLD PX: the picture is painted into a small target where 1 texel = 1 world px (= 2 device px at 1080p), then blown up whole.
   So: whole world px for every position, no blur, no fraction scales. A sprite sheet pixel is 1 world px (its own art pixels are 2x2): always scale 1. */
import type { Container } from 'pixi.js';

export interface Box { x: number; y: number; w: number; h: number; }
export interface Frame {
  /** seconds of the fight, frozen by hit-stop: the only clock a picture may use */
  t: number;
  /** ticks (1/60 s) since the last picture, 0 while paused */
  ticks: number;
  /** the fight box, and the part of the world on screen */
  box: Box; seen: Box;
  /** which look: 0 crimson, 1 ember, 2 magenta, 3 lament. Only the PLACE changes hue; what hurts is always RAMP.blood (or RAMP.shade for shadow magic) */
  ph: 0 | 1 | 2 | 3;
  /** 0..7, how far the desperation has gone */
  rage: number;
  /** reduced motion: nothing scrolls, spins, shakes or flickers */
  still: boolean;
  /** the player asked for no flashes */
  calm: boolean;
  /** warnings are drawn (settings.bossIndicators) */
  tele: boolean;
  /** she dims the room: 0..1 */
  dark: number;
}
export interface Layers {
  /** the place, behind all */ back: Container;
  /** warnings, scars, light pools on the floor */ floor: Container;
  /** she, her brothers, the worm, seekers, hearts */ body: Container;
  /** what hurts */ shots: Container;
  /** ADDITIVE, over the shots, and the only thing that blooms: hot cores and glows go here */ light: Container;
  /** sparks, rims */ front: Container;
}
/** one part of the picture. begin() hides its pool, end() is after the fight has spoken; nothing is allocated per frame */
export interface Part { begin(f: Frame, L: Layers): void; end(): void; event?(name: Ev, x: number, y: number, n: number): void;
  /** a new fight begins: forget every particle, ring, swell, portal and phase of the last one */
  reset?(): void; release(): void; }

/* dark to bright, eight steps, hue-shifted: outline, deep, dark, dim, body, hot, flare, core */
export const RAMP = {
  blood: [0x050002, 0x16020A, 0x33050F, 0x5E0A16, 0x9A1420, 0xD92A26, 0xFF6A48, 0xFFE9D6],
  ember: [0x060102, 0x1C0406, 0x40090A, 0x76130C, 0xB82414, 0xF4461E, 0xFF8E48, 0xFFF0D2],
  shade: [0x050006, 0x160214, 0x32062E, 0x5C0C4A, 0x981A64, 0xDC2E72, 0xFF7AA0, 0xFFE6F0],
  lament: [0x020308, 0x0A0E1C, 0x18203C, 0x2E3A66, 0x56669E, 0x8E9ED6, 0xC8D6F8, 0xFFFFFF],
  /** the blue soul's things and what is safe */
  cold: [0x02040A, 0x081226, 0x12284A, 0x1E4A7C, 0x3A7AB8, 0x6CB4E8, 0xB0E0FF, 0xF4FCFF],
  /** the player's own magic */
  soul: [0x04030A, 0x100A22, 0x221444, 0x3E2678, 0x6A48B4, 0x9A7CFF, 0xCDBEFF, 0xFFFFFF]
} as const;
export type RampId = keyof typeof RAMP;
export const PLACE: readonly RampId[] = ['blood', 'ember', 'shade', 'lament'];

/** events: one call from the fight feeds sparks, warps, flashes and sound. n = strength or count, about 1 */
export type Ev =
  | 'intro' | 'wake' | 'phase' | 'break' | 'breakBeat' | 'desperation' | 'win' | 'death' | 'hurt' | 'hit' | 'crit' | 'graze'
  | 'cast' | 'shoot' | 'hellblast' | 'fireblast' | 'gigablast' | 'fireBurst' | 'gigaBurst' | 'bombArm' | 'bombBurst' | 'arrow'
  | 'beamCharge' | 'beamFire' | 'beamEnd' | 'rayWarn' | 'rayFire' | 'boltWarn' | 'boltStrike' | 'pillarWarn' | 'pillarRise' | 'rendWarn' | 'rendCut' | 'slash'
  | 'teleOut' | 'teleIn' | 'dashWind' | 'dashGo' | 'hexSet' | 'hexClose' | 'boxClose' | 'boxOpen' | 'shieldUp' | 'shieldHit' | 'shieldDown'
  | 'wormSpawn' | 'wormDash' | 'wormDie' | 'heartDie' | 'brosSpawn' | 'broHit' | 'broDie' | 'broPunch' | 'broSlash' | 'seekSpawn' | 'seekShoot' | 'seekDie'
  | 'demonSpawn' | 'demonCharge' | 'soulsLoose' | 'lavaWarn' | 'lavaRise' | 'boneWarn' | 'boneGo' | 'gravity' | 'eyeOpen' | 'eyeFire' | 'darken' | 'soulFire' | 'soulBeam';

/* ── the parts. k is always 0..1: how far a warning has run, or how much of a thing's life is over ── */

/** the sky of fire outside the box, runes, her brimstone frame, smoke at the inner edge, cinders. Knows only the Frame. */
export type Place = Part;

/** warnings and the things of the gravity section */
export interface Marks extends Part {
  /** a lane that will hurt: `half` = its exact half width */
  lane(x0: number, y0: number, x1: number, y1: number, half: number, k: number, safe?: boolean): void;
  ring(x: number, y: number, r: number, k: number, safe?: boolean): void;
  rect(x: number, y: number, w: number, h: number, k: number, safe?: boolean): void;
  fan(x: number, y: number, r: number, a0: number, a1: number, k: number, safe?: boolean): void;
  /** the path a curling shot takes: x,y pairs */
  curve(pts: readonly number[], k: number, safe?: boolean): void;
  /** burnt cut left in the floor */
  scar(x0: number, y0: number, x1: number, y1: number, k: number): void;
  /** an alchemical seal: her casts, a hex (r shrinks), a portal's mouth, a demon's ritual. kind picks the drawing, spin in turns a second */
  seal(x: number, y: number, r: number, k: number, kind: 'cast' | 'hex' | 'portal' | 'ritual', ramp?: RampId): void;
  /** the pit of an eye in the wall, k = how open; hot = it looks at you now */
  eye(x: number, y: number, k: number, hot: number): void;
  /** a bone of width 2*half; cold = the ones you stay under */
  bone(x: number, y0: number, y1: number, half: number, cold: boolean, alpha: number, side: number): void;
  ledge(x: number, y: number, w: number): void;
  /** the blue soul's floor */
  blue(on: boolean): void;
}
/** everything that is a stream of fire */
export interface Beams extends Part {
  /** a brimstone ray, hurt half width `half`; grow 0..1 opens it, fade 1..0 closes it. mouth: a flare at x0,y0. splash: it hits a wall at x1,y1 */
  ray(x0: number, y0: number, x1: number, y1: number, half: number, o?: { grow?: number; fade?: number; ramp?: RampId; mouth?: boolean; splash?: boolean; wall?: boolean }): void;
  /** a column of dark flame with lightning in it, from y1 up to y0; k 0..1 rising, fade 1..0 */
  pillar(x: number, y0: number, y1: number, half: number, k: number, fade: number): void;
  /** brimstone lightning: x0,y0,x1,y1 per piece */
  bolt(segs: ReadonlyArray<{ x0: number; y0: number; x1: number; y1: number }>, half: number, fade: number): void;
  /** the cut of a rend: white slit that opens and dies */
  cut(x0: number, y0: number, x1: number, y1: number, half: number, k: number): void;
  /** burning floor from x0 to x1, its surface at y; k 0..1 warning, then lit */
  lava(x0: number, x1: number, y: number, bottom: number, k: number, lit: boolean): void;
  /** the burning ceiling whose underside is at y */
  ceiling(y: number, k: number, lit: boolean): void;
  /** all of the box but `hole` burns */
  veil(hole: Box): void;
}
export interface Shot { x: number; y: number; vx: number; vy: number; r: number; k?: number; look?: string; tag?: string; age?: number; fuse?: number; rot?: number; }
export interface Shots extends Part {
  shot(b: Shot, i: number): void;
  /** a burst, k 0..1 over its 0.8 s; r = how far it reaches */
  burst(x: number, y: number, r: number, k: number): void;
  /** a ball of plasma: white, with a torn burning rim; k 0..1 of its life */
  orb(x: number, y: number, r: number, k: number, ramp?: RampId): void;
  /** the player's: his small shots, the split fireball, `big` */
  mine(x: number, y: number, vx: number, vy: number, big: boolean, age: number): void;
}
export interface WitchState {
  x: number; y: number; vx: number; vy: number;
  /** sheet cell */ frame: number; col: number;
  mode: 'intro' | 'fight' | 'break' | 'won';
  /** seconds since that mode began */ age: number;
  /** 0..1 */ shield: number; cast: number; wind: number; hurt: number;
  /** she charges: afterimages */ dash: boolean;
}
export interface Witch extends Part { witch(w: WitchState): void;
  /** SHE WAITS in burning letters, over the death menu. age in ticks */
  waits(age: number): void; }
/** rot = how far the sheet is turned: its art looks up, so rot is the heading + a quarter turn, as in Terraria */
export interface Bead { x: number; y: number; rot: number; }
export interface Cast extends Part {
  bro(b: { kind: 'fist' | 'blade'; x: number; y: number; vx: number; vy: number; face: 1 | -1; frame: number; wind: number; dash: boolean; mad: boolean; hurt: number; id: number }): void;
  worm(head: Bead, beads: readonly Bead[], o: { wind: number; dash: boolean; age: number }): void;
  heart(x: number, y: number, hurt: number, i: number): void;
  seeker(x: number, y: number, rot: number, wind: number, hurt: number, i: number): void;
}
/** particles, bent air, flashes: all of it from event(), plus `heat` and `trail` said each frame */
export interface Fx extends Part {
  event(name: Ev, x: number, y: number, n: number): void;
  /** hot air for this frame */
  heat(x: number, y: number, r: number, p: number): void;
}
