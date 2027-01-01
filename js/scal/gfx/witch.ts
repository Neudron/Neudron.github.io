/* The witch (S3): forcefield, 1:1 body with 1 px rim & lean, flame mantle, eye gleams, cast seal, afterimages, skull shield, modes & title card. */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { pix, quad, quadSrc, type Quad } from '../../exo/gfx/post.ts';
import { bakeSeals, sealCell, SIZES } from './marks-seals.ts';
import * as G from './witch-glsl.ts';
import { RAMP, type Ev, type Frame, type Layers, type Witch, type WitchState } from './types.ts';
export const SRC = [quadSrc('witchMantle', G.MANTLE), quadSrc('witchSeal', G.SEAL), quadSrc('witchWake', G.WAKE), quadSrc('witchField', G.FIELD), quadSrc('witchTitle', G.TITLE), quadSrc('witchBody', G.BODY)];

const BLOOD = new Float32Array(24);
RAMP.blood.forEach((h, i) => { BLOOD[i * 3] = (h >> 16 & 255) / 255; BLOOD[i * 3 + 1] = (h >> 8 & 255) / 255; BLOOD[i * 3 + 2] = (h & 255) / 255; });

const GLYPH: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
};

/** lines of [words, px per dot, gap], centred */
function bakeWords(...lines: [string, number, number][]): Texture {
  const wide = ([s, sc, gap]: [string, number, number]) => s.length * (5 * sc + gap) - gap;
  const W = Math.max(...lines.map(wide)) + 8, H = lines.reduce((h, l) => h + 7 * l[1] + 6, 2);
  return pix(W, H, (g) => {
    g.fillStyle = '#fff';
    let y = 4;
    for (const l of lines) {
      const [s, sc, gap] = l;
      let x = Math.floor((W - wide(l)) / 2);
      for (const ch of s) {
        const gl = GLYPH[ch] || GLYPH[' '];
        for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (gl[r][c] === '#') g.fillRect(x + c * sc, y + r * sc, sc, sc);
        x += 5 * sc + gap;
      }
      y += 7 * sc + 6;
    }
  });
}

function loadTex(src: string, w: number, h: number): { tex: Texture; ready: () => boolean } {
  let ok = false;
  const tex = pix(w, h, () => {}, false, src.includes('beam-noise'));
  const img = new Image();
  img.onload = () => {
    (tex.source.resource as HTMLCanvasElement).getContext('2d')!.drawImage(img, 0, 0);
    tex.source.update();
    ok = true;
  };
  img.src = src;
  return { tex, ready: () => ok };
}

interface Pt { x: number; y: number; vx: number; vy: number; life: number; max: number; col: number; sz: number; }
interface Hist { x: number; y: number; frame: number; col: number; }

