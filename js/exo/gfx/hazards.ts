/* Paints every Exo Mechs hazard (all 8 kinds x 24 skins x 3 states: warn, live, fading).
   Lane F2 owns this file.
   - What is drawn = what hurts (uses beamW, blastR, fadeU, warnU from hz.ts).
   - ?plain=1 overlays thin exact hurt shapes (plainHz) on top.
   - 'body' with skin 'worm' is skipped (drawn by the rig).
   - Zero allocation per frame in steady state: pooled Meshes/Sprites grouped by GlProgram, reused Graphics & Float32Arrays. */
import { Container, Graphics, Mesh, MeshGeometry, Shader, Sprite, Texture } from 'pixi.js';
import type { Hz, Rule, Tone } from '../types.ts';
import { TAU } from '../types.ts';
import { beamW, blastR, fadeU, warnU, wrap } from '../hz.ts';
import type { Sim } from '../sim.ts';
import type { WalkSim } from '../walk.ts';
import type { Stage } from './stage.ts';
import { INK } from './stage.ts';
import { rayPainter } from './ray.ts';
import { sheet, snap, snapA, type Sheet } from '../rig/atlas.ts';
import {
  PAL, RAMPS, beamQuad, centerQuad, makeArcGeometry, makeShaderSlot, writeRamp,
  type HzShaderSlot, type ShaderKind
} from './shaders.ts';

export interface HazardPainter { /** one speck of every program, so they compile behind the select screen and not at the first shot */ warm(st: Stage): void; draw(s: Sim, st: Stage, dt: number): void; release(): void; }

const SHADER_KINDS: readonly ShaderKind[] = [
  'beam_laser', 'beam_overdrive', 'beam_deathray', 'beam_ray', 'arc_tesla', 'orb_energy',
  'blast_nuke', 'slash_katana', 'portal_rift', 'ring_wave', 'zone_field', 'cone_sweep', 'holo_ghost'
];

interface QuadSlot { mesh: Mesh<MeshGeometry, Shader>; slot: HzShaderSlot; }
interface ArcSlot {
  coreMesh: Mesh<MeshGeometry, Shader>; coreSlot: HzShaderSlot;
  addMesh: Mesh<MeshGeometry, Shader>; addSlot: HzShaderSlot;
  coreGeom: MeshGeometry; addGeom: MeshGeometry;
  lastRoll: number; lastFrame: number;
}
interface TrailBuf { pts: Float32Array; len: number; head: number; lastFrame: number; }

/* Deterministic hash 0..1 (no Math.random in render hot paths) */
function hash01(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function ruleCode(r: Rule): number { return r === 'move' ? 1 : r === 'still' ? 2 : 0; }
function effectiveTone(h: Hz): Tone {
  if (h.skin === 'rotor' && h.warn > 1e5) return 'white';
  if (h.batted) return 'white';
  return h.tone;
}

/* Ray-vs-box polygon intersection: returns furthest intersection along beam (box exit splash), or null if outside. */
const hitOut = { x: 0, y: 0, ok: false };
function beamBoxExit(x0: number, y0: number, dx: number, dy: number, len: number, poly: ArrayLike<number>): boolean {
  const n = poly.length >> 1;
  if (n < 3) return false;
  let bestT = -1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = poly[i * 2], ay = poly[i * 2 + 1];
    const ex = poly[j * 2] - ax, ey = poly[j * 2 + 1] - ay;
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < 1e-6) continue;
    const rx = ax - x0, ry = ay - y0;
    const t = (rx * ey - ry * ex) / det;
    const u = (rx * dy - ry * dx) / det;
    if (t > 6 && t <= len && u >= 0 && u <= 1 && t > bestT) bestT = t;
  }
  if (bestT < 0) { hitOut.ok = false; return false; }
  hitOut.x = x0 + dx * bestT;
  hitOut.y = y0 + dy * bestT;
  hitOut.ok = true;
  return true;
}

/* Check if URL has ?plain=1 */
function isPlainUrl(): boolean {
  try { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('plain') === '1'; }
  catch { return false; }
}

interface SpriteSheets {
  apolloMissile: Sheet; aresMissile: Sheet; hadesMissile: Sheet; hadesMissileGlow: Sheet;
  apolloPlasma: Sheet; lingerPlasma: Sheet;
  gaussNuke: Sheet; gaussNukeGlow: Sheet;
  hadesMine: Sheet; smallLaser: Sheet; smallTesla: Sheet; segBlast: Sheet; artemis: Sheet; apollo: Sheet;
}

function loadSheets(): SpriteSheets {
  return {
    apolloMissile: sheet('p-apollo-missile', 1, 5),
    aresMissile: sheet('p-ares-missile', 1, 5),
    hadesMissile: sheet('p-hades-missile', 1, 1),
    hadesMissileGlow: sheet('p-hades-missile-glow', 1, 1),
    apolloPlasma: sheet('p-apollo-plasma-fireball', 1, 6),
    lingerPlasma: sheet('p-lingering-plasma-fireball', 1, 6),
    gaussNuke: sheet('p-gauss-nuke', 1, 12),
    gaussNukeGlow: sheet('p-gauss-nuke-glow', 1, 12),
    hadesMine: sheet('p-hades-mine', 1, 4),
    smallLaser: sheet('p-small-cannon-laser', 1, 4),
    smallTesla: sheet('p-small-tesla-sphere', 1, 4),
    segBlast: sheet('p-small-hades-segment-explosion', 1, 7),
    artemis: sheet('artemis', 10, 9), apollo: sheet('apollo', 10, 9)
  };
}

/* --------------------------------------------------------------------------
   Drawing Helpers for Telegraphs, Rule Glyphs (Colour-Blind Readable), Flares
   -------------------------------------------------------------------------- */
function insidePoly(x: number, y: number, p: ArrayLike<number>): boolean {
  let o = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) o = !o;
  return o;
}
function drawDashedLine(g: Graphics, x0: number, y0: number, x1: number, y1: number, dash: number, gap: number, color: number, alpha: number, width = 2): void {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len, uy = dy / len, step = dash + gap;
  for (let d = 0; d < len; d += step) {
    const e = Math.min(len, d + dash);
    g.moveTo(snap(x0 + ux * d), snap(y0 + uy * d)).lineTo(snap(x0 + ux * e), snap(y0 + uy * e));
  }
  g.stroke({ color, width, alpha });
}

function drawDashedCircle(g: Graphics, cx: number, cy: number, r: number, segs: number, fillFrac: number, rot: number, color: number, alpha: number, width = 2): void {
  if (r < 2) return;
  const step = TAU / segs, span = step * Math.max(0.15, Math.min(0.95, fillFrac));
  for (let i = 0; i < segs; i++) {
    const a0 = rot + i * step, a1 = a0 + span;
    g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r).arc(cx, cy, r, a0, a1);
  }
  g.stroke({ color, width, alpha });
}

/** Running chevrons (move) or still diamonds (still) along a directed line segment, with dark contrast backing. */
function drawRuleLine(g: Graphics, x0: number, y0: number, ux: number, uy: number, len: number, halfW: number, rule: Rule, time: number, color: number, alpha: number, outline = false): void {
  if (rule === 'any' || len < 16) return;
  const nx = -uy, ny = ux;
  const sz = Math.max(5, Math.min(10, halfW * 0.65));
  const strokePass = (col: number, w: number, al: number) => {
    if (rule === 'move') {
      const spacing = 32, off = ((time * 90) % spacing + spacing) % spacing;
      for (let d = off; d < len - 6; d += spacing) {
        const px = x0 + ux * d, py = y0 + uy * d;
        g.moveTo(px - ux * sz + nx * sz, py - uy * sz + ny * sz)
          .lineTo(px + ux * sz * 0.6, py + uy * sz * 0.6)
          .lineTo(px - ux * sz - nx * sz, py - uy * sz - ny * sz);
      }
      g.stroke({ color: col, width: w, alpha: al });
    } else {
      const spacing = 34;
      for (let d = spacing * 0.5; d < len - 6; d += spacing) {
        const px = x0 + ux * d, py = y0 + uy * d;
        g.moveTo(px + ux * sz, py + uy * sz)
          .lineTo(px + nx * sz, py + ny * sz)
          .lineTo(px - ux * sz, py - uy * sz)
          .lineTo(px - nx * sz, py - ny * sz)
          .closePath();
      }
      g.stroke({ color: col, width: w, alpha: al });
    }
  };
  if (outline) strokePass(rule === 'move' ? RAMPS.orange.hex[3] : RAMPS.green.hex[3], 6, alpha * 0.95);
  strokePass(color, 2, alpha);
}

/** Running orbiting chevrons (move) or crisp stationary diamond frame (still) around a circle. */
function drawRuleCircle(g: Graphics, cx: number, cy: number, r: number, rule: Rule, time: number, color: number, alpha: number): void {
  if (rule === 'any') return;
  const rad = Math.max(10, r + 6), sz = 5;
  if (rule === 'move') {
    const n = rad > 48 ? 8 : 4;
    const baseA = time * 3.2;
    for (let i = 0; i < n; i++) {
      const a = baseA + (i / n) * TAU;
      const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      const tx = -Math.sin(a), ty = Math.cos(a), rx = Math.cos(a), ry = Math.sin(a);
      g.moveTo(px - tx * sz + rx * sz * 0.7, py - ty * sz + ry * sz * 0.7)
        .lineTo(px + tx * sz, py + ty * sz)
        .lineTo(px - tx * sz - rx * sz * 0.7, py - ty * sz - ry * sz * 0.7);
    }
    g.stroke({ color, width: 2, alpha });
  } else {
    const d = rad + 2;
    g.moveTo(cx, cy - d).lineTo(cx + d, cy).lineTo(cx, cy + d).lineTo(cx - d, cy).closePath();
    g.stroke({ color, width: 2, alpha });
  }
}

/** light round a small thing: three steps down to nothing. One flat disc reads as a bubble. */
function halo(g: Graphics, x: number, y: number, r: number, color: number, alpha: number): void {
  for (const k of [1.15, 0.8, 0.5]) g.circle(x, y, r * k).fill({ color, alpha: alpha * 0.36 });
}
/** Crisp stepped pixel 4-point star flare (muzzle / box-exit splash / anchor spark). */
function drawPixelStar(haz: Graphics, add: Graphics, x: number, y: number, r: number, a: number, tone: Tone, alpha: number, batted = false): void {
  const sx = snap(x), sy = snap(y), rr = Math.max(4, snap(r));
  const ramp = batted ? [PAL.core, PAL.bone, PAL.steelLight, PAL.void] : RAMPS[tone].hex;
  const c = Math.cos(a), s = Math.sin(a), c2 = -s, s2 = c;
  /* Dark silhouette cross */
  const ro = rr + 2;
  haz.poly([
    sx + c * ro, sy + s * ro, sx + (c + c2) * rr * 0.28, sy + (s + s2) * rr * 0.28,
    sx + c2 * ro * 0.72, sy + s2 * ro * 0.72, sx + (-c + c2) * rr * 0.28, sy + (-s + s2) * rr * 0.28,
    sx - c * ro, sy - s * ro, sx + (-c - c2) * rr * 0.28, sy + (-s - s2) * rr * 0.28,
    sx - c2 * ro * 0.72, sy - s2 * ro * 0.72, sx + (c - c2) * rr * 0.28, sy + (s - s2) * rr * 0.28
  ]).fill({ color: ramp[3], alpha });
  /* Tone star */
  haz.poly([
    sx + c * rr, sy + s * rr, sx + (c + c2) * rr * 0.22, sy + (s + s2) * rr * 0.22,
    sx + c2 * rr * 0.65, sy + s2 * rr * 0.65, sx + (-c + c2) * rr * 0.22, sy + (-s + s2) * rr * 0.22,
    sx - c * rr, sy - s * rr, sx + (-c - c2) * rr * 0.22, sy + (-s - s2) * rr * 0.22,
    sx - c2 * rr * 0.65, sy - s2 * rr * 0.65, sx + (c - c2) * rr * 0.22, sy + (s - s2) * rr * 0.22
  ]).fill({ color: ramp[0], alpha });
  /* Bone core */
  haz.rect(sx - 2, sy - 2, 4, 4).fill({ color: PAL.core, alpha });
  /* Stepped additive outer diamond */
  const ag = rr * 1.45;
  add.poly([sx + c * ag, sy + s * ag, sx + c2 * ag * 0.6, sy + s2 * ag * 0.6, sx - c * ag, sy - s * ag, sx - c2 * ag * 0.6, sy - s2 * ag * 0.6])
    .fill({ color: ramp[1], alpha: alpha * 0.42 });
}

