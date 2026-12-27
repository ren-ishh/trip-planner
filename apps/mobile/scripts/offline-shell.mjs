export function createOfflineWorker(version, publicPaths, ocrPaths) {
// Only published static files are cached. User documents, group requests and
// the external worker API are never stored in the service worker cache.
return `
const cacheName = 'wayfinder-shell-${version}';
const assets = ${JSON.stringify(publicPaths)};
const paths = new Set(assets);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  // Take control of the first online visit after its shell is cached. Without
  // this, dynamic OCR modules on that initial tab bypass the offline cache.
  // No skipWaiting: updated workers still wait for older app tabs to close.
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith('wayfinder-shell-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    if (url.pathname === '/' || /^\\/(trip\\/|explore$|vault$|checklist$)/.test(url.pathname)) {
      event.respondWith(fetch(req).catch(() => caches.open(cacheName).then(cache => cache.match('/index.html'))));
    }
    return;
  }
  if (url.pathname.startsWith('/ocr/') && !url.search) {
    const allowed = ${JSON.stringify(ocrPaths)};
    if (!allowed.includes(url.pathname)) return;
    event.respondWith(caches.open(cacheName).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const response = await fetch(req);
      if (response.ok) await cache.put(req,response.clone()).catch(()=>{});
      return response;
    }));
    return;
  }
  if (!paths.has(url.pathname) || url.search) return;
  if (url.pathname === '/index.html') return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(req).then(hit => hit || fetch(req))));
});
`;
}
