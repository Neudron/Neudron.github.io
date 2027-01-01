/* fixes902.mjs — W4 HUD tickets (D-11, D-03, D-01, D-04, D-05, D-08).
   Run: node tests/fixes902.mjs

   Why: the Draedon fight never drew the shared YOU panel, the
   Polt intro line touched the arena frame,
   and the Bullet Kid result card sat over the arena's top frame. This
   suite pins the source contracts and the shared dm.hud panelOnly path. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const read = (...fs) => fs.map(f => readSrc(path.join(ROOT, f), 'utf8')).join('\n');

const polt = read('js/act4/boss-polt.js');
const dm = read('js/core/danmaku.js');


console.log('\n2. dm.hud panelOnly behaviour (jsdom)');
{
  const dom = new JSDOM('<!doctype html><body><p id="bhLive"></p></body>',
                        { runScripts: 'outside-only' });
  const w = dom.window;
  const drawn = [];
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k === 'measureText') return () => ({ width: 20 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient')
        return () => ({ addColorStop() {} });
      if (k === 'fillText') return s => drawn.push(String(s));
      if (typeof k === 'string') return () => {};
      return undefined;
    },
    set() { return true; }
  });
  w.HTMLCanvasElement.prototype.getContext = () => ctx;
  w.eval(dm);
  const F = { clock: 1, hudAt: 0, hitAt: 0, chip: 1, dashCd: 0, dashCdMax: 0.3,
              adren: 0, adrenT: 0, rage: 0, rageT: 0, live: '' };
  const full = { w: 800, h: 600, AY: 40, AH: 400, hp: 50, max: 100,
                 php: 6, pmax: 6, phase: 1, name: 'testboss' };
  w.NEU.danmaku.hud(ctx, F, full);
  ok('full hud draws the boss name and the YOU panel',
     drawn.indexOf('testboss') >= 0 && drawn.indexOf('YOU') >= 0);
  drawn.length = 0;
  w.NEU.danmaku.hud(ctx, F, Object.assign({}, full, { panelOnly: true }));
  ok('panelOnly keeps the YOU panel', drawn.indexOf('YOU') >= 0);
  ok('panelOnly drops the boss name', drawn.indexOf('testboss') < 0);
  ok('screen-reader line reports player HP',
     /HP 6\/6, testboss phase 1/.test(w.document.getElementById('bhLive').textContent));
  dom.window.close();
}


console.log('\n6. VJ P0 / P2 — strip reveal and short-viewport menu');
const watch = /if \(strip && !strip\.__vjWatch && typeof MutationObserver !== 'undefined'\) \{\s*strip\.__vjWatch = true;\s*new MutationObserver\(function \(\) \{ if \(!wrap\.hidden && !strip\.hidden\) layout\(\); \}\)\s*\.observe\(strip, \{ attributes: true, attributeFilter: \['hidden'\] \}\);\s*\}/;
ok('Polt layout re-runs when #tphud is revealed', watch.test(polt));

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
