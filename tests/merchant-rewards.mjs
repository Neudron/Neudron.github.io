/* merchant-rewards.mjs — Work order G: encore entry, idempotent rewards, Heart of Credit.
   Run: node tests/merchant-rewards.mjs
   jsdom, whole page (tests/lib/page.mjs). rhythm.open is stubbed: Work order A owns it. */
import { boot as bootPage } from './lib/page.mjs';
import { boot as bootDgn, arena } from './lib/dgnpolt.mjs';

let pass = 0, fail = 0;
const ok = (n, c, why) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (why !== undefined ? ' -> ' + JSON.stringify(why) : ''))); };

const TIERS = ['bot', 'easy', 'medium', 'hard', 'vhard', 'ultrakill', 'finalbreath'];
const PLAYER = [12, 9, 6, 5, 4, 3, 1], SCAL = [16, 12, 8, 7, 6, 4, 1], BULLET = [6, 5, 3, 3, 2, 2, 1];
const snap = (N) => { const o = JSON.parse(N.save.serialise()); delete o.stamp; o.items.sort(); return JSON.stringify(o); }; /* inventory is a set: order of grants is not state */
const heart = (N, on) => { if (on) N.save.give('heart_of_credit'); };
const fresh = (o) => { const t = bootPage(o); t.NEU.save.wipe(); return t; };

console.log('\n1. items');
{
  const I = fresh().NEU.items, c = I.get('counterfoil'), h = I.get('heart_of_credit');
  ok('counterfoil is the unique arc melee {9, .36, 68}, price 0',
    !!c && c.kind === 'melee' && c.fx === 'arc' && c.stats.dmg === 9 && c.stats.cd === 0.36 && c.stats.r === 68 && c.price === 0 && c.sell === 0 &&
    I.list('melee').filter(x => x.id === 'counterfoil').length === 1);
  ok('heart_of_credit is a free key item', !!h && h.kind === 'key' && h.price === 0 && h.sell === 0);
  ok('neither is sold in the shop rows', !I.all.some(x => (x.id === 'counterfoil' || x.id === 'heart_of_credit') && x.price > 0));
}

console.log('\n2. NEU.boss.withHeart / playerHp');
for (const withHeart of [false, true]) {
  const { NEU } = fresh(); heart(NEU, withHeart);
  const rows = TIERS.map((id, i) => { NEU.diff.set(id); NEU.diff.begin(); return NEU.boss.playerHp(6) === PLAYER[i] + (withHeart ? 1 : 0); });
  ok('playerHp per tier, heart=' + withHeart, rows.every(Boolean), rows);
  ok('withHeart: zero stays zero, positives gain exactly the item', NEU.boss.withHeart(0) === 0 && NEU.boss.withHeart(5) === 5 + (withHeart ? 1 : 0));
}

