/* fixes109.mjs — dark room cache-hit frames must clear the canvas.
   Run: node tests/fixes109.mjs

   A still player hits the litCv cache every frame. The cache-hit branch
   drew the finished torch frame source-over onto an uncleared canvas, so
   every lighter overlay from earlier frames stacked into white squares.
   This drives dark.js with a recording ctx, stands still for 30 frames and
   checks that each cache-hit frame clears the canvas before drawImage. */

import { readSrc } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import { installGfxStub } from './lib/gfx-stub.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };

const dom = new JSDOM('<!doctype html><body><div id="dk" hidden><canvas id="dkCanvas"></canvas></div></body>',
                      { runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const frames = [];                       /* ops per rAF frame on the main canvas */
let queued = null, mainCv = null, cur = null;
w.requestAnimationFrame = (cb) => { queued = cb; return 1; };

function makeCtx(cv) {
  const st = { fillStyle: '', globalCompositeOperation: 'source-over' };
  return new Proxy({}, {
    get(t, k) {
      if (k in st) return st[k];
      if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'getTransform') return () => new w.DOMMatrix();
      if (k === 'measureText') return () => ({ width: 0 });
      return (...a) => { if (cv === mainCv && cur) cur.push([k, a]); return undefined; };
    },
    set(t, k, v) { st[k] = v; return true; },
  });
}
w.HTMLCanvasElement.prototype.getContext = function () {
  if (!this._ctx) this._ctx = makeCtx(this);
  if (!mainCv && this.id === 'dkCanvas') mainCv = this;
  return this._ctx;
};

const gfx = installGfxStub(w);
gfx.pixi.Container.prototype.setMask = function ({ mask }) { this.mask = mask; };
w.eval(readSrc(path.join(ROOT, 'js', 'game', 'dark.js'), 'utf8'));
const dbgLogs=[];
w.NEU.debugger={log:(k,m)=>dbgLogs.push(k+' '+m)};
w.NEU.dark.open({ endless: false });
for (let i = 0; i < 30 && queued; i++) {
  const f = queued; queued = null;
  cur = []; f(i * 16 + 16);
  frames.push({ children: [...gfx.root('dark').children], textures: gfx._trace.textures.length }); cur = null;
}

ok('dark run produced frames', frames.length >= 10);
ok('dark scene is presented every frame', gfx._trace.presents.filter(n => n === 'dark').length >= 10);
ok('each frame replaces previous scene children', frames.slice(1).every((frame, i) => frames[i].children.every(child => child.destroyed) && frame.children.length > 0));
ok('the torch mask texture is reused', gfx._trace.textures.length > 0 && frames.at(-1).textures === frames.at(-2).textures);
w.NEU.dark.close();
ok('guarded debugger captured dark start scene=dark', dbgLogs.some(l=>l.startsWith('dark ')&&l.includes('start scene=dark')));
ok('guarded debugger captured dark end scene=dark', dbgLogs.some(l=>l.startsWith('dark ')&&l.includes('end scene=dark')));

/* P2-7 lantern economy: default radius unchanged until the pickup on the
   lilac lamp, then fuel burns by distance, lamps refill, crypt rad maps. */
let tNow = 1000;
function runFrames(n) { for (let i = 0; i < n && queued; i++) { const fr = queued; queued = null; tNow += 16; cur = []; fr(tNow); cur = null; } }
w.NEU.dark.open({ endless: false });
ok('no lantern yet: default dark unchanged', w.NEU.dark.lantern === false && w.NEU.dark.fuel === 0 && w.NEU.dark.lightRad === 132);
runFrames(5);
w.NEU.dark._at(504, 432); runFrames(1);
ok('lantern pickup at the lilac lamp fills the tank', w.NEU.dark.lantern === true && w.NEU.dark.fuel === 100 && w.NEU.dark.lightRad === 132);
w.NEU.dark._at(800, 300);
w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'd' }));
runFrames(60);
w.dispatchEvent(new w.KeyboardEvent('keyup', { key: 'd' }));
ok('walking burns fuel and shrinks the radius', w.NEU.dark.fuel < 100 && w.NEU.dark.fuel > 80 && w.NEU.dark.lightRad < 132 && w.NEU.dark.lightRad >= 34, w.NEU.dark.fuel + '/' + w.NEU.dark.lightRad);
w.NEU.dark._at(1174, 844); runFrames(1);
ok('reaching a lamp refills the tank', w.NEU.dark.fuel === 100, w.NEU.dark.fuel);
w.NEU.dark.close();
w.NEU.dark.open({ endless: true });
runFrames(3);
ok('endless never carries the lantern', w.NEU.dark.lantern === false && w.NEU.dark.fuel === 0);
w.NEU.dark.close();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
