/* The machines as moving things: the worm's follow and whip, Ares' arms, depth and glow.
   Attack scripts write intent (x/y/a, want, tx/ty, ta, tz); this turns it into motion every tick. No drawing.
   Worm: WotM HadesBodyBehavior.cs:238-291. Arms: WotM AresHand.cs / AresBodyEternity.cs. */
import type { Arm, Gun, Mech, MechId, Seg } from './types.ts';
import { turnTo } from './hz.ts';

export const SEGS = 30, GAP = 76;
/** WotM rest offsets, back left / front left / front right / back right */
export const ARM_REST = [[-430, 50], [-280, 224], [280, 224], [430, 50]];
export const OPEN_RATE = 0.0285, CLOSE_RATE = 0.067, VULN = 0.75;

export function makeMech(id: MechId): Mech {
  const m: Mech = {
    id, team: id === 'artemis' || id === 'apollo' ? 'twins' : id, alive: false, on: false,
    x: 640, y: -400, vx: 0, vy: 0, a: 0, va: 0, z: 0, tz: 0, alpha: 1, heat: 0, hurt: 0, unstable: 0, dark: 0,
    pose: 'idle', poseT: 0, jaw: 0, lens: 0, flame: 0, soft: 1, hitR: 46, touch: false, segs: [], arms: [], stiff: 1, gap: GAP
  };
  if (id === 'thanatos') {
    m.hitR = 44; m.touch = true; m.soft = 0.3;
    for (let i = 0; i < SEGS; i++) m.segs.push({ x: 640, y: -400 - i * GAP, a: Math.PI / 2, open: 0, want: 0, spring: 0, force: 0, plate: 0, plateV: 0, dead: false });
  }
  if (id === 'ares') {
    m.hitR = 84; m.soft = 0.6;
    const g: Gun[] = ['laser', 'tesla', 'plasma', 'gauss'];
    ARM_REST.forEach(([x, y], i) => m.arms.push({ gun: g[i], x: 640 + x, y: -400 + y, vx: 0, vy: 0, tx: x, ty: y, k: 0.12, a: Math.PI / 2, ta: Math.PI / 2, turn: 0.12, charge: 0, kick: 0, on: true, glow: 1, swing: -1 }));
  }
  return m;
}

/** Drop the worm in a line behind its head, so a teleport never leaves a stretched body. */
export function lineUp(m: Mech, a = m.a): void {
  m.a = a;
  m.segs.forEach((s, i) => { s.x = m.x - Math.cos(a) * m.gap * (i + 1); s.y = m.y - Math.sin(a) * m.gap * (i + 1); s.a = a; s.spring = s.force = 0; });
}

export const scaleOf = (m: Mech): number => 1 / (1 + Math.max(-0.4, m.z) * 0.35);

function follow(m: Mech): void {
  const S = m.segs, g = m.gap * scaleOf(m);
  for (let i = S.length - 1; i > 0; i--) {
    const s = S[i];
    s.spring = (s.spring + s.force) * 0.88; s.force *= 0.7;
    S[i - 1].spring += (s.spring - S[i - 1].spring) * 0.99 * (s.spring ? 1 : 0);
  }
  let ax = m.x, ay = m.y, bx = m.x + Math.cos(m.a) * g, by = m.y + Math.sin(m.a) * g;   /* ahead, and the one ahead of it */
  for (const s of S) {
    let dx = s.x - ax, dy = s.y - ay; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const k = m.stiff * 0.055 * 4 / g;
    let ux = dx + (ax - bx) * k - dy * s.spring, uy = dy + (ay - by) * k + dx * s.spring;
    const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    bx = ax; by = ay;
    s.x = ax + ux * g; s.y = ay + uy * g; s.a = Math.atan2(ay - s.y, ax - s.x);
    s.open = s.want > s.open ? Math.min(s.want, s.open + OPEN_RATE) : Math.max(s.want, s.open - CLOSE_RATE);
    s.plate += s.plateV; s.plateV += (-s.plate - s.plateV) * 0.15; if (Math.abs(s.plate) < 0.1 && Math.abs(s.plateV) < 0.1) s.plate = s.plateV = 0;
    ax = s.x; ay = s.y;
  }
}

function arm(m: Mech, r: Arm): void {
  const k = scaleOf(m), c = Math.cos(m.a), s = Math.sin(m.a);
  const X = m.x + (r.tx * c - r.ty * s) * k, Y = m.y + (r.tx * s + r.ty * c) * k;
  r.vx = (r.vx + (X - r.x) * r.k) * 0.62; r.vy = (r.vy + (Y - r.y) * r.k) * 0.62;
  r.x += r.vx; r.y += r.vy;
  r.a = turnTo(r.a, r.ta, r.turn);
  r.kick *= 0.86;
}

export function stepMech(m: Mech): void {
  m.x += m.vx; m.y += m.vy; m.a += m.va; m.poseT++;
  m.z += (m.tz - m.z) * 0.07; if (Math.abs(m.tz - m.z) < 0.01) m.z = m.tz;
  m.hurt = Math.max(0, m.hurt - 0.08);
  if (m.segs.length && m.stiff >= 0) follow(m);          /* stiff < 0: a cut places the links itself (a wreck in pieces) */
  for (const r of m.arms) arm(m, r);
}
