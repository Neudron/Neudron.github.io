/* THE CHURCH THAT SANK: the whole dungeon as data. World tiles (16 px), blueprint plans/dungeon-mage/proto/map.mjs.
   A plain script on purpose: the page runs it before js/act4/dungeon.ts, and js/dungeon/map.ts gives modules and node the same object with types.
   '.' air with a back wall   ' ' sky   '#' stone   'g' turf   '=' one-way beam   'b' bookcase (solid, climbable)   '^' floor spikes   'o' solid bronze */
(function () {
  'use strict';
  const root: any = typeof window !== 'undefined' ? window : globalThis, NEU: any = root.NEU = root.NEU || {};
  if (NEU.dgnMap) return;   /* the renderer's bundle carries this file too: one map, made once */
  const W = 216, H = 148, SURF = 15;
  const g: string[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, () => (y < SURF ? ' ' : y < 18 ? 'g' : '#')));
  const zone = Array.from({ length: H }, () => new Int8Array(W).fill(-1));
  const props: any[] = [], lamps: any[] = [], foes: any[] = [], ents: any[] = [], plugs: any[] = [];
  let Z = 0;
  const each = (x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => void) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) f(x, y); };
  const air = (x0: number, y0: number, x1: number, y1: number) => each(x0, y0, x1, y1, (x, y) => { g[y][x] = '.'; zone[y][x] = Z; });
  const rock = (x0: number, y0: number, x1: number, y1: number, c = '#') => each(x0, y0, x1, y1, (x, y) => { g[y][x] = c; zone[y][x] = Z; });
  const beam = (x: number, y: number, n: number) => each(x, y, x + n - 1, y, (i, j) => { g[j][i] = '='; zone[j][i] = Z; });
  const spikes = (x0: number, x1: number, y: number) => each(x0, y, x1, y, (x, j) => { g[j][x] = '^'; });
  const P = (t: string, x: number, y: number, o = {}) => props.push({ t, x, y, z: Z, ...o });          // scenery, no rule
  const E = (t: string, x: number, y: number, o = {}) => ents.push({ t, x, y, z: Z, ...o });           // has a rule
  const F = (k: string, x: number, y: number, o = {}) => foes.push({ k, x, y, z: Z, ...o });
  const L = (x: number, y: number, kind: string, r: number, o = {}) => lamps.push({ x, y, kind, r, z: Z, ...o });   // r in tiles; every lamp has a body
  /** a vaulted ceiling over columns x0..x1: springs at the top of row y, h tiles high, k = how pointed (0 round, .6 a lancet). Every tile the curve touches is air; the painter (gfx/things.ts vault) lays the stone between curve and tiles */
  const vault = (x0: number, x1: number, y: number, h: number, k = 0) => {
    const a = (x1 - x0 + 1) / 2, cx = x0 + a;
    for (let x = x0; x <= x1; x++) { const q = x <= cx && x + 1 >= cx ? 0 : Math.min(Math.abs(x - cx), Math.abs(x + 1 - cx)) / a; air(x, y - Math.ceil(h * Math.sqrt(((1 + k) ** 2 - (q + k) ** 2) / (1 + 2 * k)) - 0.01), x, y - 1); }
    P('vault', cx - 0.5, y - 1, { n: a, h, v: k });
  };
  const plug = (id: string, x0: number, y0: number, x1: number, y1: number, flag: string) => { rock(x0, y0, x1, y1); plugs.push({ id, x0, y0, x1, y1, flag }); };

  /* Every room has its own outline, cut into the rock: a hero jumps 3.4 tiles, so a way he must take rises 3 at most, and a ledge he lands on is 3 wide or more.
     Never move in x: the three dash walls (flags dgn_w_31, _22, _102) and the belfry's coin bell (dgn_rung_49): old saves know them by it. */

  /* ── the hole the bell made, top to bottom (the spine). Side stubs leave a clear drop, x 62..67 ── */
  Z = 1; air(60, 15, 69, 43); beam(60, 19, 2); beam(68, 21, 2);

  /* ── d0 THE SPIRE: only the top of the church stands out of the ground ── */
  Z = 0; each(52, 2, 77, 14, (x, y) => { g[y][x] = '.'; zone[y][x] = 0; });
  rock(52, 2, 53, 9); rock(76, 4, 77, 9); rock(52, 0, 57, 1); rock(54, 2, 56, 2); rock(73, 3, 77, 3); beam(54, 8, 4); beam(72, 7, 4); beam(57, 4, 16);
  for (let x = 8; x < 128; x += 16) P('strata', x, 15); P('ruin', 41, 14, { n: 2 }); P('ruin', 85, 14, { n: 3 }); P('ruin', 111, 13, { n: 2, v: 1 });
  P('bellframe', 64, 4); P('rope', 64, 5, { len: 9 }); P('painting', 56, 12); E('keeper', 49, 14); E('bed', 18, 14); E('rope', 70, 14, { up: 0 });
  L(55, 12, 'candle', 8); L(74, 12, 'candle', 8); L(26, 11, 'lantern', 8); L(64, 2, 'moon', 24);
  /* the graveyard climbs a mound, the yew on top */
  rock(92, 14, 119, 14, 'g'); rock(96, 13, 109, 13, 'g'); rock(99, 12, 104, 12, 'g');
  for (const [x, y] of [[88, 14], [94, 13], [97, 12], [106, 12], [108, 12], [114, 13], [117, 13], [122, 14]]) P('grave', x, y, { v: x % 4 }); P('yew', 101, 11); P('yew', 36, 14);

  /* ── d1 THE BELFRY: a tower that widens floor by floor, the moon down its middle ── */
  Z = 1; air(56, 23, 73, 28); air(51, 29, 78, 34); air(46, 35, 81, 43);
  rock(46, 42, 51, 43); beam(46, 39, 5); beam(53, 36, 5); beam(51, 32, 4); beam(56, 28, 4); beam(73, 40, 4); beam(75, 37, 7); beam(74, 33, 5); beam(70, 28, 4);
  plug('P1', 60, 44, 69, 45, 'dgn_lift_3');
  air(82, 39, 85, 43); E('gate', 82, 40, { h: 4, id: 'g1' }); rock(82, 39, 82, 39); E('bell', 79, 41, { opens: 'g1', keep: true, size: 1 });
  E('bell', 49, 36, { size: 1, coins: 3 }); P('bellropes', 58, 24, { n: 2 }); P('wheel', 75, 31); P('rubble', 64, 43);
  L(48, 40, 'stand', 9, { c: 1 }); L(71, 41, 'stand', 9, { c: 2 }); L(80, 35, 'candle', 9); L(53, 34, 'candle', 9); L(64, 24, 'moon', 22);
  F('skull', 53, 30); F('skull', 75, 30); F('bones', 76, 43);

  /* ── d2 THE ORGAN LOFT: the vault steps up like the pipes do. A bell swaps which of them stand up ── */
  Z = 2; air(86, 33, 121, 45); air(90, 29, 117, 32); air(95, 25, 112, 28); air(99, 22, 108, 24);
  rock(86, 44, 89, 45); rock(115, 44, 116, 45); rock(121, 40, 121, 45); spikes(90, 114, 45); air(117, 44, 120, 53);
  for (const [x, set, hi] of [[91, 'A', 41], [96, 'B', 39], [101, 'A', 37], [106, 'B', 39], [111, 'A', 41]] as [number, string, number][]) E('pipe', x, 44, { w: 3, set, hi, lo: 44 });
  E('bell', 94, 36, { swap: true, size: 1 }); E('bell', 104, 33, { swap: true, size: 1 }); E('bell', 88, 40, { swap: true, size: 1 });
  beam(99, 30, 10); beam(90, 33, 3); beam(115, 33, 3); P('organ', 103, 29); E('heart', 104, 29, { n: 4 }); L(87, 42, 'stand', 8, { c: 3 }); L(116, 42, 'stand', 8, { c: 4 }); L(100, 27, 'candle', 9); L(107, 27, 'candle', 9); L(91, 31, 'candle', 7); L(116, 31, 'candle', 7);
  F('skull', 110, 32);

  /* ── d3 THE FALLEN NAVE: a low aisle, then the high nave with its floor fallen in. Ride the chandeliers, cut their chains ── */
  Z = 3; air(86, 58, 121, 68); rock(86, 57, 94, 60); vault(86, 92, 61, 3); vault(95, 121, 58, 8, 0.6); air(117, 46, 120, 50); beam(114, 56, 8); air(96, 69, 109, 69); spikes(96, 109, 69); beam(104, 54, 6);
  rock(113, 67, 121, 68);
  for (const [x, y, sw] of [[108, 61, 2], [101, 59, 2.5], [95, 62, 2]]) E('chandelier', x, y, { w: 4, sw, chain: y - 50 });
  P('pews', 90, 68); P('rose', 104, 57); P('column', 93.5, 68, { h: 8 }); P('column', 112, 66, { h: 11 }); P('altar', 117, 66);
  air(82, 64, 85, 68); E('bell', 88, 66, { opens: 'P1', keep: true, size: 2 }); E('rope', 83, 68, { up: 3 });
  L(120, 64, 'stand', 9, { c: 5 }); L(91, 66, 'stand', 9, { c: 6 }); L(104, 55, 'glass', 15); L(90, 61, 'lantern', 9); L(114, 62, 'candle', 9);
  F('bones', 114, 66); F('skull', 98, 63);

  /* ── the crossing under the belfry (row 2): the same tower, one floor on ── */
  Z = 4; air(60, 46, 69, 68); air(56, 49, 73, 52); air(51, 53, 78, 57); air(46, 58, 81, 68); plug('P2', 60, 69, 69, 73, 'dgn_lift_6');
  beam(56, 53, 5); beam(69, 56, 5); beam(56, 59, 5); beam(70, 62, 4); beam(57, 65, 4); beam(75, 65, 4);
  L(79, 66, 'stand', 9, { c: 7 }); L(53, 56, 'candle', 9); L(75, 55, 'candle', 8); P('rubble', 64, 68); F('bones', 71, 68);

  /* ── d4 THE SCRIPTORIUM: a stair of bookcases up into the tall reading room, the way out at its foot ── */
  air(36, 52, 50, 68); air(12, 48, 35, 68); vault(12, 35, 48, 6, 0.6); air(6, 57, 11, 68);
  rock(51, 66, 54, 68, 'b'); rock(46, 63, 50, 68, 'b'); rock(40, 60, 45, 68, 'b'); rock(31, 61, 34, 68, 'b'); rock(20, 55, 25, 68, 'b');
  beam(26, 61, 5); beam(28, 58, 3); beam(12, 61, 5); beam(14, 65, 5); beam(28, 49, 6); beam(12, 52, 5); beam(36, 65, 3); beam(35, 62, 2); E('crumb', 36, 57, { w: 3 }); E('crumb', 31, 54, { w: 3 }); E('crumb', 26, 52, { w: 3 });
  E('dashwall', 31, 65, { w: 4, h: 4, tile: 'b' }); air(31, 65, 34, 68); E('secret', 29, 68, { flag: 'dgn_book', heart: 2 });
  P('desk', 38, 68); P('desk', 17, 68); P('ladder', 47, 62, { h: 8 }); P('globe', 9, 61);
  L(48, 56, 'candle', 9); L(37, 67, 'stand', 8, { c: 8 }); L(29, 56, 'candle', 8); L(13, 66, 'stand', 8, { c: 9 }); L(23, 46, 'glass', 16); P('oculus', 23.5, 46); L(15, 49, 'candle', 8); L(33, 47, 'candle', 7); L(56, 61, 'candle', 7);
  F('cantor', 31, 48); F('skull', 38, 55); F('cantor', 14, 51);
  air(8, 69, 11, 79);

  /* ── d5 THE VESTRY: nobody hurts you here. A low sacristy, three steps, the apse where he sits ── */
  Z = 5; air(6, 82, 41, 92); rock(26, 82, 41, 83); vault(26, 41, 84, 9); rock(24, 82, 25, 83); air(8, 80, 11, 82); rock(21, 92, 41, 92); rock(24, 91, 41, 91); beam(8, 86, 5); air(42, 86, 47, 90);
  P('magetable', 34, 90); P('robes', 17, 92); P('robes', 20, 92); P('waxheap', 38, 90); P('niche', 34, 86); P('chest', 15, 92); E('bench', 13, 92); E('mage', 34, 90);
  L(34, 87, 'wax', 13); L(30, 88, 'candle', 5); L(38, 88, 'candle', 5); L(12, 84, 'candle', 8); L(20, 87, 'candle', 6); L(45, 82, 'lantern', 7);

  /* ── d6 THE CISTERN: vaults on drowned piers, three waterlines. The last one pulls the plug ── */
  Z = 6; air(45, 76, 48, 90); air(49, 74, 121, 92); rock(49, 81, 54, 92); rock(78, 74, 80, 88); rock(55, 90, 57, 92);
  rock(49, 74, 51, 75); rock(52, 74, 54, 74); rock(72, 74, 74, 74); rock(75, 74, 77, 76); rock(81, 74, 83, 76); rock(84, 74, 86, 74); rock(97, 74, 105, 74); rock(99, 75, 103, 76); rock(100, 77, 102, 78); rock(113, 74, 115, 74); rock(116, 74, 121, 76);
  beam(57, 80, 4); beam(72, 81, 6); beam(83, 80, 5); beam(94, 85, 6); beam(104, 80, 6); beam(110, 85, 5); rock(116, 82, 121, 92); air(117, 82, 120, 99); rock(84, 89, 87, 92); rock(88, 91, 90, 92); rock(105, 88, 108, 92); rock(109, 91, 111, 92);
  E('water', 55, 82, { x0: 49, x1: 121, levels: [82, 86, 91], flag: 'dgn_drain' }); E('valve', 75, 80, { to: 1 }); E('valve', 97, 84, { to: 2 }); E('gate', 117, 82, { w: 4, id: 'g6', opens: 'dgn_drain' });
  E('heart', 101, 92, { n: 1, req: 'dgn_drain' }); E('raft', 88, 82, { w: 4 }); E('raft', 63, 82, { w: 4 }); E('rope', 71, 92, { up: 6 });
  for (const x of [57, 74, 90, 106]) P('cisternarch', x, 92, { h: 18 }); P('drips', 100, 74); P('drips', 60, 74);
  L(52, 79, 'stand', 9, { c: 10 }); L(76, 79, 'lantern', 9); L(97, 79, 'lantern', 9); L(114, 83, 'stand', 8, { c: 11 }); L(65, 76, 'moon', 15); L(91, 76, 'glass', 14); P('oculus', 91, 76); L(109, 76, 'glass', 14); P('oculus', 109, 76); L(58, 77, 'lantern', 9);
  F('skull', 87, 77); F('skull', 108, 77);

  /* ── d7 THE OSSUARY: a stepped tomb under three domes. Shades will not cross candle light ── */
  Z = 7; air(86, 104, 121, 116); vault(86, 94, 104, 4); vault(95, 107, 104, 8); vault(108, 116, 104, 4); air(117, 93, 120, 103);
  rock(108, 114, 110, 116); rock(103, 111, 107, 116); rock(95, 108, 102, 111); beam(88, 108, 5); air(82, 112, 85, 116);
  L(119, 115, 'stand', 8, { c: 12, lit: true }); L(105, 110, 'stand', 8, { c: 13 }); L(99, 107, 'stand', 8, { c: 14 }); L(90, 107, 'stand', 8, { c: 15 }); L(88, 115, 'stand', 8, { c: 16 }); L(101, 99, 'glass', 15); P('oculus', 101, 99); L(112, 107, 'candle', 7); L(97, 114, 'candle', 5);
  F('shade', 112, 110); F('shade', 101, 104); F('shade', 92, 113); E('mimic', 100, 116, { flag: 'dgn_mimic' }); P('bonepile', 101, 116); P('bonepile', 114, 116); P('bonepile', 87, 116); P('column', 95, 116, { h: 5 });

  /* ── the crossing under the cistern (row 4): through the grille you see what fell ── */
  Z = 8; air(60, 96, 69, 116); air(60, 99, 73, 103); air(60, 104, 77, 108); air(60, 109, 81, 116); plug('P3', 60, 93, 69, 95, 'dgn_lift_9'); plug('P4', 60, 117, 69, 119, 'dgn_lift_9'); beam(60, 113, 2); beam(68, 114, 4); beam(70, 111, 4); beam(70, 104, 4); beam(60, 106, 2);
  L(78, 114, 'stand', 8, { c: 17 }); L(74, 106, 'candle', 9); F('bones', 71, 116);

  /* ── d8 THE OUBLIETTE: a gatehouse, a hall of cages, the pit, one low cell. Every cage has a twin: one goes down, one goes up ── */
  air(50, 99, 59, 116); air(36, 98, 49, 116); air(24, 101, 35, 116); rock(35, 98, 36, 100); vault(24, 34, 101, 5, 0.6); air(6, 109, 21, 116); vault(6, 21, 109, 3); air(22, 113, 23, 116); rock(48, 98, 49, 110); rock(34, 107, 36, 116); rock(22, 96, 23, 112); air(27, 117, 33, 118); spikes(27, 33, 118); rock(24, 117, 26, 118);
  rock(54, 109, 59, 110); beam(50, 114, 3); beam(50, 111, 3); beam(44, 111, 4);
  E('cage', 41, 108, { w: 3, hi: 108, lo: 114, pair: 'a', up: true }); E('cage', 37, 114, { w: 3, hi: 108, lo: 114, pair: 'a' });
  E('cage', 31, 107, { w: 3, hi: 107, lo: 113, pair: 'b', up: true }); E('cage', 27, 113, { w: 3, hi: 107, lo: 113, pair: 'b' });
  E('dashwall', 22, 113, { w: 2, h: 4, tile: '#' }); P('cell', 56, 108); P('cell', 12, 109); beam(14, 112, 6); E('prisoner', 57, 108, { flag: 'dgn_cell' });
  L(53, 114, 'stand', 8, { c: 18 }); L(43, 101, 'lantern', 9); L(26, 100, 'lantern', 9); L(16, 114, 'stand', 8, { c: 19 }); L(55, 106, 'candle', 8); L(56, 113, 'candle', 7); L(8, 111, 'candle', 7); F('necro', 14, 116); F('bones', 45, 116); F('censer', 30, 97, { len: 7 });
  air(8, 117, 11, 124);

  /* ── d9 THE BELL: a stair down into one great dome. x 24..58 stays flat, the Sexton walks there (js/dungeon/sexton.ts ARENA) ── */
  Z = 9; air(6, 127, 19, 140); air(20, 130, 81, 140); rock(18, 127, 19, 129); vault(20, 51, 130, 9); vault(52, 77, 130, 8); air(8, 124, 11, 127); air(60, 120, 69, 124);
  rock(6, 134, 11, 140); rock(12, 136, 15, 140); rock(16, 138, 19, 140); beam(27, 134, 6); beam(36, 129, 7); beam(46, 134, 6);
  rock(58, 132, 71, 140, 'o'); beam(54, 136, 4); beam(73, 138, 4); beam(72, 135, 3); E('greatbell', 64, 131, { opens: ['P3', 'P4', 'g9'], flag: 'dgn_lift_9' }); E('sexton', 40, 140, { flag: 'dgn_sexton' });
  air(82, 136, 85, 140); rock(82, 136, 82, 136); E('gate', 82, 137, { h: 4, id: 'g9' }); E('rope', 79, 140, { up: 9 });
  L(17, 135, 'stand', 9, { c: 20 }); L(24, 128, 'lantern', 11); L(43, 126, 'lantern', 11); L(55, 129, 'lantern', 10); L(77, 131, 'lantern', 9); L(78, 138, 'stand', 9, { c: 21 }); L(64, 124, 'moon', 15); L(35, 125, 'glass', 16); P('oculus', 35.5, 125); L(9, 131, 'candle', 8);

  /* ── d10 THE NARTHEX: a low porch, the high nave, one door ── */
  Z = 10; air(84, 136, 113, 140); vault(84, 90, 136, 3); rock(91, 134, 91, 135); vault(92, 113, 135, 6, 0.6); air(92, 135, 113, 135); air(98, 122, 107, 126); air(102, 127, 103, 128); E('dashwall', 102, 127, { w: 2, h: 2, tile: '#' }); beam(99, 134, 8); E('secret', 105, 126, { flag: 'dgn_vault', heart: 3 }); L(99, 125, 'candle', 7);
  air(114, 138, 119, 140); air(116, 137, 119, 140); E('bonedoor', 114, 138); P('column', 91, 140, { h: 5 });
  L(93, 138, 'stand', 9, { c: 22 }); L(106, 138, 'stand', 9, { c: 23 }); L(118, 138, 'lantern', 5); P('altar', 102, 140); L(89, 137, 'candle', 9); L(108, 135, 'candle', 9); L(98, 135, 'candle', 9); L(102, 131, 'glass', 12); P('oculus', 102.5, 131);
  /* the crypt: untouched, js/polt owns it */
  Z = 11; air(122, 122, 157, 140);

  const ZONES: [string, string, number, number, number, number][] = [
    ['d0', 'the spire', 52, 0, 40, 23], ['d1', 'the belfry', 44, 24, 40, 23], ['d2', 'the organ loft', 84, 25, 40, 23], ['d3', 'the fallen nave', 84, 48, 40, 23],
    ['d4', 'the scriptorium', 20, 49, 40, 23], ['d5', 'the vestry', 4, 72, 40, 23], ['d6', 'the cistern', 82, 72, 40, 23], ['d7', 'the ossuary', 84, 96, 40, 23],
    ['d8', 'the oubliette', 20, 97, 40, 23], ['d9', 'the bell', 34, 121, 40, 23], ['d10', 'the narthex', 82, 121, 40, 23],
  ];
  const SPAWN: Record<string, number[]> = { d0: [46, 14], d1: [57, 43], d2: [87, 43], d3: [118, 55], d4: [57, 68], d5: [10, 92], d6: [52, 80], d7: [119, 116], d8: [57, 116], d9: [21, 140], d10: [86, 140] };

  /* ── the hut on the surface, west of the spire: roof, two walls, the west door, a high east window ── */
  const HUT = { x0: 16, x1: 32, roof: 9, wall0: 10, wall1: 14 };
  Z = 0;
  for (let x = HUT.x0 - 1; x <= HUT.x1 + 1; x++) g[HUT.roof][x] = 'g';
  for (let y = HUT.wall0; y <= HUT.wall1; y++) g[y][HUT.x0] = g[y][HUT.x1] = 'g';
  g[HUT.wall1 - 1][HUT.x0] = g[HUT.wall1][HUT.x0] = ' ';
  g[HUT.wall0][HUT.x1] = g[HUT.wall0 + 1][HUT.x1] = ' ';
  E('tdoor', 31, HUT.wall1); E('painting', 56, 12); E('leave', 1, SURF - 1); E('leave', 126, SURF - 1);

  /* what the camera keeps to, in tiles, inclusive. The first box that holds the hero wins; the hole (free) comes first, a passage belongs to the nearer box.
     view: what it shows, when that is not the box itself: the crypt turns up from the bone door on, so the picture stands still before the fight begins */
  const BOXES = [
    { id: 'hole', n: -1, x0: 60, y0: 15, x1: 69, y1: 123, free: true },
    { id: 'd0', n: 0, x0: 0, y0: 0, x1: 127, y1: 15 }, { id: 'd1', n: 1, x0: 46, y0: 23, x1: 81, y1: 43 }, { id: 'd2', n: 2, x0: 86, y0: 22, x1: 121, y1: 45 },
    { id: 'd3', n: 3, x0: 86, y0: 50, x1: 121, y1: 69 }, { id: 'd4', n: 4, x0: 6, y0: 42, x1: 59, y1: 68 }, { id: 'x1', n: 4, x0: 46, y0: 46, x1: 81, y1: 68 },
    { id: 'd5', n: 5, x0: 6, y0: 75, x1: 41, y1: 92 }, { id: 'd6', n: 6, x0: 49, y0: 74, x1: 121, y1: 92 }, { id: 'd7', n: 7, x0: 86, y0: 97, x1: 121, y1: 116 },
    { id: 'd8', n: 8, x0: 6, y0: 96, x1: 59, y1: 118 }, { id: 'x2', n: 8, x0: 60, y0: 96, x1: 81, y1: 116 }, { id: 'd9', n: 9, x0: 6, y0: 122, x1: 81, y1: 140 },
    { id: 'd10', n: 10, x0: 84, y0: 122, x1: 115, y1: 140, view: [84, 122, 119, 140] }, { id: 'crypt', n: 10, x0: 116, y0: 120, x1: 159, y1: 142, view: [120, 120, 159, 142] },
  ];

  /** the crypt and the shaft of the fight's end, carved from the two literals that stay in js/act4/dungeon.ts (scripts/polt/headless.mjs reads them there). Things: the bars, the plugs of the shaft's floor */
  function annex(CH: any, CLIMB: any): any[] {
    const out: any[] = []; let x, y, n;
    Z = 11;
    for (y = 2; y < CH.h - 2; y++) for (x = 2; x < CH.w - 2; x++) { g[CH.y + y][CH.x + x] = '.'; zone[CH.y + y][CH.x + x] = Z; }
    for (n = 0; n < CH.shelves.length; n++) for (x = 0; x < CH.shelves[n][2]; x++) g[CH.y + CH.shelves[n][1]][CH.x + CH.shelves[n][0] + x] = '=';
    /* the climb's shaft: up through the free rock and the room's two rows of ceiling; poltplug holds the ceiling shut until the fight breaks it */
    for (y = CLIMB.top; y < 2; y++) for (x = CLIMB.x; x < CLIMB.x + CLIMB.w; x++) { g[CH.y + y][CH.x + x] = '.'; zone[CH.y + y][CH.x + x] = Z; if (y >= 0) out.push({ t: 'poltplug', x: CH.x + x, y: CH.y + y, z: Z, solid: true }); }
    for (n = 0; n < CLIMB.ledges.length; n++) for (x = 0; x < CLIMB.ledges[n][2]; x++) g[CH.y + CLIMB.ledges[n][1]][CH.x + CLIMB.ledges[n][0] + x] = '=';
    /* the door wall and the corridor behind it: brick above a 2x3 gap, then four tiles to the crypt's mouth */
    for (y = 131; y <= 137; y++) for (x = CH.door.x; x < CH.door.x + CH.door.w; x++) g[y][x] = '#';
    for (y = 131; y <= 136; y++) for (x = CH.door.x + CH.door.w; x < CH.x; x++) g[y][x] = '#';
    for (y = 137; y <= 140; y++) for (x = CH.x; x < CH.x + 2; x++) { g[y][x] = '.'; zone[y][x] = Z; }
    for (y = 0; y < CH.door.h; y++) for (x = 0; x < CH.door.w; x++) out.push({ t: 'bossbar', x: CH.door.x + x, y: CH.door.y + y, z: 10, solid: true });
    out.push({ t: 'rematch', x: CH.x + 9, y: 140, z: Z });
    for (y = 137; y <= 140; y++) out.push({ t: 'poltbar', x: CH.x + 1, y, z: Z, solid: true });   /* the grille across the mouth: down while the fight runs */
    return out;
  }

  NEU.dgnMap = { W, H, SURF, g, zone, props, lamps, foes, ents, plugs, ZONES, SPAWN, HUT, BOXES, annex };
})();
