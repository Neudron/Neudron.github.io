/* Dodge rooms: the Exo hazards inside the walking engine. A room lists chambers, a chamber is a rectangle of floor, a script of
   patterns and a few machines that think. This file is the simulation only: no DOM, no Pixi, seeded dice, so scripts/exo/walk.mjs
   plays every chamber without a browser.
   Units: logical px, 60 ticks a second, as in the fights. One room px = 2 logical px, one tile = 32. The soul is the hero's chest. */
import type { Ev, Hz, Script, Tone, Skin } from './types.ts';
import { TAU } from './types.ts';
import { armed, hurts, makeHz, stepHz, turnTo, wrap } from './hz.ts';
import { Ctx, rng, type Sim, type Thread } from './sim.ts';

export const TILE = 32, CHEST = 7, R = 3.2;
/** px a tick: free, focused (Shift), dashing. The fight's own numbers */
export const RUN = 250 / 60, FOCUS = 108 / 60, DASH = 640 / 60, DASH_T = 7, DASH_I = 11, DASH_CD = 42;

export type FoeKind = 'turret' | 'hunter' | 'lancer' | 'sower' | 'prop';
export interface Foe {
  k: FoeKind; x: number; y: number; vx: number; vy: number; a: number; r: number;
  /** what the painter and other lanes read: 'idle' 'aim' 'fire' 'charge' 'stun' 'move'; since when; 0..1 muzzle light; 1 -> 0 recoil */
  st: string; stT: number; glow: number; kick: number; tone: Tone;
  /** picture name (NEU.gauntlet.art), falls back to the kind */
  look: string; hide: boolean;
  /** options from the chamber: every = pace of fire (1 = usual), shots, v = bullet speed, spread, range = distance it likes, ground = cannot cross pillars */
  o: any;
  gx: number; gy: number; plan: number; seed: number;
}
export interface Chamber {
  id: string;
  /** floor in tiles, inclusive: hazards live and hurt only in here */
  rect: [number, number, number, number];
  /** 'cross': the patterns run until you stand in `out`. 'hold': the doors shut until `run` returns */
  goal: 'cross' | 'hold';
  /** a crossing: the skin of the wire its pair of machines stretches across a runner's way; 'none' = no pair */
  snare?: Skin | 'none';
  /** what those two look like, if not the room's usual */
  pair?: string;
  out?: [number, number, number, number];
  /** where you wake after dying here: a safe tile outside rect */
  back: { x: number; y: number; face?: string };
  tone?: Tone; lv?: number; foes?: any[];
  run(c: Walk): Script;
}
export interface WalkOpts { seed?: number; hard?: number; hearts?: number; god?: boolean; iframes?: number; solid: (tx: number, ty: number) => boolean; }

export class WalkSim {
  hz: Hz[] = []; t = 0; r; hard: number; lv = 0; tone: Tone = 'red'; own = '' as const;
  F: any = { x: 0, y: 0, vx: 0, vy: 0, vyy: 0, fx: 0, fy: 1, dashT: 0, dashI: 0, dashCd: 0 };
  /** the box the shared painter, bot and Ctx look for */
  rect = { AX: 0, AY: 0, AW: 0, AH: 0 }; fb: any; box: any = {}; mechs: any = { thanatos: { on: false }, ares: { on: false } }; dm = { soul: { R }, SPEED: RUN * 60, FOCUS: FOCUS * 60 };
  ev: Ev[] = []; threads: Thread[] = []; foes: Foe[] = []; ch: Chamber | null = null;
  /** how far the bars set the hero back this tick (logical px): whoever walks him applies it */
  push = { x: 0, y: 0 };
  inv = 0; iframes: number; hp: number; maxHp: number; god: boolean; dead = false; won = false; moving = false;
  stats = { hits: 0, by: {} as Record<string, number> };
  /** attack tokens: how many machines may commit at once; the rest take better positions */
  tokens = 1; private lastClaim = -99; private taken = new Map<Foe, number>();
  private o: WalkOpts; private ids = 1; private byId = new Map<number, Hz>(); private reach = new Map<number, number>(); private born = new Set<number>();

  constructor(o: WalkOpts) {
    this.o = o; this.r = rng(o.seed ?? 1); this.hard = o.hard ?? 0.33; this.hp = this.maxHp = o.hearts ?? 4; this.god = !!o.god; this.iframes = o.iframes ?? 60;
    this.fb = { cx: 0, cy: 0, poly: null, clampPoint: (x: number, y: number, p = 6) => this.clamp(x, y, p) };
  }
  solid(x: number, y: number): boolean { return this.o.solid(Math.floor(x / TILE), Math.floor(y / TILE)); }
  private clamp(x: number, y: number, p: number): { x: number; y: number } {
    const q = this.rect; x = Math.max(q.AX + p, Math.min(q.AX + q.AW - p, x)); y = Math.max(q.AY + p, Math.min(q.AY + q.AH - p, y));
    if (this.solid(x, y)) {   /* out of a pillar by its nearest side */
      const l = x % TILE, t = y % TILE, d = [l, TILE - l, t, TILE - t], i = d.indexOf(Math.min(...d));
      if (i === 0) x -= l + 1; else if (i === 1) x += TILE - l + 1; else if (i === 2) y -= t + 1; else y += TILE - t + 1;
    }
    return { x, y };
  }
  /** px from x,y along a until a wall or the chamber's edge; a muzzle set in the wall does not block itself */
  ray(x: number, y: number, a: number, max: number): number {
    const dx = Math.cos(a) * 8, dy = Math.sin(a) * 8, q = this.rect; let open = false;
    for (let d = 0; d < max; d += 8, x += dx, y += dy) {
      const inside = x >= q.AX - 1 && x <= q.AX + q.AW + 1 && y >= q.AY - 1 && y <= q.AY + q.AH + 1;
      if (this.solid(x, y) || !inside) {
        if (d > 160 && !open) return d;
        if (open) { let e = d; for (let bx = x - dx / 8, by = y - dy / 8; e > d - 8 && (this.solid(bx, by) || bx < q.AX - 1 || bx > q.AX + q.AW + 1 || by < q.AY - 1 || by > q.AY + q.AH + 1); bx -= dx / 8, by -= dy / 8) e--; return e; }   /* back to the wall's own face */
      } else open = true;
    }
    return max;
  }
  sees(x: number, y: number): boolean { const d = Math.hypot(this.F.x - x, this.F.y - y); return this.ray(x, y, Math.atan2(this.F.y - y, this.F.x - x), d + 8) >= d - 10; }

