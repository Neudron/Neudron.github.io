/* fixes453.mjs — B4-01 merged forest and legacy route contracts. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { badSpawns, stranded, untouchable, loadRooms } from './reach.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['rooms-a.js'];
let pass = 0, fail = 0;
const ok = (name, yes, extra) => yes ? (pass++, console.log('  ok   ' + name))
  : (fail++, console.log('  FAIL ' + name + (extra ? ' -> ' + extra : '')));
const loaded = loadRooms(ROOT, FILES);
const room = loaded.rooms.a_woods;
const exits = room.entities.filter(e => e.t === 'exit');
const mushroom = room.entities.filter(e => e.mush === 'mush1')[0];
const aliasSpawns = {
  a1_clearing: { default: 'a1_default', north: 'a1_north', east: 'a1_east', hollow: 'a1_hollow_back' },
  a2_path: { west: 'a2_west', east: 'a2_east' },
  a3_fork: { west: 'a3_west', castle: 'castle', altar: 'altar' }
};
const areas = Object.fromEntries((room.areas || []).map(a => [a.id, a]));

const FOREST = ['a1_clearing', 'a2_path', 'a3_fork', 'a1_hollow', 'wex_hollow_trunk', 'wex_moonwell', 'f_grove', 'f_cave',
  'f_wellgate', 'f_stream', 'f_pool', 'f_homepath', 'f_deep', 'f_pines', 'f_ridge', 'f_backwall'];
ok('the whole forest is one physical room', !!room && FOREST.every(id => !loaded.rooms[id] && areas[id]));
/* gen-wex-woods registers trunk and moonwell placeholders after rooms-a: the area must win */
const withGen = loadRooms(ROOT, ['rooms-a.js', 'gen-wex-woods.js']);
ok('legacy forest ids are aliases only, even after the generated placeholders load', FOREST.every(id =>
  !withGen.rooms[id] && withGen.aliases[id] && withGen.aliases[id].id === 'a_woods'));
/* E.merge also writes `default` = the area's own spawn; resolve() lands there either way (fixes936) */
ok('legacy named spawns retain their exact targets', Object.keys(aliasSpawns).every(id => {
  const got = Object.assign({}, loaded.aliases[id].spawns), area = (room.areas || []).find(a => a.id === id);
  if (!('default' in aliasSpawns[id]) && got.default === (area && area.spawn)) delete got.default;
  return JSON.stringify(got) === JSON.stringify(aliasSpawns[id]);
}));
/* only the clearing keeps an onEnter (silent a1_seen for the act label); the walk forces no text */
ok('area reload anchors exist; the clearing still marks a1_seen',
  ['a1_clearing', 'a2_path', 'a3_fork'].every(id => areas[id] && room.spawns[areas[id].spawn]) &&
    typeof areas.a1_clearing.onEnter === 'function');
const rows = room.tiles.split('\n');
ok('merged grid is 114 by 44 and fits one canvas', rows.length === 44 && rows.every(r => r.length === 114));
ok('seams keep their open path cells', rows[7].slice(21, 25) === ',,,,' && rows[9].slice(76, 80) === 'mm,.');
/* the only doors left are the castle's and the exo woods sockets: nothing inside the forest is a transition */
const doorKey = e => e.to + ':' + e.spawn + '@' + e.x + ',' + e.y;
ok('the forest exits are the castle doors, the exo sockets and the storm hatch', JSON.stringify(exits.map(doorKey).sort()) === JSON.stringify([
  'wex_woods_01:from_forest_trail@10,1', 'h1_storm:top@12,11', 'b_world:b1_throne_south@64,2', 'b_world:b7_altar_east@87,2',
  'b_world:b3_braziers_back@112,0', 'wex_woods_04:from_wex_hollow_trunk_west@1,26',
  'wex_woods_09:from_wex_moonwell_west@1,37', 'wex_root_cause:from_wex_moonwell_south@8,42'].sort()), exits.map(doorKey).join(' '));
ok('the castle altar arch lands under the ridge gatehouse, its own way back out',
  room.spawns.altar && room.spawns.altar.x === 87 && room.spawns.altar.y === 3 && rows[3][87] !== '#');
ok('all legacy exits map to declared merged spawns', badSpawns(ROOT, FILES).length === 0, badSpawns(ROOT, FILES).join('; '));
ok('merged spawns can reach every external exit', stranded(ROOT, FILES).length === 0, stranded(ROOT, FILES).join('; '));
ok('merged interactive forest entities are reachable', untouchable(ROOT, FILES).length === 0, untouchable(ROOT, FILES).join('; '));
ok('merged entities retain legacy save-key provenance', mushroom && mushroom.x === 32 && mushroom.y === 8 && mushroom.origin.room === 'a2_path' && mushroom.origin.x === 8 && mushroom.origin.y === 6);
const mist = room.mist;
const expectedMist = [[9, 0, 23], [3, 0, 23], [8, 24, 51], [11, 52, 77], [39, 16, 66], [28, 16, 49], [40, 67, 98]];
ok('merged mist rows stay within their source-area columns without overlap', mist.length === expectedMist.length && mist.every((m, i) =>
  m.y === expectedMist[i][0] && m.x0 === expectedMist[i][1] && m.x1 === expectedMist[i][2]) &&
  mist.every((a, i) => mist.slice(i + 1).every(b => a.y !== b.y || a.x1 < b.x0 || b.x1 < a.x0)));

console.log('\n' + (fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASS (' + pass + ')'));
process.exit(fail ? 1 : 0);
