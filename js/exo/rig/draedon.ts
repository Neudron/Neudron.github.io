/* Draedon on his hover chair, drawn from his state only. Frame ranges: Calamity Draedon.cs FindFrame (4 columns x 12 rows:
   0-10 rises, 11-15 stands, 16-23 sits down, 23-47 sits thinking). Projector and hologram: WotM DraedonEternity.cs:268-341
   and HologramShader (Lucille Karma, MIT), cut here into art-px slices instead of a shader. */
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Hz, Mech } from '../types.ts';
import type { Sim } from '../sim.ts';
import type { Stage } from '../gfx/stage.ts';
import type { Rig } from './index.ts';
import { scaleOf } from '../mech.ts';
import { derive, sheet, snap, sprite, type Sheet } from './atlas.ts';
import { artTex, BAYER, clamp, Ink, mix, noise, rimFrom, rimLight, silhouette } from './twins-art.ts';

const FH = 120, SLICE = 4, SLICES = FH / SLICE, COLD = [0x08222f, 0x0d2e40, 0x14566e, 0x1c7a94, 0x3bd0e2, 0xd8ffff];

/** every pixel to the cyan ramp by its brightness: the hologram's own light */
const holoPaint = (p: Uint8ClampedArray): void => {
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11, c = COLD[l < 14 ? 0 : l < 34 ? 1 : l < 62 ? 2 : l < 100 ? 3 : l < 165 ? 4 : 5];
    p[i] = c >> 16; p[i + 1] = c >> 8 & 255; p[i + 2] = c & 255;
  }
};

/** the light thrown up from the projector: stepped, dithered, brightest at the lens and along its two edges */
const coneTex = (): Texture => {
  const W = 74, H = 68;
  return artTex(W, H, (px) => {
    for (let y = 0; y < H; y++) {
      const u = 1 - y / (H - 1), half = 8 + u * 28;
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x + 0.5 - W / 2) / half, b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
        if (d > 1) continue;
        const v = (1 - u * 0.75) * (d > 0.86 ? 0.9 : 0.55 + 0.2 * (1 - d)), a = Math.floor(v * 4 + b) / 4;
        if (a > 0) px(x, y, `rgba(59,208,226,${a * 0.42})`);
      }
    }
  });
};

/* ---------------------------------------------------------------- the four calipers: the instrument every shape comes out of.
   Read from state only: telegraphs, held wreckage, the machines he remembers, the warhead. They never enter the box. */
const EDGE = 0x3bd0e2, HOT = 0xd8ffff, BODY = 0x0a2636, RIB = 0x14566e, JOINT = 0x2a1f66, VIOLET = 0x9a86e8;
/** health share under which each arm breaks: outer pair, then inner left. Inner right stays for the warhead */
const BREAK = [0.8, 0.55, 0.3, -1];
const FALL = 40;
interface Shape { x: number; y: number; on: Hz | null; u: number; }

