{
'use strict';
const E = Engine, $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* ---------- language and appearance ---------- */
let lang = 'en', LOC = 'en-GB';
/* $t('Text') or $t`Text with ${value}`: values keep their own escaping */
const $t = (k, ...v) => { const key = typeof k === 'string' ? k : k.reduce((a, x, i) => a + '{' + (i - 1) + '}' + x); let x = key; if (lang === 'de') { x = I18N.de[key]; if (x === undefined) { I18N.miss?.(key); x = key; } } return x.replace(/\{(\d)\}/g, (_, i) => v[i]); };
const $u = u => { u = String(u || ''); if (lang === 'de') u = u.replace(/(^|× )1 (extra large|large|medium|small)(?=$|,)/, (_, a, w) => a + '1 Stück, ' + { 'extra large': 'sehr groß', large: 'groß', medium: 'mittelgroß', small: 'klein' }[w]).replace(/(\d)\.(\d)/g, '$1,$2').replace(/[a-z]+/g, w => I18N.unit[w] || w); else u = u.replace(/\p{L}+/gu, w => Object.hasOwn(I18N.back, w) ? I18N.back[w] : w); return u.replace(/× 1 (?=\D)/, '× '); }; // serving names are stored as listed and translated on screen
const unitName = u => $u(u).replace(/^1 (?=\D)/, ''); // "1 portion" is "portion" next to an amount
const I = v => esc(lang === 'de' ? String(v ?? '').replace('.', ',') : v); // a number inside a text field
const prefs = () => Store.data.me.prefs || {};
const N0 = v => Math.round(v).toLocaleString(LOC), N1 = v => (Math.round(v * 10) / 10).toLocaleString(LOC, { maximumFractionDigits: 1 });
function applyPrefs(p = prefs()) {
  const was = lang, nav = navigator.language || 'en'; lang = p.lang || (/^de/i.test(nav) ? 'de' : 'en'); LOC = lang === 'de' ? (/^de/i.test(nav) ? nav : 'de-DE') : /^en/i.test(nav) ? nav : 'en-GB';
  const h = document.documentElement; h.lang = lang; p.theme ? h.dataset.mode = p.theme : delete h.dataset.mode;
  document.querySelectorAll('nav a').forEach(a => { a.title = $t(a.dataset.k); a.setAttribute('aria-label', a.title); }); $('#nav').setAttribute('aria-label', $t('Sections'));
  if (was !== lang) nameFoods(); if (tinted !== (p.theme || 'auto')) tint(), tinted = p.theme || 'auto';
}
/* The orange field behind the top of a page. Its slanted lower edge ends at h on the left side; between two tabs it glides to its new height, while the page slides. */
let tones = ['', '']; const Sky = (() => {
  const put = (el, h, drop) => { const W = document.documentElement.clientWidth, d = Math.min(W * (drop || .2126), 110); el.style.setProperty('--h', Math.round(h) + 'px'); el.firstElementChild.style.transform = `translateY(${Math.round(h)}px) skewY(${-Math.atan(d / W)}rad)`; };
  let edge = 0; const on = () => { const n = st.dlg?.name; return n ? n === 'portion' : !!st.ready && !!P() && programs().length > 0; };
  return {
    /* The edge crosses the lower third of the first card. A page without a card has a flat field behind its title. */
    page() { const c = view.querySelector('.panel'), t = view.querySelector('.hd h1'), y = scrollY, q = (c || t)?.getBoundingClientRect(); if (!q || !P() || !programs().length) return put($('#sky'), -130); c ? put($('#sky'), c.matches('.mac') && innerWidth >= 760 ? q.bottom + y + 52 : q.top + y + q.height * .66) : put($('#sky'), q.bottom + y + 42, .1); },
    dlg() { const el = dlg.querySelector('.sky'), c = dlg.querySelector('.panel.nt'); if (el && c) put(el, edge = c.offsetTop + 74); this.fog(); },
    /* The fade above the button repaints the field at the same place, so that the text disappears and the background does not. */
    fog() { const f = dlg.querySelector('#pf .foot'), g = f?.querySelector('.fog'), i = dlg.querySelector('.sky i'); if (!g || !i) return; const e = g.firstElementChild; g.style.setProperty('--h', i.parentNode.style.getPropertyValue('--h')); e.style.left = 16 - f.offsetLeft + 'px'; e.style.width = dlg.clientWidth + 'px'; e.style.transform = i.style.transform.replace(/translateY\([^)]*\)/, `translateY(${edge - f.offsetTop + 26}px)`); },
    bar() { const m = $('meta[name=theme-color]'), c = tones[+on()]; if (m && c && m.content !== c) m.content = c; } // the system bar continues the colour below it
  };
})();
let tinted = ''; const tint = () => { tones = [getComputedStyle(document.body).backgroundColor, getComputedStyle($('#sky')).color]; Sky.bar(); };
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', tint); addEventListener('resize', () => { if (st.ready) { Sky.page(); Sky.dlg(); } });
function setPref(k, v) {
  const p = { ...prefs(), [k]: v }; if (!v) delete p[k]; try { localStorage.setItem('macroscore.ui', JSON.stringify(p)); } catch { } // a copy for the first moment of the next start
  const f = fields(), c = radios(), t = view.querySelector('[data-touched]')?.id; Store.set('me', 'prefs', p); applyPrefs(p); render(true); if (t) refill(t, f, c); if (st.dlg) show(st.dlg.name, st.dlg.args, dlg.scrollTop); snap(); document.querySelector(`input[name="${k}"]:checked`)?.focus({ preventScroll: true });
}
const low = x => lang === 'de' ? x : x.toLowerCase();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => E.iso(new Date()), now = () => new Date().toTimeString().slice(0, 5);
const fmt = (d, o = { day: 'numeric', month: 'short' }) => E.parse(d).toLocaleDateString(LOC, o);
/* Tuesday, 29 December */
const longDay = d => fmt(d, { weekday: 'long' }) + ', ' + (lang === 'de' ? fmt(d, { day: 'numeric', month: 'long' }) : `${E.parse(d).getDate()} ${fmt(d, { month: 'long' })}`);
const plain = v => { if ((lang === 'de' ? /^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/ : /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/).test(v)) v = v.replace(lang === 'de' ? /\./g : /,/g, ''); const x = parseFloat(v.replace(',', '.')); return Number.isFinite(x) ? x : 0; };
/* Works out "120 + 35 × 2". Undefined when there is nothing to calculate, null when it makes no sense. */
function calc(v) {
  const s = String(v).replace(/\s/g, '').replace(/[×x]/gi, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-'); if (!/[\d.,][+\-*\/]/.test(s)) return undefined;
  const m = /^(-?)([\d.,]+)((?:[+\-*\/][\d.,]+)*)[+\-*\/]?$/.exec(s); if (!m) return null; // one operator at the end is still being typed
  const sum = [(m[1] ? -1 : 1) * plain(m[2])]; for (const [, o, n] of m[3].matchAll(/([+\-*\/])([\d.,]+)/g)) { const x = plain(n); if (o === '+' || o === '-') sum.push(o === '-' ? -x : x); else sum.push(o === '*' ? sum.pop() * x : sum.pop() / x); }
  const t = sum.reduce((a, b) => a + b, 0); return Number.isFinite(t) ? Math.round(t * 1000) / 1000 : null;
}
const num = v => { v = String(v).trim(); const c = calc(v); return c === undefined ? plain(v) : c ?? 0; };
const TOUCH = matchMedia('(pointer:coarse)').matches, CALC = `inputmode="${TOUCH ? 'none' : 'decimal'}" data-calc`; // touch screens get the app's own number pad
const NUT = [['Calories', 'kcal'], ['Protein', 'g'], ['Carbs', 'g'], ['Fat', 'g'], ['Fibre', 'g'], ['Sugar', 'g'], ['Saturated fat', 'g'], ['Sodium', 'mg'], ['Potassium', 'mg'], ['Calcium', 'mg'], ['Iron', 'mg'], ['Vitamin C', 'mg'], ['Vitamin D', 'µg']];
const MAC = [['p', 'Protein', 1, '--p', 'var(--p)', 4], ['c', 'Carbs', 2, '--c', 'var(--c)', 4], ['f', 'Fat', 3, '--f', 'var(--f)', 9]];
/* The order of a German nutrition label: energy, fat, of which saturates, carbohydrate, of which sugars, protein, salt, then the rest. */
const LABEL = [0, 3, 6, 2, 5, 1, 7, 4, 8, 9, 10, 11, 12], FCP = [MAC[2], MAC[1], MAC[0]], SODIUM = 7, SALT = 400; // 1 g of salt holds 400 mg of sodium, which is what is stored
const nutName = i => i === 6 ? $t('of which saturates') : i === 5 ? $t('of which sugars') : i === SODIUM ? $t('Salt') : $t(NUT[i][0]), nutUnit = i => i === SODIUM ? 'g' : NUT[i][1];
const nutText = (i, v) => i === SODIUM ? (Math.round(v / SALT * 100) / 100).toLocaleString(LOC, { maximumFractionDigits: 2 }) : i ? N1(v) : N0(v);
const dot = i => { const m = MAC.find(m => m[2] === i); return m ? `<i class="dot" style="background:${m[4]}"></i>` : ''; }, mcs = n => MAC.map(m => `<span class="mq" style="--k:${m[4]}"><span>${N0(n[m[2]])}</span> <i>${$t(m[1])[0]}</i></span>`).join(''), kcl = v => `<span class="k">${N0(v)}<small>KCAL</small></span>`; // protein, carbs, fat, each on its own coloured line and in a fixed column, so the letters line up from row to row
const icon = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square" aria-hidden="true">${d}</svg>`;
/* The mark: M and S in one line. */
const MARK = '<svg class="mark" viewBox="0 0 100 93.5" aria-hidden="true"><path d="M96.3 0L40.8 32L83.3 48.3L63 60L55.9 40.3L50.4 38.2L44.4 54.7L36.1 31.8L21.1 73L13.6 77.3L17.1 67.5L7.4 73.1L-0 93.5L27 77.9L36.1 52.9L44.4 75.9L52.8 52.9L59.2 70.6L100 47L57.6 30.7L82.8 16.2L78.8 27L88.5 21.4z"/></svg>';
const ICON = { back: icon('<path d="M14.5 5l-7 7 7 7"/>'), next: icon('<path d="M9.5 5l7 7-7 7"/>'), plus: icon('<path d="M12 4.5v15M4.5 12h15"/>'), code: icon('<path stroke-width="1.8" d="M2 7.5V5a3 3 0 0 1 3-3h2.5M16.5 2H19a3 3 0 0 1 3 3v2.5M22 16.5V19a3 3 0 0 1-3 3h-2.5M7.5 22H5a3 3 0 0 1-3-3v-2.5"/><path fill="currentColor" stroke="none" d="M6 7.5h1.7v9H6zM8.9 7.5h.9v9h-.9zM11 7.5h1.8v9H11zM14 7.5h.9v9H14zM16.200 7.5H18v9h-1.8z"/>'), star: icon('<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z"/>'), pen: icon('<path d="M4.5 19.5l1-4.5L16.2 4.3l3.5 3.5L9 18.5zM13.8 6.7l3.5 3.5"/>'), send: icon('<path d="M12 14.5V3.8M8 7.3l4-4 4 4M7.5 10.5H5.5v9.5h13v-9.5h-2"/>'), bin: icon('<path d="M4.5 6.5h15M9.5 6V4h5v2M6.5 6.5l1 13.5h9l1-13.5"/>'), sort: icon('<path d="M4 7h16M7 12h10M10 17h4"/>'), down: icon('<path d="M12 4.5v15M6 13.5l6 6 6-6"/>'),
  trends: icon('<path d="M3 17.5l6-6.5 4 4 7.5-8.5M15 6h5.8v5.8"/>'), plan: icon('<path d="M9 4.6H7.2A2.2 2.2 0 0 0 5 6.8v12a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2v-12a2.2 2.2 0 0 0-2.2-2.2H15M10.4 2.8h3.2a1.4 1.4 0 0 1 1.4 1.4v.8a1.4 1.4 0 0 1-1.4 1.4h-3.2A1.4 1.4 0 0 1 9 5v-.8a1.4 1.4 0 0 1 1.4-1.4zM8.6 12.2l1.3 1.3 2.3-2.6M14.8 12.2h.7M8.9 17h6.6"/>'),
  today: icon('<g transform="rotate(-90 12 12)" stroke-linecap="butt" stroke-width="3.6"><circle class="tr" cx="12" cy="12" r="8.4"/><circle class="a0" cx="12" cy="12" r="8.4"/><circle class="a1" cx="12" cy="12" r="8.4"/><circle class="a2" cx="12" cy="12" r="8.4"/><circle class="a3" cx="12" cy="12" r="8.4"/><circle class="ov" cx="12" cy="12" r="12" stroke-width="1.7" stroke-linecap="round"/></g>'), foods: icon('<path d="M12 8.2c-1.5-1.2-3.3-1.5-4.9-.6-2.3 1.2-2.7 4.1-1.8 7.1.9 3 2.7 6 4.7 6 .8 0 1.3-.4 2-.4s1.2.4 2 .4c2 0 3.8-3 4.7-6 .9-3 .5-5.9-1.8-7.1-1.6-.9-3.4-.6-4.9.6zM12 8.2c0-2.3.9-4.1 2.9-5.2"/>'), profile: icon('<circle cx="12" cy="8" r="4.2"/><path d="M4.2 20.5c.7-3.9 3.7-6 7.8-6s7.1 2.1 7.8 6"/>') };
const nutRows = (n, l = LABEL) => l.map(i => `<tr${i === 5 || i === 6 ? ' class="sub"' : ''}><td>${dot(i)}${nutName(i)}</td><td>${nutText(i, n[i])} ${nutUnit(i)}</td></tr>`).join('');
const SINCE = E.addDays(today(), -400);
const st = { ready: false, date: today(), range: 0, dlg: null, editGoal: false };
const native = window.webkit?.messageHandlers?.plate;
let foods = [], base = new Map(), downloads = null, undoFn = null; // base: the built-in foods by their number
const P = () => Store.data.me.profile, day = d => Store.data.days[d];
/* Body weight: up to two decimals, without zeros at the end. */
const lb = () => P()?.unit === 'lb', kg2 = v => lb() ? v * 2.2046226 : v, toKg = v => lb() ? v / 2.2046226 : v, WU = () => lb() ? 'lb' : 'kg', WT = v => (Math.round(v * 100) / 100).toLocaleString(LOC, { maximumFractionDigits: 2 }), KG = v => WT(kg2(v)), KGI = v => I(Math.round(kg2(v) * 100) / 100);

/* ---------- derived data ---------- */
let memo = {};
function programs() { return Object.values(Store.data.programs).sort((a, b) => a.date < b.date ? -1 : 1); }
function programOn(d) { const l = programs(); return l.filter(x => x.date <= d).pop() || l[0]; }
const targetOn = d => programOn(d).week[E.dow(d)];
function series() {
  const t = today(); if (memo.s && memo.d === Store.data.days && memo.p === P() && memo.t === t) return memo.s;
  const p = P(), ds = Object.keys(Store.data.days).filter(d => d <= t && (day(d).weight || E.totals(day(d))[0])).sort();
  const start = [ds[0] || t, p.start].sort()[0] < SINCE ? SINCE : [ds[0] || t, p.start].sort()[0];
  const w = ds.find(d => day(d).weight), kg0 = w && E.diffDays(start, w) < 14 ? day(w).weight : p.kg;
  const e0 = p.start < SINCE ? programOn(start).tdee : p.knownTdee || E.formulaTdee(p, kg0, t);
  memo = { d: Store.data.days, p, t, s: E.estimate({ days: Store.data.days, start, today: t, kg0, tdee0: e0 }) };
  return memo.s;
}
const last = () => series().at(-1);
const checkinDue = () => E.diffDays(programs().at(-1).date, today()) >= 7;

/* ---------- foods ---------- */
const fold = x => x.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const nameFoods = () => (foods || []).forEach(f => { const g = lang === 'de' && I18N.foods[f.id]; f.name = g || f.en; f.key = ' ' + fold(g ? g + ' ' + f.en : f.en).replace(/[^a-z0-9%]+/g, ' ') + ' '; });
let wordList = null; const alt = w => { if (lang !== 'de' || w.length < 3) return []; wordList ||= Object.entries(I18N.words).map(([k, v]) => [fold(k), v]); const l = wordList.filter(([k]) => k.startsWith(w) || w.length > 4 && w.startsWith(k) && w.length - k.length < 3); return [...new Set(l.map(x => x[1]))]; }; // German search word to the English names
fetch('foods.json').then(r => r.json()).then(l => { foods = l.map(r => ({ id: r[0], en: r[1], name: r[1], per: r.slice(2, 15), ps: r[15], rank: r[16], ...(r[17] ? { brand: r[17], was: r[18] } : {}), key: '' })); base = new Map(foods.map(f => [f.id, f])); nameFoods(); if (st.dlg?.name === 'add') results(); countOld(); }).catch(() => { foods = null; });
/* The name of a food in bold, below its brand in a smaller size. The name always holds the brand too, so search, links and old entries need nothing else. */
const named = (name, brand) => brand && name.length > brand.length && fold(name).startsWith(fold(brand) + ' ') && fold(brand).length === brand.length ? `<span class="br">${esc(name.slice(0, brand.length))}</span><b>${esc(name.slice(brand.length))}</b>` : `<b>${esc(name)}</b>`;
/* Puts the brand in front of a name, once. Without a brand, or when nothing else is left, the name stays as it is. */
function branded(name, brand) {
  if (!brand || !name) return { name: name || brand }; const n = fold(name), b = fold(brand), even = n.length === name.length && b.length === brand.length; if (even && n === b) return { name };
  const rest = even && n.startsWith(b + ' ') ? name.slice(brand.length + 1) : even && n.endsWith(' ' + b) ? name.slice(0, -brand.length - 1) : name; return { name: brand + ' ' + rest.trim(), brand };
}
/* f is an unchanged copy of the built-in food b. was: the name it had before brands had a field of their own. */
const listed = (f, b) => !!b && (f.name === b.en || f.name === b.was || f.name === I18N.foods[b.id]);
const brandOf = e => { if (!e.ref) return; const b = base.get(e.ref), f = Store.data.foods[e.ref]; return f && !listed(f, b) ? f.brand : b?.brand || f?.brand; };
const nameOf = e => { const b = e.ref && base.get(e.ref); return b?.was && e.name === b.was ? b.en : e.name; };
const copyOf = b => ({ name: b.name, ...(b.brand ? { brand: b.brand } : {}), per: [...b.per], ps: b.ps.map(x => [...x]) });
/* One's own foods. A copy from the built-in list keeps its number, follows the language and is found under both names. */
const own = () => Object.entries(Store.data.foods).map(([id, f]) => { const b = base.get(id), same = listed(f, b), name = same ? b.name : f.name; return { ...f, name, ...(same && b.brand ? { brand: b.brand } : {}), id, own: true, key: ' ' + fold(name) + ' ' + (b?.key || '') }; });
const byId = id => own().find(f => f.id === id) || base.get(id);
/* Counts how often a food was logged, for sorting. A food from the built-in list joins one's own foods the first time. Returns a function that takes the count back; the food itself stays in one's own foods. */
function tally(list, by = 1) {
  const was = new Map(); for (const e of list) {
    if (e.quick || !e.ref) continue; const f = Store.data.foods[e.ref], b = !f && by > 0 && base.get(e.ref); if (!f && !b) continue; if (!was.has(e.ref)) was.set(e.ref, f);
    saveFood(e.ref, f ? { ...f, uses: Math.max(0, (f.uses || 0) + by), ...(by > 0 ? { used: Date.now() } : {}) } : { ...copyOf(b), uses: 1, used: Date.now() });
  }
  return () => { for (const [id, f] of was) { const n = Store.data.foods[id], c = list.filter(e => e.ref === id && !e.quick).length * by; if (!n) continue; const left = Math.max(0, (n.uses || 0) - c); const { used, ...rest } = n, before = f ? f.used : used; saveFood(id, { ...rest, uses: left, ...(before ? { used: before } : {}) }); } };
}
/* Once: counts what is already in the diary, and adds the built-in foods logged so far to one's own. */
function countOld() {
  if (!st.ready || !P() || !base.size || Store.data.me.counted) return; const m = new Map(), names = new Map(Object.entries(Store.data.foods).map(([id, f]) => [f.name, id]));
  for (const [d, x] of Object.entries(Store.data.days)) for (const e of Object.values(x.entries || {})) { if (!e || e.quick) continue; const id = Store.data.foods[e.ref] || base.has(e.ref) ? e.ref : names.get(e.name); if (!id) continue; const v = m.get(id) || { uses: 0, used: 0 }; v.uses++; v.used = Math.max(v.used, e.at > 1e12 ? e.at : +new Date(`${d}T${e.t || '12:00'}`) || 0); m.set(id, v); }
  Store.set('me', 'counted', { at: Date.now() }); for (const [id, v] of m) { const f = Store.data.foods[id], b = base.get(id); saveFood(id, { ...(f || copyOf(b)), ...v }); }
}
function search(q) {
  const raw = fold(q).split(/[^\p{L}0-9%]+/u).filter(Boolean), ws = raw.map(w => w.length > 3 ? w.replace(/(oe|ie)?s$/, m => m === 'oes' ? 'o' : '') : w); if (!ws.length) return [];
  const alts = ws.map(alt);
  const hit = f => { let s = 0; for (const [n, w] of ws.entries()) { let i = f.key.indexOf(' ' + w); if (i < 0) for (const a of alts[n]) { if (a.split(' ').every(x => f.key.includes(' ' + x))) { i = 4 + f.key.indexOf(' ' + a.split(' ')[0]); break; } } if (i < 0 && lang === 'de' && w.length > 3 && f.key.includes(w)) i = 15 + f.key.indexOf(w); if (i < 0) return -1; s += i; } return s; };
  const out = []; for (const f of [...own(), ...(foods || []).filter(f => !Store.data.foods[f.id])]) { const s = hit(f); if (s >= 0) out.push([(f.own ? s - 400 : f.rank ? s * .3 + f.rank * .5 - 200 : s + f.name.length * .4) - raw.filter(w => f.key.includes(' ' + w + ' ')).length * 5, f]); }
  if (!out.length && lang === 'de' && /[aou]e/i.test(q)) return search(q.replace(/([aou])e/gi, '$1')); // umlauts typed as ae, oe, ue
  return out.sort((a, b) => a[0] - b[0]).slice(0, 60).map(x => x[1]);
}
function recents() {
  const m = new Map(), from = E.addDays(today(), -60);
  for (const d of Object.keys(Store.data.days).filter(d => d >= from).sort()) for (const e of Object.values(day(d).entries || {})) if (e && !e.quick) { const k = nameOf(e); m.set(k, { e: k === e.name ? e : { ...e, name: k }, d, c: (m.get(k)?.c || 0) + 1 }); }
  const h = +now().slice(0, 2), t = today();
  const seen = new Set([...m.values()].map(x => x.e.ref)), rest = own().filter(f => f.used && !m.has(f.name) && !seen.has(f.id)).sort((a, b) => b.used - a.used).map(f => ({ ...entryOf(f, f.ps?.length ? 1 : 100, unitsOf(f)[0]), t: now() })); // no longer in the diary, but still one's own
  return [...m.values()].map(x => ({ ...x, s: x.c - E.diffDays(x.d, t) * .4 - Math.abs(h - +x.e.t.slice(0, 2)) * .3 })).sort((a, b) => b.s - a.s).map(x => x.e).concat(rest).slice(0, 25);
}
const scale = (per, g) => per.map(v => Math.round(v * g) / 100);
function recipeCalc(r) { const t = Array(E.NUTS).fill(0); let g = 0; for (const i of r.items) { g += i.g; i.n.forEach((v, k) => t[k] += v); } const w = r.cooked || g || 100; return { per: t.map(v => Math.round(v / w * 1e4) / 100), ps: [[Math.round(w / (r.servings || 1) * 10) / 10, $t('1 serving')]], t, w }; }

/* ---------- motion: it shows what changed, starts from what is on the screen, and never holds up a tap ---------- */
const calm = matchMedia('(prefers-reduced-motion:reduce)'), GLIDE = 'cubic-bezier(.2,.8,.2,1)', soft = q => 1 - (1 - q) ** 3, CALMLY = 'cubic-bezier(.45,0,.25,1)', LONG = 620, SPRING = 'cubic-bezier(.3,1.3,.5,1)', ASIDE = 'translateX(-46%)';
let gently = false; const gentle = f => { gently = true; try { f(); } finally { gently = false; } }; // deleting and restoring: starts softly and settles slowly
/* What an undo has brought back gets an outline for a moment. */
let returning = false; const mark = el => { if (!returning || calm.matches) return; el.classList.add('back'); const a = el.animate([{ opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 1200, delay: 560, easing: 'ease-in-out', fill: 'backwards', pseudoElement: '::after' }); a.onfinish = a.oncancel = () => el.classList.remove('back'); };
const gone = el => { for (const x of [el, ...el.querySelectorAll('*')]) for (const k of ['id', 'name', 'data-a', 'data-id', 'data-n', 'data-b']) x.removeAttribute(k); el.inert = true; el.setAttribute('aria-hidden', 'true'); el.classList.add('gone'); return el; }; // what is only still leaving the screen
/* Forward comes in from the right, back from the left. */
const slide = (el, d) => { if (!calm.matches && d) for (const x of [el].flat()) x?.animate([{ transform: `translateX(${d * 56}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.7,.3,1)' }); };
/* Numbers and bars that move from their old value to the new one. roll() marks a number, data-b a bar. */
const roll = (k, v, one, z) => `<span class="rl" data-n="${k}" data-v="${v}"${+z ? ` data-z="${+z}"` : ''}${one ? ' data-one' : ''}>${(one ? N1 : N0)(v)}</span>`;
const Count = (() => {
  const last = {}; let live = new Set(), on = false;
  const at = (x, t) => { if (x.t0 === undefined) return x.v; const p = soft(Math.min(1, Math.max(0, (t - x.t0) / x.ms))); return x.f ? x.f(p) : x.a + (x.v - x.a) * p; };
  const draw = (x, v) => { if (x.bar) x.el.style.width = v + '%'; else x.el.textContent = (x.one ? N1 : N0)(v); };
  function step() { const t = performance.now(); for (const x of live) { if (!x.el.isConnected) { live.delete(x); continue; } if (t - x.t0 >= x.ms) { draw(x, x.v); x.t0 = undefined; live.delete(x); } else draw(x, at(x, t)); } on = live.size > 0; if (on) requestAnimationFrame(step); }
  /* A bar with a part above the target fills as one: first up to the target, then the rest. */
  const fill = (v, base, rest) => p => Math.max(0, Math.min(v, p * (base + v + rest) - base));
  /* id says what the numbers belong to. For another food they are simply shown. fresh: the macros of a day start from zero. */
  function run(root, name, id, wait = 0, fresh = false) {
    const was = last[name]?.id === id ? last[name].m : null, m = new Map(), t = performance.now(); last[name] = { id, m };
    for (const el of root.querySelectorAll('.rl,[data-b]')) {
      const bar = 'b' in el.dataset, k = bar ? 'b' + el.dataset.b : el.dataset.n, x = { el, bar, one: 'one' in el.dataset, v: bar ? parseFloat(el.style.width) || 0 : +el.dataset.v, ms: 640 }, o = was?.get(k); m.set(k, x); if (calm.matches) continue;
      if (fresh && el.closest('.mac')) { x.a = +el.dataset.z || 0; if (bar) x.f = fill(x.v, m.get('b' + el.previousElementSibling?.dataset.b)?.v || 0, parseFloat(el.nextElementSibling?.style.width) || 0); x.ms = 950; x.t0 = t + wait; draw(x, at(x, t)); live.add(x); continue; } if (!o) continue;
      if (o.v === x.v && o.t0 !== undefined) { x.a = o.a; x.t0 = o.t0; x.f = o.f; x.ms = o.ms; } else { const a = at(o, t); if (Math.abs(a - x.v) < (x.one ? .05 : .5)) continue; x.a = a; x.t0 = t + wait; } draw(x, at(x, t)); live.add(x);
    }
    if (live.size && !on) { on = true; requestAnimationFrame(step); }
  }
  return { run };
})();
/* Rows of a food list glide to their new place; when they are sorted, those that move up are lifted over the others. A deleted one leaves to the left before the gap closes, a restored one comes back the same way once there is room. */
const Flow = (() => {
  const key = el => el.querySelector('.ent').dataset.id, seen = (y, h) => y < innerHeight + 40 && y + h > -40;
  return root => {
    if (calm.matches || !root.childElementCount) return { after() { } }; const slow = gently, T = { duration: 260, easing: GLIDE };
    const boxes = () => root.matches('.rows') ? [root] : [...root.querySelectorAll('.rows')], was = boxes().map(b => { const m = new Map(), out = [...b.querySelectorAll('.it.gone')]; for (const el of b.querySelectorAll('.it:not(.gone)')) { const r = el.getBoundingClientRect(); m.set(key(el), { el, y: r.top, h: r.height }); } return { m, out }; });
    return { after() { boxes().forEach((b, n) => {
      const o = was[n]; if (!o) return; const top = b.getBoundingClientRect().top, rows = [...b.querySelectorAll('.it')].map(el => [el, key(el), el.getBoundingClientRect()]), ways = new Set(rows.map(([, id, r]) => o.m.has(id) ? Math.sign(Math.round(o.m.get(id).y - r.top)) : 0)), wave = ways.has(1) && ways.has(-1) ? 20 : 0, M = slow ? { duration: LONG - 120, delay: b.querySelector('.it') && o.m.size > rows.length ? 120 : 0, easing: CALMLY } : wave ? { duration: 460, easing: 'cubic-bezier(.3,.1,.2,1)' } : T; let i = 0; // when rows cross, they leave one after the other
      for (const [el, id, r] of rows) { const p = o.m.get(id); o.m.delete(id); if (!p) { if (seen(r.top, r.height)) { if (slow) { el.animate([{ transform: ASIDE, opacity: 0 }, { opacity: 1, offset: .5 }, { transform: 'none', opacity: 1 }], { duration: 440, delay: 220, easing: SPRING, fill: 'backwards' }); mark(el); } else el.animate([{ clipPath: 'inset(0 0 100% 0)', opacity: 0 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], T); } continue; } const d = Math.max(-innerHeight, Math.min(innerHeight, p.y - r.top)); if (Math.abs(d) > .5 && (seen(p.y, p.h) || seen(r.top, r.height))) { const t = { ...M, delay: (M.delay || 0) + wave * Math.min(9, i++), fill: 'backwards' }; el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], t); if (wave && d > 0) el.animate([{ scale: 1, boxShadow: '0 0 0 #0000', borderRadius: '0px', zIndex: 2 }, { scale: 1.03, boxShadow: '0 14px 26px -8px #00000059', borderRadius: '16px', zIndex: 2, offset: .3 }, { scale: 1, boxShadow: '0 0 0 #0000', borderRadius: '0px', zIndex: 2 }], { duration: t.duration, delay: t.delay }); } }
      for (const el of o.out) b.append(el);
      for (const { el, y, h } of o.m.values()) if (seen(y, h)) { gone(el); for (const a of el.getAnimations()) a.cancel(); Object.assign(el.style, { position: 'absolute', left: 0, right: 0, top: y - top + 'px', height: h + 'px' }); b.append(el); el.animate(slow ? [{ transform: 'none', opacity: 1 }, { transform: ASIDE, opacity: 0 }] : [{ clipPath: 'inset(0 0 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 100% 0)', opacity: 0 }], slow ? { duration: 400, easing: 'cubic-bezier(.45,0,.4,1)', fill: 'forwards' } : { duration: 200, easing: GLIDE, fill: 'forwards' }).onfinish = () => el.remove(); }
    }); } };
  };
})();
/* Entries of the food log and ingredients: here the space itself closes and opens, and everything below follows. */
const Fold = (() => {
  const T = { duration: LONG, easing: CALMLY }, KEYS = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth', 'marginBottom', 'opacity', 'transform'];
  const pose = el => { const c = getComputedStyle(el); return { height: el.getBoundingClientRect().height + 'px', ...Object.fromEntries(KEYS.map(k => [k, c[k]])) }; };
  const flat = el => ({ height: '0px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', marginBottom: '0px', opacity: 0, transform: el.matches('.none') ? 'none' : ASIDE });
  /* What leaves goes to the left first, then its space closes; what returns gets its space first. */
  const go = (el, a, b, done) => { el.style.minHeight = '0'; el.style.overflow = 'hidden'; el.animate([a, done ? { opacity: 0, transform: b.transform, offset: .55 } : { opacity: a.opacity, transform: a.transform, offset: .3 }, b], { ...T, fill: done ? 'forwards' : 'none' }).onfinish = done || (() => { el.style.minHeight = el.style.overflow = ''; }); };
  const grow = (el, from) => { if (calm.matches) return; const to = pose(el); go(el, from || flat(el), to); mark(el); };
  const shut = (el, from) => { gone(el); for (const a of el.getAnimations()) a.cancel(); go(el, from, flat(el), () => { const box = el.parentNode; el.remove(); if (box?.matches('.slots:empty')) box.remove(); }); };
  /* Puts what has left the page back in its place, to close there. was: the old elements in order, now(k): the new one. */
  function mend(box, was, now) {
    let next = null; for (const o of was.toReversed()) { const n = now(o.k); if (n) { if (o.out || o.busy) grow(n, o.p); next = n; continue; } box.insertBefore(o.el, next?.parentNode === box ? next : null); if (!o.out) shut(o.el, o.p); next = o.el; }
  }
  const note = (el, k) => ({ el, k: k ?? el.dataset.was, out: el.classList.contains('gone'), busy: el.getAnimations().length > 0, p: pose(el) });
  const list = (box, sel, k) => [...box?.querySelectorAll(':scope>' + sel) || []].map(el => { el.dataset.was ??= el.dataset[k]; return note(el); });
  function log() {
    if (calm.matches) return { after() { } }; const slots = list(view.querySelector('.slots'), '.slot', 'h').map(s => ({ ...s, kids: list(s.el, '.it', 'id') })), none = [...view.querySelectorAll('.none')].map(el => note(el, 'none'));
    return { after() {
      let box = view.querySelector('.slots'); const empty = view.querySelector('.none'); if (!box) { if (!slots.length) return; box = document.createElement('div'); box.className = 'slots'; empty.before(box); box.animate({ marginTop: ['14px', '0px'] }, { ...T, fill: 'forwards' }); } else if (none.length && !slots.length) box.animate({ marginTop: ['0px', '14px'] }, T);
      const now = new Map([...box.children].map(el => [el.dataset.h, el])); mend(box, slots, k => now.get(k)); for (const [h, el] of now) if (!slots.some(s => s.k === h)) grow(el);
      for (const s of slots) { const el = now.get(s.k); if (!el || s.out) continue; const kids = new Map([...el.querySelectorAll('.it')].map(x => [x.dataset.id, x])); mend(el, s.kids, k => kids.get(k)); for (const [id, x] of kids) if (!s.kids.some(q => q.k === id)) grow(x); }
      const o = none[0]; if (empty) { if (!o || o.out || o.busy) grow(empty, o?.p); } else if (o) { box.after(o.el); if (!o.out) shut(o.el, o.p); }
    } };
  }
  return { log, grow, pose, shut };
})();
/* A row grows into its detail screen, and the screen shrinks back into the row. */
const Grow = (() => {
  const FULL = 'inset(0px 0px 0px 0px round 0px)', T = { duration: 380, easing: GLIDE }; let from = null, over = null, under = null;
  const hole = r => `inset(${Math.max(0, r.top)}px ${Math.max(0, document.documentElement.clientWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 8px)`, name = b => [b.dataset.a, b.dataset.id ? 'id' : 'i', b.dataset.id || b.dataset.i], frame = b => (b.closest('.it') || b).getBoundingClientRect();
  function layer(z) { const l = document.createElement('div'), y = dlg.scrollTop; l.className = 'layer'; l.style.zIndex = z; l.append(...dlg.childNodes); gone(l); document.body.append(l); l.scrollTop = y; return l; }
  /* The heading starts where the name stands in the row. */
  function inside(el, r, t, back) { const h = el.querySelector('.dh'), b = el.querySelector('.db'); if (!h || !b) return; const y = r.top + (r.height - h.offsetHeight) / 2, run = (x, k) => x?.animate(back ? k.toReversed() : k, { ...t, fill: back ? 'forwards' : 'none' }); if (back) for (const [x, ms] of [[h, 130], [b, 90]]) x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' }); run(h, [{ transform: `translateY(${y}px)` }, { transform: 'none' }]); run(b, [{ transform: `translateY(${y}px)`, ...(back ? {} : { opacity: 0 }) }, { transform: 'none', ...(back ? {} : { opacity: 1 }) }]); run(el.querySelector('#dlgt') || h.querySelector('h2'), [{ transform: 'translateX(-36px)' }, { transform: 'none' }]); for (const x of h.querySelectorAll('.ic')) run(x, [{ opacity: 0 }, { opacity: 1 }]); }
  const clear = () => { under?.remove(); under = null; for (const a of dlg.getAnimations()) a.cancel(); };
  return {
    from: b => { if (!calm.matches) from = { k: name(b), r: frame(b) }; },
    /* Before and after a new screen is put in place. True when it grows out of a row. */
    ready() { if (from) from.clip = over?.isConnected && String(over.k) === String(from.k) ? getComputedStyle(over).clipPath : hole(from.r); over?.remove(); over = null; clear(); if (from && dlg.open) under = layer(3); },
    open(args) { if (!from) return false; const f = from, u = under; from = null; args.born = f.k; dlg.animate([{ clipPath: f.clip }, { clipPath: FULL }], T).onfinish = () => u?.remove(); inside(dlg, f.r, T); return true; },
    /* Takes the current screen off, to shrink once the one below is in place. */
    lift(k, drop) { from = null; if (!k || calm.matches) return () => false; const clip = dlg.getAnimations().length ? getComputedStyle(dlg).clipPath : FULL, l = layer(5); l.k = k;
      return () => { const b = (dlg.open ? dlg : view).querySelector(`[data-a="${k[0]}"][data-${k[1]}="${CSS.escape(k[2])}"]`), f = b && frame(b), r = f && (drop ? new DOMRect(f.left, f.top, f.width, 0) : f); over?.remove(); if (!r || r.bottom < 0 || r.top > innerHeight) { l.remove(); return false; } over = l; const t = drop ? { duration: 480, easing: CALMLY, fill: 'forwards' } : { duration: 340, easing: GLIDE, fill: 'forwards' }; l.animate([{ clipPath: clip === 'none' ? FULL : clip }, { clipPath: hole(r) }], t).onfinish = () => l.remove(); l.animate([{ opacity: 1 }, { opacity: 0 }], drop ? { duration: 260, delay: 20, easing: 'ease-out', fill: 'both' } : { duration: 150, delay: 100, fill: 'both' }); /* its text goes first, then the row shows */ inside(l, r, t, true); return true; }; }
  };
})();

/* ---------- toast, undo ---------- */
let tt, undoFor = null; // the screen that an undo belongs to; without it there is nothing left to restore
const hush = () => { if (undoFor && undoFor !== st.dlg?.args && !st.stack.some(x => x.args === undoFor || x.args.recipe === undoFor)) { undoFor = undoFn = null; $('#toast').className = ''; } };
function toast(msg, undo, owner) { undoFn = undo || null; undoFor = owner || null; const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button class="txt" data-a="undo">${$t('Undo')}</button>` : ''}`; el.className = 'on'; clearTimeout(tt); tt = setTimeout(() => el.className = '', 6000); }
function addEntries(list, date = st.date, msg = '') {
  const patch = {}, ids = []; Ring.due(); for (const e of list) { const id = uid(); ids.push(id); patch[id] = { t: now(), ...e, at: Date.now() }; }
  Store.patchDay(date, { entries: patch }); const back = tally(list);
  toast(msg || (list.length === 1 ? $t`Added ${list[0].name}` : $t`Added ${list.length} foods`), () => { Ring.due(2); Store.patchDay(date, { entries: Object.fromEntries(ids.map(i => [i, null])) }); back(); });
}

const backupDue = () => E.diffDays(Store.data.me.backup?.at || P().start, today()) >= (Store.hosted ? 7 : 14);

/* ---------- Today ---------- */
/* How the day fills the ring: the start and length of each macro and of what is above the target, as parts of a full turn. The fourth part stands for calories logged without macros. */
function turns(t, g) {
  const kc = MAC.map(m => Math.max(0, t[m[2]] * m[5])), sum = kc.reduce((a, b) => a + b, 0), full = Math.min(1, Math.max(0, t[0] / g.k)); let at = 0;
  return { arcs: [...kc.map(x => sum ? x / sum * full : 0), sum ? 0 : full].map(l => { const o = at; at += l; return [l, o]; }), over: t[0] - g.k > .5 ? Math.max(.007, Math.min(1, t[0] / g.k - 1)) : 0 };
}
/* Puts the parts into the circles of a ring. */
function wind(svg, t, g, gap, least = 0) {
  const { arcs, over } = turns(t, g), put = (c, l, o, gap) => { const C = 2 * Math.PI * c.r.baseVal.value, n = l * C; c.style.strokeDasharray = `${n > gap / 3 ? Math.max(gap / 3, n - gap) : 0}px ${C}px`; c.style.strokeDashoffset = -o * C + 'px'; c.style.visibility = n > gap / 3 ? '' : 'hidden'; };
  if (gap) arcs.forEach(([l, o], i) => put(svg.querySelector('.a' + i), l, o, gap)); else lines(svg, arcs); put(svg.querySelector('.ov'), over && Math.max(least, over), 0, 0);
}
/* On the plate the ring consists of 44 slanted blades. Each blade has one colour; only the last one can be cut, so that the ring grows smoothly. */
const BLADES = 44, FACE = [.14, .86], TWIST = 5.75 * Math.PI / 180;
const blade = (a, b) => 'M' + [[97, a, -1], [127, a, 1], [127, b, 1], [97, b, -1]].map(([r, x, t]) => { const w = x * 2 * Math.PI / BLADES + t * TWIST; return (185 + r * Math.cos(w)).toFixed(2) + ' ' + (150 + r * Math.sin(w)).toFixed(2); }).join('L') + 'z';
function lines(svg, arcs) {
  const end = Math.max(...arcs.map(([l, o]) => l + o)) * BLADES, stop = x => x * BLADES >= end - .001 ? end && Math.max(end, FACE[0] + .12) : Math.min(end, Math.round(x * BLADES)), parts = arcs.map(([l, o]) => l ? [stop(o), stop(o + l)] : [0, 0]);
  svg.querySelectorAll('.bl').forEach((el, i) => { const k = parts.findIndex(([a, b]) => a <= i && b > i + FACE[0]), to = k < 0 ? 0 : Math.min(parts[k][1] >= end - .001 ? end : i + 1, i + FACE[1]), v = k + ':' + to.toFixed(2); if (el.now === v) return; el.now = v; el.style.visibility = k < 0 ? 'hidden' : ''; if (k < 0) return; el.setAttribute('fill', `url(#m${k})`); el.setAttribute('d', blade(i + FACE[0], Math.max(to, i + FACE[0] + .12))); });
}
/* The large number: what was eaten, or what is left. The choice is also kept in localStorage, which is written at the moment of the tap. */
let shows = ''; try { shows = localStorage.getItem('macroscore.plate') || ''; } catch { }
const eaten = () => (shows || prefs().plate) === 'eaten';
function plate(t, g) {
  const all = [...Array(BLADES).keys()], tone = (id, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb,${c} 78%,#fff)"/><stop offset="1" style="stop-color:${c}"/></linearGradient>`, grad = (id, at, ...c) => `<linearGradient id="${id}" ${at}>${c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="var(--${x})"/>`).join('')}</linearGradient>`;
  return `<button class="plb" data-a="flip" aria-description="${$t('Swap left and consumed')}"><svg class="plate" viewBox="0 0 370 304" role="img" aria-label="${$t`${N0(t[0])} of ${N0(g.k)} kcal eaten`}">
<defs>${grad('gp', 'x1=".2" y1="0" x2=".8" y2="1"', 'pl1', 'pl2')}${grad('gh', 'x1=".2" y1="0" x2=".8" y2="1"', 'hu2', 'hu1')}${grad('gr', 'x1=".1" y1="0" x2=".9" y2="1"', 'rim', 'rim0', 'rim1')}${grad('gc', 'x1="0" y1="0" x2="1" y2="0"', 'cu1', 'cu2', 'cu3')}${[...MAC.map(m => m[4]), 'var(--mute)'].map((c, i) => tone('m' + i, c)).join('')}<radialGradient id="gs"><stop offset=".74" stop-color="var(--drop)"/><stop offset="1" stop-color="var(--drop)" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="185" cy="166" rx="162" ry="156" fill="url(#gs)"/><circle cx="185" cy="150" r="142" fill="url(#gp)"/><circle cx="185" cy="150" r="141" fill="none" stroke="url(#gr)" stroke-width="2"/>
<g class="turn"><path class="tr" fill="var(--track)" d="${all.map(i => blade(i + FACE[0], i + FACE[1])).join('')}"/>${all.map(() => '<path class="bl"/>').join('')}<circle class="ov" cx="185" cy="150" r="134" fill="none" stroke="var(--candy)" stroke-width="6"/></g><circle cx="185" cy="150" r="90" fill="url(#gh)" stroke="url(#gr)" stroke-width="1.2"/>
<g fill="url(#gc)"><path class="fork" d="M5 51a2 2 0 0 1 4 0v34a2 2 0 0 0 4 0V51a2 2 0 0 1 4 0v34a2 2 0 0 0 4 0V51a2 2 0 0 1 4 0v34a2 2 0 0 0 4 0V51a2 2 0 0 1 4 0v42q0 12-9 15v138a5 5 0 0 1-10 0V108q-9-3-9-15z"/><path class="knife" d="M356 53v193a5 5 0 0 1-10 0V134h-5q-4 0-4-4C337 92 341 65 349 51q1.5-2 3.5-2 3.5 0 3.5 4z"/></g>
<text class="e" x="185" y="106"><tspan class="e1"></tspan><tspan></tspan></text><text class="n" x="184" y="151"></text><text class="l" x="185" y="176">KCAL</text><text class="w" x="185" y="195"></text><g class="dots"><circle cx="180" cy="213" r="2.6"/><circle cx="190" cy="213" r="2.6"/><circle class="dot" cx="${eaten() ? 190 : 180}" cy="213" r="2.6"/></g></svg></button>`;
}
/* The ring on the plate and its small copy in the menu bar. After food has been logged, both grow to their new length. */
const Ring = (() => {
  const MS = 950, spring = q => 1 + 2.9 * (q - 1) ** 3 + 1.9 * (q - 1) ** 2; let seen = null, run = null, small = null, due = 0;
  const mix = (a, b, f) => a + (b - a) * f;
  /* Draws the plate at a moment of the growth: q runs from 0 to 1. a: the values at the start, w: the ring at the start, h: the targets at the start. */
  function paint(svg, r, q) {
    const { a, t, g, w = a, h = g, even } = r, at = (a, f) => t.map((v, i) => Math.max(0, mix(a[i], v, f))), up = t[0] >= a[0] && !even, f = soft(q), n = at(a, f), arcs = at(w, up ? spring(q) : f), aim = Object.fromEntries(Object.keys(g).map(k => [k, mix(h[k], g[k], f)])), left = aim.k - n[0], hop = up ? Math.sin(Math.PI * Math.min(1, q * 1.15)) : 0, o = left < -.5, x = eaten(); wind(svg, arcs, aim, 0); Object.assign(r, { n, arcs, aim });
    svg.querySelector('.turn').style.transform = q < 1 ? `rotate(-90deg) scale(${1 + .06 * hop})` : '';
    const [big, small, rest, word, fly] = ['.n', '.e1', '.e1+tspan', '.w', '.fly'].map(c => svg.querySelector(c)), rem = N0(Math.abs(left)), had = N0(n[0]), red = 'var(--over)', line = (o && x ? $t`${rem} over ${N0(aim.k)}` : $t`${x ? rem : had} of ${N0(aim.k)}`);
    big.textContent = x ? had : rem; big.style.fill = o && !x ? red : ''; small.textContent = x ? rem : had; small.style.fill = o && x ? red : ''; rest.textContent = line.slice(small.textContent.length); word.textContent = x ? $t('consumed') : o ? $t('over') : $t('left'); if (fly) fly.textContent = small.textContent;
  }
  /* From one day to another the macro card stays where it is; its numbers and bars move with the ring. */
  function bars() {
    if (!run?.day || !run.n) return; const end = run.q >= 1;
    view.querySelectorAll('.mac>div').forEach((row, i) => {
      const m = MAC[i], v = run.n[m[2]], x = run.aim[m[0]], over = v - x >= .5, last = run.t[m[2]] - run.g[m[0]] >= .5, [bar, p] = [row.querySelector('.bar'), row.lastElementChild], [a, b] = widths(v, x);
      row.querySelector('.m .rl').textContent = N0(v); row.querySelector('.aim').textContent = N0(x); bar.firstElementChild.style.width = a + '%'; let ex = bar.querySelector('.ex'); if (over && !ex) { ex = document.createElement('i'); ex.className = 'ex'; ex.dataset.b = 'x' + m[0]; bar.append(ex); } if (ex) ex.style.width = b + '%'; if (end && !last) ex?.remove();
      const [cls, html] = note(m, v, x, over === last ? +row.dataset.c : 0); if (p.className !== cls || row.over !== over) { p.className = cls; if ((row.over ?? last) !== over) p.innerHTML = html; row.over = over; } if (end) p.innerHTML = html; p.querySelector('.rl').textContent = N0(Math.abs(v - x));
    });
  }
  const go = (r, svg) => { const going = !!run; run = r; r.q = 0; paint(svg, r, 0); if (!going) requestAnimationFrame(step); };
  const pos = () => run.q = Math.min(1, Math.max(0, (performance.now() - run.t0) / (run.day ? 760 : MS)));
  function step() {
    if (!run) return; const svg = $('#view .plate'); if (!svg || run.d !== st.date) { run = null; return; }
    const q = pos(); paint(svg, run, q); bars(); if (q < 1) requestAnimationFrame(step); else run = null;
  }
  /* Called whenever the page is drawn or a screen closes. Behind an open screen the ring waits. fresh: the way back to this tab, so it fills from zero. from: the day shown before, whose values are the start. */
  function grow(fresh, from) {
    const svg = $('#view .plate'); if (!svg || !P()) return 0; const d = st.date, t = E.totals(day(d)), g = targetOn(d), was = seen?.d === d ? seen.t : null;
    if (dlg.open) { paint(svg, { a: was || t, t: was || t, g }, 1); return 0; } seen = { d, t }; const more = was && Math.abs(t[0] - was[0]) > .5 && !calm.matches;
    if (from && !calm.matches) { due = 0; go({ d, a: run?.n || E.totals(day(from)), w: run?.arcs, h: run?.aim || targetOn(from), t, g, t0: performance.now(), even: true, day: true }, svg); return 0; }
    if (fresh && !calm.matches) { due = 0; go({ d, a: t.map(() => 0), t, g, t0: performance.now() + 140, even: true }, svg); return 140; }
    const show = due && more && svg.getBoundingClientRect().top < -40, late = show && due > 1 ? 460 : 0; due = 0; if (show) setTimeout(() => { if (!dlg.open && route() === 'today') Snap.stop(), scrollTo({ top: 0, behavior: 'smooth' }); }, late); // the food log is below the ring, so the ring comes back into view first; a row that closes is seen before
    if (more) { const o = run?.d === d ? run : null, wait = show ? late + 420 : 120; go({ d, a: o?.n || was, w: o?.arcs || was, t, g, t0: performance.now() + (o ? 0 : wait) }, svg); return wait; }
    if (run?.d === d && Math.abs(run.t[0] - t[0]) < .5) { run.g = g; paint(svg, run, pos()); return 0; } run = null; paint(svg, { a: t, t, g }, 1); return 0;
  }
  /* A tap on the plate: the two numbers trade places. Each travels on its own side, so that they do not cross; the unit stays, and only the word below it changes. */
  const seat = svg => {
    const S = svg.getBoundingClientRect(), k = 370 / S.width, n = svg.querySelector('.n'), box = n.getBBox(), rise = (n.y.baseVal[0].value - box.y) / box.height, e = svg.querySelector('.e'), fly = svg.querySelector('.fly'), len = svg.querySelector('.e1').textContent.length;
    const of = el => { const b = el.getBoundingClientRect(), c = getComputedStyle(el); return { x: (b.left + b.width / 2 - S.left) * k, y: (b.top + b.height * rise - S.top) * k, fontSize: c.fontSize, fontWeight: c.fontWeight, fontStretch: c.fontStretch, fill: c.fill }; };
    const c = getComputedStyle(svg.querySelector('.e1')), a = e.getStartPositionOfChar(0), b = e.getEndPositionOfChar(len - 1);
    return { big: of(n), small: fly ? of(fly) : { x: (a.x + b.x) / 2, y: a.y, fontSize: c.fontSize, fontWeight: c.fontWeight, fontStretch: c.fontStretch, fill: c.fill }, rest: e.getStartPositionOfChar(len).x, word: svg.querySelector('.w').textContent };
  };
  function flip() {
    const p = { ...prefs() }, svg0 = $('#view .plate'), from = calm.matches || !svg0 ? null : seat(svg0); shows = eaten() ? 'left' : 'eaten'; try { localStorage.setItem('macroscore.plate', shows); } catch { } if (shows === 'left') delete p.plate; else p.plate = shows; Store.set('me', 'prefs', p); grow(); const svg = $('#view .plate'); if (!from || !svg) return;
    svg.querySelectorAll('.fly,.bye').forEach(x => x.remove()); svg.getAnimations({ subtree: true }).forEach(a => a.cancel()); const to = seat(svg), T = { duration: 440, easing: 'cubic-bezier(.35,.05,.15,1)' }, text = (cls, x, y, s) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'text'); e.setAttribute('class', cls); e.setAttribute('x', x); e.setAttribute('y', y); e.textContent = s; svg.append(e); return e; };
    const travel = (el, a, b, side) => { const { x, y, ...look } = a, { x: u, y: v, ...end } = b, half = k => `${(parseFloat(a[k]) + parseFloat(b[k])) / 2}`; return el.animate([{ transform: `translate(${x - u}px,${y - v}px)`, ...look }, { transform: `translate(${(x - u) / 2 + side}px,${(y - v) / 2}px)`, fontSize: half('fontSize') + 'px', opacity: .55, offset: .42 }, { transform: 'none', ...end }], T); };
    const fly = text('fly', to.small.x, to.small.y, svg.querySelector('.e1').textContent); svg.classList.add('sw'); travel(svg.querySelector('.n'), from.small, to.big, 40); travel(fly, from.big, to.small, -40).finished.then(() => { fly.remove(); svg.classList.remove('sw'); }, () => { });
    svg.querySelector('.e1+tspan').parentNode.animate([{ transform: `translateX(${from.rest - to.rest}px)`, opacity: 1 }, { opacity: 0, offset: .16 }, { opacity: 0, offset: .55 }, { transform: 'none', opacity: 1 }], T); const w = svg.querySelector('.w'), bye = text('w bye', 185, 195, from.word);
    bye.animate([{ opacity: 1 }, { transform: 'translateY(-7px)', opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.then(() => bye.remove(), () => { }); w.animate([{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, delay: 130, easing: GLIDE, fill: 'backwards' });
    svg.querySelector('.dot').animate([{ transform: `translateX(${eaten() ? -10 : 10}px)` }, { transform: 'none' }], T); svg.animate([{ transform: 'scale(.972)' }, { transform: 'none' }], { duration: 460, easing: SPRING });
  }
  /* The icon always shows the current day, whichever day is open. A small excess is drawn a little longer, to be visible at this size. */
  function icon() {
    const d = today(), svg = $('nav a[href="#today"] svg'), t = E.totals(day(d)); if (!svg) return; wind(svg, t, targetOn(d), 1, .07);
    if (small?.d === d && t[0] > small.k + .5 && !calm.matches) svg.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.42)', offset: .35 }, { transform: 'scale(.9)', offset: .62 }, { transform: 'scale(1.08)', offset: .82 }, { transform: 'scale(1)' }], { duration: 720, easing: 'ease-out' }); small = { d, k: t[0] };
  }
  return { grow, bars, flip, icon, due: (n = 1) => { due = n; } }; // 2: a row closes or opens first
})();
/* The menu below the plus on the foods page. A tap anywhere else closes it, and does nothing more. */
const Menu = (() => {
  let top = 0; const box = () => $('#addm'), on = () => !!box() && !box().hidden;
  const set = v => { const m = box(); if (!m || on() === v) return; m.hidden = !v; top = scrollY; $('[data-a=addmenu]').setAttribute('aria-expanded', v); watchBack(); };
  document.addEventListener('click', e => { if (!on() || e.target.closest('[data-a=addmenu]')) return; if (!e.target.closest('#addm')) { e.preventDefault(); e.stopPropagation(); } set(false); }, true); addEventListener('scroll', () => { if (Math.abs(scrollY - top) > 24) set(false); }, { passive: true });
  return { on, shut: () => set(false), flip: () => set(!on()) };
})();
function weekStrip() {
  const s = E.addDays(st.date, -((E.dow(st.date) + 6) % 7));
  return `<div class="wk">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = E.addDays(s, i), t = E.totals(day(d)), g = targetOn(d).k, sum = t[1] * 4 + t[2] * 4 + t[3] * 9 || 1, h = Math.min(1, t[0] / g / 1.15);
    return `<button data-a="goto" data-d="${d}" ${d === st.date ? 'aria-current="date"' : ''} ${d > today() ? 'disabled' : ''} aria-label="${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${$t`${N0(t[0])} of ${N0(g)} kcal`}"><span class="t">${MAC.map(m => `<i style="height:${t[m[2]] * m[5] / sum * h * 100}%;background:${m[4]}"></i>`).join('')}</span>${fmt(d, { weekday: 'short' })}${gameOn() ? `<b class="ws">${d <= today() ? E.dayScore(day(d), targetOn(d))?.total ?? '–' : ''}</b>` : ''}</button>`; }).join('')}</div>`;
}
const widths = (v, x) => [Math.min(100, x / Math.max(x, v) * 100 * Math.min(1, v / (x || 1))) || 0, v > x ? (v - x) / v * 100 : 0]; // the bar and its part above the target
const note = (m, v, x, cost) => v - x >= .5 ? ['exb', `<span>${$t`${roll('o' + m[0], v - x)} g over`}</span>${cost ? `<span>${$t`−${cost} pts`}</span>` : ''}`] : [v < x && v >= .8 * x ? 'm near' : 'm', $t`${roll('l' + m[0], Math.max(0, x - v), 0, x)} g left`];
function vToday() {
  const d = st.date, D = day(d), t = E.totals(D), g = targetOn(d), rel = E.diffDays(d, today()), sc = E.dayScore(D, g);
  const es = Object.entries(D?.entries || {}).filter(x => x[1]).sort((a, b) => a[1].t < b[1].t ? 1 : a[1].t > b[1].t ? -1 : b[1].at - a[1].at);
  const hrs = {}; for (const x of es) (hrs[x[1].t.slice(0, 2)] ||= []).push(x);
  return `<section class="band"><div class="hero"><div class="row date"><button class="ic" data-a="goto" data-d="${E.addDays(d, -1)}" aria-label="${$t('Previous day')}" ${d <= SINCE ? 'disabled' : ''}>${ICON.back}</button><div class="pick"><h1>${longDay(d)}</h1><input type="date" id="dpick" aria-label="${$t('Choose a day')}" value="${d}" min="${SINCE}" max="${today()}"></div><button class="ic" data-a="goto" data-d="${E.addDays(d, 1)}" aria-label="${$t('Next day')}" ${rel <= 0 ? 'disabled' : ''}>${ICON.next}</button></div>
${plate(t, g)}<div class="side"><div class="mac panel">${MAC.map(m => { const v = t[m[2]], x = g[m[0]], over = v - x >= .5, part = over && gameOn() && !D?.status && sc?.parts.find(q => q.key === m[0]), cost = part ? part.max - part.pts : 0, [cls, txt] = note(m, v, x, cost), [wide, more] = widths(v, x); return `<div data-c="${cost}"><div class="row sp"><span class="mn">${$t(m[1])}</span><span class="m">${$t`<b>${roll(m[0], v)}</b> of ${`<span class="aim">${N0(x)}</span>`} g`}</span></div><div class="bar"><i data-b="${m[0]}" style="width:${wide}%;background-color:${m[4]}"></i>${over ? `<i class="ex" data-b="x${m[0]}" style="width:${more}%"></i>` : ''}</div><p class="${cls}">${txt}</p></div>`; }).join('')}</div><div class="addl" role="group" aria-labelledby="addt"><b id="addt">${$t('Log food')}</b><div class="adds"><button class="add one" data-a="add" aria-label="${$t('Add food')}">${ICON.plus}</button><button class="add" data-a="scan" aria-label="${$t('Scan a barcode')}">${ICON.code}</button></div></div></div></div></section>
<section class="band">${braveNote()}<div class="two"><div><div class="card log">${checkinDue() && rel === 0 ? `<div class="box row sp note"><b>${$t('Your weekly check-in is ready')}</b><button class="go" data-a="nav" data-v="plan">${$t('Review')}</button></div>` : ''}
${backupDue() && rel === 0 ? `<div class="box row sp note"><b class="grow">${$t('Your diary exists only on this device. Time for a backup.')}</b><button data-a="backup">${$t('Export')}</button></div>` : ''}
<h2>${$t('Food log')}</h2>${es.length ? `<div class="slots">${Object.entries(hrs).sort((a, b) => b[0] - a[0]).map(([h, l]) => `<div class="slot" data-h="${h}"><div class="hr"><span>${new Date(2020, 0, 1, h).toLocaleTimeString(LOC, { hour: 'numeric', minute: '2-digit' })}</span><span>${roll('h' + h, l.reduce((a, x) => a + x[1].n[0], 0))} kcal</span></div>${l.map(([id, e]) => `<div class="it" data-id="${esc(id)}">${under('rmentry', esc(id))}<div class="itf"><button class="ent" data-a="edit" data-id="${esc(id)}"><span><span class="nm">${named(nameOf(e), brandOf(e))}</span><small class="mc">${mcs(e.n)}${e.u ? `<span class="sv">${esc($u(e.u))}</span>` : ''}</small></span>${kcl(e.n[0])}</button></div></div>`).join('')}</div>`).join('')}</div>` : `<p class="empty none">${rel === 0 ? $t('Nothing logged yet. Add a food, or copy a previous day.') : $t('Nothing logged on this day. Add a food, or copy a previous day.')}</p>`}
<div class="row" style="margin-top:16px"><button data-a="copy" style="min-height:44px">${$t('Copy a day')}</button></div></div></div>
<div>${scoreBox(d, D, rel)}<div class="card week"><h2>${$t('Weekly progress')}</h2>${weekStrip()}</div></div></div><div class="two"><div><div class="card stack"><h2>${$t('Morning weight')}</h2><form id="wform" class="row"><label class="grow" for="wt">${$t`Weight, ${WU()}`}<input id="wt" ${CALC} autocomplete="off" placeholder="${KG(last().trend)}" value="${D?.weight ? KGI(D.weight) : ''}"></label><button style="align-self:end">${$t('Save')}</button></form>
<p class="m">${$t('Weigh in after waking, before eating. Leave it empty and save to remove it.')}</p></div></div>
<div><div class="card stack"><h2>${$t('Is this log complete?')}</h2><div class="chips">${[['', $t('Complete')], ['partial', $t('Partly logged')], ['fast', $t('Fasting day')]].map(([v, l]) => `<label><input type="radio" name="status" value="${v}" ${(D?.status || '') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
<p class="m">${$t('Partly logged days are left out of your expenditure estimate. Empty days are left out automatically.')}</p></div>
<div class="card"><details><summary>${$t('All nutrients')}</summary><table><tbody>${nutRows(t)}</tbody></table><small>${$t('Foods without a listed value count as zero, so minor nutrients can read low.')}</small></details></div></div></div></section>`;
}

/* ---------- MacroScore ---------- */
const gameOn = () => prefs().score !== 'off';
let gm = {};
function game() { const t = today(), d = Store.data.days, p = Store.data.programs; if (gm.d !== d || gm.p !== p || gm.t !== t) { const l = programs(); gm = { d, p, t, g: E.game(d, x => (l.findLast(q => q.date <= x) || l[0]).week[E.dow(x)], t) }; } return gm.g; }
function scoreBox(d, D, rel) {
  if (!gameOn()) return '';
  const G = game(), s = E.dayScore(D, targetOn(d)), L = G.level, open = s?.parts.map(x => ({ ...x, left: x.max - x.pts })).filter(x => !x.over && x.left > 0).sort((a, b) => b.left - a.left)[0], nm = k => k === 'k' ? $t('Calories') : $t(MAC.find(m => m[0] === k)[1]);
  const hint = s ? s.total === 100 ? $t('Full score: every target met.') : rel === 0 && open ? $t`Most points still open: ${nm(open.key)}.` : $t('Points build up as you approach your targets.') : D?.status === 'partial' ? $t('Partly logged days are not scored.') : D?.status === 'fast' ? $t('Fasting days are not scored.') : rel === 0 ? $t('Log your first food to start today’s score.') : $t('No food logged, so this day has no score.');
  const lw = G.weeks.at(-1), fresh = lw && lw.start === E.addDays(E.monday(today()), -7) && prefs().seen !== lw.start && rel === 0;
  return `<div class="card score">${fresh ? `<div class="box row sp note"><div class="grow"><h2>${$t`Last week: ${lw.score} points`}</h2><p>${lw.up ? $t`You reached level ${lw.up}.` + ' ' : ''}${lw.record ? $t('New personal best.') + ' ' : ''}${$t('Your best five days counted. A new week starts now.')}</p></div><button class="go" data-a="seen" data-d="${lw.start}">${$t('Start the week')}</button></div>` : ''}
<div class="two"><div class="stack" style="align-content:start"><h2>${rel === 0 ? $t('Today’s MacroScore') : $t('MacroScore on this day')}</h2><p class="sc">${s ? roll('sc', s.total) : '–'} <small>${$t('of 100')}</small></p><p class="m">${hint}</p>
<div><div class="row sp"><b>${$t`Level ${L.n}`}</b><span class="m${L.got >= .8 * L.need ? ' near' : ''}">${$t`${L.need - L.got} points to level ${L.n + 1}`}</span></div><div class="lv" role="img" aria-label="${L.got} / ${L.need}"><i data-b="lv" style="width:${L.got / L.need * 100}%"></i></div></div></div>
<div><table><tbody>${['k', 'f', 'c', 'p'].map(key => s?.parts.find(x => x.key === key) || { key, max: { k: 40, p: 30, c: 15, f: 15 }[key], pts: 0 }).map(x => `<tr><td>${nm(x.key)}${x.over ? ` <small class="exm">${$t('above target')}${x.max > x.pts ? ', ' + $t`−${x.max - x.pts} pts` : ''}</small>` : ''}</td><td><b>${roll('s' + x.key, x.pts)}</b> <small>/ ${x.max}</small></td></tr>`).join('')}</tbody></table>
<div class="tri">${[[G.week, $t('This week so far')], [G.best, $t('Best week')], [G.bestDay, $t('Best day')]].map(([v, l]) => `<div><b style="font-size:22px">${v || '–'}</b><small>${l}</small></div>`).join('')}</div></div></div>
<details><summary>${$t('How the score works')}</summary><div class="stack m" style="max-width:68ch;color:var(--ink)"><p>${$t('Calories give up to 40 points, protein 30, carbs 15 and fat 15. Landing on your targets wins: every excess costs points, and so does eating too little. Only a small shortfall is free: 5% for calories, 10% for protein and 15% for carbs and fat.')}</p><p>${$t('Your best five days make the week’s score, so two days off cost nothing. Each finished week adds its score to your level. Fasting and partly logged days are not scored.')}</p><p>${$t('The score rates how closely a day matched your plan, not your weight or your worth. You can hide it in Profile, Settings.')}</p></div></details></div>`;
}

/* ---------- Trends ---------- */
const sg = v => v >= 0 ? '+' : '−';
function vTrends() {
  const s = series(); st.range ||= s.length <= 7 ? 7 : s.length <= 30 ? 30 : 90; // at first the shortest one that shows everything, up to three months
  const l = s.at(-1), a = s.slice(-st.range), ch = a.length > 1 && Math.abs(l.trend - a[0].trend) >= .005 ? l.trend - a[0].trend : 0, pc = E.pace(s), k = a.filter(x => x.intake !== null && x.date < today()), avg = k.length ? k.reduce((q, x) => q + x.intake, 0) / k.length : null;
  const conf = l.sd > 200 ? $t('Still learning') : l.sd > 120 ? $t('Getting closer') : $t('Well supported');
  return `<section class="band hd"><h1>${$t('Trends')}</h1><div class="chips">${[[7, $t('1 wk')], [30, $t('1 mo')], [90, $t('3 mo')], [180, $t('6 mo')], [365, $t('1 yr')]].map(([v, n]) => `<label><input type="radio" name="range" value="${v}" ${st.range === v ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></section>
<section class="band"><div class="two"><div class="wide card"><h2>${$t('Trend weight')}</h2><p class="big">${KG(l.trend)} ${WU()}</p>${a.length < 2 ? '' : `<p class="m">${pc === null ? $t`${sg(ch) + KG(Math.abs(ch)) + ' ' + WU()} over ${a.length} days` : $t`${sg(ch) + KG(Math.abs(ch)) + ' ' + WU()} over ${a.length} days, now ${sg(pc) + KG(Math.abs(pc)) + ' ' + WU()} a week`}</p>`}<div class="chart" id="cw"></div><div class="leg"><span><i style="width:16px;height:2px;background:var(--trend)"></i>${$t('Trend')}</span><span><i style="width:9px;height:9px;border-radius:9px;background:var(--ink)"></i>${$t('Scale reading')}</span></div></div>
<div class="wide card"><h2>${$t('Intake')}</h2><p class="big">${avg === null ? $t('No full days yet') : roll('ti', avg) + ' kcal'}</p><p class="m">${avg === null ? $t('Averages appear after your first complete day.') : avgText(k.length, FCP.map(m => N0(k.reduce((q, x) => q + E.totals(day(x.date))[m[2]], 0) / k.length) + ' g ' + low($t(m[1]))).join(', '))}</p><div class="chart" id="ci"></div><div class="leg">${MAC.map(m => `<span><i class="dot" style="background:var(${m[3]});margin-right:6px"></i>${$t(m[1])}</span>`).join('')}<span><i style="width:16px;height:2px;background:var(--ink)"></i>${$t('Target')}</span></div></div>
${gameOn() ? `<div class="wide card"><h2>${$t('Weekly MacroScore')}</h2>${shownWeeks().length ? `<p class="m">${$t('Average of your best five days in each finished week.')}</p><div class="chart" id="cs"></div>` : `<p class="empty">${$t('Your first weekly score appears after your first full week.')}</p>`}</div>` : ''}
<div class="wide card"><h2>${$t('Energy expenditure')}</h2><p class="big">${N0(l.tdee)} kcal</p><p class="m">${$t`${conf}: likely within ${N0(l.sd)} kcal either way`}</p><div class="chart" id="ce"></div><div class="leg"><span><i style="width:16px;height:2px;background:var(--trend)"></i>${$t('Daily estimate')}</span><span><i style="width:14px;height:10px;background:color-mix(in srgb,var(--trend) 20%,transparent)"></i>${$t('Likely range')}</span></div></div>
<div class="wide card"><details><summary>${$t('Show as a table')}</summary><div class="scroll"><table><thead><tr><th>${$t('Day')}</th><th>${$t('Scale')}</th><th>${$t('Trend')}</th><th>${$t('Eaten')}</th><th>${$t('Spent')}</th></tr></thead><tbody>${a.slice().reverse().map(x => `<tr><td>${fmt(x.date)}</td><td>${x.scale ? KG(x.scale) : '–'}</td><td>${KG(x.trend)}</td><td>${x.intake === null ? '–' : N0(x.intake)}</td><td>${N0(x.tdee)}</td></tr>`).join('')}</tbody></table></div></details></div></div></section>`;
}
const avgText = (n, x) => n === 1 ? $t`Average of 1 complete day: ${x}` : $t`Average of ${n} complete days: ${x}`;
const shownWeeks = () => { const from = E.addDays(today(), -st.range); const l = game().weeks, a = l.filter(w => w.start >= from); return a.length ? a : l.slice(-1); };
/* What stands below a chart: every day for a week or a month, every second week for three months, then the first of each month. every: days between two entries. a: the upper line, b: the lower one. */
function marksOf(dates, every = 1) {
  const R = st.range, part = (d, o) => fmt(d, o).replace(/\.$/, ''), mon = d => part(d, { month: 'short' }).slice(0, 3), num2 = d => String(+d.slice(8)), l = dates.map((d, i) => [d, i]);
  if (R <= 7 && every === 1) return l.map(([d, i]) => ({ i, a: part(d, { weekday: 'short' }), b: fmt(d, { day: 'numeric', month: 'numeric' }) }));
  if (R <= 30) return l.map(([d, i]) => ({ i, a: num2(d), b: !i || +d.slice(8) <= every ? mon(d) : '' }));
  if (R <= 90) return l.filter(([, i]) => i * every % 14 === 0).map(([d, i]) => ({ i, a: num2(d), b: mon(d) }));
  return l.filter(([d]) => +d.slice(8) <= every).map(([d, i], n) => ({ i, a: mon(d), b: !n || d.slice(5, 7) === '01' ? d.slice(0, 4) : '' }));
}
function drawTrends() {
  /* A chart always covers the whole range that is chosen. The oldest day is at the left edge; days still to come stay empty. */
  const a = series().slice(-st.range); while (a.length < st.range) a.push({ date: E.addDays(a.at(-1).date, 1), blank: true });
  const w = v => v == null ? null : kg2(v), dates = a.map(x => x.date), T = a.map(x => E.totals(day(x.date))), base = { dates, fmtDate: d => fmt(d), tick: v => v.toLocaleString(LOC), marks: marksOf(dates) }, W = $('#cs') ? shownWeeks() : [], S = W.map(x => x.start);
  while (S.length && S.length < Math.floor(st.range / 7)) S.push(E.addDays(S.at(-1), 7));
  if (W.length) chart($('#cs'), { ...base, dates: S, marks: marksOf(S, 7), label: $t('Weekly MacroScore over time'), bars: [{ v: S.map((_, i) => W[i]?.score ?? 0), color: 'var(--trend)' }], tip: i => W[i] ? $t`${W[i].score} points` : '–' });
  chart($('#cw'), { ...base, label: $t('Trend weight over time'), grid: lb() ? { step: 10, span: 40, room: 11 } : { step: 5, span: 15, room: 5 }, dots: { v: a.map(x => w(x.scale || null)), color: 'var(--mute)', now: 'var(--ink)', text: WT }, lines: [{ v: a.map(x => w(x.trend)), color: 'var(--trend)' }], tip: i => a[i].blank ? '–' : `${$t('Trend')} ${KG(a[i].trend)} ${WU()}${a[i].scale ? `<br>${$t('Scale')} ${KG(a[i].scale)} ${WU()}` : ''}` });
  chart($('#ce'), { ...base, label: $t('Estimated energy expenditure over time'), band: { lo: a.map(x => x.blank ? null : x.tdee - x.sd), hi: a.map(x => x.blank ? null : x.tdee + x.sd), color: 'var(--trend)' }, lines: [{ v: a.map(x => x.tdee ?? null), color: 'var(--trend)' }], tip: i => a[i].blank ? '–' : `${N0(a[i].tdee)} ± ${N0(a[i].sd)} kcal` });
  chart($('#ci'), { ...base, label: $t('Calories eaten each day by macro, against target'), bars: MAC.map(m => ({ v: T.map(t => t[m[2]] * m[5]), color: `var(${m[3]})` })), lines: [{ v: dates.map(d => targetOn(d).k), color: 'var(--ink)' }], tip: i => `${$t`${N0(T[i][0])} of ${N0(targetOn(dates[i]).k)} kcal`}<br>${FCP.map(m => N0(T[i][m[2]]) + ' ' + $t(m[1])[0]).join(', ')}` });
}

/* ---------- Plan ---------- */
const WD = [1, 2, 3, 4, 5, 6, 0], wd = d => new Date(2023, 0, 1 + d).toLocaleDateString(LOC, { weekday: 'short' });
const RATES = { lose: [.25, .5, .75, 1], gain: [.1, .2, .3, .4, .5], maintain: [0] };
const N2r = v => esc(v.toLocaleString(LOC));
const avgOf = w => w.reduce((a, x) => a + x.k, 0) / 7;
function tableOf(w) { return `<table><thead><tr><th>${$t('Day')}</th><th>kcal</th><th>${$t('Fat')}</th><th>${$t('Carbs')}</th><th>${$t('Protein')}</th></tr></thead><tbody>${WD.map(d => `<tr><td>${wd(d)}</td><td>${N0(w[d].k)}</td><td>${esc(w[d].f)}</td><td>${esc(w[d].c)}</td><td>${esc(w[d].p)}</td></tr>`).join('')}</tbody></table>`; }
function vPlan() {
  const p = P(), l = last(), pr = programs(), cur = pr.at(-1), next = E.targets(p, l.trend, l.tdee), pc = E.pace(series()), due = checkinDue();
  const goal = p.goal === 'maintain' ? $t('Maintain your weight') : p.goal === 'lose' ? $t`Lose ${N2r(p.rate)}% of body weight a week` : $t`Gain ${N2r(p.rate)}% of body weight a week`;
  let proj = ''; const left = p.targetKg ? p.targetKg - l.trend : 0, dir = p.goal === 'lose' ? -1 : 1;
  if (p.goal !== 'maintain' && p.targetKg) { if (left * dir <= 0) proj = $t`You have reached ${KG(p.targetKg) + ' ' + WU()}. Consider switching to maintenance.`; else { const wk = Math.abs(left) / (p.rate / 100 * l.trend); const a = KG(Math.abs(left)) + ' ' + WU(), z = fmt(E.addDays(today(), Math.ceil(wk * 7)), { day: 'numeric', month: 'long', year: 'numeric' }); proj = wk <= 1 ? $t`${a} to go. At the planned rate that is about 1 week, around ${z}.` : $t`${a} to go. At the planned rate that is about ${Math.ceil(wk)} weeks, around ${z}.`; } }
  const full = series().slice(-8, -1).filter(x => x.intake !== null).length, dk = Math.round(next.avg - avgOf(cur.week));
  return `<section class="band"><div class="panel hd"><h1>${goal}</h1>${proj ? `<p>${proj}</p>` : ''}<div class="stats"><div><p class="big">${KG(l.trend)}</p><small>${$t`Trend weight, ${WU()}`}</small></div><div><p class="big">${roll('pa', avgOf(cur.week))}</p><small>${$t('Average daily target, kcal')}</small></div><div><p class="big">${roll('pt', l.tdee)}</p><small>${$t('Expenditure, kcal')}</small></div><div><p class="big">${pc === null ? '–' : sg(pc) + KG(Math.abs(pc))}</p><small>${pc === null ? $t('Weekly change, after 8 days') : $t`${WU()} a week, last 3 weeks`}</small></div></div></div></section>
<section class="band"><div class="two"><div class="card stack" style="align-content:start"><h2>${due ? $t('Weekly check-in') : $t`Next check-in ${fmt(E.addDays(cur.date, 7), { weekday: 'long', day: 'numeric', month: 'long' })}`}</h2>
${p.manual ? `<p>${$t`You set your own targets, so check-ins do not change them. Based on your data, the coached average would be ${N0(next.avg)} kcal.`}</p>${due ? `<button class="go" data-a="keep">${$t('Mark as reviewed')}</button>` : ''}` : `<p>${$t`${full} of the last 7 days fully logged. Your expenditure estimate moved from ${N0(cur.tdee)} to ${N0(l.tdee)} kcal.`}</p><p><b>${Math.abs(dk) < 10 ? $t('Your targets hold steady.') : dk > 0 ? $t`Suggested average: ${N0(next.avg)} kcal a day, ${N0(dk)} more than now.` : $t`Suggested average: ${N0(next.avg)} kcal a day, ${N0(-dk)} less than now.`}</b></p>${next.floored ? `<p class="m">${$t`Limited to ${N0(E.floorFor(p))} kcal, the lowest this app will suggest. Progress will be slower than the chosen rate.`}</p>` : ''}<div class="row"><button class="go" data-a="apply">${due ? $t('Accept new targets') : $t('Update targets now')}</button>${due ? `<button data-a="keep">${$t('Keep current')}</button>` : ''}</div>`}</div>
<div class="card stack"><div class="row sp"><h2>${$t('Your week')}</h2><button data-a="manual">${$t('Set by hand')}</button></div>${tableOf(cur.week)}<small>${$t`In force since ${fmt(cur.date)}. Macros in grams.`}</small></div></div><div class="tree" style="margin-bottom:-1px">${branch('goal', $t('Goal and style'), $t(STYLE[p.style || 'balanced']) + ', ' + N1(p.protein || 1.8) + ' g/kg')}${branch('past', $t('Past check-ins'))}</div></section>`;
}
const STYLE = { balanced: 'Balanced', lowfat: 'Lower fat', lowcarb: 'Lower carb', keto: 'Keto' }, withOwn = (l, v) => v == null || l.includes(v) ? l : [...l, v].sort((a, b) => a - b); // a value from an earlier version stays available
const chips = (name, opts, v, multi) => `<div class="chips${name === 'style' ? ' quad' : ''}">${opts.map(([x, l]) => `<label><input type="${multi ? 'checkbox" style="width:100%' : 'radio'}" name="${name}" value="${x}" ${multi ? (v || []).includes(x) ? 'checked' : '' : String(v) === String(x) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
function goalFields(p) {
  const g = p.goal || 'lose', rates = p.goal && g !== 'maintain' ? withOwn(RATES[g], p.rate) : RATES[g], r = p.goal && rates.includes(p.rate) ? p.rate : RATES[g][1];
  return `<div class="stack"><h3>${$t('Goal')}</h3>${chips('goal', [['lose', $t('Lose')], ['maintain', $t('Maintain')], ['gain', $t('Gain')]], g)}</div>
<div class="stack" id="rates" ${g === 'maintain' ? 'hidden' : ''}><h3>${$t('Rate, % of body weight a week')}</h3><div id="ratebox">${chips('rate', rates.map(x => [x, N2r(x) + (lang === 'de' ? ' %' : '%')]), r)}</div><div class="fl"><label><span>${$t`Target weight, ${WU()} (optional)`}</span><input id="target" ${CALC} value="${p.targetKg ? KGI(p.targetKg) : ''}"></label></div></div>
<div class="stack"><h3>${$t('Carbs and fat')}</h3>${chips('style', Object.entries(STYLE).map(([k, l]) => [k, $t(l)]), p.style || 'balanced')}</div>
<div class="stack"><h3>${$t('Protein, g per kg of body weight')}</h3>${chips('protein', withOwn([1.2, 1.4, 1.6, 1.8, 2, 2.2], p.protein).map(x => [x, x.toLocaleString(LOC, { minimumFractionDigits: 1 })]), p.protein || 1.8)}</div>`;
}
function goalForm(p) { return `<form id="gform" class="db">${goalFields(p)}<div class="stack"><h3>${$t('Higher-calorie days')}</h3>${chips('high', WD.map(d => [d, wd(d)]), p.highDays, true)}<div class="fl"><label><span>${$t('Extra on those days')}</span><select id="boost">${withOwn([0, 5, 10, 15, 20, 25, 30], p.boost).map(b => `<option value="${b}" ${b === (p.boost || 0) ? 'selected' : ''}>${b ? $t`${b}% more` : $t('None')}</option>`).join('')}</select></label></div><small>${$t('Other days drop to match, so the weekly average stays the same.')}</small></div><p class="err" id="gerr" role="alert"></p><button class="go">${$t('Save and update targets')}</button></form>`; }
const val = n => document.querySelector(`input[name=${n}]:checked`)?.value;
/* A target may lie up to this many kilograms below the healthy range (BMI 18.5), after the risks have been shown and confirmed. */
const BELOW = 2; let lowNote = '', lowGo = null;
function askLow(form) { if (!lowNote || lowGo === form) { lowGo = null; return false; } if (document.activeElement) document.activeElement.blur(); hidePad(); ask.innerHTML = `<div class="stack low">${lowNote}</div>`; ask.dataset.form = form; if (!ask.open) ask.showModal(); ask.scrollTop = 0; ask.focus(); return true; }
function readGoal(p) {
  const goal = val('goal'), t = toKg(num($('#target').value)), o = { goal, rate: goal === 'maintain' ? 0 : +val('rate'), targetKg: goal === 'maintain' || !t ? null : t, style: val('style'), protein: +val('protein') };
  const kg = p.kgNow, low = 18.5 * (p.cm / 100) ** 2, least = low - BELOW, u = v => KG(v) + ' ' + WU(), end = u(Math.ceil(kg2(least) * 100 - 1e-6) / 100 / kg2(1)); lowNote = '';
  if (goal === 'lose') {
    if (kg <= least) throw $t`Your weight is already more than ${u(BELOW)} below the healthy range for your height, so this app will not plan a loss. Please choose maintain or gain.`;
    if (t && t < least - .003) throw $t`The lowest target this app plans is ${end}. That is ${u(BELOW)} below the healthy range for your height.`;
    if (!t && kg < low) throw $t`Your weight is already below the healthy range for your height. To lose more, enter a target weight of at least ${end}.`;
    if (t && t < low - .003 && t < kg && !(p.goal === 'lose' && Math.abs((p.targetKg || 0) - t) < .01)) lowNote = `<h2 id="askt">${$t('Go below a healthy weight?')}</h2><p>${$t`${u(t)} is ${u(low - t)} below the healthy range for your height, which starts at ${u(low)}. Your BMI would be ${N1(Math.floor(E.bmi(t, p.cm) * 10) / 10)}; below 18.5 counts as underweight.`}</p><p>${$t('Being underweight can lead to:')}</p><ul><li>${$t('Loss of muscle and bone, more fractures')}</li><li>${$t('Weaker immune system, slower healing')}</li><li>${$t('Anemia, tiredness, dizziness, feeling cold')}</li><li>${$t('Irregular or missing periods, lower fertility')}</li></ul><p>${$t('The lower you go and the longer you stay there, the higher the risk. If you have a medical condition or have ever had an eating disorder, please see a doctor first.')}</p><p>${$t('Once you reach this weight, the next check-in suggests maintenance.')}</p><p><b>${$t('Do you really want to go this low?')}</b></p><button class="go" data-a="lowno">${$t('Choose a higher target')}</button><button data-a="lowyes">${$t`Yes, aim for ${u(t)}`}</button>`;
  }
  if (t && goal === 'lose' && t >= kg) throw $t('To lose weight, the target must be below your current weight.');
  if (t && goal === 'gain' && t <= kg) throw $t('To gain weight, the target must be above your current weight.');
  return o;
}
function saveProgram(p, w, tdee, week) { return Store.set('programs', today(), { date: today(), weight: w, tdee, week: week || E.targets(p, w, tdee).week }); }

/* ---------- Foods ---------- */
const portionOf = f => f.ps?.[0]?.[0] || 100;
const star = f => `<button type="button" class="ic star" data-a="fav" data-id="${esc(f.id)}" aria-pressed="${!!f.fav}" aria-label="${f.fav ? $t('Remove from favorites') : $t('Add to favorites')}">${ICON.star}</button>`;
/* One line per food. A swipe uncovers the buttons below it; everything they do is on the detail screen as well. */
const under = (a, id) => `<div class="un l" aria-hidden="true"><span>${ICON.plus}${$t('Log')}</span></div><div class="un r" inert><button class="bin" data-a="${a}" data-id="${id}">${ICON.bin}${$t('Delete')}</button></div>`;
const foodRows = l => l.map(f => { const n = scale(f.per, portionOf(f)), id = esc(f.id); return `<div class="it">${under('rmfood', id)}
<div class="itf"><button class="ent" data-a="view" data-id="${id}"><span><span class="nm">${named(f.name, f.brand)}</span><small class="mc">${mcs(n)}<span class="sv">${esc($u(f.ps?.[0]?.[1] || '100 g'))}</span></small></span></button>${star(f)}${kcl(n[0])}</div></div>`; }).join('');
/* Each section shows five foods, the latest or the favorites. A food counts as recent when it was logged or created. */
st.fav = { food: false, recipe: false }; const age = f => Math.max(f.used || 0, /^[a-z0-9]{12}$/.test(f.id) ? parseInt(f.id.slice(0, 8), 36) : 0), noFav = () => $t('No favorites yet. Tap a star to add one.');
const pickOf = k => { const all = own().filter(f => !!f.recipe === (k === 'recipe')), l = st.fav[k] ? all.filter(f => f.fav) : all; return { all, l: l.sort((a, b) => age(b) - age(a) || (a.id < b.id ? 1 : -1)) }; };
const secRows = (k, l) => foodRows(l.slice(0, 5)) || `<p class="empty">${st.fav[k] ? noFav() : k === 'food' ? $t('Foods that you log or create appear here.') : $t('Combine ingredients once, then log by the serving.')}</p>`;
const TOG = '<path class="ko" d="@"/><path class="im" d="@"/>', CLOCK = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z';
const toggle = k => `<button class="tog" data-a="togfav" data-k="${k}" aria-pressed="${st.fav[k]}" aria-label="${$t('Only favorites')}"><i class="cl">${icon(TOG.replaceAll('@', CLOCK) + '<path class="hand" d="M12 7.5V12l3 2"/>')}</i><i class="fa">${icon(TOG.replaceAll('@', STAR))}</i></button>`;
/* The sixth row of a section. With the star on, it leads to all favorites. */
const allOf = (k, n) => `<span>${st.fav[k] ? $t('All favorites') : k === 'food' ? $t('All foods') : $t('All recipes')}</span><span class="k">${N0(n)}<i class="chev">›</i></span>`;
function togfav(b) { const k = b.dataset.k, box = b.closest('.sec'); st.fav[k] = !st.fav[k]; b.setAttribute('aria-pressed', st.fav[k]); b.classList.add('go2'); const { l } = pickOf(k), rows = box.querySelector('.rows'), flow = Flow(rows); rows.innerHTML = secRows(k, l); flow.after(); const m = box.querySelector('.more'); m.hidden = l.length <= 5; m.innerHTML = allOf(k, l.length); }
function vFoods() {
  const sec = (t, k) => { const { all, l } = pickOf(k); return `<div class="sec"><div class="sh"><h2>${t}</h2>${all.length ? toggle(k) : ''}</div><div class="rows">${secRows(k, l)}</div><div class="shf"${all.length > 5 ? '' : ' hidden'}><button class="more" data-a="list" data-k="${k}"${l.length > 5 ? '' : ' hidden'}>${allOf(k, l.length)}</button></div></div>`; };
  return `<section class="band hd"><div class="top"><h1>${$t('My foods')}</h1><button class="ic" data-a="addmenu" aria-expanded="false" aria-controls="addm" aria-label="${$t('Add')}">${ICON.plus}</button><div class="menu" id="addm" hidden><button data-a="food">${$t('New food')}</button><button data-a="recipe">${$t('New recipe')}</button></div></div></section>${inbox()}<section class="band"><div class="two">${sec($t('Foods'), 'food')}${sec($t('Recipes'), 'recipe')}</div>${foods === null ? `<p class="m">${$t('The built-in food list did not load. Reload the page to try again.')}</p>` : ''}</section>`;
}

/* ---------- Profile ---------- */
const ACT = [[1.2, 'Mostly sitting'], [1.375, 'Lightly active'], [1.55, 'Active, training 3 to 5 days'], [1.725, 'Very active, training daily'], [1.9, 'Physical job and training']];
function bodyFields(p) {
  return `<div class="stack"><h3>${$t('Weight unit')}</h3>${chips('unit', [['kg', $t('Kilograms')], ['lb', $t('Pounds')]], p.unit || 'kg')}</div><div class="stack"><h3>${$t('Formula to use')}</h3>${chips('sex', [['f', $t('Female')], ['m', $t('Male')]], p.sex)}</div>
<div class="fl"><label><span>${$t('Year of birth')}</span><input id="born" inputmode="numeric" value="${esc(p.born || '')}"></label><label><span>${$t('Height, cm')}</span><input id="cm" ${CALC} value="${I(p.cm || '')}"></label>${p.start ? '' : `<label><span id="kgl">${$t`Current weight, ${"kg"}`}</span><input id="kg" ${CALC}></label>`}<label><span>${$t('Body fat, % (optional)')}</span><input id="bf" ${CALC} value="${I(p.bodyFat || '')}"></label>
<label><span>${$t('Daily activity')}</span><select id="act">${ACT.map(a => `<option value="${a[0]}" ${a[0] === (p.activity || 1.375) ? 'selected' : ''}>${$t(a[1])}</option>`).join('')}</select></label></div>`;
}
function readBody(p) {
  const o = { ...p, unit: val('unit'), sex: val('sex'), born: num($('#born').value), cm: num($('#cm').value), bodyFat: num($('#bf').value) || null, activity: +$('#act').value }, age = new Date().getFullYear() - o.born;
  if (!o.sex) throw $t('Choose which formula to use.');
  if (!(age > 0 && age < 110)) throw $t('Enter your four-digit year of birth.');
  if (age < 18) throw $t('This app sets targets for adults only. Under 18, please ask a doctor or dietitian.');
  if (!(o.cm >= 120 && o.cm <= 230)) throw $t('Enter your height in centimetres, between 120 and 230.');
  if (o.bodyFat && !(o.bodyFat >= 4 && o.bodyFat <= 65)) throw $t('Body fat should be between 4 and 65%, or left empty.');
  if (!p.start) { const w = num($('#kg').value); o.kg = o.unit === 'lb' ? w / 2.2046226 : w; if (!(o.kg >= 35 && o.kg <= 300)) throw $t('Enter your current weight.'); }
  return o;
}
const pasteBox = () => `<details><summary>${$t('Paste a backup instead')}</summary><form id="bform" class="stack"><label>${$t('Backup text')}<textarea id="btext" autocomplete="off"></textarea></label><button style="justify-self:start">${$t('Restore from text')}</button></form></details>`;
/* Brave clears the storage of embedded pages, such as an artifact, soon after the tab closes, unless cookies are allowed for the site.
   The dismissal is kept in that same storage, so the warning returns if the diary is ever erased. */
let brave = false;
const braveNote = () => brave && Store.hosted && !Store.data.me.brave ? `<div class="box stack note"><h2>${$t('Brave can erase this diary')}</h2><p>${$t('By default, Brave deletes what this page stores soon after you close it. Before you log anything, click the Shields icon (the lion) in the address bar, open the advanced controls, and change cookie blocking to allow all cookies for this site. Then close the tab, wait a minute, and check that your diary is still here.')}</p><div class="row"><button data-a="braveok">${$t('I have allowed cookies')}</button>${P() ? `<button data-a="backup">${$t('Export a backup')}</button>` : ''}</div></div>` : '';
const installHint = () => { if (Store.hosted) return `<p style="max-width:56ch">${$t('<b>Always open it in the same browser.</b> Each browser keeps its own diary, and some delete the data of sites you do not visit for a week. Export a backup every week.')}</p>`; const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform); return ios && !navigator.standalone ? `<p style="max-width:56ch">${$t('<b>Install it first.</b> In Safari, tap Share, then Add to Home Screen, and set up from the new icon. The installed app has its own storage, and Safari can delete the data of sites you do not visit for a week.')}</p>` : ''; };
const PREF = { lang: () => [$t('Language'), [['en', 'English'], ['de', 'Deutsch']], lang], theme: () => [$t('Appearance'), [['', $t('Device')], ['light', $t('Light')], ['dark', $t('Dark')]], prefs().theme || ''], score: () => [$t('Show the score'), [['', $t('On')], ['off', $t('Off')]], prefs().score || ''] };
const settings = all => (all ? Object.keys(PREF) : ['lang', 'theme']).map(k => { const [t, o, v] = PREF[k](); return `<div class="stack"><h3>${t}</h3>${chips(k, o, v)}</div>`; }).join('');
function vSetup() {
  const p = { goal: 'lose' };
  const at = st.step || 0, on = n => n === at ? '' : ' hidden';
  return `<section class="band hd">${at ? '' : MARK}<div class="prog"><small>${$t`Step ${at + 1} of ${3}`}</small><i style="--w:${(at + 1) / 3 * 100}%"></i></div></section>
<section class="band step stack"${on(0)}><h1>${$t('Set up MacroScore')}</h1><p>${$t('Your first targets come from a standard formula. As you log food and weigh in, they are replaced by what your own data shows.')}</p>${Store.mode === 'local' ? `<p>${$t('Everything you enter stays on this device. There is no account and nothing is uploaded.')}</p>${installHint()}` : ''}${giftBox()}${braveNote()}<div class="grid" style="margin-top:6px">${settings()}</div></section>
<section class="band"><form id="sform"><div class="step stack"${on(1)}><h1>${$t('About you')}</h1>${bodyFields(p)}<p class="err" id="berr" role="alert"></p></div><div class="step stack"${on(2)}><h1>${$t('Your goal')}</h1>${goalFields(p)}<div class="fl"><label><span>${$t('Known expenditure, kcal a day (optional)')}</span><input id="known" ${CALC}></label></div><p class="err" id="serr" role="alert"></p><button class="go">${$t('Calculate my targets')}</button><small>${$t('Estimates only, not medical advice. If you are pregnant, have a medical condition or a history of disordered eating, please speak to a professional first.')}</small></div></form>
<div class="stack" style="margin-top:18px">${at < 2 ? `<button class="go nx" data-a="next">${$t('Continue')}</button>` : ''}${at ? `<button data-a="prev">${$t('Back')}</button>` : ''}</div></section>
<section class="band step" style="margin-top:24px"${on(0)}><div class="card stack"><label>${$t('Or restore a backup')}<input type="file" id="restore" accept=".json,application/json"></label>${pasteBox()}</div></section>`;
}
/* What has been typed stays while the steps change. */
function goStep(n) { const d = Math.sign(n - (st.step || 0)), f = fields(), c = radios(); if (document.activeElement) document.activeElement.blur(); hidePad(); st.step = n; render(true); refill('sform', f, c); scrollTo(0, 0); slide([...view.querySelectorAll('.step')], d); }
/* The profile is a tree: each line opens its own screen. */
const branch = (name, label, value = '', k = '') => `<button class="ent" data-a="screen" data-n="${name}"${k ? ` data-k="${k}"` : ''}><span>${label}</span><span class="k m">${value}<i class="chev" aria-hidden="true">›</i></span></button>`;
const vProfile = () => `<section class="band hd"><h1>${$t('Profile')}</h1><div class="tree">${branch('settings', $t('Settings'))}${Friends.ready ? branch('friends', $t('Friends')) : ''}${branch('body', $t('My data'))}</div></section>`;

/* ---------- number pad with calculator ---------- */
const pad = document.createElement('div'); pad.id = 'pad'; let padFor = null;
const isOp = x => /[+−×÷]/.test(x);
/* The cursor and the marked text of a number field. It lies in the label of the field and moves with it. */
const Caret = (() => {
  const box = document.createElement('i'), rule = document.createElement('span'); box.className = 'car'; box.setAttribute('aria-hidden', 'true');
  const draw = () => { const el = padFor; if (!TOUCH || !el?.isConnected) return box.remove(); if (box.parentNode !== el.parentNode) el.after(box); if (!rule.isConnected) box.append(rule);
    const c = getComputedStyle(el), v = el.value, a = el.selectionStart ?? v.length, b = el.selectionEnd ?? a; for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'fontVariantNumeric', 'letterSpacing']) rule.style[k] = c[k]; const w = t => { rule.textContent = t; return rule.getBoundingClientRect().width; };
    const edge = parseFloat(c.borderLeftWidth) + parseFloat(c.paddingLeft), from = el.offsetLeft + (c.textAlign === 'center' ? Math.max(edge, (el.offsetWidth - w(v)) / 2) : edge), to = el.offsetLeft + el.offsetWidth - 6, x1 = Math.max(from, from + w(v.slice(0, a)) - el.scrollLeft), x2 = Math.min(to, from + w(v.slice(0, b)) - el.scrollLeft);
    box.classList.toggle('on', b > a); Object.assign(box.style, { left: (b > a ? x1 - 1 : Math.min(to, x1)) + 'px', width: b > a ? Math.max(2, x2 - x1 + 2) + 'px' : '2px', height: '24px', top: el.offsetTop + (el.offsetHeight - 24) / 2 + 'px' }); };
  document.addEventListener('selectionchange', () => { if (padFor) draw(); });
  return { draw, off: () => box.remove() };
})();
function hidePad() {
  padFor = null; Caret.off(); document.documentElement.classList.remove('padon'); if (!pad.isConnected || pad.classList.contains('bye')) return; if (!TOUCH || calm.matches) return pad.remove();
  pad.classList.add('bye'); const a = pad.animate({ translate: '0 100%' }, { duration: 240, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }); a.onfinish = () => { if (pad.classList.contains('bye')) pad.remove(); a.cancel(); };
}
function padNow() { if (!padFor) return; const c = calc(padFor.value), out = pad.querySelector('output'); padFor.setCustomValidity(c === null ? $t('Please check this calculation.') : '');
  if (out) out.textContent = c === undefined ? '' : c === null ? '= ?' : '= ' + c.toLocaleString(LOC, { maximumFractionDigits: 3 });
  if (TOUCH) { fresh(!sums(padFor.value)); Caret.draw(); }
  if (!TOUCH) { pad.hidden = c === undefined; const b = padFor.getBoundingClientRect(); pad.style.left = Math.max(0, b.right - pad.offsetWidth) + 'px'; pad.style.top = b.top - pad.offsetHeight - 2 + 'px'; } }
let openedAt = 0, tapped = false; // whether the tap that opened the pad is over: it marks the whole number, the next one sets the cursor
/* The last key of the upper row is the equals sign while the field holds an operator. Otherwise it only puts the pad away. */
const sums = v => /.[+−×÷*/:x-]/i.test(v), fresh = v => { pad.classList.toggle('fresh', v); pad.querySelector('[data-k="="]').setAttribute('aria-label', v ? $t('Hide the number pad') : $t('Calculate')); };
function showPad(el) {
  const host = ask.open ? ask : document.body, up = pad.isConnected && pad.parentNode === host, from = up && pad.classList.contains('bye') ? getComputedStyle(pad).translate : up ? '' : '0 100%'; for (const a of pad.getAnimations()) a.cancel();
  padFor = el; tapped = false; pad.className = TOUCH ? 'keys' : 'mini'; pad.hidden = false; pad.style.cssText = '';
  const key = (k, label, cls = '') => `<button type="button" tabindex="-1" data-k="${k}"${label ? ` aria-label="${label}"` : ''} class="${cls}">${k === '⌫' ? '<svg viewBox="0 0 28 22" width="28" height="22" aria-hidden="true"><path d="M9 2h14a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H9l-7-7.6a2 2 0 0 1 0-2.8zM12 7.5l7 7M19 7.5l-7 7"/></svg>' : k}</button>`;
  if (!up || pad.lang !== lang) pad.innerHTML = TOUCH ? `<div class="ops">${key('+', $t('Plus'))}${key('−', $t('Minus'))}${key('×', $t('Times'))}${key('÷', $t('Divided by'))}<button type="button" tabindex="-1" data-k="="><span class="eq">=</span><svg class="hid" viewBox="0 0 28 26" width="30" height="28" aria-hidden="true"><rect x="2" y="2" width="24" height="14.5" rx="2.5"/><path d="M6.5 6.5h.1M10.3 6.5h.1M14 6.5h.1M17.7 6.5h.1M21.5 6.5h.1M9 11.8h10M10.5 20.5l3.5 3.5 3.5-3.5"/></svg></button></div><div class="nums">${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => key(k)).join('')}${key(lang === 'de' ? ',' : '.', $t('Decimal separator'), 'bare')}${key('0')}${key('⌫', $t('Delete last character'), 'bare')}</div>` : '<output></output>';
  pad.lang = lang; if (!up) host.append(pad); if (from && TOUCH && !calm.matches) pad.animate({ translate: [from, '0 0'] }, { duration: 320, easing: GLIDE }); if (TOUCH) { el.setSelectionRange(0, el.value.length); } padNow(); if (!TOUCH) return;
  document.documentElement.classList.add('padon'); document.documentElement.style.setProperty('--kb', pad.offsetHeight + 'px'); openedAt = performance.now();
  setTimeout(() => { if (padFor !== el) return; const over = el.getBoundingClientRect().bottom + 16 - (innerHeight - pad.offsetHeight); if (over > 0 && !ask.open) (dlg.open ? dlg : window).scrollBy({ top: over, behavior: calm.matches ? 'auto' : 'smooth' }); }, 90); // not before the tap is over, or it would end beside the field
}
function settle(el) { const c = calc(el.value); if (c == null) return; el.value = I(c); el.dispatchEvent(new Event('input', { bubbles: true })); }
pad.addEventListener('mousedown', e => e.preventDefault()); // the field keeps its focus
pad.addEventListener('click', e => {
  const k = e.target.closest('[data-k]')?.dataset.k, el = padFor; if (!k || !el) return; e.stopPropagation(); if (k === '=') return sums(el.value) && calc(el.value) === null ? el.reportValidity() : el.blur(); // leaving the field works out the result
  let a = el.selectionStart, b = el.selectionEnd; const v = el.value, all = a === 0 && b === v.length && v;
  if (k === '⌫') { if (a === b) a = Math.max(0, a - 1); el.setRangeText('', a, b, 'end'); }
  else { if (isOp(k)) { if (all) a = b = v.length; if (!v || a === 0) return; if (isOp(v[a - 1])) a--; } el.setRangeText(k, a, b, 'end'); } // an operator continues from the number, a digit replaces it
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
let hold; const release = () => clearTimeout(hold); // holding delete clears the field
pad.addEventListener('pointerdown', e => { if (e.target.closest('[data-k="⌫"]')) hold = setTimeout(() => { if (padFor) { padFor.value = ''; padFor.dispatchEvent(new Event('input', { bubbles: true })); } }, 500); });
for (const x of ['pointerup', 'pointercancel', 'pointerleave']) pad.addEventListener(x, release);
pad.addEventListener('contextmenu', e => e.preventDefault());
const beside = e => { if (TOUCH && padFor && performance.now() - openedAt > 400 && !e.target.closest('#pad,label,input,select,.amt')) padFor.blur(); }; // a tap beside the pad closes it
for (const area of [dlg, $('#view')]) area.addEventListener('click', beside);
document.addEventListener('focusin', e => { if (e.target.matches?.('[data-calc]')) showPad(e.target); });
if (TOUCH) document.addEventListener('click', e => { if (e.target !== padFor) return; const n = padFor.value.length, all = padFor.selectionStart === 0 && padFor.selectionEnd === n; if (!tapped) padFor.setSelectionRange(0, n); else if (all) padFor.setSelectionRange(n, n); tapped = true; Caret.draw(); });
document.addEventListener('focusout', e => { const el = e.target; if (el !== padFor) return; settle(el); // not when its dialog has just been replaced
  setTimeout(() => { if (padFor === el && document.activeElement !== el) hidePad(); }, 40); });
/* The keyboard of the device covers the lower part of the page without the page knowing. While it is open, a screen still covers everything, since the keyboard is translucent, and gets room below its content, so it can be scrolled to its end. */
if (TOUCH && window.visualViewport) {
  const vv = visualViewport, h = document.documentElement; let was = false;
  const fit = () => {
    const el = document.activeElement, gap = h.clientHeight - vv.height, up = !padFor && vv.scale < 1.05 && gap > 120 && !!el?.matches?.('input,textarea'); h.classList.toggle('kbon', up);
    if (up) { for (const [k, v] of [['--vt', vv.offsetTop], ['--vh', vv.height], ['--kb', gap]]) h.style.setProperty(k, v + 'px'); if (!was) { const r = el.getBoundingClientRect(), over = r.bottom + 16 - vv.offsetTop - vv.height; if (over > 0) (dlg.open ? dlg : window).scrollBy(0, over); } } was = up;
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); document.addEventListener('focusout', () => setTimeout(fit, 60));
}

/* ---------- dialogs ---------- */
const D = {};
/* Screens lie on top of each other, and Back returns to the one below. Passing steps are left out, such as the scanner after it has found something. */
st.stack = []; const PASSING = ['scan', 'food', 'unlock', 'export'], ONCE = ['add', 'friends', 'receive']; dlg.tabIndex = -1;
function open(name, args = {}) {
  const cur = st.dlg, s = st.stack; let y = 0, d = cur ? 0 : 1;
  if (cur && cur.args !== args && cur.name !== name) {
    const i = s.findLastIndex(x => x.args === args || x.name === name && ONCE.includes(name)); if (cur.args.dirty) cur.name === 'food' ? readFood() : cur.name === 'recipe' && readR(); d = i >= 0 ? -1 : 1;
    if (i >= 0) { if (s[i].args === args) y = s[i].y; s.length = i; } else if (cur.args.dirty || !PASSING.includes(cur.name)) s.push({ ...cur, y: dlg.scrollTop });
  }
  show(name, args, y, d);
}
/* The screens are not modal, so the menu bar stays in reach. The page behind them is switched off. */
function show(name, args, y, d) { const first = !dlg.open; hidePad(); Barcode.stop(); if (ask.open) ask.close(); st.dlg = { name, args }; hush(); Grow.ready(); dlg.innerHTML = D[name](args); view.inert = true; if (!dlg.open) dlg.show(); dlg.focus({ preventScroll: true }); watchBack(); dlg.scrollTop = 0; D[name].after?.(args); Sky.dlg(); Sky.bar(); if (y) dlg.scrollTop = y; if ($('#rl')) Count.run($('#rl'), 'rl', args); if (!Grow.open(args)) slide(first ? dlg : [...dlg.children], d); snap(); } // the screen itself takes the focus, not its first button
function close(d = -1) { const was = dlg.open; hidePad(); Barcode.stop(); if (ask.open) ask.close(); st.dlg = null; st.stack = []; hush(); Grow.ready(); view.inert = false; if (dlg.open) dlg.close(); dlg.innerHTML = ''; Sky.bar(); watchBack(); snap(); counts(Ring.grow()); if (was) slide(view, d); }
let swiped = false; // a swipe back has moved the screen already
function leave(drop) { const p = st.stack.pop(), shrink = Grow.lift(!swiped && st.dlg?.args.born, drop); // drop: the row itself is being deleted
  p ? show(p.name, p.args, p.y) : close(0); if (!shrink()) slide(dlg.open ? [...dlg.children] : view, -1); }
/* Back asks first when something was changed and not saved. */
const ask = document.createElement('dialog'); ask.id = 'ask'; ask.tabIndex = -1; ask.setAttribute('aria-labelledby', 'askt'); document.body.append(ask); dlg.addEventListener('scroll', () => Sky.fog(), { passive: true });
ask.addEventListener('click', beside); ask.addEventListener('close', () => { if (padFor && ask.contains(padFor)) hidePad(); });
let then = null; // where to go after the question: a tab, or one level back
/* Leaves all screens for a tab. Anything unsaved is shown first, with the question. */
function exit(go) { if (!st.dlg) return go(); if (st.dlg.args.dirty) return goBack(go); const i = st.stack.findLastIndex(x => x.args.dirty); if (i >= 0) { const x = st.stack[i]; st.stack.length = i; show(x.name, x.args, x.y); return goBack(go); } close(0); go(); }
function goBack(go) {
  then = typeof go === 'function' ? go : null; if (!st.dlg) return; if (!then && st.dlg.name === 'food' && st.dlg.args.page) return turnPage(0); if (!st.dlg.args.dirty) return leave(); if (dlg.contains(document.activeElement)) document.activeElement.blur(); hidePad();
  ask.innerHTML = `<div class="stack"><h2 id="askt">${$t('Save changes?')}</h2><p>${$t('You have made changes that are not saved yet.')}</p><button class="go" data-a="asksave">${$t('Save')}</button><button class="del" data-a="askdrop">${$t('Discard changes')}</button><button data-a="askkeep">${$t('Keep editing')}</button></div>`; if (!ask.open) ask.showModal(); ask.focus();
}
const GUARDED = ['ff', 'rf', 'pform', 'qe', 'mf', 'gform'];
document.addEventListener('input', e => { const f = e.target.form?.id; if (st.dlg && e.target.name !== 'basis' && (GUARDED.includes(f) || f === 'pf' && st.dlg.args.id)) st.dlg.args.dirty = true; });
/* Closing or reloading the page asks as well, where the browser allows it. */
addEventListener('beforeunload', e => { if (st.dlg?.args.dirty || st.stack.some(x => x.args.dirty)) e.preventDefault(); });
/* The Back button of Android and the Escape key go one step back as well. */
const stepBack = () => { if (Menu.on()) Menu.shut(); else if (padFor) padFor.blur(); else if (st.dlg) goBack(); else backTab(); };
let watcher = null;
function watchBack() { if (!window.CloseWatcher) return; watcher?.destroy(); watcher = null; if (st.dlg || Menu.on() || TOUCH && past.length) try { watcher = new CloseWatcher(); watcher.onclose = () => { watcher = null; stepBack(); watchBack(); }; } catch { } }
if (!window.CloseWatcher) document.addEventListener('keydown', e => { if (e.key === 'Escape' && (st.dlg || Menu.on()) && !ask.open) stepBack(); });
dlg.addEventListener('close', e => { if (e.target === dlg && st.dlg && !dlg.open) close(); });
const head = (t, extra = '') => `<div class="dh"><button class="ic" data-a="back" aria-label="${$t('Back')}">${ICON.back}</button><h2 id="dlgt">${t}</h2>${extra}</div>`;
const tool = (a, ic, label, id = '') => `<button type="button" class="ic" data-a="${a}"${id ? ` data-id="${esc(id)}"` : ''} aria-label="${label}">${ic}</button>`; // an action in the head of a screen
const bare = (extra, title = '<span class="gapx"></span>') => `<div class="dh${/<h2/.test(title) ? ' on' : ''}"><button class="ic" data-a="back" aria-label="${$t('Back')}">${ICON.back}</button>${title}${extra}</div>`;
const live = (n, small) => `<div class="live${small ? ' sm' : ''}">${[['kcal', 0], [$t('Fat'), 3], [$t('Carbs'), 2], [$t('Protein'), 1]].map(([l, i]) => `<div class="${i ? 'mv' : 'kc'}"${i ? ` style="--k:${MAC.find(m => m[2] === i)[4]};--l:${Math.max(2, N1(n[i]).length)}"` : ''}><b>${roll('v' + i, n[i], i)}</b><small>${lang === 'de' && i === 2 ? $t('Carbs (short)') : l}</small></div>`).join('')}</div>`;

/* The same values large, as the head of the food view: the calories with what they stand for, then a card for each macro. */
const large = (n, cap) => live(n).replace('class="live"', `class="live xl" style="--fit:${Math.max(3, N0(n[0]).length)}"`).replace('<small>kcal</small>', `<small>kcal<span>${cap}</span></small>`);

D.add = a => { a.tab ||= 'search'; const ing = a.recipe;
  return head(ing ? $t('Add ingredient') : $t`Add to ${fmt(st.date, { weekday: 'long' })}`) + `<div class="db">${ing ? '' : `<div class="seg">${[['search', $t('Search')], ['quick', $t('Quick add')]].map(([k, l]) => `<button data-a="tab" data-t="${k}" aria-pressed="${a.tab === k}">${l}</button>`).join('')}</div>`}
${a.tab === 'search' ? `<input id="q" type="search" placeholder="${$t('Search foods')}" aria-label="${$t('Search foods')}" autocomplete="off" value="${esc(a.q || '')}"><div class="mk"><button data-a="food">${ICON.plus}${$t('Create a food')}</button><button class="add" data-a="scan" aria-label="${$t('Scan a barcode')}">${ICON.code}</button></div><div id="res"></div>` : `<form id="qform" class="stack"><div class="fl"><label><span>${$t('Name')}</span><input id="qn" placeholder="${$t('Quick add')}" autocomplete="off"></label>${FCP.map(m => `<label><span>${dot(m[2])}${$t(m[1])}</span><input id="q${m[0]}" ${CALC}></label>`).join('')}<label><span>${$t('Calories')}</span><input id="qk" ${CALC} placeholder="${$t('From macros')}"></label><label><span>${$t('Time')}</span><input id="qt" type="time" value="${now()}"></label></div><button class="go">${$t('Add')}</button></form>`}</div>`; };
D.add.after = a => { if (a.tab === 'search') { results(); if (!TOUCH) $('#q').focus(); } };
/* A row of this screen. A tap opens the food; a swipe to the right asks for the amount, as in the food log. The plus does the same, or repeats at once what was eaten before. */
const swipes = (way, cls, ic, l, inner) => `<div class="it" data-way="${way}"><div class="un ${cls}"${cls === 'l' ? ' aria-hidden="true"' : ' inert'}>${cls === 'l' ? `<span>${ic}${l}</span>` : l}</div><div class="itf">${inner}</div></div>`;
const pickRow = (x, i) => {
  const e = !x.per, name = e ? nameOf(x) : x.name, to = st.dlg.args.recipe, sv = e ? esc($u(x.u)) : (x.own ? (x.recipe ? $t('Recipe') : $t('Your food')) + ' · ' : '') + $t('per 100 g');
  return swipes('r', 'l', ICON.plus, $t(to ? 'Add' : 'Log'), `<button class="ent" data-a="${e ? 'recent' : 'pick'}" data-i="${i}"><span><span class="nm">${named(name, e ? brandOf(x) : x.brand)}</span><small class="mc">${mcs(e ? x.n : x.per)}<span class="sv">${sv}</span></small></span>${kcl((e ? x.n : x.per)[0])}</button><button class="ic" data-a="again" data-i="${i}" aria-label="${to ? $t`Add ${esc(name)} to the recipe` : $t`Add ${esc(name)} again`}">${ICON.plus}</button>`);
};
function results() {
  const el = $('#res'); if (!el) return; const q = $('#q').value.trim(); st.dlg.args.q = q; let l; const rows = (l, n = 0) => `<div class="pk">${l.map((x, i) => pickRow(x, i + n)).join('')}</div>`;
  if (!q) { const fav = own().filter(f => f.fav).sort((x, y) => x.name.localeCompare(y.name, lang)); l = recents().filter(e => !fav.some(f => f.id === e.ref)); const list = el.list = [...fav, ...l];
    el.innerHTML = list.length ? (fav.length ? `<h3 class="grp">${ICON.star}${$t('Favorites')}</h3>${rows(fav)}` : '') + (l.length ? `<h3 class="grp">${icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')}${$t('Recent and frequent')}</h3>${rows(l, fav.length)}` : '') : `<p class="empty">${foods?.length ? $t`Search ${N0(foods.length)} foods. What you log will appear here for quick reuse.` : $t('Search the food list. What you log will appear here for quick reuse.')}</p>`; return; }
  l = search(q); el.list = l; el.innerHTML = l.length ? rows(l) : `<p class="empty">${foods === null ? $t('The built-in list did not load. Reload to try again, or create the food.') : foods.length ? $t('No match. Try fewer words, or create the food.') : $t('Loading the food list…')}</p>`;
}
const unitsOf = f => [...(f.ps || []), [1, 'g'], [28.35, 'oz'], ...(f.liquid ? [[1, 'ml']] : [])], unitOpts = (u, on) => u.map((x, i) => `<option value="${i}" ${i === on ? 'selected' : ''}>${esc(unitName(x[1]))}${x[1] === 'g' || x[1] === 'oz' ? '' : ` (${N1(x[0])} g)`}</option>`).join('');
const entryOf = (f, amt, u) => ({ name: f.name, g: Math.round(amt * u[0] * 10) / 10, u: u[1] === 'g' || u[1] === 'oz' ? `${amt} ${u[1]}` : `${amt} × ${u[1]}`, n: scale(f.per, amt * u[0]), ...(f.id ? { ref: f.id } : {}) });
/* Logging from a list: how much it was, in the same place and form as the question about unsaved changes. */
let quick = null;
/* e: an entry of the food log, to be logged once more on the day that is open. It starts with the same amount.
   to: where else it goes. food: one that is not in the list of foods, day: the day to log on, recipe: the recipe that gets it, i: the ingredient that is changed. */
function quickLog(id, e, to = {}) {
  const o = !e ? null : e.quick || !e.g ? { food: { name: e.name, per: e.n }, pi: 0, amt: 1 } : fromEntry(e), f = o ? o.food : to.food || byId(id); if (!f) return; Rows.shut(); hidePad(); const bare = !!e && (e.quick || !e.g); quick = { f, bare, day: e ? st.date : '', ...to, u: bare ? [[100, '1 portion']] : unitsOf(f) };
  ask.innerHTML = `<form id="lf" class="stack"><h2 id="askt">${named(f.name, f.brand || (e && brandOf(e)))}</h2><div id="lfv"></div><div class="amt"><button type="button" data-a="less" aria-label="${$t('Less')}">−</button><label><span class="vh">${$t('Amount')}</span><input id="la" ${CALC} value="${I(o ? o.amt : f.ps?.length ? 1 : 100)}"></label><button type="button" data-a="plus" aria-label="${$t('More')}">+</button></div><label${bare ? ' hidden' : ''}><span class="vh">${$t('Unit')}</span><select id="lu">${unitOpts(quick.u, o ? o.pi : 0)}</select></label><button class="go">${to.i != null ? $t('Save') : to.recipe ? $t('Add to recipe') : $t('Add to food log')}</button>${to.i != null ? `<button type="button" class="del" data-a="lfdel">${$t('Delete')}</button>` : ''}<button type="button" data-a="askkeep">${$t('Cancel')}</button></form>`;
  quickLive(); if (!ask.open) ask.showModal(); ask.focus();
}
const pickQuick = i => { const x = $('#res').list[i], r = st.dlg.args.recipe, to = r ? { recipe: r } : { day: st.date }; x.per ? quickLog('', null, { ...to, food: x }) : quickLog('', x, to); };
/* The ingredients of a recipe that is being edited. a: the arguments of its screen, which may lie below another one. */
const Items = (() => {
  const on = a => st.dlg?.args === a, draw = a => { const y = dlg.scrollTop; open('recipe', a); dlg.scrollTop = y; return $('#ri'); }, own = a => { if (on(a)) readR(); a.dirty = true; return a.r.items; };
  function cut(a, i, el) { const l = own(a), p = el && Fold.pose(el), [x] = l.splice(i, 1); if (!on(a)) return x; const box = draw(a); if (el && !calm.matches) { box.insertBefore(el, box.children[i] || null); Fold.shut(el, p); } return x; }
  const row = i => $('#ri')?.querySelectorAll('.it:not(.gone)')[i];
  function drop(a, i) { const x = cut(a, i, row(i)); toast($t`Deleted ${x.name}`, () => { const l = own(a), k = Math.min(i, l.length); l.splice(k, 0, x); if (on(a)) { draw(a); Fold.grow(row(k)); } }, a); }
  function add(a, x) { own(a).push(x); if (on(a)) draw(a); toast($t`Added ${x.name} to the recipe`, () => { const i = a.r.items.indexOf(x); if (i >= 0) cut(a, i, on(a) && row(i)); }, a); }
  return { add, drop, set(a, i, x) { own(a)[i] = x; draw(a); } };
})();
const quickLive = () => { const u = quick.u[+$('#lu').value], a = num($('#la').value) || 0; $('#lfv').innerHTML = live(scale(quick.f.per, a * u[0]), true); Count.run($('#lfv'), 'lfv', quick); $('[data-a=less]').disabled = a <= quickStep(); };
/* Half a portion, ten grams or one ounce at a time. */
const quickStep = () => { const u = quick.u[+$('#lu').value][1]; return u === 'g' || u === 'ml' ? 10 : u === 'oz' ? 1 : .5; };
const quickBy = d => { const s = quickStep(), a = num($('#la').value) || 0; $('#la').value = I(Math.max(s, Math.round((d > 0 ? Math.floor(a / s + 1e-6) + 1 : Math.ceil(a / s - 1e-6) - 1) * s * 10) / 10)); quickLive(); if (padFor) padNow(); };
/* args: {food, g, pi, amt, t, id (editing), recipe} */
D.portion = a => { if (a.view) a.food = byId(a.food.id) || a.food; const f = a.food, mine = Store.data.foods[f.id], u = unitsOf(f); a.units = u; if (a.pi == null) { a.pi = f.ps?.length ? 0 : u.findIndex(x => x[1] === 'g'); a.amt = f.ps?.length ? 1 : 100; }
  const one = f.ps?.[0]?.[0], r = !a.recipe && mine?.recipe; if (a.scan) a.basis ||= '100';
  const known = !a.recipe && (mine || base.get(f.id)), act2 = (a, l, label, c = '') => `<button type="button" class="${c}" data-a="${a}"${known ? ` data-id="${esc(f.id)}"` : ''} aria-label="${label}"${a === 'delfood' ? ` aria-disabled="${!!mine.fav}"` : ''}>${l}</button>`;
  const tools = (known ? act2(r ? 'recipe' : 'food', $t('Edit'), r ? $t('Edit recipe') : $t('Edit food')) + act2('share', $t('Share'), r ? $t('Share recipe') : $t('Share food')) : '') + (a.id ? act2('delentry', $t('Delete'), $t('Delete entry'), 'del') : known && mine ? act2('delfood', $t('Delete'), r ? $t('Delete recipe') : $t('Delete food'), 'del') : '');
  return '<i class="sky"><i></i></i>' + bare(known ? star({ fav: mine?.fav, id: f.id }) : '', `<h2 id="dlgt">${named(f.name, f.brand || brandOf({ ref: f.id }))}</h2>`) + `<form id="pf" class="db">${a.scan ? `<div id="nf"></div>${one && one !== 100 ? basis(a.basis, one) : ''}` : '<div id="lv"></div>'}
<div class="f3${a.recipe ? ' f2' : ''}"><label><span>${$t('Amount')}</span><input id="amt" ${CALC} value="${I(a.amt)}"></label><label><span>${$t('Unit')}</span><select id="unit">${unitOpts(u, a.pi)}</select></label>${a.recipe ? '' : `<label><span>${$t('Time')}</span><input type="time" id="ptime" value="${esc(a.t || now())}"></label>`}</div>${a.scan ? '<div id="lv" class="panel"></div>' : ''}
<div class="panel nt"><table><tbody id="ln"></tbody></table><details><summary>${$t('More nutrients')}</summary><table><tbody id="lm"></tbody></table></details></div>
${r ? `<div class="panel ing"><h3>${$t('Ingredients')}, ${$t`${N1(r.servings)} servings`}</h3>${r.items.map(x => `<div class="ent"><span>${named(nameOf(x), brandOf(x))}<br><small>${esc($u(x.u))}</small></span>${kcl(x.n[0])}</div>`).join('')}<button type="button" data-a="pickitems">${$t('Add ingredients to my foods')}</button></div>` : ''}<div class="foot"><b class="fog" aria-hidden="true"><i></i></b><div class="acts"><button class="go">${a.id ? $t('Save') : a.recipe ? $t('Add') : $t('Log')}</button>${tools}</div></div></form>`; };
D.portion.after = () => liveP(); // no field is chosen, so the facts stay in view
function liveP() { const a = st.dlg.args; a.amt = num($('#amt').value); a.pi = +$('#unit').value; a.g = a.amt * a.units[a.pi][0]; const n = scale(a.food.per, a.g); const [, unit] = a.units[a.pi], cap = unit === 'g' || unit === 'oz' || unit === 'ml' ? `${N1(a.amt || 0)} ${unit}` : `${a.amt === 1 ? '' : N1(a.amt || 0) + ' × '}${esc(unitName(unit))} (${N1(a.g || 0)} g)`; $('#lv').innerHTML = a.scan ? live(n, true) : large(n, cap); Count.run($('#lv'), 'lv', a); const s = a.scan ? scale(a.food.per, a.basis === 'p' ? a.food.ps[0][0] : 100) : n; if (a.scan) { $('#nf').innerHTML = large(s, a.basis === 'p' ? `${$t('Per portion')} (${N1(a.food.ps[0][0])} g)` : $t('Per 100 g')); Count.run($('#nf'), 'nf', a); } $('#ln').innerHTML = nutRows(s, LABEL.slice(1, 7)); $('#lm').innerHTML = nutRows(s, LABEL.slice(7)); }
D.quickedit = a => head($t('Edit entry'), tool('delentry', ICON.bin, $t('Delete entry'))) + `<form id="qe" class="db"><div class="fl"><label><span>${$t('Name')}</span><input id="en" value="${esc(a.e.name)}"></label>${[[$t('Calories'), 0], [$t('Fat'), 3], [$t('Carbs'), 2], [$t('Protein'), 1]].map(([l, i]) => `<label><span>${dot(i)}${l}</span><input id="e${i}" ${CALC} value="${I(a.e.n[i])}"></label>`).join('')}<label><span>${$t('Time')}</span><input type="time" id="et" value="${esc(a.e.t)}"></label></div><button class="go">${$t('Save')}</button></form>`;
D.copy = () => { const l = Object.keys(Store.data.days).filter(d => d !== st.date && E.totals(day(d))[0]).sort().reverse().slice(0, 30); return head($t`Copy into ${fmt(st.date)}`) + `<div class="db">${l.length ? l.map(d => { const t = E.totals(day(d)); return `<button class="ent" data-a="docopy" data-d="${d}"><span>${fmt(d, { weekday: 'long', day: 'numeric', month: 'short' })}<br><small>${esc(Object.values(day(d).entries).filter(Boolean).map(e => e.name).slice(0, 4).join(', '))}</small></span><span class="k">${N0(t[0])}</span></button>`; }).join('') : `<p class="empty">${$t('No other day has food logged yet.')}</p>`}</div>`; };
/* Nutrient fields show 100 g or one portion. a.x holds the exact values per 100 g, so switching back and forth never rounds them away. */
const basis = (v, g) => chips('basis', [['100', $t('Per 100 g')], ['p', g ? $t('Per portion') + ` (${N1(g)} g)` : $t('Per portion')]], v);
const nutField = a => i => `<label${i === 5 || i === 6 ? ' class="sub"' : ''}><span>${dot(i)}${nutName(i)}</span><input id="f${i}" ${CALC} value="${a.shown[i]}">${/^[mµμ]/.test(nutUnit(i)) ? ` <i class="sfx">${nutUnit(i)}</i>` : ''}</label>`;
D.food = a => { const f = a.id ? byId(a.id) : a.draft || null, g = a.g || f?.ps?.[0]?.[0] || 100; a.x ||= f ? [...f.per] : []; a.basis ||= a.code || f?.code ? '100' : 'p'; a.base = a.basis === 'p' ? g : 100; a.shown = NUT.map((_, i) => a.x[i] == null ? '' : String(I(Math.round(a.x[i] * a.base / (i === SODIUM ? SALT / 100 : 1)) / (i === SODIUM ? 1e4 : 100))));
  const br = a.br ?? f?.brand ?? '', nm = a.nm ?? (f?.name || a.name || ''); return head(a.id ? `<span class="vh">${$t('Edit food')}</span>` : $t('New food')) + `<form id="ff" class="db">${a.note ? `<p class="box">${esc(a.note)}</p>` : ''}<div class="pg"${a.page ? ' hidden' : ''}><div class="fl"><label><span>${$t('Brand (optional)')}</span><input id="fb" maxlength="40" autocomplete="off" value="${esc(br)}"></label><label><span>${$t('Name')}</span><input id="fn" autocomplete="off" value="${esc(a.nm == null && br && nm.startsWith(br + ' ') ? nm.slice(br.length + 1) : nm)}"></label><label><span>${$t('Portion size')}</span><input id="fg" ${CALC} value="${I(g)}"> <i class="sfx">g / ml</i></label></div></div><div class="pg"${a.page ? '' : ' hidden'}><div class="stack"><h3>${$t('Nutrition facts')}</h3>${basis(a.basis)}</div><div class="fl">${LABEL.slice(0, 7).map(nutField(a)).join('')}</div><details${LABEL.slice(7).some(i => +a.x[i]) ? ' open' : ''}><summary>${$t('More nutrients')}</summary><div class="fl">${LABEL.slice(7).map(nutField(a)).join('')}</div></details></div><div class="foot"><p class="err" id="ferr" role="alert"></p><button class="go"><span>${a.page ? $t('Save') : $t('Next')}</span></button></div></form>`; };
/* The second page takes the place of the first one, and the button below them turns from Next into Save. */
function turnPage(n) {
  const a = st.dlg.args, [p, q] = dlg.querySelectorAll('#ff .pg'), b = dlg.querySelector('#ff .go'), old = b.lastElementChild, t = document.createElement('span'); if (dlg.contains(document.activeElement)) document.activeElement.blur(); hidePad();
  a.page = n; p.hidden = !!n; q.hidden = !n; $('#ferr').textContent = ''; dlg.scrollTop = 0; dlg.focus({ preventScroll: true }); slide(n ? q : p, n ? 1 : -1); t.textContent = n ? $t('Save') : $t('Next'); b.append(t); if (calm.matches) return old.remove();
  const y = n ? 14 : -14, o = { duration: 300, easing: GLIDE }; t.animate([{ transform: `translateY(${y}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o); old.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-y}px)`, opacity: 0 }], { ...o, fill: 'forwards' }).onfinish = () => old.remove(); b.animate([{ scale: 1 }, { scale: .97, offset: .35 }, { scale: 1 }], o);
}
/* What an edit must not lose: the star and the counter. */
const marks = id => { const { fav, uses, used } = Store.data.foods[id] || {}; return { ...(fav ? { fav } : {}), ...(uses ? { uses } : {}), ...(used ? { used } : {}) }; };
/* Reads the form into a.x. False when the portion size is missing. */
const foodOf = a => { const per = NUT.map((_, i) => a.x[i] || 0), code = a.code || Store.data.foods[a.id]?.code; if (!per[0]) per[0] = per[1] * 4 + per[2] * 4 + per[3] * 9; return { name: a.br ? a.br + ' ' + a.nm : a.nm, ...(a.br ? { brand: a.br } : {}), per, ps: [[a.g, a.sn || $t('1 portion')], ...(Store.data.foods[a.id]?.ps || []).slice(1)], ...(code ? { code } : {}), ...marks(a.id) }; };
function readFood() { const a = st.dlg.args, g = num($('#fg').value), base = a.basis === 'p' ? g : 100; if (!(g > 0)) { $('#ferr').textContent = $t('Enter the portion size in grams or millilitres.'); return false; }
  a.g = g; a.nm = $('#fn').value.trim(); a.br = $('#fb').value.trim(); const p0 = (a.id ? byId(a.id) : a.draft)?.ps?.[0]; a.sn = p0?.[0] === g ? p0[1] : ''; /* a measure such as a cup no longer fits another size */ NUT.forEach((_, i) => { const v = $('#f' + i).value.trim(); if (v !== a.shown[i] || base !== a.base) a.x[i] = v ? Math.max(0, num(v)) * (i === SODIUM ? SALT : 1) / base * 100 : null; a.shown[i] = v; }); a.base = base; return true; }
D.recipe = a => { a.r ||= a.id ? JSON.parse(JSON.stringify(byId(a.id).recipe)) : { name: '', servings: 1, cooked: null, items: [] }; const r = a.r, c = recipeCalc(r), s = c.ps[0][0]; return head(a.id ? `<span class="vh">${$t('Edit recipe')}</span>` : $t('New recipe')) + `<form id="rf" class="db"><div class="fl"><label><span>${$t('Name')}</span><input id="rn" value="${esc(r.name)}"></label><label><span>${$t('Servings')}</span><input id="rs" ${CALC} value="${I(r.servings)}"></label><label><span>${$t('Cooked weight, g (optional)')}</span><input id="rc" ${CALC} value="${I(r.cooked || '')}" placeholder="${N0(r.items.reduce((q, i) => q + i.g, 0))}"></label></div><h3>${$t('Per serving')}</h3><div id="rl">${live(scale(c.per, r.items.length ? s : 0))}</div><div id="ri" class="pk">${r.items.map((x, i) => swipes('l', 'r', '', `<button type="button" class="bin" data-a="rmitem" data-i="${i}">${ICON.bin}${$t('Delete')}</button>`, `<button type="button" class="ent" data-a="ingr" data-i="${i}"><span><span class="nm">${named(nameOf(x), brandOf(x))}</span><small class="mc">${mcs(x.n)}<span class="sv">${esc($u(x.u))}</span></small></span>${kcl(x.n[0])}</button>`)).join('') || `<p class="empty">${$t('No ingredients yet.')}</p>`}</div><button type="button" data-a="additem">${$t('Add ingredient')}</button><p class="err" id="rerr" role="alert"></p><button class="go">${$t('Save')}</button></form>`; };
const readR = () => { const r = st.dlg.args.r; r.name = $('#rn').value.trim(); r.servings = Math.max(.1, num($('#rs').value) || 1); r.cooked = num($('#rc').value) || null; return r; };
/* All foods or recipes of one's own, searchable and sorted. The numbers are those of one portion, as in the list. */
const SORT = { used: ['Most used', -1], recent: ['Recently used', -1], name: ['Name', 1], brand: ['Brand', 1], kcal: ['Calories', -1], protein: ['Protein', -1], fat: ['Fat', -1] };
const sortOf = k => { const v = prefs().sort?.[k]; return Array.isArray(v) && SORT[v[0]] ? v : ['name', 1]; };
const sortBar = k => { const [by, dir] = sortOf(k); return `<span class="btn sel">${ICON.sort}<span>${$t(SORT[by][0])}</span><select id="sort" aria-label="${$t('Sort by')}">${Object.keys(SORT).filter(x => x !== 'brand' || k === 'food').map(x => `<option value="${x}" ${x === by ? 'selected' : ''}>${$t(SORT[x][0])}</option>`).join('')}</select></span>${dirBtn(dir)}`; };
const dirName = dir => dir > 0 ? $t('Ascending') : $t('Descending'), dirBtn = dir => `<button class="ic" data-a="sortdir"${dir > 0 ? ' data-up' : ''} aria-label="${dirName(dir)}">${ICON.down}</button>`; // the arrow turns
function setSort(by, dir) { const k = st.dlg.args.k; Store.set('me', 'prefs', { ...prefs(), sort: { ...prefs().sort, [k]: [by, dir] } }); const b = $('#sbar'); b.querySelector('.sel span').textContent = $t(SORT[by][0]); const s = b.querySelector('[data-a=sortdir]'); s.toggleAttribute('data-up', dir > 0); s.setAttribute('aria-label', dirName(dir)); listRows(); } // the selection field itself stays, or the iPhone opens its menu again
const onlyFav = on => `<button class="ic star" data-a="listfav" aria-pressed="${!!on}" aria-label="${$t('Only favorites')}">${ICON.star}</button>`;
D.list = a => head(a.k === 'recipe' ? $t('Recipes') : $t('Foods')) + `<div class="db"><input id="lq" type="search" placeholder="${$t('Search')}" aria-label="${$t('Search')}" autocomplete="off" value="${esc(a.q || '')}"><div class="sbar" id="sbar">${sortBar(a.k)}${onlyFav(a.fav)}</div><div id="lres" class="rows"></div></div>`;
D.list.after = () => listRows();
function listRows() {
  const a = st.dlg.args; a.q = $('#lq').value; const q = fold(a.q.trim()).split(/\s+/), [by, dir] = sortOf(a.k), one = i => f => f.per[i] * portionOf(f), val = { used: f => f.uses || 0, recent: f => f.used || 0, kcal: one(0), protein: one(1), fat: one(3) }[by], abc = new Intl.Collator(lang, { numeric: true }).compare;
  const l = own().filter(f => !!f.recipe === (a.k === 'recipe') && (!a.fav || f.fav) && q.every(w => fold(f.name).includes(w))).map(f => ({ f, v: val ? val(f) : 0 }));
  l.sort((x, y) => (by === 'name' ? dir * abc(x.f.name, y.f.name) : by === 'brand' ? !x.f.brand - !y.f.brand || dir * abc(x.f.brand || '', y.f.brand || '') : dir * (x.v - y.v)) || abc(x.f.name, y.f.name)); // foods without a brand always come last
  const flow = Flow($('#lres')); $('#lres').innerHTML = foodRows(l.map(x => x.f)) || `<p class="empty">${a.fav && !a.q.trim() ? noFav() : $t('No match.')}</p>`; flow.after();
}
/* Brings an open list or detail screen up to date after a food has changed. */
function refresh() {
  const { name, args } = st.dlg || {}; if (name === 'list') { const id = document.activeElement?.closest?.('#lres [data-id]')?.dataset.id; listRows(); if (id) $(`#lres .star[data-id="${id}"]`)?.focus({ preventScroll: true }); }
  if (name === 'add') results();
  if (name === 'portion') { const f = Store.data.foods[args.food.id], b = $('#dlg .star'); if (b) { b.setAttribute('aria-pressed', !!f?.fav); b.setAttribute('aria-label', f?.fav ? $t('Remove from favorites') : $t('Add to favorites')); } $('#dlg [data-a=delfood]')?.setAttribute('aria-disabled', !!f?.fav); }
}
D.goal = () => head($t('Goal and style')) + goalForm(P());
D.past = () => head($t('Past check-ins')) + `<div class="db"><table><thead><tr><th>${$t('Date')}</th><th>${$t('Weight')}</th><th>${$t('Spent')}</th><th>${$t('Target')}</th></tr></thead><tbody>${programs().slice().reverse().map(x => `<tr><td>${fmt(x.date)}</td><td>${KG(x.weight)}</td><td>${N0(x.tdee)}</td><td>${N0(avgOf(x.week))}</td></tr>`).join('')}</tbody></table></div>`;
D.manual = () => { const w = programs().at(-1).week; return head($t('Set targets by hand')) + `<form id="mf" class="db"><p>${$t('Enter grams for each day. Calories follow from the macros.')}</p><table><thead><tr><th>${$t('Day')}</th><th>${$t('Fat')}</th><th>${$t('Carbs')}</th><th>${$t('Protein')}</th></tr></thead><tbody>${WD.map(d => `<tr><td>${wd(d)}</td>${FCP.map(m => `<td><input id="m${d}${m[0]}" aria-label="${wd(d)} ${$t(m[1])}" ${CALC} value="${esc(w[d][m[0]])}"></td>`).join('')}</tr>`).join('')}</tbody></table><p class="err" id="merr" role="alert"></p><button class="go">${$t('Use these targets')}</button>${P().manual ? `<button type="button" data-a="coached">${$t('Return to coached targets')}</button>` : ''}</form>`; };
D.scan = () => head($t('Scan a barcode')) + `<div class="db">${Store.hosted ? '' : `<div class="cam" id="cam"><button class="go" data-a="camera">${$t('Start camera')}</button></div>`}<p id="cmsg" role="status">${Store.hosted ? $t('Take a photo that is filled by the barcode.') : $t('Hold the barcode inside the frame.')}</p><label>${Store.hosted ? $t('Photo of the barcode') : $t('Or use a photo of the barcode')}<input type="file" id="cimg" accept="image/*"></label><form id="cform" class="row"><label class="grow">${$t('Or type the number')}<input id="cnum" inputmode="numeric" autocomplete="off"></label><button style="align-self:end">${$t('Look up')}</button></form><small>${Store.hosted ? $t('Barcodes are read on this device. Nothing is looked up online: enter a new product once from its label, and the next scan finds it.') : $t('Barcodes are read on this device. For a product that is new or has no brand yet, only the number is sent to Open Food Facts.')}</small></div>`;
D.settings = () => head($t('Settings')) + `<div class="db"><div class="grid">${settings(true)}</div><h2 style="margin-top:18px">${$t('Data & backup')}</h2><p>${native ? $t('Your diary is saved on this iPhone. Deleting the app deletes it, so export a backup now and then.') : $t('Your diary is stored only on this device. It has no account and is never uploaded, so nobody else can see it, and nobody can recover it for you. Clearing browser data removes it.') + ' ' + (brave && !Store.hosted ? $t('Keep the Brave setting “Forget me when I close this site” off, because it erases the diary too.') + ' ' : '') + (Store.data.me.backup ? $t`Last backup: ${fmt(Store.data.me.backup.at)}.` : $t('You have not exported a backup yet.'))}</p><div class="row"><button data-a="backup">${$t('Export backup')}</button><button data-a="csv">${$t('Export daily CSV')}</button></div><label>${$t('Restore from a backup file')}<input type="file" id="restore" accept=".json,application/json"></label>${pasteBox()}<small>${$t('Restoring adds the backup to your diary and replaces days that exist in both.')}</small>${Store.old ? `<div class="box stack"><h3>${$t('Older copy on Claude')}</h3><p>${$t`The first version of this app saved your diary on Claude’s servers. ${Store.old.count} records are still there.`}</p><button data-a="dropold" style="justify-self:start">${$t('Delete the copy on Claude')}</button></div>` : ''}
<details><summary>${$t('How the numbers work')}</summary><div class="stack"><p>${$t('Your body weight must change by what you eat minus what you burn, at about 7,700 kcal per kilogram. The app compares your complete food logs with your weigh-ins each day and adjusts its expenditure estimate until the two agree.')}</p><p>${$t('Single weigh-ins swing with water and salt, so they move the trend only a little. Expect a rough estimate for the first two to three weeks. Water loss at the start of a diet can briefly push it too high.')}</p><p>${$t('Consistent logging matters more than perfect logging. If you always miss the same 100 kcal, the estimate absorbs it.')}</p></div></details>${Store.mode === 'local' ? `<button class="del" data-a="erase" style="justify-self:start">${$t('Erase my diary')}</button>` : ''}</div>`;
D.body = () => head($t('My data')) + `<form id="pform" class="db">${bodyFields(P())}<p class="err" id="perr" role="alert"></p><button class="go">${$t('Save profile')}</button><small>${$t('Changes here update your targets. They have the most effect in the first weeks. After that, your logged data leads.')}</small></form>`;
D.export = () => head($t('Export a backup')) + `<form id="xform" class="db"><p>${$t('The file holds your whole diary: profile, weights, meals, foods and targets. Keep it somewhere safe, such as your own files or cloud storage.')}</p>${canLock() ? `<label>${$t('Password (recommended)')}<input id="xp" type="password" autocomplete="new-password"></label><label>${$t('Repeat the password')}<input id="xq" type="password" autocomplete="new-password"></label><p class="m">${$t('With a password the file is encrypted. A forgotten password cannot be recovered. Without one, anyone who gets the file can read it.')}</p>` : `<p class="m">${$t('Anyone who gets this file can read it.')}</p>`}<p class="err" id="xerr" role="alert"></p>${!Store.hosted || downloads ? `<button class="go" value="file">${$t('Export as a file')}</button>` : ''}<button ${Store.hosted && !downloads ? 'class="go"' : ''} value="text">${$t('Export as text to copy')}</button></form>`;
D.text = a => head(a.csv ? $t('Copy your daily CSV') : $t('Copy your backup')) + `<div class="db"><p>${a.csv ? $t('Paste it into a spreadsheet.') : $t('Copy the text and paste it into a note you keep. To restore, paste it in Profile, Settings, or on the setup screen.')}</p><textarea id="tx" readonly style="min-height:220px;font-size:13px">${esc(a.text)}</textarea><p class="err" id="terr" role="alert"></p><button class="go" data-a="copytext">${$t('Copy all text')}</button></div>`;
D.unlock = () => head($t('Password needed')) + `<form id="uform" class="db"><p>${$t('This backup is encrypted. Enter the password it was exported with.')}</p><label>${$t('Password')}<input id="up" type="password" autocomplete="off"></label><p class="err" id="uerr" role="alert"></p><button class="go">${$t('Open backup')}</button></form>`;
D.erase = () => head($t('Erase everything?')) + `<div class="db"><p>${$t`This removes your profile and all ${Object.keys(Store.data.days).length} days from this device. It cannot be undone without a backup.`}</p><button data-a="backup">${$t('Export a backup first')}</button><button class="del" data-a="doerase">${$t('Erase my diary')}</button><button data-a="back">${$t('Cancel')}</button></div>`;
D.wipe = a => head($t('Restore this backup?')) + `<div class="db"><p>${$t`It holds ${Object.keys(a.b.days).length} days, ${Object.keys(a.b.foods).length} foods and recipes. Days that exist in both are replaced by the backup.`}</p>${a.b.dropped ? `<p class="box">${$t`${N0(a.b.dropped)} damaged items cannot be read and are left out.`}</p>` : ''}<p>${$t('Restore only backups that you made yourself.')}</p><button class="go" data-a="dorestore">${$t('Restore')}</button><button data-a="back">${$t('Cancel')}</button></div>`;

const KEY = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'saturatedFat', 'salt_g', 'potassium', 'calcium', 'iron', 'vitaminC', 'vitaminD'];

/* ---------- recipes and foods from and for friends ---------- */
const inSafari = !native && /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
const friendList = () => Object.entries(Friends.me()?.friends || {});
D.share = a => { const l = friendList(), to = l.filter(x => x[1].send); return head(a.r.items ? $t('Share recipe') : $t('Share food')) + `<div class="db"><h3>${named(a.r.name, a.r.brand)}</h3>${to.length ? `<p class="m">${$t('Send to a friend')}</p><div class="row wrap">${to.map(([id, f]) => `<button data-a="tofriend" data-id="${esc(id)}">${esc(f.name)}</button>`).join('')}</div><p class="m">${$t('Your friend sees a preview and decides whether to keep it. Nothing else from your diary is included.')}</p>` : `<p>${!Friends.ready ? $t('Sharing is not available in this version of the app.') : l.length ? $t('Your friend’s app has not answered yet. You can share as soon as it has.') : $t('You can share with friends you have connected with in the app.')}</p>${Friends.ready ? `<button class="go" data-a="friends">${$t('Friends')}</button>` : ''}`}</div>`; };
D.receive = () => head($t('I have an invitation')) + `<div class="db"><form id="rcv" class="stack"><label>${$t('Paste the invitation link')}<textarea id="rlink" autocomplete="off" autocapitalize="off" spellcheck="false" style="min-height:96px"></textarea></label><p class="err" id="rcverr" role="alert"></p><button class="go">${$t('Show')}</button></form></div>`;
const homeHint = () => inSafari ? `<div class="box stack"><p>${$t('Do you use MacroScore from your Home Screen? It has its own diary. Copy this link and paste it there under Profile, Friends, I have an invitation.')}</p><button data-a="copylink">${$t('Copy link')}</button></div>` : '';
/* The three macros large and in their colours, calories above. */
const macros = n => `<div class="macros"><p><b>${N0(n[0])}</b> kcal</p>${[['f', $t('Fat'), 3], ['c', $t('Carbs'), 2], ['p', $t('Protein'), 1]].map(([k, l, i]) => `<div class="${k}"><b>${N1(n[i])}<small> g</small></b><span>${l}</span></div>`).join('')}</div>`;
const sharedPer = a => { const r = a.r; if (r.items) { const c = recipeCalc(r); return scale(c.per, c.ps[0][0]); } return a.basis === 'p' ? scale(r.per, r.ps[0][0]) : r.per; };
D.shared = a => { const r = a.r, one = !r.items && r.ps[0][0]; if (one) a.basis ||= '100';
  return head(r.items ? $t('Shared recipe') : $t('Shared food')) + `<div class="db"><div><h2>${named(r.name, r.brand)}</h2>${a.from ? `<p class="m">${$t`From ${esc(a.from)}`}</p>` : ''}</div><div class="stack">${r.items ? `<h3>${$t('Per serving')}</h3>` : one !== 100 ? basis(a.basis, one) : `<h3>${$t('Per 100 g')}</h3>`}<div id="sm">${macros(sharedPer(a))}</div></div><div class="pair"><button data-a="dropitem">${$t('Decline')}</button><button class="go" data-a="saveshared">${$t('Accept')}</button></div>${r.items ? `<div><h3>${$t('Ingredients')}, ${$t`${N1(r.servings)} servings`}</h3>${r.items.map(x => `<div class="ent"><span>${named(x.name)}<br><small>${esc($u(x.u))}</small></span>${kcl(x.n[0])}</div>`).join('')}</div><button data-a="pickitems">${$t('Add ingredients to my foods')}</button>` : ''}</div>`; };
/* Ingredients of a recipe as foods of one's own. */
function asFood(x) { if (!(x.g > 0)) return null; const m = /^([\d.]+) × (.+)$/.exec(x.u || ''), n = m ? +m[1] : 0, per = x.n.map(v => Math.round(v / x.g * 1e4) / 100); return { name: x.name, per, ps: [n > 0 ? [Math.round(x.g / n * 10) / 10, m[2]] : [Math.round(x.g * 10) / 10, $t('1 portion')]] }; }
const known = x => { const k = fold(x.name); return own().some(f => !f.recipe && fold(f.name) === k) ? $t('Already in your foods') : (foods || []).some(f => fold(f.name) === k || fold(f.en) === k || f.was && fold(f.was) === k) ? $t('Already in the food search') : ''; };
D.pickitems = a => { const seen = new Set(), l = a.items.map((x, i) => [x, i]).filter(([x]) => { const k = fold(x.name); return asFood(x) && !seen.has(k) && seen.add(k); }); a.list = l;
  return head($t('Add ingredients')) + `<form id="pick" class="db"><p>${$t('Choose the ingredients you want to log on their own later.')}</p><div>${l.map(([x, i]) => { const k = known(x), f = asFood(x); return `<label class="tick"><input type="checkbox" name="pick" value="${i}" ${k ? '' : 'checked'}><span>${named(x.name)}<br><small>${k || $t`Per 100 g: ${N0(f.per[0])} kcal, ${N1(f.per[3])} F, ${N1(f.per[2])} C, ${N1(f.per[1])} P`}</small></span></label>`; }).join('') || `<p class="empty">${$t('These ingredients have no weight, so they cannot be added.')}</p>`}</div><p class="err" id="pickerr" role="alert"></p>${l.length ? `<button class="go">${$t('Add selected')}</button>` : ''}</form>`; };
/* friends */
const bell = () => native ? '' : Friends.canPush() ? Friends.pushing() ? `<div class="box row sp"><span>${$t('Notifications are on')}</span><button data-a="pushoff">${$t('Turn off')}</button></div>` : `<div class="box stack"><p>${$t('Get a notification when a friend sends you something.')}</p><button data-a="pushon">${$t('Turn on notifications')}</button></div>` : inSafari ? `<p class="box">${$t('For notifications on the iPhone, open MacroScore from its icon on the Home Screen.')}</p>` : '';
D.friends = a => { const m = Friends.me(), l = friendList(); if (!m) return head($t('Friends')) + `<form id="fon" class="db"><p>${$t('Send recipes and foods straight into the app of friends you have paired with.')}</p><ul class="m"><li>${$t('No email address and no password.')}</li><li>${$t('Everything is encrypted on your device. The server cannot read names, recipes or foods.')}</li><li>${$t('Your diary stays on this device.')}</li></ul><label>${$t('Your name, as friends see it')}<input id="fname" maxlength="40" required autocomplete="nickname" value="${esc(a.fname || '')}"></label><p class="err" id="fonerr" role="alert"></p><button class="go">${$t('Turn on friends')}</button><button type="button" data-a="receive">${$t('I have an invitation')}</button><button type="button" data-a="privacy">${$t('What the server stores')}</button></form>`;
  return head($t('Friends')) + `<div class="db"><div>${l.map(([id, f]) => `<div class="rowx"><div class="ent"><span>${esc(f.name)}<br><small>${f.send ? $t('Connected') : $t('Waiting for their app to answer')}</small></span></div><button class="ic" data-a="unfriend" data-id="${esc(id)}" aria-label="${$t`Remove ${esc(f.name)}`}">×</button></div>`).join('') || `<p class="empty">${$t('No friends yet.')}</p>`}</div><button class="go" data-a="invite">${$t('Invite a friend')}</button>${bell()}<button data-a="receive">${$t('I have an invitation')}</button><button data-a="privacy">${$t('What the server stores')}</button><button class="del" data-a="friendsoff">${$t('Turn off and delete from server')}</button></div>`; };
D.invite = () => head($t('Invite a friend')) + `<div class="db"><p>${$t('This invitation works once and for 7 days. Send it only to the person you mean.')}</p>${navigator.share ? `<button class="go" data-a="sendlink">${$t('Send link')}</button>` : ''}<button data-a="copylink"${navigator.share ? '' : ' class="go"'}>${$t('Copy link')}</button><p class="m">${$t('On the other phone, open the link, or paste it in MacroScore under Profile, Friends, I have an invitation.')}</p></div>`;
D.connect = a => head($t`Connect with ${esc(a.v.name)}`) + `<form id="fco" class="db"><p>${$t('You can then send each other recipes and foods. Neither of you can see the other’s diary.')}</p>${Friends.me() ? '' : `<label>${$t('Your name, as friends see it')}<input id="fname" maxlength="40" required autocomplete="nickname" value="${esc(a.fname || '')}"></label>`}<p class="err" id="fonerr" role="alert"></p><button class="go">${$t('Connect')}</button><button type="button" data-a="privacy">${$t('What the server stores')}</button>${homeHint()}</form>`;
D.privacy = () => head($t('What the server stores')) + `<div class="db"><p>${$t('This applies only if you turn on friends. Everything else in MacroScore works without the server.')}</p><h3>${$t('Stored')}</h3><ul><li>${$t('A random address for your device, without a name or email address.')}</li><li>${$t('Hashes of random keys that say who may send to you.')}</li><li>${$t('Encrypted messages, with time and size, until your app collects them, for at most 30 days.')}</li><li>${$t('If you turn on notifications: the address of your browser’s notification service. Apple, Google, Microsoft or Mozilla then learn that something arrived, but not what or from whom.')}</li></ul><h3>${$t('Not readable for the server')}</h3><p>${$t('Names, recipes and foods are encrypted on your device. Your diary, weight and profile are never sent.')}</p><h3>${$t('Good to know')}</h3><ul><li>${$t('The server runs at Cloudflare, and the mailboxes are kept in the EU. Cloudflare processes your IP address to deliver the data.')}</li><li>${$t('Against misuse, the server counts requests per internet connection. It keeps this count for one day, without the IP address in plain text.')}</li><li>${$t('An address that is not used for a year is deleted.')}</li><li>${$t('“Turn off and delete from server” deletes your address and waiting messages at once.')}</li><li>${$t('Backups contain your friend keys, so that you can move to a new phone. Protect backups with a password.')}</li></ul></div>`;
const inbox = () => { const l = Object.entries(Friends.me()?.inbox || {}).sort((a, b) => b[1].at - a[1].at); return l.length ? `<section class="band stack"><h2>${$t('From friends')}</h2><div>${l.map(([id, x]) => `<button class="ent" data-a="openitem" data-id="${esc(id)}"><span>${named(x.item.name, x.item.brand)}<br><small>${x.item.items ? $t('Recipe') : $t('Food')}, ${$t`From ${esc(x.from)}`}</small></span><span class="k">›</span></button>`).join('')}</div></section>` : ''; };
const netError = e => e?.message === 'self' ? $t('This is your own invitation.') : e?.status === 403 ? $t('This connection or invitation is no longer valid. Please ask for a new invitation.') : e?.status === 404 ? $t('Your friend’s app has not been opened for a long time, or friends are turned off there.') : e?.status === 507 ? $t('Too many items are waiting. Your friend has to open MacroScore first.') : e?.status === 429 ? $t('Too many requests. Please wait a minute.') : $t('The server could not be reached. Please try again later.');
/* A second tap confirms. Native dialogs are not available in every app window. */
const sure = (b, label) => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = label; b.classList.remove('ic'); b.classList.add('del'); return false; };
async function during(btn, work) { btn.disabled = true; try { return await work(); } finally { btn.disabled = false; } }
/* Opens an invitation from a link or a message. Nothing is connected before it is confirmed. */
function receive(text) {
  if (/#r=/.test(text)) { const m = $t('Recipes and foods are now shared only between friends, inside the app.'); if ($('#rcverr')) $('#rcverr').textContent = m; else toast(m); return; } // a link from an earlier version
  let g; try { const i = Share.invite(text); if (!i || !Friends.ready) throw 0; g = { v: Friends.readInvite(i), link: Share.base() + '#f=' + i }; }
  catch { const m = $t('Nothing was found in this link. It may be incomplete: please ask for it again.'); if ($('#rcverr')) $('#rcverr').textContent = m; else toast(m); return; }
  if (P()) open('connect', g); else { st.gift = g; render(true); }
}
function fromAddress() { if (!/^#[rf]=/.test(location.hash)) return null; const t = location.hash; history.replaceState(null, '', location.pathname + location.search); return t; }
const giftBox = () => { const g = st.gift; return g ? `<div class="box stack" style="color:var(--ink);margin-top:8px"><h2>${$t`Invitation from ${esc(g.v.name)}`}</h2><p>${$t('Set up MacroScore below, and it opens afterwards.')}${inSafari ? ' ' + $t('If you already use MacroScore from your Home Screen, copy the link and paste it there under Profile, Friends, I have an invitation.') : ''}</p>${inSafari ? `<button data-a="copylink">${$t('Copy link')}</button>` : ''}</div>` : ''; };
async function copy(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const x = document.createElement('textarea'); x.value = t; x.readOnly = true; x.style.cssText = 'position:fixed;top:0;opacity:0'; (dlg.open ? dlg : document.body).append(x); x.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } x.remove(); return ok; } }

/* ---------- barcodes ---------- */
function fromProduct(p, code) { // Open Food Facts lists grams per 100 g
  const n = p.nutriments || {}, g = (k, m = 1) => Math.max(0, num(n[k + '_100g'])) * m;
  const per = [g('energy-kcal') || g('energy') / 4.184, g('proteins'), g('carbohydrates'), g('fat'), g('fiber'), g('sugars'), g('saturated-fat'), g('sodium', 1000), g('potassium', 1000), g('calcium', 1000), g('iron', 1000), g('vitamin-c', 1000), g('vitamin-d', 1e6)].map(v => Math.round(v * 100) / 100);
  if (!per[0] && !per[1] && !per[2] && !per[3]) return null;
  const s = num(p.serving_quantity), n2 = branded(nameIn(p), brandIn(p));
  return { name: n2.name || $t`Product ${code}`, ...(n2.brand ? { brand: n2.brand } : {}), per, ps: [s > 0 && s < 3000 ? [s, $t('1 portion')] : [100, '100 g']], code };
}
async function scan() {
  if (native && !st.dlg) open('add'); const a = st.dlg?.args || {};
  if (!native) { open('scan', { recipe: a.recipe }); return Store.hosted ? 0 : camera(); }
  let code; try { code = await native.postMessage({ op: 'scan', lang }); } catch (e) { return toast(String(e?.message || e)); }
  if (code && st.dlg?.args === a) found(code);
}
async function camera() {
  const a = st.dlg.args, box = $('#cam'); box.className = 'cam on'; box.innerHTML = '<video id="vid" playsinline muted></video>'; $('#cmsg').textContent = $t('Hold the barcode inside the frame.');
  try { const c = await Barcode.live($('#vid')); if (c && st.dlg?.args === a) found(c); }
  catch (e) {
    Barcode.stop(); if (!box.isConnected) return; box.className = 'cam'; box.innerHTML = `<button class="go" data-a="camera">${$t('Start camera')}</button>`;
    $('#cmsg').textContent = e?.name === 'NotAllowedError' ? $t('The live camera is not available here. If you just allowed it, start it again. Otherwise take a photo of the barcode below.') : e?.name === 'NotFoundError' ? $t('No camera was found. Use a photo or type the number.') : $t('The scanner did not start. Use a photo or type the number.');
  }
}
/* Asks Open Food Facts from this device. Only the barcode is sent. */
async function product(code) {
  if (native) return JSON.parse(await native.postMessage({ op: 'product', code })).product;
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,serving_quantity,nutriments`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
  if (r.status === 404) return null; if (!r.ok) throw new Error('lookup'); return (await r.json()).product;
}
const brandIn = p => String(p?.brands || '').split(',')[0].trim().slice(0, 40), nameIn = p => String(p?.product_name || '').trim().slice(0, 80);
/* A saved product without a brand gets it from Open Food Facts, when it is listed there. */
async function addBrand(id, code) {
  let b = ''; try { b = brandIn(await product(code)); } catch { } const f = Store.data.foods[id]; if (!b || !f || f.brand) return;
  const n = branded(f.name, b); if (!n.brand) return; saveFood(id, { ...f, ...n }); const d = st.dlg; if (d?.name === 'portion' && d.args.food.id === id) { Object.assign(d.args.food, n); $('#dlgt').innerHTML = named(n.name, n.brand); }
}
async function found(code) {
  if (!/^\d{6,14}$/.test(code)) return toast($t('This is not a product barcode.'));
  const a = st.dlg.args, mine = own().find(f => Barcode.same(f.code, code));
  if (mine) { open('portion', { food: { id: mine.id, name: mine.name, brand: mine.brand, per: mine.per, ps: mine.ps }, recipe: a.recipe, scan: true }); return mine.brand || Store.hosted ? 0 : addBrand(mine.id, code); }
  const label = $t('Enter the label once, and the next scan will find it.');
  let f = null, p = null, note = $t`Barcode ${code} is new.` + ' ' + label;
  if (!Store.hosted) { // a page inside Claude may not contact other sites
    dlg.querySelectorAll('.db button,.db input').forEach(x => x.disabled = true); toast($t('Looking up the product…'));
    try { p = await product(code); if (p) f = fromProduct(p, code); note = f ? $t('Filled in from Open Food Facts, which volunteers maintain. Please check it against the label.') : $t('No nutrition values for this barcode in Open Food Facts.') + ' ' + label; }
    catch { note = $t('The product could not be looked up. You may be offline.') + ' ' + label; }
  }
  if (st.dlg?.args !== a) return; $('#toast').className = ''; open('food', { back: true, recipe: a.recipe, code, draft: f, note, ...(f || !p ? {} : { nm: nameIn(p), br: brandIn(p) }) }); // without nutrition values, name and brand still help
}
async function codePhoto(file) { const a = st.dlg.args, m = $('#cmsg'); Barcode.stop(); m.textContent = $t('Reading the photo…'); let c = null; try { c = await Barcode.photo(file); } catch { } if (st.dlg?.args !== a) return; if (c) return found(c); m.textContent = $t('No barcode could be read. Fill the photo with the barcode, in good light, or type the number.'); }

/* ---------- backup ---------- */
async function backup() { const d = await Store.all(); return JSON.stringify({ app: 'steady-plate', version: 1, saved: new Date().toISOString(), profile: d.me.profile, days: d.days, foods: d.foods, programs: d.programs, ...(d.me.social ? { friends: d.me.social } : {}) }); }
const canLock = () => !!window.crypto?.subtle, b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(pw, salt, iter) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function lock(text, pw) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 600000; return JSON.stringify({ app: 'steady-plate', version: 1, encrypted: 'AES-GCM, PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pw, salt, iter), new TextEncoder().encode(text)))) }); }
async function unlock(b, pw) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(b.iv) }, await key(pw, un64(b.salt), Math.min(5e6, b.iter)), un64(b.data))); }
async function save(filename, data) { if (native) return native.postMessage({ op: 'share', name: filename, text: data }); if (downloads) return downloads.save({ filename, data });
  const f = new File([data], filename, { type: filename.endsWith('.csv') ? 'text/csv' : 'application/json' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') throw e; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function csv() { const d = (await Store.all()).days, t = new Map(series().map(x => [x.date, x])); return ['date,scale_kg,trend_kg,expenditure_kcal,status,' + LABEL.map(i => KEY[i]).join(','), ...Object.keys(d).sort().map(k => [k, d[k].weight?.toFixed(2) || '', t.get(k)?.trend.toFixed(2) || '', t.has(k) ? Math.round(t.get(k).tdee) : '', d[k].status || '', ...LABEL.map(i => { const v = E.totals(d[k])[i]; return i === SODIUM ? Math.round(v / SALT * 100) / 100 : Math.round(v * 10) / 10; })].join(','))].join('\n'); }
const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d);
async function pickRestore(file) { readBackup(await file.text()); }
function readBackup(text) {
  try {
    const b = JSON.parse(text); if (b.app === 'steady-plate' && b.encrypted && b.data) return open('unlock', { b });
    open('wipe', { b: Backup.clean(b) });
  } catch { toast($t('That is not a MacroScore backup.')); }
}

/* ---------- actions ---------- */
/* Takes an entry out of the food log. see: the ring comes into view and shows it; a swipe in the list leaves the page where it is. */
function takeOut(id, d, see) { const e = day(d)?.entries[id]; if (!e) return; if (see) Ring.due(2); Store.patchDay(d, { entries: { [id]: null } }); const back = tally([e], -1); toast($t`Deleted ${e.name}`, () => { if (see) Ring.due(2); Store.patchDay(d, { entries: { [id]: e } }); back(); }); }
const del = a => { leave(true); takeOut(a.id, a.date, true); };
const logToday = e => addEntries([e], today(), $t`${e.name} added to today’s food log`);
const locked = id => !!Store.data.foods[id]?.fav, keepFav = () => toast($t('Favorites cannot be deleted. Remove the star first.'));
function delFood(id) { const f = Store.data.foods[id]; if (locked(id)) return keepFav(); gentle(() => { Store.del('foods', id); refresh(); }); toast($t`Deleted ${f.name}. Logged entries stay.`, () => gentle(() => { saveFood(id, f); refresh(); })); }
/* The star jumps up and throws off sparks. Taking it back is quieter. */
function pop(b, on) {
  if (calm.matches) return; const svg = b.querySelector('svg');
  if (!on) return svg.animate([{ transform: 'none' }, { transform: 'scale(.6)', offset: .35 }, { transform: 'scale(1.12)', offset: .7 }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' });
  svg.animate([{ transform: 'scale(.3) rotate(-50deg)', easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: 'scale(1.8) rotate(10deg)', offset: .36, easing: 'ease-in-out' }, { transform: 'scale(.86) rotate(-5deg)', offset: .6, easing: 'ease-in-out' }, { transform: 'scale(1.14) rotate(2deg)', offset: .8, easing: 'ease-in-out' }, { transform: 'none' }], { duration: 900 });
  const box = document.createElement('i'); box.className = 'sparks'; b.append(box);
  for (let i = 0; i < 8; i++) { const x = document.createElement('i'), a = `rotate(${i * 45 + 22}deg)`, far = i % 2 ? 25 : 31; box.append(x); x.animate([{ transform: a + ' translateY(-9px) scale(.3)', opacity: 0 }, { transform: a + ` translateY(${-far * .8}px) scale(1)`, opacity: 1, offset: .45 }, { transform: a + ` translateY(${-far}px) scale(0)`, opacity: 1 }], { duration: 620, delay: 200, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'both' }); }
  setTimeout(() => box.remove(), 900);
}
function saveFood(id, f) { return Store.set('foods', id, f); }
const act = {
  share: () => { const { id } = st.dlg.args.food, b = base.get(id), f = Store.data.foods[id] || { name: b.name, per: b.per, ps: b.ps }; open('share', { r: f.recipe ? { ...f.recipe, name: f.name } : f }); },
  sendlink: async () => { const a = st.dlg.args; if (!a.link) return; try { await navigator.share({ title: 'MacroScore', url: a.link }); } catch (e) { if (e.name !== 'AbortError') toast($t('Sending did not work. Please copy the link.')); } },
  copylink: async () => { const t = st.dlg?.args.link || st.gift?.link; if (t) toast(await copy(t) ? $t('Link copied') : $t('The browser refused to copy the link.')); },
  next: () => { if (st.step) try { readBody({}); } catch (e) { return fail('#berr', e); } goStep((st.step || 0) + 1); }, prev: () => goStep(st.step - 1),
  receive: () => open('receive'), addmenu: () => Menu.flip(),
  saveshared: () => { const { r, inbox } = st.dlg.args, mine = own(), done = m => { if (inbox) Friends.drop(inbox); close(0); goTab('foods'); toast(m); };
    if (!r.items) { if (mine.some(f => !f.recipe && Share.same(f, r))) return done($t('You already have this food')); const { code, ...f } = r; saveFood(uid(), code && !mine.some(x => Barcode.same(x.code, code)) ? r : f); return done($t('Food saved')); }
    const c = recipeCalc(r); if (mine.some(f => f.recipe && Share.same(f.recipe, r))) return done($t('You already have this recipe')); saveFood(uid(), { name: r.name, per: c.per, ps: c.ps, recipe: r }); done($t('Recipe saved')); },
  less: () => quickBy(-1), plus: () => quickBy(1),
  view: b => { Grow.from(b); open('portion', { food: { id: b.dataset.id }, view: true }); },
  fav: b => { const id = b.dataset.id, b0 = base.get(id), was = Store.data.foods[id] || copyOf(b0), { fav, ...f } = was;
    if (fav && b0 && !f.uses && !f.used && (f.brand || '') === (b0.brand || '') && String(f.per) === String(b0.per)) Store.del('foods', id); else saveFood(id, fav ? f : { ...f, fav: true }); // a food from the built-in list was only here for its star
    refresh(); const el = (dlg.open ? dlg : view).querySelector(`.star[data-id="${CSS.escape(id)}"]`); if (el) pop(el, !fav); }, rmfood: b => delFood(b.dataset.id), rmentry: b => takeOut(b.dataset.id, st.date), sortdir: () => { const [by, dir] = sortOf(st.dlg.args.k); setSort(by, -dir); $('#sbar [data-a=sortdir]').focus({ preventScroll: true }); },
  listfav: b => { const a = st.dlg.args; a.fav = !a.fav; b.setAttribute('aria-pressed', a.fav); listRows(); }, togfav,
  friends: () => open('friends'), privacy: () => { if ($('#fname')) st.dlg.args.fname = $('#fname').value; open('privacy'); },
  invite: async b => { const a = st.dlg?.args; try { const c = await during(b, Friends.invite); if (st.dlg?.args === a) open('invite', { link: Share.base() + '#f=' + c }); } catch (e) { toast(netError(e)); } },
  unfriend: b => { const id = b.dataset.id, n = Friends.me().friends[id].name; if (!sure(b, $t('Remove?'))) return; Friends.remove(id).catch(e => toast(netError(e))); open('friends'); toast($t`Removed ${n}`); },
  friendsoff: async b => { if (!sure(b, $t('Tap again: connections and unopened items are deleted'))) return; try { await during(b, Friends.off); leave(); toast($t('Friends are turned off, and your data is deleted from the server')); } catch (e) { toast(netError(e)); } },
  tofriend: async b => { const a = st.dlg.args, n = Friends.me().friends[b.dataset.id].name; try { await during(b, () => Friends.send(b.dataset.id, Share.pack(a.r))); toast($t`Sent to ${n}`); } catch (e) { toast(netError(e)); } },
  openitem: b => { const x = Friends.me().inbox[b.dataset.id]; open('shared', { r: x.item, from: x.from, inbox: b.dataset.id }); }, dropitem: () => { const i = st.dlg.args.inbox; if (i) Friends.drop(i); close(); toast($t('Declined. Nothing was added.')); },
  pickitems: () => { const { name, args } = st.dlg; open('pickitems', { items: (name === 'portion' ? Store.data.foods[args.food.id].recipe : args.r).items, back: { name, args } }); },
  pushon: async b => { try { await during(b, Friends.notify); open('friends'); } catch (e) { toast(e.denied ? $t('Notifications are blocked for MacroScore. You can allow them in the settings of your device or browser.') : e.push && brave ? $t('Brave blocks notifications. Open brave://settings/privacy, turn on “Use Google services for push messaging”, restart Brave and try again.') : e.push || e.status === 502 ? $t('Your browser’s notification service did not answer. Please try again later.') : netError(e)); } },
  pushoff: async b => { try { await during(b, Friends.quiet); } catch { } open('friends'); },
  flip: () => Ring.flip(),
  scan, camera, seen: b => { Store.set('me', 'prefs', { ...prefs(), seen: b.dataset.d }); render(true); },
  braveok: () => { Store.set('me', 'brave', { ok: today() }); render(true); },
  goto: b => { const low = b.closest('.wk'); st.date = b.dataset.d; render(true); if (low) toTop(); }, nav: b => goTab(b.dataset.v), add: () => open('add'), copy: () => open('copy'), manual: () => open('manual'),
  undo: () => { returning = true; try { undoFn?.(); } finally { returning = false; } undoFn = null; $('#toast').className = ''; },
  tab: b => open('add', { ...st.dlg.args, tab: b.dataset.t }),
  back: goBack, askkeep: () => ask.close(), lowno: () => { ask.close(); const t = $('#target'); $(ask.dataset.form === 'gform' ? '#gerr' : '#serr').textContent = ''; reveal(t.closest('label')); t.focus({ preventScroll: true }); }, lowyes: () => { lowGo = ask.dataset.form; ask.close(); $('#' + lowGo).requestSubmit(); }, askdrop: () => { ask.close(); if (!then) return leave(); st.dlg.args.dirty = false; exit(then); }, asksave: () => { const a = st.dlg.args, go = then; a.all = true; ask.close(); dlg.querySelector('form').requestSubmit(); if (go && st.dlg?.args !== a) exit(go); }, screen: b => open(b.dataset.n, b.dataset.k ? { k: b.dataset.k } : {}),
  pick: b => { const f = $('#res').list[b.dataset.i], a = st.dlg.args; Grow.from(b); open('portion', { food: { id: f.id, name: f.name, brand: f.brand, per: f.per, ps: f.ps }, q: a.q, recipe: a.recipe }); },
  recent: b => { const e = $('#res').list[b.dataset.i], a = st.dlg.args; Grow.from(b); open('portion', { ...fromEntry(e), recipe: a.recipe }); },
  again: b => { const e = $('#res').list[b.dataset.i]; if (e.per || st.dlg.args.recipe) return pickQuick(b.dataset.i); addEntries([{ name: e.name, g: e.g, u: e.u, n: [...e.n], ...(e.ref ? { ref: e.ref } : {}) }]); },
  edit: b => { const e = day(st.date).entries[b.dataset.id]; Grow.from(b); if (e.quick) return open('quickedit', { id: b.dataset.id, date: st.date, e }); open('portion', { ...fromEntry(e), id: b.dataset.id, date: st.date, t: e.t }); },
  delentry: () => del(st.dlg.args),
  docopy: b => { const l = Object.values(day(b.dataset.d).entries).filter(Boolean).map(({ at, ...e }) => ({ ...e, n: [...e.n] })); close(); addEntries(l); },
  food: b => open('food', { id: b.dataset.id, name: b.dataset.name || (b.id || !$('#q') ? undefined : $('#q').value.trim()), back: st.dlg?.name === 'add', recipe: b.dataset.id ? undefined : st.dlg?.args.recipe }), recipe: b => open('recipe', { id: b.dataset.id }), list: b => open('list', { k: b.dataset.k, fav: st.fav[b.dataset.k] }),
  delfood: () => { const { id } = st.dlg.args.food; if (locked(id)) return keepFav(); leave(true); delFood(id); },
  additem: () => { readR(); open('add', { recipe: st.dlg.args }); }, rmitem: b => { Rows.shut(); Items.drop(st.dlg.args, +b.dataset.i); }, ingr: b => { const a = st.dlg.args, i = +b.dataset.i; quickLog('', a.r.items[i], { recipe: a, i }); },
  lfdel: () => { const { recipe, i } = quick; hidePad(); ask.close(); Items.drop(recipe, i); },
  apply: () => { const l = last(); saveProgram(P(), l.trend, l.tdee); toast($t('Targets updated')); },
  keep: () => { const l = last(); saveProgram(P(), l.trend, l.tdee, programs().at(-1).week); toast($t('Current targets kept')); },
  coached: () => { const p = { ...P(), manual: false }, l = last(); Store.set('me', 'profile', p); saveProgram(p, l.trend, l.tdee); close(); toast($t('Coached targets restored')); },
  backup: () => open('export'), erase: () => open('erase'), doerase: async () => { try { if (Friends.ready) await Friends.off().catch(() => { }); await Store.erase(); try { localStorage.removeItem('macroscore.ui'); localStorage.removeItem('macroscore.plate'); } catch { } location.hash = ''; location.reload(); } catch { toast($t('The diary could not be erased. Please try again.')); } },
  csv: async () => { if (Store.hosted && !downloads) return open('text', { text: await csv(), csv: true }); try { await save(`macroscore-${today()}.csv`, await csv()); } catch { toast($t('The export did not finish.')); } },
  copytext: async () => { const t = $('#tx'); try { await navigator.clipboard.writeText(t.value); if (!st.dlg.args.csv) backedUp(); leave(); toast($t('Copied. Now paste it somewhere safe.')); } catch { t.focus(); t.select(); $('#terr').textContent = $t('The browser refused to copy. The text is selected: copy it with your device’s own menu.'); } },
  dropold: async b => { b.disabled = true; try { await Store.old.remove(); render(true); toast($t('The copy on Claude is deleted')); } catch { b.disabled = false; toast($t('It could not be deleted completely. Please try again.')); } },
  dorestore: async () => { const b = st.dlg.args.b; close(); toast($t('Restoring…')); const all = [...Object.entries(b.days).map(([k, v]) => ['days', k, v]), ...Object.entries(b.foods).map(([k, v]) => ['foods', k, v]), ...Object.entries(b.programs).map(([k, v]) => ['programs', k, v])]; let ok = true; for (let i = 0; i < all.length; i += 4) ok = (await Promise.all(all.slice(i, i + 4).map(x => Store.set(...x)))).every(Boolean) && ok; if (b.friends && !Store.data.me.social) await Store.set('me', 'social', b.friends); await (Object.values(b.foods).some(f => f.uses) ? Store.set('me', 'counted', { at: Date.now() }) : Store.del('me', 'counted')); /* a backup from before the counter is counted once more */ ok = await Store.set('me', 'profile', b.profile) && ok; countOld(); render(true); toast(ok ? $t('Backup restored') : $t('Some items could not be restored. Please try again.')); }
};
function fromEntry(e) { const per = e.n.map(v => v / e.g * 100), f = e.ref && byId(e.ref), ps = f?.ps || []; const m = /^([\d.]+) × (.+)$/.exec(e.u || ''), i = m ? ps.findIndex(x => x[1] === m[2]) : -1, amt = m && i >= 0 && Math.abs(ps[i][0] * +m[1] - e.g) < .6; return { food: { id: e.ref, name: nameOf(e), per, ps }, pi: amt ? i : ps.length, amt: amt ? +m[1] : Math.round(e.g * 10) / 10 }; }

let lastTap = {}; // two quick taps on Today lead back to the current day
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a](b); else if (e.target === ask) { const q = ask.getBoundingClientRect(); if (e.clientY < q.top || e.clientX < q.left || e.clientX > q.right) ask.close(); } // beside it, not on its edge
  const l = e.target.closest('#nav a'); if (l && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); const to = l.hash.slice(1), up = to === route() && !dlg.open, twice = up && lastTap.to === to && e.timeStamp - lastTap.t < 450; lastTap = { to, t: e.timeStamp };
    exit(() => { goTab(to); if (twice && to === 'today' && st.date !== today()) { st.date = today(); render(true); } if (up) toTop(); }); } });
/* Replaces the address instead of adding one, so the edge swipe of the browser has no previous tab to go to. */
/* Whatever is opened comes into view by itself; what is closed gives the page its old place back. */
const Unfold = (() => {
  const before = new WeakMap(); let tapped = null, raf = 0; const stop = () => cancelAnimationFrame(raf);
  const boxOf = el => dlg.contains(el) ? dlg : document.scrollingElement;
  function glide(box, to, time = 340) { stop(); Snap.stop(); const from = box.scrollTop, t0 = performance.now(), ms = calm.matches ? 0 : time; const f = now => { const k = ms ? Math.min(1, Math.max(0, now - t0) / ms) : 1; box.scrollTop = from + (to - from) * (1 - (1 - k) ** 3); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
  /* The end of el should be above the menu bar, but its start never leaves the screen. */
  function show(el, last = el) {
    const box = boxOf(el), inside = box === dlg, foot = inside && dlg.querySelector('.foot'), bar = $('#nav'), ends = [innerHeight]; for (const x of [bar, foot]) if (x && x.checkVisibility?.() !== false && x.getClientRects().length && getComputedStyle(x).position !== 'static') ends.push(x.getBoundingClientRect().top);
    const top = el.getBoundingClientRect().top, room = inside ? 64 : innerHeight * .12, d = Math.min(last.getBoundingClientRect().bottom + 16 - Math.min(...ends), top - room); if (d > 4 || top < room - 40) glide(box, box.scrollTop + (d > 4 ? d : top - room));
  }
  document.addEventListener('click', e => { const s = e.target.closest?.('summary'); if (s) tapped = s.parentNode; }, true);
  document.addEventListener('toggle', e => { const d = e.target; if (d !== tapped || !d.isConnected) return; tapped = null; const box = boxOf(d); if (d.open) { before.set(d, box.scrollTop); show(d, d.lastElementChild); } else if (before.has(d)) glide(box, Math.min(before.get(d), box.scrollTop)); }, true);
  for (const n of ['touchstart', 'pointerdown', 'wheel']) addEventListener(n, stop, { passive: true, capture: true });
  return { show, glide };
})(), reveal = el => el && Unfold.show(el);
const toTop = () => Unfold.glide(document.scrollingElement, 0, 460); // the browser's own smooth scrolling gives up when the page is drawn again on the way
const past = []; // the tabs seen before this one
const goTab = r => { if (r !== route()) { past.push(route()); if (past.length > 30) past.shift(); } location.replace('#' + r); watchBack(); };
const backTab = () => { const r = past.pop(); if (r) location.replace('#' + r); watchBack(); };
document.addEventListener('submit', e => { e.preventDefault(); submit[e.target.id]?.(e); });
const fail = (id, e) => { if (typeof e !== 'string') throw e; $(id).textContent = e; };
const backedUp = () => Store.set('me', 'backup', { at: today() });
const submit = {
  pick() { const a = st.dlg.args, l = [...document.querySelectorAll('input[name=pick]:checked')].map(x => asFood(a.items[x.value])); if (!l.length) return $('#pickerr').textContent = $t('Choose at least one ingredient.'); for (const f of l) saveFood(uid(), f); open(a.back.name, a.back.args); toast(l.length === 1 ? $t`Added ${l[0].name} to your foods` : $t`Added ${l.length} ingredients to your foods`); },
  rcv() { receive($('#rlink').value); },
  async fon(e) { try { await during(e.target.querySelector('.go'), () => Friends.on($('#fname').value)); open('friends'); } catch (x) { if ($('#fonerr')) $('#fonerr').textContent = netError(x); } },
  async fco(e) { const v = st.dlg.args.v; try { await during(e.target.querySelector('.go'), async () => { if (!Friends.me()) await Friends.on($('#fname').value); await Friends.connect(v); }); open('friends'); toast($t`Request sent to ${v.name}`); } catch (x) { if ($('#fonerr')) $('#fonerr').textContent = netError(x); } },
  bform() { const t = $('#btext').value.trim(); if (t) readBackup(t); },
  wform() { const v = $('#wt').value.trim(), w = toKg(num(v)); if (v && !(w >= 30 && w <= 350)) return toast($t('Please check that weight.')); const d = st.date, old = day(d)?.weight ?? null; document.activeElement.blur(); Store.patchDay(d, { weight: v ? w : null }); toast(v ? $t('Weight saved') : $t('Weight removed'), () => Store.patchDay(d, { weight: old })); },
  pf() { liveP(); const a = st.dlg.args; if (!(a.g > 0)) return $('#amt').focus(); const e = entryOf(a.food, a.amt, a.units[a.pi]);
    if (a.recipe) { a.recipe.r.items.push(e); a.recipe.dirty = true; return open('recipe', a.recipe); } e.t = $('#ptime')?.value || now();
    if (a.id) { Store.patchDay(a.date, { entries: { [a.id]: e } }); leave(); return toast($t('Entry saved')); } if (a.view) { leave(); return logToday(e); } st.stack.some(x => x.name === 'add') ? open('add', { tab: 'search' }) : close(); addEntries([e]); },
  lf() { const u = quick.u[+$('#lu').value], a = num($('#la').value); if (!(a > 0)) return $('#la').focus(); hidePad(); ask.close(); const x = entryOf(quick.f, a, u); if (quick.bare) Object.assign(x, { g: 0, u: '', ...(quick.recipe ? {} : { quick: true }) }); if (quick.recipe) return quick.i != null ? Items.set(quick.recipe, quick.i, x) : Items.add(quick.recipe, x); quick.day ? addEntries([x], quick.day) : logToday(x); },
  qform() { const [p, c, f] = ['p', 'c', 'f'].map(k => num($('#q' + k).value)), k = num($('#qk').value) || p * 4 + c * 4 + f * 9; if (!k) return $('#qp').focus(); const n = Array(E.NUTS).fill(0); n[0] = k; n[1] = p; n[2] = c; n[3] = f; addEntries([{ name: $('#qn').value.trim() || $t('Quick add'), quick: true, g: 0, u: '', n, t: $('#qt').value || now() }]); $('#qform').reset(); },
  qe() { const a = st.dlg.args, n = [...a.e.n];[0, 1, 2, 3].forEach(i => n[i] = Math.max(0, num($('#e' + i).value))); Store.patchDay(a.date, { entries: { [a.id]: { name: $('#en').value.trim() || a.e.name, n, t: $('#et').value || a.e.t } } }); leave(); toast($t('Entry saved')); },
  cform() { const c = $('#cnum').value.replace(/\D/g, ''); if (!Barcode.valid(c)) return $('#cmsg').textContent = $t('That number is not a valid barcode. Please check the digits.'); Barcode.stop(); found(c); },
  async xform(e) { const p = $('#xp')?.value || '', b = e.submitter || $('#xform button'); if (p !== ($('#xq')?.value || '')) return $('#xerr').textContent = $t('The two passwords differ.'); if (p && p.length < 8) return $('#xerr').textContent = $t('Use at least 8 characters.'); b.disabled = true;
    try { let t = await backup(); if (p) t = await lock(t, p); if (b.value === 'text') return open('text', { text: t }); await save(`macroscore-${today()}${p ? '-locked' : ''}.json`, t); backedUp(); leave(); toast($t('Backup exported')); } catch (e) { b.disabled = false; $('#xerr').textContent = e?.name === 'AbortError' || e?.code === 'declined' ? $t('The export was cancelled.') : $t('The export did not finish. Please try again.'); } },
  async uform() { const a = st.dlg.args, b = $('#uform button.go'); b.disabled = true; try { const t = await unlock(a.b, $('#up').value); if (st.dlg?.args === a) { leave(); readBackup(t); } } catch { b.disabled = false; $('#uerr').textContent = $t('That password does not open this file.'); } },
  ff() { const a = st.dlg.args, all = a.all; a.all = false; if (!$('#fn').value.trim()) { if (a.page) turnPage(0); return $('#ferr').textContent = $t('Give the food a name.'); } if (!readFood()) return; if (!a.page && !all) return turnPage(1); const id = a.id || uid(), f = foodOf(a); saveFood(id, f); a.dirty = false; renew(id); if (a.back) return open('portion', { food: { ...f, id }, recipe: a.recipe, scan: !!a.code }); leave(); toast($t('Food saved')); },
  rf() { const a = st.dlg.args, r = readR(); if (!r.name) return $('#rerr').textContent = $t('Give the recipe a name.'); if (!r.items.length) return $('#rerr').textContent = $t('Add at least one ingredient.'); const c = recipeCalc(r); saveFood(a.id || uid(), { name: r.name, per: c.per, ps: c.ps, recipe: r, ...marks(a.id) }); if (a.id) renew(a.id); leave(); toast($t('Recipe saved')); },
  mf() { const fl = E.floorFor(P()), w = [0, 1, 2, 3, 4, 5, 6].map(d => { const [p, c, f] = ['p', 'c', 'f'].map(k => Math.max(0, Math.round(num($(`#m${d}${k}`).value)))); return { p, c, f, k: p * 4 + c * 4 + f * 9 }; }); if (avgOf(w) < fl) return $('#merr').textContent = $t`This averages ${N0(avgOf(w))} kcal a day. The lowest this app will set is ${N0(fl)}.`; const l = last(); Store.set('me', 'profile', { ...P(), manual: true }); saveProgram(P(), l.trend, l.tdee, w); close(); toast($t('Your targets are set')); },
  gform() { try { const a = st.dlg.args, p = { ...P(), kgNow: last().trend }, g = readGoal(p); if (askLow('gform')) return; const n = { ...P(), ...g, manual: false, boost: +$('#boost').value, highDays: [...document.querySelectorAll('input[name=high]:checked')].map(x => +x.value) }; Store.set('me', 'profile', n); const l = last(); saveProgram(n, l.trend, l.tdee); a.dirty = false; render(true); leave(); toast($t('Goal saved, targets updated')); } catch (e) { fail('#gerr', e); } },
  pform() { try { const old = P(), p = readBody(old), was = avgOf(programs().at(-1).week), body = ['sex', 'born', 'cm', 'bodyFat', 'activity'].some(k => (p[k] || 0) !== (old[k] || 0));
    if (p.knownTdee) p.knownTdee *= p.activity / old.activity; // a known expenditure belongs to the activity it was measured at
    Store.set('me', 'profile', p); if (body && !p.manual) { const l = last(); saveProgram(p, l.trend, l.tdee); } render(true); leave(); const now = avgOf(programs().at(-1).week);
    toast(body && p.manual ? $t('Profile saved. The targets you set by hand stay the same.') : N0(now) !== N0(was) ? $t`Profile saved. Average daily target: ${N0(was)} → ${N0(now)} kcal` : $t('Profile saved')); } catch (e) { fail('#perr', e); } },
  async sform() { try { st.unit = val('unit'); const b = readBody({}), p = { ...b, ...readGoalAs(b), start: today(), highDays: [], boost: 0, manual: false }, k = num($('#known').value); if (!(k && (k < 1000 || k > 6000)) && askLow('sform')) return; if (k) { if (k < 1000 || k > 6000) throw $t('Known expenditure should be between 1,000 and 6,000 kcal, or left empty.'); p.knownTdee = k; } st.date = today(); st.step = 0; goTab('today'); Store.mode === 'local' && Store.keep(); const e = k || E.formulaTdee(p, p.kg, today());
    saveProgram(p, p.kg, e); Store.patchDay(today(), { weight: p.kg }); Store.set('me', 'counted', { at: Date.now() }); await Store.set('me', 'profile', p); render(true); if (st.gift) { open(st.gift.v ? 'connect' : 'shared', st.gift); st.gift = null; } toast($t`Your starting target is ${N0(avgOf(programs().at(-1).week))} kcal a day`); } catch (e) { fail('#serr', e); } }
};
/* The detail screen below takes over what has just been edited. For an entry of the food log it is saved with the entry. */
function renew(id) { const s = st.stack.at(-1); if (s?.name !== 'portion' || s.args.food.id !== id) return; s.args.food = byId(id); if (s.args.id) s.args.dirty = true; }
const readGoalAs = b => { const o = Store.data.me; Store.data.me = { profile: b }; try { return readGoal({ ...b, kgNow: b.kg }); } finally { Store.data.me = o; } };
document.addEventListener('input', e => { const i = e.target.id; if (i === 'q') results(); if (i === 'lq') listRows(); if (i === 'sort') return; if (i === 'amt' || i === 'unit') liveP(); if (i === 'la') quickLive(); if (i === 'lu') { const u = quick.u[+$('#lu').value][1]; $('#la').value = I(u === 'g' || u === 'ml' ? 100 : 1); quickLive(); } if ((i === 'rs' || i === 'rc') && st.dlg) { const r = readR(), c = recipeCalc(r); $('#rl').innerHTML = live(scale(c.per, r.items.length ? c.ps[0][0] : 0)); Count.run($('#rl'), 'rl', st.dlg.args); } if (e.target === padFor) padNow(); snap(); });
document.addEventListener('change', e => { const t = e.target;
  if (t.id === 'dpick' && isDate(t.value) && t.value <= today() && t.value >= SINCE) { t.blur(); st.date = t.value; render(true); }
  if (t.id === 'sort') { t.blur(); return setSort(t.value, SORT[t.value][1]); }
  if (['lang', 'theme', 'score'].includes(t.name)) return setPref(t.name, t.value);
  if (t.name === 'basis') { const a = st.dlg.args, to = t.value; if (st.dlg.name === 'food') { if (!readFood()) { document.querySelector(`input[name=basis][value="${a.basis}"]`).checked = true; return $('#fg').focus(); } a.basis = to; const y = dlg.scrollTop; open('food', a); dlg.scrollTop = y; } else if (st.dlg.name === 'shared') { a.basis = to; $('#sm').innerHTML = macros(sharedPer(a)); } else { a.basis = to; liveP(); } snap(); document.querySelector('input[name=basis]:checked').focus({ preventScroll: true }); }
  if (t.name === 'range') { st.range = +t.value; render(true); } if (t.name === 'status') { Store.patchDay(st.date, { status: t.value }); toast(t.value === 'partial' ? $t('This day is left out of the estimate') : t.value === 'fast' ? $t('Counted as a fasting day') : $t('Counted as complete')); }
  if (t.name === 'goal') { const was = $('#rates').hidden; $('#rates').hidden = t.value === 'maintain'; $('#ratebox').innerHTML = chips('rate', RATES[t.value].map(x => [x, N2r(x) + (lang === 'de' ? ' %' : '%')]), RATES[t.value][1] ?? 0); if (was) reveal($('#rates')); }
  if (t.name === 'unit' && !P() && $('#kgl')) { $('#kgl').textContent = $t`Current weight, ${t.value}`; $('#target').previousElementSibling.textContent = $t`Target weight, ${t.value} (optional)`; }
  if (t.id === 'restore' && t.files[0]) { pickRestore(t.files[0]); t.value = ''; } if (t.id === 'cimg' && t.files[0]) codePhoto(t.files[0]); });

/* ---------- scrolling a tab: letting go moves on to the next section, or springs back ----------
   The finger moves the page itself, so the end of the gesture is certain and nothing competes with the browser's own momentum. A section comes to rest with its top at LINE of the screen height. A section taller than the screen scrolls freely inside: nothing is ever skipped unseen. */
const Snap = (() => {
  const LINE = .12, NEAR = 32, FLICK = .16, HARD = 2.2, GLIDE_MS = 325, root = document.documentElement; let g = null, raf = 0, goal = null, shift = 0, set = 0;
  const high = () => root.clientHeight, end = () => Math.max(0, root.scrollHeight - high()), narrow = matchMedia('(max-width:759px)');
  const able = () => narrow.matches && !dlg.open && !ask.open && !Menu.on() && !$('#nav').hidden && !root.matches('.padon,.kbon') && !!view.querySelector('.card,.sec') && end() > 8;
  function points() { const m = end(), l = [0]; for (const el of view.querySelectorAll('.card,.sec')) { const y = Math.round(el.getBoundingClientRect().top - shift + scrollY - LINE * high()); if (y - l.at(-1) > 64 && y < m) l.push(y); } while (l.length > 1 && m - l.at(-1) < 64) l.pop(); l.push(m); return l; }
  /* Beyond the first and the last line the page gives way a little instead of scrolling. */
  function put(y) { const m = end(), over = Math.min(0, y) + Math.max(0, y - m); shift = -over * .35; view.style.translate = over ? `0 ${shift}px` : ''; scrollTo(0, Math.max(0, Math.min(m, y))); set = scrollY; }
  function stop() { cancelAnimationFrame(raf); raf = 0; goal = null; g = null; if (shift) { shift = 0; view.style.translate = ''; } }
  function run(step) { let last = performance.now(); const f = now => { if (Math.abs(scrollY - set) > 3 || !able()) return stop(); const dt = Math.min(34, Math.max(1, now - last)); last = now; if (step(dt)) raf = requestAnimationFrame(f); else stop(); }; cancelAnimationFrame(raf); set = scrollY; raf = requestAnimationFrame(f); }
  /* soft: the way back after too short a swipe, with a visible bounce. */
  function spring(y, v, to, soft) { goal = to; if (calm.matches) { put(to); return stop(); } const w = soft ? .017 : .0115, z = soft ? .33 : 1; const top = soft ? .5 : w * Math.abs(to - y) * 1.5 + .3; v = Math.max(-top, Math.min(top, v)); /* a hard flick must not carry the page far past its goal */ run(dt => { for (let i = 0; i < dt; i += 2) { v += (-w * w * (y - to) - 2 * z * w * v) * 2; y += v * 2; } if (Math.abs(y - to) < .4 && Math.abs(v) < .02) { put(to); return false; } put(y); return true; }); }
  function coast(y, v) { goal = Math.max(0, Math.min(end(), y + v * GLIDE_MS)); if (calm.matches || Math.abs(v) < .03) return stop(); run(dt => { const k = Math.exp(-dt / GLIDE_MS); y += v * GLIDE_MS * (1 - k); v *= k; put(Math.max(0, Math.min(end(), y))); return Math.abs(v) > .02 && y > 0 && y < end(); }); }
  /* pull: how far the finger went, from: where the page rested, held: it was still on its way there. */
  function release(y, v, from, pull, held) {
    const P = points(), fast = Math.abs(v) > FLICK, room = high() - 40, rest = P.some(p => Math.abs(p - from) < 3); if (y < 0 || y > end()) return spring(y, v, y < 0 ? 0 : end());
    if (!fast && Math.abs(pull) < NEAR) return rest ? spring(y, v, from, true) : stop();
    const dir = Math.sign(fast ? v : pull), start = held && (from - y) * dir > 0 ? from : y, l = dir > 0 ? P : [...P].reverse(), i = l.findIndex(p => (p - start) * dir > 1); if (i < 0) return spring(y, v, l.at(-1)); let q = l[i]; const p = l[i - 1]; if (start !== y && Math.abs(q - start) > room) return spring(y, v, start);
    if (!fast && p != null && Math.abs(p - from) > 3 && (p - from) * dir > 0 && Math.abs(y - p) < .15 * high()) return spring(y, v, p, true); // just past a section
    const aim = y + v * GLIDE_MS; if (Math.abs(q - y) > room && Math.abs(q - from) > room && (q - aim) * dir > .25 * high()) return coast(y, v);
    if (Math.abs(v) > HARD) for (let k = i + 1; k < l.length && (aim - l[k]) * dir > 0 && Math.abs(l[k] - l[k - 1]) <= room; k++) q = l[k]; spring(y, v, q);
  }
  view.addEventListener('touchstart', e => { const t = e.touches[0], held = goal, y = scrollY - shift / .35; if (g?.on) { stop(); return; } if (e.touches.length > 1 || !able()) { g = null; return; } cancelAnimationFrame(raf); raf = 0; g = { x: t.clientX, y: t.clientY, y0: t.clientY, top: y, from: held ?? scrollY, held: held != null, at: y, on: false, log: [] }; }, { passive: true });
  view.addEventListener('touchmove', e => {
    if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) { const a = Math.abs(dx), b = Math.abs(dy); if (e.touches.length > 1 || a >= 5 && a >= 1.4 * b) return drop(); if (Math.max(a, b) < 5) return; if (b < a) { if (e.cancelable) e.preventDefault(); return; } if (!e.cancelable || !g.held && (dy > 0 ? g.top <= 0 : g.top >= end() - 1)) { g = null; return; } g.on = true; g.y = t.clientY; } // pulling beyond an end is left to the browser
    if (e.cancelable) e.preventDefault(); g.log.push([e.timeStamp, t.clientY]); while (g.log.length > 2 && e.timeStamp - g.log[0][0] > 90) g.log.shift(); put(g.at = g.top + g.y - t.clientY);
  }, { passive: false });
  const drop = () => { const { held, from, top } = g; g = null; if (held) spring(top, 0, from); };
  view.addEventListener('touchend', e => { if (!g) return; if (!g.on) { if (g.held && e.cancelable) e.preventDefault(); return drop(); } if (e.cancelable) e.preventDefault(); const { log, at, from, held, y0: down } = g, [t0, y0] = log[0], [t1, y1] = log.at(-1), v = e.timeStamp - t1 > 70 || t1 - t0 < 4 ? 0 : Math.max(-6, Math.min(6, (y0 - y1) / (t1 - t0))); g = null; release(at, v, from, down - y1, held); });
  view.addEventListener('touchcancel', () => { if (!g) return; const { on, at, from, held } = g; if (on) { g = null; release(at, 0, from, at - from, held); } else drop(); });
  return { busy: () => !!g?.on, stop };
})();
/* ---------- swiping a food: far enough to the right logs it, to the left uncovers delete ---------- */
const EDGE = 22; // a touch this close to the left edge means Back
const Rows = (() => {
  const LEFT = 98, FAR = 76, RIGHT = 91, KEEP = 24; let g = null, open = null, eat = 0; // open: the row that stays uncovered
  const front = el => el.querySelector('.itf'), at = () => dlg.open ? dlg.scrollTop : scrollY;
  function put(el, x, glide) { const f = front(el); f.style.transition = glide && !calm.matches ? 'transform .24s cubic-bezier(.2,.8,.2,1)' : 'none'; f.style.transform = x ? `translateX(${x}px)` : ''; if (x) { el.classList.toggle('sl', x > 0); el.classList.toggle('sr', x < 0); } else setTimeout(() => { if (!f.style.transform) el.classList.remove('sl', 'sr', 'arm'); }, 260); const bin = el.querySelector('.un.r'); if (bin) bin.inert = !(glide && x < 0); }
  function settle(el, x) { put(el, x, true); if (x) open = { el, x, top: at() }; else if (open?.el === el) open = null; }
  const shut = () => { if (open) settle(open.el, 0); };
  document.addEventListener('touchstart', e => {
    g = null; eat = 0; const t = e.touches[0], el = e.target.closest?.('.it'), below = e.target.closest?.('.un'); if (open && !open.el.isConnected) open = null; if (e.touches.length > 1 || t.clientX <= EDGE) return;
    const base = open?.el === el ? open?.x || 0 : 0; if (open && !below) eat = e.timeStamp; if (open && open.el !== el) shut(); if (el) g = { el, base, way: el.dataset.way, fav: el.dataset.way === 'r' || !!el.querySelector('.star[aria-pressed=true]'), x: t.clientX, y: t.clientY, dx: 0, v: 0, lx: t.clientX, lt: e.timeStamp, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y; if (e.touches.length > 1) return end();
    if (!g.on) { if (Snap.busy() || Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 12 || Math.abs(dx) < 1.4 * Math.abs(dy)) return; g.on = true; g.x += Math.sign(dx) * 12; }
    if (e.cancelable) e.preventDefault(); let x = g.base + t.clientX - g.x; if (g.base < 0) x = Math.min(0, x); if (x > LEFT) x = LEFT + (x - LEFT) * .25; if (x < 0 && g.fav || x > 0 && g.way === 'l') x *= .3; if (x < -RIGHT) x = -RIGHT + (x + RIGHT) * .25;
    const dt = e.timeStamp - g.lt; if (dt > 0) { g.v = (t.clientX - g.lx) / dt; g.lx = t.clientX; g.lt = e.timeStamp; } g.dx = x; g.el.classList.toggle('arm', x >= FAR); put(g.el, x); if (g.way === 'l') g.el.classList.remove('sl'); if (g.fav) g.el.classList.remove('sr'); // a favorite only gives way a little
  }, { passive: false });
  function end() {
    if (!g) return; const { el, base, on, dx, v, fav, way } = g; g = null; if (!on) return; if (fav && dx <= 0) { settle(el, 0); if (dx < -14 && !way) keepFav(); return; } if (way === 'l' && dx > 0) return settle(el, 0);
    if (dx > 0) { settle(el, 0); if (dx >= FAR) setTimeout(() => { const b = el.querySelector('.ent'); if (!el.isConnected) return; if (way) pickQuick(b.dataset.i); else quickLog(b.dataset.id, b.dataset.a === 'edit' && day(st.date)?.entries[b.dataset.id]); }, calm.matches ? 0 : 160); return; } // the row slides back, then the question comes up
    const out = -v, share = -dx / RIGHT; settle(el, dx && (out > .4 || out > -.4 && share > (base ? .7 : .45)) ? -RIGHT : 0);
  }
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', () => { if (g?.on) settle(g.el, g.base); g = null; });
  document.addEventListener('scroll', () => { if (open && Math.abs(at() - open.top) > KEEP) shut(); }, { capture: true, passive: true }); // a small accidental movement does not close it
  document.addEventListener('click', e => { if (!eat || e.timeStamp - eat > 700) return; eat = 0; e.preventDefault(); e.stopPropagation(); shut(); }, true); // a tap beside the buttons only closes them
  return { shut };
})();

const onPlate = el => !!el.closest?.('.hero') && !el.closest('.side'); // the upper part of Today, with the date
/* ---------- the menu bar, and swiping ---------- */
const Tabs = (() => {
  const nav = $('#nav'), links = [...nav.querySelectorAll('a')], ids = links.map(a => a.hash.slice(1)), STRETCH = 16;
  for (const a of links) a.innerHTML = ICON[a.hash.slice(1)];
  nav.insertAdjacentHTML('afterbegin', '<i id="pill" aria-hidden="true"></i>'); const pill = $('#pill');
  let at = 0, frame = 0;
  /* Puts the pill behind the selected tab. p may lie between two tabs: 1.5 is halfway from the second to the third, where the pill is a little longer. */
  function draw(p) {
    at = p = Math.max(0, Math.min(ids.length - 1, p)); if (!nav.clientWidth) return;
    const mid = i => links[i].offsetLeft + links[i].offsetWidth / 2, i = Math.floor(p), c = mid(i) + (mid(Math.min(i + 1, ids.length - 1)) - mid(i)) * (p - i), w = links[0].offsetWidth - 2 + STRETCH * Math.sin(Math.PI * (p - i));
    pill.style.width = w + 'px'; pill.style.transform = `translateX(${c - w / 2}px)`; links.forEach((x, n) => x.style.setProperty('--on', Math.max(0, 1 - Math.abs(n - p))));
  }
  function glide(to) { cancelAnimationFrame(frame); if (calm.matches || !nav.clientWidth) return draw(to); const from = at, t0 = performance.now(), step = t => { const q = Math.min(1, Math.max(0, (t - t0) / 340)); draw(from + (to - from) * (1 - (1 - q) ** 3)); if (q < 1) frame = requestAnimationFrame(step); }; frame = requestAnimationFrame(step); }
  let index = 0;
  function show(r, moved) { const i = ids.indexOf(r), d = Math.sign(i - index); index = i; if (!moved) { cancelAnimationFrame(frame); return requestAnimationFrame(() => draw(index)); } glide(i); slide(view, d); }
  new ResizeObserver(() => { cancelAnimationFrame(frame); draw(index); }).observe(nav);

  /* Swiping the page, or sliding along the bar. On a chart only a quick swipe counts, a slow drag reads its values. Typed text that is not saved yet keeps the page in place. A row that can be swiped itself comes first. */
  let g = null; const rest = () => { view.style.transform = view.style.opacity = ''; }, shift = q => { view.style.transform = `translateX(${-q * innerWidth * .45}px)`; view.style.opacity = 1 - Math.min(.8, Math.abs(q) * 1.1); };
  const begin = (e, bar) => { const t = e.touches[0]; g = null; if (e.touches.length > 1 || dlg.open || nav.hidden || editing() || formOpen() || !bar && (t.clientX <= EDGE || e.target.closest('input,select,textarea,.scroll,.it') || onPlate(e.target))) return; g = { chart: !bar && !!e.target.closest('.chart'), x: t.clientX, y: t.clientY, t: e.timeStamp, bar, on: false, d: 0 }; };
  const nearest = x => { const b = links.map(a => { const q = a.getBoundingClientRect(); return q.left + q.width / 2; }); let i = 0; while (i < b.length - 1 && x > b[i + 1]) i++; return i === b.length - 1 ? i : i + Math.max(0, Math.min(1, (x - b[i]) / (b[i + 1] - b[i]))); };
  const move = e => {
    if (!g) return; if (e.touches.length > 1) return cancel(); const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) { if (Snap.busy() || Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 12 || Math.abs(dx) < 1.4 * Math.abs(dy)) return; if (g.chart && e.timeStamp - g.t > 140) { g = null; return; } g.on = true; cancelAnimationFrame(frame); }
    if (e.cancelable) e.preventDefault(); if (g.bar) { g.p = nearest(t.clientX); return draw(g.p); }
    let q = -dx / innerWidth; if (index + Math.sign(q) < 0 || index + Math.sign(q) >= ids.length) q = 0; // the first and the last tab are the ends
    g.d = q; g.v = -dx / Math.max(1, e.timeStamp - g.t); draw(index + Math.max(-1, Math.min(1, q * 1.4))); shift(q);
  };
  const cancel = () => { if (g?.on) glide(index); g = null; rest(); }, far = (q, v) => Math.abs(q) > .28 || Math.abs(q) > .06 && Math.abs(v) > .45;
  const finish = e => { if (!g?.on) { g = null; return; } if (e.cancelable) e.preventDefault(); const to = g.bar ? Math.round(g.p) : far(g.d, g.v) ? index + Math.sign(g.d) : index; if (to === index || !ids[to]) return cancel(); g = null; rest(); goTab(ids[to]); };
  for (const [el, bar] of [[view, false], [nav, true]]) { el.addEventListener('touchstart', e => begin(e, bar), { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', finish); el.addEventListener('touchcancel', cancel); }

  /* A swipe that starts at the left edge goes back: to the screen before, or on a tab to the tab seen before.
     Safari on the iPhone would leave the app instead, so touches at its edges are taken over there, and up and down they scroll. */
  const safari = /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !native; let s = null;
  const still = () => { dlg.style.removeProperty('--x'); dlg.style.removeProperty('--o'); dlg.classList.remove('mv'); rest(); };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0], left = t.clientX <= EDGE; s = null; if (e.touches.length > 1 || ask.open || nav.hidden || !left && !(safari && t.clientX >= innerWidth - 14) || e.target.closest('#nav,#pad')) return;
    const own = safari && e.cancelable && !e.target.closest('button,a,label,input,select,textarea,summary,video'); if (own) e.preventDefault();
    s = { x: t.clientX, y: t.clientY, ly: t.clientY, t: e.timeStamp, own, back: left && (dlg.open || past.length > 0 && !editing() && !formOpen()), mode: '' };
  }, { passive: false });
  document.addEventListener('touchmove', e => {
    if (!s) return; if (e.touches.length > 1) { s = null; return still(); } const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.mode) { if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { if (!s.own) { s = null; return; } s.mode = 'up'; } else if (dx > 10 && dx > 1.2 * Math.abs(dy) && s.back) { s.mode = 'back'; cancelAnimationFrame(frame); } else { if (Math.abs(dx) > 10) s = null; return; } }
    if (s.mode === 'up') { (dlg.open ? dlg : window).scrollBy(0, s.ly - t.clientY); s.ly = t.clientY; return; }
    if (e.cancelable) e.preventDefault(); const q = s.q = Math.max(0, dx / innerWidth); s.v = dx / Math.max(1, e.timeStamp - s.t);
    if (dlg.open) { dlg.classList.add('mv'); dlg.style.setProperty('--x', q * innerWidth * .45 + 'px'); dlg.style.setProperty('--o', 1 - Math.min(.8, q * 1.1)); } else { const to = ids.indexOf(past.at(-1)); draw(index + (to - index) * Math.min(1, q * 1.4)); shift(-q); }
  }, { passive: false });
  document.addEventListener('touchend', e => {
    if (!s) return; const { mode, q, v } = s; s = null; if (mode !== 'back') return; if (e.cancelable) e.preventDefault(); still();
    if (!far(q, v)) { if (!dlg.open) glide(index); return; } if (!dlg.open) return backTab(); swiped = true; try { goBack(); } finally { swiped = false; }
  }, { passive: false });
  document.addEventListener('touchcancel', () => { if (s?.mode === 'back') { still(); glide(index); } s = null; });
  return { show };
})();
/* Swiping the plate changes the day, to the left the next one. Plate and date follow the finger a little; at the first and the last day they hardly move. */
{
  let g = null; const parts = () => [$('#view .plb'), $('.pick h1')].filter(Boolean), put = x => { for (const el of parts()) el.style.transform = x ? `translateX(${x}px)` : ''; }, home = (els, x) => { if (!calm.matches && x) for (const el of els) el.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: 420, easing: SPRING }); };
  const stop = () => { const x = g?.off; g = null; put(0); home(parts(), x); };
  view.addEventListener('touchstart', e => { const t = e.touches[0]; if (g?.on) stop(); g = null; if (e.touches.length > 1 || dlg.open || t.clientX <= EDGE || editing() || formOpen() || !onPlate(e.target)) return; g = { x: t.clientX, y: t.clientY, t: e.timeStamp, on: false, dx: 0, off: 0 }; }, { passive: true });
  view.addEventListener('touchmove', e => {
    if (!g) return; if (e.touches.length > 1) return stop(); const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) { if (Snap.busy() || Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 12 || Math.abs(dx) < 1.4 * Math.abs(dy)) return; g.on = true; g.x += Math.sign(dx) * 12; return e.cancelable && e.preventDefault(); }
    if (e.cancelable) e.preventDefault(); const to = E.addDays(st.date, dx < 0 ? 1 : -1), free = to >= SINCE && to <= today(), far = free ? 84 : 20; g.dx = dx; g.v = dx / Math.max(1, e.timeStamp - g.t); g.to = free && (Math.abs(dx) > 52 || Math.abs(dx) > 18 && Math.abs(g.v) > .28) ? to : ''; put(g.off = Math.sign(dx) * far * (1 - Math.exp(-Math.abs(dx) / (free ? 130 : 90))));
  }, { passive: false });
  view.addEventListener('touchend', e => { if (!g?.on) { g = null; return; } if (e.cancelable) e.preventDefault(); const { to, off } = g; if (!to) return stop(); g = null; put(0); st.date = to; render(true); home([$('#view .plb')], off); });
  view.addEventListener('touchcancel', () => { if (g?.on) stop(); g = null; });
}
/* The highlight of a choice glides from the old one to the new one, also when the page has been drawn again in between. The text changes its colour on the way. */
{
  const ALL = '.chips,.seg,.wk', SEL = 'input[type=radio]:checked+span,button[aria-pressed=true],button[aria-current]', pick = g => g.matches('.seg') ? '::after' : '::before', key = g => g.className + (g.querySelector('input')?.name || g.querySelector('[data-d]')?.dataset.d || ''), items = g => [...g.querySelectorAll('input+span,button')], T = { duration: 320, easing: 'cubic-bezier(.35,0,.15,1)' }; let mem = null;
  const box = g => { const el = g.querySelector(SEL); if (!el) return null; const a = g.getBoundingClientRect(), b = el.getBoundingClientRect(), c = getComputedStyle(el, pick(g)), [x, y = 0] = (c.translate === 'none' ? '0 0' : c.translate).split(' ').map(parseFloat); return { el, i: items(g).indexOf(el), x: b.left - a.left + x, y: b.top - a.top + y, w: parseFloat(c.width), h: parseFloat(c.height) }; };
  const note = e => { const g = e.target.closest?.(ALL); mem = g && !g.querySelector('[type=checkbox]') ? { k: key(g), b: box(g) } : null; };
  const play = () => {
    const m = mem; mem = null; if (!m?.b || calm.matches) return; const g = [...document.querySelectorAll(ALL)].find(g => key(g) === m.k), n = g && box(g); if (!n || Math.abs(n.x - m.b.x) + Math.abs(n.y - m.b.y) < 1) return;
    n.el.animate([{ translate: `${m.b.x - n.x}px ${m.b.y - n.y}px`, width: m.b.w + 'px', height: m.b.h + 'px' }, { translate: '0 0', width: n.w + 'px', height: n.h + 'px' }], { ...T, pseudoElement: pick(g) });
    const old = items(g)[m.b.i]; if (!g.matches('.chips') || !old || old === n.el) return; const [a, b] = [old, n.el].map(x => getComputedStyle(x).color); n.el.animate({ color: [a, b] }, T); old.animate({ color: [b, a] }, T);
  };
  document.addEventListener('pointerdown', note, true); document.addEventListener('keydown', note, true); document.addEventListener('change', play); document.addEventListener('click', e => { if (e.target.closest?.('.seg,.wk') || !e.target.isConnected) play(); });
}
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false }); // the app is never zoomed, Safari ignores the viewport setting

/* ---------- render, routing ---------- */
const V = { today: vToday, trends: vTrends, plan: vPlan, foods: vFoods, profile: vProfile };
let dirty = false, shown = '', shownDay = '';
const counts = (wait, fresh) => Count.run(view, 'view', shown + shownDay, wait, fresh);
/* Another day comes in from its side. The plate and the macros stay and move from the old values to the new ones; the arrows, the buttons and the week stay too, unless the week changes. */
function turnDay(from) { slide([$('.pick h1'), ...view.querySelectorAll('.two>*>.card:not(.week)'), E.monday(from) === E.monday(st.date) ? null : $('.wk')], from < st.date ? 1 : -1); }
const route = () => V[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
const editing = () => view.contains(document.activeElement) && document.activeElement.matches('input:not([type=radio],[type=checkbox],[type=file]),select,textarea');
const formOpen = () => view.querySelector('form[data-touched]');
function render(force) {
  if (!st.ready) return; if (!force && (editing() || formOpen())) { dirty = true; return; } dirty = false;
  const setup = !P() || !programs().length, r = setup ? 'setup' : route(), y = scrollY, f = document.activeElement?.closest?.('#view [data-a]'), key = f && `#view [data-a="${f.dataset.a}"]${['d', 'id', 'n', 'k'].map(k => f.dataset[k] ? `[data-${k}="${f.dataset[k]}"]` : '').join('')}`;
  $('#nav').hidden = setup; document.querySelectorAll('nav a').forEach(a => a.hash.slice(1) === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); if (!setup) Tabs.show(r, shown && shown !== 'setup' && shown !== r);
  if (setup && shown === 'setup' && !force) return;
  if (r !== shown) Snap.stop(); const menu = Menu.on(), same = r === shown, fresh = r === 'today' && !same && !dlg.open, was = shownDay, held = !same || setup || dlg.open ? null : r === 'foods' ? Flow(view) : r === 'today' && was === st.date ? Fold.log() : null; view.innerHTML = setup ? vSetup() : V[r](); if (r === 'trends') drawTrends(); if (r !== shown) scrollTo(0, 0); else scrollTo(0, y); shown = r; shownDay = st.date; held?.after(); const from = same && r === 'today' && was !== st.date && !dlg.open ? was : ''; if (from) turnDay(from); if (menu) same ? Menu.flip() : watchBack(); if (!setup) { Ring.icon(); const wait = Ring.grow(fresh, from); if (!dlg.open) counts(wait, fresh); Ring.bars(); } Sky.page(); Sky.bar(); if (key) $(key)?.focus({ preventScroll: true }); snap();
}
view.addEventListener('input', e => { const f = e.target.closest('#gform,#sform'); if (f) f.dataset.touched = 1; });
document.addEventListener('focusout', () => setTimeout(() => dirty && render()));
addEventListener('hashchange', () => { const t = fromAddress(); render(true); if (t && st.ready) receive(t); });
let lastDay = today(); setInterval(() => { const t = today(); if (t !== lastDay) { if (st.date === lastDay && !dlg.open) st.date = t; lastDay = t; render(); } }, 30000);

/* keep the screen and typed text through a page update */
const fields = () => [...document.querySelectorAll('#view input[id],#view textarea,#view select,#dlg input[id],#dlg textarea,#dlg select')].filter(x => !['file', 'date', 'password'].includes(x.type)).map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]);
const radios = () => [...document.querySelectorAll('#view form input[name]:checked')].map(x => [x.name, x.value]);
function snap() { window.claude?.hot?.snapshot?.(() => ({ date: st.date, on: today(), range: st.range, dlg: st.dlg && !['wipe', 'unlock', 'export', 'text'].includes(st.dlg.name) ? st.dlg : null, touched: view.querySelector('[data-touched]')?.id, f: fields(), r: radios() })); }
let kept = null;
function refill(id, f, r) { if (id && $('#' + id)) { for (const [n, v] of r) { const x = document.querySelector(`#${id} input[name="${n}"][value="${v}"]`); if (x) { x.checked = true; if (n === 'goal' || n === 'unit') x.dispatchEvent(new Event('change', { bubbles: true })); } } $('#' + id).dataset.touched = 1; } for (const [i, v] of f) { const x = document.getElementById(i); if (x) x.type === 'checkbox' ? x.checked = v : x.value = v; } }
function restore() {
  const d = kept; kept = null; if (!d?.date) return; if (d.date !== d.on) st.date = d.date; st.range = d.range || 90; render(true); if (!P() && d.dlg) return;
  try { if (d.dlg) open(d.dlg.name, d.dlg.args); if (d.touched || d.dlg) refill(d.touched, d.f, d.r); if (d.dlg?.name === 'portion') liveP(); if (d.dlg?.name === 'add' && $('#q')) results(); } catch { close(); }
}
/* Shows what a notification was about. The preview asks before anything is added. */
async function openNews(m) {
  if (!P() || !Friends.me()) return; const find = () => Object.entries(Friends.me().inbox).find(x => x[1].m === m); if (m && !find()) try { await Friends.check(); } catch { }
  const x = m && find(); if (x) open('shared', { r: x[1].item, from: x[1].from, inbox: x[0] }); else { if (!m) Friends.check().catch(() => { }); if (st.dlg?.args.dirty) return; if (dlg.open) close(0); goTab('foods'); }
}
function startFriends() {
  const pairing = () => ['friends', 'invite'].includes(st.dlg?.name);
  Friends.watch((k, who, what) => { if (k === 'friend' && pairing()) open('friends'); toast(k === 'friend' ? $t`You are now connected with ${who}` : $t`${who} sent you: ${what}`); }, pairing);
  navigator.serviceWorker?.addEventListener('message', ({ data: x }) => { if (x?.news) Friends.check().catch(() => { }); if (x && 'open' in x) { Store.del('me', 'open'); openNews(x.open); } });
  const o = Store.data.me.open; if (o) { Store.del('me', 'open'); if (Date.now() - o.at < 120000) openNews(o.m); }
}
async function start(data) {
  kept = data; const gift = fromAddress(); try { applyPrefs(JSON.parse(localStorage.getItem('macroscore.ui')) || {}); } catch { applyPrefs({}); } $('#loadmsg').textContent = $t('Opening your diary…');
  try { brave = !!await navigator.brave?.isBrave?.(); } catch { }
  Store.init({
    since: SINCE,
    onChange(first) { applyPrefs(); if (first && !st.ready) { st.ready = true; render(true); restore(); countOld(); if (gift) receive(gift); if (Friends.ready) startFriends(); } else render(first); },
    onError(e) {
      const msg = { native_read: $t('Your saved diary could not be read. Nothing was changed. Close the app and open it again.'), local_read: $t('This browser does not allow storage here. Private browsing can cause this: open the page in a normal window.'), local_full: $t('This device refused to save that change. Export a backup now.'), write: $t('That change was not saved. Please try again.') }[e.code] || $t('Something went wrong. Please reload the page.');
      if (st.ready) toast(msg); else { const m = $('#loadmsg'); if (m) m.textContent = msg; }
    }
  });
  if (Store.hosted) claude.use('downloads').then(d => { downloads = d; });
}
if (!native && !window.claude && 'serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => { });
window.claude?.hot?.ready ? claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
