// Changer VERSION à chaque mise en ligne d'une nouvelle version.
const VERSION = 'ene10-29';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'paie.js', 'fiches.js', 'app.js', 'visite.js', 'planning.js', 'formulaire.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== VERSION && n !== 'ene10-agenda').map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(m.title || 'ENE10', { body: m.body || '', icon: 'icon-180.png', data: m.url || './' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window' }).then(list => list.length ? list[0].navigate(url).then(c => c && c.focus()) : clients.openWindow(url)));
});
