/* SPEC-LOOK "Effects". One function per effect for a kind to call; drawFx() (skins.ts runs it once a frame) shows them.
   Every particle is a function of its age, the pools never grow, nothing allocates per frame. All of it goes through the Stage, so the lamps light it like stone.
   Reduced motion: the Stage's clock stands at 0 and none of this is drawn. */
import { BONE_D, HOLE, box, hash, put, veil } from './paint.ts';
import { TONES } from './bake.ts';
import * as MAP from '../map.ts';
import type { Skin, Stage } from './skins.ts';
import type { Live } from '../types.ts';
export { glow as standFlare } from '../kinds/stand.ts';   /* "stand lit": the radius over 18 f with its 8% overshoot; the flame grows with it (layer.ts burn) */

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer4 = (x: number, y: number): number => (BAYER4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
const FIRE_C: readonly [number, number, number] = [198, 104, 66];
const mk = (w: number, h: number, ox: number, oy: number, paint: () => void): Skin => ({ w, h, ox, oy, paint });
/** Hard 9x9 px Bayer-dithered flame disc (SPEC-LOOK: glow = the 9 px disc, never bigger, no smooth radial blur). */
export const FLAME_DISC: Skin = mk(9, 9, 4, 7, () => {
  for (let j = -7; j <= 1; j++) for (let i = -4; i <= 4; i++) {
    const d = Math.hypot(i, j + 3);
    if (d <= 2.3) veil(i, j, FIRE_C, 0.28);
    else if (d <= 4.3 && bayer4(i + 4, j + 7) < (4.3 - d) / 2.2) veil(i, j, FIRE_C, 0.18);
  }
});
const DUST = [mk(1, 1, 0, 0, () => put(0, 0, BONE_D, 0, -0.5, 1, 1, 0.2)), mk(2, 2, 1, 1, () => box(-1, -1, 2, 2, BONE_D))];
const MOTE = mk(1, 1, 0, 0, () => put(0, 0, [196, 204, 236], 0, -0.3, 1, 1, 0.12));
const DROP = mk(1, 4, 0, 3, () => { for (let j = 0; j < 4; j++) veil(0, j - 3, [150, 184, 200], 0.35 + j * 0.2); });
const EYE = mk(5, 2, 2, 1, () => { for (const x of [-2, 1]) { put(x, -1, [236, 226, 210], 0, 0, 1, 3, 1); put(x + 1, -1, [236, 226, 210], 0, 0, 1, 3, 1); } });
const WISP = [mk(3, 5, 1, 4, () => box(-1, -4, 3, 5, HOLE, 1, 3)), mk(1, 3, 0, 2, () => box(0, -2, 1, 3, HOLE, 1, 3))];
/* chunks of a zone's own stone, three sizes, made once */
const stones = new Map<number, Skin>();
function stone(zone: number, size: number): Skin {
  const key = zone * 4 + size; let s = stones.get(key);
  if (!s) { const w = 4 + size * 3, h = 3 + size * 2, t = TONES[zone < 0 ? 10 : Math.min(10, zone)]; stones.set(key, s = mk(w, h, w >> 1, h >> 1, () => { box(-(w >> 1), -(h >> 1), w, h, t.stone[size], 1, 1); box(-(w >> 1), -(h >> 1), w - 2, 1, t.v, 1, 1); })); }
  return s;
}

const N = 40, C = 24, D = 4;
/* dust: x, y, vx, vy, g, born, life */
const dust = new Float32Array(N * 7), chunk = new Float32Array(C * 7), drops = new Float32Array(D * 4), shades = new Float32Array(D * 3);
const chunkSkin: (Skin | null)[] = new Array(C).fill(null);
let now = 0, nd = 0, nc = 0, np = 0, ns = 0, seed = 0;
export function clearFx(): void { dust.fill(0); chunk.fill(0); drops.fill(0); shades.fill(0); chunkSkin.fill(null); }
const rnd = (i: number): number => hash(seed, i, 91);
function mote(x: number, y: number, vx: number, vy: number, g: number, life: number): void {
  const o = (nd++ % N) * 7;
  dust[o] = x; dust[o + 1] = y; dust[o + 2] = vx; dust[o + 3] = vy; dust[o + 4] = g; dust[o + 5] = now; dust[o + 6] = life;
}

/** landing from over 6 tiles: 6 dust px each side, 14 f. x, y = his feet, world px */
export function landDust(x: number, y: number, fallTiles: number): void {
  if (fallTiles <= 6) return; seed++;
  for (let i = 0; i < 12; i++) { const s = i & 1 ? 1 : -1; mote(x + s * (3 + rnd(i) * 5), y - 1, s * (0.6 + rnd(i + 20) * 1.5), -rnd(i + 40) * 0.7, 0.035, 14); }
}
/** a bell rang: dust comes off the stone over it. ceil = world px of that stone */
export function bellDust(x: number, ceil: number): void {
  seed++;
  for (let i = 0; i < 14; i++) mote(x + rnd(i) * 56 - 28, ceil + rnd(i + 20) * 6, (rnd(i + 40) - 0.5) * 0.15, 0.3 + rnd(i + 60) * 0.7, 0.012, 34 + rnd(i + 80) * 20);
}
/** a floor or wall breaks: chunks of its own stone (max 24) and dust to both sides. Tiles, inclusive; zone = whose stone */
export function floorBreak(x0: number, y0: number, x1: number, y1: number, zone: number): void {
  seed++; const w = (x1 - x0 + 1) * 16, h = (y1 - y0 + 1) * 16, n = Math.min(8, (x1 - x0 + 1) * (y1 - y0 + 1) * 2);
  for (let i = 0; i < n; i++) {
    const x = x0 * 16 + rnd(i) * w, y = y0 * 16 + rnd(i + 30) * h, tx = Math.max(0, Math.min(MAP.W - 1, x >> 4)); let ty = y1 + 1; while (ty < MAP.H - 1 && !MAP.solid(MAP.g[ty][tx])) ty++;
    const k = nc++ % C, o = k * 7;
    chunk[o] = x; chunk[o + 1] = y; chunk[o + 2] = (rnd(i + 60) - 0.5) * 1.8; chunk[o + 3] = -rnd(i + 90) * 1.2; chunk[o + 4] = ty * 16 - 2; chunk[o + 5] = now; chunk[o + 6] = 100;
    chunkSkin[k] = stone(zone, (rnd(i + 120) * 3) | 0);
  }
  for (let i = 0; i < 6; i++) { const s = i & 1 ? 1 : -1; mote(x0 * 16 + (s > 0 ? w : 0), y1 * 16 + 4 + rnd(i) * 10, s * (0.5 + rnd(i + 5)), -rnd(i + 9) * 0.4, 0.015, 26); }
}
/** a drop lets go at (x, y): 5 px a tick down to floor, a ring of 3 px if that is water */
export function drip(x: number, y: number, floor: number, wet: boolean): void {
  const o = (np++ % D) * 4;
  drops[o] = x; drops[o + 1] = y; drops[o + 2] = wet ? -floor : floor; drops[o + 3] = now;
}
/** a shade ends: it thins upward in 14 f, the eyes last. x = its middle, y = its foot */
export function shadeEnd(x: number, y: number): void {
  const o = (ns++ % D) * 3;
  shades[o] = x; shades[o + 1] = y; shades[o + 2] = now;
}
/** 12 motes in the shaft's moonlight, 0.1 px a tick; (x, y) = the middle of the top of the shaft */
export function shaftMotes(s: Stage, x: number, y: number): void {
  for (let i = 0; i < 12; i++) { const q = (hash(i, 3, 92) * 240 + s.t * 0.1) % 240; s.put(MOTE, x + Math.round(hash(i, 4, 92) * 56 - 28 + Math.sin(s.t / 90 + i * 2) * 3), y + Math.round(q)); }
}

/* what breaks without a kind saying so: skins.ts hands every standing piece in here, and the frame it is gone it breaks */
const watched: (Live | null)[] = [];
export function watchBreak(e: Live): void { if (e.watched) return; e.watched = true; const i = watched.indexOf(null); if (i < 0) watched.push(e); else watched[i] = e; }
let waterAt = 1e9, waterSeen = -1, waterTick = -1, waterX0 = 49 * 16, waterX1 = 122 * 16;
/** the cistern's line, world px (water / rafts tell it); optional x bounds scope submersion checks to the cistern pool */
export function waterLine(y: number, x0?: number, x1?: number, tick?: number): void {
  waterAt = y;
  waterSeen = now;
  if (tick !== undefined) waterTick = tick;
  if (x0 !== undefined) waterX0 = x0;
  if (x1 !== undefined) waterX1 = x1;
}
/** clears the active cistern waterline when drained */
export function waterClear(): void { waterAt = 1e9; waterSeen = -1; waterTick = -1; }
/** true when a world wick at (x, y) sits below the currently active cistern waterline */
export function submergedAt(x: number, y: number, tick?: number): boolean {
  if (waterAt >= 1e8 || x < waterX0 || x >= waterX1 || y < waterAt) return false;
  if (tick !== undefined && waterTick >= 0) return tick === waterTick || Math.abs(tick - waterTick) <= 2;
  return waterSeen >= 0 && Math.abs(now - waterSeen) <= 2;
}

const DRIPS = MAP.props.filter((p) => p.t === 'drips'), MOONS = MAP.lamps.filter((l) => l.kind === 'moon' && l.y > 15);
/** once a frame */
export function drawFx(s: Stage): void {
  const was = now; now = s.t; if (!now) return;
  if (now < was || now - was > 600) { clearFx(); watched.length = 0; }
  for (let i = 0; i < watched.length; i++) {
    const e = watched[i];
    if (e?.dead) {
      watched[i] = null;
      const ex = e.x | 0, ey = e.y | 0;
      const z = s.zone ? s.zone(ex, ey) : (MAP.zone[ey]?.[ex] ?? 10);
      floorBreak(ex, ey, ex + (e.w || 1) - 1, ey + (e.h || 1) - 1, z < 0 ? 10 : z);
    }
  }
  for (let i = 0; i < DRIPS.length; i++) {
    const p = DRIPS[i]; if (Math.floor((now + i * 47) / 96) === Math.floor((was + i * 47) / 96)) continue;
    const x = p.x * 16 + 8, top = s.ceiling(p.x, p.y + 2), wet = now - waterSeen < 2 && waterAt > top; let ty = top >> 4; while (ty < MAP.H - 1 && !MAP.solid(MAP.g[ty][p.x])) ty++;
    drip(x, top, wet ? waterAt : ty * 16, wet);
  }
  for (let i = 0; i < MOONS.length; i++) shaftMotes(s, MOONS[i].x * 16 + 8, MOONS[i].y * 16);
  for (let i = 0; i < N * 7; i += 7) {
    const a = now - dust[i + 5], life = dust[i + 6]; if (a < 0 || a >= life) continue;
    s.put(DUST[a < life * 0.5 && i % 3 === 0 ? 1 : 0], Math.round(dust[i] + dust[i + 2] * a * (1 - a / (2 * life))), Math.round(dust[i + 1] + dust[i + 3] * a + dust[i + 4] * a * a / 2));
  }
  for (let i = 0, k = 0; k < C; i += 7, k++) {
    const a = now - chunk[i + 5], sk = chunkSkin[k]; if (!sk || a < 0 || a >= chunk[i + 6]) continue;
    const fl = chunk[i + 4], vy = chunk[i + 3], y0 = chunk[i + 1], land = (-vy + Math.sqrt(vy * vy + 0.44 * Math.max(0, fl - y0))) / 0.22, t = Math.min(a, land);
    s.put(sk, Math.round(chunk[i] + chunk[i + 2] * t), Math.round(Math.min(fl, y0 + vy * t + 0.11 * t * t)));
  }
  for (let i = 0; i < D * 4; i += 4) {
    const floor = Math.abs(drops[i + 2]), a = now - drops[i + 3]; if (a < 0 || !floor) continue;
    const y = drops[i + 1] + a * 5, x = drops[i];
    if (y < floor) { s.put(DROP, x, Math.round(y)); continue; }
    const q = a - (floor - drops[i + 1]) / 5; if (q >= 12) continue;
    const r = 1 + ((q / 4) | 0);   /* 1, 2, 3 px */
    if (drops[i + 2] < 0) { s.put(DUST[0], x - r, floor - 1); s.put(DUST[0], x + r, floor - 1); if (q < 4) s.put(DUST[0], x, floor - 3); }
    else if (q < 6) { s.put(DUST[0], x - r, floor - 1 - r); s.put(DUST[0], x + r, floor - 1 - r); }
  }
  for (let i = 0; i < D * 3; i += 3) {
    const a = now - shades[i + 2], x = shades[i], y = shades[i + 1]; if (a < 0 || a >= 18 || !x) continue;
    if (a < 14) for (let k = 0; k < 14 - a; k++) s.put(WISP[k < 7 - a / 2 ? 0 : 1], x + Math.round(hash(k, 1, 93) * 14 - 7 + Math.sin(a / 3 + k) * 2), Math.round(y - hash(k, 2, 93) * 28 - a * (1 + hash(k, 3, 93) * 2)));
    s.put(EYE, x, Math.round(y - 24 - a * 0.7));
  }
}
