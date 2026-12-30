/* Storage. In a browser: this device's IndexedDB. In the iPhone app: files on the phone, through the native bridge.
   Nothing is sent anywhere. The first version kept the owner's diary in the artifact database; old() brings it over. */
(function () {
  'use strict';
  const merge = (a, b) => { const o = { ...a }; for (const k in b) { const v = b[k]; o[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(o[k] && typeof o[k] === 'object' ? o[k] : {}, v) : v; } return o; };
  const Store = { mode: null, hosted: !!window.claude?.use, data: { days: {}, foods: {}, programs: {}, me: {} }, since: null, old: null };
  let changed = () => {}, failed = () => {};
  const chains = {};
  const NAMES = ['days', 'foods', 'programs'];
  /* This device's own database: one record per document, keyed "collection/id". */
  const old = c => { try { return JSON.parse(localStorage.getItem('steady-plate.' + c)) || {}; } catch { return {}; } };
  let idb, tabs;
  const once = work => new Promise((ok, no) => { const t = idb.transaction('docs', 'readwrite', { durability: 'strict' }); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); work(t.objectStore('docs')); });
  const connect = async () => { idb = await new Promise((ok, no) => { const r = indexedDB.open('steady-plate', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error); }); idb.onversionchange = () => idb.close(); };
  /* A phone may cut the connection while the app is in the background. Then it is opened anew and the write is repeated once. */
  const tx = work => once(work).catch(async e => { if (e?.name === 'QuotaExceededError') throw e; await connect(); return once(work); });
  async function openLocal() {
    await connect();
    const read = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }), st = idb.transaction('docs').objectStore('docs');
    const [keys, vals] = await Promise.all([read(st.getAllKeys()), read(st.getAll())]);
    const put = (k, v) => { const i = k.indexOf('/'); Store.data[k.slice(0, i)][k.slice(i + 1)] = v; };
    keys.forEach((k, i) => put(k, vals[i]));
    if (!keys.length) { // carry over an earlier localStorage diary
      const l = []; for (const c of [...NAMES, 'me']) for (const [id, v] of Object.entries(old(c))) l.push([c + '/' + id, v]);
      if (l.length) { await tx(o => l.forEach(([k, v]) => o.put(v, k))); l.forEach(x => put(...x)); for (const c of [...NAMES, 'me']) localStorage.removeItem('steady-plate.' + c); }
    }
    if (window.BroadcastChannel) { tabs = new BroadcastChannel('steady-plate'); tabs.onmessage = ({ data: m }) => { if (m.erased) return location.reload(); Store.data[m.c] = { ...Store.data[m.c] }; if (m.v) Store.data[m.c][m.id] = m.v; else delete Store.data[m.c][m.id]; changed(); }; }
  }
  Store.keep = async () => { try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; } };
  Store.erase = async () => { await tx(o => o.clear()); tabs?.postMessage({ erased: true }); };
  const native = window.webkit?.messageHandlers?.plate; // only inside the iPhone app
  Store.init = async function ({ onChange, onError, since }) {
    changed = onChange; failed = onError; Store.since = since;
    if (native) {
      Store.mode = 'native';
      try { for (const c of [...NAMES, 'me']) { const t = await native.postMessage({ op: 'load', name: c }); Store.data[c] = t ? JSON.parse(t) : {}; } }
      catch { return failed({ code: 'native_read' }); } // never start empty over data that exists
      return changed(true);
    }
    Store.mode = 'local';
    try { await openLocal(); } catch { return failed({ code: 'local_read' }); }
    changed(true);
    if (Store.hosted) findOld().catch(() => { });
  };
  async function findOld() {
    const user = await claude.use('user'); if (!await user?.isOwner()) return;
    const id = await user.id(), db = id && await claude.use('db'); if (!db) return;
    const base = 'data/users/' + id, prof = await db.doc(base + '/profile').get(); if (!prof.exists) return;
    const l = [['me', 'profile', prof.data(), db.doc(base + '/profile')]];
    for (const c of NAMES) { const s = await db.collection(base + '/lists/' + c).limit(1000).get(); if (s.metadata.fromCache) return; for (const d of s.docs) l.push([c, d.id, d.data(), db.doc(base + '/lists/' + c + '/' + d.id)]); }
    let moved = false;
    if (!Store.data.me.profile && l.some(x => x[0] === 'programs')) { // only into an empty device
      const v = l.map(([c, i, d]) => [c, i, JSON.parse(JSON.stringify(d))]);
      await tx(o => v.forEach(([c, i, d]) => o.put(d, c + '/' + i))); for (const [c, i, d] of v) Store.data[c] = { ...Store.data[c], [i]: d }; moved = true;
    }
    Store.old = { count: l.length, remove: async () => { for (const x of l.reverse()) await x[3].delete(); Store.old = null; } }; // profile last
    changed(moved);
  }
  /* One write at a time per document; the screen updates at once. */
  function write(c, id, next) {
    Store.data[c] = { ...Store.data[c] };
    if (next) Store.data[c][id] = next; else delete Store.data[c][id];
    changed();
    if (Store.mode === 'native') { // whole collection per file, written one at a time, newest content last
      return chains[c] = (chains[c] || Promise.resolve()).then(async () => {
        try { await native.postMessage({ op: 'save', name: c, text: JSON.stringify(Store.data[c]) }); return true; } catch { failed({ code: 'write' }); return false; }
      });
    }
    return tx(o => next ? o.put(next, c + '/' + id) : o.delete(c + '/' + id)).then(() => { tabs?.postMessage({ c, id, v: next }); return true; }, () => { failed({ code: 'local_full' }); return false; });
  }
  Store.set = (c, id, v) => write(c, id, v);
  Store.del = (c, id) => write(c, id, null);
  Store.patchDay = (date, patch) => {
    const cur = Store.data.days[date], next = merge(cur || { date, entries: {} }, patch);
    return write('days', date, next);
  };
  Store.all = async () => Store.data;
  window.Store = Store;
})();
