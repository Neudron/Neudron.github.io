/* The remake lab's list: what ships today against what you could have. */
(function () {
  'use strict';
  var LIST: any = [
    { id: 'cart', name: 'The mine ride', dev: 'tp cart', now: 'Cart, cart, gap, every three seconds, for 75 seconds.', then: 'Five stretches that speed up: switch, jump, duck, pick a fork, shake off what is behind you.' },
    { id: 'shaft', name: 'The exo shaft', dev: 'tp x1_spiral', now: 'Press W eight times.', then: 'A real climb past a turning eye. Stay in the shadows it casts.' },
    { id: 'exo', name: 'The Exo Mechs', dev: 'reset exo', now: 'Nineteen attacks on one beat, and most of them cannot hurt you.', then: 'A train to slip through, four cannons to break, and orange and green fire.' },
    { id: 'fair', name: 'The village games', dev: 'tp s9_beads', now: 'Z three times. The middle shell. Hold D.', then: 'A song to string, a cheat to catch, a kite to fly.' },
    { id: 'dunes', name: 'The walk to the village', dev: 'tp s0_sand', now: 'A straight empty lane, about a minute of holding D.', then: 'Five basins of sliding sand where the landmarks are what stops you.' },
    { id: 'storm', name: 'The storm and the machines', dev: 'tp h2_machine', now: 'A big empty hall and six punches.', then: 'Push iron rods, ring the bell, and lead the lightning to three dead machines.' },
    { id: 'backstage', name: 'The prize rooms', dev: 'tp g_hall', now: 'Nine rooms with one line of text each.', then: 'Nine five-second games behind nine curtains, faster and faster.' },
    { id: 'roofs', name: 'The city side rooms', dev: 'tp wex_lantern_arcade', now: '25 copies of the same crossing.', then: 'One rooftop world. Your planks become the bridges.' },
    { id: 'brambles', name: 'The forest side rooms', dev: 'tp wex_woods_08', now: '25 copies of the same crossing.', then: 'One dark wood. Thorns pull back from the lantern you carry.' },
    { id: 'dungeon', name: 'Two dungeon rooms', dev: 'tp d5', now: 'One empty box and one row of stubs.', then: 'A drowned library to climb, and a firing line whose cover breaks.' }
  ];
  var out = '', i, r;
  function fig(src, href, label, cap) {
    return '<figure><img src="/js/remake/shots/' + src + '.png" alt="" loading="lazy"><figcaption>' + cap + '</figcaption><a href="' + href + '">' + label + '</a></figure>';
  }
  for (i = 0; i < LIST.length; i++) {
    r = LIST[i];
    out += '<article id="' + r.id + '"><header><h2>' + r.name + '</h2></header>' +
      fig(r.id + '-now', '/?dev=' + encodeURIComponent(r.dev), 'Play the current one', r.now) +
      fig(r.id + '-new', '/?remake=' + r.id, 'Play the remake', r.then) + '</article>';
  }
  document.getElementById('list').innerHTML = out;
})();
