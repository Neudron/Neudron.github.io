/* Polterghast: the shared contract. Room px: 1 = 1 world px, origin = the chamber's top left tile, +y down, 60 ticks a second, angles in radians.
   Moves after Infernum Mode's Polterghast (Copyright (c) 2025 Javyz, MIT: see img/act4/CREDITS.md). */
import type { Hz, Script, Tone } from '../exo/types.ts';
import type { Ctx } from './sim.ts';
export type { Ev, Script, Tone } from '../exo/types.ts';

/** the room: its air is x0..x1 by y0..y1, y1 = the top of the floor. The hero runs 3 px a tick, jumps 54 px high, a dash covers 86 px */
export const R = { w: 640, h: 368, x0: 32, x1: 608, y0: 32, y1: 336, cx: 320, cy: 176 };

/** A hazard is plain data and its whole future is in it: stepP() moves it, hurts() decides, the painter draws it, the bot runs it ahead. Never move one by hand. */
export interface PHz extends Hz {
  /** stands still until its warning is over */ hold: boolean;
  /** turns its speed by this many radians a tick (a curved flight) */ curl: number;
  /** circles (ox, oy) at radius or, angle oa, turning ow and widening ogr a tick; or = 0: it does not */ ox: number; oy: number; or: number; oa: number; ow: number; ogr: number;
  /** he rides it: his body goes where it goes, from the end of its warning on */ boss: boolean;
  /** a claw rides it */ hook: number;
  /** a down-swing bounces off it and it pops */ pop: boolean;
  /** painter's pick */ look: Look;
}
export type Look = 'lane' | 'claw' | 'body' | 'soul' | 'bright' | 'wisp' | 'ring' | 'vortex' | 'column' | 'drop' | 'dark' /* felt, not drawn: the shroud is its picture */;

export type Pose = 'hang' | 'wind' | 'lunge' | 'cling' | 'stuck' | 'fallen' | 'bud' | 'gone' | 'spent' | 'dying';
export interface Boss {
  x: number; y: number; vx: number; vy: number; /** lean, 0 = upright, horns up */ a: number;
  alpha: number; pose: Pose; poseT: number;
  /** 0 = nothing reaches him; 1 = open to the axe */ soft: number;
  /** ticks left on the floor, open */ open: number;
  hp: number; max: number; /** damage flash, decays */ hurt: number;
  /** the water shows him (the choir's tell) */ mirror: boolean;
}
/** hold: at its ring in the wall. free: a script moves it. stuck: in the stone, one swing cuts it. cut: gone until he is back up */
export interface Hook { i: number; hx: number; hy: number; x: number; y: number; st: 'hold' | 'free' | 'stuck' | 'cut'; t: number; left: number; }
/** a ghost of him: no body, it only looks and lunges */
export interface Ghost { x: number; y: number; a: number; alpha: number; real: boolean; /** the axe met it */ popped?: boolean; }
/** a column of air that throws the hero up and gives the dash back */
export interface Draft { x: number; w: number; y0: number; y1: number; t: number; life: number; }

export interface Attack {
  id: string; name: string; /** what the hands do, for the studio and the judges */ idea: string; tone: Tone;
  /** where it comes from */ ref: string;
  /** the breath after it, ticks at medium */ rest?: number;
  run(c: Ctx): Script;
}
/** what the hero is this tick; y = his chest */
export interface Hero { x: number; y: number; vx: number; vy: number; ground: boolean; inv: number; }
