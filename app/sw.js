const CACHE = 'anlage-app-v16';
const ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/calc.js', './js/store.js', './js/etfs.js', './js/csv.js', './js/delight.js', './js/ideas.js', './js/genius.js', './js/genius-ui.js', './js/bl.js',
  './js/version.js', './js/analyse.js', './js/analyse-ui.js', './js/kurse.js', './js/dropbox-sync.js', './js/entdecken.js', './js/entdecken-ui.js', './js/routes.js', './js/heute.js', './js/migrate.js', './js/sitemap.js', './js/saxo-pdf.js', './js/depot-analyse.js',
  './data/ideas.json', './data/etf-universum.json', './data/lagebild-2026-12.json', './data/bl-annahmen-2026-12.json', './data/fundament-2026-12.json', './data/etf-lookthrough-2026-12.json', './data/stress-szenarien-2026-12.json', './data/entdecken-2026-12.json', './data/depot-analyse-2026-12.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/maskable-512.png',
  './fonts/is-400.woff2', './fonts/is-500.woff2', './fonts/is-600.woff2', './fonts/is-400-ext.woff2', './fonts/is-600-ext.woff2',
  './fonts/fr-500.woff2', './fonts/fr-600.woff2', './fonts/fr-500-ext.woff2', './fonts/fr-600-ext.woff2'
];
self.addEventListener('install', e => {
  const base = new URL('./', self.location);
  const urls = ASSETS.map(p => new URL(p, base).href);
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(urls)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // version.json nie aus dem Cache: damit ein alter Dienst eine neue Version erkennt
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('version.json')) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match(new URL('./index.html', new URL('./', self.location))))));
});
