/* vigil.mjs — the mage's card duel on the rules alone (js/mage/rules.ts): I beats IX, a tie rolls over, cheats only with a burnt card, calls,
   and six ways of playing land where the table says.
   Run: node tests/vigil.mjs */
import { newVigil, beats, zone, TIERS, CAUGHT, botPick } from '../js/mage/rules.ts';
import { JSDOM } from 'jsdom';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSrc } from './lib/src.mjs';
import { installGfxStub } from './lib/gfx-stub.mjs';
import { mountMage } from '../js/mage/index.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (extra !== undefined ? '  -> ' + extra : ''))); };
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MEDIUM = 2;

const match = (s) => (s >= 3 ? 0.85 : s === 2 ? 0.55 : 0.2), byStake = (v) => { const s = [...v.hand].sort((a, b) => a - b); return s[Math.round(match(v.round.stake) * (s.length - 1))]; };
const eyes = (v) => botPick({ hand: v.hand, his: v.his, round: { ...v.round, drip: false } });
const BOTS = {
  random: { pick: (v, r) => v.hand[(r() * v.hand.length) | 0] },
  highest: { pick: (v) => Math.max(...v.hand) },
  stake: { pick: byStake },
  eyes: { pick: eyes },
  wax: { pick: botPick },
  calls: { pick: botPick, call: (v) => v.burnt.him.includes(v.round.his) },
};
function game(bot, seed, tier, extra = 0) {
  const v = newVigil(seed, tier, extra), r = rng(seed ^ 0x55aa);
  for (let n = 0; !v.over && n < 100; n++) { const out = v.pick(bot.pick(v, r)); if (out.at(-1)?.k === 'call') v.answer(!!bot.call?.(v)); }
  return v.over === 'win';
}
const rate = (bot, tier, n = 4000) => { let w = 0; for (let i = 0; i < n; i++) w += game(bot, i * 7919 + 1, tier); return 100 * w / n; };
const lay = (v, card) => { const out = v.pick(card); if (out.at(-1)?.k === 'call') out.push(...v.answer(false)); return out; };

console.log('\n1. rules');
ok('I beats IX', beats(1, 9) === 1 && beats(9, 1) === -1 && beats(9, 8) === 1 && beats(4, 4) === 0);
{
  let tie = null;
  for (let s = 1; s < 200 && !tie; s++) { const v = newVigil(s, MEDIUM), c = v.round.his, st = v.round.stake; lay(v, c); if (v.you === 15 && v.him === 18) tie = { st, next: v.round.stake }; }
  ok('a tie leaves the stake and adds the next', tie && tie.next === tie.st + 2, JSON.stringify(tie));
}
{
  let cheats = 0, bad = 0, first = 0;
  for (let s = 1; s < 400; s++) {
    const v = newVigil(s, 3); let round = 0;
    while (!v.over && round < 60) { const R = v.round; if (R.cheat) { cheats++; if (!v.burnt.him.includes(R.his) || R.stake < 2) bad++; if (round < 9) first++; } else if (!v.his.includes(R.his)) bad++; if (!R.drip && R.tell !== zone(R.his) - 1) bad++; if (round < 9 && R.drip) first++; lay(v, botPick(v)); round++; }
  }
  ok('he cheats only with a card already burnt', cheats > 50 && bad === 0, cheats + ' cheats, ' + bad + ' bad');
  ok('first hand: no lie, no cheat', first === 0, first);
}
{
  let caught = null, wrong = null;
  for (let s = 1; s < 400 && !(caught && wrong); s++) {
    const v = newVigil(s, MEDIUM);
    while (!v.over) {
      const R = v.round, you = v.you, him = v.him, out = v.pick(botPick(v));
      if (out.at(-1)?.k !== 'call') continue;
      if (R.cheat && !caught) { v.answer(true); caught = { lost: him - v.him, want: R.stake + CAUGHT, you: you - v.you }; break; }
      if (!R.cheat && !wrong && beats(R.yours, R.his) === 0) { v.answer(true); wrong = { you: you - v.you, him: him - v.him }; break; }
      v.answer(false);
    }
  }
  ok('caught: he loses the stake and 2 more', caught && caught.lost === Math.min(caught.want, caught.lost) && caught.lost >= caught.want - CAUGHT && caught.you === 0, JSON.stringify(caught));
  ok('wrong call: you lose one', wrong && wrong.you === 1 && wrong.him === 0, JSON.stringify(wrong));
}
ok('heart of credit: one more candle', newVigil(1, MEDIUM, 1).you === 16 && newVigil(1, MEDIUM).you === 15);
ok('same seed, same game', JSON.stringify(newVigil(9, 3).round) === JSON.stringify(newVigil(9, 3).round));
{
  const v = newVigil(4, MEDIUM); let ends = 0, snuffs = 0;
  while (!v.over) for (const b of lay(v, botPick(v))) { if (b.k === 'win' || b.k === 'lose') ends++; if (b.k === 'snuff') snuffs++; }
  ok('one end, one beat per candle', ends === 1 && snuffs >= 15, ends + ' ends ' + snuffs + ' snuffs');
  ok('nothing after the end', v.pick(v.hand[0]).length === 0 && v.answer(true).length === 0);
}

