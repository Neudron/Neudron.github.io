/* The fight without a screen: 60 ticks a second, seeded, no DOM. The host, the bots and the tests run this same object.
   Scripts are generators (`yield 30` waits half a second). What is only seen or heard leaves as an event (s.ev). */
import { rng, type Thread } from '../exo/sim.ts';
import type { Ev, EvKind } from '../exo/types.ts';
import { armed, hurts, makeP, stepP } from './hz.ts';
import { R, type Attack, type Boss, type Draft, type Ghost, type Hero, type Hook, type PHz, type Pose, type Script, type Tone } from './types.ts';

/** every number a hand may want to turn; the studio edits it (boss.plat) */
export const TUNE = {
  hp: 360, body: 0.3, tired: 5, cut: 10, fallen: 6, charged: 2,          /* damage: his body (times `tired` while he gets his breath back), a claw, his body on the floor; a full-held swing multiplies */
  take: [0.48, 0.68, 0.42],                                   /* how much of a blow each phase takes: the length dial */
  need: [3, 4, 4], fall: 180, gates: [0.65, 0.35, 0],        /* claws to cut per phase, ticks on the floor, where a phase ends */
  heat: [0.12, 0.22, 0.48, 0.2],                              /* added to the tier's difficulty in each phase and in the climb: he gets angrier. .24 of it is what one tier is worth */
  rest: 100, stuck: 80, hurtInv: 78, water: 48,              /* the breath, how long a claw stays in the stone, mercy ticks, the flood's depth */
  heart: 16                                                   /* hero hurt circle, px across */
};
export const HARD = [0, 0.2, 0.46, 0.62, 0.75, 0.88, 1];      /* the seven tiers as 0..1; medium = .46 */

export class Sim {
  t = 0; /** the tier as 0..1 */ tier: number; r: ReturnType<typeof rng>;
  p: Hero = { x: 90, y: R.y1 - 10, vx: 0, vy: 0, ground: true, inv: 0 };
  b: Boss; hooks: Hook[]; ghosts: Ghost[] = []; drafts: Draft[] = [];
  hz: PHz[] = []; ev: Ev[] = []; threads: Thread[] = [];
  phase = 0; cuts = 0; /** hp stops here until the phase is over */ floor = 0;
  /** the flood, px above the floor: now and where it is heading */ water = 0; waterTo = 0;
  /** side ledges and bridge that still stand */ ledges = [true, true, true];
  /** 0 = ghost light, 1 = the red of the last phase */ red = 0;
  /** 0..1 the light drops (the choir) */ dim = 0;
  /** the desperation: outside this circle there is only his dark, and it hurts. a = how much of it is there, 0..1 */ shroud: { x: number; y: number; r: number; a: number } | null = null;
  /** tick the axe last met his body */ struckAt = -1;
  /** where the camera looks, room px (the climb moves it) */ camY = 8;
  /** the climb: the ceiling is still whole; a checkpoint to put the hero on; the stretch a death restarts; where the bots should go */
  plug = true; warp: { x: number; y: number } | null = null; stretch = 0; aim: { x: number; y: number; r: number } | null = null;
  cur: Attack | null = null; next: Attack | null = null; act = 'intro'; over = false; tone: Tone = 'cyan';
  /** what the hero must be told after a tick: struck, thrown up, dash back, pushed (px/s) */
  hit = 0; hitDir = 1; lift = 0; dash = false; push = { x: 0, y: 0 }; /** the hero stands still (cutscene) */ lock = false;
  /** the desperation is behind him: a death in the climb comes back to the climb */ past = false;
  stats = { hits: 0, dealt: 0, cuts: 0, falls: 0, by: {} as Record<string, number> };
  private ids = 1;

