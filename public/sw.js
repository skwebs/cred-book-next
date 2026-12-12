/* Cred-Book PWA worker. API responses and private records are deliberately never cached. */
const APP_BASE = new URL('./', self.registration.scope).pathname;
const CACHE_NAME = 'card-ledger-shell-v6';
const SHELL = [APP_BASE, `${APP_BASE}manifest.webmanifest`, `${APP_BASE}icons/icon-192.png`, `${APP_BASE}icons/icon-512.png`];

function cacheResponse(cache, key, response) {
  if (!response || !response.ok) return Promise.resolve();

  // Cache writes are best-effort and must never prevent a response reaching
  // the page. Clone synchronously before any other consumer can read it.
  try {
    return cache.put(key, response.clone()).catch((error) => {
      console.warn('Service worker cache write failed.', error);
    });
  } catch (error) {
    console.warn('Service worker skipped an uncloneable response.', error);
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
    const responsePromise = fetch(request).then(async (response) => {
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cacheResponse(cache, APP_BASE, response);
      }
      return response;
    });

    // Register the lifetime promise synchronously while handling the event.
    event.waitUntil(responsePromise.then(() => undefined).catch(() => undefined));
    event.respondWith(
      responsePromise.catch(async () => (await caches.match(APP_BASE)) || Response.error())
    );
    return;
  }

  if (/\.(?:js|css|png|svg|webmanifest|woff2?)$/i.test(url.pathname)) {
    const work = caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request).then(async (response) => {
        if (response.ok) await cacheResponse(cache, request, response);
        return response;
      }).catch(() => cached || Response.error());

      return { cached, network };
    });

    // Start stale-while-revalidate without calling waitUntil after an await.
    event.waitUntil(work.then(({ network }) => network).then(() => undefined).catch(() => undefined));
    event.respondWith(
      work.then(({ cached, network }) => cached || network)
        .catch(() => fetch(request).catch(() => Response.error()))
    );
  }
});
