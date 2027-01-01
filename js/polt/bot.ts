/* The autopilot. It runs the real Celeste movement (NEU.cel) and the real hazards ahead for each choice of keys and takes the safest that gets it somewhere.
   'good' sees everything. 'human' sees a thing 14 ticks late, misses one in ten and thinks slower. 'still' stands there. */
import { cloneP, hurts, stepP } from './hz.ts';
import type { PHz } from './types.ts';
import { R } from './types.ts';
import { TUNE, type Sim } from './sim.ts';

export type Skill = 'good' | 'human' | 'still';
export interface Keys { L?: boolean; R?: boolean; U?: boolean; D?: boolean; J?: boolean; X?: boolean; G?: boolean; }
export interface Move { keys: Keys; swing: boolean; down: boolean; }
/** a plan: these keys for `n` ticks, then those */
type Plan = [Keys, number, Keys];
const DIRS: Keys[] = [{ R: true }, { L: true }, { U: true }, { U: true, R: true }, { U: true, L: true }, { D: true, R: true }, { D: true, L: true }];
const WALK: Keys[] = [{}, { L: true }, { R: true }], LOOK = 40, DASH_INV = 15;
const PLANS: Plan[] = [
  ...WALK.map((k): Plan => [k, 99, k]), ...WALK.map((k): Plan => [{ ...k, J: true }, 14, k]), ...WALK.map((k): Plan => [{ ...k, J: true }, 4, k]),
  ...DIRS.map((k): Plan => [{ ...k, X: true }, 3, { ...k, X: false }]),
  ...DIRS.slice(0, 5).map((k): Plan => [{ ...k, J: true }, 12, { ...k, X: true }]),
  [{ L: true, U: true, G: true }, 99, { L: true, U: true, G: true }], [{ R: true, U: true, G: true }, 99, { R: true, U: true, G: true }]
];

