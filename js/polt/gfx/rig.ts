/* Him: body, claws, chains, ghosts. Lane G2. His own sprite, rigged and baked by scripts/polt/rig.mjs. */
import type { View } from './draw.ts';
import type { Pose } from '../types.ts';
import { FLASH, PALE, PLAIN, POSES, RIM, STEPS, cell, preload } from './rig-atlas.ts';
import { drawChains } from './rig-hooks.ts';

const ROW = Object.keys(POSES), TURN = Math.PI * 2;
let row = 0, col = 0, jx = 0, fit = false;

/** which drawing shows a pose this tick */
function frame(v: View, pose: Pose): boolean {
  if (pose === 'gone') return false;
  const b = v.s.b, t = v.s.t, age = b.pose === pose ? b.poseT : 0, still = v.reduced;
  row = ROW.indexOf(pose); jx = 0; fit = pose !== 'fallen';
  switch (pose) {
    case 'hang': col = still ? 0 : Math.floor(t / 10) % 8; break;
    case 'wind': col = Math.min(3, Math.floor(age / 12)); if (col === 3 && !still) jx = (t >> 1) & 1; break;
    case 'lunge': col = still ? 0 : (t >> 2) & 1; break;
    case 'cling': col = still ? 0 : Math.floor(t / 8) % 4; break;
    case 'stuck': col = still ? 0 : Math.floor(t / 4) % 6; break;
    case 'fallen': col = still ? 0 : Math.floor(t / 7) % 4; break;
    case 'bud': col = age < 24 ? Math.floor(age / 8) : 2 + (still ? 0 : Math.floor(age / 24) & 1); break;
    case 'spent': col = still ? 0 : Math.floor(t / 14) % 4; break;
    default: col = Math.min(7, Math.floor(age / 15));
  }
  return true;
}
const lean = (a: number): number => fit ? ((Math.round(a / TURN * STEPS) % STEPS) + STEPS) % STEPS : 0;

export function drawHooks(c: any, v: View): void { preload(); drawChains(c, v); }

export function drawBoss(c: any, v: View): void {
  const s = v.s, b = s.b, ph = Math.max(0, Math.min(2, s.phase));
  /* every ghost alike, the true one too: the water is the only tell */
  if (s.ghosts.length && frame(v, b.pose === 'gone' || b.pose === 'fallen' || b.pose === 'dying' ? 'hang' : b.pose)) {
    for (let i = 0; i < s.ghosts.length; i++) {
      const g = s.ghosts[i]; if (g.alpha <= 0.02) continue;
      c.globalAlpha = g.alpha * 0.92; cell(c, ph, PALE, row, col, lean(g.a), Math.round(g.x), Math.round(g.y)); c.globalAlpha = 1;
    }
  }
  if (b.alpha <= 0.02 || !frame(v, b.pose)) return;
  const x = Math.round(b.x) + jx, y = Math.round(b.y), step = lean(b.a);
  /* dying he thins by coming apart, not only by fading */
  const alpha = b.pose === 'dying' ? Math.sqrt(b.alpha) : b.alpha;
  const choir = s.ghosts.some((g) => g.alpha > 0.02);   /* he hides among them: same paint, same strength */
  c.globalAlpha = choir ? alpha * 0.92 : alpha; cell(c, ph, choir ? PALE : PLAIN, row, col, step, x, y);
  if (b.open > 0 || b.soft > 1) {
    /* the gold on him is the time left on the floor: it dims, then blinks. Steady while he gets his breath back */
    c.globalAlpha = alpha * (!b.open ? 0.85 : b.open < 45 && (b.open >> 2) & 1 ? 0.15 : 0.6 + 0.4 * Math.min(1, b.open / 180));
    cell(c, ph, RIM, row, col, step, x, y);
  }
  if (b.hurt > 0.3) { c.globalAlpha = alpha * b.hurt * (v.reduced ? 0.3 : 0.75); cell(c, ph, FLASH, row, col, step, x, y); }
  c.globalAlpha = 1;
}
/** nothing to drop: its pictures are plain canvases the plat layer frees with the room */
export function releaseRig(_NEU: any): void {}
