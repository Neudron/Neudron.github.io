/* The mage: one stage, two modes. NEU.mage is the shop (kernel mode `mage`), NEU.cards the duel (`cards`).
   gfx.ts mounts it with the art (M2); without art (jsdom, no WebGL) everything but the picture still runs.
   This file owns the walk-up and leave, the keys, the mouse, the box of words, and what a result pays. */
import type { MageArt, ArtOptions } from './art/index.ts';
import type { Stage } from './types.ts';
import { Duel, type Cue } from './duel.ts';
import { newVigil, TIERS } from './rules.ts';
import { line } from './voice.ts';
import { makeShop, type Thing } from './shop.ts';
import { mageSound, mageSpeak, hushSounds } from './audio.ts';

type Mode = 'off' | 'shop' | 'duel';
/** frames: the world stops, the camera pushes in, black, the table opens from its candles; out is the same backwards */
const FREEZE = 8, PUSH = 20, BLACK = 4, OPEN = 18, CUT = 6, CAST = 30;
const FONT = '16px "Pixelify Sans", monospace', BONE = '#e8e0dc', DIM = '#8a809c', GOLD = '#c49654';

export function mountMage(NEU: any, createArt?: (renderer: any, opts: ArtOptions) => MageArt): void {
  const wrap = document.getElementById('mage'), placeholder = document.getElementById('mageCanvas') as HTMLCanvasElement | null;
  if (!wrap || !placeholder || NEU.mage) return;
  const sayEl = document.getElementById('mageSay')!, things = document.getElementById('mageThings')!;
  NEU.tune?.table?.('mage.tiers', TIERS);

  let mode: Mode = 'off', art: MageArt | null = null, over: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null, sprite: any = null;
  let duel: Duel | null = null, paid = false, died = false, ending = 0, dealt = 0, zHeld = false;
  let trans: { out: boolean; f: number; snap: HTMLCanvasElement | null } | null = null, lastSnap: HTMLCanvasElement | null = null, cast = -1, clock = 0, idle = 0;
  const aim = { x: 0.5, y: 0.5 };
  /* the words over the shop are repainted and re-uploaded only when they change */
  let dirty = true, typed = -1;
  const look: Stage = { him: 18, you: 15, look: 0, mood: 'still', hand: 'rest', wax: 0, hat: 0 };
  let said = '', shown = 0, wares: { id: string; price: number }[] = [], waresOf: Thing[] | null = null, keysOf = '';

  const reduced = (): boolean => !!NEU.motion?.reduced?.();
  const flagged = (k: string): boolean => !!NEU.save?.flagged?.(k);
  const extra = (): number => (NEU.boss?.withHeart ? NEU.boss.withHeart(15) - 15 : 0);
  const label = (k: string): string => String(NEU.keys?.label?.(k) ?? k).toLowerCase();

  /** the box of words. Screen readers get the whole line at once; the drawn one types */
  function speak(text: string): void {
    said = text; shown = reduced() ? text.length : 0; sayEl.textContent = text; dirty = true;
    hushSounds();   /* the cursor runs along the wares faster than he talks */
    if (mode === 'shop') mageSpeak(NEU, text);
  }
  const shop = makeShop(NEU, speak);

  /* ── the stage ──────────────────────────────────────────────── */
  function build(): void {
    if (!NEU.gfx || over) return;
    over = document.createElement('canvas'); over.width = 640; over.height = 360; ctx = over.getContext('2d');
    if (!createArt || !NEU.gfx.renderer) return;
    try {
      art = createArt(NEU.gfx.renderer, {
        motion: { reduced, calmFlash: () => !!NEU.motion?.calmFlash?.() },
        icon: (id) => { const d = NEU.items?.get?.(id), c = document.createElement('canvas'); if (!d) return null; NEU.shopkit?.icon(d, c); return c; },
      });
      art.ready.catch((e) => console.error('mage art', e));
      const pixi = NEU.gfx.pixi, tex = pixi.Texture.from(over);
      tex.source.scaleMode = 'nearest';
      sprite = new pixi.Sprite(tex); art.top.addChild(sprite);
    } catch (e) { art = null; console.error('mage art', e); }
  }
  /* the art is built once and only lent to a root: gfx.release would destroy it with the root */
  function detach(): void { art?.view.parent?.removeChild(art.view); }

  function setMode(next: Mode): void {
    const was = mode === 'shop' ? 'mage' : mode === 'duel' ? 'cards' : null;
    mode = next; dirty = true;
    const name = next === 'shop' ? 'mage' : next === 'duel' ? 'cards' : null;
    if (was && was !== name) {
      const st = NEU.kernel?.stack, i = st ? st.indexOf(was) : -1;
      if (i >= 0) st.splice(i, 1);
      detach(); NEU.gfx?.release?.(was);
      if (NEU.activeMinigame === was) NEU.activeMinigame = null;
    }
    api.active = next === 'shop';
    wrap!.hidden = next === 'off';
    if (!name) return;
    NEU.kernel?.push?.(name);
    NEU.activeMinigame = name;
    build();
  }

  function show(): void {
    if (mode === 'off' || !NEU.gfx) return;
    const name = mode === 'shop' ? 'mage' : 'cards', root = NEU.gfx.root(name);
    if (art && art.view.parent !== root) root.addChild(art.view);
    NEU.gfx.present(name, placeholder);   /* always the page's own canvas: gfx swaps its in and out */
  }

  /* ── in and out ─────────────────────────────────────────────── */
  function begin(): void {
    /* from the room: keep its last frame, to push in on. Before the kernel push, or the bridge would take our own */
    const fromRoom = NEU.kernel?.current?.() === 'plat';
    const snap = fromRoom && !reduced() ? NEU.kernel.bridge?.() ?? null : null;
    lastSnap = snap;
    /* he stands in the room as entity `mage`: push in on him, not on the middle of the screen */
    const him = snap && NEU.plat?.level0?.()?.entities?.find((e: any) => e.t === 'mage'), cam = him && NEU.plat.cam?.(), v = him && NEU.plat.view?.();
    aim.x = cam && v ? ((him.x + 0.5) * 16 - cam.x) / v.w : 0.5;
    aim.y = cam && v ? (him.y * 16 - 24 - cam.y) / v.h : 0.5;
    trans = { out: false, f: snap || reduced() ? 0 : FREEZE + PUSH + BLACK, snap };
  }
  function end(): number { return reduced() ? CUT : OPEN + BLACK + (trans?.snap ? PUSH : 0); }
  function leave(): void {
    if (mode !== 'shop' || trans?.out) return;
    trans = { out: true, f: 0, snap: lastSnap };
  }
  function stepTrans(frames: number): void {
    if (!trans) return;
    trans.f += frames;
    if (!trans.out) { if (trans.f >= (reduced() ? CUT : FREEZE + PUSH + BLACK + OPEN)) trans = null; return; }
    if (trans.f >= end()) close();
  }
  /** draws the transition over the stage; returns how far the table is open, 0..1 */
  function drawTrans(c: CanvasRenderingContext2D): number {
    if (!trans) return 1;
    const black = (): number => { c.fillStyle = '#000'; c.fillRect(0, 0, 640, 360); return 0; };
    const room = (k: number): number => {
      const e = k * k, z = 1 + e, sn = trans!.snap;   /* ease in: 1x to 2x on his table */
      const at = (a: number): number => Math.max(0, Math.min(1 - 1 / z, 0.5 + (a - 0.5) * e - 0.5 / z));
      if (sn) c.drawImage(sn, at(aim.x) * sn.width, at(aim.y) * sn.height, sn.width / z, sn.height / z, 0, 0, 640, 360);
      return 0;
    };
    const f = trans.f;
    if (reduced()) return black();
    if (!trans.out) {
      if (f < FREEZE + PUSH) return room(Math.max(0, f - FREEZE) / PUSH);
      if (f < FREEZE + PUSH + BLACK) return black();
      return (f - FREEZE - PUSH - BLACK) / OPEN;
    }
    if (f < OPEN) return 1 - f / OPEN;
    if (f < OPEN + BLACK) return black();
    return room(1 - (f - OPEN - BLACK) / PUSH);
  }

  /* ── the shop ───────────────────────────────────────────────── */
  function open(): void {
    if (mode === 'duel') return;
    if (mode === 'off') begin();
    cast = -1; idle = 0;
    him = flagged('mage_beaten') ? 1 : 18; you = 15 + extra();
    setMode('shop');
    shop.open();
    speak(line(flagged('mage_beaten') ? 'after' : flagged('mage_met') ? 'again' : 'first'));
    NEU.save?.flag?.('mage_met', true);
    buttons(true); show(); focusShop();
  }

  /** esc and x: the first time he says what a spell does, then you may go */
  function exit(): void {
    if (!flagged('mage_warned')) { NEU.save?.flag?.('mage_warned', true); speak(line('warn')); return; }
    leave();
  }
  function deal(how: ReturnType<typeof shop.confirm>): void {
    if (how === 'bought') { art?.slide(shop.state.sel, 'buy'); mageSound(NEU, 'coins'); }
    else if (how === 'sold') { art?.slide(99, 'sell'); mageSound(NEU, 'coins'); }   /* the thing is gone: only the coins cross */
    if (how) { buttons(); dirty = true; }
  }
  function provoke(): void {
    if (mode !== 'shop' || cast >= 0) return;
    if (flagged('mage_beaten')) { speak(line('after')); return; }   /* one candle: there is nothing left to play for */
    cast = 0; trans = null;
    NEU.sfx?.whoosh?.();
    speak('');
  }

  const mine = (): boolean => shop.state.row === 'mine';
  /** the things exist as real buttons for screen readers and tab; the picture is on the canvas */
  function buttons(force = false): void {
    const s = shop.state;
    const key = s.row + '|' + s.list.map((t) => t.id + ':' + t.n + (t.worn ? 'w' : '')).join(',');
    if (!force && key === keysOf) return;
    keysOf = key;
    const at = Array.prototype.indexOf.call(things.children, document.activeElement);
    things.textContent = '';
    const add = (text: string, act: () => void, focus?: () => void): void => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
      b.addEventListener('click', act); if (focus) b.addEventListener('focus', focus);
      things.appendChild(b);
    };
    s.list.forEach((t, i) => {
      const d = NEU.items.get(t.id);
      add(line(s.row === 'mine' ? 'uiSell' : 'uiBuy') + ' ' + d.name.toLowerCase() + ', ' + line('uiCoins', t.price) + (t.n > 1 ? ', ' + line('uiHeld', t.n) : '') + (t.worn ? ', ' + line('uiWorn') : ''),
        () => { shop.point(i); deal(shop.confirm()); }, () => shop.point(i));
    });
    add(line('uiTalkHim'), () => { shop.talk(); });
    add(line(s.row === 'mine' ? 'uiHisThings' : 'uiMyThings'), () => { if (mine()) shop.up(); else { shop.down(); if (!mine()) shop.down(); } buttons(); });
    add(line('uiPlay'), provoke);
    add(line('uiLeave'), exit);
    if (at >= 0) {
      const target = shop.state.row === 'him' ? shop.state.list.length : (shop.state.sel >= 0 && shop.state.sel < things.children.length ? shop.state.sel : Math.min(at, things.children.length - 1));
      (things.children[target] as HTMLElement)?.focus?.({ preventScroll: true });
    }
  }
  function focusShop(): void {
    const idx = shop.state.sel >= 0 && shop.state.sel < things.children.length ? shop.state.sel : 0;
    (things.children[idx] as HTMLElement | undefined)?.focus?.({ preventScroll: true });
  }
  function syncShopFocus(): void {
    if ((document.activeElement as HTMLElement | null)?.parentElement !== things) return;
    const idx = shop.state.row === 'him' ? shop.state.list.length : shop.state.sel;
    if (idx >= 0 && idx < things.children.length) (things.children[idx] as HTMLElement).focus?.({ preventScroll: true });
  }

  /* the same object every frame; the eyes follow the cursor in art */
  let him = 18, you = 15;
  function stage(): Stage {
    look.him = him; look.you = you;
    look.mood = cast >= 20 ? 'amused' : 'still'; look.hat = cast >= 20 ? 2 : 0;
    look.hand = cast < 0 && idle > 420 && idle % 420 < 75 ? 'tap' : 'rest';
    return look;
  }

  function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, col: string): void {
    c.fillStyle = col; c.fillText(s.replace(/f(?=[fil])/g, 'f\u200C'), x, y);   /* no fi/fl ligature in the pixel face */
  }
  let wrapOf = '', wrapped: string[] = [];
  function wrap2(c: CanvasRenderingContext2D, s: string): string[] {
    if (s === wrapOf) return wrapped;
    wrapOf = s; wrapped = [];
    let cur = '';
    for (const word of s.split(' ')) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && c.measureText(next).width > 364) { wrapped.push(cur); cur = '  ' + word; } else cur = next;
    }
    if (cur) wrapped.push(cur);
    return wrapped;
  }
  const hint = (k: string, word: string): string => label(k) + ' ' + line(word);
  /* the black box with the bone line, and what the keys do */
  function paintShop(c: CanvasRenderingContext2D): void {
    c.font = FONT; c.textBaseline = 'top'; c.textAlign = 'left';
    const s = shop.state, k = cast;
    if (k >= 0) {   /* the spell: from your hands to his face */
      const p = Math.min(1, k / 18);
      for (let i = 0; i < 9 && p < 1; i++) { const q = Math.max(0, p - i * 0.04); c.fillStyle = i < 2 ? '#fff0c8' : i < 5 ? '#e0603c' : '#8a1e3a'; c.fillRect(Math.round(320 + Math.sin(q * 9) * 6), Math.round(330 - q * 220), 9 - i, 9 - i); }
      return;
    }
    const lines = wrap2(c, said), sub = s.row === 'him' ? hint('z', 'uiTalk') + '   ' + hint('c', 'uiCast') + '   ' + hint('x', 'uiLeave') : shop.about();
    c.fillStyle = '#000'; c.fillRect(128, 286, 384, 72); c.fillStyle = BONE; c.fillRect(130, 288, 380, 68); c.fillStyle = '#000'; c.fillRect(132, 290, 376, 64);
    let left = shown >= said.length ? Infinity : Math.floor(shown);   /* the indent of a second line is not in `said` */
    for (let i = 0; i < lines.length && i < 2; i++) { text(c, lines[i].slice(0, Math.max(0, left)), 140, 294 + i * 17, BONE); left -= lines[i].length; }
    const purse = line('uiPurse', shop.coins()), w = c.measureText(purse).width;
    text(c, sub, 140, 334, DIM);
    text(c, purse, 500 - w, 334, GOLD);
    const d = s.sel >= 0 && s.list[s.sel] ? NEU.items?.get?.(s.list[s.sel].id) : null;
    text(c, hint('z', s.row === 'mine' ? 'uiSell' : s.row === 'him' ? 'uiTalk' : 'uiBuy') + '   ' + (s.row === 'mine' ? '↑ ' + line('uiHis') : '↓ ' + line('uiYours')) + '   ' +
      hint('c', 'uiCast') + '   ' + hint('x', 'uiLeave') + (d && d.stats?.dmg && d.kind !== 'heal' ? '   ' + hint('t', 'uiTry') : ''), 8, 6, DIM);
  }

  /* ── the duel ───────────────────────────────────────────────── */
  function startDuel(opts: { seed?: number; tier?: number } = {}): void {
    if (mode === 'duel') return;
    if (mode === 'off') begin(); else trans = null;
    const tier = opts.tier ?? NEU.diff?.index?.() ?? 2;
    const seed = opts.seed ?? ((Date.now() & 0x7fffffff) ^ (++dealt * 7919));
    paid = false; died = false; ending = 0; zHeld = false; cast = -1;
    duel = new Duel(newVigil(seed, tier, extra()), {
      first: !flagged('mage_dealt'), bot: tier === 0 || NEU.boss?.tier === 'bot',
      keys: { ok: label('z'), call: label('c') }, reduced,
      on: cue, done: () => { ending = 1; },
    });
    NEU.save?.flag?.('mage_dealt', true);
    sayEl.textContent = '';
    setMode('duel');
    show();
  }
  function cue(name: Cue, arg?: number | string): void {
    if (name === 'large') { NEU.juice?.hit?.('large'); return; }
    if (name === 'say') { sayEl.textContent = String(arg); mageSpeak(NEU, String(arg)); return; }
    mageSound(NEU, name, name === 'candle/snuff' ? { semi: arg as number } : undefined);
  }
  /** the moment the last candle is decided, not when the picture has finished: Esc or a reload cannot take it back */
  function pay(): void {
    if (paid || !duel || duel.vigil.over !== 'win') return;
    paid = true;
    if (!NEU.save || flagged('mage_beaten')) return;
    NEU.save.give('boss_key'); NEU.save.give('nova'); NEU.save.flag('mage_beaten', true);
    NEU.save.flush?.();
  }

  function close(): void {
    if (mode === 'off') return;
    const result = mode === 'duel' ? duel?.vigil.over ?? null : null;
    pay();
    duel = null; trans = null; cast = -1; zHeld = false;
    hushSounds();
    if (wrap!.contains(document.activeElement)) (document.activeElement as HTMLElement).blur?.();
    setMode('off');
    if (result === 'win') NEU.dungeon?.calm?.(1.5, 1);
    /* a lost duel is a dungeon death: once, however the table was left */
    if (result === 'lose' && !died) { died = true; NEU.dungeon?.toSurface?.(); }
  }

  /* ── every frame ────────────────────────────────────────────── */
  function tick(dt: number): void {
    if (mode === 'off') return;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 100);
    const frames = dt * 0.06;
    clock += dt; idle += frames;
    stepTrans(frames);
    if ((mode as Mode) === 'off') return;   /* the walk out ends in close() */
    if (mode === 'shop') {
      if (shown < said.length) shown += dt * 0.045;
      if (cast >= 0) { cast += reduced() ? frames * (CAST / CUT) : frames; if (cast >= CAST) { startDuel(); return; } }
    } else if (duel) {
      duel.tick(dt / 1000, zHeld);
      pay();
      if (ending) {
        ending += frames;
        if (duel.vigil.over === 'lose' || ending > 90) { close(); return; }
      }
    }
    draw();
  }
  function draw(): void {
    const c = ctx;
    if (mode === 'shop') {
      const n = Math.min(said.length, Math.floor(shown));
      if (n !== typed) { typed = n; dirty = true; }
      if (trans || cast >= 0) dirty = true;
    }
    if (mode === 'shop' && waresOf !== shop.state.list) { waresOf = shop.state.list; wares = waresOf.map((t) => ({ id: t.id, price: t.price })); }
    if (c && mode === 'duel' && duel) {
      c.clearRect(0, 0, 640, 360);
      art?.shop(null, 0); art?.stake(duel.view.dish); art?.reveal(drawTrans(c)); art?.draw(duel.view.stage, clock);
      if (!trans) duel.paint(c);
      sprite?.texture.source.update();
    } else if (c && mode === 'shop') {
      art?.shop(cast >= 0 ? null : wares, shop.state.sel); art?.stake(null);
      if (dirty) {
        c.clearRect(0, 0, 640, 360);
        art?.reveal(drawTrans(c));
        if (!trans) paintShop(c);
        sprite?.texture.source.update();
        dirty = !!trans || cast >= 0;
      }
      art?.draw(stage(), clock);
    }
    show();
  }

  /* ── keys and mouse ─────────────────────────────────────────── */
  const ours = (): boolean => mode !== 'off' && !wrap.hidden && !(NEU.settings?.open_ || NEU.menu?.active || NEU.dummy?.active) && (!NEU.kernel || NEU.kernel.current() === (mode === 'shop' ? 'mage' : 'cards'));
  /* keys.ts already translates trusted remapped keys in capture phase and swallows old keys; reading e.key directly avoids double-routing */
  const normKey = (key: string): string => (key.length === 1 ? key.toLowerCase() : key);

  addEventListener('keydown', (e: KeyboardEvent) => {
    if (!ours()) return;
    /* the dev console and the studio's fields keep their letters */
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    dirty = true;
    /* tab stays trapped inside #mageThings in the shop; at the table it is swallowed so the quest panel cannot open over the cards */
    if (e.key === 'Tab') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (mode === 'shop') {
        const btns = Array.from(things.querySelectorAll('button')) as HTMLButtonElement[];
        if (btns.length) {
          const cur = btns.indexOf(document.activeElement as HTMLButtonElement);
          const next = cur < 0 ? (e.shiftKey ? btns.length - 1 : 0) : (cur + (e.shiftKey ? -1 : 1) + btns.length) % btns.length;
          btns[next].focus({ preventScroll: true });
        }
      }
      return;
    }
    const k = normKey(e.key);
    const onButton = (e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement | null)?.parentElement === things;
    if (onButton) { if (e.repeat) e.preventDefault(); return; }   /* the button's own click acts, once */
    const ok = k === 'z' || k === 'Enter';
    if (!(ok || k === 'x' || k === 'c' || k === 't' || k === 'Escape' || k.startsWith('Arrow') || k === 'w' || k === 'a' || k === 's' || k === 'd')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const left = k === 'ArrowLeft' || k === 'a', right = k === 'ArrowRight' || k === 'd';
    if (mode === 'duel') {
      if (k === 'Escape') { if (!e.repeat) close(); return; }
      if (ok) zHeld = true;
      if (e.repeat || !duel) return;
      if (duel.vigil.over && duel.phase === 'over' && (ok || k === 'x')) { close(); return; }
      if (left) duel.key('left'); else if (right) duel.key('right'); else if (ok) duel.key('ok'); else if (k === 'c') duel.key('call');
      pay(); draw();
      return;
    }
    if (cast >= 0 || trans?.out) return;
    trans = null; idle = 0;
    if (left || right) shop.move(left ? -1 : 1);
    else if (e.repeat) return;   /* one press, one buy: a held key never drains the purse */
    else if (k === 'ArrowUp' || k === 'w') shop.up();
    else if (k === 'ArrowDown' || k === 's') shop.down();
    else if (ok) deal(shop.confirm());
    else if (k === 't') shop.test();
    else if (k === 'c') provoke();
    else exit();
    if (mode === 'shop') { buttons(); syncShopFocus(); draw(); }
  }, true);
  addEventListener('keyup', (e: KeyboardEvent) => { const k = normKey(e.key); if (k === 'z' || k === 'Enter') zHeld = false; });
  addEventListener('blur', () => { zHeld = false; });

  /** mouse, in the stage's own 640x360, through object-fit: contain */
  function at(e: MouseEvent): { x: number; y: number } | null {
    const cv = wrap!.querySelector('canvas'), r = cv?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    const s = Math.min(r.width / 640, r.height / 360);
    return { x: (e.clientX - r.left - (r.width - 640 * s) / 2) / s, y: (e.clientY - r.top - (r.height - 360 * s) / 2) / s };
  }
  function mouse(e: MouseEvent, click: boolean): void {
    if (!ours() || (e.target as HTMLElement | null)?.parentElement === things) return;
    const p = at(e); if (!p) return;
    dirty = true;
    if (mode === 'duel') { if (duel) { if (click && duel.phase === 'over') close(); else duel.point(p.x, p.y, click); pay(); } return; }
    if (cast >= 0 || trans) return;
    const i = art ? art.hit(p.x, p.y) : -1;
    if (i >= 0) { shop.point(i); if (click) deal(shop.confirm()); }
    else if (click && p.y >= 286 && p.x >= 128 && p.x < 512) shop.test();
    else if (click && p.x > 200 && p.x < 440 && p.y < 225) { while (shop.state.row !== 'him') shop.up(); shop.talk(); }
    else return;
    buttons(); idle = 0;
  }
  wrap.addEventListener('mousemove', (e) => mouse(e, false));
  wrap.addEventListener('click', (e) => mouse(e, true));

  /* ── the contracts the rest of the game calls ───────────────── */
  const api: any = {
    open, close: () => { if (mode === 'shop') close(); }, provoke, tick, active: false,
    buy: (id: string): boolean => { const ok = shop.buy(id); if (ok && mode === 'shop') deal('bought'); return ok; },
    sell: (id: string): boolean => { const ok = shop.sell(id); if (ok && mode === 'shop') deal('sold'); return ok; },
    running: (): boolean => mode === 'shop',
  };
  const cards = {
    open: startDuel, close: (): void => { if (mode === 'duel') close(); }, tick,
    play: (i: number): void => {
      if (mode !== 'duel' || !duel || duel.phase !== 'pick') return;
      const card = duel.vigil.hand[i];
      if (card === undefined) return;
      for (let n = 0; n < 9 && duel.selected !== card; n++) duel.key('right');
      duel.key('ok'); pay();
    },
    state: (): unknown => (mode === 'duel' && duel ? { vigil: duel.vigil, phase: duel.phase, view: duel.view } : null),
    running: (): boolean => mode === 'duel',
  };
  NEU.mage = api;
  NEU.cards = cards;
  const snapshot = (): unknown => (NEU.gfx && (NEU.gfx.mounted === 'mage' || NEU.gfx.mounted === 'cards') ? NEU.gfx.snapshot() : placeholder);
  NEU.kernel?.register?.('mage', { tick, open, close: api.close, snapshot, running: api.running });
  NEU.kernel?.register?.('cards', { tick, open: startDuel, close: cards.close, snapshot, running: cards.running });
}
