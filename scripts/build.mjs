/* Build the publishable site.
   Source stays exactly as the game/tests know it; dist rewrites the shell so
   the portfolio paints from a small bundle and the game arrives on demand. */
import { build, transform } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fanRefs, isReferencedFan } from './lib/fan-refs.mjs';
import { readSource } from './lib/source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const read = (p) => fs.readFile(path.join(ROOT, p), 'utf8');
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const exists = async (p) => { try { await fs.access(p); return true; } catch { return false; } };

const SHELL = [
  'js/core/motion.js', 'js/data/data.js', 'js/page/main.js', 'js/page/stars.js', 'js/page/gallery.js',
  'js/core/quest.js', 'js/core/save.js', 'js/core/keys.js', 'js/core/glyph.js', 'js/core/juice.js', 'js/core/rand.js','js/core/kernel.js', 'js/core/tune.js', 'js/core/diff.js', 'js/core/boss.js',
  'js/game/sword.js', 'js/game/sans.js', 'js/core/music.js', 'js/core/perf.js',
  'js/core/settings.js', 'js/core/menu.js', 'js/core/dev.js'
];
const GAME = [
  'js/data/items.js', 'js/core/danmaku.js', 'js/core/anim.js', 'js/core/fightbox.js', 'js/core/kit.js',
  'js/data/sheets.js', 'js/core/engine-look.js', 'js/core/engine-doors.js',
  'js/core/world-graph.js', 'js/core/engine-kinds.js', 'js/core/engine-trans.js', 'js/core/engine.js', 'js/core/plat.js',
  'js/act4/look-dungeon.js', 'js/act4/dungeon.js', 'js/act4/dgn-foes.js', 'js/act4/look-mountain.js',
  'js/act4/mountain.js', 'js/act4/rooms-p.js', 'js/game/bullet.js',
  'js/game/dark.js', 'js/act4/act4.js', 'js/act4/look-woods.js',
  'js/act4/look-castle.js', 'js/act4/rooms-a.js', 'js/act4/summon.js',
  'js/act4/look-city.js', 'js/act4/look-home.js', 'js/act4/rooms-d.js', 'js/act4/rooms-e.js',
  'js/act4/note.js', 'js/act4/photo.js', 'js/act4/look-savanna.js',
  'js/act4/snail.js', 'js/act4/finale.js', 'js/act4/chair.js',
  'js/act4/look-exo.js', 'js/act4/chase.js', 'js/act4/rooms-s.js',
  'js/act4/shop.js', 'js/act4/mage.js', 'js/act4/cards.js',
  'js/act4/scal-attacks.js', 'js/act4/boss-scal.js', 'js/act4/scal-worm.js',
  'js/act4/scal-seekers.js', 'js/act4/look-prize.js', 'js/act4/rooms-g.js',
  'js/act4/quiz.js', 'js/act4/merchant-duel.js', 'js/act4/merchant-score.js', 'js/act4/rhythm.js', 'js/act4/craft.js',
  'js/act4/polt-fx.js', 'js/act4/polt-attacks.js', 'js/act4/boss-polt.js', 'js/act4/dgn-polt.js', 'js/act4/dgn-polt-death.js', 'js/act4/exo-thanatos.js',
  'js/act4/exo-combos.js', 'js/act4/boss-exo.js', 'js/act4/boss-draedon.js',
  'js/act4/exo-ares.js', 'js/act4/exo-twins.js', 'js/act4/crack.js',
  'js/act4/cart.js', 'js/act4/elevator.js', 'js/core/cel.js', 'js/core/cel-view.js', 'js/act4/cel-mode.js', 'js/act4/inventory.js',
  'js/act4/shopkit.js', 'js/act4/dummy.js',
  'js/core/tphud.js', 'js/game/deck.js',
  'js/act4/gen-wex-woods.js', 'js/act4/rooms-trunk.js', 'js/act4/rooms-forest.js', 'js/act4/gen-wex-city.js',
  'js/act4/gen-wex-savanna.js', 'js/act4/gen-wex-lab.js'
];
const FILES = [
  '404.html', 'CNAME', '.nojekyll', 'og.png', 'robots.txt', 'sitemap.xml',
  'llms.txt', 'humans.txt', 'manifest.json', 'apple-touch-icon.png', 'icon-512.png'
];
const DIRS = ['fonts', 'img', 'audio', '.well-known'];
/* Owner decision: ship the original game art from its rights-review queues.
   AI-generated replacements were removed from the repo; assert no stale
   img/act4/original/ path survives into the public artifact. */
