// Önbellek öncelikli service worker. Dosya değişince VERSION artırılır (js/config.js ile aynı).
const VERSION = '1.0.2';
const CACHE = `degisim-${VERSION}`;
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/config.js',
  'js/core/calc.js', 'js/core/schema.js',
  'js/db/idb.js', 'js/db/store.js',
  'js/features/achievements.js', 'js/features/backup.js', 'js/features/calories.js', 'js/features/camera.js',
  'js/features/gallery.js', 'js/features/home.js', 'js/features/lock.js', 'js/features/measures.js',
  'js/features/onboarding.js', 'js/features/settings.js', 'js/features/weight.js',
  'js/ui/chart.js', 'js/ui/dom.js', 'js/ui/image.js', 'js/ui/theme.js',
  'js/lib/fflate.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('degisim-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c =>
    await c.match(e.request, { ignoreSearch: true })
    ?? (e.request.mode === 'navigate' ? await c.match('index.html') : undefined)
    ?? fetch(e.request)));
});
