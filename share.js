/* Turns a recipe or a food into a short list for a friend, and back. Friends send it encrypted. Also finds an invitation in a link. */
(function () {
  'use strict';
  const HOME = 'https://kevxtran.github.io/macroscore/', NUTS = 13;
  const base = () => location.protocol === 'https:' && !window.claude || location.hostname === 'localhost' ? location.origin + location.pathname : HOME;
  const fit = v => +(+v || 0).toPrecision(4), clamp = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo, str = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
  /* Only what the recipe needs: no ids, dates or anything else from the diary. */
  const pack = r => r.items ? [1, str(r.name, 80), fit(r.servings), fit(r.cooked), r.items.map(i => { const n = i.n.map(fit); while (n.length && !n[n.length - 1]) n.pop(); return [str(i.name, 80), fit(i.g), str(i.u, 80), ...n]; })] : [2, str(r.name, 80), fit(r.ps[0]?.[0]), str(r.ps[0]?.[1], 80), /^\d{6,14}$/.test(r.code) ? r.code : '', ...Array.from({ length: NUTS }, (_, k) => fit(r.per[k])), ...(r.brand ? [str(r.brand, 40)] : [])];
  function unpack(d) { // it comes from someone else, so nothing in it is trusted
    if (!Array.isArray(d)) throw new Error('format');
    if (d[0] === 2) { const name = str(d[1], 80), code = /^\d{6,14}$/.test(d[4]) ? String(d[4]) : '', brand = str(d[5 + NUTS], 40); if (!name) throw new Error('empty'); return { name, ...(brand ? { brand } : {}), per: Array.from({ length: NUTS }, (_, k) => clamp(d[5 + k], 0, 1e5)), ps: [[clamp(d[2], .1, 1e5), str(d[3], 80) || '1 portion']], ...(code ? { code } : {}) }; }
    if (d[0] !== 1 || !Array.isArray(d[4])) throw new Error('version');
    const name = str(d[1], 80), items = d[4].slice(0, 200).filter(Array.isArray).map(i => ({ name: str(i[0], 80), g: clamp(i[1], 0, 1e5), u: str(i[2], 80), n: Array.from({ length: NUTS }, (_, k) => clamp(i[3 + k], 0, 1e6)) })).filter(i => i.name);
    if (!name || !items.length) throw new Error('empty'); return { name, servings: clamp(d[2], .1, 1000), cooked: clamp(d[3], 0, 1e5) || null, items };
  }
  /* The code of an invitation in a link or in a whole message. */
  const invite = t => /#f=([\w-]{100,1200})/.exec(String(t || ''))?.[1] || null;
  const same = (a, b) => JSON.stringify(pack({ ...a, brand: '' })) === JSON.stringify(pack({ ...b, brand: '' }));
  window.Share = { base, invite, pack, unpack, same };
})();
