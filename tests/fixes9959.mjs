/* fixes9959.mjs — OP-D pins, save guards and the critic's orphan pins.
   Rows: D02 D01 WK1 WK2 R2-0038 R2-0055 D11 A63 W3-T03 R-AG-03 D-SP-06 DL23
   M-A4-R3 DL13 + UP-D03/04/07/08/10/11, UP-M05/06/07, B10/B11, DES-SAVE-2/3.
   Every pin below carries its evidence line in a comment. Run: node tests/fixes9959.mjs */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import { boot, ROOT } from './lib/page.mjs';

const read = (...fs) => fs.map(f => readSrc(ROOT + '/' + f, 'utf8')).join('\n');
let pass = 0, fail = 0;
const ok = (n, c, x) => {
  c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (x !== undefined ? ' -> ' + x : '')));
};

/* WCAG contrast helpers (asserts 3-4) */
function lum(hex) {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

console.log('\n1-6. source pins');
/* OP-D02: arena geometry moved to the one dm.arenaFor authority (boss Task 8). */
const polt = read('js/act4/boss-polt.js');
const dm = read('js/core/danmaku.js');
ok('1 OP-D02 polt arena scale + 760x500 base',
  dm.indexOf('Math.min(1.4, Math.max(1, winH / 800))') >= 0 &&
  dm.indexOf('(760 * k) | 0, (500 * k) | 0') >= 0 &&
  polt.indexOf('dm.arenaFor') >= 0);
/* OP-D04, rhythm.js:1475 */
const rhythm = read('js/act4/rhythm-art.js', 'js/act4/rhythm.js');
const hf = rhythm.match(/function hudFonts[\s\S]*?\n  \}/)[0];
const fonts = [...hf.matchAll(/\? (\d+)|: (\d+)/g)].map((m) => +(m[1] || m[2])).filter((n) => n > 4);
ok('2 OP-D04 rhythm canvas fonts >= 16', fonts.length > 0 && fonts.every((n) => n >= 16), JSON.stringify(fonts));
/* WK2 contrast half, bullet.js:84-86 / :95 */
const bullet = read('js/game/bullet.js');
const uiCols = [...bullet.matchAll(/ui: '#([0-9A-Fa-f]{6})'/g)].map((m) => '#' + m[1]);
const r1 = ratio(uiCols[0] || '#000000', '#08080B');
const r2 = ratio(uiCols[1] || '#000000', '#08080B');
console.log('   ratio ' + (uiCols[0] || '?') + ' = ' + r1.toFixed(2) + ', ' + (uiCols[1] || '?') + ' = ' + r2.toFixed(2));
ok('3 OP-D palette-1 ui contrast >= 4.5', r1 >= 4.5, uiCols[0] + ' ' + r1.toFixed(2));
ok('4 OP-D palette-2 ui contrast >= 4.5', r2 >= 4.5, uiCols[1] + ' ' + r2.toFixed(2));
/* D01, sans.js:123,136,147 */
const sans = read('js/game/sans.js');
ok('5 D01 sans HITS = 3 and pips loop uses HITS',
  /var HITS = 3;/.test(sans) && sans.indexOf('pi < HITS') >= 0 && sans.indexOf('i < HITS') >= 0);
/* A63, sans.js: no star hit-counter glyph */
ok('6 A63 sans has no star hit glyph', sans.indexOf('★') < 0 && sans.indexOf("'star'") < 0);

