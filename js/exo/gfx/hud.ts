/* Exo Mechs HUD: bottom instrument strip, top machine plates, cue glyph, Draedon subtitle,
   entrance title card, C-strip dock, and 1.9 s death screen. Lane F5 owns this file.
   Dark goth palette: bone white (#EDE7DE) on near-black violet (#05060B..#26273C), sharp pixel edges,
   no rounded cards, no gradients, no neon wash, zero per-frame allocations in steady state. */
import { CanvasSource, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Attack, Ev, MechId, TeamId, Tone } from '../types.ts';
import { BOX } from '../types.ts';
import type { Host } from '../host.ts';
import type { Sim } from '../sim.ts';
import { NAME, TEAM } from '../sim.ts';
import { scaleOf, VULN } from '../mech.ts';
import { ORDER } from '../flow.ts';
import { sheet, type Sheet } from '../rig/atlas.ts';
import type { Stage } from './stage.ts';
import { css, fitUi, K, Label } from './ui.ts';

type TeamKey = TeamId | 'draedon';
type CueKind = Attack['cue'];

const ALL_TEAMS: TeamKey[] = [...ORDER, 'draedon'];

/* Ground, steel, bone, and 4-stop tone ramps (PLAN §5) */
const BG0 = 0x05060B;
const BG1 = 0x090A12;
const BG2 = 0x10111C;
const BG3 = 0x191A2A;
const BG4 = 0x26273C;
const BG5 = 0x3A3B55;
const ST2 = 0x414D5E;
const ST3 = 0x5F7188;
const ST4 = 0x8C9FB4;
const ST5 = 0xC3D0DB;
const BONE = 0xEDE7DE;
const BONE_HEX = '#EDE7DE';
const STEEL_HEX = '#8C9FB4';
const DIM_HEX = '#5F7188';
const DEAD_HEX = '#414D5E';

interface ToneRamp { hi: number; mid: number; dark: number; deep: number; hex: string; hiHex: string; }
const RAMP: Record<Tone, ToneRamp> = {
  red:    { hi: 0xFF6A4A, mid: 0xE0402E, dark: 0x8E1F22, deep: 0x3E1018, hex: '#E0402E', hiHex: '#FF6A4A' },
  orange: { hi: 0xFFC27A, mid: 0xF28A2E, dark: 0xA84E18, deep: 0x42200F, hex: '#F28A2E', hiHex: '#FFC27A' },
  green:  { hi: 0xC8FFB0, mid: 0x5FD06A, dark: 0x2A7A44, deep: 0x12301F, hex: '#5FD06A', hiHex: '#C8FFB0' },
  cyan:   { hi: 0xD8FFFF, mid: 0x3BD0E2, dark: 0x1C7A94, deep: 0x0D2E40, hex: '#3BD0E2', hiHex: '#D8FFFF' },
  violet: { hi: 0xD9CCFF, mid: 0x9A7CFF, dark: 0x5B46A8, deep: 0x2C2358, hex: '#9A7CFF', hiHex: '#D9CCFF' },
  gold:   { hi: 0xFFF1B0, mid: 0xE6C15A, dark: 0x96702A, deep: 0x3C2C12, hex: '#E6C15A', hiHex: '#FFF1B0' },
  white:  { hi: 0xFFFFFF, mid: 0xEDE7DE, dark: 0x8C9FB4, deep: 0x3A3B55, hex: '#EDE7DE', hiHex: '#FFFFFF' }
};

const TEAM_TONE: Record<TeamKey, Tone> = {
  thanatos: 'red',
  ares: 'gold',
  twins: 'green',
  draedon: 'cyan'
};

const DEATH_LINES = [
  'Insufficient evasion margin. Resetting trial.',
  'An expected outcome. Adjusting observation window.',
  'Your trajectory was legible three seconds in advance.',
  'The chassis remains intact. You do not.',
  'Noted. Returning to the previous checkpoint.',
  'Precision requires survival. Re-initializing.'
];

/* ═══ Hand-made pixel icon grids (never emoji) ═══════════════════ */

const HEART_FULL = [
  '.kk..kk.',
  'krrkkrrk',
  'krwrrrrk',
  'krrrrrrk',
  '.krrrrk.',
  '..krrk..',
  '...kk...'
];
const HEART_EMPTY = [
  '.kk..kk.',
  'kddkkddk',
  'kd....dk',
  'kd....dk',
  '.kd..dk.',
  '..kddk..',
  '...kk...'
];
const HEART_L = [
  '.kk..',
  'krrk.',
  'krwrc',
  'krrrc',
  '.krc.',
  '..kc.',
  '...k.'
];
const HEART_R = [
  '..kk.',
  '.krrk',
  'crrrk',
  'crrrk',
  '.crk.',
  '.ck..',
  '.k...'
];
const ICON_HEAL = [
  '..kkk..',
  '..k+k..',
  'kkk+kkk',
  'k+++++k',
  'k+#+##k',
  'kkk#kkk',
  '..k#k..',
  '..kkk..'
];
const ICON_DASH = [
  '.kk..kk..',
  '.k+k.k+k.',
  '..k+k.k+k',
  '...k++k++',
  '..k#k.k#k',
  '.k#k.k#k.',
  '.kk..kk..'
];
const ICON_RAGE = [
  '...k...',
  '..k+k..',
  '.k+#+k.',
  'k++#++k',
  'k#####k',
  '.k###k.',
  '..kkk..'
];
const ICON_ADREN = [
  '...k...',
  '..k+k..',
  '.k+++k.',
  'k++#++k',
  '.k###k.',
  '..k#k..',
  '...k...'
];
const ICON_ARMOR = [
  '.kkkkk.',
  'k+++++k',
  'k+###+k',
  'k#####k',
  'k##+##k',
  '.k###k.',
  '..kkk..'
];
const ICON_SHIELD = [
  'kkkkkkk',
  'k+++++k',
  'k+##++k',
  'k#####k',
  '.k###k.',
  '..k#k..',
  '...k...'
];

/* 12x12 pixel cue glyphs, drawn at 2x = 24x24 css px */
const CUE_GRID: Record<CueKind, string[]> = {
  move: [
    '............',
    '.kk...kk....',
    '.k#+k.k#+k..',
    '..k#+k.k#+k.',
    '...k#+k.k#+k',
    '...k++k.k++k',
    '...k#+k.k#+k',
    '..k#+k.k#+k.',
    '.k#+k.k#+k..',
    '.kk...kk....',
    '............',
    '............'
  ],
  still: [
    'kkkk....kkkk',
    'k++k....k++k',
    'k+k..kk..k+k',
    'kk..k++k..kk',
    '...k++++k...',
    '..k++##++k..',
    '..k++##++k..',
    '...k++++k...',
    'kk..k++k..kk',
    'k+k..kk..k+k',
    'k++k....k++k',
    'kkkk....kkkk'
  ],
  dash: [
    '............',
    '......kk....',
    '......k+k...',
    '.kkkk.k#+k..',
    'k####kk##+k.',
    'k++++++++++k',
    'k++++++++++k',
    'k####kk##+k.',
    '.kkkk.k#+k..',
    '......k+k...',
    '......kk....',
    '............'
  ],
  gap: [
    'kkkk....kkkk',
    'k##k.kk.k##k',
    'k##kk++kk##k',
    'k##k.kk.k##k',
    'k##k....k##k',
    'k##k.kk.k##k',
    'k##kk++kk##k',
    'k##k.kk.k##k',
    'k##k....k##k',
    'k##k.kk.k##k',
    'k##kk++kk##k',
    'kkkk....kkkk'
  ],
  strike: [
    '........kkkk',
    '.......k+++k',
    '......k++#+k',
    '.....k++##k.',
    '.k..k++##k..',
    'k+kk++##k...',
    '.k+++##k..k.',
    '..k++#k..k+k',
    '..k#k+k...k.',
    '.k##k..k....',
    'k++k........',
    'kkk.........'
  ],
  bat: [
    '.......kkkk.',
    '..kk...k++k.',
    '.k++k.k+++k.',
    '..k##kk++k..',
    '...k####k...',
    '...k#++#k...',
    '..k#k..k#k..',
    '.k#k.kk.....',
    'k+k.k++k....',
    'kk..k++k....',
    '.....kk.....',
    '............'
  ],
  weave: [
    '.....kkkk...',
    '....k++++k..',
    '...k++kk++k.',
    '..k++k..kk..',
    '..k++k.kk...',
    '...k++k##k..',
    '....k++k#k..',
    '..kk.k++k...',
    '.k##k.k++k..',
    '..kk..k++k..',
    '...kkkk++k..',
    '....kkkkk...'
  ],
  hide: [
    '..kkkkk.....',
    '.k+++++k....',
    'k++###++k...',
    'k+##k##+k...',
    'k+##k##+k.kk',
    'k+##k##+kk+k',
    'k+##k##+kk+k',
    'k+##k##+k.kk',
    '.k+###+k....',
    '..k###k.....',
    '...k#k......',
    '....k.......'
  ],
  circle: [
    '...kkkkkk...',
    '..k++++++k..',
    '.k++k..k++kk',
    'k++k....k++k',
    'k++k....kkk.',
    'k+k......k..',
    '.k......k+k.',
    '.kkk....k++k',
    'k++k....k++k',
    'kk++k..k++k.',
    '..k++++++k..',
    '...kkkkkk...'
  ]
};

/* Crisp 14x14 fallback portraits while sprite sheets load */
const PORTRAIT_FALLBACK: Record<TeamKey, string[]> = {
  thanatos: [
    '....kkkkkk....',
    '..kk######kk..',
    '.k##++##++##k.',
    'k##k++##++k##k',
    'k##k######k##k',
    'k####kkkk####k',
    '.k###k++k###k.',
    '.k##k++++k##k.',
    '..k#k#++#k#k..',
    '..k##kkkk##k..',
    '...k######k...',
    '....k####k....',
    '.....kkkk.....',
    '..............'
  ],
  ares: [
    '...kkkkkkkk...',
    '..k########k..',
    '.k##########k.',
    '.k##kk##kk##k.',
    '.k##++##++##k.',
    '.k##########k.',
    '..k###kk###k..',
    '..k##k++k##k..',
    '...k######k...',
    '...k#k##k#k...',
    '...k#k##k#k...',
    '....kkkkkk....',
    '..............',
    '..............'
  ],
  twins: [
    '..............',
    '.kkkk....kkkk.',
    'k####k..k####k',
    'k#oo#k..k#gg#k',
    'k#o+#k..k#g+#k',
    'k#oo#k..k#gg#k',
    'k####k..k####k',
    '.k##k....k##k.',
    '..k#k....k#k..',
    '..k#k....k#k..',
    '...kk....kk...',
    '..............',
    '..............',
    '..............'
  ],
  draedon: [
    '....kkkkkk....',
    '...k######k...',
    '..k########k..',
    '..k#kkkkkk#k..',
    '..k#k++++k#k..',
    '..k#kkkkkk#k..',
    '...k######k...',
    '..k###++###k..',
    '.k####++####k.',
    '.k##########k.',
    '..k########k..',
    '...kkkkkkkk...',
    '..............',
    '..............'
  ]
};

