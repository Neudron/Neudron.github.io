/* serve.mjs — 127.0.0.1-only static server of the worktree root.
   Serves source js/ (not dist/) so the harness measures what ships from main.
   Ephemeral port: no clash with other worktrees or a developer's server. */
import { readSrc, srcExists, srcStat, srcPath } from './src.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8' };

export function startServer(root) {
  const ROOT = path.resolve(root);
  const server = http.createServer((req, res) => {
    const remote = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (remote !== '127.0.0.1') { res.destroy(); return; }
    let p;
    try { p = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); res.end('bad'); return; }
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT + path.sep) || !srcExists(f) || srcStat(f).isDirectory()) {
      res.writeHead(404); res.end('nope'); return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream',
      'cache-control': 'no-store' });
    fs.createReadStream(srcPath(f)).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    resolve({ url: 'http://127.0.0.1:' + server.address().port,
              close: () => new Promise((r) => server.close(r)) });
  }));
}