console.log('\n3. HP owners, every tier, with and without the heart');
const key = (w, k, t) => w.dispatchEvent(new w.KeyboardEvent(t || 'keydown', { key: k, bubbles: true, cancelable: true }));
for (const withHeart of [false, true]) for (let i = 0; i < 7; i++) {
  const add = withHeart ? 1 : 0, tag = TIERS[i] + (withHeart ? '+heart' : '');
  const t = fresh(), N = t.NEU; heart(N, withHeart); N.diff.set(TIERS[i]);
  N.scal.invincible(true); N.scal.open();
  ok('scal ' + tag + ' starts at ' + (SCAL[i] + add), N.scal.php === SCAL[i] + add, N.scal.php);
  N.scal.setHp(0); N.scal.heal();
  ok('scal heal clamps to the same cap ' + tag, N.scal.php === SCAL[i] + add, N.scal.php);
  N.scal.close();
  N.bullet.open({ endless: false }); t.pump(2);
  ok('bullet ' + tag + ' starts at ' + (BULLET[i] + add), N.bullet.hp === BULLET[i] + add, N.bullet.hp);
  N.bullet.close();
  N.exo.open(); N.exo.pick('thanatos');
  ok('exo ' + tag + ' playerHp and published pmax', N.exo.state.playerHp === PLAYER[i] + add && N.exo.state.pmax === PLAYER[i] + add, [N.exo.state.playerHp, N.exo.state.pmax]);
  N.exo.close && N.exo.close();
  N.draedon.open();
  ok('draedon ' + tag + ' playerHp and published pmax', N.draedon.state.playerHp === PLAYER[i] + add && N.draedon.state.pmax === PLAYER[i] + add, [N.draedon.state.playerHp, N.draedon.state.pmax]);
  N.draedon.close && N.draedon.close();
}
{
  /* ares / twins: dying restarts the local fight at once, on a non-medium tier too */
  for (const [id, atk, tier] of [['ares', 'aresAtk', 'ultrakill'], ['twins', 'twinsAtk', 'hard'], ['ares', 'aresAtk', 'medium']]) {
    const t = fresh(), N = t.NEU; heart(N, true); N.diff.set(tier);
    N.exo.open(); N.exo.pick(id);
    for (let k = 0; k < 3; k++) N.exo.step(1 / 60);
    N[atk].phase(6);
    const cap = N.exo.state.playerHp;
    for (let k = 0; k < cap; k++) N.exo.hurtPlayer(1);
    ok(id + ' on ' + tier + ': death resets the local fight (tier back to 1)', N[atk].tier() === 1, N[atk].tier());
    ok(id + ' on ' + tier + ': hp back at the cap', N.exo.state.playerHp === cap, [N.exo.state.playerHp, cap]);
  }
}
{
  const N = fresh().NEU; N.cards.open();
  ok('cards baseline: 15 / 15 / disp 15', N.cards.state().you.hp === 15 && N.cards.state().mage.hp === 15 && N.cards.state().disp.you === 15);
  const M = fresh().NEU; heart(M, true); M.cards.open();
  const s = M.cards.state();
  ok('cards with heart: you 16, disp.you 16, Mage still 15', s.you.hp === 16 && s.disp.you === 16 && s.mage.hp === 15, [s.you.hp, s.disp.you, s.mage.hp]);
  s.you.hp = 14; s.mage.hp = 14; s.you.hand = ['HEAL', 'HEAL']; s.mage.hand = ['DEFEND']; M.cards.play(0);
  ok('cards: heal caps the player at exactly 16, not 15', M.cards.state().you.hp === 16, M.cards.state().you.hp);
  const H = fresh().NEU; H.cards.open(); const hs = H.cards.state();
  hs.you.hp = 14; hs.you.hand = ['HEAL', 'HEAL']; hs.mage.hand = ['DEFEND']; H.cards.play(0);
  ok('cards baseline: heal still caps at 15', H.cards.state().you.hp === 15, H.cards.state().you.hp);
}

console.log('\n4. Neu\'s Final Breath: 1 becomes 2');
{
  const t = fresh(), N = t.NEU; N.diff.set('finalbreath'); N.bullet.open({ endless: false }); t.pump(2);
  ok('baseline bullet: one hit ends it', N.bullet.hp === 1 && N.bullet.hit() === true);
  N.bullet.close();
  const u = fresh(), M = u.NEU; heart(M, true); M.diff.set('finalbreath'); M.bullet.open({ endless: false }); u.pump(2);
  const dead = M.bullet.hit();
  ok('with heart: lose one HP and survive', dead === false && M.bullet.hp === 1, [dead, M.bullet.hp]);
  M.bullet.close();
  const json = M.save.serialise(), r = fresh(); r.NEU.save.deserialise(json); r.NEU.diff.set('finalbreath');
  r.NEU.bullet.open({ endless: false }); r.pump(2);
  ok('reload with the heart: starts at two again (retry too)', r.NEU.bullet.hp === 2, r.NEU.bullet.hp);
  r.NEU.bullet.close(); r.NEU.bullet.open({ endless: false }); r.pump(2);
  ok('retry: two again', r.NEU.bullet.hp === 2, r.NEU.bullet.hp);
  r.NEU.bullet.close();
  const q = fresh(), Q = q.NEU; heart(Q, true); Q.diff.set('finalbreath'); Q.exo.open(); Q.exo.pick('thanatos');
  Q.exo.hurtPlayer(1);
  ok('exo: one hit does not reset at two', Q.exo.state.playerHp === 1, Q.exo.state.playerHp);
  const s = fresh(), S = s.NEU; heart(S, true); S.diff.set('finalbreath'); S.scal.invincible(true); S.scal.open();
  ok('scal Final Breath with heart is 2, no heal granted', S.scal.php === 2, S.scal.php);
  S.scal.invincible(false);
  const died = S.scal.hurtSoul();
  ok('scal: lose one HP and survive at Final Breath', died === false && S.scal.php === 1 && S.scal.running, [died, S.scal.php]);
  const s2 = fresh(), S2 = s2.NEU; S2.diff.set('finalbreath'); S2.scal.open();
  ok('scal baseline Final Breath: one hit ends it', S2.scal.php === 1 && S2.scal.hurtSoul() === true);
  const d = fresh(), D = d.NEU; heart(D, true); D.diff.set('finalbreath'); D.draedon.open(); D.draedon.hurt(1);
  ok('draedon: lose one HP and survive at Final Breath', D.draedon.state.playerHp === 1, D.draedon.state.playerHp);
}

