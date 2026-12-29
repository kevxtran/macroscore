/* Checks a backup before it is restored. A backup file may come from anyone, so nothing in it is trusted:
   every document is rebuilt from known fields only, with the expected types. Unusable items are left out and counted. */
(function () {
  'use strict';
  const NUTS = 13, isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), entries = v => isObj(v) ? Object.entries(v) : [];
  const number = (v, lo, hi, or) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or;
  const text = (v, n = 500) => typeof v === 'string' ? v.slice(0, n) : '', one = (v, list, or) => list.includes(v) ? v : or;
  const isId = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && v !== '__proto__', isRef = v => isId(v) || Number.isSafeInteger(v), isToken = v => typeof v === 'string' && /^[\w-]{20,100}$/.test(v), isB64 = (v, n) => typeof v === 'string' && v.length === n && /^[\w-]+$/.test(v);
  const isDate = v => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v); if (!m || m[1] < 2000) return false; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3]; };
  const nuts = l => { if (!Array.isArray(l)) throw 0; return Array.from({ length: NUTS }, (_, i) => number(l[i], 0, 1e7, 0)); };
  const need = v => { if (v === undefined || v === '') throw 0; return v; };

  /* What was eaten, or an ingredient of a recipe. */
  const item = x => ({ name: need(text(x.name)), g: number(x.g, 0, 1e6, 0), u: text(x.u), n: nuts(x.n), ...(isRef(x.ref) ? { ref: x.ref } : {}), ...(x.quick === true ? { quick: true } : {}) });
  const entry = x => ({ ...item(x), t: /^([01]\d|2[0-3]):[0-5]\d$/.test(x.t) ? String(x.t) : '12:00', at: number(x.at, 0, 1e14, 0) });
  const food = x => ({ name: need(text(x.name)), ...(text(x.brand, 40) ? { brand: text(x.brand, 40) } : {}), per: nuts(x.per), ps: (Array.isArray(x.ps) ? x.ps : []).filter(p => Array.isArray(p) && number(p[0], 0, 1e6, 0) > 0).map(p => [number(p[0], 0, 1e6), text(p[1])]), ...(typeof x.code === 'string' && /^\d{6,14}$/.test(x.code) ? { code: x.code } : {}), ...(x.liquid === true ? { liquid: true } : {}), ...(x.fav === true ? { fav: true } : {}), ...(number(x.uses, 0, 1e6, 0) ? { uses: Math.round(number(x.uses, 0, 1e6)) } : {}), ...(number(x.used, 0, 1e14, 0) ? { used: number(x.used, 0, 1e14) } : {}), ...(x.recipe ? { recipe: recipe(x.recipe) } : {}) });
  const recipe = r => { if (!Array.isArray(r.items)) throw 0; return { name: text(r.name), servings: number(r.servings, .1, 1e5, 1), cooked: number(r.cooked, 0, 1e6, 0) || null, items: r.items.map(item) }; };
  const program = (x, date) => { if (!Array.isArray(x.week) || x.week.length !== 7) throw 0; return { date, weight: need(number(x.weight, 20, 500)), tdee: need(number(x.tdee, 500, 10000)), week: x.week.map(d => ({ k: need(number(d.k, 0, 20000)), p: need(number(d.p, 0, 5000)), c: need(number(d.c, 0, 5000)), f: need(number(d.f, 0, 5000)) })) }; };
  function profile(p, first, weight) {
    const goal = one(p.goal, ['lose', 'maintain', 'gain'], 'maintain'), known = number(p.knownTdee, 500, 10000, 0), today = Engine.iso(new Date()), start = isDate(p.start) ? p.start : first;
    return { unit: one(p.unit, ['kg', 'lb'], 'kg'), sex: need(one(p.sex, ['f', 'm'])), born: Math.round(need(number(p.born, 1900, new Date().getFullYear()))), cm: need(number(p.cm, 50, 300)), bodyFat: number(p.bodyFat, 1, 80, null) || null, activity: number(p.activity, 1, 3, 1.375),
      kg: number(p.kg, 20, 500, weight), goal, rate: goal === 'maintain' ? 0 : number(p.rate, .05, 2, .25), targetKg: number(p.targetKg, 20, 500, 0) || null, style: one(p.style, ['balanced', 'lowfat', 'lowcarb', 'keto'], 'balanced'), protein: number(p.protein, .5, 4, 1.8),
      start: start > today ? today : start, highDays: (Array.isArray(p.highDays) ? p.highDays : []).filter((d, i, l) => [0, 1, 2, 3, 4, 5, 6].includes(d) && l.indexOf(d) === i), boost: number(p.boost, 0, 50, 0), manual: p.manual === true, ...(known ? { knownTdee: known } : {}) };
  }

  /* Returns the checked backup, and how many items were left out. Throws when it is not a usable backup. */
  function clean(b) {
    let dropped = 0; const each = (list, ok, make) => { const o = {}; for (const [k, v] of entries(list)) { if (v === null) continue; try { if (!ok(k) || !isObj(v)) throw 0; o[k] = make(v, k); } catch { dropped++; } } return o; };
    if (!isObj(b) || b.app !== 'steady-plate' || !isObj(b.profile) || !isObj(b.days) || !isObj(b.programs)) throw new Error('backup');
    const programs = each(b.programs, isDate, program), first = Object.keys(programs).sort()[0]; if (!first) throw new Error('backup');
    const days = each(b.days, isDate, (d, date) => { const w = number(d.weight, 0, 1000, 0), s = one(d.status, ['partial', 'fast'], ''); return { date, entries: each(d.entries, isId, entry), ...(w >= 20 && w <= 500 ? { weight: w } : {}), ...(s ? { status: s } : {}) }; });
    const foods = each(b.foods, isId, food), me = profile(b.profile, first, programs[first].weight); let friends = null;
    if (b.friends) try { friends = social(b.friends, each); } catch { dropped++; }
    return { profile: me, days, foods, programs, friends, dropped };
  }
  function social(s, each) {
    const k = s.key; if (!isToken(s.secret) || !isB64(s.box, 43) || !isB64(s.pub, 87) || !isObj(k) || !['x', 'y', 'd'].every(c => isB64(k[c], 43))) throw 0;
    const name = v => need(Crypt.text(v)), until = {}; for (const [i, v] of entries(s.invites)) if (isToken(i) && number(v, 0, 1e14, 0)) until[i] = v;
    return { name: name(s.name), secret: s.secret, box: s.box, key: { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, d: k.d, ext: true, key_ops: ['deriveBits'] }, pub: s.pub, invites: until,
      friends: each(s.friends, isId, f => { if (!isB64(f.box, 43) || !isB64(f.pub, 87) || !isToken(f.recv)) throw 0; return { name: name(f.name), box: f.box, pub: f.pub, send: isToken(f.send) ? f.send : null, recv: f.recv, ...(f.greet === true ? { greet: true } : {}) }; }),
      inbox: each(s.inbox, isId, x => ({ from: name(x.from), at: number(x.at, 0, 1e14, 0), ...(Number.isSafeInteger(x.m) ? { m: x.m } : {}), item: Share.unpack(Share.pack(x.item)) })) };
  }
  window.Backup = { clean };
})();
