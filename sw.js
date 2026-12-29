// Changer VERSION à chaque mise en ligne d'une nouvelle version.
const VERSION = 'ene10-15';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'paie.js', 'fiches.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== VERSION).map(n => caches.delete(n))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
