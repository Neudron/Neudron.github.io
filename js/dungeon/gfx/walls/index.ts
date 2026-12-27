import type { Wall } from '../paint.ts';
import { wall as spire } from './spire.ts';
import { wall as belfry } from './belfry.ts';
import { wall as organ } from './organ.ts';
import { wall as nave } from './nave.ts';
import { wall as script } from './script.ts';
import { wall as vestry } from './vestry.ts';
import { wall as cistern } from './cistern.ts';
import { wall as ossuary } from './ossuary.ts';
import { wall as oubliette } from './oubliette.ts';
import { wall as bell } from './bell.ts';
import { wall as narthex } from './narthex.ts';
/** by zone number. 11, the crypt: its stone and its mouth, js/polt/gfx/hall-layer.ts shows behind the rest. 12, the tutorial: the narthex, one floor of it */
export const WALLS: readonly Wall[] = [spire, belfry, organ, nave, script, vestry, cistern, ossuary, oubliette, bell, narthex, { ...nave, tint: [70, 60, 104], k: 0, brick: [24, 11], floor: 141, ceil: 122 }, { ...narthex, floor: 16, ceil: 1 }];