console.log('\n5. dungeon cap counted once, chamber borrow restored');
for (const withHeart of [false, true]) {
  const w = bootDgn(), N = w.NEU; N.save.wipe();
  if (withHeart) N.save.give('heart_of_credit');
  N.save.flag('dgn_heart_1', 1); N.save.flag('dgn_heart_2', 1);
  const cap = 6 + 2 + (withHeart ? 1 : 0);
  N.plat.open('d0'); const L = N.plat.level0();
  ok('d0 live cap = 6 + crystals + heart (' + cap + ')', L.hp === cap && N.plat.hero().hp === cap, [L.hp, N.plat.hero().hp]);
  const x = arena(w, { tier: 'finalbreath' });
  const inside = x.plat.level0().hp;
  ok('chamber on Final Breath: ' + (1 + (withHeart ? 1 : 0)), inside === 1 + (withHeart ? 1 : 0), inside);
  x.dgnPolt.abort();
  ok('leaving the chamber restores the dungeon cap', x.plat.level0().hp === cap, x.plat.level0().hp);
}

console.log('\n5b. t0 tutorial live cap');
for (const withHeart of [false, true]) {
  const w = bootDgn(), N = w.NEU; N.save.wipe(); if (withHeart) N.save.give('heart_of_credit');
  N.plat.open('t0'); const L = N.plat.level0();
  ok('t0 cap ' + (withHeart ? 7 : 6) + ' for hero and kit', L.hp === (withHeart ? 7 : 6) && N.plat.hero().hp === L.hp && (!L.kit || L.kit.maxHp === L.hp), [L.hp, N.plat.hero().hp, L.kit && L.kit.maxHp]);
}

