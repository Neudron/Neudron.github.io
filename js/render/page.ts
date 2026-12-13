/* Scene-free renderer for the page canvases. */
import { WebGLRenderer, Container, Sprite, Texture, Graphics, CanvasSource, TextureStyle } from 'pixi.js';

(async function () {
  /* ?renderer=2d: capture-only (P1-34, non-shipping). No WebGL page effects. */
  if (new URLSearchParams(location.search).get('renderer') === '2d') { (window.NEU as any).gfxCapture2d = true; return; }
  TextureStyle.defaultOptions.scaleMode = 'nearest';
  const NEU = window.NEU = window.NEU || {};
  let renderer!: WebGLRenderer;
  try {
    /* A failed caveat:true init poisons later context creation on software
       GL, so probe the renderer first and only refuse the caveat on hardware. */
    let software = false;
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const rend = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
        software = /swiftshader|llvmpipe|software rasterizer/i.test(rend);
      }
    } catch (_) { /* probe failed: fall through to the two-try loop */ }
    /* first try refuses software GL; the retry accepts it (skipped when the probe already knows) */
    for (const caveat of (software ? [false] : [true, false])) {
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
      /* Pixi clears its FBO, but the copy-back draws onto this 2D canvas with
         whatever composite its context currently has — a canvas resize in
         keyFx resets that to source-over, so old rings composite over new
         ones and never erase. Clear explicitly, then restore the context. */
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) { ctx2d.save(); ctx2d.globalCompositeOperation = 'source-over'; ctx2d.clearRect(0, 0, canvas.width, canvas.height); ctx2d.restore(); }
      renderer.render({ container: stage(id), target });
    }
    NEU.pageGfx = { pixi: { WebGLRenderer, Container, Sprite, Texture, Graphics, CanvasSource }, renderer, stage, render };
  } catch (_) {
    delete NEU.pageGfx;
    (NEU as any).webglFail = true;
    try { window.dispatchEvent(new CustomEvent('neu-webgl-fail')); } catch (_e) { /* older engines */ }
  }
})();
