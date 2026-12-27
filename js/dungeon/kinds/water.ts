/* Lane A2: the cistern water and its two valves.
   State fields for skins/fx (js/dungeon/gfx/skins.ts):
     water: line (world px of surface), goal (target px), dry (boolean: drained to level 2),
            splashX (world px of last splash), splashAt (tick of last splash, f).
     valve: on (boolean: turned), turn (0..1 over 24 f for 90 deg rotation), f (0..24 ticks). */
import type { Kind } from '../types.ts';

const T = 16, FLOOR = 93, SPEED = 64 / 120, TURN = 24;

export const WATER: Record<string, Kind> = {
  water: {
    init(e, d) {
      e.dry = d.flag(e.flag!);
      e.line = e.goal = e.levels![e.dry ? 2 : 0] * T;
      e.f = 0; e.splashCd = 0; e.splashX = 0; e.splashAt = -999;
      e.wasHy = d.hero()?.y ?? 0;
      const b = d.cel(e);
      if (b) { b.y = Math.round(e.line / 2); b.h = Math.max(0, FLOOR * 8 - b.y); }
      d.scene.water(e.line);
    },
    tick(e, d) {
      e.f = (e.f || 0) + 1;
      if (e.splashCd > 0) e.splashCd--;
      const was = e.line;
      e.line = d.reduced() ? e.goal : Math.min(e.goal, e.line + SPEED);
      const b = d.cel(e);
      if (b) { b.y = Math.round(e.line / 2); b.h = Math.max(0, FLOOR * 8 - b.y); }
      d.scene.water(e.line);
      /* splash when the hero falls across the surface while the cistern is wet (no harm) */
      const h = d.hero();
      if (h && h.dead <= 0) {
        const inside = h.x >= e.x0! * T && h.x <= (e.x1! + 1) * T;
        if (!e.dry && inside && e.wasHy < e.line && h.y >= e.line && h.vy >= 0 && e.splashCd <= 0) {
          e.splashCd = 20; e.splashX = h.x; e.splashAt = e.f;
          d.sound('water/splash', { x: h.x / T });
        }
        e.wasHy = h.y;
      }
      if (!e.dry && was < e.line && e.line >= e.levels![2] * T) {
        e.dry = true;
        d.setFlag(e.flag!);
        d.open(['P2', 'g6']);
        d.say('* the water leaves like it was asked nicely for once.');
      }
    },
    draw() {}
  },
  valve: {
    cue: 'z', reach: 4,
    init(e, d) {
      const w = d.all('water')[0];
      const dry = !!(w && d.flag(w.flag!));
      e.on = dry; e.f = dry ? TURN : 0; e.turn = dry ? 1 : 0;
    },
    tick(e) {
      if (e.on && e.f! < TURN) { e.f!++; e.turn = e.f! / TURN; }
    },
    target: (e) => !e.on,
    shot(e, d, by) {
      if (by === 'dash') return false;
      const w = d.all('water')[0];
      if (e.on || !w) return false;
      e.on = true;
      e.f = d.reduced() ? TURN : 0;
      e.turn = d.reduced() ? 1 : 0;
      w.goal = Math.max(w.goal, w.levels![e.to!] * T);
      d.sound('water/drain', e);
      return true;
    },
    draw(c, px, py, e) {
      c.fillStyle = '#07050C'; c.fillRect(px, py, 16, 16);
      c.fillStyle = e.on ? '#453E5E' : '#968662';
      if (e.on) c.fillRect(px + 6, py + 1, 4, 14); else c.fillRect(px + 1, py + 6, 14, 4);
    }
  }
};
