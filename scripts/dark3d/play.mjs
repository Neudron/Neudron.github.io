/* node scripts/dark3d/play.mjs [url] [out dir]  the dark through its real entry: the story twice (keys, both ways into the pause, leaving,
   breakers kept, the door, the switch), then endless. Defaults to http://127.0.0.1:4522 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import * as M from '../../js/dark/map.ts';   /* not from the page: the built site has no such file */
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('playwright-core'), BASE = process.argv[2] || 'http://127.0.0.1:4522', out = process.argv[3] || '/tmp/dk3d/play';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; fs.mkdirSync(out, { recursive: true });
p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' || /^dark:/.test(m.text())) errs.push(m.text().slice(0, 300)); });
const st = (label) => p.evaluate(() => {
  const d = NEU.dark3d, D = NEU.dark;
  return { mode: D.mode, run: D.running, paused: D.paused, menu: !!NEU.menu.active, sett: !!NEU.settings.open_, kernel: NEU.kernel.current(), dk3: document.querySelectorAll('#dk3').length, thrown: D.thrown.filter(Boolean).length,
    ...(d && { x: +d.sim.you.x.toFixed(1), z: +d.sim.you.z.toFixed(1), t: +d.sim.t.toFixed(1), lit: d.sim.lit(), lock: !!document.pointerLockElement }) };
}).then((s) => { console.log(label.padEnd(22), JSON.stringify(s)); return s; });
const want = (what, yes) => { if (!yes) errs.push('FAILED: ' + what); };
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const inRoom = async () => { await p.waitForFunction(() => window.NEU && NEU.dark3d, null, { timeout: 20000 }); await p.waitForTimeout(600); };
const hold = async (k, ms) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); };
const press = async (k, ms = 250) => { await p.keyboard.press(k); await p.waitForTimeout(ms); };
/** stand in front of breaker n and use it */
const throwIt = async (n) => { await p.evaluate((B) => { const s = NEU.dark3d.sim; s.you.x = B.wx + B.nx; s.you.z = B.wz + B.nz; NEU.dark3d.input.yaw = Math.atan2(B.nx, B.nz); }, M.BREAKERS[n]); await press('z', 500); };
const door = async () => {
  await p.evaluate((D) => { const s = NEU.dark3d.sim; s.place('off', 0, 0); s.you.x = D.x - 2; s.you.z = D.z; NEU.dark3d.input.yaw = -Math.PI / 2; }, M.DOOR);
  await press('z', 2400); await shot('door'); await p.keyboard.down('w'); await p.waitForFunction(() => NEU.dark.mode === 'walk', null, { timeout: 15000 }); await p.keyboard.up('w');
};
const fit = async () => {
  await p.evaluate(() => { if (NEU.talk.close) NEU.talk.close(); NEU.dark.warpSw(); }); await p.waitForTimeout(400); await shot('switch');
  await press('z', 400); want('the switch takes the clicker', await p.evaluate(() => NEU.dark.fixed));
  await p.waitForFunction(() => !NEU.dark.running, null, { timeout: 8000 });
};
const hush = () => p.evaluate(() => { for (let i = 0; i < 12 && NEU.tboxOpen(); i++) NEU.talk.close ? NEU.talk.close() : NEU.talk.ff(); });

