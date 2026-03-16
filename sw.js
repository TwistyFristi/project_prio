// Projectprioritering Scoringstool — Service Worker
// Cache-first strategy for full offline support

const CACHE_NAME = 'prioritering-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg'
];

// ── Install: pre-cache all app shell assets ──────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('[SW] Pre-caching app shell');
      return cache.addAll(ASSETS);
    })
  );
  // Activate immediately without waiting for old clients to close
  self.skipWaiting();
});

// ── Activate: clean up old caches ────────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          })
      )
    )
  );
  // Take control of all open clients immediately
  self.clients.claim();
});

// ── Fetch: cache-first, fall back to network ──────────────────────────────────
self.addEventListener('fetch', event => {
  // Only handle GET requests for same-origin or app assets
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(event.request);
      if (cached) {
        // Serve from cache, refresh in background (stale-while-revalidate)
        fetch(event.request)
          .then(fresh => {
            if (fresh && fresh.status === 200) {
              cache.put(event.request, fresh.clone());
            }
          })
          .catch(() => {/* offline — skip refresh */});
        return cached;
      }

      // Not in cache — try network and cache result
      try {
        const response = await fetch(event.request);
        if (response && response.status === 200) {
          cache.put(event.request, response.clone());
        }
        return response;
      } catch {
        // Network failed and nothing cached — return offline fallback
        const offlineFallback = await cache.match('./index.html');
        return offlineFallback || new Response('Offline — start the app first while connected.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain' }
        });
      }
    })
  );
});
