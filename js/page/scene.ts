/* ═══════════════════════════════════════════════════════════════════
   neu — the glass.

   One transmissive mesh. Exactly one, and that is a hard rule: every
   mesh with transmission > 0 forces a full extra render of the scene
   to compute its refracted background, so a second piece of glass
   costs a third of your frame rate.

   The mark is real letterforms — glyph outlines exported as SVG path
   data in Y-UP space. SVGLoader only parses numbers, so authoring the
   paths already in three's coordinate system sidesteps the usual
   mirror-flip; the common fix for that (scale(1,-1,1)) inverts the
   winding order and turns every face inside out.
   ═══════════════════════════════════════════════════════════════════ */

import type {} from 'three';

const lite = !!((navigator as any).connection && (navigator as any).connection.saveData);
/* ponytail: parked module. The await never resolves, so nothing below runs
   and three.js is never fetched; fireReady releases the boot screen now. */
const park = () => { window.NEU && window.NEU.fireReady && window.NEU.fireReady(); return new Promise(() => {}); };
if (lite) { document.documentElement.classList.add('is-lite'); await park(); }
/* fetched together (a static import did the same); a CDN that is down or
   blocked leaves the hero without its cube, quietly, as it always did */
let mods;
try {
  mods = await Promise.all([import('three'), import('three/addons/loaders/SVGLoader.js'),
    import('three/addons/geometries/RoundedBoxGeometry.js'), import('three/addons/environments/RoomEnvironment.js')]);
} catch (e) { await park(); }
const [THREE, { SVGLoader }, { RoundedBoxGeometry }, { RoomEnvironment }] = mods;

const PATHS = {"palatino": "M0.024 0.388 0.031 0.368 0.063 0.389C0.102 0.414 0.103 0.414 0.11 0.414C0.121 0.414 0.128 0.404 0.128 0.389C0.128 0.337 0.087 0.146 0.046 0.002L0.053 -0.009C0.078 -0.002 0.101 0.004 0.123 0.008C0.142 0.134 0.163 0.199 0.209 0.269C0.264 0.352 0.338 0.414 0.383 0.414C0.394 0.414 0.4 0.406 0.4 0.39C0.4 0.371 0.397 0.352 0.389 0.319L0.337 0.107C0.328 0.069 0.324 0.047 0.324 0.031C0.324 0.006 0.335 -0.009 0.354 -0.009C0.379 -0.009 0.418 0.014 0.514 0.085L0.504 0.103L0.478 0.086C0.448 0.066 0.427 0.056 0.417 0.056C0.41 0.056 0.404 0.065 0.404 0.076C0.404 0.082 0.405 0.091 0.406 0.096L0.472 0.372C0.479 0.402 0.483 0.428 0.483 0.446C0.483 0.469 0.472 0.482 0.452 0.482C0.41 0.482 0.341 0.444 0.282 0.389C0.244 0.354 0.216 0.32 0.164 0.247L0.202 0.408C0.206 0.427 0.208 0.438 0.208 0.449C0.208 0.471 0.2 0.482 0.185 0.482C0.164 0.482 0.126 0.461 0.052 0.408Z M0.884 0.111 0.86 0.094C0.807 0.056 0.759 0.036 0.723 0.036C0.675 0.036 0.647 0.073 0.647 0.134C0.647 0.16 0.649 0.185 0.655 0.214L0.737 0.234C0.754 0.238 0.781 0.248 0.806 0.259C0.89 0.296 0.93 0.342 0.93 0.404C0.93 0.451 0.897 0.482 0.846 0.482C0.781 0.482 0.67 0.413 0.631 0.349C0.601 0.299 0.571 0.181 0.571 0.113C0.571 0.036 0.614 -0.011 0.686 -0.011C0.744 -0.011 0.798 0.016 0.892 0.092ZM0.669 0.274C0.686 0.343 0.706 0.386 0.735 0.412C0.753 0.428 0.784 0.44 0.808 0.44C0.837 0.44 0.856 0.42 0.856 0.389C0.856 0.344 0.821 0.297 0.769 0.272C0.741 0.259 0.703 0.246 0.66 0.237Z M1.278 0.097C1.271 0.072 1.267 0.047 1.267 0.031C1.267 0.006 1.278 -0.009 1.297 -0.009C1.322 -0.009 1.361 0.013 1.457 0.085L1.447 0.103L1.421 0.086C1.396 0.07 1.372 0.059 1.36 0.059C1.352 0.059 1.347 0.066 1.347 0.076C1.347 0.084 1.348 0.094 1.352 0.11L1.353 0.116C1.376 0.227 1.407 0.357 1.437 0.473L1.43 0.482L1.362 0.465L1.352 0.414C1.337 0.336 1.312 0.268 1.281 0.221C1.221 0.129 1.145 0.059 1.104 0.059C1.095 0.059 1.091 0.068 1.091 0.085C1.091 0.1 1.092 0.111 1.098 0.137L1.155 0.408C1.158 0.424 1.16 0.438 1.16 0.451C1.16 0.471 1.152 0.482 1.138 0.482C1.117 0.482 1.079 0.461 1.005 0.408L0.977 0.388L0.984 0.368L1.016 0.389C1.044 0.407 1.055 0.412 1.064 0.412C1.074 0.412 1.081 0.403 1.081 0.392C1.081 0.387 1.08 0.379 1.079 0.374L1.016 0.077C1.014 0.067 1.012 0.045 1.012 0.03C1.012 0.007 1.027 -0.011 1.047 -0.011C1.111 -0.011 1.231 0.101 1.315 0.239Z"};

const NEU    = window.NEU || { fireReady() {}, heroT: 1 };
/* NEU.motion (motion.js) is the one source; it can change live. */
let reduce = NEU.motion ? NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
NEU.motion?.on((r) => { reduce = r; });
const canvas = document.getElementById('glassCanvas');
const stage  = document.getElementById('glassStage');

if (!canvas) NEU.fireReady();
else try { init(); } catch (err) {
  /* Anything past the renderer constructor (PMREM, SVG parse, extrude,
     a synchronous compileAsync throw) used to escape init() with
     fireReady never called: the boot card then held the page for the
     full 9s bail-out in main.js, over a blank stage. Same fallback as
     the no-WebGL path above, and release the boot at once. */
  if (stage) {
    stage.innerHTML = '<div class="nogl"><b>neu</b></div>';
    stage.style.opacity = '1';
  }
  NEU.fireReady();
}