console.log('\n6. rewards: settleEncore / reconcile');
const MR = (N) => N.merchantRewards;
{
  const { NEU: N } = fresh();
  ok('merchantRewards API', ['settleEncore', 'reconcile', 'songsCleared', 'markSongCleared', 'trim', 'setTrim', 'receipt'].every(k => typeof MR(N)[k] === 'function'));
  const none = snap(N);
  const r0 = MR(N).settleEncore({ tier: 'hard', peakStylePct: 500, scored: false });
  ok('free play before any clear writes nothing', snap(N) === none && !N.save.has('counterfoil') && !N.save.has('heart_of_credit') && !!r0, r0);
  MR(N).settleEncore({ tier: 'hard', peakStylePct: 350, scored: true });
  ok('first scored clear: both items, cosmetic unlocked, best', N.save.has('counterfoil') && N.save.has('heart_of_credit') && N.save.flagged('merchant_encore_clear') &&
    N.save.best('merchant_encore_style_hard') === 350 && MR(N).trim() === 'classic', [N.save.items(), N.save.best('merchant_encore_style_hard')]);
  ok('exactly one of each item', N.save.items().filter(x => x === 'counterfoil').length === 1 && N.save.items().filter(x => x === 'heart_of_credit').length === 1);
  const after = snap(N);
  MR(N).settleEncore({ tier: 'hard', peakStylePct: 350, scored: true });
  MR(N).reconcile(); MR(N).reconcile();
  ok('repeat confirm / return-to-stall / reconcile leave the save byte-identical', snap(N) === after);
  MR(N).settleEncore({ tier: 'hard', peakStylePct: 200, scored: true });
  ok('lower peak keeps the best', N.save.best('merchant_encore_style_hard') === 350);
  MR(N).settleEncore({ tier: 'hard', peakStylePct: 410, scored: true });
  ok('higher peak raises the best, items unchanged', N.save.best('merchant_encore_style_hard') === 410 && N.save.items().filter(x => x === 'counterfoil').length === 1);
  const before = snap(N);
  MR(N).settleEncore({ tier: 'hard', peakStylePct: 999, scored: false });
  ok('free play after a clear writes nothing (not even best)', snap(N) === before);
  MR(N).setTrim('gilt'); ok('trim persists Gilt', MR(N).trim() === 'gilt' && N.save.flagged('merchant_trim'));
  const j = N.save.serialise(); N.save.wipe(); N.save.deserialise(j);
  ok('save round trip keeps rewards and trim', N.save.has('counterfoil') && MR(N).trim() === 'gilt' && N.save.best('merchant_encore_style_hard') === 410);
  const done = snap(N); MR(N).reconcile();
  ok('reconcile after import is a no-op', snap(N) === done);
}
{
  /* interrupted grants converge to the identical inventory */
  const A = fresh().NEU; MR(A).settleEncore({ tier: 'medium', peakStylePct: 300, scored: true });
  const reference = snap(A);
  for (const gone of [['counterfoil'], ['heart_of_credit'], ['counterfoil', 'heart_of_credit']]) {
    const B = fresh().NEU; MR(B).settleEncore({ tier: 'medium', peakStylePct: 300, scored: true });
    for (const g of gone) B.save.take(g);
    B.save.deserialise(B.save.serialise());
    MR(B).reconcile();
    ok('crash with ' + gone.join('+') + ' missing converges', snap(B) === reference);
  }
  const C = fresh().NEU; C.save.flag('merchant_encore_clear', { tier: 'medium', peak: 300 }); MR(C).reconcile();
  ok('receipt alone (no items, no best) reconciles to the full state', snap(C) === reference);
  const D = fresh().NEU; D.save.flag('merchant_encore_clear', 1); MR(D).reconcile();
  ok('legacy truthy receipt still grants both items', D.save.has('counterfoil') && D.save.has('heart_of_credit'));
}
{
  const { NEU: N } = fresh();
  ok('songsCleared starts at 0', MR(N).songsCleared() === 0);
  MR(N).markSongCleared(1); MR(N).markSongCleared(0); MR(N).markSongCleared(9);
  ok('markSongCleared is a monotonic max clamped to 0..3', MR(N).songsCleared() === 3);
}

console.log('\n7. Counterfoil is a real weapon');
{
  const press = (w, k, t) => w.dispatchEvent(new w.KeyboardEvent(t || 'keydown', { key: k, bubbles: true, cancelable: true }));
  const swing = (N, w, id) => {
    N.save.give(id); if (id !== 'blade') ok('equip ' + id, N.save.equip('melee', id));
    N.scal.invincible(true); N.scal.open();
    N.scal.arm(N.scal.px, N.scal.py, N.scal.px, N.scal.py - 24);
    const h0 = N.scal.hp; press(w, 'z'); N.scal.simulate(0.05); press(w, 'z', 'keyup'); N.scal.simulate(0.2);
    const d = h0 - N.scal.hp; N.scal.close(); return d;
  };
  const a = fresh(), b = fresh();
  const base = swing(a.NEU, a.w, 'blade'), cf = swing(b.NEU, b.w, 'counterfoil');
  ok('Scal melee path: blade ' + base + ', counterfoil ' + cf + ' (9 vs 6 base)', base > 0 && cf === base * 9 / 6, [base, cf]);
  const k = fresh(), K = k.NEU; K.merchantRewards.settleEncore({ tier: 'medium', peakStylePct: 100, scored: true });
  ok('the grant does not auto-replace gear', K.save.has('counterfoil') && K.save.equipped('melee') === 'blade', K.save.equipped('melee'));
}

