/* Artemis and Apollo, drawn from their state only. Frame order and offsets: WotM ExoTwinAnimation.cs and
   CommonExoTwinFunctionalities.cs (Lucille Karma, MIT), art Calamity. Sheets 10x9 read down the columns, facing up. */
import { Container, Sprite, Texture } from 'pixi.js';
import { TAU, type Mech, type Tone } from '../types.ts';
import type { Sim } from '../sim.ts';
import type { Stage } from '../gfx/stage.ts';
import type { Rig } from './index.ts';
import { scaleOf } from '../mech.ts';
import { sheet, snap, snapA, sprite } from './atlas.ts';
import { artTex, BAYER, clamp, Ink, mix, noise, rimFrom, rimLight, silhouette } from './twins-art.ts';

const SIDES = [-1, 1];
const FW = 204, FH = 226, NERVE = 14, LINK = 13, HIST = 16;
/** near white, light, tone, deep, dark */
type Ramp = readonly [number, number, number, number, number];
interface Look { tone: Tone; ramp: Ramp; }
const LOOK: Record<'artemis' | 'apollo', Look> = {
  artemis: { tone: 'orange', ramp: [0xfff4e0, 0xffc27a, 0xf28a2e, 0xa84e18, 0x42200f] },
  apollo: { tone: 'green', ramp: [0xf2ffe8, 0xc8ffb0, 0x5fd06a, 0x2a7a44, 0x12301f] }
};
const css = (c: number): string => '#' + c.toString(16).padStart(6, '0');

/** dithered glow, white: tint it */
const halo = (r: number): Texture => artTex(r * 2, r * 2, (px) => {
  for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
    const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r, b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
    const a = d < 0.36 ? 0.4 : d < 0.62 ? 0.2 : d < 0.84 ? 0.09 : d < 1 && b < 0.45 ? 0.07 : 0;
    if (a) px(x, y, `rgba(255,255,255,${a})`);
  }
});

/** the lens glint, 6 steps of 2 ticks. Artemis: a long cross with chevrons running out (move). Apollo: a star inside a still diamond. */
function glintTex(ramp: Ramp, move: boolean): Texture[] {
  const N = 61, C = 30, LEN = [13, 28, 29, 24, 17, 9], CORE = [3, 6, 5, 4, 3, 2];
  return LEN.map((len, f) => artTex(N, N, (px) => {
    const m = new Uint8Array(N * N);
    const put = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < N && y < N) { const i = y * N + x; if (!m[i] || v < m[i]) m[i] = v; } };
    /* 1 white, 2 light, 3 tone */
    for (let y = -C; y <= C; y++) for (let x = -C; x <= C; x++) {
      const ax = Math.abs(x), ay = Math.abs(y), lo = Math.min(ax, ay), hi = Math.max(ax, ay), d = ax + ay;
      /* long rays: thick at the heart, a single px at the tip */
      const thick = hi < len * 0.3 ? 2 : hi < len * 0.6 ? 1 : 0;
      if (hi <= len && lo <= thick) put(C + x, C + y, lo === 0 && hi < len * 0.7 ? 1 : hi < len * 0.85 ? 2 : 3);
      if (ax === ay && ax <= len * 0.45) put(C + x, C + y, ax < len * 0.25 ? 2 : 3);
      if (d <= CORE[f]) put(C + x, C + y, 1); else if (d <= CORE[f] + 2) put(C + x, C + y, 2); else if (d <= CORE[f] + 3) put(C + x, C + y, 3);
    }
    if (f > 0 && f < 5) {
      if (move) for (const s of [-1, 1]) for (const at of [6 + f * 4, 12 + f * 4]) for (let i = 0; i <= 4; i++) for (let w = 0; w < 2; w++) { put(C + s * (at - i - w), C - i - 3, 3 - w); put(C + s * (at - i - w), C + i + 3, 3 - w); }
      else { const R = 17; for (let i = 0; i <= R; i++) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { if (i > 3 && i < R - 3) { put(C + sx * i, C + sy * (R - i), 2); put(C + sx * i, C + sy * (R - i - 1), 3); } } }
    }
    const col = ['', css(ramp[0]), css(ramp[1]), css(ramp[2])];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = m[y * N + x];
      if (v) px(x, y, col[v]);
      else if ((x && m[y * N + x - 1]) || (x < N - 1 && m[y * N + x + 1]) || (y && m[y * N + x - N]) || (y < N - 1 && m[y * N + x + N])) px(x, y, '#05060b');
    }
  }));
}

