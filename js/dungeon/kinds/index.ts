/* The things of the dungeon, put on NEU.plat._kinds, and what the rest of the game asks them (NEU.dungeon.{initThings, targets, struck, strike, lit, lamps}).
   A new kind: one record of type Kind (js/dungeon/types.ts) in the file of its lane, listed in KINDS. Its body (solid, w, h) is set where js/act4/dungeon.ts makes the level. */
import type { Blow, Dgn, Kind, Lamp, Live, Scene } from '../types.ts';
import { reach as axeBox } from '../../polt/bot.ts';
import { BED_OF, closeDungeonAudio, dungeonBed, dungeonSound } from '../audio.ts';
import { SKINS } from '../gfx/skins.ts';
import { bell } from './bell.ts';
import { gate } from './gate.ts';
import { litBy, stand } from './stand.ts';
import { MOVERS } from './movers.ts';
import { WATER } from './water.ts';
import { HOLE, moonAt } from './hole.ts';
import { THINGS } from './things.ts';
import { GREAT } from './greatbell.ts';
import { mage, mageLooks } from './mage.ts';

export const KINDS: Record<string, Kind> = { bell, gate, stand, mage, ...GREAT, ...MOVERS, ...WATER, ...HOLE, ...THINGS };
const T = 16, NONE: Scene = { draw() {}, tint: () => 0xffffff, open() {}, dirty() {}, water() {} };

