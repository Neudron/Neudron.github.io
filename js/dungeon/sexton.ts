/* Lane A4: the Sexton (d9, once). Built like the crypt's attacks: generator scripts with waits, hazards as pure data (js/exo/hz.ts),
   so one source draws, hurts and is tested by the look-ahead bot. SPEC-FOES "The Sexton". */
import { armed, hurts, makeHz, stepHz, warnU } from '../exo/hz.ts';
import type { Hz, Script } from '../exo/types.ts';
import type { Dgn, Kind, Live } from './types.ts';
import { reach as axeBox } from '../polt/bot.ts';
import { hash } from './gfx/paint.ts';

export const T = 16;
export const ARENA = {
  x0: 24 * T,       /* 384 px: physical west edge of the arena */
  engageX: 34 * T,  /* 544 px: crossing x 34 going right wakes Sexton (on-screen from homeX 52*T) */
  x1: 58 * T,       /* 928 px: left face of the great bell */
  chargeMinX: 24 * T + 16, /* 400 px: left wall stop for shoulder charge */
  chargeMaxX: 58 * T - 18, /* 910 px: right stop against the bell bronze */
  homeX: 52 * T,    /* 832 px: kneeling spot beside the bell, back to x 24 */
  yTop: 124 * T,    /* 1984 px */
  yFloor: 141 * T,  /* 2256 px: floor top (air ends at row 140) */
  leaveX: 21 * T,   /* 336 px: hero may leave left; Sexton walks back, heals nothing */
  leaveRightX: 72 * T,
};

export const TUNE = {
  hp: 18,
  w: 32, h: 44,
  hurtInv: 60,        /* f safety for hero after taking a hit */
  bossInv: 26,        /* f brief armor recovery between player hits (helps pace to ~50 s on medium) */
  minWarn: 18,        /* higher tiers never cut a warning under 18 f */
  halfCut: 6,         /* under half health (hp <= 9) he rests 6 f less */
  stagger: 60,        /* f staggered when returning hammer is struck */
  deathFrames: 50,    /* f armour falls apart piece by piece */
  walkV: 1.5,         /* px/f (~90 px/s) walking back to bell or closing distance */
  stepTowardV: 1.0,   /* px/f pacing while resting */
  /* hammer */
  hammerWarn: 28,
  hammerOutF: 13,
  hammerHangF: 10,
  hammerBackF: 13,    /* 13 + 10 + 13 = 36 f */
  hammerDist: 4.5 * T, /* 72 px */
  hammerYOff: 32,     /* floorY - 32: standing hero (hurt circle top floorY-18) runs cleanly under; axe reaches floorY-34 */
  hammerR: 11,
  hammerRest: 28,
  /* shoulder */
  shoulderWarn: 30,
  shoulderV: 3,       /* 180 px/s = 3 px/f */
  shoulderW: 34,
  shoulderH: 34,      /* hunched shoulder charge, cleanly jumpable */
  shoulderRest: 34,
  shoulderWallRest: 52,
  /* toll */
  tollWarn: 34,
  tollActive: 10,
  tollWaveV: 140 / 60, /* 140 px/s */
  tollWaveW: 14,
  tollWaveH: 24,      /* 1.5 tiles high */
  tollRest: 40,
  heartR: 8,          /* hero hurt circle radius, matches polt/sim.ts */
};

export type MoveId = 'hammer' | 'shoulder' | 'toll';
export const ORDER: readonly MoveId[] = ['hammer', 'shoulder', 'hammer', 'toll'];
export type SextonState = 'idle' | 'returning' | 'fight' | 'stagger' | 'dying' | 'gone';

export interface SextonHz extends Hz {
  look: 'hammer' | 'lane' | 'toll_warn' | 'wave';
  /** hammer path endpoints (world px) */
  sx: number; sy: number; tx: number; ty: number;
  /** hammer leg: 'out' | 'hang' | 'back' */
  leg?: 'out' | 'hang' | 'back';
  /** true when hammer is on the way back and can be struck to stagger him */
  ret?: boolean;
  /** true when player struck the returning hammer */
  parried?: boolean;
  /** rides Sexton's body while live */
  body?: boolean;
  /** world tick age inside current leg */
  legT?: number;
  /** total duration for each hammer leg */
  outF?: number; hangF?: number; backF?: number;
}

export interface SextonHero { x: number; y: number; vx: number; vy: number; ground: boolean; inv: number; }
export interface SextonEv { k: 'sfx' | 'shake' | 'dust' | 'bell' | 'died' | 'hit' | 'parry'; s?: string; x: number; y: number; n?: number; }
export interface ArmorPiece { x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number; c: string; edge: string; ground: boolean; shape?: number; }
interface Thread { g: Script; wait: number; done: boolean; }

/** pure helper: warn ticks adjusted for difficulty tier (0..1, medium 0.46), never under minWarn (18 f) */
export function warnFrames(base: number, hard = 0.46): number {
  const k = hard < 0.46 ? 1 + (0.46 - hard) / 0.46 * 0.25 : 1 - (hard - 0.46) / 0.54 * 0.25;
  return Math.max(TUNE.minWarn, Math.round(base * k));
}

export function makeSextonHz(o: Partial<SextonHz>): SextonHz {
  const base = makeHz(o) as SextonHz;
  return Object.assign(base, { look: 'hammer' as const, sx: base.x, sy: base.y, tx: base.x, ty: base.y }, o);
}
export function cloneSextonHz(h: SextonHz): SextonHz { return { ...h }; }

/** Step one Sexton hazard purely (used by both SextonSim and the look-ahead bot). */
export function stepSextonHz(h: SextonHz, px: number, py: number): void {
  if (h.look === 'hammer') {
    h.px = h.x; h.py = h.y; h.t++;
    if (h.t < h.warn) {
      h.ret = false;
      h.leg = 'out';
      /* spins behind him during warn */
      return;
    }
    const age = h.t - h.warn;
    const outF = h.outF ?? TUNE.hammerOutF;
    const hangF = h.hangF ?? TUNE.hammerHangF;
    const backF = h.backF ?? TUNE.hammerBackF;
    if (age < outF) {
      const u = (age + 1) / outF;
      const e = 1 - (1 - u) * (1 - u);
      h.x = h.sx + (h.tx - h.sx) * e;
      h.y = h.sy + (h.ty - h.sy) * e;
      h.leg = 'out'; h.ret = false;
      h.a += 0.55;
    } else if (age < outF + hangF) {
      h.x = h.tx; h.y = h.ty;
      h.leg = 'hang'; h.ret = false;
      h.a += 0.45;
    } else if (age < outF + hangF + backF) {
      const u = (age - outF - hangF + 1) / backF;
      const e = u * u;
      h.x = h.tx + (h.sx - h.tx) * e;
      h.y = h.ty + (h.sy - h.ty) * e;
      h.leg = 'back'; h.ret = !h.parried;
      h.a -= 0.6;
    } else {
      h.dead = true;
    }
    if (h.t >= h.warn + h.on + h.off) h.dead = true;
    return;
  }
  if (h.look === 'wave') {
    h.px = h.x; h.py = h.y;
    stepHz(h, px, py);
    if (h.x + h.w / 2 < ARENA.x0 || h.x - h.w / 2 > ARENA.x1) h.dead = true;
    return;
  }
  h.px = h.x; h.py = h.y;
  stepHz(h, px, py);
}

