import assert from 'node:assert/strict';
import { buildGraph, criticalPath, validate } from '../scripts/worldgraph.mjs';

const graph = buildGraph();
assert.ok(graph.roomIds.length > 30, 'loads the actual registered room files');
assert.ok(graph.rooms.p1_tavern, 'loadRooms fixture enables the rooms-p.js engineKinds guard');
assert.ok(graph.levelIds.includes('m0') && graph.levelIds.includes('dgn'), 'loads actual platform levels');
assert.equal(graph.aliases.d0, 'dgn', 'resolves legacy dungeon level aliases to the actual level');
assert.equal(graph.aliases.s2_well, 's_village', 'old village ids resolve to the merged map');
assert.ok(graph.edges.some(e => e.from === 's_village' && e.to === 'x0_foyer' && e.spawn === 'west'),
  'keeps the foyer-side village door in the graph');
assert.ok(graph.edges.every(e => e.via), 'assigns a transition kind to every edge');
/* The home is one merged room; its one conditional same-room alternate stays in the graph. */
assert.equal(graph.roomIds.length, 114, 'merged rooms + the generated wex rooms (a_woods holds the whole forest; b_world joins the old b1-b7; g_hall joins g0_hall+g_0..g_8)');
assert.equal(graph.edges.length, 324, 'merged-world edges + home alternate + wex socket and district edges (P2-6 hub+loops: 33 edges/district)');
assert.ok(graph.edges.some(e => e.from === 'b_world' && e.to === 'a_woods' && e.originalTo === 'a_woods' && e.spawn === 'castle'), 'castle return matches merged forest door mapping');
assert.ok(graph.edges.some(e => e.from === 'b_world' && e.to === 'a_woods' && e.originalTo === 'a_woods' && e.spawn === 'altar'), 'altar return matches merged forest door mapping');
const issues = validate(graph);
assert.ok(!issues.some(x => x.startsWith('lock-setter-unproven:')), 'home and district lock setters resolve');
assert.ok(!issues.some(x => x.endsWith(':solved:b2_blocks') || x.endsWith(':firedoor')), 'recognizes room-matched solved and entity-gives setters');
assert.ok(!issues.some(x => x.endsWith(':rank:Z')), 'recognizes Z as a published finite rank with a quiz setter');
assert.ok(!issues.some(x => /:rank:(?:Z|C–|C|B–|B|A–|A|S|T)$/.test(x)), 'accepts only published finite quiz ranks written by the quiz setter');
/* D8's exo-hall merge leaves two intentional one-way source edges. Name them
   exactly: a new one-way edge from another merge must still fail this suite. */
assert.deepEqual(issues.filter(x => x.startsWith('one-way-edge:')).sort(),
  ['one-way-edge:x2_arena>s12_termite', 'one-way-edge:x2_arena>x1_spiral'],
  'only the known one-way edges: the exo merge x2');
assert.ok(!issues.includes('one-way-edge:m0>m1'), 'allow-lists intended platform ascent');
assert.ok(!issues.some(x => /^(missing-source|missing-target|missing-spawn|missing-plat-spawn|solid-or-missing-spawn|missing-or-invalid-via):/.test(x)), 'source graph edges and spawns resolve');

