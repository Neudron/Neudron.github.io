/* boss-rush.js — P2-2 boss rush over the P1-8 practice hub.
   The player picks an order of already-cleared bosses, fights them back
   to back (every fight opens practice:true, so a rush win stamps no story
   flag), rests at the bench between fights (each boss pool opens full),
   and a finished chain stamps meta_rush_best_* only. Bosses report through
   noteWin() at their win and afterClose() at their close: a close with no
   win aborts the chain, a win close advances or finishes it. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var DEFS = [
    { name: 'scal', label: 'scal', flag: 'scal_dead' },
    { name: 'polt', label: 'polterghast', flag: 'polt_dead' },
    { name: 'exo', label: 'exo mechs', flag: 'exo_won' },
    { name: 'draedon', label: 'draedon', flag: 'draedon_won' }
  ];
  var active = false, order: any[] = [], idx = 0, pendingWin = false, leftRoom = false, retryFor: any = null;
  var chainStart = 0, startHp = 0, winHp = 0, hitsLost = 0, ctx: any = null;

  function flagged(ctxLike, k) {
    if (ctxLike && ctxLike.flagged) return !!ctxLike.flagged(k);
    return !!(NEU.save && NEU.save.flagged && NEU.save.flagged(k));
  }
  function defOf(name) {
    for (var i = 0; i < DEFS.length; i++) if (DEFS[i].name === name) return DEFS[i];
    return null;
  }
  function available(ctxLike) {
    var out: any[] = [];
    for (var i = 0; i < DEFS.length; i++) {
      var d = DEFS[i], mod = NEU[d.name];
      if (mod && mod.open && flagged(ctxLike, d.flag)) out.push(d);
    }
    return out;
  }
  function hpMax(name) {
    var mod = NEU[name];
    if (name === 'exo' || name === 'draedon')
      return NEU.boss && NEU.boss.playerHp ? NEU.boss.playerHp(6) : (mod && mod.state && mod.state.pmax) || 6;
    return mod && mod.php ? mod.php : 0;
  }
  function hpNow(name) {
    var mod = NEU[name];
    if (!mod) return 0;
    if (name === 'exo' || name === 'draedon') return mod.state ? mod.state.playerHp || 0 : 0;
    return mod.php || 0;
  }
  function recFlag(k) { return NEU.save && NEU.save.flag ? NEU.save.flag(k) : undefined; }
  function say(lines) { if (NEU.talk) NEU.talk(lines, 'narr'); }
  function clearChain() { active = false; pendingWin = false; ctx = null; }

  function beginFight() {
    var name = order[idx], mod = NEU[name];
    pendingWin = false;
    if (ctx && ctx.leave && !leftRoom) { ctx.leave(); leftRoom = true; }
    function go() { mod.open({ practice: true, rush: true }); startHp = hpMax(name); }
    if (NEU.engineTrans && NEU.engineTrans.enterMode)
      NEU.engineTrans.enterMode('mode:boss', go, { look: '#280204' });
    else go();
  }

  function bench() {
    var next = defOf(order[idx]);
    function proceed() { beginFight(); }
    if (!NEU.engine || !NEU.engine.choice) { proceed(); return; }
    NEU.engine.choice({ prompt: '* the bench. breathe. next: ' + (next ? next.label : order[idx]) + '. you heal here.',
      options: ['sit — next fight', 'end the rush here'] }, function (i) {
      if (i === 0) proceed();
      else { clearChain(); say(['* the rush ends at the bench.']); }
    });
  }

  function finish() {
    var t = Math.round(((performance.now() - chainStart) / 1000) * 10) / 10;
    var chain = order.join('>');
    clearChain();
    if (NEU.save && NEU.save.flag) {
      var bh = recFlag('meta_rush_best_hits'), bt = recFlag('meta_rush_best_time');
      var beatHits = bh === undefined || bh === null || hitsLost < Number(bh);
      var beatTime = bt === undefined || bt === null || t < Number(bt);
      if (beatHits) NEU.save.flag('meta_rush_best_hits', hitsLost);
      if (beatTime) NEU.save.flag('meta_rush_best_time', t);
      if (beatHits || beatTime) NEU.save.flag('meta_rush_best_chain', chain);
      if (NEU.save.flush) NEU.save.flush();
    }
    say(['* rush clear. ' + chain.split('>').length + ' bosses, ' + hitsLost + ' hp lost, ' + t.toFixed(1) + 's.',
         '* best chain: ' + recFlag('meta_rush_best_hits') + ' hp lost, ' + (Number(recFlag('meta_rush_best_time')) || 0).toFixed(1) + 's (' + recFlag('meta_rush_best_chain') + ').']);
  }

  function start(names, c) {
    if (active) return false;
    var avail = available(c), picked: any[] = [], seen: any = {};
    for (var i = 0; names && i < names.length; i++) {
      var d = defOf(names[i]);
      if (!d || seen[d.name]) continue;
      var ok = false;
      for (var j = 0; j < avail.length; j++) if (avail[j].name === d.name) ok = true;
      if (ok) { picked.push(d.name); seen[d.name] = 1; }
    }
    if (!picked.length) return false;
    order = picked; idx = 0; hitsLost = 0; leftRoom = false; retryFor = null; ctx = c || null;
    active = true; chainStart = performance.now();
    if (NEU.save && NEU.save.flag) NEU.save.flag('meta_rush_attempts', (Number(recFlag('meta_rush_attempts')) || 0) + 1);
    beginFight();
    return true;
  }

  function fromHub(c) {
    var avail = available(c);
    if (!avail.length || !NEU.engine || !NEU.engine.choice) return false;
    var picked: any[] = [];
    function remaining() {
      var out: any[] = [];
      for (var i = 0; i < avail.length; i++) if (picked.indexOf(avail[i].name) < 0) out.push(avail[i]);
      return out;
    }
    function step() {
      var rem = remaining();
      var options = rem.map(function (d) { return d.label; });
      if (picked.length) options.push('start the chain');
      options.push('leave the rush');
      NEU.engine.choice({ prompt: '* boss rush — pick the order.' + (picked.length ? ' picked: ' + picked.join(' > ') : ''), options: options }, function (i) {
        if (i < 0 || i >= options.length) return;
        if (i === rem.length) { if (picked.length) start(picked, c); return; }
        if (i === options.length - 1) return;
        picked.push(rem[i].name); step();
      });
    }
    step();
    return true;
  }

  /* Death ends the chain (retrying the same boss afterwards stays
     practice via retryFor, but wins nothing for the rush). */
  function noteDeath(name) {
    if (!active || order[idx] !== name) return false;
    retryFor = name;
    clearChain();
    return true;
  }

  function noteWin(name) {
    if (retryFor === name) retryFor = null;
    if (!active || order[idx] !== name || pendingWin) return false;
    pendingWin = true; winHp = hpNow(name);
    return true;
  }

  function afterClose(name) {
    if (!active || order[idx] !== name) { if (retryFor === name) retryFor = null; return false; }
    if (!pendingWin) { clearChain(); return true; }
    pendingWin = false;
    hitsLost += Math.max(0, startHp - winHp);
    if (idx >= order.length - 1) { finish(); return true; }
    idx++;
    bench();
    return true;
  }

  NEU.rush = {
    start: start, fromHub: fromHub, available: available, noteWin: noteWin, noteDeath: noteDeath, afterClose: afterClose,
    armedFor: function (name) { return (active && order[idx] === name) || retryFor === name; },
    get active() { return active; }, get armed() { return active ? order[idx] : null; },
    get order() { return order.slice(); }, get idx() { return idx; },
    get hitsLost() { return hitsLost; }, get pendingWin() { return pendingWin; },
    best: function () { return { hits: recFlag('meta_rush_best_hits'), time: recFlag('meta_rush_best_time'), chain: recFlag('meta_rush_best_chain'), attempts: recFlag('meta_rush_attempts') }; }
  };
})();
