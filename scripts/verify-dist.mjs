/* Verify the publishable artifact before Pages ever sees it. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { fanRefs, isReferencedFan } from './lib/fan-refs.mjs';

const gzipAsync = promisify(gzip);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const bufCache = new Map(), txtCache = new Map();
const readBuf = (p) => { let b = bufCache.get(p); if (!b) { b = fs.readFileSync(path.join(DIST, p)); bufCache.set(p, b); } return b; };
const read = (p) => { let s = txtCache.get(p); if (s === undefined) { s = readBuf(p).toString('utf8'); txtCache.set(p, s); } return s; };
const source = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(DIST, p));
const fail = (msg) => { console.error('FAIL ' + msg); process.exitCode = 1; };
const ok = (msg) => console.log('ok   ' + msg);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out); else out.push(path.relative(DIST, p).split(path.sep).join('/'));
  }
  return out;
}

const files = walk(DIST);
const byName = (re) => files.filter((f) => re.test(f));

/* 1a. The unlicensed webfont kit must never reach the artifact. */
const blockedFont = byName(/determination|undertale(papyrus|sans)|(?:^|\/)(?:sans|papyrus)-webfont|fonts\/webfonts\//i);
const fontBinary = byName(/\.(?:woff2?|ttf|eot|otf)$/i);
const distHtml = read('index.html');
if (blockedFont.length || fontBinary.length) fail('blocked font in dist: ' + blockedFont.concat(fontBinary).join(', '));
else if (/as="font"|fonts\/webfonts\//.test(distHtml)) fail('blocked font reference in dist/index.html');
else ok('dist ships no font binary, blocked font or local font reference');

/* 1. Every public URL and PWA/SEO surface survives. */
const required = [
  'index.html', '404.html', 'CNAME', '.nojekyll', 'robots.txt', 'sitemap.xml',
  'manifest.json', 'apple-touch-icon.png', 'icon-512.png', 'og.png', 'sw.js',
  'humans.txt', 'llms.txt', '.well-known/discord'
];
for (const f of required) if (!exists(f)) fail('missing public file ' + f);
if (read('CNAME').trim() !== source('CNAME').trim()) fail('CNAME changed');
for (const f of ['404.html', 'robots.txt', 'sitemap.xml', 'manifest.json', 'humans.txt', 'llms.txt']) {
  if (exists(f) && read(f) !== source(f)) fail('public file changed: ' + f);
}
if (required.every(exists)) ok('public files, CNAME, 404, sitemap, robots, PWA, sw.js, .well-known');

/* 2. The normal visit gets the shell and the glass scene only. */
const html = read('index.html');
const scriptTags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
const shell = byName(/^assets\/shell\.[a-f0-9]+\.js$/);
const game = byName(/^assets\/game\.[a-f0-9]+\.js$/);
const scene = byName(/^assets\/scene\.[A-Z0-9]+\.js$/);
const dark3d = byName(/^assets\/dark3d\.[A-Z0-9]+\.js$/);
const sceneChunks = byName(/^assets\/scene-chunk-[A-Z0-9]+\.js$/);
const gfx = byName(/^assets\/gfx\.[A-Z0-9]+\.js$/);
const pageGfx = byName(/^assets\/page\.[A-Z0-9]+\.js$/);
const shared = byName(/^assets\/shared-[A-Z0-9]+\.js$/);
if (shell.length !== 1) fail('expected one shell bundle, got ' + shell.length);
if (game.length !== 1) fail('expected one game bundle, got ' + game.length);
if (scene.length !== 1) fail('expected one scene entry, got ' + scene.length);
if (dark3d.length !== 1) fail('expected one dark3d entry, got ' + dark3d.length);
if (gfx.length !== 1) fail('expected one Pixi renderer chunk, got ' + gfx.length);
if (pageGfx.length !== 1) fail('expected one page Pixi renderer entry, got ' + pageGfx.length);
if (!shared.length) fail('expected at least one shared Pixi chunk, got ' + shared.length);
const threeRe = /detail:\{revision:"\d+"\}/g;
const threeHits = [];
for (const f of files) {
  if (!/\.js$/.test(f)) continue;
  const m = read(f).match(threeRe);
  if (m) threeHits.push([f, m.length]);
}
const threeTotal = threeHits.reduce((s, [, n]) => s + n, 0);
if (threeTotal !== 1) fail('expected exactly one copy of three.js, got ' + threeTotal + ' (' + threeHits.map(([f, n]) => f + 'x' + n).join(', ') + ')');
else if (!sceneChunks.includes(threeHits[0][0])) fail('three.js copy must live in a shared scene-chunk, got ' + threeHits[0][0]);
else ok('exactly one copy of three.js in ' + threeHits[0][0]);
const pixiMarker = Buffer.from('PixiJS Deprecation Warning');
const pixiAssets = files.filter((f) => /\.js$/.test(f) && readBuf(f).includes(pixiMarker));
if (!pixiAssets.length || pixiAssets.some((f) => !shared.includes(f))) fail('Pixi marker must appear only in shared chunks: ' + pixiAssets.join(', '));
else ok('Pixi marker appears only in shared chunks (' + pixiAssets.length + ')');
const sharedNames = shared.map((f) => path.basename(f));
const codeText = (f) => read(f).replace(/\/\/# sourceMappingURL=[^\n]*/g, '');
const sharedRefs = files.filter((f) => /\.(?:js|html|css)$/.test(f) && sharedNames.some((n) => codeText(f).includes(n)));
const sharedLeak = sharedRefs.filter((f) => f !== gfx[0] && f !== pageGfx[0] && !shared.includes(f));
if (sharedLeak.length) fail('shared Pixi chunks must be named only by the entries and each other: ' + sharedLeak.join(', '));
else if (sharedRefs.length) ok('shared Pixi chunks are named only by the entries and each other');
const pageGfxName = pageGfx[0] ? path.basename(pageGfx[0]) : '';
const pageGfxRefs = files.filter((f) => /\.(?:js|html|css)$/.test(f) && codeText(f).includes(pageGfxName));
if (pageGfxName && (pageGfxRefs.length !== 1 || pageGfxRefs[0] !== shell[0])) fail('page-gfx must be named only by the shell: ' + pageGfxRefs.join(', '));
else if (pageGfxName) ok('page-gfx is named only by the shell');
if (pageGfx[0] && ((game[0] && read(pageGfx[0]).includes(path.basename(game[0]))) || (gfx[0] && read(pageGfx[0]).includes(path.basename(gfx[0]))))) fail('page-gfx references game or gfx');
else if (pageGfx[0]) ok('page-gfx is scene-free');
/* Pixi is reached only through the game chunk, which arrives after discovery. */
const gfxName = gfx[0] ? path.basename(gfx[0]) : '';
const gfxRefs = files.filter((f) => /\.(?:js|html|css)$/.test(f) && codeText(f).includes(gfxName));
if (gfxName && (gfxRefs.length !== 1 || gfxRefs[0] !== game[0])) fail('Pixi chunk must be named only by the game chunk: ' + gfxRefs.join(', '));
else if (gfxName) ok('Pixi chunk is named only by the game chunk');
if (scriptTags.length !== 2 || scriptTags[0] !== shell[0] || scriptTags[1] !== scene[0])
  fail('initial script tags must be exactly shell + scene: ' + scriptTags.join(', '));
if (dark3d[0] && scriptTags.includes(dark3d[0])) fail('dark3d is in initial script tags');
const dark3dName = dark3d[0] ? path.basename(dark3d[0]) : '';
const dark3dRefs = files.filter((f) => /\.(?:js|html|css)$/.test(f) && codeText(f).includes(dark3dName));
if (dark3dName && (dark3dRefs.length !== 1 || dark3dRefs[0] !== shell[0])) fail('dark3d must be named only by the shell: ' + dark3dRefs.join(', '));
else if (dark3dName) ok('dark3d is named only by the shell and not in initial HTML');
if (/<link\b[^>]*rel="?(?:modulepreload|preload)"?[^>]*(?:game|gfx|dark3d|js\/)/i.test(html))
  fail('game, dark3d, or Pixi code is preloaded in index.html');
if (/cdn\.jsdelivr/.test(html)) fail('jsDelivr still referenced');
if (!/type="module" src="assets\/scene\./.test(html)) fail('scene entry is not a module');
if (game[0] && !read(shell[0]).includes(path.basename(game[0]))) fail('shell does not name the game chunk');
if (shell[0] && game[0] && scriptTags.every((s) => s !== game[0])) ok('normal visit loads shell + scene, never the game chunk');
if (exists('sw.js')) {
  const sw = read('sw.js');
  if (sw.includes('__NEU_SW_VERSION__') || sw.includes('__NEU_SW_PRECACHE__'))
    fail('sw.js still contains unreplaced template markers');
  else if (!shell[0] || !scene[0] || !sw.includes('./' + shell[0]) || !sw.includes('./' + scene[0]))
    fail('sw.js precache missing shell or scene bundle');
  else ok('sw.js templated with version and precaches shell + scene');
}

/* 3. Private material, source trees, and superseded runtimes stay out. */
const banned = files.filter((f) =>
  /^(tests|memory|_scripts|node_modules|\.git|\.github|\.opencode|bench)\//.test(f) ||
  /\.(?:md|wasm|wat|ts)$/.test(f) || /(?:^|\/)(?:README|AGENTS|opencode\.json)/.test(f) ||
  /pixi/i.test(f));
if (banned.length) fail('private/superseded files in artifact: ' + banned.join(', '));
else ok('artifact excludes tests, notes, scripts, node_modules, Wasm (external sourcemaps ship beside bundles)');
if (!files.includes('assets/' + path.basename(game[0]))) fail('game chunk missing');
else ok('game chunk exists but is not in the initial HTML');

/* 3a. fightbox.js ports MIT code; the licence text must ship with the bundle. */
const gameJs = read(game[0]);
if (!gameJs.includes('Permission is hereby granted') || !gameJs.includes('Pixelcite')) fail('game bundle lacks the Pixelcite MIT notice');
else ok('game bundle carries the Pixelcite MIT licence notice');

const srcDarkAudio = fs.readdirSync(path.join(ROOT, 'audio/dark')).filter((f) => f.endsWith('.ogg')).sort().map((f) => 'audio/dark/' + f);
const missingDark = [...srcDarkAudio, 'img/act123/dark-floor.png', 'img/act123/dark-door.png'].filter((f) => !files.includes(f));
if (!srcDarkAudio.length || missingDark.length) fail('dark 3D assets missing from dist: ' + (missingDark.length ? missingDark.join(', ') : 'audio/dark/*.ogg'));
else ok('dark 3D assets present in dist (' + srcDarkAudio.length + ' ogg + dark-floor.png + dark-door.png)');
const distOggs = files.filter((f) => f.startsWith('audio/') && f.endsWith('.ogg')).sort();
const missingM4a = distOggs.map((f) => f.replace(/\.ogg$/, '.m4a')).filter((f) => !files.includes(f));
if (!distOggs.length || missingM4a.length) fail('audio .m4a twins missing from dist: ' + (missingM4a.length ? missingM4a.join(', ') : 'audio/**/*.ogg'));
else ok('all dist audio .ogg files have .m4a twins (' + distOggs.length + ' pairs)');

/* 3b. Owner decision: the original game art ships from its rights-review
   queues. AI-generated img/act4/original/ art was removed: fail if any such
   file or path string enters the artifact, and require the game-art paths. */
const QUEUES = 'calamity|terraria|deltarune|undertale|tiles|vfx';
const gameArtFileRe = new RegExp(
  '^img/act4/(?:' + QUEUES + ')/' +
  '|^img/act4/witch-face\\.png$' +
  '|^img/act123/' +
  '|^img/(?:Sans_sprite\\.webp|totem\\.webp|annoying-dog\\.gif|cat\\.gif)$'
);
const generatedRe = /img\/act4\/original\//;
const gameArtFiles = files.filter((f) => gameArtFileRe.test(f));
const generatedFiles = files.filter((f) => generatedRe.test(f));
const generatedRefs = files.filter((f) => /\.(?:js|css|html|json|svg|txt)$/.test(f) && generatedRe.test(read(f)));
const requiredGameArt = [
  'img/act123/sans-idle.png',
  'img/act4/witch-face.png',
  'img/Sans_sprite.webp',
  'img/totem.webp',
  'img/annoying-dog.gif',
  'img/cat.gif',
  'img/act4/calamity/SupremeCalamitas.png',
  'img/act4/deltarune/tvtime/soul.png',
  'img/act4/terraria/axe.png',
  'img/act4/tiles/castle.png',
  'img/act4/vfx/GigCast.png'
];
const missingGameArt = requiredGameArt.filter((f) => !files.includes(f));
if (generatedFiles.length) fail('AI-generated original art in artifact: ' + generatedFiles.join(', '));
if (generatedRefs.length) fail('AI-generated original path in artifact text: ' + generatedRefs.join(', '));
if (missingGameArt.length) fail('game art missing from artifact: ' + missingGameArt.join(', '));
if (gameArtFiles.length < 175) fail('game art in artifact: expected >=175, got ' + gameArtFiles.length);
if (!generatedFiles.length && !generatedRefs.length && !missingGameArt.length && gameArtFiles.length >= 175)
  ok('game art ships from rights queues; ' + gameArtFiles.length + ' files, zero AI-generated originals');

/* 3c. Fan art stays in the repo in full, but Pages ships only the sheets
   NEU.sheets references (js/css/html path literals, %03d seq frames expanded). */
const fanRefList = fanRefs(ROOT);
const distFan = files.filter((f) => f.startsWith('img/act4/fan/'));
const strayFan = distFan.filter((f) => !isReferencedFan(f, fanRefList));
if (strayFan.length) fail('unreferenced fan art in dist: ' + strayFan.slice(0, 5).join(', '));
else ok('dist fan files are only referenced sheets (' + distFan.length + ' files)');

/* 4. HTML keeps every anchor, id, external link, and canonical URL. */
const ids = (s) => new Set([...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const srcIds = ids(source('index.html'));
const lostIds = [...srcIds].filter((id) => !html.includes('id="' + id + '"'));
if (lostIds.length) fail('ids lost: ' + lostIds.join(', '));
const hashes = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
const dangling = hashes.filter((h) => !html.includes('id="' + h + '"'));
if (dangling.length) fail('dangling in-page anchors: ' + dangling.join(', '));
const srcExternal = [...source('index.html').matchAll(/href="(https:\/\/[^"]+)"/g)]
  .map((m) => m[1]).filter((u) => !u.startsWith('https://cdn.jsdelivr.net'));
const lostLinks = srcExternal.filter((u) => !html.includes('href="' + u + '"'));
if (lostLinks.length) fail('external links lost: ' + lostLinks.join(', '));
if (!lostIds.length && !dangling.length && !lostLinks.length)
  ok('all ids, anchors, external links, canonical URL preserved');

/* 5. Local hrefs resolve. */
const local = [...html.matchAll(/href="([^"#?:]+)"/g)].map((m) => m[1]);
for (const h of new Set(local)) {
  if (!exists(h) && !exists(h.replace(/\/$/, '') + '/index.html')) fail('broken local href: ' + h);
}
/* a stylesheet named by a script is not renamed by the build and 404s */
for (const m of html.matchAll(/["'](css\/[^"']+\.css)["']/g)) if (!exists(m[1])) fail('missing stylesheet: ' + m[1]);
if (!process.exitCode) ok('every local href resolves inside dist');

/* 6. Manifest icons and saved-game schema are still real. */
const man = JSON.parse(read('manifest.json'));
for (const icon of man.icons || []) {
  const p = String(icon.src || '').replace(/^\//, '');
  if (!exists(p)) fail('manifest icon missing: ' + icon.src);
}
if (!/neu\.save\.v1/.test(read(shell[0]))) fail('save key missing from shell bundle');
else ok('manifest icons resolve; save key neu.save.v1 is in the shell bundle');

/* 7. Allowlist: nothing unknown, nothing huge. */
const rootAllowed = new Set(['index.html', '404.html', 'CNAME', '.nojekyll', 'og.png', 'robots.txt',
  'sitemap.xml', 'llms.txt', 'humans.txt', 'manifest.json', 'apple-touch-icon.png', 'icon-512.png', 'sw.js']);
const unknown = files.filter((f) =>
  !rootAllowed.has(f) && !/^(?:assets\/(?:shell|game)\.[a-f0-9]+\.js(?:\.map)?|assets\/(?:gfx|page)\.[A-Z0-9]+\.js(?:\.map)?|assets\/shared-[A-Z0-9]+\.js(?:\.map)?)$/.test(f) &&
  !/^assets\/(?:scene(?:-chunk)?[-.][A-Z0-9]+|dark3d\.[A-Z0-9]+)\.js(?:\.map)?$/.test(f) && !/^css\/[a-z]+\.[a-f0-9]+\.css$/.test(f) &&
  !/^(?:fonts|img|audio|\.well-known)\//.test(f));
if (unknown.length) fail('files outside the artifact allowlist: ' + unknown.join(', '));
else ok('artifact file allowlist clean (' + files.length + ' files)');

const gzList = [shell[0], game[0], scene[0], dark3d[0], ...sceneChunks, gfx[0], pageGfx[0], ...shared, 'index.html'].filter(Boolean);
const gzSizes = await Promise.all(gzList.map(async (f) => (await gzipAsync(readBuf(f), { level: 9 })).length));
const kb = (n) => (n / 1024).toFixed(1) + 'K';
gzList.forEach((f, i) => {
  console.log('     ' + f.padEnd(34) + kb(readBuf(f).length).padStart(8) +
    ' raw  ' + kb(gzSizes[i]).padStart(8) + ' gzip');
});
/* GitHub limits only (owner decision 2026-11-09): a file must stay under 50 MiB */
if (fs.statSync(path.join(DIST, game[0])).size > 50 * 1024 * 1024) fail('game chunk over 50 MiB');
if (fs.statSync(path.join(DIST, shell[0])).size > 400 * 1024) fail('shell chunk over 400KB');

if (process.exitCode) { console.error('\nARTIFACT VERIFY FAILED'); process.exit(1); }
console.log('\nARTIFACT VERIFY PASS');
