/* node backup.test.js: genuine backups come back unchanged, manipulated ones lose everything unexpected. */
globalThis.window = globalThis; require('./engine.js'); require('./share.js'); globalThis.Crypt = { text: (v, n = 40) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '' }; require('./backup.js');
const assert = require('assert'), n = [105.37, 1.3, 27, .4, 3, 14, .1, 1, 0, 0, 0, 0, .123], week = Array.from({ length: 7 }, () => ({ k: 2000, p: 140, c: 210, f: 67 })), item = { name: 'Käse <mild> & "x"', g: 118, u: '1 × 1 medium', n, ref: 9040 }, id = c => c.repeat(43);
const base = { app: 'steady-plate', version: 1, profile: { unit: 'lb', sex: 'f', born: 1990, cm: 170.5, bodyFat: null, activity: 1.55, kg: 70.123456, goal: 'lose', rate: .5, targetKg: 64.2, style: 'keto', protein: 1.8, start: '2026-01-05', highDays: [6, 0], boost: 15, manual: false, knownTdee: 2311.7 },
  days: { '2026-01-05': { date: '2026-01-05', entries: { a1: { ...item, t: '08:05', at: 1767600000000 }, b2: { name: 'Quick', quick: true, g: 0, u: '', n, t: '23:59', at: 5 } }, weight: 70.123456, status: 'partial' }, '2026-01-06': { date: '2026-01-06', entries: {}, status: 'fast' } },
  foods: { f1: { name: 'Acme Bar', brand: 'Acme', fav: true, per: n, ps: [[40, '1 portion']], code: '4000000000017' }, r1: { name: 'Stew', per: n, ps: [[250.5, '1 serving']], recipe: { name: 'Stew', servings: 2.5, cooked: null, items: [item] } } },
  programs: { '2026-01-05': { date: '2026-01-05', weight: 70.1234, tdee: 2311.77, week } },
  friends: { name: 'Kim', secret: id('s'), box: id('b'), key: { kty: 'EC', crv: 'P-256', x: id('x'), y: id('y'), d: id('d'), ext: true, key_ops: ['deriveBits'] }, pub: 'p'.repeat(87), invites: { ['i'.repeat(22)]: 1767600000000 }, friends: { q1: { name: 'Alex', box: id('c'), pub: 'q'.repeat(87), send: null, recv: 'r'.repeat(32), greet: true } }, inbox: { z1: { from: 'Alex', at: 7, m: 3, item: { name: 'Bar Bar', brand: 'Bar', per: Array(13).fill(1), ps: [[40, '1 portion']] } } } } }, good = () => structuredClone(base);
{ const g = good(), c = Backup.clean(good()); for (const k of ['profile', 'days', 'foods', 'programs', 'friends']) assert.deepStrictEqual(c[k], g[k], k); assert.strictEqual(c.dropped, 0); }

/* Puts the attack in the place of every single value and every key. None may survive outside of plain text. */
const X = '"><img src=x onerror=alert(1)>', TEXT = /\.(name|brand|u|from|1)$/; let tried = 0, refused = 0;
const walk = (o, path, f) => { for (const k of Object.keys(o)) { f(o, k, path + '.' + k); if (o[k] && typeof o[k] === 'object') walk(o[k], path + '.' + k, f); } }, paths = []; walk(good(), '', (o, k, p) => paths.push(p));
const at = (b, p) => { const l = p.slice(1).split('.'), k = l.pop(); return [l.reduce((o, x) => o[x], b), k]; };
const check = (b, p) => { tried++; let c; try { c = Backup.clean(b); } catch { refused++; return; } walk(c, '', (o, k, q) => { assert(!k.includes('<'), 'key after ' + p); if (typeof o[k] === 'string' && o[k].includes('onerror')) assert(TEXT.test(q), p + ' reached ' + q); }); };
for (const p of paths) { for (const v of [X, [X], { toString: X }, null, -1, 1e300, true]) { const b = good(), [o, k] = at(b, p); o[k] = v; check(b, p); } const b = good(), [o, k] = at(b, p); if (!Array.isArray(o)) { o[X] = o[k]; delete o[k]; check(b, p); } }
{ const b = JSON.parse(JSON.stringify(good()).replace('"f1"', '"__proto__"').replace('"a1"', '"__proto__"')), c = Backup.clean(b); assert.strictEqual(c.dropped, 2); assert.strictEqual(Object.getPrototypeOf(c.foods), Object.prototype); }
{ const b = good(); b.days['2026-02-31'] = b.days['2026-01-05']; b.days['2026-01-05'].entries.b2 = 'x'; b.days['2026-01-06'].entries.gone = null; assert.strictEqual(Backup.clean(b).dropped, 2); }
for (const b of [null, 1, [], {}, { ...good(), programs: {} }, { ...good(), app: 'x' }]) assert.throws(() => Backup.clean(b));
console.log(`Backup: ok, ${tried} manipulated backups, ${refused} of them refused`);
