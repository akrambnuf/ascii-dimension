/* offline cache. Bump VERSION when files change. */
const VERSION = 'ascii-dimension-v2';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/core.js', 'js/audio.js', 'js/engine.js', 'js/level.js', 'js/game.js', 'js/draw.js', 'js/ui.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
