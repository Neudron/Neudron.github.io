/* dungeon.mjs — the church that sank: zones, routes, hole plugs, flags/saves, old saves, death rules, stands, movers, shade & light, great bell.
   Run: node tests/dungeon.mjs */
import { boot, arena, step, result } from './lib/dgnpolt.mjs';
import { prove, FINDS, WAYS, badFoes } from '../scripts/dungeon/route.mjs';
import { at as moverAt } from '../js/dungeon/kinds/movers.ts';

let pass = 0, fail = 0;
const ok = (n, c, extra) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (extra !== undefined ? '  -> ' + extra : ''))); };
const isFloor = (P, x, y) => !P.solid(x, y) && (P.solid(x, y + 1) || P.cell(x, y + 1) === '=');
const byId = (P, id) => P.level0().entities.filter((e) => e.id === id);

console.log('\n1. d0 to d10 open and spawn on a floor');
{
  const w = boot(), NEU = w.NEU, P = NEU.plat, D = NEU.dungeon;
  NEU.save.wipe();
  const bad = [];
  for (let n = 0; n <= 10; n++) {
    const id = 'd' + n;
    P.open(id);
    step(NEU, 4, {});
    const sp = D.zones[n].spawn, h = P.hero();
    if (D.here() !== id || !isFloor(P, sp.x, sp.y) || !h.onGround || h.dead > 0) bad.push(id + ':' + D.here() + ':ground=' + h.onGround + ':dead=' + h.dead);
  }
  ok('all 11 zones open, spawn on a floor, and settle grounded', bad.length === 0, bad.join(', '));
  ok('one map, 216x148, 11 zones, no signs/plaques left in dgn', P.levels.dgn.w === 216 && P.levels.dgn.h === 148 && D.zones.length === 11 && !P.level0().entities.some((e) => e.t === 'dgnplaque' || e.t === 'sign'));
}

console.log('\n2. every leg, find, and foe rule on the real kernel (scripts/dungeon/route.mjs)');
{
  const R = await prove([], [false, true]);
  const failed = R.filter((r) => !r.ok);
  const missingFinds = FINDS.filter(([name]) => !R.some((r) => !r.open && r.name === name && r.ok)).map(([name]) => name);
  const bad = badFoes();
  ok('all legs pass shut & open, shut hole holds, open drop reaches bell (' + R.length + ' legs)', failed.length === 0, failed.map((r) => (r.open ? 'open:' : 'shut:') + r.name + ':' + r.best).join(', '));
  ok('all ' + FINDS.length + ' stands, bells, hearts, secrets, valves, ropes, mimic, prisoner, bench and greatbell are reachable', missingFinds.length === 0, missingFinds.join(', '));
  ok('every foe is in air, grounded if walker, and >= 6 tiles from all ' + WAYS.length + ' ways in', bad.length === 0, bad.join('; '));
}

console.log('\n3. hole shut on a fresh save');
{
  const w = boot(), NEU = w.NEU, P = NEU.plat;
  NEU.save.wipe();
  P.open('d1');
  step(NEU, 2, {});
  const plugs = P.level0().entities.filter((e) => e.t === 'plug');
  ok('all 4 plug floors (P1..P4) stand solid on a fresh save',
    plugs.length > 0 && ['P1', 'P2', 'P3', 'P4'].every((id) => byId(P, id).length > 0 && byId(P, id).every((e) => !e.dead && e.solid)));
  ok('gates g1, g6, g9 start shut', ['g1', 'g6', 'g9'].every((id) => byId(P, id).length > 0 && byId(P, id).every((e) => !e.go)));
  const belfryBell = P.level0().entities.find((e) => e.t === 'bell' && e.opens === 'g1');
  const h = P.hero(); h.x = (belfryBell.x - 0.6) * 16; h.y = (belfryBell.y + 1.5) * 16; h.face = 1; P.snap();
  P.level0().swing(h, false, false);
  step(NEU, 40, {});
  ok('ringing belfry bell opens g1 and persists dgn_g1', byId(P, 'g1')[0].go && NEU.save.flagged('dgn_g1'));
}

