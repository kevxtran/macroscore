/* Offline copy of the app's own files. Never sees or stores diary data. VERSION and FILES are filled in by build_site.sh. */
const VERSION = '__VERSION__', FILES = [/*FILES*/];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('steady-plate-') && k !== VERSION).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => await c.match(e.request.mode === 'navigate' ? './' : e.request) || fetch(e.request)));
});
