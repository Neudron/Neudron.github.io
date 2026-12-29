/* Him and the table, 640x360. Draws what the Stage says; no game rules here.
   `now` is in ms; all timings are 60 Hz frames. Add `view` to your root, call draw() every frame before rendering. */
import { Container, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import type { Stage } from '../types';
import { BASE, hash, sheets, type Sheets } from './atlas';
import { LAMPS, lightPass, type LightPass } from './light';

export interface Ware { id: string; price: number | null }
export interface Motion { reduced(): boolean; calmFlash(): boolean }
export interface ArtOptions {
  base?: string;
  motion?: Motion;
  /** 16 px icon of a thing with no 26 px art (your own things, in the sell row) */
  icon?: (id: string) => HTMLCanvasElement | null;
}
export interface MageArt {
  readonly view: Container;
  /** above the lit scene: cards and anything else of yours */
  readonly top: Container;
  readonly ready: Promise<void>;
  draw(stage: Stage, now: number): void;
  /** things on the cloth; null clears them (the duel). More than eleven scroll with the cursor */
  shop(items: readonly Ware[] | null, cursor: number): void;
  /** thing i slides to you and coins go back (buy), or the other way (sell): 14 f */
  slide(i: number, dir: 'buy' | 'sell'): void;
  /** index of the thing at scene px, or -1 */
  hit(x: number, y: number): number;
  /** candles standing in the middle: up to 12 are drawn, more show as 12 and a number; null for no dish */
  stake(n: number | null): void;
  /** 0..1: the scene opens from its own candles outward */
  reveal(p: number): void;
  destroy(): void;
}

const W = 640, H = 360, SLOTS = 11, GAP = 42, WARE_Y = 275, STAKE = 12;
/* the stake past the first three: the dish's two ends, then the cloth in front of it (his hands are behind). Back to front, in the order they are set down */
const MORE = [[296, 265], [344, 265], [314, 281], [327, 281], [301, 282], [340, 282], [320, 284], [308, 285], [333, 285]];
const HIS = 18, MINE = 16, STRANDS = 8, PUFFS = 16, COINS = 3;
const UPPER = ['cloakL', 'cloakR', 'hood', 'beard', 'beardTip', 'hat'];
/* frame names made once: draw() builds no strings */
const FLAME = ['flame0', 'flame1', 'flame2'], EYE = ['eye0', 'eye1', 'eye2'], DIGIT = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'];
const STILL: Motion = { reduced: () => false, calmFlash: () => false };

/** an albedo sprite and its normal twin, moved as one */
class Piece {
  readonly a = new Sprite(Texture.EMPTY);
  readonly n = new Sprite(Texture.EMPTY);
  private name = '';
  private ox = 0;
  private oy = 0;
  private readonly s: Sheets;
  constructor(s: Sheets, albedo: Container, normal: Container, name?: string) {
    this.s = s;
    albedo.addChild(this.a); normal.addChild(this.n);
    if (name) { this.frame(name); this.at(this.ox, this.oy); } else this.show(false);
  }
  frame(name: string): void {
    if (name === this.name) return;
    this.name = name;
    const f = this.s.data.frames[name];
    this.a.texture = this.s.albedo(name); this.n.texture = this.s.normal(name);
    this.ox = f[4]; this.oy = f[5];
  }
  /** at the frame's own place, plus dx, dy */
  home(dx = 0, dy = 0): void { this.at(this.ox + dx, this.oy + dy); }
  /** the frame's offset from x, y (small things) */
  put(x: number, y: number): void { this.at(x + this.ox, y + this.oy); }
  at(x: number, y: number): void { this.a.position.set(x, y); this.n.position.set(x, y); this.show(true); }
  show(v: boolean): void { this.a.visible = v; this.n.visible = v; }
  alpha(v: number): void { this.a.alpha = v; this.n.alpha = v; }
}

export function createArt(renderer: Renderer, opts: ArtOptions = {}): MageArt {
  const motion = opts.motion || STILL, base = opts.base ?? BASE;
  const view = new Container(), top = new Container(), fx = new Container();
  const albedo = new Container(), normal = new Container();
  const rt = () => RenderTexture.create({ width: W, height: H, scaleMode: 'nearest' });
  const rtA = rt(), rtN = rt(), lit = rt();
  /* the three passes, made once: draw() builds nothing */
  const passA = { container: albedo, target: rtA, clear: true, clearColor: [0, 0, 0, 1] as [number, number, number, number] };
  const passN = { container: normal, target: rtN, clear: true, clearColor: [0.5, 0.5, 0, 1] as [number, number, number, number] };
  let passL: { container: Container; target: RenderTexture; clear: boolean } | null = null;
  const screen = new Sprite(lit);
  view.addChild(screen, fx, top);

  let s: Sheets | null = null, pass: LightPass | null = null, dead = false;
  let items: readonly Ware[] | null = null, names: string[] = [], cursor = 0, first = 0, rowLook: -1 | 0 | 1 = 0, taking = false, stakeN: number | null = null, shown = 1;
  let clock = 0, heldUntil = 0, now60 = 0, slideAt = -1e9, slideI = -1, slideDir: 'buy' | 'sell' = 'buy';

  /* pieces, made once in draw order */
  let upper: Piece[] = [], wristL!: Piece, wristR!: Piece, handL!: Piece, handR!: Piece, deck!: Piece, dish!: Piece, corners!: Piece;
  const mineLit: Piece[] = [], mineOut: Piece[] = [], stakes: Piece[] = [], count: Piece[] = [], wares: Piece[] = [], digits: Piece[] = [], coins: Piece[] = [];
  const glows: Sprite[] = [], flames: Sprite[] = [], eyes: Sprite[] = [], halos: Sprite[] = [], puffs: Sprite[] = [];
  let drop!: Sprite;
  const fallback = new Map<string, { a: Texture; n: Texture } | null>(), extra: Sprite[] = [];

  /* state that eases */
  const hisK = new Float32Array(HIS), mineK = new Float32Array(MINE), strandAt = new Float32Array(STRANDS).fill(-1e9), strandX = new Float32Array(STRANDS), strandY = new Float32Array(STRANDS);
  let sixteenth = false, strand = 0, himPrev = -1, youPrev = -1, waxPrev = -1, dropAt = -1e9, matchAt = -1e9, matchX = 0, matchY = 0;
  let lean = 0, leanAt = 0, hurtAt = -1e9, moodPrev: Stage['mood'] = 'still', handPrev: Stage['hand'] = 'rest', handAt = 0, slip = 0, slipAt = 0, dark = 0, last = 0;

  const sprite = (name: string, parent: Container): Sprite => { const sp = new Sprite(s!.albedo(name)); sp.visible = false; parent.addChild(sp); return sp; };
  const place = (sp: Sprite, name: string, x: number, y: number): void => { const f = s!.data.frames[name]; sp.texture = s!.albedo(name); sp.position.set(x + f[4], y + f[5]); sp.visible = true; };

  function build(sh: Sheets): void {
    s = sh;
    const d = sh.data;
    for (const [tex, parent] of [[sh.scene, albedo], [sh.sceneNormal, normal]] as const) parent.addChild(new Sprite(tex));
    new Piece(sh, albedo, normal, 'base');
    upper = UPPER.map((n) => new Piece(sh, albedo, normal, n));
    wristL = new Piece(sh, albedo, normal, 'wristL'); wristR = new Piece(sh, albedo, normal, 'wristR');
    handL = new Piece(sh, albedo, normal, 'handL');
    deck = new Piece(sh, albedo, normal, 'deck');
    handR = new Piece(sh, albedo, normal, 'handR');
    for (let i = 0; i < MINE; i++) {
      const c = d.mine[i];
      mineOut.push(new Piece(sh, albedo, normal, 'wick' + c.h)); mineLit.push(new Piece(sh, albedo, normal, 'candle' + c.h));
      mineOut[i].put(c.x, c.y); mineLit[i].put(c.x, c.y);
    }
    dish = new Piece(sh, albedo, normal, 'dish'); dish.show(false);
    for (let i = 0; i < STAKE; i++) { stakes.push(new Piece(sh, albedo, normal, 'candle12')); stakes[i].show(false); }
    for (let i = 0; i < 2; i++) count.push(new Piece(sh, albedo, normal));
    for (let i = 0; i < SLOTS; i++) wares.push(new Piece(sh, albedo, normal));
    for (let i = 0; i < SLOTS * 4; i++) digits.push(new Piece(sh, albedo, normal));
    for (let i = 0; i < COINS; i++) coins.push(new Piece(sh, albedo, normal));
    corners = new Piece(sh, albedo, normal);
    pass = lightPass(rtA.source, rtN.source);
    passL = { container: pass.quad, target: lit, clear: true };
    /* over the light: flames, eyes, wax, smoke */
    for (let i = 0; i < LAMPS + STAKE + 1; i++) glows.push(sprite('glow', fx));
    for (let i = 0; i < LAMPS + STAKE + 1; i++) flames.push(sprite('flame0', fx));
    for (let i = 0; i < 2; i++) halos.push(sprite('halo', fx));
    for (let i = 0; i < 2; i++) eyes.push(sprite('eye1', fx));
    drop = sprite('drop', fx);
    for (let i = 0; i < STRANDS * PUFFS; i++) { const p = new Sprite(Texture.WHITE); p.width = 1; p.height = 1; p.tint = 0x786e80; p.visible = false; fx.addChild(p); puffs.push(p); }
  }

  const ready = sheets(base).then((sh) => { if (!dead) build(sh); });

  function flame(i: number, x: number, y: number, k: number, big = 0): void {
    const g = glows[i], f = flames[i];
    if (k <= 0) { g.visible = false; f.visible = false; return; }
    place(g, 'glow', x, y); g.alpha = k;
    if (big) { g.scale.set(1 + big * 2); g.position.set(x - 11 * (1 + big * 2), y - 11 * (1 + big * 2)); } else g.scale.set(1);
    /* three poses, 8 f each, no two candles in step */
    const pose = motion.reduced() ? 0 : ((clock + (hash(i, 3) * 24 | 0)) / 8 | 0) % 3;
    place(f, FLAME[pose], x, y);
    f.visible = k > 0.35;
  }

  function smoke(x: number, y: number): void { strandAt[strand] = now60; strandX[strand] = x; strandY[strand] = y; strand = (strand + 1) % STRANDS; }

  /** the sell row can hold things that have no 26 px art: their 16 px icon, at whole size */
  function icon(id: string): { a: Texture; n: Texture } | null {
    let got = fallback.get(id);
    if (got !== undefined) return got;
    const c = opts.icon?.(id) || null;
    if (c) {
      const flat = document.createElement('canvas'); flat.width = c.width; flat.height = c.height;
      const g = flat.getContext('2d')!;
      g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(128,128,200)'; g.fillRect(0, 0, c.width, c.height);
      got = { a: Texture.from(c), n: Texture.from(flat) };
      got.a.source.scaleMode = 'nearest'; got.n.source.scaleMode = 'nearest';
    } else got = null;
    fallback.set(id, got);
    return got;
  }

  const slotX = (i: number, n: number): number => 320 + (i - (Math.min(n, SLOTS) - 1) / 2) * GAP;

  /** lays the things out; leaves where he looks in rowLook and whether his hand takes in taking */
  function wareRow(): void {
    const n = items ? items.length : 0, count = Math.min(n, SLOTS);
    first = Math.max(0, Math.min(n - SLOTS, cursor - 5));
    const t = (now60 - slideAt) / 14, sliding = t >= 0 && t < 1, ease = 1 - (1 - t) * (1 - t);
    let digit = 0, ex = 0;
    for (let i = 0; i < SLOTS; i++) {
      const piece = wares[i], it = i < count ? items![first + i] : null, x = Math.round(slotX(i, n));
      if (!it) { piece.show(false); continue; }
      const moving = sliding && first + i === slideI;
      const dy = moving && !motion.reduced() ? Math.round((slideDir === 'buy' ? ease : 1 - ease) * 48) : 0;
      if (s!.data.frames[names[first + i]]) { piece.frame(names[first + i]); piece.put(x, WARE_Y + dy); }
      else {
        piece.show(false);
        const ic = icon(it.id);
        if (ic) {
          let a = extra[i * 2], b = extra[i * 2 + 1];
          if (!a) { a = extra[i * 2] = new Sprite(); b = extra[i * 2 + 1] = new Sprite(); albedo.addChild(a); normal.addChild(b); }
          a.texture = ic.a; b.texture = ic.n; a.visible = b.visible = true;
          a.position.set(x - 8, WARE_Y - 17 + dy); b.position.copyFrom(a.position);
        }
      }
      piece.alpha(moving && slideDir === 'buy' && t > 0.7 ? 0.5 : 1);
      if (it.price != null) {
        const price = it.price, len = price > 99 ? 3 : price > 9 ? 2 : 1;
        for (let k = 0, div = len === 3 ? 100 : len === 2 ? 10 : 1; k < len; k++, div /= 10) {
          const d = digits[digit++]; d.frame(DIGIT[(price / div | 0) % 10]); d.at(x - len * 2 + k * 4 + 1, WARE_Y + 5);
        }
      }
      if (first + i === cursor) { ex = x; corners.frame('corners'); corners.put(x, 262); }
    }
    for (let i = digit; i < digits.length; i++) digits[i].show(false);
    for (let i = 0; i < count; i++) if (extra[i * 2] && s!.data.frames[names[first + i]]) extra[i * 2].visible = extra[i * 2 + 1].visible = false;
    for (let i = count; i < SLOTS; i++) if (extra[i * 2]) extra[i * 2].visible = extra[i * 2 + 1].visible = false;
    if (!ex) corners.show(false);
    /* coins cross the cloth the other way */
    for (let k = 0; k < COINS; k++) {
      const c = (now60 - slideAt - k * 3) / 14;
      if (c < 0 || c >= 1 || slideI < 0 || motion.reduced()) { coins[k].show(false); continue; }
      const e = slideDir === 'buy' ? c : 1 - c;
      coins[k].frame('coin');
      coins[k].put(Math.round(300 + k * 9 - e * 70), Math.round(292 - e * 50 - Math.sin(c * Math.PI) * 10));
    }
    taking = now60 - slideAt < 24 && slideDir === 'buy';
    rowLook = !ex ? 0 : ex < 250 ? -1 : ex > 390 ? 1 : 0;
  }

  /* the art outlives a visit: each time it is lent to a root again, what changed while away is not an event */
  function fresh(): void {
    himPrev = youPrev = waxPrev = -1; strandAt.fill(-1e9); matchAt = dropAt = slideAt = hurtAt = -1e9;
    moodPrev = 'still'; handPrev = 'rest'; slip = lean = 0; sixteenth = false;
  }
  view.on('added', fresh);

  function draw(stage: Stage, now: number): void {
    now60 = now * 0.06;
    if (!s || !pass) return;
    const d = s.data, dt = Math.min(6, Math.max(0, now60 - last)), still = motion.reduced();
    last = now60;

    let look = stage.look, hand = stage.hand;
    if (items) {
      wareRow();
      look = rowLook;
      if (taking) hand = 'take';
    } else {
      for (let i = 0; i < SLOTS; i++) { wares[i].show(false); if (extra[i * 2]) extra[i * 2].visible = extra[i * 2 + 1].visible = false; }
      for (let i = 0; i < digits.length; i++) digits[i].show(false);
      for (let i = 0; i < COINS; i++) coins[i].show(false);
      corners.show(false);
    }

    /* nothing else moves while candles go out: breath, flames and blink hold where they were */
    if (stage.him < himPrev || stage.you < youPrev) heldUntil = now60 + 14;
    const held = now60 < heldUntil;
    if (!held) clock = now60;
    /* breath: shoulders 1 px on a 96 f cycle, the beard's tip follows 2 f late */
    const up = !still && (clock / 48 & 1) ? -1 : 0, sway = !still && ((clock - 2) / 48 & 1) ? 1 : 0;
    /* a big loss: the hat slips up to 3 px; it creeps back when the stage says so */
    const want = still ? 0 : Math.max(0, Math.min(3, Math.round(stage.hat)));
    if (slip !== want && now60 - slipAt > (want > slip ? 1 : 5)) { slip += want > slip ? 1 : -1; slipAt = now60; }
    for (let i = 0; i < UPPER.length; i++) {
      const part = UPPER[i];
      upper[i].home(part === 'beardTip' ? sway : 0, up + (part === 'hat' ? slip : 0));
    }

    /* hands */
    if (hand !== handPrev) { handPrev = hand; handAt = now60; }
    const age = now60 - handAt, go = still ? 1 : Math.min(1, age / 10);
    let lf = 'handL', lx = 0, ly = 0, rf = 'handR', rx = 0, ry = 0;
    if (hand === 'tap' && !still) { const c = age % 75; if (c < 20) lf = c < 5 ? 'handL_tap1' : c < 10 ? 'handL_tap2' : c < 15 ? 'handL_tap3' : 'handL'; }
    else if (hand === 'push') { rx = Math.round(-9 * go); ry = Math.round(4 * go); }
    else if (hand === 'take') { if (go > 0.4) lf = 'handL_take'; lx = Math.round(10 * go); ly = Math.round(5 * go); }
    else if (hand === 'open') { rf = 'handR_open'; ry = -Math.round(2 * go); }
    handL.frame(lf); handL.home(lx, ly);
    handR.frame(rf); handR.home(rx, ry);
    wristL.home(lx >> 1, ly >> 1); wristR.home(rx >> 1, ry >> 1);
    if (rf === 'handR_open') wristR.show(false); /* the open hand starts at the cuff itself */
    deck.home(0, 0);

    /* candles: his and yours go out one by one, and light again the same way */
    const lamps = pass.lamps, him = Math.max(0, Math.min(HIS, stage.him | 0)), you = Math.max(0, Math.min(MINE, stage.you | 0));
    let slot = 0;
    for (let i = 0; i < HIS; i++) {
      const c = d.flames[i], x = c.x, y = c.y + (c.part.startsWith('hand') || c.part === 'base' ? 0 : up + (c.part === 'hat' ? slip : 0));
      const on = i < him ? 1 : 0;
      if (himPrev < 0) hisK[i] = on;
      else if (i < himPrev && !on) smoke(x, y - 4);
      else if (on && i >= himPrev) { matchAt = now60; matchX = x; matchY = y; }
      hisK[i] += Math.max(-dt / 6, Math.min(dt / 6, on - hisK[i]));
      const l = i * 4; lamps[l] = x; lamps[l + 1] = y; lamps[l + 2] = 210; lamps[l + 3] = 0.19 * hisK[i];
      flame(slot++, x, y, hisK[i]);
    }
    if (you > 15) sixteenth = true; /* once it has stood there, its wick stays */
    for (let i = 0; i < MINE; i++) {
      const c = d.mine[i], x = c.x, y = c.y - c.h - 4, on = i < you ? 1 : 0, exists = i < 15 || sixteenth;
      if (youPrev < 0) mineK[i] = on;
      else if (i < youPrev && !on) smoke(x, y);
      mineK[i] += Math.max(-dt / 6, Math.min(dt / 6, on - mineK[i]));
      if (!exists) { mineLit[i].show(false); mineOut[i].show(false); }
      else { mineLit[i].show(on === 1); mineOut[i].show(on === 0); }
      const l = (HIS + i) * 4; lamps[l] = x; lamps[l + 1] = c.y - 14; lamps[l + 2] = 150; lamps[l + 3] = exists ? 0.15 * mineK[i] : 0;
      flame(slot++, x, y, exists ? mineK[i] : 0);
    }
    const himPrevWasNone = himPrev < 0;
    himPrev = him; youPrev = you;

    /* the stake on its dish */
    if (stakeN == null) dish.show(false); else dish.put(320, 262);
    const n = stakeN || 0, front = Math.min(n, 3);
    for (let i = 0; i < STAKE; i++) {
      const on = i < n, x = i < 3 ? 320 + (i - (front - 1) / 2) * 13 : MORE[i - 3][0], y = i < 3 ? 261 + (i === 1 ? 2 : 0) : MORE[i - 3][1];
      if (on) stakes[i].put(x, y); else stakes[i].show(false);
      flame(slot++, x, y - 16, on ? 1 : 0);
    }
    /* ties piled past what the cloth holds: say how many stand */
    for (let i = 0; i < 2; i++) {
      if (n <= STAKE) { count[i].show(false); continue; }
      count[i].frame(DIGIT[i ? n % 10 : (n / 10 | 0) % 10]); count[i].at(358 + i * 4, 258);
    }
    /* a match, for the one he lights again */
    const m = (now60 - matchAt) / 12;
    flame(slot++, matchX, matchY, m >= 0 && m < 1 ? 1 - m : 0, m >= 0 && m < 1 && !motion.calmFlash() ? 1 - m : 0);
    for (let i = slot; i < flames.length; i++) { flames[i].visible = false; glows[i].visible = false; }
    /* 'dark' is black with only the two eyes: no flame shows through it */
    if (dark >= 0.5 || (stage.mood === 'dark' && still)) for (let i = 0; i < slot; i++) { flames[i].visible = false; glows[i].visible = false; }

    /* eyes: two flames that lean to what he holds */
    if (stage.mood !== moodPrev) { if (stage.mood === 'hurt') hurtAt = now60; moodPrev = stage.mood; }
    if (lean !== look * 2 && now60 - leanAt >= 5) { lean += look * 2 > lean ? 1 : -1; leanAt = now60; }
    const blink = stage.mood === 'still' && clock % 240 < 6, out = now60 - hurtAt < 20, droop = stage.mood === 'amused' ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      const e = d.eyes[i], y = e.y + up + droop;
      place(eyes[i], EYE[Math.sign(lean) + 1], e.x + lean, y);
      eyes[i].visible = !blink && !out;
      /* keep eye halo strictly clamped to game-shop's tight radius so the two flames never touch or read as goggles */
      place(halos[i], 'halo', e.x + lean, y); halos[i].scale.set(1); halos[i].alpha = 0.82; halos[i].visible = eyes[i].visible;
      pass.eyes[i * 2] = eyes[i].visible ? e.x + lean : -999; pass.eyes[i * 2 + 1] = y;
    }

    /* a lie: one drop off the beard */
    if (waxPrev >= 0 && stage.wax > waxPrev) dropAt = now60;
    waxPrev = stage.wax;
    const w = (now60 - dropAt) / 18;
    if (w >= 0 && w < 1) place(drop, 'drop', d.beard.x, d.beard.y - 34 + Math.round(w * w * 34)); else drop.visible = false;

    for (let k = 0; k < STRANDS; k++) {
      const t = (now60 - strandAt[k]) / 40;
      for (let j = 0; j < PUFFS; j++) {
        const p = puffs[k * PUFFS + j];
        if (t < 0 || t >= 1 || j > t * 3 * PUFFS) { p.visible = false; continue; }
        p.visible = true;
        p.position.set(strandX[k] + Math.round(Math.sin(j / 3 + (still ? 0 : now60 / 9)) * 1.6), strandY[k] - j - Math.round(still ? 0 : t * 8));
        p.alpha = Math.max(0, (0.6 - j / 34) * (1 - t));
      }
    }

    /* black, and only two eyes */
    const night = stage.mood === 'dark' ? 1 : 0;
    dark = himPrevWasNone ? night : dark + Math.max(-dt / 6, Math.min(dt / 6, night - dark));
    pass.fx[0] = shown; pass.fx[1] = dark;
    pass.update();
    renderer.render(passA);
    renderer.render(passN);
    renderer.render(passL!);
  }

  return {
    view, top, ready, draw,
    shop(next, at) {
      if (next !== items) names = next ? next.map((w) => 'ware_' + w.id) : [];
      items = next; cursor = at; if (!next) slideI = -1;
    },
    slide(i, dir) { slideI = i; slideDir = dir; slideAt = now60; },
    hit(x, y) {
      if (!items || y < 240 || y > 288) return -1;
      const i = Math.round((x - 320) / GAP + (Math.min(items.length, SLOTS) - 1) / 2);
      return i >= 0 && i < Math.min(items.length, SLOTS) ? first + i : -1;
    },
    stake(n) { stakeN = n; },
    reveal(p) { shown = Math.max(0, Math.min(1, p)); },
    destroy() {
      dead = true;
      view.destroy({ children: true }); albedo.destroy({ children: true }); normal.destroy({ children: true });
      pass?.destroy(); rtA.destroy(true); rtN.destroy(true); lit.destroy(true);
      for (const t of fallback.values()) { t?.a.destroy(true); t?.n.destroy(true); }
    }
  };
}
