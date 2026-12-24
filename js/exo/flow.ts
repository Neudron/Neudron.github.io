/* The whole fight as one readable script. Shape: Wrath of the Machines' ExoMechFightStateManager.
   A alone to 70% / the other two until one is at 70% / all three until one is at 40% / that one, alone, to death /
   the two left until one is at 40% / it, to death / the last one, berserk. Acts are 30-60 s; a gate ends an act mid-attack. */
import type { Attack, MechId, Script, TeamId } from './types.ts';
import { Ctx, Sim, TEAM } from './sim.ts';
import { ATTACKS, pool } from './atk/index.ts';

export const ORDER: TeamId[] = ['thanatos', 'ares', 'twins'];
/** the share of health at which an act ends (the other acts end in a death) */
export const GATES = { act1: 0.7, act2: 0.7, act3: 0.4, act5: 0.4 };
export interface Save { act: number; hp: Record<string, number>; dead: string[]; first: TeamId; focus: string[]; hearts: number; }

/** Entrances, exits, deaths and interludes: lane F4 fills cut.ts and replaces these stand-ins through CUTS. */
export interface Cuts {
  enter(c: Ctx, t: TeamId, act: number): Script; leave(c: Ctx, t: TeamId): Script; die(c: Ctx, t: TeamId): Script;
  before(c: Ctx, act: number, teams: TeamId[]): Script; win(c: Ctx): Script;
}

const ids = (t: TeamId[]): MechId[] => t.flatMap((x) => TEAM[x]);

/** Telegraph, run, clear, breathe. Returns early when stop() turns true. */
export function* play(c: Ctx, a: Attack, stop: () => boolean = () => false): Script {
  const s = c.s;
  s.cur = a; s.tone = a.tone;
  s.emit('cue', { s: a.cue, tone: a.tone, t: 48 });
  const x = new Ctx(s); x.own = a.who[0]; x.tone = a.tone;
  const th = s.spawn(a.run(x));
  while (!th.done && !stop()) yield;
  s.kill('atk'); s.clear();
  if (stop()) { s.cur = null; return; }
  s.phase = 'rest';
  x.frame({});
  for (let i = 0; i < (a.rest ?? 90) && !stop() && !s.next; i++) yield;
  s.phase = 'fight'; s.cur = null; c.vents(0);
}

/** Attacks in a shuffled bag: none twice in a row, all seen before one comes back. */
export function* fightOn(c: Ctx, teams: TeamId[], stop: () => boolean, kill = false): Script {
  const ok = pool(ids(teams)).filter((a) => (a.lv || 0) <= c.lv), all = ok.filter((a) => !a.sig), sig = kill ? ok.filter((a) => a.sig) : [];
  /* the last one left plays its berserk signature first, then one after every other attack */
  const mad = kill && c.lv >= 2; if (mad) sig.sort((a, b) => (b.lv || 0) - (a.lv || 0));
  let bag: Attack[] = [], last = '', n = 0;
  while (!stop()) {
    if (!all.length) { yield 30; if (!ATTACKS.length) return; c.s.hurtTeam(c.m(ids(teams)[0]), 60); continue; }
    if (c.s.next) { const a = c.s.next; c.s.next = null; last = a.id; yield* play(c, a, stop); continue; }
    if (mad && sig.length && n++ % 2 === 0) { const a = sig[(n >> 1) % sig.length]; last = a.id; yield* play(c, a, stop); continue; }
    if (!mad && n++ === 1 && sig.length) { bag = bag.concat(sig.slice(1)); all.push(...sig); last = sig[0].id; yield* play(c, sig[0], stop); continue; }
    if (!bag.length) { bag = c.r.shuffle(all); if (bag.length > 1 && bag[0].id === last) bag.push(bag.shift()!); }
    const a = bag.shift()!; last = a.id;
    yield* play(c, a, stop);
  }
}

/** straight into an act without a save (dev menu, &act=): the state a real fight has there */
export function jump(s: Sim, first: TeamId, act: number): Partial<Save> {
  const [a, b] = ORDER.filter((x) => x !== first), hp = (t: TeamId, k: number) => { o[t] = s.teams[t].max * k; }, o: Record<string, number> = {};
  if (act >= 2) hp(first, 0.7);
  if (act >= 3) { hp(a, 0.7); hp(b, 0.8); }
  if (act >= 4) { hp(first, 0.55); hp(a, 0.4); hp(b, 0.6); }
  if (act >= 6) { hp(first, 0.45); hp(b, 0.4); }
  return { act, first, hp: o, focus: [a, b], dead: act >= 7 ? [a, b] : act >= 5 ? [a] : [] };
}

