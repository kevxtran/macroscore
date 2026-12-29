/* Mailboxes for MacroScore friends. The server sees random addresses, encrypted messages and their time and size.
   It never receives names, keys, recipes, foods or anything from a diary.
   - A mailbox address is the SHA-256 of its owner's secret, so nobody can claim another person's address.
   - The owner lists which senders may write (hashes of tokens). Removing a friend removes the token.
   - If the owner turned on notifications, the browser's push service is told that something arrived. That call carries no content. */
import { DurableObject } from 'cloudflare:workers';

const DAY = 864e5, KEEP = 30 * DAY, IDLE = 365 * DAY, MAX_BODY = 40000, MAX_MESSAGES = 200, MAX_PER_SENDER = 40, MAX_SENDERS = 120;
const HASH = /^[\w-]{43}$/;
const sha = async s => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), text64 = s => b64(new TextEncoder().encode(s));
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[\w-]+\.notify\.windows\.com$/], PUSH_GAP = 10000;
const space = env => env.REGION ? env.BOX.jurisdiction(env.REGION) : env.BOX, keyring = env => { const s = space(env); return s.get(s.idFromName('push-key')); };
function pushUrl(v, env) { try { const u = new URL(v); return typeof v === 'string' && v.length < 1000 && (u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some(h => h.test(u.hostname)) || env.TEST_PUSH && u.origin === env.TEST_PUSH) ? u : null; } catch { return null; } }
/* Tells a push service to wake the app (RFC 8030, signed after RFC 8292). Returns its status. */
async function wake(endpoint, env) {
  const u = new URL(endpoint), k = await keyring(env).pushKey(), head = text64('{"typ":"JWT","alg":"ES256"}') + '.' + text64(JSON.stringify({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://kevxtran.github.io/macroscore/' }));
  const key = await crypto.subtle.importKey('jwk', k.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head)));
  return (await fetch(u, { method: 'POST', headers: { TTL: '604800', Urgency: 'normal', 'Content-Length': '0', Authorization: `vapid t=${head}.${sig}, k=${k.pub}` }, signal: AbortSignal.timeout(8000), redirect: 'manual' })).status;
}

export class Mailbox extends DurableObject {
  sql = this.ctx.storage.sql;
  exists() { return this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'senders'").toArray().length > 0; }
  /* The server's own signing key for push services, made on first use. Lives in one separate object, not in a mailbox. */
  async pushKey() {
    let k = await this.ctx.storage.get('push-key'); if (k) return k;
    return this.ctx.blockConcurrencyWhile(async () => { k = await this.ctx.storage.get('push-key'); if (k) return k; const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); k = { pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)), jwk: await crypto.subtle.exportKey('jwk', p.privateKey) }; await this.ctx.storage.put('push-key', k); return k; });
  }
  async push(endpoint) { // one device per mailbox; answers with a first notification, so that problems show at once
    if (!this.exists()) return 404; this.sql.exec('CREATE TABLE IF NOT EXISTS push (endpoint TEXT NOT NULL)'); this.sql.exec('DELETE FROM push'); if (!endpoint) return 204;
    let s = 0; try { s = await wake(endpoint, this.env); } catch { } if (s < 200 || s > 299) return 502; this.sql.exec('INSERT INTO push VALUES (?)', endpoint); return 204;
  }
  async notify() {
    if (Date.now() - (this.woke || 0) < PUSH_GAP || !this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'push'").toArray().length) return; const p = this.sql.exec('SELECT endpoint FROM push').toArray()[0]; if (!p) return;
    this.woke = Date.now(); let s; try { s = await wake(p.endpoint, this.env); } catch { return; } if (s === 404 || s === 410) this.sql.exec('DELETE FROM push WHERE endpoint = ?', p.endpoint); // the device unsubscribed
  }
  async plan() { // one alarm, at the next moment something expires
    const seen = this.sql.exec('SELECT seen FROM owner').one().seen, first = this.sql.exec('SELECT min(at) AS at FROM messages').one().at;
    await this.ctx.storage.setAlarm(Math.min(seen + IDLE, first == null ? Infinity : first + KEEP) + 1000);
  }
  async sync(senders) {
    if (!this.exists()) { this.sql.exec('CREATE TABLE senders (h TEXT PRIMARY KEY, until INTEGER NOT NULL)'); this.sql.exec('CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, h TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL)'); this.sql.exec('CREATE TABLE owner (seen INTEGER NOT NULL)'); this.sql.exec('INSERT INTO owner VALUES (?)', Date.now()); }
    this.ctx.storage.transactionSync(() => { this.sql.exec('DELETE FROM senders'); for (const [h, until] of senders) this.sql.exec('INSERT OR REPLACE INTO senders VALUES (?, ?)', h, until); });
    await this.plan(); return 204;
  }
  async read() {
    if (!this.exists()) return null; const now = Date.now();
    if (now - this.sql.exec('SELECT seen FROM owner').one().seen > DAY) { this.sql.exec('UPDATE owner SET seen = ?', now); await this.plan(); }
    return this.sql.exec('SELECT id, h, at, body FROM messages WHERE at > ? ORDER BY id LIMIT 50', now - KEEP).toArray();
  }
  async ack(ids) { if (!this.exists()) return 404; for (const id of ids) this.sql.exec('DELETE FROM messages WHERE id = ?', id); return 204; }
  async send(h, body) {
    if (!this.exists()) return 404; const now = Date.now(), s = this.sql.exec('SELECT until FROM senders WHERE h = ?', h).toArray()[0];
    if (!s || s.until && s.until < now) return 403;
    const n = this.sql.exec('SELECT count(*) AS n, coalesce(sum(h = ?), 0) AS mine FROM messages', h).one(); if (n.n >= MAX_MESSAGES || n.mine >= MAX_PER_SENDER) return 507;
    this.sql.exec('INSERT INTO messages (h, at, body) VALUES (?, ?, ?)', h, now, body); if (!n.n) await this.plan(); this.ctx.waitUntil(this.notify()); return 204;
  }
  async wipe() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return 204; }
  async alarm() {
    if (!this.exists()) return; const now = Date.now();
    if (now - this.sql.exec('SELECT seen FROM owner').one().seen >= IDLE) return this.wipe();
    this.sql.exec('DELETE FROM messages WHERE at <= ?', now - KEEP); await this.plan();
  }
}

