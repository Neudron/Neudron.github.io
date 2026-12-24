/* A rig draws one mech from its state (types.ts Mech) and keeps its own sprites. It never moves anything. */
import type { Mech, MechId } from '../types.ts';
import type { Sim } from '../sim.ts';
import type { Stage } from '../gfx/stage.ts';
import { thanatosRig } from './thanatos.ts';
import { aresRig } from './ares.ts';
import { twinRig } from './twins.ts';
import { draedonRig } from './draedon.ts';

export interface Rig {
  /** every frame the mech is on stage. Parent your root to st.layer(m); light with st.light(); sparks with st.parts.add() */
  draw(m: Mech, s: Sim, st: Stage): void;
  /** it left the stage */
  hide(): void;
  release(): void;
}
export const makeRigs = (st: Stage): Record<MechId, Rig> => ({
  thanatos: thanatosRig(st), ares: aresRig(st), artemis: twinRig(st, 'artemis'), apollo: twinRig(st, 'apollo'), draedon: draedonRig(st)
});
