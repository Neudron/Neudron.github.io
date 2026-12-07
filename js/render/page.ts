/* Scene-free renderer for the page canvases. */
import { WebGLRenderer, Container, Sprite, Texture, Graphics, CanvasSource } from 'pixi.js';

(async function () {
  const NEU = window.NEU = window.NEU || {};
  const renderer = new WebGLRenderer();
  try {
    await renderer.init({ multiView: true, resolution: 1, backgroundAlpha: 0,
      failIfMajorPerformanceCaveat: false });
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
      if (!canvas || renderer.gl.isContextLost()) return;
      let target = targets.get(id);
      if (!target || target.destroyed || target.source.resource !== canvas) {
        target = new Texture({ source: new CanvasSource({ resource: canvas }) });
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
