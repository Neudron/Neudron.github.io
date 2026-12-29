/* The duel on stage: M1's rules give lists of beats, this turns them into frames. One list at a time, strictly in order,
   input locked while it runs. `sample` is pure: (the table before the list, the list, t) -> what is on screen.
     const d = new Duel(newVigil(seed, tier, extra), { first, bot, keys, on, done, reduced })
     once:          art.shop(null, 0); cv = 640x360 canvas; tex = Texture.from(cv) (nearest); art.top.addChild(new Sprite(tex))
     every frame:   d.tick(dt, zHeld); art.stake(d.view.dish); art.draw(d.view.stage, now); ctx.clearRect(0, 0, 640, 360); d.paint(ctx); tex.source.update()
     input:         d.key('left' | 'right' | 'ok' | 'call')   (no key repeat)      d.point(x, y, clicked)
   `on(cue, arg)` is sound, juice and the spoken line (see `cues`); `done(result)` comes once, after the ending. */
import type { Beat, Look, Stage, Vigil } from './types.ts';
import { beats as compare, botPick } from './rules.ts';
import { line } from './voice.ts';
import { CW, paint } from './cardart.ts';

export type Cue = 'candle/thud' | 'card/slide' | 'card/flip' | 'wax/drop' | 'candle/snuff' | 'match' | 'large' | 'say';
export type Key = 'left' | 'right' | 'ok' | 'call';
export interface Opts {
  first?: boolean; bot?: boolean; keys?: { ok: string; call: string };
  on?: (cue: Cue, arg?: number | string) => void; done?: (result: 'win' | 'lose') => void;
  reduced?: () => boolean;
}

const NEVER = -1e9;
/** what lies on the table. Times are frames from the start of the list being played */
export interface Table {
  you: number; him: number; hand: number[]; burnt: { you: number[]; him: number[] };
  candles: number; candleAt: number[]; look: Look;
  his: number; down: boolean; downAt: number; flipHimAt: number; yours: number; yoursAt: number; from: number; flipYouAt: number;
  drips: number; splash: boolean; dripAt: number; dealAt: number; burnYouAt: number; burnHimAt: number; lastYou: number; lastHim: number;
  shown: number; called: 0 | 1 | 2; callAt: number; winner: number; winAt: number; snuffAt: number; snuffHim: boolean; run: number;
  say: string[]; over: null | 'win' | 'lose'; overAt: number;
}
const byTime = (a: Beat, b: Beat): number => a.at - b.at;
const TIMES = ['downAt', 'flipHimAt', 'yoursAt', 'flipYouAt', 'dripAt', 'dealAt', 'burnYouAt', 'burnHimAt', 'callAt', 'winAt', 'snuffAt', 'overAt'] as const;
const NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function newTable(you: number, him: number): Table {
  return { you, him, hand: [], burnt: { you: [], him: [] }, candles: 0, candleAt: Array(16).fill(NEVER), look: 0,
    his: 0, down: false, downAt: NEVER, flipHimAt: NEVER, yours: 0, yoursAt: NEVER, from: 0, flipYouAt: NEVER,
    drips: 0, splash: false, dripAt: NEVER, dealAt: NEVER, burnYouAt: NEVER, burnHimAt: NEVER, lastYou: 0, lastHim: 0,
    shown: 0, called: 0, callAt: NEVER, winner: 0, winAt: NEVER, snuffAt: NEVER, snuffHim: false, run: 0, say: [], over: null, overAt: NEVER };
}
function refill<T>(to: T[], from: readonly T[]): void { to.length = 0; for (let i = 0; i < from.length; i++) to.push(from[i]); }
function copy(to: Table, a: Table): Table {
  const hand = to.hand, by = to.burnt.you, bh = to.burnt.him, say = to.say, at = to.candleAt, burnt = to.burnt;
  Object.assign(to, a);
  refill(hand, a.hand); refill(by, a.burnt.you); refill(bh, a.burnt.him); refill(say, a.say);
  for (let i = 0; i < at.length; i++) at[i] = a.candleAt[i];
  burnt.you = by; burnt.him = bh; to.hand = hand; to.burnt = burnt; to.say = say; to.candleAt = at;
  return to;
}
const HAND_PITCH = CW + 4;
const handX = (n: number, i: number): number => Math.round(320 - (n * HAND_PITCH - 4) / 2) + i * HAND_PITCH;

