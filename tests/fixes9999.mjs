/* fixes9999.mjs — F8: the post-Polterghast objectives follow the flags, are idempotent, and the garage row follows the photo.
   Run: node tests/fixes9999.mjs */
import { boot } from './lib/page.mjs';
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (x !== undefined ? ' -> ' + x : ''))); };
const rows = (NEU) => { const out = []; for (const g of NEU.quest.view().groups || NEU.quest.view()) for (const r of (g.rows || [])) out.push(r); return out; };
console.log('\n1. the steps');
{
  const b = boot(), NEU = b.NEU, Q = NEU.quest;
  ok('36 steps', NEU.act4.steps.length === 36, NEU.act4.steps.length);
  for (const f of ['painting_found', 'mtn_evil', 'dad_note', 'photo']) NEU.save.flag(f, 1);
  NEU.act4.install();
  for (const id of ['a4_paint', 'a4_down', 'a4_note', 'a4_photo']) ok(id + ' done from its flag', Q.has(id));
  ok('a4_ride not done', !Q.has('a4_ride'));
  const done1 = ['a4_paint', 'a4_ride', 'a4_lift', 'a4_summit', 'a4_down', 'a4_parcel', 'a4_note', 'a4_photo', 'a4_well', 'a4_exo', 'a4_draedon'].filter(i => Q.has(i)).join();
  NEU.act4.sync(); NEU.act4.sync();
  const done2 = ['a4_paint', 'a4_ride', 'a4_lift', 'a4_summit', 'a4_down', 'a4_parcel', 'a4_note', 'a4_photo', 'a4_well', 'a4_exo', 'a4_draedon'].filter(i => Q.has(i)).join();
  ok('sync twice changes nothing', done1 === done2, done1 + ' / ' + done2);
  const order = NEU.act4.steps.map(s => s.id), ia = order.indexOf('a4_end');
  ok('the new steps follow a4_end in the plan order', order.slice(ia + 1).join() === 'a4_paint,a4_ride,a4_lift,a4_summit,a4_down,a4_parcel,a4_note,a4_photo,a4_well,a4_exo,a4_draedon,a4_finale', order.slice(ia + 1).join());
}
console.log('\n2. the garage row');
{
  const b = boot(), NEU = b.NEU, Q = NEU.quest; NEU.save.flag('photo', 1); NEU.act4.install();
  const all = []; const v = Q.view(); (function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.text !== undefined) all.push(o.text); Object.keys(o).forEach(k => k !== 'text' && walk(o[k])); } })(v);
  const ip = all.indexOf('look closer'), ig = all.indexOf('the city garage');
  ok('the garage row sits right after the photo row', ip >= 0 && ig === ip + 1, ip + ',' + ig);
  ok('seeing the sand marks the garage', (() => { NEU.save.flag('s0_seen', 1); NEU.act4.sync(); return Q.has('a4_garage'); })());
}
console.log('\n3. land syncs');
{
  const b = boot(), NEU = b.NEU, Q = NEU.quest; NEU.act4.install();
  NEU.save.flag('cart_done', 1); NEU.engine.enter('e_home', 'bed');
  ok('entering a room marks a4_ride', Q.has('a4_ride'));
  NEU.save.capture(); ok('persisted into the save', JSON.stringify(NEU.save.serialise()).indexOf('a4_ride') >= 0);
}
console.log('\n4. a locked row stays veiled');
{
  const b = boot(), NEU = b.NEU; NEU.act4.install(); NEU.quest.mark('a4_in');
  const v = JSON.stringify(NEU.quest.view());
  ok('a4_draedon text is not shown before its turn', v.indexOf('meet whoever built them') < 0);
}
console.log('\n5. side tally, closed-panel toast, progress');
{
  const b = boot(), NEU = b.NEU, Q = NEU.quest, doc = b.w.document;
  Q.add({ id: 'test_side', text: 'a side thing', kind: 'side' }, 'IV the woods');
  const t0 = doc.getElementById('questTally').textContent;
  ok('tally splits main/side once a side step exists', / main \u00b7 0\/1 side/.test(t0), t0);
  Q.mark('test_side');
  const toast = doc.getElementById('questToast');
  ok('mark with the panel closed raises a toast', !!toast && toast.textContent.indexOf('a side thing') >= 0, toast && toast.textContent);
  ok('side tally counts the mark', /1\/1 side/.test(doc.getElementById('questTally').textContent), doc.getElementById('questTally').textContent);
  const p = Q.progress();
  ok('progress() reports main, side and pct', p.side.done === 1 && p.side.total === 1 && p.main.total === 16 && p.done === 1 && p.pct === Math.round(100 / 17), JSON.stringify(p));
  ok('nextText skips side steps', Q.nextText() === 'find someone at the end of the page', Q.nextText());
}
console.log('\n6. resume cue, tier preselect, locality, session clock, slot pct');
{
  const b = boot(), NEU = b.NEU, doc = b.w.document;
  const said = [];
  NEU.talk = ls => said.push(Array.isArray(ls) ? ls.join(' ') : String(ls));
  NEU.menu.open('difficulty');
  const note = doc.querySelector('.menu__note');
  ok('new game says where the save lives', !!note && note.textContent.indexOf('this browser') >= 0, note && note.textContent);
  NEU.menu.close(true);
  NEU.diff.set('hard'); NEU.save.flush();
  NEU.menu.open('difficulty');
  const ae = doc.activeElement;
  ok('saved tier is preselected and focused', !!ae && ae.getAttribute && ae.getAttribute('data-i') === '3' && ae.getAttribute('aria-selected') === 'true', ae && ae.outerHTML && ae.outerHTML.slice(0, 120));
  NEU.menu.close(true);
  NEU.engine.enter('e_home', 'bed');
  for (let i = 0; i < 40 && !(NEU.save.sessionPlaytime() >= 1); i++) await new Promise(r => setTimeout(r, 120));
  ok('session clock ticks while playing', NEU.save.sessionPlaytime() >= 1, String(NEU.save.sessionPlaytime()));
  NEU.menu.pause({ resume: function () {} });
  const sum = [].map.call(doc.querySelectorAll('.menu__sum-r'), r => r.textContent).join(' ');
  ok('pause shows the session clock', /session/.test(sum), sum);
  said.length = 0;
  NEU.menu.close();
  ok('a paused scene gets its screen back with no box over it', said.length === 0, said.join('|'));
  NEU.menu.pause();
  NEU.menu.close();
  ok('resume speaks the next objective', said.join(' ').indexOf(NEU.quest.nextText()) >= 0, said.join('|') + ' vs ' + NEU.quest.nextText());
  NEU.save.saveSlot(1);
  const meta = NEU.save.slots()[0].meta, prog = NEU.quest.progress();
  ok('slot meta stamps completion pct', !!meta && meta.pct === prog.pct && meta.total === prog.total && meta.done === prog.done, JSON.stringify(meta));
}
console.log('\n7. bogus saved room falls back home, narrated, id kept');
{
  const b = boot(), NEU = b.NEU;
  const said = [];
  NEU.talk = ls => said.push(Array.isArray(ls) ? ls.join(' ') : String(ls));
  NEU.act4.install();
  NEU.save.data.room = 'zz_gone';
  NEU.act4.open();
  const where = NEU.engine.where();
  ok('lands home, not in the gone room', !!where && where.room !== 'zz_gone', JSON.stringify(where));
  ok('lost_room keeps the lost id', NEU.save.flag('lost_room') === 'zz_gone', String(NEU.save.flag('lost_room')));
  ok('the fallback is narrated', said.join(' ').indexOf('gone') >= 0, said.join('|'));
}
console.log('\n8. hall + tavern secrets persist, juice once');
{
  const b = boot(), NEU = b.NEU;
  let hits = 0; const realHit = NEU.juice.hit; NEU.juice.hit = () => { hits++; };
  const fire = NEU.engineKinds.all.prizeprop.fire;
  const sys = { say: function () {}, api: {} };
  const h1 = { secret: true, flag: 'secret_h1', lines: ['x'] };
  fire(h1, sys); fire(h1, sys);
  ok('first find flags + juice once, refind is quiet', NEU.save.flagged('secret_h1') && hits === 1, 'hits=' + hits);
  fire({ secret: true, flag: 'secret_h2', lines: ['x'] }, sys);
  fire({ secret: true, flag: 'secret_h3', lines: ['x'] }, sys);
  ok('third find unlocks the host line', NEU.save.flagged('hall_secrets_all'), String(NEU.save.flagged('hall_secrets_all')));
  const said = [];
  const tsys = { say: ls => said.push(ls.join(' ')), burst: function () {} };
  NEU.engineKinds.all.tavernsecret.fire({}, tsys);
  ok('tavern secret writes its flag', NEU.save.flagged('tavern_secret'), said.join('|'));
  NEU.engineKinds.all.tavernsecret.fire({}, tsys);
  ok('tavern secret stays found on a fresh entity', said[said.length - 1].indexOf('just the board') >= 0, said.join('|'));
  const json = NEU.save.serialise();
  NEU.save.wipe(); NEU.save.deserialise(json);
  ok('secrets survive a save round-trip', NEU.save.flagged('secret_h1') && NEU.save.flagged('tavern_secret') && NEU.save.flagged('hall_secrets_all'));
  NEU.juice.hit = realHit;
}
console.log('\n9. debugger emits (stub capture, ids only)');
{
  const b = boot(), NEU = b.NEU, Q = NEU.quest;
  const cap = [];
  NEU.debugger = { log: (k, m) => cap.push(k + ':' + m) };
  const has = (re) => cap.some(s => re.test(s));
  Q.add({ id: 'dbg_side', text: 'dbg side words', kind: 'side' }, 'IV the woods');
  cap.length = 0;
  Q.mark('sans');
  ok('mark logs id + main', has(/^quest:mark sans main$/), cap.join('|'));
  ok('tally change logged', has(/^quest:tally /), cap.join('|'));
  ok('toast raised logs id, no step text', has(/^quest:toast sans$/) && !cap.join('|').includes('find someone'), cap.join('|'));
  Q.open(); Q.hide();
  ok('panel open/close logged', has(/^quest:panel open$/) && has(/^quest:panel close$/), cap.join('|'));
  Q.lock(true); Q.lock(false);
  ok('tab visibility flips logged', has(/^quest:tab hidden$/) && has(/^quest:tab shown$/), cap.join('|'));
  cap.length = 0;
  const nt = Q.nextText();
  ok('nextText logs next id only, no text', nt === 'break the sword' && has(/^quest:nextText break main$/) && !cap.join('|').includes(nt), cap.join('|'));
  Q.mark('dbg_side');
  ok('side mark logs id + side', has(/^quest:mark dbg_side side$/), cap.join('|'));
  ok('no step text in any emit', !cap.join('|').includes('dbg side words'), cap.join('|'));
  ok('guarded without NEU.debugger', (() => { delete NEU.debugger; Q.mark('break'); return Q.has('break'); })());
}
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