/** Deterministic PRNG matching exo/sim.ts */
function rng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pure, screenless Sexton boss simulation. Shared by the game, the bot, and headless tests. */
export class SextonSim {
  t = 0;
  hard: number;
  seed: number;
  r: () => number;
  /** position = bottom-center (feet on ARENA.yFloor) */
  x = ARENA.homeX;
  y = ARENA.yFloor;
  vx = 0;
  face = 1; /* starts facing right toward the bell, back to player entering from x 24 */
  hp = TUNE.hp;
  maxHp = TUNE.hp;
  inv = 0;      /* boss brief hurt cooldown */
  hurtFlash = 0;
  state: SextonState = 'idle';
  move: MoveId | null = null;
  movePhase: 'warn' | 'active' | 'rest' | 'none' = 'none';
  phaseT = 0;
  orderIdx = 0;
  staggerT = 0;
  deathT = 0;
  hitWall = false;
  hz: SextonHz[] = [];
  ev: SextonEv[] = [];
  pieces: ArmorPiece[] = [];
  stats = { hitsTaken: 0, hitsDealt: 0, parries: 0, moves: { hammer: 0, shoulder: 0, toll: 0 }, by: {} as Record<string, number> };
  /** output signal to host */
  hit = 0;
  hitDir = 1;
  dashBack = false;
  private thread: Thread | null = null;
  private ids = 1;
  private hero: SextonHero = { x: ARENA.x0 - 64, y: ARENA.yFloor - 10, vx: 0, vy: 0, ground: true, inv: 0 };
  private wasHeroX = ARENA.x0 - 64;
  private wasHeroY = ARENA.yFloor - 10;

  constructor(o: { seed?: number; hard?: number; killed?: boolean } = {}) {
    this.seed = o.seed ?? 1;
    this.hard = o.hard ?? 0.46;
    this.r = rng(this.seed);
    if (o.killed) {
      this.hp = 0;
      this.state = 'gone';
      this.buildPieces(true);
    }
  }

  get cx(): number { return this.x; }
  get cy(): number { return this.y - TUNE.h / 2; }
  get over(): boolean { return this.state === 'gone' || this.state === 'dying'; }
  get engaged(): boolean { return this.state === 'fight' || this.state === 'stagger'; }
  get restCut(): number { return this.hp <= Math.floor(this.maxHp / 2) ? TUNE.halfCut : 0; }
  get targetable(): boolean { return this.state !== 'dying' && this.state !== 'gone'; }

  private emit(k: SextonEv['k'], o: Partial<SextonEv> = {}): void {
    this.ev.push({ k, x: this.cx, y: this.cy, ...o });
    if (this.ev.length > 120) this.ev.splice(0, 60);
  }
  private addHz(o: Partial<SextonHz>): SextonHz {
    const h = makeSextonHz({ id: this.ids++, seed: this.r(), ...o });
    this.hz.push(h);
    return h;
  }
  private clearHz(): void { this.hz.length = 0; }
  private startMoveScript(g: Script): void { this.thread = { g, wait: 0, done: false }; }

  private rest(base: number): number {
    return Math.max(12, base - this.restCut);
  }

  /** Should the fight begin from this hero position? */
  private checkStart(h: SextonHero): boolean {
    const inBandY = h.y >= ARENA.yTop && h.y <= ARENA.yFloor + 8;
    const inArenaX = h.x >= ARENA.engageX && h.x <= ARENA.x1;
    const crossedRight = this.wasHeroX < ARENA.engageX && h.x >= ARENA.engageX && inBandY && h.vx >= -0.01;
    const walkingRightIn = inArenaX && inBandY && h.vx > 0 && this.state === 'idle';
    const landedFromAbove = inArenaX && inBandY && this.wasHeroY < ARENA.yTop + 24 && h.y >= ARENA.yTop + 24;
    const alreadyDropped = inArenaX && this.wasHeroY < h.y && !h.ground && h.y < ARENA.yFloor - 48;
    return crossedRight || landedFromAbove || walkingRightIn || alreadyDropped;
  }

  /** Hero left the arena? Sexton walks back to the bell and heals nothing. */
  private checkLeave(h: SextonHero): boolean {
    return h.x < ARENA.leaveX || h.x > ARENA.leaveRightX || h.y < ARENA.yTop - 32 || h.y > ARENA.yFloor + 48;
  }

  private beginFight(): void {
    this.state = 'fight';
    this.face = this.hero.x < this.x ? -1 : 1;
    this.move = null;
    this.movePhase = 'none';
    this.startMoveScript(this.loop());
  }

  private leaveFight(): void {
    this.state = 'returning';
    this.move = null;
    this.movePhase = 'none';
    this.thread = null;
    this.clearHz();
    this.vx = 0;
  }

  private *loop(): Script {
    /* brief turn-to-face beat on engage */
    this.face = this.hero.x < this.x ? -1 : 1;
    yield 18;
    while (this.state === 'fight') {
      const m = ORDER[this.orderIdx % ORDER.length];
      this.orderIdx++;
      this.move = m;
      this.stats.moves[m]++;
      this.face = this.hero.x < this.x ? -1 : 1;
      if (m === 'hammer') yield* this.doHammer();
      else if (m === 'shoulder') yield* this.doShoulder();
      else yield* this.doToll();
    }
  }