  /** how hard it is right now: the tier, plus how angry he is */
  get hard(): number { return Math.min(1.3, this.tier + (TUNE.heat[this.phase] ?? 0)); }
  constructor(o: { seed?: number; hard?: number; hp?: number } = {}) {
    this.tier = o.hard ?? 0.46; this.r = rng(o.seed ?? 1);
    const hp = o.hp ?? TUNE.hp;
    this.b = { x: R.cx, y: 96, vx: 0, vy: 0, a: 0, alpha: 1, pose: 'hang', poseT: 0, soft: 1, open: 0, hp, max: hp, hurt: 0, mirror: true };
    this.floor = hp * TUNE.gates[0];   /* a hit before the first tick must not skip a phase */
    this.hooks = [[88, 40], [552, 40], [38, 150], [602, 150]].map(([x, y], i) => ({ i, hx: x, hy: y, x, y, st: 'hold', t: 0, left: 0 }));
  }

  emit(k: EvKind, o: Partial<Ev> = {}): void { this.ev.push({ k, x: this.b.x, y: this.b.y, a: 0, n: 1, s: '', tone: this.tone, t: 0, ...o }); if (this.ev.length > 300) this.ev.splice(0, 150); }
  add(o: Partial<PHz>): PHz { const h = makeP({ seed: this.r(), tone: this.tone, ...o, id: this.ids++ }); this.hz.push(h); return h; }
  spawn(g: Script, tag = 'atk'): Thread { const th = { g, wait: 0, tag, done: false }; this.threads.push(th); return th; }
  kill(tag: string): void { for (const th of this.threads) if (th.tag === tag && !th.done) { th.done = true; th.g.return(); } }
  /** end what is flying: live hazards fade in 14 ticks, warnings vanish */
  clear(): void { for (const h of this.hz) { if (h.t < h.warn) h.dead = true; else if (armed(h)) { h.on = h.t - h.warn; h.off = 14; h.boss = false; h.hook = -1; } } this.ghosts.length = 0; this.drafts.length = 0; }
  pose(p: Pose): void { if (this.b.pose !== p) { this.b.pose = p; this.b.poseT = 0; } }
  get need(): number { return TUNE.need[this.phase] ?? 3; }
  get broken(): boolean { return this.cuts >= this.need; }

  /* ── the hero hits ── */
  hurtBoss(n: number, x = this.b.x, y = this.b.y): void {
    const b = this.b, got = Math.min(n * (TUNE.take[this.phase] ?? 1), Math.max(0, b.hp - this.floor)); b.hp -= got; b.hurt = 1; this.stats.dealt += got;
    this.emit('impact', { x, y, n: Math.min(1, 0.3 + n / 20), s: 'hit', tone: 'white' });
  }
  cutHook(k: Hook): void {
    k.st = 'cut'; k.t = 0; this.cuts++; this.stats.cuts++;
    this.emit('impact', { x: k.x, y: k.y, n: 1.4, s: 'cut', tone: 'gold' }); this.hurtBoss(TUNE.cut, k.x, k.y);
  }
  /** a swing covers this box. Returns how many things it met; any of them gives the dash back. down = a down-swing: it bounces (lift) */
  axe(x0: number, y0: number, x1: number, y1: number, charged = false, down = false): number {
    const b = this.b, mul = charged ? TUNE.charged : 1, near = (x: number, y: number, r: number): boolean => Math.hypot(x - Math.max(x0, Math.min(x1, x)), y - Math.max(y0, Math.min(y1, y))) <= r;
    let n = 0;
    for (const k of this.hooks) if (k.st === 'stuck' && near(k.x, k.y, 18)) { this.cutHook(k); n++; }
    for (const h of this.hz) {
      if (h.dead || h.batted || !armed(h) || !near(h.x, h.y, h.r + 8)) continue;
      if (h.bat) { h.batted = true; h.curl = h.or = 0; h.t = h.warn; h.on = 90; h.off = 0; const a = Math.atan2(b.y - h.y, b.x - h.x); h.vx = Math.cos(a) * 12; h.vy = Math.sin(a) * 12; h.ax = h.ay = 0; h.drag = 1; h.max = 0; n++; this.emit('impact', { x: h.x, y: h.y, n: 1.2, s: 'bat', tone: 'gold' }); }
      else if (h.pop && down) { h.dead = true; n++; this.emit('impact', { x: h.x, y: h.y, n: 0.6, s: 'pop', tone: h.tone }); }
    }
    for (const g of this.ghosts) if (!g.popped && g.alpha > 0.5 && g.x + 22 > x0 && g.x - 22 < x1 && g.y + 32 > y0 && g.y - 32 < y1) { g.popped = true; g.alpha = 0; n++; }
    if (b.soft > 0 && b.alpha > 0.5 && b.x + 22 > x0 && b.x - 22 < x1 && b.y + 32 > y0 && b.y - 32 < y1) { this.struckAt = this.t; this.hurtBoss((b.open > 0 ? TUNE.fallen : TUNE.body) * mul * b.soft, Math.max(x0, Math.min(x1, b.x)), Math.max(y0, Math.min(y1, b.y))); n++; }
    if (n) { this.dash = true; if (down) this.lift = 280; }
    return n;
  }

