// This is a basic service worker for PWA functionality.
// In a real-world Next.js app, you'd typically use a library like @ducanh2912/next-pwa to handle this.

const CACHE_NAME = 'ju-polymers-pwa-cache-v1';
const urlsToCache = [
  '/',
  // Add other important assets here to be cached on install
  // For example: '/_next/static/...', '/images/logo.svg', etc.
];

self.addEventListener('install', event => {
  console.log('Service worker installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Opened cache');
        return cache.addAll(urlsToCache);
      })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  console.log('Service worker activating...');
  // Clean up old caches
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  return self.clients.claim();
});

self.addEventListener('fetch', event => {
  // Use a network-first strategy
  event.respondWith(
    fetch(event.request)
      .catch(() => {
        // If the network fails, try to serve from the cache
        return caches.match(event.request);
      })
  );
});
