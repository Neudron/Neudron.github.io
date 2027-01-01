/* fixes127.mjs — settings FF3PR + keybinds page (W1.7)
   Run: node tests/fixes127.mjs

   Why: restyle settings into FF3 Pixel Remaster two-pane configuration
   window with deep blue ramp, pointing-hand cursor, keyboard-driven navigation,
   and comprehensive keybinds page with conflict swapping. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const read = f => readSrc(path.join(ROOT, f), 'utf8');

const GAME_CSS = read('css/game.css');

/* ── 1. keys.js DEFS includes 'e' ─────────────────────────────── */

/* ── 2. settings.js two-pane & Keybinds category (regex) ──────── */

/* ── 3. game.css: settings in the DR panel kit (2026-11-23 rework; it
   replaced the FF3PR blue ramp and the pointing hand) ──────────── */
console.log('\n3. game.css styling');

// Font sizes multiples of 16px in game.css sett rules
const settCss = GAME_CSS.slice(GAME_CSS.indexOf('/* ── Settings, in the DR panel kit'), GAME_CSS.indexOf('/* Dungeon dock (tphud.js'));
const fontMatches = settCss.matchAll(/font(?:-size)?:\s*[^;]*?(\d+)px/g);
const sizes = [...fontMatches].map(m => +m[1]);
ok('sett CSS font sizes are all multiples of 16px', sizes.length > 0 && sizes.every(s => s % 16 === 0));

/* ── 4. functional boot in JSDOM ──────────────────────────────── */
console.log('\n4. functional panel & keybinds in JSDOM');
{
  const HTML = read('index.html');
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/', runScripts: 'outside-only' });
  const w = dom.window;
  w.AudioContext = class { constructor() {} };
  w.webkitAudioContext = w.AudioContext;
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();

  for (const f of ['core/quest.js', 'core/save.js', 'core/keys.js', 'core/glyph.js', 'core/settings.js']) {
    w.eval(read(path.join('js', f)));
  }

  w.NEU.settings.open();
  const panel = w.document.querySelector('.sett');
  ok('panel opened', panel && panel.hidden === false);

  const cats = [...w.document.querySelectorAll('.sett__cat, [data-cat]')].map(e => e.textContent.trim());
  ok('categories include Keybinds', cats.some(c => /Keybinds/i.test(c)));
  ok('categories include Config', cats.some(c => /Config/i.test(c)));
  ok('categories include Sound', cats.some(c => /Sound/i.test(c)));
  ok('categories include Display', cats.some(c => /Display/i.test(c)));
  ok('categories include Accessibility', cats.some(c => /Accessibility/i.test(c)));

  const keyReset = w.document.getElementById('settKeysReset');
  ok('reset controls/keybinds button exists', !!keyReset);

  // Check keybind rows in #settKeys
  const settKeys = w.document.getElementById('settKeys');
  ok('#settKeys element exists', !!settKeys);
  const rows = [...settKeys.querySelectorAll('.sett__row')];
  ok('one row per keys.rows() entry (resid Task 2)', rows.length === w.NEU.keys.rows().length);

  const texts = rows.map(r => r.textContent);
  ok('z row lists confirm / melee / ranged', texts.some(t => /Z/i.test(t) && /confirm/i.test(t)));
  ok('e row lists interact (resid Task 2: labels from keys.js)', texts.some(t => /interact/i.test(t)));

  // Test capture on a keybind row
  const zBtn = rows.find(r => /confirm/i.test(r.textContent)).querySelector('button');
  ok('Z button found', !!zBtn);
  zBtn.click();
  ok('capture mode shows press a key…', zBtn.getAttribute('aria-label') === 'press a key…' && !!zBtn.querySelector('[data-glyph="key"]') && zBtn.querySelector('.glyph__copy').textContent === 'press a key…');

  // Cancel with Escape
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok('after Esc cancel, panel remains open', panel.hidden === false);
  const curZBtn = settKeys.querySelectorAll('.sett__row')[4].querySelector('button');
  ok('button text restored', curZBtn.getAttribute('aria-label').includes('confirm') && !curZBtn.querySelector('[data-glyph="key"]'));

  // Conflict swapping
  w.NEU.keys.set('z', 'x');
  ok('z bound to x', w.NEU.keys.get('z') === 'x');
  ok('x swapped to z', w.NEU.keys.get('x') === 'z');

  // Reset controls
  keyReset.click();
  ok('reset restores z to z', w.NEU.keys.get('z') === 'z');
  ok('reset restores x to x', w.NEU.keys.get('x') === 'x');

  // Keyboard navigation: Esc inside right pane backs out to category list
  const paneInput = [...w.document.querySelectorAll('.sett__pane:not([hidden]) button')].find(b => !b.closest('[hidden]')); /* skip the hidden tier-confirm buttons (resid 9950) */
  if (paneInput) paneInput.focus();
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok('Esc from pane backs out to category list', panel.hidden === false && !!w.document.activeElement.classList.contains('sett__cat'));

  // Esc from category list closes settings
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok('Esc from category list closes settings', panel.hidden === true);
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
