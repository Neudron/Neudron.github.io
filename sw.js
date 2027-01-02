/* Service worker: passthrough in dev, versioned precache + runtime cache in prod. */
const SW_VERSION = '__NEU_SW_VERSION__';
const PRECACHE = /*__NEU_SW_PRECACHE__*/[];
const IS_DEV = SW_VERSION === '__NEU_' + 'SW_VERSION__';
const CACHE_NAME = 'neu-' + SW_VERSION;
const NAV_TIMEOUT_MS = 2500;
const IMMUTABLE_RE = /^\/(?:assets|css)\/.*\.[a-zA-Z0-9]{6,}\.(?:js|css)$/;
const CHUNK_RE = /^\/assets\/(?:scene-chunk|shared)-/;
const STATIC_PREFIXES = ['/img/', '/audio/'];
const STATIC_EXACT = new Set(['/manifest.json', '/apple-touch-icon.png', '/icon-512.png', '/og.png']);
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

self.addEventListener('install', (e) => {
  if (IS_DEV) {
    self.skipWaiting();
    return;
  }
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  if (IS_DEV) {
    e.waitUntil(self.clients.claim());
    return;
  }
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('neu-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  if (IS_DEV) return;
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.pathname.startsWith('/__reload') || url.pathname.endsWith('.map')) return;

  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin && req.mode === 'navigate') {
    let settleBg = () => {};
    e.waitUntil(new Promise((r) => { settleBg = r; }));
    e.respondWith((async () => {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), NAV_TIMEOUT_MS);
      try {
        const res = await fetch(req, { signal: ac.signal });
        clearTimeout(timer);
        if (res && res.status === 200 && (url.pathname === '/' || url.pathname === '/index.html')) {
          const copy = res.clone();
          caches.open(CACHE_NAME)
            .then((c) => c.put('./index.html', copy))
            .catch(() => {})
            .finally(settleBg);
        } else {
          settleBg();
        }
        return res;
      } catch {
        clearTimeout(timer);
        settleBg();
        return (await caches.match('./index.html')) ||
          (await caches.match(req)) ||
          new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }

  if (sameOrigin && (IMMUTABLE_RE.test(url.pathname) || CHUNK_RE.test(url.pathname))) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.status === 200) {
        await cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    })());
    return;
  }

  const isStatic = sameOrigin && (
    STATIC_EXACT.has(url.pathname) ||
    STATIC_PREFIXES.some((p) => url.pathname.startsWith(p))
  );
  if (isStatic || FONT_HOSTS.has(url.hostname)) {
    const cacheP = caches.open(CACHE_NAME);
    const updateP = fetch(req).then((res) => {
      if (res && (res.status === 200 || res.type === 'opaque')) {
        return cacheP.then((c) => c.put(req, res.clone())).then(() => res, () => res);
      }
      return res;
    });
    e.waitUntil(updateP.catch(() => {}));
    e.respondWith(
      cacheP.then((c) => c.match(req)).then((cached) => cached || updateP)
    );
  }
});
