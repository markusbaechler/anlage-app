const CACHE = 'anlage-app-v3';
const ASSETS = ['./', './index.html', './styles.css', './manifest.webmanifest', './js/app.js', './js/calc.js', './js/store.js', './js/etfs.js', './js/csv.js', './js/demo.js', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/maskable-512.png'];
self.addEventListener('install', e => {
  const base = new URL('./', self.location);
  const urls = ASSETS.map(p => new URL(p, base).href);
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(urls)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match(new URL('./index.html', new URL('./', self.location))))));
});
