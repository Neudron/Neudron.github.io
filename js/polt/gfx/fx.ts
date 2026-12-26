/* Sparks, ectoplasm, rings, the shock wave, the column of light, the updraft, the impact frame: everything an event (s.ev) asks for. Lane G3.
   Wave and light after Infernum Mode's PolterghastWave and Light (MIT).
   Fixed pools, nothing allocated per frame; time is the sim's tick, so a hit-stop holds the sparks too. */
import type { Ev } from '../../exo/types.ts';
import { R } from '../types.ts';
import { closePoltAudio, poltSound } from '../audio.ts';
import * as A from './hz-art.ts';
import type { View } from './draw.ts';

const INK = '#0B0A12', BONE = '#F6F0E2', TEAL = '#7FE8F8', TAU = Math.PI * 2;
const N = 360;
/* particle kinds: streak spark, falling stone, water drop, rising ectoplasm, thrown ectoplasm, dust puff, freed soul */
const SPARK = 0, SHARD = 1, WATER = 2, WISP = 3, ECTO = 4, PUFF = 5, SOUL = 6;
/* two-tone by colour set: bone, gold, cyan, pink */
const COL = [[BONE, '#8C829A'], ['#FFF1B0', '#96702A'], [TEAL, '#1C7CA8'], ['#FFE8F4', '#FF4A90']];
const X = new Float32Array(N), Y = new Float32Array(N), VX = new Float32Array(N), VY = new Float32Array(N), T = new Float32Array(N), L = new Float32Array(N);
const KIND = new Uint8Array(N), SET = new Uint8Array(N);
let head = 0, seed = 1, last = 0;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const range = (a: number, b: number): number => a + (b - a) * rnd();

const RINGS = Array.from({ length: 10 }, () => ({ x: 0, y: 0, r: 0, t: 1, life: 0, flat: false, set: 0 }));
let ringAt = 0;
const flash = { a: 0, col: BONE };
const wave = { x: 0, y: 0, t: 80 };
/* ask: an event wants the light; it is stood where he is at the next draw */
const beam = { x: 0, t: 40, ask: false };
const frame = { at: -1e9, x: 0, y: 0 };

function add(kind: number, set: number, x: number, y: number, vx: number, vy: number, life: number): void {
  const i = head; head = (head + 1) % N;
  KIND[i] = kind; SET[i] = set; X[i] = x; Y[i] = y; VX[i] = vx; VY[i] = vy; T[i] = 0; L[i] = life;
}
function ring(x: number, y: number, r: number, set = 0, life = 18, flat = false): void {
  const o = RINGS[ringAt]; ringAt = (ringAt + 1) % RINGS.length; o.x = x; o.y = y; o.r = r; o.t = 0; o.life = life; o.flat = flat; o.set = set;
}
/** n things from (x, y) toward a, within spread */
function spray(kind: number, set: number, x: number, y: number, n: number, a: number, spread: number, v0: number, v1: number, life: number): void {
  for (let i = 0; i < n; i++) { const d = a + range(-spread, spread), v = range(v0, v1); add(kind, set, x + range(-3, 3), y + range(-3, 3), Math.cos(d) * v, Math.sin(d) * v, life * range(0.65, 1.25)); }
}
/** ectoplasm thrown about: cyan, purple and white in turn */
function ecto(x: number, y: number, n: number, a: number, spread: number, v0: number, v1: number, life: number, kind = ECTO): void {
  for (let i = 0; i < n; i++) { const d = a + range(-spread, spread), v = range(v0, v1); add(kind, i % 5 === 4 ? 2 : i % 2, x + range(-4, 4), y + range(-4, 4), Math.cos(d) * v, Math.sin(d) * v, life * range(0.65, 1.3)); }
}
/** a sheet of dust along the floor, both ways */
function dust(x: number): void {
  for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1, v = range(0.6, 7.5); add(PUFF, 0, x + s * range(4, 34), R.y1 - range(4, 12), s * v, -range(0.2, i % 5 ? 1.1 : 2.6), range(28, 62)); }
  spray(SHARD, 0, x, R.y1 - 6, 14, -Math.PI / 2, 1.2, 2, 5, 40);
}
const quiet = (NEU: any, reduced: boolean): boolean => reduced || !!NEU?.motion?.calmFlash?.();
function impactFrame(NEU: any, x: number, y: number): void { if (!quiet(NEU, false)) { frame.at = performance.now(); frame.x = x; frame.y = y; } }
function flare(NEU: any, col: string, a: number): void { if (!quiet(NEU, false)) { flash.col = col; flash.a = Math.min(0.24, a); } }

