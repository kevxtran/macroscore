/* Encryption between friends and the calls to the server. Used by the app and by its background worker (sw.js). */
(function () {
  'use strict';
  const SERVER = 'https://macroscore.studio-qiruo.workers.dev'; // address of the deployed server; empty switches friends off
  const enc = new TextEncoder(), dec = new TextDecoder(), S = crypto.subtle, curve = { name: 'ECDH', namedCurve: 'P-256' };
  const b64 = u => btoa(Array.from(new Uint8Array(u), c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sha = async s => b64(await S.digest('SHA-256', enc.encode(s))), text = (v, n = 40) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
  async function call(method, path, token, body) {
    const r = await fetch(SERVER + '/v1/box/' + path, { method, headers: { Authorization: 'Bearer ' + token }, body, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw Object.assign(new Error('server'), { status: r.status }); return r;
  }
  const pub = k => S.importKey('raw', un64(k), curve, false, []), priv = j => S.importKey('jwk', j, curve, false, ['deriveBits']);
  async function secret(mine, theirs, salt, use) { const bits = await S.deriveBits({ name: 'ECDH', public: await pub(theirs) }, mine, 256), k = await S.importKey('raw', bits, 'HKDF', false, ['deriveKey']); return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode('macroscore 1 ' + use) }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  const seal = async (k, o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return [b64(iv), b64(await S.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(o))))]; };
  const unseal = async (k, iv, d) => JSON.parse(dec.decode(await S.decrypt({ name: 'AES-GCM', iv: un64(iv) }, k, un64(d))));

  /* Opens an ordinary message for the owner of m: { id, friend, o }, or null when it is from nobody known. */
  async function read(m, msg) { const p = JSON.parse(msg.body); for (const [id, f] of Object.entries(m.friends)) if (await sha(f.recv) === msg.h) return { id, friend: f, o: await unseal(await secret(await priv(m.key), f.pub, '', f.box + ' ' + m.box), p[1], p[2]) }; return null; }
  self.Crypt = { SERVER, S, curve, enc, dec, b64, un64, sha, text, call, priv, secret, seal, unseal, read };
})();