  private *doHammer(): Script {
    const warn = warnFrames(TUNE.hammerWarn, this.hard);
    const dir = this.hero.x < this.x ? -1 : 1;
    this.face = dir;
    const sy = ARENA.yFloor - TUNE.hammerYOff;
    const sx = Math.max(ARENA.x0 + 20, Math.min(ARENA.x1 - 24, this.x + dir * 8));
    const tx = Math.max(ARENA.x0 + 18, Math.min(ARENA.x1 - 22, sx + dir * TUNE.hammerDist));
    const ty = sy;
    const active = TUNE.hammerOutF + TUNE.hammerHangF + TUNE.hammerBackF;

    this.movePhase = 'warn';
    this.phaseT = 0;
    this.emit('sfx', { s: 'warn/sexton-hammer', x: this.x, y: sy });
    const h = this.addHz({
      k: 'orb', look: 'hammer', tone: 'gold', rule: 'any',
      x: this.x - dir * 18, y: sy - 6, r: TUNE.hammerR,
      sx, sy, tx, ty,
      warn, on: active, off: 0,
      outF: TUNE.hammerOutF, hangF: TUNE.hammerHangF, backF: TUNE.hammerBackF,
      bat: true,
    });
    for (let i = 0; i < warn; i++) {
      this.phaseT = i;
      /* keep hammer anchored behind him during telegraph */
      h.x = this.x - dir * 18;
      h.y = sy - 6;
      h.a += 0.35;
      yield;
    }

    this.movePhase = 'active';
    this.phaseT = 0;
    this.emit('sfx', { s: 'sexton/hammer', x: sx, y: sy });
    for (let i = 0; i < active; i++) {
      this.phaseT = i;
      if (h.dead || h.parried) break;
      yield;
    }

    this.movePhase = 'rest';
    this.phaseT = 0;
    const r = this.rest(TUNE.hammerRest);
    for (let i = 0; i < r; i++) {
      this.phaseT = i;
      this.paceTowardHero(TUNE.stepTowardV * 0.7);
      yield;
    }
    this.vx = 0;
  }

  private *doShoulder(): Script {
    const warn = warnFrames(TUNE.shoulderWarn, this.hard);
    const dir = this.hero.x < this.x ? -1 : 1;
    this.face = dir;
    this.hitWall = false;

    const endX = dir > 0 ? ARENA.chargeMaxX : ARENA.chargeMinX;
    const dist = Math.abs(endX - this.x);
    const laneMid = (this.x + endX) / 2;

    this.movePhase = 'warn';
    this.phaseT = 0;
    this.emit('sfx', { s: 'warn/sexton-shoulder', x: this.x, y: this.cy });
    this.addHz({
      k: 'zone', look: 'lane', tone: 'orange', rule: 'any',
      x: laneMid, y: ARENA.yFloor - TUNE.shoulderH / 2,
      w: Math.max(TUNE.shoulderW, dist + TUNE.shoulderW), h: TUNE.shoulderH,
      warn, on: 0, off: 0,
    });
    for (let i = 0; i < warn; i++) {
      this.phaseT = i;
      yield;
    }

    this.movePhase = 'active';
    this.phaseT = 0;
    this.vx = dir * TUNE.shoulderV;
    const body = this.addHz({
      k: 'zone', look: 'lane', tone: 'red', rule: 'any', body: true,
      x: this.x, y: ARENA.yFloor - TUNE.shoulderH / 2,
      w: TUNE.shoulderW, h: TUNE.shoulderH,
      warn: 0, on: 400, off: 0,
    });
    let frames = 0;
    while (frames < 300) {
      this.phaseT = frames;
      this.x += this.vx;
      if (dir < 0 && this.x <= ARENA.chargeMinX) {
        this.x = ARENA.chargeMinX;
        this.hitWall = true;
        break;
      }
      if (dir > 0 && this.x >= ARENA.chargeMaxX) {
        this.x = ARENA.chargeMaxX;
        this.hitWall = true;
        break;
      }
      body.x = this.x;
      body.y = ARENA.yFloor - TUNE.shoulderH / 2;
      if (frames % 5 === 0) this.emit('dust', { x: this.x - dir * 12, y: ARENA.yFloor - 2, n: 2 });
      frames++;
      yield;
    }
    body.dead = true;
    this.vx = 0;
    if (this.hitWall) {
      this.emit('shake', { x: this.x, y: this.cy, n: 0.45 });
      this.emit('dust', { x: this.x + dir * 14, y: this.cy, n: 8 });
      if (dir > 0) this.emit('bell', { x: ARENA.x1, y: ARENA.yFloor - 48, n: 1 });
    }

    this.movePhase = 'rest';
    this.phaseT = 0;
    const r = this.rest(this.hitWall ? TUNE.shoulderWallRest : TUNE.shoulderRest);
    for (let i = 0; i < r; i++) {
      this.phaseT = i;
      yield;
    }
  }

  private *doToll(): Script {
    const warn = warnFrames(TUNE.tollWarn, this.hard);
    const waveSpeed = TUNE.tollWaveV;
    const waveY = ARENA.yFloor - TUNE.tollWaveH / 2;
    this.face = 1; /* lifts hammer toward the bell */

    this.movePhase = 'warn';
    this.phaseT = 0;
    this.emit('sfx', { s: 'warn/sexton-toll', x: this.x, y: this.cy - 24 });
    /* Two floor wave telegraphs stretching left and right from his strike */
    const warnObj = this.addHz({
      k: 'zone', look: 'toll_warn', tone: 'gold', rule: 'any',
      x: this.x, y: waveY, w: 68, h: TUNE.tollWaveH,
      warn, on: 0, off: 0,
    });
    for (let i = 0; i < warn; i++) {
      this.phaseT = i;
      warnObj.x = this.x;
      yield;
    }

    this.movePhase = 'active';
    this.phaseT = 0;
    this.emit('sfx', { s: 'sexton/toll', x: this.x, y: this.cy });
    this.emit('shake', { x: this.x, y: this.cy, n: 0.35 });
    this.emit('bell', { x: ARENA.x1, y: ARENA.yFloor - 48, n: 2 });
    /* Two sound rings rushing along the floor at 140 px/s, 1.5 tiles (24 px) high */
    const waveL = this.addHz({
      k: 'zone', look: 'wave', tone: 'gold', rule: 'any',
      x: this.x - 18, y: waveY, w: TUNE.tollWaveW, h: TUNE.tollWaveH,
      vx: -waveSpeed, warn: 0, on: 420, off: 0,
    });
    const waveR = this.addHz({
      k: 'zone', look: 'wave', tone: 'gold', rule: 'any',
      x: this.x + 18, y: waveY, w: TUNE.tollWaveW, h: TUNE.tollWaveH,
      vx: waveSpeed, warn: 0, on: 420, off: 0,
    });
    for (let i = 0; i < TUNE.tollActive; i++) {
      this.phaseT = i;
      yield;
    }

    /* Hold rest until both toll waves exit ARENA.x0..x1 ("Never two at once"). */
    this.movePhase = 'rest';
    this.phaseT = 0;
    const r = this.rest(TUNE.tollRest);
    let i = 0;
    while (i < r || !waveL.dead || !waveR.dead) {
      this.phaseT = i;
      this.paceTowardHero(TUNE.stepTowardV * 0.5);
      i++;
      if (i > 440) break;
      yield;
    }
    this.vx = 0;
  }

