/* Exo Mechs select screen: Draedon's hologram in a dark cathedral hangar with the three
   machine silhouettes looming behind him; the chosen machine's glow map wakes with stepped bloom.
   Lane F5 owns this file.
   Dark goth palette, sharp pixel edges, zero per-frame allocations in steady state.
   Supports keys (A/D, arrows, 1/2/3, Enter/Z), mouse hover & click, and visually-hidden focusable
   #exoPick buttons for screen readers. Composed cleanly from narrow screens through 21:9 ultrawide. */
import { Container, Graphics, Sprite } from 'pixi.js';
import type { TeamId, Tone } from '../types.ts';
import type { Host } from '../host.ts';
import { NAME } from '../sim.ts';
import { ORDER } from '../flow.ts';
import { sheet, snap, type Sheet } from '../rig/atlas.ts';
import type { Stage } from './stage.ts';
import { css, fitUi, K, Label } from './ui.ts';

const BG0 = 0x05060B;
const BG1 = 0x090A12;
const BG2 = 0x10111C;
const BG3 = 0x191A2A;
const BG4 = 0x26273C;
const BG5 = 0x3A3B55;
const ST2 = 0x414D5E;
const ST3 = 0x5F7188;
const ST4 = 0x8C9FB4;
const BONE = 0xEDE7DE;
const BONE_HEX = '#EDE7DE';
const STEEL_HEX = '#8C9FB4';
const DIM_HEX = '#5F7188';

const TONE_COL: Record<Tone, { mid: number; hi: number; hex: string; hiHex: string }> = {
  red:    { mid: 0xE0402E, hi: 0xFF6A4A, hex: '#E0402E', hiHex: '#FF6A4A' },
  orange: { mid: 0xF28A2E, hi: 0xFFC27A, hex: '#F28A2E', hiHex: '#FFC27A' },
  green:  { mid: 0x5FD06A, hi: 0xC8FFB0, hex: '#5FD06A', hiHex: '#C8FFB0' },
  cyan:   { mid: 0x3BD0E2, hi: 0xD8FFFF, hex: '#3BD0E2', hiHex: '#D8FFFF' },
  violet: { mid: 0x9A7CFF, hi: 0xD9CCFF, hex: '#9A7CFF', hiHex: '#D9CCFF' },
  gold:   { mid: 0xE6C15A, hi: 0xFFF1B0, hex: '#E6C15A', hiHex: '#FFF1B0' },
  white:  { mid: 0xEDE7DE, hi: 0xFFFFFF, hex: '#EDE7DE', hiHex: '#FFFFFF' }
};

interface MechMeta {
  id: TeamId;
  code: string;
  role: string;
  line: string;
  tone: Tone;
  /** world x,y anchor in 1280x720 stage space */
  wx: number;
  wy: number;
}

const META: MechMeta[] = [
  {
    id: 'thanatos',
    code: 'XM-05',
    role: 'ARMORED SERPENT',
    line: 'Its plating remains sealed until it chooses to vent.',
    tone: 'red',
    wx: 268,
    wy: 286
  },
  {
    id: 'ares',
    code: 'XF-09',
    role: 'ARMED CHASSIS',
    line: 'Four weapon mounts. Strike the hands that enter reach.',
    tone: 'gold',
    wx: 640,
    wy: 228
  },
  {
    id: 'twins',
    code: 'XS-01 / XS-03',
    role: 'TWIN OPTICS',
    line: 'Orange demands motion. Green demands stillness.',
    tone: 'green',
    wx: 1012,
    wy: 284
  }
];

interface Sheets {
  thHead: Sheet; thHeadG: Sheet; thBody1: Sheet; thBody1G: Sheet; thBody2: Sheet; thBody2G: Sheet; thTail: Sheet; thTailG: Sheet;
  arBody: Sheet; arBodyG: Sheet; arLaser: Sheet; arLaserG: Sheet; arTesla: Sheet; arTeslaG: Sheet; arPlasma: Sheet; arPlasmaG: Sheet; arGauss: Sheet; arGaussG: Sheet;
  art: Sheet; artG: Sheet; apo: Sheet; apoG: Sheet;
  holo: Sheet; proj: Sheet; projG: Sheet;
}

