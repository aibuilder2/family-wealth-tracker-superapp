// Offline-First App Shell + Network-First Navigation Service Worker for Family Wealth App
// Keeps all UI/routes working offline while ensuring live updates deploy automatically when online.

const SHELL_CACHE = 'fwa-shell-v2';
const RUNTIME_CACHE = 'fwa-runtime-v2';

// Core app routes & shell assets to pre-cache silently on install for offline launch
const PRECACHE_ROUTES = [
  '/home',
  '/money',
  '/money/add',
  '/family',
  '/family/hisab',
  '/family/tree',
  '/medical',
  '/vault',
  '/reminders',
  '/rentals',
  '/business',
  '/wealth',
  '/analytics',
  '/settings',
  '/manifest.webmanifest',
  '/icon',
  '/favicon.ico',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(SHELL_CACHE);
        await Promise.allSettled(
          PRECACHE_ROUTES.map(async (url) => {
            try {
              const res = await fetch(url, { cache: 'reload' });
              if (res && res.ok) {
                await cache.put(url, res);
              }
            } catch (_) {
              // Ignore individual offline/redirect failure during background install
            }
          })
        );
      } catch (_) {}
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache version check or dynamic server API routes (e.g. live stocks, upload)
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Static Next.js immutable chunks & icons: Cache-first with background refresh
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/icon' ||
    url.pathname === '/favicon.ico' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Page navigations AND Next.js client-side RSC transitions (_rsc=...): Network-first, cache fallback when offline
  const isRscOrNext = url.searchParams.has('_rsc') || url.pathname.startsWith('/_next/');
  if (request.mode === 'navigate' || isRscOrNext) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            const targetCache = request.mode === 'navigate' ? SHELL_CACHE : RUNTIME_CACHE;
            caches.open(targetCache).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          // Exact match first, then path without search params, then /home offline shell
          const exact = await caches.match(request);
          if (exact) return exact;
          if (request.mode === 'navigate') {
            const pathMatch = await caches.match(url.pathname);
            if (pathMatch) return pathMatch;
            const homeFallback = await caches.match('/home');
            if (homeFallback) return homeFallback;
          }
          return new Response('Offline — कृपया इंटरनेट कनेक्शन जांचें।', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
  }
});
