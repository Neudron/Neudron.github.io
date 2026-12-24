/* The fight, without a screen: 60 ticks a second, seeded, no DOM. The host, the bot and the tests all run this same object.
   Scripts are generators: `yield 30` waits half a second. Everything visible or audible that does not change the fight
   leaves as an event (s.ev). */
import type { Attack, Ev, EvKind, Hz, Input, Mech, MechId, Script, Target, Team, TeamId, Tone } from './types.ts';
import { BOX, W, H } from './types.ts';
import { armed, hurts, makeHz, stepHz, turnTo, wrap } from './hz.ts';
import { lineUp, makeMech, scaleOf, stepMech, VULN } from './mech.ts';

export type Shape = 'RECT' | 'CIRCLE' | 'HEX' | 'TRI' | 'DIAMOND' | 'OCT' | 'TRAP' | 'TRI_DOWN' | 'HEX_FLAT';
export interface Thread { g: Script; wait: number; tag: string; done: boolean; }
export interface Opts {
  /** 0 easiest .. 1 hardest (medium = .33) */ hard?: number;
  hearts?: number; seed?: number; bossHp?: number; healCd?: number; noHeal?: boolean; god?: boolean; theme?: any;
  /** the player's damage multiplier (B.hit) */ dmg?: (n: number) => number;
  /** mercy frames after a hit, when the difficulty tier sets them */ iframes?: number;
}