console.log('\n8. stall: encore entry');
const stall = (setup) => {
  const t = fresh(), N = t.NEU;
  const calls = { rhythm: [], handover: 0 };
  N.rhythm = Object.assign(N.rhythm || {}, { open: (o) => { calls.rhythm.push(o); } });
  setup && setup(N);
  N.engine.enter('d1_street', 'fire'); t.pump(2);
  const m = N.engine.api.ents().find(e => e.look === 'merchant');
  return { t, N, calls, talk: () => m.run(N.engine.api), rows: () => [...t.doc.querySelectorAll('#shopBoard .shop__row b')].map(b => b.textContent.replace(/\s+/g, ' ').trim()) };
};
const axeDone = (N) => { N.save.give('axe'); N.quest.mark('a4_axe'); };
{
  const s = stall(axeDone); s.talk();
  ok('legacy axe: the stall opens at the encore offer', /PLAY ENCORE/.test(s.rows()[0]) && /LEAVE/.test(s.rows()[1]), s.rows());
  s.t.key('Enter'); s.t.pump(1);
  ok('PLAY ENCORE calls rhythm.open({song:3, mode:score})', s.calls.rhythm.length === 1 && s.calls.rhythm[0].song === 3 && s.calls.rhythm[0].mode === 'score', s.calls.rhythm);
  ok('the stall is closed and the room was not re-entered under the fight', s.N.shop.active === false && !s.N.engine.running);
}
{
  const s = stall(axeDone); s.talk(); s.t.key('ArrowDown'); s.t.key('Enter'); s.t.pump(1);
  ok('LEAVE declines: back on the board, nothing started', s.N.shop.active === true && s.calls.rhythm.length === 0 && s.rows().some(r => /AFTER HOURS/.test(r)), s.rows());
  s.N.shop.close();
  s.talk();
  ok('after declining, the next visit opens the plain board (flag recorded)', s.rows().length >= 5 && s.rows().some(r => /AFTER HOURS/.test(r)), s.rows());
  const id = [...s.t.doc.querySelectorAll('#shopBoard .shop__row')].findIndex(b => /AFTER HOURS/.test(b.textContent));
  for (let i = 0; i < id; i++) s.t.key('ArrowDown');
  s.t.key('Enter'); s.t.pump(1);
  ok('the After Hours row reopens the offer', /PLAY ENCORE/.test(s.rows()[0]), s.rows());
}
{
  const s = stall(); s.talk(); s.t.pump(1);
  ok('no axe: no After Hours row on the board', !s.rows().some(r => /AFTER HOURS/.test(r)), s.rows());
}
{
  const s = stall((N) => { axeDone(N); N.merchantRewards.settleEncore({ tier: 'medium', peakStylePct: 300, scored: true }); N.save.flag('merchant_encore_seen', 1); });
  s.talk(); s.t.pump(1);
  const id = [...s.t.doc.querySelectorAll('#shopBoard .shop__row')].findIndex(b => /AFTER HOURS/.test(b.textContent));
  for (let i = 0; i < id; i++) s.t.key('ArrowDown');
  s.t.key('Enter'); s.t.pump(1);
  ok('after a clear: SCORE ATTACK / FREE PLAY / Trim / LEAVE', /SCORE ATTACK/.test(s.rows()[0]) && /FREE PLAY/.test(s.rows()[1]) && /Trim: Classic/.test(s.rows()[2]) && /LEAVE/.test(s.rows()[3]), s.rows());
  s.t.key('ArrowDown'); s.t.key('ArrowDown'); s.t.key('Enter'); s.t.pump(1);
  ok('Trim toggles to Gilt at once and persists', /Trim: Gilt/.test(s.rows()[2]) && s.N.merchantRewards.trim() === 'gilt', s.rows());
  const before = snap(s.N);
  s.t.key('ArrowUp'); s.t.key('Enter'); s.t.pump(1);
  ok('FREE PLAY opens song 3 in free mode and writes nothing', s.calls.rhythm.length === 1 && s.calls.rhythm[0].mode === 'free' && snap(s.N) === before, s.calls.rhythm);
}
{
  /* three songs cleared, axe missing: resume the hand-over, never relaunch the duel */
  const s = stall((N) => { N.save.flag('tripping', 1); N.merchantRewards.markSongCleared(2); });
  let handed = 0; const real = s.N.shop.handover;
  s.N.shop.handover = (id, cb) => { handed++; real(id, cb); };
  s.talk(); s.t.pump(200, 50);
  ok('required clear without the axe resumes the hand-over', handed === 1 && s.N.save.has('axe') && s.N.quest.has('a4_axe'), [handed, s.N.save.items()]);
  ok('the duel was not relaunched', s.calls.rhythm.length === 0);
  ok('the resumed hand-over ends on the encore offer', /PLAY ENCORE/.test(s.rows()[0]), s.rows());
}
{
  /* axe owned, quest mark missing */
  const s = stall((N) => { N.save.give('axe'); N.merchantRewards.markSongCleared(2); });
  ok('precondition: quest not marked', !s.N.quest.has('a4_axe'));
  let cb = 0; s.N.shop.handover('axe', () => cb++);
  ok('handover with the axe already owned still marks a4_axe and calls back', s.N.quest.has('a4_axe') && cb === 1);
}