  private struck(h: PHz | null, x: number): void {
    if (this.p.inv > 0 || this.hit || this.over) return;
    this.hit = 1; this.hitDir = Math.sign(this.p.x - x) || 1; this.stats.hits++;
    const id = this.cur ? this.cur.id : this.act; this.stats.by[id] = (this.stats.by[id] || 0) + 1;
    this.emit('impact', { x: this.p.x, y: this.p.y, n: 1.2, s: 'hurt', tone: h ? h.tone : 'red' });
  }

  /** the host clears hit, lift, dash and push after it has used them */
  tick(p: Hero): void {
    const b = this.b; this.p = p; this.t++; this.push.x = this.push.y = 0;
    for (let i = 0; i < this.threads.length; i++) {          /* a script may spawn others: they start this same tick */
      const th = this.threads[i]; if (th.done || th.wait-- > 0) continue;
      const v = th.g.next(); if (v.done) th.done = true; else th.wait = Math.max(0, Math.round((v.value as number) || 1) - 1);
    }
    this.threads = this.threads.filter((x) => !x.done);
    b.x += b.vx; b.y += b.vy; b.poseT++; b.hurt = Math.max(0, b.hurt - 0.12); if (b.open > 0) b.open--;
    this.water += Math.sign(this.waterTo - this.water) * Math.min(0.5, Math.abs(this.waterTo - this.water));
    for (const k of this.hooks) {
      k.t++;
      if (k.st === 'stuck' && --k.left <= 0) { k.st = 'hold'; k.t = 0; }
      /* cut in mid-air: it drops; one that bit a wall stays there */
      if (k.st === 'cut' && k.y < R.y1 - 8 && Math.min(k.x - R.x0, R.x1 - k.x, k.y - R.y0) > 14) k.y = Math.min(R.y1 - 8, k.y + Math.min(7, k.t * 0.35));
      if (k.st === 'hold') { k.x += (k.hx - k.x) * 0.14; k.y += (k.hy - k.y) * 0.14; }
    }
    for (const h of this.hz) {
      h.px = h.x; h.py = h.y; h.pa = h.a;
      stepP(h, p.x, p.y);
      if (h.t >= h.warn && !h.dead) { if (h.boss) { b.x = h.x; b.y = h.y; b.vx = b.vy = 0; } if (h.hook >= 0) { const k = this.hooks[h.hook]; k.x = h.x; k.y = h.y; } }
      if (h.batted) { if (Math.hypot(b.x - h.x, b.y - h.y) < 34 || h.t > 80) { h.dead = true; this.cuts++; this.stats.cuts++; this.hurtBoss(TUNE.cut, h.x, h.y); this.emit('impact', { x: h.x, y: h.y, n: 1.6, s: 'boom', tone: 'gold' }); } continue; }
      if (h.k === 'orb' && !h.or && (h.x < -40 || h.x > R.w + 40 || h.y < -h.cull || h.y > R.h + 40)) h.dead = true;
      if (!h.dead && hurts(h, p.x, p.y, TUNE.heart / 2, true)) this.struck(h, h.k === 'beam' || h.k === 'zone' ? p.x - p.vx : h.x);
    }
    if (this.hz.some((h) => h.dead)) this.hz = this.hz.filter((h) => !h.dead);
    for (const d of this.drafts) { d.t++; if (Math.abs(p.x - d.x) < d.w / 2 && p.y > d.y0 && p.y < d.y1) { this.lift = Math.max(this.lift, 370); this.dash = true; } }
    this.drafts = this.drafts.filter((d) => d.t < d.life);
  }
}

