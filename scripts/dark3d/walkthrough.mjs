/* node scripts/dark3d/walkthrough.mjs [url]
   Full human-style Act II walkthrough against the built site:
   dismiss alpha warning -> pet Toby 5x -> hammer + jammed Cosmolight -> smash ->
   3D dark (holding hammer, wax shards at START) -> test locked door ->
   hammer wax seals off breakers 01..04 -> open magenta door (clicker glints) ->
   walk through -> walk mode onto #lightsToggle -> fit clicker -> verify Toby sleeps.
   Saves beat screenshots to /tmp/dk3d-walkthrough/. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('playwright-core');
const BASE = process.argv[2] || 'http://127.0.0.1:4522';
const OUT = '/tmp/dk3d-walkthrough';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
});
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [], netFail = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
p.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) netFail.push(r.status() + ' ' + r.url()); });

const waitTbox = async () => {
  for (let i = 0; i < 12 && await p.evaluate(() => !!NEU.tboxOpen?.()); i++) {
    await p.keyboard.press('z');
    await p.waitForTimeout(180);
  }
};
const log = (step, data) => console.log(`[${step}]`, typeof data === 'string' ? data : JSON.stringify(data));

await p.goto(BASE + '/');
await p.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 15000 });
await p.waitForTimeout(500);
/* Close alpha warning if visible */
if (await p.evaluate(() => document.body.classList.contains('is-alpha-warn'))) {
  await p.keyboard.press('Enter').catch(() => {});
  await p.click('.alpha button, #alphaClose, button:has-text("ok"), button:has-text("got it")').catch(() => {});
  await p.waitForTimeout(250);
}
/* Reach Act II state (dog fed, ready to pet Toby 5x like a human) */
await p.evaluate(() => { NEU.dev.run('skip dog'); });
await p.waitForTimeout(500);
await waitTbox();
await p.evaluate(() => document.getElementById('dogBtn')?.scrollIntoView({ behavior: 'instant', block: 'center' }));
await p.waitForTimeout(250);
await p.screenshot({ path: `${OUT}/01-dog.png` });
log('dog-ready', await p.evaluate(() => ({ dogVisible: !!document.getElementById('dogBtn'), swStuck: document.getElementById('lightsToggle')?.classList.contains('is-stuck') })));

/* 1. Pet Toby 5 times by clicking #dogBtn */
for (let i = 1; i <= 5; i++) {
  await waitTbox();
  await p.evaluate(() => document.getElementById('dogBtn').click());
  await p.waitForTimeout(350);
  const line = await p.evaluate(() => document.querySelector('.tbox')?.textContent?.trim()?.replace(/\s+/g, ' ')?.slice(0, 70));
  log(`pet-${i}`, line || '(no box)');
}
await p.waitForTimeout(2400);
await p.screenshot({ path: `${OUT}/02-hammer-stuck.png` });
log('after-5-pets', await p.evaluate(() => ({
  hammer: NEU.quest?.has?.('hammer'),
  hammerChip: !document.getElementById('hammerChip')?.hidden,
  swStuck: document.getElementById('lightsToggle')?.classList.contains('is-stuck')
})));
await waitTbox();

/* 2. Smash the jammed Cosmolight with the hammer! */
await p.evaluate(() => document.getElementById('lightsToggle').click());
await p.waitForFunction(() => window.NEU && NEU.dark3d, null, { timeout: 15000 });
await p.waitForTimeout(450);
await p.screenshot({ path: `${OUT}/03-dark-entry.png` });
log('dark-entry', await p.evaluate(() => ({
  sub: document.querySelector('#dk3 .dk3__sub')?.textContent,
  mode: NEU.dark.mode,
  smash: NEU.quest?.has?.('smash'),
  blackout: document.body.classList.contains('is-blackout'),
  hammerSpent: document.getElementById('hammerChip')?.hidden
})));
await waitTbox();

/* 3. Walk forward slightly and look up at the hole */
await p.keyboard.down('w'); await p.waitForTimeout(350); await p.keyboard.up('w');
await p.evaluate(() => { NEU.dark3d.input.yaw = -Math.PI / 2; NEU.dark3d.pitch = 0.72; });
await p.waitForTimeout(250);
await p.screenshot({ path: `${OUT}/04-hole-above.png` });

