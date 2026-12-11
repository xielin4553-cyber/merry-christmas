'use strict';
// Immutable source version; caches are isolated by this app's deployment scope.
const SOURCE_HASH = '52c5ebcc78afd2622f4085c808f2a55c8947bd03aae00da100c79f2ae8bdb23e';
const APP_BASE = new URL('./', self.registration.scope);
const CACHE_PREFIX = 'merry-christmas-pwa-' + encodeURIComponent(APP_BASE.pathname) + '-';
const CACHE_NAME = CACHE_PREFIX + SOURCE_HASH + '-github-flat-v1';
const INDEX_URL = new URL('index.html', APP_BASE).href;
const REQUIRED_URLS = [
  'index.html', 'manifest.json',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'
].map(path => new URL(path, APP_BASE).href);
const REQUIRED = new Set(REQUIRED_URLS);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(REQUIRED_URLS.map(url => new Request(url, {
      cache: 'reload', credentials: 'same-origin', mode: 'same-origin', redirect: 'error'
    })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== APP_BASE.origin || !url.pathname.startsWith(APP_BASE.pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      // This edition is immutable. Keep the installed gift if a temporary
      // tunnel later serves a 200-status expiry/screening page in its place.
      const installed = await cache.match(INDEX_URL);
      if (installed) return installed;
      try {
        const response = await fetch(request);
        if (response.ok) {
          // Only the real app document can refresh our canonical navigation fallback.
          const responseURL = new URL(response.url);
          const isAppPath = path => path === APP_BASE.pathname || path === new URL(INDEX_URL).pathname;
          if (isAppPath(url.pathname) && response.type !== 'opaque' &&
              responseURL.origin === APP_BASE.origin && isAppPath(responseURL.pathname)) {
            await cache.put(INDEX_URL, response.clone());
          }
          return response;
        }
        return (await cache.match(INDEX_URL)) || response;
      } catch (error) {
        const fallback = await cache.match(INDEX_URL);
        if (fallback) return fallback;
        throw error;
      }
    })());
    return;
  }
  // All photo, music and font data are embedded in index.html. Never cache other URLs.
  if (!REQUIRED.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type !== 'opaque' && response.url === url.href) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
