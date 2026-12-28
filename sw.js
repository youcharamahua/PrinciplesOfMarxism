'use strict';

const CACHE_PREFIX = 'mayuan-shouji-';
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/style.css',
  './assets/app.js',
  './assets/course.js',
  './assets/mark.svg',
  './assets/marx.webp',
  './assets/vignettes.webp',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './vendor/icons.js',
  './vendor/markdown-it.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    const scopePath = new URL('./', self.registration.scope).pathname;
    const indexPath = new URL('./index.html', self.registration.scope).pathname;
    if (url.pathname !== scopePath && url.pathname !== indexPath) return;

    event.respondWith(
      fetch(request)
        .then(async response => {
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (
            response.ok &&
            response.type === 'basic' &&
            !response.redirected &&
            contentType.includes('text/html')
          ) {
            try {
              const cache = await caches.open(CACHE_NAME);
              await cache.put('./index.html', response.clone());
            } catch {}
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const networkFetch = fetch(request)
        .then(response => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      return networkFetch;
    })
  );
});
