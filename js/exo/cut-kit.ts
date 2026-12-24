/* What every cut uses: easing, flying a machine along a path, the small bangs, the hologram. Lane F4.
   Cuts only write Mech state and events: nothing here can hurt, and the soul is never locked. */
import type { Mech, MechId, Script, TeamId, Tone } from './types.ts';
import { Ctx, TEAM } from './sim.ts';
import { ARM_REST, GAP } from './mech.ts';

export type Pt = [number, number];
export const clamp = (u: number): number => Math.max(0, Math.min(1, u));
export const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
export const smooth = (u: number): number => u * u * (3 - 2 * u);
export const out = (u: number): number => 1 - (1 - u) ** 3;
export const bez = (a: Pt, b: Pt, c: Pt, d: Pt, u: number): Pt => {
  const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [a[0] * k[0] + b[0] * k[1] + c[0] * k[2] + d[0] * k[3], a[1] * k[0] + b[1] * k[1] + c[1] * k[2] + d[1] * k[3]];
};

export const mechs = (c: Ctx, t: TeamId): Mech[] => TEAM[t].map((id: MechId) => c.m(id));

/** a machine as it left the factory, on the box's plane, harmless and out of the weapons' reach until the cut ends */
export function reset(m: Mech): void {
  Object.assign(m, { z: 0, tz: 0, alpha: 1, heat: 0, unstable: 0, dark: 0, jaw: 0, lens: 0, flame: 0.15, stiff: 1, gap: GAP, vx: 0, vy: 0, va: 0, pose: 'idle', poseT: 0, touch: false, alive: false });
  for (const s of m.segs) Object.assign(s, { dead: false, want: 0, open: 0, plate: 0, plateV: 0, spring: 0, force: 0 });
  m.arms.forEach((a, i) => Object.assign(a, { on: true, tx: ARM_REST[i][0], ty: ARM_REST[i][1], k: 0.12, ta: Math.PI / 2, turn: 0.12, charge: 0, kick: 0, glow: 1, swing: -1 }));
}

export function depth(m: Mech, z: number): void { m.z = m.tz = z; }
/** move by hand; turn = face the way it goes */
export function to(m: Mech, x: number, y: number, turn = false): void {
  if (turn && (x !== m.x || y !== m.y)) m.a = Math.atan2(y - m.y, x - m.x);
  m.x = x; m.y = y; m.vx = m.vy = 0;
}
export const face = (c: Ctx, m: Mech, k = 0.2): void => { m.a += Math.atan2(Math.sin(c.aim(m.x, m.y) - m.a), Math.cos(c.aim(m.x, m.y) - m.a)) * k; };

export const stop = (c: Ctx, n: number): void => c.s.emit('hitstop', { n });
/** the white moment: impact frame, ring, warp */
export function whiteOut(c: Ctx, x: number, y: number): void {
  c.flash(1); c.shake(1); c.ring(x, y, 720, 'white'); c.warp(x, y, 520, 44);
  c.s.emit('impact', { x, y, n: 2.6, s: 'boom', tone: 'white' }); c.s.emit('debris', { x, y, n: 30 }); c.sfx('nuke/boom', 1.2);
}
/** one link of the chain reaction; u 0..1 along it */
export function pop(c: Ctx, x: number, y: number, u: number, tone: Tone = 'orange'): void {
  c.burst(x, y, 10 + Math.round(u * 14), 'spark', 0, tone); c.burst(x, y, 4 + Math.round(u * 6), 'shard', 0, 'white');
  c.ring(x, y, 50 + u * 90, tone); c.shake(0.14 + u * 0.3); c.sfx('mine/boom', 0.45 + u * 0.55);
}
/** something burning passes the box's floor: it lights it and leaves a mark */
export function floorLight(c: Ctx, x: number): void {
  const y = c.s.rect.AY + c.s.rect.AH, X = Math.max(c.s.rect.AX + 30, Math.min(c.s.rect.AX + c.s.rect.AW - 30, x));
  c.s.emit('scar', { x: X, y, a: 0, n: 130, tone: 'orange' }); c.burst(X, y, 12, 'ember', -Math.PI / 2, 'orange'); c.shake(0.2);
}

/** where the hologram stands: right of the box, high */
export const HOLO: Pt = [1120, 215];
export function holoOn(c: Ctx, x = HOLO[0], y = HOLO[1]): void {
  const d = c.m('draedon'); reset(d); d.on = true; depth(d, 0.35); to(d, x, y); d.a = Math.PI / 2; c.pose(d, 'holo');
  c.sfx('holo/in'); c.burst(x, y + 40, 16, 'pixel', -Math.PI / 2, 'cyan'); c.ring(x, y, 90, 'cyan');
}
/** flickers, breaks into pixels, gone */
export function* holoOff(c: Ctx): Script {
  const d = c.m('draedon'); if (!d.on) return;
  c.sfx('holo/break', 0.7);
  for (const on of [false, true, false, true]) { d.on = on; yield 3; }
  c.burst(d.x, d.y, 24, 'pixel', 0, 'cyan'); d.on = false;
}
