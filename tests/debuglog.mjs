/* debuglog.mjs — settings: boss attack indicators + the debugger (ring log, report).
   Run: node tests/debuglog.mjs   (NEU_CHROME overrides the browser; NEU_SHOT=path saves a screenshot) */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './lib/serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)(path.join(ROOT, 'tests', 'node_modules', 'playwright-core'));
const CHROME = process.env.NEU_CHROME ||
  '/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
let pass = 0, fail = 0;
const ok = (n, c, d) => c ? (pass++, console.log('  ok   ' + n))
  : (fail++, console.log('  FAIL ' + n + (d !== undefined ? ' -> ' + JSON.stringify(d) : '')));

const srv = await startServer(ROOT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const external = [];
/* the page's own fonts/three CDN loads are not ours: the debugger may never POST or beacon anything */
page.on('request', r => { if (r.method() !== 'GET') external.push(r.method() + ' ' + r.url()); });
await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.NEU && NEU.settings && NEU.settings.debug);

/* the ring itself: capped, oldest dropped, order kept */
const ring = await page.evaluate(() => {
  const r = NEU.settings.debug.ring(5);
  for (let i = 0; i < 12; i++) r.push({ t: i, k: 'x', m: 'm' + i });
  return { ms: r.list().map(e => e.m), dropped: r.dropped };
});
ok('ring keeps the newest cap entries in order', ring.ms.join() === 'm7,m8,m9,m10,m11', ring.ms);
ok('ring counts what it dropped', ring.dropped === 7);
const txt = await page.evaluate(() => NEU.settings.debug.format([{ t: 1500, k: 'key', m: 'KeyZ' }], 3, { room: 'a' }));
ok('report is plain text lines', /^neu debug report\n\nroom: a\nentries: 1 \(oldest 3 dropped\)\n\n\+1\.50s  key  KeyZ\n$/.test(txt), txt);

/* off = zero cost: nothing hooked, nothing recorded */
const off = await page.evaluate(async () => {
  const native = /\[native code\]/.test(Function.prototype.toString.call(console.error));
  console.error('while off'); NEU.settings.debug.log('x', 'y');
  await new Promise(r => setTimeout(r, 700));
  return { native, n: NEU.settings.debug.entries.length };
});
ok('debugger off: console untouched, nothing recorded', off.native && off.n === 0, off);

/* defaults */
const d0 = await page.evaluate(() => ({ b: NEU.settings.bossIndicators, d: NEU.settings.debug.on,
  raw: NEU.save.flag('bossIndicators'), n: NEU.settings.debug.entries.length }));
ok('boss indicators default on, flag unset until chosen', d0.b === true && d0.raw === undefined, d0);
ok('debugger default off, nothing recorded', d0.d === false && d0.n === 0, d0);

await page.evaluate(() => NEU.settings.open());
ok('default-on switch reads ON in its text',
  await page.evaluate(() => document.getElementById('settBossInd').textContent.indexOf('ON') > 0));
await page.click('#settBossInd');
const b1 = await page.evaluate(() => ({ b: NEU.settings.bossIndicators, raw: NEU.save.flag('bossIndicators'),
  chk: document.getElementById('settBossInd').getAttribute('aria-checked') }));
ok('boss toggle off: getter false, raw flag === false', b1.b === false && b1.raw === false && b1.chk === 'false', b1);
await page.evaluate(() => { NEU.settings.close(); NEU.settings.open(); });
ok('boss toggle off survives a panel reopen',
  await page.evaluate(() => document.getElementById('settBossInd').getAttribute('aria-checked')) === 'false');