export const makeWitch = (): Witch => {
  const scal = loadTex('img/act4/calamity/SupremeCalamitas.png', 120, 1260);
  const hood = loadTex('img/act4/calamity/SupremeCalamitasHooded.png', 120, 1302);
  const ashes = loadTex('img/act4/calamity/AshesofAnnihilation.png', 56, 360);
  const shieldTop = loadTex('img/act4/calamity/SupremeShieldTop.png', 76, 86);
  const shieldBot = loadTex('img/act4/calamity/SupremeShieldBottom.png', 50, 42);
  const noise = loadTex('img/act4/scal/beam-noise.png', 256, 256);
  const sealCanvas = bakeSeals();
  const sealTex = pix(sealCanvas.width, sealCanvas.height, (g) => { g.drawImage(sealCanvas, 0, 0); });
  const titleTex = bakeWords(['SUPREME WITCH', 2, 2], ['CALAMITAS', 5, 5]), waitsTex = bakeWords(['SHE WAITS', 7, 7]);
  const v4 = () => ({ value: new Float32Array(4), type: 'vec4<f32>' });
  const ur = () => ({ value: new Float32Array(BLOOD), type: 'vec3<f32>', size: 8 });

  const makeQ = (name: string, frag: string, tex: Record<string, any>, extra: Record<string, any> = {}) =>
    quad(name, frag, { uA: v4(), uB: v4(), uC: v4(), uR: ur(), ...extra }, tex);

  const bodyRoot = new Container(), lightRoot = new Container(), frontRoot = new Container();
  const fxG = new Graphics(), lightG = new Graphics();

  const mantleM = makeQ('witchMantle', G.MANTLE, { uN: noise.tex.source });
  const sealM = makeQ('witchSeal', G.SEAL, { uS: sealTex.source });
  const wakeM = makeQ('witchWake', G.WAKE, { uN: noise.tex.source });
  const wakeL = makeQ('witchWakeL', G.WAKE, { uN: noise.tex.source });
  const fieldM = makeQ('witchField', G.FIELD, { uN: noise.tex.source });
  const fieldL = makeQ('witchFieldL', G.FIELD, { uN: noise.tex.source });
  const titleM = makeQ('witchTitle', G.TITLE, { uT: titleTex.source, uN: noise.tex.source });
  const titleL = makeQ('witchTitleL', G.TITLE, { uT: titleTex.source, uN: noise.tex.source });
  const waitsM = makeQ('witchTitle', G.TITLE, { uT: waitsTex.source, uN: noise.tex.source });
  const waitsL = makeQ('witchTitleL', G.TITLE, { uT: waitsTex.source, uN: noise.tex.source });

  const bodyQ = makeQ('witchBody', G.BODY, { uTex: scal.tex.source, uN: noise.tex.source }, { uD: v4() });
  const hoodQ = makeQ('witchHood', G.BODY, { uTex: hood.tex.source, uN: noise.tex.source }, { uD: v4() });
  const ghosts: Quad[] = Array.from({ length: 6 }, () => makeQ('witchGhost', G.BODY, { uTex: scal.tex.source, uN: noise.tex.source }, { uD: v4() }));

  const skTop = new Sprite(shieldTop.tex), skBot = new Sprite(shieldBot.tex);
  skTop.anchor.set(0.5); skBot.anchor.set(0.5);
  const ashSp = new Sprite(ashes.tex); ashSp.anchor.set(0.5, 0.5);
  const ashFrames: Texture[] = Array.from({ length: 6 }, (_, i) => new Texture({ source: ashes.tex.source, frame: { x: 0, y: i * 60, width: 56, height: 60 } as any }));

  /* Every field/seal/mantle/afterimage layer sits strictly BEHIND her untouched 1:1 sprite */
  const allViews = [wakeM.view, sealM.view, fieldM.view, mantleM.view, ...ghosts.map((q) => q.view), skTop, skBot, bodyQ.view, hoodQ.view, ashSp];
  for (const v of allViews) bodyRoot.addChild(v);
  /* Every leaf in L.light sets blendMode='add' on itself; seal & mantle never enter L.light */
  for (const q of [wakeL, fieldL, titleL, waitsL]) { q.mesh.blendMode = 'add'; lightRoot.addChild(q.view); }
  lightG.blendMode = 'add'; lightRoot.addChild(lightG);
  frontRoot.addChild(fxG, titleM.view, waitsM.view);

  /* Event / animation state */
  const hist: Hist[] = Array.from({ length: 24 }, () => ({ x: 0, y: 0, frame: 0, col: 0 }));
  let hIdx = 0, hCount = 0;
  const shards: Pt[] = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, col: RAMP.blood[5], sz: 2 }));
  let sIdx = 0;
  let wakeT = -1, phaseT = -1, teleOutT = -1, teleInT = -1, teleX = 0, teleY = 0;
  let hurtAng = Math.PI / 2, lastCast = 0, castOpen = 0, desp = false, drew = false, skullLeft = false;
  let f: Frame;
  let lastX = 0, lastY = 0;

  function spawn(x: number, y: number, vx: number, vy: number, max: number, col: number, sz: number): void {
    const p = shards[sIdx++ % shards.length];
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = max; p.max = max; p.col = col; p.sz = sz;
  }
  function shatterSeal(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (i % 3) * 0.2, sp = 1.6 + (i % 4) * 0.7;
      spawn(x + Math.cos(a) * 32, y + Math.sin(a) * 32, Math.cos(a) * sp, Math.sin(a) * sp, 22 + (i % 10), i % 3 === 0 ? RAMP.blood[6] : RAMP.blood[5], i % 2 ? 2 : 3);
    }
  }
  function crackField(x: number, y: number, r: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.13 * i, sp = 2.2 + (i % 3) * 0.9;
      spawn(x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp, 26, i % 2 ? RAMP.blood[6] : RAMP.blood[4], 3);
    }
  }
  function hideAll(): void {
    for (const v of allViews) v.visible = false;
    for (const v of [wakeL.view, fieldL.view]) v.visible = false;
  }

  /** burning letters across the box, their top at ry: lit left to right, then (blow) carried off as embers */
  function drawWords(q: Quad, light: Quad, tex: Texture, ry: number, age: number, blow: number): void {
    const tw = tex.width, th = tex.height, rx = Math.round(f.box.x + (f.box.w - tw) * 0.5);
    for (const k of [q, light]) {
      k.view.visible = true;
      k.rect(rx, ry, tw, th);
      k.u.uA.set([rx, ry, tw, th]);
      k.u.uB.set([f.still ? 0 : f.t, age, f.still ? 1 : Math.min(1, age / 38), blow]);
      k.u.uC[0] = k === light ? 1 : 0;
    }
    if (blow > 0 && f.ticks > 0 && !f.still) {
      const ex = rx + Math.random() * tw, ey = ry + Math.random() * th;
      if (Math.random() < 0.75) spawn(ex, ey, 1.8 + Math.random() * 1.4, -0.5 + (Math.random() - 0.5) * 0.9, 20, Math.random() < 0.4 ? RAMP.blood[7] : RAMP.blood[5], 2);
    }
  }
  function drawTitle(): void {
    for (const q of [titleM, titleL, waitsM, waitsL]) q.view.visible = false;
    if (wakeT < 0) return;
    /* under her, above the soul: the soul's lower third of the box is never covered */
    drawWords(titleM, titleL, titleTex, Math.round(f.box.y + f.box.h * 0.36), wakeT, wakeT > 70 ? Math.min(1, (wakeT - 70) / 40) : 0);
  }

  function drawPts(dt: number): void {
    for (let i = 0; i < shards.length; i++) {
      const p = shards[i];
      if (p.life <= 0) continue;
      if (!f.still) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      const k = Math.max(0, p.life / p.max);
      if (k <= 0) continue;
      fxG.rect(Math.round(p.x), Math.round(p.y), p.sz, p.sz).fill({ color: p.col, alpha: k > 0.3 ? 1 : k / 0.3 });
    }
  }

  function setBody(q: Quad, rx: number, ry: number, fw: number, fh: number, texW: number, texH: number, col: number, frame: number, lean: number, strobe: number, burn: number, tele: number, tint: number, alpha: number, face: number): void {
    q.view.visible = true;
    q.rect(rx, ry, fw, fh);
    q.u.uA.set([(col * fw) / texW, (frame * fh) / texH, fw / texW, fh / texH]);
    q.u.uB.set([f.still ? 0 : f.t, lean, strobe, burn]);
    q.u.uC.set([tele, tint, alpha, face]);
    q.u.uD.set([rx, ry, fw, fh]);
  }

  function drawEyeGleam(wx: number, wy: number, face: number, wind: number, hooded: boolean, alpha: number): void {
    const oy = hooded ? -14 : -16;
    const ox0 = face >= 0 ? 3 : -9, ox1 = face >= 0 ? 9 : -3;
    const len = Math.round(2 + wind * 3 + (f.dark > 0.2 ? 1 : 0));
    const vlen = Math.round(1 + wind * 2 + (f.dark > 0.2 ? 1 : 0));
    for (const ex of [wx + ox0, wx + ox1]) {
      const ey = wy + oy;
      lightG.rect(ex - len, ey, len * 2 + 1, 1).fill({ color: RAMP.blood[5], alpha: alpha * 0.85 });
      lightG.rect(ex, ey - vlen, 1, vlen * 2 + 1).fill({ color: RAMP.blood[6], alpha: alpha * 0.85 });
      fxG.rect(ex, ey, 1, 1).fill({ color: RAMP.blood[7], alpha });
    }
  }

  return {
    begin(fr: Frame, L: Layers) {
      f = fr; drew = false;
      if (bodyRoot.parent !== L.body) { L.body.addChild(bodyRoot); L.light.addChild(lightRoot); L.front.addChild(frontRoot); }
      fxG.clear(); lightG.clear(); hideAll();
      const dt = fr.still ? 0 : fr.ticks;
      if (wakeT >= 0) { wakeT += fr.ticks; if (wakeT > (fr.still ? 70 : 110)) wakeT = -1; }
      if (phaseT >= 0) { phaseT += fr.ticks; if (phaseT > 42) phaseT = -1; }
      if (teleOutT >= 0) { teleOutT += fr.ticks; if (teleOutT > 6) teleOutT = -1; }
      if (teleInT >= 0) { teleInT += fr.ticks; if (teleInT > 6) teleInT = -1; }
      drawTitle();
      drawPts(dt);
    },
    end() {
      /* If witch() wasn't called during teleOut, still show the white fold line at the event spot */
      if (!drew && teleOutT >= 0 && teleOutT <= 6) {
        const x = Math.round(teleX), y = Math.round(teleY), h = Math.round(52 + teleOutT * 3);
        fxG.rect(x - 1, y - h / 2, 2, h).fill(RAMP.blood[7]);
        lightG.rect(x - 2, y - h / 2, 4, h).fill({ color: RAMP.blood[6], alpha: 0.7 });
      }
    },
    event(name: Ev, x: number, y: number) {
      if (name === 'wake') { wakeT = 0; }
      else if (name === 'phase') { phaseT = 0; crackField(x || lastX, y || lastY, 44, 16); }
      else if (name === 'desperation') { desp = true; crackField(x || lastX, y || lastY, 40, 26); }
      else if (name === 'intro') { desp = false; }
      else if (name === 'cast' || name === 'shoot') { shatterSeal(x || lastX, y || lastY, 10); }
      else if (name === 'hurt' || name === 'shieldHit') {
        hurtAng = Math.PI / 2; /* player hits from below as a rule */
        crackField(x || lastX, y || lastY, 40, 6);
      } else if (name === 'teleOut') { teleOutT = 0; teleX = x || lastX; teleY = y || lastY; }
      else if (name === 'teleIn') { teleInT = 0; teleX = x || lastX; teleY = y || lastY; }
    },
    waits(age: number) { drawWords(waitsM, waitsL, waitsTex, Math.round(f.box.y + f.box.h * 0.3), age, 0); },
    witch(w: WitchState) {
      drew = true;
      const t = f.still ? 0 : f.t;
      const hover = f.still ? 0 : Math.round(Math.sin(t * 2.4) * 2);
      const wx = Math.round(w.x), wy = Math.round(w.y + hover);
      lastX = wx; lastY = wy;
      const face = w.vx < -0.25 ? -1 : 1;
      const lean = Math.max(-2, Math.min(2, Math.round(w.vx * 0.28)));
      const dt = f.still ? 0 : f.ticks;

      /* Record trail for dash afterimages */
      if (dt > 0) {
        const slot = hist[hIdx % hist.length];
        slot.x = wx; slot.y = wy; slot.frame = w.frame; slot.col = w.col;
        hIdx++; if (hCount < hist.length) hCount++;
      }

      /* WON mode: kneeling ashes sheet, embers dying out */
      if (w.mode === 'won') {
        const af = Math.floor(t * 8) % 6;
        ashSp.texture = ashFrames[af];
        ashSp.position.set(wx, wy + 12);
        ashSp.visible = true;
        if (dt > 0 && !f.still && Math.random() < 0.35) {
          spawn(wx + (Math.random() - 0.5) * 32, wy + 16, (Math.random() - 0.5) * 0.5, -0.7 - Math.random() * 0.8, 34, Math.random() < 0.3 ? RAMP.blood[6] : RAMP.blood[4], 2);
        }
        return;
      }

      /* 1. Dash torn wake + 6 afterimages in falling ramp steps */
      if (w.dash && hCount > 2) {
        const tail = hist[(hIdx - Math.min(hCount, 18) + hist.length) % hist.length];
        const dx = wx - tail.x, dy = wy - tail.y, dl = Math.hypot(dx, dy) || 1;
        const headX = wx - (dx / dl) * 16, headY = wy - (dy / dl) * 16;
        const minX = Math.min(tail.x, headX) - 28, minY = Math.min(tail.y, headY) - 28;
        const maxX = Math.max(tail.x, headX) + 28, maxY = Math.max(tail.y, headY) + 28;
        for (const q of [wakeM, wakeL]) {
          q.view.visible = true; q.rect(minX, minY, maxX - minX, maxY - minY);
          q.u.uA.set([tail.x, tail.y, headX, headY]);
          q.u.uB.set([t, 18, 0.88, q === wakeL ? 1 : 0]);
        }
        for (let i = 0; i < 6; i++) {
          const back = Math.min(hCount - 1, (i + 1) * 3);
          const h = hist[(hIdx - 1 - back + hist.length) % hist.length];
          const gx = Math.round(h.x - 30), gy = Math.round(h.y - 30);
          setBody(ghosts[i], gx, gy, 60, 60, 120, 1260, h.col, h.frame, lean, 0, 0, 0, 5 - Math.min(4, i), 0.82 - i * 0.1, face);
        }
      }

      /* 2. Cast seal ornament behind her: opens in 10 ticks, turns, shatters into rune shards when cast drops */
      if (w.cast > 0.02) {
        castOpen = Math.min(1, castOpen + (dt > 0 ? dt / 10 : 0.1));
        const R = SIZES[2]; // 64 px crisp atlas seal
        const [ox, oy] = sealCell(0, 2);
        const srx = wx - R - 2, sry = wy - R - 2, ssz = (R + 2) * 2;
        sealM.view.visible = true; sealM.rect(srx, sry, ssz, ssz);
        sealM.u.uA.set([wx, wy, R, castOpen]);
        sealM.u.uB.set([t, t * 0.7, ox, oy]);
        sealM.u.uC.set([sealCanvas.width, sealCanvas.height, 0, Math.min(1, w.cast * 1.25)]);
      } else {
        if (lastCast > 0.25) shatterSeal(wx, wy, 14);
        castOpen = Math.max(0, castOpen - dt * 0.15);
      }
      lastCast = w.cast;

      /* 3. Quiet flame mantle: <= 9 tongues, 8-16 px long, steps 2-4, under her feet and behind her back */
      const rage01 = Math.min(1, f.rage / 7);
      mantleM.view.visible = true;
      mantleM.rect(wx - 28, wy - 20, 56, 48);
      mantleM.u.uA.set([wx, wy, rage01, w.cast]);
      mantleM.u.uB.set([t, w.mode === 'intro' ? Math.min(1, w.age * 0.7) : 1, 0, 0]);
      mantleM.u.uC[0] = 0;

      /* 4. Her body at 1:1 (intro hooded -> hood burns off; break white strobe; tele fold) */
      const teleFold = teleOutT >= 0 ? Math.min(1, teleOutT / 6) : teleInT >= 0 ? Math.max(0, 1 - teleInT / 6) : 0;
      const strobe = w.mode === 'break' && !f.calm && Math.floor(t * 22) % 2 === 0 ? 1 : 0;
      const poseY = phaseT >= 0 && phaseT < 28 ? wy + 3 : wy;
      const frame = phaseT >= 0 && phaseT < 28 ? 12 + (Math.floor(t * 10) % 6) : w.frame;
      const col = phaseT >= 0 && phaseT < 28 ? 0 : w.col;
      const bx = wx - 30, by = poseY - 30;
      const introHoodBurn = w.mode === 'intro' ? Math.max(0, Math.min(1, (w.age - 1.4) / 0.8)) : 0;
      const showHood = w.mode === 'intro' && introHoodBurn < 1;

      if (showHood) {
        const bodyA = w.age < 0.7 ? 0.18 : 1;
        setBody(hoodQ, bx, by - 1, 60, 62, 120, 1302, 0, frame % 6, lean, 0, introHoodBurn, teleFold, 0, bodyA, face);
        if (introHoodBurn > 0.05) setBody(bodyQ, bx, by, 60, 60, 120, 1260, col, frame, lean, 0, 0, teleFold, 0, introHoodBurn, face);
      } else {
        setBody(bodyQ, bx, by, 60, 60, 120, 1260, col, frame, lean, strobe, 0, teleFold, 0, 1, face);
      }

      /* 5. Red eye gleams (persist through dark and widen as wind rises) */
      if (teleFold < 0.65) drawEyeGleam(wx, poseY, face, w.wind, showHood, 0.9);

      /* 6. Wind sparks drawn inward toward her hands */
      if (w.wind > 0.05 && dt > 0 && !f.still) {
        const count = w.wind > 0.6 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2, rad = 28 + Math.random() * 28;
          const hx = wx + face * 10, hy = poseY + 2;
          spawn(hx + Math.cos(a) * rad, hy + Math.sin(a) * rad, -Math.cos(a) * (1.8 + w.wind * 1.8), -Math.sin(a) * (1.8 + w.wind * 1.8), 14, i === 0 ? RAMP.blood[7] : RAMP.blood[5], 2);
        }
      }

      /* 7. Forcefield ring at r = 40 (swells to 70 on phase event, ignites in intro, cracks in break, flame corona in desperation) */
      let R = 40, modeFlag = 0, param = 0;
      if (phaseT >= 0) {
        if (phaseT < 10) R = 40 + 30 * (phaseT / 10);
        else if (phaseT < 22) R = 70;
        else R = 70 - 30 * Math.min(1, (phaseT - 22) / 10);
      }
      if (desp) { modeFlag = 3; R = 40; }
      else if (w.mode === 'intro') { modeFlag = 1; param = Math.max(0, Math.min(1, (w.age - 0.55) / 0.85)); }
      else if (w.mode === 'break') { modeFlag = 2; param = 0.5 + 0.5 * Math.sin(t * 9); }

      const pad = modeFlag === 3 ? 28 : 10;
      const frx = wx - Math.ceil(R) - pad, fry = poseY - Math.ceil(R) - pad, fsz = (Math.ceil(R) + pad) * 2;
      const fAlpha = w.mode === 'intro' && param <= 0.01 ? 0 : 1;
      if (fAlpha > 0) {
        fieldM.view.visible = true; fieldM.rect(frx, fry, fsz, fsz);
        fieldM.u.uA.set([wx, poseY, R, w.shield]);
        fieldM.u.uB.set([t, w.hurt, hurtAng, modeFlag]);
        fieldM.u.uC.set([0, param, 0, fAlpha]);
        if (w.hurt > 0.05 || w.shield > 0.1 || modeFlag === 2 || modeFlag === 3) {
          fieldL.view.visible = true; fieldL.rect(frx, fry, fsz, fsz);
          fieldL.u.uA.set([wx, poseY, R, w.shield]);
          fieldL.u.uB.set([t, w.hurt, hurtAng, modeFlag]);
          fieldL.u.uC.set([1, param, 0, fAlpha]);
        }
      }

      /* 8. Skull shield (SupremeShieldTop + SupremeShieldBottom) snapping shut when shield > 0.1 */
      if (w.shield > 0.1 && !desp) {
        /* the skull looks across the box, upright: turned to face down it is only a smear */
        const mid = f.box.x + f.box.w / 2; if (Math.abs(wx - mid) > 40) skullLeft = wx > mid;
        const sAng = w.dash ? Math.atan2(w.vy, w.vx) : (skullLeft ? Math.PI : 0) + Math.sin(t * 1.2) * 0.1;
        const flip = Math.cos(sAng) < 0 ? -1 : 1;
        const jawOff = -0.04 - (1 - w.shield) * 0.5 + Math.sin(t * 17.2) * 0.06;
        skTop.visible = skBot.visible = true;
        skTop.position.set(Math.round(wx + Math.cos(sAng) * 26), Math.round(poseY + Math.sin(sAng) * 26));
        skTop.rotation = sAng; skTop.scale.set(1, flip); skTop.alpha = w.shield;
        skBot.position.set(Math.round(wx + Math.cos(sAng) * 34 - Math.sin(sAng) * 18 * flip), Math.round(poseY + Math.sin(sAng) * 34 + Math.cos(sAng) * 18 * flip));
        skBot.rotation = sAng + jawOff * flip; skBot.scale.set(1, flip); skBot.alpha = w.shield;
      }
    },
    reset() {
      hIdx = 0; hCount = 0; sIdx = 0;
      for (let i = 0; i < shards.length; i++) shards[i].life = 0;
      wakeT = -1; phaseT = -1; teleOutT = -1; teleInT = -1;
      teleX = 0; teleY = 0; hurtAng = Math.PI / 2;
      lastCast = 0; castOpen = 0; desp = false; drew = false; lastX = 0; lastY = 0;
      titleM.view.visible = titleL.view.visible = false;
      fxG.clear(); lightG.clear(); hideAll();
    },
    release() {
      for (const q of [mantleM, sealM, wakeM, wakeL, fieldM, fieldL, titleM, titleL, waitsM, waitsL, bodyQ, hoodQ, ...ghosts]) q.destroy();
      for (const t of [scal.tex, hood.tex, ashes.tex, shieldTop.tex, shieldBot.tex, noise.tex, sealTex, titleTex, waitsTex]) t.destroy(true);
      bodyRoot.destroy({ children: true }); lightRoot.destroy({ children: true }); frontRoot.destroy({ children: true });
    }
  };
};