function init() {

  /* ── renderer ─────────────────────────────────────────────────── */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: true, powerPreference: 'high-performance'
    });
  } catch (err) {
    // No WebGL. Set the mark in type instead and let the page carry on.
    // stays aria-hidden: the <h1> already carries "neu" for assistive tech
    if (stage) {
      stage.innerHTML = '<div class="nogl"><b>neu</b></div>';
      stage.style.opacity = '1';
    }
    NEU.fireReady();
    return;
  }

  renderer.debug.checkShaderErrors = location.search.indexOf('debug') !== -1;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearAlpha(0);

  /* Whether the picture can have changed since the last draw. Anything that
     alters what the camera sees sets it, and tick() draws the glass only
     when it is set or the pose has moved. Declared up here because paintEtch()
     and resize() set it during init, and a let used before its declaration
     throws. */
  let dirty = true;
  let lastRX = NaN, lastRY = NaN, lastPY = NaN, lastS = NaN;   // pose at the last draw

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 7.4);

  /* Radius of the sphere that contains the shell however it is turned.
     The box is 2.15 with 0.52 corner rounding, so the corner sphere sits
     at sqrt(3)*0.555 from the middle plus its own radius. Fitting to a
     sphere rather than to the box is the point: the box's silhouette
     changes as you drag it, a sphere's does not. */
  const FIT_RADIUS = 1.5;

  /* ── environment ──────────────────────────────────────────────────
     Transmission renders whatever is behind the object. With nothing
     behind it there is nothing to refract and the glass reads as grey
     plastic — this is the single most common reason it looks wrong.
     RoomEnvironment is generated in code, so no HDR download, and
     environmentIntensity dims the studio down to something funereal. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room  = new RoomEnvironment();
  scene.environmentIntensity = 0.35;

  /* cold rim light (pristine §2): the env alone left the black shell
     dissolving into the near-black hero; one dim blue key from back-left
     gives the silhouette an edge. Lighting claim unverified on real GPU. */
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.4);
  rim.position.set(-4, 2.5, -3);
  scene.add(rim);

  /* ── backdrop ─────────────────────────────────────────────────────
     The starfield, used as the thing the glass bends.

     stars.js already paints a full-viewport canvas sitting behind the
     page. Rather than duplicating that as a second gradient in here,
     the same canvas becomes the backdrop texture — so the glass
     refracts the actual stars, and the pixels visibly warp and split
     as you turn it. Everything outside the object's silhouette lines
     up with the DOM canvas behind, which is what makes the illusion
     hold: it reads as one continuous sky with a lens in front of it.

     NearestFilter on both ends, because smoothing pixel art defeats
     the entire point of pixel art. */
  const STARS = window.NEU && window.NEU.stars;
  const BACKDROP_Z = -7;

  let backdropTex = null;
  let backdrop = null;
  let starVersion = -1;
  const STAR_IDLE_MS = 8000;    // settled ceiling: no forced transmission render for twinkle alone
  let starUploadAt = -Infinity;
  let lastHeroT = 1;

  if (STARS && STARS.canvas) {
    backdropTex = new THREE.CanvasTexture(STARS.canvas);
    backdropTex.colorSpace = THREE.SRGBColorSpace;
    backdropTex.minFilter = THREE.NearestFilter;
    backdropTex.magFilter = THREE.NearestFilter;
    backdropTex.generateMipmaps = false;

    backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: backdropTex, depthWrite: false, toneMapped: false })
    );
    backdrop.position.z = BACKDROP_Z;
    backdrop.renderOrder = -1;
    /* Only the transmission pass sees it. Drawn in the main pass too it covered the whole
       page with a second, older sky, which showed as a ghost moon as soon as the sky moved. */
    backdrop.onBeforeRender = () => { backdrop.material.colorWrite = renderer.getRenderTarget() !== null; };
    scene.add(backdrop);
  }

  /* Scale the plane to exactly fill the frustum at its depth, so the
     texture maps 1:1 onto the viewport and matches the DOM canvas. */
  function fitBackdrop() {
    if (!backdrop) return;
    const dist = camera.position.z - BACKDROP_Z;
    const height = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
    backdrop.scale.set(height * camera.aspect, height, 1);
    /* the art grid overhangs the viewport by a few px on the right and below */
    backdropTex.repeat.set(STARS.fit.u, STARS.fit.v); backdropTex.offset.set(0, 1 - STARS.fit.v);
    backdropTex.dispose(); starVersion = -1;   /* its size changed: the old upload cannot be reused */
  }

  /* ── the etch ─────────────────────────────────────────────────────
     Real etched glass is rougher where it was blasted. roughnessMap
     multiplies material.roughness, so a bright mark on a dark field
     frosts the letters and leaves the rest of the surface near-mirror. */
  const ec = document.createElement('canvas');
  ec.width = ec.height = 1024;
  const ex = ec.getContext('2d');

  function paintEtch() {
    ex.fillStyle = '#0d0d0d';
    ex.fillRect(0, 0, 1024, 1024);
    ex.fillStyle = '#ffffff';
    ex.font = '700 160px "Determination Sans", "Determination Mono", "Pixelify Sans", monospace';
    ex.textAlign = 'center';
    ex.textBaseline = 'middle';
    ex.fillText('neu', 512, 512);
    if (etchTex) etchTex.needsUpdate = true;
    dirty = true;
  }

  let etchTex = null;
  paintEtch();
  etchTex = new THREE.CanvasTexture(ec);

  /* This canvas is painted at module time, before the webfont has
     arrived, so the first pass silently falls back to Georgia. Repaint
     once the real face is available or the etched mark never matches
     the headings. */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(paintEtch, () => {});
  }

  /* ── materials ────────────────────────────────────────────────── */
  const glass = new THREE.MeshPhysicalMaterial({
    transmission: 1,
    thickness: 1.8,
    ior: 1.62,
    roughness: 0.42,        // multiplied down by the etch map
    roughnessMap: etchTex,
    dispersion: 0.6,        // realistic range is [0,1]
    color: new THREE.Color(0.06, 0.06, 0.075),
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    opacity: 1,
    transparent: false
  });

  const markMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a10, roughness: 0.34, metalness: 0.1
  });

  /* ── geometry ─────────────────────────────────────────────────── */
  const root  = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  scene.add(root);

  const shell = new THREE.Mesh(
    new RoundedBoxGeometry(2.15, 2.15, 2.15, 8, 0.52),
    glass
  );
  root.add(shell);

  const doc = new SVGLoader().parse(
    `<svg xmlns="http://www.w3.org/2000/svg"><path d="${PATHS.palatino}"/></svg>`
  );
  let shapes = [];
  for (const p of doc.paths) shapes = shapes.concat(p.toShapes(true));

  const markGeo = new THREE.ExtrudeGeometry(shapes, {
    depth: 0.18,
    curveSegments: 6,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.009,
    bevelSegments: 3
  });
  markGeo.center();
  markGeo.computeBoundingBox();
  const w = markGeo.boundingBox.max.x - markGeo.boundingBox.min.x;
  markGeo.scale(1.18 / w, 1.18 / w, 1);

  inner.add(new THREE.Mesh(markGeo, markMat));

  /* ── the door, on the right face ──────────────────────────────────
     Added to `root` rather than `inner` so it turns with the shell and
     stays welded to the +X face. The half-extent of a 2.15 box is
     1.075, so 1.078 floats it a hair proud of the surface — inside
     that and it z-fights with the glass, much further out and it
     visibly detaches when you turn the cube edge-on.

     Sitting outside the shell also means a raycast reaches it without
     having to punch through a transmissive material, which is what
     makes the hit test cheap: it tests this group alone, not the
     scene. */
  const door = new THREE.Group();
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x14141c, roughness: 0.5, metalness: 0.4
  });
  door.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.05), doorMat));

  const holeMat = new THREE.MeshStandardMaterial({
    color: 0xc9a227, roughness: 0.35, metalness: 0.75, emissive: 0x241b06
  });
  const hole = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.10, 0.07), holeMat);
  hole.position.set(0.13, 0, 0.005);
  door.add(hole);

  door.position.set(1.078, 0, 0);
  door.rotation.y = Math.PI / 2;          // local +Z now points along world +X
  root.add(door);

  /* Only clickable when it is actually pointing at you. Without this
     you could open it through the back of the cube, and the whole
     point is that you have to turn the thing around to find it. */
  const _ray = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  const _dir = new THREE.Vector3(), _pos = new THREE.Vector3();

  function doorFacesCamera() {
    door.getWorldDirection(_dir);         // local +Z in world space = outward
    door.getWorldPosition(_pos);
    _pos.sub(camera.position).normalize();
    return _dir.dot(_pos) < -0.15;
  }
  function hitDoor(e) {
    if (!doorFacesCamera()) return false;
    const r = canvas.getBoundingClientRect();
    _ndc.x =  ((e.clientX - r.left) / r.width)  * 2 - 1;
    _ndc.y = -((e.clientY - r.top)  / r.height) * 2 + 1;
    _ray.setFromCamera(_ndc, camera);
    return _ray.intersectObject(door, true).length > 0;
  }
  NEU.doorGlow = function (on) {
    holeMat.emissive.setHex(on ? 0x6b5010 : 0x241b06);
    dirty = true;
  };

  /* Where the door is ON SCREEN, so sans.js can tell whether a thrown
     key actually hit it. Returns null when there is nothing to hit —
     the hero scrolled away, or the door is facing into the page — which
     means the throw has to be aimed at a door you can actually see.

     `.project(camera)` gives normalised device coords; mapping those
     through the canvas rect converts to page pixels, which is the same
     space the key's physics runs in. */
  const _proj = new THREE.Vector3();
  NEU.doorScreenPos = function () {
    if (NEU.heroT < 0.25) return null;         // cube has faded out
    if (!doorFacesCamera()) return null;
    door.getWorldPosition(_proj);
    _proj.project(camera);
    const r = canvas.getBoundingClientRect();
    return {
      x: r.left + ( _proj.x * 0.5 + 0.5) * r.width,
      y: r.top  + (-_proj.y * 0.5 + 0.5) * r.height,
      r: Math.max(30, r.height * 0.10)
    };
  };

  /* The top of the cube on screen, over its middle, however it is turned: what
     the cat sits on (cat.ts). Null once it has faded. The core of the box is a
     square 0.555 up, which yaw spins; its near or its far edge is the higher
     one on screen, by tilt and perspective. */
  NEU.cubeTop = function () {
    if (NEU.heroT < 0.25) return null;
    const s = root.scale.x, a = root.rotation.x, y = root.rotation.y;
    const half = 0.555 / Math.max(Math.abs(Math.cos(y)), Math.abs(Math.sin(y)));
    let top = -Infinity;
    for (const edge of [-half, half]) {
      _proj.set(root.position.x, root.position.y + s * (0.555 * Math.cos(a) - edge * Math.sin(a) + 0.52), root.position.z + s * (0.555 * Math.sin(a) + edge * Math.cos(a)));
      _proj.project(camera);
      top = Math.max(top, _proj.y);
    }
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (_proj.x * 0.5 + 0.5) * r.width, y: r.top + (-top * 0.5 + 0.5) * r.height };
  };
  NEU.squashCube = function () { squash = 1; };

  /* ── the crack, in the bottom-right corner ────────────────────────
     A copy of the shell a hair outside the glass that draws only where the
     fracture is, so it turns with the cube and wraps its corner. The limbs
     are 3D lines snapped to the surface; the liquid in them is the alpha
     warning's rivers (main.ts bakeBackdrop: warped noise, 4x4 Bayer, the
     night ramp) set moving and banded like chrome, on the same pixel grid.
     Not transmissive: transparent things miss the refraction pass.
     crack.ts owns the clicks; this reads NEU.crack every tick. */
  const onShell = (x, y, z) => {
    const q = new THREE.Vector3(x, y, z), c = q.clone().clampScalar(-0.555, 0.555);
    return q.sub(c).setLength(0.52).add(c);
  };
  const HUB = onShell(0.80, -0.80, 1.00);
  /* each limb: reach at its root (distance run from the hub), root width, points */
  const LIMBS: any[] = [
    [0, 1, [[0.80, -0.80, 1.00], [0.88, -0.56, 1.07], [0.72, -0.40, 1.07], [0.80, -0.14, 1.07], [0.66, 0.02, 1.07], [0.70, 0.22, 1.07]]],
    [0, 1, [[0.80, -0.80, 1.00], [0.54, -0.88, 1.07], [0.38, -0.72, 1.07], [0.12, -0.82, 1.07], [-0.10, -0.70, 1.07], [-0.26, -0.76, 1.07]]],
    [0, 0.9, [[0.80, -0.80, 1.00], [0.60, -0.60, 1.07], [0.54, -0.40, 1.07], [0.34, -0.36, 1.07], [0.26, -0.20, 1.07]]],
    [0, 1, [[0.80, -0.80, 1.00], [1.05, -0.72, 0.72], [1.07, -0.56, 0.44], [1.07, -0.74, 0.20], [1.07, -0.58, -0.10]]],
    [0, 1, [[0.80, -0.80, 1.00], [0.72, -1.05, 0.74], [0.54, -1.07, 0.46], [0.68, -1.07, 0.18]]],
    [0.45, 0.6, [[0.72, -0.40, 1.07], [0.52, -0.22, 1.07], [0.48, -0.04, 1.07]]],
    [0.45, 0.6, [[0.38, -0.72, 1.07], [0.24, -0.56, 1.07], [0.04, -0.56, 1.07]]],
    [0.45, 0.6, [[1.07, -0.56, 0.44], [1.07, -0.34, 0.36], [1.07, -0.26, 0.12]]],
    /* width 0: hairlines. Rings of broken chords between the limbs, and splinters past them */
    [0.50, 0, [[0.90, -0.50, 1.07], [0.64, -0.46, 1.07], [0.50, -0.62, 1.07], [0.46, -0.84, 1.07], [0.50, -1.07, 0.84]]],
    [0.50, 0, [[0.90, -0.50, 1.07], [1.07, -0.48, 0.70], [1.07, -0.66, 0.36], [1.07, -1.00, 0.44]]],
    [0.90, 0, [[0.78, -0.10, 1.07], [0.46, -0.16, 1.07], [0.22, -0.34, 1.07], [0.14, -0.58, 1.07], [0.10, -0.82, 1.07]]],
    [0.75, 0, [[0.54, -0.40, 1.07], [0.60, -0.16, 1.07], [0.50, 0.10, 1.07], [0.56, 0.34, 1.07]]],
    [0.85, 0, [[0.34, -0.36, 1.07], [0.10, -0.30, 1.07], [-0.10, -0.42, 1.07]]],
    [0.80, 0, [[0.38, -0.72, 1.07], [0.20, -0.96, 1.07], [-0.06, -0.94, 1.07]]],
    [0.60, 0, [[0.88, -0.56, 1.07], [1.00, -0.30, 1.02], [0.98, 0.02, 1.02]]]
  ];
  const segA: any[] = [], segB: any[] = [];      // xyz on the surface; the run from the hub
  const segW: any[] = [];                        // width at both ends, tapering to nothing
  for (const [from, width, pts] of LIMBS) {
    const ps = pts.map((p) => onShell(p[0], p[1], p[2])), run = [0];
    for (let i = 1; i < ps.length; i++) run.push(run[i - 1] + ps[i].distanceTo(ps[i - 1]));
    const at = (i) => new THREE.Vector4(ps[i].x, ps[i].y, ps[i].z, from + run[i]), w = (i) => width * Math.pow(1 - run[i] / run[run.length - 1], 1.3);
    for (let i = 1; i < ps.length; i++) { segA.push(at(i - 1)); segB.push(at(i)); segW.push(new THREE.Vector2(w(i - 1), w(i))); }
  }

  const LIQUID = `
    precision highp float;
    uniform float time, cell, hit, rim, melt, beat, spike;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
    }
    float bayer(vec2 c) {
      c = mod(floor(c), 4.0);
      vec2 a = mod(c, 2.0), b = floor(c / 2.0);
      return (4.0 * mod(2.0 * a.x + 3.0 * a.y, 4.0) + mod(2.0 * b.x + 3.0 * b.y, 4.0)) / 16.0;
    }
    vec3 ramp(float i) {
      if (i < 1.0) return vec3(8, 8, 11) / 255.0;
      if (i < 2.0) return vec3(34, 34, 46) / 255.0;
      if (i < 3.0) return vec3(58, 43, 96) / 255.0;
      if (i < 4.0) return vec3(102, 72, 173) / 255.0;
      if (i < 5.0) return vec3(154, 116, 235) / 255.0;
      if (i < 6.0) return vec3(184, 146, 255) / 255.0;
      return vec3(237, 231, 222) / 255.0;
    }
    /* p in art pixels of the alpha backdrop; the answer is a step of the ramp */
    float liquid(vec2 p) {
      vec2 w = p * 0.022 + vec2(sin(p.y * 0.032 + time * 0.55), cos(p.x * 0.026 - time * 0.4)) * 0.85 + time * vec2(0.05, -0.09);
      float n1 = vnoise(w), n2 = vnoise(w * 2.3 + vec2(n1 * 1.6, -n1 * 1.4) + time * 0.06);
      float v = n1 * 0.52 + n2 * 0.48;
      float band = 0.5 + 0.5 * sin(v * 21.0 - time * 0.8);
      return pow(band, 2.6) * 4.0 + smoothstep(0.9, 1.0, band) * 2.5 + hit * 1.4;      /* mostly dark, with narrow lights */
    }
    /* flat bands: only a thin strip where two of them meet is mixed */
    float toned(float k, float by) { return floor(k) + (clamp((fract(k) - 0.5) * 3.2 + 0.5, 0.0, 1.0) > by ? 1.0 : 0.0); }`;
  const crackU = {
    time: { value: 3 }, cell: { value: 2 }, hit: { value: 0 }, wide: { value: 0 }, reach: { value: 0 }, rim: { value: 0 }, melt: { value: 0 }, beat: { value: 0 }, since: { value: 9 }, spike: { value: 0 }, gaze: { value: new THREE.Vector2() },
    eye: { value: new THREE.Vector3() }, hub: { value: HUB },
    segA: { value: segA }, segB: { value: segB }, segW: { value: segW }
  };
  /* its own skin, fine enough to swell: the glass is one flat quad a side */
  const wetSkin = new THREE.BoxGeometry(2.15, 2.15, 2.15, 48, 48, 48);
  for (let i = 0, P = wetSkin.attributes.position, N = wetSkin.attributes.normal; i < P.count; i++) {
    const q = onShell(P.getX(i), P.getY(i), P.getZ(i)), c = q.clone().clampScalar(-0.555, 0.555);
    P.setXYZ(i, q.x, q.y, q.z); q.sub(c).normalize(); N.setXYZ(i, q.x, q.y, q.z);
  }
  const crack = new THREE.Mesh(wetSkin, new THREE.ShaderMaterial({
    uniforms: crackU, transparent: true, depthWrite: false,
    vertexShader: LIQUID + `
    uniform float since; uniform vec3 hub; uniform vec2 gaze; varying vec3 vP, vN, vV;
    /* how far the liquid stands off the glass at p: slow swells, the ring of a stab, and points like a magnet pulls out of it */
    float stand(vec3 p) {
      float far = length(p - vec3(0.86, -0.86, 0.86)), in0 = smoothstep(1.25, 0.55, far / (rim + 0.01) - melt * 4.0);
      float slow = sin(p.x * 2.6 + sin(p.y * 2.1 + time * 0.9) * 1.5 + time * 0.7) * sin(p.y * 2.9 - time * 0.8 + sin(p.z * 2.4 - time) * 1.3);
      float ring = far - since * 2.4, wave = exp(-ring * ring * 22.0) * exp(-since * 1.3);
      vec3 g = p * 4.0, id = floor(g / 3.14159 + 0.5); float c = abs(cos(g.x) * cos(g.y) * cos(g.z));
      float frontCalm = 1.0 - gaze.x * smoothstep(0.62, 0.96, p.z) * (1.0 - smoothstep(0.48, 0.98, length(vec2(abs(p.x) - 0.43, p.y - gaze.y))));
      float point = pow(max(0.0, 1.0 - sqrt(2.0 * (1.0 - c)) * 0.95), 1.6) * (0.45 + 0.75 * h21(id.xy + id.z * 7.0 + floor(time * 7.0) * 0.37)) * frontCalm;
      return in0 * (0.032 + 0.028 * slow + 0.022 * beat + wave * 0.10 + point * 0.20 * (spike + hit * 0.8 * exp(-far * 0.9) * (1.0 - spike)));
    }
    void main() {
      vP = position; vec3 a = normalize(abs(normal.y) < 0.9 ? cross(normal, vec3(0, 1, 0)) : cross(normal, vec3(1, 0, 0))), b = cross(normal, a);
      float h = stand(position), e = 0.03;
      vN = normalize(normal - a * (stand(position + a * e) - h) / e - b * (stand(position + b * e) - h) / e);
      vV = normalMatrix * vN;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * (h + 0.004), 1.0);
    }`,
    fragmentShader: LIQUID + `
    uniform float wide, reach, since; uniform vec3 eye, hub; uniform vec2 gaze;
    uniform vec4 segA[${segA.length}], segB[${segA.length}]; uniform vec2 segW[${segA.length}];
    varying vec3 vP, vN, vV;
    void main() {
      vec3 dx = dFdx(vP), dy = dFdy(vP);
      vec2 c = floor(gl_FragCoord.xy / cell), off = (c + 0.5) * cell - gl_FragCoord.xy;
      vec3 p = vP + dx * off.x + dy * off.y;              /* the surface at the middle of this art pixel */
      float u = cell * min(length(dx), length(dy));       /* one art pixel, in cube units */
      float sd = 9.0, hair = 9.0, rag = h21(floor(p.xy * 11.0 + p.z * 7.0)) * 0.7 + 0.65;
      vec3 away = p - hub;
      /* the hole they all run from: a polygon, not a disc */
      float ha = atan(away.y + away.z * 0.5, away.x - away.z * 0.5);
      sd = length(away) - wide * (1.15 + 0.9 * abs(fract(ha * 1.1141 + 0.3) - 0.5) + 0.5 * abs(fract(ha * 0.4775) - 0.5));
      /* it lives in the corner and creeps out from there: fat lobes that swell with its pulse, and fingers feeling ahead */
      vec3 ab = abs(p); float top = max(ab.x, max(ab.y, ab.z));
      vec2 fp = top == ab.z ? p.xy : top == ab.x ? p.zy + 5.0 : p.xz + 9.0;
      vec3 out3 = p - vec3(0.86, -0.86, 0.86); float far = length(out3);
      float lobe = vnoise(fp * 2.3 + vec2(time * 0.22, -time * 0.17)), finger = vnoise(fp * 6.5 + vec2(-time * 0.35, time * 0.28)), crawl = sin(far * 9.0 - time * 3.2 + lobe * 6.0);
      float er = far - rim * (0.62 + lobe * 0.62 + finger * 0.26 + crawl * 0.035 + beat * 0.10) - melt * 4.0;
      if (er < sd) { sd = er; away = out3; }
      if (sd > -0.12) for (int i = 0; i < ${segA.length}; i++) {
        vec3 a = segA[i].xyz, b = segB[i].xyz - a;
        float t = clamp(dot(p - a, b) / dot(b, b), 0.0, 1.0);
        float run = mix(segA[i].w, segB[i].w, t), h = wide * mix(segW[i].x, segW[i].y, t) * rag * clamp((reach - run) * 4.0, 0.0, 1.0);
        vec3 q = p - a - b * t; float d = length(q) - h;
        if (run < reach + 0.15) hair = min(hair, d);
        if (h > 0.003 && d < sd) { sd = d; away = q; }
      }
      float by = bayer(c);
      vec2 n = normalize(vec2(dot(away, dx), dot(away, dy)) + 1e-9);   /* the way to the edge, on screen */
      float lit = dot(n, normalize(vec2(-0.6, 0.8)));
      if (sd > 0.0) {
        /* broken glass: a lip that catches light on one side, then light spilling into the cube */
        if (sd < u) gl_FragColor = vec4(ramp(lit < -0.2 ? 6.0 : lit < 0.5 ? 4.0 : 2.0), 1.0);
        else if (sd < 2.0 * u && lit < 0.1) gl_FragColor = vec4(ramp(3.0), 1.0);
        else if (hair < 0.5 * u) gl_FragColor = vec4(ramp(by < 0.3 ? 5.0 : 3.0), 1.0);
        else if (by < (1.0 - sd / (wide * 0.9 + 0.02)) * 0.5) gl_FragColor = vec4(ramp(2.0), 0.85);
        else discard;
        return;
      }
      /* the liquid lies under the surface, so it slides against the lip as the cube turns */
      vec3 deep = p + normalize(p - eye) * 0.16;
      /* a stab runs through all of it as a ring */
      float ring = far - since * 2.4, wave = exp(-ring * ring * 22.0) * exp(-since * 1.3);
      deep += normalize(out3 + 1e-4) * (wave * 0.16 * sin(ring * 30.0) + beat * 0.02 * sin(far * 7.0));
      vec2 uv = vec2(deep.x - deep.z, (deep.x + 2.0 * deep.y + deep.z) * 0.577) * 0.707;
      /* liquid metal mirrors the room: the more of it there is, the more the curve of the glass bends the rivers */
      vec3 N = normalize(vN), E = normalize(p - eye), R = reflect(E, N);
      float k = liquid(mix(uv * 300.0, uv * 130.0 + vec2(R.x + R.z * 0.5, R.y) * 120.0, smoothstep(0.3, 1.2, rim + melt)));
      /* the round edges mirror a room lit from the upper left: one clean bar of light, the dark of the horizon, a violet floor below it */
      vec3 V = normalize(vV); float e = V.y * 0.84 - V.x * 0.44 + (k - 2.0) * 0.022, turn = 1.0 - smoothstep(0.62, 0.93, V.z);
      float room = smoothstep(0.26, 0.34, e) * (1.0 - smoothstep(0.50, 0.66, e)) * 6.6 + smoothstep(0.66, 0.95, e) * 2.6 + smoothstep(-0.34, -0.52, e) * (1.0 - smoothstep(-0.66, -0.86, e)) * 3.7;
      k = mix(k, room + k * 0.25, turn * 0.88);
      k -= (1.0 - smoothstep(-1.1, 0.1, p.y)) * 1.1 * smoothstep(0.1, 0.6, melt) * (1.0 - turn);
      /* it goes dark and still round its eyes */
      if (p.z > 0.9) k -= gaze.x * 3.4 * (1.0 - smoothstep(0.55, 1.35, length(vec2(abs(p.x) - 0.43, p.y - gaze.y) / vec2(0.46, 0.50))));
      k = max(k, 0.0) + wave * 3.5;
      /* it stands up off the glass: a dark foot, a bright shoulder toward the light, a dark one away from it */
      float in1 = -sd / u;
      if (in1 < 1.0) k = 0.0;
      else if (in1 < 4.0 && lit > 0.25) k = in1 < 2.5 ? 6.5 : 5.0;
      else if (in1 < 5.0 && lit < -0.3) k = min(k, 1.0) + 0.6;
      gl_FragColor = vec4(ramp(toned(k, by)), 1.0);
    }`
  }));
  crack.visible = false; crack.renderOrder = 2;
  root.add(crack);

  /* ── the third knock (crack-cine.ts) ──────────────────────────────
     The cube itself, over a dark that swallows the page; then with its arms and
     eyes laid over it; then that picture, torn along the seam and blown apart. */
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform float k; void main() { gl_FragColor = vec4(vec3(8, 8, 11) / 255.0, k); }`
  }));
  dark.frustumCulled = false; dark.visible = false; dark.renderOrder = -2;
  scene.add(dark);
  const ripScene = new THREE.Scene(), flat = new THREE.Camera();
  /* the small canvas twice over: what is behind the cube, and the void arms and eyes in front of it */
  const figU = { time: crackU.time, cell: crackU.cell, hit: crackU.hit, rim: crackU.rim, melt: crackU.melt, beat: crackU.beat, spike: crackU.spike, pic: { value: null as any }, art: { value: new THREE.Vector2(1, 1) }, bg: { value: 0 } };
  const sheet = (order, body) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: figU, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: LIQUID + `
      uniform sampler2D pic; uniform vec2 art; uniform float bg;
      void main() {
        vec2 c = floor(gl_FragCoord.xy / cell), q = (c + 0.5) / art;
        vec4 t = texture2D(pic, q); vec3 m = step(0.5, t.rgb); float by = bayer(c), k; bool on = t.a > 0.5;      /* the nearest of the eight key colours of crack-cine.ts */
        ${body}
        gl_FragColor = vec4(ramp(toned(k, by)), 1.0);
      }`
    }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = order; scene.add(m);
    return m;
  };
  const sheetBack = sheet(-1, `
        if (on && m.r + m.g < 0.5) k = m.b * 3.0;              /* the far arm is as void as the near one, edged in violet */
        else {
          vec2 d = (q - 0.5) * vec2(art.x / art.y, 1.0);
          k = bg * liquid(c * 0.72 + 90.0) * (0.34 + 0.12 * spike) * smoothstep(0.42, 1.0, length(d));
        }`);
  const sheetFront = sheet(3, `
        if (!on || m.r + m.g < 0.5) discard;
        if (m.r > 0.5 && m.g > 0.5 && m.b < 0.5) { gl_FragColor = vec4(0, 0, 0, 1); return; }      /* the hole in the seam: pure black, cut out of the torn picture */
        if (m.g < 0.5) k = m.b > 0.5 ? 4.0 : t.g > 0.13 && t.g < 0.4 ? 1.9 : 0.0;      /* violet; the torn cloth of an arm; void is void: nothing in it, not even a sheen */
        else if (m.r < 0.5) k = 6.0 - m.b * 3.0;               /* bone; the shadow side of it */
        else {                                                 /* the liquid, on its arms and dripping off them: lit along its upper left edge */
          vec4 a = texture2D(pic, (c + vec2(-0.5, 1.5)) / art), b = texture2D(pic, (c + vec2(1.5, -0.5)) / art);
          k = a.a < 0.5 || a.r * a.g * a.b < 0.5 ? 6.0 : b.a < 0.5 || b.r * b.g * b.b < 0.5 ? 3.0 : liquid(c * 2.4);
        }`);
  const shot = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  shot.texture.minFilter = shot.texture.magFilter = THREE.NearestFilter;
  const ripU = { pic: { value: shot.texture }, t: { value: 0 }, wide: { value: 1 } };
  const rip = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: ripU, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
    attribute vec3 mid, bary; attribute vec4 rnd; uniform float t, wide; varying vec2 vUv; varying vec3 vB; varying float vLit, vF;
    void main() {
      float side = mid.z, near = abs(mid.x) / wide;             /* -1 left half, 1 right half; the seam lets go first */
      float pull = 1.0 - pow(1.0 - clamp(t / 0.42, 0.0, 1.0), 3.0), f = max(0.0, t - 0.32 - near * 0.14 - rnd.x * 0.10);
      vec3 q = vec3(position.xy - mid.xy, 0.0), ax = normalize(rnd.yzw - 0.5); float a = f * (4.0 + rnd.x * 9.0);
      q = q * cos(a) + cross(ax, q) * sin(a) + ax * dot(ax, q) * (1.0 - cos(a));
      vec2 at = mid.xy; float turn = -side * pull * 0.17;       /* the halves hinge at the bottom like a torn page */
      at = vec2(at.x * cos(turn) - (at.y + 1.0) * sin(turn), at.x * sin(turn) + (at.y + 1.0) * cos(turn) - 1.0);
      q += vec3(at.x + side * (pull * 0.20 + f * (0.7 + rnd.y * 1.9)), at.y + f * (rnd.z * 1.5 - 0.35) - f * f * 2.6, f * (rnd.w * 2.2 - 0.3));
      vUv = position.xy / vec2(wide, 1.0) * 0.5 + 0.5; vB = bary; vF = f; vLit = sin(a * 1.3 + rnd.x * 6.0) * min(1.0, f * 5.0);
      gl_Position = vec4(q.x / wide, q.y, 0.0, max(0.15, 1.0 - q.z * 0.45));
    }`,
    fragmentShader: `
    uniform sampler2D pic; varying vec2 vUv; varying vec3 vB; varying float vLit, vF;
    void main() {
      vec3 c = texture2D(pic, vUv).rgb; float e = min(vB.x, min(vB.y, vB.z));
      if (c.r + c.g + c.b < 0.02) discard;                     /* the hole was already open */
      if (vLit > 0.5) c = max(c, (vLit > 0.9 ? vec3(154, 116, 235) : vec3(58, 43, 96)) / 255.0);
      if (e < fwidth(e) * 1.1 && vF > 0.0) c = mix(vec3(102, 72, 173), vec3(237, 231, 222), step(0.0, vLit)) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`
  }));
  rip.frustumCulled = false; ripScene.add(rip);
  /* the picture as loose triangles: two halves either side of the seam, small near it and larger away from it */
  function cutPicture(tear) {
    const wide = innerWidth / innerHeight, rows = 7, cols = 5, pos: number[] = [], mid: number[] = [], rnd: number[] = [], bary: number[] = [];
    for (const side of [-1, 1]) {
      const grid: any[] = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const y = 1 - 2 * j / rows, yy = j && j < rows && i ? y + (Math.random() - 0.5) * 0.14 : y, seam = tear((1 - yy) / 2) * 2 * wide, k = Math.pow(i / cols, 1.5);
        grid.push([i === cols ? side * wide : seam + (side * wide - seam) * (i ? k + (Math.random() - 0.5) * 0.07 : 0), yy]);
      }
      const at = (i, j) => grid[j * (cols + 1) + i];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        for (const tri of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
          const r = [Math.random(), Math.random(), Math.random(), Math.random()], m = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3, side];
          tri.forEach((p, n) => { pos.push(p[0], p[1], 0); mid.push(...m); rnd.push(...r); bary.push(+(n === 0), +(n === 1), +(n === 2)); });
        }
      }
    }
    const put = (name, list, n) => rip.geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    put('position', pos, 3); put('mid', mid, 3); put('rnd', rnd, 4); put('bary', bary, 3);
    ripU.wide.value = wide;
  }
  /* the show is drawn at the size of its own pixels and then blown up, so an edge of the cube or of a flying shard is as coarse as a line of the arms */
  const art = new THREE.WebGLRenderTarget(1, 1), upU = { pic: { value: art.texture }, cell: crackU.cell }, upScene = new THREE.Scene();
  art.texture.minFilter = art.texture.magFilter = THREE.NearestFilter;
  const up = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: upU, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
    vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D pic; uniform float cell; void main() { gl_FragColor = texelFetch(pic, ivec2(gl_FragCoord.xy / cell), 0); }`
  }));
  up.frustumCulled = false; upScene.add(up);
  function small(what, cam, to) {
    const cell = crackU.cell.value; renderer.getDrawingBufferSize(_size); to.setSize(Math.ceil(_size.x / cell), Math.ceil(_size.y / cell));
    crackU.cell.value = 1; renderer.setRenderTarget(to); renderer.render(what, cam); renderer.setRenderTarget(null); crackU.cell.value = cell;
    if (to === art) renderer.render(upScene, flat);
  }
  let figTex: any = null, torn = false;
  function endAct() {
    figTex?.dispose(); figTex = null; torn = false; sheetBack.visible = sheetFront.visible = false; root.scale.setScalar(1); root.position.x = 0; figU.pic.value = null; shot.setSize(1, 1); art.setSize(1, 1); crackU.spike.value = 0; crackU.gaze.value.set(0, 0);
    dark.visible = false; door.visible = inner.visible = shell.visible = true; if (backdrop) backdrop.visible = true; dirty = true;
  }
  function drawActFrame(act, dt) {
    stepBlood(dt, 3, null); crackU.since.value += dt;
    crackU.beat.value = 0.5 + 0.5 * Math.sin(crackU.time.value * 7);
    crackU.spike.value = act.spike; if (act.gaze) crackU.gaze.value.set(act.gaze[0], act.gaze[1]);
    crackU.time.value += dt * (act.fig ? 1.6 : 2.5); crackU.hit.value = Math.max(0, crackU.hit.value - dt * 2);
    if (!act.fig) {
      crackU.melt.value = act.melt; dark.visible = true; dark.material.uniforms.k.value = act.dark;
      shell.visible = inner.visible = act.melt < 0.98; if (backdrop) backdrop.visible = shell.visible;
      root.rotation.set(spinX * (1 - act.lift) + Math.sin(act.yaw * 0.5) * 0.22, spinY * (1 - act.lift) + act.yaw, 0);
      root.position.x *= 0.85; offX = offY = offVX = offVY = wantX = wantY = 0;
      root.position.y = 0.22 + act.lift * 0.02; root.scale.setScalar(act.size);
      door.visible = false;
      placeCrack(); if (shell.visible) renderer.render(scene, camera); else small(scene, camera, art);
      return;
    }
    const fig = act.fig;
    if (!figTex) {
      figTex = new THREE.CanvasTexture(fig); figTex.colorSpace = THREE.NoColorSpace; figTex.generateMipmaps = false;
      figTex.minFilter = figTex.magFilter = THREE.NearestFilter; figU.pic.value = figTex; figU.art.value.set(fig.width, fig.height);
    }
    figU.bg.value = act.bg;
    if (!torn) {
      poseAct(); placeCrack();
      crackU.melt.value = 1; door.visible = shell.visible = inner.visible = false; if (backdrop) backdrop.visible = false;
      dark.visible = sheetBack.visible = sheetFront.visible = true; dark.material.uniforms.k.value = 1;
      if (act.rip < 0) { small(scene, camera, art); return; }
      torn = true; cutPicture(act.tear); small(scene, camera, shot);
    }
    ripU.t.value = Math.floor(act.rip * 24) / 24; small(ripScene, flat, art);
  }
  const _size = new THREE.Vector2();
  /* act.cube in 1/360 of the window's height, off the cube's own place on the page */
  function poseAct() {
    const c = NEU.cubeCrack.act.cube, k = NEU.cubeCrack.act.shake, h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.z, px = h / (figU.art.value.y > 1 ? figU.art.value.y : innerHeight / NEU.cubeCrack.cell());
    root.rotation.set(c.pitch, c.yaw, c.roll); root.scale.set(c.sx * c.size, c.sy * c.size, c.size);
    root.position.set(c.x / 360 * h + k[0] * px, 0.22 - c.y / 360 * h - k[1] * px, 0); root.updateMatrixWorld();
  }

  /* ── the blood ────────────────────────────────────────────────────
     The same liquid, out of the glass: round drops that melt into each other
     (a metaball field) and stretch along their fall. Page px, y down. */
  const DROPS = 44;
  interface Drop { x: number; y: number; vx: number; vy: number; r: number; hang: number; hot: boolean }
  const drops: Drop[] = [];
  const dropA = Array.from({ length: DROPS }, () => new THREE.Vector4()), dropB = Array.from({ length: DROPS }, () => new THREE.Vector2());
  const blood = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { time: crackU.time, cell: crackU.cell, hit: crackU.hit, rim: crackU.rim, melt: crackU.melt, beat: crackU.beat, spike: crackU.spike, a: { value: dropA }, b: { value: dropB }, n: { value: 0 }, span: { value: new THREE.Vector4() } },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `uniform vec4 span; void main() { gl_Position = vec4(mix(span.xy, span.zw, position.xy * 0.5 + 0.5), 0.0, 1.0); }`,
    fragmentShader: LIQUID + `
    uniform vec4 a[${DROPS}]; uniform vec2 b[${DROPS}]; uniform int n;
    void main() {
      vec2 c = floor(gl_FragCoord.xy / cell); float f = 0.0, rs = 0.0; vec2 g = vec2(0);
      for (int i = 0; i < ${DROPS}; i++) {
        if (i >= n) break;
        vec2 p = c + 0.5 - a[i].xy, t = b[i]; float l = dot(t, t), s = l > 0.01 ? clamp(dot(p, t) / l, 0.0, 1.0) : 0.0;
        vec2 q = p - t * s; float r = a[i].z * (1.0 - s * 0.75), w = r * r / (dot(q, q) + 0.4);
        w *= w; f += w; g += q * w; rs += r * w;
      }
      if (f < 0.8) discard;
      /* every drop mirrors the same room as the cube, in its own round: a hard light up on its left, a dark belly, a violet floor under it */
      vec2 n = g / max(rs, 1e-4); float fat = rs / f, e = dot(n, vec2(-0.55, 0.84)) + 0.10 * sin(time * 7.0 + n.x * 4.0 + fat), k = 1.0;
      if (e > 0.25 && e < 0.72) k = 6.0; else if (e >= 0.72) k = 3.0; else if (e < -0.30) k = e < -0.62 ? 2.0 : 4.0; else if (e < 0.02) k = 0.0;
      if (fat > 7.0 && abs(e) < 0.30) k = max(k, toned(liquid(n * 34.0 + fat) * 0.8, bayer(c)));
      if (f < 1.2) k = e > 0.1 ? 5.0 : 3.0;
      gl_FragColor = vec4(ramp(k), 1.0);
    }`
  }));
  blood.frustumCulled = false; blood.visible = false; blood.renderOrder = 4;
  scene.add(blood);
  let dripIn = 1, gush = 0;
  function spill(x, y, count, power) {
    const u = innerHeight / 720;
    for (let i = 0; i < count && drops.length < DROPS; i++) {
      const a = -0.35 + Math.random() * 1.9 + (Math.random() < 0.35 ? -1.4 : 0), v = power * (0.25 + Math.random()) * u;      /* mostly out of the corner, some straight up */
      drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120 * u, r: (6.5 + Math.random() * Math.random() * 23) * u, hang: 0, hot: true });
    }
  }
  function stepBlood(dt, n, p) {
    const u = innerHeight / 720;
    if (gush > 0 && p) { gush -= dt; if (drops.length < DROPS - 6) { spill(p.x, p.y, 1, 520 * gush + 120); drops[drops.length - 1].vx = (60 + Math.random() * 190 * gush) * u; } }      /* the wound keeps pumping for a moment */
    if (p && !reduce && n < 3) {                 /* a bead swells at the corner, lets go, and the next one starts */
      dripIn -= dt * [0.7, 1.5, 3][n];
      if (dripIn <= 0 && drops.length < DROPS - 4) { dripIn = 0.7 + Math.random() * 0.6; drops.push({ x: p.x + (Math.random() * 30 + 2) * u, y: p.y + (26 - Math.random() * 6) * u, vx: 0, vy: 0, r: (5 + n * 2 + Math.random() * 4) * u, hang: 0.7, hot: false }); }
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, m = 0;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      if (d.hang > 0) { d.hang -= dt; d.y += 9 * u * dt; } else { d.vy += 1900 * u * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - 0.6 * dt; }
      if (d.y > innerHeight + 4 && d.vy > 0) {   /* the bottom of the window throws the big ones back up in pieces */
        drops.splice(i, 1);
        if (d.r > 6 * u) for (let j = 0; j < 3 && drops.length < DROPS; j++) drops.push({ x: d.x, y: innerHeight, vx: (Math.random() - 0.5) * 300 * u, vy: -(160 + Math.random() * 260) * u, r: d.r * 0.42, hang: 0, hot: d.hot });
        continue;
      }
    }
    const cell = NEU.cubeCrack.cell();
    for (const d of drops) {
      const grow = d.hang > 0 ? 1 - d.hang / 0.7 * 0.85 : 1, r = d.r * grow / cell, tx = -d.vx * 0.035 / cell, ty = d.vy * 0.035 / cell;
      dropA[m].set(d.x / cell, (innerHeight - d.y) / cell, r, 0); dropB[m++].set(tx, ty);
      const pad = r * 2.2 + Math.abs(tx) + Math.abs(ty) + 2, cx = d.x / cell, cy = (innerHeight - d.y) / cell;
      x0 = Math.min(x0, cx - pad); x1 = Math.max(x1, cx + pad); y0 = Math.min(y0, cy - pad); y1 = Math.max(y1, cy + pad);
    }
    const U = blood.material.uniforms, W = innerWidth / cell, H = innerHeight / cell;
    U.n.value = m; blood.visible = m > 0;
    if (m) U.span.value.set(x0 / W * 2 - 1, y0 / H * 2 - 1, x1 / W * 2 - 1, y1 / H * 2 - 1);
    return m;
  }

  const crackBtn = document.getElementById('crack');
  const WIDE = [0.07, 0.1, 0.14, 0.14], REACH = [0.55, 1.5, 2.4, 2.4], RIM = [0.4, 1.0, 1.62, 2.4];
  const CRACK_MS = 42;            // chrome alone redraws the glass 24 times a second, not every vsync
  let crackOn = false, crackSpeed = 0, crackDrawn = 0, acting = false;
  let wantX = 0, wantY = 0, offX = 0, offY = 0, offVX = 0, offVY = 0, offW = 11;      /* px: the cube on the move; offW: how hard it is pulled there */
  function stepFloat(dt) {
    if (!wantX && !wantY && !offX && !offY) return;
    const W = offW, f = Math.exp(-W * dt), ax = offX - wantX, ay = offY - wantY, cx = offVX + W * ax, cy = offVY + W * ay;      /* critically damped, solved exactly */
    offX = wantX + (ax + cx * dt) * f; offVX = (offVX - W * cx * dt) * f;
    offY = wantY + (ay + cy * dt) * f; offVY = (offVY - W * cy * dt) * f;
    if (!wantX && !wantY && Math.hypot(offX, offY) < 0.3 && Math.hypot(offVX, offVY) < 2) offX = offY = offVX = offVY = 0;
    const px = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.z / canvas.clientHeight;
    root.position.x = offX * px; root.position.y -= offY * px;
    root.rotation.z = -Math.max(-0.34, Math.min(0.34, offVX / innerHeight * 0.17));      /* it leans into a dash */
    dirty = true;
  }
  function crackPos() {
    if (!crackOn || NEU.heroT < 0.25) return null;
    _pos.copy(HUB).applyMatrix4(root.matrixWorld);
    _dir.set(0.577, -0.577, 0.577).transformDirection(root.matrixWorld);
    if (_dir.dot(_proj.copy(_pos).sub(camera.position).normalize()) > -0.1) return null;
    _pos.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (_pos.x * 0.5 + 0.5) * r.width, y: r.top + (-_pos.y * 0.5 + 0.5) * r.height, r: r.height * 0.11 };
  }
  /* the cube's middle and half its width, in page px */
  function cubeAt() {
    const r = canvas.getBoundingClientRect(), z = camera.position.z - 0.8 * root.scale.x;
    _pos.copy(root.position).project(camera);
    return { x: r.left + (_pos.x * 0.5 + 0.5) * r.width, y: r.top + (-_pos.y * 0.5 + 0.5) * r.height, half: 1.075 * root.scale.y / (z * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * r.height / 2 };
  }
  function overCrack(e) {
    if (!crackOn || NEU.heroT < 0.25) return false;
    const c = cubeAt();
    return Math.max(Math.abs(e.clientX - c.x), Math.abs(e.clientY - c.y)) < c.half * 1.04;      /* press the cube anywhere, not only where it broke */
  }
  if (crackBtn) { crackBtn.classList.add('is-cube'); crackBtn.style.visibility = 'hidden'; }      /* there is a cube to carry it: never draw it at the corner of the window, not even before the first frame */
  NEU.cubeCrack = {
    pos: crackPos,
    box: cubeAt,
    over: (x, y) => overCrack({ clientX: x, clientY: y }),
    shove(vy, vx, sq) {
      if (!reduce) { velY += vy || 0; velX += vx || 0; }
      squash = Math.max(squash, sq || 0.7);
      dirty = true;
    },
    kick(n) {
      const p = crackPos(); crackU.since.value = 0;
      if (p && !reduce) { spill(p.x, p.y, 14 + n * 6, 420 + n * 130); gush = 0.9; }
      squash = 1; crackU.hit.value = 1; crackSpeed += 0.5 * n; if (!reduce) { velY -= 1.3 * n; velX -= 0.7 * n; }
    },
    /* where the cube wants to hover, px off its place on the page (crack-duel.ts); 0, 0 is home */
    float(x, y, pull) { wantX = reduce ? 0 : x; wantY = reduce ? 0 : y; offW = pull || 11; return [offX, offY]; },
    drip(n) {
      const p = crackPos();
      if (p && !reduce) spill(p.x, p.y, n || 2, 240);
    },
    /* crack-cine.ts: what to draw instead of the page's cube, while it is not null */
    act: null as any,
    cell: () => crackU.cell.value / renderer.getPixelRatio(),
    pose: poseAct,
    /* a point of the cube (its faces at 1.075) in page px, and how near it is */
    at(x, y, z) {
      _proj.set(x, y, z).applyMatrix4(root.matrixWorld); const near = _proj.z, r = canvas.getBoundingClientRect(); _proj.project(camera);
      return [r.left + (_proj.x * 0.5 + 0.5) * r.width, r.top + (-_proj.y * 0.5 + 0.5) * r.height, near];
    },
    paint() { if (figTex) figTex.needsUpdate = true; }
  };
  function stepCrack(dt) {
    const C0 = NEU.crack;
    if (!C0 || !C0.armed) return;
    if (!crackOn) {
      crackOn = true;
      crackBtn?.classList.add('is-cube');
      const show = () => { crack.visible = true; dirty = true; };
      crack.visible = dark.visible = sheetBack.visible = sheetFront.visible = blood.visible = true;       /* compile it all now: the third knock must not hitch */
      const ready = renderer.compileAsync(scene, camera);
      crack.visible = dark.visible = sheetBack.visible = sheetFront.visible = blood.visible = false;
      cutPicture(() => 0);
      Promise.all([ready, renderer.compileAsync(ripScene, flat), renderer.compileAsync(upScene, flat)]).then(show, show);
    }
    if (!crack.visible) return;
    const n = C0.opened ? 3 : Math.min(2, C0.clicks), w = crackU.wide, r = crackU.reach;
    if (reduce) { w.value = WIDE[n]; r.value = REACH[n]; crackU.rim.value = RIM[n]; crackSpeed = 0; }
    else {
      crackSpeed += ((WIDE[n] - w.value) * 260 - crackSpeed * 15) * dt;
      w.value = Math.max(0, w.value + crackSpeed * dt);
      r.value += (REACH[n] - r.value) * Math.min(1, dt * 7);
      crackU.rim.value += (RIM[n] - crackU.rim.value) * Math.min(1, dt * 4.5);
      crackU.time.value += dt;
    }
    crackU.melt.value = C0.opened ? 1 : 0;       /* once it has turned, it stays turned */
    inner.visible = shell.visible = !C0.opened;       /* nothing of the glass shows through: no refraction pass either */
    crackU.hit.value = Math.max(0, crackU.hit.value - dt * 2.5); crackU.since.value += dt;
    /* a heart: two knocks and a rest, faster the more of the cube it has */
    const hb = (crackU.time.value * [0.95, 1.35, 1.9, 0.8][n]) % 1;
    crackU.beat.value = reduce ? 0 : Math.exp(-Math.pow((hb - 0.1) * 16, 2)) + 0.6 * Math.exp(-Math.pow((hb - 0.3) * 16, 2));
    const wet = stepBlood(dt, n, crackPos()), hot = drops.some((d) => d.hot), falling = drops.some((d) => d.hang <= 0);
    const moving = Math.abs(RIM[n] - crackU.rim.value) > 0.004 || Math.abs(REACH[n] - r.value) > 0.004 || Math.abs(crackSpeed) > 0.004 || crackU.hit.value > 0 || hot || crackU.since.value < 1.2, now = performance.now();
    if (moving || (!reduce && now - crackDrawn >= (falling ? CRACK_MS : 83))) dirty = true;
  }
  function placeCrack() {
    crackDrawn = performance.now();
    const ratio = renderer.getPixelRatio();
    crackU.cell.value = Math.max(2, Math.min(3, Math.floor(Math.min(innerWidth / 420, innerHeight / 260)))) * ratio;
    root.updateMatrixWorld();
    crackU.eye.value.copy(camera.position).applyMatrix4(_mat.copy(root.matrixWorld).invert());
    const p = crackPos();
    if (!crackBtn) return;
    crackBtn.style.visibility = p ? '' : 'hidden';
    if (p) { crackBtn.style.left = Math.round(p.x) + 'px'; crackBtn.style.top = Math.round(p.y) + 'px'; }
  }
  const _mat = new THREE.Matrix4();

  /* ── lights toggle ────────────────────────────────────────────── */
  NEU.setLights = function (on) {
    scene.environmentIntensity = on ? 1.15 : 0.35;
    renderer.toneMappingExposure = on ? 1.15 : 1.0;
    glass.color.setRGB(on ? 0.16 : 0.06, on ? 0.16 : 0.06, on ? 0.19 : 0.075);
    markMat.color.setHex(on ? 0x1a1a24 : 0x0a0a10);
    if (STARS && STARS.setLit) STARS.setLit(on);
    starUploadAt = -Infinity;   /* the other sky shows at once, not at the next idle upload */
    dirty = true;
  };

  /* ── interaction ──────────────────────────────────────────────────
     Not OrbitControls. A drag with friction, then an underdamped
     spring home, so the object always returns to dead front and can
     never end up facing away. The overshoot is where the cute lives. */
  let spinY = 0, spinX = 0, velY = 0, velX = 0;
  let dragging = false, dragged = false, lastX = 0, lastY = 0;
  let leanX = 0, leanY = 0, leanTX = 0, leanTY = 0;
  let squash = 0;
  let idleT = 0;

  /* Keyboard aim (P2-9): held arrows/WASD turn the cube directly and park
     it where left — the spring home would pull it back before Enter could
     confirm the door, the same reason reduced motion parks it. A pointer
     drag takes over and un-parks. Pointer path below is untouched. */
  let kbPark = false;
  const kbHeld = { l: false, r: false, u: false, d: false };

  const K = 60, C = 9;   // damping ratio ≈ 0.58 → one soft overshoot

  canvas.addEventListener('pointerdown', e => {
    if (NEU.heroT < 0.25) return;
    kbPark = false; kbHeld.l = kbHeld.r = kbHeld.u = kbHeld.d = false;
    dragging = true; dragged = false;
    lastX = e.clientX; lastY = e.clientY;
    idleT = 0;
    canvas.classList.add('dragging');
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    idleT = 0;
    const r = canvas.getBoundingClientRect();
    leanTX = ((e.clientY - r.top) / r.height * 2 - 1) * 0.05;
    leanTY = ((e.clientX - r.left) / r.width * 2 - 1) * 0.05;
    const p = NEU.crack?.armed && !dragging ? crackPos() : null;
    canvas.classList.toggle('on-crack', !!p && (NEU.crack.opened ? overCrack(e) : Math.hypot(e.clientX - p.x, e.clientY - p.y) < p.r * 1.5));
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true;
    if (reduce) {
      /* Calm motion: the cube follows the hand and stays where it is
         left. No fling, no spring, no sway — only motion the player
         causes. It must still turn, or the door can never face you. */
      spinY += dx * 0.012;
      spinX = Math.max(-0.62, Math.min(0.62, spinX + dy * 0.008));
    } else {
      velY += dx * 0.020;
      velX += dy * 0.014;
    }
    lastX = e.clientX; lastY = e.clientY;
  });

  function endDrag() { dragging = false; canvas.classList.remove('dragging'); }
  canvas.addEventListener('pointerup', e => {
    /* A click that wasn't a drag either opens the door or squashes the
       cube — never both, or every attempt at the door would also boing
       the thing you are trying to unlock. */
    if (!dragged) {
      if (hitDoor(e) && NEU.tryDoor) NEU.tryDoor();
      else if (NEU.crack?.opened && overCrack(e)) NEU.crack.hit();
      else {
        squash = 1;
        const p = crackPos(), armedHand = NEU.sans && (NEU.sans.state === 'held' || NEU.sans.state === 'stab');        /* a finger only makes it flinch */
        if (p && !armedHand && Math.hypot(e.clientX - p.x, e.clientY - p.y) < p.r * 1.5) { crackU.since.value = 0; if (!reduce) spill(p.x, p.y, 3, 160); NEU.crack.say('it flinches. a finger will not do it. the broken sword is in the moon.'); }
      }
    }
    endDrag();
  });
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { endDrag(); leanTX = leanTY = 0; });

  /* Keys go through NEU.keys routing, so a rebound WASD still turns the
     cube (keys.ts rewrites at the door; arrows are reserved there).
     Only while the cube is on screen — elsewhere arrows scroll the page. */
  function kbDirOf(e: KeyboardEvent) {
    const r = NEU.keys && NEU.keys.route ? NEU.keys.route(e.key, null) : null;
    const k = r ? (r.to || e.key) : e.key;
    const kl = k.length === 1 ? k.toLowerCase() : k;
    if (kl === 'ArrowLeft' || kl === 'a') return 'l';
    if (kl === 'ArrowRight' || kl === 'd') return 'r';
    if (kl === 'ArrowUp' || kl === 'w') return 'u';
    if (kl === 'ArrowDown' || kl === 's') return 'd';
    return null;
  }
  function kbGate(e: KeyboardEvent) {
    if (NEU.heroT < 0.25) return false;
    if (document.body.classList.contains('is-playing')) return false;
    if (NEU.kernel && NEU.kernel.current()) return false;
    if (NEU.settings && NEU.settings.open_) return false;
    const t = e.target as any;
    return !(t && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName || '') || t.isContentEditable));
  }
  addEventListener('keydown', e => {
    if (e.defaultPrevented) return;          /* the sword or the key is being aimed with it */
    const dir = kbDirOf(e);
    if (dir) {
      if (!kbGate(e)) return;
      e.preventDefault();
      kbHeld[dir] = true; kbPark = true; idleT = 0;
      return;
    }
    const r = NEU.keys && NEU.keys.route ? NEU.keys.route(e.key, null) : null;
    const k = r ? (r.to || e.key) : e.key;
    if ((k === 'Enter' || k === 'z' || k === 'Z') && !e.repeat && kbGate(e)) {
      /* The click equivalent: a door facing you opens, anything else squashes. Once he is dead, going back down takes a click or the corner's own button. */
      if (doorFacesCamera() && NEU.tryDoor) NEU.tryDoor();
      else if (NEU.crack?.opened && !(NEU.save && NEU.save.flagged('polt_dead')) && crackPos() && document.getElementById('panel')?.hidden !== false) NEU.crack.hit();
      else squash = 1;
    }
  });
  addEventListener('keyup', e => {
    const dir = kbDirOf(e);
    if (dir) kbHeld[dir] = false;
  });
  addEventListener('blur', () => { kbHeld.l = kbHeld.r = kbHeld.u = kbHeld.d = false; });

  /* ── size ─────────────────────────────────────────────────────── */
  /* Pull the camera back until the bounding sphere clears BOTH axes.
     A fixed distance works on a wide screen and fails on a tall one:
     the vertical field of view is the one that is fixed, so as the
     viewport narrows the horizontal field shrinks with the aspect and
     the object runs off the sides. At 1080x1920 it was covering 90% of
     the visible width at rest — and rotating it swung the corners
     straight off the screen. */
  function fitCamera() {
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const need = Math.max(
      FIT_RADIUS / Math.sin(vFov / 2),
      FIT_RADIUS / Math.sin(hFov / 2)
    );
    camera.position.z = need * 1.22;      // margin, so it is framed not crammed
    camera.updateProjectionMatrix();
  }

  function resize() {
    const w2 = innerWidth, h2 = innerHeight;
    /* zoom/monitor move fires resize with a new DPR: refresh ratio or backing stays at old resolution */
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.setSize(w2, h2, false);
    camera.aspect = w2 / h2;
    camera.fov = w2 < 720 ? 44 : 32;
    fitCamera();
    fitBackdrop();
    /* Resizing the canvas clears its drawing buffer, so it stays blank until the next draw. */
    dirty = true;
  }
  addEventListener('resize', resize, { passive: true });
  resize();

  /* ── loop ─────────────────────────────────────────────────────────
     Rendered only while the hero is on screen and the tab is visible.
     A transmissive material is expensive enough that leaving it
     running behind the rest of the page is a real battery cost. The
     same goes for a full-screen overlay (a room, the show, a fight:
     body.is-playing): on software GL the frames it drew behind the
     quiz starved the arena's timer until the dodge round never ended. */
  let visible = !document.hidden;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) dirty = true; });
  /* A restored WebGL context comes back with an empty canvas, and nothing else
     would draw it until the cube moved. */
  canvas.addEventListener('webglcontextrestored', () => { dirty = true; });

  const clock = new THREE.Clock();

  function tick() {
    requestAnimationFrame(tick);

    const act = NEU.cubeCrack.act;
    if (act) { acting = true; if (visible) drawActFrame(act, Math.min(clock.getDelta(), 1 / 30)); return; }
    if (acting) { acting = false; endAct(); }
    const t = NEU.heroT;
    if (!visible || t < 0.02 || document.body.classList.contains('is-playing')) return;
    if (NEU.kernel && NEU.kernel.current()) return;   /* any kernel scene: plat, snail, finale... never set is-playing */

    const dt = Math.min(clock.getDelta(), 1 / 30);

    /* The star canvas repaints at 10 Hz and with every scroll step. It is
       427 x 240, so it rides along with any render that happens anyway (pose
       moving or dirty), else only every STAR_IDLE_MS: a settled
       cube must not force a full transmission render for twinkle alone. A
       skipped change stays pending (starVersion not advanced). */
    const settled = !dragging && squash === 0 && NEU.heroT === lastHeroT &&
      (reduce || (spinY === 0 && velY === 0 && spinX === 0 && velX === 0 && leanX === leanTX && leanY === leanTY));
    lastHeroT = NEU.heroT;
    if (backdropTex && STARS && STARS.version !== starVersion) {
      const gapMs = performance.now() - starUploadAt;
      if (!settled || gapMs >= STAR_IDLE_MS) {
        starVersion = STARS.version;
        starUploadAt = performance.now();
        backdropTex.needsUpdate = true;
        dirty = true;
      }
    }

    if (kbHeld.l || kbHeld.r || kbHeld.u || kbHeld.d) {
      spinY += ((kbHeld.r ? 1 : 0) - (kbHeld.l ? 1 : 0)) * 1.7 * dt;
      spinX = Math.max(-0.62, Math.min(0.62, spinX + ((kbHeld.d ? 1 : 0) - (kbHeld.u ? 1 : 0)) * 0.95 * dt));
      velY = velX = 0;
      idleT = 0;
    }

    if (reduce) {
      velY = velX = 0;
      root.rotation.set(spinX, spinY, 0);
      root.position.y = 0.22; /* cue lift (pristine §2) */
      if (root.scale.x !== 1) root.scale.setScalar(1);
    } else {
      if (dragging || kbPark) { velY *= 0.86; velX *= 0.86; }
      else {
        idleT += dt;
        if (idleT > 8 && t > 0.6 && !dragging && document.body.classList.contains('is-ready')) { idleT = 0; velY -= 2.6; velX += 0.5; }
        velY += (-K * spinY - C * velY) * dt;
        velX += (-K * spinX - C * velX) * dt;
      }
      spinY += velY * dt;
      spinX += velX * dt;
      spinX = Math.max(-0.62, Math.min(0.62, spinX));

      leanX += (leanTX - leanX) * Math.min(1, dt * 5);
      leanY += (leanTY - leanY) * Math.min(1, dt * 5);

      /* Snap spring and lean to exact rest once the remaining excursion is
         under 1e-3 rad (a fifth of a pixel on screen). Without it the tail
         renders a transmission pass per frame for seconds while the pose
         crawls through float32 dust the render gate cannot call settled.
         Excursion of a spring: spin² + vel²/K (omega² = K). */
      if (!dragging) {
        if (spinY * spinY + velY * velY / K < 1e-6) { spinY = 0; velY = 0; }
        if (spinX * spinX + velX * velX / K < 1e-6) { spinX = 0; velX = 0; }
        if (Math.abs(leanTX - leanX) < 1e-3) leanX = leanTX;
        if (Math.abs(leanTY - leanY) < 1e-3) leanY = leanTY;
      }

      /* scroll turns it away and carries it up at four fifths of the page's
         own speed, so it leaves with the hero. It used to sink, and hung
         as a ghost over the next heading and the cat.
         Rides 0.22 up so the bottom rim clears the scroll cue. */
      const gone = 1 - t;
      root.rotation.y = spinY + leanY + gone * 0.55;
      root.rotation.x = spinX + leanX - gone * 0.30;
      root.position.y = 0.22 + gone * 0.68 * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.z;

      if (squash > 0) {
        squash = Math.max(0, squash - dt * 5.2);
        const s = 1 - 0.045 * Math.sin(squash * Math.PI);
        root.scale.setScalar(s);
      } else if (root.scale.x !== 1) {
        root.scale.setScalar(1);
      }
    }

    stepFloat(dt);
    stepCrack(dt);

    /* Render only when the picture can have changed: a WebGL canvas keeps
       its last frame, and an idle cube used to redraw the most expensive
       thing on the page every vsync. float32 is what the GPU gets, so an
       unchanged fround is an unchanged frame. */
    const rx = Math.fround(root.rotation.x), ry = Math.fround(root.rotation.y);
    const ry0 = Math.fround(root.position.y), sc = Math.fround(root.scale.x);
    if (!dirty && rx === lastRX && ry === lastRY && ry0 === lastPY && sc === lastS) return;
    dirty = false; lastRX = rx; lastRY = ry; lastPY = ry0; lastS = sc;
    if (crackOn) placeCrack();
    renderer.render(scene, camera);
    renderer.getContext().flush();      /* without it about one frame in a hundred went on screen with the glass missing */
  }

  /* ── diagnostics ─────────────────────────────────────────────────
     Add ?debug to the URL to get the real numbers on screen. After two
     failed guesses at why the object is not visible on a tall viewport,
     measuring beats inferring. */
  if (location.search.indexOf('debug') !== -1) {
    const dbg = document.createElement('pre');
    dbg.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;margin:0;padding:10px;' +
      'background:#000c;color:#B892FF;font:12px/1.5 ui-monospace,monospace;' +
      'white-space:pre;pointer-events:none;border:1px solid #B892FF';
    document.body.appendChild(dbg);

    const sphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), FIT_RADIUS);
    const frustum = new THREE.Frustum();

    setInterval(function () {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const vh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.z;
      const glassEl = document.getElementById('glassStage');
      dbg.textContent =
        'viewport   ' + innerWidth + ' x ' + innerHeight + '  (aspect ' + camera.aspect.toFixed(3) + ')\n' +
        'orientation' + (innerHeight > innerWidth ? ' PORTRAIT' : ' landscape') + '\n' +
        'fov        ' + camera.fov + '\n' +
        'camera z   ' + camera.position.z.toFixed(2) + '\n' +
        'view WxH   ' + (vh * camera.aspect).toFixed(2) + ' x ' + vh.toFixed(2) + '\n' +
        'object     ' + (2 * FIT_RADIUS).toFixed(2) + ' across\n' +
        'in frustum ' + frustum.intersectsSphere(sphere) + '\n' +
        'canvas     ' + (canvas as HTMLCanvasElement).width + ' x ' + (canvas as HTMLCanvasElement).height + '\n' +
        'renderer   ' + (renderer.getContext() ? 'webgl ok' : 'NO CONTEXT') + '\n' +
        'heroT      ' + (NEU.heroT === undefined ? '-' : NEU.heroT.toFixed(3)) + '\n' +
        'glass op   ' + (glassEl ? (glassEl.style.opacity || 'unset') : 'no element') + '\n' +
        'body class ' + document.body.className + '\n' +
        'drawcalls  ' + renderer.info.render.calls + '  tris ' + renderer.info.render.triangles;
    }, 250);
  }

  /* Compile every program before the first frame (ultraplan A10). The
     first render of a transmissive material compiles its shaders on the
     main thread, and a lab run measured that as a 1.7–4.4s long task in
     the middle of boot (zero long tasks with WebGL off). compileAsync
     uses KHR_parallel_shader_compile where the GPU offers it, so the boot
     card keeps animating while the driver works; anything else falls
     back to compiling on the first frame, exactly as before. The lab
     measurement was software GL, which has no parallel compile, so it
     could not show the gain — that needs a real GPU (ledger 2026-10-23). */
  /* Released from start(), after compileAsync settles and the first
     tick has had its chance to render — not from inside the loop,
     which early-returns when the hero is off screen (a visitor on a
     restored scroll position must not wait for a render that never
     runs), and not on a bare rAF, which fired while compilation was
     still pending and lifted the boot card onto a blank canvas. */
  const start = () => { try { tick(); } finally { NEU.fireReady(); } };
  /* A shader drawn into a target is another shader than the one drawn to the page: the room
     behind the glass and what the glass refracts need theirs beforehand too, or each of those
     two passes blocks the boot for a quarter of a second. */
  const offscreen = (what: any) => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    renderer.setRenderTarget(target);
    try { return renderer.compileAsync(what, camera); } finally { renderer.setRenderTarget(null); target.dispose(); }
  };
  (async () => {
    try { await offscreen(room); } catch (e) { /* it compiles when it is drawn */ }
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();   // the generator's scratch targets are dead weight now
    root.remove(shell);   /* the glass itself is never drawn into its own background */
    let behind;
    try { behind = offscreen(scene); } finally { root.add(shell); }
    await Promise.all([behind, renderer.compileAsync(scene, camera)]);
  })().then(start, start);
}