/* debugger on: records the five kinds, capped */
await page.click('#settDebug');
await page.evaluate(() => { NEU.settings.close(); });
await page.keyboard.press('KeyX');
await page.mouse.click(40, 40);
await page.evaluate(() => { console.error('boom test'); console.error(new Error('forced stack probe')); NEU.save.flag('opt_shakePct', 33); });
await page.evaluate(() => setTimeout(() => { throw new Error('page boom'); }, 0));
await page.waitForFunction(() => NEU.settings.debug.entries.some(e => e.k === 'perf'), null, { timeout: 8000 });
const kinds = await page.evaluate(() => NEU.settings.debug.entries.map(e => e.k + ':' + e.m));
const has = (k, re) => kinds.some(s => s.startsWith(k + ':') && re.test(s));
ok('records key by code', has('key', /KeyX/), kinds);
ok('records click target', has('click', /@40,40/));
ok('records console.error', has('console.error', /boom test/));
ok('records page error', has('error', /page boom/));
ok('records settings change', has('setting', /opt_shakePct/));
ok('records perf sample', has('perf', /fps/));
await page.evaluate(() => { const i = document.createElement('img'); i.src = '/img/__missing__.png'; document.body.appendChild(i); });
await page.waitForFunction(() => NEU.settings.debug.entries.some(e => /failed to load/.test(e.m)), null, { timeout: 8000 });
ok('records failed resource loads', true);
ok('capture limits are stated in the report', /capture: last 4000 events only/.test(await page.evaluate(() => NEU.settings.debug.report())));
/* stacks, save, fight choke, room transition, snapshot, JSON — all before the spam below evicts them */
const stacks = await page.evaluate(() => NEU.settings.debug.entries.map(e => e.k + '|' + (e.s || '')));
ok('console.error(Error) carries its stack', stacks.some(s => s.indexOf('forced stack probe') >= 0 && /at /.test(s)), stacks.filter(s => /forced/.test(s)));
ok('page error carries its stack', stacks.some(s => s.indexOf('page boom') >= 0), stacks.filter(s => /boom/.test(s)));
ok('save flush logged at the save choke', has('save', /flush ok/));
ok('report prints indented stack lines', /\n\s+at /.test(await page.evaluate(() => NEU.settings.debug.report())));
ok('report carries a state snapshot', /^state: /m.test(await page.evaluate(() => NEU.settings.debug.report())));
const jsn = await page.evaluate(() => JSON.parse(NEU.settings.debug.reportJSON()));
ok('json export parses with entries and stacks', jsn.app === 'neu debug report' && Array.isArray(jsn.entries) && jsn.entries.some(e => e.s) && typeof jsn.dropped === 'number', Object.keys(jsn));
await page.evaluate(() => { NEU.boss.open('scal'); NEU.boss.close('scal'); NEU.engine.enter('a1_clearing', 'default'); });
await page.waitForFunction(() => NEU.settings.debug.entries.some(e => e.k === 'state' && /a1_clearing/.test(e.m)), null, { timeout: 8000 });
const trans = await page.evaluate(() => NEU.settings.debug.entries.map(e => e.k + ':' + e.m));
ok('boss choke logs fight start/end', trans.some(s => s.indexOf('fight:start scal') === 0) && trans.some(s => s === 'fight:end scal'), trans.filter(s => s.indexOf('fight:') === 0));
ok('engine.enter logs a room transition with snapshot', trans.some(s => s.indexOf('state:') === 0 && /room=/.test(s) && /a1_clearing/.test(s)), trans.filter(s => s.indexOf('state:') === 0).slice(-3));
/* world objects log through the same guarded API: capture the calls instead of
   driving every subsystem to its choke point in a browser */
const world = await page.evaluate(() => {
  const seen = [], real = NEU.settings.debug.log;
  NEU.settings.debug.log = (k, m) => seen.push(k + ':' + m);
  try {
    NEU.snail.arrive('s1');
    NEU.photo.take();
    NEU.chair.open();
    NEU.elevator.open(); NEU.elevator.step(0.016, '0'); NEU.elevator.close();
    NEU.finale.open(); NEU.finale.close();
  } finally { NEU.settings.debug.log = real; }
  return seen;
});
ok('snail stop opened logs its id', world.some(s => /^snail:stop opened s1/.test(s)), world);
ok('photo gate attempt logs when dad_note is missing', world.some(s => /^photo:gate blocked/.test(s)), world);
ok('chair logs the missing grant', world.some(s => /^chair:open blocked/.test(s)), world);
ok('elevator logs floor 0', world.some(s => /^elevator:floor 0/.test(s)), world);
ok('finale grant logs the items', world.some(s => /^finale:grant /.test(s)), world);

/* page/landing direct emits: settings row (real ring), then stub-captured
   gallery / pause menu / boot-error dedupe through NEU.debugger */