  private paceTowardHero(speed: number): void {
    const dx = this.hero.x - this.x;
    const targetDist = 80;
    if (Math.abs(dx) <= targetDist) { this.vx = 0; return; }
    const step = Math.sign(dx) * Math.min(speed, Math.abs(dx) - targetDist);
    const nx = this.x + step;
    if (nx >= ARENA.chargeMinX + 20 && nx <= ARENA.chargeMaxX - 16) {
      this.x = nx;
      this.vx = step;
      this.face = Math.sign(dx) || this.face;
    } else this.vx = 0;
  }

  /** Trigger parry stagger (60 f) when the returning hammer is struck. */
  parry(hx: number, hy: number): void {
    this.stats.parries++;
    this.clearHz();
    this.thread = null;
    this.vx = 0;
    this.move = null;
    this.movePhase = 'none';
    this.state = 'stagger';
    this.staggerT = TUNE.stagger;
    this.inv = 0; /* immediately open for punish hits */
    this.emit('parry', { x: hx, y: hy, n: 1 });
    this.emit('shake', { x: hx, y: hy, n: 0.4 });
    this.dashBack = true;
  }

  hurtBoss(n: number, x = this.cx, y = this.cy, ignoreInv = false): boolean {
    if (!this.targetable) return false;
    if (!ignoreInv && this.inv > 0 && this.state !== 'stagger') return false;
    this.hp = Math.max(0, this.hp - n);
    this.inv = this.state === 'stagger' ? 12 : TUNE.bossInv;
    this.hurtFlash = 4;
    this.stats.hitsDealt += n;
    this.emit('hit', { x, y, n });
    if (this.state === 'idle' || this.state === 'returning') this.beginFight();
    if (this.hp <= 0) this.die();
    return true;
  }

  private die(): void {
    this.state = 'dying';
    this.deathT = 0;
    this.move = null;
    this.movePhase = 'none';
    this.thread = null;
    this.vx = 0;
    this.clearHz();
    this.buildPieces(false);
    this.emit('died', { x: this.cx, y: this.cy, n: 1 });
    this.emit('sfx', { s: 'plug/collapse', x: this.cx, y: this.cy });
    this.emit('shake', { x: this.cx, y: this.cy, n: 0.55 });
  }

  private buildPieces(settled: boolean): void {
    /* shape order matches chArmour.clips in js/data/sheets.ts and PIECES in scripts/dungeon/build-foes.mjs:
       0 helm, 1 pauldron, 2 cuirass, 3 maul, 4 gauntlet, 5 greave, 6 tabard */
    const specs: [number, number, number, number, string, string, number][] = [
      [0, -40, 14, 14, '#6E6684', '#B4ACC0', 0],   /* helm */
      [-11, -28, 14, 12, '#5E5674', '#9E96AE', 1], /* left pauldron */
      [5, -28, 14, 12, '#5E5674', '#9E96AE', 1],   /* right pauldron */
      [-6, -21, 18, 22, '#524A68', '#8C849E', 2],  /* cuirass */
      [15, -22, 20, 16, '#5A5270', '#9E96AE', 3],  /* maul */
      [-14, -12, 10, 8, '#645C7A', '#A098B0', 4],  /* left gauntlet */
      [11, -12, 10, 8, '#645C7A', '#A098B0', 4],   /* right gauntlet */
      [-8, -6, 12, 18, '#4A425E', '#827A94', 5],   /* left greave */
      [3, -6, 12, 18, '#4A425E', '#827A94', 5],    /* right greave */
      [0, -14, 18, 8, '#6D2540', '#933C50', 6],    /* tabard */
    ];
    this.pieces = specs.map(([ox, oy, w, h, c, edge, shape], i) => {
      const s = hash(i, this.seed, 41) - 0.5;
      const vx = s * 2.4 + (ox === 0 ? 0 : Math.sign(ox) * 0.85);
      const vy = -1.7 - hash(i, this.seed, 42) * 1.4;
      if (settled) {
        return {
          x: this.x + ox * 1.5 + s * 8,
          y: ARENA.yFloor - h / 2,
          vx: 0, vy: 0,
          rot: shape === 6 ? 0 : shape === 3 ? 0 : shape === 0 ? 0.25 : (hash(i, this.seed, 43) - 0.5) * 1.8, vr: 0,
          w, h, c, edge, ground: true, shape,
        } as ArmorPiece;
      }
      return { x: this.x + ox, y: ARENA.yFloor + oy, vx, vy, rot: 0, vr: s * 0.2, w, h, c, edge, ground: false, shape } as ArmorPiece;
    });
  }

  /** Axe swing box in world px. Checks returning hammer first (parry = 60 f stagger), then Sexton body. */
  axe(x0: number, y0: number, x1: number, y1: number, charged = false, _down = false): number {
    if (!this.targetable) return 0;
    const near = (x: number, y: number, r: number): boolean =>
      Math.hypot(x - Math.max(x0, Math.min(x1, x)), y - Math.max(y0, Math.min(y1, y))) <= r;
    /* returning hammer parry */
    for (const h of this.hz) {
      if (!h.dead && h.look === 'hammer' && h.ret && !h.parried && near(h.x, h.y, h.r + 10)) {
        h.parried = true;
        this.parry(h.x, h.y);
        return 1;
      }
    }
    /* Sexton body */
    if (this.cx + TUNE.w / 2 > x0 && this.cx - TUNE.w / 2 < x1 && this.y > y0 && this.y - TUNE.h < y1) {
      const dmg = charged ? 1 : 1; /* spec: 18 hits */
      if (this.hurtBoss(dmg, this.cx, this.cy)) { this.dashBack = true; return 1; }
    }
    return 0;
  }

  private hurtHero(x: number, src: string): void {
    if (this.hero.inv > 0 || this.hit || this.over) return;
    this.hit = 1;
    this.hitDir = Math.sign(this.hero.x - x) || 1;
    this.stats.hitsTaken++;
    this.stats.by[src] = (this.stats.by[src] || 0) + 1;
  }

