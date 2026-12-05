/* core/rand.js — seeded RNG for gameplay randomness.
   The xorshift32 implementation used to live privately in
   act4/scal-attacks.js; it is the only seeded stream in the game, so
   every module that needs reproducible randomness routes through here.
   Cosmetic randomness (star shimmer, etc.) stays on Math.random. */
(function (NEU: any) {
  'use strict';
  var current: () => number = Math.random;
  function seeded(s: number): () => number {
    var x = (s >>> 0) || 1;
    return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  }
  function rng(): number { return current(); }
  function setRng(fn?: () => number): void { current = fn || Math.random; }
  function rnd(a: number, b: number): number { return a + current() * (b - a); }
  function shuffle<T>(a: T[]): T[] {
    for (var i = a.length - 1; i > 0; i--) { var j = (current() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  NEU.rand = { seeded: seeded, rng: rng, setRng: setRng, rnd: rnd, shuffle: shuffle };
})(window.NEU = window.NEU || {});