export function* fight(s: Sim, cuts: Cuts, from: Partial<Save> = {}, onSave: (v: Save) => void = () => {}): Script {
  if (from.act && !from.hp) from = jump(s, from.first || 'thanatos', from.act);
  const c = new Ctx(s, 'flow'), T = s.teams, first = from.first || 'thanatos', focus = (from.focus || []).slice();
  const rest = ORDER.filter((x) => x !== first), left = () => ORDER.filter((x) => !T[x].dead), low = (l: TeamId[]) => l.reduce((a, b) => T[b].hp / T[b].max < T[a].hp / T[a].max ? b : a);
  for (const t of ORDER) { if (from.hp && from.hp[t] != null) T[t].hp = from.hp[t]; if ((from.dead || []).includes(t)) { T[t].dead = true; T[t].hp = 0; } }

  function* act(n: number, teams: TeamId[], gate: number, lv: number): Script {
    s.act = n; s.lv = lv; s.phase = 'intro';
    onSave({ act: n, hp: Object.fromEntries(ORDER.map((t) => [t, T[t].hp])), dead: ORDER.filter((t) => T[t].dead), first, focus: focus.slice(), hearts: s.hp });
    for (const t of ORDER) s.floor[t] = T[t].max * gate;
    s.emit('music', { s: 'act', n }); s.mood = n / 7;
    yield* cuts.before(c, n, teams);
    for (const t of teams) { for (const i of TEAM[t]) { s.mechs[i].alive = true; s.mechs[i].on = true; } yield* cuts.enter(c, t, n); }
    s.phase = 'fight';
    const hit = () => teams.some((t) => T[t].hp <= s.floor[t] + 0.01);
    yield* fightOn(c, teams, hit, gate <= 0);
    s.phase = 'outro'; s.clear(); c.frame({});
    if (gate <= 0) for (const t of teams) { T[t].dead = true; yield* cuts.die(c, t); for (const i of TEAM[t]) { s.mechs[i].alive = s.mechs[i].on = false; } }
    else for (const t of teams) yield* cuts.leave(c, t);
  }

  const a0 = from.act || 1;
  if (a0 <= 1) yield* act(1, [first], GATES.act1, 0);
  if (a0 <= 2) yield* act(2, rest, GATES.act2, 0);
  if (a0 <= 3) { yield* act(3, ORDER, GATES.act3, 1); focus[0] = low(ORDER); }
  if (a0 <= 4) yield* act(4, [focus[0] as TeamId], 0, 1);
  if (a0 <= 5) { yield* act(5, left(), GATES.act5, 1); focus[1] = low(left()); }
  if (a0 <= 6) yield* act(6, [focus[1] as TeamId], 0, 1);
  if (a0 <= 7) yield* act(7, left(), 0, 2);
  yield* cuts.win(c);
  s.won = true;
}

/** Stand-ins: enough to play every act before the cutscene lane lands. */
export const PLAIN: Cuts = {
  *enter(c, t) {
    for (const id of TEAM[t]) { const m = c.m(id); m.tz = m.z = 0; m.alpha = 1; c.put(m, id === 'artemis' ? 260 : id === 'apollo' ? 1020 : 640, -300, Math.PI / 2); }
    yield* c.over(50, () => { for (const id of TEAM[t]) { const m = c.m(id); c.near(m, id === 'artemis' ? 260 : id === 'apollo' ? 1020 : 640, 110, 0.08); if (id === 'ares') m.a = 0; } });
  },
  *leave(c, t) { for (const id of TEAM[t]) { const m = c.m(id); m.tz = 5; m.touch = m.touch && id === 'thanatos'; c.stop(m, 0); } yield 30; },
  *die(c, t) { for (const id of TEAM[t]) c.burst(c.m(id).x, c.m(id).y, 60, 'boom'); c.flash(1); c.shake(1); yield 90; },
  *before() { yield 20; },
  *win() { yield 60; }
};
