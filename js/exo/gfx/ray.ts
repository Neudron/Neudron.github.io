/* The beams of the dodge rooms (js/exo/walk.ts). The warning is the lane itself: exact width, true length, filling from
   the mouth until it fires; a turning beam shows the floor it will sweep. The beam ignites, runs, splashes where it
   lands and breaks up as it cools. Exo's own fight keeps its beams (hazards.ts). */
import type { Graphics } from 'pixi.js';
import type { Hz, Tone } from '../types.ts';
import { beamW, fadeU, warnU } from '../hz.ts';
import type { WalkSim } from '../walk.ts';
import type { Stage } from './stage.ts';
import { PAL, RAMPS } from './shaders.ts';

const KIND: Record<string, number> = { light: 1, fire: 2, lens: 1 };
const FAN = 1.1, STEP = 0.05;   /* radians of a sweep that are shown, and how fine */
const rnd = (n: number): number => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
const even = (v: number): number => Math.round(v / 2) * 2;

export interface RayTools {
  tele: Graphics; front: Graphics;
  body(x: number, y: number, a: number, len: number, w: number, glow: boolean, time: number, fade: number, seed: number, kind: number, age: number, open: number, tone: Tone): void;
}

export function rayPainter(T: RayTools): { warn(h: Hz, s: WalkSim, st: Stage, time: number): void; live(h: Hz, s: WalkSim, st: Stage, time: number): void } {
  const fans = new Map<number, number[]>(), lit = new Map<number, number>();
  /** a chevron of whole pixels' size, pointing along a */
  function tick(g: Graphics, x: number, y: number, a: number, r: number, color: number, alpha: number, width = 2): void {
    const c = Math.cos(a), n = Math.sin(a);
    g.moveTo(x - c * r - n * r, y - n * r + c * r).lineTo(x, y).lineTo(x - c * r + n * r, y - n * r - c * r).stroke({ color, width, alpha });
  }
  function quad(g: Graphics, x: number, y: number, c: number, n: number, d0: number, d1: number, hw: number, color: number, alpha: number): void {
    g.poly([x + c * d0 - n * hw, y + n * d0 + c * hw, x + c * d1 - n * hw, y + n * d1 + c * hw, x + c * d1 + n * hw, y + n * d1 - c * hw, x + c * d0 + n * hw, y + n * d0 - c * hw]).fill({ color, alpha });
  }
  /** does it end on something, or in the air? */
  function lands(h: Hz, s: WalkSim): boolean {
    const x = h.x + Math.cos(h.a) * (h.len + 6), y = h.y + Math.sin(h.a) * (h.len + 6), q = s.rect;
    return s.solid(x, y) || x <= q.AX || x >= q.AX + q.AW || y <= q.AY || y >= q.AY + q.AH;
  }
  /** the ground a turning beam is about to cover, pillars' shadows and all */
  function sweep(h: Hz, s: WalkSim, u: number, time: number, col: number, hot: number): void {
    const cap = h.on <= 240 ? Math.PI : FAN, turn = Math.max(-cap, Math.min(cap, h.va * h.on)), dir = Math.sign(turn);
    let p = fans.get(h.id);
    if (!p) {
      if (fans.size > 40) fans.clear();
      p = [h.x, h.y]; const n = Math.max(2, Math.ceil(Math.abs(turn) / STEP));
      for (let i = 0; i <= n; i++) { const a = h.a + turn * i / n, d = s.ray(h.x, h.y, a, 1400); p.push(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d); }
      fans.set(h.id, p);
    }
    T.tele.poly(p).fill({ color: col, alpha: 0.09 + 0.1 * u });
    const last = p.length - 2; T.tele.moveTo(h.x, h.y).lineTo(p[last], p[last + 1]).stroke({ color: col, width: 2, alpha: 0.25 + 0.35 * u });
    for (let r = 90; r < h.len + 200; r += 110) for (let k = 0; k < 3; k++) {
      const w = (time * 0.9 + k / 3) % 1, a = h.a + turn * w; if (s.ray(h.x, h.y, a, r + 20) < r) continue;
      tick(T.tele, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, a + dir * Math.PI / 2, 8, hot, (0.55 + 0.45 * u) * Math.sin(w * Math.PI));
    }
  }

  function warn(h: Hz, s: WalkSim, st: Stage, time: number): void {
    const u = warnU(h), g = T.tele, hw = h.w / 2, c = Math.cos(h.a), n = Math.sin(h.a), ramp = RAMPS[h.tone].hex, soon = h.warn - h.t <= 8;
    const edge = soon ? PAL.bone : ramp[1], run = h.len * Math.min(1, u * u * (3 - 2 * u) * 1.04);
    if (h.va && h.on > 20) sweep(h, s, u, time, ramp[1], ramp[0]);
    /* the lane, whole from its first frame; the light creeps down it and fires when it arrives */
    quad(g, h.x, h.y, c, n, 0, h.len, hw, ramp[2], 0.2 + 0.14 * u);
    quad(g, h.x, h.y, c, n, 0, run, hw, ramp[1], soon ? 0.42 : 0.1 + 0.2 * u);
    for (const s of [-1, 1]) g.moveTo(h.x - n * hw * s, h.y + c * hw * s).lineTo(h.x + c * h.len - n * hw * s, h.y + n * h.len + c * hw * s);
    g.moveTo(h.x + c * h.len - n * hw, h.y + n * h.len + c * hw).lineTo(h.x + c * h.len + n * hw, h.y + n * h.len - c * hw).stroke({ color: edge, width: 2, alpha: soon ? 1 : 0.5 + 0.4 * u });
    if (!soon) quad(g, h.x, h.y, c, n, Math.max(0, run - 6), run, hw, ramp[0], 0.85);
    const gap = 56, size = Math.max(4, Math.min(9, hw * 0.45));
    for (let d = (time * 120) % gap; d < h.len - 8; d += gap) if (d > 10) tick(g, h.x + c * d, h.y + n * d, h.a, size, d < run ? ramp[0] : ramp[1], d < run ? 0.75 : 0.35);
    /* the mouth draws breath */
    const R = hw * 0.5 + 4 + (1 - u) * 26;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + time * 2.4; g.rect(even(h.x + Math.cos(a) * R) - 2, even(h.y + Math.sin(a) * R) - 2, 4, 4).fill({ color: i % 2 ? ramp[0] : PAL.bone, alpha: 0.4 + 0.6 * u }); }
    g.circle(even(h.x), even(h.y), 2 + u * hw * 0.5).fill({ color: soon ? PAL.bone : ramp[0], alpha: 0.9 });
    st.light(h.x, h.y, 60 + 70 * u, h.tone, 0.25 + 0.5 * u);
  }

  function live(h: Hz, s: WalkSim, st: Stage, time: number): void {
    const age = h.t - h.warn, f = fadeU(h), cooling = age >= h.on, w = cooling ? h.w * (0.5 + 0.5 * f) : beamW(h); if (h.len <= 1 || f <= 0) return;
    const c = Math.cos(h.a), n = Math.sin(h.a), ex = h.x + c * h.len, ey = h.y + n * h.len, ramp = RAMPS[h.tone].hex, hit = lands(h, s), kind = KIND[h.skin] || 0;
    T.body(h.x, h.y, h.a, h.len, w, false, time, f, h.seed, kind, age, hit ? 0 : 1, h.tone);
    T.body(h.x, h.y, h.a, h.len, h.w * 2.6 + 18, true, time, f, h.seed, kind, age, hit ? 0 : 1, h.tone);

    /* once: it strikes, and once: it lets go */
    const seen = lit.get(h.id) || 0, along = (k: number, step: number, o: any) => { for (let d = step / 2; d < h.len; d += step) st.parts.add(k ? 'ember' : 'spark', h.x + c * d - n * (Math.random() - 0.5) * h.w, h.y + n * d + c * (Math.random() - 0.5) * h.w, { tone: h.tone, n: 1, ...o }); };
    if (!seen && age < 8) {
      if (lit.size > 80) lit.clear();
      lit.set(h.id, 1); along(0, 46, { v: 3.4, life: 14, size: 1 });
      if (hit) { st.parts.add('spark', ex, ey, { a: h.a + Math.PI, spread: 2.6, v: 8, n: 12, life: 22, tone: h.tone }); st.parts.add('ring', ex, ey, { size: 14 + h.w * 0.7, life: 12, tone: h.tone }); }
    }
    if (cooling && seen < 2) { lit.set(h.id, 2); along(1, 26, { v: 1.3, life: 34, g: -0.03 }); }

    /* the mouth: a hot bead in a turning cross */
    const flick = 0.85 + 0.3 * rnd(h.id * 7 + (h.t >> 1)), m = Math.max(5, w * (kind === 2 ? 0.4 : 0.62)) * flick * f, bx = even(h.x), by = even(h.y);
    if (!cooling) {
      for (let i = 0; i < 4; i++) { const a = time * 3 + i * Math.PI / 2, r = m * (i % 2 ? 1.5 : 2.1); T.front.poly([bx + Math.cos(a) * r, by + Math.sin(a) * r, bx - Math.sin(a) * m * 0.34, by + Math.cos(a) * m * 0.34, bx + Math.sin(a) * m * 0.34, by - Math.cos(a) * m * 0.34]).fill({ color: ramp[0], alpha: 1 }); }
      T.front.circle(bx, by, m * 0.92).fill(ramp[1]).circle(bx, by, m * 0.62).fill(PAL.core);
    }
    /* where it lands: a splash that never holds still */
    if (hit) {
      const roll = h.t >> 1, r = Math.max(6, w * 0.6), back = h.a + Math.PI, x = even(ex - c * 2), y = even(ey - n * 2);
      for (let i = 0; i < 9; i++) {
        const a = back + (i - 4) * 0.36 + (rnd(h.id + i * 5 + roll) - 0.5) * 0.3, l = r * (1.1 + 1.7 * rnd(h.id * 3 + i * 11 + roll)) * f, k = r * 0.24;
        T.front.poly([x + Math.cos(a) * l, y + Math.sin(a) * l, x - Math.sin(a) * k, y + Math.cos(a) * k, x + Math.sin(a) * k, y - Math.cos(a) * k]).fill({ color: i % 3 ? ramp[1] : ramp[0], alpha: f });
      }
      T.front.circle(x, y, r * 0.95 * flick * f).fill({ color: ramp[0], alpha: f }).circle(x, y, r * 0.6 * flick * f).fill({ color: PAL.core, alpha: f });
      if (!cooling && h.t % 2 === 0) st.parts.add('spark', x, y, { a: back, spread: 2.4, v: 5.5, life: 16, tone: h.tone, n: 1 });
      if (!cooling && h.t % 7 === 0) st.parts.add('ember', x, y, { a: back, spread: 2, v: 1.6, life: 30, tone: h.tone, n: 1 });
      st.light(x, y, Math.max(90, h.w * 3), h.tone, 0.95 * f);
    }
    for (let d = 0; d < h.len; d += 130) st.light(h.x + c * d, h.y + n * d, Math.max(100, h.w * 3.4), h.tone, (age < 6 ? 1.2 : 0.8) * f);
  }
  return { warn, live };
}