/* Clip segment (x0,y0)->(x1,y1) against padded rect [minX,maxX]x[minY,maxY] via Liang-Barsky.
   Returns [t0, t1] in [0,1] if segment intersects rect, else null (e.g. off-box decorative beams). */
const clipSegOut = [0, 1];
function clipSegRect(x0: number, y0: number, x1: number, y1: number, minX: number, minY: number, maxX: number, maxY: number): boolean {
  const dx = x1 - x0, dy = y1 - y0;
  let t0 = 0, t1 = 1;
  const p = [-dx, dx, -dy, dy], q = [x0 - minX, maxX - x0, y0 - minY, maxY - y0];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-6) { if (q[i] < 0) return false; }
    else {
      const r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
  }
  clipSegOut[0] = t0; clipSegOut[1] = t1;
  return true;
}

/* Draw hollow, dim, unmistakable telegraph in st.L.tele. */
function drawTelegraph(g: Graphics, h: Hz, time: number, boxRect?: { AX: number; AY: number; AW: number; AH: number }): void {
  const u = warnU(h);
  const tone = effectiveTone(h);
  const isGhost = h.skin === 'holo' && tone === 'cyan';
  const ramp = RAMPS[tone].hex;
  const col = !isGhost && u > 0.85 && (h.t & 2) ? PAL.bone : ramp[1];
  const dim = ramp[2];
  const alpha = (0.44 + 0.38 * u) * (isGhost ? 0.52 : 1);
  const cx = snap(h.x), cy = snap(h.y);

  switch (h.k) {
    case 'beam': {
      const dx = Math.cos(h.a), dy = Math.sin(h.a), nx = -dy, ny = dx;
      const hw = Math.max(2, h.w * 0.5);
      /* Keep warn-phase beam telegraphs tidy: clip lines crossing the fight box to ~24 px past box walls. */
      let bx0 = cx, by0 = cy, bx1 = cx + dx * h.len, by1 = cy + dy * h.len, clippedNear = false;
      if (boxRect && boxRect.AW > 10 && boxRect.AH > 10) {
        const pad = 24;
        if (clipSegRect(bx0, by0, bx1, by1, boxRect.AX - pad, boxRect.AY - pad, boxRect.AX + boxRect.AW + pad, boxRect.AY + boxRect.AH + pad)) {
          const t0 = clipSegOut[0], t1 = clipSegOut[1];
          const fx = bx1 - bx0, fy = by1 - by0;
          bx1 = snap(bx0 + fx * t1); by1 = snap(by0 + fy * t1);
          bx0 = snap(bx0 + fx * t0); by0 = snap(by0 + fy * t0);
          clippedNear = t0 > 0.001;
        } else if (h.warn < 1e5) {
          /* Attack beam telegraph misses the padded arena entirely (e.g. outer fork ray): don't clutter sky/HUD. */
          break;
        }
      }
      const clen = Math.hypot(bx1 - bx0, by1 - by0);
      if (clen < 2) break;
      /* a sight line (thin, never fires): one hairline that fills in. Five strokes each and a fan of them is a tangle */
      if (h.on === 0 && h.w <= 8) { drawDashedLine(g, bx0, by0, bx1, by1, 4 + 14 * u, 12 - 10 * u, !isGhost && u > 0.8 ? PAL.bone : col, alpha, 2); break; }
      const ex = bx1, ey = by1;
      /* a lane as wide as a machine: its floor fills up too, or two far lines are all there is to read */
      if (hw >= 18) g.poly([bx0 + nx * hw, by0 + ny * hw, ex + nx * hw, ey + ny * hw, ex - nx * hw, ey - ny * hw, bx0 - nx * hw, by0 - ny * hw]).fill({ color: dim, alpha: (0.05 + 0.17 * u) * (isGhost ? 0.55 : 1) });
      /* Exact hurt outer edges as filling dashes */
      const dash = 8 + 18 * u, gap = Math.max(4, 18 - 12 * u);
      drawDashedLine(g, bx0 + nx * hw, by0 + ny * hw, ex + nx * hw, ey + ny * hw, dash, gap, dim, alpha * 0.85, 2);
      drawDashedLine(g, bx0 - nx * hw, by0 - ny * hw, ex - nx * hw, ey - ny * hw, dash, gap, dim, alpha * 0.85, 2);
      /* Closing brackets converging onto exact +-hw */
      const brOff = hw + (1 - u) * Math.max(18, Math.min(44, h.w * 0.9));
      g.moveTo(bx0 + nx * brOff, by0 + ny * brOff).lineTo(ex + nx * brOff, ey + ny * brOff)
        .moveTo(bx0 - nx * brOff, by0 - ny * brOff).lineTo(ex - nx * brOff, ey - ny * brOff)
        .stroke({ color: col, width: 2, alpha: alpha * 0.95 });
      /* Center aim hairline */
      drawDashedLine(g, bx0, by0, ex, ey, 6, 12, isGhost ? ramp[0] : PAL.bone, alpha * 0.45, 2);
      /* Muzzle closing reticle */
      if (!clippedNear) {
        const mr = Math.max(6, hw * (1.8 - 0.8 * u));
        drawDashedCircle(g, bx0, by0, mr, 8, 0.5 + 0.4 * u, time * 2, col, alpha, 2);
      }
      drawRuleLine(g, bx0, by0, dx, dy, clen, hw, h.rule, time, !isGhost && u > 0.8 ? PAL.bone : ramp[0], alpha);
      break;
    }
    case 'orb': {
      const r = Math.max(4, h.r);
      /* Exact hurt circle (hollow dashed) */
      drawDashedCircle(g, cx, cy, r, r > 30 ? 16 : 8, 0.35 + 0.6 * u, 0, col, alpha, 2);
      /* Shrinking outer bracket ring */
      const sr = r * (1 + 1.35 * (1 - u));
      for (let i = 0; i < 4; i++) {
        const a0 = i * Math.PI * 0.5 + Math.PI * 0.25 + (1 - u) * 0.5;
        g.moveTo(cx + Math.cos(a0 - 0.25) * sr, cy + Math.sin(a0 - 0.25) * sr).arc(cx, cy, sr, a0 - 0.25, a0 + 0.25);
      }
      g.stroke({ color: PAL.bone, width: 2, alpha: alpha * 0.75 });
      drawRuleCircle(g, cx, cy, r, h.rule, time, ramp[0], alpha);
      break;
    }
    case 'blast': {
      const r = Math.max(8, h.r);
      /* Exact blast radius outer dashed circle */
      drawDashedCircle(g, cx, cy, r, r > 80 ? 24 : 14, 0.3 + 0.65 * u, h.seed * TAU, dim, alpha * 0.9, 2);
      /* Shrinking countdown ring converging onto exact r */
      const outer = r * (1.26 - 0.26 * u);
      g.circle(cx, cy, outer).stroke({ color: col, width: 2, alpha: alpha * 0.85 });
      /* Inner growing progress ring (hollow, dim) */
      g.circle(cx, cy, Math.max(2, r * u)).stroke({ color: col, width: 2, alpha: alpha * 0.5 });
      /* 4 inward ticks */
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI * 0.5;
        const r0 = r * (1.15 - 0.15 * u), r1 = r * (1.0 - 0.12 * u);
        g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0).lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      }
      g.stroke({ color: PAL.bone, width: 2, alpha: alpha * 0.7 });
      drawRuleCircle(g, cx, cy, r, h.rule, time, ramp[0], alpha);
      break;
    }
    case 'arc': {
      const ex = snap(h.x2), ey = snap(h.y2);
      const dx = ex - cx, dy = ey - cy, len = Math.hypot(dx, dy);
      /* Dim full-span guide + filling dashes growing from both anchors toward center */
      drawDashedLine(g, cx, cy, ex, ey, 6, 12, dim, alpha * 0.55, 2);
      if (len > 2) {
        const ux = dx / len, uy = dy / len, reach = len * 0.5 * u;
        g.moveTo(cx, cy).lineTo(cx + ux * reach, cy + uy * reach)
          .moveTo(ex, ey).lineTo(ex - ux * reach, ey - uy * reach)
          .stroke({ color: col, width: 2, alpha: alpha * 0.95 });
        /* Flickering center spark preview */
        const mx = (cx + ex) * 0.5, my = (cy + ey) * 0.5, j = (hash01(h.id * 17 + (h.t >> 1)) - 0.5) * 14;
        g.moveTo(cx, cy).lineTo(mx - uy * j, my + ux * j).lineTo(ex, ey).stroke({ color: PAL.bone, width: 2, alpha: alpha * 0.35 });
        drawRuleLine(g, cx, cy, ux, uy, len, Math.max(8, h.w), h.rule, time, ramp[0], alpha);
      }
      g.circle(cx, cy, 5 + (1 - u) * 5).circle(ex, ey, 5 + (1 - u) * 5).stroke({ color: col, width: 2, alpha });
      break;
    }
    case 'ring': {
      const R = Math.max(8, h.r), hw = Math.max(2, h.w * 0.5);
      const segs = Math.max(36, Math.min(84, Math.round(R * 0.4)));
      const step = TAU / segs;
      for (let i = 0; i < segs; i++) {
        const a = i * step;
        let open = false;
        for (let j = 0; j + 1 < h.gaps.length; j += 2) {
          if (Math.abs(wrap(a - h.gaps[j] - h.a)) < h.gaps[j + 1]) { open = true; break; }
        }
        if (open) continue;
        if ((i & 1) === 0 || u > 0.65) {
          const a1 = a + step * (0.45 + 0.5 * u);
          g.moveTo(cx + Math.cos(a) * (R + hw), cy + Math.sin(a) * (R + hw)).arc(cx, cy, R + hw, a, a1);
          if (R - hw > 2) g.moveTo(cx + Math.cos(a) * (R - hw), cy + Math.sin(a) * (R - hw)).arc(cx, cy, R - hw, a, a1);
        }
      }
      const slash = h.skin === 'slash' && h.gaps.length === 2;
      g.stroke({ color: slash ? ramp[1] : col, width: 2, alpha });
      if (slash) {   /* a crescent: the piece of ring that will cut, filled, with its two ends shut; a whole circle round it would lie */
        const a0 = h.a + h.gaps[0] + h.gaps[1], a1 = h.a + h.gaps[0] - h.gaps[1] + TAU, k = (1 - u) * 14;
        g.moveTo(cx + Math.cos(a0) * (R + hw), cy + Math.sin(a0) * (R + hw)).arc(cx, cy, R + hw, a0, a1).lineTo(cx + Math.cos(a1) * (R - hw), cy + Math.sin(a1) * (R - hw)).arc(cx, cy, R - hw, a1, a0, true).closePath()
          .fill({ color: dim, alpha: alpha * (0.12 + 0.3 * u) });
        for (const a of [a0, a1]) g.moveTo(cx + Math.cos(a) * (R - hw - k), cy + Math.sin(a) * (R - hw - k)).lineTo(cx + Math.cos(a) * (R + hw + k), cy + Math.sin(a) * (R + hw + k));
        g.stroke({ color: PAL.bone, width: 2, alpha });
      } else g.circle(cx, cy, R + hw + (1 - u) * 22).stroke({ color: dim, width: 2, alpha: alpha * 0.5 });   /* closing outer bracket ring */
      drawRuleCircle(g, cx, cy, R + hw, h.rule, time, ramp[0], alpha);
      break;
    }
    case 'zone': {
      const ca = Math.cos(h.a), sa = Math.sin(h.a), hw = h.w * 0.5, hh = h.h * 0.5;
      const pt = (lx: number, ly: number): [number, number] => [cx + ca * lx - sa * ly, cy + sa * lx + ca * ly];
      const [x0, y0] = pt(-hw, -hh), [x1, y1] = pt(hw, -hh), [x2, y2] = pt(hw, hh), [x3, y3] = pt(-hw, hh);
      const dash = 8 + 16 * u, gap = Math.max(4, 14 - 10 * u);
      drawDashedLine(g, x0, y0, x1, y1, dash, gap, dim, alpha * 0.9, 2);
      drawDashedLine(g, x1, y1, x2, y2, dash, gap, dim, alpha * 0.9, 2);
      drawDashedLine(g, x2, y2, x3, y3, dash, gap, dim, alpha * 0.9, 2);
      drawDashedLine(g, x3, y3, x0, y0, dash, gap, dim, alpha * 0.9, 2);
      /* 4 closing corner L-brackets */
      const pad = (1 - u) * 18, arm = Math.min(18, Math.min(hw, hh) * 0.45);
      const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [sx, sy] of corners) {
        const bx = sx * (hw + pad), by = sy * (hh + pad);
        const [p0x, p0y] = pt(bx - sx * arm, by);
        const [pcx, pcy] = pt(bx, by);
        const [p1x, p1y] = pt(bx, by - sy * arm);
        g.moveTo(p0x, p0y).lineTo(pcx, pcy).lineTo(p1x, p1y);
      }
      g.stroke({ color: col, width: 2, alpha });
      /* For katana/slash zones: curved blade arc sweep preview */
      if (h.skin === 'katana' || h.skin === 'slash') {
        const [slx, sly] = pt(-hw * 0.85, hh * 0.25), [smx, smy] = pt(0, -hh * 0.45), [srx, sry] = pt(hw * 0.85, hh * 0.25);
        g.moveTo(slx, sly).quadraticCurveTo(smx, smy, srx, sry).stroke({ color: PAL.bone, width: 2, alpha: alpha * 0.85 });
      }
      if (h.rule !== 'any') {
        const [lx, ly] = pt(-hw, 0);
        drawRuleLine(g, lx, ly, ca, sa, h.w, hh, h.rule, time, ramp[0], alpha);
      }
      break;
    }
    case 'cone': {
      const a0 = h.a - h.spread, a1 = h.a + h.spread;
      const closePad = (1 - u) * 0.1;
      /* the wedge itself fills up: two rays alone say nothing about which side of them is safe */
      g.moveTo(cx, cy).arc(cx, cy, h.len, a0, a1).lineTo(cx, cy).fill({ color: dim, alpha: 0.06 + 0.2 * u });
      /* Exact hurt cone outline */
      g.moveTo(cx, cy).lineTo(cx + Math.cos(a0) * h.len, cy + Math.sin(a0) * h.len)
        .arc(cx, cy, h.len, a0, a1).lineTo(cx, cy)
        .stroke({ color: ramp[1], width: 2, alpha: 0.9 * (0.4 + 0.6 * u) });
      /* Closing side bracket rays */
      g.moveTo(cx, cy).lineTo(cx + Math.cos(a0 - closePad) * h.len, cy + Math.sin(a0 - closePad) * h.len)
        .moveTo(cx, cy).lineTo(cx + Math.cos(a1 + closePad) * h.len, cy + Math.sin(a1 + closePad) * h.len)
        .stroke({ color: col, width: 2, alpha });
      /* Filling progress arc */
      const pr = Math.max(8, h.len * u);
      g.moveTo(cx + Math.cos(a0) * pr, cy + Math.sin(a0) * pr).arc(cx, cy, pr, a0, a1)
        .stroke({ color: PAL.bone, width: 2, alpha: alpha * 0.65 });
      drawRuleLine(g, cx, cy, Math.cos(h.a), Math.sin(h.a), h.len, h.len * Math.sin(Math.min(0.6, h.spread)), h.rule, time, ramp[0], alpha);
      break;
    }
    case 'body': {
      for (let i = 0; i + 2 < h.pts.length; i += 3) {
        drawDashedCircle(g, h.pts[i], h.pts[i + 1], h.pts[i + 2], 10, 0.4 + 0.5 * u, 0, col, alpha, 2);
      }
      break;
    }
  }
}

