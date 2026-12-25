/* The fight on the page: keys, the clock, saves, music, the pause panel. js/act4/boss-exo.ts is the classic-script door to it.
   Dev links: /?dev=reset%20exo&exo=thanatos.charge&lv=1&seed=2&hard=.33&bot=1&god=1 loops one attack;
              &exo=fight:ares&act=4 plays the fight from an act. */
import { Graphics, type Application } from 'pixi.js';
import type { Input, TeamId } from './types.ts';
import { Ctx, NAME, Sim, TEAM } from './sim.ts';
import { fight, ORDER, play, type Save } from './flow.ts';
import { fightDraedon, newEnd, seat, type End } from './draedon.ts';
import { ATTACKS, byId } from './atk/index.ts';
import { CUTS } from './cut.ts';
import { makeBot, press } from './bot.ts';
import { Stage } from './gfx/stage.ts';
import { paintHud } from './gfx/hud.ts';
import { paintSelect } from './gfx/select.ts';
import { loaded, warmSheets } from './rig/atlas.ts';
import { closeAudio, openAudio, playEv } from './audio.ts';

export type Kind = 'exo' | 'draedon';
const HARDNESS = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1];

export class Host {
  NEU: any; app: Application; kind: Kind = 'exo';
  mode: 'off' | 'select' | 'fight' | 'dead' | 'won' = 'off';
  /** who was picked first */ first: TeamId = 'thanatos';
  sel = 0; practice = false; paused = false; god = false; tries = 0; clock = 0;
  sim: Sim | null = null; stage: Stage | null = null; save: Save | null = null;
  /** Draedon's ending, live */ end: End | null = null;
  private boom = 0;
  /** the page's own canvas, kept from before the renderer takes its place (and its id) */ private cv: any = null;
  /** tiered mercy frames, set by Draedon's door */ iframes?: number;
  held: any = {}; bot: ReturnType<typeof makeBot> | null = null;
  private acc = 0; private freeze = 0; private z = false; private wait = 0; private q = new URLSearchParams(location.search);
  onWin: () => void = () => {}; onClose: () => void = () => {}; onDeath: () => void = () => {};
  constructor(app: Application, NEU: any) { this.app = app; this.NEU = NEU; }

  open(kind: Kind, practice: boolean): void {
    this.kind = kind; this.practice = practice; this.mode = 'select'; this.held = {}; this.save = null; this.tries = 0; this.clock = 0;
    openAudio(this.NEU); this.cv = document.getElementById(kind + 'Canvas');
    this.stage = new Stage(this.app); this.NEU.gfx.root(kind).addChild(this.stage.root); this.layout();
    const q = this.q.get('exo'); if (this.q.get('bot')) this.bot = makeBot(); if (this.q.get('god')) this.god = true;
    /* Draedon has no pick: he is already there */
    if (q || kind === 'draedon') this.start((q?.startsWith('fight:') ? q.slice(6) : 'thanatos') as TeamId);
  }
  close(): void { this.mode = 'off'; this.sim = null; this.stage?.release(); this.stage = null; this.NEU.gfx.release(this.kind); closeAudio(); this.onClose(); }
  layout(): void {
    const cv = this.cv, w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px';
    this.stage?.size(cv.width, cv.height, dpr);
  }
  start(first: TeamId, from: Partial<Save> = {}): void {
    const N = this.NEU, B = N.boss, q = this.q.get('exo') || '', one = byId(q);
    const s = this.sim = new Sim(N, { hearts: B.playerHp(6), seed: Number(this.q.get('seed')) || (Date.now() & 0xffff), hard: this.q.has('hard') ? Number(this.q.get('hard')) : HARDNESS[N.diff ? N.diff.index?.() ?? 2 : 2],
      bossHp: B.mul ? B.mul('bossHp') : 1, healCd: B.healCd(30), noHeal: !B.heals(), god: this.god, dmg: (n) => B.hit(n), iframes: this.iframes });
    this.first = first; this.mode = 'fight'; this.freeze = this.acc = 0; this.z = false;
    this.boom = 0;
    const end = this.end = this.kind === 'draedon' ? newEnd(!!N.juice?.reduced, !!(N.juice?.reduced || N.juice?.flashCalm)) : null;
    if (one) {
      s.lv = Number(this.q.get('lv')) || 0;
      s.spawn((function* () {
        const c = new Ctx(s, 'flow');
        for (const t of ORDER) if (TEAM[t].some((x) => one.who.includes(x))) { for (const x of TEAM[t]) s.mechs[x].on = s.mechs[x].alive = true; yield* CUTS.enter(c, t, 1); }
        if (one.who.includes('draedon')) seat(c);
        for (;;) { s.phase = 'fight'; yield* play(c, one); for (const t of [...ORDER, 'draedon' as const]) s.teams[t].hp = s.teams[t].max; }
      })(), 'flow');
      return;
    }
    if (end) { s.spawn(fightDraedon(s, end, { act: Number(this.q.get('act')) || 1, ...from }, (v) => { this.save = v; }), 'flow'); return; }
    if (this.q.get('act') && !from.act) from = { act: Number(this.q.get('act')) };
    s.spawn(fight(s, CUTS, { ...from, first }, (v) => { this.save = v; }), 'flow');
  }
  /** back to the last act, hearts full */
  retry(): void { this.tries++; const v = this.save; this.start(v ? v.first : ORDER[this.sel], v || {}); }