/** scorch and hot cracks on art px, kept inside the hull of the frame it is painted over */
function scars(mask: HTMLCanvasElement, sx: number, sy: number, seed: number, cracks: number, blots: number, hot: Ramp): Texture {
  const hull = mask.getContext('2d')!.getImageData(sx, sy, FW, FH).data;
  let n = seed; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  return artTex(FW / 2, FH / 2, (px) => {
    const put = (x: number, y: number, col: string) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < FW / 2 && y < FH / 2 && hull[((y * 2) * FW + x * 2) * 4 + 3]) px(x, y, col); };
    for (let b = 0; b < blots; b++) {
      const x = 33 + 36 * r(), y = 36 + 34 * r(), R = 4 + r() * 6;
      for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) { const d = Math.hypot(i, j) / R; if (d < 1 && (d < 0.55 || ((i + j) & 1))) put(x + i, y + j, 'rgba(5,6,11,.85)'); }
    }
    for (let k = 0; k < cracks; k++) {
      let x = 34 + 34 * r(), y = 34 + 36 * r(), a = r() * TAU;
      const len = 7 + r() * 11;
      for (let i = 0; i < len; i++) { a += (r() - 0.5) * 1.4; x += Math.cos(a); y += Math.sin(a); put(x, y, '#05060b'); if (i > 1 && i < len - 2) put(x, y + 1, css(i % 7 < 3 ? hot[1] : hot[3])); }
    }
  });
}
/** a star of cracks in the glass, centred */
const lensCrack = (): Texture => artTex(34, 26, (px) => {
  let n = 71; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 6; k++) {
    let x = 13, y = 11, a = k * 1.1 + r();
    const len = 7 + r() * 7;
    for (let i = 0; i < len; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a); y += Math.sin(a) * 0.75; px(x | 0, y | 0, '#05060b'); if (i < len - 2) px((x | 0) + 1, y | 0, '#ede7de'); }
  }
});

