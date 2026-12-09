/**
 * HUSHWORD - SERVICE WORKER (OFFLINE PWA ENGINE)
 */

const CACHE_NAME = 'hushword-cache-v1';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './i18n.js',
  './cards_tr.js',
  './cards_en.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// 1. Install: Precache all static assets and activate the new Service Worker immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(() => self.skipWaiting())
  );
});

// 2. Activate: Remove outdated cache versions and take control of all open clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// 3. Fetch interception
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Handle only same-origin HTTP/HTTPS requests
  if (!event.request.url.startsWith('http')) return;
  if (new URL(event.request.url).origin !== self.location.origin) return;

  const isNavigation = event.request.mode === 'navigate' ||
                       (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html'));

  // A. HTML / Navigation requests: Network-First (always fetch the latest UI when online, fall back to cache offline)
  if (isNavigation) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // B. Static assets (CSS, JS, icons, card decks): Stale-While-Revalidate (serve from cache quickly, update in background)
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // Silently ignore network errors when offline; cachedResponse is already returned if available
        });

      return cachedResponse || fetchPromise;
    })
  );
});
