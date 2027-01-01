/* Shared helpers for scripts/<boss>/shot.mjs: auto-start ephemeral dev.mjs if PORT is down,
   and assemble contact sheets with ffmpeg (12x faster than ImageMagick montage). */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function ensureDevServer(port) {
  const probe = async (p) => {
    try { const r = await fetch(`http://127.0.0.1:${p}/`, { signal: AbortSignal.timeout(400) }); return r.ok; }
    catch { return false; }
  };
  if (await probe(port)) return { port, stop() {} };
  const free = await new Promise((res, rej) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
    s.on('error', rej);
  });
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts/dev.mjs')], {
    cwd: ROOT, env: { ...process.env, PORT: String(free), NEU_NO_RELOAD: '1' }, stdio: 'ignore'
  });
  const stop = () => { try { child.kill(); } catch {} };
  process.once('exit', stop);
  for (let i = 0; i < 80; i++) {
    if (await probe(free)) return { port: free, stop };
    await new Promise((r) => setTimeout(r, 50));
  }
  stop();
  throw new Error(`dev server did not start on :${free} (and nothing listened on :${port})`);
}

export function contactSheet(shots, cols, out, width = 1920) {
  if (shots.length === 1) { fs.copyFileSync(shots[0], out); return; }
  const rows = Math.ceil(shots.length / cols);
  const tw = Math.round(width / cols);
  const dir = path.dirname(shots[0]);
  const sameDir = shots.every((f) => path.dirname(f) === dir);
  if (sameDir) {
    try {
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-pattern_type', 'glob', '-i', path.join(dir, '*.png'),
        '-vf', `scale=${tw}:-1:flags=neighbor,tile=${cols}x${rows}:padding=8:margin=4:color=#222222`,
        '-compression_level', '1', out
      ]);
      return;
    } catch {}
  }
  execFileSync('montage', [...shots, '-tile', cols + 'x', '-geometry', tw + 'x+4+4', '-background', '#222', out]);
}
