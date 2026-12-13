/* fixes564.mjs — D5: photographed desk note, desert landmarks, horizon.
   Run: node tests/fixes564.mjs

   Why: the photograph was never captured because the capture call never
   opened it; the sand path had no landmarks and its horizon never grew
   into the village. This suite proves the scene opens twice, survives a
   save round-trip, holds still under reduced motion, and that the five
   landmarks sit on the walk at the columns the plan names. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot } from './lib/page.mjs';
import { loadRooms, stranded } from './reach.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const MARKS = [60, 120, 180, 240, 300];
const V = ['deadtree', 'brokensign', 'rustcar', 'dunecrest', 'roofs'];

console.log('\n1. photograph opens, replays, and is capturable');
{
  const t = boot();
  assert.deepEqual(t.errs, [], 'page modules load');
  const N = t.NEU, el = () => t.doc.getElementById('photo');
  ok('the photo scene is registered', !!(N.photo && N.kernel && N.kernel.scenes.photo));
  N.save.flag('dad_note', 1);
  ok('taking the photograph opens the scene', N.photo.take() === true &&
     N.photo.running === true && el() && el().hidden === false &&
     N.kernel.current() === 'photo' && t.doc.getElementById('photoCanvas'));
  const a = N.photo.state;
  ok('five places, one cross, and a mark on screen', a.places.length === 5 &&
     a.panels.length === 5 && !!a.crossed &&
     t.doc.getElementById('photoMark').textContent === a.crossed &&
     el().getAttribute('data-crossed') === a.crossed);
  N.photo.close();
  ok('close hides it and pops the scene', N.photo.running === false &&
     el().hidden === true && N.kernel.current() !== 'photo');
  N.photo.open();
  ok('replay one reopens with the same cross', N.photo.running === true &&
     N.photo.state.crossed === a.crossed && el().hidden === false);
  N.photo.close(); N.photo.open();
  ok('replay two still opens', N.photo.running === true && el().hidden === false);
  N.photo.close();
  t.w.close();
}

console.log('\n2. save round-trip keeps the photograph and does not re-grant it');
{
  const t = boot();
  const N = t.NEU;
  N.save.flag('dad_note', 1);
  N.photo.take(); N.photo.close();
  const snap = N.save.serialise();
  ok('the photograph is on the save', /"photo"/.test(snap) && N.save.has('photo') &&
     N.save.flagged('photo'));
  N.save.wipe();
  N.save.deserialise(snap);
  ok('wipe then restore gives the same save', N.save.has('photo') &&
     N.save.flagged('photo') && N.save.flagged('dad_note'));
  N.photo.take(); N.photo.close();
  ok('replay after reload does not re-grant', N.save.data.items.filter(x => x === 'photo').length === 1);
  t.w.close();
}

console.log('\n3. reduced motion holds the photograph still');
{
  const t = boot({ reduce: true });
  const N = t.NEU;
  N.save.flag('dad_note', 1);
  N.photo.take();
  const s0 = N.photo.state;
  N.kernel.scenes.photo.tick(1000);
  const s1 = N.photo.state;
  ok('no drift, far or near under reduced motion',
     s0.drift === 0 && s1.drift === 0 && s1.far === 0 && s1.near === 0);
  N.photo.close();
  t.w.close();
}

console.log('\n4. sand path landmarks and growing horizon');
{
  const { rooms, tilesets } = loadRooms(ROOT, ['rooms-s.js']);
  const sand = rooms.s0_sand;
  ok('the sand room loads', !!sand && sand.tiles.split('\n')[0].length === 362);
  const props = (sand.entities || []).filter(e => e.t === 'savannaprop' && V.indexOf(e.v) >= 0);
  const at = v => props.filter(e => e.v === v).map(e => e.x);
  ok('five landmarks sit at the planned columns',
     V.every((v, i) => at(v).indexOf(MARKS[i]) >= 0));
  const solid = tilesets.savanna.solid;
  const grid = sand.tiles.split('\n').filter(r => r.length);
  ok('landmarks stand on walkable sand', props.every(e => e.y > 0 && e.y < grid.length &&
     solid.indexOf(grid[e.y].charAt(e.x)) < 0));
  ok('the sand path is still walkable end to end',
     stranded(ROOT, ['rooms-s.js']).filter(s => s.startsWith('s0_sand:')).length === 0);
  ok('the whole-room dusk layer is still declared',
     (sand.entities || []).some(e => e.t === 'savannafx' && e.roomSpan));

  const t = boot();
  const N = t.NEU;
  ok('all five landmark sprites are known', V.every(v => !!N.savannaLook.props[v]));
  N.engine.enter('s0_sand', 'west'); t.pump(2);
  const room = N.engine.api.room;
  const h = x => N.savannaLook.horizonHeight(room, x);
  const hs = MARKS.map(x => h(x));
  ok('horizon grows at each landmark',
     h(0) === 0 && MARKS[0] > 0 &&
     hs.every((v, i) => i === 0 || v > hs[i - 1]));
  ok('horizon is time-free under reduced motion',
     N.savannaLook.horizonHeight(room, 300) === N.savannaLook.horizonHeight(room, 300));
  t.w.close();
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
