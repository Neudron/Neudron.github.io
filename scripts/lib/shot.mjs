/* What the browser scripts (scripts/<fight>/shot, zoo, film, perf) share: the browser, a dev server of this tree, frames and contact sheets. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const ROOT = path.resolve(import.meta.dirname, '../..');
const { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');

export const launch = (...args) => chromium.launch({ executablePath: process.env.CHROME || process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', ...args] });

/** A port that serves this tree: the given one if its dev server runs here, else our own on a free port, which ends with this process.
    Every worktree uses the same port numbers, so a server that answers may well show another tree's code. */
export async function serve(port) {
  const root = await fetch(`http://127.0.0.1:${port}/__dev/root`).then((r) => r.text(), () => null);
  if (root === ROOT) return port;
  if (root !== null) console.error(`port ${port} serves another tree, starting our own server`);
  const c = spawn(process.execPath, ['--no-warnings', path.join(ROOT, 'scripts/dev.mjs')], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1', NEU_NO_RELOAD: '1' }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const own = await new Promise((ok, no) => { c.once('message', ok); c.once('exit', (code) => no(new Error('dev server exited with ' + code))); });
  c.unref(); c.channel.unref();
  return own;
}

/** page.screenshot without its waits, and a PNG encoder three times as fast: the same pixels, a larger file */
const sessions = new WeakMap();
export async function frame(page, file, clip) {
  if (!sessions.has(page)) sessions.set(page, await page.context().newCDPSession(page));
  const [x, y] = clip ? await page.evaluate(() => [scrollX, scrollY]) : [0, 0];   /* the clip is in window px, the protocol's in page px */
  const { data } = await sessions.get(page).send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, ...(clip && { clip: { ...clip, x: clip.x + x, y: clip.y + y, scale: 1 } }) });
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
}

/** --one: print the frames. Else one picture (--gif: an animated webp) and the frames are deleted, /tmp is memory */
export function finish(dir, shots, out, o, every) {
  if (o.one) { console.log(shots.join('\n')); return; }
  if (o.gif) { out = out.replace(/\.png$/, '.webp'); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(60 / every), '-pattern_type', 'glob', '-i', dir + '/*.png', '-loop', '0', out]); }
  else { const c = +(o.cols || (shots.length > 6 ? 3 : shots.length > 1 ? 2 : 1)); execFileSync('montage', [...shots, '-tile', c + 'x', '-geometry', (shots.length > 1 ? Math.round(1920 / c) + 'x' : '') + '+4+4', '-background', '#222', '-depth', '8', '-define', 'png:compression-level=1', out]); }
  fs.rmSync(dir, { recursive: true, force: true }); console.log(out);
}
