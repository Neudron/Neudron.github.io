/* What the developer menu holds of this fight (js/studio/boss.ts, NEU.boss.dev.exo): jump to an act, force an attack, change its numbers. */
import type { Attack, TeamId } from './types.ts';
import type { Host } from './host.ts';
import { TEAM } from './sim.ts';
import { GATES, ORDER } from './flow.ts';
import { ATTACKS } from './atk/index.ts';
import { DRAEDON } from './atk/draedon.ts';
import { key as drKey, ORDERS } from './draedon.ts';

const key = (a: Attack): string => a.id.replace('.', '_');
const group = (a: Attack): string => ORDER.find((t) => a.who.every((w) => TEAM[t].includes(w))) || 'combos';
/** the numbers of one attack, live: `rest` = the punish window in ticks, `from` = the first pressure it appears at */
const knobs = (a: Attack) => ({ get rest() { return a.rest ?? 90; }, set rest(v) { a.rest = v; }, get from() { return a.lv ?? 0; }, set from(v) { a.lv = v; } });

export function registerDev(NEU: any, host: () => Host, drHost: () => Host): void {
  if (!NEU.boss?.dev || !NEU.tune) return;
  registerDraedon(NEU, drHost);
  const groups = [...ORDER, 'combos'];
  for (const g of groups) NEU.tune.table('boss.exo.' + g, Object.fromEntries(ATTACKS.filter((a) => a.who[0] !== 'draedon' && group(a) === g).map((a) => [key(a), knobs(a)])));
  NEU.tune.table('boss.exo.gates', GATES);
  const mine = () => { const h = host(); return h.kind === 'exo' && h.mode !== 'off' ? h : null; };
  const on = (h: Host): TeamId[] => ORDER.filter((t) => TEAM[t].some((m) => h.sim!.mechs[m].on));
  const at = (first: TeamId, act: number, h: Host) => h.start(first, { act });
  NEU.boss.dev.exo = {
    now() {
      const h = mine(), s = h && h.sim; if (!h || !s) return { on: !!h, attack: '', phase: 0, hp: 0, max: 1, hearts: 6, maxHearts: 6 };
      const t = on(h); return { on: true, attack: s.cur ? key(s.cur) : '', phase: Math.max(0, s.act - 1), hp: t.reduce((n, x) => n + s.teams[x].hp, 0), max: t.reduce((n, x) => n + s.teams[x].max, 0) || 1, hearts: s.hp, maxHearts: s.maxHp };
    },
    force(n: string) {
      const h = mine(), a = ATTACKS.find((x) => key(x) === n); if (!h || !a) return false;
      const teams = ORDER.filter((t) => TEAM[t].some((m) => a.who.includes(m))), live = h.sim && h.mode === 'fight' ? on(h) : [];
      if (live.join() !== teams.join()) at(teams.length === 2 ? ORDER.find((t) => !teams.includes(t))! : teams[0], teams.length, h);
      h.sim!.next = a; if (h.sim!.phase === 'fight') h.sim!.kill('atk');
      return true;
    },
    phases: ['the first alone', 'the other two', 'all three', 'the wounded one', 'the two left', 'one of them', 'the last, berserk'],
    phase(i: number) { const h = mine(); if (h) at(h.sim ? h.first : 'thanatos', i + 1, h); },
    hp(f: number) { const h = mine(), s = h && h.sim; if (s) for (const t of on(h!)) s.teams[t].hp = Math.max(s.floor[t] || 0, s.teams[t].max * f); },
    hearts(n: number) { const s = mine()?.sim; if (s) { s.hp = Math.min(n, 30); s.maxHp = Math.max(s.maxHp, s.hp); s.kit.maxHp = s.maxHp; s.kit.hp = s.hp; } },
    lead: { get: () => mine()?.first || 'thanatos', set: (t: TeamId) => { const h = mine(); if (h) h.start(t); }, names: { thanatos: 'Thanatos', ares: 'Ares', twins: 'Artemis and Apollo' } },
    tables: groups.map((g) => 'boss.exo.' + g), order: null, extra: { 'An act ends when health is down to': 'boss.exo.gates' }, stats: ['bossHp', 'dmg', 'hearts', 'healCd']
  };
  NEU.studio?.reapply?.();   /* this module loads after the menu: its saved changes to these tables were waiting */
}

function registerDraedon(NEU: any, host: () => Host): void {
  NEU.tune.table('boss.draedon.attacks', Object.fromEntries(DRAEDON.map((a) => [drKey(a), knobs(a)])));
  NEU.tune.table('boss.draedon.order', { get first() { return ORDERS.first; }, set first(v) { ORDERS.first = v; }, get second() { return ORDERS.second; }, set second(v) { ORDERS.second = v; } });
  const mine = () => { const h = host(); return h.kind === 'draedon' && h.mode !== 'off' ? h : null; };
  const at = (h: Host, act: number) => h.start('thanatos', { act });
  NEU.boss.dev.draedon = {
    now() {
      const h = mine(), s = h && h.sim; if (!h || !s) return { on: !!h, attack: '', phase: 0, hp: 0, max: 100, hearts: 6, maxHearts: 6 };
      const T = s.teams.draedon, ending = h.end && h.end.mode !== 'fight';
      return { on: true, attack: s.cur ? drKey(s.cur) : '', phase: ending ? 3 : s.cur?.id === 'draedon.laser' ? 2 : s.act >= 2 ? 1 : 0, hp: T.hp, max: T.max, hearts: s.hp, maxHearts: s.maxHp };
    },
    force(n: string) {
      const h = mine(), a = DRAEDON.find((x) => drKey(x) === n); if (!h || !a) return false;
      if (h.mode !== 'fight' || (h.end && h.end.mode !== 'fight')) at(h, 1);
      h.sim!.next = a; h.sim!.kill('atk');
      return true;
    },
    phases: ['first', 'below half', 'the laser', 'the countdown'],
    phase(i: number) { const h = mine(); if (!h) return; at(h, i === 0 ? 1 : i === 3 ? 3 : 2); if (i === 2) h.sim!.next = DRAEDON.find((a) => a.id === 'draedon.laser')!; },
    hp(f: number) { const s = mine()?.sim; if (s) { const T = s.teams.draedon; T.hp = Math.max(s.floor.draedon || 0, T.max * f); } },
    hearts(n: number) { const s = mine()?.sim; if (s) { s.hp = Math.min(n, 30); s.maxHp = Math.max(s.maxHp, s.hp); s.kit.maxHp = s.maxHp; s.kit.hp = s.hp; } },
    tables: ['boss.draedon.attacks'], order: { 'first half': 'boss.draedon.order.first', 'second half': 'boss.draedon.order.second' },
    stats: ['bossHp', 'dmg', 'hearts', 'healCd']
  };
}
