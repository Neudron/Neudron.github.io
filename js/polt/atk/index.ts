/* Every attack, by lane. A lane edits its own file only. */
import type { Attack } from '../types.ts';
import { SLAM } from './slam.ts';
import { GEYSER } from './geyser.ts';
import { SOULS } from './souls.ts';
import { BULL } from './bull.ts';
import { CAROUSEL } from './carousel.ts';
import { FLOWER } from './flower.ts';
import { CHOIR } from './choir.ts';
import { RINGS } from './rings.ts';

export const ATTACKS: Attack[] = [...SLAM, ...GEYSER, ...SOULS, ...BULL, ...CAROUSEL, ...FLOWER, ...CHOIR, ...RINGS];
export const byId = (id: string): Attack | undefined => ATTACKS.find((a) => a.id === id);