{
  /* the rhythm end hook's own path: handover keeps the plain board until the caller asks for the offer */
  const s = stall(); s.N.shop.open(1);
  s.N.shop.handover('axe', () => {}); s.t.pump(200, 50);
  ok('plain handover leaves the main board with an After Hours row', s.N.shop.active && s.rows().includes('BUY') && s.rows().some(r => /AFTER HOURS/.test(r)), s.rows());
  ok('shop.offer() then shows PLAY ENCORE once', s.N.shop.offer() === true && /PLAY ENCORE/.test(s.rows()[0]) && s.N.shop.offer() === false, s.rows());
}

console.log('\n9. debugger economy log (stub capture: NEU.debugger.log)');
{
  const t = fresh(), N = t.NEU;
  let logs = [];
  N.debugger = { log: (k, m) => logs.push(k + ':' + m) };
  const has = (s) => logs.some(x => x === s);
  for (let i = 0; i < 15; i++) N.save.addCoins(1);
  ok('coins throttled: 15x +1 -> one +10 summary', logs.filter(x => x.indexOf('economy:coins') === 0).length === 1 && has('economy:coins +10 x10 total=10'), logs);
  N.save.addCoins(25);
  ok('coins big delta flushes pending sum', has('economy:coins +30 x6 total=40'), logs);
  logs = [];
  N.save.give('bread'); N.save.give('bread');
  ok('give heal logs count', has('economy:give bread x1') && has('economy:give bread x2'), logs);
  N.save.take('bread');
  ok('take heal logs left', has('economy:take bread left=1'), logs);
  const n0 = logs.length;
  N.save.give('counterfoil'); N.save.give('counterfoil');
  ok('give unique logs once', has('economy:give counterfoil') && logs.filter(x => x === 'economy:give counterfoil').length === 1 && logs.length === n0 + 1, logs);
  N.save.equip('melee', 'counterfoil');
  ok('equip logs prev->new (unequip of prev)', has('economy:equip melee blade->counterfoil'), logs);
  N.save.addCoins(1000); logs = [];
  const d = N.items.get('scythe');
  ok('merchant buy logs item+price', N.shopkit.buy('scythe') === true && has('merchant:buy scythe ' + d.price + 'g'), logs);
  ok('merchant sell logs item+price', N.shopkit.sell('scythe') === true && has('merchant:sell scythe ' + d.sell + 'g'), logs);
  logs = [];
  const kit = N.kit.create({});
  for (let i = 0; i < 5; i++) {
    kit.addTp(1);
    kit.keydown('c'); kit.keydown('ArrowDown'); kit.keydown('z');
  }
  const tpLogs = logs.filter(x => x.indexOf('tp:spend') === 0);
  ok('tp spend throttled: 5 spends -> 1 summary', tpLogs.length === 1 && /tp:spend x5 250% last=brimstone/.test(tpLogs[0]), logs);
}

console.log('\n' + (fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASS (' + pass + ')'));
process.exit(fail ? 1 : 0);
