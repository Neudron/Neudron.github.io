/* cards.js — the Mage's card duel. First person, his table, your shelf. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var wrap = document.getElementById('cards');
  var canvas: any = wrap ? (wrap.querySelector('canvas') || document.getElementById('cardsCanvas')) : null;
  var ctx: any = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  var active = false;
  var state = null;
  var losePending = null;
  var CW = 72;
  var CH = 104;

  var SPEC = [['ATTACK', 6], ['HEAL', 4], ['DEFEND', 3], ['PARRY', 3]];
  /* PLAN 9.4: no shuffle. Both orders are written data, guarded by the
     solver in fixes522 (a reacting line wins, all-in ATTACK loses) and
     fixes587 (never-ATTACK also loses). Cards are drawn with pop(), so the
     opening four are this deck's tail: DEFEND, ATTACK, HEAL, DEFEND. That
     lets a reacting player brace the telegraphed first attack without
     handing the race to a player who never swings (fixes587). */
  var PLAYER_DECK = ['ATTACK', 'PARRY', 'ATTACK', 'ATTACK', 'HEAL', 'PARRY', 'DEFEND', 'ATTACK',
    'HEAL', 'ATTACK', 'HEAL', 'PARRY', 'DEFEND', 'HEAL', 'ATTACK', 'DEFEND'];
  var MAGE_DECK = ['ATTACK', 'ATTACK', 'HEAL', 'PARRY', 'HEAL', 'HEAL', 'DEFEND', 'ATTACK',
    'HEAL', 'ATTACK', 'ATTACK', 'DEFEND', 'PARRY', 'DEFEND', 'PARRY', 'ATTACK'];
  var ANIM = { lift: 150, flip: 200, travel: 250, effect: 300, discard: 150, hp: 60, retreat: 400 };
  var ICON = {
    DEFEND: ['1111111', '1110001', '1110001', '1110001', '1110001', '.11001.', '..111..'],
    PARRY: ['...1...', '...1...', '..111..', '1111111', '..111..', '...1...', '...1...']
  };
  /* The one written copy of each rule, reused by the hand and the intent. */
  var RULES = {
    ATTACK: 'deal 3. +1 for each attack in a row.',
    HEAL: 'restore 3.',
    DEFEND: 'block 3 until your next turn.',
    PARRY: 'turn his next attack back on him. wasted if he does not attack.'
  };

  function reduced() {
    if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function buildDeck() {
    var deck = [], s, i;
    for (s = 0; s < SPEC.length; s++) for (i = 0; i < SPEC[s][1]; i++) deck.push(SPEC[s][0]);
    return deck;
  }

  function shuffle(arr, rng) {
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(rng() * (i + 1));
      t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* the Mage always starts and caps at 15; Heart of Credit adds one to Neu's side */
  function blank() {
    var cap = NEU.boss && NEU.boss.withHeart ? NEU.boss.withHeart(15) : 15;
    return {
      you: { hp: cap, max: cap, hand: [], block: 0, blockShown: 0, parry: false, streak: 0 },
      mage: { hp: 15, max: 15, hand: [], block: 0, blockShown: 0, parry: false },
      deck: [], mageDeck: [], discard: [],
      sel: 0, over: false, result: null, awarded: false,
      clock: 0, flies: [], laid: null,
      disp: { you: cap, mage: 15 }, fx: [], intent: null,
      pops: [], flash: null, legacy: false,
      exiting: false, exitT: 0, returned: false, endT: 0
    };
  }

  function hurt(p, dmg) {
    var use, before = p.hp;
    if (p.block > 0) {
      use = p.block > dmg ? dmg : p.block;
      p.block -= use;
      dmg -= use;
    }
    p.hp -= dmg;
    return before - p.hp;
  }

  /* Feedback only: a rising number over the struck/Healed plate and a short
     plaque flash. Reduced motion drops both — juice owns the shake. */
  function fxHit(target, amount, heal?) {
    var calm;
    if (reduced() || !(amount > 0)) return;
    state.pops.push({ x: target === 'you' ? PLATE.you.x - 24 : PLATE.mage.x + PLATE_W + 6, y: PLATE[target].y + 28,
      text: (heal ? '+' : '-') + amount, t: 0, dur: 650, heal: !!heal });
    if (state.pops.length > 6) state.pops.shift();
    if (heal) return;
    calm = (NEU.motion && NEU.motion.calmFlash && NEU.motion.calmFlash()) ||
      (NEU.juice && NEU.juice.noFlash);
    if (!calm) state.flash = { x: PLATE[target].x, y: PLATE[target].y, t: 0, dur: 120 };
  }

  function drawUp(who) {
    var p = state[who];
    var deck = who === 'you' ? state.deck : state.mageDeck;
    var id;
    while (p.hand.length < 4 && deck.length) {
      id = deck.pop();
      p.hand.push(id);
      if (who === 'you' && !reduced()) state.flies.push({ id: id, slot: p.hand.length - 1, t: 0, dur: 350 });
    }
  }

  /* Fixed priority, pure over public state. Each rule only fires when its
     card is actually in hand; the next rule then gets its turn. */
  function mageIndex() {
    var h = state.mage.hand, i, through, dmg;
    dmg = attackDamage('mage');
    through = state.you.block >= dmg ? 0 : dmg - state.you.block;
    if (!state.you.parry && state.you.hp - through <= 0) {
      i = h.indexOf('ATTACK'); if (i >= 0) return i;
    }
    if (state.mage.hp <= 6) { i = h.indexOf('HEAL'); if (i >= 0) return i; }
    if (state.you.streak >= 2) { i = h.indexOf('PARRY'); if (i >= 0) return i; }
    if (state.you.streak === 1 && state.mage.hp <= 9) {
      i = h.indexOf('DEFEND'); if (i >= 0) return i;
    }
    i = h.indexOf('ATTACK');
    if (i >= 0) return i;
    return h.length ? 0 : -1;
  }

  /* The mage's next card is locked at the START of each turn and shown
     face-up — intent is information, not a surprise (PLAN 9.4). */
  function beginTurn() {
    var mi;
    if (!state || state.over) return;
    mi = mageIndex();
    state.intent = mi >= 0 ? { id: state.mage.hand[mi], index: mi } : null;
  }

  /* Visual-only card timeline. State resolves synchronously so every old
     caller stays correct; the fx queue is what the eye follows. */
  function queueFx(id, who, idx?) {
    if (!id || reduced()) return;
    state.fx.push({ id: id, who: who, t: 0, x: HAND_X + (idx || 0) * PITCH });
    if (state.fx.length > 2) state.fx.shift();
  }

  /* HP plates count toward the real value at 60 ms a point. */
  function stepDisp(dt) {
    var i, k, d;
    for (i = 0; i < 2; i++) {
      k = i ? 'mage' : 'you';
      d = state[k].hp - state.disp[k];
      if (d > 0) state.disp[k] = Math.min(state[k].hp, state.disp[k] + dt / ANIM.hp);
      else if (d < 0) state.disp[k] = Math.max(state[k].hp, state.disp[k] - dt / ANIM.hp);
      if (reduced()) state.disp[k] = state[k].hp;
    }
  }

  function attackDamage(who) {
    return who === 'you' ? Math.min(3 + state.you.streak, 5) : 3;
  }

  function act(who, idx) {
    var p, id, enemy, dmg, tier, reflected, dealt;
    if (!state || state.over) return false;
    p = state[who];
    if (idx < 0 || idx >= p.hand.length) return false;
    id = p.hand.splice(idx, 1)[0];
    enemy = state[who === 'you' ? 'mage' : 'you'];
    reflected = false;
    dealt = 0;
    if (id !== 'ATTACK' && enemy.parry) enemy.parry = false;
    if (id === 'ATTACK') {
      dmg = attackDamage(who);
      if (enemy.parry) { enemy.parry = false; reflected = true; dealt = hurt(p, dmg); fxHit(who, dealt); }
      else { dealt = hurt(enemy, dmg); fxHit(who === 'you' ? 'mage' : 'you', dealt); }
      if (who === 'you') state.you.streak = Math.min(state.you.streak + 1, 3);
    } else if (id === 'HEAL') {
      var before = p.hp;
      p.hp = p.hp + 3;
      if (p.hp > p.max) p.hp = p.max;
      fxHit(who, p.hp - before, true);
      if (who === 'you') state.you.streak = 0;
    } else if (id === 'DEFEND') {
      p.block = 3;
      p.blockShown = 3;
      if (who === 'you') state.you.streak = 0;
    } else if (id === 'PARRY') {
      p.parry = true;
      if (who === 'you') state.you.streak = 0;
    }
    state.discard.push(id);
    if (who === 'you') state.laid = id;
    /* Juice tiers: small for the quiet cards, medium for a normal ATTACK,
       and large ONLY for the two beats that end or turn a fight — a parry
       that lands (the blow is reflected) or a killing blow (a plate hits 0). */
    tier = 'small';
    if (id === 'ATTACK') {
      tier = 'medium';
      if (reflected || p.hp <= 0 || enemy.hp <= 0) tier = 'large';
    }
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit(tier);
    if (state.mage.hp <= 0) { state.mage.hp = 0; state.over = true; state.result = 'win'; }
    else if (state.you.hp <= 0) { state.you.hp = 0; state.over = true; state.result = 'lose'; }
    if (!state.over) drawUp(who);
    if (state.sel >= state.you.hand.length) state.sel = state.you.hand.length ? state.you.hand.length - 1 : 0;
    return true;
  }

  function grant() {
    if (!state || state.awarded) return;
    state.awarded = true;
    if (!NEU.save) return;
    NEU.save.give('boss_key');
    NEU.save.give('nova');
    NEU.save.flag('mage_beaten', true);
  }

  /* a lost duel is a dungeon death: you wake at the surface save */
  function dungeonDeath() {
    if (NEU.dungeon && NEU.dungeon.toSurface) NEU.dungeon.toSurface();
  }

  /* The board is held, then the surface teleport fires. A new duel or a
     direct close cannot swallow the pending death: it pays exactly once. */
  function finishLose(s) {
    if (!losePending || losePending.s !== s) return;
    losePending = null;
    if (state === s && active) close();
    dungeonDeath();
  }

  /* Both decks and both hands empty, both still up: the duel has nowhere
     to go. Higher HP wins. A tie is a loss. */
  function settle() {
    if (!state || state.over) return;
    drawUp('you');
    drawUp('mage');
    if (state.you.hand.length || state.mage.hand.length) return;
    state.over = true;
    state.result = state.you.hp > state.mage.hp ? 'win' : 'lose';
  }

  function play(idx) {
    var intent, youCard, mageCard, mi, wasOver, s, done;
    if (!state || losePending) return state;
    wasOver = state.over;
    /* Keep the played block visible for this frame; it expires at the
       start of its owner's next turn (below). */
    state.you.blockShown = 0;
    state.mage.blockShown = 0;
    if (!state.over) {
      intent = state.intent;
      youCard = state.you.hand[idx];
      mageCard = intent ? intent.id : null;
      act('you', idx);
      if (!state.over) {
        /* his last block guarded your turn; it expires as his turn starts */
        state.mage.block = 0;
        mi = intent && intent.index < state.mage.hand.length &&
             state.mage.hand[intent.index] === intent.id ? intent.index : mageIndex();
        if (mi >= 0) { mageCard = state.mage.hand[mi]; act('mage', mi); }
        else mageCard = null;
        /* your block guarded his turn; it expires as your next turn starts */
        state.you.block = 0;
      } else mageCard = null;
      settle();
      queueFx(youCard, 'you', idx);
      if (mageCard) queueFx(mageCard, 'mage');
      if (!state.over) beginTurn();
    }
    if (state.result === 'win') grant();
    if (state.result === 'lose') {
      if (wasOver || state.legacy || reduced()) { close(); dungeonDeath(); }
      else if (!losePending) {
        draw();
        s = state;
        losePending = { s: s };
        done = function () { finishLose(s); };
        if (NEU.kernel && NEU.kernel.after) NEU.kernel.after(1200, done);
        else setTimeout(done, 1200);
      }
    } else draw();
    return state;
  }

  function stackPush() {
    if (NEU.kernel && NEU.kernel.stack && NEU.kernel.stack.indexOf('cards') < 0) NEU.kernel.push('cards');
  }
  function stackPop() {
    var i;
    if (!NEU.kernel || !NEU.kernel.stack) return;
    i = NEU.kernel.stack.indexOf('cards');
    if (i >= 0) NEU.kernel.stack.splice(i, 1);
  }

  function open(opts) {
    var rng;
    if (losePending) { losePending = null; dungeonDeath(); }
    opts = opts || {};
    rng = opts.rng;
    if (!rng && opts.seed != null && NEU.rand && NEU.rand.seeded) rng = NEU.rand.seeded(opts.seed);
    if (!rng) rng = Math.random;
    state = blank();
    /* Shipped game: fixed orders. An explicit rng/seed is kept only as a
       compatibility adapter for the older scripted suites. */
    if (opts.rng || opts.seed != null) {
      state.legacy = true;
      state.deck = shuffle(buildDeck(), rng);
      state.mageDeck = shuffle(buildDeck(), rng);
    } else {
      state.deck = PLAYER_DECK.slice();
      state.mageDeck = MAGE_DECK.slice();
    }
    drawUp('you');
    drawUp('mage');
    beginTurn();
    active = true;
    if (wrap) wrap.hidden = false;
    if (canvas) { canvas.width = W; canvas.height = H; }
    stackPush();
    NEU.activeMinigame = 'cards';       /* the room underneath must not move; act4.js claims stack hands back plat */
    draw();
  }

  /* PLAN 9.4: a won duel hands the dungeon back with 1.5 s of player
     invulnerability and a 1 s foe-stun window, through the small shared
     hook in dungeon.js. The visual return itself lasts 400 ms. */
  function returnCalm() {
    if (NEU.dungeon && NEU.dungeon.calm) NEU.dungeon.calm(1.5, 1);
  }

  function finishClose() {
    active = false;
    if (NEU.gfx) NEU.gfx.release('cards');
    if (wrap) wrap.hidden = true;
    stackPop();
    if (NEU.activeMinigame === 'cards') NEU.activeMinigame = null;
  }

  function close() {
    if (losePending) { losePending = null; dungeonDeath(); }
    if (!active) return;
    if (state && state.result === 'win' && !state.returned) {
      state.returned = true;
      returnCalm();
      if (!reduced()) { state.exiting = true; state.exitT = 0; return; }
    }
    finishClose();
  }

  function tick(dt) {
    var i;
    if (!active || !state) return;
    if (dt !== dt || dt < 0) dt = 0;
    if (!reduced()) state.clock += dt;
    stepDisp(dt);
    if (state.over) state.endT += dt;
    if (state.exiting) {
      state.exitT += dt;
      if (state.exitT >= ANIM.retreat) { state.exiting = false; finishClose(); return; }
    }
    for (i = state.pops.length - 1; i >= 0; i--) {
      state.pops[i].t += dt;
      if (state.pops[i].t >= state.pops[i].dur) state.pops.splice(i, 1);
    }
    if (state.flash) {
      state.flash.t += dt;
      if (state.flash.t >= state.flash.dur) state.flash = null;
    }
    for (i = state.fx.length - 1; i >= 0; i--) {
      state.fx[i].t += dt;
      if (state.fx[i].t >= ANIM.lift + ANIM.flip + ANIM.travel + ANIM.effect + ANIM.discard) state.fx.splice(i, 1);
    }
    for (i = state.flies.length - 1; i >= 0; i--) {
      state.flies[i].t += dt;
      if (state.flies[i].t >= state.flies[i].dur) state.flies.splice(i, 1);
    }
    draw();
  }

  function qbez(a, b, c, t) {
    var u = 1 - t;
    return u * u * a + 2 * u * t * b + t * t * c;
  }

  function flyFor(slot) {
    var i, f;
    for (i = 0; i < state.flies.length; i++) {
      f = state.flies[i];
      if (f.slot === slot && f.t < f.dur) return f;
    }
    return null;
  }

  /* ── art: one 640 x 360 grid shared with the shop. The painter's kit and the
     mage himself come from mage.ts; static layers are baked once ── */
  var INK = '#12081E';
  var W = 640, H = 360, HAND_X = 155, HAND_Y = 215, PITCH = 86, SW = 60, SH = 60, RACK = 320;
  var MAGE_X = 220, LAMP_X = 474;
  var SLOT = { mage: { x: 158, y: 144 }, you: { x: 422, y: 144 } };
  var DECK = { x: 508, y: 146 }, NEXT = { x: 12, y: 252 };
  var PLATE = { mage: { x: 10, y: 146 }, you: { x: 518, y: 230 } }, PLATE_W = 112, PLATE_H = 46;
  var art = null;
  var TABLE = ['#1A120C', '#2A1A14', '#3A2414', '#5A3418', '#8A4A20', '#B06E34', '#D89C54'];
  var STEEL = ['#2E2C52', '#5E6694', '#A6B2D4', '#EEF4FF'];
  var IRON = ['#120C1C', '#2A2136', '#4A3A4E', '#8A5E58', '#E0905A'];
  var WINE = ['#1C0A1A', '#31102A', '#4E1A38', '#702A44', '#96444C'];
  var CLOTH = ['#100E28', '#1A183E', '#262656', '#343872', '#4A5296'];
  /* plate dark, plate edge, picture ground, picture burst, gem */
  var TONE = {
    ATTACK: ['#7A1A34', '#D8485A', '#3A0C22', '#64142E', '#F06A6A'],
    HEAL: ['#1A5A40', '#4AB880', '#0E2E2A', '#17493C', '#7CE8A8'],
    DEFEND: ['#6E4414', '#C8A040', '#33203A', '#4E3152', '#F2D27A'],
    PARRY: ['#28448A', '#6A9AE0', '#14204A', '#22367A', '#A8D0FF']
  };
  var HEART = ['.RR..RR.', 'RWRRRRRR', 'RRRRRRRR', 'RRRRRRRR', '.RRRRRR.', '..RRRR..', '...RR...'];
  var HAT = ['...PP...', '..PPPP..', '..PPPP..', '.PPPPPP.', '.GGGGGG.', 'BBBBBBBB', 'bbbbbbbb'];
  var KEY = ['..GGGG..........', '.GggggG.........', 'Gg.kk.gGGGGGGGGG', 'Gg.kk.gggggggggg', '.GggggG....gg.gg', '..GGGG.....gg.gg'];
  var STAR = ['.....V.....', '.....V.....', '....VWV....', '....VWV....', '.VVVWWWVVV.', '...VWWWV...', '..VWWVWWV..', '..VVV.VVV..', '.VV.....VV.'];

  function rr(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function bake(w, h, fn) {
    var cv, g;
    try {
      cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      g = cv.getContext('2d');
      if (!g) return null;
      g.imageSmoothingEnabled = false;
      fn(g);
      return cv;
    } catch (e) { return null; }
  }
  /* paint(P, kit) works on a cell grid; without the kit the flat base in fn stands */
  function layer(w, h, fn, paint) {
    return bake(w, h, function (g) {
      var K = NEU.mageArt, P;
      if (fn) fn(g);
      if (!K) return;
      P = K.grid(w, h); paint(P, K); P.flush(g);
    });
  }
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function blit(cv, x, y, w?, h?) {
    if (!cv || !ctx.drawImage) return;
    if (w) ctx.drawImage(cv, x, y, w, h); else ctx.drawImage(cv, x, y);
  }
  function icon(g, rows, pal, x, y) {
    var r, c, ch;
    for (r = 0; r < rows.length; r++) for (c = 0; c < rows[r].length; c++) {
      ch = rows[r].charAt(c);
      if (pal[ch]) rr(g, x + c, y + r, 1, 1, pal[ch]);
    }
  }
  /* flat [x,y,...] turned by a, scaled by s, moved to cx,cy */
  function at(p, cx, cy, s, a?) {
    var out = [], i, c = Math.cos(a || 0) * s, n = Math.sin(a || 0) * s;
    for (i = 0; i < p.length; i += 2) out.push(cx + p[i] * c - p[i + 1] * n, cy + p[i] * n + p[i + 1] * c);
    return out;
  }
  function panel(P, x, y, w, h, fill) {
    P.rect(x, y, w, h, TABLE[0]); P.rect(x + 1, y + 1, w - 2, h - 2, TABLE[4]);
    P.rect(x + 1, y + 1, w - 2, 1, TABLE[6]); P.rect(x + 1, y + 1, 1, h - 2, TABLE[5]); P.rect(x + w - 2, y + 2, 1, h - 3, TABLE[2]); P.rect(x + 2, y + h - 2, w - 3, 1, TABLE[2]);
    P.rect(x + 3, y + 3, w - 6, h - 6, TABLE[1]); P.rect(x + 4, y + 4, w - 7, h - 7, TABLE[5]); P.rect(x + 4, y + 4, w - 8, h - 8, fill || '#1C1018');
  }

  /* ── the four emblems, drawn from points so the big card, the small card and
     the strike over the table are the same thing at three sizes ── */
  function sword(P, cx, cy, s, a, len, grip) {
    P.poly(at([0, -len, 5, -len + 9, 4, 6, 0, 6], cx, cy, s, a), STEEL[1]);
    P.poly(at([0, -len, -5, -len + 9, -4, 6, 0, 6], cx, cy, s, a), STEEL[2]);
    P.poly(at([-5, -len + 9, -3.4, -len + 9, -2.6, 6, -4, 6], cx, cy, s, a), STEEL[3]);
    P.poly(at([2, 10, 3, 19, -3, 19, -2, 10], cx, cy, s, a), grip[0]);
    P.poly(at([-3, 13, 3, 12, 3, 14, -3, 15], cx, cy, s, a), grip[1]);
    P.poly(at([-12, 4, -8, 6, 8, 6, 12, 4, 10, 10, -10, 10], cx, cy, s, a), '#C8A040');
    P.poly(at([-12, 4, -8, 6, 0, 6, 0, 8, -9, 8], cx, cy, s, a), '#F2D27A');
    var q = at([0, 21], cx, cy, s, a);
    P.disc(q[0], q[1], 3.4 * s, 3.4 * s, grip[1]); P.rect(q[0] - 1, q[1] - 1, 1, 1, '#FFE6DA');
  }
  function heart(P, cx, cy, r, a, b, c) {
    P.disc(cx - r * 0.5, cy - r * 0.3, r * 0.56, r * 0.56, a); P.disc(cx + r * 0.5, cy - r * 0.3, r * 0.56, r * 0.56, b);
    P.poly([cx - r, cy - r * 0.1, cx, cy + r, cx, cy - r * 0.3], a); P.poly([cx + r, cy - r * 0.1, cx, cy + r, cx, cy - r * 0.3], b);
    P.rect(cx - r * 0.65, cy - r * 0.6, Math.max(1, r * 0.35), Math.max(1, r * 0.25), c);
  }
  function emblem(P, K, id, cx, cy, s) {
    var R = K.ramp;
    if (id === 'ATTACK') sword(P, cx - 2 * s, cy + 3 * s, s, 0.62, 29, ['#3A0C22', '#D8485A']);
    else if (id === 'PARRY') {
      sword(P, cx - 5 * s, cy + 4 * s, s * 0.86, 0.72, 34, ['#14204A', '#6A9AE0']);
      sword(P, cx + 5 * s, cy + 4 * s, s * 0.86, -0.72, 34, ['#3A0C22', '#D8485A']);
      P.poly(at([0, -13, 2.4, -3, 12, 0, 2.4, 3, 0, 13, -2.4, 3, -12, 0, -2.4, -3], cx, cy - 4 * s, s), '#FFD060');
      P.poly(at([0, -8, 2, -2, 7, 0, 2, 2, 0, 8, -2, 2, -7, 0, -2, -2], cx, cy - 4 * s, s), '#FFF6D8');
    } else if (id === 'HEAL') {
      P.rect(cx - 5 * s, cy - 23 * s, 10 * s, 6 * s, R.WOOD[4]); P.rect(cx - 5 * s, cy - 23 * s, 3 * s, 6 * s, R.WOOD[5]);
      P.rect(cx - 7 * s, cy - 18 * s, 14 * s, 3 * s, '#A8C4D8');
      P.rect(cx - 4 * s, cy - 15 * s, 8 * s, 9 * s, '#4C7C8C'); P.rect(cx - 4 * s, cy - 15 * s, 2 * s, 9 * s, '#D4F0F4');
      P.disc(cx, cy + 6 * s, 17 * s, 16 * s, '#8FC0C8'); P.disc(cx, cy + 6 * s, 15.4 * s, 14.4 * s, '#234C56');
      P.disc(cx, cy + 6 * s, 15.4 * s, 14.4 * s, function (x, y, cur) { return y < cy - 1 * s ? cur : x > cx + 9 * s || y > cy + 15 * s ? R.GRN[1] : R.GRN[2]; });
      P.rect(cx - 13 * s, cy - 1 * s, 26 * s, 1, R.GRN[3]);
      heart(P, cx, cy + 6 * s, 9 * s, '#FF7A86', '#C82848', '#FFE6DA');
      P.poly(K.smooth(at([-13, 2, -12, -3, -9, -6, -10, -1, -11, 5], cx, cy + 2 * s, s)), '#EAFBFF');
    } else {
      var rim = [-18, -20, -8, -20, 0, -25, 8, -20, 18, -20, 18, 0, 11, 14, 0, 24, -11, 14, -18, 0];
      P.poly(at(rim, cx, cy, s), '#8A5A22'); P.poly(at(rim, cx - 1, cy - 1, s * 0.97), '#F2D27A'); P.poly(at(rim, cx, cy, s * 0.9), '#C8A040');
      P.poly(at(rim, cx, cy, s * 0.76), function (x) { return x < cx ? '#7A52B8' : '#4B2A78'; });
      P.disc(cx, cy - 2 * s, 9.5 * s, 9.5 * s, function (x) { return x < cx - 3 * s ? '#FFF0C4' : '#F2D27A'; });
      P.disc(cx + 4 * s, cy - 4 * s, 7.6 * s, 7.6 * s, function (x) { return x < cx ? '#7A52B8' : '#4B2A78'; });
      [[-14, -17], [14, -17], [-14, 0], [14, 0], [0, 20]].forEach(function (r) { P.rect(cx + r[0] * s, cy + r[1] * s, Math.max(1, 2 * s), Math.max(1, 2 * s), '#FFF0C4'); });
    }
  }
  /* what stands behind the emblem inside the picture */
  function scene(P, K, id, x, y, w, h) {
    var T = TONE[id], cx = x + w / 2, cy = y + h / 2, i, a, R = K.ramp;
    function clip(c) { return function (px, py) { return px >= x && px < x + w && py >= y && py < y + h ? c : null; }; }
    P.rect(x, y, w, h, T[2]);
    if (id === 'ATTACK' || id === 'PARRY') {
      for (i = 0; i < 12; i++) { a = i * Math.PI / 6 + 0.1; P.poly([cx, cy, cx + 70 * Math.cos(a), cy + 70 * Math.sin(a), cx + 70 * Math.cos(a + 0.22), cy + 70 * Math.sin(a + 0.22)], clip(T[3])); }
    }
    if (id === 'ATTACK') {
      P.disc(cx - 1, cy + 1, w * 0.42, w * 0.42, clip('#B02A44')); P.disc(cx + 3, cy + 5, w * 0.41, w * 0.41, clip(T[2]));
      P.rect(cx - w * 0.36, cy - h * 0.02, 2, 2, '#FFA8A0'); P.rect(cx + w * 0.3, cy + h * 0.3, 2, 3, '#D8485A'); P.rect(cx + w * 0.36, cy + h * 0.2, 1, 2, '#D8485A');
    } else if (id === 'HEAL') {
      P.disc(cx, cy + 3, w * 0.42, w * 0.42, clip(T[3])); P.disc(cx, cy + 3, w * 0.33, w * 0.33, clip('#22624E'));
      [-1, 1].forEach(function (f) {
        for (i = 0; i < 5; i++) {
          var lx = cx + f * (w * 0.4 - Math.abs(i - 2)), ly = y + h - 8 - i * h * 0.15;
          P.poly([lx, ly + 3, lx + f * 5, ly - 3, lx + f * 1, ly - 4], clip(R.GRN[2])); P.poly([lx, ly + 3, lx - f * 5, ly - 1, lx - f * 2, ly - 4], clip(R.GRN[1]));
        }
      });
    } else if (id === 'DEFEND') {
      for (i = 0; i * 7 < h; i++) for (a = -1; a * 12 < w; a++) P.rect(x + a * 12 + (i & 1 ? 6 : 0), y + i * 7, 11, 6, clip(hs(a, i, 4) > 0.6 ? '#5C3C5E' : T[3]));
    }
    P.rect(x, y + h - 3, w, 3, function (px, py, cur) { return cur === T[3] ? T[2] : cur; });
  }
  function stamp(P, K, id, cx, cy, s) {
    var Q = K.grid(P.w, P.h);
    emblem(Q, K, id, cx, cy, s); Q.outline(INK); P.paste(Q, 0, 0);
  }
  function cardFrame(P, id, w, h, py, ph) {
    var T = TONE[id];
    P.rect(0, 0, w, h, INK); P.rect(1, 1, w - 2, h - 2, '#F0D8A8');
    P.rect(1, 1, w - 2, 1, '#FFF2D2'); P.rect(1, 1, 1, h - 2, '#FFF2D2'); P.rect(w - 2, 2, 1, h - 3, '#B48A60'); P.rect(2, h - 2, w - 3, 1, '#B48A60');
    [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].forEach(function (c) { P.d[c[1] * w + c[0]] = undefined; });
    [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].forEach(function (c) { P.set(c[0], c[1], INK); });
    P.rect(3, py, w - 6, ph, INK); P.rect(4, py + 1, w - 8, ph - 2, T[0]); P.rect(4, py + 1, w - 8, 1, T[1]);
  }
  function bigCard(id) {
    return layer(CW, CH, function (g) { rr(g, 0, 0, CW, CH, '#F0D8A8'); }, function (P, K) {
      var T = TONE[id];
      cardFrame(P, id, CW, CH, 83, 17);
      P.rect(4, 4, 64, 75, INK); P.rect(5, 5, 62, 73, '#C8A040'); scene(P, K, id, 6, 6, 60, 71);
      stamp(P, K, id, 37, 44, 1.16);
      [[5, 5, 1, 1], [66, 5, -1, 1], [5, 77, 1, -1], [66, 77, -1, -1]].forEach(function (c) { P.poly([c[0], c[1], c[0] + c[2] * 8, c[1], c[0], c[1] + c[3] * 8], '#C8A040'); P.set(c[0] + c[2], c[1] + c[3], '#F2D27A'); P.set(c[0] + c[2] * 2, c[1] + c[3] * 2, '#8A5A22'); });
      P.disc(16, 15, 13, 10, INK); P.disc(16, 15, 12, 9, '#8A5A22'); P.disc(15.6, 14.6, 11.4, 8.4, '#F2D27A'); P.disc(16, 15, 10, 7.4, '#E4C274');
      P.poly([36, 74, 43, 80, 36, 87, 29, 80], INK); P.poly([36, 75, 42, 80, 36, 86, 30, 80], '#C8A040'); P.poly([36, 77, 40, 80, 36, 84, 32, 80], T[4]); P.poly([36, 80, 40, 80, 36, 84], T[1]);
    });
  }
  function smallCard(id) {
    return layer(SW, SH, null, function (P, K) {
      cardFrame(P, id, SW, SH, 42, 16);
      P.rect(3, 3, SW - 6, 38, INK); P.rect(4, 4, SW - 8, 36, '#C8A040'); scene(P, K, id, 5, 5, SW - 10, 34);
      stamp(P, K, id, 30, 22, 0.64);
    });
  }
  /* crescent in a ring of thorns; the same back on the deck and in his hand */
  function cardBack() {
    return layer(SW, SH, function (g) { rr(g, 0, 0, SW, SH, '#1E3A5F'); }, function (P) {
      var i, a, cx = 30, cy = 30;
      P.rect(0, 0, SW, SH, INK); P.rect(1, 1, SW - 2, SH - 2, '#C8A040'); P.rect(1, 1, SW - 2, 1, '#F2D27A'); P.rect(1, 1, 1, SH - 2, '#F2D27A'); P.rect(SW - 2, 2, 1, SH - 3, '#8A5A22'); P.rect(2, SH - 2, SW - 3, 1, '#8A5A22');
      P.rect(3, 3, SW - 6, SH - 6, INK); P.rect(4, 4, SW - 8, SH - 8, '#1E3A5F');
      P.disc(cx, cy, 21, 21, '#0E1C30'); P.disc(cx, cy, 19, 19, '#1E3A5F');
      for (i = 0; i < 10; i++) { a = i * Math.PI / 5; P.poly([cx + 19 * Math.cos(a - 0.12), cy + 19 * Math.sin(a - 0.12), cx + 25 * Math.cos(a + 0.12), cy + 25 * Math.sin(a + 0.12), cx + 19 * Math.cos(a + 0.16), cy + 19 * Math.sin(a + 0.16)], '#4A78B0'); }
      P.disc(cx, cy, 20, 20, function (x, y, cur) { var d = (x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy); return d > 324 ? '#4A78B0' : cur; });
      P.disc(cx - 1, cy, 13, 13, '#F2D27A'); P.disc(cx + 4, cy - 2, 11, 11, '#1E3A5F'); P.disc(cx - 1, cy, 13, 13, function (x, y, cur) { return cur === '#F2D27A' && y > cy + 5 ? '#C8A040' : cur; });
      P.poly([36, 21, 37, 26, 42, 27, 37, 28, 36, 33, 35, 28, 30, 27, 35, 26], '#EEF4FF');
      [[7, 7], [51, 7], [7, 51], [51, 51]].forEach(function (c) { P.rect(c[0] - 1, c[1] + 1, 4, 1, '#C8A040'); P.rect(c[0] + 1, c[1] - 1, 1, 4, '#C8A040'); });
    });
  }
  function fanLayer(n) {
    return layer(200, 190, null, function (P) {
      var i, a, t;
      for (i = 0; i < n; i++) {
        a = (i - (n - 1) / 2) * 0.25; t = i / 3;
        P.poly(at([-16, -83, 16, -83, 16, -37, -16, -37], 100, 194, 1, a), INK);
        P.poly(at([-15, -82, 15, -82, 15, -38, -15, -38], 100, 194, 1, a), t > 0.5 ? '#F2D27A' : '#C8A040');
        P.poly(at([-13, -80, 13, -80, 13, -40, -13, -40], 100, 194, 1, a), t > 0.6 ? '#2A4E7E' : t > 0.3 ? '#234470' : '#1E3A5F');
        var c = at([0, -63, 3, -65], 100, 194, 1, a);
        P.disc(c[0], c[1], 7, 7, '#F2D27A'); P.disc(c[2], c[3], 6, 6, t > 0.6 ? '#2A4E7E' : t > 0.3 ? '#234470' : '#1E3A5F');
      }
    });
  }

  /* ── the den ── */
  function denLight(x, y) {
    var dx = (x - LAMP_X) / 1.25, dy = y - 52, t = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 190);
    return [0.24 + 0.62 * t, t * 1.02];
  }
  function drape(P, K, x0, x1, tie, lit) {
    var m = lit ? x1 : x0, d = lit ? -1 : 1, w = x1 - x0;
    P.poly(K.smooth([x0 - 2, 12, x1 + 2, 12, lit ? x1 + 2 : x0 + w * 0.62, 60, lit ? x1 : x0 + w * 0.42, tie, lit ? x1 + 3 : x0 + w * 0.7, 146, lit ? x0 + w * 0.3 : x0 - 3, 146, lit ? x0 + w * 0.58 : x0, tie, lit ? x0 + w * 0.38 : x0 - 2, 60]), function (x, y) {
      var p = Math.abs(x - m) / (y < tie ? 1 - 0.45 * y / tie : 0.62), k = Math.sin(p * 0.72 + (y > tie ? 0.6 : 0)) * 1.25 + (lit ? 2.3 : 1.5) - (y > 126 ? 0.7 : 0) - (Math.abs(y - tie) < 4 ? 0.8 : 0);
      return WINE[Math.max(0, Math.min(4, Math.round(k)))];
    });
    P.rect(lit ? x0 + w * 0.52 : x0 - 2, tie - 2, w * 0.5, 5, '#8A5A22'); P.rect(lit ? x0 + w * 0.52 : x0 - 2, tie - 2, w * 0.5, 2, lit ? '#F2D27A' : '#C8A040');
    P.rect(m - (lit ? 2 : 0) + d * 3, tie + 3, 3, 12, '#C8A040'); P.rect(m - (lit ? 2 : 0) + d * 3, tie + 3, 1, 12, '#F2D27A');
  }
  function denLayer() {
    return layer(W, 150, null, function (P, K) {
      var i, x, R = K.ramp;
      K.stones(P, 0, 10, W, 142, denLight, 31);
      /* the alcove he sits in stays dark so the hat reads */
      P.poly([228, 10, 412, 10, 412, 146, 228, 146], function (px, py, cur) { return py < 26 || px < 236 ? INK : R.COOL.indexOf(cur) > 0 ? R.COOL[R.COOL.indexOf(cur) - 1] : R.DUSK.indexOf(cur) > 1 ? R.DUSK[R.DUSK.indexOf(cur) - 2] : R.WARM.indexOf(cur) > 1 ? R.DUSK[R.WARM.indexOf(cur) - 2] : INK; });
      drape(P, K, 190, 240, 92, false); drape(P, K, 402, 450, 92, true);
      /* valance, rod and ceiling beam */
      for (i = 0; i < 6; i++) { x = 188 + i * 44; P.poly(K.smooth([x - 2, 12, x + 46, 12, x + 40, 24, x + 22, 32, x + 4, 24]), function (px, py) { var k = Math.round((px - x) / 15 + 0.4 + (i > 3 ? 1 : 0) - (py - 12) / 14 + Math.sin(py * 0.9 + px * 0.12)); return WINE[Math.max(0, Math.min(4, k + 1))]; }); P.rect(x + 18, 31, 9, 1, '#8A5A22'); }
      P.rect(182, 11, 276, 3, '#8A5A22'); P.rect(182, 11, 276, 1, '#F2D27A'); P.disc(181, 12.5, 4, 4, '#C8A040'); P.disc(459, 12.5, 4, 4, '#F2D27A');
      P.rect(0, 0, W, 10, function (px, py) { var t = denLight(px, 20)[0]; return TABLE[py === 9 ? 0 : py === 8 ? (t > 0.6 ? 5 : 3) : (py === 3 && hs(px >> 5, 1, 9) > 0.4) || hs(px >> 4, py, 8) > 0.86 ? 1 : t > 0.6 ? 3 : 2]; });
      for (x = 34; x < W; x += 148) { P.rect(x, 0, 6, 13, IRON[1]); P.rect(x + 1, 0, 1, 13, IRON[3]); P.rect(x + 1, 10, 4, 2, IRON[2]); }
      K.window(P, 42, 16, 62, 86);
      /* shelves: jars, tomes, a skull, dried things */
      K.shelf(P, 512, 60, 122); K.shelf(P, 512, 110, 122);
      K.vial(P, 518, 60, 14, 26, R.VIO); K.vial(P, 536, 60, 11, 18, R.RED); K.skull(P, 552, 46);
      K.tome(P, 572, 60, 8, 28, R.RED); K.tome(P, 581, 60, 7, 24, R.BLU); K.tome(P, 589, 60, 9, 30, R.VIO); K.tome(P, 599, 60, 7, 25, R.GRN, true); K.vial(P, 616, 60, 13, 22, R.BLU);
      K.tome(P, 518, 110, 9, 27, R.GRN); K.tome(P, 528, 110, 7, 31, R.VIO); K.tome(P, 536, 110, 8, 25, R.RED); K.vial(P, 552, 110, 16, 30, R.GRN); K.vial(P, 572, 110, 11, 20, R.BLU);
      P.rect(590, 104, 34, 6, R.BLU[1]); P.rect(590, 104, 34, 1, R.BLU[2]); P.rect(620, 105, 4, 4, '#CFC4BC'); P.rect(594, 98, 28, 6, R.RED[1]); P.rect(594, 98, 28, 1, R.RED[2]); P.rect(618, 99, 4, 4, '#CFC4BC'); K.vial(P, 602, 98, 11, 16, R.VIO);
      P.rect(0, 138, W, 4, function (px, py, cur) { return py > 139 ? INK : cur; });
    });
  }
  function catSprite(t) {
    return layer(46, 48, null, function (P, K) {
      var B = K.ramp.RAVEN, rim = '#7C96E0';
      P.poly(K.smooth([8, 33, 6, 24, 10, 16, 16, 13, 22, 16, 25, 24, 26, 33, 17, 35]), B[0]);
      P.poly(K.smooth([6, 12, 9, 6, 15, 4, 21, 6, 23, 12, 20, 17, 14, 18, 8, 16]), B[0]);
      P.poly([6, 11, 6, 1, 12, 6], B[0]); P.poly([17, 5, 23, 1, 23, 11], B[0]); P.poly([18, 5, 22, 3, 21, 8], '#4A2A4A');
      P.poly(K.smooth([22, 32, 28, 32, 31 + t, 38, 29 + t, 45, 26 + t, 46, 27, 39, 24, 35]), B[0]);
      P.rim(1, 0, rim); P.line(23, 19, 25, 26, rim);
      P.rect(10, 32, 5, 2, B[2]); P.rect(17, 32, 5, 2, B[2]); P.rect(11, 17, 8, 1, '#A83A5A'); P.rect(14, 18, 2, 2, '#F2D27A');
    });
  }
  function lampSprite() {
    return layer(34, 48, null, function (P) {
      P.rect(14, 0, 6, 1, IRON[3]); P.rect(13, 1, 2, 5, IRON[2]); P.rect(19, 1, 2, 5, IRON[3]); P.rect(14, 6, 6, 1, IRON[2]);
      P.poly([17, 6, 27, 16, 31, 19, 3, 19, 7, 16], IRON[1]); P.poly([17, 6, 27, 16, 31, 19, 19, 19], IRON[2]); P.line(18, 7, 28, 17, IRON[4]); P.rect(3, 18, 28, 2, IRON[2]); P.rect(5, 19, 24, 1, IRON[4]);
      [6, 12, 20, 26].forEach(function (x, i) { P.rect(x, 20, 2, 20, i === 0 || i === 3 ? IRON[1] : IRON[2]); P.rect(x + (i < 2 ? 1 : 0), 20, 1, 20, IRON[4]); });
      P.rect(6, 29, 22, 1, IRON[2]);
      P.rect(3, 40, 28, 3, IRON[2]); P.rect(3, 40, 28, 1, IRON[4]); P.poly([7, 43, 27, 43, 21, 46, 17, 48, 13, 46], IRON[1]); P.rect(16, 44, 4, 1, IRON[3]);
    });
  }

  /* ── the table and everything that never moves on it ── */
  function tableLayer() {
    var top = 140, rows = [140, 150, 163, 180, 203, 233, 271, RACK];
    return layer(W, H - top, function (g) {
      rr(g, 0, 0, W, H - top, '#5C3A1E'); rr(g, 284, 0, 72, 78, '#3B1F5C'); rr(g, 284, 76, 72, 2, '#2A1248');
      rr(g, 158, 4, 8, 8, '#1A120C'); rr(g, 422, 4, 8, 8, '#1A120C');
    }, function (P, K) {
      var i, r, x, y, R = K.ramp;
      function tone(px, v) { var a = (px - 408) / 200, b = (v - 192) / 58, e = a * a + b * b; return e < 0.42 ? 2 : e < 1.35 ? 1 : e > 4.6 ? -1 : 0; }
      P.rect(0, 0, W, H - top, function (px, py) {
        var v = py + top;
        for (r = 0; r < 6 && v >= rows[r + 1]; r++);
        var z = (v - 60) / 100, seg = Math.floor(((px - 320) / z + 900 + r * 137) / 190), k = 3 + tone(px, v) + (hs(seg, r, 6) > 0.8 ? -1 : 0);
        if (v === rows[r]) k++; else if (v === rows[r + 1] - 1) k = Math.min(k, 3) - 2;
        else if (Math.floor(((px - 1 - 320) / z + 900 + r * 137) / 190) !== seg) k -= 2;
        return TABLE[Math.max(0, Math.min(6, k))];
      });
      for (i = 0; i < 90; i++) { y = 2 + Math.floor(hs(i, 3, 3) * 176); P.rect(hs(i, 4, 3) * W, y, 10 + hs(i, 5, 3) * (20 + y / 3), y > 90 ? 2 : 1, K.shift(TABLE, hs(i, 6, 3) > 0.8 ? 1 : -1)); }
      [[118, 74], [470, 88], [60, 58], [560, 150], [250, 40]].forEach(function (k) { P.disc(k[0], k[1], 6, 3, K.shift(TABLE, -1)); P.disc(k[0], k[1], 3, 1.5, K.shift(TABLE, -1)); });
      /* runner cloth, wider toward us */
      function cloth(d) { return [284 + d, 0, 356 - d, 0, 402 - d, RACK - top, 238 + d, RACK - top]; }
      P.poly(at(cloth(-3), 0, 2, 1), K.shift(TABLE, -2));
      P.poly(cloth(0), '#C8A040'); P.poly(cloth(2), CLOTH[0]);
      P.poly(cloth(5), function (px, py) { var t = tone(px, py + top), w = Math.sin(px * 0.21 + py * 0.05); return CLOTH[Math.max(0, Math.min(4, 2 + (t > 0 ? 1 : 0) - (py > 90 ? 1 : 0) + (w > 0.86 ? 1 : w < -0.9 ? -1 : 0)))]; });
      P.disc(320, 46, 19, 11, '#C8A040'); P.disc(328, 43, 16, 9, function (px, py) { return CLOTH[2 + (tone(px, py + top) > 0 ? 1 : 0)]; });
      for (i = 0; i < 9; i++) { var a = i * Math.PI / 4.5 + 0.2; P.rect(320 + 28 * Math.cos(a), 46 + 17 * Math.sin(a), 2, 2, '#F2D27A'); }
      P.rows(['..g..', '..G..', 'gGGGg', '..G..', '..g..'], { G: '#F2D27A', g: '#C8A040' }, 327, 42);
      /* two card beds cut into the board, brass-lined */
      [SLOT.mage, SLOT.you].forEach(function (s) {
        var sx = s.x - 4, sy = s.y - top - 3, w = SW + 8, h = SH + 6;
        P.rect(sx, sy, w, h, TABLE[1]); P.rect(sx + 1, sy + 1, w - 1, h - 1, '#C8A040'); P.rect(sx + 1, sy + h - 1, w - 1, 1, '#F2D27A'); P.rect(sx + w - 1, sy, 1, h, '#F2D27A');
        P.rect(sx + 2, sy + 2, w - 4, h - 4, TABLE[0]); P.rect(sx + 3, sy + 4, w - 5, h - 6, TABLE[2]);
        P.disc(s.x + 30, s.y - top + 30, 15, 15, TABLE[3]); P.disc(s.x + 35, s.y - top + 28, 13, 13, TABLE[2]);
        [[sx, sy], [sx + w - 5, sy], [sx, sy + h - 5], [sx + w - 5, sy + h - 5]].forEach(function (c) { P.poly([c[0] + 2.5, c[1] - 1, c[0] + 6, c[1] + 2.5, c[0] + 2.5, c[1] + 6, c[0] - 1, c[1] + 2.5], '#8A5A22'); P.rect(c[0] + 1, c[1] + 1, 2, 2, '#F2D27A'); });
      });
      /* spilled wax, coins, a dagger laid by the player's plaque */
      P.poly(K.smooth([598, 66, 606, 61, 624, 62, 633, 68, 628, 74, 612, 73, 604, 76]), '#C8A894'); P.poly(K.smooth([601, 66, 608, 62, 623, 63, 629, 67, 624, 71, 610, 70]), '#F4DFC4');
      [[582, 74], [592, 79], [580, 82]].forEach(function (c) { P.rect(c[0] - 4, c[1] + 3, 11, 1, K.shift(TABLE, -2)); P.disc(c[0], c[1], 5, 3, '#8A5A22'); P.disc(c[0], c[1] - 1, 5, 3, '#C8A040'); P.rect(c[0] - 2, c[1] - 3, 4, 1, '#F2D27A'); });
      P.poly(at([2, -38, 7, -28, 6, 28, -3, 28], 572, 171, 1, 1.62), K.shift(TABLE, -2)); sword(P, 568, 168, 0.95, 1.62, 44, ['#2A1248', '#9A70D0']);
      /* front rail of the table: the rules are cut into it */
      y = RACK - top;
      P.rect(0, y, W, 40, TABLE[2]); P.rect(0, y, W, 1, function (px) { return TABLE[tone(px, 230) > 0 ? 6 : 5]; }); P.rect(0, y + 1, W, 2, TABLE[4]); P.rect(0, y + 3, W, 1, TABLE[1]);
      P.rect(54, y + 5, 532, 34, TABLE[0]); P.rect(55, y + 6, 530, 32, '#C8A040'); P.rect(56, y + 7, 529, 31, '#8A5A22'); P.rect(56, y + 7, 528, 30, '#160C1A');
      [27, 613].forEach(function (cx) {
        P.disc(cx, y + 21, 17, 14, TABLE[1]); P.disc(cx, y + 21, 15, 12, TABLE[3]); P.disc(cx - 1, y + 21, 9, 9, TABLE[5]); P.disc(cx + 3, y + 19, 8, 8, TABLE[3]);
        [-20, 20].forEach(function (d) { P.poly([cx + d, y + 21, cx + d * 1.25, y + 17, cx + d * 1.25, y + 25], TABLE[4]); });
      });
    });
  }
  function plaque(who) {
    return layer(PLATE_W, PLATE_H, null, function (P) {
      panel(P, 0, 0, PLATE_W, PLATE_H, who === 'you' ? '#2A1420' : '#1E1230');
      [[2, 2], [PLATE_W - 5, 2], [2, PLATE_H - 5], [PLATE_W - 5, PLATE_H - 5]].forEach(function (c) { P.rect(c[0] - 1, c[1] - 1, 5, 5, INK); P.rect(c[0], c[1], 3, 3, '#C8A040'); P.rect(c[0], c[1], 2, 1, '#F2D27A'); });
    });
  }
  function board(w, h) { return layer(w, h, null, function (P) { panel(P, 0, 0, w, h, '#1C1018'); }); }
  function soulCueSprite(g) {
    icon(g, ['..PP..PP..', '.PGGPPBBP.', 'PGGPBBBBBP', 'PPBBBBBBBP', 'PPBBBBBBBP', '.PBBBBBBP.', '..PBBBBP..', '...PBBP...', '....PP....'], { G: '#F7EBF9', B: '#B892FF', P: '#6A6AD4' }, 1, 1);
    rr(g, 4, 11, 4, 1, '#F7EBF9'); rr(g, 5, 12, 2, 1, '#F7EBF9');
  }
  function build() {
    var K = NEU.mageArt, ids = Object.keys(TONE), i;
    if (art) return art;
    art = {
      den: denLayer(), table: tableLayer(), lamp: lampSprite(), cat: [catSprite(0), catSprite(1), catSprite(2)],
      back: cardBack(), fan: [0, 1, 2, 3, 4].map(fanLayer), face: {}, small: {}, mark: {}, eyes: {},
      plate: { mage: plaque('mage'), you: plaque('you') }, cue: bake(12, 14, soulCueSprite),
      sign: board(114, 19), tag: board(50, 19), status: board(66, 19), end: board(332, 92)
    };
    for (i = 0; i < ids.length; i++) {
      art.face[ids[i]] = bigCard(ids[i]);
      art.small[ids[i]] = smallCard(ids[i]);
      art.mark[ids[i]] = layer(64, 64, null, function (P, k) { emblem(P, k, ids[i], 32, 32, 1.1); P.outline(INK); });
    }
    if (K) {
      art.body = K.body().bake(); art.arms = K.arms('fan').bake(); art.rest = K.arms('rest').bake();
      Object.keys(K.EYES).forEach(function (id) { art.eyes[id] = K.eyes(id).bake(); });
      art.lampFire = K.flames(9, 14); art.wickFire = K.flames(5, 11);
      art.wax = layer(20, 60, null, function (P) { K.candle(P, 6, 56, 8, 40); });
      art.stub = layer(20, 40, null, function (P) { K.candle(P, 6, 36, 7, 20); });
    }
    return art;
  }

  function slotPos(i) { return { x: HAND_X + i * PITCH, y: state.sel === i ? HAND_Y - 8 : HAND_Y }; }

  function text(s, x, y, size, col) {
    ctx.font = size + 'px "Pixelify Sans"';
    ctx.fillStyle = '#0A0604';
    ctx.fillText(s, x + 1, y + 1);
    ctx.fillStyle = col;
    ctx.fillText(s, x, y);
  }
  function mid(s, cx, y, size, col, bare?) {
    var m;
    ctx.font = size + 'px "Pixelify Sans"';
    m = ctx.measureText ? ctx.measureText(s) : null;
    cx = Math.round(cx - ((m && m.width) || 0) / 2);
    if (!bare) { text(s, cx, y, size, col); return; }
    ctx.fillStyle = col;
    ctx.fillText(s, cx, y);
  }

  function drawFace(id, x, y, sel) {
    var a = build();
    x = Math.round(x); y = Math.round(y);
    ctx.globalAlpha = 0.45;
    rr(ctx, x + 3, y + (sel ? 7 : 3), CW, CH - (sel ? 4 : 2), '#0A0414');
    ctx.globalAlpha = 1;
    if (sel) {
      rr(ctx, x - 3, y - 2, CW + 6, CH + 4, INK); rr(ctx, x - 2, y - 3, CW + 4, CH + 6, INK);
      rr(ctx, x - 2, y - 2, CW + 4, CH + 4, '#B892FF'); rr(ctx, x - 1, y - 2, CW + 2, 1, '#F7EBF9');
      rr(ctx, x - 2, y - 1, 1, CH + 2, '#F7EBF9'); rr(ctx, x - 1, y - 1, CW + 2, CH + 2, '#6A6AD4');
    }
    blit(a.face[id], x, y);
    if (sel) blit(a.cue, x + 30, y - 5);
    mid(id === 'HEAL' ? '+3' : '3', x + 16, y + 20, 16, '#2A1230', true);
    mid(id, x + CW / 2, y + 97, 16, '#FFF4DC');
  }
  function drawSmall(id, x, y) {
    x = Math.round(x); y = Math.round(y);
    blit(build().small[id], x, y);
    mid(id, x + SW / 2, y + 55, 16, '#FFF4DC');
  }

  /* Visual timeline for a played card: lift, flip, travel, effect, discard.
     State already resolved; this is only what the eye follows. */
  function drawFx(fx) {
    var L = ANIM.lift, F = L + ANIM.flip, T = F + ANIM.travel,
        E = T + ANIM.effect, D = E + ANIM.discard, t = fx.t, a = build(), you = fx.who === 'you', k, w, self;
    var from = you ? { x: fx.x, y: HAND_Y - 40 } : { x: SLOT.mage.x, y: SLOT.mage.y - 14 };
    var to = you ? SLOT.you : { x: 290, y: 146 };
    if (t >= D) return;
    if (t < L) {
      k = t / L;
      if (you) drawFace(fx.id, fx.x, HAND_Y - 8 - 32 * k, false);
      else drawSmall(fx.id, SLOT.mage.x, SLOT.mage.y - 14 * k);
    } else if (t < F) {
      k = (t - L) / ANIM.flip; w = Math.max(2, Math.round(SW * Math.abs(1 - 2 * k)));
      blit(k < 0.5 ? a.small[fx.id] : a.back, Math.round(from.x + (SW - w) / 2), Math.round(from.y), w, SH);
    } else if (t < T) {
      k = (t - F) / ANIM.travel;
      drawSmall(fx.id, from.x + (to.x - from.x) * k, qbez(from.y, 96, to.y, k));
    } else if (t < E) {
      drawSmall(fx.id, to.x, to.y);
      k = (t - T) / ANIM.effect;
      self = fx.id === 'HEAL' || fx.id === 'DEFEND' || fx.id === 'PARRY';
      if (you === self) blit(a.mark[fx.id], PLATE.you.x + 24, PLATE.you.y - 10 - Math.round(k * 4) * 3);
      else blit(a.mark[fx.id], 288, 74 - Math.round(k * 4) * 3);
    } else if (!you) {
      w = Math.max(2, Math.round(SW * (1 - (t - E) / ANIM.discard)));
      blit(a.small[fx.id], Math.round(to.x + (SW - w) / 2), to.y, w, SH);
    }
  }

  function drawEnd() {
    var e = reduced() ? 9999 : state.endT | 0, i, k, win = state.result === 'win', TO = [66, 150, 430, 520];
    if (win) {
      k = Math.min(1, e / 480);
      for (i = 0; i < 4; i++) drawSmall(state.mageDeck.length ? state.mageDeck[i % state.mageDeck.length] : 'ATTACK', 290 + (TO[i] - 290) * k, qbez(120, 40, 150 + (i & 1) * 12, k));
    }
    blit(build().end, 154, 122);
    mid(win ? 'YOU WIN' : 'THE LAMP GOES OUT', 320, win ? 176 : 158, 32, win ? '#C9A8FF' : '#F7EBF9');
    if (!win) mid('LOSE', 320, 194, 32, '#FF6A86');
    if (win) {
      /* the key and the spell slide in on either side of the word */
      k = Math.min(1, e / 400);
      icon(ctx, KEY, { G: '#F2D27A', g: '#C8A040', k: INK }, Math.round(170 + 44 * k), 171);
      icon(ctx, STAR, { V: '#B892FF', W: '#F7EBF9' }, Math.round(460 - 46 * k), 169);
    }
  }

  var pixiCanvasIds = new WeakMap(), pixiCanvasNext = 0;
  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('cards'), old = ctx;
    var matrix = new DOMMatrix(), stack = [], path = null;
    root.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    var paint: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      font: '16px "Pixelify Sans"', imageSmoothingEnabled: false,
      save: function () {
        stack.push({
          matrix: matrix, fillStyle: paint.fillStyle, strokeStyle: paint.strokeStyle,
          globalAlpha: paint.globalAlpha, lineWidth: paint.lineWidth, font: paint.font
        });
        matrix = DOMMatrix.fromMatrix(matrix);
      },
      restore: function () {
        var st = stack.pop();
        if (!st) return;
        matrix = st.matrix; paint.fillStyle = st.fillStyle; paint.strokeStyle = st.strokeStyle;
        paint.globalAlpha = st.globalAlpha; paint.lineWidth = st.lineWidth; paint.font = st.font;
      },
      translate: function (x, y) { matrix.translateSelf(x, y); },
      rotate: function (a) { matrix.rotateSelf(a * 180 / Math.PI); },
      getTransform: function () { return matrix; },
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        var shape = new pixi.Graphics().rect(x, y, w, h).fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      },
      beginPath: function () { path = null; },
      arc: function (x, y, r) { path = { x: x, y: y, r: r }; },
      stroke: function () {
        if (!path) return;
        var shape = new pixi.Graphics().circle(path.x, path.y, path.r)
          .stroke({ color: paint.strokeStyle, alpha: paint.globalAlpha, width: paint.lineWidth });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        root.addChild(shape);
      },
      drawImage: function (cv, x, y, w, h) {
        if (!cv || !cv.width || !cv.height) return;
        var id = pixiCanvasIds.get(cv);
        if (!id) { id = ++pixiCanvasNext; pixiCanvasIds.set(cv, id); }
        var texture = gfx.texture('cards/img/' + id, function () { return cv; });
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x, y);
        if (w !== undefined && h !== undefined) { sprite.width = w; sprite.height = h; }
        sprite.alpha = paint.globalAlpha;
        var group = new pixi.Container();
        group.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        group.addChild(sprite);
        root.addChild(group);
      },
      measureText: function (s) {
        old.font = paint.font;
        return old.measureText(String(s).replace(/f(?=[fil])/gi, 'f\u200C'));
      },
      fillText: function (s, x, y, maxW) {
        var str = String(s).replace(/f(?=[fil])/gi, 'f\u200C'), font = paint.font, fill = paint.fillStyle;
        old.font = font;
        var m = old.measureText ? old.measureText(str) : null;
        var szMatch = /(\d+(?:\.\d+)?)px/.exec(font);
        var sz = szMatch ? parseFloat(szMatch[1]) : 16;
        var asc = Math.ceil((m && m.actualBoundingBoxAscent) || sz);
        var desc = Math.ceil((m && m.actualBoundingBoxDescent) || sz * 0.35);
        var rawW = (m && m.width) ? m.width : sz * str.length;
        var w = Math.max(1, Math.ceil(maxW !== undefined ? Math.min(rawW, maxW) : rawW) + 4);
        var h = Math.max(1, asc + desc + 4);
        var key = 'cards/txt/' + font + '|' + fill + '|' + (maxW === undefined ? '' : maxW) + '|' + str;
        var texture = gfx.texture(key, function () {
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          var g = c.getContext('2d');
          if (g) {
            g.imageSmoothingEnabled = false;
            g.font = font;
            g.fillStyle = fill;
            if (maxW !== undefined) g.fillText(str, 2, asc + 2, maxW);
            else g.fillText(str, 2, asc + 2);
          }
          return c;
        });
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x - 2, y - asc - 2);
        sprite.alpha = paint.globalAlpha;
        var group = new pixi.Container();
        group.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        group.addChild(sprite);
        root.addChild(group);
      }
    };
    ctx = paint;
    try { drawCanvas(); } finally { ctx = old; }
    gfx.present('cards', canvas);
  }

  function draw() {
    if (!ctx || !state) return;
    if (!NEU.gfx) return;
    drawPixi();
  }

  /* what his face and shoulders do, read off the running state */
  function mood() {
    var i, f, gap = state.mage.hp - state.disp.mage, t = state.clock;
    if (state.over) return state.result === 'win' ? 'wide' : 'glad';
    if (gap < 0) return 'wide';
    if (gap > 0) return 'glad';
    for (i = 0; i < state.fx.length; i++) {
      f = state.fx[i];
      if (f.who === 'mage' && f.t < 900) return f.id === 'ATTACK' || f.id === 'PARRY' ? 'glare' : 'open';
    }
    return !reduced() && t % 4300 > 4160 ? 'shut' : 'open';
  }
  function drawMage(a, still) {
    var look = mood(), dx = 0, dy = still ? 0 : Math.floor(state.clock / 900) & 1, lost = state.over && state.result === 'win', n;
    if (!still && look === 'wide' && !state.over) dx = (Math.floor(state.clock / 60) & 1) ? 3 : -3;
    if (look === 'glare') dy += 2;
    if (lost) dy = 7;
    blit(a.body, MAGE_X + dx, dy);
    blit(a.eyes[look], MAGE_X + 78 + dx, 72 + dy);
    blit(a.table, 0, 140);
    n = lost ? 0 : Math.min(4, state.mage.hand.length);
    if (n) blit(a.fan[n], MAGE_X + dx, dy);
    blit(n ? a.arms : a.rest, MAGE_X + dx, n ? dy : -8);
  }
  function drawPlate(who, a) {
    var p = PLATE[who], s = state[who], i, n = Math.max(0, Math.round(state.disp[who])), y = p.y + PLATE_H + 3;
    blit(a.plate[who], p.x, p.y);
    icon(ctx, who === 'you' ? HEART : HAT, { R: '#E8485E', W: '#FFD0CC', P: '#9A70D0', G: '#F2D27A', B: '#6A3FA0', b: '#4B2A78' }, p.x + 10, p.y + 11);
    text(who === 'you' ? 'YOU' : 'MAGE', p.x + 22, p.y + 19, 16, '#E8D8B8');
    mid(String(n), p.x + 85, p.y + 30, 32, '#FFF4DC');
    for (i = 0; i < s.max; i++) {
      rr(ctx, p.x + 9 + i * 6, p.y + 34, 5, 6, '#0A0614');
      if (i < n) { rr(ctx, p.x + 9 + i * 6, p.y + 34, 4, 5, who === 'you' ? '#C82848' : '#7A52B8'); rr(ctx, p.x + 9 + i * 6, p.y + 34, 4, 1, who === 'you' ? '#FF8A90' : '#C9A8FF'); }
    }
    if (s.blockShown > 0 || s.parry) {
      blit(a.status, p.x, y);
      icon(ctx, s.parry ? ICON.PARRY : ICON.DEFEND, { '1': s.parry ? '#8AB8F4' : '#F2D27A' }, p.x + 7, y + 7);
      text(s.parry ? 'PARRY' : 'BLK' + s.blockShown, p.x + 15, y + 14, 16, s.parry ? '#8AB8F4' : '#F2D27A');
    }
  }
  function drawCanvas() {
    var i, n, f, t, x, shook, a, still, k, pp, ft, pos, sway, out, his = null, mine = false;
    if (!ctx || !state) return;
    ctx.imageSmoothingEnabled = false;
    shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, W, H) : false;
    a = build();
    still = reduced();
    out = state.over && state.result === 'lose';
    rr(ctx, 0, 0, W, H, '#100C10');
    blit(a.den, 0, 0);
    /* the cat keeps the window: slow tail, slow blink */
    k = still ? 0 : [0, 1, 2, 1][Math.floor(state.clock / 700) & 3];
    blit(a.cat[k], 44, 68);
    if (still || state.clock % 6100 < 5900) { rr(ctx, 54, 78, 2, 2, '#F2D27A'); rr(ctx, 60, 78, 2, 2, '#F2D27A'); }
    sway = still ? 0 : Math.round(Math.sin(state.clock / 1100) * 2);
    for (i = 0; i < 6; i++) rr(ctx, LAMP_X - 1 + Math.round(sway * i / 6), 8 + i * 3, i & 1 ? 1 : 3, 3, i & 1 ? '#8A5E58' : '#4A3A4E');
    if (!out) {
      rr(ctx, LAMP_X + sway - 11, 44, 22, 20, '#E8842C'); rr(ctx, LAMP_X + sway - 8, 46, 16, 18, '#FFB347'); rr(ctx, LAMP_X + sway - 5, 49, 10, 14, '#FFE080');
      if (a.lampFire) blit(a.lampFire[still ? 0 : Math.floor(state.clock / 340) & 3], LAMP_X + sway - 7, 47);
    } else rr(ctx, LAMP_X + sway - 11, 44, 22, 20, '#1C1428');
    blit(a.lamp, LAMP_X + sway - 17, 24);
    if (!still && !out) {
      t = state.clock / 520; k = Math.floor(state.clock / 120) & 1;
      x = LAMP_X + Math.round(Math.cos(t) * 25);
      rr(ctx, x, 50 + Math.round(Math.sin(t * 1.7) * 13), 2, 2, '#CFC4BC'); rr(ctx, x - (k ? 2 : 1), 49 + Math.round(Math.sin(t * 1.7) * 13) + k, k ? 6 : 4, 1, '#F4ECDC');
    }
    if (a.body) drawMage(a, still); else blit(a.table, 0, 140);

    /* the draw pile and the two cards that come off it next */
    n = Math.min(6, state.deck.length);
    for (i = 0; i < n; i++) blit(a.back, DECK.x + (n - i >> 1), DECK.y + 5 - i);
    blit(a.wax, 608, 152); blit(a.stub, 486, 121);
    if (!out && a.wickFire) {
      k = still ? 0 : Math.floor(state.clock / 170);
      blit(a.wickFire[k & 3], 612, 155); blit(a.wickFire[(k + 2) & 3], 490, 124);
    }
    blit(a.tag, NEXT.x, NEXT.y - 20); text('NEXT', NEXT.x + 7, NEXT.y - 6, 16, '#F0D8A8');
    for (i = 0; i < 2; i++) {
      if (state.deck.length - 1 - i < 0) break;
      drawSmall(state.deck[state.deck.length - 1 - i], NEXT.x + i * 65, NEXT.y);
    }

    for (i = 0; i < state.fx.length; i++) { if (state.fx[i].who === 'you') mine = true; else his = state.fx[i]; }
    if (state.laid && !mine) drawSmall(state.laid, SLOT.you.x, SLOT.you.y);
    /* the mage's locked intent lies face up in his bed */
    if (state.intent && !state.over) {
      if (!his || his.t > ANIM.lift + ANIM.flip) drawSmall(state.intent.id, SLOT.mage.x, SLOT.mage.y);
      blit(a.sign, 130, 121); text('HE WILL PLAY', 137, 135, 16, '#FFE080');
      icon(ctx, HAT, { P: '#9A70D0', G: '#F2D27A', B: '#6A3FA0', b: '#4B2A78' }, 62, 331);
      text(RULES[state.intent.id], 76, 339, 16, '#F2D27A');
    }
    if (!state.over && state.you.hand[state.sel]) {
      icon(ctx, HEART, { R: '#E8485E', W: '#FFD0CC' }, 62, 346);
      text(RULES[state.you.hand[state.sel]], 76, 354, 16, '#F7EBF9');
    }
    drawPlate('mage', a); drawPlate('you', a);
    /* up to three streak gems beside the player's status */
    for (i = 0; i < 3; i++) {
      x = PLATE.you.x + 72 + i * 13; k = PLATE.you.y + PLATE_H + 7;
      rr(ctx, x + 2, k, 6, 10, INK); rr(ctx, x, k + 2, 10, 6, INK);
      rr(ctx, x + 3, k + 1, 4, 8, i < state.you.streak ? '#F0742C' : '#4A2C1A'); rr(ctx, x + 1, k + 3, 8, 4, i < state.you.streak ? '#F0742C' : '#4A2C1A');
      if (i < state.you.streak) rr(ctx, x + 3, k + 2, 3, 3, '#FFE080');
    }
    for (i = 0; i < state.you.hand.length; i++) {
      f = flyFor(i);
      pos = slotPos(i);
      if (f) {
        t = Math.max(0, Math.min(1, f.t / f.dur));
        drawFace(f.id, qbez(DECK.x, 400, pos.x, t), qbez(DECK.y, 110, pos.y, t), false);
      } else drawFace(state.you.hand[i], pos.x, pos.y, i === state.sel && !state.over);
    }
    for (i = 0; i < state.fx.length; i++) drawFx(state.fx[i]);
    if (!still) {
      if (state.flash) {
        ft = state.flash.t / state.flash.dur;
        ctx.globalAlpha = Math.max(0, 1 - ft) * 0.6;
        rr(ctx, state.flash.x, state.flash.y, PLATE_W, PLATE_H, '#FFE8E8');
        ctx.globalAlpha = 1;
      }
      for (i = 0; i < state.pops.length; i++) {
        pp = state.pops[i];
        ft = pp.t / pp.dur;
        ctx.globalAlpha = ft < 0.7 ? 1 : 0.5;
        text(pp.text, pp.x, pp.y - Math.round(ft * 26), 16, pp.heal ? '#7CE8A8' : '#FF8A8A');
        ctx.globalAlpha = 1;
      }
    }
    if (NEU.juice && NEU.juice.end) NEU.juice.end(ctx, shook);
    if (NEU.juice && NEU.juice.overlay) NEU.juice.overlay(ctx, W, H);
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, 0.016);
    if (out) {
      /* the lamp is out: only the moon, the cat and his eyes are left */
      ctx.globalAlpha = 0.66;
      rr(ctx, 0, 0, W, H, '#080414');
      ctx.globalAlpha = 1;
      blit(a.eyes.glad, MAGE_X + 78, 72 + (still ? 0 : Math.floor(state.clock / 900) & 1));
      rr(ctx, 54, 78, 2, 2, '#F2D27A'); rr(ctx, 60, 78, 2, 2, '#F2D27A');
    }
    if (state.over) drawEnd();
    if (state.exiting) {
      ctx.globalAlpha = Math.min(1, state.exitT / ANIM.retreat);
      rr(ctx, 0, 0, W, H, '#000000');
      ctx.globalAlpha = 1;
      if (!still) mid('RETURNING TO THE DUNGEON', 320, 184, 16, '#C8B898');
    }
  }

  /* The topmost overlay owns the keyboard. Settings sits above the duel
     (gear button, Ctrl+Shift+,), and the main menu / practice room sit
     above it too. Without this guard, Right moved the card cursor and
     Escape closed the duel BEHIND an open settings panel. Returning
     early lets the higher overlay's own listener handle the key. */
  function covered() {
    return !!(NEU.settings && NEU.settings.open_) ||
           !!(NEU.menu && NEU.menu.active) ||
           !!(NEU.dummy && NEU.dummy.active);
  }

  function onKey(e) {
    var k, n, r;
    if (!active || !state || covered()) return;
    if (losePending) return;
    if (NEU.kernel && NEU.kernel.current() !== 'cards') return;
    /* Tab is not a duel action. Swallow it so quest.js cannot open the
       objectives panel over a live hand of cards. */
    if (e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (losePending) return;
    r = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (r.swallow) return;
    k = r.to;
    if (k === 'Escape') {
      if (losePending) return;
      close();
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      n = state.you.hand.length;
      if (n && !state.over) state.sel = (state.sel + (k === 'ArrowLeft' ? -1 : 1) + n) % n;
      draw();
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (k === 'z' || k === 'Z') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (losePending) return;
      if (state.over) { close(); return; }
      play(state.sel);
    }
  }

  /* Tap selects; a second tap on the same card plays it. Mouse and touch
     share the click path; the canvas may be letterboxed by object-fit. */
  function onClick(e) {
    var r, s, ox, oy, x, y, i, px;
    if (!active || !state) return;
    if (NEU.kernel && NEU.kernel.current && NEU.kernel.current() !== 'cards') return;
    if (losePending) return;
    if (state.over) { close(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    var el: any = (NEU.gfx && NEU.gfx.mounted === 'cards' && wrap) ? wrap.querySelector('canvas') : canvas;
    if (!el || !el.getBoundingClientRect) return;
    if (wrap && e.target !== el) return;
    r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    s = Math.min(r.width / el.width, r.height / el.height);
    ox = (r.width - el.width * s) / 2;
    oy = (r.height - el.height * s) / 2;
    x = (e.clientX - r.left - ox) / s;
    y = (e.clientY - r.top - oy) / s;
    if (y < HAND_Y - 8) return;
    for (i = 0; i < state.you.hand.length; i++) {
      px = HAND_X + i * PITCH;
      if (x >= px && x <= px + CW) {
        if (state.sel !== i) { state.sel = i; draw(); }
        else play(i);
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
  }

  window.addEventListener('keydown', onKey, true);
  var clickHost: any = wrap || canvas;
  if (clickHost && clickHost.addEventListener) clickHost.addEventListener('click', onClick, true);

  NEU.cards = {
    open: open,
    close: close,
    play: play,
    tick: tick,
    ANIM: ANIM,
    decks: function () { return { you: PLAYER_DECK.slice(), mage: MAGE_DECK.slice() }; },
    RULES: RULES,
    rule: function (id) { return RULES[id] || ''; },
    intent: function () { return state ? state.intent : null; },
    mageIndex: function () { return mageIndex(); },
    think: function () { beginTurn(); return state ? state.intent : null; },
    shelf: function () {
      if (!state) return [];
      return [state.deck[state.deck.length - 1], state.deck[state.deck.length - 2]]
        .filter(function (id) { return !!id; });
    },
    state: function () { return state; },
    running: function () { return active; }
  };
  if (NEU.kernel) NEU.kernel.register('cards', {
    tick: tick,
    open: open,
    close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'cards' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return active; }
  });
})();