/** one beat's lasting effect on the table */
function apply(T: Table, b: Beat): void {
  switch (b.k) {
    case 'stake': T.candles = b.n!; T.candleAt[b.n! - 1] = b.at; break;
    case 'lay': T.down = true; T.downAt = b.at; T.his = 0; T.flipHimAt = NEVER; T.called = 0; T.splash = false; break;
    case 'lean': T.look = b.n as Look; break;
    case 'drip': T.drips++; T.dripAt = b.at; T.splash = true; break;
    case 'pick': {
      const i = T.hand.indexOf(b.card!);
      T.from = handX(T.hand.length, Math.max(0, i));
      if (i >= 0) T.hand.splice(i, 1);
      T.yours = b.card!; T.yoursAt = b.at; T.flipYouAt = NEVER; T.winAt = NEVER; T.winner = 0; T.say.length = 0; T.run = 0;
      break;
    }
    case 'flip': if (b.who === 'him') { T.his = T.shown = b.card!; T.flipHimAt = b.at; } else T.flipYouAt = b.at; break;
    case 'call': if (b.who === 'you') { T.called = b.n ? 1 : 2; T.callAt = b.at; } break;
    case 'snuff': {
      const him = b.who === 'him';
      T.run = T.snuffHim === him && b.at - T.snuffAt <= 12 ? T.run + 1 : 1;
      T.snuffHim = him; T.snuffAt = b.at;
      if (him) T.him = b.n!; else T.you = b.n!;
      break;
    }
    case 'burn': {
      /* the round is settled: a winner's stake is gone, a tie's stays for the next */
      if (T.yours && T.his && (T.called === 1 || compare(T.yours, T.his) !== 0)) T.candles = 0;
      if (b.who === 'you') { T.burnt.you.push(b.card!); T.lastYou = b.card!; T.burnYouAt = b.at; T.yours = 0; }
      else {   /* a cheated card is lying there already: nothing slides into the row */
        const had = T.burnt.him.includes(b.card!); if (!had) T.burnt.him.push(b.card!); T.lastHim = had ? 0 : b.card!; T.burnHimAt = b.at; T.down = false;
      }
      break;
    }
    case 'deal': refill(T.hand, NINE); T.burnt.you.length = 0; T.burnt.him.length = 0; T.lastYou = T.lastHim = 0; T.dealAt = b.at; break;
    case 'say': T.say.push(b.line!); if (T.say.length > 2) T.say.shift(); break;
    case 'win': case 'lose': T.over = b.k; T.overAt = b.at; T.say.length = 0; break;
  }
}

/** frames a beat still needs after `at` before the next list may start */
const TAIL: Record<Beat['k'], number> = { stake: 8, lay: 10, lean: 12, drip: 18, pick: 12, flip: 14, call: 4, snuff: 9, burn: 12, deal: 24, say: 0, win: 390, lose: 230 };
export const lengthOf = (list: readonly Beat[]): number => { let n = 0; for (let i = 0; i < list.length; i++) n = Math.max(n, list[i].at + TAIL[list[i].k]); return n; };
/** when the winner leans in: 6 f before the first candle goes (or before the cards are cleared, on a tie) */
function nudgeAt(list: readonly Beat[]): number {
  let burn = NEVER;
  for (const b of list) { if (b.k === 'snuff') return b.at - 6; if (b.k === 'burn' && burn === NEVER) burn = b.at - 20; }
  return burn;
}