await p.goto(BASE + '/'); await p.waitForFunction(() => window.NEU && NEU.dev && NEU.dark && NEU.keys); await p.waitForTimeout(1500);
await p.evaluate(() => NEU.dev.run('dark')); await inRoom(); await hush(); want('the dev command opens it', (await st('dev dark')).dk3 === 1);
await p.evaluate(() => NEU.dark.close()); await st('closed');
for (const round of [1, 2]) {
  console.log('\n— errand', round);
  await p.evaluate(() => { NEU.dark.reset(); NEU.dark.open(); }); await inRoom(); await hush();
  let a = await st('open'); want('one room, breakers dead', a.dk3 === 1 && a.thrown === 0 && a.kernel === 'dark'); await shot(`open${round}`);
  await hold('w', 700); let s = await st('w'); want('w walks', s.z !== a.z || s.x !== a.x); await p.keyboard.press(' '); await p.waitForTimeout(150); want('space hops, and does not scroll', await p.evaluate(() => NEU.dark3d.sim.you.y > 0 && scrollY === 0));
  await hold('ArrowRight', 400); await press('x'); s = await st('turn, x'); want('x puts the lamp out', !s.lit); await press('x');
  await press('Escape', 500); a = await st('Escape'); want('Escape pauses, no settings', a.paused && a.menu && !a.sett); await shot(`pause${round}`);
  await p.waitForTimeout(700); s = await st('paused 0.7 s later'); want('the sim stands still', s.t === a.t);
  await press('Escape', 500); s = await st('Escape again'); want('resumes', !s.paused && !s.menu);
  /* closing the pause says the next objective in the textbox, and the textbox holds the room */
  await hush(); await p.waitForTimeout(500); a = await st('box read'); want('the room runs again', a.t > s.t);
  await p.mouse.click(640, 300); await p.waitForTimeout(500); a = await st('click');
  if (a.lock) {
    await p.evaluate(() => document.exitPointerLock()); await p.waitForTimeout(600); s = await st('lost the mouse'); want('losing the mouse pauses once', s.paused && s.menu);
    await press('Escape', 500); s = await st('Escape'); want('and one Escape resumes', !s.paused && !s.menu);
  } else {
    console.log('no pointer lock in this browser: faking the browser taking it back');
    await p.evaluate(() => { let el = document.querySelector('#dk3 canvas'); Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => el }); document.dispatchEvent(new Event('pointerlockchange')); el = null; document.dispatchEvent(new Event('pointerlockchange')); delete document.pointerLockElement; });
    await p.waitForTimeout(500); s = await st('lost the mouse'); want('losing the mouse pauses once', s.paused && s.menu);
    await press('Escape', 500); s = await st('Escape'); want('and one Escape resumes', !s.paused && !s.menu); await hush();
  }
  await p.evaluate(() => dispatchEvent(new Event('blur'))); await p.waitForTimeout(300); s = await st('blur'); want('blur pauses', s.paused && s.menu); await press('Escape', 500); await hush();
  await throwIt(0); await throwIt(1); s = await st('two breakers'); want('two thrown', s.thrown === 2);
  console.log('line, cue'.padEnd(22), JSON.stringify(await p.evaluate(() => ['.dk3__sub', '.dk3__cue'].map((q) => document.querySelector('#dk3 ' + q)?.textContent)))); await shot(`breakers${round}`);
  await press('Escape', 400);
  await p.getByRole('button', { name: /exit/i }).first().click(); await p.waitForTimeout(400); await shot(`leave${round}`);
  await p.locator('#confirmExit button').filter({ hasText: /yes|leave|exit|quit/i }).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(700);
  s = await st('left from the pause'); want('leaving closes the dark', !s.run && s.dk3 === 0 && !s.menu);
  await p.evaluate(() => NEU.dark.open()); await inRoom(); await hush(); s = await st('reopen'); want('breakers kept', s.thrown === 2 && s.dk3 === 1);
  want('and on in the room', await p.evaluate(() => NEU.dark3d.sim.done() === 2));
  if (round === 1) { await throwIt(2); await throwIt(3); await door(); }
  else { await p.evaluate(() => NEU.dev.run('warp')); await p.waitForTimeout(500); s = await st('dev warp'); want('warp', s.thrown === 4); await press('z', 2400); await p.keyboard.down('w'); await p.waitForFunction(() => NEU.dark.mode === 'walk', null, { timeout: 15000 }); await p.keyboard.up('w'); }
  s = await st('through'); want('walk mode, clicker', s.dk3 === 0 && await p.evaluate(() => NEU.quest.has('clicker') && NEU.quest.has('answers'))); await shot(`walk${round}`);
  await fit(); await st('fitted');
}

console.log('\n— endless');
await p.evaluate(() => NEU.dark.open({ endless: true })); await inRoom(); await hush(); await st('open'); await shot('endless');
await hold('s', 900); await hold('w', 900); await st('walked');
await p.setViewportSize({ width: 520, height: 420 }); await p.evaluate(() => { document.documentElement.classList.add('text-xl'); NEU.dark3d.say('something behind it is counting. it is not counting up.'); }); await p.waitForTimeout(600); await shot('small-xl');
await p.evaluate(() => { document.documentElement.classList.remove('text-xl'); NEU.dark.close(); });
const best = await p.evaluate(() => NEU.save.best('dark')); console.log('best', best); want('metres saved', best > 1);
await st('closed');
console.log('\nerrors', errs); await b.close(); process.exit(errs.length ? 1 : 0);
