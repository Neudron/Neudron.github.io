/* The shop with no menu: three rows (him, his wares on the cloth, your things) and a cursor. Prices, buying, selling and equip rules
   are NEU.shopkit's alone; drawing is index.ts's. */
import { any, hush, line, poor } from './voice.ts';

export type Row = 'him' | 'wares' | 'mine';
export interface Thing { id: string; price: number; n: number; worn: boolean }
export type Deal = 'bought' | 'sold' | 'refused' | null;

/** food first, then by the order his lines are written */
const ORDER = ['bread', 'tea', 'elixir', 'wisp', 'needles', 'bolt', 'knuckle', 'scythe', 'lance', 'nova', 'mend'];
const PITCH = 42;
/** where thing i of n lies on the cloth, in scene px */
export const thingX = (i: number, n: number): number => 320 + (i - (n - 1) / 2) * PITCH;

export function makeShop(NEU: any, say: (text: string) => void) {
  const S = { row: 'wares' as Row, sel: 0, list: [] as Thing[] };
  const count = (id: string): number => NEU.save?.count?.(id) || 0;
  const coins = (): number => NEU.save?.coins?.() || 0;
  const def = (id: string): any => NEU.items?.get?.(id) || null;
  const thing = (d: any): Thing => ({ id: d.id, price: S.row === 'mine' ? d.sell : d.price, n: count(d.id), worn: !!NEU.shopkit?.isEquipped(d.id) });

  function refresh(): void {
    const stock: any[] = NEU.shopkit?.catalog() || [];
    const mine: any[] = (NEU.save?.items?.() || []).map(def).filter((d: any) => d && NEU.shopkit?.KINDS[d.kind] && d.sell > 0);
    const rank = (d: any): number => { const k = ORDER.indexOf(d.id); return k < 0 ? ORDER.length : k; };
    S.list = (S.row === 'mine' ? mine : stock).slice().sort((a, b) => rank(a) - rank(b)).map(thing);   /* looking at him, his wares still lie there */
    S.sel = S.row === 'him' ? -1 : Math.max(0, Math.min(S.sel, S.list.length - 1));
  }
  const current = (): Thing | null => S.list[S.sel] || null;
  /** what the box says about the thing under the cursor */
  function look(): void { const t = current(); if (t) say(line(t.id)); }
  /** the second line of the box: what it does and what it costs */
  function about(): string {
    const t = current(); if (!t) return '';
    /* selling: the price is what matters, and a weapon's numbers would not leave the purse room */
    const what = S.row === 'mine' ? (t.worn ? line('uiWorn') : line('uiSells', t.price)) : String(NEU.shopkit?.effect(def(t.id)) || '').toLowerCase() + '. ' + t.price + '.';
    return what + (t.n > 1 ? ' ' + line('uiHold', t.n) : '');
  }

  function buy(id: string): boolean {
    const d = def(id);
    if (!d || !(NEU.shopkit?.catalog() || []).includes(d)) return false;   /* the stall's recall potion is not his to sell */
    if (d.kind !== 'heal' && count(id) > 0) { say(line('have')); return false; }
    if (!NEU.shopkit.buy(id)) { say(poor()); return false; }
    hush(); say(any(['buy1', 'buy2', 'buy3'])); refresh();
    return true;
  }
  function sell(id: string): boolean {
    const d = def(id);
    if (!d || !NEU.shopkit) return false;
    if (NEU.shopkit.isEquipped(id)) { say(line('worn')); return false; }
    if (!NEU.shopkit.sell(id)) { say(line('nothing')); return false; }
    say(line('sold', d.sell)); refresh();
    return true;
  }
  function talk(): void {
    const n = [1, 2, 3, 4].find((k) => !NEU.save?.flagged?.('mage_talk_' + k));
    if (n) { NEU.save?.flag?.('mage_talk_' + n, true); say(line('talk' + n)); } else say(line('talkDone'));
  }
  function row(to: Row): void {
    const was = S.row; S.row = to; S.sel = 0; refresh();
    if (to === 'mine' && !S.list.length) say(line('nothing')); else if (to !== was) look();
  }

  return {
    state: S, refresh, current, about, coins, buy, sell, talk, look,
    open(): void { S.row = 'wares'; S.sel = 0; hush(); refresh(); },
    move(d: number): void { const n = S.list.length; if (!n || S.row === 'him') return; S.sel = (S.sel + d + n) % n; look(); },
    point(i: number): void { if (!S.list[i] || (i === S.sel && S.row !== 'him')) return; if (S.row === 'him') S.row = 'wares'; S.sel = i; look(); },
    down(): void { if (S.row === 'wares') row('mine'); else if (S.row === 'him') row('wares'); },
    up(): void { if (S.row === 'mine') row('wares'); else if (S.row === 'wares') row('him'); },
    confirm(): Deal {
      if (S.row === 'him') { talk(); return null; }
      const t = current(); if (!t) return null;
      if (S.row === 'wares') return buy(t.id) ? 'bought' : 'refused';
      return sell(t.id) ? 'sold' : 'refused';
    },
    /** T: swing it at the dummy, free */
    test(): void {
      const t = current(), d = t && def(t.id);
      if (d && d.stats?.dmg && d.kind !== 'heal') NEU.dummy?.open?.(d.id);
    },
  };
}
export type Shop = ReturnType<typeof makeShop>;
