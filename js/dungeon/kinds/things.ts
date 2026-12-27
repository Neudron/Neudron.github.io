/* Lane A2: what you find. Hearts, the hidden places and the ones that speak; crumbling books are the kernel's (cel.ts crumble).
   State fields for skins/fx (js/dungeon/gfx/skins.ts):
     crumb:    gone (boolean: kernel coll === false), shake (boolean: kernel cs === 1).
     secret:   found (boolean: flag already set), open (boolean: same).
     mimic:    found (boolean: flag already set), open (boolean: same).
     prisoner: found (boolean: flag already set), open (boolean: same).
     heart:    dead (boolean: collected), req (flag required before visible/collectible). */
import type { Dgn, Kind, Live } from '../types.ts';

const SAYS: Record<string, string> = {
  dgn_book: '* one book is upside down. behind it, a hollow.',
  dgn_vault: '* the vault was never locked. nobody had dashed at the ceiling.',
  dgn_mimic: '* the chest breathes out. it had only been holding its breath.',
  dgn_cell: '* "the door is open. it was always open. i like the bars."'
};
const box = (c: any, x: number, y: number, w: number, h: number, col: string): void => {
  c.fillStyle = '#07050C'; c.fillRect(x, y, w, h); c.fillStyle = col; c.fillRect(x + 1, y + 1, w - 2, h - 2);
};
function initFound(e: Live, d: Dgn): void {
  e.found = e.open = d.flag(e.flag!);
}
/** struck once: the flag, the line, and what it holds. An old save may have the flag without the heart: it is still here then */
function find(e: Live, d: Dgn, melee: boolean): void {
  if (!melee) return;
  if (d.flag(e.flag!)) {
    e.found = e.open = true;
    if (e.heart && !d.flag('dgn_heart_' + e.heart)) d.NEU.dungeon.heart(e.heart);
    return;
  }
  e.found = e.open = true;
  d.setFlag(e.flag!);
  d.say(SAYS[e.flag!]);
  if (e.heart) d.NEU.dungeon.heart(e.heart);
  if (e.t === 'mimic' && !d.P.replaying()) {
    d.NEU.save?.addCoins?.(10);
    if (!d.flag('polt_dead')) d.NEU.dgnFoes?.spawn?.('u', e.x, Math.max(99, e.y - 2));
  }
}
export const THINGS: Record<string, Kind> = {
  heart: {
    init(e, d) { e.dead = d.flag('dgn_heart_' + e.n); e.req ??= e.n === 4 ? 'dgn_forge' : undefined; },
    touch(e, d) { if (e.dead || (e.req && !d.flag(e.req))) return; e.dead = true; d.NEU.dungeon.heart(e.n); },
    draw(c, px, py, e, _now, d) { if (!e.req || d.flag(e.req)) box(c, px + 2, py + 3, 12, 11, '#8C2F4A'); }
  },
  secret: {
    init: initFound,
    touch: find,
    draw(c, px, py, e, _now, d) { box(c, px + 2, py + 2, 12, 14, d.flag(e.flag!) ? '#322A4E' : '#7C6E52'); }
  },
  mimic: {
    init: initFound,
    touch: find,
    draw(c, px, py, e) { box(c, px - 4, py + 2, 24, 14, e.open ? '#322A4E' : '#584040'); }
  },
  prisoner: {
    init: initFound,
    touch: find,
    draw(c, px, py) { box(c, px + 3, py - 8, 10, 24, '#766C64'); }
  },
  bench: {
    touch(_e, d, melee) { if (melee) d.P.heal(6); },
    draw(c, px, py) {
      box(c, px - 8, py + 8, 32, 4, '#584040');
      box(c, px - 5, py + 12, 3, 4, '#4A363A');
      box(c, px + 18, py + 12, 3, 4, '#4A363A');
    }
  },
  crumb: {
    init(e, d) { const b = d.cel(e); e.gone = b?.coll === false; e.shake = b?.cs === 1; },
    tick(e, d) { const b = d.cel(e); e.gone = b?.coll === false; e.shake = b?.cs === 1; },
    draw(c, px, py, e) { if (!e.gone) box(c, px + (e.shake ? 1 : 0), py, e.w! * 16, 12, '#644A46'); }
  }
};