export function mountDungeon(NEU: any, roomMage?: Parameters<typeof mageLooks>[0]): void {
  if (roomMage) mageLooks(roomMage);
  const P = NEU.plat, D = NEU.dungeon, M = NEU.dgnMap;
  if (!P?.levels?.dgn || !D || !M || D.targets) return;
  const level = (): any => { const L = P.level0(); return L && L.id === 'dgn' ? L : null; };
  const flagged = (k: string): boolean => !!NEU.save?.flagged?.(k);
  /* the things by kind and by id, looked up again only when the level is a new one */
  let from: any = null, kinds: Record<string, Live[]> = {}, ids: Record<string, Live[]> = {}, list: Live[] = [];
  const index = (): void => {
    const es = level()?.entities; if (es === from) return;
    from = es; kinds = {}; ids = {}; list = [];
    for (const e of es || []) { (kinds[e.t] ||= []).push(e); if (e.id) (ids[e.id] ||= []).push(e); if (KINDS[e.t]) list.push(e); }
  };
  const some: Live[] = [];
  const d: Dgn = {
    NEU, P, get level() { return level(); }, hero: () => P.hero(),
    all: (t) => { index(); return kinds[t] || some; }, byId: (id) => { index(); return ids[id] || some; },
    cel: (e) => P.celOn() ? NEU.cel.ents.find((b: any) => b.tid === e.id) || null : null,
    flag: flagged, setFlag: (k) => { if (!P.replaying()) NEU.save?.flag?.(k, 1); },
    say: (l) => { if (!P.replaying()) NEU.talk?.(typeof l === 'string' ? [l] : l, 'narr'); },
    open(to, keep) { for (const id of typeof to === 'string' ? [to] : to || []) { for (const e of d.byId(id)) KINDS[e.t]?.open?.(e, d); if (keep) d.setFlag('dgn_' + id); } },
    ring(b) { index(); for (const e of list) if (!e.dead) KINDS[e.t].rung?.(e, b, d); },
    lit: (x, y) => litBy(d, x, y),
    stone(x, y) {
      if (P.solid(Math.floor(x / T), Math.floor(y / T))) return true;
      index(); const tx = x / T, ty = y / T;
      for (const e of list) if ((e.solid || e.t === 'dashwall') && !e.dead && tx >= e.x && ty >= e.y && tx < e.x + (e.w || 1) && ty < e.y + (e.h || 1)) return true;
      return false;
    },
    get scene() { return level()?.scene || NONE; },
    sound(name, e, o) { if (P.replaying()) return; const v = P.view(); dungeonSound(NEU, name, e ? { pan: ((e.x + 0.5) * T - P.cam().x - v.w / 2) / v.w, ...o } : o); },
    reduced: () => P.reduced()
  };
  const near = (e: Live, grow: number, x0: number, y0: number, x1: number, y1: number): boolean =>
    x1 > e.x * T - grow && x0 < (e.x + (e.w || 1)) * T + grow && y1 > e.y * T - grow && y0 < (e.y + (e.h || 1)) * T + grow;
  const used = (e: Live, k: Kind): void => { if (k.cue && !flagged('dgn_cue_' + e.t)) d.setFlag('dgn_cue_' + e.t); };
  const hit = (e: Live, by: Blow): boolean => { const k = KINDS[e.t]; if (e.dead || !k.shot!(e, d, by)) return false; used(e, k); return true; };

  for (const [t, k] of Object.entries(KINDS)) P._kinds[t] = {
    tick(e: Live) {
      const h = P.hero();
      if (h.dead <= 0 && !e.dead) {
        const at = near(e, k.reach ?? 6, h.x - P.hw, h.y - P.hh, h.x + P.hw, h.y);
        if (at && k.touch) k.touch(e, d, h.swing === P.C.swing);
        if (at && h.st === 2 && k.shot) hit(e, 'dash');
      }
      k.tick?.(e, d);
    },
    draw(c: any, px: number, py: number, e: Live, now: number) {
      const paint = SKINS[t] || k.draw;
      if (paint) paint(c, px, py, e, now, d); else if (e.solid) plain(c, px, py, e);
      if (k.cue && !flagged('dgn_cue_' + t)) cue(c, px + (e.w || 1) * 8, py - (k.cueUp ?? 22), e, k.cue);
    }
  };
  function plain(c: any, x: number, y: number, e: Live): void {
    const w = (e.w || 1) * T, h = (e.h || 1) * T;
    c.fillStyle = '#07050C'; c.fillRect(x, y, w, h); c.fillStyle = '#584040'; c.fillRect(x + 1, y + 1, w - 2, h - 2); c.fillStyle = '#B0A490'; c.fillRect(x, y, w, 2);
  }
  /* the key that works it, on a small bone cap, only while he stands close */
  function cue(c: any, x: number, y: number, e: Live, key: string): void {
    const h = P.hero(); if (Math.abs(h.x - (e.x + (e.w || 1) / 2) * T) > 80 || Math.abs(h.y - (e.y + 1) * T) > 72) return;
    const s = String(NEU.glyph?.key ? NEU.glyph.key(key) : key).toLowerCase(), w = Math.max(16, 8 + s.length * 8), x0 = Math.round(x - w / 2);
    c.fillStyle = '#07050C'; c.fillRect(x0, y, w, 18); c.fillStyle = '#B0A490'; c.fillRect(x0 + 1, y + 1, w - 2, 14); c.fillStyle = '#07050C';
    c.font = '16px "Pixelify Sans"'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(s, Math.round(x), y - 2); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }

  D.lit = d.lit;
  D.sound = d.sound;
  D.initThings = (): void => {
    from = null; index(); d.scene.water(null);
    /* a save from before the church: going into the old d6 opened its lift, with or without the drain. Now the open floor and the dry cistern are one thing */
    if (flagged('dgn_lift_6') && !flagged('dgn_drain')) d.setFlag('dgn_drain');
    /* a legacy cleared save (polt_dead without the church flags): the sexton is gone, the great bell has rung, and P3/P4/g9 stand open */
    if (flagged('polt_dead')) for (const k of ['dgn_sexton', 'dgn_lift_9', 'dgn_g9']) if (!flagged(k)) d.setFlag(k);
    for (const p of M.plugs) if (flagged(p.flag) || (p.flag === 'dgn_lift_9' && flagged('polt_dead'))) d.scene.open(p.x0, p.y0, p.x1, p.y1);
    for (const e of list) KINDS[e.t].init?.(e, d);
  };
  /* what a soul shot looks for: the kit wants a middle and a radius. One object per thing, kept on it */
  const aims: any[] = [];
  D.targets = (): any[] => {
    index(); aims.length = 0; const v = P.view(), c = P.cam();
    for (const e of list) {
      const k = KINDS[e.t]; if (!k.shot || e.dead || (k.target && !k.target(e, d))) continue;
      const a = e.aim ||= { thing: e, x: 0, y: 0, r: 0 }; a.x = (e.x + (e.w || 1) / 2) * T; a.y = (e.y + (e.h || 1) / 2) * T; a.r = Math.max(e.w || 1, e.h || 1) * 8;
      if (a.x > c.x && a.x < c.x + v.w && a.y > c.y && a.y < c.y + v.h) aims.push(a);
    }
    return aims;
  };
  D.struck = (a: any): void => { hit(a.thing, 'soul'); };
  D.strike = (h: any, down: boolean, full: boolean): number => {
    index(); const [x0, y0, x1, y1] = axeBox(h.x, h.y, h.face, down, full); let n = 0;
    for (const e of list) if (KINDS[e.t].shot && near(e, 0, x0, y0, x1, y1) && hit(e, full ? 'full' : 'axe')) n++;
    return n;
  };
  const still: Lamp[] = M.lamps.filter((l: Lamp) => l.kind !== 'stand');
  const moonScaled = new Map<Lamp, Lamp>();
  D.lamps = (out: Lamp[]): Lamp[] => {
    index(); out.length = 0;
    for (const l of still) {
      if (l.kind !== 'moon') { out.push(l); continue; }
      const m = moonAt(l, d);
      if (m <= 0) continue;
      if (m >= 1) { out.push(l); continue; }
      let c = moonScaled.get(l);
      if (!c) { c = { ...l }; moonScaled.set(l, c); }
      c.r = l.r * m;
      out.push(c);
    }
    for (const e of list) if (!e.dead) KINDS[e.t].lights?.(e, out, d);
    return out;
  };
  /* the room's sound under the music */
  const def = P.levels.dgn, tick0 = def.tick, close0 = def.onClose; let bed: string | null = null;
  const hook = (L: any): void => {
    L.tick = (dt: number): void => { tick0(dt); const z = D.here(); if (z !== bed && !P.replaying()) { bed = z; dungeonBed(NEU, BED_OF[z] ?? null); } };
    L.onClose = (): void => { close0?.(); bed = null; closeDungeonAudio(); };
  };
  hook(def); const L = level(); if (L) { hook(L); D.initThings(); }   /* the renderer came after the level was already open */
}
