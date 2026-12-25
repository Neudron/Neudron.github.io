/* Exo Mechs: the shared contract. Every lane imports from here; nobody forks it.
   Units: logical px on a 1280x720 stage (1 Terraria px = 1 logical px), 60 ticks a second, angles in radians, +y down.
   Mechanics ported from Infernum (Javyz, MIT) and Wrath of the Machines (Lucille Karma, MIT): see img/act4/CREDITS.md. */

export const W = 1280, H = 720;
/** Where the box rests: the band under it (y > 640) is the HUD's. */
export const BOX = { x: 640, y: 372, w: 620, h: 380 };
export const TAU = Math.PI * 2;

export type MechId = 'thanatos' | 'ares' | 'artemis' | 'apollo' | 'draedon';
/** One pick on the select screen. The twins share one pool. */
export type TeamId = 'thanatos' | 'ares' | 'twins';
/** Hostile colours. One tone per attack: colour says who, shape says what. */
export type Tone = 'red' | 'orange' | 'green' | 'cyan' | 'violet' | 'gold' | 'white';
/** 'any' hurts always. 'move': orange, safe while you move. 'still': green, safe while you stand. */
export type Rule = 'any' | 'move' | 'still';

export type HzKind = 'orb' | 'beam' | 'arc' | 'blast' | 'ring' | 'zone' | 'cone' | 'body';
export type Skin =
  | 'laser' | 'exolaser' | 'plasma' | 'tesla' | 'pulse' | 'gauss' | 'missile' | 'mine' | 'nuke' | 'spark' | 'gas' | 'lens' | 'rotor' | 'light'
  | 'deathray' | 'overdrive' | 'katana' | 'slash' | 'portal' | 'fire' | 'chain' | 'worm' | 'holo' | 'field';

/** A hazard is plain data. stepHz() moves it, hurts() decides, the painter draws it: all three read the same numbers,
    so what is drawn is what hurts, and the bot can clone it and look ahead. Never put a function in one. */
export interface Hz {
  id: number; k: HzKind; skin: Skin; tone: Tone; rule: Rule;
  /** ticks lived; harmless while t < warn; hurts for `on` ticks; then fades for `off` ticks and is gone */
  t: number; warn: number; on: number; off: number;
  x: number; y: number; vx: number; vy: number;
  /** acceleration added each tick, then speed *= drag, capped at max (0 = no cap) */
  ax: number; ay: number; drag: number; max: number;
  /** homing: turn up to `turn` rad a tick toward the player for `home` ticks after warn */
  turn: number; home: number;
  /** orb/blast/ring radius; gr = growth a tick */
  r: number; gr: number;
  /** beam/cone/zone angle and its spin a tick */
  a: number; va: number;
  /** beam/cone length, beam width (full) / ring thickness / arc width */
  len: number; w: number;
  /** zone height (w = its width; x,y = centre) */
  h: number;
  /** cone half angle */
  spread: number;
  /** arc end point; from/to = ids of hazards whose centres it follows */
  x2: number; y2: number; from: number; to: number;
  /** ring gaps: [angle, half width] pairs, turning with va */
  gaps: number[];
  /** body: x,y,r triplets written by the mech every tick */
  pts: number[];
  /** the mech it belongs to (its death clears it) */
  own: MechId | '';
  /** melee sends it back (gauss nuke) */
  bat: boolean; batted: boolean;
  /** the script moves it by hand every tick: the bot extrapolates from the last step */
  driven: boolean; /** a beam nobody gets through while it burns: it sets you back, dash or not */ bar?: boolean; /** a beam strung between two posts: nothing on the way stops it, max is its length */ strung?: boolean; /** raise this picture at its mouth, whoever stands there */ node?: string; px: number; py: number; pa: number;
  /** leave the stage by more than this and it is dropped */
  cull: number;
  /** painter's own: a stable random 0..1 */
  seed: number;
  dead: boolean;
}

/** One link of the worm. */
export interface Seg { x: number; y: number; a: number; open: number; want: number; spring: number; force: number; plate: number; plateV: number; dead: boolean; }