/** What an attack script holds. Short names: scripts are choreography. */
export class Ctx {
  s: Sim;
  constructor(s: Sim) { this.s = s; }
  get p(): Hero { return this.s.p; }
  get b(): Boss { return this.s.b; }
  get r() { return this.s.r; }
  get ph(): number { return this.s.phase; }
  /** a number by difficulty, 0 = easiest tier, 1 = hardest; the last phases go past 1 */
  d(lo: number, hi: number): number { return lo + (hi - lo) * this.s.hard; }
  /** ticks of warning: say what medium gets (45 the first time, 30 for a repeat); easy +a third, the hardest a third less, never under 22 */
  warn(n: number): number { const h = this.s.hard; return Math.max(22, Math.round(n * (h < 0.46 ? 1 + (0.46 - h) / 0.46 * 0.33 : 1 - (h - 0.46) / 0.54 * 0.33))); }
  /** the shock wave of a phase or a death: cyan, then pink, over the whole room in 80 ticks, and the screen shakes with it */
  wave(x = this.b.x, y = this.b.y): void { this.s.emit('ring', { s: 'wave', x, y }); }
  hz(o: Partial<PHz>): PHz { return this.s.add(o); }
  /** run a script beside this one; it dies with the attack */
  go(g: Script): Thread { return this.s.spawn(g); }
  *join(...t: Thread[]): Script { while (t.some((x) => !x.done)) yield; }
  /** f(u, i) every tick for n ticks, u 0..1 */
  *over(n: number, f: (u: number, i: number) => void): Script { for (let i = 1; i <= n; i++) { f(i / n, i); yield; } }
  /** he glides to a point, harmless on the way */
  *fly(x: number, y: number, n = 40): Script { const b = this.b, x0 = b.x, y0 = b.y; b.vx = b.vy = 0; yield* this.over(n, (u) => { const e = u * u * (3 - 2 * u); b.x = x0 + (x - x0) * e; b.y = y0 + (y - y0) * e; b.a *= 0.9; }); }
  /** the claw he can best use toward x that still hangs; -1 when all are cut */
  claw(x: number): number { let best = -1, bd = 1e9; for (const k of this.s.hooks) if (k.st === 'hold' && Math.abs(k.hx - x) < bd) { bd = Math.abs(k.hx - x); best = k.i; } return best; }
  /** a claw is in the stone: one swing cuts it */
  stick(i: number, n = this.s.hard > 0.7 ? TUNE.stuck * 0.8 : TUNE.stuck): void { const k = this.s.hooks[i]; if (k.st !== 'cut') { k.st = 'stuck'; k.t = 0; k.left = Math.round(n); this.sfx('stick'); this.burst(k.x, k.y, 8, 'spark'); this.shake(0.25); } }
  sfx(s: string, n = 1): void { this.s.emit('sfx', { s, n }); }
  shake(n = 0.4, a = 0): void { this.s.emit('shake', { n, a }); }
  burst(x: number, y: number, n = 12, s = 'spark', a = 0): void { this.s.emit('burst', { x, y, n, s, a }); }
  ring(x: number, y: number, n = 100): void { this.s.emit('ring', { x, y, n }); }
  flash(n = 0.5, tone: Tone = 'white'): void { this.s.emit('flash', { n, tone }); }
}
