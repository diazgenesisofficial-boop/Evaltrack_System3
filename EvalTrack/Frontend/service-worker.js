const CACHE_NAME = 'evaltrack-cache-v2';
const PRECACHE_URLS = [
  './app.js',
  './manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.map(key => { if (key !== CACHE_NAME) return caches.delete(key); })
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip cross-origin requests (e.g., CDN fonts, API calls to different port)
  if (url.origin !== self.location.origin) return;

  // Skip API calls (anything going to port 3000 or /api/ paths)
  if (url.port === '3000' || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request, { redirect: 'error' }).then(response => {
        // Only cache successful, same-origin, basic responses — never redirects
        if (!response || response.status !== 200 || response.type !== 'basic') return response;
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone));
        return response;
      }).catch(() => {
        // Network failure — just return nothing (don't fake a 200 redirect)
        return new Response('', { status: 408, statusText: 'Network timeout' });
      });
    })
  );
});