export type Gun = 'laser' | 'plasma' | 'tesla' | 'gauss' | 'pulse' | 'katana' | 'none';
/** One Ares arm. 0 back left, 1 front left, 2 front right, 3 back right. */
export interface Arm {
  gun: Gun; x: number; y: number; vx: number; vy: number;
  /** rest offset from the body; set by the script, reached by a spring of `k` */
  tx: number; ty: number; k: number;
  /** aim angle and the angle it turns to at `turn` rad a tick */
  a: number; ta: number; turn: number;
  /** 0..1 muzzle charge; 0..1 recoil (decays); on = attached and drawn */
  charge: number; kick: number; on: boolean; glow: number;
  /** katana swing 0..1 for the painter; -1 sheathed */
  swing: number;
}

export interface Mech {
  id: MechId; team: TeamId | 'draedon';
  /** in the fight at all / taking part in the current act */
  alive: boolean; on: boolean;
  x: number; y: number; vx: number; vy: number; a: number; va: number;
  /** depth: 0 = the box's plane, 1..6 = background (scale 1/(1+z*.35)), below 0 = in front of the box */
  z: number; tz: number; alpha: number;
  /** 0..1: heat glow, damage flash, instability before death, silhouette */
  heat: number; hurt: number; unstable: number; dark: number;
  /** animation intent for the painter, e.g. 'idle' 'laugh' 'charge' 'fire' 'open' 'phase2' */
  pose: string; poseT: number;
  /** the head's jaw (Thanatos), the lens (twins), 0..1 */
  jaw: number; lens: number; flame: number;
  /** share of a hit that lands when no part says otherwise. 0 = armoured */
  soft: number; hitR: number;
  /** share of all damage it takes right now (a combo lowers it while partners stand together); unset = 1 */
  take?: number;
  /** its metal hurts on contact (worm segments inside the box, a charging twin) */
  touch: boolean;
  segs: Seg[]; arms: Arm[];
  /** worm: curvature damping 0..1 (WotM SegmentReorientationStrength), below 0 = loose links a cut places; spacing in px */
  stiff: number; gap: number;
}

export interface Team { id: TeamId | 'draedon'; hp: number; max: number; dead: boolean; }

/** What the player's weapons can reach this tick. mul scales the damage. */
export interface Target { x: number; y: number; r: number; mech: MechId; part: number; mul: number; hz?: number; }

export type EvKind = 'shake' | 'burst' | 'ring' | 'flash' | 'warp' | 'sfx' | 'say' | 'cue' | 'hitstop' | 'scar' | 'debris' | 'sky' | 'music' | 'title' | 'impact';
/** Anything seen or heard that does not change the fight. The sim writes, the stage and the sound read. Headless drops them. */
export interface Ev { k: EvKind; x: number; y: number; a: number; n: number; s: string; tone: Tone; t: number; }

export interface Input { left?: boolean; right?: boolean; up?: boolean; down?: boolean; focus?: boolean; dash?: boolean; }

/** yield n = wait n ticks (bare yield = 1). yield* another script to run it inline. */
export type Script = Generator<number | void, void, void>;

export interface Attack {
  id: string;                       /* 'thanatos.rotor' */
  name: string;                     /* shown on the studio list and in practice */
  who: MechId[];                    /* the mechs it needs on stage */
  /** the one-glyph lesson shown for 0.8 s before it: what the hands must do */
  cue: 'move' | 'still' | 'dash' | 'gap' | 'strike' | 'bat' | 'weave' | 'hide' | 'circle';
  tone: Tone;
  /** where the numbers come from: repo path:lines, or 'own' */
  ref: string;
  /** the punish window at the end, ticks: vents open, arms low. Default 90 */
  rest?: number;
  /** only from this pressure up: 0 first meeting (default), 1 wounded, 2 berserk */
  lv?: number;
  /** a signature: in a kill act it comes second, then joins the bag; never in acts 1-3 */
  sig?: boolean;
  run(c: import('./sim.ts').Ctx): Script;
}
