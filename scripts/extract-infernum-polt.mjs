import fs from 'node:fs';
const SRC = process.argv[2], OUT = process.argv[3];
const t = fs.readFileSync(SRC, 'utf8'), lines = t.split('\n');
const attacks = {}; let cur = null, depth = 0;
const names = { LegSwipes:'LegSwipes', WispCircleCharges:'WispCircleCharges', AsgoreRingSoulAttack:'AsgoreRingSoulAttack', EctoplasmUppercutCharges:'EctoplasmUppercutCharges', ArcingSouls:'ArcingSouls', SpiritPetal:'SpiritPetal', DoVortexCharge:'VortexCharge', CloneSplit:'CloneSplit', DesperationAttack:'DesperationAttack', DeathAnimation:'DeathAnimation' };
lines.forEach((l, i) => {
  const m = /public static void DoBehavior_(\w+)\(/.exec(l);
  if (m) { cur = names[m[1]]; attacks[cur] = { _line: i + 1 }; return; }
  if (/^\s{8}public static void SelectNextAttack/.test(l)) cur = null;
  if (!cur) return;
  const v = /^\s{12}(?:int|float) (\w+) = (-?[\d.]+)f?;/.exec(l);
  if (v) attacks[cur][v[1]] = Number(v[2]);
});
const arr = (name) => { const s = t.indexOf(name + ' =>'); const e = t.indexOf('];', s); return [...t.slice(s, e).matchAll(/PolterghastAttackType\.(\w+)/g)].map(x => x[1]); };
const num = (re) => Number(new RegExp(re).exec(t)[1]);
const out = { source: 'InfernumMode d8a013a8 PolterghastBehaviorOverride.cs',
  cycles: { phase1: arr('Phase1AttackCycle'), phase2: arr('Phase2AttackCycle'), phase3: arr('Phase3AttackCycle') },
  phase2LifeRatio: num('Phase2LifeRatio = ([\\d.]+)f'), phase3LifeRatio: num('Phase3LifeRatio = ([\\d.]+)f'), minGhostCircleRadius: num('MinGhostCircleRadius = ([\\d.]+)f'),
  damage: { soul: num('SoulDamage => (\\d+)'), phantoplasmShot: num('PhantoplasmShotDamage => (\\d+)'), ghostlyVortex: num('GhostlyVortexDamage => (\\d+)'), circlingPhantoplasmShot: num('CirclingPhantoplasmShotDamage => (\\d+)') },
  attacks };
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.attacks, null, 0));