const rooms = {
  start: { tiles: '..', tileset: 'plain', spawns: { in: { x: 0, y: 0 } }, grants: ['key'] },
  gate: { tiles: '..', tileset: 'plain', spawns: { west: { x: 0, y: 0 } } },
  goal: { tiles: '..', tileset: 'plain', spawns: { west: { x: 0, y: 0 } } }
};
const fixture = {
  rooms, tilesets: { plain: { solid: '#' } }, levels: {}, levelIds: [], setterSource: "save.flag('key', 1)",
  edges: [
    { from: 'start', to: 'gate', spawn: 'west', via: 'door', lock: 'key' },
    { from: 'gate', to: 'start', spawn: 'in', via: 'door' },
    { from: 'gate', to: 'goal', spawn: 'west', via: 'slide' },
    { from: 'goal', to: 'gate', spawn: 'west', via: 'slide' }
  ], aliases: { oldGoal: 'goal' }
};
assert.equal(criticalPath(fixture, { start: 'start', goal: 'goal', complete: true }).status, 'REACHABLE', 'fixpoint opens a grant-backed lock');
const cycle = structuredClone(fixture);
cycle.rooms.start.grants = [];
assert.equal(criticalPath(cycle, { start: 'start', goal: 'goal', complete: true }).status, 'UNREACHABLE', 'fixpoint rejects an unobtainable circular lock');
assert.equal(criticalPath(fixture, {}).status, 'UNKNOWN', 'incomplete source path metadata stays unknown');
assert.deepEqual(validate(fixture), [], 'valid source-shaped graph passes all validators');
const oneWay = structuredClone(fixture);
oneWay.edges = oneWay.edges.slice(0, 1);
assert.ok(validate(oneWay).some(x => x === 'one-way-edge:start>gate'), 'still reports unapproved one-way edges');
const aliased = structuredClone(fixture);
aliased.roomAliases = {
  oldGoal: { id: 'olderGoal', spawns: { arrive: 'west' } },
  olderGoal: { id: 'goal', spawns: { west: 'west' } }
};
aliased.aliases.oldGoal = 'olderGoal'; aliased.aliases.olderGoal = 'goal';
aliased.edges[2] = { ...aliased.edges[2], to: 'goal', originalTo: 'oldGoal', spawn: 'west', originalSpawn: 'arrive' };
assert.deepEqual(validate(aliased), [], 'validates aliased destinations after chained spawn mapping');
assert.ok(aliased.edges[2].originalTo === 'oldGoal' && aliased.edges[2].originalSpawn === 'arrive', 'retains original endpoint and spawn provenance');
const aliasCycle = structuredClone(aliased);
aliasCycle.roomAliases.olderGoal.id = 'oldGoal'; aliasCycle.aliases.olderGoal = 'oldGoal';
assert.ok(validate(aliasCycle).some(x => x.startsWith('alias-cycle:')), 'reports alias cycles');
const missingAliasSpawn = structuredClone(aliased);
missingAliasSpawn.edges[2].originalSpawn = 'absent';
missingAliasSpawn.roomAliases.oldGoal.spawns.absent = undefined;
assert.ok(validate(missingAliasSpawn).some(x => x.startsWith('missing-alias-spawn:')), 'reports absent mapped spawns');
for (const [label, source] of [
  ['comment', "// save.flag('phantom', 1)"],
  ['string', "var note = \"save.flag('phantom', 1)\";"],
  ['getter-only call', "save.flag('phantom')"]
]) {
  const phantom = structuredClone(fixture);
  phantom.edges[0].lock = 'phantom'; phantom.setterSource = source;
  assert.ok(validate(phantom).includes('lock-setter-unproven:start>gate:phantom'), `does not accept ${label} as a setter`);
}
const setter = structuredClone(fixture);
setter.edges[0].lock = 'phantom'; setter.setterSource = "save.flag('phantom', 1)";
assert.ok(!validate(setter).some(x => x.startsWith('lock-setter-unproven:start>gate:')), 'accepts an executable two-argument setter call');
const solvedPhantom = structuredClone(fixture);
solvedPhantom.edges[0].lock = 'solved:phantom';
solvedPhantom.setterSource = "function markSolved(id) { save.flag('solved:' + id, 1); }";
assert.ok(validate(solvedPhantom).includes('lock-setter-unproven:start>gate:solved:phantom'), 'generic solved prefix does not prove an undeclared room grant');
const rankPhantom = structuredClone(fixture);
rankPhantom.edges[0].lock = 'rank:phantom';
rankPhantom.setterSource = "function setRank(r) { save.flag('rank:' + r, 1); }";
assert.ok(validate(rankPhantom).includes('lock-setter-unproven:start>gate:rank:phantom'), 'generic rank prefix does not prove a declared rank grant');
const solvedRoom = structuredClone(fixture);
solvedRoom.rooms.puzzle = { tiles: '..', tileset: 'plain', spawns: { in: { x: 0, y: 0 } }, onSolved: function (c) { c.markSolved('puzzle'); } };
solvedRoom.edges[0].lock = 'solved:puzzle';
solvedRoom.setterSource = "function markSolved(id) { save.flag('solved:' + id, 1); }";
assert.ok(!validate(solvedRoom).some(x => x.startsWith('lock-setter-unproven:start>gate:')), 'matches dynamic solved setter to an independently declared room handler');
const broken = structuredClone(fixture);
broken.rooms.start.tiles = '.#'; broken.rooms.start.spawns.in.x = 1;
broken.edges[0].spawn = 'absent'; broken.edges[0].via = ''; broken.edges[0].lock = 'lost';
broken.edges.push({ from: 'ghost', to: 'missing', via: 'mode' });
broken.aliases.oldGoal = 'missing';
const errors = validate(broken);
for (const prefix of ['solid-or-missing-spawn:', 'missing-spawn:', 'missing-or-invalid-via:', 'lock-setter-unproven:', 'unresolved-alias:', 'missing-source:', 'missing-target:'])
  assert.ok(errors.some(x => x.startsWith(prefix)), `validator catches ${prefix}`);
console.log(`PASS world graph: ${graph.roomIds.length} rooms, ${graph.levelIds.length} platform levels, ${graph.edges.length} edges; fixpoint and malformed-graph fixtures pass; ${issues.length} source findings retained`);