  tick(h: SextonHero): void {
    this.hero = h;
    this.t++;
    if (this.inv > 0) this.inv--;
    if (this.hurtFlash > 0) this.hurtFlash--;

    if (this.state === 'gone') { this.wasHeroX = h.x; this.wasHeroY = h.y; return; }

    if (this.state === 'dying') {
      this.deathT++;
      for (const p of this.pieces) {
        if (p.ground) continue;
        /* stagger release piece by piece across first 28 f */
        const i = this.pieces.indexOf(p);
        if (this.deathT < i * 3) continue;
        p.vy += 0.16;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y >= ARENA.yFloor - p.h / 2) {
          p.y = ARENA.yFloor - p.h / 2;
          p.vy = -p.vy * 0.25;
          p.vx *= 0.45;
          p.vr *= 0.3;
          if (Math.abs(p.vy) < 0.35) { p.vy = 0; p.vx = 0; p.vr = 0; p.ground = true; }
        }
      }
      if (this.deathT >= TUNE.deathFrames) {
        this.state = 'gone';
        for (const p of this.pieces) { p.y = ARENA.yFloor - p.h / 2; p.vx = p.vy = p.vr = 0; p.ground = true; }
      }
      this.wasHeroX = h.x; this.wasHeroY = h.y;
      return;
    }

    if (this.state === 'idle') {
      this.face = 1; /* back to player */
      if (this.checkStart(h)) this.beginFight();
      this.wasHeroX = h.x; this.wasHeroY = h.y;
      return;
    }

    if (this.state === 'returning') {
      if (this.checkStart(h)) { this.beginFight(); this.wasHeroX = h.x; this.wasHeroY = h.y; return; }
      const dx = ARENA.homeX - this.x;
      if (Math.abs(dx) <= TUNE.walkV) {
        this.x = ARENA.homeX;
        this.vx = 0;
        this.face = 1;
        this.state = 'idle';
      } else {
        this.face = Math.sign(dx) || 1;
        this.vx = this.face * TUNE.walkV;
        this.x += this.vx;
      }
      this.wasHeroX = h.x; this.wasHeroY = h.y;
      return;
    }

    if (this.checkLeave(h)) {
      this.leaveFight();
      this.wasHeroX = h.x; this.wasHeroY = h.y;
      return;
    }

    if (this.state === 'stagger') {
      this.staggerT--;
      if (this.staggerT <= 0) {
        this.state = 'fight';
        this.startMoveScript(this.loop());
      }
    } else if (this.state === 'fight' && this.thread && !this.thread.done) {
      if (this.thread.wait-- <= 0) {
        const v = this.thread.g.next();
        if (v.done) this.thread.done = true;
        else this.thread.wait = Math.max(0, Math.round((v.value as number) || 1) - 1);
      }
    }

    /* step all hazards from the one source */
    for (const hz of this.hz) {
      stepSextonHz(hz, h.x, h.y);
      if (!hz.dead && hurts(hz, h.x, h.y, TUNE.heartR, true)) {
        this.hurtHero(hz.x, hz.look === 'wave' ? 'toll' : hz.look === 'hammer' ? 'hammer' : 'shoulder');
      }
    }
    if (this.hz.some((hz) => hz.dead)) this.hz = this.hz.filter((hz) => !hz.dead);

    /* Body-contact damage is handled solely by explicit hazards (shoulder spawns a `body` zone),
       never invisible stationary contact during hammer or toll. */

    this.wasHeroX = h.x;
    this.wasHeroY = h.y;
  }
}

/* ── rendering: church sprite sheets (img/act4/church/) via shared dgnFoes.paint + hazards from data ── */
const ARMOUR_CLIPS = ['helm', 'pauldron', 'cuirass', 'maul', 'gauntlet', 'greave', 'tabard'] as const;

function eighth(a: number, n = 8): number {
  return ((Math.round(a / (Math.PI / 4)) % n) + n) % n;
}

/** Exact frame row on chSexton for every Sexton state (matches scripts/dungeon/build-foes.mjs). */
function frameOfSexton(s: SextonSim, sh: any, still: boolean): number {
  const cl = sh && sh.clips;
  if (!cl) return 0;
  const tick = still ? 0 : s.t;
  if (s.state === 'idle' || s.state === 'dying') return cl.idle[0] + (Math.floor(tick / 14) % cl.idle[1]);
  if (s.state === 'stagger') {
    const el = TUNE.stagger - s.staggerT;
    return cl.stagger[0] + (el < 6 ? 0 : el < 14 ? 1 : 2);
  }
  if (s.hurtFlash > 0 && s.movePhase !== 'warn' && s.movePhase !== 'active') return cl.hurt[0];
  if (s.state === 'fight' && s.move === 'hammer') {
    if (s.movePhase === 'warn') {
      const w = warnFrames(TUNE.hammerWarn, s.hard);
      return cl.hammer[0] + (s.phaseT / Math.max(1, w) < 0.55 ? 0 : 1);
    }
    if (s.movePhase === 'active') {
      const hm = s.hz.find((hz) => !hz.dead && hz.look === 'hammer');
      return cl.hammer[0] + (hm?.leg === 'back' ? 4 : hm?.leg === 'hang' ? 3 : 2);
    }
  }
  if (s.state === 'fight' && s.move === 'shoulder') {
    if (s.movePhase === 'warn') {
      const w = warnFrames(TUNE.shoulderWarn, s.hard);
      return cl.charge[0] + (s.phaseT / Math.max(1, w) < 0.5 ? 0 : 1);
    }
    if (s.movePhase === 'active') {
      return cl.charge[0] + 2 + (Math.floor((still ? 0 : s.phaseT) / 4) % 4);
    }
  }
  if (s.state === 'fight' && s.move === 'toll') {
    if (s.movePhase === 'warn') {
      const w = warnFrames(TUNE.tollWarn, s.hard);
      return cl.toll[0] + (s.phaseT / Math.max(1, w) < 0.5 ? 0 : 1);
    }
    if (s.movePhase === 'active') {
      return cl.toll[0] + (s.phaseT < 3 ? 2 : s.phaseT < 6 ? 3 : 4);
    }
    if (s.movePhase === 'rest' && s.phaseT < 10) return cl.toll[0] + 4;
  }
  if (s.state === 'returning' || Math.abs(s.vx) > 0.2) return cl.walk[0] + (Math.floor(tick / 7) % cl.walk[1]);
  return cl.guard[0] + (Math.floor(tick / 12) % cl.guard[1]);
}

/** Snap world/screen coords to the unified s = 2 pixel grid. */
const snap2 = (v: number): number => Math.round(v / 2) * 2;

function dotLine(c: any, x0: number, y0: number, x1: number, y1: number, col: string, gap = 8): void {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 2) return;
  c.fillStyle = col;
  const n = Math.floor(len / Math.max(2, gap));
  for (let i = 0; i <= n; i++) {
    const u = i / Math.max(1, n);
    c.fillRect(snap2(x0 + dx * u), snap2(y0 + dy * u), 2, 2);
  }
}

