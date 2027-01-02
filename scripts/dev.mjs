#!/usr/bin/env node
/* scripts/dev.mjs — Phase 1 live-reload dev server (strangler plan).
 *
 * Static server over the repo root on 127.0.0.1, with SSE-driven live reload:
 *   - fs.watch (recursive) debounces ~200 ms, then broadcasts 'reload'.
 *   - 20 s heartbeat keeps the EventSource alive through proxies.
 *   - The reload snippet is injected ONLY into the served index.html.
 *   - On reload, the current scene + URL params are stashed in sessionStorage
 *     and re-applied after the page boots (best-effort via NEU.dev.run).
 *
 *   npm run dev            # http://127.0.0.1:3000 (PORT env overrides)
 *   PORT=4000 npm run dev
 *
 * Local-only: never shipped (not in build SHELL/GAME lists, not in CI).
 * # ponytail: no websocket, no HMR module graph — full page reload. Good
 * enough until Phase 2's kernel owns scene state.
 */
import http from 'node:http';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSource, tsTwin } from './lib/source.mjs';
import { context as esbuildContext } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 3000);
const IGNORE = new Set([
  'node_modules', '.git', 'dist', '.parity', 'memory', 'plans', 'tests',
  '.worktrees', '_sources', 'local-assets', '.opencode', '.claude', '.agents',
  '.githooks', '_scripts', '.codegraph'
]);
const STUDIO = path.join(ROOT, 'plans', 'studio');   // what the developer menu (js/studio) saves

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.map': 'application/json' };

const clients = new Set();
let debounce = null;
function broadcast() {
  for (const res of clients) {
    try { res.write('event: reload\ndata: 1\n\n'); } catch { /* drop */ }
  }
}
function scheduleReload() {
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => { debounce = null; broadcast(); }, 200);
}

const DEV_BUNDLE = { '/__dev/gfx.js': 'js/render/gfx.ts', '/__dev/page-gfx.js': 'js/render/page.ts' };
const bundleState = new Map();
function markBundlesDirty(rel) {
  if (!rel || /^js[\\/]/.test(rel) || rel === 'package.json') {
    for (const st of bundleState.values()) st.dirty = true;
  }
}
async function getDevBundle(urlPath) {
  let st = bundleState.get(urlPath);
  if (!st) {
    st = { ctx: null, text: null, dirty: true, inflight: null };
    bundleState.set(urlPath, st);
  }
  if (st.text !== null && !st.dirty) return st.text;
  if (!st.inflight) {
    st.inflight = (async () => {
      try {
        if (!st.ctx) {
          st.ctx = await esbuildContext({
            absWorkingDir: ROOT, entryPoints: [path.join(ROOT, DEV_BUNDLE[urlPath])],
            bundle: true, format: 'iife', target: 'es2020', write: false, logLevel: 'silent'
          });
        }
        st.dirty = false;
        const r = await st.ctx.rebuild();
        st.text = r.outputFiles[0].text;
        return st.text;
      } finally { st.inflight = null; }
    })();
  }
  return st.inflight;
}

// Watch only top-level source dirs/files so Linux inotify never descends into node_modules, .git, tests or .worktrees.
function watchDir(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (IGNORE.has(e.name)) continue;
    const full = path.join(dir, e.name);
    try {
      fs.watch(full, { recursive: e.isDirectory() }, (_ev, name) => {
        const rel = name ? path.join(e.name, String(name)) : e.name;
        if (rel.endsWith('.timings.json')) return;
        markBundlesDirty(rel);
        scheduleReload();
      });
    } catch { /* platform without recursive watch */ }
  }
}

const SNIPPET = `<script>
(function(){
  try {
    var scene = (window.NEU && (NEU.scene && NEU.scene.name) || (NEU.dark && NEU.dark.running && 'dark') || (NEU.bullet && NEU.bullet.running && 'bullet') || (NEU.deck && NEU.deck.running && 'deck'));
    if (scene) sessionStorage.setItem('neu:dev:scene', scene);
    sessionStorage.setItem('neu:dev:url', location.pathname + location.search + location.hash);
  } catch (e) {}
  var es = new EventSource('/__reload');
  es.addEventListener('reload', function () {
    try {
      var s = sessionStorage.getItem('neu:dev:scene');
      if (s) sessionStorage.setItem('neu:dev:pending', s);
    } catch (e) {}
    location.reload();
  });
  es.addEventListener('open', function () { /* connected */ });
  // restore best-effort after boot
  window.addEventListener('load', function () {
    setTimeout(function () {
      try {
        var pending = sessionStorage.getItem('neu:dev:pending');
        if (!pending) return;
        sessionStorage.removeItem('neu:dev:pending');
        if (window.NEU && NEU.dev && typeof NEU.dev.run === 'function') NEU.dev.run(pending);
      } catch (e) {}
    }, 400);
  });
  // 20s heartbeat is server-side; client just keeps the connection open.
})();
</script>`;

