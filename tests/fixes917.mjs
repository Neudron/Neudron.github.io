/* fixes917.mjs — W9-POLT visual research (VIP-01/02/03/04/05/07).
   Run: node tests/fixes917.mjs   (also picked up by tests/run-all.mjs)

   Proof surface: phase ticks, a truthful INVULNERABLE plate, LIVE reduced
   motion (toggled mid-fight), shape-true telegraph kinds and 24-30f life,
   the exact two six-step ramps, eleven named attack verbs with fixed cycles,
   caps (220 shots / 6 looks / 56px gaps / 3:1 contrast / 6s age), boss
   movement adapter, the NEU.polt.bullets getter, the ordered VIP-04 phase
   presentation ladder with a reduced-motion hard cut, and replay twice. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { boot, ROOT } from './lib/page.mjs';

let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const src = f => readSrc(path.join(ROOT, 'js', f), 'utf8');
const boss = src('act4/boss-polt.js');
const fx = src('act4/polt-fx.js');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* The kernel auto-starts on jsdom's own rAF, so page.mjs's queue cannot
   drive it. Step the registered scene directly with a clock we control. */
function frames(env) {
  let ms = 1000;
  env.w.performance.now = () => ms;
  return n => {
    for (let i = 0; i < n; i++) {
      ms += 1000 / 60;
      const sc = env.NEU.kernel && env.NEU.kernel.scenes && env.NEU.kernel.scenes.polt;
      if (sc) sc.tick(1 / 60);
    }
  };
}
const godOpen = () => {
  const env = boot(false);
  const step = frames(env);
  env.NEU.cheat = { god: true };
  env.NEU.save.wipe();
  env.NEU.polt.open();
  return { env, step };
};

const ECTO = ['#02100e', '#0d3b36', '#1f8f7c', '#5fe0c4', '#c4fff0', '#ffffff'];
const RED = ['#1a0008', '#5a0018', '#c0143a', '#ff3a64', '#ff9aae', '#fff0f4'];
const VERBS = ['EctoplasmUppercutCharges', 'LegSwipes', 'WispCircleCharges',
  'SpiritPetal', 'AsgoreRingSoulAttack', 'ArcingSouls', 'VortexCharge',
  'HookCrossfire', 'CloneSplit', 'PhantomOrbit', 'DesperationAttack'];

