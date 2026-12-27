// node scripts/dungeon/loudness.mjs  (dev server up, PORT=4512): every sound against its music, in a real Chromium.
// Fails when a warning is not 3 dB over, a bed not 14 dB under, or the great bell plus the music reaches full scale.
import { createRequire } from 'node:module'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(), errors = [];
p.on('pageerror', (e) => errors.push(String(e))); p.on('response', (x) => { if (x.status() >= 400 && !x.url().includes('favicon')) errors.push(x.status() + ' ' + x.url()); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4512}/scripts/dungeon/sounds.html`, { waitUntil: 'load' });
const r = await p.evaluate(async () => {
  const D = await import('/js/dungeon/audio.ts'), M = await import('/js/mage/audio.ts'), R = 48000, NEU = window.NEU;
  const dB = (x) => +(20 * Math.log10(x || 1e-10)).toFixed(1), peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  /* music.js's live chain at 100%: bus .2 -> compressor */
  const chain = (c) => { const bus = c.createGain(), comp = c.createDynamicsCompressor(); bus.gain.value = 0.2; comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18; bus.connect(comp); comp.connect(c.destination); return bus; };
  const out = { rows: [], music: {} };
  for (const [track, table] of [['dungeon', D.DUNGEON], ['mage', M.MAGE]]) {
    const c = new OfflineAudioContext(1, R * 50, R), secs = NEU.music._render(track, c, chain(c), 0, 16, false);
    const a = (await c.startRendering()).getChannelData(0).slice(0, Math.round(secs * R));
    const music = D.loudness(a, R, false);
    out.music[track] = { rms: +music.toFixed(1), loudest100ms: +D.loudness(a, R, true).toFixed(1), peak: dB(peak(a)), table: table.music };
    for (const name of Object.keys(table.defs)) {
      const d = table.defs[name], t0 = performance.now(), s = D.render(table, name, R);
      out.rows.push({ name, want: d.db, got: +(D.loudness(s, R, !d.bed) - music).toFixed(1), peak: dB(peak(s)), ms: Math.round(performance.now() - t0) });
    }
  }
  /* the great bell on the music's loudest moment, both through their own chains, summed as the speaker does */
  const mc = new OfflineAudioContext(1, R * 50, R), secs = NEU.music._render('dungeon', mc, chain(mc), 0, 16, false);
  const music = (await mc.startRendering()).getChannelData(0).slice(0, Math.round(secs * R));
  const sc = new OfflineAudioContext(1, R * 8, R), bus = D.limiter(sc), buf = sc.createBuffer(1, R * 7, R);
  buf.copyToChannel(D.render(D.DUNGEON, 'bell/great', R), 0);
  for (let i = 0; i < 3; i++) { const src = sc.createBufferSource(); src.buffer = buf; src.connect(bus); src.start(i * 0.3); }   /* three hits piled */
  const bell = (await sc.startRendering()).getChannelData(0);
  out.clip = { music: dB(peak(music)), bells: dB(peak(bell)), worstSum: +(peak(music) + peak(bell)).toFixed(3) };
  /* every button, once, on the live graph: nothing throws */
  for (const btn of document.querySelectorAll('button')) btn.click();
  return out;
});
await p.waitForTimeout(500); await p.screenshot({ path: ROOT + '/plans/dungeon-mage/shots/sounds-page.png', fullPage: true });
await b.close();
console.log('music', JSON.stringify(r.music)); console.table(r.rows); console.log('clip', JSON.stringify(r.clip), 'errors', errors);
const bad = r.rows.filter((x) => Math.abs(x.got - x.want) > 0.5).map((x) => x.name);
for (const [k, m] of Object.entries(r.music)) if (Math.abs(m.rms - m.table) > 0.7) bad.push('music constant ' + k);
if (r.clip.worstSum >= 1) bad.push('clips'); if (errors.length) bad.push('page errors');
console.log(bad.length ? 'FAIL ' + bad.join(', ') : 'ok'); process.exit(bad.length ? 1 : 0);