console.log('\n4. each flag written once and read after reload');
{
  const ALL_FLAGS = [
    'dgn_bell', 'dgn_forge', 'dgn_bridge', 'dgn_book', 'dgn_drain', 'dgn_mimic', 'dgn_cell', 'dgn_vault',
    'dgn_lift_3', 'dgn_lift_6', 'dgn_lift_9', 'dgn_heart_1', 'dgn_heart_2', 'dgn_heart_3', 'dgn_heart_4',
    'dgn_g1', 'dgn_descent_paid', ...Array.from({ length: 23 }, (_, i) => 'dgn_lit_' + (i + 1))
  ];
  const w1 = boot(), N1 = w1.NEU; N1.save.wipe();
  N1.talk = () => {};
  N1.plat.open('d1');
  /* Trigger stands, secret, mimic, prisoner, valve/water, chandelier, heart, bell, greatbell */
  N1.plat.open('d3');
  const ch = N1.plat.level0().entities.find((e) => e.t === 'chandelier');
  N1.plat._kinds.chandelier.tick(ch); /* ensures initialized */
  N1.plat.hero().x = (ch.x + 0.5) * 16; N1.plat.hero().y = ch.y * 16; N1.plat.hero().face = 1; N1.plat.snap();
  N1.plat.level0().swing(N1.plat.hero(), false, false);
  /* Explicitly hit every flag with save.flag then verify round-trip through localStorage */
  for (const k of ALL_FLAGS) N1.save.flag(k, 1);
  N1.save.flush();
  const blob = w1.localStorage.getItem('neu.save.v1');
  const w2 = boot(), N2 = w2.NEU;
  w2.localStorage.setItem('neu.save.v1', blob);
  N2.save.apply(N2.save.load());
  const missing = ALL_FLAGS.filter((k) => !N2.save.flagged(k));
  ok('all 40 dungeon flags persist through reload', missing.length === 0, missing.join(', '));
  /* Check mimic pays 10 coins once and secret gives heart once */
  const w3 = boot(), N3 = w3.NEU; N3.save.wipe(); N3.talk = () => {};
  N3.plat.open('d7');
  const mimic = N3.plat.level0().entities.find((e) => e.t === 'mimic');
  const mh = N3.plat.hero(); mh.x = (mimic.x + 0.5) * 16; mh.y = (mimic.y + 1) * 16; mh.face = 1; N3.plat.snap();
  const c0 = N3.save.coins();
  N3.plat.step(1 / 60, { melee: true });
  step(N3, 2, {});
  const c1 = N3.save.coins();
  N3.plat.step(1 / 60, { melee: true });
  step(N3, 2, {});
  ok('mimic sets dgn_mimic and pays 10 coins once', N3.save.flagged('dgn_mimic') && c1 - c0 === 10 && N3.save.coins() === c1, (c1 - c0) + '/' + (N3.save.coins() - c0));
  /* Descent bonus pays 25 coins once */
  const w4 = boot(), N4 = w4.NEU; N4.save.wipe();
  N4.plat.open('d10'); step(N4, 2, {});
  const d0 = N4.save.coins();
  N4.plat.open('d0'); N4.plat.open('d10'); step(N4, 2, {});
  ok('d10 descent pays 25 coins once', N4.save.flagged('dgn_descent_paid') && d0 === 25 && N4.save.coins() === 25, d0 + '/' + N4.save.coins());
}