function calipers(ink: Ink, glint: Ink) {
  const tips = BREAK.map(() => ({ x: 0, y: 0, grip: 0.6 })), broke = BREAK.map(() => 0);
  let born = -1, open = 0, last = -1;
  const reset = (): void => { born = -1; open = 0; last = -1; broke.fill(0); };

  function seg(x0: number, y0: number, x1: number, y1: number, w: number, a: number): void {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w / 2, ny = (x1 - x0) / l * w / 2;
    ink.line(x0, y0, x1, y1, w, BODY, 0.94 * a);
    ink.line(x0 + nx, y0 + ny, x1 + nx, y1 + ny, 2, EDGE, a);
    ink.line(x0 - nx, y0 - ny, x1 - nx, y1 - ny, 2, RIB, a);
    for (let i = 1; i < 6; i++) ink.block(x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6, i % 2 ? 4 : 2, i % 2 ? RIB : EDGE, a);
  }
  function joint(x: number, y: number, size: number, a: number): void {
    ink.dia(x, y, size + 8, EDGE, 0.7 * a); ink.dia(x, y, size + 4, JOINT, a); ink.dia(x, y, size - 6, VIOLET, a); ink.block(x, y, 4, HOT, a);
  }

  /** the nearest point of a shape to the arm's tip */
  function anchor(p: Shape, tx: number, ty: number): [number, number] {
    const h = p.on;
    if (!h) return [p.x, p.y];
    if (h.k === 'beam') {
      const c = Math.cos(h.a), s = Math.sin(h.a), u = clamp((tx - h.x) * c + (ty - h.y) * s, 0, h.len);
      return [h.x + c * u, h.y + s * u];
    }
    if (h.k === 'zone') return [clamp(tx, h.x - h.w / 2, h.x + h.w / 2), clamp(ty, h.y - h.h / 2, h.y + h.h / 2)];
    return [h.x, h.y];
  }

  /** newest first, split by which side of the box they are on */
  function shapes(s: Sim, cx: number): [Shape[], Shape[]] {
    const out: [Shape[], Shape[]] = [[], []];
    const put = (x: number, p: Shape): void => { const l = out[x < cx ? 0 : 1]; if (l.length < 2) l.push(p); };
    for (let i = s.hz.length - 1; i >= 0; i--) {
      const h = s.hz[i];
      if (h.dead) continue;
      const held = h.k === 'orb' && h.warn > 1e5 && h.r >= 20;
      if (held || ((h.k === 'zone' || h.k === 'beam' || h.k === 'blast') && h.t < h.warn && h.warn < 1e5)) {
        put(h.k === 'beam' ? h.x + Math.cos(h.a) * Math.min(h.len, 900) / 2 : h.x, { x: h.x, y: h.y, on: h, u: held ? 1 : clamp(h.t / h.warn) });
      }
    }
    for (const id of ['thanatos', 'ares', 'artemis', 'apollo'] as const) { const m = s.mechs[id]; if (m && m.on && !m.alive) put(m.x, { x: m.x, y: m.y, on: null, u: 0.3 }); }
    return out;
  }

  function draw(s: Sim, st: Stage): void {
    const T = s.t, R = s.rect, l = R.AX, r = R.AX + R.AW, t = R.AY, b = R.AY + R.AH, cx = (l + r) / 2;
    if (last < 0 || T < last) { reset(); born = T; }
    const fresh = last < 0, ticks = fresh ? 0 : Math.min(8, T - last);
    last = T;
    const chair = s.mechs.draedon, T0 = s.teams.draedon, hp = T0.hp / T0.max, nuke = s.phase === 'nuke';
    /* they unfold as he arrives, and sag while he is open to be hit */
    const goal = clamp((T - born) / 70) * (nuke ? 0.55 : chair.soft >= 1 ? 0.62 : 1);
    open += (goal - open) * Math.min(1, ticks * 0.09);
    const seen = shapes(s, cx), bomb = nuke ? s.hz.find((h) => h.skin === 'nuke' && !h.dead) : undefined;

    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1, inner = i > 1, edge = side < 0 ? l : r;
      const sx = edge + side * (inner ? 56 : 168), sy = t - (inner ? 70 : 96);
      if (!broke[i] && hp < BREAK[i]) broke[i] = fresh ? T - FALL : T;
      const gone = broke[i] ? T - broke[i] : 0;
      if (gone >= FALL) continue;

      const tip = tips[i], list = seen[side < 0 ? 0 : 1], p = list[inner ? 0 : list.length - 1];
      let gx = edge + side * (inner ? 76 : 190) + Math.sin(T * 0.021 + i * 2) * 7, gy = t + R.AH * (inner ? 0.48 : 0.76) + Math.sin(T * 0.033 + i * 1.6) * 9, grip = 0.6 + Math.sin(T * 0.033 + i) * 0.12;
      let aim: [number, number] = [edge - side * 100, gy];
      if (p) {
        aim = anchor(p, tip.x || gx, tip.y || gy);
        gx = side < 0 ? clamp(aim[0], l - 260, l - 52) : clamp(aim[0], r + 52, r + 260);
        gy = clamp(aim[1], t - 30, b + 16);
        grip = 1 - p.u;
      }
      /* the last arm carries the warhead down: the one time an arm crosses the box */
      if (bomb && i === 3) { gx = bomb.x + 6; gy = bomb.y - bomb.r - 30; grip = 0.15; aim = [bomb.x, bomb.y]; }
      if (fresh) { tip.x = gx; tip.y = gy; }
      const ease = Math.min(1, ticks * (bomb && i === 3 ? 0.3 : 0.1));
      tip.x += (gx - tip.x) * ease; tip.y += (gy - tip.y) * ease; tip.grip += (grip - tip.grip) * ease;

      const drop = gone * gone * 0.12, a = 1 - gone / FALL;
      const lift = bomb && i === 3 ? 1 : open, L = (inner ? 200 : 232) * (0.4 + 0.6 * lift);
      let dx = tip.x - sx, dy = tip.y - sy;
      const fold = 0.25 + 0.75 * lift;
      dx *= fold; dy *= fold;
      const d = Math.min(Math.hypot(dx, dy) || 1, L * 1.98), ux = dx / (Math.hypot(dx, dy) || 1), uy = dy / (Math.hypot(dx, dy) || 1);
      const ex = sx + ux * d, ey = sy + uy * d, h = Math.sqrt(Math.max(0, L * L - d * d / 4));
      /* the elbow always bends away from the box */
      const n = uy * side <= 0 ? 1 : -1, kx = (sx + ex) / 2 - uy * n * h * (bomb && i === 3 ? -0.5 : 1), ky = (sy + ey) / 2 + ux * n * h * (bomb && i === 3 ? -0.5 : 1);

      seg(sx - side * gone, sy + drop, kx + side * gone * 2, ky + drop * 1.4, inner ? 16 : 14, a);
      seg(kx + side * gone * 3, ky + drop * 1.8, ex, ey + drop * 1.1, inner ? 12 : 10, a);
      const face = Math.atan2(aim[1] - ey, aim[0] - ex);
      for (const k of [-1, 1]) {
        const a1 = face + k * (0.35 + tip.grip * 0.9), mx = ex + Math.cos(a1) * 24, my = ey + drop + Math.sin(a1) * 24, a2 = face - k * 0.35;
        seg(ex, ey + drop, mx, my, 8, a);
        seg(mx, my, mx + Math.cos(a2) * 22, my + Math.sin(a2) * 22, 6, a);
      }
      joint(sx, sy + drop, 24, a); joint(kx, ky + drop * 1.6, 20, a); joint(ex, ey + drop, 16, a);
      if (!gone) {
        /* what he draws leaves the lens as a thread of projector light */
        if (p && open > 0.5) { ink.line(ex, ey, aim[0], aim[1], 2, EDGE, 0.22 + 0.3 * p.u); glint.block(aim[0], aim[1], 4, HOT, 0.5 + 0.5 * p.u); }
        glint.dia(ex, ey, 10 + (p ? p.u * 6 : 0), EDGE, 0.8);
        st.light(ex, ey, 46, 'cyan', p ? 0.45 : 0.25);
      }
      if (gone && gone <= ticks) { st.parts.add('pixel', kx, ky, { n: 24, a: Math.PI / 2, spread: 3, v: 4, life: 40, tone: 'cyan' }); st.parts.add('pixel', sx, sy, { n: 10, a: Math.PI / 2, spread: 3, v: 3, life: 30, tone: 'violet' }); }
    }
  }
  return { draw, reset };
}

