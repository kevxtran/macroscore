/* Mailboxes for MacroScore friends. The server sees random addresses, encrypted messages and their time and size.
   It never receives names, keys, recipes, foods or anything from a diary.
   - A mailbox address is the SHA-256 of its owner's secret, so nobody can claim another person's address.
   - The owner lists which senders may write (hashes of tokens). Removing a friend removes the token. */
import { DurableObject } from 'cloudflare:workers';

const DAY = 864e5, KEEP = 30 * DAY, IDLE = 365 * DAY, MAX_BODY = 40000, MAX_MESSAGES = 200, MAX_PER_SENDER = 40, MAX_SENDERS = 120;
const HASH = /^[\w-]{43}$/;
const sha = async s => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export class Mailbox extends DurableObject {
  sql = this.ctx.storage.sql;
  exists() { return this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'senders'").toArray().length > 0; }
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
    this.sql.exec('INSERT INTO messages (h, at, body) VALUES (?, ?, ?)', h, now, body); if (!n.n) await this.plan(); return 204;
  }
  async wipe() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return 204; }
  async alarm() {
    if (!this.exists()) return; const now = Date.now();
    if (now - this.sql.exec('SELECT seen FROM owner').one().seen >= IDLE) return this.wipe();
    this.sql.exec('DELETE FROM messages WHERE at <= ?', now - KEEP); await this.plan();
  }
}

async function handle(req, env) {
  const m = /^\/v1\/box\/([\w-]{43})(\/msg|\/ack)?$/.exec(new URL(req.url).pathname); if (!m) return 404;
  const [, id, part] = m, secret = /^Bearer ([\w-]{20,100})$/.exec(req.headers.get('Authorization') || '')?.[1]; if (!secret) return 401;
  const h = await sha(secret), space = env.REGION ? env.BOX.jurisdiction(env.REGION) : env.BOX, box = () => space.get(space.idFromName(id));
  let body = ''; if (req.method === 'POST' || req.method === 'PUT') { if (+req.headers.get('Content-Length') > MAX_BODY) return 413; body = await req.text(); if (body.length > MAX_BODY) return 413; }
  if (part === '/msg') return req.method !== 'POST' ? 405 : body ? box().send(h, body) : 400;
  if (h !== id) return 401; // everything else is for the owner
  if (req.method === 'GET' && !part) { const l = await box().read(); return l ? Response.json(l) : 404; }
  if (req.method === 'DELETE' && !part) return box().wipe();
  let d; try { d = JSON.parse(body); } catch { return 400; }
  if (req.method === 'PUT' && !part) return Array.isArray(d) && d.length <= MAX_SENDERS && d.every(x => Array.isArray(x) && HASH.test(x[0]) && Number.isSafeInteger(x[1]) && x[1] >= 0) ? box().sync(d) : 400;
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
