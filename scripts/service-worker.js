// scripts/build.js supplies version and integrity. Let existing tabs finish
// before activating a new build so calls keep their matching media worker.
const prefix = 'wormhole-rtc-shell-';
const cacheName = prefix + version;
const resources = new Map(Object.entries(integrity).map(([path, hash]) =>
  [new URL(path, self.location.origin).href, hash]));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    Array.from(resources, ([url, hash]) => new Request(url, {
      integrity: hash, cache: 'reload', redirect: 'error', credentials: 'omit',
    }))
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith(prefix) && name !== cacheName)
    .map(name => caches.delete(name)))));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !resources.has(request.url) || request.headers.has('range')) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(request)) || fetch(request)));
});