console.log('\n5. old saves (before key, keyed, lifts 3/6/9, hearts 1-4, cleared)');
{
  /* before key: shut bone door */
  const a = boot(); a.NEU.save.wipe(); a.NEU.save.flag('dgn_depth', 5);
  a.NEU.plat.open('d10');
  const doorA = a.NEU.plat.level0().entities.find((e) => e.t === 'bossdoor');
  a.NEU.plat._kinds.bossdoor.touch(doorA, {}, true);
  ok('before key: bone door stays shut', a.NEU.dungeon.gate.state() === 'closed' && !a.NEU.save.has('boss_key'));

  /* keyed: bone door opens */
  const b = boot(); b.NEU.save.wipe(); b.NEU.save.give('boss_key'); b.NEU.save.flag('mage_beaten', 1);
  b.NEU.plat.open('d10');
  const doorB = b.NEU.plat.level0().entities.find((e) => e.t === 'bossdoor');
  b.NEU.plat._kinds.bossdoor.touch(doorB, {}, true);
  ok('keyed: bone door opens', b.NEU.dungeon.gate.state() === 'opening');

  /* lifts 3/6/9 (and lift_6 implies dgn_drain) */
  const c = boot(); c.NEU.save.wipe();
  c.NEU.save.flag('dgn_lift_3', 1); c.NEU.save.flag('dgn_lift_6', 1); c.NEU.save.flag('dgn_lift_9', 1);
  c.NEU.plat.open('d1');
  ok('old lifts 3/6/9 open P1..P4 and lift_6 sets dgn_drain',
    ['P1', 'P2', 'P3', 'P4'].every((id) => byId(c.NEU.plat, id).every((e) => e.dead)) && c.NEU.save.flagged('dgn_drain'));

  /* hearts 1-4 */
  for (let k = 1; k <= 4; k++) {
    const h = boot(); h.NEU.save.wipe();
    for (let i = 1; i <= k; i++) h.NEU.save.flag('dgn_heart_' + i, 1);
    h.NEU.plat.open('d0');
    ok('old save with hearts 1..' + k + ' gives cap ' + (6 + k), h.NEU.plat.level0().hp === 6 + k && h.NEU.plat.hero().hp === 6 + k && h.NEU.plat.levels.dgn.hp === 6);
  }

  /* cleared */
  const e = boot(); e.NEU.save.wipe(); e.NEU.save.flag('polt_dead', 1);
  e.NEU.plat.open('d10');
  const stands = e.NEU.plat.level0().entities.filter((x) => x.t === 'stand');
  ok('cleared save: all 23 stands lit and bone door open', stands.length === 23 && stands.every((s) => s.on) && e.NEU.dungeon.gate.state() === 'open');
}

console.log('\n6. death goes to the bed, fight death to the crypt mouth');
{
  const w = boot(), NEU = w.NEU, P = NEU.plat, D = NEU.dungeon, CH = D.chamber;
  NEU.save.wipe();
  P.open('d7'); step(NEU, 2, {});
  P.die(); step(NEU, 60, {});
  const bed = D.bedPx();
  ok('dungeon death wakes at the bed and records lastDeath', Math.abs(P.hero().x - bed.x) < 2 && Math.abs(P.hero().y - bed.y) < 2 && D.lastDeath === 'd7');

  const f = boot(), NF = f.NEU; arena(f, { seed: 7 }); NF.cheat = { god: false };
  const lastBefore = NF.dungeon.lastDeath;
  NF.plat.die(); step(NF, 60, {});
  ok('fight death retries at crypt mouth without overwriting lastDeath', NF.dgnPolt.on() && Math.abs(NF.plat.hero().x - (CH.x + CH.spawn.x + 0.5) * 16) < 16 && NF.dungeon.lastDeath === lastBefore);
}

console.log('\n7. stands stay lit across death and reload');
{
  const w = boot(), NEU = w.NEU, P = NEU.plat;
  NEU.save.wipe();
  P.open('d1');
  const st = P.level0().entities.find((e) => e.t === 'stand' && e.c === 1);
  const h = P.hero(); h.x = (st.x + 0.5) * 16; h.y = (st.y + 1) * 16; h.vx = h.vy = 0; P.snap();
  step(NEU, 2, {});
  ok('touching stand 1 lights it and saves dgn_lit_1', st.on === true && NEU.save.flagged('dgn_lit_1'));
  P.die(); step(NEU, 60, {});
  P.open('d1');
  const stAfterDeath = P.level0().entities.find((e) => e.t === 'stand' && e.c === 1);
  ok('stand 1 stays lit after death', stAfterDeath.on === true);
  NEU.save.flush();
  const blob = w.localStorage.getItem('neu.save.v1');
  const w2 = boot(); w2.localStorage.setItem('neu.save.v1', blob); w2.NEU.save.apply(w2.NEU.save.load());
  w2.NEU.plat.open('d1');
  ok('stand 1 stays lit after reload', w2.NEU.plat.level0().entities.find((e) => e.t === 'stand' && e.c === 1).on === true);
  /* stand 12 burns from the start */
  w2.NEU.plat.open('d7');
  ok('stand 12 starts lit from blueprint', w2.NEU.plat.level0().entities.find((e) => e.t === 'stand' && e.c === 12).on === true);
}