/* GET /__studio/<name>.json reads a saved config, POST writes <name>.json or <name>.png. Only this page may write, only here. */
function studio(req, res, name) {
  const end = (code, body) => { res.writeHead(code, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  if (!/^[a-z0-9-]{1,40}\.(json|png)$/.test(name)) return end(400, { error: 'bad name' });
  const file = path.join(STUDIO, name);
  if (req.method === 'GET') {
    if (!fs.existsSync(file)) return end(200, null);
    res.writeHead(200, { 'content-type': MIME[path.extname(name)], 'cache-control': 'no-store' });
    res.end(fs.readFileSync(file)); return;
  }
  if (req.method !== 'POST' || !req.headers.origin || new URL(req.headers.origin).host !== req.headers.host) return end(403, { error: 'not from this page' });
  const parts = []; let size = 0;
  req.on('data', (d) => { size += d.length; if (size > 8e6) { end(413, { error: 'too big' }); req.destroy(); } else parts.push(d); });
  req.on('end', () => {
    let body = Buffer.concat(parts);
    try {
      if (name.endsWith('.json')) {
        const cfg = JSON.parse(body.toString('utf8'));
        cfg.base = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
        body = JSON.stringify(cfg, null, 1);
      }
      fs.mkdirSync(STUDIO, { recursive: true });
      fs.writeFileSync(file + '.tmp', body); fs.renameSync(file + '.tmp', file);   // a crash mid-write never eats the last good save
      end(200, { ok: true, file: path.relative(ROOT, file) });
    } catch (e) { end(400, { error: String(e.message || e) }); }
  });
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/__reload') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache',
      'connection': 'keep-alive', 'access-control-allow-origin': '*' });
    res.write('retry: 1000\n\n');
    clients.add(res);
    const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch { /* */ } }, 20000);
    req.on('close', () => { clearInterval(hb); clients.delete(res); });
    return;
  }
  if (url === '/__dev/root') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(ROOT); return; }   // whose code is this? scripts/lib/shot.mjs asks
  if (url.startsWith('/__studio/')) { studio(req, res, url.slice(10)); return; }
  let p = decodeURIComponent(url.split('?')[0]);
  if (p === '/') p = '/index.html';
  /* The Pixi renderer (js/render/gfx.ts) is an ES-module bundle the build appends to the game chunk.
     Source pages never loaded it, so every Pixi-only scene (the walking engine) drew black on dev/LAN links. */
  /* the page renderer (js/render/page.ts) likewise: the background stars paint only through it */
  if (DEV_BUNDLE[p]) {
    getDevBundle(p)
      .then((text) => { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' }); res.end(text); })
      .catch((e) => { res.writeHead(500, { 'content-type': 'text/plain' }); res.end(String(e)); });
    return;
  }
  const f = path.join(ROOT, p);
  const ts = tsTwin(f); // renamed x.js → x.ts: serve the type-stripped text under the .js URL
  if (!f.startsWith(ROOT) || !fs.existsSync(ts || f) || fs.statSync(ts || f).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return;
  }
  const ext = path.extname(f).toLowerCase();
  if (ts || ext === '.ts') { // TypeScript source: browsers get the type-stripped JS
    res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' });
    res.end(readSource(ts || f));
    return;
  }
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
  if (ext === '.html') {
    let src = fs.readFileSync(f, 'utf8');
    src = src.replace('</head>', (process.env.NEU_NO_RELOAD ? '' : SNIPPET) + (p === '/index.html' ? '<script>window.__NEU_PAGE_GFX_URL__="/__dev/page-gfx.js";["keydown","keyup","keypress"].forEach(function(t){addEventListener(t,function(e){if(window.__studioKeys)__studioKeys(e)},true)})</script>' : '') + '</head>');
    if (p === '/index.html') src = src.replace('</body>', '<script src="/__dev/gfx.js" async></script><script src="/js/studio/studio.js"></script></body>');
    res.end(src);
  } else {
    fs.createReadStream(f).pipe(res);
  }
});

server.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  const { port } = server.address();   // PORT=0: any free one
  console.log(`dev: http://127.0.0.1:${port}  (SSE live reload on, Ctrl+C to stop)`);
  process.send?.(port);
});
server.on('error', (e) => { console.error('dev: ' + e.message); process.exit(1); });
const shutdown = () => {
  for (const st of bundleState.values()) st.ctx?.dispose?.().catch(() => {});
  server.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
