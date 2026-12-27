/* The man in the vestry. His picture is lane M2's (js/mage/art/room.ts), his shop NEU.mage. (x, y) = the tile his feet stand in. */
import type { Kind, Lamp } from '../types.ts';
import type { RoomMage } from '../../mage/art/room.ts';

type Make = (o: { reduced: () => boolean }) => RoomMage;
let him: RoomMage | null = null, make: Make | null = null;
/** the renderer's entry hands his picture in: this file also runs in node, without one */
export function mageLooks(m: Make): void { make = m; }
export const mage: Kind = {
  cue: 'z', cueUp: 116, reach: 30,   /* his table stands between them */
  init(e) { e.lamp ??= { x: e.x - 0.5, y: e.y - 4.25, kind: 'mage', r: 7.5, z: e.z } satisfies Lamp; },
  touch(_e, d, melee) {
    const D = d.NEU.dungeon; if (!melee) return;
    if (!d.flag('dgn_cue_mage')) d.setFlag('dgn_cue_mage');
    D.mageSign = ''; if (d.NEU.mage?.open) d.NEU.mage.open(); else { D.mageSign = 'closed'; d.say('* closed'); }
  },
  lights(e, out) { out.push(e.lamp); },
  draw(c, px, py, e, now, d) {
    if (!c.__pixi || !make) return;
    if (!him || him.view.destroyed) { him = make({ reduced: d.reduced }); (him.view as any).__neuKeep = true; }
    c.__pixi.addChild(him.view); him.draw(px + 8, py + 16, now, Math.abs(d.hero().x - (e.x + 0.5) * 16) < 128);
  }
};