const GENERATED_ORIGINAL_RE = /img\/act4\/original\//;
function assertNoGeneratedOriginal(label, s) {
  if (GENERATED_ORIGINAL_RE.test(s))
    throw new Error(label + ' still references removed AI-generated art: img/act4/original/');
}

async function concat(files) {
  const parts = [];
  for (const f of files) {
    parts.push('/* ' + f + ' */\n' + readSource(path.join(ROOT, f)));
  }
  return parts.join('\n;\n');
}

function assertBundleCoverage(html) {
  const sourceScripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)]
    .map((m) => m[1].split(/[?#]/, 1)[0].replace(/^(?:\/|\.\/)+/, ''));
  const groups = [
    ['shell', SHELL],
    ['game', GAME],
    ['scene', ['js/page/scene.js']]
  ];
  const planned = groups.flatMap(([, files]) => files);
  const duplicates = (files) => files.filter((f, i) => files.indexOf(f) !== i);
  const issues = [];
  const duplicateTags = duplicates(sourceScripts);
  const duplicatePlan = duplicates(planned);
  const unassigned = sourceScripts.filter((f) => !planned.includes(f));
  const absent = planned.filter((f) => !sourceScripts.includes(f));

  if (duplicateTags.length) issues.push('duplicate script tags: ' + duplicateTags.join(', '));
  if (duplicatePlan.length) issues.push('listed more than once in build groups: ' + duplicatePlan.join(', '));
  if (unassigned.length) issues.push('not assigned to SHELL, GAME, or scene: ' + unassigned.join(', '));
  if (absent.length) issues.push('listed in build groups but absent from index.html: ' + absent.join(', '));

  for (const [name, files] of groups.slice(0, 2)) {
    const inSource = sourceScripts.filter((f) => files.includes(f));
    if (inSource.join('\n') !== files.join('\n'))
      issues.push(name + ' bundle order differs from index.html');
  }

  if (issues.length) {
    throw new Error('Source scripts and production bundle groups are out of sync:\n- ' +
      issues.join('\n- ') + '\nUpdate index.html and the SHELL/GAME lists in scripts/build.mjs.');
  }
}

async function writeAsset(dir, name, bytes) {
  await fs.mkdir(path.join(DIST, dir), { recursive: true });
  await fs.writeFile(path.join(DIST, dir, name), bytes);
  return name;
}

async function main() {
  let html = await read('index.html');
  assertBundleCoverage(html);
  assertNoGeneratedOriginal('index.html', html);

  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(path.join(DIST, 'assets'), { recursive: true });
  await fs.mkdir(path.join(DIST, 'css'), { recursive: true });

  /* Pixi renderer: one split ESM build. The gfx and page entries share a
     single Pixi chunk, so Pixi ships and parses once instead of twice.
     The page entry loads on window load; the game chunk pulls the gfx
     entry in after discovery. */
  const pixiBuild = await build({
    absWorkingDir: ROOT,
    entryPoints: [path.join(ROOT, 'js/render/gfx.ts'), path.join(ROOT, 'js/render/page.ts')],
    bundle: true, splitting: true, format: 'esm', target: 'es2020', minify: true, legalComments: 'inline',
    outdir: path.join(DIST, 'assets'), entryNames: '[name].[hash]', chunkNames: 'shared-[hash]',
    metafile: true, logLevel: 'silent'
  });
  const pixiOut = (re, label) => {
    const hit = Object.keys(pixiBuild.metafile.outputs).filter((f) => re.test(f));
    if (hit.length !== 1) throw new Error('expected one ' + label + ' output, got: ' + hit.join(', '));
    return hit[0];
  };
  const gfxEntry = pixiOut(/assets\/gfx\.[A-Z0-9]+\.js$/, 'gfx entry');
  const pageEntry = pixiOut(/assets\/page\.[A-Z0-9]+\.js$/, 'page entry');
  /* esbuild splitting emits one shared chunk per module group, not one file. */
  const sharedFiles = Object.keys(pixiBuild.metafile.outputs).filter((f) => /assets\/shared-[A-Z0-9]+\.js$/.test(f));
  if (!sharedFiles.length) throw new Error('no shared Pixi chunks in esbuild output');
  for (const [label, entry] of [['gfx', gfxEntry], ['page', pageEntry]]) {
    const inputs = Object.keys(pixiBuild.metafile.outputs[entry].inputs);
    const allowed = label === 'gfx' ? ['js/render/gfx.ts', 'js/render/polt.ts'] : ['js/render/page.ts'];
    if (!inputs.some((f) => allowed.includes(f)) || inputs.some((f) => !allowed.includes(f) && !f.startsWith('node_modules/')))
      throw new Error(label + ' entry contains unexpected inputs: ' + inputs.join(', '));
  }
  const gfxName = path.basename(gfxEntry);
  const pageGfxName = path.basename(pageEntry);
  /* import() in a classic script resolves against that script's URL, and
     the game chunk sits next to the gfx entry in assets/. */
  const gfxLoader = '\n;import("./' + gfxName + '").catch(function () {});\n';

  /* code split at the two seams the browser needs */
  const gameSrc = await concat(GAME) + gfxLoader;
  assertNoGeneratedOriginal('game bundle', gameSrc);
  /* keep the /*! licence notice (fightbox.js ports MIT code); shell and scene stay 'none' */
  const gameMin = (await transform(gameSrc, { minify: true, target: 'es2018', legalComments: 'inline' })).code;
  const gameName = 'game.' + hash(gameMin) + '.js';
  await writeAsset('assets', gameName, gameMin);

  const prelude = await read('scripts/prelude.js');
  const shellSrc = 'window.__NEU_PAGE_GFX_URL__ = "./' + pageGfxName + '";\n' +
    'window.__NEU_GAME_URL__ = "assets/' + gameName + '";\n' +
    prelude + '\n;\n' + await concat(SHELL);
  assertNoGeneratedOriginal('shell bundle', shellSrc);
  const shellMin = (await transform(shellSrc, { minify: true, target: 'es2018', legalComments: 'none' })).code;
  const shellName = 'shell.' + hash(shellMin) + '.js';
  await writeAsset('assets', shellName, shellMin);

  const scene = await build({
    absWorkingDir: ROOT,
    stdin: { contents: readSource(path.join(ROOT, 'js/page/scene.ts')), resolveDir: path.join(ROOT, 'js/page'), sourcefile: 'js/page/scene.js', loader: 'js' },
    outdir: path.join(DIST, 'assets'),
    entryNames: 'scene.[hash]',
    chunkNames: 'scene-chunk-[hash]',
    bundle: true,
    splitting: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
    metafile: true,
    logLevel: 'silent'
  });
  const entry = Object.keys(scene.metafile.outputs).find((f) => /assets\/scene\.[A-Z0-9]+\.js$/.test(f));
  if (!entry) throw new Error('scene entry missing from esbuild output');
  const sceneName = path.basename(entry);

  /* css keeps its own directory so ../fonts and ../img still resolve */
  for (const [src, out] of [['css/style.css', 'style'], ['css/game.css', 'game']]) {
    const css = (await transform(await read(src), { loader: 'css', minify: true })).code;
    assertNoGeneratedOriginal(src, css);
    await writeAsset('css', out + '.' + hash(css) + '.css', css);
  }
  const styleName = (await fs.readdir(path.join(DIST, 'css'))).find((f) => f.startsWith('style.'));
  const gameCssName = (await fs.readdir(path.join(DIST, 'css'))).find((f) => f.startsWith('game.'));

  for (const f of FILES) if (await exists(path.join(ROOT, f))) await fs.cp(path.join(ROOT, f), path.join(DIST, f));
  await fs.writeFile(path.join(DIST, '.nojekyll'), '');
  /* Publish tracked web assets only: ignored notes (for example
     .well-known/README.md) must never reach Pages. The owner keeps every
     downloaded fan file in the repo, but Pages ships only the sheets
     NEU.sheets actually references; unreferenced fan art stays in source. */
  const refs = fanRefs(ROOT);
  for (const d of DIRS) {
    if (!(await exists(path.join(ROOT, d)))) continue;
    const list = execFileSync('git', ['ls-files', '-z', '--', d], { cwd: ROOT, encoding: 'utf8' });
    for (const f of list.split('\0')) {
      if (!f) continue;
      /* notes stay on GitHub, never in dist (AGENTS.md) */
      if (/\.md$/i.test(f)) continue;
      /* game-art queues ship; removed AI-generated art must not */
      if (/^img\/act4\/original\//.test(f)) throw new Error('AI-generated art in source tree: ' + f);
      if (/^img\/act4\/fan\//.test(f) && !isReferencedFan(f, refs)) continue;
      await fs.mkdir(path.dirname(path.join(DIST, f)), { recursive: true });
      await fs.cp(path.join(ROOT, f), path.join(DIST, f));
    }
  }

  html = html.replace(/\n<link rel="preconnect" href="https:\/\/cdn\.jsdelivr[^>]*>\n/, '\n');
  const imStart = html.indexOf('<!-- integrity:');
  const imTag = html.indexOf('<script type="importmap">');
  if (imStart < 0 || imTag < 0) throw new Error('import map block not found');
  const imEnd = html.indexOf('</script>', imTag) + '</script>'.length;
  html = html.slice(0, imStart) + html.slice(imEnd);
  html = html.replace('href="css/style.css"', 'href="css/' + styleName + '"')
             .replace('href="css/game.css"', 'href="css/' + gameCssName + '"');
  const classicStart = html.indexOf('<script src="js/core/motion.js"></script>');
  const classicEndTag = '<script src="js/core/dev.js"></script>';
  const classicEnd = html.indexOf(classicEndTag);
  if (classicStart < 0 || classicEnd < 0) throw new Error('classic script block not found');
  html = html.slice(0, classicStart) +
    '<script src="assets/' + shellName + '"></script>' +
    html.slice(classicEnd + classicEndTag.length);
  if (!html.includes('<script type="module" src="js/page/scene.js"></script>')) throw new Error('scene tag not found');
  html = html.replace('<script type="module" src="js/page/scene.js"></script>',
    '<script type="module" src="assets/' + sceneName + '"></script>');
  await fs.writeFile(path.join(DIST, 'index.html'), html);

  console.log('dist ready');
  console.log('  shell', shellName, (shellMin.length / 1024).toFixed(1) + 'K raw');
  console.log('  game ', gameName, (gameMin.length / 1024).toFixed(1) + 'K raw');
  console.log('  gfx  ', gfxName, ((await fs.stat(path.join(DIST, 'assets', gfxName))).size / 1024).toFixed(1) + 'K raw');
  console.log('  page ', pageGfxName, ((await fs.stat(path.join(DIST, 'assets', pageGfxName))).size / 1024).toFixed(1) + 'K raw');
  console.log('  shared pixi x' + sharedFiles.length, ((await Promise.all(sharedFiles.map(async (f) => (await fs.stat(path.join(DIST, 'assets', path.basename(f)))).size))).reduce((a, b) => a + b, 0) / 1024).toFixed(1) + 'K raw');
  console.log('  scene', sceneName, ((await fs.stat(path.join(DIST, 'assets', sceneName))).size / 1024).toFixed(1) + 'K raw');
}

main().catch((e) => { console.error(e); process.exit(1); });