let cachedSheets: Sheets | null = null;
function getSheets(): Sheets {
  if (!cachedSheets) {
    cachedSheets = {
      thHead: sheet('th-head', 1, 5), thHeadG: sheet('th-head-glow', 1, 5),
      thBody1: sheet('th-body1', 1, 5), thBody1G: sheet('th-body1-glow', 1, 5),
      thBody2: sheet('th-body2', 1, 5), thBody2G: sheet('th-body2-glow', 1, 5),
      thTail: sheet('th-tail', 1, 5), thTailG: sheet('th-tail-glow', 1, 5),
      arBody: sheet('ar-body', 6, 8), arBodyG: sheet('ar-body-glow', 6, 8),
      arLaser: sheet('ar-laser-cannon', 6, 8), arLaserG: sheet('ar-laser-cannon-glow', 6, 8),
      arTesla: sheet('ar-tesla-cannon', 6, 8), arTeslaG: sheet('ar-tesla-cannon-glow', 6, 8),
      arPlasma: sheet('ar-plasma-flamethrower', 6, 8), arPlasmaG: sheet('ar-plasma-flamethrower-glow', 6, 8),
      arGauss: sheet('ar-gauss-nuke', 9, 12), arGaussG: sheet('ar-gauss-nuke-glow', 9, 12),
      art: sheet('artemis', 10, 9), artG: sheet('artemis-glow', 10, 9),
      apo: sheet('apollo', 10, 9), apoG: sheet('apollo-glow', 10, 9),
      holo: sheet('draedon-holo', 1, 1),
      proj: sheet('draedon-projector', 1, 4), projG: sheet('draedon-projector-glow', 1, 4)
    };
  }
  return cachedSheets;
}

interface HitBox { x0: number; y0: number; x1: number; y1: number; }

interface SelectState {
  sky: Container;
  far: Container;
  add: Container;
  ui: Container;
  /* Sky/hangar architecture */
  hangarG: Graphics;
  beamG: Graphics;
  scanG: Graphics;
  lastAw: number;
  lastAh: number;
  /* Thanatos silhouette + glow (head + 5 curled body segments) */
  thBase: Sprite[];
  thGlow: Sprite[];
  /* Ares silhouette + glow (body + 4 mounted arms) */
  arArmsG: Graphics;
  arBodySp: Sprite; arBodyGlow: Sprite;
  arCannonBase: Sprite[]; arCannonGlow: Sprite[];
  /* Twins silhouette + glow */
  artBase: Sprite; artGlow: Sprite;
  apoBase: Sprite; apoGlow: Sprite;
  /* Draedon projector + hologram */
  projBase: Sprite; projGlow: Sprite;
  holoSp: Sprite; holoGlow: Sprite;
  /* UI elements */
  uiG: Graphics;
  topTitle: Label;
  topSub: Label;
  colNum: Label[];
  colName: Label[];
  colRole: Label[];
  lecCode: Label;
  lecName: Label;
  lecLine: Label;
  lecKeys: Label;
  /* Interactive state */
  clock: number;
  wake: [number, number, number];
  hitBoxes: [HitBox, HitBox, HitBox];
  lastSelDom: number;
  hostRef: Host | null;
  boundDom: boolean;
}

const selMap = new WeakMap<Stage, SelectState>();
const wiredHosts = new WeakSet<Host>();

function sp(parent: Container, ax = 0.5, ay = 0.5): Sprite {
  const s = new Sprite();
  s.anchor.set(ax, ay);
  parent.addChild(s);
  return s;
}

function createSelect(st: Stage): SelectState {
  const sky = new Container(); sky.label = 'exoSelSky'; st.L.sky.addChild(sky);
  const far = new Container(); far.label = 'exoSelFar'; st.L.far.addChild(far);
  const add = new Container(); add.label = 'exoSelAdd'; st.L.add.addChild(add);
  const ui = new Container(); ui.label = 'exoSelUi'; st.ui.addChild(ui);

  const hangarG = new Graphics();
  sky.addChild(hangarG);

  const beamG = new Graphics();
  add.addChild(beamG);

  /* Thanatos: 6 segments (5 body + head) so he curves dramatically behind the left bay */
  const thBase: Sprite[] = [];
  const thGlow: Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    thBase.push(sp(far));
    thGlow.push(sp(add));
  }

  /* Ares: arm struts + body + 4 cannons */
  const arArmsG = new Graphics();
  far.addChild(arArmsG);
  const arCannonBase: Sprite[] = [];
  const arCannonGlow: Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    arCannonBase.push(sp(far));
    arCannonGlow.push(sp(add));
  }
  const arBodySp = sp(far);
  const arBodyGlow = sp(add);

  /* Twins */
  const artBase = sp(far);
  const apoBase = sp(far);
  const artGlow = sp(add);
  const apoGlow = sp(add);

  /* Draedon projector + hologram (front center dais) */
  const projBase = sp(far, 0.5, 1);
  const projGlow = sp(add, 0.5, 1);
  const holoSp = sp(far, 0.5, 1);
  const holoGlow = sp(add, 0.5, 1);
  const scanG = new Graphics();
  far.addChild(scanG);

  /* Crisp CSS-px UI overlay */
  const uiG = new Graphics();
  ui.addChild(uiG);
  const topTitle = new Label(ui, 0.5, 0);
  const topSub = new Label(ui, 0.5, 0);

  const colNum = [new Label(ui, 0.5, 0), new Label(ui, 0.5, 0), new Label(ui, 0.5, 0)];
  const colName = [new Label(ui, 0.5, 0), new Label(ui, 0.5, 0), new Label(ui, 0.5, 0)];
  const colRole = [new Label(ui, 0.5, 0), new Label(ui, 0.5, 0), new Label(ui, 0.5, 0)];

  const lecCode = new Label(ui, 0, 0);
  const lecName = new Label(ui, 0, 0);
  const lecLine = new Label(ui, 0.5, 0);
  const lecKeys = new Label(ui, 0.5, 0);

  const state: SelectState = {
    sky, far, add, ui,
    hangarG, beamG, scanG, lastAw: 0, lastAh: 0,
    thBase, thGlow,
    arArmsG, arBodySp, arBodyGlow, arCannonBase, arCannonGlow,
    artBase, artGlow, apoBase, apoGlow,
    projBase, projGlow, holoSp, holoGlow,
    uiG, topTitle, topSub, colNum, colName, colRole, lecCode, lecName, lecLine, lecKeys,
    clock: 0, wake: [1, 0, 0],
    hitBoxes: [{ x0: 0, y0: 0, x1: 0, y1: 0 }, { x0: 0, y0: 0, x1: 0, y1: 0 }, { x0: 0, y0: 0, x1: 0, y1: 0 }],
    lastSelDom: -1, hostRef: null, boundDom: false
  };
  selMap.set(st, state);
  return state;
}

