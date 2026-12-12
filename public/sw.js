/* Cred-Book PWA worker. API responses and private records are deliberately never cached. */
const APP_BASE = new URL('./', self.registration.scope).pathname;
const CACHE_NAME = 'card-ledger-shell-v6';
const SHELL = [APP_BASE, `${APP_BASE}manifest.webmanifest`, `${APP_BASE}icons/icon-192.png`, `${APP_BASE}icons/icon-512.png`];

function cacheResponse(cache, key, response) {
  if (!response || !response.ok) return Promise.resolve();

  // A response may already have been consumed by the browser or another
  // handler. Cache failures must never break the response delivered to the app.
  try {
    const copy = response.clone();
    return cache.put(key, copy).catch(() => undefined);
  } catch (error) {
    console.warn('Service worker skipped an uncacheable response.', error);
    return Promise.resolve();
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('card-ledger-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(APP_BASE) || url.pathname === `${APP_BASE}api` || url.pathname.startsWith(`${APP_BASE}api/`)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const cacheWrite = caches.open(CACHE_NAME)
              .then((cache) => cacheResponse(cache, APP_BASE, response));
            event.waitUntil(cacheWrite);
          }
          return response;
        })
        .catch(async () => (await caches.match(APP_BASE)) || Response.error())
    );
    return;
  }

  if (/\\.(?:js|css|png|svg|webmanifest|woff2?)$/i.test(url.pathname)) {
    // Stale-while-revalidate: return a cached asset immediately while
    // refreshing it in the background. A cache failure is non-fatal.
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const cacheWrite = cacheResponse(cache, request, response);
              event.waitUntil(cacheWrite);
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || network;
      })
    );
  }
});
