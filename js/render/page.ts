/* Scene-free renderer for the page canvases. */
import { WebGLRenderer, Container, Sprite, Texture, Graphics, CanvasSource, TextureStyle } from 'pixi.js';

(async function () {
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const NEU = window.NEU = window.NEU || {};
  let renderer!: WebGLRenderer;
  try {
    /* first try refuses software GL; the retry accepts it */
    for (const caveat of [true, false]) {
      try {
        renderer = new WebGLRenderer();
        await renderer.init({ multiView: true, resolution: 1, backgroundAlpha: 0,
          antialias: false, roundPixels: true, failIfMajorPerformanceCaveat: caveat });
        break;
      } catch (e) {
        try { renderer.destroy(); } catch (_) { /* half-built */ }
        if (!caveat) throw e;
      }
    }
    let contextLost = false;
    const canvas0 = renderer.canvas as HTMLCanvasElement;
    canvas0.addEventListener('webglcontextlost', () => { contextLost = true; });
    canvas0.addEventListener('webglcontextrestored', () => { contextLost = false; });
    const stages = new Map<string, Container>();
    for (const canvas of document.querySelectorAll<HTMLCanvasElement>('#sansParts, .keyfx')) {
      const context = canvas.getContext('2d');
      if (context) context.globalCompositeOperation = 'copy';
    }
    function stage(id: string): Container {
      let result = stages.get(id);
      if (!result) { result = new Container(); stages.set(id, result); }
      return result;
    }
    const targets = new Map<string, Texture>();
    function render(id: string): void {
      const canvas = (document.getElementById(id) || document.querySelector(id.startsWith('.') || id.startsWith('#') ? id : '.' + id)) as HTMLCanvasElement | null;
      if (!canvas || contextLost || renderer.gl.isContextLost()) return;
      let target = targets.get(id);
      if (!target || target.destroyed || target.source.resource !== canvas) {
        target = new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'nearest' }) });
        targets.set(id, target);
      } else if (target.source.pixelWidth !== canvas.width || target.source.pixelHeight !== canvas.height) {
        target.source.resize(canvas.width, canvas.height);
      }
      renderer.render({ container: stage(id), target });
    }
    NEU.pageGfx = { pixi: { WebGLRenderer, Container, Sprite, Texture, Graphics, CanvasSource }, renderer, stage, render };
  } catch (_) {
    delete NEU.pageGfx;
  }
})();