/* Rebuild jagged arc strip vertex positions (called only every 3 ticks per arc). */
function rebuildArcGeometry(geom: MeshGeometry, x0: number, y0: number, x1: number, y1: number, halfW: number, seed: number, roll: number, segs = 20): void {
  const pos = geom.positions;
  const dx = x1 - x0, dy = y1 - y0, len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const amp = Math.min(28, Math.max(5, len * 0.085));
  const baseKey = Math.floor(seed * 100000) + roll * 7919;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const env = Math.sin(t * Math.PI);
    const r0 = hash01(baseKey + i * 31) - 0.5;
    const spike = hash01(baseKey + i * 97 + 13) > 0.90 ? 2.1 : 1.0;
    const jitter = (i === 0 || i === segs) ? 0 : Math.round((r0 * amp * env * spike) / 2) * 2;
    const px = x0 + ux * (t * len) + nx * jitter;
    const py = y0 + uy * (t * len) + ny * jitter;
    const w = halfW * (0.55 + 0.45 * env);
    const o = i * 4;
    pos[o] = px - nx * w; pos[o + 1] = py - ny * w;
    pos[o + 2] = px + nx * w; pos[o + 3] = py + ny * w;
  }
  geom.getBuffer('aPosition').update();
}

/* --------------------------------------------------------------------------
   Main HazardPainter Factory (Zero-Alloc Pooled Renderer)
   -------------------------------------------------------------------------- */