/** Midpoint circle snapped to exact 2x2 world-pixel blocks (unified s = 2 density). */
function circleRing(c: any, x: number, y: number, r: number, col: string): void {
  c.fillStyle = col;
  const cx = snap2(x), cy = snap2(y);
  const R = Math.max(1, Math.round(r / 2));
  for (let i = 0, j = R, q = 1 - R; i <= j; i++) {
    const px = i * 2, py = j * 2;
    c.fillRect(cx + px, cy - py, 2, 2); c.fillRect(cx - px, cy - py, 2, 2);
    c.fillRect(cx + px, cy + py, 2, 2); c.fillRect(cx - px, cy + py, 2, 2);
    c.fillRect(cx + py, cy - px, 2, 2); c.fillRect(cx - py, cy - px, 2, 2);
    c.fillRect(cx + py, cy + px, 2, 2); c.fillRect(cx - py, cy + px, 2, 2);
    if (q < 0) q += 2 * i + 3; else { q += 2 * (i - j) + 5; j--; }
  }
}

/** Draw the great bell's expanding sound rings (shared here since SKINS.greatbell is empty in skins.ts). */
function drawGreatBellRings(c: any, d: Dgn, camX: number, camY: number): void {
  const gb = d.all('greatbell')[0];
  if (!gb || d.reduced()) return;
  const rt = gb.ringT ?? 999, rm = gb.ringMax ?? 48;
  if (rt >= rm) return;
  const bx = snap2((gb.x + (gb.w || 14) / 2) * T - camX);
  const by = snap2((gb.y + (gb.h || 9) / 2) * T - camY);
  const hits = gb.hits || 1;
  const u = rt / rm;
  const col = hits >= 3 ? (u < 0.4 ? '#F6E0B8' : '#B0A490') : hits === 2 ? '#C8B894' : '#968662';
  const r1 = 18 + u * (hits >= 3 ? 340 : hits === 2 ? 170 : 120);
  circleRing(c, bx, by, r1, col);
  if (hits >= 3 && rt > 10) circleRing(c, bx, by, 12 + (u - 0.04) * 260, '#B0A490');
  if (hits >= 3 && rt > 24) circleRing(c, bx, by, 8 + (u - 0.1) * 180, '#766C64');
  if (hits >= 2 && rt < 28) {
    c.fillStyle = hits >= 3 ? '#B0A490' : '#7C6E52';
    const fx = snap2(bx - 160 * u), fx2 = snap2(bx + 160 * u), fy = snap2(ARENA.yFloor - 2 - camY);
    c.fillRect(fx - 4, fy, 8, 2);
    c.fillRect(fx2 - 4, fy, 8, 2);
  }
}

function drawArmorPiece(c: any, p: ArmorPiece, NEU: any, camX: number, camY: number, still: boolean): void {
  const sh = NEU?.dgSheets?.chArmour;
  const paint = NEU?.dgnFoes?.paint;
  if (sh && paint) {
    const clip = sh.clips[ARMOUR_CLIPS[p.shape ?? 4] || 'gauntlet'];
    if (clip) {
      const fr = clip[0] + (clip[1] === 1 || still ? 0 : eighth(p.rot, clip[1]));
      paint(c, 'chArmour', fr, snap2(p.x - sh.fw / 2 - camX), snap2(p.y - sh.fh / 2 - camY), false, p.x, p.y);
      return;
    }
  }
  const w = snap2(p.w), h = snap2(p.h), hw = snap2(w / 2), hh = snap2(h / 2);
  c.save();
  c.translate(snap2(p.x - camX), snap2(p.y - camY));
  c.rotate(still ? 0 : p.rot);
  c.fillStyle = '#07050C'; c.fillRect(-hw - 2, -hh - 2, w + 4, h + 4);
  c.fillStyle = p.c; c.fillRect(-hw, -hh, w, h);
  c.fillStyle = p.edge; c.fillRect(-hw, -hh, w, 2);
  c.restore();
}