export interface Card { on: boolean; n: number; x: number; y: number; up: boolean; small: boolean; squash: number; shade: number; rim: 0 | 1 | 2 }
export interface View {
  stage: Stage; cards: Card[]; dish: number; say: string[]; black: number; loseFade: number; eyes: boolean; key: number;
  splash: number; ask: boolean; hover: Key | ''; keys: { ok: string; call: string }; words: { go: string; call: string }; table: Table;
}
export function newView(keys = { ok: 'z', call: 'c' }): View {
  return {
    stage: { him: 18, you: 15, look: 0, mood: 'still', hand: 'rest', wax: 0, hat: 0 },
    cards: Array.from({ length: 29 }, () => ({ on: false, n: 0, x: 0, y: 0, up: false, small: false, squash: 1, shade: 0, rim: 0 as const })),
    dish: 0,
    say: [], black: 0, loseFade: -1, eyes: false, key: -1, splash: -1, ask: false, hover: '', keys, words: { go: line('goOn'), call: line('playedThat') }, table: newTable(18, 15),
  };
}

export interface Now { t: number; clock: number; idle: number; sel: number; ask: boolean; choose: boolean; reduced: boolean; nudge: number; lastSnuff: number }
const out = (k: number): number => 1 - (1 - k) * (1 - k);
const prog = (t: number, at: number, len: number): number => Math.max(0, Math.min(1, (t - at) / len));
const HIS_X = 252, YOUR_X = 350, SLOT_Y = 220, BURNT_Y = 238, sorted: number[] = [];
const rising = (a: number, b: number): number => a - b;

/** the burnt row of one side: half size, in order, five and four; his on the left, yours on the right */
function burntRow(v: View, base: number, x0: number, list: readonly number[], fresh: number, at: number, t: number, fromX: number, mark: number): void {
  refill(sorted, list); sorted.sort(rising);
  for (let i = 0; i < 9; i++) {
    const s = v.cards[base + i], n = sorted[i];
    s.on = n !== undefined; if (!s.on) continue;
    const x = x0 + (i % 5) * 23, y = BURNT_Y + ((i / 5) | 0) * 32, k = n === fresh ? out(prog(t, at, 12)) : 1;
    s.n = n; s.small = true; s.up = true; s.squash = 1; s.shade = 0; s.rim = n === mark ? 2 : 0;
    s.x = Math.round(fromX + 10 + (x - fromX - 10) * k); s.y = Math.round(SLOT_Y + 15 + (y - SLOT_Y - 15) * k);
  }
}

