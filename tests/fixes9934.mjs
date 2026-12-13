/* WO-K1 exo/draedon kit: heal cooldown, hp sync, strip slow, line graze. */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boot } from './lib/page.mjs';
const { w, NEU, tap, errs } = boot();
const stepExo = n => { for (let i = 0; i < n; i++) NEU.exo.step(1 / 60); };
const stepDraedon = n => { for (let i = 0; i < n; i++) NEU.draedon.step(1 / 60); };
const src = f => readSrc(new URL('../js/' + f, import.meta.url), 'utf8');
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
  NEU.exo.close(); NEU.exo.open(); NEU.exo.pick('thanatos');
  const exoKit = NEU.kitLive;            /* Exo's kit persists across pick(); keep its handle */
  NEU.exo.hurtPlayer(2);
  assert.equal(NEU.exo.state.playerHp, 4, 'exo took 2');
  heal();
  assert.equal(NEU.exo.state.playerHp, 6, 'exo heal reaches host');
  NEU.exo.hurtPlayer(2);
  heal();
  assert.equal(NEU.exo.state.playerHp, 4, 'exo cooldown holds');
  tap('c');                       /* close the strip left open by the blocked heal */
  NEU.exo.god(true); stepExo(60); NEU.exo.god(false);
  for (let i = 0; i < 5; i++) NEU.kitLive.graze({ x: 510, y: 390, r: 4, grazed: false });
  heal();
  assert.equal(NEU.exo.state.playerHp, 6, 'exo heal after graze credits');

  /* 3 draedon wiring */
  NEU.draedon.close(); NEU.draedon.open();
  NEU.draedon.hurt(2);
  assert.equal(NEU.draedon.state.playerHp, 4, 'draedon took 2');
  heal();
  assert.equal(NEU.draedon.state.playerHp, 6, 'draedon heal reaches host');
  NEU.cheat.god = true; stepDraedon(120); NEU.cheat.god = false;  /* clear 60-frame i-frames */
  NEU.draedon.hurt(2);
  heal();
  assert.equal(NEU.draedon.state.playerHp, 4, 'draedon cooldown holds');
  tap('c');                       /* close strip left open by the blocked heal */
  NEU.cheat.god = true; stepDraedon(60); NEU.cheat.god = false;
  for (let i = 0; i < 5; i++) NEU.kitLive.graze({ x: 510, y: 390, r: 4, grazed: false });
  heal();
  assert.equal(NEU.draedon.state.playerHp, 6, 'draedon heal after graze credits');

  /* 4 strip slows the fight (Exo) */
  NEU.exo.close(); NEU.exo.open(); NEU.exo.pick('thanatos'); NEU.exo.god(true);
  const f0 = NEU.exo.state.frame;
  tap('c'); stepExo(60);
  const slowDelta = NEU.exo.state.frame - f0;
  assert.ok(slowDelta <= 14, 'strip slows to 0.2x, got ' + slowDelta);
  tap('c');
  const f1 = NEU.exo.state.frame;
  stepExo(60);
  assert.equal(NEU.exo.state.frame - f1, 60, 'closed strip runs full speed');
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

  /* 6 exo graze wiring: scan a horizontal hazard across the soul band */
  NEU.exo.close(); NEU.exo.open(); NEU.exo.pick('thanatos'); NEU.exo.god(true);
  const hz = { x: -5000, y: 0, len: 20000 };
  NEU.thanatosAtk.hazard = () => hz;
  const tp0 = exoKit.tp;   /* §2 graze credits left TP in the persisted kit */
  let grazed = false;
  for (let y = 0; y <= 1200; y += 2) {
    hz.y = y; stepExo(1);
    if (exoKit.tp > tp0) { grazed = true; break; }
  }
  NEU.exo.god(false);
  assert.ok(grazed, 'exo grazed the hazard line');
  assert.ok(Math.abs(exoKit.tp - tp0 - 8 / 250) < 1e-9, 'exo graze is one award');

  /* 7 draedon graze wiring: haz/vulnerableNow are fight-module locals, not
     stubbable from outside; pin the call site instead (allowed fallback). */
  const bd = src('act4/boss-draedon.js');
  assert.ok(/if \(vulnerableNow\(\)\)[\s\S]{0,120}kit\.grazeLine\(haz\)/.test(bd),
    'draedon grazes only in the vulnerable window');

  /* wiring pins */
  const be = src('act4/boss-exo.js');
  assert.ok(be.indexOf('kit.hp = playerHp') >= 0, 'exo hp sync');
  assert.ok(be.indexOf('dt *= kit.slow') >= 0, 'exo strip slow');
  assert.ok(be.indexOf('kit.grazeLine(h)') >= 0, 'exo line graze');
  assert.ok(bd.indexOf('kit.hp = playerHp') >= 0, 'draedon hp sync');
  assert.ok(bd.indexOf('dt *= kit.slow') >= 0, 'draedon strip slow');
  assert.ok(src('core/kit.js').indexOf('grazeLine: grazeLine') >= 0, 'grazeLine exported');

  assert.deepEqual(errs, []);
  console.log('ALL PASS (WO-K1 exo draedon kit)');
} finally { w.close(); }