  start(ch: Chamber): void {
    this.stop(); this.ch = ch; this.lv = ch.lv ?? 0; this.tone = ch.tone ?? 'red'; this.won = this.dead = false; this.hp = this.maxHp; this.inv = 40; this.t = 0;
    const [a, b, c, d] = ch.rect; Object.assign(this.rect, { AX: a * TILE, AY: b * TILE, AW: (c - a + 1) * TILE, AH: (d - b + 1) * TILE });
    this.fb.cx = (this.rect.AX + this.rect.AW / 2); this.fb.cy = this.rect.AY + this.rect.AH / 2;
    this.tokens = 1 + (this.hard > 0.4 ? 1 : 0) + (this.hard > 0.8 ? 1 : 0);
    const w = new Walk(this);
    for (const f of ch.foes || []) w.foe(f);
    const self = this;
    this.spawn((function* () { yield ch.goal === 'hold' ? 30 : 2; yield* ch.run(w); if (ch.goal === 'hold') self.win(); })(), 'run');
    if (ch.goal === 'cross' && ch.snare !== 'none') for (let i = 0; i < (this.hard > 0.55 && !(ch.foes || []).some((f) => f.post) ? 2 : 1); i++) this.spawn(w.snare(ch.snare, i), 'snare');
  }
  win(): void { if (this.won || this.dead) return; this.won = true; this.quiet(); this.emit('sfx', { s: 'holo/in' }); }
  /** stop scripts, let what flies fade */
  quiet(): void {
    this.threads.length = 0; this.taken.clear();
    for (const h of this.hz) { if (h.t < h.warn) h.dead = true; else { h.on = Math.min(h.on, h.t - h.warn); h.off = 14; } }
    for (const f of this.foes) { f.st = 'idle'; f.stT = 0; f.glow = 0; f.vx = f.vy = 0; if (f.o.temp) f.hide = true; }   /* temp: a prop made of hazards goes with them */
  }
  stop(): void { this.threads.length = 0; this.taken.clear(); this.hz.length = 0; this.foes.length = 0; this.nodes.length = 0; this.byId.clear(); this.reach.clear(); this.born.clear(); this.ch = null; }

  emit(k: Ev['k'], o: Partial<Ev> = {}): void { this.ev.push({ k, x: this.F.x, y: this.F.y, a: 0, n: 1, s: '', tone: this.tone, t: 0, ...o }); if (this.ev.length > 200) this.ev.splice(0, 100); }
  add(o: Partial<Hz>): Hz {
    const h = makeHz({ seed: this.r(), ...o, id: this.ids++ }); this.hz.push(h); this.byId.set(h.id, h);
    if (h.k === 'beam') { this.reach.set(h.id, h.len || 2400); h.len = h.strung ? h.max : this.ray(h.x, h.y, h.a, h.len || 2400); }
    if (h.on > 0 && (h.k === 'beam' || h.k === 'arc')) { this.source(h, 0); if (h.k === 'arc') this.source(h, 1); }
    return h;
  }
  find = (id: number): Hz | undefined => this.byId.get(id);
  /** nothing burns out of thin air: a beam with no machine at its mouth raises one, which sinks again when it is done */
  private nodes: { f: Foe; h: Hz; end: 0 | 1 }[] = [];
  nodeLook = 'node';
  private source(h: Hz, end: 0 | 1): void {
    const x = end ? h.x2 : h.x, y = end ? h.y2 : h.y;
    const kin = this.nodes.find((n) => Math.hypot(n.f.x - x, n.f.y - y) < 14);
    if (kin) { if (h.warn + h.on - h.t > kin.h.warn + kin.h.on - kin.h.t) { kin.h = h; kin.end = end; } return; }   /* one post serves two wires, as long as the longer */
    if (!h.node && this.foes.some((f) => !f.hide && Math.hypot(f.x - x, f.y - y) < (f.o.reach ?? (f.k === 'prop' || f.k === 'turret' ? 64 : 34)))) return;
    const f: Foe = { k: 'prop', x, y, vx: 0, vy: 0, a: h.a, r: 14, st: 'rise', stT: 0, glow: 0, kick: 0, tone: h.tone, look: h.node || this.nodeLook, hide: false, o: { temp: true, reach: 14 }, gx: x, gy: y, plan: 0, seed: h.seed };
    this.foes.push(f); this.nodes.push({ f, h, end });
  }
  private stepNodes(): void {
    /* a machine that flies on leaves a post where its beam still burns */
    for (const h of this.hz) if ((h.k === 'beam' || h.k === 'arc') && h.on > 0 && !h.dead && h.t < h.warn + h.on) this.source(h, 0);
    for (const n of this.nodes) {
      const { f, h } = n, set = (st: string) => { if (f.st !== st) { f.st = st; f.stT = 0; } };
      if (!h.dead) { f.x = n.end ? h.x2 : h.x; f.y = n.end ? h.y2 : h.y; f.a = h.a; }
      if (h.dead || h.t >= h.warn + h.on) { set('sink'); f.glow *= 0.8; if (f.stT > 15) f.hide = true; } else if (h.t >= h.warn) { set('fire'); f.glow = 1; } else if (f.st !== 'rise' || f.stT > 15) { set('aim'); f.glow = h.t / h.warn; }
    }
    if (this.nodes.some((n) => n.f.hide)) { this.nodes = this.nodes.filter((n) => !n.f.hide); this.foes = this.foes.filter((f) => !(f.hide && f.o.temp)); }
  }
  spawn(g: Script, tag = 'atk'): Thread { const th = { g, wait: 0, tag, done: false }; this.threads.push(th); return th; }
  targets(): never[] { return []; }