function lum(hex) {
  const c = [1, 3, 5].map(i => {
    const v = parseInt(hex.substr(i, 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
function recorder() {
  const fills = [], blits = [];
  const ctx = {
    fillStyle: '#000000', globalAlpha: 1, imageSmoothingEnabled: false,
    fillRect() { fills.push({ fill: String(this.fillStyle), alpha: this.globalAlpha }); },
    drawImage() { blits.push(1); }, clearRect() {},
    createRadialGradient() { return { addColorStop() {} }; }
  };
  return { ctx, fills, blits };
}

console.log('\n1. VIP-01 — phase ticks [0.65, 0.35], one gate authority');
{
  ok('the gate table is 1 / 0.65 / 0.35 in source',
     /var PHASE_GATES = \[1, 0\.65, 0\.35\];/.test(boss));
  ok('the HUD reads ticks from that same table',
     /ticks: PHASE_GATES\.slice\(1\)/.test(boss));
  const env = boot(false);
  const step = frames(env);
  assert.deepEqual(Array.from(env.NEU.polt.gates), [1, 0.65, 0.35]);
  const hud = env.NEU.danmaku.hud;
  let ticks = null;
  env.NEU.danmaku.hud = function (c, F, o) { ticks = o.ticks; return hud(c, F, o); };
  env.NEU.cheat = { god: true };
  env.NEU.polt.open();
  step(1);
  ok('the live HUD receives exactly [0.65, 0.35]', eq(ticks, [0.65, 0.35]));
  env.NEU.danmaku.hud = hud;
  env.w.close();
}

console.log('\n2. VIP-01 — the plate only lies when the hit is truly refused');
{
  const { env, step } = godOpen();
  ok('no plate in the neutral state', env.NEU.polt.plate === null);
  env.NEU.polt.hurtBoss(env.NEU.polt.hp + 1);   // the killing blow opens the signature
  ok('the signature says INVULNERABLE', env.NEU.polt.plate === 'INVULNERABLE');
  ok('the boss is held at 1 HP', env.NEU.polt.hp === 1);
  step(14);                                     // past the 0.18 s strike cooldown
  env.NEU.polt.hurtBoss(50);
  ok('a strike during the signature does no damage', env.NEU.polt.hp === 1);
  ok('the plate still says INVULNERABLE', env.NEU.polt.plate === 'INVULNERABLE');
  step(420);                                    // the 6 s signature drains
  ok('the plate clears (or turns VULNERABLE) when the gate reopens',
     env.NEU.polt.plate !== 'INVULNERABLE');
  ok('the dead !poltAtk signature branch is gone', !/sig > 0 && !NEU\.poltAtk/.test(boss));
  env.w.close();
}

console.log('\n3. VIP-01 — reduced motion is read live, mid-fight');
{
  const { env, step } = godOpen();
  ok('starts from the device default', env.NEU.polt.reduced === false);
  const drive = target => {
    for (let k = 0; k < 400 && env.NEU.polt.phase < target; k++) {
      env.NEU.polt.hurtBoss(20); step(12);
    }
  };
  const f0 = env.NEU.polt.state.flashes;
  env.NEU.motion.set('reduced'); step(1);
  ok('the getter flips without reopening', env.NEU.polt.reduced === true);
  ok('juice agrees with the boss', env.NEU.juice.reduced === true);
  drive(2);
  ok('a phase gate while reduced adds no flash',
     env.NEU.polt.phase === 2 && env.NEU.polt.state.flashes === f0);
  env.NEU.motion.set('full'); step(1);
  ok('the getter flips back mid-fight', env.NEU.polt.reduced === false);
  drive(3);
  ok('the next gate flashes again',
     env.NEU.polt.phase === 3 && env.NEU.polt.state.flashes === f0 + 1);
  ok('no load-time-only motion gate remains in the per-frame paths',
     /REDUCE_MOTION = liveReduced\(\)/.test(boss) &&
     /get reduced\(\) \{ return liveReduced\(\); \}/.test(boss));
  env.w.close();
}

console.log('\n4. VIP-02 — shape-true warns, 24-30f, drawn after VFX');
{
  const env = boot(false);
  const F = env.NEU.poltFx;
  ok('all five kinds exist', eq(F.KINDS, ['line', 'rect', 'fan', 'ring', 'safe']));
  ok('warn / commit colours are the agreed reservation',
     F.WARN.warn === '#FF5D73' && F.WARN.commit === '#FFD98A');
  F.clear();
  for (const k of F.KINDS) {
    const w = F.warn({ kind: k, x: 100, y: 100, a: 0, r: 40, len: 200, life: 4 });
    ok(k + ' clamps a short life up to 24f', w.kind === k && w.life === 24);
  }
  ok('a long life clamps down to 30f', F.warn({ kind: 'line', life: 99 }).life === 30);
  F.clear();
  ok('clear empties the list', F.stats().live === 0);

  /* P5: warns paint into a Pixi Graphics; record every fill style it receives */
  const GP = env.NEU.gfx.pixi.Graphics.prototype, fillOrig = GP.fill;
  const paint = o => {
    const fills = [];
    GP.fill = function (st) { fills.push({ fill: String(st && st.color), alpha: st && st.alpha }); return fillOrig.call(this, st); };
    try { F.drawWarnsPixi(env.NEU.gfx.root('t917'), o); } finally { GP.fill = fillOrig; }
    return fills;
  };
  F.warn({ kind: 'ring', x: 100, y: 100, r: 40, life: 24 });
  const r = { fills: paint({ reduced: false }) };
  ok('black under-stroke and warn colour both paint',
     r.fills.some(p => p.fill === '#000000') && r.fills.some(p => p.fill === '#FF5D73'));
  F.step(21 / 60);
  const r2 = { fills: paint({ reduced: false }) };
  ok('the last fifth switches to the commit colour',
     r2.fills.some(p => p.fill === '#FFD98A'));
  F.clear();
  F.warn({ kind: 'fan', x: 100, y: 100, lines: [{ x: 100, y: 100, a: 0, len: 200 }], life: 24 });
  const still = { fills: paint({ reduced: true }) };
  ok('reduced motion keeps a static telegraph at one alpha',
     still.fills.length > 0 && still.fills.every(p => p.alpha === 1));
  F.step(24 / 60);
  ok('the warn expires exactly at its hit frame', F.stats().live === 0);

  ok('warn draw happens after VFX and before bullets',
     /drawFxPixi\(st\.warnLayer, 'warn'[\s\S]{0,600}for \(var di = 0; di < bullets\.length/.test(boss));
  ok('no ctx.filter / getImageData / shadowBlur in polt-fx code',
     !/\.filter\s*=|getImageData\s*\(|shadowBlur\s*=/.test(fx));
  env.w.close();
}

console.log('\n5. VIP-03 — exact ramps, one palette authority');
{
  const env = boot(false);
  const F = env.NEU.poltFx;
  ok('ECTO ramp is exact', eq(F.PAL.ECTO.ramp, ECTO));
  ok('RED ramp is exact', eq(F.PAL.RED.ramp, RED));
  ok('six steps, both families', F.stats().rampSteps === 6 && eq(F.stats().palettes, ['ECTO', 'RED']));
  ok('the fight reads the same palette object', env.NEU.polt.palette === F.PAL);
  ok('ramp[0] vs ramp[3] clears 3:1 in both families',
     contrast(ECTO[0], ECTO[3]) >= 3 && contrast(RED[0], RED[3]) >= 3);
  ok('a cached glow stamp is built once', !!F.glow.stamp('ECTO', 5) && !!F.glow.stamp('RED', 4));
  const before = F.stats().stamps;
  F.glow.stamp('ECTO', 5);
  ok('the stamp cache does not grow per call', F.stats().stamps === before);
  const calls = [], gp = env.NEU.gfx.polt;
  gp.begin = (w, h) => calls.push(['begin', w, h]);
  gp.end = (c, w, h) => calls.push(['end', w, h]);
  F.glow.beginPixi(800, 600);
  ok('the additive buffer is opened through gfx.polt at the viewport size', calls.length === 1 && calls[0][0] === 'begin' && calls[0][1] === 800);
  F.glow.endPixi(env.NEU.gfx.root('t917'), 800, 600);
  ok('the buffer blits up once', calls.filter(c => c[0] === 'end').length === 1);
  env.w.close();
}

console.log('\n6. VIP-05 — eleven named verbs, caps, cycles, boss movement');
{
  const env = boot(false);
  const step = frames(env);
  const leads = env.NEU.poltAtk.leads();
  ok('eleven named attacks, no generic wrappers',
     eq(leads.map(a => a.name).sort(), VERBS.slice().sort()));
  ok('every telegraph is 24-30f', leads.every(a => a.frames >= 24 && a.frames <= 30));
  const caps = env.NEU.poltAtk.caps();
  ok('caps: 220 shots, 6 looks, 56px gap, 3:1 contrast, 6s age',
     caps.maxBullets === 220 && caps.looks === 6 && caps.gapPx === 56 &&
     caps.contrast === 3 && caps.maxAge === 6 && eq(caps.tele, [24, 30]));
  ok('every look is within the 6-variant budget', leads.every(a => a.look >= 0 && a.look < 6));
  ok('every gapped ring clears 56px', leads.filter(a => a.gapPx > 0).every(a => a.gapPx >= 56));
  ok('full cycles cover every non-signature verb',
     eq(Array.from(new Set([1, 2, 3].flatMap(p => env.NEU.poltAtk.cycles()[p]))).sort(),
        VERBS.filter(v => v !== 'DesperationAttack').sort()));
  const cycles = env.NEU.poltAtk.cycles();
  ok('fixed cycles, no back-to-back repeat',
     [1, 2, 3].every(p => cycles[p].every((n, i) => i === 0 || n !== cycles[p][i - 1])));
  ok('the live-shot ceiling is 220 and the lifetime is 6 s',
     env.NEU.polt.maxBullets === 220 && /var MAX_BULLETS = 220, BULLET_LIFE = 6;/.test(boss) &&
     /b\.age > BULLET_LIFE/.test(boss));
  ok('the attack module calls the movement adapter verbs',
     /A\.moveTo\b/.test(src('act4/polt-attacks.js')) &&
     /A\.charge\b/.test(src('act4/polt-attacks.js')) &&
     /A\.hide\b/.test(src('act4/polt-attacks.js')) &&
     /A\.show\b/.test(src('act4/polt-attacks.js')) &&
     /A\.splitClones\b/.test(src('act4/polt-attacks.js')));

  env.NEU.cheat = { god: true };
  env.NEU.polt.open();
  step(3600);                                 // worst-case 60 s sim
  const live = env.NEU.polt.bullets;
  ok('never more than 220 live shots (' + live.length + ')', live.length <= 220);
  ok('no shot is older than 6 s', live.every(b => b.age <= 6 + 1 / 60));
  ok('the dodge-bot getter returns the live list', env.NEU.polt.bullets === live);
  ok('boss movement stays inside the arena',
     env.NEU.polt.move === null ||
     (env.NEU.polt.move.x >= 0 && env.NEU.polt.move.y >= 0));
  env.w.close();
}

console.log('\n7. VIP-04 — ordered phase presentation ladder');
{
  /* one authority: drive real hits until the gate opens the transition */
  function openGate(env, step) {
    for (var n = 0; n < 300; n++) {
      env.NEU.polt.hurtBoss(25);
      if (env.NEU.polt.transition) return env.NEU.polt.transition;  /* f0, before any step */
      step(12);
    }
    return null;
  }
  const env = boot(false), step = frames(env);
  const tr = env.NEU.poltAtk.transition.stats();
  ok('blackout peaks at 0.6 alpha',
     /dim = 0\.6;/.test(boss) && /alpha: dim/.test(boss));
  ok('ring closes in 36f, kick + dim lift at f90, signature 360f',
     tr.close === 36 && tr.kick === 90 && tr.dimDone === 90 &&
     tr.sigFrames === 360 && env.NEU.polt.signatureFrames === 360);
  ok('two dart rings: 16 with 3-dart gap, 20 half-step rotated',
     tr.ring1.count === 16 && tr.ring1.gap === 3 &&
     tr.ring2.count === 20 && tr.ring2.gap === 0 &&
     /var a1 = aim - \(\(\(TR\.ring1\.count \/ 2\) \| 0\) \+ \(TR\.ring1\.gap - 1\) \/ 2\) \* TAU \/ TR\.ring1\.count/.test(src('act4/polt-attacks.js')) && /* attack() gap formula (lens-66) */
     /aim \+ TAU \/ 40/.test(src('act4/polt-attacks.js')));
  ok('boss bar rename table is exact',
     eq(env.NEU.polt.names, ['', 'POLTERGHAST', 'NECROGHAST', 'NECROPLASM']));
  ok('the six ordered beats are declared once',
     /finish outgoing shots safely -> lock phase -> health\/readout alteration/.test(boss));

  env.NEU.cheat = { god: true }; env.NEU.save.wipe(); env.NEU.polt.open();
  const t0 = openGate(env, step);
  ok('gate opens at f0 in the finish beat with full blackout',
     !!t0 && t0.f === 0 && t0.stage === 'finish' && t0.dim === 0.6);
  ok('PHASE_LOOK exposes field/rim/fog/hudFrame/vignette',
     ['field', 'rim', 'fog', 'hudFrame', 'vignette'].every(k => k in env.NEU.polt.look));
  step(12);
  ok('phase stays locked through f11', env.NEU.polt.transition && env.NEU.polt.phase === 1);
  step(1);
  ok('phase locks at f12 and the readout renames to NECROGHAST',
     env.NEU.polt.phase === 2 && env.NEU.polt.transition.stage === 'lock' &&
     env.NEU.polt.names[env.NEU.polt.phase] === 'NECROGHAST');
  step(24);
  ok('arena response settles by f36', env.NEU.polt.transition.stage === 'settle');
  step(54);
  ok('playable next state at f90, blackout lifted',
     env.NEU.polt.transition === null && env.NEU.polt.dim === 0 &&
     env.NEU.polt.state.stage === 'play');
  env.w.close();

  /* reduced motion collapses the ladder to a hard cut: no seq, no flash */
  const red = boot(false), rs = frames(red);
  red.NEU.cheat = { god: true }; red.NEU.save.wipe(); red.NEU.polt.open();
  red.NEU.motion.set('reduced'); rs(1);
  const flashes0 = red.NEU.polt.state.flashes;
  for (var n = 0; n < 400 && red.NEU.polt.phase < 2; n++) { red.NEU.polt.hurtBoss(25); rs(12); }
  ok('reduced motion: hard cut, no transition, no flash, no blackout',
     red.NEU.polt.phase === 2 && red.NEU.polt.transition === null &&
     red.NEU.polt.dim === 0 && red.NEU.polt.state.flashes === flashes0);
  red.w.close();
}

console.log('\n8. replay twice — no warning, shot, plate or glow leaks');
{
  const env = boot(false);
  const step = frames(env);
  env.NEU.save.wipe();
  function cycle() {
    env.NEU.polt.open();
    const s = env.NEU.polt.state;
    const snap = { hp: env.NEU.polt.hp, phase: env.NEU.polt.phase,
      clone: env.NEU.polt.clone, shots: s.shots, warns: s.warns,
      attack: s.attack, flashing: s.flashes, plate: env.NEU.polt.plate,
      fx: env.NEU.polt.fx.live, transition: s.transition, dim: s.dim,
      name: env.NEU.polt.names[env.NEU.polt.phase] };
    env.NEU.polt.close();
    return snap;
  }
  const a = cycle(), b = cycle();
  ok('a clean open starts at 900 HP / phase 1', a.hp === 900 && a.phase === 1);
  ok('nothing leaks in: bullets, warns, plate, glow, transition',
     a.shots === 0 && a.warns === 0 && a.plate === null && a.fx === 0 &&
     a.transition === false && a.dim === 0 && a.name === 'POLTERGHAST');
  ok('open -> close -> open is identical', eq(a, b));
  ok('close releases the scene', env.NEU.polt.running === false);
  env.w.close();
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail ? 1 : 0);