/* ═══ Cached Texture & Label Helpers ═════════════════════════════ */

const texCache = new Map<string, Texture>();

function bakeGrid(key: string, rows: string[], scale: number, pal: Record<string, string>): Texture {
  const hit = texCache.get(key);
  if (hit && !hit.destroyed) return hit;
  const gw = rows[0].length, gh = rows.length;
  const cv = document.createElement('canvas');
  cv.width = gw * scale; cv.height = gh * scale;
  const g = cv.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    for (let y = 0; y < gh; y++) {
      const row = rows[y];
      for (let x = 0; x < gw; x++) {
        const ch = row[x];
        const col = pal[ch];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  const tex = new Texture({ source: new CanvasSource({ resource: cv, scaleMode: 'nearest' }) });
  texCache.set(key, tex);
  return tex;
}

function hexOf(n: number): string { return '#' + n.toString(16).padStart(6, '0'); }

function cueTex(cue: CueKind, tone: Tone): Texture {
  const r = RAMP[tone];
  return bakeGrid(`exo/cue/${cue}/${tone}`, CUE_GRID[cue], 2, {
    k: '#05060B', d: hexOf(r.dark), '#': hexOf(r.mid), '+': hexOf(r.hi)
  });
}

function portraitFallbackTex(team: TeamKey): Texture {
  const r = RAMP[TEAM_TONE[team]];
  return bakeGrid(`exo/pfb/${team}`, PORTRAIT_FALLBACK[team], 2, {
    k: '#05060B', '#': '#5F7188', '+': hexOf(r.hi), o: '#F28A2E', g: '#5FD06A'
  });
}

let portraitSheets: {
  th: Sheet; thG: Sheet;
  ar: Sheet; arG: Sheet;
  art: Sheet; artG: Sheet;
  apo: Sheet; apoG: Sheet;
  dr: Sheet;
} | null = null;
function ensurePortraitSheets() {
  if (!portraitSheets) {
    portraitSheets = {
      th: sheet('th-head', 1, 5), thG: sheet('th-head-glow', 1, 5),
      ar: sheet('ar-body', 6, 8), arG: sheet('ar-body-glow', 6, 8),
      art: sheet('artemis', 10, 9), artG: sheet('artemis-glow', 10, 9),
      apo: sheet('apollo', 10, 9), apoG: sheet('apollo-glow', 10, 9),
      dr: sheet('draedon-holo', 1, 1)
    };
  }
  return portraitSheets;
}

/** Find tight opaque bounds inside a frame rect so portraits always fill their 28px housing cleanly. */
function opaqueBounds(cv: HTMLCanvasElement, fx: number, fy: number, fw: number, fh: number): { x: number; y: number; w: number; h: number } {
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return { x: fx, y: fy, w: fw, h: fh };
  const d = g.getImageData(fx, fy, fw, fh).data;
  let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      if (d[(y * fw + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0) return { x: fx, y: fy, w: fw, h: fh };
  return { x: fx + x0, y: fy + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function drawFit(
  g: CanvasRenderingContext2D,
  base: HTMLCanvasElement, glow: HTMLCanvasElement | null,
  sx: number, sy: number, sw: number, sh: number,
  dx: number, dy: number, dw: number, dh: number
): void {
  const sc = Math.min(dw / sw, dh / sh);
  const rw = Math.max(1, Math.round(sw * sc));
  const rh = Math.max(1, Math.round(sh * sc));
  const rx = dx + Math.round((dw - rw) / 2);
  const ry = dy + Math.round((dh - rh) / 2);
  g.drawImage(base, sx, sy, sw, sh, rx, ry, rw, rh);
  if (glow) g.drawImage(glow, sx, sy, sw, sh, rx, ry, rw, rh);
}

function bakePortraitFromSheet(team: TeamKey): Texture | null {
  const key = `exo/portrait/${team}`;
  const hit = texCache.get(key);
  if (hit && !hit.destroyed) return hit;
  const S = ensurePortraitSheets();
  const cv = document.createElement('canvas');
  cv.width = 28; cv.height = 28;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#090A12';
  g.fillRect(0, 0, 28, 28);

  if (team === 'thanatos') {
    if (!S.th.ready || !S.th.canvas || !S.thG.ready) return null;
    const b = opaqueBounds(S.th.canvas, 0, 0, S.th.w, S.th.h);
    drawFit(g, S.th.canvas, S.thG.canvas, b.x, b.y, b.w, b.h, 1, 1, 26, 26);
  } else if (team === 'ares') {
    if (!S.ar.ready || !S.ar.canvas || !S.arG.ready) return null;
    /* Frame 0 of ar-body + glow: crop upper-center head/core so Ares's iconic skull + eye read crisp at 28px */
    const b = opaqueBounds(S.ar.canvas, 0, 0, S.ar.w, S.ar.h);
    drawFit(g, S.ar.canvas, S.arG.canvas, b.x, b.y, b.w, b.h, 1, 1, 26, 26);
  } else if (team === 'twins') {
    if (!S.art.ready || !S.art.canvas || !S.artG.ready || !S.apo.ready || !S.apo.canvas || !S.apoG.ready) return null;
    const ba = opaqueBounds(S.art.canvas, 0, 0, S.art.w, S.art.h);
    const bp = opaqueBounds(S.apo.canvas, 0, 0, S.apo.w, S.apo.h);
    /* Artemis (orange eye) top-left, Apollo (green eye) bottom-right inside split diagonal housing */
    drawFit(g, S.art.canvas, S.artG.canvas, ba.x, ba.y, ba.w, Math.round(ba.h * 0.78), 0, 1, 14, 26);
    drawFit(g, S.apo.canvas, S.apoG.canvas, bp.x, bp.y, bp.w, Math.round(bp.h * 0.78), 14, 1, 14, 26);
    g.fillStyle = '#05060B';
    g.fillRect(13, 0, 2, 28);
  } else {
    if (!S.dr.ready || !S.dr.canvas) return null;
    const b = opaqueBounds(S.dr.canvas, 0, 0, S.dr.w, S.dr.h);
    drawFit(g, S.dr.canvas, null, b.x, b.y, b.w, b.h, 1, 1, 26, 26);
  }
  const tex = new Texture({ source: new CanvasSource({ resource: cv, scaleMode: 'nearest' }) });
  texCache.set(key, tex);
  return tex;
}

/* ═══ Reusable HUD State (one instance per Stage) ════════════════ */

interface PlateNode {
  team: TeamKey;
  root: Container;
  bg: Graphics;
  portrait: Sprite;
  armorSp: Sprite;
  crack: Graphics;
  nameLbl: Label;
  pctLbl: Label;
  slide: number;
  y: number;
  yInit: boolean;
  alpha: number;
  chase: number;
  lastHp: number;
  hitHold: number;
  flashT: number;
  baked: boolean;
}

interface HeartBreak {
  active: boolean;
  t: number;
  x0: number;
  y0: number;
  l: Sprite;
  r: Sprite;
  shards: Graphics;
}

interface DeathShard {
  vx: number;
  vy: number;
  x: number;
  y: number;
  sz: number;
  bone: boolean;
}

interface HudState {
  root: Container;
  /* Top plates */
  platesLayer: Container;
  plates: Record<TeamKey, PlateNode>;
  /* Bottom strip */
  stripLayer: Container;
  stripBg: Graphics;
  stripBars: Graphics;
  heartSprites: Sprite[];
  heartBreaks: HeartBreak[];
  hpLbl: Label;
  tpLbl: Label;
  tpPctLbl: Label;
  tpDeltaLbl: Label;
  tpKeyChar: Label;
  tpKeyLbl: Label;
  healIcon: Sprite;
  healLbl: Label;
  dashIcon: Sprite;
  dashKeyChar: Label;
  dashLbl: Label;
  rageIcon: Sprite;
  rageLbl: Label;
  adrenIcon: Sprite;
  adrenLbl: Label;
  shieldIcon: Sprite;
  /* C strip (kit.drawStripPixi) */
  cStripLayer: Container;
  cStripActiveT: number;
  /* Cue glyph beside soul */
  cueLayer: Container;
  cueBg: Graphics;
  cueSp: Sprite;
  cueKind: CueKind | null;
  cueTone: Tone;
  cueT: number;
  cueDur: number;
  lastCur: Attack | null;
  /* Draedon subtitle ('say') */
  sayLayer: Container;
  sayBg: Graphics;
  sayLbl: Label;
  sayText: string;
  sayT: number;
  sayDur: number;
  sayChars: number;
  /* Entrance title card ('title') */
  titleLayer: Container;
  titleBg: Graphics;
  titleLbl: Label;
  titleText: string;
  titleTone: Tone;
  titleT: number;
  titleDur: number;
  /* Death screen (1.9 s) */
  deathLayer: Container;
  deathVeil: Graphics;
  deathShardsG: Graphics;
  deathHalfL: Sprite;
  deathHalfR: Sprite;
  deathRule: Graphics;
  deathActLbl: Label;
  deathLineLbl: Label;
  deathRetryLbl: Label;
  deathT: number;
  deathLine: string;
  deathOriginX: number;
  deathOriginY: number;
  deathShards: DeathShard[];
  /* Tracking state */
  simRef: Sim | null;
  prevHp: number;
  prevTp: number;
  tpChase: number;
  tpDeltaVal: number;
  tpDeltaT: number;
  hurtFlashT: number;
  pulseClock: number;
  lastSrHud: string;
  /* Shared baked icon textures */
  texHeartFull: Texture;
  texHeartEmpty: Texture;
  texHeartL: Texture;
  texHeartR: Texture;
  texHealOn: Texture;
  texHealOff: Texture;
  texDashOn: Texture;
  texDashOff: Texture;
  texRageOn: Texture;
  texRageOff: Texture;
  texAdrenOn: Texture;
  texAdrenOff: Texture;
  texArmor: Texture;
  texShield: Texture;
}

const hudMap = new WeakMap<Stage, HudState>();

function keyLabel(N: any, k: string, fallback: string): string {
  if (N?.keys?.label) {
    const v = String(N.keys.label(k) || '').trim();
    if (v) return v.toUpperCase();
  }
  return fallback;
}

function spellCosts(N: any): [number, number] {
  const getCost = (slot: string, def: number): number => {
    const id = N?.save?.equipped ? N.save.equipped(slot) : (slot === 'spell1' ? 'brimstone' : 'soulshield');
    const it = N?.items?.get ? N.items.get(id) : null;
    const tp = it?.stats?.tp;
    return typeof tp === 'number' && tp > 0 ? Math.min(1, tp / 100) : def;
  };
  return [getCost('spell1', 0.50), getCost('spell2', 0.32)];
}

function teamVulnerable(s: Sim, team: TeamKey): boolean {
  const tm = s.teams[team];
  if (tm.dead) return false;
  if (tm.hp <= (s.floor[team] ?? 0) + 0.01) return false;
  for (const id of TEAM[team]) {
    const m = s.mechs[id];
    if (!m.on || !m.alive || m.z > 0.6 || m.alpha < 0.5) continue;
    if ((m.id === 'thanatos' && m.jaw > 0.5) || m.soft > 0) return true;
    for (let i = 0; i < m.segs.length; i++) if (m.segs[i].open >= VULN && !m.segs[i].dead) return true;
    for (let i = 0; i < m.arms.length; i++) if (m.arms[i].on && m.arms[i].y > 90) return true;
  }
  return false;
}

function createHud(st: Stage): HudState {
  const root = new Container();
  root.label = 'exoHudRoot';
  st.ui.addChild(root);

  const texHeartFull = bakeGrid('exo/heart/full', HEART_FULL, 2, { k: '#05060B', r: '#E23B55', w: '#FFC2CE' });
  const texHeartEmpty = bakeGrid('exo/heart/empty', HEART_EMPTY, 2, { k: '#05060B', d: '#3A3B55' });
  const texHeartL = bakeGrid('exo/heart/l', HEART_L, 2, { k: '#05060B', r: '#E23B55', w: '#FFC2CE', c: '#EDE7DE' });
  const texHeartR = bakeGrid('exo/heart/r', HEART_R, 2, { k: '#05060B', r: '#E23B55', c: '#EDE7DE' });
  const texHealOn = bakeGrid('exo/heal/on', ICON_HEAL, 2, { k: '#05060B', '#': '#5FD06A', '+': '#C8FFB0' });
  const texHealOff = bakeGrid('exo/heal/off', ICON_HEAL, 2, { k: '#05060B', '#': '#414D5E', '+': '#5F7188' });
  const texDashOn = bakeGrid('exo/dash/on', ICON_DASH, 2, { k: '#05060B', '#': '#3BD0E2', '+': '#D8FFFF' });
  const texDashOff = bakeGrid('exo/dash/off', ICON_DASH, 2, { k: '#05060B', '#': '#414D5E', '+': '#5F7188' });
  const texRageOn = bakeGrid('exo/rage/on', ICON_RAGE, 2, { k: '#05060B', '#': '#E0402E', '+': '#FF6A4A' });
  const texRageOff = bakeGrid('exo/rage/off', ICON_RAGE, 2, { k: '#05060B', '#': '#5F7188', '+': '#8C9FB4' });
  const texAdrenOn = bakeGrid('exo/adren/on', ICON_ADREN, 2, { k: '#05060B', '#': '#5FD06A', '+': '#C8FFB0' });
  const texAdrenOff = bakeGrid('exo/adren/off', ICON_ADREN, 2, { k: '#05060B', '#': '#5F7188', '+': '#8C9FB4' });
  const texArmor = bakeGrid('exo/armor', ICON_ARMOR, 2, { k: '#05060B', '#': '#8C9FB4', '+': '#EDE7DE' });
  const texShield = bakeGrid('exo/shield', ICON_SHIELD, 2, { k: '#05060B', '#': '#3BD0E2', '+': '#D8FFFF' });

  /* 1. Top plates */
  const platesLayer = new Container();
  root.addChild(platesLayer);
  const plates = {} as Record<TeamKey, PlateNode>;
  for (const team of ALL_TEAMS) {
    const pr = new Container();
    pr.visible = false;
    platesLayer.addChild(pr);
    const bg = new Graphics();
    const portrait = new Sprite(portraitFallbackTex(team));
    portrait.width = 28; portrait.height = 28;
    const armorSp = new Sprite(texArmor);
    armorSp.visible = false;
    const crack = new Graphics();
    pr.addChild(bg, portrait, armorSp, crack);
    const nameLbl = new Label(pr, 0, 0);
    const pctLbl = new Label(pr, 1, 0);
    plates[team] = {
      team, root: pr, bg, portrait, armorSp, crack, nameLbl, pctLbl,
      slide: 0, y: 0, yInit: false, alpha: 1, chase: 1, lastHp: 1, hitHold: 0, flashT: 0, baked: false
    };
  }

  /* 2. Bottom strip */
  const stripLayer = new Container();
  root.addChild(stripLayer);
  const stripBg = new Graphics();
  const stripBars = new Graphics();
  stripLayer.addChild(stripBg, stripBars);

  const heartSprites: Sprite[] = [];
  for (let i = 0; i < 12; i++) {
    const sp = new Sprite(texHeartFull);
    sp.visible = false;
    stripLayer.addChild(sp);
    heartSprites.push(sp);
  }
  const heartBreaks: HeartBreak[] = [];
  for (let i = 0; i < 8; i++) {
    const l = new Sprite(texHeartL); l.visible = false; l.anchor.set(0.5);
    const r = new Sprite(texHeartR); r.visible = false; r.anchor.set(0.5);
    const shards = new Graphics(); shards.visible = false;
    stripLayer.addChild(shards, l, r);
    heartBreaks.push({ active: false, t: 0, x0: 0, y0: 0, l, r, shards });
  }

  const hpLbl = new Label(stripLayer, 0, 0);
  const tpLbl = new Label(stripLayer, 0, 0);
  const tpPctLbl = new Label(stripLayer, 1, 0);
  const tpDeltaLbl = new Label(stripLayer, 0, 0);
  const tpKeyChar = new Label(stripLayer, 0.5, 0);
  const tpKeyLbl = new Label(stripLayer, 0, 0);

  const healIcon = new Sprite(texHealOn);
  stripLayer.addChild(healIcon);
  const healLbl = new Label(stripLayer, 0.5, 0);

  const dashIcon = new Sprite(texDashOn);
  stripLayer.addChild(dashIcon);
  const dashKeyChar = new Label(stripLayer, 0.5, 0);
  const dashLbl = new Label(stripLayer, 0, 0);

  const rageIcon = new Sprite(texRageOff);
  const adrenIcon = new Sprite(texAdrenOff);
  const shieldIcon = new Sprite(texShield);
  shieldIcon.visible = false;
  stripLayer.addChild(rageIcon, adrenIcon, shieldIcon);
  const rageLbl = new Label(stripLayer, 1, 0);
  const adrenLbl = new Label(stripLayer, 1, 0);

  /* 3. C strip */
  const cStripLayer = new Container();
  cStripLayer.visible = false;
  root.addChild(cStripLayer);

  /* 4. Cue glyph */
  const cueLayer = new Container();
  cueLayer.visible = false;
  const cueBg = new Graphics();
  const cueSp = new Sprite();
  cueSp.anchor.set(0.5);
  cueLayer.addChild(cueBg, cueSp);
  root.addChild(cueLayer);

  /* 5. Draedon subtitle */
  const sayLayer = new Container();
  sayLayer.visible = false;
  const sayBg = new Graphics();
  sayLayer.addChild(sayBg);
  const sayLbl = new Label(sayLayer, 0, 0.5);
  root.addChild(sayLayer);

  /* 6. Entrance title card */
  const titleLayer = new Container();
  titleLayer.visible = false;
  const titleBg = new Graphics();
  titleLayer.addChild(titleBg);
  const titleLbl = new Label(titleLayer, 0.5, 0.5);
  root.addChild(titleLayer);

  /* 7. Death screen (over everything else) */
  const deathLayer = new Container();
  deathLayer.visible = false;
  const deathVeil = new Graphics();
  const deathShardsG = new Graphics();
  const deathHalfL = new Sprite(texHeartL); deathHalfL.anchor.set(0.5);
  const deathHalfR = new Sprite(texHeartR); deathHalfR.anchor.set(0.5);
  const deathRule = new Graphics();
  deathLayer.addChild(deathVeil, deathShardsG, deathHalfL, deathHalfR, deathRule);
  const deathActLbl = new Label(deathLayer, 0.5, 0.5);
  const deathLineLbl = new Label(deathLayer, 0.5, 0.5);
  const deathRetryLbl = new Label(deathLayer, 0.5, 0.5);
  root.addChild(deathLayer);

  /* Deterministic shatter shard velocities */
  const deathShards: DeathShard[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.85 + (i / 7) * Math.PI * 1.7 + (i % 2 === 0 ? -0.14 : 0.14);
    const spd = 65 + (i % 3) * 34;
    deathShards.push({
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 55,
      x: 0, y: 0,
      sz: i % 3 === 0 ? 6 : 4,
      bone: i % 3 === 0
    });
  }

  const state: HudState = {
    root, platesLayer, plates,
    stripLayer, stripBg, stripBars, heartSprites, heartBreaks,
    hpLbl, tpLbl, tpPctLbl, tpDeltaLbl, tpKeyChar, tpKeyLbl,
    healIcon, healLbl, dashIcon, dashKeyChar, dashLbl, rageIcon, rageLbl, adrenIcon, adrenLbl, shieldIcon,
    cStripLayer, cStripActiveT: 0,
    cueLayer, cueBg, cueSp, cueKind: null, cueTone: 'cyan', cueT: 0, cueDur: 0.8, lastCur: null,
    sayLayer, sayBg, sayLbl, sayText: '', sayT: 0, sayDur: 0, sayChars: 0,
    titleLayer, titleBg, titleLbl, titleText: '', titleTone: 'white', titleT: 0, titleDur: 1.2,
    deathLayer, deathVeil, deathShardsG, deathHalfL, deathHalfR, deathRule,
    deathActLbl, deathLineLbl, deathRetryLbl,
    deathT: 0, deathLine: DEATH_LINES[0], deathOriginX: 640, deathOriginY: 360, deathShards,
    simRef: null, prevHp: -1, prevTp: 0, tpChase: 0, tpDeltaVal: 0, tpDeltaT: 0, hurtFlashT: 0, pulseClock: 0,
    lastSrHud: '',
    texHeartFull, texHeartEmpty, texHeartL, texHeartR,
    texHealOn, texHealOff, texDashOn, texDashOff, texRageOn, texRageOff, texAdrenOn, texAdrenOff, texArmor, texShield
  };
  hudMap.set(st, state);
  return state;
}

function hideSelectLayers(st: Stage): void {
  const hideByLabel = (parent: Container, label: string) => {
    for (let i = 0; i < parent.children.length; i++) {
      if (parent.children[i].label === label) parent.children[i].visible = false;
    }
  };
  hideByLabel(st.ui, 'exoSelUi');
  hideByLabel(st.L.sky, 'exoSelSky');
  hideByLabel(st.L.far, 'exoSelFar');
  hideByLabel(st.L.add, 'exoSelAdd');
  const pickEl = document.getElementById('exoPick');
  if (pickEl && !pickEl.hidden) pickEl.hidden = true;
}

function triggerCue(hud: HudState, kind: CueKind, tone: Tone, durSec: number): void {
  hud.cueKind = kind;
  hud.cueTone = tone;
  hud.cueDur = durSec > 0 ? durSec : 0.8;
  hud.cueT = hud.cueDur;
  hud.cueSp.texture = cueTex(kind, tone);
}

function consumeEvents(hud: HudState, list: Ev[]): boolean {
  let sawCue = false;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.k === 'cue' && e.s && e.s in CUE_GRID) {
      triggerCue(hud, e.s as CueKind, e.tone, e.t > 0 ? e.t / 60 : 0.8);
      sawCue = true;
    } else if (e.k === 'say' && e.s) {
      hud.sayText = e.s;
      hud.sayDur = e.t > 0 ? e.t / 60 : 2.5;
      hud.sayT = hud.sayDur;
      hud.sayChars = 0;
      const vulnEl = document.getElementById('exoVuln');
      if (vulnEl) vulnEl.textContent = e.s;
    } else if (e.k === 'title' && e.s) {
      hud.titleText = e.s;
      hud.titleTone = e.tone;
      hud.titleDur = e.t > 0 ? e.t / 60 : 1.2;
      hud.titleT = hud.titleDur;
    } else if (e.k === 'impact' && e.s === 'hurt') {
      hud.hurtFlashT = 0.25;
    }
  }
  return sawCue;
}

function drawPlateFrame(g: Graphics, x: number, y: number, w: number, h: number, dead: boolean, hurt: boolean, arm: boolean, tone: Tone): void {
  g.clear();
  const rim = dead ? BG4 : hurt ? BONE : arm ? ST3 : BG5;
  const corner = dead ? ST2 : arm ? ST4 : BONE;
  /* Crisp 2px offset shadow */
  g.rect(x + 2, y + 2, w, h).fill({ color: BG0, alpha: 0.9 });
  /* Plate body */
  g.rect(x, y, w, h).fill({ color: dead ? BG0 : BG1, alpha: dead ? 0.88 : 0.94 });
  /* 2px sharp gothic border */
  g.rect(x, y, w, 2).fill(rim);
  g.rect(x, y + h - 2, w, 2).fill(rim);
  g.rect(x, y, 2, h).fill(rim);
  g.rect(x + w - 2, y, 2, h).fill(rim);
  /* 1px inner top hairline */
  g.rect(x + 2, y + 2, w - 4, 1).fill(dead ? BG2 : BG4);
  /* Sharp corner brackets (4x2 + 2x4) */
  g.rect(x, y, 6, 2).rect(x, y, 2, 6).fill(corner);
  g.rect(x + w - 6, y, 6, 2).rect(x + w - 2, y, 2, 6).fill(corner);
  g.rect(x, y + h - 2, 6, 2).rect(x, y + h - 6, 2, 6).fill(corner);
  g.rect(x + w - 6, y + h - 2, 6, 2).rect(x + w - 2, y + h - 6, 2, 6).fill(corner);
  /* Left portrait housing (32x32 recessed square for 28x28 portrait) */
  g.rect(x + 5, y + 6, 32, 32).fill(BG0);
  g.rect(x + 5, y + 6, 32, 1).rect(x + 5, y + 37, 32, 1)
   .rect(x + 5, y + 6, 1, 32).rect(x + 36, y + 6, 1, 32).fill(dead ? BG3 : ST2);
  /* Accent pip on left edge of portrait */
  if (!dead) g.rect(x + 2, y + 10, 2, 24).fill(RAMP[tone].mid);
}

function drawDeadCrack(g: Graphics, w: number, h: number): void {
  g.clear();
  /* Stepped pixel diagonal cracks across portrait and plate */
  const segs = [
    [8, 8, 6, 2], [12, 10, 4, 2], [14, 12, 6, 2], [18, 14, 4, 2], [20, 16, 4, 4], [24, 20, 4, 2], [26, 22, 6, 2],
    [w * 0.42 | 0, 2, 4, 4], [(w * 0.42 | 0) + 2, 6, 4, 6], [(w * 0.42 | 0) + 4, 12, 6, 4], [(w * 0.42 | 0) + 8, 16, 4, 8],
    [(w * 0.42 | 0) + 10, 24, 6, 4], [(w * 0.42 | 0) + 14, 28, 4, 8], [(w * 0.42 | 0) + 12, 36, 4, 6],
    [w - 48, h - 2, 4, -6], [w - 46, h - 8, 4, -6], [w - 42, h - 14, 6, -4], [w - 38, h - 18, 4, -6]
  ];
  for (let i = 0; i < segs.length; i++) {
    const [sx, sy, sw, sh] = segs[i];
    const rx = sw < 0 ? sx + sw : sx, ry = sh < 0 ? sy + sh : sy;
    const rw = Math.abs(sw), rh = Math.abs(sh);
    g.rect(rx + 1, ry + 1, rw, rh).fill(BG4);
    g.rect(rx, ry, rw, rh).fill(BG0);
  }
}

/** 0 nothing behind the plate, 1 a limb or the soul, 2 a machine's own body */
function plateOverlapsWorld(st: Stage, s: Sim, px: number, py: number, pw: number, ph: number): number {
  const pad = 12;
  const x0 = px - pad, x1 = px + pw + pad, y0 = py - pad, y1 = py + ph + pad;
  const hit = (wx: number, wy: number, wr: number): boolean => {
    const c = css(st, wx, wy);
    const cr = wr * (st.u / 2 / st.dpr) / K;
    return c.x + cr >= x0 && c.x - cr <= x1 && c.y + cr >= y0 && c.y - cr <= y1;
  };
  let n = hit(s.F.x, s.F.y, 10) ? 1 : 0;
  for (const id in s.mechs) {
    const m = s.mechs[id as MechId];
    if (!m.on || !m.alive || m.alpha < 0.1) continue;
    const k = scaleOf(m);
    if (hit(m.x, m.y, m.hitR * k)) return 2;
    for (let i = 0; i < m.arms.length; i++) {
      const a = m.arms[i];
      if (a.on && hit(a.x, a.y, 34 * k)) n = 1;
    }
    for (let i = 0; i < m.segs.length; i += 2) {
      const seg = m.segs[i];
      if (!seg.dead && hit(seg.x, seg.y, 28 * k)) n = 1;
    }
  }
  return n;
}

function updatePlates(hud: HudState, h: Host, st: Stage, s: Sim, dt: number, w: number, reduced: boolean): void {
  const N = h.NEU;
  const shown: TeamKey[] = [];
  const active: Record<TeamKey, boolean> = { thanatos: false, ares: false, twins: false, draedon: false };
  for (const t of ALL_TEAMS) {
    /* his hologram between the acts only talks: no plate for it */
    const onStage = TEAM[t].some((m) => s.mechs[m].on && !(m === 'draedon' && s.mechs[m].pose.startsWith('holo')));
    const isDead = s.teams[t].dead && t !== 'draedon';
    /* in Draedon's own fight the machines he shows are memories: only his plate */
    const want = (onStage || isDead) && s.phase !== 'outro' && s.phase !== 'nuke' && (t === 'draedon' || !s.mechs.draedon.alive);   /* a death or an exit has the whole screen */
    active[t] = want;
    if (want) shown.push(t);
  }
  const visList: TeamKey[] = [];
  for (const t of ALL_TEAMS) {
    const p = hud.plates[t];
    const target = active[t] ? 1 : 0;
    p.slide = reduced ? target : p.slide + (target - p.slide) * Math.min(1, dt * 11);
    if (Math.abs(target - p.slide) < 0.005) p.slide = target;
    if (p.slide > 0.01) visList.push(t);
    else p.root.visible = false;
  }

  /* a column in the top left corner: the middle of the top edge belongs to the machines' heads */
  const plateW = 272, plateH = 44, rowH = plateH + 6;
  /* 28px portraits from the sheets, one a frame, before their machines arrive */
  for (const t of ALL_TEAMS) {
    const p = hud.plates[t]; if (p.baked) continue;
    const baked = bakePortraitFromSheet(t); if (!baked) continue;
    p.portrait.texture = baked; p.portrait.width = 28; p.portrait.height = 28; p.baked = true; break;
  }

  for (let i = 0; i < visList.length; i++) {
    const t = visList[i];
    const p = hud.plates[t];
    const tm = s.teams[t];
    const dead = tm.dead;
    const ratio = tm.max > 0 ? Math.max(0, Math.min(1, tm.hp / tm.max)) : 0;
    const slotIdx = shown.indexOf(t);
    const row = slotIdx >= 0 ? 10 + slotIdx * rowH : p.y;
    if (!p.yInit || reduced) { p.y = row; p.yInit = true; }
    else p.y += (row - p.y) * Math.min(1, dt * 12);

    const px = Math.round(12 - (1 - p.slide) * (plateW + 20));
    const py = Math.round(p.y);
    p.root.visible = true;
    p.root.position.set(px, py);

    p.portrait.position.set(7, 8);
    p.portrait.tint = dead ? 0x414D5E : 0xFFFFFF;
    p.portrait.alpha = dead ? 0.45 : 1;

    /* Recent damage chase band */
    if (ratio < p.lastHp - 0.0005) {
      p.hitHold = 0.34;
      p.flashT = 0.14;
    } else if (ratio > p.chase) {
      p.chase = ratio;
    }
    p.lastHp = ratio;
    if (p.hitHold > 0) p.hitHold = Math.max(0, p.hitHold - dt);
    else if (p.chase > ratio) p.chase = reduced ? ratio : Math.max(ratio, p.chase - dt * 0.55);
    if (p.flashT > 0) p.flashT = Math.max(0, p.flashT - dt);

    const vuln = teamVulnerable(s, t);
    const armoured = !dead && !vuln;

    /* a limb behind it: solid enough to read. A machine's body: the plate steps aside, you are aiming there */
    const under = p.slide > 0.5 ? plateOverlapsWorld(st, s, px, py, plateW, plateH) : 0;
    const wantAlpha = under === 2 ? 0.35 : under ? 0.9 : 1;
    p.alpha = reduced ? wantAlpha : p.alpha + (wantAlpha - p.alpha) * Math.min(1, dt * 12);
    p.root.alpha = p.alpha;

    /* Frame + HP bar */
    drawPlateFrame(p.bg, 0, 0, plateW, plateH, dead, p.flashT > 0, armoured, TEAM_TONE[t]);

    const bx = 42, by = 26, bw = plateW - 50, bh = 10;
    p.bg.rect(bx - 1, by - 1, bw + 2, bh + 2).fill(BG3);
    p.bg.rect(bx, by, bw, bh).fill(BG0);

    if (!dead) {
      const chaseW = Math.round(bw * p.chase);
      const fillW = Math.round(bw * ratio);
      if (chaseW > fillW) p.bg.rect(bx + fillW, by, chaseW - fillW, bh).fill(BONE);
      if (fillW > 0) {
        const barCol = armoured ? ST3 : RAMP.red.mid;
        const hiCol = armoured ? ST4 : RAMP.red.hi;
        p.bg.rect(bx, by, fillW, bh).fill(barCol);
        p.bg.rect(bx, by, fillW, 2).fill(hiCol);
        p.bg.rect(bx, by + bh - 2, fillW, 2).fill(armoured ? ST2 : RAMP.red.dark);
      }
      /* Phase gate notches at 70% and 40% */
      const n70 = bx + Math.round(bw * 0.70);
      const n40 = bx + Math.round(bw * 0.40);
      p.bg.rect(n70 - 1, by - 2, 2, bh + 4).fill(BG0);
      p.bg.rect(n70 - 1, by - 3, 2, 3).rect(n70 - 1, by + bh, 2, 2).fill(ratio > 0.70 ? BONE : ST2);
      p.bg.rect(n40 - 1, by - 2, 2, bh + 4).fill(BG0);
      p.bg.rect(n40 - 1, by - 3, 2, 3).rect(n40 - 1, by + bh, 2, 2).fill(ratio > 0.40 ? BONE : ST2);
    } else {
      /* Empty darkened bar notches */
      p.bg.rect(bx + Math.round(bw * 0.70) - 1, by, 2, bh).fill(BG2);
      p.bg.rect(bx + Math.round(bw * 0.40) - 1, by, 2, bh).fill(BG2);
    }

    /* Cracks for dead plates */
    if (dead) {
      p.crack.visible = true;
      drawDeadCrack(p.crack, plateW, plateH);
    } else {
      p.crack.visible = false;
    }

    /* Name, armour glyph, percent (native 16px Pixelify grid for crisp digits) */
    const displayName = t === 'twins' ? 'ARTEMIS & APOLLO' : NAME[t];
    p.nameLbl.set(N, displayName, 16, dead ? DEAD_HEX : armoured ? STEEL_HEX : BONE_HEX);
    p.nameLbl.sp.position.set(42, 4);

    const pctStr = dead ? 'DEAD' : Math.ceil(ratio * 100) + '%';
    p.pctLbl.set(N, pctStr, 16, dead ? DEAD_HEX : armoured ? DIM_HEX : BONE_HEX);
    p.pctLbl.sp.position.set(plateW - 8, 4);

    p.armorSp.visible = armoured;
    if (armoured) {
      const pctW = p.pctLbl.sp.width || 38;
      p.armorSp.position.set(Math.round(plateW - 12 - pctW - 14), 6);
    }
  }
}

function spawnHeartBreak(hud: HudState, x: number, y: number): void {
  for (let i = 0; i < hud.heartBreaks.length; i++) {
    const b = hud.heartBreaks[i];
    if (!b.active) {
      b.active = true; b.t = 0; b.x0 = x; b.y0 = y;
      b.l.visible = true; b.r.visible = true; b.shards.visible = true;
      return;
    }
  }
  const b = hud.heartBreaks[0];
  b.active = true; b.t = 0; b.x0 = x; b.y0 = y;
  b.l.visible = true; b.r.visible = true; b.shards.visible = true;
}

function updateBottomStrip(
  hud: HudState, h: Host, st: Stage, s: Sim, dt: number, w: number, H: number, reduced: boolean
): { stripX: number; stripY: number; stripW: number; stripH: number; boxBot: number; boxTop: number; boxRight: number; boxLeft: number } {
  const N = h.NEU;
  const boxL = css(st, BOX.x - BOX.w / 2, BOX.y).x;
  const boxR = css(st, BOX.x + BOX.w / 2, BOX.y).x;
  const boxT = css(st, BOX.x, Math.min(BOX.y - BOX.h / 2, s.rect.AY)).y;
  const boxBot = css(st, BOX.x, Math.max(BOX.y + BOX.h / 2, s.rect.AY + s.rect.AH)).y;

  const availBelow = H - boxBot;
  const stripH = Math.min(56, Math.max(44, Math.floor(availBelow - 10)));
  const stripW = Math.max(580, Math.min(w - 24, 716));
  const stripX = Math.round((w - stripW) / 2);
  /* Always strictly below boxBot + 8 and inside the viewport bottom */
  const idealY = H - stripH - Math.min(18, Math.max(8, Math.round((availBelow - stripH) * 0.25)));
  const stripY = Math.round(Math.max(boxBot + 8, Math.min(H - stripH - 4, idealY)));

  hud.stripLayer.position.set(stripX, stripY);

  /* Advance kit gauge so chase values stay current even when C strip is closed */
  if (!s.kit.stripOpen && s.kit.stepGauge) s.kit.stepGauge(dt * 60);

  /* Track TP changes for chase band & signed gain/spend delta */
  const tp = Math.max(0, Math.min(1, s.kit.tp || 0));
  const evs: number[] = s.kit.drainTp ? s.kit.drainTp() : [];
  if (evs.length) {
    let sum = 0;
    for (let i = 0; i < evs.length; i++) sum += evs[i];
    if (Math.abs(sum) > 0.004) { hud.tpDeltaVal = sum; hud.tpDeltaT = 0.55; }
  } else if (Math.abs(tp - hud.prevTp) > 0.004) {
    hud.tpDeltaVal = tp - hud.prevTp;
    hud.tpDeltaT = 0.55;
  }
  hud.prevTp = tp;
  if (hud.tpDeltaT > 0) hud.tpDeltaT = Math.max(0, hud.tpDeltaT - dt);
  hud.tpChase = reduced ? tp : hud.tpChase + (tp - hud.tpChase) * Math.min(1, dt * 7);
  if (Math.abs(tp - hud.tpChase) < 0.002) hud.tpChase = tp;
  if (hud.hurtFlashT > 0) hud.hurtFlashT = Math.max(0, hud.hurtFlashT - dt);

  /* Bay widths scaled proportionally to stripW */
  const sc = stripW / 716;
  const b1 = Math.round(148 * sc); /* Hearts */
  const b2 = Math.round(220 * sc); /* TP bar */
  const b3 = Math.round(74 * sc);  /* Heal */
  const b4 = Math.round(86 * sc);  /* Dash pips */
  const b5 = stripW - b1 - b2 - b3 - b4; /* Rage & Adrenaline */
  const x1 = 0, x2 = b1, x3 = x2 + b2, x4 = x3 + b3, x5 = x4 + b4;

  /* Frame */
  const bg = hud.stripBg;
  bg.clear();
  const rimCol = hud.hurtFlashT > 0 ? RAMP.red.hi : BG5;
  bg.rect(2, 2, stripW, stripH).fill({ color: BG0, alpha: 0.92 });
  bg.rect(0, 0, stripW, stripH).fill({ color: BG1, alpha: 0.95 });
  bg.rect(0, 0, stripW, 2).rect(0, stripH - 2, stripW, 2).rect(0, 0, 2, stripH).rect(stripW - 2, 0, 2, stripH).fill(rimCol);
  bg.rect(2, 2, stripW - 4, 1).fill(BG4);
  bg.rect(2, stripH - 3, stripW - 4, 1).fill(BG0);
  /* Sharp bone corner brackets */
  bg.rect(0, 0, 8, 2).rect(0, 0, 2, 8).fill(BONE);
  bg.rect(stripW - 8, 0, 8, 2).rect(stripW - 2, 0, 2, 8).fill(BONE);
  bg.rect(0, stripH - 2, 8, 2).rect(0, stripH - 8, 2, 8).fill(BONE);
  bg.rect(stripW - 8, stripH - 2, 8, 2).rect(stripW - 2, stripH - 8, 2, 8).fill(BONE);
  /* Bay dividers */
  for (const dx of [x2, x3, x4, x5]) {
    bg.rect(dx, 6, 2, stripH - 12).fill(BG4);
    bg.rect(dx, 6, 2, 2).rect(dx, stripH - 8, 2, 2).fill(ST2);
  }

  const g = hud.stripBars;
  g.clear();

  /* ─── BAY 1: HEARTS ─── */
  const maxHp = Math.max(1, Math.min(12, s.maxHp));
  const hp = Math.max(0, Math.min(maxHp, s.hp));
  const heartStep = maxHp <= 6 ? 19 : Math.max(12, Math.floor((b1 - 22) / maxHp));
  const heartRowW = (maxHp - 1) * heartStep + 16;
  const hx0 = Math.round(x1 + (b1 - heartRowW) / 2);
  const hy0 = Math.round(stripH - 22);

  if (hud.prevHp >= 0 && hp < hud.prevHp) {
    for (let i = hp; i < Math.min(hud.prevHp, maxHp); i++) {
      spawnHeartBreak(hud, hx0 + i * heartStep + 8, hy0 + 7);
    }
  }
  hud.prevHp = hp;

  hud.hpLbl.set(N, `HP ${hp}/${maxHp}`, 16, hp <= 1 ? RAMP.red.hiHex : BONE_HEX);
  hud.hpLbl.sp.position.set(x1 + 10, 4);

  for (let i = 0; i < hud.heartSprites.length; i++) {
    const sp = hud.heartSprites[i];
    if (i < maxHp) {
      sp.visible = true;
      sp.texture = i < hp ? hud.texHeartFull : hud.texHeartEmpty;
      sp.position.set(hx0 + i * heartStep, hy0);
      sp.tint = (s.inv > 0 && i === hp - 1 && Math.floor(hud.pulseClock * 16) % 2 === 0) ? BONE : 0xFFFFFF;
    } else {
      sp.visible = false;
    }
  }

  /* Hold-Z charge slim hairline under hearts when charging */
  const chg = s.kit.charge || 0;
  if (chg > 0.02) {
    const cw = b1 - 20;
    g.rect(x1 + 10, stripH - 6, cw, 2).fill(BG3);
    g.rect(x1 + 10, stripH - 6, Math.round(cw * chg), 2).fill(chg >= 1 ? BONE : RAMP.cyan.mid);
  }

  /* Breaking heart animations */
  for (let i = 0; i < hud.heartBreaks.length; i++) {
    const b = hud.heartBreaks[i];
    if (!b.active) continue;
    b.t += dt;
    if (b.t >= 0.65 || (reduced && b.t >= 0.16)) {
      b.active = false; b.l.visible = false; b.r.visible = false; b.shards.visible = false;
      continue;
    }
    const u = b.t / 0.65;
    const split = reduced ? 3 : Math.round(2 + u * 10);
    const drop = reduced ? 0 : Math.round(u * u * 18 - u * 6);
    const alpha = u < 0.2 ? 1 : u < 0.5 ? 0.75 : u < 0.8 ? 0.4 : 0.2;
    b.l.position.set(b.x0 - 3 - split, b.y0 + drop);
    b.r.position.set(b.x0 + 3 + split, b.y0 + drop + 1);
    b.l.rotation = reduced ? 0 : -u * 0.45;
    b.r.rotation = reduced ? 0 : u * 0.5;
    b.l.alpha = alpha; b.r.alpha = alpha;
    b.l.tint = b.t < 0.10 ? BONE : 0xFFFFFF;
    b.r.tint = b.t < 0.10 ? BONE : 0xFFFFFF;
    b.shards.clear();
    if (!reduced) {
      const sd = Math.round(4 + u * 16);
      b.shards.rect(b.x0 - sd, b.y0 - Math.round(u * 10) + drop, 2, 2).fill({ color: 0xE23B55, alpha });
      b.shards.rect(b.x0 + sd, b.y0 - Math.round(u * 8) + drop, 2, 2).fill({ color: BONE, alpha });
      b.shards.rect(b.x0 - Math.round(sd * 0.5), b.y0 + Math.round(u * 6), 2, 2).fill({ color: 0xE23B55, alpha });
    }
  }

  /* ─── BAY 2: TP BAR WITH CHASE BAND, PERCENT & TWO SPELL COST MARKS ─── */
  const [c1, c2] = spellCosts(N);
  const tpX = x2 + 12, tpW = b2 - 24, tpY = 23, tpH = 12;
  const maxTp = tp >= 0.999;

  hud.tpLbl.set(N, 'TP', 16, maxTp ? RAMP.gold.hiHex : RAMP.gold.hex);
  hud.tpLbl.sp.position.set(tpX, 2);

  const pctText = maxTp ? 'MAX' : Math.floor(tp * 100) + '%';
  hud.tpPctLbl.set(N, pctText, 16, maxTp ? RAMP.gold.hiHex : BONE_HEX);
  hud.tpPctLbl.sp.position.set(tpX + tpW, 2);

  if (hud.tpDeltaT > 0) {
    const dv = Math.round(hud.tpDeltaVal * 100);
    const dStr = (dv >= 0 ? '+' : '') + dv + '%';
    hud.tpDeltaLbl.set(N, dStr, 16, dv >= 0 ? RAMP.green.hex : RAMP.red.hiHex);
    hud.tpDeltaLbl.sp.position.set(tpX + 28, 2);
  } else {
    hud.tpDeltaLbl.set(N, '', 16, BONE_HEX);
  }

  /* Bar well */
  g.rect(tpX - 2, tpY - 2, tpW + 4, tpH + 4).fill(BG4);
  g.rect(tpX, tpY, tpW, tpH).fill(BG0);

  const fillW = Math.round(tpW * tp);
  const chaseW = Math.round(tpW * hud.tpChase);
  if (chaseW > fillW) {
    /* Spend chase band (crimson trail) */
    g.rect(tpX + fillW, tpY, chaseW - fillW, tpH).fill(RAMP.red.mid);
  } else if (fillW > chaseW) {
    /* Gain chase band (bone overshoot) */
    g.rect(tpX + chaseW, tpY, fillW - chaseW, tpH).fill(BONE);
  }
  const solidW = Math.min(fillW, chaseW);
  if (solidW > 0) {
    g.rect(tpX, tpY, solidW, tpH).fill(maxTp ? RAMP.gold.mid : RAMP.orange.mid);
    g.rect(tpX, tpY, solidW, 2).fill(maxTp ? RAMP.gold.hi : RAMP.orange.hi);
    g.rect(tpX, tpY + tpH - 2, solidW, 2).fill(maxTp ? RAMP.gold.dark : RAMP.orange.dark);
  }
  /* Subtle vertical segment slits every 25% */
  for (let q = 1; q <= 3; q++) {
    const qx = tpX + Math.round(tpW * q * 0.25);
    g.rect(qx, tpY + tpH - 4, 1, 4).fill(BG0);
  }
  /* Spell 1 & Spell 2 cost marks: sharp cut + top & bottom pointer ticks */
  const costs = [c1, c2];
  for (let i = 0; i < costs.length; i++) {
    const c = costs[i];
    if (c <= 0 || c >= 1) continue;
    const mx = tpX + Math.round(tpW * c);
    const canAfford = tp + 0.0001 >= c;
    g.rect(mx - 1, tpY, 2, tpH).fill(BG0);
    g.rect(mx - 1, tpY - 3, 2, 4).rect(mx - 1, tpY + tpH, 2, 2).fill(canAfford ? RAMP.gold.hi : ST4);
    g.rect(mx - 2, tpY - 4, 4, 2).fill(canAfford ? BONE : ST3);
  }
  const canCast = tp + 0.0001 >= Math.min(c1, c2);
  const cKey = keyLabel(N, 'c', 'C');
  /* Crisp pixel keycap centered cleanly around its own letter + SPELLS label */
  const ckW = Math.max(15, cKey.length * 8 + 7);
  hud.tpKeyLbl.set(N, 'SPELLS', 12, canCast ? BONE_HEX : STEEL_HEX);
  const totalTpKW = ckW + 5 + (hud.tpKeyLbl.sp.width || 42);
  const ckX = Math.round(tpX + (tpW - totalTpKW) / 2);
  g.rect(ckX, 39, ckW, 13).fill(canCast ? BG3 : BG0);
  g.rect(ckX, 39, ckW, 1).rect(ckX, 51, ckW, 1).rect(ckX, 39, 1, 13).rect(ckX + ckW - 1, 39, 1, 13).fill(canCast ? BONE : ST2);
  hud.tpKeyChar.set(N, cKey, 12, canCast ? BONE_HEX : STEEL_HEX);
  hud.tpKeyChar.sp.position.set(ckX + Math.round(ckW / 2), 38);
  hud.tpKeyLbl.sp.position.set(ckX + ckW + 5, 38);

  /* ─── BAY 3: HEAL WITH COOLDOWN ─── */
  const cds = s.kit.cooldowns ? s.kit.cooldowns() : { melee: 0, ranged: 0, heal: 0 };
  const healCd = Math.max(0, Math.min(1, cds.heal || 0));
  const noHeal = !!s.opts.noHeal;
  const healReady = !noHeal && healCd <= 0 && hp < maxHp;
  const healFull = !noHeal && healCd <= 0 && hp >= maxHp;
  const hCx = Math.round(x3 + b3 / 2);

  /* Square slot frame for heal icon */
  const hBx = hCx - 11, hBy = 6;
  g.rect(hBx - 2, hBy - 2, 26, 22).fill(healReady ? RAMP.green.mid : BG4);
  g.rect(hBx, hBy, 22, 18).fill(BG0);
  hud.healIcon.texture = (healReady || healFull) ? hud.texHealOn : hud.texHealOff;
  hud.healIcon.alpha = noHeal ? 0.35 : healReady ? 1 : healFull ? 0.78 : 0.6;
  hud.healIcon.position.set(hCx - 7, hBy + 1);

  /* Cooldown recharge veil / progress bar */
  const barW3 = b3 - 18, barX3 = x3 + 9, barY3 = 30;
  g.rect(barX3, barY3, barW3, 4).fill(BG0);
  if (!noHeal) {
    const readyFrac = 1 - healCd;
    const fw3 = Math.round(barW3 * readyFrac);
    if (fw3 > 0) g.rect(barX3, barY3, fw3, 4).fill(healReady ? RAMP.green.mid : healFull ? RAMP.green.dark : ST3);
    if (healCd > 0) {
      const veilH = Math.round(18 * healCd);
      g.rect(hBx, hBy, 22, veilH).fill({ color: BG0, alpha: 0.65 });
    }
  }
  const healTxt = noHeal ? 'OFF' : healReady ? `${cKey} HEAL` : healFull ? 'HEAL' : Math.round((1 - healCd) * 100) + '%';
  hud.healLbl.set(N, healTxt, 12, healReady ? RAMP.green.hiHex : healFull ? STEEL_HEX : DIM_HEX);
  hud.healLbl.sp.position.set(hCx, 37);

  /* ─── BAY 4: DASH PIPS ─── */
  const F = s.F;
  const dashMax = F.dashCdMax || s.dm.BOSS_DASH_CD || 0.8;
  const dashFrac = F.dashCd > 0 ? Math.max(0, Math.min(1, 1 - F.dashCd / dashMax)) : 1;
  const dashReady = F.dashCd <= 0;
  const dashActive = F.dashI > 0;
  const dCx = Math.round(x4 + b4 / 2);

  hud.dashIcon.texture = dashReady || dashActive ? hud.texDashOn : hud.texDashOff;
  hud.dashIcon.tint = dashActive ? BONE : 0xFFFFFF;
  hud.dashIcon.position.set(dCx - 9, 5);

  /* 4 crisp rectangular dash pips */
  const pips = 4, pipW = 12, pipH = 8, pipGap = 3;
  const pipsW = pips * pipW + (pips - 1) * pipGap;
  const pipX0 = Math.round(dCx - pipsW / 2);
  const pipY0 = 23;
  const litPips = dashReady ? pips : Math.floor(dashFrac * pips);
  for (let i = 0; i < pips; i++) {
    const px = pipX0 + i * (pipW + pipGap);
    const on = i < litPips;
    g.rect(px - 1, pipY0 - 1, pipW + 2, pipH + 2).fill(dashReady ? RAMP.cyan.dark : BG4);
    g.rect(px, pipY0, pipW, pipH).fill(dashActive ? BONE : on ? (dashReady ? RAMP.cyan.mid : RAMP.cyan.dark) : BG0);
    if (on && !dashActive) g.rect(px, pipY0, pipW, 2).fill(dashReady ? RAMP.cyan.hi : RAMP.cyan.mid);
  }
  const xKey = keyLabel(N, 'x', 'X');
  const dkW = Math.max(15, xKey.length * 8 + 7);
  hud.dashLbl.set(N, 'DASH', 12, dashActive ? BONE_HEX : dashReady ? RAMP.cyan.hiHex : STEEL_HEX);
  const totalDashKW = dkW + 5 + (hud.dashLbl.sp.width || 30);
  const dkX = Math.round(dCx - totalDashKW / 2);
  g.rect(dkX, 39, dkW, 13).fill(dashReady ? BG3 : BG0);
  g.rect(dkX, 39, dkW, 1).rect(dkX, 51, dkW, 1).rect(dkX, 39, 1, 13).rect(dkX + dkW - 1, 39, 1, 13).fill(dashReady ? RAMP.cyan.hi : ST2);
  hud.dashKeyChar.set(N, xKey, 12, dashActive ? BONE_HEX : dashReady ? RAMP.cyan.hiHex : STEEL_HEX);
  hud.dashKeyChar.sp.position.set(dkX + Math.round(dkW / 2), 38);
  hud.dashLbl.sp.position.set(dkX + dkW + 5, 38);

  /* ─── BAY 5: RAGE & ADRENALINE SLIM METERS ─── */
  const rageVal = F.rageT > 0 ? Math.max(0, Math.min(1, F.rageT / 8)) : Math.max(0, Math.min(1, F.rage || 0));
  const rageFull = F.rage >= 0.999 || F.rageT > 0;
  const adrenVal = F.adrenT > 0 ? Math.max(0, Math.min(1, F.adrenT / 5)) : Math.max(0, Math.min(1, F.adren || 0));
  const adrenFull = F.adren >= 0.999 || F.adrenT > 0;
  const blink = reduced ? true : (Math.floor(hud.pulseClock * 5) % 2 === 0);

  const mX = x5 + 26;
  const mRightPad = 34;
  const mW = Math.max(48, b5 - 26 - mRightPad);

  /* Rage row (top) */
  const ry = 10;
  hud.rageIcon.texture = rageFull ? hud.texRageOn : hud.texRageOff;
  hud.rageIcon.position.set(x5 + 8, ry - 2);
  g.rect(mX - 1, ry - 1, mW + 2, 10).fill(rageFull ? (blink ? RAMP.red.hi : RAMP.red.mid) : BG4);
  g.rect(mX, ry, mW, 8).fill(BG0);
  const rFw = Math.round(mW * rageVal);
  if (rFw > 0) {
    g.rect(mX, ry, rFw, 8).fill(F.rageT > 0 ? RAMP.gold.mid : RAMP.red.mid);
    g.rect(mX, ry, rFw, 2).fill(F.rageT > 0 ? RAMP.gold.hi : RAMP.red.hi);
  }
  const rkX = x5 + b5 - 28;
  g.rect(rkX, ry - 2, 20, 13).fill(F.rageT > 0 ? RAMP.gold.dark : rageFull ? RAMP.red.dark : BG0);
  g.rect(rkX, ry - 2, 20, 1).rect(rkX, ry + 10, 20, 1).rect(rkX, ry - 2, 1, 13).rect(rkX + 19, ry - 2, 1, 13)
   .fill(F.rageT > 0 ? RAMP.gold.hi : rageFull ? (blink ? BONE : RAMP.red.hi) : ST2);
  const rageKey = F.rageT > 0 ? '2X' : 'R';
  hud.rageLbl.set(N, rageKey, 12, F.rageT > 0 ? RAMP.gold.hiHex : rageFull ? BONE_HEX : STEEL_HEX);
  hud.rageLbl.sp.anchor.set(0.5, 0);
  hud.rageLbl.sp.position.set(rkX + 10, ry - 3);

  /* Adrenaline row (bottom) */
  const ay = 34;
  hud.adrenIcon.texture = adrenFull ? hud.texAdrenOn : hud.texAdrenOff;
  hud.adrenIcon.position.set(x5 + 8, ay - 2);
  g.rect(mX - 1, ay - 1, mW + 2, 10).fill(adrenFull ? (blink ? RAMP.green.hi : RAMP.green.mid) : BG4);
  g.rect(mX, ay, mW, 8).fill(BG0);
  const aFw = Math.round(mW * adrenVal);
  if (aFw > 0) {
    g.rect(mX, ay, aFw, 8).fill(F.adrenT > 0 ? RAMP.green.hi : RAMP.green.mid);
    g.rect(mX, ay, aFw, 2).fill(F.adrenT > 0 ? BONE : RAMP.green.hi);
  }
  g.rect(rkX, ay - 2, 20, 13).fill(F.adrenT > 0 ? RAMP.green.dark : adrenFull ? RAMP.green.deep : BG0);
  g.rect(rkX, ay - 2, 20, 1).rect(rkX, ay + 10, 20, 1).rect(rkX, ay - 2, 1, 13).rect(rkX + 19, ay - 2, 1, 13)
   .fill(F.adrenT > 0 ? BONE : adrenFull ? (blink ? BONE : RAMP.green.hi) : ST2);
  const adrenKey = F.adrenT > 0 ? '2X' : 'A';
  hud.adrenLbl.set(N, adrenKey, 12, F.adrenT > 0 ? BONE_HEX : adrenFull ? BONE_HEX : STEEL_HEX);
  hud.adrenLbl.sp.anchor.set(0.5, 0);
  hud.adrenLbl.sp.position.set(rkX + 10, ay - 3);

  /* Keep shieldIcon tucked away unless needed */
  hud.shieldIcon.visible = false;

  return { stripX, stripY, stripW, stripH, boxBot, boxTop: boxT, boxRight: boxR, boxLeft: boxL };
}

function updateCStrip(
  hud: HudState, s: Sim, dt: number, w: number,
  lay: { stripY: number; boxRight: number; boxLeft: number }
): void {
  if (s.kit.stripOpen) hud.cStripActiveT = 0.25;
  else if (hud.cStripActiveT > 0) hud.cStripActiveT = Math.max(0, hud.cStripActiveT - dt);

  if (hud.cStripActiveT <= 0) {
    if (hud.cStripLayer.visible) {
      for (const c of hud.cStripLayer.removeChildren()) c.destroy({ children: true, context: true } as any);
      hud.cStripLayer.visible = false;
    }
    return;
  }

  for (const c of hud.cStripLayer.removeChildren()) c.destroy({ children: true, context: true } as any);
  hud.cStripLayer.visible = true;

  /* Dock the C strip ABOVE the bottom strip and OUTSIDE the fight box (to the right of the box,
     never overlapping the box). Temporarily present a local virtual box to kit.drawStripPixi
     so it lays out cleanly at full crispness, then restore s.rect immediately. */
  const rightSpace = w - lay.boxRight - 16;
  const virtualW = 512; /* lets kit.drawStripPixi use its native bw = 464 so footer text never collides */
  const virtualH = 310;
  const saved = { AX: s.rect.AX, AY: s.rect.AY, AW: s.rect.AW, AH: s.rect.AH };
  try {
    s.rect.AX = 0; s.rect.AY = 0; s.rect.AW = virtualW; s.rect.AH = virtualH;
    s.kit.drawStripPixi(hud.cStripLayer);
  } finally {
    s.rect.AX = saved.AX; s.rect.AY = saved.AY; s.rect.AW = saved.AW; s.rect.AH = saved.AH;
  }

  /* Remove the full-box dark backdrop Graphics (child 0) so the chamfered strip floats cleanly beside the box */
  if (hud.cStripLayer.children.length > 1) hud.cStripLayer.children[0].visible = false;

  const panelW = 464;
  const scale = rightSpace >= panelW + 12 ? 1 : Math.max(0.62, Math.min(1, (rightSpace - 10) / panelW));
  const scaledW = panelW * scale;
  const panelTopInLocal = 40;
  const panelBottomInLocal = 292;
  const scaledH = (panelBottomInLocal - panelTopInLocal + 14) * scale;

  let targetX = Math.round(lay.boxRight + Math.max(10, (rightSpace - scaledW) / 2));
  if (targetX + scaledW > w - 8) targetX = Math.round(w - scaledW - 8);
  /* Ensure bottom of panel sits strictly above the bottom strip */
  const targetY = Math.round(Math.max(66, lay.stripY - 12 - scaledH));

  hud.cStripLayer.scale.set(scale);
  hud.cStripLayer.position.set(Math.round(targetX - 24 * scale), Math.round(targetY - panelTopInLocal * scale));
}

function updateCue(hud: HudState, st: Stage, s: Sim, dt: number, w: number, H: number, reduced: boolean): void {
  if (hud.cueT <= 0 || !hud.cueKind) {
    hud.cueLayer.visible = false;
    return;
  }
  hud.cueT = Math.max(0, hud.cueT - dt);
  if (hud.cueT <= 0) { hud.cueLayer.visible = false; return; }

  hud.cueLayer.visible = true;
  const age = hud.cueDur - hud.cueT;
  const rem = hud.cueT;
  const soul = css(st, s.F.x, s.F.y);
  const ramp = RAMP[hud.cueTone];

  /* Place beside the soul; flip left if near right edge */
  const onLeft = soul.x > w - 84;
  let cx = Math.round(soul.x + (onLeft ? -30 : 30));
  let cy = Math.round(soul.y - 24);
  cx = Math.max(24, Math.min(w - 24, cx));
  cy = Math.max(66, Math.min(H - 80, cy));

  /* Crisp directional verb nudge without blur */
  let nx = 0, ny = 0;
  if (!reduced) {
    const ph = Math.floor(age * 10) % 2;
    if (hud.cueKind === 'move' || hud.cueKind === 'dash') nx = ph ? 2 : 0;
    else if (hud.cueKind === 'strike' || hud.cueKind === 'bat') { nx = ph ? 1 : -1; ny = ph ? -1 : 1; }
    else if (hud.cueKind === 'weave') ny = ph ? -2 : 2;
  }

  /* Stepped alpha on exit (last 0.18 s) */
  const alpha = rem > 0.18 ? 1 : rem > 0.11 ? 0.65 : rem > 0.05 ? 0.35 : 0.15;
  hud.cueLayer.position.set(cx + nx, cy + ny);
  hud.cueLayer.alpha = alpha;

  /* Crisp dark backing plate + sharp corner brackets so 24px glyph reads in <200ms over any hazard */
  const g = hud.cueBg;
  g.clear();
  const pop = !reduced && age < 0.08 ? 3 : 0;
  const r = 15 + pop;
  g.rect(-r, -r, r * 2, r * 2).fill({ color: BG0, alpha: 0.88 });
  /* 4 corner brackets in the attack's tone */
  g.rect(-r, -r, 6, 2).rect(-r, -r, 2, 6).fill(ramp.hi);
  g.rect(r - 6, -r, 6, 2).rect(r - 2, -r, 2, 6).fill(ramp.hi);
  g.rect(-r, r - 2, 6, 2).rect(-r, r - 6, 2, 6).fill(ramp.mid);
  g.rect(r - 6, r - 2, 6, 2).rect(r - 2, r - 6, 2, 6).fill(ramp.mid);

  hud.cueSp.position.set(0, 0);
}

function updateSay(
  hud: HudState, N: any, dt: number, w: number,
  lay: { stripY: number; boxBot: number }, reduced: boolean
): void {
  if (hud.sayT <= 0 || !hud.sayText) {
    hud.sayLayer.visible = false;
    hud.sayLbl.set(N, '', 16, BONE_HEX);
    return;
  }
  hud.sayT = Math.max(0, hud.sayT - dt);
  if (hud.sayT <= 0) { hud.sayLayer.visible = false; hud.sayLbl.set(N, '', 16, BONE_HEX); return; }

  hud.sayLayer.visible = true;
  const age = hud.sayDur - hud.sayT;
  const chars = reduced ? hud.sayText.length : Math.min(hud.sayText.length, Math.max(1, Math.floor(age * 46) + 1));
  if (chars !== hud.sayChars) {
    hud.sayChars = chars;
    hud.sayLbl.set(N, hud.sayText.slice(0, chars), 16, BONE_HEX, '#05060B', 2);
  }

  const textW = Math.max(hud.sayLbl.sp.width || 0, 80);
  const padX = 24;
  const boxW = Math.min(w - 48, Math.round(textW + padX + 20));
  const boxH = 26;
  const sy = Math.round(Math.max(lay.boxBot + 2, lay.stripY - boxH - 6));
  const sx = Math.round((w - boxW) / 2);

  const alpha = hud.sayT < 0.2 ? (hud.sayT < 0.1 ? 0.35 : 0.7) : 1;
  hud.sayLayer.alpha = alpha;
  hud.sayLayer.position.set(sx, sy);

  const g = hud.sayBg;
  g.clear();
  g.rect(0, 0, boxW, boxH).fill({ color: BG0, alpha: 0.90 });
  g.rect(0, 0, boxW, 1).rect(0, boxH - 1, boxW, 1).fill(BG5);
  /* Draedon cyan speaker pip */
  g.rect(8, 9, 6, 8).fill(RAMP.cyan.mid);
  g.rect(8, 9, 6, 2).fill(RAMP.cyan.hi);

  hud.sayLbl.sp.position.set(22, Math.round(boxH / 2));
}

function updateTitle(hud: HudState, N: any, dt: number, w: number, lay: { stripY: number; boxBot: number }, reduced: boolean): void {
  if (hud.titleT <= 0 || !hud.titleText) {
    hud.titleLayer.visible = false;
    hud.titleLbl.set(N, '', 32, BONE_HEX);
    return;
  }
  hud.titleT = Math.max(0, hud.titleT - dt);
  if (hud.titleT <= 0) { hud.titleLayer.visible = false; hud.titleLbl.set(N, '', 32, BONE_HEX); return; }

  hud.titleLayer.visible = true;
  const age = hud.titleDur - hud.titleT;
  const rem = hud.titleT;
  const ramp = RAMP[hud.titleTone];

  /* Stamp letters in briskly over first 0.32 s */
  const nChars = reduced ? hud.titleText.length : Math.min(hud.titleText.length, Math.max(1, Math.floor((age / 0.32) * hud.titleText.length) + 1));
  const shown = hud.titleText.slice(0, nChars);
  hud.titleLbl.set(N, shown, 32, BONE_HEX, '#05060B', 4, true);

  const cx = Math.round(w / 2);
  /* under the box, over the subtitle: the only place where no machine stands */
  const cy = Math.round(Math.min(lay.boxBot + 28, lay.stripY - 58));
  const alpha = rem < 0.22 ? (rem < 0.11 ? 0.35 : 0.7) : 1;
  hud.titleLayer.position.set(cx, cy);
  hud.titleLayer.alpha = alpha;

  const fullRuleW = Math.min(w - 96, Math.max(260, Math.round((hud.titleLbl.sp.width || 240) + 72)));
  const ruleFrac = reduced ? 1 : Math.min(1, age / 0.22);
  const rw = Math.round(fullRuleW * ruleFrac);
  const half = Math.round(rw / 2);

  const g = hud.titleBg;
  g.clear();
  /* Tight dark scrim band */
  g.rect(-half - 16, -24, rw + 32, 48).fill({ color: BG0, alpha: 0.76 });
  /* One thin rule under the stamped letters with sharp end caps */
  g.rect(-half, 22, rw, 2).fill(ramp.mid);
  if (rw > 12) {
    g.rect(-half, 20, 4, 6).rect(half - 4, 20, 4, 6).fill(BONE);
  }
  hud.titleLbl.sp.position.set(0, -2);
}

function updateDeath(hud: HudState, h: Host, st: Stage, s: Sim, dt: number, w: number, H: number, reduced: boolean): void {
  if (h.mode !== 'dead') {
    hud.deathT = 0;
    hud.deathLayer.visible = false;
    const hideEnd = !!(h.end && h.end.mode !== 'fight');   /* from the countdown on, the screen is his scene */
    hud.stripLayer.visible = !hideEnd;
    hud.platesLayer.visible = !hideEnd;
    return;
  }

  if (hud.deathT === 0) {
    const soul = css(st, s.F.x, s.F.y);
    hud.deathOriginX = Math.round(soul.x);
    hud.deathOriginY = Math.round(soul.y);
    hud.deathLine = DEATH_LINES[(s.act + h.tries) % DEATH_LINES.length];
    for (let i = 0; i < hud.deathShards.length; i++) {
      hud.deathShards[i].x = hud.deathOriginX;
      hud.deathShards[i].y = hud.deathOriginY;
    }
  }
  hud.deathT = Math.min(1.9, hud.deathT + dt);
  hud.deathLayer.visible = true;
  /* Once the veil closes, drop the fight plates & bottom strip so the retry bar sits on pure void */
  const hideFightHud = hud.deathT >= 0.28;
  hud.stripLayer.visible = !hideFightHud;
  hud.platesLayer.visible = !hideFightHud;

  const t = hud.deathT;
  const N = h.NEU;

  /* Dark near-black violet veil ramps in fast */
  const veilA = reduced ? 0.88 : Math.min(0.88, (t / 0.28) * 0.88);
  hud.deathVeil.clear();
  hud.deathVeil.rect(0, 0, w, H).fill({ color: BG0, alpha: veilA });

  /* Soul shatter stays clearly visible throughout the entire 1.9 s */
  const ox = hud.deathOriginX, oy = hud.deathOriginY;
  const gS = hud.deathShardsG;
  gS.clear();
  if (t < 0.22) {
    const sp = Math.round((t / 0.22) * 5);
    hud.deathHalfL.visible = true; hud.deathHalfR.visible = true;
    hud.deathHalfL.position.set(ox - 3 - sp, oy);
    hud.deathHalfR.position.set(ox + 3 + sp, oy);
    hud.deathHalfL.tint = t < 0.08 ? BONE : 0xFFFFFF;
    hud.deathHalfR.tint = t < 0.08 ? BONE : 0xFFFFFF;
    /* Crack line flash */
    gS.rect(ox - 1, oy - 10, 2, 20).fill(BONE);
  } else {
    hud.deathHalfL.visible = false; hud.deathHalfR.visible = false;
    const bt = t - 0.22;
    /* Burst shards with damped gravity so every shard stays visible on screen */
    for (let i = 0; i < hud.deathShards.length; i++) {
      const sh = hud.deathShards[i];
      const damp = reduced ? 0.25 : 1 - Math.exp(-bt * 2.8);
      const sx = Math.round(ox + sh.vx * damp * 0.65);
      const sy = Math.round(oy + sh.vy * damp * 0.55 + Math.min(48, bt * bt * 26));
      const sz = sh.sz;
      /* Dark rim + bright crimson/bone core so shatter never disappears */
      gS.rect(sx - 1, sy - 1, sz + 2, sz + 2).fill(BG0);
      gS.rect(sx, sy, sz, sz).fill(sh.bone ? BONE : 0xE23B55);
      if (sz >= 6) gS.rect(sx + 1, sy + 1, 2, 2).fill(BONE);
    }
    /* Faint residual cross mark where the soul broke */
    gS.rect(ox - 6, oy - 1, 12, 2).rect(ox - 1, oy - 6, 2, 12).fill({ color: BG5, alpha: 0.7 });
  }

  /* Act number + dry line from Draedon, cleanly positioned away from the shatter */
  const cx = Math.round(w / 2);
  const textY = oy > H * 0.48 ? Math.round(H * 0.26) : Math.round(H * 0.62);
  const textShow = t >= 0.26;
  const gR = hud.deathRule;
  gR.clear();

  if (textShow) {
    const actStr = `ACT ${Math.max(1, s.act)}  //  SIGNAL LOST`;
    hud.deathActLbl.set(N, actStr, 24, BONE_HEX, '#05060B', 3, true);
    hud.deathActLbl.sp.position.set(cx, textY - 18);

    const ruleW = Math.min(w - 96, 420);
    const rw = reduced ? ruleW : Math.round(ruleW * Math.min(1, (t - 0.26) / 0.24));
    gR.rect(cx - Math.round(rw / 2), textY + 4, rw, 2).fill(BG5);
    if (rw > 16) gR.rect(cx - 3, textY + 2, 6, 6).fill(BONE);

    const lineAge = Math.max(0, t - 0.36);
    const nC = reduced ? hud.deathLine.length : Math.min(hud.deathLine.length, Math.max(1, Math.floor(lineAge * 52) + 1));
    hud.deathLineLbl.set(N, hud.deathLine.slice(0, nC), 16, STEEL_HEX, '#05060B', 2);
    hud.deathLineLbl.sp.position.set(cx, textY + 26);

    /* Retry progress bar in bottom band */
    const retryFrac = Math.max(0, Math.min(1, (t - 0.35) / 1.55));
    const rbW = 180, rbX = cx - 90, rbY = Math.round(H - 54);
    gR.rect(rbX - 1, rbY - 1, rbW + 2, 6).fill(BG4);
    gR.rect(rbX, rbY, rbW, 4).fill(BG1);
    const fw = Math.round(rbW * retryFrac);
    if (fw > 0) gR.rect(rbX, rbY, fw, 4).fill(BONE);
    hud.deathRetryLbl.set(N, `RE-INITIALIZING ACT ${Math.max(1, s.act)}`, 12, DIM_HEX);
    hud.deathRetryLbl.sp.position.set(cx, rbY - 12);
  } else {
    hud.deathActLbl.set(N, '', 24, BONE_HEX);
    hud.deathLineLbl.set(N, '', 16, STEEL_HEX);
    hud.deathRetryLbl.set(N, '', 12, DIM_HEX);
  }
}

export function paintHud(h: Host, st: Stage, s: Sim, dt: number): void {
  const hud = hudMap.get(st) || createHud(st);
  hideSelectLayers(st);
  hud.root.visible = true;

  /* Reset per-run state when a fresh Sim starts (retry or new fight) */
  if (hud.simRef !== s) {
    hud.simRef = s;
    hud.prevHp = s.hp;
    hud.prevTp = s.kit.tp || 0;
    hud.tpChase = hud.prevTp;
    hud.tpDeltaT = 0;
    hud.cueT = 0;
    hud.cueKind = null;
    hud.lastCur = null;
    hud.sayT = 0;
    hud.titleT = 0;
    hud.deathT = 0;
    hud.cStripActiveT = 0;
    for (const t of ALL_TEAMS) {
      const p = hud.plates[t];
      const tm = s.teams[t];
      const r = tm.max > 0 ? tm.hp / tm.max : 0;
      p.chase = r; p.lastHp = r; p.hitHold = 0; p.flashT = 0; p.yInit = false;
    }
  }

  const safeDt = Math.max(0, Math.min(0.1, dt));
  hud.pulseClock += safeDt;
  const reduced = !!(h.NEU?.juice?.reduced || document.documentElement.classList.contains('rm'));
  const { w, h: H } = fitUi(st, hud.root);

  /* Read events from stage.ev (populated before stage.draw clears s.ev) and s.ev if still present */
  const sawCueA = consumeEvents(hud, st.ev);
  const sawCueB = consumeEvents(hud, s.ev);
  if (!sawCueA && !sawCueB && s.cur && s.cur !== hud.lastCur) {
    triggerCue(hud, s.cur.cue, s.cur.tone, 0.8);
  }
  hud.lastCur = s.cur;

  /* Update all HUD bands */
  updatePlates(hud, h, st, s, safeDt, w, reduced);
  const lay = updateBottomStrip(hud, h, st, s, safeDt, w, H, reduced);
  updateCStrip(hud, s, safeDt, w, lay);
  updateCue(hud, st, s, safeDt, w, H, reduced);
  updateSay(hud, h.NEU, safeDt, w, lay, reduced);
  updateTitle(hud, h.NEU, safeDt, w, lay, reduced);
  updateDeath(hud, h, st, s, safeDt, w, H, reduced);

  /* Screen-reader status mirror (only writes DOM on change) */
  const srHud = `Act ${s.act}, HP ${s.hp}/${s.maxHp}, TP ${Math.floor((s.kit.tp || 0) * 100)}%`;
  if (srHud !== hud.lastSrHud) {
    hud.lastSrHud = srHud;
    const hudEl = document.getElementById('exoHud');
    if (hudEl) hudEl.textContent = srHud;
  }
}