/** parts: a decision is spread over this many ticks (the live game: 4, so that no frame pays for all of it) */
export function makeBot(cel: any, skill: Skill, seed = 1, parts = 1) {
  let plan: Plan = [{}, 1, {}], at = 0, wait = 0, turn = 0, cd = 0, fear = 0; const doom = { asked: 0, doomed: 0 };
  let a = seed * 7919 + 13; const dice = (): number => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const blind = new Set<number>(), met = new Set<number>(), EVERY = skill === 'human' ? 7 : 4;

  function goal(s: Sim): { x: number; y: number; r: number } | null {
    if (s.aim) return s.aim;
    let g: { x: number; y: number; r: number } | null = null, bd = 1e9;
    const at2 = (x: number, y: number, r: number, bias: number): void => { const d = Math.hypot(x - s.p.x, y - s.p.y) * bias; if (d < bd) { bd = d; g = { x, y, r }; } };
    for (const k of s.hooks) if (k.st === 'stuck' && k.left > 12) at2(k.x, k.y, 18, 0.5);
    for (const h of s.hz) if (h.bat && !h.batted && h.t >= h.warn) at2(h.x, h.y, h.r + 8, 0.7);
    if (s.b.soft > 0 && s.b.alpha > 0.5) at2(s.b.x, s.b.y + (s.b.y < s.p.y ? 24 : 0), 22, s.b.open ? 0.4 : 1);
    return g;
  }
  let best = plan, bs = 1e18, alive = false;
  function think(s: Sim, part: number): Plan {
    const see = s.hz.filter((h) => { if (skill !== 'human') return true; if (!met.has(h.id)) { met.add(h.id); if (dice() < 0.1) blind.add(h.id); } return h.t >= 14 && !blind.has(h.id); });
    const run = see.map(cloneP), frames: PHz[][] = [], G = goal(s);
    for (let i = 0; i < LOOK; i++) { for (const h of run) { if (!h.dead) stepP(h, s.p.x, s.p.y); } frames.push(run.filter((h) => !h.dead && !h.batted && h.t >= h.warn && h.t < h.warn + h.on).map(cloneP)); }
    if (!part) { best = plan; bs = 1e18; alive = false; }
    /* Mock cel doubles in tests may expose only snapshot/restore; use cel.ahead when available. */
    const fast = !!cel.ahead;
    if (fast) cel.ahead.begin(cel.ents);
    const snap = fast ? cel.ahead.save() : cel.snapshot();
    try {
      for (let n = part; n < PLANS.length; n += parts) {
        const pl = PLANS[n];
        if ((pl[0].X || pl[2].X) && cel.player.dashes < 1) continue;
        if (fast) cel.ahead.restore(snap); else cel.restore(snap);
        let inv = s.p.inv, cost = pl[0].X ? 10 : pl[2].X ? 14 : 0, hit = -1, near = 1e9, was = cel.player.st;
        for (let i = 0; i < LOOK; i++) {
          const k = i < pl[1] ? pl[0] : pl[2]; cel.step(k); if (inv > 0) inv--;
          const p = cel.player, x = p.x * 2, y = p.y * 2 - 10; if (p.st === 2 && was !== 2) inv = Math.max(inv, DASH_INV); was = p.st;
          for (const d of s.drafts) if (Math.abs(x - d.x) < d.w / 2 && y > d.y0 && y < d.y1) cel.put({ sy: -185, dashes: 1 });
          if (hit < 0 && inv <= 0) for (const h of frames[i]) { if (hurts(h, x, y, TUNE.heart / 2, true)) { hit = i; break; } if (hurts(h, x, y, TUNE.heart / 2 + 7, true)) cost += 3; }
          if (G) near = Math.min(near, Math.hypot(Math.max(0, Math.abs(x - G.x) - G.r - 14), Math.max(0, Math.abs(y - G.y) - G.r - 6)) + i * 0.4);
        }
        if (hit < 0) alive = true; else cost += 4000 + (LOOK - hit) * 60;
        cost += G ? near : Math.abs(cel.player.x * 2 - R.cx) * 0.1; cost += dice() * (skill === 'human' ? 30 : 2);
        if (cost < bs) { bs = cost; best = pl; }
      }
    } finally { if (fast) { cel.ahead.restore(snap); cel.ahead.end(); } else cel.restore(snap); cel.done?.(); }
    if (part < parts - 1) return plan;
    doom.asked++; if (!alive && s.p.inv <= 0) doom.doomed++; fear = alive ? 0 : 1;
    return best;
  }
  /** call once a tick, before the kernel steps */
  function move(s: Sim): Move {
    if (skill === 'still') return { keys: {}, swing: false, down: false };
    if (parts > 1) { const n = think(s, turn); turn = (turn + 1) % parts; if (!turn && n !== plan) { plan = n; at = 0; } }
    else if (wait-- <= 0) { const n = think(s, 0); if (n !== plan) { plan = n; at = 0; } wait = EVERY - 1; }
    const k = at < plan[1] ? plan[0] : plan[2]; at++; if (at > 60) at = plan[1] < 60 && (plan[0].J || plan[0].X) ? 0 : at;
    let swing = false, down = false; if (cd > 0) cd--;
    const face = cel.player.facing, x = s.p.x, f = s.p.y + 10, box = reach(x, f, face, false), low = reach(x, f, face, true), G = goal(s);
    if (cd <= 0 && G) {
      const inB = (b: number[]): boolean => G!.x + G!.r > b[0] && G!.x - G!.r < b[2] && G!.y + G!.r > b[1] && G!.y - G!.r < b[3];
      if (inB(box)) swing = true; else if (inB(low) && !s.p.ground) swing = down = true;
      if (swing) cd = skill === 'human' ? 15 : 10;
    }
    return { keys: k, swing, down };
  }
  return { move, doom, get fear() { return fear; } };
}
/** the axe's box from the hero's feet: the numbers of dgn-foes axe() */
export function reach(x: number, y: number, face: number, down: boolean, charged = false): [number, number, number, number] {
  const w = charged ? 48 : 34;
  return down ? [x - (charged ? 26 : 16), y - 6, x + (charged ? 26 : 16), y + (charged ? 28 : 22)] : [face > 0 ? x - 2 : x - w, y - (charged ? 44 : 34), face > 0 ? x + w : x + 2, y + 4];
}