/* 4. Check locked door lore line before throwing breakers */
await p.evaluate(() => {
  const s = NEU.dark3d.sim; s.foe.mood = 'off';
  s.you.x = 40.4 * 2.4; s.you.z = 15.5 * 2.4; NEU.dark3d.input.yaw = -Math.PI / 2; NEU.dark3d.pitch = 0;
});
await p.keyboard.press('z'); await p.waitForTimeout(350);
log('locked-door', await p.evaluate(() => ({
  sub: document.querySelector('#dk3 .dk3__sub')?.textContent,
  greydoor: NEU.quest?.has?.('greydoor')
})));
await p.screenshot({ path: `${OUT}/05-door-locked.png` });

/* 5. Crack the wax seals off breakers 01..04 with the hammer */
const breakers = [
  [40.4, 5.5, -Math.PI / 2],
  [2.6, 27.5, Math.PI / 2],
  [2.6, 10.5, Math.PI / 2],
  [40.4, 25.5, -Math.PI / 2]
];
for (let i = 0; i < breakers.length; i++) {
  const [x, z, yaw] = breakers[i];
  await p.evaluate(([bx, bz, by]) => {
    const s = NEU.dark3d.sim; s.foe.mood = 'off';
    s.you.x = bx * 2.4; s.you.z = bz * 2.4; NEU.dark3d.input.yaw = by; NEU.dark3d.pitch = 0;
  }, [x, z, yaw]);
  await p.waitForTimeout(220);
  if (i === 0) await p.screenshot({ path: `${OUT}/06-breaker1-wax.png` });
  await p.keyboard.press('z');
  await p.waitForTimeout(160);
  if (i === 0) await p.screenshot({ path: `${OUT}/07-breaker1-swing.png` });
  await p.waitForTimeout(260);
  log(`breaker-${i + 1}`, await p.evaluate(() => ({
    done: NEU.dark3d.sim.done(),
    sub: document.querySelector('#dk3 .dk3__sub')?.textContent
  })));
}

/* 6. Open the magenta door & see the clicker glint on the threshold */
await p.evaluate(() => {
  const s = NEU.dark3d.sim; s.foe.mood = 'off';
  s.you.x = 40.3 * 2.4; s.you.z = 15.5 * 2.4; NEU.dark3d.input.yaw = -Math.PI / 2; NEU.dark3d.pitch = -0.25;
});
await p.keyboard.press('z'); await p.waitForTimeout(2300);
await p.screenshot({ path: `${OUT}/08-door-open-clicker.png` });
log('door-open', await p.evaluate(() => ({
  open: +NEU.dark3d.sim.open.toFixed(2),
  sub: document.querySelector('#dk3 .dk3__sub')?.textContent
})));

/* 7. Step through the door -> walk mode on the real page with the clicker */
await p.keyboard.down('w'); await p.waitForTimeout(2200); await p.keyboard.up('w');
await p.waitForFunction(() => NEU.dark.mode === 'walk', null, { timeout: 6000 });
await p.waitForTimeout(900);
await p.screenshot({ path: `${OUT}/09-walk-mode.png` });
log('walk-mode', await p.evaluate(() => ({
  mode: NEU.dark.mode,
  clickerChip: !document.getElementById('clickerChip')?.hidden,
  through: NEU.dark.through
})));

/* 8. Walk onto #lightsToggle & fit the wax-free clicker */
await waitTbox();
await p.evaluate(() => NEU.dark.warpSw());
await p.waitForTimeout(200);
await p.keyboard.press('z');
await p.waitForTimeout(900);
await p.screenshot({ path: `${OUT}/10-clicker-fitted.png` });
log('fitted', await p.evaluate(() => ({
  fixed: NEU.dark.fixed,
  smashed: document.getElementById('lightsToggle')?.classList.contains('is-smashed'),
  blackout: document.body.classList.contains('is-blackout'),
  line: document.querySelector('.tbox')?.textContent?.trim()?.replace(/\s+/g, ' ')?.slice(0, 90)
})));

log('errors', errs);
log('netFail', netFail);
await b.close();
if (errs.length || netFail.length) process.exit(1);