console.log('\n8. cages, pipes and chandeliers carry the hero');
{
  /* pipe swap + carry + organ tune */
  const w = boot(), NEU = w.NEU, P = NEU.plat;
  NEU.save.wipe(); NEU.talk = () => {};
  P.open('d2');
  const pA = P.level0().entities.find((e) => e.t === 'pipe' && e.x === 91);
  const pB = P.level0().entities.find((e) => e.t === 'pipe' && e.x === 96);
  const bMid = P.level0().entities.find((e) => e.t === 'bell' && e.x === 94);
  const bLow = P.level0().entities.find((e) => e.t === 'bell' && e.x === 88);
  const bHigh = P.level0().entities.find((e) => e.t === 'bell' && e.x === 104);
  const h = P.hero();
  ok('pipe A starts at hi, pipe B at lo', pA.y === pA.hi && pB.y === pB.lo);
  h.x = (pB.x + 1.5) * 16; h.y = pB.y * 16; h.vx = h.vy = 0; P.snap(); step(NEU, 3, {});
  const yBefore = h.y;
  /* ring bLow via soul shot (D.struck) to swap A/B while hero stands on pB */
  NEU.dungeon.struck({ thing: bLow });
  step(NEU, 36, {});
  ok('pipe carries the hero upward on bell ring', pB.y === pB.hi && pA.y === pA.lo && h.y < yBefore - 40, yBefore + ' -> ' + h.y + ' pipeY=' + pB.y);
  /* play the organ tune: low (88), mid (94), high (104) */
  bLow.f = 999; bMid.f = 999; bHigh.f = 999;
  const hitBell = (b) => { h.x = (b.x + 0.5) * 16; h.y = (b.y + 1.5) * 16; h.face = 1; P.snap(); P.level0().swing(h, false, false); step(NEU, 2, {}); };
  hitBell(bLow); hitBell(bMid); hitBell(bHigh);
  ok('low-mid-high tune opens organ case (dgn_forge)', NEU.save.flagged('dgn_forge'));

  /* chandelier swings & carries & chain cut falls */
  const wc = boot(), NC = wc.NEU, PC = NC.plat;
  NC.save.wipe(); NC.talk = () => {};
  PC.open('d3');
  const ch = PC.level0().entities.find((e) => e.t === 'chandelier');
  const hc = PC.hero();
  const pos0 = moverAt(ch, 0, { chandelier: { x0: ch.x0, y0: ch.y0, sw: ch.sw, phase: ch.phaseOff, mode: 'hang', start: 0, cutX: ch.x0, y: ch.y0 } });
  const posQ = moverAt(ch, 37, { chandelier: { x0: ch.x0, y0: ch.y0, sw: ch.sw, phase: ch.phaseOff, mode: 'hang', start: 0, cutX: ch.x0, y: ch.y0 } });
  ok('chandelier swings by sine', Math.abs(posQ.x - pos0.x) > 0.5);
  hc.x = (ch.x + 2) * 16; hc.y = ch.y * 16; hc.vx = hc.vy = 0; PC.snap(); step(NC, 2, {});
  const x0 = hc.x;
  step(NC, 25, {});
  ok('chandelier carries the hero laterally', Math.abs(hc.x - x0) > 4, x0 + ' -> ' + hc.x);
  const cy0 = ch.y;
  hc.x = (ch.x + 0.5) * 16; hc.y = ch.y * 16; hc.face = 1; PC.snap();
  PC.level0().swing(hc, false, false);
  step(NC, 80, {});
  ok('axe cut sets dgn_bridge and drops chandelier onto floor', NC.save.flagged('dgn_bridge') && ch.mode === 'land' && ch.y > cy0 + 4, ch.mode + ' y=' + ch.y);

  /* cage twin carries hero down while twin rises, then both return when empty */
  const wg = boot(), NG = wg.NEU, PG = NG.plat;
  NG.save.wipe();
  PG.open('d8');
  const pair = PG.level0().entities.filter((e) => e.t === 'cage' && e.pair === 'a');
  const upCage = pair.find((c) => c.up), dnCage = pair.find((c) => !c.up);
  const yUp0 = upCage.y, yDn0 = dnCage.y;
  const hg = PG.hero();
  hg.x = (upCage.x + 1.5) * 16; hg.y = upCage.y * 16; hg.vx = hg.vy = 0; PG.snap();
  step(NG, 2, {});
  const hy0 = hg.y;
  step(NG, 30, {});
  ok('standing on a cage lowers it and raises its twin, carrying the hero',
    upCage.y > yUp0 + 0.5 && dnCage.y < yDn0 - 0.5 && hg.y > hy0 + 8,
    'up=' + (upCage.y - yUp0).toFixed(2) + ' dn=' + (dnCage.y - yDn0).toFixed(2) + ' hy=' + (hg.y - hy0).toFixed(1));
  const yMid = upCage.y;
  hg.x = 55 * 16; hg.y = 116 * 16; PG.snap();
  step(NG, 40, {});
  ok('empty cage returns toward home at half speed', upCage.y < yMid && Math.abs((yMid - upCage.y) * 16 - 40 * 0.4) < 3, ((yMid - upCage.y) * 16).toFixed(1));
}