async function handle(req, env) {
  if (new URL(req.url).pathname === '/v1/push-key' && req.method === 'GET') return new Response((await keyring(env).pushKey()).pub);
  const m = /^\/v1\/box\/([\w-]{43})(\/msg|\/ack|\/push)?$/.exec(new URL(req.url).pathname); if (!m) return 404;
  const [, id, part] = m, secret = /^Bearer ([\w-]{20,100})$/.exec(req.headers.get('Authorization') || '')?.[1]; if (!secret) return 401;
  const h = await sha(secret), s = space(env), box = () => s.get(s.idFromName(id));
  let body = ''; if (req.method === 'POST' || req.method === 'PUT') { if (+req.headers.get('Content-Length') > MAX_BODY) return 413; body = await req.text(); if (body.length > MAX_BODY) return 413; }
  if (part === '/msg') return req.method !== 'POST' ? 405 : body ? box().send(h, body) : 400;
  if (h !== id) return 401; // everything else is for the owner
  if (req.method === 'GET' && !part) { const l = await box().read(); return l ? Response.json(l) : 404; }
  if (req.method === 'DELETE' && !part) return box().wipe();
  if (req.method === 'DELETE' && part === '/push') return box().push(null);
  let d; try { d = JSON.parse(body); } catch { return 400; }
  if (req.method === 'PUT' && !part) return Array.isArray(d) && d.length <= MAX_SENDERS && d.every(x => Array.isArray(x) && HASH.test(x[0]) && Number.isSafeInteger(x[1]) && x[1] >= 0) ? box().sync(d) : 400;
  if (req.method === 'PUT' && part === '/push') return pushUrl(d, env) ? box().push(d) : 400;
  if (req.method === 'POST' && part === '/ack') return Array.isArray(d) && d.length <= 50 && d.every(Number.isSafeInteger) ? box().ack(d) : 400;
  return 405;
}
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin'), head = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (env.ORIGINS.split(',').includes(origin)) Object.assign(head, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    if (!(await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' })).success) return new Response(null, { status: 429, headers: head });
    let r; try { r = await handle(req, env); } catch { r = 500; } // nothing about a request is logged
    r = typeof r === 'number' ? new Response(null, { status: r }) : new Response(r.body, r); for (const k in head) r.headers.set(k, head[k]); return r;
  }
};
