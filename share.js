/* Shares a recipe or a food as a link. Its content is in the part after "#", which browsers never send to the server. */
(function () {
  'use strict';
  const HOME = 'https://kevxtran.github.io/macroscore/', MAX_LINK = 30000, MAX_TEXT = 200000, QR_LIMIT = 1100, NUTS = 13;
  const base = () => location.protocol === 'https:' && !window.claude || location.hostname === 'localhost' ? location.origin + location.pathname : HOME;
  const fit = v => +(+v || 0).toPrecision(4), clamp = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo, str = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
  /* Only what the recipe needs: no ids, dates or anything else from the diary. */
  const pack = r => r.items ? [1, str(r.name, 80), fit(r.servings), fit(r.cooked), r.items.map(i => { const n = i.n.map(fit); while (n.length && !n[n.length - 1]) n.pop(); return [str(i.name, 80), fit(i.g), str(i.u, 80), ...n]; })] : [2, str(r.name, 80), fit(r.ps[0]?.[0]), str(r.ps[0]?.[1], 80), /^\d{6,14}$/.test(r.code) ? r.code : '', ...Array.from({ length: NUTS }, (_, k) => fit(r.per[k])), ...(r.brand ? [str(r.brand, 40)] : [])];
  function unpack(d) { // the link may come from anyone, so nothing in it is trusted
    if (!Array.isArray(d)) throw new Error('format');
    if (d[0] === 2) { const name = str(d[1], 80), code = /^\d{6,14}$/.test(d[4]) ? String(d[4]) : '', brand = str(d[5 + NUTS], 40); if (!name) throw new Error('empty'); return { name, ...(brand ? { brand } : {}), per: Array.from({ length: NUTS }, (_, k) => clamp(d[5 + k], 0, 1e5)), ps: [[clamp(d[2], .1, 1e5), str(d[3], 80) || '1 portion']], ...(code ? { code } : {}) }; }
    if (d[0] !== 1 || !Array.isArray(d[4])) throw new Error('version');
    const name = str(d[1], 80), items = d[4].slice(0, 200).filter(Array.isArray).map(i => ({ name: str(i[0], 80), g: clamp(i[1], 0, 1e5), u: str(i[2], 80), n: Array.from({ length: NUTS }, (_, k) => clamp(i[3 + k], 0, 1e6)) })).filter(i => i.name);
    if (!name || !items.length) throw new Error('empty'); return { name, servings: clamp(d[2], .1, 1000), cooked: clamp(d[3], 0, 1e5) || null, items };
  }
  const b64 = u => btoa(Array.from(u, c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pipe(bytes, by) { const out = [], rd = new Blob([bytes]).stream().pipeThrough(by).getReader(); let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; if ((n += value.length) > MAX_TEXT) { rd.cancel(); throw new Error('size'); } out.push(value); } return new Uint8Array(await new Blob(out).arrayBuffer()); }
  async function link(r) { const u = new TextEncoder().encode(JSON.stringify(pack(r))); let c; try { c = 'z' + b64(await pipe(u, new CompressionStream('deflate-raw'))); } catch { c = 'j' + b64(u); } return base() + '#r=' + c; }
  /* Finds the code in a link or in a whole message: a recipe or food (#r=), or an invitation (#f=). */
  const invite = t => /#f=([\w-]{100,1200})/.exec(String(t || ''))?.[1] || null;
  const find = t => { const m = /#r=([zj][\w-]+)/.exec(String(t || '')); return m && m[1].length <= MAX_LINK ? m[1] : null; };
  async function read(code) { let u = un64(code.slice(1)); if (code[0] === 'z') u = await pipe(u, new DecompressionStream('deflate-raw')); return unpack(JSON.parse(new TextDecoder().decode(u))); }
  /* The QR code as an SVG, or null when the recipe is too long to scan reliably. */
  async function qr(text) {
    if (text.length > QR_LIMIT) return null; const Z = await Barcode.load(), m = Z.QRCodeEncoder.encode(text, Z.QRCodeDecoderErrorCorrectionLevel.L).getMatrix(), w = m.getWidth(), s = w + 8; let d = '';
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (m.get(x, y) === 1) { let e = x; while (e < w && m.get(e, y) === 1) e++; d += `M${x + 4} ${y + 4}h${e - x}v1h${x - e}z`; x = e; }
    return `<svg viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${s}v${s}H0z"/><path fill="#000" d="${d}"/></svg>`;
  }
  const same = (a, b) => JSON.stringify(pack({ ...a, brand: '' })) === JSON.stringify(pack({ ...b, brand: '' }));
  window.Share = { base, link, find, invite, any: t => find(t) || invite(t), pack, unpack, read, qr, same };
})();
