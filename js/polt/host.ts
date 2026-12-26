/* Polterghast in the dungeon: when the fight runs, what the hero, the kit and the page give it and get back. NEU.dgnPolt is this object's surface;
   dungeon.ts (door, camera, death), dgn-foes.ts (tick, swing, draw, lights), music.ts and the studio call it. The rules live in sim.ts and flow.ts. */
import { Ctx, HARD, Sim, TUNE } from './sim.ts';
import { fight, ORDER } from './flow.ts';
import { ATTACKS, byId } from './atk/index.ts';
import { makeBot, reach } from './bot.ts';
import { pushHero, roomTo } from './hero.ts';
import { climbHost } from './climb.ts';
import { R } from './types.ts';
import { drawWorld, drawFront, drawScreen, lamps, onEvent, release, type View } from './gfx/draw.ts';

const T = 16, NAMES = ['POLTERGHAST', 'NECROGHAST', 'NECROPLASM', 'NECROPLASM'];

export function mountPolt(NEU: any): void {
  if (!NEU.plat || !NEU.dungeon || !NEU.dungeon.chamber || NEU.dgnPolt) return;
  const P = NEU.plat, CH = NEU.dungeon.chamber, OX = CH.x * T, OY = CH.y * T;
  let s: Sim | null = null, kit: any = null, state: 'idle' | 'active' = 'idle', rem = false, cap0 = 6, spawn0: any = null, from = 0, exitIn = 0, exitTimer: any = 0, freeze = 0, seed = 0, bot: ReturnType<typeof makeBot> | null = null, auto = false, lastDir = 1;
  /* the bot thinks in room px, on a kernel whose origin is the room and which holds only what stands in it and in the shaft above */
  const cel = NEU.cel, near = (e: any): boolean => { const x = e.box ? e.box.x : e.x, y = e.box ? e.box.y : e.y; return x > CH.x * 8 - 40 && x < (CH.x + CH.w) * 8 + 40 && y > CH.y * 8 - 300 && y < (CH.y + CH.h) * 8 + 40; };
  const lent: any = Object.create(null, { snapshot: { value: () => { cel.ahead.begin(cel.ents.filter(near)); return cel.ahead.save(); } }, restore: { value: (o: any) => cel.ahead.restore(o) }, done: { value: () => cel.ahead.end() },
    step: { value: (k: any) => cel.step(k) }, put: { value: (o: any) => cel.put(o) },
    player: { get: () => { const p = cel.player; return { x: p.x - CH.x * 8, y: p.y - CH.y * 8, st: p.st, dashes: p.dashes, facing: p.facing }; } } });
  const bar = { clock: 0, hudAt: 0, chip: 1, hitAt: -9 }, GZ = { x: 0, y: 0, r: 0, grazed: false };

  const flagged = (k: string): boolean => !!NEU.save?.flagged?.(k), hero = (): any => P.hero(), tier = (): number => NEU.diff?.index ? NEU.diff.index() : 2;
  const bars = (up: boolean): void => { for (const e of P.level0()?.entities || []) if (e.t === 'poltbar') e.dead = !up; };
  const botOn = (): boolean => auto || NEU.boss?.tier === 'bot';
  const log = (k: string, m: string): void => { NEU.debugger?.log?.(k, m); };

  function build(ph: number): void {
    const hp = NEU.boss?.hp ? NEU.boss.hp(TUNE.hp) : TUNE.hp;
    s = new Sim({ seed: seed || (Date.now() & 0xffff) + 1, hard: HARD[tier()] ?? 0.46, hp }); from = ph; freeze = 0; exitIn = 0;
    s.spawn(fight(new Ctx(s), ph), 'flow'); bot = makeBot(lent, 'good', 1, 4);
    if (kit) kit.hp = hero().hp;
  }
  /** the hero is past the threshold with the gate open: shut it, take the tier, wake him. Once */
  function engage(again?: boolean): boolean {
    const L = P.level0(), h = hero();
    if (state !== 'idle' || !L || L.id !== 'dgn' || P.replaying()) return false;
    NEU.boss?.open?.('plat');
    state = 'active'; rem = !!again || flagged('polt_dead'); cap0 = L.hp; spawn0 = L.spawn;
    NEU.dungeon.mapOpen = false; NEU.dungeon.gate.seal(); bars(true);
    L.hp = NEU.boss?.playerHp ? NEU.boss.playerHp(6) : 6; h.hp = L.hp; L.spawn = { x: CH.x + CH.spawn.x, y: CH.y + CH.spawn.y };
    kit = NEU.dgnFoes?.kit ? NEU.dgnFoes.kit() : null; if (kit) kit.maxHp = L.hp; L.kit = kit;
    build(0); P.snap(); log('dgnPolt.open', 'phase=1');
    return true;
  }
  function watch(): void {
    const h = hero(), G = NEU.dungeon.gate, L = P.level0();
    if (!L || L.id !== 'dgn' || G.state() !== 'open' || h.dead > 0 || flagged('polt_dead')) return;
    if (h.x >= CH.inner * T && h.y >= CH.y * T) engage(false);
  }
  /** a death: plat has put the hero back with full hearts. Medium and below keep the phase; above, he starts over */
  function retry(): void {
    if (state !== 'active' || !s || s.over) return;
    const st = s.stretch, past = s.past, ph = s.phase === 3 ? 3 : tier() <= 2 ? s.phase : 0, L = P.level0(); build(ph); s!.stretch = ph === 3 ? st : 0; s!.past = ph === 3 && past; bars(true);   /* the climb is never lost: he comes back to its last checkpoint */
    if (kit) { kit.maxHp = L.hp; kit.hp = hero().hp; }
  }
  /** leave it: shots, music, the delayed exit and the borrowed spawn and hearts all go back */
  function abort(): void {
    const L = P.level0(), h = hero();
    if (exitTimer) { clearTimeout(exitTimer); exitTimer = 0; }
    if (state === 'active') {
      log('dgnPolt.close', ''); NEU.music?.bossPhase?.('polt', -1); bars(false); if (s?.lock) P.setHold?.(false);   /* left in the middle of one of his scenes */
      if (L && L.id === 'dgn') { L.hp = cap0; L.spawn = spawn0 || L.spawn; delete L.kit; if (h && h.hp > L.hp) h.hp = L.hp; }
    }
    s = null; kit = null; state = 'idle'; exitIn = 0; release(NEU);
  }
  function won(): void {
    if (!rem) NEU.polt?.finish?.();   /* the one place that records the kill; a rematch pays nothing twice */
    NEU.music?.bossPhase?.('polt', -1); exitIn = 210;
  }
  function events(q: Sim): void {
    const h = hero();
    for (const e of q.ev) {
      if (e.k === 'music') { if (e.s !== 'won') NEU.music?.bossPhase?.('polt', Math.min(3, e.n + 1)); }
      else if (e.k === 'title') NEU.poltFx?.card?.(NAMES[e.n]);
      else if (e.k === 'cue' && e.s === 'heart') { P.heal(e.n); if (kit) kit.hp = h.hp; }
      else if (e.k === 'shake') NEU.juice?.hit?.(e.n > 0.7 ? 'large' : e.n > 0.35 ? 'medium' : 'small');
      else if (e.k === 'impact') {
        if (e.s === 'cut' || e.s === 'bat') { freeze = 4; NEU.juice?.hit?.('medium', { colour: '#FFD36A' }); } else if (e.s === 'fall' || e.s === 'boom') { freeze = 8; NEU.juice?.hit?.('large', { colour: '#FFD36A' }); } else if (e.s === 'hit') bar.hitAt = bar.clock;
      }
      onEvent(NEU, e);
    }
    q.ev.length = 0;
  }
  /** once per fixed step, after the hero moved. true = the fight owns this tick (the foes sleep) */
  function step(dt: number): boolean {
    if (P.replaying()) return false;
    if (state === 'idle') { watch(); if ((state as string) !== 'active') return false; }
    bar.clock += dt; NEU.poltFx?.step?.(1 / 60);
    const q = s, h = hero(); if (!q) return true;
    if (exitIn > 0) { if (--exitIn === 0 && !exitTimer) exitTimer = setTimeout(() => { exitTimer = 0; NEU.dungeon.toSurface?.({ won: true }); }, 0); }
    if (freeze > 0) { freeze--; return true; }
    if (h.dead > 0) return true;
    q.tick({ x: h.x - OX, y: h.y - 10 - OY, vx: h.vx / 60, vy: h.vy / 60, ground: !!h.onGround, inv: Math.round(h.inv * 60) });
    if (q.hit) {
      q.hit = 0; lastDir = q.hitDir;
      if (h.inv <= 0) { if (kit) kit.hit(1); else P.hurt(1, lastDir); const f = NEU.boss?.iframes ? NEU.boss.iframes(1) : 1; h.inv = Math.max(h.inv, TUNE.hurtInv / 60 * f); }
    }
    if (h.dead <= 0) {
      if (P.celOn()) { roomTo(cel, q, CH.x * 8, CH.y * 8); const l = q.lift; if (q.push.x || q.push.y) { h.vx += q.push.x; h.vy += q.push.y; } if (l) h.vy = -l; if (q.dash && h.dashes < 1) h.dashes = 1; q.lift = 0; q.dash = false; }
      if (kit) for (const z of q.hz) if (z.k === 'orb' && z.t >= z.warn && z.t < z.warn + z.on) { GZ.x = z.x + OX; GZ.y = z.y + OY; GZ.r = z.r; GZ.grazed = !!(z as any).grazed; kit.graze(GZ); (z as any).grazed = GZ.grazed; }
    }
    climbHost(q, P.level0(), h, OX, OY, () => P.snap(), cel);
    if (P.setHold && P.holding() !== q.lock) P.setHold(q.lock);
    events(q);
    if (q.over && !exitIn && !exitTimer) won();
    return true;
  }
  const local = (b: number[]): [number, number, number, number] => [b[0] - OX, b[1] - OY, b[2] - OX, b[3] - OY];
  /** the hero's swing, world px. He fell short of a real box before: reach() is the one the bots use too */
  function axe(h: any, down: boolean, charged: boolean): number { return s && !s.over ? s.axe(...local(reach(h.x, h.y, h.face, down, charged)), charged, down) : 0; }
  /** kit spells and soul shots. In the choir they find nobody: a homing shot would name the true one */
  function targets(): any[] { const q = s; if (!q || q.over || q.b.soft <= 0 || q.b.alpha < 0.5 || q.ghosts.length) return []; return [{ x: q.b.x + OX, y: q.b.y + OY, w: 44, h: 64, r: 26, hp: q.b.hp, d: { hp: 1 }, boss: 1 }]; }
  function damage(_t: any, _n: number, kind: string): void { if (s && kind !== 'melee' && s.b.soft > 0) s.hurtBoss(TUNE.body * s.b.soft); }
  /** the Bot tier plays for the hero until a real key is held */
  function assist(keys: any): any {
    if (!s || !botOn() || P.replaying() || hero().dead > 0 || s.over || !P.celOn()) return null;
    for (const k in keys) if (keys[k]) return null;
    const m = bot!.move(s), k = m.keys; return { left: !!k.L, right: !!k.R, up: !!k.U, down: !!k.D || m.down, jump: !!k.J, dash: !!k.X, grab: !!k.G, melee: auto && m.swing };
  }
  const view = (): View => ({ NEU, s: s!, ox: OX, oy: OY, bar, names: NAMES, tier: tier(), reduced: P.reduced() });

  NEU.dgnPolt = {
    on: () => state === 'active', step, engage, retry, abort, axe, targets, damage, assist,
    rematch: () => state === 'idle' && flagged('polt_dead') ? engage(true) : false,
    frame: () => state === 'active' && s ? { x: OX, y: OY + s.camY, w: R.w, h: 360 } : null,
    lastDir: () => lastDir, reset: () => build(0), seed: (n: number) => { seed = n > 1 ? n : 0; },
    hudWorld: (c: any, cx: number, cy: number) => { if (s) drawWorld(c, cx, cy, view()); }, /* attacks, hero, effects, then the name card and the boss bar, all over the light */ hudFront: (c: any, cx: number, cy: number) => { if (s) { c.save(); c.translate(-cx, -cy); drawFront(c, view()); c.restore(); drawScreen(c, view()); } },
    lights: (list: number[]) => { if (s) lamps(list, view()); },
    /** test and capture hook: the real keyed entry (stand at the bone door, strike it, walk in) through the plat step */
    begin(ph = 0): boolean {
      if (state === 'active') abort(); if (!P.running() || P.levelId() !== 'dgn') P.open('d10');
      const d = P.level0().entities.find((e: any) => e.t === 'bossdoor'), G = NEU.dungeon.gate; if (!d || !G) return false;
      const h = hero(); h.x = (d.x - 0.4) * T; h.y = (d.y + 1) * T; h.vx = h.vy = 0; P.snap();
      for (let n = 0; n < 60 && G.state() !== 'closed' && G.state() !== 'open'; n++) P.step(1 / 60, {});   /* the panel may still be falling from the last time */
      if (G.state() === 'closed') P.step(1 / 60, { melee: true });
      for (let n = 0; state !== 'active' && n < 600; n++) P.step(1 / 60, G.state() === 'open' ? { right: true } : {});
      if (state === 'active' && ph) build(ph); return state === 'active';
    },
    set: (id: string) => { const a = byId(id); if (!s || !a) return false; s.kill('atk'); s.clear(); s.next = a; return true; },
    hit: (n: number) => { if (s) s.hurtBoss(n); }, get sim() { return s; }, get boss() { return s && s.b; }, get shots() { return s ? s.hz : []; }, get attacks() { return ATTACKS.map((a) => a.id); }, get phase() { return s ? Math.min(2, s.phase) : -1; }, get names() { return NAMES.slice(0, 3); },
    get autoplay() { return auto; }, set autoplay(v: boolean) { auto = !!v; }, chamber: CH, tune: TUNE
  };
  if (NEU.tune) { NEU.tune.table('boss.plat', TUNE); NEU.tune.table('boss.plat.cycles', ORDER); NEU.tune.table('boss.plat.attacks', Object.fromEntries(ATTACKS.map((a) => [a.id, { get rest() { return a.rest ?? TUNE.rest; }, set rest(v) { a.rest = v; } }]))); }
  if (NEU.boss?.dev) NEU.boss.dev.plat = {
    now: () => { const on = state === 'active' && !!s, h = on && hero(), L = on && P.level0(); return { on, attack: on && s!.cur ? s!.cur.id : '', phase: on ? s!.phase : 0, hp: on ? s!.b.hp : 0, max: on ? s!.b.max : 1, hearts: h ? h.hp : 0, maxHearts: L ? L.hp : 0 }; },
    force: (id: string) => NEU.dgnPolt.set(id), phases: ['first', 'flooded', 'red', 'the climb'],
    phase: (i: number) => build(Math.min(3, i)), hp: (f: number) => { if (s) s.b.hp = Math.max(1, s.b.max * f); }, hearts: (n: number) => { hero().hp = n; if (kit) kit.hp = n; },
    tables: ['boss.plat.attacks'], order: { 'phase 1': 'boss.plat.cycles.phase1', 'phase 2': 'boss.plat.cycles.phase2', 'phase 3': 'boss.plat.cycles.phase3' }, extra: { 'his health': 'boss.plat.hp', 'ticks he lies open': 'boss.plat.fall' }, stats: ['bossHp', 'hearts', 'iframes']
  };
}