function wireInteractions(h: Host, sel: SelectState): void {
  sel.hostRef = h;
  if (wiredHosts.has(h)) return;
  wiredHosts.add(h);

  const wrap = document.getElementById('exo');
  const pickEl = document.getElementById('exoPick');

  if (wrap) {
    const pickAt = (clientX: number, clientY: number): number => {
      const rect = wrap.getBoundingClientRect();
      const x = (clientX - rect.left) / K;
      const y = (clientY - rect.top) / K;
      for (let i = 0; i < 3; i++) {
        const b = ((h.stage && selMap.get(h.stage)) || sel).hitBoxes[i];   /* a reopened fight has a new stage */
        if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return i;
      }
      return -1;
    };
    wrap.addEventListener('pointermove', (e: PointerEvent) => {
      if (h.mode !== 'select') return;
      const idx = pickAt(e.clientX, e.clientY);
      if (idx >= 0) {
        if (h.sel !== idx) h.sel = idx;
        wrap.style.cursor = 'pointer';
      } else {
        wrap.style.cursor = '';
      }
    });
    wrap.addEventListener('pointerdown', (e: PointerEvent) => {
      if (h.mode !== 'select' || e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest?.('#exoPick')) return;
      const idx = pickAt(e.clientX, e.clientY);
      if (idx >= 0) {
        h.sel = idx;
        wrap.style.cursor = '';
        if (pickEl) pickEl.hidden = true;
        h.start(ORDER[idx]);
      }
    });
  }

  if (pickEl) {
    const btns = Array.from(pickEl.querySelectorAll('button[data-mech]')) as HTMLButtonElement[];
    btns.forEach((btn, idx) => {
      btn.addEventListener('focus', () => { if (h.mode === 'select') h.sel = idx; });
      btn.addEventListener('click', () => {
        if (h.mode !== 'select') return;
        const mech = (btn.dataset.mech || ORDER[idx]) as TeamId;
        h.sel = idx;
        h.start(mech);
      });
    });
  }
}

function drawHangarBackdrop(g: Graphics, st: Stage): void {
  /* Spans full visible art width so 21:9 ultrawide has zero black bars */
  const xMin = -st.ox * 2 - 40;
  const xMax = st.aw * 2 - st.ox * 2 + 40;
  const yMin = -st.oy * 2 - 40;
  const yMax = st.ah * 2 - st.oy * 2 + 40;
  const spanW = xMax - xMin;
  const spanH = yMax - yMin;

  g.clear();
  /* Quantised stepped night sky bands (NO smooth gradients) */
  g.rect(xMin, yMin, spanW, spanH).fill(BG0);
  g.rect(xMin, 240, spanW, 140).fill(BG1);
  g.rect(xMin, 380, spanW, 110).fill(BG2);
  g.rect(xMin, 490, spanW, spanH).fill(BG1);

  /* Distant cathedral hangar towers & broken roof ribs */
  for (let tx = -420; tx <= 1700; tx += 128) {
    const h = 150 + ((Math.abs(tx * 7) % 5) * 32);
    g.rect(tx, 490 - h, 56, h).fill(BG1);
    g.rect(tx + 8, 490 - h - 24, 40, 24).fill(BG1);
    /* Dim violet-steel windows */
    for (let wy = 490 - h + 18; wy < 460; wy += 28) {
      if ((tx + wy) % 3 !== 0) g.rect(tx + 14, wy, 6, 10).fill(BG3);
      if ((tx + wy) % 4 === 0) g.rect(tx + 34, wy, 6, 10).fill(BG4);
    }
  }

  /* Overhead gantry beams & vertical gothic stanchions */
  g.rect(xMin, yMin, spanW, 96).fill(BG0);
  g.rect(xMin, 92, spanW, 6).fill(BG3);
  g.rect(xMin, 98, spanW, 2).fill(BG4);
  const cols = [-120, 88, 454, 826, 1192, 1400];
  for (let i = 0; i < cols.length; i++) {
    const cx = cols[i];
    g.rect(cx - 12, yMin, 24, 540 - yMin).fill(BG1);
    g.rect(cx - 12, yMin, 2, 540 - yMin).rect(cx + 10, yMin, 2, 540 - yMin).fill(BG3);
    /* Cross-bracing rivets */
    for (let ry = 120; ry < 480; ry += 48) g.rect(cx - 8, ry, 16, 4).fill(BG2);
  }

  /* Three recessed bay arches behind the three machines */
  for (let i = 0; i < 3; i++) {
    const bx = META[i].wx;
    g.rect(bx - 124, 104, 248, 392).fill({ color: BG0, alpha: 0.72 });
    g.rect(bx - 124, 104, 248, 4).rect(bx - 124, 104, 4, 392).rect(bx + 120, 104, 4, 392).fill(BG3);
    /* Hanging chains / gantry cables */
    g.rect(bx - 64, 104, 2, 92).rect(bx + 62, 104, 2, 92).fill(BG4);
  }

  /* Lab dais & hangar floor deck */
  g.rect(xMin, 496, spanW, 6).fill(BG4);
  g.rect(xMin, 502, spanW, 2).fill(ST2);
  g.rect(xMin, 504, spanW, yMax - 504).fill(BG0);
  /* Stepped central projector dais */
  g.rect(504, 494, 272, 14).fill(BG2);
  g.rect(504, 494, 272, 2).fill(ST2);
  g.rect(544, 484, 192, 12).fill(BG3);
  g.rect(544, 484, 192, 2).fill(ST3);
  g.rect(584, 476, 112, 10).fill(BG4);
  g.rect(584, 476, 112, 2).fill(ST4);
}