/** pure: what is on screen at frame `now.t` of `list`, over the table `base` */
export function sample(base: Table, list: readonly Beat[], now: Now, v: View): View {
  const T = copy(v.table, base), t = now.t;
  for (let i = 0; i < list.length; i++) if (list[i].at <= t) apply(T, list[i]);
  if (now.nudge !== NEVER && t >= now.nudge && T.yours && T.his) { T.winAt = now.nudge; T.winner = T.called === 1 ? 1 : compare(T.yours, T.his); }
  const open = !!(T.yours && T.his), judged = open && T.winAt !== NEVER && t >= T.winAt;
  const caught = T.called === 1;
  /* the two in the middle */
  const lean = judged && !now.reduced ? Math.min(4, t - T.winAt) : 0;
  const h = v.cards[9];
  h.on = T.down; h.small = false; h.n = T.his;
  if (h.on) {
    const k = prog(t, T.flipHimAt, 14), down = out(prog(t, T.downAt, 10));
    h.up = !!T.his && k >= 0.5; h.squash = T.his && k < 1 ? Math.abs(1 - 2 * k) : 1;
    h.x = HIS_X + (judged && T.winner < 0 ? lean : 0); h.y = Math.round(204 + (SLOT_Y - 204) * down);
    h.shade = judged && T.winner > 0 ? 0.5 : 0; h.rim = caught && t >= T.callAt ? 2 : judged && T.winner < 0 ? 1 : 0;
  }
  const y = v.cards[10];
  y.on = !!T.yours; y.small = false; y.n = T.yours;
  if (y.on) {
    const flipped = T.flipYouAt !== NEVER, k = prog(t, T.flipYouAt, 14), slide = out(prog(t, T.yoursAt, 12));
    y.up = flipped ? k >= 0.5 : slide < 0.6;   /* goes down as it slides out, turns over with his */
    y.squash = flipped && k < 1 ? Math.abs(1 - 2 * k) : 1;
    y.x = Math.round(T.from + (YOUR_X - T.from) * slide) - (judged && T.winner > 0 ? lean : 0); y.y = Math.round(286 + (SLOT_Y - 286) * slide);
    y.shade = judged && T.winner < 0 ? 0.5 : 0; y.rim = judged && T.winner > 0 ? 1 : 0;
  }
  /* your hand */
  const deal = out(prog(t, T.dealAt, 20)), n = T.hand.length;
  for (let i = 0; i < 9; i++) {
    const s = v.cards[i];
    s.on = i < n; if (!s.on) continue;
    s.n = T.hand[i]; s.small = false; s.up = true; s.squash = 1; s.rim = 0; s.shade = 0; s.on = !now.ask;   /* the two answers stand where your hand was */
    s.x = handX(n, i); s.y = Math.round((now.choose && i === now.sel ? 286 : 297) + (1 - deal) * 70);
  }
  const mark = caught && t >= T.callAt && t < T.callAt + 100 ? (T.his || T.shown) : 0;
  burntRow(v, 11, 130, T.burnt.him, T.down ? 0 : T.lastHim, T.burnHimAt, t, HIS_X, mark);
  burntRow(v, 20, 397, T.burnt.you, T.lastYou, T.burnYouAt, t, YOUR_X, 0);
  /* the stake: set down one by one (art draws and lights them) */
  v.dish = 0;
  while (v.dish < T.candles && t >= T.candleAt[v.dish]) v.dish++;
  /* him */
  /* he only reacts once the last candle of the run is out; the waiting counts, so nothing sticks while you choose */
  const S = v.stage, idle = now.idle, sinceCall = t + idle - T.callAt;
  const after = t + idle - (now.lastSnuff === NEVER ? T.snuffAt : now.lastSnuff) - 9, big = T.snuffHim && T.run >= 3 && after >= 0;
  S.him = T.him; S.you = T.you; S.look = T.look;
  S.mood = caught && sinceCall >= 0 && sinceCall < 90 ? 'caught' : T.called === 2 && sinceCall >= 0 && sinceCall < 60 ? 'amused' : big && after < 20 ? 'hurt' : 'still';
  S.hand = caught && sinceCall >= 0 && sinceCall < 50 ? 'open' : t >= T.downAt - 4 && t < T.downAt + 12 ? 'push' : t >= T.burnHimAt && t < T.burnHimAt + 14 ? 'take' : now.choose && idle > 240 && idle % 360 < 40 ? 'tap' : 'rest';
  S.hat = big && after < 70 ? (after < 56 ? 3 : 1 + ((69 - after) >> 3)) : 0;
  S.wax = T.drips;   /* one more is one drop off the beard, and it stays on the cloth until the next card is laid */
  v.splash = T.splash && t >= T.dripAt + 18 ? prog(t, T.dripAt + 18, 8) : -1;
  refill(v.say, T.say);
  /* the two endings */
  v.black = 0; v.loseFade = -1; v.eyes = false; v.key = -1;
  if (T.over === 'win') {
    const k = t - T.overAt;
    v.black = k < 150 ? prog(k, 0, 20) : 1 - prog(k, 160, 24);
    v.eyes = k >= 30 && k < 160;
    v.key = k < 250 ? -1 : prog(k, 250, 40);
    if (k >= 150) for (let i = 0; i < v.cards.length; i++) v.cards[i].on = false;   /* put away in the dark */
    S.mood = k < 160 ? 'dark' : 'still'; S.look = 0; S.hand = v.key >= 0 ? 'open' : 'rest';
    if (k >= 180) S.him = 1;
  } else if (T.over === 'lose') {
    const k = t - T.overAt;
    v.black = prog(k, 0, 40); v.loseFade = prog(k, 0, 230); S.mood = 'dark';
  }
  v.ask = now.ask;
  return v;
}

