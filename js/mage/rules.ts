/* THE VIGIL, pure (port of plans/dungeon-mage/proto/vigil.mjs). No NEU, no DOM, seeded: tests/vigil.mjs plays it with bots.
   Flow for the player of the beats (js/mage/duel.ts). `at` is frames at 60 fps from the start of that list.
     newVigil() has already laid the first round: read it from `round`.
     pick(card) returns pick, flip… If the list ends in {k:'call'} (hand 2 on) the round waits: answer(call) resolves it.
     Otherwise the list already holds the resolution and the next round's stake/lay/lean/drip. answer() then returns [].
   snuff: one beat per candle, n = candles that side still has after it. `burnt` and `hand` change when the round resolves, not before. */
import type { Beat, Look, Round, Vigil } from './types.ts';
import { line } from './voice.ts';

export interface Tier { you: number; him: number; lie: number; cheats: number; wrong: number }
/** by NEU.diff.index(): bot, easy, medium, hard, very hard, ultrakill, final breath. Live in the studio as mage.tiers */
export const TIERS: Tier[] = [
  { you: 15, him: 15, lie: 0, cheats: 0, wrong: 1 },
  { you: 15, him: 15, lie: 0, cheats: 1, wrong: 1 },
  { you: 15, him: 18, lie: 0.34, cheats: 2, wrong: 1 },
  { you: 15, him: 18, lie: 0.45, cheats: 3, wrong: 1 },
  { you: 14, him: 18, lie: 0.5, cheats: 3, wrong: 1 },
  { you: 13, him: 18, lie: 0.55, cheats: 3, wrong: 2 },
  { you: 12, him: 18, lie: 0.6, cheats: 3, wrong: 2 },
];
export const STAKES = [1, 2, 1, 3, 1, 2, 2, 1, 3];
/** candles he loses on top of the stake when caught */
export const CAUGHT = 2;
const HANDS = 6, NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export const beats = (a: number, b: number): number => (a === b ? 0 : a === 1 && b === 9 ? 1 : a === 9 && b === 1 ? -1 : Math.sign(a - b));
export const zone = (c: number): number => (c <= 3 ? 0 : c <= 6 ? 1 : 2);
const rng = (s: number) => (): number => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/* he spends big on big stakes, but three times in ten he throws you a low one */
function choose(hand: number[], stake: number, r: () => number): number {
  const s = hand.slice().sort((a, b) => a - b), n = s.length, k = stake >= 3 ? 0.82 : stake === 2 ? 0.55 : 0.22;
  if (r() < 0.3) return s[(r() * n) | 0];
  return s[Math.max(0, Math.min(n - 1, Math.round(k * (n - 1) + (r() - 0.5) * 2)))];
}

