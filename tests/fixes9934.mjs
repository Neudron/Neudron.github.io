/* WO-K1 exo/draedon kit: heal cooldown, hp sync, strip slow, line graze. */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boot } from './lib/page.mjs';
import { mountExo } from './lib/exo-host.mjs';
const { w, NEU, tap, errs } = boot();
const exo = await mountExo(w);
const stepExo = n => { for (let i = 0; i < n; i++) NEU.exo.step(1 / 60); };
const pickExo = () => { NEU.exo.close(); NEU.exo.open(); NEU.exo.pick('thanatos'); stepExo(1); };
/* two hits, the i-frames between them waived */
const hurtExo = () => { for (let i = 0; i < 2; i++) { exo.h.sim.inv = 0; NEU.exo.hurtPlayer(); } stepExo(10); };   /* past the hit-stop */
const stepDraedon = n => { for (let i = 0; i < n; i++) NEU.draedon.step(1 / 60); };
const heal = () => { tap('c'); tap('z'); };
try {
  /* 1 heal cooldown, pure kit (P-WO400-04) */
  const F1 = { x: 100, y: 118, fx: 0, fy: -1, swings: [] };
  const kit = NEU.kit.create({ F: F1, maxHp: 6, healCd: 30, adapter: {} });
  kit.hp = 2; kit.keydown('c'); kit.keydown('z');
  assert.equal(kit.hp, 4, 'free heal +2');
  kit.hp = 2; if (!kit.stripOpen) kit.keydown('c'); kit.keydown('z');
  assert.equal(kit.hp, 2, 'cooldown blocks');
  kit.tick(29); if (!kit.stripOpen) kit.keydown('c'); kit.keydown('z');
  assert.equal(kit.hp, 2, 'still blocked at 29s');
  kit.tick(1.01); if (!kit.stripOpen) kit.keydown('c'); kit.keydown('z');
  assert.equal(kit.hp, 2, 'waiting alone does not recharge (P1-I fight-to-recharge)');
  for (let i = 0; i < 5; i++) kit.graze({ x: 110, y: 118, r: 4, grazed: false });
  if (!kit.stripOpen) kit.keydown('c'); kit.keydown('z');
  assert.equal(kit.hp, 4, 'heal after graze credits pay the cooldown down');

  /* 2 exo wiring */
  pickExo();
  const exoKit = NEU.kitLive;            /* Exo's kit persists across pick(); keep its handle */
  hurtExo();
  assert.equal(NEU.exo.state.playerHp, 4, 'exo took 2');
  heal(); stepExo(1);
  assert.equal(NEU.exo.state.playerHp, 6, 'exo heal reaches host');
  hurtExo();
  heal(); stepExo(1);
  assert.equal(NEU.exo.state.playerHp, 4, 'exo cooldown holds');
  tap('c');                       /* close the strip left open by the blocked heal */
  NEU.exo.god(true); stepExo(60); NEU.exo.god(false);
  for (let i = 0; i < 5; i++) NEU.kitLive.graze({ x: exo.h.sim.F.x + 10, y: exo.h.sim.F.y, r: 4, grazed: false });
  heal(); stepExo(1);
  assert.equal(NEU.exo.state.playerHp, 6, 'exo heal after graze credits');

  /* 3 draedon wiring */
  NEU.draedon.close(); NEU.draedon.open();
  NEU.draedon.hurt(2);
  assert.equal(NEU.draedon.state.playerHp, 4, 'draedon took 2');
  heal();
  assert.equal(NEU.draedon.state.playerHp, 6, 'draedon heal reaches host');
  stepDraedon(1);
  assert.equal(exo.dr.sim.hp, 6, 'draedon hp sync');
  NEU.cheat.god = true; stepDraedon(120); NEU.cheat.god = false; stepDraedon(1);  /* clear the i-frames */
  NEU.draedon.hurt(2);
  heal();
  assert.equal(NEU.draedon.state.playerHp, 4, 'draedon cooldown holds');
  tap('c');                       /* close strip left open by the blocked heal */
  NEU.cheat.god = true; stepDraedon(60);
  for (let i = 0; i < 5; i++) NEU.kitLive.graze({ x: exo.dr.sim.F.x + 10, y: exo.dr.sim.F.y, r: 4, grazed: false });
  heal();
  assert.equal(NEU.draedon.state.playerHp, 6, 'draedon heal after graze credits');
  NEU.cheat.god = false;

  /* 4 strip slows the fight (Exo) */
  pickExo(); NEU.exo.god(true);
  const f0 = exo.h.sim.t;
  tap('c'); stepExo(60);
  const slowDelta = exo.h.sim.t - f0;
  assert.ok(slowDelta > 0 && slowDelta <= 14, 'strip slows to 0.2x, got ' + slowDelta);
  tap('c');
  const f1 = exo.h.sim.t;
  stepExo(60);
  assert.ok(exo.h.sim.t - f1 >= 59, 'closed strip runs full speed');
  NEU.exo.god(false);

  /* 5 graze, pure kit */
  const F2 = { x: 100, y: 114, fx: 0, fy: -1, swings: [] };
  const line = { x: 50, y: 100, a: 0, len: 200 };
  const k2 = NEU.kit.create({ F: F2, maxHp: 6, adapter: {} });
  assert.equal(k2.grazeLine(line), true, 'near pass grazes');
  assert.ok(Math.abs(k2.tp - 8 / 250) < 1e-9, 'one graze award');
  assert.equal(k2.grazeLine(line), false, 'one pass pays once');
  F2.y = 400; k2.grazeLine(line);
  F2.y = 114;
  assert.equal(k2.grazeLine(line), true, 're-arms after leaving');
  F2.x = 100 - 14 * Math.SQRT1_2; F2.y = 100 + 14 * Math.SQRT1_2;
  assert.equal(k2.grazeLine({ x: 0, y: 0, a: Math.PI / 4, len: 300 }), true, 'diagonal line grazes');

  /* 6 exo graze wiring: a beam that passes just over the soul pays once; the script is stopped so nothing else flies */
  pickExo(); NEU.exo.god(true);
  const sim = exo.h.sim;
  sim.threads = []; sim.lock = false; stepExo(1);
  const tp0 = sim.kit.tp;
  sim.add({ k: 'beam', x: sim.F.x - 200, y: sim.F.y - 14, a: 0, len: 400, w: 4, warn: 0, on: 30 });
  stepExo(10);
  NEU.exo.god(false);
  assert.ok(Math.abs(sim.kit.tp - tp0 - 8 / 250) < 1e-9, 'exo graze is one award');

  /* 7 draedon: the strip slows his fight too, and a beam passing over the soul pays one graze */
  NEU.draedon.close(); NEU.draedon.open(); NEU.draedon.god(true); stepDraedon(1);
  const dr = exo.dr.sim, d0 = dr.t;
  tap('c'); stepDraedon(60);
  assert.ok(dr.t - d0 > 0 && dr.t - d0 <= 14, 'draedon strip slow, got ' + (dr.t - d0));
  tap('c');
  dr.threads = []; dr.lock = false; stepDraedon(1);
  const dtp = dr.kit.tp;
  dr.add({ k: 'beam', x: dr.F.x - 200, y: dr.F.y - 14, a: 0, len: 400, w: 4, warn: 0, on: 30 });
  stepDraedon(10);
  NEU.draedon.god(false);
  assert.ok(Math.abs(dr.kit.tp - dtp - 8 / 250) < 1e-9, 'draedon graze is one award');

  /* 8 hearts follow the tier, the heart of credit adds one, and that one saves you at Final Breath */
  const HEARTS = [12, 9, 6, 5, 4, 3, 1], tiers = NEU.diff.list();
  assert.equal(tiers.length, HEARTS.length);
  for (const extra of [0, 1]) {
    if (extra) NEU.save.give('heart_of_credit');
    tiers.forEach((id, i) => {
      NEU.diff.set(id); pickExo();
      assert.deepEqual([NEU.exo.state.playerHp, NEU.exo.state.pmax], [HEARTS[i] + extra, HEARTS[i] + extra], 'exo hearts on ' + id + ' +' + extra);
      NEU.exo.close(); NEU.draedon.close(); NEU.draedon.open();
      assert.deepEqual([NEU.draedon.state.playerHp, NEU.draedon.state.pmax], [HEARTS[i] + extra, HEARTS[i] + extra], 'draedon hearts on ' + id + ' +' + extra);
      NEU.draedon.close();
    });
    NEU.diff.set('finalbreath'); pickExo();
    exo.h.sim.inv = 0; NEU.exo.hurtPlayer();
    assert.deepEqual([exo.h.sim.hp, exo.h.sim.dead], [extra, !extra], 'exo: one hit at Final Breath +' + extra);
    NEU.exo.close(); NEU.draedon.open(); stepDraedon(1);
    exo.dr.sim.inv = 0; NEU.draedon.hurt(1);
    assert.deepEqual([exo.dr.sim.hp, exo.dr.sim.dead], [extra, !extra], 'draedon: one hit at Final Breath +' + extra);
    NEU.draedon.close();
  }

  assert.deepEqual(errs, []);
  console.log('ALL PASS (WO-K1 exo draedon kit)');
} finally { w.close(); }