export class Duel {
  readonly vigil: Vigil;
  readonly view: View;
  private opts: Opts;
  private base: Table;
  private list: Beat[] = [];
  private len = 0;
  private now: Now = { t: 0, clock: 0, idle: 0, sel: 4, ask: false, choose: false, reduced: false, nudge: NEVER, lastSnuff: NEVER };
  private waiting: 'play' | 'pick' | 'call' | 'over' = 'play';
  private acc = 0;
  private rounds = 0;
  private ended = false;
  private larged = false;

  constructor(vigil: Vigil, opts: Opts = {}) {
    this.vigil = vigil; this.opts = opts;
    this.base = newTable(vigil.you, vigil.him);
    this.view = newView(opts.keys);
    /* he sweeps the cloth, deals, and sets the first stake down */
    const R = vigil.round, open: Beat[] = [{ k: 'deal', at: 22 }];
    for (let i = 0; i < R.stake; i++) open.push({ k: 'stake', n: i + 1, at: 48 + i * 6 });
    open.push({ k: 'lay', who: 'him', at: 66 }, { k: 'lean', n: R.tell, at: 66 });
    if (R.drip) open.push({ k: 'drip', at: 76 });
    this.play(open);
    this.view.stage.hand = 'push';
  }

  get locked(): boolean { return this.waiting === 'play' || this.waiting === 'over'; }
  get phase(): 'play' | 'pick' | 'call' | 'over' { return this.waiting; }
  get selected(): number { return this.vigil.hand[this.now.sel]; }

  private play(list: Beat[]): void {
    list.sort(byTime);   /* stable: what was added for the stage falls into its place */
    this.list = list; this.len = lengthOf(list); this.now.t = 0; this.now.nudge = nudgeAt(list); this.larged = false;
    this.now.lastSnuff = NEVER;
    for (const b of list) if (b.k === 'snuff') this.now.lastSnuff = b.at;
    this.waiting = 'play'; this.now.ask = false; this.now.choose = false; this.now.idle = 0;
    this.cue(-1, 0);
    this.draw();
  }
  private draw(): void { sample(this.base, this.list, this.now, this.view); }

  /** the sounds of the frames (from, to] */
  private cue(from: number, to: number): void {
    const on = this.opts.on; if (!on) return;
    let run = 0;
    for (const b of this.list) {
      if (b.k === 'snuff') run++;
      if (b.k === 'win' && from < b.at + 150 && to >= b.at + 150) on('match');
      if (b.at <= from || b.at > to) continue;
      if (b.k === 'stake') on('candle/thud');
      else if (b.k === 'pick' || (b.k === 'burn' && b.who === 'you')) on('card/slide');
      else if (b.k === 'flip') on('card/flip');
      else if (b.k === 'drip') on('wax/drop');
      else if (b.k === 'say') on('say', b.line);
      else if (b.k === 'call' && b.n) this.large();
      else if (b.k === 'snuff') {
        on('candle/snuff', 1 - run);
        /* the first of three or more from one side, or anyone's last */
        const three = this.list.some((x) => x.k === 'snuff' && x.who === b.who && x.at === b.at + 18);
        if (three || b.n === 0) this.large();
      }
    }
  }

  /** the big shake, once a list: three candles at once, a caught cheat, the last candle */
  private large(): void { if (!this.larged) { this.larged = true; this.opts.on?.('large'); } }

