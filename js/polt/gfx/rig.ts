/* Him: body, claws, chains, ghosts. Lane G2. His own sprite, rigged and baked by scripts/polt/rig.mjs. */
import type { View } from './draw.ts';
import type { Pose } from '../types.ts';
import { CYAN, FLASH, PALE, PLAIN, POSES, RED, RIM, STEPS, cell, preload } from './rig-atlas.ts';
import { drawClaws, releaseLegs } from './rig-hooks.ts';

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

export function drawHooks(c: any, v: View): void { preload(); drawClaws(c, v); }

/* where he was the last ticks: a lunge leaves ghosts of him behind */
const TRAIL = 12, past = new Float32Array(TRAIL * 2);
let head = 0, seen = -1, kept = 0;
function remember(v: View): void {
  const t = v.s.t, b = v.s.b;
  if (t === seen) return;
  if (t < seen || t - seen > 4) kept = 0;
  seen = t; head = (head + 1) % TRAIL; past[head * 2] = b.x; past[head * 2 + 1] = b.y; kept = Math.min(TRAIL, kept + 1);
}
/** the light that comes off him, behind his drawing: it beats with his heart, and in the last phase it splits red and white */
function aura(c: any, v: View, ph: number, step: number, x: number, y: number, alpha: number): void {
  const s = v.s, b = s.b, still = v.reduced;
  c.save(); c.globalCompositeOperation = 'lighter';
  /* lunging: where he just was */
  if (!still) for (let j = 4; j >= 1; j--) {
    const back = j * 2; if (back >= kept) continue;
    const i = ((head - back + TRAIL) % TRAIL) * 2, far = Math.hypot(past[i] - b.x, past[i + 1] - b.y);
    if (far < back * 3.2 || far > back * 30) continue;
    c.globalAlpha = alpha * [0, 0.55, 0.38, 0.24, 0.14][j]; cell(c, ph, CYAN, row, col, step, Math.round(past[i]), Math.round(past[i + 1]));
  }
  /* a double beat, quicker the further the fight is gone */
  const u = still ? 0.5 : (s.t % (64 - ph * 14)) / (64 - ph * 14), beat = still ? 0.4 : Math.max(0, 1 - u * 7) + Math.max(0, 1 - Math.abs(u - 0.26) * 9) * 0.6;
  if (ph >= 2) {
    const r = 5 + beat * 2, turn = still ? 0 : s.t / 32, flick = still ? 0 : (s.t >> 2) & 1;
    for (let i = 0; i < 8; i++) {
      const a = turn + i / 8 * TURN, red = ((i + flick) & 1) === 0;
      /* red is painted, white is light: added to his pale drawing, red would only wash out */
      c.globalCompositeOperation = red ? 'source-over' : 'lighter';
      c.globalAlpha = alpha * (red ? 0.6 : 0.07); cell(c, ph, red ? RED : CYAN, row, col, step, Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r));
    }
  } else {
    const r = 2 + beat * 2;
    c.globalAlpha = alpha * (0.22 + beat * 0.24);
    for (let i = 0; i < 6; i++) cell(c, ph, CYAN, row, col, step, Math.round(x + Math.cos(i / 6 * TURN) * r), Math.round(y + Math.sin(i / 6 * TURN) * r));
  }
  c.restore();
}

export function drawBoss(c: any, v: View): void {
  const s = v.s, b = s.b, ph = Math.max(0, Math.min(2, s.phase));
  /* every ghost alike, the true one too: the water is the only tell */
  if (s.ghosts.length && frame(v, b.pose === 'gone' || b.pose === 'fallen' || b.pose === 'dying' ? 'hang' : b.pose)) {
    for (let i = 0; i < s.ghosts.length; i++) {
      const g = s.ghosts[i]; if (g.alpha <= 0.02) continue;
      c.globalAlpha = g.alpha * 0.92; cell(c, ph, PALE, row, col, lean(g.a), Math.round(g.x), Math.round(g.y)); c.globalAlpha = 1;
    }
  }
  remember(v);
  if (b.alpha <= 0.02 || !frame(v, b.pose)) return;
  const x = Math.round(b.x) + jx, y = Math.round(b.y), step = lean(b.a);
  /* dying he thins by coming apart, not only by fading */
  const alpha = b.pose === 'dying' ? Math.sqrt(b.alpha) : b.alpha;
  const choir = s.ghosts.some((g) => g.alpha > 0.02);   /* he hides among them: same paint, same strength */
  /* down or catching breath, the gold must be all there is; among his ghosts he shows nothing they do not */
  if (!choir && !b.open && b.soft <= 1 && b.pose !== 'dying') aura(c, v, ph, step, x, y, alpha);
  c.globalAlpha = choir ? alpha * 0.92 : alpha; cell(c, ph, choir ? PALE : PLAIN, row, col, step, x, y);
  if (b.open > 0 || b.soft > 1) {
    /* the gold on him is the time left on the floor: it dims, then blinks. Steady while he gets his breath back */
    c.globalAlpha = alpha * (!b.open ? 0.85 : b.open < 45 && (b.open >> 2) & 1 ? 0.15 : 0.6 + 0.4 * Math.min(1, b.open / 180));
    cell(c, ph, RIM, row, col, step, x, y);
  }
  if (b.hurt > 0.3) { c.globalAlpha = alpha * b.hurt * (v.reduced ? 0.3 : 0.75); cell(c, ph, FLASH, row, col, step, x, y); }
  c.globalAlpha = 1;
}
/** its pictures are plain canvases the plat layer frees with the room; the legs' shader pass is ours to drop */
export function releaseRig(_NEU: any): void { releaseLegs(); }