function drawSim(c: any, s: SextonSim, d: Dgn, camX: number, camY: number): void {
  const still = d.reduced();
  const paint = d.NEU?.dgnFoes?.paint;
  /* draw great bell's sound rings whenever in d9 */
  drawGreatBellRings(c, d, camX, camY);

  /* falling / settled empty armor pieces */
  if (s.state === 'dying' || s.state === 'gone') {
    for (let i = 0; i < s.pieces.length; i++) {
      if (s.state === 'dying' && s.deathT < i * 3) continue;
      drawArmorPiece(c, s.pieces[i], d.NEU, camX, camY, still);
    }
    if (s.state === 'gone') return;
  }

  /* ── draw hazards directly from the same Hz data that hurts ── */
  for (const h of s.hz) {
    if (h.dead) continue;
    const u = warnU(h);
    if (h.look === 'lane') {
      const lx = snap2(h.x - h.w / 2 - camX), ly = snap2(h.y - h.h / 2 - camY);
      const lw = snap2(h.w), lh = snap2(h.h);
      if (h.t < h.warn) {
        /* lane of dust on the floor during shoulder telegraph (snapped to s=2) */
        c.fillStyle = u > 0.72 ? 'rgba(226,184,140,0.45)' : 'rgba(176,164,144,0.22)';
        c.fillRect(lx, ly + lh - 10, lw, 10);
        c.fillStyle = u > 0.72 ? '#F6E0B8' : '#B0A490';
        for (let i = 0; i < lw; i += 10) {
          const hop = still ? 0 : ((s.t + i) % 12 < 6 ? 2 : 0);
          c.fillRect(lx + i, ly + lh - 4 - hop, 6, 2);
        }
        dotLine(c, lx, ly + 2, lx + lw, ly + 2, u > 0.72 ? '#FFD36A' : '#B0A490', 8);
      } else if (armed(h) && !h.body) {
        c.fillStyle = 'rgba(226,120,100,0.35)';
        c.fillRect(lx, ly, lw, lh);
      }
    } else if (h.look === 'toll_warn') {
      const wx = snap2(h.x - camX), fy = snap2(ARENA.yFloor - camY);
      const hot = u > 0.7;
      const bronze = hot ? '#FFE8A0' : '#C8B078';
      const dim = hot ? '#C8B078' : '#7C6E52';
      /* rising resonance ring over the raised hammer (exact 2x2 ring) */
      circleRing(c, wx, snap2(s.y - 54 - camY), snap2(10 + 18 * (1 - u)), hot ? '#FFE8A0' : '#B0A490');
      /* cracked floor fracture + bronze crescent shockwave silhouette + dust plumes (all exact 2x2 blocks) */
      for (const dir of [-1, 1]) {
        const crackLen = snap2(28 + u * 44);
        for (let dx = 10; dx < crackLen; dx += 6) {
          const jag = ((dx / 6) | 0) % 2 === 0 ? 0 : 2;
          c.fillStyle = '#07050C';
          c.fillRect(wx + dir * dx, fy - 2 + jag, 6, 2);
          if (dx < crackLen - 8) {
            c.fillStyle = hot && dx < 36 ? '#FFE8A0' : dim;
            c.fillRect(wx + dir * dx, fy - 4 + jag, 4, 2);
          }
        }
        const cx = snap2(wx + dir * (18 + u * 12));
        const hh = snap2(TUNE.tollWaveH >> 1);
        const wy = fy - hh;
        const hw = snap2(TUNE.tollWaveW / 2);
        c.fillStyle = '#07050C';
        for (let row = -hh; row < hh; row += 2) {
          const k = row / hh;
          const curve = snap2((1 - k * k) * Math.max(2, hw - 2));
          c.fillRect(cx + dir * (curve - 2) - 2, wy + row, 6, 2);
        }
        for (let row = -hh; row < hh; row += 2) {
          const k = row / hh;
          if (Math.abs(k) >= 0.85 && !hot) continue;
          const curve = snap2((1 - k * k) * Math.max(2, hw - 2));
          c.fillStyle = Math.abs(k) < 0.55 ? bronze : dim;
          c.fillRect(cx + dir * (curve - 2), wy + row, 2, 2);
        }
        const base = snap2(wx + dir * (16 + u * 8));
        for (let p = 0; p < 3; p++) {
          const lift = still ? 4 + p * 4 : snap2(((u * 18 + p * 6) % 16) + 2);
          const px = base + dir * (p * 6 + (p === 2 ? 2 : 0));
          const py = fy - lift;
          const sz = p === 1 ? 4 : 2;
          c.fillStyle = '#07050C';
          c.fillRect(px - 2, py - 2, sz + 4, sz + 4);
          c.fillStyle = p === 0 && hot ? '#E8DCC8' : p === 2 ? '#766C64' : '#B0A490';
          c.fillRect(px, py, sz, sz);
        }
        dotLine(c, wx + dir * 24, fy - 12, wx + dir * 78, fy - 12, hot ? '#FFE8A0' : '#968662', 10);
      }
    } else if (h.look === 'wave' && armed(h)) {
      const wx = snap2(h.x - camX), wy = snap2(h.y - camY), hw = snap2(h.w / 2), hh = snap2(h.h / 2);
      const dir = Math.sign(h.vx) || 1;
      /* crisp curved crescent ring of bronze-bone sound, exact 2x2 blocks (outline pass first so fill never gets erased!) */
      c.fillStyle = '#07050C';
      for (let row = -hh; row < hh; row += 2) {
        const k = row / hh;
        const curve = snap2((1 - k * k) * Math.max(2, hw - 2));
        c.fillRect(wx + dir * (curve - 2) - 2, wy + row - 2, 8, 6);
      }
      for (let row = -hh; row < hh; row += 2) {
        const k = row / hh;
        const curve = snap2((1 - k * k) * Math.max(2, hw - 2));
        const lx = wx + dir * (curve - 2);
        const tx = wx - dir * (hw - snap2((1 - k * k) * 4));
        c.fillStyle = Math.abs(k) < 0.65 ? '#F6E0B8' : '#C8B078'; c.fillRect(lx, wy + row, 4, 2);
        c.fillStyle = '#FFFFFF'; c.fillRect(lx + (dir > 0 ? 2 : 0), wy + row, 2, 2);
        if (Math.abs(k) < 0.85) { c.fillStyle = '#968662'; c.fillRect(tx, wy + row, 2, 2); }
      }
      if (!still) { c.fillStyle = '#B0A490'; c.fillRect(wx - dir * (hw + 2), wy + hh - 2, 4, 2); }
    } else if (h.look === 'hammer') {
      const sx = snap2(h.sx - camX), sy = snap2(h.sy - camY), tx = snap2(h.tx - camX), ty = snap2(h.ty - camY);
      if (h.t < h.warn) {
        dotLine(c, sx, sy - 4, tx, ty - 4, '#E8DCC8', 8);
        dotLine(c, tx, ty + 4, sx, sy + 4, '#FFE8A0', 8);
        circleRing(c, tx, ty, 6, u > 0.7 ? '#FFE8A0' : '#968662');
      }
      const hx = snap2(h.x - camX), hy = snap2(h.y - camY);
      const hm = d.NEU?.dgSheets?.chMaul;
      if (h.ret) circleRing(c, hx, hy, h.r + 6, '#FFE8A0');
      if (hm && paint) {
        const fr = hm.clips.spin[0] + (still ? 0 : eighth(h.a, hm.clips.spin[1]));
        paint(c, 'chMaul', fr, hx - hm.fw / 2, hy - hm.fh / 2, false, h.x, h.y, { flash: h.ret ? 0.35 : 0 });
      } else {
        c.fillStyle = '#07050C'; c.fillRect(hx - 10, hy - 10, 20, 20);
        c.fillStyle = h.ret ? '#FFE8A0' : '#968662'; c.fillRect(hx - 8, hy - 8, 16, 16);
      }
    }
  }

  /* ── draw Sexton body (snapped to s = 2 pixel grid) ── */
  const sx = snap2(s.x - camX), sy = snap2(s.y - camY);
  const sh = d.NEU?.dgSheets?.chSexton;
  const shakeX = !still && s.hurtFlash > 0 ? ((s.t & 1) ? 2 : -2) : 0;

  /* During death, kneeling sprite fades out quickly as armor pieces scatter */
  const bodyAlpha = s.state === 'dying' ? Math.max(0, 1 - s.deathT / 14) : 1;
  if (bodyAlpha > 0.02) {
    c.save();
    c.globalAlpha = bodyAlpha;
    if (sh && paint) {
      const fr = frameOfSexton(s, sh, still);
      paint(c, 'chSexton', fr, sx + shakeX - sh.fw / 2, sy - sh.fh + 2, s.face < 0, s.cx, s.cy, { flash: s.hurtFlash > 0 ? Math.min(1, s.hurtFlash / 4) : 0 });
    } else {
      c.fillStyle = '#07050C'; c.fillRect(sx - 18 + shakeX, sy - 46, 36, 46);
      c.fillStyle = s.hurtFlash > 0 ? '#E8DCC8' : '#706884'; c.fillRect(sx - 16 + shakeX, sy - 44, 32, 44);
    }
    c.restore();
  }

  /* small stagger stars/ring (exact 2x2) */
  if (s.state === 'stagger') {
    circleRing(c, sx, sy - 50, 10, '#FFE8A0');
    c.fillStyle = '#FFE8A0';
    for (let i = 0; i < 3; i++) {
      const a = (still ? 0 : s.t * 0.14) + i * 2.09;
      c.fillRect(snap2(sx + Math.cos(a) * 10), snap2(sy - 50 + Math.sin(a) * 4), 2, 2);
    }
  }

  /* crisp boss bar at top center while actively engaged (snapped to s=2) */
  if (s.engaged && d.P?.view) {
    const v = d.P.view();
    const bw = 200, bh = 8, bx = snap2(v.w / 2 - bw / 2), by = 18;
    const fillW = Math.max(0, snap2(bw * s.hp / s.maxHp));
    c.fillStyle = '#07050C'; c.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
    c.fillStyle = '#5A5468'; c.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    c.fillStyle = '#0E0A16'; c.fillRect(bx, by, bw, bh);
    if (fillW > 0) {
      c.fillStyle = s.hp <= 9 ? '#C84260' : '#9C3A52';
      c.fillRect(bx, by, fillW, bh);
      c.fillStyle = s.hp <= 9 ? '#F090A4' : '#D47A8C';
      c.fillRect(bx, by, fillW, 2);
    }
    /* half-health notch marking the -6 f rest threshold */
    c.fillStyle = '#07050C'; c.fillRect(bx + (bw >> 1), by, 2, bh);
    c.font = '16px "Pixelify Sans"'; c.textAlign = 'center'; c.textBaseline = 'top';
    c.fillStyle = '#07050C'; c.fillText('the sexton', snap2(v.w / 2) + 2, by + 12);
    c.fillStyle = '#E8DCC8'; c.fillText('the sexton', snap2(v.w / 2), by + 10);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
}

function syncBox(e: Live, s: SextonSim): void {
  e.w = TUNE.w / T;
  e.h = TUNE.h / T;
  e.x = s.cx / T - e.w / 2;
  e.y = s.y / T - e.h;
  e.hp = s.hp;
  e.state = s.state;
  e.move = s.move;
}

export const sexton: Kind = {
  reach: 0,
  init(e, d) {
    const killed = d.flag(e.flag || 'dgn_sexton') || d.flag('polt_dead') || d.flag('dgn_lift_9');
    const s = new SextonSim({ seed: 901, hard: (d.NEU.diff?.index ? [0, 0.2, 0.46, 0.62, 0.75, 0.88, 1][d.NEU.diff.index()] : 0.46) ?? 0.46, killed });
    e.sim = s;
    e.dead = false; /* keep alive as non-targetable prop so empty armor & great bell rings stay visible */
    syncBox(e, s);
    d.NEU.sexton = { sim: s, TUNE, ARENA };
  },
  target(e) {
    const s: SextonSim | undefined = e.sim;
    return !!s && s.targetable;
  },
  shot(e, d, by) {
    const s: SextonSim | undefined = e.sim;
    if (!s || !s.targetable || by === 'dash') return false;
    const hit = s.hurtBoss(1, s.cx, s.cy);
    if (hit && !d.reduced()) d.NEU.juice?.hit?.('small');
    return hit;
  },
  tick(e, d) {
    const s: SextonSim | undefined = e.sim;
    if (!s) return;
    const h = d.hero();
    if (h.dead > 0) return;

    /* catch returning hammer parry on exact swing frame (D.strike only checks Sexton body) */
    if (s.targetable && h.swing > 0 && h.swing === d.P.C.swing) {
      const [x0, y0, x1, y1] = axeBox(h.x, h.y, h.face, !!h.swingDown, h.swingPow === 2);
      const near = (x: number, y: number, r: number): boolean =>
        Math.hypot(x - Math.max(x0, Math.min(x1, x)), y - Math.max(y0, Math.min(y1, y))) <= r;
      for (const hz of s.hz) {
        if (!hz.dead && hz.look === 'hammer' && hz.ret && !hz.parried && near(hz.x, hz.y, hz.r + 10)) {
          hz.parried = true;
          s.parry(hz.x, hz.y);
          break;
        }
      }
    }

    s.tick({
      x: h.x, y: h.y - 10,
      vx: h.vx / 60, vy: h.vy / 60,
      ground: !!h.onGround, inv: Math.round(h.inv * 60),
    });

    if (s.hit) {
      s.hit = 0;
      if (h.inv <= 0) {
        const kit = d.NEU.dgnFoes?.kit?.();
        if (kit) kit.hit(1); else d.P.hurt(1, s.hitDir);
        const f = d.NEU.boss?.iframes ? d.NEU.boss.iframes(1) : 1;
        h.inv = Math.max(h.inv, (TUNE.hurtInv / 60) * f);
      }
    }
    if (s.dashBack) {
      s.dashBack = false;
      if (h.dashes < 1) h.dashes = 1;
    }

    /* drain events -> audio, shake, dust, flag */
    for (const ev of s.ev) {
      if (ev.k === 'sfx' && ev.s) d.sound(ev.s as any, { x: ev.x / T });
      else if (ev.k === 'shake' && !d.reduced()) d.NEU.juice?.hit?.((ev.n ?? 0) > 0.5 ? 'large' : 'medium');
      else if (ev.k === 'dust' && !d.reduced()) d.NEU.juice?.burst?.(ev.x, ev.y, ev.n || 4, '#B0A490', 60);
      else if (ev.k === 'parry') {
        d.sound('sexton/hammer', { x: ev.x / T }, { semi: 5, gain: 1.0 });
        if (!d.reduced()) d.NEU.juice?.burst?.(ev.x, ev.y, 12, '#FFE8A0', 140);
      } else if (ev.k === 'hit') {
        if (!d.reduced()) d.NEU.juice?.burst?.(ev.x, ev.y, 6, '#E8DCC8', 90);
      } else if (ev.k === 'bell') {
        const gb = d.all('greatbell')[0];
        if (gb && (gb.f ?? 99) > 12) { gb.f = 0; gb.ringT = 0; gb.ringMax = 44; }
      } else if (ev.k === 'died') {
        d.setFlag(e.flag || 'dgn_sexton');
        if (!d.reduced()) d.NEU.juice?.hit?.('large');
      }
    }
    s.ev.length = 0;
    syncBox(e, s);
  },
  draw(c, _px, _py, e, _now, d) {
    const s: SextonSim | undefined = e.sim;
    if (!s) return;
    const cam = d.P.cam();
    drawSim(c, s, d, cam.x, cam.y);
  },
};
