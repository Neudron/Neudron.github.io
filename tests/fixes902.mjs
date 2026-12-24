/* fixes902.mjs — W4 HUD tickets (D-11, D-03, D-01, D-04, D-05, D-08).
   Run: node tests/fixes902.mjs

   Why: the Exo and Draedon fights never drew the shared YOU panel, the
   Polt intro line touched the arena frame, the Exo picker names were dim,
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

const exo = read('js/act4/boss-exo.js');
const draedon = read('js/act4/boss-draedon.js');
const polt = read('js/act4/boss-polt.js');
const bullet = read('js/game/bullet.js');
const rhythm = read('js/act4/rhythm-art.js', 'js/act4/rhythm.js');
const dm = read('js/core/danmaku.js');
const css = read('css/game.css');

/* WCAG contrast on the picker's inline background (#05070A). */
function lum(hex) {
  const c = [1, 3, 5].map(i => {
    const v = parseInt(hex.substr(i, 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

console.log('\n1. D-11 / D-03 — player HP panels');
ok('Exo draws dm.hud with the player panel only',
   /hudOpts = \{[\s\S]{0,200}panelOnly: true[\s\S]{0,200}php: playerHp, pmax: playerMax[\s\S]{0,200}NEU\.danmaku\.hudPixi\(hud\.on, F, hudOpts\)/.test(exo));
ok('Exo keeps its custom boss bar', /drawBar\(\);/.test(exo));
ok('Draedon draws dm.hud with the player panel',
   /hudOpts = \{[\s\S]{0,200}php: playerHp, pmax: playerMax[\s\S]{0,200}NEU\.danmaku\.hudPixi\(hud, F, hudOpts\)/.test(draedon));
ok('Draedon hides the corner HP text', /if \(hudEl && !hudEl\.hidden\) hudEl\.hidden = true;/.test(draedon));
ok('dm.hud guards the boss bar so panelOnly leaves it out', /if \(!o\.panelOnly\) \{/.test(dm));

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

console.log('\n3. D-05 — Exo picker contrast');
{
  const m = exo.match(/style\.color = n === sel \? '#FFD34E' : '(#[0-9A-Fa-f]{6})'/);
  ok('unselected picker colour is set on the button', !!m);
  if (m) ok('unselected names meet WCAG AA on #05070A',
            contrast(m[1], '#05070A') >= 4.5,
            m[1] + ' = ' + contrast(m[1], '#05070A').toFixed(2) + ':1');
}

console.log('\n4. D-08 / D-01 — layout');
/* Task 8 moved the intro line to AY-28 (plate clears the frame by 8px);
   the old AY-24 pin was stale, not a regression. */
ok('Polt intro keeps an 8px gap above the arena frame',
   /var ty = \(view\.AY - 28\) \| 0/.test(polt));
ok('Polt intro line still clamps below the HUD',
   /if \(ty \+ 16 > hudTop\) ty = \(hudTop - 16\) \| 0;/.test(polt));
ok('Bullet Kid result card is centred on the arena rect',
   /pop\.style\.top = \(\(AY \+ AH \/ 2\) \/ VH \* 100\)\.toFixed\(2\) \+ '%'/.test(bullet));   /* % of .bh: the box is drawn VS px per logical px */
ok('result card keeps N.N s and tightens the wide decimal cells',
   /'<b class="bh__pop-n" style="letter-spacing:-\.06em">' \+ secs\.toFixed\(1\) \+ ' s<\/b> '/.test(bullet));
ok('PHASE banner keeps its bright palette and literal text',
   bullet.includes("NEU.glyph.compact() ? '' : 'PHASE ') + phase"));
ok('game.css keeps the boss frame under .tbox', /z-index: 76/.test(css));

console.log('\n5. D-04 — rhythm score stays on the 16px grid');
ok('score line is 16px', /sm: P <= 4 \? 16/.test(rhythm) && /Pixelify Sans/.test(rhythm));
ok('score line format unchanged', /SCORE ' \+ Math\.floor\(S\.score\)/.test(rhythm));

console.log('\n6. VJ P0 / P2 — strip reveal and short-viewport menu');
const watch = /if \(strip && !strip\.__vjWatch && typeof MutationObserver !== 'undefined'\) \{\s*strip\.__vjWatch = true;\s*new MutationObserver\(function \(\) \{ if \(!wrap\.hidden && !strip\.hidden\) layout\(\); \}\)\s*\.observe\(strip, \{ attributes: true, attributeFilter: \['hidden'\] \}\);\s*\}/;
ok('Polt layout re-runs when #tphud is revealed', watch.test(polt));
ok('Draedon layout re-runs when #tphud is revealed', watch.test(draedon));
ok('Exo layout re-runs when #tphud is revealed', watch.test(exo));
ok('Draedon reserves space for the YOU panel when the strip is shown',
   /var reserve = strip && !strip\.hidden \? 72 : 0;[\s\S]{0,120}box\.AY \+ box\.AH \+ reserve > h - floor/.test(draedon));
ok('Exo reserves space for the YOU panel when the strip is shown',
   /var reserve = strip && !strip\.hidden \? 72 : 0;[\s\S]{0,120}box\.AY \+ box\.AH \+ reserve > h - floor/.test(exo));
ok('short-viewport menu rule is present',
   /@media \(max-height: 800px\) \{\s*\.menu__win \{ padding: 16px; \}\s*(?:\.menu__keys \{ margin-top: 4px; \}\s*)?\.menu__screen \{ gap: 4px; margin: 12px 0 8px; \}\s*\.menu__act, \.menu__tier \{ min-height: 40px; padding: 6px 12px; \}\s*\}/.test(css));
ok('short-viewport menu keeps the key hint inside the panel',
    /@media \(max-height: 800px\) \{[\s\S]*?\.menu__keys \{ margin-top: 4px; \}[\s\S]*?\n\}/.test(css));

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