function impact(NEU: any, e: Ev): void {
  const x = e.x, y = e.y, k = Math.max(0.5, e.n || 1);
  switch (e.s) {
    case 'hit': spray(SPARK, 0, x, y, 3 + Math.round(k * 4), -Math.PI / 2, Math.PI, 1.5, 4, 14); ecto(x, y, 5 + Math.round(k * 6), -Math.PI / 2, 2.4, 1, 3.6, 26); ring(x, y, 12 + k * 8, 2, 8); break;
    case 'cut':                                                  /* the leg bursts: ectoplasm everywhere */
      ecto(x, y, 26, -Math.PI / 2, 2.6, 1.4, 5.2, 46);
      spray(SPARK, 1, x, y, 16, 0, Math.PI, 2, 5.5, 20); ring(x, y, 40, 1, 14); ring(x, y, 70, 0, 22); flare(NEU, '#C79A38', 0.12); break;
    case 'bat': spray(SPARK, 1, x, y, 14, 0, Math.PI, 2.5, 6, 16); ring(x, y, 34, 1, 12); break;
    case 'pop': ecto(x, y, 12, 0, Math.PI, 0.8, 2.6, 22); spray(SPARK, 2, x, y, 6, 0, Math.PI, 1.5, 3, 12); ring(x, y, 22, 2, 10); break;
    case 'fall': if (e.n >= 3) ecto(x, y, 60, 0, Math.PI, 1.5, 6.5, 60);   /* dust and ring come with the landing; a 3 is the last blow */
      
      impactFrame(NEU, x, y); if (e.n >= 3) { spray(SPARK, 0, x, y, 40, 0, Math.PI, 2, 8, 40); ring(x, y, 200, 0, 40); } break;
    case 'hurt': spray(SPARK, 3, x, y, 14, 0, Math.PI, 2, 5, 18); ring(x, y, 26, 3, 10); flare(NEU, '#8E1F22', 0.2); break;
    case 'boom': spray(SPARK, 1, x, y, 26, 0, Math.PI, 2, 7, 24); spray(SHARD, 0, x, y, 8, -Math.PI / 2, 1.4, 2, 4.5, 30); ring(x, y, 60, 1, 16); ring(x, y, 110, 0, 26); flare(NEU, '#C79A38', 0.16); break;
  }
}

export function onEvent(NEU: any, e: Ev): void {
  poltSound(NEU, e);
  if (e.k === 'sfx' && (e.s === 'geyser/burst' || e.s === 'flower/open')) beam.ask = true;
  if (e.k === 'impact') impact(NEU, e);
  else if (e.k === 'burst') {
    const n = Math.min(48, e.n || 8), a = e.a || 0;
    if (e.s === 'shard') spray(SHARD, 0, e.x, e.y, n, a, 0.95, 1.2, 4.2, n < 8 ? 18 : 34);
    else if (e.s === 'water') spray(WATER, 2, e.x, e.y, n, a, 0.6, 1.2, 3.8, 30);
    else if (e.s === 'skull') spray(SOUL, 2, e.x, e.y, n, -Math.PI / 2, 0.5, 1.4, 3.4, 110);
    else if (e.s === 'soul') ecto(e.x, e.y, n, a || -Math.PI / 2, a ? 0.7 : Math.PI, 0.4, 1.8, 30, WISP);
    else { spray(SPARK, 2, e.x, e.y, n, a, a ? 0.35 : Math.PI, 1.6, 4.5, 16); ecto(e.x, e.y, n >> 1, a, a ? 0.5 : Math.PI, 0.6, 2.2, 24); }
  } else if (e.k === 'ring') {
    if (e.s === 'wave') { wave.x = e.x; wave.y = e.y; wave.t = 0; NEU.juice?.hit?.('large'); return; }
    ring(e.x, e.y, e.n || 80, e.y > R.y1 - 30 ? 0 : 2, 22);
    if (e.y > R.y1 - 30) { ring(e.x, R.y1 - 3, (e.n || 80) * 1.4, 0, 30, true); dust(e.x); }
  } else if (e.k === 'flash') flare(NEU, e.tone === 'red' ? '#8E1F22' : e.tone === 'gold' ? '#96702A' : e.tone === 'cyan' ? '#2F6E6C' : '#B4A996', (e.n || 0.5) * 0.3);
  else if (e.k === 'cue' && e.s === 'heart' && e.n === 2) impactFrame(NEU, e.x, e.y);   /* only a phase change that is seen sends it */
}