console.log('\n2. the table: medium by the way you play');
for (const [name, want] of [['random', 11], ['highest', 21], ['stake', 43], ['eyes', 55], ['wax', 72], ['calls', 91]]) {
  const got = rate(BOTS[name], MEDIUM);
  ok(name + ' ' + want + '%', Math.abs(got - want) <= 3, got.toFixed(1));
}
console.log('\n3. a good player on every tier');
[[1, 96], [2, 91], [3, 90], [4, 87], [5, 82], [6, 75]].forEach(([tier, want]) => { const got = rate(BOTS.calls, tier); ok('tier ' + tier + ' ' + want + '%', Math.abs(got - want) <= 3, got.toFixed(1)); });
ok('tiers: bot plus six', TIERS.length === 7);

console.log('\n4. one reward, one death, heart of credit through NEU.cards');
{
  const boot = (heart) => {
    const w = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/', runScripts: 'outside-only' }).window;
    w.document.querySelectorAll('noscript').forEach((n) => n.remove());
    w.requestAnimationFrame = () => 1; w.cancelAnimationFrame = () => {};
    w.matchMedia = () => ({ matches: true, addListener() {}, addEventListener() {} });
    w.HTMLCanvasElement.prototype.getContext = () => null;
    for (const f of ['data/items.js', 'core/save.js', 'core/kernel.js', 'core/diff.js', 'core/boss.js', 'act4/shopkit.js']) w.eval(readSrc(path.join(ROOT, 'js', f), 'utf8'));
    installGfxStub(w, {});
    const NEU = w.NEU, calls = { surface: 0, calm: 0 };
    NEU.motion = { reduced: () => true };
    NEU.dungeon = { toSurface: () => { calls.surface++; }, calm: () => { calls.calm++; } };
    NEU.save.wipe();
    if (heart) NEU.save.give('heart_of_credit');
    Object.assign(globalThis, { document: w.document, addEventListener: w.addEventListener.bind(w) });
    mountMage(NEU);
    return { w, NEU, calls };
  };
  const playOut = ({ w, NEU }, seed, tier, pick) => {
    NEU.cards.open({ seed, tier });
    for (let i = 0; i < 20000 && NEU.cards.running(); i++) {
      const s = NEU.cards.state();
      if (s.vigil.over) return s.vigil.over;
      if (s.phase === 'pick') NEU.cards.play(s.vigil.hand.indexOf(pick(s.vigil)));
      else if (s.phase === 'call') w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', bubbles: true, cancelable: true }));
      NEU.cards.tick(100);
    }
    return null;
  };
  const lowest = (v) => Math.min(...v.hand);
  let won = null, lost = null;
  for (let s = 1; s < 200 && !won; s++) { const g = boot(true); if (playOut(g, s, 1, botPick) === 'win') won = { g, s }; }
  for (let s = 1; s < 200 && !lost; s++) { const g = boot(false); if (playOut(g, s, 6, lowest) === 'lose') lost = g; }
  ok('heart of credit adds one candle on NEU.cards', won && won.g.NEU.cards.state().vigil.you <= 16 && (() => { const g = boot(true); g.NEU.cards.open({ seed: 1, tier: 2 }); return g.NEU.cards.state().vigil.you === 16; })());
  won.g.NEU.cards.close(); won.g.NEU.cards.close();
  playOut(won.g, won.s, 1, botPick); won.g.NEU.cards.close();
  ok('one reward across win and replay', won.g.NEU.save.flagged('mage_beaten') && won.g.NEU.save.count('boss_key') === 1 && won.g.NEU.save.count('nova') === 1 && won.g.calls.surface === 0);
  lost.NEU.cards.close(); lost.NEU.cards.close();
  ok('one death on loss, no reward', lost.calls.surface === 1 && !lost.NEU.save.flagged('mage_beaten') && lost.NEU.save.count('boss_key') === 0);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
