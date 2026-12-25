const scope = new URL(self.registration.scope);
const cachePrefix = 'tempomark-' + encodeURIComponent(scope.pathname) + '-';
const cacheName = cachePrefix + '608d0c6acb48444a';
const files = ["LICENSE.txt","app-icon.png","click.wav","icons/icon-192.png","icons/icon-512.png","index.html","licenses/fflate.txt","licenses/tabler-icons.txt","manifest.webmanifest","renderer.js","renderer.js.LEGAL.txt","style.css","web.css","worker.js"];
const assetURLs = new Set(files.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assetURLs])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith(cachePrefix) && name !== cacheName).map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const key = request.mode === 'navigate' ? new URL('index.html', scope).href : url.href;
  if (!assetURLs.has(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(request)));
});