export function newVigil(seed: number, tier: number, extra = 0): Vigil {
  const T = TIERS[tier] || TIERS[2], r = rng(seed);
  let h = 0, i = 0, pot = 0, cheats = 0, waiting = false, caught = 0, reads = 0, rounds = 0, quiet = 0, dimHim = false, dimYou = false;
  const v: Vigil = { you: T.you + extra, him: T.him, hand: NINE.slice(), his: NINE.slice(), burnt: { you: [], him: [] }, round: null as unknown as Round, over: null, pick, answer };

  /** at most one aside every three rounds; a call is always answered */
  function say(out: Beat[], at: number, key: string, always = false): void {
    if (!always && rounds < quiet) return;
    quiet = rounds + 3;
    out.push({ k: 'say', at, line: line(key) });
  }
  function start(out: Beat[], at: number): number {
    const stake = STAKES[(i + h * 4) % 9] + pot;
    let c = choose(v.his, stake, r), cheat = false;
    const b = v.burnt.him;
    if (cheats > 0 && stake >= 2 && b.length > 2 && r() < 0.45) { const best = Math.max(...b); if (best > c) { c = best; cheat = true; cheats--; } }
    const lie = r() < (h ? T.lie : 0), tell = (lie ? (zone(c) + 1 + ((r() * 2) | 0)) % 3 : zone(c)) - 1 as Look;
    v.round = { stake, his: c, yours: null, tell, drip: lie, cheat };
    for (let n = pot; n < stake; n++) out.push({ k: 'stake', n: n + 1, at: at + (n - pot) * 6 });
    out.push({ k: 'lay', who: 'him', at: at + 18 }, { k: 'lean', n: tell, at: at + 18 });
    if (lie) out.push({ k: 'drip', at: at + 28 });
    return at + (lie ? 46 : 28);
  }
  function snuff(out: Beat[], at: number, who: 'him' | 'you', n: number): number {
    for (let k = 0; k < n && v[who] > 0; k++, at += 9) out.push({ k: 'snuff', who, n: --v[who], at });
    return at;
  }
  function resolve(out: Beat[], at: number, call: boolean): void {
    const R = v.round, mine = R.yours!, c = R.his, stake = R.stake, w = beats(mine, c);
    let lost: 'him' | 'you' | null = null;
    rounds++;
    if (call) out.push({ k: 'call', who: 'you', n: R.cheat ? 1 : 0, at });
    reads = !R.drip && w > 0 ? reads + 1 : 0;
    if (call && R.cheat) {
      say(out, at, ++caught === 1 ? 'caught1' : 'caught2', true);
      at = snuff(out, at + 12, 'him', stake + CAUGHT); pot = 0; lost = 'him';
    } else {
      if (call) { say(out, at, 'wrong', true); at = snuff(out, at + 12, 'you', T.wrong); }
      if (w === 0) pot = stake; else { lost = w > 0 ? 'him' : 'you'; pot = 0; at = snuff(out, at + 6, lost, stake); }
    }
    at += 14;
    v.hand = v.hand.filter((x) => x !== mine); v.burnt.you.push(mine);
    out.push({ k: 'burn', who: 'you', card: mine, at });
    if (!R.cheat) { v.his = v.his.filter((x) => x !== c); v.burnt.him.push(c); }   /* a cheated card was lying there already */
    out.push({ k: 'burn', who: 'him', card: c, at });
    at += 8;
    if (v.him <= 0 || v.you <= 0) return end(out, at, v.him <= 0 && v.you > 0);
    if (h === 0 && i === 0) say(out, at, 'look');
    else if (reads === 3) say(out, at, 'read');
    else if (v.him <= 3 && !dimHim) { dimHim = true; say(out, at, 'dimHim', true); }
    else if (v.you <= 3 && !dimYou) { dimYou = true; say(out, at, 'dimYou', true); }
    else if (lost === 'you' && stake >= 2) say(out, at, 'mine');
    else if (rounds % 5 === 0) say(out, at, 'hm');
    if (++i === 9) {
      if (++h === HANDS) return end(out, at, v.you > v.him);
      i = 0; pot = 0; cheats = T.cheats; v.hand = NINE.slice(); v.his = NINE.slice(); v.burnt.you.length = 0; v.burnt.him.length = 0;
      out.push({ k: 'deal', at }); at += 24;
    }
    start(out, at);
  }
  function end(out: Beat[], at: number, win: boolean): void {
    v.over = win ? 'win' : 'lose';
    out.push({ k: v.over, at });
  }
  function pick(card: number): Beat[] {
    if (v.over || waiting || !v.hand.includes(card)) return [];
    v.round.yours = card;
    const out: Beat[] = [{ k: 'pick', who: 'you', card, at: 0 }, { k: 'flip', who: 'you', card, at: 22 }, { k: 'flip', who: 'him', card: v.round.his, at: 25 }];
    if (h > 0) { waiting = true; out.push({ k: 'call', at: 36 }); } else resolve(out, 50, false);
    return out;
  }
  function answer(call: boolean): Beat[] {
    if (!waiting) return [];
    waiting = false;
    const out: Beat[] = [];
    resolve(out, call ? 0 : 14, call);
    return out;
  }
  start([], 0);
  return v;
}

/** the bot tier plays for you: his eyes, and the wax. It never needs to call (that tier has no cheats) */
export function botPick(v: Vigil): number {
  const { hand, his, round: { stake, tell, drip } } = v;
  const match = stake >= 3 ? 0.85 : stake === 2 ? 0.55 : 0.2, s = hand.slice().sort((a, b) => a - b);
  if (drip) return s[Math.round(match * (s.length - 1))];
  const z = tell + 1, there = his.filter((c) => zone(c) === z), top = there.length ? Math.max(...there) : 9;
  if (top === 9 && z === 2 && hand.includes(1) && there.length === 1) return 1;
  const win = s.filter((c) => beats(c, top) > 0);
  if (win.length && (stake >= 2 || win[0] - top < 2)) return win[0];
  return s.find((c) => c !== 1) ?? s[0];
}
