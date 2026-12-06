/* Pixi v8 renderer. Built to its own chunk (build.mjs); the game chunk loads it
   after discovery, so the shell and the normal visit never fetch Pixi.
   NEU.gfx is set only once init resolves: present() is absent before that and
   after a failed init, and the caller keeps its own paint. */
(function () {
  const NEU: any = ((window as any).NEU = (window as any).NEU || {});
  let app: any = null;

  function present() { app.render(); }

  import('pixi.js').then(async (PIXI: any) => {
    const a = new PIXI.Application();
    /* array = exact list: a string would append Pixi's own 2D canvas rasteriser */
    await a.init({
      autoStart: false, backgroundAlpha: 0, antialias: true,
      preference: ['webgl', 'webgpu'], failIfMajorPerformanceCaveat: true
    });
    app = a;
    NEU.gfx = { present };
  }).catch(() => { app = null; });
})();
