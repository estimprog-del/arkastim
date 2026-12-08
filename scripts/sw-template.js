/* ARKASTIM · Service Worker personalizado.
 * Generado automáticamente por scripts/generate-sw.mjs durante el build.
 * Importante: NO llama a skipWaiting() al instalar. La actualización se aplica
 * únicamente cuando la app (en la pantalla MENU) envía el mensaje SKIP_WAITING.
 */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE_NAME = `arkastim-${VERSION}`;
const BASE = '/arkastim/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => undefined),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('arkastim-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
            return response;
          }
          return caches.match(`${BASE}index.html`).then((cached) => cached || response);
        })
        .catch(() =>
          caches
            .match(`${BASE}index.html`)
            .then((cached) => cached || caches.match(BASE))
            .then((cached) => cached || Response.error()),
        ),
    );
    return;
  }

  if (PRECACHE.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