function parts(c: any, dt: number): void {
  for (let i = 0; i < N; i++) {
    if (T[i] >= L[i]) continue;
    const k = KIND[i];
    if (dt) {
      T[i] += dt; if (T[i] >= L[i]) continue;
      for (let s = 0; s < dt; s++) {
        if (k === SHARD) VY[i] += 0.22; else if (k === WATER) VY[i] += 0.16;
        else if (k === ECTO) { VY[i] += 0.11; VX[i] *= 0.95; }
        else if (k === SOUL) { VY[i] = Math.max(-3.2, VY[i] - 0.02); VX[i] = VX[i] * 0.98 + Math.sin((T[i] + i * 9) * 0.09) * 0.07; }
        else if (k === WISP) { VY[i] -= 0.04; VX[i] = VX[i] * 0.93 + Math.sin((T[i] + i) * 0.4) * 0.12; }
        else if (k === PUFF) { VX[i] *= 0.9; VY[i] *= 0.96; }
        else { VX[i] *= 0.9; VY[i] *= 0.9; }
        X[i] += VX[i]; Y[i] += VY[i];
        if ((k === SHARD || k === ECTO) && Y[i] > R.y1 - 3 && VY[i] > 0) { Y[i] = R.y1 - 3; VY[i] *= -0.35; VX[i] *= 0.6; }
      }
    }
    const u = T[i] / L[i], x = Math.round(X[i]), y = Math.round(Y[i]), col = COL[SET[i]];
    if (k === PUFF) { c.globalAlpha = u < 0.35 ? 0.9 : (1 - u) * 1.38; const cv = A.puff(Math.round(4 + u * 7) + (i % 3)); c.drawImage(cv, x - (cv.width >> 1), y - (cv.width >> 1)); c.globalAlpha = 1; continue; }
    if (k === SOUL) { const cv = A.freed((T[i] >> 3) % 4); if (cv) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = u < 0.1 ? u * 10 : u > 0.7 ? (1 - u) / 0.3 : 1; c.drawImage(cv, x - (cv.width >> 1), y - (cv.width >> 1)); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; } continue; }
    if (k === ECTO || k === WISP) {                                /* a drop with its own little tail, shrinking */
      const r = u < 0.35 ? 2 + (i % 3 === 0 ? 1 : 0) : u < 0.7 ? 2 : 1, cv = A.blob(r, SET[i]), tail = A.blob(Math.max(1, r - 1), SET[i]);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (1 - u) * 0.6; c.drawImage(tail, Math.round(X[i] - VX[i] * 2) - (tail.width >> 1), Math.round(Y[i] - VY[i] * 2) - (tail.width >> 1));
      c.globalAlpha = u > 0.6 ? (1 - u) / 0.4 : 1; c.drawImage(cv, x - (cv.width >> 1), y - (cv.width >> 1));
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; continue;
    }
    c.fillStyle = col[u < 0.5 ? 0 : 1];
    if (k === SPARK) {                                            /* a short stroke along its flight, 2 px thick */
      const s = u < 0.4 ? 1.6 : 0.8;
      c.fillRect(x, y, 2, 2); c.fillRect(Math.round(x - VX[i] * s * 0.5), Math.round(y - VY[i] * s * 0.5), 2, 2); if (u < 0.6) c.fillRect(Math.round(x - VX[i] * s), Math.round(y - VY[i] * s), 2, 2);
    } else if (k === SHARD) { const w = 2 + (i % 2), h = 2 + (i % 3 ? 0 : 1); c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; c.fillStyle = u < 0.6 ? '#B4ADC4' : '#6E6884'; c.fillRect(x, y - 1, w - 1, 1); c.fillRect(x - 1, y, w, h - 1); c.fillStyle = '#3A3550'; c.fillRect(x - 1 + (i % 2), y - 1 + h, w - 1, 1); c.globalAlpha = 1; }
    else { c.fillRect(x, y - 1, 2, u < 0.6 ? 4 : 2); }
  }
}
/** a shock ring of whole pixels: thick and whole as it leaves, thin and in pieces as it dies; only inside the room */
function rings(c: any, dt: number): void {
  for (const o of RINGS) {
    if (o.t >= o.life) continue;
    o.t += dt;
    const u = Math.min(1, o.t / o.life), e = 1 - (1 - u) * (1 - u), r = o.r * (0.22 + 0.78 * e);
    if (u >= 1) continue;
    const wide = u < 0.25 ? 3 : 2, n = Math.min(260, Math.max(20, Math.round(r * TAU / (u < 0.55 ? wide : 3)))), flat = o.flat ? 0.07 : 1;
    c.globalAlpha = u > 0.55 ? (1 - u) / 0.45 : 1; c.fillStyle = COL[o.set][u < 0.4 ? 0 : 1];
    for (let i = 0; i < n; i++) {
      if (u > 0.45 && (i * 8 / n) % 1 > 0.62) continue;
      const a = i / n * TAU, x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r * flat;
      if (x > R.x0 && x < R.x1 && y > -560 && y < R.y1) c.fillRect(Math.round(x) - 1, Math.round(y) - 1, wide, wide);
    }
  }
  c.globalAlpha = 1;
}
/* the wave's four layers: [how wide the band, how strong]; together they make a soft edge of whole pixels */
const SOFT = [[84, 0.1], [52, 0.13], [24, 0.22], [6, 0.7]];
/** PolterghastWave: a big soft ring, cyan turning pink, out over the whole room in 80 ticks. Drawn as spans, two rows at a time */
function shock(c: any, v: View, dt: number): void {
  if (wave.t >= 80) return;
  wave.t += dt;
  const u = Math.min(1, wave.t / 80), out = 20 + 430 * (1 - (1 - u) ** 1.6), k = Math.min(1, u * 1.75), still = v.reduced;
  const mix = (a: number, b: number): number => Math.round(a + (b - a) * k);
  c.fillStyle = 'rgb(' + mix(0, 204) + ',' + mix(255, 154) + ',' + mix(255, 162) + ')';
  c.globalCompositeOperation = 'lighter';
  const shaft = v.s.phase > 2, x0 = shaft ? 181 : R.x0, x1 = shaft ? 459 : R.x1, y0 = shaft ? Math.max(-560, wave.y - out) : R.y0;
  const span = (a: number, b: number, y: number): void => { const l = Math.max(x0, Math.round(a)), w = Math.min(x1, Math.round(b)) - l; if (w > 0) c.fillRect(l, y, w, 2); };
  for (const [wide, al] of SOFT) {
    c.globalAlpha = al * (1 - u * u) * (still ? 0.4 : 1);
    const r = out - (84 - wide) / 3, q = Math.max(0, r - wide);
    for (let y = Math.floor(y0); y < R.y1; y += 2) {
      const d = y + 1 - wave.y; if (Math.abs(d) >= r) continue;
      const a = Math.sqrt(r * r - d * d);
      if (Math.abs(d) >= q) span(wave.x - a, wave.x + a, y);
      else { const b = Math.sqrt(q * q - d * d); span(wave.x - a, wave.x - b, y); span(wave.x + b, wave.x + a, y); }
    }
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
/** Light.cs: a column of pink light stands up from the floor under him, swells and thins away in 40 ticks */
function lightUp(c: any, v: View, dt: number): void {
  if (beam.ask) { beam.ask = false; beam.t = 0; beam.x = v.s.b.x; }
  if (beam.t >= 40) return;
  beam.t += dt;
  const cv = A.light(); if (!cv || v.reduced) return;
  const t = beam.t, grow = t < 10 ? t / 10 : 1 + Math.min(1, (t - 10) / 30), fade = grow > 1.5 ? Math.max(0, (2 - grow) * 2) : Math.min(1, grow);
  const w = 150 * Math.min(1, grow) * (1 + grow * 0.25), h = Math.min(R.y1 - R.y0, 120 * grow + 20), x = beam.x - w / 2;
  const l = Math.max(R.x0, x), r = Math.min(R.x1, x + w); if (r - l < 1 || h < 1) return;
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.75 * fade;
  c.drawImage(cv, (l - x) / w * 156, 0, (r - l) / w * 156, 156, Math.round(l), Math.round(R.y1 - h), Math.round(r - l), Math.round(h));
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}
/** ribbons of ghost water climbing a column, and chevrons that say: up */
function draft(c: any, x: number, w: number, y0: number, y1: number, a: number, t: number): void {
  const h = y1 - y0, l = Math.round(x - w / 2);
  for (let i = 0; i < 4; i++) {
    const at = l + 5 + i * ((w - 11) / 3), speed = 3 + (i % 2);
    for (let k = 0; k < 4; k++) {
      const top = y1 - ((t * speed + i * 53 + k * (h / 4)) % h), len = 26 + (i + k) % 3 * 8;
      for (let d = 0; d < len; d += 4) {
        const y = top + d; if (y < y0 || y > y1 - 4) continue;
        const edge = Math.min(1, (y - y0) / 40), px = Math.round(at + Math.sin((y + t * 2) / 19 + i * 2) * 3);   /* thins out at the top */
        c.globalAlpha = a * edge * (1 - d / len * 0.55);
        const wide = d < len * 0.4 ? 3 : d < len * 0.75 ? 2 : 1;
        c.fillStyle = d < 4 ? '#D8FFF0' : d < len / 2 ? TEAL : '#3F8C86';
        c.fillRect(px - (d < 4 ? 0 : 1), Math.round(y), d < 4 ? 2 : wide, 4);
      }
    }
  }
  c.fillStyle = BONE;
  for (let k = 0; k < 3; k++) {
    const y = Math.round(y1 - 22 - ((t * 2 + k * (h / 3)) % (h - 30))), cx = Math.round(x);
    c.globalAlpha = a * 0.95 * Math.min(1, (y - y0) / 50);
    for (let j = 0; j < 5; j++) { c.fillStyle = INK; c.fillRect(cx - 2 - j * 2, y + j * 2 + 3, 2, 1); c.fillRect(cx + j * 2, y + j * 2 + 3, 2, 1); c.fillStyle = BONE; c.fillRect(cx - 2 - j * 2, y + j * 2, 2, 3); c.fillRect(cx + j * 2, y + j * 2, 2, 3); }
  }
  c.globalAlpha = 1;
}

export function drawFx(c: any, v: View): void {
  const s = v.s; let dt = s.t - last; last = s.t;
  if (dt < 0 || dt > 90) { reset(); dt = 0; }                     /* a rebuilt fight, or a jump in time: start clean */
  A.preload();
  lightUp(c, v, dt);
  for (const d of s.drafts) draft(c, d.x, d.w, d.y0, d.y1, Math.min(1, d.t / 8, (d.life - d.t) / 20), v.reduced ? 0 : s.t);
  shock(c, v, dt); rings(c, dt); parts(c, dt);
  if (flash.a > 0.01) {
    if (!v.reduced) { c.globalAlpha = flash.a; c.fillStyle = flash.col; c.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0); c.globalAlpha = 1; }
    flash.a *= Math.pow(0.8, dt);
  }
  if (!v.reduced && performance.now() - frame.at < 34) burstFrame(c, v, frame.x, frame.y);
}
/** two ticks of bone on black: him as a cut-out, the blow thrown out round him */
function burstFrame(c: any, v: View, x: number, y: number): void {
  c.fillStyle = INK; c.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0); c.fillStyle = BONE;
  for (let i = 0; i < 22; i++) {                                  /* thin uneven wedges, clear of him */
    const a = i / 22 * TAU + ((i * 7) % 5) * 0.05, ux = Math.cos(a), uy = Math.sin(a), from = 50 + (i * 13) % 30, to = from + 30 + (i * 29) % 150, wide = 2 + (i * 5) % 6;
    c.beginPath();
    c.moveTo(clampX(x + ux * from), clampY(y + uy * from));
    c.lineTo(clampX(x + ux * to - uy * wide), clampY(y + uy * to + ux * wide));
    c.lineTo(clampX(x + ux * to + uy * wide), clampY(y + uy * to - ux * wide));
    c.closePath(); c.fill();
  }
  const N = v.NEU;
  if (c.__pixiTint && N.sheetDrawPixi) c.__pixiTint(0, 0, R.w, R.h, (sub: any) => N.sheetDrawPixi(sub.__pixi, 'polter', Math.round(x), Math.round(y), { scale: 0.5, frame: Math.min(2, v.s.phase) * 4, now: 0 }), BONE, 1);
}
const clampX = (x: number): number => Math.max(R.x0, Math.min(R.x1, x)), clampY = (y: number): number => Math.max(R.y0, Math.min(R.y1, y));

function reset(): void { L.fill(0); for (const o of RINGS) o.t = o.life = 0; flash.a = 0; frame.at = -1e9; seed = 1; wave.t = 80; beam.t = 40; beam.ask = false; }
export function releaseFx(_NEU: any): void { reset(); closePoltAudio(); }