console.log('\n7-11. save guards');
{
  const t = boot();
  const N = t.NEU;
  /* DES-STORY-4/5, V3-1144: fixtures save-v1.json / save-v2.json climb to v3 */
  ok('7 fixture save-v1.json migrates to v4',
    N.save.importJSON(readSrc(ROOT + '/tests/fixtures/save-v1.json', 'utf8')).ok === true && N.save.data.v === 4);
  ok('8 fixture save-v2.json migrates to v4',
    N.save.importJSON(readSrc(ROOT + '/tests/fixtures/save-v2.json', 'utf8')).ok === true && N.save.data.v === 4);
  /* BRIEF-0355 / V3-1070: export/import idempotent modulo stamp */
  const a = JSON.parse(N.save.exportJSON()); delete a.stamp;
  N.save.importJSON(JSON.stringify(a));
  const b = JSON.parse(N.save.exportJSON()); delete b.stamp;
  ok('9 export/import idempotent modulo stamp', JSON.stringify(a) === JSON.stringify(b));
  /* R-AG-03 / DL23: keys neu.save.v1, neu.save.slot.N, version 3 */
  N.save.saveSlot(1);
  const slotRaw = JSON.parse(t.w.localStorage.getItem('neu.save.slot.1'));
  const before = N.save.coins();
  N.save.addCoins(7);
  const restored = N.save.loadSlot(1);
  ok('10 slot save/restore at v4', slotRaw && slotRaw.v === 4 && restored === true && N.save.coins() === before,
    JSON.stringify(slotRaw && slotRaw.v) + ' coins ' + N.save.coins() + '/' + before);
  /* save.js:37,214: second flush writes neu.save.bak */
  N.save.flag('bak_probe_1', 1);
  N.save.flag('bak_probe_2', 1);
  ok('11 backup key written after two flushes', !!t.w.localStorage.getItem('neu.save.bak'));
}

console.log('\n12. quota warning once');
{
  /* M-A4-R3, save.js:102-107,221: warn once even after a second failing save */
  const t = boot();
  const N = t.NEU;
  const said = [];
  N.talk = function (lines) { said.push([].concat(lines).join(' ')); };
  const proto = Object.getPrototypeOf(t.w.localStorage);
  const orig = proto.setItem;
  proto.setItem = function () { throw new Error('quota'); };
  try {
    N.save.flag('quota_probe', 1);
    N.save.flush();
    N.save.flag('quota_probe', 2);
    N.save.flush();
  } finally {
    proto.setItem = orig;
  }
  const n = said.filter((s) => /couldn't save/.test(s)).length;
  ok('12 quota warn exactly once', n === 1, JSON.stringify(said));
}

console.log('\n17. foe telegraph leads');
/* UP-D10: every foe winds up >= 22 f before it strikes (SPEC-FOES bones, the shortest; was 0.4 s) (FOE[k].warn, seen through dgnFoes.telegraph) */
{
  const tg = boot().NEU.dgnFoes.telegraph, leads = Object.keys(tg).map((k) => [k, tg[k]]);
  ok('17 UP-D10 minimum attack lead >= 22 f', leads.length > 0 && leads.every((l) => l[1] >= 22 / 60), JSON.stringify(leads));
}

console.log('\n19-22. mountain + save-shape pins');
{
  const t = boot();
  const N = t.NEU;
  const ids = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'];
  /* UP-M05 / UP-M06 / B10: mountain.js:7 story route H=18, W=128 */
  ok('19 UP-M05/M06/B10 story rooms 18x128',
    ids.every((id) => N.plat.levels[id] && N.plat.levels[id].h === 18 && N.plat.levels[id].w === 128),
    ids.map((id) => id + ':' + (N.plat.levels[id] ? N.plat.levels[id].h + 'x' + N.plat.levels[id].w : '?')).join());
  /* UP-M07 / B11: three checkpoints per room */
  ok('20 UP-M07/B11 three checkpoints per room',
    ids.every((id) => N.plat.levels[id].entities.filter((e) => e.t === 'checkpoint').length === 3),
    ids.map((id) => id + ':' + N.plat.levels[id].entities.filter((e) => e.t === 'checkpoint').length).join());
  /* DES-SAVE-2: import minimal v3 file yields the 13 durable keys */
  const keys = 'act,best,coins,counts,equip,flags,items,quest,quiz,room,spawn,stamp,v';
  ok('21 DES-SAVE-2 minimal v3 key set',
    N.save.importJSON('{"v":3}').ok === true && Object.keys(N.save.data).sort().join() === keys,
    Object.keys(N.save.data).sort().join());
  /* DES-SAVE-3: export has no transient animation/input/particle field */
  ok('22 DES-SAVE-3 exported key set',
    Object.keys(JSON.parse(N.save.exportJSON())).sort().join() === keys,
    Object.keys(JSON.parse(N.save.exportJSON())).sort().join());
}

console.log('\n' + (fail ? fail + ' FAILED' : 'ALL PASS (' + pass + ')'));
process.exit(fail ? 1 : 0);
