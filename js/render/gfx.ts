/* Pixi loads after discovery; scene painters opt in separately. */
import type { Container, Texture } from 'pixi.js';
import { attachPolt } from './polt';

(function () {
  const NEU: any = ((window as any).NEU = (window as any).NEU || {});
  const LIVE = new Set<string>([
    'bolt', 'bullet', 'cards', 'cart', 'cel', 'chair', 'craft', 'dark', 'deck',
    'draedon', 'elevator', 'engine', 'exo', 'finale', 'mage', 'note', 'photo',
    'plat', 'polt', 'quiz', 'rhythm', 's_beads', 'scal', 'snail', 's_shells',
    's_wind', 'x_spiral',
  ]);
  const choice = new URLSearchParams(window.location.search).get('gfx');
  function on(name: string): boolean { return choice === 'pixi' || (choice !== '2d' && LIVE.has(name)); }
  if (choice !== 'pixi' && (choice === '2d' || !LIVE.size)) return;

  import('pixi.js').then(async (pixi) => {
    const app = new pixi.Application();
    await app.init({ autoStart: false, backgroundAlpha: 0, antialias: true,
      preference: ['webgl'], failIfMajorPerformanceCaveat: false, resolution: 1 });
    const roots = new Map<string, Container>();
    const textures = new Map<string, { texture: Texture, bake: () => HTMLCanvasElement }>();
    const top = new pixi.Container();
    app.stage.addChild(top);
    let original: HTMLCanvasElement | null = null;
    const polt = attachPolt(pixi, app);
    const api = { pixi, renderer: app.renderer, on, root, top, texture, present, snapshot, release, polt, mounted: null as string | null };

    function root(name: string): Container {
      let child = roots.get(name);
      if (!child) {
        child = new pixi.Container();
        child.visible = false;
        roots.set(name, child);
        app.stage.addChildAt(child, app.stage.children.length - 1);
      }
      return child;
    }
    function texture(key: string, bake: () => HTMLCanvasElement): Texture {
      let entry = textures.get(key);
      if (!entry || entry.texture.destroyed) {
        entry = { texture: new pixi.Texture({ source: new pixi.CanvasSource({ resource: bake() }) }), bake };
        textures.set(key, entry);
      }
      return entry.texture;
    }
    function snapshot(): HTMLCanvasElement {
      return app.renderer.extract.canvas({ target: app.stage,
        frame: new pixi.Rectangle(0, 0, app.canvas.width, app.canvas.height) }) as HTMLCanvasElement;
    }
    function swapOut(copy: boolean): void {
      if (!original) return;
      try {
        if (copy) {
          app.render();
          const ctx = original.getContext('2d');
          if (ctx) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, original.width, original.height); ctx.drawImage(snapshot(), 0, 0); ctx.restore(); }
        }
      } finally {
        app.canvas.replaceWith(original);
        original = null;
        if (api.mounted) root(api.mounted).visible = false;
        api.mounted = null;
      }
    }
    function present(name: string, cv: HTMLCanvasElement): void {
      if (!name || !cv || !NEU.kernel || name !== NEU.kernel.current()) return;
      if (api.mounted && (api.mounted !== name || original !== cv)) swapOut(true);
      if (!on(name)) return;
      if (!original) {
        if (!cv.parentNode) return;
        for (const attr of Array.from(app.canvas.attributes)) app.canvas.removeAttribute(attr.name);
        for (const attr of Array.from(cv.attributes)) app.canvas.setAttribute(attr.name, attr.value);
        cv.replaceWith(app.canvas);
        original = cv;
        api.mounted = name;
        root(name).visible = true;
      }
      /* the attribute copy above already set canvas.width, so compare the renderer's own size */
      if (app.renderer.width !== cv.width || app.renderer.height !== cv.height) app.renderer.resize(cv.width, cv.height);
      app.canvas.style.cssText = cv.style.cssText;
      const transform = cv.getContext('2d')?.getTransform();
      if (transform) root(name).setFromMatrix(new pixi.Matrix(transform.a, transform.b, transform.c, transform.d, transform.e, transform.f));
      app.render();
    }
    function release(name: string): void {
      const matches = (key: string) => key === name || key.startsWith(name + '/');
      if (api.mounted && matches(api.mounted)) swapOut(true);
      for (const [key, child] of roots) if (matches(key)) { child.destroy({ children: true }); roots.delete(key); }
      for (const [key, entry] of textures) if (matches(key)) { entry.texture.destroy(true); textures.delete(key); }
      if (matches('polt')) polt.release();
    }
    app.canvas.addEventListener('webglcontextlost', () => {
      swapOut(false);
      polt.release();
      delete NEU.gfx;
      app.destroy();
    });
    NEU.gfx = api;
  }).catch(() => { delete NEU.gfx; });
})();
