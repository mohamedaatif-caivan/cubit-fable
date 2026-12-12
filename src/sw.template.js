// Cubit service worker (generated at build time from src/sw.template.js).
// Precaches the whole app so it works with no signal. A new build has a new
// VERSION: it installs in the background and waits until the user accepts it.

const VERSION = '__VERSION__';
const CACHE = 'cubit-' + VERSION;
const FILES = '__FILES__';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('cubit-') && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (request.mode === 'navigate') {
        const page = await cache.match('./index.html', { ignoreVary: true });
        if (page) return page;
      }
      // ignoreVary: a host may send "Vary" headers that would stop a cached file matching.
      const hit = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      try {
        return await fetch(request);
      } catch (err) {
        const page = request.mode === 'navigate' ? await cache.match('./index.html', { ignoreVary: true }) : null;
        if (page) return page;
        throw err;
      }
    })(),
  );
});
