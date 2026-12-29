/* Offline copy of the app's own files. Never sees or stores diary data. VERSION and FILES are filled in by build_site.sh. */
const VERSION = '__VERSION__', FILES = [/*FILES*/];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('steady-plate-') && k !== VERSION).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => await c.match(e.request.mode === 'navigate' ? './' : e.request) || fetch(e.request)));
});

/* Notifications from friends. The push carries nothing, so the message is fetched and decrypted here, on the device. */
importScripts('crypt.js');
const TEXT = {
  en: { recipe: '{0} sent you a recipe', food: '{0} sent you a food', more: '{0}, and {1} more', invite: 'Your invitation was accepted', open: 'Open MacroScore to connect.', friend: 'You are now connected with {0}', any: 'Something new from a friend', see: 'Open MacroScore to see it.', on: 'Notifications are on', ok: 'You will hear from MacroScore when a friend sends you something.' },
  de: { recipe: '{0} hat dir ein Rezept gesendet', food: '{0} hat dir ein Lebensmittel gesendet', more: '{0} und {1} weitere', invite: 'Deine Einladung wurde angenommen', open: 'Öffne MacroScore, um dich zu verbinden.', friend: 'Du bist jetzt mit {0} verbunden', any: 'Neues von einem Freund', see: 'Öffne MacroScore, um es zu sehen.', on: 'Benachrichtigungen sind an', ok: 'MacroScore meldet sich, wenn dir ein Freund etwas sendet.' }
};
const diary = () => new Promise((ok, no) => { const r = indexedDB.open('steady-plate', 1); r.onupgradeneeded = () => r.transaction.abort(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function doc(id, value) { const db = await diary(); try { return await new Promise((ok, no) => { const t = db.transaction('docs', value ? 'readwrite' : 'readonly'), q = value ? t.objectStore('docs').put(value, 'me/' + id) : t.objectStore('docs').get('me/' + id); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } }
async function compose(T) {
  const me = await doc('social'), push = await doc('push'); if (!me) return null;
  const l = await (await Crypt.call('GET', me.box, me.secret)).json(), fill = (t, ...v) => t.replace(/\{(\d)\}/g, (_, i) => v[i]);
  for (const m of [...l].reverse()) try { // the newest one that can be read
    if (JSON.parse(m.body)[0] === 'h') return { title: T.invite, body: T.open, data: {}, tag: 'pair' };
    const x = await Crypt.read(me, m); if (!x) continue; if (x.o.t === 'welcome') return { title: fill(T.friend, x.friend.name), body: '', data: {}, tag: 'pair' };
    if (x.o.t === 'item') { const name = Crypt.text(x.o.d[1], 80), n = l.length - 1; if (name) return { title: fill(x.o.d[0] === 2 ? T.food : T.recipe, x.friend.name), body: n ? fill(T.more, name, n) : name, data: { m: m.id }, tag: 'item' + m.id }; }
  } catch { }
  return push && Date.now() - push.at < 60000 ? { title: T.on, body: T.ok, data: {}, tag: 'on' } : null;
}
self.addEventListener('push', e => e.waitUntil((async () => {
  let T = /^de/i.test(navigator.language) ? TEXT.de : TEXT.en, n = null; try { const p = await doc('prefs'); if (p?.lang) T = TEXT[p.lang] || T; } catch { }
  try { n = await Promise.race([compose(T), new Promise(r => setTimeout(r, 7000))]); } catch { } n ||= { title: T.any, body: T.see, data: {}, tag: 'any' }; // something must always be shown
  await self.registration.showNotification(n.title, { body: n.body, data: n.data, tag: n.tag, icon: 'icon-192.png', badge: 'icon-192.png' });
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ news: true });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => {
  const m = e.notification.data?.m || 0; try { await doc('open', { m, at: Date.now() }); } catch { } // read by the app when it starts
  const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope)); if (c) { c.postMessage({ open: m }); await c.focus().catch(() => { }); } else await self.clients.openWindow('./');
})()); });