export function twinRig(st: Stage, id: 'artemis' | 'apollo'): Rig {
  const { tone, ramp } = LOOK[id], red = id === 'artemis';
  const base = sheet(id, 10, 9), glow = sheet(id + '-glow', 10, 9), wreck = sheet(id + '-dead');
  const HALO = halo(22), GLINT = glintTex(ramp, red), CRACK = lensCrack();
  let SCAR: Texture[] | null = null;

  const root = new Container(), add = new Container(), front = new Container();
  const flame = new Ink(), cords = new Ink(), hot = new Ink(true), solid = new Ink(), fire = new Ink(true);
  const ghosts = Array.from({ length: 3 }, () => sprite());
  const bloom = sprite(); bloom.texture = HALO; bloom.tint = ramp[2];
  const rimT = sprite(), rim = sprite(), body = sprite(), lamps = sprite(), scar = sprite(), crack = sprite(), flash = sprite(), lit = sprite();
  const posed = [body, lamps, flash, rim, rimT, lit];
  flash.blendMode = 'add';
  root.addChild(bloom, cords.c, flame.c, ...ghosts, rimT, rim, body, scar, lamps, crack, flash, solid.c);
  const eye = sprite(); eye.texture = HALO;
  add.addChild(lit, eye, hot.c, fire.c);
  const glint = sprite(); glint.visible = false; const glintAdd = sprite(); glintAdd.blendMode = 'add'; glintAdd.visible = false;
  front.addChild(glint, glintAdd);
  root.visible = add.visible = front.visible = false;

  /* two nerve cords: x, y, last x, last y */
  const nerve = [new Float32Array(NERVE * 4), new Float32Array(NERVE * 4)];
  const hist = new Float32Array(HIST * 4);
  let lastT = -1, lastHurt = 0, flashAt = -99, lastLens = 0, glintAt = -99, lastGlint = -99;
  let popFor: string | null = null, popAt = 0, head = 0, fresh = true;

  function reset(x: number, y: number, a: number): void {
    const fx = Math.cos(a), fy = Math.sin(a);
    for (let c = 0; c < 2; c++) for (let i = 0, n = nerve[c]; i < NERVE; i++) {
      n[i * 4] = n[i * 4 + 2] = x - fx * (30 + i * LINK) + -fy * (c ? 22 : -22);
      n[i * 4 + 1] = n[i * 4 + 3] = y - fy * (30 + i * LINK) + fx * (c ? 22 : -22);
    }
    for (let i = 0; i < HIST; i++) { hist[i * 4] = x; hist[i * 4 + 1] = y; hist[i * 4 + 2] = a; }
    fresh = false;
  }

  /** one tick of the cords: drag, a pull to the rear, a slow sway; then the links keep their length */
  function sim(c: number, x: number, y: number, a: number, k: number, T: number, dead: boolean): void {
    const n = nerve[c], side = c ? 1 : -1, fx = Math.cos(a), fy = Math.sin(a), rx = -fy, ry = fx, L = LINK * k;
    n[0] = x + (-fx * 30 + rx * side * 26) * k; n[1] = y + (-fy * 30 + ry * side * 26) * k;
    for (let i = 1; i < NERVE; i++) {
      const j = i * 4, vx = (n[j] - n[j + 2]) * 0.86, vy = (n[j + 1] - n[j + 3]) * 0.86, sway = Math.sin(T * 0.06 - i * 0.62 + c * 2.4) * 0.2 * (i / NERVE) + side * (i < 7 ? 0.06 : -0.012);
      n[j + 2] = n[j]; n[j + 3] = n[j + 1];
      n[j] += vx + (dead ? 0 : -fx * 0.42 + rx * sway); n[j + 1] += vy + (dead ? 0.35 : -fy * 0.42 + ry * sway);
    }
    for (let i = 1; i < NERVE; i++) {
      const j = i * 4, q = j - 4;
      /* a little stiffness: lean toward carrying straight on */
      const ux = i > 1 ? n[q] - n[q - 4] : -fx * L, uy = i > 1 ? n[q + 1] - n[q - 3] : -fy * L;
      n[j] += (n[q] + ux - n[j]) * 0.18; n[j + 1] += (n[q + 1] + uy - n[j + 1]) * 0.18;
      const dx = n[j] - n[q], dy = n[j + 1] - n[q + 1], d = Math.hypot(dx, dy) || 1;
      n[j] = n[q] + dx / d * L; n[j + 1] = n[q + 1] + dy / d * L;
    }
  }

  /** a two art px cable with its lit side and a bulb at the end */
  function drawNerve(c: number, k: number, dim: number, live: boolean, T: number): void {
    const n = nerve[c];
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < NERVE; i++) {
      const j = i * 4, q = j - 4, u = i / (NERVE - 1);
      const x0 = snap(n[q]), y0 = snap(n[q + 1]), x1 = snap(n[j]), y1 = snap(n[j + 1]);
      if (!pass) cords.line(x0, y0, x1, y1, (u < 0.75 ? 8 : 6) * k, 0x05060b);
      else {
        const col = u < 0.2 ? 0x1b2028 : u < 0.4 ? ramp[4] : u < 0.62 ? ramp[3] : u < 0.85 ? ramp[2] : ramp[1];
        cords.line(x0, y0, x1, y1, 4 * k, mix(col, 0x10111c, dim));
        cords.line(x0 - 1, y0 - 1, x1 - 1, y1 - 1, 2, mix(u < 0.4 ? 0x5f7188 : u < 0.7 ? ramp[2] : ramp[1], 0x10111c, dim), 0.9);
        /* a pulse of data running to the tip */
        if (live && i === ((T >> 2) + c * 5) % (NERVE + 4)) { cords.block(x1, y1, 4, ramp[0]); hot.dia(x1, y1, 10, ramp[2], 0.7); }
      }
    }
    const e = (NERVE - 1) * 4;
    cords.dia(n[e], n[e + 1], 14 * k, 0x05060b); cords.dia(n[e], n[e + 1], 9 * k, mix(ramp[2], 0x10111c, dim)); cords.dia(n[e], n[e + 1], 4, mix(ramp[0], 0x10111c, dim));
    if (live) hot.dia(n[e], n[e + 1], 12 * k, ramp[3], 0.6);
  }

  /** a ribbon that bends: ramp passes, outer first. u runs from nozzle to tip */
  function jet(x: number, y: number, a: number, len: number, w: number, bend: number, bulb: number, T: number, seed: number, dim: number): void {
    const dx = Math.cos(a), dy = Math.sin(a), rx = -dy, ry = dx, N = 8;
    for (let p = 0; p < 4; p++) {
      const L = len * (1 - p * 0.2), W = w * (1 - p * 0.26), col = mix(ramp[3 - p], 0x10111c, dim);
      let px = x, py = y;
      for (let i = 1; i <= N; i++) {
        const u = i / N, wob = noise(T >> 1, seed + i) * 3.5 * u + bend * u * u;
        const qx = snap(x + dx * L * u + rx * wob), qy = snap(y + dy * L * u + ry * wob);
        const um = (i - 0.5) / N, swell = 1 + bulb * Math.sin(um * 9 - T * 0.7 + seed) * 0.42;
        const wd = Math.max(2, snap(W * Math.pow(1 - um, bulb ? 0.6 : 0.85) * swell * (um < 0.12 ? 0.75 : 1)));
        flame.line(px, py, qx, qy, wd, col);
        if (p === 2 && !dim) fire.line(px, py, qx, qy, wd * 0.6, ramp[3], 0.55);
        px = qx; py = qy;
      }
    }
  }

  function thrusters(m: Mech, x: number, y: number, k: number, T: number, dim: number): void {
    const fx = Math.cos(m.a), fy = Math.sin(m.a), rx = -fy, ry = fx, back = m.a + Math.PI;
    const speed = Math.hypot(m.vx, m.vy), fl = clamp(m.flame), side = m.vx * rx + m.vy * ry, ahead = m.vx * fx + m.vy * fy;
    const stretch = clamp(ahead / 14, -0.4, 1.6), flick = 1 + noise(T >> 1, red ? 3 : 4) * 0.12, bend = clamp(side * -9, -90, 90) * k;
    const bx = x - fx * 44 * k, by = y - fy * 44 * k;
    if (red) {
      /* one long lance with chevrons running down it */
      const len = (62 + 84 * fl + 70 * Math.max(0, stretch)) * flick * k, w = (18 + 12 * fl) * k;
      jet(bx, by, back, len, w, bend, 0, T, 11, dim);
      for (let c = 0; c < 3; c++) {
        const u = ((T * 0.045 + c / 3) % 1), at = len * (0.2 + 0.75 * u), s = (w * 0.62) * (1 - u * 0.6), o = bend * (at / len) * (at / len);
        const cx = bx - fx * at + rx * o, cy = by - fy * at + ry * o;
        for (const d of SIDES) flame.line(snap(cx - fx * 5), snap(cy - fy * 5), snap(cx + fx * s * 0.6 + rx * d * s), snap(cy + fy * s * 0.6 + ry * d * s), u < 0.5 ? 4 : 2, mix(u < 0.55 ? ramp[1] : ramp[2], 0x10111c, dim));
      }
    } else {
      /* two fat tongues that splay, shedding drops of plasma */
      const len = (44 + 50 * fl + 42 * Math.max(0, stretch)) * flick * k, w = (15 + 8 * fl) * k;
      for (const d of SIDES) {
        const ox = bx + rx * d * 17 * k, oy = by + ry * d * 17 * k, a = back - d * (0.34 - 0.2 * clamp(speed / 14));
        jet(ox, oy, a, len, w, bend, 1, T, d > 0 ? 23 : 31, dim);
        const u = ((T * 0.035 + (d > 0 ? 0.5 : 0)) % 1), at = len * (0.8 + u * 0.7), s = snap((9 - u * 6) * k);
        const gx = ox + Math.cos(a) * at + rx * bend * (0.6 + u), gy = oy + Math.sin(a) * at + ry * bend * (0.6 + u);
        flame.dia(gx, gy, s * 2, mix(ramp[3], 0x10111c, dim)); flame.dia(gx, gy, s, mix(ramp[1], 0x10111c, dim));
      }
    }
    flame.dia(bx, by, 14 * k, mix(ramp[0], 0x10111c, dim));
    if (!dim) {
      st.light(bx - fx * 30, by - fy * 30, (50 + 60 * fl) * k, tone, 0.35 + 0.4 * fl);
      if (fl > 0.3) st.heat(bx - fx * 50 * k, by - fy * 50 * k, 34 * k, fl * 0.7);
    }
  }

  /** light pulled into the muzzle, then the star when it lets go */
  function muzzle(x: number, y: number, a: number, k: number, charge: number, fired: number, T: number): void {
    if (charge > 0.08) {
      const R = (30 + 40 * charge) * k;
      for (let q = 0; q < 10; q++) {
        const u = T * (0.03 + 0.02 * charge) + q / 10, f = u - Math.floor(u), an = q * 2.4 + Math.floor(u) * 1.7, d = R * (1 - f * f) + 6, e = d + 4 + f * 9;
        hot.line(x + Math.cos(an) * e, y + Math.sin(an) * e, x + Math.cos(an) * d, y + Math.sin(an) * d, 2, f > 0.6 ? ramp[1] : ramp[2], 0.35 + 0.65 * f);
      }
      const sz = snap((5 + 16 * charge) * k) + (charge > 0.9 && T & 2 ? 4 : 0);
      solid.dia(x, y, sz * 1.9, ramp[3], 0.55); solid.dia(x, y, sz * 1.2, ramp[2], 0.9); hot.dia(x, y, sz * 0.8, ramp[1]); solid.dia(x, y, sz * 0.45, ramp[0]);
      st.light(x, y, (36 + 60 * charge) * k, tone, charge);
    }
    if (fired < 6) {
      const big = fired < 3 ? 1 : 0.6, L = 44 * big * k;
      for (let q = 0; q < 6; q++) {
        const an = a + q * TAU / 6, l = q ? q === 3 ? L * 0.35 : L * 0.55 : L * 1.3, c = Math.cos(an), s = Math.sin(an);
        hot.line(x, y, x + c * l, y + s * l, q ? 4 * big : 8 * big, ramp[2]); hot.line(x, y, x + c * l * 0.55, y + s * l * 0.55, 3, ramp[0]);
      }
      solid.dia(x, y, 24 * big * k, ramp[1]); solid.dia(x, y, 13 * big * k, ramp[0]);
      st.light(x, y, 130 * k, tone, big);
    }
  }

  function arc(cx: number, cy: number, T: number, seed: number, k: number): void {
    let px = cx + noise(T >> 3, seed) * 56 * k, py = cy + noise(T >> 3, seed + 1) * 56 * k;
    for (let q = 1; q <= 4; q++) { const x = px + noise(T >> 1, seed + q * 3) * 17, y = py + noise(T >> 1, seed + q * 3 + 1) * 17; hot.line(px, py, x, y, 2, q & 1 ? 0xd8ffff : 0x3bd0e2); px = x; py = y; }
  }

  /** the white shape and the scars, painted while the machine is still away */
  function prep(): boolean {
    if (!base.ready || !glow.ready || !wreck.ready || silhouette(base) === base) return false;
    if (!SCAR) SCAR = [scars(base.canvas!, 0, 0, 7 + (red ? 0 : 50), 6, 2, ramp), scars(base.canvas!, 0, 0, 31 + (red ? 0 : 50), 15, 6, ramp), scars(base.canvas!, 6 * FW, 6 * FH, 7, 6, 2, ramp), scars(base.canvas!, 6 * FW, 6 * FH, 31, 15, 6, ramp)];
    return true;
  }
  function draw(m: Mech, s: Sim, stage: Stage): void {
    const W = silhouette(base);
    if (!prep()) return;
    const T = s.t, k = scaleOf(m), far = m.z > 0.6, dead = m.pose === 'dead', dark = clamp(m.dark), un = clamp(m.unstable), heat = clamp(m.heat);
    const R = s.rect, over = m.touch && !far && m.x > R.AX - 70 && m.x < R.AX + R.AW + 70 && m.y > R.AY - 70 && m.y < R.AY + R.AH + 70;
    const layer = over ? stage.L.body : stage.layer(m);
    if (root.parent !== layer) layer.addChild(root);
    const addTo = far ? layer : stage.L.add;
    if (add.parent !== addTo) addTo.addChild(add);
    if (front.parent !== stage.L.front) stage.L.front.addChild(front);
    root.visible = add.visible = front.visible = true; root.alpha = add.alpha = front.alpha = m.alpha;

    if (T < lastT) { fresh = true; flashAt = glintAt = lastGlint = -99; popFor = null; }
    const jumped = !fresh && Math.hypot(m.x - hist[head * 4], m.y - hist[head * 4 + 1]) > 160;
    if (fresh || jumped) reset(m.x, m.y, m.a);
    const ticks = lastT < 0 || T < lastT ? 0 : Math.min(8, T - lastT); lastT = T;

    /* ---- what it is doing ---- */
    const team = s.teams.twins, hp = team && team.max ? team.hp / team.max : 1, d70 = hp <= 0.7, d40 = hp <= 0.4;
    /* the lens stays off from the pop until that attack is over */
    const cur = s.cur ? s.cur.id : '-';
    if (m.pose === 'phase2' && popFor !== cur) { popFor = cur; popAt = T - Math.min(m.poseT, 40); }
    if (popFor !== null && popFor !== cur) popFor = null;
    const p2 = popFor !== null, popped = T - popAt;
    let frame: number;
    if (p2 && popped < 40) frame = 34 + Math.floor(popped * 26 / 40);
    else {
      frame = m.pose === 'charge' ? m.poseT < 50 ? 10 + Math.floor(m.poseT / 5) : 15 + Math.floor(m.poseT / 4) % 5
        : m.pose === 'fire' ? 20 + Math.floor(m.poseT / 3) % 10 : Math.floor((T + (red ? 0 : 23)) / 6) % 10;
      if (p2) frame += 60;
    }

    const speed = Math.hypot(m.vx, m.vy), fx = Math.cos(m.a), fy = Math.sin(m.a);
    const still = speed < 1.5 && !dead, bob = still ? Math.round(Math.sin(T * 0.05 + (red ? 0 : 2.6)) * 1.5) * 2 : 0;
    const back = m.pose === 'fire' && m.poseT < 8 ? 8 - m.poseT : m.pose === 'charge' ? Math.min(8, m.poseT / 5) : 0;
    const jx = un > 0 ? Math.round(noise(T, 1) * un * 3) * 2 : 0, jy = un > 0 ? Math.round(noise(T, 2) * un * 2) * 2 : 0;
    const x = snap(m.x - fx * back * k + jx), y = snap(m.y - fy * back * k + jy + bob), rot = snapA(m.a + TAU / 4);

    for (let n = 0; n < ticks; n++) {
      head = (head + 1) % HIST;
      const u = (n + 1) / ticks - 1, hx = m.x + m.vx * u * ticks, hy = m.y + m.vy * u * ticks;
      hist[head * 4] = hx; hist[head * 4 + 1] = hy; hist[head * 4 + 2] = m.a; hist[head * 4 + 3] = frame;
      sim(0, hx, hy + bob, m.a, k, T - ticks + n, dead); sim(1, hx, hy + bob, m.a, k, T - ticks + n, dead);
    }

    /* ---- what it wears ---- */
    if (m.hurt > lastHurt + 0.01 && T - flashAt > 14) flashAt = T;
    lastHurt = m.hurt;
    const since = T - flashAt, haze = far ? 0.72 : 0;
    const tint = mix(mix(mix(0xffffff, 0xffa080, heat * 0.6), 0x2c2e48, haze), 0x05060b, dark * 0.92);
    const flick = un > 0 && noise(T >> 2, 3) < un * 1.4 - 0.7, glowA = (flick ? 0.15 : 1) * (1 - dark);

    flame.begin(); cords.begin(); hot.begin(); solid.begin(); fire.begin();
    if (!dead) thrusters(m, x, y, k, T, far ? 0.45 : dark * 0.6);
    drawNerve(0, k, haze + dark * 0.6, !dead && dark < 0.5, T); drawNerve(1, k, haze + dark * 0.6, !dead && dark < 0.5, T);

    bloom.visible = !dead && !far; bloom.position.set(snap(x - fx * 70 * k), snap(y - fy * 70 * k)); bloom.scale.set(2 * k * (1.3 + m.flame)); bloom.alpha = (0.35 + 0.35 * clamp(m.flame)) * (1 - dark);

    for (let g = 0; g < 3; g++) {
      const o = ghosts[g], j = ((head - (g + 1) * 2 + HIST) % HIST) * 4;
      o.visible = !dead && !far && speed > 9 && Math.hypot(hist[j] - m.x, hist[j + 1] - m.y) > 24;
      if (!o.visible) continue;
      o.texture = W.frames[hist[j + 3] | 0]; o.position.set(snap(hist[j]), snap(hist[j + 1])); o.rotation = snapA(hist[j + 2] + TAU / 4); o.scale.set(k);
      o.tint = ramp[g ? 4 : 3]; o.alpha = (0.34 - g * 0.1) * clamp((speed - 9) / 8 + 0.4);
    }

    const wd = wreck.frames[0], tex = dead ? wd : base.frames[frame], sil = dead ? silhouette(wreck).frames[0] : W.frames[frame];
    for (const o of posed) { o.position.set(x, y); o.rotation = rot; o.scale.set(k); }
    body.texture = tex; body.tint = tint;
    lamps.visible = !dead; lamps.texture = glow.frames[frame]; lamps.alpha = glowA;
    /* the nearest light on one edge, its own colour on the other: it reads even as a black shape */
    rimFrom(stage, m.x, m.y);
    const lx = rimLight.x, ly = rimLight.y, ha = heat > 0.55;
    rim.visible = !far && dark < 0.5; rim.texture = sil; rim.position.set(x + lx, y + ly); rim.tint = ha ? 0xff6a4a : rimLight.tone; rim.alpha = ha ? 0.95 : rimLight.a;
    rimT.visible = true; rimT.texture = sil; rimT.position.set(x - (lx || 2), y - ly); rimT.tint = ramp[dark > 0.5 ? 2 : 3]; rimT.alpha = dead ? 0.25 : far ? 0.45 : 0.85;
    const fa = since < 1 ? 0.65 : since < 4 ? 0.34 : heat > 0.2 ? Math.round(heat * 4) / 4 * 0.24 : 0;
    flash.visible = fa > 0; flash.texture = sil; flash.alpha = fa; flash.tint = since < 1 ? 0xede7de : since < 4 ? ramp[2] : 0xe0402e;
    lit.visible = !dead && !far; lit.texture = glow.frames[frame]; lit.alpha = glowA * (0.3 + 0.15 * Math.round(Math.sin(T * 0.08) * 2) / 2 + (m.pose === 'charge' || m.pose === 'fire' ? 0.25 : 0));

    /* wounds */
    const lensX = x + fx * 62 * k, lensY = y + fy * 62 * k;
    scar.visible = d70 && !dead;
    if (scar.visible) { scar.texture = SCAR[(p2 ? 2 : 0) + (d40 ? 1 : 0)]; scar.position.set(x, y); scar.rotation = rot; scar.scale.set(2 * k); scar.tint = mix(mix(0xffffff, 0x2c2e48, haze), 0, dark); }
    crack.visible = d40 && !p2 && !dead;
    if (crack.visible) { crack.texture = CRACK; crack.position.set(snap(x + fx * 52 * k), snap(y + fy * 52 * k)); crack.rotation = rot; crack.scale.set(2 * k); crack.alpha = 1 - dark; }

    /* the eye */
    const lens = clamp(m.lens);
    eye.visible = !dead && !far && dark < 0.5; eye.position.set(snap(lensX), snap(lensY)); eye.tint = ramp[2]; eye.scale.set(2 * k * (0.55 + lens * 0.6)); eye.alpha = (0.45 + 0.5 * lens) * (flick ? 0.2 : 1);
    if (eye.visible) stage.light(lensX, lensY, (40 + 60 * lens) * k, tone, 0.3 + 0.6 * lens);
    if (lastLens < 0.05 && lens > lastLens + 0.001 && !dead && T - lastGlint > 20) glintAt = lastGlint = T;
    lastLens = lens;

    if (!dead && !far) {
      const charge = Math.max(m.pose === 'charge' ? clamp(m.poseT / 45) : 0, lens > 0.3 ? (lens - 0.3) / 0.7 : 0);
      muzzle(lensX, lensY, m.a, k, charge, m.pose === 'fire' ? m.poseT : 99, T);
    }
    if (ticks && !dead && dark < 0.5) {
      const loose = un > 0 && T % 4 < ticks;
      const sparks = loose ? 1 + Math.round(un * 4) : d70 && T % (d40 ? 17 : 41) < ticks ? d40 ? 7 : 4 : 0;
      if (sparks) stage.parts.add('spark', x + noise(T, 4) * 46 * k, y + noise(T, 5) * 46 * k, { n: sparks, v: 5, g: 0.25, tone: 'gold' });
      if (loose || (d70 && T % (d40 ? 5 : 16) < ticks) || (heat > 0.6 && T % 6 < ticks)) stage.parts.add('smoke', x + noise(T, 6) * 40 * k, y + noise(T, 7) * 40 * k, { n: 1, a: -1.57, spread: 0.7, v: 1.4, life: 46 });
    }
    if (heat > 0.4 && !far) stage.heat(x, y - 30 * k, 60 * k, heat);
    if (d40 && !dead && (T >> 1) % 27 < 3) arc(x, y, T, 11, k);
    if (un > 0.1) for (let q = 0; q < Math.ceil(un * 3); q++) if (noise(T >> 1, q + 20) > 0.1) arc(x, y, T, q * 13, k);
    if (dead && ticks) {
      if (T % 4 < ticks) stage.parts.add('smoke', x + noise(T, 6) * 40, y + noise(T, 7) * 30, { n: 1, a: -1.57, spread: 0.6, v: 1.8, life: 60 });
      if (T % 7 < ticks) stage.parts.add('ember', x + noise(T, 8) * 50, y + noise(T, 9) * 50, { n: 3, v: 2, tone: 'orange' });
      if (T % 19 < ticks) stage.parts.add('spark', x + noise(T, 4) * 50, y + noise(T, 5) * 50, { n: 6, v: 5, g: 0.25, tone: 'gold' });
    }

    /* the word before the sentence: 12 ticks, crisp, over everything */
    const gt = T - glintAt;
    glint.visible = glintAdd.visible = gt >= 0 && gt < 12;
    if (glint.visible) {
      const g = GLINT[Math.floor(gt / 2)], gx = snap(lensX), gy = snap(lensY);
      glint.texture = glintAdd.texture = g; glint.position.set(gx, gy); glintAdd.position.set(gx, gy); glint.scale.set(2); glintAdd.scale.set(2); glintAdd.alpha = 0.35;
      stage.light(lensX, lensY, 190, tone, 1 - gt / 24);
    }

    flame.end(); cords.end(); hot.end(); solid.end(); fire.end();
  }

  return {
    draw,
    hide() { prep(); root.visible = add.visible = front.visible = false; fresh = true; popFor = null; lastLens = 0; glintAt = -99; },
    release() {
      for (const c of [root, add, front]) c.destroy({ children: true });
      for (const t of [HALO, CRACK, ...GLINT, ...(SCAR ?? [])]) t.destroy(true);
    }
  };
}
