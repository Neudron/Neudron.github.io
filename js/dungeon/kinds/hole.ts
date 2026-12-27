/* Lane A2: the floors of the hole, the ropes, the walls a dash breaks, the moon at the bottom.
   State fields for skins/fx (js/dungeon/gfx/skins.ts):
     plug:     hx, hy (original tile), breaking (boolean: shaking before drop), f (ticks since open),
               shake (-1 | 0 | 1 px), dust (boolean: emit dust during shake). Gone pieces set dead = true.
     rope:     awake (boolean: floor above is open, or spire top), pull (0..90 ticks while pulling hero up).
     dashwall: dead = broken (kernel cel body coll=false, broken=true). */
import type { Dgn, Kind, Lamp, Live, Plug } from '../types.ts';

const T = 16, SHAKE = 24, STAGGER = 3, CLEAR = 60, MOON_FADE = 36, PULL = 90;
interface PlugMeta { t: number; at: Map<string, number>; sound: Set<string>; }

function metaOf(d: Dgn): PlugMeta {
  const L = d.level;
  return L._plugMeta || (L._plugMeta = { t: 0, at: new Map<string, number>(), sound: new Set<string>() });
}
function plugX0(e: Live, d: Dgn): number {
  for (const p of d.NEU.dgnMap.plugs as Plug[]) if (p.id === e.id) return p.x0;
  return 60;
}
function dropPiece(e: Live, d: Dgn): void {
  e.breaking = false; e.dust = false; e.shake = 0; e.dead = true;
  d.scene.open(e.hx, e.hy, e.hx + (e.w || 2) - 1, e.hy + (e.h || 2) - 1);
  if (!d.reduced()) d.NEU.juice?.burst?.((e.hx + (e.w || 2) / 2) * T, (e.hy + (e.h || 2)) * T, 4, '#685A82', 85);
}

