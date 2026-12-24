/* The stand-in rig: grey shapes at the true hit sizes. ?plain=1 brings it back to check a rig against its hitboxes. */
import { Graphics } from 'pixi.js';
import type { Rig } from './index.ts';
import { scaleOf, VULN } from '../mech.ts';

const GUN = { laser: 0xE0402E, tesla: 0x3BD0E2, plasma: 0x5FD06A, gauss: 0xE6C15A, pulse: 0x9A7CFF, katana: 0xE0402E, none: 0x3A4A5C };
export function plainRig(): Rig {
  const g = new Graphics();
  return {
    draw(m, _s, st) {
      const L = st.layer(m); if (g.parent !== L) L.addChild(g);
      const k = scaleOf(m), al = m.alpha * (m.z > 0.6 ? 0.35 : 1); g.clear(); g.visible = true;
      m.segs.forEach((q) => g.circle(q.x, q.y, 38 * k).fill({ color: q.open >= VULN ? 0xC8482E : 0x2A3644, alpha: al }).stroke({ color: 0x5A6E84, width: 2, alpha: al }));
      g.circle(m.x, m.y, m.hitR * k).fill({ color: m.hurt > 0.5 ? 0xFFFFFF : 0x3A4A5C, alpha: al }).stroke({ color: 0x8C9FB4, width: 4, alpha: al });
      g.moveTo(m.x, m.y).lineTo(m.x + Math.cos(m.a) * 60 * k, m.y + Math.sin(m.a) * 60 * k).stroke({ color: 0xEDE7DE, width: 4, alpha: al });
      for (const r of m.arms) if (r.on) {
        g.moveTo(m.x, m.y).lineTo(r.x, r.y).stroke({ color: 0x3A4A5C, width: 14 * k, alpha: al });
        g.circle(r.x, r.y, 34 * k).fill({ color: GUN[r.gun], alpha: al });
        g.moveTo(r.x, r.y).lineTo(r.x + Math.cos(r.a) * 60 * k, r.y + Math.sin(r.a) * 60 * k).stroke({ color: 0xEDE7DE, width: 6, alpha: al });
      }
    },
    hide() { g.visible = false; }, release() { g.destroy(); }
  };
}