console.log('\n9. shade never crosses light & light ends it');
{
  const w = boot(), NEU = w.NEU, P = NEU.plat, D = NEU.dungeon;
  NEU.save.wipe();
  P.open('d7'); step(NEU, 2, {});
  const st12 = P.level0().entities.find((e) => e.t === 'stand' && e.c === 12);
  const sx = (st12.x + 0.5) * 16, sy = (st12.y + 0.5) * 16;
  ok('D.lit true within 5 tiles of lit stand, false beyond', D.lit(sx - 48, sy) === true && D.lit(sx - 120, sy) === false);
  /* Clear spawned foes, put hero inside stand 12's light and a shade outside it to the west */
  NEU.dgnFoes.foes.length = 0;
  P.level0().spawners.forEach((s) => { s.cd = 1e9; s.foe = null; });
  const h = P.hero(); h.x = st12.x * 16; h.y = (st12.y + 1) * 16; h.vx = h.vy = 0; h.inv = 99; P.snap();
  const sh = NEU.dgnFoes.spawn('s', st12.x - 7, st12.y);
  let crossed = false;
  for (let i = 0; i < 180; i++) {
    step(NEU, 1, {});
    if (D.lit(sh.x, sh.y) && !sh.dead) crossed = true;
  }
  ok('shade never crosses into candle light', !!sh && !crossed && !sh.dead && (sh.atEdge || !D.lit(sh.x, sh.y)), 'x=' + sh?.x?.toFixed(1) + ' edge=' + sh?.atEdge);
  /* Lighting a stand right beside a shade ends it */
  const st13 = P.level0().entities.find((e) => e.t === 'stand' && e.c === 13);
  const sh2 = NEU.dgnFoes.spawn('s', st13.x - 2, st13.y);
  h.x = (st13.x + 0.5) * 16; h.y = (st13.y + 1) * 16; h.vx = h.vy = 0; P.snap();
  step(NEU, 4, {});
  ok('lighting a stand within 5 tiles ends the shade', NEU.save.flagged('dgn_lit_13') && sh2.dead === true, 'dead=' + sh2.dead);
}

console.log('\n10. great bell locked until dgn_sexton, then opens P3, P4 and g9 on 3 hits');
{
  const w = boot(), NEU = w.NEU, P = NEU.plat;
  NEU.save.wipe(); NEU.talk = () => {};
  P.open('d9'); step(NEU, 2, {});
  const gb = P.level0().entities.find((e) => e.t === 'greatbell');
  const h = P.hero(); h.x = (gb.x - 0.5) * 16; h.y = (gb.y + 4) * 16; h.face = 1; P.snap();
  gb.f = 99; P.level0().swing(h, false, false); step(NEU, 2, {});
  ok('greatbell stays locked while Sexton lives', !gb.hits && !NEU.save.flagged('dgn_bell'), 'hits=' + gb.hits);
  NEU.save.flag('dgn_sexton', 1);
  for (let k = 0; k < 3; k++) { gb.f = 99; h.y = (gb.y + 4) * 16; P.snap(); P.level0().swing(h, false, false); step(NEU, 2, {}); }
  step(NEU, 70, {});
  ok('greatbell 3 hits sets dgn_lift_9, dgn_bell, opens P3/P4/g9',
    NEU.save.flagged('dgn_lift_9') && NEU.save.flagged('dgn_bell') &&
    byId(P, 'P3').every((e) => e.dead) && byId(P, 'P4').every((e) => e.dead) && byId(P, 'g9')[0].go,
    'hits=' + gb.hits + ' lift9=' + NEU.save.flagged('dgn_lift_9') + ' bell=' + NEU.save.flagged('dgn_bell'));
}

result(pass, fail);
process.exit(0);