export const HOLE: Record<string, Kind> = {
  /* one 2x2 piece of a floor. Open: 24 f shake + dust, columns drop 3 f apart, light arrives after 60 f over 36 f */
  plug: {
    draw() {},   /* standing, it is stone like any other: the scene paints it */
    init(e, d) {
      e.hx ??= e.x; e.hy ??= e.y; e.x = e.hx; e.y = e.hy;
      e.dead = d.flag(e.flag!);
      e.breaking = false; e.dust = false; e.shake = 0; e.f = 0;
    },
    open(e, d) {
      if (e.dead || e.breaking) return;
      const meta = metaOf(d);
      if (!meta.sound.has(e.flag!)) {
        meta.sound.add(e.flag!);
        meta.at.set(e.flag!, meta.t);
        d.setFlag(e.flag!);
        d.sound('plug/collapse', e);
        if (!d.reduced()) d.NEU.juice?.hit?.('medium');
      }
      if (d.reduced()) { dropPiece(e, d); return; }
      e.breaking = true; e.dust = true; e.shake = 1; e.f = 0;
    },
    tick(e, d) {
      if (e.dead || !e.breaking) return;
      if (d.reduced()) { dropPiece(e, d); return; }
      e.f = (e.f || 0) + 1;
      const col = Math.max(0, Math.floor((e.hx - plugX0(e, d)) / 2));
      const delay = SHAKE + col * STAGGER;
      if (e.f < delay) {
        e.shake = (e.f >> 1) & 1 ? 1 : -1;
        if (e.f % 6 === 0) d.NEU.juice?.burst?.((e.hx + 1) * T, (e.hy + (e.h || 2)) * T, 2, '#B0A490', 30);
        return;
      }
      dropPiece(e, d);
    }
  },
  /* up at the rope: 90 f pull upward, wipe, back to the spire, once that floor is open */
  rope: {
    init(e, d) {
      e.awake = !e.up || d.flag('dgn_lift_' + e.up);
      e.pull = 0; e.startY = 0;
      d.P.setHold?.(false);
    },
    touch(e, d) {
      const h = d.hero();
      if (!e.up || !e.awake || e.pull > 0 || !h.onGround || !h.prev.up) return;
      const top = d.all('rope').find((r) => !r.up);
      if (!top) return;
      if (d.reduced()) {
        h.x = (top.x + 0.5) * T; h.y = (top.y + 1) * T; h.vx = h.vy = 0; h.wipe = 0.25; d.P.snap();
        return;
      }
      e.pull = 1; e.startY = h.y;
      d.P.setHold?.(true);
      d.sound('chain', e, { gain: 0.45 });
    },
    tick(e, d) {
      if (!e.up) { metaOf(d).t++; return; }
      e.awake = d.flag('dgn_lift_' + e.up);
      if (!e.pull) return;
      const h = d.hero();
      if (h.dead > 0) { e.pull = 0; d.P.setHold?.(false); return; }
      e.pull++;
      let ceilY = (e.y - 3) * T;
      for (let ty = e.y; ty >= Math.max(0, e.y - 16); ty--) {
        if (d.P.solid(e.x, ty)) { ceilY = (ty + 1) * T; break; }
      }
      const nextY = e.startY - e.pull * 1.1;
      h.x = (e.x + 0.5) * T;
      h.y = Math.max(ceilY + (d.P.hh || 22), nextY);
      h.vx = 0; h.vy = 0;
      if (e.pull >= PULL - 12 && !h.wipe) h.wipe = 0.25;
      if (e.pull >= PULL) {
        const top = d.all('rope').find((r) => !r.up);
        d.P.setHold?.(false);
        e.pull = 0;
        if (top) { h.x = (top.x + 0.5) * T; h.y = (top.y + 1) * T; h.vx = h.vy = 0; h.wipe = 0.25; d.P.snap(); }
      }
    },
    draw(c, px, py, e) {
      c.fillStyle = e.up && !e.awake ? '#453E5E' : '#968A76';
      for (let y = -64; y < 12; y += 4) c.fillRect(px + 7, py + y, 2, 3);
    }
  },
  /* the kernel breaks it (cel.ts dashBlock); this keeps it broken */
  dashwall: {
    cue: 'x',
    init(e, d) {
      const b = d.cel(e);
      e.dead = d.flag('dgn_w_' + e.x);
      if (b) {
        b.coll = !e.dead; b.broken = e.dead;
        if (b.statics) for (let i = 0; i < b.statics.length; i++) { b.statics[i].coll = !e.dead; b.statics[i].gone = e.dead; }
      }
      if (e.dead) d.scene.open(e.x, e.y, e.x + e.w! - 1, e.y + e.h! - 1);
    },
    tick(e, d) {
      if (e.dead || !d.cel(e)?.broken) return;
      e.dead = true;
      d.setFlag('dgn_w_' + e.x);
      d.setFlag('dgn_cue_dashwall');
      d.sound('plug/collapse', e, { gain: 0.5 });
      if (!d.reduced()) d.NEU.juice?.burst?.((e.x + (e.w || 1) / 2) * T, (e.y + (e.h || 1) / 2) * T, 10, '#685A82', 110);
      d.scene.open(e.x, e.y, e.x + e.w! - 1, e.y + e.h! - 1);
    },
    draw(c, px, py, e) {
      c.fillStyle = '#07050C'; c.fillRect(px, py, e.w! * T, e.h! * T);
      c.fillStyle = e.tile === 'b' ? '#584040' : '#524670';
      for (let y = 0; y < e.h! * T; y += 8) c.fillRect(px + (y & 8 ? 1 : 5), py + y + 1, e.w! * T - 6, 6);
    }
  }
};
/** 0..1: how much moon reaches a lamp of the hole: none under a standing floor; fades in over 36 f after the 60 f clear; full once polt_dead */
export function moonAt(l: Lamp, d: Dgn): number {
  if (d.flag('polt_dead')) return 1;
  const meta = d.level?._plugMeta as PlugMeta | undefined;
  let k = 1;
  for (const p of d.NEU.dgnMap.plugs as Plug[]) {
    if (p.y0 > l.y) continue;
    if (!d.flag(p.flag)) return 0;
    if (meta?.at.has(p.flag) && !d.reduced()) {
      const age = meta.t - meta.at.get(p.flag)!;
      k = Math.min(k, Math.max(0, Math.min(1, (age - CLEAR) / MOON_FADE)));
    }
  }
  return k;
}