export function rng(seed: number) {
  let a = (seed >>> 0) || 1;
  const f = (): number => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(f, {
    range: (lo: number, hi: number) => lo + (hi - lo) * f(), int: (n: number) => Math.floor(f() * n),
    pick: <T,>(l: T[]): T => l[Math.floor(f() * l.length)], sign: () => f() < 0.5 ? -1 : 1,
    shuffle: <T,>(l: T[]): T[] => { const o = l.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  });
}

export const TEAM: Record<TeamId | 'draedon', MechId[]> = { thanatos: ['thanatos'], ares: ['ares'], twins: ['artemis', 'apollo'], draedon: ['draedon'] };
export const NAME: Record<string, string> = { thanatos: 'THANATOS', ares: 'ARES', twins: 'ARTEMIS AND APOLLO', draedon: 'DRAEDON' };

export class Sim {
  t = 0;
  hard: number; r: ReturnType<typeof rng>; god: boolean;
  /** NEU.danmaku fight state: x, y, dashI ... the player */
  F: any; kit: any; dm: any; fb: any;
  /** the box's bounding rect, live; same object the kit holds */
  rect = { AX: 0, AY: 0, AW: 0, AH: 0 };
  /** where the box is heading (frame()) */
  box = { x: BOX.x, y: BOX.y, w: BOX.w, h: BOX.h, a: 0, k: 0.14 };
  hp: number; maxHp: number; inv = 0; moving = false; dead = false; won = false;
  mechs = {} as Record<MechId, Mech>;
  teams = {} as Record<TeamId | 'draedon', Team>;
  /** a team's hp stops here until the act is over */
  floor: Record<string, number> = {};
  hz: Hz[] = []; ev: Ev[] = []; threads: Thread[] = [];
  /** the developer menu's pick: played next */
  next: Attack | null = null;
  cur: Attack | null = null; phase = 'intro'; act = 0; lv = 0;
  /** 0..1: the sky's anger, eased by the stage */
  mood = 0; tone: Tone = 'cyan';
  /** the player may not act (cutscenes) */
  lock = false;
  stats = { hits: 0, graze: 0, dealt: 0, by: {} as Record<string, number> };
  opts: Opts;
  private ids = 1; private bodyHz: Hz | null = null; private byId = new Map<number, Hz>();

  constructor(NEU: any, o: Opts = {}) {
    this.opts = o; this.hard = o.hard ?? 0.33; this.r = rng(o.seed ?? 1); this.god = !!o.god;
    this.dm = NEU.danmaku; this.maxHp = this.hp = o.hearts ?? 6;
    this.F = this.dm.fight(BOX.x, BOX.y + 90, { dashCd: this.dm.BOSS_DASH_CD });
    this.fb = NEU.fightbox.make({ w: BOX.w, h: BOX.h }); this.fb.rate = 26; this.fb.centre(BOX.x, BOX.y);
    this.syncRect();
    this.kit = NEU.kit.create({
      F: this.F, box: this.rect, maxHp: this.hp, healCd: o.healCd ?? 30, noHeal: o.noHeal, danmakuMovement: true, theme: o.theme,
      adapter: { targets: () => this.targets(), damage: (t: Target, n: number, kind: string) => this.damage(t, n, kind), hurtPlayer: () => this.wound(), phase: () => this.act,
        sfx: (s: string) => this.emit('sfx', { s: 'kit/' + s }) }
    });
    for (const id of ['thanatos', 'ares', 'artemis', 'apollo', 'draedon'] as MechId[]) this.mechs[id] = makeMech(id);
    for (const id of ['thanatos', 'ares', 'twins', 'draedon'] as (TeamId | 'draedon')[]) { const max = 1000 * (o.bossHp ?? 1); this.teams[id] = { id, hp: max, max, dead: false }; }
  }

  emit(k: EvKind, o: Partial<Ev> = {}): void { this.ev.push({ k, x: this.F.x, y: this.F.y, a: 0, n: 1, s: '', tone: this.tone, t: 0, ...o }); if (this.ev.length > 400) this.ev.splice(0, 200); }
  add(o: Partial<Hz>): Hz { const h = makeHz({ seed: this.r(), ...o, id: this.ids++ }); this.hz.push(h); this.byId.set(h.id, h); return h; }
  find = (id: number): Hz | undefined => this.byId.get(id);
  spawn(g: Script, tag = 'atk'): Thread { const th = { g, wait: 0, tag, done: false }; this.threads.push(th); return th; }
  /** stop every script with this tag */
  kill(tag: string): void { for (const th of this.threads) if (th.tag === tag && !th.done) { th.done = true; th.g.return(); } }
  /** end what is flying: live hazards fade in 14 ticks, telegraphs vanish */
  clear(own?: MechId): void { for (const h of this.hz) if (h !== this.bodyHz && (!own || h.own === own)) { if (h.t < h.warn) h.dead = true; else { h.on = Math.min(h.on, h.t - h.warn); h.off = 14; } } }

  private syncRect(): void {
    const p = this.fb.poly; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    this.rect.AX = x0; this.rect.AY = y0; this.rect.AW = x1 - x0; this.rect.AH = y1 - y0;
  }

  /** Everything the weapons can reach, nearest-first is the kit's job. */
  targets(): Target[] {
    const out: Target[] = [];
    for (const h of this.hz) if (h.bat && !h.batted && armed(h)) out.push({ x: h.x, y: h.y, r: h.r + 10, mech: h.own as MechId, part: -2, mul: 0, hz: h.id });
    for (const id in this.mechs) {
      const m = this.mechs[id as MechId];
      if (!m.on || !m.alive || m.z > 0.6 || m.alpha < 0.5) continue;
      const soft = m.id === 'thanatos' && m.jaw > 0.5 ? 1 : m.soft;
      if (soft > 0) out.push({ x: m.x, y: m.y, r: m.hitR, mech: m.id, part: -1, mul: soft });
      m.segs.forEach((s, i) => { if (s.open >= VULN && !s.dead) out.push({ x: s.x, y: s.y, r: 38, mech: m.id, part: i, mul: 1 }); });
      m.arms.forEach((a, i) => { if (a.on && a.y > 90) out.push({ x: a.x, y: a.y, r: 40, mech: m.id, part: i, mul: 1 }); });
    }
    return out;
  }
  damage(t: Target, n: number, kind: string): void {
    if (t.hz) {
      const h = this.find(t.hz), m = this.mechs[t.mech];
      if (h && !h.batted && kind === 'melee') {
        h.batted = true; h.turn = 0; const a = m ? Math.atan2(m.y - h.y, m.x - h.x) : -Math.PI / 2;
        h.ax = h.ay = 0; h.drag = 1; h.max = 0; h.vx = Math.cos(a) * 15; h.vy = Math.sin(a) * 15;
        this.emit('impact', { x: h.x, y: h.y, a, n: 1.6, tone: h.tone, s: 'bat' }); this.emit('hitstop', { n: 9 });
      }
      return;
    }
    this.hurtTeam(this.mechs[t.mech], (this.opts.dmg ? this.opts.dmg(n) : n) * t.mul * (this.mechs[t.mech].take ?? 1) * (this.dm.mul ? this.dm.mul(this.F) : 1), t.x, t.y);
  }
  hurtTeam(m: Mech, n: number, x = m.x, y = m.y): void {
    const tm = this.teams[m.team], fl = this.floor[m.team] ?? 0;
    if (!m.alive || tm.dead || n <= 0) return;
    const got = Math.min(n, Math.max(0, tm.hp - fl));
    tm.hp -= got; m.hurt = 1; this.stats.dealt += got;
    if (this.dm.bossHit) this.dm.bossHit(this.F, x, y, Math.max(1, Math.round(n)));
    this.emit('impact', { x, y, a: Math.atan2(y - this.F.y, x - this.F.x), n: Math.min(1, 0.3 + n / 30), s: 'hit', tone: 'white' });
  }
  private wound(): void {
    this.stats.hits++; const id = this.cur ? this.cur.id : this.phase; this.stats.by[id] = (this.stats.by[id] || 0) + 1;
    if (this.dm.hurt) this.dm.hurt(this.F, this.F.x, this.F.y);
    if (!this.god) { this.hp = Math.max(0, this.hp - 1); this.kit.hp = this.hp; if (!this.hp) { this.dead = true; this.emit('music', { s: 'dead' }); } }
  }
  /** one heart, whatever hit; the kit's shield may eat it */
  hurtPlayer(h?: Hz): void {
    if (this.inv > 0 || this.F.dashI > 0 || this.dead || this.won) return;
    this.inv = this.opts.iframes ?? Math.round((this.dm.IFRAMES || 1.1) * 60);
    const a = h ? Math.atan2(this.F.y - h.y, this.F.x - h.x) : 0, shielded = this.kit.hit(1);
    this.emit('impact', { a, n: shielded ? 0.6 : 1.2, s: shielded ? 'shield' : 'hurt', tone: h ? h.tone : 'red' });
    this.emit('hitstop', { n: shielded ? 4 : 7 });
  }

  private runThreads(): void {
    for (let i = 0; i < this.threads.length; i++) {          /* a script may spawn others: they start this same tick */
      const th = this.threads[i];
      if (th.done || th.wait-- > 0) continue;
      const v = th.g.next();
      if (v.done) th.done = true; else th.wait = Math.max(0, Math.round((v.value as number) || 1) - 1);
    }
    this.threads = this.threads.filter((x) => !x.done);
  }

  tick(inp: Input = {}): void {
    const F = this.F, dt = 1 / 60, B = this.box, fb = this.fb;
    if (this.dead) return;
    this.t++;
    this.runThreads();
    for (const id in this.mechs) { const m = this.mechs[id as MechId]; if (m.on || m.alpha > 0) stepMech(m); }
    this.syncBody();
    /* the box, then the soul inside it */
    const x0 = F.x, y0 = F.y;
    fb.soul.x = F.x; fb.soul.y = F.y;
    fb.centre(fb.cx + (B.x - fb.cx) * B.k, fb.cy + (B.y - fb.cy) * B.k);
    fb.ang += wrap(B.a - fb.ang) * B.k; fb.ease(B.w, B.h); fb.step(null);
    F.x = fb.soul.x; F.y = fb.soul.y; this.syncRect();
    if (!this.lock) {
      const k: any = inp;
      if (inp.dash) this.dm.dash(F, (k.right ? 1 : 0) - (k.left ? 1 : 0) || (k.up || k.down ? 0 : F.fx), (k.down ? 1 : 0) - (k.up ? 1 : 0) || (k.left || k.right ? 0 : F.fy));
      this.dm.move(F, k, dt, this.rect);
      const c = fb.clampPoint(F.x, F.y, 6); F.x = c.x; F.y = c.y;
    }
    this.moving = Math.hypot(F.x - x0, F.y - y0) > 0.4;
    if (this.inv > 0) this.inv--;
    let near = 1e9;
    for (const h of this.hz) {
      if (h.driven) { h.vx = h.x - h.px; h.vy = h.y - h.py; h.va = wrap(h.a - h.pa); }
      h.px = h.x; h.py = h.y; h.pa = h.a;
      stepHz(h, F.x, F.y, this.find);
      if (h.batted) this.flyBack(h);
      if (h.k === 'orb' && (h.x < -h.cull || h.x > W + h.cull || h.y < -h.cull || h.y > H + h.cull)) h.dead = true;
      if (h.dead || this.lock) continue;
      if (hurts(h, F.x, F.y, this.dm.soul.R, this.moving)) this.hurtPlayer(h);
      else if (armed(h)) {
        if (h.k === 'orb') { near = Math.min(near, Math.hypot(h.x - F.x, h.y - F.y)); if (this.kit.graze(h)) this.stats.graze++; }
        else if (h.k === 'beam' && this.kit.grazeLine(h)) this.stats.graze++;
      }
    }
    if (this.hz.some((h) => h.dead)) this.hz = this.hz.filter((h) => { if (h.dead) this.byId.delete(h.id); return !h.dead; });
    this.dm.tick(F, dt, near);
    this.kit.tick(dt); if (!this.god) this.hp = this.kit.hp;
  }
  private flyBack(h: Hz): void {
    const m = h.own ? this.mechs[h.own] : null;
    if (m && Math.hypot(m.x - h.x, m.y - h.y) < m.hitR + h.r + 12) {
      h.dead = true; this.hurtTeam(m, h.len || 45, h.x, h.y);
      this.emit('impact', { x: h.x, y: h.y, n: 2.2, s: 'boom', tone: h.tone }); this.emit('hitstop', { n: 10 });
    }
  }
  /** the worm (and a charging twin) as one live hazard */
  private syncBody(): void {
    if (!this.bodyHz || this.bodyHz.dead) this.bodyHz = this.add({ k: 'body', skin: 'worm', own: 'thanatos', driven: true });
    const P = this.bodyHz.pts, put = (x: number, y: number, r: number) => { if (x > -60 && x < W + 60 && y > -60 && y < H + 60) P.push(x, y, r); };
    P.length = 0; this.bodyHz.t = 0;
    for (const id in this.mechs) {
      const m = this.mechs[id as MechId];
      if (!m.on || !m.touch || m.z > 0.4 || m.z < -0.4 || m.alpha < 0.6) continue;
      const k = scaleOf(m);
      put(m.x, m.y, (m.id === 'thanatos' ? 34 : 38) * k);
      for (const s of m.segs) if (!s.dead) put(s.x, s.y, 29 * k);
    }
  }
}

/** What an attack script holds. Short names: scripts are choreography. */
export class Ctx {
  s: Sim; tag: string;
  /** hazards made here belong to this mech unless they say otherwise */
  own: MechId | '' = '';
  tone: Tone = 'red';
  constructor(s: Sim, tag = 'atk') { this.s = s; this.tag = tag; }
  get p(): { x: number; y: number } { return this.s.F; }
  get r() { return this.s.r; }
  get lv(): number { return this.s.lv; }
  /** a number by difficulty: easiest .. hardest tier */
  d(lo: number, hi: number): number { return lo + (hi - lo) * this.s.hard; }
  /** a number by act: 0 first meeting, 1 wounded, 2 berserk */
  by(a: number, b: number, c: number): number { return this.lv < 1 ? a : this.lv < 2 ? b : c; }
  m(id: MechId): Mech { return this.s.mechs[id]; }
  /** run a script beside this one; it dies with the attack */
  go(g: Script): Thread { return this.s.spawn(g, this.tag); }
  *join(...t: Thread[]): Script { while (t.some((x) => !x.done)) yield; }
  *until(f: () => boolean, max = 600): Script { for (let i = 0; i < max && !f(); i++) yield; }
  /** f(u, i) every tick for n ticks, u 0..1 */
  *over(n: number, f: (u: number, i: number) => void): Script { for (let i = 1; i <= n; i++) { f(i / n, i); yield; } }
  hz(o: Partial<Hz>): Hz { return this.s.add({ own: this.own, tone: this.tone, ...o }); }
  aim(x: number, y: number, lead = 0): number { return Math.atan2(this.p.y + (this.s.F.vyy || 0) * lead - y, this.p.x - x); }
  /** move, resize, turn or reshape the box; k = how fast its centre follows */
  frame(o: { x?: number; y?: number; w?: number; h?: number; a?: number; k?: number; shape?: Shape; ticks?: number } = {}): void {
    Object.assign(this.s.box, { x: BOX.x, y: BOX.y, w: BOX.w, h: BOX.h, a: 0, k: 0.14 }, Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'shape' && k !== 'ticks')));
    const S = ['RECT', 'CIRCLE', 'HEX', 'TRI', 'DIAMOND', 'OCT', 'TRAP', 'TRI_DOWN', 'HEX_FLAT'];
    this.s.fb.morph(S.indexOf(o.shape || 'RECT'), o.ticks ?? 24);
  }
  /* seen and heard */
  shake(n = 0.4, a = 0): void { this.s.emit('shake', { n, a }); }
  sfx(s: string, n = 1): void { this.s.emit('sfx', { s, n }); }
  burst(x: number, y: number, n = 12, s = 'spark', a = 0, tone = this.tone): void { this.s.emit('burst', { x, y, n, s, a, tone }); }
  ring(x: number, y: number, n = 120, tone = this.tone): void { this.s.emit('ring', { x, y, n, tone }); }
  /** bend the picture around a point: n = radius px */
  warp(x: number, y: number, n = 200, t = 24): void { this.s.emit('warp', { x, y, n, t }); }
  flash(n = 0.5, tone: Tone = 'white'): void { this.s.emit('flash', { n, tone }); }
  say(s: string, t = 150): void { this.s.emit('say', { s, t }); }
  title(s: string, t = 120): void { this.s.emit('title', { s, t }); }
  pose(m: Mech, s: string): void { if (m.pose !== s) { m.pose = s; m.poseT = 0; } }
  /* flying */
  /** glide to a point, k 0..1 of the gap a tick (WotM SmoothFlyNear) */
  near(m: Mech, x: number, y: number, k = 0.08): void { m.vx += ((x - m.x) * k - m.vx) * 0.35; m.vy += ((y - m.y) * k - m.vy) * 0.35; }
  /** head for a point at a fixed speed with a capped turn: how a worm flies */
  steer(m: Mech, x: number, y: number, speed: number, turn: number): void {
    m.a = turnTo(m.a, Math.atan2(y - m.y, x - m.x), turn); m.vx = Math.cos(m.a) * speed; m.vy = Math.sin(m.a) * speed;
  }
  stop(m: Mech, k = 0.9): void { m.vx *= k; m.vy *= k; }
  /** put a mech somewhere in one tick, body and arms with it */
  put(m: Mech, x: number, y: number, a = m.a): void {
    m.x = x; m.y = y; m.vx = m.vy = 0; m.a = a; lineUp(m, a);
    for (const r of m.arms) { r.x = x + r.tx; r.y = y + r.ty; r.vx = r.vy = 0; }
  }
  /** vents: open every nth segment (0 = shut all) */
  vents(every: number, off = 0): void { this.m('thanatos').segs.forEach((s, i) => { s.want = every && i % every === off ? 1 : 0; }); }
}
