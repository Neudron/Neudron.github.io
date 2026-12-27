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
  const plug = (id: string, x0: number, y0: number, x1: number, y1: number, flag: string) => { rock(x0, y0, x1, y1); plugs.push({ id, x0, y0, x1, y1, flag }); };

  /* ── the hole the bell made, top to bottom (the spine). Side stubs every 4 rows leave a clear drop, x 62..67 ── */
  Z = 1; air(60, 15, 69, 43);
  for (const [i, y] of [19, 23, 27, 31, 35, 39].entries()) beam(i & 1 ? 68 : 60, y, 2);

  /* ── d0 THE SPIRE: only the top of the church stands out of the ground ── */
  Z = 0; each(52, 2, 77, 14, (x, y) => { g[y][x] = '.'; zone[y][x] = 0; });
  rock(52, 2, 53, 10); rock(76, 4, 77, 10); rock(52, 0, 57, 1); rock(54, 2, 56, 2); rock(73, 3, 77, 3); beam(54, 8, 4); beam(72, 7, 4); beam(57, 4, 16);
  P('bellframe', 64, 4); P('rope', 64, 5, { len: 9 }); P('painting', 56, 12); E('keeper', 49, 14); E('bed', 18, 14); E('rope', 70, 14, { up: 0 });
  L(55, 12, 'candle', 7); L(74, 12, 'candle', 7); L(26, 11, 'lantern', 8); L(64, 2, 'moon', 22);
  for (const x of [86, 91, 95, 102, 106, 113, 118]) P('grave', x, 14, { v: x % 4 }); P('gate', 122, 14); P('yew', 108, 14); P('yew', 40, 14);

  /* ── d1 THE BELFRY ── */
  Z = 1; air(46, 27, 81, 43); each(60, 27, 69, 43, (x, y) => { if (g[y][x] !== '=') g[y][x] = '.'; });
  beam(48, 39, 6); beam(54, 35, 4); beam(46, 31, 6); beam(72, 37, 5); beam(77, 33, 5); beam(72, 30, 4); beam(60, 31, 2); beam(68, 35, 2);
  plug('P1', 60, 44, 69, 45, 'dgn_lift_3');
  air(82, 40, 85, 43); E('gate', 82, 40, { h: 4, id: 'g1' }); E('bell', 79, 41, { opens: 'g1', keep: true, size: 1 });
  E('bell', 49, 34, { size: 1, coins: 3 }); P('bellropes', 52, 28, { n: 3 }); P('wheel', 76, 30); P('rubble', 64, 43);
  L(50, 41, 'stand', 9, { c: 1 }); L(74, 41, 'stand', 9, { c: 2 }); L(80, 31, 'candle', 6);
  F('skull', 56, 32); F('skull', 74, 34); F('bones', 74, 43);

  /* ── d2 THE ORGAN LOFT: a bell swaps which pipes stand up ── */
  Z = 2; air(86, 27, 121, 45); rock(86, 44, 89, 45); rock(115, 44, 116, 45); rock(121, 40, 121, 45); spikes(90, 114, 45); air(117, 44, 120, 53);
  for (const [x, set, hi] of [[91, 'A', 40], [96, 'B', 38], [101, 'A', 36], [106, 'B', 38], [111, 'A', 40]] as [number, string, number][]) E('pipe', x, 44, { w: 3, set, hi, lo: 44 });
  E('bell', 94, 36, { swap: true, size: 1 }); E('bell', 104, 33, { swap: true, size: 1 }); E('bell', 88, 40, { swap: true, size: 1 });
  beam(97, 30, 9); P('organ', 103, 29); E('heart', 104, 29, { n: 4 }); L(87, 42, 'stand', 8, { c: 3 }); L(116, 42, 'stand', 8, { c: 4 }); L(103, 31, 'candle', 9); L(94, 29, 'candle', 5); L(112, 29, 'candle', 5);
  F('skull', 109, 33);

  /* ── d3 THE FALLEN NAVE: ride the chandeliers, cut their chains ── */
  Z = 3; air(86, 50, 121, 68); air(117, 46, 120, 50); beam(114, 54, 8); spikes(95, 110, 68); beam(98, 53, 6); rock(86, 62, 87, 64);
  for (const [x, y, sw] of [[107, 59, 2.5], [100, 57, 2.5], [93, 60, 2]]) E('chandelier', x, y, { w: 4, sw, chain: y - 50 });
  P('pews', 112, 68); P('rose', 104, 57); P('column', 90, 68, { h: 18 }); P('column', 112, 68, { h: 18 }); P('altar', 119, 68);
  air(82, 65, 85, 68); E('bell', 88, 66, { opens: 'P1', keep: true, size: 2 }); E('rope', 83, 68, { up: 3 });
  L(119, 66, 'stand', 9, { c: 5 }); L(91, 66, 'stand', 9, { c: 6 }); L(104, 55, 'glass', 12);
  F('bones', 114, 68); F('skull', 97, 62);

  /* ── the crossing under the belfry (row 2): you see the hole again ── */
  Z = 4; air(70, 58, 81, 68); air(60, 46, 69, 68); air(46, 56, 59, 68); plug('P2', 60, 69, 69, 73, 'dgn_lift_6');
  beam(60, 65, 3); beam(67, 65, 3); beam(60, 61, 2); beam(68, 57, 2); beam(60, 53, 2); beam(68, 49, 2);
  L(77, 66, 'stand', 9, { c: 7 }); P('rubble', 64, 68); F('bones', 74, 68);

  /* ── d4 THE SCRIPTORIUM: the shelves are the walls you climb ── */
  air(6, 51, 59, 68); rock(50, 61, 53, 68, 'b'); rock(41, 56, 45, 68, 'b'); rock(31, 62, 34, 68, 'b'); rock(20, 55, 25, 68, 'b');
  beam(46, 60, 4); beam(35, 59, 6); beam(26, 61, 5); beam(12, 62, 5); E('crumb', 36, 54, { w: 4 }); E('crumb', 28, 56, { w: 3 });
  E('dashwall', 31, 65, { w: 4, h: 4, tile: 'b' }); air(31, 65, 34, 68); E('secret', 29, 68, { flag: 'dgn_book', heart: 2 });
  P('desk', 38, 68); P('desk', 15, 68); P('ladder', 47, 68, { h: 8 }); P('globe', 9, 61);
  L(48, 58, 'candle', 7); L(38, 66, 'stand', 8, { c: 8 }); L(28, 59, 'candle', 7); L(14, 66, 'stand', 8, { c: 9 }); L(22, 53, 'candle', 6);
  F('cantor', 43, 55); F('skull', 37, 62); F('cantor', 22, 54);
  air(8, 69, 11, 79);

  /* ── d5 THE VESTRY: nobody hurts you here. he sits where the light is ── */
  Z = 5; air(6, 80, 41, 91); rock(27, 91, 41, 91); beam(8, 85, 4); air(42, 87, 47, 90);
  P('magetable', 34, 90); P('robes', 20, 91); P('robes', 23, 91); P('waxheap', 38, 90); P('niche', 34, 86); P('chest', 15, 91); E('bench', 13, 91); E('mage', 34, 90);
  L(34, 87, 'wax', 13); L(30, 88, 'candle', 5); L(38, 88, 'candle', 5); L(12, 83, 'candle', 6);

  /* ── d6 THE CISTERN: three waterlines. the last one pulls the plug ── */
  Z = 6; air(45, 76, 48, 90); air(49, 74, 121, 92); rock(49, 81, 54, 92); rock(78, 74, 80, 88); rock(55, 90, 57, 92);
  beam(58, 80, 4); beam(72, 81, 6); beam(84, 80, 5); beam(94, 85, 6); beam(104, 80, 6); beam(111, 85, 5); rock(116, 82, 121, 92); air(117, 82, 120, 99); rock(108, 90, 111, 92);
  E('water', 55, 82, { x0: 49, x1: 121, levels: [82, 86, 91], flag: 'dgn_drain' }); E('valve', 75, 80, { to: 1 }); E('valve', 97, 84, { to: 2 }); E('gate', 117, 82, { w: 4, id: 'g6', opens: 'dgn_drain' });
  E('heart', 101, 92, { n: 1, req: 'dgn_drain' }); E('raft', 87, 82, { w: 4 }); E('raft', 63, 82, { w: 4 }); E('rope', 71, 92, { up: 6 });
  for (const x of [57, 74, 90, 106]) P('cisternarch', x, 92, { h: 18 }); P('drips', 100, 74); P('drips', 60, 74);
  L(52, 79, 'stand', 9, { c: 10 }); L(76, 79, 'lantern', 7); L(97, 83, 'lantern', 7); L(114, 83, 'stand', 8, { c: 11 }); L(65, 76, 'moon', 15); L(100, 76, 'glass', 12);
  F('skull', 88, 77); F('skull', 107, 77);

  /* ── d7 THE OSSUARY: shades will not cross candle light ── */
  Z = 7; air(86, 99, 121, 116); air(117, 93, 120, 99); rock(107, 112, 112, 116); rock(97, 108, 102, 116); beam(89, 107, 5); air(82, 113, 85, 116); rock(86, 99, 90, 101); rock(103, 99, 106, 101);
  L(119, 115, 'stand', 8, { c: 12, lit: true }); L(110, 111, 'stand', 8, { c: 13 }); L(100, 107, 'stand', 8, { c: 14 }); L(91, 106, 'stand', 8, { c: 15 }); L(88, 115, 'stand', 8, { c: 16 });
  F('shade', 114, 113); F('shade', 105, 113); F('shade', 105, 105); F('shade', 94, 113); E('mimic', 94, 116, { flag: 'dgn_mimic' }); P('bonepile', 104, 116); P('bonepile', 115, 116); P('bonepile', 93, 116);

  /* ── the crossing under the cistern (row 4): through the grille you see what fell ── */
  Z = 8; air(60, 96, 69, 116); air(70, 104, 81, 116); plug('P3', 60, 93, 69, 95, 'dgn_lift_9'); plug('P4', 60, 117, 69, 119, 'dgn_lift_9'); beam(60, 113, 2); beam(68, 113, 2); beam(60, 108, 2); beam(68, 103, 2); beam(60, 99, 2);
  L(78, 114, 'stand', 8, { c: 17 }); F('bones', 75, 116);

  /* ── d8 THE OUBLIETTE: every cage has a twin. one goes down, one goes up ── */
  air(6, 99, 59, 116); rock(48, 99, 49, 112); rock(35, 104, 36, 116); rock(22, 99, 23, 112); spikes(26, 32, 116); rock(33, 113, 34, 116); rock(24, 116, 25, 116);
  E('cage', 43, 111, { w: 3, hi: 105, lo: 113, pair: 'a' }); E('cage', 38, 105, { w: 3, hi: 105, lo: 113, pair: 'a', up: true });
  E('cage', 31, 105, { w: 3, hi: 105, lo: 111, pair: 'b', up: true }); E('cage', 27, 111, { w: 3, hi: 105, lo: 111, pair: 'b' });
  E('dashwall', 22, 113, { w: 2, h: 4, tile: '#' }); beam(50, 106, 4); beam(56, 102, 4); P('cell', 53, 105); P('cell', 12, 105); beam(10, 106, 6); E('prisoner', 57, 101, { flag: 'dgn_cell' });
  L(55, 114, 'stand', 8, { c: 18 }); L(41, 101, 'lantern', 7); L(29, 101, 'lantern', 7); L(15, 114, 'stand', 8, { c: 19 }); F('necro', 40, 116); F('bones', 50, 116); F('censer', 29, 100, { len: 7 });
  air(8, 117, 11, 124);

  /* ── d9 THE BELL: it is still warm ── */
  Z = 9; air(6, 124, 81, 140); air(60, 120, 69, 124); beam(8, 129, 5); beam(14, 134, 5); beam(27, 134, 6); beam(36, 129, 7); beam(46, 134, 6);
  rock(58, 132, 71, 140, 'o'); beam(54, 136, 4); beam(72, 136, 4); E('greatbell', 64, 131, { opens: ['P3', 'P4', 'g9'], flag: 'dgn_lift_9' }); E('sexton', 40, 140, { flag: 'dgn_sexton' });
  air(82, 137, 85, 140); E('gate', 82, 137, { h: 4, id: 'g9' }); E('rope', 79, 140, { up: 9 });
  L(14, 138, 'stand', 9, { c: 20 }); L(30, 131, 'lantern', 7); L(49, 131, 'lantern', 7); L(76, 138, 'stand', 9, { c: 21 }); L(64, 124, 'moon', 15);

  /* ── d10 THE NARTHEX: quiet, wide, one door ── */
  Z = 10; air(84, 129, 113, 140); air(84, 137, 86, 140); air(98, 122, 107, 126); air(102, 127, 103, 128); E('dashwall', 102, 127, { w: 2, h: 2, tile: '#' }); beam(100, 133, 7); E('secret', 105, 126, { flag: 'dgn_vault', heart: 3 }); L(99, 125, 'candle', 5);
  air(114, 138, 119, 140); air(116, 137, 119, 140); E('bonedoor', 114, 138); for (const x of [88, 97, 110]) P('column', x, 140, { h: 12 });
  L(92, 138, 'stand', 9, { c: 22 }); L(107, 138, 'stand', 9, { c: 23 }); L(118, 138, 'lantern', 5); P('saint', 102, 140); 
  /* the crypt: untouched, js/polt owns it */
  Z = 11; air(122, 122, 157, 140);

  const ZONES: [string, string, number, number, number, number][] = [
    ['d0', 'the spire', 52, 0, 40, 23], ['d1', 'the belfry', 44, 24, 40, 23], ['d2', 'the organ loft', 84, 25, 40, 23], ['d3', 'the fallen nave', 84, 48, 40, 23],
    ['d4', 'the scriptorium', 20, 49, 40, 23], ['d5', 'the vestry', 4, 72, 40, 23], ['d6', 'the cistern', 82, 72, 40, 23], ['d7', 'the ossuary', 84, 96, 40, 23],
    ['d8', 'the oubliette', 20, 97, 40, 23], ['d9', 'the bell', 34, 121, 40, 23], ['d10', 'the narthex', 82, 121, 40, 23],
  ];
  const SPAWN: Record<string, number[]> = { d0: [46, 14], d1: [57, 43], d2: [87, 43], d3: [118, 53], d4: [57, 68], d5: [10, 91], d6: [52, 80], d7: [119, 116], d8: [57, 116], d9: [10, 140], d10: [86, 140] };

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
    { id: 'd0', n: 0, x0: 0, y0: 0, x1: 127, y1: 15 }, { id: 'd1', n: 1, x0: 46, y0: 27, x1: 81, y1: 43 }, { id: 'd2', n: 2, x0: 86, y0: 27, x1: 121, y1: 45 },
    { id: 'd3', n: 3, x0: 86, y0: 50, x1: 121, y1: 68 }, { id: 'd4', n: 4, x0: 6, y0: 51, x1: 59, y1: 68 }, { id: 'x1', n: 4, x0: 46, y0: 46, x1: 81, y1: 68 },
    { id: 'd5', n: 5, x0: 6, y0: 80, x1: 41, y1: 91 }, { id: 'd6', n: 6, x0: 49, y0: 74, x1: 121, y1: 92 }, { id: 'd7', n: 7, x0: 86, y0: 99, x1: 121, y1: 116 },
    { id: 'd8', n: 8, x0: 6, y0: 99, x1: 59, y1: 116 }, { id: 'x2', n: 8, x0: 60, y0: 96, x1: 81, y1: 116 }, { id: 'd9', n: 9, x0: 6, y0: 124, x1: 81, y1: 140 },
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