  /** may this machine commit now? One question per tick is fine; give() when the attack is over */
  claim(f: Foe): boolean {
    if (this.taken.has(f)) return true;
    if (this.taken.size >= this.tokens || this.t - this.lastClaim < 16) return false;
    this.taken.set(f, this.t); this.lastClaim = this.t; return true;
  }
  give(f: Foe): void { this.taken.delete(f); }
  busy(f: Foe): boolean { return this.taken.has(f); }

  hurt(h?: Hz): void {
    if (this.inv > 0 || this.F.dashI > 0 || this.dead || this.won) return;
    this.inv = this.iframes; this.stats.hits++; const id = h ? h.k + '/' + h.skin : 'foe'; this.stats.by[id] = (this.stats.by[id] || 0) + 1;
    this.emit('impact', { a: h ? Math.atan2(this.F.y - h.y, this.F.x - h.x) : 0, n: 1.2, s: 'hurt', tone: h ? h.tone : 'red' });
    if (!this.god && --this.hp <= 0) { this.dead = true; this.quiet(); }
  }
  /** a dash starts: 7 ticks of speed, 11 of safety */
  dash(ix: number, iy: number): boolean {
    const F = this.F; if (F.dashCd > 0) return false;
    const l = Math.hypot(ix, iy) || 1; F.dvx = ix / l * DASH; F.dvy = iy / l * DASH; F.dashT = DASH_T; F.dashI = DASH_I; F.dashCd = DASH_CD;
    this.emit('sfx', { s: 'kit/whoosh' }); return true;
  }

  /** one tick with the soul at x,y (logical px): the engine walks the hero, this judges him */
  tick(x: number, y: number): void {
    const F = this.F, ox = F.x, oy = F.y; this.push.x = this.push.y = 0;
    F.vx = x - F.x; F.vy = F.vyy = y - F.y; F.x = x; F.y = y;
    if (Math.hypot(F.vx, F.vy) > 60) F.vx = F.vy = F.vyy = 0;   /* put somewhere, not walked */
    this.moving = Math.hypot(F.vx, F.vy) > 0.4;
    this.t++;
    if (F.dashT > 0) F.dashT--; if (F.dashI > 0) F.dashI--; if (F.dashCd > 0) F.dashCd--; if (this.inv > 0) this.inv--;
    for (let i = 0; i < this.threads.length; i++) {
      const th = this.threads[i];
      if (th.done || th.wait-- > 0) continue;
      const v = th.g.next();
      if (v.done) th.done = true; else th.wait = Math.max(0, Math.round((v.value as number) || 1) - 1);
    }
    this.threads = this.threads.filter((q) => !q.done);
    for (const f of this.foes) this.stepFoe(f);
    this.stepNodes();
    const q = this.rect, live = this.ch && x >= q.AX && x <= q.AX + q.AW && y >= q.AY - 14 && y <= q.AY + q.AH;
    for (const h of this.hz) {
      if (h.driven) { h.vx = h.x - h.px; h.vy = h.y - h.py; h.va = wrap(h.a - h.pa); }
      h.px = h.x; h.py = h.y; h.pa = h.a;
      stepHz(h, F.x, F.y, this.find);
      if (h.k === 'beam') h.len = h.strung ? h.max : this.ray(h.x, h.y, h.a, this.reach.get(h.id) || 2400);
      else if (h.k === 'orb' && h.cull !== 0) {   /* cull 0 = it passes through walls */
        const wall = this.solid(h.x, h.y), out = h.x < q.AX - 8 || h.x > q.AX + q.AW + 8 || h.y < q.AY - 8 || h.y > q.AY + q.AH + 8;
        if (!wall && !out) this.born.add(h.id);
        else if (this.born.has(h.id) || h.t > 90) { h.dead = true; if (wall && !h.driven) this.emit('burst', { x: h.x, y: h.y, n: 2, s: 'spark', a: Math.atan2(-h.vy, -h.vx), tone: h.tone }); }
      }
      if (h.dead || !live) continue;
      const hit = hurts(h, F.x, F.y, R, this.moving); if (hit) this.hurt(h);
      if (h.bar && armed(h)) {   /* back to the side he came from; a dash bounces off too, only unhurt */
        const nx = -Math.sin(h.a), ny = Math.cos(h.a), was = (ox - h.x) * nx + (oy - h.y) * ny, now = (F.x - h.x) * nx + (F.y - h.y) * ny, al = (F.x - h.x) * Math.cos(h.a) + (F.y - h.y) * Math.sin(h.a), need = h.w / 2 + R + 2, side = was < 0 ? -1 : 1;
        if (al > -8 && al < h.len + 8 && now * side < need) { const d = side * need - now; this.push.x += nx * d; this.push.y += ny * d; }
      }
    }
    if (this.hz.some((h) => h.dead)) this.hz = this.hz.filter((h) => { if (h.dead) { this.byId.delete(h.id); this.reach.delete(h.id); this.born.delete(h.id); } return !h.dead; });
    if (this.ch?.goal === 'cross' && this.ch.out && !this.won && !this.dead) {
      const [a, b, c, d] = this.ch.out; if (x >= a * TILE && x < (c + 1) * TILE && y >= b * TILE - 14 && y < (d + 1) * TILE) this.win();
    }
  }

