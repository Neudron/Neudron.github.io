/* Dodge rooms on the page: which chamber is live, hearts, doors, dash, death, and the picture. js/act4/gauntlet.ts hangs it on a
   room (tick, over, glow); the rules of a chamber live in walk.ts, its hazards are painted by the fights' own painter. */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Ev, Tone } from './types.ts';
import { CHEST, FOCUS, RUN, WalkSim, type Chamber, type Foe } from './walk.ts';
import { closeAudio, openAudio, playEv } from './audio.ts';
import { hazardPainter, type HazardPainter } from './gfx/hazards.ts';
import { Parts } from './gfx/parts.ts';
import { INK } from './gfx/stage.ts';

const HARD = [0, 0.2, 0.46, 0.62, 0.75, 0.88, 1], HEART = ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'];
const FALL = 0.55, WAKE = 0.3;   /* seconds: black falls, black lifts */
interface Info { S: number; x: number; y: number; w: number; h: number; px: number; py: number; }

export class WalkHost {
  sim: WalkSim | null = null; spec: { room: string; chambers: Chamber[] } | null = null;
  private NEU: any; private api: any; private acc = 0; private shift = false; private wantDash = 0; private away = 0; private die = 0; private wake = 0; private freeze = 0;
  private root = new Container(); private L: Record<string, Container> = {}; private hud = new Graphics(); private hzp: HazardPainter | null = null; private parts: Parts | null = null;
  private lights: any[] = []; private sprites: Sprite[] = []; private shade = new Graphics(); private soul: Sprite | null = null; private ghosts: { x: number; y: number; t: number }[] = [];

