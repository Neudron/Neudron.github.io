/* fixes26.mjs — F10: the classic script order in index.html.
   Run: node tests/fixes26.mjs

   Nothing here is bundled. Every file under js/ is a classic <script>
   tag that runs in document order, and several of them reach into
   window.NEU at load time. A tag moved to the wrong side of its
   dependency does not fail a build, because there is no build: it
   throws on boot, or quietly reads undefined, and the first sign is a
   page that half works. The order lives only in index.html.

   This suite reads index.html the way the parser does — comments
   removed, module and importmap tags set aside — and checks the result
   against an explicit fixture written below. Changing the order on
   purpose means changing the fixture AND the rule it breaks. The
   dependency rules are the ones the code actually relies on, not a
   guess at what a sensible order looks like. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');

/* Today's real order, copied from index.html (re-taken 2026-11-06,
   megaplan M3–M7). New scripts sit after the files they touch at load:
   kit before the fights, plat before dungeon/mountain, each look before
   its rooms, polt-attacks before boss-polt, exo pieces around boss-exo,
   music and touch after every game/ and act4/ script, dev.js last. */
const FIXTURE = [
  'js/core/motion.js', 'js/data/data.js', 'js/data/items.js', 'js/page/main.js', 'js/page/stars.js', 'js/page/cat.js', 'js/page/gallery.js',
  'js/core/quest.js', 'js/core/save.js', 'js/core/keys.js', 'js/core/glyph.js', 'js/core/juice.js', 'js/core/rand.js',
  'js/core/kernel.js', 'js/core/tune.js', 'js/core/diff.js', 'js/core/boss.js', 'js/core/danmaku.js', 'js/core/anim.js', 'js/core/fightbox.js', 'js/core/kit.js',
  'js/data/sheets.js', 'js/core/engine-look.js', 'js/core/engine-doors.js',
  'js/core/world-graph.js', 'js/core/engine-kinds.js', 'js/core/engine-trans.js', 'js/core/engine.js', 'js/core/plat.js',
  'js/act4/look-dungeon.js', 'js/act4/dungeon.js', 'js/act4/dgn-foes.js', 'js/act4/look-mountain.js', 'js/act4/look-descent.js', 'js/act4/mountain.js',
  'js/act4/rooms-p.js', 'js/game/sword.js', 'js/game/sans.js', 'js/game/bullet.js', 'js/game/dark.js',
  'js/act4/act4.js', 'js/act4/look-woods.js', 'js/act4/look-castle.js', 'js/act4/gauntlet.js', 'js/act4/rooms-a.js',
  'js/act4/summon.js', 'js/act4/look-city.js', 'js/act4/look-home.js', 'js/act4/rooms-d.js', 'js/act4/rooms-e.js',
  'js/act4/note.js', 'js/act4/photo.js', 'js/act4/look-savanna.js', 'js/act4/snail.js',
  'js/act4/finale.js', 'js/act4/chair.js', 'js/act4/look-exo.js', 'js/act4/look-lab.js', 'js/act4/shaft.js', 'js/act4/chase.js', 'js/act4/rooms-s.js', 'js/act4/fair.js', 'js/act4/dunes.js', 'js/act4/rooms-x.js', 'js/act4/look-yard.js', 'js/act4/rooms-yard.js', 'js/act4/look-steel.js', 'js/act4/wing-steel.js', 'js/act4/wing-hands.js', 'js/act4/look-hands.js', 'js/act4/look-eyes.js', 'js/act4/wing-eyes.js', 'js/act4/look-core.js', 'js/act4/wing-core.js', 'js/act4/wing-castle.js',
  'js/act4/shop.js', 'js/act4/mage.js', 'js/act4/cards.js',
  'js/act4/scal-attacks.js', 'js/act4/look-scal.js', 'js/act4/boss-scal.js', 'js/act4/scal-worm.js', 'js/act4/scal-seekers.js',
  'js/act4/look-prize.js', 'js/act4/rooms-g.js', 'js/act4/storm.js', 'js/act4/quiz.js', 'js/act4/merchant-duel.js', 'js/act4/merchant-score.js', 'js/act4/rhythm-art.js', 'js/act4/rhythm.js',
  'js/act4/craft.js', 'js/act4/polt-fx.js', 'js/act4/polt-attacks.js', 'js/act4/look-polt.js', 'js/act4/boss-polt.js', 'js/act4/dgn-polt.js', 'js/act4/dgn-polt-death.js', 'js/act4/dgn-halls.js',
  'js/act4/boss-exo.js', 'js/act4/boss-draedon.js', 'js/act4/boss-rush.js',
  'js/act4/crack.js', 'js/act4/look-cart.js', 'js/act4/cart.js', 'js/act4/backstage.js',
  'js/act4/elevator.js', 'js/core/cel.js', 'js/core/cel-view.js', 'js/act4/cel-mode.js', 'js/act4/inventory.js', 'js/act4/shopkit.js', 'js/act4/dummy.js', 'js/core/tphud.js', 'js/game/deck.js',
  'js/act4/look-wex.js', 'js/act4/brambles.js', 'js/act4/roofs.js', 'js/act4/gen-wex-savanna.js', 'js/act4/look-oldwing.js', 'js/act4/look-ramparts.js', 'js/act4/gen-wex-lab.js',
  'js/core/music.js', 'js/core/perf.js', 'js/core/i18n.js', 'js/core/settings.js', 'js/core/menu.js', 'js/core/dev.js'
];