  /* ── bodies ── */
  private stepFoe(f: Foe): void {
    f.stT++; f.kick *= 0.86;
    if (f.k === 'turret' || f.k === 'prop') return;
    if (f.st === 'charge' || f.st === 'stun') return;   /* its script moves it */
    if (f.plan-- <= 0) this.think(f);
    const dx = f.gx - f.x, dy = f.gy - f.y, d = Math.hypot(dx, dy), top = (f.o.speed ?? 2.4) * (this.busy(f) ? 0.45 : 1), want = Math.min(top, d * 0.09);
    f.vx += ((d ? dx / d : 0) * want - f.vx) * 0.12; f.vy += ((d ? dy / d : 0) * want - f.vy) * 0.12;
    for (const g of this.foes) if (g !== f) { const ax = f.x - g.x, ay = f.y - g.y, s = Math.hypot(ax, ay); if (s > 0 && s < 44) { f.vx += ax / s * 0.22; f.vy += ay / s * 0.22; } }
    if (f.o.ground) { if (this.solid(f.x + f.vx + Math.sign(f.vx) * 12, f.y)) f.vx = 0; if (this.solid(f.x, f.y + f.vy + Math.sign(f.vy) * 12)) f.vy = 0; }
    f.x += f.vx; f.y += f.vy;
    f.a = turnTo(f.a, Math.atan2(this.F.y - f.y, this.F.x - f.x), 0.09);
  }
  /** pick a spot: in sight, at the range it likes, away from the others' angles (so they flank), ahead of where you are going, not far */
  private think(f: Foe): void {
    const F = this.F, range = f.o.range ?? 190; let best = -1e9;
    f.plan = 26 + this.r.int(22);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + f.seed, x = F.x + Math.cos(a) * range, y = F.y + Math.sin(a) * range, c = this.clamp(x, y, 26);
      let s = -Math.hypot(c.x - x, c.y - y) * 0.03 - Math.hypot(c.x - f.x, c.y - f.y) * 0.006;
      if (this.solid(c.x, c.y)) continue;
      const d = Math.hypot(F.x - c.x, F.y - c.y); s -= Math.max(0, 110 - d) * 0.05;
      if (this.ray(c.x, c.y, Math.atan2(F.y - c.y, F.x - c.x), d) < d - 12) s -= f.st === 'move' ? 0.5 : 2.4;
      for (const g of this.foes) if (g !== f && g.k !== 'prop') s -= Math.max(0, 1.1 - Math.abs(wrap(Math.atan2(g.y - F.y, g.x - F.x) - a))) * 1.6;
      if (this.moving) s += Math.cos(wrap(Math.atan2(F.vy, F.vx) - a)) * (0.4 + this.hard);   /* cut him off */
      if (s > best) { best = s; f.gx = c.x; f.gy = c.y; }
    }
  }
}

/** What a chamber's script holds: Ctx of the fights (hz, d, over, go, sfx, shake, burst, ring) plus the patterns below.
    `yield* c.spiral({...})` waits for it, `c.go(c.spiral({...}))` runs it beside the rest. Speeds are px a tick, times ticks.
    c.d(easy, hard) scales by the difficulty; every pattern shows its shape before it hurts. */