await page.evaluate(() => NEU.settings.open());
await page.click('#settHitstop');
ok('row toggle emits direct setting log', await page.evaluate(() => NEU.settings.debug.entries.some(e => e.k === 'setting' && /settHitstop/.test(e.m))));
await page.evaluate(() => NEU.settings.close());
await page.evaluate(() => { window.__dbg = []; window.__dbgReal = NEU.debugger; NEU.debugger = { log: (k, m, s) => window.__dbg.push([k, String(m), s || '']), transition: (w) => window.__dbg.push(['state', String(w), '']) }; });
await page.evaluate(() => document.querySelector('.gal__arrow--next').click());
ok('gallery next emits index change', await page.evaluate(() => window.__dbg.some(e => e[0] === 'gallery' && /photo 2\//.test(e[1]))), await page.evaluate(() => window.__dbg));
await page.evaluate(() => NEU.menu.pause());
await page.evaluate(() => { document.querySelectorAll('.menu__act').forEach(b => { if (b.textContent === 'SAVE PNG') b.click(); }); });
ok('pause menu + png emit', await page.evaluate(() => window.__dbg.some(e => e[0] === 'pause') && window.__dbg.some(e => e[0] === 'menu' && /png-export/.test(e[1]))), await page.evaluate(() => window.__dbg));
await page.evaluate(() => {
  const ev = () => new ErrorEvent('error', { message: 'stub boom', filename: 'x.js', lineno: 7, colno: 3, error: new Error('stub boom') });
  dispatchEvent(ev()); dispatchEvent(ev());
});
await page.evaluate(() => new Promise(r => setTimeout(r, 100)));
ok('page error captured once with dedupe', await page.evaluate(() => window.__dbg.filter(e => e[0] === 'page-error').length === 1), await page.evaluate(() => window.__dbg.filter(e => e[0] === 'page-error')));
/* deep-link + landing on a fresh page */
const page2 = await ctx.newPage();
await page2.addInitScript(() => { window.__dbg = []; window.NEU = { debugger: { log: (k, m) => window.__dbg.push([k, String(m)]), transition: () => {} } }; });   /* holds what is logged before settings.js brings the real one */
await page2.goto(srv.url + '/index.html?room=zzz_nope&seed=abc', { waitUntil: 'domcontentloaded' });
await page2.waitForFunction(() => window.NEU && NEU.debugger && NEU.debugger.entries && NEU.debugger.entries().some(e => e.k === 'link' && /room zzz_nope/.test(e.m)), null, { timeout: 8000 }).catch(() => {});
const links = await page2.evaluate(() => window.__dbg.concat(NEU.debugger.entries().map(e => [e.k, e.m])));
ok('deep-link room fallback + bad seed logged', links.some(e => e[0] === 'link' && /room zzz_nope unknown/.test(e[1])) && links.some(e => e[0] === 'link' && /seed abc invalid/.test(e[1])), links);
ok('landing stars mount logged', links.some(e => e[0] === 'landing' && /stars mount/.test(e[1])), links);
await page2.close();
if (process.env.NEU_REPORT) (await import('node:fs')).writeFileSync(process.env.NEU_REPORT, await page.evaluate(() => NEU.settings.debug.report()));
await page.evaluate(() => { for (let i = 0; i < 5000; i++) NEU.settings.debug.log('spam', 'n' + i); });
ok('log stays under cap', await page.evaluate(() => NEU.settings.debug.entries.length <= NEU.settings.debug.cap));
ok('ring keeps the full new cap (4000, not 600)', await page.evaluate(() => NEU.settings.debug.entries.length === NEU.settings.debug.cap && NEU.settings.debug.cap === 4000));
const rep = await page.evaluate(() => NEU.settings.debug.report());
ok('report has header, drop note and entries', /^neu debug report/.test(rep) && /oldest \d+ dropped/.test(rep) && /debugger: on/.test(rep) && /bossIndicators=false/.test(rep));

/* copy button (clipboard) + persisted toggle off stops recording */
await page.evaluate(() => NEU.settings.open());
await page.click('#settDebugCopy');
await page.waitForFunction(() => document.getElementById('settDebugNote').textContent === 'copied.');
const clip = await page.evaluate(() => navigator.clipboard.readText());
ok('copy puts the report on the clipboard', /^neu debug report/.test(clip));
const shot = process.env.NEU_SHOT;
if (shot) {
  await page.evaluate(() => { const p = document.querySelector('#pane-config'); p.scrollTop = p.scrollHeight; });
  await page.screenshot({ path: shot });
}
await page.click('#settDebug');
const n1 = await page.evaluate(() => NEU.settings.debug.entries.length);
await page.keyboard.press('KeyQ');
await page.waitForTimeout(300);
ok('off stops recording', await page.evaluate(n => NEU.settings.debug.entries.length === n, n1));
ok('toggles persist in the save flags', await page.evaluate(() => NEU.save.flag('opt_debugger') === 0 && NEU.save.flag('bossIndicators') === false));
ok('the debugger sent no non-GET request', external.length === 0, external);

await page.evaluate(() => { NEU.debugger = window.__dbgReal; });
/* public NEU.debugger API: shape, off no-op, on records, caps, header fields */
const apiShape = await page.evaluate(() => {
  const d = NEU.debugger || {};
  return { fns: ['on','off','isOn','log','transition','report','reportJSON','entries'].map(k => typeof d[k]),
           onState: d.isOn ? d.isOn() : null };
});
ok('NEU.debugger exposes the public API', apiShape.fns.every(t => t === 'function') && apiShape.onState === false, apiShape);
const offProbe = await page.evaluate(() => {
  const n = NEU.debugger.entries().length;
  NEU.debugger.log('probe', 'dbg01-off-probe'); NEU.debugger.transition('dbg01-off');
  return { n, found: NEU.debugger.entries().some(e => e.m.indexOf('dbg01-off-probe') >= 0) };
});
ok('NEU.debugger.log is a no-op while off', !offProbe.found, offProbe);
const onProbe = await page.evaluate(() => {
  const onRet = NEU.debugger.on();
  NEU.debugger.log('probe', 'dbg01-on-probe', 'stack line');
  NEU.debugger.log('probe', 'x'.repeat(500), 'y'.repeat(2000));
  NEU.debugger.transition('dbg01-on');
  const es = NEU.debugger.entries();
  const long = es.filter(e => /^x+$/.test(e.m))[0];
  return { onRet, isOn: NEU.debugger.isOn(),
    found: es.some(e => e.k === 'probe' && e.m.indexOf('dbg01-on-probe') >= 0 && e.s === 'stack line'),
    msgLen: long ? long.m.length : -1, stackLen: long && long.s ? long.s.length : -1,
    txt: NEU.debugger.report(), jsn: JSON.parse(NEU.debugger.reportJSON()) };
});
ok('on() turns it on and log lands in entries', onProbe.onRet === true && onProbe.isOn === true && onProbe.found, { onRet: onProbe.onRet, found: onProbe.found });
ok('msg capped at 320 and stack at 1200', onProbe.msgLen === 320 && onProbe.stackLen === 1200, { msgLen: onProbe.msgLen, stackLen: onProbe.stackLen });
ok('log appears in text report', onProbe.txt.indexOf('dbg01-on-probe') >= 0 && /probe/.test(onProbe.txt));
ok('report header enriched', /version:/.test(onProbe.txt) && /saveVersion:/.test(onProbe.txt) && /route:/.test(onProbe.txt) && /reducedMotion:/.test(onProbe.txt) && /pointer:/.test(onProbe.txt) && /webgl:/.test(onProbe.txt) && /flagCount:/.test(onProbe.txt) && /playtime:/.test(onProbe.txt), onProbe.txt.split('\n').slice(0, 16));
ok('report state has flags/playtime/particles', /flags=\d+/.test(onProbe.txt) && /playtime=/.test(onProbe.txt) && /parts=\d+/.test(onProbe.txt), onProbe.txt.match(/^state:.*$/m));
ok('JSON shape has header fields and entries', onProbe.jsn.app === 'neu debug report' && Array.isArray(onProbe.jsn.entries) &&
  onProbe.jsn.entries.some(e => e.m.indexOf('dbg01-on-probe') >= 0) && typeof onProbe.jsn.flagCount === 'number' &&
  typeof onProbe.jsn.route === 'string' && typeof onProbe.jsn.webgl === 'string' &&
  typeof onProbe.jsn.reducedMotion === 'string' && typeof onProbe.jsn.pointer === 'string' &&
  'version' in onProbe.jsn && 'saveVersion' in onProbe.jsn && 'playtime' in onProbe.jsn, Object.keys(onProbe.jsn));
const offAgain = await page.evaluate(() => {
  const r = NEU.debugger.off();
  const n = NEU.debugger.entries().length;
  NEU.debugger.log('probe', 'dbg01-off-again');
  return { r, isOn: NEU.debugger.isOn(), n2: NEU.debugger.entries().length, n, flag: NEU.save.flag('opt_debugger') };
});
ok('off() stops recording and persists flag 0', offAgain.r === false && offAgain.isOn === false && offAgain.n2 === offAgain.n && offAgain.flag === 0, offAgain);

console.log(`${pass} passed, ${fail} failed`);
await browser.close(); srv.close && srv.close();
process.exit(fail ? 1 : 0);
