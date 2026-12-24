/* Every attack, by lane file. A lane only edits its own file. */
import type { Attack, MechId } from '../types.ts';
import { THANATOS } from './thanatos.ts';
import { ARES } from './ares.ts';
import { TWINS } from './twins.ts';
import { COMBOS } from './combos.ts';
import { DRAEDON } from './draedon.ts';

export const ATTACKS: Attack[] = [...THANATOS, ...ARES, ...TWINS, ...COMBOS, ...DRAEDON];
export const byId = (id: string): Attack | undefined => ATTACKS.find((a) => a.id === id);
/** the attacks that need exactly these mechs */
export function pool(ids: MechId[]): Attack[] {
  const key = (l: MechId[]) => l.slice().sort().join('+'), k = key(ids);
  return ATTACKS.filter((a) => key(a.who) === k);
}