export class Walk extends Ctx {
  w: WalkSim;
  constructor(w: WalkSim) { super(w as unknown as Sim, 'run'); this.w = w; this.tone = w.tone; }
  /** the chamber in logical px */
  get q() { const r = this.w.rect; return { x0: r.AX, y0: r.AY, x1: r.AX + r.AW, y1: r.AY + r.AH, cx: r.AX + r.AW / 2, cy: r.AY + r.AH / 2, w: r.AW, h: r.AH }; }
  /** centre of a tile */
  at(tx: number, ty: number): { x: number; y: number } { return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE }; }
  /** angle that meets a walking hero, k 0 = where he is, 1 = full lead */
  lead(x: number, y: number, v: number, k = 1): number {
    const F = this.w.F, n = Math.hypot(F.x - x, F.y - y) / v * k; return Math.atan2(F.y + F.vy * n - y, F.x + F.vx * n - x);
  }
  shot(x: number, y: number, a: number, v: number, o: Partial<Hz> = {}): Hz { return this.hz({ k: 'orb', skin: 'pulse', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 6, ...o }); }
  /** two machines that keep ahead of you. Run straight and they part, stretch a wire across your way and walk it into you:
      stop, go round an end, or dash; a dash through it only meets the next one sooner */
  *snare(skin: Skin | 'none' = 'laser', lag = 0): Script {
    const w = this.w, F = w.F, q = this.q, out = w.ch!.out!, look = w.ch!.pair || (w.nodeLook === 'vent' ? 'lantern' : 'drone');
    const gx = (out[0] + out[2] + 1) * TILE / 2, gy = (out[1] + out[3] + 1) * TILE / 2, tone: Tone = skin === 'light' ? 'violet' : 'red';
    const L = [-1, 1].map((s) => this.foe({ k: 'prop', x: (F.x + (gx - F.x) * 0.45) / TILE - 0.5, y: (F.y + (gy - F.y) * 0.45) / TILE - 0.5 + s * 2, look, tone, reach: 40 }));
    const inside = (x: number, y: number): boolean => x > q.x0 + 10 && x < q.x1 - 10 && y > q.y0 + 10 && y < q.y1 - 10 && !w.solid(x, y);
    const fly = (f: Foe, x: number, y: number, top: number): void => { const dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy) || 1, v = Math.min(top, d * 0.14); f.x += dx / d * v; f.y += dy / d * v; };
    let run = 0, a0 = 9, a = Math.atan2(gy - F.y, gx - F.x), rest = lag * 40;
    for (;;) {
      yield 1; if (rest > 0) rest--;
      const go = w.moving ? Math.atan2(F.vy, F.vx) : Math.atan2(gy - F.y, gx - F.x);
      run = w.moving && Math.cos(go - a0) > 0.6 ? run + 1 : 0; a0 = go; a += wrap(go - a) * 0.08;
      L.forEach((f, i) => { const s = i ? 1 : -1, d = 170 + lag * 90; f.a = Math.atan2(F.y - f.y, F.x - f.x); fly(f, Math.max(q.x0 + 16, Math.min(q.x1 - 16, F.x + Math.cos(a) * d - Math.sin(a) * s * 70)), Math.max(q.y0 + 16, Math.min(q.y1 - 16, F.y + Math.sin(a) * d + Math.cos(a) * s * 70 + Math.sin(w.t / 14 + i) * 4)), 6); });
      if (rest > 0 || run < this.d(20, 14) || w.hz.some((h) => h.k === 'ring' && Math.abs(Math.hypot(F.x - h.x, F.y - h.y) - h.r) < 130)) continue;   /* never on top of a ring: one thing to read at a time */
      const warn = Math.round(this.d(44, 32)), px = F.x + Math.cos(go) * RUN * (warn + 6), py = F.y + Math.sin(go) * RUN * (warn + 6);
      if (!inside(px, py)) continue;
      const end = L.map((_, i) => { const s = i ? 1 : -1; let d = 14; while (d < this.d(92, 118) && inside(px - Math.sin(go) * s * (d + 8), py + Math.cos(go) * s * (d + 8))) d += 8; return { x: px - Math.sin(go) * s * d, y: py + Math.cos(go) * s * d }; });
      const on = Math.round(this.d(44, 60)), h = this.hz({ k: 'beam', skin: skin as Skin, tone, x: L[0].x, y: L[0].y, len: 2400, max: 10, strung: true, w: 13, warn, on, off: 10, driven: true });
      const tie = (): void => { h.x = L[0].x; h.y = L[0].y; h.a = Math.atan2(L[1].y - L[0].y, L[1].x - L[0].x); h.max = Math.max(8, Math.hypot(L[1].x - L[0].x, L[1].y - L[0].y)); };
      L.forEach((f) => { this.set(f, 'aim'); f.glow = 0.5; }); this.sfx('beam/charge', 0.3); const from = L.map((f) => ({ x: f.x, y: f.y })), part = Math.round(warn * 0.5);
      yield* this.over(part, (u) => { const e = u * u * (3 - 2 * u); L.forEach((f, i) => { f.x = from[i].x + (end[i].x - from[i].x) * e; f.y = from[i].y + (end[i].y - from[i].y) * e; }); tie(); });
      yield warn - part; L.forEach((f) => { this.set(f, 'fire'); f.kick = 1; f.glow = 1; }); this.sfx('beam/start', 0.35); this.shake(0.12);
      const vx = -Math.cos(go) * this.d(0.8, 1.6), vy = -Math.sin(go) * this.d(0.8, 1.6); let through = false; const side = (): number => (F.x - h.x) * Math.cos(go) + (F.y - h.y) * Math.sin(go);
      yield* this.over(on, () => { if (!through && side() > 8) through = F.dashI > 0; if (L.every((f) => inside(f.x + vx, f.y + vy))) L.forEach((f) => { f.x += vx; f.y += vy; }); tie(); });
      L.forEach((f) => { this.set(f, 'idle'); f.glow = 0; }); run = 0; rest = Math.round(through ? this.d(10, 4) : this.d(34, 20));
    }
  }
  /** two posts and the fire between them, there and gone: warn, on, rest. Set side by side out of step, they cannot all be dashed */
  *gate(a: Foe, b: Foe, o: any = {}): Script {
    const { skin = 'fire', tone = a.tone, w = 16, delay = 0, warn = Math.round(this.d(38, 28)), on = Math.round(this.d(64, 84)), rest = Math.round(this.d(54, 40)) } = o, ang = Math.atan2(b.y - a.y, b.x - a.x), max = Math.hypot(b.x - a.x, b.y - a.y), P = [a, b];
    yield Math.max(1, delay); let live = delay > 1 ? 0 : 3;   /* the first of a pair burns when you walk in */
    for (;;) {
      this.hz({ k: 'beam', skin, tone, x: a.x, y: a.y, a: ang, len: 2400, max, w, warn: live || warn, on, off: 8, bar: true, strung: true });
      P.forEach((f) => this.set(f, 'aim')); yield* this.over(live || warn, (u) => { P.forEach((f) => { f.glow = u; }); });
      P.forEach((f) => { this.set(f, 'fire'); f.kick = 1; }); this.sfx('beam/start', 0.16); yield on;
      P.forEach((f) => { this.set(f, 'idle'); f.glow = 0; }); live = 0; yield rest;
    }
  }
  /** two gates a few steps apart, never open together: through one, wait between them, through the other */
  gates(P: Foe[], o: any = {}): void {
    const on = o.on ?? Math.round(this.d(64, 84));
    for (let i = 0; i + 1 < P.length; i += 2) this.go(this.gate(P[i], P[i + 1], { on, delay: i % 4 ? Math.round(on * 0.75) : 1, ...o }));
  }
  /** a hollow ring closing on a point: something comes out of here */
  *tell(x: number, y: number, r = 26, n = 30): Script { this.hz({ k: 'blast', skin: 'light', x, y, r, warn: n, on: 0, off: 0 }); this.sfx('beam/charge', 0.35); yield n; }

  /** a ring of bullets with holes; one hole always near the hero */
  burstRing(x: number, y: number, o: any = {}): void {
    const n = o.n ?? Math.round(this.d(18, 34)), v = o.v ?? this.d(1.9, 2.7), gaps = o.gaps ?? 2, gw = o.gw ?? this.d(0.46, 0.3), a0 = this.aim(x, y) + (o.off ?? this.r.range(-0.5, 0.5));
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU; let hole = false;
      for (let g = 0; g < gaps; g++) if (Math.abs(wrap(a - a0 - g / gaps * TAU)) < gw) hole = true;
      if (!hole) this.shot(x, y, a, v, o.shot);
    }
    this.sfx('pulse/push', 0.5); this.burst(x, y, 6);
  }
  *spiral(o: any = {}): Script {
    const { x = this.q.cx, y = this.q.cy, arms = 3, every = Math.round(this.d(9, 6)), turn = 0.14, v = this.d(1.9, 2.6), dur = 300, flip = 0 } = o; let a = this.r.range(0, TAU), s = 1;
    yield* this.tell(x, y);
    for (let t = 0, i = 0; t < dur; t += every, i++) { if (flip && i && i % flip === 0) s = -s; a += turn * s; for (let k = 0; k < arms; k++) this.shot(x, y, a + k / arms * TAU, v, o.shot); if (i % 4 === 0) this.sfx('ares/burst', 0.18); yield every; }
  }
  /** all petals at once: speed follows the curve, so the flower opens as it grows */
  *rose(o: any = {}): Script {
    const { x = this.q.cx, y = this.q.cy, k = 5, n = Math.round(this.d(40, 70)), v = this.d(2.2, 3) } = o, a0 = this.r.range(0, TAU);
    yield* this.tell(x, y, 40);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; this.shot(x, y, a0 + a, v * (0.45 + 0.55 * Math.abs(Math.cos(k * a / 2))), o.shot); }
    this.sfx('pulse/push', 0.7);
  }
  /** bullets rain from one side in rows; the hole walks, never faster than you */
  *curtain(o: any = {}): Script {
    const { side = 'top', hole = this.d(120, 84), gap = 26, every = Math.round(this.d(44, 30)), v = this.d(1.7, 2.3), rows = 8 } = o, q = this.q, hor = side === 'top' || side === 'bottom';
    const lo = hor ? q.x0 : q.y0, hi = hor ? q.x1 : q.y1, F = this.w.F; let at = hor ? F.x : F.y, dir = this.r.sign();
    for (let i = 0; i < rows; i++) {
      for (let p = lo + 10; p < hi; p += gap) if (Math.abs(p - at) > hole / 2)
        hor ? this.shot(p, side === 'top' ? q.y0 + 4 : q.y1 - 4, side === 'top' ? Math.PI / 2 : -Math.PI / 2, v, { warn: 24, ...o.shot }) : this.shot(side === 'left' ? q.x0 + 4 : q.x1 - 4, p, side === 'left' ? 0 : Math.PI, v, { warn: 24, ...o.shot });
      at += dir * this.r.range(30, 1.6 * every); if (at < lo + hole / 2 || at > hi - hole / 2) { dir = -dir; at = Math.max(lo + hole / 2, Math.min(hi - hole / 2, at)); }
      this.sfx('ares/burst', 0.25); yield every;
    }
  }
  /** a lighthouse: arms of light turning about a point; flip = ticks until it turns back (shown by a stall) */
  *sweep(o: any = {}): Script {
    const { x = this.q.cx, y = this.q.cy, arms = 2, va = this.d(0.009, 0.015), dur = 360, w = 12, warn = 54, flip = 0, len = 2400, skin = 'laser' } = o, a0 = this.r.range(0, TAU);
    const L = Array.from({ length: arms }, (_, i) => this.hz({ k: 'beam', skin, x, y, a: a0 + i / arms * TAU, len, w, warn, on: dur, off: 12, va }));
    this.sfx('beam/charge', 0.5); yield warn; this.sfx('beam/start', 0.5); this.shake(0.2);
    if (!flip) { yield dur; return; }
    for (let t = 0, s = 1; t < dur; t += flip) { yield flip; s = -s; yield* this.over(30, (u) => { for (const h of L) h.va = va * -s * (1 - 2 * u); }); }
  }
  /** rays across the whole room, `gap` apart; the next volley sits half a gap further */
  *comb(o: any = {}): Script {
    const { axis = 'x', gap = this.d(150, 110), w = 14, n = 4, every = Math.round(this.d(74, 54)), warn = 44, on = 16 } = o, q = this.q;
    for (let i = 0; i < n; i++) {
      const ax = axis === 'xy' ? (i % 2 ? 'y' : 'x') : axis, lo = ax === 'x' ? q.x0 : q.y0, hi = ax === 'x' ? q.x1 : q.y1;
      for (let p = lo + (i % 2 ? gap : gap / 2); p < hi; p += gap) this.hz(ax === 'x' ? { k: 'beam', skin: 'laser', x: p, y: q.y0 + 2, a: Math.PI / 2, w, warn, on, off: 10 } : { k: 'beam', skin: 'laser', x: q.x0 + 2, y: p, a: 0, w, warn, on, off: 10 });
      yield warn; this.sfx('beam/start', 0.4); this.shake(0.15); yield Math.max(1, every - warn);
    }
  }
  /** a shock ring that grows from a point, with doors in it */
  wave(x: number, y: number, o: any = {}): Hz {
    const gaps = o.gaps ?? 3, gw = o.gw ?? this.d(0.42, 0.28), a = this.aim(x, y) + this.r.range(-0.7, 0.7);
    this.sfx('nuke/lock', 0.3);
    return this.hz({ k: 'ring', skin: 'light', x, y, r: 12, gr: o.v ?? this.d(2, 2.9), w: o.w ?? 10, a, va: o.va ?? 0, warn: o.warn ?? 34, on: o.on ?? Math.ceil(Math.hypot(this.q.w, this.q.h) / (o.v ?? 2)), off: 10, gaps: Array.from({ length: gaps }, (_, i) => [i / gaps * TAU, gw]).flat() });
  }
  /** bombs that fall where you are going */
  *stalk(o: any = {}): Script {
    const { n = 8, every = Math.round(this.d(34, 22)), r = this.d(50, 62), warn = Math.round(this.d(58, 44)), skin = 'missile' } = o, q = this.q, F = this.w.F;
    for (let i = 0; i < n; i++) {
      const k = i % 3 === 2 ? 0 : warn * 0.55, x = Math.max(q.x0 + 20, Math.min(q.x1 - 20, F.x + F.vx * k)), y = Math.max(q.y0 + 20, Math.min(q.y1 - 20, F.y + F.vy * k));
      this.hz({ k: 'blast', skin, x, y, r, warn, on: 10, off: 16 }); this.go(this.boom(x, y, warn)); yield every;
    }
  }
  private *boom(x: number, y: number, n: number): Script { yield n; this.sfx('mine/boom', 0.4); this.burst(x, y, 8, 'smoke'); this.shake(0.12); }
  /** the floor as a board: half the squares light up, then the other half */
  *checker(o: any = {}): Script {
    const { cell = 96, beats = 6, every = Math.round(this.d(78, 56)), warn = 46, on = 14, skin = 'field' } = o, q = this.q;
    for (let b = 0; b < beats; b++) {
      for (let j = 0, y = q.y0; y < q.y1; j++, y += cell) for (let i = 0, x = q.x0; x < q.x1; i++, x += cell) if ((i + j + b) % 2 === 0) {
        const w = Math.min(cell, q.x1 - x), h = Math.min(cell, q.y1 - y); this.hz({ k: 'zone', skin, x: x + w / 2, y: y + h / 2, w: w - 8, h: h - 8, warn, on, off: 8 });
      }
      yield warn; this.sfx('ares/tesla', 0.3); yield Math.max(1, every - warn);
    }
  }
  /** two streams that cross and uncross */
  *braid(o: any = {}): Script {
    const { x = this.q.cx, y = this.q.y0 + 8, a = Math.PI / 2, dur = 240, every = 7, amp = 0.62, rate = 0.075, v = this.d(2.1, 2.9), n = 2 } = o;
    yield* this.tell(x, y);
    for (let t = 0; t < dur; t += every) { for (let k = 0; k < n; k++) this.shot(x, y, a + Math.sin(t * rate + k / n * TAU) * amp, v, o.shot); yield every; }
  }
  /** orbs on a circle that breathes, turning about a point (or about a foe: pass the foe as `on`) */
  *orbit(o: any = {}): Script {
    const { x = this.q.cx, y = this.q.cy, n = 8, r = 110, amp = 50, rate = 0.03, va = this.d(0.018, 0.028), dur = 420, on = null, open = 2 } = o;
    const L = Array.from({ length: n }, () => this.shot(x, y, 0, 0, { driven: true, warn: 40, r: 7, cull: 0, ...o.shot })); let a = 0;
    yield* this.over(dur, (_, i) => { a += va; const R0 = Math.min(1, i / 40) * (r + Math.sin(i * rate) * amp), X = on ? on.x : x, Y = on ? on.y : y; L.forEach((h, k) => { const b = a + k / (n + open) * TAU; h.x = X + Math.cos(b) * R0; h.y = Y + Math.sin(b) * R0; }); });
    for (const h of L) { h.driven = false; h.on = h.t - h.warn; h.off = 12; }   /* driven hazards never age out */
  }
  /** a body of `n` links that runs along points in logical px: pipes, trains, the worm's little brothers */
  *snake(path: [number, number][], o: any = {}): Script {
    const { n = 12, gap = 20, v = this.d(3.2, 4.6), r = 11, skin = 'spark' } = o, D = [0];
    for (let i = 1; i < path.length; i++) D.push(D[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const total = D[D.length - 1], pos = (d: number): [number, number] => { d = Math.max(0, Math.min(total, d)); let i = 1; while (i < D.length - 1 && D[i] < d) i++; const u = (d - D[i - 1]) / (D[i] - D[i - 1] || 1); return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * u, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * u]; };
    for (let i = 1; i < path.length; i++) this.hz({ k: 'beam', skin: 'light', x: path[i - 1][0], y: path[i - 1][1], a: Math.atan2(path[i][1] - path[i - 1][1], path[i][0] - path[i - 1][0]), len: D[i] - D[i - 1], w: r * 2, warn: 46, on: 0 });
    this.sfx('thanatos/charge', 0.5); yield 46;
    const L = Array.from({ length: n }, () => this.hz({ k: 'orb', skin, x: path[0][0], y: path[0][1], r, driven: true, cull: 0 }));
    for (let d = 0; d < total + n * gap; d += v) { L.forEach((h, i) => { const e = d - i * gap; [h.x, h.y] = pos(e); h.warn = e > 0 && e < total ? 0 : 1e9; }); yield; }
    for (const h of L) h.dead = true;
  }
  /** a sheet of light through the room: orange (rule 'move') spares what moves, green ('still') what stands */
  *sheet(o: any = {}): Script {
    const { rule = 'move', dir = 'x', v = this.d(4.4, 6), w = 26 } = o, q = this.q, hor = dir === 'x', from = this.r() < 0.5 ? 1 : -1;
    this.sfx(rule === 'move' ? 'twins/glint-orange' : 'twins/glint-green', 0.8);
    this.hz({ k: 'zone', skin: 'field', rule, tone: rule === 'move' ? 'orange' : 'green', x: hor ? (from > 0 ? q.x0 : q.x1) : q.cx, y: hor ? q.cy : (from > 0 ? q.y0 : q.y1), w: hor ? w : q.w, h: hor ? q.h : w, warn: 34, on: Math.ceil((hor ? q.w : q.h) / v), off: 6 }).ax = 0;
    const h = this.w.hz[this.w.hz.length - 1]; yield 34; if (hor) h.vx = v * from; else h.vy = v * from; yield h.on;
  }

  /* ── machines that think ── */
  /** x,y in tiles; see Foe.o for options. `brain: false` = the chamber's script drives it */
  foe(o: any): Foe {
    const p = this.at(o.x, o.y), f: Foe = { k: o.k, ...p, vx: 0, vy: 0, a: o.a ?? Math.PI / 2, r: 14, st: 'idle', stT: 0, glow: 0, kick: 0, tone: o.tone ?? this.tone, look: o.look ?? o.k, hide: false, o, gx: p.x, gy: p.y, plan: 0, seed: this.r.range(0, TAU) };
    this.w.foes.push(f);
    if (o.k !== 'prop' && o.brain !== false) this.w.spawn(o.k === 'turret' ? this.turret(f) : o.k === 'hunter' ? this.hunter(f) : o.k === 'lancer' ? this.lancer(f) : this.sower(f), 'foe');
    return f;
  }
  set(f: Foe, st: string): void { f.st = st; f.stT = 0; }
  /** wait for a turn to attack; false = he hid meanwhile */
  private *turn(f: Foe, blind = false): Generator<number | void, boolean, void> {
    for (let i = 0; i < 400; i++) { if ((blind || this.w.sees(f.x, f.y)) && this.w.claim(f)) return true; yield 4; }
    return false;
  }
  private *wind(f: Foe, n: number, v: number, k: number): Script {
    this.set(f, 'aim'); this.sfx('beam/charge', 0.25);
    yield* this.over(n, (u) => { f.glow = u; if (u < 0.75) f.a = turnTo(f.a, this.lead(f.x, f.y, v, k), 0.12); });
  }
  /** a gun in the wall: leads its shots, answers a hero who only strafes one way by firing behind him too */
  private *turret(f: Foe): Script {
    const o = f.o, v = o.v ?? this.d(2.6, 3.7);
    yield 20 + this.r.int(50);
    for (;;) {
      yield Math.round(this.d(84, 50) * (o.every ?? 1));
      if (!(yield* this.turn(f, o.blind))) continue;
      if (o.fixed === undefined) yield* this.wind(f, 30, v, this.r.pick([1, 1, 0.4])); else { f.a = o.fixed; yield* this.over(24, (u) => { f.glow = u; }); }
      this.set(f, 'fire');
      const n = o.shots ?? 3, sp = o.spread ?? 0;
      for (let i = 0; i < n; i++) { const fan = o.fan ?? 1; for (let j = 0; j < fan; j++) this.shot(f.x + Math.cos(f.a) * 14, f.y + Math.sin(f.a) * 14, f.a + (j - (fan - 1) / 2) * 0.24 + (sp ? (i - (n - 1) / 2) * sp : 0), v, { tone: f.tone, ...o.shot }); f.kick = 1; this.sfx('ares/laser', 0.35); yield o.beat ?? 7; }
      f.glow = 0; this.set(f, 'idle'); this.w.give(f);
    }
  }
  /** a drone: keeps its range, flanks, shoots when you are in the open, then leaves the spot it shot from */
  private *hunter(f: Foe): Script {
    const v = f.o.v ?? this.d(2.5, 3.5);
    yield 40 + this.r.int(60);
    for (;;) {
      yield Math.round(this.d(76, 44) * (f.o.every ?? 1));
      if (!(yield* this.turn(f))) continue;
      yield* this.wind(f, Math.round(this.d(34, 24)), v, 0.8); this.set(f, 'fire');
      if (this.r() < 0.35) { for (let i = 0; i < 7; i++) this.shot(f.x, f.y, f.a + (i - 3) * 0.3, v * 0.85, { tone: f.tone }); this.sfx('ares/burst', 0.4); f.kick = 1; }
      else for (let i = 0; i < 3; i++) { this.shot(f.x, f.y, f.a + (i - 1) * 0.05, v * (1 + i * 0.08), { tone: f.tone }); f.kick = 1; this.sfx('ares/laser', 0.3); yield 6; }
      f.glow = 0; this.set(f, 'move'); f.seed += 1.7; f.plan = 0; this.w.give(f); yield 50; this.set(f, 'idle');
    }
  }
  /** a ram: draws its lane, holds its breath, goes. A pillar or wall stops it, and it stands there stunned: bait it */
  private *lancer(f: Foe): Script {
    yield 60 + this.r.int(60);
    for (;;) {
      yield Math.round(this.d(90, 54) * (f.o.every ?? 1));
      if (!(yield* this.turn(f))) continue;
      this.set(f, 'aim'); f.a = this.lead(f.x, f.y, 14, 0.7);
      const warn = Math.round(this.d(50, 38)), h = this.hz({ k: 'beam', skin: 'light', tone: f.tone, x: f.x, y: f.y, a: f.a, w: 30, warn: warn + 1, on: 0 });
      this.sfx('ares/lock', 0.5);
      yield* this.over(warn, (u) => { f.glow = u; f.vx *= 0.8; f.vy *= 0.8; if (u < 0.6) f.a = turnTo(f.a, this.lead(f.x, f.y, 14, 0.7), 0.05); h.x = f.x; h.y = f.y; h.a = f.a; });
      this.set(f, 'charge'); this.sfx('ares/dash', 0.6);
      const b = this.hz({ k: 'orb', skin: 'spark', tone: f.tone, x: f.x, y: f.y, r: 15, driven: true, cull: 0 }), v = this.d(9, 13), max = this.w.ray(f.x, f.y, f.a, 1400) - 18;
      for (let d = 0; d < max; d += v) { f.x += Math.cos(f.a) * v; f.y += Math.sin(f.a) * v; b.x = f.x; b.y = f.y; yield; }
      b.dead = true; f.glow = 0; this.set(f, 'stun'); this.sfx('thanatos/slam', 0.5); this.shake(0.3); this.burst(f.x, f.y, 10, 'shard', f.a + Math.PI);
      if (this.w.hard > 0.45) for (let i = 0; i < 6; i++) this.shot(f.x, f.y, f.a + Math.PI + (i - 2.5) * 0.4, 2, { tone: f.tone });
      this.w.give(f); yield Math.round(this.d(100, 60)); this.set(f, 'idle'); f.plan = 0;
    }
  }
  /** a layer of mines: they go where you will be, and close the way you came */
  private *sower(f: Foe): Script {
    yield 50 + this.r.int(40);
    for (;;) {
      yield Math.round(this.d(54, 32) * (f.o.every ?? 1));
      const F = this.w.F, q = this.q, k = this.r.pick([48, 48, -20]), x = Math.max(q.x0 + 16, Math.min(q.x1 - 16, F.x + F.vx * k)), y = Math.max(q.y0 + 16, Math.min(q.y1 - 16, F.y + F.vy * k));
      if (this.w.solid(x, y) || Math.hypot(x - F.x, y - F.y) < 24 && k < 0) continue;
      f.kick = 1; const n = Math.round(this.d(78, 58)); this.hz({ k: 'blast', skin: 'mine', tone: f.tone, x, y, r: this.d(44, 58), warn: n, on: 9, off: 14 }); this.sfx('mine/beep', 0.3); this.go(this.boom(x, y, n));
    }
  }
}
