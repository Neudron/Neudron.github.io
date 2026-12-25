/* quest.js — the objectives tab.
   ───────────────────────────────────────────────────────────────────
   Loads FIRST, because everything else reports into it. Owning the
   progress state in one place rather than scattering booleans across
   sans.js, bullet.js and dark.js means the panel can never disagree
   with the game — there is only one copy of the truth.

   Steps are listed in the order they can actually be done, and later
   ones are shown blurred until reachable. Spoiling the whole chain up
   front turns a sequence of discoveries into a checklist; hiding it
   entirely means nobody knows there IS a chain. Blurred-but-counted
   is the middle: you can see something is there.                    */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};

  /* Acts, because forty-five flat items is not a list, it is
     wallpaper. Only the act you are in is expanded; the rest collapse
     to a header and a count, which keeps the "one legible next thing"
     property that made the short list work. */
  var GROUPS = ['I the sword', 'II the dark', 'III the console'];
  var GROUP_OF = {};

  var STEPS = [
    { id: 'sans',    text: 'find someone at the end of the page' },
    { id: 'break',   text: 'break the sword' },
    { id: 'door',    text: 'open the door in the cube' },
    { id: 'survive', text: 'last thirty seconds' },
    { id: 'dog',     text: 'feed the dog' },
    { id: 'hammer',  text: 'get whatever the dog is chewing' },
    { id: 'smash',   text: 'break the cosmolight' },
    { id: 'greydoor',text: 'find the door in the dark' },
    { id: 'answers', text: 'hear all four answers', count: 4 },
    { id: 'clicker', text: 'recover the clicker' },
    { id: 'fixed',   text: 'put the light back' },
    { id: 'sleep',   text: 'let them rest' },
    { id: 'console', text: 'notice what turned up' },
    { id: 'charge',  text: 'charge it the hard way', count: 2 },
    { id: 'docked',  text: 'dock it' },
    { id: 'deck',    text: 'see what it plays' }
  ];

  var done = {}, counts = {};
  var unveiled = {};
  var locked = false;                 // set while a sequence owns the screen
  var panel = document.getElementById('quest');
  var list  = document.getElementById('questList');
  var tally = document.getElementById('questTally');
  var toggle= document.getElementById('questToggle');

  /* Debugger emit: prefer the parallel NEU.debugger.log, fall back to
     the current settings ring. Ids and counts only, never step text. */
  function dbg(msg) {
    try {
      var d: any = (NEU as any).debugger;
      if (d && d.log) { d.log('quest', msg); return; }
      if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) NEU.settings.debug.log('quest', msg);
    } catch (e) {}
  }
  function kindOf(st) { return st && (st as any).kind === 'side' ? 'side' : 'main'; }
  var lastTally = null;
  var lastTabHidden = false;

  function total() { return STEPS.length; }
  function completed() {
    var n = 0;
    for (var i = 0; i < STEPS.length; i++) if (done[STEPS[i].id]) n++;
    return n;
  }

  /* A step is visible in full once it is done, or once the step before
     it is done — one step of look-ahead, so there is always exactly
     one legible "next thing". */
  function reachable(i) {
    if (i === 0) return true;
    if (unveiled[STEPS[i].id]) return true;
    /* show a little further ahead so the chain reads as a chain, not
       a single next step — the objectives tab used to stop at soup */
    var last = -1;
    for (var k = 0; k < STEPS.length; k++) if (done[STEPS[k].id]) last = k;
    if (last >= 0 && i <= last + 4) return true;
    return !!done[STEPS[i - 1].id] || !!done[STEPS[i].id];
  }

  /* Which act a step belongs to. The first sixteen are the original
     three acts, split where the chain actually changes hands. */
  function groupFor(i) {
    var id = STEPS[i].id;
    if (GROUP_OF[id]) return GROUP_OF[id];
    if (i <= 5)  return GROUPS[0];
    if (i <= 10) return GROUPS[1];
    return GROUPS[2];
  }

  function render() {
    if (!list) return;
    list.innerHTML = '';
    var lastGroup = null;
    for (var i = 0; i < STEPS.length; i++) {
      var g = groupFor(i);
      if (g !== lastGroup) {
        lastGroup = g;
        var hd = document.createElement('li');
        hd.className = 'quest__g';
        var n = 0, tot = 0;
        for (var k = 0; k < STEPS.length; k++)
          if (groupFor(k) === g) { tot++; if (done[STEPS[k].id]) n++; }
        if (NEU.glyph) {
          NEU.glyph.put(hd, g === GROUPS[0] ? 'sword' : g === GROUPS[1] ? 'lamp' : g === GROUPS[2] ? 'deck' : 'map', g);
          hd.appendChild(document.createTextNode('  ' + n + '/' + tot));
        } else hd.textContent = g + '  ' + n + '/' + tot;
        list.appendChild(hd);
      }
      var s = STEPS[i], li = document.createElement('li');
      var on = !!done[s.id], vis = reachable(i);
      li.className = 'quest__i' + (on ? ' is-done' : '') + (vis ? '' : ' is-veiled');
      var mark = document.createElement('span');
      mark.className = 'quest__mark';
      mark.textContent = on ? '×' : '·';   // × / ·
      var label = document.createElement('span');
      var txt = vis ? s.text : '???';
      if (NEU.glyph) NEU.glyph.put(label, vis ? NEU.glyph.quest(s.id) : 'lock', txt);
      else label.textContent = txt;
      if (vis && s.count) label.appendChild(document.createTextNode('  (' + (counts[s.id] || 0) + '/' + s.count + ')'));
      li.appendChild(mark); li.appendChild(label);
      list.appendChild(li);
    }
    if (tally) {
      var md = 0, mt = 0, sd = 0, stt = 0, ti;
      for (ti = 0; ti < STEPS.length; ti++) {
        if ((STEPS[ti] as any).kind === 'side') { stt++; if (done[STEPS[ti].id]) sd++; }
        else { mt++; if (done[STEPS[ti].id]) md++; }
      }
      var tallyTxt = stt ? md + '/' + mt + ' main \u00b7 ' + sd + '/' + stt + ' side' : completed() + '/' + total();
      tally.textContent = tallyTxt;
      if (lastTally !== null && tallyTxt !== lastTally) dbg('tally ' + tallyTxt);
      lastTally = tallyTxt;
    }
  }

  /* A read-only, spoiler-safe window for the progress screen. Steps the
     player cannot reach yet read '???' and never carry their id, so the
     screen cannot leak the Act IV chain. Groups with no reachable step
     are omitted entirely rather than shown as an empty shell. */
  function view() {
    var groups = [], byName = {}, out = [], i, k, g, s, vis, grp;
    for (i = 0; i < STEPS.length; i++) {
      g = groupFor(i);
      if (!byName[g]) {
        byName[g] = { group: g, n: 0, total: 0, any: false, rows: [] };
        groups.push(byName[g]);
      }
      grp = byName[g];
      s = STEPS[i];
      vis = reachable(i);
      grp.total++;
      if (done[s.id]) grp.n++;
      if (vis) grp.any = true;
      grp.rows.push({ text: vis ? s.text : '???', done: !!done[s.id], kind: (s as any).kind === 'side' ? 'side' : 'main',
        count: s.count ? (counts[s.id] || 0) : null, of: s.count || null });
    }
    for (k = 0; k < groups.length; k++) {
      grp = groups[k];
      if (!grp.any) continue;
      out.push({ group: grp.group, n: grp.n, total: grp.total, rows: grp.rows });
    }
    return out;
  }

  var toastTimer = null;
  function toastDone(text, id) {
    dbg('toast ' + (id || '-'));
    if (!document.body) return;
    var el = document.getElementById('questToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'questToast';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:80;' +
        'font:400 16px/1.3 var(--font);color:#FFFFFF;background:#170D1F;' +
        'border:3px solid #B892FF;padding:16px 24px;max-width:90vw;text-align:center';
      document.body.appendChild(el);
    }
    el.textContent = 'done: ' + text;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }
  function stepText(id) {
    var i, extra;
    for (i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) return STEPS[i].text;
    if (NEU.quest && NEU.quest.garage && NEU.quest.garage.id === id) return NEU.quest.garage.text;
    extra = NEU.act4 && NEU.act4.steps;
    if (extra) for (i = 0; i < extra.length; i++) if (extra[i].id === id) return extra[i].text;
    return null;
  }
  function toastIfClosed(text, id) {
    if (text && panel && !panel.classList.contains('is-open')) toastDone(text, id);
  }

  function flash() {
    if (!panel) return;
    panel.classList.remove('is-hit');
    void panel.offsetWidth;
    panel.classList.add('is-hit');
    setTimeout(function () { panel.classList.remove('is-hit'); }, 700);
  }

  NEU.quest = {
    /* Idempotent on purpose: callers fire these from event handlers
       that can run more than once, and a step should never un-complete
       or double-count. */
    mark: function (id) {
      if (done[id]) return;
      var st = null;
      for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) st = STEPS[i];
      done[id] = true;
      dbg('mark ' + id + ' ' + kindOf(st));
      if (st && st.count) counts[id] = st.count;
      render();
      if (panel && panel.classList.contains('is-open')) flash(); else toastIfClosed(st ? st.text : stepText(id), id);
      if (NEU.save && NEU.save.capture) NEU.save.capture();
    },
    bump: function (id, to) {
      var s = null;
      for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) s = STEPS[i];
      if (!s || done[id]) return;
      counts[id] = Math.max(counts[id] || 0, to);
      dbg('bump ' + id + ' ' + kindOf(s) + ' ' + counts[id] + '/' + (s.count || 1));
      if (counts[id] >= (s.count || 1)) { done[id] = true; if (panel && panel.classList.contains('is-open')) flash(); else toastIfClosed(s.text, id); }
      render();
      if (NEU.save && NEU.save.capture) NEU.save.capture();
    },
    has: function (id) { return !!done[id]; },
    unlock: function (id) { unveiled[id] = true; render(); },
    total: total,
    completed: completed,
    progress: function () {
      var md = 0, mt = 0, sd = 0, stt = 0, i;
      for (i = 0; i < STEPS.length; i++) {
        if ((STEPS[i] as any).kind === 'side') { stt++; if (done[STEPS[i].id]) sd++; }
        else { mt++; if (done[STEPS[i].id]) md++; }
      }
      var tot = mt + stt, dn = md + sd;
      return { done: dn, total: tot, pct: tot ? Math.round(100 * dn / tot) : 0,
               main: { done: md, total: mt }, side: { done: sd, total: stt } };
    },
    view: view,


    /* The first open step after the last completed one: the "what next"
       that the wake cue names. Falls back to the first open step at all. */
    nextText: function () {
      var last = -1, i, hit = null;
      for (i = 0; i < STEPS.length; i++) if (done[STEPS[i].id] && (STEPS[i] as any).kind !== 'side') last = i;
      for (i = last + 1; i < STEPS.length; i++) if (!done[STEPS[i].id] && (STEPS[i] as any).kind !== 'side') { hit = STEPS[i]; break; }
      if (!hit) for (i = 0; i < STEPS.length; i++) if (!done[STEPS[i].id] && (STEPS[i] as any).kind !== 'side') { hit = STEPS[i]; break; }
      dbg('nextText ' + (hit ? hit.id + ' main' : '-'));
      return hit ? hit.text : null;
    },

    /* Later acts register their own steps rather than this file
       knowing about content it has never seen. Idempotent, because the
       console tile can be clicked twice. */
    add: function (step, group, after) {
      var at = -1, i;
      for (i = 0; i < STEPS.length; i++) if (STEPS[i].id === step.id) return;
      for (i = 0; i < STEPS.length; i++) if (STEPS[i].id === after) at = i;
      if (at >= 0) STEPS.splice(at + 1, 0, step); else STEPS.push(step);
      if (group) {
        if (GROUPS.indexOf(group) < 0) GROUPS.push(group);
        GROUP_OF[step.id] = group;
      }
      render();
    },
    open: function () {
      if (locked || !panel) return;
      var wasOpen = panel.classList.contains('is-open');
      render();
      panel.classList.add('is-open');
      if (!wasOpen) dbg('panel open');
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
    },
    hide: function () {
      if (!panel) return;
      var wasOpen = panel.classList.contains('is-open');
      panel.classList.remove('is-open');
      if (wasOpen) dbg('panel close');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    },
    /* Sequences call lock(true) on entry and lock(false) on exit. It
       hides the tab as well as the panel — a tab you cannot click is
       worse than no tab, and the bullet hell and the blackout both own
       the whole screen while they run. */
    lock: function (on) {
      locked = !!on;
      var wasOpen = panel && panel.classList.contains('is-open');
      if (panel) panel.classList.remove('is-open');
      if (wasOpen) dbg('panel close');
      if (toggle) {
        toggle.hidden = !!on; toggle.setAttribute('aria-expanded', 'false');
        var nowHidden: any = !!toggle.hidden;
        if (nowHidden !== lastTabHidden) dbg('tab ' + (nowHidden ? 'hidden' : 'shown'));
        lastTabHidden = nowHidden;
      }
    },
    /* Un-tick a set of steps so a repeatable loop can be replayed
       honestly. Distinct from reset(), which wipes everything — here
       only the steps that genuinely became undone are cleared. */
    replay: function (ids) {
      for (var i = 0; i < ids.length; i++) { delete done[ids[i]]; delete counts[ids[i]]; }
      render();
      if (NEU.save && NEU.save.capture) NEU.save.capture();
    },
    reset: function () { done = {}; counts = {}; render(); },

    /* ── persistence ──────────────────────────────────────────────
       save.js pulls from here rather than keeping its own copy of
       progress. This module has been the single source of truth since
       it was written and it stays that way — the one time something
       else kept its own copy (dark.js holding `through` and `fixed`
       across runs) it produced an unfinishable dead end. */
    snapshot: function () {
      return { done: JSON.parse(JSON.stringify(done)),
               counts: JSON.parse(JSON.stringify(counts)) };
    },
    restore: function (s) {
      if (!s) return;
      done = s.done ? JSON.parse(JSON.stringify(s.done)) : {};
      counts = s.counts ? JSON.parse(JSON.stringify(s.counts)) : {};
      render();
    }
  };

  /* The photograph points here. Added when the compartment is taken,
     so the list does not name the garage before the picture exists. */
  NEU.quest.garage = { id: 'a4_garage', text: 'the city garage', flag: 's0_seen' };

  /* Every tick writes through. Cheap — save.js coalesces. */
  (function (q) {
    var mark = q.mark, bump = q.bump;
    q.mark = function (id) { mark.call(q, id); if (NEU.save) NEU.save.capture(); };
    q.bump = function (id, to) { bump.call(q, id, to); if (NEU.save) NEU.save.capture(); };
  })(NEU.quest);

  if (toggle) {
    toggle.addEventListener('click', function () {
      panel.classList.contains('is-open') ? NEU.quest.hide() : NEU.quest.open();
    });
  }
  var close = document.getElementById('questClose');
  if (close) close.addEventListener('click', function () { NEU.quest.hide(); });

  /* TAB toggles it — and nothing else. preventDefault runs BEFORE
     every guard below: Tab's old job, moving focus, is gone even where
     the toggle itself is suppressed (a locked sequence, a running
     fight, a modal over this panel, a text field being typed in), so
     no context can leak a tab-focus jump. Menus keep their own arrow
     and Z keys; they never needed Tab to reach anything. The one
     exemption: landing scroll mode (game not playing, this panel
     closed), where native Tab moves focus between page buttons so a
     keyboard-only visitor can reach them. */
  addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t: any = e.target;
    if (!document.body.classList.contains('is-playing') &&
        !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) &&
        !(panel && panel.classList.contains('is-open'))) return;
    e.preventDefault();
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (locked) return;
    if (!panel) return;
    if (NEU.bullet && NEU.bullet.running) return;
    if (NEU.dark && NEU.dark.running) return;
    /* A higher overlay owns Tab. This listener is on window, so when the
       event is dispatched at window (scripts) it runs in
       registration order BEFORE the settings trap's capture listener and
       would open the objectives behind it. */
    if (NEU.settings && NEU.settings.open_) return;
    if (NEU.menu && NEU.menu.active) return;
    if (NEU.dummy && NEU.dummy.active) return;
    if (NEU.cards && NEU.cards.running) return;
    if (NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen()) return;
    if (document.getElementById('confirmExit')) return;
    panel.classList.contains('is-open') ? NEU.quest.hide() : NEU.quest.open();
  }, true);  /* capture: preventDefault lands before any handler that stops propagation */

  render();
})();