export function hazardPainter(): HazardPainter {
  const sheets = loadSheets();
  const plainMode = isPlainUrl();

  /* Root containers mounted once onto st.L.* */
  const hazRoot = new Container();
  const addRoot = new Container();
  const teleGfx = new Graphics();
  const accentGfx = new Graphics();
  const addGfx = new Graphics();
  const plainGfx = new Graphics();

  /* Per-program sub-containers inside hazRoot and addRoot to cap WebGL shader switches */
  const hazGroups = {} as Record<ShaderKind, Container>;
  const addGroups = {} as Record<ShaderKind, Container>;
  const hazPools = {} as Record<string, QuadSlot[]>;
  const addPools = {} as Record<string, QuadSlot[]>;
  const hazUsed = {} as Record<string, number>;
  const addUsed = {} as Record<string, number>;
  const hazPrev = {} as Record<string, number>;
  const addPrev = {} as Record<string, number>;

  for (const k of SHADER_KINDS) {
    hazGroups[k] = new Container();
    addGroups[k] = new Container();
    hazRoot.addChild(hazGroups[k]);
    addRoot.addChild(addGroups[k]);
  }
  const hazSpriteLayer = new Container();
  const addSpriteLayer = new Container();
  hazRoot.addChild(hazSpriteLayer, accentGfx);
  addRoot.addChild(addSpriteLayer, addGfx);

  const hazSprites: Sprite[] = [];
  const addSprites: Sprite[] = [];
  let hazSpUsed = 0, hazSpPrev = 0, addSpUsed = 0, addSpPrev = 0;

  /* Pooled ArcSlots keyed by hazard id (re-rolled every 3 ticks) */
  const arcById = new Map<number, ArcSlot>();
  const arcFree: ArcSlot[] = [];

  /* Pooled batted trail buffers keyed by hazard id */
  const trails = new Map<number, TrailBuf>();
  const trailFree: TrailBuf[] = [];

  let frameId = 0;
  let clock = 0;

  function acquireQuad(kind: ShaderKind, isAdd: boolean, useBeamGeom: boolean): QuadSlot {
    const key = kind + (useBeamGeom ? ':b' : ':c');
    const pools = isAdd ? addPools : hazPools;
    const usedMap = isAdd ? addUsed : hazUsed;
    let pool = pools[key];
    if (!pool) { pool = pools[key] = []; usedMap[key] = 0; }
    const idx = usedMap[key]++;
    if (idx < pool.length) {
      const q = pool[idx];
      q.mesh.visible = true;
      return q;
    }
    const slot = makeShaderSlot(kind);
    const geom = useBeamGeom ? beamQuad() : centerQuad();
    const mesh = new Mesh<MeshGeometry, Shader>({ geometry: geom, shader: slot.shader, texture: Texture.WHITE });
    if (isAdd) mesh.blendMode = 'add';
    (isAdd ? addGroups[kind] : hazGroups[kind]).addChild(mesh);
    const item: QuadSlot = { mesh, slot };
    pool.push(item);
    return item;
  }

  function acquireSprite(isAdd: boolean): Sprite {
    const arr = isAdd ? addSprites : hazSprites;
    const idx = isAdd ? addSpUsed++ : hazSpUsed++;
    if (idx < arr.length) {
      const sp = arr[idx];
      sp.visible = true;
      return sp;
    }
    const sp = new Sprite();
    sp.anchor.set(0.5, 0.5);
    if (isAdd) sp.blendMode = 'add';
    (isAdd ? addSpriteLayer : hazSpriteLayer).addChild(sp);
    arr.push(sp);
    return sp;
  }

  function acquireArc(id: number): ArcSlot {
    let a = arcById.get(id);
    if (a) {
      a.lastFrame = frameId;
      a.coreMesh.visible = true;
      a.addMesh.visible = true;
      return a;
    }
    a = arcFree.pop();
    if (!a) {
      const coreGeom = makeArcGeometry(20), addGeom = makeArcGeometry(20);
      const coreSlot = makeShaderSlot('arc_tesla'), addSlot = makeShaderSlot('arc_tesla');
      const coreMesh = new Mesh<MeshGeometry, Shader>({ geometry: coreGeom, shader: coreSlot.shader, texture: Texture.WHITE });
      const addMesh = new Mesh<MeshGeometry, Shader>({ geometry: addGeom, shader: addSlot.shader, texture: Texture.WHITE });
      addMesh.blendMode = 'add';
      hazGroups.arc_tesla.addChild(coreMesh);
      addGroups.arc_tesla.addChild(addMesh);
      a = { coreMesh, coreSlot, addMesh, addSlot, coreGeom, addGeom, lastRoll: -1, lastFrame: frameId };
    } else {
      a.lastRoll = -1;
      a.lastFrame = frameId;
      a.coreMesh.visible = true;
      a.addMesh.visible = true;
    }
    arcById.set(id, a);
    return a;
  }

  function fillUniforms(
    slot: HzShaderSlot, time: number, alpha: number, lifeOrFade: number, seed: number,
    w: number, h: number, mode: number, param: number,
    rule: Rule, batted: boolean, extra: number, isAdd: boolean, tone: Tone
  ): void {
    const u = slot.u;
    u.uA[0] = time; u.uA[1] = alpha; u.uA[2] = lifeOrFade; u.uA[3] = seed;
    u.uB[0] = w; u.uB[1] = h; u.uB[2] = mode; u.uB[3] = param;
    u.uC[0] = ruleCode(rule); u.uC[1] = batted ? 1 : 0; u.uC[2] = extra; u.uC[3] = isAdd ? 1 : 0;
    writeRamp(u.uRamp, tone, batted);
    slot.group.update();
  }

  /* the dodge rooms' beams */
  const ray = rayPainter({ tele: teleGfx, front: accentGfx, body(x, y, a, len, w, glow, time, fade, seed, kind, age, open, tone) {
    const q = acquireQuad('beam_ray', glow, true);
    q.mesh.position.set(snap(x), snap(y)); q.mesh.rotation = a; q.mesh.scale.set(len, Math.max(4, w));
    fillUniforms(q.slot, time, fade, fade, seed, len, Math.max(4, w), kind, age, 'any', false, open, glow, tone);
  } });

  function drawBattedTrail(h: Hz, st: Stage, fade: number): void {
    let tb = trails.get(h.id);
    if (!tb) {
      tb = trailFree.pop() || { pts: new Float32Array(28), len: 0, head: 0, lastFrame: frameId };
      tb.len = 0; tb.head = 0;
      trails.set(h.id, tb);
    }
    tb.lastFrame = frameId;
    /* Record position */
    const maxN = 14;
    const idx = tb.head % maxN;
    tb.pts[idx * 2] = h.x; tb.pts[idx * 2 + 1] = h.y;
    tb.head++;
    if (tb.len < maxN) tb.len++;
    if (tb.len >= 2) {
      /* Inverted trail: thick bone-white outer rail + pitch-black void core! */
      const start = tb.head - tb.len;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < tb.len - 1; i++) {
          const a = ((start + i) % maxN) * 2, b = ((start + i + 1) % maxN) * 2;
          const u = (i + 1) / tb.len;
          const w = Math.max(2, (pass === 0 ? h.r * 1.35 : h.r * 0.65) * u);
          accentGfx.moveTo(snap(tb.pts[a]), snap(tb.pts[a + 1]))
            .lineTo(snap(tb.pts[b]), snap(tb.pts[b + 1]))
            .stroke({ color: pass === 0 ? PAL.bone : PAL.void, width: w, alpha: fade * (0.4 + 0.6 * u) });
        }
      }
    }
    if ((h.t + h.id) % 2 === 0) {
      st.parts.add('spark', h.x, h.y, { a: Math.atan2(-h.vy, -h.vx), spread: 1.1, v: 4.5, life: 16, size: 2, tone: 'white', n: 1 });
    }
  }

  function drawLiveBeam(h: Hz, s: Sim, st: Stage, time: number): void {
    const bw = beamW(h);
    if (bw <= 0.2 || h.len <= 1) return;
    const fade = fadeU(h);
    const tone = effectiveTone(h);
    const lifeU = h.on > 0 && h.on < 1e8 ? Math.min(1, (h.t - h.warn) / h.on) : (time * 0.25) % 1;
    const sx = snap(h.x), sy = snap(h.y);
    const dx = Math.cos(h.a), dy = Math.sin(h.a);

    /* Choose shader family for beam skin */
    let kind: ShaderKind = 'beam_laser';
    let mode = 0;
    if (h.skin === 'deathray') { kind = 'beam_deathray'; }
    else if (h.skin === 'overdrive') { kind = 'beam_overdrive'; mode = 0; }
    else if (h.skin === 'fire') { kind = 'beam_overdrive'; mode = 1; }
    else if (h.skin === 'exolaser') { kind = 'beam_laser'; mode = tone === 'white' ? 2 : 1; }   /* veins and rails in white are one white bar */
    else if (h.skin === 'light') { kind = 'beam_laser'; mode = h.w >= 40 ? 4 : 2; }   /* as wide as a machine = the lane one is tearing down: its wake, which you see it through */
    else if (h.skin === 'pulse') { kind = 'beam_laser'; mode = 3; }
    else if (h.skin === 'katana' || h.skin === 'slash') { kind = 'slash_katana'; mode = 0; }
    else if (h.skin === 'holo') { kind = 'zone_field'; mode = 1; }
    else if (h.skin === 'field') { kind = 'zone_field'; mode = 0; }
    else if (h.skin === 'gas') { kind = 'zone_field'; mode = 3; }
    else if (h.skin === 'tesla' || h.skin === 'chain') { kind = 'beam_laser'; mode = 0; }

    /* Solid core in st.L.haz at EXACT hurt width bw */
    const core = acquireQuad(kind, false, true);
    core.mesh.position.set(sx, sy);
    core.mesh.rotation = h.a;
    core.mesh.scale.set(h.len, Math.max(2, bw));
    fillUniforms(core.slot, time, fade, lifeU, h.seed, h.len, bw, mode, 0, h.rule, h.batted, 0, false, tone);

    /* Stepped additive glow in st.L.add (1.9x width, dithered rings) */
    const glowW = Math.max(8, bw * (h.skin === 'deathray' || h.skin === 'overdrive' ? 2.15 : 1.85));
    const poly = s.fb?.poly as Float32Array | undefined, exits = !!poly && beamBoxExit(sx, sy, dx, dy, h.len, poly);
    /* a ray of light glows only as far as the box: outside it is a line, or a fan of them whites out the sky */
    const glowL = kind === 'beam_laser' && mode === 2 && exits ? Math.hypot(hitOut.x - sx, hitOut.y - sy) : h.len;
    const add = acquireQuad(kind, true, true);
    add.mesh.position.set(sx, sy);
    add.mesh.rotation = h.a;
    add.mesh.scale.set(glowL, glowW);
    fillUniforms(add.slot, time, fade, lifeU, h.seed, glowL, glowW, mode, 0, h.rule, h.batted, 0, true, tone);

    /* Tesla / chain beams get a crackling jagged arc overlaid along their spine! */
    if (h.skin === 'tesla' || h.skin === 'chain') {
      const aSlot = acquireArc(h.id);
      const roll = Math.floor(h.t / 3);
      if (aSlot.lastRoll !== roll) {
        aSlot.lastRoll = roll;
        const ex = sx + dx * h.len, ey = sy + dy * h.len;
        rebuildArcGeometry(aSlot.coreGeom, sx, sy, ex, ey, Math.max(3, bw * 0.48), h.seed, roll);
        rebuildArcGeometry(aSlot.addGeom, sx, sy, ex, ey, Math.max(6, bw * 0.9), h.seed, roll);
      }
      fillUniforms(aSlot.coreSlot, time, fade, fade, h.seed, h.len, bw, h.skin === 'chain' ? 1 : 0, 0, h.rule, h.batted, 0, false, tone);
      fillUniforms(aSlot.addSlot, time, fade, fade, h.seed, h.len, bw * 1.8, h.skin === 'chain' ? 1 : 0, 0, h.rule, h.batted, 0, true, tone);
    }

    /* Muzzle flare at root (whole-pixel flicker every 2 ticks) */
    const flick = 0.85 + 0.3 * hash01(h.id * 13 + (h.t >> 1));
    if (mode !== 4) drawPixelStar(accentGfx, addGfx, sx, sy, Math.max(8, Math.min(30, bw * 0.95)) * flick, h.a, tone, fade, h.batted);

    /* Splash where beam exits the fight box polygon! */
    if (exits) {
      const ix = snap(hitOut.x), iy = snap(hitOut.y);
      if (mode !== 4) drawPixelStar(accentGfx, addGfx, ix, iy, Math.max(8, Math.min(26, bw * 0.85)) * flick, h.a + Math.PI * 0.25, tone, fade, h.batted);
      st.light(ix, iy, Math.max(70, bw * 2.5), tone, 0.7 * fade);
      if ((s.t + h.id) % 3 === 0) {
        st.parts.add('spark', ix, iy, { a: h.a + Math.PI, spread: 1.5, v: 4.8, life: 15, size: 2, tone, n: 1 });
      }
    }

    /* Rule chevrons / diamonds crisp dark-outlined overlay for colour-blind readability */
    if (h.rule !== 'any') {
      drawRuleLine(accentGfx, sx, sy, dx, dy, h.len, bw * 0.5, h.rule, time, PAL.core, fade * 0.95, true);
    }

    /* Lights: root + midpoint */
    st.light(sx, sy, Math.max(90, bw * 3.0), tone, 0.95 * fade);
    const mid = Math.min(h.len * 0.5, 420);
    st.light(sx + dx * mid, sy + dy * mid, Math.max(110, bw * 3.2), tone, 0.75 * fade);
  }

  function drawLiveArc(h: Hz, s: Sim, st: Stage, time: number): void {
    const fade = fadeU(h);
    if (fade <= 0.01) return;
    const tone = effectiveTone(h);
    const sx = snap(h.x), sy = snap(h.y), ex = snap(h.x2), ey = snap(h.y2);
    const len = Math.hypot(ex - sx, ey - sy);
    if (len < 2) return;
    const hw = Math.max(3, h.w * 0.5);
    const aSlot = acquireArc(h.id);
    const roll = Math.floor(h.t / 3);
    /* Re-roll jagged vertices every 3 ticks (or when endpoints move significantly) */
    if (aSlot.lastRoll !== roll || h.from !== 0 || h.to !== 0 || h.vx !== 0 || h.vy !== 0) {
      aSlot.lastRoll = roll;
      rebuildArcGeometry(aSlot.coreGeom, sx, sy, ex, ey, hw, h.seed, roll);
      rebuildArcGeometry(aSlot.addGeom, sx, sy, ex, ey, Math.max(6, hw * 2.2), h.seed, roll);
    }
    const isChain = h.skin === 'chain' ? 1 : 0;
    fillUniforms(aSlot.coreSlot, time, fade, fade, h.seed, len, h.w, isChain, 0, h.rule, h.batted, 0, false, tone);
    fillUniforms(aSlot.addSlot, time, fade, fade, h.seed, len, h.w * 2.2, isChain, 0, h.rule, h.batted, 0, true, tone);

    /* Endpoint anchor sparks */
    const flick = 0.8 + 0.35 * hash01(h.id * 23 + roll);
    drawPixelStar(accentGfx, addGfx, sx, sy, Math.max(6, hw * 1.4) * flick, time * 2, tone, fade, h.batted);
    drawPixelStar(accentGfx, addGfx, ex, ey, Math.max(6, hw * 1.4) * flick, -time * 2, tone, fade, h.batted);

    if (h.rule !== 'any') {
      drawRuleLine(accentGfx, sx, sy, (ex - sx) / len, (ey - sy) / len, len, hw, h.rule, time, PAL.core, fade, true);
    }
    const mx = (sx + ex) * 0.5, my = (sy + ey) * 0.5;
    st.light(mx, my, Math.max(80, len * 0.45), tone, 0.8 * fade);
    if ((s.t + h.id) % 5 === 0) {
      st.parts.add('spark', mx, my, { v: 3.2, life: 12, size: 2, tone, n: 1 });
    }
  }

  function placeSprite(sh: Sheet, frameIdx: number, x: number, y: number, rot: number, scale: number, tint: number, alpha: number, isAdd: boolean): boolean {
    if (!sh.ready || !sh.frames.length) return false;
    const sp = acquireSprite(isAdd);
    sp.texture = sh.frames[((frameIdx % sh.frames.length) + sh.frames.length) % sh.frames.length];
    sp.position.set(snap(x), snap(y));
    sp.rotation = snapA(rot);
    sp.scale.set(scale);
    sp.tint = tint;
    sp.alpha = alpha;
    return true;
  }

  function drawLiveOrb(h: Hz, s: Sim, st: Stage, time: number): void {
    const fade = fadeU(h);
    if (fade <= 0.01) return;
    const R = Math.max(2, h.r);
    const D = R * 2;
    const sx = snap(h.x), sy = snap(h.y);
    const tone = effectiveTone(h);
    const ramp = h.batted ? [PAL.core, PAL.bone, PAL.steelLight, PAL.void] : RAMPS[tone].hex;
    const velA = (h.vx !== 0 || h.vy !== 0) ? Math.atan2(h.vy, h.vx) : h.a;

    if (h.batted) drawBattedTrail(h, st, fade);

    const drawShaderOrb = (kind: ShaderKind, mode: number, extra = 0, rot = h.a, glowScale = 1.65) => {
      const core = acquireQuad(kind, false, false);
      core.mesh.position.set(sx, sy);
      core.mesh.rotation = rot;
      core.mesh.scale.set(D, D);
      fillUniforms(core.slot, time, fade, fade, h.seed, D, D, mode, extra, h.rule, h.batted, 0, false, tone);

      const add = acquireQuad(kind, true, false);
      add.mesh.position.set(sx, sy);
      add.mesh.rotation = rot;
      add.mesh.scale.set(D * glowScale, D * glowScale);
      fillUniforms(add.slot, time, fade, fade, h.seed, D * glowScale, D * glowScale, mode, extra, h.rule, h.batted, 0, true, tone);
    };

    switch (h.skin) {
      case 'nuke': {
        const frame = Math.floor(h.t / 6) % 12;
        const sc = Math.max(0.5, D / 72);
        const ok = placeSprite(sheets.gaussNuke, frame, sx, sy, velA - Math.PI * 0.5, sc, h.batted ? PAL.bone : 0xFFFFFF, fade, false);
        if (ok) {
          placeSprite(sheets.gaussNukeGlow, frame, sx, sy, velA - Math.PI * 0.5, sc, h.batted ? PAL.core : ramp[0], fade * 0.9, true);
        } else {
          drawShaderOrb('orb_energy', 5, 0, velA, 1.8);
        }
        /* Closing BAT-ME target ring when warhead can be batted! */
        if (h.bat && !h.batted) {
          const pulse = 1 + 0.22 * Math.sin(time * 10);
          const br = (R + 10) * pulse;
          drawDashedCircle(accentGfx, sx, sy, br, 8, 0.55, time * 2.2, PAL.bone, fade * 0.95, 2);
          accentGfx.circle(sx, sy, R + 4).stroke({ color: RAMPS.gold.hex[0], width: 2, alpha: fade * 0.85 });
        }
        /* Warhead exhaust sparks */
        if ((s.t + h.id) % 3 === 0) {
          st.parts.add('smoke', sx - Math.cos(velA) * R, sy - Math.sin(velA) * R, { a: velA + Math.PI, spread: 0.7, v: 2.2, life: 20, size: 4, tone, n: 1 });
        }
        break;
      }
      case 'missile': {
        const sh = h.own === 'apollo' || h.tone === 'green' ? sheets.apolloMissile
          : h.own === 'thanatos' ? sheets.hadesMissile : sheets.aresMissile;
        const frame = Math.floor(h.t / 5);
        const sc = Math.max(0.65, D / Math.max(18, sh.w || 28));
        const ok = placeSprite(sh, frame, sx, sy, velA + Math.PI * 0.5, sc, h.batted ? PAL.bone : 0xFFFFFF, fade, false);
        if (ok && sh === sheets.hadesMissile) {
          placeSprite(sheets.hadesMissileGlow, 0, sx, sy, velA + Math.PI * 0.5, sc, ramp[0], fade * 0.9, true);
        } else if (!ok) {
          drawShaderOrb('orb_energy', 5, 0, velA, 1.5);
        }
        /* Animated thruster flame cone right behind the missile nozzle */
        const ux = Math.cos(velA), uy = Math.sin(velA), nx = -uy, ny = ux;
        const tailDist = ok ? (sh.h * 0.45 * sc) : (R * 1.1);
        const tx = sx - ux * tailDist, ty = sy - uy * tailDist;
        const flen = R * (1.1 + 0.65 * hash01(h.id * 11 + (h.t >> 1)));
        accentGfx.poly([tx + nx * 4, ty + ny * 4, tx - ux * flen, ty - uy * flen, tx - nx * 4, ty - ny * 4]).fill({ color: ramp[0], alpha: fade });
        accentGfx.poly([tx + nx * 2, ty + ny * 2, tx - ux * flen * 0.6, ty - uy * flen * 0.6, tx - nx * 2, ty - ny * 2]).fill({ color: PAL.core, alpha: fade });
        halo(addGfx, tx - ux * 4, ty - uy * 4, R * 0.65, ramp[1], fade * 0.35);
        if ((s.t + h.id) % 3 === 0) {
          st.parts.add('smoke', tx, ty, { a: velA + Math.PI, spread: 0.6, v: 1.6, life: 22, size: 4, tone: 'white', n: 1 });
          st.parts.add('spark', tx, ty, { a: velA + Math.PI, spread: 0.5, v: 3.4, life: 12, size: 2, tone, n: 1 });
        }
        break;
      }
      case 'mine': {
        const frame = Math.floor(h.t / 6) % 4;
        const sc = Math.max(0.55, D / 36);
        const ok = placeSprite(sheets.hadesMine, frame, sx, sy, h.a, sc, h.batted ? PAL.bone : 0xFFFFFF, fade, false);
        if (!ok) drawShaderOrb('orb_energy', 5, 0, h.a, 1.5);
        /* Blink that speeds up exponentially as detonation nears! */
        const total = h.on > 0 && h.on < 1e8 ? h.on : 90;
        const prog = Math.max(0, Math.min(1, (h.t - h.warn) / total));
        const freq = 0.22 + 1.55 * prog * prog;
        const blink = Math.sin(h.t * freq) > (0.3 - 0.55 * prog);
        const ledR = Math.max(2, Math.round(R * 0.22));
        if (blink) {
          accentGfx.circle(sx, sy, ledR + 2).fill({ color: ramp[0], alpha: fade });
          accentGfx.circle(sx, sy, ledR).fill({ color: PAL.core, alpha: fade });
          halo(addGfx, sx, sy, R * (1.2 + 0.45 * prog), ramp[0], fade * (0.32 + 0.28 * prog));
          if (prog > 0.55) accentGfx.circle(sx, sy, R + 3).stroke({ color: PAL.core, width: 2, alpha: fade * 0.85 });
        }
        break;
      }
      case 'tesla': {
        if (R >= 20) {
          /* Large Tesla Sphere: 08_ares_large_tesla_sphere shader */
          drawShaderOrb('orb_energy', 0, 0, 0, 1.75);
          if ((s.t + h.id) % 4 === 0) {
            const ang = hash01(h.id * 41 + s.t) * TAU;
            st.parts.add('spark', sx + Math.cos(ang) * R, sy + Math.sin(ang) * R, { a: ang, spread: 0.9, v: 4.0, life: 14, size: 2, tone, n: 1 });
          }
        } else {
          const sc = Math.max(0.6, D / 36);
          const ok = placeSprite(sheets.smallTesla, Math.floor(h.t / 6), sx, sy, h.a, sc, h.batted ? PAL.bone : ramp[0], fade, false);
          if (!ok) drawShaderOrb('orb_energy', 0, 0, 0, 1.65);
          else halo(addGfx, sx, sy, R * 1.55, ramp[1], fade * 0.35);
        }
        break;
      }
      case 'overdrive':
      case 'exolaser':
      case 'deathray': {
        /* 02b HadesExoEnergyOrb pulsing dendritic sphere */
        drawShaderOrb('orb_energy', 1, 0, 0, 1.8);
        break;
      }
      case 'plasma': {
        const sh = R >= 14 ? sheets.apolloPlasma : sheets.lingerPlasma;
        const sc = Math.max(0.55, D / Math.max(24, sh.w || 36));
        const ok = placeSprite(sh, Math.floor(h.t / 5), sx, sy, velA - Math.PI * 0.5, sc, h.batted ? PAL.bone : 0xFFFFFF, fade, false);
        if (!ok) drawShaderOrb('orb_energy', 5, 0, velA, 1.7);
        else {
          halo(addGfx, sx, sy, R * 1.6, ramp[1], fade * 0.38);
          accentGfx.circle(sx, sy, Math.max(2, R * 0.35)).fill({ color: PAL.core, alpha: fade * 0.9 });
        }
        break;
      }
      case 'laser': {
        const sc = Math.max(0.5, D / 22);
        const ok = placeSprite(sheets.smallLaser, Math.floor(h.t / 5), sx, sy, velA, sc, h.batted ? PAL.bone : ramp[0], fade, false);
        if (!ok) drawShaderOrb('orb_energy', 5, 0, velA, 1.6);
        else halo(addGfx, sx, sy, R * 1.4, ramp[1], fade * 0.35);
        break;
      }
      case 'gas': {
        drawShaderOrb('orb_energy', 2, 0, 0, 1.5);
        break;
      }
      case 'rotor': {
        drawShaderOrb('orb_energy', 3, 0, h.a, 1.45);
        /* Refracting specular glint cross; one that never arms is dead glass: grey, no glint */
        if (h.warn < 1e5) drawPixelStar(accentGfx, addGfx, sx, sy, R * 0.72, h.a + time * 1.5, tone, fade * 0.85, h.batted);
        break;
      }
      case 'lens': {
        drawShaderOrb('orb_energy', 4, 0, h.a, 1.5);
        /* Sharp lens glint at top-left facet */
        const gx = sx - R * 0.35, gy = sy - R * 0.35;
        drawPixelStar(accentGfx, addGfx, gx, gy, Math.max(5, R * 0.45), Math.PI * 0.25, 'white', fade * 0.9, false);
        break;
      }
      case 'portal': {
        const openS = Math.min(1, (h.t - h.warn + 1) / 9) * fade;
        const shapeMode = h.own === 'ares' ? 1 : 0;
        const core = acquireQuad('portal_rift', false, false);
        core.mesh.position.set(sx, sy); core.mesh.rotation = h.a; core.mesh.scale.set(D, D);
        fillUniforms(core.slot, time, fade, openS, h.seed, D, D, shapeMode, 0, h.rule, h.batted, 0, false, tone);
        const add = acquireQuad('portal_rift', true, false);
        add.mesh.position.set(sx, sy); add.mesh.rotation = h.a; add.mesh.scale.set(D * 1.5, D * 1.5);
        fillUniforms(add.slot, time, fade, openS, h.seed, D * 1.5, D * 1.5, shapeMode, 0, h.rule, h.batted, 0, true, tone);
        break;
      }
      case 'holo': {
        if (h.batted && h.driven && R >= 30) {   /* a decoy twin (duo.holo): his picture in projector light, torn in two by a slipping scan line */
          const sh = h.len ? sheets.apollo : sheets.artemis, a = h.a + Math.PI / 2, slip = Math.sin(time * 31 + h.seed * 9) > 0.86 ? 6 : 0;
          if (placeSprite(sh, 0, sx + slip, sy, a, 1, 0x3BD0E2, fade * 0.42, false)) {
            placeSprite(sh, 0, sx - slip, sy, a, 1, 0x3BD0E2, fade * (0.5 + 0.12 * Math.sin(time * 47 + h.seed * 5)), true);
            for (let y = -R * 1.9 + (time * 40) % 8; y < R * 1.9; y += 8) accentGfx.rect(sx - R * 1.9, snap(sy + y), R * 3.8, 2).fill({ color: PAL.void, alpha: 0.4 * fade });
          }
          break;
        }
        drawShaderOrb('holo_ghost', 0, 0, h.a, 1.45);
        break;
      }
      case 'katana':
      case 'slash': {
        const lifeU = h.on > 0 && h.on < 1e8 ? Math.min(1, (h.t - h.warn) / h.on) : 0.5;
        const mode = h.skin === 'katana' ? 1 : 0;
        const core = acquireQuad('slash_katana', false, false);
        core.mesh.position.set(sx, sy); core.mesh.rotation = velA; core.mesh.scale.set(D * 1.2, D * 1.2);
        fillUniforms(core.slot, time, fade, lifeU, h.seed, D * 1.2, D * 1.2, mode, 0, h.rule, h.batted, 0, false, tone);
        const add = acquireQuad('slash_katana', true, false);
        add.mesh.position.set(sx, sy); add.mesh.rotation = velA; add.mesh.scale.set(D * 1.6, D * 1.6);
        fillUniforms(add.slot, time, fade, lifeU, h.seed, D * 1.6, D * 1.6, mode, 0, h.rule, h.batted, 0, true, tone);
        break;
      }
      case 'gauss': {
        /* Armored electromagnetic railgun warhead: dark steel hull, specular bevel, glowing rail slit, shock fins */
        const ux = Math.cos(velA), uy = Math.sin(velA), nx = -uy, ny = ux;
        const L = R * 1.45, W = R * 0.92;
        accentGfx.poly([
          sx + ux * L, sy + uy * L,
          sx + ux * R * 0.15 + nx * W, sy + uy * R * 0.15 + ny * W,
          sx - ux * L + nx * W * 1.15, sy - uy * L + ny * W * 1.15,
          sx - ux * L * 0.65, sy - uy * L * 0.65,
          sx - ux * L - nx * W * 1.15, sy - uy * L - ny * W * 1.15,
          sx + ux * R * 0.15 - nx * W, sy + uy * R * 0.15 - ny * W
        ]).fill({ color: PAL.steelMid, alpha: fade }).stroke({ color: PAL.void, width: 2, alpha: fade });
        /* Top metallic armor plate bevel */
        accentGfx.poly([
          sx + ux * L * 0.88, sy + uy * L * 0.88,
          sx + ux * R * 0.1 + nx * W * 0.72, sy + uy * R * 0.1 + ny * W * 0.72,
          sx - ux * L * 0.75 + nx * W * 0.55, sy - uy * L * 0.75 + ny * W * 0.55,
          sx - ux * L * 0.55, sy - uy * L * 0.55
        ]).fill({ color: PAL.steelHi, alpha: fade });
        /* Glowing core energy channel + bone-white tip */
        accentGfx.moveTo(sx + ux * L * 0.78, sy + uy * L * 0.78).lineTo(sx - ux * L * 0.58, sy - uy * L * 0.58)
          .stroke({ color: ramp[1], width: Math.max(4, R * 0.45), alpha: fade });
        accentGfx.moveTo(sx + ux * L * 0.72, sy + uy * L * 0.72).lineTo(sx - ux * L * 0.25, sy - uy * L * 0.25)
          .stroke({ color: PAL.core, width: Math.max(2, R * 0.22), alpha: fade });
        halo(addGfx, sx, sy, R * 1.35, ramp[0], fade * 0.35);
        break;
      }
      case 'light': {
        /* Crystalline 8-point radiant light lance star (distinct from plain circle) */
        drawPixelStar(accentGfx, addGfx, sx, sy, R * 1.15, velA, tone, fade, h.batted);
        drawPixelStar(accentGfx, addGfx, sx, sy, R * 0.78, velA + Math.PI * 0.25, 'white', fade * 0.9, h.batted);
        break;
      }
      case 'spark': {
        /* Razor 4-point comet diamond spark */
        drawPixelStar(accentGfx, addGfx, sx, sy, Math.max(6, R * 1.35), velA, tone, fade, h.batted);
        if (Math.hypot(h.vx, h.vy) > 1.5) {
          const ux = Math.cos(velA), uy = Math.sin(velA);
          accentGfx.moveTo(sx, sy).lineTo(sx - ux * R * 2.4, sy - uy * R * 2.4).stroke({ color: ramp[0], width: Math.max(2, R * 0.6), alpha: fade * 0.75 });
        }
        break;
      }
      default: {
        drawShaderOrb('orb_energy', 5, 0, velA, 1.65);
        break;
      }
    }

    if (h.rule !== 'any') drawRuleCircle(accentGfx, sx, sy, R, h.rule, time, PAL.core, fade * 0.9);
    st.light(sx, sy, Math.max(55, R * 3.4), tone, Math.min(1, 0.45 + R / 40) * fade);
  }

  function drawLiveBlast(h: Hz, s: Sim, st: Stage, time: number): void {
    const R = blastR(h);
    const fade = fadeU(h);
    if (R <= 1 || fade <= 0.01) return;
    const D = R * 2, sx = snap(h.x), sy = snap(h.y);
    const tone = effectiveTone(h);
    const lifeU = h.on > 0 && h.on < 1e8 ? Math.min(1, (h.t - h.warn + 1) / h.on) : 0.6;

    if (h.skin === 'worm' && sheets.segBlast.ready) {
      const frame = Math.min(6, Math.floor(lifeU * 7));
      placeSprite(sheets.segBlast, frame, sx, sy, h.a, D / 92, h.batted ? PAL.bone : 0xFFFFFF, fade, false);
      halo(addGfx, sx, sy, R * 1.25, RAMPS[tone].hex[0], fade * 0.35);
    } else {
      let kind: ShaderKind = 'blast_nuke';
      let mode = h.skin === 'nuke' ? 0 : 1;
      if (h.skin === 'tesla' || h.skin === 'chain') { kind = 'orb_energy'; mode = 0; }
      else if (h.skin === 'gas') { kind = 'orb_energy'; mode = 2; }
      else if (h.skin === 'portal') { kind = 'portal_rift'; mode = h.own === 'ares' ? 1 : 0; }
      else if (h.skin === 'holo') { kind = 'holo_ghost'; mode = 0; }

      const core = acquireQuad(kind, false, false);
      core.mesh.position.set(sx, sy); core.mesh.rotation = h.a; core.mesh.scale.set(D, D);
      const blastU = kind === 'portal_rift' ? Math.min(1, (h.t - h.warn + 1) / 9) * fade : lifeU;
      fillUniforms(core.slot, time, fade, blastU, h.seed, D, D, mode, 0, h.rule, h.batted, 0, false, tone);

      const glowMul = kind === 'blast_nuke' ? 1.12 : 1.28;
      const add = acquireQuad(kind, true, false);
      add.mesh.position.set(sx, sy); add.mesh.rotation = h.a; add.mesh.scale.set(D * glowMul, D * glowMul);
      fillUniforms(add.slot, time, fade, blastU, h.seed, D * glowMul, D * glowMul, mode, 0, h.rule, h.batted, 0, true, tone);
    }

    if (h.rule !== 'any') drawRuleCircle(accentGfx, sx, sy, R, h.rule, time, PAL.core, fade * 0.9);
    st.light(sx, sy, Math.max(120, R * 2.2), tone, fade);
    if (h.t === h.warn && (s.t + h.id) % 2 === 0) {
      st.parts.add('spark', sx, sy, { v: 6, life: 22, size: 2, tone, n: 6 });
    }
  }

  function drawLiveRing(h: Hz, st: Stage, time: number): void {
    const fade = fadeU(h);
    if (fade <= 0.01 || h.r < 2) return;
    const tone = effectiveTone(h);
    const sx = snap(h.x), sy = snap(h.y);
    const W = Math.max(4, h.w);
    const box = (h.r + W * 0.5 + 4) * 2;
    const mode = (h.skin === 'tesla' || h.skin === 'chain' || h.skin === 'fire' || h.skin === 'overdrive') ? 1 : 0;

    const writeRingUniforms = (slot: HzShaderSlot, size: number, isAdd: boolean) => {
      const gBuf = slot.u.uGaps!;
      const rBuf = slot.u.uRing!;
      const nGaps = Math.min(8, h.gaps.length >> 1);
      gBuf.fill(0);
      for (let i = 0; i < nGaps; i++) {
        gBuf[i * 2] = h.gaps[i * 2];
        gBuf[i * 2 + 1] = h.gaps[i * 2 + 1];
      }
      rBuf[0] = h.r; rBuf[1] = W; rBuf[2] = h.a; rBuf[3] = nGaps;
      fillUniforms(slot, time, fade, fade, h.seed, size, size, mode, 0, h.rule, h.batted, 0, isAdd, tone);
    };

    const core = acquireQuad('ring_wave', false, false);
    core.mesh.position.set(sx, sy); core.mesh.rotation = 0; core.mesh.scale.set(box, box);
    writeRingUniforms(core.slot, box, false);

    const glowBox = (h.r + W * 1.1 + 8) * 2;
    const add = acquireQuad('ring_wave', true, false);
    add.mesh.position.set(sx, sy); add.mesh.rotation = 0; add.mesh.scale.set(glowBox, glowBox);
    writeRingUniforms(add.slot, glowBox, true);

    /* Bright bone gap end-caps so safe openings pop! */
    for (let j = 0; j + 1 < h.gaps.length; j += 2) {
      const a0 = h.gaps[j] + h.a - h.gaps[j + 1];
      const a1 = h.gaps[j] + h.a + h.gaps[j + 1];
      accentGfx.rect(snap(sx + Math.cos(a0) * h.r) - 2, snap(sy + Math.sin(a0) * h.r) - 2, 4, 4)
        .rect(snap(sx + Math.cos(a1) * h.r) - 2, snap(sy + Math.sin(a1) * h.r) - 2, 4, 4)
        .fill({ color: PAL.core, alpha: fade });
    }
    /* Crisp dark-outlined rule glyphs right along non-gap ring arcs */
    if (h.rule !== 'any') {
      const nGlyphs = Math.max(8, Math.round((TAU * h.r) / 42));
      const sz = Math.max(4, Math.min(7, W * 0.4));
      const spinOff = h.rule === 'move' ? time * 1.8 : 0;
      const darkCol = h.rule === 'move' ? RAMPS.orange.hex[3] : RAMPS.green.hex[3];
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < nGlyphs; i++) {
          const a = (i / nGlyphs) * TAU + spinOff;
          let open = false;
          for (let j = 0; j + 1 < h.gaps.length; j += 2) if (Math.abs(wrap(a - h.gaps[j] - h.a)) < h.gaps[j + 1] + 0.08) { open = true; break; }
          if (open) continue;
          const gx = sx + Math.cos(a) * h.r, gy = sy + Math.sin(a) * h.r;
          const tx = -Math.sin(a), ty = Math.cos(a), rx = Math.cos(a), ry = Math.sin(a);
          if (h.rule === 'move') {
            accentGfx.moveTo(gx - tx * sz + rx * sz, gy - ty * sz + ry * sz)
              .lineTo(gx + tx * sz * 0.8, gy + ty * sz * 0.8)
              .lineTo(gx - tx * sz - rx * sz, gy - ty * sz - ry * sz);
          } else {
            accentGfx.moveTo(gx + tx * sz, gy + ty * sz).lineTo(gx + rx * sz, gy + ry * sz)
              .lineTo(gx - tx * sz, gy - ty * sz).lineTo(gx - rx * sz, gy - ry * sz).closePath();
          }
        }
        accentGfx.stroke({ color: pass === 0 ? darkCol : PAL.core, width: pass === 0 ? 5 : 2, alpha: fade * 0.95 });
      }
    }
    st.light(sx, sy, Math.max(90, h.r * 1.4), tone, 0.75 * fade);
  }

  /** the band is where a beam from the far-off core lands: its shaft as 3 stepped dithered bands, no flat wedge */
  function beamFromAfar(h: Hz, s: Sim, time: number, fade: number): void {
    const m = s.mechs.ares; if (!m.on) return;
    const ox = snap(m.x), oy = snap(m.y), W = h.w / 2, H = h.h / 2, tone = effectiveTone(h), col = RAMPS[tone].hex;
    const vert = h.h >= h.w, baseA = Math.atan2(h.y - oy, h.x - ox);
    const bands: [number, number, number][] = [[1.0, col[2], 0.22], [0.62, col[1], 0.30], [0.28, col[0], 0.42]];
    const slices = 16, tick = Math.floor(time * 20);
    for (let b = 0; b < bands.length; b++) {
      const [frac, cHex, al] = bands[b];
      const bw = vert ? W * frac : W, bh = vert ? H : H * frac;
      const pts: [number, number][] = [[h.x - bw, h.y - bh], [h.x + bw, h.y - bh], [h.x + bw, h.y + bh], [h.x - bw, h.y + bh]];
      let minA = 1e9, maxA = -1e9, pL = pts[0], pR = pts[2];
      for (const pt of pts) {
        const da = wrap(Math.atan2(pt[1] - oy, pt[0] - ox) - baseA);
        if (da < minA) { minA = da; pL = pt; }
        if (da > maxA) { maxA = da; pR = pt; }
      }
      for (let i = 0; i < slices; i++) {
        if (b === 0 && ((i + tick) & 1) === 1) continue;
        const u0 = (i + 0.14) / slices, u1 = (i + (b === 2 ? 0.86 : 0.72)) / slices, k0 = u0 * u0, k1 = u1 * u1;
        addGfx.poly([
          snap(ox + (pL[0] - ox) * k0), snap(oy + (pL[1] - oy) * k0),
          snap(ox + (pR[0] - ox) * k0), snap(oy + (pR[1] - oy) * k0),
          snap(ox + (pR[0] - ox) * k1), snap(oy + (pR[1] - oy) * k1),
          snap(ox + (pL[0] - ox) * k1), snap(oy + (pL[1] - oy) * k1)
        ]).fill({ color: cHex, alpha: al * (0.3 + 0.7 * u1) * fade });
      }
    }
    /* light running down the shaft in stepped rings */
    const c = [[h.x - W, h.y - H], [h.x + W, h.y - H], [h.x + W, h.y + H], [h.x - W, h.y + H]];
    for (let i = 0; i < 4; i++) {
      const u = (time * 1.7 + i / 4) % 1, k = u * u, q = c.map(([x, y]) => [snap(ox + (x - ox) * k), snap(oy + (y - oy) * k)]).flat();
      addGfx.poly(q).stroke({ color: i & 1 ? col[0] : col[1], width: 2, alpha: (0.14 + u * 0.44) * fade });
    }
    drawPixelStar(accentGfx, addGfx, ox, oy, 22 + 4 * Math.sin(time * 38), time * 1.2, tone, fade);
  }

  function drawLiveZone(h: Hz, s: Sim, st: Stage, time: number): void {
    const fade = fadeU(h);
    if (fade <= 0.01 || h.w <= 1 || h.h <= 1) return;
    if (h.skin === 'deathray') beamFromAfar(h, s, time, fade);
    const tone = effectiveTone(h);
    const sx = snap(h.x), sy = snap(h.y);
    const lifeU = h.on > 0 && h.on < 1e8 ? Math.min(1, (h.t - h.warn + 1) / h.on) : 0.5;

    let kind: ShaderKind = 'zone_field';
    let mode = 0;
    if (h.skin === 'katana') { kind = 'slash_katana'; mode = 1; }
    else if (h.skin === 'slash') { kind = 'slash_katana'; mode = 0; }
    else if (h.skin === 'portal') { kind = 'portal_rift'; mode = h.own === 'ares' ? 1 : 0; }
    else if (h.skin === 'holo') { kind = 'zone_field'; mode = 1; }
    else if (h.skin === 'fire' || h.skin === 'overdrive') { kind = 'zone_field'; mode = 2; }
    else if (h.skin === 'gas') { kind = 'zone_field'; mode = 3; }
    else if (h.skin === 'deathray') { kind = 'zone_field'; mode = 5; }
    else if (h.skin === 'tesla' || h.skin === 'pulse' || h.skin === 'chain') { kind = 'zone_field'; mode = 4; }

    const isBigProof = kind === 'zone_field' && h.w * h.h > 3e5;
    const zoneU = kind === 'portal_rift' ? Math.min(1, (h.t - h.warn + 1) / 9) * fade : lifeU;
    const core = acquireQuad(kind, false, false);
    core.mesh.position.set(sx, sy); core.mesh.rotation = h.a; core.mesh.scale.set(h.w, h.h);
    if (core.slot.u.uClip && core.slot.u.uXform) {
      const cl = core.slot.u.uClip, xf = core.slot.u.uXform;
      if (isBigProof && s.rect) { cl[0] = s.rect.AX + 2; cl[1] = s.rect.AY + 2; cl[2] = s.rect.AX + s.rect.AW - 2; cl[3] = s.rect.AY + s.rect.AH - 2; }
      else { cl[0] = cl[1] = cl[2] = cl[3] = 0; }
      xf[0] = sx; xf[1] = sy; xf[2] = Math.cos(h.a); xf[3] = Math.sin(h.a);
    }
    fillUniforms(core.slot, time, fade, zoneU, h.seed, h.w, h.h, mode, 0, h.rule, h.batted, 0, false, tone);

    /* room-sized planes (Draedon's proof) are clipped to the fight box; skip wide glow/light wash */
    if (isBigProof) return;
    const add = acquireQuad(kind, true, false), soft = kind === 'zone_field' && (mode === 5 || mode === 0), aw = soft ? h.w + 48 : h.w * 1.12, ah = soft ? h.h + 48 : h.h * 1.12;
    add.mesh.position.set(sx, sy); add.mesh.rotation = h.a; add.mesh.scale.set(aw, ah);
    if (add.slot.u.uClip) { add.slot.u.uClip[0] = add.slot.u.uClip[1] = add.slot.u.uClip[2] = add.slot.u.uClip[3] = 0; }
    fillUniforms(add.slot, time, fade, zoneU, h.seed, aw, ah, mode, 0, h.rule, h.batted, 0, true, tone);

    if (h.rule !== 'any') {
      const ca = Math.cos(h.a), sa = Math.sin(h.a);
      drawRuleLine(accentGfx, sx - ca * h.w * 0.5, sy - sa * h.w * 0.5, ca, sa, h.w, h.h * 0.5, h.rule, time, PAL.core, fade * 0.95, true);
    }
    st.light(sx, sy, Math.max(80, Math.hypot(h.w, h.h) * 0.7), tone, 0.7 * fade);
  }

  function drawLiveCone(h: Hz, s: Sim, st: Stage, time: number): void {
    const fade = fadeU(h);
    if (fade <= 0.01 || h.len <= 2 || h.spread <= 0.01) return;
    const tone = effectiveTone(h);
    const sx = snap(h.x), sy = snap(h.y);
    const halfSpan = h.len * Math.sin(Math.min(h.spread, 1.48));
    const quadH = Math.max(8, halfSpan * 2);

    let mode = 3;
    if (h.skin === 'fire' || h.skin === 'overdrive' || h.skin === 'plasma') mode = 0;
    else if (h.skin === 'light' || h.skin === 'laser' || h.skin === 'exolaser' || h.skin === 'deathray') mode = 1;
    else if (h.skin === 'gas') mode = 2;

    const core = acquireQuad('cone_sweep', false, true);
    core.mesh.position.set(sx, sy); core.mesh.rotation = h.a; core.mesh.scale.set(h.len, quadH);
    fillUniforms(core.slot, time, fade, fade, h.seed, h.len, quadH, mode, h.spread, h.rule, h.batted, 0, false, tone);

    const add = acquireQuad('cone_sweep', true, true);
    add.mesh.position.set(sx, sy); add.mesh.rotation = h.a; add.mesh.scale.set(h.len * 1.05, quadH * 1.15);
    fillUniforms(add.slot, time, fade, fade, h.seed, h.len * 1.05, quadH * 1.15, mode, h.spread, h.rule, h.batted, 0, true, tone);

    drawPixelStar(accentGfx, addGfx, sx, sy, Math.max(8, Math.min(22, quadH * 0.16)), h.a, tone, fade, h.batted);
    if (h.rule !== 'any') {
      drawRuleLine(accentGfx, sx, sy, Math.cos(h.a), Math.sin(h.a), h.len, halfSpan * 0.45, h.rule, time, PAL.core, fade * 0.95, true);
    }
    st.light(sx + Math.cos(h.a) * h.len * 0.45, sy + Math.sin(h.a) * h.len * 0.45, Math.max(100, h.len * 0.75), tone, 0.8 * fade);
    if (mode === 0 && (s.t + h.id) % 3 === 0) {
      const ra = h.a + (hash01(h.id * 19 + s.t) - 0.5) * h.spread * 1.8;
      st.parts.add('ember', sx + Math.cos(ra) * h.len * 0.3, sy + Math.sin(ra) * h.len * 0.3, { a: ra, spread: 0.4, v: 5.5, life: 16, size: 2, tone, n: 1 });
    }
  }

  function drawLiveBody(h: Hz, st: Stage, time: number): void {
    const fade = fadeU(h);
    if (fade <= 0.01 || h.pts.length < 3) return;
    const tone = effectiveTone(h);
    const ramp = RAMPS[tone].hex;
    const kind: ShaderKind = h.skin === 'holo' ? 'holo_ghost' : 'orb_energy';
    const mode = h.skin === 'tesla' || h.skin === 'chain' ? 0 : h.skin === 'gas' ? 2 : 5;

    for (let i = 0; i + 2 < h.pts.length; i += 3) {
      const px = snap(h.pts[i]), py = snap(h.pts[i + 1]), pr = Math.max(3, h.pts[i + 2]);
      if (i + 5 < h.pts.length) {
        accentGfx.moveTo(px, py).lineTo(snap(h.pts[i + 3]), snap(h.pts[i + 4]))
          .stroke({ color: ramp[1], width: Math.max(2, pr * 0.55), alpha: fade * 0.85 });
      }
      const core = acquireQuad(kind, false, false);
      core.mesh.position.set(px, py); core.mesh.rotation = 0; core.mesh.scale.set(pr * 2, pr * 2);
      fillUniforms(core.slot, time, fade, fade, h.seed + i * 0.07, pr * 2, pr * 2, mode, 0, h.rule, h.batted, 0, false, tone);
    }
    st.light(h.pts[0], h.pts[1], 100, tone, 0.7 * fade);
  }

  function mount(st: Stage): void {
    if (teleGfx.parent !== st.L.tele) st.L.tele.addChild(teleGfx);
    if (hazRoot.parent !== st.L.haz) st.L.haz.addChild(hazRoot);
    if (addRoot.parent !== st.L.add) st.L.add.addChild(addRoot);
  }
  function specks(): void { for (const k of SHADER_KINDS) { const q = acquireQuad(k, false, false); q.mesh.position.set(640, 360); q.mesh.scale.set(1); } }
  return {
    warm(st: Stage): void {
      mount(st);
      specks();
    },
    draw(s: Sim, st: Stage, dt: number): void {
      mount(st);
      if (plainMode && plainGfx.parent !== st.L.front) st.L.front.addChild(plainGfx);

      frameId++;
      clock += Math.min(0.05, Math.max(0, dt || 1 / 60));
      const time = s.t / 60;
      const rooms = 'ch' in s ? s as unknown as WalkSim : null;

      teleGfx.clear();
      accentGfx.clear();
      addGfx.clear();
      if (plainMode) plainGfx.clear();

      for (const key in hazUsed) { hazPrev[key] = hazUsed[key]; hazUsed[key] = 0; }
      for (const key in addUsed) { addPrev[key] = addUsed[key]; addUsed[key] = 0; }
      hazSpPrev = hazSpUsed; hazSpUsed = 0;
      addSpPrev = addSpUsed; addSpUsed = 0;

      if (frameId === 1) specks();   /* a fight entered without the select screen compiles in its first, dark frame */
      for (let i = 0; i < s.hz.length; i++) {
        const h = s.hz[i];
        if (h.dead) continue;
        if (rooms && h.k === 'arc' && h.t < h.warn) { ray.warn({ ...h, a: Math.atan2(h.y2 - h.y, h.x2 - h.x), len: Math.hypot(h.x2 - h.x, h.y2 - h.y), va: 0 }, rooms, st, time); if (plainMode) plainHz(plainGfx, h); continue; }   /* lightning is announced like light */
        if (rooms && h.k === 'beam') { if (h.t < h.warn) ray.warn(h, rooms, st, time); else ray.live(h, rooms, st, time); if (plainMode) plainHz(plainGfx, h); continue; }
        if (h.skin === 'worm' && (h.k === 'body' || h.k === 'orb')) {   /* drawn by a rig, or by the machine's own sprite */
          if (plainMode) plainHz(plainGfx, h);
          continue;
        }
        /* a long LIVE ray leaves the picture (never warn telegraphs, and never downward furnace fire jets that would cross the HUD) */
        const len = h.len, poly = s.fb?.poly, x0 = h.x, y0 = h.y;
        const isWarn = h.t < h.warn && !(h.k === 'orb' && h.warn > 1e5);
        if (!isWarn && h.k === 'beam' && len >= 400 && poly && !(h.skin === 'fire' && Math.sin(h.a) > 0.7)) {
          const ex = x0 + Math.cos(h.a) * len, ey = y0 + Math.sin(h.a) * len;
          const nearPortal = (px: number, py: number) => s.hz.some((p) => !p.dead && p.skin === 'portal' && Math.hypot(p.x - px, p.y - py) < 96);
          if (!insidePoly(ex, ey, poly) && !nearPortal(ex, ey)) h.len = Math.max(len, 1700);
          /* the near end too, unless a machine or portal is standing there firing it */
          if (!insidePoly(x0, y0, poly) && !nearPortal(x0, y0) && !Object.values(s.mechs).some((m) => m.on && (Math.hypot(m.x - x0, m.y - y0) < 110 || m.arms.some((r) => r.on && Math.hypot(r.x - x0, r.y - y0) < 110)))) { h.x -= Math.cos(h.a) * 900; h.y -= Math.sin(h.a) * 900; h.len += 900; }
        }
        if (isWarn) {      /* an orb that never arms is a thing, not a threat: rotors, the ball in his jaws */
          drawTelegraph(teleGfx, h, time, rooms ? undefined : s.rect);
        } else {
          switch (h.k) {
            case 'beam': drawLiveBeam(h, s, st, time); break;
            case 'arc': drawLiveArc(h, s, st, time); break;
            case 'orb': drawLiveOrb(h, s, st, time); break;
            case 'blast': drawLiveBlast(h, s, st, time); break;
            case 'ring': drawLiveRing(h, st, time); break;
            case 'zone': drawLiveZone(h, s, st, time); break;
            case 'cone': drawLiveCone(h, s, st, time); break;
            case 'body': drawLiveBody(h, st, time); break;
          }
        }
        h.len = len; h.x = x0; h.y = y0;
        if (plainMode) plainHz(plainGfx, h);
      }

      /* Hide unused pooled slots (zero destruction / zero allocation) */
      for (const key in hazPools) {
        const pool = hazPools[key], used = hazUsed[key] || 0, prev = hazPrev[key] || 0;
        for (let i = used; i < prev; i++) pool[i].mesh.visible = false;
      }
      for (const key in addPools) {
        const pool = addPools[key], used = addUsed[key] || 0, prev = addPrev[key] || 0;
        for (let i = used; i < prev; i++) pool[i].mesh.visible = false;
      }
      for (let i = hazSpUsed; i < hazSpPrev; i++) hazSprites[i].visible = false;
      for (let i = addSpUsed; i < addSpPrev; i++) addSprites[i].visible = false;

      /* Return expired ArcSlots and TrailBufs to free lists */
      for (const [id, a] of arcById) {
        if (a.lastFrame !== frameId) {
          a.coreMesh.visible = false; a.addMesh.visible = false;
          arcById.delete(id); arcFree.push(a);
        }
      }
      for (const [id, tb] of trails) {
        if (tb.lastFrame !== frameId) {
          trails.delete(id); trailFree.push(tb);
        }
      }
      void clock;
    },

    release(): void {
      teleGfx.destroy();
      accentGfx.destroy();
      addGfx.destroy();
      plainGfx.destroy();
      for (const key in hazPools) for (const q of hazPools[key]) q.mesh.destroy();
      for (const key in addPools) for (const q of addPools[key]) q.mesh.destroy();
      for (const a of arcById.values()) { a.coreMesh.destroy(); a.addMesh.destroy(); a.coreGeom.destroy(); a.addGeom.destroy(); }
      for (const a of arcFree) { a.coreMesh.destroy(); a.addMesh.destroy(); a.coreGeom.destroy(); a.addGeom.destroy(); }
      arcById.clear(); arcFree.length = 0; trails.clear(); trailFree.length = 0;
      hazRoot.destroy({ children: true });
      addRoot.destroy({ children: true });
    }
  };
}