function lerpTint(a: number, b: number, k: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function paintMechs(sel: SelectState, sh: Sheets, h: Host, reduced: boolean): void {
  const t = sel.clock;
  const bob = (phase: number, amp: number) => reduced ? 0 : snap(Math.sin(t * 1.8 + phase) * amp);
  const bg = sel.beamG;
  bg.clear();

  /* Stepped bay illumination beams behind each machine (only wakes for chosen mech) */
  for (let i = 0; i < 3; i++) {
    const w = sel.wake[i];
    if (w < 0.04) continue;
    const m = META[i];
    const col = TONE_COL[m.tone];
    /* 3 quantised vertical light columns (no gradients) */
    bg.rect(m.wx - 92, 110, 184, 376).fill({ color: col.mid, alpha: 0.06 * w });
    bg.rect(m.wx - 56, 110, 112, 376).fill({ color: col.mid, alpha: 0.09 * w });
    bg.rect(m.wx - 22, 110, 44, 376).fill({ color: col.hi, alpha: 0.07 * w });
    /* Floor reflection bar */
    bg.rect(m.wx - 88, 492, 176, 4).fill({ color: col.hi, alpha: 0.45 * w });
  }

  /* ─── 0. THANATOS (coiled armored serpent hanging in left bay) ─── */
  {
    const w0 = sel.wake[0];
    const bx = META[0].wx, by = META[0].wy - snap(w0 * 8) + bob(0, 5);
    const bodyTint = lerpTint(0x283044, 0xB6C4D4, w0);
    const glowA = 0.12 + w0 * 0.88;
    const openFrame = w0 > 0.65 ? 2 : w0 > 0.3 ? 1 : 0;

    /* 5 trailing segments coiled in a clean S behind the head */
    const offsets: [number, number, number][] = [
      [-64, 114, -0.50], [-82, 54, -0.10], [-62, -10, 0.38], [-12, -52, 0.92], [44, -30, 1.48]
    ];
    for (let i = 0; i < 5; i++) {
      const [ox, oy, ang] = offsets[i];
      const useTail = i === 0;
      const even = i % 2 === 1;
      const bSh = useTail ? sh.thTail : even ? sh.thBody1 : sh.thBody2;
      const gSh = useTail ? sh.thTailG : even ? sh.thBody1G : sh.thBody2G;
      const bSp = sel.thBase[i], gSp = sel.thGlow[i];
      const px = snap(bx + ox), py = snap(by + oy + bob(i * 0.6, 3));
      if (bSh.ready) {
        bSp.visible = true; bSp.texture = bSh.frames[openFrame];
        bSp.position.set(px, py); bSp.rotation = ang; bSp.tint = bodyTint; bSp.alpha = 0.78 + w0 * 0.22;
      } else bSp.visible = false;
      if (gSh.ready) {
        gSp.visible = true; gSp.texture = gSh.frames[openFrame];
        gSp.position.set(px, py); gSp.rotation = ang; gSp.alpha = glowA;
      } else gSp.visible = false;
    }
    /* Head in front, angled slightly down toward viewer */
    const hSp = sel.thBase[5], hgSp = sel.thGlow[5];
    const hx = snap(bx + 26), hy = snap(by + 42);
    if (sh.thHead.ready) {
      hSp.visible = true; hSp.texture = sh.thHead.frames[openFrame];
      hSp.position.set(hx, hy); hSp.rotation = Math.PI * 0.72; hSp.tint = bodyTint; hSp.alpha = 0.84 + w0 * 0.16;
    } else hSp.visible = false;
    if (sh.thHeadG.ready) {
      hgSp.visible = true; hgSp.texture = sh.thHeadG.frames[openFrame];
      hgSp.position.set(hx, hy); hgSp.rotation = Math.PI * 0.72; hgSp.alpha = glowA;
    } else hgSp.visible = false;
  }

  /* ─── 1. ARES (looming central chassis + 4 weapon arms) ─── */
  {
    const w1 = sel.wake[1];
    const bx = META[1].wx, by = META[1].wy - snap(w1 * 8) + bob(2.1, 5);
    const bodyTint = lerpTint(0x283044, 0xBCCAD8, w1);
    const glowA = 0.12 + w1 * 0.88;
    const arFrame = reduced ? 0 : Math.floor(t * 10) % 12;

    const armPos: [number, number, Sheet, Sheet, number, number][] = [
      [-126, 26, sh.arLaser, sh.arLaserG, 0.22, -1],
      [-94, 96, sh.arTesla, sh.arTeslaG, 0.36, -1],
      [94, 96, sh.arPlasma, sh.arPlasmaG, -0.36, 1],
      [126, 26, sh.arGauss, sh.arGaussG, -0.22, 1]
    ];

    /* Crisp dark steel struts linking body to 4 cannons */
    const ag = sel.arArmsG;
    ag.clear();
    const strutCol = lerpTint(0x191D2E, 0x414D5E, w1);
    for (let i = 0; i < 4; i++) {
      const [ox, oy] = armPos[i];
      const ex = snap(bx + ox * 0.56), ey = snap(by + oy * 0.42 - 10);
      const cx = snap(bx + ox), cy = snap(by + oy + bob(i + 1, 3));
      ag.moveTo(bx, by + 12).lineTo(ex, ey).lineTo(cx, cy).stroke({ color: strutCol, width: 10, alpha: 0.92 });
      ag.rect(ex - 4, ey - 4, 8, 8).fill(w1 > 0.5 ? ST4 : BG4);
    }

    for (let i = 0; i < 4; i++) {
      const [ox, oy, cSh, gSh, rot, sx] = armPos[i];
      const cx = snap(bx + ox), cy = snap(by + oy + bob(i + 1, 3));
      const cSp = sel.arCannonBase[i], cgSp = sel.arCannonGlow[i];
      if (cSh.ready) {
        cSp.visible = true; cSp.texture = cSh.frames[0];
        cSp.position.set(cx, cy); cSp.scale.set(sx, 1); cSp.rotation = rot; cSp.tint = bodyTint; cSp.alpha = 0.8 + w1 * 0.2;
      } else cSp.visible = false;
      if (gSh.ready) {
        cgSp.visible = true; cgSp.texture = gSh.frames[0];
        cgSp.position.set(cx, cy); cgSp.scale.set(sx, 1); cgSp.rotation = rot; cgSp.alpha = glowA;
      } else cgSp.visible = false;
    }

    if (sh.arBody.ready) {
      sel.arBodySp.visible = true; sel.arBodySp.texture = sh.arBody.frames[arFrame % sh.arBody.frames.length];
      sel.arBodySp.position.set(bx, by); sel.arBodySp.tint = bodyTint; sel.arBodySp.alpha = 0.84 + w1 * 0.16;
    } else sel.arBodySp.visible = false;
    if (sh.arBodyG.ready) {
      sel.arBodyGlow.visible = true; sel.arBodyGlow.texture = sh.arBodyG.frames[arFrame % sh.arBodyG.frames.length];
      sel.arBodyGlow.position.set(bx, by); sel.arBodyGlow.alpha = glowA;
    } else sel.arBodyGlow.visible = false;
  }

  /* ─── 2. ARTEMIS AND APOLLO (paired optics in right bay) ─── */
  {
    const w2 = sel.wake[2];
    const bx = META[2].wx, by = META[2].wy - snap(w2 * 8);
    const bodyTint = lerpTint(0x283044, 0xBCCAD8, w2);
    const glowA = 0.14 + w2 * 0.86;
    const twFrame = reduced ? 0 : Math.floor(t * 8) % 9;

    const ax = snap(bx - 52), ay = snap(by - 20 + bob(4.2, 6));
    const px = snap(bx + 54), py = snap(by + 36 + bob(5.4, 6));
    if (sh.art.ready) {
      sel.artBase.visible = true; sel.artBase.texture = sh.art.frames[twFrame];
      sel.artBase.position.set(ax, ay); sel.artBase.rotation = 0.26; sel.artBase.tint = bodyTint; sel.artBase.alpha = 0.78 + w2 * 0.22;
    } else sel.artBase.visible = false;
    if (sh.artG.ready) {
      sel.artGlow.visible = true; sel.artGlow.texture = sh.artG.frames[twFrame];
      sel.artGlow.position.set(ax, ay); sel.artGlow.rotation = 0.26; sel.artGlow.alpha = glowA;
    } else sel.artGlow.visible = false;

    if (sh.apo.ready) {
      sel.apoBase.visible = true; sel.apoBase.texture = sh.apo.frames[twFrame];
      sel.apoBase.position.set(px, py); sel.apoBase.rotation = -0.32; sel.apoBase.tint = bodyTint; sel.apoBase.alpha = 0.78 + w2 * 0.22;
    } else sel.apoBase.visible = false;
    if (sh.apoG.ready) {
      sel.apoGlow.visible = true; sel.apoGlow.texture = sh.apoG.frames[twFrame];
      sel.apoGlow.position.set(px, py); sel.apoGlow.rotation = -0.32; sel.apoGlow.alpha = glowA;
    } else sel.apoGlow.visible = false;
  }

  /* ─── DRAEDON'S HOLOGRAM & PROJECTOR (front center dais) ─── */
  {
    const px = 640, py = 478;
    const pf = reduced ? 0 : Math.floor(t * 10) % 4;
    if (sh.proj.ready) {
      sel.projBase.visible = true; sel.projBase.texture = sh.proj.frames[pf];
      sel.projBase.position.set(px, py);
    } else sel.projBase.visible = false;
    if (sh.projG.ready) {
      sel.projGlow.visible = true; sel.projGlow.texture = sh.projG.frames[pf];
      sel.projGlow.position.set(px, py); sel.projGlow.alpha = 0.85;
    } else sel.projGlow.visible = false;

    /* Stepped cyan projection cone (3 crisp polygons, no gradients) */
    const coneY = py - 26;
    bg.poly([px - 10, coneY, px + 10, coneY, px + 76, coneY - 122, px - 76, coneY - 122]).fill({ color: 0x3BD0E2, alpha: 0.10 });
    bg.poly([px - 6, coneY, px + 6, coneY, px + 46, coneY - 122, px - 46, coneY - 122]).fill({ color: 0x3BD0E2, alpha: 0.12 });
    bg.rect(px - 12, coneY - 2, 24, 4).fill({ color: 0xD8FFFF, alpha: 0.85 });

    const hy = snap(coneY - 6 + bob(1.2, 4));
    const flicker = reduced ? 0.92 : (0.86 + (Math.floor(t * 14) % 3 === 0 ? 0.10 : 0));
    if (sh.holo.ready) {
      sel.holoSp.visible = true; sel.holoSp.texture = sh.holo.frames[0];
      sel.holoSp.position.set(px, hy); sel.holoSp.tint = 0x9AEFFF; sel.holoSp.alpha = flicker;
      sel.holoGlow.visible = true; sel.holoGlow.texture = sh.holo.frames[0];
      sel.holoGlow.position.set(px, hy); sel.holoGlow.tint = 0x3BD0E2; sel.holoGlow.alpha = 0.45 * flicker;
    } else {
      sel.holoSp.visible = false; sel.holoGlow.visible = false;
    }

    /* Crisp horizontal scanline bars sweeping Draedon's hologram */
    const sg = sel.scanG;
    sg.clear();
    const scanOff = reduced ? 0 : Math.floor(t * 24) % 8;
    for (let y = hy - 106; y < hy; y += 8) {
      sg.rect(px - 46, snap(y + scanOff), 92, 2).fill({ color: BG0, alpha: 0.35 });
    }
    /* Thin cyan tracking pulse toward the currently selected bay */
    const chosen = META[h.sel] || META[0];
    if (chosen.wx !== px) {
      const dir = chosen.wx < px ? -1 : 1;
      sg.rect(px + dir * 24, hy - 54, dir * 18, 2).fill({ color: 0x3BD0E2, alpha: 0.65 });
    }
  }
}

function paintUi(sel: SelectState, h: Host, st: Stage): void {
  const N = h.NEU;
  const { w, h: H } = fitUi(st, sel.ui);
  const g = sel.uiG;
  g.clear();

  const chosen = META[h.sel] || META[0];
  const col = TONE_COL[chosen.tone];

  /* ─── TOP HEADER BAR ─── */
  const hdrY = Math.max(12, Math.round(H * 0.025));
  const hdrRuleW = Math.min(w - 64, 520);
  sel.topTitle.set(N, 'SELECT INITIAL OPPONENT', 24, BONE_HEX, '#05060B', 3, true);
  sel.topTitle.sp.position.set(Math.round(w / 2), hdrY);

  g.rect(Math.round(w / 2 - hdrRuleW / 2), hdrY + 30, hdrRuleW, 2).fill(BG5);
  g.rect(Math.round(w / 2 - 48), hdrY + 30, 96, 2).fill(col.mid);
  g.rect(Math.round(w / 2 - hdrRuleW / 2), hdrY + 28, 4, 6).rect(Math.round(w / 2 + hdrRuleW / 2 - 4), hdrY + 28, 4, 6).fill(BONE);

  sel.topSub.set(N, 'DRAEDON LAB  //  EXO MECH CALIBRATION', 14, STEEL_HEX);
  sel.topSub.sp.position.set(Math.round(w / 2), hdrY + 36);

  /* ─── THREE MACHINE BAY LABELS & MOUSE HIT ZONES ─── */
  const lecH = Math.min(108, Math.max(88, Math.round(H * 0.145)));
  const lecW = Math.min(w - 32, 680);
  const lecX = Math.round((w - lecW) / 2);
  const lecY = Math.round(H - lecH - Math.max(12, Math.round(H * 0.022)));

  const cardY = Math.round(Math.min(lecY - 62, css(st, 640, 508).y));
  const compact = w < 860;

  for (let i = 0; i < 3; i++) {
    const m = META[i];
    const isSel = i === h.sel;
    const mc = TONE_COL[m.tone];
    /* Project world bay onto screen; clamp inside margins on narrow viewports */
    const worldP = css(st, m.wx, m.wy);
    const colW = Math.min(276, Math.floor((w - 48) / 3));
    const cx = compact
      ? Math.round((w / 6) * (i * 2 + 1))
      : Math.round(Math.max(colW / 2 + 16, Math.min(w - colW / 2 - 16, worldP.x)));

    /* Store pointer hit box covering the entire machine silhouette + nameplate */
    sel.hitBoxes[i].x0 = cx - Math.round(colW / 2);
    sel.hitBoxes[i].x1 = cx + Math.round(colW / 2);
    sel.hitBoxes[i].y0 = hdrY + 46;
    sel.hitBoxes[i].y1 = lecY - 6;

    /* Sharp gothic bracket around selected bay */
    const plateW = Math.min(colW - 10, 244);
    const px = cx - Math.round(plateW / 2);
    const py = cardY;
    const ph = 48;

    g.rect(px + 2, py + 2, plateW, ph).fill({ color: BG0, alpha: 0.9 });
    g.rect(px, py, plateW, ph).fill({ color: isSel ? BG2 : BG1, alpha: isSel ? 0.96 : 0.86 });
    const rim = isSel ? mc.mid : BG4;
    g.rect(px, py, plateW, 2).rect(px, py + ph - 2, plateW, 2).rect(px, py, 2, ph).rect(px + plateW - 2, py, 2, ph).fill(rim);

    if (isSel) {
      /* Bone corner ticks + active bottom bar */
      g.rect(px, py, 6, 2).rect(px, py, 2, 6).fill(BONE);
      g.rect(px + plateW - 6, py, 6, 2).rect(px + plateW - 2, py, 2, 6).fill(BONE);
      g.rect(px, py + ph - 2, 6, 2).rect(px, py + ph - 6, 2, 6).fill(BONE);
      g.rect(px + plateW - 6, py + ph - 2, 6, 2).rect(px + plateW - 2, py + ph - 6, 2, 6).fill(BONE);
      g.rect(px + 8, py + ph - 4, plateW - 16, 2).fill(mc.hi);
      /* Targeting brackets tightly framing the actual world silhouette above */
      const halfSil = Math.round(Math.min(plateW * 0.44, 112 * (st.u / 2 / st.dpr / K)));
      const bCx = Math.round(Math.max(halfSil + 8, Math.min(w - halfSil - 8, worldP.x)));
      const tx0 = bCx - halfSil, tx1 = bCx + halfSil;
      const ty0 = Math.max(hdrY + 56, Math.round(worldP.y - 96 * (st.u / 2 / st.dpr / K)));
      const ty1 = py - 10;
      if (ty1 - ty0 > 32) {
        g.rect(tx0, ty0, 10, 2).rect(tx0, ty0, 2, 10).fill(mc.hi);
        g.rect(tx1 - 10, ty0, 10, 2).rect(tx1 - 2, ty0, 2, 10).fill(mc.hi);
        g.rect(tx0, ty1 - 2, 10, 2).rect(tx0, ty1 - 10, 2, 10).fill(mc.mid);
        g.rect(tx1 - 10, ty1 - 2, 10, 2).rect(tx1 - 2, ty1 - 10, 2, 10).fill(mc.mid);
      }
    }

    /* Crisp square pixel keycap badge on left of nameplate */
    const kbX = px + 8, kbY = py + 8;
    g.rect(kbX, kbY, 18, 18).fill(isSel ? BG3 : BG0);
    g.rect(kbX, kbY, 18, 1).rect(kbX, kbY + 17, 18, 1).rect(kbX, kbY, 1, 18).rect(kbX + 17, kbY, 1, 18).fill(isSel ? mc.hi : ST2);
    sel.colNum[i].set(N, `${i + 1}`, 14, isSel ? BONE_HEX : STEEL_HEX);
    sel.colNum[i].sp.position.set(kbX + 9, kbY + 1);

    const nm = m.id === 'twins' && plateW < 236 ? 'ARTEMIS & APOLLO' : NAME[m.id];
    sel.colName[i].set(N, nm, compact ? 14 : 16, isSel ? BONE_HEX : STEEL_HEX, '#05060B', 2, isSel);
    sel.colName[i].sp.position.set(Math.round(px + 28 + (plateW - 34) / 2), py + 6);

    sel.colRole[i].set(N, m.role, 14, isSel ? mc.hiHex : DIM_HEX);
    sel.colRole[i].sp.position.set(Math.round(px + 28 + (plateW - 34) / 2), py + 25);
  }

  /* ─── BOTTOM LECTERN PLATE (NAME, DRY LINE, KEYS) ─── */
  g.rect(lecX + 2, lecY + 2, lecW, lecH).fill({ color: BG0, alpha: 0.94 });
  g.rect(lecX, lecY, lecW, lecH).fill({ color: BG1, alpha: 0.96 });
  g.rect(lecX, lecY, lecW, 2).rect(lecX, lecY + lecH - 2, lecW, 2).rect(lecX, lecY, 2, lecH).rect(lecX + lecW - 2, lecY, 2, lecH).fill(BG5);
  g.rect(lecX + 2, lecY + 2, lecW - 4, 1).fill(BG4);
  /* Sharp bone corner inlays */
  g.rect(lecX, lecY, 10, 2).rect(lecX, lecY, 2, 10).fill(BONE);
  g.rect(lecX + lecW - 10, lecY, 10, 2).rect(lecX + lecW - 2, lecY, 2, 10).fill(BONE);
  g.rect(lecX, lecY + lecH - 2, 10, 2).rect(lecX, lecY + lecH - 10, 2, 10).fill(BONE);
  g.rect(lecX + lecW - 10, lecY + lecH - 2, 10, 2).rect(lecX + lecW - 2, lecY + lecH - 10, 2, 10).fill(BONE);
  /* Tone bar on left side of lectern */
  g.rect(lecX + 4, lecY + 10, 3, lecH - 20).fill(col.mid);

  sel.lecCode.set(N, `${chosen.code}  //`, 14, col.hiHex);
  sel.lecCode.sp.position.set(lecX + 18, lecY + 10);
  sel.lecName.set(N, NAME[chosen.id], 16, BONE_HEX, '#05060B', 2, true);
  sel.lecName.sp.position.set(lecX + 24 + Math.round(sel.lecCode.sp.width || 66), lecY + 9);

  /* Thin divider */
  g.rect(lecX + 16, lecY + 32, lecW - 32, 1).fill(BG4);

  /* One dry line from Draedon */
  sel.lecLine.set(N, `"${chosen.line}"`, 16, BONE_HEX);
  sel.lecLine.sp.position.set(Math.round(w / 2), lecY + 41);

  /* Keys prompt */
  const zKey = N?.keys?.label ? String(N.keys.label('z') || 'Z').toUpperCase() : 'Z';
  const keysStr = `A / D  OR  1 2 3  SELECT    ·    ENTER / ${zKey} / CLICK  ENGAGE`;
  sel.lecKeys.set(N, keysStr, 14, STEEL_HEX);
  sel.lecKeys.sp.position.set(Math.round(w / 2), lecY + lecH - 24);
}

function syncAccessibleDom(sel: SelectState, h: Host): void {
  const pickEl = document.getElementById('exoPick');
  if (!pickEl) return;
  if (pickEl.hidden) pickEl.hidden = false;
  if (sel.lastSelDom === h.sel) return;
  sel.lastSelDom = h.sel;
  const btns = pickEl.querySelectorAll('button[data-mech]');
  for (let i = 0; i < btns.length; i++) {
    const on = i === h.sel;
    btns[i].classList.toggle('is-sel', on);
    btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

export function paintSelect(h: Host, st: Stage, dt: number): void {
  const sel = selMap.get(st) || createSelect(st);
  wireInteractions(h, sel);

  /* Hide HUD root if transitioning back to select */
  for (let i = 0; i < st.ui.children.length; i++) {
    if (st.ui.children[i].label === 'exoHudRoot') st.ui.children[i].visible = false;
  }

  sel.sky.visible = true;
  sel.far.visible = true;
  sel.add.visible = true;
  sel.ui.visible = true;

  const safeDt = Math.max(0, Math.min(0.1, dt));
  const reduced = !!(h.NEU?.juice?.reduced || document.documentElement.classList.contains('rm'));
  sel.clock += safeDt;

  for (let i = 0; i < 3; i++) {
    const target = i === h.sel ? 1 : 0;
    sel.wake[i] = reduced ? target : sel.wake[i] + (target - sel.wake[i]) * Math.min(1, safeDt * 9);
    if (Math.abs(target - sel.wake[i]) < 0.004) sel.wake[i] = target;
  }

  /* Rebuild static hangar geometry only when art-pixel viewport changes */
  if (sel.lastAw !== st.aw || sel.lastAh !== st.ah) {
    sel.lastAw = st.aw; sel.lastAh = st.ah;
    drawHangarBackdrop(sel.hangarG, st);
  }

  st.world.position.set(st.ox, st.oy);
  paintMechs(sel, getSheets(), h, reduced);
  /* Re-present world so the art-pixel hangar + waking bloom render on this exact frame */
  st.present();

  paintUi(sel, h, st);
  syncAccessibleDom(sel, h);
}