  step(dt: number): void {
    const s = this.sim, st = this.stage; if (!st || this.mode === 'off') return;
    this.clock += dt; warmSheets(this.NEU.gfx.renderer);
    if (this.mode === 'fight' && s && !this.paused && (s.t > 0 || loaded() || this.clock > 5)) {   /* it does not start with half its sheets; once it runs, nothing stops it */
      this.acc = Math.min(0.1, this.acc + dt * (s.kit.slow || 1));
      while (this.acc >= 1 / 60) {
        this.acc -= 1 / 60;
        if (this.freeze > 0) { this.freeze--; continue; }
        let inp: Input = { ...this.held };
        if (this.bot) { const o = this.bot(s); press(s, this.z, o.z); this.z = o.z; inp = o; }
        s.tick(inp); this.held.dash = false;
        for (const e of s.ev) { if (e.k === 'hitstop' && !this.NEU.juice?.noHitstop) this.freeze = Math.max(this.freeze, e.n); playEv(this.NEU, e, s); }
        if (s.dead) { this.mode = 'dead'; this.wait = 1.9; this.onDeath(); break; }
        if (s.won) { this.mode = 'won'; this.wait = 1.2; break; }
      }
    } else if (this.mode === 'dead') { if ((this.wait -= dt) <= 0) this.retry(); }
    else if (this.mode === 'won') { if ((this.wait -= dt) <= 0) { this.onWin(); return; } }
    this.draw(dt);
  }
  draw(dt: number): void {
    const st = this.stage!, s = this.sim;
    if (s && this.mode !== 'select') { st.draw(s, dt); if (this.end && this.end.mode !== 'fight') this.body(st, this.end.bodyY); st.present(); paintHud(this, st, s, dt); }
    else { st.present(); paintSelect(this, st, dt); }
    this.NEU.gfx.present(this.kind, this.cv);
  }
  /** your own body on the floor of the box, waiting for the soul to fall back into it */
  private body(st: Stage, y: number): void {
    const g = new Graphics(), x = 640;
    g.rect(x - 34, y + 6, 70, 12).fill('#05060B').rect(x - 30, y + 2, 44, 12).fill('#2C2358').rect(x - 30, y + 2, 44, 2).fill('#5B46A8')
      .rect(x + 14, y + 2, 20, 10).fill('#10111C').rect(x - 44, y, 14, 14).fill('#C3D0DB').rect(x - 46, y - 2, 16, 6).fill('#3A2A22');
    st.L.kit.addChild(g);   /* the kit layer is emptied every frame */
    /* the warhead's bloom on the falling soul */
    if (this.end!.mode === 'fall') this.NEU.fxBurstPixi?.(st.L.kit, 'fxGigBoomO', x, this.end!.soulY, Math.min(1, this.boom++ / 40), 1.8);
  }
  key(k: string, down: boolean, repeat = false): void {
    const s = this.sim, l = k.length === 1 ? k.toLowerCase() : k;
    if (this.mode === 'select') {
      if (!down || repeat || this.clock < 0.2) return;
      if (l === '1' || l === '2' || l === '3') { this.sel = Number(l) - 1; this.start(ORDER[this.sel]); }
      else if (l === 'ArrowLeft' || l === 'a') this.sel = (this.sel + 2) % 3;
      else if (l === 'ArrowRight' || l === 'd') this.sel = (this.sel + 1) % 3;
      else if (l === 'Enter' || l === 'z') this.start(ORDER[this.sel]);
      return;
    }
    /* his countdown: C is the SOUL SHIELD itself, one press, and nothing opens the strip */
    if (this.end && this.mode === 'fight' && s?.act === 3 && (l === 'c' || l === 'z')) {
      if (l === 'c' && down && !repeat && this.end.mode === 'nuke') this.end.shield = true;
      return;
    }
    /* an open C strip owns every press, arrows and W S included */
    if (down && s && this.mode === 'fight' && s.kit.stripOpen) { s.kit.keydown(l); return; }
    const dir = l === 'ArrowLeft' || l === 'a' ? 'left' : l === 'ArrowRight' || l === 'd' ? 'right' : l === 'ArrowUp' || l === 'w' ? 'up' : l === 'ArrowDown' || l === 's' ? 'down' : l === 'Shift' ? 'focus' : '';
    if (dir) { this.held[dir] = down; return; }
    if (!s || this.mode !== 'fight') return;
    if (l === 'x') { if (down && !repeat) this.held.dash = true; }
    else if (l === 'z' || l === 'c') { if (down) { if (!repeat || l === 'z') s.kit.keydown(l); } else s.kit.keyup(l); }
  }
  attacks() { return ATTACKS.map((a) => ({ id: a.id, name: a.name })); }
  name(): string { const s = this.sim; return s ? ORDER.filter((t) => TEAM[t].some((m) => s.mechs[m].on)).map((t) => NAME[t]).join(' + ') : ''; }
}
