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
import { readSource, tsTwin } from './lib/source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const read = (p) => fs.readFile(path.join(ROOT, p), 'utf8');
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const exists = async (p) => { try { await fs.access(p); return true; } catch { return false; } };

const SHELL = [
  'js/core/motion.js', 'js/data/data.js', 'js/page/main.js', 'js/page/stars.js', 'js/page/cat.js', 'js/page/gallery.js',
  'js/core/quest.js', 'js/core/save.js', 'js/core/keys.js', 'js/core/touch.js', 'js/core/glyph.js', 'js/core/juice.js', 'js/core/rand.js','js/core/kernel.js', 'js/core/tune.js', 'js/core/diff.js', 'js/core/boss.js',
  'js/game/sword.js', 'js/game/sans.js', 'js/core/music.js', 'js/core/perf.js',
  'js/core/i18n.js', 'js/core/settings.js', 'js/core/menu.js', 'js/core/dev.js'
];
const GAME = [
  'js/data/items.js', 'js/core/danmaku.js', 'js/core/anim.js', 'js/core/fightbox.js', 'js/core/kit.js',
  'js/data/sheets.js', 'js/core/engine-look.js', 'js/core/engine-doors.js',
  'js/core/world-graph.js', 'js/core/engine-kinds.js', 'js/core/engine-trans.js', 'js/core/engine.js', 'js/core/plat.js',
  'js/dungeon/map-data.js', 'js/act4/look-dungeon.js', 'js/act4/dungeon.js', 'js/act4/dgn-foes.js', 'js/act4/look-mountain.js', 'js/act4/look-descent.js',
  'js/act4/mountain.js', 'js/act4/rooms-p.js', 'js/game/bullet.js',
  'js/game/dark.js', 'js/act4/act4.js', 'js/act4/look-woods.js',
  'js/act4/look-castle.js', 'js/act4/gauntlet.js', 'js/act4/rooms-a.js', 'js/act4/summon.js',
  'js/act4/look-city.js', 'js/act4/look-home.js', 'js/act4/rooms-d.js', 'js/act4/rooms-e.js',
  'js/act4/note.js', 'js/act4/photo.js', 'js/act4/look-savanna.js',
  'js/act4/snail.js', 'js/act4/finale.js', 'js/act4/chair.js',
  'js/act4/look-exo.js', 'js/act4/look-lab.js', 'js/act4/shaft.js', 'js/act4/chase.js', 'js/act4/rooms-s.js', 'js/act4/fair.js', 'js/act4/dunes.js', 'js/act4/rooms-x.js', 'js/act4/look-yard.js', 'js/act4/rooms-yard.js', 'js/act4/look-steel.js', 'js/act4/wing-steel.js', 'js/act4/wing-hands.js', 'js/act4/look-hands.js', 'js/act4/look-eyes.js', 'js/act4/wing-eyes.js', 'js/act4/look-core.js', 'js/act4/wing-core.js', 'js/act4/wing-castle.js',
  'js/act4/shop.js',
  'js/act4/scal-attacks.js', 'js/act4/boss-scal.js', 'js/act4/scal-worm.js',
  'js/act4/scal-seekers.js', 'js/act4/look-prize.js', 'js/act4/rooms-g.js', 'js/act4/storm.js',
  'js/act4/quiz.js', 'js/act4/merchant-duel.js', 'js/act4/merchant-score.js', 'js/act4/rhythm-art.js', 'js/act4/rhythm.js', 'js/act4/craft.js',
  'js/act4/polt-fx.js', 'js/act4/polt-attacks.js', 'js/act4/look-polt.js', 'js/act4/boss-polt.js', 'js/act4/boss-exo.js', 'js/act4/boss-draedon.js', 'js/act4/boss-rush.js', 'js/act4/crack.js',
  'js/act4/look-cart.js', 'js/act4/cart.js', 'js/act4/backstage.js', 'js/act4/elevator.js', 'js/core/cel.js', 'js/core/cel-view.js', 'js/act4/cel-mode.js', 'js/act4/inventory.js',
  'js/act4/shopkit.js', 'js/act4/dummy.js',
  'js/core/tphud.js', 'js/game/deck.js',
  'js/act4/look-wex.js', 'js/act4/brambles.js', 'js/act4/roofs.js',
  'js/act4/gen-wex-savanna.js', 'js/act4/look-oldwing.js', 'js/act4/look-ramparts.js', 'js/act4/gen-wex-lab.js'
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

function concatParts(files) {
  return files.map((f) => ({ file: f, src: readSource(path.join(ROOT, f)) }));
}
/* Join like the old concat(), recording each part's first line in the joined
   text so a transform sourcemap can be remapped to real source files. */
function countLines(s) {
  let n = 1;
  for (let i = s.indexOf('\n'); i >= 0; i = s.indexOf('\n', i + 1)) n++;
  return n;
}
function joinParts(parts) {
  let out = '', line = 1;
  for (const p of parts) {
    if (out) { out += '\n;\n'; line += 2; }
    const head = '/* ' + p.file + ' */\n';
    const nl = countLines(p.src);
    p.startLine = line;
    p.lineCount = nl;
    const abs = path.join(ROOT, p.file);
    p.source = '../../' + path.relative(ROOT, tsTwin(abs) || abs).split(path.sep).join('/');
    out += head + p.src;
    line += nl;
  }
  return out;
}
/* Sourcemap VLQ (base64) decode/encode + remap of a single-input transform
   map onto the concat parts: segments landing in a part point at that file. */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64V = new Int8Array(128).fill(-1);
for (let i = 0; i < B64.length; i++) B64V[B64.charCodeAt(i)] = i;
function vlqEncode(v) {
  let x = v < 0 ? ((-v) << 1) | 1 : v << 1, out = '';
  do { let d = x & 31; x >>= 5; if (x) d |= 32; out += B64[d]; } while (x);
  return out;
}
function remapConcatMap(mapText, parts, outName) {
  const map = JSON.parse(mapText);
  const sources = [], contents = [], idxBySource = new Map();
  let lastIdx = parts.length - 1;
  const partFor = (line) => {
    const cur = parts[lastIdx];
    if (cur && line >= cur.startLine && line < cur.startLine + cur.lineCount) return cur;
    let lo = 0, hi = parts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, p = parts[mid];
      if (line < p.startLine) hi = mid - 1;
      else if (line >= p.startLine + p.lineCount) lo = mid + 1;
      else { lastIdx = mid; return p; }
    }
    return null;
  };
  let pSrc = 0, pLine = 0, pCol = 0, oSrc = 0, oLine = 0, oCol = 0;
  const mappings = map.mappings, len = mappings.length;
  const outLines = [];
  let lineStart = 0;
  while (lineStart <= len) {
    let lineEnd = mappings.indexOf(';', lineStart);
    if (lineEnd < 0) lineEnd = len;
    let genCol = 0, prevGenCol = 0, lineOut = '', segStart = lineStart;
    while (segStart < lineEnd) {
      let segEnd = mappings.indexOf(',', segStart);
      if (segEnd < 0 || segEnd > lineEnd) segEnd = lineEnd;
      if (segEnd > segStart) {
        let i = segStart, v0 = 0, v1 = 0, v2 = 0, v3 = 0, vn = 0;
        while (i < segEnd) {
          let shift = 0, cur = 0, d;
          do { d = B64V[mappings.charCodeAt(i++)]; cur += (d & 31) << shift; shift += 5; } while (d & 32);
          const val = (cur & 1) ? -(cur >> 1) : (cur >> 1);
          if (vn === 0) v0 = val;
          else if (vn === 1) v1 = val;
          else if (vn === 2) v2 = val;
          else if (vn === 3) v3 = val;
          vn++;
        }
        genCol += v0;
        let out = vlqEncode(genCol - prevGenCol); prevGenCol = genCol;
        if (vn >= 4) {
          pSrc += v1; pLine += v2; pCol += v3;
          const part = partFor(pLine);
          if (part) {
            let si = idxBySource.get(part.source);
            if (si === undefined) { si = sources.length; idxBySource.set(part.source, si); sources.push(part.source); contents.push(part.src); }
            const nl = pLine - part.startLine;
            out += vlqEncode(si - oSrc) + vlqEncode(nl - oLine) + vlqEncode(pCol - oCol);
            oSrc = si; oLine = nl; oCol = pCol;
          }
        }
        lineOut += lineOut ? ',' + out : out;
      }
      segStart = segEnd + 1;
    }
    outLines.push(lineOut);
    if (lineEnd === len) break;
    lineStart = lineEnd + 1;
  }
  return { version: 3, file: outName, sources, sourcesContent: contents, names: [], mappings: outLines.join(';') };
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
  await Promise.all([
    fs.mkdir(path.join(DIST, 'assets'), { recursive: true }),
    fs.mkdir(path.join(DIST, 'css'), { recursive: true })
  ]);

  /* Dynamic import('three') defeats esbuild tree-shaking; redirect only scene.js's
     bare 'three' import to a virtual module re-exporting the symbols scene.ts uses,
     so Three.js tree-shakes in dist while dev importmap + saveData skip stay intact. */
  const sceneSrc = readSource(path.join(ROOT, 'js/page/scene.ts'));
  const threeSyms = [...new Set([...sceneSrc.matchAll(/\bTHREE\.([A-Za-z0-9_]+)\b/g)].map((m) => m[1]))].sort();
  const threePlugin = {
    name: 'neu-three-treeshake',
    setup(b) {
      b.onResolve({ filter: /^three$/ }, (args) =>
        args.namespace !== 'neu-three' && /(?:^|[/\\])scene\.js$/.test(args.importer)
          ? { path: 'three-used', namespace: 'neu-three' } : null
      );
      b.onLoad({ filter: /^three-used$/, namespace: 'neu-three' }, () => ({
        contents: 'export { ' + threeSyms.join(', ') + ' } from "three";',
        resolveDir: ROOT,
        loader: 'js'
      }));
    }
  };

  /* Phase 1: run Pixi bundle, Three scene bundle, CSS minification, static asset
     copies, and shell/game source reads concurrently. */
  const buildCss = async (src, out) => {
    const css = (await transform(await read(src), { loader: 'css', minify: true })).code;
    assertNoGeneratedOriginal(src, css);
    return writeAsset('css', out + '.' + hash(css) + '.css', css);
  };
  const copyStatic = async () => {
    await Promise.all(FILES.map(async (f) => {
      if (await exists(path.join(ROOT, f))) await fs.cp(path.join(ROOT, f), path.join(DIST, f));
    }));
    await fs.writeFile(path.join(DIST, '.nojekyll'), '');
    /* Publish tracked web assets only: ignored notes (for example
       .well-known/README.md) must never reach Pages. The owner keeps every
       downloaded fan file in the repo, but Pages ships only the sheets
       NEU.sheets actually references; unreferenced fan art stays in source. */
    const refs = fanRefs(ROOT);
    const toCopy = [], mkdirs = new Set();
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
        const dst = path.join(DIST, f);
        toCopy.push([path.join(ROOT, f), dst]);
        mkdirs.add(path.dirname(dst));
      }
    }
    await Promise.all([...mkdirs].map((dir) => fs.mkdir(dir, { recursive: true })));
    let ci = 0;
    await Promise.all(Array.from({ length: Math.min(32, toCopy.length) }, async () => {
      while (ci < toCopy.length) { const [src, dst] = toCopy[ci++]; await fs.copyFile(src, dst); }
    }));
  };

  /* Pixi renderer: one split ESM build. The gfx and page entries share a
     single Pixi chunk, so Pixi ships and parses once instead of twice.
     The page entry loads on window load; the game chunk pulls the gfx
     entry in after discovery. */
  const [pixiBuild, scene, styleName, gameCssName, prelude] = await Promise.all([
    build({
      absWorkingDir: ROOT,
      entryPoints: [path.join(ROOT, 'js/render/gfx.ts'), path.join(ROOT, 'js/render/page.ts')],
      bundle: true, splitting: true, format: 'esm', target: 'es2020', minify: true, legalComments: 'inline', sourcemap: 'external',
      outdir: path.join(DIST, 'assets'), entryNames: '[name].[hash]', chunkNames: 'shared-[hash]',
      metafile: true, logLevel: 'silent'
    }),
    build({
      absWorkingDir: ROOT,
      stdin: { contents: sceneSrc, resolveDir: path.join(ROOT, 'js/page'), sourcefile: 'js/page/scene.js', loader: 'js' },
      outdir: path.join(DIST, 'assets'),
      entryNames: 'scene.[hash]',
      chunkNames: 'scene-chunk-[hash]',
      bundle: true,
      splitting: true,
      format: 'esm',
      target: 'es2022',
      minify: true,
      legalComments: 'none',
      sourcemap: 'external',
      plugins: [threePlugin],
      metafile: true,
      logLevel: 'silent'
    }),
    buildCss('css/style.css', 'style'),
    buildCss('css/game.css', 'game'),
    read('scripts/prelude.js'),
    copyStatic()
  ]);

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
    const allowed = label === 'gfx' ? ['js/render/gfx.ts', 'js/render/grade.ts', 'js/render/light.ts', 'js/render/polt.ts', 'js/render/polt-ecto.ts'] : ['js/render/page.ts'];
    const own = (f) => allowed.includes(f) || (label === 'gfx' && (f.startsWith('js/exo/') || f.startsWith('js/polt/') || f.startsWith('js/dungeon/') || f.startsWith('js/scal/') || f.startsWith('js/mage/')));
    if (!inputs.some(own) || inputs.some((f) => !own(f) && !f.startsWith('node_modules/')))
      throw new Error(label + ' entry contains unexpected inputs: ' + inputs.join(', '));
  }
  const gfxName = path.basename(gfxEntry);
  const pageGfxName = path.basename(pageEntry);
  /* import() in a classic script resolves against that script's URL, and
     the game chunk sits next to the gfx entry in assets/. */
  const gfxLoader = '\n;import("./' + gfxName + '").catch(function () {});\n';

  const entry = Object.keys(scene.metafile.outputs).find((f) => /assets\/scene\.[A-Z0-9]+\.js$/.test(f));
  if (!entry) throw new Error('scene entry missing from esbuild output');
  const sceneName = path.basename(entry);

  /* Phase 2: minify game + shell concurrently and link ESM sourcemaps in parallel. */
  const gameParts = concatParts(GAME);
  const gameSrc = joinParts(gameParts) + gfxLoader;
  assertNoGeneratedOriginal('game bundle', gameSrc);
  const shellParts = [{ file: 'scripts/prelude.js', src: prelude }, ...concatParts(SHELL)];
  const shellBodySrc = joinParts(shellParts);
  assertNoGeneratedOriginal('shell bundle', shellBodySrc);

  const linkMaps = Promise.all(
    [...Object.keys(pixiBuild.metafile.outputs), ...Object.keys(scene.metafile.outputs)]
      .filter((out) => out.endsWith('.js'))
      .map(async (out) => {
        const abs = path.join(ROOT, out);
        const txt = await fs.readFile(abs, 'utf8');
        if (!txt.includes('sourceMappingURL=')) await fs.writeFile(abs, txt + '\n//# sourceMappingURL=' + path.basename(out) + '.map\n');
      })
  );
  /* keep the /*! licence notice (fightbox.js ports MIT code); shell and scene stay 'none' */
  const [gameTr, shellTr] = await Promise.all([
    transform(gameSrc, { minify: true, target: 'es2018', legalComments: 'inline', sourcemap: true, sourcefile: 'game-bundle.js' }),
    transform(shellBodySrc, { minify: true, target: 'es2018', legalComments: 'none', sourcemap: true, sourcefile: 'shell-bundle.js' }),
    linkMaps
  ]);

  const gameMin = gameTr.code;
  const gameName = 'game.' + hash(gameMin) + '.js';
  const shellHead = 'window.__NEU_PAGE_GFX_URL__="./' + pageGfxName + '";window.__NEU_GAME_URL__="assets/' + gameName + '";\n';
  const shellMin = shellHead + shellTr.code;
  const shellName = 'shell.' + hash(shellMin) + '.js';
  const shellMap = remapConcatMap(shellTr.map, shellParts, shellName);
  /* One header line was prepended before minified shellTr.code; shift generated lines by 1. */
  shellMap.mappings = ';' + shellMap.mappings;

  await Promise.all([
    writeAsset('assets', gameName, gameMin + '\n//# sourceMappingURL=' + gameName + '.map\n'),
    writeAsset('assets', gameName + '.map', JSON.stringify(remapConcatMap(gameTr.map, gameParts, gameName))),
    writeAsset('assets', shellName, shellMin + '\n//# sourceMappingURL=' + shellName + '.map\n'),
    writeAsset('assets', shellName + '.map', JSON.stringify(shellMap))
  ]);

  html = html.replace(/\n<link rel="preconnect" href="https:\/\/cdn\.jsdelivr[^>]*>\n/, '\n');
  const imStart = html.indexOf('<!-- integrity:');
  const imTag = html.indexOf('<script type="importmap">');
  if (imStart < 0 || imTag < 0) throw new Error('import map block not found');
  const imEnd = html.indexOf('</script>', imTag) + '</script>'.length;
  html = html.slice(0, imStart) + html.slice(imEnd);
  html = html.replace('href="css/style.css"', 'href="css/' + styleName + '"')
             .replaceAll('css/game.css', 'css/' + gameCssName);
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
  for (const m of (await fs.readdir(path.join(DIST, 'assets'))).filter((f) => f.endsWith('.map')).sort())
    console.log('  map  ', m, (((await fs.stat(path.join(DIST, 'assets', m))).size) / 1024).toFixed(1) + 'K');
}

main().catch((e) => { console.error(e); process.exit(1); });
