/* o.dots: v, color, now (the colour of the latest one), text (writes a value). Every dot carries its value when there is room, else only the latest. */
/* Time-series chart: lines, dots, a band, stacked bars. null leaves a gap, and a value without neighbours is a point. o.room: free space above and below the values. One y axis, crosshair with tooltip, arrow keys. */
(function () {
  'use strict';
  const seen = new Map();
  const ro = new ResizeObserver(es => { for (const e of es) { const o = seen.get(e.target); if (o && e.contentRect.width !== o.w) draw(e.target, o); } });
  const nice = (lo, hi, n = 4) => { const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(x => x * p >= raw) * p, t = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) t.push(+v.toFixed(6)); return t; };
  function draw(el, o) {
    const w = o.w = el.clientWidth, H = 230, L = 46, I = o.bars ? 0 : 8, R = 10, T = 12, B = 26, n = o.dates.length; if (!w) return;
    const vals = []; for (const s of o.lines || []) vals.push(...s.v.filter(v => v != null)); if (o.dots) vals.push(...o.dots.v.filter(v => v != null)); if (o.band) vals.push(...[...o.band.lo, ...o.band.hi].filter(v => v != null));
    if (o.bars) vals.push(0, ...o.dates.map((_, i) => o.bars.reduce((a, b) => a + (b.v[i] || 0), 0)));
    let lo = Math.min(...vals), hi = Math.max(...vals); const padv = o.room || (hi - lo) * .08 || 1; if (!o.bars) lo -= padv; hi += padv;
    const step = (w - L - I - R) / (o.bars ? n : Math.max(n - 1, 1)), x = i => L + I + (o.bars ? (i + .5) : i) * step, y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    let g = nice(lo, hi).map(t => `<line x1="${L}" x2="${w - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${o.tick ? o.tick(t) : t.toLocaleString()}</text>`).join('');
    const k = Math.min(n, w < 500 ? 3 : 5);
    for (let j = 0; j < k; j++) { const i = k < 2 ? 0 : Math.round(j * (n - 1) / (k - 1)); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="${j === 0 && !o.bars ? 'start' : j === k - 1 && k > 1 ? 'end' : 'middle'}">${o.fmtDate(o.dates[i])}</text>`; }
    if (o.bars) { const bw = Math.max(1, Math.min(24, step - 2)); o.dates.forEach((_, i) => { let acc = 0; o.bars.forEach(b => { const v = b.v[i] || 0; if (!v) return; const y0 = y(acc), y1 = y(acc += v), gap = acc > v && y0 - y1 > 3 ? 2 : 0; g += `<rect x="${x(i) - bw / 2}" width="${bw}" y="${y1}" height="${Math.max(.5, y0 - y1 - gap)}" fill="${b.color}" rx="${bw > 6 ? 2 : 0}"/>`; }); }); }
    if (o.band) { const at = o.band.hi.flatMap((v, i) => v == null ? [] : [i]); if (at.length === 1) g += `<rect x="${x(at[0]) - 5}" width="10" y="${y(o.band.hi[at[0]])}" height="${y(o.band.lo[at[0]]) - y(o.band.hi[at[0]])}" rx="3" fill="${o.band.color}" opacity=".16"/>`; else if (at.length) g += `<path d="M${at.map(i => x(i) + ' ' + y(o.band.hi[i])).join('L')}L${at.map(i => x(i) + ' ' + y(o.band.lo[i])).reverse().join('L')}Z" fill="${o.band.color}" opacity=".16"/>`; }
    for (const s of o.lines || []) { let d = '', up = true; s.v.forEach((v, i) => { if (v == null) { up = true; return; } d += (up ? 'M' : 'L') + x(i) + ' ' + y(v); up = false; }); if (o.bars) g += `<path d="${d}" fill="none" stroke="var(--card)" stroke-width="6" stroke-linejoin="round"/>`; g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round"/>`; s.v.forEach((v, i) => { if (v != null && s.v[i - 1] == null && s.v[i + 1] == null) g += `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.color}"/>`; }); }
    if (o.dots) { // above the line, each with a rim in the colour of the page
      const { v, color, now, text } = o.dots, end = v.findLastIndex(q => q != null), wide = q => q.length * 7.3, most = Math.max(0, ...v.map(q => q == null ? 0 : wide(text(q)))), all = step >= most * 11 / 13 + 6, small = all && step < most + 9, few = n <= 14;
      v.forEach((q, i) => { if (q == null || i === end) return; g += `<circle cx="${x(i)}" cy="${y(q)}" r="${few ? 5 : n > 120 ? 2 : n > 45 ? 2.6 : 3.8}" fill="${few ? now : color}" class="pt${n > 45 ? ' fine' : ''}"/>`; });
      if (end >= 0) g += `<circle cx="${x(end)}" cy="${y(v[end])}" r="6" fill="${now}" class="pt"/>`;
      v.forEach((q, i) => { if (q == null || !all && i !== end) return; const s = text(q), h = wide(s) / (small ? 26 / 11 : 2); g += `<text class="cap" x="${Math.max(L + h - (small ? 5 : 0), Math.min(w - h, x(i)))}" y="${y(q) - 13}" text-anchor="middle"${small ? ' style="font-size:11px;stroke-width:2px"' : ''}>${s}</text>`; });
    }
    el.innerHTML = `<svg tabindex="0" role="img" aria-label="${o.label}">${g}<line class="x" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/></svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, tip = el.lastChild, cross = svg.querySelector('.x'); let at = n - 1;
    const show = i => { at = Math.max(0, Math.min(n - 1, i)); cross.setAttribute('x1', x(at)); cross.setAttribute('x2', x(at)); cross.setAttribute('visibility', 'visible'); tip.hidden = false; tip.innerHTML = `<b>${o.fmtDate(o.dates[at])}</b><br>` + o.tip(at); tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x(at) - tip.offsetWidth / 2)) + 'px'; };
    const hide = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    svg.onpointermove = svg.onpointerdown = e => show(Math.round((e.clientX - svg.getBoundingClientRect().left - L - I) / step - (o.bars ? .5 : 0)));
    svg.onpointerleave = hide; svg.onblur = hide; svg.onfocus = () => svg.matches(':focus-visible') && show(at);
    svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(at + d); } };
  }
  window.chart = (el, o) => { for (const k of seen.keys()) if (!k.isConnected) { ro.unobserve(k); seen.delete(k); } seen.set(el, o); draw(el, o); ro.observe(el); };
})();