/* ── 1. parse index.html the way the parser sees it ───────────────*/
console.log('\n1. what index.html loads, in order');
{
  /* A commented-out tag is not a loaded script. */
  const live = HTML.replace(/<!--[\s\S]*?-->/g, '');
  const tags = [...live.matchAll(/<script\b([^>]*)>/gi)].map(m => {
    const attrs = m[1];
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || 'classic';
    const src = (attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i) || [])[1] || null;
    return { type, src };
  });
  const classic = tags.filter(t => t.type === 'classic' && t.src).map(t => t.src);
  const modules = tags.filter(t => t.type === 'module').map(t => t.src);

  ok('the parser finds the classic script tags', classic.length > 0);
  ok('every classic script is a js/ file', classic.every(s => s.startsWith('js/')));
  ok('the only module script is js/page/scene.js', modules.length === 1 && modules[0] === 'js/page/scene.js');

  for (let i = 0; i < classic.length; i += 4)
    console.log('       ' + classic.slice(i, i + 4).map((s, j) =>
      String(i + j + 1).padStart(2) + ' ' + s.replace(/^js\//, '')).join('   '));

  /* ── 2. the fixture ─────────────────────────────────────────── */
  console.log('\n2. the order matches the fixture');
  ok(`${classic.length} classic scripts, fixture has ${FIXTURE.length}`, classic.length === FIXTURE.length);
  ok('the page loads exactly the fixture order',
     JSON.stringify(classic) === JSON.stringify(FIXTURE));
  ok('no script is listed twice', new Set(classic).size === classic.length);
  ok('every fixture entry exists on disk', FIXTURE.every(f => srcExists(path.join(ROOT, f))));

  /* Every js/ file is either a classic script or the module entry —
     a new file that nobody adds to index.html would never run. */
  const all = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) all.push(path.relative(ROOT, p).split(path.sep).join('/'));
    }
  })(path.join(ROOT, 'js'));
  const orphan = all.filter(f => !classic.includes(f) && !modules.includes(f));
  ok(`every one of the ${all.length} js/ files is loaded by index.html`, orphan.length === 0);
  if (orphan.length) console.log('       not loaded: ' + orphan.join(', '));

  /* ── 3. js/core/ — each file exactly once ───────────────────── */
  console.log('\n3. js/core/ is loaded once per file');
  const core = fs.readdirSync(path.join(ROOT, 'js/core')).filter(f => f.endsWith('.js'))
                 .map(f => 'js/core/' + f);
  const counts = core.map(f => [f, classic.filter(s => s === f).length]);
  ok(`js/core/ has ${core.length} files, each listed exactly once`,
     counts.every(([, n]) => n === 1));
  for (const [f, n] of counts) if (n !== 1) console.log('       ' + f + ' listed ' + n + ' times');

  /* ── 4. dependency rules the code relies on ─────────────────── */
  console.log('\n4. dependency rules');
  const at = f => classic.indexOf(f);
  const Q = 'js/core/quest.js', SV = 'js/core/save.js', SH = 'js/data/sheets.js',
        E = 'js/core/engine.js', M = 'js/core/music.js';
  const gameAct4 = classic.filter(f => /^js\/(game|act4)\//.test(f));
  const rooms = classic.filter(f => /^js\/act4\/rooms-[^/]+\.js$/.test(f));

  ok('core/quest.js loads before core/save.js', at(Q) >= 0 && at(Q) < at(SV));

  const saveLate = gameAct4.filter(f => !(at(SV) < at(f)));
  ok(`core/save.js loads before all ${gameAct4.length} game/ and act4/ scripts`,
     gameAct4.length > 0 && saveLate.length === 0);
  if (saveLate.length) console.log('       too early: ' + saveLate.join(', '));

  ok('data/sheets.js loads before core/engine.js', at(SH) >= 0 && at(SH) < at(E));
  /* engine v2: the look kit and registries load before the sim */
  ok('engine look, kinds and transitions load before core/engine.js',
     at('js/core/engine-look.js') >= 0 && at('js/core/engine-kinds.js') >= 0 &&
     at('js/core/engine-look.js') < at(E) && at('js/core/engine-kinds.js') < at(E) &&
     at('js/core/engine-trans.js') > at('js/core/engine-kinds.js') && at('js/core/engine-trans.js') < at(E));

  ok('core/engine-doors.js loads before core/engine.js',
     at('js/core/engine-doors.js') >= 0 && at('js/core/engine-doors.js') < at(E));
  /* boss-scal attaches its adapter to NEU.scalAtk the moment it loads */
  ok('act4/scal-attacks.js loads before act4/boss-scal.js',
     at('js/act4/scal-attacks.js') >= 0 && at('js/act4/scal-attacks.js') < at('js/act4/boss-scal.js'));
  /* a zone look registers the kinds its rooms file uses (neu-room step 5) */
  for (const [look, room] of [['look-woods', 'rooms-a'], ['look-castle', 'rooms-a'],
                              ['look-city', 'rooms-d'], ['look-prize', 'rooms-g']])
    ok('act4/' + look + '.js loads before act4/' + room + '.js',
       at('js/act4/' + look + '.js') >= 0 && at('js/act4/' + look + '.js') < at('js/act4/' + room + '.js'));

  const roomsEarly = rooms.filter(f => !(at(E) < at(f)));
  ok(`core/engine.js loads before all ${rooms.length} act4/rooms-*.js`,
     rooms.length > 0 && roomsEarly.length === 0);

  const musicEarly = gameAct4.filter(f => !(at(M) > at(f)));
  ok('core/music.js loads after every game/ and act4/ script',
     gameAct4.length > 0 && musicEarly.length === 0);
  if (musicEarly.length) console.log('       before music: ' + musicEarly.join(', '));

  ok('core/dev.js is the last classic script',
     classic[classic.length - 1] === 'js/core/dev.js');
}

console.log('\n' + (fail === 0 ? `ALL PASS (${pass})` : `${fail} FAILED, ${pass} passed`));
process.exit(fail === 0 ? 0 : 1);