export function draedonRig(st: Stage): Rig {
  const base = sheet('draedon', 4, 12), glow = sheet('draedon-glow', 4, 12), proj = sheet('draedon-projector', 1, 4), projG = sheet('draedon-projector-glow', 1, 4);
  const CONE = coneTex();
  const root = new Container(), add = new Container();
  const cone = sprite(0.5, 1); cone.texture = CONE;
  const pBase = sprite(), pGlow = sprite(), rim = sprite(), body = sprite(), lamps = sprite(), flash = sprite(), ghostL = sprite(), ghostR = sprite();
  flash.blendMode = 'add'; let blinkAt = -99, hurtWas = 0;
  const posed = [rim, body, lamps, flash, ghostL, ghostR], dais = [pBase, pGlow], ghosts = [ghostL, ghostR];
  const slices = new Container(), scan = new Ink(true);
  const cut = Array.from({ length: SLICES }, () => { const s = new Sprite(); slices.addChild(s); return s; });
  /* per source and frame, the 30 strips of that frame */
  const strips = new Map<number, Texture[]>();
  root.addChild(pBase, pGlow, rim, body, lamps, flash, ghostL, ghostR, slices);
  add.addChild(cone, scan.c);
  root.visible = add.visible = false;
  const limbs = new Container(), ink = new Ink(), arms = calipers(ink, scan);
  limbs.addChild(ink.c); limbs.visible = false;

  let holoFrom = -1, stood = false, lastPose = '', lastT = -1, lastX = 640, lean = 0;

  function strip(src: Sheet, frame: number, key: number): Texture[] {
    let a = strips.get(key);
    if (!a) {
      const f = src.frames[frame];
      strips.set(key, a = cut.map((_, i) => new Texture({ source: f.source, frame: new Rectangle(f.frame.x, f.frame.y + i * SLICE, f.frame.width, SLICE) })));
    }
    return a;
  }

  /** which frame the gesture is on, ticks since the pose began */
  function gesture(g: string, t: number, pt: number): number {
    if (g.startsWith('talk') || g.startsWith('laugh') || g.startsWith('stand')) {
      stood = true;
      const up = Math.floor(pt / 5);
      return up < 11 ? up : 11 + Math.floor(t / 7) % 5;
    }
    if (g.startsWith('type')) { stood = false; return [20, 21, 22, 21][Math.floor(t / 8) % 4]; }
    if (stood) { const f = 15 + Math.floor(pt / 6); if (f < 23) return f; stood = false; }
    return 23 + Math.floor(t / 7) % 25;
  }

  function draw(m: Mech, s: Sim, stage: Stage): void {
    if (!base.ready || !glow.ready || !proj.ready || !projG.ready) return;
    const white = silhouette(base); if (white === base) return;
    const T = s.t, k = scaleOf(m), far = m.z > 0.6, holo = m.pose.startsWith('holo'), g = m.pose.replace(/^holo-?/, '');
    /* sunk into the box he must be above its floor, or he is a shadow */
    const layer = !far && m.y > s.rect.AY ? stage.L.tele : stage.layer(m);
    if (root.parent !== layer) layer.addChild(root);
    const addTo = far ? layer : stage.L.add;
    if (add.parent !== addTo) addTo.addChild(add);
    root.visible = add.visible = true; root.alpha = add.alpha = m.alpha;

    if (T < lastT) { holoFrom = -1; stood = false; }
    if (holo && (holoFrom < 0 || !lastPose.startsWith('holo'))) holoFrom = T - Math.min(m.poseT, 60);
    const ticks = lastT < 0 || T < lastT ? 0 : Math.min(8, T - lastT); lastT = T; lastPose = m.pose;

    const laugh = g.startsWith('laugh');
    const frame = gesture(g, T, m.poseT);
    const bob = Math.round(Math.sin(T * 0.045) * 2) * 2 * k, shake = laugh && (T >> 2) & 1 ? 2 : 0;
    const x = snap(m.x), y = snap(m.y + bob - shake);
    /* the sheet faces left */
    const sx = s.F.x > m.x ? -k : k;
    const dark = clamp(m.dark), tint = mix(mix(0xffffff, 0x2c2e48, far ? 0.72 : 0), 0x05060b, dark * 0.92);
    /* the chair leans into its own slide */
    if (ticks) { lean += (clamp((m.x - lastX) / ticks * 0.022, -0.16, 0.16) - lean) * Math.min(1, ticks * 0.15); lastX = m.x; }
    for (const o of posed) { o.position.set(x, y); o.scale.set(sx, k); o.rotation = lean; }

    scan.begin();
    /* behind the box, in front of the sky */
    if (limbs.parent !== stage.L.mech) stage.L.mech.addChildAt(limbs, 0);
    limbs.visible = !holo;   /* between the acts he is only a voice in a projector: his arms are for his own fight */
    if (!holo) { ink.begin(); arms.draw(s, stage); ink.end(); }
    const arrive = holo ? clamp((T - holoFrom) / 60) : 1;
    /* the projector stays put under him while he bobs */
    const py = snap(m.y + 100 * k), pf = Math.floor(T / 6) % 4;
    pBase.visible = pGlow.visible = cone.visible = holo;
    body.visible = lamps.visible = rim.visible = !holo; slices.visible = holo;
    ghostL.visible = ghostR.visible = false;

    if (!holo) {
      body.texture = base.frames[frame]; body.tint = tint;
      lamps.texture = glow.frames[frame]; lamps.alpha = 1 - dark;
      rimFrom(stage, m.x, m.y);
      rim.visible = !far; rim.texture = white.frames[frame]; rim.position.set(x + rimLight.x, y + rimLight.y); rim.tint = rimLight.tone; rim.alpha = rimLight.a;
      /* one blink per burst: steady fire lands every few ticks and would leave him white */
      if (s.t < blinkAt) blinkAt = -99; if (m.hurt > hurtWas + 0.01 && s.t - blinkAt > 14) blinkAt = s.t; hurtWas = m.hurt;
      flash.visible = s.t - blinkAt < 5; flash.texture = white.frames[frame]; flash.tint = s.t - blinkAt < 2 ? 0xede7de : 0x3bd0e2; flash.alpha = s.t - blinkAt < 2 ? 0.6 : 0.34;
      /* the chair's screen lights him, the jet under the seat burns */
      stage.light(x + 34 * sx, y - 34 * k, 60 * k, 'cyan', 0.45);
      stage.light(x + 34 * sx, y + 34 * k, 50 * k, 'orange', 0.4);
      if (ticks && T % 7 < ticks && !far) stage.parts.add('ember', x + 36 * sx, y + 42 * k, { n: 1, a: 1.2, spread: 0.5, v: 2, life: 22, tone: 'orange' });
    } else {
      flash.visible = false;
      const C = derive(base, 'holo', holoPaint);
      const flicker = arrive < 1 ? noise(T >> 1, 5) > arrive * 1.6 - 1 : true, glitch = T % 97 < 6 || arrive < 1;
      const src = strip(C, frame, C === base ? frame + 100 : frame), roll = Math.floor(T / 5);
      slices.position.set(x, y); slices.scale.set(sx, k);
      for (let i = 0; i < SLICES; i++) {
        const o = cut[i];
        /* built from the lens up */
        const built = arrive * 1.35 >= (SLICES - 1 - i) / SLICES;
        const jitter = arrive < 1 ? Math.round(Math.sin(i * 1.7 + T * 0.9) * (1 - arrive) * (1 - arrive) * 14) * 2 : glitch && noise(T >> 1, i) > 0.72 ? (noise(T >> 1, i + 40) > 0 ? 2 : -2) : 0;
        o.visible = built && flicker;
        o.texture = src[i]; o.position.set(-src[i].frame.width / 2 + jitter, -FH / 2 + i * SLICE);
        o.alpha = (i + roll) % 3 === 0 ? 0.6 : 0.92;
        o.tint = arrive < 1 && i === SLICES - 1 - Math.floor(arrive * 1.35 * SLICES) ? 0xffffff : 0xe6ffff;
      }
      /* two colder copies a pixel or two aside: the image does not quite register */
      const split = arrive < 1 ? 2 + 2 * Math.round((1 - arrive) * 3) : glitch ? 4 : 2;
      for (let i = 0; i < 2; i++) {
        const o = ghosts[i];
        o.visible = flicker && arrive >= 1; o.texture = white.frames[frame];
        o.position.set(x + (i ? split : -split), y); o.tint = i ? 0x5b46a8 : 0x3bd0e2; o.alpha = glitch ? 0.6 : 0.4;
      }
      /* a bright bar climbing through him */
      const by = snap(y + 58 * k - ((T * 1.1) % 116) * k);
      if (flicker && arrive >= 1) { scan.line(x - 44 * k, by, x + 44 * k, by, 2, 0x3bd0e2, 0.4); scan.line(x - 30 * k, by - 6, x + 30 * k, by - 6, 2, 0x1c7a94, 0.35); }

      pBase.texture = proj.frames[pf]; pGlow.texture = projG.frames[pf];
      for (const o of dais) { o.position.set(x, py); o.scale.set(k); }
      pBase.tint = tint;
      cone.position.set(x, py - 12 * k); cone.scale.set(2 * k); cone.alpha = (0.45 + 0.35 * arrive) * (noise(T >> 2, 9) > -0.85 ? 1 : 0.6);
      /* the lens: a white slot and the motes it lifts */
      scan.line(x - 14 * k, py - 14 * k, x + 14 * k, py - 14 * k, 4, 0x3bd0e2); scan.line(x - 8 * k, py - 14 * k, x + 8 * k, py - 14 * k, 2, 0xd8ffff);
      for (let i = 0; i < 9; i++) {
        const u = (T * 0.008 + i / 9) % 1, w = (16 + 46 * u) * k;
        scan.block(x + noise(i, Math.floor(T * 0.008 + i / 9)) * w, py - 14 * k - u * 110 * k, u < 0.5 ? 4 : 2, u < 0.3 ? 0xd8ffff : 0x3bd0e2, 1 - u);
      }
      stage.light(x, y, 90 * k, 'cyan', 0.3 * arrive);
      stage.light(x, py - 14 * k, 70 * k, 'cyan', 0.8);
    }
    scan.end();
  }

  return {
    draw,
    hide() { silhouette(base); root.visible = add.visible = limbs.visible = false; holoFrom = -1; stood = false; lastPose = ''; arms.reset(); },
    release() {
      root.destroy({ children: true }); add.destroy({ children: true }); limbs.destroy({ children: true }); CONE.destroy(true);
      for (const a of strips.values()) for (const t of a) t.destroy(false);
    }
  };
}
