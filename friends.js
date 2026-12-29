/* Sharing between paired friends. Everything is encrypted on this device; the server (server/) only passes it on.
   Pairing: an invitation carries this device's address, public key and a one-time secret. The friend answers with their own,
   encrypted, and both sides then hold a private write token for each other's mailbox. */
(function () {
  'use strict';
  const { SERVER, S, curve, enc, dec, b64, un64, sha, text, call, priv, secret, seal, unseal, read } = Crypt, WEEK = 7 * 864e5;
  const rand = n => b64(crypto.getRandomValues(new Uint8Array(n)));
  const me = () => Store.data.me.social || null, isId = v => /^[\w-]{43}$/.test(v), isKey = v => /^[\w-]{87}$/.test(v), isToken = v => /^[\w-]{20,100}$/.test(v);
  const update = work => { const s = JSON.parse(JSON.stringify(me())); work(s); return Store.set('me', 'social', s); };
  let news = () => { };

  /* Tells the server who may write to this mailbox. Also creates the mailbox, or brings back one that expired. */
  async function sync() { const s = me(), now = Date.now(), l = []; for (const f of Object.values(s.friends)) l.push([await sha(f.recv), 0]); for (const [k, until] of Object.entries(s.invites)) if (until > now) l.push([await sha(await sha('send ' + k)), until]); await call('PUT', s.box, s.secret, JSON.stringify(l)); }
  async function on(name) {
    const k = await S.generateKey(curve, true, ['deriveBits']), own = rand(32), s = { name: text(name), secret: own, box: await sha(own), key: await S.exportKey('jwk', k.privateKey), pub: b64(await S.exportKey('raw', k.publicKey)), friends: {}, invites: {}, inbox: {} };
    await Store.set('me', 'social', s); try { await sync(); } catch (e) { await Store.del('me', 'social'); throw e; }
  }
  async function off() { const s = me(); if (!s) return; await quiet().catch(() => { }); await call('DELETE', s.box, s.secret); await Store.del('me', 'social'); }
  async function invite() { const k = rand(16), now = Date.now(), s = me(); await update(s => { for (const i in s.invites) if (s.invites[i] < now) delete s.invites[i]; s.invites[k] = now + WEEK; }); await sync(); return b64(enc.encode(JSON.stringify([1, s.name, s.box, s.pub, k]))); }
  function readInvite(code) { const d = JSON.parse(dec.decode(un64(code))); if (!Array.isArray(d) || d[0] !== 1 || !text(d[1]) || !isId(d[2]) || !isKey(d[3]) || !isToken(d[4])) throw new Error('invite'); return { name: text(d[1]), box: d[2], pub: d[3], once: d[4] }; }
  const byBox = (s, box) => Object.keys(s.friends).find(i => s.friends[i].box === box);
  async function connect(v) { // the invited side
    const s = me(); if (v.box === s.box) throw new Error('self'); const id = byBox(s, v.box) || rand(8), before = s.friends[id], recv = rand(24);
    await update(s => { s.friends[id] = { name: v.name, box: v.box, pub: v.pub, send: null, recv }; });
    try {
      await sync(); const e = await S.generateKey(curve, true, ['deriveBits']), k = await secret(e.privateKey, v.pub, v.once, 'hello ' + v.box);
      await call('POST', v.box + '/msg', await sha('send ' + v.once), JSON.stringify(['h', b64(await S.exportKey('raw', e.publicKey)), ...await seal(k, { name: s.name, box: s.box, pub: s.pub, token: recv })]));
    } catch (e) { await update(s => { if (before) s.friends[id] = before; else delete s.friends[id]; }); sync().catch(() => { }); throw e; }
  }
  async function toFriend(f, o) { const s = me(), k = await secret(await priv(s.key), f.pub, '', s.box + ' ' + f.box); await call('POST', f.box + '/msg', f.send, JSON.stringify(['m', ...await seal(k, o)])); }
  const send = (id, item) => toFriend(me().friends[id], { t: 'item', d: item });
  async function remove(id) { await update(s => { delete s.friends[id]; }); await sync(); }

  async function open(m) { // one message from the server: anything unexpected is dropped
    const s = me(), p = JSON.parse(m.body), mine = await priv(s.key);
    if (p[0] === 'h') {
      for (const once in s.invites) {
        if (await sha(await sha('send ' + once)) !== m.h) continue; const o = await unseal(await secret(mine, p[1], once, 'hello ' + s.box), p[2], p[3]);
        if (!text(o.name) || !isId(o.box) || !isKey(o.pub) || !isToken(o.token) || o.box === s.box) return;
        await update(s => { delete s.invites[once]; s.friends[byBox(s, o.box) || rand(8)] = { name: text(o.name), box: o.box, pub: o.pub, send: o.token, recv: rand(24), greet: true }; }); news('friend', text(o.name));
      } return;
    }
    const x = await read(s, m); if (!x) return; const { id, friend: f, o } = x;
    if (o.t === 'welcome' && isToken(o.token)) { await update(s => { s.friends[id].send = o.token; }); return news('friend', f.name); }
    if (o.t === 'item' && f.send) { const x = Share.unpack(o.d), key = rand(8); if (Object.keys(s.inbox).length >= 100) return; await update(s => { s.inbox[key] = { from: f.name, at: m.at, m: m.id, item: x }; }); news('item', f.name, x.name, key); }
  }
  /* Notifications. The browser's push service only learns that something arrived; sw.js fetches and decrypts it on this device. */
  const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!document.querySelector('link[rel=manifest]');
  async function subscribe() {
    const reg = await navigator.serviceWorker.ready, k = un64(await (await fetch(SERVER + '/v1/push-key', { credentials: 'omit', referrerPolicy: 'no-referrer' })).text()), opt = { userVisibleOnly: true, applicationServerKey: k };
    let sub; try { sub = await reg.pushManager.subscribe(opt); } catch (e) { if (e.name !== 'InvalidStateError') throw Object.assign(e, { push: true }); await (await reg.pushManager.getSubscription())?.unsubscribe(); sub = await reg.pushManager.subscribe(opt); }
    if (sub.endpoint === Store.data.me.push?.endpoint) return; const s = me(); await Store.set('me', 'push', { endpoint: '', at: Date.now() }); await call('PUT', s.box + '/push', s.secret, JSON.stringify(sub.endpoint)); await Store.set('me', 'push', { endpoint: sub.endpoint, at: Date.now() });
  }
  async function notify() { if (await Notification.requestPermission() !== 'granted') throw Object.assign(new Error('denied'), { denied: true }); try { await subscribe(); } catch (e) { await Store.del('me', 'push'); throw e; } }
  async function quiet() { if (!Store.data.me.push) return; const s = me(); await Store.del('me', 'push'); if (canPush()) await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe(); await call('DELETE', s.box + '/push', s.secret); }
  let busy = null;
  const check = () => busy ||= (navigator.locks ? navigator.locks.request('macroscore.friends', work) : work()).finally(() => { busy = null; });
  async function work() {
    let s = me(); if (!s) return; let l; try { l = await (await call('GET', s.box, s.secret)).json(); } catch (e) { if (e.status !== 404) throw e; await sync(); l = []; if (Store.data.me.push) await Store.set('me', 'push', { ...Store.data.me.push, endpoint: '' }); }
    const known = () => Object.keys(me().friends).join() + Object.keys(me().invites).join(), before = known(), done = [];
    for (const m of l) { try { await open(m); } catch { } done.push(m.id); }
    if (done.length) await call('POST', s.box + '/ack', s.secret, JSON.stringify(done));
    const greet = Object.entries(me().friends).filter(x => x[1].greet); if (greet.length || known() !== before) await sync(); // kept until it succeeds
    for (const [id, f] of greet) { try { await toFriend(f, { t: 'welcome', token: f.recv }); } catch (e) { if (e.status !== 403 && e.status !== 404) throw e; } await update(s => { if (s.friends[id]) delete s.friends[id].greet; }); }
  }
  const watch = (f, pairing) => { news = f; let n = 0; const go = () => { if (me() && document.visibilityState === 'visible') check().catch(() => { }); }; go(); if (Store.data.me.push && canPush() && Notification.permission === 'granted') subscribe().catch(() => { }); // renews an expired subscription
    document.addEventListener('visibilitychange', go); setInterval(() => { if (pairing() || ++n % 12 === 0) go(); }, 5000); };
  window.Friends = { ready: !!SERVER && !window.claude, me, on, off, invite, readInvite, canPush, notify, quiet, pushing: () => !!Store.data.me.push?.endpoint && Notification.permission === 'granted', connect, send, remove, check, watch, drop: id => update(s => { delete s.inbox[id]; }), rename: n => update(s => { s.name = text(n) || s.name; }) };
})();