/** Thin exact hurt-shape overlay (used when ?plain=1 is in the URL). */
export function plainHz(g: Graphics, h: Hz): void {
  const c = INK[h.tone], live = h.t >= h.warn, u = warnU(h), al = live ? fadeU(h) * 0.9 : 0.35 + 0.35 * u;
  const X = Math.cos(h.a), Y = Math.sin(h.a);
  if (h.k === 'orb') g.circle(h.x, h.y, h.r).stroke({ color: 0xFFFFFF, width: 2, alpha: al });
  if (h.k === 'beam') {
    const bw = live ? beamW(h) : h.w, hw = bw * 0.5, nx = -Y, ny = X, ex = h.x + X * h.len, ey = h.y + Y * h.len;
    g.poly([h.x + nx * hw, h.y + ny * hw, ex + nx * hw, ey + ny * hw, ex - nx * hw, ey - ny * hw, h.x - nx * hw, h.y - ny * hw])
      .stroke({ color: live ? 0xFFFFFF : c, width: 2, alpha: al });
  }
  if (h.k === 'arc') {
    const dx = h.x2 - h.x, dy = h.y2 - h.y, l = Math.max(1, Math.hypot(dx, dy)), nx = -dy / l * h.w * 0.5, ny = dx / l * h.w * 0.5;
    g.poly([h.x + nx, h.y + ny, h.x2 + nx, h.y2 + ny, h.x2 - nx, h.y2 - ny, h.x - nx, h.y - ny])
      .stroke({ color: live ? 0xFFFFFF : c, width: 2, alpha: al });
  }
  if (h.k === 'blast') {
    g.circle(h.x, h.y, live ? blastR(h) : h.r * u).stroke({ color: 0xFFFFFF, width: 2, alpha: al });
    g.circle(h.x, h.y, h.r).stroke({ color: c, width: 2, alpha: al * 0.5 });
  }
  if (h.k === 'zone') {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [h.x + X * a * h.w / 2 - Y * b * h.h / 2, h.y + Y * a * h.w / 2 + X * b * h.h / 2]);
    g.poly(q).stroke({ color: live ? 0xFFFFFF : c, width: 2, alpha: al });
  }
  if (h.k === 'cone') g.moveTo(h.x, h.y).arc(h.x, h.y, h.len, h.a - h.spread, h.a + h.spread).lineTo(h.x, h.y).stroke({ color: live ? 0xFFFFFF : c, width: 2, alpha: al });
  if (h.k === 'ring') {
    const hw = h.w * 0.5;
    for (let i = 0, n = 72; i < n; i++) {
      const a = i / n * TAU, a1 = a + TAU / n; let open = false;
      for (let j = 0; j + 1 < h.gaps.length; j += 2) if (Math.abs(wrap(a - h.gaps[j] - h.a)) < h.gaps[j + 1]) open = true;
      if (!open) {
        g.moveTo(h.x + Math.cos(a) * (h.r + hw), h.y + Math.sin(a) * (h.r + hw)).lineTo(h.x + Math.cos(a1) * (h.r + hw), h.y + Math.sin(a1) * (h.r + hw));
        if (h.r - hw > 1) g.moveTo(h.x + Math.cos(a) * (h.r - hw), h.y + Math.sin(a) * (h.r - hw)).lineTo(h.x + Math.cos(a1) * (h.r - hw), h.y + Math.sin(a1) * (h.r - hw));
      }
    }
    g.stroke({ color: live ? 0xFFFFFF : c, width: 2, alpha: al });
  }
  if (h.k === 'body') {
    for (let i = 0; i + 2 < h.pts.length; i += 3) g.circle(h.pts[i], h.pts[i + 1], h.pts[i + 2]).stroke({ color: 0xFFFFFF, width: 2, alpha: al });
  }
}