  constructor(NEU: any) {
    this.NEU = NEU; (this.root as any).__glowPooled = true;   /* the engine rebuilds its tree every frame: this one is lifted out first */
    for (const n of ['shade', 'tele', 'foes', 'haz', 'add', 'soul', 'front']) this.root.addChild(this.L[n] = new Container());
    this.L.add.blendMode = 'add'; this.L.shade.addChild(this.shade);
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false)); addEventListener('blur', () => { this.shift = false; });
  }
  get live(): boolean { return !!(this.sim && this.sim.ch); }
  done(id: string): boolean { return !!this.NEU.save?.flagged(this.NEU.gauntlet.flag(this.spec!.room, id)); }

  enter(spec: any, api: any): void {
    const N = this.NEU; this.leave(); this.spec = spec; this.api = api;
    const room = api.room, ts = N.engine.tilesets()[room.tileset], wall = (ts && ts.solid) || '#';
    this.sim = new WalkSim({ seed: Date.now() & 0xffff, 
      solid: (x, y) => x < 0 || y < 0 || x >= room.w || y >= room.h || wall.includes(room.grid[y].charAt(x)) });
    this.sim.nodeLook = /^b_/.test(spec.room) ? 'vent' : 'node';
    openAudio(N);
  }
  /** the difficulty counts from the next try */
  private tier(s: WalkSim): void {
    const N = this.NEU, B = N.boss; N.diff?.begin?.();
    s.hard = HARD[N.diff ? N.diff.index() : 2]; s.maxHp = B?.playerHp ? B.playerHp(5) : 5; s.iframes = Math.round(B?.iframes ? B.iframes(60) : 60); s.god = !!N.cheat?.god;
  }
  leave(): void {
    if (this.sim) { this.sim.stop(); this.api?.stride(0); closeAudio(); }
    this.sim = null; this.spec = null; this.die = this.wake = this.freeze = this.acc = 0; this.ghosts.length = 0; this.lights.length = 0; this.posts.length = 0;
    this.root.removeFromParent(); this.hud.removeFromParent(); this.hzp?.release(); this.hzp = null; this.parts = null;
    for (const n of ['tele', 'haz', 'add', 'front', 'foes', 'soul']) for (const c of this.L[n].removeChildren()) c.destroy({ children: true });
    this.sprites.length = 0; this.soul = null; this.NEU.gfx?.release?.('walk');
  }
  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.live) return;
    let k = e.key; const r = this.NEU.keys?.route?.(k, {}); if (r) { if (r.swallow) return; k = r.to || k; }
    if (k === 'Shift') this.shift = down;
    if (down && !e.repeat && (k === 'x' || k === 'X') && !this.NEU.tboxOpen?.()) this.wantDash = 7;   /* held 7 ticks: an early press still counts */
  }

  /** once per engine step (1/60 s), after the hero has moved */
  tick(dt: number): void {
    const s = this.sim, a = this.api, spec = this.spec; if (!s || !spec) return;
    if (this.wake > 0) this.wake -= dt;
    if (this.die > 0) { this.die -= dt; if (this.die <= 0) this.revive(); return; }
    if (this.freeze > 0) { this.freeze--; return; }
    const p = a.player, tx = Math.floor(p.x / 16), ty = Math.floor((p.y - 1) / 16), inside = (c: Chamber) => tx >= c.rect[0] && tx <= c.rect[2] && ty >= c.rect[1] && ty <= c.rect[3];
    if (!s.ch) { const c = spec.chambers.find((q) => inside(q) && !this.done(q.id) && !(q.out && tx >= q.out[0] && tx <= q.out[2] && ty >= q.out[1] && ty <= q.out[3]));   /* from the far side, its way out is no win */ if (c) { this.tier(s); s.start(c); this.away = 0; } }
    const ch = s.ch;
    a.stride(ch && !s.won ? (this.shift ? FOCUS : RUN) * 30 : 0);
    if (ch) {
      if (this.wantDash > 0) { this.wantDash--; if (!s.won && s.F.dashCd <= 0) { const d = a.lunge(320, 7 / 60); s.dash(d[0], d[1]); this.wantDash = 0; } }
      s.tick(p.x * 2, (p.y - CHEST) * 2);
      if (s.push.x || s.push.y) a.nudge(s.push.x / 2, s.push.y / 2);
      if (s.F.dashT > 0) this.ghosts.push({ x: s.F.x, y: s.F.y, t: 12 });
      if (s.won && !this.done(ch.id)) this.clear(ch);
      if (s.dead) { this.die = FALL; this.NEU.juice?.hit?.('large'); a.stride(0); a.cine(true); this.parts?.add('shard', s.F.x, s.F.y, { n: 14, tone: 'red' }); this.NEU.save?.flag('gauntlet_deaths', (Number(this.NEU.save.flag('gauntlet_deaths')) || 0) + 1); }
      /* walked back out: it forgets you */
      this.away = inside(ch) ? 0 : this.away + 1;
      if (this.away > 40 && !s.dead) s.stop();
    }
    this.events();
    this.doors(dt);
  }
  private clear(ch: Chamber): void {
    this.NEU.save?.flag(this.NEU.gauntlet.flag(this.spec!.room, ch.id), 1); this.NEU.juice?.hit?.('medium');
    this.api.rest?.(); this.NEU.save?.capture?.();   /* leave now and you come back here, not to the front door */
    const f = (ch as any).onClear; if (f) f(this.api);
  }
  private revive(): void {
    const s = this.sim!, b = s.ch!.back; s.stop(); this.ghosts.length = 0;
    this.api.cine(false); this.api.put((b.x + 0.5) * 16, (b.y + 1) * 16 - 2, b.face); this.wake = WAKE;
    for (const e of this.api.ents()) if (e.t === 'gdoor') { e.solid = !this.free(e); e.open = e.solid ? 0 : 1; }
  }
  /** an 'out' door opens for good when its chamber is over; an 'in' door is shut only while a hold runs */
  private free(e: any): boolean { return this.done(e.ch) || (e.way === 'in' && !(this.sim!.ch && this.sim!.ch.id === e.ch && this.sim!.ch.goal === 'hold' && this.sim!.t > 14)); }
  private doors(dt: number): void {
    for (const e of this.api.ents()) if (e.t === 'gdoor') {
      const go = this.free(e), was = e.open; if (go === e.solid) this.NEU.sfx?.[go ? 'whoosh' : 'locked']?.();
      e.solid = !go; e.open = was === undefined ? (go ? 1 : 0) : Math.max(0, Math.min(1, was + (go ? dt : -dt) / 0.28));
    }
  }
  private events(): void {
    const s = this.sim!;
    for (const e of s.ev) {
      if (e.k === 'burst') this.parts?.add(e.s as any, e.x, e.y, { n: Math.round(e.n), tone: e.tone, a: e.a, spread: e.a ? 1.4 : undefined });
      else if (e.k === 'ring') this.parts?.ring(e.x, e.y, e.n, e.tone);
      else if (e.k === 'shake') this.NEU.juice?.hit?.(e.n > 0.25 ? 'small' : 'tick');
      else if (e.k === 'impact' || e.k === 'sfx') { if (e.s === 'hurt' && !s.dead) this.freeze = 5; playEv(this.NEU, { ...e, x: 640 + (e.x - s.F.x), y: 360 } as Ev, s as any); }
      else if (e.k === 'say') this.NEU.talk?.([e.s], 'draedon');
    }
    s.ev.length = 0;
  }

  /** the engine lends its lamps: bullets light the floor */
  glow(out: any[]): void {
    const s = this.sim; if (!s || !s.ch) return;
    this.lights.sort((a, b) => a.d - b.d);
    for (const l of this.lights.slice(0, 8)) out.push({ x: l.x / 2, y: l.y / 2 + CHEST, r: Math.min(90, l.r / 2), col: '#' + INK[l.tone as Tone].toString(16).padStart(6, '0'), glow: 0.05, a: Math.min(0.6, l.p * 0.5) });
  }
  over(node: Container, o: Info): void {
    const s = this.sim; if (!s) return;
    const st = this.L, S = o.S, first = !this.hzp;
    node.addChild(this.root); this.root.scale.set(S / 2); this.root.position.set(o.x, o.y);
    if (first) { this.hzp = hazardPainter(); this.parts = new Parts(st.front, st.add); this.soul = new Sprite(this.heart()); this.soul.anchor.set(0.5); this.soul.scale.set(2); st.soul.addChild(this.soul); st.front.addChild(this.hud); }
    this.lights.length = 0;
    const stage: any = { L: st, ready: true, parts: this.parts, light: (x: number, y: number, r: number, tone: Tone, p = 1) => { this.lights.push({ x, y, r, tone, p, d: Math.hypot(x - s.F.x, y - s.F.y) }); } };
    this.foes(s, stage);
    this.hzp!.draw(s as any, stage, 1 / 60);
    this.parts!.draw(1);
    /* the soul stands on the hero's chest while a chamber is live */
    const soul = this.soul!, on = !!s.ch && !s.won && !s.dead; soul.visible = on && (s.inv <= 0 || (s.inv >> 2) % 2 === 0);
    soul.position.set(Math.round(o.px) * 2, Math.round(o.py - CHEST) * 2);
    this.hud.clear();
    for (const g of this.ghosts) { g.t--; this.hud.rect(Math.round(g.x / 2) * 2 - 6, Math.round(g.y / 2) * 2 - 6, 12, 10).fill({ color: 0xE0402E, alpha: g.t > 6 ? 0.4 : 0.2 }); }
    this.ghosts = this.ghosts.filter((g) => g.t > 0);
    const px = 2, X = (v: number) => (v * S - o.x) / (S / 2), Y = (v: number) => (v * S - o.y) / (S / 2);
    if (on || s.dead) {
      for (let i = 0; i < s.maxHp; i++) for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (HEART[y][x] === '#') this.hud.rect(X(12 + i * 10) + x * px, Y(12) + y * px, px, px).fill(i < s.hp ? (y < 2 && x < 3 && y > 0 ? 0xFFB0A0 : 0xE0402E) : 0x26273C);
      const w = Math.round((1 - Math.max(0, s.F.dashCd) / 42) * 20);
      this.hud.rect(X(12), Y(22), 40, 4).fill(0x10111C).rect(X(12), Y(22), w * 2, 4).fill(w >= 20 ? 0xEDE7DE : 0x5F7188);
    }
    const black = this.die > 0 ? 1 - this.die / FALL : this.wake > 0 ? this.wake / WAKE : 0;
    if (black > 0) this.hud.rect(X(0), Y(0), o.w / (S / 2), o.h / (S / 2)).fill({ color: 0x05060B, alpha: Math.min(1, Math.ceil(black * 6) / 5) });
    st.front.addChild(this.hud);
  }
  /** the statues of the rooms that are not fighting: they stand there all the same */
  private posts: { id: string; f: Foe }[] = [];
  private standing(s: WalkSim): Foe[] {
    if (!this.posts.length) for (const c of this.spec!.chambers) for (const f of c.foes || []) if (f.post) this.posts.push({ id: c.id, f: { ...f, x: (f.x + 0.5) * 32, y: (f.y + 0.5) * 32, a: 0, st: 'idle', stT: 0, glow: 0, kick: 0, hide: false, seed: 0, o: f } as any });
    return s.foes.concat(this.posts.filter((p) => !s.ch || p.id !== s.ch.id).map((p) => p.f));
  }
  private foes(s: WalkSim, stage: any): void {
    const art = this.NEU.gauntlet.art, all = this.standing(s); this.shade.clear();
    all.forEach((f, i) => {
      let sp = this.sprites[i]; if (!sp) { sp = this.sprites[i] = new Sprite(); sp.anchor.set(0.5); sp.scale.set(2); this.L.foes.addChild(sp); }
      const a = art[f.look] || art[f.k]; sp.visible = !!a && !f.hide; if (!sp.visible) return;
      const n = a.n || 1, dir = a.turn === false ? 0 : ((Math.round(f.a / (Math.PI / 8)) % 16) + 16) % 16, fr = Math.floor(f.stT / (a.beat || 8)) % n;
      sp.texture = this.NEU.gfx.texture(`walk/${f.look}/${f.tone}/${f.st}/${dir}/${fr}`, () => this.bake(a, f, dir * Math.PI / 8, fr));
      sp.texture.source.scaleMode = 'nearest';
      const bob = f.k === 'turret' || f.k === 'prop' ? 0 : Math.round(Math.sin(s.t / 16 + f.seed) * 1.5), k = Math.round(f.kick * 3);
      sp.position.set(Math.round((f.x - Math.cos(f.a) * k * 2) / 2) * 2, Math.round((f.y - Math.sin(f.a) * k * 2) / 2 + bob) * 2);
      if (f.k !== 'turret' && f.k !== 'prop') this.shade.ellipse(f.x, f.y + 26, 18, 6).fill({ color: 0, alpha: 0.4 });
      if (f.glow > 0.05) stage.light(f.x + Math.cos(f.a) * 14, f.y + Math.sin(f.a) * 14, 60 + 70 * f.glow, f.tone, f.glow);
    });
    for (let i = all.length; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
  private bake(a: any, f: Foe, ang: number, fr: number): HTMLCanvasElement {
    const z = a.size || 40, cv = document.createElement('canvas'); cv.width = cv.height = z; const g = cv.getContext('2d')!;
    a.draw((x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x + z / 2), Math.round(y + z / 2), w, h); }, ang, f.st, fr, '#' + INK[f.tone].toString(16).padStart(6, '0'));
    return cv;
  }
  private heart(): Texture {
    const cv = document.createElement('canvas'); cv.width = cv.height = 9; const g = cv.getContext('2d')!, on = (x: number, y: number) => !!HEART[y] && HEART[y][x] === '#';
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const c = on(x, y) ? (y === 1 && x < 3 && x > 0 ? '#FFD8D0' : '#E0402E') : on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ? '#05060B' : ''; if (c) { g.fillStyle = c; g.fillRect(x + 1, y + 1, 1, 1); } }
    const t = Texture.from(cv); t.source.scaleMode = 'nearest'; return t;
  }
}