  /** the list has run out: keep what it did and see whose turn it is */
  private settle(): void {
    const next = this.view.table;
    sample(this.base, this.list, { ...this.now, t: this.len }, this.view);
    copy(this.base, next);
    for (const k of TIMES) if (this.base[k] !== NEVER) this.base[k] -= this.len;
    for (let i = 0; i < this.base.candleAt.length; i++) if (this.base.candleAt[i] !== NEVER) this.base.candleAt[i] -= this.len;
    const called = this.list.some((b) => b.k === 'call' && !b.who);
    this.list = []; this.len = 0; this.now.t = 0; this.now.nudge = NEVER; this.now.lastSnuff = NEVER;
    if (this.base.over) this.waiting = 'over';
    else if (called) { this.waiting = 'call'; this.now.ask = true; this.view.hover = ''; }
    else { this.waiting = 'pick'; this.now.choose = true; this.now.sel = Math.min(this.now.sel, this.base.hand.length - 1); }
    this.now.idle = 0;
    if (this.waiting === 'over' && !this.ended) { this.ended = true; this.opts.done?.(this.base.over!); }
  }

  /** advance by `dt` seconds; `fast` while Z is held: twice the speed of what is playing, never of your time to think */
  tick(dt: number, fast = false): void {
    this.acc += Math.min(0.25, dt) * 60;
    let n = Math.floor(this.acc + 1e-6); this.acc -= n;
    this.now.reduced = !!this.opts.reduced?.();
    while (n-- > 0) this.frame(fast);
    this.draw();
  }
  private frame(fast: boolean): void {
    this.now.clock++;
    if (this.waiting === 'play') {
      const from = this.now.t;
      this.now.t = Math.min(this.len, from + (fast ? 2 : 1));
      this.cue(from, this.now.t);
      if (this.now.t >= this.len) this.settle();
      return;
    }
    this.now.idle++;
    if (this.opts.bot && this.now.idle === 24 && this.waiting === 'pick') this.now.sel = this.base.hand.indexOf(botPick(this.vigil));
    if (this.opts.bot && this.now.idle >= 40) {
      if (this.waiting === 'call') this.answer(false);
      else if (this.waiting === 'pick') this.pick(botPick(this.vigil));
    }
  }

  private pick(card: number): void {
    const list = this.vigil.pick(card);
    if (!list.length) return;
    if (this.opts.first && this.rounds < 3) list.push({ k: 'say', at: 40, line: line('rule' + (this.rounds + 1)) });
    this.rounds++;
    this.ending(list);
    this.play(list);
  }
  private answer(call: boolean): void {
    const list = this.vigil.answer(call);
    this.ending(list);
    this.play(list);
  }
  private ending(list: Beat[]): void {
    for (let i = 0, n = list.length; i < n; i++) {
      const b = list[i];
      if (b.k === 'win') list.push({ k: 'say', at: b.at + 80, line: line('winHuh') }, { k: 'say', at: b.at + 250, line: line('winKey') });
      else if (b.k === 'lose') list.push({ k: 'say', at: b.at + 50, line: line('lose') });
    }
  }

  key(k: Key): void {
    if (this.waiting === 'pick') {
      const n = this.base.hand.length;
      if (k === 'left') this.now.sel = (this.now.sel + n - 1) % n;
      else if (k === 'right') this.now.sel = (this.now.sel + 1) % n;
      else if (k === 'ok') this.pick(this.base.hand[this.now.sel]);
      this.now.idle = 0;
    } else if (this.waiting === 'call' && this.now.idle >= 8) {   /* a key still going down from the pick is not an answer */
      if (k === 'ok') this.answer(false);
      else if (k === 'call') this.answer(true);
    }
    this.draw();
  }
  /** mouse, in the 640x360 of the stage */
  point(x: number, y: number, click: boolean): void {
    if (this.waiting === 'pick') {
      for (let i = this.base.hand.length - 1; i >= 0; i--) {
        const cx = handX(this.base.hand.length, i);
        if (x >= cx && x < cx + CW && y >= 286) { this.now.sel = i; if (click) this.pick(this.base.hand[i]); break; }
      }
    } else if (this.waiting === 'call') {
      const k: Key | '' = y < 318 || y >= 344 ? '' : x >= 170 && x < 278 ? 'ok' : x >= 290 && x < 470 ? 'call' : '';
      this.view.hover = k;
      if (click && k) this.key(k);
    }
    this.draw();
  }
  paint(c: CanvasRenderingContext2D): void { paint(c, this.view); }
}
